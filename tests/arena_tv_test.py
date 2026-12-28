# The TV starts Snowball Arena: the phone goes to the yard, the TV shows a map of the yard with
# everyone (people and computer players) and the score, and the TV can stop the round.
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
    tv = b.new_page(viewport={'width': 1280, 'height': 720}); tv.on('pageerror', lambda e: errs.append(f'tv: {e}')); tv.on('dialog', lambda d: d.accept())
    tv.add_init_script("window.__rushTestBackend='http://127.0.0.1:8099';")
    tv.goto('http://127.0.0.1:8000/tv.html'); tv.wait_for_function("window.__tv && window.__tv.code && window.__tv.view === 'lobby'", timeout=15000)
    code = tv.evaluate("__tv.code")
    ph = b.new_context(viewport={'width': 600, 'height': 700}).new_page(); ph.on('pageerror', lambda e: errs.append(f'phone: {e}'))
    ph.add_init_script("window.__rushTestBackend='http://127.0.0.1:8099'; window.__arenaTest = true; localStorage.setItem('holidayRushPlayer', JSON.stringify({name:'Tia', pid:'tia', family:null})); localStorage.setItem('holidayRushCharacter','Nicole')")
    ph.goto(f'http://127.0.0.1:8000/?room={code}'); ph.wait_for_function("window.__game && __game.party.players === 1", timeout=120000)
    tv.wait_for_function("document.querySelectorAll('#players .pl').length === 1", timeout=10000)
    tv.click('#start-arena')
    ph.wait_for_url('**/arena.html?room=*', timeout=20000)
    ph.wait_for_function("window.__arena && __arena.state === 'play'", timeout=60000)
    tv.wait_for_function("window.__tv.view === 'arena' && window.__tv.arena && window.__tv.arena.length === 4", timeout=20000)
    a = tv.evaluate("__tv.arena")
    check('the TV shows the phone and 3 computer players in the yard', sorted(x['bot'] for x in a) == [False, True, True, True] and 'Tia' in [x['name'] for x in a], a)
    check('the TV names the computer players', all(x['name'] and x['name'] != '?' for x in a), [x['name'] for x in a])
    ph.evaluate("for (let i = 0; i < 6; i++) __arena.hit(0, 1)")
    try: tv.wait_for_function("__tv.arena.some(x => x.name === 'Tia' && x.fr) && __tv.arena.reduce((s, x) => s + x.freezes, 0) === 1", timeout=8000); seen = True
    except Exception: seen = False
    check('the TV sees a freeze and counts it', seen, tv.evaluate("__tv.arena"))
    time.sleep(0.5); tv.screenshot(path=f'{OUT}/arena_tv.png')
    tv.click('#stop-arena')
    ph.wait_for_function("__arena.state === 'stopped'", timeout=10000)
    tv.wait_for_function("window.__tv.view === 'lobby'", timeout=10000)
    check('the TV stop button stops the round on the phone and goes back to the lobby', True)
    check('no page errors', not errs, errs[:4])
    b.close()
finally:
    mock.terminate()
print('ALL PASS' if ok else 'SOME FAILED'); sys.exit(0 if ok else 1)
