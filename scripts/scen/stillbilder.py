# Stillbilder av huset: python stillbilder.py <bilder> <ut> <samples> [namn ...]
# r-<rum> visas när huset inte ritas i tre dimensioner. bild-* är de stora bilderna längre ned på hemsidan.
import sys, os, math; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy, lib, rum, hus, bib
from mathutils import Matrix
MAPP, UT, SM = sys.argv[1], sys.argv[2], int(sys.argv[3]); NAMN = sys.argv[4:] or ['r-' + r for r in rum.RUM] + ['r-hus', 'bild-kupa', 'bild-skrivbord', 'bild-port', 'bild-fore', 'bild-efter', 'delning']
os.makedirs(UT, exist_ok=True); rum.BILD['mapp'] = lib.MAPP[0] = MAPP

def glas(x, y, z, r=.44, h=.75):
    m = lib.mat('kupglas', '#ffffff', .02); b = m.node_tree.nodes['Principled BSDF']; b.inputs['Transmission Weight'].default_value = 1; b.inputs['IOR'].default_value = 1.12
    p = [(r, 0), (r, h)] + [(r * math.cos(i / 14 * math.pi / 2), h + r * math.sin(i / 14 * math.pi / 2)) for i in range(1, 15)]
    o = lib.svarv(x, y, z, p, m, 64); s = o.modifiers.new('t', 'SOLIDIFY'); s.thickness = .012; o.visible_shadow = False; lib.klot(x, y, z + h + r + .035, .035, rum.material()['massing'])

def inreda_fonstren(vilka):
    """Tar bort de lysande rutorna och låter husets riktiga rum synas genom glaset, med gardiner och något på fönsterbrädan."""
    glas_ = lib.mat('ruta_glas', '#ffffff', .01); p = glas_.node_tree.nodes['Principled BSDF']; p.inputs['Transmission Weight'].default_value = 1; p.inputs['IOR'].default_value = 1.18
    rutor = []; bpy.context.view_layer.update()
    for f in [f for f in bpy.data.objects if f.name.startswith('f_')]:
        h = [f.matrix_world @ v.co for v in f.data.vertices]; rutor.append((min(v.x for v in h), max(v.x for v in h), min(v.z for v in h), max(v.z for v in h), max(v.y for v in h))); bpy.data.objects.remove(f)
    for r in rum.RUM:
        if r in vilka: rum.bygg(r, *hus.PLATS[r])
    lib.grupp('inne'); M = rum.material()
    for i, (x0, x1, z0, z1, y) in enumerate(sorted(rutor, key=lambda q: (round(q[2]), q[0]))):
        x = (x0 + x1) / 2; o = lib.lada(x, y, z0, x1 - x0, .004, z1 - z0, glas_, 0, namn='glas'); o.visible_shadow = False
        if z1 - z0 < 1 or x1 - x0 < 1: continue
        rum.fonstergardin(M, i % 2, x, y + .10, z0, z1 - z0)
        lib.lada(x, y + .13, z0 - .02, x1 - x0, .24, .03, M['vit'], .006)
        if i % 2: bib.modell('potted_plant_02', x + .1, y + .15, z0 + .012, .8 + i, hojd=.46, tri=30000, utom=('low.008',))
        else: bib.modell('potted_plant_04', x - .12, y + .15, z0 + .012, i, k=1.2, tri=9000)

def stampel(x, y, dz):
    """Ställer ner stämpeln. I huset svävar den, eftersom den rör sig där."""
    for o in bpy.data.objects:
        if o.name.startswith('d_stampel'): o.location.x, o.location.y = x, y; o.location.z += dz

def lappar():
    """Gula lappar med det som någon behöver komma ihåg."""
    from PIL import Image, ImageDraw, ImageFont
    ut = []
    for i, rader in enumerate((['Vem', 'attesterar?'], ['Var är', 'avtalet?'], ['Ring', 'hissen'], ['Protokollet', 'från maj?'], ['Vem har', 'nyckeln?'])):
        im = Image.new('RGB', (400, 400), '#F6DC7A'); d = ImageDraw.Draw(im); f = ImageFont.truetype(MAPP + '/jost.ttf', 74 if max(map(len, rader)) > 10 else 88)
        for j, t in enumerate(rader): d.text((200, 130 + j * 120), t, font=f, fill='#26304E', anchor='mm')
        fil = f'{UT}/lapp{i}.png'; im.save(fil); ut.append(lib.bildmat(f'lapp{i}', fil))
    return ut

LADA = {'Cube.128': (-.55, .56), 'Cube.129': (0, .56), 'Cube.131': (.55, .56), 'Cube.135': (-.55, .13), 'Cube.125': (0, .13), 'Cube.133': (.55, .13)}      # lådorna i skåpet: mitten i sidled och botten
def fore():
    """Kassörens bord innan: pärmar, lösa fakturor, lappar och papper på golvet."""
    import random
    r = random.Random(8); M = rum.material(); b = .855; L = lappar(); lada, ark, cyl = lib.lada, lib.ark, lib.cyl
    parm = [lib.mat('parm' + str(i), f, .45) for i, f in enumerate(('#7E2620', '#22345A', '#1E4A3A', '#3A3A40', '#A8853F'))]
    stampel(.2, 1.68, -.115); [bpy.data.objects.remove(o) for o in list(bpy.data.objects) if o.name.startswith(('m_stationery', 'm_round_spec'))]
    def hog(x, y, z, n, m=None, vrid=0.):
        for i in range(n): ark(x + r.uniform(-.03, .03), y + r.uniform(-.03, .03), z + i * .011, .44, .62, M['papper2' if i % 5 == 2 else 'papper'], vrid + r.uniform(-.14, .14), .008)
        ark(x, y, z + n * .011, .44, .62, m or M['faktura'], vrid + r.uniform(-.1, .1), .006)
    def liggande(x, y, z, i, vrid): lada(x, y, z, .56, .68, .1, parm[i % 5], .012, rot=(0, 0, vrid)); lada(x - .01 * math.cos(vrid), y - .035, z + .015, .54, .64, .07, M['papper'], .004, rot=(0, 0, vrid))
    def staende(x, y, z, i, lut=0.): lada(x, y, z, .105, .56, .64, parm[i % 5], .012, rot=(0, lut, 0)); lada(x + .32 * math.sin(lut), y - .283, z + .36, .07, .008, .18, M['papper'], .002, rot=(0, lut, 0))
    # Bordet: två skeva högar, pärmar på hög och fakturor huller om buller
    hog(-1.02, 1.72, b + .10, 15, vrid=.12)
    for i in range(3): liggande(-.98 + .05 * i, 2.26 + .02 * i, b + i * .1, i, .1 - .16 * i)
    hog(-.98, 2.24, b + .3, 5, M['rapport'], -.2); hog(.86, 2.24, b, 24, M['protokoll'], .16)
    for x, y, v, m in ((-.42, 1.55, .5, 'bluff'), (-.12, 1.78, -.35, 'faktura'), (.33, 1.95, .22, 'papper2'), (.5, 1.52, -.5, 'faktura'), (.98, 1.56, .3, 'papper'), (.1, 1.5, .1, 'protokoll'), (.72, 1.74, .75, 'bluff'), (-.55, 1.98, -.1, 'papper')):
        ark(x, y, b + r.uniform(.006, .05), .44, .62, M[m], v, .006)
    for x, y, v in ((-.3, 1.42, .3), (.86, 1.42, -.25)):
        lada(x, y, b + .055, .4, .24, .008, M['vit'], .002, rot=(0, 0, v)); lib.yta([(x + u * math.cos(v) - w * math.sin(v), y + u * math.sin(v) + w * math.cos(v), b + .0655) for u, w in ((-.13, -.06), (.17, -.06), (.17, .06), (-.13, .06))], lib.mat('ruta', '#B9C4D6', .3))
    lib.svarv(.62, 2.06, b, [(0, 0), (.075, 0), (.085, .02), (.085, .2), (.076, .2), (.07, .03), (0, .03)], M['vit'], 32); cyl(.62, 2.06, b + .17, .074, .004, lib.mat('kaffe', '#2A150B', .15)); lib.ring(.715, 2.06, b + .11, .05, .013, M['vit'], rot=(math.pi / 2, 0, 0))
    # Lapparna: på lampan, på skåpet och på en hög
    def lapp(m, x, y, z, s=.2, lut=0., ner=.0): c, q = math.cos(lut), math.sin(lut); lib.yta([(x + (u * c - w * q) * s, y - (.5 - w) * ner, z + (u * q + w * c) * s) for u, w in ((-.5, -.5), (.5, -.5), (.5, .5), (-.5, .5))], m, [(0, 0), (1, 0), (1, 1), (0, 1)])
    lapp(L[0], -.32, 2.13, b + .585, .23, .06); lapp(L[2], .1, 2.12, b + .60, .21, -.09)
    lapp(L[1], 1.68, 3.44, 1.62, .27, -.07); lapp(L[3], 2.36, 3.40, 1.40, .27, .08); lapp(L[4], 1.52, 3.44, 1.0, .25, .05)
    # Skåpet: lådor som står öppna med papper som sticker upp, se LADOR i bild()
    k = .7
    for j, d in enumerate(rum.LADOR):
        for namn, u in d.items():
            cx, z0 = LADA[namn]; X, Y, Z = 1.95 + cx * k, rum.D - .3 - .47 * k - u * k, j * 1.09 * k + z0 * k
            for i in range(6): lada(X + r.uniform(-.02, .02), Y + .05 + i * (u * k - .06) / 6, Z + .05, .27, .006, .24 + r.uniform(0, .10), M['papper' if i % 3 else 'papper2'], .001, rot=(r.uniform(-.1, .1), r.uniform(-.1, .1), 0))
    # Golvet: flyttlådor med pärmar, papper och en papperskorg
    kart = lib.mat('kartong', '#A87C4E', .85, sorts='puts')
    def kartong(x, y, v, B=.86, D=.62, Hj=.44):
        c, q = math.cos(v), math.sin(v); P = lambda u, w: (x + u * c - w * q, y + u * q + w * c)
        for u, w, bx, by in ((0, -D / 2, B, .02), (0, D / 2, B, .02), (-B / 2, 0, .02, D), (B / 2, 0, .02, D)): X, Y = P(u, w); lada(X, Y, .012, bx, by, Hj, kart, .003, rot=(0, 0, v))
        for k in range(6): X, Y = P(-B / 2 + .11 + k * .128, 0); lada(X, Y, .03, .105, .52, .62 + .03 * (k % 3), parm[(k * 2 + 1) % 5], .012, rot=(0, .03 * (k % 2), v)); X, Y = P(-B / 2 + .11 + k * .128, -.265); lada(X, Y, .5, .066, .008, .14, M['papper'], .002, rot=(0, .03 * (k % 2), v))
    kartong(-1.98, 1.62, .16); kartong(1.98, 1.95, -.2)
    for x, y, v, m in ((-.72, 1.08, .4, 'faktura'), (.1, .98, -.3, 'papper'), (1.42, 1.02, .8, 'papper2'), (-1.45, .98, -.6, 'papper'), (.72, .92, .2, 'bluff')): ark(x, y, .04, .44, .62, M[m], v, .004)
    for x, y, z, k in ((-.28, 1.2, .1, .085), (1.1, 1.22, .09, .08), (-1.1, 1.3, .09, .07)):
        o = lib.klot(x, y, z, k, M['papper'], sidor=14)
        for v in o.data.vertices: v.co *= r.uniform(.78, 1.12)
        for f in o.data.polygons: f.use_smooth = False

def efter():
    """Samma bord med Styrsam: fakturan, stämpeln och telefonen."""
    M = rum.material(); b = .855
    for o in [o for o in bpy.data.objects if o.name.startswith('ark') or o.name.startswith('fakturan')]: bpy.data.objects.remove(o)
    stampel(-.1, 1.7, -.18)
    lib.ark(-.56, 1.68, b, .44, .62, M['faktura'], .08, .006)
    # Telefonen i ett mässingsställ, med sidan Idag ur appen
    a = math.radians(17); x, y, z, B, Hj = .3, 1.72, b + .035, .37, .76; c, q = math.cos(a), math.sin(a)
    lib.lada(x, y + .12, b, .3, .3, .022, M['massing'], .008); lib.lada(x, y + .15 + .1, b + .02, .06, .02, .42, M['massing'], .006, rot=(-a - .1, 0, 0)); lib.lada(x, y - .012, b + .015, .26, .05, .03, M['massing'], .008)
    lib.lada(x, y + .022 * c + Hj / 2 * q, z + Hj / 2 * c - Hj / 2, B, .034, Hj, lib.mat('telefon', '#0C0F1A', .16, .4), .016, rot=(-a, 0, 0))
    m = bpy.data.materials.new('app'); m.use_nodes = True; n = m.node_tree.nodes; l = m.node_tree.links; p = n['Principled BSDF']; t = n.new('ShaderNodeTexImage'); t.image = bpy.data.images.load(MAPP + '/skarm-idag.png'); u = n.new('ShaderNodeUVMap'); u.uv_map = 'bild'
    l.new(u.outputs[0], t.inputs[0]); l.new(t.outputs[0], p.inputs['Emission Color']); p.inputs['Emission Strength'].default_value = .95; p.inputs['Base Color'].default_value = (.01, .01, .01, 1); p.inputs['Roughness'].default_value = .2
    def P(u, w): return (x + u, y + .022 * c - .0195 * c + w * q, z + w * c + .0195 * q)
    k = .014; horn = [P(-B / 2 + k, k), P(B / 2 - k, k), P(B / 2 - k, Hj - k), P(-B / 2 + k, Hj - k)]; lib.yta(horn, m, [(0, 0), (1, 0), (1, 1), (0, 1)], 'app')
    return horn

def skarm(fil, horn):
    """Ljussättningen gör skärmens färger bleka. Här läggs skärmbilden in igen med appens egna färger, i samma perspektiv."""
    import numpy as np
    from PIL import Image, ImageDraw
    from mathutils import Vector
    from bpy_extras.object_utils import world_to_camera_view as till_bild
    bpy.context.view_layer.update(); sc = bpy.context.scene; im = Image.open(fil).convert('RGB'); B, H = im.size; app = Image.open(MAPP + '/skarm-idag.png').convert('RGB')
    q = [(v.x * B, (1 - v.y) * H) for v in (till_bild(sc, sc.camera, Vector(h)) for h in horn)]; u = [(0, app.height), (app.width, app.height), (app.width, 0), (0, 0)]
    x0, y0 = int(min(a for a, _ in q)) - 4, int(min(b for _, b in q)) - 4; b, h, k = int(max(a for a, _ in q)) + 4 - x0, int(max(c for _, c in q)) + 4 - y0, 4
    q = [((a - x0) * k, (c - y0) * k) for a, c in q]; A = []
    for (x, y), (X, Y) in zip(q, u): A += [[x, y, 1, 0, 0, 0, -X * x, -X * y], [0, 0, 0, x, y, 1, -Y * x, -Y * y]]
    t = np.linalg.solve(np.array(A, float), np.array([w for p in u for w in p], float))
    ny = app.transform((b * k, h * k), Image.PERSPECTIVE, tuple(t), Image.BICUBIC).resize((b, h), Image.LANCZOS)
    ny = Image.fromarray((np.asarray(ny) * np.array([.97, .955, .925])).astype('uint8'))   # rummets varma ljus
    mask = Image.new('L', (b * k, h * k)); ImageDraw.Draw(mask).polygon(q, fill=255); im.paste(ny, (x0, y0), mask.resize((b, h), Image.LANCZOS)); im.save(fil)

def eldbild():
    """Lågorna som bild, med samma brus som elden på hemsidan (ELD i hemsida/hus3d.ts)."""
    import numpy as np
    def br(a): return a - np.floor(a)
    def h2(x, y): q = [br(x * .1031), br(y * .1031), br(x * .1031)]; d = q[0] * (q[1] + 33.33) + q[1] * (q[2] + 33.33) + q[2] * (q[0] + 33.33); q = [a + d for a in q]; return br((q[0] + q[1]) * q[2])
    def n2(x, y): i, j = np.floor(x), np.floor(y); f, g = x - i, y - j; f, g = f * f * (3 - 2 * f), g * g * (3 - 2 * g); a = h2(i, j) * (1 - f) + h2(i + 1, j) * f; b = h2(i, j + 1) * (1 - f) + h2(i + 1, j + 1) * f; return a * (1 - g) + b * g
    def fbm(x, y): return .53 * n2(x, y) + .27 * n2(x * 2.1 + 7, y * 2.1 + 7) + .13 * n2(x * 4.3 + 3, y * 4.3 + 3) + .07 * n2(x * 8.7, y * 8.7)
    def st(a, b, x): t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)
    W, H = 512, 432; y, x = np.mgrid[0:H, 0:W]; x = (x + .5) / W * 2 - 1; y = (y + .5) / H; t = 41.3; upp = t * 1.25
    x = x + (fbm(x * 1.6 + 9, y * 1.7 - upp * .8) - .5) * .62 * st(.05, .9, y); n = fbm(x * 4.6, y * 1.55 - upp); smal = fbm(x * 9.5 + 4, y * 2.3 - upp * 1.7); hojd = .36 + .5 * n2(x * 2.7 + 20, x * 0 + t * .85) * (1 - .6 * abs(x))
    d = (.62 * n + .38 * smal) * 1.55 - y / hojd * .95 + .12; d = st(.02, .62, d) * (1 - st(.34, .8, abs(x) + .1 * (n - .5))) * st(0, .05, y); a, b = st(.08, .5, d), st(.5, .95, d) * (1 - .55 * y); f = np.ones((H, W, 4), 'f4')
    for i, (p, q, r) in enumerate(((.75, 1.65, 2.1), (.07, .46, 1.15), (.004, .05, .36))): c = p + (q - p) * a; f[..., i] = (c + (r - c) * b) * d * (.55 + .45 * d)
    m = bpy.data.images.new('lagor', W, H, float_buffer=True); m.colorspace_settings.name = 'Linear Rec.709'; m.pixels.foreach_set(f.ravel()); m.pack(); return m

def eld():
    """Byter de modellerade lågorna mot en bild av eld som lägger sitt ljus ovanpå eldstaden."""
    gamla = [o for o in bpy.data.objects if o.name.startswith('d_eld')]
    if not gamla: return
    bpy.context.view_layer.update(); P = [o.matrix_world @ v.co for o in gamla for v in o.data.vertices]; x = (min(p.x for p in P) + max(p.x for p in P)) / 2; y = sum(p.y for p in P) / len(P); z = min(p.z for p in P) - .03
    for o in gamla: bpy.data.objects.remove(o)
    m = bpy.data.materials.new('lagor'); m.use_nodes = True; n, l = m.node_tree.nodes, m.node_tree.links; t = n.new('ShaderNodeTexImage'); t.image = eldbild(); t.extension = 'CLIP'; e = n.new('ShaderNodeEmission'); e.inputs[1].default_value = 2.2; g = n.new('ShaderNodeBsdfTransparent'); a = n.new('ShaderNodeAddShader')
    l.new(t.outputs[0], e.inputs[0]); l.new(e.outputs[0], a.inputs[0]); l.new(g.outputs[0], a.inputs[1]); l.new(a.outputs[0], n['Material Output'].inputs[0])
    me = bpy.data.meshes.new('lagor'); me.from_pydata([(x - .39, y, z), (x + .39, y, z), (x + .39, y, z + .66), (x - .39, y, z + .66)], [], [(0, 1, 2, 3)]); u = me.uv_layers.new(name='bild')
    for i, q in enumerate(((0, 0), (1, 0), (1, 1), (0, 1))): u.data[i].uv = q
    me.materials.append(m); bpy.context.scene.collection.objects.link(bpy.data.objects.new('lagor', me))

def lampfri(sc, storlek):
    """Gömmer taklamporna för kameran och räknar bara om ytan där de satt. En beskuren lampa blir annars en vit skiva i överkanten. Biten klistras in med lampfri.py."""
    from bpy_extras.object_utils import world_to_camera_view as till_bild
    bpy.context.view_layer.update(); P = []
    for o in [q for q in bpy.data.objects if q.get('taklampa') and q.type == 'MESH']:
        o.visible_camera = False; P += [till_bild(sc, sc.camera, o.matrix_world @ v.co) for v in o.data.vertices]
    kant = 100 / storlek[0]; x0, x1 = max(0, min(p.x for p in P) - kant), min(1, max(p.x for p in P) + kant); y0, y1 = max(0, min(p.y for p in P) - kant * storlek[0] / storlek[1]), 1
    r = sc.render; r.use_border = r.use_crop_to_border = True; r.border_min_x, r.border_max_x, r.border_min_y, r.border_max_y = x0, x1, y0, y1; print('ruta', round(x0, 4), round(x1, 4), round(y0, 4), round(y1, 4), flush=True)

def bild(namn):
    lib.rensa(); bib._forlaga.clear(); rum.LADOR[:] = [{'Cube.128': .5, 'Cube.133': .42}, {'Cube.129': .5, 'Cube.133': .3}] if namn == 'bild-fore' else [{}, {}]; sc = bpy.context.scene; sc.render.engine = 'CYCLES'; sc.cycles.samples = SM; sc.cycles.adaptive_threshold = .025; sc.cycles.use_denoising = True; sc.cycles.max_bounces = 8; sc.cycles.transparent_max_bounces = 24; sc.cycles.sample_clamp_indirect = 4
    sc.view_settings.view_transform = 'AgX'; sc.view_settings.look = 'AgX - Medium High Contrast'; sc.view_settings.exposure = .35
    w = bpy.data.worlds.new('v'); sc.world = w; w.use_nodes = True; bg = w.node_tree.nodes['Background']; bg.inputs[0].default_value = (.045, .06, .16, 1); bg.inputs[1].default_value = .5
    storlek = (1800, 1116)
    if namn in ('r-' + r for r in rum.RUM) or namn in ('bild-kupa', 'bild-skrivbord', 'bild-fore', 'bild-efter'):
        r = {'bild-kupa': 'sparren', 'bild-skrivbord': 'kassor', 'bild-fore': 'kassor', 'bild-efter': 'kassor'}.get(namn, namn[2:]); upp = 0
        if r == 'vind':
            bib.kvall(); hus.stomme(); upp = hus.PLATS[r][1]; rum.bygg(r, *hus.PLATS[r])
            # Visaren pekar mellan två månader, så att den inte skymmer någon av dem
            mitt = Matrix.Translation((-.15, 0, upp + 1.52)); vrid = mitt @ Matrix.Rotation(math.radians(135), 4, 'Y') @ mitt.inverted(); bpy.context.view_layer.update()
            for o in [q for q in bpy.data.objects if q.name.startswith('d_visare')]: o.matrix_world = vrid @ o.matrix_world
            # vinden fotas under det riktiga taket, mot kvällshimlen
        else: rum.bygg(r)
        if r == 'sparren': glas(.35, 1.75, .915)
        if r == 'kassor':
            for o in bpy.data.objects:
                if o.name.startswith('d_stampel'): o.location.x += .02; o.location.z -= .16
        if namn == 'bild-kupa': storlek = (2560, 1164); lib.kamera((-1.15, -2.1, 1.75), (-.42, 1.75, 1.42), 46, 4.1, .9)
        elif namn == 'bild-skrivbord': storlek = (2560, 1164); lib.kamera((1.35, -.35, 1.72), (-.12, 1.85, .99), 48, 2.45, 1.1)
        elif namn in ('bild-fore', 'bild-efter'): storlek = (2400, 1500); horn = (fore if namn == 'bild-fore' else efter)(); lib.kamera((.55, -2.75, 2.42), (.12, 2.0, 1.27), 40)
        else:
            v = {'trapphus': (-.7, -5.3, 1.9, 0, 1.5, 42), 'kassor': (1.0, -4.6, 2.5, .2, 1.05, 42), 'sparren': (-.8, -4.8, 1.9, 0, 1.4, 40), 'styrelserum': (.9, -5.0, 2.2, 0, 1.35, 40), 'arkiv': (-.9, -5.0, 1.9, .1, 1.5, 40), 'revisor': (1.0, -5.0, 2.0, 0, 1.43, 40), 'vind': (-.8, -5.4, 1.9, .1, 1.6, 40)}[r]
            lib.kamera((v[0], v[1], v[2] + upp), (v[3], 2, v[4] + upp), v[5])
    else:
        bib.kvall(); hus.stomme(); hus.gatan(); oppet = namn in ('r-hus', 'delning')
        if oppet:
            for r in rum.RUM: rum.bygg(r, *hus.PLATS[r])
        else:
            hus.fasadhalva(-1); hus.fasadhalva(1); inreda_fonstren(('trapphus', 'kassor') if namn == 'bild-port' else rum.RUM)
        for o in bpy.data.objects:
            if o.type == 'MESH' and o.data.materials and o.data.materials[0] and o.data.materials[0].name == 'glob': o.visible_shadow = False
        if namn == 'r-hus': storlek = (1440, 1440); lib.kamera((-3.5, -27, 7.4), (0, 0, 6.5), 50)
        if namn == 'delning': storlek = (2400, 1260); lib.kamera((-7.6, -33, 7.4), (-5.6, 0, 6.6), 42)
        if namn == 'bild-port': storlek = (2560, 1510); lib.kamera((-.6, -7.4, 1.5), (-2.55, 0, 1.55), 40, 7.6, 1.4)
    if os.environ.get('UTAN_TAKLAMPA'): lampfri(sc, storlek)
    if os.environ.get('BIT'): sc.render.use_border = sc.render.use_crop_to_border = True; sc.render.border_min_y, sc.render.border_max_y = map(float, os.environ['BIT'].split(','))      # bara en del av höjden, räknat nedifrån
    bib.uvalla(); eld(); sc.render.resolution_x, sc.render.resolution_y = storlek; sc.render.resolution_percentage = int(os.environ.get('SKALA', 100)); sc.render.image_settings.file_format = 'PNG'; sc.render.filepath = f'{UT}/{namn}.png'; bpy.ops.render.render(write_still=True)
    if namn == 'bild-efter' and not os.environ.get('UTAN_TAKLAMPA'): skarm(sc.render.filepath, horn)
    print('klar', namn, flush=True)
for n in NAMN: bild(n)
