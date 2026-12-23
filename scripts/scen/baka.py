# Bakar ljuset i en del av huset och skriver en liten fil för hemsidan: python baka.py <del> <bilder> <ut> [ljusets bildstorlek] [samples]
# Rummen får också <del>-yta.webp: vart varje punkt vänder sig och hur blank den är, så att lack och marmor kan spegla rummet medan man rör sig.
# Löven får ljuset i sina hörn i stället för i bilden, och delar bilden kvistar.webp.
# Filen är gzippad: 4 byte rubriklängd, rubrik i JSON, sedan siffrorna. Bilden sparas i tre storlekar: <del>-stor.webp, <del>.webp och <del>-liten.webp.
# Ljuset är mjukt och bakas i halva storleken. Materialens mönster bakas för sig i full storlek och läggs på efteråt, så att träet och tyget förblir skarpt.
import sys, os, json, struct, gzip, math, time; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy, bmesh, lib, rum, hus, bib, numpy as np
from mathutils import Matrix
from PIL import Image
DEL, MAPP, UT = sys.argv[1:4]; ST = int(sys.argv[4]) if len(sys.argv) > 4 else 2048; SM = int(sys.argv[5]) if len(sys.argv) > 5 else 48
t0 = time.time(); os.makedirs(UT, exist_ok=True); lib.rensa(); rum.BILD['mapp'] = lib.MAPP[0] = MAPP; RUMMET = DEL in rum.RUM
sc = bpy.context.scene; sc.render.engine = 'CYCLES'; sc.cycles.samples = SM; sc.cycles.max_bounces = 7; sc.cycles.transparent_max_bounces = 24; sc.cycles.use_denoising = True; sc.cycles.sample_clamp_indirect = 4
sc.view_settings.view_transform = 'AgX'; sc.view_settings.look = 'AgX - Medium High Contrast'; sc.view_settings.exposure = .35
w = bpy.data.worlds.new('v'); sc.world = w; w.use_nodes = True; w.node_tree.nodes['Background'].inputs[0].default_value = (.045, .06, .16, 1)
lib.grupp('extra')
if DEL in rum.RUM: rum.bygg(DEL, *hus.PLATS[DEL]); w.node_tree.nodes['Background'].inputs[1].default_value = .5; MAL = DEL
else:
    MAL = {'fasadV': 'fasadV', 'fasadH': 'fasadH', 'stomme': 'stomme', 'gata': 'gata'}[DEL]
    hus.stomme()
    if DEL != 'stomme': hus.fasadhalva(-1); hus.fasadhalva(1)
    hus.gatan(); lib.grupp('extra')
    for n, (cx, z) in hus.PLATS.items():
        if DEL == 'stomme': lib.lampa('rum', cx, -1.6, z + 1.7, 55, '#FFD9A8', area=(4, 2), mot=(cx, 0, z + 1.6))
        else: lib.lampa('rum', cx, 2.6, z + 1.9, 150 if DEL.startswith('fasad') else 90, '#FFE2BC' if DEL.startswith('fasad') else '#FFCF98', .3)
    bib.uvalla(); bib.kvall()
    if DEL.startswith('fasad'):      # bjälklagen ligger an mot fasaden och skulle ge svarta ränder på insidan när huset öppnas
        for o in bpy.data.objects:
            if o.name.startswith('mellan'): o.hide_render = True
for o in bpy.data.objects:
    if o.type == 'MESH' and o.data.materials and o.data.materials[0] and o.data.materials[0].name == 'glob': o.visible_shadow = False
C = bpy.data.collections[MAL]; dg = bpy.context.evaluated_depsgraph_get()
METALL = {'massing', 'massingmatt'}; BILDER = {'faktura', 'bluff', 'protokoll', 'rapport', 'anslag', 'urtavla', 'tavla1', 'tavla2', 'tavla3', 'tavla4'}; FRAM = DEL in rum.RUM or DEL in ('gata', 'stomme')
def grupp_av(o):
    n = o.name.split('.')[0]; m = o.data.materials[0].name if o.data.materials else ''
    if m == 'kvist': return 'lov', 'lov'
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
bakas = [o for o in nya.values() if o['sort'] == 'bak']; lov = nya.get(('lov', 'lov'))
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
bpy.ops.uv.select_all(action='SELECT'); bpy.ops.uv.average_islands_scale(); bpy.ops.object.mode_set(mode='OBJECT')
# Det som syns framifrån får större plats i bilden än det som ligger i skymundan
def vikt(c, n, yta, blad):
    w = 1.
    if n[1] > .5: w = .5 if DEL.startswith('fasad') else .3
    elif n[2] < -.5: w = .5
    elif abs(n[0]) > .6: w = .7
    elif n[2] > .7 and yta > 2: w = .8
    if yta < .35 and n[1] < .3 and DEL in rum.RUM: w *= 1.3
    if yta < .0012: w *= .6
    if DEL == 'gata': w *= (.3 if abs(c[0]) > 12 else .55 if abs(c[0]) > 8 else 1) * (.35 if c[1] > 2 else 1) * (.6 if n[2] > .7 and c[1] < -6 else 1)
    if DEL == 'stomme' and n[2] > .5: w *= .5
    return w * (.26 if blad else 1)
def oar(o):
    me = o.data; nl = len(me.loops); np_ = len(me.polygons); g = lambda s, a, t, k=1: (lambda b: (s.foreach_get(a, b), b)[1])(np.empty(len(s) * k, t))
    uv = g(me.uv_layers['bak'].data, 'uv', 'f', 2).reshape(-1, 2); ls = g(me.polygons, 'loop_start', 'i'); lt = g(me.polygons, 'loop_total', 'i'); le = g(me.loops, 'edge_index', 'i'); lv = g(me.loops, 'vertex_index', 'i')
    mi = g(me.polygons, 'material_index', 'i'); C_ = g(me.polygons, 'center', 'f', 3).reshape(-1, 3); N_ = g(me.polygons, 'normal', 'f', 3).reshape(-1, 3); A_ = g(me.polygons, 'area', 'f'); lp = np.repeat(np.arange(np_), lt); far = list(range(np_))
    nasta = np.arange(nl) + 1; nasta[ls + lt - 1] = ls
    def rot(x):
        while far[x] != x: far[x] = far[far[x]]; x = far[x]
        return x
    o_ = np.argsort(le, kind='stable'); e = le[o_]; par = np.nonzero(e[1:] == e[:-1])[0]
    for i in par:
        a, b = o_[i], o_[i + 1]; an, bn = nasta[a], nasta[b]
        if lv[a] != lv[b]: b, bn = bn, b
        if abs(uv[a] - uv[b]).max() < 1e-5 and abs(uv[an] - uv[bn]).max() < 1e-5: far[rot(lp[a])] = rot(lp[b])
    r = np.array([rot(i) for i in range(np_)]); blad = np.array([m.name.startswith('blad') for m in me.materials] or [False]); ordn = np.argsort(r, kind='stable'); gr = np.split(ordn, np.nonzero(np.diff(r[ordn]))[0] + 1)
    for p in gr:
        a = A_[p]; s = max(float(a.sum()), 1e-9); w = vikt((C_[p] * a[:, None]).sum(0) / s, (N_[p] * a[:, None]).sum(0) / s, s, blad[mi[p[0]] % len(blad)]); l = np.concatenate([np.arange(ls[q], ls[q] + lt[q]) for q in p]); m = uv[l].mean(0); uv[l] = m + (uv[l] - m) * w
    me.uv_layers['bak'].data.foreach_set('uv', uv.ravel()); me.update(); return len(gr)
OAR = 0
OAR = sum(oar(o) for o in bakas); print('oar', OAR, 'trianglar', {o['namn']: sum(len(p.vertices) - 2 for p in o.data.polygons) for o in nya.values() if len(o.data.polygons) > 900}, round(time.time() - t0, 1), flush=True)
bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.select_all(action='SELECT'); bpy.ops.uv.pack_islands(margin_method='FRACTION', margin=2.5 / ST, rotate=True, shape_method='AABB' if DEL == 'gata' or OAR > 9000 else 'CONCAVE'); bpy.ops.object.mode_set(mode='OBJECT')
yt = sum(float(np.abs((lambda u, t: (u[t[:, 1]] - u[t[:, 0]])[:, 0] * (u[t[:, 2]] - u[t[:, 0]])[:, 1] - (u[t[:, 1]] - u[t[:, 0]])[:, 1] * (u[t[:, 2]] - u[t[:, 0]])[:, 0])(*(lambda me: (me.calc_loop_triangles(), (np.array([d.uv[:] for d in me.uv_layers['bak'].data]), np.array([t.loops[:] for t in me.loop_triangles])))[1])(o.data))).sum() / 2) for o in bakas)
print('uv', round(time.time() - t0, 1), 'fyllt', round(yt, 2), flush=True)
if SM == 0: sys.exit()
img = bpy.data.images.new('bak', ST, ST, float_buffer=True, alpha=True); farg = bpy.data.images.new('farg', ST * 2, ST * 2, float_buffer=True, alpha=True); FN = []
for m in {m for o in bakas for m in o.data.materials}:
    n = m.node_tree.nodes.new('ShaderNodeTexImage'); n.image = img; m.node_tree.nodes.active = n; n.select = True; FN.append(n)
sc.render.bake.margin = 6; sc.render.bake.use_clear = False
bpy.ops.object.bake(type='COMBINED'); print('bakat', round(time.time() - t0, 1), flush=True)
YTA = None
if RUMMET:   # riktning och blankhet: riktningens längd säger hur sträv ytan är
    rikt = bpy.data.images.new('rikt', ST // 2, ST // 2, float_buffer=True); strav = bpy.data.images.new('strav', ST // 2, ST // 2, float_buffer=True); rikt.colorspace_settings.name = strav.colorspace_settings.name = 'Non-Color'; sc.render.bake.margin = 4; sc.cycles.use_denoising = False
    for n in FN: n.image = rikt
    sc.cycles.samples = 4; bpy.ops.object.bake(type='NORMAL', normal_space='OBJECT', normal_r='POS_X', normal_g='POS_Z', normal_b='NEG_Y')
    for n in FN: n.image = strav
    bpy.ops.object.bake(type='ROUGHNESS'); g_ = lambda im: (lambda a: (im.pixels.foreach_get(a), a.reshape(ST // 2, ST // 2, 4)[::-1])[1])(np.empty(ST * ST, 'f')); n_ = g_(rikt)[..., :3] * 2 - 1; n_ /= np.maximum(np.linalg.norm(n_, axis=2, keepdims=True), 1e-3); YTA = n_ * (1 - .85 * np.clip(g_(strav)[..., :1], 0, 1)); print('yta', round(time.time() - t0, 1), flush=True)
if lov:   # löven: ljuset räknas i kortens hörn på ett vitt blad som inte skuggar något
    v_ = bpy.data.materials.new('vitt'); v_.use_nodes = True; n_ = v_.node_tree.nodes; l_ = v_.node_tree.links; n_.clear(); d1, d2, x_, u_ = n_.new('ShaderNodeBsdfDiffuse'), n_.new('ShaderNodeBsdfTranslucent'), n_.new('ShaderNodeMixShader'), n_.new('ShaderNodeOutputMaterial'); d1.inputs[0].default_value = d2.inputs[0].default_value = (1, 1, 1, 1); x_.inputs[0].default_value = .35; l_.new(d1.outputs[0], x_.inputs[1]); l_.new(d2.outputs[0], x_.inputs[2]); l_.new(x_.outputs[0], u_.inputs[0])
    lm = lov.data.copy(); lm.materials.clear(); lm.materials.append(v_); lo = bpy.data.objects.new('lovljus', lm); sc.collection.objects.link(lo); [setattr(lo, a, False) for a in ('visible_diffuse', 'visible_glossy', 'visible_shadow', 'visible_transmission')]; ca = lm.color_attributes.new('ljus', 'FLOAT_COLOR', 'POINT'); lm.color_attributes.active_color = ca
    bpy.ops.object.select_all(action='DESELECT'); lo.select_set(True); bpy.context.view_layer.objects.active = lo; sc.cycles.samples = 64; sc.render.bake.target = 'VERTEX_COLORS'; bpy.ops.object.bake(type='COMBINED'); sc.render.bake.target = 'IMAGE_TEXTURES'; LL = np.empty(len(lm.vertices) * 4, 'f'); ca.data.foreach_get('color', LL); LL = LL.reshape(-1, 4)[:, :3]; bpy.data.objects.remove(lo)
    k_ = np.asarray(Image.open(MAPP + '/kvistar.png').convert('RGBA'), 'f') / 255; k_ = k_[k_[..., 3] > .5][:, :3]; k_ = np.where(k_ <= .04045, k_ / 12.92, ((k_ + .055) / 1.055) ** 2.4).mean(0); nv = len(LL); im_ = bpy.data.images.new('lovton', 256, nv // 256 + 1, float_buffer=True, alpha=True); q_ = np.ones((im_.size[0] * im_.size[1], 4), 'f'); q_[:nv, :3] = LL * k_; im_.pixels.foreach_set(q_.ravel()); im_.update(); sc.render.image_settings.file_format = 'PNG'; im_.save_render(f'{UT}/{DEL}-lov.png', scene=sc)
    q_ = np.asarray(Image.open(f'{UT}/{DEL}-lov.png').convert('RGB'), 'f')[::-1].reshape(-1, 3)[:nv] / 255; os.remove(f'{UT}/{DEL}-lov.png'); q_ = np.where(q_ <= .04045, q_ / 12.92, ((q_ + .055) / 1.055) ** 2.4) / k_; LOVF = (np.sqrt(np.clip(q_ / 6, 0, 1)) * 255 + .5).astype('u1'); print('lov', nv, 'medel', (q_).mean(0).round(2), round(time.time() - t0, 1), flush=True); bpy.ops.object.select_all(action='DESELECT'); [o.select_set(True) for o in bakas]; bpy.context.view_layer.objects.active = bakas[0]
for n in FN: n.image = farg
sc.render.bake.margin = 8; sc.cycles.samples = 6; sc.cycles.use_denoising = False; sc.render.bake.use_pass_direct = sc.render.bake.use_pass_indirect = False; bpy.ops.object.bake(type='DIFFUSE', pass_filter={'COLOR'}); print('farg', round(time.time() - t0, 1), flush=True)
# Ljuset = det bakade delat med materialets färg. Det skalas upp och läggs på färgen i full storlek.
def las(im, s): a = np.empty(s * s * 4, 'f'); im.pixels.foreach_get(a); return a.reshape(s, s, 4)
def dubbel(a):
    p = np.pad(a, ((1, 1), (1, 1), (0, 0)), 'edge'); i = np.arange(a.shape[0] * 2); h = i // 2 + 1; g = np.where(i % 2, h + 1, h - 1); r = p[h] * .75 + p[g] * .25; return r[:, h] * .75 + r[:, g] * .25
a = las(img, ST); f = np.maximum(las(farg, ST * 2)[..., :3], .025); print('tackning', round(float((a[..., 3] > 0).mean()), 2)); m = (f[::2, ::2] + f[1::2, ::2] + f[::2, 1::2] + f[1::2, 1::2]) / 4
ut = np.ones((ST * 2, ST * 2, 4), 'f'); ut[..., :3] = np.maximum(dubbel(a[..., :3] / m), 0) * f; farg.pixels.foreach_set(ut.ravel()); farg.update()
sc.render.image_settings.file_format = 'PNG'; tmp = f'{UT}/{DEL}.png'; farg.save_render(tmp, scene=sc)
p = Image.open(tmp).convert('RGB'); p.save(f'{UT}/{DEL}-stor.webp', quality=80, method=6); p.resize((ST, ST), Image.LANCZOS).save(f'{UT}/{DEL}.webp', quality=84, method=6); p.resize((ST // 2, ST // 2), Image.LANCZOS).save(f'{UT}/{DEL}-liten.webp', quality=80, method=6)
if YTA is not None: Image.fromarray(np.clip(YTA * 127.5 + 127.5, 0, 255).astype('u1')).save(f'{UT}/{DEL}-yta.webp', quality=86, method=6)
# Formerna
rub = []; kropp = b''
for (namn, sort), o in nya.items():
    me = o.data; me.calc_loop_triangles(); nl = len(me.loops)
    if not nl or not me.loop_triangles: continue
    vi = np.empty(nl, 'i'); me.loops.foreach_get('vertex_index', vi); co = np.empty(len(me.vertices) * 3, 'f'); me.vertices.foreach_get('co', co); co = co.reshape(-1, 3)[vi]
    P = np.stack([co[:, 0], co[:, 2], -co[:, 1]], 1); kol = [P]          # y uppåt som i three.js
    uvn = 'bak' if sort == 'bak' else 'bild' if sort in BILDER or sort == 'lov' else None; uv = None; no = None
    if uvn and uvn in me.uv_layers: uv = np.empty(nl * 2, 'f'); me.uv_layers[uvn].data.foreach_get('uv', uv); uv = uv.reshape(-1, 2)
    if sort in ('metall', 'ljus'): no = np.array([c.vector[:] for c in me.corner_normals], 'f'); no = np.stack([no[:, 0], no[:, 2], -no[:, 1]], 1)
    tri = np.empty(len(me.loop_triangles) * 3, 'i'); me.loop_triangles.foreach_get('loops', tri)
    mi, ma = P.min(0), P.max(0); om = max(float((ma - mi).max()), 1e-5); Q = np.round((P - mi) / om * 65535).astype('<u2'); rad = [Q.astype('<i4')]
    if uv is not None: U = np.round(np.clip(uv, 0, 1) * 65535).astype('<u2'); rad.append(U.astype('<i4'))
    if no is not None: N = np.round(no * 127).astype('i1'); rad.append(N.astype('<i4'))
    if sort == 'lov': FG = LOVF[vi]; rad.append(FG.astype('<i4'))
    _, forst, inv = np.unique(np.concatenate(rad, 1), axis=0, return_index=True, return_inverse=True); inv = inv.ravel(); ord_ = np.argsort(forst); plats = np.empty_like(ord_); plats[ord_] = np.arange(len(ord_)); f = forst[ord_]; I = plats[inv[tri]]
    e = {'namn': namn, 'sort': sort, 'n': int(len(f)), 't': int(len(I)), 'min': [round(float(x), 5) for x in mi], 'om': round(om, 5), 'i4': bool(len(f) > 65535)}
    def lagg(k, b):
        global kropp
        kropp += b'\0' * (-len(kropp) % 4); e[k] = len(kropp); kropp += b
    lagg('p', Q[f].tobytes())
    if uv is not None: lagg('u', U[f].tobytes())
    if no is not None: lagg('no', N[f].tobytes())
    if sort == 'lov': lagg('f', FG[f].tobytes())
    lagg('ix', I.astype('<u4' if e['i4'] else '<u2').tobytes()); rub.append(e)
lampor = [[round(o.location.x, 3), round(o.location.z, 3), round(-o.location.y, 3), round(max(o.dimensions) / 2, 3)] for o in C.objects if o.type == 'MESH' and o.data.materials and o.data.materials[0] and o.data.materials[0].name == 'glob']
rub.append({'namn': 'lampor', 'sort': 'lampor', 'n': 0, 't': 0, 'lampor': lampor})
h = json.dumps(rub, separators=(',', ':')).encode(); h += b' ' * (-len(h) % 4); r = struct.pack('<I', len(h)) + h + kropp
open(f'{UT}/{DEL}.hus', 'wb').write(gzip.compress(r, 9, mtime=0))
print(DEL, 'klar', round(time.time() - t0, 1), 's', [(e['namn'], e['t'] // 3) for e in rub], {f: os.path.getsize(f'{UT}/{f}') // 1024 for f in (f'{DEL}.hus', f'{DEL}-stor.webp', f'{DEL}.webp', f'{DEL}-liten.webp')})
