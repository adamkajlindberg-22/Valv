# De sju rummen. Varje rum byggs kring mitten cx med golvet på z, öppet framåt (y = 0) och med bakväggen på y = D.
# Namn som börjar på d_ är det som rör sig på hemsidan. De bakas för sig.
import math, random
from lib import *
from mathutils import Matrix
from bib import foto, modell, uvalla

B, D, H = 5.4, 4.3, 3.1      # rummets bredd, djup och höjd
BILD = {}

def _marmor(namn, ljus='#E6E2D8', ader='#8E8A84', skala=1., grov=.16, rutor=None, mork='#23262B', ader2='#7C7F86'):
    """Marmor med ådror. Med rutor blir det ett golv av ljusa och mörka plattor med tunna fogar, lagt på diagonalen."""
    if namn in MAT: return MAT[namn]
    m = bpy.data.materials.new(namn); m.use_nodes = True; MAT[namn] = m; N = m.node_tree.nodes; L = m.node_tree.links; b = N['Principled BSDF']
    def nod(sort, op=None, **k):
        n = N.new('ShaderNode' + sort)
        if op: n.operation = op
        for i, v in k.items(): n.inputs[int(i[1:])].default_value = v
        return n
    def r(op, a, c=None, **k):
        q = nod('Math', op, **k); L.new(a, q.inputs[0])
        if c is not None: L.new(c, q.inputs[1])
        return q.outputs[0]
    geo = nod('NewGeometry'); pos = geo.outputs['Position']
    if rutor:
        mp = nod('Mapping'); mp.inputs['Rotation'].default_value = (0, 0, math.radians(45)); mp.inputs['Scale'].default_value = (rutor,) * 3; L.new(pos, mp.inputs[0]); sx = nod('SeparateXYZ'); L.new(mp.outputs[0], sx.inputs[0]); fx, fy = r('FLOOR', sx.outputs[0]), r('FLOOR', sx.outputs[1])
        vil = r('FLOORED_MODULO', r('ADD', fx, fy), _1=2.); nr = nod('CombineXYZ'); L.new(fx, nr.inputs[0]); L.new(fy, nr.inputs[1]); wn = nod('TexWhiteNoise'); L.new(nr.outputs[0], wn.inputs[0])
        sk = nod('VectorMath', 'SCALE'); L.new(wn.outputs['Color'], sk.inputs[0]); sk.inputs['Scale'].default_value = 40; ad = nod('VectorMath', 'ADD'); L.new(pos, ad.inputs[0]); L.new(sk.outputs[0], ad.inputs[1]); pos2 = ad.outputs[0]   # varje platta är sågad ur sin egen bit
        gx, gy = r('ABSOLUTE', r('SUBTRACT', r('FRACT', sx.outputs[0]), _1=.5)), r('ABSOLUTE', r('SUBTRACT', r('FRACT', sx.outputs[1]), _1=.5)); fog = r('GREATER_THAN', r('MAXIMUM', gx, gy), _1=.5 - .0022 * rutor)
    else: pos2 = pos
    def adror(sk, dist, bredd):
        t = nod('TexNoise'); t.inputs['Scale'].default_value = sk; t.inputs['Detail'].default_value = 9; t.inputs['Roughness'].default_value = .62; t.inputs['Distortion'].default_value = dist; L.new(pos2, t.inputs['Vector']); mr = nod('MapRange'); mr.inputs[1].default_value = 0; mr.inputs[2].default_value = bredd; mr.inputs[3].default_value = 1; mr.inputs[4].default_value = 0; L.new(r('ABSOLUTE', r('SUBTRACT', t.outputs['Fac'], _1=.5)), mr.inputs[0]); return r('POWER', mr.outputs[0], _1=2.2)
    v = r('MAXIMUM', adror(1.6 * skala, 1.3, .05), r('MULTIPLY', adror(4.6 * skala, .7, .03), _1=.42)); moln = nod('TexNoise'); moln.inputs['Scale'].default_value = 1.2 * skala; moln.inputs['Detail'].default_value = 6; L.new(pos2, moln.inputs['Vector'])
    def blanda(f, a, c):
        q = nod('Mix'); q.data_type = 'RGBA'; L.new(f, q.inputs[0])
        for i, w in ((6, a), (7, c)):
            if isinstance(w, str): q.inputs[i].default_value = rgb(w)
            else: L.new(w, q.inputs[i])
        return q.outputs[2]
    c = blanda(r('MULTIPLY', v, _1=.62), ljus, ader); grund = blanda(r('MULTIPLY', moln.outputs['Fac'], _1=.35), c, ader)
    if rutor:
        d = blanda(r('MULTIPLY', v, _1=.45), mork, ader2); c = blanda(vil, grund, d); ton = nod('MapRange'); ton.inputs[3].default_value = .84; ton.inputs[4].default_value = 1.08; L.new(wn.outputs['Value'], ton.inputs[0]); sc = nod('VectorMath', 'SCALE'); L.new(c, sc.inputs[0]); L.new(ton.outputs[0], sc.inputs['Scale']); c = blanda(fog, sc.outputs[0], '#4a463f')
    else: c = grund
    L.new(c, b.inputs['Base Color']); sl = nod('TexNoise'); sl.inputs['Scale'].default_value = 5; sl.inputs['Detail'].default_value = 6; L.new(pos, sl.inputs['Vector']); g = nod('MapRange'); g.inputs[1].default_value = .3; g.inputs[2].default_value = .7; g.inputs[3].default_value = grov * .75; g.inputs[4].default_value = grov * 1.6; L.new(sl.outputs['Fac'], g.inputs[0]); L.new(g.outputs[0], b.inputs['Roughness'])
    return m

def tapet(namn, ton, tex='floral_jacquard', stor=1.0, kontrast=1.35): return foto(namn, tex, stor, ton, grov=1.25, relief=.6, kontrast=kontrast, flack=.08, glans=.35)
def malat(namn, ton, grov=1.): return foto(namn, 'american_walnut_veneer', .9, ton, grov=grov, relief=.9, kontrast=.35, flack=.05)
def golvtra(namn, ton='#6E5138'): return foto(namn, 'herringbone_parquet', 2.3, ton, grov=.75, relief=.8, flack=.12)

def material():
    MAPP[0] = BILD['mapp']; sammet = lambda n, f: foto(n, 'velour_velvet', .5, f, relief=.5, sheen=.8, flack=.10, kontrast=1.6, glans=.2)
    M = {
        'massing': mat('massing', '#B98A40', .26, 1), 'massingmatt': mat('massingmatt', '#9A7636', .42, 1),
        'valnot': foto('valnot', 'black_walnut_veneer_02', .95, '#60402A', grov=.62, kontrast=1.25), 'mork': foto('mork', 'wood_table_001', .9, '#38211A', grov=.8, kontrast=1.1),
        'ek': foto('ek', 'oak_veneer_01', .9, '#9A7145', grov=.85), 'svart': mat('svart', '#0C0D11', .2), 'svartmatt': foto('svartmatt', 'painted_concrete_02', .6, '#17181C', grov=.9),
        'marmor': _marmor('marmor'), 'gront': foto('gront', 'brown_leather', .55, '#17382D', grov=.8, kontrast=.8), 'gronglas': mat('gronglas', '#0E4A35', .06),
        'papper': mat('papper', '#EDE8DA', .85, sorts='papper', skala=2), 'papper2': foto('papper2', 'plastered_wall', .8, '#D8C9A8', grov=1.2, relief=.15),
        'glob': mat('glob', '#FFDCA6', .4, ljus=7), 'skarm': mat('skarm', '#FFD59A', .7, ljus=3.2), 'rott': mat('rott', '#7E2318', .32), 'rodljus': mat('rodljus', '#FF5A3C', .4, ljus=7),
        'blasammet': sammet('blasammet', '#22365F'), 'gronsammet': sammet('gronsammet', '#1C4A3A'), 'rodsammet': sammet('rodsammet', '#702320'), 'ockra': foto('ockra', 'rough_linen', .4, '#A87B34', grov=1.1, kontrast=2),
        'glasvatten': mat('glasvatten', '#AEBCBE', .05), 'lader': foto('lader', 'brown_leather', .6, '#5E3520', grov=.85), 'vit': foto('vit', 'white_stucco', 1.6, '#E4DFD2', grov=1.05, relief=.35, flack=.05),
        'krukvaxt': mat('krukvaxt', '#2F5B3C', .5), 'krukvaxt2': mat('krukvaxt2', '#46784B', .5),
    }
    for k in ('faktura', 'bluff', 'protokoll', 'rapport', 'anslag', 'tavla1', 'tavla2', 'tavla3', 'tavla4', 'tavla5', 'tavla6', 'urtavla'): M[k] = bildmat(k, f"{BILD['mapp']}/{k}.png")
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
    so = ob.modifiers.new('t', 'SOLIDIFY'); so.thickness = .012 * k; from lib import _lagg; _lagg(ob, M['gronglas' if m == 'gront' else m])
    for s in (-1, 1): ring(x + s * .24 * k, y, z + .36 * k, .1 * k, .007 * k, M['massing'], rot=(0, math.pi / 2, 0), sidor=32)
    cyl(x, y, z + .33 * k, .035 * k, .02 * k, M['glob'], sidor=16); lampa('lampa', x, y - .02, z + .33 * k, watt, r=.05)

def taklampa(gor):
    """Märker allt som hör till en taklampa, så att en beskuren bild kan ta bort lampan men behålla ljuset (UTAN_TAKLAMPA i stillbilder.py)."""
    def ny(*a, **k):
        fore = set(bpy.data.objects); svar = gor(*a, **k)
        for o in set(bpy.data.objects) - fore: o['taklampa'] = 1
        return svar
    return ny

@taklampa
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
        w = r.uniform(.026, .062) if not etikett else .098; hh = h * (r.uniform(.74, 1) if not etikett else r.uniform(.95, .965)); dj = r.uniform(-.018, .012); m = farger[r.randrange(len(farger))] if not etikett else farger[int((u - x + bredd / 2) / .3) % len(farger)]
        if hoppa and abs(u + w / 2 - hoppa) < .052: u += w + .004; continue
        lada(u + w / 2, y + dj, z, w, d, hh, m, .006, namn='bok', seg=1, rot=(0, r.uniform(-.012, .012), 0)); y0, y = y, y + dj
        if etikett:
            lada(u + w / 2, y - d / 2 - .002, z + hh * .52, w * .66, .006, hh * .27, M['papper'], 0); cyl(u + w / 2, y - d / 2 - .002, z + hh * .2 - .003, .018, .006, M['massing'], rot=(math.pi / 2, 0, 0), sidor=10, fas=0)
        elif rygg:
            for q in (.2, .78): lada(u + w / 2, y - d / 2 - .001, z + hh * q, w * .9, .004, .012, M['massing'], 0)
        y = y0; u += w + r.uniform(.001, .005)

def matta(M, x, y, z, b, d, m='rod', kant=None):
    """En knuten matta med mönster, lugg och fransar."""
    namn = 'mattbild_' + m
    if namn not in MAT:
        q = bildmat(namn, f"{BILD['mapp']}/matta_{m}.png", .95); n = q.node_tree.nodes; l = q.node_tree.links; p = n['Principled BSDF']; t = n.new('ShaderNodeTexNoise'); t.inputs['Scale'].default_value = 170; t.inputs['Detail'].default_value = 3; g = n.new('ShaderNodeNewGeometry'); l.new(g.outputs['Position'], t.inputs['Vector']); u = n.new('ShaderNodeBump'); u.inputs['Strength'].default_value = .5; u.inputs['Distance'].default_value = .006; l.new(t.outputs['Fac'], u.inputs['Height']); l.new(u.outputs[0], p.inputs['Normal']); p.inputs['Sheen Weight'].default_value = .4; p.inputs['Specular IOR Level'].default_value = .1
    lada(x, y, z, b, d, .012, M['papper2'], .004, namn='mattkant'); yta([(x - b / 2, y - d / 2, z + .0135), (x + b / 2, y - d / 2, z + .0135), (x + b / 2, y + d / 2, z + .0135), (x - b / 2, y + d / 2, z + .0135)], MAT[namn], [(0, 0), (1, 0), (1, 1), (0, 1)], 'matta')
    r = random.Random(4)
    for s in (-1, 1):
        for i in range(int(d / .035)): v = y - d / 2 + .02 + i * .035; lada(x + s * (b / 2 + .025), v, z + .001, .055, .012, .004, M['papper2'], 0, rot=(0, 0, r.uniform(-.35, .35)), namn='frans', seg=1)

LADOR = [{}, {}]          # utdragna lådor i arkivskåpet: {del: meter framåt}

def malning(x, zc, b, nr, bild=None):
    """En oljemålning i sin ram, mitten på höjden zc."""
    if nr == 2: h = b * 1.166; yta([(x - b * .40, D - .03, zc - h * .42), (x + b * .40, D - .03, zc - h * .42), (x + b * .40, D - .03, zc + h * .42), (x - b * .40, D - .03, zc + h * .42)], MAT[bild or 'tavla5'], [(0, 0), (1, 0), (1, 1), (0, 1)], 'malning')
    modell(f'fancy_picture_frame_0{nr}', x, D - .035, zc - (b * .76 if nr == 1 else b * 1.166) / 2, 0, k=b / (.6 if nr == 1 else .66), tri=900 if nr == 1 else 3800)

def kruka(M, x, y, z, r, h): svarv(x, y, z, [(0, 0), (r * .72, 0), (r * .76, .02), (r * .98, h * .86), (r * 1.06, h * .87), (r * 1.06, h), (r * .95, h), (r * .92, h * .9)], M['marmor'], 40, 'kruka'); cyl(x, y, z + h * .86, r * .93, .012, foto('jord', 'rough_wood', .3, '#1C130D', relief=1.5), sidor=32, fas=0)

def bok(M, x, y, z, b, d, h, m, vrid):
    """En liggande bok: pärmar runt ett block av sidor."""
    c, s = math.cos(vrid), math.sin(vrid); lada(x, y, z, b, d, .006, m, .002, rot=(0, 0, vrid)); lada(x, y, z + h - .006, b, d, .006, m, .002, rot=(0, 0, vrid)); lada(x + .008 * s, y - .008 * c + .014 * c, z + .005, b - .02, d - .02, h - .01, M['papper'], .001, rot=(0, 0, vrid)); lada(x - (d / 2 - .008) * -s * -1, y - (d / 2 - .008) * c, z, b, .016, h, m, .007, rot=(0, 0, vrid))

def gardin(M, x, y, z, b, h, seed=1, m=None):
    """En sammetsgardin som faller i ojämna veck."""
    r = random.Random(seed); fas = [r.uniform(0, 6.28) for _ in range(6)]; nx, nz = 72, 16; v = []; f = []
    for j in range(nz + 1):
        t = j / nz; samlad = 1 - .10 * math.sin(math.pi * min(1, (1 - t) * 1.2))
        for i in range(nx + 1):
            u = i / nx; q = u * 2 * math.pi; veck = .045 * math.sin(q * 6.5 + fas[0] + .5 * math.sin(q + fas[1])) + .018 * math.sin(q * 11 + fas[2] + t * 1.6) * (1 - .6 * t); v.append((x + (u - .5) * b * samlad + .006 * math.sin(q * 5 + t * 4), y + veck * (.75 + .35 * (1 - t)), z + t * h))
    for j in range(nz):
        for i in range(nx): k = j * (nx + 1) + i; f.append((k, k + 1, k + nx + 2, k + nx + 1))
    me = bpy.data.meshes.new('gardin'); me.from_pydata(v, [], f); me.update(); ob = bpy.data.objects.new('gardin', me); GRUPP[0].objects.link(ob); me.materials.append(m or M['rodsammet']); mjuk(ob); return ob

def linne():
    """Linnetyg som släpper igenom ljuset inifrån, till gardinerna mot gatan."""
    lin = foto('lin', 'rough_linen', .5, '#D8CDB8', grov=1.1, kontrast=1.5, relief=1.); n = lin.node_tree.nodes; l = lin.node_tree.links
    if 'genom' in lin: return lin
    lin['genom'] = 1; b = n['Principled BSDF']; t = n.new('ShaderNodeBsdfTranslucent'); t.inputs[0].default_value = (.80, .66, .48, 1); x = n.new('ShaderNodeMixShader'); x.inputs[0].default_value = .62; l.new(b.outputs[0], x.inputs[1]); l.new(t.outputs[0], x.inputs[2]); l.new(x.outputs[0], n['Material Output'].inputs[0]); return lin

def fonstergardin(M, k, x=0., y=0., z=0., h=1.89):
    """Gardinerna i ett fönster mot gatan. k = 0: långa som samlas åt sidorna, 1: kort kappa och tunnare sidor."""
    lin = linne(); H_ = 1.92
    for sg in (-1, 1):
        g = gardin(M, 0, 0, 0, .46 if k == 0 else .34, H_, seed=7 + sg + k * 4, m=lin)
        for v in g.data.vertices: u = v.co.z / H_; smal = 1 - .52 * math.sin(min(1, (1 - u) * 1.45) * math.pi / 2) if k == 0 else 1 - .15 * (1 - u); v.co.x = sg * (.63 - ((.23 if k == 0 else .17) - v.co.x) * smal)
        g.matrix_basis = Matrix.Translation((x, y, z)) @ Matrix.Diagonal((1, 1, h / 1.89, 1))
    g = gardin(M, 0, -.03, 1.60 if k == 0 else 1.48, 1.3, .32 if k == 0 else .44, seed=20 + k, m=lin); g.matrix_basis = Matrix.Translation((x, y, z)) @ Matrix.Diagonal((1, 1, h / 1.89, 1))

@taklampa
def kronan(M, x, y, topp, s=.6):
    """Takkronan över bordet. Tygskärmarna lyser av sig själva: det är det enda ljusa i modellens bild."""
    h = .8155 * s * 1.75; o = modell('Chandelier_01', x, y, topp - h, 0, hojd=h, tri=9000, bort=('lamps',))
    for m in o.data.materials:
        n = m.node_tree.nodes; l = m.node_tree.links; p = next((q for q in n if q.type == 'BSDF_PRINCIPLED'), None)
        if not p or not p.inputs['Base Color'].is_linked: continue
        f = p.inputs['Base Color'].links[0].from_socket; c = n.new('ShaderNodeSeparateColor'); g = n.new('ShaderNodeMapRange'); g.inputs[1].default_value = .30; g.inputs[2].default_value = .55; g.inputs[4].default_value = 2.6
        l.new(f, c.inputs[0]); l.new(c.outputs[2], g.inputs[0]); p.inputs['Emission Color'].default_value = rgb('#FFD39A'); l.new(g.outputs[0], p.inputs['Emission Strength'])
    for i in range(6): a = i * math.pi / 3; lampa('krona', x + math.cos(a) * h * .42, y + math.sin(a) * h * .42, topp - h * .46, 15, '#FFD2A0', .06)
    lampa('krona', x, y, topp - h - .06, 46, '#FFD2A0', .22); return h

# ---------------------------------------------------------------- rummen
def trapphus(M, cx, z):
    skal(M, cx, z, foto('v_trapp', 'painted_plaster_wall', 2.6, '#CDBF9F', relief=.8, kontrast=1.1), _marmor('g_trapp', '#D9D2C2', '#9A948A', rutor=2.6, grov=.2), malat('p_trapp', '#1D3532'), 1.15)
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
    modell('antique_ceramic_vase_01', cx - 2.42, D - .5, z, 0, hojd=.52, tri=1600); modell('ornate_mirror_01', cx - 2.66, 2.35, z + 1.32, math.pi / 2, hojd=1.05, tri=2200)
    for i, m in enumerate(('rott', 'svart', 'gront')): cyl(cx - 2.42 + (i - 1) * .04, D - .5, z + .16, .016, .72, M[m], r2=.034, rot=(math.radians(4 - i * 4), math.radians(i * 5 - 5), 0), sidor=12)
    modell('potted_plant_02', cx - 2.12, 1.25, z, .6, hojd=.98, tri=9000, utom=('low.008',)); pendel(M, cx - .6, 2.0, z + H, .62, .19, 105)
    matta(M, cx - .7, 1.5, z, 2.1, 1.35, 'rod')
    # Breven på väg till styrelsen
    for i, (u, v, w) in enumerate(((-1.75, 2.3, 1.75), (-1.05, 1.9, 2.05), (-.45, 2.5, 1.55), (-1.4, 1.5, 1.45))):
        lada(cx + u, v, z + w, .36, .012, .24, M['papper'], .004, rot=(math.radians(-14 + i * 6), math.radians(-12 + i * 9), math.radians(i * 11 - 16)), namn=f'd_brev{i}')

def kassor(M, cx, z):
    skal(M, cx, z, tapet('v_kass', '#86734F'), golvtra('g_kass'), M['mork'], 1.0)
    matta(M, cx, 1.9, z, 3.7, 2.45, 'bla'); skrivbord(M, cx, 1.95, z, 2.7, 1.25, .84, 'valnot')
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
    modell('GreenChair_01', cx + .15, 3.0, z, 0, k=1.12, tri=3600); modell('stationery_supplies', cx + .72, 2.36, b, .4, k=1.25, tri=1400, bara=('stationery_supplies_pencilcup',)); modell('round_spectacles', cx - .22, 1.5, b + .008, 2.6, k=1.2, tri=1400, bort=('glass',))
    # Skåpet med fack och pendylen
    x = cx + 1.95; k = .7
    for j in range(2): modell('vintage_wooden_drawer_01', x, D - .3, z + j * 1.09 * k, 0, k=k, tri=2600, drag=LADOR[j])
    modell('mantel_clock_01', x - .12, D - .33, z + 1.527, 0, k=1.25, tri=2600, bort=('glass',)); modell('brass_vase_03', x + .38, D - .3, z + 1.527, 0, k=1.4, tri=900, sort='metall')
    malning(cx - 1.2, z + 1.98, 1.5, 1); malning(cx + .2, z + 1.98, .92, 2)
    modell('pachira_aquatica_01', cx - 2.2, D - .62, z + .36, .4, k=.98, tri=7000, bara=('Cylinder.027', 'mesh.001')); kruka(M, cx - 2.2, D - .62, z, .2, .38); pendel(M, cx - .3, 1.9, z + H, .5, .16, 85)

def sparren(M, cx, z):
    skal(M, cx, z, foto('v_sparr', 'plastered_wall_04', 2.2, '#34456F', relief=.8), _marmor('g_sparr', '#6C7488', '#A9AFBC', rutor=2.2, mork='#15181F', ader2='#5A606C', grov=.15), malat('p_sparr', '#22305A', .9), 1.0, tak=foto('t_sparr', 'white_stucco', 1.6, '#55628A', relief=.3))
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
    t = z + .795; svarv(tx, ty, t, [(0, 0), (.205, 0), (.205, .018), (.19, .04), (.165, .075), (.13, .135), (.105, .185), (.095, .2), (0, .2)], M['svart'], 48)
    # Fingerskivan sitter på en krage utanpå höljet, lutad 60 grader. d är avståndet ut från höljet.
    al = math.radians(60); sp, cp = math.sin(al), math.cos(al)
    def pa_skivan(u, v, d, r, h, m, sidor=32, fas=.002): cyl(tx + u, ty - .137 + v * cp - (d + h / 2) * sp, t + .112 + v * sp + (d + h / 2) * cp - h / 2, r, h, m, rot=(al, 0, 0), sidor=sidor, fas=fas)
    pa_skivan(0, 0, -.05, .084, .066, M['svart'], 40, .004); pa_skivan(0, 0, .012, .074, .012, M['massing'], 40); pa_skivan(0, 0, .02, .027, .01, M['papper'], 28)
    for i in range(10): a = math.radians(i * 30 + 20); pa_skivan(.051 * math.cos(a), .051 * math.sin(a), .0165, .0105, .009, M['svart'], 14, 0)
    for s in (-1, 1): cyl(tx + s * .06, ty, t + .19, .012, .06, M['massing'], sidor=12)
    ror([(tx - .2, ty, t + .245), (tx - .11, ty, t + .3), (tx + .11, ty, t + .3), (tx + .2, ty, t + .245)], .021, M['svart'], 'd_lur')
    for s in (-1, 1): svarv(tx + s * .2, ty, t + .2, [(0, 0), (.055, 0), (.058, .025), (.03, .06), (0, .065)], M['svart'], 24, f'd_lurdel{s}')
    ark(tx + .16, ty - .28, t, .16, .22, M['papper'], .3, .004); lampa('telefonljus', tx, ty - .6, z + 2.5, 150, '#FFD9A8', .12, 56, (tx, ty, z + .9))
    malning(cx - 1.42, z + 1.95, 1.2, 1); malning(cx + 1.62, z + 1.98, .86, 2, 'tavla6')
    modell('lion_head', cx + 2.2, D - .75, z + .985, -.35, k=1.0, tri=3500); lada(cx + 2.2, D - .75, z, .42, .42, .06, M['marmor'], .01); lada(cx + 2.2, D - .75, z + .06, .34, .34, .86, M['marmor'], .008); lada(cx + 2.2, D - .75, z + .92, .44, .44, .065, M['marmor'], .012)
    for s in (-1, 1):
        lada(cx + 2.35 if s > 0 else cx - 2.35, D - .1, z + 1.7, .1, .1, .3, M['massing'], .01); klot(cx + s * 2.35, D - .2, z + 2.1, .085, M['glob']); lampa('vagg', cx + s * 2.35, D - .24, z + 2.12, 38, r=.08)

def styrelserum(M, cx, z):
    skal(M, cx, z, tapet('v_styr', '#3C5582'), golvtra('g_styr', '#644733'), malat('p_styr', '#24355C'), 1.0)
    matta(M, cx, 2.05, z, 4.5, 2.95, 'rod')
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
        modell('dining_chair_02', cx + x, y + .05, z, .06 * (x or .6), k=1.1, tri=2600)
    modell('dining_chair_02', cx - 2.08, 2.05, z, math.pi / 2 + .1, k=1.1, tri=2600); modell('dining_chair_02', cx + 2.08, 2.05, z, -math.pi / 2 - .12, k=1.1, tri=2600)
    b = z + .777
    for x, y, a in ((-1.05, 1.62, .05), (1.05, 1.62, -.06), (-1.0, 2.5, 3.1), (0, 2.56, 3.2), (1.0, 2.5, 3.18), (-1.4, 2.05, -1.5), (1.4, 2.05, 1.6)): ark(cx + x, y, b, .25, .35, M['papper'], a, .005)
    for x, y in ((-.62, 2.42), (.62, 2.42), (-.68, 1.72), (.68, 1.72)): svarv(cx + x, y, b, [(0, 0), (.032, 0), (.038, .1), (.034, .1), (.029, .008), (0, .008)], M['glasvatten'], 20)
    modell('tea_set_01', cx + .5, 2.22, b, .5, k=.95, tri=5200, bara=('Circle.001', 'Circle.003', 'Circle.002', 'Circle.009')); modell('binder_notebook', cx - 1.02, 1.66, b + .006, .1, k=1.1, tri=1500, bara=('Cube.005',))
    # Inspelaren mitt på bordet, med en ring som lyser
    svarv(cx, 1.95, b, [(0, 0), (.15, 0), (.16, .02), (.15, .05), (.1, .06), (0, .06)], M['massing'], 48); ring(cx, 1.95, b + .06, .1, .012, M['rodljus'])
    # Protokollet som reser sig ur bordet
    w, h, x, y0, z0 = .62, .877, cx, 1.95, b + .32
    yta([(x - w/2, y0, z0), (x + w/2, y0, z0), (x + w/2, y0 + .1, z0 + h), (x - w/2, y0 + .1, z0 + h)], M['protokoll'], [(0, 0), (1, 0), (1, 1), (0, 1)], 'd_protokoll')
    tavla(cx, D, z + 1.3, 2.2, 1.12, M['tavla1'], M['mork'], .05, .07)
    for s in (-1, 1):
        gardin(M, cx + s * 2.08, D - .15, z + .02, .86, H - .36, seed=3 + s); cyl(cx + s * 2.08, D - .15, z + H - .33 - .46, .016, .92, M['massing'], rot=(0, math.pi / 2, 0), sidor=14)
        for i in range(9): ring(cx + s * 2.08 - .4 + i * .1, D - .15, z + H - .345, .026, .0035, M['massing'], rot=(0, math.pi / 2, 0), sidor=20)
    kronan(M, cx, 2.05, z + H, .58)

def arkiv(M, cx, z):
    skal(M, cx, z, foto('v_ark', 'plastered_wall_04', 2.2, '#1F4032', relief=.7), golvtra('g_ark', '#604630'), None, 1.0)
    f = [foto(f'parm{i}', 'rough_linen', .32, c, grov=.95, kontrast=2.2) for i, c in enumerate(('#1C3050', '#692620', '#A67A38', '#1E4636', '#33283A'))]; y = D - .2
    lada(cx, D - .02, z, B - .1, .03, H - .15, M['valnot'], 0)
    for i in range(6): lada(cx - B / 2 + .1 + i * (B - .2) / 5, y, z + .1, .055, .38, H - .3, M['valnot'], .008)
    lada(cx, y - .02, z, B - .1, .44, .12, M['valnot'], .01); lada(cx, y - .03, z + H - .24, B - .06, .48, .1, M['valnot'], .02)
    for j in range(6):
        zz = z + .12 + j * .445; lada(cx, y, zz, B - .16, .37, .035, M['valnot'], .006)
        for i in range(5):
            u = cx - B / 2 + .1 + (i + .5) * (B - .2) / 5
            if j < 1: 
                for q in (-1, 1): lada(u + q * .24, y - .19, zz + .06, .44, .03, .34, M['ek'], .01); klot(u + q * .05, y - .215, zz + .23, .017, M['massing'], sidor=10)
            elif (i, j) in ((1, 2), (4, 4), (0, 4)): modell('book_encyclopedia_set_01', u - .04, y - .05, zz + .035, 0, k=1.32, tri=5200, ton=((1.0, .9, .85), (.55, .62, .5), (.95, .45, .38))[j % 3 if i else 2])
            elif (i + j) % 4 == 3: bocker(M, u, y, zz + .035, .92, .36, .28, [M['mork'], M['gront'], M['lader'], M['rott'], M['papper2']], i * 9 + j)
            else: bocker(M, u, y, zz + .035, .94, .37, .3, f, i * 9 + j, etikett=True, hoppa=(cx + .59 if (i == 2 and j == 3) or (i == 3 and j == 3) else None))
    cyl(cx, y - .3, z + 2.72 - (B - .3) / 2, .018, B - .3, M['massing'], rot=(0, math.pi / 2, 0))
    # Stegen
    for s in (-1, 1): ror([(cx - 1.55 + s * .24, y - .95, z), (cx - 1.55 + s * .24, y - .62, z + 1.4), (cx - 1.55 + s * .24, y - .3, z + 2.74)], .025, M['ek'])
    for i in range(8): t = (i + .7) / 8.2; cyl(cx - 1.55, y - .95 + .65 * t, z + 2.74 * t, .017, .46, M['ek'], rot=(0, math.pi / 2, 0), sidor=12)
    # Pärmen som dras ut
    p = 'd_parm'; u, zz = cx + .59, z + .12 + 3 * .445 + .035; lada(u, y - .42, zz, .1, .32, .36, f[2], .008, namn=p); lada(u, y - .585, zz + .19, .066, .008, .1, M['papper'], .002, namn=p + '1'); ring(u, y - .585, zz + .075, .02, .006, M['massing'], rot=(math.pi / 2, 0, 0), sidor=20, namn=p + '2')
    # Kartskåpet med avtalet
    matta(M, cx + .5, 1.7, z, 3.0, 2.0, 'gron'); lada(cx + .5, 1.75, z + .08, 1.7, .95, .74, M['valnot'], .015); lada(cx + .5, 1.75, z + .82, 1.8, 1.05, .05, M['marmor'], .012); lada(cx + .5, 1.75, z, 1.6, .85, .08, M['svart'], .01)
    for j in range(4): lada(cx + .5, 1.26, z + .13 + j * .17, 1.6, .03, .15, M['ek'], .008); [lada(cx + .5 + s * .45, 1.235, z + .19 + j * .17, .16, .015, .02, M['massing'], .004) for s in (-1, 1)]
    b = z + .87; ark(cx + .3, 1.68, b, .42, .59, M['protokoll'], .12, .006); ark(cx + .85, 1.8, b, .42, .59, M['papper'], -.2, .006); bankirlampa(M, cx + .5, 2.12, b, 1.0, watt=14)
    for i in range(3): bok(M, cx - .12, 1.98, b + i * .05, .34, .25, .046, (M['lader'], f[3], f[1])[i], .2 - i * .16)
    modell('marble_bust_01', cx + 1.12, 2.0, b, -.35, k=.95, tri=4500); modell('magnifying_glass_01', cx + .42, 1.5, b + .012, 1.9, k=1.0, tri=1200, bort=('lense',), lut=(math.pi / 2, 0))
    modell('potted_plant_02', cx - 2.12, 1.35, z, 2.2, hojd=.9, tri=9000, utom=('low.008',)); pendel(M, cx - .9, 1.9, z + H, .45, .17, 80); pendel(M, cx + 1.6, 2.2, z + H, .45, .17, 60)

def revisor(M, cx, z):
    skal(M, cx, z, tapet('v_rev', '#65384A', stor=.85), golvtra('g_rev', '#5E4230'), malat('p_rev', '#43212F'), 1.0)
    # Öppna spisen
    x = cx + 1.45; my = M['marmor']
    for s in (-1, 1): lada(x + s * .72, D - .22, z, .26, .44, .98, my, .02)
    lada(x, D - .22, z + .98, 1.7, .44, .2, my, .02); lada(x, D - .26, z + 1.18, 1.95, .56, .07, my, .02); lada(x, D - .04, z, 1.2, .05, 1.0, foto('spistegel', 'brick_wall_10', 1.0, '#2E211C'), 0); lada(x, D - .3, z, 1.9, .7, .04, M['svart'], .01)
    for i, (dy, dz, v) in enumerate(((-.07, .06, .12), (.06, .06, -.1), (-.01, .145, .3))): cyl(x + (i - 1) * .03, D - .22 + dy, z + .04 + dz - .31, .055, .62, foto('ved', 'rough_wood', .6, '#4A3524', relief=1.6), rot=(0, math.pi / 2, v), sidor=14)   # vedträna ligger på spisbottnen, mitten av stocken är z + .31
    glod = mat('glod', '#FF8A3C', .6, ljus=11)
    for i in range(5): svarv(x + (i - 2) * .12, D - .22, z + .14, [(0, 0), (.05, .04), (.045, .12), (.015, .24 + .07 * (i % 2)), (0, .3 + .09 * (i % 2))], glod, 12, 'd_eld%d' % i)
    lampa('eld', x, D - .5, z + .3, 38, '#FF8A3C', .14); malning(x, z + 2.06, 1.24, 2)
    modell('mantel_clock_01', x, D - .27, z + 1.25, 0, k=1.15, tri=2600, bort=('glass',)); modell('horse_head', x + .72, D - .28, z + 1.25, -.5, k=.82, tri=3000); modell('brass_candleholders', x - .72, D - .28, z + 1.25, .2, k=1.0, tri=3600, bara=('Vert.008',), bort=('flame',))
    # Bordet med rapporten på ett ställ
    dx = cx - .75; matta(M, cx - .4, 1.8, z, 3.7, 2.45, 'gron'); skrivbord(M, dx, 1.85, z, 2.5, 1.15, .84, 'mork', M['lader']); b = z + .85
    lada(dx - .05, 1.9, b, .62, .24, .03, M['massing'], .008); lada(dx - .05, 1.79, b + .03, .62, .02, .04, M['massing'], .006); h = .92; w = h * .707; x0 = dx - .05; r = math.radians(14)
    yta([(x0 - w/2, 1.81, b + .04), (x0 + w/2, 1.81, b + .04), (x0 + w/2, 1.81 + h * math.sin(r), b + .04 + h * math.cos(r)), (x0 - w/2, 1.81 + h * math.sin(r), b + .04 + h * math.cos(r))], M['rapport'], [(0, 0), (1, 0), (1, 1), (0, 1)], 'rapporten')
    lada(x0, 1.93 + .1, b + .02, .5, .02, .8, M['massing'], .006, rot=(math.radians(-14), 0, 0)); bankirlampa(M, dx + .82, 2.05, b, 1.1, watt=15)
    for i in range(3): bok(M, dx - .85, 1.95, b + i * .064, .42, .31, .06, (M['gront'], M['lader'], M['ockra'])[i], .1 + i * .1)
    svarv(dx + .55, 1.55, b, [(0, 0), (.06, 0), (.06, .02), (.03, .03), (0, .03)], M['rott'], 24)
    # Förstoringsglaset svävar framför rapporten
    gx, gy, gz = dx + .22, 1.45, b + .52; ring(gx, gy, gz, .17, .016, M['massing'], rot=(math.radians(90), 0, 0), namn='d_glas'); cyl(gx + .2, gy, gz - .36, .02, .3, M['valnot'], rot=(0, math.radians(-42), 0), namn='d_glasskaft', sidor=16)
    modell('GreenChair_01', dx, 2.95, z, .12, k=1.14, tri=3000, ton=(1.5, .62, .5))
    # Fåtöljen vid elden
    modell('ArmChair_01', cx + 2.16, 1.62, z, math.radians(-46), k=1.12, tri=4200, ton=(.36, .52, .44)); modell('side_table_tall_01', cx + 2.32, 2.55, z, 0, k=.78, tri=1500)
    modell('potted_plant_04', cx + 2.32, 2.55, z + .593, 0, k=1.2, tri=3500); modell('pachira_aquatica_01', cx - 2.2, D - .6, z + .36, 2.4, k=1.0, tri=7000, bara=('Cylinder.027', 'mesh.001')); kruka(M, cx - 2.2, D - .6, z, .2, .38); pendel(M, cx - .3, 1.9, z + H, .5, .16, 78)
    f1 = foto('bokrod', 'rough_linen', .3, '#5E211C', kontrast=2.2); lada(cx - 1.0, D - .17, z + 1.35, 1.7, .3, .04, M['valnot'], .008); modell('book_encyclopedia_set_01', cx - 1.38, D - .17, z + 1.39, 0, k=1.25, tri=4500, ton=(.7, .5, .45)); bocker(M, cx - .52, D - .16, z + 1.39, .7, .33, .22, [M['gront'], M['lader'], M['ockra'], M['papper2'], f1], 3); lada(cx - 1.0, D - .17, z + 1.85, 1.7, .3, .04, M['valnot'], .008); bocker(M, cx - .7, D - .16, z + 1.89, 1.0, .32, .22, [f1, M['lader'], M['papper2'], M['gront']], 8); modell('brass_vase_01', cx - 1.55, D - .17, z + 1.89, 0, hojd=.42, tri=1400, sort='metall')

VB, VH = 5.8, 3.3
def vind(M, cx, z):
    """Vinden under taket: året som ett ur, och nyckeln som lämnas över."""
    tra = foto('v_vind', 'brown_planks_09', 1.9, '#7F6750', kontrast=1.1); balk = foto('balk', 'rough_wood', 1.1, '#4A3524', relief=1.2); x0, x1 = cx - VB / 2, cx + VB / 2; k = 1.35
    golvv = foto('g_vind', 'wood_floor_worn', 1.7, '#6E5238', grov=.9); golvv['liggande'] = True
    yta([(x0, 0, z), (x1, 0, z), (x1, D, z), (x0, D, z)], golvv, namn='golv')
    kon = [(x0, z), (x1, z), (x1, z + k), (cx, z + VH), (x0, z + k)]; yta([(a, D, c) for a, c in kon], tra, namn='bakvagg')
    for (a, c), (e, f) in (((x0, z), (x0, z + k)), ((x0, z + k), (cx, z + VH)), ((cx, z + VH), (x1, z + k)), ((x1, z + k), (x1, z))): yta([(a, 0, c), (a, D, c), (e, D, f), (e, 0, f)], tra, namn='sida')
    for y in (.25, 1.5, 2.75, 4.0):
        for s in (-1, 1):
            L = math.hypot(VB / 2, VH - k); a = math.atan2(VH - k, VB / 2); lada(cx + s * VB / 4, y, z + (k + VH) / 2 - .16, L, .13, .15, balk, .02, rot=(0, s * a, 0)); lada(cx + s * (VB / 2 - .07), y, z, .13, .11, k, balk, .02)
        lada(cx, y, z + 2.52, 2.0, .12, .13, balk, .02)
    # Uret: tolv månader
    ux, uy, uz, R = cx - .15, 2.35, z + 1.52, .98
    cyl(ux, uy + .02, uz - .06, R + .07, .12, M['massing'], rot=(math.pi / 2, 0, 0), sidor=96, fas=.02); va = [2 * math.pi * i / 72 for i in range(72)]; yta([(ux + R * math.cos(a), uy - .045, uz + R * math.sin(a)) for a in va], M['urtavla'], [(.5 + .5 * math.cos(a), .5 + .5 * math.sin(a)) for a in va], 'urtavlan')
    ring(ux, uy - .06, uz, R + .02, .05, M['massing'], rot=(math.pi / 2, 0, 0), sidor=96)
    lada(ux, uy - .09, uz - .1, .05, .02, .78, M['svart'], .008, namn='d_visare'); klot(ux, uy - .1, uz, .06, M['massing'])
    lada(ux, uy + .1, z, 1.1, .5, .42, M['valnot'], .03); lada(ux, uy + .1, z + .42, .8, .36, .1, M['valnot'], .02)
    # Kistan, lådorna och nyckeln
    modell('treasure_chest', cx + 1.72, 2.55, z, -.12, k=1.1, tri=7000)
    modell('cardboard_box_01', cx - 1.98, 2.9, z, .1, k=1.3, tri=1800); modell('cardboard_box_01', cx - 1.92, 2.82, z + .44, -.16, k=1.05, tri=1500); modell('vintage_suitcase', cx - 1.72, 2.1, z, .5, k=1.15, tri=3800, bara=('handle_mount.001', 'latch.002', 'Handle.002', 'hinge_top.002')); modell('Rockingchair_01', cx + 2.0, 1.35, z, -.75, k=.92, tri=4200) if 0 else None
    modell('wooden_crate_01', cx + 1.95, 3.55, z, .1, k=1.0, tri=1500); modell('Lantern_01', cx + 2.2, 3.5, z + .36, .3, k=1.25, tri=2600, bort=('glass',)); modell('horse_statue_01', 0, 0, 0) if 0 else None
    kx, ky, kz = cx + 1.55, 1.35, z + 1.35; ring(kx, ky, kz + .3, .13, .03, M['massing'], rot=(math.pi / 2, 0, 0), namn='d_nyckel'); cyl(kx, ky, kz - .32, .025, .5, M['massing'], sidor=20, namn='d_nyckel1'); ring(kx, ky, kz + .15, .035, .014, M['massing'], namn='d_nyckel4', sidor=24)
    for i in range(2): lada(kx + .075, ky, kz - .3 + i * .1, .14, .035, .055, M['massing'], .008, namn=f'd_nyckel{i + 2}')
    lampa('nyckelljus', kx - .4, ky - 1, z + 2.6, 26, '#FFE1B0', .1, 40, (kx, ky, kz)); klot(cx - 1.75, 1.3, z + 1.95, .12, M['glob']); cyl(cx - 1.75, 1.3, z + 2.05, .006, .6, M['massing'], sidor=8); lampa('klot', cx - 1.75, 1.3, z + 1.95, 42, r=.12); klot(cx + 1.0, 3.3, z + 2.1, .1, M['glob']); lampa('klot2', cx + 1.0, 3.2, z + 2.1, 40, r=.1); cyl(cx + 1.0, 3.3, z + 2.2, .006, .5, M['massing'], sidor=8)
    lampa('fram', cx - .4, -1.2, z + 2.0, 60, '#FFE4C2', .5, 70, (ux, uy, uz)); modell('potted_plant_04', cx - 2.2, 1.1, z, 0, k=2.1, tri=4500)

RUM = ('trapphus', 'kassor', 'sparren', 'styrelserum', 'arkiv', 'revisor', 'vind')
FYLL = {'trapphus': 48, 'kassor': 95, 'sparren': 120, 'styrelserum': 130, 'arkiv': 80, 'revisor': 110, 'vind': 150}

def bygg(namn, cx=0, z=0):
    """Bygger ett rum och lägger till ett mjukt ljus från den öppna sidan. Lampornas glober kastar ingen skugga."""
    M = material(); grupp(namn); globals()[namn](M, cx, z); uvalla()
    lampa('fyllnad', cx, -1.4, z + 2.1, FYLL[namn], '#F6E8DA', area=(4.6, 2.2), mot=(cx, 2.4, z + 1.1))
    for o in GRUPP[0].objects:
        if o.type == 'MESH' and o.data.materials and o.data.materials[0].name == 'glob': o.visible_shadow = False
    return GRUPP[0]
