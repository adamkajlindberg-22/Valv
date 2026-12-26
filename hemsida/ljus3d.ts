// Ljuset i huset: skenet runt lamporna, filmtonen och speglingen i golven och på den våta gatan.
import {
  ClampToEdgeWrapping, HalfFloatType, LinearFilter, Matrix4, Mesh, NoBlending, OrthographicCamera, PerspectiveCamera, Plane, PlaneGeometry, Scene, ShaderMaterial,
  Texture, UnsignedByteType, Vector2, Vector3, Vector4, WebGLRenderer, WebGLRenderTarget,
} from 'three'

const HELA = 'varying vec2 u; void main(){ u=uv; gl_Position=vec4(position.xy,0.,1.); }'
const pass = (fragmentShader: string, uniforms: Record<string, { value: unknown }>) => new ShaderMaterial({ vertexShader: HELA, fragmentShader, uniforms, depthTest: false, depthWrite: false, blending: NoBlending })

/** Ritar scenen till en bild, låter det ljusaste flöda ut och lägger på filmtonen. */
export class Film {
  mal: WebGLRenderTarget
  private steg: WebGLRenderTarget[] = []
  private yta = new Mesh(new PlaneGeometry(2, 2))
  private scen = new Scene()
  private kam = new OrthographicCamera(-1, 1, 1, -1, 0, 1)
  private ljusa = pass(`varying vec2 u; uniform sampler2D b; uniform vec2 px;
    void main(){ vec3 c=vec3(0.); for(int i=0;i<4;i++){ vec2 o=vec2(i<2?-1.:1.,(i==0||i==2)?-1.:1.); c+=min(texture2D(b,u+o*px).rgb,vec3(6.)); } c*=.25; float l=max(c.r,max(c.g,c.b)); gl_FragColor=vec4(c*smoothstep(.92,1.7,l),1.); }`, { b: { value: null }, px: { value: new Vector2() } })
  private ner = pass(`varying vec2 u; uniform sampler2D b; uniform vec2 px;
    void main(){ vec3 c=texture2D(b,u).rgb*4.; for(int i=0;i<4;i++){ vec2 o=vec2(i<2?-1.:1.,(i==0||i==2)?-1.:1.); c+=texture2D(b,u+o*px).rgb; } gl_FragColor=vec4(c/8.,1.); }`, { b: { value: null }, px: { value: new Vector2() } })
  private upp = pass(`varying vec2 u; uniform sampler2D b; uniform sampler2D a; uniform vec2 px; uniform float k;
    void main(){ vec3 c=vec3(0.); for(int i=0;i<4;i++){ float r=float(i)*1.5707963; vec2 d=vec2(cos(r),sin(r)); c+=texture2D(b,u+d*px*2.).rgb+2.*texture2D(b,u+vec2(d.x-d.y,d.x+d.y)*px).rgb; } gl_FragColor=vec4(texture2D(a,u).rgb+c/12.*k,1.); }`, { b: { value: null }, a: { value: null }, px: { value: new Vector2() }, k: { value: 1 } })
  private slut = pass(`varying vec2 u; uniform sampler2D b; uniform sampler2D g; uniform float sken; uniform float t; uniform float dag; uniform vec2 yta;
    float slump(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
    void main(){ vec3 c=texture2D(b,u).rgb+texture2D(g,u).rgb*sken;
      vec2 v=(u-.5)*vec2(min(1.,yta.x/yta.y*.62),1.); c*=1.-smoothstep(.22,.98,length(v)*1.25)*mix(.30,.14,dag);
      float l=dot(c,vec3(.2126,.7152,.0722)); c=mix(vec3(l),c,1.07); c=mix(c,c*vec3(.95,.985,1.10),(1.-smoothstep(.0,.16,l))*(1.-dag));   // skuggorna drar åt blått, ljuset åt guld
      c=max(c,0.); c=mix(c,vec3(max(c.r,max(c.g,c.b))),smoothstep(1.,3.2,l)*.55); vec3 h=max(c-.62,0.); c=min(c,.62)+.38*(1.-exp(-h/.38));                                                              // det ljusaste rundas av som på film
      c=mix(c*12.92,1.055*pow(max(c,vec3(.0031308)),vec3(1./2.4))-.055,step(.0031308,c));
      c+=(slump(gl_FragCoord.xy+fract(t*7.13)*vec2(311.,173.))-.5)*(.012+.014*(1.-l)*(1.-dag)); gl_FragColor=vec4(c,1.); }`, { b: { value: null }, g: { value: null }, sken: { value: 0.5 }, t: { value: 0 }, dag: { value: 0 }, yta: { value: new Vector2(1, 1) } })

  constructor(private r: WebGLRenderer, private liten: boolean) {
    this.yta.frustumCulled = false; this.scen.add(this.yta)
    const typ = r.extensions.has('EXT_color_buffer_float') ? HalfFloatType : UnsignedByteType
    this.mal = new WebGLRenderTarget(4, 4, { type: typ, samples: liten ? 2 : 4 })
    for (let i = 0; i < (liten ? 5 : 6) * 2 - 1; i++) this.steg.push(new WebGLRenderTarget(4, 4, { type: typ, depthBuffer: false, minFilter: LinearFilter, magFilter: LinearFilter, wrapS: ClampToEdgeWrapping, wrapT: ClampToEdgeWrapping }))
  }
  private get n() { return (this.steg.length + 1) / 2 }
  storlek(b: number, h: number) {
    this.mal.setSize(b, h); this.slut.uniforms.yta.value.set(b, h)
    for (let i = 0; i < this.n; i++) { const x = Math.max(2, b >> (i + 1)), y = Math.max(2, h >> (i + 1)); this.steg[i].setSize(x, y); this.steg[this.n + i]?.setSize(x, y) }
  }
  private kor(m: ShaderMaterial, till: WebGLRenderTarget | null) { this.yta.material = m; this.r.setRenderTarget(till); this.r.render(this.scen, this.kam) }
  /** Bygger programmen i bakgrunden, så att den första bilden inte får vänta på dem. */
  async varm() {
    const vantar: Promise<unknown>[] = []
    for (const m of [this.ljusa, this.ner, this.upp, this.slut]) { this.yta.material = m; this.r.setRenderTarget(m === this.slut ? null : this.steg[0]); vantar.push(this.r.compileAsync(this.scen, this.kam)) }
    this.r.setRenderTarget(null); await Promise.all(vantar)
  }
  rita(t: number, dag: number) {
    const s = this.steg, n = this.n, px = (m: ShaderMaterial, a: WebGLRenderTarget) => (m.uniforms.px.value as Vector2).set(0.5 / a.width, 0.5 / a.height)
    this.ljusa.uniforms.b.value = this.mal.texture; px(this.ljusa, this.mal); this.ljusa.uniforms.px.value.multiplyScalar(2); this.kor(this.ljusa, s[0])
    for (let i = 1; i < n; i++) { this.ner.uniforms.b.value = s[i - 1].texture; px(this.ner, s[i]); this.kor(this.ner, s[i]) }
    let fran = s[n - 1]
    for (let i = n - 2; i >= 0; i--) { const u = this.upp.uniforms; u.b.value = fran.texture; u.a.value = s[i].texture; u.k.value = 0.92; px(this.upp, s[i]); this.kor(this.upp, s[n + i]); fran = s[n + i] }
    const u = this.slut.uniforms; u.b.value = this.mal.texture; u.g.value = fran.texture; u.sken.value = (this.liten ? 0.26 : 0.22) * (1 - dag * 0.45); u.t.value = t % 10; u.dag.value = dag; this.kor(this.slut, null)
  }
  stang() { this.mal.dispose(); for (const s of this.steg) s.dispose(); for (const m of [this.ljusa, this.ner, this.upp, this.slut]) m.dispose() }
}

/** Golvet man ser ned i. Scenen ritas en gång till från undersidan och läggs in i golvets yta. */
export class Spegel {
  bild = new WebGLRenderTarget(4, 4, { type: HalfFloatType, minFilter: LinearFilter, magFilter: LinearFilter })
  private kam = new PerspectiveCamera()
  private tom = new Texture()
  uniforms = { spegel: { value: this.tom as Texture }, spegelMatris: { value: new Matrix4() }, golvY: { value: 0 }, blank: { value: 0 }, vat: { value: 0 } }
  storlek(b: number, h: number) { this.bild.setSize(Math.max(2, Math.round(b)), Math.max(2, Math.round(h))) }
  /** y är golvets höjd, styrka hur blankt det är just nu, vat om det är den våta gatan. */
  rita(r: WebGLRenderer, scen: Scene, kam: PerspectiveCamera, y: number, styrka: number, vat: boolean) {
    const u = this.uniforms, k = this.kam, plan = new Vector3(0, y, 0)
    k.matrixAutoUpdate = false; kam.updateMatrixWorld()
    const p = kam.position.clone(), fram = new Vector3(0, 0, -1).applyQuaternion(kam.quaternion).add(p), upp = new Vector3(0, 1, 0).applyQuaternion(kam.quaternion)
    const s = (v: Vector3) => v.setY(2 * y - v.y); s(p); s(fram); upp.y *= -1
    k.position.copy(p); k.up.copy(upp); k.updateMatrix(); k.lookAt(fram); k.updateMatrix();   // lookAt läser platsen ur matrisen, så den måste räknas om först
    k.matrixWorld.copy(k.matrix); k.matrixWorldInverse.copy(k.matrixWorld).invert(); k.projectionMatrix.copy(kam.projectionMatrix)
    k.projectionMatrix.elements[8] *= -1   // speglingen är spegelvänd i sidled, så bildens förskjutning för texten måste gå åt andra hållet
    u.spegelMatris.value.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1).multiply(k.projectionMatrix).multiply(k.matrixWorldInverse)
    // Allt under golvet klipps bort, så att våningen under inte syns i speglingen
    const kl = new Plane().setFromNormalAndCoplanarPoint(new Vector3(0, 1, 0), plan).applyMatrix4(k.matrixWorldInverse), c = new Vector4(kl.normal.x, kl.normal.y, kl.normal.z, kl.constant), e = k.projectionMatrix.elements
    const q = new Vector4((Math.sign(c.x) + e[8]) / e[0], (Math.sign(c.y) + e[9]) / e[5], -1, (1 + e[10]) / e[14]); c.multiplyScalar(2 / c.dot(q)); e[2] = c.x; e[6] = c.y; e[10] = c.z + 1 - 0.003; e[14] = c.w
    k.projectionMatrixInverse.copy(k.projectionMatrix).invert()
    u.spegel.value = this.tom; u.blank.value = 0; r.setRenderTarget(this.bild); r.clear(); r.render(scen, k); r.setRenderTarget(null)
    u.spegel.value = this.bild.texture; u.golvY.value = y; u.blank.value = styrka; u.vat.value = vat ? 1 : 0
  }
  av() { this.uniforms.blank.value = 0; this.uniforms.spegel.value = this.tom }
  stang() { this.bild.dispose() }
}

/** Det som läggs till i husets vanliga material: speglingen, och att träden på gatan kan lösas upp prick för prick. */
export const GOLV_VERTEX = 'varying vec3 vPlats; varying vec4 vSpegel; uniform mat4 spegelMatris;\n'
export const GOLV_FRAGMENT = `varying vec3 vPlats; varying vec4 vSpegel; uniform float bortom; uniform sampler2D spegel; uniform float golvY; uniform float blank; uniform float vat;
  float gh(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
  float gn(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(gh(i),gh(i+vec2(1.,0.)),f.x),mix(gh(i+vec2(0.,1.)),gh(i+1.),f.x),f.y); }
  vec3 golvspegel(vec3 c){
    if(blank<.004) return c; float dy=vPlats.y-golvY; if(vat>.5 ? (dy>.006||dy<-.16) : abs(dy)>.005) return c;
    vec3 n=normalize(cross(dFdx(vPlats),dFdy(vPlats))); if(abs(n.y)<.9) return c;
    vec3 v=normalize(cameraPosition-vPlats); float f=pow(1.-clamp(v.y,0.,1.),vat>.5?2.2:3.); vec2 uv=vSpegel.xy/vSpegel.w; float av=length(cameraPosition-vPlats); vec2 fel=vec2(0.); float suddig, k;
    if(vat>.5){ float pol=smoothstep(.46,.62,.62*gn(vPlats.xz*vec2(.42,.75)+3.)+.38*gn(vPlats.xz*1.9)); fel=(vec2(gn(vPlats.xz*9.),gn(vPlats.xz*9.+40.))-.5)*mix(.020,.003,pol)*14./av; suddig=mix(.016,.0035,pol)*16./av; k=mix(.30,.92,pol)*f; }
    else { fel=(vec2(gn(vPlats.xz*5.),gn(vPlats.xz*5.+20.))-.5)*.02/av; suddig=.045/av; k=.07+.62*f; }
    vec3 s=vec3(0.); float w=0.; for(int i=0;i<9;i++){ float a=float(i)*2.399963, r=sqrt(float(i)/9.); float g=1.-.55*r; s+=min(texture2D(spegel,uv+fel+vec2(cos(a)*.7,sin(a)*1.5)*r*suddig).rgb,vec3(2.2))*g; w+=g; }
    return c*(1.-k*blank*.42)+s/w*k*blank; }
`

/** Rundbilden av rummet. Ljuset är hoppackat så att även lamporna ryms i en vanlig bild. */
export const RUNT = `uniform sampler2D runt;
  vec3 runtom(vec3 d, float lod){ vec3 e=textureLod(runt,vec2(.5+atan(d.x,-d.z)*.15915494,.5-asin(clamp(d.y,-1.,1.))*.31830989),lod).rgb; e*=e; return e/(1.004-e); }
`
/** Lack, marmor, läder och porslin blänker olika beroende på varifrån man ser dem. Det bakade ljuset gäller rakt framifrån, här läggs resten till. */
export const GLANS = `uniform sampler2D ytkarta; uniform vec3 rmitt; uniform vec3 rmatt; varying mat3 vVrid;
  vec3 glans(vec2 uv){ vec3 n=texture2D(ytkarta,uv).rgb*2.-1.; float l=length(n); if(l<.1) return vec3(0.); float blankt=clamp((l-.15)/.85,0.,1.); n=normalize(vVrid*n); vec3 v=normalize(cameraPosition-vPlats); float nv=dot(n,v); if(nv<=0.) return vec3(0.);
    // Golvet har sin egen spegling. Är den avstängd för att allt ska flyta får golvet bara en svag och suddig glans:
    // rundbilden är tagen mitt i rummet, så ett papper nära kameran skulle annars synas som en stor vit fläck.
    bool golv=abs(vPlats.y-rmitt.y)<.005; float andel=golv?.35*(1.-smoothstep(0.,.5,abs(golvY-rmitt.y)<.01?blank:0.)):1.; if(andel<.004) return vec3(0.); float skarpt=golv?min(blankt,.25):blankt;
    vec3 s=reflect(-v,n), p=vPlats-rmitt; vec3 lo=vec3(-rmatt.x*.5,0.,-rmatt.z), hi=vec3(rmatt.x*.5,rmatt.y,1.5); vec3 t=max((hi-p)/s,(lo-p)/s); float a=max(.05,min(t.x,min(t.y,t.z))); vec3 rikt=p+s*a-vec3(0.,1.7,-.3);
    float f=.035+.85*pow(1.-nv,5.); return min(runtom(normalize(rikt),(1.-skarpt)*7.5),vec3(golv?1.2:6.))*f*blankt*blankt*andel; }
`
