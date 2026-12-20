"""Step 2 of the train build: give the low-poly shape new UVs and bake the
colours of the full-detail Meshy model onto it.
Usage: python3 train_bake.py high.glb low.glb out.glb [tex=512]"""
import sys, io, json, struct
import numpy as np, trimesh, xatlas
from PIL import Image
from scipy.spatial import cKDTree
from scipy import ndimage

hi_p, lo_p, out_p = sys.argv[1:4]
T = int(sys.argv[4]) if len(sys.argv) > 4 else 512

hi = trimesh.load(hi_p, force='mesh')
img = hi.visual.material.baseColorTexture.convert('RGB')
tex = np.asarray(img).astype(np.float32)
H, W = tex.shape[:2]
tree = cKDTree(hi.triangles_center)
HT = hi.triangles; HUV = hi.visual.uv[hi.faces]

def sample(points):
    # Nearest detailed triangle, then the exact spot on it: interpolate its UVs and
    # read the original texture bilinearly, so the bake stays as sharp as the source.
    _, fi = tree.query(points, k=1)
    A, B, C = HT[fi, 0], HT[fi, 1], HT[fi, 2]
    v0, v1, v2 = B - A, C - A, points - A
    d00 = (v0*v0).sum(1); d01 = (v0*v1).sum(1); d11 = (v1*v1).sum(1)
    d20 = (v2*v0).sum(1); d21 = (v2*v1).sum(1)
    den = d00*d11 - d01*d01; den[np.abs(den) < 1e-20] = 1e-20
    v = (d11*d20 - d01*d21) / den; w = (d00*d21 - d01*d20) / den
    v = np.clip(v, 0, 1); w = np.clip(w, 0, 1); s_ = v + w
    over = s_ > 1; v[over] /= s_[over]; w[over] /= s_[over]; u = 1 - v - w
    uv = u[:, None]*HUV[fi, 0] + v[:, None]*HUV[fi, 1] + w[:, None]*HUV[fi, 2]
    x = (uv[:, 0] % 1) * W - 0.5; y = (1 - uv[:, 1] % 1) * H - 0.5
    x0 = np.floor(x).astype(int); y0 = np.floor(y).astype(int); fx = (x - x0)[:, None]; fy = (y - y0)[:, None]
    x0c, x1c = np.clip(x0, 0, W-1), np.clip(x0+1, 0, W-1); y0c, y1c = np.clip(y0, 0, H-1), np.clip(y0+1, 0, H-1)
    return (tex[y0c, x0c]*(1-fx)*(1-fy) + tex[y0c, x1c]*fx*(1-fy) + tex[y1c, x0c]*(1-fx)*fy + tex[y1c, x1c]*fx*fy)

lo = trimesh.load(lo_p, force='mesh', process=True)
V, F = lo.vertices.astype(np.float32), lo.faces.astype(np.uint32)
atlas = xatlas.Atlas(); atlas.add_mesh(V, F)
po = xatlas.PackOptions(); po.resolution = T; po.padding = 4; po.bilinear = True
atlas.generate(pack_options=po)
vmap, idx, uvs = atlas[0]

# Rasterise each triangle in UV space, recording the 3D point of every texel.
P = np.full((T, T, 3), np.nan, np.float32)
puv = uvs * T
for tri in idx:
    a, b, c = puv[tri]; A, B, C = V[vmap[tri]]
    x0, y0 = np.floor(np.minimum(np.minimum(a, b), c)).astype(int)
    x1, y1 = np.ceil(np.maximum(np.maximum(a, b), c)).astype(int)
    x0, y0 = max(x0, 0), max(y0, 0); x1, y1 = min(x1, T - 1), min(y1, T - 1)
    if x1 < x0 or y1 < y0: continue
    gx, gy = np.meshgrid(np.arange(x0, x1 + 1) + .5, np.arange(y0, y1 + 1) + .5)
    d = (b[1]-c[1])*(a[0]-c[0]) + (c[0]-b[0])*(a[1]-c[1])
    if abs(d) < 1e-12: continue
    l1 = ((b[1]-c[1])*(gx-c[0]) + (c[0]-b[0])*(gy-c[1])) / d
    l2 = ((c[1]-a[1])*(gx-c[0]) + (a[0]-c[0])*(gy-c[1])) / d
    l3 = 1 - l1 - l2
    m = (l1 > -0.02) & (l2 > -0.02) & (l3 > -0.02)
    if not m.any(): continue
    pts = l1[m, None]*A + l2[m, None]*B + l3[m, None]*C
    P[gy[m].astype(int), gx[m].astype(int)] = pts

filled = ~np.isnan(P[..., 0])
q = P[filled]
col = np.concatenate([sample(q[i:i+200000]) for i in range(0, len(q), 200000)])
out = np.zeros((T, T, 3), np.float32); out[filled] = col
# Pad charts outward so texture filtering never shows black seams.
_, (iy, ix) = ndimage.distance_transform_edt(~filled, return_indices=True)
out = out[iy, ix]
outimg = Image.fromarray(np.clip(out, 0, 255).astype(np.uint8)).transpose(Image.FLIP_TOP_BOTTOM)
jb = io.BytesIO(); outimg.save(jb, 'JPEG', quality=85); jpg = jb.getvalue()

# Creased normals: smooth across gentle bends, sharp at hard edges.
fn = lo.face_normals
vn = np.zeros((len(idx) * 3, 3), np.float32)
vf = [[] for _ in range(len(V))]
for fi, f in enumerate(F):
    for v in f: vf[v].append(fi)
cos = np.cos(np.radians(45))
# xatlas keeps triangle order, so output tri i == input face i.
for fi in range(len(F)):
    for k in range(3):
        v = F[fi][k]; nb = [g for g in vf[v] if fn[g] @ fn[fi] > cos]
        n = fn[nb].sum(0); vn[fi*3+k] = n / (np.linalg.norm(n) + 1e-9)
# Unshare vertices per corner (simple, ~9k verts per car).
pos = V[vmap[idx]].reshape(-1, 3)
uv = uvs[idx].reshape(-1, 2).astype(np.float32); uv[:, 1] = 1 - uv[:, 1]
ind = np.arange(len(pos), dtype=np.uint32)

def pad4(b): return b + b'\0' * (-len(b) % 4)
bins, views, accs = b'', [], []
def add(arr, comp, target=None, typ=5126, mm=False):
    global bins
    data = pad4(arr.tobytes()); off = len(bins); bins += data
    views.append({'buffer': 0, 'byteOffset': off, 'byteLength': arr.nbytes, **({'target': target} if target else {})})
    a = {'bufferView': len(views)-1, 'componentType': typ, 'count': len(arr), 'type': comp}
    if mm: a['min'] = arr.min(0).tolist(); a['max'] = arr.max(0).tolist()
    accs.append(a); return len(accs) - 1
ap = add(pos.astype(np.float32), 'VEC3', 34962, mm=True)
an = add(vn, 'VEC3', 34962); at = add(uv, 'VEC2', 34962)
ai = add(ind, 'SCALAR', 34963, typ=5125)
off = len(bins); bins += pad4(jpg); views.append({'buffer': 0, 'byteOffset': off, 'byteLength': len(jpg)})
gl = {'asset': {'version': '2.0', 'generator': 'train_bake.py'}, 'scene': 0, 'scenes': [{'nodes': [0]}],
      'nodes': [{'mesh': 0, 'name': 'Train'}],
      'meshes': [{'primitives': [{'attributes': {'POSITION': ap, 'NORMAL': an, 'TEXCOORD_0': at}, 'indices': ai, 'material': 0}]}],
      'materials': [{'name': 'TrainMat', 'pbrMetallicRoughness': {'baseColorTexture': {'index': 0}, 'metallicFactor': 0, 'roughnessFactor': 0.85}}],
      'textures': [{'source': 0, 'sampler': 0}], 'samplers': [{'magFilter': 9729, 'minFilter': 9987}],
      'images': [{'bufferView': len(views)-1, 'mimeType': 'image/jpeg'}],
      'accessors': accs, 'bufferViews': views, 'buffers': [{'byteLength': len(bins)}]}
js = pad4(json.dumps(gl).encode()).replace(b'\0', b' ')
with open(out_p, 'wb') as f:
    f.write(struct.pack('<III', 0x46546C67, 2, 12 + 8 + len(js) + 8 + len(bins)))
    f.write(struct.pack('<II', len(js), 0x4E4F534A)); f.write(js)
    f.write(struct.pack('<II', len(bins), 0x004E4942)); f.write(bins)
print(out_p, len(F), 'tris', round((12+16+len(js)+len(bins))/1024), 'KB')
