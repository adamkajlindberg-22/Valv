// Huset i skymningen: Styrsams bild. Ett stenhus från tjugotalet med 34 lägenheter där fönstren tänds ett i taget.
// Det används i appen, på Idag och vid inloggningen. Hemsidans hus är gjort i tre dimensioner, se scripts/scen.
// Ett tänt fönster är ett hushåll vars ärende är i ordning. På Idag är ett släckt fönster något som väntar.
// Fönstren har tre lite olika varma toner (t0, t1, t2), som lampor i riktiga lägenheter, och bakom glaset
// skymtar en gardin, en rullgardin eller en lampa.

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
const r1 = (n: number) => +n.toFixed(1)

// Det som syns bakom glaset när lampan är tänd. Fyra varianter, i en fast följd.
function inredning(nr: number, x: number, y: number): string {
  const v = (nr * 7 + 3) % 5
  if (v === 0) return `<path class="hus-inne" d="M${x} ${y}h7q-1 12-7 19zM${x + FB} ${y}h-7q1 12 7 19z"/>`
  if (v === 1) return `<path class="hus-inne" d="M${x} ${y}h${FB}v9h-${FB}z"/>`
  if (v === 2) return `<path class="hus-inne" d="M${x + FB} ${y}h-8q1 14 8 22z"/><circle class="hus-lampa" cx="${x + 7}" cy="${y + 17}" r="2.2"/>`
  if (v === 3) return `<path class="hus-inne" d="M${x + 4} ${y + FH}v-6q3-5 6 0v6z"/>`
  return ''
}

// Husets delar utan ramen runt, så att samma hus kan stå för sig självt eller mitt i kvarteret.
function husDelar(tanda: number): string {
  const kol = BREDD / KOLUMNER
  const delar: string[] = []
  let nr = 0
  for (let v = 0; v < VANINGAR; v++) {
    for (let k = 0; k < KOLUMNER; k++) {
      if (v === VANINGAR - 1 && k === 3) continue
      const x = r1(X0 + k * kol + (kol - FB) / 2)
      const y = Y0 + v * STEG
      const plats = ORDNING.indexOf(nr)
      // Glaset står först: det är den rektangeln som byter färg när fönstret tänds.
      delar.push(`<g class="hus-f t${(nr * 5) % 3}${plats < tanda ? ' tand' : ''}" style="--i:${plats}"><rect x="${x}" y="${y}" width="${FB}" height="${FH}" rx="1"/>`
        + inredning(nr, x, y)
        + `<path class="hus-sprojs" d="M${r1(x + FB / 2)} ${y}v${FH}M${x} ${y + 10}h${FB}"/>`
        + `<path class="hus-karm" d="M${x - 0.5} ${y - 0.5}h${FB + 1}v${FH + 1}h-${FB + 1}z"/>`
        + `<path class="hus-bank" d="M${x - 2.5} ${y + FH + 2}h${FB + 5}"/></g>`)
      // Franska balkonger i mittaxeln, våning två till fyra.
      if (k === 3 && v >= 1 && v <= 3) {
        const by = y + FH - 9
        delar.push(`<path class="hus-racke" d="M${x - 4} ${by}h${FB + 8}M${x - 4} ${by + 11}h${FB + 8}M${x - 4} ${by}v11M${x + FB + 4} ${by}v11`
          + [0, 1, 2, 3, 4].map((i) => `M${r1(x + 1 + i * 5)} ${by}v11`).join('') + `"/>`)
      }
      nr++
    }
  }
  const mitt = X0 + BREDD / 2
  const kupor = [78, 180, 282].map((x) => `<path class="hus-kupa" d="M${x - 11} 58v-13l11-7 11 7v13z"/><rect class="hus-kupfonster" x="${x - 5}" y="46" width="10" height="11" rx=".8"/>`).join('')
  return `<path class="hus-skorsten" d="M96 46V22h16v24zM248 46V22h16v24z"/><path class="hus-list" d="M94 22h20M246 22h20"/>`
    + `<path class="hus-tak" d="M14 70 34 40h292l20 30z"/>`
    + kupor
    + `<rect class="hus-fasad" x="${X0}" y="70" width="${BREDD}" height="224"/>`
    + `<rect class="hus-sockel" x="${X0}" y="238" width="${BREDD}" height="56"/>`
    + `<rect class="hus-skugga" x="${X0}" y="74" width="${BREDD}" height="7"/>`
    + `<rect class="hus-takfot" x="${X0 - 6}" y="67" width="${BREDD + 12}" height="7" rx="1"/>`
    + `<path class="hus-tandsnitt" d="M${X0} 76.5h${BREDD}"/>`
    + `<path class="hus-list" d="M${X0} 238h${BREDD}"/>`
    + `<path class="hus-fog" d="M${X0} 252h${BREDD}M${X0} 266h${BREDD}M${X0} 280h${BREDD}"/>`
    + delar.join('')
    // Porten: ett valv med överljus, en dubbeldörr och en lykta.
    + `<path class="hus-portal" d="M${mitt - 21} 294v-42a21 21 0 0 1 42 0v42z"/>`
    + `<path class="hus-dorr" d="M${mitt - 16} 252a16 16 0 0 1 32 0z"/>`
    + `<path class="hus-overljus" d="M${mitt} 236v16M${mitt - 11} 241l11 11M${mitt + 11} 241l-11 11"/>`
    + `<rect class="hus-port" x="${mitt - 16}" y="254" width="32" height="40"/>`
    + `<path class="hus-portglas" d="M${mitt - 12} 259h9v18h-9zM${mitt + 3} 259h9v18h-9z"/>`
    + `<path class="hus-skarm" d="M${mitt} 254v40"/>`
    + `<circle class="hus-lykta-sken" cx="${mitt}" cy="224" r="13"/><circle class="hus-lykta" cx="${mitt}" cy="224" r="2.6"/>`
    + `<path class="hus-mark" d="M0 294h360"/>`
}

// tanda: hur många fönster som lyser från början, i den fasta ordningen.
export function husSvg({ tanda = 0, klass = '', titel }: { tanda?: number; klass?: string; titel?: string } = {}): string {
  const tillganglig = titel ? `role="img" aria-label="${titel}"` : 'aria-hidden="true"'
  return `<svg class="hus ${klass}" viewBox="0 0 360 300" ${tillganglig} focusable="false">${husDelar(tanda)}</svg>`
}
