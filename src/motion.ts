// Rörelsesystemet. Samma kurva överallt: bromsar in mot slutet, inga studsar.
export const ease = [0.2, 0, 0, 1] as const

export const tempo = {
  snabb: 0.12, // knapptryck, växlar, markeringar
  normal: 0.22, // kort som visas, menyer, flikar
  lugn: 0.36, // sidbyten, stora paneler, sigillet
} as const

export const t = (d: keyof typeof tempo, extra: object = {}) => ({ duration: tempo[d], ease, ...extra })

// Idag-sidan vaknar: korten glider upp 8 px, ett i taget med 60 ms mellanrum.
export const lista = {
  dold: {},
  synlig: { transition: { staggerChildren: 0.06 } },
}
export const kort = {
  dold: { opacity: 0, y: 8 },
  synlig: { opacity: 1, y: 0, transition: t('normal') },
}
