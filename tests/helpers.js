// Mood DJ — outils communs aux tests (node --test tests/).
// background.js tourne dans un contexte vm avec un faux « chrome » : aucun appel réseau réel.
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const DIR = path.join(__dirname, '..', 'mood-dj');

function fakeChrome(store) {
  const deep = () => new Proxy(function () {}, { get: (t, k) => (k === 'then' ? undefined : k === 'id' ? 'test' : deep()), apply: () => deep() });
  const session = {};
  return new Proxy({}, {
    get: (t, k) => (k === 'storage'
      ? {
        local: { get: async () => store, set: async (o) => Object.assign(store, o) },
        session: { get: async (k2) => ({ [k2]: session[k2] }), set: async (o) => Object.assign(session, o) }
      }
      : deep())
  });
}

// Charge background.js. options.reply : texte renvoyé par la fausse IA ; options.fetch : faux fetch.
function loadBackground(options) {
  const o = options || {};
  const store = { settings: Object.assign({}, o.settings || {}) };
  if (o.apiKey) store.apiKey = o.apiKey;
  const ctx = { chrome: fakeChrome(store), console, setTimeout, clearTimeout, URL, URLSearchParams, TextEncoder, atob, btoa, AbortController, fetch: o.fetch || (async () => { throw new Error('pas de réseau dans les tests'); }) };
  vm.createContext(ctx);
  vm.runInContext(fs.readFileSync(path.join(DIR, 'background.js'), 'utf8'), ctx, { filename: 'background.js' });
  if (o.fakeText !== false) {
    ctx.__calls = [];
    ctx.__reply = o.reply || 'A: Bonsoir.\nB: Et voici la suite.';
    vm.runInContext("callText = async (body, model, opts) => { __calls.push({ body, model, opts }); return { content: [{ type: 'text', text: typeof __reply === 'function' ? __reply(body) : __reply }], stop_reason: 'end_turn', usage: __usage || {} }; }; var __usage = null;", ctx);
  }
  ctx.store = store;
  ctx.run = (code) => vm.runInContext(code, ctx);
  return ctx;
}

// Fichiers du panneau, dans l'ordre du manifest (ils partagent la même portée).
function contentFiles() {
  const m = JSON.parse(fs.readFileSync(path.join(DIR, 'manifest.json'), 'utf8'));
  const cs = m.content_scripts.find((c) => c.js.includes('content.js'));
  return cs.js;
}
// Extrait une suite de fonctions du panneau (entre deux repères) pour les tester seules.
function contentSlice(from, to) {
  const src = contentFiles().map((f) => fs.readFileSync(path.join(DIR, f), 'utf8')).join('\n');
  const i = src.indexOf(from);
  const j = src.indexOf(to, i);
  if (i < 0 || j < 0) throw new Error('repère introuvable dans le panneau : ' + from);
  return src.slice(i, j);
}

// Charge tout le panneau (fichiers du manifest, dans l'ordre) dans un faux navigateur : les fonctions et
// les variables des fichiers mdj-*.js partagent la même portée, comme dans la page. run(code) y exécute du code.
function loadPanel() {
  const deep = () => new Proxy(function () {}, { get: (t, k) => (k === 'then' ? undefined : k === Symbol.toPrimitive ? () => '' : deep()), apply: () => deep(), construct: () => deep() });
  const ctx = {
    console, URL, URLSearchParams, TextEncoder, TextDecoder, atob, btoa, Promise, Date, Math, JSON,
    setTimeout: () => 0, clearTimeout: () => {}, setInterval: () => 0, clearInterval: () => {},
    chrome: deep(), navigator: { language: 'fr-FR' }, location: { origin: 'https://music.youtube.com', href: 'https://music.youtube.com/' },
    document: { body: null, readyState: 'loading', addEventListener: () => {}, createElement: () => deep(), documentElement: deep(), hidden: false },
    speechSynthesis: deep(), SpeechSynthesisUtterance: function () {}, performance: { now: () => 0 }
  };
  ctx.window = ctx;
  ctx.addEventListener = () => {};
  ctx.postMessage = () => {};
  vm.createContext(ctx);
  for (const f of contentFiles()) vm.runInContext(fs.readFileSync(path.join(DIR, f), 'utf8'), ctx, { filename: f });
  ctx.run = (code) => vm.runInContext(code, ctx);
  // 2.44 : les équipes livrées sont décrites dans mdj-equipes.js. Raccourcis pour les tests écrits avant, qui
  // chargeaient « le duo » d'un coup : ses réglages (avec l'équipe et ses personnages), ses personnages, ses révisions.
  // 2.50 : les personnages ne sont plus livrés avec l'équipe. Ceux qu'elle avait (Camille et Arthur) sont ceux d'une
  // installation qui les a gardés : recopiés dans ses réglages (migrateCast). CAST_JEFF_LAETI : les mêmes, à l'antenne.
  ctx.run("var CAST_SAVED = LEGACY_CASTS.jefflaeti.map(castFromLegacy); var CAST_JEFF_LAETI = CAST_SAVED.map(castView);" +
    "var PRESET_JEFF_LAETI = Object.assign({}, teamPack('jefflaeti').settings, { team: 'jefflaeti', cast: CAST_SAVED });" +
    "var PRESET_REV = teamPack('jefflaeti').rev; var PRESET_OLD_PRINTS = teamPack('jefflaeti').oldPrints;");
  // 2.70.5 : les textes livrés de la 2.50 à la 2.70.4, pour les tests de mise à jour (avant, on les reconstituait à
  // partir des textes du moment).
  ctx.run('var V2704 = ' + fs.readFileSync(path.join(__dirname, 'fixtures', 'jefflaeti-2.70.4.json'), 'utf8') + ';');
  // 2.57 : la façon de jouer laissée à l'IA est tirée au hasard (une fois sur douze) : coupée par défaut, pour que les
  // tests écrits avant restent stables. Les tests de tests/creations-ia.test.js la remettent.
  ctx.run('var __madeCarte = madeCarte; madeCarte = () => false;');
  return ctx;
}

// Faux éléments à charger dans le panneau (p.run(FAKE_DOM)), assez complets pour dessiner un onglet entier, et de quoi
// lire ce que h() y dépose :
// __cls(racine, classe) et __tag(racine, balise) : les éléments ; __own(el) : le texte posé directement dans l'élément ;
// __chips(racine, titre) : les puces de la rubrique qui porte ce titre ; el.on.click() : le clic sur un bouton.
const FAKE_DOM = `
(() => {
  const node = (tag) => ({
    tag, attrs: {}, kids: [], style: {}, dataset: {}, on: {}, hidden: false, className: '',
    classList: { add() {}, remove() {}, toggle() {}, contains: () => false },
    setAttribute(k, v) { this.attrs[k] = String(v); }, getAttribute(k) { return k in this.attrs ? this.attrs[k] : null; },
    appendChild(n) { this.kids.push(n); return n; }, replaceChildren(...l) { this.kids = l; }, addEventListener(k, fn) { this.on[k] = fn; },
    get firstChild() { return this.kids[0] || null; }, get lastChild() { return this.kids[this.kids.length - 1] || null; }, get childNodes() { return this.kids; },
    set textContent(t) { this.kids = [{ text: String(t) }]; },
    querySelector: () => null, querySelectorAll: () => []
  });
  document.createElement = node;
  document.createElementNS = (ns, tag) => node(tag);
  document.createTextNode = (t) => ({ text: String(t) });
})();
var __walk = (x, keep, out) => { if (Array.isArray(x)) { for (const y of x) __walk(y, keep, out); return out; } if (!x || !x.kids) return out;
  if (keep(x)) out.push(x); for (const k of x.kids) __walk(k, keep, out); return out; };
var __cls = (x, c) => __walk(x, (el) => (' ' + el.className + ' ').includes(' ' + c + ' '), []);
var __tag = (x, t) => __walk(x, (el) => el.tag === t, []);
var __own = (el) => el.kids.filter((k) => k.text !== undefined).map((k) => k.text).join('');
var __chips = (x, title) => { const s = __cls(x, 'section').find((el) => el.kids[0] && el.kids[0].tag === 'h2' && __own(el.kids[0]) === title); return s ? __cls(s, 'chip').map(__own) : null; };
`;

module.exports = { DIR, loadBackground, loadPanel, FAKE_DOM, contentSlice, contentFiles, core: () => require(path.join(DIR, 'core.js')) };
