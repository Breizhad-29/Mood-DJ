'use strict';
// 2.65.1 : un nouvel utilisateur démarre économe (Luc : avec une clé gratuite, il serait « siphonné en moins de deux »
// et ne pourrait pas tester l'extension). Ce qui coûte le plus d'IA est éteint au départ ; un utilisateur existant
// garde ses réglages.
const test = require('node:test');
const assert = require('node:assert/strict');
const { loadPanel } = require('./helpers');

async function load(stored) {
  const p = loadPanel();
  p.run(`var __saved = []; chrome = { runtime: { id: 'x', lastError: null }, storage: { local: {
    get: async () => (${JSON.stringify(stored)}), set: async (o) => { __saved.push(o); }, remove: () => {} } } };`);
  await p.run('loadAll()');
  return p;
}

test('installation neuve : puissance « Économe », et les options coûteuses éteintes', async () => {
  const p = await load({});
  assert.equal(p.run('aiPower()'), 'eco');
  assert.equal(p.run('settings.lyrics'), false, 'paroles');
  assert.equal(p.run('settings.concerts'), false, 'prochains concerts');
  assert.notEqual(p.run('settings.radioFreq'), 'ia', 'pas « Au choix de l’IA »');
  assert.notEqual(p.run('sel.source'), 'auto', 'pas la radio automatique');
  assert.ok(p.run("__saved.some((o) => o.settings && o.settings.aiPower === 'eco')"), 'enregistré tout de suite');
});

test('utilisateur existant : ses réglages ne changent pas', async () => {
  const p = await load({ settings: { aiPower: 'normal', radio: true } });
  assert.equal(p.run('aiPower()'), 'normal');
  const q = await load({ settings: { aiPower: 'max' } });
  assert.equal(q.run('aiPower()'), 'max');
  // Un réglage enregistré sans puissance (une très vieille installation) reste sur la valeur d'avant : Normale.
  const r = await load({ settings: { radio: true } });
  assert.equal(r.run('aiPower()'), 'normal');
});
