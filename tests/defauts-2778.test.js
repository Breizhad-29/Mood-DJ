// Mood DJ 2.77.9 : les quinze défauts trouvés à la relecture complète de la 2.77.8, un essai chacun, et les améliorations.
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { DIR, loadPanel, loadBackground, FAKE_DOM } = require('./helpers.js');

const J = (x) => JSON.parse(JSON.stringify(x === undefined ? null : x));
const src = (f) => fs.readFileSync(path.join(DIR, f), 'utf8');
// Le panneau sans page ni réseau : chaque titre est trouvé, les délais courts passent tout de suite, les longs
// (30 secondes et plus) sont notés dans __later.
const STUB = "var __toasts = []; toast = (m) => { __toasts.push(isRaw(m) ? m.raw : String(m)); }; render = () => {}; var __log = []; dlog = (c, m) => { __log.push(c + ' ' + m); };" +
  "var __stored = {}; store = (o) => { Object.assign(__stored, JSON.parse(JSON.stringify(o))); }; applySound = () => {}; var __later = [];" +
  "setTimeout = (f, ms) => { if ((ms || 0) <= 20000) Promise.resolve().then(() => f()); else __later.push([ms, f]); return 1; };" +
  "settings.uiLang = 'fr'; settings.radio = false; hasKey = false; showHistory = []; learn = { skips: {}, banned: {}, recent: [], disliked: {} }; bannedCache = null; bridgeReady = true;" +
  "var __rpc = []; call = async (...a) => { __rpc.push(a[0] + (a.length > 1 ? ' ' + JSON.stringify(a.slice(1)) : '')); return /^(search|browse)/.test(a[0]) ? [] : { ok: true }; }; callSafe = (...a) => call(...a);" +
  "var __n = 0; var __found = async () => ({ videoId: 'v' + (++__n), duration: 200, type: '' }); resolveTrack = __found;" +
  "var __amb = (x) => Object.assign(clone(DEFAULT_SEL), { source: 'all', style: 'rock', moment: 'route' }, x || {});" +
  "var s = null; var __go = async (snap) => { s = newSession(snap, {}); session = s; await prepareSource(s); s.status = 'playing'; await ensureQueue(); s.current = s.queue.shift(); await ensureQueue(); };";
const panel = (more) => { const p = loadPanel(); p.run(STUB + (more || '')); return p; };
const GIVEN = "['setInterceptNext [false]', 'fadeTo [1,0.5]', 'setRate [1]'].every((x) => __rpc.includes(x))";

test('1. émission remplacée par une autre qui ne démarre pas : le lecteur est rendu, le titre d’après n’est plus muet', async () => {
  const p = panel();
  await p.run('__go(__amb())');
  p.run('var old = s; __rpc = []; ps = { loggedIn: false };');
  await p.run("startSession(__amb({ source: 'likes' }), {})");
  assert.deepEqual(J(p.run('[old.status, old.endedReason, session !== old]')), ['ended', 'replaced', true]);
  assert.equal(p.run(GIVEN), true, J(p.run('__rpc')).join(' | '));
});

test('1. « Enregistrer en playlist » pendant une émission : la liste se prépare à part, l’émission continue', async () => {
  const p = panel('needMore = (x) => x.queue.length < 5;');
  await p.run('__go(__amb())');
  p.run('var old = s; __rpc = []; ps = { loggedIn: true };');
  await p.run("startSession(__amb({ mode: 'fixe', duration: '30' }), { saveOnly: true })");
  assert.deepEqual(J(p.run('[session === old, old.status, playlistJob]')), [true, 'playing', null]);
  assert.equal(p.run("__rpc.filter((x) => /^createPlaylist/.test(x)).length"), 1);
  assert.equal(p.run("__rpc.some((x) => /^(setInterceptNext|fadeTo|playVideo|loadVideo)/.test(x))"), false, 'le lecteur n’est pas touché');
  // Un deuxième clic pendant la préparation ne lance pas une deuxième liste.
  p.run("__toasts = []; playlistJob = {};");
  await p.run("startSession(__amb({ mode: 'fixe', duration: '30' }), { saveOnly: true })");
  assert.deepEqual(J(p.run('__toasts')), ['Une playlist se prépare déjà : un instant.']);
});

test('2. touche « Suivant » du clavier après une émission : elle rend la main à YouTube Music, sans toucher au volume', () => {
  const s = src('yt-bridge.js');
  const next = s.slice(s.indexOf("setActionHandler('nexttrack'"), s.indexOf("setActionHandler('nexttrack'") + 400);
  assert.match(next, /if \(!interceptNext\) \{ barButton\('next-button'\); return; \}/);
  assert.ok(next.indexOf('interceptNext') < next.indexOf('gain') || !next.includes('gain'));
});

test('3. coupure Internet : aucun titre rayé, et la file se remplit au retour de la connexion', async () => {
  const p = panel('resolveTrack = async () => undefined;');
  p.run("s = newSession(__amb(), {}); session = s; s.status = 'playing';");
  await p.run('ensureQueue()');
  assert.deepEqual(J(p.run('[s.failedKeys.size, s.usedKeys.size, s.queue.length, s.netFails]')), [0, 0, 0, 5]);
  assert.equal(p.run("__later.filter((x) => x[0] === NET_LATER_MS).length"), 1, 'un nouvel essai est prévu');
  p.run('resolveTrack = __found;');
  await p.run("__later.find((x) => x[0] === NET_LATER_MS)[1](); s.filling || Promise.resolve()");
  await new Promise((r) => setImmediate(r));
  assert.ok(p.run('s.queue.length') >= 1);
  assert.equal(p.run('s.netFails'), 0);
});

test('3. description et coupure Internet : l’émission garde sa description au lieu de passer au catalogue', async () => {
  const p = panel("hasKey = true; claude = async (a) => a === 'tracks' ? { focus: { artists: [], open: true, sum: 'x', style: '', era: '' }, tracks: Array.from({ length: 12 }, (_, i) => ({ artist: 'Nirvana' + i, title: 'T' + i, energy: 3, year: 1990, style: 'rock' })) } : {}; resolveTrack = async () => undefined;");
  p.run("s = newSession(__amb({ prompt: 'grunge' }), {}); session = s;");
  await p.run('prepareSource(s)');
  p.run("s.status = 'playing'");
  await p.run('ensureQueue()');
  assert.deepEqual(J(p.run('[s.source, s.failedKeys.size]')), ['claude', 0]);
  p.run('resolveTrack = __found; s.netFails = 0;');
  await p.run('ensureQueue()');
  assert.equal(p.run("s.queue.length > 0 && s.queue.every((t) => t.artist.startsWith('Nirvana'))"), true);
});

test('3. recherche ratée : jamais mise en cache comme « introuvable »', async () => {
  const p = loadPanel();
  p.run("dlog = () => {}; store = () => {}; cache = {}; var __k = 0; call = async () => { if (++__k === 2) throw new Error('réseau'); return []; };");
  assert.equal(await p.run("resolveTrack({ artist: 'Queen', title: 'Innuendo', key: C.keyOf('Queen', 'Innuendo') })"), undefined);
  assert.equal(p.run('Object.keys(cache).length'), 0);
});

test('4. époque « Actuel » : changer de style refait les nouveautés', async () => {
  const p = panel("call = async (m, a) => { if (m === 'searchPlaylists') return [{ browseId: 'PL' + a, title: 'Nouveautés ' + a, subtitle: 'YouTube Music' }]; if (m === 'browseTracks') return Array.from({ length: 40 }, (_, i) => ({ videoId: a + i, title: 'Titre ' + a + ' ' + i, artists: ['Artiste ' + a + i], duration: 200 })); return { ok: true }; };");
  await p.run("__go(__amb({ era: 'actuel', style: 'rock' }))");
  assert.equal(p.run('s.source'), 'live');
  p.run("sel = __amb({ era: 'actuel', style: 'jazz' })");
  assert.equal(p.run('!!pendingAmb(s).source'), true);
  p.run("sel = __amb({ era: 'actuel', style: 'rock', energy: 5 })");
  assert.equal(p.run('!!(pendingAmb(s) || {}).source'), false, 'une autre énergie ne refait pas tout');
});

test('5. « Annuler » une nouvelle description : la lecture de la première revient avec elle', async () => {
  const p = panel("hasKey = true; claude = async (a, pl) => { if (a !== 'tracks') return {}; const who = /ZZ/.test(pl.prompt) ? 'ZZ Top' : 'Nirvana'; return { focus: { artists: [who], open: true, sum: who, style: '', era: '' }, tracks: Array.from({ length: 12 }, (_, i) => ({ artist: who, title: 'T' + pl.prompt.length + '-' + i, energy: 3, year: 1980, style: 'rock' })) }; };");
  await p.run("__go(__amb({ prompt: 'spécial ZZ Top' }))");
  p.run("sel = __amb({ prompt: 'spécial Nirvana, grunge' })");
  await p.run('applyAmbiance(false)');
  await p.run('ensureQueue()');
  assert.deepEqual(J(p.run('s.focus.artists')), ['Nirvana']);
  p.run('undoAmbiance()');
  assert.deepEqual(J(p.run('[s.sel.prompt, s.focus.artists[0]]')), ['spécial ZZ Top', 'ZZ Top']);
});

test('6. clips vidéo : gardés avec une ambiance enregistrée et dans la grille, sans toucher au choix du panneau pour les anciennes', () => {
  const p = panel();
  p.run("sel = __amb({ clips: 'only' }); savedAmb = [{ name: 'Clips', sel: ambSnap(sel) }, { name: 'Ancienne', sel: ambSnap(sel) }]; delete savedAmb[1].sel.clips; sel = __amb({ clips: 'prefer' });");
  assert.equal(p.run("scheduleSnap({ amb: 'Clips' }).clips"), 'only');
  assert.equal(p.run("scheduleSnap({ amb: 'Ancienne' }).clips"), 'prefer');
  assert.equal(p.run("'clips' in ambLoad(savedAmb[1].sel)"), false);
  assert.equal(p.run('sameAmb(ambSnap(sel), savedAmb[1].sel)'), true, 'reconnue sans son choix de clips');
  assert.equal(p.run('sameAmb(ambSnap(sel), savedAmb[0].sel)'), false);
});

test('6. ambiance rappelée pendant une émission, seuls les clips changent : ils s’appliquent', async () => {
  const p = panel();
  await p.run('__go(__amb())');
  p.run("sel = clone(s.sel); savedAmb = [{ name: 'Clips', sel: Object.assign(clone(ambSnap(sel)), { clips: 'only' }) }]; loadAmbiance(savedAmb[0]);");
  assert.equal(p.run('clipMode(s.sel)'), 'only');
});

test('7. clé gratuite refusée pour paiement ou accès (402, 403) : la payante prend le relais, une heure', async () => {
  for (const st of [402, 403]) {
    const used = [];
    const bg = loadBackground({ fakeText: false, fetch: async (u, o) => {
      const k = o.headers['x-goog-api-key'];
      used.push(k);
      if (k === 'FREE') return { ok: false, status: st, json: async () => ({ error: { message: 'x' } }) };
      return { ok: true, status: 200, json: async () => ({ candidates: [{ content: { parts: [{ text: 'OK' }] } }] }) };
    } });
    bg.store.geminiKey = 'FREE';
    bg.store.geminiKey2 = 'PAID';
    const ask = () => bg.run("callGeminiText({ max_tokens: 5, messages: [{ role: 'user', content: 'x' }] })");
    assert.match((await ask()).cle, /^payante/, 'code ' + st);
    await ask();
    assert.deepEqual(used, ['FREE', 'PAID', 'PAID'], 'la gratuite se repose (' + st + ')');
  }
});

test('8. dédicaces et titres promis : gardés par « Annuler », les clips vidéo et « Regénérer la suite »', async () => {
  const p = panel();
  await p.run('__go(__amb())');
  p.run("s.queue[4].pick = { teased: true, host: 'A' }; var __prom = s.queue[4].title; sel = __amb({ style: 'jazz', sub: 'all' });");
  p.run('applyAmbiance(false)');
  await p.run('ensureQueue()');
  p.run('undoAmbiance()');
  await p.run('ensureQueue()');
  assert.equal(p.run('s.queue.some((t) => t.title === __prom)'), true, 'le titre promis');
  p.run("s.queue[4].dedic = { to: 'Maman', msg: 'x', done: false }; sel = clone(s.sel); sel.clips = 'prefer'; applyClipsNow();");
  assert.equal(p.run('s.queue.some((t) => t.dedic)'), true, 'la dédicace');
  p.run("s.queue.push({ key: 'z', title: 'Z', artist: 'Z', dedic: { done: false } }); cutTail(s);");
  assert.equal(p.run("s.queue.some((t) => t.key === 'z')"), true);
  assert.match(src('mdj-ui-onglets.js'), /cutTail\(s\)/);
});

test('9. double clic sur « Suivant » ou « Reprendre » : un seul zap, un seul titre', async () => {
  const p = panel();
  await p.run('__go(__amb())');
  p.run('var __adv = 0; advance = () => { __adv++; };');
  await p.run('Promise.all([skip(), skip()])');
  assert.deepEqual(J(p.run('[Object.values(learn.skips), __adv, s.skipping]')), [[1], 1, false]);

  const q = panel();
  await q.run('__go(__amb())');
  q.run("s.status = 'suspended'; s.queue.unshift(s.current); s.current = null; var __pl = []; playTrack = async (x, t) => { __pl.push(t.title); }; announceKind = () => null;");
  await q.run('Promise.all([resume(), resume()])');
  assert.equal(q.run('__pl.length'), 1);
});

test('10. plafond de demandes : « guestpick » et l’essai de la clé Gemini comptent aussi', () => {
  const bg = loadBackground({});
  assert.deepEqual(J(bg.run('[PAID_ACTIONS.guestpick, PAID_ACTIONS.testgeminikey]')), ['texte', 'texte']);
});

test('11. J’aime : une page vide de YouTube Music ne remplace pas la liste gardée', async () => {
  const p = panel("call = async () => []; ps = { loggedIn: true }; likes = { at: 1, items: [{ v: 'a', t: 'A', a: 'B' }] }; indexLikes();");
  await p.run('loadLikes(false)');
  assert.deepEqual(J(p.run('[likes.items.length, __stored.likes === undefined]')), [1, true]);
  await assert.rejects(async () => p.run('loadLikes(true)'), /liste vide/);
});

test('12. données abîmées : une ligne illisible n’empêche plus de charger le reste', async () => {
  const p = panel();
  const d = { settings: { hostName: 'Jeff', radio: true }, learnedCat: [null, ['Queen', 'Innuendo', 'rock', '', 4, 1991, '', 'v1']], sel: { style: 'jazz' }, learn: { banned: { x: 'X' }, skips: [] }, likes: { at: 3, items: [null, { v: 'a', t: 'A', a: 'B' }] }, hostTeams: 5, apiKey: 'k', savedAmbiances: [] };
  p.run('var __d = ' + JSON.stringify(d) + '; chrome = { storage: { local: { get: async () => __d, set: () => {}, remove: () => {} } } }; hasClaude = false;');
  await p.run('loadAll()');
  assert.deepEqual(J(p.run('[hasClaude, learn.banned, learned.length, likes.items.length, sel.style, settings.hostName]')), [true, { x: 'X' }, 1, 1, 'jazz', 'Jeff']);
});

test('13. catalogue de 20 000 découvertes : un ajout ne refait plus tout, et la liste reste bornée', () => {
  const p = panel();
  p.run("learned = Array.from({ length: LEARNED_MAX - 1 }, (_, i) => ['Artiste ' + (i % 4000), 'Chanson numéro ' + i, 'rock', 'classic', 3, 1990, 'j', 'vid' + i, '', 0]); mergeLearnedIntoCatalog(); var __all = CATALOG.length; var __full = 0; var __m = mergeLearnedIntoCatalog; mergeLearnedIntoCatalog = () => { __full++; __m(); };");
  const add = (n) => p.run("addLearned([{ artist: 'Nouveau " + n + "', title: 'Neuf " + n + "', style: 'rock', videoId: 'z" + n + "', key: C.keyOf('Nouveau " + n + "', 'Neuf " + n + "') }])");
  assert.equal(add(1), 1);
  assert.equal(add(1), 0, 'déjà connu');
  assert.deepEqual(J(p.run('[__full, CATALOG.length - __all, learned.length === LEARNED_MAX]')), [0, 1, true]);
  // Au-delà du maximum, les plus anciennes partent, et le catalogue est refait une fois.
  add(2);
  add(3);
  assert.deepEqual(J(p.run('[__full, learned.length <= LEARNED_MAX, learned[learned.length - 1][0], CATALOG.filter((t) => t.learned).length === learned.length]')), [1, true, 'Nouveau 3', true]);
});

test('14. réveil : l’auditeur garde la main sur le volume, et une émission arrêtée en route le rend', async () => {
  const make = async () => {
    const p = panel("var __tick = null; setInterval = (f) => { __tick = f; return 7; }; clearInterval = () => { __tick = null; }; ps = { volume: 80, muted: false };");
    await p.run('__go(__amb())');
    await p.run('wakeRamp(s)');
    return p;
  };
  const p = await make();
  p.run('ps.volume = s.wake.set; psAt = Date.now() + 5000; __rpc = []; __tick();');
  assert.equal(p.run("__rpc.filter((x) => /^setVolume/.test(x)).length"), 1, 'la montée avance');
  p.run('ps.volume = 55; psAt = Date.now() + 9000; __rpc = []; __tick();');
  assert.deepEqual(J(p.run('[__rpc.length, s.wake, __tick]')), [0, null, null]);
  const q = await make();
  const target = q.run('s.wake.target');
  q.run('__rpc = []; ps.volume = s.wake.set; psAt = Date.now() + 5000;');
  await q.run("endSession('stop', 0)");
  assert.equal(q.run("__rpc.includes('setVolume [" + target + "]')"), true);
});

test('15. IA muette : la demande est coupée et l’autre IA peut prendre le relais', async () => {
  const bg = loadBackground({ fakeText: false, fetch: (u, o) => new Promise((ok, no) => { o.signal.addEventListener('abort', () => no(new Error('aborted'))); }) });
  await assert.rejects(async () => bg.run("askJson('https://api.anthropic.com/x', {}, 20, 'Claude')"), (e) => e.timeout === true && /Claude ne répond pas/.test(e.message));
  assert.deepEqual(J(bg.run('[textAbortMs({ max_tokens: 1000 }), textAbortMs({ max_tokens: 4000 }), textAbortMs({ max_tokens: 64000 }), textAbortMs()]')), [70000, 100000, 220000, 70000]);
  // Plus aucune demande sans limite dans le service : la voix (interactions) avait déjà la sienne.
  const raw = src('background.js').split(/[^\w]fetch\(/).slice(1).map((x) => x.slice(0, 400));
  assert.equal(raw.length, 2);
  assert.ok(raw.every((x) => /signal/.test(x)), raw.join('\n---\n'));
  // Le filet du panneau : une demande que le service n'a jamais rendue s'arrête aussi.
  const p = panel('askService = () => new Promise(() => {});');
  p.run("var __err = ''; claude('tracks', {}).catch((e) => { __err = e.message; }); __later.find((x) => x[0] === AI_WAIT_MS)[1]();");
  await new Promise((r) => setImmediate(r));
  assert.notEqual(p.run('__err'), '');
});

test('amélioration : un zap s’oublie au bout de 30 jours', () => {
  const p = panel();
  const day = 86400000;
  p.run('var __now = 1800000000000; learn.skips = { a: 3, b: 1, c: 2 }; learn.skipNames = { a: "A", b: "B", c: "C" }; learn.skipAt = { a: __now - ' + 31 * day + ', b: __now - ' + 31 * day + ' };');
  assert.equal(p.run('fadeSkips(__now)'), true);
  assert.deepEqual(J(p.run('[learn.skips, Object.keys(learn.skipNames), learn.skipAt.c === __now]')), [{ a: 2, c: 2 }, ['a', 'c'], true]);
  assert.equal(p.run('fadeSkips(__now)'), false);
});

test('amélioration : Claude Sonnet 5.6 et Opus 5.6 au choix, sans changer le modèle de départ', () => {
  const p = loadPanel();
  const ids = J(p.run('C.MODELS.map((m) => m[0])'));
  const bg = loadBackground({});
  for (const id of ids) {
    assert.ok(bg.run('CLAUDE_MODELS').includes(id), id + ' accepté par le service');
    assert.ok(bg.run('CLAUDE_PRICES')[id], id + ' a son prix');
  }
  assert.ok(ids.includes('claude-sonnet-5-6') && ids.includes('claude-opus-5-6'));
  assert.equal(p.run('DEFAULT_SETTINGS.model'), 'claude-sonnet-5-5');
  const body = "{ max_tokens: 1000, thinking: { type: 'disabled' }, tool_choice: { type: 'auto' }, messages: [] }";
  const s56 = J(bg.run('adaptForModel(' + body + ", 'claude-sonnet-5-6')"));
  assert.deepEqual([s56.thinking, s56.output_config.effort, s56.max_tokens, s56.fallbacks], [undefined, 'low', 4000, 'default']);
  const o56 = J(bg.run('adaptForModel(' + body + ", 'claude-opus-5-6')"));
  assert.deepEqual([o56.thinking, o56.output_config.effort, o56.max_tokens], [undefined, 'medium', 6000]);
});

test('amélioration : la grille vide ne réveille plus l’extension chaque minute', async () => {
  const run = async (schedule) => {
    const bg = loadBackground({ settings: { schedule } });
    bg.run("var __al = []; var __ls = chrome.storage; chrome = { storage: __ls, alarms: { get: (n, f) => f(null), create: (n) => { __al.push('create ' + n); }, clear: (n) => { __al.push('clear ' + n); } } };");
    await bg.run('ensureGridAlarm()');
    return J(bg.run('__al'));
  };
  assert.deepEqual(await run([]), ['clear mdj-grid']);
  assert.deepEqual(await run([{ on: false, time: '07:00', days: [1] }]), ['clear mdj-grid']);
  assert.deepEqual(await run([{ time: '07:00', days: [1] }]), ['create mdj-grid']);
});

test('amélioration : l’écran dit « l’IA » là où Gemini peut aussi répondre', () => {
  const p = panel(FAKE_DOM);
  p.run("ps = { loggedIn: true }; session = null; hasKey = true;");
  assert.equal(p.run("__tag(tabAmbiance(), 'button').filter((b) => b.attrs['aria-label'] === 'Demander à l’IA').length"), 1);
  for (const f of ['mdj-moteur.js', 'mdj-services.js', 'mdj-sources.js']) assert.doesNotMatch(src(f), /s\.note = ['"]Claude /, f);
});
