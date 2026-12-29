'use strict';
// 2.77.2 (Luc, 17 décembre : « si une des clés payantes est périmée, est-ce que quelque chose l'indique dans
// l'extension ? »). L'état de chaque clé d'IA est gardé (empreinte de la clé, jamais la clé), une clé refusée est mise
// de côté, chaque clé Gemini se teste à part, et le panneau le montre.
const test = require('node:test');
const assert = require('node:assert/strict');
const { loadBackground, loadPanel } = require('./helpers');

const J = (x) => JSON.parse(JSON.stringify(x));
const reply = (status, body) => ({ ok: status >= 200 && status < 300, status, json: async () => body });
const CREDIT = 'Your credit balance is too low to access the Anthropic API. Please go to Plans & Billing to upgrade or purchase credits.';

test('clé Claude refusée : gardée, plus réessayée, et le test la remet en service', async () => {
  let calls = 0;
  let answer = reply(401, { error: { message: 'invalid x-api-key' } });
  const bg = loadBackground({ apiKey: 'sk-vieille', fakeText: false, fetch: async () => { calls++; return answer; } });
  await assert.rejects(bg.run('callClaude({ max_tokens: 10, messages: [] })'),
    (e) => /^Clé Claude refusée : Claude ne reconnaît plus cette clé .*Remplace-la dans Réglages › IA et clés\.$/.test(e.message));
  assert.equal(bg.store.keyHealth.apiKey.state, 'refused');
  assert.equal(bg.store.keyHealth.apiKey.print, bg.run('keyPrint("sk-vieille")'));
  assert.ok(!JSON.stringify(bg.store.keyHealth).includes('sk-vieille'), 'jamais la clé elle-même');
  // Mise de côté : plus aucune demande avec elle.
  await assert.rejects(bg.run('callClaude({ max_tokens: 10, messages: [] })'), /Clé Claude refusée/);
  assert.equal(calls, 1);
  // Le test passe outre ; la clé remarche : elle est notée vérifiée.
  answer = reply(200, { model: 'claude-haiku-5-5', content: [{ type: 'text', text: 'OK' }], usage: {} });
  await bg.run('testKey()');
  assert.equal(calls, 2);
  assert.equal(bg.store.keyHealth.apiKey.state, 'ok');
  assert.ok(bg.store.keyHealth.apiKey.checked > 0);
  // Une autre clé repart à zéro.
  assert.equal(await bg.run('keyHealthOf("apiKey", "sk-neuve")'), null);
});

test('crédits Claude épuisés : dit en français, réessayé à chaque demande, et les textes passent à Gemini', async () => {
  let calls = 0;
  const bg = loadBackground({ apiKey: 'sk-a', fakeText: false, fetch: async () => { calls++; return reply(400, { error: { type: 'invalid_request_error', message: CREDIT } }); } });
  await assert.rejects(bg.run('callClaude({ max_tokens: 10, messages: [] })'),
    (e) => e.message === 'Crédits Claude épuisés : recharge le compte sur console.anthropic.com (Plans & Billing), ou laisse Gemini écrire les textes.');
  assert.equal(bg.store.keyHealth.apiKey.state, 'credits');
  await assert.rejects(bg.run('callClaude({ max_tokens: 10, messages: [] })'));
  assert.equal(calls, 2, 'un compte rechargé doit pouvoir remarcher : pas mis de côté');
  // Une clé refusée relaie vers Gemini sans attendre (callText essaie Claude, puis Gemini).
  bg.store.keyHealth.apiKey = { print: bg.run('keyPrint("sk-a")'), state: 'refused', why: 'x', at: 1, checked: 0 };
  bg.run('healthMem = null; callGeminiText = async () => ({ content: [{ type: "text", text: "Bonsoir" }] });');
  bg.store.geminiKey = 'g';
  const data = await bg.run('callText({ max_tokens: 10, messages: [] })');
  assert.equal(calls, 2);
  assert.match(data.relay, /^claude indisponible \(Clé Claude refusée/);
});

test('clé Gemini payante refusée : le message ne promet plus qu’elle reviendra, et elle n’est plus essayée', async () => {
  const bg = loadBackground();
  bg.store.geminiKey = 'gratuite';
  bg.store.geminiKey2 = 'payante';
  bg.run(`var __tried = []; var __err = (status, msg) => { try { geminiHttpError({ status }, { error: { message: msg } }, 'voix'); } catch (e) { return e; } };
    var __fail = { gratuite: Object.assign(new Error('Limite du jour'), { limit: 'jour' }), payante: __err(400, 'API key expired. Please renew the API key.') };
    var __go = () => withGeminiKeys(async (key) => { __tried.push(key); if (__fail[key]) throw __fail[key]; return { fait: key }; }, 'gemini-3.8-flash-tts');`);
  await assert.rejects(bg.run('__go()'), (e) => {
    assert.match(e.message, /^Les deux clés Gemini sont à sec\. La gratuite a atteint sa limite du jour \(elle se recharge sous 24 heures\)\. La payante : Clé Gemini payante refusée : elle a expiré/);
    assert.match(e.message, /Les voix Gemini reviendront avec la gratuite ; la payante, elle, est à remplacer dans Réglages › IA et clés\.$/);
    assert.doesNotMatch(e.message, /reviendront toutes seules/);
    return true;
  });
  assert.equal(bg.store.keyHealth.geminiKey2.state, 'refused');
  assert.equal(bg.store.keyHealth.geminiKey2.why, 'elle a expiré');
  // Mise de côté : la gratuite seule, même au repos ; à sa limite, le message dit que la payante ne relaie plus.
  bg.run('__tried = []; healthMem = null;');
  await assert.rejects(bg.run('__go()'), (e) => e.message === 'La clé Gemini gratuite a atteint sa limite du jour : elle se recharge sous 24 heures. La clé payante, refusée par Google, ne prend plus le relais : elle est à remplacer dans Réglages › IA et clés.');
  assert.deepEqual(J(bg.run('__tried')), ['gratuite']);
  // La gratuite remarche : la voix passe, sans la payante.
  bg.run('__tried = []; delete __fail.gratuite;');
  assert.equal((await bg.run('__go()')).fait, 'gratuite');
  // Les deux refusées : aucune demande, un message clair.
  bg.store.keyHealth.geminiKey = { print: bg.run('keyPrint("gratuite")'), state: 'refused', why: 'x', at: 1 };
  bg.run('__tried = []; healthMem = null;');
  await assert.rejects(bg.run('__go()'), (e) => e.message === 'Clé Gemini gratuite et payante refusée par Google : elles sont à remplacer dans Réglages › IA et clés.');
  assert.deepEqual(J(bg.run('__tried')), []);
  // Une nouvelle clé payante collée repart à zéro.
  bg.store.geminiKey2 = 'neuve';
  bg.run('__tried = []; __fail = {};');
  assert.equal((await bg.run('__go()')).fait, 'neuve');
});

test('tester une clé Gemini à part, et le contrôle du jour (gratuit) pour chaque clé', async () => {
  const seen = [];
  let google = reply(200, { candidates: [{ content: { parts: [{ text: 'OK' }] } }] });
  const bg = loadBackground({
    fakeText: false,
    fetch: async (url, init) => {
      seen.push(String(url));
      if (/anthropic\.com\/v1\/models/.test(url)) return reply(401, { error: { message: 'invalid x-api-key' } });
      if (/googleapis\.com\/v1beta\/models\?pageSize=1/.test(url)) return reply(200, { models: [] });
      return google;
    }
  });
  bg.store.geminiKey = 'gratuite';
  bg.store.geminiKey2 = 'payante';
  bg.store.apiKey = 'sk-x';
  const r = await bg.run('testGeminiKey({ which: "geminiKey2" })');
  assert.equal(r.ok, true);
  assert.equal(bg.store.keyHealth.geminiKey2.state, 'ok');
  assert.ok(bg.store.keyHealth.geminiKey2.checked > 0);
  assert.equal(bg.store.keyHealth.geminiKey, undefined, 'seule la clé testée');
  // Refusée : notée, et l'erreur remonte au bouton.
  google = reply(400, { error: { message: 'API key not valid. Please pass a valid API key.' } });
  await assert.rejects(bg.run('testGeminiKey({ which: "geminiKey2" })'), /Clé Gemini refusée : Google ne la reconnaît pas/);
  assert.equal(bg.store.keyHealth.geminiKey2.state, 'refused');
  // Une limite atteinte prouve que la clé marche.
  google = reply(429, { error: { message: 'Quota exceeded per day', details: [] } });
  const lim = await bg.run('testGeminiKey({ which: "geminiKey" })');
  assert.equal(lim.limit, 'jour');
  assert.equal(bg.store.keyHealth.geminiKey.state, 'ok');
  // Contrôle du jour : la liste des modèles (rien n'est facturé), pour chaque clé.
  seen.length = 0;
  const out = J(await bg.run('checkKeys()'));
  assert.deepEqual(out, { apiKey: 'refused', geminiKey: 'ok', geminiKey2: 'ok' });
  assert.ok(seen.every((u) => /\/v1\/models\?limit=1|\/v1beta\/models\?pageSize=1/.test(u)), seen.join(' '));
  assert.equal(bg.store.keyHealth.apiKey.state, 'refused');
  assert.equal(bg.store.keyHealth.geminiKey2.state, 'ok', 'une clé remise en service par Google repart');
});

test('panneau : la ligne sous la clé, le bandeau, « Plus tard », et une payante refusée ne compte plus comme payante', () => {
  const p = loadPanel();
  p.run('uiIsEnglish = () => false;');
  p.run('hasGemini1 = true; hasGemini2 = true; hasGemini = true; hasClaude = false; noteKeyPrints({ geminiKey: "gratuite", geminiKey2: "payante" });');
  const pr = p.run('keyPrintOf("payante")');
  assert.equal(pr, loadBackground().run('keyPrint("payante")'), 'même empreinte que le service');
  assert.equal(p.run('paidKey()'), true);
  assert.equal(p.run('keyBannerOn()'), false);
  p.run('var __logs = []; dlog = (cat, msg, data) => __logs.push([cat, msg, data]);');
  p.run('keyHealthChanged({}, { geminiKey2: { print: ' + JSON.stringify(pr) + ', state: "refused", why: "elle a expiré", at: Date.now() - 3600000, checked: 0 } });');
  assert.deepEqual(J(p.run('__logs'))[0].slice(0, 2), ['cles', 'Clé Gemini payante : refusée']);
  assert.equal(p.run('paidKey()'), false);
  assert.equal(p.run('flashOn()'), false);
  assert.equal(p.run('guestPower()'), p.run('aiPower() === "max" ? "max" : "normal"'));
  assert.equal(p.run('keyBannerOn()'), true);
  // Le bandeau : la clé, la raison, ce que fait Mood DJ, et deux boutons.
  p.run('h = (tag, attrs, ...kids) => ({ tag, attrs, kids: kids.flat(9).filter((k) => k !== null && k !== undefined) }); icon = () => null;');
  const flat = (n) => (n == null ? '' : typeof n === 'string' ? n : typeof n.raw === 'string' ? n.raw : (n.kids || []).map(flat).join(' '));
  const banner = flat(p.run('keyBanner()'));
  assert.match(banner, /Clé Gemini payante refusée/);
  assert.match(banner, /Elle a expiré\./);
  assert.match(banner, /la clé gratuite continue seule et, à sa limite, la voix de l’ordinateur prend le relais/);
  assert.match(banner, /Ouvrir IA et clés/);
  assert.match(banner, /Plus tard/);
  // « Plus tard » : caché pour cette panne, jusqu'au lendemain.
  p.run('render = () => {}; settings.keyBannerLater = { sig: keyBannerSig(), until: Date.now() + 20 * 3600000 };');
  assert.equal(p.run('keyBannerOn()'), false);
  // Sous la clé : depuis quand, pourquoi, et l'effet.
  assert.match(flat(p.run('keyHealthLine("geminiKey2")')), /^Refusée depuis (aujourd’hui|hier) à .*Elle a expiré\..*Remplace-la, ou supprime-la\./);
  // Une nouvelle clé collée : plus rien.
  p.run('noteKeyPrints({ geminiKey2: "neuve" });');
  assert.equal(p.run('keyHealthLine("geminiKey2")'), null);
  assert.equal(p.run('paidKey()'), true);
  // Vérifiée : une simple ligne.
  p.run('keyHealth = { geminiKey: { print: ' + JSON.stringify(p.run('keyPrintOf("gratuite")')) + ', state: "ok", at: 1, checked: Date.now() } };');
  assert.match(flat(p.run('keyHealthLine("geminiKey")')), /^ ?Vérifiée aujourd’hui à /);
});

test('contrôle du jour au démarrage : une fois par jour, seulement s’il y a une clé', async () => {
  const p = loadPanel();
  p.run('var __asked = []; claude = async (action) => { __asked.push(action); return {}; }; setTimeout = (f) => f(); learn = {}; hasClaude = false; hasGemini = false;');
  p.run('checkKeysDaily()');
  assert.deepEqual(J(p.run('__asked')), []);
  p.run('hasGemini = true; checkKeysDaily(); checkKeysDaily();');
  assert.deepEqual(J(p.run('__asked')), ['checkkeys']);
  assert.equal(p.run('learn.keyCheckDay'), new Date().toDateString());
  const src = require('fs').readFileSync(require('path').join(__dirname, '..', 'mood-dj', 'content.js'), 'utf8');
  assert.match(src, /checkKeysDaily\(\)/);
});
