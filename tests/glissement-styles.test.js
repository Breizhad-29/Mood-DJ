'use strict';
// 2.67.0 : plusieurs styles choisis : un glissement de l'un à l'autre, plus naturel que des blocs (choix de Luc), au
// lieu d'un style qui change au hasard un titre sur deux. Parts égales entre les styles, quelle que soit leur taille
// dans le catalogue ; style des titres choisis par l'IA ; mention du glissement dans l'annonce.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { DIR, loadPanel, loadBackground } = require('./helpers');

const C = require(path.join(DIR, 'core.js'));
const J = (x) => JSON.parse(JSON.stringify(x));

function catalog() {
  const ctx = {};
  vm.createContext(ctx);
  vm.runInContext(fs.readFileSync(path.join(DIR, 'catalog.js'), 'utf8'), ctx);
  return C.parseCatalog(ctx.MDJ_CATALOG_RAW);
}

// Suite de titres choisie avec le vrai calcul (énergie, artistes, glissement), hasard reproductible.
function playlist(sel, n, seed0, withFlow) {
  let seed = seed0;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const levels = C.catalogLevels(catalog(), sel);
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
const runsOf = (seq) => { const r = []; for (const t of seq) { const l = r[r.length - 1]; if (l && l.style === t.style) l.n++; else r.push({ style: t.style, n: 1 }); } return r; };

test('où en est le glissement : dernier style, depuis combien de titres, parts récentes', () => {
  assert.equal(C.styleFlow([{ style: 'rock' }], { style: 'rock' }), null, 'un seul style : rien à faire');
  const seq = [{ style: 'rock', energy: 2 }, { style: 'electro', energy: 3 }, { style: 'electro', energy: 3 }, { style: '' }, { style: 'electro', energy: 4 }];
  const f = C.styleFlow(seq, { style: 'rock,electro,hiphop' }, () => 0.25);
  assert.deepEqual(J(f), { styles: ['rock', 'electro', 'hiphop'], all: false, last: 'electro', run: 3, lastEnergy: 4, counts: { rock: 1, electro: 3 }, total: 4, urge: 0.25 });
});

test('le prix d’un changement de style : cher juste après une arrivée, de moins en moins ensuite', () => {
  const base = { styles: ['rock', 'electro'], last: 'rock', lastEnergy: 3, counts: { rock: 2, electro: 2 }, total: 4, urge: 0.5 };
  const at = (run, target) => C.flowCost('electro', Object.assign({}, base, { run }), target);
  assert.ok(at(1, 3) > at(3, 3) && at(3, 3) > at(5, 3), 'le style qui dure rend le changement plus facile');
  assert.ok(at(1, 3) - at(2, 3) > 1, 'un style à peine arrivé reste au moins deux titres');
  assert.ok(at(4, 4.2) < at(4, 3), 'la courbe d’énergie qui tourne facilite le changement');
  // Rester au-delà de sept titres coûte de plus en plus.
  const stay = (run) => C.flowCost('rock', Object.assign({}, base, { run }), 3);
  assert.equal(stay(3), stay(6));
  assert.ok(stay(9) > stay(7) && stay(7) > stay(6));
  // Un style en retard sur sa part devient plus attirant.
  const behind = C.flowCost('electro', Object.assign({}, base, { run: 9, counts: { rock: 9, electro: 1 }, total: 10 }), 3);
  const even = C.flowCost('electro', Object.assign({}, base, { run: 9, counts: { rock: 5, electro: 5 }, total: 10 }), 3);
  assert.ok(behind < even);
  assert.equal(C.flowCost('jazz', Object.assign({}, base, { run: 1 }), 3), 0, 'un style hors sélection n’est pas concerné');
});

test('rock + électro + hip-hop sur le catalogue : des passages de longueurs variées, des parts égales', () => {
  const sel = { style: 'rock,electro,hiphop', sub: 'all', moment: 'soiree', energy: 3, mood: '', era: 'all' };
  const lengths = [];
  for (const seed of [7, 42, 1234, 99]) {
    const seq = playlist(sel, 60, seed, true);
    const runs = runsOf(seq);
    assert.ok(runs.length - 1 <= 16, 'peu de changements : ' + (runs.length - 1));
    for (const st of ['rock', 'electro', 'hiphop']) {
      const n = seq.filter((t) => t.style === st).length;
      assert.ok(n >= 13 && n <= 27, st + ' a sa part : ' + n + ' sur 60');
    }
    const inner = runs.slice(0, -1).map((r) => r.n);
    assert.ok(inner.every((n) => n >= 2 && n <= 9), 'passages de 2 à 9 titres : ' + inner.join(','));
    lengths.push(...inner);
  }
  assert.ok(new Set(lengths).size >= 4, 'des longueurs variées, pas des blocs : ' + [...new Set(lengths)].sort().join(','));
  // Avant : un style qui change sans cesse, et un hip-hop presque absent.
  const before = playlist(sel, 60, 7, false);
  assert.ok(runsOf(before).length - 1 >= 20);
  assert.ok(before.filter((t) => t.style === 'hiphop').length < 13);
});

test('un seul style : rien ne change dans le choix des titres', () => {
  const sel = { style: 'rock', sub: 'all', moment: 'soiree', energy: 3, mood: '', era: 'all' };
  assert.deepEqual(playlist(sel, 20, 7, true).map((t) => t.key), playlist(sel, 20, 7, false).map((t) => t.key));
});

test('le moteur : le contexte de choix porte le glissement, le journal note chaque glissement', () => {
  const p = loadPanel();
  p.run("var __logs = []; dlog = (cat, msg, data) => { __logs.push({ cat, msg, data }); };");
  p.run("var __s = { played: [{ artist: 'A', title: 'a', style: 'rock' }, { artist: 'B', title: 'b', style: 'rock' }], current: { artist: 'C', title: 'c', style: 'rock' }, queue: [], usedKeys: new Set(), failedKeys: new Set(), sel: { style: 'rock,hiphop' } };");
  const f = J(p.run('pickCtx(__s, 3).flow'));
  assert.deepEqual([f.last, f.run, f.styles], ['rock', 3, ['rock', 'hiphop']]);
  p.run("noteStyleShift(__s, { artist: 'D', title: 'd', style: 'rock' }); noteStyleShift(__s, { artist: 'E', title: 'e', style: 'hiphop' });");
  assert.equal(p.run('__logs.length'), 1);
  assert.equal(p.run('__logs[0].msg'), 'glissement de style');
  assert.deepEqual(J(p.run('[__logs[0].data.de, __logs[0].data.vers, __logs[0].data.apres]')), ['Rock', 'Hip-hop', '3 titres']);
  p.run("__s.sel.style = 'rock';");
  assert.equal(p.run('pickCtx(__s, 3).flow'), null);
});

test('l’annonce : le glissement entre le titre d’avant et le suivant, seulement avec plusieurs styles', async () => {
  const p = loadPanel();
  const s = "({ sel: { style: 'rock,electro,hiphop' } })";
  assert.deepEqual(J(p.run('styleShiftOf(' + s + ", { style: 'hiphop' }, { style: 'electro' })")), { from: 'Hip-hop', to: 'Électro' });
  assert.equal(p.run('styleShiftOf(' + s + ", { style: 'rock' }, { style: 'rock' })"), null);
  assert.equal(p.run("styleShiftOf({ sel: { style: 'rock' } }, { style: 'rock' }, { style: 'pop' })"), null);
  assert.equal(p.run('styleShiftOf(' + s + ", null, { style: 'rock' })"), null);
  const bg = loadBackground();
  await bg.run("writeAnnouncement({ kind: 'annonce', host: 'Jeff', turns: 1, previous: 'Titre A de X', next: 'Titre B de Y', styleShift: { from: 'Hip-hop', to: 'Électro' } })");
  assert.match(bg.__calls[0].body.messages[0].content, /GLISSEMENT DE STYLE : avec ce titre, la station passe de « Hip-hop » à « Électro »/);
  // Un changement d'ambiance passe devant.
  const bg2 = loadBackground();
  await bg2.run("writeAnnouncement({ kind: 'annonce', host: 'Jeff', turns: 1, next: 'Titre B de Y', change: { from: 'Rock', to: 'Jazz' }, styleShift: { from: 'Hip-hop', to: 'Électro' } })");
  assert.doesNotMatch(bg2.__calls[0].body.messages[0].content, /GLISSEMENT DE STYLE/);
});

test('les titres choisis par l’IA disent leur style, parmi ceux du panneau seulement', async () => {
  const bg = loadBackground();
  bg.__titres = [
    { artiste: 'Daft Punk', titre: 'Around the World', energie: 4, style: 'electro' },
    { artiste: 'IAM', titre: 'Je danse le mia', energie: 3, style: 'hiphop' },
    { artiste: 'Miles Davis', titre: 'So What', energie: 2, style: 'jazz' },
    { artiste: 'AC/DC', titre: 'Thunderstruck', energie: 5 }];
  bg.run("callText = async (body) => { __calls.push({ body }); return { content: [{ type: 'tool_use', input: { titres: __titres } }] }; };");
  const choices = "[{ id: 'rock', label: 'Rock' }, { id: 'electro', label: 'Électro' }, { id: 'hiphop', label: 'Hip-hop' }]";
  const r = J(await bg.run('proposeTracks({ count: 4, styleHint: \'Rock, électro et hip-hop\', styleChoices: ' + choices + ' })'));
  assert.deepEqual(r.tracks.map((t) => t.style), ['electro', 'hiphop', '', '']);
  const prompt = bg.__calls[0].body.messages[0].content;
  assert.match(prompt, /Styles du panneau : rock \(Rock\), electro \(Électro\), hiphop \(Hip-hop\)\. Pour chaque morceau, mets dans « style »/);
  assert.match(prompt, /répartis les morceaux à parts à peu près égales/);
  assert.ok(bg.__calls[0].body.tools[0].input_schema.properties.titres.items.properties.style, 'le champ style existe dans l’outil');
  // Un seul style : pas de consigne, pas de style gardé.
  const bg2 = loadBackground();
  bg2.__titres = [{ artiste: 'Daft Punk', titre: 'Around the World', energie: 4, style: 'electro' }];
  bg2.run("callText = async (body) => { __calls.push({ body }); return { content: [{ type: 'tool_use', input: { titres: __titres } }] }; };");
  const r2 = J(await bg2.run("proposeTracks({ count: 1, styleHint: 'Électro', styleChoices: [] })"));
  assert.equal(r2.tracks[0].style, '');
  assert.doesNotMatch(bg2.__calls[0].body.messages[0].content, /Styles du panneau/);
});
