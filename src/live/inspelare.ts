// Inspelningen i webbläsaren. Ljudet sparas i delar om några minuter: varje del är en hel fil som kan skickas
// och skrivas ut för sig, medan mötet pågår. Blir nätet borta en stund väntar delarna och skickas sedan.

export const DEL_SEKUNDER = 300

// Den första typen webbläsaren kan spela in. Safari spelar in mp4, de flesta andra webm.
export function ljudtyp(): string {
  if (typeof MediaRecorder === 'undefined') return ''
  for (const t of ['audio/webm;codecs=opus', 'audio/mp4', 'audio/ogg;codecs=opus', 'audio/webm']) {
    try { if (MediaRecorder.isTypeSupported(t)) return t } catch { /* nästa */ }
  }
  return ''
}
export const kanSpelaIn = () => typeof navigator !== 'undefined' && !!navigator.mediaDevices?.getUserMedia && ljudtyp() !== ''

export type NyDel = { nr: number; ljud: Blob; startSekund: number; sekunder: number }

export class Inspelare {
  private strom: MediaStream
  private typ: string
  private delSekunder: number
  private ny: (d: NyDel) => void
  private inspelare: MediaRecorder | null = null
  private bitar: Blob[] = []
  private delStart = 0
  private timer: number | null = null
  private nr = 0
  private borjan = Date.now()
  // Går igenom när delen som spelas in nu är lämnad, också om den stoppades av sig själv.
  private delKlar: Promise<void> = Promise.resolve()
  private andrat: () => void
  pausad = false
  stoppad = false
  // Mikrofonen är borta: urdragen, avstängd eller tagen av ett annat program. Inget spelas in förrän den är tillbaka.
  bruten = false
  // Mikrofonen finns men ger inget ljud, till exempel under ett telefonsamtal.
  tyst = false

  constructor(o: { strom: MediaStream; delSekunder?: number; ny: (d: NyDel) => void; andrat?: () => void }) {
    this.strom = o.strom
    this.typ = ljudtyp()
    this.delSekunder = o.delSekunder ?? DEL_SEKUNDER
    this.ny = o.ny
    this.andrat = o.andrat ?? (() => {})
    this.lyssna()
  }

  private lyssna() {
    for (const t of this.strom.getAudioTracks()) {
      t.onended = () => this.bryt()
      t.onmute = () => { this.tyst = true; this.andrat() }
      t.onunmute = () => { this.tyst = false; this.andrat() }
    }
  }
  private bryt() {
    if (this.stoppad || this.bruten) return
    this.bruten = true
    if (this.timer) { clearTimeout(this.timer); this.timer = null }
    const r = this.inspelare
    if (r && r.state !== 'inactive') { try { r.stop() } catch { /* redan stoppad */ } }
    this.andrat()
  }
  // En ny mikrofon, eller samma igen. Det som redan är inspelat finns kvar som egna delar.
  async nyMikrofon(strom: MediaStream) {
    for (const t of this.strom.getAudioTracks()) { t.onended = t.onmute = t.onunmute = null }
    this.bruten = true
    await this.avslutaDel()
    this.strom.getTracks().forEach((t) => t.stop())
    this.strom = strom
    this.bruten = false; this.tyst = false
    this.lyssna()
    this.nyDel()
    this.andrat()
  }

  // Sekunder sedan inspelningen startade, pauserna medräknade, så att klockslagen i utskriften blir rätt.
  get sekunder() { return Math.floor((Date.now() - this.borjan) / 1000) }

  start() {
    this.borjan = Date.now()
    this.nyDel()
  }

  private nyDel() {
    if (this.stoppad || this.pausad || this.bruten) return
    if (!this.strom.getAudioTracks().some((t) => t.readyState === 'live')) { this.bryt(); return }
    this.bitar = []
    this.delStart = Date.now()
    let r: MediaRecorder
    try { r = new MediaRecorder(this.strom, { ...(this.typ ? { mimeType: this.typ } : {}), audioBitsPerSecond: 32000 }) }
    catch { this.bryt(); return }
    r.onerror = () => this.bryt()
    r.ondataavailable = (e) => { if (e.data && e.data.size > 0) this.bitar.push(e.data) }
    r.onstop = () => {
      const sekunder = Math.max(1, Math.round((Date.now() - this.delStart) / 1000))
      const ljud = new Blob(this.bitar, { type: r.mimeType || this.typ || 'audio/webm' })
      if (ljud.size > 0) {
        this.nr += 1
        this.ny({ nr: this.nr, ljud, startSekund: Math.round((this.delStart - this.borjan) / 1000), sekunder })
      }
      lamnad()
      this.nyDel()
    }
    let lamnad = () => {}
    try { r.start(10000) } catch { this.bryt(); return }
    this.inspelare = r
    this.delKlar = new Promise((klar) => { lamnad = klar })
    this.timer = window.setTimeout(() => { if (r.state !== 'inactive') r.stop() }, this.delSekunder * 1000)
  }

  private avslutaDel(): Promise<void> {
    if (this.timer) { clearTimeout(this.timer); this.timer = null }
    const r = this.inspelare
    if (r && r.state !== 'inactive') r.stop()
    return this.delKlar
  }

  async paus() {
    if (this.pausad || this.stoppad) return
    this.pausad = true
    await this.avslutaDel()
  }
  fortsatt() {
    if (!this.pausad || this.stoppad) return
    this.pausad = false
    this.nyDel()
  }
  // Den sista delen lämnas innan löftet går igenom. Mikrofonen stängs.
  async stopp() {
    if (this.stoppad) return
    this.stoppad = true
    await this.avslutaDel()
    this.strom.getTracks().forEach((t) => t.stop())
  }
  get antal() { return this.nr }
}

// Ljud som inte kommer från en mikrofon: ett lågt brus med några toner, för visningsläget och kontrollerna.
// Inget spelas upp i högtalarna.
export function pahittatLjud(): { strom: MediaStream; stang: () => void } {
  const ctx = new AudioContext()
  const ut = ctx.createMediaStreamDestination()
  const ton = ctx.createOscillator()
  const volym = ctx.createGain()
  ton.frequency.value = 220
  volym.gain.value = 0.05
  ton.connect(volym).connect(ut)
  ton.start()
  return { strom: ut.stream, stang: () => { try { ton.stop() } catch { /* redan stoppad */ } ctx.close().catch(() => {}) } }
}

/* ---------------------------------------------------------------- en inspelning från en annan app */

// En kort fil i en typ som tjänsten tar emot skickas som den är. En längre delas i bitar om tio minuter:
// den läses in i webbläsaren och skrivs om som wav i 16 kHz mono, som räcker för tal.
export const UPPLADD_DEL = 600

export async function langd(fil: Blob): Promise<number | null> {
  return new Promise((klar) => {
    const url = URL.createObjectURL(fil)
    const a = new Audio()
    const slut = (v: number | null) => { URL.revokeObjectURL(url); klar(v) }
    a.preload = 'metadata'
    a.onloadedmetadata = () => slut(Number.isFinite(a.duration) && a.duration > 0 ? a.duration : null)
    a.onerror = () => slut(null)
    window.setTimeout(() => slut(null), 8000)
    a.src = url
  })
}

function wav(prov: Float32Array, takt: number): Blob {
  const buf = new ArrayBuffer(44 + prov.length * 2)
  const v = new DataView(buf)
  const skriv = (o: number, t: string) => { for (let i = 0; i < t.length; i++) v.setUint8(o + i, t.charCodeAt(i)) }
  skriv(0, 'RIFF'); v.setUint32(4, 36 + prov.length * 2, true); skriv(8, 'WAVE'); skriv(12, 'fmt ')
  v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true); v.setUint32(24, takt, true)
  v.setUint32(28, takt * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); skriv(36, 'data'); v.setUint32(40, prov.length * 2, true)
  for (let i = 0; i < prov.length; i++) { const s = Math.max(-1, Math.min(1, prov[i])); v.setInt16(44 + i * 2, s < 0 ? s * 0x8000 : s * 0x7fff, true) }
  return new Blob([buf], { type: 'audio/wav' })
}

export async function delaLjudfil(fil: Blob, delSekunder = UPPLADD_DEL): Promise<{ ljud: Blob; startSekund: number; sekunder: number }[]> {
  const takt = 16000
  const ctx = new OfflineAudioContext(1, takt, takt)
  const ljud = await ctx.decodeAudioData(await fil.arrayBuffer())
  // Alla kanaler blir en.
  const n = ljud.length
  const mono = new Float32Array(n)
  for (let k = 0; k < ljud.numberOfChannels; k++) {
    const kanal = ljud.getChannelData(k)
    for (let i = 0; i < n; i++) mono[i] += kanal[i] / ljud.numberOfChannels
  }
  const per = delSekunder * ljud.sampleRate
  const ut: { ljud: Blob; startSekund: number; sekunder: number }[] = []
  for (let s = 0; s < n; s += per) {
    const bit = mono.subarray(s, Math.min(n, s + per))
    ut.push({ ljud: wav(bit, ljud.sampleRate), startSekund: Math.round(s / ljud.sampleRate), sekunder: Math.max(1, Math.round(bit.length / ljud.sampleRate)) })
  }
  return ut
}
