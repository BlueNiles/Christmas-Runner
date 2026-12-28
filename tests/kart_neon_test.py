"""Holiday Kart: the Neon Orbit track and the track picker."""
import time
from playwright.sync_api import sync_playwright
ok = True
def check(name, cond, extra=''):
    global ok; ok &= bool(cond); print('PASS' if cond else 'FAIL', name, extra)
with sync_playwright() as p:
    b = p.chromium.launch(args=['--use-gl=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist'])
    pg = b.new_page(viewport={'width': 900, 'height': 600})
    errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.goto('http://localhost:8000/kart.html'); pg.evaluate("localStorage.removeItem('holidayKartTrack')"); pg.reload()
    pg.wait_for_function('window.__kart && __kart.state === "ready"', timeout=120000)
    check('Christmas Town is the first track', pg.evaluate('__kart.track') == 'town' and pg.evaluate('__kart.laps') == 3)
    pg.click('#tracks [data-t="neon"]')
    pg.wait_for_function('window.__kart && __kart.track === "neon" && __kart.state === "ready"', timeout=120000)
    check('picking Neon Orbit loads it', 'track=neon' in pg.url and pg.locator('#tracks .on').get_attribute('data-t') == 'neon')
    check('2 laps, about 1.2 km', pg.evaluate('__kart.laps') == 2 and 1100 < pg.evaluate('__kart.length') < 1300, pg.evaluate('__kart.length'))
    pg.wait_for_function('__kart.cityLoaded', timeout=120000); check('the neon city model loads', True)
    pg.goto('http://localhost:8000/kart.html'); pg.wait_for_function('window.__kart && __kart.state === "ready"', timeout=120000)
    check('the track is remembered', pg.evaluate('__kart.track') == 'neon')
    ks = pg.evaluate('__kart.karts')
    check('karts start on the road (ground level)', all(-36 < k['y'] < -28 for k in ks), [k['y'] for k in ks])
    pg.evaluate('globalThis.__kartSpeed = 4'); pg.click('#go'); pg.wait_for_function('__kart.state === "race"', timeout=90000)
    check('the lap counter says 2', pg.inner_text('#lap').strip() == 'Lap 1/2', pg.inner_text('#lap'))
    secs = lambda: (lambda m, s: int(m) * 60 + float(s))(*pg.inner_text('#time').split(':'))
    pg.evaluate('globalThis.__kartSpeed = 4'); t0 = secs(); ks = pg.evaluate('__kart.karts'); time.sleep(14)
    ks2 = pg.evaluate('__kart.karts'); dt = secs() - t0
    rates = [round((k['dist'] - k0['dist']) / dt, 1) for k, k0 in zip(ks2, ks)]
    check('computer drivers keep racing at speed (about 20 m/s, no getting stuck)', dt > 4 and all(r > 15 for r in rates[1:]), (round(dt, 1), rates))
    L = pg.evaluate('__kart.length')
    try: pg.wait_for_function(f'__kart.karts.slice(1).every((k) => k.dist > {ks[1]["dist"]} + {L})', timeout=300000); lapped = True
    except Exception: lapped = False
    check('every computer driver gets right round a lap', lapped, [k['dist'] for k in pg.evaluate('__kart.karts')])
    pg.evaluate(f'__kart.warp(0, {L} * 0.53)'); time.sleep(0.6)
    y = pg.evaluate('__kart.karts[0].y')
    check('up on the raised S-bend the kart is high up', y > -16, y)
    pg.evaluate(f'__kart.setLap(0, 2); __kart.warp(0, {L} - 25)')
    try: pg.wait_for_function("__kart.state === 'over'", timeout=30000); over = True
    except Exception: over = False
    check('crossing the line after lap 2 finishes the race', over, pg.evaluate('__kart.karts[0]'))
    pg.click('#tracks [data-t="town"]') if pg.is_visible('#tracks') else None
    check('no page errors', not errs, errs[:3])
    pg.evaluate("localStorage.removeItem('holidayKartTrack')")
    b.close()
print('ALL PASS' if ok else 'SOME FAILED')
