/* store.js: every note and attached file, kept in this browser (IndexedDB) first and synced second.
   Typing never waits for the network. An item with dirty:true still has to reach the server.

   note: {id, kind:'note', type:'md'|'tex', title, folder, body, created, updated, trashed, sample}
   file: {id, kind:'file', note, name, mime, text} or {..., data: base64} */

import * as cloud from './cloud.js';

const items = new Map();
const subs = new Set();
let db = null, token = null, since = 0, state = 'local', timer = 0, running = null, again = false;

export const uid = () => Array.from(crypto.getRandomValues(new Uint8Array(9)), b => (b % 36).toString(36)).join('') + Date.now().toString(36);
export const subscribe = fn => { subs.add(fn); return () => subs.delete(fn); };
const tell = (what, id) => subs.forEach(fn => fn(what, id));

/* ---- IndexedDB ---- */
const ask = req => new Promise((ok, no) => { req.onsuccess = () => ok(req.result); req.onerror = () => no(req.error); });
const table = (name, mode = 'readonly') => db.transaction(name, mode).objectStore(name);
async function persist(it) {
  if (!db) return;
  try { await ask(table('items', 'readwrite').put(it)); }
  catch (e) { state = 'full'; tell('state'); console.error(e); }
}
const forget = id => { items.delete(id); if (db) table('items', 'readwrite').delete(id); };
const setKv = (k, v) => db && table('kv', 'readwrite').put(v, k);

export async function open() {
  try {
    const req = indexedDB.open('note.boping.li', 1);
    req.onupgradeneeded = () => { req.result.createObjectStore('items', {keyPath: 'id'}); req.result.createObjectStore('kv'); };
    db = await ask(req);
    for (const it of await ask(table('items').getAll())) items.set(it.id, it);
    token = (await ask(table('kv').get('token'))) || null;
    since = (await ask(table('kv').get('since'))) || 0;
  } catch (e) { console.error(e); db = null; state = 'nodisk'; }
  if (token) { state = 'saving'; sync(); }
  addEventListener('online', () => sync());
  addEventListener('focus', () => sync());
  document.addEventListener('visibilitychange', () => sync());
  setInterval(() => document.visibilityState === 'visible' && sync(), 25000);
}

/* ---- reading ---- */
export const get = id => { const it = items.get(id); return it && !it.deleted ? it : null; };
export const notes = () => [...items.values()].filter(i => i.kind === 'note' && !i.deleted);
export const files = note => [...items.values()].filter(i => i.kind === 'file' && i.note === note && !i.deleted).sort((a, b) => a.name.localeCompare(b.name));
export const signedIn = () => !!token;
// reached the server, and it has never held a note
export const blank = () => state === 'saved' && !since && !items.size;
export const status = () => ({state, pending: [...items.values()].filter(i => i.dirty).length});

/* ---- writing ---- */
export function put(it) {
  const old = items.get(it.id);
  const now = {rev: 0, created: Date.now(), ...old, ...it, updated: Date.now(), dirty: true, stamp: uid()};
  items.set(now.id, now);
  persist(now);
  tell('local', now.id);
  soon();
  return now;
}
export function remove(id) {
  const it = items.get(id);
  if (!it) return;
  if (it.kind === 'note') files(id).forEach(f => remove(f.id));
  if (!it.rev && !it.dirty) return forget(id);
  put({id, deleted: true, body: '', text: undefined, data: undefined});
}

/* ---- sync ---- */
const LOCAL = ['id', 'kind', 'rev', 'dirty', 'stamp', 'deleted'];
const payload = it => Object.fromEntries(Object.entries(it).filter(([k, v]) => !LOCAL.includes(k) && v !== undefined));
const same = (a, b) => ['title', 'type', 'folder', 'body', 'name', 'text', 'data', 'trashed'].every(k => (a[k] || '') === (b[k] || ''));

function soon(ms = 900) { if (token) { if (state === 'saved') { state = 'saving'; tell('state'); } clearTimeout(timer); timer = setTimeout(sync, ms); } }

function accept(row) {
  const mine = items.get(row.id);
  if (mine && mine.rev >= row.seq) return;
  const theirs = {id: row.id, kind: row.kind, ...row.data, rev: row.seq, dirty: false, deleted: row.deleted};
  if (mine?.dirty && !same(mine, theirs)) {
    if (row.deleted || mine.deleted) {
      // an edit beats a delete, whichever side it came from
      if (!mine.deleted) { mine.rev = row.seq; persist(mine); return; }
    } else if (mine.kind === 'note' && (mine.body !== theirs.body || mine.type !== theirs.type)) {
      const copy = put({...mine, id: uid(), rev: 0, title: `${mine.title || 'Untitled'} (from this device)`});
      files(mine.id).forEach(f => put({...f, id: uid(), rev: 0, note: copy.id}));
      tell('conflict', copy.id);
    }
  }
  if (row.deleted) { forget(row.id); tell('remote', row.id); return; }
  items.set(row.id, theirs);
  persist(theirs);
  tell('remote', row.id);
}

export function sync() {
  if (!token) return Promise.resolve();
  if (running) { again = true; return running; }
  clearTimeout(timer);
  running = run().finally(() => { running = null; if (again) { again = false; soon(200); } });
  return running;
}
async function run() {
  const tok = token;
  try {
    for (;;) {
      const r = await cloud.pull(tok, since);
      if (tok !== token) return;
      if (r.error) return expired();
      for (const row of r.items) { accept(row); since = row.seq; }
      setKv('since', since);
      if (r.items.length < 40) break;
    }
    for (const it of [...items.values()].filter(i => i.dirty)) {
      const {stamp} = it;
      const r = await cloud.push(tok, it.id, it.kind, it.rev || 0, payload(it), !!it.deleted);
      if (tok !== token) return;
      if (r.error) return expired();
      if (r.conflict) { accept(r.conflict); again = true; continue; }
      const now = items.get(it.id);
      if (!now) continue;
      now.rev = r.seq;
      if (now.stamp === stamp) { now.dirty = false; if (now.deleted) { forget(now.id); continue; } }
      persist(now);
    }
    state = status().pending ? 'saving' : 'saved';
    if (state === 'saving') again = true;
  } catch (e) {
    state = e.offline ? 'offline' : 'error';
    if (!e.offline) console.error(e);
  }
  tell('state');
}
function expired() { token = null; setKv('token', null); state = 'expired'; tell('state'); }

/* ---- unlocking and locking ---- */
export async function begin(tok) {
  token = tok; since = 0;
  await setKv('token', tok); setKv('since', 0);
  // examples nobody touched don't join the real notes (ones already online come straight back)
  for (const it of [...items.values()]) if (it.sample && !files(it.id).some(f => !f.sample)) { if (it.kind === 'note') files(it.id).forEach(f => forget(f.id)); forget(it.id); }
  // after an expired token the server decides again which versions are current
  state = 'saving'; tell('state'); tell('remote');
  await sync();
}
export async function end() {
  await sync();
  if (status().pending) return false;
  const tok = token;
  token = null; since = 0;
  items.clear();
  // the page reloads after this, which would cut off anything still being wiped
  if (db) await new Promise((ok, no) => {
    const t = db.transaction(['items', 'kv'], 'readwrite');
    t.objectStore('items').clear(); t.objectStore('kv').clear();
    t.oncomplete = ok; t.onerror = t.onabort = () => no(t.error);
  });
  state = 'local';
  await cloud.logout(tok).catch(() => {});
  tell('state'); tell('remote');
  return true;
}
