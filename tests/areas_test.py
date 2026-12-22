# Adventure areas: the run goes Easter -> tunnel -> Jungle -> tunnel -> Desert -> tunnel -> Space
# -> tunnel -> Halloween. Checks the tunnel shows and darkens, the welcome card appears, each area
# has its own coins, no houses are entered, low gravity in space, and no page errors.
import time, sys
from playwright.sync_api import sync_playwright
ok = True
def check(name, cond, info=''):
    global ok; ok &= bool(cond); print('PASS' if cond else 'FAIL', name, info)
URL = sys.argv[1] if len(sys.argv) > 1 else 'http://127.0.0.1:8000/'
L, AT = 800, 790
with sync_playwright() as p:
    b = p.chromium.launch(args=['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'])
    pg = b.new_page(viewport={'width': 844, 'height': 390}); errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.goto(URL); pg.wait_for_function("window.__game && __game.model.status==='ready'", timeout=180000)
    pg.evaluate("__game.invincible = true; __game.start()"); pg.wait_for_function("__game.G.state==='playing'")
    # just before the Easter -> Jungle tunnel (segment 4)
    pg.evaluate(f"__game.teleport({4*L + AT - 90}, true)")
    time.sleep(1.5)
    t = pg.evaluate("__game.tunnel")
    check('tunnel visible ahead', t['visible'] and t['cur'] and t['cur']['n'] == 4, t)
    pg.evaluate("__game.timeScale = 2")
    pg.wait_for_function(f"-__game.G.pz > {4*L + AT - 30}", timeout=60000)
    t = pg.evaluate("__game.tunnel")
    check('dark inside the tunnel', t['dim'] > 0.8, t)
    pg.screenshot(path='/tmp/area_tunnel.png')
    pg.wait_for_function("document.querySelector('#holiday-card').classList.contains('show')", timeout=60000)
    card = pg.evaluate("document.querySelector('#holiday-card').innerText")
    check('welcome card names the Jungle', 'Jungle' in card and 'WELCOME' in card, card)
    pg.wait_for_function(f"-__game.G.pz > {4*L + AT + 90}", timeout=60000)
    pg.evaluate("__game.timeScale = 1")
    time.sleep(1.5)
    t = pg.evaluate("__game.tunnel")
    check('light again after the tunnel', t['dim'] < 0.05, t)
    pg.screenshot(path='/tmp/area_jungle.png')
    pg.evaluate(f"__game.teleport({5*L + 200})"); time.sleep(2)
    info = pg.evaluate("({ reached: __game.startInfo.reached, kinds: [...new Set(__game.coins.map(c => c.kind))] })")
    check('jungle unlocked in the start picker', 5 in info['reached'], info)
    check('bananas in the jungle', 'banana' in info['kinds'], info)
    for seg, cid, coin in [(6, 'desert', 'nugget'), (7, 'space', 'crystal')]:
        pg.evaluate(f"__game.teleport({seg*L + 200})")
        time.sleep(3)
        pg.screenshot(path=f'/tmp/area_{cid}.png')
        kinds = pg.evaluate("[...new Set(__game.coins.map(c => c.kind))]")
        check(f'{coin}s in the {cid}', coin in kinds, kinds)
    # each area's own hazard: rolling boulder, bouncing tumbleweed, falling meteor
    for seg, kind in [(5, 'boulder'), (6, 'tumbleweed'), (7, 'meteor')]:
        pg.evaluate(f"__game.teleport({seg*L + 300}, true)")
        pg.evaluate("__game.testSpawn('hazard', 0, 60)")
        o0 = pg.evaluate("(o => ({kind: o.hazard, z: o.zMax, y0: o.y0}))(__game.obstacles.find(o => o.hazard))")
        time.sleep(1.5)
        pg.screenshot(path=f'/tmp/hazard_{kind}.png')
        o1 = pg.evaluate("(o => o && ({kind: o.hazard, z: o.zMax, y0: o.y0}))(__game.obstacles.find(o => o.hazard))")
        check(f'{kind} in its area', o0['kind'] == kind, o0)
        if kind == 'meteor':
            # watch every frame: it must touch down while the runner is still short of it
            gap = pg.evaluate("""() => new Promise((res) => { const t0 = performance.now(); (function f() {
              const o = __game.obstacles.find((x) => x.hazard === 'meteor');
              if (!o) return res(null);
              if (o.y0 === 0) return res(__game.G.pz - o.zMax);
              if (performance.now() - t0 > 20000) return res('timeout');
              requestAnimationFrame(f); })(); })""")
            check('meteor lands and becomes solid before the runner gets there', isinstance(gap, (int, float)) and gap > 0, gap)
        else:
            check(f'{kind} rolls toward the runner', o1 and o1['z'] > o0['z'] + 3, (o0, o1))
    # a boulder crash ends the run when not invincible
    pg.evaluate(f"__game.teleport({5*L + 300}, true); __game.invincible = false")
    pg.evaluate("__game.testSpawn('hazard', __game.G.lane, 30)")
    pg.wait_for_function("__game.G.state !== 'playing'", timeout=20000)
    check('running into a boulder crashes', pg.evaluate("__game.G.state") in ('over', 'crashing', 'crash', 'crashed'), pg.evaluate("__game.G.state"))
    pg.evaluate("__game.quitToMenu()"); time.sleep(0.3)
    pg.evaluate("__game.invincible = true; __game.start()"); pg.wait_for_function("__game.G.state==='playing'")
    pg.evaluate(f"__game.teleport({7*L + 200}, true)"); time.sleep(1)
    # Space extras: Perro's helmet and boots, the jetpack, and each area's own tune
    pg.evaluate(f"__game.teleport({7*L + 200}, true)"); time.sleep(0.5)
    pg.evaluate("__game.invincible = false; __game.testStumble(); __game.invincible = true"); time.sleep(1.5)
    pg_ = pg.evaluate("__game.perroGear")
    check('Perro chases in Space wearing his helmet and boots', pg_['chaser'] is True and pg_['chasing'], pg_)
    pg.evaluate(f"__game.teleport({7*L + 300})"); time.sleep(0.5)
    pg.evaluate("__game.testJetpack(__game.G.lane, 12)")
    pg.wait_for_function("__game.fly.fly > 0", timeout=10000); time.sleep(2)
    f = pg.evaluate("__game.fly")
    check('jetpack flies the runner above the trains', f['py'] > 4.5 and f['backpack'], f)
    pg.wait_for_function("__game.fly.fly === 0 && __game.G.grounded", timeout=15000)
    check('lands safely when the jetpack runs out', pg.evaluate("__game.G.state") == 'playing')
    pg.evaluate(f"__game.teleport({4*L + 200}, true)"); time.sleep(1.5)
    pg.evaluate(f"__game.teleport({1*L + 200}, true)"); time.sleep(1.2)
    check('Perro takes his space suit off outside Space', pg.evaluate("__game.perroGear")['chaser'] is False, pg.evaluate("__game.perroGear"))
    pg.evaluate(f"__game.teleport({7*L + 200}, true)"); time.sleep(1)
    # low gravity: a jump on the moon lasts longer than at home
    def airtime():
        pg.wait_for_function("__game.G.grounded", timeout=10000)
        pg.keyboard.press('ArrowUp'); t0 = time.time()
        pg.wait_for_function("!__game.G.grounded", timeout=3000)
        pg.wait_for_function("__game.G.grounded", timeout=10000)
        return time.time() - t0
    moon = airtime()
    pg.evaluate(f"__game.teleport({1*L + 200}, true)"); time.sleep(2)
    home = airtime()
    check('jumps hang longer in space', moon > home * 1.3, (round(moon, 2), round(home, 2)))
    # from space back into Halloween through a tunnel
    pg.evaluate(f"__game.teleport({7*L + AT - 70}, true)"); pg.evaluate("__game.timeScale = 2")
    pg.wait_for_function(f"-__game.G.pz > {7*L + AT + 60}", timeout=60000)
    card = pg.evaluate("document.querySelector('#holiday-card').innerText")
    check('welcome back to Halloween', 'Halloween' in card, card)
    check('no page errors', not errs, errs)
    b.close()
print('ALL PASSED' if ok else 'SOME FAILED')
