/* tex.js: compiles LaTeX in this browser (TeXyoN, a XeTeX built for live preview) and shows the pages.
   Nothing is sent anywhere to be compiled. */

import {TexyonEngine} from '../vendor/texyon.js';

const at = p => new URL(p, import.meta.url).href;
/* packages that aren't in our own pack come from TeXyoN's copy of TeX Live, file by file, when a document
   asks for one. It sees which packages are used, never the text. Without a connection they are just missing. */
const BUNDLE = 'https://bundles.texyon.org/texlive2026.ttb';

/* ---- bibliography ---- */
let bibWorker = null, bibId = 0;
const bibWait = new Map();
function runBib(job) {
  if (!bibWorker) {
    bibWorker = new Worker(at('./bibtex-worker.js'), {type: 'module'});
    bibWorker.onmessage = ({data}) => { bibWait.get(data.id)?.(data); bibWait.delete(data.id); };
    bibWorker.onerror = () => { for (const f of bibWait.values()) f({bbl: '', log: ['BibTeX could not start'], status: 2}); bibWait.clear(); };
  }
  return new Promise(ok => { bibWait.set(++bibId, ok); bibWorker.postMessage({id: bibId, ...job}); });
}
const strip = s => s.replace(/(?<!\\)%.*$/gm, '');
export const citeKeys = src => [...strip(src).matchAll(/\\(?:no)?cite[a-zA-Z]*\*?(?:\[[^\]]*\])*\{([^}]*)\}/g)].flatMap(m => m[1].split(',').map(k => k.trim())).filter(Boolean);

let lastBib = {key: '', out: null};
async function bibliography(texts) {
  const all = strip(Object.entries(texts).filter(([n]) => n.endsWith('.tex')).map(([, s]) => s).join('\n'));
  const data = /\\bibliography\{([^}]*)\}/.exec(all);
  if (!data) return null;
  const bst = (/\\bibliographystyle\{([^}]*)\}/.exec(all)?.[1] || 'plain').trim();
  const bibs = Object.fromEntries(Object.entries(texts).filter(([n]) => /\.(bib|bst)$/.test(n)));
  const aux = ['\\relax', ...citeKeys(all).map(k => `\\citation{${k}}`), `\\bibstyle{${bst}}`, `\\bibdata{${data[1].split(',').map(s => s.trim().replace(/\.bib$/, '')).join(',')}}`, ''].join('\n');
  const key = JSON.stringify([aux, bibs]);
  if (key !== lastBib.key) lastBib = {key, out: await runBib({aux, bst, files: bibs})};
  return lastBib.out;
}
/* BibTeX's complaints, in the shape of the engine's */
const bibProblems = out => !out || !out.status ? [] : out.log.filter(l => /^Warning--|^I (couldn't|found)|isn't included|could not start|---line/.test(l)).slice(0, 6)
  .map(l => ({severity: /^Warning/.test(l) ? 'warning' : 'error', path: null, line: null, message: l.replace(/^Warning--/, ''), help: [], source: 'BibTeX'}));

/* ---- the preview ---- */
export function createPreview(box, on) {
  let engine = null, starting = null, project = null, turn = 0, zoom = 'fit', slots = [], last = null, queued = null, busy = false, settleTimer = 0;
  const pages = document.createElement('div');
  pages.className = 'pages';
  box.append(pages);

  async function start(id) {
    if (project !== id) {
      // one engine per document, so the labels of one never leak into another
      const old = engine || await starting?.catch(() => null);
      engine = null; starting = null; project = id; last = null;
      slots = []; pages.replaceChildren();
      old?.close().catch(() => {});
    }
    if (engine) return engine;
    starting ||= TexyonEngine.create({
      workerUrl: at('../vendor/texyon-worker.js'), moduleUrl: at('../tex/texyon_wasm.wasm'), packUrl: at('../tex/pack.tar.gz'), bundleUrl: BUNDLE,
      onProgress: p => { if (p.phase !== 'indexing-bundle') on.progress(p); },
      onRecompileNeeded: () => on.again()
    });
    const mine = starting;
    try { const e = await mine; if (starting === mine) engine = e; return e; }
    catch (e) { if (starting === mine) starting = null; throw e; }
  }

  /* only the newest request waits; anything older is dropped */
  function compile(id, texts, bins) {
    queued = {id, texts, bins};
    clearTimeout(settleTimer);
    if (!busy) loop();
  }
  async function loop() {
    busy = true;
    while (queued) {
      const job = queued, mine = ++turn;
      queued = null;
      on.busy(true);
      try {
        const e = await start(job.id);
        const bib = await bibliography(job.texts);
        const files = {...job.texts, ...job.bins};
        if (bib?.bbl) files['main.bbl'] = bib.bbl;
        const r = await e.compile(files);
        if (project !== job.id) continue;
        // references, contents and page totals need more passes: do them once typing stops
        const more = !r.aborted && r.preview.diagnostics.some(d => /rerun|undefined (references|citations)|No file main\.(toc|lof|lot|nav)|has changed/i.test(d.message));
        show(r, bib, more);
        if (more)
          settleTimer = setTimeout(async () => {
            if (busy || project !== job.id || mine !== turn) return;
            busy = true;
            try { const x = await e.exportPdf(); if (project === job.id && !queued) show(x.result, bib); } catch { /* the errors are already on show */ }
            busy = false;
            if (queued) loop();
          }, 700);
      } catch (err) {
        if (project === job.id) {
          on.failed(err.message || String(err));
          // a crashed engine can't be used again
          const dead = engine; engine = null; starting = null; dead?.close().catch(() => {});
        }
      }
    }
    busy = false;
    on.busy(false);
  }

  function show(r, bib, more) {
    last = r;
    const {pages: list} = r.preview;
    const problems = [...bibProblems(bib), ...r.preview.diagnostics.filter(d => d.severity !== 'info' && !(more && /undefined( references| citations|$)/.test(d.message)) && !/^No file main\.|Rerun to get|may have changed|main\.out' has changed|Unable to apply patch/.test(d.message))];
    if (list.length || !problems.some(p => p.severity === 'error')) {
      while (slots.length > list.length) slots.pop().el.remove();
      list.forEach((page, i) => {
        let s = slots[i];
        if (!s) {
          s = {el: document.createElement('div'), img: new Image(), page: null};
          s.el.className = 'sheet'; s.img.alt = `Page ${i + 1}`; s.img.draggable = false; s.el.append(s.img);
          slots.push(s); pages.append(s.el);
        }
        if (s.page === page) return;
        const redraw = s.page?.svg !== page.svg;
        s.page = page;
        s.el.style.setProperty('--w', page.size[0]); s.el.style.aspectRatio = `${page.size[0]} / ${page.size[1]}`;
        if (redraw && page.svg) {
          // swap only once the new picture is ready, so a page never flashes white
          const url = URL.createObjectURL(new Blob([page.svg], {type: 'image/svg+xml'})), next = new Image();
          next.src = url;
          const put = () => { if (s.page !== page && s.page.svg !== page.svg) return URL.revokeObjectURL(url); const old = s.img.src; s.img.src = url; if (old.startsWith('blob:')) setTimeout(() => URL.revokeObjectURL(old), 2000); };
          next.decode().then(put, put);
        }
        s.el.querySelectorAll('a').forEach(a => a.remove());
        for (const l of page.links) {
          const a = document.createElement('a'), [w, h] = page.size;
          Object.assign(a.style, {left: l.left / w * 100 + '%', top: l.top / h * 100 + '%', width: (l.right - l.left) / w * 100 + '%', height: (l.bottom - l.top) / h * 100 + '%'});
          if (l.uri && /^(https?:|mailto:)/i.test(l.uri)) { a.href = l.uri; a.target = '_blank'; a.rel = 'noopener noreferrer'; a.setAttribute('aria-label', l.uri); }
          else if (l.destination) { a.href = '#'; a.setAttribute('aria-label', 'Go to ' + l.destination); a.onclick = e => { e.preventDefault(); jump(l.destination); }; }
          else continue;
          s.el.append(a);
        }
      });
    }
    on.done({pages: list.length, problems, ms: r.stats.elapsedMs, log: r.preview.log, aborted: r.aborted});
  }
  function jump(name) {
    last?.preview.pages.forEach((p, i) => {
      const d = p.destinations.find(x => x.name === name);
      if (d) reveal(i, d.yBp);
    });
  }
  function reveal(i, y) {
    const s = slots[i];
    if (s) box.scrollTo({top: s.el.offsetTop + y / s.page.size[1] * s.el.offsetHeight - box.clientHeight / 3, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth'});
  }

  // double-click a page to find its line in the source
  pages.addEventListener('dblclick', async e => {
    const i = slots.findIndex(s => s.el.contains(e.target));
    if (i < 0 || !engine) return;
    const r = slots[i].el.getBoundingClientRect(), [w, h] = slots[i].page.size;
    const spot = await engine.backwardSearch(i, (e.clientX - r.left) / r.width * w, (e.clientY - r.top) / r.height * h).catch(() => null);
    if (spot) on.source(spot);
  });

  const applyZoom = () => { pages.style.setProperty('--zoom', zoom === 'fit' ? 1 : zoom); pages.classList.toggle('fit', zoom === 'fit'); on.zoom(zoom); };
  const shown = () => { const s = slots[0]; return s ? s.el.offsetWidth / (s.page.size[0] * 4 / 3) : 1; };
  pages.classList.add('fit');
  return {
    compile,
    zoom(step) { zoom = step ? Math.min(4, Math.max(.25, Math.round((zoom === 'fit' ? shown() : zoom) * (step > 0 ? 1.2 : 1 / 1.2) * 100) / 100)) : 'fit'; applyZoom(); },
    async find(path, line) {
      const f = await engine?.forwardSearch(path, line).catch(() => null);
      if (!f) return;
      const {rect} = f, s = slots[rect.pageIndex];
      if (!s) return;
      reveal(rect.pageIndex, rect.vBp - rect.heightBp);
      const [w, h] = s.page.size, flash = document.createElement('i');
      Object.assign(flash.style, {left: Math.max(0, rect.hBp / w * 100) + '%', top: (rect.vBp - rect.heightBp) / h * 100 + '%', width: Math.min(rect.widthBp, w) / w * 100 + '%', height: Math.max(8, rect.heightBp + rect.depthBp) / h * 100 + '%'});
      s.el.append(flash);
      setTimeout(() => flash.remove(), 1300);
    },
    async pdf() {
      while (busy) await new Promise(r => setTimeout(r, 60));
      if (!engine) throw new Error('Still loading LaTeX');
      busy = true;
      try { return (await engine.exportPdf()).pdf; } finally { busy = false; if (queued) loop(); }
    },
    commands: async () => (await engine?.commands().catch(() => [])) || [],
    leave() { clearTimeout(settleTimer); queued = null; }
  };
}
