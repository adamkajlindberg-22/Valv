// Tar emot en faktura från förvaltarens system och lägger in den åt föreningen.
// Databasen sätter själv status: en faktura till ett okänt bankgiro spärras, se migrering 7.
// Anropas med rubriken x-valv-nyckel. Varje förening har sin egen nyckel, så att en nyckel som kommer bort bara når en förening.
// Nycklarna ligger i hemligheten VALV_FAKTURA_NYCKLAR som {"<föreningens id>": "<minst 32 slumpade tecken>"}.
// Utan den tar funktionen inte emot något.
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
  ocr?: string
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
  if (!f.forfaller || !/^\d{4}-\d{2}-\d{2}$/.test(f.forfaller) || new Date(f.forfaller + 'T12:00:00Z').toJSON()?.slice(0, 10) !== f.forfaller) return 'forfaller ska skrivas 2026-12-31'
  if (f.ocr !== undefined && !/^\d{2,25}$/.test(String(f.ocr))) return 'ocr ska bara ha siffror, 2 till 25 stycken'
  return null
}

Deno.serve(async (req) => {
  if (req.method !== 'POST') return svar(405, { fel: 'Bara POST' })
  let nycklar: Record<string, string> = {}
  try { nycklar = JSON.parse(Deno.env.get('VALV_FAKTURA_NYCKLAR') ?? '{}') } catch { console.error('VALV_FAKTURA_NYCKLAR är inte giltig JSON') }
  const skickad = req.headers.get('x-valv-nyckel') ?? ''
  // Alla nycklar jämförs, så att svaret tar lika lång tid vilken förening det än gäller.
  const foreningar = Object.entries(nycklar).filter(([, n]) => typeof n === 'string' && n.length >= 32 && lika(skickad, n)).map(([id]) => id.toLowerCase())
  if (foreningar.length === 0) return svar(401, { fel: 'Fel nyckel' })

  let f: Partial<Faktura>
  try { f = await req.json() } catch { return svar(400, { fel: 'Kroppen ska vara JSON' }) }
  if (!f || typeof f !== 'object') return svar(400, { fel: 'Kroppen ska vara JSON' })
  // Samma svar som för en fel nyckel, så att det inte går att ta reda på vilka föreningar som finns.
  if (typeof f.forening_id !== 'string' || !foreningar.includes(f.forening_id.toLowerCase())) return svar(401, { fel: 'Fel nyckel' })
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
    belopp: f.belopp, bankgiro: f.bankgiro, forfaller: f.forfaller, ocr: f.ocr ? String(f.ocr) : null,
  }).select('id, status, sparr_skal').single()
  if (error) {
    if (error.code === '23505') return svar(409, { fel: 'Fakturan finns redan' })
    console.error('faktura', error)
    return svar(500, { fel: 'Fakturan kunde inte sparas' })
  }
  return svar(201, data)
})
