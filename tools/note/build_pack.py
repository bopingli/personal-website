#!/usr/bin/env python3
"""Build note/tex/pack.tar.gz: the TeX files that note.boping.li's LaTeX mode keeps in the browser.

It starts from the support pack inside the npm package @texyon/wasm (format, core classes, fonts)
and adds the packages listed below from a TeX Live tree, such as the unpacked Ubuntu texlive-* debs:

  python3 tools/note/build_pack.py BASE_PACK.tar.gz TEXMF_ROOT [TEXMF_ROOT ...]

TeX looks files up by bare name, so the pack is flat. A file already in the base pack always wins,
because the precompiled format expects that exact copy.
"""
import gzip, io, json, pathlib, re, sys, tarfile

OUT = pathlib.Path(__file__).resolve().parents[2] / "note/tex/pack.tar.gz"

# folders under tex/latex, tex/generic, tex/xelatex
PACKAGES = """
base graphics graphics-cfg graphics-def tools amsmath amscls amsfonts mathtools l3kernel l3packages l3backend
siunitx units physics cancel esint mhchem braket tensor nicematrix cases jknapltx
stmaryrd wasysym marvosym psnfss yhmath mathdots accents gensymb was systeme
xkeyval etoolbox pgf pgfplots circuitikz tikz-cd tikz-timing karnaugh-map bytefield tikzmark pgfopts standalone
chemfig simplekv chemgreek
fancyhdr titlesec titling parskip setspace float wrapfig caption cleveref natbib multirow makecell colortbl
csquotes microtype enumitem booktabs comment lipsum blindtext adjustbox collectbox ifoddpage varwidth needspace framed
mdframed zref soul ulem lastpage hyperref bookmark embedfile placeins pdfpages pdflscape eso-pic everypage
atbegshi import todonotes fancyvrb upquote listings listingsutf8 tcolorbox environ trimspaces tikzfill pdfcol
tabularray ninecolors xltabular ltablex ragged2e footmisc changepage sectsty tocloft tocbibind appendix abstract preprint
fontspec unicode-math lm babel babel-english polyglossia epstopdf-pkg xifthen ifmtarg xurl url relsize lineno
marginnote svn-prov algorithms algorithmicx algorithm2e algpseudocodex
beamer translator beamertheme-metropolis exam ieeetran koma-script memoir enumitem-zref
oberdiek auxhook bigintcalc bitset gettitlestring grfext hopatch hycolor infwarerr intcalc kvdefinekeys kvoptions kvsetkeys
letltxmacro ltxcmds pdfescape pdftexcmds refcount rerunfilecheck stringenc uniquecounter hologo catchfile etexcmds iftex
epsf xstring listofitems multido sttools fp siunitx pbox arydshln diagbox pict2e textpos moreverb verbatimbox
threeparttable threeparttablex datetime2 tracklang printlen numprint lettrine dirtytalk enotez subfig footnotehyper
physunits steinmetz silence totcount totpages cite xpatch forest elocalloc inlinedef pgfgantt pgfornament extsizes
dblfloatfix acro translations sidecap newfloat eqparbox
""".split()

FONT_TREES = """
tfm/public/amsfonts tfm/public/cm tfm/public/latex-fonts tfm/public/lm tfm/public/rsfs tfm/public/stmaryrd tfm/public/wasy
tfm/public/marvosym tfm/public/esint tfm/public/mathpazo tfm/public/yhmath tfm/adobe/times tfm/adobe/helvetic
tfm/adobe/courier tfm/adobe/palatino tfm/adobe/symbol tfm/adobe/zapfding
vf/adobe/times vf/adobe/helvetic vf/adobe/courier vf/adobe/palatino
type1/public/amsfonts type1/public/rsfs type1/public/stmaryrd type1/public/wasy-type1 type1/public/marvosym
type1/public/esint-type1 type1/public/mathpazo type1/public/fpl type1/public/yhmath
type1/urw/times type1/urw/helvetic type1/urw/courier type1/urw/palatino type1/urw/symbol type1/urw/zapfding
opentype/public/lm opentype/public/lm-math opentype/public/tex-gyre
enc/dvips/base enc/dvips/lm enc/dvips/tetex
""".split()

BIB = ["bibtex/bst/base", "bibtex/bst/ieeetran", "bibtex/bst/natbib"]

KEEP = {".sty", ".cls", ".def", ".tex", ".clo", ".cfg", ".fd", ".ltx", ".ldf", ".dict", ".lbx", ".cnf", ".bst",
        ".tfm", ".vf", ".pfb", ".enc", ".otf", ".code", ".trsl", ".sto", ".ini", ".pdf"}
# circuitikz ships every old version of itself, about 9 MB of them
SKIP = re.compile(r"circuitikz-[\d.]+-body\.tex|latexrelease\.sty")

# soul measures with this one font even though it never prints it
SINGLES = ["fonts/tfm/jknappen/ec/ectt1000.tfm"]


def classic_fonts():
    """The engine is XeTeX, where \\usepackage{times} and classes such as IEEEtran find no font called
    ptm and quietly fall back to Latin Modern. Point the old PostScript names at the TeX Gyre copies."""
    out = {}
    for old, new in {"ptm": "termes", "phv": "heros", "pcr": "cursor", "ppl": "pagella"}.items():
        lines = [f"\\ProvidesFile{{tu{old}.fd}}[2026/12/24 TeX Gyre {new} for {old}]", f"\\DeclareFontFamily{{TU}}{{{old}}}{{}}"]
        for series, up, it in (("m", "regular", "italic"), ("b", "bold", "bolditalic")):
            for shape, face, extra in (("n", up, ""), ("it", it, ""), ("sc", up, "+smcp;")):
                font = f'"[texgyre{new}-{face}]:mapping=tex-text;{extra}"'
                lines.append(f"\\DeclareFontShape{{TU}}{{{old}}}{{{series}}}{{{shape}}}{{<->{font}}}{{}}")
            lines.append(f"\\DeclareFontShape{{TU}}{{{old}}}{{{series}}}{{sl}}{{<->ssub*{old}/{series}/it}}{{}}")
        for shape in ("n", "it", "sl", "sc"):
            lines.append(f"\\DeclareFontShape{{TU}}{{{old}}}{{bx}}{{{shape}}}{{<->ssub*{old}/b/{shape}}}{{}}")
        out[f"tu{old}.fd"] = ("\n".join(lines) + "\n\\endinput\n").encode()
    return out


def main():
    base, roots = sys.argv[1], [pathlib.Path(r) for r in sys.argv[2:]]
    if not roots:
        raise SystemExit(__doc__)
    files = {}
    with tarfile.open(base) as t:
        for m in t:
            if m.isfile():
                files[m.name] = t.extractfile(m).read()
    manifest = json.loads(files.pop("manifest.json"))
    had, missing = len(files), []

    def take(folder):
        for f in sorted(folder.rglob("*")):
            if f.is_file() and not f.is_symlink() and f.suffix in KEEP and f.name not in files and not SKIP.match(f.name):
                files[f.name] = f.read_bytes()

    for p in PACKAGES:
        found = [d for r in roots for d in (r / "tex/latex" / p, r / "tex/xelatex" / p, r / "tex/generic" / p) if d.is_dir()]
        if not found:
            missing.append(p)
        for d in found:
            take(d)
    for p in ["fonts/" + f for f in FONT_TREES] + BIB:
        found = [r / p for r in roots if (r / p).is_dir()]
        if not found:
            missing.append(p)
        for d in found:
            take(d)

    for p in SINGLES:
        for r in roots:
            if (r / p).is_file():
                files[pathlib.Path(p).name] = (r / p).read_bytes()
    files.update(classic_fonts())

    manifest["files"] = {n: len(b) for n, b in sorted(files.items())}
    manifest["totalBytes"] = sum(manifest["files"].values())
    OUT.parent.mkdir(parents=True, exist_ok=True)
    raw = io.BytesIO()
    with tarfile.open(fileobj=raw, mode="w", format=tarfile.USTAR_FORMAT) as t:
        for name, data in [("manifest.json", json.dumps(manifest).encode())] + sorted(files.items()):
            info = tarfile.TarInfo(name)
            info.size = len(data)
            t.addfile(info, io.BytesIO(data))
    OUT.write_bytes(gzip.compress(raw.getvalue(), 9, mtime=0))
    print(f"{had} files from the base pack, {len(files) - had} added, "
          f"{manifest['totalBytes'] / 1e6:.0f} MB, {OUT.stat().st_size / 1e6:.1f} MB packed")
    if missing:
        print("not in this TeX Live tree:", " ".join(missing))


if __name__ == "__main__":
    main()
