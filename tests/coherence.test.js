'use strict';
// 2.77.4 : journal de Luc du 17 décembre (18 h 30 à 19 h 29), puis sa demande (« vérifier la cohérence structurelle de
// la conversation : un animateur parlait d'un truc dont on ne sait rien, puis passait brutalement à un autre sujet »).
// Choix de Luc : A pas de titre deux fois en 24 h ; B plus d'allusion au choix à venir ; C seuls les interprètes
// crédités ; D un seul fil ; E un sujet à la fois ; F pas de coulisses inconnues ; G plus de retours qui coupent.
const test = require('node:test');
const assert = require('node:assert/strict');
const { loadPanel, loadBackground } = require('./helpers');

const J = (x) => JSON.parse(JSON.stringify(x));

test('A. un titre entendu dans les 24 h ne revient pas, aussi sous un autre nom ; s’il ne reste que lui, il revient', () => {
  const p = loadPanel();
  p.run('var __now = Date.now(); learn.plays = {};' +
    "learn.plays[C.keyOf('Bruce Springsteen', 'Working on the Highway')] = [__now - 3 * 3600e3];" +
    "learn.plays[C.keyOf('Merle Haggard & The Strangers', 'Workin\\' Man Blues (2001 Remaster)')] = [__now - 2 * 3600e3];" +
    "learn.plays[C.keyOf('Hellbound Glory', 'Malt Liquor')] = [__now - 30 * 3600e3];" +
    "learn.plays['a:' + C.artistKey('Bruce Springsteen')] = [__now - 3 * 3600e3]; heardCache = { at: 0, set: null };");
  const heard = (artist, title) => p.run('heardIn(heardRecently(), ' + JSON.stringify({ artist, title }) + ')');
  assert.equal(heard('Bruce Springsteen', 'Working on the Highway'), true, 'trois heures plus tôt');
  assert.equal(heard('Hellbound Glory', 'Malt Liquor'), false, 'trente heures plus tôt');
  assert.equal(heard('Merle Haggard', "Workin' Man Blues - 2001 Remaster"), true, 'un autre nom du même titre');
  assert.equal(heard('Merle Haggard and The Strangers', "Workin' Man Blues"), true);
  assert.equal(heard('Eric Church', 'Springsteen'), false, 'un titre qui porte le nom d’un artiste entendu');
  // Le tirage : le titre entendu est écarté tant qu'il en reste un autre.
  p.run("var __pool = [{ key: C.keyOf('Bruce Springsteen', 'Working on the Highway'), artist: 'Bruce Springsteen', title: 'Working on the Highway', energy: 3 }," +
    " { key: C.keyOf('Diamond Rio', 'Meet in the Middle'), artist: 'Diamond Rio', title: 'Meet in the Middle', energy: 1 }];" +
    "var __ctx = { target: 3, used: new Set(), heard: (t) => heardIn(heardRecently(), t) };");
  assert.equal(p.run('C.pickTrack([__pool], __ctx).title'), 'Meet in the Middle');
  assert.equal(p.run('C.pickTrack([__pool.slice(0, 1)], __ctx).title'), 'Working on the Highway', 'plutôt qu’un silence');
  // Une émission consacrée à quelques artistes : pas de filtre.
  assert.equal(p.run("typeof heardFilter({ focus: { artists: ['AC/DC'], open: false } })"), 'object');
  assert.equal(p.run("heardFilter({ focus: { artists: ['AC/DC'], open: false } })"), null);
  assert.equal(p.run('typeof heardFilter({})'), 'function');
  // En toutes lettres, pour les demandes à l'IA : les émissions d'avant, dans les 24 h.
  p.run("var H = 3600e3; showHistory = [{ id: 'cur', at: __now - H, end: __now, tracks: [{ a: 'X', t: 'Y', at: __now - 600000 }] }," +
    " { id: 'old', at: __now - 3 * H, end: __now - 2 * H, tracks: [{ a: 'Bruce Springsteen', t: 'Working on the Highway', at: __now - 3 * H + 60000 }, { a: 'Hellbound Glory', t: 'Malt Liquor', at: __now - 2.5 * H }] }," +
    " { id: 'older', at: __now - 40 * H, end: __now - 39 * H, tracks: [{ a: 'Old', t: 'Song', at: __now - 40 * H }] }];");
  assert.deepEqual(J(p.run("heardNames({ id: 'cur' })")), ['Hellbound Glory – Malt Liquor', 'Bruce Springsteen – Working on the Highway']);
});

test('A. le choix d’un animateur : les titres des 24 h dans ce qu’il doit éviter, et écarté s’il en propose un quand même', async () => {
  const p = loadPanel();
  p.run("Object.assign(settings, PRESET_JEFF_LAETI, { radio: true, claudeAnnounce: true, voiceEngine: 'gemini', duo: true, hostPicks: 30, aiPower: 'normal', programme: false });" +
    "hasKey = true; hasGemini = true; learn = { skips: {}, banned: {}, recent: [], disliked: {}, plays: {} }; bannedCache = null; heardCache = { at: 0, set: null };" +
    "var __logs = []; dlog = (cat, msg, data) => { __logs.push({ cat, msg, data: JSON.parse(JSON.stringify(data === undefined ? null : data)) }); };" +
    "render = () => {}; store = () => {}; toast = () => {}; var __pay = null;" +
    "claude = async (action, payload) => { if (action !== 'hostpick') return {}; __pay = payload; return { title: 'Working on the Highway', artist: 'Bruce Springsteen', why: 'le chantier', energy: 3 }; };" +
    "call = async (m) => (m === 'search' ? [{ videoId: 'wh', title: 'Working on the Highway', artists: ['Bruce Springsteen'], type: 'MUSIC_VIDEO_TYPE_ATV', duration: 192 }] : null);" +
    "var __now = Date.now(); learn.plays[C.keyOf('Bruce Springsteen', 'Working on the Highway')] = [__now - 3 * 3600e3];" +
    "showHistory = [{ id: 'old', at: __now - 4 * 3600e3, end: __now - 2 * 3600e3, tracks: [{ a: 'Bruce Springsteen', t: 'Working on the Highway', at: __now - 3 * 3600e3 }] }];" +
    "var __t = (x) => ({ key: 'k' + x, title: 'Titre ' + x, artist: 'Artiste ' + x, videoId: 'v' + x, duration: 200 });" +
    "var s = newSession(clone(DEFAULT_SEL), {}); session = s; s.status = 'playing'; s.picks = { since: 10, n: 0, last: '' }; s.queue = [__t('A'), __t('B'), __t('C'), __t('D')];");
  await p.run('maybePlanPick(s)');
  assert.ok(J(p.run('__pay.avoid')).includes('Bruce Springsteen – Working on the Highway'));
  assert.equal(p.run('s.queue.some((t) => t.pick)'), false);
  const drop = J(p.run("__logs.find((l) => /déjà entendu dans les dernières 24 heures/.test(l.msg))"));
  assert.deepEqual(drop.data, { titre: 'Working on the Highway — Bruce Springsteen' });
  assert.ok(J(p.run('s.pickMissed')).includes('Bruce Springsteen – Working on the Highway'), 'pas reproposé');
});

test('B. plus d’allusion à un choix qui passera plus tard', () => {
  const p = loadPanel();
  p.run("Object.assign(settings, PRESET_JEFF_LAETI, { duo: true }); var __s = { queue: [{ key: 'n', title: 'N', artist: 'X' }, { key: 'l', title: 'L', artist: 'Y', pick: { who: 'A', name: 'Laeti', kind: 'coeur', why: 'une boulangerie', teased: false } }] };");
  for (let i = 0; i < 30; i++) {
    const r = J(p.run("pickPayload(__s, null, __s.queue[0], true, false, false, false)"));
    assert.equal(r.view.hostPickTease, undefined);
    assert.equal(r.refs.tease, undefined);
  }
});

test('C, D, F. les interprètes crédités, un seul fil, les coulisses : dans la partie fixe des consignes', async () => {
  const bg = loadBackground({ reply: 'A: Bon.\nB: Bon.' });
  await bg.run('writeAnnouncement(' + JSON.stringify({ kind: 'interlude', host: 'Laeti', cohost: 'Jeff', duo: true, turns: 4, next: 'Springsteen de Eric Church' }) + ')');
  const stable = bg.__calls[0].body.system[0].text;
  assert.match(stable, /LES INTERPRÈTES : un titre est chanté par les artistes qui lui sont crédités \(après « de », ou « avec » dans le titre\), personne d'autre ; un titre qui porte le nom d'un artiste ne le fait ni chanter ni jouer dessus\./);
  assert.match(stable, /UN SEUL FIL : une intervention suit un seul sujet, du début à la fin[^"]*s'il n'y entre pas naturellement, laisse-le de côté[^"]*L'heure, la météo et le nom de la station, s'ils sont demandés, se disent quand même, vers la fin\. Une histoire commencée va jusqu'à sa chute avant qu'on lance le titre\./);
  assert.match(stable, /L'AUDITEUR NE CONNAÎT PAS VOS COULISSES : ni vos fiches, ni l'univers de la station, ni vos blagues entre vous\.[^"]*jamais d'allusion à quelque chose qui n'est ni expliqué, ni déjà raconté à l'antenne\./);
});

test('G. plus de retours à la musique qui coupent la conversation', () => {
  const p = loadPanel();
  const all = J(p.run('CHAT_PIVOTS.map((x) => x.t)')).join(' | ');
  for (const gone of ['coupe court', 'sans aucune transition', "n'a pas tout à fait fini", "l'heure qui tourne"]) assert.ok(!all.includes(gone), gone);
  assert.match(all, /le titre suivant sert de chute ou de réponse/);
});

test('E. le retour à la musique et l’élément de l’univers comptent dans le plafond ; un seul ingrédient sur le début d’un titre', () => {
  const p = loadPanel();
  const run = (code) => J(p.run(code));
  // Un interlude : dynamique, détail, univers et retour : deux restent (la dynamique et le détail).
  let r = run("(() => { var plan = { angle: { id: 'bavardage', txt: 'x', topic: 't' }, pivot: 'le titre suivant sert de chute ou de réponse à ce qui vient d\\'être dit' };" +
    " var o = lightenPlan(plan, { dyn: { id: 'complices', txt: 'x' }, focus: { facet: { text: 'f' } }, idea: '', lore: { pick: 'la boule à neige', fams: ['studio'] } });" +
    " return { dropped: o.dropped, lore: o.lore, pivot: plan.pivot, dyn: !!o.dyn, facet: !!o.focus.facet }; })()");
  assert.deepEqual(r, { dropped: ['retour', 'univers'], lore: null, pivot: '', dyn: true, facet: true });
  // Sur le début d'un titre : un seul.
  r = run("(() => { var plan = { angle: { id: 'aveu', txt: 'x', topic: 't' }, pivot: '' };" +
    " var o = lightenPlan(plan, { dyn: { id: 'complices', txt: 'x' }, focus: { facet: { text: 'f' } }, idea: '', talkover: true }); return o.dropped; })()");
  assert.deepEqual(r, ['detail']);
  // L'univers sujet de l'intervention (nouvelles de la station) et le retour inventé par l'IA ne comptent pas.
  r = run("(() => { var plan = { angle: { id: 'bavardage', txt: 'x' }, pivot: PIVOT_CARTE };" +
    " var o = lightenPlan(plan, { dyn: { id: 'complices', txt: 'x' }, focus: { facet: { text: 'f' } }, idea: '', lore: { pick: 'l\\'enquête', focus: true } }); return { dropped: o.dropped, lore: !!o.lore, pivot: plan.pivot }; })()");
  assert.deepEqual(r, { dropped: [], lore: true, pivot: '@carte' });
});

const SETUP = "var __calls = []; var __logs = []; claude = async (action, payload) => { if (action === 'announce') { __calls.push(JSON.parse(JSON.stringify(payload))); return 'A: Bon, on y va.\\nB: On y va.'; } return {}; };" +
  "factsFor = async () => ({ text: 'Le titre a été écrit en une nuit.', src: 'wiki' }); genreFacts = async () => ({ title: 'Rock', text: 'Le rock.' }); weatherLine = async () => '';" +
  "speak = async () => {}; call = async () => ({ ok: true }); callSafe = async () => ({ ok: true }); store = () => {}; toldCache = {}; airJournal = []; wikiCache = {}; airLog = { gag: '', chat: [], topics: {} };" +
  "dlog = (cat, msg, data) => { __logs.push({ cat, msg, data: JSON.parse(JSON.stringify(data || {})) }); };" +
  "Object.assign(settings, { radio: true, programme: false, claudeAnnounce: true, radioFreq: 'every', rhythm: 'regulier', guestFreq: 0, hostPicks: 0, loreLevel: 0, voiceEngine: 'systeme', hostName: 'Alex' }); hasKey = true;" +
  "themeCarteBlanche = () => false;" +
  "var __t = (k) => ({ key: 'k' + k, title: 'Titre ' + k, artist: 'Artiste ' + k, energy: 3 });" +
  "var __mk = () => ({ id: 's1', sel: clone(DEFAULT_SEL), queue: [], played: [], lastLines: [], startedAt: Date.now(), transitions: 3, variety: { angles: [], timeAt: 0, weatherAt: 0, stationAt: 0, momentAt: 0 } });";

test('E. une intervention qui a son sujet : le verdict sur un choix et les promesses attendent ; sans sujet imposé, ils passent', async () => {
  const p = loadPanel();
  p.run(SETUP);
  const go = async (mix) => {
    p.run('__calls.length = 0; __logs.length = 0; settings.talkMix = ' + JSON.stringify(mix) + ';' +
      "var __s = __mk(); __s.variety.promises = [{ t: 'je vous passe Titre 2 juste après', left: 2 }, { t: 'la revanche au prochain jeu', left: 2 }];" +
      "var __prev = __t(1); __prev.pick = { who: 'A', name: 'Alex', kind: 'coeur', why: 'un souvenir', title: 'Titre 1 de Artiste 1', discussed: false }; __s.pickPending = __prev.pick;");
    await p.run("prepareAnnouncement(__s, 'interlude', __prev, __t(2), Date.now() + 6e4, { voice: 'later' })");
    return { pay: J(p.run('__calls[0]')), logs: J(p.run('__logs')) };
  };
  // Un bavardage avec son sujet : le verdict attend, la promesse qui nomme le titre suivant reste.
  const chat = await go({ titres: 0, anecdotes: 0, discussions: 0, jeux: 0, bavardage: 100 });
  assert.ok(chat.pay.angle && chat.pay.angle.length > 0);
  assert.ok(!chat.pay.hostPickAfter, 'pas de verdict');
  assert.deepEqual(chat.pay.promises, ['je vous passe Titre 2 juste après']);
  assert.deepEqual(chat.logs.find((l) => l.msg === 'un sujet à la fois : en attente').data, { attend: 'verdict sur un choix, promesses' });
  assert.equal(p.run('__s.pickPending.discussed'), false, 'toujours en attente');
  // Une présentation de titre : le verdict et les deux promesses passent.
  const plain = await go({ titres: 100, anecdotes: 0, discussions: 0, jeux: 0, bavardage: 0 });
  assert.equal(plain.pay.hostPickAfter.name, 'Alex');
  assert.equal(plain.pay.promises.length, 2);
  assert.ok(!plain.logs.some((l) => l.msg === 'un sujet à la fois : en attente'));
});

test('E. la promesse qui nomme le titre suivant', () => {
  const p = loadPanel();
  const t = (text, title, artist) => p.run('promiseNamesNext(' + JSON.stringify(text) + ', ' + JSON.stringify({ title, artist }) + ')');
  assert.equal(t('Tout à l’heure, je vous passe Working on the Highway', 'Working on the Highway', 'Bruce Springsteen'), true);
  assert.equal(t('Promis, du Springsteen avant la fin', 'Working on the Highway (Remastered)', 'Bruce Springsteen'), false);
  assert.equal(t('Promis, du Bruce Springsteen avant la fin', 'Working on the Highway', 'Bruce Springsteen'), true);
  assert.equal(t('la revanche au prochain jeu', 'Go', 'Moby'), false, 'trop court pour compter');
});
