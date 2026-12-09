// Riktigt läge slås på när Supabase-projektets adress och publika nyckel finns vid bygget.
// Utan dem är Styrsam prototypen med påhittad data, som förut.
export const LIVE_URL = import.meta.env.VITE_SUPABASE_URL as string | undefined
export const LIVE_NYCKEL = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string | undefined
export const arLive = Boolean(LIVE_URL && LIVE_NYCKEL)
