#!/usr/bin/env python3
"""Builds Pluto, the ship's cat, as a 3D voxel model for "Bring Pluto home" (/cat/#ar).

Writes, from ONE voxel description below (so every version is the same cat):
  dist/cat/ar/pluto.glb          Android (Scene Viewer) and anything that reads glTF
  dist/cat/ar/pluto.usdz         iPhone / iPad (AR Quick Look)
  dist/cat/ar/pluto-voxels.json  the 3D preview on computers (dist/cat/ar/pluto-3d.js)
  dist/cat/ar/pluto-thumb.png    the picture inside the iPhone AR link

He sits, swishes his tail and blinks (a 4-second loop). Colors match the pixel cat on the site (dist/app.js).
Run: python3 scripts/make-pluto-3d.py   (no extra packages needed)
"""
import json, math, os, struct, zipfile, io

OUT = os.path.join(os.path.dirname(__file__), '..', 'dist', 'cat', 'ar')
UNIT = 0.025                      # one voxel = 2.5 cm, so he's about 37 cm tall: cat-sized on the floor
COL = {'o': '#7a808c', 'd': '#6b707c', 'w': '#f3f1ec', 'p': '#eaa2a8', 'e': '#141416'}

# ---------- the cat, built facing +x (front), y up, z across (0..5) ----------
vox = {}                          # (x, y, z) -> (group, color)
def box(x0, x1, y0, y1, z0, z1, c, g='body'):
    for x in range(x0, x1 + 1):
        for y in range(y0, y1 + 1):
            for z in range(z0, z1 + 1):
                vox[(x, y, z)] = (g, c)
def put(x, y, z, c, g='body'): vox[(x, y, z)] = (g, c)

box(0, 5, 0, 4, 0, 5, 'o')                         # haunches
box(4, 7, 0, 7, 1, 4, 'o')                         # chest and shoulders
box(7, 7, 1, 6, 2, 3, 'w')                         # white chest
box(5, 9, 8, 12, 0, 5, 'o')                        # head
for z in (1, 2, 3, 4): put(9, 8, z, 'w')           # white muzzle
for z in (1, 4): put(9, 9, z, 'w')
for z in (2, 3): put(9, 9, z, 'p')                 # nose
for z in (2, 3): put(9, 10, z, 'w'); put(9, 11, z, 'w')   # white blaze up the face
for z in (1, 4): put(8, 0, z, 'w'); put(7, 0, z, 'w')    # front paws
for zz in ((0, 1), (5, 4)):                        # ears: gray with a pink inside
    a, b = zz
    put(6, 13, a, 'o'); put(7, 13, a, 'o'); put(6, 13, b, 'o'); put(7, 13, b, 'p'); put(6, 14, a, 'o'); put(7, 14, a, 'o')
for (x, z) in ((1, 1), (2, 1), (2, 2), (3, 4), (4, 4), (1, 4)): put(x, 4, z, 'd')   # darker patches on his back
for (x, z) in ((6, 2), (6, 3), (7, 2)): put(x, 12, z, 'd')
TAIL = [(-1, 1, 3), (-2, 1, 3), (-2, 2, 3), (-3, 3, 3), (-3, 4, 3), (-3, 5, 3), (-2, 6, 3), (-2, 7, 3)]
for i, p in enumerate(TAIL): put(*p, 'd' if i >= len(TAIL) - 2 else 'o', g='tail')
EYES = [(10, 1), (10, 4)]                          # (y, z): thin dark plates just in front of the face at x = 10
TAIL_PIVOT = (-0.5, 1.5, 3.5)                      # where the tail meets the body
EYE_PIVOT = (10.0, 10.5, 3.0)

xs = [p[0] for p in vox]; CX = (min(xs) + max(xs) + 1) / 2; CZ = 3.0
def ex(p):                                         # build space -> export space: face points +Z (toward you), centered, in meters
    x, y, z = p
    return (-(z - CZ) * UNIT, y * UNIT, (x - CX) * UNIT)

DIRS = [((1, 0, 0), [(1, 0, 0), (1, 1, 0), (1, 1, 1), (1, 0, 1)]), ((-1, 0, 0), [(0, 0, 0), (0, 0, 1), (0, 1, 1), (0, 1, 0)]),
        ((0, 1, 0), [(0, 1, 0), (0, 1, 1), (1, 1, 1), (1, 1, 0)]), ((0, -1, 0), [(0, 0, 0), (1, 0, 0), (1, 0, 1), (0, 0, 1)]),
        ((0, 0, 1), [(0, 0, 1), (1, 0, 1), (1, 1, 1), (0, 1, 1)]), ((0, 0, -1), [(0, 0, 0), (0, 1, 0), (1, 1, 0), (1, 0, 0)])]

def faces(group):
    """Exposed faces of one group, by color: {color: [(normal, [4 corners in build space])]}"""
    out = {}
    for (x, y, z), (g, c) in vox.items():
        if g != group: continue
        for n, corners in DIRS:
            nb = vox.get((x + n[0], y + n[1], z + n[2]))
            if nb and nb[0] == group: continue
            out.setdefault(c, []).append((n, [(x + a, y + b, z + d) for a, b, d in corners]))
    return out

def eye_faces():
    out = []
    for (y, z) in EYES:
        x = 10.01
        out.append(((1, 0, 0), [(x, y, z), (x, y + 1, z), (x, y + 1, z + 1), (x, y, z + 1)]))
    return {'e': out}

GROUPS = {'body': (faces('body'), (0, 0, 0)), 'tail': (faces('tail'), TAIL_PIVOT), 'eyes': (eye_faces(), EYE_PIVOT)}

def mesh(fc, pivot):
    """-> {color: (positions, normals, indices)} in export space, relative to the group's pivot"""
    px, py, pz = ex(pivot); res = {}
    for c, fl in fc.items():
        P, N, I = [], [], []
        for n, quad in fl:
            nn = ex(n); nn = (nn[0] / UNIT, nn[1] / UNIT, nn[2] / UNIT)
            base = len(P)
            for q in quad:
                e = ex(q); P.append((e[0] - px, e[1] - py, e[2] - pz)); N.append(nn)
            I += [base, base + 1, base + 2, base, base + 2, base + 3]
        res[c] = (P, N, I)
    return res

MESHES = {g: mesh(fc, pv) for g, (fc, pv) in GROUPS.items()}
PIVOTS = {g: ex(pv) for g, (fc, pv) in GROUPS.items()}

def lin(hexc):                                    # sRGB hex -> linear rgb (glTF and USD colors are linear)
    v = [int(hexc[i:i + 2], 16) / 255 for i in (1, 3, 5)]
    return [round(c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4, 5) for c in v]

# ---------- the 4-second loop ----------
DUR = 4.0
TAIL_KEYS = [(0.0, 0), (0.5, 16), (1.0, 0), (1.5, -16), (2.0, 0), (2.5, 16), (3.0, 0), (3.5, -16), (4.0, 0)]   # degrees, side to side
BLINK_KEYS = [(0.0, 1), (2.9, 1), (3.0, 0.12), (3.12, 1), (4.0, 1)]                                              # eye height

def quat_z(deg):                                  # tail swish: around the forward axis (build x = export Z)
    a = math.radians(deg) / 2
    return (0.0, 0.0, math.sin(a), math.cos(a))

# ---------- glTF binary ----------
def write_glb(path):
    buf = bytearray(); views = []; acc = []
    def add(data, target=None):
        while len(buf) % 4: buf.append(0)
        off = len(buf); buf.extend(data); v = {'buffer': 0, 'byteOffset': off, 'byteLength': len(data)}
        if target: v['target'] = target
        views.append(v); return len(views) - 1
    def accessor(view, ctype, count, typ, mn=None, mx=None):
        a = {'bufferView': view, 'componentType': ctype, 'count': count, 'type': typ}
        if mn is not None: a['min'] = mn; a['max'] = mx
        acc.append(a); return len(acc) - 1
    mats, mat_ix = [], {}
    for c, hx in COL.items():
        mat_ix[c] = len(mats)
        mats.append({'name': f'fur-{c}', 'pbrMetallicRoughness': {'baseColorFactor': lin(hx) + [1], 'metallicFactor': 0, 'roughnessFactor': 0.9}})
    meshes, nodes = [], [{'name': 'Pluto', 'children': [1, 2, 3]}]
    for g in ('body', 'tail', 'eyes'):
        prims = []
        for c, (P, N, I) in MESHES[g].items():
            pv = add(struct.pack(f'<{len(P) * 3}f', *[v for p in P for v in p]), 34962)
            nv = add(struct.pack(f'<{len(N) * 3}f', *[v for n in N for v in n]), 34962)
            iv = add(struct.pack(f'<{len(I)}H', *I), 34963)
            mn = [min(p[k] for p in P) for k in range(3)]; mx = [max(p[k] for p in P) for k in range(3)]
            prims.append({'attributes': {'POSITION': accessor(pv, 5126, len(P), 'VEC3', mn, mx), 'NORMAL': accessor(nv, 5126, len(N), 'VEC3')},
                          'indices': accessor(iv, 5123, len(I), 'SCALAR'), 'material': mat_ix[c]})
        meshes.append({'name': g, 'primitives': prims})
        nodes.append({'name': g, 'mesh': len(meshes) - 1, 'translation': list(PIVOTS[g])})
    tt = [t for t, _ in TAIL_KEYS]; bt = [t for t, _ in BLINK_KEYS]
    ti = accessor(add(struct.pack(f'<{len(tt)}f', *tt)), 5126, len(tt), 'SCALAR', [tt[0]], [tt[-1]])
    to = accessor(add(struct.pack(f'<{len(tt) * 4}f', *[v for _, d in TAIL_KEYS for v in quat_z(d)])), 5126, len(tt), 'VEC4')
    bi = accessor(add(struct.pack(f'<{len(bt)}f', *bt)), 5126, len(bt), 'SCALAR', [bt[0]], [bt[-1]])
    bo = accessor(add(struct.pack(f'<{len(bt) * 3}f', *[v for _, s in BLINK_KEYS for v in (1, s, 1)])), 5126, len(bt), 'VEC3')
    anim = {'name': 'idle', 'samplers': [{'input': ti, 'output': to, 'interpolation': 'LINEAR'}, {'input': bi, 'output': bo, 'interpolation': 'LINEAR'}],
            'channels': [{'sampler': 0, 'target': {'node': 2, 'path': 'rotation'}}, {'sampler': 1, 'target': {'node': 3, 'path': 'scale'}}]}
    while len(buf) % 4: buf.append(0)
    gltf = {'asset': {'version': '2.0', 'generator': 'denizen-dismeigh make-pluto-3d.py', 'copyright': 'Pluto, the ship’s cat. Dismeigh.'},
            'scene': 0, 'scenes': [{'name': 'Pluto', 'nodes': [0]}], 'nodes': nodes, 'meshes': meshes, 'materials': mats,
            'accessors': acc, 'bufferViews': views, 'buffers': [{'byteLength': len(buf)}], 'animations': [anim]}
    js = json.dumps(gltf, separators=(',', ':')).encode()
    while len(js) % 4: js += b' '
    glb = struct.pack('<III', 0x46546C67, 2, 12 + 8 + len(js) + 8 + len(buf)) + struct.pack('<II', len(js), 0x4E4F534A) + js + struct.pack('<II', len(buf), 0x004E4942) + bytes(buf)
    open(path, 'wb').write(glb)

# ---------- USD (ASCII) packed as .usdz ----------
def f3(v): return f'({v[0]:.5f}, {v[1]:.5f}, {v[2]:.5f})'
def write_usdz(path):
    fps = 24; end = int(DUR * fps)
    L = ['#usda 1.0', '(', '    defaultPrim = "Pluto"', '    metersPerUnit = 1', '    upAxis = "Y"', f'    startTimeCode = 0', f'    endTimeCode = {end}', f'    timeCodesPerSecond = {fps}', ')', '',
         'def Xform "Pluto" (', '    assetInfo = {', '        string name = "Pluto"', '    }', '    kind = "component"', ')', '{', '    def Scope "Materials"', '    {']
    for c, hx in COL.items():
        r, g, b = lin(hx)
        L += [f'        def Material "fur_{c}"', '        {', f'            token outputs:surface.connect = </Pluto/Materials/fur_{c}/Surface.outputs:surface>',
              f'            def Shader "Surface"', '            {', '                uniform token info:id = "UsdPreviewSurface"',
              f'                color3f inputs:diffuseColor = ({r}, {g}, {b})', '                float inputs:roughness = 0.9', '                float inputs:metallic = 0',
              '                token outputs:surface', '            }', '        }']
    L += ['    }']
    for g in ('body', 'tail', 'eyes'):
        name = g.capitalize(); L += [f'    def Xform "{name}"', '    {', f'        double3 xformOp:translate = {f3(PIVOTS[g])}']
        if g == 'tail':
            L += ['        float xformOp:rotateZ.timeSamples = {'] + [f'            {int(round(t * fps))}: {d},' for t, d in TAIL_KEYS] + ['        }',
                  '        uniform token[] xformOpOrder = ["xformOp:translate", "xformOp:rotateZ"]']
        elif g == 'eyes':
            L += ['        float3 xformOp:scale.timeSamples = {'] + [f'            {int(round(t * fps))}: (1, {s}, 1),' for t, s in BLINK_KEYS] + ['        }',
                  '        uniform token[] xformOpOrder = ["xformOp:translate", "xformOp:scale"]']
        else:
            L += ['        uniform token[] xformOpOrder = ["xformOp:translate"]']
        for c, (P, N, I) in MESHES[g].items():
            counts = [4] * (len(P) // 4); idx = list(range(len(P)))
            L += [f'        def Mesh "{g}_{c}" (', '            prepend apiSchemas = ["MaterialBindingAPI"]', '        )', '        {',
                  f'            int[] faceVertexCounts = [{", ".join(map(str, counts))}]',
                  f'            int[] faceVertexIndices = [{", ".join(map(str, idx))}]',
                  f'            point3f[] points = [{", ".join(f3(p) for p in P)}]',
                  f'            normal3f[] normals = [{", ".join(f3(n) for n in N)}] (', '                interpolation = "faceVarying"', '            )',
                  '            uniform token subdivisionScheme = "none"', f'            rel material:binding = </Pluto/Materials/fur_{c}>', '        }']
        L += ['    }']
    L += ['}', '']
    usda = '\n'.join(L).encode()
    # usdz = an uncompressed zip whose files start on 64-byte boundaries (padding goes in the extra field)
    raw = io.BytesIO()
    with zipfile.ZipFile(raw, 'w', zipfile.ZIP_STORED) as z:
        name = 'pluto.usda'; zi = zipfile.ZipInfo(name, date_time=(2026, 12, 13, 0, 0, 0)); zi.compress_type = zipfile.ZIP_STORED
        head = 30 + len(name); pad = (64 - (head + 4) % 64) % 64
        zi.extra = struct.pack('<HH', 0x1986, pad) + b'\0' * pad
        z.writestr(zi, usda)
    open(path, 'wb').write(raw.getvalue())
    with zipfile.ZipFile(path) as z:            # check the alignment
        info = z.infolist()[0]; data_at = info.header_offset + 30 + len(info.filename) + len(info.extra)
        assert data_at % 64 == 0, data_at

# ---------- data for the in-browser 3D preview ----------
def write_json(path):
    v = [[x, y, z, c, {'body': 0, 'tail': 1}[g]] for (x, y, z), (g, c) in sorted(vox.items())]
    json.dump({'v': 1, 'unit': UNIT, 'colors': COL, 'voxels': v, 'eyes': EYES, 'tailPivot': TAIL_PIVOT, 'eyePivot': EYE_PIVOT,
               'tailKeys': TAIL_KEYS, 'blinkKeys': BLINK_KEYS, 'loop': DUR}, open(path, 'w'), separators=(',', ':'))

# ---------- a still picture (for the iPhone AR link), same drawing as the preview ----------
def write_thumb(path, size=480):
    from PIL import Image, ImageDraw
    S = 4; W = size * S; img = Image.new('RGBA', (W, W), (0, 0, 0, 0)); dr = ImageDraw.Draw(img)
    yaw = math.radians(35); pitch = math.radians(18); scale = W / 19
    light = (0.45, 0.8, 0.4)
    def rot(p):                                 # build space centered, then yaw around y, pitch around x
        x, y, z = p[0] - CX, p[1] - 7, p[2] - CZ
        x, z = x * math.cos(yaw) + z * math.sin(yaw), -x * math.sin(yaw) + z * math.cos(yaw)
        x, y = x * math.cos(pitch) + y * math.sin(pitch), y * math.cos(pitch) - x * math.sin(pitch)   # look down a little
        return x, y, z
    polys = []
    for g, (fc, pv) in GROUPS.items():
        for c, fl in fc.items():
            for n, quad in fl:
                pts = [rot(q) for q in quad]
                nx, ny, nz = rot((n[0] + CX, n[1] + 7, n[2] + CZ))
                if nx <= 0.001: continue          # viewer looks from +x after rotation
                shade = 0.62 + 0.38 * max(0, nx * 0.6 + ny * 0.5 + nz * 0.1)
                rgb = tuple(int(int(COL[c][i:i + 2], 16) * min(1, shade)) for i in (1, 3, 5))
                depth = sum(p[0] for p in pts) / 4
                polys.append((depth, [(W / 2 - p[2] * scale, W * 0.56 - p[1] * scale) for p in pts], rgb))
    xs2 = [p[0] for _, pts, _ in polys for p in pts]; ys2 = [p[1] for _, pts, _ in polys for p in pts]
    dx = W / 2 - (min(xs2) + max(xs2)) / 2; dy = W / 2 - (min(ys2) + max(ys2)) / 2
    polys = [(d, [(x + dx, y + dy) for x, y in pts], rgb) for d, pts, rgb in polys]
    for _, pts, rgb in sorted(polys, key=lambda t: t[0]):
        dr.polygon(pts, fill=rgb + (255,), outline=rgb + (255,))
    img = img.resize((size, size), Image.LANCZOS)
    bg = Image.new('RGBA', (size, size), (20, 17, 15, 255)); bg.alpha_composite(img); bg.convert('RGB').save(path)

if __name__ == '__main__':
    os.makedirs(OUT, exist_ok=True)
    write_glb(os.path.join(OUT, 'pluto.glb')); write_usdz(os.path.join(OUT, 'pluto.usdz'))
    write_json(os.path.join(OUT, 'pluto-voxels.json')); write_thumb(os.path.join(OUT, 'pluto-thumb.png'))
    for f in sorted(os.listdir(OUT)): print(f, os.path.getsize(os.path.join(OUT, f)), 'bytes')
