import type { Protokoll, Uttag } from './data'
import { aretsAnsokningar, type Ansokan } from './ansokan.ts'
import { platsmening, type Plats, type Slag as Platsslag } from './platser.ts'
import { raknaKontroll, type Period } from './kontroll.ts'
import { procent, summera } from './lan.ts'

/* Underlag till förvaltningsberättelsen: det som Styrsam vet om året, sammanställt i text som styrelsen
   kan klistra in och skriva om. Allt räknas ur det som är sparat. Siffrorna i årsredovisningen kommer ur
   bokföringen, som Styrsam inte ser, och det står på sidan. */

type Rad = Record<string, unknown>
export type Avsnitt = { id: string; rubrik: string; inledning?: string; rader: string[]; tomt: string }
export type Underlag = { period: Period; avsnitt: Avsnitt[] }

const ROLL: Record<string, string> = { ordforande: 'ordförande', sekreterare: 'sekreterare', kassor: 'kassör', ledamot: 'ledamot', suppleant: 'suppleant', revisor: 'revisor' }
const ORDNING = ['ordforande', 'sekreterare', 'kassor', 'ledamot', 'suppleant', 'revisor']
const TYP: Record<string, string> = {
  ovk: 'Ventilation (OVK)', hiss: 'Hiss', brandskydd: 'Brandskydd', energideklaration: 'Energideklaration', radon: 'Radon',
  portar: 'Motordrivna portar', lekplats: 'Lekplats', el: 'Elanläggningen', annat: 'Besiktning',
}
const RESULTAT: Record<string, string> = { utan: 'utan anmärkning', med: 'med anmärkningar', underkand: 'inte godkänd' }

const str = (v: unknown) => (v == null ? '' : String(v))
const tal = (v: unknown) => Number(v ?? 0)
const dagAv = (v: unknown) => { const s = str(v); return s.length > 10 ? new Date(s).toLocaleDateString('sv-SE', { timeZone: 'Europe/Stockholm' }) : s }
const MANAD = ['januari', 'februari', 'mars', 'april', 'maj', 'juni', 'juli', 'augusti', 'september', 'oktober', 'november', 'december']
// Datum i löpande text: 14 mars 2026.
export const langDag = (iso: string) => (/^\d{4}-\d{2}-\d{2}$/.test(iso) ? `${Number(iso.slice(8))} ${MANAD[Number(iso.slice(5, 7)) - 1]} ${iso.slice(0, 4)}` : iso)
const kr = (n: number) => `${Math.round(n).toLocaleString('sv-SE').replace(/[\u00a0\u202f]/g, ' ')} kr`
const antal = (n: number, en: string, flera: string) => (n === 1 ? en : `${n} ${flera}`)
const inom = (d: string, p: Period) => d !== '' && d >= p.fran && d <= p.till
const punkt = (t: string) => (/[.!?]$/.test(t.trim()) ? t.trim() : `${t.trim()}.`)

export function raknaUnderlag(u: Uttag, protokoll: Protokoll[], period: Period, idag: string): Underlag {
  const namn = (id: unknown) => (typeof id === 'string' ? u.personer[id] ?? 'Borttagen person' : 'Okänd person')
  const avsnitt: Avsnitt[] = []

  // Styrelsen: alla som har haft ett uppdrag någon dag i perioden, med dagen de tillträdde eller lämnade om den ligger i perioden.
  const uppdrag = u.styrelsen
    .map((r) => ({ roll: str(r.roll), namn: namn(r.person_id), fran: dagAv(r.mandat_fran), till: r.mandat_till == null ? '' : dagAv(r.mandat_till) }))
    .filter((r) => ORDNING.includes(r.roll) && (r.fran === '' || r.fran <= period.till) && (r.till === '' || r.till >= period.fran))
    .sort((a, b) => ORDNING.indexOf(a.roll) - ORDNING.indexOf(b.roll) || a.namn.localeCompare(b.namn, 'sv'))
  avsnitt.push({
    id: 'styrelsen', rubrik: 'Styrelse och revisor', inledning: 'Under perioden har följande personer haft uppdrag i föreningen.',
    rader: uppdrag.map((r) => {
      const delar = [`${r.namn}, ${ROLL[r.roll]}`]
      if (r.fran > period.fran) delar.push(`från ${langDag(r.fran)}`)
      if (r.till !== '' && r.till < period.till) delar.push(`till ${langDag(r.till)}`)
      return delar.join(', ')
    }),
    tomt: 'Ingen i styrelsen är inlagd i Styrsam för perioden.',
  })

  // Möten: protokoll som är klara eller justerade, och stämman om den låg i perioden.
  const klara = protokoll.filter((p) => p.status !== 'utkast' && inom(p.datum, period)).sort((a, b) => a.datum.localeCompare(b.datum))
  const moten: string[] = []
  if (klara.length > 0) moten.push(`Styrelsen har haft ${antal(klara.length, 'ett sammanträde', 'sammanträden')} med protokoll i Styrsam: ${klara.map((p) => langDag(p.datum)).join(', ')}.`)
  for (const s of u.stammor) {
    const d = dagAv(s.datum)
    if (inom(d, period)) moten.push(d <= idag ? `Föreningsstämma hölls ${langDag(d)}${str(s.plats) ? `, ${str(s.plats)}` : ''}.` : `Föreningsstämma är planerad till ${langDag(d)}.`)
  }
  avsnitt.push({ id: 'moten', rubrik: 'Sammanträden och stämma', rader: moten, tomt: 'Inga protokoll eller stämmor finns i Styrsam för perioden.' })

  // Beslut: ur protokollen, och de som fattades mellan mötena.
  const beslut: { dag: string; text: string }[] = []
  for (const p of klara) for (const pk of p.innehall.punkter) for (const b of pk.beslut) {
    if (!b.text?.trim()) continue
    const res = (b.reservationer ?? []).filter((r) => r.person).map((r) => namn(r.person))
    beslut.push({ dag: p.datum, text: `${langDag(p.datum)}: ${punkt(b.text)}${res.length ? ` Reservation av ${res.join(' och ')}.` : ''}` })
  }
  for (const f of u.forslag) {
    const d = dagAv(f.avgjort)
    if (f.status === 'beslutat' && inom(d, period)) beslut.push({ dag: d, text: `${langDag(d)}, mellan möten: ${punkt(str(f.text))}` })
  }
  beslut.sort((a, b) => a.dag.localeCompare(b.dag))
  avsnitt.push({
    id: 'beslut', rubrik: 'Styrelsens beslut', inledning: 'Välj ut de beslut som är väsentliga för medlemmarna. Alla behöver inte stå i förvaltningsberättelsen.',
    rader: beslut.map((b) => b.text), tomt: 'Inga beslut finns i protokollen i Styrsam för perioden.',
  })

  // Underhåll: det som är märkt som gjort under periodens år, och det som är planerat de fem följande åren.
  const arFran = Number(period.fran.slice(0, 4)); const arTill = Number(period.till.slice(0, 4))
  const post = (r: Rad) => `${str(r.komponent)}: ${str(r.atgard).replace(/\.$/, '')}${r.kostnad != null ? `, ${kr(tal(r.kostnad))}` : ''}`
  const gjort = u.underhall.filter((r) => r.genomfort === true && tal(r.genomfort_ar) >= arFran && tal(r.genomfort_ar) <= arTill)
  const planerat = u.underhall.filter((r) => r.genomfort !== true && r.planerat_ar != null && tal(r.planerat_ar) > arTill && tal(r.planerat_ar) <= arTill + 5)
    .sort((a, b) => tal(a.planerat_ar) - tal(b.planerat_ar))
  avsnitt.push({
    id: 'underhall', rubrik: 'Underhåll',
    rader: [
      ...gjort.map((r) => `Genomfört: ${post(r)}.`),
      ...planerat.map((r) => `Planerat ${tal(r.planerat_ar)}: ${post(r)}.`),
    ],
    tomt: 'Underhållsplanen i Styrsam har inget som är gjort under perioden eller planerat de närmaste fem åren.',
  })

  // Besiktningar som gjordes i perioden, och anmärkningar som står öppna.
  const bes = u.besiktningar.filter((b) => inom(dagAv(b.utford), period)).sort((a, b) => dagAv(a.utford).localeCompare(dagAv(b.utford)))
  const oppna = u.anmarkningar.filter((a) => a.atgardad == null).length
  const besRader = bes.map((b) => `${TYP[str(b.typ)] ?? 'Besiktning'}, ${str(b.namn)}: ${langDag(dagAv(b.utford))}, ${RESULTAT[str(b.resultat)] ?? ''}.`)
  if (oppna > 0 && u.besiktningar.length > 0) besRader.push(oppna === 1 ? 'En anmärkning från besiktningarna är inte åtgärdad i dag.' : `${oppna} anmärkningar från besiktningarna är inte åtgärdade i dag.`)
  avsnitt.push({ id: 'besiktningar', rubrik: 'Besiktningar', rader: besRader, tomt: 'Inga besiktningar är inlagda i Styrsam för perioden.' })

  // Andrahand, ombyggnader och nya medlemmar som styrelsen har avgjort i perioden. Bara antal, inga namn.
  if (str(u.forening?.typ) !== 'samfallighet') {
    const l = (u.ansokningar ?? []).map((r) => ({ slag: str(r.slag), status: str(r.status), beslutDatum: dagAv(r.beslut_datum) || null, fran: dagAv(r.fran), till: dagAv(r.till), avslutad: dagAv(r.avslutad) || null }) as unknown as Ansokan)
    const s = aretsAnsokningar(l, period.fran, period.till), rader: string[] = []
    if (s.medlemmar > 0) rader.push(`Styrelsen har beviljat medlemskap ${s.medlemmar === 1 ? 'vid en överlåtelse' : `vid ${s.medlemmar} överlåtelser`}.`)
    if (s.andrahand > 0) rader.push(`Styrelsen har beviljat ${antal(s.andrahand, 'en ansökan', 'ansökningar')} om uthyrning i andra hand.`)
    if (s.uthyrdaVidSlutet > 0) rader.push(`${period.till < idag ? 'Vid periodens slut var' : `Den ${langDag(period.till)} är`} ${antal(s.uthyrdaVidSlutet, 'en lägenhet uthyrd', 'lägenheter uthyrda')} i andra hand med styrelsens tillstånd.`)
    if (s.ombyggnad > 0) rader.push(`Styrelsen har beviljat ${antal(s.ombyggnad, 'en ombyggnad i en lägenhet', 'ombyggnader i lägenheter')}.`)
    if (s.nej > 0) rader.push(`${s.nej === 1 ? 'En ansökan har' : `${s.nej} ansökningar har`} fått nej.`)
    avsnitt.push({ id: 'ansokningar', rubrik: 'Medlemmar och lägenheter', inledning: 'Räknat på de ansökningar som ligger i Styrsam. Är någon överlåtelse eller uthyrning skött på annat sätt lägger ni till den.', rader, tomt: 'Inga ansökningar är avgjorda i Styrsam under perioden.' })
  }

  // P-platser, garage och förråd: bara hur många de är.
  const mening = platsmening((u.platser ?? []).map((r) => ({ slag: str(r.slag) as Platsslag }) as Plats))
  if (mening) avsnitt.push({ id: 'platser', rubrik: 'Platser', rader: [mening], tomt: '' })

  // Lånen som de är inskrivna i dag, och budgetarna som styrelsen antog i perioden. Skulden på räkenskapsårets sista dag står i bokföringen.
  const lan = u.lan.map((r) => ({ id: str(r.id), namn: str(r.namn), kreditgivare: str(r.kreditgivare) || null, belopp: tal(r.belopp), ranta: r.ranta == null ? null : tal(r.ranta), bundenTill: str(r.bunden_till) || null, amortering: null, anteckning: null }))
    .sort((a, b) => b.belopp - a.belopp)
  const sam = str(u.forening?.typ) === 'samfallighet'
  const pengar: string[] = []
  if (lan.length > 0) {
    const s = summera(lan, sam || u.forening?.boarea == null ? null : tal(u.forening.boarea))
    pengar.push(`Lånen är ${lan.length === 1 ? '' : 'sammanlagt '}${kr(s.skuld)} enligt det som är inskrivet i Styrsam ${langDag(idag)}.${s.perKvm == null ? '' : ` Det är ${kr(s.perKvm)} per kvadratmeter upplåten med bostadsrätt.`}`)
    for (const l of lan) pengar.push(`${[l.namn, l.kreditgivare].filter(Boolean).join(', ')}: ${kr(l.belopp)}, ${!l.bundenTill ? 'rörlig ränta' : l.ranta == null ? 'räntan' : 'ränta'}${l.ranta == null ? '' : ` ${procent(l.ranta)}`}${l.bundenTill ? `${l.ranta == null ? '' : ','} bunden till ${langDag(l.bundenTill)}` : ''}.`)
  }
  for (const b of [...u.budgetar].sort((x, y) => tal(x.ar) - tal(y.ar))) {
    const d = dagAv(b.antagen), h = tal(b.hojning)
    if (!inom(d, period)) continue
    const vad = sam ? 'Medlemmarnas avgifter' : 'Årsavgiften'
    pengar.push(`Budgeten för ${tal(b.ar)} antogs ${langDag(d)}. ${h === 0 ? `${vad} är ${sam ? 'oförändrade' : 'oförändrad'}.` : `${vad} ${h > 0 ? 'höjs' : 'sänks'} med ${Math.abs(h).toLocaleString('sv-SE')} procent.`}`)
  }
  avsnitt.push({
    id: 'lan', rubrik: 'Lån och avgifter', inledning: 'Skulden på räkenskapsårets sista dag och årets ränta hämtar ni ur bokföringen.',
    rader: pengar, tomt: 'Inga lån är inskrivna i Styrsam, och ingen budget antogs under perioden.',
  })

  // Kontrollen av fakturorna, med samma räkning som kontrollrapporten.
  const k = raknaKontroll(u, period)
  const kontroll: string[] = []
  if (k.alla.antal > 0) {
    kontroll.push(`${antal(k.alla.antal, 'En faktura', 'fakturor')} på sammanlagt ${kr(k.alla.summa)} har lagts in i Styrsam, och ${k.attesterade.antal === k.alla.antal ? (k.alla.antal === 1 ? 'den är attesterad' : 'alla är attesterade') : k.attesterade.antal === 1 ? 'en av dem är attesterad' : `${k.attesterade.antal} av dem är attesterade`} enligt föreningens attestordning.`)
    if (k.sparrar.length > 0) kontroll.push(`${k.sparrar.length === 1 ? 'En faktura stoppades' : `${k.sparrar.length} fakturor stoppades`} tills någon i styrelsen hade kontrollerat bankgirot med leverantören.`)
    if (k.misstankta.length > 0) kontroll.push(`${k.misstankta.length === 1 ? 'En faktura avvisades' : `${k.misstankta.length} fakturor avvisades`} som misstänkt bedrägeri och betalades inte.`)
  }
  // Avstämningarna mot banken: utbetalningar i perioden, och hur många som avvek.
  const rader = u.bankrader.filter((r) => inom(dagAv(r.datum), period))
  if (rader.length > 0) {
    const avvek = rader.filter((r) => r.utfall === 'inte_attesterad' || r.utfall === 'fore_attest' || r.utfall === 'dubbel' || r.varnat === true || r.annat_bankgiro != null)
    const utan = rader.filter((r) => (r.utfall !== 'attesterad' || r.varnat === true || r.annat_bankgiro != null) && r.forklarad == null)
    kontroll.push(`${antal(rader.length, 'En utbetalning', 'utbetalningar')} från föreningens konto har jämförts med de attesterade fakturorna. ${avvek.length === 0 ? 'Ingen avvek.' : avvek.length === 1 ? 'En avvek.' : `${avvek.length} avvek.`}${utan.length > 0 ? ` ${utan.length === 1 ? 'En utbetalning saknar' : `${utan.length} utbetalningar saknar`} förklaring i dag.` : avvek.length > 0 ? ' Styrelsen har skrivit en förklaring till varje.' : ''}`)
  }
  avsnitt.push({ id: 'kontroll', rubrik: 'Kontroll av fakturor och betalningar', rader: kontroll, tomt: 'Inga fakturor eller utbetalningar finns i Styrsam för perioden.' })

  return { period, avsnitt }
}

// Underlaget som ren text, för att klistra in i årsredovisningen.
export function underlagText(u: Underlag, foreningNamn: string): string {
  const delar = [`Underlag till förvaltningsberättelsen, ${foreningNamn}`, `Perioden ${langDag(u.period.fran)} till ${langDag(u.period.till)}`]
  for (const a of u.avsnitt) {
    if (a.rader.length === 0) continue
    delar.push('', a.rubrik, ...a.rader.map((r) => (a.id === 'moten' || a.id === 'kontroll' ? r : `– ${r}`)))
  }
  return delar.join('\n')
}

// Perioderna att välja mellan: förra kalenderåret och det här året hittills.
export function underlagPerioder(idag: string): { id: string; namn: string; period: Period }[] {
  const ar = Number(idag.slice(0, 4))
  return [
    { id: String(ar - 1), namn: `Kalenderåret ${ar - 1}`, period: { fran: `${ar - 1}-01-01`, till: `${ar - 1}-12-31` } },
    { id: String(ar), namn: `${ar}, hittills`, period: { fran: `${ar}-01-01`, till: idag } },
  ]
}
