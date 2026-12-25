# Timed races: nobody stops at the family house; you run straight past it, the season changes
# and the welcome card still shows. (Last one standing and solo runs still go into the house.)
import subprocess, sys, time, os
from playwright.sync_api import sync_playwright
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
mock = subprocess.Popen([sys.executable, os.path.join(ROOT, 'tests', 'mock_firebase.py'), '8099'])
time.sleep(0.8)
ok = True
def check(name, cond, info=''):
    global ok; ok &= bool(cond); print('PASS' if cond else 'FAIL', name, info)
try:
  with sync_playwright() as p:
    b = p.chromium.launch(args=['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'])
    errs = []
    ctx = b.new_context(viewport={'width': 390, 'height': 760}); pg = ctx.new_page(); pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.add_init_script("window.__rushTestBackend='http://127.0.0.1:8099'; localStorage.setItem('holidayRushPlayer', JSON.stringify({name:'Tia', family:null}))")
    pg.goto('http://127.0.0.1:8000/'); pg.wait_for_function("window.__game && __game.model.status==='ready'", timeout=120000)
    pg.evaluate("__game.testRaceSecs(60)")
    pg.click('#party-btn'); pg.click('#pt-make', force=True); pg.wait_for_function("__game.party.code", timeout=10000)
    time.sleep(1.5); pg.locator("[data-mode=timed]").dispatch_event("click"); pg.wait_for_function("__game.race.started", timeout=20000)
    pg.evaluate("__game.invincible = true; __game.teleport(640)")
    time.sleep(1.5)
    zone = pg.evaluate("__game.obstacles.filter((o) => -o.zMin > 690 && -o.zMax < 842).length")
    check('obstacles keep coming past the house in a race (no empty stretch)', zone >= 2, zone)
    pg.evaluate("__game.teleport(700, true)")
    states = set(); speeds = []
    for _ in range(60):
        time.sleep(0.25); st = pg.evaluate("[__game.G.state, __game.G.speed, -__game.G.pz, __game.season.holiday]"); states.add(st[0]); speeds.append(st[1])
        if st[2] > 860: break
    check('runs straight past the house in a timed race', 'house' not in states and st[2] > 860, (states, round(st[2])))
    check('never slows down going past (speed only climbs)', all(b2 >= a - 0.01 for a, b2 in zip(speeds, speeds[1:])), [round(x, 1) for x in speeds[::4]])
    check('the season changes to Day of the Dead and the card shows', st[3] == 'dead' and 'Day of the Dead' in pg.inner_text('#holiday-card'), (st[3], pg.inner_text('#holiday-card').replace('\n', ' ')))
    check('no page errors', not errs, errs)
    b.close()
finally:
    mock.terminate()
print('ALL PASSED' if ok else 'SOME FAILED')
