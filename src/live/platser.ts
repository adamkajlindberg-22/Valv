// Platser och kö: p-platser, garage, förråd och annat som föreningen fördelar. Räkningen och texterna, utan databas och utan skärm.
// Kön räknas likadant här som i databasen: ködatumet först, sedan i den ordning de ställde sig.

export type Slag = 'pplats' | 'garage' | 'forrad' | 'cykel' | 'bat' | 'odling'
export type Plats = { id: string; slag: Slag; beteckning: string; laddning: boolean; avgift: number | null; avgiftPer: 'manad' | 'ar'; anteckning: string | null }
export type Innehav = { id: string; platsId: string; lagenhet: string; namn: string; kontakt: string | null; fran: string | null; till: string | null; momsklausul: boolean | null }
export type Kostatus = 'star' | 'erbjuden' | 'ja' | 'klar' | 'ute'
export type Kopost = {
  id: string; slag: Slag; lagenhet: string; namn: string; kontakt: string | null; harMejl: boolean; mejltill: string | null; laddning: boolean; onskemal: string | null; kodatum: string; ordning: string; kalla: 'styrelsen' | 'formular'
  status: Kostatus; platsId: string | null; erbjuden: string | null; svaraSenast: string | null; skal: string | null; svarade: string | null; svarVia: 'lank' | 'styrelsen' | null
  antalNej: number; nejPlatser: string[]; fran: string | null; avslutad: string | null
}
export type VidNej = 'behall' | 'sist' | 'ute'
export type Regler = { regler: string | null; vidNej: VidNej; svarsdagar: number; oppen: boolean }
export type Allt = { platser: Plats[]; innehav: Innehav[]; ko: Kopost[]; regler: Regler }
export const INGA_REGLER: Regler = { regler: null, vidNej: 'behall', svarsdagar: 7, oppen: true }

// namn står i rubriker, en i löpande text, flera när det gäller antal. nr är hur platsen heter med sin beteckning.
export const SLAG: Record<Slag, { namn: string; en: string; flera: string; nr: string; laddas: boolean }> = {
  pplats: { namn: 'P-platser', en: 'p-plats', flera: 'p-platser', nr: 'P-plats', laddas: true },
  garage: { namn: 'Garage', en: 'garageplats', flera: 'garageplatser', nr: 'Garageplats', laddas: true },
  forrad: { namn: 'Förråd', en: 'förråd', flera: 'förråd', nr: 'Förråd', laddas: false },
  cykel: { namn: 'MC och cykel', en: 'plats för mc eller cykel', flera: 'platser för mc och cykel', nr: 'Plats', laddas: false },
  bat: { namn: 'Båtplatser', en: 'båtplats', flera: 'båtplatser', nr: 'Båtplats', laddas: false },
  odling: { namn: 'Odlingslotter', en: 'odlingslott', flera: 'odlingslotter', nr: 'Odlingslott', laddas: false },
}
export const SLAGORDNING = Object.keys(SLAG) as Slag[]
export const VID_NEJ: Record<VidNej, { val: string; text: string }> = {
  behall: { val: 'Behåller sin plats i kön', text: 'Den som tackar nej behåller sin plats i kön.' },
  sist: { val: 'Hamnar sist i kön', text: 'Den som tackar nej hamnar sist i kön.' },
  ute: { val: 'Lämnar kön', text: 'Den som tackar nej lämnar kön.' },
}
export const platsnamn = (p: Pick<Plats, 'slag' | 'beteckning'>) => `${SLAG[p.slag].nr} ${p.beteckning}`
export const antalPlatser = (slag: Slag, n: number) => `${n} ${n === 1 ? SLAG[slag].en : SLAG[slag].flera}`

const DYGN = 864e5
const tid = (iso: string) => Date.parse(iso + 'T12:00:00Z')
export const plusDagar = (iso: string, n: number) => new Date(tid(iso) + n * DYGN).toISOString().slice(0, 10)
// Samma dag ett antal år senare. Från skottdagen blir det den sista februari, och inte den 1 mars.
export const plusAr = (iso: string, n: number) => {
  const [a, m, d] = iso.split('-').map(Number)
  return new Date(Date.UTC(a + n, m - 1, Math.min(d, new Date(Date.UTC(a + n, m, 0)).getUTCDate()))).toISOString().slice(0, 10)
}
const langdag = (iso: string) => new Date(tid(iso)).toLocaleDateString('sv-SE', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' })
export const krText = (n: number) => `${Math.round(n).toLocaleString('sv-SE').replace(/\u00a0|\u202f/g, ' ')} kronor`
export const avgiftText = (p: Pick<Plats, 'avgift' | 'avgiftPer'>) => (p.avgift == null ? '' : p.avgift === 0 ? 'Ingen avgift' : `${krText(p.avgift)} ${p.avgiftPer === 'ar' ? 'om året' : 'i månaden'}`)

/* ---------------------------------------------------------------- platserna */
export const iOrdning = (l: Plats[]) => [...l].sort((a, b) => SLAGORDNING.indexOf(a.slag) - SLAGORDNING.indexOf(b.slag) || a.beteckning.localeCompare(b.beteckning, 'sv', { numeric: true }))
export const har = (platsId: string, innehav: Innehav[], idag: string) => innehav.find((x) => x.platsId === platsId && (!x.fran || x.fran <= idag) && (!x.till || x.till >= idag)) ?? null
export const kommer = (platsId: string, innehav: Innehav[], idag: string) => kommandeInnehav(platsId, innehav, idag)[0] ?? null
export const kommandeInnehav = (platsId: string, innehav: Innehav[], idag: string) => innehav.filter((x) => x.platsId === platsId && !!x.fran && x.fran > idag).sort((a, b) => a.fran!.localeCompare(b.fran!))
export const tidigareInnehav = (platsId: string, innehav: Innehav[], idag: string) => innehav.filter((x) => x.platsId === platsId && !!x.till && x.till < idag).sort((a, b) => b.till!.localeCompare(a.till!))

export type Lage =
  | { typ: 'ledig' }
  | { typ: 'har'; vem: Innehav; nasta: Innehav | null }    // nasta: den som får platsen sedan
  | { typ: 'slutar'; vem: Innehav; till: string }          // upptagen nu, men blir ledig och är inte lovad till någon
  | { typ: 'erbjuden' | 'ja'; ko: Kopost; vem: Innehav | null }
  | { typ: 'kommer'; vem: Innehav }                        // ingen har den i dag, men någon tillträder snart
// Läget för en plats i dag. Ett erbjudande går före, för det är det styrelsen väntar på.
export function lage(p: Plats, a: Pick<Allt, 'innehav' | 'ko'>, idag: string): Lage {
  const vem = har(p.id, a.innehav, idag), ko = a.ko.find((k) => k.platsId === p.id && (k.status === 'erbjuden' || k.status === 'ja'))
  if (ko) return { typ: ko.status as 'erbjuden' | 'ja', ko, vem }
  const nasta = kommer(p.id, a.innehav, idag)
  if (vem) return vem.till && !nasta ? { typ: 'slutar', vem, till: vem.till } : { typ: 'har', vem, nasta }
  return nasta ? { typ: 'kommer', vem: nasta } : { typ: 'ledig' }
}
// Den som redan står i kön med samma namn och lägenhet.
export const redanIKo = (slag: Slag, d: Pick<Kopost, 'lagenhet' | 'namn'>, ko: Kopost[]) => kon(slag, ko).find((k) => sammaLagenhet(k.lagenhet, d.lagenhet) && k.namn.trim().toLowerCase() === d.namn.trim().toLowerCase()) ?? null
// Går att erbjuda nu: ledig, eller på väg att bli det, och inte lovad till någon.
export const gerErbjudas = (l: Lage) => l.typ === 'ledig' || l.typ === 'slutar'
export const ledigFran = (l: Lage) => (l.typ === 'slutar' ? plusDagar(l.till, 1) : null)

/* ---------------------------------------------------------------- kön */
export const iKo = (k: Kopost) => k.status === 'star' || k.status === 'erbjuden' || k.status === 'ja'
const koordning = (a: Kopost, b: Kopost) => a.kodatum.localeCompare(b.kodatum) || a.ordning.localeCompare(b.ordning) || a.id.localeCompare(b.id)
export const kon = (slag: Slag, ko: Kopost[]) => ko.filter((k) => k.slag === slag && iKo(k)).sort(koordning)
// Den som står på tur för just den här platsen. Den som redan har sagt nej till den hoppas över.
export const paTur = (p: Plats, ko: Kopost[]) => kon(p.slag, ko).find((k) => k.status === 'star' && !k.nejPlatser.includes(p.id)) ?? null
// Behöver styrelsen skriva varför? Ja, om någon annan står före.
export const gaForbi = (p: Plats, k: Kopost, ko: Kopost[]) => { const f = paTur(p, ko); return f ? f.id !== k.id : false }
export const svarstidUte = (k: Kopost, idag: string) => k.status === 'erbjuden' && !!k.svaraSenast && k.svaraSenast < idag
// Samma lägenhet, oavsett nollor framför.
const lika = (s: string) => s.trim().toLowerCase().replace(/^0+/, '')
export const sammaLagenhet = (a: string, b: string) => lika(a) === lika(b)
export const lagenhetensPlatser = (lagenhet: string, a: Allt, idag: string) => iOrdning(a.platser.filter((p) => { const v = har(p.id, a.innehav, idag); return !!v && sammaLagenhet(v.lagenhet, lagenhet) }))

/* ---------------------------------------------------------------- det som väntar på styrelsen */
export type Vantar = { typ: 'ja' | 'sent' | 'ledig'; plats: Plats; ko: Kopost }
export function vantarPaStyrelsen(a: Allt, idag: string): Vantar[] {
  const ut: Vantar[] = []
  for (const p of iOrdning(a.platser)) {
    const l = lage(p, a, idag)
    if (l.typ === 'ja') ut.push({ typ: 'ja', plats: p, ko: l.ko })
    else if (l.typ === 'erbjuden') { if (svarstidUte(l.ko, idag)) ut.push({ typ: 'sent', plats: p, ko: l.ko }) }
    else if (gerErbjudas(l)) { const k = paTur(p, a.ko); if (k && !ut.some((x) => x.typ === 'ledig' && x.ko.id === k.id)) ut.push({ typ: 'ledig', plats: p, ko: k }) }
  }
  const rang = { ja: 0, sent: 1, ledig: 2 }
  return ut.sort((x, y) => rang[x.typ] - rang[y.typ])
}

/* ---------------------------------------------------------------- pengarna och momsen */
export const perAr = (p: Plats) => (p.avgift ?? 0) * (p.avgiftPer === 'ar' ? 1 : 12)
export const intaktPerAr = (a: Pick<Allt, 'platser' | 'innehav'>, idag: string) => a.platser.reduce((s, p) => s + (har(p.id, a.innehav, idag) ? perAr(p) : 0), 0)
export const MOMSDAG = '2027-04-01'
export type Momslage = { ar: number; upptagna: number; med: Plats[]; utan: Plats[]; okollade: Plats[]; laggsPa: number; urAvgiften: number }
// Gäller p-platser och garage. Läggs momsen på avgiften betalar den som har platsen 25 procent till. Tas den ur avgiften blir en femtedel moms.
export function momslage(a: Pick<Allt, 'platser' | 'innehav'>, idag: string): Momslage | null {
  const l = iOrdning(a.platser.filter((p) => (p.slag === 'pplats' || p.slag === 'garage') && perAr(p) > 0))
  const med: Plats[] = [], utan: Plats[] = [], okollade: Plats[] = []
  for (const p of l) { const v = har(p.id, a.innehav, idag); if (v) (v.momsklausul === true ? med : v.momsklausul === false ? utan : okollade).push(p) }
  const upptagna = med.length + utan.length + okollade.length
  if (!upptagna) return null
  const ar = [...med, ...utan, ...okollade].reduce((s, p) => s + perAr(p), 0)
  return { ar, upptagna, med, utan, okollade, laggsPa: ar * .25, urAvgiften: ar * .2 }
}

/* ---------------------------------------------------------------- många på en gång */
// Från 1 till 24 med bokstaven G framför: G1, G2 och så vidare. Nollor framför behålls: 01 till 12 ger 01, 02.
export function nummerserie(framfor: string, fran: string, till: string): string[] | string {
  const a = Number(fran), b = Number(till)
  if (!/^\d{1,5}$/.test(fran.trim()) || !/^\d{1,5}$/.test(till.trim())) return 'Skriv numren med siffror, till exempel 1 och 24.'
  if (b < a) return 'Det sista numret ska vara högre än det första.'
  if (b - a >= 500) return 'Lägg in högst 500 platser åt gången.'
  const bredd = fran.trim().startsWith('0') ? fran.trim().length : 0
  const ut = Array.from({ length: b - a + 1 }, (_, i) => `${framfor.trim()}${String(a + i).padStart(bredd, '0')}`)
  return ut.some((x) => x.length > 12) ? 'Beteckningen får vara högst 12 tecken.' : ut
}

const celler = (text: string) => {
  const rader = text.replace(/\r/g, '').split('\n').filter((r) => r.trim())
  const tecken = rader.some((r) => r.includes('\t')) ? '\t' : rader.some((r) => r.includes(';')) ? ';' : ','
  return rader.map((r) => r.split(tecken).map((c) => c.trim().replace(/^"(.*)"$/, '$1').trim()))
}
// 2024-05-01, 1/5 2024, 1.5.2024 och 240501 blir samma dag.
export function tolkaDag(s: string): string | null {
  const t = s.trim()
  let m = /^(\d{4})-?(\d{2})-?(\d{2})$/.exec(t), d: [number, number, number] | null = null
  if (m) d = [+m[1], +m[2], +m[3]]
  else if ((m = /^(\d{2})(\d{2})(\d{2})$/.exec(t))) d = [2000 + +m[1], +m[2], +m[3]]
  else if ((m = /^(\d{1,2})[/.](\d{1,2})[ /.-]+(\d{4})$/.exec(t))) d = [+m[3], +m[2], +m[1]]
  if (!d) return null
  const x = new Date(Date.UTC(d[0], d[1] - 1, d[2]))
  return x.getUTCFullYear() === d[0] && x.getUTCMonth() === d[1] - 1 && x.getUTCDate() === d[2] ? x.toISOString().slice(0, 10) : null
}
const RUBRIKER: [string, RegExp][] = [
  ['kodatum', /^(k[öo]datum|i k[öo] sedan|datum|anm[äa]ld|sedan)/i], ['fran', /^(fr[åa]n|fr\.?o\.?m|startdatum|tilltr[äa]de|start)/i], ['avgift', /^(avgift|hyra|pris|kr|belopp)/i],
  ['beteckning', /^(plats|nr|nummer|p-?plats|garage|f[öo]rr[åa]d|beteckning)/i], ['lagenhet', /^(l[äa]genhet|lgh|fastighet|adress|hus)/i],
  ['namn', /^(namn|innehavare|hyresg[äa]st|medlem|boende)/i], ['kontakt', /^(kontakt|e-?post|mejl|mail|telefon|tel|mobil)/i],
]
type Falt = 'beteckning' | 'lagenhet' | 'namn' | 'kontakt' | 'kodatum' | 'fran' | 'avgift'
function kolumner(rader: string[][], annars: Falt[]): { falt: (Falt | null)[]; data: string[][]; rubriker: boolean } {
  const forsta = rader[0] ?? [], falt = forsta.map((c) => (RUBRIKER.find(([, r]) => r.test(c))?.[0] as Falt) ?? null)
  // En rubrikrad har minst två kända ord och inga siffror i sig.
  const rubriker = falt.filter(Boolean).length >= 2 && !forsta.some((c) => /\d/.test(c))
  return rubriker ? { falt: falt.map((f, i) => (f && falt.indexOf(f) === i ? f : null)), data: rader.slice(1), rubriker } : { falt: annars, data: rader, rubriker }
}
// Så många rader går att klistra in på en gång. Sidan säger till om det är fler, så att inget försvinner tyst.
export const MAX_RADER = 2000
export type Platsrad = { beteckning: string; lagenhet: string; namn: string; kontakt: string; fran: string | null; avgift: number | null; fel: string }
export type Korad = { lagenhet: string; namn: string; kontakt: string; kodatum: string | null; fel: string }
// Klistrat från Excel: plats, lägenhet, namn, kontakt, från och avgift. Står det rubriker överst styr de ordningen.
export function tolkaPlatser(text: string, finns: string[]): Platsrad[] {
  const { falt, data } = kolumner(celler(text), ['beteckning', 'lagenhet', 'namn', 'kontakt', 'fran', 'avgift'])
  const sedda = new Set(finns.map((x) => x.trim().toLowerCase()))
  return data.map((r) => {
    const v = (f: Falt) => { const i = falt.indexOf(f); return i < 0 ? '' : r[i] ?? '' }
    const kr = v('avgift').replace(/[^\d,.]/g, '').replace(/[,.]\d{1,2}$/, '').replace(/[,.]/g, '')
    const rad: Platsrad = { beteckning: v('beteckning'), lagenhet: v('lagenhet'), namn: v('namn'), kontakt: v('kontakt'), fran: v('fran') ? tolkaDag(v('fran')) : null, avgift: kr ? Number(kr) : null, fel: '' }
    const nyckel = rad.beteckning.toLowerCase()
    rad.fel = !rad.beteckning ? 'Platsens nummer saknas' : rad.beteckning.length > 12 ? 'Platsens nummer är för långt' : sedda.has(nyckel) ? 'Platsen finns redan'
      : (rad.lagenhet || rad.namn) && !(rad.lagenhet && rad.namn) ? 'Både lägenhet och namn behövs' : rad.lagenhet.length > 60 ? 'Lägenheten eller adressen är för lång' : v('fran') && !rad.fran ? 'Datumet går inte att läsa' : rad.avgift != null && rad.avgift > 100000 ? 'Avgiften är för hög' : ''
    if (nyckel) sedda.add(nyckel)
    return rad
  })
}
// Klistrat från Excel: lägenhet, namn, kontakt och ködatum. Saknas datumet får raderna dagens, i samma ordning som i listan.
export function tolkaKo(text: string, idag: string, finns: Pick<Kopost, 'lagenhet' | 'namn'>[] = []): Korad[] {
  const { falt, data } = kolumner(celler(text), ['lagenhet', 'namn', 'kontakt', 'kodatum'])
  const nyckel = (r: { lagenhet: string; namn: string }) => `${lika(r.lagenhet)}|${r.namn.trim().toLowerCase()}`, sedda = new Set(finns.map(nyckel)), har = new Set(sedda)
  return data.map((r) => {
    const v = (f: Falt) => { const i = falt.indexOf(f); return i < 0 ? '' : r[i] ?? '' }
    // Utan rubriker kan datumet stå på kontaktens plats.
    const flyttat = !v('kodatum') && !!tolkaDag(v('kontakt')), dag = flyttat ? v('kontakt') : v('kodatum')
    const rad: Korad = { lagenhet: v('lagenhet'), namn: v('namn'), kontakt: flyttat ? '' : v('kontakt'), kodatum: dag ? tolkaDag(dag) : null, fel: '' }
    rad.fel = !rad.lagenhet || !rad.namn ? 'Både lägenhet och namn behövs' : rad.lagenhet.length > 60 ? 'Lägenheten eller adressen är för lång' : dag && !rad.kodatum ? 'Datumet går inte att läsa' : rad.kodatum && rad.kodatum > idag ? 'Datumet är framåt i tiden' : ''
    if (!rad.fel && sedda.has(nyckel(rad))) rad.fel = har.has(nyckel(rad)) ? 'Står redan i kön' : 'Står två gånger i listan'
    if (!rad.fel) sedda.add(nyckel(rad))
    return rad
  })
}

/* ---------------------------------------------------------------- texterna till den boende */
const hej = (namn: string) => `Hej ${namn.trim().split(/\s+/)[0]}.`
const under = (vem: string, forening: string) => `Hälsningar\n${vem}\nStyrelsen i ${forening}`
export function erbjudandetext(k: Kopost, p: Plats, o: { fran: string | null; lank: string; forening: string; vem: string; vidNej: VidNej }): string {
  const avgift = avgiftText(p)
  return [hej(k.namn),
    `Styrelsen erbjuder dig ${platsnamn(p).charAt(0).toLowerCase() + platsnamn(p).slice(1)}${p.laddning ? ', som har laddare' : ''}.${avgift ? ` Avgiften är ${avgift.charAt(0).toLowerCase() + avgift.slice(1)}.` : ''}${o.fran ? ` Den blir ledig ${langdag(o.fran)}.` : ''}`,
    `Svara senast ${langdag(k.svaraSenast!)} med länken:\n${o.lank}`,
    VID_NEJ[o.vidNej].text, under(o.vem, o.forening)].join('\n\n')
}
export function platsbrev(v: Innehav, p: Plats, o: { forening: string; vem: string; regler: string | null }): string {
  const avgift = avgiftText(p)
  return [hej(v.namn),
    `Du har ${platsnamn(p).charAt(0).toLowerCase() + platsnamn(p).slice(1)}${v.fran ? ` från och med ${langdag(v.fran)}` : ''}.${avgift ? ` Avgiften är ${avgift.charAt(0).toLowerCase() + avgift.slice(1)}.` : ''}`,
    ...(o.regler?.trim() ? [`Det här gäller hos oss:\n${o.regler.trim()}`] : []),
    'Vill du lämna platsen säger du till styrelsen, så går den vidare till nästa i kön.', under(o.vem, o.forening)].join('\n\n')
}
// Till förvaltningsberättelsen: bara antalen.
export function platsmening(platser: Plats[]): string {
  const l = SLAGORDNING.map((s) => [s, platser.filter((p) => p.slag === s).length] as const).filter(([, n]) => n > 0).map(([s, n]) => antalPlatser(s, n))
  if (!l.length) return ''
  return `Föreningen har ${l.length === 1 ? l[0] : `${l.slice(0, -1).join(', ')} och ${l[l.length - 1]}`} att fördela.`
}
export const REGELFORSLAG = [
  'Bara den som bor i föreningen kan stå i kön och ha en plats.',
  'En plats per lägenhet. Den som vill ha en till ställer sig sist.',
  'Platsen följer inte med när lägenheten säljs.',
  'Platsen får inte hyras ut eller lånas ut utan att styrelsen har sagt ja.',
  'På en p-plats ska det stå ett fordon som går att köra.',
].join('\n')
