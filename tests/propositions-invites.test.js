'use strict';
// 2.73.0 : demande de Luc du 14 décembre. « Avoir un invité qui fait une annonce de morceau c'est bizarre » : l'invité
// ne lance plus jamais un titre, c'est toujours l'animateur. Il propose un titre ; l'animateur accepte, ou fait une
// contre-offre (son titre passe, celui de l'invité passe au départ) ; en partant, un spécialiste laisse sa sélection.
// Un personnage de l'équipe glisse une envie de titre, sans sélection. L'Historique garde ces titres.
const test = require('node:test');
const assert = require('node:assert/strict');
const { loadPanel, loadBackground, FAKE_DOM } = require('./helpers');

const J = (x) => JSON.parse(JSON.stringify(x));
const REPLY = { prop: { artist: 'Big Star', title: 'Thirteen', energy: 2, why: 'un trésor oublié du power pop' },
  contre: { artist: 'The Kinks', title: 'Lola', energy: 3, why: 'plus entraînant à cette heure-ci' },
  sel: [{ artist: 'Television', title: 'Marquee Moon', energy: 3 }, { artist: 'Wire', title: 'Outdoor Miner', energy: 3 }, { artist: 'The Feelies', title: 'Fa Cé-La', energy: 4 }] };
const BASE = "Object.assign(settings, PRESET_JEFF_LAETI, { radio: true, claudeAnnounce: true, voiceEngine: 'gemini', guestFreq: 60, hostPicks: 0, duo: true, aiPower: 'normal', programme: false });" +
  "settings.uiLang = 'fr'; hasKey = true; hasGemini = true; hasGemini1 = true; learn = Object.assign(learn, { skips: {}, banned: {}, recent: [], disliked: {} }); bannedCache = null;" +
  "var __logs = []; dlog = (c, m, d) => __logs.push([m, J0(d)]); var J0 = (x) => JSON.parse(JSON.stringify(x === undefined ? null : x));" +
  "render = () => {}; store = () => {}; toast = () => {}; var __radio = []; radioLog = (s, t) => __radio.push(t);" +
  "var __asked = []; var __reply = " + JSON.stringify(REPLY) + ";" +
  "claude = async (action, payload) => { if (action === 'guestpick') { __asked.push(payload); return J0(__reply); } return {}; };" +
  "call = async (m, q) => (m === 'search' ? [{ videoId: 'v-' + q.replace(/\\W+/g, ''), title: q.split(' ').slice(0, -1).join(' ') || q, artists: [q.split(' ').slice(-1)[0]], type: 'MUSIC_VIDEO_TYPE_ATV', duration: 200 }] : null);" +
  "C.bestMatch = (want, items) => (items && items[0] ? Object.assign({}, items[0], { title: want.title, artists: [want.artist] }) : null);" +
  "var __t = (k) => ({ key: k, title: 'Titre ' + k, artist: 'Artiste ' + k, videoId: 'v' + k, energy: 3, style: 'rock', duration: 200 });" +
  "var s = { id: 's1', sel: clone(DEFAULT_SEL), queue: ['b', 'c', 'd', 'e'].map(__t), played: [__t('a')], lastLines: [], startedAt: Date.now(), transitions: 3, usedKeys: new Set(['a', 'b', 'c', 'd', 'e']), failedKeys: new Set(), status: 'playing' };" +
  "session = s;" +
  "var __spec = (phase, mins) => ({ phase, key: 'rock', name: 'Tom', gender: 'homme', style: 'erudit', role: 'spécialiste rock, ancien disquaire', quirk: '', visits: 0, voice: 'Charon', mins: mins || 0, done: 0, stay: 'A', music: 'rock', lessons: [] });" +
  // 2.79.0 : la série de titres que l'invité écoute avant de reprendre la parole.
  "var __z = 0; var __run = () => { for (var i = 0; i < 6 && s.guest && s.guest.phase === 'present'; i++) { var t = __t('z' + __z++); guestHears(s, t); guestTick(s, t); } };" +
  // Son arrivée, la série, puis son anecdote ; la série d'après, et sa demande peut entrer dans la file.
  "factsFor = async () => ({ text: '', src: '' }); var __visit = () => { guestAdvance(s, 'annonce'); guestAdvance(s, 'arrivee'); __run(); guestAdvance(s, 'passage'); __run(); };" +
  "var __keys = () => s.queue.map((t) => t.key);" +
  "var __kinds = () => s.queue.map((t) => t.gpick ? t.gpick.kind + ':' + t.title : t.key);";

test('une seule demande à l’IA, dès l’annonce de l’invité : sa proposition, la contre-offre et sa sélection, cherchées sur YouTube Music', async () => {
  const p = loadPanel();
  p.run(BASE + "s.guest = __spec('annonce'); Math.random = () => 0.9;");
  await p.run('planGuestReco(s)');
  const pay = J(p.run('__asked[0]'));
  assert.equal(p.run('__asked.length'), 1);
  assert.equal(pay.name, 'Tom');
  assert.equal(pay.host, 'Jeff', 'la contre-offre est celle de l’animateur qui le reçoit');
  assert.equal(pay.selection, 3);
  assert.equal(pay.cast, false);
  assert.match(pay.styles, /Rock/, 'sa musique : son style et les voisins');
  assert.ok(pay.avoid.includes('Artiste a – Titre a'), 'pas un titre déjà passé');
  const r = J(p.run('s.guest.reco'));
  assert.equal(r.status, 'ready');
  assert.equal(r.verdict, 'ok', 'tirage au-dessus de 0,45 : acceptée');
  assert.equal(r.prop.title, 'Thirteen');
  assert.deepEqual(r.prop.gpick, { kind: 'prop', name: 'Tom', gender: 'homme', role: 'spécialiste rock, ancien disquaire', cast: false, gkey: 'rock', vid: r.prop.gpick.vid, why: 'un trésor oublié du power pop' });
  assert.equal(r.contre, null, 'pas de contre-offre gardée quand elle est acceptée');
  assert.deepEqual(r.sel.map((t) => t.title), ['Marquee Moon', 'Outdoor Miner', 'Fa Cé-La']);
  assert.deepEqual(r.sel.map((t) => t.gpick.i), [0, 1, 2]);
  assert.equal(p.run("s.usedKeys.has(s.guest.reco.prop.key)"), true);
  assert.deepEqual(J(p.run('__keys()')), ['b', 'c', 'd', 'e'], 'rien n’entre dans la file avant son arrivée');
  // Une seconde fois : rien de plus (une demande par visite).
  await p.run('planGuestReco(s)');
  assert.equal(p.run('__asked.length'), 1);
});

test('demande acceptée : elle passe après son anecdote, l’animateur la lance ; sa sélection après son départ', async () => {
  const p = loadPanel();
  p.run(BASE + "s.guest = __spec('annonce'); Math.random = () => 0.9;");
  await p.run('planGuestReco(s)');
  // 2.79.0 : rien n'entre à son arrivée, ni avant son anecdote sur les titres passés.
  p.run("guestAdvance(s, 'annonce'); guestAdvance(s, 'arrivee'); guestRecoPlace(s, 'b'); __run(); guestRecoPlace(s, 'b');");
  assert.equal(p.run('s.guest.phase'), 'passage');
  assert.deepEqual(J(p.run('__kinds()')), ['b', 'c', 'd', 'e'], 'd’abord son anecdote');
  p.run("guestAdvance(s, 'passage'); guestRecoPlace(s, 'b');");
  assert.deepEqual(J(p.run('__kinds()')), ['b', 'c', 'd', 'e'], 'puis des titres');
  p.run("__run(); guestRecoPlace(s, 'b');");
  assert.deepEqual(J(p.run('__kinds()')), ['b', 'prop:Thirteen', 'c', 'd', 'e'], 'juste après le titre annoncé');
  assert.deepEqual(J(p.run('s.guestList[0].reco')), { prop: { t: 'Thirteen', a: 'Big Star', v: p.run('s.queue[1].videoId') }, contre: null, host: '',
    sel: [{ t: 'Marquee Moon', a: 'Television', v: p.run('s.guest.reco.sel[0].videoId') }, { t: 'Outdoor Miner', a: 'Wire', v: p.run('s.guest.reco.sel[1].videoId') }, { t: 'Fa Cé-La', a: 'The Feelies', v: p.run('s.guest.reco.sel[2].videoId') }] });
  assert.match(J(p.run('__radio')).join(' '), /Tom propose « Thirteen » de Big Star/);
  // Son passage : il propose, sans notion cette fois.
  p.run("s.queue.shift();");
  const view = J(p.run("guestRecoView(s, s.queue[0], true, s.guest)"));
  assert.equal(view.mode, 'ok');
  assert.equal(view.prop, 'Thirteen de Big Star');
  assert.equal(view.why, 'un trésor oublié du power pop');
  // Rappelé deux fois : rien n'entre deux fois.
  p.run("guestRecoPlace(s, ''); guestRecoPlace(s, '');");
  assert.equal(p.run("s.queue.filter((t) => t.gpick).length"), 1);
  // Passage dit, puis départ : la sélection entre juste après le titre du départ.
  p.run("guestAdvance(s, 'passage', false, s.queue[0].key); s.queue.shift();");
  assert.equal(p.run('s.guest.phase'), 'depart', 'son temps est passé');
  p.run("guestAdvance(s, 'depart');");
  assert.equal(p.run('s.guest'), null);
  p.run("guestRecoPlace(s, 'c');");
  assert.deepEqual(J(p.run('__kinds()')), ['c', 'sel:Marquee Moon', 'sel:Outdoor Miner', 'sel:Fa Cé-La', 'd', 'e']);
  // L'intervention d'après : la sélection présentée, en entier, une fois ; les suivantes au plus un rappel.
  p.run('s.queue.shift();');
  const sel = J(p.run('guestRecoView(s, s.queue[0], false, null)'));
  assert.equal(sel.mode, 'selection');
  assert.deepEqual(sel.list, ['Marquee Moon de Television', 'Outdoor Miner de Wire', 'Fa Cé-La de The Feelies']);
  assert.equal(p.run("announceKind(s, 5, 'ended', true, s.queue[0]) !== null"), true, 'son premier titre a toujours son intervention');
  p.run('guestRecoAired(s, ' + JSON.stringify(sel) + '); s.queue.shift(); Math.random = () => 0.1;');
  assert.equal(J(p.run('guestRecoView(s, s.queue[0], false, null)')).mode, 'suite');
  p.run('Math.random = () => 0.9;');
  assert.equal(p.run('guestRecoView(s, s.queue[0], false, null)'), null);
});

test('contre-offre : le titre de l’animateur d’abord, ils en débattent ; celui de l’invité à son départ, promesse tenue', async () => {
  const p = loadPanel();
  p.run(BASE + "s.guest = __spec('annonce', 30); Math.random = () => 0.1;");
  await p.run('planGuestReco(s)');
  assert.equal(p.run('s.guest.reco.verdict'), 'contre');
  assert.equal(p.run('s.guest.reco.contre.gpick.host'), 'Jeff');
  // Annonce dite sur le début du titre : b joue déjà, la contre-offre passe en tête de file.
  p.run("s.queue.shift(); __visit(); guestRecoPlace(s, 'b');");
  assert.deepEqual(J(p.run('__kinds()')), ['contre:Lola', 'c', 'd', 'e']);
  assert.match(J(p.run('__radio')).join(' '), /Tom propose « Thirteen », Jeff fait une contre-offre/);
  assert.deepEqual(J(p.run('s.guestList[0].reco.contre')).t, 'Lola');
  assert.equal(p.run('s.guestList[0].reco.host'), 'Jeff');
  const deb = J(p.run("guestRecoView(s, s.queue[0], true, s.guest)"));
  assert.deepEqual([deb.mode, deb.prop, deb.contre, deb.why, deb.contreWhy], ['contre', 'Thirteen de Big Star', 'Lola de The Kinks', 'un trésor oublié du power pop', 'plus entraînant à cette heure-ci']);
  // Dite à l'antenne : débattue. Il reste au studio, sans parler cette fois : rien de plus en file.
  p.run('guestRecoAired(s, ' + JSON.stringify(deb) + "); guestAdvance(s, 'passage', false, s.queue[0].key); s.queue.shift(); guestRecoPlace(s, '');");
  assert.equal(p.run('s.guest.reco.debated'), true);
  assert.equal(p.run("s.guest.phase"), 'present');
  assert.deepEqual(J(p.run('__kinds()')), ['c', 'd', 'e']);
  // Son temps est passé : c'est son départ, et sa proposition passe avec lui.
  p.run("s.guest.until = 1; guestAdvance(s, 'present'); s.queue.shift(); guestRecoPlace(s, '');");
  assert.equal(p.run("s.guest.phase"), 'depart');
  assert.deepEqual(J(p.run('__kinds()')), ['prop:Thirteen', 'd', 'e']);
  const bye = J(p.run("guestRecoView(s, s.queue[0], true, s.guest)"));
  assert.deepEqual([bye.mode, bye.prop, bye.contre], ['promesse', 'Thirteen de Big Star', 'Lola de The Kinks']);
  // Sans débat à l'antenne (titre zappé, texte de secours), pas de promesse : une proposition simple.
  p.run('s.guest.reco.debated = false;');
  assert.equal(J(p.run("guestRecoView(s, s.queue[0], true, s.guest)")).mode, 'ok');
  // Après son départ : la proposition, si elle attend encore, puis la sélection.
  p.run("guestAdvance(s, 'depart'); guestRecoPlace(s, '');");
  assert.deepEqual(J(p.run('__kinds()')), ['prop:Thirteen', 'sel:Marquee Moon', 'sel:Outdoor Miner', 'sel:Fa Cé-La', 'd', 'e']);
  // Le guest est parti : sa proposition est « recommandée par » lui.
  assert.equal(J(p.run('guestRecoView(s, s.queue[0], false, null)')).mode, 'apres');
});

test('la file : jamais devant un programme annoncé, une voix déjà fabriquée ou l’annonce en cours', async () => {
  const p = loadPanel();
  p.run(BASE + "s.guest = __spec('annonce'); Math.random = () => 0.9;");
  await p.run('planGuestReco(s)');
  p.run("settings.programme = true; s.programme = { keys: ['b', 'c'], at: Date.now() }; __visit(); guestRecoPlace(s, '');");
  assert.deepEqual(J(p.run('__kinds()')), ['b', 'c', 'prop:Thirteen', 'd', 'e']);
  assert.equal(p.run("guestSlot(s, 'd')"), 4, 'après le titre que l’intervention annonce');
  p.run("s.programme = null; s.prefetch = { key: 'b', voiceAsked: true };");
  assert.equal(p.run("guestSlot(s, '')"), 1, 'la voix prête pour b n’est pas jetée');
  p.run("s.prefetch = null; s.fadeVoice = { key: 'b' };");
  assert.equal(p.run("guestSlot(s, '')"), 1);
  // Ses propositions arrivent pendant une annonce : elles attendent le titre suivant.
  const p2 = loadPanel();
  p2.run(BASE + "s.guest = __spec('passage'); s.guest.done = 1; s.announcing = true; Math.random = () => 0.9;");
  await p2.run('planGuestReco(s)');
  assert.deepEqual(J(p2.run('__keys()')), ['b', 'c', 'd', 'e']);
  p2.run("s.announcing = false; guestRecoPlace(s, '');");
  assert.deepEqual(J(p2.run('__kinds()')), ['prop:Thirteen', 'b', 'c', 'd', 'e']);
});

test('arrivées trop tard pour une contre-offre : acceptée ; un titre écarté ou introuvable ; l’invité reparti', async () => {
  const p = loadPanel();
  p.run(BASE + "s.guest = __spec('annonce'); Math.random = () => 0.1;");
  await p.run('planGuestReco(s)');
  p.run("s.guest.phase = 'depart'; guestRecoPlace(s, '');");
  assert.equal(p.run('s.guest.reco.verdict'), 'ok');
  assert.deepEqual(J(p.run('__kinds()')), ['prop:Thirteen', 'b', 'c', 'd', 'e']);
  assert.equal(p.run("s.usedKeys.has('Lola') || [...s.usedKeys].some((k) => /lola/i.test(k))"), false, 'la contre-offre est rendue');
  assert.equal(p.run('s.guestList'), undefined);
  // Sa proposition introuvable sur YouTube Music : rien n'est proposé. Déjà passée : écartée.
  const p2 = loadPanel();
  p2.run(BASE + "s.guest = __spec('annonce'); var __call = call; call = async (m, q) => (/Thirteen/.test(q) ? [] : __call(m, q));");
  await p2.run('planGuestReco(s)');
  assert.equal(p2.run('s.guest.reco.status'), 'none');
  assert.ok(J(p2.run('__logs')).some((l) => l[0] === 'proposition de Tom introuvable'));
  const p6 = loadPanel();
  p6.run(BASE + "s.guest = __spec('annonce'); __reply.prop = { artist: 'Artiste b', title: 'Titre b', energy: 3, why: '' }; C.keyOf = C.keyOf;");
  p6.run("var __tfi = trackFromItem; trackFromItem = (it, d) => Object.assign(__tfi(it, d), /Titre b/.test(it.title) ? { key: 'b' } : {});");
  await p6.run('planGuestReco(s)');
  assert.equal(p6.run('s.guest.reco.status'), 'none');
  assert.ok(J(p6.run('__logs')).some((l) => /proposition de Tom écartée \(liste noire, je n’aime pas ou déjà passé\)/.test(l[0])));
  // Une sélection d'un seul titre trouvé : pas de sélection.
  const p3 = loadPanel();
  p3.run(BASE + "s.guest = __spec('annonce'); __reply.sel = __reply.sel.slice(0, 1);");
  await p3.run('planGuestReco(s)');
  assert.deepEqual(J(p3.run('s.guest.reco.sel')), []);
  // L'invité est reparti pendant la demande : rien n'entre.
  const p4 = loadPanel();
  p4.run(BASE + "s.guest = __spec('annonce'); var __g = s.guest; claude = async (a) => { s.guest = null; return J0(__reply); };");
  await p4.run('planGuestReco(s)');
  assert.equal(p4.run('__g.reco.status'), 'pending');
  assert.deepEqual(J(p4.run('__keys()')), ['b', 'c', 'd', 'e']);
  // Sans IA, ou en démonstration : aucune demande.
  const p5 = loadPanel();
  p5.run(BASE + "s.guest = __spec('annonce'); s.demo = 'anecdote';");
  await p5.run('planGuestReco(s)');
  assert.equal(p5.run('__asked.length'), 0);
});

test('un personnage de l’équipe : une envie de titre, sans sélection ; il la dit au micro, même pour une visite courte', async () => {
  const p = loadPanel();
  p.run(BASE + "s.guest = castGuest(CAST_JEFF_LAETI[0], 'annonce'); s.guest.mins = 0; Math.random = () => 0.9;");
  await p.run('planGuestReco(s)');
  const pay = J(p.run('__asked[0]'));
  assert.equal(pay.cast, true);
  assert.equal(pay.selection, 0);
  assert.ok(pay.fiche.length > 20, 'sa fiche');
  const r = J(p.run('s.guest.reco'));
  assert.equal(r.verdict, 'ok');
  assert.deepEqual(r.sel, []);
  assert.equal(r.prop.gpick.cast, true);
  // Il est au micro quand son titre arrive : jamais parti ni muet avant de l'avoir proposé.
  p.run("__visit(); guestRecoPlace(s, '');");
  assert.equal(p.run('s.guest.phase'), 'passage');
  assert.deepEqual(J(p.run('__kinds()')), ['prop:Thirteen', 'b', 'c', 'd', 'e']);
  assert.equal(J(p.run("guestRecoView(s, s.queue[0], true, s.guest)")).cast, true);
  // Son titre a toujours son intervention (2.79.0 : un interlude, quand c'est aussi la fin de la série de titres).
  p.run('announceKindBase = () => null;');
  assert.equal(p.run("announceKind(s, 5, 'ended', true, s.queue[0])"), 'interlude');
  p.run('s.guest.due = false;');
  assert.equal(p.run("announceKind(s, 5, 'ended', true, s.queue[0])"), 'talkover');
  assert.equal(p.run("iaMust(s, s.queue[0])"), 'proposition d’un invité');
});

test('l’intervention : sa proposition à la place de la notion, le bon angle, l’animateur lance ; la file « À venir » le dit', async () => {
  const p = loadPanel();
  p.run(BASE + "var __pay = null; claude = async (action, payload) => { if (action === 'guestpick') return J0(__reply); if (action === 'announce') { __pay = payload; return 'A: Alors Tom ?\\nB: Thirteen, de Big Star.'; } if (action === 'gemini-tts') return { b64: '' }; return {}; };" +
    "factsFor = async () => ({ text: '', src: '' }); genreFacts = async () => null; weatherLine = async () => '';" +
    "hasClaude = true; s.guest = __spec('annonce'); Math.random = () => 0.9;");
  await p.run('planGuestReco(s)');
  p.run("__visit(); guestRecoPlace(s, '');");
  const ann = await p.run("prepareAnnouncement(s, 'interlude', __t('a'), s.queue[0], Date.now() + 6e4, { voice: 'later' })");
  const pay = J(p.run('__pay'));
  assert.equal(pay.guestReco.mode, 'ok');
  assert.equal(pay.guestReco.prop, 'Thirteen de Big Star');
  assert.equal(pay.guest.lesson, null, 'pas de notion ce passage-là');
  assert.match(pay.angle, /L'invité demande si on peut passer un titre/);
  assert.doesNotMatch(pay.angle, /notion/, 'pas de notion annoncée');
  assert.equal(J(ann.guestReco).mode, 'ok');
  // Une anecdote tirée pour cette intervention laisse la place à sa proposition.
  p.run("var __pa = planAnnouncement; planAnnouncement = (...a) => Object.assign(__pa(...a), { angle: { id: 'anecdote', facts: 'next', txt: 'Une anecdote sur le titre.' } });");
  await p.run("prepareAnnouncement(s, 'interlude', __t('a'), s.queue[0], Date.now() + 6e4, { voice: 'later' })");
  assert.match(J(p.run('__pay')).angle, /^L'invité demande si on peut passer un titre/);
  p.run('planAnnouncement = __pa;');
  // L'étiquette de la file « À venir ».
  assert.equal(p.run('gpickLabel(s.queue[0].gpick)'), ' · proposé par Tom');
  assert.equal(p.run("gpickLabel({ kind: 'contre', host: 'Jeff', name: 'Tom' })"), ' · contre-offre de Jeff');
  assert.equal(p.run("gpickLabel({ kind: 'sel', name: 'Tom' })"), ' · sélection de Tom');
  // Le départ : c'est l'animateur qui lance le titre.
  assert.match(p.run('GUEST_ANGLES.depart'), /c'est A qui lance le titre/);
  assert.doesNotMatch(p.run('GUEST_ANGLES.depart') + p.run('CAST_ANGLES.depart') + p.run('CAST_ANGLES.arrivee'), /invité qui lance|personnage qui lance|ils lancent/);
  // Les titres de l'invité restent dans la file quand l'ambiance change, sauf sa sélection.
  assert.equal(p.run("keepOnChange({ gpick: { kind: 'prop' } }) && keepOnChange({ gpick: { kind: 'contre' } })"), true);
  assert.equal(p.run("keepOnChange({ gpick: { kind: 'sel' } })"), false);
});

test('la demande à l’IA : proposition d’un spécialiste, contre-offre de l’animateur, sélection ; un personnage, une envie', async () => {
  const bg = loadBackground({ reply: JSON.stringify({ proposition: { artiste: 'Big Star', titre: 'Thirteen', energie: 2, pourquoi: 'un trésor oublié' },
    contre: { artiste: 'The Kinks', titre: 'Lola', energie: 7, pourquoi: 'plus entraînant' }, selection: [{ artiste: 'Television', titre: 'Marquee Moon', energie: 3 }, { artiste: 'Wire', titre: 'Outdoor Miner', energie: 3 }, { artiste: 'X', titre: 'Y', energie: 3 }, { artiste: 'Z', titre: 'W', energie: 3 }] }) });
  const r = await bg.run("guestPick({ name: 'Tom', gender: 'homme', role: 'spécialiste rock, ancien disquaire', host: 'Jeff', persona: 'Jeff adore les refrains.', selection: 3, ambiance: 'Rock · soirée', styles: 'Rock, Pop-rock', energy: 3, avoid: ['Artiste a – Titre a'], power: 'max' })");
  const txt = bg.__calls[0].body.messages[0].content;
  assert.match(txt, /ce n'est jamais lui qui lance un titre/);
  assert.match(txt, /PROPOSITION : Tom recommande UN titre de son domaine/);
  assert.match(txt, /jamais une description du son/);
  assert.match(txt, /CONTRE-OFFRE : Jeff, l’animateur, pourrait préférer passer autre chose : un autre titre du même style/);
  assert.match(txt, /SÉLECTION : en partant, Tom laisse 3 titres de son domaine/);
  assert.match(txt, /PERSONNALITÉ DE JEFF : Jeff adore les refrains\./);
  assert.match(txt, /Aucun de ceux-ci \(déjà passés ou prévus\) : Artiste a – Titre a/);
  assert.equal(bg.__calls[0].model, 'claude-opus-5-5', 'pleine puissance, comme ses interventions');
  assert.equal(bg.__calls[0].body.output_config.format.schema.required.join(','), 'proposition,contre,selection');
  assert.deepEqual(J(r.prop), { artist: 'Big Star', title: 'Thirteen', energy: 2, why: 'un trésor oublié' });
  assert.equal(r.contre.energy, 5, 'énergie bornée');
  assert.equal(r.sel.length, 3, 'trois au plus');
  // Un personnage : une envie, sa fiche, pas de sélection.
  const bg2 = loadBackground({ reply: JSON.stringify({ proposition: { artiste: 'A', titre: 'B', energie: 3, pourquoi: 'ça me rappelle le comptoir' }, contre: { artiste: 'C', titre: 'D', energie: 3, pourquoi: '' }, selection: [{ artiste: 'E', titre: 'F', energie: 3 }] }) });
  const r2 = await bg2.run("guestPick({ name: 'Camille', gender: 'femme', role: 'la serveuse', cast: true, fiche: 'Serveuse depuis huit ans.', host: 'Laeti', selection: 3 })");
  const txt2 = bg2.__calls[0].body.messages[0].content;
  assert.match(txt2, /Camille a envie d’entendre UN titre, comme un ami de passage au studio/);
  assert.match(txt2, /FICHE DE CAMILLE : Serveuse depuis huit ans\./);
  assert.match(txt2, /SÉLECTION : aucune/);
  assert.match(txt2, /ce n'est jamais elle qui lance un titre/);
  assert.deepEqual(J(r2.sel), []);
  // Sans proposition : une erreur (rien n'entre dans la file).
  const bg3 = loadBackground({ reply: '{"proposition": {"artiste": "", "titre": ""}, "contre": null, "selection": []}' });
  await assert.rejects(bg3.run("guestPick({ name: 'Tom' })"), /pas proposé de titre/);
});

test('la consigne de l’intervention : chaque cas de proposition, et l’animateur lance toujours le titre', async () => {
  const ask = async (reco, extra) => {
    const bg = loadBackground();
    await bg.run('writeAnnouncement(' + JSON.stringify(Object.assign({ kind: 'interlude', host: 'Jeff', duo: true, turns: 5, cohost: 'Tom', next: 'Thirteen de Big Star', guestReco: reco }, extra || {})) + ')');
    return bg.__calls[0].body.messages[0].content;
  };
  const who = { name: 'Tom', gender: 'homme', role: 'spécialiste rock', cast: false };
  const ok = await ask(Object.assign({ mode: 'ok', prop: 'Thirteen de Big Star', why: 'un trésor oublié' }, who),
    { guest: { phase: 'passage', name: 'Tom', gender: 'homme', role: 'spécialiste rock', visits: 0, away: 'Laeti' } });
  assert.match(ok, /DEMANDE DE TOM : le titre suivant, « Thirteen de Big Star », c’est Tom qui aimerait l’entendre \(ce qu’il en dit, à reprendre avec ses mots : « un trésor oublié »\)\. Tom le demande aux animateurs, .*jamais comme si c’était décidé ni déjà lancé, et dit pourquoi, en connaisseur/);
  assert.match(ok, /A ne connaît pas ce titre, ou seulement de nom : il pose une vraie question, puis dit oui, à sa façon .* et c’est A qui le passe et qui le lance, en disant que c’est Tom qui l’a demandé/);
  assert.match(ok, /QUI LANCE LE TITRE : toujours A, qui anime l'émission, jamais Tom \(il peut demander un titre, pas le lancer\)/);
  const contre = await ask(Object.assign({ mode: 'contre', prop: 'Thirteen de Big Star', why: 'un trésor oublié', contre: 'Lola de The Kinks', contreWhy: 'plus entraînant' }, who));
  assert.match(contre, /DEMANDE ET CONTRE-OFFRE : Tom aimerait entendre « Thirteen de Big Star »/);
  assert.match(contre, /A fait une contre-offre : le titre suivant, « Lola de The Kinks » \(ce qu’A en dit/);
  assert.match(contre, /promet que celui de Tom passera avant qu’il reparte\. Puis A lance « Lola de The Kinks »/);
  const prom = await ask(Object.assign({ mode: 'promesse', prop: 'Thirteen de Big Star', contre: 'Lola de The Kinks' }, who));
  assert.match(prom, /PROMESSE TENUE : le titre suivant, « Thirteen de Big Star », est celui que Tom avait demandé tout à l’heure, quand A lui avait préféré « Lola de The Kinks »/);
  const apres = await ask(Object.assign({ mode: 'apres', prop: 'Thirteen de Big Star' }, who, { gender: 'femme', name: 'Léa' }));
  assert.match(apres, /a été demandé par Léa, passée au studio tout à l’heure/);
  const sel = await ask(Object.assign({ mode: 'selection', list: ['Marquee Moon de Television', 'Outdoor Miner de Wire'] }, who));
  assert.match(sel, /LA SÉLECTION DE TOM : en partant, Tom a demandé qu’on passe ces titres aux auditeurs, dans cet ordre : « Marquee Moon de Television », « Outdoor Miner de Wire »\. L'un des deux la présente/);
  const selProg = await ask(Object.assign({ mode: 'selection', list: ['Marquee Moon de Television'] }, who), { programme: ['Marquee Moon de Television', 'Lola de The Kinks'] });
  assert.match(selProg, /parmi les titres du programme, « Marquee Moon de Television » viennent de la sélection/);
  assert.match(await ask(Object.assign({ mode: 'suite' }, who)), /fait partie de la sélection laissée par Tom/);
  // Un personnage : une envie, sans rien affirmer sur l'artiste.
  assert.match(await ask(Object.assign({}, who, { mode: 'ok', prop: 'X de Y', cast: true })), /comme une envie, avec son caractère, sans rien affirmer sur l’artiste/);
  // Le départ d'un spécialiste : l'animateur lance le titre.
  const bye = await ask(null, { guest: { phase: 'depart', name: 'Tom', gender: 'homme', role: 'spécialiste rock', visits: 0, away: 'Laeti' }, hostGender: 'femme' });
  assert.match(bye, /remercie, puis lance elle-même le titre suivant/);
  assert.doesNotMatch(bye, /c'est Tom qui lance|comme on rend l'antenne/);
});

test('l’Historique : ce que chaque invité a proposé, à écouter ou à garder en playlist', () => {
  const p = loadPanel();
  p.run(FAKE_DOM + "settings.uiLang = 'fr'; var __pl = null; playlistFromTracks = (n, ids) => { __pl = [n, ids]; };");
  const e = { id: 'x', at: Date.UTC(2026, 11, 14, 20), host: 'Jeff', guests: [{ name: 'Tom', role: 'spécialiste rock' },
    { name: 'Léa', role: 'critique jazz', reco: { prop: { t: 'Thirteen', a: 'Big Star', v: 'v1' }, contre: { t: 'Lola', a: 'The Kinks', v: 'v2' }, host: 'Laeti', sel: [{ t: 'Marquee Moon', a: 'Television', v: 'v3' }] } }] };
  const box = p.run('guestRecoHist(' + JSON.stringify(e) + ')');
  const own = p.run('(b) => __walk(b, () => true, []).map(__own).filter(Boolean)')(box);
  assert.ok(own.includes('Ce que les invités ont proposé'));
  assert.ok(own.includes('Léa, critique jazz'));
  assert.ok(!own.some((x) => /Tom/.test(x)), 'un invité sans proposition n’a pas de ligne');
  assert.ok(own.includes(' · sa proposition') && own.includes(' · contre-offre de Laeti') && own.includes(' · sa sélection'));
  assert.equal(p.run('(b) => __cls(b, "qitem").length')(box), 3);
  const btn = p.run('(b) => __tag(b, "button").find((x) => __own(x) === "Les titres de Léa en playlist")')(box);
  btn.on.click();
  assert.match(p.run('__pl[0]'), /^Mood DJ · Les titres de Léa · \d\d\/\d\d$/);
  assert.deepEqual(J(p.run('__pl[1]')), ['v1', 'v2', 'v3']);
  assert.equal(p.run("guestRecoHist({ guests: [{ name: 'Tom', role: 'x' }] })"), null);
  // Gardé avec l'émission.
  p.run("var __s = { id: 'h1', startedAt: Date.now(), sel: clone(DEFAULT_SEL), mode: 'continu', played: [{ title: 'T', artist: 'A' }], guestList: [" + JSON.stringify(e.guests[1]) + "] }; showHistory = []; store = () => {}; recordShow(__s);");
  assert.equal(p.run('showHistory[0].guests[0].reco.prop.t'), 'Thirteen');
});
