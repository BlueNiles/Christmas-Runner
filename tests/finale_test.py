# Race home: run through the holidays to the family house; at the finish the runner jogs into
# the front yard where the whole family waits in their groups, Perro comes out to sit by
# Chloe's (glowing) grave, the result is recorded and the results show.
import subprocess, sys, time, os
from playwright.sync_api import sync_playwright
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
mock = subprocess.Popen([sys.executable, os.path.join(ROOT, 'tests', 'mock_firebase.py'), '8099'])
time.sleep(0.8)
ok = True
def check(name, cond, info=''):
    global ok; ok &= bool(cond); print('PASS' if cond else 'FAIL', name, info)
RUNNER = os.environ.get('FINALE_RUNNER', 'Abel')
try:
  with sync_playwright() as p:
    b = p.chromium.launch(args=['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'])
    errs = []
    ctx = b.new_context(viewport={'width': 430, 'height': 760}); pg = ctx.new_page(); pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.add_init_script("window.__rushTestBackend='http://127.0.0.1:8099'; localStorage.setItem('holidayRushPlayer', JSON.stringify({name:'Tia', family:null}))")
    pg.goto('http://127.0.0.1:8000/'); pg.wait_for_function("window.__game && __game.model.status==='ready'", timeout=120000)
    pg.evaluate(f"__game.pick('{RUNNER}')"); pg.wait_for_function(f"__game.model.character==='{RUNNER}' && __game.model.status==='ready'", timeout=120000)
    pg.click('#party-btn'); pg.click('#pt-make', force=True); pg.wait_for_function("__game.party.code", timeout=10000)
    time.sleep(1.5); pg.locator("[data-mode=timed]").dispatch_event("click"); pg.wait_for_function("__game.race.started", timeout=20000)
    home = pg.evaluate("__game.finale.home")
    check("the race home ends at the New Year's house", home == 4790, home)
    pg.evaluate(f"__game.invincible = true; __game.teleport({home - 160}, true)")
    pg.wait_for_function("__game.G.state === 'finale'", timeout=60000)
    shots = []
    for i in range(60):
        time.sleep(1.0)
        if i in (6, 16, 26, 36, 46): pg.screenshot(path=f'/tmp/fin_{i}.png'); shots.append(i)
    st = pg.evaluate("__game.finale")
    print(st)
    check('the family is in the yard', st['figures'] >= 10, st['figures'])
    check('Perro sits by Chloe', st['perro'] == 'sit' or RUNNER == 'Perro', st['perro'])
    check("Chloe's grave is there and glowing", st['chloe'] and st['glow'], st)
    check('the runner reached their spot', st['phase'] == 'stand', st['phase'])
    res = pg.evaluate("__game.testStandings()")
    me = [r for r in res if r['name'] == 'Tia']
    check('finished at home in the standings', me and me[0]['d'] == home and me[0]['done'], me)
    check('results show', pg.is_visible('#race-res'), '')
    check('no page errors', not errs, errs)
    # leaving puts everything back
    pg.evaluate("document.getElementById('rr-back').click()")
    time.sleep(1)
    st2 = pg.evaluate("__game.finale")
    check('leaving clears the yard', not st2['on'] and st2['figures'] == 0, st2)
    b.close()
finally:
    mock.terminate()
print('ALL PASSED' if ok else 'SOME FAILED')
