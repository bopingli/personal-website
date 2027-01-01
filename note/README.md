# note.boping.li

A private notebook. Each note is Markdown (edited the way Obsidian's live preview works) or LaTeX (source beside typeset pages, like Overleaf),
chosen with the switch at the top. Static, no build. Push to `main` deploys it (its own Vercel project, with Root Directory `note`).

- `js/main.js` page, list, menus, dialogs. `js/editor.js` the CodeMirror editor. `js/format.js` everything the formatting bar, Insert and the / menu
  add, once in Markdown and once in LaTeX (add a new thing to `ITEMS` there). `js/table.js` Markdown tables edited cell by cell. `js/md.js` Markdown to HTML and to and from LaTeX.
  `js/tex.js` compiling and the page preview. `js/bibtex-worker.js` BibTeX. `js/store.js` IndexedDB first, then sync. `js/cloud.js` the server calls.
- `schema.sql` is the server side, in the same Supabase project as life. Everything needs a token, which a device gets for the "It's me" phrase (life's `check_pass`). Anyone without it is sent to boping.li.
- LaTeX runs in the browser: `tex/` holds the engine (TeXyoN, a XeTeX build), about 4,800 TeX files (`pack.tar.gz`) and BibTeX. A package that isn't
  in the pack is fetched from `bundles.texyon.org`, a copy of TeX Live. LuaLaTeX, biber and shell escape (minted) don't work.
- `vendor/` and `tex/` are built by `tools/note`: `npm install && npm run build` there for the JavaScript and engines, `build_pack.py` for the TeX files.

Test by serving this folder (`python3 -m http.server`). Nothing opens without the phrase, so tests answer `**/rest/v1/rpc/*` themselves.

Third-party licences: `THIRD_PARTY_NOTICES.md`.
