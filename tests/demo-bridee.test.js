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

test('l’accueil finit sur « Une démonstration, volontairement bridée », en français et en anglais', () => {
  const p = panel();
  assert.equal(p.run('WELCOME.length'), 4);
  p.run('welcomeStep = 3;');
  const fr = p.run('__text(welcomeView())');
  assert.match(fr, /Une démonstration, volontairement bridée/);
  assert.match(fr, /n’est qu’une démonstration/);
  assert.match(fr, /puissance Économe/);
  assert.match(fr, /voix de l’ordinateur, sans duo/);
  assert.match(fr, /Avec une clé payante, Claude ou Gemini, débride tout/);
  assert.equal(p.run("__cls(welcomeView(), 'wlist')[0].kids.length"), 3, 'trois choses bridées, en liste');
  const q = panel('en');
  q.run('welcomeStep = 3;');
  const en = q.run('__text(welcomeView())');
  assert.match(en, /A demo, held back on purpose/);
  assert.match(en, /With a paid key, Claude or Gemini, unlock everything/);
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

test('la page des clés le dit aussi, et ses plafonds suivent la puissance', () => {
  const html = fs.readFileSync(path.join(__dirname, '..', 'mood-dj', 'options.html'), 'utf8');
  assert.match(html, /<section class="card note" id="demo">/);
  assert.match(html, /n'est qu'une démonstration : il démarre volontairement bridé/);
  assert.match(html, /40 textes et 60 voix en puissance Économe, 150 et 150 en Normale, 300 et 300 en Pleine puissance/);
  assert.doesNotMatch(html, /refuse plus de 150 appels par heure/);
});
