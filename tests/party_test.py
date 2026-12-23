# Play Together, end to end with a stand-in Firebase (tests/mock_firebase.py):
# phone A makes a room, phone B joins with the code, a timed race starts on both at the same
# moment on the same course, a crash costs time but doesn't end the run, both finish and see
# the same results; then a last-one-standing race where a crash knocks you out.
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
    def phone(name, runner):
        ctx = b.new_context(viewport={'width': 390, 'height': 760})
        pg = ctx.new_page(); pg.on('pageerror', lambda e: errs.append(f'{name}: {e}'))
        pg.add_init_script("window.__rushTestBackend='http://127.0.0.1:8099';"
                           f"localStorage.setItem('holidayRushPlayer', JSON.stringify({{name:'{name}', family:null}}));"
                           f"localStorage.setItem('holidayRushCharacter', '{runner}')")
        pg.goto('http://127.0.0.1:8000/'); pg.wait_for_function("window.__game && __game.model.status==='ready'", timeout=120000)
        pg.evaluate("__game.testRaceSecs(20)")
        return pg
    A = phone('Grandma', 'Hoka'); B = phone('Rosa', 'Cruz')
    A.click('#party-btn'); A.click('#pt-make', force=True)
    A.wait_for_function("__game.party.code", timeout=10000); code = A.evaluate("__game.party.code")
    check('phone A made a room', len(code) == 4, code)
    B.click('#party-btn'); B.fill('#pt-code', code.lower()); B.click('#pt-join-btn', force=True)
    B.wait_for_function("__game.party.players === 2", timeout=10000)
    A.wait_for_function("__game.party.players === 2", timeout=10000)
    check('phone B joined with the code; both see 2 players', True, A.inner_text('#pt-players').replace('\n', ' '))
    A.screenshot(path='/tmp/pt_lobby.png')
    # timed race
    B.click('[data-mode=timed]', force=True)
    A.wait_for_function("__game.race.on", timeout=10000); B.wait_for_function("__game.race.on", timeout=10000)
    check('both phones count down for the same race', A.evaluate("__game.race.raceNo") == B.evaluate("__game.race.raceNo") == 1)
    time.sleep(2.5); A.screenshot(path='/tmp/pt_count.png')
    A.wait_for_function("__game.race.started", timeout=15000); B.wait_for_function("__game.race.started", timeout=15000)
    sa, sb = A.evaluate("__game.race.startAt"), B.evaluate("__game.race.startAt")
    check('same start moment on both phones', sa == sb, sa)
    A.evaluate("__game.invincible = true"); B.evaluate("__game.invincible = false")
    time.sleep(4)
    B.wait_for_function("__game.G.py < 0.05 && __game.G.state === 'playing'", timeout=15000)
    B.evaluate("__game.testSpawn('low', __game.G.lane, 9)"); time.sleep(1.2)
    st = B.evaluate("__game.race.state")
    check('a crash in a timed race does not end the run', st in ('crashed', 'playing'), st)
    B.wait_for_function("__game.race.state === 'playing'", timeout=8000)
    check('after the crash the runner gets going again', True)
    B.evaluate("__game.invincible = true")
    ca, cb = A.evaluate("__game.course"), B.evaluate("__game.course")
    n = min(len(ca), len(cb))
    check('both phones run the same course', n > 5 and ca[:n] == cb[:n], f'{n} rows')
    A.screenshot(path='/tmp/pt_race.png')
    A.wait_for_function("__game.race.ended", timeout=40000); B.wait_for_function("__game.race.ended", timeout=40000)
    time.sleep(2.5)
    ra, rb = A.evaluate("__game.testStandings()"), B.evaluate("__game.testStandings()")
    da, db = A.evaluate("__game.race.d"), B.evaluate("__game.race.d")
    check('both see the same results', [x['name'] for x in ra] == [x['name'] for x in rb] and len(ra) == 2, [(x['name'], x['d']) for x in ra])
    check('the runner who crashed is behind', da > db, (da, db))
    check('winner screen on the winner\'s phone', A.inner_text('#rr-title') == 'YOU WON!', A.inner_text('#rr-title'))
    check('2nd place on the other phone', B.inner_text('#rr-title') == '2ND PLACE', B.inner_text('#rr-title'))
    A.screenshot(path='/tmp/pt_res.png')
    # back to the room and race again: last one standing
    for pg in (A, B): pg.click('#rr-back', force=True)
    A.wait_for_selector('#party:not(.hidden)'); B.wait_for_selector('#party:not(.hidden)')
    A.wait_for_function("document.querySelector('#pt-board').children.length === 2", timeout=10000)
    A.wait_for_function("document.querySelector('#pt-board').textContent.includes('1 win')", timeout=10000)
    check("tonight's board shows both players and the win", True, A.inner_text('#pt-board').replace('\n', ' '))
    A.click('[data-mode=last]', force=True)
    A.wait_for_function("__game.race.raceNo === 2 && __game.race.started", timeout=20000); B.wait_for_function("__game.race.raceNo === 2 && __game.race.started", timeout=20000)
    A.evaluate("__game.invincible = true"); B.evaluate("__game.invincible = false")
    time.sleep(2)
    for _ in range(4):
        B.wait_for_function("(__game.G.py < 0.05 && __game.G.state === 'playing') || __game.race.out", timeout=30000)
        if B.evaluate("__game.race.out"): break
        B.evaluate("__game.testSpawn('low', __game.G.lane, 9)")
        try: B.wait_for_function("__game.race.ended && __game.race.out", timeout=8000); break
        except Exception: pass
    B.wait_for_function("__game.race.ended && __game.race.out", timeout=5000)
    check('last one standing: a crash knocks you out', True)
    time.sleep(1.5); A.evaluate("__game.invincible = false")
    # put a barrier right in front of A once A is on the ground (A may be up on a train roof
    # for a while on a slow machine); try a few times
    for _ in range(4):
        A.wait_for_function("(__game.G.py < 0.05 && __game.G.state === 'playing') || __game.race.ended", timeout=30000)
        if A.evaluate("__game.race.ended"): break
        A.evaluate("__game.testSpawn('low', __game.G.lane, 9)")
        try: A.wait_for_function("__game.race.ended", timeout=8000); break
        except Exception: pass
    A.wait_for_function("__game.race.ended", timeout=5000); time.sleep(2.5)
    check('the last runner standing wins', A.inner_text('#rr-title') == 'YOU WON!' and B.inner_text('#rr-sub') == 'Grandma won!', (A.inner_text('#rr-title'), B.inner_text('#rr-sub')))
    check('no page errors', not errs, errs[:5])
    b.close()
finally:
    mock.terminate()
print('ALL PASSED' if ok else 'SOME FAILED')
