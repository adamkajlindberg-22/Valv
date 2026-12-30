// Hur ett avtal löper. Samma räkning som avtal_loper_till i databasen.

const manaderFram = (iso: string, m: number) => {
  const [y, mm, d] = iso.split('-').map(Number), t = mm - 1 + m
  const ar = y + Math.floor(t / 12), manad = ((t % 12) + 12) % 12
  const sista = new Date(Date.UTC(ar, manad + 1, 0)).getUTCDate()
  return `${ar}-${String(manad + 1).padStart(2, '0')}-${String(Math.min(d, sista)).padStart(2, '0')}`
}

export type Avtalsvillkor = { slut: string | null; uppsagningstid: number | null; forlangs: boolean; forlangning: number | null; uppsagd: string | null }

// Slutet på den period avtalet löper i nu, och sista dagen att säga upp det. Ett avtal som förlängs är bundet en
// period till så fort sista dagen har varit. Räkningen utgår från första slutet, så att den 31:a inte glider.
export function avtalsperiod(a: Avtalsvillkor, idag: string): { loperTill: string | null; sagUppSenast: string | null } {
  const tid = a.uppsagningstid ?? 0
  if (!a.slut) return { loperTill: a.uppsagd ? manaderFram(a.uppsagd, tid) : null, sagUppSenast: null }
  let till = a.slut
  if (a.forlangs && (a.forlangning ?? 0) > 0) {
    for (let n = 1; manaderFram(till, -tid) < (a.uppsagd ?? idag) && n < 1200; n++) till = manaderFram(a.slut, n * a.forlangning!)
  }
  return { loperTill: till, sagUppSenast: a.forlangs ? manaderFram(till, -tid) : null }
}

const TAL = ['noll', 'en', 'två', 'tre', 'fyra', 'fem', 'sex', 'sju', 'åtta', 'nio', 'tio', 'elva', 'tolv']
// 1 blir en månad, 12 ett år, 24 två år, 18 blir 18 månader.
export const periodText = (m: number) =>
  m > 0 && m % 12 === 0 ? (m === 12 ? 'ett år' : `${TAL[m / 12] ?? m / 12} år`) : m === 1 ? 'en månad' : `${TAL[m] ?? m} månader`

// Det som skrivs i formuläret, innan det sparas.
export type Avtalsval = { motpart: string; loper: 'forlangs' | 'upphor' | 'tillsvidare'; slut: string; tid: string; period: string }
export const tomtAvtal: Avtalsval = { motpart: '', loper: 'forlangs', slut: '', tid: '3', period: '' }
export const LOPER: Record<Avtalsval['loper'], string> = {
  forlangs: 'Det förlängs av sig självt om ingen säger upp det',
  upphor: 'Det upphör',
  tillsvidare: 'Det har ingen slutdag, utan löper tills vidare',
}
export const PERIODER = [1, 3, 6, 12, 24, 36, 60]

export const avtalFel = (v: Avtalsval) =>
  !v.motpart.trim() ? 'Skriv vem avtalet är med.'
  : v.loper !== 'tillsvidare' && !v.slut ? 'Välj när avtalet löper ut, så att Styrsam kan påminna i tid.' : ''

export type Avtalsuppgifter = { motpart: string; slut: string | null; uppsagningstid: number | null; forlangs: boolean; forlangning: number | null }
export const tillUppgifter = (v: Avtalsval): Avtalsuppgifter => ({
  motpart: v.motpart.trim(),
  slut: v.loper === 'tillsvidare' ? null : v.slut,
  uppsagningstid: v.loper === 'upphor' ? null : Math.max(0, Math.min(120, parseInt(v.tid, 10) || 0)),
  forlangs: v.loper !== 'upphor',
  forlangning: v.loper === 'forlangs' && v.period ? Number(v.period) : null,
})
export const tillVal = (a: { motpart: string } & Avtalsvillkor): Avtalsval => ({
  motpart: a.motpart,
  loper: !a.slut ? 'tillsvidare' : a.forlangs ? 'forlangs' : 'upphor',
  slut: a.slut ?? '', tid: a.uppsagningstid === null ? '' : String(a.uppsagningstid), period: a.forlangning ? String(a.forlangning) : '',
})
