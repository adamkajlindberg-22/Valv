// Foton av papper blir en pdf i webbläsaren, innan något skickas till Styrsam. Varje foto granskas först,
// så att styrelsen får veta om en sida är för mörk eller suddig medan papperet fortfarande ligger framme.

import { pdfAvSidor, type JpegSida } from './pdf'

export type Sida = { id: string; fil: File; url: string; varning: string; trasig: boolean }

const STORSTA = 2200 // den långa sidan i bildpunkter, ungefär 190 punkter per tum på en A4
export const FLEST_SIDOR = 40

async function avkoda(fil: File): Promise<ImageBitmap> {
  return createImageBitmap(fil, { imageOrientation: 'from-image' })
}

// Mörker mäts som medelljusstyrkan. Skärpa mäts som hur mycket ljuset skiftar mellan grannpunkter
// (variansen av en Laplace-operator), i den skarpaste av 36 rutor i en mindre version av bilden.
// Då räknas också en sida med lite text rätt. Gränserna är prövade på inskannade sidor med och utan oskärpa.
export function granska(bild: CanvasImageSource, bredd: number, hojd: number): string {
  const skala = Math.min(1, 800 / Math.max(bredd, hojd))
  const b = Math.max(3, Math.round(bredd * skala)), h = Math.max(3, Math.round(hojd * skala))
  const duk = document.createElement('canvas')
  duk.width = b; duk.height = h
  const ctx = duk.getContext('2d', { willReadFrequently: true })
  if (!ctx) return ''
  ctx.drawImage(bild, 0, 0, b, h)
  const px = ctx.getImageData(0, 0, b, h).data
  const gra = new Float32Array(b * h)
  let summa = 0
  for (let i = 0; i < b * h; i++) {
    const v = 0.299 * px[i * 4] + 0.587 * px[i * 4 + 1] + 0.114 * px[i * 4 + 2]
    gra[i] = v; summa += v
  }
  const medel = summa / (b * h)
  const N = 6
  let skarpast = 0, mestKontrast = 0
  for (let ry = 0; ry < N; ry++) {
    for (let rx = 0; rx < N; rx++) {
      const y0 = Math.max(1, Math.floor((ry * h) / N)), y1 = Math.min(h - 1, Math.floor(((ry + 1) * h) / N))
      const x0 = Math.max(1, Math.floor((rx * b) / N)), x1 = Math.min(b - 1, Math.floor(((rx + 1) * b) / N))
      let s = 0, s2 = 0, g = 0, g2 = 0, n = 0
      for (let y = y0; y < y1; y++) {
        for (let x = x0; x < x1; x++) {
          const i = y * b + x
          const l = gra[i - 1] + gra[i + 1] + gra[i - b] + gra[i + b] - 4 * gra[i]
          s += l; s2 += l * l; g += gra[i]; g2 += gra[i] * gra[i]; n++
        }
      }
      if (!n) continue
      skarpast = Math.max(skarpast, s2 / n - (s / n) ** 2)
      mestKontrast = Math.max(mestKontrast, Math.sqrt(Math.max(0, g2 / n - (g / n) ** 2)))
    }
  }
  if (Math.min(bredd, hojd) < 600) return 'Bilden är liten. Ta om den närmare papperet om texten är svår att läsa.'
  if (medel < 70) return 'Sidan ser mörk ut. Ta om den i bättre ljus om texten är svår att läsa.'
  if (mestKontrast >= 5 && skarpast < 120) return 'Sidan ser suddig ut. Håll telefonen stilla och ta om den om texten är svår att läsa.'
  return ''
}

export async function nySida(fil: File): Promise<Sida> {
  const id = crypto.randomUUID()
  const url = URL.createObjectURL(fil)
  try {
    const bild = await avkoda(fil)
    const varning = granska(bild, bild.width, bild.height)
    bild.close()
    return { id, fil, url, varning, trasig: false }
  } catch {
    return { id, fil, url, varning: 'Den här bilden går inte att läsa här. Spara den som jpg, eller ta fotot igen.', trasig: true }
  }
}

async function tillJpeg(fil: File): Promise<JpegSida> {
  const bild = await avkoda(fil)
  const skala = Math.min(1, STORSTA / Math.max(bild.width, bild.height))
  const bredd = Math.max(1, Math.round(bild.width * skala)), hojd = Math.max(1, Math.round(bild.height * skala))
  const duk = document.createElement('canvas')
  duk.width = bredd; duk.height = hojd
  const ctx = duk.getContext('2d')
  if (!ctx) throw new Error('Webbläsaren kan inte göra om bilden')
  ctx.fillStyle = '#ffffff'
  ctx.fillRect(0, 0, bredd, hojd)
  ctx.drawImage(bild, 0, 0, bredd, hojd)
  bild.close()
  const blob = await new Promise<Blob | null>((ok) => duk.toBlob(ok, 'image/jpeg', 0.82))
  if (!blob) throw new Error('Webbläsaren kan inte göra om bilden')
  return { jpeg: new Uint8Array(await blob.arrayBuffer()), bredd, hojd }
}

// Fotona blir en pdf i den ordning de står. Namnet på filen spelar ingen roll, Styrsam byter det ändå.
export async function sidorTillPdf(sidor: Sida[]): Promise<File> {
  const jpeg: JpegSida[] = []
  for (const s of sidor) jpeg.push(await tillJpeg(s.fil))
  return new File([pdfAvSidor(jpeg) as BlobPart], 'sidor.pdf', { type: 'application/pdf' })
}
