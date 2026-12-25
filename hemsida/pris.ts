// Priset man ställer in själv. Ett fönster tänds för varje hushåll, och priset räknas ur samma tabell som appen.
// Utan skript visas hela prislistan i stället.
import { inklMoms, prisniva } from '../src/pris'
import AV from './bilder/pris-av.webp'
import PA from './bilder/pris-pa.webp'
import PLATS from './pris-fonster.json'

const ruta = document.querySelector<HTMLElement>('.prisval')
const reglage = ruta?.querySelector<HTMLInputElement>('input')
if (ruta && reglage) {
  const kr = (n: number) => n.toLocaleString('sv-SE').replace(/\s/g, '\u00a0') + '\u00a0kr'
  const falt = (n: string) => ruta.querySelector<HTMLElement>(`[data-falt="${n}"]`)!
  // Kvarteret är två bilder ur samma 3D-modell, med alla fönster släckta och alla tända (scripts/scen/kvarter.py).
  // Den släckta ligger underst, och varje fönster är en ruta som visar sin bit av den tända.
  const kvarter = ruta.querySelector<SVGSVGElement>('svg')!, NS = 'http://www.w3.org/2000/svg', [B, H] = PLATS.storlek
  const ny = (namn: string, a: Record<string, string | number>, i: Element = kvarter) => { const e = document.createElementNS(NS, namn); for (const k in a) e.setAttribute(k, String(a[k])); i.append(e); return e }
  const bild = { width: B, height: H, preserveAspectRatio: 'none' }
  kvarter.setAttribute('viewBox', `0 0 ${B} ${H}`)
  const slackt = ny('image', bild), tant = ny('image', bild, ny('pattern', { id: 'tanda-fonster', patternUnits: 'userSpaceOnUse', width: B, height: H }, ny('defs', {})))
  const fonster = PLATS.fonster.map(([x, y, b, h]) => ny('rect', { x: x - 2, y: y - 2, width: b + 4, height: h + 4, fill: 'url(#tanda-fonster)' }) as SVGRectElement)
  // Bilderna hämtas först när man närmar sig priset.
  new IntersectionObserver(([p], o) => { if (p.isIntersecting) { slackt.setAttribute('href', AV); tant.setAttribute('href', PA); o.disconnect() } }, { rootMargin: '1200px' }).observe(ruta.parentElement!)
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
