"""Repaint areas of a baked kart (cover brand logos with our own number + stripes).
Usage: python3 kart_repaint.py in.glb out.glb spec.json
spec: {"panels":[{"min":[x,y,z],"max":[x,y,z],"face":"+z|-z|+y|-x|+x",
                  "color":"#rrggbb","stripe":"#rrggbb","num":"4"|null}]}
Triangles whose centre lies in a panel's box and that face along its axis get the
panel's design, projected flat onto them (with a small margin in the texture)."""
import sys, json, io
import numpy as np, trimesh
from PIL import Image, ImageDraw, ImageFont
from scipy import ndimage

inp, outp, specp = sys.argv[1:4]
spec = json.load(open(specp))
mesh = trimesh.load(inp, force='mesh')
tex = mesh.visual.material.baseColorTexture.convert('RGB')
T = tex.size[0]
img = np.array(tex)
V, F, UV = mesh.vertices, mesh.faces, mesh.visual.uv
N = mesh.face_normals

def font(sz):
    for p in ['/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf']:
        try: return ImageFont.truetype(p, sz)
        except OSError: pass
    return ImageFont.load_default()

def design(color, stripe, num, w, h):
    S = 256; W, H = S, max(16, int(S * h / w))
    d = Image.new('RGB', (W, H), color); g = ImageDraw.Draw(d)
    g.rectangle([0, int(H*.18), W, int(H*.26)], fill=stripe)
    g.rectangle([0, int(H*.74), W, int(H*.82)], fill=stripe)
    if num:
        r = int(min(W, H) * .36); cx, cy = W // 2, H // 2
        g.ellipse([cx-r, cy-r, cx+r, cy+r], fill='#ffffff', outline=stripe, width=max(2, r//8))
        f = font(int(r * (1.3 if len(num) < 2 else 1.0)))
        g.text((cx, cy), num, fill='#111111', font=f, anchor='mm')
    return np.array(d)

AX = {'x': 0, 'y': 1, 'z': 2}
UVp = UV * [T, T]; UVp[:, 1] = T - UVp[:, 1]
CEN = V[F].mean(1)
total = 0
for p in spec['panels']:
    lo, hi = np.array(p['min']), np.array(p['max'])
    sgn = 1 if p['face'][0] == '+' else -1; ax = AX[p['face'][1]]
    if ax == 2: ua, va, flip = 0, 1, sgn < 0
    elif ax == 1: ua, va, flip = 0, 2, False
    else: ua, va, flip = 2, 1, sgn > 0
    w, h = hi[ua] - lo[ua], hi[va] - lo[va]
    D = design(p['color'], p.get('stripe', '#ffffff'), p.get('num'), w, h)
    sel = np.all((CEN >= lo) & (CEN <= hi), axis=1) & (np.abs(N[:, ax]) > p.get('minN', .45))  # simplified meshes flip some faces
    for fi in np.nonzero(sel)[0]:
        f = F[fi]; a, b, c = UVp[f]
        den = (b[1]-c[1])*(a[0]-c[0]) + (c[0]-b[0])*(a[1]-c[1])
        if abs(den) < 1e-9: continue
        # margin of ~1.5 texels around the triangle, so tiny triangles get their texels
        area2 = abs(den); edges = [np.linalg.norm(b-c), np.linalg.norm(c-a), np.linalg.norm(a-b)]
        tol = [1.5 * e / area2 for e in edges]
        x0, y0 = np.floor(np.minimum.reduce([a, b, c]) - 2).astype(int); x1, y1 = np.ceil(np.maximum.reduce([a, b, c]) + 2).astype(int)
        x0, y0 = max(x0, 0), max(y0, 0); x1, y1 = min(x1, T-1), min(y1, T-1)
        if x1 < x0 or y1 < y0: continue
        xs, ys = np.meshgrid(np.arange(x0, x1+1) + .5, np.arange(y0, y1+1) + .5)
        l1 = ((b[1]-c[1])*(xs-c[0]) + (c[0]-b[0])*(ys-c[1])) / den
        l2 = ((c[1]-a[1])*(xs-c[0]) + (a[0]-c[0])*(ys-c[1])) / den
        l3 = 1 - l1 - l2
        m = (l1 >= -tol[0]) & (l2 >= -tol[1]) & (l3 >= -tol[2])
        if not m.any(): continue
        P = l1[..., None]*V[f[0]] + l2[..., None]*V[f[1]] + l3[..., None]*V[f[2]]
        u = (P[..., ua] - lo[ua]) / w; v = (hi[va] - P[..., va]) / h
        if flip: u = 1 - u
        if ax == 1: v = 1 - v
        ui = np.clip((u * (D.shape[1]-1)).astype(int), 0, D.shape[1]-1)
        vi = np.clip((v * (D.shape[0]-1)).astype(int), 0, D.shape[0]-1)
        yy, xx = np.nonzero(m)
        img[yy + y0, xx + x0] = D[vi[m], ui[m]]
        total += int(m.sum())
print('repainted texels', total)

# put the new texture (JPEG) into a copy of the input GLB, everything else unchanged
import struct
raw = open(inp, 'rb').read()
jl = struct.unpack_from('<I', raw, 12)[0]; gj = json.loads(raw[20:20+jl])
bl = struct.unpack_from('<I', raw, 20+jl)[0]; bin_ = raw[28+jl:28+jl+bl]
buf = io.BytesIO(); Image.fromarray(img).save(buf, 'JPEG', quality=88); jpg = buf.getvalue()
iv = gj['images'][0]['bufferView']
views = gj['bufferViews']; parts = []; off = 0
for i, v in enumerate(views):
    data = jpg if i == iv else bin_[v.get('byteOffset', 0):v.get('byteOffset', 0)+v['byteLength']]
    pad = (-off) % 4; parts.append(b'\0'*pad); off += pad
    v['byteOffset'] = off; v['byteLength'] = len(data); parts.append(data); off += len(data)
gj['images'][0]['mimeType'] = 'image/jpeg'
nb = b''.join(parts); nb += b'\0' * ((-len(nb)) % 4); gj['buffers'][0]['byteLength'] = len(nb)
js = json.dumps(gj, separators=(',', ':')).encode(); js += b' ' * ((-len(js)) % 4)
out = struct.pack('<III', 0x46546C67, 2, 12+8+len(js)+8+len(nb)) + struct.pack('<II', len(js), 0x4E4F534A) + js + struct.pack('<II', len(nb), 0x004E4942) + nb
open(outp, 'wb').write(out)
print('wrote', outp, len(out)//1024, 'KB')
