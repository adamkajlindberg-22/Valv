// Filmerna ur appen som man scrollar genom, en film per skärm. Huset överst sköts av hemsida/resa.ts.
// Skriptet räknar bara ut hur långt man har kommit, sätter klasser och startar rätt film. Allt som rör sig står
// i hemsida.css. Har man bett om minskade rörelser står avsnittet som en vanlig lista: man väljer film genom att
// trycka på den, och filmen startar först när man själv trycker på spela.

import tider from './filmer/tider.json'

const STEG = 5
// När varje moment börjar, i sekunder, per film. Tiderna skrivs av scripts/hemsida-filmer.mjs när filmerna spelas in.
const MOMENT: Record<string, number[]> = tider
const html = document.documentElement
html.classList.add('js')

const film = document.querySelector<HTMLElement>('.film')
const lugn = matchMedia('(prefers-reduced-motion: reduce)')

function start() {
  if (!film) return
  const filmer = [...film.querySelectorAll<HTMLVideoElement>('.film-video')]
  const prickar = [...film.querySelectorAll<HTMLButtonElement>('.film-prickar button')]
  const kapitel = [...film.querySelectorAll<HTMLElement>('.film-steg > li')]
  const moment = kapitel.map((li) => [...li.querySelectorAll<HTMLElement>('.film-moment li')])
  const namn = filmer.map((v) => (v.querySelector('source')?.getAttribute('src') ?? '').replace(/^.*\//, '').replace(/\.mp4$/, ''))
  const rorlig = !lugn.matches
  let vald = 1
  let syns = false

  // Väljer film. Den valda spelas från början, de andra står stilla.
  function valj(nr: number, spela: boolean) {
    vald = nr
    film!.dataset.film = String(nr)
    filmer.forEach((v, i) => {
      if (i + 1 === nr) {
        if (spela && syns) { v.preload = 'auto'; if (v.paused) { try { v.currentTime = 0 } catch { /* inte laddad än */ } v.play().catch(() => {}) } }
      } else if (!v.paused) v.pause()
    })
    // Nästa film hämtas i förväg, så att bytet går mjukt.
    const nasta = filmer[nr]
    if (nasta && spela && nasta.preload === 'none') nasta.preload = 'metadata'
    prickar.forEach((b, i) => {
      b.classList.toggle('nadd', i + 1 < nr)
      b.style.setProperty('--spelat', '0')
      if (i + 1 === nr) b.setAttribute('aria-current', 'step')
      else b.removeAttribute('aria-current')
    })
  }

  // Momentet som spelas just nu markeras i texten, och dess streck fylls. Strecket under telefonen fylls för hela filmen.
  function markera(i: number) {
    const v = filmer[i]
    const t = v.currentTime
    const d = v.duration || 0
    const start = MOMENT[namn[i]] ?? [0]
    let k = 0
    start.forEach((s, j) => { if (t >= s) k = j })
    const slut = start[k + 1] ?? d
    const fyll = slut > start[k] ? Math.min(1, Math.max(0, (t - start[k]) / (slut - start[k]))) : 0
    moment[i]?.forEach((li, j) => {
      li.classList.toggle('forbi', j < k)
      if (j === k) li.setAttribute('aria-current', 'step')
      else li.removeAttribute('aria-current')
      li.style.setProperty('--fyll', j === k ? fyll.toFixed(3) : j < k ? '1' : '0')
    })
    if (d) prickar[i]?.style.setProperty('--spelat', (t / d).toFixed(3))
  }
  let ruta = 0
  const folj = () => {
    cancelAnimationFrame(ruta)
    const v = filmer[vald - 1]
    if (!v || v.paused) return
    markera(vald - 1)
    ruta = requestAnimationFrame(folj)
  }
  filmer.forEach((v, i) => {
    v.addEventListener('play', () => { if (i + 1 === vald) folj() })
    v.addEventListener('timeupdate', () => { if (i + 1 === vald) markera(i) })
    v.addEventListener('seeked', () => markera(i))
  })
  filmer.forEach((_, i) => markera(i))

  if (!rorlig) {
    // Stilla läge: tryck på ett kapitel eller ett streck för att byta film. Reglagen är kvar på filmen.
    kapitel.forEach((li, i) => li.addEventListener('click', () => valj(i + 1, false)))
    prickar.forEach((b, i) => b.addEventListener('click', () => valj(i + 1, false)))
    valj(1, false)
    return
  }

  html.classList.add('rorlig')
  for (const v of filmer) v.controls = false
  let nu = -1
  let vantar = false
  const langd = () => film.offsetHeight - innerHeight

  function rita() {
    vantar = false
    const p = Math.min(1, Math.max(0, -film!.getBoundingClientRect().top / Math.max(1, langd())))
    // Första skärmen är rubriken. Sedan en skärm per film.
    const steg = Math.min(STEG, Math.floor(p * (STEG + 1)))
    if (steg === nu) return
    nu = steg
    film!.dataset.steg = String(steg)
    for (let i = 1; i <= STEG; i++) film!.classList.toggle('e' + i, i <= steg)
    valj(Math.max(1, steg), steg >= 1)
  }

  const begar = () => { if (!vantar) { vantar = true; requestAnimationFrame(rita) } }
  addEventListener('scroll', begar, { passive: true })
  addEventListener('resize', begar)

  // Filmen spelas bara medan avsnittet syns.
  new IntersectionObserver(([post]) => {
    syns = post.isIntersecting
    if (!syns) filmer.forEach((v) => v.pause())
    else if (nu >= 1) valj(vald, true)
  }, { threshold: 0.15 }).observe(film)
  rita()

  // Strecken hoppar till mitten av en film.
  for (const b of prickar) {
    b.addEventListener('click', () => {
      const s = Number(b.dataset.till)
      scrollTo({ top: film.offsetTop + ((s + 0.5) / (STEG + 1)) * langd(), behavior: 'smooth' })
    })
  }
}

start()
