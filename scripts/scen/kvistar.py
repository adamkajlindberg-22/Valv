# Kvistar till gatans träd, tagna ur ett inskannat träd: python kvistar.py <bib> <ut.png>. Fyra kvistar i en bild med genomskinlig bakgrund.
import sys, os, glob, math, numpy as np
import bpy
from PIL import Image
from mathutils import Matrix, Vector
BIB, UT = sys.argv[1:3]; N = 512; bpy.ops.wm.read_factory_settings(use_empty=True); bpy.ops.preferences.addon_enable(module='io_scene_gltf2'); bpy.ops.import_scene.gltf(filepath=glob.glob(f'{BIB}/m/tree_small_02/*.gltf')[0])
sc = bpy.context.scene; bpy.context.view_layer.update(); obs = [o for o in bpy.data.objects if o.type == 'MESH']; lov = []
for o in obs:
    me = o.data; mi = np.empty(len(me.polygons), 'i'); me.polygons.foreach_get('material_index', mi); C = np.empty(len(me.polygons) * 3, 'f'); me.polygons.foreach_get('center', C); M = np.array(o.matrix_world); C = C.reshape(-1, 3) @ M[:3, :3].T + M[:3, 3]; lov.append((o, mi, C))
for m in bpy.data.materials:   # bara ytans egen färg: ljuset kommer när huset bakas
    n = m.node_tree.nodes; l = m.node_tree.links; p = next((q for q in n if q.type == 'BSDF_PRINCIPLED'), None)
    if not p: continue
    f = p.inputs['Base Color'].links[0].from_socket; e = n.new('ShaderNodeEmission'); t = n.new('ShaderNodeBsdfTransparent'); x = n.new('ShaderNodeMixShader'); s = n.new('ShaderNodeSeparateColor'); g = n.new('ShaderNodeMath'); g.operation = 'GREATER_THAN'; g.inputs[1].default_value = .012 if 'leaves' in m.name else -1; l.new(f, s.inputs[0]); l.new(s.outputs[1], g.inputs[0]); ao = n.new('ShaderNodeAmbientOcclusion'); ao.name = 'ao'; ao.samples = 12; l.new(f, ao.inputs[0]); gm = n.new('ShaderNodeGamma'); gm.inputs[1].default_value = 1.35; l.new(ao.outputs[0], gm.inputs[0]); e.inputs[1].default_value = 1.7; l.new(gm.outputs[0], e.inputs[0]); l.new(g.outputs[0], x.inputs[0]); l.new(t.outputs[0], x.inputs[1]); l.new(e.outputs[0], x.inputs[2]); l.new(x.outputs[0], next(q for q in n if q.type == 'OUTPUT_MATERIAL').inputs[0])
alla = np.concatenate([c for o, mi, c in lov if any('leaves' in (s.material.name if s.material else '') for s in o.material_slots)]); lo, hi = alla.min(0), alla.max(0); print('trädet', lo, hi, len(alla)); rng = np.random.default_rng(2)
sc.render.engine = 'CYCLES'; sc.cycles.samples = 24; sc.cycles.transparent_max_bounces = 32; sc.render.film_transparent = True; sc.view_settings.view_transform = 'Standard'; sc.render.resolution_x = sc.render.resolution_y = N; ut = Image.new('RGBA', (2 * N, 2 * N)); R = (hi - lo).max() * float(sys.argv[3] if len(sys.argv) > 3 else .034)
for m in bpy.data.materials:
    if m.node_tree and 'ao' in m.node_tree.nodes: m.node_tree.nodes['ao'].inputs['Distance'].default_value = R * .5      # skugga mellan löven
[setattr(o, 'hide_render', True) for o in obs]
for i in range(4):
    kand = alla[rng.integers(len(alla), size=60)]; tat = [int((np.linalg.norm(alla - k, axis=1) < R).sum()) for k in kand]; c = kand[np.argsort(tat)[34 + i * 5]]   # lagom täta kvistar: man ska se de enskilda löven och luften mellan dem
    tmp = []
    for o, mi, C in lov:
        d = np.linalg.norm((C - c) * np.array([1, 1, 1.0]), axis=1); val = np.nonzero(d < R)[0]
        if not len(val): continue
        import bmesh; me = o.data.copy(); q = np.ones(len(me.polygons), bool); q[val] = False; bm = bmesh.new(); bm.from_mesh(me); bm.faces.ensure_lookup_table(); bmesh.ops.delete(bm, geom=[bm.faces[j] for j in np.nonzero(q)[0]], context='FACES'); bm.to_mesh(me); bm.free(); n = bpy.data.objects.new('kv', me); n.matrix_world = o.matrix_world; sc.collection.objects.link(n); tmp.append(n)
    k = bpy.data.cameras.new('k'); k.type = 'ORTHO'; k.ortho_scale = 2.05 * R; ko = bpy.data.objects.new('k', k); sc.collection.objects.link(ko); v = Vector((math.cos(i * 1.7), math.sin(i * 1.7), .45)).normalized(); ko.location = Vector(c) + v * R * 6; ko.rotation_euler = (-v).to_track_quat('-Z', 'Y').to_euler(); sc.camera = ko; k.clip_end = R * 20; sc.render.filepath = f'{UT}.{i}.png'; bpy.ops.render.render(write_still=True)
    im = Image.open(f'{UT}.{i}.png').convert('RGBA'); os.remove(f'{UT}.{i}.png'); ut.paste(im, ((i % 2) * N, (i // 2) * N)); [bpy.data.objects.remove(n) for n in tmp]
a = np.asarray(ut, 'f').copy(); m = a[..., 3] > 128; med = a[m][:, :3].mean(0); a[~m, :3] = med; Image.fromarray(a.astype('u1')).save(UT); print('kvistar', med, m.mean())
