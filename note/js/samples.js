/* samples.js: what a browser with no notes starts with. They go away when you sign in, unless edited. */
export const WELCOME = `Write here and it looks finished as you go. Press **Insert**, or type / on a new line, to add anything you see on this page.

- [x] Open the notebook
- [ ] Tick a box
- [ ] Follow a link to another note: [[RC low-pass filter]]

> [!tip] Tables are for typing in
> Click a cell and write. Tab moves on, and the + at the edges adds rows and columns.

| Part | Value | Why |
| --- | --- | --- |
| R | 1 kΩ | Sets the corner with C |
| C | 100 nF | ==Film, not ceramic== |

## Math and code

It works in a line, like $V_{out} = \\frac{V_{in}}{\\sqrt{1 + (\\omega RC)^2}}$, or on its own:

$$
H(j\\omega) = \\frac{1}{1 + j\\omega RC}
$$

\`\`\`python
fc = 1 / (2 * 3.14159 * 1e3 * 100e-9)  # about 1.6 kHz
\`\`\`

## When a note needs to be a document

Press **LaTeX** at the top. The note becomes a real LaTeX file with its typeset pages beside it, and Insert writes LaTeX from then on. **Markdown** turns it back.
`;

export const SAMPLE_TEX = `\\documentclass[11pt]{article}
\\usepackage[margin=1in]{geometry}
\\usepackage{amsmath, amssymb, siunitx}
\\usepackage[american]{circuitikz}
\\usepackage{pgfplots}
\\pgfplotsset{compat=1.18}
\\usepackage[hidelinks]{hyperref}

\\title{RC low-pass filter}
\\author{Boping Li}
\\date{\\today}

\\begin{document}
\\maketitle

\\section{Circuit}
A resistor and a capacitor pass slow signals and hold back fast ones~\\cite{horowitz}.

\\begin{center}
\\begin{circuitikz}
  \\draw (0,0) to[sV, l=$V_{in}$] (0,2.4)
    to[R, l=\\qty{1}{\\kilo\\ohm}] (3.4,2.4)
    to[C, l=\\qty{100}{\\nano\\farad}] (3.4,0) -- (0,0);
  \\draw (3.4,2.4) to[short, -o] (4.8,2.4) node[right] {$V_{out}$};
\\end{circuitikz}
\\end{center}

\\section{Response}
\\begin{equation}\\label{eq:gain}
  \\left| H(j\\omega) \\right| = \\frac{1}{\\sqrt{1 + (\\omega R C)^2}},
  \\qquad f_c = \\frac{1}{2\\pi R C} \\approx \\qty{1.6}{\\kilo\\hertz}
\\end{equation}

Equation~\\eqref{eq:gain} falls by \\qty{20}{\\decibel} per decade above $f_c$.

\\begin{center}
\\begin{tikzpicture}
  \\begin{semilogxaxis}[width=11cm, height=5.5cm, grid=major,
      xlabel={Frequency (Hz)}, ylabel={Gain (dB)}, domain=10:1e6, samples=80]
    \\addplot[thick, blue] {-10*log10(1 + (x/1591.5)^2)};
  \\end{semilogxaxis}
\\end{tikzpicture}
\\end{center}

\\bibliographystyle{plain}
\\bibliography{refs}

\\end{document}
`;

export const SAMPLE_BIB = `@book{horowitz,
  author    = {Paul Horowitz and Winfield Hill},
  title     = {The Art of Electronics},
  edition   = {3rd},
  publisher = {Cambridge University Press},
  year      = {2015}
}
`;
