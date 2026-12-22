# Huset utifrån: stommen med sju rum, fasaden i två halvor som öppnas som ett dockskåp, taket, gatan och grannhusen.
import math, random
from lib import *
from lib import _ny
from rum import B, D, H, VB, VH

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
    return {'puts': mat('fasad', '#D8B98C', .85, sorts='puts', skala=.35), 'list': mat('list', '#EFE6D2', .7), 'sten': mat('sockel', '#6F6A68', .8, sorts='puts', skala=.6), 'plat': mat('plat', '#3C5A54', .45, .3),
            'snitt': mat('snitt', '#E8DDC6', .7), 'massing': mat('massing', '#C79A4B', .24, 1), 'svart': mat('svart', '#0E1118', .22), 'port': mat('port', '#23483C', .35), 'insida': mat('insida', '#C9B28C', .85),
            'gata': mat('gata', '#5A5D68', .5, sorts='gatsten', skala=3.2), 'trottoar': mat('trottoar', '#8E8B8A', .8, sorts='puts', skala=.8), 'glob': mat('glob', '#FFDCA6', .4, ljus=9)}

def stomme():
    grupp('stomme'); M = _m(); s = M['snitt']
    for x in (-HB + V / 2, 0, HB - V / 2): lada(x, D / 2 + .035, -.02, V - .02, D + .1, TOPP - .01, s, .006)
    for z in (0, VAN, 2 * VAN, TOPP): lada(0, D / 2 + .02, z - .3 + .006, 2 * HB, D + .1, .288, s, .006)
    lada(0, D + .2, -.3, 2 * HB, .3, TOPP + .3, M['puts'], .01)
    lada(0, D / 2, -SOCKEL, 2 * HB + .16, D + .9, SOCKEL - .3, M['sten'], .02)
    # Mässingslist i snittet: huset är också ett smycke
    for z in (VAN, 2 * VAN, TOPP): lada(0, -.036, z - .165, 2 * HB - .06, .02, .03, M['massing'], .004, namn='list')
    for x in (-HB + V / 2, 0, HB - V / 2): [lada(x, -.036, v * VAN + (.0 if v == 0 else -.12), .03, .02, VAN - (.18 if v == 0 else .06), M['massing'], .004, namn='list') for v in range(3)]
    # Kattvindarna vid sidan av vinden och taket
    e = HB + .45
    for sg in (-1, 1):
        a = VB / 2; P = [(sg * a, TOPP), (sg * VH / LUT, TOPP), (sg * a, tak(a, 0))]
        yta([(x, -.02, z) for x, z in (P if sg > 0 else P[::-1])], s, namn='kattvind'); yta([(sg * a, 0, TOPP), (sg * a, D, TOPP), (sg * a, D, tak(a, 0)), (sg * a, 0, tak(a, 0))], s)
        L = math.hypot(e, e * LUT); v = math.atan(LUT)
        lada(sg * e / 2, D / 2 + .1, TOPP + VH + .17 - LUT * e / 2 - .02, L + .02, D + 1.0, .3, M['plat'], .02, rot=(0, sg * v, 0), namn='tak')
        for i in range(13): f = (i + .5) / 13; lada(sg * e * f, D / 2 + .1, TOPP + VH + .34 - LUT * e * f, .035, D + 1.0, .05, M['plat'], .006, rot=(0, sg * v, 0))
        lada(sg * e / 2, -.42, TOPP + VH + .1 - LUT * e / 2 - .02, L, .05, .3, M['list'], .01, rot=(0, sg * v, 0))
    lada(0, D / 2 + .1, TOPP + VH + .36, .3, D + 1.04, .1, M['plat'], .02)
    # Skylten i nocken täcker skarven mellan takets två halvor
    lada(0, -.46, TOPP + VH - .16, .5, .06, .5, M['list'], .02, rot=(0, math.radians(45), 0)); ring(0, -.5, TOPP + VH + .09, .13, .018, M['massing'], rot=(math.pi / 2, 0, 0))
    for x, b in ((-2.9, .9), (3.3, 1.1)):
        z = tak(x) - .3; lada(x, D * .62, z, b, .62, 1.75, M['puts'], .02); lada(x, D * .62, z + 1.75, b + .16, .78, .12, M['list'], .02)
        for i in (-1, 1): cyl(x + i * b * .24, D * .62, z + 1.86, .11, .3, mat('rokror', '#7E3C2C', .7), r2=.09)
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

def fasadhalva(sg):
    """Ena halvan av fasaden. sg = -1 vänster, 1 höger. Vrids kring ytterkanten på hemsidan."""
    grupp('fasadV' if sg < 0 else 'fasadH'); M = _m(); y0, t = -.09, .22; x0, x1 = (0, HB + .02)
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
    vagg([(min(sg * a, sg * b), max(sg * a, sg * b), c, d) for a, b, c, d in plattor], y0 - t, y0, M['puts'])
    pts = [(0, TOPP), (VH / LUT, TOPP), (0, tak(0, -.02))]
    for y, vand in ((y0 - t, sg < 0), (y0, sg > 0)):
        P = [(sg * a, y, c) for a, c in pts]; yta(P[::-1] if vand else P, M['puts'], namn='gavel')
    # Lister, omfattningar, fönsterbågar
    for z, h, d in ((VAN - .16, .2, .1), (TOPP - .16, .3, .2), (-.3, .5, .07)): lada(sg * (x0 + x1) / 2, y0 - t - d / 2 + .01, z, x1 - x0, d, h, M['list'] if z > 0 else M['sten'], .015)
    for i in range(16): lada(sg * (x1 - .15), y0 - t - .02, i * .62 + .28, .36 if i % 2 else .26, .05, .56, M['list'], .015)
    for n, (cx, cz, w, hh) in enumerate(hal):
        yy = y0 - t; port = sg < 0 and n == 1
        for s in (-1, 1): lada(sg * cx + s * (w / 2 + .07), yy - .03, cz, .16, .08, hh, M['list'], .012)
        lada(sg * cx, yy - .05, cz + hh, w + .42, .12, .2, M['list'], .015); lada(sg * cx, yy - .09, cz + hh + .2, w + .56, .2, .07, M['list'], .015)
        if port:
            for s in (-1, 1):
                lada(sg * cx + s * .355, y0 - .13, cz + .02, .69, .07, 2.1, M['port'], .012)
                for u in (.16, 1.14): lada(sg * cx + s * .355, y0 - .175, cz + u, .5, .03, .82, M['port'], .02)
                cyl(sg * cx + s * .07, y0 - .2, cz + .95, .012, .34, M['massing'], sidor=12)
            lada(sg * cx, y0 - .14, cz + 2.14, 1.44, .07, .07, M['port'], .01); lada(sg * cx, y0 - .1, cz + 2.22, 1.42, .015, .48, mat('ruta', '#FFC97A', .5, ljus=2.2), 0, namn=f'f_{n}')
            lada(sg * cx, yy - .3, cz - .14, 2.0, .6, .14, M['sten'], .02); lada(sg * cx, yy - .5, cz - .3, 2.5, 1.0, .16, M['sten'], .02)
            for s in (-1, 1): lada(sg * cx + s * 1.13, yy - .08, cz + 1.9, .05, .16, .05, M['massing'], .008); klot(sg * cx + s * 1.13, yy - .2, cz + 2.06, .12, M['glob']); lampa('portljus', sg * cx + s * 1.13, yy - .3, cz + 2.06, 26, r=.12)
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
            lada(sg * cx, yy - .2, cz - .06, 1.0, .2, .17, mat('lada_blom', '#6E3B28', .7), .01); r = random.Random(n + sg)
            for i in range(26): klot(sg * cx + r.uniform(-.46, .46), yy - .2 + r.uniform(-.09, .06), cz + .16 + r.uniform(0, .13), r.uniform(.035, .07), mat('blad1', '#3E6B45', .8) if i % 4 else mat('blom', '#C9543B', .7), sidor=8)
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

def gatan():
    grupp('gata'); M = _m(); r = random.Random(5); z = -SOCKEL
    yta([(-27, -17, z - .14), (27, -17, z - .14), (27, -4.2, z - .14), (-27, -4.2, z - .14)], M['gata'], namn='gata'); lada(0, 1.4, z - .14, 54, 11.2, .14, M['trottoar'], .02, namn='trottoar')
    for sg in (-1, 1): lada(sg * (HB + 1.0), 1.7, z, 2.6, .3, 2.5, M['sten'], .02); lada(sg * (HB + 1.0), 1.7, z + 2.5, 2.7, .44, .12, M['list'], .02); [klot(sg * (HB + .2 + i * .28), 2.05, z + 2.7 + .16 * math.sin(i * 2.3), .34, mat('blad1', '#3E6B45', .8), sidor=10) for i in range(7)]
    ruta = mat('grannruta', '#FFBE6E', .6, ljus=1.5); mork = mat('grannmork', '#1A2136', .25)
    farger = ['#8A5A48', '#6E6A78', '#A08258', '#5B6B70', '#8B6B5E', '#73604F']
    for sg in (-1, 1):
        x = HB + 1.9
        for k in range(2):
            b = r.uniform(7.2, 9.4); h = r.uniform(8.6, 12.8); dj = 7; cx = sg * (x + b / 2); yy = .6 + k * .5; m = mat(f'granne{k}{sg}', farger[(k + (3 if sg > 0 else 0)) % 6], .9, sorts='puts', skala=.25)
            lada(cx, yy + dj / 2, z, b, dj, h, m, .02, namn='granne'); lada(cx, yy - .06, z + h - .3, b + .2, .3, .32, M['list'], .02); lada(cx, yy - .03, z, b, .1, .8, M['sten'], .01)
            tb = b / 2 + .3; th = r.uniform(1.6, 2.6)
            for s in (-1, 1): L = math.hypot(tb, th); lada(cx + s * tb / 2, yy + dj / 2, z + h + th / 2 - .1, L, dj + .5, .2, M['plat'], .02, rot=(0, s * math.atan2(th, tb), 0))
            yta([(cx - tb, yy + .02, z + h), (cx + tb, yy + .02, z + h), (cx, yy + .02, z + h + th)], m)
            n = int(b / 1.75); van = int((h - 1.2) / 2.75)
            for v in range(van):
                for i in range(n):
                    u = cx - b / 2 + b / n * (i + .5); zz = z + 1.25 + v * 2.75; lada(u, yy - .03, zz - .05, 1.16, .06, 1.72, M['list'], .01); lada(u, yy - .055, zz, .96, .03, 1.6, ruta if r.random() < .34 else mork, 0)
                    lada(u, yy - .075, zz, .05, .03, 1.6, M['list'], 0); lada(u, yy - .075, zz + 1.02, .96, .03, .05, M['list'], 0)
            x += b + r.uniform(.0, .3)
    # Lyktorna, träden och bänken
    for x in (-8.2, 8.2):
        svarv(x, -3.3, z, [(0, 0), (.2, 0), (.19, .12), (.1, .2), (.08, .7), (.05, .8), (.04, 3.1), (.07, 3.16), (.03, 3.24), (.03, 3.4), (.13, 3.46), (0, 3.46)], M['svart'], 20); svarv(x, -3.3, z + 3.46, [(.12, 0), (.2, .42), (.0, .42)], M['glob'], 6); svarv(x, -3.3, z + 3.88, [(.25, 0), (.1, .18), (.03, .24), (0, .34)], M['svart'], 6)
        lampa('lykta', x, -3.3, z + 3.68, 260, '#FFC07A', .2)
    for x, y, h in ((-6.9, -1.9, 3.6), (7.0, -2.0, 3.3), (-13.5, -2.6, 4.4), (13.8, -2.5, 4.6)):
        cyl(x, y, z, .11, h * .5, mat('stam', '#4A372B', .9), r2=.07, sidor=12); lada(x, y, z, 1.1, 1.1, .05, M['svart'], .01)
        for i in range(34): 
            a = r.uniform(0, 6.28); q = r.uniform(0, 1); klot(x + math.cos(a) * q * h * .27, y + math.sin(a) * q * h * .27, z + h * .52 + r.uniform(0, 1) * h * .5 * (1.15 - q), r.uniform(.24, .42) * h / 3.6, mat('blad1', '#3E6B45', .8) if i % 3 else mat('blad2', '#55804C', .8), sidor=10)
    lada(4.6, -2.2, z + .4, 1.8, .42, .05, mat('ek', '#B98B58', .5, sorts='tra', skala=1.2), .01); [lada(4.6 + s * .7, -2.2, z, .06, .4, .42, M['svart'], .01) for s in (-1, 1)]; lada(4.6, -2.0, z + .62, 1.8, .05, .3, mat('ek'), .01)
    return GRUPP[0]
