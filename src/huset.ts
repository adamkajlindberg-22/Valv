// Huset i skymningen: Styrsams bild. Ett stenhus från tjugotalet med 34 lägenheter där fönstren tänds ett i taget.
// Samma hus på hemsidan, i filmen och på Idag, så det byggs här som text och används på båda ställena.
// Ett tänt fönster är ett hushåll vars ärende är i ordning. På Idag är ett släckt fönster något som väntar.
// Fönstren har tre lite olika varma toner (t0, t1, t2), som lampor i riktiga lägenheter, och bakom glaset
// skymtar en gardin, en rullgardin eller en lampa. Hemsidan ställer huset i ett helt kvarter (kvarterSvg).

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

/* ---------------------------------------------------------------- kvarteret på hemsidan */

// Ett grannhus: fasad, tak, list och fönster där några lyser. Allt bestäms av ett frö, så att bilden är densamma varje gång.
type Granne = { x: number; b: number; vaningar: number; tak: 'sadel' | 'mansard' | 'platt'; ton: number; fro: number }

function granne({ x, b, vaningar, tak, ton, fro }: Granne, mark: number): string {
  let s = fro
  const slump = () => { s = (s * 9301 + 49297) % 233280; return s / 233280 }
  const vh = 37, h = vaningar * vh + 26
  const y = mark - h
  const kolumner = Math.max(2, Math.round(b / 40))
  const kol = (b - 16) / kolumner
  const fb = 12, fh = 19
  const ut: string[] = []
  if (tak === 'sadel') ut.push(`<path class="kv-tak" d="M${x - 3} ${y + 2}l${r1(b * 0.12)}-22h${r1(b * 0.76 + 6)}l${r1(b * 0.12)} 22z"/>`)
  if (tak === 'mansard') ut.push(`<path class="kv-tak" d="M${x - 3} ${y + 2}l10-30h${b - 14}l10 30z"/><rect class="kv-tak" x="${r1(x + b * 0.2)}" y="${y - 42}" width="10" height="16"/>`)
  if (tak === 'platt') ut.push(`<rect class="kv-tak" x="${x - 2}" y="${y - 7}" width="${b + 4}" height="10"/><rect class="kv-tak" x="${r1(x + b * 0.62)}" y="${y - 22}" width="11" height="16"/>`)
  ut.push(`<rect class="kv-fasad kv-ton${ton}" x="${x}" y="${y}" width="${b}" height="${h}"/>`)
  ut.push(`<path class="kv-list" d="M${x - 2} ${y + 1}h${b + 4}M${x} ${mark - 44}h${b}"/>`)
  for (let v = 0; v < vaningar; v++) {
    for (let k = 0; k < kolumner; k++) {
      const fx = r1(x + 8 + k * kol + (kol - fb) / 2)
      const fy = y + 14 + v * vh
      const nedre = v === vaningar - 1
      // En port i bottenvåningen, ungefär i mitten.
      if (nedre && k === Math.floor(kolumner / 2)) { ut.push(`<path class="kv-port" d="M${fx - 2.5} ${mark}v-27a8.5 8.5 0 0 1 17 0v27z"/>`); slump(); continue }
      const lyser = slump() < (nedre ? 0.22 : 0.4)
      ut.push(`<rect class="kv-f${lyser ? ' lyser l' + Math.floor(slump() * 3) : ''}" x="${fx}" y="${fy}" width="${fb}" height="${fh}" rx=".8"/>`)
    }
  }
  return ut.join('')
}

const GRANNAR_V: Granne[] = [
  { x: -30, b: 150, vaningar: 3, tak: 'sadel', ton: 1, fro: 11 },
  { x: 120, b: 190, vaningar: 4, tak: 'mansard', ton: 0, fro: 23 },
  { x: 310, b: 130, vaningar: 3, tak: 'platt', ton: 2, fro: 37 },
  { x: 440, b: 185, vaningar: 4, tak: 'sadel', ton: 1, fro: 41 },
  { x: 625, b: 222, vaningar: 5, tak: 'mansard', ton: 0, fro: 59 },
]
const GRANNAR_H: Granne[] = [
  { x: 1235, b: 200, vaningar: 5, tak: 'sadel', ton: 2, fro: 67 },
  { x: 1435, b: 195, vaningar: 4, tak: 'mansard', ton: 1, fro: 83 },
]

function lykta(x: number, mark: number): string {
  return `<path class="kv-stolpe" d="M${x} ${mark}v-62"/><circle class="kv-sken" cx="${x}" cy="${mark - 66}" r="64" fill="url(#kv-ljus)"/>`
    + `<circle class="kv-lykta" cx="${x}" cy="${mark - 66}" r="3.2"/><ellipse class="kv-pol" cx="${x}" cy="${mark + 4}" rx="62" ry="5" fill="url(#kv-ljus)"/>`
}

// Kvarteret: Styrsams hus mellan sina grannar, med staden bakom, gatlyktor och ljuset som speglas i den blöta gatan.
// Husets mitt står vid 65 procent av bredden, så att rubriken får himlen till vänster.
export function kvarterSvg({ tanda = 0, titel }: { tanda?: number; titel: string }): string {
  const MARK = 400, SKALA = 1.25, HX = 815
  const hus = `<g class="hus pa-vag" transform="translate(${HX} ${MARK - 294 * SKALA}) scale(${SKALA})">${husDelar(tanda)}</g>`
  // Staden långt bort: taklinjer, en kyrkspira och en kupol.
  const fjarran = `<path class="kv-fjarran" d="M0 400V300h60v-16h50v22h70v-30h36v18h44v-40l8-6 8 6v40h50v-20h64v26h60v-18h40v-52l5-42 5 42v52h70v-14h80v20h90V236h70v40h190v-22h60v-30h46v30h70v-44q26-34 52 0v44h60v-18h50v24h82v140z"/>`
  return `<svg class="kvarter" viewBox="0 0 1600 480" role="img" aria-label="${titel}" focusable="false" preserveAspectRatio="xMidYMax meet">`
    + `<defs>`
    + `<linearGradient id="kv-glod" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#EDB37E" stop-opacity="0"/><stop offset=".55" stop-color="#B9727A" stop-opacity=".28"/><stop offset="1" stop-color="#F0B47C" stop-opacity=".95"/></linearGradient>`
    + `<linearGradient id="kv-ton" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient>`
    + `<radialGradient id="kv-ljus"><stop offset="0" stop-color="#FFE3A8" stop-opacity=".55"/><stop offset=".18" stop-color="#F7CC7E" stop-opacity=".26"/><stop offset=".55" stop-color="#F7CC7E" stop-opacity=".07"/><stop offset="1" stop-color="#F7CC7E" stop-opacity="0"/></radialGradient>`
    + `<mask id="kv-mask"><rect x="0" y="400" width="1600" height="80" fill="url(#kv-ton)"/></mask>`
    + `<filter id="kv-vatten" x="-2%" y="-10%" width="104%" height="130%"><feGaussianBlur stdDeviation="1.6 7"/></filter>`
    + `</defs>`
    + `<rect class="kv-glod" x="0" y="150" width="1600" height="250" fill="url(#kv-glod)"/>`
    + fjarran
    + `<g id="kv-hus">`
    + GRANNAR_V.map((g) => granne(g, MARK)).join('')
    + GRANNAR_H.map((g) => granne(g, MARK)).join('')
    + hus
    + lykta(262, MARK) + lykta(708, MARK) + lykta(1378, MARK)
    + `</g>`
    + `<rect class="kv-gata" x="0" y="400" width="1600" height="80"/>`
    + `<g class="kv-spegel" mask="url(#kv-mask)"><use href="#kv-hus" transform="translate(0 800) scale(1 -1)" filter="url(#kv-vatten)"/></g>`
    + `<path class="kv-kant" d="M0 400h1600"/>`
    + `</svg>`
}
