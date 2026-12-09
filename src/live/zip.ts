// En liten zip-skrivare utan komprimering. Pdf och foton är redan komprimerade, så det gör ingen skillnad
// i storlek, och filen öppnas i Utforskaren, Finder och på telefonen utan extra program.

const kodare = new TextEncoder()

let tabell: Uint32Array | null = null
function crc32(d: Uint8Array): number {
  if (!tabell) {
    tabell = new Uint32Array(256)
    for (let n = 0; n < 256; n++) {
      let c = n
      for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
      tabell[n] = c >>> 0
    }
  }
  let c = 0xffffffff
  for (let i = 0; i < d.length; i++) c = tabell[(c ^ d[i]) & 0xff] ^ (c >>> 8)
  return (c ^ 0xffffffff) >>> 0
}

// Tiden i zip-filen anges i det gamla formatet från DOS, med lokal tid.
function dosTid(t: Date) {
  return {
    tid: (t.getHours() << 11) | (t.getMinutes() << 5) | (t.getSeconds() >> 1),
    datum: ((t.getFullYear() - 1980) << 9) | ((t.getMonth() + 1) << 5) | t.getDate(),
  }
}

export type ZipFil = { namn: string; data: Uint8Array }

export function zip(filer: ZipFil[], nu = new Date()): Blob {
  const { tid, datum } = dosTid(nu)
  const delar: BlobPart[] = []
  const katalog: Uint8Array[] = []
  let pos = 0
  for (const f of filer) {
    const namn = kodare.encode(f.namn)
    const crc = crc32(f.data)
    const lokal = new DataView(new ArrayBuffer(30))
    lokal.setUint32(0, 0x04034b50, true)
    lokal.setUint16(4, 20, true)
    lokal.setUint16(6, 0x0800, true) // namnet är UTF-8, så å, ä och ö blir rätt
    lokal.setUint16(8, 0, true)
    lokal.setUint16(10, tid, true)
    lokal.setUint16(12, datum, true)
    lokal.setUint32(14, crc, true)
    lokal.setUint32(18, f.data.length, true)
    lokal.setUint32(22, f.data.length, true)
    lokal.setUint16(26, namn.length, true)
    lokal.setUint16(28, 0, true)
    delar.push(lokal.buffer, namn as BlobPart, f.data as BlobPart)

    const c = new DataView(new ArrayBuffer(46))
    c.setUint32(0, 0x02014b50, true)
    c.setUint16(4, 20, true)
    c.setUint16(6, 20, true)
    c.setUint16(8, 0x0800, true)
    c.setUint16(10, 0, true)
    c.setUint16(12, tid, true)
    c.setUint16(14, datum, true)
    c.setUint32(16, crc, true)
    c.setUint32(20, f.data.length, true)
    c.setUint32(24, f.data.length, true)
    c.setUint16(28, namn.length, true)
    c.setUint32(42, pos, true)
    const post = new Uint8Array(46 + namn.length)
    post.set(new Uint8Array(c.buffer), 0)
    post.set(namn, 46)
    katalog.push(post)
    pos += 30 + namn.length + f.data.length
  }
  const katalogLangd = katalog.reduce((s, k) => s + k.length, 0)
  const slut = new DataView(new ArrayBuffer(22))
  slut.setUint32(0, 0x06054b50, true)
  slut.setUint16(8, filer.length, true)
  slut.setUint16(10, filer.length, true)
  slut.setUint32(12, katalogLangd, true)
  slut.setUint32(16, pos, true)
  return new Blob([...delar, ...(katalog as BlobPart[]), slut.buffer], { type: 'application/zip' })
}

// Ett filnamn som fungerar i Windows, på Mac och på telefonen. Samma namn två gånger får en siffra.
export function filnamnFor(anvanda: Set<string>, mapp: string, namn: string, slut: string): string {
  const rent = namn.replace(/[\\/:*?"<>|\u0000-\u001f]+/g, ' ').replace(/\s+/g, ' ').replace(/^[\s.]+|[\s.]+$/g, '').slice(0, 90) || 'dokument'
  let forslag = `${mapp}/${rent}.${slut}`
  for (let i = 2; anvanda.has(forslag.toLowerCase()); i++) forslag = `${mapp}/${rent} (${i}).${slut}`
  anvanda.add(forslag.toLowerCase())
  return forslag
}
