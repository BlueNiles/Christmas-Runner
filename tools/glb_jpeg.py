"""Re-encode every image in a GLB as JPEG (much smaller than PNG for baked colour maps).
Usage: python3 glb_jpeg.py in.glb out.glb [quality=85]"""
import sys, json, struct, io
from PIL import Image
inp, outp = sys.argv[1:3]; q = int(sys.argv[3]) if len(sys.argv) > 3 else 85
raw = open(inp, 'rb').read()
jl = struct.unpack_from('<I', raw, 12)[0]; gj = json.loads(raw[20:20+jl])
bl = struct.unpack_from('<I', raw, 20+jl)[0]; bin_ = raw[28+jl:28+jl+bl]
imgv = {im['bufferView']: im for im in gj.get('images', [])}
parts, off = [], 0
for i, v in enumerate(gj['bufferViews']):
    data = bin_[v.get('byteOffset', 0):v.get('byteOffset', 0)+v['byteLength']]
    if i in imgv:
        b = io.BytesIO(); Image.open(io.BytesIO(data)).convert('RGB').save(b, 'JPEG', quality=q); data = b.getvalue()
        imgv[i]['mimeType'] = 'image/jpeg'
    pad = (-off) % 4; parts.append(b'\0'*pad); off += pad
    v['byteOffset'] = off; v['byteLength'] = len(data); parts.append(data); off += len(data)
nb = b''.join(parts); nb += b'\0' * ((-len(nb)) % 4); gj['buffers'][0]['byteLength'] = len(nb)
js = json.dumps(gj, separators=(',', ':')).encode(); js += b' ' * ((-len(js)) % 4)
open(outp, 'wb').write(struct.pack('<III', 0x46546C67, 2, 28+len(js)+len(nb)) + struct.pack('<II', len(js), 0x4E4F534A) + js + struct.pack('<II', len(nb), 0x004E4942) + nb)
print(outp, (28+len(js)+len(nb))//1024, 'KB')
