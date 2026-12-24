/* editor.js: the CodeMirror editor. Markdown is shown the way Obsidian's live preview shows it: marks
   disappear and math, pictures and tables are drawn, except where the cursor is. LaTeX is plain source
   with highlighting, completions and the compiler's errors in the margin. */

import {
  EditorState, EditorSelection, StateField, StateEffect, Compartment, Prec,
  EditorView, ViewPlugin, Decoration, WidgetType, keymap, drawSelection, dropCursor, highlightActiveLine, highlightSpecialChars,
  lineNumbers, placeholder, defaultKeymap, history, historyKeymap, indentWithTab, HighlightStyle, bracketMatching, ensureSyntaxTree,
  foldGutter, foldKeymap, foldService, indentUnit, syntaxHighlighting, syntaxTree, search, searchKeymap, highlightSelectionMatches,
  autocompletion, startCompletion, closeBrackets, closeBracketsKeymap, completionKeymap, snippetCompletion, setDiagnostics, lintGutter,
  markdown, markdownLanguage, tags as t, latexLanguage, codeLanguages
} from '../vendor/lib.js';
import {math, INLINE_MATH, WIKI, TAG, toHtml} from './md.js';

/* ---- Markdown extras the parser doesn't know: math, [[links]], ==marks==, #tags ---- */
const DOLLAR = 36;
const extras = {
  defineNodes: [
    {name: 'BlockMath', block: true, style: t.special(t.string)}, {name: 'InlineMath', style: t.special(t.string)},
    {name: 'Wiki', style: t.link}, {name: 'Tag', style: t.labelName}, {name: 'Mark'}, {name: 'MarkMark', style: t.processingInstruction}
  ],
  parseBlock: [{
    name: 'BlockMath', before: 'FencedCode',
    parse(cx, line) {
      const first = line.text.slice(line.pos);
      if (!first.startsWith('$$') || line.indent - line.baseIndent >= 4) return false;
      const from = cx.lineStart + line.pos;
      let rest = first.slice(2), to = cx.lineStart + line.text.length;
      if (/\$\$\s*$/.test(rest)) { cx.nextLine(); cx.addElement(cx.elt('BlockMath', from, to)); return true; }
      if (rest.includes('$$')) return false;
      while (cx.nextLine()) {
        to = cx.lineStart + line.text.length;
        if (/\$\$\s*$/.test(line.text)) { cx.nextLine(); break; }
      }
      cx.addElement(cx.elt('BlockMath', from, to));
      return true;
    },
    endLeaf: (cx, line) => line.text.slice(line.pos).startsWith('$$')
  }],
  parseInline: [
    {name: 'InlineMath', before: 'Escape', parse(cx, next, pos) {
      if (next !== DOLLAR) return -1;
      const rest = cx.slice(pos, cx.end), m = /^\$\$([^$]+?)\$\$/.exec(rest) || INLINE_MATH.exec(rest);
      return m ? cx.addElement(cx.elt('InlineMath', pos, pos + m[0].length)) : -1;
    }},
    {name: 'Wiki', before: 'Link', parse(cx, next, pos) {
      if (next !== 91 && next !== 33) return -1;
      const m = WIKI.exec(cx.slice(pos, cx.end));
      return m ? cx.addElement(cx.elt('Wiki', pos, pos + m[0].length)) : -1;
    }},
    {name: 'Mark', parse(cx, next, pos) {
      if (next !== 61 || cx.char(pos + 1) !== 61) return -1;
      const m = /^==(?!\s)([^=\n]+?)==/.exec(cx.slice(pos, cx.end));
      if (!m) return -1;
      const end = pos + m[0].length;
      return cx.addElement(cx.elt('Mark', pos, end, [cx.elt('MarkMark', pos, pos + 2), cx.elt('MarkMark', end - 2, end)]));
    }},
    {name: 'Tag', parse(cx, next, pos) {
      if (next !== 35 || (pos > cx.offset && !/\s/.test(cx.slice(pos - 1, pos)))) return -1;
      const m = TAG.exec(cx.slice(pos, cx.end));
      return m ? cx.addElement(cx.elt('Tag', pos, pos + m[0].length)) : -1;
    }}
  ]
};

/* ---- what gets drawn in place of the source ---- */
class Html extends WidgetType {
  constructor(html, cls, tag = 'span') { super(); Object.assign(this, {html, cls, tag}); }
  eq(o) { return o.html === this.html && o.cls === this.cls; }
  toDOM(view) {
    const el = document.createElement(this.tag);
    el.className = this.cls; el.innerHTML = this.html;
    el.querySelectorAll('img').forEach(i => { i.onload = () => view.requestMeasure(); });
    if (this.tag === 'div') el.onmousedown = e => {
      // a drawn block opens for editing where you click it
      if (e.target.closest('a')) return;
      e.preventDefault();
      view.focus();
      view.dispatch({selection: {anchor: view.posAtDOM(el)}, userEvent: 'select.pointer'});
    };
    return el;
  }
  ignoreEvent(e) { return this.tag === 'div' || e.type === 'click'; }
}
class Check extends WidgetType {
  constructor(on) { super(); this.on = on; }
  eq(o) { return o.on === this.on; }
  toDOM(view) {
    const el = document.createElement('input');
    el.type = 'checkbox'; el.checked = this.on; el.className = 'cm-check'; el.setAttribute('aria-label', 'Done');
    el.onmousedown = e => e.preventDefault();
    el.onclick = e => {
      e.preventDefault();
      if (view.state.readOnly) return;
      const at = view.posAtDOM(el);
      view.dispatch({changes: {from: at + 1, to: at + 2, insert: this.on ? ' ' : 'x'}});
    };
    return el;
  }
  ignoreEvent() { return true; }
}
class Dot extends WidgetType {
  eq() { return true; }
  toDOM() { const el = document.createElement('span'); el.className = 'cm-dot'; el.textContent = '•'; return el; }
}

const hide = Decoration.replace({}), cls = c => Decoration.mark({class: c}), lineCls = c => Decoration.line({class: c});
const touches = (sel, from, to) => sel.ranges.some(r => r.from <= to && r.to >= from);
const refresh = StateEffect.define();

/* marks, inline math and links: only for what is on screen */
const inlinePreview = env => ViewPlugin.fromClass(class {
  constructor(view) { this.deco = this.build(view); }
  update(u) {
    if (u.docChanged || u.viewportChanged || u.selectionSet || u.focusChanged || syntaxTree(u.state) !== syntaxTree(u.startState) || u.transactions.some(tr => tr.effects.some(e => e.is(refresh))))
      this.deco = this.build(u.view);
  }
  build(view) {
    const {state} = view, {doc} = state, out = [];
    const sel = state.selection;
    const on = (a, b) => view.hasFocus && touches(sel, a, b);
    const seen = new Set();
    const line = (pos, c) => { const l = doc.lineAt(pos); if (!seen.has(l.from + c)) { seen.add(l.from + c); out.push(lineCls(c).range(l.from)); } return l; };
    for (const {from, to} of view.visibleRanges) syntaxTree(state).iterate({from, to, enter: n => {
      const {name} = n, a = n.from, b = n.to, up = n.node.parent;
      if (/^ATXHeading\d|^SetextHeading\d/.test(name)) { line(a, 'cm-h cm-h' + name.slice(-1)); return; }
      switch (name) {
        case 'HeaderMark': {
          const l = doc.lineAt(a);
          if (up.name.startsWith('ATX') && !on(l.from, l.to)) out.push(hide.range(a, Math.min(b + (doc.sliceString(b, b + 1) === ' ' ? 1 : 0), l.to)));
          return;
        }
        case 'StrongEmphasis': out.push(cls('cm-b').range(a, b)); return;
        case 'Emphasis': out.push(cls('cm-i').range(a, b)); return;
        case 'Strikethrough': out.push(cls('cm-s').range(a, b)); return;
        case 'Mark': out.push(cls('cm-mark').range(a, b)); return;
        case 'InlineCode': out.push(cls('cm-code').range(a, b)); return;
        case 'EmphasisMark': case 'StrikethroughMark': case 'MarkMark':
          if (!on(up.from, up.to)) out.push(hide.range(a, b)); return;
        case 'CodeMark':
          if (up.name === 'InlineCode' && !on(up.from, up.to)) out.push(hide.range(a, b)); return;
        case 'FencedCode': case 'CodeBlock': {
          const first = doc.lineAt(a).number, last = doc.lineAt(b).number, open = on(a, b);
          for (let i = first; i <= last; i++) {
            const l = doc.line(i);
            if (l.to < from || l.from > to) continue;
            line(l.from, 'cm-codeline' + (i === first ? ' cm-codetop' : '') + (i === last ? ' cm-codeend' : ''));
            if (name === 'FencedCode' && !open && (i === first || (i === last && /^\s*(```|~~~)/.test(l.text)))) line(l.from, 'cm-fence');
          }
          return;
        }
        case 'Link': {
          const kids = n.node.getChildren('LinkMark'), url = n.node.getChild('URL');
          if (!url || kids.length < 2) return;
          const to2 = kids[1].from;
          out.push(Decoration.mark({class: 'cm-a', attributes: {'data-href': doc.sliceString(url.from, url.to)}}).range(kids[0].to, Math.max(kids[0].to + 1, to2)));
          if (!on(a, b) && to2 > kids[0].to) { out.push(hide.range(a, kids[0].to)); out.push(hide.range(to2, b)); }
          return false;
        }
        case 'URL': case 'Autolink':
          if (up.name !== 'Link' && up.name !== 'Image' && name === 'URL') out.push(Decoration.mark({class: 'cm-a', attributes: {'data-href': doc.sliceString(a, b)}}).range(a, b));
          return;
        case 'Image': {
          if (on(a, b)) return false;
          const m = /^!\[([^\]]*)\]\(<?([^)>]*)>?\)$/.exec(doc.sliceString(a, b));
          if (m && !doc.sliceString(a, b).includes('\n')) out.push(Decoration.replace({widget: new Html(toHtml(doc.sliceString(a, b), env).replace(/^<p>|<\/p>\s*$/g, ''), 'cm-pic')}).range(a, b));
          return false;
        }
        case 'Wiki': {
          const m = WIKI.exec(doc.sliceString(a, b)), name2 = m[2].trim();
          if (m[1]) {
            if (!on(a, b)) out.push(Decoration.replace({widget: new Html(toHtml(m[0], env).replace(/^<p>|<\/p>\s*$/g, ''), 'cm-pic')}).range(a, b));
            return;
          }
          const lead = m[3] ? a + m[0].indexOf('|') + 1 : a + 2;
          out.push(Decoration.mark({class: 'cm-a cm-wiki' + (env.known(name2) ? '' : ' cm-new'), attributes: {'data-wiki': name2}}).range(lead, b - 2));
          if (!on(a, b)) { out.push(hide.range(a, lead)); out.push(hide.range(b - 2, b)); }
          return;
        }
        case 'InlineMath': {
          const s = doc.sliceString(a, b), d = s.startsWith('$$'), k = d ? 2 : 1;
          if (on(a, b) || s.includes('\n')) out.push(cls('cm-texsrc').range(a, b));
          else out.push(Decoration.replace({widget: new Html(math(s.slice(k, -k), d), 'cm-math')}).range(a, b));
          return;
        }
        case 'Tag': out.push(cls('cm-tag').range(a, b)); return;
        case 'Blockquote':
          for (let p = a; p <= b;) { const l = line(p, 'cm-quote'); p = l.to + 1; }
          return;
        case 'QuoteMark': {
          const l = doc.lineAt(a);
          if (!on(l.from, l.to)) out.push(hide.range(a, Math.min(b + (doc.sliceString(b, b + 1) === ' ' ? 1 : 0), l.to)));
          return;
        }
        case 'ListItem': line(a, 'cm-li'); return;
        case 'ListMark': {
          const task = up.getChild('Task');
          if (up.parent.name === 'OrderedList') { out.push(cls('cm-num').range(a, b)); return; }
          if (on(a, b)) return;
          if (task) out.push(hide.range(a, Math.min(b + 1, doc.lineAt(a).to)));
          else out.push(Decoration.replace({widget: new Dot()}).range(a, b));
          return;
        }
        case 'TaskMarker': {
          const done = /x/i.test(doc.sliceString(a, b));
          if (!on(a, b - 1)) out.push(Decoration.replace({widget: new Check(done)}).range(a, b));
          if (done) { const l = doc.lineAt(a); if (l.to > b + 1) out.push(cls('cm-done').range(b + 1, l.to)); }
          return;
        }
        case 'HorizontalRule': if (!on(a, b)) line(a, 'cm-hr'); return;
      }
    }});
    return Decoration.set(out, true);
  }
}, {
  decorations: v => v.deco,
  eventHandlers: {
    // a link opens on click once it is drawn as a link; while the cursor is in it, Ctrl or Cmd click
    mousedown(e, view) {
      const el = e.target.closest?.('.cm-a');
      if (!el || e.button) return false;
      const pos = view.posAtDOM(el), editing = view.hasFocus && touches(view.state.selection, view.state.doc.lineAt(pos).from, view.state.doc.lineAt(pos).to) && !e.metaKey && !e.ctrlKey;
      const href = el.dataset.href;
      if (editing) return false;
      e.preventDefault();
      if (el.dataset.wiki) env.go(el.dataset.wiki);
      else if (/^(https?:|mailto:)/i.test(href)) window.open(href, '_blank', 'noopener');
      return true;
    }
  }
});

/* tables and display math take whole lines, so CodeMirror wants them from the state */
const blockPreview = env => {
  const build = state => {
    const out = [], {doc, selection} = state, tree = ensureSyntaxTree(state, doc.length, 60) || syntaxTree(state);
    tree.iterate({enter: n => {
      if (n.name !== 'BlockMath' && n.name !== 'Table') return !/^(Paragraph|FencedCode|ATXHeading\d|CodeBlock)$/.test(n.name);
      const from = doc.lineAt(n.from).from, to = doc.lineAt(n.to).to;
      if (touches(selection, from, to) && state.field(focused)) return false;
      if (from !== n.from) return false; // inside a list or a quote: leave the source
      const src = doc.sliceString(n.from, n.to);
      const html = n.name === 'Table' ? toHtml(src, env) : math(src.replace(/^\$\$|\$\$\s*$/g, '').trim(), true);
      out.push(Decoration.replace({widget: new Html(html, n.name === 'Table' ? 'cm-table' : 'cm-mathblock', 'div'), block: true}).range(from, to));
      return false;
    }});
    return Decoration.set(out, true);
  };
  return StateField.define({
    create: build,
    update: (v, tr) => tr.docChanged || tr.selection || tr.effects.some(e => e.is(refresh) || e.is(setFocus)) || syntaxTree(tr.state) !== syntaxTree(tr.startState) ? build(tr.state) : v,
    provide: f => EditorView.decorations.from(f)
  });
};
const setFocus = StateEffect.define();
const focused = StateField.define({create: () => false, update: (v, tr) => tr.effects.reduce((x, e) => e.is(setFocus) ? e.value : x, v)});
const watchFocus = [focused, EditorView.focusChangeEffect.of((_, on) => setFocus.of(on))];

/* ---- looks ---- */
const colours = syntaxHighlighting(HighlightStyle.define([
  {tag: [t.keyword, t.tagName, t.modifier, t.operatorKeyword], color: 'var(--c-key)'},
  {tag: [t.string, t.special(t.string), t.regexp], color: 'var(--c-str)'},
  {tag: [t.number, t.bool, t.atom, t.null], color: 'var(--c-num)'},
  {tag: [t.comment, t.meta], color: 'var(--c-com)', fontStyle: 'italic'},
  {tag: [t.typeName, t.className, t.definition(t.variableName), t.function(t.variableName), t.attributeName], color: 'var(--c-fn)'},
  {tag: [t.processingInstruction, t.contentSeparator], color: 'var(--faint)'},
  {tag: t.bracket, color: 'var(--c-br)'}, {tag: t.invalid, color: 'var(--bad)'}
]));

/* ---- editing help ---- */
const wrap = (mark, end = mark) => view => {
  if (view.state.readOnly) return false;
  view.dispatch(view.state.changeByRange(r => {
    const {doc} = view.state, a = r.from - mark.length, b = r.to + end.length;
    if (a >= 0 && doc.sliceString(a, r.from) === mark && doc.sliceString(r.to, b) === end)
      return {changes: [{from: a, to: r.from}, {from: r.to, to: b}], range: EditorSelection.range(a, a + r.to - r.from)};
    return {changes: [{from: r.from, insert: mark}, {from: r.to, insert: end}], range: EditorSelection.range(r.from + mark.length, r.to + mark.length)};
  }), {userEvent: 'input', scrollIntoView: true});
  return true;
};
const mdLink = view => {
  const {from, to} = view.state.selection.main, text = view.state.sliceDoc(from, to), isUrl = /^https?:\/\/\S+$/.test(text);
  const insert = isUrl ? `[](${text})` : `[${text}]()`;
  view.dispatch({changes: {from, to, insert}, selection: {anchor: from + (isUrl || !text ? 1 : insert.length - 1)}});
  return true;
};
const pasteLink = EditorView.domEventHandlers({paste(e, view) {
  // pasting an address over selected words links them
  const url = e.clipboardData?.getData('text/plain').trim(), {from, to} = view.state.selection.main;
  if (from === to || !/^https?:\/\/\S+$/.test(url || '')) return false;
  view.dispatch({changes: {from, to, insert: `[${view.state.sliceDoc(from, to)}](${url})`}});
  return true;
}});
const mdComplete = env => cx => {
  const m = cx.matchBefore(/!?\[\[[^\[\]\n]*$/);
  if (!m) return null;
  const at = m.from + m.text.indexOf('[[') + 2, img = m.text[0] === '!';
  return {from: at, validFor: /^[^\[\]\n]*$/, options: (img ? env.fileNames() : env.titles()).map(label => ({
    label, type: img ? 'image' : 'text',
    apply(view, c, from, to) {
      const closed = view.state.sliceDoc(to, to + 2) === ']]';
      view.dispatch({changes: {from, to: closed ? to + 2 : to, insert: label + ']]'}, selection: {anchor: from + label.length + 2}});
    }
  }))};
};

const ENVS = 'align align* equation equation* gather cases bmatrix pmatrix matrix itemize enumerate description figure table tabular center quote abstract verbatim lstlisting tikzpicture circuitikz axis frame minipage theorem proof algorithm algorithmic'.split(' ');
const BODY = {itemize: '\\item ${}', enumerate: '\\item ${}', description: '\\item[${}] ', frame: '\\frametitle{${title}}\n\t${}',
  figure: '\\centering\n\t\\includegraphics[width=0.8\\linewidth]{${file}}\n\t\\caption{${caption}}\n\t\\label{fig:${name}}',
  table: '\\centering\n\t\\begin{tabular}{${ll}}\n\t\t${}\n\t\\end{tabular}\n\t\\caption{${caption}}'};
const ARG = {tabular: '{${ll}}', minipage: '{${0.5\\linewidth}}'};
const envSnips = ENVS.map(e => snippetCompletion(`\\begin{${e}}${ARG[e] || ''}\n\t${BODY[e] || '${}'}\n\\end{${e}}`, {label: `\\begin{${e}}`, type: 'class', boost: 1}));
const cmdSnips = ['section', 'subsection', 'subsubsection', 'textbf', 'textit', 'emph', 'texttt', 'underline', 'sqrt', 'text', 'mathbb', 'mathcal', 'mathbf', 'vec', 'hat', 'bar', 'label', 'ref', 'eqref', 'cite', 'usepackage', 'input', 'footnote', 'caption', 'url', 'includegraphics', 'bibliography', 'bibliographystyle']
  .map(c => snippetCompletion(`\\${c}{\${}}`, {label: '\\' + c, type: 'function', boost: 2}))
  .concat(snippetCompletion('\\frac{${a}}{${b}}', {label: '\\frac', type: 'function', boost: 3}), snippetCompletion('\\href{${url}}{${text}}', {label: '\\href', type: 'function'}),
    snippetCompletion('\\left( ${} \\right)', {label: '\\left(', type: 'function'}));
const SYMBOLS = 'alpha beta gamma delta epsilon varepsilon zeta eta theta iota kappa lambda mu nu xi pi rho sigma tau phi varphi chi psi omega Gamma Delta Theta Lambda Xi Pi Sigma Phi Psi Omega int sum prod lim infty partial nabla cdot times pm leq geq neq approx equiv to rightarrow Rightarrow leftarrow implies iff in notin subset subseteq cup cap forall exists ldots cdots quad item maketitle tableofcontents newpage noindent centering sin cos tan log ln exp angle circ parallel perp mid langle rangle'.split(' ').map(c => ({label: '\\' + c, type: 'constant'}));
const texComplete = env => cx => {
  let m;
  if ((m = cx.matchBefore(/\\(?:eq|c|C|auto|page|name)?ref\*?\{[^}\n]*$/))) return pick(m, env.labels());
  if ((m = cx.matchBefore(/\\(?:no)?cite[a-zA-Z]*\*?(?:\[[^\]]*\])*\{[^}\n]*$/))) return pick(m, env.citeKeys());
  if ((m = cx.matchBefore(/\\(?:includegraphics(?:\[[^\]]*\])?|input|include|bibliography|addbibresource)\{[^}\n]*$/))) return pick(m, env.fileNames());
  if ((m = cx.matchBefore(/\\(?:begin|end)\{[^}\n]*$/))) return pick(m, ENVS);
  if (!(m = cx.matchBefore(/\\[a-zA-Z]*\*?$/)) || (m.text.length < 2 && !cx.explicit)) return null;
  const known = new Set([...envSnips, ...cmdSnips, ...SYMBOLS].map(o => o.label));
  return {from: m.from, validFor: /^\\[a-zA-Z]*\*?$/, options: [...envSnips, ...cmdSnips, ...SYMBOLS, ...env.commands().filter(o => !known.has(o.label))]};
};
const pick = (m, list) => ({from: m.from + Math.max(m.text.lastIndexOf('{'), m.text.lastIndexOf(',')) + 1, validFor: /^[^{},\n]*$/, options: list.map(label => ({label}))});
/* sections and environments fold */
const texFold = foldService.of((state, from, to) => {
  const line = state.doc.lineAt(from), LV = {part: 0, chapter: 1, section: 2, subsection: 3, subsubsection: 4};
  const s = /^\s*\\(part|chapter|section|subsection|subsubsection)\b/.exec(line.text), b = /^\s*\\begin\{([^}]+)\}/.exec(line.text);
  if (!s && !b) return null;
  let depth = 0;
  for (let i = line.number; i <= state.doc.lines; i++) {
    const l = state.doc.line(i);
    if (b) {
      depth += l.text.split(`\\begin{${b[1]}}`).length - l.text.split(`\\end{${b[1]}}`).length;
      if (depth === 0) return i > line.number + 1 ? {from: line.to, to: l.from - 1} : null;
    } else if (i > line.number) {
      const o = /^\s*\\(part|chapter|section|subsection|subsubsection)\b|^\s*\\end\{document\}/.exec(l.text);
      if (o && (!o[1] || LV[o[1]] <= LV[s[1]])) return l.from - 1 > line.to ? {from: line.to, to: l.from - 1} : null;
    }
  }
  return null;
});

/* ---- the editor itself ---- */
export function createEditor(parent, env) {
  const lang = new Compartment(), lock = new Compartment();
  let mute = false;
  const view = new EditorView({parent});
  const base = [
    highlightSpecialChars(), history(), drawSelection(), dropCursor(), EditorView.lineWrapping, bracketMatching(), closeBrackets(),
    highlightSelectionMatches({minSelectionLength: 3}), search({top: true}), colours, indentUnit.of('  '), EditorState.tabSize.of(4),
    EditorView.contentAttributes.of({'aria-label': 'Note text', spellcheck: 'true', autocorrect: 'on', autocapitalize: 'sentences'}),
    keymap.of([...closeBracketsKeymap, ...defaultKeymap, ...searchKeymap, ...historyKeymap, ...foldKeymap, ...completionKeymap, indentWithTab]),
    EditorView.updateListener.of(u => { if (u.docChanged && !mute) env.changed(u.state.doc.toString()); if (u.selectionSet || u.docChanged) env.moved?.(u); })
  ];
  const kinds = {
    md: () => [
      EditorView.editorAttributes.of({class: 'md'}), watchFocus,
      markdown({base: markdownLanguage, extensions: [extras], codeLanguages}), inlinePreview(env), blockPreview(env), pasteLink,
      placeholder('Write something'), autocompletion({override: [mdComplete(env)], icons: false}),
      Prec.high(keymap.of([{key: 'Mod-b', run: wrap('**')}, {key: 'Mod-i', run: wrap('*')}, {key: 'Mod-k', run: mdLink}, {key: 'Mod-Shift-x', run: wrap('~~')}, {key: 'Mod-Shift-m', run: wrap('$')}]))
    ],
    tex: () => [
      EditorView.editorAttributes.of({class: 'tex'}), latexLanguage, lineNumbers(), foldGutter({openText: '⌄', closedText: '›'}), lintGutter(), highlightActiveLine(), texFold,
      autocompletion({override: [texComplete(env)], icons: false}),
      Prec.high(keymap.of([{key: 'Mod-b', run: wrap('\\textbf{', '}')}, {key: 'Mod-i', run: wrap('\\textit{', '}')}, {key: 'Mod-Shift-m', run: wrap('$')}, {key: 'Mod-/', run: comment}]))
    ],
    // .bib and other attached text
    plain: () => [EditorView.editorAttributes.of({class: 'tex'}), latexLanguage, lineNumbers(), highlightActiveLine()]
  };
  function comment(v) {
    const {doc, selection: {main}} = v.state, a = doc.lineAt(main.from).number, b = doc.lineAt(main.to).number, lines = [];
    for (let i = a; i <= b; i++) lines.push(doc.line(i));
    const off = lines.every(l => /^\s*%|^\s*$/.test(l.text));
    v.dispatch({changes: lines.filter(l => l.text.trim()).map(l => off ? {from: l.from + l.text.indexOf('%'), to: l.from + l.text.indexOf('%') + (/%\s/.test(l.text) ? 2 : 1)} : {from: l.from, insert: '% '})});
    return true;
  }
  const memory = new Map();
  let key = null;
  return {
    view,
    show(id, text, kind) {
      if (key) memory.set(key, {sel: view.state.selection.toJSON(), top: view.scrollDOM.scrollTop});
      key = id;
      const was = memory.get(id);
      let selection;
      try { selection = was && EditorSelection.fromJSON(was.sel); if (selection && selection.ranges.some(r => r.to > text.length)) selection = undefined; } catch { /* start at the top */ }
      view.setState(EditorState.create({doc: text, selection, extensions: [lang.of(kinds[kind]()), lock.of([]), ...base]}));
      requestAnimationFrame(() => { view.scrollDOM.scrollTop = was?.top || 0; });
    },
    /* new text from another device: change only what differs, so the cursor stays put */
    replace(text) {
      const old = view.state.doc.toString();
      if (old === text) return;
      let a = 0, b = 0;
      const max = Math.min(old.length, text.length);
      while (a < max && old[a] === text[a]) a++;
      while (b < max - a && old[old.length - 1 - b] === text[text.length - 1 - b]) b++;
      mute = true;
      view.dispatch({changes: {from: a, to: old.length - b, insert: text.slice(a, text.length - b)}});
      mute = false;
    },
    insert(text, caret) {
      const {from, to} = view.state.selection.main, line = view.state.doc.lineAt(from);
      const own = text.includes('\n'), pre = own && line.text.slice(0, from - line.from).trim() ? '\n\n' : '', post = own ? '\n' : '';
      view.dispatch({changes: {from, to, insert: pre + text + post}, selection: {anchor: from + pre.length + (caret ?? text.length)}, scrollIntoView: true, userEvent: 'input'});
      view.focus();
    },
    goto(n) {
      const line = view.state.doc.line(Math.max(1, Math.min(n, view.state.doc.lines)));
      view.dispatch({selection: {anchor: line.from}, effects: EditorView.scrollIntoView(line.from, {y: 'center'})});
      view.focus();
    },
    refresh: () => view.dispatch({effects: refresh.of(null)}),
    diagnostics(list) {
      const {doc} = view.state;
      view.dispatch(setDiagnostics(view.state, list.filter(d => d.line && d.line <= doc.lines).map(d => {
        const l = doc.line(d.line), pad = l.text.length - l.text.trimStart().length;
        return {from: Math.min(l.from + pad, l.to), to: l.to, severity: d.severity, message: d.message};
      }).sort((a, b) => a.from - b.from)));
    },
    link: () => startCompletion(view),
    line: () => view.state.doc.lineAt(view.state.selection.main.head).number,
    focus: () => view.focus()
  };
}
