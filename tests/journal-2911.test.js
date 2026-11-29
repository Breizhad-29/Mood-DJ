'use strict';
// 2.48.1 : trois constats du journal du 29/11 (radio automatique, 13 h 28 à 14 h 27).
//  1. Le fondu enchaîné réel a échoué à chaque titre (14 sur 14), et la pause après trois échecs n'est jamais venue :
//     juste après l'ouverture du son, le second lecteur disait encore « lecture », ce qui remettait le compteur à zéro.
//     Le journal supposait aussi « aucun clic sur la page », alors que l'émission venait d'être lancée d'un clic.
//  2. Un choix d'animateur (« Nightcall ») est tombé au milieu d'un virage bossa nova.
//  3. Un titre introuvable disparaissait sans trace ; le journal ne disait ni la raison des titres, ni où finit le virage.
const test = require('node:test');
const assert = require('node:assert/strict');
const { loadPanel, loadBackground, loadCrossfade } = require('./helpers');

const J = (x) => JSON.parse(JSON.stringify(x));
const failLog = (c) => c.logs.filter((l) => /^fondu enchaîné impossible/.test(l.msg)).pop();

// Un essai comme dans le journal : le lecteur joue en muet, le son s'ouvre, l'état reçu dit encore « lecture » un
// instant, puis le lecteur revient à « pas démarré » (-1), sans changement d'état annoncé.
function refusedLikeJournal(c, vid) {
  c.vid = vid;
  c.now += 200e3;
  if (!c.api.xfadePrep(vid, 100).ok) return null;
  c.say('initialDelivery', { playerState: 1, currentTime: 102, muted: true, volume: 100 });
  c.tick();
  c.say('infoDelivery', { muted: false, volume: 5 });
  c.tick();
  c.say('infoDelivery', { playerState: -1 });
  for (let k = 0; k < 30 && !c.api.X.err; k++) c.tick();
  c.tick();
  const log = failLog(c);
  c.api.xfadeDrop();
  return log;
}

test('fondu enchaîné refusé comme le 29/11 : le compteur monte, et la pause d’une demi-heure arrive au troisième échec', () => {
  const c = loadCrossfade();
  const logs = ['v1', 'v2', 'v3'].map((v) => refusedLikeJournal(c, v));
  assert.deepEqual(logs.map((l) => l.data.echecs_de_suite), [1, 2, 3]);
  assert.ok(logs.every((l) => !/son accepté/.test(l.data.suite)));
  // Quatrième titre : plus de second lecteur (fondu habituel), et c'est dit une seule fois.
  c.vid = 'v4';
  assert.equal(c.api.xfadePrep('v4', 50).ok, false);
  assert.equal(c.api.X.frame, null);
  c.vid = 'v5';
  c.api.xfadePrep('v5', 50);
  assert.equal(c.logs.filter((l) => /trois échecs de suite, plus de second lecteur pendant 30 minutes/.test(l.msg)).length, 1);
});

test('fondu enchaîné : abonnement aux évènements du lecteur intégré, une fois, dès sa première réponse', () => {
  const c = loadCrossfade();
  const subs = () => c.sent.filter((m) => m.event === 'command' && m.func === 'addEventListener').map((m) => m.args[0]);
  c.vid = 'v1';
  c.api.xfadePrep('v1', 100);
  assert.deepEqual(subs(), [], 'pas avant que le lecteur réponde');
  c.say('initialDelivery', { playerState: 3 });
  c.say('infoDelivery', { playerState: 1, currentTime: 102 });
  c.say('onStateChange', 1);
  assert.deepEqual(subs(), ['onStateChange', 'onError', 'onAutoplayBlocked']);
  // Les changements d'état entrent dans le détail du journal.
  assert.match(c.api.X.states.join(' · '), /état 1/);
  // Le second lecteur du titre suivant est un nouveau lecteur : il faut s'y abonner aussi.
  c.api.xfadeDrop();
  c.vid = 'v2';
  c.api.xfadePrep('v2', 100);
  c.say('initialDelivery', { playerState: 1, currentTime: 102 });
  assert.equal(subs().length, 6);
});

test('fondu enchaîné : un blocage signalé par le lecteur arrête l’essai tout de suite, et le journal dit pourquoi', () => {
  // La page a reçu un clic (l'émission a été lancée depuis le panneau) et l'iframe a le droit de jouer :
  // le refus vient d'ailleurs, et le journal ne doit plus supposer « aucun clic ».
  const c = loadCrossfade({ navigator: { userActivation: { hasBeenActive: true } }, policy: true });
  c.vid = 'v1';
  c.api.xfadePrep('v1', 100);
  c.say('initialDelivery', { playerState: 1, currentTime: 102, muted: true });
  c.tick();
  c.say('onAutoplayBlocked', null);
  c.tick();
  c.tick();
  const log = failLog(c);
  assert.equal(log.msg, 'fondu enchaîné impossible : lecture avec le son refusée par le navigateur (alors que la page a bien reçu un clic), blocage signalé par le lecteur YouTube');
  assert.equal(log.data.essais, 1, 'pas de relance inutile');
  assert.deepEqual([log.data.clic_sur_la_page, log.data.lecture_auto_permise, log.data.bloque_signale, log.data.onglet_cache], [true, true, true, false]);
  assert.match(log.data.suite, /son ouvert · [0-9.]+s:lecture bloquée par le navigateur$/);
  assert.match(c.api.xfadeGo(3).reason, /alors que la page a bien reçu un clic/);
  // Les autres causes : aucun clic sur la page ; un droit de jouer que la page ne transmet pas ; rien de connu.
  const cause = (opts) => refusedLikeJournal(loadCrossfade(opts), 'x').msg;
  assert.match(cause({ navigator: { userActivation: { hasBeenActive: false } } }), /refusée par le navigateur \(aucun clic sur la page depuis son ouverture\)$/);
  assert.match(cause({ navigator: { userActivation: { hasBeenActive: true } }, policy: false }), /\(la page YouTube Music ne transmet pas au lecteur intégré le droit de jouer avec le son\)$/);
  assert.equal(cause({}), 'fondu enchaîné impossible : lecture avec le son refusée par le navigateur');
  // Bloqué avant même l'ouverture du son : pas d'attente de quinze secondes.
  const d = loadCrossfade();
  d.vid = 'v2';
  d.api.xfadePrep('v2', 100);
  d.say('initialDelivery', { playerState: -1 });
  d.say('onAutoplayBlocked', null);
  d.tick();
  d.tick();
  assert.equal(failLog(d).msg, 'fondu enchaîné impossible : lecture bloquée par le navigateur avant même l’ouverture du son');
});

test('fondu enchaîné : un second lecteur resté muet n’est jamais pris pour bon ; le son lui est redemandé', () => {
  const c = loadCrossfade();
  c.vid = 'v1';
  c.api.xfadePrep('v1', 100);
  c.say('initialDelivery', { playerState: 1, currentTime: 102, muted: true });
  c.tick();
  const unmutes = () => c.sent.filter((m) => m.func === 'unMute').length;
  assert.equal(unmutes(), 1);
  for (let k = 0; k < 8; k++) c.tick();
  assert.notEqual(c.api.X.phase, 'ready');
  assert.equal(c.api.X.soundOk, false);
  assert.ok(unmutes() >= 2, 'le son est redemandé à la relance');
  for (let k = 0; k < 20 && !c.api.X.err; k++) c.tick();
  c.tick();
  assert.match(failLog(c).msg, /lecture avec le son refusée par le navigateur/);
  assert.equal(failLog(c).data.muet, true);
});

// Une radio automatique de test, avec un virage en route.
const PICKS = "Object.assign(settings, PRESET_JEFF_LAETI, { radio: true, claudeAnnounce: true, voiceEngine: 'gemini', duo: true, hostPicks: 30, aiPower: 'normal', programme: false });" +
  "hasKey = true; hasGemini = true; hasGemini1 = true; learn = { skips: {}, banned: {}, recent: [], disliked: {} }; bannedCache = null; showHistory = [];" +
  "var __logs = []; dlog = (cat, msg, data) => { __logs.push({ cat, msg, data: JSON.parse(JSON.stringify(data === undefined ? null : data)) }); };" +
  "render = () => {}; store = () => {}; toast = () => {};" +
  "var __asked = 0; var __during = null; claude = async (action) => { if (action !== 'hostpick') return {}; __asked++; if (__during) __during(); return { title: 'Nightcall', artist: 'Kavinsky', why: 'un appel de nuit', energy: 3 }; };" +
  "call = async (m) => (m === 'search' ? [{ videoId: 'pk1', title: 'Nightcall', artists: ['Kavinsky'], type: 'MUSIC_VIDEO_TYPE_ATV', duration: 257 }] : null);" +
  "var __t = (x, cap) => ({ key: 'k' + x, title: 'Titre ' + x, artist: 'Artiste ' + x, videoId: 'v' + x, duration: 200, inTurn: cap || '' });" +
  "var s = newSession(autoSnap(Object.assign(clone(DEFAULT_SEL), { source: 'auto', format: 'generaliste', liberty: 50 })), {}); session = s; s.status = 'playing';" +
  "s.picks = { since: 10, n: 0, last: '' };";

test('choix des animateurs : aucun pendant un virage de la radio automatique ; il revient juste après', async () => {
  const p = loadPanel();
  p.run(PICKS + "s.auto.whim = { cap: 'bossa nova', by: 'Jeff', sent: true, landed: true };" +
    "s.queue = [__t('B1', 'bossa nova'), __t('B2', 'bossa nova'), __t('B3', 'bossa nova'), __t('S')];");
  assert.equal(p.run('autoTurnBusy(s)'), true);
  await p.run('maybePlanPick(s)');
  await p.run('maybePlanPick(s)');
  assert.equal(p.run('__asked'), 0, 'personne ne choisit pendant le virage');
  assert.equal(p.run('s.queue.some((t) => t.pick)'), false);
  assert.equal(J(p.run("__logs.filter((l) => /repoussé/.test(l.msg))")).length, 1, 'dit une fois par virage');
  // Les titres du virage sont passés : le choix revient, sans attendre.
  p.run("s.queue = [__t('S'), __t('R1'), __t('R2'), __t('R3')];");
  assert.equal(p.run('autoTurnBusy(s)'), false);
  await p.run('maybePlanPick(s)');
  assert.equal(p.run('__asked'), 1);
  assert.equal(p.run("s.queue.findIndex((t) => t.pick)"), 3, 'glissé après les titres verrouillés');
  // Hors radio automatique, ou sans virage, rien ne change.
  p.run('s.auto.whim = null;');
  assert.equal(p.run('autoTurnBusy(s)'), false);
  assert.equal(p.run('autoTurnBusy(newSession(clone(DEFAULT_SEL), {}))'), false);
});

test('choix des animateurs : une envie annoncée, bloc pas encore arrivé, compte déjà comme un virage ; un choix fait pendant est écarté', async () => {
  const p = loadPanel();
  p.run(PICKS + "s.queue = [__t('A'), __t('B'), __t('C'), __t('D')];");
  // L'envie est dite pendant que l'animateur cherche son titre : le choix n'entre pas en file.
  p.run("__during = () => { s.auto.whim = { cap: 'yéyé', by: 'Laeti', sent: false, landed: false }; };");
  await p.run('maybePlanPick(s)');
  assert.equal(p.run('__asked'), 1);
  assert.equal(p.run('s.queue.some((t) => t.pick)'), false);
  assert.equal(p.run("s.usedKeys.has(C.keyOf('Kavinsky', 'Nightcall'))"), false, 'le titre pourra revenir');
  const drop = J(p.run("__logs.find((l) => /écarté : un virage est en route/.test(l.msg))"));
  assert.deepEqual(drop.data, { titre: 'Nightcall — Kavinsky', virage: 'yéyé' });
  // Le bloc du virage n'est pas encore arrivé : toujours en route.
  assert.equal(p.run('autoTurnBusy(s)'), true);
  // La programmation abandonne le virage (catalogue intégré) : plus rien n'attend.
  p.run("s.auto.whim.landed = true;");
  assert.equal(p.run('autoTurnBusy(s)'), false);
  // Le compteur est resté prêt : le choix suivant n'attend pas trois titres de plus.
  p.run('__during = null;');
  await p.run('maybePlanPick(s)');
  assert.equal(p.run('__asked'), 2);
  assert.equal(p.run('s.queue.some((t) => t.pick)'), true);
});

// La fausse IA de programmation, et un YouTube Music où certains titres manquent.
const AUTO = "var __logs = []; dlog = (cat, msg, data) => { __logs.push({ cat, msg, data: JSON.parse(JSON.stringify(data === undefined ? null : data)) }); };" +
  "toast = () => {}; render = () => {}; store = () => {}; applySound = () => {}; settings.uiLang = 'fr'; hasKey = true; showHistory = [];" +
  "learn = { skips: {}, banned: {}, recent: [], disliked: {} }; bannedCache = null;" +
  "var __blocks = []; var __n = 0; var __missing = [];" +
  "var __blk = (names, marks) => ({ thread: 'fil du bloc', tracks: names.map((x, i) => Object.assign({ artist: 'Artiste ' + x, title: 'Titre ' + x, energy: 3, year: 1980, style: 'rock', why: 'raison de ' + x }, marks ? { virage: marks[i] } : {})) });" +
  "claude = async (action) => (action === 'autoblock' ? (__blocks.shift() || { thread: '', tracks: [] }) : {});" +
  "resolveTrack = async (t) => (__missing.includes(t.title) ? null : { videoId: 'v' + (++__n), duration: 200, type: '' });" +
  "var __new = (extra) => { var s = newSession(autoSnap(Object.assign(clone(DEFAULT_SEL), { source: 'auto' }, extra || {})), {}); session = s; s.status = 'playing'; return s; };";

test('journal : chaque titre programmé avec sa raison, et ceux du virage marqués (par l’IA, sinon les premiers du bloc)', async () => {
  const p = loadPanel();
  p.run(AUTO + "var s = __new({ format: 'generaliste', liberty: 50 }); s.auto.whim = { cap: 'bossa nova', by: 'Jeff', idea: '', sent: false, landed: false };" +
    "__blocks = [__blk(['P', 'B1', 'B2', 'B3', 'B4', 'S', 'R'], [true, true, true, true, true, false, false])];");
  assert.equal(await p.run('fetchAutoBlock(s, 10)'), 7);
  const log = J(p.run("__logs.find((l) => l.msg === 'bloc programmé')"));
  assert.equal(log.data.virage, 'bossa nova');
  assert.deepEqual(log.data.titres.slice(0, 2), ['Artiste P – Titre P [virage] : raison de P', 'Artiste B1 – Titre B1 [virage] : raison de B1']);
  assert.equal(log.data.titres[5], 'Artiste S – Titre S : raison de S');
  // L'IA a marqué cinq titres : c'est ce qu'elle a programmé qui compte (le cran en demandait trois).
  assert.equal(p.run("s.pool.filter((t) => t.inTurn === 'bossa nova').length"), 5);
  assert.equal(p.run("s.pool.filter((t) => t.turn).map((t) => t.title).join()"), 'Titre P', 'le premier titre ouvre toujours le virage');
  // Sans marque de l'IA : les premiers du bloc, autant que le cran en demande (« Quelques envies » : trois).
  const q = loadPanel();
  q.run(AUTO + "var s = __new({ format: 'generaliste', liberty: 50 }); s.auto.whim = { cap: 'yéyé', sent: false, landed: false }; __blocks = [__blk(['A', 'B', 'C', 'D', 'E'])];");
  await q.run('fetchAutoBlock(s, 10)');
  assert.deepEqual(J(q.run('s.pool.map((t) => t.inTurn)')), ['yéyé', 'yéyé', 'yéyé', '', '']);
  // Sans virage, aucune marque.
  q.run("__blocks = [__blk(['F', 'G'])];");
  await q.run('fetchAutoBlock(s, 10)');
  assert.deepEqual(J(q.run('s.pool.slice(-2).map((t) => t.inTurn)')), ['', '']);
  assert.deepEqual(J(q.run("__logs.filter((l) => l.msg === 'bloc programmé').pop().data.titres")), ['Artiste F – Titre F : raison de F', 'Artiste G – Titre G : raison de G']);
});

test('journal : un titre de l’IA introuvable sur YouTube Music est noté, puis écarté', async () => {
  const p = loadPanel();
  p.run(AUTO + "__missing = ['Titre B']; __blocks = [__blk(['A', 'B', 'C', 'D', 'E', 'F', 'G']), __blk(['H', 'I', 'J'])]; var s = __new({ format: 'rock' });");
  await p.run('ensureQueue()');
  const queued = J(p.run('s.queue.map((t) => t.title)'));
  assert.ok(queued.includes('Titre A') && queued.includes('Titre C'));
  assert.ok(!queued.includes('Titre B'));
  const miss = J(p.run("__logs.filter((l) => /introuvable/.test(l.msg))"));
  assert.equal(miss.length, 1);
  assert.deepEqual([miss[0].cat, miss[0].msg, miss[0].data], ['auto', 'titre introuvable sur YouTube Music, écarté', { artiste: 'Artiste B', titre: 'Titre B', bloc: 1 }]);
});

test('consignes du programmateur : marquer les titres du virage ; la réponse garde la marque quand l’IA la donne', async () => {
  const bg = loadBackground();
  const base = { format: 'Généraliste', brief: 'radio généraliste', liberty: 50, count: 10, last: [], exclude: [] };
  assert.match(bg.run('buildAutoPrompt')(Object.assign({}, base, { whim: { cap: 'bossa nova', stay: 3 } })), /Marque « virage » à true pour ces 3 titres, et à false pour les suivants\./);
  assert.match(bg.run('buildAutoPrompt')(Object.assign({}, base, { whim: { cap: 'bossa nova', stay: 10 } })), /Marque « virage » à true pour chaque titre\./);
  assert.doesNotMatch(bg.run('buildAutoPrompt')(base), /Marque « virage »/);
  assert.equal(bg.run('AUTO_TOOL.input_schema.properties.titres.items.properties.virage.type'), 'boolean');
  bg.run("callText = async () => ({ content: [{ type: 'tool_use', input: { fil: 'f', titres: [" +
    "{ artiste: 'A', titre: 'T1', energie: 2, pourquoi: 'p', virage: true }, { artiste: 'B', titre: 'T2', energie: 2, pourquoi: 'q', virage: false }, { artiste: 'C', titre: 'T3', energie: 2, pourquoi: 'r' }] } }] });");
  const r = J(await bg.run('programBlock')(base));
  assert.deepEqual(r.tracks.map((t) => ('virage' in t ? t.virage : 'absent')), [true, false, 'absent']);
});
