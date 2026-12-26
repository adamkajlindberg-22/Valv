// Fokus följer med. Den som använder tangentbord eller skärmläsare ska alltid vara kvar där något hände.
// Byter man sida går fokus till den nya sidans rubrik. Försvinner knappen man tryckte på
// (till exempel "Jag kommer", som blir "Du har svarat att du kommer") stannar fokus i samma ruta.

const tomt = () => !document.activeElement || document.activeElement === document.body
const dialog = () => document.querySelector('[role="dialog"]')

function fokusera(e: HTMLElement) {
  if (!e.hasAttribute('tabindex')) { e.tabIndex = -1; e.style.outline = 'none' }
  e.focus({ preventScroll: true })
}

/** Sidan har bytts: vänta in rubriken och ställ fokus där, om inte personen eller sidan redan har valt något annat. */
export function fokusTillRubrik() {
  const fran = document.activeElement
  let kvar = 20
  let id = 0
  const prova = () => {
    if (dialog() || (!tomt() && document.activeElement !== fran)) return
    const h = document.querySelector<HTMLElement>('main h1')
    if (h) fokusera(h)
    else if (kvar-- > 0) id = window.setTimeout(prova, 100)
  }
  id = window.setTimeout(prova, 0)
  return () => clearTimeout(id)
}

/** Fliken i webbläsaren säger vilken sida man är på, så att historiken går att läsa. */
export function flikFranRubrik(sida: string) {
  let kvar = 30
  let id = 0
  const prova = () => {
    const h = document.querySelector('main h1')?.textContent?.trim()
    if (h) document.title = `${sida === 'idag' ? 'Idag' : h} · Styrsam`
    else if (kvar-- > 0) id = window.setTimeout(prova, 100)
  }
  id = window.setTimeout(prova, 0)
  return () => clearTimeout(id)
}

/** Knappen man tryckte på togs bort: ställ fokus på den närmaste ytan runt den som finns kvar. */
export function startaFokushjalp() {
  let tider: number[] = []
  const f = (e: MouseEvent) => {
    const knapp = (e.target as Element | null)?.closest?.<HTMLElement>('main button, main summary, main a')
    tider.forEach(clearTimeout); tider = []
    if (!knapp) return
    const runt: HTMLElement[] = []
    for (let p = knapp.parentElement; p && p.tagName !== 'MAIN'; p = p.parentElement) runt.push(p)
    tider = [120, 400, 1000, 2500].map((ms) => window.setTimeout(() => {
      if (knapp.isConnected || !tomt() || dialog()) return
      const yta = runt.find((p) => p.isConnected && p.getBoundingClientRect().height > 0) ?? document.querySelector<HTMLElement>('main h1')
      if (yta) fokusera(yta)
    }, ms))
  }
  document.addEventListener('click', f, true)
  return () => { document.removeEventListener('click', f, true); tider.forEach(clearTimeout) }
}
