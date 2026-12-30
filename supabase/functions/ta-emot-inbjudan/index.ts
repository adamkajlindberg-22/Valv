// Skapar kontot åt den som har en giltig inbjudan till en styrelse.
// Supabase tar inte emot nya konton på egen hand (sign up är avstängt), så det här är den enda vägen in.
// Inbjudan låses först till e-postadressen, i databasen. Bara den adressen kan sedan tacka ja, se migrering 10.
// Svaret säger aldrig om adressen redan hade ett konto. Därefter loggar personen in med en kod som vanligt.
// Driftsätts med verify_jwt = false, eftersom den inbjudna inte är inloggad än.
import { createClient } from 'npm:@supabase/supabase-js@2'

// Appen ligger på en annan adress än funktionen, så webbläsaren frågar först om den får anropa.
const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}
const svar = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } })

const adress = /^[^@\s]+@[^@\s]+\.[^@\s]+$/

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors })
  if (req.method !== 'POST') return svar(405, { fel: 'Bara POST' })

  let nyckel: unknown, epost: unknown
  try { ({ nyckel, epost } = await req.json()) } catch { return svar(400, { fel: 'Något gick fel i förfrågan. Ladda om sidan och försök igen.' }) }
  if (typeof nyckel !== 'string' || !/^[0-9a-f]{64}$/.test(nyckel)) return svar(400, { fel: 'Länken till inbjudan är inte hel. Öppna den igen från meddelandet du fick.' })
  if (typeof epost !== 'string' || epost.length > 254 || !adress.test(epost.trim())) return svar(400, { fel: 'Skriv en hel e-postadress, till exempel namn@exempel.se.' })
  const e = epost.trim().toLowerCase()

  const hemliga = JSON.parse(Deno.env.get('SUPABASE_SECRET_KEYS') ?? '{}')
  const db = createClient(Deno.env.get('SUPABASE_URL')!, hemliga['default'] ?? Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
    auth: { persistSession: false, autoRefreshToken: false },
  })

  // Låser inbjudan till adressen. Är den redan låst till en annan adress, eller använd, blir svaret nej.
  const { data: ok, error } = await db.rpc('reservera_inbjudan', { p_nyckel: nyckel, p_epost: e })
  if (error) console.error('reservera_inbjudan', error.code, error.message)
  if (error) return svar(500, { fel: 'Styrsam kunde inte läsa inbjudan just nu. Försök igen om en stund.' })
  if (!ok) return svar(410, { fel: 'Inbjudan går inte att använda med den här adressen. Skriv den adress som inbjudan skickades till. Har inbjudan redan använts eller gått ut, be den som bjöd in dig om en ny.' })

  // Kontot skapas utan lösenord. Fanns det redan går det lika bra: personen loggar in med en kod.
  const { error: e2 } = await db.auth.admin.createUser({ email: e, email_confirm: true })
  const fannsRedan = !!e2 && (e2.code === 'email_exists' || e2.code === 'user_already_exists' || (!e2.code && e2.status === 422))
  if (e2 && !fannsRedan) {
    console.error('createUser', e2.code, e2.status)
    return svar(500, { fel: 'Styrsam kunde inte skapa kontot just nu. Försök igen om en stund.' })
  }
  return svar(200, { ok: true })
})
