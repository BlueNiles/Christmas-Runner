"""Pictures of each Meshy kart with its driver (for checking seats by eye)."""
import sys, os
from playwright.sync_api import sync_playwright
OUT = sys.argv[1] if len(sys.argv) > 1 else '/tmp/kartshots'
os.makedirs(OUT, exist_ok=True)
with sync_playwright() as p:
    b = p.chromium.launch(args=['--use-gl=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist'])
    pg = b.new_page(viewport={'width': 640, 'height': 480})
    errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
    for i in range(8):
        pg.goto('http://localhost:8000/kart.html'); pg.evaluate(f"localStorage.setItem('holidayKartPick','{i}')"); pg.reload()
        pg.wait_for_function('window.__kart && __kart.state === "ready"', timeout=120000)
        ks = pg.evaluate('__kart.karts'); assert ks[0]['model'] == i and all(k['body'] for k in ks), ks
        pg.evaluate("document.getElementById('intro').style.display='none'")
        for n, off in (('side', [2.4, 0.9, 0.6]), ('back', [-1.9, 1.2, -1.9])):
            pg.evaluate(f'globalThis.__kartCamFix = {{ i: 0, off: {off} }}'); pg.wait_for_timeout(500)
            pg.screenshot(path=f'{OUT}/k{i}_{n}.png')
    print('errors', errs)
    b.close()
