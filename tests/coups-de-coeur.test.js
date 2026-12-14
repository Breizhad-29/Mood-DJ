'use strict';
// 2.71.1 : Luc, 14 décembre : « peux-tu ajouter des alternatives aux coups de cœur ? musique que j'aime bien, morceau
// que j'ai aimé dernièrement, musique que j'ai écoutée ce matin, hier soir… J'entends trop souvent coup de cœur par
// ci, coup de cœur par là. » La raison d'un choix d'animateur varie, et l'expression ne revient plus par le journal.
const test = require('node:test');
const assert = require('node:assert/strict');
const { loadPanel, loadBackground } = require('./helpers');

const J = (x) => JSON.parse(JSON.stringify(x));

test('la raison d’un choix : elle tient à l’heure, au duo, et ne revient pas tout de suite', () => {
  const p = loadPanel();
  p.run('learn.pickReasons = [];');
  const ids = (duo, hour, n) => J(p.run('Array.from({ length: ' + n + ' }, () => pickReason(' + duo + ', ' + hour + ').id)'));
  // À 9 h, pas « écouté ce matin » ; à 15 h, pas « cette nuit » ; seul, pas « défendu face à l'autre ».
  assert.ok(!ids(false, 9, 60).includes('matin'));
  assert.ok(!ids(false, 15, 60).includes('nuit'));
  assert.ok(!ids(false, 15, 60).includes('defend'));
  assert.ok(ids(true, 15, 80).includes('defend'));
  // Jamais une des cinq dernières, et le compte est gardé dans learn (d'une émission à l'autre).
  p.run('learn.pickReasons = [];');
  const seq = ids(true, 15, 30);
  for (let i = 1; i < seq.length; i++) assert.ok(!seq.slice(Math.max(0, i - 5), i).includes(seq[i]), seq.join(' '));
  assert.equal(J(p.run('learn.pickReasons')).length, 5);
  // Les idées de Luc sont là.
  const all = J(p.run('PICK_REASONS.map((a) => a.txt)')).join(' | ');
  for (const x of [/aimé depuis longtemps/, /aimé ces derniers jours/, /écouté ce matin/, /écouté hier soir/]) assert.match(all, x);
  assert.doesNotMatch(all, /coup de c/i);
});

test('le choix : la raison va à l’IA qui choisit, et « coup de cœur » est écarté', async () => {
  const bg = loadBackground({ reply: '{"artiste":"Vangelis","titre":"Blade Runner Blues","energie":2,"pourquoi":"la pluie"}' });
  await bg.run("hostPick({ kind: 'coeur', angle: 'un titre écouté hier soir', name: 'Jeff', energy: 2 })");
  const ask = bg.__calls[0].body.messages[0].content;
  assert.match(ask, /La raison de ton choix, cette fois : un titre écouté hier soir\./);
  assert.match(ask, /N'emploie pas l'expression « coup de cœur », déjà trop entendue à l'antenne\./);
  assert.doesNotMatch(ask.replace("N'emploie pas l'expression « coup de cœur », déjà trop entendue à l'antenne.", ''), /coup de c/i);
});

test('à l’antenne : l’allusion avant, le lancement, avec la raison ; jamais « c’est son coup de cœur »', async () => {
  const bg = loadBackground();
  const ask = async (extra) => {
    await bg.run('__calls.length = 0; writeAnnouncement(' + JSON.stringify(Object.assign({ kind: 'talkover', host: 'Laeti', cohost: 'Jeff', duo: true, turns: 3, next: 'X de Y' }, extra)) + ')');
    return bg.__calls[0].body.messages[0].content;
  };
  const now = await ask({ hostPick: { who: 'B', name: 'Jeff', kind: 'coeur', angle: 'un titre écouté en boucle en ce moment', why: 'la basse' } });
  assert.match(now, /CHOIX DE B \(JEFF\) : [^\n]*B \(Jeff\) l'a choisi : un titre écouté en boucle en ce moment\. Ce qu’il y a à en dire : « la basse »\./);
  assert.match(now, /Dis la raison du choix avec tes mots, pas avec l'expression « coup de cœur », déjà trop entendue\./);
  assert.doesNotMatch(now, /c’est son coup de cœur/);
  const soon = await ask({ hostPickTease: { who: 'B', name: 'Jeff', kind: 'coeur', angle: 'un titre écouté ce matin', why: '' } });
  assert.match(soon, /À VENIR : B \(Jeff\) a choisi un titre qui passera un peu plus tard \(un titre écouté ce matin\)\./);
  // Le choix amené par l'univers garde sa raison.
  assert.match(await ask({ hostPick: { who: 'B', name: 'Jeff', kind: 'lore', why: '' } }), /parce qu'il est amené par l'univers de la station/);
});

test('l’expression ne revient plus par le journal, le conducteur ou une variante gardée ; dite, elle part au repos', () => {
  const p = loadPanel();
  assert.equal(p.run("noCoeur('Orphan Girl, coup de cœur de Laeti, et ses coups de coeur')"), 'Orphan Girl, choix de Laeti, et ses choix');
  // Le journal d'antenne (relu par l'IA) : nettoyé au chargement.
  const j = J(p.run("cleanJournal([{ t: Date.now() - 1000, sid: 's', idea: 'verdict sur le coup de cœur de Laeti' }])"));
  assert.equal(j[0].idea, 'verdict sur le choix de Laeti');
  // Une variante inventée par l'IA sur le coup de cœur n'est pas gardée.
  assert.match(p.run("madeNamed('le coup de cœur est présenté comme un pari que l’autre accepte')"), /formule trop entendue/);
  // Dite à l'antenne, elle part au repos 48 h : un texte qui la redit est réécrit.
  p.run('learn.formulas = {};');
  assert.equal(p.run("stockFormula('Mon coup de cœur, c’est celui-là')"), null);
  p.run("noteFormulas('Mon coup de cœur, c’est celui-là')");
  assert.deepEqual(J(p.run("stockFormula('Encore un coup de coeur')")), { why: 'formule', quote: 'coup de coeur' });
});
