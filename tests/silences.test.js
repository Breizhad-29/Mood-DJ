'use strict';
// 2.59.0 : les trois silences du journal du 2 décembre. Au lancement, 28 s sans un son pendant que l'intro s'écrivait
// (aucune musique ne jouait) ; une intro de 49 s ; et un silence avant le bilan de fin, demandé seulement une fois la
// musique en pause.
const test = require('node:test');
const assert = require('node:assert/strict');
const { loadPanel, loadBackground, FAKE_DOM } = require('./helpers');

const J = (x) => JSON.parse(JSON.stringify(x));
const tick = async (n) => { for (let i = 0; i < (n || 6); i++) await new Promise((r) => setImmediate(r)); };

function panel(x) {
  const p = loadPanel();
  p.run(FAKE_DOM);
  p.run(`settings.uiLang = 'fr'; settings.radio = true; settings.claudeAnnounce = true; settings.showRecap = true; settings.jingles = true; settings.radioBed = true; hasKey = true;
    // Les courtes attentes (fondus, 0,3 s) passent tout de suite ; les longues (délais d'abandon) jamais.
    setTimeout = (fn, ms) => { if ((ms || 0) <= 3000) Promise.resolve().then(fn); return 0; };
    var __log = []; var __said = []; var __asked = [];
    callSafe = (...a) => { __log.push(a[0] + (a[0] === 'bedStart' ? ' ' + a[1] : '')); return Promise.resolve({ ok: true }); };
    sayIt = async (ann) => { __log.push('voix'); __said.push(ann.text); };
    claude = async (action, payload) => { __asked.push(action); return action === 'announce' ? 'A: Merci d’avoir été là.\\nB: À demain !' : {}; };
    recordShow = () => {}; remember = () => {};
    var __t = (k) => ({ key: k, videoId: 'v' + k, title: 'Titre ' + k, artist: 'Artiste ' + k, energy: 3, duration: 200, lastTime: 0 });
    session = Object.assign({ id: 's1', status: 'playing', source: 'catalog', mode: 'fixe', targetSec: 900, sel: clone(DEFAULT_SEL), current: __t('D'),
      queue: [], timer: { kind: 'off' }, played: [__t('A'), __t('B'), __t('C')], playedSec: 600, transitions: 3,
      usedKeys: new Set(), failedKeys: new Set(), span: 60, startedAt: Date.now() - 600000, variety: {} }, ${JSON.stringify(x || {})});`);
  return p;
}

test('lancement sans musique : le fond sonore tourne pendant que l’intro s’écrit, puis s’efface avant le jingle', async () => {
  const p = panel({ status: 'playing', played: [], playedSec: 0, transitions: 0 });
  p.run(`ps = { paused: true, videoId: '', ad: false };
    var __ready; getAnnouncement = () => new Promise((r) => { __ready = r; });
    startRamp = async () => {};
    var __done = runIntro(session, __t('A'));`);
  await tick();
  assert.deepEqual(J(p.run('__log')).slice(0, 3), ['fadeTo', 'pause', 'bedStart 0.3'], 'le fond démarre tout de suite');
  assert.ok(!J(p.run('__log')).includes('playJingle'), 'rien d’autre tant que l’intro s’écrit');
  p.run("__ready({ text: 'Bonsoir et bienvenue !', voiced: true, s: session, kind: 'intro' });");
  await p.run('__done');
  const log = J(p.run('__log'));
  const iStop = log.indexOf('bedStop');
  assert.ok(iStop > 2 && iStop < log.indexOf('playJingle'), 'le fond d’attente s’efface avant le jingle : ' + log.join(', '));
  assert.ok(log.indexOf('playJingle') < log.indexOf('voix'));
  assert.equal(p.run('session.introBed'), false);
});

test('lancement avec de la musique déjà là : pas de fond d’attente (la musique baisse, comme avant)', async () => {
  const p = panel({ status: 'playing', played: [], playedSec: 0, transitions: 0 });
  p.run(`ps = { paused: false, videoId: 'vX', ad: false };
    getAnnouncement = async () => ({ text: 'Bonsoir !', voiced: true, s: session, kind: 'intro' });
    startRamp = async () => {};`);
  await p.run("runIntro(session, __t('A'))");
  assert.ok(!J(p.run('__log')).includes('bedStart 0.3'));
});

test('intro plus courte : 4 répliques au plus, 60 mots avec le programme, 50 sans, même à pleine puissance', async () => {
  const bg = loadBackground();
  const base = "host: 'Jeff', cohost: 'Laeti', next: 'Song 2 de Blur', power: 'max'";
  await bg.run(`writeAnnouncement({ kind: 'intro', duo: true, turns: 6, programme: ['Song 2 de Blur', 'Wonderwall de Oasis', 'Creep de Radiohead'], ${base} })`);
  await bg.run(`writeAnnouncement({ kind: 'intro', duo: true, turns: 6, ${base} })`);
  await bg.run(`writeAnnouncement({ kind: 'intro', duo: false, programme: ['Song 2 de Blur', 'Wonderwall de Oasis', 'Creep de Radiohead'], ${base} })`);
  await bg.run(`writeAnnouncement({ kind: 'interlude', duo: true, turns: 6, ${base} })`);
  const texts = bg.__calls.map((c) => JSON.stringify(c.body));
  assert.match(texts[0], /Écris 4 répliques, 60 mots au plus/);
  assert.match(texts[1], /Écris 4 répliques, 50 mots au plus/);
  assert.match(texts[2], /trois phrases, 50 mots au plus/);
  assert.match(texts[3], /Écris 6 répliques, \d+ mots au plus/, 'les interludes gardent leur longueur');
  assert.doesNotMatch(texts[3], /Écris 6 répliques, 50 mots/);
});

test('bilan : préparé pendant le dernier titre d’une sélection fixe, à 75 s de la fin, une seule fois', async () => {
  const p = panel();
  p.run('maybePrepareRecap(session, 120);');
  assert.equal(p.run('session.recapP'), undefined, 'trop tôt');
  p.run('maybePrepareRecap(session, 60); maybePrepareRecap(session, 50);');
  assert.equal(p.run('session.recapP.key'), 'D');
  await tick();
  assert.deepEqual(J(p.run('__asked')), ['announce'], 'une seule demande');
  // Fin du titre : il passe dans le bilan tout de suite, sans nouvelle demande ni fond d'attente.
  p.run('session.played.push(session.current); session.current = null;');
  await p.run('playRecap(session)');
  assert.deepEqual(J(p.run('__asked')), ['announce']);
  const log = J(p.run('__log'));
  assert.ok(!log.includes('bedStart 0.3'), log.join(', '));
  assert.deepEqual(log, ['playJingle', 'bedStart 0.45', 'voix', 'bedStop']);
  assert.equal(p.run('session.recapP'), null);
});

test('bilan : le titre en cours compte (4 titres, pas 3), et les minutes avec lui', async () => {
  const p = panel();
  p.run("var __payload = null; claude = async (a, x) => { if (a === 'announce') __payload = x; return 'A: Merci.\\nB: À demain !'; }; maybePrepareRecap(session, 60);");
  await tick();
  assert.equal(p.run('__payload.recap.count'), 4);
  assert.equal(p.run('__payload.recap.minutes'), 13);
});

test('bilan : pas pendant un titre qui n’est pas le dernier, ni sans bilan possible', () => {
  const p = panel({ mode: 'continu', queue: [{ key: 'E', title: 'E', artist: 'X', duration: 200 }] });
  p.run('maybePrepareRecap(session, 60);');
  assert.equal(p.run('session.recapP'), undefined);
  p.run('session.finishing = true; settings.showRecap = false; maybePrepareRecap(session, 60);');
  assert.equal(p.run('session.recapP'), undefined);
  p.run('settings.showRecap = true; maybePrepareRecap(session, 60);');
  assert.equal(p.run('session.recapP.key'), 'D', '« Terminer l’émission » : le titre en cours est le dernier');
});

test('bilan pas préparé (titre passé, émission prolongée) : fond sonore pendant qu’il s’écrit', async () => {
  const p = panel();
  p.run("session.recapP = { key: 'autre', promise: Promise.resolve({ plain: 'vieux', count: 3 }) }; session.played.push(session.current); session.current = null;");
  p.run("var __go; claude = (a) => (a === 'announce' ? new Promise((r) => { __go = r; }) : Promise.resolve({}));");
  const done = p.run('playRecap(session)');
  await tick();
  assert.deepEqual(J(p.run('__log')), ['bedStart 0.3'], 'le fond démarre pendant l’écriture');
  p.run("__go('A: Merci.\\nB: À demain !');");
  await done;
  const log = J(p.run('__log'));
  assert.deepEqual(log.slice(0, 2), ['bedStart 0.3', 'bedStop']);
  assert.ok(log.indexOf('playJingle') > 1 && log.indexOf('voix') > log.indexOf('playJingle'));
  assert.doesNotMatch(J(p.run('__said')).join(' '), /vieux/, 'le bilan d’un autre titre est jeté');
});

test('« Continuer l’émission » jette le bilan préparé', () => {
  const p = panel({ mode: 'continu', finishAsked: true, finishing: true, finishCut: [] });
  p.run("ensureQueue = () => Promise.resolve(); session.recapP = { key: 'D', promise: Promise.resolve(null) }; continueShow(true);");
  assert.equal(p.run('session.recapP'), null);
});
