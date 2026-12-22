# Bakar ljuset i en del av huset och skriver en liten fil för hemsidan: python baka.py <del> <bilder> <ut> [bildstorlek] [samples]
# Filen är gzippad: 4 byte rubriklängd, rubrik i JSON, sedan siffrorna. Bilden sparas som <del>.webp och <del>-liten.webp.
import sys, os, json, struct, gzip, math, time; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy, bmesh, lib, rum, hus, numpy as np
from mathutils import Matrix
from PIL import Image
DEL, MAPP, UT = sys.argv[1:4]; ST = int(sys.argv[4]) if len(sys.argv) > 4 else 2048; SM = int(sys.argv[5]) if len(sys.argv) > 5 else 48
t0 = time.time(); os.makedirs(UT, exist_ok=True); lib.rensa(); rum.BILD['mapp'] = MAPP
sc = bpy.context.scene; sc.render.engine = 'CYCLES'; sc.cycles.samples = SM; sc.cycles.max_bounces = 5; sc.cycles.use_denoising = True; sc.cycles.sample_clamp_indirect = 4
sc.view_settings.view_transform = 'AgX'; sc.view_settings.look = 'AgX - Medium High Contrast'; sc.view_settings.exposure = .35
w = bpy.data.worlds.new('v'); sc.world = w; w.use_nodes = True; w.node_tree.nodes['Background'].inputs[0].default_value = (.045, .06, .16, 1)
def mane(styrka=.9):
    m = bpy.data.lights.new('mane', 'SUN'); m.energy = styrka; m.color = (.55, .66, 1); m.angle = .05; o = bpy.data.objects.new('mane', m); o.rotation_euler = (math.radians(52), 0, math.radians(-32)); sc.collection.objects.link(o)
lib.grupp('extra')
if DEL in rum.RUM: rum.bygg(DEL, *hus.PLATS[DEL]); w.node_tree.nodes['Background'].inputs[1].default_value = .5; MAL = DEL
else:
    MAL = {'fasadV': 'fasadV', 'fasadH': 'fasadH', 'stomme': 'stomme', 'gata': 'gata'}[DEL]; mane()
    hus.stomme()
    if DEL != 'stomme': hus.fasadhalva(-1); hus.fasadhalva(1)
    hus.gatan(); lib.grupp('extra')
    for n, (cx, z) in hus.PLATS.items():
        if DEL == 'stomme': lib.lampa('rum', cx, -1.6, z + 1.7, 55, '#FFD9A8', area=(4, 2), mot=(cx, 0, z + 1.6))
        else: lib.lampa('rum', cx, 2.2, z + 1.7, 90, '#FFCF98', .3)
for o in bpy.data.objects:
    if o.type == 'MESH' and o.data.materials and o.data.materials[0] and o.data.materials[0].name == 'glob': o.visible_shadow = False
C = bpy.data.collections[MAL]; dg = bpy.context.evaluated_depsgraph_get()
METALL = {'massing', 'massingmatt'}; BILDER = {'faktura', 'bluff', 'protokoll', 'rapport', 'anslag', 'urtavla', 'tavla1', 'tavla2', 'tavla3'}; FRAM = DEL in rum.RUM or DEL in ('gata', 'stomme')
def grupp_av(o):
    n = o.name.split('.')[0]; m = o.data.materials[0].name if o.data.materials else ''
    if n.startswith('f_'): return n, 'ruta'
    if n.startswith('d_'):
        d = n[2:]; d = 'stampel' if d.startswith('stampel') else 'lur' if d.startswith('lur') else 'glas' if d.startswith('glas') else 'nyckel' if d.startswith('nyckel') else 'parm' if d.startswith('parm') else d
        return 'd_' + d, m if m in BILDER else 'metall' if m in METALL else 'bak'
    if m in ('glob', 'rodljus'): return m, 'ljus'
    if m == 'glod': return 'glod', 'ljus'
    if m in BILDER: return m, m
    return ('metall', 'metall') if m in METALL else ('bak', 'bak')
delar = {}
for o in list(C.objects):
    if o.type != 'MESH': continue
    delar.setdefault(grupp_av(o), []).append(o)
nya = {}
for (namn, sort), obs in delar.items():
    bm = bmesh.new(); mats = []
    for o in obs:
        me = bpy.data.meshes.new_from_object(o.evaluated_get(dg)); me.transform(o.matrix_basis)
        if o.matrix_basis.determinant() < 0: me.flip_normals()
        idx = []
        for m in me.materials:
            if m not in mats: mats.append(m)
            idx.append(mats.index(m))
        for p in me.polygons: p.material_index = idx[p.material_index] if idx else 0
        bm.from_mesh(me); bpy.data.meshes.remove(me)
    if FRAM and sort in ('bak', 'metall') and not namn.startswith('d_'):   # det som aldrig syns framifrån behöver ingen bild
        zg = hus.PLATS[DEL][1] if DEL in rum.RUM else -1; bm.normal_update(); bm.faces.index_update()
        bort = [f for f in bm.faces if f.normal.y > .72 or (f.normal.z < -.72 and f.calc_center_median().z < zg + 1.1)]; 
        if sort == 'bak':      # men det ska fortfarande kasta skugga
            sk = bm.copy(); sk.faces.ensure_lookup_table(); kvar = {f.index for f in bort}; bmesh.ops.delete(sk, geom=[f for f in sk.faces if f.index not in kvar], context='FACES')
            q = bpy.data.meshes.new('skugga'); sk.to_mesh(q); sk.free(); [q.materials.append(m) for m in mats]; sc.collection.objects.link(bpy.data.objects.new('skugga', q))
        bmesh.ops.delete(bm, geom=bort, context='FACES')
    me = bpy.data.meshes.new(namn); bm.to_mesh(me); bm.free(); [me.materials.append(m) for m in mats]
    ob = bpy.data.objects.new('ut_' + namn, me); ob['sort'] = sort; ob['namn'] = namn; nya[(namn, sort)] = ob
bakas = [o for o in nya.values() if o['sort'] == 'bak']
# Det rörliga skuggar inte det som står stilla. Originalen ligger kvar och kastar skugga.
for (namn, sort), obs in delar.items():
    for o in obs:
        if namn.startswith('d_') or sort == 'bak': o.hide_render = True
        if DEL in ('fasadV', 'fasadH') and sort == 'ruta': o.visible_shadow = True
for o in bakas:
    sc.collection.objects.link(o)
    if o['namn'].startswith('d_'):
        for a in ('visible_diffuse', 'visible_glossy', 'visible_shadow', 'visible_transmission'): setattr(o, a, False)
bpy.ops.object.select_all(action='DESELECT')
for o in bakas: o.select_set(True)
for o in bakas: o.data.uv_layers.new(name='bak'); o.data.uv_layers.active = o.data.uv_layers['bak']
bpy.context.view_layer.objects.active = bakas[0]
bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.smart_project(angle_limit=math.radians(62), island_margin=.0, area_weight=0, scale_to_bounds=False)
bpy.ops.uv.select_all(action='SELECT'); bpy.ops.uv.average_islands_scale(); bpy.ops.uv.pack_islands(margin_method='FRACTION', margin=2.5 / ST, rotate=True, shape_method='AABB'); bpy.ops.object.mode_set(mode='OBJECT')
print('uv', round(time.time() - t0, 1), flush=True)
img = bpy.data.images.new('bak', ST, ST, float_buffer=True, alpha=True)
for m in {m for o in bakas for m in o.data.materials}:
    n = m.node_tree.nodes.new('ShaderNodeTexImage'); n.image = img; m.node_tree.nodes.active = n; n.select = True
sc.render.bake.margin = 6; sc.render.bake.use_clear = False
bpy.ops.object.bake(type='COMBINED'); print('bakat', round(time.time() - t0, 1), flush=True)
# Brusreducering i efterhand, sedan samma färgåtergivning som en vanlig bild
a = np.empty(ST * ST * 4, 'f'); img.pixels.foreach_get(a); a = a.reshape(ST, ST, 4); print('tackning', round(float((a[..., 3] > 0).mean()), 2))
a[..., 3] = 1; img.pixels.foreach_set(a.ravel()); img.update(); sc.render.image_settings.file_format = 'PNG'; tmp = f'{UT}/{DEL}.png'; img.save_render(tmp, scene=sc)
p = Image.open(tmp).convert('RGB'); p.save(f'{UT}/{DEL}.webp', quality=84, method=6); p.resize((ST // 2, ST // 2), Image.LANCZOS).save(f'{UT}/{DEL}-liten.webp', quality=80, method=6)
# Formerna
rub = []; kropp = b''
for (namn, sort), o in nya.items():
    me = o.data; me.calc_loop_triangles(); nl = len(me.loops)
    if not nl or not me.loop_triangles: continue
    vi = np.empty(nl, 'i'); me.loops.foreach_get('vertex_index', vi); co = np.empty(len(me.vertices) * 3, 'f'); me.vertices.foreach_get('co', co); co = co.reshape(-1, 3)[vi]
    P = np.stack([co[:, 0], co[:, 2], -co[:, 1]], 1); kol = [P]          # y uppåt som i three.js
    uvn = 'bak' if sort == 'bak' else 'bild' if sort in BILDER else None; uv = None; no = None
    if uvn and uvn in me.uv_layers: uv = np.empty(nl * 2, 'f'); me.uv_layers[uvn].data.foreach_get('uv', uv); uv = uv.reshape(-1, 2)
    if sort == 'metall': no = np.array([c.vector[:] for c in me.corner_normals], 'f'); no = np.stack([no[:, 0], no[:, 2], -no[:, 1]], 1)
    tri = np.empty(len(me.loop_triangles) * 3, 'i'); me.loop_triangles.foreach_get('loops', tri)
    mi, ma = P.min(0), P.max(0); om = max(float((ma - mi).max()), 1e-5); Q = np.round((P - mi) / om * 65535).astype('<u2'); rad = [Q.astype('<i4')]
    if uv is not None: U = np.round(np.clip(uv, 0, 1) * 65535).astype('<u2'); rad.append(U.astype('<i4'))
    if no is not None: N = np.round(no * 127).astype('i1'); rad.append(N.astype('<i4'))
    _, forst, inv = np.unique(np.concatenate(rad, 1), axis=0, return_index=True, return_inverse=True); inv = inv.ravel(); ord_ = np.argsort(forst); plats = np.empty_like(ord_); plats[ord_] = np.arange(len(ord_)); f = forst[ord_]; I = plats[inv[tri]]
    e = {'namn': namn, 'sort': sort, 'n': int(len(f)), 't': int(len(I)), 'min': [round(float(x), 5) for x in mi], 'om': round(om, 5), 'i4': bool(len(f) > 65535)}
    def lagg(k, b):
        global kropp
        kropp += b'\0' * (-len(kropp) % 4); e[k] = len(kropp); kropp += b
    lagg('p', Q[f].tobytes())
    if uv is not None: lagg('u', U[f].tobytes())
    if no is not None: lagg('no', N[f].tobytes())
    lagg('ix', I.astype('<u4' if e['i4'] else '<u2').tobytes()); rub.append(e)
lampor = [[round(o.location.x, 3), round(o.location.z, 3), round(-o.location.y, 3), round(max(o.dimensions) / 2, 3)] for o in C.objects if o.type == 'MESH' and o.data.materials and o.data.materials[0] and o.data.materials[0].name == 'glob']
rub.append({'namn': 'lampor', 'sort': 'lampor', 'n': 0, 't': 0, 'lampor': lampor})
h = json.dumps(rub, separators=(',', ':')).encode(); h += b' ' * (-len(h) % 4); r = struct.pack('<I', len(h)) + h + kropp
open(f'{UT}/{DEL}.hus', 'wb').write(gzip.compress(r, 9, mtime=0))
print(DEL, 'klar', round(time.time() - t0, 1), 's', [(e['namn'], e['t'] // 3) for e in rub], {f: os.path.getsize(f'{UT}/{f}') // 1024 for f in (f'{DEL}.hus', f'{DEL}.webp', f'{DEL}-liten.webp')})
