"""Gameplay regression tests: collisions, ramps, side bumps, input response,
season transition and a long run with leak checks. Uses only local files."""
import os, sys, time, json
from playwright.sync_api import sync_playwright
URL = os.environ.get('GAME_URL', 'http://127.0.0.1:8000/')
LONG = float(os.environ.get('LONG_RUN_SECONDS', '75'))
fails = []
def check(name, ok, info=''):
    print(('PASS ' if ok else 'FAIL ') + name, info, flush=True)
    if not ok: fails.append(name)

with sync_playwright() as p:
    b = p.chromium.launch(args=['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--enable-precise-memory-info'])
    ctx = b.new_context(viewport={'width': 800, 'height': 600})
    pg = ctx.new_page()
    errors = []
    pg.on('pageerror', lambda e: errors.append(str(e)))
    pg.goto(URL)
    pg.wait_for_function("window.__game && window.__game.model.status === 'ready'", timeout=60000)
    CHAR = os.environ.get('GAME_CHARACTER', 'L')
    pg.evaluate(f"__game.pick('{CHAR}')")
    pg.wait_for_function(f"__game.model.character === '{CHAR}' && __game.model.status === 'ready'", timeout=60000)
    print('character', CHAR, pg.evaluate('__game.model'), flush=True)

    def fresh():
        pg.evaluate("__game.invincible = false; __game.start()")
        pg.wait_for_function("__game.G.state === 'playing'")
        pg.evaluate("__game.teleport(30, true)")  # empty track ahead
    def wait_pass(dz=6.5):
        start = pg.evaluate('__game.G.pz')
        pg.wait_for_function(f"__game.G.pz < {start - dz} || __game.G.state !== 'playing'", timeout=20000)
        return pg.evaluate('__game.G.state')

    # 1. low barrier: running into it crashes, jumping clears it
    fresh(); pg.evaluate("__game.testSpawn('low', __game.G.lane, 6)")
    check('low barrier blocks when not jumping', wait_pass() == 'crashed')
    fresh(); pg.evaluate("__game.testSpawn('low', __game.G.lane, 9)")
    pg.wait_for_function("__game.obstacles.at(-1).zMax > __game.G.pz - 4.2")
    pg.keyboard.press('ArrowUp')
    check('jump clears low barrier', wait_pass(10) == 'playing')

    # 2. overhead gate: standing crashes, sliding clears
    fresh(); pg.evaluate("__game.testSpawn('high', __game.G.lane, 6)")
    check('overhead gate blocks when standing', wait_pass() == 'crashed')
    fresh(); pg.evaluate("__game.testSpawn('high', __game.G.lane, 8)")
    pg.keyboard.press('ArrowDown')
    st = wait_pass(9)
    check('slide clears overhead gate', st == 'playing')

    # 2b. L's feet stay on the ground through the whole slide (in, hold, out), also after a fast-drop
    for label, pre in [('standing', ''), ('fast-drop', "window.dispatchEvent(new KeyboardEvent('keydown',{code:'ArrowUp'}));")]:
        fresh()
        res = pg.evaluate("""async (pre) => { eval(pre); if (pre) await new Promise(r => setTimeout(r, 250));
            window.dispatchEvent(new KeyboardEvent('keydown',{code:'ArrowDown'}));
            let lo = 9, hold = 0, n = 0; const t0 = performance.now();
            while (performance.now() - t0 < 1500) { await new Promise(r => requestAnimationFrame(r));
              const m = __game.measureHeight(); n++; if (__game.G.py < 0.01) lo = Math.min(lo, m.bottom);
              if (__game.model.clip === 'RunnerSlide' && __game.model.time > 0.3 && __game.model.time < 0.5) hold = Math.max(hold, m.height); }
            return {lowestFoot: lo, holdHeight: hold, frames: n, state: __game.G.state}; }""", pre)
        check(f'slide ({label}) keeps feet on the ground and stays under signs', -0.05 < res['lowestFoot'] < 0.15 and (CHAR == 'Perro' or 0.8 < res['holdHeight'] < 1.25), res)

    # 3. train: head-on crash; side bump stumbles and bounces back
    fresh(); pg.evaluate("__game.testSpawn('train', __game.G.lane, 6)")
    check('static train blocks head-on', wait_pass() == 'crashed')
    fresh(); pg.evaluate("__game.testSpawn('train', 0, -12)")  # beside the player, lane 0
    pg.keyboard.press('ArrowLeft'); time.sleep(0.6)
    g = pg.evaluate('({lane:__game.G.lane, st:__game.G.stumbleTimer, state:__game.G.state})')
    check('side bump into train stumbles and returns to lane', g['lane'] == 1 and g['st'] > 0 and g['state'] == 'playing', g)

    # 4. ramp lets the runner climb onto the train roof
    fresh(); pg.evaluate("__game.testSpawn('ramp', __game.G.lane, 4)")
    pg.wait_for_function("__game.G.py > 2.8 || __game.G.state !== 'playing'", timeout=20000)
    check('ramp carries runner onto train roof', pg.evaluate("__game.G.state === 'playing' && __game.G.py > 2.8"))

    # 5. input response: lane change registers immediately and motion starts next frame
    fresh()
    res = pg.evaluate("""() => new Promise(r => { const x0 = __game.G.px; const t0 = performance.now();
        window.dispatchEvent(new KeyboardEvent('keydown', {code:'ArrowRight'}));
        const laneNow = __game.G.lane; let frames = 0;
        const tick = () => { frames++; if (Math.abs(__game.G.px - x0) > 0.01 || frames > 10) r({laneNow, frames, ms: performance.now() - t0}); else requestAnimationFrame(tick); };
        requestAnimationFrame(tick); })""")
    check('keyboard lane change is applied synchronously and moves within 1 frame', res['laneNow'] == 2 and res['frames'] <= 1, res)

    # 6. collectibles are picked up
    fresh(); c0 = pg.evaluate('__game.G.coins'); pg.evaluate("__game.testCandy(__game.G.lane, 8)")
    pg.wait_for_function(f"__game.G.coins >= {c0} + 5 || __game.G.pz < -80", timeout=60000)
    check('candy collected while running', pg.evaluate(f'__game.G.coins >= {c0} + 5'), pg.evaluate('__game.G.coins'))
    pg.evaluate('__game.invincible = false')

    # 7. holidays in calendar order, blending at the end of each, then a new year
    seasons = pg.evaluate("[0, 640, 700, 1100, 1900, 2700, 3500, 4300, 5100, 5900, 6700, 7500, 8100].map(d => (__game.testSeason(d), __game.season))")
    names = [s_['name'] for s_ in seasons]
    check("Halloween → Day of the Dead → Thanksgiving → Powwow → Christmas → New Year's → Easter → Jungle → Desert → Space → Halloween",
          names == ['Halloween', 'Halloween', 'Day of the Dead', 'Day of the Dead', 'Thanksgiving', 'Powwow', 'Christmas', "New Year's", 'Easter', 'The Jungle', 'The Desert', 'Space', 'Halloween']
          and 0 < seasons[1]['blend'] < 0.5 < seasons[2]['blend'] < 1 and seasons[6]['mix'] == 1 and seasons[2]['holiday'] == 'dead', names)

    # 7b. the family house stands at the end of every holiday; the runner runs in and
    # comes back out in the next holiday
    pg.evaluate("__game.invincible = true; __game.start(); __game.teleport(700, true)")
    h0 = pg.evaluate('__game.house')
    check('family house loaded at the end of Halloween, door shut', h0['ready'] and h0['distance'] == 790 and h0['side'] == 1 and h0['door'] < 0.01, h0)
    pg.wait_for_function("__game.houseRun.phase === 'approach'", timeout=60000)
    hr = pg.evaluate('[__game.houseRun, __game.house]')
    check('house run starts: runner slows and the door opens', hr[0]['state'] == 'house' and hr[0]['next'] == 'Day of the Dead', hr)
    ex = hr[1]['exit']['position']
    check('door exit spot sits beside the track, facing it', ex[0] > 12 and abs(ex[1]) < 0.6 and abs(-ex[2] - 790) < 6 and hr[1]['exit']['forward'][0] < 0, hr[1]['exit'])
    pg.wait_for_function("__game.houseRun.phase === 'inside'", timeout=60000)
    inside = pg.evaluate("[__game.houseRun, document.getElementById('holiday-card').classList.contains('show'), document.querySelector('#holiday-card .hc-name').textContent]")
    check('runner goes inside the house and the next holiday is announced', not inside[0]['visible'] and abs(inside[0]['x'] - ex[0]) < 3 and inside[1] and inside[2] == 'Day of the Dead', inside)
    pg.wait_for_function("__game.G.state === 'playing'", timeout=60000)
    after = pg.evaluate('[__game.houseRun, __game.season, __game.G.speed, __game.G.lane]')
    check('runner comes back out onto the track in Day of the Dead', after[0]['visible'] and abs(after[0]['x'] - 2.4) < 0.3 and after[1]['holiday'] == 'dead' and after[2] >= 15 and after[3] == 2, after)
    pg.wait_for_function("-__game.G.pz > 840", timeout=60000)
    h2 = pg.evaluate('__game.house')
    check('house moves on to the end of the next holiday (left side), door shut', h2['slot'] == 1 and h2['distance'] == 1590 and h2['side'] == -1 and h2['door'] < 0.05, h2)
    pg.evaluate("__game.teleport(1520, true)")
    pg.wait_for_function("__game.houseRun.phase === 'toDoor'", timeout=60000)
    h3 = pg.evaluate('__game.house')
    check('left-side house: door opens and exit faces the track', h3['open'] and h3['exit']['position'][0] < -12 and h3['exit']['forward'][0] > 0, h3)
    pg.wait_for_function("__game.G.state === 'playing'", timeout=60000)
    check('second house run ends in Thanksgiving', pg.evaluate('__game.season.holiday') == 'thanksgiving')
    slots = pg.evaluate("[0,1,2,3,4].map(n => { __game.teleport([790,1590,2390,3190,3990][n] - 120, true); const h = __game.house; return [h.distance, h.side]; })")
    check('a house at the end of every holiday, alternating sides', [x[1] for x in slots] == [1, -1, 1, -1, 1] and [x[0] for x in slots] == [790, 1590, 2390, 3190, 3990], slots)
    blocked = 0
    for start in (660, 690, 720, 1460, 1500, 2280):
        pg.evaluate(f"__game.teleport({start})")
        blocked += pg.evaluate("""(() => { const D = __game.house.distance;
            return __game.obstacles.filter(o => !o.vz && -o.zMin > D - 70 && -o.zMax < D + 40).length; })()""")
    check('the street around the house is kept clear', blocked == 0, blocked)
    pg.evaluate('__game.invincible = false')

    # 7d. missions
    m0 = pg.evaluate('__game.missions')
    check('three everyday missions', len(m0['daily']) == 3 and len({d['text'] for d in m0['daily']}) == 3, m0['daily'])
    for _ in range(50): pg.evaluate("__game.missionsEvent('coin', {holiday: 'halloween'})")
    m1 = pg.evaluate('__game.missions')
    check('holiday mission: 50 Halloween candies earns 2 stars', dict(m1['holiday'])['halloween'] >= 1 and m1['stars'] >= m0['stars'] + 2, m1)
    time.sleep(0.3)
    check('mission complete pop-up shows', pg.evaluate("document.getElementById('toast').classList.contains('show')"))
    for _ in range(5): pg.evaluate("__game.missionsEvent('coin', {holiday: 'dead'})")
    check('other holidays do not count Halloween progress', dict(pg.evaluate('__game.missions')['holiday'])['dead'] == 0)

    # 7c. pause
    pg.evaluate("__game.start()"); time.sleep(0.4)
    pg.keyboard.press('KeyP'); z0 = pg.evaluate('__game.G.pz'); time.sleep(0.6)
    st = pg.evaluate('[__game.G.state, __game.G.pz, document.getElementById("paused").classList.contains("hidden")]')
    check('P pauses: runner stops and pause screen shows', st[0] == 'paused' and abs(st[1] - z0) < 0.01 and not st[2], st)
    pg.click('#resume-btn', force=True); time.sleep(0.4)
    st = pg.evaluate('[__game.G.state, __game.G.pz]')
    check('resume button continues the run', st[0] == 'playing' and st[1] < z0 - 1, st)
    pg.click('#pause-btn', force=True); time.sleep(0.2)
    check('pause button pauses', pg.evaluate('__game.G.state') == 'paused')
    pg.click('#quit-btn', force=True); time.sleep(0.2)
    check('main menu button returns to the menu', pg.evaluate('__game.G.state') == 'menu' and pg.evaluate('!document.getElementById("menu").classList.contains("hidden")'))

    # 7e0. Perro: a stumble brings him running, a second one and he catches you
    if CHAR != 'Perro':
        # wait until the run has really started and the runner is on the ground (slow
        # machines take longer, and the course can put the runner on a train roof)
        pg.evaluate("__game.invincible = false; __game.start()"); pg.wait_for_function("__game.G.state === 'playing'", timeout=20000)
        pg.evaluate("__game.teleport(60, true)"); pg.wait_for_function("__game.G.state === 'playing' && __game.G.grounded && __game.G.py < 0.05", timeout=20000)
        pg.evaluate("__game.testStumble()")
        try: pg.wait_for_function("__game.chaser.phase === 'chase' && __game.chaser.visible && (__game.chaser.pos[2] - __game.G.pz) < 4", timeout=6000)
        except Exception: pass
        c1 = pg.evaluate("[__game.chaser.phase, __game.chaser.visible, __game.chaser.pos[2] - __game.G.pz]")
        check('a stumble brings Perro running up behind you', c1[0] == 'chase' and c1[1] and 0 < c1[2] < 4, c1)
        pg.evaluate("__game.testStumble()")
        pg.wait_for_function("__game.G.state === 'over'", timeout=30000)
        check('second stumble while chased: Perro catches you', pg.evaluate("document.querySelector('#over .title').textContent") == 'PERRO GOT YOU!')
        pg.evaluate("__game.quitToMenu()"); time.sleep(0.3)

    # 7e1. skateboard power-up: grab it, ride, and the board takes one crash
    pg.evaluate("__game.invincible = false; __game.start()"); pg.wait_for_function("__game.G.state === 'playing'", timeout=20000)
    pg.evaluate("__game.teleport(60, true)"); pg.wait_for_function("__game.G.state === 'playing' && __game.G.grounded && __game.G.py < 0.05", timeout=20000)
    pg.evaluate("__game.testPickup(__game.G.lane, 12)")
    try: pg.wait_for_function("__game.ride.time > 5", timeout=6000)
    except Exception: pass
    r1 = pg.evaluate("__game.ride")
    check('grabbing the skateboard starts a ride', r1['time'] > 5, r1)
    pg.wait_for_function("__game.G.state === 'playing' && __game.G.grounded && __game.G.py < 0.05", timeout=20000)
    pg.evaluate("__game.testSpawn('low', __game.G.lane, 8)")
    try: pg.wait_for_function("__game.ride.time <= 0", timeout=6000)
    except Exception: pass
    time.sleep(0.2)
    r2 = pg.evaluate("[__game.G.state, __game.ride]")
    check('the board breaks instead of you on a crash', r2[0] == 'playing' and r2[1]['time'] <= 0, r2)
    pg.wait_for_function("__game.G.safe <= 0", timeout=10000); pg.wait_for_function("__game.G.state === 'playing' && __game.G.grounded && __game.G.py < 0.05", timeout=20000)
    pg.evaluate("__game.testSpawn('low', __game.G.lane, 10)")
    pg.wait_for_function("__game.G.state === 'over'", timeout=30000)
    check('without the board the next crash ends the run', True)
    pg.evaluate("__game.quitToMenu()"); time.sleep(0.3)

    # 7e. missions screen from the menu
    pg.click('#missions-btn', force=True); time.sleep(0.3)
    ms = pg.evaluate("[!document.getElementById('missions').classList.contains('hidden'), document.querySelectorAll('#missions .m-daily .mission').length, document.querySelectorAll('#missions .m-holiday').length, __game.G.state]")
    check('missions screen opens from the menu without starting a run', ms[0] and ms[1] == 3 and ms[2] == 10 and ms[3] == 'menu', ms)
    pg.click('#missions-close', force=True); time.sleep(0.3)
    check('missions screen closes back to the menu', pg.evaluate("document.getElementById('missions').classList.contains('hidden') && __game.G.state === 'menu'"))

    # 8. long run across every season with a simple autopilot; watch for leaks
    pg.evaluate("__game.invincible = true; __game.start()")
    pg.evaluate("""() => { window.__bot = setInterval(() => { const k = ['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'][Math.random()*4|0];
        window.dispatchEvent(new KeyboardEvent('keydown', {code:k})); }, 450); }""")
    samples = []
    t_end = time.time() + LONG
    jumps = [400, 1200, 2000, 2800, 3600]
    while time.time() < t_end:
        time.sleep(LONG / 10)
        if jumps and pg.evaluate('-__game.G.pz') < jumps[0]: pg.evaluate(f'__game.teleport({jumps.pop(0)})')
        elif jumps: jumps.pop(0)
        perf = pg.evaluate('__game.performance')
        heap = pg.evaluate('performance.memory ? Math.round(performance.memory.usedJSHeapSize/1e5)/10 : null')
        samples.append({'d': round(-pg.evaluate('__game.G.pz')), 'season': pg.evaluate('__game.season.name'), 'heapMB': heap, 'obs': pg.evaluate('__game.obstacles.length'), **perf})
    pg.evaluate('clearInterval(window.__bot)')
    for s_ in samples: print(json.dumps(s_))
    late = samples[len(samples)//2:]
    check("reached Christmas and New Year's during long run", any(s_['season'] == 'Christmas' for s_ in samples) and any(s_['season'] == "New Year's" for s_ in samples), [s_['season'] for s_ in samples])
    check('no page errors', not errors, errors)
    # each new holiday/area uploads its own models once; after that the counts must hold still:
    # go round the places already visited again and compare
    pg.evaluate("__game.invincible = true")
    last = []
    for d in [400, 2800, 3600, 4300, 5200, 1200, 3700, 4600]:
        if pg.evaluate("__game.G.state") != 'playing': pg.evaluate("__game.start()")
        pg.evaluate(f"__game.teleport({d})"); time.sleep(LONG / 20)
        last.append(pg.evaluate('__game.performance'))
    last = last[5:]
    check('GPU geometries stable (no leak)', max(s_['geometries'] for s_ in last) - min(s_['geometries'] for s_ in last) <= 4, [s_['geometries'] for s_ in samples])
    check('textures stable (no leak)', len({s_['textures'] for s_ in last}) == 1, [s_['textures'] for s_ in samples])
    check('obstacle count bounded', max(s_['obs'] for s_ in samples) < 40)
    check('candy slots never exhausted', min(min(s_['freeCandy'], s_['freeCanes']) for s_ in samples) > 20)
    check('draw calls under 110', max(s_['drawCalls'] for s_ in samples) < 110, max(s_['drawCalls'] for s_ in samples))
    heaps = [s_['heapMB'] for s_ in late if s_['heapMB']]
    if heaps: check('JS heap stable (<15 MB growth in second half)', max(heaps) - heaps[0] < 15, heaps)
    check('no page errors', not errors, errors)
    b.close()
print('FAILED:' if fails else 'ALL PASSED', fails)
sys.exit(1 if fails else 0)
