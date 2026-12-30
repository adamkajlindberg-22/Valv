import type { Uttag } from './data'
import { arNu, arsnamn, period as arsperiod } from './budget.ts'
import { rutinVersion } from './rutin.ts'

/* Kontrollrapporten: hur fakturorna som har lagts in i Styrsam har kontrollerats under en period.
   Allt räknas ur det som är sparat. Rapporten säger ingenting om banken, som Styrsam inte ser. */

type Rad = Record<string, unknown>
export type Period = { fran: string; till: string }
export type Summa = { antal: number; summa: number }
export type Sparr = {
  leverantor: string; fakturanummer: string; belopp: number; inkom: string
  // 'bekraftat': någon har kontrollerat bankgirot och fakturan har gått vidare. 'sparrad': den är stoppad i dag.
  lage: 'bekraftat' | 'sparrad' | 'avvisad'
  // Varför den stoppades. Bara 'bankgiro' är ett nytt, ändrat eller varnat bankgiro.
  skal: 'bankgiro' | 'leverantor' | 'okand'
  bekraftatAv: string | null
  samtal: string | null
  samtalDag: string | null
}
export type Kontroll = {
  period: Period
  alla: Summa; attesterade: Summa; vantar: Summa; sparradeNu: Summa; avvisade: Summa
  // Gränsen den sista dagen i perioden, och dagarna då den ändrades under perioden.
  grans: number
  gransandringar: { dag: string; fran: number; till: number }[]
  // Attesterade fakturor som krävde två attester, och varför. De uppdelade hörde ihop med andra från samma leverantör.
  tva: Summa & { overGrans: number; nyttBankgiro: number; uppdelade: number }
  sparrar: Sparr[]
  // Avvisade fakturor med vem som avvisade dem och varför.
  avvisadeLista: { leverantor: string; fakturanummer: string; belopp: number; av: string; orsak: string; dag: string }[]
  // Fakturor som märktes som misstänkt bedrägeri, om de redan var betalda då, och om en andra ordinarie ledamot bekräftade misstanken.
  misstankta: { leverantor: string; fakturanummer: string; belopp: number; bankgiro: string; av: string; dag: string; orsak: string; bekraftadAv: string | null; betald: string | null }[]
  // Attesterade fakturor där ingen i styrelsen sa vad de gällde. Revisorn kan fråga om dem.
  utanGrund: Summa & { lista: string[] }
  attesterare: { namn: string; antal: number }[]
  betalarSjalv: boolean | null
  betalda: Summa; inteBetalda: Summa
  // Jäv, rutinen mot bedrägerier och behörigheter utanför Styrsam, för styrelsen den sista dagen i perioden.
  styrning: {
    ar: number; styrelsen: number
    javLamnat: string[]; javSaknas: string[]; javAktiva: { namn: string; leverantor: string; beskrivning: string }[]
    rutinLast: string[]; rutinInte: string[]
    behorigheterKvar: { namn: string; typ: string }[]
  }
  // Avstämningen mot banken: utbetalningar i perioden som styrelsen har laddat upp, och de som avvek. Saknas om inget är uppladdat.
  bank: {
    antal: number; summa: number; stammer: number
    avvek: Bankpost[]
    utanFaktura: Summa & { oforklarade: number }
    oforklarade: number
    // Dagarna i perioden som kontoutdragen täcker. En kort lucka utan händelser räknas som täckt.
    tackning: Period[]
  } | null
  // Beslut som fattades mellan mötena under perioden, och om de är anmälda i ett protokoll.
  mellanMoten: { dag: string; text: string; anmalt: boolean }[]
  // Beslut där någon reserverade sig.
  reservationer: { beslut: string; vem: string }[]
  avvikelser: string[]
}
export type Bankpost = { dag: string; belopp: number; text: string; vad: string; forklaring: string | null; av: string | null }
const FORKLARING: Record<string, string> = {
  bankavgift: 'Avgift till banken', lan: 'Ränta och amortering på lån', skatt: 'Skatt och avgifter till Skatteverket', arvode: 'Arvode eller lön',
  autogiro: 'Autogiro enligt avtal', faktura_utanfor: 'En faktura som inte finns i Styrsam', annat: 'Annat',
}

const BEH: Record<string, string> = {
  bank_betala: 'kan betala från kontot', bank_se: 'kan se kontot', kort: 'har föreningens kort', firmatecknare: 'tecknar firman',
  nycklar: 'har huvudnyckel eller taggar', forvaltare: 'kan logga in hos förvaltaren', annat: 'har en annan behörighet',
}
const STYRELSE = ['ordforande', 'sekreterare', 'kassor', 'ledamot', 'suppleant']

const sv = (iso: string) => (iso.length > 10 ? new Date(iso).toLocaleDateString('sv-SE', { timeZone: 'Europe/Stockholm' }) : iso)
const tal = (v: unknown) => Number(v ?? 0)
const str = (v: unknown) => (v == null ? '' : String(v))
const summera = (l: Rad[]): Summa => ({ antal: l.length, summa: l.reduce((s, f) => s + tal(f.belopp), 0) })

// Reglerna en viss dag. Historiken sparar de gamla reglerna med dagen de slutade gälla.
export type Regel = { grans: number; suppleanter: boolean }
export function reglerDen(ordning: Rad | undefined, dag: string): Regel {
  const historik = (Array.isArray(ordning?.historik) ? ordning.historik as Rad[] : []).filter((h) => h.till != null).sort((a, b) => str(a.till).localeCompare(str(b.till)))
  const da = historik.find((h) => str(h.till) > dag)
  if (da) return { grans: tal(da.grans), suppleanter: da.suppleanter === true }
  return { grans: ordning ? tal(ordning.grans) : 25000, suppleanter: ordning?.suppleanter_attesterar === true }
}

// Slår ihop kontoutdragens perioder. Är det färre än tio dagar mellan två räknas de som ett.
function tackta(avst: Rad[], p: Period): Period[] {
  const ut: Period[] = []
  for (const a of [...avst].sort((x, y) => str(x.fran).localeCompare(str(y.fran)))) {
    const fran = str(a.fran) < p.fran ? p.fran : str(a.fran), till = str(a.till) > p.till ? p.till : str(a.till)
    if (fran > till) continue
    const sist = ut.at(-1)
    if (sist && (Date.parse(fran) - Date.parse(sist.till)) / 864e5 <= 10) { if (till > sist.till) sist.till = till }
    else ut.push({ fran, till })
  }
  return ut
}

export function raknaKontroll(u: Uttag, period: Period): Kontroll {
  const ordning = u.attestordning[0]
  const grans = reglerDen(ordning, period.till).grans
  const lev = Object.fromEntries(u.leverantorer.map((l) => [str(l.id), str(l.namn)]))
  const namn = (id: unknown) => (typeof id === 'string' ? u.personer[id] ?? 'Borttagen person' : 'Okänd person')
  const fakturor = u.fakturor.filter((f) => { const d = sv(str(f.inkom)); return d >= period.fran && d <= period.till })
  const attester = (f: Rad) => u.attester.filter((a) => a.faktura_id === f.id)
  const med = (status: string) => fakturor.filter((f) => f.status === status)
  const attesterade = med('attesterad')
  const fakturanamn = (f: Rad) => `${lev[str(f.leverantor_id)] ?? 'Okänd leverantör'}, faktura ${str(f.fakturanummer)}`

  // Fakturan minns hur många attester den krävde. För äldre fakturor gäller reglerna den dagen den attesterades.
  const attestdag = (f: Rad) => sv(attester(f).map((a) => str(a.attesterad)).sort().at(-1) ?? str(f.inkom))
  const gransDa = (f: Rad) => reglerDen(ordning, attestdag(f)).grans
  const kravs = (f: Rad) => (f.kravda_attester != null ? tal(f.kravda_attester) : tal(f.belopp) > gransDa(f) || f.bankgiro_bekraftat_av != null ? 2 : 1)

  const avvikelser: string[] = []
  for (const f of fakturor) {
    const att = attester(f)
    const personer = att.map((a) => a.person_id)
    if (f.status === 'attesterad' && new Set(personer).size < kravs(f))
      avvikelser.push(`${fakturanamn(f)} är attesterad med ${att.length === 1 ? 'en attest' : `${att.length} attester`} men kräver ${kravs(f) === 2 ? 'två olika personer' : 'en'}.`)
    if (f.inlagd_av != null && personer.includes(f.inlagd_av))
      avvikelser.push(`${fakturanamn(f)} är attesterad av ${namn(f.inlagd_av)}, som också lade in den.`)
    if (new Set(personer).size < personer.length)
      avvikelser.push(`${fakturanamn(f)} har två attester av samma person.`)
    if (f.betald != null && f.status !== 'attesterad')
      avvikelser.push(`${fakturanamn(f)} är markerad som betald utan att vara attesterad.`)
    if (f.status === 'attesterad' && f.sparr_skal != null)
      avvikelser.push(`${fakturanamn(f)} är attesterad trots att den är spärrad.`)
  }

  // En faktura har varit spärrad om den är det i dag eller om någon har fått bekräfta bankgirot.
  const skal = (f: Rad): Sparr['skal'] => (f.status !== 'sparrad' ? 'bankgiro' : f.sparr_typ === 'okand_grund' ? 'okand' : f.sparr_typ === 'blockerad' ? 'leverantor' : 'bankgiro')
  const sparrar: Sparr[] = fakturor.filter((f) => f.status === 'sparrad' || f.bankgiro_bekraftat_av != null).map((f) => {
    const samtal = u.kontroller.filter((k) => k.leverantor_id === f.leverantor_id && k.typ === 'ringd_pa_avtalets_nummer' && k.resultat === 'stammer' && str(k.kontrollerad) >= str(f.inkom))
      .sort((a, b) => str(a.kontrollerad).localeCompare(str(b.kontrollerad)))[0]
    return {
      leverantor: lev[str(f.leverantor_id)] ?? 'Okänd leverantör', fakturanummer: str(f.fakturanummer), belopp: tal(f.belopp), inkom: sv(str(f.inkom)),
      lage: f.status === 'sparrad' ? 'sparrad' : f.status === 'avvisad' ? 'avvisad' : 'bekraftat', skal: skal(f),
      bekraftatAv: f.bankgiro_bekraftat_av != null ? namn(f.bankgiro_bekraftat_av) : null,
      samtal: f.bankgiro_bekraftat_av != null && samtal ? str(samtal.detalj) || null : null,
      samtalDag: f.bankgiro_bekraftat_av != null && samtal ? sv(str(samtal.kontrollerad)) : null,
    }
  })

  const avvisadeLista = med('avvisad').map((f) => ({
    leverantor: lev[str(f.leverantor_id)] ?? 'Okänd leverantör', fakturanummer: str(f.fakturanummer), belopp: tal(f.belopp),
    av: f.avvisad_av != null ? namn(f.avvisad_av) : 'Okänd person', orsak: str(f.avvisad_orsak), dag: f.avvisad_nar ? sv(str(f.avvisad_nar)) : '',
  }))

  // En betald faktura behåller sin status när den märks som misstänkt. Den ska synas här också.
  const misstankta = fakturor.filter((f) => f.misstankt === true).map((f) => {
    const r = (u.rapporter ?? []).find((x) => x.faktura_id === f.id)
    // Banken kan visa att en avvisad faktura ändå är betald.
    const utbetald = (u.bankrader ?? []).find((b) => b.faktura_id === f.id && b.utfall !== 'utan_faktura' && b.utfall !== 'dubbel')
    return {
      leverantor: lev[str(f.leverantor_id)] ?? 'Okänd leverantör', fakturanummer: str(f.fakturanummer), belopp: tal(f.belopp), bankgiro: str(f.bankgiro),
      av: f.avvisad_av != null ? namn(f.avvisad_av) : 'Okänd person', dag: f.avvisad_nar ? sv(str(f.avvisad_nar)) : '',
      orsak: str(f.avvisad_orsak).replace(/^Misstänkt bedrägeri: /, ''), bekraftadAv: r?.bekraftad_av != null ? namn(r.bekraftad_av) : null, betald: f.betald != null ? str(f.betald) : utbetald ? str(utbetald.datum) : null,
    }
  })
  const utan = attesterade.filter((f) => f.grund == null || f.grund === 'okand')

  // Attest av någon som hade anmält jäv mot leverantören när attesten gjordes. Databasen stoppar det, så det
  // ska aldrig hända. Står det här har något gått förbi.
  for (const f of fakturor) for (const a of attester(f)) {
    const t = str(a.attesterad)
    const j = (u.jav ?? []).find((x) => x.person_id === a.person_id && x.leverantor_id === f.leverantor_id && str(x.anmald) <= t && (x.upphort == null || str(x.upphort) > t))
    if (j) avvikelser.push(`${fakturanamn(f)} är attesterad av ${namn(a.person_id)}, som hade anmält jäv mot leverantören.`)
  }

  // Styrelsen den sista dagen i perioden.
  const dagen = period.till
  const aktiv = (r: Rad) => str(r.mandat_fran) <= dagen && (r.mandat_till == null || str(r.mandat_till) >= dagen)
  const iStyrelsen = [...new Set(u.styrelsen.filter((r) => STYRELSE.includes(str(r.roll)) && aktiv(r)).map((r) => str(r.person_id)))]
  const medUppdrag = new Set(u.styrelsen.filter(aktiv).map((r) => str(r.person_id)))
  const ar = Number(dagen.slice(0, 4))
  const deklarerat = new Set((u.javsdeklarationer ?? []).filter((d) => tal(d.ar) === ar).map((d) => str(d.person_id)))
  const version = rutinVersion(reglerDen(ordning, dagen))
  const last = new Set((u.rutin ?? []).filter((r) => r.version === version && sv(str(r.last)) <= dagen).map((r) => str(r.person_id)))
  const efterNamn = (a: string, b: string) => a.localeCompare(b, 'sv')
  const styrning = {
    ar, styrelsen: iStyrelsen.length,
    javLamnat: iStyrelsen.filter((p) => deklarerat.has(p)).map(namn).sort(efterNamn),
    javSaknas: iStyrelsen.filter((p) => !deklarerat.has(p)).map(namn).sort(efterNamn),
    javAktiva: (u.jav ?? []).filter((j) => sv(str(j.anmald)) <= dagen && (j.upphort == null || sv(str(j.upphort)) > dagen))
      .map((j) => ({ namn: namn(j.person_id), leverantor: lev[str(j.leverantor_id)] ?? 'Okänd leverantör', beskrivning: str(j.beskrivning) })),
    rutinLast: iStyrelsen.filter((p) => last.has(p)).map(namn).sort(efterNamn),
    rutinInte: iStyrelsen.filter((p) => !last.has(p)).map(namn).sort(efterNamn),
    behorigheterKvar: (u.behorigheter ?? []).filter((b) => b.borttagen == null && !medUppdrag.has(str(b.person_id)))
      .map((b) => ({ namn: namn(b.person_id), typ: BEH[str(b.typ)] ?? 'har en behörighet' })),
  }

  // Avstämningen mot banken, för utbetalningar med datum i perioden.
  const rader = (u.bankrader ?? []).filter((r) => { const d = str(r.datum); return d >= period.fran && d <= period.till })
  const allaFakturor = Object.fromEntries(u.fakturor.map((f) => [str(f.id), f]))
  const allvarlig = (r: Rad) => r.utfall === 'inte_attesterad' || r.utfall === 'fore_attest' || r.utfall === 'dubbel' || r.varnat === true || r.annat_bankgiro != null
  const vad = (r: Rad) => {
    const fa = r.faktura_id != null ? allaFakturor[str(r.faktura_id)] : undefined
    const vem = fa ? `fakturan från ${lev[str(fa.leverantor_id)] ?? 'okänd leverantör'} (nummer ${str(fa.fakturanummer)})` : 'fakturan'
    const d: string[] = []
    if (r.utfall === 'inte_attesterad') d.push(fa?.status === 'avvisad' ? `Betald, men ${vem} är avvisad.` : fa?.status === 'attesterad' ? `Betald innan ${vem} var attesterad.` : `Betald, men ${vem} är inte attesterad.`)
    if (r.utfall === 'fore_attest') d.push(`Betald innan ${vem} var attesterad.`)
    if (r.utfall === 'dubbel') d.push(`Samma belopp som ${vem}, som redan har en betalning.`)
    if (r.annat_bankgiro != null) d.push(`Bankens text nämner bankgiro ${str(r.annat_bankgiro)}, som inte är fakturans.`)
    if (r.varnat === true) d.push('Bankgirot finns på listan över bankgiron som andra föreningar har varnat för.')
    return d.join(' ')
  }
  const forklaringText = (r: Rad) => (r.forklarad == null ? null : [FORKLARING[str(r.forklaring_typ)] ?? '', str(r.forklaring)].filter(Boolean).join(': '))
  const utanF = rader.filter((r) => r.utfall === 'utan_faktura' && !allvarlig(r))
  const bank = rader.length === 0 ? null : {
    antal: rader.length, summa: rader.reduce((x, r) => x + tal(r.belopp), 0),
    stammer: rader.filter((r) => r.utfall === 'attesterad' && !allvarlig(r)).length,
    avvek: rader.filter(allvarlig).sort((a, b) => str(a.datum).localeCompare(str(b.datum)))
      .map((r) => ({ dag: str(r.datum), belopp: tal(r.belopp), text: str(r.text), vad: vad(r), forklaring: forklaringText(r), av: r.forklarad_av != null ? namn(r.forklarad_av) : null })),
    utanFaktura: { ...summera(utanF), oforklarade: utanF.filter((r) => r.forklarad == null).length },
    oforklarade: rader.filter((r) => (allvarlig(r) || r.utfall === 'utan_faktura') && r.forklarad == null).length,
    tackning: tackta(u.avstamningar ?? [], period),
  }
  const mellanMoten = (u.forslag ?? []).filter((x) => x.status === 'beslutat' && x.avgjort != null && sv(str(x.avgjort)) >= period.fran && sv(str(x.avgjort)) <= period.till)
    .sort((a, b) => str(a.avgjort).localeCompare(str(b.avgjort)))
    .map((x) => ({ dag: sv(str(x.avgjort)), text: str(x.text), anmalt: x.anmalt_i != null }))
  // Reservationer: beslut från ett möte i perioden, eller utan känt möte.
  const motesdag = Object.fromEntries((u.moten ?? []).map((m) => [str(m.id), sv(str(m.datum))]))
  const reservationer = u.beslut.filter((b) => Array.isArray(b.reservationer) && b.reservationer.length > 0)
    .filter((b) => { const d = b.mote_id != null ? motesdag[str(b.mote_id)] : undefined; return !d || (d >= period.fran && d <= period.till) })
    .map((b) => ({ beslut: str(b.beslutstext), vem: (b.reservationer as Rad[]).map((r) => str(r.namn) || 'En ledamot').join(' och ') }))

  const perPerson = new Map<string, number>()
  for (const f of fakturor) for (const a of attester(f)) { const n = namn(a.person_id); perPerson.set(n, (perPerson.get(n) ?? 0) + 1) }
  const tva = attesterade.filter((f) => kravs(f) === 2)
  const gransandringar = (Array.isArray(ordning?.historik) ? ordning.historik as Rad[] : []).filter((h) => h.till != null && str(h.till) > period.fran && str(h.till) <= period.till && tal(h.grans) !== tal(h.ny_grans))
    .sort((a, b) => str(a.till).localeCompare(str(b.till))).map((h) => ({ dag: str(h.till), fran: tal(h.grans), till: tal(h.ny_grans) }))

  return {
    period, grans, gransandringar,
    alla: summera(fakturor), attesterade: summera(attesterade), vantar: summera(med('att_attestera')), sparradeNu: summera(med('sparrad')), avvisade: summera(med('avvisad')),
    tva: { ...summera(tva), overGrans: tva.filter((f) => tal(f.belopp) > gransDa(f)).length, nyttBankgiro: tva.filter((f) => f.bankgiro_bekraftat_av != null).length,
      uppdelade: tva.filter((f) => tal(f.belopp) <= gransDa(f) && f.bankgiro_bekraftat_av == null).length },
    sparrar, avvisadeLista, misstankta,
    utanGrund: { ...summera(utan), lista: utan.map(fakturanamn) },
    attesterare: [...perPerson].map(([n, antal]) => ({ namn: n, antal })).sort((a, b) => b.antal - a.antal || a.namn.localeCompare(b.namn, 'sv')),
    betalarSjalv: u.forening?.betalar_sjalv == null ? null : u.forening.betalar_sjalv === true,
    betalda: summera(attesterade.filter((f) => f.betald != null)), inteBetalda: summera(attesterade.filter((f) => f.betald == null)),
    styrning, bank, mellanMoten, reservationer,
    avvikelser,
  }
}

const krText = (n: number) => `${Math.round(n).toLocaleString('sv-SE')} kr`
const antalFakturor = (n: number) => (n === 1 ? 'en faktura' : `${n} fakturor`)

// Fakturorna som stoppades, och hur det gick. Samma meningar i rapporten till medlemmarna och i förvaltningsberättelsen.
export function stoppade(k: Kontroll): string[] {
  const s: string[] = []
  const ringda = k.sparrar.filter((x) => x.lage === 'bekraftat').length, kvar = k.sparrar.filter((x) => x.lage === 'sparrad').length
  if (ringda > 0) s.push(`${ringda === 1 ? 'En faktura stoppades' : `${ringda} fakturor stoppades`} innan betalning, tills någon i styrelsen hade kontrollerat bankgirot med leverantören.`)
  if (kvar > 0) s.push(`${kvar === 1 ? 'En faktura är' : `${kvar} fakturor är`} stoppad${kvar === 1 ? '' : 'e'} och har inte släppts fram till betalning.`)
  const obetalda = k.misstankta.filter((x) => x.betald == null).length, betalda = k.misstankta.length - obetalda
  if (obetalda > 0) s.push(`${obetalda === 1 ? 'En faktura avvisades' : `${obetalda} fakturor avvisades`} som misstänkt bedrägeri och betalades inte.`)
  if (betalda > 0) s.push(`${betalda === 1 ? 'En faktura' : `${betalda} fakturor`} är betald${betalda === 1 ? '' : 'a'}, och styrelsen har märkt ${betalda === 1 ? 'den' : 'dem'} som misstänkt bedrägeri.`)
  return s
}

// Hur avstämningen mot banken gick. Säger aldrig att allt stämmer när något saknar förklaring.
export function bankutfall(b: NonNullable<Kontroll['bank']>): string {
  const avvek = b.avvek.length === 0 ? '' : `${b.avvek.length === 1 ? 'En avvek och står' : `${b.avvek.length} avvek och står`} i kontrollrapporten till revisorn.`
  const oforklarade = b.oforklarade === 0 ? '' : `${b.oforklarade === 1 ? 'En utbetalning har' : `${b.oforklarade} utbetalningar har`} styrelsen inte skrivit någon förklaring till än.`
  if (!avvek && !oforklarade) return b.stammer === b.antal ? 'Alla hör till en attesterad faktura.' : 'Alla hör till en attesterad faktura eller har en förklaring från styrelsen.'
  return [avvek, oforklarade || (b.avvek.length === 1 ? 'Styrelsen har skrivit en förklaring.' : 'Styrelsen har skrivit en förklaring till varje.')].filter(Boolean).join(' ')
}

// En kort sammanfattning till medlemmarna inför stämman. Bara det som går att räkna fram ur Styrsam,
// i vanliga ord och utan namn på leverantörer eller enskilda ledamöter.
export function sammanfattning(k: Kontroll, foreningNamn: string): string[] {
  const s: string[] = []
  if (k.alla.antal === 0) s.push(`Styrelsen i ${foreningNamn} har inte lagt in några fakturor i Styrsam under perioden.`)
  else s.push(`Styrelsen i ${foreningNamn} har lagt in ${antalFakturor(k.alla.antal)} på sammanlagt ${krText(k.alla.summa)} i Styrsam under perioden. ${k.attesterade.antal === k.alla.antal ? 'Alla är attesterade' : k.attesterade.antal === 0 ? 'Ingen är attesterad' : `${k.attesterade.antal} är attesterade`}.`)
  if (k.avvikelser.length === 0) {
    if (k.attesterade.antal > 0) s.push(`Varje attesterad faktura är attesterad av någon annan än den som lade in den. Fakturor över ${k.gransandringar.length > 0 ? 'styrelsens gräns' : krText(k.grans)} och fakturor till ett nytt bankgiro är attesterade av två personer.`)
  } else s.push(`Styrsam hittade ${k.avvikelser.length === 1 ? 'en avvikelse' : `${k.avvikelser.length} avvikelser`} från attestreglerna. De står i kontrollrapporten till revisorn.`)
  s.push(...stoppade(k))
  if (k.bank) s.push(`Styrelsen har jämfört ${k.bank.antal === 1 ? 'en utbetalning' : `${k.bank.antal} utbetalningar`} från föreningens konto med de attesterade fakturorna. ${bankutfall(k.bank)}`)
  const st = k.styrning
  if (st.styrelsen > 0) {
    const j = st.javSaknas.length === 0 ? `Alla ${st.styrelsen} i styrelsen har lämnat en jävsdeklaration för ${st.ar}.` : `${st.javLamnat.length} av ${st.styrelsen} i styrelsen har lämnat en jävsdeklaration för ${st.ar}.`
    const r = st.rutinInte.length === 0 ? 'Alla har läst föreningens rutin mot bedrägerier.' : `${st.rutinLast.length} av ${st.styrelsen} har läst föreningens rutin mot bedrägerier.`
    s.push(`${j} ${r}`)
  }
  s.push('Sammanfattningen bygger på det som är inlagt i Styrsam. Föreningens bokföring och bank granskas av revisorn.')
  return s
}

// Perioderna att välja mellan: de senaste tolv månaderna och varje räkenskapsår som har en faktura.
export function perioder(u: Uttag, idag: string): { id: string; namn: string; period: Period }[] {
  const start = Math.min(12, Math.max(1, tal(u.forening?.rakenskapsar_startmanad) || 1))
  const nu = arNu(idag, start)
  const fran = `${Number(idag.slice(0, 4)) - 1}-${idag.slice(5)}`
  // Dagen efter samma datum förra året, så att perioden blir precis tolv månader.
  const d = new Date(fran + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + 1)
  const tolv = { fran: d.toISOString().slice(0, 10), till: idag }
  const aren = new Set<number>([nu])
  for (const f of u.fakturor) { const y = arNu(sv(str(f.inkom)), start); if (y > 2000 && y <= nu) aren.add(y) }
  return [{ id: 'tolv', namn: 'De senaste tolv månaderna', period: tolv },
    ...[...aren].sort((a, b) => b - a).map((y) => {
      const p = arsperiod(y, start), namn = start === 1 ? String(y) : `Räkenskapsåret ${arsnamn(y, start)}`
      return { id: String(y), namn: y === nu ? `${namn}, hittills` : namn, period: { fran: p.fran, till: y === nu ? idag : p.till } }
    })]
}
