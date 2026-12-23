# Papperen i huset: fakturor, protokoll, rapport och anslag. Allt är påhittat. Ritas med samma typsnitt som resten av Styrsam.
# Allt ritas i dubbel storlek (K), så att texten är skarp även när kameran går nära.
import math, os, random, sys
from PIL import Image, ImageChops, ImageDraw, ImageFilter, ImageFont

K = 2
class Rit:
    """Som ImageDraw, men alla mått räknas om till den större bilden."""
    def __init__(s, im): s.d = ImageDraw.Draw(im)
    def __getattr__(s, namn):
        f = getattr(s.d, namn); gor = lambda v: type(v)(gor(q) for q in v) if isinstance(v, (tuple, list)) else v * K
        def kor(xy, *a, **k):
            if namn == 'rounded_rectangle' and a: a = (a[0] * K, *a[1:])
            if 'width' in k: k['width'] = max(1, round(k['width'] * K))
            return f(gor(xy), *a, **k)
        return kor

def rita(ut, jost, brod):
    os.makedirs(ut, exist_ok=True)
    def J(s, v='Regular'):
        f = ImageFont.truetype(jost, s * K)
        try: f.set_variation_by_name(v)
        except Exception: pass
        return f
    INK, SV, LIN, MA = '#161B24', '#5b6470', '#c9c7bd', '#A8853F'
    def rader(d, x, y, b, n, h=26, seed=1, farg='#b9b8b0'):
        r = random.Random(seed)
        for i in range(n): d.rounded_rectangle((x, y + i * h, x + b * (r.uniform(.72, 1) if i < n - 1 else .45), y + i * h + 8), 4, fill=farg)
    def blad(b=840, h=1188, bg='#FBFAF6'):
        im = Image.new('RGB', (b * K, h * K), bg); return im, Rit(im)
    # Den riktiga fakturan
    im, d = blad(); d.text((70, 70), 'Faktura', font=J(92, 'Light'), fill=INK); d.rectangle((70, 196, 770, 199), fill=MA)
    d.text((70, 226), 'Norrström Energi', font=J(44), fill=INK); rader(d, 70, 310, 300, 3); rader(d, 470, 310, 300, 3, seed=5)
    for i in range(4): d.rectangle((70, 470 + i * 74, 770, 472 + i * 74), fill=LIN); rader(d, 70, 498 + i * 74, 380, 1, seed=i); rader(d, 660, 498 + i * 74, 200, 1, seed=9 + i)
    d.text((70, 830), 'Att betala', font=J(40), fill=SV); d.text((70, 880), '16 220 kr', font=J(104), fill=INK); rader(d, 70, 1050, 420, 2, seed=3)
    im.save(f'{ut}/faktura.png')
    # Den falska
    im, d = blad(bg='#FBF4EC'); d.rectangle((0, 0, 840, 150), fill='#A53E2D'); d.text((70, 34), 'FAKTURA', font=J(72, 'Bold'), fill='#fff')
    d.text((70, 196), 'Exempelregistret', font=J(58), fill=INK); rader(d, 70, 300, 640, 4, seed=2)
    d.rounded_rectangle((70, 470, 770, 640), 10, outline='#A53E2D', width=6); d.text((104, 506), 'Betala inom 7 dagar', font=J(60), fill='#A53E2D')
    d.text((70, 740), 'Att betala', font=J(40), fill=SV); d.text((70, 790), '4 900 kr', font=J(104), fill=INK); rader(d, 70, 960, 700, 6, h=20, seed=4, farg='#d8cfc4')
    im.save(f'{ut}/bluff.png')
    # Protokollet
    im, d = blad(); d.text((70, 74), 'Protokoll', font=J(96, 'Light'), fill=INK); d.text((70, 200), 'Styrelsemöte', font=J(42), fill=SV); d.rectangle((70, 270, 770, 273), fill=MA)
    for i, t in enumerate(['§ 1', '§ 2', '§ 3', '§ 4']):
        y = 310 + i * 190; d.text((70, y), t, font=J(48), fill=INK); rader(d, 180, y + 22, 570, 4, h=34, seed=20 + i)
    im.save(f'{ut}/protokoll.png')
    # Kontrollrapporten
    im, d = blad(); d.text((70, 74), 'Kontrollrapport', font=J(82, 'Light'), fill=INK); d.rectangle((70, 196, 770, 199), fill=MA)
    d.text((70, 226), 'Inga avvikelser', font=J(52), fill='#23513F')
    for i, h in enumerate([.42, .6, .5, .78, .66, .9]):
        d.rectangle((90 + i * 114, 740 - h * 380, 162 + i * 114, 740), fill='#23513F' if i == 5 else '#c7cfc6')
    d.rectangle((70, 742, 770, 745), fill=INK); rader(d, 70, 810, 690, 8, h=38, seed=31); im.save(f'{ut}/rapport.png')
    # Anslaget i trapphuset
    im, d = blad(840, 1100); d.text((420, 60), 'Skriv till styrelsen', font=J(76), fill=INK, anchor='ma')
    r = random.Random(7); n = 25; s = 20; ox, oy = 170, 210
    for a in range(n):
        for b in range(n):
            hor = lambda u, v: (a in range(u, u + 7) and b in range(v, v + 7))
            if hor(0, 0) or hor(18, 0) or hor(0, 18):
                u = 0 if a < 7 else 18; v = 0 if b < 7 else 18; i, j = a - u, b - v
                pa = i in (0, 6) or j in (0, 6) or (2 <= i <= 4 and 2 <= j <= 4)
            else: pa = r.random() < .47
            if pa: d.rectangle((ox + a * s, oy + b * s, ox + a * s + s, oy + b * s + s), fill=INK)
    d.text((420, 780), 'Skanna koden i trapphuset', font=J(48), fill=SV, anchor='ma'); rader(d, 180, 880, 480, 3, h=36, seed=8); im.save(f'{ut}/anslag.png')
    # Tavlorna: huset som arkitektritning, en lindkvist ur en flora, skärgården i skymning och taken över staden
    def papper(b, h, bg, seed):
        im = Image.new('RGB', (b * K, h * K), bg); brus = Image.effect_noise(im.size, 26).filter(ImageFilter.GaussianBlur(1.2)).point(lambda v: 232 + (v - 128) // 5)
        return ImageChops.multiply(im, Image.merge('RGB', (brus,) * 3))
    im = papper(1200, 612, '#F3EAD6', 1); d = Rit(im); L = '#2A3350'; g = 470
    def linje(*p, w=2): d.line(p, fill=L, width=w, joint='curve')
    for x0, b, h, n, v in ((60, 250, 250, 4, 3), (330, 540, 300, 4, 3), (890, 250, 270, 4, 3)):
        mitt = b == 540; d.rectangle((x0, g - h, x0 + b, g), fill='#E9D6B4' if mitt else '#EDE1CA', outline=L, width=3 if mitt else 2)
        d.polygon([(x0 - 14, g - h), (x0 + b / 2, g - h - b * .27), (x0 + b + 14, g - h)], fill='#7C8F86' if mitt else '#C2BFB0', outline=L); linje(x0 - 14, g - h, x0 + b + 14, g - h, w=4)
        for i in range(n):
            for j in range(v):
                u = x0 + b / n * (i + .5); y = g - h + 26 + j * h / v; w, hh = b / n * .42, h / v * .56
                if mitt and j == v - 1 and i == 1: d.rectangle((u - 26, y - 8, u + 26, g), fill='#3C5A54', outline=L, width=2); linje(u, y - 8, u, g); continue
                d.rectangle((u - w / 2, y, u + w / 2, y + hh), fill='#F7D79A' if mitt else '#FBF6EA', outline=L, width=2); linje(u, y, u, y + hh, w=1); linje(u - w / 2, y + hh * .36, u + w / 2, y + hh * .36, w=1); linje(u - w / 2 - 6, y - 6, u + w / 2 + 6, y - 6, w=3)
        if mitt: d.ellipse((x0 + b / 2 - 30, g - h - 92, x0 + b / 2 + 30, g - h - 32), fill='#F7D79A', outline=L, width=3)
    linje(30, g, 1170, g, w=4); linje(330, g + 44, 870, g + 44, w=1)
    for x in (330, 465, 600, 735, 870): linje(x, g + 36, x, g + 52, w=1)
    d.rectangle((14, 14, 1186, 598), outline='#A8853F', width=2); im.save(f'{ut}/tavla1.png')

    im = papper(600, 760, '#F2EBDA', 2); d = Rit(im); r = random.Random(4)
    def lov(x, y, l, v, f):
        c, s_ = math.cos(v), math.sin(v); P = []
        for k in range(61):   # lindens sneda hjärta med en liten spets
            t = -math.pi + 2 * math.pi * k / 60; u = (1 - math.cos(t)) / 2; b = math.sin(t) * (.60 - .16 * u) * (1.1 if t > 0 else .94) * (1 if u < .8 else 1 - (u - .8) * 1.4); a = u * 1.04 - .16 * math.exp(-((abs(t) - .75) / .42) ** 2) * (abs(t) < 1.8)
            P.append((x + (a * c - b * s_) * l, y + (a * s_ + b * c) * l))
        d.polygon(P, fill=f); m = '#E4E0B8'; spets = (x + c * l * .96, y + s_ * l * .96); d.line([(x, y), spets], fill=m, width=2)
        for q in range(1, 6):
            for z in (-1, 1): bx, by = x + c * l * q * .14, y + s_ * l * q * .14; w = v + z * .82; e = l * (.40 - q * .05); d.line([(bx, by), (bx + math.cos(w) * e, by + math.sin(w) * e)], fill=m, width=1)
    gren = [(330, 716), (322, 600), (296, 480), (304, 350), (280, 220), (300, 110)]; d.line(gren, fill='#6B4A32', width=7, joint='curve')
    for (x, y), l, v, f in (((324, 620), 190, -.35, '#5E7F4C'), ((312, 540), 200, 3.45, '#4B6E45'), ((298, 440), 196, -.62, '#6F9256'), ((302, 372), 178, 3.75, '#5E7F4C'), ((294, 290), 170, -.9, '#4B6E45'), ((284, 230), 150, 3.95, '#7C9C5E'), ((298, 124), 118, -1.35, '#6F9256')): lov(x, y, l, v, f)
    for x, y, v in ((306, 500, 1.35), (300, 330, 1.9)):   # frukterna på sitt ljusa skärmblad
        e = (x + math.cos(v) * 120, y + math.sin(v) * 120); d.line([(x, y), e], fill='#A9A768', width=3); d.polygon([(x + 6, y + 8), (x + 34, y + 60), (x + 18, y + 118), (x + 2, y + 60)], fill='#D5D09A')
        for a in range(4): d.ellipse((e[0] - 34 + a * 18, e[1] + 10 + 9 * (a % 2), e[0] - 18 + a * 18, e[1] + 26 + 9 * (a % 2)), fill='#8E9A56'); d.line([e, (e[0] - 26 + a * 18, e[1] + 14)], fill='#A9A768', width=2)
    im.save(f'{ut}/tavla2.png')

    im = Image.new('RGB', (600 * K, 760 * K)); d = Rit(im); r = random.Random(12); H_ = [(0, (38, 52, 96)), (.26, (104, 92, 132)), (.46, (222, 140, 108)), (.56, (250, 204, 140))]
    def ton(t):
        for (a, p), (b, q) in zip(H_, H_[1:]):
            if t <= b: k = (t - a) / (b - a); return tuple(int(u + (v - u) * k) for u, v in zip(p, q))
        return H_[-1][1]
    for y in range(760): t = y / 760; d.line((0, y, 600, y), fill=ton(t) if t < .56 else tuple(int(v * (.92 - (t - .56) * 1.2)) for v in ton(max(0, 1.12 - t))), width=2)
    d.ellipse((352, 340, 420, 408), fill=(255, 236, 190)); d.rectangle((0, 425, 600, 427), fill=(120, 84, 92))
    for i in range(60): y = 432 + i * 4.6; w = r.uniform(12, 60) * (1 - i / 90); x = 386 + r.uniform(-16, 16) * (1 + i / 20); d.line((x - w, y, x + w, y), fill=(255, 218, 160), width=1.4)
    for y0, hojd, f, n in ((426, 26, (92, 76, 104), 3), (440, 46, (54, 54, 86), 2), (474, 74, (24, 30, 56), 1)):   # öarna, rad för rad närmare
        x = -60 if n % 2 else 260
        for _ in range(n):
            b = r.randint(220, 400); P = [(x, y0)] + [(x + b * k / 40, y0 - hojd * math.sin(math.pi * k / 40) ** .6 * (.7 + .3 * r.random()) - (r.uniform(4, 20) if k % 2 and n < 3 else 0)) for k in range(1, 40)] + [(x + b, y0)]; d.polygon(P, fill=f); x += b + r.randint(20, 90)
    d.polygon([(150, 610), (232, 610), (216, 628), (164, 628)], fill=(20, 24, 44)); d.polygon([(190, 604), (190, 486), (240, 598)], fill=(250, 238, 214)); d.polygon([(184, 600), (184, 506), (152, 598)], fill=(236, 214, 190))
    im = ImageChops.multiply(im.filter(ImageFilter.GaussianBlur(1.1)), papper(600, 760, '#ffffff', 3)); im.save(f'{ut}/tavla3.png')

    im = Image.new('RGB', (600 * K, 760 * K)); d = Rit(im)
    for y in range(760): t = y / 760; d.line((0, y, 600, y), fill=tuple(int(p + (q - p) * t) for p, q in zip((26, 34, 74), (214, 150, 128))), width=2)
    for i in range(70): x, y = r.uniform(0, 600), r.uniform(0, 330); q = r.uniform(.6, 1.7); d.ellipse((x - q, y - q, x + q, y + q), fill=(236, 230, 214))
    m = Image.new('L', im.size, 0); q = Rit(m); q.ellipse((396, 90, 488, 182), fill=255); q.ellipse((374, 76, 466, 168), fill=0); im.paste((250, 238, 208), (0, 0), m)
    for k in range(3):   # taken, rad för rad närmare
        x = -30; f = ((112, 98, 138), (62, 62, 104), (24, 30, 58))[k]; y0 = 430 + k * 105
        while x < 600:
            w = r.randint(70, 130); y = y0 + r.uniform(-34, 34); d.rectangle((x, y, x + w, 760), fill=f); d.polygon([(x - 4, y), (x + w / 2, y - w * r.uniform(.3, .55)), (x + w + 4, y)], fill=tuple(int(v * .8) for v in f)); d.rectangle((x + w * .7, y - w * .34, x + w * .82, y), fill=f)
            if k:
                for u in range(int(x) + 14, int(x + w) - 18, 24):
                    for v in range(int(y) + 16, 760, 34):
                        if r.random() < .34: d.rectangle((u, v, u + 9, v + 15), fill=(250, 208, 130))
            x += w
    im.filter(ImageFilter.GaussianBlur(.8)).save(f'{ut}/tavla4.png')
    # Urtavlan: tolv månader
    im = Image.new('RGB', (1400 * K, 1400 * K), '#F4F0E4'); d = Rit(im)
    for i, t in enumerate(['jan', 'feb', 'mar', 'apr', 'maj', 'jun', 'jul', 'aug', 'sep', 'okt', 'nov', 'dec']):
        a = math.radians(i * 30 - 90); d.text((700 + 520 * math.cos(a), 700 + 520 * math.sin(a)), t, font=J(104), fill=INK, anchor='mm')
    for i in range(60):
        a = math.radians(i * 6); r1 = 655 if i % 5 else 630; d.line((700 + r1 * math.cos(a), 700 + r1 * math.sin(a), 700 + 680 * math.cos(a), 700 + 680 * math.sin(a)), fill=MA, width=5 if i % 5 else 12)
    d.ellipse((330, 330, 1070, 1070), outline=MA, width=4); im.save(f'{ut}/urtavla.png')

def fiskben(ut):
    """Fiskbensparkett som går ihop i kanterna: åtta stavbredder i fyrkant, stavarna är fyra bredder långa. Bara ljust och mörkt, färgen sätts i lib.py."""
    import numpy as np
    n, px = 4, 192; N = 2 * n * px; y, x = np.mgrid[0:N, 0:N]; i, j = x // px, y // px; k = (i - j) % (2 * n); lig = k < n
    a = np.where(lig, i - k, i) % (2 * n); b = np.where(lig, j, j - (2 * n - 1 - k)) % (2 * n); nr = (a * 16 + b + lig * 300).astype(int); slump = np.random.default_rng(3).random(700)
    langs = np.where(lig, (x - (i - k) * px), (y - (j - (2 * n - 1 - k)) * px)).astype('f'); tvars = np.where(lig, y % px, x % px).astype('f'); L = n * px
    rng = np.random.default_rng(5); g = rng.random((64, 700)); fibr = np.zeros((N, N), 'f')
    for f, st in ((3, .5), (9, .3), (22, .2)): t = tvars / px * f + slump[nr] * 60 + .35 * np.sin(langs / L * 5 + slump[nr] * 20); t0 = np.floor(t).astype(int) % 64; w = t - np.floor(t); w = w * w * (3 - 2 * w); fibr += st * (g[t0, nr] * (1 - w) + g[(t0 + 1) % 64, nr] * w)
    kant = np.minimum(np.minimum(tvars, px - 1 - tvars), np.minimum(langs, L - 1 - langs)); v = (.62 + .5 * slump[nr] * .8 + .26 * (fibr - .5)) * (1 - .62 * np.exp(-(kant / 2.2) ** 2))
    Image.fromarray(np.clip(v * 200, 0, 255).astype('uint8')).save(f'{ut}/fiskben.png')

if __name__ == '__main__':
    fiskben(sys.argv[1])
    rita(*sys.argv[1:4])

def mattor(ut):
    """Knutna mattor: medaljong, fält med rankor och tre bårder. Mönstret speglas åt båda hållen, som i en riktig matta."""
    import numpy as np
    FARG = {'rod': ('#5E1F1E', '#1C2740', '#B08A52', '#8E3A2C', '#D9C49A'), 'bla': ('#1F2D4C', '#5A2220', '#B3905A', '#3C5378', '#D8C8A4'), 'gron': ('#26402F', '#3A2A22', '#A98A50', '#4B6A4C', '#D5C69E')}
    for nr, (namn, (falt, bard, guld, ton, ljus)) in enumerate(FARG.items()):
        r = random.Random(12 + nr * 7); B, H = 1000, 660; im = Image.new('RGB', (B, H), falt); d = ImageDraw.Draw(im)   # en fjärdedel, som speglas
        def blom(x, y, s, n, f1, f2, f3):
            for i in range(n): a = i * 2 * math.pi / n; d.ellipse((x + math.cos(a) * s * .62 - s * .36, y + math.sin(a) * s * .62 - s * .36, x + math.cos(a) * s * .62 + s * .36, y + math.sin(a) * s * .62 + s * .36), fill=f1, outline=f3)
            d.ellipse((x - s * .42, y - s * .42, x + s * .42, y + s * .42), fill=f2, outline=f3); d.ellipse((x - s * .15, y - s * .15, x + s * .15, y + s * .15), fill=f3)
        def ranka(x, y, a, l, w):
            p = []
            for i in range(int(l / 6)): p.append((x, y)); x += math.cos(a) * 6; y += math.sin(a) * 6; a += w * .012
            d.line(p, fill=ton, width=5, joint='curve')
            for i in range(6, len(p), 11):
                q = p[i]; a2 = i * 1.3; d.ellipse((q[0] + math.cos(a2) * 12 - 8, q[1] + math.sin(a2) * 12 - 5, q[0] + math.cos(a2) * 12 + 8, q[1] + math.sin(a2) * 12 + 5), fill=(guld, ljus, ton)[i % 3])
        for i in range(26): ranka(r.uniform(180, B), r.uniform(180, H), r.uniform(0, 6.3), r.uniform(120, 340), r.choice((-1, 1)) * r.uniform(1, 3))
        for i in range(34): blom(r.uniform(190, B), r.uniform(190, H), r.uniform(15, 32), r.choice((6, 8)), r.choice((guld, ton, ljus, bard)), r.choice((bard, ljus, falt)), r.choice((falt, bard)))
        for k, f in ((1., guld), (.965, bard), (.80, ljus), (.785, ton), (.55, guld), (.53, falt), (.3, ljus), (.27, bard)):   # medaljongen
            p = [];
            for i in range(91): a = math.pi + i / 90 * math.pi / 2; q = 1 + .07 * math.cos(a * 16); p.append((B + math.cos(a) * 400 * k * q, H + math.sin(a) * 270 * k * q))
            d.polygon(p + [(B, H)], fill=f)
        for i in range(9): a = math.pi + (i + .5) / 9 * math.pi / 2; blom(B + math.cos(a) * 270, H + math.sin(a) * 182, 21, 8, guld, bard, ljus); blom(B + math.cos(a) * 170, H + math.sin(a) * 112, 14, 6, ljus, ton, falt)
        for u, w, f in ((0, 12, bard), (12, 5, ljus), (17, 20, guld), (37, 5, bard), (42, 96, bard), (138, 5, ljus), (143, 20, ton), (163, 5, bard), (168, 4, ljus)):   # bårderna
            d.rectangle((u, u, B, u + w), fill=f); d.rectangle((u, u, u + w, H), fill=f)
        for i in range(12): blom(90 + i * 84, 90, 30, 8, (ton, guld)[i % 2], ljus, bard); (blom(90, 90 + i * 84, 30, 8, (ton, guld)[i % 2], ljus, bard) if 90 + i * 84 < H + 30 else None)
        for i in range(12):
            for (x, y) in ((132 + i * 84, 90), (90, 132 + i * 84)): d.polygon([(x - 13, y), (x, y - 24), (x + 13, y), (x, y + 24)], fill=ljus, outline=ton)
        for i in range(60): x = 24 + i * 34; d.polygon([(x, 27), (x + 9, 20), (x + 18, 27), (x + 9, 34)], fill=bard); d.polygon([(27, x), (20, x + 9), (27, x + 18), (34, x + 9)], fill=bard); d.polygon([(x + 130, 153), (x + 139, 146), (x + 148, 153), (x + 139, 160)], fill=ljus); d.polygon([(153, x + 130), (146, x + 139), (153, x + 148), (160, x + 139)], fill=ljus)
        q = np.asarray(im.filter(ImageFilter.GaussianBlur(1.1)), 'f'); a = np.concatenate([q, q[:, ::-1]], 1); a = np.concatenate([a, a[::-1]], 0); g = np.random.default_rng(nr); h, b = a.shape[:2]
        rad = np.repeat(g.normal(1, .045, (h // 4 + 1, 1)), 4, 0)[:h, :, None]; slit = np.asarray(Image.fromarray((g.random((9, 13)) * 255).astype('u1')).resize((b, h), Image.BICUBIC), 'f')[..., None] / 255   # garnets skiftningar och slitna partier
        a = a * rad * g.normal(1, .07, (h, b, 1)); a = a + (a.mean(2, keepdims=True) * 1.12 - a) * (.12 + .3 * slit); Image.fromarray(np.clip(a, 0, 255).astype('u1')).save(f'{ut}/matta_{namn}.png')
if __name__ == '__main__' and len(sys.argv) > 2: mattor(sys.argv[1])
