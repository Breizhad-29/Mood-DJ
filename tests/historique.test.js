'use strict';
// Onglet Historique : les pastilles et la ligne de compte sont écrites directement dans les deux langues
// (un mot seul comme « titres » ou « émission » n'est pas traduit par morceaux par tr()).
const test = require('node:test');
const assert = require('node:assert/strict');
const { loadPanel } = require('./helpers');

test('historique : pastilles et ligne de compte en français', () => {
  const p = loadPanel();
  p.run("settings.uiLang = 'fr'");
  assert.equal(p.run("histText('tracks', 1)"), '1 titre');
  assert.equal(p.run("histText('tracks', 2)"), '2 titres');
  assert.equal(p.run("histText('skipped', 1)"), '1 passé');
  assert.equal(p.run("histText('skipped', 2)"), '2 passés');
  assert.equal(p.run("histText('dedics', 1)"), '1 dédicace');
  assert.equal(p.run("histText('dedics', 3)"), '3 dédicaces');
  assert.equal(p.run("histText('guests', 1, 'Camille')"), 'Invité : Camille');
  assert.equal(p.run("histText('guests', 2, 'Camille, Arthur')"), 'Invités : Camille, Arthur');
  assert.equal(p.run("histText('said', 1)"), '1 intervention notée');
  assert.equal(p.run("histText('said', 2)"), '2 interventions notées');
  assert.equal(p.run('histHeadText(1, 1)'), '1 émission, 1 titre. Les 60 dernières sont gardées.');
  assert.equal(p.run('histHeadText(4, 9)'), '4 émissions, 9 titres. Les 60 dernières sont gardées.');
  assert.equal(p.run("showMoment({ moment: 'Route', sel: { moment: 'route' } })"), 'Route');
});

test('historique : pastilles et ligne de compte entièrement en anglais', () => {
  const p = loadPanel();
  p.run("settings.uiLang = 'en'");
  assert.equal(p.run('uiIsEnglish()'), true);
  assert.equal(p.run("histText('tracks', 1)"), '1 track');
  assert.equal(p.run("histText('tracks', 2)"), '2 tracks');
  assert.equal(p.run("histText('skipped', 1)"), '1 skipped');
  assert.equal(p.run("histText('skipped', 2)"), '2 skipped');
  assert.equal(p.run("histText('dedics', 1)"), '1 dedication');
  assert.equal(p.run("histText('dedics', 3)"), '3 dedications');
  assert.equal(p.run("histText('guests', 1, 'Camille')"), 'Guest: Camille');
  // Un nom d'invité reste tel quel : il n'est jamais traduit par morceaux.
  assert.equal(p.run("histText('guests', 2, 'Jean et Marie, Les Sœurs')"), 'Guests: Jean et Marie, Les Sœurs');
  assert.equal(p.run("histText('said', 1)"), '1 segment noted');
  assert.equal(p.run("histText('said', 2)"), '2 segments noted');
  assert.equal(p.run('histHeadText(1, 2)'), '1 show, 2 tracks. The last 60 are kept.');
  assert.equal(p.run('histHeadText(4, 9)'), '4 shows, 9 tracks. The last 60 are kept.');
});

test('historique : le moment d’une émission passée se retrouve par son identifiant, sinon par le dictionnaire', () => {
  const p = loadPanel();
  p.run("settings.uiLang = 'en'");
  // Tous les moments d'aujourd'hui : l'identifiant gardé avec l'ambiance donne un libellé anglais.
  for (const m of p.run('C.MOMENTS.map((m) => ({ id: m.id, label: m.label }))')) {
    const en = p.run('showMoment({ moment: ' + JSON.stringify(m.label) + ', sel: { moment: ' + JSON.stringify(m.id) + ' } })');
    assert.equal(en, p.run('I18N_EN[' + JSON.stringify(m.label) + ']'), m.id);
    assert.ok(en && !/[éèàçùâêîôûëïœ]/i.test(en), m.id + ' → ' + en);
  }
  // Un libellé enregistré qui n'existe plus : l'identifiant fait foi.
  assert.equal(p.run("showMoment({ moment: 'Sur la route', sel: { moment: 'route' } })"), 'Road trip');
  // Sans identifiant (ou identifiant inconnu) : le libellé enregistré passe par le dictionnaire.
  assert.equal(p.run("showMoment({ moment: 'Soirée' })"), 'Evening party');
  assert.equal(p.run("showMoment({ moment: 'Balade / marche', sel: { moment: 'inconnu' } })"), 'Stroll / walk');
  assert.equal(p.run('showMoment({})'), '');
  // En français, le libellé d'aujourd'hui.
  p.run("settings.uiLang = 'fr'");
  assert.equal(p.run("showMoment({ moment: 'Sur la route', sel: { moment: 'route' } })"), 'Route');
  assert.equal(p.run("showMoment({ moment: 'Soirée' })"), 'Soirée');
});
