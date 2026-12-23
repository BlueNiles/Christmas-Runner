# The TV party board with a stand-in Firebase: it makes a room and a QR code, phones join
# through the QR link (…/?room=CODE), the TV starts a timed race, shows live progress and
# then the podium, and the next race can start from the TV.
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
    tv = b.new_context(viewport={'width': 1280, 'height': 720}).new_page(); tv.on('pageerror', lambda e: errs.append(f'tv: {e}'))
    tv.add_init_script("window.__rushTestBackend='http://127.0.0.1:8099'; window.__tvSecs = 15;")
    tv.goto('http://127.0.0.1:8000/tv.html'); tv.wait_for_function("window.__tv && window.__tv.code && window.__tv.view === 'lobby'", timeout=15000)
    code = tv.evaluate("__tv.code")
    check('TV makes a room and shows its code and QR', tv.inner_text('#code') == code and tv.locator('#qr svg').count() == 1, code)
    check('QR link opens the game in that room', tv.inner_text('#url').endswith('/?room=' + code), tv.inner_text('#url'))
    tv.screenshot(path='/tmp/tv_lobby0.png')
    def phone(name, runner):
        pg = b.new_context(viewport={'width': 390, 'height': 760}).new_page(); pg.on('pageerror', lambda e: errs.append(f'{name}: {e}'))
        pg.add_init_script("window.__rushTestBackend='http://127.0.0.1:8099';"
                           f"localStorage.setItem('holidayRushPlayer', JSON.stringify({{name:'{name}', family:null}})); localStorage.setItem('holidayRushCharacter', '{runner}')")
        pg.goto(f'http://127.0.0.1:8000/?room={code}'); pg.wait_for_function("window.__game && __game.party.code", timeout=120000)
        return pg
    A = phone('Grandma', 'Hoka'); B = phone('Uncle Joe', 'Miles')
    tv.wait_for_function("document.querySelectorAll('#players .pl').length === 2", timeout=10000)
    check('both phones joined from the link; the TV shows them', True, tv.inner_text('#players').replace('\n', ' '))
    tv.screenshot(path='/tmp/tv_lobby.png')
    tv.click('#start-timed')
    tv.wait_for_function("__tv.view === 'count'", timeout=5000); tv.screenshot(path='/tmp/tv_count.png')
    A.wait_for_function("__game.race.on", timeout=8000); B.wait_for_function("__game.race.on", timeout=8000)
    check('the phones count down when the TV starts a race', True)
    for pg in (A, B): pg.evaluate("__game.invincible = true")
    tv.wait_for_function("__tv.view === 'race'", timeout=15000); time.sleep(5)
    rows = tv.locator('#race-rows .row').count()
    check('the TV shows live progress for both runners', rows == 2, tv.inner_text('#race-rows').replace('\n', ' '))
    tv.screenshot(path='/tmp/tv_race.png')
    tv.wait_for_function("__tv.view === 'done'", timeout=40000); time.sleep(1)
    check('the TV shows the podium when the race ends', 'wins!' in tv.inner_text('#done-title'), tv.inner_text('#done-title'))
    tv.screenshot(path='/tmp/tv_done.png')
    for pg in (A, B): pg.click('#rr-back', force=True)
    time.sleep(1)
    tv.click('#to-lobby'); tv.wait_for_function("__tv.view === 'lobby'", timeout=5000)
    tv.wait_for_function("document.querySelectorAll('#board .row').length === 2", timeout=8000)
    check("tonight's best list on the TV", True, tv.inner_text('#board').replace('\n', ' '))
    tv.screenshot(path='/tmp/tv_board.png')
    tv.click('#start-last'); A.wait_for_function("__game.race.raceNo === 2", timeout=10000)
    check('the next race starts from the TV', B.evaluate("__game.race.raceNo") == 2)
    tv.reload(); tv.wait_for_function("window.__tv && window.__tv.code", timeout=15000)
    check('a TV page refresh keeps the same room', tv.evaluate("__tv.code") == code)
    check('no page errors', not errs, errs[:5])
    b.close()
finally:
    mock.terminate()
print('ALL PASSED' if ok else 'SOME FAILED')
