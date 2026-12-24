/* md.js: Markdown to HTML (reading view), and between Markdown and LaTeX. */

import {markdownit, mdFootnote, mdMark, katex, highlightCode, classHighlighter, codeLanguages} from '../vendor/lib.js';

export const esc = s => String(s).replace(/[&<>"]/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;'}[c]));

const mathCache = new Map();
export function math(tex, display) {
  const key = (display ? 'D' : 'I') + tex;
  let html = mathCache.get(key);
  if (html === undefined) {
    try { html = katex.renderToString(tex, {displayMode: display, throwOnError: true, trust: false, strict: false}); }
    catch (e) { html = `<span class="matherr" title="${esc(e.message.replace(/^KaTeX parse error: /, ''))}">${esc(display ? `$$${tex}$$` : `$${tex}$`)}</span>`; }
    if (mathCache.size > 800) mathCache.clear();
    mathCache.set(key, html);
  }
  return html;
}

export const langOf = name => name && codeLanguages.find(l => l.alias.includes(name.toLowerCase()));
export function codeHtml(text, name) {
  const lang = langOf(name);
  if (!lang) return esc(text);
  let out = '';
  highlightCode(text, lang.support.language.parser.parse(text), classHighlighter,
    (t, cls) => { out += cls ? `<span class="${cls}">${esc(t)}</span>` : esc(t); }, () => { out += '\n'; });
  return out;
}

/* $ ... $ the way Obsidian and Pandoc read it: no space just inside, no digit right after */
export const INLINE_MATH = /^\$(?!\s)((?:\\.|[^\\$\n])+?)(?<!\s)\$(?!\d)/;
export const WIKI = /^(!?)\[\[([^\[\]|\n]+)(?:\|([^\[\]\n]+))?\]\]/;
export const TAG = /^#(?=[\w/-]*[A-Za-z_])[\w/-]+/;

const md = markdownit({html: false, linkify: true, typographer: true, breaks: true, highlight: codeHtml}).use(mdFootnote).use(mdMark);

md.inline.ruler.before('escape', 'math', (st, silent) => {
  if (st.src[st.pos] !== '$') return false;
  const rest = st.src.slice(st.pos), d = /^\$\$([\s\S]+?)\$\$/.exec(rest), m = d || INLINE_MATH.exec(rest);
  if (!m) return false;
  if (!silent) { const t = st.push('math', '', 0); t.content = m[1]; t.meta = {display: !!d}; }
  st.pos += m[0].length;
  return true;
});
md.block.ruler.before('fence', 'math_block', (st, start, end, silent) => {
  const line = n => st.src.slice(st.bMarks[n] + st.tShift[n], st.eMarks[n]);
  const first = line(start);
  if (!first.startsWith('$$') || st.sCount[start] - st.blkIndent >= 4) return false;
  let n = start, text = first.slice(2), done = /\$\$\s*$/.test(text);
  if (!done && text.includes('$$')) return false;
  while (!done && ++n < end) { const l = line(n); text += '\n' + l; done = /\$\$\s*$/.test(l); }
  if (!done) return false;
  if (silent) return true;
  const t = st.push('math_block', '', 0);
  t.content = text.replace(/\$\$\s*$/, '').trim(); t.block = true; t.map = [start, n + 1];
  st.line = n + 1;
  return true;
}, {alt: ['paragraph', 'blockquote', 'list']});
md.inline.ruler.before('link', 'wiki', (st, silent) => {
  const m = WIKI.exec(st.src.slice(st.pos));
  if (!m) return false;
  if (!silent) { const t = st.push(m[1] ? 'embed' : 'wiki', '', 0); t.content = m[2].trim(); t.meta = {label: m[3]}; }
  st.pos += m[0].length;
  return true;
});
md.inline.ruler.before('image', 'embed', (st, silent) => {
  if (st.src[st.pos] !== '!') return false;
  return md.inline.ruler.__rules__.find(r => r.name === 'wiki').fn(st, silent);
});
md.core.ruler.after('inline', 'tasks', st => {
  st.tokens.forEach((t, i) => {
    if (t.type !== 'inline' || st.tokens[i - 2]?.type !== 'list_item_open') return;
    const m = /^\[([ xX])\]\s+/.exec(t.content), first = t.children[0];
    if (!m || first?.type !== 'text') return;
    first.content = first.content.replace(/^\[([ xX])\]\s+/, '');
    st.tokens[i - 2].attrJoin('class', 'task');
    const box = new st.Token('task', '', 0);
    box.meta = {on: m[1] !== ' ', line: st.tokens[i - 2].map[0]};
    t.children.unshift(box);
  });
});
/* > [!tip] Title, the way Obsidian writes a callout */
export const CALLOUT = /^\[!(\w+)\][+-]?[ \t]*/;
const TONE = {tip: 'good', hint: 'good', success: 'good', check: 'good', done: 'good', warning: 'care', caution: 'care', attention: 'care', question: 'care', help: 'care', faq: 'care', important: 'bad', danger: 'bad', error: 'bad', bug: 'bad', failure: 'bad', fail: 'bad', missing: 'bad', quote: 'calm', cite: 'calm', example: 'calm'};
export const tone = kind => TONE[kind.toLowerCase()] || 'note';
export const callName = kind => kind[0].toUpperCase() + kind.slice(1).toLowerCase();
md.core.ruler.after('inline', 'callouts', st => {
  for (let i = 0; i < st.tokens.length - 2; i++) {
    const [q, p, t] = st.tokens.slice(i, i + 3);
    if (q.type !== 'blockquote_open' || p.type !== 'paragraph_open' || t.type !== 'inline') continue;
    const m = CALLOUT.exec(t.content), first = t.children[0];
    if (!m || first?.type !== 'text' || !CALLOUT.test(first.content + ' ')) continue;
    first.content = first.content.replace(CALLOUT, '');
    const cut = t.children.findIndex(c => c.type === 'softbreak' || c.type === 'hardbreak'), title = new st.Token('callout_title', '', 0);
    title.children = cut < 0 ? t.children : t.children.slice(0, cut);
    title.meta = {name: callName(m[1]), blank: !title.children.some(c => c.type !== 'text' || c.content.trim())};
    t.children = cut < 0 ? [] : t.children.slice(cut + 1);
    q.meta = {callout: m[1].toLowerCase()};
    q.attrJoin('class', `callout ${tone(m[1])}`);
    for (let d = 0, k = i; k < st.tokens.length; k++) {
      if (st.tokens[k].type === 'blockquote_open') d++;
      if (st.tokens[k].type === 'blockquote_close' && !--d) { st.tokens[k].meta = {callout: true}; break; }
    }
    if (cut < 0) st.tokens.splice(i + 1, 3, title); else st.tokens.splice(i + 1, 0, title);
  }
});
const fence = md.renderer.rules.fence;
Object.assign(md.renderer.rules, {
  fence: (t, i, o, env, self) => `<div class="codebox"><span>${esc(t[i].info.trim().split(/\s/)[0] || 'code')}</span><button type="button" class="copy">Copy</button>${fence(t, i, o, env, self)}</div>\n`,
  callout_title: (t, i, o, env) => `<p class="ctitle">${t[i].meta.blank ? t[i].meta.name : md.renderer.renderInline(t[i].children, o, env)}</p>\n`,
  math: (t, i) => math(t[i].content, t[i].meta.display),
  math_block: (t, i) => `<div class="mathblock">${math(t[i].content, true)}</div>\n`,
  wiki: (t, i, o, env) => `<a class="wiki${env.known?.(t[i].content) ? '' : ' new'}" href="#" data-wiki="${esc(t[i].content)}">${esc(t[i].meta.label || t[i].content)}</a>`,
  embed: (t, i, o, env) => picture(t[i].content, '', env),
  task: (t, i) => `<input type="checkbox" data-line="${t[i].meta.line}"${t[i].meta.on ? ' checked' : ''} aria-label="Done"> `,
  image: (t, i, o, env) => picture(decodeURI(t[i].attrGet('src')), t[i].content, env)
});
const link = md.renderer.rules.link_open || ((t, i, o, e, s) => s.renderToken(t, i, o));
md.renderer.rules.link_open = (t, i, o, e, s) => {
  if (/^https?:/.test(t[i].attrGet('href'))) { t[i].attrSet('target', '_blank'); t[i].attrSet('rel', 'noopener noreferrer'); }
  return link(t, i, o, e, s);
};
/* attached files show from this device; the web's pictures load from where they are */
function picture(src, alt, env) {
  const url = /^(https?:|data:image\/)/.test(src) ? src : env.file?.(src);
  return url ? `<img src="${esc(url)}" alt="${esc(alt)}" loading="lazy">` : `<span class="matherr">No file called ${esc(src)}</span>`;
}

export const toHtml = (text, env = {}) => md.render(text, env);
export const inlineHtml = (text, env = {}) => md.renderInline(text, env);

/* the notes a text links to */
export const wikiLinks = text => [...text.replace(/```[\s\S]*?```|`[^`\n]*`/g, '').matchAll(/(?<!!)\[\[([^\[\]|\n]+)(?:\|[^\[\]\n]+)?\]\]/g)].map(m => m[1].trim());

/* ---- Markdown -> LaTeX ---- */
const SPECIAL = {'\\': '\\textbackslash{}', '{': '\\{', '}': '\\}', '$': '\\$', '&': '\\&', '#': '\\#', '%': '\\%', '_': '\\_', '^': '\\textasciicircum{}', '~': '\\textasciitilde{}'};
export const texEsc = s => s.replace(/[\\{}$&#%_^~]/g, c => SPECIAL[c]);
const texUrl = s => s.replace(/[%#\\{}]/g, c => '\\' + c);

export const TEX_START = title => `\\documentclass[11pt]{article}
\\usepackage[margin=1in]{geometry}
\\usepackage{amsmath, amssymb, graphicx}
\\usepackage[hidelinks]{hyperref}

\\title{${texEsc(title || 'Untitled')}}
\\author{Boping Li}
\\date{\\today}

\\begin{document}
\\maketitle

`;

export function mdToTex(text, title) {
  const tokens = md.parse(text, {}), use = new Set();
  let body = '', table = null;
  const inline = kids => {
    let s = '', inImg = 0;
    for (const t of kids || []) {
      if (inImg) continue;
      switch (t.type) {
        case 'text': s += texEsc(t.content); break;
        case 'softbreak': case 'hardbreak': s += table ? ' ' : '\\\\\n'; break;
        case 'strong_open': s += '\\textbf{'; break;
        case 'em_open': s += '\\emph{'; break;
        case 's_open': use.add('\\usepackage[normalem]{ulem}'); s += '\\sout{'; break;
        case 'mark_open': use.add('\\usepackage{xcolor}'); s += '\\colorbox{yellow}{'; break;
        case 'strong_close': case 'em_close': case 's_close': case 'mark_close': case 'link_close': s += '}'; break;
        case 'link_open': s += `\\href{${texUrl(t.attrGet('href'))}}{`; break;
        case 'code_inline': s += `\\texttt{${texEsc(t.content)}}`; break;
        case 'math': s += t.meta.display ? `\\[${t.content.trim()}\\]` : `$${t.content}$`; break;
        case 'wiki': s += texEsc(t.meta.label || t.content); break;
        case 'task': use.add('\\usepackage{amssymb}'); s += t.meta.on ? '$\\boxtimes$ ' : '$\\square$ '; break;
        case 'image': case 'embed': {
          const src = t.type === 'image' ? decodeURI(t.attrGet('src')) : t.content;
          s += /^https?:/.test(src) ? `\\url{${texUrl(src)}}` : `\\includegraphics[width=0.8\\linewidth]{${src}}`; break;
        }
        case 'footnote_ref': s += `\\footnotemark[${t.meta.id + 1}]`; break;
      }
    }
    return s;
  };
  for (const t of tokens) {
    switch (t.type) {
      case 'heading_open': body += `\\${['section', 'subsection', 'subsubsection', 'paragraph', 'subparagraph', 'subparagraph'][t.tag[1] - 1]}{`; break;
      case 'heading_close': body += '}\n\n'; break;
      case 'inline': table ? table.row.push(inline(t.children)) : body += inline(t.children); break;
      case 'paragraph_close': body += t.hidden ? '\n' : '\n\n'; break;
      case 'bullet_list_open': body += '\\begin{itemize}\n'; break;
      case 'ordered_list_open': body += '\\begin{enumerate}\n'; if (t.attrGet('start') > 1) body += `\\setcounter{enumi}{${t.attrGet('start') - 1}}\n`; break;
      case 'bullet_list_close': body += '\\end{itemize}\n\n'; break;
      case 'ordered_list_close': body += '\\end{enumerate}\n\n'; break;
      case 'list_item_open': body += '\\item '; break;
      case 'callout_title': use.add('\\usepackage{tcolorbox}'); body += `\\begin{tcolorbox}[title={${t.meta.blank ? t.meta.name : inline(t.children)}}]\n`; break;
      case 'blockquote_open': if (t.meta?.callout) break; body += '\\begin{quote}\n'; break;
      case 'blockquote_close': body = body.trimEnd() + `\n\\end{${t.meta?.callout ? 'tcolorbox' : 'quote'}}\n\n`; break;
      case 'fence': case 'code_block': body += `\\begin{verbatim}\n${t.content.replace(/\n?$/, '\n')}\\end{verbatim}\n\n`; break;
      case 'math_block': body += /^\\begin\{(align|gather|equation|multline)/.test(t.content) ? t.content + '\n\n' : `\\[\n${t.content}\n\\]\n\n`; break;
      case 'hr': body += '\\bigskip\\hrule\\bigskip\n\n'; break;
      case 'table_open': table = {rows: [], row: null, align: ''}; break;
      case 'tr_open': table.row = []; break;
      case 'th_open': table.align += {center: 'c', right: 'r'}[/text-align:(\w+)/.exec(t.attrGet('style') || '')?.[1]] || 'l'; break;
      case 'tr_close': table.rows.push(table.row.join(' & ') + ' \\\\'); break;
      case 'table_close': {
        const [head, ...rest] = table.rows;
        use.add('\\usepackage{booktabs}');
        body += `\\begin{center}\n\\begin{tabular}{${table.align}}\n\\toprule\n${head}\n\\midrule\n${rest.join('\n')}\n\\bottomrule\n\\end{tabular}\n\\end{center}\n\n`;
        table = null; break;
      }
      case 'footnote_open': body += `\\footnotetext[${t.meta.id + 1}]{`; break;
      case 'footnote_close': body = body.trimEnd() + '}\n\n'; break;
    }
  }
  const start = TEX_START(title).replace('\n\n\\title', '\n' + [...use].filter(u => !/\{amssymb\}/.test(u)).map(u => u + '\n').join('') + '\n\\title');
  return start + body.trimEnd() + '\n\n\\end{document}\n';
}

/* ---- LaTeX -> Markdown: the common commands; anything it doesn't know stays as it was ---- */
export function texToMd(src) {
  const kept = [], keep = s => `\u0001${kept.push(s) - 1}\u0002`;
  let s = src.replace(/^[\s\S]*?\\begin\{document\}/, '').replace(/\\end\{document\}[\s\S]*$/, '');
  s = s.replace(/\\begin\{(verbatim|lstlisting|minted)\}(?:\[[^\]]*\])?(?:\{[^}]*\})?\n?([\s\S]*?)\\end\{\1\}/g, (_, e, c) => keep('```\n' + c.replace(/\n?$/, '\n') + '```'));
  s = s.replace(/(?<!\\)%.*$/gm, '');
  s = s.replace(/\\begin\{(equation|align|gather|multline|alignat)(\*?)\}([\s\S]*?)\\end\{\1\2\}/g, (m, e, st, c) =>
    keep('$$\n' + (e === 'equation' ? c.trim() : `\\begin{${e}ed}`.replace('multlineed', 'gathered') + c.trim() + `\\end{${e}ed}`.replace('multlineed', 'gathered')) + '\n$$'));
  s = s.replace(/\\\[([\s\S]*?)\\\]|\$\$([\s\S]*?)\$\$/g, (_, a, b) => '\n\n' + keep('$$\n' + (a ?? b).trim() + '\n$$') + '\n\n');
  s = s.replace(/\$\\square\$ ?/g, keep('[ ]') + ' ').replace(/\$\\boxtimes\$ ?/g, keep('[x]') + ' ');
  s = s.replace(/\\\(([\s\S]*?)\\\)|(?<!\\)\$((?:\\.|[^$\\])+)\$/g, (_, a, b) => keep('$' + (a ?? b).trim() + '$'));
  s = s.replace(/\\begin\{tabular\}(?:\[[^\]]*\])?\{([^}]*)\}([\s\S]*?)\\end\{tabular\}/g, (_, a, c) => {
    const rows = c.replace(/\\(toprule|midrule|bottomrule|hline)/g, '').split('\\\\').map(r => r.trim()).filter(Boolean).map(r => `| ${r.split(/(?<!\\)&/).map(x => x.trim()).join(' | ')} |`);
    const n = (rows[0]?.match(/ \| /g) || []).length + 1;
    return `\n\n${rows[0]}\n|${' --- |'.repeat(n)}\n${rows.slice(1).join('\n')}\n\n`;
  });
  s = s.replace(/\\(maketitle|tableofcontents|newpage|clearpage|noindent|centering|bigskip|medskip|smallskip|hrule)\b ?/g, '');
  s = s.replace(/\\includegraphics(?:\[[^\]]*\])?\{([^}]*)\}/g, '![]($1)').replace(/\\(begin|end)\{(center|figure|table)\*?\}(\[[^\]]*\])?/g, '');
  for (let i = 0, was; i < 6 && was !== s; i++) {
    was = s;
    s = s.replace(/\\textbf\{([^{}]*)\}/g, '**$1**').replace(/\\(?:emph|textit)\{([^{}]*)\}/g, '*$1*').replace(/\\texttt\{([^{}]*)\}/g, '`$1`')
      .replace(/\\sout\{([^{}]*)\}/g, '~~$1~~').replace(/\\colorbox\{yellow\}\{([^{}]*)\}/g, '==$1==').replace(/\\underline\{([^{}]*)\}/g, '$1').replace(/\\href\{([^{}]*)\}\{([^{}]*)\}/g, '[$2]($1)').replace(/\\url\{([^{}]*)\}/g, '<$1>')
      .replace(/\\(section|subsection|subsubsection|paragraph)\*?\{([^{}]*)\}/g, (_, k, t) => '\n\n' + '#'.repeat({section: 1, subsection: 2, subsubsection: 3, paragraph: 4}[k]) + ` ${t}\n\n`)
      .replace(/\\caption\{([^{}]*)\}/g, '*$1*').replace(/\\footnote\{([^{}]*)\}/g, ' ($1)');
  }
  // lists, inside out
  const LIST = /\\begin\{(itemize|enumerate)\}(?:\[[^\]]*\])?((?:(?!\\begin\{(?:itemize|enumerate)\})[\s\S])*?)\\end\{\1\}/;
  for (let m; (m = LIST.exec(s));) {
    let n = 0;
    const text = m[2].split(/\\item\b\s*/).slice(1).map(x => (m[1] === 'itemize' ? '- ' : `${++n}. `) + x.trim().replace(/\n+/g, '\n    ')).join('\n');
    s = s.slice(0, m.index) + '\n\n' + keep(text) + '\n\n' + s.slice(m.index + m[0].length);
  }
  s = s.replace(/\\begin\{(quote|quotation)\}([\s\S]*?)\\end\{\1\}/g, (_, e, c) => '\n\n' + c.trim().replace(/^/gm, '> ') + '\n\n');
  s = s.replace(/\\begin\{tcolorbox\}(?:\[(?:title=)?\{?([^\]}]*)\}?\])?([\s\S]*?)\\end\{tcolorbox\}/g, (_, t, c) => `\n\n> [!${/^\w+$/.test(t || '') ? t.toLowerCase() : 'note'}] ${/^\w+$/.test(t || '') ? '' : t || ''}`.trimEnd() + '\n' + c.trim().replace(/^/gm, '> ') + '\n\n');
  while (/\u0001\d+\u0002/.test(s)) s = s.replace(/\u0001(\d+)\u0002/g, (_, i) => kept[i].includes('$') || kept[i].startsWith('`') ? kept[i].replace(/\$/g, '\u0003') : kept[i]);
  s = s.replace(/^(?!```)[^`\u0003]*$/gm, l => l.replace(/\\\\\s*$/, '').replace(/\\([$&#%_{}])/g, '$1').replace(/\\text(backslash|asciitilde|asciicircum)\{\}/g, (_, k) => ({backslash: '\\', asciitilde: '~', asciicircum: '^'}[k])));
  return s.replace(/\u0003/g, '$').replace(/``([^`']*)''/g, '"$1"').replace(/\n{3,}/g, '\n\n').trim() + '\n';
}
