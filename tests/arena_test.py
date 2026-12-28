# Snowball Arena: the yard and family load, you move and throw, 3 hits freeze, teammates thaw,
# Perro runs through, the round ends with the winners cheering. Teams and everyone-for-themselves.
import sys, time, os
from playwright.sync_api import sync_playwright
OUT = sys.argv[1] if len(sys.argv) > 1 else '/tmp'
ok = True
def check(name, cond, info=''):
    global ok; ok &= bool(cond); print('PASS' if cond else 'FAIL', name, info, flush=True)
with sync_playwright() as p:
    b = p.chromium.launch(args=['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'])
    for vw, vh, tag, mode in ((900, 600, 'wide', 'teams'), (390, 760, 'phone', 'ffa')):
        errs = []
        pg = b.new_page(viewport={'width': vw, 'height': vh}); pg.on('pageerror', lambda e: errs.append(str(e)))
        pg.add_init_script("localStorage.setItem('holidayRushPlayer', JSON.stringify({name:'Tia', family:null})); localStorage.setItem('holidayRushCharacter','Abel'); window.__arenaTest = true; window.__arenaRound = 40;")
        pg.goto('http://127.0.0.1:8000/arena.html')
        pg.wait_for_function("window.__arena && __arena.state === 'ready' && __arena.perro.loaded", timeout=120000)
        cs = pg.evaluate("__arena.chars")
        check(f'{tag}: you and 3 computer players loaded', len(cs) == 4 and cs[0]['id'] == 'Abel' and not cs[0]['bot'] and all(c['bot'] for c in cs[1:]), [c['id'] for c in cs])
        pg.screenshot(path=f'{OUT}/arena_intro_{tag}.png')
        pg.click(f'[data-mode={mode}]')
        check(f'{tag}: {mode} round starts', pg.evaluate("__arena.state") == 'play' and pg.evaluate("__arena.mode") == mode)
        if mode == 'teams':
            t = [c['team'] for c in pg.evaluate("__arena.chars")]
            check('teams are 2 vs 2', t == [0, 0, 1, 1], t)
        x0 = pg.evaluate("__arena.chars[0].x")
        pg.evaluate("__arena.hold(1, 0)"); time.sleep(1.0); pg.evaluate("__arena.hold(0, 0)")
        check(f'{tag}: you run with the stick', pg.evaluate("__arena.chars[0].x") > x0 + 1.2, pg.evaluate("__arena.chars[0]"))
        pg.evaluate("__arena.throwNow()")
        try: pg.wait_for_function("__arena.balls >= 1", timeout=5000); thrown = True
        except Exception: thrown = False
        check(f'{tag}: throwing makes a snowball', thrown)
        # three hits freeze
        foe = 2 if mode == 'teams' else 1
        r = pg.evaluate(f"(() => {{ const f0 = __arena.chars[0].freezes; for (let i = 0; i < 4; i++) __arena.hit({foe}, 0); return [__arena.chars[{foe}], __arena.chars[0].freezes - f0]; }})()")
        check(f'{tag}: hits freeze someone and score exactly one freeze', r[0]['frozen'] and r[1] == 1, r)
        if mode == 'teams':
            pg.evaluate("__arena.hit(1, 2); __arena.hit(1, 2); __arena.hit(1, 2)")
            check('your teammate can be frozen', pg.evaluate("__arena.chars[1].frozen"))
            hp = pg.evaluate("(() => { const a = __arena.chars[0].hp; __arena.hit(0, 1); return [a, __arena.chars[0].hp]; })()")
            check("teammates' snowballs don't hurt", hp[0] == hp[1], hp)
            bx, bz = pg.evaluate("[__arena.chars[1].x, __arena.chars[1].z]")
            pg.evaluate(f"__arena.teleport(0, {bx} + 0.9, {bz})")
            try: pg.wait_for_function("!__arena.chars[1].frozen", timeout=15000); thawed = True
            except Exception: thawed = False
            check('standing next to a frozen teammate thaws them', thawed, pg.evaluate("[__arena.chars[0], __arena.chars[1]]"))
        else:
            try: pg.wait_for_function(f"!__arena.chars[{foe}].frozen", timeout=25000); melted = True
            except Exception: melted = False
            check('ffa: the ice melts by itself', melted)
        pg.evaluate("__arena.perroNow()"); time.sleep(0.6)
        check(f'{tag}: Perro runs through the yard', pg.evaluate("__arena.perro.on"))
        pg.screenshot(path=f'{OUT}/arena_play_{tag}.png')
        for _ in range(10):
            pg.evaluate("__arena.throwNow()"); time.sleep(0.5)
        cs = pg.evaluate("__arena.chars")
        check(f'{tag}: snowballs fly both ways', sum(c['gotHit'] for c in cs) > 0 and sum(c['hits'] for c in cs[1:]) > 0, cs)
        check(f'{tag}: everyone stays inside the fence', all(abs(c['x']) <= 10.6 and abs(c['z']) <= 7.6 for c in cs))
        pg.evaluate("__arena.endNow()"); time.sleep(3)
        check(f'{tag}: the round ends with winners and a results card', pg.evaluate("__arena.state") == 'over' and len(pg.evaluate("__arena.winners")) >= 1 and pg.is_visible('#result'), pg.evaluate("__arena.winners"))
        pg.screenshot(path=f'{OUT}/arena_end_{tag}.png')
        pg.click('#again')
        check(f'{tag}: play again resets the round', pg.evaluate("__arena.state") == 'play' and all(c['freezes'] == 0 for c in pg.evaluate("__arena.chars")))
        check(f'{tag}: no page errors', not errs, errs[:3])
        pg.close()
    b.close()
print('ALL PASS' if ok else 'SOME FAILED'); sys.exit(0 if ok else 1)
