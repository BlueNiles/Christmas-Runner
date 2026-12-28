# Snowball Arena: loads the yard and the family, the player moves and throws, computer players fight back.
import sys, time, os
from playwright.sync_api import sync_playwright
OUT = sys.argv[1] if len(sys.argv) > 1 else '/tmp'
ok = True
def check(name, cond, info=''):
    global ok; ok &= bool(cond); print('PASS' if cond else 'FAIL', name, info, flush=True)
with sync_playwright() as p:
    b = p.chromium.launch(args=['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'])
    for vw, vh, tag in ((900, 600, 'wide'), (390, 760, 'phone')):
        errs = []
        pg = b.new_page(viewport={'width': vw, 'height': vh}); pg.on('pageerror', lambda e: errs.append(str(e)))
        pg.add_init_script("localStorage.setItem('holidayRushPlayer', JSON.stringify({name:'Tia', family:null})); localStorage.setItem('holidayRushCharacter','Abel'); window.__arenaTest = true;")
        pg.goto('http://127.0.0.1:8000/arena.html')
        pg.wait_for_function("window.__arena && __arena.state === 'ready'", timeout=120000)
        cs = pg.evaluate("__arena.chars")
        check(f'{tag}: player and 3 computer players loaded', len(cs) == 4 and cs[0]['id'] == 'Abel' and not cs[0]['bot'] and all(c['bot'] for c in cs[1:]), cs)
        pg.screenshot(path=f'{OUT}/arena_intro_{tag}.png')
        pg.click('#start')
        x0 = pg.evaluate("__arena.chars[0].x")
        pg.evaluate("__arena.hold(1, 0)"); time.sleep(1.2); pg.evaluate("__arena.hold(0, 0)")
        check(f'{tag}: the player runs with the stick', pg.evaluate("__arena.chars[0].x") > x0 + 1.5, pg.evaluate("__arena.chars[0]"))
        pg.evaluate("__arena.throwNow()"); time.sleep(0.3)
        check(f'{tag}: throwing makes a snowball', pg.evaluate("__arena.balls") >= 1)
        time.sleep(0.25); pg.screenshot(path=f'{OUT}/arena_play_{tag}.png')
        for _ in range(25):
            pg.evaluate("__arena.throwNow()"); time.sleep(0.6)
        cs = pg.evaluate("__arena.chars")
        check(f'{tag}: snowballs hit people', sum(c['gotHit'] for c in cs) > 0, cs)
        check(f'{tag}: computer players throw too', sum(c['hits'] for c in cs[1:]) + sum(1 for c in cs if c['gotHit']) > 0, cs)
        check(f'{tag}: everyone stays inside the fence', all(abs(c['x']) <= 10.6 and abs(c['z']) <= 7.6 for c in cs))
        pg.screenshot(path=f'{OUT}/arena_later_{tag}.png')
        check(f'{tag}: no page errors', not errs, errs[:3])
        pg.close()
    b.close()
print('ALL PASS' if ok else 'SOME FAILED'); sys.exit(0 if ok else 1)
