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

def bakom_rutan(fil, vagg='#E9C58A', gardin='#F2D29A', b=640, h=1080):
    """Rummet innanför ett fönster: vägg, tavla, taklampa, gardiner och en växt på fönsterbrädan. För bilden där man står nära."""
    from PIL import Image, ImageDraw, ImageFilter, ImageChops
    im = Image.new('RGB', (b, h), vagg); d = ImageDraw.Draw(im)
    for y in range(h): k = 1 - .42 * (y / h) ** 1.3; d.line([(0, y), (b, y)], fill=tuple(int(c * k) for c in im.getpixel((0, y))))
    d.rectangle([0, h * .72, b, h], fill='#8C5A34'); d.rectangle([0, h * .715, b, h * .728], fill='#A8743F')
    d.rectangle([b * .34, h * .36, b * .60, h * .60], fill='#A8853F'); d.rectangle([b * .36, h * .373, b * .58, h * .587], fill='#33456B'); d.polygon([(b * .36, h * .587), (b * .44, h * .47), (b * .5, h * .53), (b * .54, h * .49), (b * .58, h * .587)], fill='#22304F')
    im = im.filter(ImageFilter.GaussianBlur(5)); sken = Image.new('RGB', (b, h)); q = ImageDraw.Draw(sken); lx, ly = b * .60, h * .2
    q.ellipse([lx - 190, ly - 190, lx + 190, ly + 190], fill='#5E3614'); im = ImageChops.add(im, sken.filter(ImageFilter.GaussianBlur(90))); d = ImageDraw.Draw(im)
    d.line([(lx, 0), (lx, ly)], fill='#7A5A2A', width=4); d.ellipse([lx - 52, ly - 52, lx + 52, ly + 52], fill='#FFF6DC'); im = im.filter(ImageFilter.GaussianBlur(2)); d = ImageDraw.Draw(im)
    for sida in (0, 1):   # gardinerna faller rakt upptill och samlas en bit ned
        for i in range(9):
            x0 = i * b * .034; kant = lambda y: x0 * (1 - .22 * math.sin(min(1, y / (h * .75)) * math.pi / 2)); ton = .80 + .20 * math.sin(i * 2.1 + .6); c = tuple(int(int(gardin[j:j + 2], 16) * ton) for j in (1, 3, 5))
            p = [(kant(y), y) for y in range(0, h + 1, 40)] + [(kant(y) + b * .036, y) for y in range(h, -1, -40)]; d.polygon([(b - x, y) if sida else (x, y) for x, y in p], fill=c)
    kx, ky = b * .4, h * .985
    for i in range(13):
        a = math.radians(-82 + i * 13.6); l = 190 - abs(i - 6) * 9; ex, ey = kx + math.sin(a) * l, ky - 78 - math.cos(a) * l; mx, my = (kx + ex) / 2, (ky - 78 + ey) / 2 - 18; n = 15
        d.polygon([(kx, ky - 78), (mx - n * math.cos(a), my - n * math.sin(a)), (ex, ey), (mx + n * math.cos(a), my + n * math.sin(a))], fill=('#2F5A3C', '#3B6E49', '#274C33')[i % 3])
    d.polygon([(kx - 58, ky - 88), (kx + 58, ky - 88), (kx + 44, ky + 20), (kx - 44, ky + 20)], fill='#E8E0D0'); im.filter(ImageFilter.GaussianBlur(1.2)).save(fil)

def inreda_fonstren():
    fil = UT + '/bakom-rutan.png'; bakom_rutan(fil); m = bpy.data.materials.new('bakom'); m.use_nodes = True; n = m.node_tree.nodes; l = m.node_tree.links; n.clear()
    t = n.new('ShaderNodeTexImage'); t.image = bpy.data.images.load(fil); u = n.new('ShaderNodeUVMap'); u.uv_map = 'bild'; e = n.new('ShaderNodeEmission'); e.inputs[1].default_value = 1.15; o = n.new('ShaderNodeOutputMaterial')
    l.new(u.outputs[0], t.inputs[0]); l.new(t.outputs[0], e.inputs[0]); l.new(e.outputs[0], o.inputs[0])
    for f in [f for f in bpy.data.objects if f.name.startswith('f_')]:
        bpy.context.view_layer.update(); h = [f.matrix_world @ v.co for v in f.data.vertices]; x0, x1 = min(v.x for v in h), max(v.x for v in h); z0, z1 = min(v.z for v in h), max(v.z for v in h); y = min(v.y for v in h) - .003
        if z1 - z0 > 1: lib.yta([(x0, y, z0), (x1, y, z0), (x1, y, z1), (x0, y, z1)], m, [(0, 0), (1, 0), (1, 1), (0, 1)], 'bakom')
        else: f.data.materials[0].node_tree.nodes['Principled BSDF'].inputs['Emission Strength'].default_value = 1.1   # överljuset i porten

def bild(namn):
    lib.rensa(); sc = bpy.context.scene; sc.render.engine = 'CYCLES'; sc.cycles.samples = SM; sc.cycles.adaptive_threshold = .025; sc.cycles.use_denoising = True; sc.cycles.max_bounces = 6; sc.cycles.sample_clamp_indirect = 4
    sc.view_settings.view_transform = 'AgX'; sc.view_settings.look = 'AgX - Medium High Contrast'; sc.view_settings.exposure = .35
    w = bpy.data.worlds.new('v'); sc.world = w; w.use_nodes = True; bg = w.node_tree.nodes['Background']; bg.inputs[0].default_value = (.045, .06, .16, 1); bg.inputs[1].default_value = .5
    def mane():
        m = bpy.data.lights.new('mane', 'SUN'); m.energy = .9; m.color = (.55, .66, 1); m.angle = .05; o = bpy.data.objects.new('mane', m); o.rotation_euler = (math.radians(52), 0, math.radians(-32)); sc.collection.objects.link(o)
    storlek = (1800, 1116)
    if namn in ('r-' + r for r in rum.RUM) or namn in ('bild-kupa', 'bild-skrivbord'):
        r = {'bild-kupa': 'sparren', 'bild-skrivbord': 'kassor'}.get(namn, namn[2:]); rum.bygg(r)
        if r == 'sparren': glas(.35, 1.75, .915)
        if r == 'kassor':
            for o in bpy.data.objects:
                if o.name.startswith('d_stampel'): o.location.x += .02; o.location.z -= .16
        if namn == 'bild-kupa': storlek = (2560, 1164); lib.kamera((-1.15, -2.1, 1.75), (-.42, 1.75, 1.42), 46, 4.1, .9)
        elif namn == 'bild-skrivbord': storlek = (2560, 1164); lib.kamera((1.35, -.35, 1.72), (-.12, 1.85, .99), 48, 2.45, 1.1)
        else:
            v = {'trapphus': (-.7, -5.3, 1.9, 0, 1.5, 42), 'kassor': (1.0, -4.6, 2.5, .2, 1.05, 42), 'sparren': (-.8, -4.8, 1.9, 0, 1.4, 40), 'styrelserum': (.9, -5.0, 2.2, 0, 1.35, 40), 'arkiv': (-.9, -5.0, 1.9, .1, 1.5, 40), 'revisor': (1.0, -5.0, 2.0, 0, 1.35, 40), 'vind': (-.8, -5.4, 1.9, .1, 1.6, 40)}[r]
            lib.kamera((v[0], v[1], v[2]), (v[3], 2, v[4]), v[5])
    else:
        bg.inputs[1].default_value = 1; mane(); hus.stomme(); hus.gatan(); oppet = namn in ('r-hus', 'delning')
        if oppet:
            for r in rum.RUM: rum.bygg(r, *hus.PLATS[r])
        else:
            hus.fasadhalva(-1); hus.fasadhalva(1); inreda_fonstren()
        for o in bpy.data.objects:
            if o.type == 'MESH' and o.data.materials and o.data.materials[0].name == 'glob': o.visible_shadow = False
        if namn == 'r-hus': storlek = (1440, 1440); lib.kamera((-3.5, -27, 7.4), (0, 0, 6.5), 50)
        if namn == 'delning': storlek = (2400, 1260); lib.kamera((-7.6, -33, 7.4), (-5.6, 0, 6.6), 42)
        if namn == 'bild-port': storlek = (2560, 1510); lib.kamera((-.6, -7.4, 1.5), (-2.55, 0, 1.55), 40, 7.6, 1.4)
    sc.render.resolution_x, sc.render.resolution_y = storlek; sc.render.image_settings.file_format = 'PNG'; sc.render.filepath = f'{UT}/{namn}.png'; bpy.ops.render.render(write_still=True); print('klar', namn, flush=True)
for n in NAMN: bild(n)
