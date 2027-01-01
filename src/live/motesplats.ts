/* Platsen för ett möte är fri text, och ibland en länk till ett videomöte. En sådan länk är ofta över två hundra tecken.
   Här plockas den ut, så att sidorna kan säga Videomöte och visa en knapp i stället för adressen. */
const VIDEO = /^(?:[a-z0-9-]+\.)*(?:teams\.microsoft\.com|teams\.live\.com|teams\.cloud\.microsoft|meet\.google\.com|zoom\.us|whereby\.com|webex\.com|meet\.jit\.si)$/i
const ADRESS = /(^|[^\w@./-])((?:https?:\/\/|(?=(?:[a-z0-9-]+\.)*(?:teams\.microsoft\.com|teams\.live\.com|meet\.google\.com|zoom\.us|whereby\.com|webex\.com|meet\.jit\.si)\/))[^\s<>\"]+)/i

export type Motesplats = { text: string; lank: string | null; video: boolean }

export function motesplats(plats: string | null | undefined): Motesplats {
  const hel = (plats ?? '').trim(), rad = hel.match(ADRESS)?.[2].replace(/[.,;:!?)\]]+$/, '')
  if (!rad) return { text: hel, lank: null, video: false }
  let u: URL
  try { u = new URL(/^https?:/i.test(rad) ? rad : `https://${rad}`) } catch { return { text: hel, lank: null, video: false } }
  const video = VIDEO.test(u.hostname), i = hel.indexOf(rad), fore = hel.slice(0, i).trim(), efter = hel.slice(i + rad.length).trim()
  const namn = video ? (fore ? 'videomöte' : 'Videomöte') : u.hostname.replace(/^www\./, '')
  // "Teams: länken" och "Anslut här länken" blir bara Videomöte. "Föreningslokalen eller länken" behåller lokalen.
  const text = video && /^(?:(?:microsoft )?teams|zoom|google meet|meet|video(?:möte)?|länk(?:en)?|anslut(?: här)?|digitalt(?: möte)?)\s*[:,–-]?$/i.test(fore) ? 'Videomöte' : [fore, namn].filter(Boolean).join(' ')
  return { text: efter ? `${text}${/^[.,;:)]/.test(efter) ? '' : ' '}${efter}` : text, lank: u.href, video }
}
export const platsText = (plats: string | null | undefined) => motesplats(plats).text

/** I kallelsen står länken på en egen rad, så att den går att trycka på i ett mejl och inte bryts mitt i en mening. */
export const lankrad = (plats: string | null | undefined) => { const m = motesplats(plats); return m.lank ? `${m.video ? 'Anslut till mötet' : 'Länk'}: ${m.lank}` : '' }
