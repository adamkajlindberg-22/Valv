import type { Lan, Underhall } from './data'
import { intaktPerAr, type Allt as Platser } from './platser.ts'

/* Budgeten räknas i pengar in och pengar ut. Avskrivningar är inte med, eftersom de inte är utbetalningar.
   Till underhåll avsätts genomsnittet i underhållsplanen, så att alla år betalar lika mycket.
   Styrsam räknar på det som är inskrivet. Hur stor avgiften ska vara bestämmer styrelsen. */

export type Slag = 'arsavgifter' | 'hyror' | 'parkering' | 'ovrigt_in'
  | 'el' | 'varme' | 'vatten' | 'sopor' | 'skotsel' | 'tradgard' | 'hiss' | 'reparationer' | 'forsakring' | 'bredband' | 'forvaltning'
  | 'revision' | 'arvoden' | 'fastighetsavgift' | 'rantor' | 'amortering' | 'underhall' | 'ovrigt'
export type Budgetrad = { id: string; slag: Slag; namn: string | null; belopp: number; anteckning: string | null }
export type Budget = {
  id: string; ar: number; rader: Budgetrad[]; hojning: number; franManad: number
  utfall: Record<string, number>; utfallTill: string | null
  antagen: string | null; antagenAv: string | null; andrad: string; andradAv: string | null
}

export const SLAGNAMN: Record<Slag, string> = {
  arsavgifter: 'Årsavgifter', hyror: 'Hyror för lokaler', parkering: 'Parkering och garage', ovrigt_in: 'Övrigt som kommer in',
  el: 'El', varme: 'Värme', vatten: 'Vatten och avlopp', sopor: 'Sophämtning', skotsel: 'Städning och fastighetsskötsel', tradgard: 'Trädgård och snöröjning',
  hiss: 'Hiss', reparationer: 'Reparationer', forsakring: 'Försäkring', bredband: 'Bredband och tv', forvaltning: 'Ekonomisk förvaltning',
  revision: 'Revision och rådgivning', arvoden: 'Styrelsens arvoden', fastighetsavgift: 'Fastighetsavgift och skatt',
  rantor: 'Räntor på lånen', amortering: 'Amortering', underhall: 'Sparande till underhåll', ovrigt: 'Övrigt',
}
export const IN: Slag[] = ['arsavgifter', 'hyror', 'parkering', 'ovrigt_in']
export const UT: Slag[] = ['varme', 'el', 'vatten', 'sopor', 'skotsel', 'tradgard', 'hiss', 'reparationer', 'forsakring', 'bredband', 'forvaltning', 'revision', 'arvoden', 'fastighetsavgift', 'rantor', 'amortering', 'underhall', 'ovrigt']
// Det en leverantörs fakturor kan höra till. Räntor och amortering dras av banken och kommer inte som fakturor.
export const FAKTURASLAG = UT.filter((s) => s !== 'rantor' && s !== 'amortering')
export const arIn = (s: Slag) => IN.includes(s)
// Betalas ofta vid ett eller ett par tillfällen om året. De går inte att jämföra med en jämn takt förrän året är slut.
const KLUMP: Slag[] = ['forsakring', 'revision', 'arvoden', 'fastighetsavgift', 'underhall', 'reparationer', 'ovrigt', 'ovrigt_in']
export const radnamn = (r: { slag: Slag; namn: string | null }, sam = false) => r.namn?.trim() || (sam && r.slag === 'arsavgifter' ? 'Medlemmarnas avgifter' : SLAGNAMN[r.slag])

/* ---------------------------------------------------------------- räkenskapsåret */
const tva = (n: number) => String(n).padStart(2, '0')
const sistaDagen = (ar: number, manad: number) => new Date(Date.UTC(ar, manad, 0)).getUTCDate()
export type Period = { fran: string; till: string }
// start är månaden räkenskapsåret börjar, 1 för januari.
export function period(ar: number, start: number): Period {
  const slutAr = start === 1 ? ar : ar + 1, slutManad = start === 1 ? 12 : start - 1
  return { fran: `${ar}-${tva(start)}-01`, till: `${slutAr}-${tva(slutManad)}-${tva(sistaDagen(slutAr, slutManad))}` }
}
export const arsnamn = (ar: number, start: number) => (start === 1 ? String(ar) : `${ar}/${ar + 1}`)
export const arNu = (idag: string, start: number) => Number(idag.slice(0, 4)) - (Number(idag.slice(5, 7)) < start ? 1 : 0)
const dygn = (iso: string) => Date.parse(iso + 'T00:00:00Z') / 864e5
// Hur stor del av året som har gått till och med en dag, från 0 till 1.
export function andelAvAret(till: string, p: Period): number {
  const hela = dygn(p.till) - dygn(p.fran) + 1
  return Math.min(1, Math.max(0, (dygn(till) - dygn(p.fran) + 1) / hela))
}

/* ---------------------------------------------------------------- budgeten */
export type Resultat = {
  avgifter: number; hojningKr: number; ovrigtIn: number; in: number; ut: number; over: number
  behov: number | null          // så många procent avgiften behöver ändras för att det ska gå jämnt ut
  drift: number                 // allt som betalas ut utom amortering och sparande till underhåll
  kvarTillHuset: number         // det som blir över till amortering och underhåll
}
const summa = (r: Budgetrad[], med: (s: Slag) => boolean) => r.filter((x) => med(x.slag)).reduce((s, x) => s + x.belopp, 0)
export const delAvAret = (franManad: number) => (13 - franManad) / 12
export function rakna(rader: Budgetrad[], hojning: number, franManad: number): Resultat {
  const avgifter = summa(rader, (s) => s === 'arsavgifter'), ovrigtIn = summa(rader, (s) => arIn(s) && s !== 'arsavgifter'), ut = summa(rader, (s) => !arIn(s))
  const del = delAvAret(franManad)
  const hojningKr = Math.round(avgifter * hojning / 100 * del)
  const inn = avgifter + hojningKr + ovrigtIn
  const tillHuset = summa(rader, (s) => s === 'amortering' || s === 'underhall')
  return {
    avgifter, hojningKr, ovrigtIn, in: inn, ut, over: inn - ut, drift: ut - tillHuset, kvarTillHuset: inn - (ut - tillHuset),
    behov: avgifter > 0 ? (ut - avgifter - ovrigtIn) / (avgifter * del) * 100 : null,
  }
}
// Höjningen som räcker, avrundad uppåt till en halv procent.
export const rackerMed = (behov: number) => Math.ceil(behov * 2 - 1e-9) / 2

// Var hundralapp av det som betalas ut. Delarna är hela kronor och blir alltid hundra tillsammans.
export type Del = { id: string; namn: string; belopp: number; kronor: number }
export function hundralapp(rader: Budgetrad[], minst = 0, sam = false): Del[] {
  const ut = rader.filter((r) => !arIn(r.slag) && r.belopp > 0).sort((a, b) => b.belopp - a.belopp)
  const hela = ut.reduce((s, r) => s + r.belopp, 0)
  if (hela <= 0) return []
  const exakt = ut.map((r) => ({ id: r.id, namn: radnamn(r, sam), belopp: r.belopp, kvot: r.belopp / hela * 100 }))
  const stora = exakt.filter((x) => x.kvot >= minst), sma = exakt.filter((x) => x.kvot < minst)
  if (sma.length > 0) stora.push(sma.length === 1 ? sma[0] : { id: 'annat', namn: 'Annat', belopp: sma.reduce((s, x) => s + x.belopp, 0), kvot: sma.reduce((s, x) => s + x.kvot, 0) })
  const golv = stora.map((x) => Math.floor(x.kvot))
  let kvar = 100 - golv.reduce((s, n) => s + n, 0)
  for (const i of stora.map((x, i) => [x.kvot - Math.floor(x.kvot), i] as const).sort((a, b) => b[0] - a[0]).map(([, i]) => i)) { if (kvar <= 0) break; golv[i]++; kvar-- }
  return stora.map((x, i) => ({ id: x.id, namn: x.namn, belopp: x.belopp, kronor: golv[i] }))
}

/* ---------------------------------------------------------------- lånen */
export const arsranta = (lan: Lan[]) => Math.round(lan.reduce((s, l) => s + l.belopp * (l.ranta ?? 0) / 100, 0))
export const arsamortering = (lan: Lan[]) => lan.reduce((s, l) => s + (l.amortering ?? 0), 0)
// Vad en högre ränta kostar under budgetåret. Bara lån som är rörliga eller ska bindas om under året påverkas,
// och ett lån som binds om mitt i året bara från den dagen.
export function hogreRanta(lan: Lan[], enheter: number, p: Period): { kostnad: number; berorda: Lan[]; skuld: number } {
  let kostnad = 0
  const berorda = lan.filter((l) => !l.bundenTill || l.bundenTill <= p.till)
  for (const l of berorda) {
    const del = !l.bundenTill || l.bundenTill < p.fran ? 1 : 1 - andelAvAret(l.bundenTill, p)
    kostnad += l.belopp * enheter / 100 * del
  }
  return { kostnad: Math.round(kostnad), berorda, skuld: berorda.reduce((s, l) => s + l.belopp, 0) }
}

/* ---------------------------------------------------------------- underhållet */
export function tioArsUnderhall(l: Underhall[], ar: number): { summa: number; perAr: number; antal: number; utanKostnad: number; iAr: number } {
  const med = l.filter((u) => !u.klar && u.ar != null && u.ar < ar + 10)
  const summan = med.reduce((s, u) => s + (u.kostnad ?? 0), 0)
  return { summa: summan, perAr: Math.round(summan / 10), antal: med.length, utanKostnad: med.filter((u) => u.kostnad == null).length, iAr: med.filter((u) => u.ar! <= ar).reduce((s, u) => s + (u.kostnad ?? 0), 0) }
}

/* ---------------------------------------------------------------- fakturorna */
export type Kostnad = { leverantorId: string; belopp: number; datum: string }
export type Firma = { id: string; namn: string; kostnadsslag: Slag | null }
// En gissning ur namnet, tills styrelsen har valt själv. Hellre inget svar än ett fel.
export function gissaSlag(namn: string): Slag | null {
  const t = namn.toLowerCase()
  const regler: [RegExp, Slag][] = [
    [/fjärrvärme|värme|energi/, 'varme'], [/\bva\b|vatten(?!fall)|avlopp/, 'vatten'], [/avfall|renhållning|återvinning|sophämt/, 'sopor'],
    [/hiss/, 'hiss'], [/trädgård|snö|plogning/, 'tradgard'], [/städ|fastighetsserv|fastighetssköt/, 'skotsel'], [/försäkring/, 'forsakring'],
    [/bredband|fiber|kabel-?tv|fastighetsnät/, 'bredband'], [/elinstallation|elektri|\bvvs\b|\brör|bygg|måler|\blås|\btak|plåt|glas/, 'reparationer'],
    [/elnät|elhandel|\bel ab\b/, 'el'], [/revis|advokat|jurist/, 'revision'], [/förvaltning|redovisning|ekonomi/, 'forvaltning'],
  ]
  return regler.find(([r]) => r.test(t))?.[1] ?? null
}
export const slagFor = (f: Firma) => f.kostnadsslag ?? gissaSlag(f.namn)
export function summaPerSlag(k: Kostnad[], firmor: Firma[], fran: string, till: string): { per: Map<Slag, { belopp: number; antal: number }>; osorterat: number } {
  const slag = new Map(firmor.map((f) => [f.id, slagFor(f)]))
  const per = new Map<Slag, { belopp: number; antal: number }>()
  let osorterat = 0
  for (const x of k) {
    if (x.datum < fran || x.datum > till) continue
    const s = slag.get(x.leverantorId)
    if (!s) { osorterat += x.belopp; continue }
    const nu = per.get(s) ?? { belopp: 0, antal: 0 }
    per.set(s, { belopp: nu.belopp + x.belopp, antal: nu.antal + 1 })
  }
  for (const [s, v] of per) per.set(s, { belopp: Math.round(v.belopp), antal: v.antal })
  return { per, osorterat: Math.round(osorterat) }
}

/* ---------------------------------------------------------------- förslaget till ett nytt år */
export type Grund = { forra: Budget | null; lan: Lan[]; underhall: Underhall[]; kostnader: Kostnad[]; firmor: Firma[]; idag: string; start: number; platser?: Pick<Platser, 'platser' | 'innehav'> | null }
const tusental = (n: number) => Math.round(n / 1000) * 1000
const kr = (n: number) => `${Math.round(n).toLocaleString('sv-SE')}\u00a0kr`.replace(/\u202f/g, '\u00a0')
export type Tips = { belopp: number; text: string }

// Det Styrsam vet om en rad: förra årets budget, utfallet, lånen, underhållsplanen och fakturorna.
export function tips(slag: Slag, ar: number, g: Grund): Tips[] {
  const ut: Tips[] = []
  if (slag === 'rantor' && g.lan.length > 0) {
    const utan = g.lan.filter((l) => l.ranta == null).length
    ut.push({ belopp: arsranta(g.lan), text: `Lånen kostar ${kr(arsranta(g.lan))} om året med dagens skuld och ränta${utan ? `. ${utan === 1 ? 'Ett lån' : `${utan} lån`} saknar ränta och är inte med` : ''}.` })
  }
  const platsintakt = slag === 'parkering' && g.platser ? intaktPerAr(g.platser, g.idag) : 0
  if (platsintakt > 0) ut.push({ belopp: platsintakt, text: `Avgifterna under Platser och kö ger ${kr(platsintakt)} om året.` })
  if (slag === 'amortering' && arsamortering(g.lan) > 0) ut.push({ belopp: arsamortering(g.lan), text: `Ni amorterar ${kr(arsamortering(g.lan))} om året enligt Föreningens lån.` })
  if (slag === 'underhall') {
    const u = tioArsUnderhall(g.underhall, ar)
    if (u.summa > 0) ut.push({ belopp: tusental(u.perAr), text: `Underhållsplanen har arbeten för ${kr(u.summa)} de närmaste tio åren. Det är ${kr(tusental(u.perAr))} om året${u.utanKostnad ? `, och ${u.utanKostnad === 1 ? 'ett arbete' : `${u.utanKostnad} arbeten`} saknar kostnad` : ''}.` })
  }
  const f = g.forra
  const rader = f?.rader.filter((r) => r.slag === slag && !r.namn) ?? []
  if (f && rader.length > 0) {
    const namn = arsnamn(f.ar, g.start)
    if (slag === 'arsavgifter') {
      // Nästa år börjar med avgiften som gäller sedan förra höjningen, för hela året.
      const efter = Math.round(rader.reduce((s, r) => s + r.belopp, 0) * (1 + f.hojning / 100))
      ut.push({ belopp: efter, text: `Med dagens avgift får ni in ${kr(efter)} på ett år, enligt budgeten för ${namn}.` })
    } else {
      const budget = rader.reduce((s, r) => s + r.belopp, 0), utfall = rader.reduce((s, r) => s + (f.utfall[r.id] ?? 0), 0)
      const andel = f.utfallTill ? andelAvAret(f.utfallTill, period(f.ar, g.start)) : 0
      if (utfall > 0 && andel >= 0.999) ut.push({ belopp: tusental(utfall), text: `Under ${namn} blev det ${kr(utfall)}. Budgeten var ${kr(budget)}.` })
      else if (utfall > 0 && andel >= 0.45 && !KLUMP.includes(slag)) {
        const takt = tusental(utfall / andel)
        ut.push({ belopp: takt, text: Math.abs(takt - budget) <= budget * 0.01 ? `Budgeten för ${namn} är ${kr(budget)}, och så ser det ut att bli.` : `Budgeten för ${namn} är ${kr(budget)}. I samma takt som hittills blir det ${kr(takt)}.` })
      } else if (utfall > budget) ut.push({ belopp: tusental(utfall), text: `Hittills under ${namn} har det blivit ${kr(utfall)}. Budgeten är ${kr(budget)}.` })
      else ut.push({ belopp: budget, text: `Budgeten för ${namn} är ${kr(budget)}.` })
    }
  }
  if (ut.length === 0 && !arIn(slag)) {
    const fran = new Date(Date.parse(g.idag + 'T12:00:00Z') - 364 * 864e5).toISOString().slice(0, 10)
    const s = summaPerSlag(g.kostnader, g.firmor, fran, g.idag).per.get(slag)
    if (s) ut.push({ belopp: tusental(s.belopp), text: `Fakturor i Styrsam de senaste tolv månaderna: ${kr(s.belopp)}.` })
  }
  return ut
}
// Räcker fakturorna i Styrsam bakåt nästan ett helt år? Annars är de för få för att fylla i en budget med.
export const helaAret = (g: Grund) => g.kostnader.some((k) => k.datum <= new Date(Date.parse(g.idag + 'T12:00:00Z') - 330 * 864e5).toISOString().slice(0, 10))

export function forslag(ar: number, g: Grund): Budgetrad[] {
  const rader: Budgetrad[] = []
  for (const slag of [...IN, ...UT]) {
    const egna = g.forra?.rader.filter((r) => r.slag === slag && r.namn) ?? []
    const t = tips(slag, ar, g)[0]
    const urFakturor = !!t && !g.forra && !['rantor', 'amortering', 'underhall', 'parkering'].includes(slag)
    rader.push({ id: slag, slag, namn: null, belopp: t && (!urFakturor || helaAret(g)) ? t.belopp : 0, anteckning: null })
    // Rader som styrelsen själv har döpt följer med från förra året.
    for (const r of egna) rader.push({ id: r.id, slag, namn: r.namn, belopp: r.belopp, anteckning: null })
  }
  return rader
}

/* ---------------------------------------------------------------- uppföljningen */
export type Lage = 'takt' | 'mer' | 'mindre'
// Den sista dagen i förra månaden, som en resultatrapport brukar gälla till.
export const manadenFore = (idag: string) => new Date(Date.UTC(Number(idag.slice(0, 4)), Number(idag.slice(5, 7)) - 1, 0)).toISOString().slice(0, 10)
// Året är slut, men siffrorna för hela året är inte inskrivna. De kommer från förvaltaren en tid efter årsskiftet.
export const saknarHelaAret = (b: Budget, idag: string, start: number) => {
  const p = period(b.ar, start)
  return !!b.antagen && idag > p.till && (!b.utfallTill || b.utfallTill < p.till)
}
// Förra årets siffror efterfrågas under det nya årets första sex månader. Sedan är årsredovisningen klar.
export const fragaOmForra = (forra: Budget | null, ar: number, idag: string, start: number) =>
  !!forra && saknarHelaAret(forra, idag, start) && idag >= period(ar, start).fran && andelAvAret(idag, period(ar, start)) <= 0.5
// Det finns siffror att skriva in först när årets första månad är slut.
export const harSiffror = (b: Budget, idag: string, start: number) => manadenFore(idag) >= period(b.ar, start).fran

export type Uppfoljning = { rad: Budgetrad; budget: number; utfall: number; andel: number; vantat: number; skillnad: number; lage: Lage }
// Jämför med en jämn takt över året, utom det som betalas i klump: det sticker ut först när hela årets belopp är passerat.
// En liten skillnad räknas som i takt: under tio procent av raden eller 5 000 kronor.
export function folj(b: Budget, start: number): { andel: number; rader: Uppfoljning[]; inn: number; ut: number } | null {
  if (!b.utfallTill || Object.keys(b.utfall).length === 0) return null
  const andel = andelAvAret(b.utfallTill, period(b.ar, start))
  const r = rakna(b.rader, b.hojning, b.franManad)
  const rader = b.rader.filter((x) => b.utfall[x.id] != null).map((rad) => {
    const budget = rad.slag === 'arsavgifter' && r.avgifter > 0 ? Math.round(rad.belopp + r.hojningKr * rad.belopp / r.avgifter) : rad.belopp
    const utfall = b.utfall[rad.id], jamnt = Math.round(budget * andel)
    const vantat = KLUMP.includes(rad.slag) && andel < 0.999 ? Math.min(budget, utfall) : jamnt
    const skillnad = utfall - vantat
    return { rad, budget, utfall, andel: budget > 0 ? utfall / budget : 0, vantat, skillnad, lage: (Math.abs(skillnad) <= Math.max(5000, budget * 0.1) ? 'takt' : skillnad > 0 ? 'mer' : 'mindre') as Lage }
  })
  return { andel, rader, inn: rader.filter((x) => arIn(x.rad.slag)).reduce((s, x) => s + x.utfall, 0), ut: rader.filter((x) => !arIn(x.rad.slag)).reduce((s, x) => s + x.utfall, 0) }
}
