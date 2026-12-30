// Styrsams drift: felrapporter från appen, och det som bara den som driver Styrsam ser.
// Inget här läser föreningarnas fakturor, dokument eller ärenden. Databasen släpper bara fram
// administratören, och den listan ändras bara i SQL-editorn.

import { arVisning, supabase } from './klient'
import { kasta, type Lage } from './data'
import { LIVE_NYCKEL, LIVE_URL } from './lage'

/* ---------------------------------------------------------------- felrapporter */

// Sidan som visas just nu, utan något ur adressraden. Adressen kan bära en nyckel till ett formulär.
let nuvarandeSida = ''
export const sattFelsida = (sida: string) => { nuvarandeSida = sida }
// Sidan innan någon är inloggad. Den skriver inte över en sida som appen redan har satt.
export const forvaldFelsida = (sida: string) => { if (!nuvarandeSida) nuvarandeSida = sida }

// Det som inte är fel i Styrsam: tappad uppkoppling, avbrutna hämtningar och webbläsartillägg.
const BRUS = /Failed to fetch|NetworkError|Load failed|network error|AbortError|aborted|ResizeObserver loop|Network request failed|chrome-extension:|moz-extension:|safari-(web-)?extension:|Script error\.?$/i
const MAX_PER_SIDA = 5
const sett = new Set<string>()
let skickade = 0

function webblasare(): string {
  const ua = navigator.userAgent
  const v = (m: RegExpMatchArray | null) => (m ? m[1] : '')
  const namn = /Edg\//.test(ua) ? `Edge ${v(ua.match(/Edg\/(\d+)/))}`
    : /Firefox\//.test(ua) ? `Firefox ${v(ua.match(/Firefox\/(\d+)/))}`
    : /Chrome\//.test(ua) ? `Chrome ${v(ua.match(/Chrome\/(\d+)/))}`
    : /Safari\//.test(ua) ? `Safari ${v(ua.match(/Version\/(\d+)/))}`
    : 'Annan'
  const system = /iPhone|iPad/.test(ua) ? ' iOS' : /Android/.test(ua) ? ' Android' : /Mac OS/.test(ua) ? ' Mac' : /Windows/.test(ua) ? ' Windows' : ''
  return (namn + system).trim().slice(0, 40)
}

// Tar bort e-post, id, nycklar och långa siffror innan något lämnar webbläsaren. Databasen tvättar en gång till.
export function tvatta(text: string, siffror = true): string {
  let t = text
    .replace(/[^\s@<>"']+@[^\s@<>"']+/g, '[e-post]')
    .replace(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi, '[id]')
    .replace(/(https?:\/\/[^\s?#]*)[?#]\S*/g, '$1')
    .replace(/(formular|inbjudan|arende|boende|nyheter|nyckel|token|code|access_token|refresh_token)=[^\s&]+/gi, '$1=…')
    .replace(/[0-9a-zA-Z_-]{32,}/g, '…')
  if (siffror) t = t.replace(/[0-9][0-9 .-]{2,}[0-9]/g, '#')
  return t.replace(/\s+/g, ' ').trim()
}

export function rapporteraFel(slag: 'fel' | 'lofte' | 'sida', fel: unknown) {
  if (arVisning || skickade >= MAX_PER_SIDA) return
  const e = fel instanceof Error ? fel : null
  const text = tvatta(e ? `${e.name && e.name !== 'Error' ? e.name + ': ' : ''}${e.message}` : String(fel ?? '')).slice(0, 300)
  // Översta raden i stacken säger var felet uppstod. Radnummer får vara kvar där.
  const plats = tvatta((e?.stack ?? '').split('\n').map((r) => r.trim()).find((r) => /\.(js|tsx?)\b/.test(r)) ?? '', false).slice(0, 300)
  if (!text || BRUS.test(text) || BRUS.test(plats)) return
  const nyckel = text + '|' + plats
  if (sett.has(nyckel)) return
  sett.add(nyckel)
  skickade++
  void supabase.rpc('rapportera_fel', {
    p_slag: slag, p_text: text, p_plats: plats || null, p_sida: nuvarandeSida || null,
    p_version: (import.meta.env.VITE_BYGGE as string | undefined)?.slice(0, 7) || null, p_webblasare: webblasare(),
  }).then(() => {}, () => {})
}

// Lyssnar en gång per sidladdning. Felgränsen i appen skickar sitt fel med händelsen styrsam-fel.
let lyssnar = false
export function lyssnaEfterFel() {
  if (lyssnar || typeof window === 'undefined') return
  lyssnar = true
  window.addEventListener('error', (h) => rapporteraFel('fel', h.error ?? h.message))
  window.addEventListener('unhandledrejection', (h) => rapporteraFel('lofte', h.reason))
  window.addEventListener('styrsam-fel', (h) => rapporteraFel('sida', (h as CustomEvent).detail))
}

/* ---------------------------------------------------------------- administratören */

export async function arStyrsamAdmin(): Promise<boolean> {
  if (arVisning) return false
  const { data, error } = await supabase.rpc('ar_styrsam_admin')
  if (error) return false
  return data === true
}

export type Jobb = { namn: string; schema: string; senast: string | null; lyckades: boolean | null; fel_7d: number }
export type Driftlage = {
  brevo_nyckel: boolean
  avsandare: string | null
  app_adress: string | null
  andra_inloggade?: number
  konton: number
  foreningar: number
  kopia_lyckad: string | null
  kopia_misslyckad: string | null
  kopia_fel: string | null
  jobb?: Jobb[]
  mejl_fel?: number
  mejl_vantar?: number
  mejl_dygn?: number
  mejl_tak?: number
  mejl_stopp?: string | null
  mejl_senaste_fel?: string | null
  fel_7d: number
  registreringar: number
  registrering_aldst: string | null
  synpunkter_30d: number
}
export async function hamtaDriftlage(): Promise<Driftlage> {
  const { data, error } = await supabase.rpc('admin_driftlage')
  kasta(error)
  return data as Driftlage
}

// Supabase säger öppet om nya konton kan skapas. Svarar null om frågan inte gick fram.
export async function nyaKontonStangda(): Promise<boolean | null> {
  if (!LIVE_URL || !LIVE_NYCKEL) return null
  try {
    const svar = await fetch(new URL('/auth/v1/settings', LIVE_URL), { headers: { apikey: LIVE_NYCKEL } })
    if (!svar.ok) return null
    const json = (await svar.json()) as { disable_signup?: boolean }
    return typeof json.disable_signup === 'boolean' ? json.disable_signup : null
  } catch { return null }
}

export type Felrapport = { text: string; plats: string | null; sida: string | null; version: string | null; slag: string; antal: number; inloggade: number; forst: string; senast: string }
export async function hamtaFelrapporter(dagar = 7): Promise<Felrapport[]> {
  const { data, error } = await supabase.rpc('admin_felrapporter', { p_dagar: dagar })
  kasta(error)
  return (data ?? []) as Felrapport[]
}

export type Registrering = {
  id: string; skapad: string; forening: string; orgnr: string | null; hushall: number | null; namn: string; roll: string
  epost: string; telefon: string | null; meddelande: string | null; hanterad: string | null; avslagen: boolean; forening_id: string | null
  tackat_ja: boolean; lank_till: string | null
}
export async function hamtaRegistreringar(): Promise<Registrering[]> {
  const { data, error } = await supabase.rpc('admin_registreringar')
  kasta(error)
  return (data ?? []) as Registrering[]
}

export type Godkand = { forening_id: string; inbjudan: string; epost: string; mejl: string }
export async function godkannRegistrering(id: string, val: { roll: string | null; firmatecknare: boolean; typ: string; provDagar: number }): Promise<Godkand> {
  const { data, error } = await supabase.rpc('admin_godkann_anmalan', {
    p_anmalan: id, p_roll: val.roll, p_firmatecknare: val.firmatecknare, p_typ: val.typ, p_prov_dagar: val.provDagar,
  })
  kasta(error)
  const rad = (data as Godkand[] | null)?.[0]
  if (!rad) throw new Error('Styrsam fick inget svar när föreningen lades upp. Ladda om sidan och kontrollera listan.')
  return rad
}
// Så länge ingen i föreningen har tackat ja går den första länken att göra om, också till en rättad adress.
export async function nyForstaLank(id: string, epost: string): Promise<Godkand> {
  const { data, error } = await supabase.rpc('admin_ny_forsta_lank', { p_anmalan: id, p_epost: epost.trim() || null })
  kasta(error)
  const rad = (data as Godkand[] | null)?.[0]
  if (!rad) throw new Error('Styrsam fick inget svar när länken skapades. Ladda om sidan och försök igen.')
  return rad
}
export async function avslaRegistrering(id: string): Promise<void> {
  const { error } = await supabase.rpc('admin_avsla_anmalan', { p_anmalan: id })
  kasta(error)
}

export type Synpunkt = { id: string; skapad: string; forening: string; roll: string | null; sida: string | null; text: string; vill_ha_svar: boolean; epost: string | null }
export async function hamtaSynpunkter(dagar = 60): Promise<Synpunkt[]> {
  const { data, error } = await supabase.rpc('admin_synpunkter', { p_dagar: dagar })
  kasta(error)
  return (data ?? []) as Synpunkt[]
}

// Föreningarna och deras abonnemang. gor säger om fakturan ska skickas eller om en betalning är sen.
export type AdminAbonnemang = {
  foreningId: string; namn: string; orgnr: string; typ: string; lage: Lage; provTill: string; hushall: number | null; prisPerAr: number | null
  leverans: 'peppol' | 'pdf' | null; mottagare: string | null; fakturaadress: string | null; referens: string | null
  bestalld: string | null; bestalldAv: string | null; bestalltEnligt: string | null; villkor: string | null
  fakturaNummer: string | null; fakturaBelopp: number | null; fakturaSkickad: string | null; fakturaForfaller: string | null
  betaldTill: string | null; uppsagd: string | null; uppsagdAv: string | null; slutar: string | null; senasteBesok: string | null; gor: 'fakturera' | 'paminn' | 'besked' | 'radera' | null
  raderas: string | null; raderingBegard: string | null; raderingBegardAv: string | null; raderingBesked: string | null; kontakt: string | null
}
export async function hamtaAbonnemangslista(): Promise<AdminAbonnemang[]> {
  const { data, error } = await supabase.rpc('admin_abonnemang')
  kasta(error)
  const tal = (x: unknown) => (x == null ? null : Number(x))
  return ((data ?? []) as Record<string, string | null>[]).map((r) => ({
    foreningId: r.forening_id!, namn: r.namn!, orgnr: r.orgnr!, typ: r.typ!, lage: r.lage as Lage, provTill: r.prov_till ?? '', hushall: tal(r.hushall), prisPerAr: tal(r.pris_per_ar),
    leverans: r.leverans as AdminAbonnemang['leverans'], mottagare: r.mottagare, fakturaadress: r.fakturaadress, referens: r.referens,
    bestalld: r.bestalld, bestalldAv: r.bestalld_av_namn, bestalltEnligt: r.bestallt_enligt, villkor: r.villkor_version,
    fakturaNummer: r.faktura_nummer, fakturaBelopp: tal(r.faktura_belopp), fakturaSkickad: r.faktura_skickad, fakturaForfaller: r.faktura_forfaller,
    betaldTill: r.betald_till, uppsagd: r.uppsagd, uppsagdAv: r.uppsagd_av_namn, slutar: r.slutar, senasteBesok: r.senaste_besok, gor: r.gor as AdminAbonnemang['gor'],
    raderas: r.raderas ?? null, raderingBegard: r.radering_begard ?? null, raderingBegardAv: r.radering_begard_av_namn ?? null, raderingBesked: r.radering_besked ?? null, kontakt: r.kontakt ?? null,
  }))
}
export async function adminFakturerad(foreningId: string, d: { nummer: string; skickad: string; forfaller: string; hushall: number | null }): Promise<number> {
  const { data, error } = await supabase.rpc('admin_fakturerad', { p_forening: foreningId, p_nummer: d.nummer, p_skickad: d.skickad, p_forfaller: d.forfaller, p_hushall: d.hushall })
  kasta(error)
  return Number(data)
}
export async function adminBetald(foreningId: string): Promise<string> {
  const { data, error } = await supabase.rpc('admin_betald', { p_forening: foreningId })
  kasta(error)
  return data as string
}
export async function adminForlangProv(foreningId: string, till: string): Promise<void> {
  const { error } = await supabase.rpc('admin_forlang_prov', { p_forening: foreningId, p_till: till })
  kasta(error)
}

/* ---------------------------------------------------------------- när en förening har slutat */

export async function adminBeskedLamnat(foreningId: string): Promise<string> {
  const { data, error } = await supabase.rpc('admin_besked_lamnat', { p_forening: foreningId })
  kasta(error)
  return data as string
}
export type Raderad = { id: string; raderad: string; begard: boolean; konton: number; filerBorta: string | null }
export async function hamtaRaderade(): Promise<Raderad[]> {
  const { data, error } = await supabase.rpc('admin_raderade')
  kasta(error)
  return ((data ?? []) as Record<string, unknown>[]).map((r) => ({ id: r.id as string, raderad: r.raderad as string, begard: !!r.begard, konton: Number(r.konton), filerBorta: (r.filer_borta as string | null) ?? null }))
}

// Filerna ligger i mappar under föreningens id. Lagringen listar en mapp i taget och tar bort högst tusen filer åt gången.
async function filerUnder(hink: string, mapp: string): Promise<string[]> {
  const alla: string[] = []
  for (let fran = 0; ; fran += 1000) {
    const { data, error } = await supabase.storage.from(hink).list(mapp, { limit: 1000, offset: fran })
    if (error) throw new Error(error.message)
    // En mapp har inget id, en fil har det.
    for (const x of data ?? []) { if (x.id) alla.push(`${mapp}/${x.name}`); else alla.push(...await filerUnder(hink, `${mapp}/${x.name}`)) }
    if ((data ?? []).length < 1000) return alla
  }
}
// Tar bort filerna efter en raderad förening och kvitterar först när lagringen är tom.
export async function stadaFiler(foreningId: string): Promise<number> {
  let antal = 0
  for (const hink of ['dokument', 'inspelningar']) {
    const vagar = await filerUnder(hink, foreningId)
    for (let i = 0; i < vagar.length; i += 200) {
      const { error } = await supabase.storage.from(hink).remove(vagar.slice(i, i + 200))
      if (error) throw new Error(error.message)
    }
    if (vagar.length && (await filerUnder(hink, foreningId)).length) throw new Error('Filer är kvar')
    antal += vagar.length
  }
  const { error } = await supabase.rpc('admin_filer_borta', { p_forening: foreningId })
  kasta(error)
  return antal
}
export async function adminRadera(foreningId: string, namn: string): Promise<void> {
  const { error } = await supabase.rpc('admin_radera_forening', { p_forening: foreningId, p_namn: namn })
  kasta(error)
}
