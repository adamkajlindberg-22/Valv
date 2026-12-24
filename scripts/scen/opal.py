# python opal.py <bild in> <bild ut>
# Taklampans glob blir en platt vit skiva i en stillbild, eftersom ljuset är starkare än vitt. Här får den samma opalglas och sken som i 3D-resan.
import sys
import numpy as np
from PIL import Image, ImageFilter
from scipy import ndimage
a = np.asarray(Image.open(sys.argv[1]).convert('RGB'), float); h, w = a.shape[:2]; vit = a.min(2) > 236; m, n = ndimage.label(vit); Y, X = np.mgrid[:h, :w]; ut = a.copy()
for i, (sy, sx) in enumerate(ndimage.find_objects(m), 1):
    H, B = sy.stop - sy.start, sx.stop - sx.start; yta = (m[sy, sx] == i).sum()
    if B < w * .02 or abs(H - B) > .14 * B or not .7 < yta / (H * B) < .84: continue     # bara runda skivor
    r = (H + B) / 4 + .8; cx, cy = (sx.start + sx.stop - 1) / 2, (sy.start + sy.stop - 1) / 2; d = np.hypot(X - cx, Y - cy) / r
    inne = np.clip((1 - d) * r + .5, 0, 1)[..., None]; djup = np.sqrt(np.clip(1 - d ** 2, 0, 1))[..., None]
    glas = np.array([236, 190, 124]) * (1 - djup ** .62) + np.array([255, 249, 232]) * djup ** .62
    sken = (np.exp(-np.clip(d - 1, 0, None) * 2.6) * .42 + np.exp(-np.clip(d - 1, 0, None) * .75) * .16)[..., None] * np.array([255, 206, 138])
    ut = 255 - (255 - ut) * (1 - sken * (1 - inne) / 255); ut = ut * (1 - inne) + glas * inne; print(f'glob {cx:.0f},{cy:.0f} radie {r:.0f}')
Image.fromarray(ut.clip(0, 255).round().astype('u1')).save(sys.argv[2])
