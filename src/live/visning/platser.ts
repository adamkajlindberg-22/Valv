// Platser och kö i visningsläget. Reglerna följer supabase/migrations/20270110100000_styrsam_platser.sql,
// så att det som går att göra här också går i den riktiga appen, och tvärtom.
import { paTur, plusDagar, sammaLagenhet, SLAG, type Kopost, type Plats, type Slag } from '../platser'

type Rad = Record<string, unknown>
const EPOST = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/
type Svar = { status: number; kropp?: unknown; typ?: string }
export type Miljo = {
  db: Record<string, Rad[]>; forening: string; idag: () => string; nu: () => string; nyttId: () => string; ok: (kropp?: unknown, status?: number) => Svar; fel: (m: string, kod: string) => Svar
  logga: (tabell: string, id: string, vad: string, pid: string | null) => void; farSkriva: (pid: string | null) => boolean
}
export const PLATSTABELLER = ['platser', 'platsinnehav', 'platsko', 'platsregler']
// Den boendes egen länk till raden i kön, så att visningsläget kan visa sidan med erbjudandet.
export const PLATS_NYCKEL = 'c9e1a7f3b2d4c6e8f0a1b3c5d7e9f1a2b4c6d8e0f2a3b5c7d9e1f3a4b6c8d0e2'

const text = (v: unknown) => String(v ?? '').trim()
const lika = (a: unknown, b: unknown) => text(a).toLowerCase() === text(b).toLowerCase()
const AKTIV = ['star', 'erbjuden', 'ja']
const som = (k: Rad): Kopost => ({ ...(k as unknown as Kopost), platsId: k.plats_id as string | null, nejPlatser: (k.nej_platser ?? []) as string[], kodatum: String(k.kodatum), ordning: String(k.ordning) })

export function platsexempel(m: Miljo, dag: (n: number) => string, tid: (n: number, timme?: number) => string) {
  const F = m.forening, manadsslut = (() => { const d = new Date(`${dag(12).slice(0, 7)}-01T12:00:00Z`); d.setUTCMonth(d.getUTCMonth() + 1); return new Date(d.getTime() - 864e5).toISOString().slice(0, 10) })()
  const plats = (slag: Slag, nr: string, avgift: number, extra: Rad = {}): Rad => ({ id: `pl-${slag}-${nr}`, forening_id: F, slag, beteckning: nr, laddning: false, avgift, avgift_per: 'manad', anteckning: null, skapad: tid(-700), skapad_av: 'p2', ...extra })
  m.db.platser = [
    ...Array.from({ length: 6 }, (_, i) => plats('garage', `G${i + 1}`, 650, i === 2 ? { anteckning: 'Lägre i tak, högst 1,9 meter.' } : {})),
    ...Array.from({ length: 14 }, (_, i) => plats('pplats', String(i + 1), i < 4 ? 450 : 350, { laddning: i < 4 })),
    ...Array.from({ length: 8 }, (_, i) => plats('forrad', String(i + 1).padStart(2, '0'), 120)),
  ]
  const vem = (platsId: string, lagenhet: string, namn: string, sedan: number, extra: Rad = {}): Rad => ({ id: `ih-${platsId}`, forening_id: F, plats_id: `pl-${platsId}`, lagenhet, namn, kontakt: null, fran: dag(sedan), till: null, momsklausul: null, skapad: tid(-650), skapad_av: 'p2', ...extra })
  m.db.platsinnehav = [
    vem('garage-G1', '1301', 'Lena Forsberg', -2210, { momsklausul: false }), vem('garage-G3', '1102', 'Ove Kjellberg', -1480, { momsklausul: false }), vem('garage-G4', '1204', 'Hanna Malm', -610, { momsklausul: true }),
    vem('garage-G5', '1401', 'Sara Winter', -61, { till: manadsslut, kontakt: 'sara.winter@exempel.se' }), vem('garage-G6', '1003', 'Birgitta Holm', -3100, { momsklausul: false }),
    vem('pplats-1', '1302', 'Petra Nyman', -420, { momsklausul: true }), vem('pplats-2', '1205', 'Tomas Berglund', -390, { momsklausul: true }), vem('pplats-3', '1001', 'Yusuf Demir', -210, { momsklausul: true }), vem('pplats-4', '1304', 'Klara Sund', -95, { momsklausul: true }),
    vem('pplats-5', '1002', 'Rolf Wester', -2900), vem('pplats-6', '1104', 'Johan Lund', -1300), vem('pplats-7', '1201', 'Ingrid Falk', -2100), vem('pplats-8', '1303', 'Mats Hedin', -800), vem('pplats-10', '1103', 'Emma Strand', -300), vem('pplats-11', '1402', 'Pia Ohlin', -1750),
    vem('pplats-12', '1004', 'Nils Åberg', -500), vem('pplats-13', '1202', 'Karl Ström', -1020), vem('pplats-14', '1403', 'Maja Rydén', -45),
    ...(['1101', '1003', '1204', '1303', '1402', '1002'] as const).map((l, i) => vem(`forrad-0${i + 1}`, l, ['Margareta Dahl', 'Birgitta Holm', 'Hanna Malm', 'Mats Hedin', 'Pia Ohlin', 'Rolf Wester'][i], -900 - i * 130)),
    { ...vem('garage-G2', '1404', 'Gunnar Dahl', -2600), id: 'ih-g2-forr', till: dag(-61) }, { ...vem('pplats-9', '1301', 'Lena Forsberg', -1900), id: 'ih-p9-forr', till: dag(-4) },
  ]
  const i = (id: string, slag: Slag, lagenhet: string, namn: string, sedan: number, extra: Rad = {}): Rad => ({ id, forening_id: F, slag, lagenhet, namn, kontakt: null, avisera_epost: null, laddning: false, onskemal: null, kodatum: dag(sedan), ordning: tid(sedan), kalla: 'formular', status: 'star', plats_id: null,
    erbjuden: null, erbjuden_av: null, svara_senast: null, skal: null, svarade: null, svar_via: null, antal_nej: 0, nej_platser: [], fran: null, avslutad: null, skapad: tid(sedan), skapad_av: null, andrad: tid(sedan), ...extra })
  m.db.platsko = [
    i('ko1', 'garage', '1103', 'Emma Strand', -760, { kontakt: 'emma.strand@exempel.se', status: 'ja', plats_id: 'pl-garage-G2', erbjuden: tid(-6), erbjuden_av: 'p2', svara_senast: dag(1), svarade: tid(-1), svar_via: 'lank' }),
    i('ko2', 'garage', '1303', 'Mats Hedin', -590, { kontakt: 'mats.hedin@exempel.se', onskemal: 'Helst nära porten.', status: 'erbjuden', plats_id: 'pl-garage-G5', erbjuden: tid(-3), erbjuden_av: 'p2', svara_senast: dag(4) }),
    i('ko3', 'garage', '1002', 'Rolf Wester', -430, { antal_nej: 1, nej_platser: ['pl-garage-G3'], kontakt: '070-000 00 12' }), i('ko4', 'garage', '1403', 'Maja Rydén', -40, { kontakt: 'maja.ryden@exempel.se' }),
    i('ko5', 'pplats', '1203', 'Karin Andersson', -120, { kontakt: 'karin.andersson@exempel.se' }), i('ko6', 'pplats', '1404', 'Olle Grip', -75, { laddning: true, onskemal: 'Vi köper en elbil i vår.' }), i('ko7', 'pplats', '1102', 'Ove Kjellberg', -20, { onskemal: 'En plats till, för sommarbilen.' }),
  ]
  m.db.platsregler = [{ forening_id: F, vid_nej: 'behall', svarsdagar: 7, oppen: true, andrad: tid(-300), regler: 'En plats av varje slag per lägenhet. Den som vill ha en till ställer sig sist i kön.\nPlatsen följer inte med när lägenheten säljs.\nPlatsen får inte lånas eller hyras ut utan att styrelsen har sagt ja.\nPå en p-plats ska det stå ett fordon som går att köra.' }]
  m.db.platslankar = [{ nyckel: PLATS_NYCKEL, ko_id: 'ko2' }]
}

/* ---------------------------------------------------------------- tabellerna */
const kollision = (m: Miljo, v: Rad) => m.db.platsinnehav.some((x) => x.plats_id === v.plats_id && x.id !== v.id && (!x.till || !v.fran || String(x.till) >= String(v.fran)) && (!v.till || !x.fran || String(x.fran) <= String(v.till)))
const arJag = (m: Miljo, pid: string | null, namn: unknown) => m.db.personer.some((p) => p.id === pid && lika(p.namn, namn))
function brist(m: Miljo, tabell: string, ny: Rad, gammal: Rad | null, pid: string | null): Svar | null {
  const { fel } = m, check = () => fel(`new row for relation "${tabell}" violates check constraint`, '23514')
  if (tabell === 'platser') {
    if (!text(ny.beteckning) || text(ny.beteckning).length > 12 || !(String(ny.slag) in SLAG)) return check()
    if (m.db.platser.some((x) => x.id !== ny.id && x.slag === ny.slag && lika(x.beteckning, ny.beteckning))) return fel('duplicate key value violates unique constraint "platser_beteckning"', '23505')
  }
  if (tabell === 'platsinnehav') {
    if (!text(ny.lagenhet) || !text(ny.namn) || (ny.fran && ny.till && String(ny.till) < String(ny.fran))) return check()
    const p = m.db.platser.find((x) => x.id === ny.plats_id)
    if (pid && arJag(m, pid, ny.namn) && (!gammal || !arJag(m, pid, gammal.namn)) && m.db.platsko.some((k) => k.slag === p?.slag && k.status === 'star' && !((k.nej_platser ?? []) as string[]).includes(String(p?.id)) && !arJag(m, pid, k.namn)))
      return fel('Andra står i kö till platsen, så du kan inte skriva in dig själv. Be en annan i styrelsen', '42501')
    if (kollision(m, ny)) return fel('Någon annan har platsen under den tiden. Skriv först in när den lämnas', '22023')
  }
  if (tabell === 'platsko') {
    if (!text(ny.lagenhet) || !text(ny.namn)) return check()
    if (String(ny.kodatum) > m.idag()) return fel('Ködatumet kan inte ligga framåt i tiden', '22023')
    if (!gammal && String(ny.kodatum) < m.idag() && arJag(m, pid, ny.namn)) return fel('Du kan inte ge dig själv ett tidigare ködatum. Be en annan i styrelsen', '42501')
    if (gammal) {
      if (ny.status !== gammal.status) {
        if (!((gammal.status === 'star' && ny.status === 'ute') || (gammal.status === 'ute' && ny.status === 'star'))) return fel('Det går inte att ändra så. Ta tillbaka erbjudandet först', '42501')
        ny.avslutad = ny.status === 'ute' ? m.idag() : null
      } else if (['klar', 'ute'].includes(String(gammal.status))) return fel('Den här raden är avslutad', '42501')
      if (ny.namn !== gammal.namn && arJag(m, pid, ny.namn) && !arJag(m, pid, gammal.namn)) return fel('Du kan inte sätta ditt eget namn på någon annans plats i kön. Be en annan i styrelsen', '42501')
      if (ny.kodatum !== gammal.kodatum && (arJag(m, pid, gammal.namn) || arJag(m, pid, ny.namn))) return fel('Du kan inte ändra ditt eget ködatum. Be en annan i styrelsen', '42501')
      if (ny.svara_senast !== gammal.svara_senast && (gammal.status !== 'erbjuden' || !ny.svara_senast || String(ny.svara_senast) < m.idag())) return fel('Välj en dag från och med i dag', '22023')
    }
  }
  if (tabell === 'platsregler' && (!(['behall', 'sist', 'ute'].includes(String(ny.vid_nej))) || Number(ny.svarsdagar) < 1 || Number(ny.svarsdagar) > 60)) return check()
  return null
}
const GRUND: Record<string, Rad> = {
  platser: { laddning: false, avgift: null, avgift_per: 'manad', anteckning: null }, platsinnehav: { kontakt: null, fran: null, till: null, momsklausul: null }, platsregler: { regler: null, vid_nej: 'behall', svarsdagar: 7, oppen: true },
  platsko: { kontakt: null, avisera_epost: null, laddning: false, onskemal: null, kalla: 'styrelsen', status: 'star', plats_id: null, erbjuden: null, erbjuden_av: null, svara_senast: null, skal: null, svarade: null, svar_via: null, antal_nej: 0, nej_platser: [], fran: null, avslutad: null },
}
export function platsInfoga(m: Miljo, tabell: string, in_: Rad, pid: string | null): Svar | Rad {
  const rad: Rad = { id: m.nyttId(), ...GRUND[tabell], ...(tabell === 'platsko' ? { kodatum: m.idag(), ordning: `${m.nu()}${String(m.db.platsko.length).padStart(5, '0')}` } : {}), ...in_, forening_id: m.forening, skapad: m.nu(), skapad_av: pid }
  const fel = brist(m, tabell, rad, null, pid)
  if (fel) return fel
  m.db[tabell].push(rad); m.logga(tabell, rad.id as string, 'insert', pid)
  return rad
}
export function platsAndra(m: Miljo, tabell: string, rader: Rad[], kropp: Rad, pid: string | null): Svar {
  for (const r of rader) {
    const ny = { ...r, ...kropp }, fel = brist(m, tabell, ny, r, pid)
    if (fel) return fel
    // Mejlen följer med när styrelsen rättar adressen de går till.
    if (tabell === 'platsko' && ny.kontakt !== r.kontakt && r.avisera_epost && r.avisera_epost === text(r.kontakt).toLowerCase()) ny.avisera_epost = EPOST.test(text(ny.kontakt)) ? text(ny.kontakt).toLowerCase() : null
    Object.assign(r, ny); m.logga(tabell, r.id as string, 'update', pid)
  }
  return m.ok(rader.map((r) => ({ id: r.id, forening_id: r.forening_id })))
}
export function platsTaBort(m: Miljo, tabell: string, rader: Rad[], pid: string | null): Svar {
  const bort = new Set(rader.map((r) => r.id))
  m.db[tabell] = m.db[tabell].filter((r) => !bort.has(r.id))
  if (tabell === 'platser') {
    m.db.platsinnehav = m.db.platsinnehav.filter((x) => !bort.has(x.plats_id))
    for (const k of m.db.platsko) if (bort.has(k.plats_id)) k.plats_id = null
  }
  for (const id of bort) m.logga(tabell, id as string, 'delete', pid)
  return m.ok(undefined, 204)
}

/* ---------------------------------------------------------------- funktionerna */
const oppnaErbjudandet: Rad = { plats_id: null, erbjuden: null, erbjuden_av: null, svara_senast: null, skal: null }
const iOrdning = (m: Miljo, slag: unknown) => m.db.platsko.filter((k) => k.slag === slag && AKTIV.includes(String(k.status))).sort((a, b) => String(a.kodatum).localeCompare(String(b.kodatum)) || String(a.ordning).localeCompare(String(b.ordning)) || String(a.id).localeCompare(String(b.id)))
function svara(m: Miljo, k: Rad, ja: unknown, via: string): Svar {
  if (k.status !== 'erbjuden') return m.fel('Det finns inget erbjudande att svara på', '22023')
  if (ja) { Object.assign(k, { status: 'ja', svarade: m.nu(), svar_via: via }); return m.ok(undefined, 204) }
  const vid = String(m.db.platsregler[0]?.vid_nej ?? 'behall')
  Object.assign(k, { nej_platser: [...((k.nej_platser ?? []) as string[]), k.plats_id], antal_nej: Number(k.antal_nej ?? 0) + 1, ...oppnaErbjudandet, svarade: m.nu(), svar_via: via, status: vid === 'ute' ? 'ute' : 'star', avslutad: vid === 'ute' ? m.idag() : null },
    vid === 'sist' ? { kodatum: m.idag(), ordning: `${m.nu()}99999` } : {})
  return m.ok(undefined, 204)
}
const nyckelFor = (m: Miljo, id: unknown) => {
  let l = m.db.platslankar.find((x) => x.ko_id === id)
  if (!l) m.db.platslankar.push((l = { nyckel: (m.nyttId() + m.nyttId()).replace(/-/g, ''), ko_id: id }))
  return l.nyckel as string
}

export const PLATSFUNKTIONER = new Set(['platskoer', 'stall_i_ko', 'min_koplats', 'svara_om_plats', 'lamna_platsko', 'andra_platsmejl', 'erbjud_plats', 'ta_tillbaka_erbjudande', 'skriv_in_platssvar', 'lamna_over_plats', 'platslank', 'lagg_in_platsrader'])
export function platsfunktion(m: Miljo, namn: string, a: Rad, pid: string | null): Svar {
  const { db, ok, fel, idag, nu } = m, r = db.platsregler[0]
  if (namn === 'platskoer' || namn === 'stall_i_ko') {
    if (!db.foreningar.some((f) => f.formular_nyckel === a.p_nyckel)) return fel('Sidan hittades inte. Länken kan vara felskriven eller gammal.', '22023')
    const slagen = [...new Set(db.platser.map((p) => p.slag as Slag))].sort((x, y) => Object.keys(SLAG).indexOf(x) - Object.keys(SLAG).indexOf(y))
    if (namn === 'platskoer') {
      return ok(r?.oppen === false ? { koer: [] } : { regler: r?.regler ?? null, vid_nej: r?.vid_nej ?? 'behall',
        koer: slagen.map((s) => ({ slag: s, platser: db.platser.filter((p) => p.slag === s).length, laddning: db.platser.some((p) => p.slag === s && p.laddning), ko: iOrdning(m, s).length })) })
    }
    if (r?.oppen === false || !slagen.includes(a.p_slag as Slag)) return fel('Det går inte att ställa sig i den kön här. Fråga styrelsen', '22023')
    if (!text(a.p_lagenhet) || !text(a.p_namn) || text(a.p_lagenhet).length > 60 || text(a.p_namn).length > 100 || text(a.p_kontakt).length > 200 || text(a.p_onskemal).length > 500)
      return fel(`Fyll i ${db.foreningar[0].typ === 'samfallighet' ? 'adress' : 'lägenhet'} och namn. Önskemålet får vara högst 500 tecken`, '22023')
    if (iOrdning(m, a.p_slag).some((k) => sammaLagenhet(String(k.lagenhet), text(a.p_lagenhet)) && String(k.namn).trim().toLowerCase() === text(a.p_namn).toLowerCase())) return fel('Du står redan i den här kön. Har du inte kvar länken kan styrelsen ge dig den', '23505')
    const kontakt = text(a.p_kontakt) || null, epost = kontakt && EPOST.test(kontakt) ? kontakt.toLowerCase() : null
    const rad = platsInfoga(m, 'platsko', { slag: a.p_slag, lagenhet: text(a.p_lagenhet), namn: text(a.p_namn), kontakt, avisera_epost: a.p_avisera ? epost : null, laddning: !!a.p_laddning && SLAG[a.p_slag as Slag].laddas, onskemal: text(a.p_onskemal) || null, kalla: 'formular' }, null) as Rad
    // Visningsläget skickar inga mejl.
    return ok([{ lank: nyckelFor(m, rad.id), nummer: iOrdning(m, a.p_slag).findIndex((k) => k.id === rad.id) + 1, mejlad: false }])
  }
  if (['min_koplats', 'svara_om_plats', 'lamna_platsko', 'andra_platsmejl'].includes(namn)) {
    const k = db.platsko.find((x) => x.id === db.platslankar.find((l) => l.nyckel === a.p_nyckel)?.ko_id)
    if (!k) return fel('Länken fungerar inte. Den kan vara felskriven, eller så har raden i kön tagits bort.', '22023')
    if (namn === 'svara_om_plats') {
      if (k.status === 'erbjuden' && String(k.svara_senast) < idag()) return fel('Svarstiden har gått ut. Hör av dig till styrelsen om du vill ha platsen', '22023')
      return svara(m, k, a.p_ja, 'lank')
    }
    if (namn === 'lamna_platsko') {
      if (k.status !== 'star' && k.status !== 'erbjuden') return fel('Du står inte i kön just nu', '22023')
      Object.assign(k, oppnaErbjudandet, { status: 'ute', avslutad: idag() })
      return ok(undefined, 204)
    }
    if (namn === 'andra_platsmejl') {
      const e = text(a.p_epost).toLowerCase() || null
      if (e && !EPOST.test(e)) return fel('Skriv hela e-postadressen, till exempel namn@exempel.se', '22023')
      if (e && k.avisera_epost && text(k.kontakt).toLowerCase() === k.avisera_epost) k.kontakt = e
      k.avisera_epost = e
      return ok(e)
    }
    const f = db.foreningar[0], p = db.platser.find((x) => x.id === k.plats_id), l = iOrdning(m, k.slag)
    const slutar = p ? db.platsinnehav.filter((x) => x.plats_id === p.id && x.till && String(x.till) >= idag()).map((x) => String(x.till)).sort().pop() : null
    return ok({ forening: f.namn, samfallighet: f.typ === 'samfallighet', formular: f.formular_bytt && String(k.skapad ?? k.kodatum) < String(f.formular_bytt) ? null : f.formular_nyckel, slag: k.slag, namn: k.namn, lagenhet: k.lagenhet, status: k.status, kodatum: k.kodatum, laddning: k.laddning, onskemal: k.onskemal,
      nummer: k.status === 'star' ? l.findIndex((x) => x.id === k.id) + 1 : null, antal: l.length, svara_senast: k.svara_senast, fran: k.fran, avslutad: k.avslutad, epost: k.avisera_epost,
      plats: p ? { beteckning: p.beteckning, laddning: p.laddning, avgift: p.avgift, avgift_per: p.avgift_per, ledig_fran: slutar ? plusDagar(slutar, 1) : null } : null, regler: r?.regler ?? null, vid_nej: r?.vid_nej ?? 'behall' })
  }
  if (namn === 'lagg_in_platsrader') {
    // Allt eller inget, som i databasen.
    if (!m.farSkriva(pid)) return fel('new row violates row-level security policy for table "platser"', '42501')
    const fore = { platser: [...db.platser], platsinnehav: [...db.platsinnehav] }, rader = (a.p_rader ?? []) as Rad[]
    for (const r of rader) {
      const p = platsInfoga(m, 'platser', { slag: a.p_slag, beteckning: text(r.beteckning), avgift: r.avgift ?? null }, pid)
      const v = 'status' in p ? p : text(r.lagenhet) ? platsInfoga(m, 'platsinnehav', { plats_id: (p as Rad).id, lagenhet: text(r.lagenhet), namn: text(r.namn), kontakt: text(r.kontakt) || null, fran: r.fran ?? null }, pid) : null
      if (v && 'status' in v) { Object.assign(db, fore); return v as Svar }
    }
    return ok(rader.length)
  }
  const k = db.platsko.find((x) => x.id === a.p_ko)
  if (!k || !m.farSkriva(pid)) return fel('Raden i kön finns inte', '42501')
  if (namn === 'platslank') return ok(nyckelFor(m, k.id))
  m.logga('platsko', k.id as string, 'update', pid)
  if (namn === 'erbjud_plats') {
    const p = db.platser.find((x) => x.id === a.p_plats), senast = text(a.p_senast), skal = text(a.p_skal)
    if (!p || p.slag !== k.slag) return fel('Platsen hör inte till den här kön', '22023')
    if (k.status !== 'star') return fel('Den boende har redan ett erbjudande eller står inte kvar i kön', '22023')
    if (!senast || senast < idag() || senast > plusDagar(idag(), 90)) return fel('Välj en svarsdag från i dag och högst 90 dagar framåt', '22023')
    if (db.platsinnehav.some((x) => x.plats_id === p.id && !x.till)) return fel('Platsen är upptagen. Skriv först in när den lämnas', '22023')
    if (db.platsko.some((x) => x.plats_id === p.id && ['erbjuden', 'ja'].includes(String(x.status)))) return fel('Platsen är redan erbjuden till någon annan', '22023')
    const forst = paTur(p as unknown as Plats, db.platsko.map(som)), forbi = !!forst && forst.id !== k.id
    if (forbi && arJag(m, pid, k.namn)) return fel('Du står inte först i kön och kan inte erbjuda dig själv platsen', '42501')
    if (forbi && skal.length < 5) return fel('Skriv varför platsen inte går till den som står först i kön', '22023')
    Object.assign(k, { status: 'erbjuden', plats_id: p.id, erbjuden: nu(), erbjuden_av: pid, svara_senast: senast, skal: forbi ? skal : null, svarade: null, svar_via: null })
    return ok(false)
  }
  if (namn === 'ta_tillbaka_erbjudande') {
    if (k.status !== 'erbjuden' && k.status !== 'ja') return fel('Det finns inget erbjudande att ta tillbaka', '22023')
    Object.assign(k, oppnaErbjudandet, { status: 'star', svarade: null, svar_via: null })
    return ok(false)
  }
  if (namn === 'skriv_in_platssvar') return svara(m, k, a.p_ja, 'styrelsen')
  if (k.status !== 'ja') return fel('Den boende har inte tackat ja än', '22023')
  if (!a.p_fran) return fel('Skriv från vilken dag platsen gäller', '22023')
  const svar = platsInfoga(m, 'platsinnehav', { plats_id: k.plats_id, lagenhet: k.lagenhet, namn: k.namn, kontakt: k.kontakt, fran: a.p_fran, momsklausul: a.p_momsklausul ?? null }, pid)
  if ('kropp' in svar) return svar as Svar
  Object.assign(k, { status: 'klar', fran: a.p_fran, avslutad: idag() })
  return ok(false)
}
