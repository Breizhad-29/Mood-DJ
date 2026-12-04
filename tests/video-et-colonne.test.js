'use strict';
// 2.62.0 : deux demandes de Luc.
// 1. Sur le côté, quand la page du lecteur de YouTube Music est ouverte, le panneau s'élargit vers la gauche pour
//    englober sa colonne (À suivre, Paroles…) : les titres proposés par YouTube Music sont cachés.
// 2. Le bouton Titre / Vidéo : le même morceau dans son autre version (le clip). YouTube Music change d'identifiant
//    mais garde la position ; Mood DJ suit la nouvelle version au lieu d'y voir un autre titre (avant, il la prenait
//    pour un titre choisi dans YouTube Music, ou reprenait la main en passant au titre suivant).
const test = require('node:test');
const assert = require('node:assert/strict');
const { loadPanel, FAKE_DOM } = require('./helpers');

const J = (x) => JSON.parse(JSON.stringify(x));

function engine(x) {
  const p = loadPanel();
  p.run(FAKE_DOM);
  p.run(`settings.uiLang = 'fr'; settings.radio = true; settings.fade = 6; settings.priority = true;
    var __calls = []; var __log = [];
    callSafe = (...a) => { __calls.push(a); return Promise.resolve(); };
    dlog = (cat, msg, data) => { __log.push(msg); };
    advance = (why) => { __calls.push(['advance', why]); };
    adoptGuest = () => { __calls.push(['guest']); };
    suspend = (why) => { __calls.push(['suspend']); };
    radioLog = () => {};
    var __t = (k, title) => ({ key: k, videoId: 'v' + k, title: title || k, artist: 'Lilith Czar', energy: 3, duration: 221, listedDur: 221, lockDur: 221, lastTime: 0 });
    session = Object.assign({ id: 's1', status: 'playing', source: 'catalog', mode: 'continu', sel: clone(DEFAULT_SEL), current: __t('A', 'Trouble Finds You'),
      queue: [__t('B', 'Revenge')], timer: { kind: 'off' }, played: [], playedSec: 0, transitions: 3, usedKeys: new Set(), failedKeys: new Set(),
      span: 60, startedAt: Date.now() - 600000, lastUserNextAt: 0 }, ${JSON.stringify(x || {})});
    Object.assign(session.current, { fadedIn: true, fadeInAt: Date.now() - 60000, lastTime: 60, lastTickAt: Date.now() - 500 });`);
  return p;
}
const tick = (p, ps) => p.run(`ps = Object.assign({ paused: false, rate: 1, state: 1 }, ${JSON.stringify(ps)}); engineTick(session);`);

test('Titre → Vidéo : le clip du même morceau, à la même position, est suivi (pas un autre titre)', () => {
  const p = engine();
  tick(p, { videoId: 'clip', title: 'Lilith Czar - Trouble Finds You (Official Video)', author: 'Lilith Czar', time: 61, duration: 236 });
  assert.equal(p.run('session.current.videoId'), 'clip');
  assert.deepEqual(J(p.run('__calls')).filter((c) => ['advance', 'guest', 'suspend'].includes(c[0])), [], 'ni titre suivant, ni invité, ni pause');
  // La durée du clip (236 s) remplace celle du titre (221 s) : pas de fondu coupé 15 s trop tôt.
  assert.equal(p.run('session.current.lockDur'), 0);
  assert.equal(p.run('session.current.listedDur'), 0);
  assert.equal(p.run('session.current.duration'), 236);
  assert.ok(J(p.run('__log')).includes('titre ↔ vidéo : même morceau, autre version'));
  // Et le retour au titre.
  tick(p, { videoId: 'clip', title: 'Lilith Czar - Trouble Finds You (Official Video)', author: 'Lilith Czar', time: 62, duration: 236 });
  tick(p, { videoId: 'vA', title: 'Trouble Finds You', author: 'Lilith Czar', time: 63, duration: 221 });
  assert.equal(p.run('session.current.videoId'), 'vA');
});

test('le bouton Titre / Vidéo cliqué : suivi même si le titre du clip est écrit autrement', () => {
  const p = engine({ avSwitchAt: Date.now() - 1000 });
  tick(p, { videoId: 'clip', title: 'TROUBLE FINDS YOU [4K]', author: 'LilithCzarVEVO', time: 60.8, duration: 240 });
  assert.equal(p.run('session.current.videoId'), 'clip');
  assert.equal(p.run('session.avSwitchAt'), 0, 'le clic ne sert qu’une fois');
});

test('un autre titre (autre nom, parti de zéro) reste un autre titre', () => {
  const p = engine();
  p.run('lastPageAction = Date.now();');
  tick(p, { videoId: 'vZ', title: 'Revenge', author: 'Lilith Czar', time: 0.5, duration: 200 });
  assert.equal(p.run('session.current.videoId'), 'vA');
  assert.deepEqual(J(p.run('__calls')).map((c) => c[0]), ['guest'], 'choisi dans YouTube Music : il entre dans le mix, comme avant');
  // Même nom mais reparti de zéro (le morceau relancé depuis une liste) : pas une autre version.
  const q = engine();
  q.run('lastPageAction = 0;');
  tick(q, { videoId: 'vY', title: 'Trouble Finds You', author: 'Lilith Czar', time: 0.4, duration: 221 });
  assert.equal(q.run('session.current.videoId'), 'vA');
  assert.deepEqual(J(q.run('__calls')).map((c) => c[0]), ['advance'], 'changé par YouTube Music tout seul : Mood DJ reprend la main');
});

// Une page de poche : la colonne de droite de la page du lecteur de YouTube Music, à la place voulue.
function sidePage(rect, width) {
  const p = loadPanel();
  p.run(FAKE_DOM);
  p.run(`innerWidth = ${width}; innerHeight = 900;
    var __col = ${rect ? `{ getBoundingClientRect: () => (${JSON.stringify(rect)}) }` : 'null'};
    document.querySelectorAll = (q) => (/side-panel/.test(q) && __col ? [__col] : []);
    getComputedStyle = () => ({ visibility: 'visible' });`);
  return p;
}

test('sur le côté, page du lecteur ouverte : le panneau s’élargit jusqu’au bord gauche de la colonne de YouTube Music', () => {
  // La capture de Luc : fenêtre de 1915 px, colonne « À suivre » de 1225 à 1580 px.
  const p = sidePage({ left: 1225, right: 1580, top: 62, bottom: 845, width: 355, height: 783 }, 1915);
  assert.equal(p.run('playerSideLeft()'), 1225);
  // Page du lecteur fermée (colonne descendue hors de l'écran) : place habituelle.
  assert.equal(sidePage({ left: 1225, right: 1580, top: 905, bottom: 1688, width: 355, height: 783 }, 1915).run('playerSideLeft()'), 0);
  // Pas de colonne : place habituelle.
  assert.equal(sidePage(null, 1915).run('playerSideLeft()'), 0);
  // Fenêtre étroite où le panneau habituel (380 px) couvre déjà la colonne : il ne bouge pas.
  assert.equal(sidePage({ left: 700, right: 1000, top: 62, bottom: 845, width: 300, height: 783 }, 1000).run('playerSideLeft()'), 0);
  // Colonne plus large que 380 px : le panneau la couvre toute.
  assert.equal(sidePage({ left: 560, right: 1000, top: 62, bottom: 845, width: 440, height: 783 }, 1000).run('playerSideLeft()'), 560);
});
