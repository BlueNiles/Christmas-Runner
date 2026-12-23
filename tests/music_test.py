import time, base64, json
from playwright.sync_api import sync_playwright
ok=True
def check(n,c,i=''):
    global ok; ok&=bool(c); print('PASS' if c else 'FAIL', n, i)
with sync_playwright() as p:
    b = p.chromium.launch(args=['--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--autoplay-policy=no-user-gesture-required'])
    pg = b.new_page(viewport={'width': 844, 'height': 390}); errs=[]; pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.goto('http://127.0.0.1:8000/'); pg.wait_for_function("window.__game && __game.model.status==='ready'", timeout=180000)
    pg.locator('#play-btn').click(force=True); pg.wait_for_function("__game.G.state==='playing'")
    pg.evaluate("__game.invincible = true"); time.sleep(1)
    check('music plays Halloween tune', pg.evaluate("__game.music.playing") == 'halloween', pg.evaluate("__game.music"))
    for d, want in [(4300,'jungle'),(5100,'desert'),(5900,'space'),(2500,'christmas')]:
        pg.evaluate(f"__game.teleport({d}, true)"); time.sleep(1)
        check(f'{want} tune at {d} m', pg.evaluate("__game.music.playing") == want, pg.evaluate("__game.music"))
    pg.locator('#music-btn').click(force=True); time.sleep(0.2)
    check('music button turns it off and remembers', pg.evaluate("__game.music.on") == False and pg.evaluate("localStorage.getItem('holidayRushMusic')") == 'off' and pg.evaluate("__game.G.state") == 'playing')
    pg.locator('#music-btn').click(force=True)
    check('and back on', pg.evaluate("__game.music.on") == True)
    # render 16 s of every tune offline so they can be listened to
    out = pg.evaluate("""async () => {
      const { Music, SONGS } = await import('./src/music.js');
      const res = {};
      for (const id of Object.keys(SONGS)) {
        const secs = 16, rate = 32000, off = new OfflineAudioContext(1, rate * secs, rate);
        const m = new Music(); m.on = true; m.attach(off); clearInterval(m.timer);
        m.play(id); const c = m.cur; c.gain.gain.cancelScheduledValues(0); c.gain.gain.value = 1;
        const sd = 60 / c.song.bpm / 2; let t = 0.05, i = 0;
        while (t < secs) { m._step(c, i % c.song.total, t, sd); i++; t += sd; }
        const buf = await off.startRendering(), d = buf.getChannelData(0);
        let peak = 0; for (const v of d) peak = Math.max(peak, Math.abs(v));
        const pcm = new Int16Array(d.length); for (let k = 0; k < d.length; k++) pcm[k] = Math.max(-1, Math.min(1, d[k] / Math.max(peak, 0.01) * 0.89)) * 32767;
        let s = ''; const u8 = new Uint8Array(pcm.buffer); for (let k = 0; k < u8.length; k += 0x8000) s += String.fromCharCode(...u8.subarray(k, k + 0x8000));
        res[id] = { peak, b64: btoa(s) };
      }
      return res; }""")
    for k,v in out.items():
        open(f'/tmp/song_{k}.raw','wb').write(base64.b64decode(v['b64']))
        check(f'{k} tune makes sound', v['peak'] > 0.05, round(v['peak'],3))
    check('no page errors', not errs, errs)
    b.close()
print('ALL PASSED' if ok else 'SOME FAILED')
