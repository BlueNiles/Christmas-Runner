# Home-screen app: the manifest is valid, and after one visit the game loads and runs offline.
import json, time
from playwright.sync_api import sync_playwright
ok = True
def check(name, cond, info=''):
    global ok; ok &= bool(cond); print('PASS' if cond else 'FAIL', name, info)
with sync_playwright() as p:
    b = p.chromium.launch(args=['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'])
    ctx = b.new_context(viewport={'width': 390, 'height': 844}); pg = ctx.new_page(); errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.goto('http://127.0.0.1:8000/'); pg.wait_for_function("window.__game && __game.model.status==='ready'", timeout=120000)
    man = pg.evaluate("fetch('manifest.webmanifest').then(r=>r.json())")
    icons = pg.evaluate("Promise.all(%s.map(i=>fetch(i.src).then(r=>r.ok)))" % json.dumps(man['icons']))
    check('manifest and icons load', man['name'] == 'Holiday Rush' and all(icons), icons)
    pg.evaluate("navigator.serviceWorker.register('sw.js')")
    pg.wait_for_function("navigator.serviceWorker.controller || navigator.serviceWorker.ready.then(()=>true)", timeout=120000)
    n = pg.evaluate("(async()=>{await navigator.serviceWorker.ready; const ks=await caches.keys(); const c=await caches.open(ks[0]); return (await c.keys()).length})()")
    check('every game file is stored for offline', n >= 47, n)
    ctx.set_offline(True)
    pg.reload(); pg.wait_for_function("window.__game && __game.model.status==='ready'", timeout=120000)
    pg.evaluate("__game.invincible = true; __game.start()"); pg.wait_for_function("__game.G.state==='playing'")
    pg.evaluate("__game.teleport(2300, true)"); time.sleep(3)
    s = pg.evaluate("__game.trains")
    check('the game loads and runs with no network', pg.evaluate("__game.G.state") == 'playing', s if isinstance(s, (int, str)) else '')
    pg.evaluate("__game.pause(); __game.quitToMenu()"); time.sleep(0.5); pg.click("#scores-btn"); time.sleep(1.5)
    check('high scores say offline politely', "reach" in pg.inner_text('#sc-status').lower(), pg.inner_text('#sc-status'))
    check('no page errors', not errs, errs)
    b.close()
print('ALL PASSED' if ok else 'SOME FAILED')
