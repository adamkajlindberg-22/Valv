// Styrsams pris per år, efter föreningens storlek. Det enda stället i appen där priset står.
// Samma tabell finns i databasen (public.pris_per_ar), som räknar priset vid beställningen.
// Testet i supabase/tests/rls_test.sql jämför dem. Ändras priset ändras båda.
// Priset avtalas exklusive moms, eftersom Styrsam säljs till föreningar. De flesta föreningar kan inte
// dra av momsen, så appen visar alltid först vad fakturan blir med moms.

export const MOMS = 0.25

export type Prisniva = { upptill: number | null; text: string; exklMoms: number }

// Bostadsrättsföreningar, efter antal hushåll. Stegen är små, så att ett hushåll till aldrig dubblar priset.
export const PRISER: Prisniva[] = [
  { upptill: 15, text: 'Upp till 15 hushåll', exklMoms: 1600 },
  { upptill: 30, text: '16–30 hushåll', exklMoms: 2800 },
  { upptill: 50, text: '31–50 hushåll', exklMoms: 4000 },
  { upptill: 80, text: '51–80 hushåll', exklMoms: 5600 },
  { upptill: 120, text: '81–120 hushåll', exklMoms: 7200 },
  { upptill: null, text: 'Fler än 120 hushåll', exklMoms: 9600 },
]

// Samfälligheter, efter antal fastigheter.
export const SAMF_PRISER: Prisniva[] = [
  { upptill: 30, text: 'Samfällighet, upp till 30 fastigheter', exklMoms: 1200 },
  { upptill: 100, text: 'Samfällighet, 31–100 fastigheter', exklMoms: 2400 },
  { upptill: null, text: 'Samfällighet, fler än 100 fastigheter', exklMoms: 3600 },
]

export function prisniva(typ: string, hushall: number): Prisniva {
  const tabell = typ === 'samfallighet' ? SAMF_PRISER : PRISER
  return tabell.find((p) => p.upptill === null || hushall <= p.upptill) ?? tabell[tabell.length - 1]
}

export const momsPa = (exkl: number) => Math.round(exkl * MOMS)
export const inklMoms = (exkl: number) => exkl + momsPa(exkl)

// Den version av villkoren som godkänns vid beställningen. Byts när villkoren ändras.
export const VILLKOR_VERSION = '2027-01-utkast-10'
