'use strict';
// 2.58.1 : la carte « Habillage et écoute » (onglet Émission) rangée en blocs, avec les séparateurs de l'onglet
// Animateurs. Aucun réglage ne change : seulement le rangement.
const test = require('node:test');
const assert = require('node:assert/strict');
const { loadPanel, FAKE_DOM } = require('./helpers');

const J = (x) => JSON.parse(JSON.stringify(x));

// 2.71.0 (revue de l'ergonomie, maquette validée par Luc) : le ton et le son de la voix rejoignent les animateurs
// (carte « Leur voix et leur ton »), « Toi » passe dans Réglages › Général ; l'habillage garde les jingles et les essais.
const blocks = (p, pick) => J(p.run(`(() => {
  const card = ${pick};
  const flat = (el) => __walk(el, () => true, []).map((x) => x.kids.filter((k) => k.text !== undefined).map((k) => k.text).join('')).filter(Boolean).join(' ¦ ');
  return card.kids.map((k) => (/\\bsubhead\\b/.test(k.className || '') ? '## ' + __own(k.kids[0]) : flat(k)));
})()`));
const block = (items, name) => {
  const i = items.indexOf('## ' + name);
  const j = items.findIndex((x, k) => k > i && x.startsWith('## '));
  return items.slice(i + 1, j < 0 ? undefined : j).join(' | ');
};
const heads = (items) => items.filter((x) => x.startsWith('## ')).map((x) => x.slice(3));
const ui = () => {
  const p = loadPanel();
  p.run(FAKE_DOM);
  p.run("settings.uiLang = 'fr'; settings.voiceEngine = 'gemini'; hasGemini = true; settings.emotion = 'expressif'; settings.micDistance = 'auto';");
  return p;
};

test('Habillage et écoute : les jingles, puis les essais ; leur voix et leur ton chez les animateurs ; Toi à part', () => {
  const p = ui();
  p.run("settings.uiLevel = 'tout';");
  const hab = blocks(p, "settingsParts().radioCards.find((c) => __tag(c, 'h2').some((x) => __own(x) === 'Habillage et écoute'))");
  assert.deepEqual(heads(hab), ['Jingles et fond sonore', 'Essayer']);
  assert.match(block(hab, 'Jingles et fond sonore'), /Jingles/);
  assert.match(block(hab, 'Jingles et fond sonore'), /Fond sonore/);
  assert.match(block(hab, 'Jingles et fond sonore'), /Habillage sonore/);
  assert.match(block(hab, 'Essayer'), /Écouter une annonce/);
  assert.match(block(hab, 'Essayer'), /Écouter un interlude/);
  assert.equal(hab[1], '## Jingles et fond sonore', 'le premier bloc suit directement le titre de la carte');
  const voice = blocks(p, 'settingsParts().voiceCard');
  assert.deepEqual(heads(voice), ['La voix', 'Le ton']);
  assert.equal(voice[1], '## La voix');
  assert.match(block(voice, 'La voix'), /Ordinateur ¦ Gemini|Ordinateur.*Gemini/);
  for (const x of [/Émotions des animateurs/, /Posé/, /Bruitages de plateau/, /Chanter/, /Son de la voix/, /Distance au micro/, /Éloignement/]) assert.match(block(voice, 'Le ton'), x);
  assert.doesNotMatch(block(voice, 'Le ton'), /Sobre/, 'Posé remplace Sobre');
  const you = blocks(p, 'settingsParts().youCard');
  assert.match(you.join(' | '), /Ton prénom/);
  assert.match(you.join(' | '), /Ville pour la météo/);
});

test('en Essentiel : les bruitages, le chant et la distance au micro passent dans « Plus de réglages »', () => {
  const p = ui();
  p.run("settings.uiLevel = 'essentiel';");
  const voice = blocks(p, 'settingsParts().voiceCard').join(' | ');
  for (const x of [/Émotions des animateurs/, /Son de la voix/]) assert.match(voice, x);
  for (const x of [/Bruitages de plateau/, /Chanter/, /Distance au micro/, /Modèle Gemini/]) assert.doesNotMatch(voice, x);
  const more = blocks(p, 'settingsParts().voiceMoreCard').join(' | ');
  for (const x of [/Bruitages de plateau/, /Chanter/, /Distance au micro/, /Modèle Gemini/]) assert.match(more, x);
});

test('les titres des blocs sont traduits en anglais', () => {
  const p = loadPanel();
  for (const [fr, en] of [['Le ton', 'Tone'], ['La voix', 'Voice'], ['Jingles et fond sonore', 'Jingles and background music'], ['Toi', 'You'], ['Essayer', 'Try it']]) {
    assert.equal(p.run(`settings.uiLang = 'en'; tr(${JSON.stringify(fr)})`), en);
  }
});
