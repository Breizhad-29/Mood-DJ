'use strict';
// 2.46 : le journal d'antenne (ce qui a été dit, gardé d'une émission à l'autre) et le contrôle anti-doublons
// (règles tenues par Mood DJ, puis une réécriture quand un texte ressemble trop aux précédents).
const test = require('node:test');
const assert = require('node:assert/strict');
const { loadPanel, loadBackground } = require('./helpers');

const plain = (x) => JSON.parse(JSON.stringify(x));
const DAY = 86400000;

test('journal : une ligne par intervention, gardée 30 jours, relue par sujet d’une émission à l’autre', () => {
  const p = loadPanel();
  p.run("var __now = Date.now(); var __e = (o) => Object.assign({ t: __now, sid: 's1', team: 'mooddj', kind: 'interlude', cat: 'anecdotes', angle: 'anecdote', rub: '', who: 'X de Y', idea: 'une idée', open: 'Alors là', subj: [] }, o);");
  // Rangement : trop vieux, sans idée ou mal formé, c'est écarté ; l'ordre est celui du passage à l'antenne.
  const kept = plain(p.run("cleanJournal([__e({ t: __now - 31 * 86400000, idea: 'trop vieux' }), __e({ idea: '' }), null, 'x', __e({ t: __now - 1000, idea: 'B' }), __e({ t: __now - 5000, idea: '  A  ', subj: ['a:police', 12, ''] })])"));
  assert.deepEqual(kept.map((e) => e.idea), ['A', 'B']);
  assert.deepEqual(kept[0].subj, ['a:police']);
  assert.equal(p.run('AIR_TTL'), 30 * DAY);
  // Une intervention passe : elle entre dans le journal.
  p.run("airJournal = []; store = () => {};" +
    "airNote(__e({ t: __now - 3 * 86400000, sid: 'hier', idea: 'The Police, la chanson d’amour qui parle de surveillance', subj: ['a:police', 's:police|every breath you take'] }));" +
    "airNote(__e({ t: __now - 2 * 86400000, sid: 'hier', cat: 'bavardage', angle: 'bavardage', idea: 'le café froid de Jeff', subj: ['a:toto'] }));" +
    "airNote(__e({ t: __now - 2 * 86400000 - 5000, sid: 'hier', cat: 'discussions', angle: 'debat', idea: 'débat : les solos trop longs', subj: ['a:queen'] }));" +
    "airNote(__e({ t: __now - 60000, sid: 's1', cat: 'titres', angle: 'programme', idea: 'programme : trois titres rock', subj: ['a:blur'] }));" +
    "airNote(__e({ t: __now - 30000, sid: 's1', idea: 'Blur, enregistré en une prise', subj: ['a:blur'] }));");
  assert.equal(p.run('airJournal.length'), 5);
  assert.equal(p.run("airSeen('a:police')"), true);
  assert.equal(p.run("airSeen('a:police', __now - 86400000)"), false, 'pas depuis hier');
  assert.equal(p.run("airSeen('a:inconnu')"), false);
  // Avant un texte : toute l'émission en cours, et des émissions passées seulement ce qui touche le même sujet.
  const forPolice = plain(p.run("airLinesFor({ id: 's1' }, { subjects: ['a:police'], angle: 'anecdote', cat: 'anecdotes', rub: '', now: __now })"));
  assert.deepEqual(forPolice.show, ['présentation · programme : trois titres rock', 'anecdote · Blur, enregistré en une prise']);
  assert.equal(forPolice.before.length, 1);
  assert.match(forPolice.before[0], /^il y a 3 jours : anecdote · The Police, la chanson d’amour qui parle de surveillance$/);
  // Une discussion du même type qu'une précédente : son idée est rappelée, pas le bavardage d'un autre sujet.
  const forDebat = plain(p.run("airLinesFor({ id: 's1' }, { subjects: ['a:abba'], angle: 'debat', cat: 'discussions', rub: '', now: __now })"));
  assert.deepEqual(forDebat.before, ['il y a 2 jours : discussion · débat : les solos trop longs']);
  // Une anecdote sur un artiste jamais raconté : rien à rappeler des émissions passées.
  assert.deepEqual(plain(p.run("airLinesFor({ id: 's1' }, { subjects: ['a:abba'], angle: 'anecdote', cat: 'anecdotes', rub: '', now: __now })")).before, []);
  // Oublier une émission, puis tout.
  p.run("airForget('hier');");
  assert.deepEqual(plain(p.run('airJournal.map((e) => e.sid)')), ['s1', 's1']);
  p.run('airForget();');
  assert.equal(p.run('airJournal.length'), 0);
  // Le journal part dans la sauvegarde.
  assert.ok([...p.run('BACKUP_KEYS')].includes('airJournal'));
});

test('contrôle après écriture : même début, même formule ou même contenu ; les titres et les artistes ne comptent pas', () => {
  const p = loadPanel();
  const close = (text, lines, skip) => plain(p.run('tooClose(' + JSON.stringify(text) + ', ' + JSON.stringify(lines) + ', new Set(simWords(' + JSON.stringify(skip || '') + ')))'));
  const lines = [
    "Vrai ou faux, le verdict tombe sur Mood DJ ! Every Breath You Take, écrit par Sting et lui seul ? Vrai ! Un seul nom au crédit.",
    "On redescend doucement après ce riff qui ne lâche rien, et la suite va vous réveiller pour de bon.",
    "Ça s'est passé un vingt-six novembre : mille neuf cent soixante-seize, les Sex Pistols sortent Anarchy in the U.K. ! Un riff qui crache, et le punk débarque sur les ondes anglaises."
  ];
  // Rien de commun : pas de réécriture.
  assert.equal(close("Tiens, celle-là me rappelle les trajets de nuit, fenêtre ouverte, sans rien dire à personne pendant des heures.", lines), null);
  // Les trois mêmes premiers mots qu'une intervention récente.
  const d = close("Vrai ou faux, pièce en l'air : Work Shoes est classé rock alternatif et hip-hop à la fois dans les bacs.", lines);
  assert.equal(d.why, 'debut');
  assert.match(d.quote, /^Vrai ou faux,/);
  // Une suite de sept mots reprise à l'identique.
  const f = close("Je te jure, les Sex Pistols sortent Anarchy in the U.K. et tout le monde tombe de sa chaise ce jour-là.", lines);
  assert.equal(f.why, 'formule');
  // La même suite, mais faite du titre et de l'artiste qu'on lance : ce n'est pas une redite.
  assert.equal(close("Et maintenant, sans transition aucune, les Sex Pistols sortent Anarchy in the U.K. de leur manche pour vous.", lines, 'les Sex Pistols sortent Anarchy in the U.K.'), null);
  // Le même fait redit avec d'autres tournures : la moitié des mots porteurs en commun.
  const c = close("Petit retour en arrière : novembre mille neuf cent soixante-seize, les Pistols sortent leur Anarchy, le punk débarque et crache son riff sur les ondes anglaises.", lines);
  assert.ok(c && (c.why === 'contenu' || c.why === 'formule'), JSON.stringify(c));
  // Un texte très court, ou une émission qui commence : rien à comparer.
  assert.equal(close('Allez, on y va.', lines), null);
  assert.equal(close("Vrai ou faux, pièce en l'air : Work Shoes est classé rock alternatif et hip-hop à la fois.", []), null);
  // Le début n'est comparé qu'aux huit dernières interventions.
  const many = [lines[0]].concat(Array.from({ length: 8 }, (x, i) => 'Intervention numéro ' + i + ' qui parle de tout autre chose, vraiment sans aucun rapport avec le reste.'));
  assert.equal(close("Vrai ou faux, pièce en l'air : Work Shoes est classé rock alternatif et hip-hop à la fois dans les bacs.", many), null);
});

test('consignes : la ligne de carnet est demandée, le journal est rappelé, la réécriture cite ce qui se répétait', async () => {
  const bg = loadBackground({ reply: "A: Sting l'a écrite en pleine séparation, et ça parle de surveillance.\nB: Charmant.\nCARNET : The Police, la chanson d'amour qui parle de surveillance" });
  const ask = async (payload) => {
    bg.__calls.length = 0;
    const out = await bg.run('writeAnnouncement(' + JSON.stringify(payload) + ')');
    const b = bg.__calls[0].body;
    return { out, stable: b.system[0].text, user: b.messages.map((m) => (typeof m.content === 'string' ? m.content : JSON.stringify(m.content))).join('\n') };
  };
  const base = { kind: 'interlude', host: 'Laeti', cohost: 'Jeff', duo: true, turns: 3, next: 'Every Breath You Take de The Police' };
  const one = await ask(base);
  assert.match(one.user, /CARNET \(ligne cachée, jamais lue à l'antenne, hors du nombre de mots\) : après le texte, sur sa propre ligne, écris « CARNET : … »/);
  // La ligne n'est pas lue : elle repart, cachée, vers le panneau.
  const [spoken, hidden] = one.out.split('\n@@MDJ@@');
  assert.doesNotMatch(spoken, /CARNET/);
  assert.equal(JSON.parse(hidden).carnet, "The Police, la chanson d'amour qui parle de surveillance");
  assert.doesNotMatch(one.user, /CARNET D'ANTENNE|RÉÉCRITURE/);
  // Avec un journal : l'émission en cours, puis les émissions passées sur le même sujet.
  const two = await ask(Object.assign({ journal: { show: ['anecdote · Blur, enregistré en une prise'], before: ['hier : anecdote · The Police, la séparation de Sting'] } }, base));
  assert.match(two.user, /CARNET D'ANTENNE, déjà dit dans cette émission \(ne reprends aucune de ces idées, ni la même chute, ni la même histoire sur le même artiste : trouve autre chose\) :\n- anecdote · Blur, enregistré en une prise/);
  assert.match(two.user, /Déjà dit dans de précédentes émissions, sur le même sujet [^\n]+:\n- hier : anecdote · The Police, la séparation de Sting/);
  // La partie fixe des consignes (le cache) ne bouge pas avec le journal.
  assert.equal(two.stable, one.stable);
  // Réécriture : la raison et l'extrait sont cités, la première version est jointe.
  const three = await ask(Object.assign({ retry: { why: 'debut', quote: 'Vrai ou faux, le verdict', first: 'Vrai ou faux, le verdict tombe.' } }, base));
  assert.match(three.user, /RÉÉCRITURE DEMANDÉE : ta première version commençait comme une intervention récente \(« Vrai ou faux, le verdict… »\)\. Écris-la autrement/);
  assert.match(three.user, /Première version, à ne pas reprendre : Vrai ou faux, le verdict tombe\./);
  assert.match((await ask(Object.assign({ retry: { why: 'formule', quote: 'les Sex Pistols sortent Anarchy' } }, base))).user, /reprenait presque mot pour mot une formule déjà dite \(« les Sex Pistols sortent Anarchy »\)/);
  assert.match((await ask(Object.assign({ retry: { why: 'contenu' } }, base))).user, /redisait à peu près la même chose qu'une intervention récente/);
  // La rubrique : nommée au début, ou pas dans les premiers mots quand Mood DJ le demande.
  assert.match((await ask(Object.assign({ rubrique: 'La minute culture' }, base))).user, /RUBRIQUE : cette intervention est la rubrique « La minute culture » de l'émission\. Nomme-la au début, naturellement/);
  assert.match((await ask(Object.assign({ rubrique: 'La minute culture', rubFirst: false }, base))).user, /Cette fois, elle ne s'ouvre pas sur le nom de la rubrique : entre par autre chose/);
  // Le mot de la fin n'a pas de ligne de carnet.
  assert.doesNotMatch((await ask(Object.assign({}, base, { kind: 'outro' }))).user, /CARNET \(ligne cachée/);
});

// Une émission de test : la fausse IA rend le texte voulu, les fiches sont fournies.
const SETUP = "var __calls = []; var __replies = []; claude = async (action, payload) => { if (action === 'announce') { __calls.push(JSON.parse(JSON.stringify(payload))); var r = __replies.length ? __replies.shift() : 'Une histoire toute neuve numéro ' + __calls.length + ', racontée autrement, puis le titre arrive sans prévenir.'; if (r === '!') throw new Error('panne'); return r; } if (action === 'ephemeride') return { items: __eph }; return {}; };" +
  "var __eph = []; var __fiche = 'Le titre a été écrit en une nuit, en 1997.'; factsFor = async () => ({ text: __fiche, src: 'wiki' }); genreFacts = async () => ({ title: 'Rock', text: 'Le rock est né dans les années cinquante.' }); weatherLine = async () => '';" +
  "speak = async () => {}; call = async () => ({ ok: true }); callSafe = async () => ({ ok: true }); store = () => {}; toldCache = {}; airJournal = []; wikiCache = {};" +
  "Object.assign(settings, { radio: true, programme: false, claudeAnnounce: true, radioFreq: 'every', rhythm: 'regulier', guestFreq: 0, hostPicks: 0, loreLevel: 0, voiceEngine: 'systeme', hostName: 'Alex' }); hasKey = true;" +
  "settings.talkMix = { titres: 0, anecdotes: 100, discussions: 0, jeux: 0, bavardage: 0 };" +
  "var __t = (k, artist) => ({ key: 'k' + k, title: 'Titre ' + k, artist: artist || 'Artiste ' + k, energy: 3 });" +
  "var __mk = (id) => ({ id: id || 's1', sel: clone(DEFAULT_SEL), queue: [], played: [], lastLines: [], startedAt: Date.now(), transitions: 3 });";

test('à l’antenne : l’intervention entre dans le journal quand elle passe, avec l’idée donnée par l’IA', async () => {
  const p = loadPanel();
  // L'anecdote porte sur le titre lancé (le type d'anecdote est fixé : c'est le journal qu'on vérifie ici).
  p.run(SETUP + "var __s = __mk(); var __plan = planAnnouncement; planAnnouncement = function () { var pl = __plan.apply(null, arguments); if (pl.cat === 'anecdotes') pl.angle = ANGLES_SOLO.find((a) => a.id === 'anecdote'); return pl; };");
  p.run("__replies = ['Sting a écrit ça en pleine séparation, et ça parle de surveillance.\\n@@MDJ@@' + JSON.stringify({ carnet: 'Artiste 2, la chanson d’amour qui parle de surveillance' })];");
  const ann = await p.run("prepareAnnouncement(__s, 'interlude', __t(1), __t(2), Date.now() + 6e4, { voice: 'later' })");
  assert.equal(p.run('airJournal.length'), 0, 'préparée, pas encore dite');
  assert.equal(plain(ann.air).idea, 'Artiste 2, la chanson d’amour qui parle de surveillance');
  await p.run('sayIt')(ann);
  const e = plain(p.run('airJournal[0]'));
  assert.equal(e.idea, 'Artiste 2, la chanson d’amour qui parle de surveillance');
  assert.equal(e.sid, 's1');
  assert.equal(e.cat, 'anecdotes');
  assert.equal(e.who, 'Titre 2 de Artiste 2');
  assert.ok(e.subj.includes('a:' + p.run("C.artistKey('Artiste 2')")) && e.subj.some((k) => k.startsWith('s:')));
  assert.ok(Date.now() - e.t < 5000);
  // Sans ligne de carnet : la première phrase du texte.
  p.run("__replies = ['Une première phrase qui dit tout. Et une deuxième pour la route.'];");
  const b = await p.run("prepareAnnouncement(__s, 'interlude', __t(2), __t(3), Date.now() + 6e4, { voice: 'later' })");
  assert.equal(plain(b.air).idea, 'Une première phrase qui dit tout.');
  await p.run('sayIt')(b);
  // L'intervention suivante reçoit le journal de l'émission.
  await p.run("prepareAnnouncement(__s, 'interlude', __t(3), __t(4), Date.now() + 6e4, { voice: 'later' })");
  const j = plain(p.run('__calls[__calls.length - 1].journal'));
  assert.deepEqual(j.show, ['anecdote · Artiste 2, la chanson d’amour qui parle de surveillance', 'anecdote · Une première phrase qui dit tout.']);
  assert.deepEqual(j.before, []);
  // Une autre émission, le même artiste : l'idée d'avant est rappelée.
  p.run("var __s2 = __mk('s2');");
  await p.run("prepareAnnouncement(__s2, 'interlude', __t(8), __t(2), Date.now() + 50 * 60e3, { voice: 'later' })");
  const j2 = plain(p.run('__calls[__calls.length - 1].journal'));
  assert.deepEqual(j2.show, []);
  assert.equal(j2.before.length, 1);
  assert.match(j2.before[0], /Artiste 2, la chanson d’amour qui parle de surveillance$/);
  // Un exemple des Réglages et des phrases toutes faites n'écrivent rien dans le journal.
  const n = p.run('airJournal.length');
  const demo = await p.run("prepareAnnouncement({ id: 'demo', sel: __s.sel, lastLines: [], played: [], queue: [], demo: 'talkover' }, 'talkover', __t(1), __t(2))");
  await p.run('sayIt')(demo);
  p.run("__replies = ['!'];");
  const canned = await p.run("prepareAnnouncement(__s, 'interlude', __t(4), __t(5), Date.now() + 6e4, { voice: 'later' })");
  assert.equal(canned.air, null);
  await p.run('sayIt')(canned);
  assert.equal(p.run('airJournal.length'), n);
});

test('réécriture : demandée une fois quand le texte ressemble trop, jamais sans le temps de la faire', async () => {
  const p = loadPanel();
  const SAME = 'Vrai ou faux, le verdict tombe ici : ce titre a été enregistré en une seule prise, un soir de pluie.';
  p.run(SETUP + "var __s = __mk(); __s.lastLines = ['" + SAME + "'];");
  // 1. Même début qu'une intervention récente : une seconde demande, avec la raison, et c'est elle qui passe.
  p.run("__replies = ['Vrai ou faux, le verdict est là : encore une histoire de studio et de bande magnétique oubliée.', 'Alors celle-ci, je ne m’y attendais pas : une bande oubliée dans un studio, retrouvée dix ans après.'];");
  const a = await p.run("prepareAnnouncement(__s, 'interlude', __t(1), __t(2), Date.now() + 6e4, { voice: 'later' })");
  assert.equal(p.run('__calls.length'), 2);
  const retry = plain(p.run('__calls[1].retry'));
  assert.equal(retry.why, 'debut');
  assert.match(retry.first, /^Vrai ou faux, le verdict est là/);
  assert.equal(p.run('__calls[0].retry'), undefined);
  assert.match(a.text, /^Alors celle-ci, je ne m’y attendais pas/);
  assert.match(a.info, /réécrit/);
  // 2. Plus le temps avant l'antenne : la première version passe, sans seconde demande.
  p.run("__calls.length = 0; __replies = ['Vrai ou faux, le verdict est là : encore une histoire de studio et de bande magnétique oubliée.'];");
  const b = await p.run("prepareAnnouncement(__s, 'interlude', __t(2), __t(3), Date.now() + 8000, { voice: 'later' })");
  assert.equal(p.run('__calls.length'), 1);
  assert.match(b.text, /^Vrai ou faux, le verdict est là/);
  // 3. La réécriture échoue : la première version passe.
  p.run("__calls.length = 0; __replies = ['Vrai ou faux, le verdict est là : encore une histoire de studio et de bande magnétique oubliée.', '!'];");
  const c = await p.run("prepareAnnouncement(__s, 'interlude', __t(3), __t(4), Date.now() + 6e4, { voice: 'later' })");
  assert.equal(p.run('__calls.length'), 2);
  assert.match(c.text, /^Vrai ou faux, le verdict est là/);
  assert.doesNotMatch(c.info, /réécrit/);
  // 4. Un texte neuf : une seule demande. Et jamais plus d'une réécriture, même si la seconde version ressemble encore.
  p.run("__calls.length = 0; __replies = [];");
  await p.run("prepareAnnouncement(__s, 'interlude', __t(4), __t(5), Date.now() + 6e4, { voice: 'later' })");
  assert.equal(p.run('__calls.length'), 1);
  p.run("__calls.length = 0; __replies = ['" + SAME + "', '" + SAME + "'];");
  await p.run("prepareAnnouncement(__s, 'interlude', __t(5), __t(6), Date.now() + 6e4, { voice: 'later' })");
  assert.equal(p.run('__calls.length'), 2);
});

test('le même artiste raconté trop vite : pas une anecdote de plus avant 45 minutes, 15 quand l’émission tourne autour de lui', async () => {
  const p = loadPanel();
  p.run(SETUP + "settings.talkMix = { titres: 0, anecdotes: 50, discussions: 50, jeux: 0, bavardage: 0 }; var __s = __mk();" +
    // Le tirage est forcé sur l'anecdote : c'est la règle d'espacement qu'on vérifie.
    "var __plan = planAnnouncement; planAnnouncement = function () { var pl = __plan.apply(null, arguments); pl.cat = 'anecdotes'; pl.free = false; pl.angle = ANGLES_SOLO.find((a) => a.id === 'anecdote'); return pl; };");
  const first = await p.run("prepareAnnouncement(__s, 'interlude', __t(1), __t(2, 'Thundermother'), Date.now() + 6e4, { voice: 'later' })");
  assert.match(p.run('__calls[0].facts'), /écrit en une nuit/);
  await p.run('sayIt')(first);
  // 25 minutes plus tard, le même groupe : pas d'anecdote, une discussion à la place (seul autre contenu de la répartition).
  p.run("__calls.length = 0;");
  await p.run("prepareAnnouncement(__s, 'interlude', __t(3), __t(4, 'Thundermother'), Date.now() + 25 * 60e3, { voice: 'later' })");
  let pay = plain(p.run('__calls[0]'));
  assert.equal(pay.facts, '');
  assert.equal(pay.chatMode, true);
  assert.doesNotMatch(pay.angle, /histoire vraie|d'après les fiches/i);
  // Un autre artiste : son anecdote passe.
  p.run("__calls.length = 0;");
  await p.run("prepareAnnouncement(__s, 'interlude', __t(5), __t(6, 'Queen'), Date.now() + 26 * 60e3, { voice: 'later' })");
  assert.match(p.run('__calls[0].facts'), /écrit en une nuit/);
  // 50 minutes après la première : le groupe peut être raconté de nouveau.
  p.run("__calls.length = 0;");
  await p.run("prepareAnnouncement(__s, 'interlude', __t(7), __t(8, 'Thundermother'), Date.now() + 50 * 60e3, { voice: 'later' })");
  assert.match(p.run('__calls[0].facts'), /écrit en une nuit/);
  // Émission qui tourne autour d'un artiste (plus du tiers des titres) : 15 minutes suffisent.
  assert.equal(p.run("airArtistSoon(__s, 'Thundermother', Date.now() + 20 * 60e3)"), true);
  p.run("__s.played = [1, 2, 3, 4, 5, 6].map((i) => __t(i, i % 2 ? 'Thundermother' : 'Queen'));");
  assert.equal(p.run("airArtistSoon(__s, 'Thundermother', Date.now() + 20 * 60e3)"), false);
  assert.equal(p.run("airArtistSoon(__s, 'Thundermother', Date.now() + 10 * 60e3)"), true);
});

test('éphéméride : un fait déjà proposé ne revient pas, ni dans l’émission ni dans la suivante', async () => {
  const p = loadPanel();
  p.run(SETUP + "Object.assign(settings, { programme: true }); var __s = __mk();" +
    "__eph = [1, 2, 3, 4, 5].map((i) => ({ year: 1970 + i, text: 'Fait musical numéro ' + i + ' : un disque sort', kind: 'musique' }));" +
    "ephemerideItems = async () => __eph.slice();" +
    // La culture courte du programme, avec une éphéméride à coup sûr.
    "var __rnd = Math.random; var __culture = async (s, i, at) => { s.programme = { keys: ['k' + (i - 2), 'k' + (i - 1), 'k' + i], at: 0 }; s.queue = [__t(i)]; s.variety = s.variety || { angles: [], timeAt: 0, weatherAt: 0, stationAt: 0, momentAt: 0 }; s.variety.ephAt = 0; Math.random = () => 0.1; try { return await prepareAnnouncement(s, 'talkover', __t(i - 1), s.queue[0], at, { voice: 'later' }); } finally { Math.random = __rnd; } };");
  const a = await p.run("__culture(__s, 10, Date.now() + 6e4)");
  const seen1 = plain(p.run('__calls[__calls.length - 1].ephemeride.items')).map((x) => x.year);
  assert.equal(seen1.length, 3, 'trois faits au plus sont montrés');
  await p.run('sayIt')(a);
  assert.ok(plain(p.run('airJournal[airJournal.length - 1].subj')).filter((k) => k.startsWith('e:')).length === 3, 'les trois sont notés');
  // La fois suivante (autre émission, même jour) : seulement les faits pas encore proposés.
  p.run("var __s2 = __mk('s2');");
  const b = await p.run("__culture(__s2, 20, Date.now() + 9e4)");
  const seen2 = plain(p.run('__calls[__calls.length - 1].ephemeride.items')).map((x) => x.year);
  assert.equal(seen2.length, 2);
  assert.ok(seen2.every((y) => !seen1.includes(y)), seen1 + ' puis ' + seen2);
  await p.run('sayIt')(b);
  // Tout a été proposé : plus d'éphéméride ce jour-là, la culture courte raconte autre chose.
  p.run("var __s3 = __mk('s3');");
  await p.run("__culture(__s3, 30, Date.now() + 12e4)");
  assert.equal(p.run('__calls[__calls.length - 1].ephemeride'), null);
});

test('rubrique : son nom n’ouvre l’intervention qu’une fois sur trois environ', async () => {
  const p = loadPanel();
  p.run(SETUP + "Object.assign(settings, { programme: true }); var __s = __mk(); var __first = [];" +
    "var __chron = async (i) => { __s.programme = { keys: ['k' + (i - 1), 'k' + i, 'k' + (i + 1)], at: 0 }; __s.queue = [__t(i), __t(i + 1)]; __s.lastLines = []; return prepareAnnouncement(__s, 'interlude', __t(i - 1), __s.queue[0], Date.now() + 6e4, { voice: 'later' }); };");
  await p.run("(async () => { for (var i = 0; i < 300; i++) { await __chron(100 + i * 3); var c = __calls[__calls.length - 1]; if (c.rubrique) __first.push(c.rubFirst); } })()");
  const first = [...p.run('__first')];
  assert.ok(first.length > 250, 'la chronique a sa rubrique : ' + first.length);
  const yes = first.filter(Boolean).length / first.length;
  assert.ok(yes > 0.22 && yes < 0.46, Math.round(yes * 100) + ' % en premiers mots');
});
