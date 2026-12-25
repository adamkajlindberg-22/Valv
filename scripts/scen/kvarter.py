# Kvarteret vid priset på hemsidan: python kvarter.py <bilder> <ut> <samples> [bredd]
# Fem hus med trettio fönster var. Bilden tas två gånger, med alla fönster släckta (pris-av) och alla tända (pris-pa),
# och fönstrens plats i bilden skrivs till pris-fonster.json i procent: vänster, topp, bredd, höjd. Hemsidan lägger den
# tända bilden över den släckta, ett fönster för varje hushåll.
import sys, os, math, json, random; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy, lib, hus, bib
from lib import lada, yta, cyl, klot, lampa, mat, fonstermat
from bib import foto
from bpy_extras.object_utils import world_to_camera_view
from mathutils import Vector
MAPP, UT, SM = sys.argv[1], sys.argv[2], int(sys.argv[3]); BREDD = int(sys.argv[4]) if len(sys.argv) > 4 else 1600
os.makedirs(UT, exist_ok=True); lib.MAPP[0] = MAPP
KOL, RAD, B, VH, FB, FH, BOTTEN = 6, 5, 11.0, 2.72, 1.06, 1.72, 3.5      # fönster i bredd och höjd, husets bredd, våningshöjd, fönstrets mått, bottenvåningen

lib.rensa(); sc = bpy.context.scene; sc.render.engine = 'CYCLES'; sc.cycles.samples = SM; sc.cycles.adaptive_threshold = .02; sc.cycles.use_denoising = True
sc.view_settings.view_transform = 'AgX'; sc.view_settings.look = 'AgX - Medium High Contrast'; sc.view_settings.exposure = .55
bib.kvall(); lib.grupp('kvarter'); M = hus._m(); ruta, mork = fonstermat('ruta_pa', True), fonstermat('ruta_av', False); r = random.Random(11)
HUS = [('red_plaster_weathered', '#7C4E40', 3.4, .9, 'gavel', 0), ('yellow_plaster', '#A3834F', 3.2, .8, 'platt', .5), ('brick_wall_10', '#6A4334', 1.6, 1., 'gavel', .2), ('plastered_wall_04', '#5F6E66', 2.6, 1.4, 'platt', -.2), ('grey_plaster_02', '#8A7F72', 3.2, .5, 'gavel', .35)]
tegel, skiffer = foto('tegeltak', 'clay_roof_tiles', 2.4, '#5C3A2C'), foto('skiffertak', 'grey_roof_01', 2.4, '#3E4146')
glas, rutor = [], []; bredd = len(HUS) * (B + .12)
for nr, (tx, ton, st, ko, tak, upp) in enumerate(HUS):
    cx = -bredd / 2 + (B + .12) * (nr + .5); y = (0, .25, .08, .3, .12)[nr]; h = BOTTEN + RAD * VH + .75 + upp; m = foto(f'vagg{nr}', tx, st, ton, kontrast=ko, flack=.18, glans=.25, smuts=.4)
    lada(cx, y + 4.2, 0, B - .02, 7.4, h - .02, mat('karna', '#15161a', .95), 0)
    hal = [(cx - B / 2 + B / KOL * (k + .5), BOTTEN + upp + v * VH + .35) for v in range(RAD) for k in range(KOL)]; pl = []; b2 = FB / 2
    for v in range(RAD + 1):      # väggen runt fönsterhålen
        pl.append((cx - B / 2, cx + B / 2, BOTTEN + upp + (v - 1) * VH + .35 + FH if v else BOTTEN - .1, BOTTEN + upp + v * VH + .35 if v < RAD else h))
        if v < RAD:
            z0 = BOTTEN + upp + v * VH + .35; kx = [cx - B / 2] + [q for k in range(KOL) for q in (cx - B / 2 + B / KOL * (k + .5) - b2, cx - B / 2 + B / KOL * (k + .5) + b2)] + [cx + B / 2]
            pl += [(kx[i], kx[i + 1], z0, z0 + FH) for i in range(0, len(kx), 2)]
    hus.vagg(pl, y, y + .26, m)
    # Bottenvåningen i sten, med port och lyktor
    hus.vagg([(cx - B / 2, cx - .95, 0, BOTTEN - .1), (cx + .95, cx + B / 2, 0, BOTTEN - .1), (cx - .95, cx + .95, 2.75, BOTTEN - .1)], y - .06, y + .26, M['sten'])
    for z in (.62, 1.24, 1.86, 2.48): [lada(cx + s * (B / 4 + .475), y - .062, z, B / 2 - .96, .02, .035, M['svart'], 0) for s in (-1, 1)]
    lada(cx, y - .06, BOTTEN - .16, B + .06, .22, .16, M['list'], .02)
    for s in (-1, 1):
        lada(cx + s * .47, y + .14, .1, .92, .08, 2.2, M['port'], .015); [lada(cx + s * .47, y + .09, zz, .64, .03, .82, M['port'], .02) for zz in (.3, 1.3)]
        klot(cx + s * 1.36, y - .24, 2.12, .11, M['glob'], skala=(1, 1, 1.35), sidor=16); lada(cx + s * 1.36, y - .16, 2.02, .05, .2, .05, M['svart'], 0); lampa('port', cx + s * 1.36, y - .42, 2.12, 46, '#FFC07A', .1)
        for u in (3.0, 4.35): lada(cx + s * u, y - .05, .95, .96, .05, 1.5, mork, 0); lada(cx + s * u, y - .09, .86, 1.16, .16, .09, M['list'], .01); lada(cx + s * u, y - .09, 2.45, 1.16, .12, .14, M['list'], .01)
        cyl(cx + s * (B / 2 - .1), y - .1, 0, .055, h - .2, M['plat'], sidor=12)
    lada(cx, y + .14, 2.3, 1.86, .06, .42, mat('overljus', '#FFC97A', .5, ljus=1.6), 0); lada(cx, y - .5, 0, 2.3, .9, .1, M['sten'], .02)
    for i, (u, z) in enumerate(hal):
        n = nr * 100 + i; uv = [(n + .001, 0), (n + .999, 0), (n + .999, 1), (n + .001, 1)]
        glas.append(yta([(u - b2, y + .17, z), (u + b2, y + .17, z), (u + b2, y + .17, z + FH), (u - b2, y + .17, z + FH)], mork, uv, 'glas')); rutor.append((u - b2, u + b2, z, z + FH, y + .1))
        for s in (-1, 1): lada(u + s * (b2 - .03), y + .14, z, .06, .06, FH, M['list'], 0); lada(u + s * (b2 + .07), y - .015, z - .02, .14, .05, FH + .08, M['list'], 0)
        for q in (0, FH * .64, FH - .05): lada(u, y + .14, z + q, FB, .05, .055, M['list'], 0)
        lada(u, y + .14, z, .055, .05, FH, M['list'], 0); lada(u, y - .06, z - .09, FB + .34, .2, .08, M['list'], .01); lada(u, y - .04, z + FH + .02, FB + .34, .12, .15, M['list'], .01)
    lada(cx, y - .06, h - .3, B + .12, .3, .2, M['list'], .02); lada(cx, y - .12, h - .12, B + .2, .46, .13, M['list'], .02)
    if tak == 'gavel':
        tb, th = B / 2 + .12, 2.3 + .3 * (nr % 2); yta([(cx - tb, y + .02, h), (cx + tb, y + .02, h), (cx, y + .02, h + th)], m, namn='gavel')
        for s in (-1, 1): L = math.hypot(tb, th); lada(cx + s * tb / 2, y + 3.9, h + th / 2 - .1, L, 8, .2, tegel if nr % 2 == 0 else skiffer, .02, rot=(0, s * math.atan2(th, tb), 0)); lada(cx + s * tb / 2, y - .06, h + th / 2 - .16, L, .16, .2, M['list'], .01, rot=(0, s * math.atan2(th, tb), 0))
        klot(cx, y - .02, h + th * .42, .34, M['list'], skala=(1, .16, 1), sidor=32)
    else:      # brutet tak med kupor
        o = yta([(cx - B / 2, y + .1, h), (cx + B / 2, y + .1, h), (cx + B / 2 - .5, y + 1.5, h + 2.1), (cx - B / 2 + .5, y + 1.5, h + 2.1)], skiffer, namn='gavel')
        for s in (-1, 1): yta([(cx + s * B / 2, y + .1, h), (cx + s * B / 2, y + 6, h), (cx + s * (B / 2 - .5), y + 6, h + 2.1), (cx + s * (B / 2 - .5), y + 1.5, h + 2.1)], skiffer, namn='gavel')
        lada(cx, y + 3.7, h + 2.05, B - .9, 4.6, .14, M['plat'], .02)
        for u in (-3.3, 0, 3.3): lada(cx + u, y + .95, h + .3, 1.3, 1.3, 1.35, M['list'], .02); lada(cx + u, y + .28, h + .45, .9, .03, 1.0, mork, 0); lada(cx + u, y + .9, h + 1.62, 1.6, 1.6, .12, M['plat'], .02)
    for u in ((-3.2,) if nr % 2 else (3.1, -2.4)): lada(cx + u, y + 2.6, h + 1.2, .9, .7, 2.3, foto('skorsten', 'brick_wall_10', 1.2, '#5C4238'), .02); [cyl(cx + u + q, y + 2.6, h + 3.5, .12, .35, M['koppar'], sidor=14) for q in (-.22, .22)]
# Gatan
for i in range(20): a = -40 + i * 4; yta([(a, -3, 0), (a + 4, -3, 0), (a + 4, 1, 0), (a, 1, 0)], M['trottoar'], namn='trottoar'); [yta([(a, -3 - 4 * (j + 1), -.14), (a + 4, -3 - 4 * (j + 1), -.14), (a + 4, -3 - 4 * j, -.14), (a, -3 - 4 * j, -.14)], M['gata'], namn='gata') for j in range(4)]; lada(a + 2, -3.06, -.14, 3.98, .17, .15, M['sten'], .015)
for i in range(1, 5):
    x = -bredd / 2 + (B + .12) * i; bib.modell('street_lamp_01', x, -2.3, 0, .3 * i, hojd=4.2, tri=5200, bort=('glass',)); klot(x, -2.3, 3.6, .1, M['glob'], skala=(1, 1, 1.35), sidor=16); lampa('lykta', x, -2.3, 3.6, 300, '#FFC07A', .1)
topp = BOTTEN + RAD * VH + 5.2; HOJD = round(BREDD * (topp + 1.5) / (bredd + .6)); HOJD += HOJD % 2
kam = lib.kamera((0, -190, 9.5), (0, 0, (topp - 1.5) / 2), 50); kam.data.sensor_width = 36; kam.data.lens = 36 * 190 / (bredd + .2); kam.data.clip_end = 600
bib.uvalla(); sc.render.resolution_x, sc.render.resolution_y = BREDD, HOJD; sc.render.image_settings.file_format = 'PNG'; sc.render.film_transparent = True; sc.render.image_settings.color_mode = 'RGBA'; bpy.context.view_layer.update()
def plats(x0, x1, z0, z1, y): p = [world_to_camera_view(sc, kam, Vector(q)) for q in ((x0, y, z0), (x1, y, z1))]; return [round(100 * q, 3) for q in (p[0].x, 1 - p[1].y, p[1].x - p[0].x, p[1].y - p[0].y)]
json.dump([plats(*q) for q in rutor], open(UT + '/pris-fonster.json', 'w'), separators=(',', ':'))
for namn, m in (('pris-av', mork), ('pris-pa', ruta)):
    for g in glas: g.data.materials[0] = m
    sc.render.filepath = f'{UT}/{namn}.png'; bpy.ops.render.render(write_still=True); print('klar', namn, BREDD, HOJD, flush=True)
# Himlen läggs in efteråt, i samma kvällsfärger som resten av sidan, och gatans nederkant går över i rutan under.
from PIL import Image
import numpy as np
F = [(0, '#0B1020'), (.42, '#1B2342'), (.78, '#4E4570'), (1, '#8A6078')]; y = np.linspace(0, 1, HOJD) / .62
him = np.stack([np.interp(y, [f[0] for f in F], [int(f[1][i:i + 2], 16) for f in F]) for i in (1, 3, 5)], -1)[:, None, :].repeat(BREDD, 1)
for namn in ('pris-av', 'pris-pa'):
    q = np.asarray(Image.open(f'{UT}/{namn}.png').convert('RGBA'), float); al = q[..., 3:] / 255; f = q[..., :3] * al + him * (1 - al); n = int(HOJD * .96); t = np.clip((np.arange(HOJD) - HOJD * .90) / (HOJD * .055), 0, 1)[:, None, None]
    f = f * (1 - t) + np.array([14, 20, 40.]) * t; Image.fromarray(f.clip(0, 255).astype('u1')).crop((0, 0, BREDD, n)).save(f'{UT}/{namn}.png')
R = json.load(open(UT + '/pris-fonster.json')); json.dump([[a, round(b * HOJD / n, 3), c, round(d * HOJD / n, 3)] for a, b, c, d in R], open(UT + '/pris-fonster.json', 'w'), separators=(',', ':'))
