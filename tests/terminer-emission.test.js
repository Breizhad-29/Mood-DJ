'use strict';
// 2.55.3 : « Terminer l'émission » (onglet En cours). Le titre en cours va au bout, puis viennent le bilan de fin
// d'émission et la pause, en continu comme en sélection fixe. « Continuer l'émission » remet les titres retirés.
// Si l'annonce du titre suivant est déjà à l'antenne, ce titre passe encore et c'est lui le dernier.
const test = require('node:test');
const assert = require('node:assert/strict');
const { loadPanel, FAKE_DOM } = require('./helpers');

const J = (x) => JSON.parse(JSON.stringify(x));

// Une émission en cours : le titre A, puis B, C et D dans la file. Le lecteur, la voix et le bilan sont faux :
// on note ce qui leur est demandé.
function panel(x) {
  const p = loadPanel();
  p.run(FAKE_DOM);
  p.run(`settings.uiLang = 'fr'; settings.radio = true; settings.claudeAnnounce = true; settings.showRecap = true; hasKey = true;
    var __log = []; var __toasts = []; var __filled = 0;
    callSafe = (...a) => { __log.push(a[0]); return Promise.resolve(); };
    playRecap = async (s) => { __log.push('bilan'); };
    playTrack = async (s, t) => { __log.push('joue ' + t.title); s.current = t; };
    announceKind = () => null; changeFor = () => null; quietReason = () => ''; recordShow = () => {}; remember = () => {};
    ensureQueue = () => { __filled++; return Promise.resolve(); };
    toast = (msg, action) => { __toasts.push({ msg: String(msg), action: action ? action.label : '', fn: action ? action.fn : null }); };
    var __t = (k) => ({ key: k, videoId: 'v' + k, title: k, artist: 'Artiste ' + k, energy: 3, duration: 200, lastTime: 0 });
    session = Object.assign({ id: 's1', status: 'playing', source: 'catalog', mode: 'continu', sel: clone(DEFAULT_SEL), current: __t('A'),
      queue: [__t('B'), __t('C'), __t('D')], timer: { kind: 'off' }, played: [], playedSec: 0, transitions: 3, usedKeys: new Set(), failedKeys: new Set(),
      span: 60, startedAt: Date.now() - 600000 }, ${JSON.stringify(x || {})});`);
  return p;
}
const queue = (p) => J(p.run('session.queue.map((t) => t.key)'));

test('en continu : le titre en cours est le dernier, puis le bilan et la pause', async () => {
  const p = panel();
  p.run('finishShow()');
  assert.deepEqual(queue(p), [], 'la suite est retirée');
  assert.equal(p.run('session.finishing'), true);
  assert.equal(p.run('session.finishAsked'), true);
  assert.equal(p.run('needMore(session)'), false, 'plus aucun titre ajouté');
  const t = J(p.run('__toasts'))[0];
  assert.match(t.msg, /^Dernier titre : à la fin du morceau, les animateurs font le bilan/);
  assert.equal(t.action, 'Annuler');
  // Une deuxième demande ne change rien.
  p.run('finishShow()');
  assert.equal(J(p.run('__toasts')).length, 1);
  // Fin du titre A : pas de titre suivant, le bilan, puis la pause.
  await p.run("advance('ended')");
  assert.equal(p.run('session.status'), 'ended');
  assert.equal(p.run('session.endedReason'), 'fin');
  const log = J(p.run('__log'));
  assert.ok(log.includes('bilan'), log.join(', '));
  assert.ok(log.indexOf('pause') >= 0 && log.indexOf('pause') < log.indexOf('bilan'), 'la musique se met en pause avant le bilan');
  assert.ok(!log.some((x) => /^joue /.test(x)), 'aucun titre ne démarre après');
  assert.equal(p.run('session.note'), 'Émission terminée.');
});

test('« Continuer l’émission » remet les titres retirés, dans le même ordre, et la file se remplit de nouveau', () => {
  const p = panel();
  p.run('finishShow()');
  const filled = p.run('__filled');
  // Le bouton « Annuler » du message fait la même chose que « Continuer l'émission ».
  p.run('__toasts[0].fn()');
  assert.deepEqual(queue(p), ['B', 'C', 'D']);
  assert.equal(p.run('session.finishing'), false);
  assert.equal(p.run('session.finishAsked'), false);
  assert.ok(p.run('__filled') > filled);
  assert.equal(J(p.run('__toasts')).pop().msg, "L'émission continue.");
});

test('annonce du titre suivant déjà à l’antenne : ce titre passe encore, et c’est lui le dernier', async () => {
  const p = panel();
  p.run("session.fadeVoice = { key: 'B', finished: false }; finishShow();");
  assert.deepEqual(queue(p), ['B'], 'le titre annoncé reste');
  assert.equal(p.run('session.finishAfter'), 'B');
  assert.ok(!p.run('session.finishing'), 'le titre en cours n’est pas le dernier');
  assert.match(J(p.run('__toasts'))[0].msg, /^Le titre déjà annoncé sera le dernier/);
  // Fin de A : B démarre (l'annonce n'est pas coupée), et c'est maintenant le dernier titre.
  await p.run("advance('ended')");
  assert.equal(p.run('session.current.key'), 'B');
  assert.equal(p.run('session.status'), 'playing');
  assert.equal(p.run('session.finishing'), true);
  assert.ok(!J(p.run('__log')).includes('bilan'));
  // Fin de B : le bilan.
  await p.run("advance('ended')");
  assert.equal(p.run('session.status'), 'ended');
  assert.ok(J(p.run('__log')).includes('bilan'));
});

test('enchaînement serré déjà lancé vers le titre suivant (2.60.0) : même chose', () => {
  const p = panel();
  p.run('session.current.tightGo = true; finishShow();');
  assert.deepEqual(queue(p), ['B']);
  assert.equal(p.run('session.finishAfter'), 'B');
});

test('le titre annoncé retiré de la file entre-temps : l’émission se termine à la fin du titre en cours', async () => {
  const p = panel();
  p.run("session.fadeVoice = { key: 'B', finished: false }; finishShow(); session.queue.splice(0);");
  await p.run("advance('ended')");
  assert.equal(p.run('session.status'), 'ended');
  assert.ok(J(p.run('__log')).includes('bilan'));
});

test('avec la minuterie « Fin du titre » en plus : « Terminer l’émission » l’emporte, avec son bilan', async () => {
  const p = panel({ timer: { kind: 'end', endAt: 0 } });
  p.run('finishShow()');
  await p.run("advance('ended')");
  assert.equal(p.run('session.endedReason'), 'fin');
  assert.ok(J(p.run('__log')).includes('bilan'));
});

test('la minuterie seule, elle, ne fait toujours pas de bilan', async () => {
  const p = panel({ timer: { kind: 'end', endAt: 0 } });
  await p.run("advance('ended')");
  assert.equal(p.run('session.endedReason'), 'timer');
  assert.ok(!J(p.run('__log')).includes('bilan'));
});

test('sélection fixe : « Terminer l’émission » finit avant la durée prévue ; « Prolonger » annule la demande', async () => {
  const p = panel({ mode: 'fixe', targetSec: 3600, endAt: 0 });
  p.run('finishShow()');
  assert.equal(p.run('needMore(session)'), false);
  p.run('continueShow(true)');
  assert.deepEqual(queue(p), ['B', 'C', 'D']);
  assert.equal(J(p.run('__toasts')).length, 1, 'sans message en plus (celui de « Prolonger » suffit)');
  p.run('finishShow()');
  await p.run("advance('ended')");
  assert.equal(p.run('session.status'), 'ended');
  assert.equal(p.run('session.endedReason'), 'fin');
});

test('sans bilan possible (bilan désactivé) : le message le dit, et la fin se fait sans bilan', async () => {
  const p = panel();
  p.run('settings.showRecap = false; finishShow();');
  assert.equal(J(p.run('__toasts'))[0].msg, 'Dernier titre : la musique s’arrêtera à la fin du morceau.');
  // Le vrai bilan s'arrête de lui-même dans ce cas : le faux fait pareil.
  p.run("playRecap = async (s) => { if (!recapPossible()) return; __log.push('bilan'); };");
  await p.run("advance('ended')");
  assert.equal(p.run('session.status'), 'ended');
  assert.ok(!J(p.run('__log')).includes('bilan'));
});

test('onglet En cours : le bouton de secours (aucun lecteur ne l’a), puis la carte « Continuer l’émission »', () => {
  const p = panel();
  const buttons = () => J(p.run("__tag(tabEnCours(), 'button').map(__own)"));
  let b = buttons();
  assert.ok(b.includes('Terminer l’émission'), b.join(' | '));
  // 2.61.0 : plus de Passer / Pause / Arrêter dans l'onglet (le lecteur du bas les a).
  for (const x of ['Passer', 'Pause', 'Arrêter']) assert.ok(!b.includes(x), x);
  assert.ok(b.includes('Regénérer la suite'));
  assert.match(p.run("__tag(tabEnCours(), 'button').find((x) => __own(x) === 'Terminer l’émission').attrs.title"), /puis les animateurs font le bilan/);
  p.run('finishShow()');
  b = buttons();
  assert.ok(!b.includes('Terminer l’émission'));
  assert.ok(b.includes('Continuer l’émission'));
  assert.ok(!b.includes('Regénérer la suite'), 'plus de suite à regénérer');
  const muted = J(p.run("__cls(tabEnCours(), 'muted').map(__own)"));
  assert.ok(muted.includes('Dernier titre de l’émission : à la fin du morceau, les animateurs font le bilan, puis la musique s’arrête.'));
  assert.ok(muted.includes('Plus rien : l’émission se termine après ce titre.'));
  assert.equal(p.run('liveNote()'), 'Dernier titre de l’émission');
  // En anglais.
  p.run("settings.uiLang = 'en';");
  assert.ok(buttons().includes('Keep the show going'));
  p.run("continueShow(true);");
  assert.ok(buttons().includes('End the show'));
});

test('heure d’arrivée d’une sélection fixe atteinte : pas de bouton, la fin est déjà en route', () => {
  const p = panel({ mode: 'fixe', targetSec: 3600, endAt: Date.now() - 1000, finishing: true, queue: [] });
  const b = J(p.run("__tag(tabEnCours(), 'button').map(__own)"));
  assert.ok(!b.includes('Terminer l’émission'));
  assert.ok(!b.includes('Continuer l’émission'));
});

test('dernier titre : rien n’est préparé pour un titre arrivé dans la file après la demande', () => {
  const tick = (p) => p.run(`ps = { videoId: 'vA', time: 150, duration: 200, paused: false, rate: 1 }; settings.tight = false; settings.skipSilence = false;
    Object.assign(session.current, { fadedIn: true, fadeInAt: Date.now() - 150000, lastTime: 149.5, lastTickAt: Date.now() - 500 });
    engineTick(session); session.prefetch ? session.prefetch.key : ''`);
  // Sans demande : l'annonce du titre suivant se prépare, comme d'habitude.
  const normal = panel();
  assert.equal(tick(normal), 'B');
  // Après « Terminer l'émission », un titre arrive quand même (recherche déjà en route) : il n'est pas annoncé.
  const p = panel();
  p.run("finishShow(); session.queue.push(__t('E'));");
  assert.equal(tick(p), '');
  assert.equal(p.run('session.status'), 'playing');
});

test('Mood DJ mis en pause (autre titre lancé) puis repris : le dernier titre reprend, puis le bilan', async () => {
  const p = panel();
  p.run("finishShow(); session.status = 'suspended'; session.queue.unshift(session.current); session.current = null;");
  await p.run('resume()');
  assert.equal(p.run('session.current.key'), 'A');
  await p.run("advance('ended')");
  assert.equal(p.run('session.status'), 'ended');
  assert.ok(J(p.run('__log')).includes('bilan'));
  // Plus rien à reprendre : la fin tout de suite, sans attendre une recherche de titres.
  const q = panel();
  q.run("finishShow(); session.status = 'suspended'; session.current = null;");
  await q.run('resume()');
  assert.equal(q.run('session.endedReason'), 'fin');
});
