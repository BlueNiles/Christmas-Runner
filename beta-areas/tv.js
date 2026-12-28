// Holiday Rush party board for a TV browser (LG webOS and others).
// Written in plain older JavaScript (no modules, no async/await, no ?.) so that older TV
// browsers can run it. It makes a room, shows the QR code, lets the host start races and
// shows live progress and results. All the 3D runs on the phones.
(function () {
  'use strict';
  var API_KEY = 'AIzaSyDz_x2o9LyDkHntmDGspbC4nZk-yewkY8Q';
  var TEST = window.__rushTestBackend || null;
  var DB = TEST ? TEST + '/db' : 'https://holiday-rush-8d942-default-rtdb.firebaseio.com';
  var SIGNUP = TEST ? TEST + '/signUp' : 'https://identitytoolkit.googleapis.com/v1/accounts:signUp';
  var REFRESH = TEST ? TEST + '/token' : 'https://securetoken.googleapis.com/v1/token';
  var MODES = { timed: { label: 'Race home', secs: 300 }, last: { label: 'Last one standing', secs: 600 } };
  var LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
  var PORTRAITS = ['L', 'Cruz', 'Miles', 'Hoka', 'Perro'];

  function $(id) { return document.getElementById(id); }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function portrait(r) { return 'assets/portraits/' + (PORTRAITS.indexOf(r) >= 0 ? r : 'L') + '.webp'; }
  function store(k, v) { try { if (v === undefined) return JSON.parse(localStorage.getItem(k)); localStorage.setItem(k, JSON.stringify(v)); } catch (e) { return null; } }
  function ordinal(n) { var s = ['th', 'st', 'nd', 'rd'], v = n % 100; return n + (s[(v - 20) % 10] || s[v] || s[0]); }
  if (TEST) { window.__tv = {}; if (window.__tvSecs) MODES.timed.secs = window.__tvSecs; }

  // ------------------------------------------------------------ sign-in (anonymous)
  var auth = store('holidayRushTvAuth');
  function token() {
    var now = Date.now();
    if (auth && auth.exp > now + 60000) return Promise.resolve(auth);
    var req = auth && auth.refresh
      ? fetch(REFRESH + '?key=' + API_KEY, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: 'grant_type=refresh_token&refresh_token=' + encodeURIComponent(auth.refresh) })
        .then(function (r) { if (!r.ok) throw new Error('refresh'); return r.json(); })
        .then(function (j) { return { uid: j.user_id, token: j.id_token, refresh: j.refresh_token, exp: now + j.expires_in * 1000 }; })
      : Promise.reject(new Error('none'));
    return req.catch(function () {
      return fetch(SIGNUP + '?key=' + API_KEY, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{"returnSecureToken":true}' })
        .then(function (r) { return r.json(); })
        .then(function (j) { return { uid: j.localId, token: j.idToken, refresh: j.refreshToken, exp: now + j.expiresIn * 1000 }; });
    }).then(function (a) { auth = a; store('holidayRushTvAuth', a); return a; });
  }
  function call(method, path, body) {
    return token().then(function (a) {
      return fetch(DB + '/' + path + '.json?auth=' + encodeURIComponent(a.token), { method: method, body: body === undefined ? undefined : JSON.stringify(body) });
    }).then(function (r) { if (!r.ok) throw new Error(method + ' ' + r.status); return r.json(); });
  }
  var SV = { '.sv': 'timestamp' };

  // ------------------------------------------------------------ server clock
  var offset = 0;
  function serverNow() { return Date.now() + offset; }
  function syncClock(path) {
    var t0 = Date.now();
    return call('PUT', path, SV).then(function (v) { var t1 = Date.now(); offset = v - (t0 + t1) / 2; });
  }

  // ------------------------------------------------------------ live room
  var code = null, room = {}, es = null;
  function setAt(path, data, merge) {
    var ks = path.split('/').filter(function (k) { return k; });
    if (!ks.length) { room = merge ? Object.assign({}, room, data) : (data || {}); return; }
    var node = room;
    for (var i = 0; i < ks.length - 1; i++) { if (!node[ks[i]] || typeof node[ks[i]] !== 'object') node[ks[i]] = {}; node = node[ks[i]]; }
    var k = ks[ks.length - 1];
    if (merge) { node[k] = Object.assign({}, node[k] || {}); Object.keys(data || {}).forEach(function (kk) { if (data[kk] === null) delete node[k][kk]; else node[k][kk] = data[kk]; }); }
    else if (data === null) delete node[k]; else node[k] = data;
  }
  function watch() {
    if (es) es.close();
    token().then(function (a) {
      es = new EventSource(DB + '/rooms/' + code + '.json?auth=' + encodeURIComponent(a.token));
      function on(merge) { return function (e) { try { var m = JSON.parse(e.data); setAt(m.path, m.data, merge); $('status').textContent = 'Room ' + code + ' · connected'; render(); } catch (x) { /* ignore */ } }; }
      es.addEventListener('put', on(false));
      es.addEventListener('patch', on(true));
      es.addEventListener('auth_revoked', function () { setTimeout(watch, 500); });
      es.onerror = function () { $('status').textContent = 'Reconnecting…'; if (es.readyState === 2) setTimeout(watch, 2000); };
    }).catch(function () { $('status').textContent = 'No internet. Retrying…'; setTimeout(watch, 3000); });
  }

  function newCode() { var s = ''; for (var i = 0; i < 4; i++) s += LETTERS[Math.floor(Math.random() * LETTERS.length)]; return s; }
  function makeRoom(tries) {
    var c = newCode();
    return call('GET', 'rooms/' + c + '/meta').then(function (m) {
      if (m && Date.now() - (m.created || 0) < 12 * 3600e3 && tries < 6) return makeRoom(tries + 1);
      return token().then(function (a) {
        return call('PUT', 'rooms/' + c + '/meta', { state: 'lobby', created: SV, host: 'tv:' + a.uid, mode: 'timed', secs: 300, raceNo: 0 });
      }).then(function () { return c; });
    });
  }
  function openRoom() {
    var saved = store('holidayRushTvRoom');
    var fresh = new URLSearchParams(location.search).get('new');
    var start = saved && !fresh && Date.now() - saved.at < 12 * 3600e3
      ? call('GET', 'rooms/' + saved.code + '/meta').then(function (m) { return m ? saved.code : makeRoom(0); })
      : makeRoom(0);
    return start.then(function (c) {
      code = c; store('holidayRushTvRoom', { code: c, at: Date.now() });
      if (TEST) window.__tv.code = c;
      showJoin();
      return token().then(function (a) { return syncClock('rooms/' + c + '/live/' + a.uid + '/clock'); });
    }).then(watch);
  }
  function showJoin() {
    var url = new URL('./?room=' + code, location.href).href.replace('tv.html', '');
    $('code').textContent = code;
    $('url').textContent = url.replace(/^https?:\/\//, '');
    try {
      var qr = qrcode(0, 'M'); qr.addData(url); qr.make();
      $('qr').innerHTML = qr.createSvgTag({ cellSize: 8, margin: 0, scalable: true });
    } catch (e) { $('qr').textContent = url; }
  }

  // ------------------------------------------------------------ races
  function startRace(mode) {
    var m = room.meta || {};
    return call('PATCH', 'rooms/' + code + '/meta', {
      state: 'countdown', mode: mode, secs: MODES[mode].secs, raceNo: (m.raceNo || 0) + 1,
      seed: Math.floor(Math.random() * 2147483647), startAt: Math.round(serverNow() + 8000)
    }).catch(function () { $('status').textContent = 'Could not start. Check the internet.'; });
  }
  // Snowball Arena: a countdown with no race mode; items = teams (true) or everyone for themselves.
  var ARENA_SECS = 180;
  function startArena(teams) {
    var m = room.meta || {};
    return call('PATCH', 'rooms/' + code + '/meta', {
      state: 'countdown', mode: null, secs: ARENA_SECS, raceNo: (m.raceNo || 0) + 1,
      seed: Math.floor(Math.random() * 2147483647), startAt: Math.round(serverNow() + 8000), items: !!teams
    }).catch(function () { $('status').textContent = 'Could not start. Check the internet.'; });
  }
  // the family's runners in the order the phones number them (see src/arena.js)
  var FAM = ['Abel', 'Cruz', 'Hannia', 'Hoka', 'Isaiah', 'L', 'Lupe', 'Maria', 'Miles', 'Nicole', 'Pillo', 'Rico'];
  var FAM_NAME = { Rico: 'Rico Pancho' };
  var TEAM_CSS = ['#3a8fff', '#ff4d5e'];
  // everyone in the yard, from what the phones send: people by their own phone, computer players by the host phone
  function arenaPeople(meta) {
    var live = room.live || {}, players = room.players || {};
    var uids = Object.keys(players).sort(), host = uids[0], hl = live[host] && live[host].r === meta.raceNo ? live[host] : null;
    var out = [], teams = meta.items !== false, now = serverNow();
    var add = function (l, p, name, runner, slot, bot) {
      if (!l || l[p + 'x'] === undefined) return;
      out.push({ slot: slot, name: name, runner: runner, bot: bot, x: l[p + 'x'], z: l[p + 'z'], fr: !!l[p + 'fr'], team: teams ? slot % 2 : slot, src: l, p: p });
    };
    uids.forEach(function (u, i) {
      var l = live[u]; if (!l || l.r !== meta.raceNo || now - (l.t || 0) > 8000) return;
      add(l, '', players[u].name || '?', players[u].runner || 'L', i, false);
    });
    if (hl) for (var k = uids.length; k < 12; k++) {
      if (hl['b' + k + '_x'] === undefined) continue;
      var id = FAM[hl['b' + k + '_id']] || 'L';
      add(hl, 'b' + k + '_', FAM_NAME[id] || id, id, k, true);
    }
    // freezes: each person keeps count of who froze them (f<slot>)
    out.forEach(function (c) { c.freezes = 0; });
    out.forEach(function (v) { Object.keys(v.src).forEach(function (key) {
      if (key.indexOf(v.p + 'f') !== 0) return; var n = key.slice(v.p.length + 1); if (!/^\d+$/.test(n)) return;
      out.forEach(function (c) { if (c.slot === +n) c.freezes += v.src[key]; });
    }); });
    return { people: out, perro: hl && hl.pa && now - hl.pa < 3500 ? hl : null, giant: hl && hl.gon ? hl : null };
  }
  function drawYard(a) {
    var cv = $('yard'), g = cv.getContext('2d'), W = cv.width, H = cv.height;
    var HX = 10.5, HZ = 7.5, pad = 40, sx = (W - 2 * pad) / (2 * HX), sz = (H - 2 * pad) / (2 * HZ);
    var X = function (x) { return pad + (x + HX) * sx; }, Z = function (z) { return pad + (z + HZ) * sz; };
    g.clearRect(0, 0, W, H);
    g.fillStyle = '#f6f9ff'; g.fillRect(0, 0, W, H);
    g.fillStyle = '#c99a6a'; g.fillRect(pad * 2, 0, W - pad * 4, pad * 0.7); g.fillStyle = '#5a3d22'; g.font = '700 22px system-ui'; g.textAlign = 'center'; g.fillText('the house', W / 2, 22);
    g.strokeStyle = '#8a5a36'; g.lineWidth = 6; g.strokeRect(pad - 12, pad - 12, W - 2 * pad + 24, H - 2 * pad + 24);
    [[-5.2, 1.2, 1.25], [5.2, 1.2, 1.25], [0, -2.2, 1.5], [-6.5, -5.2, 1.0], [6.5, -5.2, 1.0]].forEach(function (w) {
      g.fillStyle = '#dfe9f7'; g.beginPath(); g.ellipse(X(w[0]), Z(w[1]), (w[2] + 0.15) * sx, 0.55 * sz, 0, 0, Math.PI * 2); g.fill();
    });
    if (a.giant) { g.fillStyle = '#9fd8ff'; g.beginPath(); g.arc(X(a.giant.gx), Z(a.giant.gz), 16, 0, Math.PI * 2); g.fill(); }
    if (a.perro) {
      var k = Math.min(1, (serverNow() - a.perro.pa) / 1000 * 8.5 / Math.max(1, Math.hypot(a.perro.ptx - a.perro.pfx, a.perro.ptz - a.perro.pfz)));
      g.font = '44px system-ui'; g.fillText('\uD83D\uDC15', X(a.perro.pfx + (a.perro.ptx - a.perro.pfx) * k), Z(a.perro.pfz + (a.perro.ptz - a.perro.pfz) * k) + 14);
    }
    a.people.forEach(function (c) {
      var x = X(c.x), y = Z(c.z), col = TEAM_CSS[c.team] || '#ffc31f';
      g.fillStyle = c.fr ? '#bfe6ff' : col; g.strokeStyle = '#fff'; g.lineWidth = 5;
      g.beginPath(); g.arc(x, y, 24, 0, Math.PI * 2); g.fill(); g.stroke();
      if (c.fr) { g.font = '28px system-ui'; g.fillText('\uD83E\uDDCA', x, y + 10); }
      g.font = '800 26px system-ui'; g.fillStyle = '#1b1640'; g.fillText(c.name + (c.freezes ? '  \u2744\uFE0F' + c.freezes : ''), x, y - 34);
    });
  }
  function arenaScore(a, meta) {
    if (meta.items === false) {
      var top = a.people.slice().sort(function (p, q) { return q.freezes - p.freezes; });
      return top.length ? esc(top[0].name) + ' leads with ' + top[0].freezes + ' \u2744\uFE0F' : '';
    }
    var s = [0, 0]; a.people.forEach(function (c) { s[c.team] += c.freezes; });
    return '<span style="color:' + TEAM_CSS[0] + '">Blue ' + s[0] + '</span> &ndash; <span style="color:' + TEAM_CSS[1] + '">' + s[1] + ' Red</span>';
  }
  function racers(raceNo) {
    var out = {}, live = room.live || {}, res = (room.results || {})[raceNo] || {}, players = room.players || {};
    Object.keys(live).forEach(function (u) { if (live[u] && live[u].r === raceNo) out[u] = { d: live[u].d || 0, a: live[u].a, t: live[u].t }; });
    Object.keys(res).forEach(function (u) { out[u] = out[u] || {}; out[u].result = res[u]; });
    return Object.keys(out).map(function (u) {
      var x = out[u], p = players[u] || x.result || {};
      var now = serverNow(), stale = !x.result && now - (x.t || 0) > 15000;
      return { uid: u, name: p.name || '?', runner: p.runner || 'L', d: Math.round(x.result ? x.result.d : x.d || 0),
        out: x.result ? !x.result.alive : stale, outAt: x.result ? x.result.outAt : 0, done: !!x.result || stale };
    });
  }
  function standings(raceNo, mode) {
    var list = racers(raceNo);
    if (mode === 'last') list.sort(function (a, b) { return (a.out - b.out) || (b.outAt - a.outAt) || (b.d - a.d); });
    else list.sort(function (a, b) { return (b.d - a.d) || (a.outAt - b.outAt); });
    return list;
  }

  // ------------------------------------------------------------ screens
  var view = '', dismissed = 0; // dismissed: the race whose results the host closed
  function show(v) { if (view === v) return; view = v; ['lobby', 'count', 'race', 'done', 'arena'].forEach(function (n) { $('v-' + n).classList.toggle('hidden', n !== v); }); focusFirst(); }
  function rowsHtml(list, mode, max) {
    var lead = list.length ? Math.max(1, list[0].d) : 1;
    return list.map(function (r, i) {
      var w = Math.max(2, Math.min(100, r.d / lead * 100));
      return '<div class="row' + (i === 0 ? ' first' : '') + (mode === 'last' && r.out ? ' out' : '') + '"><div class="rk">' + (i === 0 ? '&#128081;' : i + 1) +
        '</div><img src="' + portrait(r.runner) + '" alt=""><div class="nm">' + esc(r.name) + '</div><div class="bar"><i style="width:' + w + '%"></i></div><div class="m">' + r.d + ' m</div></div>';
    }).join('');
  }
  function render() {
    var meta = room.meta || {}, now = serverNow();
    if (TEST) { window.__tv.meta = meta; window.__tv.view = view; }
    var raceOn = meta.state === 'countdown' && meta.startAt, arena = !meta.mode;
    if (raceOn && now < meta.startAt) { show('count'); $('count-mode').textContent = arena ? '\u2744\uFE0F Snowball Arena' : (MODES[meta.mode] || MODES.timed).label; $('count-n').textContent = Math.ceil((meta.startAt - now) / 1000); return; }
    if (raceOn && arena) {
      var endsAt = meta.startAt + (meta.secs || ARENA_SECS) * 1000;
      if (now > endsAt + 4000) call('PATCH', 'rooms/' + code + '/meta', { state: 'done' }).catch(function () {});
      var a = arenaPeople(meta);
      if (TEST) window.__tv.arena = a.people.map(function (c) { return { name: c.name, team: c.team, freezes: c.freezes, fr: c.fr, bot: c.bot }; });
      show('arena');
      var left = Math.max(0, endsAt - now) / 1000; $('arena-clock').textContent = Math.floor(left / 60) + ':' + ('0' + Math.floor(left % 60)).slice(-2);
      $('arena-score').innerHTML = arenaScore(a, meta);
      drawYard(a);
      return;
    }
    if (meta.state === 'done' && meta.raceNo && meta.raceNo !== dismissed && arena) {
      var ar = arenaPeople(meta), ppl = ar.people.slice().sort(function (p, q) { return q.freezes - p.freezes; });
      show('done');
      if (meta.items !== false) {
        var t = [0, 0]; ppl.forEach(function (c) { t[c.team] += c.freezes; });
        $('done-title').innerHTML = t[0] === t[1] ? "It's a tie!" : (t[0] > t[1] ? '<span style="color:' + TEAM_CSS[0] + '">Blue</span>' : '<span style="color:' + TEAM_CSS[1] + '">Red</span>') + ' team wins! ' + t[0] + '&ndash;' + t[1];
      } else $('done-title').textContent = ppl[0] ? (ppl[1] && ppl[1].freezes === ppl[0].freezes ? "It's a tie!" : ppl[0].name + ' wins!') : 'Round over!';
      var ord = [1, 0, 2];
      $('podium').innerHTML = ord.map(function (i) { var r = ppl[i]; if (!r) return ''; return '<div class="pod p' + (i + 1) + '"><img src="' + portrait(r.runner) + '" alt="">' + esc(r.name) + ' \u2744\uFE0F' + r.freezes + '<div class="step">' + (i + 1) + '</div></div>'; }).join('');
      $('done-rows').innerHTML = '';
      return;
    }
    if (raceOn) {
      var list = standings(meta.raceNo, meta.mode);
      var timeUp = meta.mode === 'timed' && now > meta.startAt + meta.secs * 1000 + 4000;
      var allDone = list.length > 0 && list.every(function (x) { return x.done; }) && now > meta.startAt + 3000;
      if (timeUp || allDone) { call('PATCH', 'rooms/' + code + '/meta', { state: 'done' }).catch(function () {}); }
      show('race');
      $('race-mode').textContent = (MODES[meta.mode] || MODES.timed).label;
      if (meta.mode === 'timed') { var left = Math.max(0, meta.startAt + meta.secs * 1000 - now) / 1000; $('race-clock').textContent = Math.floor(left / 60) + ':' + ('0' + Math.floor(left % 60)).slice(-2); }
      else $('race-clock').textContent = list.filter(function (x) { return !x.out; }).length + ' still running';
      $('race-rows').innerHTML = rowsHtml(list, meta.mode) || '<p class="sub">Waiting for runners…</p>';
      renderFeed(meta.raceNo);
      return;
    }
    if (meta.state === 'done' && meta.raceNo && meta.raceNo !== dismissed) {
      var res = standings(meta.raceNo, meta.mode);
      show('done');
      $('done-title').textContent = res[0] ? res[0].name + ' wins!' : 'Race over!';
      var order = [1, 0, 2];
      $('podium').innerHTML = order.map(function (i) { var r = res[i]; if (!r) return ''; return '<div class="pod p' + (i + 1) + '"><img src="' + portrait(r.runner) + '" alt="">' + esc(r.name) + '<div class="step">' + (i + 1) + '</div></div>'; }).join('');
      $('done-rows').innerHTML = rowsHtml(res.slice(3), meta.mode);
      return;
    }
    show('lobby');
    $('items-tog').innerHTML = meta.items === false ? '&#127873; Throwing items: OFF' : '&#127873; Throwing items: ON';
    var players = room.players || {}, ids = Object.keys(players);
    $('players').innerHTML = ids.map(function (u) { var p = players[u]; return '<div class="pl"><img src="' + portrait(p.runner) + '" alt="">' + esc(p.name) + '</div>'; }).join('');
    $('lobby-hint').textContent = ids.length ? ids.length + ' player' + (ids.length > 1 ? 's' : '') + ' ready. Start a race when everyone is in!' : 'Waiting for players to join…';
    var board = Object.keys(room.board || {}).map(function (k) { return room.board[k]; }).sort(function (a, b) { return b.best - a.best; }).slice(0, 6);
    $('board-h').classList.toggle('hidden', !board.length);
    $('board').innerHTML = board.map(function (r, i) {
      return '<div class="row' + (i === 0 ? ' first' : '') + '"><div class="rk">' + (i === 0 ? '&#128081;' : i + 1) + '</div><img src="' + portrait(r.runner) + '" alt=""><div class="nm">' + esc(r.name) +
        '</div><div class="bar" style="background:none;font-size:2.2vh;opacity:.8">' + (r.wins ? r.wins + ' win' + (r.wins > 1 ? 's' : '') + ' · ' : '') + r.races + ' race' + (r.races > 1 ? 's' : '') + '</div><div class="m">' + r.best + ' m</div></div>';
    }).join('');
  }

  // sabotage: banners for the latest throws ("Uncle Joe hit Mom with a snowball!")
  var ITEMS = { web: ['\uD83D\uDD78\uFE0F', 'a spider web'], confetti: ['\uD83C\uDF8A', 'a confetti blast'], pie: ['\uD83E\uDD67', 'a pie'], snowball: ['\u2744\uFE0F', 'a snowball'],
    egg: ['\uD83E\uDD5A', 'an egg'], banana: ['\uD83C\uDF4C', 'a banana peel'], tumbleweed: ['\uD83C\uDF35', 'a tumbleweed'], meteor: ['\u2604\uFE0F', 'a meteor'], snowstorm: ['\uD83C\uDF28\uFE0F', 'a snowstorm'] };
  function renderFeed(raceNo) {
    var hits = (room.hits || {})[raceNo] || {}, res = (room.hitres || {})[raceNo] || {}, players = room.players || {}, now = serverNow();
    var outcome = {};
    Object.keys(res).forEach(function (k) { if (res[k] && res[k].hit) outcome[res[k].hit] = res[k].r; });
    var recent = Object.keys(hits).map(function (k) { return { k: k, h: hits[k] }; })
      .filter(function (x) { return x.h && now - (x.h.at || 0) < 4500; })
      .sort(function (a, b) { return b.h.at - a.h.at; }).slice(0, 3);
    $('feed').innerHTML = recent.map(function (x) {
      var it = ITEMS[x.h.item] || ['', 'something'], from = (players[x.k.split('_')[0]] || {}).name || 'Someone', to = (players[x.h.to] || {}).name || 'someone';
      var r = outcome[x.k], txt;
      if (r === 'dodged' || r === 'missed') txt = to + ' dodged ' + from + "'s " + it[1].replace(/^an? /, '') + '!';
      else if (r === 'blocked') txt = to + "'s shield blocked " + from + '!';
      else if (r === 'hit') txt = from + ' hit ' + to + ' with ' + it[1] + '!';
      else txt = from + ' threw ' + it[1] + ' at ' + to + '!';
      return '<div class="ban' + (r && r !== 'hit' ? ' miss' : '') + '">' + it[0] + ' ' + esc(txt) + '</div><br>';
    }).join('');
  }
  $('items-tog').onclick = function () { call('PATCH', 'rooms/' + code + '/meta', { items: (room.meta || {}).items === false }).catch(function () {}); };

  // remote control: arrow keys move between buttons, OK presses
  function buttons() { return Array.prototype.slice.call(document.querySelectorAll('button')).filter(function (b) { return b.offsetParent !== null; }); }
  function focusFirst() { setTimeout(function () { var b = buttons(); if (b.length && buttons().indexOf(document.activeElement) < 0) b[0].focus(); }, 50); }
  document.addEventListener('keydown', function (e) {
    var b = buttons(), i = b.indexOf(document.activeElement);
    if (e.keyCode === 37 || e.keyCode === 38) { b[(i - 1 + b.length) % b.length].focus(); e.preventDefault(); }
    if (e.keyCode === 39 || e.keyCode === 40) { b[(i + 1) % b.length].focus(); e.preventDefault(); }
  });
  $('start-timed').onclick = $('again-timed').onclick = function () { startRace('timed'); };
  $('start-last').onclick = $('again-last').onclick = function () { startRace('last'); };
  $('start-arena').onclick = $('again-arena').onclick = function () { startArena((room.meta || {}).items !== false || this.id === 'start-arena'); };
  $('start-arena-ffa').onclick = function () { startArena(false); };
  $('stop-race').onclick = $('stop-arena').onclick = function () {
    if (!window.confirm('Stop this for everyone and go back to the lobby?')) return;
    call('PATCH', 'rooms/' + code + '/meta', { state: 'lobby' }).catch(function () {});
  };
  $('to-lobby').onclick = function () { dismissed = (room.meta || {}).raceNo || 0; render(); };

  setInterval(function () { if (code) render(); }, 250);
  openRoom().catch(function (e) { $('status').textContent = 'Could not connect: ' + e.message; });
})();
