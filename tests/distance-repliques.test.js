'use strict';
// 2.55.2 : la distance au micro réplique par réplique. Mood DJ décide avant l'écriture qui bouge (une arrivée, une
// remarque lancée de loin, un départ, l'arrivée ou le départ d'un invité) ; l'IA écrit pour ce déplacement ; une
// seule réplique à distance par intervention, pas deux dans les 20 minutes ; en ton Sobre, aucune mise en scène.
// Dans un dialogue, la voix est demandée en morceaux et assemblée : la page règle la distance de chaque morceau.
const test = require('node:test');
const assert = require('node:assert/strict');
const { loadPanel } = require('./helpers');

const J = (x) => JSON.parse(JSON.stringify(x));
const seq = (...v) => '(() => { const a = ' + JSON.stringify(v) + '; let i = 0; return () => a[i++ % a.length]; })()';

function panel() {
  const p = loadPanel();
  p.run("Object.assign(settings, { voiceEngine: 'gemini', micDistance: 'auto' }); hasGemini = true; hasKey = true; dlog = () => {};");
  return p;
}

test('le plan : un invité à chaque arrivée et à chaque départ, sinon une intervention sur quatre en duo, jamais en Sobre ni dans les 20 minutes', () => {
  const p = panel();
  const plan = (kind, emo, o, rnd, s) => J(p.run('micPlanFor(' + (s || '{}') + ', ' + JSON.stringify(kind) + ', ' + JSON.stringify(emo) + ', ' + JSON.stringify(o) + ', ' + rnd + ')'));
  const duo = { duo: true };
  // Interlude en duo : une chance sur quatre, puis la position (arrivée, de loin, départ), puis qui bouge.
  assert.deepEqual(plan('interlude', 'expressif', duo, seq(0.1, 0.5, 0.7)), { cue: 'loin', who: 'B' });
  assert.deepEqual(plan('interlude', 'expressif', duo, seq(0.1, 0.2, 0.2)), { cue: 'entree', who: 'A' });
  assert.deepEqual(plan('talkover', 'dechaine', duo, seq(0.1, 0.9, 0.9)), { cue: 'sortie', who: 'B' });
  assert.equal(plan('interlude', 'expressif', duo, seq(0.3)), null);
  // Seul au micro : une sur huit, une arrivée ou un départ (pas de réplique de loin d'un seul tenant).
  assert.deepEqual(plan('talkover', 'expressif', {}, seq(0.05, 0.6)), { cue: 'sortie', who: 'A' });
  assert.equal(plan('talkover', 'expressif', {}, seq(0.2)), null);
  // L'ouverture : une arrivée au micro, une fois sur quatre, pour celui qui ouvre.
  assert.deepEqual(plan('intro', 'expressif', { duo: true, opener: 'B' }, seq(0.1)), { cue: 'entree', who: 'B' });
  // Invité (2.77.5, Luc : « déjà équipé et installé au micro ») : toujours, même pendant la pause et sans tirage.
  const resting = '{ micLast: Date.now() - 60000 }';
  assert.deepEqual(plan('interlude', 'expressif', { duo: true, gTalks: true, gPhase: 'arrivee' }, seq(0.99), resting), { cue: 'entree', who: 'B', guest: true });
  assert.deepEqual(plan('interlude', 'expressif', { duo: true, gTalks: true, gPhase: 'depart' }, seq(0.99), resting), { cue: 'sortie', who: 'B', guest: true });
  assert.equal(plan('interlude', 'expressif', { duo: true, gTalks: true, gPhase: 'passage' }, seq(0.01)), null);
  // Pause de 20 minutes, ton Sobre, outro, distance coupée, sans voix Gemini : rien.
  assert.equal(plan('interlude', 'expressif', duo, seq(0.01), resting), null);
  assert.deepEqual(plan('interlude', 'expressif', duo, seq(0.01, 0.5, 0.1), '{ micLast: Date.now() - 21 * 60000 }'), { cue: 'loin', who: 'A' });
  assert.equal(plan('interlude', 'sobre', duo, seq(0.01)), null);
  assert.equal(plan('interlude', 'sobre', { duo: true, gTalks: true, gPhase: 'arrivee' }, seq(0.01)), null);
  assert.equal(plan('outro', 'expressif', duo, seq(0.01)), null);
  p.run("settings.micDistance = 'off';");
  assert.equal(plan('interlude', 'expressif', duo, seq(0.01)), null);
  p.run("settings.micDistance = 'auto'; hasGemini = false;");
  assert.equal(plan('interlude', 'expressif', duo, seq(0.01)), null);
});

test('après l’écriture : une seule réplique à distance, celle du plan, posée par Mood DJ si l’IA l’a oubliée', () => {
  const p = panel();
  const apply = (turns, plan, freeOk) => J(p.run('(() => { const t = ' + JSON.stringify(turns) + '; const r = applyMicPlan(t, ' + JSON.stringify(plan) + ', ' + !!freeOk + '); return { r, e: t.map((x) => x.emotion || "") }; })()'));
  const T = (sp, e) => ({ speaker: sp, text: 'x', emotion: e || '' });
  // L'IA a oublié l'arrivée de B : sa première réplique la reçoit, son ton gardé.
  let x = apply([T('A'), T('B', 'mock outrage'), T('A'), T('B')], { cue: 'entree', who: 'B' });
  assert.deepEqual(x.r, { staged: 1, cue: 'entree' });
  assert.deepEqual(x.e, ['', 'coming up to the mic, mock outrage', '', '']);
  // L'IA l'a mise : gardée ; une autre position ailleurs est retirée, le ton reste.
  x = apply([T('A', 'away from the mic, laughing'), T('B', 'coming up to the mic'), T('A')], { cue: 'entree', who: 'B' });
  assert.deepEqual(x.r, { staged: 1, cue: 'entree' });
  assert.deepEqual(x.e, ['laughing', 'coming up to the mic', '']);
  // Un départ ne se pose que sur la dernière réplique de l'intervention.
  x = apply([T('A'), T('B'), T('A')], { cue: 'sortie', who: 'A' });
  assert.deepEqual(x.r, { staged: 2, cue: 'sortie' });
  assert.equal(x.e[2], 'walking away from the mic');
  x = apply([T('A'), T('B')], { cue: 'sortie', who: 'A' });
  assert.deepEqual(x.r, { staged: -1, cue: '' });
  // Sans plan : la réplique de l'IA gardée seulement si c'est permis (hors pause, pas en Sobre), et une seule.
  x = apply([T('A', 'away from the mic'), T('B', 'walking away from the mic')], null, true);
  assert.deepEqual(x.r, { staged: 0, cue: 'loin' });
  assert.deepEqual(x.e, ['away from the mic', '']);
  x = apply([T('A', 'away from the mic'), T('B', 'close to the mic')], null, false);
  assert.deepEqual(x.r, { staged: -1, cue: '' });
  assert.deepEqual(x.e, ['', 'close to the mic'], 'une confidence près du micro reste permise');
  // Seul au micro : la réplique unique.
  x = apply([T('A', 'very excited')], { cue: 'entree', who: 'A' });
  assert.equal(x.e[0], 'coming up to the mic, very excited');
});

test('2.77.5 : un invité qui part salue en s’éloignant, même si l’animateur finit seul ; un passage éclair entre de loin', () => {
  const p = panel();
  const T = (sp, e) => ({ speaker: sp, text: 'x', emotion: e || '', style: 'style ' + sp });
  const x = J(p.run('(() => { const t = ' + JSON.stringify([T('A'), T('B', 'warm'), T('A')]) + "; const r = applyMicPlan(t, { cue: 'sortie', who: 'B', guest: true }, false); return { r, e: t.map((y) => y.emotion) }; })()"));
  assert.deepEqual(x, { r: { staged: 1, cue: 'sortie' }, e: ['', 'walking away from the mic, warm', ''] });
  // Passage éclair : la première réplique de C arrive, les suivantes sont à leur place.
  const f = J(p.run('(() => { const t = ' + JSON.stringify([T('A'), T('C'), T('B'), T('C')]) + "; applyMicPlan(t, { cue: 'entree', who: 'C', guest: true }, false); return flashPieces(t, { A: 'Despina', B: 'Charon', C: 'Leda' }, false).map((x) => [x.turns.map((y) => y.speaker).join(''), x.mic || 'normal']); })()"));
  assert.deepEqual(f, [['A', 'normal'], ['C', 'entree'], ['B', 'normal'], ['C', 'normal']]);
  assert.deepEqual(J(p.run("micMerge([{ at: 0, dur: 1 }, { at: 1.2, dur: 1 }, { at: 2.4, dur: 1 }], [{}, { mic: 'normal' }, { mic: 'entree' }])")), [{ at: 0, dur: 2.2, mic: 'normal' }, { at: 2.4, dur: 1, mic: 'entree' }]);
});

test('les morceaux de voix : la réplique à distance seule, une voix seule demandée avec la bonne voix', () => {
  const p = panel();
  const T = (sp, e) => ({ speaker: sp, text: sp + ' parle', emotion: e || '', style: 'style ' + sp });
  const runs = J(p.run('micRuns(' + JSON.stringify([T('A'), T('B', 'away from the mic'), T('A'), T('B')]) + ", 'pres')"));
  assert.deepEqual(runs.map((r) => [r.turns.map((t) => t.speaker).join(''), r.mic]), [['A', 'pres'], ['B', 'loin'], ['AB', 'pres']]);
  assert.deepEqual(J(p.run('micRuns(' + JSON.stringify([T('A', 'coming up to the mic'), T('B')]) + ", 'normal')")).map((r) => r.mic), ['entree', 'normal']);
  assert.equal(p.run('micRuns(' + JSON.stringify([T('A'), T('B', 'close to the mic')]) + ", 'normal')"), null);
  // Le morceau de B seul : demandé comme une voix seule (speaker A), avec la voix de B.
  const one = J(p.run('ttsRun(' + JSON.stringify([T('B', 'away from the mic')]) + ", 'Achird', 'Despina')"));
  assert.deepEqual([one.turns[0].speaker, one.voiceA, one.style], ['A', 'Despina', 'style B']);
  const two = J(p.run('ttsRun(' + JSON.stringify([T('A'), T('B')]) + ", 'Achird', 'Despina')"));
  assert.deepEqual([two.turns.map((t) => t.speaker).join(''), two.voiceA, two.voiceB], ['AB', 'Achird', 'Despina']);
});

// Un WAV 24 kHz mono 16 bits de n échantillons, valeur v.
const wav = (n, v) => {
  const b = Buffer.alloc(44 + n * 2);
  b.write('RIFF', 0); b.writeUInt32LE(36 + n * 2, 4); b.write('WAVE', 8); b.write('fmt ', 12); b.writeUInt32LE(16, 16);
  b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22); b.writeUInt32LE(24000, 24); b.writeUInt32LE(48000, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34);
  b.write('data', 36); b.writeUInt32LE(n * 2, 40);
  for (let i = 0; i < n; i++) b.writeInt16LE(v, 44 + i * 2);
  return b.toString('base64');
};

test('l’assemblage : un seul WAV, un silence entre les morceaux, et où commence chacun', () => {
  const p = panel();
  p.run('var __w = joinWavs([b64ToBuffer(' + JSON.stringify(wav(2400, 1000)) + '), b64ToBuffer(' + JSON.stringify(wav(4800, -1000)) + ')], [0.28]);');
  assert.deepEqual(J(p.run('__w.segs')), [{ at: 0, dur: 0.1 }, { at: 0.38, dur: 0.2 }]);
  assert.equal(Math.round(p.run('wavSeconds(__w.buf)') * 1000), 580);
  // Le silence est bien au milieu, les morceaux intacts autour.
  const s = J(p.run('(() => { const d = new DataView(__w.buf); return [d.getInt16(44, true), d.getInt16(44 + 2400 * 2 - 2, true), d.getInt16(44 + 2400 * 2 + 100, true), d.getInt16(44 + (2400 + 6720) * 2, true)]; })()'));
  assert.deepEqual(s, [1000, 1000, 0, -1000]);
  // Du PCM brut (sans en-tête) est compris comme du 24 kHz mono ; des formats différents ne s'assemblent pas.
  p.run('var __raw = new ArrayBuffer(4800); var __j2 = joinWavs([__raw, __raw], [0]);');
  assert.deepEqual(J(p.run('__j2.segs')), [{ at: 0, dur: 0.1 }, { at: 0.1, dur: 0.1 }]);
  p.run('var __b = b64ToBuffer(' + JSON.stringify(wav(100, 1)) + '); new DataView(__b).setUint32(24, 44100, true);');
  assert.equal(p.run('joinWavs([__b, b64ToBuffer(' + JSON.stringify(wav(100, 1)) + ')], [0])'), null);
});

const STUB = "var __tts = []; var __rpc = []; var __replies = []; var __pay = null; claude = async (action, payload) => {" +
  " if (action === 'gemini-tts') { __tts.push(JSON.parse(JSON.stringify(payload))); return { b64: __wav(2400 * payload.turns.length) }; }" +
  " if (action === 'announce') { __pay = JSON.parse(JSON.stringify(payload)); return __replies.shift() || 'A: Bonsoir.\\nB: Bonsoir.'; } return {}; };" +
  "factsFor = async () => ({ text: 'Le titre a été écrit en une nuit.', src: 'wiki' }); genreFacts = async () => ({ title: 'Rock', text: 'Le rock.' }); weatherLine = async () => '';" +
  "speak = async () => {}; call = async (m, ...a) => { __rpc.push([m, a.slice(1)]); return { ok: true }; }; callSafe = async () => ({ ok: true }); store = () => {}; toldCache = {}; airJournal = []; wikiCache = {}; airLog = { gag: '', chat: [], topics: {} };" +
  "Object.assign(settings, { radio: true, programme: false, claudeAnnounce: true, radioFreq: 'every', rhythm: 'regulier', guestFreq: 0, hostPicks: 0, loreLevel: 0, duo: true, hostName: 'Jeff', cohostName: 'Laeti', emotion: 'expressif', voiceSound: 'fm', sfx: false });" +
  "settings.talkMix = { titres: 0, anecdotes: 0, discussions: 0, jeux: 0, bavardage: 100 };" +
  "var __t = (k) => ({ key: 'k' + k, title: 'Titre ' + k, artist: 'Artiste ' + k, energy: 3 });" +
  // Pas de plan tiré au hasard dans ces essais : la réplique de loin vient du texte.
  "micPlanFor = () => null;" +
  "var __s = { id: 's1', sel: clone(DEFAULT_SEL), queue: [], played: [], lastLines: [], startedAt: Date.now(), transitions: 3 };";

test('à l’antenne : la réplique de loin en morceau séparé, la page règle chaque morceau, puis la pause de 20 minutes', async () => {
  const p = panel();
  // Le faux Gemini rend du PCM brut (sans en-tête) : 0,1 s par réplique.
  p.run('var __wav = (n) => btoa(String.fromCharCode(...new Uint8Array(n * 2)));');
  p.run(STUB);
  p.run("__replies.push('A: Alors, ce titre, on en parle ?\\nB: {away from the mic, laughing} Je suis encore à la console, je vous entends !\\nA: Reviens au micro, on t\\'entend à peine !\\nB: Voilà, je suis là. On lance la suite.');");
  const ann = await p.run("prepareAnnouncement(__s, 'interlude', __t(1), __t(2), Date.now() + 6e4, {})");
  assert.equal(p.run('__pay.duo'), true);
  // Trois morceaux : avant, la réplique de loin (B seule, avec la voix de B), après.
  const tts = J(p.run('__tts'));
  assert.equal(tts.length, 3);
  assert.deepEqual(tts.map((x) => x.turns.length), [1, 1, 2]);
  assert.equal(tts[1].turns[0].speaker, 'A');
  assert.equal(tts[1].voiceA, tts[2].voiceB, 'la voix de B');
  assert.match(tts[1].turns[0].style, /Microphone placement for this line: distant, far-field/);
  assert.equal(ann.micStaged, true);
  assert.deepEqual(J(ann.segs).map((x) => x.mic.replace('pres', 'normal')), ['normal', 'loin', 'normal']);
  assert.deepEqual(J(ann.segs).map((x) => x.at), [0, 0.38, 0.76]);
  assert.match(ann.info, /3 morceaux/);
  // La page reçoit les morceaux ; la pause de 20 minutes commence quand l'intervention passe.
  assert.equal(p.run('__s.micLast'), undefined);
  await p.run('sayIt')(ann);
  const play = J(p.run("__rpc.filter((r) => r[0] === 'playVoice')"))[0][1][0];
  assert.equal(play.sound, 'fm');
  assert.deepEqual(play.segs.map((x) => x.mic.replace('pres', 'normal')), ['normal', 'loin', 'normal']);
  assert.ok(Date.now() - p.run('__s.micLast') < 5000);
  // Pendant la pause, une réplique de loin écrite par l'IA d'elle-même est rendue au micro : une seule voix.
  p.run("__tts = []; __replies.push('A: Encore un titre.\\nB: {away from the mic} Je reviens !\\nA: Vas-y.');");
  const ann2 = await p.run("prepareAnnouncement(__s, 'interlude', __t(2), __t(3), Date.now() + 6e4, {})");
  assert.equal(J(p.run('__tts')).length, 1);
  assert.equal(ann2.segs, null);
  assert.equal(ann2.micStaged, false);
  assert.doesNotMatch(J(p.run('__tts'))[0].turns[1].style, /Microphone placement/);
});

test('à l’antenne : si un morceau échoue, la voix d’un seul tenant', async () => {
  const p = panel();
  p.run('var __wav = (n) => btoa(String.fromCharCode(...new Uint8Array(n * 2)));');
  p.run(STUB);
  p.run("var __n = 0; var __claude = claude; claude = async (a, pl) => { if (a === 'gemini-tts' && pl.turns.length === 1 && ++__n === 2) throw new Error('quota'); return __claude(a, pl); };");
  p.run("__replies.push('A: On en parle ?\\nB: {away from the mic} De loin !\\nA: Reviens.');");
  const ann = await p.run("prepareAnnouncement(__s, 'interlude', __t(1), __t(2), Date.now() + 6e4, {})");
  assert.equal(ann.segs, null);
  assert.ok(ann.audio && ann.audio.byteLength > 0);
  // Les deux premiers morceaux demandés, puis la voix entière.
  assert.equal(J(p.run('__tts')).slice(-1)[0].turns.length, 3);
});
