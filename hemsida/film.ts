// Filmen på hemsidan: man scrollar genom sex steg, från fakturan som kommer in till rapporten till revisorn.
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

start()
tandVidSyn()
