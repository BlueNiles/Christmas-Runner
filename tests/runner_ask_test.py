# Passing the phone: a family member picks another family member's runner -> asked "Playing as X now?".
# Yes switches who's playing (scores go under X); No keeps the name. Guests are never asked.
import time, sys
from playwright.sync_api import sync_playwright
ok = True
def check(name, cond, info=''):
    global ok; ok &= bool(cond); print('PASS' if cond else 'FAIL', name, info)
URL = sys.argv[1] if len(sys.argv) > 1 else 'http://127.0.0.1:8000/'
with sync_playwright() as p:
    b = p.chromium.launch(args=['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'])
    pg = b.new_page(viewport={'width': 390, 'height': 844}, has_touch=True, is_mobile=True); errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.add_init_script("if (!localStorage.getItem('holidayRushPlayer')) localStorage.setItem('holidayRushPlayer', JSON.stringify({name:'L', family:'L'}))")
    pg.goto(URL); pg.wait_for_function("window.__game && __game.model.status==='ready'", timeout=180000)
    who = lambda: pg.evaluate("document.getElementById('who-name').textContent")
    check('starts as L', who() == 'L', who())
    pg.locator('.pick[data-character="Hoka"]').click(force=True)
    pg.wait_for_selector('#runner-ask:not(.hidden)', timeout=5000)
    check('asked when L picks Hoka', 'Hoka' in pg.inner_text('#ra-q'), pg.inner_text('#runner-ask'))
    pg.screenshot(path='/tmp/runner_ask.png')
    pg.locator('#ra-no').click(force=True); time.sleep(0.3)
    check('No keeps L', who() == 'L' and pg.locator('#runner-ask.hidden').count() == 1, who())
    pg.locator('.pick[data-character="Miles"]').click(force=True)
    pg.wait_for_selector('#runner-ask:not(.hidden)', timeout=5000)
    pg.locator('#ra-yes').click(force=True); time.sleep(0.3)
    stored = pg.evaluate("JSON.parse(localStorage.getItem('holidayRushPlayer'))")
    check('Yes switches to Miles', who() == 'Miles' and stored['family'] == 'Miles', (who(), stored))
    pg.locator('.pick[data-character="Perro"]').click(force=True); time.sleep(0.5)
    check('not asked for Perro (not a family player)', pg.locator('#runner-ask.hidden').count() == 1)
    pg.evaluate("localStorage.setItem('holidayRushPlayer', JSON.stringify({name:'Tia Rosa', family:null}))"); pg.reload()
    pg.wait_for_function("window.__game && __game.model.status==='ready'", timeout=180000)
    pg.locator('.pick[data-character="Cruz"]').click(force=True); time.sleep(0.5)
    check('guests are never asked', pg.locator('#runner-ask.hidden').count() == 1 and who() == 'Tia Rosa', who())
    check('no page errors', not errs, errs)
    b.close()
print('ALL PASSED' if ok else 'SOME FAILED')
