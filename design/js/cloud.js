/* cloud.js: the boards live in the same Supabase project as life.boping.li. Everything goes through
   the design_* functions in schema.sql; the publishable key below is public by design. */

const BASE = 'https://vaeebsvvdsoezaocbquu.supabase.co/rest/v1/rpc/';
const KEY = 'sb_publishable_QnCZpUGAXv-KDmwpJhFR9Q_YZ-r7QW2';

export const clean = p => String(p || '').toLowerCase().replace(/[^a-z0-9]/g, '');

async function rpc(fn, args, keepalive = false) {
  let r;
  const body = JSON.stringify(args);
  try {
    r = await fetch(BASE + fn, {
      // browsers refuse keepalive bodies over 64 KB; bigger saves go as normal requests
      method: 'POST', keepalive: keepalive && body.length < 60000,
      headers: {apikey: KEY, 'Content-Type': 'application/json', Accept: 'application/json'},
      body
    });
  } catch (e) {
    const err = new Error('offline'); err.offline = true; throw err;
  }
  if (!r.ok) {
    const t = await r.text().catch(() => '');
    const err = new Error(`${fn} ${r.status} ${t.slice(0, 160)}`);
    err.status = r.status;
    // 404: the tables aren't there yet; 5xx/540: the project is asleep or restoring
    err.offline = r.status >= 500 || r.status === 404;
    throw err;
  }
  const txt = await r.text();
  return txt ? JSON.parse(txt) : null;
}

export const checkPass = pass => rpc('check_pass', {pass});
export const list = pass => rpc('design_list', {pass});
export const get = (pass, bid) => rpc('design_get', {pass, bid});
export const images = (pass, ids) => rpc('design_images_get', {pass, ids});
export const save = (pass, b, data, thumb, keepalive) =>
  rpc('design_save', {pass, bid: b.id, bname: b.name, bshown: !!b.shown, bdata: data, bthumb: thumb || null}, keepalive);
export const remove = (pass, bid) => rpc('design_delete', {pass, bid});
export const putImage = (pass, iid, idata) => rpc('design_put_image', {pass, iid, idata});
