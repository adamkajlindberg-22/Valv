// Registreringen på hemsidan. Skickas direkt till databasen med den publika nyckeln. Funktionen anmal_intresse
// kontrollerar uppgifterna, begränsar hur många registreringar som tas emot i timmen och tar bort dem efter tolv månader.

const URL_ = import.meta.env.VITE_SUPABASE_URL as string | undefined
const NYCKEL = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string | undefined

const form = document.getElementById('anmalan') as HTMLFormElement | null
const klar = document.getElementById('anmalan-klar')
const felRad = form?.querySelector<HTMLElement>('.hs-anmalan-fel')

// Ett svar från Styrsam, skrivet för människor. Andra fel, som ett tappat nät, får en egen mening.
class Svar extends Error {}

const FALTFEL: Record<string, string> = {
  forening: 'Skriv föreningens namn.',
  orgnr: 'Skriv föreningens organisationsnummer, tio siffror.',
  namn: 'Skriv ditt namn.',
  roll: 'Välj vad du gör i föreningen.',
  epost: 'Skriv en e-postadress vi kan svara till.',
  hushall: 'Skriv antalet hushåll med siffror.',
}

// Sista siffran i ett organisationsnummer räknas ut ur de andra. Stämmer den inte är någon siffra fel skriven,
// och då är det bättre att säga det nu än att föreningen väntar på ett besked som inte kan komma.
function orgnrStammer(v: string) {
  const s = v.replace(/\D/g, '')
  return s.length === 10 && [...s].reduce((n, c, i) => { const t = Number(c) * (i % 2 ? 1 : 2); return n + (t > 9 ? t - 9 : t) }, 0) % 10 === 0
}

// Gäller felet ett fält står texten under det, annars ovanför knappen. På en telefon syns inte båda samtidigt.
function visaFel(text: string, falt?: HTMLElement) {
  if (!felRad) return
  const plats = falt?.closest('label') ?? form!.querySelector('[data-fel-plats]')!
  if (felRad.parentElement !== plats) plats.append(felRad)
  falt?.setAttribute('aria-invalid', 'true')
  felRad.textContent = text
  felRad.hidden = false
}

// Den som provar appen mitt i registreringen, eller läser policyn, hittar det ifyllda när hen kommer tillbaka. Det ligger
// bara i den här fliken, och försvinner när registreringen är skickad eller fliken stängs.
const UTKAST = 'styrsam-registrering'
const slangUtkast = () => { try { sessionStorage.removeItem(UTKAST) } catch { /* utan lagring finns inget att ta bort */ } }

if (form && klar && felRad) {
  try {
    for (const [namn, v] of Object.entries(JSON.parse(sessionStorage.getItem(UTKAST) ?? '{}') as Record<string, string>)) {
      const el = form.elements.namedItem(namn) as HTMLInputElement | null
      if (el && !el.value) el.value = v
    }
  } catch { /* ett oläsligt utkast gör inget, fälten är tomma */ }
  form.addEventListener('input', () => { try { sessionStorage.setItem(UTKAST, JSON.stringify(Object.fromEntries(new FormData(form)))) } catch { /* utan lagring finns texten bara på sidan */ } })
  form.addEventListener('submit', async (e) => {
    e.preventDefault()
    felRad.hidden = true
    for (const el of Array.from(form.elements) as HTMLInputElement[]) if (el.name) el.removeAttribute('aria-invalid')
    const forsta = (Array.from(form.elements) as HTMLInputElement[]).find((el) => el.name && el.willValidate && !el.checkValidity())
    if (forsta) {
      visaFel(FALTFEL[forsta.name] ?? 'Något fält är inte ifyllt rätt.', forsta)
      forsta.focus()
      return
    }
    const org = form.elements.namedItem('orgnr') as HTMLInputElement
    if (!orgnrStammer(org.value)) {
      visaFel('Någon siffra i organisationsnumret är fel skriven. Kontrollera det mot stadgarna eller en faktura.', org)
      org.focus()
      return
    }
    if (!URL_ || !NYCKEL) { visaFel('Registreringen går inte att skicka just nu. Försök igen om en stund.'); return }
    const d = new FormData(form)
    const text = (k: string) => String(d.get(k) ?? '').trim()
    const knapp = form.querySelector<HTMLButtonElement>('button[type=submit]')!
    knapp.disabled = true; knapp.textContent = 'Skickar'
    const vakt = new AbortController(), klocka = setTimeout(() => vakt.abort(), 30_000)
    try {
      const svar = await fetch(`${URL_}/rest/v1/rpc/anmal_intresse`, {
        method: 'POST', signal: vakt.signal,
        headers: { 'Content-Type': 'application/json', apikey: NYCKEL, Authorization: `Bearer ${NYCKEL}` },
        body: JSON.stringify({
          p_forening: text('forening'), p_hushall: text('hushall') ? Number(text('hushall')) : null, p_namn: text('namn'),
          p_roll: text('roll'), p_epost: text('epost'), p_telefon: text('telefon') || null, p_meddelande: text('meddelande') || null,
          p_orgnr: text('orgnr'),
        }),
      })
      if (!svar.ok) {
        const j = await svar.json().catch(() => null) as { code?: string; message?: string } | null
        throw new Svar(j && (j.code === '22023' || j.code === '54000') && j.message ? (j.message.endsWith('.') ? j.message : `${j.message}.`) : 'Registreringen skickades inte. Kontrollera internet och försök igen om en stund.')
      }
      slangUtkast()
      form.hidden = true
      klar.hidden = false
      klar.focus()
    } catch (err) {
      visaFel(err instanceof Svar ? err.message : 'Registreringen skickades inte. Kontrollera anslutningen och försök igen.')
      knapp.disabled = false; knapp.textContent = 'Skicka registreringen'
    } finally { clearTimeout(klocka) }
  })
}
