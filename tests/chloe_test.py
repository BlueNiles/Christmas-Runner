# Chloe: her grave stands in the yard of the house that leads into Day of the Dead; when playing
# as Perro he trots over, sits by her for a little while, then goes in and comes back out running.
import time, json, sys
from playwright.sync_api import sync_playwright
ok=True
def check(n,c,i=''):
    global ok; ok&=bool(c); print('PASS' if c else 'FAIL', n, i)
URL = sys.argv[1] if len(sys.argv) > 1 else 'http://127.0.0.1:8000/'
with sync_playwright() as p:
    b = p.chromium.launch(args=['--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'])
    pg = b.new_page(viewport={'width': 844, 'height': 390}); errs=[]; pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.goto(URL); pg.wait_for_function("window.__game && __game.model.status==='ready'", timeout=180000)
    pg.evaluate("__game.pick('Perro')"); pg.wait_for_function("__game.model.character==='Perro' && __game.model.status==='ready'", timeout=60000)
    pg.evaluate("__game.invincible = true; __game.start()"); pg.wait_for_function("__game.G.state==='playing'")
    pg.evaluate("__game.teleport(700, true)")
    pg.wait_for_function("__game.perroVisit.phase === 'toGrave'", timeout=60000)
    check("Perro heads for Chloe's grave", True, pg.evaluate("__game.perroVisit"))
    pg.screenshot(path='/tmp/visit0.png')
    pg.wait_for_function("__game.perroVisit.phase === 'sit'", timeout=20000)
    time.sleep(1.8)
    hr = pg.evaluate("__game.perroVisit"); c = pg.evaluate("__game.chloe")
    d = ((hr['px']-c['grave'][0])**2 + (hr['pz']-c['grave'][2])**2) ** 0.5
    check('he sits down beside her grave', hr['clip'] == 'Sit' and d < 2.0, (hr, round(d,2)))
    pg.screenshot(path='/tmp/visit1.png')
    t0 = time.time()
    pg.wait_for_function("__game.perroVisit.phase === 'toDoor'", timeout=20000)
    check('stays a little while', time.time() - t0 > 1.5, round(time.time()-t0+1.8, 1))
    pg.screenshot(path='/tmp/visit2.png')
    pg.wait_for_function("__game.perroVisit.phase === 'inside'", timeout=20000)
    check('then goes into the house', True)
    pg.wait_for_function("__game.G.state === 'playing' && __game.season.holiday === 'dead'", timeout=30000)
    time.sleep(1)
    check('and comes back out running into Day of the Dead', pg.evaluate("__game.G.state") == 'playing' and pg.evaluate("__game.G.speed") > 8, pg.evaluate("__game.G.speed"))
    pg.screenshot(path='/tmp/visit3.png')
    # not at other houses, and not for other runners
    pg.evaluate("__game.teleport(1500, true)")
    pg.wait_for_function("['toDoor','inside'].includes(__game.perroVisit.phase)", timeout=60000)
    check('no visit at the next house', pg.evaluate("__game.perroVisit.chloe") == False and pg.evaluate("__game.chloe") is None)
    check('no page errors', not errs, errs)
    b.close()
print('ALL PASSED' if ok else 'SOME FAILED')
