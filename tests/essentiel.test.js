'use strict';
// 2.71.0 : revue de l'ergonomie (Luc, 13 décembre : « l'extension n'est pas très new users friendly », « est-ce qu'il
// est possible de faire du regroupage d'option ? »), maquette validée (« vas y envoie »). Un nouvel utilisateur voit
// l'essentiel de chaque onglet ; le reste est replié (« Affiner », « Plus de réglages ») ; « Tout voir » montre tout.
const test = require('node:test');
const assert = require('node:assert/strict');
const { loadPanel, FAKE_DOM } = require('./helpers');

const J = (x) => JSON.parse(JSON.stringify(x));

async function load(stored) {
  const p = loadPanel();
  p.run(`var __saved = []; chrome = { runtime: { id: 'x', lastError: null }, storage: { local: {
    get: async () => (${JSON.stringify(stored)}), set: async (o) => { __saved.push(o); }, remove: () => {} } } };`);
  await p.run('loadAll()');
  return p;
}
function panel(level, keys) {
  const p = loadPanel();
  p.run(FAKE_DOM);
  p.run("settings.uiLang = 'fr'; render = () => {}; session = null; sel = clone(DEFAULT_SEL); settings.uiLevel = '" + level + "';" +
    (keys ? 'hasKey = true; hasClaude = true; hasGemini = true; hasGemini1 = true;' : 'hasKey = false; hasClaude = false; hasGemini = false; hasGemini1 = false; hasGemini2 = false;'));
  p.run('var __texts = (x) => __walk(x, () => true, []).map(__own).filter(Boolean);' +
    'var __has = (x, t) => __texts(x).includes(t);' +
    'var __chips = (x) => __cls(x, \'chip\').map(__own);' +
    "var __click = (x, t) => __tag(x, 'button').find((b) => __own(b) === t || __texts(b).includes(t)).on.click();");
  return p;
}

test('nouvelle installation en Essentiel ; une installation existante garde tout', async () => {
  assert.equal((await load({})).run('settings.uiLevel'), 'essentiel');
  assert.equal((await load({ settings: { radio: true } })).run('settings.uiLevel'), 'tout');
  assert.equal(loadPanel().run('DEFAULT_SETTINGS.uiLevel'), 'tout');
});

test('Ambiance en Essentiel : décrire, prêtes à l’emploi, style et moment raccourcis, Affiner replié, les animateurs en résumé', () => {
  const p = panel('essentiel');
  p.run('var __a = tabAmbiance();');
  for (const t of ['Affichage', 'Qu’as-tu envie d’écouter ?', 'Prêtes à l’emploi', 'Style', 'Moment', 'Énergie', 'Affiner', 'Les animateurs', 'Choisir l’équipe']) assert.ok(p.run('__has(__a, ' + JSON.stringify(t) + ')'), t);
  const chips = J(p.run('__chips(__a)'));
  for (const t of ['Concentration', 'Matin tranquille', 'Route de nuit', 'Soirée entre amis', 'Fête', '+ Enregistrer la mienne', '+ 11 autres', '+ 9 autres']) assert.ok(chips.includes(t), t);
  assert.ok(chips.includes('Lo-fi / chill') && !chips.includes('Métal'), 'huit styles, pas le métal');
  // Replié : la source, les clips, l'humeur, l'époque, la radio automatique et la courbe n'apparaissent pas.
  for (const t of ['Source des titres', 'Clips vidéo', 'Mode de lecture', 'Radio automatique', 'L’émission']) assert.ok(!p.run('__has(__a, ' + JSON.stringify(t) + ')'), t);
  // Un style choisi hors des huit reste visible ; « + 11 autres » les montre tous.
  p.run("sel.style = 'metal'; __a = tabAmbiance();");
  assert.ok(J(p.run('__chips(__a)')).includes('Métal'));
  p.run('ambMore.styles = true; __a = tabAmbiance();');
  assert.ok(J(p.run('__chips(__a)')).includes('Musiques du monde'));
  // Affiner déplié : tout est là.
  p.run("uiOpen.add('amb-affiner'); __a = tabAmbiance();");
  for (const t of ['Source des titres', 'Clips vidéo', 'Mode de lecture', 'Radio automatique', 'Durée du cycle']) assert.ok(p.run('__has(__a, ' + JSON.stringify(t) + ')'), t);
});

test('Tout voir : l’onglet Ambiance d’avant, avec les ambiances prêtes à l’emploi en plus', () => {
  const p = panel('tout');
  p.run('var __a = tabAmbiance();');
  for (const t of ['Source des titres', 'Clips vidéo', 'Mes ambiances', 'L’émission', 'Prêtes à l’emploi', 'Radio automatique']) assert.ok(p.run('__has(__a, ' + JSON.stringify(t) + ')'), t);
  assert.ok(J(p.run('__chips(__a)')).includes('Musiques du monde'));
  assert.equal(p.run("__cls(__a, 'foldcard').length"), 0);
});

test('une ambiance prête à l’emploi règle le style, le moment, l’énergie et l’humeur, en un clic', () => {
  const p = panel('essentiel');
  p.run("selChanged = () => {}; toast = () => {}; sel.prompt = 'vieux texte'; sel.sub = 'hard';");
  p.run("loadPreset(AMB_PRESETS.find((x) => x.id === 'fete'));");
  assert.deepEqual(J(p.run('[sel.style, sel.moment, sel.energy, sel.mood, sel.prompt, sel.sub]')), ['electro', 'fete', 5, 'dansant', '', 'all']);
  assert.equal(p.run("presetOn(AMB_PRESETS.find((x) => x.id === 'fete'))"), true);
  assert.equal(p.run("presetOn(AMB_PRESETS.find((x) => x.id === 'nuit'))"), false);
});

test('sans clé : une invitation neutre, que « Plus tard » referme ; plus de texte orange', () => {
  const p = panel('essentiel');
  p.run('var __a = tabAmbiance();');
  assert.equal(p.run("__cls(__a, 'keyinvite').length"), 1);
  assert.equal(p.run("__cls(__a, 'warn').length"), 0);
  assert.ok(p.run("__has(__a, 'Avec une clé Claude ou Gemini ; sinon, compose-la juste en dessous.')"));
  p.run("__click(__cls(__a, 'keyinvite')[0], 'Plus tard'); __a = tabAmbiance();");
  assert.equal(p.run('settings.keyNudgeOff'), true);
  assert.equal(p.run("__cls(__a, 'keyinvite').length"), 0);
  // « Ajouter une clé » mène aux clés.
  p.run("settings.keyNudgeOff = false; __a = tabAmbiance(); setTab = (t) => { tab = t; }; __click(__cls(__a, 'keyinvite')[0], 'Ajouter une clé');");
  assert.deepEqual(J(p.run('[tab, regTab]')), ['reglages', 'cles']);
});

test('Animateurs en Essentiel : l’équipe en résumé, leur voix et leur ton (Posé), le reste replié', () => {
  const p = panel('essentiel', true);
  p.run("settings.voiceEngine = 'gemini'; settings.duo = true; var __t = tabAnimateurs();");
  for (const t of ['Équipe à l’antenne', 'Leur voix et leur ton', 'Le ton', 'Posé', 'Son de la voix', 'Plus de réglages']) assert.ok(p.run('__has(__t, ' + JSON.stringify(t) + ')'), t);
  assert.equal(p.run("__cls(__t, 'hostsum').length"), 2, 'une ligne par animateur');
  for (const t of ['Personnalité', 'Personnages de l’équipe', 'L’univers de la station', 'Bruitages de plateau', 'Distance au micro']) assert.ok(!p.run('__has(__t, ' + JSON.stringify(t) + ')'), t);
  assert.ok(!p.run("__has(__t, 'Sobre')"));
  // « Modifier » : les fiches complètes.
  p.run("__click(__cls(__t, 'hostsum')[0], 'Modifier'); __t = tabAnimateurs();");
  assert.equal(p.run('hostEdit'), true);
  assert.ok(p.run("__has(__t, 'Personnalité') && __has(__t, 'Refermer les fiches des animateurs')"));
  // Plus de réglages : l'équipe, les personnages, l'univers, les bruitages, la distance au micro, la langue.
  p.run("hostEdit = false; uiOpen.add('anim-more'); __t = tabAnimateurs();");
  for (const t of ['Gérer l’équipe', 'Personnages de l’équipe', 'L’univers de la station', 'Bruitages de plateau', 'Distance au micro', 'Langue de la radio']) assert.ok(p.run('__has(__t, ' + JSON.stringify(t) + ')'), t);
});

test('Émission en Essentiel : la formule, quand ils parlent, les jeux, les invités, l’habillage ; le reste replié', () => {
  const p = panel('essentiel', true);
  p.run('var __e = tabEmission();');
  for (const t of ['Formule d’émission', 'Quand ils parlent', 'Fréquence des interventions', 'Les jeux', 'Qui passe au studio', 'Habillage et écoute', 'Plus de réglages']) assert.ok(p.run('__has(__e, ' + JSON.stringify(t) + ')'), t);
  for (const t of ["Moment de l'annonce", 'Rythme naturel', 'De quoi ils parlent', 'Paroles des chansons', 'Grille des émissions']) assert.ok(!p.run('__has(__e, ' + JSON.stringify(t) + ')'), t);
  p.run("uiOpen.add('emi-more'); __e = tabEmission();");
  for (const t of ["Moment de l'annonce", 'Rythme naturel', 'De quoi ils parlent', 'Paroles des chansons', 'Prochains concerts', 'Grille des émissions']) assert.ok(p.run('__has(__e, ' + JSON.stringify(t) + ')'), t);
  // Les jeux ne sont cochés qu'à un endroit.
  assert.equal(J(p.run('__chips(__e)')).filter((x) => x === 'Vrai ou faux').length, 1);
});

test('Réglages : « IA et clés » d’abord ; pour commencer, une clé Gemini gratuite en trois étapes ; Toi dans Général', () => {
  const p = panel('essentiel');
  assert.equal(p.run('regTab'), 'cles');
  p.run('var __r = tabReglages();');
  assert.ok(p.run("__has(__r, 'IA et clés') && __has(__r, 'Pour commencer : une clé Gemini gratuite') && __has(__r, 'Pour tout débrider (payant)') && __has(__r, 'Clés facultatives')"));
  assert.equal(p.run("__cls(__r, 'keysteps')[0].kids.length"), 3);
  assert.equal(p.run("__tag(__r, 'a').find((a) => __own(a) === 'Ouvrir').attrs.href"), 'https://aistudio.google.com/apikey');
  assert.ok(!p.run("__has(__r, 'Last.fm · clé gratuite')"), 'les sources d’anecdotes sont repliées');
  // Avec une clé Gemini gratuite enregistrée : son bloc, à la place des trois étapes.
  p.run('hasGemini1 = true; hasGemini = true; hasKey = true; __r = tabReglages();');
  assert.equal(p.run("__cls(__r, 'keysteps').length"), 0);
  assert.ok(p.run("__has(__r, 'Gemini (Google) · clé gratuite')"));
  // Toi : le prénom et la ville de la météo, dans Général.
  p.run("regTab = 'general'; __r = tabReglages();");
  assert.ok(p.run("__has(__r, 'Ton prénom (facultatif)') && __has(__r, 'Ville pour la météo (facultatif)')"));
});

test('« Essentiel / Tout voir » : un seul réglage, gardé, en haut des onglets', () => {
  const p = panel('essentiel');
  p.run('var __a = tabAmbiance();');
  p.run("__click(__cls(__a, 'levelbar')[0], 'Tout voir');");
  assert.equal(p.run('settings.uiLevel'), 'tout');
  for (const code of ['tabAmbiance()', 'tabAnimateurs()', 'tabEmission()', "(regTab = 'cles', tabReglages())"]) assert.equal(p.run("__cls(" + code + ", 'levelbar').length"), 1, code);
});
