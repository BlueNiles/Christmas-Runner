# Sabotage in Play Together races (stand-in Firebase): mystery boxes in the same places on every
# phone, throwing at the runner ahead, a splat, a banana peel in the lane, the shield, the TV
# banner, and the items on/off switch.
import subprocess, sys, time, os, json
from playwright.sync_api import sync_playwright
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
mock = subprocess.Popen([sys.executable, os.path.join(ROOT, 'tests', 'mock_firebase.py'), '8099'])
time.sleep(0.8)
BASE = sys.argv[1] if len(sys.argv) > 1 else 'http://127.0.0.1:8000/'
ok = True
def check(name, cond, info=''):
    global ok; ok &= bool(cond); print('PASS' if cond else 'FAIL', name, info)
try:
  with sync_playwright() as p:
    b = p.chromium.launch(args=['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'])
    errs = []
    def phone(name, runner):
        ctx = b.new_context(viewport={'width': 390, 'height': 760})
        pg = ctx.new_page(); pg.on('pageerror', lambda e: errs.append(f'{name}: {e}'))
        pg.add_init_script("window.__rushTestBackend='http://127.0.0.1:8099';"
                           f"localStorage.setItem('holidayRushPlayer', JSON.stringify({{name:'{name}', family:null}}));"
                           f"localStorage.setItem('holidayRushCharacter', '{runner}')")
        pg.goto(BASE); pg.wait_for_function("window.__game && __game.model.status==='ready'", timeout=120000)
        pg.evaluate("__game.testRaceSecs(45)")
        return pg
    A = phone('Uncle Joe', 'Cruz'); B = phone('Mom', 'Hoka')
    A.click('#party-btn'); A.click('#pt-make', force=True)
    A.wait_for_function("__game.party.code", timeout=10000); code = A.evaluate("__game.party.code")
    B.click('#party-btn'); B.fill('#pt-code', code); B.click('#pt-join-btn', force=True)
    A.wait_for_function("__game.party.players === 2", timeout=10000)
    check('lobby shows items ON by default', 'ON' in A.inner_text('#pt-items'), A.inner_text('#pt-items'))
    A.click('#pt-items', force=True); B.wait_for_function("document.getElementById('pt-items').textContent.includes('OFF')", timeout=5000)
    check('switching items off shows on the other phone too', True)
    A.click('#pt-items', force=True); B.wait_for_function("document.getElementById('pt-items').textContent.includes('ON')", timeout=5000)
    # the TV, showing this room
    tvc = b.new_context(viewport={'width': 1280, 'height': 720}); tv = tvc.new_page(); tv.on('pageerror', lambda e: errs.append(f'TV: {e}'))
    tv.add_init_script(f"window.__rushTestBackend='http://127.0.0.1:8099'; localStorage.setItem('holidayRushTvRoom', JSON.stringify({{code:'{code}', at: Date.now()}}))")
    tv.goto(BASE + 'tv.html'); time.sleep(2)
    A.click('[data-mode=timed]', force=True)
    A.wait_for_function("__game.race.started", timeout=20000); B.wait_for_function("__game.race.started", timeout=20000)
    A.evaluate("__game.invincible = true"); B.evaluate("__game.invincible = true")
    check('items are on for this race', A.evaluate("__game.sab.items") and B.evaluate("__game.sab.items"))
    time.sleep(9)
    ba, bb = A.evaluate("__game.sab.boxes"), B.evaluate("__game.sab.boxes")
    common = [x for x in ba if x in bb]
    check('mystery boxes are in the same places on both phones', len(common) >= 1, (ba, bb))
    # A throws a snowball at Mom
    A.evaluate("__game.testGiveItem('snowball')"); A.screenshot(path='/tmp/sab_button.png')
    A.evaluate("__game.testUseItem()")
    B.wait_for_function("document.getElementById('sab-warn')?.classList.contains('on')", timeout=5000)
    check('Mom gets a warning: "Uncle Joe threw a snowball!"', 'Uncle Joe' in B.inner_text('#sab-warn'), B.inner_text('#sab-warn').replace('\n', ' '))
    B.screenshot(path='/tmp/sab_warn.png')
    B.wait_for_function("Object.keys(__game.roomHits.res).length >= 1", timeout=6000)
    r1 = list(B.evaluate("__game.roomHits.res").values())[0]['r']
    check('the snowball lands (or she dodges it)', r1 in ('hit', 'dodged'), r1)
    if r1 == 'hit':
        check('a hit splats her screen', B.evaluate("document.getElementById('sab-splat').classList.contains('on')"))
        B.screenshot(path='/tmp/sab_splat.png')
    tv.wait_for_function("document.getElementById('feed').textContent.includes('Uncle Joe')", timeout=6000)
    check('the TV shows the banner', 'Mom' in tv.inner_text('#feed'), tv.inner_text('#feed'))
    tv.screenshot(path='/tmp/sab_tv.png')
    # A puts up a shield; Mom throws a pie back: blocked
    A.evaluate("__game.testGiveItem('shield'); __game.testUseItem()")
    check('shield is up', A.evaluate("__game.sab.shield"))
    B.evaluate("__game.testGiveItem('pie'); __game.testUseItem()")
    A.wait_for_function("Object.values(__game.roomHits.res).some(x => x.r === 'blocked')", timeout=8000)
    check("Uncle Joe's shield blocks the pie", True)
    # Mom throws a banana peel: it lands in his lane ahead
    B.evaluate("__game.testGiveItem('banana'); __game.testUseItem()")
    A.wait_for_function("__game.obstacles.some(o => o.type === 'slip')", timeout=6000)
    check('a banana peel lands in his lane', True, A.evaluate("__game.obstacles.filter(o => o.type === 'slip').map(o => [o.lane, Math.round(o.zMax)])"))
    mine = "Object.entries(__game.roomHits.res).filter(([k, x]) => k.startsWith(__game.party.uid + '_') && x.r !== 'blocked')"
    A.wait_for_function(f"{mine}.length >= 1", timeout=12000)
    rs = [x[1]['r'] for x in A.evaluate(mine)]
    check('the peel trips him or he gets past it, never knocked out', any(r in ('hit', 'dodged') for r in rs) and A.evaluate("__game.race.state") in ('playing', 'house'), (rs, A.evaluate("__game.race.state")))
    A.screenshot(path='/tmp/sab_after.png')
    check('no page errors', not errs, errs)
    b.close()
finally:
    mock.terminate()
print('ALL PASSED' if ok else 'SOME FAILED')
