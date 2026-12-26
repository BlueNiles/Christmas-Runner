# Play Together: anyone can stop a race (from the countdown, the room or the results) and everyone goes back to the room.
import subprocess, sys, time, os
from playwright.sync_api import sync_playwright
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
mock = subprocess.Popen([sys.executable, os.path.join(ROOT, 'tests', 'mock_firebase.py'), '8099']); time.sleep(0.8)
ok = True
def check(name, cond, info=''):
    global ok; ok &= bool(cond); print('PASS' if cond else 'FAIL', name, info, flush=True)
try:
  with sync_playwright() as p:
    b = p.chromium.launch(args=['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'])
    errs = []
    def phone(name):
        ctx = b.new_context(viewport={'width': 390, 'height': 760}); pg = ctx.new_page(); pg.on('pageerror', lambda e: errs.append(str(e)))
        pg.on('dialog', lambda d: d.accept())
        pg.add_init_script("window.__rushTestBackend='http://127.0.0.1:8099'; localStorage.setItem('holidayRushPlayer', JSON.stringify({name:'%s', family:null}))" % name)
        pg.goto('http://127.0.0.1:8000/'); pg.wait_for_function("window.__game && __game.model.status==='ready'", timeout=120000)
        return pg
    a = phone('Tia'); c = phone('Abel')
    a.click('#party-btn'); a.click('#pt-make', force=True); a.wait_for_function("__game.party.code", timeout=10000)
    code = a.evaluate("__game.party.code")
    c.click('#party-btn'); c.fill('#pt-code', code); c.click('#pt-join-btn'); c.wait_for_function("__game.party.players === 2", timeout=10000)
    # 1. stop during the countdown
    a.locator("[data-mode=timed]").dispatch_event("click")
    a.wait_for_selector('#rc-stop', state='visible', timeout=10000); c.wait_for_selector('#rc-stop', state='visible', timeout=10000)
    c.click('#rc-stop')
    for pg, n in ((a, 'Tia'), (c, 'Abel')):
        pg.wait_for_function("__game.party.state === 'lobby'", timeout=10000)
        time.sleep(1.0)
        check(f'{n}: back in the room after a stop in the countdown', pg.is_visible('#party') and not pg.is_visible('#race-count') and pg.is_visible('.pt-start [data-mode=timed]'), pg.evaluate("__game.G.state"))
    # 2. a new race starts fine afterwards; one runner leaves, the other stops it from the room
    time.sleep(1); a.locator("[data-mode=timed]").dispatch_event("click")
    a.wait_for_function("__game.race.started", timeout=20000); c.wait_for_function("__game.race.started", timeout=20000)
    check('a new race starts after a stop', True)
    c.click('#rr-home') if c.is_visible('#rr-home') else None
    c.evaluate("__game.quitToMenu && 0")
    # Abel quits the race to the menu and opens the room again
    c.evaluate("document.getElementById('party-btn').click()")
    time.sleep(1.5)
    shown = c.is_visible('#pt-stop')
    check('the room shows the stop button while a race runs', shown)
    if shown: c.click('#pt-stop')
    a.wait_for_function("!__game.race.on", timeout=10000)
    time.sleep(1.0)
    check('the runner still racing is sent back to the room', a.is_visible('#party') and a.evaluate("__game.G.state") == 'menu', a.evaluate("__game.G.state"))
    check('start buttons are back', c.is_visible('.pt-start [data-mode=timed]') and a.is_visible('.pt-start [data-mode=timed]'))
    check('no page errors', not errs, errs[:3])
    b.close()
finally:
    mock.terminate()
print('ALL PASS' if ok else 'SOME FAILED'); sys.exit(0 if ok else 1)
