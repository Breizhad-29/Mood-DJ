'use strict';
// 2.72.0 (Luc, 14 décembre ; journal du 12 décembre : 54 titres de Pierre Bachelet proposés par l'IA, introuvables sur
// YouTube Music, beaucoup inventés) : une émission consacrée à quelques artistes choisit dans leurs vrais titres.
const test = require('node:test');
const assert = require('node:assert/strict');
const { loadPanel, loadBackground, FAKE_DOM } = require('./helpers');

const J = (x) => JSON.parse(JSON.stringify(x));
// Trente vrais titres de « Pierre Bachelet » sur sa page YouTube Music, du plus écouté au moins écouté.
const SONGS = Array.from({ length: 30 }, (_, i) => ({ videoId: 'pb' + i, title: 'Vrai ' + i, artists: ['Pierre Bachelet'], type: 'MUSIC_VIDEO_TYPE_ATV', duration: 200 }));
const STUB = (aiTitles, rare) => "var __toasts = []; toast = () => {}; render = () => {}; var __logs = []; dlog = (c, m, d) => { __logs.push({ c, m, d }); }; store = () => {}; applySound = () => {};" +
  "settings.uiLang = 'fr'; settings.radio = false; hasKey = true; showHistory = []; bannedCache = null;" +
  "learn = { skips: {}, skipNames: {}, banned: {}, recent: [], disliked: {} };" +
  "var __asked = []; var __n = 0; var __pages = 0;" +
  'var __ai = ' + JSON.stringify(aiTitles) + ';' +
  "claude = async (action, payload) => { if (action !== 'tracks') return {}; __asked.push(JSON.parse(JSON.stringify(payload)));" +
  "  return { tracks: __ai.map((t) => ({ artist: 'Pierre Bachelet', title: t, energy: 3 })), focus: { artists: ['Pierre Bachelet'], open: false, style: 'variété', era: '', sum: 'Pierre Bachelet', rare: " + !!rare + ' } }; };' +
  "artistByName = async (n) => ({ id: 'UCpb', name: n });" +
  'artistPageCached = async (id, n) => { __pages++; return { id, name: "Pierre Bachelet", songs: ' + JSON.stringify(SONGS) + '.slice(0, n), similar: [], about: "" }; };' +
  "resolveTrack = async (t) => ({ videoId: 'search' + (++__n), duration: 200, type: '' });" +
  "var s = null; var __go = async (snap) => { s = newSession(snap, {}); session = s; await prepareSource(s); s.status = 'playing';" +
  '  await ensureQueue(); s.current = s.queue.shift(); await ensureQueue(); return s.source; };' +
  "var __snap = Object.assign(clone(DEFAULT_SEL), { source: 'claude', prompt: 'émission spéciale Pierre Bachelet' });";

test('les titres inventés par l’IA sont écartés ; ceux retenus gardent leur vraie vidéo', async () => {
  const p = loadPanel();
  p.run(FAKE_DOM);
  p.run(STUB(['Vrai 3', 'Une chanson inventée', 'Vrai 7', 'Encore une invention', 'vrai 12 (Remasterisé)', 'Vrai 20']));
  assert.equal(await p.run('__go(__snap)'), 'claude');
  const all = J(p.run('[s.current].concat(s.queue, s.pool)'));
  assert.ok(all.length >= 3);
  for (const t of all) {
    assert.match(t.title, /^Vrai \d+$/, 'seulement de vrais titres : ' + t.title);
    assert.match(t.videoId, /^pb\d+$/, 'avec la vidéo de la page de l’artiste, sans recherche');
  }
  const logs = J(p.run('__logs'));
  const dropped = logs.find((l) => l.m === 'titres de l’IA absents de la discographie, écartés');
  assert.ok(dropped && dropped.d.nombre === 2, JSON.stringify(dropped));
  assert.ok(logs.some((l) => l.m === 'discographie réelle' && l.d.titres === 30));
  // La demande suivante donne la liste des vrais titres, sans ceux déjà pris.
  await p.run('fetchClaudePool(s, 12)');
  const asked = J(p.run('__asked'));
  const avail = asked[asked.length - 1].available;
  const taken = new Set(all.map((t) => 'Pierre Bachelet – ' + t.title));
  assert.equal(avail.length, 30 - taken.size, 'les vrais titres, sans ceux déjà pris');
  assert.ok(avail.every((x) => /^Pierre Bachelet – Vrai \d+$/.test(x) && !taken.has(x)));
  assert.equal(p.run('__pages'), 1, 'la page de l’artiste n’est lue qu’une fois par émission');
});

test('« méconnues » : les dix plus écoutés sont retirés ; si l’IA n’en trouve aucun, la discographie complète la réserve', async () => {
  const p = loadPanel();
  p.run(FAKE_DOM);
  p.run(STUB(['Vrai 1', 'Inventée A', 'Inventée B'], true));
  await p.run('__go(__snap)');
  const all = J(p.run('[s.current].concat(s.queue, s.pool)'));
  assert.ok(all.length >= 5, 'la réserve est complétée : ' + all.length);
  assert.ok(all.every((t) => Number(t.title.slice(5)) >= 10), 'aucun des dix plus écoutés : ' + all.map((t) => t.title).join(', '));
  const logs = J(p.run('__logs'));
  assert.ok(logs.some((l) => l.m === 'discographie réelle' && /oui/.test(l.d.sans_les_plus_connus)));
  assert.ok(logs.some((l) => l.m === 'réserve complétée avec la discographie'));
  await p.run('fetchClaudePool(s, 12)');
  const last = J(p.run('__asked[__asked.length - 1]'));
  assert.equal(last.rare, true);
  assert.equal(last.focus.rare, true);
});

test('pas de discographie : émission ouverte à d’autres artistes, plus de quatre artistes, ou page introuvable', async () => {
  const p = loadPanel();
  p.run(FAKE_DOM);
  p.run(STUB(['Vrai 1']));
  p.run("s = { focus: { artists: ['Pierre Bachelet'], open: true }, usedKeys: new Set(), poolKeys: new Set() };");
  assert.equal(await p.run('focusDiscography(s)'), null);
  p.run("s = { focus: { artists: ['A', 'B', 'C', 'D', 'E'], open: false } };");
  assert.equal(await p.run('focusDiscography(s)'), null);
  p.run("artistByName = async () => null; s = { focus: { artists: ['Inconnu'], open: false } };");
  assert.equal(await p.run('focusDiscography(s)'), null);
  assert.ok(J(p.run('__logs')).some((l) => l.m === 'discographie introuvable sur YouTube Music'));
});

test('la demande à l’IA : la liste des vrais titres, et la lecture dit si la description veut des titres méconnus', async () => {
  const bg = loadBackground();
  bg.__p = { prompt: 'Pierre Bachelet, que des chansons méconnues', count: 8, focus: { artists: ['Pierre Bachelet'], open: false, sum: 'Pierre Bachelet', rare: true },
    available: ['Pierre Bachelet – Vrai 11', 'Pierre Bachelet – Vrai 12'], rare: true };
  const u = bg.run('buildPlaylistPrompt(__p)');
  assert.match(u, /TITRES DISPONIBLES SUR YOUTUBE MUSIC pour les artistes imposés, du plus écouté au moins écouté \(les plus connus en ont été retirés : la description demande des titres méconnus\)\. Choisis UNIQUEMENT parmi eux[^\n]*:\n- Pierre Bachelet – Vrai 11\n- Pierre Bachelet – Vrai 12/);
  const tool = J(bg.run('PLAYLIST_TOOL'));
  assert.equal(tool.input_schema.properties.lecture.properties.meconnus.type, 'boolean');
  assert.equal(J(bg.run("cleanFocus({ artistes: ['X'], ouvert: false, resume: 'X', meconnus: true })")).rare, true);
  assert.equal(J(bg.run("cleanFocus({ artistes: ['X'], ouvert: false, resume: 'X' })")).rare, false);
  // Sans liste : rien de plus dans la demande.
  bg.__p = { prompt: 'du rock', count: 8 };
  assert.doesNotMatch(bg.run('buildPlaylistPrompt(__p)'), /TITRES DISPONIBLES/);
});
