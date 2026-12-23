# Fotograferade ytor och inskannade föremål från Poly Haven (CC0, polyhaven.com). Mappen BIB har tre delar:
#   t/<yta>/diff.jpg, nor.jpg, rough.jpg    m/<föremål>/*.gltf    h/<himmel>.hdr
# Varje yta får rätt storlek i meter, och träets ådring följer den längsta sidan på varje del.
import bpy, bmesh, math, glob, os, zlib, numpy as np
from mathutils import Matrix, Vector
import lib
BIB = os.environ.get('BIB', '')
LODRAT = {'oak_veneer_01', 'wood_table_001', 'rosewood_veneer1', 'medieval_wood', 'rough_wood'}     # ådringen går uppåt i bilden
HELA = ('golv', 'bakvagg', 'sidav', 'sidah', 'sida', 'tak', 'vagg', 'gavel', 'gata', 'trottoar', 'kattvind', 'granne', 'stenvagg')  # stora ytor som ska hänga ihop
_medel = {}

def _bild(fil, farg=False):
    im = bpy.data.images.load(os.path.realpath(fil), check_existing=True)
    if not farg: im.colorspace_settings.name = 'Non-Color'
    return im

def medel(tex):
    """Ytans medelfärg i linjärt ljus, så att en ton kan läggas på utan att fotots variation försvinner."""
    if tex not in _medel:
        from PIL import Image
        a = np.asarray(Image.open(f'{BIB}/t/{tex}/diff.jpg').convert('RGB').resize((64, 64), Image.BOX), 'f') / 255; _medel[tex] = np.where(a <= .04045, a / 12.92, ((a + .055) / 1.055) ** 2.4).reshape(-1, 3).mean(0)
    return _medel[tex]

def foto(namn, tex, stor=1., ton=None, grov=1., relief=1., mattnad=1., flack=.10, sheen=0, lyster=0, monster=None, kontrast=1., glans=.5, smuts=0):
    """Ett material av foton. stor är hur många meter bilden täcker, ton är färgen ytan ska få i medeltal, grov skalar strävheten."""
    if namn in lib.MAT: return lib.MAT[namn]
    m = bpy.data.materials.new(namn); m.use_nodes = True; lib.MAT[namn] = m; m['lodrat'] = tex in LODRAT; N = m.node_tree.nodes; L = m.node_tree.links; b = N['Principled BSDF']
    def nod(sort, **k):
        n = N.new('ShaderNode' + sort)
        for i, v in k.items(): setattr(n, i, v)
        return n
    uv = nod('UVMap', uv_map='tx'); mp = nod('Mapping'); mp.inputs['Scale'].default_value = (1 / stor,) * 3; L.new(uv.outputs[0], mp.inputs[0])
    def bild(vad, farg=False): t = nod('TexImage'); t.image = _bild(f'{BIB}/t/{tex}/{vad}.jpg', farg); L.new(mp.outputs[0], t.inputs[0]); return t.outputs[0]
    ut = bild('diff', True); me = medel(tex)
    if kontrast != 1 or mattnad != 1:
        g = float(me @ np.array([.2126, .7152, .0722])); hs = nod('HueSaturation'); hs.inputs['Saturation'].default_value = mattnad; L.new(ut, hs.inputs['Color']); ut = hs.outputs[0]
        me = g + (me - g) * mattnad
        if kontrast != 1:
            x = nod('Mix', data_type='RGBA'); x.clamp_factor = False; x.inputs[0].default_value = kontrast; x.inputs[6].default_value = (*me, 1); L.new(ut, x.inputs[7]); ut = x.outputs[2]
    if ton:
        k = np.array(lib.rgb(ton)[:3]) / np.maximum(me, 1e-3); v = nod('VectorMath', operation='MULTIPLY'); v.inputs[1].default_value = tuple(k); L.new(ut, v.inputs[0]); ut = v.outputs[0]
    if monster: ut = monster(nod, L, ut)
    if flack:   # små skiftningar över större ytor, som i verkligheten
        geo = nod('NewGeometry'); br = nod('TexNoise'); br.inputs['Scale'].default_value = .9; br.inputs['Detail'].default_value = 5; L.new(geo.outputs['Position'], br.inputs['Vector']); r = nod('MapRange'); r.inputs[1].default_value = .3; r.inputs[2].default_value = .7; r.inputs[3].default_value = 1 - flack; r.inputs[4].default_value = 1 + flack * .6
        L.new(br.outputs['Fac'], r.inputs[0]); v = nod('VectorMath', operation='SCALE'); L.new(ut, v.inputs[0]); L.new(r.outputs[0], v.inputs['Scale']); ut = v.outputs[0]
    if smuts:   # sot och regnränder: mörkare i vinklar, under lister och längs marken
        ao = nod('AmbientOcclusion', samples=6); ao.inputs['Distance'].default_value = .38; g2 = nod('NewGeometry'); mp2 = nod('Mapping'); mp2.inputs['Scale'].default_value = (3.2, 3.2, .35); L.new(g2.outputs['Position'], mp2.inputs[0]); rn = nod('TexNoise'); rn.inputs['Detail'].default_value = 7; L.new(mp2.outputs[0], rn.inputs['Vector'])
        a1 = nod('MapRange'); a1.inputs[1].default_value = .35; a1.inputs[2].default_value = .95; a1.inputs[3].default_value = 1; a1.inputs[4].default_value = 0; L.new(ao.outputs['AO'], a1.inputs[0]); a2 = nod('MapRange'); a2.inputs[1].default_value = .35; a2.inputs[2].default_value = .68; L.new(rn.outputs['Fac'], a2.inputs[0]); a3 = nod('Math', operation='MULTIPLY_ADD'); a3.inputs[1].default_value = .65; a3.inputs[2].default_value = .35; L.new(a2.outputs[0], a3.inputs[0]); a4 = nod('Math', operation='MULTIPLY'); L.new(a1.outputs[0], a4.inputs[0]); L.new(a3.outputs[0], a4.inputs[1])
        a5 = nod('Math', operation='MULTIPLY_ADD', use_clamp=True); a5.inputs[1].default_value = -smuts; a5.inputs[2].default_value = 1; L.new(a4.outputs[0], a5.inputs[0]); v = nod('VectorMath', operation='SCALE'); L.new(ut, v.inputs[0]); L.new(a5.outputs[0], v.inputs['Scale']); ut = v.outputs[0]
    L.new(ut, b.inputs['Base Color'])
    gr = nod('Math', operation='MULTIPLY', use_clamp=True); gr.inputs[1].default_value = grov; L.new(bild('rough'), gr.inputs[0]); L.new(gr.outputs[0], b.inputs['Roughness'])
    if relief: nm = nod('NormalMap', uv_map='tx'); nm.inputs['Strength'].default_value = relief; L.new(bild('nor'), nm.inputs['Color']); L.new(nm.outputs[0], b.inputs['Normal'])
    b.inputs['Specular IOR Level'].default_value = glans
    if sheen: b.inputs['Sheen Weight'].default_value = sheen; b.inputs['Sheen Roughness'].default_value = .35
    return m

def uvmatt(ob):
    """Lägger måtten på ytan i meter i uv-lagret tx."""
    me = ob.data
    if 'tx' in me.uv_layers or 'gl' in me.uv_layers or not len(me.polygons): return
    m0 = me.materials[0] if me.materials else None; nm = ob.name.split('.')[0]; hel = nm in HELA; nl = len(me.loops); np_ = len(me.polygons)
    co = np.empty(len(me.vertices) * 3, 'f'); me.vertices.foreach_get('co', co); co = co.reshape(-1, 3)
    if hel: M = np.array(ob.matrix_basis); co = co @ M[:3, :3].T + M[:3, 3]
    else: co = co * np.array(ob.matrix_basis.to_scale())
    vi = np.empty(nl, 'i'); me.loops.foreach_get('vertex_index', vi); n = np.empty(np_ * 3, 'f'); me.polygons.foreach_get('normal', n); n = abs(n.reshape(-1, 3)); lt = np.empty(np_, 'i'); me.polygons.foreach_get('loop_total', lt)
    a = np.repeat(n.argmax(1), lt); d = np.ptp(co, axis=0); P = co[vi]; r = np.arange(nl)
    if hel: u = np.array([1, 0, 0])[a]; v = np.array([2, 2, 1])[a]
    else:
        lang = np.argsort(-d); u = np.where(a == lang[0], lang[1], lang[0]); v = 3 - a - u
    U, W = P[r, u], P[r, v]
    if not hel: s = zlib.crc32(ob.name.encode()); U = U + (s % 977) / 97.; W = W + (s % 1409) / 113.
    if m0 is not None and m0.get('lodrat') and not hel: U, W = W, U
    if hel and m0 is not None and m0.get('liggande'): U, W = W, U
    lag = me.uv_layers.new(name='tx'); lag.data.foreach_set('uv', np.stack([U, W], 1).astype('f').ravel())

def uvalla():
    for o in bpy.data.objects:
        if o.type == 'MESH': uvmatt(o)

_forlaga = {}
def _las(namn):
    if namn in _forlaga and _forlaga[namn][0].name in bpy.data.objects: return _forlaga[namn]
    fore = set(bpy.data.objects); fm = set(bpy.data.materials); bpy.ops.import_scene.gltf(filepath=glob.glob(f'{BIB}/m/{namn}/*.gltf')[0])
    nya = [o for o in bpy.data.objects if o not in fore]; bpy.context.view_layer.update(); ut = []
    for m in set(bpy.data.materials) - fm:
        N = m.node_tree.nodes; L = m.node_tree.links; u = N.new('ShaderNodeUVMap'); u.uv_map = 'gl'; m['skannad'] = namn
        for q in list(N):
            if q.type == 'TEX_IMAGE' and not q.inputs[0].is_linked: L.new(u.outputs[0], q.inputs[0])
            if q.type == 'NORMAL_MAP': q.uv_map = 'gl'
            if q.type == 'UVMAP': q.uv_map = 'gl'
    for o in nya:
        if o.type == 'MESH':
            me = o.data; me.transform(o.matrix_world); o.parent = None; o.matrix_world = Matrix()
            for i, l in enumerate(list(me.uv_layers)): l.name = 'gl' if i == 0 else f'x{i}'
            for l in [l for l in me.uv_layers if l.name != 'gl']: me.uv_layers.remove(l)
            ut.append(o)
        for c in list(o.users_collection): c.objects.unlink(o)
    for o in nya:
        if o.type != 'MESH': bpy.data.objects.remove(o)
    lib._skrap().objects.link(ut[0]); [lib._skrap().objects.link(o) for o in ut[1:]]
    _forlaga[namn] = ut; return ut

def modell(namn, x, y, z, vrid=0, hojd=None, k=1., tri=4000, bara=None, utom=None, ton=None, grov=1., lut=(0, 0), sort=None, bort=(), stam=None, drag=None):
    """Ställer ett inskannat föremål med foten på (x, y, z). tri är hur många trianglar det får kosta, bara/utom väljer delar."""
    P = [o for o in _las(namn) if (not bara or any(o.data.name.startswith(b) or o.name.startswith(b) for b in bara)) and not any(o.data.name.startswith(b) or o.name.startswith(b) for b in (utom or ()))]
    bm = bmesh.new(); mats = []
    for o in P:
        me = o.data.copy(); idx = []
        for d_, u in (drag or {}).items():
            if o.data.name.startswith(d_): me.transform(Matrix.Translation((0, -u, 0)))
        for m in o.data.materials:
            if m not in mats: mats.append(m)
            idx.append(mats.index(m))
        for p in me.polygons: p.material_index = idx[p.material_index] if idx else 0
        bm.from_mesh(me); bpy.data.meshes.remove(me)
    if bort: ta = {i for i, m in enumerate(mats) if any(b in m.name for b in bort)}; bmesh.ops.delete(bm, geom=[f for f in bm.faces if f.material_index in ta], context='FACES')
    # Hörn på samma ställe slås ihop där ytan är plan, annars blir det en skarv mitt över till exempel en tavla
    bm.normal_update(); par = bmesh.ops.find_doubles(bm, verts=bm.verts, dist=1e-5)['targetmap']
    plan = {a: b for a, b in par.items() if (nn := [f.normal for v in (a, b) for f in v.link_faces]) and all(nn[0].dot(q) > .9998 for q in nn)}; bmesh.ops.weld_verts(bm, targetmap=plan)
    me = bpy.data.meshes.new(namn); bm.to_mesh(me); bm.free(); [me.materials.append(m) for m in mats]
    alla = np.concatenate([np.array([v.co[:] for v in o.data.vertices]) for o in P]); lo, hi = alla.min(0), alla.max(0); s = k if hojd is None else hojd / (hi[2] - lo[2])
    me.transform(Matrix.Translation((-(lo[0] + hi[0]) / 2, -(lo[1] + hi[1]) / 2, -lo[2])))
    ob = bpy.data.objects.new(stam or 'm_' + namn, me); lib.GRUPP[0].objects.link(ob); n = sum(len(p.vertices) - 2 for p in me.polygons)
    if n > tri: d = ob.modifiers.new('d', 'DECIMATE'); d.ratio = tri / n; d.use_collapse_triangulate = True
    ob.matrix_basis = Matrix.Translation((x, y, z)) @ Matrix.Rotation(vrid, 4, 'Z') @ Matrix.Rotation(lut[0], 4, 'X') @ Matrix.Rotation(lut[1], 4, 'Y') @ Matrix.Scale(s, 4)
    if ton or grov != 1: _tona(ob, ton, grov)
    if sort: ob['sort'] = sort
    return ob

def _tona(ob, ton, grov):
    for i, m in enumerate(ob.data.materials):
        nytt = f'{m.name}|{ton}|{grov}'; q = bpy.data.materials.get(nytt)
        if not q:
            q = m.copy(); q.name = nytt; N = q.node_tree.nodes; L = q.node_tree.links; b = next(n for n in N if n.type == 'BSDF_PRINCIPLED'); s = b.inputs['Base Color']
            if ton and s.is_linked: v = N.new('ShaderNodeVectorMath'); v.operation = 'MULTIPLY'; v.inputs[1].default_value = ton; L.new(s.links[0].from_socket, v.inputs[0]); L.new(v.outputs[0], s)
            r = b.inputs['Roughness']
            if grov != 1 and r.is_linked: g = N.new('ShaderNodeMath'); g.operation = 'MULTIPLY'; g.use_clamp = True; g.inputs[1].default_value = grov; L.new(r.links[0].from_socket, g.inputs[0]); L.new(g.outputs[0], r)
        ob.data.materials[i] = q

def himmel(namn, styrka=1., vrid=0., ton=(1, 1, 1)):
    """En fotograferad himmel som lyser upp scenen."""
    w = bpy.context.scene.world or bpy.data.worlds.new('v'); bpy.context.scene.world = w; w.use_nodes = True; N = w.node_tree.nodes; L = w.node_tree.links; N.clear()
    tc = N.new('ShaderNodeTexCoord'); mp = N.new('ShaderNodeMapping'); mp.inputs['Rotation'].default_value = (0, 0, vrid); e = N.new('ShaderNodeTexEnvironment'); e.image = bpy.data.images.load(os.path.realpath(f'{BIB}/h/{namn}_2k.hdr'), check_existing=True)
    v = N.new('ShaderNodeVectorMath'); v.operation = 'MULTIPLY'; v.inputs[1].default_value = ton; b = N.new('ShaderNodeBackground'); b.inputs[1].default_value = styrka; o = N.new('ShaderNodeOutputWorld')
    L.new(tc.outputs['Generated'], mp.inputs[0]); L.new(mp.outputs[0], e.inputs[0]); L.new(e.outputs[0], v.inputs[0]); L.new(v.outputs[0], b.inputs[0]); L.new(b.outputs[0], o.inputs[0]); return b

SOL = {'belfast_sunset_puresky': 24, 'kloppenheim_06_puresky': 26}      # grader till vänster om huset som solen står i bilden, som visar dubbelt så brett som verkligheten
def himmelsvrid(namn, vinkel):
    """Hur himlen ska vridas för att det ljusaste ska stå vinkel grader till vänster om huset."""
    im = bpy.data.images.load(os.path.realpath(f'{BIB}/h/{namn}_2k.hdr'), check_existing=True); w, h = im.size; a = np.empty(w * h * 4, 'f'); im.pixels.foreach_get(a); q = a.reshape(h, w, 4)[..., :3].sum(2); k = np.convolve(np.concatenate([q[h // 2:h // 2 + 160].mean(0)] * 3), np.ones(41) / 41, 'same')[w:2 * w]; u = (k.argmax() + .5) / w
    return (math.pi - (u - .5) * 2 * math.pi) + (math.pi / 2 - math.radians(vinkel))
KVALL = ('belfast_sunset_puresky', .125, (.84, .92, 1.10))      # kvällen som lyser på huset och gatan
LYFT = 3.1      # som en längre exponering: huset och gatan får mer av kvällsljuset än himlen själv visar
def kvall(lyft=None):
    """Skymningen. Lyftet gäller ljuset på huset, medan himlen som syns i bild behåller sin djupa kvällsfärg."""
    st = KVALL[1] * (lyft or LYFT); b = himmel(KVALL[0], st, himmelsvrid(KVALL[0], SOL[KVALL[0]] * 2), KVALL[2]); t = b.id_data; l = t.nodes.new('ShaderNodeLightPath'); m = t.nodes.new('ShaderNodeMapRange')
    m.inputs[3].default_value = st; m.inputs[4].default_value = KVALL[1]; t.links.new(l.outputs['Is Camera Ray'], m.inputs[0]); t.links.new(m.outputs[0], b.inputs[1]); return b
