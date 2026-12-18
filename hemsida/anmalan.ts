// Registreringen på hemsidan. Skickas direkt till databasen med den publika nyckeln. Funktionen anmal_intresse
// kontrollerar uppgifterna, begränsar hur många registreringar som tas emot i timmen och tar bort dem efter tolv månader.

const URL_ = import.meta.env.VITE_SUPABASE_URL as string | undefined
const NYCKEL = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string | undefined

const form = document.getElementById('anmalan') as HTMLFormElement | null
const klar = document.getElementById('anmalan-klar')
const felRad = form?.querySelector<HTMLElement>('.hs-anmalan-fel')

const FALTFEL: Record<string, string> = {
  forening: 'Skriv föreningens namn.',
  orgnr: 'Skriv föreningens organisationsnummer, tio siffror.',
  namn: 'Skriv ditt namn.',
  roll: 'Välj vad du gör i föreningen.',
  epost: 'Skriv en e-postadress vi kan svara till.',
  hushall: 'Skriv antalet hushåll med siffror.',
}

function visaFel(text: string) {
  if (!felRad) return
  felRad.textContent = text
  felRad.hidden = false
}

if (form && klar && felRad) {
  form.addEventListener('submit', async (e) => {
    e.preventDefault()
    felRad.hidden = true
    for (const el of Array.from(form.elements) as HTMLInputElement[]) if (el.name) el.removeAttribute('aria-invalid')
    const forsta = (Array.from(form.elements) as HTMLInputElement[]).find((el) => el.name && el.willValidate && !el.checkValidity())
    if (forsta) {
      forsta.setAttribute('aria-invalid', 'true')
      visaFel(FALTFEL[forsta.name] ?? 'Något fält är inte ifyllt rätt.')
      forsta.focus()
      return
    }
    if (!URL_ || !NYCKEL) { visaFel('Registreringen går inte att skicka just nu. Försök igen om en stund.'); return }
    const d = new FormData(form)
    const text = (k: string) => String(d.get(k) ?? '').trim()
    const knapp = form.querySelector<HTMLButtonElement>('button[type=submit]')!
    knapp.disabled = true; knapp.textContent = 'Skickar'
    try {
      const svar = await fetch(`${URL_}/rest/v1/rpc/anmal_intresse`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', apikey: NYCKEL, Authorization: `Bearer ${NYCKEL}` },
        body: JSON.stringify({
          p_forening: text('forening'), p_hushall: text('hushall') ? Number(text('hushall')) : null, p_namn: text('namn'),
          p_roll: text('roll'), p_epost: text('epost'), p_telefon: text('telefon') || null, p_meddelande: text('meddelande') || null,
          p_orgnr: text('orgnr'),
        }),
      })
      if (!svar.ok) {
        const j = await svar.json().catch(() => null) as { code?: string; message?: string } | null
        throw new Error(j && (j.code === '22023' || j.code === '54000') && j.message ? (j.message.endsWith('.') ? j.message : `${j.message}.`) : 'Registreringen skickades inte. Kontrollera internet och försök igen om en stund.')
      }
      form.hidden = true
      klar.hidden = false
      klar.focus()
    } catch (err) {
      visaFel(err instanceof Error && !/fetch/i.test(err.message) ? err.message : 'Registreringen skickades inte. Kontrollera anslutningen och försök igen.')
      knapp.disabled = false; knapp.textContent = 'Skicka registreringen'
    }
  })
}
