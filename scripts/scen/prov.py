# Provbild av ett rum: python prov.py <rum> <ut.png> <bilder> [samples] [bredd]
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy, lib, rum
namn, ut, mapp = sys.argv[1:4]; sm = int(sys.argv[4]) if len(sys.argv) > 4 else 48; br = int(sys.argv[5]) if len(sys.argv) > 5 else 900
lib.rensa(); rum.BILD['mapp'] = mapp; rum.bygg(namn)
s = bpy.context.scene; s.render.engine = 'CYCLES'; s.cycles.samples = sm; s.cycles.use_denoising = True; s.cycles.max_bounces = 6
s.view_settings.view_transform = 'AgX'; s.view_settings.look = 'AgX - Medium High Contrast'; s.render.resolution_x = br; s.render.resolution_y = int(br * .62); s.render.filepath = ut
w = bpy.data.worlds.new('v'); s.world = w; w.use_nodes = True; w.node_tree.nodes['Background'].inputs[0].default_value = (.02, .03, .06, 1)
lib.kamera((0, -6.2, 1.95), (0, 2, 1.35), 40); bpy.ops.render.render(write_still=True)
