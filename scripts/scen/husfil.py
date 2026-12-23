"""Läser och skriver .hus-filerna, och packar dem för webben.

python husfil.py <mapp> <del> ...   packar <del>.hus

`baka.py` skriver punkterna rakt av. Här sparas i stället skillnaden mot punkten före, med låga och höga siffror var för sig.
Då blir filen ungefär hälften så stor, och inget går förlorat. Så ser den packade filen ut, allt inom gzip:
  4 byte  längden på beskrivningen, med den högsta biten satt
  4 byte  hur stort innehållet är uppackat
  beskrivningen (JSON), och sedan varje dels p, u, no, f och ix i den ordningen
`packaUpp` i hemsida/hus3d.ts läser formatet."""
import gzip, json, struct, sys
import numpy as np

PACKAD = 1 << 31

def _falt(bitar):
    for q in bitar:
        for namn, typ, k in (('p', '<u2', 3), ('u', '<u2', 2), ('no', 'u1', 3), ('f', 'u1', 3), ('ix', '<u4' if q.get('i4') else '<u2', 1)):
            if namn in q: yield q[namn], typ, k, q['t'] if namn == 'ix' else q['n']

def las(fil):
    """(beskrivningen, innehållet uppackat), vare sig filen är packad eller inte."""
    ra = gzip.decompress(open(fil, 'rb').read()); n = struct.unpack('<I', ra[:4])[0]
    if not n & PACKAD: return json.loads(ra[4:4 + n]), bytearray(ra[4 + n:])
    n ^= PACKAD; bitar = json.loads(ra[8:8 + n]); buf = bytearray(struct.unpack('<I', ra[4:8])[0]); i = 8 + n
    for plats, typ, k, antal in _falt(bitar):
        w = np.dtype(typ).itemsize; m = antal * k; a = np.frombuffer(ra, 'u1', m * w, i).reshape(w, m).T.copy().view(typ).reshape(k, antal); i += m * w
        buf[plats:plats + m * w] = np.cumsum(a, 1, dtype=typ).T.tobytes()
    return bitar, buf

def skriv(fil, bitar, buf):
    ut = []
    for plats, typ, k, antal in _falt(bitar):
        w = np.dtype(typ).itemsize; a = np.frombuffer(bytes(buf), typ, antal * k, plats).reshape(antal, k).T; d = np.diff(a, axis=1, prepend=np.zeros((k, 1), typ)).astype(typ)
        ut.append(np.frombuffer(d.tobytes(), 'u1').reshape(-1, w).T.tobytes())
    b = json.dumps(bitar, separators=(',', ':')).encode(); open(fil, 'wb').write(gzip.compress(struct.pack('<II', len(b) | PACKAD, len(buf)) + b + b''.join(ut), 9, mtime=0))

if __name__ == '__main__':
    for d in sys.argv[2:]:
        f = f'{sys.argv[1]}/{d}.hus'; bitar, buf = las(f); skriv(f, bitar, buf); b2, u2 = las(f)
        if b2 != bitar or u2 != buf: raise SystemExit(f'{d}: innehållet ändrades när filen packades')
        print(d, 'packad')
