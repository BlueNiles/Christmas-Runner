# Snowball Arena in a Play Together room: two phones go to the yard together, see each other move
# and throw, hits and freezes count on both, computer players fill in, the stop button works.
import subprocess, sys, time, os
from playwright.sync_api import sync_playwright
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = sys.argv[1] if len(sys.argv) > 1 else '/tmp'
mock = subprocess.Popen([sys.executable, os.path.join(ROOT, 'tests', 'mock_firebase.py'), '8099']); time.sleep(0.8)
ok = True
def check(name, cond, info=''):
    global ok; ok &= bool(cond); print('PASS' if cond else 'FAIL', name, info, flush=True)
try:
  with sync_playwright() as p:
    b = p.chromium.launch(args=['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'])
    errs = []
    def phone(name, runner):
        ctx = b.new_context(viewport={'width': 600, 'height': 700}); pg = ctx.new_page()
        pg.on('pageerror', lambda e: errs.append(f'{name}: {e}')); pg.on('dialog', lambda d: d.accept())
        pg.add_init_script("window.__rushTestBackend='http://127.0.0.1:8099'; window.__arenaTest = true; localStorage.setItem('holidayRushPlayer', JSON.stringify({name:'%s', pid:'%s', family:null})); localStorage.setItem('holidayRushCharacter','%s')" % (name, name.lower(), runner))
        pg.goto('http://127.0.0.1:8000/'); pg.wait_for_function("window.__game && __game.model.status==='ready'", timeout=120000)
        return pg
    a = phone('Tia', 'Abel'); c = phone('Rico', 'Rico')
    a.click('#party-btn'); a.click('#pt-make', force=True); a.wait_for_function("__game.party.code", timeout=10000)
    code = a.evaluate("__game.party.code")
    c.click('#party-btn'); c.fill('#pt-code', code); c.click('#pt-join-btn'); c.wait_for_function("__game.party.players === 2", timeout=10000)
    a.locator("[data-arena=teams]").dispatch_event("click")
    for pg in (a, c):
        pg.wait_for_url('**/arena.html?room=*', timeout=20000)
        pg.wait_for_function("window.__arena && (__arena.state === 'count' || __arena.state === 'play')", timeout=60000)
    na, nc = a.evaluate("__arena.net"), c.evaluate("__arena.net")
    check('both phones are in the yard for the same round', na['code'] == code and nc['code'] == code and na['raceNo'] == nc['raceNo'] == 1, [na, nc])
    check('one phone runs the computer players', na['host'] != nc['host'])
    ca = a.evaluate("__arena.chars")
    check('2 people + 2 computer players, 2 vs 2', len(ca) == 4 and sum(1 for x in ca if x['bot']) == 2 and sorted(x['team'] for x in ca) == [0, 0, 1, 1], ca)
    check('each phone moves only its own person', sum(1 for x in ca if x['local'] and not x['bot']) == 1 and sum(1 for x in c.evaluate("__arena.chars") if x['local'] and not x['bot']) == 1)
    a.wait_for_function("__arena.state === 'play'", timeout=20000); c.wait_for_function("__arena.state === 'play'", timeout=20000)
    # Tia runs right: Rico's phone sees her move
    ia = next(i for i, x in enumerate(ca) if x['local'] and not x['bot'])
    before = next(x for x in c.evaluate("__arena.chars") if x['name'] == 'Tia')['x']
    a.evaluate("__arena.hold(1, 0)"); time.sleep(3); a.evaluate("__arena.hold(0, 0)"); time.sleep(1.5)
    mine = a.evaluate(f"__arena.chars[{ia}].x"); seen = next(x for x in c.evaluate("__arena.chars") if x['name'] == 'Tia')['x']
    check("the other phone sees you move", seen > before + 1 and abs(seen - mine) < 1.0, [before, seen, mine])
    # a freeze made on one phone counts on the other
    ic = next(i for i, x in enumerate(c.evaluate("__arena.chars")) if x['local'] and not x['bot'])
    foe_of_rico = next(i for i, x in enumerate(c.evaluate("__arena.chars")) if x['local'] and x['team'] != c.evaluate(f"__arena.chars[{ic}].team")) if c.evaluate("__arena.net.host") else None
    # Rico gets frozen by a computer player on his own phone
    c.evaluate(f"for (let i = 0; i < 6; i++) __arena.hit({ic}, {next(i for i, x in enumerate(c.evaluate('__arena.chars')) if x['team'] != c.evaluate(f'__arena.chars[{ic}].team'))})")
    check('Rico is frozen on his phone', c.evaluate(f"__arena.chars[{ic}].frozen"))
    try: a.wait_for_function("__arena.chars.find(x => x.name === 'Rico').frozen", timeout=6000); seenF = True
    except Exception: seenF = False
    check("Tia's phone sees Rico frozen", seenF)
    sa = a.evaluate("__arena.chars.reduce((s, x) => s + x.freezes, 0)"); sc = c.evaluate("__arena.chars.reduce((s, x) => s + x.freezes, 0)")
    check('the freeze counts on both phones', sa == sc == 1, [sa, sc])
    for _ in range(8):
        a.evaluate("__arena.throwNow()"); c.evaluate("__arena.throwNow()"); time.sleep(0.5)
    a.screenshot(path=f'{OUT}/arena_party_a.png'); c.screenshot(path=f'{OUT}/arena_party_c.png')
    # stop: both go back to a card that leads to the room
    c.click('#stop')
    for pg, n in ((a, 'Tia'), (c, 'Rico')):
        pg.wait_for_function("__arena.state === 'stopped'", timeout=10000)
        check(f'{n}: stopped round shows the back-to-room card', pg.is_visible('#result') and 'room' in pg.inner_text('#home').lower())
    a.click('#home'); a.wait_for_function("window.__game && __game.party.code", timeout=60000)
    check('back in the room after the arena', a.evaluate("__game.party.code") == code, a.url)
    # a new arena round from the room brings everyone back
    a.evaluate("document.getElementById('party-btn').click()"); time.sleep(1)
    a.locator("[data-arena=ffa]").dispatch_event("click")
    a.wait_for_url('**/arena.html?room=*', timeout=20000)
    a.wait_for_function("window.__arena && __arena.net.raceNo === 2", timeout=60000)
    c.wait_for_function("__arena.net.raceNo === 2", timeout=20000)
    check('the next round is everyone-for-themselves on both phones', a.evaluate("__arena.mode") == 'ffa' and c.evaluate("__arena.mode") == 'ffa')
    a.wait_for_function("__arena.state === 'play'", timeout=20000)
    a.evaluate("__arena.endNow()"); c.evaluate("__arena.endNow()")
    a.wait_for_function("__arena.state === 'over'", timeout=10000); c.wait_for_function("__arena.state === 'over'", timeout=10000)
    time.sleep(2.2)
    check('the round ends on both phones with a results card', a.is_visible('#result') and c.is_visible('#result'))
    a.screenshot(path=f'{OUT}/arena_party_end.png')
    check('no page errors', not errs, errs[:4])
    b.close()
finally:
    mock.terminate()
print('ALL PASS' if ok else 'SOME FAILED'); sys.exit(0 if ok else 1)
