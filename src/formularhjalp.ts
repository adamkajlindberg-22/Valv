/* Gemensam hjälp för alla formulär i appen.
   1. Saknas något när man sparar flyttas markören till det första fältet som behöver rättas, och felet står vid fältet.
      Formulären visar sitt fel i en rad med role="alert". Fältet hittas med webbläsarens egen kontroll (required, min, max, pattern).
   2. När ett formulär öppnas hamnar man vid dess rubrik, och när det stängs är man tillbaka där man var.
   Allt sker utanför React med vanliga händelser, så att varje formulär slipper egen kod för det. */

type Falt = HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement
type Oppnat = { vy: Element; hash: string; y: number; knapp: string; topp: number }

// data-saknas är för det som webbläsaren inte kan avgöra, till exempel ett brev där bara hälsningen står.
const OGILTIG = 'input:invalid, textarea:invalid, select:invalid, [data-saknas="true"]'
const tvaBilder = (fn: () => void) => requestAnimationFrame(() => requestAnimationFrame(fn))
const syns = (el: Element) => el.getClientRects().length > 0
const text = (el: Element) => (el.textContent ?? '').replace(/\s+/g, ' ').trim()

// Felet hör till hela valet när fältet är en knapp i en grupp, annars till fältets etikett.
function rutan(f: Falt): Element | null {
  return (f.type === 'radio' || f.type === 'file' ? f.closest('fieldset') : null) ?? f.closest('label') ?? f.parentElement
}

function markera(f: Falt, rad: Element) {
  const ruta = rutan(f)
  rad.id ||= `fel-${Math.random().toString(36).slice(2, 9)}`
  f.setAttribute('aria-invalid', 'true')
  f.setAttribute('aria-describedby', rad.id)
  // Står felraden precis under fältet räcker den. Annars upprepas texten vid fältet.
  if (ruta && rad.getBoundingClientRect().top - ruta.getBoundingClientRect().bottom > 60) ruta.setAttribute('data-fel', text(rad))
  const bort = () => {
    f.removeAttribute('aria-invalid'); f.removeAttribute('aria-describedby'); ruta?.removeAttribute('data-fel')
    for (const h of ['input', 'change']) (ruta ?? f).removeEventListener(h, bort)
  }
  for (const h of ['input', 'change']) (ruta ?? f).addEventListener(h, bort)
}

export function startaFormularhjalp(): () => void {
  let oppnat: Oppnat | null = null
  let sluta: (() => void) | null = null

  const vidSpara = (e: Event) => {
    const form = e.target as HTMLFormElement
    form.querySelectorAll('[data-fel]').forEach((x) => x.removeAttribute('data-fel'))
    tvaBilder(() => {
      if (!form.isConnected) return
      const rad = [...form.querySelectorAll('[role="alert"]')].find(syns)
      // Formulär som själva skriver felet i fältets etikett har redan flyttat markören dit.
      if (!rad || rad.closest('label, [data-falt-fel]')) return
      const f = form.querySelector<Falt>(OGILTIG)
      if (!f) { rad.scrollIntoView({ block: 'nearest' }); return }
      markera(f, rad)
      f.focus({ preventScroll: true })
      ;(rutan(f) ?? f).scrollIntoView({ block: 'center' })
    })
  }

  // Tillbaka till knappen som öppnade formuläret. Listan kan behöva hämtas om först, så det får ta en stund.
  const tillbaka = (o: Oppnat) => {
    sluta?.()
    const start = performance.now()
    let klart = false
    const avbryt = () => { klart = true; for (const h of ['wheel', 'touchstart', 'pointerdown', 'keydown']) removeEventListener(h, avbryt) }
    for (const h of ['wheel', 'touchstart', 'pointerdown', 'keydown']) addEventListener(h, avbryt, { passive: true })
    sluta = avbryt
    const prova = () => {
      if (klart) return
      if (location.hash !== o.hash) { avbryt(); return }
      const kandidater = [...document.querySelectorAll<HTMLElement>('main button')].filter((b) => text(b) === o.knapp && syns(b))
      const far = document.documentElement.scrollHeight - innerHeight >= o.y - 4
      const sent = performance.now() - start > 1500
      if ((kandidater.length === 0 || !far) && !sent) { requestAnimationFrame(prova); return }
      if (far || kandidater.length > 0) scrollTo({ top: o.y, behavior: 'instant' })
      if (kandidater.length > 0 && (!document.activeElement || document.activeElement === document.body)) {
        const nara = (b: HTMLElement) => Math.abs(b.getBoundingClientRect().top - o.topp)
        kandidater.sort((a, b) => nara(a) - nara(b))[0].focus({ preventScroll: true })
      }
      avbryt()
    }
    tvaBilder(prova)
  }

  const vakt = new MutationObserver(() => {
    if (!oppnat || oppnat.vy.isConnected) return
    const o = oppnat
    oppnat = null; vakt.disconnect()
    if (location.hash === o.hash) tillbaka(o)
  })

  const vidKlick = (e: Event) => {
    const knapp = (e.target as Element | null)?.closest?.('main button') as HTMLElement | null
    if (!knapp || knapp.closest('form')) return
    const fore = new Set<Element>([...document.forms, ...document.querySelectorAll('main h1, main button')])
    const omrade = knapp.closest('li, section, form') ?? knapp.parentElement
    const minne = { hash: location.hash, y: scrollY, knapp: text(knapp), topp: knapp.getBoundingClientRect().top }
    tvaBilder(() => {
      if (location.hash !== minne.hash) return
      const vy = [...document.querySelectorAll('main form, main h1')].find((x) => !fore.has(x) && syns(x))
      if (!vy) {
        // Knappen byttes mot andra val på samma plats. Då fortsätter tangentbordet där, inte från sidans början.
        if (knapp.isConnected || (document.activeElement && document.activeElement !== document.body)) return
        [...(omrade?.querySelectorAll<HTMLElement>('button') ?? [])].find((b) => !fore.has(b) && syns(b))?.focus({ preventScroll: true })
        return
      }
      oppnat = { vy, ...minne }
      vakt.observe(document.body, { childList: true, subtree: true })
      const r = vy.getBoundingClientRect()
      if (r.top < 0 || r.top > innerHeight * 0.55) scrollTo({ top: Math.max(0, scrollY + r.top - 88), behavior: 'instant' })
      if (vy.contains(document.activeElement)) return
      const mal = vy.matches('h1') ? vy as HTMLElement : vy.querySelector<HTMLElement>('h1, h2, h3') ?? vy.querySelector<HTMLElement>('p.font-bold, legend, label > span') ?? vy as HTMLElement
      mal.tabIndex = -1
      mal.classList.add('formularstart')
      mal.focus({ preventScroll: true })
    })
  }

  // Klicket fångas innan formuläret har öppnats, felet läses efter att formuläret har svarat.
  document.addEventListener('click', vidKlick, true)
  document.addEventListener('submit', vidSpara)
  return () => {
    document.removeEventListener('click', vidKlick, true)
    document.removeEventListener('submit', vidSpara)
    vakt.disconnect(); sluta?.()
  }
}
