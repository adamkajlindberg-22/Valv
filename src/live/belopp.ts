/* Kronor så som folk skriver dem. En punkt med tre siffror efter är tusental, "250.000" är alltså 250 000.
   Ett komma eller en punkt med en eller två siffror efter är ören. Tomt blir null, allt annat blir NaN. */
export const krTal = (t: string): number | null => {
  const s = t.replace(/[\s\u00a0\u202f]|kronor|kr\.?|:-|kvm|m²/gi, '')
  if (s === '') return null
  if (/^\d{1,3}(\.\d{3})+(,\d{1,2})?$/.test(s)) return Number(s.replace(/\./g, '').replace(',', '.'))
  if (/^\d{1,3}(,\d{3})+(\.\d{1,2})?$/.test(s)) return Number(s.replace(/,/g, ''))
  return /^\d+([.,]\d{1,2})?$/.test(s) ? Number(s.replace(',', '.')) : NaN
}
