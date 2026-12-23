"""python laga.py <mapp> <del> ...   Lagar prickar i <del>.hus efter bakningen.

Små ytor på inskannade föremål kan bli mindre än några bildpunkter i den bakade bilden. Då får de inget ljus, eller färg
från något helt annat som ligger bredvid i bilden, och syns som svarta, gröna eller vita prickar. En sådan yta får i stället
låna färgen från den närmaste stora ytan på samma föremål. Skriptet kan köras flera gånger på samma fil."""
import gzip, json, struct, sys
import numpy as np
from PIL import Image

LITEN, STOR = 32, 40      # bildpunkter: så små öar provas, och så stora måste de vara för att låna ut sin färg

def oar(antal, T):
    """Vilka trianglar som sitter ihop, som ett nummer per triangel."""
    far = list(range(antal))
    def rot(x):
        while far[x] != x: far[x] = far[far[x]]; x = far[x]
        return x
    for x, y, z in T.tolist(): r = rot(x); far[rot(y)] = r; far[rot(z)] = r
    return np.array([rot(x) for x in T[:, 0].tolist()])

def laga(mapp, namn):
    ra = gzip.decompress(open(f'{mapp}/{namn}.hus', 'rb').read()); n = struct.unpack('<I', ra[:4])[0]; bitar = json.loads(ra[4:4 + n]); buf = bytearray(ra[4 + n:])
    bild = np.asarray(Image.open(f'{mapp}/{namn}-stor.webp').convert('RGB')).astype(np.float32); W = bild.shape[0]; antal = 0
    def farg(uv): p = np.clip((uv * W).astype(int), 0, W - 1); return bild[W - 1 - p[..., 1], p[..., 0]]      # v räknas nedifrån
    for q in bitar:
        if 'u' not in q: continue
        Q = np.frombuffer(buf, '<u2', q['n'] * 3, q['p']).reshape(-1, 3); U = np.frombuffer(buf, '<u2', q['n'] * 2, q['u']).reshape(-1, 2).astype(np.float32) / 65535
        T = np.frombuffer(buf, '<u4' if q['i4'] else '<u2', q['t'], q['ix']).reshape(-1, 3); E = U[T]; a, b = E[:, 1] - E[:, 0], E[:, 2] - E[:, 0]; m = E.mean(1)
        yta = np.abs(a[:, 0] * b[:, 1] - a[:, 1] * b[:, 0]) / 2 * W * W; C = (Q[T] / 65535 * q['om']).mean(1); f = farg(m)
        o = oar(q['n'], T); hel = np.bincount(o, yta, q['n'])[o]
        plats, inv = np.unique(Q, axis=0, return_inverse=True); sak = oar(len(plats), inv.reshape(-1)[T]); ut = U.copy()
        for s in np.unique(sak[hel < LITEN]):
            med = np.nonzero(sak == s)[0]; bra = med[(hel[med] > STOR) & (yta[med] > 1)]; sma = med[hel[med] < LITEN]
            if not len(bra): continue
            for i in np.unique(o[sma]):
                t = sma[o[sma] == i]; mitt = C[t].mean(0); k = bra[np.argsort(((C[bra] - mitt) ** 2).sum(1))[:9]]; ref = np.median(f[k], 0)
                prov = np.concatenate([farg(m[t]), farg((E[t] * .7 + m[t][:, None] * .3).reshape(-1, 2))]); skillnad = np.abs(prov - ref).mean(1).max()
                if skillnad < 12 + .22 * ref.mean(): continue
                ut[np.unique(T[t])] = m[k[np.abs(f[k] - ref).sum(1).argmin()]]; antal += len(t)
        buf[q['u']:q['u'] + q['n'] * 4] = np.round(ut * 65535).astype('<u2').tobytes()
    open(f'{mapp}/{namn}.hus', 'wb').write(gzip.compress(ra[:4 + n] + bytes(buf), 9, mtime=0)); print(namn, 'lagade ytor', antal, flush=True)

if __name__ == '__main__':
    for d in sys.argv[2:]: laga(sys.argv[1], d)
