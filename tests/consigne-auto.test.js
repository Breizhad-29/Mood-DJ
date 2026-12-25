'use strict';
// 2.56 : la radio automatique suit une consigne. Avant, en radio automatique, la case « Décris ton ambiance »
// disparaissait : seul le format décidait, et rien ne permettait de dire « ce soir, que des groupes bretons » ou
// « spécial ZZ Top ». Maintenant la carte de la radio automatique a sa propre case, « Consigne pour la radio ». Comme
// la description depuis la 2.53, elle a le dernier mot : le programmateur la reçoit en premier et renvoie ce qu'il en a
// compris ; les artistes qu'elle impose échappent à « un artiste par bloc » ; les animateurs la connaissent ; une
// consigne fermée (« spécial ZZ Top et AC/DC ») n'a plus d'envie de virage. Une case à part : une vieille description
// restée dans le mode normal ne détourne pas la radio.
const test = require('node:test');
const assert = require('node:assert/strict');
const { loadPanel, loadBackground, FAKE_DOM } = require('./helpers');

const J = (x) => JSON.parse(JSON.stringify(x));
const ZZ_AC = { artistes: ['ZZ Top', 'AC/DC'], ouvert: false, style: 'rock', epoque: '', resume: 'ZZ Top + AC/DC · rock · toutes époques' };
const BASE = { format: 'Rock', brief: 'radio rock : classic rock, punk', liberty: 50, moment: 'Soirée', energy: 3, count: 10,
  exclude: ['Queen – Bohemian Rhapsody'], avoidArtists: ['AC/DC', 'Nickelback'], bannedArtists: ['Artiste Banni'] };

test('programmateur : la consigne d’abord, le format pour ce qu’elle ne dit pas, et sa lecture gardée d’un bloc à l’autre', () => {
  const bg = loadBackground();
  const sys = bg.run('AUTO_SYSTEM');
  assert.match(sys, /CONSIGNE DE L'AUDITEUR, quand il en donne une : elle a le dernier mot\./);
  assert.match(sys, /passe devant le format, le sous-format et la liberté/);
  assert.match(sys, /Si elle impose des artistes[^\n]*ne programme que leurs morceaux, en alternant entre eux[^\n]*la règle d'un artiste par bloc ne vaut pas/);
  assert.match(sys, /Un artiste au plus une fois par bloc[^\n]*sauf les artistes que la consigne de l'auditeur impose/);
  assert.match(sys, /Ce qu'elle exclut[^\n]*ne passe jamais, même dans un virage/);
  assert.match(sys, /liste noire restent interdits, même nommés dans la consigne/);
  // Premier bloc : la consigne en tête, avant le format.
  const first = bg.run('buildAutoPrompt')(Object.assign({}, BASE, { consigne: '  spécial  ZZ Top et AC/DC\n' }));
  assert.match(first, /^CONSIGNE DE L'AUDITEUR \(elle a le dernier mot\) : « spécial ZZ Top et AC\/DC »\. Le format, le sous-format et la liberté ci-dessous ne servent que pour ce qu'elle ne précise pas, jamais contre elle\./);
  assert.ok(first.indexOf('CONSIGNE') < first.indexOf('FORMAT DE LA RADIO'));
  assert.doesNotMatch(first, /Lecture déjà faite/);
  assert.match(first, /Utilise l'outil programmer_bloc pour répondre, avec ta lecture de la consigne\.$/);
  // Blocs suivants : la lecture du premier bloc repart avec la demande ; un artiste imposé n'est plus « à éviter ».
  const next = bg.run('buildAutoPrompt')(Object.assign({}, BASE, { consigne: 'spécial ZZ Top et AC/DC', focus: { artists: ['ZZ Top', 'AC/DC'], open: false, style: 'rock', era: '', sum: 'ZZ Top + AC/DC · rock' } }));
  assert.match(next, /Lecture déjà faite de cette consigne, à garder : ZZ Top \+ AC\/DC · rock\. Artistes imposés : ZZ Top, AC\/DC, et aucun autre\./);
  assert.match(next, /à éviter \(sauf ceux que sa consigne impose\) : Nickelback$/m);
  // « et ce genre de groupes » : des artistes proches sont acceptés.
  assert.match(bg.run('buildAutoPrompt')(Object.assign({}, BASE, { consigne: 'ZZ Top et ce genre de groupes', focus: { artists: ['ZZ Top'], open: true, sum: 'ZZ Top et proches' } })),
    /Artistes imposés : ZZ Top, et des artistes proches autour\./);
  // Un virage reste dans la consigne.
  const turn = bg.run('buildAutoPrompt')(Object.assign({}, BASE, { consigne: 'pas de rap', whim: { cap: 'reggae', stay: 3 } }));
  assert.match(turn, /VIRAGE LANCÉ À L'ANTENNE[^\n]*Le virage reste dans la consigne de l'auditeur : s'il la contredit, prends le cap le plus proche qui la respecte\./);
  // Sans consigne : comme avant (une lecture passée sans consigne est ignorée).
  const plain = bg.run('buildAutoPrompt')(Object.assign({}, BASE, { consigne: '   ', focus: { artists: ['X'], sum: 'X' } }));
  assert.match(plain, /^FORMAT DE LA RADIO : « Rock »/);
  assert.doesNotMatch(plain, /CONSIGNE|Lecture déjà faite|sauf ceux que/);
  assert.match(plain, /à éviter : AC\/DC, Nickelback$/m);
  assert.match(plain, /Utilise l'outil programmer_bloc pour répondre\.$/);
});

test('réponse du programmateur : avec une consigne, l’outil demande la lecture et Mood DJ la rend nettoyée', async () => {
  const bg = loadBackground();
  const tool = J(bg.run('AUTO_TOOL_READING'));
  assert.equal(tool.name, 'programmer_bloc');
  assert.deepEqual(tool.input_schema.required, ['titres', 'lecture']);
  assert.ok(tool.input_schema.properties.titres && tool.input_schema.properties.fil);
  assert.deepEqual(J(bg.run('AUTO_TOOL')).input_schema.required, ['titres'], 'sans consigne : l’outil d’avant');
  // Gemini reçoit aussi le booléen « ouvert ».
  assert.equal(J(bg.run('toGeminiSchema(AUTO_TOOL_READING.input_schema)')).properties.lecture.properties.ouvert.type, 'BOOLEAN');
  bg.__lecture = Object.assign({}, ZZ_AC, { artistes: ['ZZ Top', 'AC/DC', 'zz top'] });
  bg.run("callText = async (body) => { __calls.push({ body }); return { content: [{ type: 'tool_use', input: { fil: 'boogie texan puis riffs australiens', titres: [" +
    "{ artiste: 'ZZ Top', titre: 'Tush', energie: 4, pourquoi: 'pour démarrer' }, { artiste: 'AC/DC', titre: 'Riff Raff', energie: 5, pourquoi: 'la réponse' }], lecture: __lecture } }] }; };");
  const r = J(await bg.run('programBlock')(Object.assign({}, BASE, { consigne: 'spécial ZZ Top et AC/DC' })));
  assert.deepEqual(r.tracks.map((t) => t.artist), ['ZZ Top', 'AC/DC']);
  assert.deepEqual(r.focus, { artists: ['ZZ Top', 'AC/DC'], open: false, style: 'rock', era: '', sum: 'ZZ Top + AC/DC · rock · toutes époques', rare: false });
  assert.deepEqual(J(bg.__calls[0].body.tools[0].input_schema.required), ['titres', 'lecture']);
  // Sans consigne : pas de lecture demandée ni rendue.
  const r2 = J(await bg.run('programBlock')(BASE));
  assert.equal(r2.focus, null);
  assert.deepEqual(J(bg.__calls[1].body.tools[0].input_schema.required), ['titres']);
});

test('animateurs : ils connaissent la consigne, un virage la respecte, et le cadre compris leur est donné', async () => {
  const bg = loadBackground();
  const base = { kind: 'interlude', host: 'Jeff', cohost: 'Laeti', duo: true, previous: 'Tush de ZZ Top', next: 'Riff Raff de AC/DC', turns: 4, lang: 'fr' };
  await bg.run('writeAnnouncement')(Object.assign({}, base, { auto: { format: 'Rock', why: '', whim: true, liberty: 75, consigne: 'pas de rap, et parlez de la mer' }, cadre: 'rock · sans rap' }));
  const u = bg.__calls[0].body.messages[0].content;
  assert.match(u, /CONSIGNE DE L'AUDITEUR pour cette radio : « pas de rap, et parlez de la mer »\. Elle passe avant le format : la programmation la suit\./);
  assert.match(u, /un ton, tout le temps ; un sujet, de temps en temps, sans en faire le sujet de chaque intervention/);
  assert.match(u, /présentez-la comme le fil de votre émission, ou la demande d'un auditeur ; jamais comme une « consigne »/);
  assert.match(u, /ENVIE DE VIRAGE[^\n]*N'importe quel style ou époque est permis, même loin du format\. Le cap reste dans la consigne de l'auditeur, jamais contre elle\./);
  assert.match(u, /Cadre musical de l'émission, tel que compris de la consigne de l'auditeur : rock · sans rap/);
  // En solo : tutoiement.
  await bg.run('writeAnnouncement')(Object.assign({}, base, { duo: false, auto: { format: 'Rock', why: '', whim: false, consigne: 'parle doucement' } }));
  assert.match(bg.__calls[1].body.messages[0].content, /Si elle te demande quelque chose à toi[^\n]*présente-la comme le fil de ton émission/);
  // Sans consigne : rien de nouveau ; hors radio automatique, le cadre reste « la description ».
  await bg.run('writeAnnouncement')(Object.assign({}, base, { auto: { format: 'Rock', why: '', whim: true, liberty: 50 } }));
  assert.doesNotMatch(bg.__calls[2].body.messages[0].content, /CONSIGNE|reste dans la consigne/);
  await bg.run('writeAnnouncement')(Object.assign({}, base, { cadre: 'ZZ Top + AC/DC' }));
  assert.match(bg.__calls[3].body.messages[0].content, /tel que compris de la description : ZZ Top \+ AC\/DC/);
});

// Une émission de test : la fausse IA rend les blocs voulus (avec la lecture quand la consigne est là).
const STUB = "var __toasts = []; toast = (m) => { __toasts.push(isRaw(m) ? m.raw : String(m)); }; render = () => {}; var __logs = []; dlog = (c, m, d) => { __logs.push({ c, m, d }); }; store = () => {}; applySound = () => {};" +
  "settings.uiLang = 'fr'; settings.radio = false; hasKey = true; showHistory = []; bannedCache = null; var __started = 0; startFromUi = () => { __started++; };" +
  "learn = { skips: { 'ac dc': 4, nickelback: 3 }, skipNames: { 'ac dc': 'AC/DC', nickelback: 'Nickelback' }, banned: {}, recent: [], disliked: {} };" +
  "var __asked = []; var __n = 0; var __round = 0;" +
  "claude = async (action, payload) => { if (action !== 'autoblock') return {}; __asked.push(JSON.parse(JSON.stringify(payload))); __round++;" +
  "  var tr = []; for (var i = 0; i < 4; i++) { tr.push({ artist: 'ZZ Top', title: 'ZZ ' + __round + '-' + i, energy: 3, why: 'boogie' }); tr.push({ artist: 'AC/DC', title: 'AC ' + __round + '-' + i, energy: 3, why: 'riff' }); }" +
  "  return { thread: 'fil', tracks: tr, focus: payload.consigne ? { artists: ['ZZ Top', 'AC/DC'], open: false, style: 'rock', era: '', sum: 'ZZ Top + AC/DC · rock' } : null }; };" +
  "artistByName = async () => null; resolveTrack = async (t) => ({ videoId: 'v' + (++__n), duration: 200, type: '' });" +
  "var __auto = (x) => autoSnap(Object.assign(clone(DEFAULT_SEL), { source: 'auto', format: 'rock', moment: 'soiree' }, x || {}));" +
  "var s = null; var __go = async (snap) => { s = newSession(snap, {}); session = s; await prepareSource(s); s.status = 'playing';" +
  "  await ensureQueue(); s.current = s.queue.shift(); await ensureQueue(); return s.source; };";

test('émission : la consigne part avec chaque bloc, sa lecture est gardée, et une consigne fermée n’a plus d’envie de virage', async () => {
  const p = loadPanel();
  p.run(STUB);
  // La consigne est gardée par autoSnap ; la description du mode normal, non.
  assert.equal(await p.run("__go(__auto({ consigne: 'spécial ZZ Top et AC/DC', prompt: 'du jazz sous la pluie' }))"), 'auto');
  assert.equal(p.run('s.sel.prompt'), '');
  const asked = J(p.run('__asked'));
  assert.equal(asked[0].consigne, 'spécial ZZ Top et AC/DC');
  assert.equal(asked[0].focus, null, 'premier bloc : pas encore de lecture');
  assert.equal(p.run('s.focus.sum'), 'ZZ Top + AC/DC · rock');
  const log = J(p.run('__logs')).find((l) => l.m === 'consigne comprise');
  assert.ok(log && log.c === 'auto' && log.d.autres_artistes === 'aucun' && log.d.consigne === 'spécial ZZ Top et AC/DC');
  // Bloc suivant : la lecture repart avec la demande ; AC/DC, souvent zappé, n'est plus « à éviter ».
  await p.run('fetchAutoBlock(s, 10)');
  const a2 = J(p.run('__asked[__asked.length - 1]'));
  assert.deepEqual(a2.focus.artists, ['ZZ Top', 'AC/DC']);
  assert.deepEqual(a2.avoidArtists, ['Nickelback']);
  // Les deux groupes passent en alternance, comme l'IA les a programmés.
  const order = J(p.run('[s.current].concat(s.queue).map((t) => t.artist)'));
  for (let i = 1; i < order.length; i++) assert.notEqual(order[i], order[i - 1], order.join(', '));
  // Les animateurs reçoivent la consigne ; le cadre compris part aussi.
  assert.equal(J(p.run('autoPayload(s, s.queue[0], false)')).consigne, 'spécial ZZ Top et AC/DC');
  // Une consigne fermée : aucune envie de virage. Ouverte : les envies reviennent.
  p.run("Math.random = () => 0; s.auto.since = 50; var __chat = { free: true, cat: 'bavardage' };");
  assert.equal(p.run("autoWhimDue(s, __chat, 'interlude', { live: true })"), false);
  p.run('s.focus = Object.assign({}, s.focus, { open: true });');
  assert.equal(p.run("autoWhimDue(s, __chat, 'interlude', { live: true })"), true);
  // Les libellés montrent la consigne ; sans clé d'IA, elle ne sert pas.
  assert.equal(p.run('plainLabel(s.sel)'), 'Radio rock · soirée · « spécial ZZ Top et AC/DC »');
  p.run("settings.uiLang = 'en';");
  assert.match(p.run('ambianceEn(s.sel)'), /^Rock radio · [a-z ]+ · “spécial ZZ Top et AC\/DC”$/);
  p.run("settings.uiLang = 'fr'; hasKey = false;");
  assert.equal(p.run('plainLabel(s.sel)'), 'Radio rock · soirée');
  assert.equal(p.run('autoConsigne(s.sel)'), '');
  p.run('hasKey = true;');
});

test('sans consigne : la radio automatique reste comme avant ; une consigne trop longue est coupée', async () => {
  const p = loadPanel();
  p.run(STUB);
  await p.run('__go(__auto())');
  const a = J(p.run('__asked[0]'));
  assert.deepEqual([a.consigne, a.focus], ['', null]);
  assert.equal(p.run('s.focus'), null);
  assert.ok(!J(p.run('__logs')).some((l) => l.m === 'consigne comprise'));
  assert.equal(J(p.run('autoPayload(s, s.queue[0], false)')).consigne, undefined);
  assert.equal(p.run('plainLabel(s.sel)'), 'Radio rock · soirée');
  assert.equal(p.run("consigneText({ consigne: 'x'.repeat(500) }).length"), 200);
  assert.equal(p.run("consigneText({ consigne: '  deux\\n  lignes ' })"), 'deux lignes');
  // Une consigne restée dans une ambiance composée ne sert à rien.
  assert.equal(p.run("autoConsigne(Object.assign(clone(DEFAULT_SEL), { source: 'all', consigne: 'spécial ZZ Top' }))"), '');
  // Elle est gardée avec une ambiance enregistrée et revient avec elle.
  assert.ok(J(p.run('AMB_FIELDS')).includes('consigne'));
  p.run("savedAmb = []; sel = __auto({ consigne: 'que des groupes bretons' }); saveAmbiance('Breizh'); sel = clone(DEFAULT_SEL); loadAmbiance(savedAmb[0]);");
  assert.equal(p.run('sel.consigne'), 'que des groupes bretons');
});

test('pendant l’émission : une nouvelle consigne passe par « Mettre à jour l’ambiance » et la programmation repart', async () => {
  const p = loadPanel();
  p.run(STUB);
  await p.run("__go(__auto({ consigne: 'spécial ZZ Top et AC/DC' }))");
  const id = p.run('s.id');
  assert.equal(p.run('pendingAmb(s)'), null);
  p.run("sel.consigne = 'spécial ZZ Top et AC/DC  ';");
  assert.equal(p.run('pendingAmb(s)'), null, 'des espaces en plus ne changent rien');
  p.run("sel.consigne = 'que des groupes bretons';");
  const r = J(p.run('pendingAmb(s)'));
  assert.deepEqual([r.consigne, r.source, r.relaunch, r.curveOnly], [true, true, '', false]);
  // Le bandeau le dit.
  p.run(FAKE_DOM);
  const bar = p.run('pendingAmbBar()');
  assert.equal(p.run('(b) => __own(__cls(b, "label")[0])')(bar), 'Nouvelle consigne pour la radio.');
  // Appliquée : même émission, nouvelle lecture demandée avec la nouvelle consigne.
  const before = p.run('__asked.length');
  await p.run('applyAmbiance(false)');
  assert.equal(p.run('session === s && s.id'), id);
  assert.equal(p.run('s.source'), 'auto');
  const a = J(p.run('__asked[' + before + ']'));
  assert.deepEqual([a.consigne, a.focus], ['que des groupes bretons', null]);
  assert.equal(p.run('s.sel.consigne'), 'que des groupes bretons');
  assert.equal(p.run('pendingAmb(s)'), null);
  // En sélection fixe : il faut relancer.
  p.run("s.mode = 'fixe'; s.sel.mode = 'fixe'; sel.mode = 'fixe'; sel.consigne = 'pas de rap';");
  assert.equal(J(p.run('pendingAmb(s)')).relaunch, 'fixe');
});

test('panneau : la case de consigne dans la carte de la radio automatique, son mémo, et ce que l’IA a compris', async () => {
  const p = loadPanel();
  p.run(FAKE_DOM);
  p.run(STUB);
  const consigneBox = (code) => J(p.run('(' + (code || '0') + ", __tag(tabAmbiance(), 'input').filter((i) => i.attrs.id === 'mdj-consigne').map((i) => i.attrs))"));
  // Hors radio automatique : pas de case.
  p.run("sel = Object.assign(clone(DEFAULT_SEL), { source: 'all' });");
  assert.equal(consigneBox().length, 0);
  // En radio automatique : la case, avec sa limite, mais pas sans clé d'IA.
  const box = consigneBox("sel = __auto({ consigne: '' })");
  assert.equal(box.length, 1);
  assert.equal(box[0].maxlength, '200');
  assert.equal(box[0].placeholder, 'ex. ce soir, que des groupes bretons');
  assert.equal(consigneBox('hasKey = false').length, 0);
  p.run('hasKey = true;');
  const muted = (code) => J(p.run('(' + (code || '0') + ", __cls(tabAmbiance(), 'muted').map(__own))"));
  let m = muted();
  assert.ok(m.some((x) => x.startsWith('Ta consigne a le dernier mot : ce qu’elle précise')));
  assert.ok(m.some((x) => x.startsWith('« Spécial ZZ Top et AC/DC » : uniquement eux, et pas d’envie de virage.')));
  // La croix pour vider la case n'apparaît que si elle est remplie.
  const clear = () => p.run("__tag(tabAmbiance(), 'button').filter((b) => b.attrs['aria-label'] === 'Vider la consigne').length");
  assert.equal(clear(), 0);
  p.run("sel.consigne = 'spécial ZZ Top et AC/DC';");
  assert.equal(clear(), 1);
  // Une émission en cours avec cette consigne : ce que l'IA a compris, dans l'onglet Ambiance et dans En cours.
  await p.run('__go(clone(sel))');
  m = muted();
  assert.ok(m.includes('Compris : ZZ Top + AC/DC · rock'), m.join(' | '));
  assert.ok(J(p.run("__cls(tabEnCours(), 'muted').map(__own)")).includes('Compris : ZZ Top + AC/DC · rock'));
  // Une autre consigne tapée dans la case : la lecture d'avant n'est plus montrée sous la case.
  assert.ok(!muted("sel.consigne = 'que des groupes bretons'").includes('Compris : ZZ Top + AC/DC · rock'));
  // Le résumé de lancement le dit.
  assert.match(p.run('summaryText()'), /programmés par les animateurs, selon ta consigne$/);
  assert.match(p.run("(sel.consigne = '', summaryText())"), /programmés par les animateurs$/);
});

// 2.56.1 (journal du 3 décembre) : en Mes J'aime avec une description, Luc change la description pendant l'émission et
// appuie sur Entrée : une nouvelle émission démarre, « The Jack » est coupé à 4 min 31 et une nouvelle intro passe.
// Maintenant, pendant une émission, Entrée et ✨ appliquent le changement comme « Mettre à jour l'ambiance ».
const STUB_TRACKS = STUB + "var __tracks = []; var __claudeAuto = claude; claude = async (action, payload) => { if (action === 'tracks') { __tracks.push(JSON.parse(JSON.stringify(payload))); var tr = [];" +
  "  for (var i = 0; i < 8; i++) tr.push({ artist: 'AC/DC', title: 'AC ' + __tracks.length + '-' + i, energy: 4 }); return { tracks: tr, focus: { artists: ['AC/DC'], open: false, style: 'hard rock', era: '', sum: 'AC/DC · ' + payload.prompt } }; }" +
  "  return __claudeAuto(action, payload); };";
const flushAll = async () => { for (let i = 0; i < 40; i++) await new Promise((r) => setImmediate(r)); };
const keyEnter = "({ key: 'Enter', preventDefault() {} })";

test('2.56.1 : Entrée dans « Décris ton ambiance » pendant l’émission applique la description sans couper la musique', async () => {
  const p = loadPanel();
  p.run(FAKE_DOM);
  p.run(STUB_TRACKS);
  assert.equal(await p.run("__go(Object.assign(clone(DEFAULT_SEL), { source: 'likes', likesMix: '3', style: 'rock', moment: 'soiree', prompt: 'AC/DC uniquement' }))"), 'claude');
  const id = p.run('s.id');
  const cur = p.run('s.current.title');
  const field = (name) => "__tag(tabAmbiance(), 'input').find((i) => i.attrs.id === '" + name + "')";
  // Pendant l'émission, le bouton ✨ le dit.
  assert.equal(J(p.run("__tag(tabAmbiance(), 'button').filter((b) => b.attrs['aria-label'] === 'Appliquer à l’émission en cours').length")), 1);
  // Quitter la case fait apparaître le bandeau.
  assert.equal(typeof p.run(field('mdj-prompt') + '.on.change'), 'function');
  p.run("sel.prompt = 'AC/DC, que leurs morceaux les plus énervés'; var __in = " + field('mdj-prompt') + '; __in.blur = () => {}; __toasts = [];');
  p.run('__in.on.keydown(' + keyEnter + ')');
  await flushAll();
  assert.equal(p.run('__started'), 0, 'pas de nouvelle émission');
  assert.equal(p.run('session === s && s.id'), id);
  assert.equal(p.run('s.current.title'), cur, 'le titre en cours continue');
  assert.equal(p.run('s.sel.prompt'), 'AC/DC, que leurs morceaux les plus énervés');
  assert.equal(J(p.run('__tracks[__tracks.length - 1]')).prompt, 'AC/DC, que leurs morceaux les plus énervés');
  assert.equal(p.run('s.focus.sum'), 'AC/DC · AC/DC, que leurs morceaux les plus énervés', 'la nouvelle lecture remplace l’ancienne');
  assert.ok(p.run('!!s.ambianceChange && !s.ambianceChange.done'), 'les animateurs annonceront le changement');
  assert.equal(p.run('pendingAmb(s)'), null);
  // Rien n'a changé : Entrée ne fait rien.
  p.run("var __in2 = " + field('mdj-prompt') + '; __in2.blur = () => {}; __in2.on.keydown(' + keyEnter + ')');
  await flushAll();
  assert.equal(p.run('__started'), 0);
  // Sans émission en cours, Entrée lance comme avant, et ✨ dit « Demander à Claude ».
  p.run("s.status = 'ended'; var __in3 = " + field('mdj-prompt') + '; __in3.blur = () => {}; __in3.on.keydown(' + keyEnter + ')');
  assert.equal(p.run('__started'), 1);
  assert.equal(J(p.run("__tag(tabAmbiance(), 'button').filter((b) => b.attrs['aria-label'] === 'Demander à Claude').length")), 1);
});

test('2.56.1 : Entrée dans « Consigne pour la radio » pendant l’émission applique la consigne', async () => {
  const p = loadPanel();
  p.run(FAKE_DOM);
  p.run(STUB_TRACKS);
  await p.run("__go(__auto({ consigne: 'spécial ZZ Top et AC/DC' }))");
  const id = p.run('s.id');
  p.run("sel.consigne = 'que des groupes bretons'; var __c = __tag(tabAmbiance(), 'input').find((i) => i.attrs.id === 'mdj-consigne'); __c.blur = () => {};");
  const before = p.run('__asked.length');
  p.run('__c.on.keydown(' + keyEnter + ')');
  await flushAll();
  assert.equal(p.run('__started'), 0);
  assert.equal(p.run('session === s && s.id'), id);
  assert.equal(J(p.run('__asked[' + before + ']')).consigne, 'que des groupes bretons');
  assert.equal(p.run('s.sel.consigne'), 'que des groupes bretons');
  // En sélection fixe, la liste est prête d'avance : Entrée propose de relancer, sans rien couper.
  p.run("s.mode = 'fixe'; s.sel.mode = 'fixe'; sel.mode = 'fixe'; sel.consigne = 'pas de rap'; __toasts = []; var __c2 = __tag(tabAmbiance(), 'input').find((i) => i.attrs.id === 'mdj-consigne'); __c2.blur = () => {}; __c2.on.keydown(" + keyEnter + ')');
  assert.deepEqual(J(p.run('__toasts')), ['En sélection fixe, la liste est déjà prête : il faut relancer la sélection.']);
  assert.equal(p.run('__started'), 0);
});
