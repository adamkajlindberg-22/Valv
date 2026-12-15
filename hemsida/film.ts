// Hemsidans rörelser: huset överst som lever, och filmen man scrollar genom i sex steg, från fakturan som kommer in
// till rapporten till revisorn.
// Skriptet räknar bara ut hur långt man har kommit och sätter klasser. Allt som rör sig står i hemsida.css.
// Har man bett om minskade rörelser gör skriptet ingenting av det, och stegen står som en vanlig lista.

const STEG = 6
const html = document.documentElement
html.classList.add('js')

const film = document.querySelector<HTMLElement>('.film')
const lugn = matchMedia('(prefers-reduced-motion: reduce)')

function start() {
  if (!film || lugn.matches) return
  html.classList.add('rorlig')
  const prickar = [...film.querySelectorAll<HTMLButtonElement>('.film-prickar button')]
  const tal = [...film.querySelectorAll<HTMLElement>('[data-rakna]')]
  let nu = -1
  let vantar = false

  const langd = () => film.offsetHeight - innerHeight

  function rita() {
    vantar = false
    const p = Math.min(1, Math.max(0, -film!.getBoundingClientRect().top / Math.max(1, langd())))
    const del = p * (STEG + 1)
    // Första delen är huset som man zoomar in i. Sedan ett steg per del.
    film!.style.setProperty('--zoom', Math.min(1, del).toFixed(3))
    const steg = Math.min(STEG, Math.floor(del))
    if (steg === nu) return
    nu = steg
    film!.dataset.steg = String(steg)
    for (let i = 1; i <= STEG; i++) film!.classList.toggle('e' + i, i <= steg)
    prickar.forEach((b, i) => {
      b.classList.toggle('nadd', i + 1 <= steg)
      if (i + 1 === steg) b.setAttribute('aria-current', 'step')
      else b.removeAttribute('aria-current')
    })
    if (steg === STEG) rakna()
  }

  // Siffrorna i rapporten räknas upp från noll när man kommer fram till sista steget.
  function rakna() {
    const borjan = performance.now()
    const tick = (t: number) => {
      const k = Math.min(1, (t - borjan - 900) / 900)
      for (const el of tal) el.textContent = String(Math.round(Number(el.dataset.rakna) * Math.max(0, 1 - (1 - k) ** 3)))
      if (k < 1) requestAnimationFrame(tick)
    }
    requestAnimationFrame(tick)
  }

  const begar = () => { if (!vantar) { vantar = true; requestAnimationFrame(rita) } }
  addEventListener('scroll', begar, { passive: true })
  addEventListener('resize', begar)
  rita()

  // Prickarna hoppar till mitten av ett steg.
  for (const b of prickar) {
    b.addEventListener('click', () => {
      const s = Number(b.dataset.till)
      scrollTo({ top: film!.offsetTop + ((s + 0.5) / (STEG + 1)) * langd(), behavior: 'smooth' })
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
  'Avtalet sades upp i tid', 'Den nya ledamoten är inbjuden', 'Fakturan är betald', 'Ett falskt bankgiro stoppades']

function levandeHus() {
  const hero = document.querySelector<HTMLElement>('.hs-hero')
  const scen = hero?.querySelector<HTMLElement>('.hs-scen')
  const etikett = scen?.querySelector<HTMLElement>('.hs-etikett')
  const text = etikett?.querySelector<HTMLElement>('.hs-etikett-text')
  const fonster = [...(scen?.querySelectorAll<SVGGElement>('.hus .hus-f') ?? [])]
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
        for (const f of [pa, av]) { const r = f.querySelector('rect'); if (r) { r.style.animation = 'none'; r.style.transitionDelay = '0s' } }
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

  // Himlen och huset rör sig lite olika fort när man scrollar, så att scenen får djup.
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
