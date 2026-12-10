// Ett ord från ett foto tas bara med när läsaren är så här säker på det, i procent. Prövat på foton med och utan
// oskärpa: rätt lästa siffror låg på 91 eller mer, fellästa på 82 eller mindre.
export const SAKERT_ORD = 85

type Ord = { text: string; confidence: number }
type Block = { paragraphs: { lines: { text: string; words: Ord[] }[] }[] }

// Raderna som de lästes, men med osäkra ord utbytta mot frågetecken. Ett belopp eller datum har ingen
// kontrollsiffra, så en felläst siffra går inte att upptäcka i efterhand. Hellre ett tomt fält än ett felaktigt.
export function sakraRader(block: Block[], grans = SAKERT_ORD): string {
  const rader: string[] = []
  for (const b of block) for (const p of b.paragraphs) for (const l of p.lines) {
    let rad = l.text.replace(/\n+$/, '')
    let plats = 0
    for (const o of l.words) {
      const i = rad.indexOf(o.text, plats)
      if (i < 0) continue
      if (o.confidence < grans) rad = rad.slice(0, i) + '?'.repeat(o.text.length) + rad.slice(i + o.text.length)
      plats = i + o.text.length
    }
    rader.push(rad)
  }
  return rader.join('\n')
}

