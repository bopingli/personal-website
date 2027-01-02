/* board.js: the scores on sesh.boping.li. game.js was written for a Claude artifact, which has its own
   database and its own idea of who you are. This offers it the same few calls over the sesh_* functions in
   schema.sql (same Supabase project as life). Nobody signs in: each browser makes up a secret the first time it
   hands in a run, and the server only ever shows a hash of it. The key below is public by design. */
(function (root) {
'use strict';
const BASE = 'https://vaeebsvvdsoezaocbquu.supabase.co/rest/v1/rpc/', KEY = 'sb_publishable_QnCZpUGAXv-KDmwpJhFR9Q_YZ-r7QW2', MINE = 'sesh:rider', EVERY = 60000;
async function rpc(fn, args) {
  const r = await fetch(BASE + fn, {method: 'POST', cache: 'no-store', headers: {apikey: KEY, 'Content-Type': 'application/json', Accept: 'application/json'}, body: JSON.stringify(args || {})});
  if (!r.ok) { const t = (await r.text().catch(() => '')).slice(0, 160); throw Object.assign(new Error(fn + ' ' + r.status + ' ' + t), {code: /name refused/.test(t) ? 'name' : 'server'}); }
  const t = await r.text(); return t ? JSON.parse(t) : null;
}
const hex = b => [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join('');
/* without storage you can still play and look, just not hand anything in */
let secret = null; try { secret = localStorage.getItem(MINE); if (!/^[0-9a-f]{64}$/.test(secret || '')) { secret = hex(crypto.getRandomValues(new Uint8Array(32))); localStorage.setItem(MINE, secret); } } catch (e) { secret = null; }
const who = async () => secret && hex(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(secret))).slice(0, 24);

const one = x => ({id: x.id, exists: true, data: () => x.data, metadata: {hasPendingWrites: false, fromCache: false}});
let rows = [], tell = null;
async function look() { rows = await rpc('sesh_list') || []; if (tell) tell({docs: rows.map(one), metadata: {fromCache: false}}); }
const db = {
  /* now, once a minute while the page is on screen, and whenever it comes back to it */
  collection: () => ({orderBy() { return this; }, limit() { return this; }, onSnapshot(ok, no) {
    tell = ok; let up = false, at = 0; const go = () => { if (document.hidden) return; at = Date.now(); look().then(() => { up = true; }, e => { console.warn('Scores:', e.message); if (!up) no(e); }); };
    go(); setInterval(go, EVERY); document.addEventListener('visibilitychange', () => { if (Date.now() - at > 15000) go(); });
  }}),
  doc: path => { const id = path.split('/')[1]; return {
    async get() { await look(); const x = rows.find(q => q.id === id); return x ? one(x) : {exists: false, data: () => null}; },
    async set(d) { await rpc('sesh_submit', {secret, sday: d.day, sscore: d.score, srun: d.run, sname: d.name, stop: d.top, shat: d.hat, stone: d.tone, sv: d.v}); await look().catch(() => {}); }
  }; }
};
root.BOARD = {use: async k => k === 'db' ? db : {id: who}};
})(this);
