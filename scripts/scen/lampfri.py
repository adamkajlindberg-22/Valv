# python lampfri.py <mapp med hela bilder> <mapp med bitar och loggar> <ut> namn...
# Klistrar in bitarna från UTAN_TAKLAMPA=1 stillbilder.py där taklampan satt. Kanten tonas över 24 punkter, så att skarven inte syns.
import re, sys
import numpy as np
from PIL import Image
HEL, BIT, UT = sys.argv[1:4]
for n in sys.argv[4:]:
    m = Image.open(f'{HEL}/{n}.png').convert('RGB'); b = Image.open(f'{BIT}/{n}.png').convert('RGB'); x0, x1, y0, y1 = map(float, re.search(r'ruta (\S+) (\S+) (\S+) (\S+)', open(f'{BIT}/{n}.log', errors='ignore').read()).groups())
    x, y = round(x0 * m.width), round((1 - y1) * m.height); w, h = b.size; X, Y = np.meshgrid(np.arange(w), np.arange(h)); t = np.full((h, w), 24.)
    for kant, avst in ((x > 1, X), (x + w < m.width - 1, w - 1 - X), (True, h - 1 - Y)):
        if kant: t = np.minimum(t, avst)
    a = np.asarray(m, float).copy(); g = a[y:y + h, x:x + w]; t = (t / 24)[..., None]; bort = np.abs(np.asarray(b, float) - g).mean(2)[(t[..., 0] > 0) & (t[..., 0] < 1)].mean()
    a[y:y + h, x:x + w] = g * (1 - t) + np.asarray(b, float) * t; Image.fromarray(a.round().astype('u1')).save(f'{UT}/{n}.png'); print(n, m.size, 'bit', b.size, 'skillnad i kanten', round(float(bort), 2))
