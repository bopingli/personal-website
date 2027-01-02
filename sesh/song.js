/* Sesh: the sound. All of it is made here: a bone xylophone for the tune, surf guitar, bass, organ, drums and falling bones. */
(function (root) {
'use strict';
const S = root.SESH, mid = m => 440 * Math.pow(2, (m - 69) / 12), clamp = (v, a, b) => v < a ? a : v > b ? b : v, ramp = (h, a, b) => clamp((h - a) / (b - a), 0, 1);
let ac = null, out, low, G = {}, B = {}, rollG, rollF, organ, step = 0, song = null, style = null, beat = 60, cache = new Map(), quiet = false, broke = false;

/* ---------- making the instruments ---------- */
function buf(len, fn) { const sr = ac.sampleRate, n = Math.floor(len * sr), b = ac.createBuffer(1, n, sr), d = b.getChannelData(0); fn(d, n, sr); let m = 0; for (let i = 0; i < n; i++) m = Math.max(m, Math.abs(d[i])); m = m || 1; const f = Math.min(n, Math.floor(sr * .004)); for (let i = 0; i < n; i++) d[i] *= .9 / m * (i > n - f ? (n - i) / f : 1); return b; }
const N = () => Math.random() * 2 - 1, wood = (d, sr, at, f, v, k) => { const o = Math.floor(at * sr); for (let i = 0; i < sr * .07 && o + i < d.length; i++) { const t = i / sr; d[o + i] += v * (Math.sin(6.283 * f * t) + .55 * Math.sin(6.283 * f * 1.83 * t) + .3 * Math.sin(6.283 * f * 2.9 * t)) * Math.exp(-t * (k || 105)); } };
function kit() {
  B.kick = buf(.3, (d, n, sr) => { let p = 0; for (let i = 0; i < n; i++) { const t = i / sr; p += 6.283 * (50 + 140 * Math.exp(-t * 36)) / sr; d[i] = Math.tanh(1.8 * Math.sin(p) * Math.exp(-t * 10)) + N() * Math.exp(-t * 420) * .4; } });
  B.snare = buf(.24, (d, n, sr) => { let l = 0; for (let i = 0; i < n; i++) { const t = i / sr, x = N(), h = x - l; l += (x - l) * .35; d[i] = h * Math.exp(-t * 19) * .8 + Math.sin(6.283 * (190 + 60 * Math.exp(-t * 60)) * t) * Math.exp(-t * 24) * .6; } });
  B.hat = buf(.06, (d, n, sr) => { let a = 0, b = 0; for (let i = 0; i < n; i++) { const t = i / sr, x = N(), h = x - a; a = x; const h2 = h - b; b = h; d[i] = h2 * Math.exp(-t * 75); } });
  B.open = buf(.26, (d, n, sr) => { let a = 0, b = 0; for (let i = 0; i < n; i++) { const t = i / sr, x = N(), h = x - a; a = x; const h2 = h - b; b = h; d[i] = h2 * Math.exp(-t * 15); } });
  B.shake = buf(.09, (d, n, sr) => { let a = 0; for (let i = 0; i < n; i++) { const t = i / sr, x = N(), h = x - a; a = x; d[i] = h * Math.min(1, t * 60) * Math.exp(-t * 42); } });
  B.crash = buf(1.5, (d, n, sr) => { let a = 0; for (let i = 0; i < n; i++) { const t = i / sr, x = N(), h = x - a; a = x; d[i] = h * Math.exp(-t * 3.4) + .12 * (Math.sin(6.283 * 3170 * t) + Math.sin(6.283 * 4410 * t) + Math.sin(6.283 * 5330 * t)) * Math.exp(-t * 5); } });
  B.pop = buf(.13, (d, n, sr) => { for (let i = 0; i < n; i++) { const t = i / sr; d[i] = N() * Math.exp(-t * 170) * .9 + Math.sin(6.283 * (210 - 500 * t) * t) * Math.exp(-t * 34) * .7; } wood(d, sr, .002, 960, .6); });
  B.land = buf(.2, (d, n, sr) => { for (let i = 0; i < n; i++) { const t = i / sr; d[i] = Math.sin(6.283 * (96 - 120 * t) * t) * Math.exp(-t * 20) + N() * Math.exp(-t * 85) * .5; } wood(d, sr, .001, 620, .45); wood(d, sr, .017, 700, .35); });
  B.clack = buf(.08, (d, n, sr) => wood(d, sr, 0, 1240, 1, 90));
  B.rattle = buf(.5, (d, n, sr) => { for (let i = 0; i < 15; i++) wood(d, sr, Math.random() * Math.random() * .42, 700 + Math.random() * 1500, .4 + Math.random() * .6, 120); });
  B.claps = buf(2.4, (d, n, sr) => { for (let i = 0; i < 330; i++) { const t = Math.random() * 2.3; wood(d, sr, t, 560 + Math.random() * 1900, (.25 + Math.random() * .75) * Math.min(1, t * 6) * Math.min(1, (2.4 - t) * 1.1), 150); } });
  B.noise = buf(2, (d, n) => { for (let i = 0; i < n; i++) d[i] = N(); });
  B.xylo = [72, 84, 96].map(m => ({m, b: buf(.75, (d, n, sr) => { const f = mid(m); for (let i = 0; i < n; i++) { const t = i / sr; d[i] = Math.sin(6.283 * f * t) * Math.exp(-t * 7.5) + .42 * Math.sin(6.283 * f * 3.01 * t) * Math.exp(-t * 22) + .2 * Math.sin(6.283 * f * 6.1 * t) * Math.exp(-t * 46) + N() * Math.exp(-t * 600) * .3; } })}));
}
/* a plucked string */
function string(d, n, sr, f, at, o) { const L = Math.max(2, Math.round(sr / f)), r = new Float32Array(L); let l = 0, m = 0, p = 0; for (let i = 0; i < L; i++) { l += (N() - l) * o.tone; r[i] = l; m += l; } m /= L; for (let i = 0; i < L; i++) r[i] -= m; const s0 = Math.floor(at * sr); for (let i = s0; i < n; i++) { const q = p + 1 === L ? 0 : p + 1, v = r[p]; r[p] = (v * (1 - o.damp) + r[q] * o.damp) * o.sus; p = q; d[i] += v * (o.v || 1); } }
const made = (k, fn) => { if (!cache.has(k)) cache.set(k, fn()); return cache.get(k); };
const bass = m => made('b' + m, () => buf(.55, (d, n, sr) => { string(d, n, sr, mid(m), 0, {tone: .3, damp: .5, sus: .9965}); for (let i = 0; i < n; i++) { const t = i / sr; d[i] = Math.tanh(2.2 * (d[i] * 1.6 + .5 * Math.sin(6.283 * mid(m) * t) * Math.exp(-t * 5))) * Math.min(1, (n - i) / (sr * .06)); } }));
const chord = (root, q, mute) => made('g' + root + q + mute, () => buf(mute ? .16 : .62, (d, n, sr) => { const T = [0, 7, 12, q === 'm' ? 15 : 16, 19]; T.forEach((s, i) => string(d, n, sr, mid(root + s), i * (mute ? .002 : .009), {tone: .8, damp: mute ? .5 : .36, sus: mute ? .955 : .9955, v: .5})); let l = 0; for (let i = 0; i < n; i++) { const x = Math.tanh(1.7 * d[i]); l += (x - l) * .55; d[i] = l * Math.min(1, (n - i) / (sr * .05)); } }));

/* ---------- three ways to play it, two places each ---------- */
const STYLE = {
  surf: {k: [0, 8, 10], s: [4, 6, 12], h: [0, 2, 4, 6, 8, 10, 12, 14], o: [14], b: [[0, 0], [2, 0], [4, 0], [6, 7], [8, 0], [10, 0], [12, 12], [14, 7]], g: [[0, 0], [3, 1], [4, 1], [6, 0], [10, 1], [11, 1], [12, 0]], r: [2, 6, 10, 14], sw: 0},
  strut: {k: [0, 4, 8, 12], s: [4, 12], h: [2, 6, 10, 14], o: [2, 10], b: [[0, 0], [3, 0], [6, 12], [8, 0], [11, 0], [14, 7]], g: [[2, 1], [3, 1], [6, 0], [10, 1], [11, 1], [14, 0]], r: [4, 12], sw: 0},
  creep: {k: [0, 7, 10], s: [4, 12], h: [0, 2, 4, 6, 8, 10, 12, 14], o: [6], b: [[0, 0], [6, 0], [7, 0], [10, 12], [13, 7]], g: [[2, 1], [6, 1], [10, 1], [14, 1]], r: [2, 6, 10, 14], sw: .3}
};
const WHO = {snow: 'creep', boardwalk: 'surf', rooftops: 'strut', desert: 'creep', schoolyard: 'surf', metro: 'strut'};

function use(ctx) {
  ac = ctx; cache.clear(); kit(); out = ac.createGain(); out.gain.value = .7; const cp = ac.createDynamicsCompressor(); cp.threshold.value = -14; cp.ratio.value = 5; cp.attack.value = .004; cp.release.value = .16; const trim = ac.createGain(); trim.gain.value = .52; out.connect(cp); cp.connect(trim); trim.connect(ac.destination);
  low = ac.createBiquadFilter(); low.type = 'lowpass'; low.frequency.value = 18000; low.connect(out); for (const [k, v] of [['drum', 1], ['bass', 1], ['gtr', .3], ['org', 0], ['shk', 0]]) { G[k] = ac.createGain(); G[k].gain.value = v; G[k].connect(low); }
  G.lead = ac.createGain(); G.lead.connect(out); G.fx = ac.createGain(); G.fx.connect(out); G.dly = ac.createDelay(1); const fb = ac.createGain(), wet = ac.createGain(); fb.gain.value = .3; wet.gain.value = .3; G.lead.connect(G.dly); G.dly.connect(fb); fb.connect(G.dly); G.dly.connect(wet); wet.connect(out); G.gtr.connect(G.dly);
  organ = ac.createPeriodicWave(new Float32Array(9), new Float32Array([0, 1, .75, .5, .3, .12, .25, 0, .2]));
  const n = ac.createBufferSource(); n.buffer = B.noise; n.loop = true; rollF = ac.createBiquadFilter(); rollF.type = 'bandpass'; rollF.frequency.value = 420; rollF.Q.value = .9; rollG = ac.createGain(); rollG.gain.value = 0; n.connect(rollF); rollF.connect(rollG); rollG.connect(out); n.start();
  if (song) day(song.tr);
}
/* a phone can stop the sound in more ways than one (a call, the lock screen), so anything but running gets started again */
const wake = () => { if (ac.state !== 'running' && ac.state !== 'closed') hush(ac.resume()); }, hush = p => { if (p && p.catch) p.catch(() => {}); };
function start() { if (ac) { wake(); return; } const C = root.AudioContext || root.webkitAudioContext; if (!C) return; try { use(new C({latencyHint: 'interactive'})); wake(); } catch (e) { ac = null; } }
function day(tr) { song = Object.assign({tr}, tr.song); style = STYLE[WHO[tr.theme]]; beat = tr.beat; step = 0; if (ac) G.dly.delayTime.value = beat / S.HZ * .75; }
const ok = () => ac && !quiet && (ac.state === 'running' || ac.length);
function hit(b, t, v, to, rate) { if (!ok()) return; const s = ac.createBufferSource(), g = ac.createGain(); s.buffer = b; if (rate) s.playbackRate.value = rate; g.gain.value = v; s.connect(g); g.connect(to || G.fx); s.start(Math.max(t, ac.currentTime)); }
function xylo(m, t, v, to) { let q = B.xylo[0]; for (const x of B.xylo) if (Math.abs(x.m - m) < Math.abs(q.m - m)) q = x; hit(q.b, t, v, to || G.lead, Math.pow(2, (m - q.m) / 12)); }
function stab(ch, t, v) { if (!ok()) return; const g = ac.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + .008); g.gain.setTargetAtTime(0, t + .09, .035); g.connect(G.org); for (const s of [0, ch[1] === 'm' ? 3 : 4, 7, 12]) { const o = ac.createOscillator(); o.setPeriodicWave(organ); o.frequency.value = mid(song.root + 12 + ch[0] % 12 + s); o.connect(g); o.start(t); o.stop(t + .3); } }

/* one sixteenth of the backing band */
function play16(i, t) {
  const bar = Math.floor(i / 16), q = i % 16, ch = song.chords[bar % 4], st = style, fill = bar % 4 === 3 && q > 11, off = q % 2 ? st.sw * beat / S.HZ / 4 : 0, at = t + off; let r = song.root + ch[0] % 12; if (r > song.root + 7) r -= 12;
  if (st.k.includes(q) || (q === 0)) hit(B.kick, at, .7, G.drum); if (fill ? q !== 13 : st.s.includes(q)) hit(B.snare, at, fill ? .28 + (q - 12) * .09 : .5, G.drum);
  if (st.h.includes(q)) hit(st.o.includes(q) ? B.open : B.hat, at, st.o.includes(q) ? .2 : q % 4 === 2 ? .3 : .2, G.drum); hit(B.shake, at, q % 4 === 0 ? .26 : .15, G.shk); if (q === 0 && bar % 4 === 0) hit(B.crash, at, .24, G.drum);
  for (const [k, s] of st.b) if (k === q) hit(bass(r - 12 + s), at, .5, G.bass); for (const [k, m] of st.g) if (k === q) hit(chord(r + 12 > 57 ? r : r + 12, ch[1], m), at, m ? .16 : .22, G.gtr); if (st.r.includes(q)) stab(ch, at, .06);
}
/* pos = where the run is, in ticks. Schedules a moment ahead so the band never stumbles. */
function run(pos, speed) { if (!ok() || !song || speed < .2) return; const st = beat / 4, now = ac.currentTime, lat = Math.min(.05, ac.outputLatency || 0); if (step * st < pos - st * 3) step = Math.ceil(pos / st); while (step * st < pos + .13 * S.HZ * speed) { play16(step, now + Math.max(0, (step * st - pos) / S.HZ / speed - lat)); step++; } }
const seek = pos => { step = Math.max(0, Math.ceil(pos / (beat / 4) - .001)); };
function heat(h, mood) { if (!ac) return; const t = ac.currentTime, set = (g, v) => g.gain.setTargetAtTime(v, t, .12); set(G.gtr, broke ? 0 : .3 + .8 * ramp(h, .08, .4)); set(G.org, broke ? 0 : 1.1 * ramp(h, .34, .7)); set(G.shk, broke ? 0 : ramp(h, .15, .5)); set(G.drum, broke ? 0 : 1); set(G.bass, broke ? 0 : 1); low.frequency.setTargetAtTime(mood === 'bail' ? 340 : mood === 'back' ? 900 : 18000, t, mood === 'bail' ? .03 : .16); out.gain.setTargetAtTime(quiet ? 0 : mood === 'back' ? .42 : .7, t, .08); }
function wheels(kind, v) { if (!ac) return; const t = ac.currentTime; rollG.gain.setTargetAtTime(!kind || quiet ? 0 : kind === 'rail' ? .3 : .085 * (v || 1), t, .02); rollF.frequency.setTargetAtTime(kind === 'rail' ? 3100 : 380, t, .02); rollF.Q.setTargetAtTime(kind === 'rail' ? 3.4 : .9, t, .02); }

const key = i => song.root + 24 + song.scale[((i % 5) + 5) % 5] + 12 * Math.floor(i / 5);
const fx = {
  note: d => xylo(song.root + 24 + d, ac.currentTime, .95), pop: p => { const t = ac.currentTime; hit(B.pop, t, .85); if (p) hit(B.clack, t + .045, .5); },
  land: v => { const t = ac.currentTime; hit(B.land, t, .5 + Math.min(.5, v / 2400)); }, trick: m => { const t = ac.currentTime, i = Math.min(12, m); xylo(key(i), t, .3, G.fx); xylo(key(i + 2), t + .05, .34, G.fx); hit(B.clack, t, .22); },
  stale: () => hit(B.clack, ac.currentTime, .4), clutch: () => { const t = ac.currentTime; [0, 2, 4, 5].forEach((k, i) => xylo(key(6 + k), t + i * .045, .36, G.fx)); }, grind: () => hit(B.clack, ac.currentTime, .7, G.fx, .7),
  bail: () => { const t = ac.currentTime; hit(B.land, t, .9, G.fx, .7); hit(B.rattle, t + .03, .95); for (let i = 0; i < 9; i++) xylo(key(11 - i + (i % 3)) - (i % 2), t + .03 + i * .052 + Math.random() * .015, .42 - i * .02, G.fx); }, up: () => { const t = ac.currentTime; for (let i = 0; i < 5; i++) hit(B.clack, t - .16 + .16 + i * .034, .5, G.fx, .8 + i * .12); },
  bank: n => { const t = ac.currentTime, k = Math.min(9, 3 + Math.floor(n / 3)); for (let i = 0; i < k; i++) xylo(key(2 + i), t + i * .042, .34, G.fx); if (n > 9) hit(B.crash, t, .3); }, end: () => { const t = ac.currentTime; hit(B.crash, t, .55); hit(B.claps, t + .05, .9); [0, 2, 4, 5, 7, 10].forEach((k, i) => xylo(key(k), t + i * .06, .5, G.fx)); },
  cheer: v => hit(B.claps, ac.currentTime, v || .55), tick: i => xylo(key(i || 0), ac.currentTime, .3, G.fx), click: () => hit(B.clack, ac.currentTime, .5),
  /* the tape running back */
  back: s => { const t = ac.currentTime, n = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain(); n.buffer = B.noise; f.type = 'bandpass'; f.Q.value = 2; f.frequency.setValueAtTime(3400, t); f.frequency.exponentialRampToValueAtTime(420, t + s); g.gain.setValueAtTime(.001, t); g.gain.linearRampToValueAtTime(.55, t + .05); g.gain.linearRampToValueAtTime(0, t + s); n.connect(f); f.connect(g); g.connect(G.fx); n.start(t); n.stop(t + s + .02); const k = Math.round(s * 12); for (let i = 0; i < k; i++) hit(B.clack, t + i * s / k, .34, G.fx, 1.7 - i / k * .8); },
  rise: s => { const t = ac.currentTime, n = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain(); n.buffer = B.noise; f.type = 'bandpass'; f.Q.value = 1.4; f.frequency.setValueAtTime(260, t); f.frequency.exponentialRampToValueAtTime(5200, t + s); g.gain.setValueAtTime(.001, t); g.gain.exponentialRampToValueAtTime(.34, t + s * .96); g.gain.linearRampToValueAtTime(0, t + s); n.connect(f); f.connect(g); g.connect(G.fx); n.start(t); n.stop(t + s + .02); }
};
const sfx = (k, a) => { if (ok() && song) fx[k](a); };
root.SONG = {start, use, day, run, seek, heat, wheels, sfx, stop: v => { broke = v; }, mute: v => { quiet = v; if (ac) out.gain.setTargetAtTime(v ? 0 : .7, ac.currentTime, .02); }, sleep: () => { if (ac) hush(ac.suspend()); }, wake: () => { if (ac && !quiet) wake(); }, get on() { return ok(); }, xylo, get ac() { return ac; }};
})(this);
