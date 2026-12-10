'use strict';
// 2.69.2 : d'après le journal de Luc du 9 décembre (23 h 41). La clé gratuite était à sa limite du jour pour Flash TTS, et
// avec la clé payante Flash TTS ne répondait plus (demandes coupées à 45 s), alors que Flash-Lite TTS répondait. Demande
// de Luc : que la bascule se fasse si Flash TTS ne répond pas. Flash TTS a 22 s ; sans réponse, ou surchargé (503), Mood DJ
// passe sur Flash-Lite TTS pendant trente minutes et refait tout de suite la même demande. Les limites de la clé gratuite
// se comptent par modèle. 2.69.3 : ces essais sont faits avec un seul animateur (les dialogues : duos-flash.test.js).
const test = require('node:test');
const assert = require('node:assert/strict');
const { loadPanel, loadBackground } = require('./helpers');

const J = (x) => JSON.parse(JSON.stringify(x));
const STUDIO = "var __asked = []; var __down = { 'gemini-3.8-flash-tts': 'délai dépassé' }; var __logs = []; var __toasts = [];" +
  "claude = async (action, payload) => { if (action === 'announce') return settings.duo ? 'A: Bonsoir, on lance la suite.\\nB: Et quelle suite !' : 'Bonsoir, on lance la suite, et quelle suite !'; if (action === 'gemini-tts') { __asked.push(payload.model); if (__down[payload.model]) throw new Error(__down[payload.model]); return { b64: 'QUJD', cle: 'payante' }; } return {}; };" +
  "factsFor = async () => ({ text: '', src: '' }); genreFacts = async () => null; weatherLine = async () => ''; dlog = (a, b, c) => __logs.push([b, c]); toast = (m) => __toasts.push(isRaw(m) ? m.raw : String(m));" +
  "Object.assign(settings, { radio: true, programme: false, claudeAnnounce: true, radioFreq: 'every', rhythm: 'regulier', guestFreq: 0, hostPicks: 0, loreLevel: 0, voiceEngine: 'gemini', duo: false, micDistance: 'off', hostName: 'Alex', cohostName: 'Sam', geminiModel: 'gemini-3.8-flash-tts', uiLang: 'fr' });" +
  "hasKey = true; hasGemini = true; hasGemini1 = true; airJournal = []; store = () => {};" +
  "var __t = (k) => ({ key: 'k' + k, title: 'Titre ' + k, artist: 'Artiste ' + k, energy: 3 });" +
  "var __s = { id: 's1', sel: clone(DEFAULT_SEL), queue: [], played: [], lastLines: [], startedAt: Date.now(), transitions: 3 };";

test('Flash TTS sans réponse : la même voix refaite avec Flash-Lite TTS, puis Flash-Lite pendant trente minutes', async () => {
  const p = loadPanel();
  p.run(STUDIO);
  assert.equal(p.run('FLASH_WAIT'), 22000);
  assert.equal(p.run('FLASH_DOWN_MS'), 30 * 60000);
  assert.equal(p.run('voiceModel()'), 'gemini-3.8-flash-tts');
  const ann = await p.run("prepareAnnouncement(__s, 'interlude', __t(1), __t(2), Date.now() + 6e4)");
  assert.deepEqual(J(p.run('__asked')), ['gemini-3.8-flash-tts', 'gemini-3.8-flash-lite-tts']);
  assert.ok(ann.audio, 'la voix est là, avec Flash-Lite');
  assert.match(ann.info, /Gemini Flash-Lite \(/);
  assert.equal(p.run('voiceModel()'), 'gemini-3.8-flash-lite-tts');
  assert.equal(p.run('geminiPaused()'), false, 'pas de pause : Flash-Lite répond');
  assert.ok(J(p.run('__logs')).some((l) => l[0] === 'voix : Flash TTS ne répond pas, bascule sur Flash-Lite TTS'));
  assert.match(J(p.run('__toasts')).join('\n'), /Flash TTS ne répond pas\. Mood DJ passe sur Flash-Lite TTS jusqu’à \d\d:\d\d, puis réessaiera\./);
  // Les voix suivantes : directement Flash-Lite.
  await p.run("prepareAnnouncement(__s, 'interlude', __t(2), __t(3), Date.now() + 6e4)");
  assert.deepEqual(J(p.run('__asked')).slice(2), ['gemini-3.8-flash-lite-tts']);
  // Trente minutes plus tard, Flash TTS est réessayé ; le choix des Réglages n'a pas changé.
  assert.equal(p.run('settings.geminiModel'), 'gemini-3.8-flash-tts');
  p.run("flashDownUntil = Date.now() - 1; __down = {};");
  await p.run("prepareAnnouncement(__s, 'interlude', __t(3), __t(4), Date.now() + 6e4)");
  assert.equal(J(p.run('__asked')).pop(), 'gemini-3.8-flash-tts');
});

test('la bascule : aussi pour une surcharge (503) ; pas pour une erreur ordinaire ; pause si Flash-Lite ne répond pas non plus', async () => {
  const p = loadPanel();
  p.run(STUDIO);
  assert.equal(p.run("flashStalled(new Error('Gemini : This model is currently experiencing high demand. Please try again later. (code 503).'))"), true);
  assert.equal(p.run("flashStalled(new Error('Gemini ne répond pas (45 s)'))"), true);
  assert.equal(p.run("flashStalled(new Error('Clé Gemini payante refusée (code 400).'))"), false);
  // Une clé refusée : pas de bascule (Flash-Lite n'y changerait rien).
  p.run("__down = { 'gemini-3.8-flash-tts': 'Clé Gemini payante refusée (code 400).' };");
  await p.run("prepareAnnouncement(__s, 'interlude', __t(1), __t(2), Date.now() + 6e4)");
  assert.deepEqual(J(p.run('__asked')), ['gemini-3.8-flash-tts']);
  assert.equal(p.run('voiceModel()'), 'gemini-3.8-flash-tts');
  // Les deux sans réponse : la voix de l'ordinateur, et Gemini en pause cinq minutes.
  p.run("__asked = []; __down = { 'gemini-3.8-flash-tts': 'délai dépassé', 'gemini-3.8-flash-lite-tts': 'délai dépassé' };");
  const ann = await p.run("prepareAnnouncement(__s, 'interlude', __t(2), __t(3), Date.now() + 6e4)");
  assert.deepEqual(J(p.run('__asked')), ['gemini-3.8-flash-tts', 'gemini-3.8-flash-lite-tts']);
  assert.equal(ann.audio, null);
  assert.equal(p.run('geminiPaused()'), true);
  // Flash-Lite choisi dans les Réglages : pas de bascule, ni de Flash TTS.
  const q = loadPanel();
  q.run(STUDIO + "settings.geminiModel = 'gemini-3.8-flash-lite-tts'; __down = {};");
  await q.run("prepareAnnouncement(__s, 'interlude', __t(1), __t(2), Date.now() + 6e4)");
  assert.deepEqual(J(q.run('__asked')), ['gemini-3.8-flash-lite-tts']);
});

test('l’intro : la bascule seulement s’il reste le temps', async () => {
  const p = loadPanel();
  p.run(STUDIO + '__s.voiceBy = Date.now() + 15000;');
  // Flash TTS échoue tout de suite (503) : il reste le temps, Flash-Lite est essayé.
  p.run("__down = { 'gemini-3.8-flash-tts': 'Gemini : high demand (code 503).' };");
  const ann = await p.run("prepareAnnouncement(__s, 'intro', null, __t(1), Date.now())");
  assert.deepEqual(J(p.run('__asked')), ['gemini-3.8-flash-tts', 'gemini-3.8-flash-lite-tts']);
  assert.ok(ann.audio);
});

test('arrière-plan : le modèle de la demande, et la limite de la clé gratuite comptée par modèle', async () => {
  const bodies = [];
  const bg = loadBackground({ fetch: async (url, opts) => {
    const body = JSON.parse(opts.body);
    const key = opts.headers['x-goog-api-key'];
    bodies.push([key, body.model]);
    if (key === 'gratuite' && body.model === 'gemini-3.8-flash-tts') return { ok: false, status: 429, json: async () => ({ error: { message: 'Quota exceeded per day', details: [] } }) };
    return { ok: true, status: 200, json: async () => ({ steps: [{ type: 'model_output', content: [{ type: 'audio', data: 'QUJD' }] }] }) };
  } });
  bg.store.geminiKey = 'gratuite';
  bg.store.geminiKey2 = 'payante';
  bg.store.settings = { geminiModel: 'gemini-3.8-flash-tts' };
  const a = await bg.run("speakGemini({ turns: [{ speaker: 'A', text: 'Bonsoir.' }] })");
  assert.equal(a.cle, 'payante (relais)');
  assert.equal(a.model, 'gemini-3.8-flash-tts');
  // Flash-Lite : la clé gratuite sert encore (sa limite du jour avec Flash TTS ne compte pas pour lui).
  const b = await bg.run("speakGemini({ turns: [{ speaker: 'A', text: 'Bonsoir.' }], model: 'gemini-3.8-flash-lite-tts' })");
  assert.equal(b.cle, 'gratuite');
  assert.equal(b.model, 'gemini-3.8-flash-lite-tts');
  // Flash TTS : la clé gratuite se repose, la payante directement.
  const c = await bg.run("speakGemini({ turns: [{ speaker: 'A', text: 'Bonsoir.' }] })");
  assert.equal(c.cle, 'payante (relais)');
  assert.deepEqual(bodies.map((x) => x.join(' ')), ['gratuite gemini-3.8-flash-tts', 'payante gemini-3.8-flash-tts', 'gratuite gemini-3.8-flash-lite-tts', 'payante gemini-3.8-flash-tts']);
  // Un modèle inconnu dans la demande : celui des Réglages.
  assert.equal(bg.run("ttsModelOf({ model: 'autre' }, { geminiModel: 'gemini-3.8-flash-lite-tts' })"), 'gemini-3.8-flash-lite-tts');
  // Les textes gardent leur repos d'avant.
  assert.equal(bg.run('freeKeyRestUntil'), 0);
});
