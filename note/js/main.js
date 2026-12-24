/* main.js: the page around the editor: list, title, views, menus, files, signing in. */

import * as store from './store.js';
import * as cloud from './cloud.js';
import {createEditor} from './editor.js';
import {toHtml, wikiLinks, mdToTex, texToMd, TEX_START, esc} from './md.js';
import {createPreview} from './tex.js';
import {zipSync, strToU8} from '../vendor/lib.js';
import {icon} from './icons.js';
import {GROUPS, itemsFor, item, packageChange} from './format.js';
import {WELCOME, SAMPLE_TEX, SAMPLE_BIB} from './samples.js';

const $ = id => document.getElementById(id);
const el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids.filter(k => k != null)); return e; };
const ls = (k, v) => { try { return v === undefined ? localStorage.getItem('note.' + k) : localStorage.setItem('note.' + k, v); } catch { return null; } };
const phone = matchMedia('(max-width: 820px)');
const MAC = /Mac|iPhone|iPad/.test(navigator.platform), MOD = MAC ? '⌘' : 'Ctrl+';

for (const [id, n] of [['b-close', 'close'], ['b-open', 'list'], ['b-more', 'more'], ['b-out', 'minus'], ['b-in', 'plus'], ['b-find', 'target'], ['b-outline', 'outline']]) $(id).innerHTML = icon(n);
for (const b of $('view').children) b.innerHTML = icon({write: 'pen', both: 'both', read: 'book'}[b.dataset.view]);
$('b-md').innerHTML = icon('pen') + '<span>New note</span>';
$('b-insert').innerHTML = icon('plus') + '<span>Insert</span>';

let note = null, file = null, saveTimer = 0, compileTimer = 0, commands = [], defined = null, problems = [], findText = '';
const views = {md: ls('view.md') || 'write', tex: ls('view.tex') || 'both'};

/* ---- small things ---- */
let toastTimer = 0;
function toast(text, action, fn) {
  const t = $('toast');
  t.replaceChildren(el('span', {textContent: text}));
  if (action) t.append(el('button', {type: 'button', textContent: action, onclick: () => { t.hidden = true; fn(); }}));
  t.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { t.hidden = true; }, action ? 9000 : 4500);
}
function save(name, data, type = 'text/plain;charset=utf-8') {
  const url = URL.createObjectURL(data instanceof Blob ? data : new Blob([data], {type}));
  el('a', {href: url, download: name}).click();
  setTimeout(() => URL.revokeObjectURL(url), 20000);
}
const fileSafe = s => (s || 'Untitled').replace(/[\\/:*?"<>|\u0000-\u001f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 90) || 'Untitled';
const live = () => store.notes().filter(n => !n.trashed);
const byTitle = t => { const k = t.trim().toLowerCase(); return live().find(n => (n.title || '').trim().toLowerCase() === k); };

/* attached files as things the page and the compiler can use; decoded once per version */
const decoded = new Map();
function bytes(f) {
  const c = decoded.get(f.id);
  if (c?.data === f.data) return c;
  if (c) URL.revokeObjectURL(c.url);
  const raw = Uint8Array.from(atob(f.data), x => x.charCodeAt(0)), now = {data: f.data, raw, url: URL.createObjectURL(new Blob([raw], {type: f.mime}))};
  decoded.set(f.id, now);
  return now;
}
const env = {
  file: name => { const f = note && store.files(note.id).find(x => x.name === name); return f?.data ? bytes(f).url : null; },
  known: t => !!byTitle(t),
  go: t => { const n = byTitle(t); n ? open(n.id) : create('md', {title: t, folder: note?.folder}); },
  titles: () => live().filter(n => n.id !== note?.id && n.title).map(n => n.title),
  fileNames: () => store.files(note.id).map(f => f.name),
  commands: () => commands,
  labels: () => [...allTex().matchAll(/\\label\{([^}]+)\}/g)].map(m => m[1]),
  citeKeys: () => [...store.files(note.id).filter(f => /\.bib$/.test(f.name)).map(f => f.text).join('\n').matchAll(/@(?!comment|string|preamble)\w+\s*\{\s*([^,\s]+)/gi)].map(m => m[1])
    .concat([...allTex().matchAll(/\\bibitem(?:\[[^\]]*\])?\{([^}]+)\}/g)].map(m => m[1])),
  changed,
  find: q => { side(true); $('find').value = findText = q; list(); $('find').focus(); },
  moved: () => { cancelAnimationFrame(lit); lit = requestAnimationFrame(light); },
  suggest: () => editor.suggest(),
  ask: askFor,
  table: g => { grid = g; drawFmt(); },
  // a chapter kept in its own file: its packages belong in the main one
  needs: names => {
    if (!note || !file) return;
    const main = store.get(note.id).body, [c] = packageChange(main, names);
    if (c) { note = store.put({id: note.id, body: main.slice(0, c.from) + c.insert + main.slice(c.from), sample: false}); }
  }
};
let grid = null, lit = 0;
const allTex = () => [note.body, ...store.files(note.id).filter(f => /\.tex$/.test(f.name)).map(f => f.text)].join('\n');
const editor = createEditor($('ed'), $('scroll'), env);

/* ---- the LaTeX pane ---- */
const preview = createPreview($('desk'), {
  progress: p => { $('b-problems').className = ''; $('b-problems').textContent = p.phase === 'fetching-pack' && p.total ? `Loading LaTeX ${Math.min(99, Math.round(p.loaded / p.total * 100))}%` : p.phase === 'ready' ? 'Typesetting' : 'Loading LaTeX'; },
  busy: on => $('read').classList.toggle('busy', on),
  again: () => compile(0),
  failed: m => { problems = [{severity: 'error', path: null, line: null, message: m}]; drawProblems(0); },
  done: r => { problems = r.problems; drawProblems(r.pages); marks(); if (!commands.length) preview.commands().then(list => { defined = new Set(list.map(c => c.name)); drawProblems(r.pages); marks(); commands = list.filter(c => /^[a-zA-Z]{3,}\*?$/.test(c.name) && c.arity < 5).slice(0, 6000).map(c => ({label: '\\' + c.name, type: 'function', boost: -5})); }); },
  zoom: z => { $('b-fit').textContent = z === 'fit' ? 'Fit' : Math.round(z * 100) + '%'; },
  source: s => { if (openPath(s.path)) editor.goto(s.line); }
});
function compile(wait = 280) {
  clearTimeout(compileTimer);
  if (note?.type !== 'tex' || shown() === 'write') return;
  compileTimer = setTimeout(() => {
    if (note?.type !== 'tex') return;
    const texts = {'main.tex': note.body}, bins = {};
    for (const f of store.files(note.id)) f.data ? bins[f.name] = bytes(f).raw : texts[f.name] = f.text || '';
    preview.compile(note.id, texts, bins);
  }, wait);
}
function drawProblems(pages) {
  const b = $('b-problems'), errors = problems.filter(p => p.severity === 'error').length, rest = problems.length - errors;
  b.className = errors ? 'bad' : rest ? 'warn' : 'good';
  b.textContent = errors ? `${errors} error${errors > 1 ? 's' : ''}` : rest ? `${rest} warning${rest > 1 ? 's' : ''}` : pages === 1 ? '1 page' : `${pages} pages`;
  b.disabled = !problems.length;
  if (!problems.length) { $('problems').hidden = true; b.setAttribute('aria-expanded', 'false'); }
  $('problems').replaceChildren(...problems.slice(0, 60).map(p => el('li', {}, el('button', {
    type: 'button', className: p.severity, disabled: !p.line || !hasPath(p.path),
    onclick: () => { if (openPath(p.path)) { if (phone.matches) setView('write'); editor.goto(p.line); } }
  }, el('b', {textContent: p.line ? `${p.path && p.path !== 'main.tex' ? p.path + ' ' : ''}line ${p.line}` : p.source || 'LaTeX'}), el('span', {textContent: plain(p)})))));
}
/* the errors people meet most, said plainly */
const plain = ({message: m, line, path}) => {
  if (/^Undefined control sequence/.test(m) && line) {
    const src = path === 'main.tex' ? note.body : store.files(note.id).find(f => f.name === path)?.text;
    const bad = [...(src?.split('\n')[line - 1] || '').matchAll(/\\([a-zA-Z]+)/g)].map(x => x[1]).find(c => defined && !defined.has(c));
    return bad ? `LaTeX doesn't know \\${bad}. Check the spelling, or add the package it comes from.` : 'There is a command here that LaTeX doesn\'t know';
  }
  const f = /File `([^']+)' not found/.exec(m);
  if (f && /\.(sty|cls)$/.test(f[1])) return `The package ${f[1]} isn't available here`;
  if (f) return `There is no file called ${f[1]}`;
  return m.replace(/^! /, '');
};
const activePath = () => file ? file.name : 'main.tex';
const hasPath = p => p === 'main.tex' || (note && store.files(note.id).some(f => f.name === p && !f.data));
const marks = () => note?.type === 'tex' && editor.diagnostics(problems.filter(p => p.path === activePath()).map(p => ({...p, message: plain(p)})));
function openPath(p) {
  if (!hasPath(p)) return false;
  if (p !== activePath()) openFile(p === 'main.tex' ? null : store.files(note.id).find(f => f.name === p));
  if (phone.matches && shown() === 'read') setView('write');
  return true;
}

/* ---- opening, typing, saving ---- */
function changed(text) {
  clearTimeout(saveTimer);
  if (file) file = {...file, text}; else note = {...note, body: text};
  saveTimer = setTimeout(flush, 250);
  if (note.type === 'tex') { if (file) { const f = store.get(file.id); if (f) f.text = text; } compile(); }
  counts();
}
function flush() {
  clearTimeout(saveTimer);
  if (!note) return;
  const saved = store.get(note.id);
  if (file) { const f = store.get(file.id); if (f && fileDirty(f)) store.put({id: f.id, text: file.text}); return; }
  if (saved && saved.body !== note.body) store.put({id: note.id, body: note.body, sample: false});
  if (note.type === 'md' && shown() !== 'write') drawPage();
}
let fileSaved = '';
const fileDirty = f => { if (file.text === fileSaved) return false; fileSaved = file.text; return true; };
addEventListener('pagehide', flush);
document.addEventListener('visibilitychange', () => document.hidden && flush());

function open(id, focus = !phone.matches) {
  const n = store.get(id);
  if (!n) return;
  flush();
  preview.leave();
  const kindChanged = note?.id !== n.id;
  note = n; file = null; commands = kindChanged ? [] : commands; problems = [];
  ls('last', id);
  history.replaceState(null, '', '#' + id);
  editor.show(id, n.body, n.type);
  grid = null; barKind = ''; closeMenu();
  $('desk').scrollTop = $('page').scrollTop = 0;
  if (phone.matches) side(false);
  draw();
  if (focus && shown() !== 'read') editor.focus();
}
function openFile(f) {
  flush();
  file = f ? store.get(f.id) : null; fileSaved = file?.text || '';
  editor.show(file ? file.id : note.id, file ? file.text || '' : note.body, file && !/\.(tex|sty|cls)$/.test(file.name) ? 'plain' : 'tex');
  tabs(); marks(); counts(); drawFmt();
}
function create(type, extra = {}) {
  const title = extra.title || '';
  const n = store.put({id: store.uid(), kind: 'note', type, title, folder: '', body: type === 'tex' ? TEX_START(title || 'Untitled') + '\n\n\\end{document}\n' : '', ...extra});
  open(n.id, false);
  if (!title && !extra.body) $('title').focus(); else editor.focus();
  return n;
}
function draw() {
  document.body.classList.toggle('empty', !note);
  if (!note) return list();
  document.title = `${note.title || 'Untitled'} · note`;
  if (document.activeElement !== $('title')) $('title').value = note.title || '';
  fitTitle();
  $('crumb').replaceChildren(...(note.folder ? [el('span', {textContent: note.folder})] : []), el('b', {textContent: note.title || 'Untitled'}));
  for (const b of $('kind').children) b.setAttribute('aria-pressed', b.dataset.kind === note.type);
  $('main').dataset.kind = note.type;
  setView(views[note.type], false);
  tabs(); list(); counts(); links(); drawFmt();
}

/* ---- views ---- */
const shown = () => { const v = views[note?.type || 'md']; return v === 'both' && phone.matches ? 'write' : v; };
function setView(v, keep = true) {
  if (keep) { views[note.type] = v; ls('view.' + note.type, v); }
  const s = shown();
  $('work').dataset.view = s;
  for (const b of $('view').children) b.setAttribute('aria-pressed', b.dataset.view === s);
  if (note.type === 'tex') compile(0); else if (s !== 'write') { if (keep) flush(); drawPage(); }
}
phone.addEventListener('change', () => { note && setView(views[note.type], false); side(!phone.matches && ls('side') !== 'off'); });
function drawPage() {
  const html = toHtml(note.body, env), own = /^#\s+(.+)/.exec(note.body.trimStart())?.[1].trim() === note.title;
  $('page').innerHTML = (note.title && !own ? `<h1 class="doctitle">${esc(note.title)}</h1>` : '') + (html || '<p class="soft">Nothing here yet.</p>');
}
$('page').addEventListener('click', e => {
  const a = e.target.closest('[data-wiki]');
  if (a) { e.preventDefault(); env.go(a.dataset.wiki); return; }
  if (e.target.matches('.copy')) { navigator.clipboard?.writeText(e.target.parentNode.querySelector('code').textContent).then(() => { e.target.textContent = 'Copied'; setTimeout(() => { e.target.textContent = 'Copy'; }, 1500); }); return; }
  if (e.target.matches('input[data-line]')) {
    const lines = note.body.split('\n'), i = +e.target.dataset.line;
    lines[i] = (lines[i] || '').replace(/\[([ xX])\]/, m => m === '[ ]' ? '[x]' : '[ ]');
    note = store.put({id: note.id, body: lines.join('\n'), sample: false});
    editor.replace(note.body);
    drawPage();
  }
});

/* ---- Markdown <-> LaTeX ---- */
const blankTex = b => !b.replace(/^[\s\S]*\\begin\{document\}/, '').replace(/\\maketitle|\\end\{document\}|\s/g, '');
function setKind(type) {
  if (type === note.type) return;
  flush();
  const {id, body, title} = note, was = note.type;
  const next = type === 'tex' ? (body.trim() ? mdToTex(body, title) : TEX_START(title) + '\n\n\\end{document}\n') : blankTex(body) ? '' : texToMd(body);
  store.put({id, type, body: next, sample: false});
  note = null;
  open(id);
  if (body.trim() && !(was === 'tex' && blankTex(body))) toast(type === 'tex' ? 'Turned into LaTeX' : 'Turned into Markdown', 'Undo', () => { store.put({id, type: was, body}); note = null; open(id); });
}

/* ---- the list ---- */
const folded = new Set(JSON.parse(ls('folded') || '["\\u0000trash"]'));
const when = t => { const d = new Date(t), days = (new Date().setHours(0, 0, 0, 0) - new Date(t).setHours(0, 0, 0, 0)) / 864e5; return days <= 0 ? d.toLocaleTimeString([], {hour: 'numeric', minute: '2-digit'}) : days < 7 ? d.toLocaleDateString([], {weekday: 'long'}) : d.toLocaleDateString([], {day: 'numeric', month: 'short', year: days > 300 ? 'numeric' : undefined}); };
/* the first words of a note, without its marks */
const gist = n => (n.type === 'tex' ? n.body.replace(/^[\s\S]*?\\begin\{document\}/, '').slice(0, 500).replace(/%.*$/gm, '').replace(/\\(?:begin|end|label|cite|ref|eqref|includegraphics)\*?(?:\[[^\]]*\]|\{[^}]*\})+|\\[a-zA-Z]+\*?/g, ' ').replace(/[{}$~\\]/g, ' ')
  : n.body.slice(0, 400).replace(/```\w*|^\s*(?:#{1,6}|>|[-*+]|\d+\.)\s+(?:\[[ xX]\]\s*)?|\[!\w+\]|\*\*|~~|==|`|\$\$?|!?\[\[|\]\]|^\|?[\s:|-]+\|$/gm, '').replace(/!?\[([^\]]*)\]\([^)]*\)/g, '$1').replace(/\|/g, ' ')).replace(/\s+/g, ' ').trim().slice(0, 90);
function row(n, words) {
  const b = el('button', {type: 'button', className: 'row', onclick: () => n.trashed ? trashed(n) : open(n.id)},
    el('span', {className: 'name', textContent: n.title || 'Untitled'}), n.type === 'tex' ? el('span', {className: 'tex', textContent: 'TeX'}) : null, words || el('small', {}, el('time', {textContent: when(n.updated)}), gist(n)));
  if (n.id === note?.id) b.setAttribute('aria-current', 'page');
  b.title = 'Edited ' + when(n.updated);
  return b;
}
function group(key, name, rows) {
  const open = !folded.has(key);
  const h = el('button', {type: 'button', className: 'group', innerHTML: icon('chev'), onclick: () => { open ? folded.add(key) : folded.delete(key); ls('folded', JSON.stringify([...folded])); list(); }}, el('span', {textContent: name}), el('i', {textContent: rows.length}));
  h.setAttribute('aria-expanded', open);
  return el('section', {}, h, ...(open ? rows : []));
}
function list() {
  const all = live().sort((a, b) => b.updated - a.updated), q = findText.trim().toLowerCase(), box = $('list'), top = box.scrollTop;
  if (q) {
    const terms = q.split(/\s+/);
    const hits = all.filter(n => { const s = `${n.title} ${n.folder} ${n.body}`.toLowerCase(); return terms.every(w => s.includes(w)); })
      .sort((a, b) => (b.title || '').toLowerCase().includes(q) - (a.title || '').toLowerCase().includes(q));
    box.replaceChildren(...hits.map(n => {
      const at = n.body.toLowerCase().indexOf(terms[0]);
      return row(n, at < 0 ? null : el('small', {}, n.body.slice(Math.max(0, at - 24), at).replace(/\s+/g, ' '), el('mark', {textContent: n.body.slice(at, at + terms[0].length)}), n.body.slice(at + terms[0].length, at + 70).replace(/\s+/g, ' ')));
    }), hits.length ? '' : el('p', {className: 'soft', textContent: 'No notes match.'}));
    return;
  }
  const folders = [...new Set(all.map(n => n.folder).filter(Boolean))].sort((a, b) => a.localeCompare(b)), trash = store.notes().filter(n => n.trashed).sort((a, b) => b.trashed - a.trashed);
  box.replaceChildren(...all.filter(n => !n.folder).map(n => row(n)), ...folders.map(f => group(f, f, all.filter(n => n.folder === f).map(n => row(n)))),
    all.length ? '' : el('p', {className: 'soft', textContent: 'No notes yet.'}), trash.length ? group('\0trash', 'Deleted', trash.map(n => row(n))) : '');
  box.scrollTop = top;
}
$('find').oninput = e => { findText = e.target.value; list(); };
$('find').onkeydown = e => {
  if (e.key === 'Enter') { const b = $('list').querySelector('.row'); if (b) { b.click(); $('find').value = findText = ''; list(); } }
  if (e.key === 'Escape') { $('find').value = findText = ''; list(); editor.focus(); }
  if (e.key === 'ArrowDown') { e.preventDefault(); $('list').querySelector('.row')?.focus(); }
};
$('list').onkeydown = e => {
  const step = {ArrowDown: 1, ArrowUp: -1}[e.key];
  if (!step) return;
  e.preventDefault();
  const all = [...$('list').querySelectorAll('button')], i = all.indexOf(document.activeElement) + step;
  i < 0 ? $('find').focus() : all[i]?.focus();
};
function side(on) {
  document.body.classList.toggle('noside', !on);
  $('side').inert = !on;
  $('veil').hidden = !(on && phone.matches);
  $('b-open').hidden = on && !phone.matches;
  if (!phone.matches) ls('side', on ? 'on' : 'off');
}
$('b-open').onclick = () => { side(true); };
$('b-close').onclick = $('veil').onclick = () => { side(false); };
$('b-md').onclick = () => create('md', folderNow());
$('b-tex').onclick = () => create('tex', folderNow());
const folderNow = () => note?.folder ? {folder: note.folder} : {};

/* ---- title, counts, links ---- */
/* as tall as its text; measured again whenever it appears or its width changes */
const fitTitle = () => { const t = $('title'); t.style.height = 'auto'; t.style.height = t.scrollHeight ? t.scrollHeight + 'px' : ''; };
let titleWide = 0;
new ResizeObserver(([e]) => { const w = e.contentRect.width; if (w !== titleWide) { titleWide = w; if (w) requestAnimationFrame(fitTitle); } }).observe($('title'));
document.fonts?.ready.then(() => note && fitTitle());
$('title').oninput = e => { if (/\n/.test(e.target.value)) e.target.value = e.target.value.replace(/\s*\n\s*/g, ' '); fitTitle(); if (note) document.title = `${e.target.value || 'Untitled'} · note`; };
$('title').onchange = e => {
  if (!note) return;
  flush();
  const old = note.title, title = e.target.value.trim();
  if (title === old) return;
  // a LaTeX document that still has the title it was given follows along
  let {body} = note;
  if (note.type === 'tex') body = body.replace(`\\title{${old || 'Untitled'}}`, () => `\\title{${title || 'Untitled'}}`);
  note = store.put({id: note.id, title, body, sample: false});
  if (!file) editor.replace(body);
  // [[links]] to this note keep working
  if (old && title && !byTitle(old)) for (const n of live()) if (n.type === 'md' && wikiLinks(n.body).some(l => l.toLowerCase() === old.toLowerCase())) {
    const safe = old.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    store.put({id: n.id, body: n.body.replace(new RegExp(`\\[\\[\\s*${safe}\\s*(?=\\||\\]\\])`, 'gi'), () => '[[' + title)});
  }
  draw();
};
$('title').onkeydown = e => { if (e.key === 'Enter' || (e.key === 'ArrowDown' && note?.type === 'md')) { e.preventDefault(); $('title').blur(); if (shown() === 'read') setView('write'); editor.focus(); } };
function counts() {
  const s = file ? file.text || '' : note.body;
  const n = (note.type === 'tex' ? s.replace(/^[\s\S]*?\\begin\{document\}/, '').replace(/(?<!\\)%.*$/gm, '').replace(/\\[a-zA-Z]+\*?(\[[^\]]*\])?/g, ' ') : s).match(/[\p{L}\p{N}][\p{L}\p{N}'’-]*/gu)?.length || 0;
  $('count').textContent = `${n.toLocaleString()} word${n === 1 ? '' : 's'}`;
}
let linkers = [];
function links() {
  linkers = note.title ? live().filter(n => n.id !== note.id && n.type === 'md' && wikiLinks(n.body).some(l => l.toLowerCase() === note.title.toLowerCase())) : [];
  $('b-links').hidden = !linkers.length;
  $('b-links').textContent = `Linked from ${linkers.length} note${linkers.length === 1 ? '' : 's'}`;
}
$('b-links').onclick = () => menu($('b-links'), linkers.map(n => [n.title || 'Untitled', () => open(n.id)]));

/* ---- menus ---- */
let menuFrom = null;
function menu(from, entries, keys = true) {
  popup(from, entries.filter(Boolean).map(e => e === '-' ? el('hr') : el('button', {type: 'button', role: 'menuitem', className: e[3] || '', onclick: () => { closeMenu(); e[1](); }}, el('span', {textContent: e[0]}), e[2] ? el('kbd', {textContent: e[2]}) : null)), '', keys);
}
/* anything that opens from a button. keys: move into it, otherwise the cursor (and a phone's keyboard) stay in the note */
function popup(from, nodes, cls = '', keys = true) {
  const m = $('menu');
  if (!m.hidden && menuFrom === from) return closeMenu();
  closeMenu();
  menuFrom = from;
  m.className = 'menu ' + cls;
  m.style.left = m.style.top = m.style.maxHeight = '';
  m.replaceChildren(...nodes);
  m.hidden = false; m.scrollTop = 0;
  from.setAttribute('aria-expanded', 'true');
  if (!(phone.matches && cls)) {
    const r = from.getBoundingClientRect(), o = document.body.getBoundingClientRect(), w = m.offsetWidth, h = m.offsetHeight, H = o.height;
    m.style.left = Math.max(8, Math.min(from.closest('.fmt') ? r.left : r.right - w, innerWidth - w - 8)) + 'px';
    // the Insert list stays under its button and scrolls when the window is short
    if (cls === 'gallery') { m.style.top = r.bottom - o.top + 6 + 'px'; m.style.maxHeight = H - (r.bottom - o.top) - 14 + 'px'; }
    else m.style.top = Math.max(8, r.bottom - o.top + h + 8 > H ? r.top - o.top - h - 6 : r.bottom - o.top + 6) + 'px';
  }
  if (keys) m.querySelector('button')?.focus();
}
function closeMenu() { $('menu').hidden = true; menuFrom?.setAttribute('aria-expanded', 'false'); menuFrom = null; }
$('menu').onmousedown = e => { if (!e.target.closest('input')) e.preventDefault(); };
addEventListener('pointerdown', e => { if (!$('menu').hidden && !e.target.closest('#menu') && !menuFrom?.contains(e.target)) closeMenu(); });
$('menu').onkeydown = e => {
  const all = [...$('menu').querySelectorAll('button')], i = all.indexOf(document.activeElement);
  if (e.key === 'Escape') { const f = menuFrom; closeMenu(); f?.focus(); }
  if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); all[(i + (e.key === 'ArrowDown' ? 1 : -1) + all.length) % all.length].focus(); }
  if (e.key === 'Tab') closeMenu();
};
/* ---- the formatting bar ---- */
const BAR = {
  md: ['bold', 'italic', 'strike', 'mark', 'code', 0, 'bullet', 'number', 'task', 0, 'table', 'picture', 'link', 'note', 0, 'quote', 'callout', 'codeblock', 0, 'inline', 'math', 0, 'undo', 'redo'],
  tex: ['bold', 'italic', 'underline', 'code', 0, 'bullet', 'number', 0, 'table', 'picture', 'link', 0, 'inline', 'math', 'align', 'matrix', 0, 'cite', 'foot', 'circuit', 'plot', 0, 'undo', 'redo'],
  cell: [['rowplus', 'Add a row', g => g.addRow()], ['rowminus', 'Delete this row', g => g.delRow()], ['colplus', 'Add a column', g => g.addCol()], ['colminus', 'Delete this column', g => g.delCol()], 0,
    ['left', 'Line up left', g => g.align('left')], ['center', 'Line up in the middle', g => g.align('center')], ['right', 'Line up right', g => g.align('right')], 0,
    ['bold', 'Bold', g => g.wrap('**')], ['italic', 'Italic', g => g.wrap('*')], ['code', 'Code', g => g.wrap('`')], ['inline', 'Math', g => g.wrap('$')], 0,
    ['pen', 'Edit as text', g => g.source()], ['trash', 'Delete the table', g => g.remove()]]
};
const STYLES = [['text', 'Text'], ['h1', 'Heading 1'], ['h2', 'Heading 2'], ['h3', 'Heading 3']], TEX_STYLES = [['text', 'Text'], ['h1', 'Section'], ['h2', 'Subsection'], ['h3', 'Subsubsection']];
const styles = () => note.type === 'tex' ? TEX_STYLES : STYLES;
let barKind = '';
const tool = (ic, name, fn, id) => { const b = el('button', {type: 'button', className: 'tool', title: name, innerHTML: icon(ic), onclick: fn}); b.setAttribute('aria-label', name); if (id) { b.dataset.id = id; b.setAttribute('aria-pressed', 'false'); } return b; };
function drawFmt() {
  if (!note) return;
  const kind = file && !/\.(tex|sty|cls)$/.test(file.name) ? 'plain' : grid ? 'cell' : note.type;
  $('fmt').hidden = kind === 'plain';
  $('b-insert').hidden = $('b-style').hidden = kind === 'cell';
  if (kind !== barKind && kind !== 'plain') {
    const keyOf = id => { const k = item(id)?.key; return k ? ` (${MOD}${k})` : ''; };
    $('strip').replaceChildren(...BAR[kind].map(x => !x ? el('i') : kind === 'cell' ? tool(x[0], x[1], () => x[2](grid)) :
      x === 'undo' || x === 'redo' ? tool(x, x === 'undo' ? 'Undo' : 'Redo', () => editor.run(x)) : tool(item(x).icon || x, item(x).name + keyOf(x), e => go(x, e), x)));
    if (kind === 'tex') $('strip').prepend(...[['rowplus', 'Add a row to this table', 'row'], ['colplus', 'Add a column to this table', 'col']].map(([i, n, w]) => { const b = tool(i, n, () => editor.texTable(w)); b.classList.add('intable'); return b; }));
    if (kind === 'cell' || barKind === 'cell') $('strip').scrollLeft = 0;
    $('fmt').dataset.kind = barKind = kind;
  }
  light();
}
/* the buttons for what the cursor is in light up */
function light() {
  if (!note || file && barKind === 'plain') return;
  if (grid) return;
  const on = editor.active();
  for (const b of $('strip').children) if (b.dataset.id) b.setAttribute('aria-pressed', on.has(b.dataset.id));
  $('fmt').classList.toggle('tabular', on.has('tabular'));
  const name = (styles().find(([id]) => id !== 'text' && on.has(id)) || styles()[0])[1];
  if ($('b-style').textContent !== name) $('b-style').innerHTML = `<span>${name}</span>${icon('down')}`;
}
let from = null;
function go(id, e) { from = e?.currentTarget || null; editor.run(id); }
/* buttons here never take the cursor out of the note */
$('fmt').onmousedown = e => e.preventDefault();
$('b-style').onclick = e => popup($('b-style'), styles().map(([id, name]) => el('button', {type: 'button', role: 'menuitem', className: 's-' + id, textContent: name, onclick: () => { closeMenu(); editor.run(id); editor.focus(); }})), '', !e.detail);
$('b-insert').onclick = e => {
  from = $('b-insert');
  popup(from, GROUPS.flatMap(([g, name]) => {
    const all = itemsFor(note.type).filter(i => i.g === g && !(file && i.id === 'bib'));
    return [el('h3', {textContent: name}), el('div', {className: 'cards'}, ...all.map(i => el('button', {type: 'button', role: 'menuitem', innerHTML: icon(i.icon || i.id), onclick: () => { closeMenu(); editor.focus(); from = $('b-insert'); editor.run(i.id); }}, el('span', {textContent: i.name}), el('code', {textContent: i[note.type]}))))];
  }), 'gallery', !e.detail);
};
/* the things that need an answer first */
function askFor(id) {
  if (id === 'table') return tableSize();
  if (id === 'picture') return pick();
  if (id === 'link') return linkDialog();
  if (id === 'note') return noteLink();
  if (id === 'bib') return bibliography();
  if (id === 'file') return newFile();
}
function tableSize() {
  const R = 7, C = 6, box = el('div', {className: 'size'}), say = el('p', {textContent: 'Pick a size'}), cells = [];
  const show = (r, c) => { cells.forEach((b, i) => b.classList.toggle('on', Math.floor(i / C) < r && i % C < c)); say.textContent = r ? `${r} row${r > 1 ? 's' : ''}, ${c} column${c > 1 ? 's' : ''}` : 'Pick a size'; };
  for (let i = 0; i < R * C; i++) {
    const r = Math.floor(i / C) + 1, c = i % C + 1, b = el('button', {type: 'button', onclick: () => { closeMenu(); editor.table(Math.max(2, r), c); }});
    b.setAttribute('aria-label', `${r} rows, ${c} columns`);
    b.onpointerenter = b.onfocus = () => show(r, c);
    cells.push(b);
  }
  box.append(...cells);
  popup(from?.isConnected && !$('fmt').hidden ? from : $('b-insert'), [say, box], 'sizer', false);
}
async function linkDialog() {
  const sel = editor.selected(), isUrl = /^(https?:\/\/|www\.)\S+$/.test(sel.trim());
  const words = el('input', {id: 'd-words', value: isUrl ? '' : sel.replace(/\s+/g, ' '), autocomplete: 'off'}), url = el('input', {id: 'd-url', value: isUrl ? sel.trim() : '', autocomplete: 'off', inputMode: 'url', autocapitalize: 'off', spellcheck: false, placeholder: 'https://'});
  const fields = [el('label', {htmlFor: 'd-url', textContent: 'Address'}), url, el('label', {htmlFor: 'd-words', textContent: 'Words to show'}), words];
  if (await ask('Web link', '', [['Add the link', 'go', 'main'], ['Cancel', '']], fields) !== 'go' || !url.value.trim()) return editor.focus();
  const u = url.value.trim();
  editor.link(words.value.trim(), /^[a-z][a-z\d+.-]*:/i.test(u) ? u : 'https://' + u);
}
function noteLink() {
  const find = el('input', {type: 'search', placeholder: 'Find a note', autocomplete: 'off'}), box = el('div', {});
  find.setAttribute('aria-label', 'Find a note');
  const use = t => { closeMenu(); editor.text(`[[${t}]]`); };
  const fill = () => {
    const q = find.value.trim(), all = env.titles().filter(t => t.toLowerCase().includes(q.toLowerCase())).slice(0, 8);
    box.replaceChildren(...all.map(t => el('button', {type: 'button', role: 'menuitem', textContent: t, onclick: () => use(t)})), q && !byTitle(q) ? el('button', {type: 'button', role: 'menuitem', textContent: `New note “${q}”`, onclick: () => use(q)}) : '', !all.length && !q ? el('p', {textContent: 'No other notes yet. Type a name to link to a new one.'}) : '');
  };
  find.oninput = fill;
  find.onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); box.querySelector('button')?.click(); } };
  fill();
  popup(from?.isConnected && !$('fmt').hidden ? from : $('b-insert'), [find, box], 'picker', false);
  find.focus();
}
/* the headings, to jump to */
function outline(btn) {
  const tex = note.type === 'tex', text = file ? file.text || '' : note.body, out = [];
  let fence = false;
  text.split('\n').forEach((l, i) => {
    if (!tex && /^\s*(```|~~~)/.test(l)) fence = !fence;
    const m = fence ? null : tex ? /^\s*\\(part|chapter|section|subsection|subsubsection)\*?\{(.*)\}/.exec(l) : /^(#{1,6})\s+(.+)/.exec(l);
    if (m) out.push([tex ? {part: 0, chapter: 0, section: 1, subsection: 2, subsubsection: 3}[m[1]] : m[1].length, m[2].replace(/[*`=~$]{1,2}/g, ''), i + 1]);
  });
  const low = Math.min(...out.map(o => o[0]));
  popup(btn, out.length ? out.map(([d, t, n], k) => { const b = el('button', {type: 'button', role: 'menuitem', textContent: t, onclick: () => { closeMenu(); if (shown() === 'read' && !tex) $('page').querySelectorAll('h1:not(.doctitle),h2,h3,h4,h5,h6')[k]?.scrollIntoView({block: 'start'}); else { if (shown() === 'read') setView('write'); editor.goto(n); } }}); b.style.paddingLeft = 11 + (d - low) * 16 + 'px'; return b; }) : [el('p', {textContent: 'No headings yet.'})]);
}
$('b-outline').onclick = () => outline($('b-outline'));
$('crumb').onclick = () => moveTo();
$('b-more').onclick = () => menu($('b-more'), [
  ...(phone.matches ? [['Headings', () => outline($('b-more'))], linkers.length ? [`Linked from ${linkers.length} note${linkers.length === 1 ? '' : 's'}`, () => menu($('b-more'), linkers.map(n => [n.title || 'Untitled', () => open(n.id)]))] : null, '-'] : []),
  ['Move to a folder', moveTo], ['Duplicate', duplicate], ['Attached files', filesDialog], '-',
  note.type === 'md' ? ['Download .md', download] : ['Download source', download], note.type === 'md' ? ['Print or save as PDF', printNote] : ['Download PDF', pdf],
  ['Open .md or .tex files', () => pick(true)], '-', ['Keyboard shortcuts', shortcuts], ['Delete', trash, '', 'bad']
]);

/* ---- what the menus do ---- */
function trash() {
  flush();
  const n = note;
  store.put({id: n.id, trashed: Date.now()});
  note = null; file = null; preview.leave();
  const next = live().sort((a, b) => b.updated - a.updated)[0];
  next ? open(next.id, false) : draw();
  toast(`Deleted ${n.title || 'Untitled'}`, 'Undo', () => { store.put({id: n.id, trashed: 0}); open(n.id); });
}
async function trashed(n) {
  const a = await ask(n.title || 'Untitled', 'This note was deleted.', [['Put it back', 'back', 'main'], ['Delete for good', 'gone', 'bad']]);
  if (a === 'back') { store.put({id: n.id, trashed: 0}); open(n.id); }
  if (a === 'gone' && await ask('Delete it for good?', 'It can’t be brought back after this.', [['Delete for good', 'yes', 'bad'], ['Keep it', '']]) === 'yes') { store.remove(n.id); list(); }
}
function duplicate() {
  flush();
  const {type, title, folder, body} = store.get(note.id), from = store.files(note.id);
  const n = store.put({id: store.uid(), kind: 'note', type, folder, body, title: `${title || 'Untitled'} copy`});
  from.forEach(({name, mime, text, data}) => store.put({id: store.uid(), kind: 'file', note: n.id, name, mime, text, data}));
  open(n.id);
}
async function moveTo() {
  const input = el('input', {id: 'd-folder', value: note.folder || '', autocomplete: 'off', placeholder: 'No folder'}), data = el('datalist', {id: 'd-folders'}, ...[...new Set(live().map(n => n.folder).filter(Boolean))].map(value => el('option', {value})));
  input.setAttribute('list', 'd-folders');
  if (await ask('Move to a folder', 'Pick one or type a new name. Leave it empty for no folder.', [['Move', 'go', 'main'], ['Cancel', '']], [el('label', {htmlFor: 'd-folder', textContent: 'Folder'}), input, data]) !== 'go') return;
  flush();
  folded.delete(input.value.trim());
  note = store.put({id: note.id, folder: input.value.trim()});
  draw();
}
const b64 = u8 => { let s = ''; for (let i = 0; i < u8.length; i += 32768) s += String.fromCharCode(...u8.subarray(i, i + 32768)); return btoa(s); };
function sources(n) {
  const main = strToU8(n.body), extra = store.files(n.id);
  return extra.length || n.type === 'tex' ? {extra: Object.fromEntries(extra.map(f => [f.name, f.data ? bytes(f).raw : strToU8(f.text || '')])), main} : {extra: {}, main};
}
function download() {
  flush();
  const name = fileSafe(note.title), ext = note.type === 'md' ? '.md' : '.tex', {main, extra} = sources(store.get(note.id));
  Object.keys(extra).length ? save(name + '.zip', zipSync({[note.type === 'md' ? name + ext : 'main.tex']: main, ...extra}), 'application/zip') : save(name + ext, main);
}
function downloadAll() {
  flush();
  const out = {};
  for (const n of live()) {
    const dir = n.folder ? fileSafe(n.folder) + '/' : '', name = fileSafe(n.title), {main, extra} = sources(n);
    let base = dir + name;
    for (let i = 2; out[base + '.md'] || out[base + '.tex'] || out[base + '/main.tex']; i++) base = `${dir}${name} ${i}`;
    if (n.type === 'tex' && Object.keys(extra).length) { out[base + '/main.tex'] = main; for (const k in extra) out[`${base}/${k}`] = extra[k]; }
    else { out[base + (n.type === 'md' ? '.md' : '.tex')] = main; for (const k in extra) out[dir + k] = extra[k]; }
  }
  save(`notes ${new Date().toISOString().slice(0, 10)}.zip`, zipSync(out), 'application/zip');
}
function printNote() { flush(); drawPage(); const t = document.title; document.title = fileSafe(note.title); print(); document.title = t; }
async function pdf() {
  const b = $('b-pdf'), id = note.id, name = fileSafe(note.title);
  if (shown() === 'write') setView(phone.matches ? 'read' : 'both');
  b.disabled = true; b.innerHTML = '<span>Making the </span>PDF…';
  try {
    clearTimeout(compileTimer);
    // wait for the page on screen to be this version
    compile(0);
    await new Promise(r => setTimeout(r, 30));
    for (let i = 0; i < 600 && $('read').classList.contains('busy'); i++) await new Promise(r => setTimeout(r, 100));
    const data = await preview.pdf();
    if (note?.id === id) save(name + '.pdf', data, 'application/pdf');
  } catch (e) { toast(`No PDF: ${e.message}`); }
  b.disabled = false; b.innerHTML = '<span>Download </span>PDF';
}
$('b-pdf').onclick = pdf;
$('b-in').onclick = () => preview.zoom(1);
$('b-out').onclick = () => preview.zoom(-1);
$('b-fit').onclick = () => preview.zoom(0);
$('b-find').onclick = () => preview.find(activePath(), editor.line());
$('b-problems').onclick = e => { const on = $('problems').hidden; $('problems').hidden = !on; e.currentTarget.setAttribute('aria-expanded', on); };

/* ---- attached files ---- */
let picking = false;
function pick(asNotes = false) { picking = asNotes; $('pick').accept = asNotes ? '.md,.markdown,.txt,.tex' : ''; $('pick').value = ''; $('pick').click(); }
$('pick').onchange = e => picking ? openFiles([...e.target.files]) : attach([...e.target.files]);
async function openFiles(files) {
  let last = null;
  for (const f of files) {
    const type = /\.tex$/i.test(f.name) ? 'tex' : 'md';
    last = store.put({id: store.uid(), kind: 'note', type, title: f.name.replace(/\.(md|markdown|txt|tex)$/i, ''), folder: note?.folder || '', body: (await f.text()).replace(/\r\n?/g, '\n')});
  }
  if (last) open(last.id);
}
const TEXTY = /\.(bib|tex|sty|cls|bst|txt|csv|dat|md)$/i;
function freeName(name, but) {
  const taken = new Set(store.files(note.id).filter(f => f.id !== but).map(f => f.name)); taken.add('main.tex');
  const clean = name.replace(/[^\w.\-+]+/g, '-').replace(/^[-.]+/, '') || 'file', dot = clean.lastIndexOf('.');
  const a = dot > 0 ? clean.slice(0, dot) : clean, z = dot > 0 ? clean.slice(dot) : '';
  let out = clean;
  for (let i = 2; taken.has(out); i++) out = `${a}-${i}${z}`;
  return out;
}
/* LaTeX reads PNG, JPEG and PDF, so any other picture becomes one of those; huge photos are made smaller */
async function readFile(f) {
  if (TEXTY.test(f.name)) return {name: f.name, mime: 'text/plain', text: (await f.text()).replace(/\r\n?/g, '\n')};
  if (!f.type.startsWith('image/')) return {name: f.name, mime: f.type || 'application/octet-stream', data: b64(new Uint8Array(await f.arrayBuffer()))};
  const url = URL.createObjectURL(f), img = new Image();
  img.src = url;
  try { await img.decode(); } catch { URL.revokeObjectURL(url); throw new Error(`${f.name} isn't a picture this browser can read`); }
  const w = img.naturalWidth || 1200, h = img.naturalHeight || 900, k = Math.min(1, 2400 / Math.max(w, h)), ok = /png|jpeg/.test(f.type);
  if (ok && k === 1 && f.size < 1.5e6) { URL.revokeObjectURL(url); return {name: f.name, mime: f.type, data: b64(new Uint8Array(await f.arrayBuffer()))}; }
  const c = el('canvas', {width: Math.round(w * k), height: Math.round(h * k)}), g = c.getContext('2d');
  const jpg = f.type === 'image/jpeg' || /heic|heif/.test(f.type) || (f.size > 1.5e6 && f.type !== 'image/png');
  if (jpg) { g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); }
  g.drawImage(img, 0, 0, c.width, c.height);
  URL.revokeObjectURL(url);
  const blob = await new Promise(r => c.toBlob(r, jpg ? 'image/jpeg' : 'image/png', .88));
  return {name: f.name.replace(/\.\w+$/, '') + (jpg ? '.jpg' : '.png'), mime: blob.type, data: b64(new Uint8Array(await blob.arrayBuffer()))};
}
async function attach(list) {
  if (!note) return;
  const to = note.id;
  for (const f of list) {
    try {
      const x = await readFile(f);
      if (x.data?.length > 5.5e6) throw new Error(`${f.name} is over 4 MB`);
      if (note?.id !== to) return;
      const s = store.put({...x, id: store.uid(), kind: 'file', note: to, name: freeName(x.name)});
      const pic = /^image\//.test(s.mime);
      if (note.type === 'md') { if (pic) editor.block(`![](${s.name})`); else toast(`${s.name} is attached. Find it in the note menu.`); }
      else if (pic || s.mime === 'application/pdf') { if (file && !/\.tex$/.test(file.name)) openFile(null); editor.block(`\\begin{figure}[ht]\n  \\centering\n  \\includegraphics[width=0.8\\linewidth]{${s.name}}\n  \\caption{¦}\n\\end{figure}`, ['graphicx']); }
      else openFile(s);
    } catch (e) { toast(e.message); }
  }
  editor.refresh(); tabs(); compile();
}
function tabs() {
  const texts = note.type === 'tex' ? store.files(note.id).filter(f => !f.data) : [], box = $('tabs');
  box.hidden = !texts.length;
  box.replaceChildren(...[null, ...texts].map(f => {
    const b = el('button', {type: 'button', role: 'tab', textContent: f ? f.name : 'main.tex', onclick: () => { openFile(f); editor.focus(); }});
    b.setAttribute('aria-selected', (file?.id || null) === (f?.id || null));
    return b;
  }));
}
async function newFile() {
  const input = el('input', {id: 'd-name', value: 'refs.bib', autocomplete: 'off', spellcheck: false});
  if (await ask('New file', 'Use it from the document with \\input{…} or \\bibliography{…}.', [['Create', 'go', 'main'], ['Cancel', '']], [el('label', {htmlFor: 'd-name', textContent: 'Name'}), input]) !== 'go') return;
  let name = input.value.trim() || 'file.tex';
  if (!TEXTY.test(name)) name += '.tex';
  openFile(store.put({id: store.uid(), kind: 'file', note: note.id, name: freeName(name), mime: 'text/plain', text: ''}));
  editor.focus();
}
function bibliography() {
  let bib = store.files(note.id).find(f => /\.bib$/.test(f.name));
  bib ||= store.put({id: store.uid(), kind: 'file', note: note.id, name: 'refs.bib', mime: 'text/plain', text: SAMPLE_BIB});
  if (file) openFile(null);
  if (!/\\bibliography\{/.test(note.body)) {
    const end = note.body.lastIndexOf('\\end{document}'), add = `\\bibliographystyle{plain}\n\\bibliography{${bib.name.replace(/\.bib$/, '')}}\n\n`;
    const body = end < 0 ? note.body + '\n' + add : note.body.slice(0, end) + add + note.body.slice(end);
    note = store.put({id: note.id, body, sample: false});
    editor.replace(body);
  }
  tabs(); compile();
  toast(`Sources go in ${bib.name}. Cite one with \\cite{…}.`);
}
async function filesDialog() {
  flush();
  const box = el('ul', {className: 'files'});
  const fill = () => {
    const all = store.files(note.id);
    box.replaceChildren(...all.map(f => {
      const name = el('input', {value: f.name, spellcheck: false, onchange: () => { const n = freeName(name.value.trim() || f.name, f.id); name.value = n; store.put({id: f.id, name: n}); tabs(); compile(); }});
      name.setAttribute('aria-label', 'File name');
      return el('li', {}, f.data && /^image/.test(f.mime) ? el('img', {src: bytes(f).url, alt: ''}) : el('span', {className: 'ext', textContent: f.name.split('.').pop()}), name,
        el('button', {type: 'button', textContent: 'Save', onclick: () => save(f.name, f.data ? bytes(f).raw : f.text || '', f.mime)}),
        el('button', {type: 'button', className: 'bad', textContent: 'Remove', onclick: () => {
          if (file?.id === f.id) openFile(null);
          store.remove(f.id); fill(); tabs(); compile(); editor.refresh();
        }}));
    }), all.length ? '' : el('li', {className: 'soft', textContent: 'No files yet. Drop or paste a picture into the note, or add one here.'}));
  };
  fill();
  if (await ask('Attached files', '', [['Add a file', 'add', 'main'], ['Close', '']], [box]) === 'add') pick();
}
/* drop and paste */
addEventListener('dragover', e => { if ([...e.dataTransfer?.types || []].includes('Files')) e.preventDefault(); });
addEventListener('drop', e => {
  const all = [...e.dataTransfer?.files || []];
  if (!all.length) return;
  e.preventDefault();
  const inEditor = e.target.closest?.('#write'), asNotes = all.filter(f => /\.(md|markdown)$/i.test(f.name) || (/\.tex$/i.test(f.name) && !(inEditor && note?.type === 'tex')));
  if (asNotes.length) openFiles(asNotes);
  const rest = all.filter(f => !asNotes.includes(f));
  if (rest.length) {
    const at = inEditor && editor.view.posAtCoords({x: e.clientX, y: e.clientY});
    if (at != null && at !== false) editor.view.dispatch({selection: {anchor: at}});
    attach(rest);
  }
}, true);
$('write').addEventListener('paste', e => { const f = [...e.clipboardData?.files || []]; if (f.length && !e.clipboardData.getData('text/plain')) { e.preventDefault(); e.stopPropagation(); attach(f.map(x => x.name === 'image.png' ? new File([x], `picture-${Date.now().toString(36)}.png`, {type: x.type}) : x)); } }, true);

/* ---- dialogs ---- */
function ask(title, text, buttons, extra = []) {
  const d = $('dialog');
  return new Promise(done => {
    const form = el('form', {method: 'dialog'}, el('h2', {textContent: title}), text ? el('p', {textContent: text}) : null, ...extra,
      el('div', {className: 'acts'}, ...buttons.map(([label, value, cls]) => el('button', {value, textContent: label, className: cls || ''}))));
    d.replaceChildren(form);
    d.returnValue = '';
    d.onclose = () => done(d.returnValue);
    d.showModal();
    (d.querySelector('input:not([aria-label])') || d.querySelector('.acts button')).focus();
  });
}
$('dialog').addEventListener('click', e => { if (e.target === $('dialog')) $('dialog').close(''); });
function shortcuts() {
  const rows = [['Search notes', MOD + 'P'], ['New note', 'Alt+N'], ['Write or read', MOD + 'E'], ['Bold', MOD + 'B'], ['Italic', MOD + 'I'], ['Math', MOD + (MAC ? '⇧' : 'Shift+') + 'M'], ['Link', MOD + 'K'], ['Heading 1, 2, 3', MOD + (MAC ? '⌥' : 'Alt+') + '1, 2, 3'], ['List: numbers, dots, boxes', MOD + (MAC ? '⇧' : 'Shift+') + '7, 8, 9'], ['Insert anything', '/ on a new line'], ['Comment out (LaTeX)', MOD + '/'], ['Show this line on the page (LaTeX)', MOD + 'J'], ['Find in this note', MOD + 'F']];
  ask('Keyboard shortcuts', '', [['Close', '']], [el('dl', {className: 'keys'}, ...rows.flatMap(([a, k]) => [el('dt', {textContent: a}), el('dd', {}, el('kbd', {textContent: k}))]))]);
}
addEventListener('keydown', e => {
  if ($('dialog').open) return;
  const mod = MAC ? e.metaKey : e.ctrlKey, k = e.key.toLowerCase();
  if (mod && !e.altKey && !e.shiftKey && (k === 'p' || k === 'o')) { e.preventDefault(); side(true); $('find').focus(); $('find').select(); }
  else if (mod && !e.shiftKey && k === 's') { e.preventDefault(); flush(); store.sync(); if (note?.type === 'tex') compile(0); }
  else if (mod && !e.shiftKey && k === 'e' && note) { e.preventDefault(); setView(shown() === 'read' ? (note.type === 'tex' && !phone.matches ? 'both' : 'write') : 'read'); if (shown() !== 'read') editor.focus(); else $('b-open').focus(); }
  else if (mod && !e.shiftKey && k === 'j' && note?.type === 'tex') { e.preventDefault(); preview.find(activePath(), editor.line()); }
  else if (e.altKey && e.code === 'KeyN' && !mod) { e.preventDefault(); create('md', folderNow()); }
}, true);

/* ---- signing in ---- */
const STATE = {
  local: ['Sign in to sync', 'Saved on this device'], saving: ['Syncing', 'Saving'], saved: ['Synced', 'Saved'], offline: ['Can’t reach sync', 'Saved on this device'],
  error: ['Sync has a problem', 'Saved on this device'], expired: ['Sign in again to sync', 'Saved on this device'], full: ['Storage is full', 'Not saved: storage is full'], nodisk: ['Sign in to sync', 'Not saved on this device']
};
function drawState() {
  const {state} = store.status();
  $('b-sync').textContent = STATE[state][0]; $('b-sync').dataset.state = state;
  $('saved').textContent = STATE[state][1]; $('saved').className = /^Not/.test(STATE[state][1]) ? 'bad' : '';
}
$('b-sync').onclick = () => store.signedIn() ? account() : signIn();
async function account() {
  const {state, pending} = store.status();
  const text = state === 'saved' ? 'Everything here is also on your other signed-in devices.' : state === 'offline' ? `The sync server isn’t answering. ${pending ? 'Your changes are safe on this device and will go up when it does.' : ''}` : 'Your latest changes are on their way.';
  const a = await ask('Your notes', text, [['Sync now', 'sync', 'main'], ['Download all notes', 'zip'], ['Sign out', 'out']]);
  if (a === 'sync') store.sync();
  if (a === 'zip') downloadAll();
  if (a === 'out') {
    if (await ask('Sign out here?', 'The notes come off this device. They stay on your others.', [['Sign out', 'yes', 'main'], ['Cancel', '']]) !== 'yes') return;
    flush();
    if (!await store.end()) toast('Some changes haven’t reached the server yet, so you’re still signed in.');
  }
}
async function signIn() {
  const d = $('dialog');
  let fresh = false;
  try { fresh = !(await cloud.ready()); }
  catch { if (await ask('Sync isn’t answering', 'Your notes are safe on this device. Try again in a few minutes.', [['Close', ''], ['Download all notes', 'zip']]) === 'zip') downloadAll(); return; }
  const pass = el('input', {id: 'd-pass', type: 'password', required: true, autocomplete: fresh ? 'new-password' : 'current-password'}), again = el('input', {id: 'd-again', type: 'password', required: true, autocomplete: 'new-password'});
  const user = el('input', {type: 'text', name: 'username', value: 'note.boping.li', autocomplete: 'username', hidden: true}), err = el('p', {className: 'err'}), go = el('button', {type: 'submit', className: 'main', textContent: fresh ? 'Set the password' : 'Sign in'});
  err.setAttribute('role', 'alert');
  const form = el('form', {}, el('h2', {textContent: fresh ? 'Choose a password' : 'Sign in'}),
    el('p', {textContent: fresh ? 'It keeps these notes yours. Use at least 10 characters, and not the phrase from your other sites.' : 'Notes on this device join the ones you have online.'}), user,
    el('label', {htmlFor: 'd-pass', textContent: 'Password'}), pass, ...(fresh ? [el('label', {htmlFor: 'd-again', textContent: 'Same again'}), again] : []), err,
    el('div', {className: 'acts'}, go, el('button', {type: 'button', textContent: 'Cancel', onclick: () => d.close('')})));
  form.onsubmit = async e => {
    e.preventDefault();
    if (fresh && pass.value.length < 10) { err.textContent = 'Use at least 10 characters.'; return pass.focus(); }
    if (fresh && pass.value !== again.value) { err.textContent = 'The two don’t match.'; return again.focus(); }
    go.disabled = true; err.textContent = '';
    try {
      const r = await (fresh ? cloud.setup : cloud.login)(pass.value);
      if (r.token) {
        flush();
        d.close('');
        await store.begin(r.token);
        if (!note || !store.get(note.id)) home();
        if (fresh) toast('Password set. Use it to sign in on your other devices.');
        return;
      }
      err.textContent = {wrong: 'That isn’t the password.', wait: 'Too many tries. Wait 10 minutes.', taken: 'A password has already been set. Close this and sign in with it.', setup: 'No password has been set yet. Close this and try again.', short: 'Use at least 10 characters.'}[r.error];
      pass.select();
    } catch { err.textContent = 'The sync server isn’t answering. Try again in a moment.'; }
    go.disabled = false;
  };
  d.replaceChildren(form); d.onclose = null; d.showModal(); pass.focus();
}

/* ---- keeping up with the store ---- */
store.subscribe((what, id) => {
  if (what === 'state') return drawState();
  if (what === 'conflict') { toast('This note was also changed on another device. Both versions are kept.', 'Show', () => open(id)); return list(); }
  if (what === 'remote' && note) {
    const now = store.get(note.id);
    if (!now || now.trashed) { if (id === note.id || !id) { note = null; file = null; preview.leave(); home(); } return; }
    if (id === note.id) {
      const typed = note.body, kind = note.type;
      note = now;
      if (kind !== now.type) { file = null; editor.show(now.id, now.body, now.type); }
      else if (!file && typed !== now.body) editor.replace(now.body);
      draw();
    } else if (file && id === file.id) { const f = store.get(id); if (f) { file = f; fileSaved = f.text; editor.replace(f.text || ''); } else openFile(null); compile(); }
    else if (store.get(id)?.note === note.id) { editor.refresh(); tabs(); compile(); if (note.type === 'md' && shown() !== 'write') drawPage(); }
  }
  if (what === 'local' && note && id === note.id && store.get(id)) note = {...store.get(id), body: file ? store.get(id).body : note.body};
  clearTimeout(listTimer); listTimer = setTimeout(() => { list(); if (note) links(); }, 60);
});
let listTimer = 0;
function home() {
  const want = location.hash.slice(1) || ls('last'), n = store.get(want), pickOne = n && !n.trashed ? n : live().sort((a, b) => b.updated - a.updated)[0];
  if (pickOne) open(pickOne.id); else { draw(); side(true); }
}
addEventListener('hashchange', () => { const n = store.get(location.hash.slice(1)); if (n && n.id !== note?.id) open(n.id); });

/* ---- buttons in the bar, resizing ---- */
$('kind').onclick = e => { const k = e.target.dataset.kind; if (k && note) setKind(k); };
$('view').onclick = e => { const v = e.target.closest('button')?.dataset.view; if (v && note) { setView(v); if (v !== 'read' && !phone.matches) editor.focus(); } };
const split = v => { const x = Math.min(75, Math.max(25, v)); $('work').style.setProperty('--split', x + '%'); ls('split', x); return x; };
let at = split(+ls('split') || 50);
$('grip').onpointerdown = e => { $('grip').setPointerCapture(e.pointerId); $('grip').onpointermove = m => { const r = $('work').getBoundingClientRect(); at = split((m.clientX - r.left) / r.width * 100); }; };
$('grip').onpointerup = $('grip').onpointercancel = () => { $('grip').onpointermove = null; };
$('grip').onkeydown = e => { const d = {ArrowLeft: -4, ArrowRight: 4}[e.key]; if (d) { e.preventDefault(); at = split(at + d); } };

/* an iPhone lays its keyboard over the page: keep the page, and the bar at its foot, above it */
const vv = window.visualViewport;
if (vv) {
  const fit = () => {
    const up = phone.matches && vv.scale < 1.02 && innerHeight - vv.height > 90;
    document.body.style.height = up ? vv.height + 'px' : '';
    document.body.style.top = up ? vv.offsetTop + 'px' : '';
    document.body.classList.toggle('keys', up);
  };
  vv.addEventListener('resize', fit); vv.addEventListener('scroll', fit);
}

/* ---- begin ---- */
await store.open();
if (!store.notes().length && !store.signedIn()) {
  const now = Date.now();
  const doc = store.put({id: store.uid(), kind: 'note', type: 'tex', title: 'RC low-pass filter', folder: '', body: SAMPLE_TEX, sample: true, created: now});
  store.put({id: store.uid(), kind: 'file', note: doc.id, name: 'refs.bib', mime: 'text/plain', text: SAMPLE_BIB, sample: true});
  ls('last', store.put({id: store.uid(), kind: 'note', type: 'md', title: 'Start here', folder: '', body: WELCOME, sample: true, created: now}).id);
}
for (const n of store.notes()) if (n.sample && n.type === 'md' && n.title === 'Start here' && n.body !== WELCOME) store.put({id: n.id, body: WELCOME});
side(!phone.matches && ls('side') !== 'off');
drawState();
home();
document.body.classList.add('ready');
