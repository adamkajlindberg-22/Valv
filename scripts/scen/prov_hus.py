import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy, lib, rum, hus, math
ut, mapp, oppen = sys.argv[1], sys.argv[2], sys.argv[3] == '1'
lib.rensa(); rum.BILD['mapp'] = mapp
hus.stomme(); hus.gatan()
if oppen:
    for n in rum.RUM: rum.bygg(n, *hus.PLATS[n])
else: hus.fasadhalva(-1); hus.fasadhalva(1)
s = bpy.context.scene; s.render.engine = 'CYCLES'; s.cycles.samples = 24; s.cycles.use_denoising = True; s.cycles.max_bounces = 4
s.view_settings.view_transform = 'AgX'; s.view_settings.look = 'AgX - Medium High Contrast'; s.render.resolution_x = 1300; s.render.resolution_y = 900; s.render.filepath = ut; s.view_settings.exposure = .5
w = bpy.data.worlds.new('v'); s.world = w; w.use_nodes = True; w.node_tree.nodes['Background'].inputs[0].default_value = (.045, .06, .16, 1)
lib.grupp('ljus'); m = bpy.data.lights.new('mane', 'SUN'); m.energy = .5; m.color = (.55, .66, 1); m.angle = .05; o = bpy.data.objects.new('mane', m); o.rotation_euler = (math.radians(52), 0, math.radians(-32)); s.collection.objects.link(o)
lib.kamera((-4, -27, 5.5), (0, 0, 5.6), 36); bpy.ops.render.render(write_still=True)
