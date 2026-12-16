'use strict';
// 2.60.0 : les jeux des animateurs (mdj-jeux.js). Avant, la part « jeux » ne contenait que des vrai ou faux ; Luc les
// trouvait redondants. Sept jeux, l'issue tirée par Mood DJ, la bonne réponse lue dans les fiches.
const test = require('node:test');
const assert = require('node:assert/strict');
const { loadPanel, loadBackground, FAKE_DOM } = require('./helpers');

const J = (x) => JSON.parse(JSON.stringify(x));

// Une fiche comme celles de background.js (MusicBrainz), assez riche pour tous les jeux.
const FICHE = [
  "Données sur l'artiste AC/DC (MusicBrainz, noms d'instruments en anglais : traduis) : Groupe formé en 1973 (Sydney, Australie). Originaire de : Sydney, Australie. Membres principaux : Angus Young (guitare) ; Malcolm Young (guitare) ; Bon Scott (chant) ; Brian Johnson (chant) ; Phil Rudd (batterie) (et d'autres).",
  'Données sur le morceau « Highway to Hell » (MusicBrainz) : Première sortie : 1979-07-27. Album « Highway to Hell ».',
  "Article sur l'artiste AC/DC (Wikipédia) : AC/DC est un groupe de hard rock australien fondé à Sydney par les frères Malcolm et Angus Young."
].join('\n');

function panel() {
  const p = loadPanel();
  p.run(FAKE_DOM);
  p.run(`settings.uiLang = 'fr'; var __fiche = ${JSON.stringify(FICHE)};
    factsFor = async () => ({ text: 'Données sur l\\'artiste Queen (MusicBrainz) : Membres principaux : Freddie Mercury (chant) ; Brian May (guitare) ; Roger Taylor (batterie).', src: 'mb' });
    var __cur = { key: 'q', title: 'Bohemian Rhapsody', artist: 'Queen', duration: 354, style: 'rock' };
    var __nx = { key: 'h', title: 'Highway to Hell', artist: 'AC/DC', duration: 208, style: 'rock' };
    var __s = { variety: {}, score: { A: 1, B: 1 } };`);
  return p;
}
const build = (p, id) => p.run(`settings.gameList = ['${id}']; buildGame(__s, __cur, __nx, __fiche, true)`);

test('ce que Mood DJ lit lui-même dans une fiche : année, origine, membres', () => {
  const p = panel();
  assert.equal(p.run('factYear(__fiche)'), 1979);
  assert.equal(p.run('factOrigin(__fiche)'), 'Sydney, Australie');
  assert.deepEqual(J(p.run('factMembers(__fiche)')), ['Angus Young', 'Malcolm Young', 'Bon Scott', 'Brian Johnson', 'Phil Rudd']);
  assert.equal(p.run("factYear('sorti en 1979')"), 0, 'une année sans étiquette sûre ne compte pas');
  assert.equal(p.run("factOrigin('Groupe formé en 1970 (Londres, Royaume-Uni), séparé en 1991.')"), 'Londres, Royaume-Uni');
});

test('les jeux possibles dépendent de la fiche ; le duel n’a besoin que des durées', () => {
  const p = panel();
  // 2.77.0 : « Mot pour mot » (titre anglais), « Plus ou moins » (la durée suffit), « Mythe ou réalité » (fiche riche).
  assert.deepEqual(J(p.run('gamesPossible(__cur, __nx, __fiche)')).sort(), ['annee', 'duel', 'intrus', 'motpourmot', 'mythe', 'origine', 'plusmoins', 'qcm', 'quichante', 'vraifaux']);
  assert.deepEqual(J(p.run("gamesPossible(__cur, __nx, '')")), ['duel', 'motpourmot', 'plusmoins']);
  assert.deepEqual(J(p.run("gamesPossible(__cur, Object.assign({}, __nx, { duration: 350 }), '')")), ['motpourmot', 'plusmoins'], 'quatre secondes d’écart : pas de duel');
  assert.deepEqual(J(p.run("gamesPossible(__cur, __nx, 'Un groupe de Sydney.')")).sort(), ['duel', 'motpourmot', 'plusmoins', 'qcm', 'vraifaux']);
});

test('rotation : jamais un des deux derniers jeux, et seulement les jeux cochés', () => {
  const p = panel();
  const seq = J(p.run(`(() => { const out = []; for (let i = 0; i < 60; i++) { const g = pickGame(__s, GAME_IDS); noteGame(__s, g); out.push(g); } return out; })()`));
  for (let i = 2; i < seq.length; i++) assert.ok(seq[i] !== seq[i - 1] && seq[i] !== seq[i - 2], 'pas de reprise à ' + i);
  assert.ok(new Set(seq).size >= 6, 'tous les jeux finissent par passer');
  p.run("settings.gameList = ['annee', 'duel'];");
  const two = J(p.run(`(() => { __s.variety = {}; const out = []; for (let i = 0; i < 10; i++) { const g = pickGame(__s, GAME_IDS); noteGame(__s, g); out.push(g); } return out; })()`));
  assert.ok(two.every((g) => g === 'annee' || g === 'duel'));
  assert.equal(p.run("pickGame(__s, ['vraifaux'])"), null, 'un jeu décoché ne revient pas, même seul possible');
  p.run('settings.gameList = [];');
  assert.equal(J(p.run('gamesOn()')).length, 11, 'une liste vide vaut « tous »');
});

test('devine l’année : les essais encadrent la bonne année, et la dernière est la bonne quand B gagne', async () => {
  const p = panel();
  for (let i = 0; i < 20; i++) {
    const g = J(await build(p, 'annee'));
    assert.equal(g.year, 1979);
    assert.ok(g.guesses.length === 2 || g.guesses.length === 3);
    assert.notEqual(g.guesses[0], 1979, 'jamais du premier coup');
    if (g.won) assert.equal(g.guesses[g.guesses.length - 1], 1979);
    else assert.ok(!g.guesses.includes(1979));
    assert.equal(g.turns, g.guesses.length * 2 + 1);
  }
});

test('trois réponses, origine, intrus, duel : l’issue est cohérente avec ce que B choisit', async () => {
  const p = panel();
  for (let i = 0; i < 15; i++) {
    for (const id of ['qcm', 'origine']) {
      const g = J(await build(p, id));
      assert.ok(g.right >= 1 && g.right <= 3);
      assert.equal(g.chosen === g.right, g.won, id);
      if (id === 'origine') assert.equal(g.place, 'Sydney, Australie');
    }
    const x = J(await build(p, 'intrus'));
    assert.equal(x.names.length, 4);
    assert.equal(x.names[x.pos - 1], x.intrus.name);
    assert.ok(['Freddie Mercury', 'Brian May', 'Roger Taylor'].includes(x.intrus.name), 'un vrai musicien du titre d’avant');
    assert.equal(x.intrus.band, 'Queen');
    assert.equal(x.chosen === x.pos, x.won);
    const d = J(await build(p, 'duel'));
    assert.equal(d.longer, 'avant', 'Bohemian Rhapsody (5 min 54) est plus long');
    assert.equal(d.prev.dur, '5 min 54');
    assert.equal(d.next.dur, '3 min 28');
    assert.equal(d.chosen === d.longer, d.won);
  }
});

test('l’intrus de secours : un musicien connu qui n’est pas dans la fiche', async () => {
  const p = panel();
  p.run("__cur = Object.assign({}, __cur, { artist: 'AC/DC' });");
  const x = J(await build(p, 'intrus'));
  assert.ok(x.intrus.band !== 'AC/DC');
  assert.ok(!FICHE.includes(x.intrus.name));
});

test('le score et les gages suivent l’issue, comme pour le vrai ou faux', async () => {
  const p = panel();
  for (let i = 0; i < 10; i++) {
    const g = J(await build(p, 'qcm'));
    assert.deepEqual(g.score, g.won ? { A: 1, B: 2 } : { A: 2, B: 1 });
    if (g.won) assert.equal(g.gage, '');
  }
  assert.equal(J(await p.run("settings.gameList = ['duel']; buildGame(__s, __cur, __nx, '', false)")).score, null, 'seul au micro : pas de score');
});

test('les consignes de chaque jeu pour l’IA : la bonne réponse, l’issue et la ligne cachée', () => {
  const bg = loadBackground();
  const line = (ex, duo) => bg.run('gameLine(' + JSON.stringify(ex) + ', ' + duo + ", 'A')");
  const sc = { score: { A: 2, B: 3 } };
  let l = line(Object.assign({ game: 'annee', year: 1979, guesses: [1984, 1977, 1979], won: true }, sc), true);
  assert.match(l, /La bonne année est 1979/);
  assert.match(l, /1984, 1977, 1979/);
  assert.match(l, /B trouve à la dernière/);
  assert.match(l, /Score de la soirée après ce jeu : A 2, B 3/);
  assert.match(l, /RÉPONSE :/);
  l = line({ game: 'annee', year: 1979, guesses: [], won: false }, false);
  assert.match(l, /<short pause>/);
  assert.doesNotMatch(l, /Score/);
  l = line(Object.assign({ game: 'quichante', at: 2, origin: 'Sydney, Australie', year: 1979, won: true }, sc), true);
  assert.match(l, /un indice par réplique/);
  // 2.74.1 (journal de Luc du 14 décembre, 23 h 19) : le déroulé réplique par réplique ; celui qui trouve dit le nom.
  assert.match(l, /1\. A donne le premier indice, et lui seul ; 2\. B propose un mauvais nom \(un artiste plausible, pas le bon\) ; 3\. A donne le deuxième indice, et lui seul ; 4\. B nomme le bon artiste, en toutes lettres, dans sa réplique \(c'est lui qui dit la réponse\) ; 5\. A confirme, dit le score, puis lance le titre\./);
  assert.match(l, /au deuxième indice : les indices suivants ne sont jamais dits, et le point ne compte que parce qu’il a dit le bon nom/);
  assert.match(l, /Jamais le nom de l'artiste/);
  l = line(Object.assign({ game: 'quichante', at: 1, won: true }, sc), true);
  assert.match(l, /1\. A donne le premier indice, et lui seul ; 2\. B nomme le bon artiste, en toutes lettres[^;]*; 3\. A confirme/);
  assert.doesNotMatch(l, /deuxième indice, et lui seul/);
  l = line(Object.assign({ game: 'quichante', at: 0, won: false }, sc), true);
  assert.match(l, /6\. B propose encore un mauvais nom, puis donne sa langue au chat ; 7\. A donne la réponse, le nom de l'artiste, en lançant le titre/);
  l = line({ game: 'quichante', at: 0, won: false }, false);
  assert.match(l, /Donne les trois indices, un par phrase/);
  l = line(Object.assign({ game: 'qcm', right: 3, chosen: 1, won: false }, sc), true);
  assert.match(l, /La bonne réponse est la troisième/);
  assert.match(l, /B choisit la première : il se trompe/);
  l = line(Object.assign({ game: 'intrus', names: ['Angus Young', 'Brian May', 'Bon Scott', 'Phil Rudd'], pos: 2, chosen: 2, won: true, intrus: { name: 'Brian May', band: 'Queen' } }, sc), true);
  assert.match(l, /Angus Young, Brian May, Bon Scott, Phil Rudd/);
  assert.match(l, /l'intrus est Brian May, qui joue dans Queen/);
  l = line(Object.assign({ game: 'duel', prev: { title: 'Bohemian Rhapsody', artist: 'Queen', dur: '5 min 54' }, next: { title: 'Highway to Hell', artist: 'AC/DC', dur: '3 min 28' }, longer: 'avant', chosen: 'suivant', won: false }, sc), true);
  assert.match(l, /5 min 54 contre 3 min 28/);
  assert.match(l, /B choisit celui qui arrive : il se trompe/);
  l = line(Object.assign({ game: 'origine', place: 'Sydney, Australie', right: 1, chosen: 1, won: true }, sc), true);
  assert.match(l, /Le bon : Sydney, Australie \(fiche\), proposé en la première/);
});

test('à l’antenne : le jeu tiré remplace l’angle « vrai ou faux », et le journal dit lequel', async () => {
  const p = loadPanel();
  p.run(FAKE_DOM);
  p.run("var __pay = null; claude = async (action, payload) => { if (action === 'announce') { __pay = payload; return 'A: Devine.\\nB: 1975 ?\\nA: Plus tard.\\nB: 1979 !\\nRÉPONSE : 1979'; } return {}; };" +
    'var __fiche = ' + JSON.stringify(FICHE) + "; factsFor = async () => ({ text: __fiche, src: 'mb' }); genreFacts = async () => null; weatherLine = async () => '';" +
    "Object.assign(settings, PRESET_JEFF_LAETI, { radio: true, claudeAnnounce: true, voiceEngine: 'gemini', duo: true, radioFreq: 'third', rhythm: 'regulier', guestFreq: 'off', hostPicks: 'off', gameList: ['annee'] }); hasGemini = true; hasGemini1 = true; hasKey = true;" +
    "settings.talkMix = { titres: 0, anecdotes: 0, discussions: 0, jeux: 100, bavardage: 0 };" +
    "var __plan = planAnnouncement; planAnnouncement = function () { var pl = __plan.apply(null, arguments); pl.angle = ANGLES_DUO.find((a) => a.id === 'jeu'); return pl; };" +
    "var __logs = []; dlog = (cat, msg, data) => { __logs.push({ msg, data: JSON.parse(JSON.stringify(data === undefined ? null : data)) }); };" +
    "var __t = (k) => ({ key: k, title: 'Titre ' + k, artist: 'Artiste ' + k, energy: 3, duration: 200 });");
  const a = await p.run("(async () => { var s = { id: 's1', sel: clone(DEFAULT_SEL), queue: ['b', 'c'].map(__t), played: [], lastLines: [], startedAt: Date.now(), transitions: 2 }; return prepareAnnouncement(s, 'talkover', __t('a'), s.queue[0], Date.now() + 6e4, { voice: 'later' }); })()");
  const pay = J(p.run('__pay'));
  assert.equal(pay.express.game, 'annee');
  assert.equal(pay.express.year, 1979);
  assert.match(pay.angle, /l'année de sortie du titre suivant/);
  assert.doesNotMatch(pay.angle, /vrai ou faux/i);
  assert.equal(J(p.run("rubriqueFor('', { id: 'jeu' }, { express: { game: 'annee' } })")).name, 'Devine l’année', 'le nom de la rubrique, dans un programme');
  assert.ok(J(p.run('__logs')).some((l) => l.data && /^Devine l’année \((gagné|perdu)\)$/.test(l.data.jeu || '')));
  assert.equal(a.express.game, 'annee');
});

test('onglet Émission : les jeux se cochent sous la part « Jeux », au moins un', () => {
  const p = panel();
  p.run("var __toasts = []; toast = (m) => __toasts.push(String(m)); render = () => {};");
  const chips = () => J(p.run("__cls(gameChips(), 'chip').map((c) => [__own(c), c.className])"));
  assert.equal(chips().length, 11);
  assert.ok(chips().every((c) => c[1] === 'chip on'), 'tous cochés au départ');
  p.run("__cls(gameChips(), 'chip')[0].on.click()");
  assert.deepEqual(J(p.run('settings.gameList')), ['annee', 'quichante', 'qcm', 'intrus', 'duel', 'origine', 'avant', 'motpourmot', 'plusmoins', 'mythe']);
  p.run("settings.gameList = ['duel']; __cls(gameChips(), 'chip')[5].on.click()");
  assert.deepEqual(J(p.run('settings.gameList')), ['duel'], 'le dernier jeu ne se décoche pas');
  assert.match(J(p.run('__toasts')).pop(), /Garde au moins un jeu/);
  p.run("settings.gameList = ['vraifaux', 'annee', 'quichante', 'qcm', 'intrus', 'duel', 'avant', 'motpourmot', 'plusmoins', 'mythe']; __cls(gameChips(), 'chip')[6].on.click()");
  assert.equal(p.run('settings.gameList'), null, 'tous cochés : la liste se vide (les jeux à venir seront cochés d’office)');
});
