/* bibtex-worker.js: runs the real BibTeX on a made-up .aux file and hands back the .bbl. */
import bibtex from '../tex/bibtex.js';

const styles = new Map();
async function style(name) {
  if (!styles.has(name)) {
    const r = await fetch(new URL(`../tex/bst/${encodeURIComponent(name)}.bst`, import.meta.url));
    if (!r.ok) throw new Error(`The bibliography style "${name}" isn't included. Try plain, unsrt, alpha, abbrv, IEEEtran or plainnat.`);
    styles.set(name, await r.text());
  }
  return styles.get(name);
}

self.onmessage = async ({data: {id, aux, bst, files}}) => {
  const log = [];
  try {
    const own = files[bst + '.bst'] ?? await style(bst);
    const m = await bibtex({
      noInitialRun: true, thisProgram: '/bin/bibtex', print: s => log.push(s), printErr: s => log.push(s),
      preRun: [m => Object.assign(m.ENV, {BIBINPUTS: '.:/work//', BSTINPUTS: '.:/work//', TEXMFCNF: '/work'})],
      locateFile: f => new URL('../tex/' + f, import.meta.url).href
    });
    m.FS.mkdirTree('/bin'); m.FS.writeFile('/bin/bibtex', '');
    m.FS.mkdirTree('/work'); m.FS.chdir('/work'); m.FS.writeFile('texmf.cnf', '');
    for (const [name, text] of Object.entries(files)) {
      if (name.includes('/')) m.FS.mkdirTree('/work/' + name.slice(0, name.lastIndexOf('/')));
      m.FS.writeFile('/work/' + name, text);
    }
    m.FS.writeFile(bst + '.bst', own);
    m.FS.writeFile('main.aux', aux);
    const status = m.callMain(['main']);
    let bbl = '';
    try { bbl = m.FS.readFile('main.bbl', {encoding: 'utf8'}); } catch { /* reported through the log */ }
    self.postMessage({id, bbl, log, status});
  } catch (e) {
    self.postMessage({id, bbl: '', log: [...log, e.message || String(e)], status: 2});
  }
};
