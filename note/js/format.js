/* format.js: everything the formatting bar, the Insert list and the / menu can do, once for Markdown and once for LaTeX.
   Each entry knows how to write itself in either language, where it has to go, and which LaTeX packages it needs. */

import {EditorSelection, syntaxTree, snippet, undo, redo} from '../vendor/lib.js';
import {emptyTable, gridAt} from './table.js';

/* ---- words: bold, code, math inside a line ---- */
const INLINE = {
  bold: {md: ['**', '**', 'StrongEmphasis'], tex: ['\\textbf{', '}']}, italic: {md: ['*', '*', 'Emphasis'], tex: ['\\textit{', '}']},
  underline: {tex: ['\\underline{', '}']}, strike: {md: ['~~', '~~', 'Strikethrough'], tex: ['\\sout{', '}', 'ulem']},
  mark: {md: ['==', '==', 'Mark'], tex: ['\\colorbox{yellow}{', '}', 'xcolor']}, code: {md: ['`', '`', 'InlineCode'], tex: ['\\texttt{', '}']},
  inline: {md: ['$', '$', 'InlineMath'], tex: ['$', '$']}
};
/* the stretch already dressed this way that holds a..b, as [from, to, marks at the start, marks at the end] */
function dressed(state, kind, id, a, b) {
  const [open, close, node] = INLINE[id][kind];
  if (kind === 'md') {
    for (const side of [-1, 1]) for (let n = syntaxTree(state).resolveInner(a, side); n; n = n.parent) if (n.name === node && n.from <= a && n.to >= b) {
      const f = n.firstChild, l = n.lastChild;
      return [n.from, n.to, f && f.from === n.from && /Mark$/.test(f.name) ? f.to - f.from : open.length, l && l.to === n.to && /Mark$/.test(l.name) ? l.to - l.from : close.length];
    }
    return null;
  }
  const line = state.doc.lineAt(a), s = line.text;
  if (b > line.to) return null;
  if (open === '$') { for (const m of s.matchAll(/(?<!\\)\$((?:\\.|[^$\\])+)\$/g)) if (line.from + m.index <= a && line.from + m.index + m[0].length >= b) return [line.from + m.index, line.from + m.index + m[0].length, 1, 1]; return null; }
  for (let i = s.indexOf(open); i >= 0; i = s.indexOf(open, i + 1)) {
    let d = 1, j = i + open.length;
    for (; j < s.length && d; j++) if (s[j] === '\\') j++; else if (s[j] === '{') d++; else if (s[j] === '}') d--;
    if (!d && line.from + i <= a && line.from + j >= b) return [line.from + i, line.from + j, open.length, 1];
  }
  return null;
}
const LEAD = /^\s*(?:>\s?)*(?:(?:[-*+]|\d+[.)])\s+(?:\[[ xX]\]\s+)?|#{1,6}\s+|\\item\s+)?/;
function toggleInline(view, kind, id, env) {
  const {state} = view, r = state.selection.main, [open, close, node, pkg] = kind === 'md' ? INLINE[id].md : [...INLINE[id].tex.slice(0, 2), null, INLINE[id].tex[2]];
  const on = dressed(state, kind, id, r.from, r.to);
  if (on) {
    const [a, b, x, y] = on;
    // at the end of the words: carry on plain after them
    if (r.empty && r.from === b - y && b - y > a + x) { view.dispatch({selection: {anchor: b}}); return; }
    if (r.empty && r.from >= b) { /* just past them: start new ones below */ } else {
      const changes = state.changes([{from: a, to: a + x}, {from: b - y, to: b}]);
      view.dispatch({changes, selection: EditorSelection.range(changes.mapPos(r.anchor), changes.mapPos(r.head)), userEvent: 'delete'});
      return;
    }
  }
  let parts = [];
  if (r.empty) {
    const w = state.wordAt(r.from);
    parts = w && w.from < r.from && w.to > r.from ? [[w.from, w.to]] : [[r.from, r.from]];
  } else for (let p = r.from; p <= r.to;) {
    const l = state.doc.lineAt(p), lead = p === l.from ? LEAD.exec(l.text)[0].length : 0;
    let a = Math.max(p, Math.min(l.from + lead, r.to)), b = Math.min(l.to, r.to);
    const s = state.sliceDoc(a, b);
    a += s.length - s.trimStart().length; b -= s.length - s.trimEnd().length;
    if (b > a) parts.push([a, b]);
    p = l.to + 1;
  }
  if (!parts.length) return;
  const main = parts.flatMap(([a, b]) => a === b ? [{from: a, insert: open + close}] : [{from: a, insert: open}, {from: b, insert: close}]);
  const changes = state.changes([...packages(state, kind, pkg ? [pkg] : [], env), ...main]);
  const sel = r.empty && parts[0][0] === parts[0][1] ? EditorSelection.cursor(changes.mapPos(r.from, -1) + open.length) : r.empty ? EditorSelection.cursor(changes.mapPos(r.from, 1)) : EditorSelection.range(changes.mapPos(parts[0][0], 1), changes.mapPos(parts.at(-1)[1], -1));
  view.dispatch({changes, selection: sel, userEvent: 'input', scrollIntoView: true});
}

/* ---- LaTeX: the packages a thing needs, and the part of the file where text goes ---- */
const PKG = {ulem: '\\usepackage[normalem]{ulem}', circuitikz: '\\usepackage[american]{circuitikz}', hyperref: '\\usepackage[hidelinks]{hyperref}', pgfplots: '\\usepackage{pgfplots}\n\\pgfplotsset{compat=1.18}'};
export function packageChange(text, names) {
  const top = /\\begin\{document\}/.exec(text), head = top ? text.slice(0, top.index) : text, cls = /\\documentclass(?:\[[^\]]*\])?\{[^}]*\}[^\n]*/.exec(head);
  if (!cls) return [];
  const plain = head.replace(/(?<!\\)%.*$/gm, m => ' '.repeat(m.length));
  const has = n => new RegExp(`\\\\(?:usepackage|RequirePackage)\\s*(?:\\[[^\\]]*\\])?\\s*\\{[^}]*(?<![\\w-])${n}(?![\\w-])[^}]*\\}`).test(plain);
  const need = names.filter(n => !has(n));
  if (!need.length) return [];
  // after the last package, but ahead of hyperref, which likes to be loaded last
  const all = [...plain.matchAll(/\\usepackage\s*(?:\[[^\]]*\])?\s*\{([^}]*)\}[^\n]*/g)], hyper = all.find(m => /hyperref/.test(m[1])), last = all.at(-1);
  const lines = need.map(n => PKG[n] || `\\usepackage{${n}}`).join('\n');
  return hyper && !need.includes('hyperref') ? [{from: hyper.index, insert: lines + '\n'}] : [{from: last ? last.index + last[0].length : cls.index + cls[0].length, insert: '\n' + lines}];
}
function packages(state, kind, names, env) {
  if (kind !== 'tex' || !names.length) return [];
  const text = state.doc.toString();
  if (/\\documentclass/.test(text)) return packageChange(text, names);
  env.needs?.(names); // a chapter in its own file: the main file loads the package
  return [];
}
/* a cursor above \begin{document} or below \end{document} can't take text: use the nearest place that can */
function bodyPos(text, pos) {
  const a = /\\begin\{document\}(?:\s*\\maketitle)?[^\n]*/.exec(text);
  if (!a) return pos;
  const z = text.lastIndexOf('\\end{document}');
  if (pos < a.index + a[0].length) return a.index + a[0].length;
  return z > 0 && pos > z ? Math.max(a.index + a[0].length, text.slice(0, z).trimEnd().length) : pos;
}

/* ---- whole pieces on lines of their own ---- */
const HOLDS = /^(Table|FencedCode|BlockMath|CodeBlock)$/;
/* write: text with ¦ where the cursor goes (or a snippet with ${fields}); what is selected can go inside it */
function block(view, kind, env, make, {pkgs = [], fields = false, take = true} = {}) {
  const {state} = view, {doc} = state, r = state.selection.main, text = doc.toString();
  let {from, to} = r, held = take ? state.sliceDoc(from, to) : '';
  if (!take) from = to = r.head;
  if (kind === 'md') {
    let up = syntaxTree(state).resolveInner(from, from === doc.lineAt(from).from ? 1 : -1), outer = null;
    for (; up; up = up.parent) if (HOLDS.test(up.name)) outer = up;
    if (outer && !held) from = to = doc.lineAt(outer.to).to;
  } else { const p = bodyPos(text, from); if (p !== from) { from = to = p; held = ''; } }
  const a = doc.lineAt(from), b = doc.lineAt(to);
  let own = !a.text.trim() && !held;
  if (own) { from = a.from; to = a.to; }
  else if (!held) from = to = a.to; // in the middle of a sentence: the piece goes under it
  else {
    // whole lines when only their indent or line end was left out
    if (!doc.sliceString(a.from, from).trim()) from = a.from;
    if (!doc.sliceString(to, b.to).trim()) to = b.to;
  }
  const gap = kind === 'md' ? '\n\n' : '\n', before = doc.sliceString(0, from), after = doc.sliceString(to);
  const pre = !before.trim() && !before ? '' : kind === 'md' ? (/\n[ \t]*\n[ \t]*$/.test(before) || !before.trim() ? '' : /\n[ \t]*$/.test(before) ? '\n' : gap) : /\n[ \t]*$/.test(before) ? '' : '\n';
  const post = !after ? '\n' : kind === 'md' ? (/^[ \t]*\n[ \t]*(\n|$)/.test(after) ? '' : /^[ \t]*\n/.test(after) ? '\n' : gap) : /^[ \t]*\n/.test(after) ? '' : '\n';
  let out = make(held.trim() ? held.replace(/^\n+|\s+$/g, '') : '');
  const pk = packages(state, kind, pkgs, env);
  if (fields) {
    if (pk.length) view.dispatch({changes: pk, userEvent: 'input'});
    const off = pk.length ? state.changes(pk).mapPos(from, 1) - from : 0;
    snippet((pre + out + post).replace(/ {2}/g, '\t'))(view, null, from + off, to + off);
    return from + off + pre.length;
  }
  const caret = out.indexOf('¦');
  out = out.replace('¦', '');
  const changes = state.changes([...pk, {from, to, insert: pre + out + post}]), start = state.changes(pk).mapPos(from, 1) + pre.length;
  view.dispatch({changes, selection: {anchor: start + (caret < 0 ? out.length + 1 : caret)}, userEvent: 'input', scrollIntoView: true});
  return start;
}
/* text where the cursor is */
function inlineText(view, kind, env, make, pkgs = []) {
  const {state} = view, r = state.selection.main, held = state.sliceDoc(r.from, r.to), pos = kind === 'tex' ? bodyPos(state.doc.toString(), r.from) : r.from, moved = pos !== r.from;
  let out = make(moved ? '' : held);
  if (moved) out = '\n' + out;
  const caret = out.indexOf('¦'), pk = packages(state, kind, pkgs, env), start = state.changes(pk).mapPos(pos, 1);
  out = out.replace('¦', '');
  view.dispatch({changes: [...pk, {from: pos, to: moved ? pos : r.to, insert: out}], selection: {anchor: start + (caret < 0 ? out.length : caret)}, userEvent: 'input', scrollIntoView: true});
}

/* ---- what a line is: heading, list, quote ---- */
const LINE = /^(\s*)((?:>\s?)*)((?:[-*+]|\d+[.)])\s+(?:\[[ xX]\]\s+)?|#{1,6}\s+)?/;
const lineKind = s => {
  const [, , q, m = ''] = LINE.exec(s);
  return /^#/.test(m) ? 'h' + m.trim().length : /\[/.test(m) ? 'task' : /^\d/.test(m) ? 'number' : m ? 'bullet' : q ? 'quote' : 'text';
};
function mdLines(view, want) {
  const {state} = view, {doc} = state, r = state.selection.main, a = doc.lineAt(r.from).number, b = doc.lineAt(r.to).number, lines = [];
  for (let i = a; i <= b; i++) { const l = doc.line(i); if (a === b || l.text.trim()) lines.push(l); }
  const off = lines.every(l => want === 'quote' ? /^\s*>/.test(l.text) : lineKind(l.text) === want);
  let n = 0;
  const changes = state.changes(lines.map(l => {
    const [all, indent, q, m = ''] = LINE.exec(l.text), keep = /^h\d|text/.test(want) ? '' : indent;
    let to;
    if (want === 'quote') to = off ? indent + q.replace(/^>\s?/, '') + m : indent + '> ' + q + m;
    else if (off || want === 'text') to = want === 'text' ? '' : keep + q;
    else to = keep + q + ({bullet: '- ', task: '- [ ] ', number: `${++n}. `}[want] || '#'.repeat(+want[1]) + ' ');
    return {from: l.from, to: l.from + all.length, insert: to};
  }));
  view.dispatch({changes, selection: EditorSelection.range(changes.mapPos(r.anchor, 1), changes.mapPos(r.head, 1)), userEvent: 'input', scrollIntoView: true});
}
const HEAD = ['section', 'subsection', 'subsubsection'], TEXHEAD = /^(\s*)\\(part|chapter|section|subsection|subsubsection|paragraph)(\*?)\{(.*)\}(.*)$/;
function texHead(view, want, env) {
  const {state} = view, r = state.selection.main, l = state.doc.lineAt(r.head), m = TEXHEAD.exec(l.text), name = HEAD[+want[1] - 1];
  if (bodyPos(state.doc.toString(), r.head) !== r.head) return want === 'text' ? null : block(view, 'tex', env, () => `\\${name}{¦}`, {take: false});
  if (m) {
    const off = want === 'text' || m[2] === name, insert = off ? m[1] + m[4] + m[5] : `${m[1]}\\${name}${m[3]}{${m[4]}}${m[5]}`;
    view.dispatch({changes: {from: l.from, to: l.to, insert}, selection: {anchor: l.from + insert.length - (off ? 0 : m[5].length + 1)}, userEvent: 'input'});
  } else if (want !== 'text') {
    const t = l.text.trim(), insert = `\\${name}{${t}}`;
    view.dispatch({changes: {from: l.from, to: l.to, insert}, selection: {anchor: l.from + insert.length - 1}, userEvent: 'input'});
  }
}
/* the innermost environment around a place: {name, from, to, open, close} */
export function envAt(state, pos) {
  const text = state.doc.toString(), re = /(?<!\\)\\(begin|end)\{([^}]+)\}/g, stack = [];
  for (let m; (m = re.exec(text));) {
    if (m[1] === 'begin') { if (m.index >= pos) break; stack.push({name: m[2], from: m.index, open: m.index + m[0].length}); }
    else if (m.index + m[0].length <= pos) { if (stack.at(-1)?.name === m[2]) stack.pop(); }
    else break;
  }
  const e = stack.at(-1);
  if (!e || e.name === 'document') return null;
  let d = 1;
  re.lastIndex = e.open;
  for (let m; (m = re.exec(text));) { if (m[2] !== e.name) continue; d += m[1] === 'begin' ? 1 : -1; if (!d) return {...e, close: m.index, to: m.index + m[0].length}; }
  return null;
}
const LIST = {bullet: 'itemize', number: 'enumerate', task: 'itemize'};
function texList(view, want, env) {
  const {state} = view, r = state.selection.main, at = envAt(state, r.head), item = want === 'task' ? '\\item[$\\square$] ' : '\\item ';
  if (at && /^(itemize|enumerate)$/.test(at.name) && r.empty) {
    if (at.name !== LIST[want]) return view.dispatch({changes: [{from: at.from, to: at.open, insert: `\\begin{${LIST[want]}}`}, {from: at.close, to: at.to, insert: `\\end{${LIST[want]}}`}], userEvent: 'input'});
    const l = state.doc.lineAt(r.head), ind = /^\s*/.exec(l.text)[0], insert = `\n${ind}${item}`;
    return view.dispatch({changes: {from: l.to, insert}, selection: {anchor: l.to + insert.length}, userEvent: 'input', scrollIntoView: true});
  }
  const pkgs = want === 'task' ? ['amssymb'] : [], l = state.doc.lineAt(r.head);
  // the line you are on, or the lines you chose, become the items
  if (r.empty && l.text.trim() && !/^\s*\\/.test(l.text) && bodyPos(state.doc.toString(), r.head) === r.head) view.dispatch({selection: {anchor: l.from, head: l.to}});
  block(view, 'tex', env, held => {
    const items = held ? held.split('\n').map(x => x.trim()).filter(Boolean) : [''];
    return `\\begin{${LIST[want]}}\n${items.map((x, i) => `  ${item}${x}${i === items.length - 1 ? '¦' : ''}`).join('\n')}\n\\end{${LIST[want]}}`;
  }, {pkgs});
}
/* Enter in a LaTeX list starts the next \item; on an empty one it leaves the list */
export function texEnter(view) {
  const {state} = view, r = state.selection.main, l = state.doc.lineAt(r.head), m = /^(\s*)\\item(\[[^\]]*\])?(\s*)(.*)$/.exec(l.text);
  if (!r.empty || !m || r.head < l.from + m[1].length + 5) return false;
  const at = envAt(state, r.head);
  if (!at || !/^(itemize|enumerate|description)$/.test(at.name)) return false;
  if (!m[4].trim()) {
    const end = state.doc.lineAt(at.to);
    view.dispatch({changes: [{from: l.from, to: Math.min(l.to + 1, state.doc.length)}, {from: end.to, insert: '\n'}], selection: {anchor: end.to - (l.to + 1 - l.from) + 1}, userEvent: 'input', scrollIntoView: true});
    return true;
  }
  const insert = `\n${m[1]}\\item${m[2] && /square|boxtimes/.test(m[2]) ? '[$\\square$]' : m[2] ? '[]' : ''} `;
  view.dispatch({changes: {from: r.head, insert}, selection: {anchor: r.head + insert.length}, userEvent: 'input', scrollIntoView: true});
  return true;
}

/* ---- tables ---- */
export function table(view, kind, env, rows = 3, cols = 3) {
  if (kind === 'md') {
    const at = block(view, kind, env, () => emptyTable(rows, cols), {take: false});
    gridAt(view, at)?.focus(0, 0);
    return;
  }
  const line = r => '    ' + Array.from({length: cols}, (_, k) => r ? '${}' : '${Heading ' + (k + 1) + '}').join(' & ') + ' \\\\';
  const body = `\\begin{table}[ht]\n  \\centering\n  \\begin{tabular}{${'l'.repeat(cols)}}\n    \\toprule\n${line(0)}\n    \\midrule\n${Array.from({length: rows - 1}, () => line(1)).join('\n')}\n    \\bottomrule\n  \\end{tabular}\n  \\caption{\${Caption}}\n\\end{table}`;
  block(view, kind, env, () => body, {pkgs: ['booktabs'], fields: true, take: false});
}
/* a row or a column more in the LaTeX table around the cursor */
export function texTable(view, what) {
  const {state} = view, at = envAt(state, state.selection.main.head);
  if (!at || !/^(tabular|array|matrix|[bpvBV]matrix)/.test(at.name)) return;
  const {doc} = state, spec = /^(?:\[[^\]]*\])?\{((?:[^{}]|\{[^}]*\})*)\}/.exec(doc.sliceString(at.open, at.close)), n = spec ? spec[1].replace(/[@!><]\{[^}]*\}/g, '').replace(/\{[^}]*\}/g, '').replace(/[^a-zA-Z]/g, '').length : 0;
  if (what === 'row') {
    const l = doc.lineAt(state.selection.main.head), inside = l.from > at.from && l.to < at.close, where = inside ? l : doc.lineAt(at.open);
    const cols = Math.max(1, n || (doc.sliceString(at.open, at.close).split('\\\\')[0].match(/(?<!\\)&/g) || []).length + 1), ind = inside ? /^\s*/.exec(l.text)[0] : /^\s*/.exec(where.text)[0] + '  ';
    const insert = `\n${ind}${Array(cols).fill('').join(' & ')} \\\\`;
    view.dispatch({changes: {from: where.to, insert}, selection: {anchor: where.to + 1 + ind.length}, userEvent: 'input', scrollIntoView: true});
  } else {
    const changes = spec ? [{from: at.open + spec[0].length - 1, insert: 'l'}] : [], start = at.open + (spec ? spec[0].length : 0), s = doc.sliceString(start, at.close);
    for (const m of s.matchAll(/\s*\\\\/g)) changes.push({from: start + m.index, insert: ' &'});
    view.dispatch({changes, userEvent: 'input'});
  }
}

/* ---- the list of things ---- */
const lineup = (md, tex) => (v, k, env, id) => (k === 'md' ? md : tex)(v, id, env);
const lines = lineup(mdLines, texHead), lists = lineup(mdLines, texList);
const put = (md, tex, o) => (v, k, env) => block(v, k, env, k === 'md' ? md : tex, k === 'tex' ? o : {});
const env2 = (name, inner = s => `  ${s || ''}¦`) => s => `\\begin{${name}}\n${inner(s)}\n\\end{${name}}`;
export const GROUPS = [[2, 'Blocks'], [1, 'Headings and lists'], [3, 'Math'], [4, 'Links and references'], [0, 'Text']];
export const ITEMS = [
  {id: 'bold', name: 'Bold', g: 0, md: '**bold**', tex: '\\textbf{bold}', key: 'B'}, {id: 'italic', name: 'Italic', g: 0, md: '*italic*', tex: '\\textit{italic}', key: 'I'},
  {id: 'underline', name: 'Underline', g: 0, tex: '\\underline{…}'}, {id: 'strike', name: 'Strikethrough', g: 0, md: '~~gone~~', tex: '\\sout{gone}'},
  {id: 'mark', name: 'Highlight', g: 0, md: '==marked==', tex: '\\colorbox{yellow}{…}'}, {id: 'code', name: 'Code', g: 0, md: '`code`', tex: '\\texttt{code}'},
  {id: 'h1', name: 'Heading 1', icon: 'h', g: 1, md: '# Heading', tex: '\\section{…}', run: lines}, {id: 'h2', name: 'Heading 2', icon: 'h', g: 1, md: '## Heading', tex: '\\subsection{…}', run: lines},
  {id: 'h3', name: 'Heading 3', icon: 'h', g: 1, md: '### Heading', tex: '\\subsubsection{…}', run: lines},
  {id: 'bullet', name: 'Bulleted list', g: 1, md: '- item', tex: '\\begin{itemize}', run: lists}, {id: 'number', name: 'Numbered list', g: 1, md: '1. item', tex: '\\begin{enumerate}', run: lists},
  {id: 'task', name: 'Checklist', g: 1, md: '- [ ] to do', tex: '\\item[$\\square$]', run: lists},
  {id: 'table', name: 'Table', g: 2, md: '| A | B |', tex: '\\begin{tabular}', ui: true},
  {id: 'picture', name: 'Picture or file', g: 2, md: '![](photo.png)', tex: '\\includegraphics', ui: true},
  {id: 'quote', name: 'Quote', g: 2, md: '> quote', tex: '\\begin{quote}', run: (v, k, env, id) => k === 'md' ? mdLines(v, id) : block(v, k, env, env2('quote'))},
  {id: 'callout', name: 'Callout box', g: 2, md: '> [!note]', tex: '\\begin{tcolorbox}', run: put(s => s ? `> [!note] ¦\n${s.replace(/^/gm, '> ')}` : '> [!note] Title\n> ¦', s => `\\begin{tcolorbox}[title={Note}]\n  ${s}¦\n\\end{tcolorbox}`, {pkgs: ['tcolorbox']})},
  {id: 'codeblock', name: 'Code block', g: 2, md: '```python', tex: '\\begin{verbatim}', run: put(s => s ? `\`\`\`¦\n${s}\n\`\`\`` : '```¦\n\n```', s => `\\begin{verbatim}\n${s}¦\n\\end{verbatim}`)},
  {id: 'rule', name: 'Dividing line', g: 2, md: '---', tex: '\\hrule', run: put(() => '---', () => '\\bigskip\\hrule\\bigskip')},
  {id: 'circuit', name: 'Circuit', g: 2, tex: '\\begin{circuitikz}', run: put(null, () => '\\begin{center}\n\\begin{circuitikz}\n  \\draw (0,0) to[V, l=$V_s$] (0,2)\n    to[R, l=$R_1$] (3,2)\n    to[C, l=$C_1$] (3,0) -- (0,0);¦\n\\end{circuitikz}\n\\end{center}', {pkgs: ['circuitikz']})},
  {id: 'plot', name: 'Plot', g: 2, tex: '\\begin{axis}', run: put(null, () => '\\begin{center}\n\\begin{tikzpicture}\n  \\begin{axis}[xlabel={$x$}, ylabel={$y$}, grid=major, domain=-3:3, samples=80]\n    \\addplot[thick, blue] {x^2¦};\n  \\end{axis}\n\\end{tikzpicture}\n\\end{center}', {pkgs: ['pgfplots']})},
  {id: 'page', name: 'New page', g: 2, tex: '\\newpage', run: put(null, () => '\\newpage')},
  {id: 'inline', name: 'Math in a line', g: 3, md: '$x^2$', tex: '$x^2$'},
  {id: 'math', name: 'Equation', g: 3, md: '$$ … $$', tex: '\\begin{equation}', run: put(s => `$$\n${s}¦\n$$`, env2('equation'), {pkgs: ['amsmath']})},
  {id: 'align', name: 'Aligned steps', g: 3, md: '\\begin{aligned}', tex: '\\begin{align}', run: put(() => '$$\n\\begin{aligned}\n  a &= b + c¦ \\\\\n    &= d\n\\end{aligned}\n$$', () => '\\begin{align}\n  a &= b + c¦ \\\\\n    &= d\n\\end{align}', {pkgs: ['amsmath']})},
  {id: 'matrix', name: 'Matrix', g: 3, md: '\\begin{bmatrix}', tex: '\\begin{bmatrix}', run: put(() => '$$\n\\begin{bmatrix}\n  a¦ & b \\\\\n  c & d\n\\end{bmatrix}\n$$', () => '\\[\n\\begin{bmatrix}\n  a¦ & b \\\\\n  c & d\n\\end{bmatrix}\n\\]', {pkgs: ['amsmath']})},
  {id: 'cases', name: 'Cases', g: 3, md: '\\begin{cases}', tex: '\\begin{cases}', run: put(() => '$$\nf(x) = \\begin{cases}\n  x¦ & x \\ge 0 \\\\\n  -x & x < 0\n\\end{cases}\n$$', () => '\\[\nf(x) = \\begin{cases}\n  x¦ & x \\ge 0 \\\\\n  -x & x < 0\n\\end{cases}\n\\]', {pkgs: ['amsmath']})},
  {id: 'link', name: 'Web link', g: 4, md: '[words](address)', tex: '\\href{…}{…}', key: 'K', ui: true}, {id: 'note', name: 'Link to a note', g: 4, md: '[[Note]]', ui: true},
  {id: 'foot', name: 'Footnote', g: 4, md: '[^1]', tex: '\\footnote{…}', run: (v, k, env) => k === 'md' ? footnote(v) : inlineText(v, k, env, () => '\\footnote{¦}')},
  {id: 'cite', name: 'Citation', g: 4, tex: '\\cite{…}', run: (v, k, env) => { inlineText(v, k, env, () => '\\cite{¦}'); env.suggest(); }}, {id: 'bib', name: 'Bibliography', g: 4, tex: '\\bibliography', ui: true},
  {id: 'label', name: 'Label', g: 4, tex: '\\label{…}', run: (v, k, env) => inlineText(v, k, env, s => `${s}\\label{¦}`)}, {id: 'ref', name: 'Point to a label', icon: 'target', g: 4, tex: '\\ref{…}', run: (v, k, env) => { inlineText(v, k, env, () => '\\ref{¦}'); env.suggest(); }},
  {id: 'toc', name: 'Contents page', g: 4, tex: '\\tableofcontents', run: put(null, () => '\\tableofcontents')},
  {id: 'date', name: 'Today’s date', g: 4, md: new Date().toLocaleDateString([], {day: 'numeric', month: 'short'}), tex: '\\today', run: (v, k, env) => inlineText(v, k, env, () => k === 'tex' ? '\\today{}' : new Date().toLocaleDateString([], {weekday: 'long', day: 'numeric', month: 'long', year: 'numeric'}))},
  {id: 'file', name: 'New file (.bib, .tex)', g: 4, tex: '\\input{…}', ui: true}
];
const BY = new Map(ITEMS.map(i => [i.id, i]));
export const itemsFor = kind => ITEMS.filter(i => i[kind]);
export const item = id => BY.get(id);

function footnote(view) {
  const {state} = view, text = state.doc.toString(), used = [...text.matchAll(/\[\^(\d+)\]/g)].map(m => +m[1]), n = Math.max(0, ...used) + 1, at = state.selection.main.to;
  const tail = text.trimEnd(), join = /(^|\n)\[\^[^\]]+\]:[^\n]*$/.test(tail) ? '\n' : '\n\n', end = Math.max(tail.length, at), add = `${join}[^${n}]: `;
  const mark = `[^${n}]`;
  view.dispatch({changes: [{from: at, insert: mark}, {from: end, to: text.length, insert: add}], selection: {anchor: end + mark.length + add.length}, userEvent: 'input', scrollIntoView: true});
}
export function addLink(view, kind, env, words, url) {
  const safe = kind === 'tex' ? url.replace(/[%#\\{}]/g, c => '\\' + c) : url.replace(/[()\s]/g, encodeURIComponent).replace(/[()]/g, c => c === '(' ? '%28' : '%29');
  inlineText(view, kind, env, () => kind === 'tex' ? words ? `\\href{${safe}}{${words}}` : `\\url{${safe}}` : `[${words || url}](${safe})`, ['hyperref']);
}
export const addText = (view, kind, env, text) => inlineText(view, kind, env, () => text);
export const addBlock = (view, kind, env, text, pkgs = []) => block(view, kind, env, () => text, {pkgs, take: false});

/* do one thing; things that ask something first go to the page (env.ask) */
export function run(view, kind, env, id) {
  if (id === 'undo') return undo(view);
  if (id === 'redo') return redo(view);
  if (id === 'text') return kind === 'md' ? mdLines(view, id) : texHead(view, id, env);
  if (INLINE[id]) return toggleInline(view, kind, id, env);
  const it = BY.get(id);
  it.ui ? env.ask(id) : it.run(view, kind, env, id);
}

/* what the cursor is in, for the buttons that light up */
export function active(state, kind) {
  const on = new Set(), r = state.selection.main, l = state.doc.lineAt(r.head);
  for (const id in INLINE) if (INLINE[id][kind]) { const d = dressed(state, kind, id, r.from, r.to); if (d && !(r.empty && (r.from <= d[0] || r.from >= d[1]))) on.add(id); }
  if (kind === 'md') {
    on.add(lineKind(l.text));
    if (/^\s*>/.test(l.text)) on.add('quote');
    for (let n = syntaxTree(state).resolveInner(r.head, -1); n; n = n.parent) { if (n.name === 'FencedCode') on.add('codeblock'); if (n.name === 'BlockMath') on.add('math'); }
  } else {
    const m = TEXHEAD.exec(l.text), h = m ? HEAD.indexOf(m[2]) + 1 : 0, e = state.doc.length < 200000 && envAt(state, r.head);
    on.add(h ? 'h' + h : 'text');
    if (e) { if (e.name === 'itemize') on.add('bullet'); if (e.name === 'enumerate') on.add('number'); if (e.name === 'quote') on.add('quote'); if (/^(equation|align|gather)/.test(e.name)) on.add('math'); if (/^(tabular|array)/.test(e.name)) on.add('tabular'); }
  }
  return on;
}
