"""Stand-in for Firebase used by the party tests: anonymous sign-up and a Realtime Database
REST API with live streams (Server-Sent Events). No security rules; those are tested on the
real project. Usage: python3 tests/mock_firebase.py [port=8099]"""
import json, sys, threading, time, uuid, queue
from http.server import ThreadingHTTPServer, BaseHTTPRequestHandler
from urllib.parse import urlparse

DATA = {}
LOCK = threading.Lock()
SUBS = []  # (path, queue)

def now_ms(): return int(time.time() * 1000)
def resolve(v):
    if isinstance(v, dict):
        if v.get('.sv') == 'timestamp': return now_ms()
        return {k: resolve(x) for k, x in v.items() if x is not None}
    return v
def keys(path): return [k for k in path.strip('/').split('/') if k]
def get_at(path):
    node = DATA
    for k in keys(path):
        if not isinstance(node, dict) or k not in node: return None
        node = node[k]
    return node
def prune(node):
    if isinstance(node, dict):
        for k in list(node):
            node[k] = prune(node[k])
            if node[k] is None or node[k] == {}: del node[k]
    return node
def set_at(path, value):
    global DATA
    ks = keys(path)
    if not ks: DATA = value if isinstance(value, dict) else {}; return
    node = DATA
    for k in ks[:-1]:
        if not isinstance(node.get(k), dict): node[k] = {}
        node = node[k]
    if value is None: node.pop(ks[-1], None)
    else: node[ks[-1]] = value
    prune(DATA)
def notify(path, data, kind):
    p = '/' + '/'.join(keys(path))
    for sp, q in list(SUBS):
        s = '/' + '/'.join(keys(sp))
        if p == s or p.startswith(s + '/'):
            rel = p[len(s):] or '/'
            q.put((kind, {'path': rel, 'data': data}))
        elif s.startswith(p + '/') or p == '/':
            q.put(('put', {'path': '/', 'data': get_at(sp)}))

class H(BaseHTTPRequestHandler):
    protocol_version = 'HTTP/1.1'
    def log_message(self, *a): pass
    def cors(self):
        self.send_header('Access-Control-Allow-Origin', '*')
        self.send_header('Access-Control-Allow-Headers', '*')
        self.send_header('Access-Control-Allow-Methods', 'GET,PUT,PATCH,POST,DELETE,OPTIONS')
    def reply(self, obj, code=200):
        b = json.dumps(obj).encode()
        self.send_response(code); self.cors(); self.send_header('Content-Type', 'application/json')
        self.send_header('Content-Length', str(len(b))); self.end_headers(); self.wfile.write(b)
    def body(self):
        n = int(self.headers.get('Content-Length') or 0)
        return json.loads(self.rfile.read(n) or b'null') if n else None
    def do_OPTIONS(self):
        self.send_response(204); self.cors(); self.send_header('Content-Length', '0'); self.end_headers()
    def dbpath(self):
        p = urlparse(self.path).path
        return p[len('/db'):].removesuffix('.json') if p.startswith('/db') else None
    def do_POST(self):
        p = urlparse(self.path).path
        self.body()
        if p == '/signUp':
            uid = uuid.uuid4().hex[:20]
            return self.reply({'localId': uid, 'idToken': 'tok-' + uid, 'refreshToken': 'ref-' + uid, 'expiresIn': '3600'})
        if p == '/token':
            return self.reply({'user_id': 'x', 'id_token': 'tok', 'refresh_token': 'ref', 'expires_in': '3600'})
        self.reply({'error': 'not found'}, 404)
    def do_GET(self):
        path = self.dbpath()
        if path is None: return self.reply({'error': 'not found'}, 404)
        if 'text/event-stream' in (self.headers.get('Accept') or ''):
            q = queue.Queue(); SUBS.append((path, q))
            self.send_response(200); self.cors(); self.send_header('Content-Type', 'text/event-stream')
            self.send_header('Cache-Control', 'no-cache'); self.end_headers()
            try:
                with LOCK: first = get_at(path)
                self.wfile.write(f"event: put\ndata: {json.dumps({'path': '/', 'data': first})}\n\n".encode()); self.wfile.flush()
                while True:
                    try: kind, msg = q.get(timeout=15)
                    except queue.Empty: kind, msg = 'keep-alive', None
                    self.wfile.write(f"event: {kind}\ndata: {json.dumps(msg)}\n\n".encode()); self.wfile.flush()
            except Exception: pass
            finally:
                if (path, q) in SUBS: SUBS.remove((path, q))
            return
        with LOCK: v = get_at(path)
        self.reply(v)
    def do_PUT(self):
        path = self.dbpath(); v = resolve(self.body())
        with LOCK: set_at(path, v); notify(path, v, 'put')
        self.reply(v)
    def do_PATCH(self):
        raw = self.body() or {}
        # like Firebase: a null in an update deletes that child
        path = self.dbpath(); v = {k: (None if x is None else resolve(x)) for k, x in raw.items()}
        with LOCK:
            for k, x in v.items(): set_at(path.rstrip('/') + '/' + k, x)
            notify(path, v, 'patch')
        self.reply(v)
    def do_DELETE(self):
        path = self.dbpath()
        with LOCK: set_at(path, None); notify(path, None, 'put')
        self.reply(None)

if __name__ == '__main__':
    port = int(sys.argv[1]) if len(sys.argv) > 1 else 8099
    ThreadingHTTPServer(('127.0.0.1', port), H).serve_forever()
