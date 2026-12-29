'use strict';
// 2.78.2 (Luc, 29 décembre, 21 h 50 : « marielle avec une voix d'homme ? ») : la voix demandée était bien une voix de femme
// (Pulcherrima), mais sa direction disait « low and controlled ».
const test = require('node:test');
const assert = require('node:assert/strict');
const { loadPanel } = require('./helpers');
const J = (x) => JSON.parse(JSON.stringify(x));
const LOW = /\b(low|lower|deep|deeper|gravelly|gruff|husky)\b/i;

const team = (extra) => {
  const p = loadPanel();
  p.run("store = () => {}; dlog = () => {}; Object.assign(settings, teamPack('jefflaeti').settings, { team: 'jefflaeti', voiceEngine: 'gemini', geminiVoice: 'Despina', geminiVoiceB: 'Charon' });" + (extra || ''));
  return p;
};
const MAR = "settings.cast.find((c) => c.key === 'perso:marielle')";

test('Marielle : une voix de femme claire, et une direction qui ne demande plus de grave', () => {
  const p = team();
  const v = J(p.run('castVoices()'));
  assert.equal(v['perso:marielle'], 'Erinome');
  assert.equal(p.run("genderOfGemini('Erinome')"), 'femme');
  assert.equal(new Set(Object.values(v)).size, 4, 'quatre personnages, quatre voix');
  const dir = p.run("(() => { const c = teamCast().find((x) => x.name === 'Marielle'); return guestDirection({ voice: castVoiceOf(c), style: 'chaleureux' }, c, sameGenderHostIsB('femme')); })()");
  assert.doesNotMatch(dir, LOW);
  assert.match(dir, /seasoned investigative journalist/);
});

test('chez qui a déjà l’équipe : mise à jour au démarrage, un choix fait à la main est gardé', () => {
  const p = team(MAR + ".voiceNote = MARIELLE_OLD_NOTE; " + MAR + ".voice = '';");
  assert.equal(p.run('migrateCastVoices()'), 1);
  assert.deepEqual(J(p.run('[' + MAR + '.voice, ' + MAR + '.voiceNote === MARIELLE_VOICE_NOTE]')), ['Erinome', true]);
  assert.equal(p.run('migrateCastVoices()'), 0);
  // Une voix choisie : gardée, avec la nouvelle direction.
  p.run(MAR + ".voiceNote = MARIELLE_OLD_NOTE; " + MAR + ".voice = 'Kore';");
  assert.equal(p.run('migrateCastVoices()'), 1);
  assert.equal(p.run(MAR + '.voice'), 'Kore');
  // Une direction retouchée : rien ne change.
  p.run(MAR + ".voiceNote = 'sa voix à moi'; " + MAR + ".voice = '';");
  assert.equal(p.run('migrateCastVoices()'), 0);
  assert.deepEqual(J(p.run('[' + MAR + '.voice, ' + MAR + '.voiceNote]')), ['', 'sa voix à moi']);
});

test('aucune femme de l’équipe ni invitée n’est dirigée vers le grave ; un homme peut l’être', () => {
  const p = team();
  for (const c of J(p.run("teamCast().filter((x) => x.gender === 'femme').map((x) => [x.name, x.voiceNote])"))) assert.doesNotMatch(c[1], LOW, c[0]);
  const women = J(p.run("GEMINI_VOICES.filter((v) => v[1] === 'femme').map((v) => v[0])"));
  for (const g of women) for (const h of women) assert.doesNotMatch(p.run("guestContrast('" + g + "', '" + h + "')"), LOW, g + ' face à ' + h);
  assert.match(p.run("guestContrast('Algenib', 'Umbriel')"), /deeper, lower register than the host/);
});
