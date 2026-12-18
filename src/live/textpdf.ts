// En pdf med text, för utskriften av ett inspelat möte och förslaget till protokoll.
// Texten går att markera och söka i. Biblioteket laddas först när en pdf ska göras.

export type Stycke = { rubrik?: string; text?: string; liten?: boolean; ram?: boolean }

const A4: [number, number] = [595.28, 841.89]
const MARGINAL = 64

// Helvetica i en pdf kan bara skriva tecknen i Windows-1252. Det vanliga i svenska finns där; resten byts.
const BYT: Record<string, string> = { '\u2212': '-', '\u2010': '-', '\u2011': '-', '\u00a0': ' ', '\u202f': ' ', '\u2009': ' ' }

export async function textPdf(d: { titel: string; underrubrik?: string; stycken: Stycke[]; fot: string }): Promise<Uint8Array> {
  const { PDFDocument, StandardFonts, rgb } = await import('pdf-lib')
  const doc = await PDFDocument.create()
  doc.setTitle(d.titel)
  doc.setCreator('Styrsam')
  doc.setProducer('Styrsam')
  doc.setLanguage('sv-SE')
  const vanlig = await doc.embedFont(StandardFonts.Helvetica)
  const fet = await doc.embedFont(StandardFonts.HelveticaBold)
  const svart = rgb(0.1, 0.1, 0.12), gra = rgb(0.38, 0.38, 0.42)

  const kanSkrivas = new Map<string, boolean>()
  const tvatta = (t: string) => [...t.normalize('NFC')].map((c) => {
    if (BYT[c]) return BYT[c]
    if (c === '\n' || c === '\t') return ' '
    let ok = kanSkrivas.get(c)
    if (ok === undefined) { try { vanlig.widthOfTextAtSize(c, 10); fet.widthOfTextAtSize(c, 10); ok = true } catch { ok = false }; kanSkrivas.set(c, ok) }
    return ok ? c : '?'
  }).join('')

  const bredd = A4[0] - MARGINAL * 2
  let sida = doc.addPage(A4)
  let y = A4[1] - MARGINAL
  const nySida = () => { sida = doc.addPage(A4); y = A4[1] - MARGINAL }

  // Delar en rad i ord så att den ryms i bredden. Ett ord som är längre än raden delas mitt i.
  const rader = (text: string, font: typeof vanlig, storlek: number, max = bredd): string[] => {
    const ut: string[] = []
    for (const stycke of text.split('\n')) {
      let rad = ''
      for (const ord of tvatta(stycke).split(/ +/)) {
        let o = ord
        while (font.widthOfTextAtSize(o, storlek) > max) {
          let n = o.length - 1
          while (n > 1 && font.widthOfTextAtSize(o.slice(0, n), storlek) > max) n--
          if (rad) { ut.push(rad); rad = '' }
          ut.push(o.slice(0, n)); o = o.slice(n)
        }
        const prov = rad ? `${rad} ${o}` : o
        if (font.widthOfTextAtSize(prov, storlek) <= max) rad = prov
        else { ut.push(rad); rad = o }
      }
      ut.push(rad)
    }
    return ut
  }
  const skriv = (text: string, font: typeof vanlig, storlek: number, farg = svart, avstand = 1.45, indrag = 0) => {
    for (const r of rader(text, font, storlek, bredd - indrag)) {
      if (y - storlek < MARGINAL + 24) nySida()
      y -= storlek * avstand
      if (r) sida.drawText(r, { x: MARGINAL + indrag, y, size: storlek, font, color: farg })
    }
  }

  skriv(d.titel, fet, 18, svart, 1.3)
  if (d.underrubrik) { y -= 4; skriv(d.underrubrik, vanlig, 10.5, gra) }
  y -= 14
  for (const s of d.stycken) {
    if (s.ram) {
      // En ruta med kant runt texten, för det som måste läsas först.
      const r = rader(s.text ?? '', fet, 10.5, bredd - 20)
      const hojd = r.length * 10.5 * 1.45 + 14
      if (y - hojd < MARGINAL + 24) nySida()
      sida.drawRectangle({ x: MARGINAL, y: y - hojd, width: bredd, height: hojd, borderColor: svart, borderWidth: 1 })
      y -= 6
      skriv(s.text ?? '', fet, 10.5, svart, 1.45, 10)
      y -= 22
      continue
    }
    if (s.rubrik) { if (y < MARGINAL + 90) nySida(); skriv(s.rubrik, fet, 12.5, svart, 1.6) }
    if (s.text) skriv(s.text, vanlig, s.liten ? 9.5 : 10.5, s.liten ? gra : svart)
    y -= 10
  }

  // Foten och sidnumret på varje sida.
  const sidor = doc.getPages()
  sidor.forEach((p, i) => {
    const fot = `${tvatta(d.fot)}   Sida ${i + 1} av ${sidor.length}`
    const f = rader(fot, vanlig, 8, bredd)
    f.forEach((r, k) => p.drawText(r, { x: MARGINAL, y: MARGINAL - 20 - k * 11, size: 8, font: vanlig, color: gra }))
  })
  return doc.save()
}
