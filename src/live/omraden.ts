// Menyns fem områden. Samma namn står i menyn och överst på varje sida, så att man ser var man är.
export const OMRADEN = {
  moten: { namn: 'Möten och beslut', ikon: 'moten' },
  pengar: { namn: 'Ekonomi', ikon: 'ekonomi' },
  huset: { namn: 'Huset och pappren', ikon: 'huset' },
  kontroll: { namn: 'Kontroll', ikon: 'sigill' },
  du: { namn: 'Föreningen och du', ikon: 'medlemmar' },
} as const

const SIDANS_OMRADE: Record<string, keyof typeof OMRADEN> = {
  moten: 'moten', protokoll: 'moten', beslut: 'moten', forslag: 'moten', stamma: 'moten', underlag: 'moten',
  dokument: 'huset', aret: 'huset', underhall: 'huset', besiktningar: 'huset', kommande: 'huset', handelse: 'huset',
  budget: 'pengar', lan: 'pengar', offerter: 'pengar', leverantorer: 'pengar',
  avstamning: 'kontroll', kontroll: 'kontroll', revisorsfragor: 'kontroll', forvaltning: 'kontroll', rutin: 'kontroll', jav: 'kontroll', behorigheter: 'kontroll',
  styrelsen: 'du', nyheter: 'du', styrelsear: 'du', ny: 'du', foreningen: 'du', installningar: 'du', ansokningar: 'du', platser: 'du', tycktill: 'du', abonnemang: 'du', overlamning: 'du',
}

export const omradeFor = (sida: string) => (SIDANS_OMRADE[sida] ? OMRADEN[SIDANS_OMRADE[sida]] : null)
