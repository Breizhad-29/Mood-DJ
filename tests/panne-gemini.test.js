'use strict';
// 2.69.1 : d'après le journal de Luc du 9 décembre. À 23 h 05, la voix Gemini a cessé de répondre, sans erreur : chaque
// intervention attendait 25 à 40 s avant la voix de l'ordinateur, trois demandes sont restées ouvertes 6 à 9 minutes,
// et l'intro sautait (27 s de texte, puis 40 s d'attente, sur 60 s). Une demande sans réponse est coupée à 45 s ; après
// un délai dépassé, Gemini est en pause cinq minutes (choix de Luc) ; l'intro tient dans ses 60 s ; des morceaux sans
// réponse ne déclenchent plus une seconde demande.
const test = require('node:test');
const assert = require('node:assert/strict');
const { loadPanel, loadBackground } = require('./helpers');

const J = (x) => JSON.parse(JSON.stringify(x));

test('arrière-plan : une demande de voix sans réponse est coupée à 45 s', async () => {
  let aborted = false;
  const bg = loadBackground({ fetch: (url, opts) => new Promise((res, rej) => opts.signal.addEventListener('abort', () => { aborted = true; rej(new Error('The operation was aborted.')); })) });
  assert.equal(bg.run('GEMINI_TTS_ABORT_MS'), 45000);
  // Le délai de 45 s, raccourci pour le test.
  bg.run('var __realST = setTimeout; setTimeout = (fn, ms) => __realST(fn, ms >= 45000 ? 5 : ms);');
  const err = await bg.run("speakGeminiWith('cle', { turns: [{ speaker: 'A', text: 'Bonsoir.' }] }, {})").then(() => null, (e) => e);
  assert.ok(aborted, 'la demande est bien coupée');
  assert.match(err.message, /^Gemini ne répond pas \(45 s\)$/);
  assert.equal(err.timeout, true);
  // Une réponse normale passe comme avant.
  const ok = loadBackground({ fetch: async () => ({ ok: true, status: 200, json: async () => ({ steps: [{ type: 'model_output', content: [{ type: 'audio', data: 'QUJD' }] }] }) }) });
  assert.equal((await ok.run("speakGeminiWith('cle', { turns: [{ speaker: 'A', text: 'Bonsoir.' }] }, {})")).b64, 'QUJD');
});

const STUDIO = "var __tts = 0; var __ttsFail = null; var __logs = [];" +
  "claude = async (action, payload) => { if (action === 'announce') return settings.duo ? 'A: Bonsoir, on lance la suite.\\nB: Et quelle suite !' : 'Bonsoir, on lance la suite, et quelle suite !'; if (action === 'gemini-tts') { __tts++; if (__ttsFail) throw new Error(__ttsFail); return { b64: 'QUJD' }; } return {}; };" +
  "factsFor = async () => ({ text: '', src: '' }); genreFacts = async () => null; weatherLine = async () => ''; dlog = (a, b, c) => __logs.push(b); toast = () => {};" +
  "Object.assign(settings, { radio: true, programme: false, claudeAnnounce: true, radioFreq: 'every', rhythm: 'regulier', guestFreq: 0, hostPicks: 0, loreLevel: 0, voiceEngine: 'gemini', duo: false, micDistance: 'off', hostName: 'Alex', cohostName: 'Sam' });" +
  "hasKey = true; hasGemini = true; hasGemini1 = true; airJournal = []; store = () => {};" +
  "var __t = (k) => ({ key: 'k' + k, title: 'Titre ' + k, artist: 'Artiste ' + k, energy: 3 });" +
  "var __s = { id: 's1', sel: clone(DEFAULT_SEL), queue: [], played: [], lastLines: [], startedAt: Date.now(), transitions: 3 };";

test('un délai dépassé met Gemini en pause cinq minutes : la voix de l’ordinateur, sans attendre', async () => {
  const p = loadPanel();
  p.run(STUDIO);
  assert.equal(p.run('GEMINI_PAUSE_MS'), 5 * 60000);
  assert.equal(p.run("geminiTimedOut(new Error('délai dépassé'))"), true);
  assert.equal(p.run("geminiTimedOut(new Error('Gemini ne répond pas (45 s)'))"), true);
  assert.equal(p.run("geminiTimedOut(new Error('Trop de demandes à Gemini en une minute (code 429).'))"), false);
  // Une erreur ordinaire (quota) : pas de pause.
  p.run("__ttsFail = 'Trop de demandes à Gemini en une minute (code 429).';");
  let ann = await p.run("prepareAnnouncement(__s, 'interlude', __t(1), __t(2), Date.now() + 6e4)");
  assert.equal(p.run('geminiPaused()'), false);
  assert.equal(p.run('__tts'), 1);
  // Un délai dépassé : la voix de l'ordinateur, et Gemini en pause.
  p.run("__ttsFail = 'délai dépassé';");
  ann = await p.run("prepareAnnouncement(__s, 'interlude', __t(2), __t(3), Date.now() + 6e4)");
  assert.equal(ann.audio, null);
  assert.match(ann.info, /voix de l'ordinateur \(Gemini : délai dépassé\)/);
  assert.equal(p.run('geminiPaused()'), true);
  assert.ok(J(p.run('__logs')).includes('voix Gemini en pause 5 minutes'));
  // Pendant la pause : aucune demande à Gemini.
  p.run('__ttsFail = null;');
  const before = p.run('__tts');
  ann = await p.run("prepareAnnouncement(__s, 'interlude', __t(3), __t(4), Date.now() + 6e4)");
  assert.equal(p.run('__tts'), before);
  assert.equal(ann.audio, null);
  assert.match(ann.info, /voix de l'ordinateur \(Gemini en pause après un délai dépassé, jusqu’à \d\d:\d\d\)/);
  // La pause finie, Gemini est réessayé.
  p.run('geminiPauseUntil = Date.now() - 1;');
  ann = await p.run("prepareAnnouncement(__s, 'interlude', __t(4), __t(5), Date.now() + 6e4)");
  assert.equal(p.run('__tts'), before + 1);
  assert.ok(ann.audio);
});

test('l’intro tient dans ses 60 s : plus le temps d’attendre Gemini, la voix de l’ordinateur', async () => {
  const p = loadPanel();
  p.run(STUDIO);
  assert.equal(p.run('INTRO_WAIT - INTRO_VOICE_MARGIN'), 57000);
  p.run('__s.voiceBy = Date.now() + 5000;');
  const ann = await p.run("prepareAnnouncement(__s, 'intro', null, __t(1), Date.now())");
  assert.equal(p.run('__tts'), 0);
  assert.equal(ann.audio, null);
  assert.match(ann.info, /voix de l'ordinateur \(pas le temps d’attendre Gemini\)/);
  assert.equal(p.run('geminiPaused()'), false, 'pas une panne : pas de pause');
  // Assez de temps : Gemini, comme avant.
  p.run('__s.voiceBy = Date.now() + 40000;');
  const ok = await p.run("prepareAnnouncement(__s, 'intro', null, __t(2), Date.now())");
  assert.equal(p.run('__tts'), 1);
  assert.ok(ok.audio);
});

test('des morceaux sans réponse : pas de seconde demande, la voix de l’ordinateur', async () => {
  const p = loadPanel();
  p.run(STUDIO);
  // La distance au micro réglée pour qu'une réplique de loin demande la voix en morceaux.
  // 2.69.3 : un dialogue (les annonces à une voix n'ont pas de morceaux).
  p.run("settings.duo = true; settings.micDistance = 'varie'; micRuns = () => [{ turns: [{ speaker: 'A', text: 'x' }], mic: 'loin' }, { turns: [{ speaker: 'B', text: 'y' }], mic: 'normal' }]; __ttsFail = 'délai dépassé';");
  const ann = await p.run("prepareAnnouncement(__s, 'interlude', __t(1), __t(2), Date.now() + 6e4)");
  assert.equal(ann.audio, null);
  // 2.69.2 : les deux morceaux avec Flash TTS, puis les deux avec Flash-Lite TTS ; jamais de demande entière ensuite.
  assert.equal(p.run('__tts'), 4, 'deux morceaux par modèle, et pas de demande entière');
  assert.ok(!J(p.run('__logs')).includes('voix en morceaux impossible : voix d’un seul tenant'));
  assert.equal(p.run('geminiPaused()'), true);
});
