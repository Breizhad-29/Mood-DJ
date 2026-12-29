'use strict';
// 2.77.5 : les défauts du journal de Luc du 24 décembre (deux blancs de 23 s, une vidéo de 43 minutes, la même chanson
// deux fois, les mêmes personnages à l'ouverture, un invité revenu comme un inconnu, la date jamais dite).
const test = require('node:test');
const assert = require('node:assert/strict');
const C = require('../mood-dj/core.js');
const { loadPanel, loadBackground, FAKE_DOM } = require('./helpers');

const J = (x) => JSON.parse(JSON.stringify(x));

// Le moteur sur un titre de 200 s ; l'intervention prévue est « kind ».
function engine(x, kind) {
  const p = loadPanel();
  p.run(FAKE_DOM);
  p.run(`settings.uiLang = 'fr'; settings.radio = true; settings.fade = 6; settings.priority = true; settings.claudeAnnounce = true; hasKey = true;
    var __calls = []; var __log = []; var __why = [];
    callSafe = (...a) => { __calls.push(a); return Promise.resolve(); };
    dlog = (cat, msg) => { __log.push(msg); };
    adoptGuest = () => { __calls.push(['guest']); }; suspend = () => {}; radioLog = () => {}; conducteurEnsure = () => {};
    announceKind = (s, i, why) => { __why.push(why); return why === 'late' ? null : ${JSON.stringify(kind || null)}; };
    prepareAnnouncement = () => { __calls.push(['prepare']); return new Promise(() => {}); };
    var __t = (k, title) => ({ key: k, videoId: 'v' + k, title: title || k, artist: 'Lilith Czar', energy: 3, duration: 200, listedDur: 200, lockDur: 200, lastTime: 0 });
    session = Object.assign({ id: 's1', status: 'playing', source: 'catalog', mode: 'continu', sel: clone(DEFAULT_SEL), current: __t('A', 'Trouble Finds You'),
      queue: [__t('B', 'Revenge'), __t('C', 'Bones')], timer: { kind: 'off' }, played: [], playedSec: 0, transitions: 3, usedKeys: new Set(), failedKeys: new Set(),
      span: 60, startedAt: Date.now() - 600000, lastUserNextAt: 0, variety: {} }, ${JSON.stringify(x || {})});`);
  return p;
}
const tick = (p, t, o) => p.run(`ps = Object.assign({ videoId: 'vA', title: 'Trouble Finds You', author: 'Lilith Czar', time: ${t}, duration: 200, paused: false, rate: 1, state: 1 }, ${JSON.stringify(o || {})});
  Object.assign(session.current, { fadedIn: true, fadeInAt: Date.now() - 60000, lastTime: ${(o && o.last) || t - 0.5}, lastTickAt: Date.now() - 500 }); engineTick(session);`);
const names = (p) => J(p.run('__calls')).map((c) => c[0]);

test('Titre ↔ Vidéo : l’aller-retour en une seconde garde le titre et l’interlude déjà prêt', () => {
  const p = engine({ avSwitchAt: Date.now() - 300 }, 'interlude');
  p.run("session.prefetch = { key: 'B', kind: 'interlude', at: Date.now(), ready: null, mark: 'prêt' };");
  tick(p, 106, { videoId: 'clip', title: '', author: '', time: 106 });
  assert.equal(p.run('session.current.videoId'), 'clip');
  // Deuxième clic : la page revient au titre, encore sans nom, à une position que Mood DJ n'attendait pas.
  p.run('session.avSwitchAt = Date.now() - 500;');
  tick(p, 106, { videoId: 'vA', title: '', author: '', time: 80, last: 106 });
  assert.equal(p.run('session.current.videoId'), 'vA');
  assert.ok(!names(p).includes('guest'), 'pas pris pour un titre choisi à la main');
  assert.equal(p.run('session.prefetch.mark'), 'prêt');
  // Le changement vu avant le clic : la version vient de passer, c'est encore le même titre.
  p.run('session.avSwitchAt = 0;');
  tick(p, 106, { videoId: 'clip', title: '', author: '', time: 12, last: 106 });
  assert.equal(p.run('session.current.videoId'), 'clip');
  tick(p, 106, { videoId: 'vA', title: '', author: '', time: 90, last: 106 });
  // La version se charge encore (position 0) : on attend de savoir.
  p.run('session.avSwitchAt = Date.now() - 500;');
  tick(p, 106, { videoId: 'autre', title: '', author: '', time: 0, last: 106 });
  assert.equal(p.run('session.current.videoId'), 'vA');
  assert.ok(!names(p).includes('guest'));
});

test('interlude à refaire trop près de la fin : la musique enchaîne, l’interlude attend le titre suivant', () => {
  const said = "{ key: 'B', kind: 'interlude', at: Date.now() - 400000, planned: Date.now() - 280000, voiceAsked: true, ready: { saysTime: true, voice: () => Promise.resolve({}) } }";
  // 29 s de la fin, l'heure qu'il donne est fausse : ni refait, ni gardé.
  const p = engine({}, 'interlude');
  p.run('session.prefetch = ' + said);
  tick(p, 171);
  assert.ok(!names(p).includes('prepare'));
  assert.equal(p.run('session.prefetch'), null);
  assert.equal(p.run('session.noTime'), 'B');
  assert.ok(J(p.run('__log')).some((x) => /plus le temps de préparer/.test(x)));
  tick(p, 175);
  assert.ok(!names(p).includes('prepare'), 'pas d’autre essai pour ce titre');
  p.run('__why.length = 0; tightSegueOk(session, session.queue[0]);');
  assert.ok(!J(p.run('__why')).includes('ended'), 'le fondu enchaîne comme sans voix');
  // Le temps y est : il est refait.
  const q = engine({}, 'interlude');
  q.run('session.prefetch = ' + said);
  tick(q, 100);
  assert.ok(names(q).includes('prepare'));
  // Une dédicace ne peut pas attendre ; une annonce dite sur le début du titre ne laisse pas de blanc.
  const d = engine({}, 'interlude');
  d.run("session.queue[0].dedic = { id: 'd1', to: 'Mimi' }; session.prefetch = Object.assign(" + said + ", { dedicId: 'd1' });");
  tick(d, 171);
  assert.ok(d.run('!!session.prefetch') && !d.run("session.noTime || ''"));
  const o = engine({}, 'talkover');
  tick(o, 171);
  assert.ok(names(o).includes('prepare'));
});

test('« late » : l’interlude dû est reporté au prochain enchaînement, et le journal de la radio le dit', () => {
  const p = loadPanel();
  p.run("settings.radio = true; settings.radioFreq = 'every'; settings.programme = false; hasKey = false; var s = { variety: {}, queue: [], played: [], transitions: 2, pendingKind: 'interlude', sel: clone(DEFAULT_SEL) };");
  assert.equal(p.run("announceKind(s, 3, 'late', false, { key: 'b', title: 'B', artist: 'X' })"), null);
  assert.equal(p.run('s.pendingKind'), 'interlude');
  assert.match(p.run("quietReason(3, 'late', 'interlude')"), /Plus le temps de préparer : l'interlude prévu est reporté/);
});

test('temps de préparation : 45 s au départ, puis d’après l’émission, rien sans IA', () => {
  const p = loadPanel();
  p.run("settings.claudeAnnounce = true; hasKey = true; settings.voiceEngine = 'gemini'; hasGemini = true;");
  assert.equal(p.run('prepNeed({})'), 45);
  assert.equal(p.run('prepNeed({ prepText: 20, prepVoice: 14 })'), 34);
  assert.equal(p.run('prepNeed({ prepText: 90, prepVoice: 30 })'), p.run('VOICE_LEAD - 5'));
  p.run('hasKey = false;');
  assert.equal(p.run('prepNeed({})'), 0);
});

test('recherche : une vidéo de 43 minutes n’est pas un titre ; les longs morceaux publiés et le classique restent', () => {
  const want = { artist: 'Weezer', title: 'Christmas Celebration' };
  const long = { videoId: 'boucle', title: 'Weezer - Christmas Celebration', artists: ['Weezer'], type: 'MUSIC_VIDEO_TYPE_UGC', duration: 2600 };
  const ok = { videoId: 'titre', title: 'Christmas Celebration', artists: ['Weezer'], type: 'MUSIC_VIDEO_TYPE_ATV', duration: 150 };
  assert.equal(C.bestMatch(want, [long]), null);
  assert.equal(C.bestMatch(want, [long, ok]).videoId, 'titre');
  assert.ok(C.bestMatch({ artist: 'Pink Floyd', title: 'Echoes' }, [{ videoId: 'e', title: 'Echoes', artists: ['Pink Floyd'], type: 'MUSIC_VIDEO_TYPE_ATV', duration: 1412 }]));
  assert.ok(C.bestMatch({ artist: 'Beethoven', title: 'Symphony No. 9' }, [{ videoId: 's', title: 'Symphony No. 9', artists: ['Beethoven'], type: 'MUSIC_VIDEO_TYPE_UGC', duration: 4000 }], true));
  // Une vidéo trop longue gardée en mémoire par une version d'avant est cherchée de nouveau.
  const p = loadPanel();
  p.run("store = () => {}; var __n = 0; call = async () => { __n++; return [" + JSON.stringify(ok) + "]; }; var __t = { artist: 'Weezer', title: 'Christmas Celebration', key: 'weezer|christmas celebration', style: 'rock' };" +
    "cache[__t.key] = { v: 'boucle', d: 2600, t: 'MUSIC_VIDEO_TYPE_UGC', at: Date.now() };");
  return p.run('resolveTrack(__t)').then((r) => {
    assert.equal(r.videoId, 'titre');
    return p.run('resolveTrack(__t)');
  }).then((r) => { assert.equal(r.videoId, 'titre'); assert.equal(p.run('__n'), 1, 'gardé en mémoire ensuite'); });
});

test('une même chanson : la clé ignore les versions et les graphies', () => {
  const same = (a, b) => assert.equal(C.songKey(a), C.songKey(b), a + ' / ' + b);
  same('Let It Snow! Let It Snow! Let It Snow!', 'Let It Snow');
  same("Santa Claus Is Comin' to Town", 'Santa Claus Is Coming To Town (Live)');
  same('Rockin’ Around The Christmas Tree - Single Version', 'Rocking Around the Christmas Tree');
  assert.notEqual(C.songKey('Run Rudolph Run'), C.songKey('Run Run Rudolph'));
  assert.equal(C.songKey('春よ、来い'), '');
});

test('une même chanson une seule fois par émission, même par un autre artiste, sauf s’il ne reste qu’elle', () => {
  const p = loadPanel();
  p.run("dlog = () => {}; var tk = (a, t, st) => ({ artist: a, title: t, energy: 4, style: st || 'country', key: C.keyOf(a, t) });" +
    "var s = { id: 's1', source: 'claude', sel: clone(DEFAULT_SEL), played: [tk('Miranda Lambert', 'Run Rudolph Run')], current: null, queue: [], usedKeys: new Set(), failedKeys: new Set(), pool: [], poolKeys: new Set() };");
  p.run("s.pool = [tk('Keith Urban', 'Run Rudolph Run'), tk('Dolly Parton', 'Hard Candy Christmas')];");
  assert.equal(p.run('pickFor(s, 4).artist'), 'Dolly Parton');
  p.run("s.pool = [tk('Keith Urban', 'Run Rudolph Run')];");
  assert.equal(p.run('pickFor(s, 4).artist'), 'Keith Urban', 'plutôt que le silence');
  // La radio automatique suit la même règle.
  p.run("s.source = 'auto'; s.pool = [tk('Keith Urban', 'Run Rudolph Run'), tk('Dolly Parton', 'Hard Candy Christmas')];");
  assert.equal(p.run('pickFor(s, 4).artist'), 'Dolly Parton');
  // Classique et musique de film : un même nom, d'autres œuvres.
  assert.equal(p.run("s.played = [tk('Chopin', 'Nocturne', 'classique')]; !!(sameSongFilter(s) && sameSongFilter(s)(tk('Fauré', 'Nocturne', 'classique')))"), false);
  // Les titres de l'IA : ni une chanson déjà passée, ni deux fois la même dans la liste.
  p.run("s.played = [tk('Miranda Lambert', 'Run Rudolph Run')]; s.pool = [];");
  assert.deepEqual(J(p.run("songsOnce(s, [tk('Keith Urban', 'Run Rudolph Run'), tk('Bing Crosby', 'White Christmas'), tk('Otis Redding', 'White Christmas'), tk('Alabama', 'Christmas in Dixie')]).map((t) => t.artist)")), ['Bing Crosby', 'Alabama']);
  // La description demande des versions d'une chanson : elles passent toutes.
  assert.equal(p.run("songsOnce(s, ['Cohen', 'Buckley', 'Cale', 'Wainwright'].map((a) => tk(a, 'Hallelujah'))).length"), 4);
  assert.equal(p.run('sameSongFilter(s)'), null);
});

const LORE = 'La station émet depuis une péniche. Gary a mené l’interview de Paule, en direct dans le monde entier. Légende de la station : la grande coupure de courant. En ce moment : Gary cherche ses clés.';
function lorePanel(journal) {
  const p = loadPanel();
  p.run("dlog = () => {}; store = () => {}; settings.stationLore = " + JSON.stringify(LORE) + "; settings.hostName = 'Alex'; settings.cohostName = 'Sam';" +
    "settings.cast = [{ key: 'perso:gary', name: 'Gary', gender: 'homme' }, { key: 'perso:paule', name: 'Paule', gender: 'femme' }]; settings.castGuests = false; var s = { id: 's9', variety: {} };" +
    'airJournal = cleanJournal(' + JSON.stringify(journal || []) + ');');
  return p;
}
test('univers : après une ouverture qui les nomme, les personnages se reposent quatre jours', () => {
  const day = 86400000;
  const intro = (ago, x) => Object.assign({ t: Date.now() - ago, sid: 's1', kind: 'intro', idea: 'ouverture', subj: [] }, x);
  const draws = (p) => { const out = new Set(); for (let i = 0; i < 40; i++) { const x = J(p.run("loreDraw({ id: 's' + Math.random(), variety: {} }, false, Date.now())")); if (x) out.add(x.text); } return [...out].join(' '); };
  assert.match(draws(lorePanel()), /Gary/);
  const p = lorePanel([intro(2 * day, { nm: ['Gary'] })]);
  assert.doesNotMatch(draws(p), /Gary/);
  assert.match(draws(p), /péniche|coupure/);
  assert.deepEqual(J(p.run('loreRestNow([])')), ['Gary']);
  assert.deepEqual(J(p.run("loreRestNow(['Gary'])")), [], 'sauf quand il est invité ou dans la dédicace');
  assert.match(draws(lorePanel([intro(5 * day, { nm: ['Gary'] })])), /Gary/, 'au bout de quatre jours, il peut revenir');
  // Une ouverture d'avant la 2.77.5 : l'élément qui lui avait été donné.
  const old = lorePanel();
  const key = old.run("loreElements().find((e) => /interview/.test(e.text)).key");
  old.run('airJournal = cleanJournal(' + JSON.stringify([intro(day, { lo: key })]) + ');');
  assert.deepEqual(J(old.run('loreRestNow([])')).sort(), ['Gary', 'Paule']);
  assert.doesNotMatch(draws(old), /Gary/);
  // Le journal garde les noms ; la demande à l'IA les met au repos.
  assert.deepEqual(J(old.run("loreNamed('Même Paule, dit Alex, a cuisiné Gary.')")).sort(), ['Gary', 'Paule']);
  const bg = loadBackground();
  return bg.run("writeAnnouncement({ kind: 'intro', host: 'Alex', next: 'Tush de ZZ Top', loreRest: ['Gary'] })").then(() => {
    assert.match(bg.__calls[0].body.messages[0].content, /AU REPOS CETTE FOIS : Gary \(/);
  });
});

test('invité : sa visite compte dès son arrivée, une seule fois, et un autre spécialiste prend la suite', () => {
  const p = loadPanel();
  p.run("store = () => {}; radioLog = () => {}; dlog = () => {}; learn.guests = { country: { name: 'Lucas', gender: 'homme', role: 'spécialiste', visits: 0 } };" +
    "var s = { id: 's1', sel: clone(DEFAULT_SEL), queue: [], played: [], guest: { phase: 'arrivee', key: 'country', name: 'Lucas', gender: 'homme', role: 'spécialiste', visits: 0, mins: 0, done: 0, stay: 'A' } };");
  p.run("guestAdvance(s, 'arrivee')");
  assert.equal(p.run('learn.guests.country.visits'), 1, 'comptée même si l’émission s’arrête là');
  assert.ok(p.run('learn.guests.country.last') > 0);
  assert.equal(p.run('s.guest.visits'), 0, 'c’est toujours sa première visite tant qu’il est là');
  p.run("s.guest.phase = 'passage'; guestAdvance(s, 'passage'); guestAdvance(s, 'depart');");
  assert.equal(p.run('learn.guests.country.visits'), 1);
  assert.equal(p.run('s.guest'), null);
  // Le lendemain : pas lui ; au bout de quelques jours, il peut revenir.
  const roles = (n) => { const out = new Set(); for (let i = 0; i < n; i++) out.add(p.run("guestRoleFor(s, { style: 'country' })[0]")); return [...out].sort(); };
  assert.deepEqual(roles(40), ['histoire', 'son']);
  p.run('learn.guests.country.last = Date.now() - 5 * 86400000;');
  assert.deepEqual(roles(10), ['country']);
  // Tous venus ces derniers jours : le plus ancien.
  p.run("learn.guests = { country: { last: Date.now() - 1000 }, histoire: { last: Date.now() - 5000 }, son: { last: Date.now() - 2000 } };");
  assert.deepEqual(roles(5), ['histoire']);
  // Un essai de voix ne compte pas de visite.
  p.run("learn.guests = { country: { name: 'Lucas', visits: 0 } }; guestCame({ demo: 'guest' }, { key: 'country', stay: 'A' });");
  assert.equal(p.run('learn.guests.country.visits'), 0);
});

test('date : le jour, les grandes fêtes, et ce qui approche', () => {
  const p = loadPanel();
  p.run("settings.hostCities = { city: 'Quimper', country: 'France' };");
  const d = (y, m, x) => J(p.run(`dateParts(new Date(${y}, ${m - 1}, ${x}, 18, 30))`));
  assert.deepEqual(d(2026, 12, 24), { date: 'jeudi 24 décembre', feast: 'le réveillon de Noël', near: '' });
  assert.equal(d(2026, 12, 20).near, 'Noël est dans 5 jours');
  assert.equal(d(2026, 12, 28).near, 'entre Noël et le Nouvel An');
  assert.deepEqual(d(2027, 1, 1), { date: 'vendredi 1er janvier', feast: 'le jour de l’An', near: '' });
  assert.equal(d(2027, 3, 28).feast, 'le dimanche de Pâques');
  assert.equal(d(2027, 5, 6).feast, 'le jeudi de l’Ascension, férié');
  assert.equal(d(2027, 7, 14).feast, 'le 14 juillet, fête nationale');
  assert.deepEqual(d(2027, 9, 9), { date: 'jeudi 9 septembre', feast: '', near: '' });
  p.run("settings.hostCities.country = 'Canada';");
  assert.equal(d(2027, 7, 14).feast, '');
  assert.equal(d(2027, 12, 25).feast, 'le jour de Noël');
  // Ce que l'IA reçoit : l'ouverture en parle, les autres interventions seulement si ça vient tout seul.
  const bg = loadBackground();
  const ask = (o) => bg.run('__calls.length = 0; writeAnnouncement(' + JSON.stringify(Object.assign({ host: 'Alex', next: 'Tush de ZZ Top', time: '18 h 30', partOfDay: 'soirée' }, o)) + ').then(() => JSON.stringify(__calls[0].body))');
  const eve = { date: 'jeudi 24 décembre', feast: 'le réveillon de Noël', near: '' };
  return ask({ kind: 'intro', today: eve }).then((b) => {
    assert.match(b, /Date : jeudi 24 décembre, le réveillon de Noël\. C'est un jour particulier : l'ouverture en parle/);
    return ask({ kind: 'interlude', today: eve });
  }).then((b) => {
    assert.match(b, /réveillon de Noël\. Tu peux y faire allusion si ça vient tout seul/);
    // Dans la partie qui change : la date n'invalide pas la partie fixe des consignes (cache).
    const body = JSON.parse(b);
    assert.ok(!JSON.stringify(body.system).includes('24 décembre'));
    return ask({ kind: 'interlude', today: { date: 'jeudi 9 septembre', feast: '', near: '' } });
  }).then((b) => assert.match(b, /Date : jeudi 9 septembre\. Pour ne pas te tromper de saison : inutile de la dire\./));
});
