'use strict';
// 2.72.0 (Luc, 14 décembre, maquette validée) : l'assistant de premier lancement, trois questions à la place de
// l'accueil en quatre pages de texte.
const test = require('node:test');
const assert = require('node:assert/strict');
const { loadPanel, FAKE_DOM } = require('./helpers');

const J = (x) => JSON.parse(JSON.stringify(x));
function panel(key) {
  const p = loadPanel();
  p.run(FAKE_DOM);
  p.run("settings.uiLang = 'fr'; hasKey = " + !!key + '; hasClaude = false; hasGemini = ' + !!key + '; session = null;' +
    "panelEl = document.createElement('div'); rootEl = document.createElement('div');" +
    "launchEl = document.createElement('button'); toastEl = document.createElement('div');" +
    "placePanel = () => {}; updateLive = () => {}; editingField = () => false; hintsToTips = () => 0; toast = () => {};" +
    "var __started = 0; startFromUi = () => { __started++; }; var __opened = []; openExtPage = (pg, f) => { __opened.push([pg, f]); };" +
    "var __logs = []; dlog = (c, m, d) => { __logs.push({ m, d }); };" +
    'settings.welcomeSeen = false; welcomeStep = -1; wiz = null; render();');
  return p;
}
const FOOT = "__cls(__cls(panelEl, 'wfoot')[0], 'btns')[0].kids.filter(Boolean)";
const OPTS = "__cls(panelEl, 'wopt')";
const optTitles = (p) => J(p.run(OPTS + ".map((b) => __own(__cls(b, 'wt')[0]))"));

test('trois questions, puis « Lancer » applique les réponses et démarre l’émission', () => {
  const p = panel(false);
  assert.equal(p.run("__cls(panelEl, 'wizard').length"), 1);
  assert.equal(p.run("__cls(panelEl, 'wizard')[0].attrs.role"), 'dialog');
  // 1. L'ambiance : les cinq prêtes à l'emploi.
  assert.deepEqual(optTitles(p), ['Concentration', 'Matin tranquille', 'Route de nuit', 'Soirée entre amis', 'Fête']);
  assert.deepEqual(J(p.run(FOOT + '.map(__own)')), ['Passer', 'Suivant']);
  p.run(OPTS + '[4].on.click();');
  p.run(FOOT + '[1].on.click();');
  // 2. Les animateurs (les équipes livrées, ou pas d'animateurs), ton prénom, ta ville.
  const teams = optTitles(p);
  assert.equal(teams[0], 'Oui, l’équipe de la maison');
  assert.equal(teams[teams.length - 1], 'Non, juste la musique');
  assert.equal(teams.length, J(p.run('TEAM_PACKS.length')) + 1);
  p.run(OPTS + '[1].on.click();');
  const team2 = J(p.run('TEAM_PACKS[1].id'));
  p.run("__walk(panelEl, (el) => el.attrs && el.attrs.id === 'mdj-wiz-name', [])[0].on.input({ target: { value: 'Luc' } });" +
    "__walk(panelEl, (el) => el.attrs && el.attrs.id === 'mdj-wiz-city', [])[0].on.input({ target: { value: 'Rennes' } });");
  assert.deepEqual(J(p.run(FOOT + '.map(__own)')), ['Retour', 'Suivant']);
  p.run(FOOT + '[1].on.click();');
  // 3. La clé gratuite (sans clé), et « Lancer ».
  assert.deepEqual(J(p.run(FOOT + '.map(__own)')), ['Retour', 'Lancer']);
  p.run("__walk(panelEl, (el) => __own(el) === 'Ajouter une clé gratuite', [])[0].on.click();");
  assert.deepEqual(J(p.run('__opened')), [['keys', 'geminiKey']]);
  p.run(FOOT + '[1].on.click();');
  assert.deepEqual(J(p.run('[sel.style, sel.moment, sel.energy, sel.mood]')), ['electro', 'fete', 5, 'dansant']);
  assert.deepEqual(J(p.run('[settings.radio, settings.team, settings.listenerName, settings.weatherCity]')), [true, team2, 'Luc', 'Rennes']);
  assert.deepEqual(J(p.run('[welcomeStep, settings.welcomeSeen, __started]')), [-1, true, 1]);
  p.run('render();');
  assert.equal(p.run("__cls(panelEl, 'wizard').length"), 0, 'ne revient pas');
  assert.ok(J(p.run('__logs')).some((l) => l.m === 'assistant de premier lancement' && l.d.suite === 'launch'));
});

test('« Non, juste la musique » éteint les animateurs ; avec une clé, pas de bouton pour en ajouter une', () => {
  const p = panel(true);
  p.run(FOOT + '[1].on.click();');
  p.run(OPTS + '[' + J(p.run('TEAM_PACKS.length')) + '].on.click();');
  p.run(FOOT + '[1].on.click();');
  assert.equal(p.run("__walk(panelEl, (el) => __own(el) === 'Ajouter une clé gratuite', []).length"), 0);
  assert.equal(p.run("__walk(panelEl, (el) => __own(el) === 'Ta clé est en place', []).length"), 1);
  assert.equal(p.run("__walk(panelEl, (el) => __own(el) === 'Laisser l’IA choisir tes titres\u00a0?', []).length"), 1, 'sans animateurs, la question parle des titres');
  p.run(FOOT + '[1].on.click();');
  assert.equal(p.run('settings.radio'), false);
});

test('« Passer » garde le panneau tel qu’il est ; « Je préfère choisir moi-même » ouvre l’onglet Ambiance', () => {
  const p = panel(false);
  p.run("var __sel0 = JSON.stringify(sel); var __radio0 = settings.radio;");
  p.run(FOOT + '[0].on.click();');
  assert.deepEqual(J(p.run('[welcomeStep, settings.welcomeSeen, __started, JSON.stringify(sel) === __sel0, settings.radio === __radio0]')), [-1, true, 0, true, true]);
  const q = panel(false);
  q.run("tab = 'reglages'; render(); __walk(panelEl, (el) => __own(el) === 'Je préfère choisir moi-même', [])[0].on.click();");
  assert.deepEqual(J(q.run('[welcomeStep, tab, __started]')), [-1, 'ambiance', 0]);
});
