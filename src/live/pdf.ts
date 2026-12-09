// En liten pdf-skrivare för inskannade sidor: varje sida är en jpeg-bild som fyller sidan.
// Jpeg kan läggas in i en pdf som den är (DCTDecode), så ingen extra kod behöver laddas.

export type JpegSida = { jpeg: Uint8Array; bredd: number; hojd: number }

const kodare = new TextEncoder()

export function pdfAvSidor(sidor: JpegSida[]): Uint8Array {
  if (sidor.length === 0) throw new Error('Inga sidor')
  const delar: Uint8Array[] = []
  const lagen: number[] = []
  let langd = 0
  const skriv = (d: Uint8Array | string) => {
    const b = typeof d === 'string' ? kodare.encode(d) : d
    delar.push(b); langd += b.length
  }
  const objekt = (nr: number, innehall: () => void) => {
    lagen[nr] = langd
    skriv(`${nr} 0 obj\n`); innehall(); skriv('\nendobj\n')
  }

  // Andra raden har tecken över 127, så att program förstår att filen innehåller binära data.
  skriv('%PDF-1.4\n%âãÏÓ\n')
  // Objekt 1 är katalogen, 2 är sidträdet. Varje sida har tre objekt: sidan, innehållet och bilden.
  const forsta = 3
  const sidnr = sidor.map((_, i) => forsta + i * 3)
  objekt(1, () => skriv('<< /Type /Catalog /Pages 2 0 R >>'))
  objekt(2, () => skriv(`<< /Type /Pages /Count ${sidor.length} /Kids [${sidnr.map((n) => `${n} 0 R`).join(' ')}] >>`))
  sidor.forEach((s, i) => {
    const nr = sidnr[i]
    // Den långa sidan är lika lång som en A4 (842 punkter). Bilden fyller hela sidan.
    const skala = 841.89 / Math.max(s.bredd, s.hojd)
    const b = +(s.bredd * skala).toFixed(2)
    const h = +(s.hojd * skala).toFixed(2)
    const ritning = `q ${b} 0 0 ${h} 0 0 cm /Bild Do Q`
    objekt(nr, () => skriv(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${b} ${h}] /Resources << /XObject << /Bild ${nr + 2} 0 R >> >> /Contents ${nr + 1} 0 R >>`))
    objekt(nr + 1, () => skriv(`<< /Length ${ritning.length} >>\nstream\n${ritning}\nendstream`))
    objekt(nr + 2, () => {
      skriv(`<< /Type /XObject /Subtype /Image /Width ${s.bredd} /Height ${s.hojd} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${s.jpeg.length} >>\nstream\n`)
      skriv(s.jpeg)
      skriv('\nendstream')
    })
  })
  const antal = forsta + sidor.length * 3
  const xref = langd
  skriv(`xref\n0 ${antal}\n0000000000 65535 f \n`)
  for (let i = 1; i < antal; i++) skriv(`${String(lagen[i]).padStart(10, '0')} 00000 n \n`)
  skriv(`trailer\n<< /Size ${antal} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`)

  const ut = new Uint8Array(langd)
  let pos = 0
  for (const d of delar) { ut.set(d, pos); pos += d.length }
  return ut
}
