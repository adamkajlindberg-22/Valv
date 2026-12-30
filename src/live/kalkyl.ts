// Läser rader och celler ur en Excel-fil, så att styrelsen slipper göra om bankens fil till CSV.
// En .xlsx är en zip med xml. Webbläsaren packar upp den själv, och ingenting skickas någonstans.
// Vissa banker döper en webbsida till .xls. Då läses tabellen i den.

const MAX = 30 * 1024 * 1024
const text = (b: Uint8Array) => new TextDecoder().decode(b)

const HTML: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', aring: 'å', auml: 'ä', ouml: 'ö', Aring: 'Å', Auml: 'Ä', Ouml: 'Ö', eacute: 'é' }
const avkodaTecken = (s: string) => s.replace(/&(#x?[0-9a-f]+|\w+);/gi, (hel, n: string) => {
  if (n[0] !== '#') return HTML[n] ?? hel
  const kod = /^#x/i.test(n) ? parseInt(n.slice(2), 16) : Number(n.slice(1))
  return kod > 0 && kod <= 0x10ffff ? String.fromCodePoint(kod) : hel
})
const utanTaggar = (s: string) => avkodaTecken(s.replace(/<br\s*\/?>/gi, ' ').replace(/<[^>]*>/g, '')).replace(/\s+/g, ' ').trim()

export type Slag = 'xlsx' | 'gammal' | 'webbsida' | 'pdf' | 'text'
// Vad filen är, efter innehållet och inte efter namnet.
export function filslag(b: Uint8Array): Slag {
  if (b[0] === 0x50 && b[1] === 0x4b) return 'xlsx'
  if (b[0] === 0xd0 && b[1] === 0xcf && b[2] === 0x11 && b[3] === 0xe0) return 'gammal'
  if (b[0] === 0x25 && b[1] === 0x50 && b[2] === 0x44 && b[3] === 0x46) return 'pdf'
  const borjan = new TextDecoder('windows-1252').decode(b.subarray(0, 4000)).toLowerCase()
  return /<html|<table|<!doctype html/.test(borjan) ? 'webbsida' : 'text'
}

async function packaUpp(data: Uint8Array, metod: number): Promise<Uint8Array> {
  if (metod === 0) return data
  if (metod !== 8 || typeof DecompressionStream === 'undefined') throw new Error('metod')
  const strom = new Blob([data as BlobPart]).stream().pipeThrough(new DecompressionStream('deflate-raw'))
  const las = strom.getReader(); const delar: Uint8Array[] = []; let n = 0
  for (;;) {
    const { done, value } = await las.read()
    if (done) break
    n += value.length
    // En liten fil kan packa upp sig till något enormt. Ett kontoutdrag gör aldrig det.
    if (n > MAX) { await las.cancel(); throw new Error('stor') }
    delar.push(value)
  }
  const ut = new Uint8Array(n); let p = 0
  for (const d of delar) { ut.set(d, p); p += d.length }
  return ut
}

// Filerna i zippen, efter innehållsförteckningen i slutet.
function innehall(b: Uint8Array): Map<string, { metod: number; fran: number; langd: number }> {
  const v = new DataView(b.buffer, b.byteOffset, b.byteLength); const ut = new Map<string, { metod: number; fran: number; langd: number }>()
  let slut = -1
  for (let i = b.length - 22; i >= 0 && i > b.length - 66000; i--) if (v.getUint32(i, true) === 0x06054b50) { slut = i; break }
  if (slut < 0) throw new Error('zip')
  let p = v.getUint32(slut + 16, true)
  for (let i = 0; i < v.getUint16(slut + 10, true); i++) {
    if (v.getUint32(p, true) !== 0x02014b50) throw new Error('zip')
    const namn = v.getUint16(p + 28, true), extra = v.getUint16(p + 30, true), notis = v.getUint16(p + 32, true), lokal = v.getUint32(p + 42, true)
    const fran = lokal + 30 + v.getUint16(lokal + 26, true) + v.getUint16(lokal + 28, true)
    ut.set(text(b.subarray(p + 46, p + 46 + namn)), { metod: v.getUint16(p + 10, true), fran, langd: v.getUint32(p + 20, true) })
    p += 46 + namn + extra + notis
  }
  return ut
}

// Excel räknar dagar från den sista december 1899.
const dagsnummer = (n: number) => new Date(Date.UTC(1899, 11, 30) + Math.floor(n) * 864e5).toISOString().slice(0, 10)
const arDatumformat = (id: number, egna: Map<number, string>) => {
  if ((id >= 14 && id <= 17) || id === 22) return true
  const f = egna.get(id)?.replace(/"[^"]*"|\[[^\]]*\]|\\./g, '')
  return !!f && /[yå]/i.test(f) && /[md]/i.test(f)
}
const kolumn = (ref: string) => [...ref.replace(/\d+$/, '')].reduce((n, c) => n * 26 + c.charCodeAt(0) - 64, 0) - 1

export async function lasXlsx(b: Uint8Array): Promise<string[][][]> {
  const filer = innehall(b)
  const hamta = async (namn: string) => { const f = filer.get(namn); return f ? text(await packaUpp(b.subarray(f.fran, f.fran + f.langd), f.metod)) : '' }
  const delat = [...(await hamta('xl/sharedStrings.xml')).matchAll(/<(?:\w+:)?si\b[^>]*?(?:\/>|>([\s\S]*?)<\/(?:\w+:)?si>)/g)]
    // Uttal skrivet ovanför texten hör inte till den.
    .map((m) => utanTaggar((m[1] ?? '').replace(/<(?:\w+:)?rPh\b[\s\S]*?<\/(?:\w+:)?rPh>/g, '')))
  const stil = await hamta('xl/styles.xml')
  const attr = (s: string, namn: string) => new RegExp(`\\b${namn}="([^"]*)"`).exec(s)?.[1]
  const egna = new Map([...stil.matchAll(/<(?:\w+:)?numFmt\b[^>]*>/g)].map((m) => [Number(attr(m[0], 'numFmtId')), avkodaTecken(attr(m[0], 'formatCode') ?? '')] as const))
  const format = [...(/<(?:\w+:)?cellXfs\b[\s\S]*?<\/(?:\w+:)?cellXfs>/.exec(stil)?.[0] ?? '').matchAll(/<(?:\w+:)?xf\b[^>]*>/g)].map((m) => arDatumformat(Number(attr(m[0], 'numFmtId') ?? 0), egna))
  const blad = [...filer.keys()].filter((n) => /^xl\/worksheets\/[^/]+\.xml$/.test(n)).sort((x, y) => x.localeCompare(y, 'sv', { numeric: true })).slice(0, 10)
  const ut: string[][][] = []
  for (const namn of blad) {
    const rader: string[][] = []
    for (const r of (await hamta(namn)).matchAll(/<(?:\w+:)?row\b[^>]*>([\s\S]*?)<\/(?:\w+:)?row>/g)) {
      const rad: string[] = []
      for (const c of r[1].matchAll(/<(?:\w+:)?c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/(?:\w+:)?c>)/g)) {
        const ref = attr(c[1], 'r'), typ = attr(c[1], 't'), k = ref ? kolumn(ref) : rad.length
        if (k < 0 || k > 200) continue
        const varde = /<(?:\w+:)?v\b[^>]*>([\s\S]*?)<\/(?:\w+:)?v>/.exec(c[2] ?? '')?.[1]
        let cell = ''
        if (typ === 's') cell = delat[Number(varde)] ?? ''
        else if (typ === 'inlineStr') cell = utanTaggar(c[2] ?? '')
        else if (typ === 'str' || typ === 'd') cell = avkodaTecken(varde ?? '').trim()
        else if (varde != null && varde.trim() !== '') {
          const n = Number(varde)
          cell = !Number.isFinite(n) ? varde : format[Number(attr(c[1], 's') ?? 0)] ? dagsnummer(n) : Number.isInteger(n) ? String(n) : n.toFixed(2)
        }
        while (rad.length < k) rad.push('')
        rad[k] = cell
      }
      if (rad.some((x) => x)) rader.push(rad)
    }
    if (rader.length) ut.push(rader)
  }
  return ut
}

// Tabellerna i en webbsida, den med flest rader först.
export function lasWebbtabell(html: string): string[][][] {
  const rader = (t: string) => [...t.matchAll(/<tr\b[^>]*>([\s\S]*?)(?=<\/tr>|<tr\b|$)/gi)]
    .map((r) => [...r[1].matchAll(/<t[dh]\b[^>]*>([\s\S]*?)(?=<\/t[dh]>|<t[dh]\b|$)/gi)].map((c) => utanTaggar(c[1]))).filter((r) => r.some((c) => c))
  const ren = html.replace(/<(script|style)\b[\s\S]*?<\/\1>/gi, '')
  return ren.split(/<table\b/i).slice(1).map((t) => rader(t.split(/<\/table>/i)[0])).filter((r) => r.length > 1).sort((a, b) => b.length - a.length)
}
