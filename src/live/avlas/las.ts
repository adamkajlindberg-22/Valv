// Läser texten ur en faktura i webbläsaren och föreslår vad som ska stå i fälten. Inget skickas någonstans:
// en pdf läses med pdf.js och ett foto med Tesseract, och båda laddas från Styrsams egen adress först när de behövs.

import { avkoda } from '../avkoda'
import type { Val } from '../Filval'
import { tolkaFaktura, type Avlast } from './tolka'
import { sakraRader } from './sakra'

const LANGSTA_SIDA = 2800   // bildpunkter, ungefär 240 punkter per tum på en A4. Mindre än så tappar den finstilta texten.
const LANGSTA_TID = 90_000  // millisekunder. Tar det längre fyller ledamoten i själv.

type TextBit = { str: string; transform: number[]; width: number }

// Sätter ihop pdf:ens textbitar till rader där kolumnerna står ungefär under varandra, som på papperet.
export function raderUrBitar(bitar: TextBit[]): string {
  const med = bitar.filter((b) => b.str.trim())
  if (med.length === 0) return ''
  const bredder = med.map((b) => b.width / b.str.length).filter((n) => n > 0).sort((a, b) => a - b)
  const tecken = bredder[Math.floor(bredder.length / 2)] || 5
  const rader: { y: number; bitar: TextBit[] }[] = []
  for (const b of med) {
    const y = b.transform[5]
    const rad = rader.find((r) => Math.abs(r.y - y) < 3)
    if (rad) rad.bitar.push(b); else rader.push({ y, bitar: [b] })
  }
  rader.sort((a, b) => b.y - a.y)
  return rader.map((r) => {
    let ut = ''
    for (const b of r.bitar.sort((x, y) => x.transform[4] - y.transform[4])) {
      const kolumn = Math.round(b.transform[4] / tecken)
      if (ut && kolumn <= ut.length) ut += ' '
      ut = ut.padEnd(kolumn) + b.str.normalize('NFC').trim()
    }
    return ut
  }).join('\n')
}

async function bildTillDuk(kalla: Blob): Promise<HTMLCanvasElement> {
  const bild = await avkoda(kalla)
  const skala = Math.min(1, LANGSTA_SIDA / Math.max(bild.width, bild.height))
  const duk = document.createElement('canvas')
  duk.width = Math.max(1, Math.round(bild.width * skala)); duk.height = Math.max(1, Math.round(bild.height * skala))
  const ctx = duk.getContext('2d')
  if (!ctx) throw new Error('ingen duk')
  ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, duk.width, duk.height)
  ctx.drawImage(bild.bild, 0, 0, duk.width, duk.height)
  bild.stang()
  return duk
}

// Läser tryckt text ur bilder. Språkfilen och läsaren hämtas från Styrsams egen adress och sparas i webbläsaren.
async function lasBilder(dukar: HTMLCanvasElement[], avbruten: () => boolean): Promise<string> {
  const { createWorker } = await import('tesseract.js')
  const bas = new URL('avlas/', document.baseURI).href
  const lasare = await createWorker('swe', 1, { workerPath: bas + 'worker.min.js', corePath: bas + 'karna', langPath: bas + 'sprak', workerBlobURL: false })
  try {
    await lasare.setParameters({ preserve_interword_spaces: '1' })
    let text = ''
    for (const duk of dukar) {
      if (avbruten()) break
      const svar = await lasare.recognize(duk, {}, { text: true, blocks: true })
      text += sakraRader(svar.data.blocks ?? []) + '\n'
    }
    return text
  } finally {
    await lasare.terminate().catch(() => {})
  }
}

const pdfjsKlar = async () => {
  // Den vanliga utgåvan av pdf.js kräver webbläsare från det senaste året. "legacy" har med det som äldre telefoner saknar,
  // och arbetaren byggs med samma mål som resten av appen.
  const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs')
  pdfjs.GlobalWorkerOptions.workerSrc = (await import('pdfjs-dist/legacy/build/pdf.worker.min.mjs?worker&url')).default
  return pdfjs
}

// Kräver filen ett lösenord för att öppnas? Används av filkoll.ts.
export async function arLast(fil: File): Promise<boolean> {
  const uppgift = (await pdfjsKlar()).getDocument({ data: new Uint8Array(await fil.arrayBuffer()), disableFontFace: true, useSystemFonts: false })
  try { await uppgift.promise; return false } catch (e) { return (e as Error).name === 'PasswordException' } finally { await uppgift.destroy().catch(() => {}) }
}

async function lasPdf(fil: File, avbruten: () => boolean): Promise<string> {
  const uppgift = (await pdfjsKlar()).getDocument({ data: new Uint8Array(await fil.arrayBuffer()), disableFontFace: true, useSystemFonts: false })
  const pdf = await uppgift.promise
  try {
    // Första sidan har uppgifterna, sista sidan har ofta inbetalningsavin.
    const sidor = [...new Set([1, Math.min(2, pdf.numPages), pdf.numPages])]
    let text = ''
    for (const nr of sidor) {
      if (avbruten()) return text
      const sida = await pdf.getPage(nr)
      const innehall = await sida.getTextContent()
      text += raderUrBitar(innehall.items.filter((b): b is typeof b & TextBit => 'str' in b)) + '\n'
    }
    if (text.replace(/\s/g, '').length >= 40) return text
    // En inskannad pdf har ingen text. Första sidan ritas upp och läses som ett foto.
    const sida = await pdf.getPage(1)
    const bas = sida.getViewport({ scale: 1 })
    const vy = sida.getViewport({ scale: Math.min(3, LANGSTA_SIDA / Math.max(bas.width, bas.height)) })
    const duk = document.createElement('canvas')
    duk.width = Math.round(vy.width); duk.height = Math.round(vy.height)
    await sida.render({ canvas: duk, viewport: vy }).promise
    return lasBilder([duk], avbruten)
  } finally {
    await uppgift.destroy().catch(() => {})
  }
}

// För felsökning: med valv-avlas-logg satt till 1 i webbläsarens lagring skrivs den lästa texten i konsolen.
// Texten stannar i webbläsaren.
const logga = (text: string) => {
  try { if (localStorage.getItem('valv-avlas-logg') === '1') console.debug('[avläsning]\n' + text) } catch { /* utan lagring loggas inget */ }
  return text
}

/* Ger det som gick att läsa, eller ett tomt svar. Kastar aldrig: går något fel fyller ledamoten i själv. */
export async function lasFaktura(val: Val, eget: { orgnr?: string | null }, avbruten: () => boolean): Promise<Avlast> {
  const arbete = (async () => {
    if (val.pdf) return tolkaFaktura(logga(await lasPdf(val.pdf, avbruten)), eget)
    // Första fotot har uppgifterna. Finns det flera läses också det sista, där inbetalningsavin brukar stå.
    const filer = val.sidor.filter((s) => !s.trasig).map((s) => s.fil)
    const valda = filer.length > 1 ? [filer[0], filer[filer.length - 1]] : filer
    if (valda.length === 0) return {}
    const dukar: HTMLCanvasElement[] = []
    for (const f of valda) dukar.push(await bildTillDuk(f))
    return tolkaFaktura(logga(await lasBilder(dukar, avbruten)), eget)
  })()
  const tid = new Promise<Avlast>((klar) => setTimeout(() => klar({}), LANGSTA_TID))
  return Promise.race([arbete, tid]).catch(() => ({}))
}
