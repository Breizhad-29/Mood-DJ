'use strict';
// 2.58.1 : la carte « Habillage et écoute » (onglet Émission) rangée en cinq blocs, avec les séparateurs de l'onglet
// Animateurs. Aucun réglage ne change : seulement le rangement.
const test = require('node:test');
const assert = require('node:assert/strict');
const { loadPanel, FAKE_DOM } = require('./helpers');

const J = (x) => JSON.parse(JSON.stringify(x));

test('Habillage et écoute : cinq blocs, dans l’ordre, chacun avec ses réglages', () => {
  const p = loadPanel();
  p.run(FAKE_DOM);
  p.run("settings.uiLang = 'fr'; settings.voiceEngine = 'gemini'; hasGemini = true; settings.emotion = 'expressif'; settings.micDistance = 'auto';");
  // Le texte des enfants directs de la carte, dans l'ordre : séparateurs, titres, interrupteurs, champs, boutons.
  const items = J(p.run(`(() => {
    const card = settingsParts().radioCards.find((c) => __tag(c, 'h2').some((x) => __own(x) === 'Habillage et écoute'));
    const flat = (el) => __walk(el, () => true, []).map((x) => x.kids.filter((k) => k.text !== undefined).map((k) => k.text).join('')).filter(Boolean).join(' ¦ ');
    return card.kids.map((k) => (/\\bsubhead\\b/.test(k.className || '') ? '## ' + __own(k.kids[0]) : flat(k)));
  })()`));
  const heads = items.filter((x) => x.startsWith('## ')).map((x) => x.slice(3));
  assert.deepEqual(heads, ['Le ton', 'La voix', 'Jingles et fond sonore', 'Toi', 'Essayer']);
  const block = (name) => {
    const i = items.indexOf('## ' + name);
    const j = items.findIndex((x, k) => k > i && x.startsWith('## '));
    return items.slice(i + 1, j < 0 ? undefined : j).join(' | ');
  };
  assert.match(block('Le ton'), /Émotions des animateurs/);
  assert.match(block('Le ton'), /Bruitages de plateau/);
  assert.match(block('Le ton'), /Chanter/);
  assert.match(block('La voix'), /Son de la voix/);
  assert.match(block('La voix'), /Distance au micro/);
  assert.match(block('La voix'), /Éloignement/);
  assert.match(block('Jingles et fond sonore'), /Jingles/);
  assert.match(block('Jingles et fond sonore'), /Fond sonore/);
  assert.match(block('Jingles et fond sonore'), /Habillage sonore/);
  assert.match(block('Toi'), /Ton prénom/);
  assert.match(block('Toi'), /Ville pour la météo/);
  assert.match(block('Essayer'), /Écouter une annonce/);
  assert.match(block('Essayer'), /Écouter un interlude/);
  // Le premier bloc suit directement le titre de la carte (pas de trait en double sous le titre).
  assert.equal(items[1], '## Le ton');
});

test('les titres des blocs sont traduits en anglais', () => {
  const p = loadPanel();
  for (const [fr, en] of [['Le ton', 'Tone'], ['La voix', 'Voice'], ['Jingles et fond sonore', 'Jingles and background music'], ['Toi', 'You'], ['Essayer', 'Try it']]) {
    assert.equal(p.run(`settings.uiLang = 'en'; tr(${JSON.stringify(fr)})`), en);
  }
});
