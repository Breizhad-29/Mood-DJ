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
  const ctx = { chrome: fakeChrome(store), console, setTimeout, clearTimeout, URL, URLSearchParams, TextEncoder, atob, btoa, fetch: o.fetch || (async () => { throw new Error('pas de réseau dans les tests'); }) };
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

// Le fondu enchaîné de yt-bridge.js, isolé : un faux lecteur intégré à qui l'on fait dire ce qu'on veut.
// c.say(évènement, info) : un message du second lecteur ; c.tick(ms) : le suivi avance ; c.sent : les commandes envoyées.
// 2.48.1 : o.navigator, le navigator de la page (a-t-elle reçu un clic ?) ; o.policy, ce que la règle de l'iframe
// répond pour « autoplay » ; o.hidden, l'onglet caché.
function loadCrossfade(o) {
  const opt = o || {};
  const src = fs.readFileSync(path.join(DIR, 'yt-bridge.js'), 'utf8');
  const i = src.indexOf('  const X = { frame: null');
  const j = src.indexOf('  // -------------------------------------------------- voix, jingles, fond');
  if (!(i > 0 && j > i)) throw new Error('repères du fondu enchaîné introuvables');
  const ctx = { logs: [], now: 1e12, sent: [], onMessage: null, ticks: [], main: { paused: false, playbackRate: 1, currentTime: 100 } };
  const el = () => {
    const e = { style: {}, setAttribute() {}, addEventListener() {}, append() {}, remove() {}, contentWindow: { postMessage: (m) => ctx.sent.push(JSON.parse(m)) } };
    if (typeof opt.policy === 'boolean') e.featurePolicy = { allowsFeature: (f) => (f === 'autoplay' ? opt.policy : true) };
    return e;
  };
  const sandbox = {
    Date: { now: () => ctx.now }, Math, JSON, Number, Object, encodeURIComponent,
    window: { addEventListener: (t, fn) => { if (t === 'message') ctx.onMessage = fn; } },
    document: { createElement: el, body: { appendChild() {} }, hidden: !!opt.hidden }, location: { origin: 'https://music.youtube.com' },
    setInterval: (fn) => { ctx.ticks.push(fn); return ctx.ticks.length; }, clearInterval: () => {},
    blog: (msg, data) => ctx.logs.push({ msg, data }), player: () => ({ getCurrentTime: () => ctx.main.currentTime, getVideoData: () => ({ title: 'Titre' }), classList: { contains: () => false } }),
    videoEl: () => ctx.main, currentId: () => ctx.vid, A: { volFallback: { base: null } }, currentGain: () => 1, fadeTo: () => {}
  };
  if (opt.navigator) sandbox.navigator = opt.navigator;
  vm.createContext(sandbox);
  vm.runInContext('(function () {\n' + src.slice(i, j) + '\n  this.api = { X, xfadePrep, xfadeGo, xSync, xfadeDrop };\n}).call(this);', sandbox);
  ctx.api = sandbox.api;
  ctx.say = (event, info) => ctx.onMessage({ source: ctx.api.X.frame.contentWindow, data: JSON.stringify({ event, info }) });
  ctx.tick = (ms) => { ctx.now += ms || 350; ctx.api.xSync(); };
  return ctx;
}

module.exports = { DIR, loadBackground, loadPanel, loadCrossfade, FAKE_DOM, contentSlice, contentFiles, core: () => require(path.join(DIR, 'core.js')) };
