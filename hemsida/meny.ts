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

// Den som hittar hit behöver ofta visa sidan för fler. På telefonen öppnas den egna delningen, annars ett färdigt mejl.
const dela = document.querySelector<HTMLAnchorElement>('[data-dela]')
if (dela && typeof navigator.share === 'function' && matchMedia('(pointer: coarse)').matches) {
  dela.addEventListener('click', (e) => {
    e.preventDefault()
    const url = document.querySelector<HTMLLinkElement>('link[rel=canonical]')!.href
    navigator.share({ title: 'Styrsam', text: 'Jag hittade Styrsam, där styrelsens fakturor, möten, protokoll och ärenden finns på ett ställe. Det går att prova utan konto.', url })
      .catch((fel: Error) => { if (fel.name !== 'AbortError') location.href = dela.href })
  })
}
export {}
