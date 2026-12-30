// Ansökningar om andrahand, ombyggnad och medlemskap. Räkningen och texterna, utan databas och utan skärm.
// Texterna påstår inget om lagen som inte alla föreningar har att följa. Det som skiljer står i stadgarna, och dit hänvisar de.
import { lgh } from './lgh.ts'

export type Slag = 'andrahand' | 'ombyggnad' | 'medlem'
export type Status = 'ny' | 'kompletteras' | 'beviljad' | 'nekad' | 'aterkallad'
export type Skal = 'arbete' | 'studier' | 'provbo' | 'utland' | 'svarsald' | 'annat'
export type Del = 'barande' | 'vatten' | 'el' | 'ventilation' | 'planlosning' | 'brand' | 'golv'
export type Ansokan = {
  id: string; slag: Slag; arendeId: string | null; lagenhet: string; sokande: string; kontakt: string | null; motpart: string | null
  skal: Skal | null; delar: Del[]; fran: string | null; till: string | null; beskrivning: string | null; underlagId: string | null; svarSenast: string | null
  kollat: string[]; status: Status; villkor: string | null; avgift: number | null; skalNej: string | null
  beslutDatum: string | null; beslutsform: 'mote' | 'mellan' | null; beslutAv: string | null
  besked: string | null; beskedLamnat: string | null; beskedVia: 'styrsam' | 'epost' | 'brev' | null
  avslutad: string | null; intygId: string | null; skapad: string
}
export type NyAnsokan = Pick<Ansokan, 'slag' | 'lagenhet' | 'sokande' | 'kontakt' | 'motpart' | 'skal' | 'delar' | 'fran' | 'till' | 'beskrivning' | 'svarSenast'>

export const SLAG: Record<Slag, { namn: string; lang: string; motpart: string; fran: string; till: string }> = {
  andrahand: { namn: 'Andrahand', lang: 'Hyra ut i andra hand', motpart: 'Den som ska hyra', fran: 'Från och med', till: 'Till och med' },
  ombyggnad: { namn: 'Ombyggnad', lang: 'Bygga om i lägenheten', motpart: 'Firman som gör arbetet', fran: 'Arbetet börjar', till: 'Arbetet är klart' },
  medlem: { namn: 'Ny medlem', lang: 'Medlemskap för den som köper', motpart: 'Den som säljer', fran: 'Tillträde', till: '' },
}
export const SKAL: Record<Skal, string> = {
  arbete: 'Arbete på annan ort', studier: 'Studier på annan ort', provbo: 'Provar att bo ihop med någon', utland: 'Längre vistelse utomlands', svarsald: 'Lägenheten är svår att sälja', annat: 'Annat skäl',
}
export const DELAR: Record<Del, { namn: string; hjalp: string }> = {
  vatten: { namn: 'Badrum, kök eller annat med vatten', hjalp: 'Golvbrunn, rör, tätskikt eller att flytta diskbänken.' },
  el: { namn: 'El', hjalp: 'Nya uttag, ny central eller golvvärme.' },
  barande: { namn: 'En vägg ska bort eller öppnas', hjalp: 'Väggen kan bära huset. Det behöver en konstruktör svara på.' },
  planlosning: { namn: 'Rummen får en ny indelning', hjalp: 'Till exempel ett nytt sovrum eller ett flyttat kök.' },
  ventilation: { namn: 'Ventilation eller köksfläkt', hjalp: 'Kanaler, ventiler eller en fläkt som kopplas till huset.' },
  golv: { namn: 'Nytt golv', hjalp: 'Ett hårt golv kan låta mer hos grannen under.' },
  brand: { namn: 'Lägenhetsdörren eller eldstaden', hjalp: 'Dörren mot trapphuset hindrar att en brand sprider sig.' },
}
const DELORDNING = Object.keys(DELAR) as Del[]
export const delarText = (d: Del[]) => DELORDNING.filter((x) => d.includes(x)).map((x) => DELAR[x].namn).join('. ')

/* ---------------------------------------------------------------- läget */
export const vantar = (a: Ansokan) => a.status === 'ny' || a.status === 'kompletteras'
export const beslutad = (a: Ansokan) => a.status === 'beviljad' || a.status === 'nekad'
// Beslutet är fattat men den som sökte har inte fått veta det.
export const utanBesked = (a: Ansokan) => beslutad(a) && !a.beskedLamnat
export const uthyrdNu = (a: Ansokan, idag: string) => a.slag === 'andrahand' && a.status === 'beviljad' && !a.avslutad && a.fran! <= idag && a.till! >= idag
// Beviljad och inte avslutad: en uthyrning som pågår, börjar snart eller har gått över tiden, eller ett arbete som inte är klart.
export const pagar = (a: Ansokan) => a.status === 'beviljad' && a.slag !== 'medlem' && !a.avslutad
export const overTiden = (a: Ansokan, idag: string) => pagar(a) && !!a.till && a.till < idag

const DYGN = 864e5
const tid = (iso: string) => Date.parse(iso + 'T12:00:00Z')
export const dagarMellan = (a: string, b: string) => Math.round((tid(b) - tid(a)) / DYGN)
// Hur stor del av tiden som har gått, från 0 till 1.
export const delGatt = (a: Ansokan, idag: string) => (!a.fran || !a.till ? 0 : Math.min(1, Math.max(0, dagarMellan(a.fran, idag) / Math.max(1, dagarMellan(a.fran, a.till)))))

// Hela månader mellan två datum, avrundat till närmaste. En uthyrning på mindre än en månad räknas som en.
export const manader = (fran: string, till: string) => Math.max(1, Math.round((dagarMellan(fran, till) + 1) / 30.4375))
export const manaderText = (n: number) => {
  const ar = Math.floor(n / 12), rest = n % 12
  const m = rest === 1 ? 'en månad' : `${rest} månader`
  return ar === 0 ? m : `${ar === 1 ? 'ett år' : `${ar} år`}${rest ? ` och ${m}` : ''}`
}
const samma = (a: string, b: string) => a.trim().toLowerCase().replace(/^0+/, '') === b.trim().toLowerCase().replace(/^0+/, '')

// Tidigare beviljade uthyrningar av samma lägenhet. Bara det som faktiskt har varit räknas: slutade den i förtid gäller den dagen.
export function tidigare(a: Pick<Ansokan, 'id' | 'lagenhet'>, alla: Ansokan[], idag: string): { antal: number; manader: number; sedan: string } | null {
  const l = alla.filter((x) => x.id !== a.id && x.slag === 'andrahand' && x.status === 'beviljad' && samma(x.lagenhet, a.lagenhet) && x.fran! < idag)
  if (!l.length) return null
  const slut = (x: Ansokan) => [x.till!, x.avslutad ?? x.till!, idag].sort()[0]
  return { antal: l.length, manader: l.reduce((n, x) => n + manader(x.fran!, slut(x)), 0), sedan: l.map((x) => x.fran!).sort()[0] }
}

/* ---------------------------------------------------------------- avgiften för andrahand */
// Prisbasbeloppet bestäms varje höst för nästa år. Ett år som inte står här räknas med det senaste, och det sägs.
const PRISBASBELOPP: Record<number, number> = { 2025: 58800, 2026: 59200, 2027: 59600 }
const SISTA_KANDA = Math.max(...Object.keys(PRISBASBELOPP).map(Number))
export type Avgift = { kr: number; ar: { ar: number; manader: number; kr: number }[]; antaget: boolean }
// Den högsta avgiften: tio procent av prisbasbeloppet om året, i förhållande till antalet kalendermånader.
export function hogstaAvgift(fran: string, till: string): Avgift {
  const ut = new Map<number, number>()
  let ar = Number(fran.slice(0, 4)), m = Number(fran.slice(5, 7))
  const slutAr = Number(till.slice(0, 4)), slutM = Number(till.slice(5, 7))
  while (ar < slutAr || (ar === slutAr && m <= slutM)) {
    ut.set(ar, (ut.get(ar) ?? 0) + 1)
    m++; if (m > 12) { m = 1; ar++ }
    if (ut.size > 20) break
  }
  const rader = [...ut].map(([a, n]) => ({ ar: a, manader: n, kr: Math.floor((PRISBASBELOPP[a] ?? PRISBASBELOPP[SISTA_KANDA]) * 0.1 * n / 12) }))
  return { kr: rader.reduce((s, r) => s + r.kr, 0), ar: rader, antaget: rader.some((r) => r.ar > SISTA_KANDA) }
}

/* ---------------------------------------------------------------- att kolla innan beslutet */
// Det den boende fyller i på formuläret.
export type Formularsansokan = { slag: 'andrahand' | 'ombyggnad'; skal?: Skal | null; motpart?: string; beskrivning?: string; fran: string; till?: string; delar?: Del[] }
export type Punkt = { id: string; text: string; hjalp?: string; fraga?: string }
// fraga är det medlemmen får frågan om, när punkten inte är avbockad och styrelsen ber om komplettering.
export function kolla(a: Pick<Ansokan, 'slag' | 'delar'>): Punkt[] {
  if (a.slag === 'andrahand') return [
    { id: 'skal', text: 'Skälet är begripligt', fraga: 'Berätta kort varför du vill hyra ut. Uppgifter om hälsa behövs inte.' },
    { id: 'tid', text: 'Tiden har en början och ett slut', fraga: 'Skriv från vilken dag och till vilken dag du vill hyra ut.' },
    { id: 'hyresgast', text: 'Det står vem som ska hyra', fraga: 'Skriv namnet på den som ska hyra.' },
    { id: 'na', text: 'Medlemmen går att nå under tiden', fraga: 'Skriv ett telefonnummer eller en e-postadress där vi når dig medan du hyr ut.' },
    { id: 'stadgar', text: 'Ni har läst vad stadgarna säger om andrahand', hjalp: 'Där står också om föreningen får ta ut en avgift.' },
  ]
  if (a.slag === 'medlem') return [
    { id: 'avtal', text: 'Överlåtelseavtalet är undertecknat av båda', hjalp: 'Lägenheten, priset och båda namnen ska stå där.', fraga: 'Skicka in överlåtelseavtalet, undertecknat av både säljare och köpare.' },
    { id: 'stadgar', text: 'Köparen uppfyller stadgarnas krav', hjalp: 'Samma krav för alla som köper.' },
    { id: 'ekonomi', text: 'Köparens ekonomi är kontrollerad på samma sätt som för andra', fraga: 'Skicka det underlag om ekonomin som föreningen ber alla köpare om.' },
    { id: 'skulder', text: 'Säljarens avgifter är betalda, eller så vet båda vad som är kvar' },
    { id: 'pant', text: 'Den som sköter lägenhetsförteckningen vet om överlåtelsen och pantsättningarna' },
  ]
  const d = a.delar, ut: Punkt[] = [{ id: 'beskrivning', text: 'Det går att förstå vad som ska göras', hjalp: 'En enkel ritning före och efter räcker långt.', fraga: 'Skicka en enkel ritning som visar hur det ser ut nu och hur det ska bli.' }]
  if (d.includes('barande') || d.includes('planlosning')) ut.push({ id: 'konstruktor', text: 'En konstruktör har svarat på om väggen bär', hjalp: 'Bär den behövs ritningar och en anmälan till kommunen innan arbetet börjar.', fraga: 'Skicka ett utlåtande från en konstruktör om väggen bär huset.' })
  if (d.includes('vatten')) ut.push({ id: 'vatrum', text: 'Firman har behörighet för våtrum', fraga: 'Skriv vilken firma som gör våtrummet och vilken behörighet den har.' })
  if (d.includes('el')) ut.push({ id: 'elfirma', text: 'Elfirman är registrerad hos Elsäkerhetsverket', hjalp: 'Det går att slå upp på Elsäkerhetsverkets webbplats.', fraga: 'Skriv vilken elfirma som gör arbetet.' })
  if (d.includes('ventilation')) ut.push({ id: 'ventilation', text: 'Husets ventilation påverkas inte', fraga: 'Berätta hur köksfläkten och ventilerna ska kopplas.' })
  if (d.includes('golv')) ut.push({ id: 'golv', text: 'Golvet får dämpning mot grannen under', fraga: 'Skriv vilket golv det blir och vilken dämpning som läggs under.' })
  if (d.includes('brand')) ut.push({ id: 'brand', text: 'Skyddet mot brand blir minst lika bra som i dag', fraga: 'Berätta vilken brandklass den nya dörren har, eller vad som görs med eldstaden.' })
  ut.push({ id: 'forsakring', text: 'Firman har ansvarsförsäkring', fraga: 'Skicka firmans bevis på ansvarsförsäkring.' })
  return ut
}
export const okollade = (a: Ansokan) => kolla(a).filter((p) => !a.kollat.includes(p.id))

// Meddelandet när styrelsen ber om mer: en fråga för varje punkt som inte är avbockad.
export function kompletteringstext(a: Ansokan): string {
  const f = okollade(a).map((p) => p.fraga).filter((x): x is string => !!x)
  return `Hej ${a.sokande.trim().split(/\s+/)[0]}.\n\nTack för din ansökan. Innan styrelsen kan bestämma behöver vi veta lite mer.${f.length ? `\n\n${f.map((x) => `– ${x}`).join('\n')}` : ''}\n\nSvara här, så tar vi upp ansökan så snart vi kan.`
}

// Förslag till villkor. Styrelsen ändrar texten som den vill innan beslutet sparas.
export function villkorsforslag(a: Pick<Ansokan, 'slag' | 'delar'>): string {
  if (a.slag === 'medlem') return ''
  if (a.slag === 'andrahand') return 'Tillståndet gäller bara den här tiden och den som står i ansökan.\nVill du hyra ut längre söker du på nytt i god tid.\nDu ansvarar som vanligt för avgiften och lägenheten, och berättar för den som hyr vilka regler som gäller i huset.'
  const d = a.delar, ut: string[] = []
  if (d.includes('barande')) ut.push('Arbetet görs enligt konstruktörens ritningar. Kommunen har fått den anmälan som behövs innan väggen rörs.')
  if (d.includes('vatten')) ut.push('Våtrummet görs av en firma med behörighet, och intyget lämnas till styrelsen.')
  if (d.includes('el')) ut.push('Elen görs av ett registrerat elinstallationsföretag.')
  if (d.includes('ventilation')) ut.push('Husets ventilation får inte ändras, och köksfläkten kopplas inte till husets frånluft.')
  if (d.includes('golv')) ut.push('Golvet läggs med dämpning mot grannen under.')
  if (d.includes('brand')) ut.push('Dörren mot trapphuset har minst samma brandklass som i dag.')
  if (d.includes('planlosning')) ut.push('En ritning över hur det blev lämnas till styrelsen.')
  ut.push('Firman har ansvarsförsäkring.', 'Arbete som låter görs på vardagar mellan klockan 8 och 17, och grannarna får veta det i god tid.')
  return ut.join('\n')
}

/* ---------------------------------------------------------------- beskedet */
const MAN = ['januari', 'februari', 'mars', 'april', 'maj', 'juni', 'juli', 'augusti', 'september', 'oktober', 'november', 'december']
export const dagOrd = (iso: string) => `${Number(iso.slice(8, 10))} ${MAN[Number(iso.slice(5, 7)) - 1]} ${iso.slice(0, 4)}`
const kr = (n: number) => `${n.toLocaleString('sv-SE').replace(/\s/g, ' ')} kronor`
const gemen = (t: string) => t.charAt(0).toLowerCase() + t.slice(1)
const punkt = (t: string) => (/[.!?]$/.test(t.trim()) ? t.trim() : `${t.trim()}.`)

export const vadText = (a: Pick<Ansokan, 'slag' | 'lagenhet'>) =>
  a.slag === 'andrahand' ? `att hyra ut ${lgh(a.lagenhet)} i andra hand` : a.slag === 'ombyggnad' ? `att bygga om i ${lgh(a.lagenhet)}` : `om medlemskap för ${lgh(a.lagenhet)}`

export function beskedstext(a: Ansokan, forening: string, namn: string): string {
  const ja = a.status === 'beviljad', ut: string[] = [`Hej ${a.sokande.trim().split(/\s+/)[0]}.`]
  ut.push(ja
    ? a.slag === 'medlem'
      ? `Styrelsen beslutade den ${dagOrd(a.beslutDatum!)} att bevilja din ansökan ${vadText(a)}. Välkommen till föreningen.${a.fran ? ` Tillträdet är ${dagOrd(a.fran)}.` : ''}`
      : `Styrelsen beslutade den ${dagOrd(a.beslutDatum!)} att bevilja din ansökan om ${vadText(a)}.${a.slag === 'andrahand' ? ` Tillståndet gäller från och med ${dagOrd(a.fran!)} till och med ${dagOrd(a.till!)}.${a.motpart ? ` Den som får hyra är ${a.motpart.trim()}.` : ''}` : ''}`
    : `Styrelsen beslutade den ${dagOrd(a.beslutDatum!)} att säga nej till din ansökan ${a.slag === 'medlem' ? '' : 'om '}${vadText(a)}.`)
  if (!ja) ut.push(`Skälet är: ${gemen(punkt(a.skalNej ?? ''))}`)
  if (ja && a.villkor?.trim()) ut.push(`${a.slag === 'medlem' ? 'Bra att veta' : 'Det här gäller'}:\n${a.villkor.trim().split(/\n+/).map((x) => `– ${punkt(x)}`).join('\n')}`)
  if (ja && a.slag === 'andrahand' && a.avgift) ut.push(`Föreningen tar ut en avgift på ${kr(a.avgift)} för hela tiden. Den betalas tillsammans med årsavgiften.`)
  if (ja && a.slag === 'ombyggnad') ut.push('Skriv till styrelsen när arbetet är klart, och lämna intygen då.')
  if (!ja) ut.push(a.slag === 'medlem'
    ? 'Tycker du att beslutet är fel kan du vända dig till hyresnämnden. Det finns en tidsgräns, så gör det snart. På hyresnämndens webbplats står hur du gör.'
    : 'Tycker du att beslutet är fel kan du vända dig till hyresnämnden, som kan ge tillståndet i stället för styrelsen. På hyresnämndens webbplats står hur du gör.')
  ut.push(`Vänliga hälsningar\n${namn}\nStyrelsen i ${forening}`)
  return ut.join('\n\n')
}

/* ---------------------------------------------------------------- rader på sidorna */
// En rad om tiden, till listan och till Idag.
export function periodText(a: Ansokan, idag: string): string {
  if (a.slag === 'medlem') return a.fran ? `Tillträde ${dagOrd(a.fran)}.` : ''
  if (a.slag === 'andrahand') {
    if (!a.fran || !a.till) return ''
    if (a.avslutad) return `Upphörde ${dagOrd(a.avslutad)}.`
    if (a.till < idag) return `Tiden gick ut ${dagOrd(a.till)}.`
    return a.fran > idag ? `Börjar ${dagOrd(a.fran)}, till och med ${dagOrd(a.till)}.` : `Till och med ${dagOrd(a.till)}.`
  }
  if (a.avslutad) return `Klart ${dagOrd(a.avslutad)}.`
  if (a.till) return a.till < idag ? `Skulle vara klart ${dagOrd(a.till)}.` : `Ska vara klart ${dagOrd(a.till)}.`
  return a.fran ? (a.fran > idag ? `Börjar ${dagOrd(a.fran)}.` : `Började ${dagOrd(a.fran)}.`) : ''
}
export const statusText = (a: Ansokan) =>
  a.status === 'ny' ? 'Ny' : a.status === 'kompletteras' ? 'Väntar på medlemmen' : a.status === 'beviljad' ? 'Beviljad' : a.status === 'nekad' ? 'Nekad' : 'Återkallad'

// Raden till styrelsens underlag inför mötet.
export const underlagsrad = (a: Ansokan) =>
  `${SLAG[a.slag].namn}, ${lgh(a.lagenhet)}: ${a.sokande}${a.slag === 'andrahand' && a.fran && a.till ? `, ${dagOrd(a.fran)} till ${dagOrd(a.till)}` : ''}${a.skal ? `. ${SKAL[a.skal]}` : ''}`

// Året i siffror, till underlaget för förvaltningsberättelsen.
export function aretsAnsokningar(l: Ansokan[], fran: string, till: string) {
  const i = (d: string | null) => !!d && d >= fran && d <= till
  const b = l.filter((a) => a.status === 'beviljad' && i(a.beslutDatum))
  return {
    andrahand: b.filter((a) => a.slag === 'andrahand').length, ombyggnad: b.filter((a) => a.slag === 'ombyggnad').length, medlemmar: b.filter((a) => a.slag === 'medlem').length,
    uthyrdaVidSlutet: l.filter((a) => a.slag === 'andrahand' && a.status === 'beviljad' && a.fran! <= till && a.till! >= till && !(a.avslutad && a.avslutad < till)).length,
    nej: l.filter((a) => a.status === 'nekad' && i(a.beslutDatum)).length,
  }
}
