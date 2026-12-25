'use strict';
// 2.66.0 : avec une clé gratuite, Mood DJ n'est qu'une démonstration, volontairement bridée pour ménager la clé (Luc).
// L'accueil le dit dès le départ ; plus rien ne s'allume d'office quand une clé arrive : un message propose ce qui
// débride (voix Gemini et duo pour une première clé Gemini, puissance Normale pour une clé payante en Économe).
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { loadPanel, FAKE_DOM } = require('./helpers');

const J = (x) => JSON.parse(JSON.stringify(x));
const TEXT = 'var __text = (x) => !x ? "" : x.text !== undefined ? x.text : Array.isArray(x) ? x.map(__text).join(" ") : (x.kids || []).map(__text).join(" ");';

function panel(lang) {
  const p = loadPanel();
  p.run(FAKE_DOM);
  p.run("settings.uiLang = '" + (lang || 'fr') + "'; hasKey = false; hasClaude = false; hasGemini = false; hasGemini1 = false; hasGemini2 = false; session = null;"
    + "panelEl = document.createElement('div'); rootEl = document.createElement('div');"
    + "launchEl = document.createElement('button'); toastEl = document.createElement('div');"
    + "placePanel = () => {}; updateLive = () => {}; editingField = () => false; hintsToTips = () => 0;"
    + "var __toasts = []; toast = (m, a) => { __toasts.push({ m: String(m), a }); };");
  p.run(TEXT);
  return p;
}

// 2.72.0 : l'assistant de premier lancement remplace l'accueil en texte ; sa dernière question le dit toujours.
test('l’assistant de premier lancement dit « Une démonstration, volontairement bridée », en français et en anglais', () => {
  const p = panel();
  p.run('wiz = null; wizState().step = 2;');
  const fr = p.run('__text(welcomeView())');
  assert.match(fr, /Une démonstration, volontairement bridée/);
  assert.match(fr, /textes courts, voix de l’ordinateur, sans duo/);
  assert.match(fr, /Une clé payante \(Claude, ou Gemini avec facturation\) débride tout/);
  assert.match(fr, /Une clé Gemini gratuite/);
  const q = panel('en');
  q.run('wiz = null; wizState().step = 2;');
  const en = q.run('__text(welcomeView())');
  assert.match(en, /A demo, held back on purpose/);
  assert.match(en, /A paid key \(Claude, or Gemini with billing\) unlocks everything/);
});

test('clé payante en puissance Économe : la puissance Normale est proposée, une seule fois', () => {
  const p = panel();
  p.run("Object.assign(settings, { aiPower: 'eco', powerOffered: false, voiceEngine: 'gemini', voiceChosen: true }); hasClaude = true;");
  p.run("offerAfterKey({ paid: 'claude' });");
  assert.equal(p.run('settings.aiPower'), 'eco', 'rien ne change sans le bouton');
  assert.equal(p.run('__toasts.length'), 1);
  assert.match(p.run('__toasts[0].m'), /volontairement bridé, en puissance Économe/);
  assert.equal(p.run('__toasts[0].a.label'), 'Passer en Normale');
  p.run('__toasts[0].a.fn();');
  assert.equal(p.run('settings.aiPower'), 'normal');
  // Déjà proposé : plus de message, même en revenant en Économe.
  p.run("settings.aiPower = 'eco'; __toasts = []; offerAfterKey({ paid: 'gemini' }); offerOnLoad();");
  assert.equal(p.run('__toasts.length'), 0);
});

test('hors Économe, une clé payante ne déclenche rien', () => {
  const p = panel();
  p.run("Object.assign(settings, { aiPower: 'normal', powerOffered: false }); offerAfterKey({ paid: 'claude' });");
  p.run("Object.assign(settings, { aiPower: 'max' }); offerAfterKey({ paid: 'gemini' });");
  assert.equal(p.run('__toasts.length'), 0);
  assert.equal(p.run('settings.powerOffered'), false);
});

test('clé Gemini payante en premier, en Économe : un seul message, « Tout débrider »', () => {
  const p = panel();
  p.run("Object.assign(settings, { aiPower: 'eco', powerOffered: false, voiceEngine: 'systeme', voiceChosen: false, voiceOffered: false }); hasGemini = true; hasGemini2 = true;");
  p.run("offerAfterKey({ firstGemini: true, paid: 'gemini' });");
  assert.equal(p.run('__toasts.length'), 1);
  assert.match(p.run('__toasts[0].m'), /puissance Économe et voix de l’ordinateur, sans duo/);
  assert.equal(p.run('__toasts[0].a.label'), 'Tout débrider');
  assert.deepEqual(J(p.run('[settings.aiPower, settings.voiceEngine]')), ['eco', 'systeme']);
  p.run('__toasts[0].a.fn();');
  assert.deepEqual(J(p.run('[settings.aiPower, settings.voiceEngine, settings.voiceChosen]')), ['normal', 'gemini', true]);
});

test('clé Gemini gratuite : le message parle de ménager la clé ; payante seule : de la facture', () => {
  const p = panel();
  p.run("Object.assign(settings, { aiPower: 'eco', voiceEngine: 'systeme', voiceChosen: false }); hasGemini = true; hasGemini1 = true; offerAfterKey({ firstGemini: true });");
  assert.match(p.run('__toasts[0].m'), /pour ménager une clé gratuite/);
  assert.equal(p.run('settings.aiPower'), 'eco', 'une clé gratuite ne débride pas la puissance');
  const q = panel();
  q.run("Object.assign(settings, { aiPower: 'normal', voiceEngine: 'systeme', voiceChosen: false }); hasGemini = true; hasGemini2 = true; offerAfterKey({ firstGemini: true, paid: 'gemini' });");
  assert.match(q.run('__toasts[0].m'), /facturée par Google/);
});

test('au chargement : clés saisies sans onglet YouTube Music, la proposition arrive quand même', () => {
  const p = panel();
  p.run("Object.assign(settings, { aiPower: 'eco', powerOffered: false, voiceEngine: 'systeme', voiceChosen: false, voiceOffered: false }); hasClaude = true; hasGemini = true; hasGemini1 = true;");
  assert.equal(p.run('offerOnLoad()'), true);
  assert.equal(p.run('__toasts[0].a.label'), 'Tout débrider');
  assert.equal(p.run('offerOnLoad()'), false, 'une seule fois');
});

test('onglet YouTube Music caché (page des clés ouverte) : la proposition attend le retour sur l’onglet (2.66.1)', () => {
  const p = panel();
  p.run("Object.assign(settings, { aiPower: 'eco', powerOffered: false, voiceEngine: 'systeme', voiceChosen: false, voiceOffered: false }); document.hidden = true;");
  p.run("hasGemini = true; hasGemini1 = true; offerAfterKey({ firstGemini: true }); hasClaude = true; offerAfterKey({ paid: 'claude' });");
  assert.equal(p.run('__toasts.length'), 0, 'rien sur un onglet caché');
  assert.deepEqual(J(p.run('[settings.voiceOffered, settings.powerOffered]')), [false, false], 'pas encore compté comme proposé');
  assert.deepEqual(J(p.run('pendingOffer')), { firstGemini: true, paid: 'claude' }, 'les deux clés réunies');
  // Les minuteries du panneau de test ne tournent pas : celle-ci part tout de suite.
  p.run('var __later = []; setTimeout = (f) => { __later.push(f); return 0; }; document.hidden = false; offerWhenVisible(); __later.forEach((f) => f());');
  assert.equal(p.run('__toasts.length'), 1);
  assert.equal(p.run('__toasts[0].a.label'), 'Tout débrider');
  assert.deepEqual(J(p.run('[settings.voiceOffered, settings.powerOffered, pendingOffer]')), [true, true, null]);
});

test('page des clés : après l’enregistrement, elle dit de retourner sur l’onglet YouTube Music', () => {
  const src = fs.readFileSync(path.join(__dirname, '..', 'mood-dj', 'options.js'), 'utf8');
  const fn = src.slice(src.indexOf('function savedNote'), src.indexOf('\n}\n', src.indexOf('function savedNote')) + 3);
  const savedNote = new Function(fn + '; return savedNote;')();
  assert.match(savedNote('apiKey', { settings: { aiPower: 'eco' } }), /proposera la puissance Normale/);
  assert.match(savedNote('apiKey', {}), /proposera la puissance Normale/, 'Mood DJ pas encore lancé : installation neuve');
  assert.equal(savedNote('apiKey', { settings: { aiPower: 'normal' } }), 'Clé enregistrée.');
  assert.match(savedNote('geminiKey', { settings: { aiPower: 'eco', voiceEngine: 'systeme' } }), /proposera les voix Gemini/);
  assert.equal(savedNote('geminiKey', { geminiKey2: 'x', settings: { voiceEngine: 'systeme' } }), 'Clé enregistrée.', 'pas la première clé Gemini');
  assert.match(savedNote('geminiKey2', { settings: { aiPower: 'eco', voiceEngine: 'systeme' } }), /tout débrider/);
  assert.equal(savedNote('lastfmKey', { settings: { aiPower: 'eco' } }), 'Clé enregistrée.');
});

test('la page des clés le dit aussi, et ses plafonds suivent la puissance', () => {
  const html = fs.readFileSync(path.join(__dirname, '..', 'mood-dj', 'options.html'), 'utf8');
  assert.match(html, /<section class="card note" id="demo">/);
  assert.match(html, /n'est qu'une démonstration : il démarre volontairement bridé/);
  assert.match(html, /40 textes et 60 voix en puissance Économe, 150 et 150 en Normale, 300 et 300 en Pleine puissance/);
  assert.doesNotMatch(html, /refuse plus de 150 appels par heure/);
});
