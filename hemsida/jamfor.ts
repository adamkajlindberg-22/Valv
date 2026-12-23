// Före och efter: två bilder av samma bord ovanpå varandra, och ett handtag som flyttar gränsen mellan dem.
// Handtaget är ett vanligt reglage, så det går att dra i med finger eller mus och att flytta med piltangenterna.
// Utan skript visas bilderna var för sig, med namn under.
const ruta = document.querySelector<HTMLElement>('.jamfor')
const reglage = ruta?.querySelector<HTMLInputElement>('input')
if (ruta && reglage) {
  const lugn = matchMedia('(prefers-reduced-motion: reduce)')
  let rort = false
  const visa = (v: number) => {
    ruta.style.setProperty('--v', String(v / 100))
    ruta.classList.toggle('bara-efter', v < 18)
    ruta.classList.toggle('bara-fore', v > 82)
    ruta.classList.toggle('kant-v', v <= 0)
    ruta.classList.toggle('kant-h', v >= 100)
  }
  const satt = (v: number) => {
    reglage.value = String(v); visa(v)
    reglage.setAttribute('aria-valuetext', v <= 0 ? 'Bara efter' : v >= 100 ? 'Bara före' : `${Math.round(v)} procent före, ${100 - Math.round(v)} procent efter`)
  }
  reglage.addEventListener('input', () => { rort = true; satt(Number(reglage.value)) })
  reglage.addEventListener('pointerdown', () => { rort = true })
  ruta.classList.add('pa')
  // Första gången bilden syns dras gränsen en gång från före till mitten, så att man ser vad handtaget gör.
  if (lugn.matches || !('IntersectionObserver' in window)) satt(50)
  else {
    satt(100)
    const vakt = new IntersectionObserver((h) => {
      if (!h.some((e) => e.isIntersecting)) return
      vakt.disconnect()
      let start = 0
      const steg = (t: number) => {
        if (rort) return
        start ||= t
        const k = Math.min(1, Math.max(0, (t - start - 500) / 1900)), mjuk = k < 0.5 ? 4 * k ** 3 : 1 - (-2 * k + 2) ** 3 / 2
        satt(100 - 54 * mjuk)
        if (k < 1) requestAnimationFrame(steg)
      }
      requestAnimationFrame(steg)
    }, { threshold: 0.45 })
    vakt.observe(ruta)
  }
}
export {}
