// Huset i tre dimensioner. Formerna och ljuset är gjorda i Blender (scripts/scen) och färdigbakade, så att även en
// telefon orkar visa dem. Här finns kameran, det som rör sig i varje rum och himlen som går från kväll till morgon.
// Skenet, filmtonen och speglingarna finns i ljus3d.ts.
import {
  AdditiveBlending, BackSide, BufferAttribute, BufferGeometry, CanvasTexture, Color, DoubleSide, ExternalTexture, FrontSide, Group, LatheGeometry,
  LinearFilter, LinearMipmapLinearFilter, HalfFloatType, Mesh, MeshBasicMaterial, MeshStandardMaterial, Object3D, PerspectiveCamera, PlaneGeometry, PMREMGenerator, Points, RepeatWrapping,
  Scene, ShaderMaterial, SphereGeometry, Sprite, SpriteMaterial, SRGBColorSpace, Texture, Vector2, Vector3, WebGLRenderer, WebGLRenderTarget,
} from 'three'
import { Film, GLANS, GOLV_FRAGMENT, GOLV_VERTEX, RUNT, Spegel } from './ljus3d'

const FILER = import.meta.glob('./hus/*.{hus,webp}', { query: '?url', import: 'default', eager: true }) as Record<string, string>
const fil = (namn: string) => FILER[`./hus/${namn}`]

const B = 5.4, V = 0.26, VAN = 3.4, X = (B + V) / 2, HB = B + 1.5 * V, TOPP = 3 * VAN
export const RUM = ['trapphus', 'kassor', 'sparren', 'styrelserum', 'arkiv', 'revisor', 'vind'] as const
/** Stengolven är blanka som en spegel. De andra golven är av trä och speglar bara svagt. */
const STENGOLV: readonly string[] = ['trapphus', 'sparren']
type Rum = (typeof RUM)[number]
const PLATS: Record<Rum, [number, number]> = { trapphus: [-X, 0], kassor: [X, 0], sparren: [-X, VAN], styrelserum: [X, VAN], arkiv: [-X, 2 * VAN], revisor: [X, 2 * VAN], vind: [0, TOPP] }

type Bit = { namn: string; sort: string; n: number; t: number; min: number[]; om: number; i4: boolean; p: number; u?: number; no?: number; f?: number; ix: number; lampor?: number[][] }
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

/** Punkterna är sparade som skillnaden mot punkten före, med låga och höga siffror var för sig. Se scripts/scen/husfil.py. */
async function packaUpp(fil: ArrayBuffer): Promise<{ bitar: Bit[]; buf: ArrayBuffer }> {
  const h = new DataView(fil), langd = h.getUint32(0, true) & 0x7fffffff, bitar = JSON.parse(new TextDecoder().decode(new Uint8Array(fil, 8, langd))) as Bit[]
  const buf = new ArrayBuffer(h.getUint32(4, true)), in_ = new Uint8Array(fil, 8 + langd); let i = 0
  const falt = (plats: number | undefined, antal: number, k: number, bredd: 1 | 2 | 4) => {
    if (plats === undefined) return
    const m = antal * k, ut = bredd === 1 ? new Uint8Array(buf, plats, m) : bredd === 2 ? new Uint16Array(buf, plats, m) : new Uint32Array(buf, plats, m)
    for (let c = 0; c < k; c++) for (let j = 0, summa = 0, q = i + c * antal; j < antal; j++, q++) { let v = in_[q]; for (let w = 1; w < bredd; w++) v |= in_[q + w * m] << (8 * w); summa = (summa + v) >>> 0; ut[j * k + c] = summa }
    i += m * bredd
  }
  let t = performance.now()
  for (const b of bitar) {
    if (performance.now() - t > 5) { await new Promise((k) => setTimeout(k)); t = performance.now() }   // släpp fram sidan emellan
    falt(b.p, b.n, 3, 2); falt(b.u, b.n, 2, 2); falt(b.no, b.n, 3, 1); falt(b.f, b.n, 3, 1); falt(b.ix, b.t, 1, b.i4 ? 4 : 2)
  }
  return { bitar, buf }
}

async function hamtaDel(namn: string, liten: boolean): Promise<{ bitar: Bit[]; buf: ArrayBuffer; bild: Texture; yta: Texture | null }> {
  const form = async () => {
    const svar = await fetch(fil(namn + '.hus'))
    if (!svar.ok || !svar.body) throw new Error(namn)
    const buf = await new Response(svar.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()
    return packaUpp(buf)
  }
  const [f, bild, yta] = await Promise.all([form(), hamtaBild(namn + (liten ? '-liten' : '') + '.webp'), namn in PLATS ? hamtaBild(namn + '-yta.webp', false) : null])
  return { ...f, bild, yta }
}

async function hamtaBild(namn: string, farg = true): Promise<Texture> {
  const blob = await (await fetch(fil(namn))).blob()
  const t = new Texture(await createImageBitmap(blob, { colorSpaceConversion: 'none', premultiplyAlpha: 'none' }))
  if (farg) t.colorSpace = SRGBColorSpace
  t.flipY = false; t.minFilter = LinearMipmapLinearFilter; t.magFilter = LinearFilter; t.anisotropy = 8; t.needsUpdate = true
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
  if (b.f !== undefined) {   // ljuset på löven
    const f = new Uint8Array(buf, b.f, b.n * 3), ut = new Float32Array(b.n * 3)
    for (let i = 0; i < b.n * 3; i++) ut[i] = (f[i] / 255) ** 2 * 6
    g.setAttribute('color', new BufferAttribute(ut, 3))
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
    for (const s of this.sken) s.opacity = ljus * 0.34
  }
  bortom = { value: 0 }   // hur mycket av det som står framför huset på trottoaren som har lösts upp. Marken ligger kvar.
  /** Byter till en skarpare bild av samma yta, eller tillbaka till den vanliga när ingen anges. */
  skarp(t: Texture | null) { if (this.extra && this.extra !== t) this.extra.dispose(); this.extra = t; this.bak.map = t ?? this.grund }
  private extra: Texture | null = null
  private grund!: Texture
  private bak!: MeshBasicMaterial
  dampa(k: number) { for (const s of this.sken) s.opacity *= k; for (const o of this.grupp.children) if (o instanceof Mesh && o.material !== this.bas[0].m) o.visible = k > 0.5 }
  bygg(bitar: Bit[], former: Map<Bit, BufferGeometry>, bild: Texture, papper: Map<string, Texture>, skenbild: Texture, golv: Spegel['uniforms'], delat: Delat, rum: { yta: Texture; runt: Texture; miljo: Texture; mitt: Vector3; matt: Vector3 } | null) {
    const losUpp = 'if(bortom>0. && (vPlats.z>.7 || (vPlats.z>.25 && abs(vPlats.x)<4.6)) && vPlats.y>-.5 && fract(52.9829*fract(dot(gl_FragCoord.xy,vec2(.06711,.00584))))<bortom) discard;\n#include <clipping_planes_fragment>'
    const bak = new MeshBasicMaterial({ map: bild }); this.bas.push({ m: bak, c: new Color(1, 1, 1) }); this.bak = bak; this.grund = bild
    bak.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, golv, { bortom: this.bortom }, rum ? { ytkarta: { value: rum.yta }, runt: { value: rum.runt }, rmitt: { value: rum.mitt }, rmatt: { value: rum.matt } } : {})
      s.vertexShader = GOLV_VERTEX + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vec4 plats4=modelMatrix*vec4(position,1.); vPlats=plats4.xyz; vSpegel=spegelMatris*plats4;' + (rum ? ' vVrid=mat3(modelMatrix);' : ''))
      if (rum) s.vertexShader = 'varying mat3 vVrid;\n' + s.vertexShader
      s.fragmentShader = GOLV_FRAGMENT + (rum ? RUNT + GLANS : '') + s.fragmentShader.replace('#include <clipping_planes_fragment>', losUpp)
        .replace('#include <opaque_fragment>', '#include <opaque_fragment>\n gl_FragColor.rgb=golvspegel(gl_FragColor.rgb);' + (rum ? ' gl_FragColor.rgb+=glans(vMapUv)*diffuse;' : ''))
    }
    bak.customProgramCacheKey = () => (rum ? 'bak-rum' : 'bak')
    for (const b of bitar) {
      if (b.sort === 'lampor') {
        for (const [x, y, z, r] of b.lampor ?? []) {
          const m = new SpriteMaterial({ map: skenbild, blending: AdditiveBlending, depthWrite: false, transparent: true, color: 0xffb765 })
          const s = new Sprite(m); s.position.set(x, y, z + r * 1.4); s.scale.setScalar(r * 10); this.sken.push(m); this.grupp.add(s)
        }
        continue
      }
      const g = former.get(b)!
      let m: MeshBasicMaterial | MeshStandardMaterial | ShaderMaterial
      if (b.sort === 'bak') m = bak
      else if (b.sort === 'metall') { m = new MeshStandardMaterial({ color: 0xd9a951, metalness: 1, roughness: 0.24, side: DoubleSide, envMap: rum?.miljo ?? null }); this.metall.push(m) }
      else if (b.sort === 'ljus') { const eld = b.namn === 'glod' || b.namn.startsWith('d_eld'), rod = b.namn === 'rodljus'; m = new MeshBasicMaterial(); this.bas.push({ m, c: eld ? new Color(2.4, 0.75, 0.12) : rod ? new Color(2, 0.22, 0.1) : new Color(1.75, 1.4, 0.98) }); if (!eld && !rod) opalglas(m) }
      else if (b.sort === 'ruta') m = rutmaterial(g, delat)
      else if (b.sort === 'lov') {
        m = new MeshBasicMaterial({ map: delat.kvistar, vertexColors: true, side: DoubleSide, alphaToCoverage: true }); this.bas.push({ m, c: new Color(1, 1, 1) })
        m.onBeforeCompile = (s) => {
          s.uniforms.bortom = this.bortom
          s.vertexShader = 'varying vec3 vPlats;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vPlats=(modelMatrix*vec4(position,1.)).xyz;')
          s.fragmentShader = 'varying vec3 vPlats; uniform float bortom;\n' + s.fragmentShader.replace('#include <clipping_planes_fragment>', losUpp).replace('#include <opaque_fragment>', 'float kant=(diffuseColor.a-.42)/max(fwidth(diffuseColor.a),.001)+.5; if(kant<.05) discard; diffuseColor.a=clamp(kant,0.,1.);\n#include <opaque_fragment>')
        }
      }
      else { m = new MeshBasicMaterial({ map: papper.get(b.sort) ?? null, side: DoubleSide }); this.bas.push({ m, c: new Color(1, 0.94, 0.84) }) }
      const o = new Mesh(g, m); this.grupp.add(o)
      if (b.sort === 'ruta') this.rutor.push(o as Mesh<BufferGeometry, ShaderMaterial>)
      if (b.namn.startsWith('d_')) {
        const n = b.namn.slice(2), forsta = this.ror[n]
        if (forsta) { const c = forsta.userData.hem as Vector3; g.translate(-c.x, -c.y, -c.z); forsta.add(o) }   // samma föremål i ett annat material: sitter fast i den första delen
        else { g.computeBoundingBox(); const c = g.boundingBox!.getCenter(new Vector3()); g.translate(-c.x, -c.y, -c.z); o.position.copy(c); o.userData.hem = c.clone(); this.ror[n] = o }
      }
      if (b.namn.startsWith('d_eld') || b.namn === 'rodljus') this.ror[b.namn.replace('d_', '')] = o
    }
  }
}

// Lampglasen: ljusast mitt i, varmare ut mot kanten som opalglas.
function opalglas(m: MeshBasicMaterial) {
  m.onBeforeCompile = (s) => {
    s.vertexShader = 'varying vec3 gN; varying vec3 gV;\n' + s.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\n gN=normalMatrix*normal; gV=-mvPosition.xyz;')
    s.fragmentShader = 'varying vec3 gN; varying vec3 gV;\n' + s.fragmentShader.replace('#include <opaque_fragment>', '#include <opaque_fragment>\n float gk=pow(clamp(dot(normalize(gN),normalize(gV)),0.,1.),.8); gl_FragColor.rgb*=mix(vec3(.55,.36,.20),vec3(1.06,1.03,.98),gk);')
  }
  m.customProgramCacheKey = () => 'opalglas'
}

type Delat = { kvistar: Texture; fonster: Texture; karm: Texture }

// Ett fönster sett från gatan. Bakom glaset syns husets riktiga rum: bilden är ritad från en punkt 2,2 meter framför rummet,
// och räknas här om till den vinkel man tittar ur. Framför hänger gardiner och på brädan står något. I advent tänds ljusstakar.
const ADVENT = { value: (() => { const d = new Date(), m = d.getMonth(), n = d.getDate(); return (m === 11 || (m === 10 && n > 27) || (m === 0 && n < 14)) ? 1 : 0 })() }
function rutmaterial(g: BufferGeometry, delat: Delat) {
  g.computeBoundingBox(); const l = g.boundingBox!, mitt = l.getCenter(new Vector3()), hel = l.getSize(new Vector3())
  if (hel.x < 1 && Math.abs(mitt.x) < 0.6) { mitt.x = 0; hel.x *= 2 }   // vindsfönstret ligger på båda portarna, och ska visa ett och samma rum
  const van = Math.min(3, Math.floor((mitt.y + 0.2) / VAN)), nr = van > 2 ? 6 : van * 2 + (mitt.x > 0 ? 1 : 0), [rx, ry] = PLATS[RUM[nr]]
  return new ShaderMaterial({
    uniforms: {
      advent: ADVENT, mitt: { value: mitt }, hel: { value: hel }, fro: { value: Math.abs(mitt.x * 0.731 + mitt.y * 0.317) % 1 }, dag: { value: 0 }, fonster: { value: delat.fonster }, karm: { value: delat.karm },
      rum: { value: new Vector3(rx, ry, nr) }, matt: { value: nr === 6 ? new Vector3(5.8, 3.3, 4.3) : new Vector3(B, 3.1, 4.3) },
    },
    vertexShader: 'varying vec3 q; varying vec3 d; varying vec3 w0; uniform vec3 mitt; void main(){ w0=position; q=position-mitt; d=position-(inverse(modelMatrix)*vec4(cameraPosition,1.)).xyz; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    fragmentShader: `varying vec3 q; varying vec3 d; varying vec3 w0; uniform float fro; uniform vec3 hel; uniform float advent; uniform float dag; uniform sampler2D fonster; uniform sampler2D karm; uniform vec3 rum; uniform vec3 matt;
      float h1(float n){ return fract(sin(n*91.345+fro*47.13)*4375.85); }
      float rund(vec2 p, float r){ return 1.-smoothstep(r-.008,r+.008,length(p)); }
      void main(){ vec3 r=normalize(d); float hojd=hel.y, bas=-hojd*.5; vec2 p=q.xy; bool stor=hojd>1.2 && hel.x>1.; float a=h1(1.), b=h1(2.), c=h1(3.); float tat=max(fwidth(w0.x),fwidth(w0.y));
        // Rummet bakom
        vec3 lo=vec3(rum.x-matt.x*.5,rum.y,-matt.z), hi=vec3(rum.x+matt.x*.5,rum.y+matt.y,0.); vec3 s0=vec3(w0.xy,0.)+r*vec3(1.,1.,0.)*(-w0.z/min(r.z,-.05)); s0=clamp(s0,lo+.001,hi-vec3(.001,.001,0.));
        vec3 t3=vec3(((r.x>0.?hi.x:lo.x)-s0.x)/r.x,((r.y>0.?hi.y:lo.y)-s0.y)/r.y,lo.z/min(r.z,-.05)); vec3 w=s0+r*min(t3.x,min(t3.y,t3.z)); float k=2.2/(2.2-w.z);
        vec2 uv=vec2(.5+(w.x-rum.x)*k/matt.x,.5-(w.y-rum.y-matt.y*.5)*k/matt.y); uv=clamp(uv,vec2(.012),vec2(.988)); vec3 f=textureLod(fonster,(uv+vec2(mod(rum.z,3.),floor(rum.z/3.)))/3.,clamp(log2(tat*800.*k/matt.x),0.,3.)).rgb;
        vec3 ton=mix(vec3(1.,.78,.52),vec3(1.,.88,.70),b); f=f*ton*(1.35+.35*a)+ton*.035;
        if(stor){
          float lod=clamp(log2(tat*206.),0.,3.);
          // Gardinerna, bakom glaset
          vec2 g=p+r.xy*(-.09/min(r.z,-.05)); vec2 gu=vec2((a<.5?g.x:-g.x)/1.24+.5,1.-(g.y-bas)/(hojd*1.015)); vec4 ga=textureLod(karm,vec2((clamp(gu.x,.01,.99)+step(.55,c))*.25,clamp(gu.y,.004,.996)),lod); f=mix(f,ga.rgb*mix(vec3(1.),ton,.5)*(.72+.30*b),ga.a);
          // På fönsterbrädan. I ett enda fönster sitter en katt.
          vec2 s=p+r.xy*(-.17/min(r.z,-.05))-vec2(mix(-.14,.14,b),bas+.01);
          if(fro>.30 && fro<.345){ float kt=rund((s-vec2(0.,.15))*vec2(1.25,.82),.14); kt=max(kt,rund(s-vec2(.03,.34),.085)); vec2 o=vec2(abs(s.x-.03)-.052,s.y-.43); kt=max(kt,step(abs(o.x)*1.7+o.y,.035)*step(-.06,o.y)); kt=max(kt,1.-smoothstep(.014,.024,abs(length(s-vec2(-.19,.10))-.10))*1.-step(.06,s.y-.10+s.x*.0)); f=mix(f,vec3(.035,.03,.04),clamp(kt,0.,1.)); }
          else { bool stake=advent>.5 && c<.72; float n=stake?0.:floor(1.+h1(5.)*2.999); vec2 su=vec2(s.x/.72+.5,1.-s.y/.54); if((stake || c>.25) && su.x>.01 && su.x<.99 && su.y>.01 && su.y<.99){ vec4 kb=textureLod(karm,vec2(.5+(su.x+mod(n,2.))*.25,(su.y+floor(n/2.))*.3),lod); float ls=dot(kb.rgb,vec3(.33)); f=mix(f,kb.rgb*(1.+2.2*smoothstep(.80,.97,ls)*(stake?1.:0.)),kb.a); }
            if(stake){ float lys=0.; for(int i=0;i<7;i++){ float m=float(i)-3.; vec2 o=s-vec2(m*.09,.343-abs(m)*.068); lys+=exp(-dot(o,o)*160.)*.30; } f+=vec3(1.,.70,.36)*lys; } }
        }
        // Glaset: himlen speglas svagt, mer när det är släckt
        vec3 kall=mix(vec3(.022,.028,.055),vec3(.13,.13,.22),clamp(q.y/hojd+.5+q.x*.12,0.,1.)); kall=mix(kall,vec3(.62,.42,.34),dag*.55); f=f*mix(1.,.8,dag)+kall*.10;
        if(r.z>0.){   // sett inifrån, när huset är öppet: huset mitt emot i skymningen, bakom rummets gardiner
          vec2 u=w0.xy+clamp(r.xy/max(r.z,.2),vec2(-1.6),vec2(1.6))*7.; float tak=11.4-abs(mod(u.x+3.,9.)-4.5)*.42; vec2 fc=vec2(u.x/1.9,(u.y+.4)/3.05), fi=floor(fc), ff=fract(fc)-.5; float tand=fract(sin(dot(fi,vec2(12.99,78.23)))*4375.5);
          vec3 himmel=mix(vec3(.17,.095,.075),vec3(.022,.034,.090),smoothstep(8.,13.5,u.y)); float ut=(1.-smoothstep(.19,.24,abs(ff.x)))*(1.-smoothstep(.26,.31,abs(ff.y))); vec3 hus=mix(vec3(.020,.018,.026),vec3(.034,.024,.026),step(4.5,mod(u.x+3.,9.)));
          hus=mix(hus,tand>.62?vec3(.80,.46,.17)*(.55+.7*fract(tand*7.)):vec3(.030,.040,.075),ut); f=mix(himmel,hus,1.-smoothstep(-.12,.12,u.y-tak)); f+=vec3(.018,.012,.007)*exp(-length(p*vec2(1.3,.8))*2.);
          if(stor){ vec2 gu=vec2((a<.5?p.x:-p.x)/1.24+.5,1.-(p.y-bas)/(hojd*1.015)); vec4 ga=textureLod(karm,vec2((clamp(gu.x,.01,.99)+step(.55,c))*.25,clamp(gu.y,.004,.996)),clamp(log2(tat*206.),0.,3.)); f=mix(f,ga.rgb*vec3(.34,.27,.22),ga.a); } }
        gl_FragColor=vec4(f,1.);
        #include <colorspace_fragment>
      }`,
  })
}

// Medan ett rum hämtas visas en bild av det i rummets öppning, tagen i samma scen från platsen där besökaren står
// (scripts/scen/platsbilder.mjs). Den tonar bort när det riktiga rummet är på plats, så att ingen möter en tom låda på ett långsamt nät.
function platshallare(nr: number, plats: Texture): Mesh<PlaneGeometry, ShaderMaterial> {
  const [x, y] = PLATS[RUM[nr]], vind = nr === 6, b = vind ? 5.8 : B, h = vind ? 3.3 : 3.1
  const o = new Mesh(new PlaneGeometry(b, h), new ShaderMaterial({
    transparent: true, depthWrite: false, uniforms: { plats: { value: plats }, ruta: { value: new Vector2(nr % 2, Math.floor(nr / 2)) }, vind: { value: vind ? 1.17 : 0 }, ton: { value: new Color(1, 1, 1) }, syns: { value: 1 } },
    vertexShader: 'varying vec2 u; void main(){ u=vec2(uv.x,1.-uv.y); gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    fragmentShader: `varying vec2 u; uniform sampler2D plats; uniform vec2 ruta; uniform float vind; uniform vec3 ton; uniform float syns;
      void main(){ if(u.y<abs(u.x-.5)*vind) discard; gl_FragColor=vec4(texture2D(plats,(clamp(u,.003,.997)+ruta)/vec2(2.,4.)).rgb*ton,syns);
        #include <colorspace_fragment>
      }`,
  }))
  o.position.set(x, y + h / 2, -0.01); o.renderOrder = 4; return o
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

// Himlen är två fotograferade himlar, en kväll och en morgon. Stjärnorna och månen läggs till ovanpå, så att de är skarpa.
const HIMMEL = `varying vec3 r; uniform float tid; uniform float t; uniform vec3 mane; uniform float mr; uniform sampler2D kvall; uniform sampler2D morgon;
  float slump(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
  float brus(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(slump(i),slump(i+vec2(1.,0.)),f.x),mix(slump(i+vec2(0.,1.)),slump(i+1.),f.x),f.y); }
  float moln(vec2 p){ return .5*brus(p)+.25*brus(p*2.1+7.)+.125*brus(p*4.3+3.)+.0625*brus(p*8.7); }
  vec3 stjarnor(vec2 p, float tat, float stor){ vec2 g=floor(p); float s=slump(g); vec2 u=fract(p)-.5-(vec2(slump(g+3.1),slump(g+7.7))-.5)*.7; float d=length(u), l=step(1.-tat,s)*pow(slump(g+1.7),3.)*(.75+.25*sin(t*(.8+s*2.)+s*60.)); return mix(vec3(1.,.86,.70),vec3(.78,.87,1.),slump(g+9.))*l*(exp(-d*d*stor)+.10*exp(-d*d*stor*.06)); }
  void main(){ vec3 d=normalize(r); float h=clamp(d.y*1.35+.10,0.,1.); vec2 q=d.xy/max(.2,-d.z);
    vec2 u=vec2(.5+atan(d.x,-d.z)*.3819719,.96-asin(clamp(d.y,-1.,1.))*1.30218); u.x+=t*.00012; u=clamp(u,vec2(.002),vec2(.998)); vec3 kv=texture2D(kvall,u).rgb, mo=texture2D(morgon,u).rgb; vec3 c=mix(kv,mo,tid);
    float klar=1.-smoothstep(.10,.34,dot(kv,vec3(.3,.5,.2))); c+=(stjarnor(q*46.,.07,620.)*.80+stjarnor(q*96.+5.,.13,420.)*.38)*smoothstep(.24,.75,h)*(1.-tid)*klar;
    vec3 m=normalize(mane); vec3 mx=normalize(cross(vec3(0.,1.,0.),m)), my=cross(m,mx); vec2 l=vec2(dot(d,mx),dot(d,my))/mr; float a=length(l); float skiva=smoothstep(1.02,.985,a);
    float z=sqrt(max(0.,1.-a*a)); float ljus=smoothstep(-.02,.16,dot(vec3(l,z),normalize(vec3(.74,-.34,-.58)))); float yta=.80+.32*moln(l*2.3+11.)-.30*smoothstep(.46,.66,moln(l*1.25+4.));
    c=mix(c,mix(c,vec3(1.32,1.22,1.02)*yta,ljus),skiva*(1.-tid)); float g=max(1.,distance(d,m)/mr); c+=vec3(.80,.74,.66)*(.085*exp(-g*.55)+.03*exp(-g*.15))*(1.-tid)*(1.-skiva*ljus);
    gl_FragColor=vec4(c,1.);
    #include <colorspace_fragment>
  }`

const ELD = `varying vec2 u; uniform float t; uniform float ljus;
  float h2(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
  float n2(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h2(i),h2(i+vec2(1.,0.)),f.x),mix(h2(i+vec2(0.,1.)),h2(i+1.),f.x),f.y); }
  float fbm(vec2 p){ return .53*n2(p)+.27*n2(p*2.1+7.)+.13*n2(p*4.3+3.)+.07*n2(p*8.7); }
  // En bred eld av många tunna tungor: bruset dras uppåt, sträcks ut på höjden och tunnas ut mot kanterna.
  void main(){ vec2 p=vec2(u.x*2.-1.,u.y); float upp=t*1.25; p.x+=(fbm(vec2(p.x*1.6+9.,p.y*1.7-upp*.8))-.5)*.62*smoothstep(.05,.9,p.y);
    float n=fbm(vec2(p.x*4.6,p.y*1.55-upp)), smal=fbm(vec2(p.x*9.5+4.,p.y*2.3-upp*1.7)); float hojd=.36+.50*n2(vec2(p.x*2.7+20.,t*.85))*(1.-.6*abs(p.x));
    float kant=1.-smoothstep(.34,.80,abs(p.x)+.10*(n-.5)); float d=(.62*n+.38*smal)*1.55-p.y/hojd*.95+.12; d=smoothstep(.02,.62,d)*kant*smoothstep(0.,.05,p.y);
    vec3 c=mix(vec3(.75,.07,.004),vec3(1.65,.46,.05),smoothstep(.08,.5,d)); c=mix(c,vec3(2.1,1.15,.36),smoothstep(.5,.95,d)*(1.-.55*p.y)); gl_FragColor=vec4(c*d*(.55+.45*d)*ljus,1.); }`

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
  private eld: Mesh<BufferGeometry, ShaderMaterial> | null = null
  private marken: Mesh[] = []
  private stopp!: Mesh
  private damm: Points
  private vy: Vy = { ...VYER[0][0] }
  private yta = { x: 0.7, y: 0.5, b: 0.6, h: 0.9 }
  private nu = { oppen: 0, tid: 0, k: 0 }
  private hallare: Mesh<PlaneGeometry, ShaderMaterial>[] = []   // bilden av varje rum medan det hämtas
  private vid = 0   // rummet man är vid, eller på väg till
  private lampor: Record<string, number> = {}
  private forsta = true
  private synlig = 1
  private film: Film
  private spegel = new Spegel()
  private niva = 0          // 0 allt på, 1 mindre spegling, 2 ingen spegling
  private skarpa = new Map<string, { t: Texture | null; vill: boolean }>()
  private bredd = 0
  private pm: PMREMGenerator | null = null
  private ko: Promise<unknown> = Promise.resolve()
  private hojd = 0
  private punkter = 1
  private slo: number[] = []
  smal = false

  constructor(private duk: HTMLCanvasElement, private liten: boolean, tvinga: boolean) {
    this.r = new WebGLRenderer({ canvas: duk, antialias: false, alpha: false, stencil: false, depth: false, powerPreference: 'high-performance', failIfMajorPerformanceCaveat: !tvinga })
    this.r.debug.checkShaderErrors = tvinga   // felsökningen får grafiken att stanna och vänta, så den är bara på i kontrollerna
    this.r.setClearColor(0x0b1020); this.film = new Film(this.r, liten)
        this.himmel = new ShaderMaterial({ side: BackSide, depthWrite: false, uniforms: { tid: { value: 0 }, t: { value: 0 }, mane: { value: new Vector3() }, mr: { value: 0.03 }, kvall: { value: null }, morgon: { value: null } }, vertexShader: 'varying vec3 r; void main(){ r=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }', fragmentShader: HIMMEL })
    const h = new Mesh(new SphereGeometry(150, 32, 20), this.himmel); h.renderOrder = -1; this.scen.add(h)
    const n = 90, p = new Float32Array(n * 3); for (let i = 0; i < n; i++) { p[i * 3] = Math.random(); p[i * 3 + 1] = Math.random(); p[i * 3 + 2] = Math.random() }
    const g = new BufferGeometry(); g.setAttribute('position', new BufferAttribute(p, 3))
    this.damm = new Points(g, new ShaderMaterial({
      transparent: true, depthWrite: false, blending: AdditiveBlending, uniforms: { t: { value: 0 }, plats: { value: new Vector3() }, styrka: { value: 0 }, px: { value: 1 } },
      vertexShader: 'uniform float t; uniform vec3 plats; uniform float px; varying float a; void main(){ vec3 q=fract(position+vec3(sin(t*.05+position.y*6.)*.05,t*.012*(.5+position.x),0.)); a=sin(q.y*3.14159)*(.4+.6*fract(position.x*17.)); vec4 v=modelViewMatrix*vec4(plats+(q-vec3(.5,0.,.85))*vec3(5.,3.,4.2),1.); gl_Position=projectionMatrix*v; gl_PointSize=px*18./-v.z*(.5+position.z); }',
      fragmentShader: 'varying float a; uniform float styrka; void main(){ float d=length(gl_PointCoord-.5); gl_FragColor=vec4(1.,.84,.58,smoothstep(.5,.0,d)*a*styrka*.5); }',
    })); this.damm.frustumCulled = false; this.scen.add(this.damm)
  }

  // Allt som ska till grafiken går i små steg, ett per bildruta och ett i taget. Skickades ett helt rum på en gång skulle
  // sidan stanna till medan man rullar.
  private steg<T>(gor: () => T): Promise<T> {
    const p = this.ko.then(() => new Promise((k) => requestAnimationFrame(k))).then(gor)
    this.ko = p.catch(() => {}); return p
  }

  /** Lägger en bild i grafikens minne. En stor bild läggs dit remsa för remsa. */
  private async tillGrafiken(t: Texture): Promise<Texture> {
    const b = t.image as ImageBitmap, { width: w, height: h } = b
    if (w * h < 1.5e6) { await this.steg(() => this.r.initTexture(t)); return t }
    const gl = this.r.getContext() as WebGL2RenderingContext, st = this.r.state, tex = gl.createTexture()!, aniso = gl.getExtension('EXT_texture_filter_anisotropic')
    await this.steg(() => {
      st.bindTexture(gl.TEXTURE_2D, tex); gl.texStorage2D(gl.TEXTURE_2D, Math.floor(Math.log2(Math.max(w, h))) + 1, t.colorSpace === SRGBColorSpace ? gl.SRGB8_ALPHA8 : gl.RGBA8, w, h)
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
      if (aniso) gl.texParameterf(gl.TEXTURE_2D, aniso.TEXTURE_MAX_ANISOTROPY_EXT, Math.min(t.anisotropy, this.r.capabilities.getMaxAnisotropy()))
      st.unbindTexture()
    })
    const rad = Math.ceil(1048576 / w)
    for (let y = 0; y < h; y += rad) {
      const n = Math.min(rad, h - y), remsa = await createImageBitmap(b, 0, y, w, n, { colorSpaceConversion: 'none', premultiplyAlpha: 'none' })
      await this.steg(() => { st.bindTexture(gl.TEXTURE_2D, tex); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, y, w, n, gl.RGBA, gl.UNSIGNED_BYTE, remsa); st.unbindTexture(); remsa.close() })
    }
    await this.steg(() => { st.bindTexture(gl.TEXTURE_2D, tex); gl.generateMipmap(gl.TEXTURE_2D); st.unbindTexture(); b.close() })
    const ut = new ExternalTexture(tex); ut.colorSpace = t.colorSpace; ut.flipY = false; ut.addEventListener('dispose', () => gl.deleteTexture(tex))
    return ut
  }

  /** Gör allt i gruppen klart att visas: grafikens program byggs i bakgrunden, och formerna skickas några åt gången. */
  private async varm(grupp: Object3D) {
    const forut = this.r.getRenderTarget(); this.r.setRenderTarget(this.film.mal); const klart = this.r.compileAsync(grupp, this.kam, this.scen); this.r.setRenderTarget(forut); await klart
    const alla: { o: Object3D; syns: boolean; klipps: boolean; tungt: number }[] = []
    grupp.traverse((o) => alla.push({ o, syns: o.visible, klipps: o.frustumCulled, tungt: o instanceof Mesh ? Object.values((o.geometry as BufferGeometry).attributes).reduce((a, x) => a + x.array.byteLength, 0) : 0 }))
    const scen = new Scene(), kam = new PerspectiveCamera(), mal = new WebGLRenderTarget(1, 1, { type: HalfFloatType }); scen.environment = this.scen.environment; scen.add(grupp); kam.layers.set(1)
    while (alla.length) await this.steg(() => {
      const nu: typeof alla = []; let summa = 0
      while (alla.length && (!nu.length || (summa + alla[0].tungt < 7e5 && nu.length < 12))) { const a = alla.shift()!; nu.push(a); summa += a.tungt }
      for (const { o } of nu) { o.visible = true; o.frustumCulled = false; o.layers.set(1) }
      this.r.setRenderTarget(mal); this.r.render(scen, kam); this.r.setRenderTarget(null)
      for (const { o, syns, klipps } of nu) { o.visible = syns; o.frustumCulled = klipps; o.layers.set(0) }
    })
    scen.remove(grupp); mal.dispose()
  }

  // Rundbilden av ett rum: som vanlig bild för lack och marmor, och uträknad för mässingen.
  private rundbild(alla: ImageBitmap, nr: number): { runt: Texture; miljo: Texture } {
    const c = document.createElement('canvas'); c.width = 512; c.height = 256; c.getContext('2d')!.drawImage(alla, -(nr % 2) * 512, -Math.floor(nr / 2) * 256)
    const runt = new Texture(c); runt.flipY = false; runt.wrapS = RepeatWrapping; runt.minFilter = LinearMipmapLinearFilter; runt.needsUpdate = true
    const s = new Scene(), k = new Mesh(new SphereGeometry(5, 48, 32), new ShaderMaterial({ side: BackSide, uniforms: { runt: { value: runt } }, vertexShader: 'varying vec3 r; void main(){ r=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }', fragmentShader: `varying vec3 r;\n${RUNT} void main(){ vec3 d=normalize(r); vec3 c=runtom(d,0.);\n   float fram=smoothstep(.05,.75,d.z); c+=vec3(1.,.74,.44)*fram*(.13+.50*smoothstep(-.10,.45,d.y)*smoothstep(.85,.25,abs(d.x)));   // ljuset i salongen, bakom den som tittar\n   gl_FragColor=vec4(c,1.); }` })); s.add(k)
    this.pm ??= new PMREMGenerator(this.r); return { runt, miljo: this.pm.fromScene(s, 0).texture }   // samma räknare till alla rum, så att grafikens program byggs en enda gång
  }

  /** Hämtar gatan och huset först, sedan rummen i den ordning man går genom dem. Rullar man i förväg hämtas rummet man är vid först. */
  async ladda(klart: () => void) {
    const runtblob = fetch(fil('runt.webp')).then((s) => s.blob()).then((b) => createImageBitmap(b, { colorSpaceConversion: 'none' }))
    const bild = (namn: string, farg = true) => hamtaBild(namn, farg).then((t) => this.tillGrafiken(t))
    const [kvistar, fonster, karm, kvall, morgon, runtom] = await Promise.all([bild('kvistar.webp'), bild('fonster.webp'), bild('karm.webp'), bild('himmel-kvall.webp'), bild('himmel-morgon.webp'), runtblob])
    const delat = { kvistar, fonster, karm }; this.himmel.uniforms.kvall.value = kvall; this.himmel.uniforms.morgon.value = morgon; this.scen.environment = (await this.steg(() => this.rundbild(runtom, 7))).miljo
    const hamtas: Record<string, ReturnType<typeof hamtaDel>> = {}, hamta = (namn: string) => (hamtas[namn] ??= hamtaDel(namn, this.liten))
    const lagg = async (namn: string) => {
      const d = await hamta(namn), del = new Del(), nr = RUM.indexOf(namn as Rum); delete hamtas[namn]
      const yta = await this.tillGrafiken(d.bild), rum = d.yta ? { yta: await this.tillGrafiken(d.yta), ...await this.steg(() => this.rundbild(runtom, nr)), mitt: new Vector3(PLATS[namn as Rum][0], PLATS[namn as Rum][1], 0), matt: nr === 6 ? new Vector3(5.8, 3.3, 4.3) : new Vector3(B, 3.1, 4.3) } : null
      const former = new Map<Bit, BufferGeometry>(); let t = 0
      for (const b of d.bitar) if (b.sort !== 'lampor') { if (performance.now() - t > 5) await this.steg(() => { t = performance.now() }); former.set(b, form(b, d.buf)) }
      await this.steg(() => del.bygg(d.bitar, former, yta, this.papper, this.sken, this.spegel.uniforms, delat, rum))
      const mer = namn in PLATS ? this.tillbehor(namn as Rum, del) : null
      await this.varm(del.grupp); if (mer) { await this.varm(mer); this.scen.add(mer) }
      if (namn === 'fasadV' || namn === 'fasadH') { const s = namn === 'fasadV' ? -1 : 1; const g = new Group(); g.position.set(s * HB, 0, 0); del.grupp.position.set(-s * HB, 0, 0); g.add(del.grupp); this.scen.add(g); del.grupp.userData.gangjarn = g } else this.scen.add(del.grupp)
      this.delar[namn] = del
    }
    await Promise.all(FORST.map(lagg)); await this.film.varm(); this.r.setRenderTarget(this.film.mal); const program = this.r.compileAsync(this.scen, this.kam); this.r.setRenderTarget(null); await program
    klart()
    await bild(this.liten ? 'plats-liten.webp' : 'plats.webp').then(async (plats) => { for (const nr of RUM.keys()) { const o = platshallare(nr, plats), g = new Group(); g.add(o); if (!nr) await this.varm(g); o.visible = false; this.hallare[nr] = o; this.scen.add(o) } }).catch(() => {})
    await Promise.all(['faktura', 'bluff', 'protokoll', 'rapport', 'anslag', 'urtavla', 'tavla1', 'tavla2', 'tavla3', 'tavla4'].map(async (n) => { const t = await bild('p-' + n + '.webp').catch(() => null); if (t) this.papper.set(n, t) }))
    await document.fonts?.load('600 84px "Jost Variable"').catch(() => {})
    const kvar = RUM.map((_, nr) => nr), langt = (nr: number) => nr >= this.vid ? nr - this.vid : 10 + this.vid - nr
    // Hackar nätet försöker vi igen. Går ett rum ändå inte att hämta står bilden av det kvar, och resten av huset fungerar.
    const igen = async (namn: string) => { for (const vanta of [1000, 3000, 0]) { try { await hamta(namn); return true } catch { delete hamtas[namn]; await new Promise((k) => setTimeout(k, vanta)) } } return false }
    while (kvar.length) {
      kvar.sort((a, b) => langt(a) - langt(b)); const nr = kvar.shift()!, nasta = igen(RUM[nr]); if (kvar.length) void hamta(RUM[kvar[0]]).catch(() => {})   // nästa rum hämtas medan det här görs klart
      if (await nasta) await lagg(RUM[nr])
    }
    this.pm?.dispose(); this.pm = null
    this.farSkarpt = true
  }

  // Det som inte är bakat: glaskupan över den falska fakturan och stämplarna.
  private tillbehor(r: Rum, del: Del): Group {
    const [cx, cy] = PLATS[r], mer = new Group()
    if (r === 'sparren') {
      const pr: Vector2[] = [new Vector2(0.44, 0), new Vector2(0.44, 0.75)]; for (let i = 1; i <= 14; i++) { const a = (i / 14) * Math.PI / 2; pr.push(new Vector2(0.44 * Math.cos(a), 0.75 + 0.44 * Math.sin(a))) }
      this.kupa = new Mesh(new LatheGeometry(pr, 48), new ShaderMaterial({
        transparent: true, depthWrite: false, side: DoubleSide, uniforms: { ljus: { value: 1 } },
        vertexShader: 'varying vec3 n; varying vec3 v; void main(){ vec4 p=modelViewMatrix*vec4(position,1.); n=normalize(normalMatrix*normal); v=normalize(-p.xyz); gl_Position=projectionMatrix*p; }',
        fragmentShader: 'varying vec3 n; varying vec3 v; uniform float ljus; void main(){ float f=pow(1.-abs(dot(n,v)),2.4); float b=smoothstep(.94,1.,dot(reflect(-v,n),normalize(vec3(-.55,.55,.62)))); gl_FragColor=vec4(mix(vec3(.62,.76,1.),vec3(1.,.95,.85),b),(f*.75+.05+b*.6)*ljus); }',
      })); this.kupa.position.set(cx + 0.35, cy + 0.915, -1.75); this.kupa.renderOrder = 3; mer.add(this.kupa)
      this.stopp = new Mesh(new PlaneGeometry(0.62, 0.242), new MeshBasicMaterial({ map: stampelbild('Spärrad', '#a53e2d'), transparent: true, opacity: 0, side: FrontSide }))
      this.stopp.position.set(cx + 0.35, cy + 1.3, -1.7); this.stopp.rotation.z = 0.2; this.stopp.renderOrder = 2; mer.add(this.stopp)
    }
    if (r === 'revisor') {   // elden i spisen: lågor som slickar uppåt, i stället för fasta former
      const ror = del.ror, c = new Vector3(); let n = 0
      for (let i = 0; i < 5; i++) { const e = ror['eld' + i]; if (e) { c.add(e.userData.hem as Vector3); n++; e.visible = false } }
      if (n) {
        this.eld = new Mesh(new PlaneGeometry(0.78, 0.66), new ShaderMaterial({ transparent: true, depthWrite: false, blending: AdditiveBlending, uniforms: { t: { value: 0 }, ljus: { value: 1 } }, vertexShader: 'varying vec2 u; void main(){ u=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }', fragmentShader: ELD }))
        this.eld.position.copy(c.divideScalar(n)).add(new Vector3(0, 0.12, 0.06)); this.eld.renderOrder = 2; mer.add(this.eld)
      }
    }
    if (r === 'kassor') {
      const t = stampelbild('Attesterad', '#23513f')
      for (const i of [0, 1]) {
        const m = new Mesh(new PlaneGeometry(0.25, 0.098), new MeshBasicMaterial({ map: t, transparent: true, opacity: 0 }))
        m.rotation.set(-Math.PI / 2, 0, i ? -0.1 : 0.12); m.position.set(cx + 0.2, cy + 0.866 + i * 0.001, -1.84 + i * 0.2); m.renderOrder = 2; this.marken.push(m); mer.add(m)
      }
    }
    return mer
  }

  /** b och h är ytan som ritas, synlig höjden som alltid syns också när webbläsarens fält är framme. */
  mata(b: number, h: number, synlig: number) {
    this.bredd = b; this.hojd = h; this.synlig = synlig; this.smal = b / synlig < 1
    this.punkter = Math.min(window.devicePixelRatio || 1, this.liten ? 1.75 : 2); this.storlek(); this.manen()
  }
  private storlek() {
    this.r.setPixelRatio(this.punkter); this.r.setSize(this.bredd, this.hojd, false); this.kam.aspect = this.bredd / this.hojd
    const b = Math.round(this.bredd * this.punkter), h = Math.round(this.hojd * this.punkter), k = this.liten ? 0.4 : this.niva ? 0.35 : 0.5
    this.film.storlek(b, h); this.spegel.storlek(b * k, h * k)
  }

  // Det man står framför får bilder med fyra gånger så många punkter. De hämtas när man kommer dit och släpps när man
  // har gått vidare, så att minnet räcker. En telefon får den vanliga storleken nära och en mindre längre bort.
  private farSkarpt = false
  private narmast(i: number): string[] {
    if (!this.farSkarpt || (!this.liten && (this.bredd * this.punkter < 1500 || ((navigator as Navigator & { deviceMemory?: number }).deviceMemory ?? 8) < 8))) return []
    if (i < 1.2 || i > KAPITEL - 1.6) return ['fasadV', 'fasadH', 'gata']
    const nu = Math.min(6, Math.max(0, Math.round(i) - 2)), n = Math.min(6, Math.max(0, i - 2 > nu ? nu + 1 : nu - 1)); return [RUM[nu], RUM[n]]
  }
  private skarpAlla(i: number) {
    const vill = this.narmast(i)
    for (const n of vill) if (!this.skarpa.has(n) && this.delar[n]) {
      const post = { t: null as Texture | null, vill: true }; this.skarpa.set(n, post)
      hamtaBild(n + (this.liten ? '' : '-stor') + '.webp').then((b) => this.tillGrafiken(b)).then((b) => { if (this.skarpa.get(n) === post) this.delar[n].skarp(b); else b.dispose() }).catch(() => {})
    }
    if (this.skarpa.size > 4) for (const n of this.skarpa.keys()) if (!vill.includes(n)) { this.delar[n]?.skarp(null); this.skarpa.delete(n); break }
  }

  // Var på skärmen huset står, i andelar. Texten står alltid ute i natten bredvid rummet.
  private ruta(kap: number) { const r = this.plats(kap), f = this.synlig / this.hojd; return { x: r.x, y: r.y * f, b: r.b, h: r.h * f } }
  private plats(kap: number) {
    // Låga telefoner, och vanliga där webbläsarens fält tar plats: rummet högre upp, och huset i första bilden under knapparna.
    if (this.smal && this.synlig < 760) {
      const f = this.bredd / this.synlig
      return kap === 0 ? { x: 0.5, y: Math.min(1.2, Math.max(0.81, 1.76 * f)), b: 1.1, h: 1.093 * f } : kap === KAPITEL - 1 ? { x: 0.5, y: 0.39, b: 1.16, h: 0.58 } : kap === 1 ? { x: 0.5, y: 0.235, b: 0.98, h: 0.37 } : { x: 0.5, y: 0.225, b: 1.02, h: 0.34 }
    }
    if (this.smal) return kap === 0 ? { x: 0.5, y: 0.845, b: 1.1, h: 0.505 } : kap === KAPITEL - 1 ? { x: 0.5, y: 0.43, b: 1.22, h: 0.66 } : kap === 1 ? { x: 0.5, y: 0.34, b: 0.98, h: 0.5 } : { x: 0.5, y: 0.325, b: 1.06, h: 0.44 }
    if (kap === 0) return { x: 0.71, y: 0.555, b: 0.56, h: 0.83 }   // spiran går fri från menyn
    if (kap === 1 || kap === KAPITEL - 1) return { x: 0.71, y: 0.52, b: 0.56, h: 0.9 }
    const hoger = kap >= 2 && PLATS[RUM[kap - 2]][0] > 0
    return hoger ? { x: 0.34, y: 0.52, b: 0.64, h: 0.86 } : { x: 0.66, y: 0.52, b: 0.64, h: 0.86 }
  }

  /** Ritar en bild. dt är sekunder sedan förra. vila betyder att ingen rullar, och att bara varannan bild ritas. */
  rita(l: Lage, t: number, dt: number, vila: boolean) {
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
    const foljer = l.kapitel === 0 ? s : 1   // den första vyn rör sig bara när man rullar
    const vrid = v.vrid + l.pekare[0] * 0.05 * foljer, lut = v.lut + l.pekare[1] * -0.025 * foljer + 0.012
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
    for (const [n, tecken] of [['fasadV', -1], ['fasadH', 1]] as const) { const g = this.delar[n]?.grupp.userData.gangjarn as Group | undefined; if (g) { const o = mjuk(this.nu.oppen); g.rotation.y = tecken * o * 2.62; g.position.x = tecken * (HB - 0.002 * (1 - Math.min(1, o * 20))) } }   // halvorna överlappar lite när huset är stängt, så att skarven inte syns

    this.vid = Math.min(6, Math.max(0, Math.round(i) - 2))
    // Ljuset: det rum man är i lyser, de andra vilar.
    const natt = new Color(0.1, 0.125, 0.22), dag = new Color(1, 1, 1), ute = new Color(1 + tid * 0.75, 1 + tid * 0.5, 1 + tid * 0.28)
    RUM.forEach((n, j) => {
      const avst = Math.abs(i - (j + 2)), mal = i <= 1 ? (i < 0.25 ? 0 : mellan(l.kapitel === 1 ? l.k : s * 0.3 - 0.1, 0.1 + j * 0.09, 0.3 + j * 0.09)) : i > sist - 1 ? 1 : Math.max(0.2, 1 - avst * 0.85)
      this.lampor[n] = lin(this.lampor[n] ?? 0, mal, fl); const d = this.delar[n]
      if (d) { d.tona(this.lampor[n], natt, dag); d.grupp.visible = this.nu.oppen > 0.01 }
      const h = this.hallare[j]
      if (h) {
        const u = h.material.uniforms; u.ton.value.copy(natt).lerp(dag, this.lampor[n]); if (d) u.syns.value -= dt * 2.2
        h.visible = this.nu.oppen > 0.01
        if (u.syns.value <= 0) { this.scen.remove(h); h.geometry.dispose(); h.material.dispose(); delete this.hallare[j] }
      }
    })
    for (const n of ['stomme', 'gata']) this.delar[n]?.tona(1, natt, ute)
    // Står huset öppet vilar portarnas insidor, så att rummen är det som lyser.
    const op = mjuk(this.nu.oppen), port = ute.clone().multiply(new Color(1 - 0.5 * op, 1 - 0.56 * op, 1 - 0.5 * op))
    for (const n of ['fasadV', 'fasadH']) this.delar[n]?.tona(1, natt, port)
    for (const n of ['fasadV', 'fasadH']) for (const o of this.delar[n]?.rutor ?? []) { o.material.uniforms.dag.value = tid }

    // Träden, bänkarna och lyktorna på gatan löses upp när kameran går in i huset, så att de inte skymmer rummen.
    const bort = mellan(i, 1.05, 1.5) * (1 - mellan(i, sist - 0.55, sist - 0.1))
    if (this.delar.gata) { this.delar.gata.bortom.value = bort; this.delar.gata.dampa(1 - bort) }

    this.rorelser(l, t, i)
    this.himmel.uniforms.tid.value = tid; this.himmel.uniforms.t.value = t
    const rum = RUM[Math.min(6, Math.max(0, Math.round(i) - 2))], dm = (this.damm.material as ShaderMaterial).uniforms
    dm.t.value = t; dm.plats.value.set(PLATS[rum][0], PLATS[rum][1], 0); dm.px.value = this.punkter; dm.styrka.value = i > 1.6 && i < sist - 0.6 ? 1 - Math.min(1, Math.abs(i - Math.round(i)) * 2.4) : 0
    this.skarpAlla(i)
    // Speglingen: gatan när man står ute, golvet i rummet när man är inne. Mellan två rum tonar den bort.
    const ute2 = i < 1.35 || i > sist - 0.6, blank = this.niva > 1 ? 0 : ute2 ? 1 - bort : (1 - Math.min(1, Math.abs(i - Math.round(i)) * 3)) * (STENGOLV.includes(rum) ? 1 : 0.4)
    this.damm.visible = false
    if (blank > 0.01) this.spegel.rita(this.r, this.scen, this.kam, ute2 ? -0.55 : PLATS[rum][1], blank, ute2); else this.spegel.av()
    this.damm.visible = true
    this.r.setRenderTarget(this.film.mal); this.r.clear(); this.r.render(this.scen, this.kam); this.film.rita(t, tid)
    if (vila) this.slo = []; else this.anpassa(dt)   // i vila är det längre mellan bilderna med flit, och det säger inget om hur snabb datorn är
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
      flytta(k.stampel, -0.02 + bort * 0.42, dy, -0.2 + z)
      this.marken.forEach((m, n) => { (m.material as MeshBasicMaterial).opacity = (n ? a2 > 0.68 : a2 > 0.34) ? 0.92 * Math.max(0.15, this.lampor.kassor) : 0 })
    }
    const sp = this.delar.sparren?.ror, a3 = i_rum('sparren')
    if (sp) {
      const ner = mellan(a3, 0.14, 0.52); this.kupa.position.y = PLATS.sparren[1] + 0.915 + (1 - ner) * 1.15; this.kupa.material.uniforms.ljus.value = this.lampor.sparren * mellan(a3, 0.02, 0.2)
      const m = this.stopp.material as MeshBasicMaterial, st = mellan(a3, 0.54, 0.62); m.opacity = st * 0.95 * this.lampor.sparren; this.stopp.scale.setScalar(1.5 - 0.5 * st)
      const lur = mellan(a3, 0.62, 0.8), skak = a3 > 0.4 && a3 < 0.64 ? Math.sin(t * 60) * 0.006 * (Math.sin(t * 5) > -0.2 ? 1 : 0) : 0
      flytta(sp.lur, skak, lur * 0.34 + Math.abs(skak), lur * 0.1); if (sp.lur) sp.lur.rotation.z = lur * 0.55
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
      if (this.eld) { this.eld.material.uniforms.t.value = t; this.eld.material.uniforms.ljus.value = Math.max(0.12, this.lampor.revisor); this.eld.visible = this.nu.oppen > 0.01 }
    }
    const vi = this.delar.vind?.ror, a7 = i_rum('vind')
    if (vi) {
      if (vi.visare) { const h = vi.visare.userData.hem as Vector3, v = -mjuk(a7 / 0.85) * Math.PI * 2, c = PLATS.vind[1] + 1.52, d = h.y - c; vi.visare.rotation.z = v; vi.visare.position.set(h.x - Math.sin(v) * d, c + Math.cos(v) * d, h.z) }
      for (const n of Object.keys(vi)) if (n.startsWith('nyckel')) { flytta(vi[n], 0, lin(0.35, 0, mellan(a7, 0.3, 0.7)) + Math.sin(t * 0.8) * 0.02, 0); vi[n].rotation.y = lin(-1.3, 0.25, mellan(a7, 0.3, 0.8)) + Math.sin(t * 0.6) * 0.22 }
    }
  }

  // Månen står på samma plats intill huset i den första vyn hur fönstret än ser ut, precis som i stillbilden. Himlen är ett klot runt
  // gatan och kameran står olika långt bort, så platsen räknas om från det vanliga fönstret, där huset har höjden h0.
  private manen() {
    const u = this.himmel.uniforms, f = VYER[0][0], r = this.ruta(0), h0 = this.smal ? 0.505 : 0.83, h = Math.min(r.h, (r.b * this.kam.aspect * f.h) / f.w), q = h / h0
    const vrid = f.vrid, lut = f.lut + 0.012, mal = new Vector3(f.x, f.y, f.z), tan = Math.tan((this.kam.fov * Math.PI) / 360)
    const kam = (h: number) => new Vector3(Math.sin(vrid), Math.sin(lut), Math.cos(vrid) * Math.cos(lut)).multiplyScalar(f.h / h / (2 * tan)).add(mal)
    const c0 = kam(h0), c = kam(h), fram = mal.clone().sub(c0).normalize(), sida = fram.clone().cross(new Vector3(0, 1, 0)).normalize(), upp = sida.clone().cross(fram)
    const d0 = new Vector3(this.smal ? 0.315 : -0.15, this.smal ? 0.31 : 0.29, -1).setLength(150).sub(c0), djup = d0.dot(fram)
    const d = fram.clone().addScaledVector(sida, (q * d0.dot(sida)) / djup).addScaledVector(upp, (q * d0.dot(upp)) / djup).normalize()
    const cd = c.dot(d), langd = Math.sqrt(cd * cd - c.lengthSq() + 150 * 150) - cd
    u.mane.value.copy(c).addScaledVector(d, langd); u.mr.value = (this.smal ? 0.024 : 0.018) * q * (langd / d0.length())
  }

  // Går det trögt tas speglingen bort först, och sedan ritas huset med färre bildpunkter i stället för att hacka.
  private anpassa(dt: number) {
    if (dt > 0.25) return
    this.slo.push(dt)
    if (this.slo.length < 40) return
    const m = [...this.slo].sort((a, b) => a - b)[20]; this.slo = []
    if (m <= (this.farSkarpt ? 0.024 : 0.05)) return   // medan rummen hämtas är det tillfälligt trögare
    if (this.niva < 2) { this.niva++; this.storlek() } else if (this.punkter > 0.9) { this.punkter = Math.max(0.85, this.punkter * 0.8); this.storlek() }
  }
  stang() { this.film.stang(); this.spegel.stang(); this.r.dispose() }
}
