// Huset i tre dimensioner. Formerna och ljuset är gjorda i Blender (scripts/scen) och färdigbakade, så att även en
// telefon orkar visa dem. Här finns kameran, det som rör sig i varje rum och himlen som går från kväll till morgon.
import {
  AdditiveBlending, BackSide, BufferAttribute, BufferGeometry, BoxGeometry, CanvasTexture, Color, DoubleSide, FrontSide, Group, LatheGeometry,
  LinearFilter, LinearMipmapLinearFilter, Mesh, MeshBasicMaterial, MeshStandardMaterial, PerspectiveCamera, PlaneGeometry, PMREMGenerator, Points,
  Scene, ShaderMaterial, SphereGeometry, Sprite, SpriteMaterial, SRGBColorSpace, Texture, Vector2, Vector3, WebGLRenderer,
} from 'three'

const FILER = import.meta.glob('./hus/*.{hus,webp}', { query: '?url', import: 'default', eager: true }) as Record<string, string>
const fil = (namn: string) => FILER[`./hus/${namn}`]

const B = 5.4, V = 0.26, VAN = 3.4, X = (B + V) / 2, HB = B + 1.5 * V, TOPP = 3 * VAN
export const RUM = ['trapphus', 'kassor', 'sparren', 'styrelserum', 'arkiv', 'revisor', 'vind'] as const
type Rum = (typeof RUM)[number]
const PLATS: Record<Rum, [number, number]> = { trapphus: [-X, 0], kassor: [X, 0], sparren: [-X, VAN], styrelserum: [X, VAN], arkiv: [-X, 2 * VAN], revisor: [X, 2 * VAN], vind: [0, TOPP] }

type Bit = { namn: string; sort: string; n: number; t: number; min: number[]; om: number; i4: boolean; p: number; u?: number; no?: number; ix: number; lampor?: number[][] }
type Vy = { x: number; y: number; z: number; w: number; h: number; vrid: number; lut: number }

// Vad kameran tittar på i varje kapitel, när man kommer in och när man går vidare. w och h är det som ska få plats, i meter.
const rumsvy = (r: Rum, a: Partial<Vy>, b: Partial<Vy>): [Vy, Vy] => {
  const [x, y] = PLATS[r]
  const bas = { x: 0, y: 1.55, z: 0, w: 5.9, h: 3.5, vrid: 0, lut: 0.03 }
  const ut = (d: Partial<Vy>) => { const v = { ...bas, ...d }; return { ...v, x: v.x + x, y: v.y + y } }
  return [ut(a), ut(b)]
}
const VYER: [Vy, Vy][] = [
  [{ x: 0, y: 6.7, z: 0, w: 14.4, h: 15.6, vrid: -0.2, lut: -0.02 }, { x: 0, y: 6.6, z: 0, w: 13.6, h: 14.8, vrid: -0.08, lut: 0 }],
  [{ x: 0, y: 6.6, z: 0, w: 13.4, h: 15, vrid: -0.05, lut: 0.02 }, { x: 0, y: 6.6, z: 0, w: 12.6, h: 14.4, vrid: 0.12, lut: 0.05 }],
  rumsvy('trapphus', { vrid: -0.2, w: 6.3 }, { x: -0.45, y: 1.6, z: -2, w: 4.1, h: 2.5, vrid: 0.07 }),
  rumsvy('kassor', { vrid: 0.2, w: 6.3, lut: 0.12 }, { x: 0.15, y: 1.15, z: -1.6, w: 3.0, h: 1.9, vrid: -0.06, lut: 0.3 }),
  rumsvy('sparren', { vrid: -0.2, w: 6.3 }, { x: -0.3, y: 1.35, z: -1.6, w: 3.7, h: 2.3, vrid: 0.1, lut: 0.05 }),
  rumsvy('styrelserum', { vrid: 0.2, w: 6.3, lut: 0.08 }, { x: 0, y: 1.45, z: -1.9, w: 4.0, h: 2.5, vrid: -0.07, lut: 0.1 }),
  rumsvy('arkiv', { vrid: -0.2, w: 6.3 }, { x: 0.35, y: 1.6, z: -2.6, w: 3.7, h: 2.35, vrid: 0.1, lut: 0.05 }),
  rumsvy('revisor', { vrid: 0.2, w: 6.3 }, { x: -0.35, y: 1.35, z: -1.8, w: 3.6, h: 2.25, vrid: -0.1, lut: 0.07 }),
  rumsvy('vind', { vrid: -0.2, w: 6.6, h: 3.9, y: 1.7 }, { x: 0.35, y: 1.5, z: -2, w: 4.6, h: 2.8, vrid: 0.09 }),
  [{ x: 0, y: 6.7, z: 0, w: 14.2, h: 15.4, vrid: 0.16, lut: 0.02 }, { x: 0, y: 6.9, z: 0, w: 16.5, h: 17.5, vrid: 0.02, lut: 0 }],
]
export const KAPITEL = VYER.length

const lin = (a: number, b: number, t: number) => a + (b - a) * t
const inom = (t: number) => Math.min(1, Math.max(0, t))
const mjuk = (t: number) => { const x = inom(t); return x * x * x * (x * (6 * x - 15) + 10) }
const mellan = (t: number, a: number, b: number) => mjuk((t - a) / (b - a))

const FORST = ['fasadV', 'fasadH', 'stomme', 'gata']
/** Börjar hämta huset utifrån, så att det ligger i webbläsarens lager när det ska ritas. */
export function forhamta(liten: boolean) { for (const n of FORST) for (const f of [n + '.hus', n + (liten ? '-liten' : '') + '.webp']) void fetch(fil(f)).catch(() => {}) }

async function hamtaDel(namn: string, liten: boolean): Promise<{ bitar: Bit[]; buf: ArrayBuffer; bild: Texture }> {
  const form = async () => {
    const svar = await fetch(fil(namn + '.hus'))
    if (!svar.ok || !svar.body) throw new Error(namn)
    const buf = await new Response(svar.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()
    const langd = new DataView(buf).getUint32(0, true)
    return { bitar: JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, langd))) as Bit[], buf: buf.slice(4 + langd) }
  }
  const [f, bild] = await Promise.all([form(), hamtaBild(namn + (liten ? '-liten' : '') + '.webp')])
  return { ...f, bild }
}

async function hamtaBild(namn: string): Promise<Texture> {
  const blob = await (await fetch(fil(namn))).blob()
  const t = new Texture(await createImageBitmap(blob, { colorSpaceConversion: 'none' }))
  t.colorSpace = SRGBColorSpace; t.flipY = false; t.minFilter = LinearMipmapLinearFilter; t.magFilter = LinearFilter; t.anisotropy = 4; t.needsUpdate = true
  return t
}

function form(b: Bit, buf: ArrayBuffer): BufferGeometry {
  const g = new BufferGeometry()
  const q = new Uint16Array(buf, b.p, b.n * 3), p = new Float32Array(b.n * 3)
  for (let i = 0; i < b.n * 3; i++) p[i] = b.min[i % 3] + (q[i] / 65535) * b.om
  g.setAttribute('position', new BufferAttribute(p, 3))
  if (b.u !== undefined) {
    const u = new Uint16Array(buf, b.u, b.n * 2), ut = new Uint16Array(b.n * 2)
    for (let i = 0; i < b.n * 2; i++) ut[i] = i % 2 ? 65535 - u[i] : u[i]
    g.setAttribute('uv', new BufferAttribute(ut, 2, true))
  }
  if (b.no !== undefined) {
    const n = new Int8Array(buf, b.no, b.n * 3), ut = new Float32Array(b.n * 3)
    for (let i = 0; i < b.n * 3; i++) ut[i] = n[i] / 127
    g.setAttribute('normal', new BufferAttribute(ut, 3))
  }
  g.setIndex(new BufferAttribute(b.i4 ? new Uint32Array(buf, b.ix, b.t) : new Uint16Array(buf, b.ix, b.t), 1))
  return g
}

/** En del av huset: ett rum, en fasadhalva, stommen eller gatan. ljus går från 0 (släckt) till 1 (tänt). */
class Del {
  grupp = new Group()
  ror: Record<string, Mesh> = {}
  rutor: Mesh<BufferGeometry, ShaderMaterial>[] = []
  private bas: { m: MeshBasicMaterial; c: Color }[] = []
  private metall: MeshStandardMaterial[] = []
  private sken: SpriteMaterial[] = []
  ljus = 0
  tona(ljus: number, natt: Color, dag: Color) {
    this.ljus = ljus
    for (const { m, c } of this.bas) m.color.copy(natt).lerp(dag, ljus).multiply(c)
    for (const m of this.metall) m.envMapIntensity = 0.15 + ljus * 1.35
    for (const s of this.sken) s.opacity = ljus * 0.75
  }
  /** Allt som står framför huset på trottoaren kan lösas upp, prick för prick. Marken ligger kvar. */
  losUpp(hur: { value: number }) {
    const m = this.bas[0].m
    m.onBeforeCompile = (s) => {
      s.uniforms.bortom = hur
      s.vertexShader = 'varying vec3 vPlats;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vPlats=position;')
      s.fragmentShader = 'varying vec3 vPlats; uniform float bortom;\n' + s.fragmentShader.replace('#include <clipping_planes_fragment>', 'if(bortom>0. && vPlats.z>1.7 && vPlats.y>-.5 && fract(52.9829*fract(dot(gl_FragCoord.xy,vec2(.06711,.00584))))<bortom) discard;\n#include <clipping_planes_fragment>')
    }
  }
  dampa(k: number) { for (const s of this.sken) s.opacity *= k; for (const o of this.grupp.children) if (o instanceof Mesh && o.material !== this.bas[0].m) o.visible = k > 0.5 }
  bygg(bitar: Bit[], buf: ArrayBuffer, bild: Texture, papper: Map<string, Texture>, skenbild: Texture) {
    const bak = new MeshBasicMaterial({ map: bild }); this.bas.push({ m: bak, c: new Color(1, 1, 1) })
    for (const b of bitar) {
      if (b.sort === 'lampor') {
        for (const [x, y, z, r] of b.lampor ?? []) {
          const m = new SpriteMaterial({ map: skenbild, blending: AdditiveBlending, depthWrite: false, transparent: true, color: 0xffb765 })
          const s = new Sprite(m); s.position.set(x, y, z + r); s.scale.setScalar(r * 9); this.sken.push(m); this.grupp.add(s)
        }
        continue
      }
      const g = form(b, buf)
      let m: MeshBasicMaterial | MeshStandardMaterial | ShaderMaterial
      if (b.sort === 'bak') m = bak
      else if (b.sort === 'metall') { m = new MeshStandardMaterial({ color: 0xd9a951, metalness: 1, roughness: 0.27, side: DoubleSide }); this.metall.push(m) }
      else if (b.sort === 'ljus') { m = new MeshBasicMaterial(); this.bas.push({ m, c: new Color(b.namn === 'glod' || b.namn.startsWith('d_eld') ? 0xff9a42 : b.namn === 'rodljus' ? 0xff5a3c : 0xffe2b0) }) }
      else if (b.sort === 'ruta') m = rutmaterial(b)
      else { m = new MeshBasicMaterial({ map: papper.get(b.sort) ?? null, side: DoubleSide }); this.bas.push({ m, c: new Color(1, 0.94, 0.84) }) }
      const o = new Mesh(g, m); this.grupp.add(o)
      if (b.sort === 'ruta') this.rutor.push(o as Mesh<BufferGeometry, ShaderMaterial>)
      if (b.namn.startsWith('d_')) { this.ror[b.namn.slice(2) + (this.ror[b.namn.slice(2)] ? '-metall' : '')] = o; g.computeBoundingBox(); const c = g.boundingBox!.getCenter(new Vector3()); g.translate(-c.x, -c.y, -c.z); o.position.copy(c); o.userData.hem = c.clone() }
      if (b.namn.startsWith('d_eld') || b.namn === 'rodljus') this.ror[b.namn.replace('d_', '')] = o
    }
  }
}

// Ett fönster sett från gatan: varmt ljus, en gardin och en lampa bakom glaset.
function rutmaterial(b: Bit) {
  return new ShaderMaterial({
    uniforms: { pa: { value: 0 }, min: { value: new Vector3(...b.min) }, om: { value: b.om }, fro: { value: (Math.abs(b.min[0] * 7.31 + b.min[1] * 3.17) % 1) } },
    vertexShader: 'varying vec3 p; uniform vec3 min; uniform float om; void main(){ p=(position-min)/om; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    fragmentShader: `varying vec3 p; uniform float pa; uniform float fro;
      void main(){ float x=p.x/.655, y=p.y; vec3 varm=mix(vec3(1.,.80,.47),vec3(.93,.52,.20),smoothstep(.05,1.,y));
        float lx=mix(.28,.72,fro); varm+=vec3(1.,.78,.42)*.55*exp(-14.*(pow((x-lx)*.62,2.)+pow(y-.34,2.)));
        float k=.17+.10*smoothstep(.2,1.,y); float gardin=1.-smoothstep(k-.02,k+.02,min(x,1.-x)); float veck=.86+.14*sin(x*95.);
        varm*=mix(1.,.66*veck,gardin); vec3 kall=mix(vec3(.045,.065,.13),vec3(.13,.18,.32),y);
        gl_FragColor=vec4(mix(kall,varm,pa),1.); #include <colorspace_fragment>
      }`.replace('#include', '\n#include').replace('<colorspace_fragment>', '<colorspace_fragment>\n'),
  })
}

function skenbild(): Texture {
  const c = document.createElement('canvas'); c.width = c.height = 128
  const g = c.getContext('2d')!, r = g.createRadialGradient(64, 64, 0, 64, 64, 64)
  r.addColorStop(0, 'rgba(255,255,255,.9)'); r.addColorStop(0.18, 'rgba(255,255,255,.42)'); r.addColorStop(0.5, 'rgba(255,255,255,.1)'); r.addColorStop(1, 'rgba(255,255,255,0)')
  g.fillStyle = r; g.fillRect(0, 0, 128, 128)
  return new CanvasTexture(c)
}

function stampelbild(text: string, farg: string): Texture {
  const c = document.createElement('canvas'); c.width = 512; c.height = 200
  const g = c.getContext('2d')!; g.strokeStyle = g.fillStyle = farg; g.lineWidth = 12; g.strokeRect(14, 14, 484, 172)
  g.font = '600 84px "Jost Variable", sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, 256, 106)
  const t = new CanvasTexture(c); t.colorSpace = SRGBColorSpace; t.anisotropy = 4; return t
}

const HIMMEL = `varying vec3 r; uniform float tid; uniform float t; uniform vec3 mane;
  float slump(vec2 p){ return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453); }
  void main(){ vec3 d=normalize(r); float h=clamp(d.y*1.35+.10,0.,1.);
    vec3 kv=mix(vec3(.66,.40,.30),vec3(.36,.27,.42),smoothstep(.0,.17,h)); kv=mix(kv,vec3(.115,.145,.31),smoothstep(.10,.38,h)); kv=mix(kv,vec3(.032,.045,.12),smoothstep(.34,.95,h));
    vec3 mo=mix(vec3(1.,.63,.34),vec3(.90,.49,.38),smoothstep(.0,.17,h)); mo=mix(mo,vec3(.42,.42,.60),smoothstep(.12,.46,h)); mo=mix(mo,vec3(.15,.25,.50),smoothstep(.40,1.,h));
    vec3 c=mix(kv,mo,tid);
    vec2 q=d.xy/max(.2,-d.z)*46.; vec2 ruta=floor(q); float s=slump(ruta); vec2 u=fract(q)-.5-vec2(slump(ruta+3.1)-.5,slump(ruta+7.7)-.5)*.7;
    float st=step(.90,s)*smoothstep(.075,.0,length(u))*(.55+.45*sin(t*1.4+s*60.))*smoothstep(.16,.5,h); c+=vec3(.95,.93,.85)*st*(1.-tid);
    vec3 m=normalize(mane); float a=distance(d,m); float skiva=smoothstep(.040,.0375,a); float skugga=smoothstep(.036,.041,distance(d,normalize(mane+vec3(.018,.013,0.))));
    c=mix(c,vec3(1.,.95,.83),skiva*skugga*(1.-tid)); c+=vec3(.9,.8,.6)*.16*exp(-a*13.)*(1.-tid);
    vec3 so=normalize(vec3(-.5,.02,-1.)); c+=vec3(1.,.72,.42)*.55*exp(-distance(d,so)*3.2)*tid;
    gl_FragColor=vec4(c,1.);
    #include <colorspace_fragment>
  }`

export type Lage = { kapitel: number; k: number; till: number; s: number; pekare: [number, number] }

export class Hus3D {
  private r: WebGLRenderer
  private scen = new Scene()
  private kam = new PerspectiveCamera(30, 1, 0.3, 220)
  private delar: Record<string, Del> = {}
  private papper = new Map<string, Texture>()
  private himmel: ShaderMaterial
  private sken = skenbild()
  private kupa!: Mesh<BufferGeometry, ShaderMaterial>
  private marken: Mesh[] = []
  private stopp!: Mesh
  private damm: Points
  private vy: Vy = { ...VYER[0][0] }
  private yta = { x: 0.7, y: 0.5, b: 0.6, h: 0.9 }
  private nu = { oppen: 0, tid: 0, k: 0 }
  private lampor: Record<string, number> = {}
  private forsta = true
  private synlig = 1
  private bortom = { value: 0 }   // hur mycket av träden, bänkarna och lyktorna som har lösts upp
  private bredd = 0
  private hojd = 0
  private punkter = 1
  private slo: number[] = []
  smal = false

  constructor(private duk: HTMLCanvasElement, private liten: boolean, tvinga: boolean) {
    this.r = new WebGLRenderer({ canvas: duk, antialias: true, powerPreference: 'high-performance', failIfMajorPerformanceCaveat: !tvinga })
    this.r.setClearColor(0x0b1020)
    const pm = new PMREMGenerator(this.r), miljo = miljoscen(); this.scen.environment = pm.fromScene(miljo, 0.03).texture; pm.dispose()
    this.himmel = new ShaderMaterial({ side: BackSide, depthWrite: false, uniforms: { tid: { value: 0 }, t: { value: 0 }, mane: { value: new Vector3() } }, vertexShader: 'varying vec3 r; void main(){ r=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }', fragmentShader: HIMMEL })
    const h = new Mesh(new SphereGeometry(150, 32, 20), this.himmel); h.renderOrder = -1; this.scen.add(h)
    const n = 90, p = new Float32Array(n * 3); for (let i = 0; i < n; i++) { p[i * 3] = Math.random(); p[i * 3 + 1] = Math.random(); p[i * 3 + 2] = Math.random() }
    const g = new BufferGeometry(); g.setAttribute('position', new BufferAttribute(p, 3))
    this.damm = new Points(g, new ShaderMaterial({
      transparent: true, depthWrite: false, blending: AdditiveBlending, uniforms: { t: { value: 0 }, plats: { value: new Vector3() }, styrka: { value: 0 }, px: { value: 1 } },
      vertexShader: 'uniform float t; uniform vec3 plats; uniform float px; varying float a; void main(){ vec3 q=fract(position+vec3(sin(t*.05+position.y*6.)*.05,t*.012*(.5+position.x),0.)); a=sin(q.y*3.14159)*(.4+.6*fract(position.x*17.)); vec4 v=modelViewMatrix*vec4(plats+(q-vec3(.5,0.,.85))*vec3(5.,3.,4.2),1.); gl_Position=projectionMatrix*v; gl_PointSize=px*18./-v.z*(.5+position.z); }',
      fragmentShader: 'varying float a; uniform float styrka; void main(){ float d=length(gl_PointCoord-.5); gl_FragColor=vec4(1.,.84,.58,smoothstep(.5,.0,d)*a*styrka*.5); }',
    })); this.damm.frustumCulled = false; this.scen.add(this.damm)
  }

  /** Hämtar gatan och huset först, sedan rummen i den ordning man går genom dem. */
  async ladda(klart: () => void) {
    const lagg = async (namn: string) => {
      const d = await hamtaDel(namn, this.liten), del = new Del(); del.bygg(d.bitar, d.buf, d.bild, this.papper, this.sken)
      this.r.initTexture(d.bild)
      if (namn === 'fasadV' || namn === 'fasadH') { const s = namn === 'fasadV' ? -1 : 1; const g = new Group(); g.position.set(s * HB, 0, 0); del.grupp.position.set(-s * HB, 0, 0); g.add(del.grupp); this.scen.add(g); del.grupp.userData.gangjarn = g } else this.scen.add(del.grupp)
      if (namn === 'gata') del.losUpp(this.bortom)
      this.delar[namn] = del
      if (namn in PLATS) this.tillbehor(namn as Rum)
      return del
    }
    await Promise.all(FORST.map(lagg))
    klart()
    await Promise.all(['faktura', 'bluff', 'protokoll', 'rapport', 'anslag', 'urtavla', 'tavla1', 'tavla2', 'tavla3'].map(async (n) => { this.papper.set(n, await hamtaBild('p-' + n + '.webp')) }))
    await document.fonts?.load('600 84px "Jost Variable"').catch(() => {})
    for (const r of RUM) { await lagg(r); await new Promise((k) => setTimeout(k, 40)) }   // ett andetag mellan rummen, så att sidan går att rulla under tiden
  }

  // Det som inte är bakat: glaskupan över den falska fakturan och stämplarna.
  private tillbehor(r: Rum) {
    const [cx, cy] = PLATS[r]
    if (r === 'sparren') {
      const pr: Vector2[] = [new Vector2(0.44, 0), new Vector2(0.44, 0.75)]; for (let i = 1; i <= 14; i++) { const a = (i / 14) * Math.PI / 2; pr.push(new Vector2(0.44 * Math.cos(a), 0.75 + 0.44 * Math.sin(a))) }
      this.kupa = new Mesh(new LatheGeometry(pr, 48), new ShaderMaterial({
        transparent: true, depthWrite: false, side: DoubleSide, uniforms: { ljus: { value: 1 } },
        vertexShader: 'varying vec3 n; varying vec3 v; void main(){ vec4 p=modelViewMatrix*vec4(position,1.); n=normalize(normalMatrix*normal); v=normalize(-p.xyz); gl_Position=projectionMatrix*p; }',
        fragmentShader: 'varying vec3 n; varying vec3 v; uniform float ljus; void main(){ float f=pow(1.-abs(dot(n,v)),2.4); float b=smoothstep(.94,1.,dot(reflect(-v,n),normalize(vec3(-.55,.55,.62)))); gl_FragColor=vec4(mix(vec3(.62,.76,1.),vec3(1.,.95,.85),b),(f*.75+.05+b*.6)*ljus); }',
      })); this.kupa.position.set(cx + 0.35, cy + 0.915, -1.75); this.kupa.renderOrder = 3; this.scen.add(this.kupa)
      this.stopp = new Mesh(new PlaneGeometry(0.62, 0.242), new MeshBasicMaterial({ map: stampelbild('Spärrad', '#a53e2d'), transparent: true, opacity: 0, side: FrontSide }))
      this.stopp.position.set(cx + 0.35, cy + 1.3, -1.7); this.stopp.rotation.z = 0.2; this.stopp.renderOrder = 2; this.scen.add(this.stopp)
    }
    if (r === 'kassor') {
      const t = stampelbild('Attesterad', '#23513f')
      for (const i of [0, 1]) {
        const m = new Mesh(new PlaneGeometry(0.25, 0.098), new MeshBasicMaterial({ map: t, transparent: true, opacity: 0 }))
        m.rotation.set(-Math.PI / 2, 0, i ? -0.1 : 0.12); m.position.set(cx + 0.2, cy + 0.866 + i * 0.001, -1.84 + i * 0.2); m.renderOrder = 2; this.marken.push(m); this.scen.add(m)
      }
    }
  }

  /** b och h är ytan som ritas, synlig höjden som alltid syns också när webbläsarens fält är framme. */
  mata(b: number, h: number, synlig: number) {
    this.bredd = b; this.hojd = h; this.synlig = synlig; this.smal = b / synlig < 1
    this.punkter = Math.min(window.devicePixelRatio || 1, this.liten ? 1.75 : 2); this.storlek()
  }
  private storlek() { this.r.setPixelRatio(this.punkter); this.r.setSize(this.bredd, this.hojd, false); this.kam.aspect = this.bredd / this.hojd }

  // Var på skärmen huset står, i andelar. Texten står alltid ute i natten bredvid rummet.
  private ruta(kap: number) { const r = this.plats(kap), f = this.synlig / this.hojd; return { x: r.x, y: r.y * f, b: r.b, h: r.h * f } }
  private plats(kap: number) {
    // Låga telefoner, och vanliga där webbläsarens fält tar plats: rummet högre upp, och huset i första bilden under knapparna.
    if (this.smal && this.synlig < 760) {
      const f = this.bredd / this.synlig
      return kap === 0 ? { x: 0.5, y: Math.min(1.2, Math.max(0.81, 1.76 * f)), b: 1.1, h: 1.093 * f } : kap === KAPITEL - 1 ? { x: 0.5, y: 0.39, b: 1.16, h: 0.58 } : kap === 1 ? { x: 0.5, y: 0.235, b: 0.98, h: 0.37 } : { x: 0.5, y: 0.225, b: 1.02, h: 0.34 }
    }
    if (this.smal) return kap === 0 ? { x: 0.5, y: 0.805, b: 1.1, h: 0.505 } : kap === KAPITEL - 1 ? { x: 0.5, y: 0.43, b: 1.22, h: 0.66 } : kap === 1 ? { x: 0.5, y: 0.34, b: 0.98, h: 0.5 } : { x: 0.5, y: 0.325, b: 1.06, h: 0.44 }
    if (kap === 0) return { x: 0.71, y: 0.555, b: 0.56, h: 0.83 }   // spiran går fri från menyn
    if (kap === 1 || kap === KAPITEL - 1) return { x: 0.71, y: 0.52, b: 0.56, h: 0.9 }
    const hoger = kap >= 2 && PLATS[RUM[kap - 2]][0] > 0
    return hoger ? { x: 0.34, y: 0.52, b: 0.64, h: 0.86 } : { x: 0.66, y: 0.52, b: 0.64, h: 0.86 }
  }

  /** Ritar en bild. dt är sekunder sedan förra. */
  rita(l: Lage, t: number, dt: number) {
    const f = this.forsta ? 1 : 1 - Math.exp(-dt * 5.5), fl = this.forsta ? 1 : 1 - Math.exp(-dt * 3.4)
    this.forsta = false
    const blanda = (a: Vy, b: Vy, s: number) => { const u = {} as Vy; for (const n of ['x', 'y', 'z', 'w', 'h', 'vrid', 'lut'] as const) u[n] = lin(a[n], b[n], s); return u }
    const s = mjuk(l.s), har = blanda(VYER[l.kapitel][0], VYER[l.kapitel][1], l.k), mal = l.s > 0 ? blanda(har, VYER[l.till][l.till > l.kapitel ? 0 : 1], s) : har
    if (l.s > 0 && l.kapitel > 1 && l.till < KAPITEL - 1) { const ut = 1 + 0.75 * Math.sin(Math.PI * s); mal.w *= ut; mal.h *= ut }
    const r0 = this.ruta(l.kapitel), r1 = this.ruta(l.till), y = this.yta
    for (const n of ['x', 'y', 'z', 'w', 'h', 'vrid', 'lut'] as const) this.vy[n] = lin(this.vy[n], mal[n], f)
    for (const n of ['x', 'y', 'b', 'h'] as const) y[n] = lin(y[n], lin(r0[n], r1[n], s), f)
    this.nu.k = lin(this.nu.k, l.k, f)

    // Kameran
    const v = this.vy, tan = Math.tan((this.kam.fov * Math.PI) / 360), av = Math.max(v.h / y.h, v.w / (y.b * this.kam.aspect)) / (2 * tan)
    const vrid = v.vrid + l.pekare[0] * 0.05, lut = v.lut + l.pekare[1] * -0.025 + 0.012
    this.kam.position.set(v.x + Math.sin(vrid) * av, v.y + Math.sin(lut) * av, v.z + Math.cos(vrid) * Math.cos(lut) * av)
    this.kam.lookAt(v.x, v.y, v.z)
    this.kam.setViewOffset(this.bredd, this.hojd, (0.5 - y.x) * this.bredd, (0.5 - y.y) * this.hojd, this.bredd, this.hojd)
    this.kam.updateProjectionMatrix()

    // Fasaden öppnas mellan första och andra kapitlet och stängs igen när det blir morgon.
    const i = l.kapitel + (l.s > 0 ? (l.till - l.kapitel) * s : 0), sist = KAPITEL - 1
    const oppna = l.kapitel === 0 ? s * 0.45 : l.kapitel === 1 ? 0.45 + 0.55 * mellan(l.k, 0, 0.45) : l.kapitel === sist ? 1 - mellan(l.k, -0.1, 0.4) : 1
    this.nu.oppen = lin(this.nu.oppen, l.till === 0 && l.kapitel === 1 ? 0.45 * (1 - s) : oppna, fl)
    this.nu.tid = lin(this.nu.tid, l.kapitel === sist ? lin(0.55, 1, l.k) : l.till === sist ? s * 0.55 : 0, fl)
    const tid = this.nu.tid
    for (const [n, tecken] of [['fasadV', -1], ['fasadH', 1]] as const) { const g = this.delar[n]?.grupp.userData.gangjarn as Group | undefined; if (g) g.rotation.y = tecken * mjuk(this.nu.oppen) * 2.62 }

    // Ljuset: det rum man är i lyser, de andra vilar.
    const natt = new Color(0.1, 0.125, 0.22), dag = new Color(1, 1, 1), ute = new Color(1 + tid * 0.75, 1 + tid * 0.5, 1 + tid * 0.28)
    RUM.forEach((n, j) => {
      const avst = Math.abs(i - (j + 2)), mal = i <= 1 ? (i < 0.25 ? 0 : mellan(l.kapitel === 1 ? l.k : s * 0.3 - 0.1, 0.1 + j * 0.09, 0.3 + j * 0.09)) : i > sist - 1 ? 1 : Math.max(0.2, 1 - avst * 0.85)
      this.lampor[n] = lin(this.lampor[n] ?? 0, mal, fl); const d = this.delar[n]
      if (d) { d.tona(this.lampor[n], natt, dag); d.grupp.visible = this.nu.oppen > 0.01 }
    })
    for (const n of ['stomme', 'gata', 'fasadV', 'fasadH']) this.delar[n]?.tona(1, natt, ute)
    let nr = 0
    for (const n of ['fasadV', 'fasadH']) for (const o of this.delar[n]?.rutor ?? []) { nr++; o.material.uniforms.pa.value = mjuk((t - 0.25 - ((nr * 5) % 14) * 0.13) / 0.7) }

    // Träden, bänkarna och lyktorna på gatan löses upp när kameran går in i huset, så att de inte skymmer rummen.
    this.bortom.value = mellan(i, 1.05, 1.5) * (1 - mellan(i, sist - 0.55, sist - 0.1))
    this.delar.gata?.dampa(1 - this.bortom.value)

    this.rorelser(l, t, i)
    this.himmel.uniforms.mane.value.set(this.smal ? 0.315 : -0.15, this.smal ? 0.31 : 0.29, -1)
    this.himmel.uniforms.tid.value = tid; this.himmel.uniforms.t.value = t
    const rum = RUM[Math.min(6, Math.max(0, Math.round(i) - 2))], dm = (this.damm.material as ShaderMaterial).uniforms
    dm.t.value = t; dm.plats.value.set(PLATS[rum][0], PLATS[rum][1], 0); dm.px.value = this.punkter; dm.styrka.value = i > 1.6 && i < sist - 0.6 ? 1 - Math.min(1, Math.abs(i - Math.round(i)) * 2.4) : 0
    this.r.render(this.scen, this.kam)
    this.anpassa(dt)
  }

  // Det som händer i varje rum medan man läser. a är hur långt man har kommit i rummet.
  private rorelser(l: Lage, t: number, i: number) {
    const i_rum = (r: Rum) => { const nr = RUM.indexOf(r) + 2; return l.kapitel === nr ? this.nu.k : i > nr ? 1 : 0 }
    const flytta = (o: Mesh | undefined, x: number, y: number, z: number) => { if (o) { const h = o.userData.hem as Vector3; o.position.set(h.x + x, h.y + y, h.z + z) } }
    const t1 = this.delar.trapphus?.ror, a1 = i_rum('trapphus')
    if (t1) for (let n = 0; n < 4; n++) {
      const o = t1[`brev${n}`]; if (!o) continue
      const s = mellan(a1, 0.12 + n * 0.17, 0.42 + n * 0.17), h = o.userData.hem as Vector3, [cx, cy] = PLATS.trapphus
      const mal = new Vector3(cx - 1.35 - 0.585 + (n % 4) * 0.39, cy + 1.2 + ((n * 2) % 3) * 0.36, -4.02)
      o.position.set(lin(h.x, mal.x, s), lin(h.y + Math.sin(t * 0.9 + n * 1.7) * 0.05, mal.y, s) + Math.sin(Math.PI * s) * 0.3, lin(h.z, mal.z, s))
      o.rotation.set(Math.sin(t * 0.7 + n) * 0.1 * (1 - s), Math.sin(t * 0.5 + n * 2) * 0.16 * (1 - s), Math.sin(t * 0.6 + n) * 0.06 * (1 - s) + 0.2 * (1 - s) * (n % 2 ? 1 : -1)); o.scale.setScalar(1 - s * 0.45); o.visible = s < 0.985
    }
    const k = this.delar.kassor?.ror, a2 = i_rum('kassor')
    if (k) {
      const slag = (c: number) => Math.max(0, 1 - Math.abs(a2 - c) / 0.11), n1 = mjuk(slag(0.34)), n2 = mjuk(slag(0.68)), z = mellan(a2, 0.42, 0.56) * 0.2, bort = mellan(a2, 0.8, 1)
      const dy = Math.sin(t * 1.1) * 0.012 * (1 - Math.max(n1, n2)) - 0.325 * Math.max(n1, n2) + bort * 0.1
      for (const o of ['stampel', 'stampel-metall']) flytta(k[o], -0.02 + bort * 0.42, dy, -0.2 + z)
      this.marken.forEach((m, n) => { (m.material as MeshBasicMaterial).opacity = (n ? a2 > 0.68 : a2 > 0.34) ? 0.92 * Math.max(0.15, this.lampor.kassor) : 0 })
    }
    const sp = this.delar.sparren?.ror, a3 = i_rum('sparren')
    if (sp) {
      const ner = mellan(a3, 0.14, 0.52); this.kupa.position.y = PLATS.sparren[1] + 0.915 + (1 - ner) * 1.15; this.kupa.material.uniforms.ljus.value = this.lampor.sparren * mellan(a3, 0.02, 0.2)
      const m = this.stopp.material as MeshBasicMaterial, st = mellan(a3, 0.54, 0.62); m.opacity = st * 0.95 * this.lampor.sparren; this.stopp.scale.setScalar(1.5 - 0.5 * st)
      const lur = mellan(a3, 0.62, 0.8), skak = a3 > 0.4 && a3 < 0.64 ? Math.sin(t * 60) * 0.006 * (Math.sin(t * 5) > -0.2 ? 1 : 0) : 0
      for (const n of ['lur', 'lur-metall']) { flytta(sp[n], skak, lur * 0.34 + Math.abs(skak), lur * 0.1); if (sp[n]) sp[n].rotation.z = lur * 0.55 }
    }
    const st = this.delar.styrelserum?.ror, a4 = i_rum('styrelserum')
    if (st) {
      const upp = mellan(a4, 0.36, 0.8), p = st.protokoll; if (p) { flytta(p, 0, lin(-1.05, 0, upp) + Math.sin(t * 0.9) * 0.012 * upp, 0); p.scale.setScalar(lin(0.32, 1, upp)); p.rotation.y = (1 - upp) * 0.9; p.visible = upp > 0.02 }
      if (st.rodljus) (st.rodljus.material as MeshBasicMaterial).color.multiplyScalar(0.62 + 0.38 * Math.sin(t * 3.2))
    }
    const ar = this.delar.arkiv?.ror, a5 = i_rum('arkiv')
    if (ar) { const ut = mellan(a5, 0.22, 0.62); for (const n of Object.keys(ar)) if (n.startsWith('parm')) { flytta(ar[n], lin(0, 0.08, ut), ut * 0.09, lin(-0.24, 0.62, ut)); ar[n].rotation.y = ut * -0.38 } }
    const re = this.delar.revisor?.ror, a6 = i_rum('revisor')
    if (re) {
      const q = mellan(a6, 0.1, 0.9); flytta(re.glas, lin(-0.52, 0.06, q), Math.sin(q * Math.PI * 2) * 0.14 + 0.06 + Math.sin(t) * 0.008, 0.02)
      for (let n = 0; n < 5; n++) { const e = re['eld' + n]; if (e) { const h = 0.82 + 0.26 * Math.sin(t * 9 + n * 2.1) * Math.sin(t * 5.3 + n); e.scale.set(1, h, 1); flytta(e, 0, (h - 1) * 0.12, 0) } }
    }
    const vi = this.delar.vind?.ror, a7 = i_rum('vind')
    if (vi) {
      if (vi.visare) { const h = vi.visare.userData.hem as Vector3, v = -mjuk(a7 / 0.85) * Math.PI * 2, c = PLATS.vind[1] + 1.52, d = h.y - c; vi.visare.rotation.z = v; vi.visare.position.set(h.x - Math.sin(v) * d, c + Math.cos(v) * d, h.z) }
      for (const n of Object.keys(vi)) if (n.startsWith('nyckel')) { flytta(vi[n], 0, lin(0.35, 0, mellan(a7, 0.3, 0.7)) + Math.sin(t * 0.8) * 0.02, 0); vi[n].rotation.y = lin(-1.3, 0.25, mellan(a7, 0.3, 0.8)) + Math.sin(t * 0.6) * 0.22 }
    }
  }

  // Går det trögt ritas huset med färre bildpunkter i stället för att hacka.
  private anpassa(dt: number) {
    if (dt > 0.25) return
    this.slo.push(dt)
    if (this.slo.length < 40) return
    const m = [...this.slo].sort((a, b) => a - b)[20]; this.slo = []
    if (m > 0.024 && this.punkter > 0.9) { this.punkter = Math.max(0.85, this.punkter * 0.8); this.storlek() }
  }
  stang() { this.r.dispose() }
}

// Rummet som mässingen speglar: mörkt med några varma ytor.
function miljoscen(): Scene {
  const s = new Scene(), g = new BoxGeometry()
  const yta = (farg: number, k: number, p: [number, number, number], d: [number, number, number]) => { const m = new Mesh(g, new MeshBasicMaterial({ color: new Color(farg).multiplyScalar(k), side: BackSide })); m.position.set(...p); m.scale.set(...d); s.add(m); return m }
  yta(0x3a3040, 0.5, [0, 0, 0], [20, 12, 20])
  for (const [f, k, p, d] of [[0xffd9a0, 9, [-5, 4.6, 5], [4, 0.3, 4]], [0xffc27a, 5, [6, 1, 6], [0.4, 5, 3]], [0xfff0d8, 7, [0, 3, 9], [5, 1.4, 0.3]], [0x6f8fd8, 2.2, [-9, 0, 0], [0.3, 6, 6]], [0x5a3a22, 0.7, [0, -5.6, 0], [18, 0.3, 18]]] as const) yta(f, k, p as never, d as never).material.side = DoubleSide
  return s
}
