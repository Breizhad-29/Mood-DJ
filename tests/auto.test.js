'use strict';
// 2.48 : la radio automatique. Les animateurs tiennent toute la programmation : l'IA choisit les titres par blocs,
// dans l'ordre, sans le catalogue ; chaque titre arrive avec sa raison ; de temps en temps, une conversation donne
// à un animateur une envie de virage (ligne cachée « CAP : »), que le bloc suivant suit après les titres annoncés.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { DIR, loadPanel, loadBackground } = require('./helpers');

const J = (x) => JSON.parse(JSON.stringify(x));
// Une émission de test : la fausse IA rend les blocs voulus, chaque titre « existe » sur YouTube Music.
const STUB = "var __toasts = []; toast = (m) => { __toasts.push(String(m)); }; render = () => {}; dlog = () => {}; store = () => {}; applySound = () => {};" +
  "settings.uiLang = 'fr'; hasKey = true; showHistory = []; learn = { skips: {}, banned: {}, recent: [], disliked: {} }; bannedCache = null;" +
  "var __blocks = []; var __asked = []; var __n = 0;" +
  "var __blk = (names, fil) => ({ thread: fil || 'fil du bloc', tracks: names.map((x) => ({ artist: 'Artiste ' + x, title: 'Titre ' + x, energy: 3, year: 1980, style: 'rock', why: 'raison de ' + x })) });" +
  "claude = async (action, payload) => { if (action !== 'autoblock') return {}; __asked.push(JSON.parse(JSON.stringify(payload))); var b = __blocks.shift(); if (b === '!') throw new Error('panne'); return b || { thread: '', tracks: [] }; };" +
  "resolveTrack = async (t) => ({ videoId: 'v' + (++__n), duration: 200, type: '' });" +
  "var __new = (extra) => { var s = newSession(autoSnap(Object.assign(clone(DEFAULT_SEL), { source: 'auto' }, extra || {})), {}); session = s; s.status = 'playing'; return s; };";

test('formats : douze radios, chacune avec son nom, sa description, sa consigne et un style qui existe', () => {
  const p = loadPanel();
  const F = J(p.run('AUTO_FORMATS'));
  assert.equal(F.length, 12);
  assert.equal(new Set(F.map((f) => f.id)).size, 12);
  assert.equal(new Set(F.map((f) => f.name)).size, 12);
  const styles = J(p.run('C.STYLES.map((s) => s.id)'));
  for (const f of F) {
    assert.ok(f.name.length >= 4 && f.desc.length > 20 && f.brief.length > 60, f.id);
    for (const st of f.style.split(',')) assert.ok(styles.includes(st), f.id + ' : style « ' + st + ' » inconnu');
    // « années 60 » dans un nom serait abîmé par la traduction des décennies.
    assert.doesNotMatch(f.name, /années/i, f.id);
    // Chaque format se dit dans les deux langues : son nom, sa description, et « Radio … ».
    assert.notEqual(p.run("tr(" + JSON.stringify(f.desc) + ", true)"), f.desc, f.id);
    assert.notEqual(p.run("tr(autoLabel({ format: '" + f.id + "' }), true)"), p.run("autoLabel({ format: '" + f.id + "' })"), f.id);
  }
  assert.equal(p.run("autoFormat('inconnu').id"), 'generaliste');
  assert.equal(p.run("autoLabel({ format: 'rock' })"), 'Radio rock');
  assert.equal(p.run("autoLabel({ format: 'urbain' })"), 'Radio rap et R&B');
  // Aucun format ne porte le nom d'une vraie station.
  assert.doesNotMatch(F.map((f) => f.name).join(' '), /nostalgie|nrj|skyrock|fip|rtl|europe|virgin|chérie|fun radio|inter\b/i);
});

test('liberté des animateurs : cinq crans ; plus elle monte, plus les envies sont fréquentes et longues', () => {
  const p = loadPanel();
  assert.equal(p.run('libertyOf({})'), 50);
  assert.equal(p.run('libertyOf({ liberty: 0 })'), 0);
  assert.equal(p.run("libertyOf({ liberty: '80' })"), 75);
  assert.equal(p.run('libertyOf({ liberty: 999 })'), 100);
  assert.equal(p.run('libertyRule({ liberty: 0 })'), null, 'format strict : aucune envie');
  const R = [25, 50, 75, 100].map((v) => J(p.run('libertyRule({ liberty: ' + v + ' })')));
  for (let i = 1; i < R.length; i++) {
    assert.ok(R[i].gap <= R[i - 1].gap && R[i].chance > R[i - 1].chance && R[i].stay > R[i - 1].stay, 'cran ' + i);
    // Une envie ne peut pas revenir avant que la précédente soit arrivée (deux ou trois titres plus tard).
    assert.ok(R[i].gap >= 4);
  }
  for (const v of [0, 25, 50, 75, 100]) assert.ok(p.run('LIB_NAMES[' + v + ']') && p.run('libertyNote(' + v + ')').length > 30);
});

test('l’ambiance d’une radio automatique : le format tient lieu de style, d’humeur, d’époque et de description', () => {
  const p = loadPanel();
  p.run(STUB);
  const snap = J(p.run("autoSnap({ style: 'jazz', sub: 'jazz/vocal', mood: 'joyeux', era: '80', prompt: 'du jazz sous la pluie', seed: { artist: 'X' }, likesMix: '2', moment: 'apero', energy: 4, mode: 'continu', format: 'rock', liberty: 80 })"));
  assert.deepEqual([snap.source, snap.format, snap.liberty, snap.style, snap.sub, snap.mood, snap.era, snap.prompt, snap.seed, snap.likesMix], ['auto', 'rock', 75, 'rock', 'all', null, 'all', '', null, 'off']);
  assert.deepEqual([snap.moment, snap.energy], ['apero', 4], 'le moment et l’énergie restent ceux de l’onglet');
  assert.match(p.run("plainLabel(autoSnap({ moment: 'route', format: 'generaliste' }))"), /^Radio généraliste · /);
  assert.match(p.run("ambianceEn(autoSnap({ moment: 'route', format: 'rock' }))"), /^Rock radio · /);
  // Le format et la liberté sont gardés avec une ambiance enregistrée, et reviennent avec elle.
  assert.ok(J(p.run('AMB_FIELDS')).includes('format') && J(p.run('AMB_FIELDS')).includes('liberty'));
  p.run("savedAmb = []; sel = autoSnap(Object.assign(clone(DEFAULT_SEL), { format: 'jazzsoul', liberty: 100 })); saveAmbiance('Ma radio'); sel = clone(DEFAULT_SEL); loadAmbiance(savedAmb[0]);");
  assert.deepEqual([p.run('sel.source'), p.run('sel.format'), p.run('sel.liberty'), p.run('sel.style')], ['auto', 'jazzsoul', 100, 'jazz,soul']);
  // Avec une clé, l'émission est programmée par l'IA ; sans clé, le catalogue du style du format prend la place.
  assert.equal(p.run("__new({ format: 'rock' }).source"), 'auto');
  assert.deepEqual(J(p.run('session.auto')), { blocks: 0, thread: '', whim: null, since: 5, fails: 0, caps: [] });
  p.run('hasKey = false;');
  assert.equal(p.run("__new({ format: 'rock' }).source"), 'catalog');
  assert.equal(p.run('session.auto'), undefined);
});

test('un bloc : les titres passent dans l’ordre voulu par l’IA, chacun avec sa raison ; rien n’est reproposé', async () => {
  const p = loadPanel();
  p.run(STUB + "showHistory = [{ id: 'hier', at: Date.now() - 86400000, end: Date.now() - 80000000, tracks: [{ a: 'Queen', t: 'Bohemian Rhapsody' }] }, { id: 'vieux', at: 1, end: 2, tracks: [{ a: 'Trop', t: 'Vieux' }] }];" +
    "learn.banned = { 'artiste c': 'Artiste C' }; bannedCache = null; __blocks = [__blk(['A', 'B', 'C', 'D', 'A'], 'du rock anglais vers la new wave')]; var s = __new({ format: 'rock', moment: 'route', liberty: 25 });");
  assert.equal(await p.run('fetchAutoBlock(s, 8)'), 3, 'le doublon et l’artiste en liste noire sont écartés');
  assert.deepEqual(J(p.run('s.pool.map((t) => t.title + "|" + t.why + "|" + t.style + "|" + t.block)')), ['Titre A|raison de A|rock|1', 'Titre B|raison de B|rock|1', 'Titre D|raison de D|rock|1']);
  assert.deepEqual([p.run('s.auto.blocks'), p.run('s.auto.thread')], [1, 'du rock anglais vers la new wave']);
  const q = J(p.run('__asked[0]'));
  assert.equal(q.format, 'Rock');
  assert.match(q.brief, /radio rock/);
  assert.deepEqual([q.liberty, q.count, q.whim], [25, 8, null]);
  assert.ok(q.energy >= 1 && q.energy <= 5 && q.energyEnd >= 1);
  assert.deepEqual(q.exclude, ['Queen – Bohemian Rhapsody'], 'les émissions des trois dernières semaines, pas les plus vieilles');
  assert.deepEqual(q.bannedArtists, ['Artiste C']);
  // L'ordre de passage est celui de l'IA, pas un tirage selon la courbe d'énergie.
  assert.equal(p.run('pickFor(s, 5).title'), 'Titre A');
  p.run("s.usedKeys.add(s.pool[0].key); s.queue.push(s.pool[0]);");
  assert.equal(p.run('pickFor(s, 1).title'), 'Titre B');
  // Le bloc suivant sait ce qui est déjà prévu, et le fil du précédent.
  p.run("__blocks = [__blk(['E', 'F'])];");
  await p.run('fetchAutoBlock(s, 10)');
  const q2 = J(p.run('__asked[1]'));
  assert.deepEqual(q2.last, ['Artiste A – Titre A', 'Artiste B – Titre B', 'Artiste D – Titre D']);
  assert.equal(q2.thread, 'du rock anglais vers la new wave');
  assert.ok(q2.exclude.includes('Artiste A – Titre A') && q2.exclude.includes('Queen – Bohemian Rhapsody'));
});

test('file d’attente : un nouveau bloc est demandé quand la réserve baisse ; deux pannes de suite, et le catalogue prend le relais', async () => {
  const p = loadPanel();
  p.run(STUB + "__blocks = [__blk(['A', 'B', 'C']), __blk(['D', 'E', 'F', 'G'])]; var s = __new({ format: 'rock' });");
  await p.run('ensureQueue()');
  assert.deepEqual(J(p.run('s.queue.map((t) => t.title)')), ['Titre A', 'Titre B', 'Titre C', 'Titre D', 'Titre E']);
  assert.equal(p.run('s.queue[0].why'), 'raison de A', 'la raison suit le titre jusque dans la file');
  assert.deepEqual(J(p.run('__asked.map((q) => q.count)')), [8, 10], 'un premier bloc court pour démarrer vite, puis des blocs de dix');
  // L'IA ne répond plus : après deux pannes, le catalogue intégré, dans le style du format.
  p.run("s.queue = []; __blocks = ['!', '!'];");
  await p.run('ensureQueue()');
  assert.equal(p.run('s.source'), 'catalog');
  assert.match(p.run('__toasts[__toasts.length - 1]'), /^La programmation automatique ne répond plus \(panne\) : je continue avec le catalogue intégré\.$/);
  assert.ok(p.run('s.queue.length') >= 1);
  assert.ok(J(p.run('s.queue.map((t) => t.style)')).every((x) => x === 'rock' || x === ''), 'le catalogue du style du format');
});

test('une envie de virage n’est proposée que dans une conversation, pas trop tôt, et jamais deux à la fois', () => {
  const p = loadPanel();
  p.run(STUB + "var s = __new({ format: 'rock', liberty: 50 }); Math.random = () => 0; var __chat = { free: true, cat: 'bavardage' }; var __o = { live: true };");
  assert.equal(p.run("autoWhimDue(s, __chat, 'interlude', __o)"), false, 'pas avant le quatrième titre');
  p.run('s.auto.since = 9;');
  assert.equal(p.run("autoWhimDue(s, __chat, 'interlude', __o)"), true);
  assert.equal(p.run("autoWhimDue(s, { cat: 'discussions' }, 'talkover', __o)"), true);
  // Pas dans une simple présentation ni une anecdote, pas à l'accueil ni au bilan, pas sans texte de l'IA.
  assert.equal(p.run("autoWhimDue(s, { cat: 'titres' }, 'interlude', __o)"), false);
  assert.equal(p.run("autoWhimDue(s, { cat: 'anecdotes' }, 'interlude', __o)"), false);
  assert.equal(p.run("autoWhimDue(s, __chat, 'intro', __o)"), false);
  assert.equal(p.run("autoWhimDue(s, __chat, 'outro', __o)"), false);
  assert.equal(p.run("autoWhimDue(s, __chat, 'interlude', { live: false })"), false);
  // Pas avec un invité, une dédicace, un jeu ou un choix d'animateur en cours.
  for (const k of ['guest', 'dedic', 'hook', 'pick']) assert.equal(p.run("autoWhimDue(s, __chat, 'interlude', { live: true, " + k + ": true })"), false, k);
  // Le tirage : une conversation sur deux au cran du milieu.
  p.run('Math.random = () => 0.49;');
  assert.equal(p.run("autoWhimDue(s, __chat, 'interlude', __o)"), true);
  p.run('Math.random = () => 0.51;');
  assert.equal(p.run("autoWhimDue(s, __chat, 'interlude', __o)"), false);
  p.run('Math.random = () => 0;');
  // Format strict : jamais. Un virage déjà en route, ou un changement d'ambiance en attente : pas un second.
  p.run('s.sel.liberty = 0;');
  assert.equal(p.run("autoWhimDue(s, __chat, 'interlude', __o)"), false);
  p.run("s.sel.liberty = 50; s.auto.whim = { cap: 'reggae', landed: false };");
  assert.equal(p.run("autoWhimDue(s, __chat, 'interlude', __o)"), false);
  p.run("s.auto.whim.landed = true; s.ambianceChange = { done: false, locked: [] };");
  assert.equal(p.run("autoWhimDue(s, __chat, 'interlude', __o)"), false);
  p.run('s.ambianceChange.done = true;');
  assert.equal(p.run("autoWhimDue(s, __chat, 'interlude', __o)"), true);
  // Une émission qui n'est pas automatique n'a jamais d'envie.
  p.run("var c = newSession(clone(DEFAULT_SEL), {});");
  assert.equal(p.run("autoWhimDue(c, __chat, 'interlude', __o)"), false);
});

test('l’envie est dite à l’antenne : les titres annoncés restent, le reste laisse la place, et le bloc suivant prend le virage', async () => {
  const p = loadPanel();
  p.run(STUB + "settings.radio = true; settings.programme = false; __blocks = [__blk(['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'])]; var s = __new({ format: 'rock', liberty: 50 });");
  await p.run('ensureQueue()');
  assert.equal(p.run('s.queue.length'), 5);
  assert.equal(p.run('autoWaiting(s).length'), 3);
  // Un titre dédicacé plus loin dans la file, et un jeu posé sur un titre qui va partir.
  p.run("s.queue[4].dedic = { to: 'Léa', done: false }; s.hook = { forKey: s.queue[3].key }; s.auto.since = 9;");
  const locked = p.run('lockedCount(s)');
  p.run("__blocks = [__blk(['R1', 'R2', 'R3', 'X1', 'X2', 'X3', 'X4', 'X5', 'X6', 'X7'], 'du rock vers Kingston et retour')];");
  assert.equal(p.run("autoWhimAired(s, { cap: 'reggae jamaïcain des années 70', by: 'Sam', idea: 'Alex chambre Sam sur ses vacances' }, s.queue[1].key)"), true);
  const kept = J(p.run('s.queue.map((t) => t.title)'));
  // Restent : les titres verrouillés, celui que l'intervention annonçait, et la dédicace.
  assert.deepEqual(kept.slice(0, Math.max(locked, 2)), ['Titre A', 'Titre B', 'Titre C', 'Titre D', 'Titre E'].slice(0, Math.max(locked, 2)));
  assert.ok(kept.includes('Titre E'), 'la dédicace reste');
  assert.equal(p.run('s.hook'), locked > 3 ? p.run('s.hook') : null, 'un jeu posé sur un titre retiré est oublié');
  const ch = J(p.run('s.ambianceChange'));
  assert.deepEqual([ch.from, ch.to, ch.auto, ch.by, ch.done], ['Rock', 'reggae jamaïcain des années 70', true, 'Sam', false]);
  assert.equal(p.run('s.auto.since'), 0);
  // Le bloc demandé ensuite porte l'envie, une seule fois ; son premier titre ouvre le virage.
  await p.run('ensureQueue()');
  const w = J(p.run('__asked[1].whim'));
  assert.deepEqual(w, { cap: 'reggae jamaïcain des années 70', by: 'Sam', idea: 'Alex chambre Sam sur ses vacances', stay: 3 });
  assert.ok(!J(p.run('__asked[1].last')).includes('Artiste F – Titre F'), 'la réserve de l’ancien cap a été rendue');
  const turn = J(p.run('s.queue.filter((t) => t.turn).map((t) => t.title)'));
  assert.deepEqual(turn, ['Titre R1']);
  assert.equal(p.run("!!changeFor(s, s.queue.find((t) => t.turn))"), true, 'le virage sera annoncé sur ce titre');
  assert.equal(p.run("!!changeFor(s, s.queue[0])"), false);
  // Tant que le virage n'est pas arrivé, pas de seconde envie ; il arrive quand son premier titre démarre.
  assert.equal(p.run("autoWhimAired(s, { cap: 'du disco' }, '')"), false);
  p.run("autoTrackStart(s, s.queue[0]);");
  assert.equal(p.run('s.auto.whim.landed'), false);
  p.run("autoTrackStart(s, s.queue.find((t) => t.turn));");
  assert.equal(p.run('s.auto.whim.landed'), true);
  assert.equal(p.run('s.auto.since'), 2);
  // Le bloc d'après ne porte plus l'envie : retour au format.
  p.run("s.queue = []; for (const t of s.pool) s.usedKeys.add(t.key); __blocks = [__blk(['Y1', 'Y2', 'Y3'])];");
  await p.run('ensureQueue()');
  assert.equal(p.run('__asked[__asked.length - 1].whim'), null);
});

test('consignes du programmateur : le format, la liberté, l’enchaînement, le virage et son retour', async () => {
  const bg = loadBackground();
  const base = { format: 'Rock', brief: 'radio rock : classic rock, punk', liberty: 50, moment: 'Sur la route', time: '18:30', energy: 3, energyEnd: 4, last: ['The Clash – London Calling'], thread: 'du punk vers la new wave',
    count: 10, exclude: ['Queen – Bohemian Rhapsody'], bannedArtists: ['Artiste Banni'] };
  const txt = bg.run('buildAutoPrompt')(base);
  assert.match(txt, /FORMAT DE LA RADIO : « Rock »\. radio rock : classic rock, punk/);
  assert.match(txt, /tu peux t'autoriser quelques écarts qui se tiennent/);
  assert.match(txt, /Moment : Sur la route \(il est 18:30\)/);
  assert.match(txt, /Énergie visée : de 3 vers 4 sur 5/);
  assert.match(txt, /le bloc s'enchaîne après le dernier\) :\n- The Clash – London Calling/);
  assert.match(txt, /Fil du bloc précédent : du punk vers la new wave/);
  assert.match(txt, /Nombre de morceaux demandés : 10/);
  assert.match(txt, /Liste d'exclusion[^\n]*:\n- Queen – Bohemian Rhapsody/);
  assert.match(txt, /à ne JAMAIS proposer[^\n]*Artiste Banni/);
  assert.doesNotMatch(txt, /VIRAGE/);
  assert.match(bg.run('buildAutoPrompt')(Object.assign({}, base, { liberty: 0 })), /Reste strictement dans ce format\./);
  assert.match(bg.run('buildAutoPrompt')(Object.assign({}, base, { liberty: 100 })), /Carte blanche/);
  const turn = bg.run('buildAutoPrompt')(Object.assign({}, base, { whim: { cap: 'reggae jamaïcain', by: 'Sam', idea: 'Alex chambre Sam sur ses vacances', stay: 3 } }));
  assert.match(turn, /VIRAGE LANCÉ À L'ANTENNE par Sam : « reggae jamaïcain »\. Ce que les animateurs se disaient : Alex chambre Sam sur ses vacances\./);
  assert.match(turn, /le premier titre fait le pont[^\n]*puis 3 titres en tout dans ce cap, dont le pont ; ensuite un titre-pont ramène vers le format/);
  assert.match(bg.run('buildAutoPrompt')(Object.assign({}, base, { whim: { cap: 'reggae', stay: 10 } })), /et tout le bloc reste dans ce cap\./);
  // Les règles fixes : de vrais titres, dans l'ordre, une raison qui se comprend seule.
  const sys = bg.run('AUTO_SYSTEM');
  assert.match(sys, /DANS L'ORDRE où ils passeront/);
  assert.match(sys, /N'invente jamais un titre ni un artiste/);
  assert.match(sys, /ne cite ni le titre d'avant ni celui d'après/);
  // La réponse : le fil et les titres, nettoyés ; un style inconnu est laissé vide.
  bg.run("callText = async (body) => { __calls.push({ body }); return { content: [{ type: 'tool_use', input: { fil: '  du rock   vers le reggae ', titres: [" +
    "{ artiste: ' The Police ', titre: 'Walking on the Moon', energie: 9, annee: 1979, style: 'Reggae', pourquoi: 'un pied dans chaque monde' }, { artiste: 'X', titre: '', energie: 3, pourquoi: 'y' }, { artiste: 'Y', titre: 'Z', energie: 2, style: 'zouk', pourquoi: '' }] } }] }; };");
  const r = J(await bg.run('programBlock')(base));
  assert.equal(r.thread, 'du rock vers le reggae');
  assert.deepEqual(r.tracks, [{ artist: 'The Police', title: 'Walking on the Moon', energy: 5, year: 1979, flags: '', style: 'reggae', why: 'un pied dans chaque monde' }, { artist: 'Y', title: 'Z', energy: 2, year: 0, flags: '', style: '', why: '' }]);
  assert.equal(bg.__calls[bg.__calls.length - 1].body.tool_choice.name, 'programmer_bloc');
  assert.equal(bg.run("PAID_ACTIONS.autoblock"), 'texte', 'les blocs comptent dans le garde-fou de dépenses');
});

test('à l’antenne : les animateurs parlent de leurs choix, et l’envie de virage passe par la ligne cachée « CAP »', async () => {
  const bg = loadBackground({ reply: "A: Tes vacances en Jamaïque, tu nous en parles encore ?\nB: Allez, après ça on part à Kingston !\nCAP B : reggae jamaïcain des années 70.\nCARNET : Alex chambre Sam sur ses vacances en Jamaïque" });
  const base = { kind: 'interlude', host: 'Alex', cohost: 'Sam', duo: true, previous: 'London Calling de The Clash', next: 'Roxanne de The Police', turns: 4, lang: 'fr' };
  const out = await bg.run('writeAnnouncement')(Object.assign({}, base, { auto: { format: 'Rock', why: 'un pied dans le punk, un autre dans le reggae', whim: true, liberty: 50 } }));
  const cut = out.indexOf('\n@@MDJ@@');
  assert.equal(out.slice(0, cut), 'A: Tes vacances en Jamaïque, tu nous en parles encore ?\nB: Allez, après ça on part à Kingston !', 'la ligne CAP n’est jamais lue');
  const hidden = JSON.parse(out.slice(cut + 8));
  assert.deepEqual([hidden.cap, hidden.capWho, hidden.carnet], ['reggae jamaïcain des années 70', 'B', 'Alex chambre Sam sur ses vacances en Jamaïque']);
  const user = bg.__calls[0].body.messages[0].content;
  assert.match(user, /PROGRAMMATION PAR L'ÉQUIPE : dans cette émission, ce sont les animateurs qui choisissent les titres \(format de la radio : « Rock »\)/);
  assert.match(user, /Pourquoi ce titre maintenant : « un pied dans le punk, un autre dans le reggae »/);
  assert.match(user, /ENVIE DE VIRAGE : cette fois/);
  assert.match(user, /« CAP A : … » ou « CAP B : … »/);
  assert.match(user, /le titre qui suit reste celui qui était prévu/);
  // Sans envie permise cette fois : pas de consigne, et un « CAP » écrit quand même n'est ni lu ni retenu.
  const quiet = await bg.run('writeAnnouncement')(Object.assign({}, base, { auto: { format: 'Rock', why: '', whim: false, liberty: 50 } }));
  assert.doesNotMatch(bg.__calls[1].body.messages[0].content, /ENVIE DE VIRAGE/);
  assert.doesNotMatch(quiet, /CAP B|"cap"/);
  // Hors radio automatique : aucune de ces consignes.
  await bg.run('writeAnnouncement')(base);
  assert.doesNotMatch(bg.__calls[2].body.messages[0].content, /PROGRAMMATION PAR L'ÉQUIPE|ENVIE DE VIRAGE/);
  // Le virage arrive : une promesse tenue, pas un « changement d'ambiance » décidé par la station.
  await bg.run('writeAnnouncement')(Object.assign({}, base, { auto: { format: 'Rock', why: 'ouvre le virage', whim: false }, change: { from: 'Rock', to: 'reggae jamaïcain des années 70', auto: true, by: 'Sam' } }));
  const turn = bg.__calls[3].body.messages[0].content;
  assert.match(turn, /VIRAGE : avec ce titre, on prend le cap lancé à l'antenne tout à l'heure par Sam \(« reggae jamaïcain des années 70 »\)/);
  assert.doesNotMatch(turn, /CHANGEMENT D'AMBIANCE :/);
  // En solo, la ligne cachée ne porte pas de lettre.
  await bg.run('writeAnnouncement')(Object.assign({}, base, { duo: false, auto: { format: 'Rock', why: '', whim: true, liberty: 100 } }));
  assert.match(bg.__calls[4].body.messages[0].content, /écris la ligne cachée « CAP : … »/);
  assert.match(bg.__calls[4].body.messages[0].content, /N'importe quel style ou époque est permis/);
});

test('le fil complet : une conversation lance l’envie, elle n’agit qu’une fois dite, et le virage est annoncé à son arrivée', async () => {
  const p = loadPanel();
  p.run(STUB + "var __calls = []; var __replies = []; var __auto = claude;" +
    "claude = async (action, payload) => { if (action === 'announce') { __calls.push(JSON.parse(JSON.stringify(payload))); return __replies.shift() || 'Un mot sur la suite, sans histoire, et le titre arrive.'; } if (action === 'ephemeride') return { items: [] }; return __auto(action, payload); };" +
    "factsFor = async () => null; genreFacts = async () => null; weatherLine = async () => ''; speak = async () => {}; call = async () => ({ ok: true }); callSafe = async () => ({ ok: true }); toldCache = {}; airJournal = []; wikiCache = {};" +
    "Object.assign(settings, { radio: true, programme: false, claudeAnnounce: true, radioFreq: 'every', rhythm: 'regulier', guestFreq: 0, hostPicks: 0, loreLevel: 0, voiceEngine: 'systeme', hostName: 'Alex', duo: false });" +
    "settings.talkMix = { titres: 0, anecdotes: 0, discussions: 0, jeux: 0, bavardage: 100 }; Math.random = () => 0.01;" +
    "__blocks = [__blk(['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'])]; var s = __new({ format: 'rock', liberty: 75 }); s.transitions = 3; s.lastLines = []; s.startedAt = Date.now();");
  await p.run('ensureQueue()');
  p.run("s.played = [s.queue.shift()]; s.current = s.queue.shift(); s.auto.since = 9; __blocks = [__blk(['R1', 'R2', 'R3', 'R4', 'R5', 'X1', 'X2', 'X3', 'X4', 'X5'])];");
  p.run("__replies = ['Ça me rappelle un été à Kingston. Allez, après ça, on part en Jamaïque !\\n@@MDJ@@' + JSON.stringify({ cap: 'reggae jamaïcain des années 70', capWho: '', carnet: 'un été à Kingston' })];");
  const ann = await p.run("prepareAnnouncement(s, 'interlude', s.current, s.queue[0], Date.now() + 6e4, { voice: 'later' })");
  const sent = J(p.run('__calls[0].auto'));
  assert.deepEqual(sent, { format: 'Rock', why: 'raison de C', whim: true, liberty: 75 });
  assert.deepEqual(J(ann.autoCap), { cap: 'reggae jamaïcain des années 70', idea: 'un été à Kingston', by: 'Alex' });
  // Préparée mais pas encore dite : rien ne bouge.
  assert.equal(p.run('s.ambianceChange'), undefined);
  assert.equal(p.run('s.auto.whim'), null);
  await p.run('sayIt')(ann);
  assert.equal(p.run('s.auto.whim.cap'), 'reggae jamaïcain des années 70');
  assert.equal(p.run('s.ambianceChange.by'), 'Alex');
  assert.equal(p.run('s.queue[0].title'), 'Titre C', 'le titre annoncé reste');
  await p.run('ensureQueue()');
  assert.equal(J(p.run('__asked[__asked.length - 1].whim')).stay, 5);
  // À l'arrivée du virage, l'annonce le dit comme une promesse tenue.
  p.run("var __first = s.queue.find((t) => t.turn); var __before = s.queue[s.queue.indexOf(__first) - 1];");
  await p.run("prepareAnnouncement(s, 'talkover', __before, __first, Date.now() + 6e4, { voice: 'later' })");
  const turn = J(p.run('__calls[__calls.length - 1]'));
  assert.deepEqual(turn.change, { from: 'Rock', to: 'reggae jamaïcain des années 70', auto: true, by: 'Alex' });
  assert.match(turn.angle, /Le virage que tu avais promis tout à l'heure arrive avec ce titre/);
  assert.equal(turn.auto.whim, false, 'pas d’envie nouvelle pendant qu’un virage arrive');
  // Une intervention préparée avec une envie, mais sans cap rendu par l'IA : rien ne se passe.
  p.run("s.ambianceChange.done = true; s.auto.whim.landed = true; s.auto.since = 9; __replies = ['On bavarde, on bavarde, et le titre suivant arrive.'];");
  const none = await p.run("prepareAnnouncement(s, 'interlude', s.current, s.queue[0], Date.now() + 6e4, { voice: 'later' })");
  assert.equal(none.autoCap, null);
});

test('écran et moteur : la carte de l’onglet Ambiance, le fil dans « En cours », et la garde pendant une recherche', () => {
  const tabs = fs.readFileSync(path.join(DIR, 'mdj-ui-onglets.js'), 'utf8');
  assert.match(tabs, /switchRow\('Radio automatique', 'Les animateurs font toute la programmation', auto, setAuto\)/);
  assert.match(tabs, /id: 'mdj-liberty', min: '0', max: '100', step: '25'/);
  assert.match(tabs, /chips\(AUTO_FORMATS\.map\(\(f\) => \[f\.id, f\.name\]\)/);
  // Le cap et le fil sont écrits par l'IA : affichés tels quels, jamais traduits par morceaux.
  assert.match(tabs, /turnLine\.textContent = /);
  assert.match(tabs, /th\.textContent = /);
  const moteur = fs.readFileSync(path.join(DIR, 'mdj-moteur.js'), 'utf8');
  // Un titre retiré de la réserve pendant sa recherche (une envie de virage) ne passe pas.
  assert.match(moteur, /if \(s\.source === 'auto' && !s\.poolKeys\.has\(cand\.key\)\) \{ s\.usedKeys\.delete\(cand\.key\); continue; \}/);
  assert.match(moteur, /autoTrackStart\(s, track\);/);
  // Le fichier est chargé avant le moteur.
  const order = JSON.parse(fs.readFileSync(path.join(DIR, 'manifest.json'), 'utf8')).content_scripts.find((c) => c.js.includes('content.js')).js;
  assert.ok(order.indexOf('mdj-auto.js') > order.indexOf('mdj-sources.js') && order.indexOf('mdj-auto.js') < order.indexOf('mdj-moteur.js'));
  // Changer de format pendant l'émission passe par « Mettre à jour l'ambiance » ; la liberté s'applique tout de suite.
  const lecture = fs.readFileSync(path.join(DIR, 'mdj-lecture.js'), 'utf8');
  assert.match(lecture, /const MUSIC_KEYS = \[[^\]]*'format'\];/);
  assert.doesNotMatch(lecture.match(/const MUSIC_KEYS = \[[^\]]*\];/)[0], /liberty/);
});
