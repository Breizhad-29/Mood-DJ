'use strict';
// 2.77.0 : la mémoire longue (Luc, 16 décembre : « les mêmes expressions qui se répètent… l'intro de l'interview déjà abordée
// hier… la météo… voir pour créer un fichier historique… des flash-back »), les façons de dire, les rubriques et quatre jeux.
const test = require('node:test');
const assert = require('node:assert/strict');
const { loadBackground, loadPanel } = require('./helpers');

const J = (x) => JSON.parse(JSON.stringify(x));
const H = 3600e3;
const DAY = 86400000;
// Un mercredi soir, 21 h.
const NOW = new Date(2026, 11, 16, 21, 0, 0).getTime();

function announce(bg, extra) {
  return bg.run('writeAnnouncement(' + JSON.stringify(Object.assign({
    kind: 'interlude', host: 'Jeff', cohost: 'Laeti', hostGender: 'homme', cohostGender: 'femme', duo: true, turns: 4, lang: 'fr',
    next: 'Levels de Avicii', previous: 'Hello de Martin Solveig', persona: { a: 'Fiche A.', b: 'Fiche B.' }
  }, extra)) + ')').then(() => bg.__calls[0].body.messages[0].content);
}

test('façons de dire : une centaine, tirées sans revenir avant trois jours, et seulement quand elles ont leur place', () => {
  const p = loadPanel();
  assert.ok(p.run('faconCount()') >= 80);
  // Jamais deux fois la même tant qu'il en reste de neuves (le lancement, en duo).
  const n = p.run('LAUNCH_WAYS.filter((x) => !x.solo).length');
  const got = [];
  for (let i = 0; i < n; i++) got.push(p.run('drawFacon(LAUNCH_WAYS, "l", true, ' + (NOW + i * 60e3) + ')'));
  assert.equal(new Set(got).size, n);
  // Toutes ont servi : la plus ancienne revient.
  assert.equal(p.run('drawFacon(LAUNCH_WAYS, "l", true, ' + (NOW + n * 60e3) + ')'), got[0]);
  // Trois jours plus tard, elles sont toutes neuves.
  assert.equal(p.run('faconUsed("l", ' + (NOW + 4 * DAY) + ').length'), 0);
  // En solo, jamais une façon pour deux.
  for (let i = 0; i < 30; i++) {
    const t = p.run('drawFacon(OPEN_WAYS, "o", false, ' + (NOW + i) + ')');
    assert.ok(!p.run('OPEN_WAYS.find((x) => x.t === ' + JSON.stringify(t) + ').duo'));
  }
  // Ouverture d'émission : sa façon ; un jeu ou un retour à la musique : pas de lancement imposé.
  p.run('Math.random = () => 0.1;');
  assert.ok(J(p.run('faconsFor({ kind: "intro", duo: true, now: ' + NOW + ' })')).intro);
  const g = J(p.run('faconsFor({ kind: "interlude", duo: true, now: ' + NOW + ', game: true })'));
  assert.ok(!g.open && !g.launch);
  const pv = J(p.run('faconsFor({ kind: "interlude", duo: true, now: ' + NOW + ', pivot: true })'));
  assert.ok(pv.open && !pv.launch);
  const w = J(p.run('faconsFor({ kind: "interlude", duo: true, now: ' + NOW + ', weather: true, bye: true })'));
  assert.ok(w.weather && w.bye && w.launch);
});

test('façons, débuts entendus et ouvertures d’avant : dans le texte envoyé à l’IA', async () => {
  const bg = loadBackground();
  const u = await announce(bg, {
    facons: { open: 'par une question à l’autre', launch: 'par le prénom de l’artiste seulement' },
    introsBefore: ['hier : l’interview d’un personnage de l’univers (début : « Ce soir on reçoit… »)'],
    heard: { opens: ['Tu vas me dire que'], ends: ['celui-là je l’ai en boucle'] }
  });
  assert.match(u, /Pour commencer cette fois, si ça colle : par une question à l’autre\./);
  assert.match(u, /Pour lancer le titre cette fois : par le prénom de l’artiste seulement\./);
  assert.match(u, /LES OUVERTURES DES DERNIÈRES ÉMISSIONS[^\n]*\n- hier : l’interview d’un personnage/);
  assert.match(u, /Débuts déjà entendus ces derniers jours, à ne pas reprendre : « Tu vas me dire que… »/);
  assert.match(u, /Fins et lancements déjà entendus[^:]*: « celui-là je l’ai en boucle »/);
  // Un départ d'invité : sa façon de se quitter, et les formules usées interdites.
  assert.match(bg.run('byeLine')({ facons: { bye: 'sur une blague' } }), /Pour se quitter cette fois : sur une blague\. .*reviens quand tu veux/);
});

test('ouvertures d’avant et débuts entendus : pris dans le journal d’antenne, hors émission en cours', () => {
  const p = loadPanel();
  p.run('airJournal = ' + JSON.stringify([
    { t: NOW - 2 * DAY, sid: 'x', kind: 'intro', idea: 'L’interview d’Arthur', open: 'Ce soir on reçoit', end: 'et c’est parti', subj: [] },
    { t: NOW - 26 * H, sid: 'y', kind: 'interlude', idea: 'Une idée', open: 'Tu vas me dire que', end: 'celui-là je l’ai en boucle', subj: [] },
    { t: NOW - 5 * DAY, sid: 'z', kind: 'interlude', idea: 'Trop vieux', open: 'Vieux début', end: 'vieille fin', subj: [] },
    { t: NOW - 10 * 60e3, sid: 'cur', kind: 'intro', idea: 'Celle de ce soir', open: 'Bonsoir', end: 'fin', subj: [] }
  ]) + ';');
  const ib = J(p.run('introsBefore({ id: "cur" }, ' + NOW + ')'));
  assert.equal(ib.length, 1);
  assert.match(ib[0], /L’interview d’Arthur \(début : « Ce soir on reçoit… »\)/);
  const hd = J(p.run('heardLately({ id: "cur" }, ' + NOW + ')'));
  assert.deepEqual(hd.opens, ['Ce soir on reçoit', 'Tu vas me dire que']);
  assert.ok(hd.ends.includes('celui-là je l’ai en boucle') && !hd.ends.includes('vieille fin') && !hd.ends.includes('fin'));
  // La fin d'une intervention : ses derniers mots.
  assert.equal(p.run('endOf("Bon, on y va. Voici Levels, celui-là je l’ai en boucle !")'), 'Voici Levels, celui-là je l’ai en boucle !');
});

test('météo : toutes les deux heures par défaut, un réglage, et jamais deux fois la même information', () => {
  const p = loadPanel();
  assert.equal(p.run('weatherFreq()'), 'normale');
  assert.equal(p.run('weatherGapMin()'), 120);
  p.run('settings.weatherFreq = "rare";');
  assert.equal(p.run('weatherGapMin()'), 240);
  p.run('settings.weatherFreq = "jamais";');
  assert.equal(p.run('weatherFreq()'), 'jamais');
  // Les prévisions de demain, dites à 19 h 40 : à 21 h, mêmes prévisions (degrés près), pas redites.
  p.run('var __w = { temp: 7, city: "Rennes", desc: "couvert", later: { label: "cette nuit", desc: "couvert", min: 4, max: 6 },' +
    ' days: [{ day: "jeudi", desc: "couvert", min: 3, max: 9 }, { day: "vendredi", desc: "pluie", min: 5, max: 10 }] };');
  const k1 = J(p.run('weatherKeys(__w, "tomorrow", ' + (NOW - 80 * 60e3) + ')'));
  p.run('weatherAired(' + JSON.stringify(k1) + ', ' + (NOW - 80 * 60e3) + ')');
  p.run('__w.days[0].max = 10;');
  assert.equal(p.run('weatherFresh(__w, "tomorrow", ' + NOW + ')'), false);
  assert.equal(p.run('weatherFresh(__w, "now", ' + NOW + ')'), true);
  // Rien de neuf à dire : pas de météo.
  assert.equal(p.run('weatherWhen(__w, 21, "", () => false)'), '');
  assert.notEqual(p.run('weatherWhen(__w, 21, "", (id) => id === "now")'), '');
  // Douze heures plus tard, c'est oublié.
  assert.equal(p.run('weatherFresh(__w, "tomorrow", ' + (NOW + 13 * H) + ')'), true);
  // Le panneau ne la prévoit que si le réglage le permet, et à l'écart voulu.
  const src = String(p.run('planAnnouncement'));
  assert.match(src, /weatherFreq\(\) !== 'jamais'/);
  assert.match(src, /weatherGapMin\(\)/);
});

test('les objets du lieu se reposent trois jours quand ils ont servi de motif', () => {
  const p = loadPanel();
  const place = 'Le studio est au fond d’un vieux bar du port. Sur le comptoir : un sous-bock à l’effigie du phare, une boule à neige, un ukulélé.';
  p.run('airJournal = ' + JSON.stringify([{ t: NOW - DAY, sid: 'x', kind: 'interlude', idea: 'Le sous-bock', subj: [], mot: ['sous-bock'] }]) + ';');
  const out = p.run('placeFresh(' + JSON.stringify(place) + ', ' + NOW + ')');
  assert.match(out, /^Le studio est au fond d’un vieux bar du port\./);
  assert.doesNotMatch(out, /sous-bock/);
  assert.match(out, /boule à neige/);
  // Quatre jours après, il revient.
  assert.match(p.run('placeFresh(' + JSON.stringify(place) + ', ' + (NOW + 3 * DAY) + ')'), /sous-bock/);
});

test('historique d’antenne : les émissions, les titres et ce qui s’est dit, dans l’ordre, à télécharger', () => {
  const p = loadPanel();
  const t0 = NOW - DAY - 2 * H;
  p.run('showHistory = ' + JSON.stringify([{ id: 's1', at: t0, label: 'Électro · fête', moment: 'Fête', host: 'Jeff', cohost: 'Laeti', score: { A: 2, B: 3 },
    tracks: [{ a: 'Avicii', t: 'Levels', at: t0 + 5 * 60e3, p: '' }, { a: 'Daft Punk', t: 'One More Time', at: t0 + 9 * 60e3, p: 'Ty Loup' }] }]) + ';');
  p.run('airJournal = ' + JSON.stringify([
    { t: t0 + 7 * 60e3, sid: 's1', kind: 'interlude', idea: 'Jeff raconte son premier concert', gm: 'Devine l’année : Laeti trouve', up: true, who: 'One More Time', subj: [] },
    { t: t0 + 60e3, sid: 's1', kind: 'intro', idea: 'Ouverture de la fête', subj: [] }
  ]) + ';');
  const txt = p.run('historyText(' + NOW + ')');
  const order = ['Émission « Électro · fête »', 'Ouverture de la fête', 'Avicii – Levels', 'premier concert', 'One More Time (choisi par Ty Loup)'].map((x) => txt.indexOf(x));
  assert.ok(order.every((i) => i > 0), txt);
  assert.deepEqual(order.slice().sort((a, b) => a - b), order);
  assert.match(txt, /Devine l’année : Laeti trouve — 👍 → One More Time/);
  assert.match(txt, /== mardi 15 décembre|== mardi/);
  assert.deepEqual(J(p.run('historyCounts(' + NOW + ')')), { days: 1, tracks: 2, air: 2 });
  // Un 👍 marque l'intervention passée à quelques secondes près.
  p.run('airMarkUp(' + (t0 + 60e3 + 4000) + ', true)');
  assert.equal(p.run('airJournal.find((e) => e.kind === "intro").up'), true);
  // Les titres gardent leur heure et qui les a choisis.
  assert.match(String(p.run('recordShow')), /at: t\.playAt \|\| 0,\s+p: /);
});

test('flash-back : un vrai moment d’une autre émission de la même équipe, avec son jour, jamais rappelé deux fois', () => {
  const p = loadPanel();
  const team = p.run('teamId()');
  const e = (o) => Object.assign({ sid: 'old', team, kind: 'interlude', cat: 'discussions', idea: 'Laeti défend les slows de fin de soirée contre Jeff', subj: [] }, o);
  p.run('airJournal = ' + JSON.stringify([
    e({ t: NOW - 2 * H }),
    e({ t: NOW - 26 * H, subj: ['a:' + p.run('C.artistKey("Avicii")')], idea: 'Jeff raconte qu’il a vu Avicii à Ibiza, Laeti n’y croit pas' }),
    e({ t: NOW - 3 * DAY, team: 'autre', up: true }),
    e({ t: NOW - 4 * DAY, sid: 'cur', up: true }),
    e({ t: NOW - 5 * DAY, kind: 'intro', up: true })
  ]) + ';');
  p.run('Math.random = () => 0;');
  const fb = J(p.run('flashbackPick({ id: "cur" }, null, { title: "Levels", artist: "Avicii" }, ' + NOW + ')'));
  assert.equal(fb.t, NOW - 26 * H);
  assert.equal(fb.when, 'hier soir');
  assert.equal(fb.same, true);
  // Rappelé : il ne revient pas avant quinze jours, et il n'y a plus rien d'autre de bon.
  p.run('flashbackAired(' + fb.t + ', ' + NOW + ')');
  assert.equal(p.run('flashbackPick({ id: "cur" }, null, { title: "Levels", artist: "Avicii" }, ' + NOW + ')'), null);
  // Le moment, dit comme à l'oral.
  const when = (ms) => p.run('flashbackWhen(' + (NOW - ms) + ', ' + NOW + ')');
  assert.equal(when(3 * H), 'ce soir');
  assert.equal(when(2 * DAY), 'lundi soir');
  assert.equal(when(9 * DAY), 'la semaine dernière');
  assert.equal(when(20 * DAY), 'il y a 20 jours');
  // Le panneau le prévoit en discussion ou en bavardage, deux fois par émission au plus, si la rubrique est allumée.
  const src = String(p.run('prepareAnnouncement'));
  assert.match(src, /rubriqueOn\('flashback'\)/);
  assert.match(src, /\(v\.flashbackN \|\| 0\) < 2/);
});

test('flash-back : la consigne envoyée à l’IA, sans rien inventer', async () => {
  const bg = loadBackground();
  const u = await announce(bg, { flashback: { when: 'hier soir', idea: 'Jeff raconte qu’il a vu Avicii à Ibiza', gm: 'Qui chante ? : Laeti trouve', gu: '', who: 'Levels', up: true } });
  assert.match(u, /FLASH-BACK \(vrai, tiré de l'historique d'antenne\) : hier soir, à l'antenne : Jeff raconte qu’il a vu Avicii à Ibiza \(jeu : Qui chante \? : Laeti trouve\)/);
  assert.match(u, /L'auditeur avait aimé ce moment\./);
  assert.match(u, /n'invente aucun détail que cette ligne ne donne pas/);
});

test('paroles : le titre dit à l’antenne n’est pas une citation des paroles', () => {
  const p = loadPanel();
  // Journal du 16 décembre : la source des paroles donne le titre sans sa parenthèse, que la chanson chante.
  const lyrics = [{ title: 'A Girl\'s Gotta Do', text: 'Yeah a girl\'s gotta do what a girl\'s gotta do\nI\'m gonna stand my ground and never let you go' }];
  const text = 'Et voici A Girl\'s Gotta Do (What A Girl\'s Gotta Do), de Mindy McCready !';
  const titles = ['A Girl\'s Gotta Do (What A Girl\'s Gotta Do)', 'Mindy McCready'];
  const q = (t, ti) => p.run('quotesLyrics(' + JSON.stringify(t) + ', ' + JSON.stringify(lyrics) + (ti ? ', ' + JSON.stringify(ti) : '') + ')');
  assert.notEqual(q(text), '');
  assert.equal(q(text, titles), '');
  // Un vrai bout des paroles reste repéré.
  assert.equal(q('Comme elle dit : I\'m gonna stand my ground and never let you go !', titles), 'i m gonna stand my ground');
  // Le panneau passe les titres et les artistes.
  assert.match(String(p.run('prepareAnnouncement')), /quotesLyrics\(out\.text,[^;]*\[prev, next\]\.filter\(Boolean\)\.flatMap\(\(t\) => \[t\.title, t\.artist\]\)/);
});

test('quatre jeux de plus : avant la gloire, mot pour mot, plus ou moins, mythe ou réalité', async () => {
  const p = loadPanel();
  // Les métiers du spectacle ne comptent pas (acteur, animateur…).
  assert.equal(p.run('factBefore("Artiste. métiers : chanteur, auteur-compositeur, acteur, mannequin ; genres : pop")'), 'mannequin');
  assert.equal(p.run('factBefore("métiers : chanteur, guitariste")'), '');
  assert.equal(p.run('englishTitle("Save a Horse (Ride a Cowboy)")'), 'Save a Horse');
  assert.equal(p.run('englishTitle("La Vie en rose")'), '');
  assert.equal(p.run('englishTitle("Levels")'), '');
  const pm = J(p.run('plusMoinsValue(null, { title: "X", duration: 215 }, "")'));
  assert.equal(pm.kind, 'duree');
  assert.equal(pm.value, 215);
  const facts = 'Avicii, DJ suédois. métiers : DJ, producteur, ' + 'programmeur'.padEnd(20) + ' ; ' + 'x'.repeat(420);
  const nx = { title: 'Wake Me Up', artist: 'Avicii', duration: 247 };
  const can = J(p.run('gamesPossible({ title: "Hello", duration: 200 }, ' + JSON.stringify(nx) + ', ' + JSON.stringify(facts) + ')'));
  for (const g of ['avant', 'motpourmot', 'plusmoins', 'mythe']) assert.ok(can.includes(g), g);
  for (const g of ['avant', 'motpourmot', 'plusmoins', 'mythe']) {
    p.run('settings.gameList = ["' + g + '"];');
    const ex = J(await p.run('buildGame({ score: { A: 0, B: 0 }, variety: {} }, { title: "Hello", duration: 200 }, ' + JSON.stringify(nx) + ', ' + JSON.stringify(facts) + ', true, "A")'));
    assert.equal(ex.game, g);
    const bg = loadBackground();
    const line = bg.run('gameLine')(ex, true, 'A (Jeff)', 'Jeff', 'Laeti', 'Jeff', 'Laeti', true);
    assert.match(line, { avant: /AVANT LA GLOIRE.*programmeur/, motpourmot: /MOT POUR MOT.*« Wake Me Up »/, plusmoins: /PLUS OU MOINS.*Laeti propose/, mythe: /MYTHE OU RÉALITÉ/ }[g]);
    assert.match(line, /RÉPONSE :/);
  }
  assert.equal(p.run('GAMES.length'), 11);
});

test('rubriques : toutes allumées par défaut, chacune s’éteint, et une rubrique éteinte ne passe plus', () => {
  const p = loadPanel();
  const ids = J(p.run('RUBRIQUE_IDS'));
  for (const id of ['saviez', 'metier', 'chiffre', 'pitch', 'flashback', 'ephemeride', 'pourcontre', 'top3']) assert.ok(ids.includes(id), id);
  assert.ok(ids.every((id) => p.run('rubriqueOn("' + id + '")')));
  p.run('settings.rubriqueList = ["saviez"];');
  assert.equal(p.run('rubriqueOn("saviez")'), true);
  assert.equal(p.run('rubriqueOn("pitch")'), false);
  // Les angles d'une rubrique éteinte ne sont plus tirés, ni ses formats de discussion.
  assert.match(String(p.run('catAngle')), /!a\.rub \|\| rubriqueOn\(a\.rub\)/);
  assert.match(String(p.run('prepareAnnouncement')), /rubriqueOn\('ephemeride'\)/);
  assert.equal(p.run('rubriqueName("pitch")'), 'Le pitch');
});

test('artistes : un seul similaire par artiste et par heure, et quinze titres d’écart avant de le revoir', () => {
  const p = loadPanel();
  assert.equal(p.run('SIM_CAP'), 1);
  assert.equal(p.run('ARTIST_WINDOW'), 15);
  // Un artiste déjà passé il y a moins de quinze titres pèse plus lourd contre lui.
  const src = require('fs').readFileSync(require('path').join(__dirname, '..', 'mood-dj', 'core.js'), 'utf8');
  assert.match(src, /d <= 3 \? 6 : d <= 8 \? 4 : 2\.2/);
});

test('fiches : une chanson française courte prend aussi l’article anglais, à traduire', async () => {
  const bg = loadBackground();
  bg.run("wikiQuery = async (lang, q) => (q.prop === 'langlinks' ? { query: { pages: { 1: { langlinks: [{ '*': 'Wake Me Up (Avicii song)' }] } } } } : {});" +
    "wikiFull = async (lang, t) => (lang === 'en' && t === 'Wake Me Up (Avicii song)' ? 'The song was written in 2013. '.repeat(40) : '');");
  const en = await bg.run('songEnglish("Wake Me Up (chanson)")');
  assert.match(en, /The song was written in 2013/);
  assert.ok(en.length <= 1700);
  // Les métiers et quelques autres faits de Wikidata sont lus.
  const props = J(bg.run('WD_PROPS'));
  const flat = JSON.stringify(props);
  for (const k of ['P106', 'P1477', 'P1411', 'P676']) assert.ok(flat.includes(k), k);
});
