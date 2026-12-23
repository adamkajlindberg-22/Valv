# Provbild av huset utifrån: python prov_hus.py <ut.png> <bilder> <himmel> <styrka> [samples] [bredd] [vy] [vridning]
import sys, os, math; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy, lib, rum, hus, bib
ut, mapp, him, st = sys.argv[1:5]; sm, br, vy, vr = (int(sys.argv[5]) if len(sys.argv) > 5 else 16), (int(sys.argv[6]) if len(sys.argv) > 6 else 900), (sys.argv[7] if len(sys.argv) > 7 else 'hel'), float(sys.argv[8]) if len(sys.argv) > 8 else 0
lib.rensa(); rum.BILD['mapp'] = lib.MAPP[0] = mapp; hus.stomme(); hus.fasadhalva(-1); hus.fasadhalva(1); hus.gatan(); lib.grupp('extra')
for n, (cx, z) in hus.PLATS.items(): lib.lampa('rum', cx, 2.2, z + 1.7, 90, '#FFCF98', .3)
bib.uvalla(); bib.kvall(float(st)) if him == 'kvall' else bib.himmel(him, float(st), math.radians(vr))
for o in bpy.data.objects:
    if o.type == 'MESH' and o.data.materials and o.data.materials[0] and o.data.materials[0].name == 'glob': o.visible_shadow = False
s = bpy.context.scene; s.render.engine = 'CYCLES'; s.cycles.samples = sm; s.cycles.use_denoising = True; s.cycles.max_bounces = 5; s.cycles.transparent_max_bounces = 16; s.view_settings.view_transform = 'AgX'; s.view_settings.look = 'AgX - Medium High Contrast'; s.view_settings.exposure = .35
if vy == 'hel': lib.kamera((-5.6, -30, 6.0), (0, 0, 6.2), 44); h = .72
else: lib.kamera((-6.2, -9.5, 1.5), (-1.6, 0, 1.9), 30); h = .66
s.render.resolution_x = br; s.render.resolution_y = int(br * h); s.render.filepath = ut; bpy.ops.render.render(write_still=True); print('trianglar', {c.name: sum(sum(len(p.vertices) - 2 for p in o.evaluated_get(bpy.context.evaluated_depsgraph_get()).data.polygons) for o in c.objects if o.type == 'MESH') for c in bpy.data.collections if c.name in ('gata', 'fasadV', 'fasadH', 'stomme')})
