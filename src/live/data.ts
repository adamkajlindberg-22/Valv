import type { Handelsetyp } from './handelse'
import { arVisning, supabase } from './klient'
import { andratAvNagon } from './nat'
import type { Grund } from './bedrageri'
import type { Avtalsuppgifter, Avtalsvillkor } from './avtal'
import type { Forklaringstyp, Utbetalning } from './bank'
import type { Budget, Budgetrad, Firma, Kostnad, Slag } from './budget'
import type { Arbete, NyttArbete, NyOffert, Offert } from './offert'
import type { Ansokan, Formularsansokan, NyAnsokan } from './ansokan'
import { INGA_REGLER, type Allt as Platsallt, type Innehav, type Kopost, type Korad, type Plats, type Platsrad, type Regler, type Slag as Platsslag, type VidNej } from './platser'

// Dagens datum i Sverige som ÅÅÅÅ-MM-DD. toISOString ger UTC, som är gårdagen strax efter midnatt.
export const lokalIdag = () => new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Stockholm' })
// Dagen ett antal dagar från i dag, bakåt med minus.
export const dagarFran = (n: number) => dagEfter(lokalIdag(), n)
export const BETALDA_DAGAR = 90
// En attesterad faktura som ingen har markerat som betald följer med i ett år efter förfallodagen. Betalar förvaltaren
// markeras den aldrig, och utan gränsen växer listan för varje år.
export const OBETALDA_DAGAR = 365

// En person kan ha uppdrag i flera föreningar, till exempel en revisor. Appen visar en förening i taget.
// roll är den främsta rollen. roller är alla: den som är både sekreterare och kassör har bådas uppgifter.
export type MinForening = { id: string; namn: string; roll: string; roller: string[]; samfallighet: boolean }
export type Mig = { personId: string; namn: string; forening: { id: string; namn: string; samfallighet: boolean } | null; roll: string | null; roller: string[]; foreningar: MinForening[] }
// Föreningen som visades senast på den här enheten. Finns den inte kvar bland uppdragen visas den första.
const VALD_FORENING = 'valv-forening'
export function sparaValdForening(id: string) { try { localStorage.setItem(VALD_FORENING, id) } catch { /* valet gäller då bara tills sidan laddas om */ } }
export type LiveFaktura = {
  id: string
  leverantorId: string
  leverantor: string
  fakturanummer: string
  belopp: number
  bankgiro: string
  forfaller: string
  status: 'att_attestera' | 'sparrad' | 'attesterad' | 'avvisad'
  sparrSkal: string | null
  bankgiroBekraftat: boolean
  attesterare: string[]
  // När den sista attesten kom.
  attesterad: string | null
  underlag: string | null
  inlagdAv: string | null
  // Det som ska stå på betalningen: OCR-numret eller ett meddelande.
  ocr: string | null
  // Dagen någon i styrelsen sa att fakturan är betald i banken. Styrsam betalar aldrig själv.
  betald: string | null
  betaldAv: string | null
  betaldMarkerad: string | null
  inkom: string
  // Märkt som misstänkt bedrägeri, också när den redan är betald.
  misstankt: boolean
  // Styrelsen har spärrat leverantören. Då ska inget mer betalas till den.
  blockerad: boolean
  // Vad fakturan gäller: ett avtal, ett beslut, någon i styrelsen som beställde, eller att ingen vet.
  grund: Grund | null
  grundAvtal: string | null
  grundBeslut: string | null
  bestalldAv: string | null
  // Varför fakturan är spärrad, så att rätt sak visas: ett samtal, ett svar på vad den gäller, eller en spärrad leverantör.
  sparrTyp: 'ny_leverantor' | 'nytt_bankgiro' | 'varnat_bankgiro' | 'blockerad' | 'okand_grund' | null
}
export type { Grund }

// Roller som sitter i styrelsen. Revisorn och förvaltaren läser men skriver inte.
export const STYRELSEROLLER = ['ordforande', 'sekreterare', 'kassor', 'ledamot', 'suppleant']
// Ordinarie ledamöter gör det som är svårt att ta tillbaka: radera för gott, byta formulärets länk, ändra jour och förvaltare.
export const harRoll = (mig: Mig, ...roller: string[]) => roller.some((r) => mig.roller.includes(r))
export const arOrdinarie = (roll: string | null | undefined) => !!roll && ['ordforande', 'sekreterare', 'kassor', 'ledamot'].includes(roll)

// Fel från databasen visas som de är: skyddets egna meddelanden är skrivna för människor, på svenska.
// Postgres egna meddelanden är på engelska och börjar med liten bokstav. De byts mot en svensk mening.
// Utan felkod kom svaret aldrig fram, och då visas texten om uppkopplingen.
export class Fel extends Error {}
export const kasta = (e: { message: string; code?: string } | null) => {
  if (!e) return
  if (!e.code) throw new Error(e.message)
  if (e.code === 'PGRST301') throw new Fel('Inloggningen har gått ut. Logga ut och logga in igen.')
  if (e.code.startsWith('PGRST')) throw new Fel('Styrsam kunde inte göra det just nu. Försök igen om en stund.')
  // Postgres egna meddelanden är på engelska och börjar med liten bokstav. Styrsams egna är på svenska.
  if (/^[a-z]/.test(e.message)) {
    if (e.code === '42501') throw new Fel('Du har inte behörighet att göra det här. Fråga ordföranden.')
    if (e.code === '23505') { const t = 'Det här finns redan sparat.'; andratAvNagon(t); throw new Fel(t) }
    if (e.code === '22007' || e.code === '22008') throw new Fel('En dag saknas eller är fel. Kontrollera dagarna.')
    if (e.code === '22003') throw new Fel('Ett tal är för stort. Kontrollera siffrorna.')
    if (e.code === '22001') throw new Fel('Texten är för lång. Korta den och försök igen.')
    if (e.code.startsWith('23')) throw new Fel('Uppgifterna kunde inte sparas. Kontrollera det du har skrivit.')
    throw new Fel('Styrsam kunde inte göra det just nu. Försök igen om en stund.')
  }
  const text = /[.?]$/.test(e.message.trim()) ? e.message.trim() : e.message.trim() + '.'
  // Ett nej kan bero på att någon annan hann före. Då ska sidan visa hur det är nu. Är raden borta syns beskedet också längst ned.
  const borta = e.code === 'PT409' || /finns inte\.$/.test(text)
  if (borta || ['42501', '22023', '23505'].includes(e.code)) andratAvNagon(borta ? text : undefined)
  throw new Fel(text)
}
// Någon annan hann före: säg det, och hämta om sidan så att den visar hur det är nu.
const intekvar = (text: string): never => { andratAvNagon(text); throw new Fel(text) }
// Databasens regler hoppar över rader man inte får ändra, utan att säga till. Kommer ingen rad tillbaka har inget sparats,
// till exempel när någon annan hann ta bort den eller Styrsam har gått över i läsläge.
export const nagotSparat = (s: { data: unknown[] | null; error: Parameters<typeof kasta>[0] }) => {
  kasta(s.error)
  if (s.data && s.data.length === 0) intekvar('Det finns inte kvar, eller så går det inte att ändra just nu. Någon annan i styrelsen kan ha ändrat det.')
}

// Styrelseroller med pågående mandat. Ordförande först, så att den som har flest uppdrag hamnar rätt.
const ordning = ['ordforande', 'sekreterare', 'kassor', 'ledamot', 'suppleant', 'revisor', 'forvaltare']

export async function hamtaMig(userId: string): Promise<Mig | null> {
  const { data: p, error } = await supabase.from('personer').select('id, namn').eq('auth_user_id', userId).maybeSingle()
  kasta(error)
  if (!p) return null
  const idag = lokalIdag()
  const { data: r, error: e2 } = await supabase.from('roller')
    .select('roll, mandat_fran, mandat_till, foreningar(id, namn, typ)')
    .eq('person_id', p.id)
  kasta(e2)
  const aktiva = (r ?? [])
    .filter((x) => x.mandat_fran <= idag && (!x.mandat_till || x.mandat_till >= idag))
    .sort((a, b) => ordning.indexOf(a.roll) - ordning.indexOf(b.roll))
  // En förening per rad, med personens främsta roll där.
  const foreningar: MinForening[] = []
  for (const x of aktiva) {
    const f = x.foreningar as unknown as { id: string; namn: string; typ?: string } | null | undefined
    if (!f) continue
    const finns = foreningar.find((y) => y.id === f.id)
    if (finns) finns.roller.push(x.roll)
    else foreningar.push({ id: f.id, namn: f.namn, roll: x.roll, roller: [x.roll], samfallighet: f.typ === 'samfallighet' })
  }
  let vald: string | null = null
  try { vald = localStorage.getItem(VALD_FORENING) } catch { /* utan lagring visas den första */ }
  const nu = foreningar.find((x) => x.id === vald) ?? foreningar[0]
  return { personId: p.id, namn: p.namn, forening: nu ? { id: nu.id, namn: nu.namn, samfallighet: nu.samfallighet } : null, roll: nu?.roll ?? aktiva[0]?.roll ?? null, roller: nu?.roller ?? [], foreningar }
}

// Det som väntar i en annan förening där personen har uppdrag: fakturor som inte är attesterade och ärenden
// utan svar. Databasen lämnar bara det som rollen där får läsa, så en revisor kan få noll ärenden.
export type VantarDar = { fakturor: number; arenden: number }
export async function hamtaVantarI(foreningId: string): Promise<VantarDar> {
  const [f, a] = await Promise.all([
    supabase.from('fakturor').select('id').eq('forening_id', foreningId).in('status', ['sparrad', 'att_attestera']),
    supabase.from('arenden').select('id', { count: 'exact', head: true }).eq('forening_id', foreningId).neq('status', 'klart').eq('vantar_pa_svar', true),
  ])
  kasta(f.error); kasta(a.error)
  return { fakturor: f.data?.length ?? 0, arenden: a.count ?? 0 }
}

export async function hamtaAttestgrans(foreningId: string): Promise<number> {
  return (await hamtaAttestregler(foreningId)).grans
}

// Styrelsens beslut om attest: beloppsgränsen för två attester och om suppleanter får attestera.
export async function hamtaAttestregler(foreningId: string): Promise<{ grans: number; suppleanter: boolean }> {
  const { data, error } = await supabase.from('attestordning').select('grans, suppleanter_attesterar').eq('forening_id', foreningId).maybeSingle()
  kasta(error)
  return { grans: data ? Number(data.grans) : 25000, suppleanter: !!data?.suppleanter_attesterar }
}

// Gällande attestregler, beslutet de bygger på och ett förslag som väntar på en andra ledamot.
export type AttestReglerHela = {
  grans: number; suppleanter: boolean; beslut: string | null; beslutad: string | null
  forslag: { grans: number; suppleanter: boolean; beslut: string; av: string | null; avNamn: string | null; nar: string } | null
}
export async function hamtaAttestreglerHela(foreningId: string): Promise<AttestReglerHela> {
  const { data, error } = await supabase.from('attestordning')
    .select('grans, suppleanter_attesterar, beslut, beslutad, foreslagen_grans, foreslaget_suppleanter, foreslaget_beslut, foreslaget_av, foreslaget_nar')
    .eq('forening_id', foreningId).maybeSingle()
  kasta(error)
  const av = data?.foreslaget_av ?? null
  const namn = av ? await hamtaNamn([av]).catch(() => ({} as Record<string, string>)) : {}
  return {
    grans: data ? Number(data.grans) : 25000, suppleanter: !!data?.suppleanter_attesterar,
    beslut: data?.beslut ?? null, beslutad: data?.beslutad ?? null,
    forslag: data && data.foreslagen_grans != null ? {
      grans: Number(data.foreslagen_grans), suppleanter: !!data.foreslaget_suppleanter, beslut: data.foreslaget_beslut ?? '',
      av, avNamn: av ? namn[av] ?? null : null, nar: data.foreslaget_nar,
    } : null,
  }
}
export async function foreslaAttestregler(foreningId: string, grans: number, suppleanter: boolean, beslut: string) {
  kasta((await supabase.rpc('foresla_attestregler', { p_forening: foreningId, p_grans: grans, p_suppleanter: suppleanter, p_beslut: beslut })).error)
}
export async function godkannAttestregler(foreningId: string) {
  kasta((await supabase.rpc('godkann_attestregler', { p_forening: foreningId })).error)
}
export async function avvisaAttestregler(foreningId: string) {
  kasta((await supabase.rpc('avvisa_attestregler', { p_forening: foreningId })).error)
}

// Databasen lämnar högst 1 000 rader per fråga. Det här hämtar resten också, så att en stor förening aldrig tappar
// de sista raderna utan att någon märker det. Frågan måste ha en ordning som är densamma varje gång.
async function helaListan<T>(sida: (fran: number, till: number) => PromiseLike<{ data: T[] | null; error: Parameters<typeof kasta>[0] }>): Promise<T[]> {
  const rader: T[] = []
  for (let fran = 0; ; fran += 1000) {
    const { data, error } = await sida(fran, fran + 999)
    kasta(error)
    rader.push(...(data ?? []))
    if ((data ?? []).length < 1000) return rader
  }
}

export async function hamtaFakturor(foreningId: string): Promise<LiveFaktura[]> {
  const data = await helaListan((fran, till) => supabase.from('fakturor')
    .select('id, leverantor_id, fakturanummer, belopp, bankgiro, forfaller, status, sparr_skal, bankgiro_bekraftat_av, underlag, inlagd_av, ocr, betald, betald_av, betald_markerad, inkom, grund, grund_avtal, grund_beslut, bestalld_av, sparr_typ, misstankt, leverantorer(namn, blockerad), attester(person_id, attesterad)')
    .eq('forening_id', foreningId)
    .in('status', ['sparrad', 'att_attestera', 'attesterad'])
    // Betalda fakturor visas i tre månader. Sedan finns de kvar i Sök och i attestlistan som går att ta ut.
    .or(`status.neq.attesterad,betald.gte.${dagarFran(-BETALDA_DAGAR)},and(betald.is.null,forfaller.gte.${dagarFran(-OBETALDA_DAGAR)})`)
    .order('forfaller').order('id').range(fran, till))
  return data.map((f) => ({
    id: f.id,
    leverantorId: f.leverantor_id,
    leverantor: (f.leverantorer as unknown as { namn: string } | null)?.namn ?? 'Okänd leverantör',
    fakturanummer: f.fakturanummer,
    belopp: Number(f.belopp),
    bankgiro: f.bankgiro,
    forfaller: f.forfaller,
    status: f.status,
    sparrSkal: f.sparr_skal,
    bankgiroBekraftat: f.bankgiro_bekraftat_av != null,
    attesterare: ((f.attester as unknown as { person_id: string | null }[]) ?? []).map((a) => a.person_id).filter((x): x is string => !!x),
    attesterad: ((f.attester as unknown as { attesterad?: string }[]) ?? []).map((a) => a.attesterad ?? '').sort().pop() || null,
    underlag: f.underlag ?? null,
    inlagdAv: f.inlagd_av ?? null,
    ocr: f.ocr ?? null,
    betald: f.betald ?? null,
    betaldAv: f.betald_av ?? null,
    betaldMarkerad: f.betald_markerad ?? null,
    inkom: f.inkom ?? '',
    misstankt: f.misstankt === true,
    blockerad: !!(f.leverantorer as unknown as { blockerad?: string | null } | null)?.blockerad,
    grund: f.grund ?? null,
    grundAvtal: f.grund_avtal ?? null,
    grundBeslut: f.grund_beslut ?? null,
    bestalldAv: f.bestalld_av ?? null,
    sparrTyp: f.sparr_typ ?? null,
  }))
}

// Samma regel som på sidan Fakturor: står fakturan där? Betalar förvaltaren står den kvar kortare tid.
export const synsUnderFakturor = (f: { status: string; betald: string | null; forfaller: string }, sjalv: boolean | null) =>
  f.status !== 'avvisad' && (f.status !== 'attesterad' || (f.betald ? f.betald >= dagarFran(-BETALDA_DAGAR) : f.forfaller >= dagarFran(sjalv === false ? -BETALDA_DAGAR : -OBETALDA_DAGAR)))
// Alla fakturor som har lagts in, med det som behövs för att hitta dem i Sök.
export type Fakturarad = { id: string; leverantor: string; fakturanummer: string; belopp: number; bankgiro: string; forfaller: string; status: string; betald: string | null; underlag: string | null }
export async function hamtaAllaFakturor(foreningId: string): Promise<Fakturarad[]> {
  const data = await helaListan((fran, till) => supabase.from('fakturor')
    .select('id, fakturanummer, belopp, bankgiro, forfaller, status, betald, underlag, leverantorer(namn)')
    .eq('forening_id', foreningId).order('forfaller', { ascending: false }).order('id').range(fran, till))
  return data.map((f) => ({
    id: f.id, leverantor: (f.leverantorer as unknown as { namn: string } | null)?.namn ?? 'Okänd leverantör', fakturanummer: f.fakturanummer, belopp: Number(f.belopp),
    bankgiro: f.bankgiro, forfaller: f.forfaller, status: f.status, betald: f.betald ?? null, underlag: f.underlag ?? null,
  }))
}

// Den som har betalat i banken säger till här. Samma person kan ta tillbaka det i sju dagar.
export const ANGRA_BETALD_DAGAR = 7
export async function fakturaBetald(id: string) {
  const { error } = await supabase.rpc('faktura_betald', { p_faktura: id })
  kasta(error)
}
export async function fakturaInteBetald(id: string) {
  const { error } = await supabase.rpc('faktura_inte_betald', { p_faktura: id })
  kasta(error)
}

// Namnen på de som har attesterat. Bara personer i samma styrelse syns, så ett okänt id blir "en ledamot".
export async function hamtaNamn(ids: string[]): Promise<Record<string, string>> {
  if (ids.length === 0) return {}
  const { data, error } = await supabase.from('personer').select('id, namn').in('id', ids)
  kasta(error)
  return Object.fromEntries((data ?? []).map((p) => [p.id, p.namn]))
}

export async function attestera(foreningId: string, fakturaId: string) {
  const { error } = await supabase.from('attester').insert({ forening_id: foreningId, faktura_id: fakturaId })
  kasta(error)
}

// Uppdraget för den som inte har något just nu: det som tog slut sist, eller det som börjar framåt.
export type UppdragUtanfor = { forening: string; roll: string; fran: string; till: string | null }
export async function hamtaUppdragUtanfor(): Promise<UppdragUtanfor | null> {
  const { data } = await supabase.rpc('mitt_uppdrag_utanfor')
  return (data as UppdragUtanfor[] | null)?.[0] ?? null
}

// Går det inte att läsa sägs inget. Listan hämtas ändå om efter varje attest.
export async function arAttesterad(fakturaId: string): Promise<boolean> {
  const { data } = await supabase.from('fakturor').select('status').eq('id', fakturaId).maybeSingle()
  return data?.status === 'attesterad'
}

// Samtalet sparas med numret som ringdes och vem som svarade, så att revisorn kan följa kontrollen.
// Samtalet och bekräftelsen är ett steg i databasen: säger den nej till bankgirot står samtalet inte heller som bekräftat.
export async function bekraftaBankgiro(f: LiveFaktura, samtal: { nummer: string; person: string }) {
  kasta((await supabase.rpc('bekrafta_bankgiro', { p_faktura: f.id, p_nummer: samtal.nummer, p_person: samtal.person })).error)
}

// En faktura som är fel avvisas med ett skäl. Den som lade in den, eller en ledamot som attesterar, gör det.
// En felaktigt inlagd faktura rättas genom att avvisas och läggas in igen.
export async function avvisaFaktura(id: string, orsak: string) {
  const { error } = await supabase.rpc('avvisa_faktura', { p_faktura: id, p_orsak: orsak.trim() })
  kasta(error)
}

// Föreningens eget organisationsnummer, så att avläsningen aldrig tar det för leverantörens.
export async function hamtaEgetOrgnr(foreningId: string): Promise<string | null> {
  const { data, error } = await supabase.from('foreningar').select('orgnr').eq('id', foreningId).maybeSingle()
  kasta(error)
  return data?.orgnr ?? null
}
// "5566000001" och "16556600-0001" blir 556600-0001. Allt annat lämnas som det skrevs, så att databasen säger till.
export const orgnrForm = (v: string) => {
  const s = v.replace(/\D/g, '').replace(/^(16|19|20)(?=\d{10}$)/, '')
  return s.length === 10 ? `${s.slice(0, 6)}-${s.slice(6)}` : v.trim()
}
// Styrelsen lägger in en faktura själv. Databasen granskar bankgirot och sparar vem som lade in den.
export type GrundSvar = { grund: Grund; avtal?: string | null; beslut?: string | null; bestallare?: string | null }
const grundParametrar = (g: GrundSvar) => ({
  p_grund: g.grund,
  p_avtal: g.grund === 'avtal' ? g.avtal ?? null : null,
  p_beslut: g.grund === 'beslut' ? g.beslut ?? null : null,
  p_bestallare: g.grund === 'bestallning' ? g.bestallare ?? null : null,
})
export async function laggInFaktura(foreningId: string, d: { leverantor: string; orgnr: string; fakturanummer: string; belopp: number; bankgiro: string; forfaller: string; underlag: string | null; ocr?: string; grund: GrundSvar }): Promise<string> {
  const { data, error } = await supabase.rpc('lagg_in_faktura', {
    p_forening: foreningId, p_leverantor: d.leverantor.trim(), p_orgnr: orgnrForm(d.orgnr) || null, p_fakturanummer: d.fakturanummer.trim(),
    p_belopp: d.belopp, p_bankgiro: d.bankgiro.trim(), p_forfaller: d.forfaller, p_underlag: d.underlag, p_ocr: d.ocr?.trim() || null,
    ...grundParametrar(d.grund),
  })
  kasta(error)
  return data as string
}

// Någon i styrelsen svarar på vad en faktura gäller. Var det det enda som saknades släpps den till attest.
export async function angeGrund(fakturaId: string, g: GrundSvar) {
  const { p_grund, p_avtal, p_beslut, p_bestallare } = grundParametrar(g)
  kasta((await supabase.rpc('ange_grund', { p_faktura: fakturaId, p_grund, p_avtal, p_beslut, p_bestallare })).error)
}

// Fakturan avvisas som misstänkt bedrägeri. Databasen spärrar leverantören, eller bara bankgirot när det var
// ett okänt bankgiro i en känd leverantörs namn, och sparar en rapport som en annan ordinarie ledamot bekräftar.
export async function misstanktBedrageri(fakturaId: string, skal: string) {
  kasta((await supabase.rpc('misstankt_bedrageri', { p_faktura: fakturaId, p_skal: skal.trim() })).error)
}
export type Rapport = {
  id: string; fakturaId: string; bankgiro: string; rapporteradAv: string | null; rapporterad: string
  bekraftadAv: string | null; bekraftad: string | null
  leverantor: string; fakturanummer: string; belopp: number; orsak: string | null
}
export async function hamtaRapporter(foreningId: string): Promise<Rapport[]> {
  const { data, error } = await supabase.from('bedrageri_rapporter')
    .select('id, faktura_id, bankgiro, rapporterad_av, rapporterad, bekraftad_av, bekraftad, fakturor(fakturanummer, belopp, avvisad_orsak, leverantorer(namn))')
    .eq('forening_id', foreningId).order('rapporterad', { ascending: false })
  kasta(error)
  return (data ?? []).map((r) => {
    const f = r.fakturor as unknown as { fakturanummer: string; belopp: number; avvisad_orsak: string | null; leverantorer: { namn: string } | null } | null
    return {
      id: r.id, fakturaId: r.faktura_id, bankgiro: r.bankgiro, rapporteradAv: r.rapporterad_av ?? null, rapporterad: r.rapporterad,
      bekraftadAv: r.bekraftad_av ?? null, bekraftad: r.bekraftad ?? null,
      leverantor: f?.leverantorer?.namn ?? 'Okänd leverantör', fakturanummer: f?.fakturanummer ?? '', belopp: Number(f?.belopp ?? 0),
      orsak: f?.avvisad_orsak?.replace(/^Misstänkt bedrägeri: /, '') ?? null,
    }
  })
}
// En annan ordinarie ledamot bekräftar. Då varnas bankgirot för alla föreningar i Styrsam, utan att föreningen syns.
export async function bekraftaBedrageri(rapportId: string) {
  kasta((await supabase.rpc('bekrafta_bedrageri', { p_rapport: rapportId })).error)
}
export async function havBlockering(leverantorId: string) {
  kasta((await supabase.rpc('hav_blockering', { p_leverantor: leverantorId })).error)
}

export async function fakturaStatus(id: string): Promise<{ status: string; sparrTyp: LiveFaktura['sparrTyp'] } | null> {
  const { data, error } = await supabase.from('fakturor').select('status, sparr_typ').eq('id', id).maybeSingle()
  kasta(error)
  return data ? { status: data.status, sparrTyp: data.sparr_typ ?? null } : null
}

/* ---------------------------------------------------------------- filer */

export const FIL_MAX = 20 * 1024 * 1024
const FILTYPER = ['application/pdf', 'image/jpeg', 'image/png', 'image/heic', 'image/heif', 'image/webp']
const TYP_AV_NAMN: Record<string, string> = { pdf: 'application/pdf', jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', heic: 'image/heic', heif: 'image/heif', webp: 'image/webp' }

// Samma fil får samma plats om man trycker igen. Kom den första uppladdningen fram, men inte svaret, blir det ändå en enda fil,
// och databasen känner igen att det är samma sparning.
const plats = new WeakMap<Blob, string>()
const finnsRedan = (e: { message: string; status?: number; statusCode?: string }) => String(e.statusCode ?? e.status) === '409' || /already exists|duplicate/i.test(e.message)

// Filen läggs under föreningens mapp med ett slumpat namn. Det ursprungliga namnet sparas aldrig i sökvägen.
export async function laddaUpp(foreningId: string, mapp: string, fil: File): Promise<string> {
  if (fil.size > FIL_MAX) throw new Fel('Filen är större än 20 MB. Ta ett nytt foto eller dela upp pdf:en.')
  const slut = (fil.name.split('.').pop() ?? '').toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 5) || 'pdf'
  // En del telefoner och datorer säger fel typ, eller ingen alls. Då avgör filens namn.
  const typ = FILTYPER.includes(fil.type) ? fil.type : TYP_AV_NAMN[slut]
  if (!typ) throw new Fel('Styrsam tar emot pdf och foton. Spara filen som pdf och försök igen.')
  const vag = plats.get(fil) ?? `${foreningId}/${mapp}/${crypto.randomUUID()}.${slut}`
  plats.set(fil, vag)
  const ratt = fil.type === typ ? fil : new File([fil], fil.name, { type: typ })
  const { error } = await supabase.storage.from('dokument').upload(vag, ratt, { contentType: typ, upsert: false })
  if (error) {
    const e = error as { message: string; status?: number; statusCode?: string }
    if (finnsRedan(e)) return vag
    if (e.status || e.statusCode) throw new Fel('Filen kunde inte sparas. Kontrollera att det är en pdf eller ett foto under 20 MB.')
    throw new Error(e.message)
  }
  return vag
}

// En länk som gäller i fem minuter. Den skapas bara för den som har en roll i föreningen.
export async function filLank(vag: string): Promise<string> {
  if (arVisning) {
    try { return (await import('./visning/server')).filUrl(vag) } catch { throw new Fel('Filen kunde inte öppnas. Den kan vara borttagen.') }
  }
  const { data, error } = await supabase.storage.from('dokument').createSignedUrl(vag, 300)
  if (error || !data) throw new Fel('Filen kunde inte öppnas. Den kan vara borttagen.')
  return data.signedUrl
}

// Hela filen, till exporten. Samma rättigheter som att öppna den.
export async function hamtaFil(vag: string): Promise<Uint8Array> {
  const { data, error } = await supabase.storage.from('dokument').download(vag)
  if (error || !data) throw new Fel('Filen kunde inte hämtas.')
  return new Uint8Array(await data.arrayBuffer())
}

// Ett fel här stoppar ingenting: en fil utan rad syns inte för någon och kan städas bort senare.
// Skickas felet med tas filen bort bara när databasen har sagt nej. Kom inget svar kan raden vara sparad, och då behövs filen.
export async function taBortFil(vag: string, fel?: unknown) {
  if (fel !== undefined && !(fel instanceof Fel)) return
  try { await supabase.storage.from('dokument').remove([vag]) } catch { /* filen städas bort senare */ }
}

/* ---------------------------------------------------------------- dokument och avtal */

export type Dok = {
  id: string; titel: string; typ: string; datum: string | null; filvag: string; uppladdad: string
  borttagen: string | null; borttagenAv: string | null; raderingBegard: string | null; raderingBegardAv: string | null
  forBoende?: boolean
}
// slut är dagen som skrevs in. loperTill är slutet på den period avtalet löper i nu, när det förlängs av sig självt.
export type LiveAvtal = Avtalsvillkor & { id: string; motpart: string; loperTill: string | null; sagUppSenast: string | null; dokumentId: string | null }

export async function hamtaDokument(foreningId: string): Promise<Dok[]> {
  const data = await helaListan((fran, till) => supabase.from('dokument')
    .select('id, titel, typ, datum, filvag, uppladdad, borttagen, borttagen_av, radering_begard, radering_begard_av, for_boende')
    .eq('forening_id', foreningId).order('uppladdad', { ascending: false }).order('id').range(fran, till))
  return data.map((d) => ({
    id: d.id, titel: d.titel, typ: d.typ, datum: d.datum, filvag: d.filvag, uppladdad: d.uppladdad,
    borttagen: d.borttagen, borttagenAv: d.borttagen_av, raderingBegard: d.radering_begard, raderingBegardAv: d.radering_begard_av,
    forBoende: !!d.for_boende,
  }))
}

// Avtal som inte är uppsagda, det som ska sägas upp först överst. Ett avtal vars dokument ligger
// i papperskorgen påminner inte. Med alla kommer också de uppsagda, till listan och till fakturor som kommer medan de löper ut.
export async function hamtaAvtal(foreningId: string, alla = false): Promise<LiveAvtal[]> {
  const fraga = supabase.from('avtal_uppsagning')
    .select('id, motpart, slut, loper_till, sag_upp_senast, uppsagningstid_manader, forlangs_automatiskt, forlangning_manader, uppsagd, dokument_id')
    .eq('forening_id', foreningId)
  const [{ data, error }, kastade] = await Promise.all([
    (alla ? fraga : fraga.is('uppsagd', null)).order('sag_upp_senast', { ascending: true, nullsFirst: false }),
    supabase.from('dokument').select('id').eq('forening_id', foreningId).not('borttagen', 'is', null),
  ])
  kasta(error)
  kasta(kastade.error)
  const borta = new Set((kastade.data ?? []).map((d) => d.id))
  return (data ?? []).filter((a) => !a.dokument_id || !borta.has(a.dokument_id)).map((a) => ({
    id: a.id, motpart: a.motpart, slut: a.slut, loperTill: a.loper_till ?? a.slut, sagUppSenast: a.sag_upp_senast, uppsagningstid: a.uppsagningstid_manader,
    forlangs: a.forlangs_automatiskt !== false, forlangning: a.forlangning_manader ?? null, uppsagd: a.uppsagd ?? null, dokumentId: a.dokument_id,
  }))
}

// Dokumentet och dess avtal sparas i ett steg i databasen, så att det aldrig blir ett utan det andra.
export async function sparaDokument(foreningId: string, d: { filvag: string; typ: string; titel: string; datum: string | null; avtal?: Avtalsuppgifter }): Promise<string> {
  const { data, error } = await supabase.rpc('spara_dokument', {
    p_forening: foreningId, p_filvag: d.filvag, p_typ: d.typ, p_titel: d.titel.trim(), p_datum: d.datum || null,
    p_motpart: d.avtal ? d.avtal.motpart.trim() : null, p_slut: d.avtal?.slut ?? null, p_uppsagningstid: d.avtal?.uppsagningstid ?? null,
    p_forlangs: d.avtal?.forlangs ?? true, p_forlangning: d.avtal?.forlangning ?? null,
  })
  kasta(error)
  return data as string
}

// Ett dokument raderas aldrig direkt. Det läggs i papperskorgen och kan läggas tillbaka.
export async function kastaDokument(id: string) {
  const { error } = await supabase.rpc('kasta_dokument', { p_dokument: id })
  kasta(error)
}

export async function aterstallDokument(id: string) {
  const { error } = await supabase.rpc('aterstall_dokument', { p_dokument: id })
  kasta(error)
}

// Den första i styrelsen ber om att radera, den andra säger ja. Då tas raden bort i databasen,
// och sedan filen i lagringen.
export async function raderaDokument(id: string): Promise<'begard' | 'raderat'> {
  const { data, error } = await supabase.rpc('radera_dokument', { p_dokument: id })
  kasta(error)
  if (data === 'begard') return 'begard'
  if (typeof data === 'string' && data) await taBortFil(data)
  return 'raderat'
}

// Dagen uppsägningen skickades. Avtalet försvinner då ur listan över det som ska sägas upp.
export async function avtalUppsagt(id: string) {
  nagotSparat(await supabase.from('avtal').update({ uppsagd: lokalIdag() }).eq('id', id).select('id'))
}
export async function avtalInteUppsagt(id: string) {
  nagotSparat(await supabase.from('avtal').update({ uppsagd: null }).eq('id', id).select('id'))
}
export async function andraAvtal(id: string, d: Avtalsuppgifter) {
  nagotSparat(await supabase.from('avtal').update({
    motpart: d.motpart, slut: d.slut, uppsagningstid_manader: d.uppsagningstid, forlangs_automatiskt: d.forlangs, forlangning_manader: d.forlangning,
  }).eq('id', id).select('id'))
}
export async function taBortAvtal(id: string) {
  nagotSparat(await supabase.from('avtal').delete().eq('id', id).select('id'))
}

/* ---------------------------------------------------------------- beslut att följa upp */

export type Reservation = { namn: string; skal: string | null }
export type LiveBeslut = { id: string; text: string; ansvarigId: string | null; uppfoljning: string | null; status: string; dokumentId: string | null; paragraf: string | null; reservationer?: Reservation[]
  // Fattat i ett klart protokoll eller mellan möten. Då står texten kvar som den skrevs.
  fast?: boolean }
const arFast = (b: { mote_id?: string | null; paragraf: string | null }) => !!b.mote_id || b.paragraf === 'Mellan möten'
const reservationer = (x: unknown): Reservation[] => (Array.isArray(x) ? x : []).map((r) => ({ namn: String((r as Rad).namn ?? 'En ledamot'), skal: typeof (r as Rad).skal === 'string' ? String((r as Rad).skal) : null }))

export async function hamtaBeslut(foreningId: string): Promise<LiveBeslut[]> {
  const data = await helaListan((fran, till) => supabase.from('beslut')
    .select('id, beslutstext, ansvarig_person_id, uppfoljning, status, dokument_id, paragraf, reservationer, mote_id')
    .eq('forening_id', foreningId).in('status', ['beslutat', 'pagar']).order('uppfoljning', { ascending: true, nullsFirst: false }).order('id').range(fran, till))
  return data.map((b) => ({
    id: b.id, text: b.beslutstext, ansvarigId: b.ansvarig_person_id, uppfoljning: b.uppfoljning, status: b.status,
    dokumentId: b.dokument_id, paragraf: b.paragraf, reservationer: reservationer(b.reservationer), fast: arFast(b),
  }))
}

export async function sparaBeslut(foreningId: string, d: { text: string; ansvarigId: string | null; uppfoljning: string | null; dokumentId?: string | null; paragraf?: string }) {
  const { error } = await supabase.from('beslut').insert({
    forening_id: foreningId, beslutstext: d.text.trim(), ansvarig_person_id: d.ansvarigId, uppfoljning: d.uppfoljning || null,
    dokument_id: d.dokumentId || null, paragraf: d.paragraf?.trim() || null,
  })
  kasta(error)
}

// Beslut som är genomförda, de senaste först. Listan visas på begäran.
// Finns det något bakom Visa genomförda beslut och Visa avslutade ärenden? Annars visas inte länken.
// Går det inte att få svar visas den som vanligt.
export async function finnsAvslutat(tabell: 'beslut' | 'arenden', foreningId: string): Promise<boolean> {
  const { data, error } = await supabase.from(tabell).select('id').eq('forening_id', foreningId)
    .in('status', tabell === 'beslut' ? ['genomfort', 'avbrutet'] : ['klart']).limit(1)
  return !!error || (data ?? []).length > 0
}

export async function hamtaGenomfordaBeslut(foreningId: string): Promise<LiveBeslut[]> {
  const data = await helaListan((fran, till) => supabase.from('beslut')
    .select('id, beslutstext, ansvarig_person_id, uppfoljning, status, dokument_id, paragraf, mote_id')
    .eq('forening_id', foreningId).in('status', ['genomfort', 'avbrutet']).order('uppfoljning', { ascending: false, nullsFirst: false }).order('id').range(fran, till))
  return data.map((b) => ({
    id: b.id, text: b.beslutstext, ansvarigId: b.ansvarig_person_id, uppfoljning: b.uppfoljning, status: b.status,
    dokumentId: b.dokument_id, paragraf: b.paragraf, fast: arFast(b),
  }))
}

// Ett beslut kan få ny ansvarig, nytt datum eller rättad text. Databasen godtar bara ansvariga som sitter i styrelsen.
// Text är null när beslutet står i ett klart protokoll. Då ändras bara vem som ansvarar och när det följs upp.
export async function andraBeslut(id: string, d: { text: string | null; ansvarigId: string | null; uppfoljning: string | null }) {
  const rad = { ansvarig_person_id: d.ansvarigId, uppfoljning: d.uppfoljning || null }
  nagotSparat(d.text === null
    ? await supabase.from('beslut').update(rad).eq('id', id).select('id')
    : await supabase.from('beslut').update({ ...rad, beslutstext: d.text.trim() }).eq('id', id).select('id'))
}

export async function beslutGenomfort(id: string) {
  nagotSparat(await supabase.from('beslut').update({ status: 'genomfort' }).eq('id', id).select('id'))
}
// Avbrutet är ett beslut som inte gäller längre. Beslutat lägger tillbaka det i listan.
export async function sattBeslutsstatus(id: string, status: 'avbrutet' | 'beslutat') {
  nagotSparat(await supabase.from('beslut').update({ status }).eq('id', id).select('id'))
}
// Ett beslut som skrevs in av misstag. Det som står i ett klart protokoll går inte att ta bort.
export async function taBortBeslut(id: string) {
  nagotSparat(await supabase.from('beslut').delete().eq('id', id).select('id'))
}

/* ---------------------------------------------------------------- ärenden */

export type LiveArende = {
  id: string
  rubrik: string
  kategori: string
  meddelande: string | null
  avsandare: string | null
  kontakt: string | null
  skapad: string
  svar: string | null
  svarVia: 'epost' | 'brev' | 'telefon' | 'styrsam' | null
  besvarad: string | null
  besvaradAv: string | null
  // Sant när medlemmen väntar på styrelsen: ärendet är nytt, eller medlemmen skrev senast.
  vantar: boolean
  // Sant när medlemmen har en egen länk och kan läsa det styrelsen skriver i Styrsam.
  harLank: boolean
  // Medlemmen vill ha mejl när styrelsen skriver. Bara att det finns en adress, inte adressen.
  mejlas: boolean
  // Den i styrelsen som tar hand om ärendet.
  ansvarigId: string | null
}

const ARENDE_KOLUMNER = 'id, rubrik, kategori, meddelande, avsandare_namn, avsandare_kontakt, skapad, svar, svar_via, besvarad, besvarad_av, vantar_pa_svar, har_lank, avisera_epost, ansvarig_person_id'
type ArendeRad = {
  id: string; rubrik: string; kategori: string; meddelande: string | null; avsandare_namn: string | null; avsandare_kontakt: string | null
  skapad: string; svar: string | null; svar_via: LiveArende['svarVia'] | null; besvarad: string | null; besvarad_av: string | null
  vantar_pa_svar: boolean | null; har_lank: boolean | null; avisera_epost: string | null; ansvarig_person_id?: string | null
}
const tillArende = (a: ArendeRad): LiveArende => ({
  id: a.id, rubrik: a.rubrik, kategori: a.kategori, meddelande: a.meddelande,
  avsandare: a.avsandare_namn, kontakt: a.avsandare_kontakt, skapad: a.skapad,
  svar: a.svar ?? null, svarVia: a.svar_via ?? null, besvarad: a.besvarad ?? null, besvaradAv: a.besvarad_av ?? null,
  vantar: a.vantar_pa_svar ?? !a.besvarad, harLank: !!a.har_lank, mejlas: !!a.avisera_epost, ansvarigId: a.ansvarig_person_id ?? null,
})

// Avslutade ärenden, det senast besvarade först, så att styrelsen kan se vad som sades.
export async function hamtaAvslutadeArenden(foreningId: string): Promise<LiveArende[]> {
  const data = await helaListan((fran, till) => supabase.from('arenden')
    .select(ARENDE_KOLUMNER)
    .eq('forening_id', foreningId)
    .eq('status', 'klart')
    .order('skapad', { ascending: false }).order('id').range(fran, till))
  return (data as ArendeRad[]).map(tillArende)
}

// Öppna ärenden, det äldsta först: det har väntat längst. Högst 1 000, så att en stor förening inte väntar på sidan.
export const ARENDEN_TAK = 1000
export async function hamtaArenden(foreningId: string): Promise<LiveArende[]> {
  const { data, error } = await supabase.from('arenden')
    .select(ARENDE_KOLUMNER)
    .eq('forening_id', foreningId)
    .neq('status', 'klart')
    .order('skapad')
    .limit(ARENDEN_TAK)
  kasta(error)
  return ((data ?? []) as ArendeRad[]).map(tillArende)
}

/* ---------------------------------------------------------------- medlemmen följer ärendet */

export type Arendemeddelande = { id: string; arendeId: string; fran: 'medlem' | 'styrelsen'; personId: string | null; text: string; skapad: string }

// Trådarna för de ärenden som visas. Databasen lämnar högst 1 000 rader i taget, så resten hämtas efter hand.
type Meddelanderad = { id: string; arende_id: string; fran: 'medlem' | 'styrelsen'; person_id: string | null; text: string; skapad: string }
export async function hamtaArendemeddelanden(ids: string[]): Promise<Arendemeddelande[]> {
  if (ids.length === 0) return []
  const data = await helaListan<Meddelanderad>((fran, till) => supabase.rpc('arendemeddelanden', { p_arenden: ids.slice(0, 500) }).range(fran, till))
  return data
    .map((m) => ({ id: m.id, arendeId: m.arende_id, fran: m.fran, personId: m.person_id, text: m.text, skapad: m.skapad }))
}

// Styrelsen skriver till medlemmen. Det syns på medlemmens sida, och medlemmen får ett mejl om hen vill.
export async function skrivTillMedlem(arende: string, text: string) {
  const { error } = await supabase.rpc('skriv_till_medlem', { p_arende: arende, p_text: text.trim() })
  kasta(error)
}

// En ny länk till medlemmen. Den gamla slutar fungera. Nyckeln visas bara här, en gång.
export async function nyMedlemslank(arende: string): Promise<string> {
  const { data, error } = await supabase.rpc('ny_medlemslank', { p_arende: arende })
  kasta(error)
  return data as string
}

export type MittArende = {
  kod: string; forening: string; samfallighet: boolean; jour: string | null; formular: string | null
  kategori: string; rubrik: string; skapad: string; status: 'nytt' | 'pagar' | 'klart'; avslutad: string | null
  namn: string | null; meddelande: string | null; epost: string | null
  tidigtSvar: { via: 'epost' | 'brev' | 'telefon'; text?: string; nar: string | null } | null
  meddelanden: { fran: 'medlem' | 'styrelsen'; text: string; skapad: string }[]
  // Finns när ärendet är en ansökan. Beslutet syns först när styrelsen har lämnat beskedet.
  ansokan?: { slag: Ansokan['slag']; status: 'provas' | 'kompletteras' | 'aterkallad' | 'beviljad' | 'nekad'; fran: string | null; till: string | null; beslutad: string | null } | null
}

// Medlemmens sida. Bara nyckeln i länken behövs, ingen inloggning.
export async function hamtaMittArende(nyckel: string): Promise<MittArende> {
  const { data, error } = await supabase.rpc('mitt_arende', { p_nyckel: nyckel })
  kasta(error)
  const d = data as Omit<MittArende, 'tidigtSvar'> & { tidigt_svar: MittArende['tidigtSvar'] }
  return { ...d, tidigtSvar: d.tidigt_svar ?? null, meddelanden: d.meddelanden ?? [] }
}

export async function skrivTillStyrelsen(nyckel: string, text: string) {
  const { error } = await supabase.rpc('skriv_till_styrelsen', { p_nyckel: nyckel, p_text: text.trim() })
  kasta(error)
}

// Tom adress stänger av mejlen.
export async function andraArendemejl(nyckel: string, epost: string): Promise<string | null> {
  const { data, error } = await supabase.rpc('andra_arendemejl', { p_nyckel: nyckel, p_epost: epost.trim() || null })
  kasta(error)
  return (data as string | null) ?? null
}

/* ---------------------------------------------------------------- Från styrelsen */
// Styrelsen skriver till de boende. Sidan för de boende nås med samma nyckel som formuläret, utan inloggning.

export type Nyhet = {
  id: string; rubrik: string; text: string; publicerad: string; andrad: string | null; visasTill: string | null
  av: string | null; mejlad: string | null; mejlade: number | null
}
export const NYHETER_TAK = 100

export async function hamtaNyheter(foreningId: string): Promise<Nyhet[]> {
  const { data, error } = await supabase.from('nyheter').select('id, rubrik, text, publicerad, andrad, visas_till, av, mejlad, mejlade')
    .eq('forening_id', foreningId).order('publicerad', { ascending: false }).limit(NYHETER_TAK)
  kasta(error)
  return (data ?? []).map((n) => ({ id: n.id, rubrik: n.rubrik, text: n.text, publicerad: n.publicerad, andrad: n.andrad, visasTill: n.visas_till,
    av: n.av, mejlad: n.mejlad, mejlade: n.mejlade }))
}

// mejlade är hur många mejl som lämnades till e-posttjänsten, mottagare hur många som har bekräftat att de vill ha mejl.
export async function publiceraNyhet(foreningId: string, d: { rubrik: string; text: string; visasTill: string | null; mejla: boolean }) {
  const { data, error } = await supabase.rpc('publicera_nyhet', {
    p_forening: foreningId, p_rubrik: d.rubrik.trim(), p_text: d.text.trim(), p_visas_till: d.visasTill || null, p_mejla: d.mejla,
  })
  kasta(error)
  return data as { id: string; mejlade: number; mottagare: number; dagar?: number }
}

// Hur långt mejlen med nyheterna har kommit. Efter en månad städas raderna, och då visas bara hur många som skulle få den.
export type Mejllage = { framme: number; vantar: number; fel: number }
export async function hamtaMejllage(foreningId: string): Promise<Record<string, Mejllage>> {
  const { data, error } = await supabase.rpc('nyhetsmejl_lage', { p_forening: foreningId })
  kasta(error)
  return Object.fromEntries(((data ?? []) as ({ nyhet_id: string } & Mejllage)[]).map((r) => [r.nyhet_id, { framme: r.framme, vantar: r.vantar, fel: r.fel }]))
}

export async function andraNyhet(id: string, d: { rubrik: string; text: string; visasTill: string | null }) {
  nagotSparat(await supabase.from('nyheter').update({ rubrik: d.rubrik.trim(), text: d.text.trim(), visas_till: d.visasTill || null }).eq('id', id).select('id'))
}

export async function taBortNyhet(id: string) {
  nagotSparat(await supabase.from('nyheter').delete().eq('id', id).select('id'))
}

// Bara antalet. Styrelsen ser aldrig adresserna.
export async function antalNyhetsmejl(foreningId: string): Promise<number> {
  const { data, error } = await supabase.rpc('nyhetsmejl_antal', { p_forening: foreningId })
  kasta(error)
  return Number(data ?? 0)
}

export async function visaForBoende(dokumentId: string, visa: boolean) {
  nagotSparat(await supabase.from('dokument').update({ for_boende: visa }).eq('id', dokumentId).select('id'))
}

export type Boendesida = {
  forening: string; samfallighet: boolean; jour: string | null
  nyheter: { id: string; rubrik: string; text: string; publicerad: string; andrad: string | null }[]
  dokument: { id: string; titel: string; typ: string; datum: string | null; filvag: string }[]
  handelse: { id: string; slag: 'ring' | 'plats'; typ: string; rubrik: string; telefon: string | null; text: string | null }[]
}
export async function hamtaBoendesidan(nyckel: string): Promise<Boendesida> {
  const { data, error } = await supabase.rpc('boendesidan', { p_nyckel: nyckel })
  kasta(error)
  const d = data as Boendesida
  return { ...d, nyheter: d.nyheter ?? [], dokument: d.dokument ?? [], handelse: d.handelse ?? [] }
}

export async function prenumereraNyheter(nyckel: string, epost: string) {
  const { error } = await supabase.rpc('prenumerera_nyheter', { p_nyckel: nyckel, p_epost: epost.trim() })
  kasta(error)
}

export async function nyhetsmejlStatus(nyckel: string): Promise<{ forening: string; epost: string; bekraftad: boolean; sida: string | null }> {
  const { data, error } = await supabase.rpc('nyhetsmejl_status', { p_nyckel: nyckel })
  kasta(error)
  return data as { forening: string; epost: string; bekraftad: boolean; sida: string | null }
}

export async function bekraftaNyhetsmejl(nyckel: string) {
  const { error } = await supabase.rpc('bekrafta_nyhetsmejl', { p_nyckel: nyckel })
  kasta(error)
}

export async function slutaNyhetsmejl(nyckel: string) {
  const { error } = await supabase.rpc('sluta_nyhetsmejl', { p_nyckel: nyckel })
  kasta(error)
}

// Styrsam skickar inte svaret. Det sparas här, med hur det når medlemmen, så att resten av styrelsen ser det.
export async function svaraArende(id: string, svar: string, via: 'epost' | 'brev' | 'telefon') {
  const { error } = await supabase.rpc('svara_arende', { p_arende: id, p_svar: svar.trim(), p_via: via })
  kasta(error)
}

// Databasen sätter själv dagen och vem som avslutade. Går också de dagar i läsläget då styrelsen får svara medlemmar.
export async function avslutaArende(id: string) {
  kasta((await supabase.rpc('avsluta_arende', { p_arende: id })).error)
}
export async function oppnaArende(id: string) {
  kasta((await supabase.rpc('oppna_arende', { p_arende: id })).error)
}
// Vem i styrelsen som tar hand om ärendet. Medlemmen ser det inte.
export async function taHandOmArende(id: string, personId: string | null) {
  nagotSparat(await supabase.from('arenden').update({ ansvarig_person_id: personId }).eq('id', id).select('id'))
}

// Byter nyckeln i formulärets länk och QR-kod. Den gamla slutar fungera direkt.
export async function nyFormularNyckel(foreningId: string): Promise<string> {
  const { data, error } = await supabase.rpc('ny_formularnyckel', { p_forening: foreningId })
  kasta(error)
  return data as string
}

export async function hamtaFormularNyckel(foreningId: string): Promise<string | null> {
  const { data, error } = await supabase.from('foreningar').select('formular_nyckel').eq('id', foreningId).maybeSingle()
  kasta(error)
  return data?.formular_nyckel ?? null
}

/* ---------------------------------------------------------------- medlemmarnas formulär, utan inloggning */

// Det formuläret får veta om föreningen: namnet, om det är en samfällighet och jourens nummer.
export async function formularForening(nyckel: string): Promise<{ namn: string; samfallighet: boolean; jour: string | null; svarar: boolean } | null> {
  const { data, error } = await supabase.rpc('formular_info', { p_nyckel: nyckel })
  kasta(error)
  const r = (data as { namn: string; typ: string; jour_telefon: string | null; svarar?: boolean | null }[] | null)?.[0]
  return r ? { namn: r.namn, samfallighet: r.typ === 'samfallighet', jour: r.jour_telefon, svarar: r.svarar !== false } : null
}

// betalarSjalv: sant om styrelsen betalar fakturorna i banken, falskt om förvaltaren gör det, tomt om ingen har svarat.
export type Foreningsuppgifter = { jourTelefon: string; forvaltare: string; betalarSjalv: boolean | null; samfallighet?: boolean }
export async function hamtaForeningsuppgifter(foreningId: string): Promise<Foreningsuppgifter> {
  const { data, error } = await supabase.from('foreningar').select('jour_telefon, forvaltare, betalar_sjalv, typ').eq('id', foreningId).maybeSingle()
  kasta(error)
  return { jourTelefon: data?.jour_telefon ?? '', forvaltare: data?.forvaltare ?? '', betalarSjalv: data?.betalar_sjalv ?? null, samfallighet: data?.typ === 'samfallighet' }
}
export async function sparaForeningsuppgifter(foreningId: string, u: Foreningsuppgifter) {
  nagotSparat(await supabase.from('foreningar')
    .update({ jour_telefon: u.jourTelefon.trim() || null, forvaltare: u.forvaltare.trim() || null, betalar_sjalv: u.betalarSjalv }).eq('id', foreningId).select('id'))
}
export async function sparaVemBetalar(foreningId: string, sjalv: boolean) {
  nagotSparat(await supabase.from('foreningar').update({ betalar_sjalv: sjalv }).eq('id', foreningId).select('id'))
}
export async function hamtaVemBetalar(foreningId: string): Promise<boolean | null> {
  const { data, error } = await supabase.from('foreningar').select('betalar_sjalv').eq('id', foreningId).maybeSingle()
  kasta(error)
  return data?.betalar_sjalv ?? null
}

/* ---------------------------------------------------------------- leverantörer */

export type Leverantor = {
  id: string; namn: string; orgnr: string | null; bankgiro: string | null
  // Ett bankgiro som en ledamot har lagt in och som väntar på att en annan godkänner det.
  foreslagetBankgiro: string | null; foreslagetAv: string | null; foreslagetNar: string | null
  // En leverantör som styrelsen har spärrat som misstänkt bedrägeri.
  blockerad: string | null; blockeradAv: string | null; blockeradSkal: string | null
  // Numret från avtalet, att ringa när bankgirot ändras. Aldrig numret på en faktura.
  telefon: string | null; telefonAv: string | null; telefonNar: string | null
}
export async function hamtaLeverantorer(foreningId: string): Promise<Leverantor[]> {
  const { data, error } = await supabase.from('leverantorer')
    .select('id, namn, orgnr, bankgiro, foreslaget_bankgiro, foreslaget_av, foreslaget_nar, blockerad, blockerad_av, blockerad_skal, telefon, telefon_av, telefon_nar').eq('forening_id', foreningId).order('namn')
  kasta(error)
  return (data ?? []).map((l) => ({
    id: l.id, namn: l.namn, orgnr: l.orgnr ?? null, bankgiro: l.bankgiro ?? null,
    foreslagetBankgiro: l.foreslaget_bankgiro ?? null, foreslagetAv: l.foreslaget_av ?? null, foreslagetNar: l.foreslaget_nar ?? null,
    blockerad: l.blockerad ?? null, blockeradAv: l.blockerad_av ?? null, blockeradSkal: l.blockerad_skal ?? null,
    telefon: l.telefon ?? null, telefonAv: l.telefon_av ?? null, telefonNar: l.telefon_nar ?? null,
  }))
}
export async function sattLeverantorTelefon(id: string, telefon: string) {
  kasta((await supabase.rpc('satt_leverantor_telefon', { p_leverantor: id, p_telefon: telefon.trim() || null })).error)
}

// ---------------------------------------------------------------- Behörigheter utanför Styrsam
export type BehorighetTyp = 'bank_betala' | 'bank_se' | 'kort' | 'firmatecknare' | 'nycklar' | 'forvaltare' | 'annat'
export const BEHORIGHET: Record<BehorighetTyp, string> = {
  bank_betala: 'Kan betala från föreningens konto', bank_se: 'Kan se föreningens konto', kort: 'Har föreningens kort',
  firmatecknare: 'Tecknar föreningens firma', nycklar: 'Har huvudnyckel eller taggar', forvaltare: 'Kan logga in hos förvaltaren',
  annat: 'Annat',
}
export type Behorighet = {
  id: string; personId: string; typ: BehorighetTyp; beskrivning: string | null
  tillagd: string; borttagen: string | null; borttagenAv: string | null
}
export async function hamtaBehorigheter(foreningId: string): Promise<Behorighet[]> {
  const { data, error } = await supabase.from('behorigheter')
    .select('id, person_id, typ, beskrivning, tillagd, borttagen, borttagen_av').eq('forening_id', foreningId).order('tillagd')
  kasta(error)
  return (data ?? []).map((b) => ({
    id: b.id, personId: b.person_id, typ: b.typ as BehorighetTyp, beskrivning: b.beskrivning ?? null,
    tillagd: b.tillagd, borttagen: b.borttagen ?? null, borttagenAv: b.borttagen_av ?? null,
  }))
}
export async function laggTillBehorighet(foreningId: string, personId: string, typ: BehorighetTyp, beskrivning: string) {
  kasta((await supabase.rpc('lagg_till_behorighet', {
    p_forening: foreningId, p_person: personId, p_typ: typ, p_beskrivning: beskrivning.trim() || null,
  })).error)
}
export async function taBortBehorighet(id: string) {
  kasta((await supabase.rpc('ta_bort_behorighet', { p_behorighet: id })).error)
}
// Vilka i föreningen har ett uppdrag i dag. En behörighet hos någon utan uppdrag ska tas bort.
export type Uppdrag = { personId: string; namn: string; roll: string; fran: string; till: string | null }
export async function hamtaUppdrag(foreningId: string): Promise<Uppdrag[]> {
  const { data, error } = await supabase.from('roller')
    .select('person_id, roll, mandat_fran, mandat_till, personer(namn)').eq('forening_id', foreningId)
  kasta(error)
  return (data ?? []).map((r) => ({
    personId: r.person_id, roll: r.roll, fran: r.mandat_fran, till: r.mandat_till ?? null,
    namn: (r.personer as unknown as { namn: string } | null)?.namn ?? 'Okänd',
  }))
}
export const harUppdragIdag = (u: Uppdrag[], personId: string, idag: string) =>
  u.some((r) => r.personId === personId && r.fran <= idag && (!r.till || r.till >= idag))

// ---------------------------------------------------------------- Jäv
export type Jav = { id: string; personId: string; leverantorId: string; beskrivning: string; anmald: string; upphort: string | null }
export type Javsdeklaration = { personId: string; ar: number; lamnad: string }
export async function hamtaJav(foreningId: string): Promise<{ jav: Jav[]; deklarationer: Javsdeklaration[] }> {
  const [j, d] = await Promise.all([
    supabase.from('jav').select('id, person_id, leverantor_id, beskrivning, anmald, upphort').eq('forening_id', foreningId).order('anmald'),
    supabase.from('javsdeklarationer').select('person_id, ar, lamnad').eq('forening_id', foreningId),
  ])
  kasta(j.error); kasta(d.error)
  return {
    jav: (j.data ?? []).map((x) => ({ id: x.id, personId: x.person_id, leverantorId: x.leverantor_id, beskrivning: x.beskrivning, anmald: x.anmald, upphort: x.upphort ?? null })),
    deklarationer: (d.data ?? []).map((x) => ({ personId: x.person_id, ar: x.ar, lamnad: x.lamnad })),
  }
}
export async function lamnaJavsdeklaration(foreningId: string, kopplingar: { leverantor: string; beskrivning: string }[]) {
  kasta((await supabase.rpc('lamna_javsdeklaration', { p_forening: foreningId, p_kopplingar: kopplingar })).error)
}

// ---------------------------------------------------------------- Rutinen mot bedrägerier
export type RutinLasning = { personId: string; version: string; last: string }
export async function hamtaRutinLasningar(foreningId: string): Promise<RutinLasning[]> {
  const { data, error } = await supabase.from('rutin_lasningar').select('person_id, version, last').eq('forening_id', foreningId)
  kasta(error)
  return (data ?? []).map((r) => ({ personId: r.person_id, version: r.version, last: r.last }))
}
export async function lasRutin(foreningId: string, version: string) {
  kasta((await supabase.rpc('las_rutin', { p_forening: foreningId, p_version: version })).error)
}
// Bankgirot gäller först när en annan ledamot har godkänt det.
export async function foreslaLeverantor(foreningId: string, d: { namn: string; orgnr: string; bankgiro: string }): Promise<string> {
  const { data, error } = await supabase.rpc('foresla_leverantor', {
    p_forening: foreningId, p_namn: d.namn.trim(), p_orgnr: orgnrForm(d.orgnr) || null, p_bankgiro: d.bankgiro.trim(),
  })
  kasta(error)
  return data as string
}
export async function andraLeverantor(id: string, d: { namn: string; orgnr: string }) {
  kasta((await supabase.rpc('andra_leverantor', { p_leverantor: id, p_namn: d.namn.trim(), p_orgnr: orgnrForm(d.orgnr) || null })).error)
}
export async function taBortLeverantor(id: string) {
  kasta((await supabase.rpc('ta_bort_leverantor', { p_leverantor: id })).error)
}
export async function godkannLeverantor(id: string) {
  const { error } = await supabase.rpc('godkann_leverantor', { p_leverantor: id })
  kasta(error)
}
export async function avvisaLeverantor(id: string) {
  const { error } = await supabase.rpc('avvisa_leverantor', { p_leverantor: id })
  kasta(error)
}

/* ---------------------------------------------------------------- årets uppgifter */

export type Arsuppgift = {
  id: string; text: string; datum: string; upprepning: string; typ: string
  ansvarigId: string | null; senastKlar: string | null
}
export type NyArsuppgift = { text: string; datum: string; upprepning: string; typ: string; ansvarigId: string | null }
const arsrad = (foreningId: string, d: NyArsuppgift) => ({
  forening_id: foreningId, handelse: d.text.trim(), datum: d.datum, upprepning: d.upprepning, typ: d.typ, ansvarig_person_id: d.ansvarigId,
})
// Det som inte är avslutat, det som ska göras först överst.
export async function hamtaAret(foreningId: string): Promise<Arsuppgift[]> {
  const { data, error } = await supabase.from('arshjul')
    .select('id, handelse, datum, upprepning, typ, ansvarig_person_id, senast_klar').eq('forening_id', foreningId).eq('avslutad', false).order('datum')
  kasta(error)
  return (data ?? []).map((u) => ({
    id: u.id, text: u.handelse, datum: u.datum, upprepning: u.upprepning, typ: u.typ,
    ansvarigId: u.ansvarig_person_id ?? null, senastKlar: u.senast_klar ?? null,
  }))
}
export async function sparaArsuppgifter(foreningId: string, rader: NyArsuppgift[]) {
  const { error } = await supabase.from('arshjul').insert(rader.map((d) => arsrad(foreningId, d)))
  kasta(error)
}
export async function andraArsuppgift(id: string, d: NyArsuppgift) {
  nagotSparat(await supabase.from('arshjul')
    .update({ handelse: d.text.trim(), datum: d.datum, upprepning: d.upprepning, typ: d.typ, ansvarig_person_id: d.ansvarigId }).eq('id', id).select('id'))
}
export async function taBortArsuppgift(id: string) {
  nagotSparat(await supabase.from('arshjul').delete().eq('id', id).select('id'))
}
// Svaret är dagen uppgiften kommer tillbaka, eller tomt om den inte kommer tillbaka.
// Dagen skickas med, så att två som trycker samtidigt inte hoppar över en gång.
export async function arsuppgiftKlar(id: string, datum: string): Promise<string | null> {
  const { data, error } = await supabase.rpc('arshjul_klart', { p_uppgift: id, p_datum: datum })
  kasta(error)
  return (data as string | null) ?? null
}

/* ---------------------------------------------------------------- stämman */

export type Motion = { id: string; rubrik: string; text: string; inlamnadAv: string | null; inkom: string; yttrande: string | null; beslut: 'bifall' | 'avslag' | 'besvarad' | null }
export type Stamma = {
  id: string; moteId: string; extra: boolean; datum: string; tid: string; plats: string | null
  kallelseVeckor: number; motionSistaDag: string | null; kallelseSkickad: string | null; andratEfterKallelse: boolean
  dagordning: string[]; motioner: Motion[]
}
const tidSv = (ts: string) => new Date(ts).toLocaleString('sv-SE', { timeZone: 'Europe/Stockholm', hour: '2-digit', minute: '2-digit' })
const datumSv = (ts: string) => new Date(ts).toLocaleDateString('sv-SE', { timeZone: 'Europe/Stockholm' })

// Alla stämmor, den som ligger längst fram i tiden sist.
export async function hamtaStammor(foreningId: string): Promise<Stamma[]> {
  const [s, mo] = await Promise.all([
    supabase.from('stammor').select('id, mote_id, motion_sista_dag, kallelse_skickad, kallelse_veckor, moten(typ, datum, plats, dagordning, andrad)').eq('forening_id', foreningId),
    supabase.from('motioner').select('id, stamma_id, rubrik, text, inlamnad_av, inkom, styrelsens_yttrande, beslut').eq('forening_id', foreningId).order('inkom'),
  ])
  kasta(s.error); kasta(mo.error)
  type M = { typ: string; datum: string; plats: string | null; dagordning: unknown; andrad: string | null }
  type Rad = { id: string; mote_id: string | null; motion_sista_dag: string | null; kallelse_skickad: string | null; kallelse_veckor: number | null; moten: M | M[] | null }
  const motioner = (mo.data ?? []) as { id: string; stamma_id: string; rubrik: string; text: string; inlamnad_av: string | null; inkom: string; styrelsens_yttrande: string | null; beslut: Motion['beslut'] }[]
  return ((s.data ?? []) as unknown as Rad[]).flatMap((r) => {
    const m = Array.isArray(r.moten) ? r.moten[0] : r.moten
    if (!m) return []
    return [{
      id: r.id, moteId: r.mote_id ?? '', extra: m.typ === 'extrastamma', datum: datumSv(m.datum), tid: tidSv(m.datum), plats: m.plats,
      kallelseVeckor: r.kallelse_veckor ?? 4, motionSistaDag: r.motion_sista_dag, kallelseSkickad: r.kallelse_skickad,
      andratEfterKallelse: !!r.kallelse_skickad && !!m.andrad && m.andrad > r.kallelse_skickad,
      dagordning: Array.isArray(m.dagordning) ? (m.dagordning as unknown[]).map(String) : [],
      motioner: motioner.filter((x) => x.stamma_id === r.id).map((x) => ({ id: x.id, rubrik: x.rubrik, text: x.text, inlamnadAv: x.inlamnad_av, inkom: x.inkom, yttrande: x.styrelsens_yttrande, beslut: x.beslut })),
    }]
  }).sort((a, b) => a.datum.localeCompare(b.datum) || a.tid.localeCompare(b.tid))
}

export type NyStamma = { extra: boolean; datum: string; tid: string; plats: string; kallelseVeckor: number; motionSistaDag: string | null; dagordning: string[] }
// Mötet, stämman och fristerna i Årets uppgifter sparas i ett svep. Ändras stämman följer fristerna med.
export async function planeraStamma(foreningId: string, id: string | null, d: NyStamma, frister: { text: string; datum: string; typ: string }[]): Promise<string> {
  const { data, error } = await supabase.rpc('planera_stamma', {
    p_forening: foreningId, p_stamma: id, p_slag: d.extra ? 'extrastamma' : 'stamma', p_datum: d.datum, p_tid: d.tid, p_plats: d.plats, p_dagordning: d.dagordning,
    p_kallelse_veckor: d.kallelseVeckor, p_motion_sista_dag: d.motionSistaDag, p_frister: frister,
  })
  kasta(error)
  return data as string
}
export async function taBortStamma(id: string) {
  kasta((await supabase.rpc('ta_bort_stamma', { p_stamma: id })).error)
}
export async function kallelsenSkickad(stammaId: string, skickad: boolean) {
  kasta((await supabase.rpc('stammans_kallelse', { p_stamma: stammaId, p_skickad: skickad })).error)
}
export type NyMotion = { rubrik: string; text: string; inlamnadAv: string; inkom: string }
export async function sparaMotion(foreningId: string, stammaId: string, id: string | null, m: NyMotion) {
  const rad = { rubrik: m.rubrik.trim(), text: m.text.trim(), inlamnad_av: m.inlamnadAv.trim() || null, inkom: m.inkom }
  nagotSparat(id
    ? await supabase.from('motioner').update(rad).eq('id', id).select('id')
    : await supabase.from('motioner').insert({ ...rad, forening_id: foreningId, stamma_id: stammaId }).select('id'))
}
export async function taBortMotion(id: string) {
  nagotSparat(await supabase.from('motioner').delete().eq('id', id).select('id'))
}
export async function sparaYttrande(motionId: string, yttrande: string) {
  nagotSparat(await supabase.from('motioner').update({ styrelsens_yttrande: yttrande.trim() || null }).eq('id', motionId).select('id'))
}
// Vad stämman beslutade om motionen.
export async function sparaMotionsbeslut(motionId: string, beslut: Motion['beslut']) {
  nagotSparat(await supabase.from('motioner').update({ beslut }).eq('id', motionId).select('id'))
}

/* ---------------------------------------------------------------- kom igång */

// Det en ny förening behöver göra den första veckan. Varje steg avgörs av det som faktiskt finns i databasen.
export type KomIgang = { styrelse: number; vemBetalar: boolean; leverantorer: boolean; dokument: boolean; arenden: boolean; aret: boolean }
export async function hamtaKomIgang(foreningId: string): Promise<KomIgang> {
  const en = (tabell: string) => supabase.from(tabell).select('id').eq('forening_id', foreningId).limit(1)
  const [s, b, l, d, a, ar] = await Promise.all([
    hamtaStyrelsen(foreningId), hamtaVemBetalar(foreningId), hamtaLeverantorer(foreningId), en('dokument'), en('arenden'), en('arshjul'),
  ])
  kasta(d.error); kasta(a.error); kasta(ar.error)
  return {
    styrelse: s.filter((x) => STYRELSEROLLER.includes(x.roll)).length, vemBetalar: b !== null,
    leverantorer: l.some((x) => x.bankgiro || x.foreslagetBankgiro),
    dokument: (d.data ?? []).length > 0, arenden: (a.data ?? []).length > 0, aret: (ar.data ?? []).length > 0,
  }
}

export type Skickat = { kod: string; lank: string | null; mejlad: boolean }
export async function lamnaArende(nyckel: string, d: { lgh: string; namn: string; typ: string; text: string; kontakt: string; mejla: boolean }): Promise<Skickat> {
  const { data, error } = await supabase.rpc('skicka_arende', {
    p_nyckel: nyckel, p_lagenhet: d.lgh.trim(), p_namn: d.namn.trim(), p_kategori: d.typ,
    p_meddelande: d.text.trim(), p_kontakt: d.kontakt.trim() || null, p_avisera: d.mejla,
  })
  kasta(error)
  const r = (data as { kod: string; lank: string; mejlad: boolean }[] | null)?.[0]
  if (!r) throw new Fel('Meddelandet kom inte fram. Försök igen.')
  return { kod: r.kod, lank: r.lank, mejlad: !!r.mejlad }
}

// En ansökan om andrahand eller ombyggnad. Medlemmen får samma kvitto och länk som för ett ärende.
export async function skickaAnsokan(nyckel: string, d: { lgh: string; namn: string; kontakt: string; mejla: boolean; ansokan: Formularsansokan }): Promise<Skickat> {
  const { slag, ...uppgifter } = d.ansokan
  const { data, error } = await supabase.rpc('skicka_ansokan', {
    p_nyckel: nyckel, p_lagenhet: d.lgh.trim(), p_namn: d.namn.trim(), p_slag: slag, p_uppgifter: uppgifter, p_kontakt: d.kontakt.trim() || null, p_avisera: d.mejla,
  })
  kasta(error)
  const r = (data as { kod: string; lank: string; mejlad: boolean }[] | null)?.[0]
  if (!r) throw new Fel('Ansökan kom inte fram. Försök igen.')
  return { kod: r.kod, lank: r.lank, mejlad: !!r.mejlad }
}

// Köerna som de boende kan ställa sig i, med föreningens egna regler. Inga namn och inga lägenheter följer med.
export type Platskoer = { regler: string | null; vidNej: VidNej; koer: { slag: Platsslag; platser: number; laddning: boolean; ko: number }[] }
export async function hamtaPlatskoer(nyckel: string): Promise<Platskoer> {
  const { data, error } = await supabase.rpc('platskoer', { p_nyckel: nyckel })
  kasta(error)
  const d = data as { regler?: string | null; vid_nej?: VidNej; koer?: Platskoer['koer'] } | null
  return { regler: d?.regler ?? null, vidNej: d?.vid_nej ?? 'behall', koer: d?.koer ?? [] }
}
export async function stallIKo(nyckel: string, d: { slag: Platsslag; lgh: string; namn: string; laddning: boolean; onskemal: string; kontakt: string; mejla: boolean }): Promise<{ lank: string; nummer: number; mejlad: boolean }> {
  const { data, error } = await supabase.rpc('stall_i_ko', {
    p_nyckel: nyckel, p_slag: d.slag, p_lagenhet: d.lgh.trim(), p_namn: d.namn.trim(), p_laddning: d.laddning, p_onskemal: d.onskemal.trim() || null, p_kontakt: d.kontakt.trim() || null, p_avisera: d.mejla,
  })
  kasta(error)
  const r = (data as { lank: string; nummer: number; mejlad: boolean }[] | null)?.[0]
  if (!r) throw new Fel('Anmälan kom inte fram. Försök igen.')
  return { lank: r.lank, nummer: r.nummer, mejlad: !!r.mejlad }
}
// Den boendes egen rad i kön, läst med den egna länken.
export type MinKoplats = {
  forening: string; samfallighet: boolean; formular: string | null; slag: Platsslag; namn: string; lagenhet: string; status: Kopost['status']; kodatum: string; laddning: boolean; onskemal: string | null
  nummer: number | null; antal: number; svaraSenast: string | null; fran: string | null; avslutad: string | null; epost: string | null
  plats: { beteckning: string; laddning: boolean; avgift: number | null; avgiftPer: Plats['avgiftPer']; ledigFran: string | null } | null; regler: string | null; vidNej: VidNej
}
export async function hamtaMinKoplats(nyckel: string): Promise<MinKoplats> {
  const { data, error } = await supabase.rpc('min_koplats', { p_nyckel: nyckel })
  kasta(error)
  const d = data as Omit<MinKoplats, 'svaraSenast' | 'vidNej' | 'plats'> & { svara_senast: string | null; vid_nej: VidNej; plats: { beteckning: string; laddning: boolean; avgift: number | null; avgift_per: Plats['avgiftPer']; ledig_fran: string | null } | null }
  return { ...d, svaraSenast: d.svara_senast ?? null, vidNej: d.vid_nej, plats: d.plats ? { beteckning: d.plats.beteckning, laddning: !!d.plats.laddning, avgift: d.plats.avgift == null ? null : Number(d.plats.avgift), avgiftPer: d.plats.avgift_per, ledigFran: d.plats.ledig_fran ?? null } : null }
}
export async function svaraOmPlats(nyckel: string, ja: boolean) { kasta((await supabase.rpc('svara_om_plats', { p_nyckel: nyckel, p_ja: ja })).error) }
export async function lamnaPlatsko(nyckel: string) { kasta((await supabase.rpc('lamna_platsko', { p_nyckel: nyckel })).error) }
// Tom adress stänger av mejlen.
export async function andraPlatsmejl(nyckel: string, epost: string): Promise<string | null> {
  const { data, error } = await supabase.rpc('andra_platsmejl', { p_nyckel: nyckel, p_epost: epost.trim() || null })
  kasta(error)
  return (data as string | null) ?? null
}

/* ---------------------------------------------------------------- styrelsen och inbjudningar */

export type Ledamot = { rollId: string; personId: string; namn: string; roll: string; firmatecknare: boolean; mandatFran: string; mandatTill: string | null }
export type Inbjudan = { id: string; roll: string; epost: string | null; giltigTill: string; skapad: string }

// Alla med en pågående roll i föreningen, ordföranden först.
export async function hamtaStyrelsen(foreningId: string): Promise<Ledamot[]> {
  return (await hamtaAllaUppdrag(foreningId)).filter((r) => pagarDen(r, lokalIdag()))
}
export const pagarDen = (r: Ledamot, dag: string) => r.mandatFran <= dag && (!r.mandatTill || r.mandatTill >= dag)
// Alla som har eller har haft ett uppdrag. Namnen behövs i protokoll och beslut också efter att någon har slutat.
export async function hamtaAllaUppdrag(foreningId: string): Promise<Ledamot[]> {
  const { data, error } = await supabase.from('roller')
    .select('id, person_id, roll, firmatecknare, mandat_fran, mandat_till, personer(namn)')
    .eq('forening_id', foreningId)
  kasta(error)
  return (data ?? [])
    .filter((r) => r.roll !== 'boende')
    .map((r) => ({
      rollId: r.id, personId: r.person_id, roll: r.roll, firmatecknare: !!r.firmatecknare, mandatFran: r.mandat_fran, mandatTill: r.mandat_till,
      namn: (r.personer as unknown as { namn: string } | null)?.namn ?? 'Okänd',
    }))
    .sort((a, b) => ordning.indexOf(a.roll) - ordning.indexOf(b.roll) || a.namn.localeCompare(b.namn, 'sv'))
}

export async function farBjudaIn(foreningId: string): Promise<boolean> {
  const { data, error } = await supabase.rpc('far_hantera_roller', { f: foreningId })
  kasta(error)
  return data === true
}

// Inbjudningar som ingen har tackat ja till än, också de som har gått ut de senaste tre månaderna. Bara ordföranden och firmatecknarna ser dem.
export async function hamtaInbjudningar(foreningId: string): Promise<Inbjudan[]> {
  const { data, error } = await supabase.from('inbjudningar')
    .select('id, roll, epost, giltig_till, skapad')
    .eq('forening_id', foreningId).is('anvand', null).gt('giltig_till', new Date(Date.now() - 90 * 864e5).toISOString())
    .order('skapad')
  kasta(error)
  return (data ?? []).map((i) => ({ id: i.id, roll: i.roll, epost: i.epost, giltigTill: i.giltig_till, skapad: i.skapad ?? i.giltig_till }))
}

// Inbjudan gäller bara den adress som skrivs här. Någon annan kan inte tacka ja med länken.
export async function bjudIn(foreningId: string, roll: string, epost: string): Promise<string> {
  const { data, error } = await supabase.rpc('bjud_in', { p_forening: foreningId, p_roll: roll, p_epost: epost.trim() })
  kasta(error)
  return data as string
}

// Skicka igen: samma person och roll får en ny länk som gäller i 14 dagar. Den gamla slutar fungera.
export async function fornyInbjudan(id: string): Promise<string> {
  const { data, error } = await supabase.rpc('forny_inbjudan', { p_inbjudan: id })
  kasta(error)
  return data as string
}

export const inbjudanUte = (i: Inbjudan, nu = Date.now()) => new Date(i.giltigTill).getTime() <= nu
// En inbjudan som ingen har svarat på efter tre dagar visas på Idag.
export const inbjudanGammal = (i: Inbjudan, nu = Date.now()) => nu - new Date(i.skapad).getTime() > 3 * 864e5

// Byt uppdrag: det gamla får en sista dag och det nya börjar i dag. Personen behöver inte bjudas in igen.
export async function bytUppdrag(rollId: string, ny: string) {
  const { error } = await supabase.rpc('byt_uppdrag', { p_roll: rollId, p_ny: ny })
  kasta(error)
}

export async function dragTillbaka(id: string) {
  nagotSparat(await supabase.from('inbjudningar').delete().eq('id', id).select('id'))
}

/* ---------------------------------------------------------------- att tacka ja */

export async function inbjudanInfo(nyckel: string): Promise<{ forening: string; roll: string; giltigTill: string; inbjudenAv: string | null } | null> {
  const { data, error } = await supabase.rpc('inbjudan_info', { p_nyckel: nyckel })
  kasta(error)
  const r = (data as { forening: string; roll: string; giltig_till: string; inbjuden_av?: string | null }[] | null)?.[0]
  return r ? { forening: r.forening, roll: r.roll, giltigTill: r.giltig_till, inbjudenAv: r.inbjuden_av ?? null } : null
}

// Servern låser inbjudan till adressen och skapar kontot. Felen från funktionen är skrivna för människor.
export async function forberedKonto(nyckel: string, epost: string) {
  const { error } = await supabase.functions.invoke('ta-emot-inbjudan', { body: { nyckel, epost } })
  if (!error) return
  const svar = (error as { context?: Response }).context
  let text = ''
  try { text = svar && typeof svar.json === 'function' ? ((await svar.json()) as { fel?: string }).fel ?? '' : '' } catch { /* inget svar att läsa */ }
  if (text) throw new Fel(text)
  throw new Error(error.message)
}

export async function tackaJa(nyckel: string, namn: string | null) {
  const { error } = await supabase.rpc('tacka_ja', { p_nyckel: nyckel, p_namn: namn })
  kasta(error)
}

/* ---------------------------------------------------------------- att ta ut föreningens uppgifter */

type Rad = Record<string, unknown>

// Hämtar alla rader för föreningen. Flera rader kan ha samma tid eller namn, så nyckeln avgör ordningen till sist.
// Annars kan en rad komma två gånger och en annan inte alls när listan hämtas i flera omgångar.
const NYCKEL: Record<string, string[]> = { attestordning: ['forening_id'], forslag_svar: ['forslag_id', 'person_id'], platsregler: ['forening_id'] }
const allaRader = (tabell: string, kolumner: string, foreningId: string, ordning: string): Promise<Rad[]> =>
  helaListan((fran, till) => (NYCKEL[tabell] ?? ['id'])
    .reduce((q, k) => q.order(k), supabase.from(tabell).select(kolumner).eq('forening_id', foreningId).order(ordning))
    .range(fran, till) as unknown as PromiseLike<{ data: Rad[] | null; error: null }>)

export type Uttag = {
  lan: Rad[]
  handelseuppgifter: Rad[]
  // Budgeten för varje år med utfallet, och arbetena med offerterna som jämfördes och den som valdes.
  budgetar: Rad[]
  arbeten: Rad[]
  offerter: Rad[]
  // Ansökningarna om andrahand, ombyggnad och medlemskap, med beslut, villkor och besked.
  ansokningar: Rad[]
  // Föreningens platser, vem som har dem och har haft dem, kön och reglerna för den.
  platser: Rad[]
  platsinnehav: Rad[]
  platsko: Rad[]
  platsregler: Rad[]
  hamtad: string
  forening: Rad | null
  styrelsen: Rad[]
  attestordning: Rad[]
  leverantorer: Rad[]
  // Kontrollerna av leverantörernas bankgiron, till exempel samtalet när ett nytt bankgiro bekräftades.
  kontroller: Rad[]
  fakturor: Rad[]
  attester: Rad[]
  arenden: Rad[]
  dokument: Rad[]
  avtal: Rad[]
  beslut: Rad[]
  aret: Rad[]
  stammor: Rad[]
  motioner: Rad[]
  // Fakturor som styrelsen har avvisat som misstänkt bedrägeri, och vem som bekräftade misstanken.
  rapporter: Rad[]
  // Styrelsemötena med dagordning, och underhållsplanen.
  moten: Rad[]
  underhall: Rad[]
  // Avstämningarna mot banken med varje utbetalning, frågorna mellan mötena med svaren, och husets besiktningar.
  avstamningar: Rad[]
  bankrader: Rad[]
  forslag: Rad[]
  forslagSvar: Rad[]
  besiktningar: Rad[]
  anmarkningar: Rad[]
  // Inför mötena: svaren på kallelsen och handlingarna till punkterna. De egna anteckningarna är den enskildes och följer inte med.
  motessvar: Rad[]
  moteshandlingar: Rad[]
  // Händelseloggen på ärendena, och det medlemmen och styrelsen har skrivit till varandra.
  arendehandelser: Rad[]
  arendemeddelanden: Rad[]
  // Nyheterna till de boende. Adresserna till dem som vill ha mejl följer inte med: styrelsen ser dem aldrig.
  nyheter: Rad[]
  // Revisorns frågor till styrelsen, med svaren.
  revisorsfragor: Rad[]
  // Behörigheter i banken och annat utanför Styrsam, jäv och vem som har läst rutinen mot bedrägerier.
  behorigheter: Rad[]
  jav: Rad[]
  javsdeklarationer: Rad[]
  rutin: Rad[]
  // Protokollen med justeringen, vilka möten som spelades in, och föreningens beställning av Styrsam.
  protokoll: Rad[]
  inspelningar: Rad[]
  bestallning: Rad[]
  logg: Rad[]
  personer: Record<string, string>
}

// Allt styrelsen kan läsa om föreningen, för revisorn eller för att flytta till ett annat system.
// Rapporterna räknar på samma uppgifter men läser varken loggen eller brevväxlingen med medlemmarna. I en stor förening
// är de det mesta av allt som hämtas, så rapporten säger till att den klarar sig utan.
export async function hamtaAllt(foreningId: string, { tillRapport = false } = {}): Promise<Uttag> {
  const inget = Promise.resolve([] as Rad[])
  const [f, styrelsen, attestordning, leverantorer, fakturor, attester, arenden, dokument, avtal, beslut, aret, logg, kontroller, moten, underhall, stammor, motioner, rapporter, behorigheter, jav, javsdeklarationer, rutin, avstamningar, bankrader, forslag, forslagSvar, besiktningar, anmarkningar, motessvar, moteshandlingar, arendehandelser, revisorsfragor, nyheter, arendemeddelanden, lan, handelseuppgifter, budgetar, arbeten, offerter, ansokningar, platser, platsinnehav, platsko, platsregler, protokoll, inspelningar, bestallning] = await Promise.all([
    supabase.from('foreningar').select('namn, orgnr, typ, betalar_sjalv, boarea, adress, byggar, antal_lagenheter, rakenskapsar_startmanad, jour_telefon, forvaltare, skapad').eq('id', foreningId).maybeSingle(),
    allaRader('roller', 'roll, firmatecknare, mandat_fran, mandat_till, person_id', foreningId, 'mandat_fran'),
    allaRader('attestordning', 'grans, suppleanter_attesterar, beslut, beslutad, historik', foreningId, 'grans'),
    allaRader('leverantorer', 'id, namn, orgnr, bankgiro, bankgiro_historik, foreslaget_bankgiro, foreslaget_av, foreslaget_nar, blockerad, blockerad_av, blockerad_skal, telefon, telefon_av, telefon_nar, kostnadsslag', foreningId, 'namn'),
    allaRader('fakturor', 'id, leverantor_id, fakturanummer, belopp, bankgiro, forfaller, inkom, status, sparr_skal, bankgiro_bekraftat_av, underlag, inlagd_av, ocr, betald, betald_av, betald_markerad, avvisad_av, avvisad_nar, avvisad_orsak, grund, grund_avtal, grund_beslut, bestalld_av, sparr_typ, misstankt, kravda_attester', foreningId, 'inkom'),
    allaRader('attester', 'faktura_id, person_id, attesterad', foreningId, 'attesterad'),
    allaRader('arenden', '*', foreningId, 'skapad'),
    allaRader('dokument', 'id, typ, titel, datum, filvag, uppladdad, uppladdad_av, borttagen, borttagen_av, for_boende', foreningId, 'uppladdad'),
    allaRader('avtal', 'id, motpart, dokument_id, start, slut, uppsagningstid_manader, forlangs_automatiskt, forlangning_manader, kategori, kostnad_per_ar, uppsagd', foreningId, 'motpart'),
    allaRader('beslut', 'id, mote_id, dokument_id, paragraf, beslutstext, ansvarig_person_id, uppfoljning, status, reservationer', foreningId, 'id'),
    allaRader('arshjul', 'id, handelse, datum, upprepning, typ, ansvarig_person_id, senast_klar, klar_av, avslutad', foreningId, 'datum'),
    tillRapport ? inget : allaRader('logg', 'tid, tabell, rad_id, handling, andrade_falt, person_id', foreningId, 'tid'),
    allaRader('leverantorskontroller', 'leverantor_id, typ, resultat, detalj, kalla, kontrollerad, kontrollerad_av', foreningId, 'kontrollerad'),
    allaRader('moten', 'id, typ, datum, plats, dagordning, kallelse, kallelse_skickad, narvaro, spelas_in', foreningId, 'datum'),
    allaRader('underhall', 'id, komponent, atgard, planerat_ar, kostnad, genomfort, genomfort_ar, andrad', foreningId, 'planerat_ar'),
    allaRader('stammor', 'id, mote_id, motion_sista_dag, kallelse_veckor, kallelse_skickad', foreningId, 'id'),
    allaRader('motioner', 'id, stamma_id, rubrik, text, inlamnad_av, inkom, styrelsens_yttrande, beslut', foreningId, 'inkom'),
    allaRader('bedrageri_rapporter', 'faktura_id, bankgiro, rapporterad_av, rapporterad, bekraftad_av, bekraftad', foreningId, 'rapporterad'),
    allaRader('behorigheter', 'person_id, typ, beskrivning, tillagd, tillagd_av, borttagen, borttagen_av', foreningId, 'tillagd'),
    allaRader('jav', 'person_id, leverantor_id, beskrivning, anmald, upphort', foreningId, 'anmald'),
    allaRader('javsdeklarationer', 'person_id, ar, lamnad', foreningId, 'lamnad'),
    allaRader('rutin_lasningar', 'person_id, version, last', foreningId, 'last'),
    allaRader('avstamningar', 'id, fran, till, skapad, skapad_av, antal, nya, summa', foreningId, 'skapad'),
    allaRader('bankrader', 'id, avstamning_id, datum, belopp, text, nr, faktura_id, utfall, parad_pa, annat_bankgiro, varnat, forklaring_typ, forklaring, forklarad_av, forklarad', foreningId, 'datum'),
    allaRader('forslag', 'id, text, bakgrund, skapad, skapad_av, svara_senast, ansvarig_person_id, uppfoljning, status, avgjort, beslut_id, anmalt_i', foreningId, 'skapad'),
    allaRader('forslag_svar', 'forslag_id, person_id, svar, kommentar, svarat', foreningId, 'svarat'),
    allaRader('besiktningar', 'id, typ, namn, utford, utford_av, resultat, nasta, dokument_id, anteckning, skapad, skapad_av', foreningId, 'utford'),
    allaRader('besiktningsanmarkningar', 'id, besiktning_id, text, skapad, atgardad, atgardad_av, atgard', foreningId, 'skapad'),
    allaRader('motessvar', 'mote_id, person_id, svar, kommentar, svarat', foreningId, 'svarat'),
    allaRader('moteshandlingar', 'id, mote_id, punkt, dokument_id, text, skapad, skapad_av', foreningId, 'skapad'),
    allaRader('arendehandelser', 'id, arende_id, datum, typ, text, dokument_id, skapad, skapad_av', foreningId, 'skapad'),
    allaRader('revisorsfragor', 'id, faktura_id, beslut_id, galler, text, stalld, stalld_av, svar, svarad, svarad_av', foreningId, 'stalld'),
    allaRader('nyheter', 'id, rubrik, text, publicerad, andrad, visas_till, av, mejlad, mejlade', foreningId, 'publicerad'),
    tillRapport ? inget : allaRader('arende_meddelanden', 'id, arende_id, fran, person_id, text, skapad', foreningId, 'skapad'),
    allaRader('lan', 'id, namn, kreditgivare, belopp, ranta, bunden_till, amortering, anteckning, skapad', foreningId, 'skapad'),
    allaRader('handelseuppgifter', 'id, slag, typ, rubrik, telefon, text, for_boende, skapad, andrad', foreningId, 'skapad'),
    allaRader('budgetar', 'id, ar, rader, hojning, fran_manad, utfall, utfall_till, antagen, antagen_av, skapad, andrad', foreningId, 'ar'),
    allaRader('offertforfragningar', 'id, rubrik, underlag, sista_svarsdag, pris_per, underhall_id, vald_offert, vald_nar, vald_av, motivering, skapad', foreningId, 'skapad'),
    allaRader('offerter', 'id, forfragan_id, anbudsgivare, orgnr, pris, moms, prisform, villkor, ingar_inte, giltig_till, kan_borja, garanti, fskatt, forsakring, referenser, dokument_id, inkom', foreningId, 'inkom'),
    allaRader('ansokningar', 'id, slag, arende_id, lagenhet, sokande, kontakt, motpart, skal, delar, fran, till, beskrivning, underlag_dokument_id, svar_senast, kollat, status, villkor, avgift, skal_nej, beslut_datum, beslutsform, beslut_av, besked, besked_lamnat, besked_via, besked_av, avslutad, avslutad_av, intyg_dokument_id, skapad, skapad_av', foreningId, 'skapad'),
    allaRader('platser', 'id, slag, beteckning, laddning, avgift, avgift_per, anteckning, skapad, skapad_av', foreningId, 'slag'),
    allaRader('platsinnehav', 'id, plats_id, lagenhet, namn, kontakt, fran, till, momsklausul, skapad, skapad_av', foreningId, 'skapad'),
    allaRader('platsko', 'id, slag, lagenhet, namn, kontakt, avisera_epost, laddning, onskemal, kodatum, ordning, kalla, status, plats_id, erbjuden, erbjuden_av, svara_senast, skal, svarade, svar_via, antal_nej, nej_platser, fran, avslutad, skapad, skapad_av', foreningId, 'kodatum'),
    allaRader('platsregler', 'regler, vid_nej, svarsdagar, oppen, andrad', foreningId, 'andrad'),
    // Protokollen som de skrevs i Styrsam, med vem som har justerat dem. Mötenas utskrifter ligger bland dokumenten.
    tillRapport ? inget : allaRader('protokoll', 'id, mote_id, status, innehall, text, signaturer, justerat_tid, underskrivet, skapad, andrad, skapad_av', foreningId, 'skapad'),
    tillRapport ? inget : allaRader('motesinspelningar', 'id, mote_id, satt, startad, startad_av, samtycke, avslutad, utskrift_dokument, forslag_dokument, anvant', foreningId, 'startad'),
    tillRapport ? inget : allaRader('abonnemang', 'prov_till, hushall, fakturaadress, leverans, mottagare, referens, pris_per_ar, villkor_version, bestalld, bestalld_av, bestallt_enligt, faktura_nummer, faktura_belopp, faktura_skickad, faktura_forfaller, faktura_betald, betald_till, uppsagd, uppsagd_av, uppsagd_enligt, slutar', foreningId, 'prov_till'),
  ])
  kasta(f.error)
  const ids = [...styrelsen, ...attester, ...logg, ...protokoll.map((x) => ({ person_id: x.skapad_av })), ...inspelningar.map((x) => ({ person_id: x.startad_av })), ...bestallning.flatMap((x) => [{ person_id: x.bestalld_av }, { person_id: x.uppsagd_av }]), ...fakturor.flatMap((x) => [{ person_id: x.bankgiro_bekraftat_av }, { person_id: x.inlagd_av }, { person_id: x.betald_av }, { person_id: x.avvisad_av }, { person_id: x.bestalld_av }]),
    ...rapporter.flatMap((x) => [{ person_id: x.rapporterad_av }, { person_id: x.bekraftad_av }]),
    ...behorigheter.flatMap((x) => [{ person_id: x.person_id }, { person_id: x.tillagd_av }, { person_id: x.borttagen_av }]),
    ...jav, ...javsdeklarationer, ...rutin, ...leverantorer.map((x) => ({ person_id: x.telefon_av })),
    ...avstamningar.map((x) => ({ person_id: x.skapad_av })), ...bankrader.map((x) => ({ person_id: x.forklarad_av })), ...forslagSvar,
    ...forslag.flatMap((x) => [{ person_id: x.skapad_av }, { person_id: x.ansvarig_person_id }]), ...besiktningar.map((x) => ({ person_id: x.skapad_av })), ...anmarkningar.map((x) => ({ person_id: x.atgardad_av })),
    ...motessvar, ...moteshandlingar.map((x) => ({ person_id: x.skapad_av })), ...arendehandelser.map((x) => ({ person_id: x.skapad_av })),
    ...revisorsfragor.flatMap((x) => [{ person_id: x.stalld_av }, { person_id: x.svarad_av }]),
    ...nyheter.map((x) => ({ person_id: x.av })), ...arendemeddelanden, ...budgetar.map((x) => ({ person_id: x.antagen_av })), ...arbeten.map((x) => ({ person_id: x.vald_av })),
    ...ansokningar.flatMap((x) => [{ person_id: x.beslut_av }, { person_id: x.besked_av }, { person_id: x.avslutad_av }, { person_id: x.skapad_av }]),
    ...platser.map((x) => ({ person_id: x.skapad_av })), ...platsinnehav.map((x) => ({ person_id: x.skapad_av })), ...platsko.flatMap((x) => [{ person_id: x.erbjuden_av }, { person_id: x.skapad_av }]),
    ...leverantorer.map((x) => ({ person_id: x.foreslaget_av })), ...aret.flatMap((x) => [{ person_id: x.ansvarig_person_id }, { person_id: x.klar_av }]),
    ...arenden.map((x) => ({ person_id: x.besvarad_av })), ...dokument.flatMap((x) => [{ person_id: x.uppladdad_av }, { person_id: x.borttagen_av }]), ...beslut.map((x) => ({ person_id: x.ansvarig_person_id }))]
    .map((r) => r.person_id).filter((x): x is string => typeof x === 'string')
  const personer = await hamtaNamn([...new Set(ids)])
  // Stämman följer med mötets dag och plats, så att den går att läsa utan att slå upp mötet.
  const motet = Object.fromEntries(moten.map((m) => [m.id, m]))
  const stammorUt = stammor.map((x) => ({ ...x, datum: motet[String(x.mote_id)]?.datum ?? null, plats: motet[String(x.mote_id)]?.plats ?? null, dagordning: motet[String(x.mote_id)]?.dagordning ?? [] }))
  return { hamtad: new Date().toISOString(), forening: f.data, lan, handelseuppgifter, budgetar, arbeten, offerter, ansokningar, platser, platsinnehav, platsko, platsregler, styrelsen, attestordning, leverantorer, kontroller, fakturor, attester, arenden, dokument, avtal, beslut, aret, stammor: stammorUt, motioner, moten: moten.filter((m) => m.typ === 'styrelsemote'), underhall, avstamningar, bankrader, forslag, forslagSvar, besiktningar, anmarkningar, motessvar, moteshandlingar, arendehandelser, arendemeddelanden, revisorsfragor, nyheter, rapporter, behorigheter, jav, javsdeklarationer, rutin, protokoll, inspelningar, bestallning, logg, personer }
}

const STATUS: Record<string, string> = { att_attestera: 'Väntar på attest', sparrad: 'Spärrad', attesterad: 'Attesterad', avvisad: 'Avvisad' }
const SPARR: Record<string, string> = {
  ny_leverantor: 'Spärrad, ny leverantör', nytt_bankgiro: 'Spärrad, nytt bankgiro', varnat_bankgiro: 'Spärrad, varnat bankgiro',
  blockerad: 'Spärrad, leverantören är spärrad', okand_grund: 'Spärrad, ingen vet vad den gäller',
}
// Vad fakturan gäller, som det står i attestlistan.
const grundCell = (f: Rad, u: Uttag) => {
  if (f.grund === 'avtal') return `Avtal med ${String(u.avtal.find((a) => a.id === f.grund_avtal)?.motpart ?? 'okänd motpart')}`
  if (f.grund === 'beslut') return `Beslut: ${String(u.beslut.find((b) => b.id === f.grund_beslut)?.beslutstext ?? 'okänt beslut')}`
  if (f.grund === 'bestallning') return `Beställd av ${typeof f.bestalld_av === 'string' ? u.personer[f.bestalld_av] ?? 'en ledamot' : 'en ledamot'}`
  return f.grund === 'okand' ? 'Ingen visste' : ''
}

// Attestlistan som en fil med semikolon, som öppnas direkt i ett svenskt kalkylprogram.
export function attestlista(u: Uttag): string {
  const lev = Object.fromEntries(u.leverantorer.map((l) => [l.id, String(l.namn ?? '')]))
  const namn = (id: unknown) => (typeof id === 'string' ? u.personer[id] ?? 'Borttagen person' : '')
  const cell = (v: unknown) => `"${String(v ?? '').replaceAll('"', '""')}"`
  // Klockslagen i svensk tid, som de står i appen.
  const stund = (v: unknown) => (v ? new Date(String(v)).toLocaleString('sv-SE', { timeZone: 'Europe/Stockholm' }).slice(0, 16) : '')
  const rader = [['Leverantör', 'Fakturanummer', 'Belopp', 'Bankgiro', 'Förfaller', 'Inkom', 'Status', 'Attesterad av', 'Attesterad', 'Bankgiro bekräftat av', 'Spärrad för', 'OCR eller meddelande', 'Markerad som betald', 'Markerad av', 'Gäller', 'Misstänkt bedrägeri']]
  for (const f of u.fakturor) {
    const att = u.attester.filter((a) => a.faktura_id === f.id)
    rader.push([
      lev[String(f.leverantor_id)] ?? '', String(f.fakturanummer), String(f.belopp).replace('.', ','), String(f.bankgiro), String(f.forfaller),
      stund(f.inkom), (f.status === 'sparrad' && SPARR[String(f.sparr_typ)]) || (STATUS[String(f.status)] ?? String(f.status)),
      att.map((a) => namn(a.person_id)).join(' och '), att.map((a) => stund(a.attesterad)).join(' och '),
      namn(f.bankgiro_bekraftat_av), String(f.sparr_skal ?? ''), String(f.ocr ?? ''), String(f.betald ?? ''), namn(f.betald_av),
      grundCell(f, u), f.misstankt === true ? 'Ja' : '',
    ])
  }
  return '﻿' + rader.map((r) => r.map(cell).join(';')).join('\r\n') + '\r\n'
}

/* ---------------------------------------------------------------- abonnemang och beställning */

export type Lage = 'prov' | 'slut' | 'bestalld' | 'aktiv' | 'fakturerad' | 'obetald' | 'last'
export type Abonnemang = {
  foreningId: string
  lage: Lage
  provTill: string
  hushall: number | null
  fakturaadress: string | null
  leverans: 'peppol' | 'pdf' | null
  mottagare: string | null
  prisPerAr: number | null
  bestalld: string | null
  bestalldAv: string | null
  fakturaBelopp: number | null
  fakturaForfaller: string | null
  betaldTill: string | null
  typ: string
  // Sista dagen som attest och svar till medlemmar fungerar i läsläge. Null utanför läsläge.
  respitTill: string | null
  bestalltEnligt: string | null
  referens: string | null
  // Uppsagt av föreningen. slutar är sista dagen med Styrsam, och tom så länge det första året inte är betalt.
  uppsagd: string | null
  uppsagdAv: string | null
  slutar: string | null
  // Dagen då allt om föreningen tidigast raderas: tolv månader efter att Styrsam har slutat, eller en månad efter en begäran.
  raderas: string | null
  raderingBegard: string | null
  raderingBegardAv: string | null
}

// I läsläge fungerar attest och svar till medlemmar 30 dagar till, så att inget fastnar.
export const iRespit = (ab: Abonnemang | null) => !!ab && arLasLage(ab.lage) && !!ab.respitTill && ab.respitTill >= lokalIdag()

// Läget räknas av databasen ur datumen. Läsläge är 'slut' och 'last'.
export const arLasLage = (l: Lage) => l === 'slut' || l === 'last'

export async function hamtaAbonnemang(foreningId: string): Promise<Abonnemang> {
  const [a, l, f, rt, ra] = await Promise.all([
    supabase.from('abonnemang')
      .select('prov_till, hushall, fakturaadress, leverans, mottagare, pris_per_ar, bestalld, bestalld_av_namn, bestallt_enligt, referens, faktura_belopp, faktura_forfaller, betald_till, uppsagd, uppsagd_av_namn, slutar, radering_begard, radering_begard_av_namn')
      .eq('forening_id', foreningId).maybeSingle(),
    supabase.rpc('abonnemang_lage', { f: foreningId }),
    supabase.from('foreningar').select('typ').eq('id', foreningId).maybeSingle(),
    supabase.rpc('respit_till', { f: foreningId }),
    supabase.rpc('raderas_den', { f: foreningId }),
  ])
  // Respiten är en extra uppgift: går den inte att hämta visas ingen respit, och databasen avgör ändå vad som går.
  kasta(a.error); kasta(l.error); kasta(f.error)
  const r = a.data
  return {
    foreningId,
    lage: (l.data as Lage | null) ?? 'prov',
    provTill: r?.prov_till ?? dagarFran(60),
    hushall: r?.hushall ?? null,
    fakturaadress: r?.fakturaadress ?? null,
    leverans: (r?.leverans as 'peppol' | 'pdf' | null) ?? null,
    mottagare: r?.mottagare ?? null,
    prisPerAr: r?.pris_per_ar != null ? Number(r.pris_per_ar) : null,
    bestalld: r?.bestalld ?? null,
    bestalldAv: r?.bestalld_av_namn ?? null,
    fakturaBelopp: r?.faktura_belopp != null ? Number(r.faktura_belopp) : null,
    fakturaForfaller: r?.faktura_forfaller ?? null,
    betaldTill: r?.betald_till ?? null,
    typ: f.data?.typ ?? 'brf',
    respitTill: rt.error ? null : (rt.data as string | null) ?? null,
    bestalltEnligt: r?.bestallt_enligt ?? null,
    referens: r?.referens ?? null, uppsagd: r?.uppsagd ?? null, uppsagdAv: r?.uppsagd_av_namn ?? null, slutar: r?.slutar ?? null,
    raderas: !ra.error && typeof ra.data === 'string' ? ra.data : null, raderingBegard: r?.radering_begard ?? null, raderingBegardAv: r?.radering_begard_av_namn ?? null,
  }
}

export type Fakturauppgifter = { fakturaadress: string; leverans: 'peppol' | 'pdf'; mottagare: string; referens: string }
export async function andraFakturauppgifter(foreningId: string, d: Fakturauppgifter): Promise<void> {
  const { error } = await supabase.rpc('andra_fakturauppgifter', {
    p_forening: foreningId, p_fakturaadress: d.fakturaadress.trim(), p_leverans: d.leverans, p_mottagare: d.mottagare.trim(), p_referens: d.referens.trim() || null,
  })
  kasta(error)
}
// Svaret är sista dagen med Styrsam, eller tomt om det första året inte är betalt än.
export async function sagUppAbonnemang(foreningId: string, beslut: string): Promise<string | null> {
  const { data, error } = await supabase.rpc('sag_upp_abonnemang', { p_forening: foreningId, p_beslut: beslut.trim() || null })
  kasta(error)
  return (data as string | null) ?? null
}
// Svaret är dagen då allt tidigast raderas. Alla i styrelsen får besked, och vem som helst av de ordinarie kan ta tillbaka det.
export async function begarRadering(foreningId: string, beslut: string): Promise<string> {
  const { data, error } = await supabase.rpc('begar_radering', { p_forening: foreningId, p_beslut: beslut.trim() || null })
  kasta(error)
  return data as string
}
export async function angraRadering(foreningId: string): Promise<void> {
  const { error } = await supabase.rpc('angra_radering', { p_forening: foreningId })
  kasta(error)
}
export async function angraUppsagning(foreningId: string, beslut: string): Promise<void> {
  const { error } = await supabase.rpc('angra_uppsagning', { p_forening: foreningId, p_beslut: beslut.trim() || null })
  kasta(error)
}

export async function bestall(foreningId: string, d: { hushall: number; fakturaadress: string; leverans: 'peppol' | 'pdf'; mottagare: string; referens: string; villkorVersion: string; beslut: string }): Promise<number> {
  const { data, error } = await supabase.rpc('bestall', {
    p_forening: foreningId, p_hushall: d.hushall, p_fakturaadress: d.fakturaadress.trim(), p_leverans: d.leverans,
    p_mottagare: d.mottagare.trim(), p_referens: d.referens.trim() || null, p_villkor_version: d.villkorVersion,
    p_beslut: d.beslut.trim() || null,
  })
  kasta(error)
  return Number(data)
}

// Bara vilken dag någon i styrelsen använde Styrsam, för att se om piloten fungerar. Ett fel här stoppar ingenting.
export async function registreraBesok(foreningId: string) {
  try { await supabase.rpc('registrera_besok', { p_forening: foreningId }) } catch { /* besöket räknas nästa gång */ }
}

// Vid styrelsebytet. Uppdraget slutar i går, så att behörigheten upphör direkt.
export async function avslutaUppdrag(rollId: string) {
  const { error } = await supabase.rpc('avsluta_uppdrag', { p_roll: rollId })
  kasta(error)
}

/* ---------------------------------------------------------------- påminnelser med e-post */

// Var och en väljer själv om Styrsam får mejla när något väntar. Mejlen innehåller bara antal och en länk.
export async function hamtaPaminnelser(): Promise<boolean> {
  const { data, error } = await supabase.rpc('mina_paminnelser')
  kasta(error)
  return data === true
}

export async function sattPaminnelser(pa: boolean): Promise<boolean> {
  const { data, error } = await supabase.rpc('satt_paminnelser', { p_pa: pa })
  kasta(error)
  return data === true
}

/* ---------------------------------------------------------------- protokoll */
// Protokollet skrivs i Styrsam. När det är klart blir besluten uppföljningar och protokollet skrivs ut för underskrift.
export type ProtokollBeslut = { text: string; ansvarig?: string | null; uppfoljning?: string | null; reservationer?: { person: string; skal?: string | null }[] }
export type ProtokollPunkt = { rubrik: string; text: string; beslut: ProtokollBeslut[] }
// anmalda är de beslut mellan möten som protokollet anmäler.
export type ProtokollInnehall = { narvarande: string[]; ordforande?: string; sekreterare?: string; justerare?: string; punkter: ProtokollPunkt[]; anmalda?: string[] }
export type Protokoll = {
  id: string; datum: string; plats: string; status: 'utkast' | 'for_justering' | 'justerat'
  innehall: ProtokollInnehall; underskrivet: string | null; andrad: string; skapadAv: string | null; moteId: string | null
  // Punkterna kommer från förslaget som AI skrev från inspelningen, och protokollet är inte klart än.
  aiUtkast?: boolean
}

export async function hamtaProtokoll(foreningId: string): Promise<Protokoll[]> {
  const { data, error } = await supabase.from('protokoll')
    .select('id, status, innehall, underskrivet, andrad, skapad_av, mote_id, ai_utkast, moten(datum, plats)')
    .eq('forening_id', foreningId)
  kasta(error)
  type Rad = { id: string; status: Protokoll['status']; innehall: Partial<ProtokollInnehall> | null; underskrivet: string | null; andrad: string; skapad_av: string | null; mote_id: string | null; ai_utkast?: boolean | null
    moten: { datum: string; plats: string | null } | { datum: string; plats: string | null }[] | null }
  return ((data ?? []) as unknown as Rad[]).map((r) => {
    const m = Array.isArray(r.moten) ? r.moten[0] : r.moten
    const i = r.innehall ?? {}
    return {
      id: r.id, status: r.status, underskrivet: r.underskrivet, andrad: r.andrad, skapadAv: r.skapad_av, moteId: r.mote_id ?? null, aiUtkast: !!r.ai_utkast,
      datum: m?.datum ? new Date(m.datum).toLocaleDateString('sv-SE', { timeZone: 'Europe/Stockholm' }) : '',
      plats: m?.plats ?? '',
      innehall: {
        narvarande: Array.isArray(i.narvarande) ? i.narvarande : [], ordforande: i.ordforande, sekreterare: i.sekreterare, justerare: i.justerare,
        punkter: (Array.isArray(i.punkter) ? i.punkter : []).map((p) => ({ rubrik: p.rubrik ?? '', text: p.text ?? '', beslut: Array.isArray(p.beslut) ? p.beslut : [] })),
        ...(Array.isArray(i.anmalda) && i.anmalda.length > 0 ? { anmalda: i.anmalda.map(String) } : {}),
      },
    }
  }).sort((a, b) => (b.datum.localeCompare(a.datum) || b.andrad.localeCompare(a.andrad)))
}

// Har någon annan sparat utkastet sedan det lästes in (sedan) sparas ingenting, och svaret säger att det krockar.
export async function sparaProtokoll(foreningId: string, id: string | null, datum: string, plats: string, innehall: ProtokollInnehall, sedan: string | null): Promise<{ id: string; andrad: string } | { krock: true }> {
  const { data, error } = await supabase.rpc('spara_protokollutkast', { p_forening: foreningId, p_protokoll: id, p_datum: datum || null, p_plats: plats, p_innehall: innehall, p_sedan: sedan })
  if (error?.code === 'PT409') return { krock: true }
  kasta(error)
  return data as { id: string; andrad: string }
}
export async function protokollKlart(id: string): Promise<number> {
  const { data, error } = await supabase.rpc('protokoll_klart', { p_protokoll: id })
  kasta(error)
  return Number(data ?? 0)
}
// Fanns mötet bara för protokollets skull försvinner det med sin inspelning, och ljudet tas bort ur lagringen.
export async function taBortProtokollutkast(id: string) {
  const { data, error } = await supabase.rpc('ta_bort_protokollutkast', { p_protokoll: id })
  kasta(error)
  await taBortLjud(data)
}
export async function kopplaUnderskrivet(id: string, dokumentId: string) {
  kasta((await supabase.rpc('koppla_underskrivet', { p_protokoll: id, p_dokument: dokumentId })).error)
}

/* ---------------------------------------------------------------- styrelsemöten */
// Styrelsen bestämmer nästa möte med dagordning. Kallelsen skickas från ledamotens egen e-post,
// och efter mötet blir dagordningen punkterna i protokollet.
export type Mote = {
  id: string; datum: string; tid: string; plats: string; dagordning: string[]
  kallelseSkickad: string | null; andratEfterKallelse: boolean; planerat: boolean
  protokollId: string | null; protokollStatus: Protokoll['status'] | null
  // Styrelsen har bestämt att mötet ska spelas in. Det står i kallelsen.
  spelasIn: boolean
}
export type NyttMote = { datum: string; tid: string; plats: string; dagordning: string[]; spelasIn?: boolean }

export async function hamtaMoten(foreningId: string): Promise<Mote[]> {
  const [m, p] = await Promise.all([
    supabase.from('moten').select('id, datum, plats, dagordning, kallelse_skickad, andrad, planerat_av, spelas_in').eq('forening_id', foreningId).eq('typ', 'styrelsemote'),
    supabase.from('protokoll').select('id, status, mote_id').eq('forening_id', foreningId),
  ])
  kasta(m.error); kasta(p.error)
  type Rad = { id: string; datum: string; plats: string | null; dagordning: unknown; kallelse_skickad: string | null; andrad: string | null; planerat_av: string | null; spelas_in: boolean | null }
  const protokoll = (p.data ?? []) as { id: string; status: Protokoll['status']; mote_id: string }[]
  return ((m.data ?? []) as Rad[]).map((r) => {
    const pr = protokoll.find((x) => x.mote_id === r.id)
    const d = new Date(r.datum)
    return {
      id: r.id, plats: r.plats ?? '', planerat: !!r.planerat_av,
      datum: d.toLocaleDateString('sv-SE', { timeZone: 'Europe/Stockholm' }),
      tid: d.toLocaleTimeString('sv-SE', { timeZone: 'Europe/Stockholm', hour: '2-digit', minute: '2-digit' }),
      dagordning: Array.isArray(r.dagordning) ? (r.dagordning as unknown[]).map(String) : [],
      kallelseSkickad: r.kallelse_skickad,
      andratEfterKallelse: !!r.kallelse_skickad && !!r.andrad && r.andrad > r.kallelse_skickad,
      protokollId: pr?.id ?? null, protokollStatus: pr?.status ?? null, spelasIn: !!r.spelas_in,
    }
  }).sort((a, b) => a.datum.localeCompare(b.datum) || a.tid.localeCompare(b.tid))
}
export async function planeraMote(foreningId: string, id: string | null, d: NyttMote): Promise<string> {
  const { data, error } = await supabase.rpc('planera_mote', { p_forening: foreningId, p_mote: id, p_datum: d.datum, p_tid: d.tid, p_plats: d.plats, p_dagordning: d.dagordning, ...(d.spelasIn === undefined ? {} : { p_spelas_in: d.spelasIn }) })
  kasta(error)
  return data as string
}
export async function markeraKallelse(id: string) {
  kasta((await supabase.rpc('markera_kallelse', { p_mote: id })).error)
}
export async function taBortMote(id: string) {
  const { data, error } = await supabase.rpc('ta_bort_mote', { p_mote: id })
  kasta(error)
  await taBortLjud(data)
}
// Protokollet för mötet börjar med dagordningens punkter. Finns det redan ett utkast lämnas det tillbaka.
export async function protokollForMote(id: string): Promise<string> {
  const { data, error } = await supabase.rpc('protokoll_for_mote', { p_mote: id })
  kasta(error)
  return data as string
}
// Styrelsens e-postadresser, till kallelsen. Bara den som själv sitter i styrelsen får dem.
export async function hamtaStyrelsensEpost(foreningId: string): Promise<{ namn: string; epost: string }[]> {
  const { data, error } = await supabase.rpc('styrelsens_epost', { p_forening: foreningId })
  kasta(error)
  return (data ?? []) as { namn: string; epost: string }[]
}

// Hur styrelsen och revisorn når varandra. Var och en lägger in sitt eget nummer. Boende och andra föreningar ser dem aldrig.
export type Kontakt = { personId: string; epost: string | null; telefon: string | null }
export async function hamtaKontakter(foreningId: string): Promise<Kontakt[]> {
  const { data, error } = await supabase.rpc('styrelsens_kontakt', { p_forening: foreningId })
  kasta(error)
  return ((data ?? []) as { person_id: string; epost: string | null; telefon: string | null }[]).map((k) => ({ personId: k.person_id, epost: k.epost, telefon: k.telefon }))
}
export async function sattMinTelefon(telefon: string): Promise<string | null> {
  const { data, error } = await supabase.rpc('satt_min_telefon', { p_telefon: telefon })
  kasta(error)
  return (data as string | null) ?? null
}

export async function sattMittNamn(namn: string): Promise<string> {
  const { data, error } = await supabase.rpc('satt_mitt_namn', { p_namn: namn })
  kasta(error)
  return data as string
}
export async function sattFirmatecknare(foreningId: string, personer: string[]): Promise<void> {
  const { error } = await supabase.rpc('satt_firmatecknare', { p_forening: foreningId, p_personer: personer })
  kasta(error)
}

// Byta adressen man loggar in med. En kod går till den nya adressen och en till den gamla, så att ingen kan ta över ett konto från en olåst telefon.
const epostfel = (e: { name?: string; status?: number; code?: string }) => new Fel(
  (e.status ?? 0) >= 500 ? 'Styrsam kunde inte skicka eller läsa koderna just nu. Vänta en stund och försök igen.'
    : e.name === 'AuthRetryableFetchError' || e.status === 0 ? 'Det går inte att nå Styrsam just nu. Kontrollera uppkopplingen och försök igen.'
    : e.status === 429 ? 'Det har gått för kort tid sedan förra försöket. Vänta en minut och försök igen.'
    : e.code === 'email_exists' ? 'Det går inte att byta till den adressen. Har du redan ett konto med den loggar du in där i stället.'
    : e.code === 'email_address_invalid' || e.code === 'validation_failed' ? 'Adressen går inte att använda. Kontrollera hur den är skriven.'
    : e.code === 'session_not_found' || e.status === 401 ? 'Inloggningen har gått ut. Logga ut och logga in igen.'
    : 'Koden stämmer inte, eller så är den för gammal. Kontrollera att du läser rätt mejl, eller börja om.')
export async function begarNyEpost(epost: string): Promise<void> {
  const { error } = await supabase.auth.updateUser({ email: epost }, { emailRedirectTo: location.origin + location.pathname })
  if (error) throw epostfel(error)
}
// Sant när adressen är bytt. Falskt när den första av de två koderna är godkänd och den andra återstår.
export async function bekraftaNyEpost(epost: string, kod: string): Promise<boolean> {
  const { data, error } = await supabase.auth.verifyOtp({ email: epost, token: kod, type: 'email_change' })
  if (error) throw epostfel(error)
  return !!data.session
}

/* ---------------------------------------------------------------- inför mötet */
// Svar på kallelsen, handlingar till punkterna och egna anteckningar. Anteckningarna lämnar databasen bara till den som skrev dem.
export type Motessvar = { moteId: string; personId: string; svar: 'kommer' | 'kommer_inte'; kommentar: string | null }
export type Handling = { id: string; moteId: string; punkt: string; dokumentId: string | null; titel: string | null; filvag: string | null; text: string | null; av: string | null }
export type Anteckning = { moteId: string; punkt: string; text: string }
export type InforMotet = { svar: Motessvar[]; handlingar: Handling[]; anteckningar: Anteckning[] }

export async function hamtaInforMotet(foreningId: string): Promise<InforMotet> {
  const [s, h, a] = await Promise.all([
    helaListan((fran, till) => supabase.from('motessvar').select('mote_id, person_id, svar, kommentar').eq('forening_id', foreningId).order('id').range(fran, till)),
    helaListan((fran, till) => supabase.from('moteshandlingar').select('id, mote_id, punkt, dokument_id, text, skapad_av, dokument(titel, filvag, borttagen)').eq('forening_id', foreningId).order('skapad').order('id').range(fran, till)),
    helaListan((fran, till) => supabase.from('motesanteckningar').select('mote_id, punkt, text').eq('forening_id', foreningId).order('mote_id').order('punkt').range(fran, till)),
  ])
  type Dokrad = { titel: string; filvag: string; borttagen: string | null }
  type Hrad = { id: string; mote_id: string; punkt: string; dokument_id: string | null; text: string | null; skapad_av: string | null; dokument: Dokrad | Dokrad[] | null }
  return {
    svar: (s as { mote_id: string; person_id: string; svar: Motessvar['svar']; kommentar: string | null }[])
      .map((r) => ({ moteId: r.mote_id, personId: r.person_id, svar: r.svar, kommentar: r.kommentar })),
    handlingar: (h as unknown as Hrad[]).map((r) => {
      const d = Array.isArray(r.dokument) ? r.dokument[0] : r.dokument
      const finns = d && !d.borttagen
      return { id: r.id, moteId: r.mote_id, punkt: r.punkt, dokumentId: r.dokument_id, titel: d?.titel ?? null, filvag: finns ? d.filvag : null, text: r.text, av: r.skapad_av }
    }),
    anteckningar: (a as { mote_id: string; punkt: string; text: string }[]).map((r) => ({ moteId: r.mote_id, punkt: r.punkt, text: r.text })),
  }
}
export async function svaraMote(id: string, svar: Motessvar['svar'], kommentar: string) {
  kasta((await supabase.rpc('svara_mote', { p_mote: id, p_svar: svar, p_kommentar: kommentar.trim() || null })).error)
}
export async function laggTillHandling(moteId: string, punkt: string, dokumentId: string | null, text: string) {
  kasta((await supabase.rpc('lagg_till_handling', { p_mote: moteId, p_punkt: punkt, p_dokument: dokumentId, p_text: text.trim() || null })).error)
}
export async function taBortHandling(id: string) {
  kasta((await supabase.rpc('ta_bort_handling', { p_handling: id })).error)
}
// Tom text tar bort anteckningen.
export async function sparaAnteckning(moteId: string, punkt: string, text: string) {
  kasta((await supabase.rpc('spara_anteckning', { p_mote: moteId, p_punkt: punkt, p_text: text })).error)
}

/* ---------------------------------------------------------------- händelseloggen på ärenden */
// Vad som hände, när och vem som skrev det. En rad går inte att ändra: en rättelse skrivs som en ny rad.
export const HANDELSETYPER: Record<string, string> = {
  samtal: 'Samtal', brev: 'Brev', mejl: 'Mejl', besok: 'Besök', iakttagelse: 'Iakttagelse', beslut: 'Beslut', annat: 'Annat',
}
export type Handelse = { id: string; arendeId: string; datum: string; typ: string; text: string; dokumentId: string | null; titel: string | null; filvag: string | null; skapad: string; av: string | null }

export async function hamtaHandelser(foreningId: string): Promise<Handelse[]> {
  const data = await helaListan((fran, till) => supabase.from('arendehandelser')
    .select('id, arende_id, datum, typ, text, dokument_id, skapad, skapad_av, dokument(titel, filvag, borttagen)')
    .eq('forening_id', foreningId).order('datum').order('skapad').order('id').range(fran, till))
  type Dokrad = { titel: string; filvag: string; borttagen: string | null }
  type Rad = { id: string; arende_id: string; datum: string; typ: string; text: string; dokument_id: string | null; skapad: string; skapad_av: string | null; dokument: Dokrad | Dokrad[] | null }
  return (data as unknown as Rad[]).map((r) => {
    const d = Array.isArray(r.dokument) ? r.dokument[0] : r.dokument
    return { id: r.id, arendeId: r.arende_id, datum: r.datum, typ: r.typ, text: r.text, dokumentId: r.dokument_id, titel: d?.titel ?? null, filvag: d && !d.borttagen ? d.filvag : null, skapad: r.skapad, av: r.skapad_av }
  })
}
export async function loggaHandelse(arendeId: string, d: { datum: string; typ: string; text: string; dokumentId: string | null }) {
  kasta((await supabase.rpc('logga_handelse', { p_arende: arendeId, p_datum: d.datum, p_typ: d.typ, p_text: d.text.trim(), p_dokument: d.dokumentId })).error)
}
// Styrelsen lägger upp ett ärende själv, till exempel efter ett samtal i trappan.
export async function nyttArende(foreningId: string, d: { rubrik: string; kategori: string; text: string; fran: string; kontakt: string }) {
  const { error } = await supabase.from('arenden').insert({
    forening_id: foreningId, rubrik: d.rubrik.trim(), kategori: d.kategori, kanal: 'telefon', meddelande: d.text.trim() || null,
    avsandare_namn: d.fran.trim() || null, avsandare_kontakt: d.kontakt.trim() || null,
  })
  kasta(error)
}

/* ---------------------------------------------------------------- revisorns frågor */
// Revisorn frågar styrelsen om en faktura, ett beslut eller något allmänt. En ordinarie ledamot svarar, och svaret står kvar.
export type Revisorsfraga = {
  id: string; fakturaId: string | null; beslutId: string | null; galler: string | null; text: string
  stalld: string; stalldAv: string | null; svar: string | null; svarad: string | null; svaradAv: string | null
}
export async function hamtaRevisorsfragor(foreningId: string): Promise<Revisorsfraga[]> {
  const { data, error } = await supabase.from('revisorsfragor')
    .select('id, faktura_id, beslut_id, galler, text, stalld, stalld_av, svar, svarad, svarad_av').eq('forening_id', foreningId).order('stalld')
  kasta(error)
  return (data ?? []).map((r) => ({
    id: r.id, fakturaId: r.faktura_id ?? null, beslutId: r.beslut_id ?? null, galler: r.galler?.replace(/,00(?=\skr$)/, '') ?? null, text: r.text,
    stalld: r.stalld, stalldAv: r.stalld_av ?? null, svar: r.svar ?? null, svarad: r.svarad ?? null, svaradAv: r.svarad_av ?? null,
  }))
}
export async function stallRevisorsfraga(foreningId: string, d: { fakturaId: string | null; beslutId: string | null; text: string }) {
  kasta((await supabase.rpc('stall_revisorsfraga', { p_forening: foreningId, p_faktura: d.fakturaId, p_beslut: d.beslutId, p_text: d.text.trim() })).error)
}
export async function svaraRevisorsfraga(id: string, svar: string) {
  kasta((await supabase.rpc('svara_revisorsfraga', { p_fraga: id, p_svar: svar.trim() })).error)
}
export async function taTillbakaRevisorsfraga(id: string) {
  kasta((await supabase.rpc('ta_tillbaka_revisorsfraga', { p_fraga: id })).error)
}

/* ---------------------------------------------------------------- synpunkter till oss */
// Det användaren skriver om Styrsam går till oss som bygger tjänsten. Ingen i föreningen läser det i appen.
export async function lamnaSynpunkt(foreningId: string, d: { sida: string; text: string; villHaSvar: boolean }) {
  kasta((await supabase.rpc('lamna_synpunkt', { p_forening: foreningId, p_sida: d.sida || null, p_text: d.text.trim(), p_vill_ha_svar: d.villHaSvar })).error)
}

/* ---------------------------------------------------------------- underhållsplanen */
// Större arbeten i huset, år för år, med ungefärlig kostnad. Styrelsen skriver raderna själv.
export type Underhall = { id: string; del: string; atgard: string; ar: number | null; kostnad: number | null; klar: boolean; klarAr: number | null }
export type NyttUnderhall = { del: string; atgard: string; ar: number | null; kostnad: number | null }

export async function hamtaUnderhall(foreningId: string): Promise<Underhall[]> {
  const { data, error } = await supabase.from('underhall').select('id, komponent, atgard, planerat_ar, kostnad, genomfort, genomfort_ar').eq('forening_id', foreningId)
  kasta(error)
  type Rad = { id: string; komponent: string; atgard: string; planerat_ar: number | null; kostnad: number | string | null; genomfort: boolean; genomfort_ar: number | null }
  return ((data ?? []) as Rad[]).map((r) => ({
    id: r.id, del: r.komponent, atgard: r.atgard, ar: r.planerat_ar, kostnad: r.kostnad == null ? null : Number(r.kostnad), klar: !!r.genomfort, klarAr: r.genomfort_ar,
  })).sort((a, b) => (a.ar ?? 9999) - (b.ar ?? 9999) || a.del.localeCompare(b.del, 'sv'))
}
export async function sparaUnderhall(foreningId: string, id: string | null, d: NyttUnderhall) {
  const rad = { komponent: d.del.trim(), atgard: d.atgard.trim(), planerat_ar: d.ar, kostnad: d.kostnad }
  nagotSparat(id
    ? await supabase.from('underhall').update({ ...rad, andrad: new Date().toISOString() }).eq('id', id).eq('forening_id', foreningId).select('id')
    : await supabase.from('underhall').insert({ ...rad, forening_id: foreningId }).select('id'))
}
export async function underhallKlart(foreningId: string, id: string, klar: boolean) {
  nagotSparat(await supabase.from('underhall').update({ genomfort: klar, genomfort_ar: klar ? Number(lokalIdag().slice(0, 4)) : null, andrad: new Date().toISOString() })
    .eq('id', id).eq('forening_id', foreningId).select('id'))
}
export async function taBortUnderhall(foreningId: string, id: string) {
  nagotSparat(await supabase.from('underhall').delete().eq('id', id).eq('forening_id', foreningId).select('id'))
}

/* ---------------------------------------------------------------- avstämning mot banken */
// Kassören läser in bankens kontoutdrag. Bara utbetalningarna sparas, och databasen jämför dem med fakturorna.
export type Utfall = 'attesterad' | 'fore_attest' | 'inte_attesterad' | 'dubbel' | 'utan_faktura'
export type Avstamning = { id: string; fran: string; till: string; skapad: string; skapadAv: string | null; antal: number; nya: number; summa: number }
export type Bankrad = {
  id: string; avstamningId: string; datum: string; belopp: number; text: string; fakturaId: string | null; utfall: Utfall
  annatBankgiro: string | null; varnat: boolean
  // Vad som band ihop raden med fakturan. Är utfallet utan_faktura är fakturan bara en ledtråd: samma belopp.
  paradPa: 'nummer' | 'bankgiro' | 'namn' | 'belopp' | null
  forklaringTyp: Forklaringstyp | null; forklaring: string | null; forklaradAv: string | null; forklarad: string | null
}
export type Fakturanamn = Record<string, { leverantor: string; nummer: string; status: string; bankgiro: string; belopp: number; forfaller: string; betald: string | null }>

// En utbetalning behöver en förklaring när den inte hör till en attesterad faktura, eller när bankgirot inte stämmer.
export const behoverForklaring = (r: Bankrad) => r.utfall !== 'attesterad' || r.varnat || !!r.annatBankgiro
// De allvarliga: betalt utan attest, före attest, kanske två gånger, eller till ett annat eller varnat bankgiro.
export const arAvvikelse = (r: Bankrad) => r.utfall === 'inte_attesterad' || r.utfall === 'fore_attest' || r.utfall === 'dubbel' || r.varnat || !!r.annatBankgiro

export type Avstamningsdata = { avstamningar: Avstamning[]; rader: Bankrad[]; fakturor: Fakturanamn; betalarSjalv: boolean | null }
export async function hamtaAvstamning(foreningId: string): Promise<Avstamningsdata> {
  const [a, rader, f, betalarSjalv] = await Promise.all([
    supabase.from('avstamningar').select('id, fran, till, skapad, skapad_av, antal, nya, summa').eq('forening_id', foreningId).order('skapad', { ascending: false }),
    allaRader('bankrader', 'id, avstamning_id, datum, belopp, text, faktura_id, utfall, parad_pa, annat_bankgiro, varnat, forklaring_typ, forklaring, forklarad_av, forklarad', foreningId, 'datum'),
    allaRader('fakturor', 'id, fakturanummer, status, bankgiro, belopp, forfaller, betald, leverantorer(namn)', foreningId, 'id'),
    hamtaVemBetalar(foreningId).catch(() => null),
  ])
  kasta(a.error)
  type A = { id: string; fran: string; till: string; skapad: string; skapad_av: string | null; antal: number; nya: number; summa: number | string }
  return {
    avstamningar: ((a.data ?? []) as A[]).map((x) => ({ id: x.id, fran: x.fran, till: x.till, skapad: x.skapad, skapadAv: x.skapad_av, antal: x.antal, nya: x.nya, summa: Number(x.summa) })),
    rader: rader.map((r) => ({
      id: String(r.id), avstamningId: String(r.avstamning_id), datum: String(r.datum), belopp: Number(r.belopp), text: String(r.text ?? ''),
      fakturaId: (r.faktura_id as string | null) ?? null, utfall: r.utfall as Utfall, annatBankgiro: (r.annat_bankgiro as string | null) ?? null, varnat: !!r.varnat,
      paradPa: (r.parad_pa as Bankrad['paradPa']) ?? null,
      forklaringTyp: (r.forklaring_typ as Forklaringstyp | null) ?? null, forklaring: (r.forklaring as string | null) ?? null,
      forklaradAv: (r.forklarad_av as string | null) ?? null, forklarad: (r.forklarad as string | null) ?? null,
    })).sort((x, y) => y.datum.localeCompare(x.datum) || y.belopp - x.belopp),
    fakturor: Object.fromEntries(f.map((x) => [String(x.id), {
      leverantor: (x.leverantorer as { namn?: string } | null)?.namn ?? 'Okänd leverantör', nummer: String(x.fakturanummer ?? ''), status: String(x.status ?? ''), bankgiro: String(x.bankgiro ?? ''),
      belopp: Number(x.belopp), forfaller: String(x.forfaller ?? ''), betald: (x.betald as string | null) ?? null,
    }])),
    betalarSjalv,
  }
}
export async function sparaAvstamning(foreningId: string, fran: string, till: string, rader: Utbetalning[]): Promise<string> {
  const { data, error } = await supabase.rpc('spara_avstamning', { p_forening: foreningId, p_fran: fran, p_till: till, p_rader: rader })
  kasta(error)
  return data as string
}
export async function forklaraBetalningar(ids: string[], typ: Forklaringstyp, text: string): Promise<number> {
  const { data, error } = await supabase.rpc('forklara_betalningar', { p_rader: ids, p_typ: typ, p_text: text })
  kasta(error)
  return Number(data ?? 0)
}

// Svaret är hur många utbetalningar som togs bort, fick ett nytt svar eller vars faktura blev markerad som betald.
export async function taBortAvstamning(id: string): Promise<number> {
  const { data, error } = await supabase.rpc('ta_bort_avstamning', { p_avstamning: id })
  kasta(error)
  return Number(data ?? 0)
}
export async function jamforBetalningar(foreningId: string): Promise<number> {
  const { data, error } = await supabase.rpc('jamfor_betalningar', { p_forening: foreningId })
  kasta(error)
  return Number(data ?? 0)
}
export async function betaldEnligtBanken(rader: string[]): Promise<number> {
  const { data, error } = await supabase.rpc('betald_enligt_banken', { p_rader: rader })
  kasta(error)
  return Number(data ?? 0)
}

// Dagar som inget inläst kontoutdrag täcker, mellan det första och det sista. En kort lucka är oftast bara dagar utan händelser.
export function luckor(avst: { fran: string; till: string }[], minst = 10): { fran: string; till: string }[] {
  const ut: { fran: string; till: string }[] = []
  let slut = ''
  for (const a of [...avst].sort((x, y) => x.fran.localeCompare(y.fran))) {
    if (slut && dagarIsar(slut, a.fran) - 1 >= minst) ut.push({ fran: dagEfter(slut, 1), till: dagEfter(a.fran, -1) })
    if (a.till > slut) slut = a.till
  }
  return ut
}
const dagarIsar = (a: string, b: string) => Math.round((Date.parse(b + 'T12:00:00Z') - Date.parse(a + 'T12:00:00Z')) / 864e5)
const dagEfter = (a: string, n: number) => new Date(Date.parse(a + 'T12:00:00Z') + n * 864e5).toISOString().slice(0, 10)

/* ---------------------------------------------------------------- beslut mellan möten */
// En fråga som inte kan vänta till nästa möte. Den är avgjord först när alla ordinarie ledamöter har svarat och ingen har sagt nej.
export type ForslagSvar = { personId: string; svar: 'ja' | 'nej' | 'jav'; kommentar: string | null; svarat: string }
export type Forslag = {
  id: string; text: string; bakgrund: string | null; skapad: string; skapadAv: string | null; svaraSenast: string
  ansvarigId: string | null; uppfoljning: string | null; status: 'oppet' | 'beslutat' | 'till_mote' | 'aterkallat'
  avgjort: string | null; anmaltI: string | null; svar: ForslagSvar[]
}
export type NyttForslag = { text: string; bakgrund: string; svaraSenast: string; ansvarigId: string | null; uppfoljning: string | null }

export async function hamtaForslag(foreningId: string): Promise<Forslag[]> {
  const [f, s] = await Promise.all([
    supabase.from('forslag').select('id, text, bakgrund, skapad, skapad_av, svara_senast, ansvarig_person_id, uppfoljning, status, avgjort, anmalt_i').eq('forening_id', foreningId).order('skapad', { ascending: false }),
    helaListan((fran, till) => supabase.from('forslag_svar').select('forslag_id, person_id, svar, kommentar, svarat').eq('forening_id', foreningId).order('svarat').order('forslag_id').order('person_id').range(fran, till)),
  ])
  kasta(f.error)
  type F = { id: string; text: string; bakgrund: string | null; skapad: string; skapad_av: string | null; svara_senast: string; ansvarig_person_id: string | null; uppfoljning: string | null; status: Forslag['status']; avgjort: string | null; anmalt_i: string | null }
  type S = { forslag_id: string; person_id: string; svar: ForslagSvar['svar']; kommentar: string | null; svarat: string }
  const svar = s as S[]
  return ((f.data ?? []) as F[]).map((x) => ({
    id: x.id, text: x.text, bakgrund: x.bakgrund, skapad: x.skapad, skapadAv: x.skapad_av, svaraSenast: x.svara_senast, ansvarigId: x.ansvarig_person_id,
    uppfoljning: x.uppfoljning, status: x.status, avgjort: x.avgjort, anmaltI: x.anmalt_i,
    svar: svar.filter((y) => y.forslag_id === x.id).map((y) => ({ personId: y.person_id, svar: y.svar, kommentar: y.kommentar, svarat: y.svarat })),
  }))
}
export async function foreslaBeslut(foreningId: string, d: NyttForslag): Promise<string> {
  const { data, error } = await supabase.rpc('foresla_beslut', { p_forening: foreningId, p_text: d.text, p_bakgrund: d.bakgrund, p_svara_senast: d.svaraSenast, p_ansvarig: d.ansvarigId, p_uppfoljning: d.uppfoljning })
  kasta(error)
  return data as string
}
export async function svaraForslag(id: string, svar: ForslagSvar['svar'], kommentar: string): Promise<Forslag['status']> {
  const { data, error } = await supabase.rpc('svara_forslag', { p_forslag: id, p_svar: svar, p_kommentar: kommentar })
  kasta(error)
  return data as Forslag['status']
}
export async function avslutaForslag(id: string, hur: 'aterkallat' | 'till_mote') {
  kasta((await supabase.rpc('avsluta_forslag', { p_forslag: id, p_hur: hur })).error)
}
// Beslut mellan möten som inte har anmälts i något protokoll än.
export const attAnmala = (l: Forslag[]) => l.filter((x) => x.status === 'beslutat' && !x.anmaltI)

/* ---------------------------------------------------------------- husets besiktningar */
export type Besiktningstyp = 'ovk' | 'hiss' | 'brandskydd' | 'energideklaration' | 'radon' | 'portar' | 'lekplats' | 'el' | 'annat'
export type Anmarkning = { id: string; besiktningId: string; text: string; atgardad: string | null; atgardadAv: string | null; atgard: string | null }
export type Besiktning = {
  id: string; typ: Besiktningstyp; namn: string; utford: string; utfordAv: string | null; resultat: 'utan' | 'med' | 'underkand'
  nasta: string | null; dokumentId: string | null; anteckning: string | null; anmarkningar: Anmarkning[]
}
export type NyBesiktning = Omit<Besiktning, 'id' | 'anmarkningar'>

export async function hamtaBesiktningar(foreningId: string): Promise<Besiktning[]> {
  const [b, a] = await Promise.all([
    supabase.from('besiktningar').select('id, typ, namn, utford, utford_av, resultat, nasta, dokument_id, anteckning').eq('forening_id', foreningId).order('utford', { ascending: false }),
    supabase.from('besiktningsanmarkningar').select('id, besiktning_id, text, atgardad, atgardad_av, atgard').eq('forening_id', foreningId).order('skapad'),
  ])
  kasta(b.error); kasta(a.error)
  type B = { id: string; typ: Besiktningstyp; namn: string; utford: string; utford_av: string | null; resultat: Besiktning['resultat']; nasta: string | null; dokument_id: string | null; anteckning: string | null }
  type A = { id: string; besiktning_id: string; text: string; atgardad: string | null; atgardad_av: string | null; atgard: string | null }
  const anm = (a.data ?? []) as A[]
  return ((b.data ?? []) as B[]).map((x) => ({
    id: x.id, typ: x.typ, namn: x.namn, utford: x.utford, utfordAv: x.utford_av, resultat: x.resultat, nasta: x.nasta, dokumentId: x.dokument_id, anteckning: x.anteckning,
    anmarkningar: anm.filter((y) => y.besiktning_id === x.id).map((y) => ({ id: y.id, besiktningId: y.besiktning_id, text: y.text, atgardad: y.atgardad, atgardadAv: y.atgardad_av, atgard: y.atgard })),
  }))
}
export async function sparaBesiktning(foreningId: string, id: string | null, d: NyBesiktning, anmarkningar: string[]): Promise<string> {
  const { data, error } = await supabase.rpc('spara_besiktning', {
    p_forening: foreningId, p_besiktning: id, p_typ: d.typ, p_namn: d.namn, p_utford: d.utford, p_utford_av: d.utfordAv, p_resultat: d.resultat,
    p_nasta: d.nasta, p_dokument: d.dokumentId, p_anteckning: d.anteckning, p_anmarkningar: anmarkningar,
  })
  kasta(error)
  return data as string
}
export async function nyAnmarkning(besiktningId: string, text: string) {
  kasta((await supabase.rpc('ny_anmarkning', { p_besiktning: besiktningId, p_text: text })).error)
}
export async function anmarkningAtgardad(id: string, klar: boolean, atgard: string) {
  kasta((await supabase.rpc('anmarkning_atgardad', { p_anmarkning: id, p_klar: klar, p_atgard: atgard })).error)
}
export async function taBortBesiktning(id: string) {
  kasta((await supabase.rpc('ta_bort_besiktning', { p_besiktning: id })).error)
}
// Den senaste besiktningen av varje sak, till exempel Hissen i trapphus B.
export function senasteBesiktningar(l: Besiktning[]): Besiktning[] {
  const sedda = new Set<string>()
  return [...l].sort((a, b) => b.utford.localeCompare(a.utford)).filter((b) => {
    const k = `${b.typ}|${b.namn.trim().toLowerCase()}`
    if (sedda.has(k)) return false
    sedda.add(k); return true
  })
}

/* ---------------------------------------------------------------- inspelade möten */
// Styrelsemötet spelas in i delar, skrivs ut och blir ett förslag till protokoll. Se migreringen om inspelade möten
// och funktionen motesutskrift. Ljudet tas bort så fort en del är utskriven.
export type Inspelningsdel = { nr: number; status: 'vantar' | 'klar' | 'fel'; sekunder: number; startSekund: number; text: string | null; fel: string | null }
export type ForslagTillProtokoll = { punkter: { rubrik: string; text: string; beslut: { text: string }[] }[]; oklart: string[] }
export type Inspelning = {
  id: string; moteId: string; satt: 'inspelning' | 'uppladdad'; startad: string; startadAv: string | null; avslutad: string | null
  antalDelar: number | null; forslag: ForslagTillProtokoll | null; utskriftDokument: string | null; forslagDokument: string | null; delar: Inspelningsdel[]
  // När förslaget fördes in i protokollet.
  anvant: string | null
  // Någon enhet spelar in just nu, eller gjorde det för högst tio minuter sedan.
  pagar: boolean
}
export const LJUDTYPER = ['audio/webm', 'audio/ogg', 'audio/mp4', 'audio/mpeg', 'audio/wav', 'audio/x-wav', 'audio/aac', 'audio/x-m4a', 'audio/m4a']
export const LJUD_MAX = 24 * 1024 * 1024

export async function hamtaInspelningar(foreningId: string): Promise<Inspelning[]> {
  const [i, d] = await Promise.all([
    supabase.from('motesinspelningar').select('id, mote_id, satt, startad, startad_av, avslutad, antal_delar, senast_liv, forslag, utskrift_dokument, forslag_dokument, anvant').eq('forening_id', foreningId),
    supabase.from('inspelningsdelar').select('inspelning_id, nr, status, sekunder, start_sekund, text, fel, skapad').eq('forening_id', foreningId),
  ])
  kasta(i.error); kasta(d.error)
  type DelRad = { inspelning_id: string; nr: number; status: Inspelningsdel['status']; sekunder: number; start_sekund: number; text: string | null; fel: string | null; skapad: string }
  const delar = (d.data ?? []) as DelRad[]
  const nyss = (t: string | null | undefined) => !!t && Date.now() - new Date(t).getTime() < 600e3
  return (i.data ?? []).map((r) => ({
    id: r.id, moteId: r.mote_id, satt: r.satt, startad: r.startad, startadAv: r.startad_av, avslutad: r.avslutad, antalDelar: r.antal_delar,
    forslag: (r.forslag as ForslagTillProtokoll | null) ?? null, utskriftDokument: r.utskrift_dokument, forslagDokument: r.forslag_dokument, anvant: r.anvant ?? null,
    pagar: !r.avslutad && (nyss(r.senast_liv) || delar.some((x) => x.inspelning_id === r.id && nyss(x.skapad))),
    delar: delar.filter((x) => x.inspelning_id === r.id).sort((a, b) => a.nr - b.nr)
      .map((x) => ({ nr: x.nr, status: x.status, sekunder: x.sekunder, startSekund: x.start_sekund, text: x.text, fel: x.fel })),
  })).sort((a, b) => b.startad.localeCompare(a.startad))
}

// Förslag till protokoll som är klara men inte använda, ett per möte. Bara styrelsen får några svar.
export async function hamtaOanvandaForslag(foreningId: string): Promise<{ moteId: string }[]> {
  const { data, error } = await supabase.from('motesinspelningar').select('mote_id').eq('forening_id', foreningId)
    .not('forslag_tid', 'is', null).is('anvant', null)
  kasta(error)
  return [...new Set((data ?? []).map((r) => r.mote_id as string))].map((moteId) => ({ moteId }))
}
// Utskrifter och förslag från möten vars protokoll är justerat. Styrsam föreslår att de tas bort, men styrelsen väljer.
export async function hamtaMotesdokumentAttTaBort(foreningId: string): Promise<string[]> {
  const { data, error } = await supabase.rpc('motesdokument_att_ta_bort', { p_forening: foreningId })
  kasta(error)
  return ((data ?? []) as (string | { motesdokument_att_ta_bort: string })[]).map((x) => (typeof x === 'string' ? x : x.motesdokument_att_ta_bort))
}

// Funktionen motesutskrift svarar med text skriven för människor när något går fel.
async function utskrift<T>(kropp: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase.functions.invoke('motesutskrift', { body: kropp })
  if (!error) return data as T
  const svar = (error as { context?: Response }).context
  let text = ''
  try { text = svar && typeof svar.json === 'function' ? ((await svar.json()) as { fel?: string }).fel ?? '' : '' } catch { /* inget svar att läsa */ }
  throw new Fel(text || 'Styrsam kunde inte nå tjänsten som skriver ut mötet. Kontrollera internet och försök igen.')
}
// Om utskriften är påslagen, alltså om Styrsam har en nyckel till taltjänsten.
export async function utskriftPa(): Promise<boolean> {
  try { return !!(await utskrift<{ pa?: boolean }>({ steg: 'status' })).pa } catch { return false }
}
export async function startaInspelning(moteId: string, satt: Inspelning['satt']): Promise<string> {
  const { data, error } = await supabase.rpc('starta_inspelning', { p_mote: moteId, p_satt: satt, p_samtycke: true })
  kasta(error)
  return data as string
}
const ljudslut = (typ: string) => (typ.includes('mp4') || typ.includes('m4a') || typ.includes('aac') ? 'm4a' : typ.includes('ogg') ? 'ogg' : typ.includes('mpeg') ? 'mp3' : typ.includes('wav') ? 'wav' : 'webm')
// Delen laddas upp och skrivs in. Samma del två gånger gör ingenting.
export async function laddaUppInspelningsdel(foreningId: string, inspelningId: string, nr: number, ljud: Blob, startSekund: number, sekunder: number) {
  const typ = (ljud.type || 'audio/webm').split(';')[0]
  const vag = `${foreningId}/${inspelningId}/${nr}.${ljudslut(typ)}`
  const { error } = await supabase.storage.from('inspelningar').upload(vag, ljud, { contentType: typ, upsert: false })
  if (error && !/exists|duplicate/i.test(error.message)) throw new Fel('Ljudet kunde inte skickas. Kontrollera internet och försök igen.')
  const { error: e2 } = await supabase.rpc('lagg_till_inspelningsdel', {
    p_inspelning: inspelningId, p_nr: nr, p_filvag: vag, p_start: Math.max(0, Math.round(startSekund)), p_sekunder: Math.min(3600, Math.max(1, Math.round(sekunder))),
  })
  kasta(e2)
}
export async function avslutaInspelning(id: string, delar: number) {
  kasta((await supabase.rpc('avsluta_inspelning', { p_inspelning: id, p_delar: delar })).error)
}
export async function skrivUtDel(inspelningId: string, nr: number): Promise<string> {
  return (await utskrift<{ text?: string }>({ steg: 'del', inspelning: inspelningId, nr })).text ?? ''
}
export async function skapaProtokollforslag(inspelningId: string): Promise<ForslagTillProtokoll> {
  return (await utskrift<{ forslag: ForslagTillProtokoll }>({ steg: 'forslag', inspelning: inspelningId })).forslag
}
// Har protokollet redan egen text frågar appen först, och skickar sedan med att punkterna ska bytas.
export async function anvandProtokollforslag(inspelningId: string, ersatt: boolean): Promise<{ protokoll: string } | { egenText: true }> {
  const { data, error } = await supabase.rpc('anvand_protokollforslag', { p_inspelning: inspelningId, p_ersatt: ersatt })
  if (error && error.code === '22023' && /egen text/.test(error.message)) return { egenText: true }
  kasta(error)
  return { protokoll: data as string }
}
// Utskriften eller förslaget som pdf under Dokument. Finns dokumentet redan lämnas det tillbaka.
export async function sparaMotesdokument(foreningId: string, inspelningId: string, slag: 'utskrift' | 'forslag', pdf: Uint8Array, titel: string): Promise<string> {
  const vag = `${foreningId}/moten/${crypto.randomUUID()}.pdf`
  const { error } = await supabase.storage.from('dokument').upload(vag, new Blob([pdf as BlobPart], { type: 'application/pdf' }), { contentType: 'application/pdf', upsert: false })
  if (error) throw new Fel('Dokumentet kunde inte sparas. Försök igen.')
  const { data, error: e2 } = await supabase.rpc('spara_motesdokument', { p_inspelning: inspelningId, p_slag: slag, p_filvag: vag, p_titel: titel })
  try { kasta(e2) } catch (e) { await taBortFil(vag, e); throw e }
  if (data !== null && data !== undefined) {
    // Fanns dokumentet redan behövs inte den nya filen.
    const { data: rad } = await supabase.from('dokument').select('filvag').eq('id', data as string).maybeSingle()
    if (rad && rad.filvag !== vag) await taBortFil(vag)
  }
  return data as string
}
// Med dokument läggs också utskriften och förslaget under Dokument i papperskorgen.
export async function taBortInspelning(id: string, dokument: boolean) {
  const { data, error } = await supabase.rpc('ta_bort_inspelning', { p_inspelning: id, p_dokument: dokument })
  kasta(error)
  await taBortLjud(data)
}
async function taBortLjud(filer: unknown) {
  if (Array.isArray(filer) && filer.length) { try { await supabase.storage.from('inspelningar').remove(filer as string[]) } catch { /* ljudet utan rad nås inte av någon */ } }
}
// Enheten som spelar in säger till med några minuters mellanrum. Då kan ingen annan avsluta inspelningen under mötet.
export async function inspelningLever(id: string) {
  await supabase.rpc('inspelning_lever', { p_inspelning: id })
}

/* ---------------------------------------------------------------- föreningens lån */
// Skrivs in av styrelsen från bankens lånebesked. Styrsam hämtar inget från banken.
export type Lan = { id: string; namn: string; kreditgivare: string | null; belopp: number; ranta: number | null; bundenTill: string | null; amortering: number | null; anteckning: string | null }
export type NyttLan = Omit<Lan, 'id'>
export async function hamtaLan(foreningId: string): Promise<Lan[]> {
  const { data, error } = await supabase.from('lan').select('id, namn, kreditgivare, belopp, ranta, bunden_till, amortering, anteckning').eq('forening_id', foreningId)
  kasta(error)
  const tal = (x: unknown) => (x == null ? null : Number(x))
  return (data ?? []).map((r) => ({ id: r.id, namn: r.namn, kreditgivare: r.kreditgivare ?? null, belopp: Number(r.belopp), ranta: tal(r.ranta), bundenTill: r.bunden_till ?? null, amortering: tal(r.amortering), anteckning: r.anteckning ?? null }))
    .sort((a, b) => (a.bundenTill ?? '').localeCompare(b.bundenTill ?? '') || a.namn.localeCompare(b.namn, 'sv'))
}
export async function sparaLan(foreningId: string, id: string | null, d: NyttLan) {
  const rad = { namn: d.namn.trim(), kreditgivare: d.kreditgivare, belopp: d.belopp, ranta: d.ranta, bunden_till: d.bundenTill, amortering: d.amortering, anteckning: d.anteckning }
  nagotSparat(id
    ? await supabase.from('lan').update(rad).eq('id', id).eq('forening_id', foreningId).select('id')
    : await supabase.from('lan').insert({ ...rad, forening_id: foreningId }).select('id'))
}
export async function taBortLan(foreningId: string, id: string) {
  nagotSparat(await supabase.from('lan').delete().eq('id', id).eq('forening_id', foreningId).select('id'))
}
export async function hamtaBoarea(foreningId: string): Promise<number | null> {
  const { data, error } = await supabase.from('foreningar').select('boarea').eq('id', foreningId).maybeSingle()
  kasta(error)
  return data?.boarea == null ? null : Number(data.boarea)
}
export async function sparaBoarea(foreningId: string, boarea: number | null) {
  nagotSparat(await supabase.from('foreningar').update({ boarea }).eq('id', foreningId).select('id'))
}

/* ---------------------------------------------------------------- om något händer */
export type Handelseuppgift = { id: string; slag: 'ring' | 'plats'; typ: Handelsetyp; rubrik: string; telefon: string | null; text: string | null; forBoende: boolean }
export type NyHandelseuppgift = Omit<Handelseuppgift, 'id'>
export async function hamtaHandelseuppgifter(foreningId: string): Promise<Handelseuppgift[]> {
  const { data, error } = await supabase.from('handelseuppgifter').select('id, slag, typ, rubrik, telefon, text, for_boende').eq('forening_id', foreningId).order('skapad')
  kasta(error)
  return (data ?? []).map((r) => ({ id: r.id, slag: r.slag, typ: r.typ, rubrik: r.rubrik, telefon: r.telefon ?? null, text: r.text ?? null, forBoende: !!r.for_boende }))
}
export async function sparaHandelseuppgift(foreningId: string, id: string | null, d: NyHandelseuppgift) {
  const rad = { slag: d.slag, typ: d.typ, rubrik: d.rubrik, telefon: d.telefon, text: d.text, for_boende: d.forBoende }
  nagotSparat(id
    ? await supabase.from('handelseuppgifter').update({ ...rad, andrad: new Date().toISOString() }).eq('id', id).eq('forening_id', foreningId).select('id')
    : await supabase.from('handelseuppgifter').insert({ ...rad, forening_id: foreningId }).select('id'))
}
export async function taBortHandelseuppgift(foreningId: string, id: string) {
  nagotSparat(await supabase.from('handelseuppgifter').delete().eq('id', id).eq('forening_id', foreningId).select('id'))
}

/* ---------------------------------------------------------------- budget och årsavgift */
type Budgetdb = { id: string; ar: number; rader: unknown; hojning: number | string; fran_manad: number; utfall: unknown; utfall_till: string | null; antagen: string | null; antagen_av: string | null; andrad: string; andrad_av: string | null }
export async function hamtaBudgetar(foreningId: string): Promise<Budget[]> {
  const { data, error } = await supabase.from('budgetar').select('id, ar, rader, hojning, fran_manad, utfall, utfall_till, antagen, antagen_av, andrad, andrad_av').eq('forening_id', foreningId).order('ar')
  kasta(error)
  return ((data ?? []) as Budgetdb[]).map((r) => ({
    id: r.id, ar: r.ar, hojning: Number(r.hojning), franManad: r.fran_manad, utfallTill: r.utfall_till, antagen: r.antagen, antagenAv: r.antagen_av, andrad: r.andrad, andradAv: r.andrad_av,
    rader: (Array.isArray(r.rader) ? r.rader as Rad[] : []).map((x) => ({ id: String(x.id), slag: x.slag as Slag, namn: typeof x.namn === 'string' && x.namn ? x.namn : null, belopp: Number(x.belopp), anteckning: typeof x.anteckning === 'string' && x.anteckning ? x.anteckning : null })),
    utfall: Object.fromEntries(Object.entries((r.utfall ?? {}) as Rad).map(([k, v]) => [k, Number(v)])),
  }))
}
// Det budgeten räknas på: när räkenskapsåret börjar, föreningens yta, leverantörerna och fakturorna de senaste femton månaderna.
export type Budgetgrund = { start: number; boarea: number | null; samfallighet: boolean; firmor: Firma[]; kostnader: Kostnad[] }
/* Bara åren och om de är antagna, till påminnelsen på Idag. */
export async function hamtaBudgetlage(foreningId: string): Promise<{ start: number; ar: { ar: number; antagen: boolean }[] }> {
  const [f, b] = await Promise.all([
    supabase.from('foreningar').select('rakenskapsar_startmanad').eq('id', foreningId).single(),
    supabase.from('budgetar').select('ar, antagen').eq('forening_id', foreningId),
  ])
  kasta(f.error); kasta(b.error)
  return { start: f.data?.rakenskapsar_startmanad ?? 1, ar: (b.data ?? []).map((x) => ({ ar: x.ar, antagen: !!x.antagen })) }
}

export async function hamtaBudgetgrund(foreningId: string): Promise<Budgetgrund> {
  const [f, l] = await Promise.all([
    supabase.from('foreningar').select('rakenskapsar_startmanad, boarea, typ').eq('id', foreningId).maybeSingle(),
    supabase.from('leverantorer').select('id, namn, kostnadsslag').eq('forening_id', foreningId).order('namn'),
  ])
  kasta(f.error); kasta(l.error)
  const kostnader: Kostnad[] = []
  for (let fran = 0; ; fran += 1000) {
    const { data, error } = await supabase.from('fakturor').select('leverantor_id, belopp, forfaller').eq('forening_id', foreningId)
      .in('status', ['attesterad', 'att_attestera']).gte('forfaller', dagarFran(-456)).order('forfaller').order('id').range(fran, fran + 999)
    kasta(error)
    for (const x of data ?? []) kostnader.push({ leverantorId: x.leverantor_id, belopp: Number(x.belopp), datum: x.forfaller })
    if ((data ?? []).length < 1000) break
  }
  return {
    start: f.data?.rakenskapsar_startmanad ?? 1, boarea: f.data?.boarea == null ? null : Number(f.data.boarea), samfallighet: f.data?.typ === 'samfallighet', kostnader,
    firmor: (l.data ?? []).map((x) => ({ id: x.id, namn: x.namn, kostnadsslag: (x.kostnadsslag as Slag | null) ?? null })),
  }
}
const budgetrader = (r: Budgetrad[]) => r.map((x) => ({ id: x.id, slag: x.slag, belopp: Math.round(x.belopp), ...(x.namn?.trim() ? { namn: x.namn.trim() } : {}), ...(x.anteckning?.trim() ? { anteckning: x.anteckning.trim() } : {}) }))
export async function nyBudget(foreningId: string, ar: number, rader: Budgetrad[]) {
  const { error } = await supabase.from('budgetar').insert({ forening_id: foreningId, ar, rader: budgetrader(rader) })
  if (error?.code === '23505') {
    const nu = andratAvNagon()
    throw new Fel(`Någon annan i styrelsen har redan börjat på budgeten. ${nu ? 'Den visas nu.' : 'Stäng här, så visas den.'}`)
  }
  kasta(error)
}
// sedan är tiden då den som ändrar läste budgeten. Har någon annan sparat efter det skrivs inget över.
async function andraBudgeten(id: string, sedan: string, d: { rader?: Rad[]; hojning?: number; fran_manad?: number; utfall?: Record<string, number>; utfall_till?: string | null; antagen?: string | null }) {
  const { data, error } = await supabase.from('budgetar').update(d).eq('id', id).eq('andrad', sedan).select('id')
  kasta(error)
  if (!data?.length) {
    const nu = andratAvNagon()
    throw new Fel(`Någon annan i styrelsen har ändrat budgeten, så inget skrevs över. ${nu ? 'Nu visas den senaste. Gör din ändring igen.' : 'Stäng och öppna budgeten igen, så ser du den senaste.'}`)
  }
}
// Det som är inskrivet om hur året har gått ligger kvar när raderna ändras. Bara en borttagen rads belopp försvinner.
const kvarvarandeUtfall = (b: Budget, rader: Budgetrad[]) => {
  const utfall = Object.fromEntries(Object.entries(b.utfall).filter(([id]) => rader.some((r) => r.id === id)))
  return { utfall, utfall_till: Object.keys(utfall).length ? b.utfallTill : null }
}
export const sparaBudget = (b: Budget, d: { rader?: Budgetrad[]; hojning?: number; franManad?: number }) =>
  andraBudgeten(b.id, b.andrad, { ...(d.rader ? { rader: budgetrader(d.rader), ...kvarvarandeUtfall(b, d.rader) } : {}), ...(d.hojning != null ? { hojning: d.hojning } : {}), ...(d.franManad != null ? { fran_manad: d.franManad } : {}) })
export const antaBudget = (b: Budget, dag: string | null) => andraBudgeten(b.id, b.andrad, { antagen: dag })
export const sparaUtfall = (b: Budget, till: string | null, utfall: Record<string, number>) => andraBudgeten(b.id, b.andrad, { utfall, utfall_till: till })
export async function taBortBudget(id: string) {
  const { data, error } = await supabase.from('budgetar').delete().eq('id', id).select('id')
  kasta(error)
  if (!data?.length) throw new Fel('En antagen budget går inte att ta bort. Öppna den igen först.')
}
export async function sattKostnadsslag(leverantorId: string, slag: Slag | null) {
  nagotSparat(await supabase.from('leverantorer').update({ kostnadsslag: slag }).eq('id', leverantorId).select('id'))
}
export async function sparaRakenskapsar(foreningId: string, manad: number) {
  nagotSparat(await supabase.from('foreningar').update({ rakenskapsar_startmanad: manad }).eq('id', foreningId).select('id'))
}

/* ---------------------------------------------------------------- ansökningar */
type AnsokanRad = {
  id: string; slag: Ansokan['slag']; arende_id: string | null; lagenhet: string; sokande: string; kontakt: string | null; motpart: string | null; skal: Ansokan['skal']; delar: Ansokan['delar'] | null
  fran: string | null; till: string | null; beskrivning: string | null; underlag_dokument_id: string | null; svar_senast: string | null; kollat: string[] | null; status: Ansokan['status']
  villkor: string | null; avgift: number | string | null; skal_nej: string | null; beslut_datum: string | null; beslutsform: Ansokan['beslutsform']; beslut_av: string | null
  besked: string | null; besked_lamnat: string | null; besked_via: Ansokan['beskedVia']; avslutad: string | null; intyg_dokument_id: string | null; skapad: string
}
export async function hamtaAnsokningar(foreningId: string): Promise<Ansokan[]> {
  const data = await helaListan((fran, till) => supabase.from('ansokningar')
    .select('id, slag, arende_id, lagenhet, sokande, kontakt, motpart, skal, delar, fran, till, beskrivning, underlag_dokument_id, svar_senast, kollat, status, villkor, avgift, skal_nej, beslut_datum, beslutsform, beslut_av, besked, besked_lamnat, besked_via, avslutad, intyg_dokument_id, skapad')
    .eq('forening_id', foreningId).order('skapad').order('id').range(fran, till))
  return (data as AnsokanRad[]).map((r) => ({
    id: r.id, slag: r.slag, arendeId: r.arende_id ?? null, lagenhet: r.lagenhet, sokande: r.sokande, kontakt: r.kontakt ?? null, motpart: r.motpart ?? null, skal: r.skal ?? null, delar: r.delar ?? [],
    fran: r.fran ?? null, till: r.till ?? null, beskrivning: r.beskrivning ?? null, underlagId: r.underlag_dokument_id ?? null, svarSenast: r.svar_senast ?? null, kollat: r.kollat ?? [], status: r.status,
    villkor: r.villkor ?? null, avgift: r.avgift == null ? null : Number(r.avgift), skalNej: r.skal_nej ?? null, beslutDatum: r.beslut_datum ?? null, beslutsform: r.beslutsform ?? null, beslutAv: r.beslut_av ?? null,
    besked: r.besked ?? null, beskedLamnat: r.besked_lamnat ?? null, beskedVia: r.besked_via ?? null, avslutad: r.avslutad ?? null, intygId: r.intyg_dokument_id ?? null, skapad: r.skapad,
  }))
}
// Ärendena bakom ansökningarna: om medlemmen har en länk, och om ärendet är öppet.
export type Ansokansarende = { id: string; harLank: boolean; oppet: boolean; vantar: boolean }
export async function hamtaAnsokansarenden(ids: string[]): Promise<Ansokansarende[]> {
  if (!ids.length) return []
  const { data, error } = await supabase.from('arenden').select('id, har_lank, status, vantar_pa_svar').in('id', ids.slice(0, 200))
  kasta(error)
  return (data ?? []).map((r) => ({ id: r.id as string, harLank: !!r.har_lank, oppet: r.status !== 'klart', vantar: !!r.vantar_pa_svar }))
}
// Slaget väljs när ansökan läggs in och ändras inte sedan.
const ansokanRad = (d: NyAnsokan) => ({
  lagenhet: d.lagenhet.trim(), sokande: d.sokande.trim(), kontakt: d.kontakt?.trim() || null, motpart: d.motpart?.trim() || null, skal: d.slag === 'andrahand' ? d.skal : null,
  delar: d.slag === 'ombyggnad' ? d.delar : [], fran: d.fran || null, till: d.slag === 'medlem' ? null : d.till || null, beskrivning: d.beskrivning?.trim() || null, svar_senast: d.svarSenast || null,
})
export async function sparaAnsokan(foreningId: string, id: string | null, d: NyAnsokan, extra: { arendeId?: string | null; underlagId?: string | null } = {}): Promise<string> {
  const rad = { ...ansokanRad(d), ...(extra.underlagId !== undefined ? { underlag_dokument_id: extra.underlagId } : {}) }
  const { data, error } = id
    ? await supabase.from('ansokningar').update(rad).eq('id', id).select('id').single()
    : await supabase.from('ansokningar').insert({ ...rad, slag: d.slag, forening_id: foreningId, arende_id: extra.arendeId ?? null }).select('id').single()
  if (error?.code === '23505') throw new Fel('Ärendet prövas redan som en ansökan.')
  kasta(error)
  return (data as { id: string }).id
}
export async function andraAnsokan(id: string, d: { status?: Ansokan['status']; kollat?: string[]; beslut_datum?: string; beslutsform?: Ansokan['beslutsform']; fran?: string | null; till?: string | null; villkor?: string | null; avgift?: number | null; skal_nej?: string; avslutad?: string | null; intyg_dokument_id?: string | null }) {
  const { data, error } = await supabase.from('ansokningar').update(d).eq('id', id).select('id')
  kasta(error)
  if (!data?.length) intekvar('Ansökan finns inte kvar. Någon annan i styrelsen kan ha tagit bort den.')
}
export const sattKollat = (id: string, kollat: string[]) => andraAnsokan(id, { kollat })
export const bevilja = (id: string, d: { datum: string; form: Ansokan['beslutsform']; fran: string | null; till: string | null; villkor: string; avgift: number | null }) =>
  andraAnsokan(id, { status: 'beviljad', beslut_datum: d.datum, beslutsform: d.form, fran: d.fran || null, till: d.till || null, villkor: d.villkor.trim() || null, avgift: d.avgift })
export const nekaAnsokan = (id: string, d: { datum: string; form: Ansokan['beslutsform']; skal: string }) =>
  andraAnsokan(id, { status: 'nekad', beslut_datum: d.datum, beslutsform: d.form, skal_nej: d.skal.trim() })
export const oppnaAnsokan = (id: string) => andraAnsokan(id, { status: 'ny' })
export const avslutaAnsokan = (id: string, dag: string | null) => andraAnsokan(id, { avslutad: dag })
export async function taBortAnsokan(id: string) {
  const { data, error } = await supabase.from('ansokningar').delete().eq('id', id).select('id')
  kasta(error)
  if (!data?.length) throw new Fel('En ansökan som är avgjord går inte att ta bort. Öppna beslutet igen först.')
}
export async function lamnaBesked(id: string, text: string, via: 'styrsam' | 'epost' | 'brev', avsluta: boolean) {
  kasta((await supabase.rpc('lamna_besked', { p_ansokan: id, p_text: text.trim(), p_via: via, p_avsluta: avsluta })).error)
}

/* ---------------------------------------------------------------- platser och kö */
export async function hamtaPlatser(foreningId: string): Promise<Platsallt> {
  const [p, i, k, r] = await Promise.all([
    helaListan((fran, till) => supabase.from('platser').select('id, slag, beteckning, laddning, avgift, avgift_per, anteckning').eq('forening_id', foreningId).order('beteckning').order('id').range(fran, till)),
    helaListan((fran, till) => supabase.from('platsinnehav').select('id, plats_id, lagenhet, namn, kontakt, fran, till, momsklausul').eq('forening_id', foreningId).order('skapad').order('id').range(fran, till)),
    helaListan((fran, till) => supabase.from('platsko').select('id, slag, lagenhet, namn, kontakt, avisera_epost, laddning, onskemal, kodatum, ordning, kalla, status, plats_id, erbjuden, svara_senast, skal, svarade, svar_via, antal_nej, nej_platser, fran, avslutad')
      .eq('forening_id', foreningId).order('kodatum').order('ordning').order('id').range(fran, till)),
    supabase.from('platsregler').select('regler, vid_nej, svarsdagar, oppen').eq('forening_id', foreningId).maybeSingle(),
  ])
  kasta(r.error)
  const s = (v: unknown) => (v ?? null) as string | null
  return {
    platser: p.map((x) => ({ id: x.id as string, slag: x.slag as Platsslag, beteckning: x.beteckning as string, laddning: !!x.laddning, avgift: x.avgift == null ? null : Number(x.avgift), avgiftPer: x.avgift_per as Plats['avgiftPer'], anteckning: s(x.anteckning) })),
    innehav: i.map((x) => ({ id: x.id as string, platsId: x.plats_id as string, lagenhet: x.lagenhet as string, namn: x.namn as string, kontakt: s(x.kontakt), fran: s(x.fran), till: s(x.till), momsklausul: (x.momsklausul ?? null) as boolean | null })),
    ko: k.map((x): Kopost => ({
      id: x.id as string, slag: x.slag as Platsslag, lagenhet: x.lagenhet as string, namn: x.namn as string, kontakt: s(x.kontakt), harMejl: !!x.avisera_epost, mejltill: s(x.avisera_epost), laddning: !!x.laddning, onskemal: s(x.onskemal), kodatum: x.kodatum as string, ordning: x.ordning as string,
      kalla: x.kalla as Kopost['kalla'], status: x.status as Kopost['status'], platsId: s(x.plats_id), erbjuden: s(x.erbjuden), svaraSenast: s(x.svara_senast), skal: s(x.skal), svarade: s(x.svarade), svarVia: (x.svar_via ?? null) as Kopost['svarVia'],
      antalNej: Number(x.antal_nej ?? 0), nejPlatser: (x.nej_platser ?? []) as string[], fran: s(x.fran), avslutad: s(x.avslutad),
    })),
    regler: r.data ? { regler: r.data.regler ?? null, vidNej: r.data.vid_nej as VidNej, svarsdagar: Number(r.data.svarsdagar), oppen: r.data.oppen !== false } : INGA_REGLER,
  }
}
const PLATS_FINNS = 'Platsen finns redan. Välj ett annat nummer.'
export type Platsuppgifter = Pick<Plats, 'laddning' | 'avgift' | 'avgiftPer' | 'anteckning'>
const platsRad = (d: Platsuppgifter) => ({ laddning: d.laddning, avgift: d.avgift, avgift_per: d.avgiftPer, anteckning: d.anteckning?.trim() || null })
export async function laggInPlatser(foreningId: string, slag: Platsslag, beteckningar: string[], d: Platsuppgifter) {
  const { error } = await supabase.from('platser').insert(beteckningar.map((b) => ({ forening_id: foreningId, slag, beteckning: b.trim(), ...platsRad(d) })))
  if (error?.code === '23505') throw new Fel(beteckningar.length === 1 ? PLATS_FINNS : 'Minst en av platserna finns redan. Välj andra nummer.')
  kasta(error)
}
export async function andraPlats(id: string, beteckning: string, d: Platsuppgifter) {
  const { data, error } = await supabase.from('platser').update({ beteckning: beteckning.trim(), ...platsRad(d) }).eq('id', id).select('id')
  if (error?.code === '23505') throw new Fel(PLATS_FINNS)
  kasta(error)
  if (!data?.length) intekvar('Platsen finns inte kvar. Någon annan i styrelsen kan ha tagit bort den.')
}
export async function taBortPlats(id: string) { nagotSparat(await supabase.from('platser').delete().eq('id', id).select('id')) }
export type Innehavsuppgifter = Pick<Innehav, 'lagenhet' | 'namn' | 'kontakt' | 'fran' | 'till' | 'momsklausul'>
const innehavRad = (d: Innehavsuppgifter) => ({ lagenhet: d.lagenhet.trim(), namn: d.namn.trim(), kontakt: d.kontakt?.trim() || null, fran: d.fran || null, till: d.till || null, momsklausul: d.momsklausul })
export async function sparaInnehav(foreningId: string, platsId: string, id: string | null, d: Innehavsuppgifter) {
  const svar = id ? await supabase.from('platsinnehav').update(innehavRad(d)).eq('id', id).select('id') : await supabase.from('platsinnehav').insert({ forening_id: foreningId, plats_id: platsId, ...innehavRad(d) }).select('id')
  if (svar.error?.code === '23514') throw new Fel('Sista dagen kan inte ligga före den första.')
  nagotSparat(svar)
}
export async function sattSistaDag(id: string, till: string | null) {
  const svar = await supabase.from('platsinnehav').update({ till }).eq('id', id).select('id')
  if (svar.error?.code === '23514') throw new Fel('Sista dagen kan inte ligga före den första.')
  nagotSparat(svar)
}
export async function sattMomsklausul(ids: string[], finns: boolean | null) { nagotSparat(await supabase.from('platsinnehav').update({ momsklausul: finns }).in('id', ids).select('id')) }
export async function taBortInnehav(id: string) { nagotSparat(await supabase.from('platsinnehav').delete().eq('id', id).select('id')) }
// Raderna från Excel: platserna och vem som har dem, allt eller inget.
export async function laggInPlatsrader(foreningId: string, slag: Platsslag, rader: Platsrad[]) {
  const { error } = await supabase.rpc('lagg_in_platsrader', { p_forening: foreningId, p_slag: slag, p_rader: rader.map((r) => ({ beteckning: r.beteckning, avgift: r.avgift, lagenhet: r.lagenhet, namn: r.namn, kontakt: r.kontakt, fran: r.fran })) })
  if (error?.code === '23505') throw new Fel('Minst en av platserna finns redan. Ta bort den raden och försök igen.')
  kasta(error)
}
export type Kouppgifter = Pick<Kopost, 'lagenhet' | 'namn' | 'kontakt' | 'laddning' | 'onskemal' | 'kodatum'>
const koRad = (d: Kouppgifter) => ({ lagenhet: d.lagenhet.trim(), namn: d.namn.trim(), kontakt: d.kontakt?.trim() || null, laddning: d.laddning, onskemal: d.onskemal?.trim() || null, kodatum: d.kodatum })
export async function sparaKo(foreningId: string, slag: Platsslag, id: string | null, d: Kouppgifter) {
  nagotSparat(id ? await supabase.from('platsko').update(koRad(d)).eq('id', id).select('id') : await supabase.from('platsko').insert({ forening_id: foreningId, slag, ...koRad(d) }).select('id'))
}
export async function laggInKorader(foreningId: string, slag: Platsslag, rader: Korad[]) {
  kasta((await supabase.from('platsko').insert(rader.map((r) => ({ forening_id: foreningId, slag, lagenhet: r.lagenhet.trim(), namn: r.namn.trim(), kontakt: r.kontakt.trim() || null, kodatum: r.kodatum ?? lokalIdag() })))).error)
}
export async function sattKostatus(id: string, status: 'star' | 'ute') { nagotSparat(await supabase.from('platsko').update({ status }).eq('id', id).select('id')) }
export async function sattSvarsdag(id: string, dag: string) { nagotSparat(await supabase.from('platsko').update({ svara_senast: dag }).eq('id', id).select('id')) }
// Funktionerna svarar om den boende fick ett mejl.
export async function erbjudPlats(koId: string, platsId: string, senast: string, skal: string): Promise<boolean> {
  const { data, error } = await supabase.rpc('erbjud_plats', { p_ko: koId, p_plats: platsId, p_senast: senast, p_skal: skal.trim() || null })
  kasta(error)
  return !!data
}
export async function taTillbakaErbjudande(koId: string): Promise<boolean> {
  const { data, error } = await supabase.rpc('ta_tillbaka_erbjudande', { p_ko: koId })
  kasta(error)
  return !!data
}
export async function skrivInPlatssvar(koId: string, ja: boolean) { kasta((await supabase.rpc('skriv_in_platssvar', { p_ko: koId, p_ja: ja })).error) }
export async function lamnaOverPlats(koId: string, fran: string, momsklausul: boolean | null): Promise<boolean> {
  const { data, error } = await supabase.rpc('lamna_over_plats', { p_ko: koId, p_fran: fran, p_momsklausul: momsklausul })
  kasta(error)
  return !!data
}
export async function platslank(koId: string): Promise<string> {
  const { data, error } = await supabase.rpc('platslank', { p_ko: koId })
  kasta(error)
  return data as string
}
export async function sparaPlatsregler(foreningId: string, r: Regler) {
  const rad = { regler: r.regler?.trim() || null, vid_nej: r.vidNej, svarsdagar: r.svarsdagar, oppen: r.oppen }
  const { data, error } = await supabase.from('platsregler').update(rad).eq('forening_id', foreningId).select('forening_id')
  kasta(error)
  if (!data?.length) kasta((await supabase.from('platsregler').insert({ forening_id: foreningId, ...rad })).error)
}

/* ---------------------------------------------------------------- jämför offerter */
export async function hamtaArbeten(foreningId: string): Promise<Arbete[]> {
  const [w, o] = await Promise.all([
    supabase.from('offertforfragningar').select('id, rubrik, underlag, sista_svarsdag, pris_per, underhall_id, vald_offert, vald_nar, vald_av, motivering, skapad').eq('forening_id', foreningId).order('skapad', { ascending: false }),
    supabase.from('offerter').select('id, forfragan_id, anbudsgivare, orgnr, pris, moms, prisform, villkor, ingar_inte, giltig_till, kan_borja, garanti, fskatt, forsakring, referenser, dokument_id, inkom').eq('forening_id', foreningId).order('inkom'),
  ])
  kasta(w.error); kasta(o.error)
  const offerter = (o.data ?? []).map((r) => ({
    arbeteId: r.forfragan_id as string, id: r.id as string, firma: r.anbudsgivare as string, orgnr: (r.orgnr ?? null) as string | null, pris: r.pris == null ? null : Number(r.pris),
    moms: r.moms as Offert['moms'], prisform: r.prisform as Offert['prisform'], ingar: (r.villkor ?? null) as string | null, ingarInte: (r.ingar_inte ?? null) as string | null, giltigTill: (r.giltig_till ?? null) as string | null,
    kanBorja: (r.kan_borja ?? null) as string | null, garanti: (r.garanti ?? null) as string | null, fskatt: !!r.fskatt, forsakring: !!r.forsakring, referenser: !!r.referenser, dokumentId: (r.dokument_id ?? null) as string | null, inkom: r.inkom as string,
  }))
  return (w.data ?? []).map((r) => ({
    id: r.id, rubrik: r.rubrik, underlag: r.underlag ?? null, svarSenast: r.sista_svarsdag ?? null, prisPer: r.pris_per as Arbete['prisPer'], underhallId: r.underhall_id ?? null,
    valdId: r.vald_offert ?? null, valdNar: r.vald_nar ?? null, valdAv: r.vald_av ?? null, motivering: r.motivering ?? null, skapad: r.skapad,
    offerter: offerter.filter((x) => x.arbeteId === r.id),
  }))
}
export async function sparaArbete(foreningId: string, id: string | null, d: NyttArbete): Promise<string> {
  const rad = { rubrik: d.rubrik.trim(), underlag: d.underlag?.trim() || null, sista_svarsdag: d.svarSenast || null, pris_per: d.prisPer, underhall_id: d.underhallId }
  const { data, error } = id
    ? await supabase.from('offertforfragningar').update(rad).eq('id', id).select('id').single()
    : await supabase.from('offertforfragningar').insert({ ...rad, forening_id: foreningId }).select('id').single()
  kasta(error)
  return (data as { id: string }).id
}
export async function taBortArbete(id: string) {
  const { data, error } = await supabase.from('offertforfragningar').delete().eq('id', id).select('id')
  kasta(error)
  if (!data?.length) throw new Fel('Styrelsen har valt en offert. Ångra valet först, om arbetet ska tas bort.')
}
// Bara rutan som kryssades. Annars skrivs det någon annan har ändrat i samma offert över.
export async function kryssaOffert(id: string, falt: 'fskatt' | 'forsakring' | 'referenser', pa: boolean) {
  nagotSparat(await supabase.from('offerter').update({ [falt]: pa }).eq('id', id).select('id'))
}
export async function sparaOffert(foreningId: string, arbeteId: string, id: string | null, d: NyOffert) {
  const rad = {
    anbudsgivare: d.firma.trim(), orgnr: d.orgnr?.trim() || null, pris: d.pris, moms: d.moms, prisform: d.prisform, villkor: d.ingar?.trim() || null, ingar_inte: d.ingarInte?.trim() || null, giltig_till: d.giltigTill || null,
    kan_borja: d.kanBorja?.trim() || null, garanti: d.garanti?.trim() || null, fskatt: d.fskatt, forsakring: d.forsakring, referenser: d.referenser, dokument_id: d.dokumentId,
  }
  nagotSparat(id
    ? await supabase.from('offerter').update(rad).eq('id', id).select('id')
    : await supabase.from('offerter').insert({ ...rad, forening_id: foreningId, forfragan_id: arbeteId }).select('id'))
}
export async function taBortOffert(id: string) {
  nagotSparat(await supabase.from('offerter').delete().eq('id', id).select('id'))
}
// Med null ångras valet, och då går offerterna att ändra igen.
export async function valjOffert(arbeteId: string, offertId: string | null, motivering: string | null) {
  nagotSparat(await supabase.from('offertforfragningar').update(offertId ? { vald_offert: offertId, motivering: motivering?.trim() || null } : { vald_offert: null }).eq('id', arbeteId).select('id'))
}
