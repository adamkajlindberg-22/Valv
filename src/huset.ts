// Huset i skymningen: Styrsams bild. Ett lamellhus med 34 lägenheter där fönstren tänds ett i taget.
// Samma bild på hemsidan, i filmen och på Idag, så den byggs här som text och används på båda ställena.
// Ett tänt fönster är ett hushåll vars ärende är i ordning. På Idag är ett släckt fönster något som väntar.
// Fönstren har tre lite olika varma toner (t0, t1, t2), som lampor i riktiga lägenheter.

export const FONSTER = 34
const KOLUMNER = 7, VANINGAR = 5
const X0 = 24, BREDD = 312, Y0 = 86, STEG = 40, FB = 22, FH = 28

// En fast ordning, så att fönstren tänds på samma spridda sätt varje gång.
function ordning(): number[] {
  const n = Array.from({ length: FONSTER }, (_, i) => i)
  let fro = 7
  for (let i = n.length - 1; i > 0; i--) {
    fro = (fro * 9301 + 49297) % 233280
    const j = Math.floor((fro / 233280) * (i + 1))
    ;[n[i], n[j]] = [n[j], n[i]]
  }
  return n
}
const ORDNING = ordning()

// tanda: hur många fönster som lyser från början, i den fasta ordningen.
export function husSvg({ tanda = 0, klass = '', titel }: { tanda?: number; klass?: string; titel?: string } = {}): string {
  const kol = BREDD / KOLUMNER
  const delar: string[] = []
  let nr = 0
  for (let v = 0; v < VANINGAR; v++) {
    for (let k = 0; k < KOLUMNER; k++) {
      if (v === VANINGAR - 1 && k === 3) continue
      const x = +(X0 + k * kol + (kol - FB) / 2).toFixed(1)
      const y = Y0 + v * STEG
      const plats = ORDNING.indexOf(nr)
      delar.push(`<g class="hus-f t${(nr * 5) % 3}${plats < tanda ? ' tand' : ''}" style="--i:${plats}"><rect x="${x}" y="${y}" width="${FB}" height="${FH}" rx="1.5"/>`
        + `<path d="M${x + FB / 2} ${y}v${FH}M${x} ${y + 11}h${FB}"/></g>`)
      nr++
    }
  }
  const mitt = X0 + BREDD / 2
  const tillganglig = titel ? `role="img" aria-label="${titel}"` : 'aria-hidden="true"'
  return `<svg class="hus ${klass}" viewBox="0 0 360 300" ${tillganglig} focusable="false">`
    + `<rect class="hus-skorsten" x="92" y="24" width="14" height="26"/><rect class="hus-skorsten" x="254" y="24" width="14" height="26"/>`
    + `<path class="hus-tak" d="M12 74 38 44h284l26 30z"/>`
    + `<rect class="hus-fasad" x="${X0}" y="72" width="${BREDD}" height="222"/>`
    + `<path class="hus-list" d="M${X0} 72h${BREDD}"/>`
    + delar.join('')
    + `<path class="hus-skarm" d="M${mitt - 24} 232h48"/>`
    + `<rect class="hus-dorr" x="${mitt - 14}" y="238" width="28" height="56" rx="1"/>`
    + `<path class="hus-mark" d="M0 294h360"/>`
    + `</svg>`
}
