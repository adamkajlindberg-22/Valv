# Det som syns i husets fönster, och det som mässing och lack speglar: python fonster.py <bilder> <ut> <samples> <del ...>
#   rum-<rum>    rummet sett rakt framifrån, från en punkt 2,2 meter utanför. Hemsidan räknar om det till rätt vinkel genom varje fönster.
#   runt-<rum>   en rundbild inifrån rummet i linjärt ljus, som speglas i mässing och lack. runt-ute är gatan och himlen.
#   karm         gardiner och det som står på fönsterbrädan, med genomskinlig bakgrund.
#   himmel       kvällshimlen och morgonhimlen bakom huset.
#   samla        lägger ihop allt till fonster.webp, karm.webp och runt.webp
import sys, os, math, random; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy, lib, rum, hus, bib, numpy as np
from mathutils import Vector
from PIL import Image
MAPP, UT, SM = sys.argv[1], sys.argv[2], int(sys.argv[3]); os.makedirs(UT, exist_ok=True)

def grund(sampl):
    lib.rensa(); bib._forlaga.clear(); rum.BILD['mapp'] = lib.MAPP[0] = MAPP; s = bpy.context.scene; s.render.engine = 'CYCLES'; s.cycles.samples = sampl; s.cycles.use_denoising = True; s.cycles.max_bounces = 6; s.cycles.sample_clamp_indirect = 4
    s.view_settings.view_transform = 'AgX'; s.view_settings.look = 'AgX - Medium High Contrast'; s.view_settings.exposure = .35
    w = bpy.data.worlds.new('v'); s.world = w; w.use_nodes = True; b = w.node_tree.nodes['Background']; b.inputs[0].default_value = (.045, .06, .16, 1); b.inputs[1].default_value = .5; return s
def glober():
    for o in bpy.data.objects:
        if o.type == 'MESH' and o.data.materials and o.data.materials[0] and o.data.materials[0].name == 'glob': o.visible_shadow = False
def rakt(r):
    s = grund(SM); rum.bygg(r); B, H = (rum.VB, rum.VH) if r == 'vind' else (rum.B, rum.H)
    for o in list(bpy.data.objects):
        if o.name.startswith(('d_brev', 'd_protokoll', 'd_nyckel', 'd_glas', 'd_bluff')) or o.type == 'LIGHT' and o.data.type == 'AREA': o.hide_render = True
    c = bpy.data.cameras.new('k'); o = bpy.data.objects.new('k', c); s.collection.objects.link(o); o.location = (0, -2.2, H / 2); o.rotation_euler = (math.pi / 2, 0, 0); c.sensor_width = B; c.lens = 2.2; c.sensor_fit = 'HORIZONTAL'; c.lens_unit = 'FOV'; c.angle = 2 * math.atan(B / 2 / 2.2); c.clip_start = 2.21; s.camera = o
    s.render.resolution_x = 1000; s.render.resolution_y = round(1000 * H / B); s.render.filepath = f'{UT}/rum-{r}.png'; bpy.ops.render.render(write_still=True)
def runt(r):
    s = grund(SM)
    if r == 'ute':
        hus.stomme(); hus.fasadhalva(-1); hus.fasadhalva(1); hus.gatan(); bib.uvalla(); bib.kvall(1); p = (0, -9, 2.2)
    else: rum.bygg(r); p = (0, .3, 1.7)
    glober(); c = bpy.data.cameras.new('k'); c.type = 'PANO'; c.panorama_type = 'EQUIRECTANGULAR'; o = bpy.data.objects.new('k', c); s.collection.objects.link(o); o.location = p; o.rotation_euler = (math.pi / 2, 0, 0); s.camera = o
    s.render.resolution_x, s.render.resolution_y = 512, 256; s.render.image_settings.file_format = 'OPEN_EXR'; s.render.filepath = f'{UT}/runt-{r}.exr'; bpy.ops.render.render(write_still=True)
def karm():
    s = grund(max(SM, 64)); s.render.film_transparent = True; s.world.node_tree.nodes['Background'].inputs[1].default_value = .8; M = rum.material()
    lib.grupp('ljus'); lib.lampa('inne', 0, 1.6, 1.4, 60, '#FFD29A', .25); lib.lampa('ute', -.6, -2.4, 1.6, 9, '#8FA0D8', .6)
    def ta(namn, x0, z0, b, h, px):
        c = bpy.data.cameras.new('k'); c.type = 'ORTHO'; c.ortho_scale = max(b, h); o = bpy.data.objects.new('k', c); s.collection.objects.link(o); o.location = (x0 + b / 2, -4, z0 + h / 2); o.rotation_euler = (math.pi / 2, 0, 0); s.camera = o; s.render.resolution_x, s.render.resolution_y = px, round(px * h / b); s.render.filepath = f'{UT}/karm-{namn}.png'; bpy.ops.render.render(write_still=True)
    def rent(): [bpy.data.objects.remove(o) for o in list(bpy.data.objects) if o.type != 'LIGHT']
    lib.grupp('g')   # 1: långa gardiner som samlas åt sidorna, 2: kort kappa och tunnare sidor
    for k in (0, 1):
        rum.fonstergardin(M, k); bib.uvalla(); ta(f'gardin{k}', -.62, 0, 1.24, 1.89, 420); rent()
    for i, namn in enumerate(('stake', 'vaxt', 'orkide', 'ljus')):
        lib.grupp('p' + namn)
        if namn == 'stake':   # adventsljusstaken i trä med sju ljus
            tra = bib.foto('staketra', 'oak_veneer_01', .5, '#9C6B3E'); lib.lada(0, 0, 0, .62, .07, .035, tra, .008); P = [(-.27, 0, .03), (0, 0, .235), (.27, 0, .03)]; lib.ror(P[:2], .012, tra, upplosning=1); lib.ror(P[1:], .012, tra, upplosning=1)
            for q in range(-3, 4): z = .235 - abs(q) * .068; lib.cyl(q * .09, 0, z, .017, .018, M['massing'], sidor=16); lib.cyl(q * .09, 0, z + .018, .0095, .075, M['papper'], sidor=14, fas=0); lib.klot(q * .09, 0, z + .108, .0085, lib.mat('laga', '#FFD08A', .4, ljus=26), skala=(1, 1, 1.9), sidor=12)
        if namn == 'vaxt': bib.modell('potted_plant_02', 0, 0, 0, .8, hojd=.50, tri=20000, utom=('low.008',))
        if namn == 'orkide': bib.modell('potted_plant_04', .02, 0, 0, 0, k=1.35, tri=9000)
        if namn == 'ljus': bib.modell('brass_candleholders', -.12, 0, 0, .3, k=1.1, tri=9000, bort=('flame',), bara=('Vert.008',)); bib.modell('ceramic_vase_02', .16, 0, 0, 0, hojd=.30, tri=6000)
        bib.uvalla(); ta(namn, -.36, 0, .72, .54, 360); rent()
def himmel(namn, hdr, styrka, ton):
    s = grund(16); bib.himmel(hdr, styrka, bib.himmelsvrid(hdr, bib.SOL[hdr] * 2), ton); c = bpy.data.cameras.new('k'); c.type = 'PANO'; c.panorama_type = 'EQUIRECTANGULAR'; c.longitude_min, c.longitude_max, c.latitude_min, c.latitude_max = math.radians(-150), math.radians(150), math.radians(-3.6), math.radians(84.4); o = bpy.data.objects.new('k', c); s.collection.objects.link(o); o.rotation_euler = (math.pi / 2, 0, 0); s.camera = o
    s.cycles.use_denoising = False; s.render.resolution_x, s.render.resolution_y = 2048, 600; s.render.filepath = f'{UT}/himmel-{namn}.png'; bpy.ops.render.render(write_still=True); Image.open(f'{UT}/himmel-{namn}.png').convert('RGB').save(f'{UT}/himmel-{namn}.webp', quality=86, method=6)
def las_exr(f): im = bpy.data.images.load(f); w, h = im.size; a = np.empty(w * h * im.channels, 'f'); im.pixels.foreach_get(a); return a.reshape(h, w, im.channels)[::-1, :, :3]
def samla():
    R = list(rum.RUM); T = (800, 459); o = Image.new('RGB', (T[0] * 3, T[1] * 3))
    for i, r in enumerate(R):   # alla fönster ska lysa ungefär lika mycket mot gatan, även de från rum som är mörka inuti
        q = np.asarray(Image.open(f'{UT}/rum-{r}.png').convert('RGB').resize(T, Image.LANCZOS), 'f') / 255; q = np.where(q <= .04045, q / 12.92, ((q + .055) / 1.055) ** 2.4); k = min(4, max(1, .085 / q.mean())); q = q * k / (1 + q * (k - 1)); q = np.where(q <= .0031308, q * 12.92, 1.055 * q ** (1 / 2.4) - .055)
        o.paste(Image.fromarray((q * 255 + .5).astype('u1')), (i % 3 * T[0], i // 3 * T[1])); print(r, round(float(k), 2))
    o.save(f'{UT}/fonster.webp', quality=82, method=6); K = Image.new('RGBA', (1024, 640), (120, 96, 66, 0))
    for i in (0, 1): K.paste(Image.open(f'{UT}/karm-gardin{i}.png').resize((420, 640), Image.LANCZOS).crop((0, 0, 420, 640)).resize((256, 640), Image.LANCZOS), (i * 256, 0))
    for i, n in enumerate(('stake', 'vaxt', 'orkide', 'ljus')): K.paste(Image.open(f'{UT}/karm-{n}.png').resize((256, 192), Image.LANCZOS), (512 + i % 2 * 256, i // 2 * 192))
    K.save(f'{UT}/karm.webp', quality=86, method=6); E = Image.new('RGB', (1024, 1024))
    for i, r in enumerate(R + ['ute']): a = np.maximum(las_exr(f'{UT}/runt-{r}.exr'), 0) * 1.27; a = np.sqrt(a / (1 + a)); E.paste(Image.fromarray((a * 255 + .5).astype('u1')), (i % 2 * 512, i // 2 * 256))
    E.save(f'{UT}/runt.webp', quality=88, method=6); print({f: os.path.getsize(f'{UT}/{f}') // 1024 for f in ('fonster.webp', 'karm.webp', 'runt.webp')})
for d in sys.argv[4:]:
    if d == 'karm': karm()
    elif d == 'samla': samla()
    elif d == 'himmel': himmel('kvall', *bib.KVALL); himmel('morgon', 'kloppenheim_06_puresky', .5, (1.12, 1.0, .9))
    elif d.startswith('rum-'): rakt(d[4:])
    else: runt(d[5:])
    print('klar', d, flush=True)
