'use strict';
// 2.51 : changer d'ambiance pendant une émission sans couper la musique. Avant, passer de la radio automatique à une
// ambiance composée (ou à tes J'aime, aux similaires, aux nouveautés, à une description) demandait de relancer la
// sélection : une nouvelle émission, son intro, et le titre en cours coupé ; « Lancer en continu » coupait la musique.
// Maintenant « Mettre à jour l'ambiance » change la source de l'émission en cours : le titre en cours finit, les titres
// déjà annoncés restent et servent de sas, le temps que la nouvelle source se prépare et que les animateurs annoncent
// le changement (ou l'amènent doucement). Seule une sélection fixe demande encore de relancer.
const test = require('node:test');
const assert = require('node:assert/strict');
const { loadPanel, loadBackground, FAKE_DOM } = require('./helpers');

const J = (x) => JSON.parse(JSON.stringify(x));
const flush = () => new Promise((r) => setImmediate(r));

// Une émission de test : la fausse IA rend les blocs voulus, chaque titre « existe » sur YouTube Music.
// __go(ambiance) : une émission lancée, un titre à l'antenne et la file pleine (cinq titres).
const STUB = "var __toasts = []; toast = (m) => { __toasts.push(isRaw(m) ? m.raw : String(m)); }; render = () => {}; dlog = () => {}; store = () => {}; applySound = () => {};" +
  "settings.uiLang = 'fr'; settings.radio = false; hasKey = true; showHistory = []; learn = { skips: {}, banned: {}, recent: [], disliked: {} }; bannedCache = null;" +
  "var __blocks = []; var __asked = []; var __n = 0; var __started = 0; startFromUi = () => { __started++; };" +
  "var __blk = (names) => ({ thread: 'fil du bloc', tracks: names.map((x) => ({ artist: 'Artiste ' + x, title: 'Titre ' + x, energy: 3, year: 1980, style: 'rock', why: 'raison de ' + x })) });" +
  "claude = async (action, payload) => { if (action !== 'autoblock') return {}; __asked.push(JSON.parse(JSON.stringify(payload))); var b = __blocks.shift(); if (b === '!') throw new Error('panne'); return b || { thread: '', tracks: [] }; };" +
  "resolveTrack = async (t) => ({ videoId: 'v' + (++__n), duration: 200, type: '' });" +
  "var __auto = (x) => autoSnap(Object.assign(clone(DEFAULT_SEL), { source: 'auto' }, x || {}));" +
  "var __amb = (x) => Object.assign(clone(DEFAULT_SEL), { source: 'all', style: 'rock', moment: 'route' }, x || {});" +
  "var s = null; var __go = async (snap) => { s = newSession(snap, {}); session = s; await prepareSource(s); s.status = 'playing';" +
  "  await ensureQueue(); s.current = s.queue.shift(); await ensureQueue(); return s.source; };" +
  "var __titles = () => s.queue.map((t) => t.title);";

const ABC = "__blk(['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'])";

test('« Mettre à jour l’ambiance » change aussi de source pendant l’émission ; seule une sélection fixe demande de relancer', async () => {
  const p = loadPanel();
  p.run(STUB + '__blocks = [' + ABC + '];');
  assert.equal(await p.run("__go(__auto({ format: 'rock' }))"), 'auto');
  const pend = (code) => J(p.run('(' + code + ', pendingAmb(s))'));
  // Radio automatique → ambiance composée : un changement de source, sans relance.
  let r = pend("sel = __amb({ style: 'pop' })");
  assert.equal(r.source, true);
  assert.equal(r.relaunch, '');
  // Un autre format de radio automatique : la même source, la mise à jour habituelle.
  r = pend("sel = __auto({ format: 'generaliste' })");
  assert.deepEqual([r.source, r.relaunch, r.others], [false, '', true]);
  // Depuis une ambiance composée : J'aime, nouveautés, similaires (et leur point de départ), description, mélange.
  p.run('__blocks = []');
  assert.equal(await p.run('__go(__amb())'), 'catalog');
  assert.equal(pend("sel = __amb({ style: 'pop' })").source, false, 'un autre style : la même source');
  assert.equal(pend("sel = __amb({ source: 'likes' })").source, true);
  assert.equal(pend("sel = __amb({ era: 'actuel' })").source, true);
  assert.equal(pend("sel = __amb({ prompt: 'du jazz pour un dimanche de pluie' })").source, true);
  assert.equal(pend("sel = __amb({ source: 'similar', seed: { artist: 'The Clash', title: 'London Calling' } })").source, true);
  assert.equal(pend("sel = __amb({ source: 'auto' })").source, true);
  // En sélection fixe, la liste est prête d'avance : il faut relancer, et rien d'autre ne bouge.
  p.run("s.mode = 'fixe'; s.sel.mode = 'fixe'");
  r = pend("sel = __amb({ source: 'likes', mode: 'fixe' })");
  assert.deepEqual([r.relaunch, r.source], ['fixe', false]);
  const before = J(p.run('__titles()'));
  p.run('__toasts = []; applyAmbiance(false)');
  assert.deepEqual(J(p.run('__toasts')), ['En sélection fixe, la liste est déjà prête : il faut relancer la sélection.']);
  assert.deepEqual(J(p.run('__titles()')), before);
  assert.equal(p.run('s.source'), 'catalog');
  assert.equal(p.run('__started'), 0, 'rien n’est relancé sans un clic sur « Relancer »');
});

test('radio automatique → ambiance composée : même émission, même titre à l’antenne, les titres annoncés en sas', async () => {
  const p = loadPanel();
  p.run(STUB + '__blocks = [' + ABC + '];');
  await p.run("__go(__auto({ format: 'rock' }))");
  const id = p.run('s.id');
  const cur = p.run('s.current.title');
  const before = J(p.run('__titles()'));
  assert.deepEqual(before, ['Titre B', 'Titre C', 'Titre D', 'Titre E', 'Titre F']);
  const sasKeys = J(p.run('s.queue.slice(0, 3).map((t) => t.key)'));
  p.run("var __oldAuto = s.auto; sel = __amb({ style: 'pop', moment: 'soiree' }); var __to = plainLabel(sel); __toasts = [];");
  await p.run('applyAmbiance(false)');
  // Pas de nouvelle émission, pas d'intro, rien de coupé.
  assert.equal(p.run('session === s && s.id'), id);
  assert.equal(p.run('s.current.title'), cur);
  assert.equal(p.run('s.status'), 'playing');
  assert.equal(p.run('__started'), 0);
  assert.equal(p.run('s.switching'), false);
  assert.equal(p.run('s.source'), 'catalog');
  assert.equal(p.run("s.sel.style + '/' + s.sel.moment + '/' + s.sel.source"), 'pop/soiree/all');
  // Le sas : les trois titres déjà annoncés passent encore, puis la nouvelle ambiance.
  await p.run('s.fillPromise');
  const after = J(p.run('__titles()'));
  assert.deepEqual(after.slice(0, 3), before.slice(0, 3));
  assert.ok(after.length >= 5, after.length + ' titres');
  assert.ok(after.slice(3).every((t) => !/^Titre [A-H]$/.test(t)), 'plus un titre de l’ancien bloc après le sas : ' + after.join(', '));
  assert.equal(p.run('s.queue.slice(3).every((t) => C.catalogLevels(CATALOG, s.sel).some((l) => l.some((x) => x.key === t.key)))'), true, 'la suite vient du catalogue de la nouvelle ambiance');
  // Le changement est prévu après le sas : les animateurs l'annonceront sur le premier titre de la nouvelle ambiance.
  const ch = J(p.run('s.ambianceChange'));
  assert.deepEqual([ch.from, ch.to, ch.done, ch.pending], ['Radio rock · route', p.run('__to'), false, undefined]);
  assert.deepEqual(ch.locked, sasKeys);
  assert.equal(p.run('changeFor(s, s.queue[2])'), null);
  assert.equal(p.run('changeFor(s, s.queue[3]) === s.ambianceChange'), true);
  assert.deepEqual(J(p.run('__toasts')), ['Préparation de la nouvelle ambiance… La musique continue.', 'Nouvelle ambiance après le titre en cours et les 3 titres déjà prévus.']);
  // L'onglet Ambiance n'a plus rien en attente ; « Annuler » reste possible tant que la nouvelle n'a pas commencé.
  assert.equal(p.run('pendingAmb(s)'), null);
  assert.equal(p.run('canUndoAmb(s)'), true);
  // Annuler : l'ancienne source revient telle qu'elle était, sa réserve et ses titres compris.
  p.run('__toasts = []; undoAmbiance()');
  assert.equal(p.run('s.source'), 'auto');
  assert.equal(p.run('s.auto === __oldAuto'), true);
  assert.deepEqual(J(p.run('__titles()')), before);
  assert.equal(p.run('s.ambianceChange'), null);
  assert.equal(p.run("sel.source + '/' + sel.format"), 'auto/rock');
  assert.equal(p.run('pendingAmb(s)'), null);
  assert.equal(p.run('s.queue.every((t) => s.usedKeys.has(t.key))'), true);
  assert.deepEqual(J(p.run('__toasts')), ['Ambiance précédente rétablie : « Radio rock · route ».']);
});

test('ambiance composée → radio automatique : le premier bloc part du sas ; « Dès le titre suivant » saute le sas', async () => {
  const p = loadPanel();
  p.run(STUB);
  await p.run('__go(__amb())');
  const before = J(p.run('__titles()'));
  const lastSas = J(p.run("s.queue.slice(0, 3).map(autoLine)"));
  const cutKeys = J(p.run('s.queue.slice(3).map((t) => t.key)'));
  p.run("__blocks = [" + ABC + "]; sel = __auto({ format: 'rock' });");
  await p.run('applyAmbiance(false)');
  assert.equal(p.run('s.source'), 'auto');
  assert.equal(p.run('s.auto.blocks'), 1);
  assert.equal(p.run('__asked.length'), 1);
  const ask = J(p.run('__asked[0]'));
  assert.equal(ask.format, 'Rock');
  // La programmation enchaîne après le dernier titre du sas : elle le connaît.
  assert.deepEqual(ask.last.slice(-3), lastSas);
  await p.run('s.fillPromise');
  const after = J(p.run('__titles()'));
  assert.deepEqual(after.slice(0, 3), before.slice(0, 3));
  assert.deepEqual(after.slice(3, 5), ['Titre A', 'Titre B']);
  // Les titres retirés de l'ancienne ambiance peuvent revenir plus tard : ils ne sont plus comptés comme passés.
  assert.equal(cutKeys.length, 2);
  assert.equal(p.run('(' + JSON.stringify(cutKeys) + ').some((k) => s.usedKeys.has(k))'), false);
  // « Dès le titre suivant » : la nouvelle source se prépare d'abord, puis le sas laisse la place.
  p.run(STUB);
  await p.run('__go(__amb())');
  p.run("__blocks = [" + ABC + "]; sel = __auto({ format: 'rock' }); __toasts = [];");
  await p.run('applyAmbiance(true)');
  await p.run('s.fillPromise');
  assert.equal(p.run('s.source'), 'auto');
  assert.equal(p.run('s.ambianceChange.now'), true);
  assert.deepEqual(J(p.run('__titles()')).slice(0, 2), ['Titre A', 'Titre B']);
  assert.match(J(p.run('__toasts')).pop(), /^Nouvelle ambiance dès le prochain titre/);
});

test('si la nouvelle source ne peut pas être préparée, l’émission garde la sienne, et la modification reste en attente', async () => {
  const p = loadPanel();
  p.run(STUB + "loadLikes = async () => { throw new Error(\"Impossible de lire tes J'aime\"); };" + '__blocks = [' + ABC + '];');
  await p.run("__go(__auto({ format: 'rock' }))");
  const before = J(p.run('__titles()'));
  p.run("var __oldAuto = s.auto; var __oldPool = s.pool; sel = __amb({ source: 'likes' }); __toasts = [];");
  await p.run('applyAmbiance(false)');
  assert.equal(p.run('s.source'), 'auto');
  assert.equal(p.run('s.auto === __oldAuto && s.pool === __oldPool'), true);
  assert.equal(p.run("s.sel.source + '/' + s.sel.format"), 'auto/rock');
  assert.deepEqual(J(p.run('__titles()')), before);
  assert.equal(p.run('s.queue.every((t) => s.usedKeys.has(t.key))'), true);
  assert.equal(p.run('s.ambianceChange'), undefined, 'aucun changement prévu, comme avant');
  assert.equal(p.run('s.switching'), false);
  assert.equal(p.run('s.status'), 'playing');
  assert.equal(J(p.run('__toasts')).pop(), "Impossible de lire tes J'aime : l’émission garde son ambiance.");
  // La modification attend encore dans l'onglet Ambiance : réessayer, ou l'annuler.
  assert.equal(p.run('pendingAmb(s).source'), true);
  // Une description que l'IA ne sait pas servir, elle, prend le catalogue intégré (comme au lancement) : pas une erreur.
  p.run("sel = __amb({ prompt: 'du jazz pour un dimanche de pluie' }); __toasts = [];");
  await p.run('applyAmbiance(false)');
  assert.equal(p.run('s.source'), 'catalog');
  assert.equal(p.run("s.sel.prompt"), 'du jazz pour un dimanche de pluie');
  assert.ok(p.run('!!s.ambianceChange && !s.ambianceChange.done'));
});

test('pendant la préparation : la musique continue, rien n’est annoncé, et ni « Annuler » ni une autre mise à jour ne s’en mêle', async () => {
  const p = loadPanel();
  p.run(STUB);
  await p.run('__go(__amb())');
  const before = J(p.run('__titles()'));
  p.run("var __release = null; var __real = claude; claude = (action, payload) => action === 'autoblock' ? new Promise((r) => { __asked.push(payload); __release = r; }) : __real(action, payload);" +
    "s.ambUndo = { sel: clone(s.sel), change: null, removed: [], lockedDropped: [], curveOnly: false, at: Date.now() };" +
    "sel = __auto({ format: 'rock' }); var __sw = applyAmbiance(false);");
  await flush();
  assert.equal(p.run('s.switching'), true);
  assert.equal(p.run('typeof __release'), 'function', 'le premier bloc est demandé');
  const ch = J(p.run('s.ambianceChange'));
  assert.deepEqual([ch.pending, ch.from, ch.to, ch.done], [true, 'Rock · route', 'Radio rock · route', false]);
  assert.deepEqual(ch.locked, J(p.run('s.queue.map((t) => t.key)')));
  assert.deepEqual(J(p.run('__titles()')), before.slice(0, 3), 'le sas, et rien de plus');
  // La file attend la nouvelle source ; aucun titre n'annonce le changement, ni ne le promet (il pourrait échouer).
  assert.equal(p.run('ensureQueue(), s.filling'), false);
  assert.equal(p.run('s.queue.some((t) => changeFor(s, t) || changeSoonFor(s, t))'), false);
  assert.equal(p.run("changeFor(s, { key: 'ailleurs' })"), null);
  // Ni « Annuler » (l'annulation d'avant ne vaut plus), ni « Changer maintenant », ni une autre mise à jour.
  assert.equal(p.run('canUndoAmb(s)'), false);
  p.run('changeAmbianceNow()');
  assert.deepEqual(J(p.run('__titles()')), before.slice(0, 3));
  p.run("sel.format = 'jazzsoul'; __toasts = []; applyAmbiance(false); sel.format = 'rock';");
  assert.deepEqual(J(p.run('__toasts')), ['La nouvelle ambiance se prépare encore : un instant.']);
  // Le bloc arrive : la nouvelle ambiance suit le sas.
  p.run('__release(' + ABC + ')');
  await p.run('__sw');
  await p.run('s.fillPromise');
  assert.equal(p.run('s.switching'), false);
  assert.equal(p.run('s.ambianceChange.pending'), undefined);
  assert.equal(p.run('s.source'), 'auto');
  assert.deepEqual(J(p.run('__titles()')).slice(0, 5), before.slice(0, 3).concat(['Titre A', 'Titre B']));
});

test('une file vide pendant la préparation attend la nouvelle source au lieu de finir l’émission', async () => {
  const p = loadPanel();
  p.run(STUB);
  await p.run('__go(__amb())');
  // sleep() passe par setTimeout : chaque attente compte, et la troisième voit arriver un titre.
  p.run("var __ticks = 0; setTimeout = (fn) => { if (++__ticks === 3) s.queue.push({ key: 'k', title: 'T' }); Promise.resolve().then(fn); return 0; };" +
    "s.queue = []; s.filling = false; s.switching = true;");
  assert.equal(await p.run('waitQueue(s, 1, 30000)'), true);
  assert.equal(p.run('__ticks'), 3);
  // Sans changement de source en cours, rien ne remplit la file : pas d'attente (comme avant).
  p.run('s.queue = []; s.switching = false; __ticks = 0;');
  assert.equal(await p.run('waitQueue(s, 1, 30000)'), false);
  assert.equal(p.run('__ticks'), 0);
});

test('le sas : les animateurs annoncent le changement à venir, une fois, puis le rappellent à son arrivée comme une promesse tenue', async () => {
  const p = loadPanel();
  p.run(STUB + "var __calls = []; var __ai = claude;" +
    "claude = async (action, payload) => { if (action === 'announce') { __calls.push(JSON.parse(JSON.stringify(payload))); return 'Un mot sur la suite, et le titre arrive.'; } if (action === 'ephemeride') return { items: [] }; return __ai(action, payload); };" +
    "factsFor = async () => null; genreFacts = async () => null; weatherLine = async () => ''; speak = async () => {}; call = async () => ({ ok: true }); callSafe = async () => ({ ok: true }); toldCache = {}; airJournal = []; wikiCache = {};" +
    "Object.assign(settings, { radio: true, programme: false, claudeAnnounce: true, radioFreq: 'every', rhythm: 'regulier', guestFreq: 0, hostPicks: 0, loreLevel: 0, voiceEngine: 'systeme', hostName: 'Alex', duo: false });" +
    "settings.talkMix = { titres: 100, anecdotes: 0, discussions: 0, jeux: 0, bavardage: 0 }; Math.random = () => 0.01;" +
    '__blocks = [' + ABC + '];');
  await p.run("__go(__auto({ format: 'rock' }))");
  p.run("s.transitions = 3; s.lastLines = []; s.startedAt = Date.now(); sel = __amb({ style: 'pop', moment: 'soiree' }); var __to = plainLabel(sel);");
  await p.run('applyAmbiance(false)');
  await p.run('s.fillPromise');
  const to = p.run('__to');
  // Combien de titres de l'ancienne ambiance restent, celui qui va passer compris.
  assert.deepEqual(J(p.run('s.queue.slice(0, 4).map((t) => changeSoonFor(s, t) && changeSoonFor(s, t).left)')), [3, 2, 1, null]);
  const ask = (prev, next) => p.run("prepareAnnouncement(s, 'talkover', " + prev + ', ' + next + ", Date.now() + 6e4, { voice: 'later' })");
  const last = () => J(p.run('__calls[__calls.length - 1]'));
  // Sur le premier titre du sas : le changement à venir, et l'ambiance d'avant pour présenter le titre.
  const a1 = await ask('s.current', 's.queue[0]');
  let sent = last();
  assert.deepEqual(sent.changeSoon, { from: 'Radio rock · route', to, left: 3 });
  assert.equal(sent.change, null);
  assert.equal(sent.ambiance, 'Radio rock · route');
  // Préparée mais pas encore dite : rien n'est noté.
  assert.equal(p.run('s.ambianceChange.teased'), undefined);
  await p.run('sayIt')(a1);
  assert.equal(p.run('s.ambianceChange.teased'), true);
  // Dit une fois : les titres suivants du sas ne le répètent pas.
  await ask('s.queue[0]', 's.queue[1]');
  assert.equal(last().changeSoon, null);
  // Le premier titre de la nouvelle ambiance : le changement arrive, rappelé comme une promesse tenue.
  await ask('s.queue[2]', 's.queue[3]');
  sent = last();
  assert.deepEqual(sent.change, { from: 'Radio rock · route', to, auto: false, by: '', teased: true });
  assert.equal(sent.changeSoon, null);
  assert.match(sent.angle, /Le changement d'ambiance annoncé tout à l'heure arrive avec ce titre : rappelle-le en quelques mots, comme une promesse tenue/);
  // Jamais pour un virage de la radio automatique (l'envie a déjà été dite), ni après « Dès le titre suivant ».
  p.run('s.ambianceChange.teased = false; s.ambianceChange.auto = true;');
  assert.equal(p.run('changeSoonFor(s, s.queue[0])'), null);
  p.run('s.ambianceChange.auto = false; s.ambianceChange.now = true;');
  assert.equal(p.run('changeSoonFor(s, s.queue[0])'), null);
  p.run('s.ambianceChange.now = false; s.ambianceChange.done = true;');
  assert.equal(p.run('changeSoonFor(s, s.queue[0])'), null);
  // Un titre du sas retiré à la main : le compte suit la file.
  p.run('s.ambianceChange.done = false; s.queue.splice(1, 1);');
  assert.deepEqual(J(p.run('s.queue.slice(0, 3).map((t) => changeSoonFor(s, t) && changeSoonFor(s, t).left)')), [2, 1, null]);
  // Le titre qui démarre n'est plus dans la file : lui, plus ceux du sas encore à venir.
  assert.equal(p.run('changeSoonFor(s, Object.assign({}, s.queue.shift())).left'), 2);
});

test('la consigne des animateurs : « changement à venir » pendant le sas, puis « comme annoncé tout à l’heure »', async () => {
  const bg = loadBackground();
  const base = { kind: 'talkover', host: 'Alex', duo: false, previous: 'London Calling de The Clash', next: 'Roxanne de The Police', turns: 2, lang: 'fr' };
  const user = async (x) => { await bg.run('writeAnnouncement')(Object.assign({}, base, x)); return bg.__calls[bg.__calls.length - 1].body.messages[0].content; };
  const soon = (left) => ({ changeSoon: { from: 'Radio rock', to: 'Pop · soirée', left } });
  let u = await user(soon(3));
  assert.match(u, /CHANGEMENT À VENIR : la programmation de la station va changer, de « Radio rock » à « Pop · soirée », après ce titre et les 2 suivants\./);
  assert.match(u, /annonce-le comme un programme \(ce qui arrive, et quand\), ou amène-le doucement/);
  assert.match(u, /Ne présente encore aucun titre de la nouvelle ambiance, et lance normalement le titre prévu\./);
  assert.doesNotMatch(u, /CHANGEMENT D'AMBIANCE :/);
  assert.match(await user(soon(2)), /de « Radio rock » à « Pop · soirée », après ce titre et le suivant\./);
  assert.match(await user(soon(1)), /de « Radio rock » à « Pop · soirée », juste après ce titre\./);
  // À l'arrivée : déjà annoncé, c'est une promesse tenue ; sinon, la nouvelle est annoncée franchement.
  u = await user({ change: { from: 'Radio rock', to: 'Pop · soirée', auto: false, by: '', teased: true } });
  assert.match(u, /CHANGEMENT D'AMBIANCE : comme annoncé tout à l'heure, à partir de ce titre on passe de « Radio rock » à « Pop · soirée »/);
  assert.match(u, /comme une promesse tenue \(pas comme une surprise\)/);
  u = await user({ change: { from: 'Radio rock', to: 'Pop · soirée', auto: false, by: '' } });
  assert.match(u, /CHANGEMENT D'AMBIANCE : à partir de ce titre, on passe de « Radio rock » à « Pop · soirée »/);
  assert.doesNotMatch(u, /comme annoncé tout à l'heure|CHANGEMENT À VENIR/);
  // Rien d'autre sans changement.
  assert.doesNotMatch(await user({}), /CHANGEMENT/);
});

test('l’écran : pendant une émission, « Mettre à jour l’ambiance » est l’action principale et « Nouvelle émission » repart de zéro', async () => {
  const p = loadPanel();
  p.run(FAKE_DOM);
  p.run(STUB + 'savedAmb = []; __blocks = [' + ABC + '];');
  const buttons = (root) => J(p.run('__tag(' + root + ", 'button').map((b) => ({ t: __own(b), main: (' ' + b.className + ' ').includes(' primary ') }))"));
  const muted = (root) => J(p.run('__cls(' + root + ", 'muted').map(__own)"));
  // Sans émission : « Lancer en continu », le bouton principal.
  p.run('session = null; sel = __amb();');
  assert.deepEqual(buttons('tabAmbiance()').filter((b) => b.t === 'Lancer en continu'), [{ t: 'Lancer en continu', main: true }]);
  // Pendant une émission, sans rien en attente : le bouton du bas s'appelle « Nouvelle émission », et n'est plus le principal.
  await p.run("__go(__auto({ format: 'rock' }))");
  let b = buttons('tabAmbiance()');
  assert.deepEqual(b.filter((x) => x.t === 'Nouvelle émission'), [{ t: 'Nouvelle émission', main: false }]);
  assert.equal(b.some((x) => x.t === 'Lancer en continu'), false);
  assert.ok(muted('tabAmbiance()').includes('Une émission est en cours : ce que tu changes ici s’applique avec « Mettre à jour l’ambiance », sans couper la musique. « Nouvelle émission » repart de zéro, avec son intro.'));
  // Une autre source demandée : le bandeau propose la mise à jour, sans relance, et dit le sas.
  p.run("sel = __amb({ style: 'pop' });");
  b = buttons('tabAmbiance()');
  assert.deepEqual(b.filter((x) => x.main).map((x) => x.t), ["Mettre à jour l'ambiance"]);
  assert.ok(b.some((x) => x.t === 'Dès le titre suivant') && b.some((x) => x.t === 'Annuler les modifications'));
  assert.equal(b.some((x) => x.t === 'Relancer la sélection'), false);
  const notes = muted('tabAmbiance()');
  assert.ok(notes.includes('La musique continue : les titres déjà annoncés restent et servent de sas, le temps que la nouvelle ambiance se prépare et que les animateurs l’annoncent.'));
  assert.ok(notes.includes('Ou repars de zéro avec ces réglages : « Nouvelle émission » relance tout, avec son intro, et coupe le titre en cours.'));
  // En anglais.
  p.run("settings.uiLang = 'en';");
  assert.deepEqual(buttons('tabAmbiance()').filter((x) => x.main).map((x) => x.t), ['Update vibe']);
  assert.ok(buttons('tabAmbiance()').some((x) => x.t === 'New show'));
  p.run("settings.uiLang = 'fr';");
  // En sélection fixe : relancer reste nécessaire.
  p.run("s.mode = 'fixe'; s.sel.mode = 'fixe'; sel.mode = 'fixe';");
  b = buttons('tabAmbiance()');
  assert.deepEqual(b.filter((x) => x.main).map((x) => x.t), ['Relancer la sélection']);
  assert.ok(muted('tabAmbiance()').includes('En sélection fixe, la liste est déjà prête : ce changement demande de relancer la sélection.'));
  // Onglet En cours, pendant la préparation : la nouvelle ambiance se prépare, sans bouton qui s'en mêle.
  p.run("s.mode = 'continu'; s.sel.mode = 'continu'; sel.mode = 'continu';" +
    "var __real = claude; claude = (action, payload) => action === 'autoblock' ? new Promise(() => {}) : __real(action, payload);");
  p.run('__go(__amb())');
  await flush();
  p.run("sel = __auto({ format: 'rock' }); applyAmbiance(false);");
  await flush();
  assert.equal(p.run('s.switching'), true);
  const card = muted('tabEnCours()').filter((t) => /nouvelle ambiance/i.test(t));
  assert.deepEqual(card, ['Préparation de la nouvelle ambiance : « Radio rock · route »… La musique continue.']);
  const live = buttons('tabEnCours()').map((x) => x.t);
  assert.equal(live.includes('Changer maintenant'), false);
  assert.equal(live.includes('Annuler'), false);
});
