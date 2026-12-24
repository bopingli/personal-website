/* table.js: a Markdown table you edit where it stands. Every cell is a box to type in; each keystroke changes
   only that cell's text in the note. Adding or removing rows and columns writes the table out again, lined up. */

import {WidgetType, undo, redo} from '../vendor/lib.js';
import {inlineHtml} from './md.js';

/* ---- the text of a table, with where each cell sits in it ---- */
function cells(line, base) {
  const out = [], end = line.trimEnd().length;
  let i = line.length - line.trimStart().length;
  if (line[i] === '|') i++;
  for (let from = i; i <= end; i++) {
    if (line[i] === '\\') { i++; continue; }
    if (line[i] !== '|' && i !== end) continue;
    if (i === end && from === end) break; // nothing after the last bar
    const raw = line.slice(from, i), text = raw.trim(), lead = text ? raw.length - raw.trimStart().length : Math.min(1, raw.length);
    out.push({text: text.replace(/\\\|/g, '|'), from: base + from + lead, to: base + from + lead + text.length});
    from = i + 1;
  }
  return out;
}
export function parseTable(src) {
  const rows = [];
  let align = [], at = 0;
  src.split('\n').forEach((l, i) => {
    const c = cells(l, at);
    if (i === 1) align = c.map(x => /^:-*:$/.test(x.text) ? 'center' : /-:$/.test(x.text) ? 'right' : /^:/.test(x.text) ? 'left' : '');
    else if (l.trim()) rows.push(c);
    at += l.length + 1;
  });
  const n = rows[0]?.length || 1;
  align.length = n;
  return {rows: rows.map(r => Array.from({length: n}, (_, k) => r[k] || {text: '', missing: true})), align: Array.from(align, a => a || '')};
}
const escCell = s => s.replace(/\r?\n/g, ' ').replace(/(?<!\\)\|/g, '\\|');
export function writeTable({rows, align}) {
  const t = rows.map(r => r.map(c => escCell((c.text ?? c).trim()))), w = align.map((_, k) => Math.min(40, Math.max(3, ...t.map(r => r[k].length))));
  const line = r => '| ' + r.map((c, k) => align[k] === 'right' ? c.padStart(w[k]) : c.padEnd(w[k])).join(' | ') + ' |';
  const bar = '| ' + align.map((a, k) => a === 'center' ? ':' + '-'.repeat(w[k] - 2) + ':' : a === 'right' ? '-'.repeat(w[k] - 1) + ':' : a === 'left' ? ':' + '-'.repeat(w[k] - 1) : '-'.repeat(w[k])).join(' | ') + ' |';
  return [line(t[0]), bar, ...t.slice(1).map(line)].join('\n');
}
export const emptyTable = (rows, cols) => writeTable({align: Array(cols).fill(''), rows: Array.from({length: rows}, () => Array(cols).fill(''))});

/* ---- on the page ---- */
class Grid {
  constructor(view, env, src) {
    Object.assign(this, {view, env, src, data: parseTable(src), at: null, area: null});
    const btn = (cls, label, fn) => {
      const b = document.createElement('button');
      b.type = 'button'; b.className = cls; b.textContent = '+'; b.title = label; b.setAttribute('aria-label', label); b.tabIndex = -1;
      b.onmousedown = e => e.preventDefault();
      b.onclick = e => { e.preventDefault(); fn(); };
      return b;
    };
    this.dom = document.createElement('div');
    this.dom.className = 'cm-table'; this.dom.grid = this;
    this.table = document.createElement('table');
    const scroll = document.createElement('div');
    scroll.className = 'tscroll'; scroll.append(this.table);
    const box = document.createElement('div');
    box.className = 'tbox';
    box.append(scroll, btn('tcol', 'Add a column', () => this.addCol(this.data.align.length)), btn('trow', 'Add a row', () => this.addRow(this.data.rows.length)));
    this.dom.append(box);
    this.dom.onmousedown = e => {
      if (e.target.closest('textarea, button')) return;
      const a = e.target.closest('a');
      if (a) {
        e.preventDefault();
        if (a.dataset.wiki) env.go(a.dataset.wiki); else if (/^(https?:|mailto:)/i.test(a.href)) open(a.href, '_blank', 'noopener');
        return;
      }
      const td = e.target.closest('td, th');
      e.preventDefault();
      if (td) this.focus(td.parentNode.rowIndex, td.cellIndex);
    };
    this.draw();
  }
  get pos() { return this.view.posAtDOM(this.dom); }
  draw() {
    this.table.replaceChildren(...this.data.rows.map((r, i) => {
      const tr = document.createElement('tr');
      tr.append(...r.map((c, k) => { const td = document.createElement(i ? 'td' : 'th'); td.style.textAlign = this.data.align[k]; this.fill(td, c.text); return td; }));
      return tr;
    }));
  }
  fill(td, text) { td.className = ''; td.innerHTML = inlineHtml(text, this.env) || '<br>'; }
  /* the note changed under the table */
  update(src) {
    const old = this.data, now = parseTable(src);
    this.src = src; this.data = now;
    if (this.want || old.rows.length !== now.rows.length || old.align.join() !== now.align.join()) {
      const go = this.want || this.at;
      this.want = null;
      this.moving = true;
      this.at = this.area = null;
      this.draw();
      this.moving = false;
      if (go) this.focus(Math.min(go[0], now.rows.length - 1), Math.min(go[1], now.align.length - 1));
      return;
    }
    now.rows.forEach((r, i) => r.forEach((c, k) => {
      if (this.at?.[0] === i && this.at[1] === k) { if (this.area.value.trim() !== c.text) { this.area.value = c.text; this.mirror(); } }
      else if (c.text !== old.rows[i][k].text) this.fill(this.table.rows[i].cells[k], c.text);
    }));
  }
  mirror() { this.area.previousSibling.textContent = this.area.value + '\u200b'; this.view.requestMeasure(); }
  focus(r, k, end = true) {
    if (this.view.state.readOnly) return;
    const td = this.table.rows[r]?.cells[k];
    if (!td) return;
    if (this.at?.[0] === r && this.at[1] === k) return this.area.focus();
    const ghost = document.createElement('span'), a = document.createElement('textarea');
    a.rows = 1; a.value = this.data.rows[r][k].text; a.setAttribute('aria-label', `Row ${r + 1}, column ${k + 1}`); a.enterKeyHint = 'next'; a.style.textAlign = this.data.align[k];
    const last = this.at;
    this.moving = true;
    td.className = 'on'; td.replaceChildren(ghost, a);
    this.at = [r, k]; this.area = a;
    this.mirror();
    a.focus({preventScroll: true});
    if (last) this.shut(last);
    this.moving = false;
    td.scrollIntoView({block: 'nearest', inline: 'nearest'});
    a.setSelectionRange(end ? a.value.length : 0, a.value.length);
    a.oninput = () => { this.mirror(); this.type(a.value); };
    a.onkeydown = e => this.key(e);
    a.onblur = () => {
      if (this.moving || !document.hasFocus()) return;
      if (this.area === a) { this.at = this.area = null; this.shut([r, k]); this.env.table?.(null); }
    };
    this.env.table?.(this);
  }
  shut([r, k]) { const td = this.table.rows[r]?.cells[k], c = this.data.rows[r]?.[k]; if (td && c) this.fill(td, c.text); this.view.requestMeasure(); }
  type(value) {
    const c = this.data.rows[this.at[0]][this.at[1]], {pos} = this;
    if (c.missing) { c.text = value; c.missing = false; return this.write(this.data); }
    this.view.dispatch({changes: {from: pos + c.from, to: pos + c.to, insert: escCell(value.trim())}, userEvent: 'input.type'});
  }
  write(data, at = this.at) {
    this.want = at;
    const {pos} = this;
    this.view.dispatch({changes: {from: pos, to: pos + this.src.length, insert: writeTable(data)}, userEvent: 'input'});
  }
  wrap(open, close = open) {
    const a = this.area, {selectionStart: s, selectionEnd: e, value: v} = a;
    const has = v.slice(s - open.length, s) === open && v.slice(e, e + close.length) === close;
    a.value = has ? v.slice(0, s - open.length) + v.slice(s, e) + v.slice(e + close.length) : v.slice(0, s) + open + v.slice(s, e) + close + v.slice(e);
    const d = has ? -open.length : open.length;
    a.setSelectionRange(s + d, e + d);
    a.oninput();
  }
  /* rows and columns */
  addRow(at = this.at[0] + 1) { this.data.rows.splice(Math.max(1, at), 0, this.data.align.map(() => ({text: ''}))); this.write(this.data, [Math.max(1, at), this.at?.[1] || 0]); }
  addCol(at = this.at[1] + 1) { this.data.align.splice(at, 0, ''); this.data.rows.forEach(r => r.splice(at, 0, {text: ''})); this.write(this.data, [this.at?.[0] || 0, at]); }
  delRow() { const [r, k] = this.at; if (this.data.rows.length < 2) return this.remove(); this.data.rows.splice(r, 1); this.write(this.data, [Math.min(r, this.data.rows.length - 1), k]); }
  delCol() { const [r, k] = this.at; if (this.data.align.length < 2) return this.remove(); this.data.align.splice(k, 1); this.data.rows.forEach(x => x.splice(k, 1)); this.write(this.data, [r, Math.min(k, this.data.align.length - 1)]); }
  align(a) { const k = this.at[1]; this.data.align[k] = this.data.align[k] === a ? '' : a; this.write(this.data); }
  remove() { const {pos, src, view} = this; this.close(); view.dispatch({changes: {from: pos, to: pos + src.length}, selection: {anchor: pos}, userEvent: 'delete'}); view.focus(); }
  source() { const {pos, view} = this; this.close(); view.dispatch({selection: {anchor: pos}}); view.focus(); }
  close() { this.moving = true; const at = this.at; this.at = this.area = null; if (at) this.shut(at); this.moving = false; this.env.table?.(null); }
  leave(dir) {
    const {view, pos} = this, {doc} = view.state, end = pos + this.src.length;
    this.close();
    if (dir < 0) view.dispatch(pos ? {selection: {anchor: pos - 1}} : {changes: {from: 0, insert: '\n'}, selection: {anchor: 0}});
    else {
      // the line right under a table would become its next row, so go one further down
      const rest = doc.sliceString(end), m = /^\n[ \t]*(\n|$)/.exec(rest), at = m && end + m[0].length;
      if (m && m[1] && (at === doc.length || !doc.lineAt(at).text.trim())) view.dispatch({selection: {anchor: at}, scrollIntoView: true});
      else if (m) view.dispatch({changes: {from: at, insert: m[1] ? '\n\n' : '\n'}, selection: {anchor: at + (m[1] ? 0 : 1)}, scrollIntoView: true});
      else view.dispatch({changes: {from: end, insert: rest ? '\n\n\n' : '\n\n'}, selection: {anchor: end + 2}, scrollIntoView: true});
    }
    view.focus();
  }
  key(e) {
    if (e.isComposing) return;
    const a = this.area, [r, k] = this.at, R = this.data.rows.length, C = this.data.align.length, mod = e.ctrlKey || e.metaKey, low = e.key.toLowerCase();
    const go = (i, j, end) => { e.preventDefault(); this.focus(i, j, end); }, start = a.selectionStart === a.selectionEnd && a.selectionEnd === 0, stop = a.selectionStart === a.value.length;
    if (mod && low === 'z') { e.preventDefault(); (e.shiftKey ? redo : undo)(this.view); return; }
    if (mod && low === 'y') { e.preventDefault(); redo(this.view); return; }
    if (mod && low === 'b') { e.preventDefault(); this.wrap('**'); return; }
    if (mod && low === 'i') { e.preventDefault(); this.wrap('*'); return; }
    if (e.key === 'Escape') { e.preventDefault(); this.leave(1); return; }
    if (e.key === 'Tab') {
      const n = r * C + k + (e.shiftKey ? -1 : 1);
      if (n < 0) { e.preventDefault(); return this.leave(-1); }
      if (n >= R * C) { e.preventDefault(); this.at[1] = 0; return this.addRow(); }
      return go(Math.floor(n / C), n % C, false);
    }
    if (e.key === 'Enter') {
      e.preventDefault();
      if (r < R - 1) return this.focus(r + 1, k);
      // Enter on an empty last row finishes the table
      if (r > 1 && this.data.rows[r].every(c => !c.text)) { this.data.rows.pop(); this.write(this.data); return this.leave(1); }
      return this.addRow();
    }
    if (e.key === 'ArrowDown' && a.value.lastIndexOf('\n') < a.selectionEnd) { e.preventDefault(); return r < R - 1 ? this.focus(r + 1, k) : this.leave(1); }
    if (e.key === 'ArrowUp') { e.preventDefault(); return r ? this.focus(r - 1, k) : this.leave(-1); }
    if (e.key === 'ArrowLeft' && start && !e.shiftKey && (r || k)) return k ? go(r, k - 1) : go(r - 1, C - 1);
    if (e.key === 'ArrowRight' && stop && !e.shiftKey && (r < R - 1 || k < C - 1)) { k < C - 1 ? go(r, k + 1) : go(r + 1, 0); this.area.setSelectionRange(0, 0); }
  }
}

export class TableWidget extends WidgetType {
  constructor(src, env) { super(); this.src = src; this.env = env; }
  eq(o) { return o.src === this.src && o.env === this.env; }
  toDOM(view) { return new Grid(view, this.env, this.src).dom; }
  updateDOM(dom) { if (!dom.grid) return false; dom.grid.update(this.src); return true; }
  get estimatedHeight() { return this.src.split('\n').length * 38; }
  ignoreEvent() { return true; }
}
/* the drawn table that starts at a place in the note */
export const gridAt = (view, pos) => [...view.dom.querySelectorAll('.cm-table')].find(d => d.grid && view.posAtDOM(d) === pos)?.grid;
