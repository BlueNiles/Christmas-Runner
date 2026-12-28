"""Holiday Kart: picking a kart on the start screen."""
from playwright.sync_api import sync_playwright
ok = True
def check(name, cond, extra=''):
    global ok; ok &= bool(cond); print('PASS' if cond else 'FAIL', name, extra)
with sync_playwright() as p:
    b = p.chromium.launch(args=['--use-gl=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist'])
    pg = b.new_page(viewport={'width': 900, 'height': 700})
    errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.goto('http://localhost:8000/kart.html'); pg.evaluate("localStorage.setItem('holidayKartPick','0')"); pg.reload()
    pg.wait_for_function('window.__kart && __kart.state === "ready"', timeout=120000)
    check('8 karts to pick from', pg.locator('#pick button').count() == 8)
    ks = pg.evaluate('__kart.karts')
    check('everyone has a different kart', len({k['model'] for k in ks}) == 4, [k['model'] for k in ks])
    taken = ks[1]['model']
    pg.locator(f'#pick button[data-k="{taken}"]').click()
    pg.wait_for_function(f'__kart.karts[0].model === {taken} && __kart.karts[0].body', timeout=60000)
    pg.wait_for_timeout(300)
    ks = pg.evaluate('__kart.karts')
    check('picking a kart a computer driver had swaps them', ks[0]['model'] == taken and ks[1]['model'] == 0, [k['model'] for k in ks])
    check('the pick is shown and remembered', pg.locator(f'#pick button.on').get_attribute('data-k') == str(taken) and pg.evaluate("localStorage.getItem('holidayKartPick')") == str(taken))
    check('the name is in the sentence', pg.locator(f'#pick button.on').inner_text().strip() in pg.locator('#who').inner_text())
    pg.reload(); pg.wait_for_function('window.__kart && __kart.state === "ready"', timeout=120000)
    check('the same kart after a reload', pg.evaluate('__kart.karts[0].model') == taken)
    pg.click('#go'); pg.wait_for_function('__kart.state === "race"', timeout=20000)
    check('the race starts', True)
    check('no page errors', not errs, errs)
    b.close()
print('ALL PASS' if ok else 'SOME FAILED')
