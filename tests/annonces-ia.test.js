'use strict';
// 2.58 : les annonces « Au choix de l'IA » (demandé par Luc le 3 décembre). Au lieu de « à chaque titre » ou « un titre
// sur trois », l'IA écrit tous les six titres environ le conducteur des prochains enchaînements : pour chacun, la parole
// ou la musique seule ; en « Carte blanche », aussi la forme (annonce sur le fondu ou interlude) et le contenu. « Selon
// ma formule », le contenu suit « De quoi ils parlent » et les pauses suivent « Interludes ». Mood DJ place lui-même les
// interventions obligatoires et tient le garde-fou choisi par Luc : jamais plus de 4 titres d'affilée sans voix.
const test = require('node:test');
const assert = require('node:assert/strict');
const { loadPanel, loadBackground, FAKE_DOM } = require('./helpers');

const J = (x) => JSON.parse(JSON.stringify(x));
const flush = async () => { for (let i = 0; i < 20; i++) await new Promise((r) => setImmediate(r)); };

test('consignes du conducteur : le moment seul selon la formule, tout en carte blanche, et le garde-fou de 4 titres', () => {
  const bg = loadBackground();
  const tracks = [{ title: 'Back In Black', artist: 'AC/DC', year: 1980, energy: 5, must: '' }, { title: 'Hells Bells', artist: 'AC/DC', year: 1980, energy: 4, must: 'dédicace' }];
  const base = { mode: 'formule', duo: true, ambiance: 'Rock · soirée', moment: 'Soirée', time: '21 h 10', silent: 2, maxSilent: 3, games: true,
    past: [{ title: 'Thunderstruck', artist: 'AC/DC', kind: 'annonce', cat: 'titres' }, { title: 'T.N.T.', artist: 'AC/DC', kind: '' }, { title: 'Tush', artist: 'ZZ Top', kind: '', planned: true }], tracks };
  const f = bg.run('buildConducteurPrompt')(base);
  assert.match(f, /Tu es le réalisateur d'une émission de radio musicale\. Tu écris le conducteur/);
  assert.match(f, /si les deux animateurs prennent la parole, ou si la musique enchaîne seule/);
  assert.match(f, /RÈGLE ABSOLUE : jamais plus de 4 titres d'affilée sans que personne ne parle, donc au plus 3 enchaînements sans voix de suite\. Il y en a déjà 2 juste avant/);
  assert.match(f, /Tu ne choisis que le moment : la forme et le contenu de chaque intervention sont décidés ailleurs/);
  assert.doesNotMatch(f, /CARTE BLANCHE/);
  assert.match(f, /- avant « Thunderstruck » de AC\/DC : parole\n- avant « T\.N\.T\. » de AC\/DC : musique seule\n- avant « Tush » de ZZ Top : musique seule \(prévu\)/);
  assert.match(f, /1\. avant « Back In Black » de AC\/DC \(1980\), énergie 5 sur 5\n2\. avant « Hells Bells » de AC\/DC \(1980\), énergie 4 sur 5 : intervention obligatoire \(dédicace\), mets parle à true/);
  const c = bg.run('buildConducteurPrompt')(Object.assign({}, base, { mode: 'libre', silent: 0, games: false }));
  assert.match(c, /CARTE BLANCHE : pour chaque intervention, choisis aussi la forme et le contenu\./);
  assert.match(c, /« annonce » \(courte, sur le fondu entre les deux titres\) ou « interlude »/);
  assert.match(c, /« bavardage » \(hors musique[^\n]*Pas de jeu cette fois\./);
  assert.doesNotMatch(c, /« jeux »/);
  assert.match(c, /- avant « Thunderstruck » de AC\/DC : annonce, titres/);
  assert.match(c, /quelqu'un vient de parler/);
  assert.match(bg.run('buildConducteurPrompt')(Object.assign({}, base, { mode: 'libre' })), /« jeux » \(un vrai ou faux sur le titre qui arrive\)/);
  // L'outil, aussi pour Gemini (les listes de choix passent), et la dépense comptée avec les textes.
  const g = J(bg.run('toGeminiSchema(CONDUCTEUR_TOOL.input_schema)'));
  assert.deepEqual(g.properties.enchainements.items.properties.forme.enum, ['annonce', 'interlude']);
  assert.equal(g.properties.enchainements.items.properties.parle.type, 'BOOLEAN');
  assert.equal(bg.run('PAID_ACTIONS.conducteur'), 'texte');
});

test('réponse du conducteur : nettoyée (numéros hors liste, doublons, jeu interdit, formule sans forme ni contenu)', async () => {
  const bg = loadBackground();
  bg.__in = [{ i: 1, parle: false }, { i: 2, parle: true, forme: 'interlude', contenu: 'jeux', idee: ' garder « l’histoire » ' }, { i: 2, parle: false }, { i: 9, parle: true }, { i: 3, parle: 'true', forme: 'x', contenu: 'bavardage' }];
  bg.run("callText = async (body) => { __calls.push({ body }); return { content: [{ type: 'tool_use', input: { enchainements: __in } }] }; };");
  const tracks = [{ title: 'A', artist: 'X' }, { title: 'B', artist: 'Y' }, { title: 'C', artist: 'Z' }];
  let r = J(await bg.run('conducteurPlan')({ mode: 'libre', games: false, tracks }));
  assert.deepEqual(r.steps, [
    { i: 1, talk: false, form: 'annonce', cat: '', idea: '' },
    { i: 2, talk: true, form: 'interlude', cat: '', idea: 'garder l’histoire' },
    { i: 3, talk: true, form: 'annonce', cat: 'bavardage', idea: '' }]);
  assert.equal(bg.__calls[0].body.tool_choice.name, 'conducteur');
  r = J(await bg.run('conducteurPlan')({ mode: 'libre', games: true, tracks }));
  assert.equal(r.steps[1].cat, 'jeux');
  r = J(await bg.run('conducteurPlan')({ mode: 'formule', games: true, tracks }));
  assert.deepEqual(r.steps.map((x) => [x.talk, x.form, x.cat, x.idea]), [[false, '', '', ''], [true, '', '', ''], [true, '', '', '']]);
  // L'intention du conducteur arrive dans la consigne de l'intervention.
  const bg2 = loadBackground();
  await bg2.run("writeAnnouncement({ kind: 'talkover', host: 'Jeff', cohost: 'Laeti', duo: true, turns: 3, next: 'Hells Bells de AC/DC', conducteur: 'garder l’histoire de la cloche' })");
  assert.match(bg2.__calls[0].body.messages[0].content, /CE QUE LE CONDUCTEUR DE L'ÉMISSION A PRÉVU POUR CE MOMENT : « garder l’histoire de la cloche »/);
});

// Une émission de test : huit titres en file ; la fausse IA rend le conducteur voulu (__plans) et note ce qu'on lui envoie.
const STUB = "dlog = (c, m, d) => { __logs.push({ c, m, d }); }; var __logs = []; render = () => {}; store = () => {}; settings.uiLang = 'fr';" +
  "Object.assign(settings, { radio: true, radioFreq: 'ia', iaFreedom: 'formule', claudeAnnounce: true, interludes: 0, rhythm: 'naturel', guestFreq: 0, hostPicks: 0, voiceEngine: 'systeme', duo: false }); hasKey = true;" +
  "var __asked = []; var __plans = []; claude = async (action, payload) => { if (action !== 'conducteur') return {}; __asked.push(JSON.parse(JSON.stringify(payload))); var p = __plans.shift(); if (p === '!') throw new Error('panne'); return { steps: p || [] }; };" +
  "var __t = (k) => ({ key: 'k' + k, title: 'Titre ' + k, artist: 'Artiste ' + k, energy: 3, year: 1990 });" +
  "var __s = { id: 's1', sel: clone(DEFAULT_SEL), queue: [1, 2, 3, 4, 5, 6, 7, 8].map(__t), played: [], lastLines: [], startedAt: Date.now(), transitions: 0, status: 'playing' }; session = __s;" +
  // Un enchaînement réel : le titre en tête de file démarre (comme advance()).
  "var __go = (reason) => { var nx = __s.queue.shift(); __s.transitions++; var k = announceKind(__s, __s.transitions, reason || 'ended', false, nx); __s.current = nx; return k || 'rien'; };" +
  "var __steps = (list) => list.map((x, i) => Object.assign({ i: i + 1 }, typeof x === 'boolean' ? { talk: x } : x));";

test('selon la formule : l’IA choisit le moment ; le garde-fou la fait parler au 4e enchaînement muet', async () => {
  const p = loadPanel();
  p.run(STUB + "__plans.push(__steps([false, true, false, false, false, false]));");
  // L'intro : l'émission démarre, et le conducteur est demandé tout de suite.
  assert.equal(p.run("announceKind(__s, 0, 'start', false, __s.queue.shift())"), 'intro');
  await flush();
  const a = J(p.run('__asked[0]'));
  assert.equal(a.mode, 'formule');
  assert.deepEqual(a.tracks.map((t) => t.title), ['Titre 2', 'Titre 3', 'Titre 4', 'Titre 5', 'Titre 6', 'Titre 7']);
  assert.deepEqual([a.silent, a.maxSilent, a.past.length], [0, 3, 0]);
  assert.ok(J(p.run('__logs')).some((l) => l.m === 'conducteur' && l.d.enchainements[1] === 'Titre 3 : parole'));
  // Le conducteur est suivi : rien, une annonce, puis trois enchaînements muets ; au quatrième, le garde-fou.
  assert.deepEqual(['__go()', '__go()', '__go()', '__go()', '__go()', '__go()'].map((x) => p.run(x)), ['rien', 'talkover', 'rien', 'rien', 'rien', 'talkover']);
  assert.ok(J(p.run('__logs')).some((l) => /placée par Mood DJ \(garde-fou\)/.test(l.m)));
  // Un nouveau conducteur a été demandé en route, avec ce qui s'est passé et le bon compte de titres muets.
  await flush();
  const b = J(p.run('__asked[1]'));
  assert.ok(b, 'deuxième conducteur');
  assert.ok(b.past.length >= 3);
  assert.deepEqual(b.past.slice(0, 2).map((x) => x.kind), ['', 'annonce']);
});

test('carte blanche : la forme et le contenu du conducteur, et son intention transmise', async () => {
  const p = loadPanel();
  p.run(STUB + "settings.iaFreedom = 'libre'; settings.talkMix = { titres: 100, anecdotes: 0, discussions: 0, jeux: 0, bavardage: 0 };" +
    "__plans.push(__steps([{ talk: true, form: 'interlude', cat: 'bavardage', idea: 'bavardage après le titre calme' }, false, { talk: true, form: 'annonce', cat: 'discussions' }, false, false, false]));");
  p.run("announceKind(__s, 0, 'start', false, __s.queue.shift())");
  await flush();
  assert.equal(J(p.run('__asked[0]')).mode, 'libre');
  // Le contenu vient du conducteur, pas de la répartition (100 % de présentations ici).
  const plan = J(p.run("planAnnouncement(__s, 'interlude', __t(1), __s.queue[0], Date.now(), null, 0, false)"));
  assert.equal(plan.cat, 'bavardage');
  assert.equal(plan.free, true);
  assert.equal(p.run("__go()"), 'interlude');
  assert.equal(p.run("__go()"), 'rien');
  const plan3 = J(p.run("planAnnouncement(__s, 'talkover', __t(3), __s.queue[0], Date.now(), null, 0, false)"));
  assert.equal(plan3.cat, 'discussions');
  assert.equal(p.run("__go()"), 'talkover');
  // Une intervention obligatoire (dédicace) passe même si le conducteur dit « musique seule ».
  p.run("__s.queue[0].dedic = { to: 'Luc', msg: 'pour toi', done: false };");
  assert.equal(p.run("__go()"), 'talkover');
  assert.ok(J(p.run('__logs')).some((l) => /placée par Mood DJ \(dédicace\)/.test(l.m)));
});

test('sans conducteur (pas encore là, ou l’IA ne répond pas) : un titre sur trois ; titre passé : l’intervention attend', async () => {
  const p = loadPanel();
  p.run(STUB + "__plans.push('!');");
  p.run("announceKind(__s, 0, 'start', false, __s.queue.shift())");
  await flush();
  assert.ok(J(p.run('__logs')).some((l) => l.m === 'conducteur impossible : panne'));
  // Pas de nouvel essai avant une minute.
  p.run('conducteurEnsure(__s)');
  await flush();
  assert.equal(p.run('__asked.length'), 1);
  assert.deepEqual(['__go()', '__go()', '__go()', '__go()'].map((x) => p.run(x)), ['rien', 'rien', 'talkover', 'rien']);
  // Un titre passé alors qu'une intervention était due : elle attend l'enchaînement suivant.
  p.run('__s.ia.silent = 2;');
  assert.equal(p.run("__go('skip')"), 'rien');
  assert.equal(p.run('__s.pendingKind'), 'talkover');
  assert.equal(p.run("__go()"), 'talkover');
  // Ce que dit l'onglet En cours (sans conducteur : la règle de secours), et la raison d'un silence dans le journal.
  p.run('__s.queue.push(__t(9), __t(10), __t(11));');
  assert.equal(p.run('nextRadioPlan(__s)'), 'Prochaine intervention : une annonce dans 3 titres.');
  assert.equal(p.run("quietReason(5, 'ended', null)"), "Pas d'annonce : l'IA laisse la musique enchaîner.");
});

test('autres réglages : sans IA, comme « un titre sur trois » ; le réglage changé, le conducteur est refait ; la formule le retient', async () => {
  const p = loadPanel();
  p.run(STUB + "__plans.push(__steps([true, true, true, true, true, true]), __steps([false, false, false, false, false, false]));");
  p.run("announceKind(__s, 0, 'start', false, __s.queue.shift())");
  await flush();
  assert.equal(p.run("announceKind(__s, 1, 'ended', true, __s.queue[0])"), 'talkover');
  assert.match(p.run('nextRadioPlan(__s)'), /^Prochaine intervention : une annonce au prochain titre \(choix de l’IA\)\.$/);
  // Carte blanche choisie en route : le conducteur d'avant (fait « selon la formule ») est oublié et refait.
  p.run("settings.iaFreedom = 'libre';");
  assert.equal(p.run("announceKind(__s, 1, 'ended', true, __s.queue[0])"), null, 'en attendant : la règle de secours');
  await flush();
  assert.equal(J(p.run('__asked[1]')).mode, 'libre');
  // Sans clé d'IA : « Au choix de l'IA » se conduit comme « un titre sur trois », sans conducteur.
  p.run("hasKey = false; __s.ia = null; __asked.length = 0;");
  assert.equal(p.run('iaMode()'), false);
  p.run("announceKind(__s, 1, 'ended', true, __s.queue[0])");
  await flush();
  assert.equal(p.run('__asked.length'), 0);
  // Le réglage fait partie de la formule d'émission, et se dit dans son résumé.
  assert.ok(J(p.run('SHOW_KEYS')).includes('iaFreedom'));
  assert.equal(p.run('DEFAULT_SETTINGS.iaFreedom'), 'formule');
  assert.deepEqual(J(p.run('C.FREQS')).map((f) => f[0]), ['third', 'every', 'change', 'ia']);
  p.run("hasKey = true;");
  assert.match(p.run('formulaLine()'), /^Ils parlent quand l’IA le choisit · /);
});

test('écran : le choix « Au choix de l’IA », sa liberté, et ce qui ne sert plus en carte blanche', () => {
  const p = loadPanel();
  p.run(FAKE_DOM);
  p.run("render = () => {}; store = () => {}; hasKey = true; settings.claudeAnnounce = true; settings.uiLang = 'fr';");
  const text = (code) => { const out = []; const walk = (y) => { if (Array.isArray(y)) return y.forEach(walk); if (!y) return; if (y.text !== undefined) out.push(y.text); (y.kids || []).forEach(walk); }; walk(p.run(code)); return out.join(' | '); };
  p.run("settings.radioFreq = 'third';");
  let t = text('tabEmission()');
  assert.match(t, /Au choix de l’IA/, 'dans la liste des fréquences');
  assert.doesNotMatch(t, /Liberté de l’IA/);
  assert.match(t, /Rythme naturel/);
  p.run("settings.radioFreq = 'ia'; settings.iaFreedom = 'formule';");
  t = text('tabEmission()');
  assert.match(t, /Liberté de l’IA \| Selon ma formule \| Carte blanche/);
  assert.match(t, /Selon ma formule : l’IA choisit seulement le moment/);
  assert.match(t, /Jamais plus de 4 titres d’affilée sans voix/);
  assert.doesNotMatch(t, /Rythme naturel/);
  assert.doesNotMatch(t, /ce curseur ne sert pas|cette répartition ne sert pas/);
  p.run("settings.iaFreedom = 'libre';");
  t = text('tabEmission()');
  assert.match(t, /Carte blanche : l’IA choisit elle-même quand faire une pause ; ce curseur ne sert pas\./);
  assert.match(t, /Carte blanche : l’IA choisit elle-même de quoi ils parlent ; cette répartition ne sert pas/);
  p.run('hasKey = false;');
  t = text('tabEmission()');
  assert.match(t, /Sans IA pour écrire les textes, les animateurs parlent un titre sur trois\./);
  assert.doesNotMatch(t, /ce curseur ne sert pas/);
});

test('de bout en bout : l’intervention préparée suit le conducteur (contenu, et intention transmise à l’IA qui écrit)', async () => {
  const p = loadPanel();
  p.run("var __calls = []; claude = async (action, payload) => { if (action === 'conducteur') return { steps: [{ i: 1, talk: true, form: 'interlude', cat: 'bavardage', idea: 'un bavardage pour souffler' }] };" +
    " if (action === 'announce') { __calls.push(JSON.parse(JSON.stringify(payload))); return 'Bon, on souffle un peu.'; } return {}; };" +
    "factsFor = async () => ({ text: 'Le titre a été écrit en une nuit.', src: 'wiki' }); genreFacts = async () => ({ title: 'Rock', text: 'Le rock.' }); weatherLine = async () => '';" +
    "speak = async () => {}; call = async () => ({ ok: true }); callSafe = async () => ({ ok: true }); store = () => {}; dlog = () => {}; render = () => {}; toldCache = {}; airJournal = []; wikiCache = {}; airLog = { gag: '', chat: [], topics: {} };" +
    "Object.assign(settings, { radio: true, radioFreq: 'ia', iaFreedom: 'libre', claudeAnnounce: true, guestFreq: 0, hostPicks: 0, loreLevel: 0, voiceEngine: 'systeme', hostName: 'Alex', uiLang: 'fr' }); hasKey = true;" +
    "settings.talkMix = { titres: 100, anecdotes: 0, discussions: 0, jeux: 0, bavardage: 0 };" +
    "var __t = (k) => ({ key: 'k' + k, title: 'Titre ' + k, artist: 'Artiste ' + k, energy: 3 });" +
    "var __s = { id: 's1', sel: clone(DEFAULT_SEL), queue: [__t(2), __t(3)], played: [], lastLines: [], startedAt: Date.now(), transitions: 1, status: 'playing' }; session = __s;");
  p.run('conducteurEnsure(__s)');
  await flush();
  assert.equal(p.run("announceKind(__s, 2, 'ended', true, __s.queue[0])"), 'interlude');
  await p.run("prepareAnnouncement(__s, 'interlude', __t(1), __s.queue[0], Date.now() + 6e4, { voice: 'later' })");
  const c = J(p.run('__calls[0]'));
  assert.equal(c.conducteur, 'un bavardage pour souffler');
  assert.equal(c.chatMode, true, 'un bavardage, alors que la répartition ne veut que des présentations');
  // Selon la formule : pas d'intention transmise, le contenu suit la répartition.
  p.run("settings.iaFreedom = 'formule'; __s.ia = null; __calls.length = 0;");
  p.run('conducteurEnsure(__s)');
  await flush();
  await p.run("prepareAnnouncement(__s, 'talkover', __t(1), __s.queue[0], Date.now() + 6e4, { voice: 'later' })");
  const d = J(p.run('__calls[0]'));
  assert.equal(d.conducteur, '');
  assert.equal(d.chatMode, false);
});
