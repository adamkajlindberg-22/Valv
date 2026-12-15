import type { Uttag } from './data'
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
  bekraftatAv: string | null
  samtal: string | null
  samtalDag: string | null
}
export type Kontroll = {
  period: Period
  alla: Summa; attesterade: Summa; vantar: Summa; sparradeNu: Summa; avvisade: Summa
  grans: number
  // Attesterade fakturor som krävde två attester, och varför.
  tva: Summa & { overGrans: number; nyttBankgiro: number }
  sparrar: Sparr[]
  // Avvisade fakturor med vem som avvisade dem och varför.
  avvisadeLista: { leverantor: string; fakturanummer: string; belopp: number; av: string; orsak: string; dag: string }[]
  // Fakturor som avvisades som misstänkt bedrägeri, och om en andra ordinarie ledamot bekräftade misstanken.
  misstankta: { leverantor: string; fakturanummer: string; belopp: number; bankgiro: string; av: string; dag: string; orsak: string; bekraftadAv: string | null }[]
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
  avvikelser: string[]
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

// Samma regel som databasen: två attester över gränsen och när bankgirot har behövt bekräftas.
const kravs = (f: Rad, grans: number) => (tal(f.belopp) > grans || f.bankgiro_bekraftat_av != null ? 2 : 1)

export function raknaKontroll(u: Uttag, period: Period): Kontroll {
  const grans = u.attestordning.length ? tal(u.attestordning[0].grans) : 25000
  const lev = Object.fromEntries(u.leverantorer.map((l) => [str(l.id), str(l.namn)]))
  const namn = (id: unknown) => (typeof id === 'string' ? u.personer[id] ?? 'Borttagen person' : 'Okänd person')
  const fakturor = u.fakturor.filter((f) => { const d = sv(str(f.inkom)); return d >= period.fran && d <= period.till })
  const attester = (f: Rad) => u.attester.filter((a) => a.faktura_id === f.id)
  const med = (status: string) => fakturor.filter((f) => f.status === status)
  const attesterade = med('attesterad')
  const fakturanamn = (f: Rad) => `${lev[str(f.leverantor_id)] ?? 'Okänd leverantör'}, faktura ${str(f.fakturanummer)}`

  const avvikelser: string[] = []
  for (const f of fakturor) {
    const att = attester(f)
    const personer = att.map((a) => a.person_id)
    if (f.status === 'attesterad' && new Set(personer).size < kravs(f, grans))
      avvikelser.push(`${fakturanamn(f)} är attesterad med ${att.length === 1 ? 'en attest' : `${att.length} attester`} men kräver ${kravs(f, grans) === 2 ? 'två olika personer' : 'en'}.`)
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
  const sparrar: Sparr[] = fakturor.filter((f) => f.status === 'sparrad' || f.bankgiro_bekraftat_av != null).map((f) => {
    const samtal = u.kontroller.filter((k) => k.leverantor_id === f.leverantor_id && k.typ === 'ringd_pa_avtalets_nummer' && k.resultat === 'stammer' && str(k.kontrollerad) >= str(f.inkom))
      .sort((a, b) => str(a.kontrollerad).localeCompare(str(b.kontrollerad)))[0]
    return {
      leverantor: lev[str(f.leverantor_id)] ?? 'Okänd leverantör', fakturanummer: str(f.fakturanummer), belopp: tal(f.belopp), inkom: sv(str(f.inkom)),
      lage: f.status === 'sparrad' ? 'sparrad' : f.status === 'avvisad' ? 'avvisad' : 'bekraftat',
      bekraftatAv: f.bankgiro_bekraftat_av != null ? namn(f.bankgiro_bekraftat_av) : null,
      samtal: f.bankgiro_bekraftat_av != null && samtal ? str(samtal.detalj) || null : null,
      samtalDag: f.bankgiro_bekraftat_av != null && samtal ? sv(str(samtal.kontrollerad)) : null,
    }
  })

  const avvisadeLista = med('avvisad').map((f) => ({
    leverantor: lev[str(f.leverantor_id)] ?? 'Okänd leverantör', fakturanummer: str(f.fakturanummer), belopp: tal(f.belopp),
    av: f.avvisad_av != null ? namn(f.avvisad_av) : 'Okänd person', orsak: str(f.avvisad_orsak), dag: f.avvisad_nar ? sv(str(f.avvisad_nar)) : '',
  }))

  const misstankta = med('avvisad').filter((f) => f.misstankt === true).map((f) => {
    const r = (u.rapporter ?? []).find((x) => x.faktura_id === f.id)
    return {
      leverantor: lev[str(f.leverantor_id)] ?? 'Okänd leverantör', fakturanummer: str(f.fakturanummer), belopp: tal(f.belopp), bankgiro: str(f.bankgiro),
      av: f.avvisad_av != null ? namn(f.avvisad_av) : 'Okänd person', dag: f.avvisad_nar ? sv(str(f.avvisad_nar)) : '',
      orsak: str(f.avvisad_orsak).replace(/^Misstänkt bedrägeri: /, ''), bekraftadAv: r?.bekraftad_av != null ? namn(r.bekraftad_av) : null,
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
  const regler = u.attestordning[0]
  const version = rutinVersion({ grans, suppleanter: regler?.suppleanter_attesterar === true })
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

  const perPerson = new Map<string, number>()
  for (const f of fakturor) for (const a of attester(f)) { const n = namn(a.person_id); perPerson.set(n, (perPerson.get(n) ?? 0) + 1) }
  const tva = attesterade.filter((f) => kravs(f, grans) === 2)

  return {
    period, grans,
    alla: summera(fakturor), attesterade: summera(attesterade), vantar: summera(med('att_attestera')), sparradeNu: summera(med('sparrad')), avvisade: summera(med('avvisad')),
    tva: { ...summera(tva), overGrans: tva.filter((f) => tal(f.belopp) > grans).length, nyttBankgiro: tva.filter((f) => f.bankgiro_bekraftat_av != null).length },
    sparrar, avvisadeLista, misstankta,
    utanGrund: { ...summera(utan), lista: utan.map(fakturanamn) },
    attesterare: [...perPerson].map(([n, antal]) => ({ namn: n, antal })).sort((a, b) => b.antal - a.antal || a.namn.localeCompare(b.namn, 'sv')),
    betalarSjalv: u.forening?.betalar_sjalv == null ? null : u.forening.betalar_sjalv === true,
    betalda: summera(attesterade.filter((f) => f.betald != null)), inteBetalda: summera(attesterade.filter((f) => f.betald == null)),
    styrning,
    avvikelser,
  }
}

const krText = (n: number) => `${Math.round(n).toLocaleString('sv-SE')} kr`
const antalFakturor = (n: number) => (n === 1 ? 'en faktura' : `${n} fakturor`)

// En kort sammanfattning till medlemmarna inför stämman. Bara det som går att räkna fram ur Styrsam,
// i vanliga ord och utan namn på leverantörer eller enskilda ledamöter.
export function sammanfattning(k: Kontroll, foreningNamn: string): string[] {
  const s: string[] = []
  s.push(`Styrelsen i ${foreningNamn} har lagt in ${antalFakturor(k.alla.antal)} på sammanlagt ${krText(k.alla.summa)} i Styrsam under perioden. ${k.attesterade.antal === k.alla.antal ? 'Alla' : k.attesterade.antal === 0 ? 'Ingen' : k.attesterade.antal} är attesterade.`)
  if (k.avvikelser.length === 0) s.push(`Varje attesterad faktura är godkänd av någon annan än den som lade in den. Fakturor över ${krText(k.grans)} och fakturor till ett nytt bankgiro är godkända av två personer.`)
  else s.push(`Styrsam hittade ${k.avvikelser.length === 1 ? 'en avvikelse' : `${k.avvikelser.length} avvikelser`} från attestreglerna. Revisorn har fått dem i kontrollrapporten.`)
  const stoppade = k.sparrar.length
  if (stoppade > 0) s.push(`${stoppade === 1 ? 'En faktura stoppades' : `${stoppade} fakturor stoppades`} innan betalning, tills någon i styrelsen hade kontrollerat bankgirot med leverantören.`)
  if (k.misstankta.length > 0) s.push(`${k.misstankta.length === 1 ? 'En faktura avvisades' : `${k.misstankta.length} fakturor avvisades`} som misstänkt bedrägeri och betalades inte.`)
  const st = k.styrning
  if (st.styrelsen > 0) {
    const j = st.javSaknas.length === 0 ? `Alla ${st.styrelsen} i styrelsen har lämnat en jävsdeklaration för ${st.ar}.` : `${st.javLamnat.length} av ${st.styrelsen} i styrelsen har lämnat en jävsdeklaration för ${st.ar}.`
    const r = st.rutinInte.length === 0 ? 'Alla har läst föreningens rutin mot bedrägerier.' : `${st.rutinLast.length} av ${st.styrelsen} har läst föreningens rutin mot bedrägerier.`
    s.push(`${j} ${r}`)
  }
  s.push('Sammanfattningen bygger på det som är inlagt i Styrsam. Föreningens bokföring och bank granskas av revisorn.')
  return s
}

// Perioderna att välja mellan: de senaste tolv månaderna och varje kalenderår som har en faktura.
export function perioder(u: Uttag, idag: string): { id: string; namn: string; period: Period }[] {
  const ar = Number(idag.slice(0, 4))
  const fran = `${ar - 1}-${idag.slice(5)}`
  // Dagen efter samma datum förra året, så att perioden blir precis tolv månader.
  const d = new Date(fran + 'T12:00:00'); d.setDate(d.getDate() + 1)
  const tolv = { fran: d.toISOString().slice(0, 10), till: idag }
  const aren = new Set<number>([ar])
  for (const f of u.fakturor) { const y = Number(sv(str(f.inkom)).slice(0, 4)); if (y > 2000 && y <= ar) aren.add(y) }
  return [{ id: 'tolv', namn: 'De senaste tolv månaderna', period: tolv },
    ...[...aren].sort((a, b) => b - a).map((y) => ({ id: String(y), namn: y === ar ? `${y}, hittills` : String(y), period: { fran: `${y}-01-01`, till: y === ar ? idag : `${y}-12-31` } }))]
}
