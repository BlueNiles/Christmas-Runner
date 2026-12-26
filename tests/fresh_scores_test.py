# Fresh start of the high scores: old entries are hidden, new runs post as new entries,
# and each phone's old BEST is forgotten once.
import json, sys, time
from playwright.sync_api import sync_playwright
ok = True
def check(name, cond, info=''):
    global ok; ok &= bool(cond); print('PASS' if cond else 'FAIL', name, info, flush=True)
def doc(name, score, pid, at):
    f = {'name': {'stringValue': name}, 'score': {'integerValue': str(score)}, 'character': {'stringValue': 'L'}, 'holiday': {'stringValue': 'Christmas'},
         'uid': {'stringValue': 'u_' + name}, 'pid': {'stringValue': pid}, 'at': {'timestampValue': at}}
    return {'document': {'fields': f}}
ROWS = [doc('Old', 9000, 'old', '2026-12-20T10:00:00Z'), doc('Older', 8000, 'olderx1', '2026-12-26T02:00:00Z'), doc('Tia', 1200, 'tiax1', '2026-12-26T03:10:00Z')]
commits = []
with sync_playwright() as p:
    b = p.chromium.launch(args=['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'])
    pg = b.new_page()
    pg.route('https://firestore.googleapis.com/**', lambda r: (commits.append(r.request.post_data) if ':commit' in r.request.url else None, r.fulfill(status=200, content_type='application/json', body=json.dumps(ROWS if ':runQuery' in r.request.url else {})))[1])
    pg.route('https://identitytoolkit.googleapis.com/**', lambda r: r.fulfill(status=200, content_type='application/json', body=json.dumps({'localId': 'me', 'idToken': 't', 'refreshToken': 'r', 'expiresIn': '3600'})))
    pg.add_init_script("if (!sessionStorage.getItem('x')) { sessionStorage.setItem('x','1'); localStorage.setItem('subwayRushBest','5000'); }")
    pg.goto('http://127.0.0.1:8000/'); pg.wait_for_function("window.__game && __game.model.status==='ready'", timeout=120000)
    check('old BEST on this phone is cleared', pg.evaluate("localStorage.getItem('subwayRushBest')") in (None, '0'), pg.evaluate("localStorage.getItem('subwayRushBest')"))
    pg.reload(); pg.wait_for_function("window.__game", timeout=60000)
    pg.evaluate("localStorage.setItem('subwayRushBest','700')"); pg.reload(); pg.wait_for_function("window.__game", timeout=60000)
    check('a new BEST after the reset is kept', pg.evaluate("localStorage.getItem('subwayRushBest')") == '700')
    rows = pg.evaluate("import('./src/leaderboard.js').then((m) => m.top('all', 10))")
    check('only scores from after the reset show', [r['name'] for r in rows] == ['Tia'], rows)
    check('their ids are the plain player ids', rows and rows[0]['pid'] == 'tia', rows)
    pg.evaluate("import('./src/leaderboard.js').then((m) => m.submit({ name: 'Abel', score: 500, character: 'Abel', holiday: 'Halloween', coins: 3, secs: 30 }))")
    time.sleep(1)
    check('new runs are saved as new entries', commits and all('Abel_abelx1' in c for c in commits), commits[:1])
    b.close()
print('ALL PASS' if ok else 'SOME FAILED'); sys.exit(0 if ok else 1)
