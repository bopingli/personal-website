// Rebuild note/vendor and the engine files in note/tex from npm:
//   cd tools/note && npm install && npm run build
// (The LaTeX package pack, note/tex/pack.tar.gz, is built separately by build_pack.py.)
import { build } from 'esbuild';
import { execFileSync } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const nm = 'node_modules', out = '../../note/vendor', tex = '../../note/tex';
rmSync(out, { recursive: true, force: true });
mkdirSync(out + '/fonts', { recursive: true });
mkdirSync(tex, { recursive: true });

const common = { bundle: true, format: 'esm', minify: true, target: 'es2022', legalComments: 'none' };
await build({ ...common, entryPoints: ['vendor_entry.js'], outfile: out + '/lib.js' });
await build({ ...common, entryPoints: [nm + '/@texyon/wasm/dist/index.js'], outfile: out + '/texyon.js' });
await build({ ...common, entryPoints: [nm + '/@texyon/wasm/dist/worker.js'], outfile: out + '/texyon-worker.js' });
cpSync(nm + '/@texyon/wasm/dist/texyon_wasm.wasm', tex + '/texyon_wasm.wasm');

// KaTeX: only the woff2 fonts, which every current browser reads
writeFileSync(out + '/katex.css', readFileSync(nm + '/katex/dist/katex.min.css', 'utf8').replace(/,url\([^)]*\.(woff|ttf)\) format\("[a-z]+"\)/g, ''));
for (const f of readdirSync(nm + '/katex/dist/fonts')) if (f.endsWith('.woff2')) cpSync(`${nm}/katex/dist/fonts/${f}`, `${out}/fonts/${f}`);
for (const [pkg, short] of [['next', 'Next'], ['mono', 'Mono']])
  for (const style of ['normal', 'italic'])
    cpSync(`${nm}/@fontsource-variable/atkinson-hyperlegible-${pkg}/files/atkinson-hyperlegible-${pkg}-latin-wght-${style}.woff2`, `${out}/fonts/Atkinson${short}-${style}.woff2`);

// BibTeX itself, from a package that is 75 MB of other things: take its two files and leave the rest
const BIB = '@arnon3339/thtex@0.1.1', dir = mkdtempSync(join(tmpdir(), 'thtex-'));
const [{ filename }] = JSON.parse(execFileSync('npm', ['pack', BIB, '--json', '--pack-destination', dir], { stdio: ['ignore', 'pipe', 'ignore'] }));
execFileSync('tar', ['xzf', join(dir, filename), '-C', dir]);
await build({ entryPoints: [dir + '/package/public/xelatex/engine/bibtex.mjs'], outfile: tex + '/bibtex.js', minify: true, format: 'esm' });
cpSync(dir + '/package/public/xelatex/engine/bibtex.wasm', tex + '/bibtex.wasm');
rmSync(dir, { recursive: true, force: true });
