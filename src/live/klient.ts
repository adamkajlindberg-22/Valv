import { createClient } from '@supabase/supabase-js'
import { LIVE_NYCKEL, LIVE_URL } from './lage'

// Den publika nyckeln får finnas i webbläsaren. Allt skydd ligger i databasens radnivåskydd.
export const supabase = createClient(LIVE_URL!, LIVE_NYCKEL!, {
  auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: false },
})
