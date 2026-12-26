# Start-at-a-holiday: picker hidden until a second holiday is reached; starting later
# puts you in that holiday with the score counting from zero; going through the house unlocks.
import time
from playwright.sync_api import sync_playwright
ok = True
def check(name, cond, info=''):
    global ok; ok &= bool(cond); print('PASS' if cond else 'FAIL', name, info)
with sync_playwright() as p:
    b = p.chromium.launch(args=['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'])
    pg = b.new_page(viewport={'width': 390, 'height': 844}); errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.goto('http://127.0.0.1:8000/'); pg.wait_for_function("window.__game && __game.model.status==='ready'", timeout=120000)
    check('picker hidden for a new player', pg.locator('#start-wrap.hidden').count() == 1)
    pg.evaluate("__game.testStartAt(3)")
    check('picker shows after unlocking', pg.locator('#start-wrap:not(.hidden)').count() == 1)
    check('locked holidays are disabled', pg.locator('.sh:disabled').count() == 8, pg.locator('.sh:disabled').count())
    pg.screenshot(path='/tmp/startpick.png')
    pg.evaluate("__game.invincible = true; __game.start()"); pg.wait_for_function("__game.G.state==='playing'")
    time.sleep(2)
    info = pg.evaluate("({...__game.startInfo, score: __game.G.score, pz: __game.G.pz, season: document.querySelector('#holiday-name, .holiday-name')?.textContent})")
    check('starts at Christmas distance', abs(-info['pz'] - 2400) < 120, info)
    check('score counts from the start', 0 <= info['score'] < 120, info)
    pg.screenshot(path='/tmp/startxmas.png')
    # run on through the house at the end of Christmas -> Easter unlocks
    pg.evaluate("__game.quitToMenu()"); time.sleep(0.3)
    pg.evaluate("localStorage.removeItem('holidayRushReached'); localStorage.removeItem('holidayRushReachedIds'); localStorage.removeItem('holidayRushStartId')")
    pg.reload(); pg.wait_for_function("window.__game && __game.model.status==='ready'", timeout=120000)
    pg.evaluate("__game.invincible = true; __game.start()"); pg.wait_for_function("__game.G.state==='playing'")
    pg.evaluate("__game.teleport(700, true); __game.timeScale = 3")
    pg.wait_for_function("__game.startInfo.reached.includes(1)", timeout=90000)
    check('going through the house unlocks Day of the Dead', True, pg.evaluate("__game.startInfo"))
    check('no page errors', not errs, errs)
    b.close()
print('ALL PASSED' if ok else 'SOME FAILED')
