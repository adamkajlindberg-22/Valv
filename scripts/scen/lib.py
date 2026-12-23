# Byggklossar för huset på hemsidan: former, material och ljus i Blender (bpy). Mått i meter, framsidan mot -y.
import bpy, bmesh, math
from mathutils import Vector, Matrix, Euler

GRUPP = [None]          # den samling nya delar hamnar i, till exempel rummets namn
MAT = {}
MAPP = ['']              # var bilderna från bilder.py ligger

def rensa():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    MAT.clear(); bpy.ops.preferences.addon_enable(module='io_scene_gltf2')

def _skrap():
    """Samlingen där inskannade förlagor ligger. Den ritas aldrig."""
    c = bpy.data.collections.get('forlagor') or bpy.data.collections.new('forlagor'); return c

def grupp(namn):
    c = bpy.data.collections.get(namn)
    if not c:
        c = bpy.data.collections.new(namn); bpy.context.scene.collection.children.link(c)
    GRUPP[0] = c
    return c

def _lagg(ob, mat=None):
    for c in list(ob.users_collection): c.objects.unlink(ob)
    GRUPP[0].objects.link(ob)
    if mat is not None:
        ob.data.materials.clear(); ob.data.materials.append(mat)
    return ob

def rgb(h):
    h = h.lstrip('#'); v = [int(h[i:i+2], 16) / 255 for i in (0, 2, 4)]
    return tuple(x / 12.92 if x <= .04045 else ((x + .055) / 1.055) ** 2.4 for x in v) + (1,)

def mat(namn, farg='#ffffff', grov=.7, metall=0, ljus=0, sorts=None, skala=1., bump=.0, sheen=0):
    """Ett material. sorts: tra, puts, tyg, sten, parkett eller None."""
    if namn in MAT: return MAT[namn]
    m = bpy.data.materials.new(namn); m.use_nodes = True; MAT[namn] = m
    n = m.node_tree.nodes; l = m.node_tree.links; b = n['Principled BSDF']
    b.inputs['Base Color'].default_value = rgb(farg); b.inputs['Roughness'].default_value = grov; b.inputs['Metallic'].default_value = metall
    if ljus:
        b.inputs['Emission Color'].default_value = rgb(farg); b.inputs['Emission Strength'].default_value = ljus
    if sheen:
        b.inputs['Sheen Weight'].default_value = sheen; b.inputs['Sheen Roughness'].default_value = .4
    if sorts:
        tc = n.new('ShaderNodeTexCoord'); mp = n.new('ShaderNodeMapping'); l.new(tc.outputs['Object'], mp.inputs[0])
        ramp = n.new('ShaderNodeValToRGB'); c = rgb(farg)
        def tona(f): return tuple(min(1, x * f) for x in c[:3]) + (1,)
        if sorts == 'tra':
            mp.inputs['Scale'].default_value = (skala * 1.2, skala * 9, skala * 9)
            t = n.new('ShaderNodeTexNoise'); t.inputs['Scale'].default_value = 2.2; t.inputs['Detail'].default_value = 7; t.inputs['Distortion'].default_value = .6
            ramp.color_ramp.elements[0].position = .32; ramp.color_ramp.elements[1].position = .7
            ramp.color_ramp.elements[0].color = tona(.55); ramp.color_ramp.elements[1].color = tona(1.35)
            l.new(mp.outputs[0], t.inputs['Vector']); l.new(t.outputs['Fac'], ramp.inputs[0])
        elif sorts == 'parkett':
            mp.inputs['Rotation'].default_value = (0, 0, math.radians(90))
            t = n.new('ShaderNodeTexBrick'); t.inputs['Scale'].default_value = 1; t.inputs['Brick Width'].default_value = 1.1; t.inputs['Row Height'].default_value = .16
            t.inputs['Mortar Size'].default_value = .004; t.inputs['Color1'].default_value = tona(.72); t.inputs['Color2'].default_value = tona(1.22); t.inputs['Mortar'].default_value = tona(.25)
            l.new(mp.outputs[0], t.inputs['Vector']); l.new(t.outputs['Color'], b.inputs['Base Color']); ramp = None
        elif sorts == 'fiskben':
            mp.inputs['Rotation'].default_value = (0, 0, math.radians(45)); mp.inputs['Scale'].default_value = (skala, skala, skala); t = n.new('ShaderNodeTexImage'); t.image = bpy.data.images.load(MAPP[0] + '/fiskben.png', check_existing=True); t.image.colorspace_settings.name = 'Non-Color'
            x = n.new('ShaderNodeMix'); x.data_type = 'RGBA'; x.blend_type = 'MULTIPLY'; x.inputs[0].default_value = 1; x.inputs[7].default_value = tona(1.75); l.new(mp.outputs[0], t.inputs[0]); l.new(t.outputs[0], x.inputs[6]); l.new(x.outputs[2], b.inputs['Base Color']); ramp = None
        elif sorts == 'tapet':
            # Ton i ton: breda ränder och en liten ruter mitt i varannan
            def r(op, a, c=None, k=0.):
                q = n.new('ShaderNodeMath'); q.operation = op; l.new(a, q.inputs[0]); q.inputs[1].default_value = k
                if c is not None: l.new(c, q.inputs[1])
                return q.outputs[0]
            sx = n.new('ShaderNodeSeparateXYZ'); l.new(tc.outputs['Object'], sx.inputs[0]); u = r('MULTIPLY', r('ADD', sx.outputs[0], sx.outputs[1]), k=1 / .3); fu = r('FRACT', u); rand = r('LESS_THAN', fu, k=.5)
            du = r('ABSOLUTE', r('SUBTRACT', fu, k=.25)); fz = r('ABSOLUTE', r('SUBTRACT', r('FRACT', r('MULTIPLY', sx.outputs[2], k=1 / .24)), k=.5)); ruter = r('LESS_THAN', r('ADD', r('MULTIPLY', du, k=2.2), r('MULTIPLY', fz, k=1.)), k=.17); prick = r('LESS_THAN', r('ADD', r('MULTIPLY', du, k=2.2), fz), k=.07)
            v = r('ADD', r('ADD', r('MULTIPLY', rand, k=.13), r('MULTIPLY', ruter, k=.34)), r('MULTIPLY', prick, k=-.34)); ramp.color_ramp.elements[0].position = 0; ramp.color_ramp.elements[1].position = 1; ramp.color_ramp.elements[0].color = tona(.9); ramp.color_ramp.elements[1].color = tona(1.75); l.new(v, ramp.inputs[0]); t = None
        elif sorts == 'hallar':
            t = n.new('ShaderNodeTexBrick'); t.inputs['Scale'].default_value = skala; t.inputs['Brick Width'].default_value = .92; t.inputs['Row Height'].default_value = .62; t.inputs['Bias'].default_value = -.1
            t.inputs['Mortar Size'].default_value = .012; t.inputs['Color1'].default_value = tona(.8); t.inputs['Color2'].default_value = tona(1.16); t.inputs['Mortar'].default_value = tona(.32)
            l.new(mp.outputs[0], t.inputs['Vector']); l.new(t.outputs['Color'], b.inputs['Base Color']); ramp = None
        elif sorts == 'rutor':
            t = n.new('ShaderNodeTexChecker'); t.inputs['Scale'].default_value = skala; t.inputs['Color1'].default_value = c; t.inputs['Color2'].default_value = tona(.28)
            mp.inputs['Rotation'].default_value = (0, 0, math.radians(45)); mp.inputs['Location'].default_value = (0, 0, .013)
            l.new(mp.outputs[0], t.inputs['Vector']); l.new(t.outputs['Color'], b.inputs['Base Color']); ramp = None
        elif sorts == 'gatsten':
            t = n.new('ShaderNodeTexVoronoi'); t.feature = 'DISTANCE_TO_EDGE'; t.inputs['Scale'].default_value = skala
            ramp.color_ramp.elements[0].position = .0; ramp.color_ramp.elements[1].position = .12
            ramp.color_ramp.elements[0].color = tona(.35); ramp.color_ramp.elements[1].color = tona(1.)
            l.new(mp.outputs[0], t.inputs['Vector']); l.new(t.outputs['Distance'], ramp.inputs[0])
        else:
            t = n.new('ShaderNodeTexNoise'); t.inputs['Scale'].default_value = 3.5 * skala; t.inputs['Detail'].default_value = 9
            ramp.color_ramp.elements[0].color = tona(.82); ramp.color_ramp.elements[1].color = tona(1.12)
            l.new(mp.outputs[0], t.inputs['Vector']); l.new(t.outputs['Fac'], ramp.inputs[0])
        if sorts == 'papper': ramp.color_ramp.elements[0].color = tona(.95); ramp.color_ramp.elements[1].color = tona(1.02)
        if ramp: l.new(ramp.outputs[0], b.inputs['Base Color'])
        if bump and t:
            bu = n.new('ShaderNodeBump'); bu.inputs['Strength'].default_value = bump; bu.inputs['Distance'].default_value = .02
            ut = t.outputs.get('Fac') or t.outputs.get('Distance'); l.new(ut, bu.inputs['Height']); l.new(bu.outputs[0], b.inputs['Normal'])
    return m

def bildmat(namn, fil, grov=.75):
    if namn in MAT: return MAT[namn]
    m = bpy.data.materials.new(namn); m.use_nodes = True; MAT[namn] = m
    n = m.node_tree.nodes; l = m.node_tree.links; b = n['Principled BSDF']; b.inputs['Roughness'].default_value = grov
    t = n.new('ShaderNodeTexImage'); t.image = bpy.data.images.load(fil); u = n.new('ShaderNodeUVMap'); u.uv_map = 'bild'
    l.new(u.outputs[0], t.inputs[0]); l.new(t.outputs[0], b.inputs['Base Color'])
    return m

def fonstermat(namn, ljust):
    """Grannarnas fönster. uv-lagret 'bild' är platsen i rutan, och heltalet i u skiljer fönstren åt."""
    if namn in MAT: return MAT[namn]
    m = bpy.data.materials.new(namn); m.use_nodes = True; MAT[namn] = m; n = m.node_tree.nodes; l = m.node_tree.links; b = n['Principled BSDF']
    def nod(sort, op=None, **k):
        q = n.new('ShaderNode' + sort)
        if op: q.operation = op
        for i, v in k.items(): q.inputs[int(i[1:])].default_value = v
        return q
    def r(op, a, c=None, **k):
        q = nod('Math', op, **k); l.new(a, q.inputs[0])
        if c is not None: l.new(c, q.inputs[1])
        return q.outputs[0]
    uv = nod('UVMap'); uv.uv_map = 'bild'; sx = nod('SeparateXYZ'); l.new(uv.outputs[0], sx.inputs[0]); u = r('FRACT', sx.outputs[0]); nr = r('FLOOR', sx.outputs[0]); v = sx.outputs[1]
    wn = nod('TexWhiteNoise'); wn.noise_dimensions = '1D'; l.new(nr, wn.inputs['W']); slump = wn.outputs['Value']
    ramp = nod('ValToRGB'); e = ramp.color_ramp.elements
    if ljust:
        dx = r('SUBTRACT', u, _1=.5); dy = r('SUBTRACT', v, _1=.66); d = r('SQRT', r('ADD', r('MULTIPLY', dx, dx), r('MULTIPLY', r('MULTIPLY', dy, dy), _1=.45)))   # ljuset från en taklampa
        e[0].position = .02; e[0].color = rgb('#FFE9BE'); e[1].position = .62; e[1].color = rgb('#9A5A26'); q = e.new(.24); q.color = rgb('#F2B768'); l.new(d, ramp.inputs[0])
        kant = r('ABSOLUTE', dx); gard = r('GREATER_THAN', r('ADD', kant, r('MULTIPLY', slump, _1=.12)), _1=.40); veck = r('ADD', r('MULTIPLY', r('SINE', r('MULTIPLY', u, _1=90.)), _1=.14), _1=.52)
        styrka = nod('Mix'); styrka.data_type = 'FLOAT'; l.new(gard, styrka.inputs[0]); styrka.inputs[2].default_value = 1; l.new(veck, styrka.inputs[3]); st = r('MULTIPLY', styrka.outputs[0], r('ADD', r('MULTIPLY', slump, _1=1.1), _1=.55))
    else:
        e[0].color = rgb('#0B1122'); e[1].color = rgb('#33416E'); l.new(r('ADD', r('MULTIPLY', v, _1=.75), r('MULTIPLY', r('ADD', u, slump), _1=.16)), ramp.inputs[0]); st = r('ADD', r('MULTIPLY', slump, _1=.18), _1=.16)
    b.inputs['Base Color'].default_value = rgb('#141a2c'); b.inputs['Roughness'].default_value = .5; l.new(ramp.outputs[0], b.inputs['Emission Color']); l.new(st, b.inputs['Emission Strength'])
    return m

def _fas(ob, r, seg=2):
    if r > 0:
        m = ob.modifiers.new('fas', 'BEVEL'); m.width = r; m.segments = seg; m.limit_method = 'ANGLE'; m.angle_limit = math.radians(40)
    return ob

def mjuk(ob):
    for p in ob.data.polygons: p.use_smooth = True
    return ob

def _ny(namn, bm, m, plats=(0, 0, 0), rot=(0, 0, 0)):
    """Lägger in en form utan Blenders långsamma kommandon."""
    me = bpy.data.meshes.new(namn); bm.to_mesh(me); bm.free(); ob = bpy.data.objects.new(namn, me)
    ob.matrix_basis = Matrix.Translation(plats) @ Euler(rot).to_matrix().to_4x4(); GRUPP[0].objects.link(ob)
    if m is not None: me.materials.append(m)
    return ob

def lada(x, y, z, bx, by, bz, m, fas=.015, rot=(0, 0, 0), namn='lada', seg=2):
    """En låda. x, y är mitten och z är undersidan."""
    bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1); bmesh.ops.scale(bm, vec=(bx, by, bz), verts=bm.verts)
    r = min(fas, min(bx, by, bz) * .45)
    if r > 0: bmesh.ops.bevel(bm, geom=bm.edges[:], offset=r, segments=seg, affect='EDGES', profile=.5)
    return _ny(namn, bm, m, (x, y, z + bz / 2), rot)

def cyl(x, y, z, r, h, m, r2=None, sidor=32, fas=.006, rot=(0, 0, 0), namn='cyl'):
    bm = bmesh.new(); bmesh.ops.create_cone(bm, cap_ends=True, segments=sidor, radius1=r, radius2=r if r2 is None else r2, depth=h)
    f = min(fas, r * .4, h * .4)
    if f > 0 and (r2 is None or r2 > f * 2):
        k = [e for e in bm.edges if len(e.link_faces) == 2 and any(len(q.verts) > 4 for q in e.link_faces)]; bmesh.ops.bevel(bm, geom=k, offset=f, segments=1, affect='EDGES', profile=.5)
    for q in bm.faces: q.smooth = len(q.verts) <= 4
    return _ny(namn, bm, m, (x, y, z + h / 2), rot)

def klot(x, y, z, r, m, skala=(1, 1, 1), sidor=24, namn='klot'):
    bm = bmesh.new(); bmesh.ops.create_uvsphere(bm, u_segments=sidor, v_segments=max(4, sidor // 2), radius=r); bmesh.ops.scale(bm, vec=skala, verts=bm.verts)
    for q in bm.faces: q.smooth = True
    return _ny(namn, bm, m, (x, y, z))

def _rorbm(vag, r, slut, n=10):
    """Ett rör längs en rad punkter."""
    bm = bmesh.new(); ringar = []; N = len(vag); upp = Vector((0, 0, 1))
    for i, p in enumerate(vag):
        t = (vag[(i + 1) % N if slut else min(i + 1, N - 1)] - vag[(i - 1) % N if slut else max(i - 1, 0)]).normalized()
        a = t.cross(upp if abs(t.z) < .95 else Vector((1, 0, 0))).normalized(); b = t.cross(a)
        ringar.append([bm.verts.new(p + a * (r * math.cos(2 * math.pi * k / n)) + b * (r * math.sin(2 * math.pi * k / n))) for k in range(n)])
    for i in range(N if slut else N - 1):
        A, C = ringar[i], ringar[(i + 1) % N]
        for k in range(n): bm.faces.new((A[k], A[(k + 1) % n], C[(k + 1) % n], C[k])).smooth = True
    if not slut: bm.faces.new(ringar[0][::-1]); bm.faces.new(ringar[-1])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces); return bm

def ring(x, y, z, R, r, m, rot=(0, 0, 0), namn='ring', sidor=64):
    bm = bmesh.new(); V = []
    for i in range(sidor):
        a = 2 * math.pi * i / sidor; V.append([bm.verts.new(((R + r * math.cos(b)) * math.cos(a), (R + r * math.cos(b)) * math.sin(a), r * math.sin(b))) for b in (2 * math.pi * k / 10 for k in range(10))])
    for i in range(sidor):
        for k in range(10): bm.faces.new((V[i][k], V[(i + 1) % sidor][k], V[(i + 1) % sidor][(k + 1) % 10], V[i][(k + 1) % 10])).smooth = True
    return _ny(namn, bm, m, (x, y, z), rot)

def svarv(x, y, z, profil, m, sidor=40, namn='svarv'):
    """En svarvad form: profilen är (radie, höjd) nerifrån och upp."""
    v = []; f = []
    for (r, h) in profil:
        for i in range(sidor):
            a = 2 * math.pi * i / sidor; v.append((r * math.cos(a), r * math.sin(a), h))
    for k in range(len(profil) - 1):
        for i in range(sidor):
            j = (i + 1) % sidor; f.append((k * sidor + i, k * sidor + j, (k + 1) * sidor + j, (k + 1) * sidor + i))
    me = bpy.data.meshes.new(namn); me.from_pydata(v, [], f); me.update(); ob = bpy.data.objects.new(namn, me); ob.location = (x, y, z)
    bpy.context.scene.collection.objects.link(ob); mjuk(ob)
    e = ob.modifiers.new('kant', 'EDGE_SPLIT'); e.split_angle = math.radians(40)
    return _lagg(ob, m)

def ror(punkter, r, m, namn='ror', slut=False, upplosning=8, sidor=10):
    P = [Vector(p) for p in punkter]; N = len(P); vag = []
    for i in range(N if slut else N - 1):
        p0, p1, p2, p3 = (P[(i + k) % N] if slut else P[max(0, min(N - 1, i + k))] for k in (-1, 0, 1, 2))
        for u in range(upplosning):
            t = u / upplosning; vag.append(.5 * (2 * p1 + (p2 - p0) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t * t + (3 * p1 - p0 - 3 * p2 + p3) * t ** 3))
    if not slut: vag.append(P[-1])
    return _ny(namn, _rorbm(vag, r, slut, sidor), m)

def yta(punkter, m, uv=None, namn='yta'):
    """En platt yta av fyra hörn, med bildens uv om materialet har en bild."""
    me = bpy.data.meshes.new(namn); me.from_pydata(punkter, [], [tuple(range(len(punkter)))]); me.update()
    if uv is not None:
        lag = me.uv_layers.new(name='bild')
        for i, q in enumerate(uv): lag.data[i].uv = q
    ob = bpy.data.objects.new(namn, me); bpy.context.scene.collection.objects.link(ob); return _lagg(ob, m)

def ark(x, y, z, b, h, m, vrid=0, tjock=.004, namn='ark', kant=None):
    """Ett papper som ligger: bilden vänd mot den som tittar framifrån."""
    c, s = math.cos(vrid), math.sin(vrid)
    def p(u, v): return (x + u * c - v * s, y + u * s + v * c, z + tjock)
    ob = yta([p(-b/2, -h/2), p(b/2, -h/2), p(b/2, h/2), p(-b/2, h/2)], m, [(0, 0), (1, 0), (1, 1), (0, 1)], namn)
    so = ob.modifiers.new('tjock', 'SOLIDIFY'); so.thickness = tjock; so.offset = -1
    return ob

def tavla(x, y, z, b, h, bild, ram, djup=.04, kant=.05):
    """En inramad tavla på väggen bakom, med nederkanten på z."""
    lada(x, y - djup / 2, z, b + kant * 2, djup, h + kant * 2, ram, .01)
    yta([(x - b/2, y - djup - .002, z + kant), (x + b/2, y - djup - .002, z + kant), (x + b/2, y - djup - .002, z + kant + h), (x - b/2, y - djup - .002, z + kant + h)], bild, [(0, 0), (1, 0), (1, 1), (0, 1)])

def lampa(namn, x, y, z, watt, farg='#FFC98A', r=.08, spot=None, mot=None, blandning=.6, area=None):
    if area:
        d = bpy.data.lights.new(namn, 'AREA'); d.shape = 'RECTANGLE'; d.size, d.size_y = area
    elif spot:
        d = bpy.data.lights.new(namn, 'SPOT'); d.spot_size = math.radians(spot); d.spot_blend = blandning; d.shadow_soft_size = r
    else:
        d = bpy.data.lights.new(namn, 'POINT'); d.shadow_soft_size = r
    d.energy = watt; d.color = rgb(farg)[:3]
    ob = bpy.data.objects.new(namn, d); ob.location = (x, y, z)
    if mot is not None: ob.rotation_euler = (Vector(mot) - Vector((x, y, z))).to_track_quat('-Z', 'Y').to_euler()
    GRUPP[0].objects.link(ob); return ob

def kamera(pos, mot, lins=50, dof=None, bl=2.8):
    c = bpy.data.cameras.new('kam'); c.lens = lins; o = bpy.data.objects.new('kam', c); o.location = pos
    o.rotation_euler = (Vector(mot) - Vector(pos)).to_track_quat('-Z', 'Y').to_euler(); bpy.context.scene.collection.objects.link(o)
    if dof: c.dof.use_dof = True; c.dof.focus_distance = dof; c.dof.aperture_fstop = bl
    bpy.context.scene.camera = o; return o

def lov(punkter, m, namn='lov'):
    """Många små blad i en enda form. punkter: (x, y, z, storlek, riktning)."""
    v = []; f = []; mi = []
    for i, (x, y, z, s, n, k) in enumerate(punkter):
        a = n.cross(Vector((.31, .17, 1))).normalized(); b = n.cross(a); w = math.cos(k), math.sin(k); a, b = a * w[0] + b * w[1], b * w[0] - a * w[1]; p = Vector((x, y, z))
        v += [p - a * s, p - b * s * .52 + n * s * .16, p + a * s, p + b * s * .52 + n * s * .16]; f.append((i * 4, i * 4 + 1, i * 4 + 2, i * 4 + 3)); mi.append(i % len(m))
    me = bpy.data.meshes.new(namn); me.from_pydata(v, [], f); [me.materials.append(q) for q in m]; me.polygons.foreach_set('material_index', mi); me.update()
    ob = bpy.data.objects.new(namn, me); GRUPP[0].objects.link(ob); return ob

def krona(r, x, y, z, rx, rz, antal, storlek, farger, knolig=.16):
    """En lövkrona: en mörk kärna och blad i ett ojämnt skal runt den."""
    klot(x, y, z, 1, farger[-1], skala=(rx * .8, rx * .8, rz * .8), sidor=20, namn='karna'); P = []; bul = [(Vector((r.gauss(0, 1), r.gauss(0, 1), r.gauss(0, 1))).normalized(), r.uniform(.5, 1)) for _ in range(16)]
    for i in range(antal):
        d = Vector((r.gauss(0, 1), r.gauss(0, 1), r.gauss(0, 1))).normalized(); u = 1 + knolig * (sum(k * max(0, d.dot(q)) ** 7 for q, k in bul) - .45) - r.random() ** 2 * .24
        n = (d + Vector((r.gauss(0, 1), r.gauss(0, 1), r.gauss(0, 1))) * .42).normalized(); P.append((x + d.x * rx * u, y + d.y * rx * u, z + d.z * rz * u, storlek * r.uniform(.7, 1.25), n, r.uniform(0, 6.28)))
    return lov(P, farger[:-1])
