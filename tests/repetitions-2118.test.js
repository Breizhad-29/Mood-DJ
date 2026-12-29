'use strict';
// 2.78.1 (Luc, 29 décembre, 21 h 18 : « répétition ? ») : Blood Upon the Snow à 19 h 54 puis à 21 h 17, malgré la règle
// des 24 heures, parce que la page avait été rechargée pendant le titre ; et à l'antenne, la même arrivée en retard au
// micro pour ouvrir trois émissions, le gag dit avec la phrase même de la fiche, « t'arrives pile », « je file ».
const test = require('node:test');
const assert = require('node:assert/strict');
const { loadPanel, loadBackground } = require('./helpers');

const NOW = Date.now;
const RND = Math.random;
test.afterEach(() => { Date.now = NOW; Math.random = RND; });
const J = (x) => JSON.parse(JSON.stringify(x === undefined ? null : x));

const SETUP = "store = () => {}; dlog = () => {}; render = () => {}; callSafe = async () => ({ ok: true }); maybePlanPick = () => {}; logPickOutcome = () => {};" +
  "var __at = 1.8e12; Date.now = () => __at; learn.plays = {}; learn.recent = [];" +
  "var __trk = (a, t, extra) => Object.assign({ key: C.keyOf(a, t), artist: a, title: t, energy: 3, duration: 285, playAt: __at }, extra || {});" +
  "var __show = (id) => ({ id, sel: clone(DEFAULT_SEL), queue: [], played: [], lastLines: [], startedAt: __at, variety: {} });" +
  "var __s = __show('s1'); session = __s; var __hozier = __trk('Hozier', 'Blood Upon the Snow');";

test('un titre commencé puis coupé par un rechargement de la page ne revient pas dans les 24 heures', () => {
  const p = loadPanel();
  p.run(SETUP + '__s.current = __hozier; onTrackStarted(__s, __hozier);');
  // Rien après : la page se ferme pendant le titre. Ce qui reste, c'est ce qui était enregistré.
  p.run("learn = JSON.parse(JSON.stringify(learn)); __at += 83 * 60e3; var __s2 = __show('s2'); session = __s2;");
  assert.equal(p.run("heardFilter(__s2)(__trk('Hozier', 'Blood Upon the Snow'))"), true);
  assert.equal(p.run("heardFilter(__s2)(__trk('Hozier', 'Too Sweet'))"), false);
  p.run('__at += 24 * 3600e3;');
  assert.equal(p.run("heardFilter(__s2)"), null);
});

test('le titre en cours est écarté tout de suite, même si la liste des titres entendus venait d’être lue', () => {
  const p = loadPanel();
  p.run(SETUP + "remember(__trk('Queen', 'Innuendo')); heardFilter(__s); __at += 5000; __s.current = __hozier; __hozier.playAt = __at; onTrackStarted(__s, __hozier);");
  assert.equal(p.run("heardFilter(__s)(__trk('Hozier', 'Blood Upon the Snow'))"), true);
});

test('un passage n’est compté qu’une fois, au début ; repasser le même titre compte à nouveau', () => {
  const p = loadPanel();
  p.run(SETUP + '__s.current = __hozier; onTrackStarted(__s, __hozier); __at += 285e3; remember(__hozier);');
  assert.equal(p.run('learn.plays[__hozier.key].length'), 1);
  assert.equal(p.run("learn.plays['a:' + C.artistKey('Hozier')].length"), 1);
  assert.equal(p.run('learn.recent.length'), 1);
  p.run('__at += 86400e3 * 2; __hozier.playAt = __at; onTrackStarted(__s, __hozier); __at += 285e3; remember(__hozier);');
  assert.equal(p.run('learn.plays[__hozier.key].length'), 2);
});

test('un titre lancé par l’auditeur garde sa règle, et un titre jamais démarré est toujours noté à sa fin', () => {
  const p = loadPanel();
  p.run(SETUP + "var __g = __trk('Invité', 'Titre', { guest: true }); __s.current = __g; onTrackStarted(__s, __g);");
  assert.equal(p.run('Object.keys(learn.plays).length'), 0);
  p.run('remember(__hozier);');
  assert.equal(p.run('learn.plays[__hozier.key].length'), 1);
});

test('le clin d’œil « déjà passé n fois » ne compte pas le passage en cours', () => {
  const p = loadPanel();
  p.run(SETUP + 'Math.random = () => 0; learn.plays[__hozier.key] = [__at - 9e8, __at - 5e8]; onTrackStarted(__s, __hozier);');
  assert.equal(p.run('statsFor(__s, __hozier, __at)'), '');
  p.run('learn.plays[__hozier.key].unshift(__at - 1.2e9);');
  assert.match(p.run('statsFor(__s, __hozier, __at)'), /déjà passé 3 fois/);
});

test('une ouverture où l’on arrive au micro en parlant se repose une semaine, d’une émission à l’autre', () => {
  const p = loadPanel();
  p.run(SETUP + "Object.assign(settings, { micDistance: 'auto', voiceEngine: 'gemini' }); hasGemini = true; hasKey = true; airLog = cleanAirLog({});");
  const plan = (kind) => J(p.run("micPlanFor(__show('x'), '" + kind + "', 'expressif', { duo: true, opener: 'A' }, () => 0.1)"));
  assert.deepEqual(plan('intro'), { cue: 'entree', who: 'A' });
  p.run('airLog.entree = __at; airLog = cleanAirLog(JSON.parse(JSON.stringify(airLog))); __at += 6 * 86400e3;');
  assert.equal(plan('intro'), null);
  assert.ok(plan('interlude'), 'les interventions suivantes ne sont pas concernées');
  p.run('__at += 2 * 86400e3;');
  assert.deepEqual(plan('intro'), { cue: 'entree', who: 'A' });
});

test('une ouverture en arrivant au micro est datée quand elle passe à l’antenne, et elle seule', async () => {
  const p = loadPanel();
  p.run(SETUP + "speak = async () => {}; radioLog = () => {}; wavSeconds = () => 3; scheduleSfx = () => {}; call = async () => ({ ok: true }); statNote = () => null; airLog = cleanAirLog({});");
  const say = (kind) => p.run("(async () => { await sayIt({ kind: '" + kind + "', text: 'Bonsoir à vous.', audio: 'x', micStaged: true, s: __s, segs: null, sfx: [] }); return airLog.entree; })()");
  assert.equal(await say('interlude'), 0);
  assert.equal(await say('intro'), 1.8e12);
});

test('les phrases d’arrivée et de passage éclair déjà dites se reposent, d’une émission à l’autre', () => {
  const p = loadPanel();
  p.run(SETUP + 'learn.formulas = {};');
  const said = ['Moi, depuis le couloir, je cherche encore. Bon, je m’assois.', "Arthur ! Monte, t'arrives pile pour nous départager.", 'Je file avant que ça tourne au procès.'];
  const again = ["T'as commencé sans moi ? Je m'installe.", 'Entre, tu arrives pile pour la suite.', 'Allez, je file.'];
  for (const t of again) assert.equal(p.run('stockFormula(' + JSON.stringify(t) + ')'), null);
  for (const t of said) p.run('noteFormulas(' + JSON.stringify(t) + ')');
  p.run('__at += 3 * 86400e3;');
  for (const t of again) assert.equal(p.run('stockFormula(' + JSON.stringify(t) + ').why'), 'formule', t);
  assert.ok(J(p.run('stockResting()')).includes('tu arrives pile pour'));
  for (const t of ['Il installe sa caméra.', 'On empile les disques.', 'La file d’attente.']) assert.equal(p.run('stockFormula(' + JSON.stringify(t) + ')'), null, t);
  p.run('__at += 5 * 86400e3;');
  for (const t of again) assert.equal(p.run('stockFormula(' + JSON.stringify(t) + ')'), null);
});

// L'IA reçoit l'idée du gag, pas la phrase donnée en exemple dans la fiche.
const gagLine = async (gag) => {
  const bg = loadBackground();
  await bg.run("writeAnnouncement({ kind: 'interlude', host: 'Ana', hostGender: 'femme', cohost: 'Tom', cohostGender: 'homme', duo: true, lang: 'fr', next: 'X de Y'," +
    ' focus: { tic: null, rest: [], facet: null, gag: ' + JSON.stringify(gag) + ", hasGags: true, mood: { A: '', B: '' } } })");
  return (bg.__calls[0].body.messages[0].content.match(/Running gag de l'émission[^\n]*/) || [''])[0];
};
test('le running gag est demandé avec des mots nouveaux, sans la phrase d’exemple de la fiche', async () => {
  const a = await gagLine('le compteur de cafés (Ana annonce un chiffre, Tom corrige : « Cinquième, An’. »)');
  assert.match(a, /avec des mots nouveaux/);
  assert.match(a, /le compteur de cafés \(Ana annonce un chiffre, Tom corrige\)/);
  assert.doesNotMatch(a, /Cinquième/);
  // Un gag qui n'est qu'une phrase, ou une phrase citée sans deux-points, reste entier.
  assert.match(await gagLine('Tom : « Je l’avais dit, moi, dès le début »'), /Je l’avais dit/);
  assert.match(await gagLine('il répète « encore un café » à chaque pause'), /encore un café/);
});

test('l’arrivée au micro d’un animateur ne demande plus de raconter qu’il s’installe', () => {
  const bg = loadBackground();
  for (const duo of [true, false]) {
    const l = bg.run("micPlanLines({ duo: " + duo + ", tags: true, mic: true, host: 'Ana', cohost: 'Tom', micPlan: { cue: 'entree', who: 'A' } })").join(' ');
    assert.match(l, /en marchant \(sans raconter qu'il prend place\)/);
    assert.doesNotMatch(l, /s'installe/);
  }
});
