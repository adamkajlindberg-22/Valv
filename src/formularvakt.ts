import { harUtkast } from './utkast'

/* Vakten över alla formulär. Har någon ändrat något som inte är sparat, och formuläret fortfarande är öppet, frågar Styrsam
   innan sidan lämnas (farLamna i ui.tsx). Vakten ser på själva fälten, så ett nytt formulär behöver inte göra något för att
   vara skyddat. Där texten ligger kvar som utkast till nästa gång behövs ingen fråga. */
const forst = new WeakMap<HTMLFormElement, string | null>()   // hur fälten såg ut när någon kom till formuläret
const rorda = new Set<HTMLFormElement>()
const skickade = new Set<HTMLFormElement>()
let klickat: HTMLFormElement | null = null   // formuläret som det senaste trycket var i

const varden = (f: HTMLFormElement) => [...f.elements].map((e) =>
  e instanceof HTMLInputElement ? (e.type === 'checkbox' || e.type === 'radio' ? String(e.checked) : e.type === 'file' ? String(e.files?.length ?? 0) : e.value)
    : e instanceof HTMLTextAreaElement || e instanceof HTMLSelectElement ? e.value : '').join('\u0001')
const formular = (e: Event) => (e.target instanceof Element ? e.target.closest<HTMLFormElement>('main form') : null)

// egen: sidan byts av appen själv. Gör den det för att formuläret just har sparats finns inget att fråga om.
export function osparadeFormular(egen = false): boolean {
  for (const f of rorda) {
    if (!f.isConnected) { rorda.delete(f); skickade.delete(f) }
    else if (egen && f === klickat && skickade.has(f)) continue
    else if (f.getClientRects().length && varden(f) !== forst.get(f) && !harUtkast()) return true
  }
  return false
}
export function glomFormular() { rorda.clear(); skickade.clear() }
// Ett besked om att något är sparat gäller det som nyss skickades. Formulär som står kvar öppna börjar då om.
export function formularSparade() {
  for (const f of skickade) { forst.delete(f); rorda.delete(f) }
  skickade.clear()
}

export function startaFormularvakt() {
  const kom = (e: Event) => { const f = formular(e); if (f && !forst.has(f)) forst.set(f, varden(f)) }
  const andrat = (e: Event) => { const f = formular(e); if (f) { if (!forst.has(f)) forst.set(f, null); rorda.add(f); skickade.delete(f) } }
  const skickat = (e: Event) => { const f = formular(e); if (f) skickade.add(f) }
  const stangs = (e: BeforeUnloadEvent) => { if (osparadeFormular()) { e.preventDefault(); e.returnValue = '' } }
  // Webbläsaren ska bara fråga när det finns något att förlora, så den får veta det först när ett fält har ändrats.
  const rort = (e: Event) => { andrat(e); if (rorda.size) addEventListener('beforeunload', stangs) }
  const klick = (e: Event) => { klickat = formular(e) }
  const par: [string, (e: Event) => void][] = [['focusin', kom], ['pointerdown', kom], ['input', rort], ['change', rort], ['submit', skickat], ['click', klick]]
  for (const [namn, f] of par) document.addEventListener(namn, f, true)
  return () => { for (const [namn, f] of par) document.removeEventListener(namn, f, true); removeEventListener('beforeunload', stangs); glomFormular() }
}
