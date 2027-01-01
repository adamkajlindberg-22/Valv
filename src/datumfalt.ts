/* Den som skriver årtalet med två siffror menar det här århundradet. Webbläsaren läser 27 som år 0027, och då säger
   appen att dagen redan har varit, eller sparar en dag för två tusen år sedan. Rättas när man lämnar fältet eller trycker Enter.
   Gäller varje datumfält, också de boendes formulär. */
export const heltArtal = (v: string) => (/^00\d\d-\d\d-\d\d$/.test(v) ? `20${v.slice(2)}` : v)

const ratta = (e: Event) => {
  const el = e.target
  if (!(el instanceof HTMLInputElement) || el.type !== 'date') return
  if (e instanceof KeyboardEvent && e.key !== 'Enter') return
  const nytt = heltArtal(el.value)
  if (nytt === el.value) return
  // React minns fältets förra värde. Skrivs det genom elementets egen egenskap märks ändringen som när man skriver själv.
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set?.call(el, nytt)
  el.dispatchEvent(new Event('input', { bubbles: true }))
}

export function startaDatumfalt() {
  document.addEventListener('focusout', ratta, true)
  document.addEventListener('keydown', ratta, true)
}
