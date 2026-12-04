'use strict';
// Télécommande (popup.html) en anglais : le titre et l'artiste sont des données, pas des textes de l'interface.
// i18n-page.js repasse par tr() chaque texte mis dans la page, et « Soirée », « Fête », « Route », « Sport » et
// « Aucun » sont des clés du dictionnaire : une chanson « Soirée » s'affichait « Evening party », un artiste « Fête »
// « Party ». popup.js marque maintenant l'élément qui porte une donnée (data-raw) et i18n-page.js le laisse tel quel ;
// les replis (« Rien en lecture », « Ensuite : », le statut) restent traduits. En français, rien ne change.
// L'ambiance (troisième ligne, quand il n'y a pas de titre à suivre) est une donnée elle aussi : le panneau l'envoie
// déjà dans la langue de l'interface (remoteState, plainLabelUi). Repassée par tr(), « Rock · route » restait en
// français, « Tous styles · soirée » devenait « All styles · soirée », et une ambiance écrite par l'auditeur,
// « Soirée », devenait « Evening party ».
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { DIR, loadPanel } = require('./helpers');

// La vraie page (son HTML et ses scripts, dans l'ordre) dans un petit DOM : juste ce dont popup.js et i18n-page.js se
// servent. Les modifications sont livrées au MutationObserver comme dans Chromium : écrire textContent remplace le
// nœud de texte, même par un texte identique, et tout est livré d'un coup une fois le script en cours terminé.
function loadPage(file, lang) {
  const observers = [];
  let scheduled = false;
  const deliver = () => {
    scheduled = false;
    for (const o of observers) { const list = o.queue.splice(0); if (list.length) o.fn(list); }
  };
  const record = (type, target, more) => {
    for (const o of observers) {
      if (!o.opts[type]) continue;
      if (type === 'attributes' && o.opts.attributeFilter && !o.opts.attributeFilter.includes(more.attributeName)) continue;
      o.queue.push(Object.assign({ type, target, addedNodes: [], removedNodes: [] }, more));
    }
    if (!scheduled) { scheduled = true; queueMicrotask(deliver); }
  };
  class Text {
    constructor(value) { this.nodeType = 3; this.value = String(value); this.parentNode = null; }
    get nodeValue() { return this.value; }
    set nodeValue(v) { this.value = String(v); record('characterData', this); }
    get textContent() { return this.value; }
    get parentElement() { return this.parentNode; }
  }
  class Element {
    constructor(tag) {
      this.nodeType = 1; this.tagName = tag.toUpperCase(); this.attrs = new Map(); this.childNodes = []; this.parentNode = null; this.style = {};
      this.dataset = new Proxy({}, { get: (t, k) => (this.attrs.has('data-' + k) ? this.attrs.get('data-' + k) : undefined), set: (t, k, v) => { this.setAttribute('data-' + k, v); return true; } });
    }
    get parentElement() { return this.parentNode; }
    get id() { return this.getAttribute('id') || ''; }
    get hidden() { return this.attrs.has('hidden'); }
    set hidden(v) { this.toggleAttribute('hidden', !!v); }
    getAttribute(k) { return this.attrs.has(k) ? this.attrs.get(k) : null; }
    hasAttribute(k) { return this.attrs.has(k); }
    setAttribute(k, v) { this.attrs.set(k, String(v)); record('attributes', this, { attributeName: k }); }
    removeAttribute(k) { if (this.attrs.delete(k)) record('attributes', this, { attributeName: k }); }
    toggleAttribute(k, force) {
      const on = force === undefined ? !this.attrs.has(k) : !!force;
      if (!on) this.removeAttribute(k); else if (!this.attrs.has(k)) this.setAttribute(k, '');
      return on;
    }
    add(node) { node.parentNode = this; this.childNodes.push(node); return node; }
    replaceAll(list) {
      const removed = this.childNodes;
      for (const c of removed) c.parentNode = null;
      this.childNodes = [];
      for (const c of list) this.add(c);
      if (removed.length || list.length) record('childList', this, { addedNodes: list, removedNodes: removed });
    }
    get textContent() { return this.childNodes.map((c) => c.textContent).join(''); }
    set textContent(v) { const s = v === null || v === undefined ? '' : String(v); this.replaceAll(s ? [new Text(s)] : []); }
    set innerHTML(v) { this.replaceAll([]); } // les icônes : pas de texte
    find(keep) { for (const c of this.childNodes) { if (c.nodeType !== 1) continue; if (keep(c)) return c; const d = c.find(keep); if (d) return d; } return null; }
    querySelector(sel) { return this.find((el) => el.tagName === sel.toUpperCase()); }
    closest(sel) {
      const m = /^\[([\w-]+)\]$/.exec(sel);
      if (!m) throw new Error('sélecteur non prévu dans ce faux DOM : ' + sel);
      for (let el = this; el; el = el.parentNode) if (el.attrs.has(m[1])) return el;
      return null;
    }
    addEventListener() {}
  }

  const html = fs.readFileSync(path.join(DIR, file), 'utf8');
  const body = new Element('body');
  let cur = body;
  for (const m of /<body>([\s\S]*)<\/body>/.exec(html)[1].matchAll(/<(\/?)([a-z0-9]+)((?:\s+[\w-]+(?:="[^"]*")?)*)\s*>|([^<]+)/g)) {
    if (m[4] !== undefined) cur.add(new Text(m[4]));
    else if (m[1]) cur = cur.parentNode;
    else {
      const el = cur.add(new Element(m[2]));
      for (const a of m[3].matchAll(/([\w-]+)(?:="([^"]*)")?/g)) el.attrs.set(a[1], a[2] || '');
      if (!['img', 'input', 'br'].includes(m[2])) cur = el;
    }
  }
  assert.equal(cur, body, file + ' : balises mal refermées, ou HTML que ce faux DOM ne sait pas lire');

  let ready;
  const settings = new Promise((resolve) => { ready = () => resolve({ settings: { uiLang: lang } }); });
  const page = { state: null };
  const document = { readyState: 'complete', title: /<title>([^<]*)<\/title>/.exec(html)[1], documentElement: new Element('html'), body, addEventListener() {}, getElementById: (id) => body.find((el) => el.id === id) };
  const ctx = {
    console, document, navigator: { language: 'fr-FR' }, setInterval: () => 0, setTimeout,
    MutationObserver: class { constructor(fn) { this.fn = fn; this.queue = []; } observe(target, opts) { this.opts = opts; observers.push(this); } },
    chrome: {
      storage: { local: { get: () => settings } },
      i18n: { getUILanguage: () => 'fr' },
      tabs: { query: async () => [{ id: 1, windowId: 1, audible: true }], sendMessage: async () => page.state }
    }
  };
  ctx.window = ctx;
  vm.createContext(ctx);
  for (const m of html.matchAll(/<script src="([^"]+)"><\/script>/g)) vm.runInContext(fs.readFileSync(path.join(DIR, m[1]), 'utf8'), ctx, { filename: m[1] });

  const settle = () => new Promise((resolve) => setImmediate(resolve));
  // La langue est lue dans les réglages : tant qu'ils ne sont pas arrivés, la page reste en français.
  page.translate = async () => { ready(); await settle(); };
  // Ce que renvoie l'onglet YouTube Music (remoteState), puis un rafraîchissement de la télécommande.
  page.show = async (state) => { page.state = state; await vm.runInContext('refresh()', ctx); await settle(); };
  page.el = (id) => document.getElementById(id);
  page.text = (id) => page.el(id).textContent;
  page.tr = (s) => ctx.mdjTr(s);
  page.lines = () => ['status', 'title', 'artist', 'next'].map(page.text);
  return page;
}
async function remote(lang) {
  const page = loadPage('popup.html', lang);
  await page.translate();
  return page;
}

// L'onglet YouTube Music : le vrai panneau, dans la langue donnée, avec un style ajouté (« Soirée ») et une émission
// en cours. Renvoie ambiance(sel) : pour cette ambiance, ce que remoteState() répond à la télécommande (copié, comme
// le fait chrome.tabs.sendMessage) et le libellé français de plainLabel(), celui qui est enregistré et dit à l'antenne.
function tab(lang) {
  const p = loadPanel();
  // 2.55 : la description n'est reprise (libellés compris) qu'avec une clé d'IA.
  p.run(`settings.uiLang = '${lang}'; hasKey = true;
    customStyles = [{ id: 'u-soiree', label: 'Soirée', subs: [['fete', 'Fête']], kit: 'pop', tracks: [] }];
    applyStyleSet();
    var __ambiance = (x) => {
      const s = Object.assign(clone(DEFAULT_SEL), { style: 'rock', sub: 'all', moment: 'route', prompt: '', source: 'all' }, x);
      session = { id: 's1', status: 'playing', mode: 'continu', sel: s.source === 'auto' ? autoSnap(s) : s, current: null, queue: [] };
      return JSON.stringify({ state: remoteState(), plain: plainLabel(session.sel) });
    };`);
  return (x) => JSON.parse(p.run('__ambiance(' + JSON.stringify(x || {}) + ')'));
}

const playing = (title, artist, next, more) => Object.assign({ videoId: '', title, artist, time: 10, duration: 200, paused: false, volume: 80, liked: false, ad: false,
  session: { status: 'playing', label: 'Rock · route', mode: 'continu', next: next || '' } }, more || {});
const WORDS = [['Soirée', 'Evening party'], ['Fête', 'Party'], ['Route', 'Road trip'], ['Sport', 'Workout'], ['Aucun', 'None']];

test('en anglais, un titre et un artiste égaux à une clé du dictionnaire s’affichent tels quels', async () => {
  const en = await remote('en');
  const fr = await remote('fr');
  for (const [word, english] of WORDS) {
    // Le défaut : seule, cette chaîne est une clé du dictionnaire, et un texte de l'interface serait traduit.
    assert.equal(en.tr(word), english);
    for (const p of [en, fr]) {
      await p.show(playing(word, word));
      assert.equal(p.text('title'), word);
      assert.equal(p.text('artist'), word);
    }
  }
  await en.show(playing('Soirée', 'Fête', 'Route · Sport'));
  assert.deepEqual(en.lines(), ['DJ running', 'Soirée', 'Fête', 'Next: Route · Sport']);
  await fr.show(playing('Soirée', 'Fête', 'Route · Sport'));
  assert.deepEqual(fr.lines(), ['DJ en cours', 'Soirée', 'Fête', 'Ensuite : Route · Sport']);
});

test('une donnée qui contient un texte de l’interface n’est pas traduite par morceaux, « Ensuite : » l’est', async () => {
  const en = await remote('en');
  const fr = await remote('fr');
  // Une chanson nommée comme un repli, un artiste comme un statut, et une suite qui reprend « Ensuite : ».
  const state = playing('Rien en lecture', 'Sans Mood DJ', 'Ensuite : Aucun · Rien en lecture');
  await en.show(state);
  assert.deepEqual(en.lines(), ['DJ running', 'Rien en lecture', 'Sans Mood DJ', 'Next: Ensuite : Aucun · Rien en lecture']);
  await fr.show(state);
  assert.deepEqual(fr.lines(), ['DJ en cours', 'Rien en lecture', 'Sans Mood DJ', 'Ensuite : Ensuite : Aucun · Rien en lecture']);
  // Le rafraîchissement suivant (toutes les 700 ms) ne change rien.
  await en.show(state);
  assert.deepEqual(en.lines(), ['DJ running', 'Rien en lecture', 'Sans Mood DJ', 'Next: Ensuite : Aucun · Rien en lecture']);
});

test('les replis et le reste de l’interface restent traduits', async () => {
  const en = await remote('en');
  const fr = await remote('fr');
  // Rien en lecture, sans émission.
  const nothing = playing('', '', '', { paused: true, session: null });
  await en.show(nothing);
  assert.deepEqual(en.lines(), ['Without Mood DJ', 'Nothing playing', '', '']);
  await fr.show(nothing);
  assert.deepEqual(fr.lines(), ['Sans Mood DJ', 'Rien en lecture', '', '']);
  // Une donnée, puis le repli, puis de nouveau une donnée : la marque suit ce que l'élément contient.
  for (const [state, title] of [[playing('Rien en lecture', 'Fête'), 'Rien en lecture'], [nothing, 'Nothing playing'], [playing('Aucun', ''), 'Aucun'], [nothing, 'Nothing playing']]) {
    await en.show(state);
    assert.equal(en.text('title'), title);
    assert.equal(en.el('title').hasAttribute('data-raw'), !!state.title);
    assert.equal(en.el('artist').hasAttribute('data-raw'), !!state.artist);
    // Sans titre à suivre, la troisième ligne est l'ambiance de l'émission : une donnée. Sans émission, rien.
    assert.equal(en.el('nextlabel').hasAttribute('data-raw'), !!state.session);
    assert.equal(en.el('nexttrack').hasAttribute('data-raw'), false);
  }
  // Les statuts, la publicité, les boutons et leurs noms accessibles.
  for (const [status, f, e] of [['preparing', 'Préparation…', 'Preparing…'], ['ending', 'Fin…', 'Ending…']]) {
    const state = playing('Soirée', 'Fête', '', { session: { status, label: 'Rock · route', mode: 'continu', next: '' } });
    await en.show(state);
    await fr.show(state);
    assert.deepEqual([fr.text('status'), en.text('status')], [f, e]);
  }
  await en.show(playing('Soirée', 'Fête', '', { ad: true, paused: true }));
  await fr.show(playing('Soirée', 'Fête', '', { ad: true, paused: true }));
  assert.deepEqual([fr.text('status'), en.text('status')], ['Publicité', 'Ad']);
  assert.deepEqual([fr.el('toggle').getAttribute('aria-label'), en.el('toggle').getAttribute('aria-label')], ['Lecture', 'Play']);
  assert.deepEqual([fr.text('panel'), en.text('panel')], ['Afficher le panneau', 'Show panel']);
  assert.deepEqual([fr.text('stop'), en.text('stop')], ['Arrêter Mood DJ', 'Stop Mood DJ']);
  assert.deepEqual([fr.el('nextbtn').getAttribute('aria-label'), en.el('nextbtn').getAttribute('aria-label')], ['Titre suivant', 'Next track']);
});

test('sans titre à suivre, l’ambiance s’affiche comme dans le panneau : dans la langue de l’interface, jamais retraduite', async () => {
  const en = await remote('en');
  const fr = await remote('fr');
  const tabEn = tab('en');
  const tabFr = tab('fr');
  // Le défaut : repassé par tr(), le libellé français reste en français ou n'est traduit qu'à moitié, et ce que
  // l'auditeur a écrit est traduit dès que c'est une clé du dictionnaire, ou que ça en contient une.
  assert.equal(en.tr('Rock · route'), 'Rock · route');
  assert.equal(en.tr('Tous styles · soirée'), 'All styles · soirée');
  assert.equal(en.tr('Soirée'), 'Evening party');
  assert.notEqual(en.tr('Rien en lecture, puis Tous styles · soirée'), 'Rien en lecture, puis Tous styles · soirée');
  // [ambiance, affichée en français, affichée en anglais]
  const CASES = [
    [{ style: 'rock', moment: 'route' }, 'Rock · route', 'Rock · road trip'],
    [{ style: 'all', moment: 'soiree' }, 'Tous styles · soirée', 'All styles · evening party'],
    [{ style: 'rock,jazz', sub: 'rock/hard', moment: 'fete' }, 'Rock (hard) et jazz · fête', 'Rock (Hard) and Jazz · party'],
    // Radio automatique : le format tient lieu de style.
    [{ source: 'auto', format: 'generaliste' }, 'Radio généraliste · route', 'General-interest radio · road trip'],
    [{ source: 'auto', format: 'rock', moment: 'sport' }, 'Radio rock · sport', 'Rock radio · workout'],
    // Ambiance décrite à la main : le texte de l'auditeur, dans les deux langues.
    [{ prompt: 'Soirée' }, 'Soirée', 'Soirée'],
    [{ prompt: '  Rien en lecture, puis Tous styles · soirée  ' }, 'Rien en lecture, puis Tous styles · soirée', 'Rien en lecture, puis Tous styles · soirée'],
    // Style ajouté « Soirée » et son sous-style « Fête » : des noms donnés par l'auditeur ; le moment, lui, est traduit.
    [{ style: 'u-soiree', sub: 'u-soiree/fete' }, 'Soirée fête · route', 'Soirée (Fête) · road trip'],
    [{ style: 'u-soiree', moment: 'soiree' }, 'Soirée · soirée', 'Soirée · evening party']
  ];
  for (const [sel, french, english] of CASES) {
    const e = tabEn(sel);
    const f = tabFr(sel);
    // En français, le panneau envoie le libellé de toujours (plainLabel), et la télécommande affiche la même ligne.
    assert.equal(f.plain, french);
    assert.equal(f.state.session.label, french);
    await fr.show(Object.assign(f.state, { title: 'Soirée', artist: 'Fête' }));
    assert.deepEqual(fr.lines(), ['DJ en cours', 'Soirée', 'Fête', french]);
    // En anglais, le libellé enregistré et dit à l'antenne reste français ; celui de la télécommande est en anglais.
    assert.equal(e.plain, french);
    await en.show(Object.assign(e.state, { title: 'Soirée', artist: 'Fête' }));
    assert.deepEqual(en.lines(), ['DJ running', 'Soirée', 'Fête', english]);
    // Le rafraîchissement suivant (toutes les 700 ms) ne change rien.
    await en.show(e.state);
    assert.equal(en.text('next'), english);
  }
  // Un titre arrive dans la file, puis elle se vide : « Ensuite : » est traduit, l'ambiance revient telle quelle.
  // La marque suit ce que chaque morceau de la ligne contient.
  const marks = (p) => ['nextlabel', 'nexttrack'].map((id) => p.el(id).hasAttribute('data-raw'));
  const amb = tabEn({ prompt: 'Soirée' }).state;
  const queued = Object.assign({}, amb, { session: Object.assign({}, amb.session, { next: 'Route · Sport' }) });
  for (const [state, line, m] of [[amb, 'Soirée', [true, false]], [queued, 'Next: Route · Sport', [false, true]], [amb, 'Soirée', [true, false]],
    [Object.assign({}, amb, { session: null }), '', [false, false]], [queued, 'Next: Route · Sport', [false, true]]]) {
    await en.show(state);
    assert.equal(en.text('next'), line);
    assert.deepEqual(marks(en), m);
  }
  const ambFr = tabFr({ prompt: 'Soirée' }).state;
  for (const [state, line] of [[ambFr, 'Soirée'], [Object.assign({}, ambFr, { session: Object.assign({}, ambFr.session, { next: 'Route · Sport' }) }), 'Ensuite : Route · Sport'], [ambFr, 'Soirée']]) {
    await fr.show(state);
    assert.equal(fr.text('next'), line);
  }
});

test('une donnée déjà affichée quand la traduction démarre reste telle quelle', async () => {
  // Les réglages (la langue) peuvent arriver après le premier affichage : toute la page est alors relue d'un coup.
  const en = loadPage('popup.html', 'en');
  await en.show(playing('Soirée', 'Fête', 'Rien en lecture · Aucun'));
  assert.deepEqual(en.lines(), ['DJ en cours', 'Soirée', 'Fête', 'Ensuite : Rien en lecture · Aucun']);
  await en.translate();
  assert.deepEqual(en.lines(), ['DJ running', 'Soirée', 'Fête', 'Next: Rien en lecture · Aucun']);
  assert.equal(en.text('panel'), 'Show panel');
  // De même pour l'ambiance, que le panneau a déjà envoyée dans la langue de l'interface.
  for (const label of ['Soirée', 'Rock · road trip', 'Rien en lecture']) {
    const late = loadPage('popup.html', 'en');
    await late.show(playing('Soirée', 'Fête', '', { session: { status: 'suspended', label, mode: 'continu', next: '' } }));
    assert.deepEqual(late.lines(), ['DJ en pause', 'Soirée', 'Fête', label]);
    await late.translate();
    assert.deepEqual(late.lines(), ['DJ paused', 'Soirée', 'Fête', label]);
  }
});
