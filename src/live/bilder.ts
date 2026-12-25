// Räknar ut var sakerna ska stå i appens bilder: årets klocka, styrelsebordet och tioårsplanen.
// Bara geometri och urval. Det som visas kommer från sidorna, och allt som syns i en bild står också i text.

export const MANADER = ['Januari', 'Februari', 'Mars', 'April', 'Maj', 'Juni', 'Juli', 'Augusti', 'September', 'Oktober', 'November', 'December']

const dagar = (ar: number) => (Date.UTC(ar + 1, 0, 1) - Date.UTC(ar, 0, 1)) / 86400000
// Dagens plats på klockan, i grader medurs från toppen. Den 1 januari står överst.
export function dagensVinkel(iso: string): number {
  const [a, m, d] = iso.split('-').map(Number)
  return ((Date.UTC(a, m - 1, d) - Date.UTC(a, 0, 1)) / 86400000 / dagar(a)) * 360
}
export const manadsVinkel = (m: number) => m * 30 + 15
// Punkten i en ruta som är 100 bred, med mitten i 50, 50.
export const punkt = (vinkel: number, radie: number): [number, number] => {
  const r = ((vinkel - 90) * Math.PI) / 180
  return [50 + radie * Math.cos(r), 50 + radie * Math.sin(r)]
}

export type Prick = { id: string; vinkel: number; rad: number; sort: 'forsenad' | 'snart' | 'senare' }
// En prick för varje uppgift. Ligger två nära varandra flyttas den andra ett steg inåt, så att båda syns.
export function prickar(uppgifter: { id: string; datum: string }[], idag: string): Prick[] {
  const omEttAr = `${Number(idag.slice(0, 4)) + 1}${idag.slice(4)}`
  const ut: Prick[] = []
  for (const u of [...uppgifter].sort((a, b) => a.datum.localeCompare(b.datum))) {
    const vinkel = dagensVinkel(u.datum)
    let rad = 0
    while (ut.some((p) => p.rad === rad && Math.min(Math.abs(p.vinkel - vinkel), 360 - Math.abs(p.vinkel - vinkel)) < 6)) rad++
    ut.push({ id: u.id, vinkel, rad, sort: u.datum < idag ? 'forsenad' : u.datum <= omEttAr ? 'snart' : 'senare' })
  }
  return ut
}

// Platserna runt ett ovalt bord, med lika långt mellan stolarna. Den första sitter mitt på bordets övre långsida.
export function platser(antal: number, rx: number, ry: number): { x: number; y: number }[] {
  const N = 720, langd: number[] = [0]
  const p = (i: number) => { const v = (i / N) * 2 * Math.PI - Math.PI / 2; return { x: rx * Math.cos(v), y: ry * Math.sin(v) } }
  for (let i = 1; i <= N; i++) { const a = p(i - 1), b = p(i); langd.push(langd[i - 1] + Math.hypot(b.x - a.x, b.y - a.y)) }
  return Array.from({ length: antal }, (_, k) => { const mal = (langd[N] * k) / antal; return p(langd.findIndex((l) => l >= mal - 1e-9)) })
}

export const initialer = (namn: string) => {
  const d = namn.trim().split(/\s+/).filter(Boolean)
  return (d.length > 1 ? d[0][0] + d[d.length - 1][0] : (d[0] ?? '').slice(0, 2)).toUpperCase()
}

export type Stapel = { ar: number; antal: number; kostnad: number; utanKostnad: number }
// Från i år och tio år framåt. Arbeten som skulle ha gjorts tidigare får egna år, högst tre bakåt.
export function tioArsplan(arbeten: { ar: number | null; kostnad: number | null }[], arNu: number): Stapel[] {
  const med = arbeten.filter((u): u is { ar: number; kostnad: number | null } => u.ar != null && u.ar >= arNu - 3 && u.ar <= arNu + 10)
  const forsta = Math.min(arNu, ...med.map((u) => u.ar))
  return Array.from({ length: arNu + 10 - forsta + 1 }, (_, i) => {
    const l = med.filter((u) => u.ar === forsta + i)
    return { ar: forsta + i, antal: l.length, kostnad: l.reduce((s, u) => s + (u.kostnad ?? 0), 0), utanKostnad: l.filter((u) => u.kostnad == null).length }
  })
}
