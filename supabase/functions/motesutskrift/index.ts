// Skriver ut ett inspelat styrelsemöte och tar fram ett förslag till protokoll.
//
// Allt görs med den inloggades egna rättigheter: funktionen läser ljudet och sparar texten genom databasens
// funktioner, som släpper in bara styrelsen i föreningen (se migreringen om inspelade möten). Funktionen har
// ingen egen nyckel till databasen. Det enda den har som appen inte har är nyckeln till taltjänsten.
//
// Taltjänsten och språkmodellen är Berget AI i Stockholm. De sparar inte det som skickas och tränar inte på det.
// Utskriften görs med KB-Whisper från Kungliga biblioteket, som är tränad på svenskt tal.
//
// Steg:
//   status   säger om utskriften är påslagen, alltså om nyckeln till taltjänsten finns
//   del      skriver ut en del av inspelningen, sparar texten och tar bort ljudet
//   forslag  tar fram ett förslag till protokoll när hela mötet är utskrivet, och sparar det
//
// Hemligheter, som läggs in i Supabase under Edge Functions och aldrig i koden:
//   BERGET_API_KEY   nyckeln till Berget AI
//   BERGET_MODELL    valfri: språkmodellen för förslaget, annars google/gemma-4-31B-it
import { createClient } from 'npm:@supabase/supabase-js@2'
import { helaUtskriften, lasUtskrift, meddelanden, rensaForslag, SCHEMA } from './logik.ts'

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}
const svar = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } })

const BAS = (Deno.env.get('BERGET_URL') ?? 'https://api.berget.ai/v1').replace(/\/$/, '')
const MODELL = Deno.env.get('BERGET_MODELL') ?? 'google/gemma-4-31B-it'
const TAL = 'KBLab/kb-whisper-large'
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/

const EJ_PA = 'Utskriften av möten är inte påslagen för Styrsam än. Inspelningen sparas inte. Skriv protokollet som vanligt.'
const UPPTAGEN = 'Tjänsten som skriver ut mötet svarar inte just nu. Ljudet finns kvar. Försök igen om en stund.'

async function hamta(url: string, init: RequestInit, sekunder: number): Promise<Response> {
  const avbryt = new AbortController()
  const t = setTimeout(() => avbryt.abort(), sekunder * 1000)
  try { return await fetch(url, { ...init, signal: avbryt.signal }) } finally { clearTimeout(t) }
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors })
  if (req.method !== 'POST') return svar(405, { fel: 'Bara POST' })

  let kropp: { steg?: unknown; inspelning?: unknown; nr?: unknown }
  try { kropp = await req.json() } catch { return svar(400, { fel: 'Något gick fel i förfrågan. Ladda om sidan och försök igen.' }) }

  const nyckel = Deno.env.get('BERGET_API_KEY') ?? ''
  if (kropp.steg === 'status') return svar(200, { pa: nyckel.length > 0 })
  if (!nyckel) return svar(503, { fel: EJ_PA })

  const auth = req.headers.get('Authorization') ?? ''
  if (!auth.startsWith('Bearer ')) return svar(401, { fel: 'Logga in igen och försök på nytt.' })
  const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_ANON_KEY')!, {
    global: { headers: { Authorization: auth } },
    auth: { persistSession: false, autoRefreshToken: false },
  })

  if (typeof kropp.inspelning !== 'string' || !uuid.test(kropp.inspelning)) return svar(400, { fel: 'Inspelningen hittades inte.' })
  const { data: insp, error: e1 } = await db.from('motesinspelningar')
    .select('id, forening_id, mote_id, startad, avslutad').eq('id', kropp.inspelning).maybeSingle()
  if (e1) return svar(500, { fel: 'Styrsam kunde inte läsa inspelningen just nu. Försök igen om en stund.' })
  if (!insp) return svar(404, { fel: 'Inspelningen hittades inte. Den kan vara borttagen, eller så sitter du inte i styrelsen.' })
  const startad = new Date(insp.startad)

  // ---------------------------------------------------------------- en del
  if (kropp.steg === 'del') {
    const nr = Number(kropp.nr)
    if (!Number.isInteger(nr) || nr < 1 || nr > 200) return svar(400, { fel: 'Delen hittades inte.' })
    const { data: del, error: e2 } = await db.from('inspelningsdelar')
      .select('nr, filvag, start_sekund, sekunder, status, text').eq('inspelning_id', insp.id).eq('nr', nr).maybeSingle()
    if (e2) return svar(500, { fel: 'Styrsam kunde inte läsa inspelningen just nu. Försök igen om en stund.' })
    if (!del) return svar(404, { fel: 'Delen hittades inte.' })
    if (del.status === 'klar') return svar(200, { text: del.text ?? '' })
    if (!del.filvag) return svar(410, { fel: 'Ljudet för den här delen finns inte kvar.' })

    const { data: ljud, error: e3 } = await db.storage.from('inspelningar').download(del.filvag)
    if (e3 || !ljud) return svar(500, { fel: 'Ljudet kunde inte hämtas. Försök igen om en stund.' })

    const form = new FormData()
    const namn = del.filvag.split('/').pop() ?? 'del.webm'
    form.append('file', new File([ljud], namn, { type: ljud.type || 'audio/webm' }))
    form.append('model', TAL)
    form.append('language', 'sv')
    form.append('response_format', 'verbose_json')
    let text: string
    try {
      const r = await hamta(`${BAS}/audio/transcriptions`, { method: 'POST', headers: { Authorization: `Bearer ${nyckel}` }, body: form }, 120)
      if (!r.ok) {
        await db.rpc('inspelningsdel_fel', { p_inspelning: insp.id, p_nr: nr, p_fel: `Taltjänsten svarade ${r.status}` })
        return svar(502, { fel: r.status === 401 || r.status === 403 ? EJ_PA : UPPTAGEN })
      }
      text = lasUtskrift(await r.json(), startad, del.start_sekund)
    } catch {
      await db.rpc('inspelningsdel_fel', { p_inspelning: insp.id, p_nr: nr, p_fel: 'Taltjänsten svarade inte' })
      return svar(504, { fel: UPPTAGEN })
    }

    const { data: gammal, error: e4 } = await db.rpc('spara_inspelningstext', { p_inspelning: insp.id, p_nr: nr, p_text: text })
    if (e4) return svar(500, { fel: 'Utskriften kunde inte sparas. Försök igen om en stund.' })
    // Ljudet behövs inte längre. Går det inte att ta bort nu tas det bort när förslaget görs.
    if (typeof gammal === 'string' && gammal) await db.storage.from('inspelningar').remove([gammal]).catch(() => {})
    return svar(200, { text })
  }

  // ---------------------------------------------------------------- förslaget
  if (kropp.steg === 'forslag') {
    if (!insp.avslutad) return svar(409, { fel: 'Avsluta inspelningen först.' })
    const [delar, mote, forening, roller] = await Promise.all([
      db.from('inspelningsdelar').select('nr, text, sekunder, status').eq('inspelning_id', insp.id),
      db.from('moten').select('datum, plats, dagordning').eq('id', insp.mote_id).maybeSingle(),
      db.from('foreningar').select('namn').eq('id', insp.forening_id).maybeSingle(),
      db.from('roller').select('roll, mandat_fran, mandat_till, personer(namn)').eq('forening_id', insp.forening_id),
    ])
    if (delar.error || mote.error || !mote.data) return svar(500, { fel: 'Styrsam kunde inte läsa mötet just nu. Försök igen om en stund.' })
    if ((delar.data ?? []).some((d) => d.status !== 'klar')) return svar(409, { fel: 'Hela mötet är inte utskrivet än.' })

    const idag = new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Stockholm' })
    const ROLL: Record<string, string> = { ordforande: 'ordförande', sekreterare: 'sekreterare', kassor: 'kassör', ledamot: 'ledamot', suppleant: 'suppleant' }
    const styrelsen = (roller.data ?? [])
      .filter((r) => ROLL[r.roll] && r.mandat_fran <= idag && (!r.mandat_till || r.mandat_till >= idag))
      .map((r) => `${(r.personer as unknown as { namn: string } | null)?.namn ?? 'Okänd'} (${ROLL[r.roll]})`)
    const dagordning = Array.isArray(mote.data.dagordning) ? (mote.data.dagordning as unknown[]).map(String) : []
    const utskrift = helaUtskriften((delar.data ?? []).map((d) => ({ nr: d.nr, text: d.text, sekunder: d.sekunder })))

    let innehall: unknown
    try {
      const r = await hamta(`${BAS}/chat/completions`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${nyckel}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          model: MODELL,
          temperature: 0.2,
          max_tokens: 8000,
          response_format: { type: 'json_schema', json_schema: SCHEMA },
          messages: meddelanden({
            forening: forening.data?.namn ?? '', plats: mote.data.plats ?? '', dagordning, styrelsen, utskrift,
            datum: new Date(mote.data.datum).toLocaleDateString('sv-SE', { timeZone: 'Europe/Stockholm', day: 'numeric', month: 'long', year: 'numeric' }),
          }),
        }),
      }, 140)
      if (!r.ok) return svar(502, { fel: r.status === 401 || r.status === 403 ? EJ_PA : 'Förslaget kunde inte skrivas just nu. Utskriften finns kvar. Försök igen om en stund.' })
      const j = await r.json() as { choices?: { message?: { content?: unknown } }[] }
      innehall = j.choices?.[0]?.message?.content
    } catch {
      return svar(504, { fel: 'Förslaget tog för lång tid. Utskriften finns kvar. Försök igen om en stund.' })
    }

    const forslag = rensaForslag(innehall, dagordning)
    const { error: e5 } = await db.rpc('spara_protokollforslag', { p_inspelning: insp.id, p_forslag: forslag })
    if (e5) return svar(500, { fel: 'Förslaget kunde inte sparas. Försök igen om en stund.' })

    // Allt ljud som fortfarande ligger kvar för inspelningen tas bort.
    const mapp = `${insp.forening_id}/${insp.id}`
    const { data: kvar } = await db.storage.from('inspelningar').list(mapp)
    if (kvar && kvar.length) await db.storage.from('inspelningar').remove(kvar.map((f) => `${mapp}/${f.name}`)).catch(() => {})
    return svar(200, { forslag })
  }

  return svar(400, { fel: 'Okänt steg.' })
})
