// Everything note/js uses from npm, bundled into note/vendor/lib.js by build_vendor.mjs.
export { EditorState, EditorSelection, StateField, StateEffect, Compartment, Prec, RangeSetBuilder, Annotation, Transaction } from '@codemirror/state';
export { EditorView, ViewPlugin, Decoration, WidgetType, keymap, drawSelection, dropCursor, highlightActiveLine, highlightActiveLineGutter, highlightSpecialChars, lineNumbers, placeholder, rectangularSelection } from '@codemirror/view';
export { defaultKeymap, history, historyKeymap, indentWithTab, undo, redo } from '@codemirror/commands';
export { HighlightStyle, LanguageDescription, StreamLanguage, LanguageSupport, bracketMatching, ensureSyntaxTree, foldGutter, foldKeymap, foldService, indentUnit, syntaxHighlighting, syntaxTree } from '@codemirror/language';
export { search, searchKeymap, highlightSelectionMatches, openSearchPanel } from '@codemirror/search';
export { autocompletion, closeBrackets, closeBracketsKeymap, completionKeymap, snippet, snippetCompletion, startCompletion } from '@codemirror/autocomplete';
export { setDiagnostics, lintGutter } from '@codemirror/lint';
export { markdown, markdownLanguage, markdownKeymap } from '@codemirror/lang-markdown';
export { tags, styleTags, highlightCode, classHighlighter, tagHighlighter } from '@lezer/highlight';
export { default as katex } from 'katex';
export { default as markdownit } from 'markdown-it';
export { default as mdFootnote } from 'markdown-it-footnote';
export { default as mdMark } from 'markdown-it-mark';
export { zipSync, strToU8 } from 'fflate';

import { LanguageDescription, LanguageSupport, StreamLanguage } from '@codemirror/language';
import { javascript } from '@codemirror/lang-javascript';
import { python } from '@codemirror/lang-python';
import { cpp } from '@codemirror/lang-cpp';
import { java } from '@codemirror/lang-java';
import { html } from '@codemirror/lang-html';
import { css } from '@codemirror/lang-css';
import { json } from '@codemirror/lang-json';
import { rust } from '@codemirror/lang-rust';
import { sql } from '@codemirror/lang-sql';
import { stex } from '@codemirror/legacy-modes/mode/stex';
import { shell } from '@codemirror/legacy-modes/mode/shell';
import { verilog } from '@codemirror/legacy-modes/mode/verilog';
import { vhdl } from '@codemirror/legacy-modes/mode/vhdl';
import { octave } from '@codemirror/legacy-modes/mode/octave';
import { gas } from '@codemirror/legacy-modes/mode/gas';

const old = mode => new LanguageSupport(StreamLanguage.define(mode));
export const latexLanguage = StreamLanguage.define(stex);
// the languages a ``` block can name
export const codeLanguages = [
  ['JavaScript', ['js', 'jsx', 'ts', 'typescript', 'tsx'], javascript({ jsx: true, typescript: true })],
  ['Python', ['py'], python()], ['C++', ['c', 'cpp', 'h', 'hpp', 'arduino'], cpp()], ['Java', [], java()],
  ['HTML', ['xml', 'svg'], html()], ['CSS', [], css()], ['JSON', [], json()], ['Rust', ['rs'], rust()], ['SQL', [], sql()],
  ['LaTeX', ['tex'], new LanguageSupport(latexLanguage)], ['Shell', ['sh', 'bash', 'zsh', 'console'], old(shell)],
  ['Verilog', ['v', 'sv', 'systemverilog'], old(verilog)], ['VHDL', [], old(vhdl)], ['MATLAB', ['octave', 'm'], old(octave)],
  ['Assembly', ['asm', 'arm', 's'], old(gas)]
].map(([name, alias, support]) => LanguageDescription.of({ name, alias: alias.concat(name.toLowerCase()), support }));
