# Huset utifrån: stommen med sju rum, fasaden i två halvor som öppnas som ett dockskåp, taket, gatan och grannhusen.
import math, random
from lib import *
from lib import _ny
from bib import foto, modell
from rum import B, D, H, VB, VH, tapet, malat

BANK = ('seat', 'back_support', 'crossbar', 'legs_single', 'legs_double', 'arm_rest')
V = .26                         # väggarnas tjocklek
VAN = H + .3                    # våningshöjden
X = (B + V) / 2                 # rummens mitt ligger på -X och +X
HB = B + 1.5 * V                # halva husets bredd
TOPP = 3 * VAN                  # vindens golv
SOCKEL = .55                    # huset står på en sockel
PLATS = {'trapphus': (-X, 0), 'kassor': (X, 0), 'sparren': (-X, VAN), 'styrelserum': (X, VAN), 'arkiv': (-X, 2 * VAN), 'revisor': (X, 2 * VAN), 'vind': (0, TOPP)}
LUT = (VH - 1.35) / (VB / 2)    # takets lutning följer vinden
def tak(x, o=.34): return TOPP + VH + o - LUT * abs(x)

def _m():
    return {'puts': foto('fasad', 'plastered_wall', 2.4, '#C9A877', relief=1.1, kontrast=1.6, flack=.16, glans=.3, smuts=.42), 'list': foto('list', 'white_stucco', 1.4, '#D6CBB6', relief=.7, flack=.12, glans=.35, smuts=.45), 'sten': foto('sockel', 'grey_plaster_02', 1.8, '#67635F', kontrast=.55, relief=.8, glans=.35), 'plat': foto('plat', 'painted_concrete_02', 1.6, '#34504A', grov=.75, kontrast=1.6),
            'snitt': foto('snitt', 'white_stucco', 1.4, '#D9CFBB', relief=.3), 'massing': mat('massing', '#B98A40', .26, 1), 'svart': mat('svart', '#0C0D11', .3), 'port': foto('port', 'american_walnut_veneer', .9, '#1C3A30', grov=.8, relief=.9, kontrast=.35, flack=.05), 'insida': mat('insida', '#C9B28C', .85),
            'gata': foto('gata', 'cobblestone_floor_02', 1.9, '#55565A', grov=.8, relief=1.2, flack=.2), 'trottoar': foto('trottoar', 'granite_tile_04', 2.6, '#7C7873', grov=.95, flack=.14), 'koppar': foto('koppar', 'painted_concrete_02', .8, '#74492F', grov=.6, kontrast=1.5),
            'bark': foto('bark', 'rough_wood', .7, '#4A3E34', relief=1.6), 'glob': mat('glob', '#FFDCA6', .4, ljus=9)}

def kvistmat():
    """Kvistarna ur det inskannade trädet, med genomskinlig bakgrund."""
    if 'kvist' in MAT: return MAT['kvist']
    m = bpy.data.materials.new('kvist'); m.use_nodes = True; MAT['kvist'] = m; n = m.node_tree.nodes; l = m.node_tree.links; b = n['Principled BSDF']; t = n.new('ShaderNodeTexImage'); t.image = bpy.data.images.load(MAPP[0] + '/kvistar.png'); u = n.new('ShaderNodeUVMap'); u.uv_map = 'bild'; b.inputs['Roughness'].default_value = .6; b.inputs['Specular IOR Level'].default_value = .3
    l.new(u.outputs[0], t.inputs[0]); l.new(t.outputs[0], b.inputs['Base Color']); tr = n.new('ShaderNodeBsdfTranslucent'); l.new(t.outputs[0], tr.inputs[0]); x = n.new('ShaderNodeMixShader'); x.inputs[0].default_value = .3; l.new(b.outputs[0], x.inputs[1]); l.new(tr.outputs[0], x.inputs[2]); g = n.new('ShaderNodeBsdfTransparent'); y = n.new('ShaderNodeMixShader'); l.new(t.outputs[1], y.inputs[0]); l.new(g.outputs[0], y.inputs[1]); l.new(x.outputs[0], y.inputs[2]); l.new(y.outputs[0], n['Material Output'].inputs[0]); return m

def kvistar(r, punkter, namn='kvistar'):
    """Kvistar på plana kort. punkter: (plats, riktning utåt, storlek)."""
    v = []; f = []; uv = []
    for i, (p, d, s) in enumerate(punkter):
        n = (d + Vector((r.gauss(0, 1), r.gauss(0, 1), r.gauss(0, 1))) * .55).normalized(); a = n.cross(Vector((.3, .2, 1))).normalized(); b = a.cross(n); w = r.uniform(0, 6.28); a, b = a * math.cos(w) + b * math.sin(w), b * math.cos(w) - a * math.sin(w); p = Vector(p); k = r.randrange(4); u0, v0 = k % 2 * .5, k // 2 * .5; mx = r.random() < .5
        v += [p - a * s - b * s, p + a * s - b * s, p + a * s + b * s, p - a * s + b * s]; f.append((i * 4, i * 4 + 1, i * 4 + 2, i * 4 + 3)); q = [(.004, .004), (.496, .004), (.496, .496), (.004, .496)]; uv += [(u0 + (.5 - c if mx else c), v0 + e) for c, e in q]
    me = bpy.data.meshes.new(namn); me.from_pydata(v, [], f); me.materials.append(kvistmat()); lag = me.uv_layers.new(name='bild'); lag.data.foreach_set('uv', [c for q in uv for c in q]); me.update(); ob = bpy.data.objects.new(namn, me); GRUPP[0].objects.link(ob); return ob

def krona(r, x, y, z, rx, rz, antal, storlek, knolig=.16, karna=.72):
    """En klippt buske: en mörk kärna och kvistar i ett ojämnt skal runt den."""
    if karna: klot(x, y, z, 1, mat('karna', '#10180F', .95), skala=(rx * karna, rx * karna, rz * karna), sidor=18, namn='karna')
    bul = [(Vector((r.gauss(0, 1), r.gauss(0, 1), r.gauss(0, 1))).normalized(), r.uniform(.5, 1)) for _ in range(16)]; P = []
    for i in range(antal): d = Vector((r.gauss(0, 1), r.gauss(0, 1), r.gauss(0, 1))).normalized(); u = 1 + knolig * (sum(k * max(0, d.dot(q)) ** 7 for q, k in bul) - .45) - r.random() ** 2 * .22; P.append(((x + d.x * rx * u, y + d.y * rx * u, z + d.z * rz * u), d, storlek * r.uniform(.7, 1.25)))
    return kvistar(r, P)

def trad(M, r, x, y, z, h, antal):
    """Ett stadsträd: stam och grenar som delar sig, med kvistar ytterst."""
    spetsar = []; mitt = Vector((x, y, z + h * .70))
    def gren(p, d, l, t, niva):
        q = [p]
        for i in range(3): d = (d + Vector((r.gauss(0, 1), r.gauss(0, 1), r.gauss(0, .6))) * .13 + Vector((0, 0, .05))).normalized(); q.append(q[-1] + d * l / 3)
        if t > .008: ror([tuple(c) for c in q], t, M['bark'], upplosning=2 if t > .02 else 1, sidor=6 if t > .03 else 4 if t > .014 else 3, namn='gren')
        if niva >= 3: spetsar.extend(q[1:]); return
        if niva == 2: spetsar.append(q[-1])
        for i in range(5 if niva == 0 else 4 if niva == 1 else 3):
            a = i * 2 * math.pi / (5 if niva == 0 else 4 if niva == 1 else 3) + r.uniform(-.5, .5); s = d.cross(Vector((.2, .1, 1) if abs(d.z) < .9 else (1, .1, 0))).normalized(); w = s.cross(d); ut = (s * math.cos(a) + w * math.sin(a)); gren(q[-1] if i % 2 else q[2], (d * r.uniform(.5, .9) + ut * r.uniform(.6, .95)).normalized(), l * r.uniform(.56, .74), t * .55, niva + 1)
    ror([(x, y, z), (x + .02, y, z + h * .15), (x - .02, y + .02, z + h * .32)], .085 * h / 3.9, M['bark'], upplosning=4); gren(Vector((x - .02, y + .02, z + h * .31)), Vector((.02, 0, 1)), h * .20, .07 * h / 3.9, 0); P = []
    for i in range(antal): p = spetsar[r.randrange(len(spetsar))] + Vector((r.gauss(0, 1), r.gauss(0, 1), r.gauss(0, 1))) * h * .045; P.append((p, (p - mitt).normalized(), h * .043 * r.uniform(.7, 1.25)))
    return kvistar(r, P)

def stomme():
    grupp('stomme'); M = _m(); s = M['snitt']
    for x in (-HB + V / 2, 0, HB - V / 2): lada(x, D / 2 + .035, -.02, V - .02, D + .1, TOPP - .01, s, .006, namn='lada' if x else 'mellan')
    for z in (0, VAN, 2 * VAN, TOPP): lada(0, D / 2 + .02, z - .3 + .006, 2 * HB, D + .1, .288, s, .006, namn='mellan' if z in (VAN, 2 * VAN) else 'lada')
    lada(0, D + .2, -.3, 2 * HB, .3, TOPP + .3, M['puts'], .01)
    lada(0, D / 2, -SOCKEL, 2 * HB + .16, D + .9, SOCKEL - .3, M['sten'], .02)
    # Mässingslist i snittet: huset är också ett smycke
    for z in (VAN, 2 * VAN, TOPP): lada(0, -.036, z - .165, 2 * HB - .06, .02, .03, M['massing'], .004, namn='mellanlist' if z < TOPP else 'list')
    for x in (-HB + V / 2, 0, HB - V / 2): [lada(x, -.036, v * VAN + (.0 if v == 0 else -.12), .03, .02, VAN - (.18 if v == 0 else .06), M['massing'], .004, namn='list' if x else 'mellanlist') for v in range(3)]
    # Kattvindarna vid sidan av vinden och taket
    e = HB + .45
    for sg in (-1, 1):
        a = VB / 2; P = [(sg * a, TOPP), (sg * VH / LUT, TOPP), (sg * a, tak(a, 0))]
        yta([(x, -.02, z) for x, z in (P if sg > 0 else P[::-1])], s, namn='kattvind')   # innerväggen hör till vinden, två ytor i samma plan flimrar
        L = math.hypot(e, e * LUT); v = math.atan(LUT)
        lada(sg * e / 2, D / 2 + .1, TOPP + VH + .17 - LUT * e / 2 - .02, L + .02, D + 1.0, .3, M['plat'], .02, rot=(0, sg * v, 0), namn='tak')
        for i in range(13): f = (i + .5) / 13; lada(sg * e * f, D / 2 + .1, TOPP + VH + .34 - LUT * e * f, .035, D + 1.0, .05, M['plat'], .006, rot=(0, sg * v, 0))
        lada(sg * e / 2, -.42, TOPP + VH + .1 - LUT * e / 2 - .02, L, .05, .3, M['list'], .01, rot=(0, sg * v, 0))
    lada(0, D / 2 + .1, TOPP + VH + .36, .3, D + 1.04, .1, M['plat'], .02)
    # Skylten i nocken täcker skarven mellan takets två halvor
    lada(0, -.46, TOPP + VH - .16, .5, .06, .5, M['list'], .02, rot=(0, math.radians(45), 0)); ring(0, -.5, TOPP + VH + .09, .13, .018, M['massing'], rot=(math.pi / 2, 0, 0))
    for x, b in ((-2.9, .9), (3.3, 1.1)):
        z = tak(x) - .3; sk = lada(x, D * .62, z, b, .62, 1.75, foto('skorsten', 'brick_wall_10', 1.3, '#6B4636'), .02)
        for v in sk.data.vertices:   # foten följer takets lutning, så att den inte sticker ned i vinden
            if v.co.z < 0: v.co.z = tak(sk.location.x + v.co.x) - .12 - sk.location.z
        lada(x, D * .62, z + 1.75, b + .16, .78, .12, M['list'], .02)
        for i in (-1, 1): cyl(x + i * b * .24, D * .62, z + 1.86, .11, .3, foto('rokror', 'clay_roof_tiles', 2., '#7E4632'), r2=.09)
    ring(0, D / 2 - 1.9, TOPP + VH + 1.45, .11, .02, M['massing'], rot=(math.pi / 2, 0, 0)); cyl(0, D / 2 - 1.9, TOPP + VH + .4, .02, 1.0, M['massing'], sidor=12)
    return GRUPP[0]

def vagg(plattor, yf, yb, m):
    """En vägg av rektanglar (x0, x1, z0, z1) som delar hörn med varandra, så att inga glipor syns mellan dem."""
    kant = lambda v: [k for i, k in enumerate(v) if i == 0 or k - v[i - 1] > 1e-4]
    xs = kant(sorted(q for p in plattor for q in p[:2])); zs = kant(sorted(q for p in plattor for q in p[2:]))
    fylld = lambda i, j: 0 <= i < len(xs) - 1 and 0 <= j < len(zs) - 1 and any(a < (xs[i] + xs[i + 1]) / 2 < b and c < (zs[j] + zs[j + 1]) / 2 < d for a, b, c, d in plattor)
    bm = bmesh.new(); horn = {}
    def h(i, j, y):
        if (i, j, y) not in horn: horn[i, j, y] = bm.verts.new((xs[i], y, zs[j]))
        return horn[i, j, y]
    for i in range(len(xs) - 1):
        for j in range(len(zs) - 1):
            if not fylld(i, j): continue
            bm.faces.new([h(i, j, yf), h(i + 1, j, yf), h(i + 1, j + 1, yf), h(i, j + 1, yf)]); bm.faces.new([h(i, j, yb), h(i, j + 1, yb), h(i + 1, j + 1, yb), h(i + 1, j, yb)])
            if not fylld(i - 1, j): bm.faces.new([h(i, j, yf), h(i, j + 1, yf), h(i, j + 1, yb), h(i, j, yb)])
            if not fylld(i + 1, j): bm.faces.new([h(i + 1, j, yf), h(i + 1, j, yb), h(i + 1, j + 1, yb), h(i + 1, j + 1, yf)])
            if not fylld(i, j - 1): bm.faces.new([h(i, j, yf), h(i, j, yb), h(i + 1, j, yb), h(i + 1, j, yf)])
            if not fylld(i, j + 1): bm.faces.new([h(i, j + 1, yf), h(i + 1, j + 1, yf), h(i + 1, j + 1, yb), h(i, j + 1, yb)])
    return _ny('vagg', bm, m, (0, 0, 0), (0, 0, 0))

def insida(sg, ob, hal, x1, y0, M):
    """Fasadens baksida, som syns när huset öppnas: rummens egna väggar med bröstpanel, listverk och fönsterbågar."""
    vaggar = [foto('v_trapp', 'painted_plaster_wall', 2.6, '#CDBF9F', relief=.8, kontrast=1.1), foto('v_sparr', 'plastered_wall_04', 2.2, '#34456F', relief=.8), foto('v_ark', 'plastered_wall_04', 2.2, '#1F4032', relief=.7)] if sg < 0 else [tapet('v_kass', '#86734F'), tapet('v_styr', '#3C5582'), tapet('v_rev', '#65384A', stor=.85)]
    paneler = [malat('p_trapp', '#1D3532'), malat('p_sparr', '#22305A', .9), malat('p_ark', '#17332A')] if sg < 0 else [malat('p_kass', '#3A2418'), malat('p_styr', '#24355C'), malat('p_rev', '#43212F')]
    me = ob.data; [me.materials.append(m) for m in vaggar]
    for f in me.polygons:
        if f.normal.y > .9: f.material_index = 1 + max(0, min(2, int((f.center.z + .01) // VAN)))
    for v in range(3):
        z = v * VAN; dorr = [q for q in hal if q[1] == 0 and v == 0]; bitar = [(0, x1)]
        for (cx, cz, w, hh) in dorr: bitar = [(0, cx - w / 2 - .1), (cx + w / 2 + .1, x1)]
        for a, b in bitar:
            c, l = sg * (a + b) / 2, b - a
            if l < .05: continue
            lada(c, y0 + .008, z, l, .016, .72, paneler[v], 0, namn='panel'); lada(c, y0 + .014, z, l, .028, .13, paneler[v], .004, namn='panel'); lada(c, y0 + .014, z + .70, l, .028, .045, paneler[v], .004, namn='panel')
        lada(sg * x1 / 2, y0 + .012, z - .3, x1, .024, .3, M['snitt'], 0, namn='panel'); lada(sg * x1 / 2, y0 + .016, z + H - .12, x1, .032, .12, M['snitt'], .004, namn='panel')
    for (cx, cz, w, hh) in hal:
        for s in (-1, 1): lada(sg * cx + s * (w / 2 + .05), y0 + .012, cz - .02, .1, .024, hh + .04, M['snitt'], .004, namn='panel')
        lada(sg * cx, y0 + .014, cz + hh, w + .24, .028, .11, M['snitt'], .004, namn='panel')
        if cz:
            lada(sg * cx, y0 + .016, cz - .05, w + .26, .04, .05, M['snitt'], .006, namn='panel'); lada(sg * cx, y0 - .04, cz, .05, .03, hh, M['snitt'], 0, namn='panel'); lada(sg * cx, y0 - .04, cz + hh * .66, w, .03, .05, M['snitt'], 0, namn='panel')
            for s in (-1, 1): lada(sg * cx + s * (w / 2 - .03), y0 - .04, cz, .06, .03, hh, M['snitt'], 0, namn='panel')
            for q in (0, hh - .06): lada(sg * cx, y0 - .04, cz + q, w, .03, .06, M['snitt'], 0, namn='panel')

def fasadhalva(sg):
    """Ena halvan av fasaden. sg = -1 vänster, 1 höger. Vrids kring ytterkanten på hemsidan."""
    grupp('fasadV' if sg < 0 else 'fasadH'); M = _m(); y0, t = -.09, .22; x0, x1 = (0, HB + .02); r0_ = random.Random(3 + sg)
    hal = []; W = 1.22
    for v in range(3):
        for k in (-1, 1): hal.append((X + k * 1.33, v * VAN + (.82 if v else .95), W, 1.86 if v else 1.7))
    if sg < 0: hal[1] = (X + 1.33, 0, 1.5, 2.72)       # porten
    # Väggen delas i plattor mellan hålen, våning för våning, och görs sedan till en enda yta utan skarvar
    plattor = []
    def platta(a, b, c, d):
        if b - a > .01 and d - c > .01: plattor.append((a, b, c, d))
    for v in range(3):
        z0, z1 = v * VAN - (.3 if v == 0 else 0), (v + 1) * VAN; h = sorted([q for q in hal if v * VAN - .01 <= q[1] < z1], key=lambda q: q[0]); a = x0
        for (cx, cz, w, hh) in h: platta(a, cx - w / 2, z0, z1); platta(cx - w / 2, cx + w / 2, z0, cz); platta(cx - w / 2, cx + w / 2, cz + hh, z1); a = cx + w / 2
        platta(a, x1, z0, z1)
    ob = vagg([(min(sg * a, sg * b), max(sg * a, sg * b), c, d) for a, b, c, d in plattor], y0 - t, y0, M['puts']); insida(sg, ob, hal, x1, y0, M)
    pts = [(0, TOPP), (VH / LUT, TOPP), (0, tak(0, -.02))]
    for y, vand in ((y0 - t, sg < 0), (y0, sg > 0)):
        P = [(sg * a, y, c) for a, c in pts]; yta(P[::-1] if vand else P, M['puts'] if y < y0 else foto('v_vind', 'brown_planks_09', 1.9, '#7F6750', kontrast=1.1), namn='gavel')
    # Lister, omfattningar, fönsterbågar
    def rak(o):   # ingen fas där husets halvor möts, så att skarven inte syns när huset är stängt
        x = o.matrix_basis.translation.x
        for q in o.data.vertices:
            if abs(q.co.x + x) < .0215: q.co.x = -x
    for z, h, d in ((VAN - .16, .16, .09), (VAN, .06, .15), (TOPP - .34, .1, .07), (TOPP - .16, .1, .16), (TOPP - .06, .12, .26), (TOPP + .06, .06, .33), (-.3, .44, .07), (.14, .05, .1)): rak(lada(sg * (x0 + x1) / 2, y0 - t - d / 2 + .01, z, x1 - x0, d, h, M['list'] if z > .2 else M['sten'], .012))
    for i in range(27): lada(sg * (x0 + .11 + i * .212), y0 - t - .07, TOPP - .245, .1, .13, .09, M['list'], .006, namn='tand')   # tandsnittet under takfoten
    # Rusticerad bottenvåning: rader av huggen puts med skugga emellan
    for i in range(7):
        a_, b_ = .24 + i * .405, .24 + i * .405 + .365; hinder = sorted((cx - w / 2 - .2, cx + w / 2 + .2) for (cx, cz, w, hh) in hal[:2] if cz - .16 < b_ and cz + hh + .34 > a_); a = x0
        for (h0, h1) in hinder + [(x1 - .34, x1)]:
            if h0 - a > .06: rak(lada(sg * (a + h0) / 2, y0 - t - .012, a_, h0 - a, .05, b_ - a_, M['puts'], .02, namn='rustik'))
            a = h1
    # Stupröret i koppar innanför hörnstenarna
    xr = sg * (x1 - .52); cyl(xr, y0 - t - .1, -.3, .045, TOPP + .12, M['koppar'], sidor=14); svarv(xr, y0 - t - .1, TOPP - .42, [(.045, 0), (.05, .02), (.1, .14), (.1, .2), (.0, .2)], M['koppar'], 14)
    for z in (.9, 2.6, 4.5, 6.4, 8.3): cyl(xr, y0 - t - .1, z, .058, .05, M['koppar'], sidor=14)
    for i in range(16): lada(sg * (x1 - .15), y0 - t - .02, i * .62 + .28, .36 if i % 2 else .26, .05, .56, M['list'], .015)
    for n, (cx, cz, w, hh) in enumerate(hal):
        yy = y0 - t; port = sg < 0 and n == 1
        for s in (-1, 1): lada(sg * cx + s * (w / 2 + .07), yy - .03, cz, .16, .08, hh, M['list'], .012)
        lada(sg * cx, yy - .05, cz + hh, w + .34, .12, .2, M['list'], .012); lada(sg * cx, yy - .09, cz + hh + .2, w + .5, .2, .06, M['list'], .012)
        for s in (-1, 1): lada(sg * cx + s * (w / 2 + .1), yy - .1, cz + hh + .02, .1, .14, .17, M['list'], .02)   # konsolerna
        if n in (2, 3):   # gavlarna över fönstren på första våningen
            u = w / 2 + .25; zt = cz + hh + .26; g = math.atan2(.3, u); L = math.hypot(.3, u) + .03
            for s in (-1, 1): lada(sg * cx + s * u / 2, yy - .1, zt + .13, L, .21, .05, M['list'], .008, rot=(0, s * g, 0))
            yta([(sg * cx - u, yy - .06, zt), (sg * cx + u, yy - .06, zt), (sg * cx, yy - .06, zt + .3)], M['list'], namn='gavelfalt')
        else: lada(sg * cx, yy - .08, cz + hh - .02, .2, .17, .24, M['list'], .02)   # slutstenen
        if port:
            for s in (-1, 1):
                lada(sg * cx + s * .355, y0 - .13, cz + .02, .69, .07, 2.1, M['port'], .012)
                for u in (.16, 1.14): lada(sg * cx + s * .355, y0 - .175, cz + u, .5, .03, .82, M['port'], .02)
                cyl(sg * cx + s * .07, y0 - .2, cz + .95, .012, .34, M['massing'], sidor=12)
            lada(sg * cx, y0 - .14, cz + 2.14, 1.44, .07, .07, M['port'], .01); lada(sg * cx, y0 - .1, cz + 2.22, 1.42, .015, .48, mat('ruta', '#FFC97A', .5, ljus=2.2), 0, namn=f'f_{n}')
            lada(sg * cx, yy - .3, cz - .14, 2.0, .6, .14, M['sten'], .02); lada(sg * cx, yy - .5, cz - .3, 2.5, 1.0, .16, M['sten'], .02)
            lada(sg * cx, yy - .3, cz + .001, 1.1, .5, .02, foto('matta_d', 'hessian_230', .4, '#4A3828', relief=1.4), .004); lada(sg * cx + 1.13, yy - .045, cz + 1.12, .2, .03, .34, M['massing'], .01)   # dörrmattan och porttelefonen
            for i in range(8): cyl(sg * cx + 1.13 + (i % 2 - .5) * .07, yy - .07, cz + 1.17 + (i // 2) * .062, .013, .02, M['svart'], rot=(math.pi / 2, 0, 0), sidor=10, fas=0)
            for s in (-1, 1):   # buxbom i kruka på var sida om trappan
                bx = sg * cx + s * 1.62; svarv(bx, yy - .55, -SOCKEL, [(0, 0), (.2, 0), (.21, .05), (.27, .42), (.31, .44), (.31, .5), (.25, .5), (0, .47)], foto('kruka', 'painted_concrete_02', .5, '#2C2F36', grov=.8), 32); cyl(bx, yy - .55, -.1, .03, .3, M['bark'], sidor=10); krona(r0_, bx, yy - .55, .42, .32, .32, 300, .105, .04, .86)
            for s in (-1, 1): modell('street_lamp_02', sg * cx + s * 1.13, yy - .19, cz + 1.62, 0, hojd=.86, tri=2600, bort=('glass',)); klot(sg * cx + s * 1.13, yy - .235, cz + 2.10, .062, M['glob'], skala=(1, 1, 1.3), sidor=16); lampa('portljus', sg * cx + s * 1.13, yy - .30, cz + 2.10, 30, r=.07)
            continue
        lada(sg * cx, yy - .08, cz - .09, w + .34, .24, .09, M['list'], .015)
        lada(sg * cx, y0 - .06, cz, w, .012, hh, mat('ruta', '#FFC97A', .5, ljus=2.2), 0, namn=f'f_{n}')
        for s in (-1, 1): lada(sg * cx + s * (w / 2 - .035), y0 - .1, cz, .07, .06, hh, M['list'], .008)
        for z in (cz, cz + hh - .07, cz + hh * .66): lada(sg * cx, y0 - .1, z, w, .052, .07, M['list'], .008)  # lite tunnare, så att bågarna inte ligger i samma plan
        lada(sg * cx, y0 - .1, cz, .06, .06, hh, M['list'], .008)
        for s in (-1, 1): lada(sg * cx + s * w / 4, y0 - .1, cz + hh * .33, w / 2, .04, .028, M['list'], .004)
        if n in (2, 3):   # smidesräcket på första våningen
            for i in range(11): cyl(sg * cx - .62 + i * .124, yy - .3, cz - .02, .009, .62, M['svart'], sidor=8, fas=0)
            lada(sg * cx, yy - .3, cz + .6, 1.36, .04, .03, M['massing'], .006); lada(sg * cx, yy - .3, cz - .05, 1.36, .04, .03, M['svart'], .006)
            for s in (-1, 1): lada(sg * cx + s * .66, yy - .15, cz + .6, .03, .3, .03, M['svart'], .006); lada(sg * cx + s * .66, yy - .15, cz - .05, .03, .3, .03, M['svart'], .006)
            lada(sg * cx, yy - .2, cz - .06, 1.0, .2, .17, foto('lada_blom', 'medieval_wood', .8, '#4A3428'), .01); r = random.Random(n + sg)
            for i in range(26): klot(sg * cx + r.uniform(-.46, .46), yy - .2 + r.uniform(-.13, .06), cz + .20 + r.uniform(0, .13), r.uniform(.016, .034), mat('blom' + str(i % 3), ('#A3352B', '#B8483A', '#C7675A')[i % 3], .7), sidor=7)
            kvistar(r, [((sg * cx + r.uniform(-.47, .47), yy - .2 + r.uniform(-.11, .06), cz + .14 + r.uniform(0, .12)), Vector((r.gauss(0, .5), -1, .6)).normalized(), r.uniform(.07, .115)) for i in range(70)])
    # Halva rundfönstret i gaveln
    zc, R = TOPP + 1.55, .86; seg = 28
    for (r0, r1, y, m, nm) in ((R, R + .16, y0 - t - .06, M['list'], 'rund'), (0, R, y0 - t - .012, mat('ruta', '#FFC97A', .5, ljus=2.2), 'f_6')):
        v = []; f = []
        for i in range(seg + 1):
            a = -math.pi / 2 + math.pi * i / seg
            for r in (r0, r1): v.append((sg * r * math.cos(a), y, zc + r * math.sin(a)))
        for i in range(seg): q = (i * 2, i * 2 + 1, i * 2 + 3, i * 2 + 2); f.append(q if sg > 0 else q[::-1])
        me = bpy.data.meshes.new(nm); me.from_pydata(v, [], f); me.update(); ob = bpy.data.objects.new(nm, me); bpy.context.scene.collection.objects.link(ob)
        from lib import _lagg; _lagg(ob, m)
        if nm == 'rund': so = ob.modifiers.new('t', 'SOLIDIFY'); so.thickness = .1; so.offset = -1
    for a in (-60, -30, 0, 30, 60): lada(sg * .43 * math.cos(math.radians(a)), y0 - t - .04, zc + .43 * math.sin(math.radians(a)) - .02, .86, .03, .04, M['list'], .004, rot=(0, -sg * math.radians(a), 0))
    return GRUPP[0]

def cykel(M, x, y, z):
    """En cykel lutad mot väggen."""
    f = mat('cykel', '#23483C', .35); R = .34; h = z + R + .02; bak, fram, vev, sadel, styre = (x - .54, y, h), (x + .54, y, h), (x - .08, y, h - .04), (x - .2, y, h + .5), (x + .36, y, h + .52)
    for (u, v, w) in (bak, fram):
        ring(u, v, w, R, .018, M['svart'], rot=(math.pi / 2, 0, 0), sidor=48); ring(u, v, w, R - .024, .008, M['massing'], rot=(math.pi / 2, 0, 0), sidor=48); cyl(u, v, w - .03, .022, .06, M['massing'], rot=(math.pi / 2, 0, 0), sidor=12)
        for i in range(9): a = math.pi * i / 9; ror([(u - math.cos(a) * R, v, w - math.sin(a) * R), (u + math.cos(a) * R, v, w + math.sin(a) * R)], .0025, M['massing'], upplosning=1)
    for a, b in ((bak, vev), (vev, sadel), (sadel, bak), (sadel, styre), (vev, styre), (styre, fram)): ror([a, b], .015, f, upplosning=1)
    ror([styre, (x + .33, y, h + .66), (x + .33, y - .02, h + .7)], .012, M['massing']); ror([(x + .2, y - .24, h + .7), (x + .34, y - .12, h + .73), (x + .36, y, h + .71), (x + .34, y + .12, h + .73), (x + .2, y + .24, h + .7)], .012, M['massing'])
    ror([sadel, (x - .23, y, h + .58)], .012, M['massing'], upplosning=1); lada(x - .24, y, h + .58, .26, .14, .06, foto('sadel', 'brown_leather', .4, '#6B4228'), .028, seg=3); ring(vev[0], y - .03, vev[2], .075, .008, M['massing'], rot=(math.pi / 2, 0, 0), sidor=28)
    for i in range(5): ror([(x + .5, y - .17, h + .33 + i * .06), (x + .74, y - .17, h + .33 + i * .06), (x + .74, y + .17, h + .33 + i * .06), (x + .5, y + .17, h + .33 + i * .06)], .007, foto('korg', 'hessian_230', .3, '#8F6C45', relief=1.4), slut=True, upplosning=3)
    for u, v in ((.52, -.17), (.62, -.17), (.72, -.17), (.52, .17), (.62, .17), (.72, .17), (.74, 0), (.5, 0)): cyl(x + u, y + v, h + .33, .006, .24, foto('korg', 'hessian_230'), sidor=8, fas=0)
    lada(x + .62, y, h + .32, .25, .33, .012, foto('korg', 'hessian_230'), .003)

def gatan():
    grupp('gata'); M = _m(); r = random.Random(5); z = -SOCKEL
    for i in range(18):   # marken i rutor, så att det som syns nära får tätare bild än det långt bort
        for j in range(4): a, c = -27 + i * 3, -17 + j * 3.2; yta([(a, c, z - .14), (a + 3, c, z - .14), (a + 3, c + 3.2, z - .14), (a, c + 3.2, z - .14)], M['gata'], namn='gata')
        a = -27 + i * 3; yta([(a, -4.05, z), (a + 3, -4.05, z), (a + 3, -1.4, z), (a, -1.4, z)], M['trottoar'], namn='trottoar'); yta([(a, -1.4, z), (a + 3, -1.4, z), (a + 3, 7, z), (a, 7, z)], M['trottoar'], namn='trottoar')
        for k in range(3): lada(a + k + .5, -4.12, z - .14, .985, .17, .15, M['sten'], .015, namn='kantsten')
    for sg in (-1, 1): lada(sg * (HB + 1.16), 1.7, z, 2.28, .3, 2.5, M['sten'], .02); lada(sg * (HB + 1.2), 1.7, z + 2.5, 2.3, .44, .12, M['list'], .02); [krona(r, sg * (HB + .72 + i * .36), 2.05, z + 2.75 + .12 * math.sin(i * 2.3), .42, .36, 130, .17) for i in range(5)]
    ruta = fonstermat('grannruta', True); mork = fonstermat('grannmork', False); nr = 0
    ytor = [('red_plaster_weathered', '#765647', 3.4, .9), ('plastered_wall_04', '#7A7568', 2.6, 1.6), ('yellow_plaster', '#94784C', 3.2, .8), ('brick_wall_10', '#5C4238', 1.6, 1.), ('grey_plaster_02', '#7F7A70', 3.2, .45), ('painted_plaster_wall', '#6A6558', 3., 1.2)]; tegel = foto('tegeltak', 'clay_roof_tiles', 2.4, '#5C3A2C'); skiffer = foto('skiffertak', 'grey_roof_01', 2.4, '#3E4146')
    for sg in (-1, 1):
        x = HB + 1.9
        for k in range(2):
            b = r.uniform(7.2, 9.4); h = r.uniform(8.6, 12.8); dj = 7; cx = sg * (x + b / 2); yy = .6 + k * .5; tx, ton, st, ko = ytor[(k * 2 + (3 if sg > 0 else 0)) % 6]; m = foto(f'granne{k}{sg}', tx, st, ton, kontrast=ko, flack=.18, glans=.25, smuts=.4); tak_ = (tegel, skiffer)[(k + (sg > 0)) % 2]
            lada(cx, yy + dj / 2 + .35, z, b - .02, dj - .5, h - .02, mat('grannkarna', '#15161a', .95), 0, namn='karna'); lada(cx, yy - .06, z + h - .3, b + .2, .3, .2, M['list'], .02); lada(cx, yy - .1, z + h - .12, b + .34, .42, .12, M['list'], .02); lada(cx, yy - .02, z + h - .52, b + .06, .16, .1, M['list'], .015)
            for s in (-1, 1): yta([(cx + s * b / 2, yy + (0 if s > 0 else dj), z), (cx + s * b / 2, yy + (dj if s > 0 else 0), z), (cx + s * b / 2, yy + (dj if s > 0 else 0), z + h), (cx + s * b / 2, yy + (0 if s > 0 else dj), z + h)], m, namn='granne')
            tb = b / 2 + .3; th = r.uniform(1.6, 2.6)
            for s in (-1, 1): L = math.hypot(tb, th); lada(cx + s * tb / 2, yy + dj / 2, z + h + th / 2 - .1, L, dj + .5, .2, tak_, .02, rot=(0, s * math.atan2(th, tb), 0), namn='granntak')
            yta([(cx - tb, yy + .02, z + h), (cx + tb, yy + .02, z + h), (cx, yy + .02, z + h + th)], m, namn='gavel')
            n = int(b / 1.75); van = round((h - 1.0) / 2.85); vh = (h - .95) / van; lada(cx, yy - .02, z + 1.0 + vh - .42, b + .04, .12, .1, M['list'], .01); lada(cx, yy - .03, z, b, .1, .8, M['sten'], .01); hal = [(cx - b / 2 + b / n * (i + .5), z + 1.25 + v * vh) for v in range(van) for i in range(n)]; pl = []
            for v in range(van + 1):   # väggen runt fönsterhålen
                z0 = z + (1.25 + (v - 1) * vh + 1.6 if v else 0); z1 = z + (1.25 + v * vh if v < van else h); pl.append((cx - b / 2, cx + b / 2, z0, z1))
                if v < van:
                    kx = [cx - b / 2] + [q for i in range(n) for q in (cx - b / 2 + b / n * (i + .5) - .48, cx - b / 2 + b / n * (i + .5) + .48)] + [cx + b / 2]; pl += [(kx[i], kx[i + 1], z + 1.25 + v * vh, z + 1.25 + v * vh + 1.6) for i in range(0, len(kx), 2)]
            vagg(pl, yy, yy + .26, m)
            for u, zz in hal:
                nr += 1; yta([(u - .48, yy + .17, zz), (u + .48, yy + .17, zz), (u + .48, yy + .17, zz + 1.6), (u - .48, yy + .17, zz + 1.6)], ruta if r.random() < .4 else mork, [(nr + .001, 0), (nr + .999, 0), (nr + .999, 1), (nr + .001, 1)], 'grannruta')
                for s in (-1, 1): lada(u + s * .455, yy + .14, zz, .05, .06, 1.6, M['list'], 0); lada(u + s * .54, yy - .015, zz - .02, .12, .05, 1.68, M['list'], 0)
                for q in (0, 1.02, 1.55): lada(u, yy + .14, zz + q, .9, .05, .05, M['list'], 0)
                lada(u, yy + .14, zz, .05, .05, 1.6, M['list'], 0); lada(u, yy - .05, zz - .08, 1.26, .18, .07, M['list'], 0); lada(u, yy - .03, zz + 1.62, 1.26, .10, .14, M['list'], 0)
            for s in (-1, 1): cyl(cx + s * (b / 2 - .16), yy - .08, z, .05, h - .2, M['plat'], sidor=12)
            x += b + r.uniform(.0, .3)
    # Lyktorna, träden och bänken
    for x in (-8.2, 8.2):
        modell('street_lamp_01', x, -3.3, z, 0 if x < 0 else .4, hojd=4.1, tri=5200, bort=('glass',)); klot(x, -3.3, z + 3.52, .085, M['glob'], skala=(1, 1, 1.35), sidor=16); lampa('lykta', x, -3.3, z + 3.52, 280, '#FFC07A', .09)
    for x, y, h, n in ((-6.9, -1.9, 5.3, 1900), (7.0, -2.0, 5.0, 1900), (-13.5, -2.6, 6.2, 1100), (13.8, -2.5, 6.4, 1100)):
        lada(x, y, z, 1.1, 1.1, .03, M['svart'], .01); ring(x, y, z + .035, .42, .012, M['svart'], sidor=40); trad(M, r, x, y, z, h, n)
    cykel(M, 1.55, -.62, z)
    modell('modular_street_seating', 4.5, -2.1, z, 0, k=1.0, tri=5000, bara=BANK, utom=('seat_bench',))
    return GRUPP[0]
