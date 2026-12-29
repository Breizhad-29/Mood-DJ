'use strict';
// 2.72.0 (Luc, 14 décembre, sixième proposition) : ce dont Mood DJ a besoin dans YouTube Music est vérifié à chaque
// ouverture ; une panne revue une minute plus tard s'affiche, au lieu d'une fonction qui cesse de marcher sans rien dire.
const test = require('node:test');
const assert = require('node:assert/strict');
const { loadPanel } = require('./helpers');

const J = (x) => JSON.parse(JSON.stringify(x));
// Une page de YouTube Music de poche : chaque méthode du pont répond, ou échoue si elle est dans __broken.
const STUB = "var __logs = []; dlog = (c, m, d) => { __logs.push({ c, m, d }); }; render = () => {}; var __broken = new Set(); var __calls = [];" +
  "likedKeys = new Set(['a|b']); settings.lyrics = true; settings.ytCheckLater = '';" +
  "call = async (m, ...args) => { __calls.push(m); if (__broken.has(m)) throw new Error('HTTP 400');" +
  "  if (m === 'selfCheck') return { player: !__broken.has('player'), bar: !__broken.has('bar'), config: true, loggedIn: true };" +
  "  if (m === 'search') return [{ videoId: 'v1', title: 'Get Lucky', artists: ['Daft Punk'] }];" +
  "  if (m === 'browseTracks') return [{ videoId: 'v2', title: 'X', artists: ['Y'] }];" +
  "  if (m === 'findArtist') return { id: 'UCdp', name: 'Daft Punk' };" +
  "  if (m === 'artistPage') return { id: 'UCdp', name: 'Daft Punk', songs: [{ videoId: 'v3', title: 'One More Time' }] };" +
  "  if (m === 'lyrics') return { text: 'la la', source: 'LyricFind' };" +
  "  return null; };" +
  // L'attente d'une minute passe tout de suite.
  "setTimeout = (f) => { f(); return 0; };";
const states = (p) => Object.fromEntries(J(p.run('ytCheck.items')).map((x) => [x.id, x.state]));

test('tout marche : six vérifications au vert, pas de bandeau', async () => {
  const p = loadPanel();
  p.run(STUB);
  await p.run('checkYouTubeMusic()');
  assert.deepEqual(states(p), { lecteur: 'ok', barre: 'ok', recherche: 'ok', jaime: 'ok', artiste: 'ok', paroles: 'ok' });
  assert.equal(p.run('ytBannerOn()'), false);
  assert.ok(J(p.run('__logs')).some((l) => l.m === 'vérification de YouTube Music' && l.d.recherche === 'ok'));
});

test('une panne qui dure : le bandeau ; « Plus tard » le range jusqu’à ce que la liste des pannes change', async () => {
  const p = loadPanel();
  p.run(STUB);
  p.run("__broken.add('browseTracks');");
  await p.run('checkYouTubeMusic()');
  assert.equal(states(p).jaime, 'casse');
  assert.equal(p.run('ytCheck.fails'), 'jaime');
  assert.equal(p.run('ytBannerOn()'), true);
  assert.ok(J(p.run('__logs')).some((l) => l.m === 'vérification : à revoir dans une minute'));
  p.run("settings.ytCheckLater = ytCheck.fails;");
  assert.equal(p.run('ytBannerOn()'), false);
  p.run("__broken.add('player');");
  await p.run('checkYouTubeMusic()');
  assert.equal(p.run('ytCheck.fails'), 'lecteur,jaime');
  assert.equal(p.run('ytBannerOn()'), true, 'une nouvelle panne fait revenir le bandeau');
});

test('une coupure passagère ne compte pas : seule une panne revue une minute plus tard reste', async () => {
  const p = loadPanel();
  p.run(STUB);
  // La recherche échoue la première fois seulement.
  p.run("var __once = true; var __call = call; call = async (m, ...a) => { if (m === 'search' && __once) { __once = false; throw new Error('HTTP 503'); } return __call(m, ...a); };");
  await p.run('checkYouTubeMusic()');
  assert.equal(states(p).recherche, 'ok');
  assert.equal(p.run('ytBannerOn()'), false);
});

test('ce qui n’est pas utilisé n’est pas vérifié : J’aime jamais lus, pas connecté, paroles éteintes ; hors connexion, rien', async () => {
  const p = loadPanel();
  p.run(STUB);
  p.run("likedKeys = new Set(); settings.lyrics = false;");
  await p.run('checkYouTubeMusic()');
  assert.deepEqual([states(p).jaime, states(p).paroles], ['off', 'off']);
  assert.ok(!J(p.run('__calls')).includes('browseTracks') && !J(p.run('__calls')).includes('lyrics'));
  p.run("likedKeys = new Set(['a|b']); var __c0 = call; call = async (m, ...a) => (m === 'selfCheck' ? { player: true, bar: true, config: true, loggedIn: false } : __c0(m, ...a));");
  await p.run('checkYouTubeMusic()');
  assert.equal(states(p).jaime, 'off');
  p.run("ytCheck = null; navigator = { onLine: false };");
  await p.run('checkYouTubeMusic()');
  assert.equal(p.run('ytCheck'), null);
});
