// Styrsams skydd mot bluffakturor. Brå beskrev 2026 att fakturabedrägerier och social manipulation är de vanligaste
// brotten mot bostadsrättsföreningar, och Ekobrottsmyndigheten fakturor för arbeten som aldrig har gjorts.
// Här finns det som går att räkna ut i appen: varningstecknen på en faktura och brevet som bestrider den.
// Spärrarna själva sitter i databasen, så att ingen kan klicka förbi dem.

export type Grund = 'avtal' | 'beslut' | 'bestallning' | 'okand'

export type FakturaForTecken = {
  id: string; leverantorId: string; leverantor: string; fakturanummer: string; belopp: number
  forfaller: string; inkom: string; status: string; grund: Grund | null
}
export type Tecken = { id: 'dubblett' | 'uppdelad' | 'register' | 'bradskande'; text: string }

const kr = (n: number) => n.toLocaleString('sv-SE', Number.isInteger(n) ? {} : { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' kr'
// En tidpunkt räknas som dagen i Sverige, så att en faktura som läggs in strax efter midnatt får rätt dag.
const svDag = (iso: string) => (iso.length > 10 ? new Date(iso).toLocaleDateString('sv-SE', { timeZone: 'Europe/Stockholm' }) : iso)
// Saknas en dag blir svaret NaN, och då jämförs ingenting.
const dagMellan = (a: string | null | undefined, b: string | null | undefined) =>
  !a || !b ? NaN : Math.round((Date.parse(svDag(b) + 'T12:00:00Z') - Date.parse(svDag(a) + 'T12:00:00Z')) / 864e5)

// Namn som bluffakturor ofta har: register, kataloger, annonser och domäner.
export const REGISTERNAMN = /regist|katalog|förteckning|forteckning|uppslag|annons|branschguide|företagsguide|foretagsguide|domän|doman|marknadsplats/i

// Samma regel som i databasen: fakturor från samma leverantör inom 30 dagar som var och en är minst 40 procent av
// attestgränsen räknas ihop. Fakturor enligt ett avtal räknas inte, eftersom löpande avgifter kommer så.
export const delAvStor = (f: Pick<FakturaForTecken, 'grund' | 'belopp'>, grans: number) =>
  f.grund !== 'avtal' && f.belopp <= grans && f.belopp >= grans * 0.4

export function varningstecken(f: FakturaForTecken, alla: FakturaForTecken[], grans: number): Tecken[] {
  const ut: Tecken[] = []
  const andra = alla.filter((x) => x.id !== f.id && x.leverantorId === f.leverantorId && x.status !== 'avvisad')

  const lika = andra.find((x) => x.belopp === f.belopp && Math.abs(dagMellan(x.inkom, f.inkom)) <= 90)
  if (lika) {
    ut.push({ id: 'dubblett', text: `Samma belopp från ${f.leverantor} finns redan, på faktura ${lika.fakturanummer}. Kontrollera att det inte är samma sak två gånger.` })
  }

  if (delAvStor(f, grans)) {
    const grupp = andra.filter((x) => delAvStor(x, grans) && ['att_attestera', 'attesterad'].includes(x.status) && Math.abs(dagMellan(x.inkom, f.inkom)) <= 30)
    const summa = f.belopp + grupp.reduce((s, x) => s + x.belopp, 0)
    if (grupp.length > 0 && summa > grans) {
      ut.push({ id: 'uppdelad', text: `${f.leverantor} har ${grupp.length + 1} fakturor inom 30 dagar på sammanlagt ${kr(summa)}, mer än attestgränsen ${kr(grans)}. Därför krävs två attester, som för en stor faktura.` })
    }
  }

  if (REGISTERNAMN.test(f.leverantor)) {
    ut.push({ id: 'register', text: 'Namnet låter som ett register, en katalog eller en annons. Bluffakturor ser ofta ut så. Ta reda på vem i styrelsen som har beställt det.' })
  }

  // Tiden räknas från dagen då fakturan lades in. En faktura enligt ett avtal till ett känt bankgiro har ofta legat
  // ett tag, och en varning där skulle lära styrelsen att titta förbi varningarna.
  const tid = dagMellan(f.inkom, f.forfaller), vantad = f.grund === 'avtal' && f.status !== 'sparrad'
  if (tid >= 0 && tid <= 7 && !vantad) {
    ut.push({ id: 'bradskande', text: `${tid === 0 ? 'Fakturan ska betalas samma dag som den kom.' : `Bara ${tid === 1 ? 'en dag' : `${tid} dagar`} att betala.`} Den som lurar vill ofta att det ska gå fort. Ta den tid ni behöver för att kontrollera fakturan.` })
  }
  return ut
}

// Vad den som tror att fakturan är falsk ska göra, i den ordning det är bråttom.
export const RAD_VID_BEDRAGERI: string[] = [
  'Betala inte fakturan.',
  'Har den redan betalats: ring er bank direkt och be dem stoppa eller återkalla betalningen. Ju förr ni ringer, desto större är chansen att få tillbaka pengarna.',
  'Skriv ut bestridandet och skicka det till avsändaren med brev eller e-post. Spara en kopia.',
  'Anmäl till polisen på polisen.se eller på telefon 114 14.',
  'Spara fakturan, kuvertet och alla mejl. De behövs för anmälan.',
  'Berätta för revisorn och resten av styrelsen.',
]

const skydda = (t: string) => t.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!)

// Ett brev som bestrider fakturan. Styrsam skickar det inte: styrelsen skriver ut det, skriver under och skickar.
export function bestridandeBrev(d: {
  forening: string; leverantor: string; fakturanummer: string; belopp: number; bankgiro: string; datum: string
}): string {
  return `<!doctype html><html lang="sv"><head><meta charset="utf-8"><title>Bestridande av faktura ${skydda(d.fakturanummer)}</title>
<style>body{font:12.5pt/1.55 Georgia,serif;max-width:38em;margin:3em auto;padding:0 1em;color:#111}h1{font-size:18pt;margin:1.6em 0 .6em}.liten{font-size:10.5pt;color:#444}.rad{margin-top:3.2em;border-top:1px solid #111;width:16em;padding-top:.3em}</style></head>
<body><p class="liten">${skydda(d.forening)}<br>${skydda(d.datum)}</p>
<p>Till ${skydda(d.leverantor)}</p>
<h1>Bestridande av faktura</h1>
<p>Faktura ${skydda(d.fakturanummer)} på ${skydda(kr(d.belopp))}, att betala till bankgiro ${skydda(d.bankgiro)}.</p>
<p>${skydda(d.forening)} bestrider fakturan i sin helhet. Föreningen känner inte till någon beställning eller något avtal som ger er rätt att ta betalt för det fakturan gäller. Fakturan kommer inte att betalas.</p>
<p>Menar ni att det finns en beställning, skicka en kopia av den skriftliga beställningen eller avtalet, med namnet på den som beställde och dagen det gjordes.</p>
<p>Skicka inga påminnelser. Föreningen bestrider hela beloppet.</p>
<p>För styrelsen i ${skydda(d.forening)}</p>
<p class="rad">Namnteckning</p>
<p class="rad">Namnförtydligande</p>
</body></html>`
}
