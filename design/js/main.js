/* main.js: start design.boping.li. The owner (passphrase saved on this device) gets the editor;
   everyone else gets the boards Boping chose to show, read-only. */
import {boot, hooks} from './store.js';
import './stage.js';
import {initUI} from './ui.js';
import {thumb} from './export.js';

hooks.thumb = thumb;
let pass = '';
try { pass = localStorage.getItem('design.pass') || ''; } catch (e) { /* storage blocked */ }
initUI();
document.body.dataset.mode = pass ? 'owner' : 'visitor';
boot(pass);
