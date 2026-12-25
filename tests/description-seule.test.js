'use strict';
// 2.77.5 (Luc, 24 décembre) : « j'avais demandé des chansons de Noël pour une soirée cosy, et les animateurs ont gardé en
// mémoire l'ambiance rock et country d'avant ». Les réglages du panneau partaient avec la description. Maintenant la
// description compte seule ; « Diriger avec mes réglages » (coupé au départ) les ajoute.
const test = require('node:test');
const assert = require('node:assert/strict');
const C = require('../mood-dj/core.js');
const { loadPanel, loadBackground, FAKE_DOM } = require('./helpers');

const J = (x) => JSON.parse(JSON.stringify(x));
const PANEL = { source: 'catalog', style: ['rock', 'country'], sub: [], moment: 'fete', energy: 5, mood: 'dansant', era: '2000,2010', prompt: 'chansons de Noël pour une soirée cosy' };

test('description seule : les réglages du panneau sont mis de côté ; allumé, le taquet les garde', () => {
  const p = loadPanel();
  assert.equal(p.run('DEFAULT_SEL.promptPlus'), false, 'coupé au départ');
  p.run('hasKey = true; var snap = Object.assign(clone(DEFAULT_SEL), ' + JSON.stringify(PANEL) + '); var one = aloneSel(snap);');
  assert.equal(p.run('promptAlone(snap)'), true);
  assert.deepEqual(J(p.run('C.styleList(one.style)')), []);
  assert.ok(!p.run('one.mood') || p.run('one.mood') === p.run('DEFAULT_SEL.mood'));
  assert.equal(p.run('one.era'), p.run('DEFAULT_SEL.era'));
  assert.equal(p.run('one.prompt'), PANEL.prompt);
  // Rien n'est perdu : l'émission garde les réglages d'origine, pour l'écran et l'historique.
  assert.deepEqual(J(p.run('panelSel(one).style')), ['rock', 'country']);
  assert.equal(p.run('panelSel(one).energy'), 5);
  // L'énergie et le moment viennent de ce que l'IA a compris.
  assert.deepEqual(J(p.run("(() => { const x = aloneSel(snap, { energy: 2, moment: 'detente' }); return [x.energy, x.moment]; })()")), [2, 'detente']);
  // Taquet allumé, ou case vide : rien ne change.
  p.run('var plus = aloneSel(Object.assign(clone(snap), { promptPlus: true }));');
  assert.deepEqual(J(p.run('plus.style')), ['rock', 'country']);
  assert.equal(p.run('plus.energy'), 5);
  assert.deepEqual(J(p.run("aloneSel(Object.assign(clone(snap), { prompt: '' })).style")), ['rock', 'country']);
});

test('ce qui part vers l’IA : la description seule, sans un mot du panneau ; avec le taquet, les réglages aussi', async () => {
  const ask = async (plus) => {
    const p = loadPanel();
    p.run("hasKey = true; dlog = () => {}; store = () => {}; render = () => {}; var sent = null; claude = async (a, x) => { sent = x; return { tracks: [], focus: null }; };" +
      'var snap = Object.assign(clone(DEFAULT_SEL), ' + JSON.stringify(PANEL) + ', { promptPlus: ' + plus + " }); var s = { id: 's1', source: 'claude', sel: aloneSel(snap), played: [], current: null, queue: [], pool: [], poolKeys: new Set(), usedKeys: new Set(), failedKeys: new Set() }; session = s;");
    await p.run('fetchClaudePool(s, 12)');
    const bg = loadBackground();
    bg.__p = J(p.run('sent'));
    return bg.run('buildPlaylistPrompt(__p)');
  };
  const seul = await ask(false);
  assert.match(seul, /chansons de Noël pour une soirée cosy/);
  assert.doesNotMatch(seul, /Style : |country|dansant|Réglages du panneau|Styles du panneau|Époque : |Moment : /i);
  assert.match(seul, /n'ajoute ni style, ni époque, ni ambiance que sa description ne demande pas/);
  const dirige = await ask(true);
  assert.match(dirige, /Réglages du panneau, seulement pour ce que la description ne précise pas/);
  assert.match(dirige, /Styles du panneau : rock[^\n]*country/);
  assert.doesNotMatch(dirige, /n'ajoute ni style/);
  // 2.77.5 : une même chanson une seule fois.
  assert.match(seul, /Une même chanson une seule fois, quel que soit l'interprète/);
});

test('les moments que l’IA peut donner sont ceux du panneau', () => {
  const bg = loadBackground();
  assert.deepEqual(J(bg.run('READING_MOMENTS')).sort(), C.MOMENTS.map((m) => m.id).sort());
  // Une énergie ou un moment farfelus sont ignorés.
  const f = (x) => J(bg.run('cleanFocus(' + JSON.stringify(Object.assign({ artistes: [], ouvert: true, style: '', epoque: '', resume: 'Noël cosy' }, x)) + ')'));
  assert.equal(f({ energie: 2, moment: 'detente' }).energy, 2);
  assert.equal(f({ energie: 2, moment: 'detente' }).moment, 'detente');
  const bad = f({ energie: 12, moment: 'plage' });
  assert.ok(!bad.moment && (bad.energy === undefined || (bad.energy >= 1 && bad.energy <= 5)));
});

test('à l’écran : le taquet n’apparaît qu’avec une description, et dit ce qu’il ajoute', () => {
  const p = loadPanel();
  p.run(FAKE_DOM);
  p.run("settings.uiLang = 'fr'; hasKey = true; render = () => {}; store = () => {}; Object.assign(sel, " + JSON.stringify(PANEL) + ', { promptPlus: false }); var view = () => tabAmbiance();');
  const row = () => p.run("(() => { const r = __cls(view(), 'steer')[0]; return r ? { hidden: !!r.hidden, text: __walk(r, () => true, []).map(__own).join(' ') } : null; })()");
  let r = J(row());
  assert.equal(r.hidden, false);
  assert.match(r.text, /Diriger avec mes réglages/);
  assert.doesNotMatch(r.text, /S’ajoutent/);
  const divider = () => p.run("__cls(view(), 'divider').map(__own).join('|')");
  assert.match(divider(), /réglages en pause/);
  p.run('sel.promptPlus = true;');
  r = J(row());
  assert.match(r.text, /S’ajoutent : rock et country · fête · énergie 5 sur 5 · dansant/);
  assert.match(divider(), /et dirige-la/);
  // Case vide, ou pas de clé : rien de plus à l'écran.
  p.run("sel.prompt = '';");
  assert.equal(J(row()).hidden, true);
  p.run("sel.prompt = 'Noël'; hasKey = false;");
  assert.equal(row(), null);
});
