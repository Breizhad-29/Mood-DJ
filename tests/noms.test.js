'use strict';
// 2.45.1 : les noms à l'antenne. Les artistes connus par leur nom d'usage, l'entourage désigné par son rôle, et un nom
// « de plus » permis de temps en temps seulement, quand Mood DJ le décide.
const test = require('node:test');
const assert = require('node:assert/strict');
const { loadPanel, loadBackground } = require('./helpers');

test('consignes : la règle sur les noms est dans la partie fixe, et la permission du moment dans la demande', async () => {
  const bg = loadBackground();
  const ask = async (payload) => {
    bg.__calls.length = 0;
    await bg.run('writeAnnouncement(' + JSON.stringify(payload) + ')');
    const b = bg.__calls[0].body;
    return { stable: b.system[0].text, user: b.messages.map((m) => (typeof m.content === 'string' ? m.content : JSON.stringify(m.content))).join('\n') };
  };
  const base = { kind: 'interlude', host: 'Alex', next: 'Every Breath You Take de The Police', facts: 'Produit par un producteur anglais. Label : A&M Records.' };
  const no = await ask(base);
  assert.match(no.stable, /NOMS : parle des artistes comme on en parle à la radio/);
  assert.match(no.stable, /une fois tel qu'il est écrit, puis par son nom d'usage/);
  assert.match(no.stable, /jamais de son nom d'état civil/);
  assert.match(no.stable, /on désigne les gens par leur rôle, sans leur nom : « son producteur », « son manager », « le patron de son label »/);
  assert.match(no.stable, /La maison de disques, elle, peut être nommée/);
  assert.match(no.user, /NOMS, cette fois : aucun nom de personne en dehors des artistes dont on parle ; l'entourage se désigne par son rôle\./);
  assert.match(no.user, /sans en faire une liste ni réciter les noms des crédits/);
  // Quand Mood DJ le permet : un seul nom de plus.
  const yes = await ask(Object.assign({ nameOk: true }, base));
  assert.match(yes.user, /NOMS, cette fois : tu peux nommer UNE personne de l'entourage de l'artiste/);
  assert.doesNotMatch(yes.user, /aucun nom de personne/);
  // La partie fixe (celle qui est gardée en cache) est la même dans les deux cas.
  assert.equal(yes.stable, no.stable);
  // Un jeu porte parfois sur un crédit : la personne est alors le sujet de la question.
  const game = await ask(Object.assign({ express: { truth: 'vrai', bet: 'vrai', won: true } }, base));
  assert.match(game.user, /tu peux nommer UNE personne/);
  // Sans fiche, pas de ligne sur les noms dans la demande : il n'y a pas de crédits à réciter.
  const bare = await ask({ kind: 'talkover', host: 'Alex', next: 'X de Y' });
  assert.doesNotMatch(bare.user, /NOMS, cette fois/);
  assert.match(bare.stable, /NOMS : parle des artistes/);
});

test('dosage : un nom de plus environ une intervention sur cinq, jamais deux fois de suite, seulement avec une fiche', async () => {
  const p = loadPanel();
  p.run("var __pay = []; claude = async (action, payload) => { if (action === 'announce') { __pay.push(!!payload.nameOk); return 'Une histoire, puis le titre.'; } return {}; };" +
    "var __fiche = 'Le titre a été écrit en une nuit, en 1997.'; factsFor = async () => ({ text: __fiche, src: 'wiki' }); genreFacts = async () => null; weatherLine = async () => '';" +
    "Object.assign(settings, { radio: true, programme: false, claudeAnnounce: true, radioFreq: 'every', rhythm: 'regulier', guestFreq: 0, hostPicks: 0, loreLevel: 0, voiceEngine: 'systeme', hostName: 'Alex' }); hasKey = true;" +
    "settings.talkMix = { titres: 0, anecdotes: 100, discussions: 0, jeux: 0, bavardage: 0 };" +
    "var __t = (k) => ({ key: 'k' + k, title: 'Titre ' + k, artist: 'Artiste ' + k, energy: 3 });" +
    "var __s = { id: 's1', sel: clone(DEFAULT_SEL), queue: [], played: [], lastLines: [], startedAt: Date.now(), transitions: 3 };");
  await p.run("(async () => { for (var i = 0; i < 400; i++) await prepareAnnouncement(__s, 'interlude', __t(i), __t(i + 1), Date.now() + 6e4, { voice: 'later' }); })()");
  const seq = [...p.run('__pay')];
  assert.equal(seq.length, 400);
  const yes = seq.filter(Boolean).length;
  assert.ok(yes > 50 && yes < 115, 'environ une sur cinq : ' + yes + ' sur 400');
  for (let i = 1; i < seq.length; i++) assert.ok(!(seq[i] && seq[i - 1]), 'deux fois de suite au rang ' + i);
  assert.equal(p.run('NAME_CHANCE'), 0.25);
  // Sans fiche (une présentation simple à la place) : jamais de nom permis, et le tour suivant n'est pas « brûlé ».
  p.run("__pay.length = 0; __fiche = ''; settings.talkMix = { titres: 100, anecdotes: 0, discussions: 0, jeux: 0, bavardage: 0 };");
  await p.run("(async () => { for (var i = 0; i < 40; i++) await prepareAnnouncement(__s, 'interlude', __t(500 + i), __t(501 + i), Date.now() + 6e4, { voice: 'later' }); })()");
  assert.ok([...p.run('__pay')].every((x) => x === false));
});
