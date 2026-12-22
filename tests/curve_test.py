# Difficulty curve ('steps'): a warm-up wherever you start, top speed in ~40 s, then a step
# harder at each house/tunnel. ?curve=classic keeps the original curve.
import time, sys
from playwright.sync_api import sync_playwright
ok = True
def check(name, cond, info=''):
    global ok; ok &= bool(cond); print('PASS' if cond else 'FAIL', name, info)
URL = sys.argv[1] if len(sys.argv) > 1 else 'http://127.0.0.1:8000/'
def rows(course, a, b, start):
    by = {}
    for t, lane, z in course:
        d = -z - start
        if a <= d < b: by.setdefault(z, []).append(t)
    return list(by.values())
with sync_playwright() as p:
    b = p.chromium.launch(args=['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'])
    for curve in ['steps', 'classic']:
        pg = b.new_page(viewport={'width': 844, 'height': 390}); errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
        # pretend every stop has been reached so we can start at Christmas
        pg.add_init_script("localStorage.setItem('holidayRushReached', JSON.stringify([0,1,2,3,4,5,6,7]))")
        pg.goto(URL + ('?curve=classic' if curve == 'classic' else '')); pg.wait_for_function("window.__game && __game.model.status==='ready'", timeout=180000)
        check(f'{curve}: curve setting', pg.evaluate("__game.curve.curve") == curve)
        pg.evaluate("__game.testStartAt(3)")
        info = pg.evaluate("__game.startInfo")
        pg.evaluate("__game.invincible = true; __game.start()"); pg.wait_for_function("__game.G.state==='playing'")
        start = pg.evaluate("__game.startInfo.startD")
        pg.evaluate("__game.timeScale = 3")
        # speed 600 m into the run: steps should be near the top already, classic still climbing
        pg.wait_for_function(f"-__game.G.pz - {start} >= 600", timeout=120000, polling=50)
        v600 = pg.evaluate("__game.G.speed")
        secs = (30 - 15) / 0.52 if curve == 'steps' else (36 - 15) / 0.22
        pg.evaluate("__game.timeScale = 1")
        course = pg.evaluate("__game.course")
        early = rows(course, 0, 300, start)
        singles = sum(1 for r in early if len(r) == 1) / max(1, len(early))
        print(f'   {curve}: started at {start} m, speed {v600:.1f} at 600 m (top speed after ~{secs:.0f} s); first 300 m: {len(early)} rows, {singles:.0%} single barriers; start info {info}')
        if curve == 'steps':
            check('steps: warm-up when starting at Christmas (single barriers first)', start > 0 and singles >= 0.4 and max(len(r) for r in early) <= 2, (singles, early[:4]))
            check('steps: close to top speed 600 m in, top speed 30 (reached in ~29 s)', v600 >= 27 and pg.evaluate('__game.curve.top') == 30, round(v600, 1))
            pg.evaluate(f"__game.teleport({start + 2*800 + 300})"); time.sleep(0.3)
            c = pg.evaluate("__game.curve"); check('steps: two stops later the track is 2 steps harder, never faster than 30', c['stage'] == 2 and c['speed'] <= 30.01, c)
        else:
            check('classic: still climbing 600 m in (top in ~95 s)', v600 <= 23.5, round(v600, 1))
        check(f'{curve}: no page errors', not errs, errs)
        pg.close()
    b.close()
print('ALL PASSED' if ok else 'SOME FAILED')
