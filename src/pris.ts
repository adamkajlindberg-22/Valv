// Valvs pris per år, efter föreningens storlek. Det enda stället i appen där priset står.
// Samma tabell finns i databasen (public.pris_per_ar), som räknar priset vid beställningen.
// Testet i supabase/tests/rls_test.sql jämför dem. Ändras priset ändras båda.
// Priset visas inklusive moms, eftersom de flesta föreningar inte kan dra av momsen.

export const MOMS = 0.25

export type Prisniva = { upptill: number | null; text: string; inklMoms: number }

export const PRISER: Prisniva[] = [
  { upptill: 15, text: 'Upp till 15 hushåll, och samfälligheter', inklMoms: 1900 },
  { upptill: 40, text: '16–40 hushåll', inklMoms: 4400 },
  { upptill: 120, text: '41–120 hushåll', inklMoms: 8800 },
  { upptill: null, text: 'Fler än 120 hushåll', inklMoms: 15000 },
]

export function prisniva(typ: string, hushall: number): Prisniva {
  if (typ === 'samfallighet') return PRISER[0]
  return PRISER.find((p) => p.upptill === null || hushall <= p.upptill) ?? PRISER[PRISER.length - 1]
}

export const exklMoms = (inkl: number) => Math.round(inkl / (1 + MOMS))
export const momsDel = (inkl: number) => inkl - exklMoms(inkl)

// Den version av villkoren som godkänns vid beställningen. Byts när villkoren ändras.
export const VILLKOR_VERSION = '2027-01-utkast'
