// Resan genom huset. Skriptet räknar ut vilket rum man är i och hur långt man har kommit, och låter hus3d.ts rita.
// Huset ritas bara om datorn eller telefonen orkar och ingen har bett om minskade rörelser. Annars står sidan kvar
// som den är: samma texter, med en bild av varje rum.
import type { Hus3D, Lage } from './hus3d'

const html = document.documentElement
const resa = document.querySelector<HTMLElement>('.resa')
const tvinga = new URLSearchParams(location.search).get('resa') === '3d'   // för kontrollerna, som körs utan grafikkort

function orkar(): boolean {
  if (tvinga) return true
  if (matchMedia('(prefers-reduced-motion: reduce)').matches || !('DecompressionStream' in window) || !('createImageBitmap' in window)) return false
  const n = navigator as Navigator & { connection?: { saveData?: boolean }; deviceMemory?: number }
  if (n.connection?.saveData || (n.deviceMemory ?? 8) <= 2) return false
  // En webbläsare utan grafikkort svarar null här, och får bilderna i stället.
  const gl = document.createElement('canvas').getContext('webgl2', { failIfMajorPerformanceCaveat: true })
  if (!gl) return false
  // Några webbläsare ritar i processorn utan att säga ifrån. Då skulle sidan hacka, så även de får bilderna.
  const info = gl.getExtension('WEBGL_debug_renderer_info'), namn = String(gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER))
  gl.getExtension('WEBGL_lose_context')?.loseContext()
  return !/swiftshader|llvmpipe|softpipe|software|basic render/i.test(namn)
}

async function start() {
  if (!resa || !orkar()) return
  const scen = resa.querySelector<HTMLElement>('.resa-scen')!, duk = scen.querySelector<HTMLCanvasElement>('.resa-duk')!
  const kapitel = [...resa.querySelectorAll<HTMLElement>('.kapitel')]
  // Planritningens fönster i samma ordning som rummen i texten.
  const f = [...scen.querySelectorAll<SVGRectElement>('.resa-plan rect')], plan = [f[5], f[6], f[3], f[4], f[1], f[2], f[0]]
  kapitel[0].classList.add('har')
  html.classList.add('resa3d')
  // Sidan blev längre. Kom man hit med en länk till en del av sidan ska den fortfarande stå överst.
  if (location.hash.length > 1) document.getElementById(location.hash.slice(1))?.scrollIntoView({ behavior: 'instant' })
  const stilla = () => { html.classList.remove('resa3d'); hus?.stang(); hus = null }

  let hus: Hus3D | null = null
  try {
    const { Hus3D, forhamta } = await import('./hus3d')
    const liten = Math.min(screen.width, screen.height) < 700
    forhamta(liten)
    // Filerna hämtas medan öppningen visas, men grafiken förbereds först när den är borta, så att den inte hackar.
    while (document.getElementById('oppning')) await new Promise((k) => setTimeout(k, 100))
    hus = new Hus3D(duk, liten, tvinga)
  } catch { stilla(); return }

  let hojd = innerHeight, synlig = true, klar = false, rort = performance.now(), forra = 0, tid = 0, udda = false
  const pekare: [number, number] = [0, 0], mal: [number, number] = [0, 0]
  const mata = () => { hojd = scen.clientHeight; html.classList.toggle('kort', scen.clientWidth < 900 && hojd < 760); hus?.mata(scen.clientWidth, hojd); rort = performance.now() }

  function lage(): Lage {
    const mitt = hojd / 2
    let k = 0
    for (let i = 0; i < kapitel.length; i++) if (kapitel[i].getBoundingClientRect().top <= mitt) k = i
    const r = kapitel[k].getBoundingClientRect(), q = Math.min(1, Math.max(0, (mitt - r.top) / r.height)), IN = k === 0 ? 0.37 : 0.24, UT = 0.84
    const inne = Math.min(1, Math.max(0, (q - IN) / (UT - IN)))
    // Bytet mellan två rum ligger runt gränsen mellan texterna: hälften på var sida.
    const nasta = kapitel[k + 1]?.offsetHeight ?? r.height, fore = (1 - UT) * r.height, efter = 0.24 * nasta
    if (q > UT && k < kapitel.length - 1) return { kapitel: k, k: 1, till: k + 1, s: ((q - UT) * r.height) / (fore + efter), pekare }
    if (q < IN && k > 0) { const f2 = (1 - UT) * kapitel[k - 1].offsetHeight; return { kapitel: k - 1, k: 1, till: k, s: (f2 + q * r.height) / (f2 + IN * r.height), pekare } }
    return { kapitel: k, k: inne, till: k, s: 0, pekare }
  }

  function bild(nu: number) {
    if (!hus) return
    requestAnimationFrame(bild)
    if (!synlig || document.hidden || !klar) { forra = nu; return }
    // När ingen rullar räcker halva takten. Det sparar batteri.
    udda = !udda
    if (nu - rort > 1500 && udda) return
    const dt = Math.min(0.1, (nu - forra) / 1000); forra = nu; tid += dt
    for (const i of [0, 1]) pekare[i] += (mal[i] - pekare[i]) * Math.min(1, dt * 3)
    const l = lage(), har = l.s > 0.5 ? l.till : l.kapitel
    if (scen.dataset.nr !== String(har)) {
      scen.dataset.nr = String(har); scen.dataset.sida = kapitel[har].dataset.sida
      scen.classList.toggle('nere', har > 0); scen.classList.toggle('inne', har > 0 && har < kapitel.length - 1)
      kapitel.forEach((e, i) => e.classList.toggle('har', i === har))
      plan.forEach((p, i) => { p.classList.toggle('har', i + 2 === har); p.classList.toggle('varit', i + 2 < har) })
    }
    hus.rita(l, tid, dt)
  }

  addEventListener('scroll', () => { rort = performance.now() }, { passive: true })
  new ResizeObserver(mata).observe(scen)
  new IntersectionObserver(([p]) => { synlig = p.isIntersecting }).observe(resa)
  if (matchMedia('(pointer: fine)').matches) addEventListener('pointermove', (e) => { mal[0] = (e.clientX / innerWidth) * 2 - 1; mal[1] = (e.clientY / innerHeight) * 2 - 1; rort = performance.now() }, { passive: true })
  duk.addEventListener('webglcontextlost', (e) => { e.preventDefault(); stilla() })
  mata()
  requestAnimationFrame(bild)
  hus.ladda(() => { klar = true; requestAnimationFrame(() => requestAnimationFrame(() => duk.classList.add('klar'))) })
    .then(() => { html.dataset.hus = 'klart' }).catch(stilla)
}
void start()
