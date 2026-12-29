'use strict';
// 2.74.2 : le journal de Luc du 15 décembre (et ses « Oki-doki » des 12 et 14), en carte blanche.
const test = require('node:test');
const assert = require('node:assert/strict');
const { loadBackground, loadPanel } = require('./helpers');

const J = (x) => JSON.parse(JSON.stringify(x));

test('jeux : celui qui pose change à chaque fois, et le point va à celui qui répond s’il trouve, sinon à celui qui pose', async () => {
  const p = loadPanel();
  p.run('var __s = { variety: {}, score: { A: 0, B: 0 } };');
  // A pose (le premier), puis B, puis A…
  const askers = [];
  for (let i = 0; i < 4; i++) { const a = p.run('nextAsker(__s)'); askers.push(a); p.run('noteAsker(__s, ' + JSON.stringify(a) + ')'); }
  assert.deepEqual(askers, ['A', 'B', 'A', 'B']);
  // B pose : A trouve, le point est à A ; A se trompe, le point est à B.
  assert.deepEqual(J(p.run("scoreAfter({ score: { A: 0, B: 0 } }, true, 'B')")), { A: 1, B: 0 });
  assert.deepEqual(J(p.run("scoreAfter({ score: { A: 0, B: 0 } }, false, 'B')")), { A: 0, B: 1 });
  // A pose : comme avant.
  assert.deepEqual(J(p.run("scoreAfter({ score: { A: 2, B: 5 } }, true, 'A')")), { A: 2, B: 6 });
  assert.deepEqual(J(p.run("scoreAfter({ score: { A: 2, B: 5 } }, false)")), { A: 3, B: 5 });
  // Le jeu tiré garde celui qui pose, et son score.
  p.run("settings.games = ['duel']; Math.random = () => 0.2;");
  const g = J(await p.run("buildGame({ score: { A: 0, B: 0 }, variety: {} }, { title: 'X', artist: 'Y', duration: 200 }, { title: 'Z', artist: 'W', duration: 300 }, '', true, 'B')"));
  assert.equal(g.asker, 'B');
  assert.deepEqual(g.score, g.won ? { A: 1, B: 0 } : { A: 0, B: 1 });
  // Le panneau envoie celui qui pose, et la réponse au vrai ou faux en deux temps garde le sien.
  const src = String(p.run('prepareAnnouncement'));
  assert.match(src, /gameAsker: \(hook && hook\.asker\) \|\| \(express && express\.asker\) \|\| \(hookAnswer && hookAnswer\.asker\) \|\| 'A'/);
  assert.match(src, /scoreAfter\(s, s\.hook\.won, s\.hook\.asker\)/);
});

test('le vrai ou faux en deux temps posé par B : les rôles et le gage suivent celui qui répond', async () => {
  const bg = loadBackground();
  await bg.run('writeAnnouncement(' + JSON.stringify({
    kind: 'interlude', host: 'Laeti', cohost: 'Jeff', hostGender: 'femme', cohostGender: 'homme', duo: true, turns: 4, lang: 'fr',
    next: 'Levels de Avicii', previous: 'Hello de Martin Solveig', persona: { a: 'Fiche A.', b: 'Fiche B.' }, gameAsker: 'B',
    hookAnswer: { type: 'pari', title: 'Levels', truth: 'vrai', bet: 'faux', won: false, score: { A: 1, B: 4 }, gage: 'annoncer le titre suivant en rimes' }
  }) + ')');
  const u = bg.__calls[0].body.messages[0].content;
  assert.match(u, /A \(Laeti\) avait parié « faux » : Laeti a perdu\. Score de la soirée après ce jeu : Laeti 1, Jeff 4 \(Jeff mène\)/);
  assert.match(u, /Gage pour Laeti, à faire tout de suite/);
});

test('le score ne fait pas une expression répétée : ni les nombres, ni les jeux, ni ce qui avait été mis au repos avant', () => {
  const p = loadPanel();
  const grams = (e) => J([...p.run('gramsOf(' + JSON.stringify(e) + ')')]);
  assert.deepEqual(grams({ angle: 'jeu', lines: [['A', 'Cinq à zéro pour toi, Jeff, je cherche encore comment te battre.']] }), []);
  assert.ok(!grams({ angle: 'discussion', lines: [['A', 'Zéro pour toi, rien pour moi, on reprend.']] }).some((g) => /zéro/.test(g)));
  assert.ok(grams({ angle: 'discussion', lines: [['A', 'Le grand frisson du samedi soir revient toujours.']] }).length > 0);
  p.run("learn.restPhrases = { 'zéro pour toi': { until: Date.now() + 3600e3 }, 'le grand frisson': { until: Date.now() + 3600e3 } };");
  assert.deepEqual(J(p.run('restPhrasesNow()')), ['le grand frisson']);
  assert.equal(p.run("restPhraseHit('Cinq à zéro pour toi, Jeff.')"), '');
});

test('conducteur : plus de « tu préfères » en exemple, les formats d’une fois déjà faits sont dits, et une idée qui en redemande un est oubliée', () => {
  const bg = loadBackground();
  const base = { mode: 'libre', duo: true, ambiance: 'Électro · fête', moment: 'Fête', time: '21 h 19', silent: 0, maxSilent: 3, games: true, past: [],
    tracks: [{ title: 'Hey Brother', artist: 'Avicii', year: 2013, energy: 4, must: '' }] };
  const f = bg.run('buildConducteurPrompt')(base);
  assert.doesNotMatch(f, /tu préfères|la vie du studio/);
  assert.doesNotMatch(f, /Déjà fait dans cette émission/);
  const g = bg.run('buildConducteurPrompt')(Object.assign({}, base, { done: ['un « tu préfères »', 'une fausse rubrique'] }));
  assert.match(g, /Déjà fait dans cette émission, une fois suffit, à ne plus prévoir ni suggérer dans une idée : un tu préfères, une fausse rubrique\./);
  const p = loadPanel();
  p.run("var __s = { variety: { chatOnce: ['dilemme'] } };");
  assert.deepEqual(J(p.run('onceDone(__s)')), ['un « tu préfères »']);
  assert.equal(p.run("ideaAllowed(__s, 'moment de fête en studio, un tu préfères pour relancer la soirée')"), false);
  assert.equal(p.run("ideaAllowed(__s, 'petit moment studio, un dilemme sur la route')"), false);
  assert.equal(p.run("ideaAllowed(__s, 'la vie du studio, un petit débat')"), true);
  assert.equal(p.run("ideaAllowed({ variety: {} }, 'un tu préfères')"), true);
  // Un « tu préfères » dit à l'antenne, même venu d'ailleurs, compte comme fait ; le conducteur le sait.
  assert.match(String(p.run('sayIt')), /tu préf\[èe\]res\\b\/i\.test\(ann\.text \|\| ''\)\) s\.variety\.chatOnce/);
  assert.match(String(p.run('conducteurFetch')), /done: onceDone\(s\)/);
});

test('« comme promis », « promesse tenue » : une formule au repos deux jours, sauf quand une promesse est vraiment tenue', () => {
  const p = loadPanel();
  p.run('learn.formulas = {}; store = () => {};');
  assert.equal(p.run("stockFormula('Promesse tenue, la soirée passe en mode électro.')"), null, 'jamais dite : permise');
  p.run("noteFormulas('Comme promis tout à l’heure, le virage est pris.')");
  assert.deepEqual(Object.keys(J(p.run('learn.formulas'))), ['promis']);
  assert.equal(J(p.run("stockFormula('Promesse tenue, la soirée passe en mode électro.')")).why, 'formule');
  assert.equal(J(p.run("stockFormula('Voilà, j’arrive avec ce que j’avais promis : du rock.')")).why, 'formule');
  assert.equal(p.run("stockFormula('Promesse tenue, la soirée passe en mode électro.', 0, ['promis'])"), null, 'une promesse due cette fois');
  assert.equal(p.run("stockFormula('Je te promets que ça va te plaire.')"), null);
});

test('« D.A.N.C.E. » se retrouve, et un choix introuvable n’est plus reproposé', () => {
  const C = require('../mood-dj/core.js');
  assert.deepEqual(C.tokens('D.A.N.C.E.'), ['dance']);
  assert.deepEqual(C.tokens('R.E.M.'), ['rem']);
  assert.deepEqual(C.tokens('Mr. Brightside'), ['mr', 'brightside']);
  const items = [{ title: 'Genesis', artist: 'Justice', videoId: 'g', duration: 230 }, { title: 'D.A.N.C.E.', artist: 'Justice', videoId: 'd', duration: 242 }];
  assert.equal(C.bestMatch({ artist: 'Justice', title: 'D.A.N.C.E.' }, items, false).videoId, 'd');
  const p = loadPanel();
  const src = String(p.run('maybePlanPick'));
  assert.match(src, /concat\(\(s\.pickMissed \|\| \[\]\)\.slice\(-10\)/);
  assert.match(src, /s\.pickMissed = \(s\.pickMissed \|\| \[\]\)\.concat\(\[r\.artist \+ ' – ' \+ r\.title\]\)/);
});

test('tics : la fiche envoyée à l’IA perd sa rubrique « Tics », celui qui est permis vient avec son usage', async () => {
  const p = loadPanel();
  p.run('Object.assign(settings, PRESET_JEFF_LAETI);');
  const a = p.run('stripTics(settings.hostPersona)');
  const b = p.run('stripTics(settings.cohostPersona)');
  for (const t of ['Oki-doki', 'Bordel', 'C’est cadeau', 'Whoa', 'Attends, attends', 'Ça sent le dossier', '« Jean-François »']) assert.ok(!(a + b).includes(t), t);
  // Le reste de la fiche est gardé : les réactions (« Pas mal. »), la suite du texte.
  assert.match(a, /il n’en dit jamais plus que « Pas mal\. »/);
  assert.match(a, /Il ne rit jamais de ses propres blagues\. Cheffe, c’est le titre/);
  assert.match(b, /elle rit facilement, souvent la première\.$/);
  // Une fiche sans rubrique « Tics » ne change pas ; une rubrique sans guillemets non plus.
  assert.equal(p.run("stripTics('Aime le funk. Tics : aucun en particulier. Rit fort.')"), 'Aime le funk. Tics : aucun en particulier. Rit fort.');
  assert.equal(p.run("stripTics('Aime le funk. Tics : « Yo » pour saluer. Rit fort.')"), 'Aime le funk. Rit fort.');
  // Envoyée ainsi à chaque intervention (la partie fixe des consignes ne change pas), et au choix d'un titre.
  const pz = J(p.run('personaPayload(true, false, null, null, false)'));
  assert.equal(pz.a, a);
  assert.equal(pz.b, b);
  assert.match(String(p.run('maybePlanPick')), /persona: stripTics\(settings\[S\.persona\] \|\| ''\)/);
  // L'usage du tic permis.
  const oki = J(p.run("sayingsOf().find((x) => x.text === 'Oki-doki')"));
  assert.equal(oki.use, '« Oki-doki » pour dire oui à une idée (rare)');
  assert.equal(oki.rare, true);
  const bg = loadBackground();
  await bg.run('writeAnnouncement(' + JSON.stringify({ kind: 'interlude', host: 'Laeti', cohost: 'Jeff', duo: true, turns: 4, lang: 'fr', next: 'X de Y', persona: { a: 'A.', b: 'B.' },
    focus: { tic: { who: 'B', text: 'Oki-doki', use: oki.use }, rest: [], hasSayings: true, hasFacets: true } }) + ')');
  assert.match(bg.__calls[0].body.messages[0].content, /Expression fétiche : une seule au plus, « Oki-doki » \(B, Jeff\), et seulement si elle tombe juste \(d’après la fiche : Oki-doki pour dire oui à une idée \(rare\)\)\./);
});

test('tics : un tic non permis en tête de phrase est coupé sur l’ordinateur ; une forme courte compte', () => {
  const p = loadPanel();
  p.run('Object.assign(settings, PRESET_JEFF_LAETI);');
  const cut = (t, tic) => J(p.run('cutTics(' + JSON.stringify(t) + ', ' + JSON.stringify({ hasSayings: true, tic: tic ? { text: tic } : null }) + ')'));
  let r = cut("A: Bon, on y va ?\nB: {dry, deadpan} Oki-doki, j'ai prévenu personne. Place à Bad Company.");
  assert.equal(r.text, "A: Bon, on y va ?\nB: {dry, deadpan} J'ai prévenu personne. Place à Bad Company.");
  assert.deepEqual(r.cut, ['Oki-doki']);
  r = cut('A: Le quatrième, oui. Cinq à zéro.\nB: C’est cadeau. Allez, Robin Schulz, Unforgettable.');
  assert.equal(r.text, 'A: Le quatrième, oui. Cinq à zéro.\nB: Allez, Robin Schulz, Unforgettable.');
  r = cut('B: >> Oki-doki, ça suffit, ici c’est Mood DJ.');
  assert.equal(r.text, 'B: >> Ça suffit, ici c’est Mood DJ.');
  r = cut('Il fait nuit. Oki-doki. Cette soirée a un goût de route.');
  assert.equal(r.text, 'Il fait nuit. Cette soirée a un goût de route.');
  // Permis cette fois, en fin de phrase, ou gardé par la fiche ailleurs (« Pas mal. », sa réaction) : rien ne bouge.
  assert.deepEqual(cut('B: Oki-doki, alors on embarque.', 'Oki-doki').cut, []);
  assert.deepEqual(cut('B: C’est pas mal du tout, oki-doki.').cut, []);
  assert.deepEqual(cut('B: Pas mal. Vraiment.').cut, []);
  // Une fiche que Mood DJ n'a pas su lire : rien n'est coupé.
  assert.deepEqual(J(p.run("cutTics('B: Oki-doki, on lance.', { hasSayings: false })")).cut, []);
  // « C'est cadeau. » compte comme « C'est cadeau. Service public. ».
  p.run('var __s = { variety: {} };');
  assert.deepEqual(J(p.run("noteSayings(__s, 'Cinq à zéro pour toi. C’est cadeau. Allez, on lance.', 1e12)")), ['C’est cadeau. Service public.']);
  // Branché avant la voix.
  assert.match(String(p.run('prepareAnnouncement')), /const tc = cutTics\(text, stayB \? focusView : focus\);/);
});

test('fiches de l’équipe livrée (rev 7, puis 8) : « Présente ! » parti, « Oki-doki » rare ; les fiches de la 2.74.1 sont remplacées', () => {
  const p = loadPanel();
  const pack = 'teamPack(\'jefflaeti\')';
  assert.equal(p.run(pack + '.rev'), 8);
  assert.ok(!p.run(pack + '.settings.cohostPersona').includes('Présente'));
  // Les fiches de la 2.74.1, telles qu'elles étaient.
  p.run("var V2741 = { hostPersona: " + pack + ".settings.hostPersona.replace('« Oki-doki » pour dire oui à une idée (rare) ;', '« Oki-doki » pour valider et enchaîner ;'), " +
    "cohostPersona: " + pack + ".settings.cohostPersona.replace('« ’Chier… » en juron doux ;', '« ’Chier… » en juron doux ; « Présente ! » ;') };");
  assert.equal(p.run('textPrint(V2741.hostPersona)'), 'gl8xcc:2349');
  assert.equal(p.run('textPrint(V2741.cohostPersona)'), '1u82oe8:2333');
  // Une installation en 2.74.1 (fiches inversées comme chez Luc) : elles sont mises à jour, à leur place.
  p.run("Object.assign(settings, " + pack + ".settings, { team: 'jefflaeti', presetRev: 6, hostPersona: V2741.cohostPersona, cohostPersona: V2741.hostPersona }); migrateTeams();");
  assert.equal(p.run('settings.hostPersona'), p.run(pack + '.settings.cohostPersona'));
  assert.equal(p.run('settings.cohostPersona'), p.run(pack + '.settings.hostPersona'));
  assert.equal(p.run('settings.presetRev'), 8);
});

test('déchaîné : après trois interventions de suite, une respiration en expressif, sauf sur un temps fort', () => {
  const p = loadPanel();
  p.run("settings.emotion = 'auto'; settings.hostStyle = 'chaleureux'; var __s = { sel: Object.assign(clone(DEFAULT_SEL), { moment: 'fete', mood: '' }), variety: {} };" +
    "var __t = { title: 'Levels', artist: 'Avicii', energy: 5 };");
  const emo = (ev) => p.run("emotionFor(__s, 'interlude', __t, __t, " + (ev || '{}') + ')');
  assert.equal(emo(), 'dechaine');
  p.run('__s.variety.hotRun = 3;');
  assert.equal(emo(), 'expressif');
  assert.equal(emo('{ won: true }'), 'dechaine');
  assert.equal(emo('{ change: true }'), 'dechaine');
  assert.match(String(p.run('sayIt')), /s\.variety\.hotRun = ann\.stat\.emo === 'dechaine' \? \(s\.variety\.hotRun \|\| 0\) \+ 1 : 0/);
});

test('les indications de ton : jamais un rire pour ouvrir, jamais las en déchaîné', async () => {
  const bg = loadBackground();
  await bg.run('writeAnnouncement(' + JSON.stringify({ kind: 'talkover', host: 'Laeti', cohost: 'Jeff', duo: false, lang: 'fr', next: 'X de Y', tags: true, emotion: 'dechaine', persona: { a: 'A.' } }) + ')');
  const s = bg.__calls[0].body.system.map((x) => x.text).join('\n') + bg.__calls[0].body.messages[0].content;
  assert.match(s, /Jamais de rire pour ouvrir l'intervention : on rit de ce qui vient d'être dit\. À ce niveau, jamais de ton las ou éteint \(\{tired\}, \{low\}\)\./);
  assert.match(s, /« walking away from the mic »/);
});
