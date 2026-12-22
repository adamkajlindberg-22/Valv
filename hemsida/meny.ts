// Menyn ligger överst på sidan och rullar bort. Så fort man rullar uppåt kommer den tillbaka, var man än är.
const huvud = document.querySelector<HTMLElement>('.hs-huvud')
if (huvud) {
  let forra = scrollY
  addEventListener('scroll', () => {
    const y = scrollY
    if (y < 8) huvud.classList.remove('fast', 'visa')
    else if (y > innerHeight * 0.6 && !huvud.classList.contains('fast')) {
      huvud.style.transition = 'none'; huvud.classList.add('fast'); void huvud.offsetHeight; huvud.style.transition = ''   // annars blinkar den till
    }
    if (Math.abs(y - forra) < 6) return
    huvud.classList.toggle('visa', y < forra && huvud.classList.contains('fast'))
    forra = y
  }, { passive: true })
}
export {}
