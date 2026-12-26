// Music and ambience, all made by the game's own little synthesiser (no audio files):
// an original tune for every holiday and area, played in a bright arcade style, plus
// background sounds for the adventure areas. Every melody here is written for this game.
//
// Song format: one token per eighth note. Lead tokens are note names (C5, F#4, Bb5),
// '-' holds the previous note, '.' is a rest. Chords are one per bar. Bass and arp
// patterns use R (root), 5 (fifth), 8 (octave) or chord-tone indexes 0-3.

const NOTE = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
const midi = (n) => { const m = /^([A-G])([#b]?)(-?\d)$/.exec(n); return 12 * (+m[3] + 1) + NOTE[m[1]] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0); };
const hz = (m) => 440 * Math.pow(2, (m - 69) / 12);
function chordTones(name) {
  const m = /^([A-G][#b]?)(m7|maj7|m|7)?$/.exec(name);
  const root = midi(m[1] + '3') - 12 * 0;
  const q = m[2] || '';
  const third = q.startsWith('m') && q !== 'maj7' ? 3 : 4;
  const sev = q === '7' || q === 'm7' ? 10 : q === 'maj7' ? 11 : 12;
  return [root, root + third, root + 7, root + sev];
}
const split = (s) => s.trim().split(/\s+/);

// ---------------------------------------------------------------- the songs
export const SONGS = {
  halloween: { // "Pumpkin Patch Creep"
    bpm: 128, steps: 8, lead: { wave: 'square', vol: 0.05, a: 0.005, d: 0.18, s: 0.45, cut: 2600, vib: 5 },
    arpWave: 'triangle', arpVol: 0.025, bassWave: 'triangle', bassVol: 0.068,
    chords: 'Dm Dm Gm A Dm Bb A Dm', bass: 'R.R.5.R.', arp: '0.1.2.1.',
    drums: { kick: 'x...x...', snare: '..x...x.', hat: '.x.x.x.x' }, bell: true,
    melody: `D5 . A4 . D5 F5 E5 D5   C#5 . D5 . A4 - - .   G4 . Bb4 D5 C5 Bb4 A4 G4   A4 . C#5 E5 A5 - G5 E5
             F5 . E5 D5 A4 . D5 F5   Bb5 - A5 G5 F5 - D5 .   E5 F5 E5 D5 C#5 . A4 .   D5 - - . . . . .`,
  },
  dead: { // "Marigold Waltz" (3/4)
    bpm: 150, steps: 6, lead: { wave: 'sawtooth', vol: 0.035, a: 0.01, d: 0.2, s: 0.6, cut: 2200, vib: 6 },
    arpWave: 'square', arpVol: 0.018, bassWave: 'triangle', bassVol: 0.075,
    chords: 'G G D7 D7 D7 D7 G G G G7 C C G D7 G G', bass: 'R.....', arp: '..012.',
    drums: { kick: 'x.....', wood: '..x.x.', shaker: 'xxxxxx' },
    melody: `B4 - D5 - G5 -   F#5 - E5 - D5 -   C5 - A4 - F#4 -   A4 - - - . .
             C5 - E5 - A5 -   G5 - F#5 - E5 -   D5 - B4 - G4 -   B4 - - - . .
             D5 E5 D5 - B4 -   F5 - - - D5 -   E5 F5 E5 - C5 -   G5 - - - E5 -
             D5 - B4 - D5 -   C5 - A4 - F#4 -   G4 - B4 - D5 -   G5 - - - . .`,
  },
  thanksgiving: { // "Harvest Hoedown"
    bpm: 132, steps: 8, lead: { wave: 'sawtooth', vol: 0.032, a: 0.02, d: 0.1, s: 0.7, cut: 3200, vib: 7 },
    arpWave: 'square', arpVol: 0.015, bassWave: 'triangle', bassVol: 0.075,
    chords: 'F F Bb F F C C F', bass: 'R.5.R.5.', arp: '.0.1.2.1',
    drums: { kick: 'x...x...', snare: '..x...x.', hat: 'x.x.x.x.' },
    melody: `F5 E5 F5 A5 C6 - A5 F5   G5 F5 E5 D5 C5 - - .   D5 - F5 - Bb5 - A5 G5   A5 G5 F5 - C5 - F5 .
             A5 - A5 G5 F5 - A5 -   G5 - E5 - C5 D5 E5 G5   Bb5 A5 G5 F5 E5 - G5 -   F5 - C5 - F5 - - .`,
  },
  powwow: { // "Gathering Day" (an original tune: a steady big-drum beat under a bright melody)
    bpm: 124, steps: 8, lead: { wave: 'whistle', vol: 0.055, a: 0.03, d: 0.12, s: 0.75, vib: 5 },
    arpWave: 'pluck', arpVol: 0.035, bassWave: 'triangle', bassVol: 0.07,
    chords: 'Am Am C G Am F G Am', bass: 'R...R.5.', arp: '0.2.1.2.',
    drums: { tom: 'x.x.x.x.', tomHi: '.x...x..', shaker: 'xxxxxxxx' },
    melody: `A5 - A5 - C6 - A5 G5   E5 - G5 - A5 - - .   C6 - D6 C6 A5 - G5 -   G5 - E5 - D5 - - .
             E5 - G5 A5 C6 - A5 -   F5 - A5 - C6 - D6 -   E6 - D6 C6 A5 - G5 E5   A5 - - - E5 - A5 .`,
  },
  newyear: { // "Midnight Countdown"
    bpm: 150, steps: 8, lead: { wave: 'square', vol: 0.045, a: 0.005, d: 0.16, s: 0.5, cut: 4200 },
    arpWave: 'triangle', arpVol: 0.03, bassWave: 'triangle', bassVol: 0.07,
    chords: 'C G Am F C G F G', bass: 'R.R.5.R.', arp: '0123.21.',
    drums: { kick: 'x...x...', snare: '..x...x.', hat: 'x.x.x.x.', clap: '......x.' }, bell: true,
    melody: `G5 - C6 - G5 - E5 G5   D6 - B5 - G5 - - .   E5 - A5 - C6 - B5 A5   F5 - A5 - C6 - - .
             C6 - B5 - A5 - G5 -   G5 A5 B5 - D6 - B5 -   A5 - G5 - F5 - A5 -   G5 - - - C6 - - .`,
  },
  christmas: { // "Sleigh Lights"
    bpm: 160, steps: 8, lead: { wave: 'triangle', vol: 0.07, a: 0.005, d: 0.25, s: 0.4, cut: 6000 },
    arpWave: 'square', arpVol: 0.014, bassWave: 'triangle', bassVol: 0.068,
    chords: 'C Am F G C Am Dm G C C7 F Fm C G C C', bass: 'R...5...', arp: '0.2.1.2.',
    drums: { kick: 'x...x...', snare: '..x...x.', jingle: 'xxxxxxxx' }, bell: true,
    melody: `E5 - G5 - C6 - G5 -   A5 - E5 - C5 - E5 -   F5 - A5 - C6 - A5 G5   G5 - - - D5 - - .
             E5 F5 G5 - E5 - C5 -   E5 D5 C5 - A4 - C5 -   D5 - F5 - A5 - G5 F5   E5 - D5 - - - . .
             G5 - G5 - E6 - D6 C6   Bb5 - - - G5 - E5 -   A5 - C6 - F6 - E6 D6   C6 - Ab5 - F5 - - .
             E5 G5 C6 - B5 C6 D6 -   B5 - G5 - D5 - F5 -   E5 - C5 - G5 - E5 -   C6 - - - . . . .`,
  },
  easter: { // "Spring Hop"
    bpm: 120, steps: 8, lead: { wave: 'triangle', vol: 0.07, a: 0.02, d: 0.15, s: 0.6, cut: 5000, vib: 5 },
    arpWave: 'sine', arpVol: 0.03, bassWave: 'triangle', bassVol: 0.06,
    chords: 'G Em C D G Em Am D', bass: 'R...R.5.', arp: '0120.21.',
    drums: { kick: 'x.......', hat: 'x.x.x.x.', clap: '....x...' },
    melody: `D5 . G5 . B5 A5 G5 .   E5 . G5 . B5 - A5 G5   E5 - G5 E5 C5 . E5 .   F#5 - A5 - D6 - - .
             B5 A5 G5 . D5 . G5 .   G5 F#5 E5 . B4 . E5 .   A5 G5 E5 C5 D5 E5 F#5 .   G5 - - . D5 . G4 .`,
  },
  jungle: { // "Canopy Drums"
    bpm: 112, steps: 8, lead: { wave: 'marimba', vol: 0.09 },
    arpWave: 'marimba', arpVol: 0.035, bassWave: 'triangle', bassVol: 0.068,
    chords: 'Am Am G Am Am C G Am', bass: 'R..R..5.', arp: '2...0...',
    drums: { tom: 'x..x..x.', tomHi: '..x...x.', shaker: '.x.x.x.x', wood: 'x.......' },
    melody: `A4 C5 E5 . A5 G5 E5 .   D5 E5 C5 . A4 - - .   G4 B4 D5 . G5 E5 D5 .   E5 . D5 C5 A4 - G4 .
             A4 . C5 D5 E5 . G5 .   E5 G5 A5 . G5 E5 C5 .   D5 E5 D5 B4 G4 . A4 .   A4 - - . E5 . A5 .`,
  },
  desert: { // "Dusty Gallop"
    bpm: 140, steps: 8, lead: { wave: 'whistle', vol: 0.06, a: 0.03, d: 0.1, s: 0.8, vib: 6 },
    arpWave: 'pluck', arpVol: 0.05, bassWave: 'triangle', bassVol: 0.075,
    chords: 'Em Em D Em C D B7 Em', bass: 'R.5.R.5.', arp: '0.12.21.',
    drums: { wood: 'x.xx.xx.', kick: 'x...x...' },
    melody: `E5 - - B4 E5 - G5 -   F#5 - E5 - B4 - - .   D5 - - A4 D5 - F#5 -   E5 - - - . . B4 .
             C5 - E5 - G5 - E5 -   D5 - F#5 - A5 - F#5 -   D#5 - F#5 - B5 - A5 -   G5 - F#5 - E5 - - .`,
  },
  space: { // "Moonbase Drift"
    bpm: 96, steps: 8, lead: { wave: 'sine', vol: 0.07, a: 0.06, d: 0.3, s: 0.7, vib: 4 }, echo: true,
    arpWave: 'square', arpVol: 0.016, bassWave: 'sine', bassVol: 0.075, pad: true,
    chords: 'Cmaj7 D Cmaj7 D Am7 Bm7 Cmaj7 D', bass: 'R.......', arp: '01230123',
    drums: { kick: 'x.......', blip: '......x.' },
    melody: `E5 - - - G5 - - -   F#5 - - - A5 - - -   B5 - - - G5 - E5 -   D5 - - - - - . .
             C6 - - - B5 - A5 -   F#5 - - - D5 - - -   E5 - G5 - B5 - - -   A5 - - - - - . .`,
  },
};

// Turn a song into events: lead notes with their lengths, chords per bar.
function compile(song) {
  const toks = split(song.melody), lead = [];
  for (let i = 0; i < toks.length; i++) {
    const t = toks[i];
    if (t === '-' || t === '.') continue;
    let len = 1; while (toks[i + len] === '-') len++;
    lead.push({ step: i, len, m: midi(t) });
  }
  const chords = split(song.chords).map(chordTones);
  return { ...song, leadEv: lead, chordList: chords, total: chords.length * song.steps };
}
const COMPILED = Object.fromEntries(Object.entries(SONGS).map(([k, s]) => [k, compile(s)]));

// ---------------------------------------------------------------- player
export class Music {
  constructor() {
    this.ctx = null; this.on = true; this.cur = null; this.want = null;
    try { this.on = localStorage.getItem('holidayRushMusic') !== 'off'; } catch { /* private mode */ }
  }
  // call with the game's AudioContext once the player has tapped
  attach(ctx) {
    if (this.ctx || !ctx) return;
    this.ctx = ctx;
    this.out = ctx.createGain(); this.out.gain.value = this.on ? 1 : 0;
    const comp = ctx.createDynamicsCompressor(); comp.threshold.value = -18; comp.ratio.value = 4;
    this.out.connect(comp).connect(ctx.destination);
    this.duck = ctx.createGain(); this.duck.connect(this.out);   // tunnels muffle the music
    this.lp = ctx.createBiquadFilter(); this.lp.type = 'lowpass'; this.lp.frequency.value = 20000;
    this.lp.connect(this.duck);
    this.amb = ctx.createGain(); this.amb.gain.value = 0.9; this.amb.connect(this.out);
    // a short echo for the space tune
    this.echoIn = ctx.createGain(); const dl = ctx.createDelay(1); dl.delayTime.value = 60 / 96 * 0.75;
    const fb = ctx.createGain(); fb.gain.value = 0.35; const wet = ctx.createGain(); wet.gain.value = 0.5;
    this.echoIn.connect(dl); dl.connect(fb).connect(dl); dl.connect(wet).connect(this.lp);
    this.noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const d = this.noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    this.timer = setInterval(() => this._tick(), 25);
    if (this.want) this.play(this.want);
  }
  setOn(v) {
    this.on = v;
    try { localStorage.setItem('holidayRushMusic', v ? 'on' : 'off'); } catch { /* private mode */ }
    if (this.out) this.out.gain.setTargetAtTime(v ? 1 : 0, this.ctx.currentTime, 0.05);
  }
  // id: a holiday/area id, or null for silence. Crossfades from whatever is playing.
  play(id) {
    this.want = id;
    if (!this.ctx || (this.cur?.id === id && !this.cur.fading)) return;
    const t = this.ctx.currentTime;
    if (this.cur) { const old = this.cur; old.fading = true; old.gain.gain.setTargetAtTime(0, t, 0.35); setTimeout(() => old.gain.disconnect(), 2500); }
    this.cur = null;
    if (!id || !COMPILED[id]) return;
    const g = this.ctx.createGain(); g.gain.value = 0; g.gain.setTargetAtTime(1, t + 0.05, 0.4); g.connect(this.lp);
    this.cur = { id, song: COMPILED[id], gain: g, step: 0, next: t + 0.1 };
  }
  // 0 = outside, 1 = deep in a tunnel
  setTunnel(k) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this.lp.frequency.setTargetAtTime(20000 - 19300 * k, t, 0.1);
    this.duck.gain.setTargetAtTime(1 - 0.45 * k, t, 0.1);
    if (k > 0.05 && !this.rumble) {
      const src = this.ctx.createBufferSource(); src.buffer = this.noise; src.loop = true;
      const f = this.ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 160;
      const g = this.ctx.createGain(); g.gain.value = 0;
      src.connect(f).connect(g).connect(this.out); src.start();
      this.rumble = { src, g };
    }
    if (this.rumble) {
      this.rumble.g.gain.setTargetAtTime(0.22 * k, t, 0.1);
      if (k < 0.01) { const r = this.rumble; this.rumble = null; r.g.gain.setTargetAtTime(0, t, 0.05); setTimeout(() => r.src.stop(), 400); }
    }
  }
  // background sounds for the areas: weights {jungle, desert, space}
  setAmbience(w) { this.ambW = w; }

  // ---------------------------------------------------------------- scheduling
  _tick() {
    const ctx = this.ctx, now = ctx.currentTime;
    const c = this.cur;
    if (c) {
      const stepDur = 60 / c.song.bpm / 2;
      while (c.next < now + 0.12) { this._step(c, c.step, c.next, stepDur); c.step = (c.step + 1) % c.song.total; c.next += stepDur; }
      if (c.next < now - 0.5) c.next = now + 0.05; // tab was asleep
    }
    this._ambience(now);
  }
  _step(c, i, t, sd) {
    const s = c.song, out = c.gain, steps = s.steps, bar = Math.floor(i / steps), k = i % steps;
    const ch = s.chordList[bar];
    for (const e of s.leadEv) if (e.step === i) this._lead(s.lead, hz(e.m), t, e.len * sd, s.echo ? [out, this.echoIn] : [out]);
    const b = s.bass[k % s.bass.length];
    if (b !== '.') this._tone(s.bassWave, hz(ch[0] - 12 + (b === '5' ? 7 : b === '8' ? 12 : 0)), t, sd * 1.6, s.bassVol, out, 0.005, 0.5);
    const a = s.arp[k % s.arp.length];
    if (a !== '.') this._inst(s.arpWave, hz(ch[+a] + 12), t, sd * 0.9, s.arpVol, out);
    if (s.pad && k === 0) for (const m of ch.slice(0, 3)) this._pad(hz(m + 12), t, sd * steps, out);
    if (s.bell && k === 0 && bar % 2 === 0) this._inst('bell', hz(ch[2] + 24), t, 1.2, 0.02, out);
    const D = s.drums;
    for (const name in D) if (D[name][k] === 'x') this._drum(name, t, out);
  }
  _env(g, t, vol, a, d, s, len, rel = 0.06) {
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(vol, t + a);
    g.gain.setTargetAtTime(vol * s, t + a, d / 3);
    g.gain.setTargetAtTime(0.0001, t + Math.max(a, len), rel);
  }
  _tone(wave, f, t, len, vol, out, a = 0.01, s = 0.6) {
    const ctx = this.ctx, o = ctx.createOscillator(), g = ctx.createGain();
    o.type = wave; o.frequency.value = f;
    this._env(g, t, vol, a, 0.1, s, len * 0.85);
    o.connect(g).connect(out); o.start(t); o.stop(t + len + 0.4);
  }
  _lead(L, f, t, len, outs) {
    if (L.wave === 'marimba') return this._inst('marimba', f, t, len, L.vol, outs[0]);
    const ctx = this.ctx, o = ctx.createOscillator(), g = ctx.createGain();
    o.type = L.wave === 'whistle' ? 'sine' : L.wave; o.frequency.value = f;
    if (L.vib) { // a little vibrato that comes in after the attack
      const lfo = ctx.createOscillator(), lg = ctx.createGain(); lfo.frequency.value = L.vib; lg.gain.setValueAtTime(0, t); lg.gain.linearRampToValueAtTime(f * 0.012, t + 0.25);
      lfo.connect(lg).connect(o.frequency); lfo.start(t); lfo.stop(t + len + 0.4);
    }
    let node = o;
    if (L.cut) { const fl = ctx.createBiquadFilter(); fl.type = 'lowpass'; fl.frequency.value = L.cut; o.connect(fl); node = fl; }
    this._env(g, t, L.vol, L.a ?? 0.01, L.d ?? 0.15, L.s ?? 0.6, len * 0.92);
    node.connect(g); for (const out of outs) g.connect(out);
    o.start(t); o.stop(t + len + 0.5);
  }
  _inst(kind, f, t, len, vol, out) {
    const ctx = this.ctx;
    if (kind === 'marimba' || kind === 'bell') {
      const ratios = kind === 'marimba' ? [1, 4] : [1, 2.76, 5.4];
      const dec = kind === 'marimba' ? 0.35 : 1.1;
      ratios.forEach((r, i) => {
        const o = ctx.createOscillator(), g = ctx.createGain(); o.type = 'sine'; o.frequency.value = f * r;
        const v = vol / (1 + i * 2.5);
        g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dec / (1 + i));
        o.connect(g).connect(out); o.start(t); o.stop(t + dec + 0.1);
      });
      return;
    }
    if (kind === 'pluck') {
      const o = ctx.createOscillator(), g = ctx.createGain(), fl = ctx.createBiquadFilter();
      o.type = 'sawtooth'; o.frequency.value = f; fl.type = 'lowpass'; fl.frequency.setValueAtTime(3000, t); fl.frequency.exponentialRampToValueAtTime(300, t + 0.25);
      g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.3);
      o.connect(fl).connect(g).connect(out); o.start(t); o.stop(t + 0.35);
      return;
    }
    this._tone(kind, f, t, len, vol, out, 0.005, 0.3);
  }
  _pad(f, t, len, out) {
    const ctx = this.ctx, g = ctx.createGain(), fl = ctx.createBiquadFilter();
    fl.type = 'lowpass'; fl.frequency.value = 900;
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.018, t + len * 0.4); g.gain.linearRampToValueAtTime(0.0001, t + len * 1.05);
    for (const det of [-6, 6]) { const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = f; o.detune.value = det; o.connect(fl); o.start(t); o.stop(t + len * 1.1); }
    fl.connect(g).connect(out);
  }
  _noise(t, len, vol, type, freq, out, q = 1) {
    const ctx = this.ctx, src = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    src.buffer = this.noise; f.type = type; f.frequency.value = freq; f.Q.value = q;
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + len);
    src.connect(f).connect(g).connect(out); src.start(t, Math.random() * 0.5); src.stop(t + len + 0.05);
    return { src, f, g };
  }
  _drum(name, t, out) {
    const ctx = this.ctx;
    const thump = (f0, f1, len, vol) => {
      const o = ctx.createOscillator(), g = ctx.createGain(); o.type = 'sine';
      o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + len);
      g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + len);
      o.connect(g).connect(out); o.start(t); o.stop(t + len + 0.05);
    };
    switch (name) {
      case 'kick': thump(130, 45, 0.22, 0.15); break;
      case 'snare': this._noise(t, 0.14, 0.09, 'bandpass', 1900, out, 0.8); thump(220, 160, 0.07, 0.05); break;
      case 'clap': this._noise(t, 0.12, 0.07, 'bandpass', 1400, out, 1.5); break;
      case 'hat': this._noise(t, 0.04, 0.035, 'highpass', 7500, out); break;
      case 'shaker': this._noise(t, 0.07, 0.025, 'highpass', 5500, out); break;
      case 'jingle': this._noise(t, 0.09, 0.03, 'bandpass', 9000, out, 4); if (Math.random() < 0.5) this._inst('bell', 2600 + Math.random() * 600, t, 0.2, 0.006, out); break;
      case 'wood': thump(900, 700, 0.05, 0.07); break;
      case 'tom': thump(150, 90, 0.25, 0.16); break;
      case 'tomHi': thump(240, 160, 0.16, 0.1); break;
      case 'blip': this._tone('square', 1760, t, 0.05, 0.015, out); break;
    }
  }
  // occasional birds, wind gusts and radio beeps, by how much of each area is around
  _ambience(now) {
    const w = this.ambW; if (!w || !this.on) return;
    this.nextAmb = this.nextAmb || now + 2;
    if (now < this.nextAmb) return;
    this.nextAmb = now + 1.5 + Math.random() * 3.5;
    const out = this.amb, t = now + 0.05;
    if (w.jungle > 0.5) {
      const n = 2 + (Math.random() * 3 | 0), f0 = 2000 + Math.random() * 1800, up = Math.random() < 0.5;
      for (let i = 0; i < n; i++) {
        const o = this.ctx.createOscillator(), g = this.ctx.createGain(), s = t + i * 0.11;
        o.frequency.setValueAtTime(f0 * (up ? 0.8 : 1.2), s); o.frequency.exponentialRampToValueAtTime(f0 * (up ? 1.3 : 0.75), s + 0.08);
        g.gain.setValueAtTime(0.0001, s); g.gain.linearRampToValueAtTime(0.025, s + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, s + 0.09);
        o.connect(g).connect(out); o.start(s); o.stop(s + 0.12);
      }
    } else if (w.desert > 0.5) {
      const r = this._noise(t, 2.6, 0.0001, 'bandpass', 500, out, 0.7);
      r.g.gain.cancelScheduledValues(t); r.g.gain.setValueAtTime(0.0001, t); r.g.gain.linearRampToValueAtTime(0.06, t + 1.1); r.g.gain.linearRampToValueAtTime(0.0001, t + 2.6);
      r.f.frequency.setValueAtTime(350, t); r.f.frequency.linearRampToValueAtTime(900, t + 1.2); r.f.frequency.linearRampToValueAtTime(400, t + 2.6);
    } else if (w.space > 0.5) {
      const f = [1200, 1600, 900][Math.random() * 3 | 0];
      for (let i = 0; i < 2 + (Math.random() * 2 | 0); i++) this._tone('square', f, t + i * 0.14, 0.06, 0.012, out);
    }
  }
  // one-off effects
  whip() { if (!this.ctx) return; const t = this.ctx.currentTime; const r = this._noise(t, 0.12, 0.12, 'highpass', 2500, this.amb); r.f.frequency.setValueAtTime(1200, t); r.f.frequency.exponentialRampToValueAtTime(6000, t + 0.08); }
  whoosh(len = 0.85) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime, r = this._noise(t, len + 0.1, 0.0001, 'bandpass', 3000, this.amb, 2);
    r.g.gain.cancelScheduledValues(t); r.g.gain.setValueAtTime(0.0001, t); r.g.gain.linearRampToValueAtTime(0.09, t + len * 0.8); r.g.gain.linearRampToValueAtTime(0.0001, t + len);
    r.f.frequency.setValueAtTime(3500, t); r.f.frequency.exponentialRampToValueAtTime(300, t + len);
  }
  thud() {
    if (!this.ctx) return;
    const t = this.ctx.currentTime, o = this.ctx.createOscillator(), g = this.ctx.createGain();
    o.frequency.setValueAtTime(90, t); o.frequency.exponentialRampToValueAtTime(30, t + 0.4);
    g.gain.setValueAtTime(0.3, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.45);
    o.connect(g).connect(this.out); o.start(t); o.stop(t + 0.5);
    this._noise(t, 0.35, 0.08, 'lowpass', 600, this.out);
  }
  get state() { return { on: this.on, playing: this.cur?.id || null, ready: !!this.ctx }; }
}
