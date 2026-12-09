'use strict';
// 2.69 : deux remarques de Luc (9 décembre).
// 1. Le « larsen » d'un animateur revenait si souvent que ce n'était plus naturel : les styles ne donnent plus de mots
//    en exemple (Rock'n'roll citait « riff, larsen, batterie »), l'IA signale aussi les bruits, incidents, images et
//    formules de son invention, et un motif se repose toute l'émission suivante (choix de Luc : pas deux émissions de
//    suite). Les motifs au repos passent en tête des mots à éviter.
// 2. Passer d'un rock occidental à un rock ou une pop asiatique, « pour une radio c'est pas naturel » : la musique
//    asiatique et les musiques du monde ne passent que si on les choisit (« Tous les styles » ne les prend pas, choix de
//    Luc), un titre asiatique est reconnu même mal classé, un sous-style « Rock asiatique », et une revérification
//    unique des artistes déjà classés.
const test = require('node:test');
const assert = require('node:assert/strict');
const { loadPanel, loadBackground, core } = require('./helpers');

const J = (x) => JSON.parse(JSON.stringify(x));
const C = core();

test('styles d’animateur : plus de mots ni de formules en exemple, que l’IA recopiait', () => {
  const bg = loadBackground();
  const styles = J(bg.run('HOST_STYLES'));
  const all = Object.values(styles).join('\n');
  assert.doesNotMatch(all, /larsen|riff|quelle reprise|et maintenant|à l'époque/i);
  assert.match(styles.rock, /parle de musique en musicien/);
  assert.match(styles.sport, /des formules à lui qui changent d'une fois à l'autre/);
});

test('motifs : les mots à éviter commencent par les motifs au repos, ceux de l’émission d’avant compris', () => {
  const p = loadPanel();
  p.run("store = () => {}; var __now = Date.now(); Object.assign(settings, { hostName: 'Alex', cohostName: 'Sam' });" +
    "airJournal = cleanJournal([{ t: __now - 26 * 3600e3, sid: 'avant', idea: 'x', subj: [], mot: ['larsen du micro'] }]);" +
    "var __s = { id: 'maintenant', startedAt: __now - 3600e3, sel: clone(DEFAULT_SEL), played: [], queue: [], transitions: 3," +
    " lastLines: ['Vraiment, vraiment génial ce titre, franchement.', 'Vraiment top, franchement, on adore.', 'Vraiment super, franchement.'] };");
  const used = J(p.run('motifsUsed(__s, __now)'));
  assert.deepEqual(used, [{ name: 'larsen du micro', head: 'larsen', prev: true }]);
  const plan = J(p.run("planAnnouncement(__s, 'interlude', null, { key: 'k', title: 'Titre', artist: 'Artiste', energy: 3 }, __now, null, 0, false)"));
  assert.equal(plan.avoid[0], 'larsen');
  assert.ok(plan.avoid.includes('vraiment'), plan.avoid.join(', '));
  assert.ok(plan.avoid.length <= 16);
  // Deux émissions plus tard, il peut revenir.
  p.run("airJournal.push(cleanJournal([{ t: __now - 2 * 3600e3, sid: 'entre', idea: 'y', subj: [], mot: [] }])[0]);");
  assert.deepEqual(J(p.run('motifsUsed(__s, __now)')), []);
});

test('styles à part : « Tous les styles » ne prend ni la musique asiatique ni les musiques du monde ; choisies, elles passent', () => {
  const kpop = { style: 'asie', sub: 'kpop', artist: 'BTS', title: 'Dynamite', key: 'k1', energy: 4, year: 2020 };
  const afro = { style: 'monde', sub: 'afro', artist: 'Burna Boy', title: 'Last Last', key: 'k2', energy: 4, year: 2022 };
  const rock = { style: 'rock', sub: 'classic', artist: 'AC/DC', title: 'Thunderstruck', key: 'k3', energy: 5, year: 1990 };
  const all = { style: 'all', sub: 'all', era: 'all' };
  assert.deepEqual(C.APART_STYLES, ['asie', 'monde']);
  assert.equal(C.styleFits(kpop, all), false);
  assert.equal(C.styleFits(afro, all), false);
  assert.equal(C.styleFits(rock, all), true);
  assert.equal(C.styleFits(kpop, { style: 'asie' }), true);
  assert.equal(C.styleFits(kpop, { style: 'rock,asie' }), true);
  assert.equal(C.apartOut(kpop, { style: 'rock' }), true);
  assert.equal(C.apartOut(kpop, { style: 'rock' }, ['asie']), false, 'la description le demande');
  assert.equal(C.apartOut(rock, all), false);
  // Les niveaux de repli : même le dernier recours (toute la liste) laisse dehors ce que rien ne demande.
  const levels = C.poolLevels([kpop, afro, rock], { style: 'pop', era: 'all' });
  assert.ok(levels.every((l) => !l.includes(kpop) && !l.includes(afro)));
  assert.ok(C.poolLevels([kpop, rock], { style: 'pop', era: 'all' }, ['asie']).some((l) => l.includes(kpop)));
  assert.ok(C.catalogLevels([kpop, afro, rock], all).every((l) => !l.includes(kpop) && !l.includes(afro)));
  assert.ok(C.catalogLevels([kpop, afro, rock], all, ['monde']).some((l) => l.includes(afro)));
  // Le choix du titre : un style à part que rien ne demande n'est jamais tiré, sauf un artiste imposé.
  const ctx = (extra) => Object.assign({ target: 4, sel: all, used: new Set(), failed: new Set(), artistDist: {}, lastArtists: [] }, extra || {});
  for (let i = 0; i < 20; i++) assert.equal(C.pickTrack([[kpop, afro]], ctx()), null);
  assert.equal(C.pickTrack([[kpop]], ctx({ apartOk: ['asie'] })), kpop);
  assert.equal(C.pickTrack([[kpop]], ctx({ focus: new Set([C.artistKey('BTS')]) })), kpop);
  // Ce que demande une description.
  assert.deepEqual(C.apartAsked('spécial K-pop et city pop'), ['asie']);
  assert.deepEqual(C.apartAsked('du rock japonais pour la route'), ['asie']);
  assert.deepEqual(C.apartAsked('afrobeats et zouk'), ['monde']);
  assert.deepEqual(C.apartAsked('du rock qui dépote'), []);
});

test('musique asiatique : un sous-style « Rock asiatique », et l’écriture qui la trahit', () => {
  const asie = C.styleById('asie');
  assert.deepEqual(asie.subs.map((x) => x[0]), ['kpop', 'jpop', 'rock', 'anime', 'citypop']);
  assert.equal(asie.subs[2][1], 'Rock asiatique');
  assert.equal(C.liveQueries({ style: 'asie', sub: 'asie/rock' })[0].query, 'j-rock');
  assert.equal(C.asianScript('강남스타일'), 'kpop');
  assert.equal(C.asianScript('うっせぇわ'), 'jpop');
  assert.equal(C.asianScript('紅蓮華'), 'han');
  assert.equal(C.asianScript('Dreams'), '');
  const p = loadPanel();
  assert.match(p.run('styleGuideText()'), /asie : kpop \(K-pop\), jpop \(J-pop\), rock \(Rock asiatique\), anime, citypop \(City pop\)/);
});

test('un titre asiatique mal classé passe dans « Pop asiatique » : écriture, artistes du catalogue, artistes revérifiés', () => {
  const p = loadPanel();
  p.run("learn = { skips: {}, skipNames: {}, recent: [] }; meta = {};");
  const mark = (t) => J(p.run('markApart(' + JSON.stringify(t) + ')'));
  assert.deepEqual([mark({ artist: 'PSY', title: '강남스타일', style: 'pop', sub: 'actuelle' }).style, mark({ artist: 'PSY', title: '강남스타일', style: 'pop', sub: 'actuelle' }).sub], ['asie', 'kpop']);
  // Un artiste du catalogue intégré (BTS), classé pop par erreur.
  assert.deepEqual(['style', 'sub'].map((k) => mark({ artist: 'BTS', title: 'Inconnu', style: 'pop', sub: '' })[k]), ['asie', 'kpop']);
  // Un groupe de rock japonais classé rock : inconnu tant qu'il n'est pas revérifié, puis rock asiatique.
  assert.equal(mark({ artist: 'Band-Maid', title: 'Domination', style: 'rock', sub: 'inde' }).style, 'rock');
  p.run("learn.asianArtists = { [C.artistKey('Band-Maid')]: 'rock', [C.artistKey('Hitsujibungaku')]: '' };");
  assert.deepEqual(['style', 'sub'].map((k) => mark({ artist: 'Band-Maid', title: 'Domination', style: 'rock', sub: 'inde' })[k]), ['asie', 'rock']);
  assert.deepEqual(['style', 'sub'].map((k) => mark({ artist: 'Hitsujibungaku', title: 'More Than Words', style: 'pop', sub: '' })[k]), ['asie', '']);
  assert.deepEqual(['style', 'sub'].map((k) => mark({ artist: 'Babymetal', title: 'Gimme Chocolate!!', style: 'metal', sub: 'moderne' })[k]), ['metal', 'moderne'], 'pas encore revérifié');
  assert.equal(mark({ artist: 'AC/DC', title: 'Thunderstruck', style: 'rock', sub: 'hard' }).style, 'rock');
  // Partout où un titre est fabriqué (J'aime, nouveautés, catalogue personnel).
  p.run("meta[C.keyOf('Band-Maid', 'Choose me')] = { s: 'rock', ss: 'soft', e: 2, y: 2010, f: 'r' };");
  assert.equal(p.run("trackFromItem({ a: 'Band-Maid', t: 'Choose me', v: 'vid1' }).style"), 'asie');
  assert.equal(p.run("learnedToTrack(['Band-Maid', 'Thrill', 'rock', 'hard', 4, 2010, '', 'vid2', '']).sub"), 'rock');
});

test('revérification unique : seulement les artistes à vérifier, une seule fois ; rien pour une installation neuve', async () => {
  const p = loadPanel();
  p.run("var __asked = []; claude = async (action, payload) => { if (action === 'asianartists') { __asked.push(J(payload)); return [{ artist: 'Band-Maid', sub: 'rock' }]; } return []; };" +
    "var J = (x) => JSON.parse(JSON.stringify(x)); dlog = () => {}; store = () => {}; learn = { skips: {}, skipNames: {}, recent: [] }; hasKey = true; learned = [['Wagakki Band', 'Senbonzakura', 'rock', 'hard', 5, 2014, '', 'v3', '']];");
  // Installation neuve : rien de classé, rien à revérifier.
  p.run('learned = [];');
  assert.equal(await p.run('checkAsianArtists([], false)'), 0);
  assert.ok(p.run('learn.asiaChecked'));
  assert.equal(p.run('__asked.length'), 0);
  // Une installation qui avait déjà ses classements.
  p.run("learn.asiaChecked = 0; learned = [['Wagakki Band', 'Senbonzakura', 'rock', 'hard', 5, 2014, '', 'v3', '']];" +
    "var __tracks = [{ artist: 'Band-Maid', title: 'Domination', style: 'rock' }, { artist: 'AC/DC', title: 'Thunderstruck', style: 'rock' }, { artist: 'AC/DC', title: 'Back in Black', style: 'rock' }," +
    " { artist: 'BTS', title: 'Dynamite', style: 'asie' }, { artist: 'BLACKPINK', title: 'Lovesick Girls', style: 'pop' }, { artist: '아이유', title: 'Blueming', style: 'pop' }];");
  assert.equal(await p.run('checkAsianArtists(__tracks, true)'), 1);
  // AC/DC une fois ; ni BTS (déjà classé), ni BLACKPINK (du catalogue), ni un nom écrit en coréen.
  assert.deepEqual(J(p.run('__asked'))[0].artists, ['Band-Maid', 'AC/DC', 'Wagakki Band']);
  assert.equal(p.run("learn.asianArtists[C.artistKey('Band-Maid')]"), 'rock');
  assert.ok(p.run('learn.asiaChecked'));
  // Une seule fois.
  assert.equal(await p.run('checkAsianArtists(__tracks, true)'), 0);
  assert.equal(p.run('__asked.length'), 1);
});

test('titres choisis par l’IA : la consigne, et Mood DJ qui écarte un titre asiatique que rien ne demande', async () => {
  const bg = loadBackground();
  const prompt = bg.run('buildPlaylistPrompt')({ styleHint: 'Rock', count: 10, apartOff: ['asie', 'monde'] });
  assert.match(prompt, /Pas de musique asiatique \(artistes du Japon, de Corée, de Chine, de Taïwan… : K-pop, J-pop, rock japonais ou coréen, anime, quel que soit le genre\), ni de musiques du monde/);
  assert.doesNotMatch(bg.run('buildPlaylistPrompt')({ styleHint: 'Pop asiatique', count: 10, apartOff: ['monde'] }), /musique asiatique/);
  assert.match(bg.run('buildAutoPrompt')({ format: 'Rock', brief: 'radio rock', liberty: 50, count: 10, apartOff: ['asie'] }), /Pas de musique asiatique/);
  // Le classement : la règle part toujours, même avec la liste des styles du panneau.
  bg.__calls.length = 0;
  bg.run("callText = async (body) => { __calls.push({ body }); return { content: [{ type: 'tool_use', input: { titres: [] } }] }; };");
  await bg.run("classifyTracks({ items: [{ id: '0', artist: 'X', title: 'Y' }], styleGuide: 'rock : hard' })");
  assert.match(bg.__calls[0].body.system, /rock : hard\nTout artiste du Japon, de Corée, de Chine, de Taïwan ou de Hong Kong va dans le style asie, quel que soit le genre/);
  // La revérification : seuls les noms demandés reviennent.
  bg.run("callText = async (body) => { __calls.push({ body }); return { content: [{ type: 'tool_use', input: { asiatiques: [{ artiste: 'Band-Maid', sous_style: 'rock' }, { artiste: 'Inventé', sous_style: 'jpop' }, { artiste: 'Hitsujibungaku', sous_style: 'autre' }] } }] }; };");
  const found = J(await bg.run("asianArtists({ artists: ['Band-Maid', 'AC/DC', 'Hitsujibungaku'] })"));
  assert.deepEqual(found, [{ artist: 'Band-Maid', sub: 'rock' }, { artist: 'Hitsujibungaku', sub: '' }]);
  assert.equal(bg.run("PAID_ACTIONS.asianartists"), 'texte');
  // Côté panneau : un titre en coréen proposé pour une émission rock est écarté ; demandé par la description, il passe.
  const p = loadPanel();
  p.run("var __pay = null; claude = async (a, payload) => { __pay = JSON.parse(JSON.stringify(payload)); return { tracks: [{ artist: '아이유', title: 'Blueming', energy: 3, year: 2019, style: '' }, { artist: 'AC/DC', title: 'Thunderstruck', energy: 5, year: 1990, style: '' }] }; };" +
    "dlog = () => {}; render = () => {}; hasKey = true; learn = { skips: {}, skipNames: {}, recent: [], banned: {} };" +
    "var __s = { sel: Object.assign(clone(DEFAULT_SEL), { style: 'rock' }), played: [], queue: [], pool: [], poolKeys: new Set(), usedKeys: new Set() }; session = __s;");
  await p.run('fetchClaudePool(__s, 10)');
  assert.deepEqual(J(p.run('__pay.apartOff')), ['asie', 'monde']);
  assert.deepEqual(J(p.run('__s.pool.map((t) => t.artist)')), ['AC/DC']);
  p.run("__s = { sel: Object.assign(clone(DEFAULT_SEL), { style: 'rock', prompt: 'du rock coréen et japonais' }), played: [], queue: [], pool: [], poolKeys: new Set(), usedKeys: new Set() }; session = __s;");
  await p.run('fetchClaudePool(__s, 10)');
  assert.deepEqual(J(p.run('__pay.apartOff')), ['monde']);
  assert.deepEqual(J(p.run('__s.pool.map((t) => t.artist)')), ['아이유', 'AC/DC']);
});
