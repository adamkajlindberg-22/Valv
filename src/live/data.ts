import { supabase } from './klient'

export type Mig = { personId: string; namn: string; forening: { id: string; namn: string } | null; roll: string | null }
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
}

// Fel från databasen visas som de är: skyddets egna meddelanden är skrivna för människor.
export class Fel extends Error {}
const kasta = (e: { message: string } | null) => { if (e) throw new Fel(e.message) }

// Styrelseroller med pågående mandat. Ordförande först, så att den som har flest uppdrag hamnar rätt.
const ordning = ['ordforande', 'sekreterare', 'kassor', 'ledamot', 'suppleant', 'revisor', 'forvaltare']

export async function hamtaMig(userId: string): Promise<Mig | null> {
  const { data: p, error } = await supabase.from('personer').select('id, namn').eq('auth_user_id', userId).maybeSingle()
  kasta(error)
  if (!p) return null
  const idag = new Date().toISOString().slice(0, 10)
  const { data: r, error: e2 } = await supabase.from('roller')
    .select('roll, mandat_fran, mandat_till, foreningar(id, namn)')
    .eq('person_id', p.id)
  kasta(e2)
  const aktiva = (r ?? [])
    .filter((x) => x.mandat_fran <= idag && (!x.mandat_till || x.mandat_till >= idag))
    .sort((a, b) => ordning.indexOf(a.roll) - ordning.indexOf(b.roll))
  const forsta = aktiva[0]
  const f = forsta?.foreningar as unknown as { id: string; namn: string } | null | undefined
  return { personId: p.id, namn: p.namn, forening: f ?? null, roll: forsta?.roll ?? null }
}

export async function hamtaAttestgrans(foreningId: string): Promise<number> {
  const { data, error } = await supabase.from('attestordning').select('grans').eq('forening_id', foreningId).maybeSingle()
  kasta(error)
  return data ? Number(data.grans) : 25000
}

export async function hamtaFakturor(foreningId: string): Promise<LiveFaktura[]> {
  const { data, error } = await supabase.from('fakturor')
    .select('id, leverantor_id, fakturanummer, belopp, bankgiro, forfaller, status, sparr_skal, bankgiro_bekraftat_av, leverantorer(namn), attester(person_id)')
    .eq('forening_id', foreningId)
    .in('status', ['sparrad', 'att_attestera', 'attesterad'])
    .order('forfaller')
  kasta(error)
  return (data ?? []).map((f) => ({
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
  }))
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

// Samtalet sparas först som kontroll, sedan bekräftar databasen bankgirot. Båda syns i loggen.
export async function bekraftaBankgiro(foreningId: string, f: LiveFaktura) {
  const { error } = await supabase.from('leverantorskontroller').insert({
    forening_id: foreningId, leverantor_id: f.leverantorId, typ: 'ringd_pa_avtalets_nummer', resultat: 'stammer',
    detalj: `Bankgiro ${f.bankgiro} bekräftat i telefon på avtalets nummer`, kalla: 'ledamot',
  })
  kasta(error)
  const { error: e2 } = await supabase.rpc('bekrafta_bankgiro', { p_faktura: f.id })
  kasta(e2)
}
