# Stillbilder av huset: python stillbilder.py <bilder> <ut> <samples> [namn ...]
# r-<rum> visas när huset inte ritas i tre dimensioner. bild-* är de stora bilderna längre ned på hemsidan.
import sys, os, math; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy, lib, rum, hus
MAPP, UT, SM = sys.argv[1], sys.argv[2], int(sys.argv[3]); NAMN = sys.argv[4:] or ['r-' + r for r in rum.RUM] + ['r-hus', 'bild-kupa', 'bild-skrivbord', 'bild-port', 'delning']
os.makedirs(UT, exist_ok=True); rum.BILD['mapp'] = MAPP

def glas(x, y, z, r=.44, h=.75):
    m = lib.mat('kupglas', '#ffffff', .02); b = m.node_tree.nodes['Principled BSDF']; b.inputs['Transmission Weight'].default_value = 1; b.inputs['IOR'].default_value = 1.12
    p = [(r, 0), (r, h)] + [(r * math.cos(i / 14 * math.pi / 2), h + r * math.sin(i / 14 * math.pi / 2)) for i in range(1, 15)]
    o = lib.svarv(x, y, z, p, m, 64); s = o.modifiers.new('t', 'SOLIDIFY'); s.thickness = .012; o.visible_shadow = False; lib.klot(x, y, z + h + r + .035, .035, rum.material()['massing'])

def bild(namn):
    lib.rensa(); sc = bpy.context.scene; sc.render.engine = 'CYCLES'; sc.cycles.samples = SM; sc.cycles.use_denoising = True; sc.cycles.max_bounces = 8; sc.cycles.sample_clamp_indirect = 4
    sc.view_settings.view_transform = 'AgX'; sc.view_settings.look = 'AgX - Medium High Contrast'; sc.view_settings.exposure = .35
    w = bpy.data.worlds.new('v'); sc.world = w; w.use_nodes = True; bg = w.node_tree.nodes['Background']; bg.inputs[0].default_value = (.045, .06, .16, 1); bg.inputs[1].default_value = .5
    def mane():
        m = bpy.data.lights.new('mane', 'SUN'); m.energy = .9; m.color = (.55, .66, 1); m.angle = .05; o = bpy.data.objects.new('mane', m); o.rotation_euler = (math.radians(52), 0, math.radians(-32)); sc.collection.objects.link(o)
    storlek = (1200, 744)
    if namn in ('r-' + r for r in rum.RUM) or namn in ('bild-kupa', 'bild-skrivbord'):
        r = {'bild-kupa': 'sparren', 'bild-skrivbord': 'kassor'}.get(namn, namn[2:]); rum.bygg(r)
        if r == 'sparren': glas(.35, 1.75, .915)
        if r == 'kassor':
            for o in bpy.data.objects:
                if o.name.startswith('d_stampel'): o.location.x += .02; o.location.z -= .16
        if namn == 'bild-kupa': storlek = (2200, 1000); lib.kamera((-1.15, -2.1, 1.75), (-.42, 1.75, 1.42), 46, 4.1, .9)
        elif namn == 'bild-skrivbord': storlek = (2200, 1000); lib.kamera((1.35, -.35, 1.72), (-.12, 1.85, .99), 48, 2.45, 1.1)
        else:
            v = {'trapphus': (-.7, -5.3, 1.9, 0, 1.5, 42), 'kassor': (1.0, -4.6, 2.5, .2, 1.05, 42), 'sparren': (-.8, -4.8, 1.9, 0, 1.4, 40), 'styrelserum': (.9, -5.0, 2.2, 0, 1.35, 40), 'arkiv': (-.9, -5.0, 1.9, .1, 1.5, 40), 'revisor': (1.0, -5.0, 2.0, 0, 1.35, 40), 'vind': (-.8, -5.4, 1.9, .1, 1.6, 40)}[r]
            lib.kamera((v[0], v[1], v[2]), (v[3], 2, v[4]), v[5])
    else:
        bg.inputs[1].default_value = 1; mane(); hus.stomme(); hus.gatan(); oppet = namn in ('r-hus', 'delning')
        if oppet:
            for r in rum.RUM: rum.bygg(r, *hus.PLATS[r])
        else:
            hus.fasadhalva(-1); hus.fasadhalva(1)
        for o in bpy.data.objects:
            if o.type == 'MESH' and o.data.materials and o.data.materials[0].name == 'glob': o.visible_shadow = False
        if namn == 'r-hus': storlek = (1200, 1200); lib.kamera((-3.5, -27, 7.4), (0, 0, 6.5), 50)
        if namn == 'delning': storlek = (1200, 630); lib.kamera((-7.6, -33, 7.4), (-5.6, 0, 6.6), 42)
        if namn == 'bild-port': storlek = (2200, 1300); lib.kamera((-.6, -7.4, 1.5), (-2.55, 0, 1.55), 40, 7.6, 1.4)
    sc.render.resolution_x, sc.render.resolution_y = storlek; sc.render.image_settings.file_format = 'PNG'; sc.render.filepath = f'{UT}/{namn}.png'; bpy.ops.render.render(write_still=True); print('klar', namn, flush=True)
for n in NAMN: bild(n)
