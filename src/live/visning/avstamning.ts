// Avstämningen i visningsläget. Samma regler som para_betalningar i databasen: ett nummer väger tyngst, sedan bankgirot
// och namnet. Bara beloppet räcker aldrig för att säga att en avvisad faktura är betald eller att något är betalt två gånger.

type Rad = Record<string, unknown>
export type Register = { bankrader: Rad[]; fakturor: Rad[]; leverantorer: Rad[]; attester: Rad[]; varnade_bankgiron?: Rad[] }

const BETALD = ['attesterad', 'fore_attest', 'inte_attesterad']
const enkel = (t: string) => t.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
const dagar = (a: string, b: string) => Math.round((Date.parse(a + 'T12:00:00Z') - Date.parse(b + 'T12:00:00Z')) / 864e5)
const dagStr = (iso: string) => (iso.length > 10 ? new Date(iso).toLocaleDateString('sv-SE', { timeZone: 'Europe/Stockholm' }) : iso)

export function bankgiroIText(t: string): string | null {
  const bg = /(?:bg|bankgiro)[ :.]*([0-9]{3,4}-?[0-9]{4})(?![0-9])/i.exec(t)?.[1] ?? null
  return bg && !bg.includes('-') ? `${bg.slice(0, -4)}-${bg.slice(-4)}` : bg
}

// 0 nummer eller OCR, 1 bankgiro, 2 namn, 3 bara beloppet, 4 bara beloppet och ett annat bankgiro i texten.
export function passar(text: string, f: { fakturanummer: unknown; ocr: unknown; bankgiro: unknown }, namn: string): number {
  const rest = text.replace(/(?:bg|bankgiro)[ :.]*[0-9]{3,4}-?[0-9]{4}(?![0-9])/gi, ' ')
  const siffror = rest.replace(/\D/g, ''), tal = ` ${rest.replace(/\D+/g, ' ')} `
  const nummer = [f.fakturanummer, f.ocr].map((x) => String(x ?? '').replace(/\D/g, ''))
  if (nummer.some((n) => (n.length >= 4 && tal.includes(` ${n} `)) || (n.length >= 6 && siffror.includes(n)))) return 0
  const bg = bankgiroIText(text)
  if (f.bankgiro && (bg === f.bankgiro || (!bg && text.includes(String(f.bankgiro))))) return 1
  const ord = enkel(namn.trim().split(' ')[0] ?? '')
  if (ord.length >= 3 && enkel(text).includes(ord)) return 2
  return bg ? 4 : 3
}
const PA = ['nummer', 'bankgiro', 'namn', 'belopp', 'belopp']

export function paraBetalningar(db: Register) {
  const faktura = (id: unknown) => db.fakturor.find((f) => f.id === id)
  const namn = (f: Rad) => String(db.leverantorer.find((l) => l.id === f.leverantor_id)?.namn ?? '')
  for (const b of db.bankrader) {
    if (b.forklarad) continue
    const f = faktura(b.faktura_id)
    if (['utan_faktura', 'dubbel'].includes(b.utfall as string) || !f || (b.utfall === 'inte_attesterad' && f.status === 'attesterad'))
      Object.assign(b, { utfall: 'utan_faktura', faktura_id: null, parad_pa: null, annat_bankgiro: null })
  }
  const oppna = () => db.bankrader.filter((b) => !b.forklarad && b.utfall === 'utan_faktura')
  const avst = (b: Rad, f: Rad) => dagar(b.datum as string, f.forfaller as string)
  const kandidater = oppna().flatMap((b) => db.fakturor.filter((f) => Number(f.belopp) === Number(b.belopp) && avst(b, f) >= -60 && avst(b, f) <= 90)
    .map((f) => ({ b, f, rang: passar(String(b.text ?? ''), f as never, namn(f)) })))
  const par = kandidater.filter((k) => k.rang <= 2 || (k.f.status === 'attesterad' && Math.abs(avst(k.b, k.f)) <= 40))
    .sort((x, y) => x.rang - y.rang || Number(y.f.status === 'attesterad') - Number(x.f.status === 'attesterad') || Math.abs(avst(x.b, x.f)) - Math.abs(avst(y.b, y.f))
      || String(x.f.inkom).localeCompare(String(y.f.inkom)) || String(x.b.datum).localeCompare(String(y.b.datum)) || Number(x.b.nr) - Number(y.b.nr))
  const upptagna = new Set(db.bankrader.filter((b) => BETALD.includes(b.utfall as string)).map((b) => b.faktura_id))
  const varnat = (bg: unknown) => (db.varnade_bankgiron ?? []).some((v) => v.bankgiro === bg)
  for (const { b, f, rang } of par) {
    if (upptagna.has(f.id) || b.utfall !== 'utan_faktura') continue
    const sista = db.attester.filter((a) => a.faktura_id === f.id).map((a) => dagStr(String(a.attesterad))).sort().pop()
    const bg = bankgiroIText(String(b.text ?? ''))
    Object.assign(b, {
      faktura_id: f.id, parad_pa: PA[rang], annat_bankgiro: bg && bg !== f.bankgiro ? bg : null, varnat: !!b.varnat || varnat(f.bankgiro),
      utfall: f.status !== 'attesterad' ? 'inte_attesterad' : sista && sista > String(b.datum) && dagStr(String(f.inkom)) <= String(b.datum) ? 'fore_attest' : 'attesterad',
    })
    upptagna.add(f.id)
  }
  for (const b of oppna()) {
    const egna = kandidater.filter((k) => k.b === b)
    const dubbel = egna.flatMap((k) => db.bankrader.filter((x) => x !== b && x.faktura_id === k.f.id && BETALD.includes(x.utfall as string)).map((x) => ({ ...k, x, isar: Math.abs(dagar(b.datum as string, x.datum as string)) })))
      .filter((k) => k.rang === 0 || (k.isar <= 25 && (k.rang <= 2 || String(b.text).toLowerCase() === String(k.x.text).toLowerCase())))
      .sort((x, y) => x.rang - y.rang || x.isar - y.isar)[0]
    if (dubbel) { Object.assign(b, { utfall: 'dubbel', faktura_id: dubbel.f.id, parad_pa: PA[dubbel.rang] }); continue }
    const ledtrad = egna.filter((k) => Math.abs(avst(b, k.f)) <= 40).sort((x, y) => Math.abs(avst(b, x.f)) - Math.abs(avst(b, y.f)))[0]
    if (ledtrad) Object.assign(b, { faktura_id: ledtrad.f.id, parad_pa: 'belopp' })
  }
}
