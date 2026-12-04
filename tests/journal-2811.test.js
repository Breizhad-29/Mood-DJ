'use strict';
// 2.43.1 : trois constats du journal du 28/11 (15 h 23 à 15 h 53).
//  1. Un invité qui devient « prévu » en cours de titre faisait jeter l'annonce déjà prête (interlude coupé).
//  2. L'humeur du jour ressortait dans presque toutes les interventions.
//  3. Le fondu enchaîné échouait à chaque titre, sans rien dire de plus que « refusé par le navigateur ».
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { DIR, loadPanel } = require('./helpers');

const DUO = "Object.assign(settings, PRESET_JEFF_LAETI, { radio: true, claudeAnnounce: true, voiceEngine: 'gemini', guestFreq: 'rare', hostPicks: 'off', castGuests: true }); hasGemini = true; hasGemini1 = true; hasKey = true; learn.guests = {};";

test('invité dont l’heure arrive en cours de titre : l’annonce déjà prête est gardée, l’invité est prévu à la suivante', async () => {
  const p = loadPanel();
  p.run(DUO + "radioLog = () => {}; dlog = () => {};" +
    "var __next = { key: 'n', title: 'T', artist: 'A', style: 'rock' };" +
    // L'heure de l'invité est passée depuis une seconde ; une annonce (sans invité) est prête pour le titre suivant.
    "var __s = { startedAt: Date.now() - 1800e3, guestNextAt: Date.now() - 1000, queue: [__next], played: [] };" +
    "var __ready = { text: 'annonce prête', voiced: true, audio: null, kind: 'interlude' };" +
    "__s.prefetch = { key: 'n', kind: 'interlude', role: roleFor(__s, __next), progKeys: progKeysFor(__s, __next), hookId: '', guestPhase: '', dedicId: '', promise: Promise.resolve(__ready) };" +
    "var __prepared = 0; var __prep0 = prepareAnnouncement; prepareAnnouncement = async function () { __prepared++; return { text: 'refaite' }; };");
  // Vérifier ne prévoit personne.
  assert.equal(p.run('guestPhaseNow(__s)'), '');
  assert.equal(p.run('!!__s.guest'), false);
  // À l'antenne : c'est bien l'annonce prête qui est prise, rien n'est refait.
  const got = await p.run("getAnnouncement(__s, 'interlude', { key: 'p', title: 'P', artist: 'Q' }, __next)");
  assert.equal(got.text, 'annonce prête');
  assert.equal(p.run('__prepared'), 0);
  assert.equal(p.run('!!__s.guest'), false, 'la vérification n’a pas prévu d’invité');
  // La préparation suivante, elle, le prévoit (c'est le seul endroit).
  assert.equal(p.run('guestPhaseFor(__s, __next)'), 'annonce');
  assert.equal(p.run('guestPhaseNow(__s)'), 'annonce');
  // Une annonce préparée avec l'invité annoncé reste bonne tant qu'il n'a pas avancé.
  p.run("__s.prefetch = { key: 'n', kind: 'interlude', role: roleFor(__s, __next), progKeys: progKeysFor(__s, __next), hookId: '', guestPhase: 'annonce', dedicId: '', promise: Promise.resolve(__ready) };");
  assert.equal((await p.run("getAnnouncement(__s, 'interlude', { key: 'p', title: 'P', artist: 'Q' }, __next)")).text, 'annonce prête');
  // … et n'est plus la bonne une fois qu'il est arrivé.
  p.run("__s.guest.phase = 'arrivee';");
  assert.equal((await p.run("getAnnouncement(__s, 'interlude', { key: 'p', title: 'P', artist: 'Q' }, __next)")).text, 'refaite');
  // Dans la boucle de lecture aussi, la vérification se fait sans prévoir d'invité.
  const lecture = fs.readFileSync(path.join(DIR, 'mdj-lecture.js'), 'utf8');
  assert.match(lecture, /\(s\.prefetch\.guestPhase \|\| ''\) !== guestPhaseNow\(s\)/);
  assert.doesNotMatch(lecture, /!== guestPhaseFor\(/);
  assert.match(lecture, /guestPhase: guestPhaseFor\(s, nx\)/, 'la préparation, elle, peut prévoir l’invité');
});

test('humeur du jour : à l’intro, puis environ une fois sur trois, jamais deux interventions de suite', () => {
  const p = loadPanel();
  p.run(DUO + "var __s = { variety: { angles: [], timeAt: 0, weatherAt: 0, stationAt: 0, momentAt: 0 } };");
  const intro = JSON.parse(JSON.stringify(p.run("ficheFocus(__s, 'intro', ['A', 'B'], Date.now())")));
  assert.ok(intro.mood.A && intro.mood.B, 'l’intro donne le ton du jour');
  assert.notEqual(intro.mood.A, intro.mood.B);
  let shown = 0;
  let twice = 0;
  let prev = true;
  const N = 600;
  for (let i = 0; i < N; i++) {
    const f = p.run("ficheFocus(__s, '" + (i % 2 ? 'talkover' : 'interlude') + "', ['A', 'B'], Date.now())");
    const on = !!f.mood.A;
    assert.equal(!!f.mood.B, on, 'les deux humeurs partent ensemble');
    if (on) { shown++; assert.equal(f.mood.A, intro.mood.A, 'la même humeur toute l’émission'); }
    if (on && prev) twice++;
    prev = on;
  }
  assert.equal(twice, 0, 'jamais deux interventions de suite');
  // 0,4 quand la précédente ne l'avait pas : un peu moins de trois interventions sur dix.
  assert.ok(shown > N * 0.2 && shown < N * 0.37, shown + ' sur ' + N);
  // Un seul animateur à l'antenne : seule son humeur part.
  p.run('__s.variety.moodLast = false;');
  let solo = null;
  for (let i = 0; i < 60 && !(solo && solo.mood.B); i++) { p.run('__s.variety.moodLast = false;'); solo = p.run("ficheFocus(__s, 'talkover', ['B'], Date.now())"); }
  assert.ok(solo.mood.B);
  assert.equal(solo.mood.A, '');
});


