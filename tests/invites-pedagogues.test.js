'use strict';
// 2.70.0 : demandes de Luc du 11 décembre. Les invités : plus de temps de parole (un interlude à chaque titre pendant
// leur visite, la plus grande part des mots), pédagogues (une notion par passage, jamais deux fois la même), écrits à
// pleine puissance (« ils ne passent que de temps en temps »), avec une musique raccord (leur style ou un voisin).
// Les personnages de l'équipe ne changent pas.
const test = require('node:test');
const assert = require('node:assert/strict');
const { loadPanel, loadBackground } = require('./helpers');

const J = (x) => JSON.parse(JSON.stringify(x));
const DUO = "Object.assign(settings, PRESET_JEFF_LAETI, { radio: true, claudeAnnounce: true, voiceEngine: 'gemini', guestFreq: 'rare', hostPicks: 'off', castGuests: true, duo: true, aiPower: 'eco' }); hasGemini = true; hasGemini1 = true; hasKey = true; learn.guests = {};";
const STUDIO = "var __pay = null; var __reply = 'A: Bienvenue Tom.\\nB: Merci ! Un riff, c\\'est une phrase de guitare courte qu\\'on répète, le squelette du morceau.\\n@@MDJ@@{\"notion\":\"le riff\"}';" +
  "var __logs = []; dlog = (c, m, d) => __logs.push([m, d]); store = () => {};" +
  "claude = async (action, payload) => { if (action === 'announce') { __pay = payload; return __reply; } if (action === 'gemini-tts') return { b64: '' }; return {}; };" +
  "factsFor = async () => ({ text: 'Le groupe a enregistré ce titre en une seule prise, en 1997.', src: 'wiki' }); genreFacts = async () => ({ title: 'Rock', text: 'Le rock naît dans les années 1950.' }); weatherLine = async () => '';" +
  DUO + "Object.assign(settings, { radioFreq: 'third', programme: false, rhythm: 'regulier', chat: 'off', interludes: 25 });" +
  "learn.guests.rock = { name: 'Tom', gender: 'homme', style: 'erudit', role: 'spécialiste rock, ancien disquaire', quirk: '', visits: 0 };" +
  "var __spec = (phase) => ({ phase: phase, key: 'rock', name: 'Tom', gender: 'homme', style: 'erudit', role: 'spécialiste rock, ancien disquaire', quirk: '', visits: 0, voice: 'Charon', passages: 1, done: 0, stay: 'A', music: 'rock', lessons: [] });" +
  "var __t = (k, st) => ({ key: k, title: 'Titre ' + k, artist: 'Artiste ' + k, energy: 3, style: st || 'rock' });" +
  "var __s = { id: 's1', sel: clone(DEFAULT_SEL), queue: ['b', 'c', 'd'].map((k) => __t(k)), played: [], lastLines: [], startedAt: Date.now(), transitions: 3, usedKeys: new Set(), failedKeys: new Set() };";

test('un spécialiste au micro : un interlude à chaque titre ; son annonce toujours dite ; pas les personnages', () => {
  const p = loadPanel();
  p.run(STUDIO + "session = __s; announceKindBase = () => null;");
  assert.equal(p.run("announceKind(__s, 4, 'ended', true, __s.queue[0])"), null, 'sans invité : pas d’intervention prévue');
  p.run("__s.guest = __spec('annonce');");
  assert.equal(p.run("announceKind(__s, 4, 'ended', true, __s.queue[0])"), 'talkover', 'son annonce');
  for (const ph of ['arrivee', 'passage', 'depart']) {
    p.run("__s.guest = __spec('" + ph + "');");
    assert.equal(p.run("announceKind(__s, 4, 'ended', true, __s.queue[0])"), 'interlude', ph);
  }
  p.run("announceKindBase = () => 'talkover';");
  assert.equal(p.run("announceKind(__s, 4, 'ended', true, __s.queue[0])"), 'interlude', 'une annonce prévue devient un interlude');
  assert.equal(p.run("announceKind(__s, 4, 'skip', true, __s.queue[0])"), 'talkover', 'titre passé : rien ne change');
  // Sans interludes dans les Réglages : sur le début du titre.
  p.run("announceKindBase = () => null; settings.interludes = 0;");
  assert.equal(p.run("announceKind(__s, 4, 'ended', true, __s.queue[0])"), 'talkover');
  // Un personnage de l'équipe : comme avant.
  p.run("settings.interludes = 25; __s.guest = Object.assign(__spec('passage'), { cast: 'perso:camille' });");
  assert.equal(p.run("announceKind(__s, 4, 'ended', true, __s.queue[0])"), null);
});

test('pleine puissance pour l’invité ; la puissance Normale avec une clé gratuite seulement', () => {
  const p = loadPanel();
  p.run(DUO);
  assert.equal(p.run('guestPower()'), 'normal', 'clé Gemini gratuite seule, puissance Économe');
  p.run('hasGemini2 = true;');
  assert.equal(p.run('guestPower()'), 'max');
  p.run('hasGemini2 = false; hasClaude = true;');
  assert.equal(p.run('guestPower()'), 'max');
  p.run("hasClaude = false; settings.aiPower = 'max';");
  assert.equal(p.run('guestPower()'), 'max', 'pleine puissance choisie');
});

test('le passage d’un spécialiste : pleine puissance, plus de répliques, une notion et la fiche du style ; elle est gardée à l’antenne', async () => {
  const p = loadPanel();
  p.run(STUDIO + "hasClaude = true; __s.guest = __spec('passage');");
  const ann = await p.run("prepareAnnouncement(__s, 'interlude', __t('a'), __s.queue[0], Date.now() + 6e4, { voice: 'later' })");
  const pay = J(p.run('__pay'));
  assert.equal(pay.power, 'max');
  // 5 répliques au moins (le tirage de l'intervention peut en donner plus), plus 2 à pleine puissance, 8 au plus.
  assert.ok(pay.turns >= 7 && pay.turns <= 8, 'répliques : ' + pay.turns);
  assert.ok(pay.guest.lesson && pay.guest.lesson.hint, 'une piste de notion');
  assert.deepEqual(pay.guest.lesson.done, []);
  assert.match(pay.facts, /Fiche du style « Rock » \(Wikipédia\), pour la notion de l'invité/);
  assert.match(pay.angle, /explique une notion de son domaine/);
  assert.deepEqual(J(ann.lesson).text, 'le riff');
  const share = J(p.run('__logs')).find((l) => l[0] === 'invité : sa part de parole');
  assert.equal(share[1].notion, 'le riff');
  assert.ok(share[1].mots_invite > share[1].mots_animateur);
  // À l'antenne (sayIt, avant le passage à l'étape suivante : au départ, l'invité n'est plus là ensuite) : la notion est
  // gardée pour l'invité, et la suivante est d'une autre piste.
  const say = String(p.run('sayIt'));
  assert.ok(say.indexOf('guestLessonAired(s, ann.lesson)') > 0 && say.indexOf('guestLessonAired(s, ann.lesson)') < say.indexOf('guestAdvance(s, ann.guestPhase)'));
  p.run('guestLessonAired(__s, ' + JSON.stringify(J(ann.lesson)) + ');');
  assert.deepEqual(J(p.run('learn.guests.rock.notions')), ['le riff']);
  const kind1 = ann.lesson.kind;
  p.run("__s.guest = __spec('passage'); __s.guest.lessons = [{ kind: '" + kind1 + "', text: 'le riff' }];");
  const next = J(p.run('guestLesson(__s)'));
  assert.notEqual(next.kind, kind1);
  assert.deepEqual(next.done, ['le riff'], 'à ne pas reprendre');
});

test('un personnage de l’équipe : pas de notion, ni de pleine puissance', async () => {
  const p = loadPanel();
  p.run(STUDIO + "hasClaude = true; __s.guest = castGuest(CAST_JEFF_LAETI[0], 'passage');");
  await p.run("prepareAnnouncement(__s, 'interlude', __t('a'), __s.queue[0], Date.now() + 6e4, { voice: 'later' })");
  const pay = J(p.run('__pay'));
  assert.equal(pay.power, 'eco');
  assert.equal(pay.guest.lesson, null);
});

test('la consigne : l’invité parle le plus, une notion, pas deux fois la même, la ligne cachée NOTION ; plus de mots', async () => {
  const bg = loadBackground();
  const guest = (phase, extra) => Object.assign({ phase, name: 'Tom', gender: 'homme', role: 'spécialiste rock, ancien disquaire', visits: 1, away: 'Laeti',
    lesson: { hint: 'une technique de jeu', done: ['le riff', 'la distorsion'] } }, extra || {});
  await bg.run("writeAnnouncement(" + JSON.stringify({ kind: 'interlude', host: 'Jeff', duo: true, turns: 7, power: 'max', cohost: 'Tom', next: 'Titre B de Y', guest: guest('passage') }) + ")");
  const txt = bg.__calls[0].body.messages[0].content;
  // 2.74.0 : un peu plus que l'animateur, sans monologue (avant : au moins les deux tiers).
  assert.match(txt, /RÉPARTITION : Tom \(B\) parle un peu plus que A, sans monologue : environ 55 à 60 % des mots\. Ses répliques font trois phrases au plus/);
  assert.match(txt, /À APPRENDRE AUX AUDITEURS : Tom fait comprendre UNE notion/);
  assert.match(txt, /jamais « une question que tout le monde se pose »/);
  assert.match(txt, /Pas de conseil d'écoute ni d'exercice pour les auditeurs cette fois/);
  assert.match(txt, /Piste pour cette fois : une technique de jeu/);
  assert.match(txt, /Notions déjà expliquées par Tom, à ne pas reprendre, même dites autrement : le riff ; la distorsion/);
  assert.match(txt, /Tu n'entends pas la musique/);
  assert.match(txt, /« NOTION : … »/);
  // 7 répliques, 150 mots au plus avant la pleine puissance (× 1,35 : 203).
  assert.match(txt, /Écris 7 répliques, 203 mots au plus au total/);
  // Sur le début du titre (sans interludes) : 60 mots.
  const bg2 = loadBackground();
  await bg2.run("writeAnnouncement(" + JSON.stringify({ kind: 'talkover', host: 'Jeff', duo: true, turns: 5, power: 'normal', cohost: 'Tom', next: 'Titre B de Y', guest: guest('arrivee') }) + ")");
  assert.match(bg2.__calls[0].body.messages[0].content, /60 mots au plus au total/);
  // La ligne cachée est retirée du texte et rendue au panneau.
  assert.equal(bg.run("splitMemory('A: Alors ?\\nB: Le riff, c\\'est…\\nNOTION : le riff').mem.notion"), 'le riff');
  assert.equal(bg.run("splitMemory('A: Alors ?\\nB: Le riff, c\\'est…\\nNOTION : le riff').spoken"), "A: Alors ?\nB: Le riff, c'est…");
  // Un personnage : rien de tout ça.
  const bg3 = loadBackground();
  await bg3.run("writeAnnouncement(" + JSON.stringify({ kind: 'interlude', host: 'Jeff', duo: true, turns: 4, cohost: 'Camille', next: 'Titre B de Y', guest: guest('passage', { cast: true, lesson: null, role: 'la serveuse' }) }) + ")");
  assert.doesNotMatch(bg3.__calls[0].body.messages[0].content, /À APPRENDRE|NOTION/);
});

test('la musique de sa visite : son style et ses voisins ; les titres prévus rechoisis (en continu) ou remis dans l’ordre (sélection fixe)', () => {
  const p = loadPanel();
  p.run(STUDIO + "session = __s; var __filled = 0; ensureQueue = () => { __filled++; return Promise.resolve(); };");
  p.run("__s.guest = __spec('annonce');");
  assert.deepEqual(J(p.run('[...guestStyles(__s)]')), ['rock', 'poprock', 'metal', 'blues']);
  p.run("__s.guest.music = 'bo';");
  assert.deepEqual(J(p.run('[...guestStyles(__s)]')), ['bo', 'classique']);
  p.run("__s.guest.music = 'rock';");
  // En continu : le prochain titre (verrouillé) reste ; la musique de film part, le blues et la demande restent.
  p.run("__s.queue = [__t('n', 'country'), __t('f', 'bo'), __t('b', 'blues'), Object.assign(__t('r', 'bo'), { request: true }), __t('h', 'hiphop')]; __s.usedKeys = new Set(['n', 'f', 'b', 'r', 'h']);");
  p.run('guestQueue(__s);');
  assert.deepEqual(J(p.run('__s.queue.map((t) => t.key)')), ['n', 'b', 'r']);
  assert.equal(p.run("__s.usedKeys.has('f') || __s.usedKeys.has('h')"), false, 'ils pourront revenir');
  assert.equal(p.run('__filled'), 1, 'Mood DJ en choisit d’autres');
  // Sélection fixe : rien ne sort, ceux de son style passent devant.
  p.run("__s.mode = 'fixe'; __s.queue = [__t('n', 'country'), __t('f', 'bo'), __t('b', 'blues'), __t('h', 'hiphop'), __t('m', 'metal')];");
  p.run('guestQueue(__s);');
  assert.deepEqual(J(p.run('__s.queue.map((t) => t.key)')), ['n', 'b', 'm', 'f', 'h']);
  // Un personnage : la musique ne change pas.
  p.run("__s.guest = Object.assign(__spec('annonce'), { cast: 'perso:camille' });");
  assert.equal(p.run('guestStyles(__s)'), null);
});

test('le choix des titres pendant la visite : son style d’abord, sinon comme d’habitude ; la radio automatique aussi', () => {
  const p = loadPanel();
  const C = p.run('C');
  const levels = [[{ key: 'f', title: 'f', artist: 'F', energy: 3, style: 'bo' }, { key: 'h', title: 'h', artist: 'H', energy: 3, style: 'hiphop' }],
    [{ key: 'r', title: 'r', artist: 'R', energy: 1, style: 'rock' }]];
  const ctx = { target: 3, rnd: () => 0 };
  assert.equal(C.pickTrack(levels, ctx).style !== 'rock', true, 'sans invité : le plus proche de l’énergie');
  assert.equal(C.pickTrack(levels, Object.assign({}, ctx, { guestStyles: new Set(['rock', 'blues']) })).key, 'r');
  assert.ok(['f', 'h'].includes(C.pickTrack(levels, Object.assign({}, ctx, { guestStyles: new Set(['jazz']) })).key), 'rien de son style : comme d’habitude');
  // Radio automatique : un titre de son style passe devant.
  p.run(STUDIO + "session = __s; __s.source = 'auto'; __s.guest = __spec('passage'); __s.pool = [__t('x', 'bo'), __t('y', 'metal')]; __s.poolKeys = new Set(['x', 'y']);");
  assert.equal(p.run('pickFor(__s, 3).key'), 'y');
  p.run('__s.guest = null;');
  assert.equal(p.run('pickFor(__s, 3).key'), 'x');
});
