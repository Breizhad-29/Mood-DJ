'use strict';
// 2.69.3 : d'après le journal de Luc du 10 décembre (22 h 21). Au duel, l'animatrice a posé la question, donné la réponse
// et s'est donné le point : Flash-Lite TTS fait parfois dire les répliques d'un animateur avec la voix de l'autre, dans un
// dialogue. Choix de Luc : les dialogues passent par Flash TTS, en une demande, même avec Flash-Lite choisi ; sans lui,
// Flash-Lite TTS réplique par réplique, une seule voix par demande. Les annonces à une voix gardent le modèle choisi.
const test = require('node:test');
const assert = require('node:assert/strict');
const { loadPanel } = require('./helpers');

const J = (x) => JSON.parse(JSON.stringify(x));
const FLASH = 'gemini-3.8-flash-tts';
const LITE = 'gemini-3.8-flash-lite-tts';
// Un WAV 24 kHz mono 16 bits de n échantillons.
const wav = (n) => {
  const b = Buffer.alloc(44 + n * 2);
  b.write('RIFF', 0); b.writeUInt32LE(36 + n * 2, 4); b.write('WAVE', 8); b.write('fmt ', 12); b.writeUInt32LE(16, 16);
  b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22); b.writeUInt32LE(24000, 24); b.writeUInt32LE(48000, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34);
  b.write('data', 36); b.writeUInt32LE(n * 2, 40);
  return b.toString('base64');
};
const STUDIO = "var __asked = []; var __down = {}; var __logs = []; var __toasts = []; var __wav = '" + wav(2400) + "';" +
  "claude = async (action, payload) => { if (action === 'announce') return settings.duo ? 'A: Bonsoir, on lance la suite.\\nB: Et quelle suite !\\nA: Allez !' : 'Bonsoir, on lance la suite, et quelle suite !';" +
  " if (action === 'gemini-tts') { __asked.push(J0(payload)); if (__down[payload.model]) throw new Error(__down[payload.model]); return { b64: __wav, cle: 'payante' }; } return {}; };" +
  "var J0 = (p) => ({ model: p.model, speakers: p.turns.map((t) => t.speaker).join(''), voiceA: p.voiceA, voiceB: p.voiceB });" +
  "factsFor = async () => ({ text: '', src: '' }); genreFacts = async () => null; weatherLine = async () => ''; dlog = (a, b, c) => __logs.push([b, c]); toast = (m) => __toasts.push(isRaw(m) ? m.raw : String(m));" +
  "Object.assign(settings, { radio: true, programme: false, claudeAnnounce: true, radioFreq: 'every', rhythm: 'regulier', guestFreq: 0, hostPicks: 0, loreLevel: 0, voiceEngine: 'gemini', duo: true, micDistance: 'off', hostName: 'Alex', cohostName: 'Sam', geminiModel: '" + LITE + "', uiLang: 'fr' });" +
  "hasKey = true; hasGemini = true; hasGemini1 = true; airJournal = []; store = () => {};" +
  "var __t = (k) => ({ key: 'k' + k, title: 'Titre ' + k, artist: 'Artiste ' + k, energy: 3 });" +
  "var __s = { id: 's1', sel: clone(DEFAULT_SEL), queue: [], played: [], lastLines: [], startedAt: Date.now(), transitions: 3 };";
const asked = (p) => J(p.run('__asked'));

test('Flash-Lite choisi : un dialogue passe quand même par Flash TTS, en une demande ; une voix seule reste sur Flash-Lite', async () => {
  const p = loadPanel();
  p.run(STUDIO);
  assert.equal(p.run('isDialog([{ speaker: "A" }, { speaker: "B" }])'), true);
  assert.equal(p.run('isDialog([{ speaker: "A" }, { speaker: "A" }])'), false);
  assert.equal(p.run('isDialog([{ speaker: "B" }])'), false);
  const ann = await p.run("prepareAnnouncement(__s, 'interlude', __t(1), __t(2), Date.now() + 6e4)");
  assert.ok(ann.audio);
  assert.deepEqual(asked(p).map((x) => x.model), [FLASH], 'une seule demande, à Flash TTS');
  assert.equal(asked(p)[0].speakers, 'ABA', 'le dialogue entier');
  assert.match(ann.info, /Gemini en duo \(/);
  // Le choix des Réglages ne change pas.
  assert.equal(p.run('settings.geminiModel'), LITE);
  // Une annonce à une voix : Flash-Lite, comme choisi.
  p.run('settings.duo = false; __asked = [];');
  await p.run("prepareAnnouncement(__s, 'interlude', __t(2), __t(3), Date.now() + 6e4)");
  assert.deepEqual(asked(p).map((x) => x.model), [LITE]);
});

test('Flash TTS en échec : Flash-Lite réplique par réplique, une voix par demande, puis l’audio assemblé', async () => {
  const p = loadPanel();
  p.run(STUDIO);
  // Sa limite du jour, par exemple (elle se compte par modèle : Flash-Lite a la sienne).
  p.run("__down = { '" + FLASH + "': 'La clé Gemini gratuite a atteint sa limite du jour : elle se recharge sous 24 heures.' };");
  const ann = await p.run("prepareAnnouncement(__s, 'interlude', __t(1), __t(2), Date.now() + 6e4)");
  const a = asked(p);
  assert.deepEqual(a.map((x) => x.model), [FLASH, LITE, LITE, LITE]);
  // Chaque demande à Flash-Lite : une seule voix (les répliques en « A », avec la voix de celui qui parle).
  const gv = J(p.run('geminiVoices()'));
  assert.deepEqual(a.slice(1).map((x) => x.speakers), ['A', 'A', 'A']);
  assert.deepEqual(a.slice(1).map((x) => x.voiceA), [gv.a, gv.b, gv.a], 'Alex, Sam, Alex : chacun sa voix');
  assert.ok(ann.audio, 'les trois répliques assemblées');
  assert.match(ann.info, /Gemini Flash-Lite en duo, 3 morceaux un par un \(/);
  assert.equal(ann.segs, null, 'même place au micro : pas de morceaux à placer');
  // La bascule : Flash TTS laissé de côté trente minutes.
  assert.equal(p.run('flashUp()'), false);
  assert.ok(J(p.run('__logs')).some((l) => l[0] === 'voix : Flash TTS ne répond pas, bascule sur Flash-Lite TTS'));
  // Le dialogue suivant : directement Flash-Lite réplique par réplique.
  p.run('__asked = [];');
  await p.run("prepareAnnouncement(__s, 'interlude', __t(2), __t(3), Date.now() + 6e4)");
  assert.deepEqual(asked(p).map((x) => x.model), [LITE, LITE, LITE]);
  // Trente minutes plus tard : Flash TTS réessayé.
  p.run("flashDownUntil = Date.now() - 1; __down = {}; __asked = [];");
  await p.run("prepareAnnouncement(__s, 'interlude', __t(3), __t(4), Date.now() + 6e4)");
  assert.deepEqual(asked(p).map((x) => x.model), [FLASH]);
});

test('une clé refusée : pas de bascule (Flash-Lite n’y changerait rien) ; Flash-Lite sans réponse : la pause', async () => {
  const p = loadPanel();
  p.run(STUDIO);
  p.run("__down = { '" + FLASH + "': 'Clé Gemini payante refusée (code 400).' };");
  let ann = await p.run("prepareAnnouncement(__s, 'interlude', __t(1), __t(2), Date.now() + 6e4)");
  assert.deepEqual(asked(p).map((x) => x.model), [FLASH]);
  assert.equal(ann.audio, null);
  assert.equal(p.run('flashUp()'), true);
  // Les deux sans réponse : la voix de l'ordinateur, Gemini en pause.
  p.run("__asked = []; __down = { '" + FLASH + "': 'délai dépassé', '" + LITE + "': 'délai dépassé' };");
  ann = await p.run("prepareAnnouncement(__s, 'interlude', __t(2), __t(3), Date.now() + 6e4)");
  assert.equal(ann.audio, null);
  assert.equal(asked(p)[0].model, FLASH);
  assert.ok(asked(p).length <= 3, 'Flash, puis deux répliques au plus à la fois');
  assert.equal(p.run('geminiPaused()'), true);
});

test('réplique par réplique : les répliques qui se suivent du même animateur ensemble, la place au micro gardée', async () => {
  const p = loadPanel();
  p.run(STUDIO);
  const runs = J(p.run("speakerRuns([{ speaker: 'A', text: '1' }, { speaker: 'A', text: '2' }, { speaker: 'B', text: '3' }, { speaker: 'A', text: '4' }])"));
  assert.deepEqual(runs.map((r) => r.turns.map((t) => t.text).join('')), ['12', '3', '4']);
  // Trois morceaux : deux de loin puis un près ; les deux de loin ne font qu'une place (la page en garde six au plus).
  const r = await p.run("ttsLineByLine([{ turns: [{ speaker: 'A', text: 'x' }], mic: 'loin' }, { turns: [{ speaker: 'B', text: 'y', cut: true }], mic: 'loin' }," +
    " { turns: [{ speaker: 'A', text: 'z' }], mic: 'pres' }], 'Puck', 'Kore', '" + LITE + "', 60000)");
  assert.deepEqual(J(r.segs).map((x) => x.mic), ['loin', 'pres']);
  // 0,1 s par morceau, 0,08 s avant la réplique qui coupe la parole, 0,28 s sinon.
  assert.deepEqual(J(r.segs), [{ at: 0, dur: 0.28, mic: 'loin' }, { at: 0.56, dur: 0.1, mic: 'pres' }]);
  assert.deepEqual(asked(p).map((x) => x.voiceA), ['Puck', 'Kore', 'Puck']);
  // Une seule place : pas de morceaux, la place pour toute la voix.
  const one = await p.run("ttsLineByLine([{ turns: [{ speaker: 'A', text: 'x' }], mic: 'pres' }, { turns: [{ speaker: 'B', text: 'y' }], mic: 'pres' }], 'Puck', 'Kore', '" + LITE + "', 60000)");
  assert.equal(one.segs, null);
  assert.equal(one.mic, 'pres');
  // Le temps donné vaut pour l'ensemble : épuisé, pas de nouvelle demande.
  p.run('__asked = [];');
  await assert.rejects(p.run("ttsLineByLine([{ turns: [{ speaker: 'A', text: 'x' }], mic: 'pres' }], 'Puck', 'Kore', '" + LITE + "', 0)"), /délai dépassé/);
  assert.equal(asked(p).length, 0);
});

test('distance au micro dans un dialogue, sans Flash TTS : les morceaux de chaque place coupés par animateur', async () => {
  const p = loadPanel();
  p.run(STUDIO);
  p.run("flashDownUntil = Date.now() + 6e5; settings.micDistance = 'varie';" +
    "micRuns = (st) => [{ turns: st.slice(0, 2), mic: 'loin' }, { turns: st.slice(2), mic: 'normal' }];");
  const ann = await p.run("prepareAnnouncement(__s, 'interlude', __t(1), __t(2), Date.now() + 6e4)");
  assert.deepEqual(asked(p).map((x) => x.speakers), ['A', 'A', 'A']);
  assert.deepEqual(asked(p).map((x) => x.model), [LITE, LITE, LITE]);
  assert.deepEqual(J(ann.segs).map((x) => x.mic), ['loin', 'normal']);
});

test('le test du duo dans les Réglages : comme à l’antenne', async () => {
  const p = loadPanel();
  p.run(STUDIO + "call = async () => ({ ok: true });");
  await p.run("testGeminiVoice('duo')");
  assert.deepEqual(asked(p).map((x) => x.model), [FLASH]);
  p.run("__asked = []; flashDownUntil = Date.now() + 6e5;");
  await p.run("testGeminiVoice('duo')");
  assert.deepEqual(asked(p).map((x) => x.model), [LITE, LITE, LITE]);
  assert.ok(J(p.run('__toasts')).some((t) => /Duo .*Flash-Lite TTS\./.test(t)));
  // Une seule voix : le modèle choisi.
  p.run('__asked = [];');
  await p.run("testGeminiVoice('A')");
  assert.deepEqual(asked(p).map((x) => x.model), [LITE]);
});
