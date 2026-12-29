'use strict';
// 2.70.7 : idée proposée à Luc le 12 décembre (« va y. lâche toi »), réglée par ses choix : le passage éclair. Un
// personnage de l'équipe monte le temps d'une seule intervention, les deux animateurs au micro : trois voix. Clé
// payante seulement (sa voix se demande à part), une fois par émission au plus, tous les personnages.
const test = require('node:test');
const assert = require('node:assert/strict');
const { loadPanel, loadBackground } = require('./helpers');

const J = (x) => JSON.parse(JSON.stringify(x));
const FLASH = 'gemini-3.8-flash-tts';
const LITE = 'gemini-3.8-flash-lite-tts';
const wav = (n) => {
  const b = Buffer.alloc(44 + n * 2);
  b.write('RIFF', 0); b.writeUInt32LE(36 + n * 2, 4); b.write('WAVE', 8); b.write('fmt ', 12); b.writeUInt32LE(16, 16);
  b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22); b.writeUInt32LE(24000, 24); b.writeUInt32LE(48000, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34);
  b.write('data', 36); b.writeUInt32LE(n * 2, 40);
  return b.toString('base64');
};
const TEXT = 'A: On respire un peu.\\nB: Tu respires, moi je bosse.\\nC: Je passe juste prendre mon carnet.\\nC: Bonne émission !\\nA: Allez, la suite.\\nB: Et quelle suite.';
// Une émission de l'équipe livrée avec ses personnages, une clé Claude (payante), le duo, trois titres déjà passés.
const STUDIO = "var __asked = []; var __pays = []; var __down = {}; var __logs = []; var __wav = '" + wav(2400) + "'; var __text = '" + TEXT + "';" +
  "claude = async (action, payload) => { if (action === 'announce') { __pays.push(payload); return __text; }" +
  " if (action === 'gemini-tts') { __asked.push({ model: payload.model, speakers: payload.turns.map((t) => t.speaker).join(''), voiceA: payload.voiceA, voiceB: payload.voiceB, style: payload.turns[0].style }); if (__down[payload.model]) throw new Error(__down[payload.model]); return { b64: __wav, cle: '' }; } return {}; };" +
  "factsFor = async () => ({ text: '', src: '' }); genreFacts = async () => null; weatherLine = async () => ''; dlog = (a, b, c) => __logs.push([b, c]); toast = () => {}; store = () => {};" +
  "Object.assign(settings, teamPack('jefflaeti').settings, { team: 'jefflaeti', radio: true, programme: false, claudeAnnounce: true, radioFreq: 'every', rhythm: 'regulier', guestFreq: 0, hostPicks: 0, loreLevel: 0," +
  " voiceEngine: 'gemini', duo: true, micDistance: 'off', geminiModel: '" + FLASH + "', aiPower: 'normal', chat: 'off', uiLang: 'fr', castGuests: true });" +
  "hasKey = true; hasClaude = true; hasGemini = true; hasGemini1 = true; hasGemini2 = false; airJournal = []; learn.guests = {};" +
  "var __t = (k) => ({ key: 'k' + k, title: 'Titre ' + k, artist: 'Artiste ' + k, energy: 3 });" +
  "var __s = { id: 's1', sel: clone(DEFAULT_SEL), queue: [], played: [__t(1), __t(2), __t(3)], lastLines: [], startedAt: Date.now(), transitions: 3 };" +
  "var __rnd = Math.random; Math.random = () => 0;";

test('les répliques « C: » ne sont lues que pendant un passage éclair', () => {
  const p = loadPanel();
  const t = 'A: Salut.\nC: Je passe.\nB: Reste !';
  assert.deepEqual(J(p.run('parseTurns(' + JSON.stringify(t) + ', true, true)')).map((x) => x.speaker), ['A', 'C', 'B']);
  // Sans passage éclair, une ligne « C: » reste collée à la réplique d'avant, comme avant.
  assert.deepEqual(J(p.run('parseTurns(' + JSON.stringify(t) + ', true)')).map((x) => x.speaker), ['A', 'B']);
});

test('qui peut passer en coup de vent, et quand', () => {
  const p = loadPanel();
  p.run(STUDIO);
  const pick = () => J(p.run("flashPick(__s, 'interlude', {})"));
  const f = pick();
  assert.ok(f, 'tout est réuni : un passage');
  const names = J(p.run('teamCast().map((c) => c.name)'));
  assert.ok(names.includes(f.name));
  assert.ok(f.fiche && f.role && f.voice, 'sa fiche, son rôle et sa voix');
  assert.match(f.direction, /a guest visiting the studio, not a radio presenter/);
  assert.ok(![J(p.run('geminiVoices()')).a, J(p.run('geminiVoices()')).b].includes(f.voice), 'une voix à lui, pas celle d’un animateur');
  // Tous les personnages : celui qui n'est pas encore venu dans l'émission passe d'abord.
  p.run('__s.castSeen = teamCast().filter((c) => c.name !== ' + JSON.stringify(names[names.length - 1]) + ').map((c) => c.key);');
  assert.equal(pick().name, names[names.length - 1]);
  p.run('__s.castSeen = [];');
  // Jamais : déjà fait dans l'émission, un invité en visite, une dédicace ou un jeu, une annonce sur la musique,
  // trop tôt, le hasard contre lui.
  const no = (setup, undo, why) => { p.run(setup); assert.equal(pick(), null, why); p.run(undo); };
  no("__s.flashDone = 'x';", 'delete __s.flashDone;', 'une fois par émission');
  no('__s.guest = { phase: "passage" };', '__s.guest = null;', 'pas pendant une visite');
  no('__s.played = [__t(1)];', '__s.played = [__t(1), __t(2), __t(3)];', 'après les premiers titres');
  no('Math.random = () => 0.5;', 'Math.random = () => 0;', 'une chance sur quatre');
  assert.equal(J(p.run("flashPick(__s, 'talkover', {})")), null, 'pas sur l’intro d’un titre');
  assert.equal(J(p.run("flashPick(__s, 'interlude', { dedic: true })")), null);
  assert.equal(J(p.run("flashPick(__s, 'interlude', { game: true })")), null);
  // Clé payante seulement : la gratuite seule ne suffit pas ; la payante Gemini, si.
  no('hasClaude = false;', 'hasClaude = true;', 'clé gratuite seule');
  assert.equal(p.run('(hasClaude = false, hasGemini2 = true, !!flashPick(__s, "interlude", {}))'), true, 'Gemini avec facturation');
  p.run('hasClaude = true; hasGemini2 = false;');
  // Le duo, les voix Gemini, les personnages à l'antenne.
  no('settings.duo = false;', 'settings.duo = true;', 'sans duo');
  no("settings.voiceEngine = 'browser';", "settings.voiceEngine = 'gemini';", 'sans voix Gemini');
  no('settings.castGuests = false;', 'settings.castGuests = true;', 'personnages coupés');
  no('settings.cast = [];', "settings.cast = teamPack('jefflaeti').settings.cast;", 'sans personnages');
});

test('la consigne : C au milieu, à sa façon, d’après sa fiche, et des mots en plus', async () => {
  const bg = loadBackground();
  const ask = async (flash) => {
    await bg.run('__calls.length = 0; writeAnnouncement(' + JSON.stringify({ kind: 'interlude', host: 'Alex', cohost: 'Sam', duo: true, turns: 4, next: 'Titre B de Y', flash }) + ')');
    return bg.__calls[0].body.messages[0].content;
  };
  const words = (t) => Number(t.match(/Écris 4 répliques, (\d+) mots au plus/)[1]);
  const plain = await ask(null);
  assert.doesNotMatch(plain, /PASSAGE ÉCLAIR|« C: »/);
  const f = await ask({ name: 'Nina', gender: 'femme', role: 'la voisine de palier', fiche: 'Nina, retraitée, garde les clés de tout le monde.', place: 'Un phare, la théière sur la console.' });
  assert.match(f, /chaque ligne commence par « A: » ou « B: » \(ou « C: » pour Nina, voir PASSAGE ÉCLAIR\)\./);
  assert.match(f, /PASSAGE ÉCLAIR : pendant cette intervention, Nina \(la voisine de palier\) passe en coup de vent dans votre lieu \(Un phare, la théière sur la console\.\), alors que A et B sont tous les deux au micro\. C = Nina, une femme\./);
  assert.match(f, /au milieu de l'échange, jamais en premier ni en dernier ; elles s'ajoutent aux 4 répliques d'A et B/);
  assert.match(f, /Fiche de Nina : Nina, retraitée, garde les clés de tout le monde\./);
  assert.match(f, /ne la fais jamais révéler ce qu'elle garde pour elle/);
  assert.equal(words(f), words(plain) + 30);
  // Sans lieu : au studio.
  assert.match(await ask({ name: 'Paul', gender: 'homme', role: 'le livreur', fiche: 'Paul.' }), /Paul \(le livreur\) passe en coup de vent au studio[^]*C = Paul, un homme\./);
});

test('à l’antenne : trois morceaux de voix, celle du personnage à part ; une seule fois par émission', async () => {
  const p = loadPanel();
  p.run(STUDIO);
  const ann = await p.run("prepareAnnouncement(__s, 'interlude', __t(3), __t(4), Date.now() + 6e4)");
  const pay = J(p.run('__pays[0]'));
  assert.ok(pay.flash && pay.flash.name, 'le personnage part avec la demande');
  assert.equal(pay.flash.place, J(p.run('stationPlaceText()')), 'avec le lieu de l’équipe');
  assert.ok(pay.turns >= 4);
  const a = J(p.run('__asked'));
  const gv = J(p.run('geminiVoices()'));
  assert.deepEqual(a.map((x) => x.speakers), ['AB', 'A', 'AB'], 'le duo, le personnage (ses deux répliques, réunies), le duo');
  assert.deepEqual(a.map((x) => x.model), [FLASH, FLASH, FLASH]);
  assert.deepEqual([a[0].voiceA, a[0].voiceB, a[2].voiceA, a[2].voiceB], [gv.a, gv.b, gv.a, gv.b]);
  assert.equal(a[1].voiceA, a[1].voiceB, 'une seule voix pour lui');
  assert.ok(![gv.a, gv.b].includes(a[1].voiceA));
  assert.match(a[1].style, /a guest visiting the studio/, 'sa propre direction de voix');
  assert.doesNotMatch(a[0].style, /a guest visiting the studio/);
  assert.ok(ann.audio);
  assert.match(ann.info, /Gemini en passage éclair, 3 morceaux \(/);
  assert.match(ann.text, /Je passe juste prendre mon carnet\./);
  assert.doesNotMatch(ann.text, /C:/, 'l’étiquette n’est jamais lue');
  assert.equal(p.run('__s.flashDone'), pay.flash && J(p.run('teamCast().find((c) => c.name === ' + JSON.stringify(pay.flash.name) + ').key')));
  // L'intervention suivante : plus de passage éclair dans cette émission.
  p.run('__asked = []; __text = "A: Et on continue.\\nB: On continue.";');
  await p.run("prepareAnnouncement(__s, 'interlude', __t(4), __t(5), Date.now() + 6e4)");
  assert.equal(J(p.run('__pays[1]')).flash, null);
  assert.deepEqual(J(p.run('__asked')).map((x) => x.speakers), ['AB']);
});

test('Flash TTS en échec : tout en Flash-Lite, une voix par demande ; l’IA sans réplique pour lui : un dialogue normal', async () => {
  const p = loadPanel();
  p.run(STUDIO);
  p.run("__down = { '" + FLASH + "': 'Flash TTS surchargé' };");
  const ann = await p.run("prepareAnnouncement(__s, 'interlude', __t(3), __t(4), Date.now() + 6e4)");
  const a = J(p.run('__asked'));
  const lite = a.filter((x) => x.model === LITE);
  assert.deepEqual(lite.map((x) => x.speakers), ['A', 'A', 'A', 'A', 'A'], 'A, B, le personnage, A, B');
  const gv = J(p.run('geminiVoices()'));
  assert.deepEqual(lite.map((x) => x.voiceA).filter((v, i) => i !== 2), [gv.a, gv.b, gv.a, gv.b]);
  assert.ok(![gv.a, gv.b].includes(lite[2].voiceA), 'le personnage garde sa voix');
  assert.ok(ann.audio);
  assert.match(ann.info, /Gemini en passage éclair, 5 morceaux \(Flash-Lite\)/);
  // 2.77.6 : surchargé, Flash TTS n'est remplacé que pour cette fois.
  assert.equal(p.run('flashUp()'), true);
  // L'IA n'a pas écrit de « C: » : rien n'est consommé, la voix est celle d'un dialogue ordinaire.
  const q = loadPanel();
  q.run(STUDIO);
  q.run('__text = "A: On respire.\\nB: Pas longtemps.";');
  await q.run("prepareAnnouncement(__s, 'interlude', __t(3), __t(4), Date.now() + 6e4)");
  assert.ok(J(q.run('__pays[0]')).flash);
  assert.equal(q.run('__s.flashDone'), undefined);
  assert.deepEqual(J(q.run('__asked')).map((x) => x.speakers), ['AB']);
  assert.ok(J(q.run('__logs')).some((l) => /passage éclair prévu, mais l’IA n’a pas écrit de réplique/.test(l[0])));
});
