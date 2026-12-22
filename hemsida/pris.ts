// Priset man ställer in själv. Ett fönster tänds för varje hushåll, och priset räknas ur samma tabell som appen.
// Utan skript visas hela prislistan i stället.
import { inklMoms, prisniva } from '../src/pris'

const ruta = document.querySelector<HTMLElement>('.prisval')
const reglage = ruta?.querySelector<HTMLInputElement>('input')
if (ruta && reglage) {
  const kr = (n: number) => n.toLocaleString('sv-SE').replace(/\s/g, '\u00a0') + '\u00a0kr'
  const falt = (n: string) => ruta.querySelector<HTMLElement>(`[data-falt="${n}"]`)!
  const kvarter = ruta.querySelector<SVGSVGElement>('svg')!, NS = 'http://www.w3.org/2000/svg'
  // Fem hus med trettio fönster var: sex i bredd och fem våningar.
  const fonster: SVGRectElement[] = []
  const lagg = (namn: string, a: Record<string, string | number>) => { const e = document.createElementNS(NS, namn); for (const k in a) e.setAttribute(k, String(a[k])); kvarter.append(e); return e }
  const HUS = [['#3A2A30', 0, 14], ['#2C3142', 10, 0], ['#40312A', 3, 18], ['#26363B', 14, 0], ['#352B3E', 5, 15]] as const
  HUS.forEach(([farg, ner, nock], h) => {
    const x = h * 122, topp = 42 + ner
    lagg('path', { d: nock ? `M${x} 200V${topp}L${x + 60} ${topp - nock}L${x + 120} ${topp}V200Z` : `M${x} 200V${topp}H${x + 120}V200Z`, fill: farg })
    lagg('path', { d: nock ? `M${x - 1} ${topp}L${x + 60} ${topp - nock}L${x + 121} ${topp}` : `M${x} ${topp}H${x + 120}`, stroke: '#8E7443', 'stroke-width': 1.2, fill: 'none' })
    const steg = (200 - topp - 14) / 5
    for (let v = 4; v >= 0; v--) for (let k = 0; k < 6; k++) fonster.push(lagg('rect', { x: x + 10 + k * 17.6, y: topp + 10 + v * steg, width: 11, height: steg - 9.5 }) as SVGRectElement)
  })
  // Fönstren tänds i oregelbunden ordning inom varje hus, som om kvällen.
  const ordning = fonster.map((_, i) => i).sort((a, b) => Math.floor(a / 30) - Math.floor(b / 30) || ((a * 37) % 101) - ((b * 37) % 101))
  let visat = 0, mal = 0, ruta0 = 0
  const lugn = matchMedia('(prefers-reduced-motion: reduce)')
  const skriv = () => { falt('pris').textContent = kr(Math.round(visat)) }
  const rakna = () => { const d = mal - visat; visat = Math.abs(d) < 20 ? mal : visat + d * 0.2; skriv(); ruta0 = visat === mal ? 0 : requestAnimationFrame(rakna) }
  const visa = () => {
    const n = Number(reglage.value), sista = n >= Number(reglage.max), p = prisniva('brf', n), med = inklMoms(p.exklMoms)
    ordning.forEach((f, i) => fonster[f].classList.toggle('tand', i < n))
    falt('antal').textContent = sista ? `${n} eller fler` : String(n)
    falt('utan').textContent = `${kr(p.exklMoms)} utan moms`
    falt('var').textContent = sista ? '' : `${kr(Math.round(med / n))} per hushåll och år`
    reglage.setAttribute('aria-valuetext', `${sista ? `${n} hushåll eller fler` : `${n} hushåll`}, ${kr(med)} om året med moms`)
    reglage.style.setProperty('--del', String((n - Number(reglage.min)) / (Number(reglage.max) - Number(reglage.min))))
    mal = med
    if (!visat || lugn.matches) { visat = mal; skriv() } else if (!ruta0) ruta0 = requestAnimationFrame(rakna)
  }
  reglage.addEventListener('input', visa); visa(); ruta.hidden = false
  document.querySelector<HTMLDetailsElement>('.prisalla')?.removeAttribute('open')
  // Antalet följer med till registreringen, så att ingen behöver skriva det två gånger.
  const falthushall = document.querySelector<HTMLInputElement>('#anmalan [name="hushall"]')
  let rort = false
  falthushall?.addEventListener('input', () => { rort = true })
  reglage.addEventListener('change', () => { if (falthushall && !rort) falthushall.value = reglage.value })
}
