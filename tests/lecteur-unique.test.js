'use strict';
// 2.61.0 : un seul lecteur. La carte « En lecture » de l'onglet En cours (pochette, Passer, Pause, Arrêter) est
// retirée ; le mini-lecteur de Mood DJ n'est là que quand la barre de YouTube Music est masquée (pleine page) ; sinon
// la barre de YouTube Music est le lecteur, avec « Terminer l'émission » posé après ⏭. Pendant une émission : pas de
// retour en arrière, le 👎 de la barre passe par Mood DJ, le 👍 est suivi. « Mix de ce titre » passe dans l'onglet
// Ambiance quand le mini-lecteur n'est pas là. (La garde de la barre elle-même, côté page, est essayée dans un vrai
// Chrome : tools/smoke-chrome.js, partie 3.)
const test = require('node:test');
const assert = require('node:assert/strict');
const { loadPanel, FAKE_DOM } = require('./helpers');

const J = (x) => JSON.parse(JSON.stringify(x));

function panel(x) {
  const p = loadPanel();
  p.run(FAKE_DOM);
  p.run(`settings.uiLang = 'fr'; settings.radio = true; settings.claudeAnnounce = true; settings.showRecap = true; hasKey = true;
    var __log = []; var __toasts = [];
    callSafe = (...a) => { __log.push(a[0]); return Promise.resolve(); };
    call = (...a) => { __log.push(a.join(' ')); return Promise.resolve(); };
    ensureQueue = () => Promise.resolve(); store = () => {}; render = () => {};
    skip = () => { __log.push('skip'); };
    var __lab = (a) => String(a.label && a.label.raw !== undefined ? a.label.raw : a.label);
    var __acts = [];
    toast = (msg, action) => { const l = (Array.isArray(action) ? action : [action]).filter(Boolean); __acts = l; __toasts.push({ msg: String(msg && msg.raw !== undefined ? msg.raw : msg), action: l.map(__lab).join(' | ') }); };
    var __t = (k) => ({ key: C.keyOf('Artiste ' + k, k), videoId: 'v' + k, title: k, artist: 'Artiste ' + k, energy: 3, duration: 200, lastTime: 0 });
    session = Object.assign({ id: 's1', status: 'playing', source: 'catalog', mode: 'continu', sel: clone(DEFAULT_SEL), current: __t('A'),
      queue: [__t('B'), __t('C')], timer: { kind: 'off' }, played: [], playedSec: 0, transitions: 3, usedKeys: new Set(), failedKeys: new Set(),
      span: 60, startedAt: Date.now() - 600000 }, ${JSON.stringify(x || {})});
    ps = { videoId: 'vA', title: 'A', author: 'Artiste A', time: 30, duration: 200, paused: false, volume: 80 };`);
  return p;
}
// Une barre de YouTube Music de poche : juste le bouton ⏭, après lequel Mood DJ pose son drapeau.
const FAKE_BAR = `var __next = { parentNode: {}, after(el) { __next.placed = el; el.isConnected = true; } };
  document.querySelector = (q) => (q === 'ytmusic-player-bar .next-button' ? __next : null);
  document.getElementById = () => null;`;

test('En cours : plus de carte « En lecture », ni Passer, Pause ou Arrêter', () => {
  const p = panel();
  const b = J(p.run("__tag(tabEnCours(), 'button').map(__own)"));
  for (const x of ['Passer', 'Pause', 'Arrêter', 'Lecture']) assert.ok(!b.includes(x), x);
  assert.equal(p.run("__cls(tabEnCours(), 'now').length"), 0);
  assert.ok(!b.some((x) => /^Ne plus passer/.test(x)), 'la liste noire passe par le message du 👎');
  // La ligne d'infos reste, masquée quand elle n'a rien à dire.
  assert.equal(p.run("__cls(tabEnCours(), 'stat')[0].hidden"), true);
  p.run("ps.time = 150;");
  assert.equal(p.run("__cls(tabEnCours(), 'stat')[0].hidden"), false);
  // Mood DJ en pause tout seul : de quoi reprendre.
  p.run("session.status = 'suspended'; session.note = 'Tu as lancé un autre titre : Mood DJ est en pause.';");
  assert.deepEqual(J(p.run("__tag(tabEnCours(), 'button').map(__own)")).filter((x) => /^(Reprendre|Terminer)$/.test(x)), ['Reprendre', 'Terminer']);
});

test('un seul lecteur : le mini-lecteur de Mood DJ seulement quand la barre de YouTube Music est masquée', () => {
  const p = panel();
  p.run('panelEl = { hidden: false }; settings.panelFull = false;');
  assert.equal(p.run('miniShown()'), false, 'panneau sur le côté : la barre de YouTube Music est le lecteur');
  p.run('settings.panelFull = true; settings.hideYtBar = true;');
  assert.equal(p.run('miniShown()'), true, 'pleine page, barre masquée : le mini-lecteur la remplace');
  p.run('settings.hideYtBar = false;');
  assert.equal(p.run('miniShown()'), false, 'pleine page, barre gardée : elle reste le seul lecteur');
});

test('« Terminer l’émission » posé après ⏭ dans la barre de YouTube Music, qui va et vient ; le panneau garde le sien en secours', () => {
  const p = panel();
  // Sans barre trouvée : le bouton de secours est dans l'onglet.
  assert.ok(J(p.run("__tag(tabEnCours(), 'button').map(__own)")).includes('Terminer l’émission'));
  p.run(FAKE_BAR + ' syncYtBar();');
  assert.equal(p.run('__next.placed.id'), 'mooddj-finish');
  assert.equal(p.run('__next.placed.title'), 'Terminer l’émission');
  assert.equal(p.run("__next.placed.getAttribute('aria-pressed')"), 'false');
  assert.equal(p.run('__next.placed.style.display'), 'inline-flex');
  assert.ok(!J(p.run("__tag(tabEnCours(), 'button').map(__own)")).includes('Terminer l’émission'), 'plus de doublon dans le panneau');
  // Un clic : dernier titre ; un second : l'émission continue.
  p.run('__next.placed.on.click({ stopPropagation() {} });');
  assert.equal(p.run('session.finishAsked'), true);
  assert.equal(p.run('__next.placed.title'), 'Continuer l’émission');
  assert.equal(p.run("__next.placed.getAttribute('aria-pressed')"), 'true');
  assert.ok(J(p.run("__tag(tabEnCours(), 'button').map(__own)")).includes('Continuer l’émission'), 'la carte « dernier titre » reste');
  p.run('__next.placed.on.click({ stopPropagation() {} });');
  assert.equal(p.run('session.finishAsked'), false);
  assert.equal(p.run('__next.placed.title'), 'Terminer l’émission');
  // Émission finie : le bouton s'efface.
  p.run("session.status = 'ended'; syncYtBar();");
  assert.equal(p.run('__next.placed.style.display'), 'none');
  // En anglais.
  p.run("settings.uiLang = 'en'; session.status = 'playing'; syncYtBar();");
  assert.equal(p.run('__next.placed.title'), 'End the show');
});

test('mini-lecteur : le drapeau après ⏭, le précédent grisé pendant une émission', () => {
  const p = panel();
  p.run('var __m = miniPlayer();');
  assert.equal(p.run('R.mini.finish.hidden'), false);
  assert.equal(p.run("R.mini.finish.getAttribute('aria-label')"), 'Terminer l’émission');
  assert.equal(p.run("R.mini.prev.getAttribute('aria-disabled')"), 'true');
  p.run('R.mini.finish.on.click(); updateMini();');
  assert.equal(p.run("R.mini.finish.getAttribute('aria-pressed')"), 'true');
  assert.equal(p.run("R.mini.finish.getAttribute('aria-label')"), 'Continuer l’émission');
  p.run("session.status = 'ended'; updateMini();");
  assert.equal(p.run('R.mini.finish.hidden'), true);
  assert.equal(p.run("R.mini.prev.getAttribute('aria-disabled')"), 'false');
});

test('pendant une émission, le précédent ne fait plus rien (barre, Maj+P, touche multimédia, mini-lecteur, télécommande)', async () => {
  const p = panel();
  p.run('onUserPrev();');
  await p.run('ctl.prev()');
  assert.deepEqual(J(p.run('__log')), [], 'ni retour au début, ni titre d’avant');
  assert.deepEqual(J(p.run('__toasts')).map((t) => t.msg), ['Pas de retour en arrière pendant une émission.', 'Pas de retour en arrière pendant une émission.']);
  // Les boutons gardés par le pont : le message dit pourquoi.
  p.run("barBlocked('repeat'); barBlocked('shuffle');");
  assert.match(J(p.run('__toasts'))[2].msg, /^Lecture en boucle indisponible/);
  assert.match(J(p.run('__toasts'))[3].msg, /^Lecture aléatoire indisponible/);
  // Hors émission, le précédent est celui de YouTube Music.
  p.run("session.status = 'ended'; __log.length = 0;");
  await p.run('ctl.prev()');
  assert.deepEqual(J(p.run('__log')), ['ytPrev']);
});

// 2.70.0 (choix de Luc) : le titre n'est plus coupé ; il va jusqu'au bout, et le message propose « Passer ».
test('👎 : le titre est noté, va jusqu’au bout, sort de la file, et le message propose « Passer » et « Plus jamais … »', async () => {
  const p = panel();
  p.run("session.queue.push(__t('A'), Object.assign(__t('x'), { title: 'A - Remastered 2011', artist: 'Artiste A, Invité', key: 'autre' }));");
  await p.run('toggleDislike()');
  assert.ok(J(p.run('__log')).includes('rate vA dislike'));
  assert.ok(!J(p.run('__log')).includes('skip'), 'pas coupé');
  assert.equal(p.run("!!learn.disliked[C.keyOf('Artiste A', 'A')]"), true);
  assert.equal(p.run("session.queue.some((t) => t.key === C.keyOf('Artiste A', 'A'))"), false);
  assert.equal(p.run("session.queue.some((t) => t.key === 'autre')"), false, 'le même titre sous un autre nom aussi');
  const t = J(p.run('__toasts')).pop();
  assert.equal(t.msg, "Je n'aime pas : le titre va jusqu'au bout, puis il ne reviendra plus.");
  assert.equal(t.action, 'Passer | Plus jamais Artiste A');
  // « Passer » : le titre est coupé, s'il joue encore.
  p.run('__acts[0].fn();');
  assert.ok(J(p.run('__log')).includes('skip'));
});

test('👍 et 👎 donnés dans la barre de YouTube Music : les listes de Mood DJ suivent (sans passer le titre)', () => {
  const p = panel();
  p.run("likes = { items: [], at: 0 }; indexLikes(); learn.disliked = {};");
  p.run("onYtRated('vA', 'LIKE');");
  assert.equal(p.run("likedIds.has('vA')"), true);
  p.run("onYtRated('vA', 'INDIFFERENT');");
  assert.equal(p.run("likedIds.has('vA')"), false);
  p.run("onYtRated('vA', 'DISLIKE');");
  assert.equal(p.run("!!learn.disliked[C.keyOf('Artiste A', 'A')]"), true);
  assert.ok(!J(p.run('__log')).includes('skip'), 'YouTube Music a déjà noté : pas de second passage');
  p.run("onYtRated('vA', 'INDIFFERENT');");
  assert.equal(p.run("!!learn.disliked[C.keyOf('Artiste A', 'A')]"), false);
  // Un autre titre que celui qui passe : ignoré.
  p.run("onYtRated('vZ', 'LIKE');");
  assert.equal(p.run("likedIds.has('vZ')"), false);
});

test('« Mix de ce titre » dans l’onglet Ambiance quand le mini-lecteur n’est pas là et qu’aucune émission ne tourne', () => {
  const p = panel();
  assert.equal(p.run('mixCard()'), null, 'pendant une émission : non');
  p.run("session = null; panelEl = { hidden: false }; settings.panelFull = false;");
  assert.deepEqual(J(p.run("__tag(mixCard(), 'button').map(__own)")), ['Mix de ce titre']);
  assert.deepEqual(J(p.run("__cls(mixCard(), 'qt').concat(__cls(mixCard(), 'qa')).map(__own)")), ['A', 'Artiste A']);
  p.run('settings.panelFull = true; settings.hideYtBar = true;');
  assert.equal(p.run('mixCard()'), null, 'en pleine page, il est dans le mini-lecteur');
});

test('télécommande : « Terminer l’émission » puis « Continuer l’émission »', async () => {
  const p = panel();
  assert.equal(p.run('remoteState().session.finish'), 'ask');
  p.run("handleRemote({ cmd: 'finish' })");
  await new Promise((r) => setImmediate(r));
  assert.equal(p.run('session.finishAsked'), true);
  assert.equal(p.run('remoteState().session.finish'), 'asked');
});

test('2.61.1 : en pleine page aussi, la barre de YouTube Music est le lecteur ; la barre masquée revient une fois', async () => {
  const load = async (stored) => {
    const p = loadPanel();
    p.run(`var __saved = []; chrome = { runtime: { id: 'x', lastError: null }, storage: { local: {
      get: async () => (${JSON.stringify(stored)}), set: async (o) => { __saved.push(o); }, remove: () => {} } } };`);
    await p.run('loadAll()');
    return p;
  };
  // Nouvelle installation : la barre n'est pas masquée.
  let p = await load({});
  assert.equal(p.run('settings.hideYtBar'), false);
  // Installation d'avant (barre masquée, l'ancien défaut) : la barre revient, une fois.
  p = await load({ settings: { panelFull: true, hideYtBar: true } });
  assert.equal(p.run('settings.hideYtBar'), false);
  assert.equal(p.run('settings.oneBar'), true);
  assert.ok(p.run('__saved.some((o) => o.settings && o.settings.oneBar === true && o.settings.hideYtBar === false)'), 'enregistré');
  // Ensuite, le choix du mini-lecteur est gardé.
  p = await load({ settings: { panelFull: true, hideYtBar: true, oneBar: true } });
  assert.equal(p.run('settings.hideYtBar'), true);
});
