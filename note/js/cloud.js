/* cloud.js: the note_* functions in schema.sql. The publishable key is public by design: on its own
   it can read nothing, because every function also wants the token a device gets for the phrase. */

const BASE = 'https://vaeebsvvdsoezaocbquu.supabase.co/rest/v1/rpc/';
const KEY = 'sb_publishable_QnCZpUGAXv-KDmwpJhFR9Q_YZ-r7QW2';

async function rpc(fn, args = {}) {
  let r;
  try {
    r = await fetch(BASE + fn, {
      method: 'POST', cache: 'no-store',
      headers: {apikey: KEY, 'Content-Type': 'application/json', Accept: 'application/json'},
      body: JSON.stringify(args)
    });
  } catch {
    throw Object.assign(new Error('No connection'), {offline: true});
  }
  if (!r.ok) {
    const t = await r.text().catch(() => '');
    // 404: the tables aren't there yet; 5xx: the free project is asleep or waking up
    throw Object.assign(new Error(`${fn} ${r.status} ${t.slice(0, 160)}`), {status: r.status, offline: r.status >= 500 || r.status === 404});
  }
  const t = await r.text();
  return t ? JSON.parse(t) : null;
}

// "It's me": the phrase the other sites use. It doubles as the password here, set the first time it's given.
export async function login(phrase) {
  if (!await rpc('check_pass', {pass: phrase})) return {error: 'wrong'};
  const pass = 'its me: ' + phrase, r = await rpc('note_login', {pass});
  const got = r.error === 'setup' ? await rpc('note_setup', {pass}) : r;
  // the right phrase, but the notes still have an older one: see the top of schema.sql
  return got.error === 'wrong' ? {error: 'changed'} : got;
}
export const logout = tok => rpc('note_logout', {tok});
export const pull = (tok, since) => rpc('note_pull', {tok, since});
export const push = (tok, id, kind, base, data, deleted) =>
  rpc('note_push', {tok, iid: id, ikind: kind, base, idata: data, idel: deleted});
