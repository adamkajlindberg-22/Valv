// Styrsams pris per år, efter föreningens storlek. Det enda stället i appen där priset står.
// Samma tabell finns i databasen (public.pris_per_ar), som räknar priset vid beställningen.
// Testet i supabase/tests/rls_test.sql jämför dem. Ändras priset ändras båda.
// Priset anges exklusive moms, eftersom Styrsam säljs till föreningar. Momsen läggs till på fakturan,
// och appen visar alltid vad fakturan blir med moms.

export const MOMS = 0.25

export type Prisniva = { upptill: number | null; text: string; exklMoms: number }

export const PRISER: Prisniva[] = [
  { upptill: 15, text: 'Upp till 15 hushåll, och samfälligheter', exklMoms: 1500 },
  { upptill: 40, text: '16–40 hushåll', exklMoms: 3500 },
  { upptill: 120, text: '41–120 hushåll', exklMoms: 7000 },
  { upptill: null, text: 'Fler än 120 hushåll', exklMoms: 12000 },
]

export function prisniva(typ: string, hushall: number): Prisniva {
  if (typ === 'samfallighet') return PRISER[0]
  return PRISER.find((p) => p.upptill === null || hushall <= p.upptill) ?? PRISER[PRISER.length - 1]
}

export const momsPa = (exkl: number) => Math.round(exkl * MOMS)
export const inklMoms = (exkl: number) => exkl + momsPa(exkl)

// Den version av villkoren som godkänns vid beställningen. Byts när villkoren ändras.
export const VILLKOR_VERSION = '2027-01-utkast'
