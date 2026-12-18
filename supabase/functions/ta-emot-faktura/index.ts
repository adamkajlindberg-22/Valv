// Tar emot en faktura från förvaltarens system och lägger in den åt föreningen.
// Databasen sätter själv status: en faktura till ett okänt bankgiro spärras, se migrering 7.
// Anropas med rubriken x-valv-nyckel. Nyckeln sparas som hemlighet VALV_FAKTURA_NYCKEL och ges bara till förvaltaren.
// Driftsätts med verify_jwt = false, eftersom förvaltaren inte är en inloggad användare.
import { createClient } from 'npm:@supabase/supabase-js@2'

type Faktura = {
  forening_id: string
  leverantor_namn: string
  leverantor_orgnr: string
  fakturanummer: string
  belopp: number
  bankgiro: string
  forfaller: string
}

const svar = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })

// Jämför utan att tiden avslöjar hur stor del av nyckeln som stämde.
const lika = (a: string, b: string) => {
  const x = new TextEncoder().encode(a), y = new TextEncoder().encode(b)
  let skillnad = x.length ^ y.length
  for (let i = 0; i < Math.max(x.length, y.length); i++) skillnad |= (x[i] ?? 0) ^ (y[i] ?? 0)
  return skillnad === 0
}

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
function granska(f: Partial<Faktura>): string | null {
  if (!f.forening_id || !uuid.test(f.forening_id)) return 'forening_id saknas eller är fel'
  if (!f.leverantor_namn || f.leverantor_namn.length > 200) return 'leverantor_namn saknas eller är längre än 200 tecken'
  if (!f.leverantor_orgnr || !/^\d{6}-\d{4}$/.test(f.leverantor_orgnr)) return 'leverantor_orgnr ska skrivas 556600-0001'
  if (!f.fakturanummer || f.fakturanummer.length > 60) return 'fakturanummer saknas'
  if (typeof f.belopp !== 'number' || !(f.belopp > 0)) return 'belopp ska vara ett tal större än noll'
  if (!f.bankgiro || !/^\d{3,4}-\d{4}$/.test(f.bankgiro)) return 'bankgiro ska skrivas 1234-5678'
  if (!f.forfaller || !/^\d{4}-\d{2}-\d{2}$/.test(f.forfaller)) return 'forfaller ska skrivas 2026-12-31'
  return null
}

Deno.serve(async (req) => {
  if (req.method !== 'POST') return svar(405, { fel: 'Bara POST' })
  const nyckel = Deno.env.get('VALV_FAKTURA_NYCKEL')
  if (!nyckel || !lika(req.headers.get('x-valv-nyckel') ?? '', nyckel)) return svar(401, { fel: 'Fel nyckel' })

  let f: Partial<Faktura>
  try { f = await req.json() } catch { return svar(400, { fel: 'Kroppen ska vara JSON' }) }
  const problem = granska(f)
  if (problem) return svar(400, { fel: problem })

  const hemliga = JSON.parse(Deno.env.get('SUPABASE_SECRET_KEYS') ?? '{}')
  const db = createClient(Deno.env.get('SUPABASE_URL')!, hemliga['default'] ?? Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
    auth: { persistSession: false },
  })

  // Leverantören hittas på organisationsnummer. En ny leverantör får inget bankgiro, så första fakturan spärras.
  const { data: finns, error: e1 } = await db.from('leverantorer').select('id')
    .eq('forening_id', f.forening_id!).eq('orgnr', f.leverantor_orgnr!).maybeSingle()
  if (e1) { console.error('leverantörer', e1); return svar(500, { fel: 'Databasen svarade inte' }) }
  let leverantorId = finns?.id as string | undefined
  if (!leverantorId) {
    const { data: ny, error: e2 } = await db.from('leverantorer')
      .insert({ forening_id: f.forening_id, namn: f.leverantor_namn, orgnr: f.leverantor_orgnr }).select('id').single()
    if (e2) { console.error('ny leverantör', e2); return svar(500, { fel: 'Leverantören kunde inte sparas' }) }
    leverantorId = ny.id
  }

  const { data, error } = await db.from('fakturor').insert({
    forening_id: f.forening_id, leverantor_id: leverantorId, fakturanummer: f.fakturanummer,
    belopp: f.belopp, bankgiro: f.bankgiro, forfaller: f.forfaller,
  }).select('id, status, sparr_skal').single()
  if (error) {
    if (error.code === '23505') return svar(409, { fel: 'Fakturan finns redan' })
    console.error('faktura', error)
    return svar(500, { fel: 'Fakturan kunde inte sparas' })
  }
  return svar(201, data)
})
