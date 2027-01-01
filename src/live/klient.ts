import { createClient } from '@supabase/supabase-js'
import { LIVE_NYCKEL, LIVE_URL } from './lage'
import { vaktad } from './nat'
import { enGang } from './sparnyckel'

// Visningsläget (?visning) visar den riktiga appen med en påhittad förening. Då går inga frågor till
// Supabase: de besvaras av en databas som bara finns i webbläsaren, och inget sparas.
export const arVisning = typeof location !== 'undefined' && new URLSearchParams(location.search).has('visning')

const minne = new Map<string, string>()
const visningsLagring = {
  getItem: (k: string) => minne.get(k) ?? null,
  setItem: (k: string, v: string) => { minne.set(k, v) },
  removeItem: (k: string) => { minne.delete(k) },
}

// Den publika nyckeln får finnas i webbläsaren. Allt skydd ligger i databasens radnivåskydd.
export const supabase = arVisning
  ? createClient('https://visning.styrsam.invalid', 'sb_publishable_visning', {
      auth: { persistSession: true, autoRefreshToken: false, detectSessionInUrl: false, storage: visningsLagring, storageKey: 'styrsam-visning' },
      global: { fetch: vaktad(enGang(async (i, init) => (await import('./visning/server')).svara(i, init))) },
    })
  : createClient(LIVE_URL!, LIVE_NYCKEL!, {
      auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: false },
      global: { fetch: vaktad(enGang((i, init) => fetch(i, init))) },
    })

// Byter person i visningsläget: den nya inloggningen skrivs direkt, utan kod.
export async function visaSom(authId: string | null) {
  const { session } = await import('./visning/server')
  minne.clear()
  if (authId) minne.set('styrsam-visning', JSON.stringify(session(authId)))
}
