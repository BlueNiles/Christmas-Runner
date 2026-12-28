# Holiday Kart: loads the town and 4 karts with the family sitting in them, counts down, the
# computer drivers race round the track, steering and drifting work, laps count, the race ends.
import sys, time
from playwright.sync_api import sync_playwright
OUT = sys.argv[1] if len(sys.argv) > 1 else '/tmp'
ok = True
def check(name, cond, info=''):
    global ok; ok &= bool(cond); print('PASS' if cond else 'FAIL', name, info, flush=True)
with sync_playwright() as p:
    b = p.chromium.launch(args=['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'])
    for vw, vh, tag in ((900, 600, 'wide'), (390, 760, 'phone')):
        errs = []
        pg = b.new_page(viewport={'width': vw, 'height': vh}); pg.on('pageerror', lambda e: errs.append(str(e)))
        pg.add_init_script("localStorage.setItem('holidayRushPlayer', JSON.stringify({name:'Tia', family:null})); localStorage.setItem('holidayRushCharacter','Hoka');")
        pg.goto('http://127.0.0.1:8000/kart.html')
        pg.wait_for_function("window.__kart && __kart.state === 'ready'", timeout=120000)
        ks = pg.evaluate("__kart.karts")
        check(f'{tag}: 4 karts, the family sitting in them', len(ks) == 4 and all(k['driver'] for k in ks) and ks[0]['id'] == 'Hoka' and not ks[0]['bot'], ks)
        check(f'{tag}: the track is a proper loop', 500 < pg.evaluate("__kart.length") < 1200, pg.evaluate("__kart.length"))
        pg.screenshot(path=f'{OUT}/kart_intro_{tag}.png')
        pg.click('#go')
        pg.wait_for_function("__kart.state === 'race'", timeout=30000)
        pg.screenshot(path=f'{OUT}/kart_start_{tag}.png')
        d0 = [k['dist'] for k in pg.evaluate("__kart.karts")]
        try: pg.wait_for_function(f"__kart.karts.every((k, i) => k.dist > {d0}[i] + 15)", timeout=30000)
        except Exception: pass
        ks = pg.evaluate("__kart.karts")
        check(f'{tag}: everyone drives forward', all(k['dist'] > d0[i] + 15 for i, k in enumerate(ks)), [(k['dist'], d0[i]) for i, k in enumerate(ks)])
        check(f'{tag}: places are 1-4', sorted(k['place'] for k in ks) == [1, 2, 3, 4])
        pg.screenshot(path=f'{OUT}/kart_race_{tag}.png')
        # hold a hard turn: a drift starts, letting go gives a boost
        pg.evaluate("window.__kartSteer = 1")
        try: pg.wait_for_function("__kart.karts[0].drift !== 0", timeout=20000)
        except Exception: pass
        drifting = pg.evaluate("__kart.karts[0].drift")
        pg.screenshot(path=f'{OUT}/kart_drift_{tag}.png')
        pg.evaluate("window.__kartSteer = 0"); time.sleep(0.15)
        check(f'{tag}: a hard turn at speed starts a drift', drifting != 0, drifting)
        pg.evaluate("delete window.__kartSteer")
        # laps: jump to the last lap just before the line
        L = pg.evaluate("__kart.length")
        pg.evaluate(f"__kart.setLap(0, 3); __kart.warp(0, {L} - 25)")
        try: pg.wait_for_function("__kart.state === 'over'", timeout=30000); over = True
        except Exception: over = False
        check(f'{tag}: crossing the line after lap 3 finishes the race', over, pg.evaluate("__kart.karts[0]"))
        time.sleep(2.5)
        check(f'{tag}: results card with everyone', pg.is_visible('#result') and pg.locator('#res-board div').count() == 4)
        pg.screenshot(path=f'{OUT}/kart_end_{tag}.png')
        pg.click('#again')
        check(f'{tag}: race again resets', pg.evaluate("__kart.state") == 'count' and all(k['lap'] == 0 for k in pg.evaluate("__kart.karts")))
        check(f'{tag}: no page errors', not errs, errs[:3])
        pg.close()
    b.close()
print('ALL PASS' if ok else 'SOME FAILED'); sys.exit(0 if ok else 1)
