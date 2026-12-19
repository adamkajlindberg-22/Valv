// Hemsidans rörelser: kvarteret överst som lever, och filmerna ur appen som man scrollar genom, en film per skärm.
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

// Huset längst ned tänder sina fönster när det syns.
function tandVidSyn() {
  const hus = document.querySelectorAll<SVGElement>('.hus.vid-syn')
  if (lugn.matches || !('IntersectionObserver' in window)) { hus.forEach((h) => h.classList.add('synlig')); return }
  const obs = new IntersectionObserver((poster) => {
    for (const p of poster) if (p.isIntersecting) { p.target.classList.add('synlig'); obs.unobserve(p.target) }
  }, { threshold: 0.4 })
  hus.forEach((h) => obs.observe(h))
}

// Huset överst lever: efter att fönstren har tänts släcks ett och ett annat tänds, med jämna mellanrum.
// Varje gång visas en etikett vid fönstret som tändes, med något som blev klart i en styrelse.
const KLART = ['Fakturan är attesterad', 'Ärendet är besvarat', 'Protokollet är sparat', 'Beslutet är uppföljt',
  'Avtalet är uppsagt i tid', 'Den nya ledamoten är inbjuden', 'Fakturan är betald', 'Ett falskt bankgiro är stoppat']

function levandeHus() {
  const hero = document.querySelector<HTMLElement>('.hs-hero')
  const scen = hero?.querySelector<HTMLElement>('.hs-scen')
  const etikett = scen?.querySelector<HTMLElement>('.hs-etikett')
  const text = etikett?.querySelector<HTMLElement>('.hs-etikett-text')
  const fonster = [...(scen?.querySelectorAll<SVGGElement>('.hus.pa-vag .hus-f') ?? [])]
  if (!hero || !scen || !etikett || !text || !fonster.length || lugn.matches) return
  html.classList.add('levande')

  let nr = 0
  let synlig = true
  let timer = 0

  function nasta() {
    if (synlig && !document.hidden) {
      const morka = fonster.filter((f) => !f.classList.contains('tand'))
      const ljusa = fonster.filter((f) => f.classList.contains('tand'))
      if (morka.length && ljusa.length) {
        const pa = morka[Math.floor(Math.random() * morka.length)]
        const av = ljusa[Math.floor(Math.random() * ljusa.length)]
        for (const f of [pa, av]) f.querySelectorAll<SVGElement>('rect, .hus-inne, .hus-lampa').forEach((r) => { r.style.animation = 'none'; r.style.transitionDelay = '0s' })
        av.classList.remove('tand')
        pa.classList.add('tand')
        visaEtikett(pa)
      }
    }
    timer = window.setTimeout(nasta, 3400)
  }

  function visaEtikett(f: SVGGElement) {
    etikett!.classList.remove('syns')
    window.setTimeout(() => {
      text!.textContent = KLART[nr++ % KLART.length]
      const s = scen!.getBoundingClientRect()
      const r = f.getBoundingClientRect()
      // Måtten utan den lilla förminskningen som etiketten har innan den syns.
      const ew = etikett!.offsetWidth, eh = etikett!.offsetHeight
      // Etiketten står ovanför fönstret och hålls inom scenen.
      const x = Math.min(Math.max(r.left - s.left + r.width / 2 - 22, 0), s.width - ew)
      const y = Math.max(r.top - s.top - eh - 10, 0)
      etikett!.style.left = x + 'px'
      etikett!.style.top = y + 'px'
      etikett!.classList.add('syns')
      window.setTimeout(() => etikett!.classList.remove('syns'), 2400)
    }, 350)
  }

  new IntersectionObserver(([p]) => { synlig = p.isIntersecting }, { threshold: 0.2 }).observe(scen)
  // Första gången efter att alla fönster har tänts.
  timer = window.setTimeout(nasta, 3400)
  void timer

  // Kvarteret sjunker lite långsammare än sidan när man scrollar, så att scenen får djup.
  let vantar = false
  const rulla = () => {
    vantar = false
    const y = Math.min(window.scrollY, hero.offsetHeight)
    hero.style.setProperty('--rull', String(Math.round(y)))
  }
  addEventListener('scroll', () => { if (!vantar) { vantar = true; requestAnimationFrame(rulla) } }, { passive: true })
}

start()
tandVidSyn()
levandeHus()
