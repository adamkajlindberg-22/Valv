# Oljemålningar till de tomma ramarna, målade ur fotograferade himlar: python malningar.py <bib> <ut>
import bpy, sys, os, math, numpy as np
from PIL import Image, ImageFilter, ImageDraw
BIB, UT = sys.argv[1:3]; B, H = 1000, 1220; g = np.random.default_rng(8)
def himmel(namn, mitt, vid, hojd, expo):
    im = bpy.data.images.load(os.path.realpath(f'{BIB}/h/{namn}_2k.hdr')); w, h = im.size; a = np.empty(w * h * 4, 'f'); im.pixels.foreach_get(a); a = a.reshape(h, w, 4)[..., :3]   # rad 0 är nederst
    y0 = h // 2 + 3; a = a[y0:y0 + int(h * hojd / 180)][::-1]; i = (np.arange(int(w * vid / 360)) + int(w * mitt)) % w; a = a[:, i]; a = 1 - np.exp(-a * expo / np.median(a.mean(2))); return Image.fromarray((np.clip(a, 0, 1) ** (1 / 2.2) * 255).astype('u1')).resize((B, int(H * .64)), Image.LANCZOS)
def pensel(im):
    """Penseldrag: varje punkt tar färgen från den lugnaste av fyra grannrutor, sedan duk, sprickor och gulnad fernissa."""
    a = np.asarray(im, 'f'); r = 5; k = lambda q: np.asarray(Image.fromarray(np.clip(q, 0, 255).astype('u1')).filter(ImageFilter.BoxBlur(r // 2 + 1)), 'f'); a = a + g.normal(0, 13, a.shape[:2])[..., None]; m = k(a); s = k((a - m) ** 2 / 8).sum(2); bast = np.full(s.shape, 1e9, 'f'); ut = m.copy()
    for dx, dy in ((r, r), (-r, r), (r, -r), (-r, -r)):
        q, ms = np.roll(s, (dy, dx), (0, 1)), np.roll(m, (dy, dx), (0, 1)); v = q < bast; bast = np.where(v, q, bast); ut[v] = ms[v]
    h, b = s.shape; y, x = np.mgrid[:h, :b]; duk = 1 + .022 * np.sin(x * 1.9) + .022 * np.sin(y * 1.9); drag = np.asarray(Image.fromarray((g.random((h // 3, b // 14)) * 255).astype('u1')).resize((b, h), Image.BICUBIC), 'f') / 255 - .5
    ut = ut * (duk * (1 + drag * .14))[..., None]; gr = ut.mean(2, keepdims=True); ut = gr + (ut - gr) * .88; ut = ut * np.array([.93, .84, .66]) * .82 + np.array([12, 9, 5]); d = np.minimum(np.minimum(x, b - x), np.minimum(y, h - y)) / b; ut *= (.62 + .38 * np.clip(d / .2, 0, 1))[..., None]
    return Image.fromarray(np.clip(ut, 0, 255).astype('u1'))
def hav():
    sky = himmel('belfast_sunset_puresky', .52, 62, 40, .8); hz = sky.height; im = Image.new('RGB', (B, H)); im.paste(sky, (0, 0)); vh = H - hz; w = np.asarray(sky.transpose(Image.FLIP_TOP_BOTTOM).resize((B, vh)).filter(ImageFilter.GaussianBlur(9)), 'f') * .62
    y, x = np.mgrid[:vh, :B]; t = (y / vh + .02); v = np.sin(18 / t + 3.2 * np.sin(x / (60 + 240 * t)) + 2.1 * np.sin(x / (23 + 90 * t) + 4 / t)) * np.asarray(Image.fromarray((g.random((60, 30)) * 255).astype('u1')).resize((B, vh), Image.BICUBIC), 'f') / 255
    w = w * (1 + .55 * v[..., None]) * (1 - .35 * t[..., None]); im.paste(Image.fromarray(np.clip(w, 0, 255).astype('u1')), (0, hz)); d = ImageDraw.Draw(im); r = np.cumsum(g.normal(0, 1.4, B)); d.polygon([(0, hz + 3)] + [(i, hz - 26 - 16 * math.sin(i / 150) - abs(r[i]) * .8 + i * .03) for i in range(0, 430, 4)] + [(520, hz + 3)], fill='#2b2a30')
    X, Y = 640, hz + 86; d.polygon([(X - 74, Y - 8), (X + 78, Y - 14), (X + 56, Y + 16), (X - 54, Y + 16)], fill='#1c1512'); d.line([(X, Y - 10), (X, Y - 216)], fill='#1c1512', width=5); d.polygon([(X + 6, Y - 208), (X + 6, Y - 24), (X + 84, Y - 28)], fill='#b99a72'); d.polygon([(X - 6, Y - 196), (X - 6, Y - 30), (X - 62, Y - 28)], fill='#9a7b58'); d.polygon([(X - 50, Y + 20), (X + 52, Y + 20), (X + 24, Y + 130), (X - 20, Y + 130)], fill='#3a2f2a'); return im.filter(ImageFilter.GaussianBlur(1.6))
def falt():
    sky = himmel('kloppenheim_06_puresky', .40, 70, 46, .72); hz = sky.height; im = Image.new('RGB', (B, H), '#4a4526'); im.paste(sky, (0, 0)); d = ImageDraw.Draw(im); vh = H - hz
    for i, (f, h) in enumerate((('#5b6470', 40), ('#4b5647', 22), ('#3d4a30', 4))): r = np.convolve(np.cumsum(g.normal(0, 1.8, B + 60)), np.ones(61) / 61, 'valid')[:B]; d.polygon([(0, H)] + [(x, hz - h - r[x] * .7 - 10 * math.sin(x / (90 + i * 40) + i)) for x in range(B)] + [(B, H)], fill=f)
    a = np.asarray(im, 'f').copy(); y, x = np.mgrid[:vh, :B]; t = y / vh; n = np.asarray(Image.fromarray((g.random((90, 40)) * 255).astype('u1')).resize((B, vh), Image.BICUBIC), 'f')[..., None] / 255; a[hz:] = a[hz:] * .35 + (np.array([122, 108, 54]) * (1 - t[..., None]) + np.array([58, 52, 28]) * t[..., None]) * (.5 + .8 * n) * .75; im = Image.fromarray(np.clip(a, 0, 255).astype('u1')); d = ImageDraw.Draw(im)
    p = [(560 + 90 * math.sin(q / 9.) - q * 3.0 * .6, hz + 8 + (q / 40) ** 1.8 * vh) for q in range(41)]; [d.ellipse((X - 3 - i * 1.7, Y - 3 - i * .5, X + 3 + i * 1.7, Y + 3 + i * .5), fill='#8d7c58') for i, (X, Y) in enumerate(p)]
    for X, s in ((190, 1.25), (300, .8), (820, .55), (880, .42)):
        Y = hz + 30 + s * 80; d.line([(X, Y), (X + 5, Y - 150 * s)], fill='#241a11', width=max(3, int(17 * s)))
        for i in range(int(260 * s) + 90): q = g.normal(0, 1, 2); u, v = X + q[0] * 62 * s, Y - 235 * s + q[1] * 62 * s; e = g.uniform(6, 17) * s; l = .55 + .45 * np.clip((X - u) / (90 * s) * -.5 - (v - Y + 235 * s) / (150 * s), -1, 1); d.ellipse((u - e, v - e * .7, u + e, v + e * .7), fill=(int(74 * l + 14), int(76 * l + 14), int(34 * l + 8)))
    return im.filter(ImageFilter.GaussianBlur(1.6))
for nr, f in ((5, hav), (6, falt)): pensel(f()).save(f'{UT}/tavla{nr}.png')
