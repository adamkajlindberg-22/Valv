import type { Lan } from './data'

// Enkel räkning på lånen. Styrsam räknar på det som är inskrivet och ger inga råd om räntor eller bindningstider.
export type Lansumma = { skuld: number; snittranta: number | null; rantaPerAr: number; procentenhet: number; amortering: number; rorligt: number; perKvm: number | null; utanRanta: number }
export function summera(l: Lan[], boarea: number | null): Lansumma {
  const skuld = l.reduce((s, x) => s + x.belopp, 0)
  const med = l.filter((x) => x.ranta != null)
  const skuldMed = med.reduce((s, x) => s + x.belopp, 0)
  const rantaPerAr = med.reduce((s, x) => s + x.belopp * x.ranta! / 100, 0)
  return {
    skuld, rantaPerAr, snittranta: skuldMed > 0 ? rantaPerAr / skuldMed * 100 : null, procentenhet: skuld / 100,
    amortering: l.reduce((s, x) => s + (x.amortering ?? 0), 0), rorligt: l.filter((x) => !x.bundenTill).reduce((s, x) => s + x.belopp, 0),
    perKvm: boarea && boarea > 0 ? skuld / boarea : null, utanRanta: l.length - med.length,
  }
}
// Hur stor del av skulden som ska bindas om varje år. Rörliga lån står först.
export function omsattning(l: Lan[]): { namn: string; belopp: number; andel: number }[] {
  const skuld = l.reduce((s, x) => s + x.belopp, 0)
  const m = new Map<string, number>()
  for (const x of l) { const k = x.bundenTill ? x.bundenTill.slice(0, 4) : ''; m.set(k, (m.get(k) ?? 0) + x.belopp) }
  return [...m].sort((a, b) => a[0].localeCompare(b[0])).map(([k, belopp]) => ({ namn: k || 'Rörlig ränta', belopp, andel: skuld > 0 ? belopp / skuld : 0 }))
}
// "6 200 000 kr" och "2,85 %" som tal. Tomt blir null, och det som inte är ett tal blir NaN.
export const tal = (t: string): number | null => {
  const s = t.replace(/[\s\u00a0]|kr|%|procent|kvm|m²/gi, '').replace(',', '.')
  return s === '' ? null : /^\d+(\.\d+)?$/.test(s) ? Number(s) : NaN
}
export const procent = (n: number) => `${n.toLocaleString('sv-SE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} procent`
