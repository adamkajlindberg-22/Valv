// Vilka som har svarat på kallelsen, och om mötet blir beslutsfört med dem som har sagt att de kommer.
// Styrelsen är beslutsför när fler än hälften av de ordinarie ledamöterna är med. En suppleant som går in
// i stället för en ledamot som är borta räknas. Stadgarna kan kräva fler, och det säger texten i appen.

export type Sittande = { personId: string; namn: string; roll: string }
export type Svar = { personId: string; svar: 'kommer' | 'kommer_inte'; kommentar: string | null }
export type Svarslage = {
  kommer: Sittande[]; kommerInte: (Sittande & { kommentar: string | null })[]; inteSvarat: Sittande[]
  ordinarie: number; tjanstgor: number; suppleanterIn: number; behovs: number; beslutsfort: boolean; allaSvarat: boolean
}

const ORDINARIE = ['ordforande', 'sekreterare', 'kassor', 'ledamot']
const ORDNING = [...ORDINARIE, 'suppleant']

export function svarslage(styrelsen: Sittande[], svar: Svar[]): Svarslage {
  // En person med flera uppdrag räknas en gång, med det uppdrag som väger tyngst.
  const unika = new Map<string, Sittande>()
  for (const l of [...styrelsen].filter((x) => ORDNING.includes(x.roll)).sort((a, b) => ORDNING.indexOf(a.roll) - ORDNING.indexOf(b.roll))) {
    if (!unika.has(l.personId)) unika.set(l.personId, l)
  }
  const alla = [...unika.values()]
  const svaret = (p: string) => svar.find((s) => s.personId === p)
  const kommer = alla.filter((l) => svaret(l.personId)?.svar === 'kommer')
  const kommerInte = alla.filter((l) => svaret(l.personId)?.svar === 'kommer_inte').map((l) => ({ ...l, kommentar: svaret(l.personId)?.kommentar ?? null }))
  // En suppleant som inte har svarat väntas inte komma. Därför står bara ordinarie som inte har svarat.
  const inteSvarat = alla.filter((l) => !svaret(l.personId) && ORDINARIE.includes(l.roll))
  const ordinarie = alla.filter((l) => ORDINARIE.includes(l.roll)).length
  const ordKommer = kommer.filter((l) => ORDINARIE.includes(l.roll)).length
  const suppKommer = kommer.length - ordKommer
  const tjanstgor = ordKommer + Math.min(suppKommer, ordinarie - ordKommer)
  const behovs = Math.floor(ordinarie / 2) + 1
  return { kommer, kommerInte, inteSvarat, ordinarie, tjanstgor, suppleanterIn: tjanstgor - ordKommer, behovs, beslutsfort: ordinarie > 0 && tjanstgor >= behovs, allaSvarat: inteSvarat.length === 0 }
}

const TAL = ['noll', 'en', 'två', 'tre', 'fyra', 'fem', 'sex', 'sju', 'åtta', 'nio', 'tio', 'elva', 'tolv']
const tal = (n: number) => TAL[n] ?? String(n)

// En mening om läget, som bara säger det som har hänt: vilka som har svarat, inte vilka som kommer att sitta där.
export function beslutsforText(l: Svarslage): string {
  if (l.ordinarie === 0) return ''
  const krav = `Styrelsen är beslutsför när fler än hälften av de ${tal(l.ordinarie)} ordinarie ledamöterna är med, alltså minst ${tal(l.behovs)}, om inte stadgarna kräver fler.`
  if (l.beslutsfort) return `${tal(l.tjanstgor).replace(/^./, (c) => c.toUpperCase())} har sagt att de kommer${l.suppleanterIn > 0 ? ', räknat med suppleant som går in' : ''}. Det räcker för att mötet ska vara beslutsfört. ${krav}`
  if (l.allaSvarat) return `Alla har svarat, och ${l.tjanstgor === 0 ? 'ingen kommer' : `bara ${tal(l.tjanstgor)} kommer`}. Mötet blir inte beslutsfört. ${krav}`
  return `${l.tjanstgor === 0 ? 'Ingen har sagt att de kommer än.' : `Än så länge har ${tal(l.tjanstgor)} sagt att de kommer.`} ${krav}`
}
