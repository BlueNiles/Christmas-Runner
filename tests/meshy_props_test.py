# New Year's and Powwow: the Meshy trains and barriers load and show up in their holidays.
import sys, time, os
from playwright.sync_api import sync_playwright
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = sys.argv[1] if len(sys.argv) > 1 else '/tmp'
ok = True
def check(name, cond, info=''):
    global ok; ok &= bool(cond); print('PASS' if cond else 'FAIL', name, info, flush=True)
with sync_playwright() as p:
    b = p.chromium.launch(args=['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'])
    errs = []
    pg = b.new_page(viewport={'width': 600, 'height': 760}); pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.add_init_script("localStorage.setItem('holidayRushPlayer', JSON.stringify({name:'Tia', family:null}))")
    pg.goto('http://127.0.0.1:8000/'); pg.wait_for_function("window.__game && __game.model.status==='ready'", timeout=120000)
    pg.add_style_tag(content='#paused{display:none!important}')
    pg.evaluate("__game.invincible = true; __game.start()"); pg.wait_for_function("__game.G.state === 'playing'")
    time.sleep(3)
    names = pg.evaluate("(() => { const s = new Set(); __game.debugScene?.traverse?.((o) => o.name && s.add(o.name)); return [...s]; })()")
    for theme, d in [('powwow', 2780), ('newyear', 4380)]:
        pg.evaluate(f"__game.teleport({d}, true)"); time.sleep(1.5)
        hol = pg.evaluate("__game.season.holiday")
        check(f'{theme}: in the right holiday', hol == theme, hol)
        pg.evaluate("__game.pause()")
        pg.evaluate("__game.testSpawn('low', 0, 8); __game.testSpawn('high', 2, 8); __game.testSpawn('moving', 1, 16); __game.testSpawn('train', 0, 34)")
        info = pg.evaluate("""__game.obstacles.filter(o => o.theme).slice(-4).map(o => [o.type, o.theme, o.train ? (o.mesh.userData.cars || null) : !!o.mesh.userData.fancy && o.mesh.userData.fancy.visible])""")
        print(theme, info)
        barriers = [i for i in info if i[0] in ('low', 'high')]
        trains = [i for i in info if i[0] in ('moving', 'train')]
        check(f'{theme}: barriers use the Meshy models', len(barriers) == 2 and all(i[2] is True for i in barriers), barriers)
        check(f'{theme}: trains use the Meshy cars', len(trains) == 2 and all(i[2] for i in trains), trains)
        pg.evaluate("__game.testCamera = [0, 1.6, -2.5, 0, 1.3, -8]"); pg.evaluate("__game.resume()"); time.sleep(0.05); pg.evaluate("__game.pause()"); time.sleep(0.4)
        pg.screenshot(path=f'{OUT}/meshy_{theme}_barriers.png')
        pg.evaluate("__game.testCamera = null"); pg.evaluate("__game.resume()"); time.sleep(0.05); pg.evaluate("__game.pause()")
        time.sleep(0.5); pg.screenshot(path=f'{OUT}/meshy_{theme}.png')
        pg.evaluate("__game.testCamera = [-5.5, 2.2, -3, 1.5, 1.4, -10]"); pg.evaluate("__game.resume()"); time.sleep(0.12); pg.evaluate("__game.pause()"); time.sleep(0.4)
        pg.screenshot(path=f'{OUT}/meshy_{theme}_close.png')
        pg.evaluate("__game.testCamera = [5.5, 2.6, -12, -1, 1.8, -22]"); pg.evaluate("__game.resume()"); time.sleep(0.12); pg.evaluate("__game.pause()"); time.sleep(0.4)
        pg.screenshot(path=f'{OUT}/meshy_{theme}_train.png')
        pg.evaluate("__game.testCamera = null"); pg.evaluate("__game.resume()")
    check('no page errors', not errs, errs[:3])
    b.close()
print('ALL PASS' if ok else 'SOME FAILED'); sys.exit(0 if ok else 1)
