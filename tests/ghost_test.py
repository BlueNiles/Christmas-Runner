# Ghost runners: in a race each phone shows the other racers, see-through, where they really are.
import subprocess, sys, time, os
from playwright.sync_api import sync_playwright
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
mock = subprocess.Popen([sys.executable, os.path.join(ROOT, 'tests', 'mock_firebase.py'), '8099']); time.sleep(0.8)
ok = True
def check(name, cond, info=''):
    global ok; ok &= bool(cond); print('PASS' if cond else 'FAIL', name, info)
try:
  with sync_playwright() as p:
    b = p.chromium.launch(args=['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'])
    errs = []
    def phone(name, runner, url='http://127.0.0.1:8000/'):
        pg = b.new_context(viewport={'width': 390, 'height': 760}).new_page(); pg.on('pageerror', lambda e: errs.append(f'{name}: {e}'))
        pg.add_init_script("window.__rushTestBackend='http://127.0.0.1:8099';"
                           f"localStorage.setItem('holidayRushPlayer', JSON.stringify({{name:'{name}', family:null}})); localStorage.setItem('holidayRushCharacter', '{runner}')")
        pg.goto(url); pg.wait_for_function("window.__game && __game.model.status==='ready'", timeout=120000)
        pg.evaluate("__game.testRaceSecs(25)")
        return pg
    A = phone('Grandma', 'Hoka')
    A.click('#party-btn'); A.click('#pt-make', force=True); A.wait_for_function("__game.party.code", timeout=10000)
    code = A.evaluate("__game.party.code")
    B = phone('Rosa', 'Miles', f'http://127.0.0.1:8000/?room={code}'); B.wait_for_function("__game.party.players === 2", timeout=15000)
    C = phone('Joe', 'Perro', f'http://127.0.0.1:8000/?room={code}'); C.wait_for_function("__game.party.players === 3", timeout=15000)
    A.click('[data-mode=timed]', force=True)
    for pg in (A, B, C): pg.wait_for_function("__game.race.started", timeout=20000); pg.evaluate("__game.invincible = true")
    # Rosa falls behind a little so she can see the others ahead of her
    B.evaluate("__game.timeScale = 0.6"); time.sleep(5); B.evaluate("__game.timeScale = 1"); time.sleep(3)
    gb = B.evaluate("__game.ghosts"); da, dc, db = A.evaluate("__game.race.d"), C.evaluate("__game.race.d"), B.evaluate("__game.race.d")
    check("Rosa's phone has ghosts for the 2 other racers", len(gb) == 2 and all(g['ready'] for g in gb), gb)
    shown = {round(g['d']) for g in gb if g['visible']}
    near = all(any(abs(s - d) < 25 for s in shown) for d in (da, dc))
    check('the ghosts are where the others really are', near, (sorted(shown), da, dc, 'me', db))
    B.evaluate("__game.testCamera=[1.2,3.4,6, 0,1.4,-26]"); time.sleep(0.4); B.screenshot(path='/tmp/ghost_b.png')
    ga = A.evaluate("__game.ghosts")
    check("Grandma's phone has ghosts too", len(ga) == 2, ga)
    for pg in (A, B, C): pg.wait_for_function("__game.race.ended", timeout=40000)
    time.sleep(1)
    check('ghosts are cleared after the race', len(B.evaluate("__game.ghosts")) == 0)
    check('no page errors', not errs, errs[:5])
    b.close()
finally:
    mock.terminate()
print('ALL PASSED' if ok else 'SOME FAILED')
