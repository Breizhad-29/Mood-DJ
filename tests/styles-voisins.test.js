'use strict';
// 2.70.0 : demandes de Luc du 11 décembre. Avec « Tous les styles », des morceaux qui se suivent avec cohérence (pas
// de musique de film entre un hip-hop et une country outlaw) : le glissement de la 2.67 joue aussi, vers les styles
// voisins. Avec des styles choisis, le passage se fait d'abord vers le plus proche, les parts restant à peu près
// égales. Et un « Je n'aime pas » ne revient jamais, même sous un autre nom ou choisi par un animateur.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { DIR, loadPanel } = require('./helpers');

const C = require(path.join(DIR, 'core.js'));
const J = (x) => JSON.parse(JSON.stringify(x));

function catalog() {
  const ctx = {};
  vm.createContext(ctx);
  vm.runInContext(fs.readFileSync(path.join(DIR, 'catalog.js'), 'utf8'), ctx);
  return C.parseCatalog(ctx.MDJ_CATALOG_RAW);
}
const CAT = catalog();
function playlist(sel, n, seed0, withFlow) {
  let seed = seed0;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const levels = C.catalogLevels(CAT, sel);
  const used = new Set();
  const seq = [];
  for (let i = 0; i < n; i++) {
    const artistDist = {};
    for (let j = seq.length - 1, d = 1; j >= 0 && d <= 10; j--, d++) { const ak = C.artistKey(seq[j].artist); if (!(ak in artistDist)) artistDist[ak] = d; }
    const t = C.pickTrack(levels, { target: C.targetEnergy(sel, (i % 30) / 29), used, artistDist, sel, rnd, flow: withFlow ? C.styleFlow(seq, sel, rnd) : null });
    used.add(t.key);
    seq.push(t);
  }
  return seq;
}
const jumps = (seq) => seq.slice(1).map((t, i) => C.styleDist(seq[i].style, t.style)).filter((d) => d > 0);

test('les voisins : hip-hop, musique de film et country sont loin les uns des autres', () => {
  assert.equal(C.styleDist('rock', 'country'), 1);
  assert.equal(C.styleDist('rap', 'hiphop'), 1);
  assert.equal(C.styleDist('bo', 'classique'), 1);
  assert.equal(C.styleDist('bo', 'electro'), 1);
  assert.ok(C.styleDist('hiphop', 'bo') >= 3);
  assert.ok(C.styleDist('bo', 'country') >= 3);
  assert.equal(C.styleDist('rock', 'rock'), 0);
});

test('« Tous les styles » : le glissement joue aussi, sans parts égales', () => {
  const f = C.styleFlow([{ style: 'hiphop', energy: 3 }, { style: 'hiphop', energy: 3 }], { style: 'all' }, () => 0.5);
  assert.equal(f.all, true);
  assert.equal(f.last, 'hiphop');
  assert.ok(f.styles.includes('bo') && f.styles.includes('country'));
  // Après un hip-hop : un voisin ne coûte que le changement ; la musique de film coûte bien plus.
  const fl = Object.assign({}, f, { run: 4 });
  assert.ok(C.flowCost('bo', fl, 3) - C.flowCost('soul', fl, 3) >= 9);
  assert.ok(C.flowCost('country', fl, 3) - C.flowCost('soul', fl, 3) >= 9);
});

test('« Tous les styles » sur le catalogue : bien moins de changements, et seulement vers un voisin', () => {
  const sel = { style: 'all', sub: 'all', moment: 'soiree', energy: 3, mood: '', era: 'all' };
  let before = 0;
  let after = 0;
  for (const seed of [7, 42, 1234, 99]) {
    const b = jumps(playlist(sel, 60, seed, false));
    const a = jumps(playlist(sel, 60, seed, true));
    before += b.length;
    after += a.length;
    assert.ok(a.every((d) => d <= 2), 'des voisins (au plus deux pas) : ' + a.join(','));
    assert.ok(a.filter((d) => d === 1).length >= a.length * 0.8, 'surtout des voisins directs');
    assert.ok(b.some((d) => d >= 3), 'avant : des sauts lointains');
  }
  assert.ok(after * 3 < before, 'changements : ' + before + ' avant, ' + after + ' après');
  // Plusieurs styles quand même : le glissement ne s'installe pas dans un seul.
  const seq = playlist(sel, 120, 7, true);
  assert.ok(new Set(seq.map((t) => t.style)).size >= 5);
});

test('styles choisis : d’abord le plus proche, et chacun garde une part', () => {
  const sel = { style: 'rock,jazz,bo', sub: 'all', moment: 'soiree', energy: 3, mood: '', era: 'all' };
  let far = 0;
  let near = 0;
  const counts = {};
  for (const seed of [7, 42, 1234, 99]) {
    const seq = playlist(sel, 60, seed, true);
    for (const d of jumps(seq)) { if (d >= 4) far++; else near++; }
    for (const t of seq) counts[t.style] = (counts[t.style] || 0) + 1;
  }
  // Rock et musique de film sont à quatre pas : on passe presque toujours par le jazz.
  assert.ok(far * 5 < near, 'rock ↔ film : ' + far + ' fois, par le jazz : ' + near);
  for (const st of ['rock', 'jazz', 'bo']) assert.ok(counts[st] >= 40, st + ' : ' + counts[st] + ' sur 240');
});

test('« Je n’aime pas » : jamais repassé, même sous un autre nom, ni choisi par un animateur', async () => {
  assert.equal(C.looseKey('Led Zeppelin', 'Kashmir - Remaster'), C.looseKey('Led Zeppelin, Jimmy Page', 'Kashmir (Live)'));
  assert.notEqual(C.looseKey('Led Zeppelin', 'Kashmir'), C.looseKey('Led Zeppelin', 'Black Dog'));
  const p = loadPanel();
  p.run("learn.disliked = {}; learn.disliked[C.keyOf('Led Zeppelin', 'Kashmir')] = 'Led Zeppelin — Kashmir';");
  const levels = [[{ key: 'k2', artist: 'Led Zeppelin', title: 'Kashmir - Remastered 2012', energy: 3, style: 'rock' },
    { key: 'bd', artist: 'Led Zeppelin', title: 'Black Dog', energy: 1, style: 'rock' }]];
  assert.equal(p.run('C.pickTrack(' + JSON.stringify(levels) + ', { target: 3, rnd: () => 0, disliked: dislikedSet() }).key'), 'bd');
  assert.equal(p.run("isDislikedTrack({ key: 'x', artist: 'Led Zeppelin', title: 'Kashmir (Live at Knebworth)' })"), true);
  // La liste change : l'ensemble suit.
  p.run("learn.disliked = {}; dislikedCache = null;");
  assert.equal(p.run("isDislikedTrack({ key: 'x', artist: 'Led Zeppelin', title: 'Kashmir' })"), false);
  // Le contexte de choix porte la liste.
  p.run("learn.disliked = { 'a|b': 'A — B' }; var __s = { played: [], queue: [], usedKeys: new Set(), failedKeys: new Set(), sel: clone(DEFAULT_SEL) };");
  assert.equal(p.run("pickCtx(__s, 3).disliked.has(C.looseKey('A', 'B'))"), true);
  // Un animateur ne peut plus le choisir.
  const src = String(p.run('maybePlanPick'));
  assert.match(src, /isDislikedTrack\(t\)/);
});
