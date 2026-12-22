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
    return {'puts': mat('fasad', '#DDBB88', .85, sorts='puts', skala=.55, bump=.35), 'list': mat('list', '#EFE6D2', .7), 'sten': mat('sockel', '#6F6A68', .8, sorts='puts', skala=.6), 'plat': mat('plat', '#3C5A54', .45, .3),
            'snitt': mat('snitt', '#E8DDC6', .7), 'massing': mat('massing', '#C79A4B', .24, 1), 'svart': mat('svart', '#0E1118', .22), 'port': mat('port', '#23483C', .35), 'insida': mat('insida', '#C9B28C', .85),
            'gata': mat('gata', '#5A5D68', .5, sorts='gatsten', skala=3.2, bump=.5), 'trottoar': mat('trottoar', '#8E8B8A', .7, sorts='hallar'), 'koppar': mat('koppar', '#8A5A3E', .42, .25),
            'blad': [mat(f'blad{i}', c, .75) for i, c in enumerate(('#3F6E45', '#5C8A4E', '#2F5A3E', '#6E9A56', '#1C3226'))], 'glob': mat('glob', '#FFDCA6', .4, ljus=9)}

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
    vagg([(min(sg * a, sg * b), max(sg * a, sg * b), c, d) for a, b, c, d in plattor], y0 - t, y0, M['puts'])
    pts = [(0, TOPP), (VH / LUT, TOPP), (0, tak(0, -.02))]
    for y, vand in ((y0 - t, sg < 0), (y0, sg > 0)):
        P = [(sg * a, y, c) for a, c in pts]; yta(P[::-1] if vand else P, M['puts'], namn='gavel')
    # Lister, omfattningar, fönsterbågar
    for z, h, d in ((VAN - .16, .16, .09), (VAN, .06, .15), (TOPP - .34, .1, .07), (TOPP - .16, .1, .16), (TOPP - .06, .12, .26), (TOPP + .06, .06, .33), (-.3, .44, .07), (.14, .05, .1)): lada(sg * (x0 + x1) / 2, y0 - t - d / 2 + .01, z, x1 - x0, d, h, M['list'] if z > .2 else M['sten'], .012)
    for i in range(27): lada(sg * (x0 + .11 + i * .212), y0 - t - .07, TOPP - .245, .1, .13, .09, M['list'], .006, namn='tand')   # tandsnittet under takfoten
    # Rusticerad bottenvåning: rader av huggen puts med skugga emellan
    for i in range(7):
        a_, b_ = .24 + i * .405, .24 + i * .405 + .365; hinder = sorted((cx - w / 2 - .2, cx + w / 2 + .2) for (cx, cz, w, hh) in hal[:2] if cz - .16 < b_ and cz + hh + .34 > a_); a = x0
        for (h0, h1) in hinder + [(x1 - .34, x1)]:
            if h0 - a > .06: lada(sg * (a + h0) / 2, y0 - t - .012, a_, h0 - a, .05, b_ - a_, M['puts'], .02, namn='rustik')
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
            lada(sg * cx, yy - .3, cz + .001, 1.1, .5, .02, mat('matta_d', '#4A3426', .95), .004); lada(sg * cx + 1.13, yy - .045, cz + 1.12, .2, .03, .34, M['massing'], .01)   # dörrmattan och porttelefonen
            for i in range(8): cyl(sg * cx + 1.13 + (i % 2 - .5) * .07, yy - .07, cz + 1.17 + (i // 2) * .062, .013, .02, M['svart'], rot=(math.pi / 2, 0, 0), sidor=10, fas=0)
            for s in (-1, 1):   # buxbom i kruka på var sida om trappan
                bx = sg * cx + s * 1.62; svarv(bx, yy - .55, -SOCKEL, [(0, 0), (.2, 0), (.21, .05), (.27, .42), (.31, .44), (.31, .5), (.25, .5), (0, .47)], mat('kruka', '#2B2F3A', .5), 28); cyl(bx, yy - .55, -.1, .03, .3, mat('stam', '#4A372B', .9), sidor=10); krona(r0_, bx, yy - .55, .42, .33, .33, 420, .05, M['blad'][:3] + M['blad'][4:], .05)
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
            for i in range(26): klot(sg * cx + r.uniform(-.46, .46), yy - .2 + r.uniform(-.09, .06), cz + .16 + r.uniform(0, .13), r.uniform(.035, .07), M['blad'][i % 3] if i % 3 else mat('blom', '#C9543B', .7), sidor=8)
            lov([(sg * cx + r.uniform(-.49, .49), yy - .2 + r.uniform(-.13, .08), cz + .12 + r.uniform(0, .19), r.uniform(.035, .06), Vector((r.gauss(0, 1), -1, r.gauss(.6, 1))).normalized(), r.uniform(0, 6)) for i in range(120)], M['blad'][:3])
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
    ror([sadel, (x - .23, y, h + .58)], .012, M['massing'], upplosning=1); lada(x - .24, y, h + .58, .26, .14, .06, mat('sadel', '#7A4A2C', .5), .028, seg=3); ring(vev[0], y - .03, vev[2], .075, .008, M['massing'], rot=(math.pi / 2, 0, 0), sidor=28)
    for i in range(5): ror([(x + .5, y - .17, h + .33 + i * .06), (x + .74, y - .17, h + .33 + i * .06), (x + .74, y + .17, h + .33 + i * .06), (x + .5, y + .17, h + .33 + i * .06)], .007, mat('korg', '#A97B4B', .7), slut=True, upplosning=3)
    for u, v in ((.52, -.17), (.62, -.17), (.72, -.17), (.52, .17), (.62, .17), (.72, .17), (.74, 0), (.5, 0)): cyl(x + u, y + v, h + .33, .006, .24, mat('korg'), sidor=8, fas=0)
    lada(x + .62, y, h + .32, .25, .33, .012, mat('korg'), .003)

def gatan():
    grupp('gata'); M = _m(); r = random.Random(5); z = -SOCKEL
    for i in range(18):   # marken i rutor, så att det som syns nära får tätare bild än det långt bort
        for j in range(4): a, c = -27 + i * 3, -17 + j * 3.2; yta([(a, c, z - .14), (a + 3, c, z - .14), (a + 3, c + 3.2, z - .14), (a, c + 3.2, z - .14)], M['gata'], namn='gata')
        a = -27 + i * 3; yta([(a, -4.05, z), (a + 3, -4.05, z), (a + 3, -1.4, z), (a, -1.4, z)], M['trottoar'], namn='trottoar'); yta([(a, -1.4, z), (a + 3, -1.4, z), (a + 3, 7, z), (a, 7, z)], M['trottoar'], namn='trottoar')
        for k in range(3): lada(a + k + .5, -4.12, z - .14, .985, .17, .15, M['sten'], .015, namn='kantsten')
    for sg in (-1, 1): lada(sg * (HB + 1.0), 1.7, z, 2.6, .3, 2.5, M['sten'], .02); lada(sg * (HB + 1.0), 1.7, z + 2.5, 2.7, .44, .12, M['list'], .02); [krona(r, sg * (HB + .3 + i * .42), 2.05, z + 2.75 + .12 * math.sin(i * 2.3), .42, .36, 330, .08, M['blad']) for i in range(5)]
    ruta = fonstermat('grannruta', True); mork = fonstermat('grannmork', False); nr = 0
    farger = ['#8A5A48', '#6E6A78', '#A08258', '#5B6B70', '#8B6B5E', '#73604F']
    for sg in (-1, 1):
        x = HB + 1.9
        for k in range(2):
            b = r.uniform(7.2, 9.4); h = r.uniform(8.6, 12.8); dj = 7; cx = sg * (x + b / 2); yy = .6 + k * .5; m = mat(f'granne{k}{sg}', farger[(k + (3 if sg > 0 else 0)) % 6], .9, sorts='puts', skala=.25)
            lada(cx, yy + dj / 2, z, b, dj, h, m, .02, namn='granne'); lada(cx, yy - .06, z + h - .3, b + .2, .3, .2, M['list'], .02); lada(cx, yy - .1, z + h - .12, b + .34, .42, .12, M['list'], .02)
            tb = b / 2 + .3; th = r.uniform(1.6, 2.6)
            for s in (-1, 1): L = math.hypot(tb, th); lada(cx + s * tb / 2, yy + dj / 2, z + h + th / 2 - .1, L, dj + .5, .2, M['plat'], .02, rot=(0, s * math.atan2(th, tb), 0))
            yta([(cx - tb, yy + .02, z + h), (cx + tb, yy + .02, z + h), (cx, yy + .02, z + h + th)], m)
            n = int(b / 1.75); van = round((h - 1.0) / 2.85); vh = (h - .95) / van; lada(cx, yy - .02, z + 1.0 + vh - .42, b + .04, .12, .1, M['list'], .01); lada(cx, yy - .03, z, b, .1, .8, M['sten'], .01)
            for v in range(van):
                for i in range(n):
                    u = cx - b / 2 + b / n * (i + .5); zz = z + 1.25 + v * vh; lada(u, yy - .03, zz - .05, 1.16, .06, 1.72, M['list'], .01); nr += 1; yta([(u - .48, yy - .065, zz), (u + .48, yy - .065, zz), (u + .48, yy - .065, zz + 1.6), (u - .48, yy - .065, zz + 1.6)], ruta if r.random() < .4 else mork, [(nr + .001, 0), (nr + .999, 0), (nr + .999, 1), (nr + .001, 1)], 'grannruta')
                    lada(u, yy - .075, zz, .05, .03, 1.6, M['list'], 0); lada(u, yy - .075, zz + 1.02, .96, .03, .05, M['list'], 0)
            x += b + r.uniform(.0, .3)
    # Lyktorna, träden och bänken
    for x in (-8.2, 8.2):
        svarv(x, -3.3, z, [(0, 0), (.2, 0), (.19, .12), (.1, .2), (.08, .7), (.05, .8), (.04, 3.1), (.07, 3.16), (.03, 3.24), (.03, 3.4), (.13, 3.46), (0, 3.46)], M['svart'], 20); svarv(x, -3.3, z + 3.46, [(.12, 0), (.2, .42), (.0, .42)], M['glob'], 6); svarv(x, -3.3, z + 3.88, [(.25, 0), (.1, .18), (.03, .24), (0, .34)], M['svart'], 6)
        lampa('lykta', x, -3.3, z + 3.68, 260, '#FFC07A', .2)
    for x, y, h in ((-6.9, -1.9, 3.9), (7.0, -2.0, 3.7), (-13.5, -2.6, 4.6), (13.8, -2.5, 4.8)):
        lada(x, y, z, 1.1, 1.1, .03, M['svart'], .01); ring(x, y, z + .035, .42, .012, M['svart'], sidor=40); k = h / 3.9; stam = mat('stam', '#4A372B', .9)
        ror([(x, y, z), (x + .03, y, z + .8 * k), (x - .02, y + .02, z + 1.7 * k), (x + .02, y, z + 2.3 * k)], .075 * k, stam); [ror([(x, y, z + 1.45 * k), (x + math.cos(a) * .3 * k, y + math.sin(a) * .3 * k, z + 1.95 * k), (x + math.cos(a) * .55 * k, y + math.sin(a) * .55 * k, z + 2.5 * k)], .032 * k, stam) for a in (.4, 1.7, 2.9, 4.1, 5.4)]
        krona(r, x, y, z + 2.75 * k, 1.12 * k, 1.2 * k, 2600 if abs(x) < 8 else 1500, .1 * k, M['blad'], .3)
    cykel(M, 1.55, -.62, z)
    lada(4.6, -2.2, z + .4, 1.8, .42, .05, mat('ek', '#B98B58', .5, sorts='tra', skala=1.2), .01); [lada(4.6 + s * .7, -2.2, z, .06, .4, .42, M['svart'], .01) for s in (-1, 1)]; lada(4.6, -2.0, z + .62, 1.8, .05, .3, mat('ek'), .01)
    return GRUPP[0]
