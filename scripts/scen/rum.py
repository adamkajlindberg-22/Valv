# De sju rummen. Varje rum byggs kring mitten cx med golvet på z, öppet framåt (y = 0) och med bakväggen på y = D.
# Namn som börjar på d_ är det som rör sig på hemsidan. De bakas för sig.
import math, random
from lib import *

B, D, H = 5.4, 4.3, 3.1      # rummets bredd, djup och höjd
BILD = {}

def material():
    MAPP[0] = BILD['mapp']
    M = {
        'massing': mat('massing', '#C79A4B', .24, 1), 'massingmatt': mat('massingmatt', '#A8853F', .42, 1),
        'valnot': mat('valnot', '#6A4128', .38, sorts='tra', skala=1.4), 'mork': mat('mork', '#33201A', .34, sorts='tra', skala=1.4),
        'ek': mat('ek', '#B98B58', .5, sorts='tra', skala=1.2), 'svart': mat('svart', '#0E1118', .22), 'svartmatt': mat('svartmatt', '#14161d', .6),
        'marmor': mat('marmor', '#E9E6DC', .18, sorts='puts', skala=.6), 'gront': mat('gront', '#1E4A3A', .3),
        'papper': mat('papper', '#F7F4EA', .8), 'papper2': mat('papper2', '#EADFC8', .85), 'krukvaxt': mat('krukvaxt', '#2F5B3C', .5), 'krukvaxt2': mat('krukvaxt2', '#46784B', .5),
        'glob': mat('glob', '#FFDCA6', .4, ljus=9), 'skarm': mat('skarm', '#FFD59A', .7, ljus=3.2), 'rott': mat('rott', '#B3341F', .35), 'rodljus': mat('rodljus', '#FF5A3C', .4, ljus=7),
        'blasammet': mat('blasammet', '#27407A', .85, sheen=.7), 'gronsammet': mat('gronsammet', '#1F5A45', .85, sheen=.7), 'rodsammet': mat('rodsammet', '#8E2A22', .85, sheen=.7), 'ockra': mat('ockra', '#C08A34', .85, sheen=.5),
        'glasvatten': mat('glasvatten', '#C9D8DA', .08), 'lader': mat('lader', '#7A3E22', .42, sorts='puts'), 'vit': mat('vit', '#F1EEE4', .6),
    }
    for k in ('faktura', 'bluff', 'protokoll', 'rapport', 'anslag', 'tavla1', 'tavla2', 'tavla3', 'tavla4', 'urtavla'): M[k] = bildmat(k, f"{BILD['mapp']}/{k}.png")
    return M

def skal(M, cx, z, vagg, golv, panel=None, panelh=1.0, tak=None, lister=True, sidor=True):
    x0, x1 = cx - B / 2, cx + B / 2; tak = tak or M['vit']
    yta([(x0, 0, z), (x1, 0, z), (x1, D, z), (x0, D, z)], golv, namn='golv')
    yta([(x0, D, z), (x1, D, z), (x1, D, z + H), (x0, D, z + H)], vagg, namn='bakvagg')
    yta([(x0, 0, z), (x0, D, z), (x0, D, z + H), (x0, 0, z + H)], vagg, namn='sidav'); yta([(x1, D, z), (x1, 0, z), (x1, 0, z + H), (x1, D, z + H)], vagg, namn='sidah')
    yta([(x0, D, z + H), (x1, D, z + H), (x1, 0, z + H), (x0, 0, z + H)], tak, namn='tak')
    if not lister: return
    p = panel or vagg
    def varv(zz, h, t, m):
        lada(cx, D - t / 2, zz, B, t, h, m, .008); lada(x0 + t / 2, D / 2, zz, t, D, h, m, .008); lada(x1 - t / 2, D / 2, zz, t, D, h, m, .008)
    varv(z, .16, .035, p); varv(z + H - .13, .13, .09, tak); varv(z + H - .2, .05, .05, tak)
    if panel:
        varv(z, panelh, .02, panel); varv(z + panelh, .045, .05, panel); varv(z + panelh + .045, .012, .045, M['massing'])
        n = 6; bb = B / n
        for i in range(n): lada(x0 + bb * (i + .5), D - .03, z + .24, bb - .16, .025, panelh - .36, panel, .012)
        for s, x in ((1, x0), (-1, x1)):
            for i in range(4): lada(x + s * .03, D / 4 * (i + .5), z + .24, .025, D / 4 - .16, panelh - .36, panel, .012)

def ben(M, x, y, z, h, r=.028, m=None): svarv(x, y, z, [(r * .55, 0), (r * .7, .03), (r * .5, .05), (r, h * .55), (r * 1.15, h * .86), (r * .8, h * .9), (r * 1.2, h * .94), (r * 1.2, h)], m or M['massing'], 16)

def skrivbord(M, x, y, z, b=2.2, d=1.0, h=.8, m='valnot', skiva=None):
    lada(x, y, z + h - .07, b, d, .07, M[m], .018, namn='skiva')
    lada(x, y, z + h, b - .16, d - .16, .006, skiva or M['gront'], .002)
    for s in (-1, 1):
        lada(x + s * (b / 2 - .27), y, z + .1, .46, d - .1, h - .17, M[m], .012)
        for i in range(3):
            lada(x + s * (b / 2 - .27), y - d / 2 + .045, z + .14 + i * .185, .4, .03, .165, M[m], .01); klot(x + s * (b / 2 - .27), y - d / 2 + .02, z + .222 + i * .185, .018, M['massing'], sidor=12)
        for u in (-1, 1):
            for v in (-1, 1): cyl(x + s * (b / 2 - .27) + u * .17, y + v * (d / 2 - .12), z, .022, .1, M['massing'], r2=.032, sidor=14)
    lada(x, y + d / 2 - .12, z + .3, b - .9, .03, h - .4, M[m], .008)

def stol(M, x, y, z, vrid, tyg, m='mork', k=1.):
    """En klädd stol som är vänd mot vinkeln vrid (0 = mot +y)."""
    fore = set(GRUPP[0].objects)
    lada(0, 0, .43, .5, .5, .06, M[m], .02); lada(0, 0, .48, .47, .47, .085, tyg, .035, seg=3)
    for u in (-1, 1):
        cyl(u * .2, .2, 0, .014, .44, M['massing'], r2=.022, sidor=14); cyl(u * .2, -.2, 0, .014, .44, M['massing'], r2=.022, sidor=14)
    r = lada(0, -.24, .56, .46, .075, .5, tyg, .035, rot=(math.radians(8), 0, 0), seg=3); lada(0, -.275, .55, .5, .025, .54, M[m], .02, rot=(math.radians(8), 0, 0))
    _flytta(fore, x, y, z, vrid, k)

def _flytta(fore, x, y, z, vrid=0, k=1.):
    T = Matrix.Translation((x, y, z)) @ Matrix.Rotation(vrid, 4, 'Z') @ Matrix.Scale(k, 4)
    for o in GRUPP[0].objects:
        if o not in fore: o.matrix_basis = T @ o.matrix_basis

def bankirlampa(M, x, y, z, k=1., m='gront', watt=9):
    svarv(x, y, z, [(.0, 0), (.13 * k, 0), (.13 * k, .02 * k), (.05 * k, .04 * k), (.018 * k, .07 * k), (.018 * k, .36 * k), (.03 * k, .38 * k), (0, .4 * k)], M['massing'], 28)
    n = 18; v = []; f = []
    for i in range(n + 1):
        a = math.pi * i / n
        for s in (-1, 1): v.append((x + s * .24 * k, y + math.cos(a) * .1 * k, z + .36 * k + math.sin(a) * .1 * k))
    for i in range(n): f.append((i * 2, i * 2 + 1, i * 2 + 3, i * 2 + 2))
    me = bpy.data.meshes.new('skarm'); me.from_pydata(v, [], f); me.update(); ob = bpy.data.objects.new('skarm', me); bpy.context.scene.collection.objects.link(ob); mjuk(ob)
    so = ob.modifiers.new('t', 'SOLIDIFY'); so.thickness = .012 * k; from lib import _lagg; _lagg(ob, M[m])
    for s in (-1, 1): ring(x + s * .24 * k, y, z + .36 * k, .1 * k, .007 * k, M['massing'], rot=(0, math.pi / 2, 0), sidor=32)
    cyl(x, y, z + .33 * k, .035 * k, .02 * k, M['glob'], sidor=16); lampa('lampa', x, y - .02, z + .33 * k, watt, r=.05)

def pendel(M, x, y, topp, langd, r=.17, watt=45, klotlampa=True):
    cyl(x, y, topp - .03, .07, .03, M['massing']); cyl(x, y, topp - langd, .008, langd, M['massing'], sidor=10)
    klot(x, y, topp - langd - r * .8, r, M['glob'], sidor=32); cyl(x, y, topp - langd - .02, .05, .06, M['massing'], r2=.03); lampa('lampa', x, y, topp - langd - r * .8, watt, r=r)
    for o in GRUPP[0].objects:
        if o.name.startswith('klot') and o.data.materials and o.data.materials[0].name == 'glob': o.visible_shadow = False

def vaxt(M, x, y, z, h=1.3, seed=1, kruka='marmor'):
    svarv(x, y, z, [(0, 0), (.15, 0), (.2, .34), (.215, .36), (.19, .36), (.18, .3), (0, .3)], M[kruka], 32); r = random.Random(seed)
    for i in range(26):
        a = r.uniform(0, 2 * math.pi); l = r.uniform(.45, 1) * h; ut = r.uniform(.16, .52) * h; b = r.uniform(.045, .085)
        P = [(x, y, z + .3), (x + math.cos(a) * ut * .35, y + math.sin(a) * ut * .35, z + .3 + l * .62), (x + math.cos(a) * ut, y + math.sin(a) * ut, z + .3 + l * r.uniform(.7, .9))]
        v = []; f = []; n = 9; tx, ty = -math.sin(a), math.cos(a)
        for k in range(n + 1):
            t = k / n; p = [(1 - t) ** 2 * P[0][q] + 2 * t * (1 - t) * P[1][q] + t * t * P[2][q] for q in range(3)]; w = b * math.sin(math.pi * min(1, t * .92 + .06)) ** .8 if t > .25 else .006
            v += [(p[0] - tx * w, p[1] - ty * w, p[2] - w * .25), (p[0], p[1], p[2]), (p[0] + tx * w, p[1] + ty * w, p[2] - w * .25)]
        for k in range(n): q = k * 3; f += [(q, q + 1, q + 4, q + 3), (q + 1, q + 2, q + 5, q + 4)]
        me = bpy.data.meshes.new('blad'); me.from_pydata(v, [], f); me.update(); ob = bpy.data.objects.new('blad', me); bpy.context.scene.collection.objects.link(ob); mjuk(ob)
        from lib import _lagg; _lagg(ob, M['krukvaxt' if i % 3 else 'krukvaxt2'])

def bocker(M, x, y, z, bredd, h, d, farger, seed=1, rygg=True, etikett=False, hoppa=None):
    r = random.Random(seed); u = x - bredd / 2
    while u < x + bredd / 2 - .05:
        w = r.uniform(.05, .085) if not etikett else .098; hh = h * (r.uniform(.8, 1) if not etikett else .96); m = farger[r.randrange(len(farger))] if not etikett else farger[int((u - x + bredd / 2) / .3) % len(farger)]
        if hoppa and abs(u + w / 2 - hoppa) < .052: u += w + .004; continue
        lada(u + w / 2, y, z, w, d, hh, m, .006, namn='bok', seg=1)
        if etikett:
            lada(u + w / 2, y - d / 2 - .002, z + hh * .52, w * .66, .006, hh * .27, M['papper'], 0); cyl(u + w / 2, y - d / 2 - .002, z + hh * .2 - .003, .018, .006, M['massing'], rot=(math.pi / 2, 0, 0), sidor=10, fas=0)
        elif rygg:
            for q in (.2, .78): lada(u + w / 2, y - d / 2 - .001, z + hh * q, w * .9, .004, .012, M['massing'], 0)
        u += w + .004

def matta(M, x, y, z, b, d, m, kant): lada(x, y, z, b, d, .012, kant, .004); lada(x, y, z + .006, b - .16, d - .16, .012, m, .004); lada(x, y, z + .008, b - .24, d - .24, .0125, kant, .003); lada(x, y, z + .009, b - .28, d - .28, .013, m, .003)

# ---------------------------------------------------------------- rummen
def trapphus(M, cx, z):
    skal(M, cx, z, mat('v_trapp', '#D9CDB4', .85, sorts='puts', skala=.5), mat('g_trapp', '#E4DDCB', .16, sorts='rutor', skala=2.6), mat('p_trapp', '#1F3A3C', .35), 1.15)
    # Brevlådorna
    x = cx - 1.35; lada(x, D - .16, z + .95, 1.62, .26, 1.16, M['valnot'], .02)
    for i in range(4):
        for j in range(3):
            u = x - .585 + i * .39; v = z + 1.0 + j * .36; lada(u, D - .3, v, .355, .03, .32, M['massing'], .012); lada(u, D - .318, v + .2, .22, .012, .035, M['svart'], .004); lada(u, D - .32, v + .07, .13, .008, .05, M['papper'], .002)
    # Anslaget
    x = cx + .35; lada(x, D - .03, z + 1.12, 1.02, .05, 1.36, M['massing'], .014); lada(x, D - .045, z + 1.16, .94, .05, 1.28, M['valnot'], .006)
    yta([(x - .4, D - .078, z + 1.24), (x + .4, D - .078, z + 1.24), (x + .4, D - .078, z + 2.33), (x - .4, D - .078, z + 2.33)], M['anslag'], [(0, 0), (1, 0), (1, 1), (0, 1)], 'anslaget')
    ror([(x, D - .02, z + 2.62), (x, D - .3, z + 2.72), (x, D - .34, z + 2.6)], .011, M['massing']); cyl(x, D - .33, z + 2.33, .03, .5, M['massing'], rot=(0, math.pi / 2, 0)); lampa('tavellampa', x, D - .5, z + 2.55, 26, mot=(x, D - .08, z + 1.6), spot=100, r=.08)
    # Trappan
    n = 9
    for i in range(n):
        lada(cx + 2.0, .55 + i * .3, z, 1.35, .34, .185 * (i + 1), M['marmor'], .012); lada(cx + 2.0, .56 + i * .3, z + .185 * (i + 1), .9, .33, .014, M['rodsammet'], .004)
        cyl(cx + 1.38, .55 + i * .3, z + .185 * (i + 1), .012, .86, M['massing'], sidor=12)
    ror([(cx + 1.38, .32, z + 1.0), (cx + 1.38, .55, z + 1.06), (cx + 1.38, 1.75, z + 1.06 + .74), (cx + 1.38, 2.98, z + 1.06 + 1.5)], .026, M['valnot'])
    svarv(cx + 1.38, .3, z, [(0, 0), (.085, 0), (.085, .05), (.05, .1), (.06, .5), (.045, .9), (.075, .97), (.07, 1.06), (0, 1.13)], M['valnot'], 24); klot(cx + 1.38, .3, z + 1.16, .065, M['massing'])
    # Bänken och paraplyerna
    lada(cx - 1.35, D - .5, z + .4, 1.5, .4, .06, M['valnot'], .014); lada(cx - 1.35, D - .5, z + .46, 1.44, .38, .07, M['gronsammet'], .03, seg=3)
    for u in (-.62, .62):
        for v in (-.13, .13): ben(M, cx - 1.35 + u, D - .5 + v, z, .4, .02)
    svarv(cx - 2.38, D - .5, z, [(0, 0), (.13, 0), (.12, .06), (.14, .5), (.125, .5), (.11, .08), (0, .08)], M['massing'], 28)
    for i, m in enumerate(('rott', 'svart', 'gront')): cyl(cx - 2.38 + (i - 1) * .05, D - .5, z + .1, .022, .66, M[m], r2=.05, rot=(math.radians(4 - i * 4), math.radians(i * 5 - 5), 0), sidor=12)
    vaxt(M, cx - 2.3, 1.2, z, 1.15, 4); pendel(M, cx - .6, 2.0, z + H, .62, .19, 85)
    matta(M, cx - .7, 1.5, z, 2.0, 1.3, mat('matta1', '#7E2C25', .95), M['ockra'])
    # Breven på väg till styrelsen
    for i, (u, v, w) in enumerate(((-1.75, 2.3, 1.75), (-1.05, 1.9, 2.05), (-.45, 2.5, 1.55), (-1.4, 1.5, 1.45))):
        lada(cx + u, v, z + w, .36, .012, .24, M['papper'], .004, rot=(math.radians(-14 + i * 6), math.radians(-12 + i * 9), math.radians(i * 11 - 16)), namn=f'd_brev{i}')

def kassor(M, cx, z):
    skal(M, cx, z, mat('v_kass', '#B27C2E', .85, sorts='tapet'), mat('g_kass', '#8A5A35', .3, sorts='fiskben'), M['mork'], 1.0)
    matta(M, cx, 1.9, z, 3.6, 2.5, mat('matta2', '#22345A', .95), M['ockra']); skrivbord(M, cx, 1.95, z, 2.7, 1.25, .84, 'valnot')
    b = z + .85
    ark(cx + .1, 1.72, b, .52, .735, M['faktura'], .06, .006, 'fakturan')
    for i in range(7): ark(cx - .82 + .008 * i, 1.75 + .006 * (i % 3), b + i * .012, .44, .62, M['papper'], -.1 + .05 * ((i * 7) % 5 - 2), .008)
    ark(cx - .8, 1.76, b + .09, .44, .62, M['faktura'], -.05, .008)
    svarv(cx + .72, 1.6, b, [(0, 0), (.15, 0), (.155, .02), (.15, .035), (.12, .04), (.115, .03), (0, .03)], M['massing'], 32); cyl(cx + .72, 1.6, b + .02, .11, .012, M['rott'])
    # Stämpeln, i mässing och valnöt
    svarv(cx + .22, 1.62, b + .34, [(0, 0), (.115, 0), (.115, .05), (.09, .075), (.035, .09), (.03, .17), (.06, .22), (.068, .28), (.045, .34), (0, .36)], M['valnot'], 36, 'd_stampel'); cyl(cx + .22, 1.62, b + .335, .12, .035, M['massing'], namn='d_stampelfot')
    bankirlampa(M, cx - .1, 2.36, b, 1.15, watt=16); cyl(cx + 1.05, 2.1, b, .055, .13, M['massing']); 
    for i in range(4): cyl(cx + 1.05 + .02 * (i - 1.5), 2.1, b + .06, .008, .24, M[('svart', 'rott', 'valnot', 'gront')[i]], rot=(math.radians(8 * (i - 1.5)), math.radians(7 * (i - 2)), 0), sidor=8)
    # Räknemaskinen
    lada(cx + 1.0, 1.72, b, .3, .36, .09, M['svart'], .02, rot=(math.radians(8), 0, math.radians(-14)))
    for i in range(4):
        for j in range(4): cyl(cx + .925 + i * .05, 1.6 + j * .062 - i * .012, b + .09 + j * .008, .017, .014, M['papper' if i < 3 else 'rott'], sidor=12, fas=0)
    stol(M, cx + .15, 3.0, z, math.pi, M['gronsammet'], k=1.15)
    # Skåpet med fack och pendylen
    x = cx + 1.95; lada(x, D - .28, z, 1.2, .5, 1.9, M['valnot'], .018); lada(x, D - .28, z + 1.9, 1.3, .58, .07, M['valnot'], .02)
    for i in range(4):
        for j in range(5): lada(x - .43 + i * .287, D - .54, z + .12 + j * .35, .262, .03, .32, M['ek'], .008); klot(x - .43 + i * .287, D - .565, z + .22 + j * .35, .016, M['massing'], sidor=10); lada(x - .43 + i * .287, D - .56, z + .3 + j * .35, .14, .01, .05, M['papper'], .002)
    lada(x, D - .28, z + 1.97, .34, .2, .36, M['mork'], .02); yta([(x - .13, D - .385, z + 2.02), (x + .13, D - .385, z + 2.02), (x + .13, D - .385, z + 2.28), (x - .13, D - .385, z + 2.28)], M['urtavla'], [(0, 0), (1, 0), (1, 1), (0, 1)]); ring(x, D - .39, z + 2.15, .135, .012, M['massing'], rot=(math.pi / 2, 0, 0))
    for i in range(3): tavla(cx - 1.75 + i * .86, D, z + 1.45, .52, .66, M[('tavla4', 'tavla2', 'tavla3')[i]], M['massing'], .03, .035)
    vaxt(M, cx - 2.25, D - .5, z, 1.45, 11, 'gront'); pendel(M, cx - .3, 1.9, z + H, .5, .16, 70)

def sparren(M, cx, z):
    v = mat('v_sparr', '#3A4C8C', .6); skal(M, cx, z, v, mat('g_sparr', '#5A6280', .14, sorts='rutor', skala=2.2), mat('p_sparr', '#2A3769', .35), 1.0, tak=mat('t_sparr', '#4A5890', .7))
    x, y = cx + .35, 1.75
    for r, h0, h1 in ((.62, 0, .1), (.5, .1, .17)): cyl(x, y, z + h0, r, h1 - h0, M['svart'], sidor=64, fas=.012)
    ring(x, y, z + .1, .56, .012, M['massing']); svarv(x, y, z + .17, [(0, 0), (.36, 0), (.36, .04), (.26, .09), (.24, .55), (.3, .63), (.44, .66), (.46, .7), (.46, .74), (0, .74)], M['mork'], 48); ring(x, y, z + .89, .462, .012, M['massing'])
    b = z + .91; lada(x, y + .08, b, .34, .12, .04, M['massing'], .01); r = math.radians(-10); h = .95; w = h * .707
    yta([(x - w/2, y + .02, b + .04), (x + w/2, y + .02, b + .04), (x + w/2, y + .02 + h * math.sin(-r), b + .04 + h * math.cos(r)), (x - w/2, y + .02 + h * math.sin(-r), b + .04 + h * math.cos(r))], M['bluff'], [(0, 0), (1, 0), (1, 1), (0, 1)], 'd_bluff')
    ring(x, y, b + .01, .43, .018, M['massing'])   # glaskupan ställs här på hemsidan
    lampa('rod', x, y - .5, z + H - .15, 150, '#FF7A58', .1, 60, (x, y, z + 1.2)); lampa('vitt', x - 1.2, y - 1.5, z + 2.4, 240, '#FFE2BC', .2, 50, (x, y, z + 1.4)); cyl(x, y - .5, z + H - .16, .13, .16, M['massing']); cyl(x, y - .5, z + H - .17, .1, .02, M['rodljus'])
    # Repet framför
    P = [(x - 1.25, y - .55), (x - .45, y - 1.12), (x + .5, y - 1.12), (x + 1.25, y - .55)]
    for u, w in P: svarv(u, w, z, [(0, 0), (.15, 0), (.15, .02), (.05, .045), (.018, .07), (.018, .8), (.035, .82), (.035, .86), (.02, .88), (.034, .93), (0, .97)], M['massing'], 28)
    for (a, c), (e, f) in zip(P, P[1:]): ror([(a, c, z + .84), ((a + e) / 2, (c + f) / 2, z + .6), (e, f, z + .84)], .024, M['rodsammet'])
    # Telefonen på sitt bord
    tx, ty = cx - 1.75, 2.0; cyl(tx, ty, z + .76, .42, .035, M['marmor'], sidor=48); svarv(tx, ty, z, [(0, 0), (.26, 0), (.25, .03), (.04, .08), (.03, .7), (.12, .76), (0, .76)], M['massing'], 32)
    t = z + .795; svarv(tx, ty, t, [(0, 0), (.2, 0), (.19, .04), (.12, .1), (.09, .19), (0, .19)], M['svart'], 40); cyl(tx, ty - .125, t + .065, .085, .02, M['massing'], rot=(math.radians(58), 0, 0))
    for i in range(10): a = math.radians(i * 30 + 20); cyl(tx + .058 * math.cos(a), ty - .136 + .058 * math.sin(a) * .5, t + .072 + .058 * math.sin(a) * .86, .011, .012, M['svart'], rot=(math.radians(58), 0, 0), sidor=10, fas=0)
    for s in (-1, 1): cyl(tx + s * .06, ty, t + .19, .012, .06, M['massing'], sidor=12)
    ror([(tx - .2, ty, t + .245), (tx - .11, ty, t + .3), (tx + .11, ty, t + .3), (tx + .2, ty, t + .245)], .021, M['svart'], 'd_lur')
    for s in (-1, 1): svarv(tx + s * .2, ty, t + .2, [(0, 0), (.055, 0), (.058, .025), (.03, .06), (0, .065)], M['svart'], 24, f'd_lurdel{s}')
    ark(tx + .16, ty - .28, t, .16, .22, M['papper'], .3, .004); lampa('telefonljus', tx, ty - .6, z + 2.5, 150, '#FFD9A8', .12, 56, (tx, ty, z + .9))
    for i in range(3): tavla(cx - 1.85 + i * 1.05 + (1.1 if i > 1 else 0) - (0 if i < 2 else .25), D, z + 1.42, .56, .74, M[('tavla3', 'tavla4', 'tavla2')[i]], M['massing'], .03, .035)
    for s in (-1, 1):
        lada(cx + 2.35 if s > 0 else cx - 2.35, D - .1, z + 1.7, .1, .1, .3, M['massing'], .01); klot(cx + s * 2.35, D - .2, z + 2.1, .085, M['glob']); lampa('vagg', cx + s * 2.35, D - .24, z + 2.12, 38, r=.08)

def styrelserum(M, cx, z):
    skal(M, cx, z, mat('v_styr', '#3E5EAA', .7, sorts='tapet'), mat('g_styr', '#7A4B2C', .28, sorts='fiskben'), mat('p_styr', '#2A427E', .4), 1.0)
    matta(M, cx, 2.05, z, 4.4, 2.9, mat('matta3', '#5E2430', .95), M['ockra'])
    # Bordet är ovalt
    n = 64; v = []; f = []
    def oval(a, b, h): return [(cx + a * math.copysign(abs(math.cos(t)) ** .72, math.cos(t)), 2.05 + b * math.copysign(abs(math.sin(t)) ** .72, math.sin(t)), h) for t in (2 * math.pi * i / n for i in range(n))]
    lager = [oval(1.5, .62, z + .7), oval(1.62, .7, z + .72), oval(1.65, .73, z + .75), oval(1.62, .7, z + .775)]
    for l in lager: v += l
    for k in range(3):
        for i in range(n): j = (i + 1) % n; f.append((k * n + i, k * n + j, (k + 1) * n + j, (k + 1) * n + i))
    f.append(tuple(range(3 * n, 4 * n))); f.append(tuple(reversed(range(n)))); me = bpy.data.meshes.new('bord'); me.from_pydata(v, [], f); me.update(); ob = bpy.data.objects.new('bord', me); bpy.context.scene.collection.objects.link(ob)
    from lib import _lagg; _lagg(ob, M['valnot'])
    for s in (-1, 1): svarv(cx + s * .85, 2.05, z, [(0, 0), (.36, 0), (.35, .04), (.12, .1), (.09, .16), (.13, .4), (.08, .6), (.3, .7), (0, .7)], M['valnot'], 36); ring(cx + s * .85, 2.05, z + .045, .345, .01, M['massing'])
    for x, y, a in ((-1.0, 1.0, 0), (0, .92, 0), (1.0, 1.0, 0), (-1.0, 3.1, math.pi), (0, 3.18, math.pi), (1.0, 3.1, math.pi)):
        if y < 2: continue
        stol(M, cx + x, y, z, a, M['rodsammet'], k=1.12)
    stol(M, cx - 2.12, 2.05, z, -math.pi / 2, M['rodsammet'], k=1.12); stol(M, cx + 2.12, 2.05, z, math.pi / 2, M['rodsammet'], k=1.12)
    b = z + .777
    for x, y, a in ((-1.05, 1.62, .05), (1.05, 1.62, -.06), (-1.0, 2.5, 3.1), (0, 2.56, 3.2), (1.0, 2.5, 3.18), (-1.4, 2.05, -1.5), (1.4, 2.05, 1.6)): ark(cx + x, y, b, .25, .35, M['papper'], a, .005)
    for x, y in ((-.62, 2.42), (.62, 2.42), (-.68, 1.72), (.68, 1.72)): svarv(cx + x, y, b, [(0, 0), (.032, 0), (.038, .1), (.034, .1), (.029, .008), (0, .008)], M['glasvatten'], 20)
    svarv(cx + .42, 2.2, b, [(0, 0), (.07, 0), (.085, .1), (.04, .2), (.045, .27), (.036, .27), (.03, .2), (0, .19)], M['glasvatten'], 28)
    # Inspelaren mitt på bordet, med en ring som lyser
    svarv(cx, 1.95, b, [(0, 0), (.15, 0), (.16, .02), (.15, .05), (.1, .06), (0, .06)], M['massing'], 48); ring(cx, 1.95, b + .06, .1, .012, M['rodljus'])
    # Protokollet som reser sig ur bordet
    w, h, x, y0, z0 = .62, .877, cx, 1.95, b + .32
    yta([(x - w/2, y0, z0), (x + w/2, y0, z0), (x + w/2, y0 + .1, z0 + h), (x - w/2, y0 + .1, z0 + h)], M['protokoll'], [(0, 0), (1, 0), (1, 1), (0, 1)], 'd_protokoll')
    tavla(cx, D, z + 1.32, 2.2, 1.12, M['tavla1'], M['massing'], .05, .06)
    for s in (-1, 1):
        for i in range(7): cyl(cx + s * (1.75 + i * .115), D - .13 + .03 * (i % 2), z + .03, .062, H - .3, mat('gardin', '#7C2A2E', .9, sheen=.5), sidor=14, fas=0)
        cyl(cx + s * 2.1, D - .13, z + H - .32, .02, .95, M['massing'], rot=(0, math.pi / 2, 0)) if 0 else None
    cyl(cx, 2.05, z + H - .03, .1, .03, M['massing']); lada(cx, 2.05, z + 2.42, 1.9, .03, .03, M['massing'], .008)
    for s in (-1, 1): cyl(cx + s * .5, 2.05, z + 2.44, .007, H - 2.44, M['massing'], sidor=10)
    for i in range(5): u = cx - .84 + i * .42; klot(u, 2.05, z + 2.3, .105, M['glob'], sidor=28); lampa('klotljus', u, 2.05, z + 2.3, 34, r=.1)

def arkiv(M, cx, z):
    skal(M, cx, z, mat('v_ark', '#1D4637', .7, sorts='puts', skala=.4), mat('g_ark', '#6E4527', .3, sorts='fiskben'), None, 1.0)
    f = [mat(f'parm{i}', c, .55) for i, c in enumerate(('#1E3B63', '#7E2C25', '#C08A34', '#1F5A45', '#3B2A44'))]; y = D - .2
    lada(cx, D - .02, z, B - .1, .03, H - .15, M['valnot'], 0)
    for i in range(6): lada(cx - B / 2 + .1 + i * (B - .2) / 5, y, z + .1, .055, .38, H - .3, M['valnot'], .008)
    lada(cx, y - .02, z, B - .1, .44, .12, M['valnot'], .01); lada(cx, y - .03, z + H - .24, B - .06, .48, .1, M['valnot'], .02)
    for j in range(6):
        zz = z + .12 + j * .445; lada(cx, y, zz, B - .16, .37, .035, M['valnot'], .006)
        for i in range(5):
            u = cx - B / 2 + .1 + (i + .5) * (B - .2) / 5
            if j < 1: 
                for q in (-1, 1): lada(u + q * .24, y - .19, zz + .06, .44, .03, .34, M['ek'], .01); klot(u + q * .05, y - .215, zz + .23, .017, M['massing'], sidor=10)
            elif (i + j) % 4 == 3: bocker(M, u, y, zz + .035, .92, .36, .28, [M['mork'], M['gront'], M['lader'], M['rott'], M['papper2']], i * 9 + j)
            else: bocker(M, u, y, zz + .035, .94, .37, .3, f, i * 9 + j, etikett=True, hoppa=(cx + .59 if (i == 2 and j == 3) or (i == 3 and j == 3) else None))
    cyl(cx, y - .3, z + 2.72 - (B - .3) / 2, .018, B - .3, M['massing'], rot=(0, math.pi / 2, 0))
    # Stegen
    for s in (-1, 1): ror([(cx - 1.55 + s * .24, y - .95, z), (cx - 1.55 + s * .24, y - .62, z + 1.4), (cx - 1.55 + s * .24, y - .3, z + 2.74)], .025, M['ek'])
    for i in range(8): t = (i + .7) / 8.2; cyl(cx - 1.55, y - .95 + .65 * t, z + 2.74 * t, .017, .46, M['ek'], rot=(0, math.pi / 2, 0), sidor=12)
    # Pärmen som dras ut
    p = 'd_parm'; u, zz = cx + .59, z + .12 + 3 * .445 + .035; lada(u, y - .42, zz, .1, .32, .36, f[2], .008, namn=p); lada(u, y - .585, zz + .19, .066, .008, .1, M['papper'], .002, namn=p + '1'); ring(u, y - .585, zz + .075, .02, .006, M['massing'], rot=(math.pi / 2, 0, 0), sidor=20, namn=p + '2')
    # Kartskåpet med avtalet
    matta(M, cx + .5, 1.7, z, 2.9, 1.9, mat('matta4', '#7A4A24', .95), M['gront']); lada(cx + .5, 1.75, z + .08, 1.7, .95, .74, M['valnot'], .015); lada(cx + .5, 1.75, z + .82, 1.8, 1.05, .05, M['marmor'], .012); lada(cx + .5, 1.75, z, 1.6, .85, .08, M['svart'], .01)
    for j in range(4): lada(cx + .5, 1.26, z + .13 + j * .17, 1.6, .03, .15, M['ek'], .008); [lada(cx + .5 + s * .45, 1.235, z + .19 + j * .17, .16, .015, .02, M['massing'], .004) for s in (-1, 1)]
    b = z + .87; ark(cx + .3, 1.68, b, .42, .59, M['protokoll'], .12, .006); ark(cx + .85, 1.8, b, .42, .59, M['papper'], -.2, .006); bankirlampa(M, cx + .5, 2.12, b, 1.0, watt=14)
    for i in range(3): lada(cx + 1.15, 1.62, b + i * .055, .34, .26, .05, (M['lader'], M['gront'], M['rott'])[i], .01, rot=(0, 0, .2 - i * .16))
    vaxt(M, cx - 2.2, 1.35, z, 1.2, 21, 'massingmatt'); pendel(M, cx - .9, 1.9, z + H, .45, .17, 80); pendel(M, cx + 1.6, 2.2, z + H, .45, .17, 60)

def revisor(M, cx, z):
    skal(M, cx, z, mat('v_rev', '#7A4262', .75, sorts='tapet'), mat('g_rev', '#70452A', .28, sorts='fiskben'), mat('p_rev', '#59304E', .4), 1.0)
    # Öppna spisen
    x = cx + 1.45; my = M['marmor']
    for s in (-1, 1): lada(x + s * .72, D - .22, z, .26, .44, 1.12, my, .02)
    lada(x, D - .22, z + .98, 1.7, .44, .2, my, .02); lada(x, D - .26, z + 1.18, 1.95, .56, .07, my, .02); lada(x, D - .04, z, 1.2, .05, 1.0, M['svartmatt'], 0); lada(x, D - .3, z, 1.9, .7, .04, M['svart'], .01)
    for i in range(3): cyl(x + (i - 1) * .14, D - .24, z + .1 + .05 * (i % 2), .05, .62, M['mork'], rot=(0, math.pi / 2, .2 * (i - 1)), sidor=14)
    glod = mat('glod', '#FF8A3C', .6, ljus=11)
    for i in range(5): svarv(x + (i - 2) * .12, D - .22, z + .14, [(0, 0), (.05, .04), (.045, .12), (.015, .24 + .07 * (i % 2)), (0, .3 + .09 * (i % 2))], glod, 12, 'd_eld%d' % i)
    lampa('eld', x, D - .5, z + .3, 38, '#FF8A3C', .14); tavla(x, D, z + 1.45, .86, 1.1, M['tavla3'], M['massing'], .04, .05)
    for s in (-1, 1): svarv(x + s * .75, D - .28, z + 1.25, [(0, 0), (.06, 0), (.05, .02), (.012, .04), (.012, .22), (.03, .24), (0, .25)], M['massing'], 20); cyl(x + s * .75, D - .28, z + 1.5, .016, .2, M['papper'], sidor=12)
    # Bordet med rapporten på ett ställ
    dx = cx - .75; matta(M, cx - .5, 1.8, z, 3.5, 2.3, mat('matta5', '#1F3F48', .95), M['ockra']); skrivbord(M, dx, 1.85, z, 2.5, 1.15, .84, 'mork', M['lader']); b = z + .85
    lada(dx - .05, 1.9, b, .62, .24, .03, M['massing'], .008); lada(dx - .05, 1.79, b + .03, .62, .02, .04, M['massing'], .006); h = .92; w = h * .707; x0 = dx - .05; r = math.radians(14)
    yta([(x0 - w/2, 1.81, b + .04), (x0 + w/2, 1.81, b + .04), (x0 + w/2, 1.81 + h * math.sin(r), b + .04 + h * math.cos(r)), (x0 - w/2, 1.81 + h * math.sin(r), b + .04 + h * math.cos(r))], M['rapport'], [(0, 0), (1, 0), (1, 1), (0, 1)], 'rapporten')
    lada(x0, 1.93 + .1, b + .02, .5, .02, .8, M['massing'], .006, rot=(math.radians(-14), 0, 0)); bankirlampa(M, dx + .82, 2.05, b, 1.1, watt=15)
    for i in range(3): lada(dx - .85, 1.95, b + i * .07, .42, .32, .065, (M['gront'], M['lader'], f'')[i] or M['ockra'], .012, rot=(0, 0, .1 + i * .1))
    svarv(dx + .55, 1.55, b, [(0, 0), (.06, 0), (.06, .02), (.03, .03), (0, .03)], M['rott'], 24)
    # Förstoringsglaset svävar framför rapporten
    gx, gy, gz = dx + .22, 1.45, b + .52; ring(gx, gy, gz, .17, .016, M['massing'], rot=(math.radians(90), 0, 0), namn='d_glas'); cyl(gx + .2, gy, gz - .36, .02, .3, M['valnot'], rot=(0, math.radians(-42), 0), namn='d_glasskaft', sidor=16)
    stol(M, dx, 2.95, z, math.pi, M['ockra'], k=1.18)
    # Fåtöljen vid elden
    fore = set(GRUPP[0].objects); tyg = M['gronsammet']; lada(0, 0, .16, .82, .78, .24, tyg, .06, seg=4); lada(0, .02, .38, .6, .62, .14, tyg, .06, seg=4); lada(0, -.34, .3, .8, .18, .78, tyg, .08, rot=(math.radians(8), 0, 0), seg=4)
    for s in (-1, 1): lada(s * .37, .02, .3, .16, .74, .36, tyg, .07, seg=4); [cyl(s * .32, v, 0, .02, .17, M['massing'], sidor=12) for v in (-.3, .3)]
    _flytta(fore, cx + 1.55, 1.75, z, math.radians(28), 1.05)
    vaxt(M, cx - 2.3, D - .5, z, 1.4, 31, 'massingmatt'); pendel(M, cx - .3, 1.9, z + H, .5, .16, 62)
    lada(cx - 1.0, D - .17, z + 1.35, 1.7, .3, .04, M['valnot'], .008); bocker(M, cx - 1.0, D - .16, z + 1.39, 1.55, .34, .22, [M['gront'], M['lader'], M['ockra'], M['papper2'], M['blasammet']], 3); lada(cx - 1.0, D - .17, z + 1.85, 1.7, .3, .04, M['valnot'], .008); bocker(M, cx - .85, D - .16, z + 1.89, 1.2, .32, .22, [M['rott'], M['lader'], M['papper2'], M['gront']], 8)

VB, VH = 5.8, 3.3
def vind(M, cx, z):
    """Vinden under taket: året som ett ur, och nyckeln som lämnas över."""
    tra = mat('v_vind', '#C9A06A', .6, sorts='tra', skala=.7); x0, x1 = cx - VB / 2, cx + VB / 2; k = 1.35
    yta([(x0, 0, z), (x1, 0, z), (x1, D, z), (x0, D, z)], mat('g_vind', '#9A6B40', .35, sorts='parkett'), namn='golv')
    kon = [(x0, z), (x1, z), (x1, z + k), (cx, z + VH), (x0, z + k)]; yta([(a, D, c) for a, c in kon], tra, namn='bakvagg')
    for (a, c), (e, f) in (((x0, z), (x0, z + k)), ((x0, z + k), (cx, z + VH)), ((cx, z + VH), (x1, z + k)), ((x1, z + k), (x1, z))): yta([(a, 0, c), (a, D, c), (e, D, f), (e, 0, f)], tra, namn='sida')
    for i in range(12): lada(x0 + VB / 12 * (i + .5), D - .01, z, .012, .02, VH if 4 < i < 7 else k + min(i, 11 - i) * .36, M['mork'], 0)
    for y in (.25, 1.5, 2.75, 4.0):
        for s in (-1, 1):
            L = math.hypot(VB / 2, VH - k); a = math.atan2(VH - k, VB / 2); lada(cx + s * VB / 4, y, z + (k + VH) / 2 - .16, L, .13, .15, M['mork'], .012, rot=(0, s * a, 0)); lada(cx + s * (VB / 2 - .07), y, z, .13, .13, k, M['mork'], .012)
        lada(cx, y, z + 2.52, 2.0, .12, .13, M['mork'], .012)
    # Uret: tolv månader
    ux, uy, uz, R = cx - .15, 2.35, z + 1.52, .98
    cyl(ux, uy + .02, uz - .06, R + .07, .12, M['massing'], rot=(math.pi / 2, 0, 0), sidor=96, fas=.02); va = [2 * math.pi * i / 72 for i in range(72)]; yta([(ux + R * math.cos(a), uy - .045, uz + R * math.sin(a)) for a in va], M['urtavla'], [(.5 + .5 * math.cos(a), .5 + .5 * math.sin(a)) for a in va], 'urtavlan')
    ring(ux, uy - .06, uz, R + .02, .05, M['massing'], rot=(math.pi / 2, 0, 0), sidor=96)
    lada(ux, uy - .09, uz - .1, .05, .02, .78, M['svart'], .008, namn='d_visare'); klot(ux, uy - .1, uz, .06, M['massing'])
    lada(ux, uy + .1, z, 1.1, .5, .42, M['valnot'], .03); lada(ux, uy + .1, z + .42, .8, .36, .1, M['valnot'], .02)
    # Kistan, lådorna och nyckeln
    lada(cx + 1.75, 2.5, z, 1.05, .62, .48, M['lader'], .03); cyl(cx + 1.75, 2.5, z + .48 - .535, .31, 1.07, M['lader'], rot=(0, math.pi / 2, 0), sidor=40)
    for s in (-1, 0, 1): lada(cx + 1.75 + s * .4, 2.5, z, .06, .65, .5, M['massing'], .01); ring(cx + 1.75 + s * .4, 2.5, z + .48, .315, .012, M['massing'], rot=(0, math.pi / 2, 0))
    for i in range(3): lada(cx - 2.05 + .05 * i, 2.8 - .1 * i, z + i * .3, .7 - .1 * i, .5, .29, M['papper2'], .01, rot=(0, 0, .1 * i - .1)); lada(cx - 2.05 + .05 * i, 2.54 - .1 * i, z + .1 + i * .3, .2, .012, .1, M['papper'], .002, rot=(0, 0, .1 * i - .1))
    kx, ky, kz = cx + 1.55, 1.35, z + 1.35; ring(kx, ky, kz + .3, .13, .03, M['massing'], rot=(math.pi / 2, 0, 0), namn='d_nyckel'); cyl(kx, ky, kz - .32, .025, .5, M['massing'], sidor=20, namn='d_nyckel1'); ring(kx, ky, kz + .15, .035, .014, M['massing'], namn='d_nyckel4', sidor=24)
    for i in range(2): lada(kx + .075, ky, kz - .3 + i * .1, .14, .035, .055, M['massing'], .008, namn=f'd_nyckel{i + 2}')
    lampa('nyckelljus', kx - .4, ky - 1, z + 2.6, 26, '#FFE1B0', .1, 40, (kx, ky, kz)); klot(cx - 1.75, 1.3, z + 1.95, .12, M['glob']); cyl(cx - 1.75, 1.3, z + 2.05, .006, .6, M['massing'], sidor=8); lampa('klot', cx - 1.75, 1.3, z + 1.95, 42, r=.12); klot(cx + 1.0, 3.3, z + 2.1, .1, M['glob']); lampa('klot2', cx + 1.0, 3.2, z + 2.1, 40, r=.1); cyl(cx + 1.0, 3.3, z + 2.2, .006, .5, M['massing'], sidor=8)
    lampa('fram', cx - .4, -1.2, z + 2.0, 60, '#FFE4C2', .5, 70, (ux, uy, uz)); vaxt(M, cx - 2.35, 1.0, z, .9, 41)

RUM = ('trapphus', 'kassor', 'sparren', 'styrelserum', 'arkiv', 'revisor', 'vind')
FYLL = {'trapphus': 48, 'kassor': 95, 'sparren': 120, 'styrelserum': 130, 'arkiv': 80, 'revisor': 110, 'vind': 150}

def bygg(namn, cx=0, z=0):
    """Bygger ett rum och lägger till ett mjukt ljus från den öppna sidan. Lampornas glober kastar ingen skugga."""
    M = material(); grupp(namn); globals()[namn](M, cx, z)
    lampa('fyllnad', cx, -1.4, z + 2.1, FYLL[namn], '#FFE3C2', area=(4.6, 2.2), mot=(cx, 2.4, z + 1.1))
    for o in GRUPP[0].objects:
        if o.type == 'MESH' and o.data.materials and o.data.materials[0].name == 'glob': o.visible_shadow = False
    return GRUPP[0]
