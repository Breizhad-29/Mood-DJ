'use strict';
// 2.60.0 : le fondu enchaîné à deux lecteurs est retiré (0 réussite sur 33 dans le journal du 4 décembre) ; à sa
// place, l'enchaînement serré : sans voix entre deux titres, le suivant est demandé avant la fin du fondu (la fin du
// titre s'efface en 0,4 s pendant que YouTube Music le charge), puis il monte en 0,9 s au lieu de 2,5 s.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { DIR, loadPanel, FAKE_DOM } = require('./helpers');

const J = (x) => JSON.parse(JSON.stringify(x));

function panel(x, kind) {
  const p = loadPanel();
  p.run(FAKE_DOM);
  p.run(`settings.uiLang = 'fr'; settings.radio = true; settings.fade = 6; settings.autoSound = false; settings.skipSilence = false;
    var __calls = []; var __log = [];
    callSafe = (...a) => { __calls.push(a); return Promise.resolve(); };
    dlog = (cat, msg, data) => { __log.push(msg); };
    setTimeout = (fn) => { fn(); return 0; };
    playTrack = async (s, t) => { __calls.push(['joue', t.title]); s.current = t; };
    announceKind = () => ${JSON.stringify(kind || null)}; changeFor = () => null; quietReason = () => ''; recordShow = () => {}; remember = () => {};
    ensureQueue = () => Promise.resolve(); conducteurEnsure = () => {}; maybePrepareRecap = () => {};
    var __t = (k) => ({ key: k, videoId: 'v' + k, title: k, artist: 'Artiste ' + k, energy: 3, duration: 200, lastTime: 0 });
    session = Object.assign({ id: 's1', status: 'playing', source: 'catalog', mode: 'continu', sel: clone(DEFAULT_SEL), current: __t('A'),
      queue: [__t('B'), __t('C')], timer: { kind: 'off' }, played: [], playedSec: 0, transitions: 3, usedKeys: new Set(), failedKeys: new Set(),
      span: 60, startedAt: Date.now() - 600000, prefetch: { key: 'B', kind: null, at: Date.now() } }, ${JSON.stringify(x || {})});`);
  return p;
}
// Un passage du moteur à « t » secondes d'un titre de 200 s.
function tick(p, t) {
  p.run(`ps = { videoId: 'vA', time: ${t}, duration: 200, paused: false, rate: 1, state: 1 };
    Object.assign(session.current, { fadedIn: true, fadeInAt: Date.now() - 150000, lastTime: ${t - 0.5}, lastTickAt: Date.now() - 500 });
    engineTick(session);`);
}
const fades = (p) => J(p.run("__calls.filter((c) => c[0] === 'fadeTo').map((c) => c.slice(1))"));

test('sans voix entre les deux titres : fondu, puis le titre suivant demandé 1,4 s avant la fin du fondu', () => {
  const p = panel();
  tick(p, 193);
  assert.deepEqual(fades(p), [[0, 5.5]], 'le fondu de sortie commence (fin 1,5 s avant la fin du titre)');
  tick(p, 196);
  assert.equal(p.run('!!session.current.tightGo'), false, 'trop tôt');
  tick(p, 197.2);
  assert.deepEqual(fades(p).pop(), [0, 0.4], 'la fin du titre s’efface en 0,4 s');
  assert.ok(J(p.run('__log')).includes('enchaînement serré'));
  assert.ok(J(p.run('__calls')).some((c) => c[0] === 'joue' && c[1] === 'B'), 'le titre suivant est lancé');
  assert.equal(p.run('session.current.key'), 'B');
  assert.equal(p.run('session.current.xfadeIn'), 0.9, 'il montera en 0,9 s');
});

test('une intervention prévue, une voix sur le fondu, ou le réglage coupé : le fondu va au bout, comme avant', () => {
  for (const [x, kind, why] of [[{}, 'talkover', 'annonce prévue'], [{}, 'interlude', 'interlude'],
    [{ fadeVoice: { key: 'B', finished: false } }, null, 'voix sur le fondu'], [{ finishing: true }, null, 'dernier titre']]) {
    const p = panel(x, kind);
    tick(p, 193);
    tick(p, 197.2);
    assert.equal(p.run('!!session.current.tightGo'), false, why);
    assert.ok(!J(p.run('__log')).includes('enchaînement serré'), why);
  }
  const q = panel();
  q.run('settings.tight = false;');
  tick(q, 193);
  tick(q, 197.2);
  assert.equal(q.run('session.current.key'), 'A', 'réglage coupé');
});

test('le titre suivant monte en 0,9 s après un enchaînement serré, en 2,5 s sinon', () => {
  const src = fs.readFileSync(path.join(DIR, 'mdj-annonces.js'), 'utf8');
  assert.match(src, /const fadeIn = track\.xfadeIn \|\| \(fade > 0 \? Math\.min\(2\.5, fade \* 0\.5\) : 0\);/);
});

test('le second lecteur n’existe plus : ni dans le pont, ni dans les réglages', () => {
  const bridge = fs.readFileSync(path.join(DIR, 'yt-bridge.js'), 'utf8');
  assert.ok(!/xfadePrep|xfadeGo|X_ORIGIN|youtube\.com\/embed/.test(bridge), 'plus de lecteur intégré, plus de messages vers youtube.com');
  const p = panel();
  assert.equal(p.run('DEFAULT_SETTINGS.tight'), true);
  assert.equal(p.run("'crossfade' in DEFAULT_SETTINGS"), false);
  const sw = J(p.run("__walk(tabReglages ? (regTab = 'son', tabReglages()) : [], (el) => el.className === 'swtitle', []).map(__own)"));
  assert.ok(sw.includes('Enchaînement serré'));
  assert.ok(!sw.includes('Fondu enchaîné réel'));
});
