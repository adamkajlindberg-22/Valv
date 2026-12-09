// Tar bort startbilden i index.html när appen är redo att visa något.
// Har den inte hunnit synas tas den bort direkt, så att en snabb start inte blinkar.
// Har bågarna börjat ritas får de rita klart, och sedan tonar bilden ut.
let klar = false

declare global { interface Window { valvStartSyns?: number } }

export function startKlar() {
  if (klar) return
  klar = true
  const el = document.getElementById('start')
  if (!el) return
  if (!window.valvStartSyns) { el.remove(); return }
  const kvar = window.valvStartSyns + 850 - performance.now()
  window.setTimeout(() => {
    el.classList.add('ut')
    window.setTimeout(() => el.remove(), 320)
  }, Math.max(0, kvar))
}
