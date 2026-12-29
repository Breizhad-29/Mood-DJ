'use strict';
// 2.70.6 : demande de Luc du 12 décembre (« saluer les invités quand ils arrivent dans le camping-car, leur demander de
// se mettre à l'aise ou de se servir un café ou un thé » ; « lâche-toi »). Chaque équipe a un lieu (onglet Animateurs,
// « Le lieu ») ; à chaque arrivée d'un invité ou d'un personnage, l'accueil s'y fait, d'une façon tirée à chaque fois.
const test = require('node:test');
const assert = require('node:assert/strict');
const { loadPanel, loadBackground } = require('./helpers');

const J = (x) => JSON.parse(JSON.stringify(x));
const PLACE = 'Un phare désaffecté : le studio est en haut des 120 marches, une théière sur la console.';
const guest = (phase, extra) => Object.assign({ phase, name: 'Tom', gender: 'homme', role: 'spécialiste rock', visits: 0, away: 'Laeti' }, extra || {});
const ask = async (bg, g) => {
  await bg.run('__calls.length = 0; writeAnnouncement(' + JSON.stringify({ kind: 'interlude', host: 'Jeff', duo: true, turns: 4, cohost: g.name, next: 'Titre B de Y', guest: g }) + ')');
  return bg.__calls[0].body.messages[0].content;
};

test('à l’arrivée, l’accueil dans le lieu, d’une façon chaque fois différente ; ni au passage, ni sans lieu', async () => {
  const bg = loadBackground();
  const a = await ask(bg, guest('arrivee', { place: PLACE }));
  assert.match(a, /ACCUEIL À BORD : Tom arrive dans votre lieu : Un phare désaffecté : le studio est en haut des 120 marches, une théière sur la console\. A l'accueille comme chez vous, en une ou deux répliques, cette fois ainsi : /);
  assert.match(a, /Jamais avec les mêmes mots qu'un autre accueil, et sans décrire tout le lieu : un détail suffit\./);
  // Deux arrivées de suite : deux façons différentes.
  const way = (t) => t.match(/cette fois ainsi : ([^.]*)\./)[1];
  const b = await ask(bg, guest('arrivee', { place: PLACE, name: 'Léa', gender: 'femme' }));
  assert.notEqual(way(a).replace(/Tom/g, '{g}'), way(b).replace(/Léa/g, '{g}'));
  assert.ok(!/\{g\}/.test(b), 'le prénom remplace {g}');
  // Un personnage de l'équipe aussi.
  const c = await ask(bg, guest('arrivee', { place: PLACE, name: 'Camille', gender: 'femme', role: 'la serveuse du bar', cast: true, fiche: 'Camille, serveuse.' }));
  assert.match(c, /PERSONNAGE AU MICRO[^]*ACCUEIL À BORD : Camille arrive dans votre lieu/);
  // Pas au passage, pas au départ, pas sans lieu.
  for (const g of [guest('passage', { place: PLACE }), guest('depart', { place: PLACE }), guest('arrivee', { place: '' }), guest('arrivee')]) {
    assert.doesNotMatch(await ask(bg, g), /ACCUEIL À BORD/, JSON.stringify(g));
  }
});

test('le lieu part avec l’invité, seulement à son arrivée', async () => {
  const p = loadPanel();
  p.run("var __pay = null; claude = async (action, payload) => { if (action === 'announce') { __pay = payload; return 'A: Bienvenue.\\nB: Merci.'; } return {}; };" +
    "factsFor = async () => ({ text: 'Enregistré en une prise.', src: 'wiki' }); genreFacts = async () => ({ title: 'Rock', text: 'Le rock naît dans les années 1950.' }); weatherLine = async () => ''; dlog = () => {}; store = () => {};" +
    "Object.assign(settings, PRESET_JEFF_LAETI, { radio: true, claudeAnnounce: true, voiceEngine: 'gemini', duo: true, aiPower: 'eco', hostPicks: 'off', chat: 'off', programme: false, stationPlace: 'Le studio de {A}, au fond du jardin.' }); hasGemini = true; hasKey = true; learn.guests = {};" +
    "var __t = (k) => ({ key: k, title: 'Titre ' + k, artist: 'Artiste ' + k, energy: 3, style: 'rock' });" +
    "var __s = { id: 's1', sel: clone(DEFAULT_SEL), queue: [__t('b')], played: [], lastLines: [], startedAt: Date.now(), transitions: 3, usedKeys: new Set(), failedKeys: new Set() };" +
    "var __g = (phase) => ({ phase: phase, key: 'rock', name: 'Tom', gender: 'homme', style: 'erudit', role: 'spécialiste rock', quirk: '', visits: 0, voice: 'Charon', passages: 1, done: 0, stay: 'A', music: 'rock', lessons: [] });");
  assert.equal(p.run('stationPlaceText()'), 'Le studio de Jeff, au fond du jardin.');
  p.run("__s.guest = __g('arrivee');");
  await p.run("prepareAnnouncement(__s, 'interlude', __t('a'), __s.queue[0], Date.now() + 6e4, { voice: 'later' })");
  assert.equal(J(p.run('__pay')).guest.place, 'Le studio de Jeff, au fond du jardin.');
  p.run("__s.guest = __g('passage');");
  await p.run("prepareAnnouncement(__s, 'interlude', __t('a'), __s.queue[0], Date.now() + 6e4, { voice: 'later' })");
  assert.equal(J(p.run('__pay')).guest.place, '');
});

test('le lieu de Jeff & Laeti : livré avec l’équipe, donné à qui l’a déjà, jamais à la place du sien', () => {
  const p = loadPanel();
  const STUB = "var __toasts = []; toast = (m) => { __toasts.push(isRaw(m) ? m.raw : String(m)); }; render = () => {}; dlog = () => {}; setTimeout = (f) => f(); hostProfiles = []; loreProfiles = []; teamStore = {}; hostMemory = { A: [], B: [], L: [] };";
  const place = p.run("teamPack('jefflaeti').settings.stationPlace");
  assert.ok(place.length <= 600);
  assert.match(place, /camping-car poids lourd : un tracteur et sa remorque/);
  assert.match(place, /des bibelots ramenés de voyages et de rencontres/);
  // L'équipe de la maison n'a pas de lieu : pas d'accueil imposé.
  assert.equal(J(p.run("teamFresh(teamPack('mooddj')).state.stationPlace")), '');
  assert.equal(p.run("teamFresh(teamPack('jefflaeti')).state.stationPlace"), place);
  // Une installation en 2.70.5 : le lieu arrive, à l'antenne et dans l'équipe rangée ; la copie de l'auditeur n'en reçoit pas.
  p.run(STUB + "Object.assign(settings, teamPack('jefflaeti').settings, { team: 'jefflaeti', presetRev: 5, stationPlace: '', cast: [] });" +
    "teamStore = { u1: { name: 'Ma régie', state: { stationPlace: '' }, mem: {} } }; migrateTeams();");
  assert.equal(p.run('settings.stationPlace'), place);
  assert.equal(p.run('teamStore.u1.state.stationPlace'), '');
  assert.equal(p.run('settings.presetRev'), p.run('PRESET_REV'));
  assert.equal(J(p.run('settings.cast')).length, 0, 'en 2.70.5, les personnages étaient déjà passés : rien de plus');
  // Un lieu écrit par l'auditeur reste le sien.
  p.run("Object.assign(settings, { presetRev: 5, stationPlace: 'Une cabane dans les arbres.' }); migrateTeams();");
  assert.equal(p.run('settings.stationPlace'), 'Une cabane dans les arbres.');
  // Il fait partie de l'équipe (gardé avec elle quand on change d'équipe).
  assert.ok(p.run('TEAM_KEYS').includes('stationPlace'));
});
