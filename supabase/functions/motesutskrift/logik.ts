// Det som inte behöver nätet: hur utskriften blir text med klockslag, vad språkmodellen får veta om mötet,
// och hur dess svar görs om till ett förslag som går att använda som protokoll.
// Filen används av funktionen motesutskrift och prövas av scripts/utskrift.test.mjs.

export type Segment = { start: number; text: string }
export type ForslagBeslut = { text: string }
export type ForslagPunkt = { rubrik: string; text: string; beslut: ForslagBeslut[] }
export type Forslag = { punkter: ForslagPunkt[]; oklart: string[] }

const tvaSiffror = (n: number) => String(n).padStart(2, '0')

// Klockslaget för en tidpunkt i inspelningen, i svensk tid, som 18.05.
export function klockslag(startad: Date, sekunder: number): string {
  const t = new Date(startad.getTime() + Math.max(0, sekunder) * 1000)
  const delar = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Stockholm', hour: '2-digit', minute: '2-digit' }).formatToParts(t)
  const h = delar.find((d) => d.type === 'hour')?.value ?? '00'
  const m = delar.find((d) => d.type === 'minute')?.value ?? '00'
  return `${h}.${m}`
}

// En del av inspelningen som text. Varje stycke börjar med klockslaget, och samma minut skrivs bara en gång.
export function textMedKlockslag(segment: Segment[], startad: Date, delensStart: number): string {
  const rader: string[] = []
  let forra = ''
  for (const s of segment) {
    const text = s.text.replace(/\s+/g, ' ').trim()
    if (!text) continue
    const k = klockslag(startad, delensStart + s.start)
    if (k !== forra) { rader.push(`[${k}] ${text}`); forra = k }
    else rader[rader.length - 1] += ` ${text}`
  }
  return rader.join('\n')
}

// Svaret från taltjänsten. Med verbose_json kommer stycken med tider; annars bara texten.
export function lasUtskrift(svar: unknown, startad: Date, delensStart: number): string {
  if (!svar || typeof svar !== 'object') return ''
  const s = svar as { text?: unknown; segments?: unknown }
  if (Array.isArray(s.segments) && s.segments.length > 0) {
    const segment = s.segments
      .filter((x): x is { start: number; text: string } => !!x && typeof (x as { text?: unknown }).text === 'string')
      .map((x) => ({ start: Number(x.start) || 0, text: x.text }))
    const text = textMedKlockslag(segment, startad, delensStart)
    if (text) return text
  }
  const ren = typeof s.text === 'string' ? s.text.replace(/\s+/g, ' ').trim() : ''
  return ren ? `[${klockslag(startad, delensStart)}] ${ren}` : ''
}

export type MotetForSprakmodellen = {
  // brf eller samfallighet. Samfälligheter har andra ord och andra lagar än bostadsrättsföreningar.
  typ: string; forening: string; datum: string; plats: string; dagordning: string[]; styrelsen: string[]; utskrift: string
}

export const instruktion = (typ: string) => [
  `Du skriver ett förslag till protokoll från ett styrelsemöte i en svensk ${typ === 'samfallighet' ? 'samfällighetsförening' : 'bostadsrättsförening'}.`,
  'Du får dagordningen, vilka som sitter i styrelsen och en maskinell utskrift av vad som sades.',
  'Skriv på svenska, i protokollets vanliga form: kort, sakligt och i tredje person, till exempel "Kassören redogjorde för" och "Styrelsen diskuterade".',
  'Följ dagordningen. Ge varje punkt på dagordningen en egen punkt i samma ordning och med samma rubrik.',
  'Lägg bara till en punkt om mötet tydligt tog upp något som inte står på dagordningen, och lägg den före punkten om övriga frågor eller sist.',
  'Skriv bara det som faktiskt sades. Hitta aldrig på belopp, datum, namn, beslut eller vem som sa något.',
  'Skriv ett beslut bara när det hörs tydligt att styrelsen beslutade något. Formulera det som "Styrelsen beslutade att ...".',
  'Där det inte blev något beslut står inget beslut. Skriv då vad som diskuterades, eller att punkten bordlades om det sades.',
  'Utskriften kan ha fel ord, särskilt namn, belopp och ord som låter lika. Skriv det som är osäkert under "oklart", så att sekreteraren kontrollerar det.',
  'Nämn personer med namn bara när namnet sägs i utskriften. Annars skriv "en ledamot" eller rollen, om rollen framgår.',
  `Ta inte med personnummer, telefonnummer eller annat som pekar ut en enskild medlem. Skriv "en medlem". Skriv ${typ === 'samfallighet' ? 'fastighetens beteckning bara om beslutet gäller just den fastigheten' : 'lägenhetens nummer bara om beslutet gäller just den lägenheten'}.`,
  'Svara bara med JSON enligt schemat.',
].join('\n')

// Svaret ska ha precis den här formen. Tjänsten följer schemat, men svaret kontrolleras ändå i rensaForslag.
export const SCHEMA = {
  name: 'protokollforslag',
  strict: true,
  schema: {
    type: 'object',
    additionalProperties: false,
    required: ['punkter', 'oklart'],
    properties: {
      punkter: {
        type: 'array',
        items: {
          type: 'object',
          additionalProperties: false,
          required: ['rubrik', 'text', 'beslut'],
          properties: {
            rubrik: { type: 'string' },
            text: { type: 'string' },
            beslut: { type: 'array', items: { type: 'object', additionalProperties: false, required: ['text'], properties: { text: { type: 'string' } } } },
          },
        },
      },
      oklart: { type: 'array', items: { type: 'string' } },
    },
  },
}

export function meddelanden(m: MotetForSprakmodellen) {
  const fakta = [
    `Förening: ${m.forening}`,
    `Mötesdag: ${m.datum}`,
    m.plats ? `Plats: ${m.plats}` : '',
    `Styrelsen: ${m.styrelsen.length ? m.styrelsen.join(', ') : 'okänd'}`,
    '',
    'Dagordning:',
    ...(m.dagordning.length ? m.dagordning.map((p, i) => `${i + 1}. ${p}`) : ['(ingen dagordning)']),
  ].filter((r, i, l) => r !== '' || l[i - 1] !== '').join('\n')
  return [
    { role: 'system', content: instruktion(m.typ) },
    { role: 'user', content: `${fakta}\n\nUtskrift av mötet, med klockslag:\n${m.utskrift}` },
  ]
}

// Svaret från språkmodellen. Null betyder att det inte går att använda: det tog slut mitt i, eller är inte JSON.
// Då säger Styrsam det, i stället för att lämna ett förslag med tomma punkter som ser ut som om inget sades.
export function lasSvaret(svar: unknown): { punkter: unknown[]; oklart?: unknown } | null {
  const val = (svar as { choices?: { finish_reason?: unknown; message?: { content?: unknown } }[] } | null)?.choices?.[0]
  if (!val || val.finish_reason === 'length' || val.finish_reason === 'content_filter') return null
  let data: unknown = val.message?.content
  if (typeof data === 'string') {
    try { data = JSON.parse(data.trim().replace(/^```(?:json)?\s*/i, '').replace(/```\s*$/, '')) } catch { return null }
  }
  const punkter = (data as { punkter?: unknown } | null)?.punkter
  return Array.isArray(punkter) && punkter.length > 0 ? data as { punkter: unknown[]; oklart?: unknown } : null
}

const kort = (t: string, max: number) => {
  const r = t.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '').trim()
  return r.length <= max ? r : `${r.slice(0, max - 1).trimEnd()}…`
}

// Språkmodellens svar blir ett förslag som klarar protokollets regler: 1–40 punkter med rubrik,
// text på högst 6000 tecken, högst tio beslut per punkt med 3–500 tecken. Det som inte går att läsa tas bort.
export function rensaForslag(svar: unknown, dagordning: string[]): Forslag {
  let data: unknown = svar
  if (typeof svar === 'string') {
    const t = svar.trim().replace(/^```(?:json)?\s*/i, '').replace(/```\s*$/, '')
    try { data = JSON.parse(t) } catch { data = null }
  }
  const obj = (data && typeof data === 'object' ? data : {}) as { punkter?: unknown; oklart?: unknown }
  const punkter: ForslagPunkt[] = []
  for (const p of Array.isArray(obj.punkter) ? obj.punkter : []) {
    if (!p || typeof p !== 'object') continue
    const x = p as { rubrik?: unknown; text?: unknown; beslut?: unknown }
    const rubrik = kort(typeof x.rubrik === 'string' ? x.rubrik : '', 200)
    if (!rubrik) continue
    const beslut = (Array.isArray(x.beslut) ? x.beslut : [])
      .map((b) => kort(typeof b === 'string' ? b : typeof (b as { text?: unknown })?.text === 'string' ? (b as { text: string }).text : '', 500))
      .filter((t) => t.length >= 3)
      .slice(0, 10)
      .map((text) => ({ text }))
    punkter.push({ rubrik, text: kort(typeof x.text === 'string' ? x.text : '', 6000), beslut })
    if (punkter.length === 40) break
  }
  // Har modellen inte gett några punkter alls blir förslaget dagordningen utan text, så att inget hittas på.
  if (punkter.length === 0) {
    for (const r of dagordning.slice(0, 40)) {
      const rubrik = kort(r, 200)
      if (rubrik) punkter.push({ rubrik, text: '', beslut: [] })
    }
  }
  // Utan dagordning blir det en enda tom punkt, eftersom ett förslag måste ha minst en.
  if (punkter.length === 0) punkter.push({ rubrik: 'Mötet', text: '', beslut: [] })
  const oklart = (Array.isArray(obj.oklart) ? obj.oklart : [])
    .filter((t): t is string => typeof t === 'string')
    .map((t) => kort(t, 300)).filter(Boolean).slice(0, 30)
  return { punkter, oklart }
}

// Hela mötet som en text, del för del. En del som är tom syns som en lucka, så att ingen tror att allt kom med.
export function helaUtskriften(delar: { nr: number; text: string | null; sekunder: number }[]): string {
  return [...delar].sort((a, b) => a.nr - b.nr)
    .map((d) => (d.text && d.text.trim() ? d.text.trim() : `[Inget tal hördes i del ${d.nr}, ${Math.round(d.sekunder / 60)} minuter]`))
    .join('\n')
}
