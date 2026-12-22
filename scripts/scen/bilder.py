# Papperen i huset: fakturor, protokoll, rapport och anslag. Allt är påhittat. Ritas med samma typsnitt som resten av Styrsam.
import os, random, sys
from PIL import Image, ImageDraw, ImageFont

def rita(ut, jost, brod):
    os.makedirs(ut, exist_ok=True)
    def J(s, v='Regular'):
        f = ImageFont.truetype(jost, s)
        try: f.set_variation_by_name(v)
        except Exception: pass
        return f
    INK, SV, LIN, MA = '#161B24', '#5b6470', '#c9c7bd', '#A8853F'
    def rader(d, x, y, b, n, h=26, seed=1, farg='#b9b8b0'):
        r = random.Random(seed)
        for i in range(n): d.rounded_rectangle((x, y + i * h, x + b * (r.uniform(.72, 1) if i < n - 1 else .45), y + i * h + 8), 4, fill=farg)
    def blad(b=840, h=1188, bg='#FBFAF6'):
        im = Image.new('RGB', (b, h), bg); return im, ImageDraw.Draw(im)
    # Den riktiga fakturan
    im, d = blad(); d.text((70, 70), 'Faktura', font=J(92, 'Light'), fill=INK); d.rectangle((70, 196, 770, 199), fill=MA)
    d.text((70, 226), 'Norrström Energi', font=J(44), fill=INK); rader(d, 70, 310, 300, 3); rader(d, 470, 310, 300, 3, seed=5)
    for i in range(4): d.rectangle((70, 470 + i * 74, 770, 472 + i * 74), fill=LIN); rader(d, 70, 498 + i * 74, 380, 1, seed=i); rader(d, 660, 498 + i * 74, 200, 1, seed=9 + i)
    d.text((70, 830), 'Att betala', font=J(40), fill=SV); d.text((70, 880), '16 220 kr', font=J(104), fill=INK); rader(d, 70, 1050, 420, 2, seed=3)
    im.save(f'{ut}/faktura.png')
    # Den falska
    im, d = blad(bg='#FBF4EC'); d.rectangle((0, 0, 840, 150), fill='#A53E2D'); d.text((70, 34), 'FAKTURA', font=J(72, 'Bold'), fill='#fff')
    d.text((70, 196), 'Fastighetsregistret', font=J(58), fill=INK); rader(d, 70, 300, 640, 4, seed=2)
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
    # Tavlor: huset i skymningen, två landskap i brandens färger
    def himmel(b, h, seed, a, z):
        im = Image.new('RGB', (b, h)); d = ImageDraw.Draw(im)
        for y in range(h):
            t = y / h; d.line((0, y, b, y), fill=tuple(int(p + (q - p) * t) for p, q in zip(a, z)))
        r = random.Random(seed)
        for k in range(3):   # hustaken, rad för rad närmare
            x = -20; f = (.95, .62, .36)[k]; y0 = h * (.62 + k * .1)
            while x < b:
                w = r.randint(b // 12, b // 7); y = int(y0 + r.uniform(-.06, .06) * h); c = (int(62 * f), int(66 * f), int(104 * f))
                d.rectangle((x, y, x + w, h), fill=c); d.polygon([(x, y), (x + w / 2, y - w * .32), (x + w, y)], fill=c)
                if k:
                    for u in range(x + 10, x + w - 14, 22):
                        for v in range(y + 14, h, 30):
                            if r.random() < .3: d.rectangle((u, v, u + 8, v + 13), fill=(247, 204, 126))
                x += w
        return im
    himmel(1200, 700, 3, (20, 28, 60), (232, 167, 114)).save(f'{ut}/tavla1.png')
    himmel(600, 760, 5, (40, 66, 60), (247, 204, 126)).save(f'{ut}/tavla2.png')
    himmel(600, 760, 9, (74, 43, 63), (237, 179, 126)).save(f'{ut}/tavla3.png')
    # Urtavlan: tolv månader
    im = Image.new('RGB', (1400, 1400), '#F4F0E4'); d = ImageDraw.Draw(im); import math
    for i, t in enumerate(['jan', 'feb', 'mar', 'apr', 'maj', 'jun', 'jul', 'aug', 'sep', 'okt', 'nov', 'dec']):
        a = math.radians(i * 30 - 90); d.text((700 + 520 * math.cos(a), 700 + 520 * math.sin(a)), t, font=J(104), fill=INK, anchor='mm')
    for i in range(60):
        a = math.radians(i * 6); r1 = 655 if i % 5 else 630; d.line((700 + r1 * math.cos(a), 700 + r1 * math.sin(a), 700 + 680 * math.cos(a), 700 + 680 * math.sin(a)), fill=MA, width=5 if i % 5 else 12)
    d.ellipse((330, 330, 1070, 1070), outline=MA, width=4); im.save(f'{ut}/urtavla.png')

if __name__ == '__main__': rita(*sys.argv[1:4])
