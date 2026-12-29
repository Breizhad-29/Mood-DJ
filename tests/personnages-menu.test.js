'use strict';
// 2.50 : les personnages de l'équipe ont leur menu (onglet Animateurs), comme les animateurs. Chaque équipe a les siens.
// Ceux de Jeff & Laeti (2.41 à 2.49), trop personnels pour une extension distribuée, ne sont plus livrés : ceux qui
// les avaient les gardent, recopiés une fois dans leur équipe, où ils deviennent des personnages comme les autres.
const test = require('node:test');
const assert = require('node:assert/strict');
const { loadPanel, loadBackground, FAKE_DOM } = require('./helpers');

const J = (x) => JSON.parse(JSON.stringify(x));
const STUB = "var __toasts = []; var __undo = null; toast = (m, u) => { __toasts.push(isRaw(m) ? m.raw : String(m)); __undo = u || null; };" +
  "render = () => {}; dlog = () => {}; store = () => {}; hostProfiles = []; loreProfiles = []; teamStore = {}; settings.uiLang = 'fr'; settings.cast = [];";

test('le menu : ajouter, nommer, modifier, retirer (avec « Annuler »), six au plus', () => {
  const p = loadPanel();
  p.run(STUB);
  assert.equal(p.run('castOn()'), false);
  p.run("var __k = castAdd().key;");
  assert.match(p.run('__k'), /^perso:[a-z0-9]+$/);
  // Sans prénom, il n'est pas encore à l'antenne.
  assert.equal(p.run('teamCast().length'), 0);
  p.run("castSet(__k, { name: '  Lou  ', role: 'la voisine du studio', fiche: 'Elle passe en chaussons.', freq: 'rare', stay: 'peu', voice: 'Kore', voiceNote: 'voix vive' });");
  const lou = J(p.run('teamCast()[0]'));
  assert.deepEqual([lou.key, lou.name, lou.gender, lou.role, lou.fiche, lou.voice, lou.voiceStyle], [p.run('__k'), 'Lou', 'femme', 'la voisine du studio', 'Elle passe en chaussons.', 'Kore', 'voix vive']);
  // La fréquence et le temps au micro règlent le tirage : rare (repos de vingt heures), peu de temps.
  assert.deepEqual([lou.weight, lou.restHours, lou.mins], [1, 20, [10, 20]]);
  assert.equal(p.run('castOn()'), true);
  // Une voix inconnue, une fréquence inconnue : les valeurs d'office.
  p.run("castSet(__k, { voice: 'Inconnue', freq: 'tout le temps', stay: 'toujours' });");
  assert.deepEqual(J(p.run('[settings.cast[0].voice, settings.cast[0].freq, settings.cast[0].stay]')), ['', 'parfois', 'moment']);
  // Sans direction de voix, une direction d'office.
  p.run("castSet(__k, { voiceNote: '' });");
  assert.match(p.run('teamCast()[0].voiceStyle'), /regular of the radio station/);
  // Retirer, puis « Annuler ».
  p.run('castDelete(__k);');
  assert.equal(p.run('settings.cast.length'), 0);
  assert.equal(p.run('__toasts[__toasts.length - 1]'), 'Personnage retiré : Lou');
  p.run('__undo.fn();');
  assert.equal(p.run('teamCast()[0].name'), 'Lou');
  // Six au plus.
  p.run('for (var i = 0; i < 5; i++) castAdd();');
  assert.equal(p.run('settings.cast.length'), 6);
  assert.equal(p.run('castAdd()'), null);
  assert.equal(p.run('settings.cast.length'), 6);
  assert.match(p.run('__toasts[__toasts.length - 1]'), /^6 personnages au plus/);
  // Chaque nouveau personnage a sa clé ; une vieille sauvegarde sans clé en reçoit une qui ne bouge plus.
  assert.equal(new Set(J(p.run('settings.cast.map((c) => c.key)'))).size, 6);
  p.run("settings.cast = [{ name: 'Sans clé', role: 'r' }];");
  assert.equal(p.run('teamCast()[0].key'), p.run('teamCast()[0].key'));
  assert.match(p.run('teamCast()[0].key'), /^perso:[\w-]+$/);
});

test('recopie : les personnages d’avant la 2.50 restent dans l’équipe qui les avait, une seule fois, clés et voix gardées', () => {
  const p = loadPanel();
  // Une installation d'avant la 2.50 : Jeff & Laeti à l'antenne avec ses personnages livrés, une copie rangée, et une
  // voix choisie pour le prénom de la première.
  p.run(STUB + "Object.assign(settings, teamPack('jefflaeti').settings, { team: 'jefflaeti', teamCast: 'jefflaeti', guestVoices: { Camille: 'Kore' } }); delete settings.cast;" +
    "teamStore = { u1: { name: 'Ma régie', state: { teamCast: 'jefflaeti', hostName: 'Jeff' } }, mooddj: { name: 'Mood DJ', state: { teamCast: '' } } };");
  assert.equal(p.run('migrateCast()'), true);
  const cast = J(p.run('settings.cast'));
  assert.deepEqual(cast.map((c) => [c.key, c.name, c.gender, c.voice, c.freq, c.stay, c.first]),
    [['perso:camille', 'Camille', 'femme', 'Kore', 'souvent', 'moment', ''], ['perso:arthur', 'Arthur', 'homme', 'Algenib', 'rare', 'peu', 'Jeff']]);
  assert.match(cast[0].fiche, /Serveuse au Ty Loup/);
  assert.match(cast[0].voiceNote, /bright, quick voice of a village barmaid/);
  assert.equal(p.run('settings.teamCast'), '');
  // Le tirage est le même qu'avant : souvent (poids 5, sans repos), rare (poids 1, vingt heures de repos).
  assert.deepEqual(J(p.run('teamCast().map((c) => [c.weight, c.restHours, c.mins])')), [[5, 0, [25, 40]], [1, 20, [10, 20]]]);
  // L'équipe rangée qui les avait les garde aussi ; celle qui n'en avait pas n'en reçoit pas.
  assert.deepEqual(J(p.run('teamStore.u1.state.cast.map((c) => c.name)')), ['Camille', 'Arthur']);
  assert.equal(p.run('teamStore.u1.state.teamCast'), '');
  assert.equal(p.run('teamStore.mooddj.state.cast'), undefined);
  // Une seule fois.
  assert.equal(p.run('migrateCast()'), false);
  // Des personnages déjà créés ne sont jamais remplacés.
  p.run("settings.cast = [{ key: 'perso:lou', name: 'Lou' }]; settings.teamCast = 'jefflaeti';");
  assert.equal(p.run('migrateCast()'), false);
  assert.deepEqual(J(p.run('settings.cast.map((c) => c.name)')), ['Lou']);
  assert.equal(p.run('settings.teamCast'), '');
  // L'équipe livrée, choisie par quelqu'un d'autre : sans personnages jusqu'à la 2.70.4 ; ses quatre depuis la 2.70.5.
  assert.deepEqual(J(p.run("teamFresh(teamPack('jefflaeti')).state.cast.map((c) => c.name)")), ['Arthur', 'Camille', 'Marielle', 'Annaëlle']);
});

test('univers livré : la phrase qui nommait les personnages (2.41 à 2.49) est retirée, et un univers non retouché est remplacé', () => {
  const p = loadPanel();
  p.run(STUB + "hostMemory = { A: [], B: [], L: [] };" +
    "var __old = V2704.stationLore + ' Deux autres passent parfois au micro : Camille, la serveuse du Ty Loup, le bar de Locronan, qui les a percés à jour dès le premier soir ; et Arthur, un habitué du Ty Loup, plus rare, qui ne reste jamais longtemps.';");
  assert.equal(p.run('textPrint(__old)'), '1xarbn2:1312', 'l’univers tel qu’il était livré de la 2.41 à la 2.49');
  assert.equal(p.run('PRESET_OLD_PRINTS[textPrint(__old)]'), 'stationLore');
  // 2.70.5 : l'univers livré nomme de nouveau leurs proches, sans parler de personnages ni de micro.
  assert.doesNotMatch(p.run("teamPack('jefflaeti').settings.stationLore"), /personnage|passent parfois au micro/);
  p.run("Object.assign(settings, PRESET_JEFF_LAETI, { stationLore: __old, presetRev: 3 }); migrateTeams();");
  assert.equal(p.run('settings.stationLore'), p.run("teamPack('jefflaeti').settings.stationLore"));
  assert.equal(p.run('settings.presetRev'), p.run('PRESET_REV'));
  assert.ok(J(p.run('__toasts')).some((t) => /^L’équipe « Jeff & Laeti » a été mise à jour\./.test(t)));
  // Retouché par l'auditeur : gardé tel quel.
  p.run("Object.assign(settings, { stationLore: __old + ' Et un chat.', presetRev: 3 }); migrateTeams();");
  assert.match(p.run('settings.stationLore'), /Et un chat\.$/);
});

test('à l’antenne : un personnage du menu passe comme ceux d’avant, avec sa voix et sa fiche ; sans rôle, c’est un habitué', async () => {
  const p = loadPanel();
  p.run(STUB + "Object.assign(settings, { voiceEngine: 'gemini', duo: true, castGuests: true, geminiVoice: 'Puck', geminiVoiceB: 'Kore' }); hasGemini = true; learn.guests = {};" +
    "settings.cast = [{ key: 'perso:lou', name: 'Lou', gender: 'femme', role: '', fiche: 'Elle passe en chaussons.', voice: 'Aoede', freq: 'souvent', stay: 'moment' }];");
  const g = J(p.run("castGuest(teamCast()[0], 'arrivee')"));
  assert.deepEqual([g.cast, g.name, g.voice, g.role], ['perso:lou', 'Lou', 'Aoede', '']);
  assert.ok(g.mins >= 25 && g.mins <= 40, 'un moment : ' + g.mins + ' minutes');
  assert.equal(p.run("castOf({ cast: 'perso:lou' }).fiche"), 'Elle passe en chaussons.');
  assert.equal(p.run("castOf({ cast: 'perso:inconnu' })"), null);
  // Sa voix n'est jamais celle d'un animateur à l'antenne.
  p.run("settings.cast[0].voice = 'Kore';");
  assert.notEqual(p.run("castGuest(teamCast()[0], 'arrivee').voice"), 'Kore');
  // Les animateurs savent qu'il existe, hors de ses visites.
  assert.match(p.run('loreWithCast()'), /Personnages qui passent parfois au micro : Lou\.$/);
  // Sans rôle, l'IA le présente comme un habitué de la station, pas comme un spécialiste.
  const bg = loadBackground();
  await bg.run("writeAnnouncement({ kind: 'interlude', host: 'Alex', cohost: 'Sam', duo: true, turns: 4, next: 'X de Y', guest: { phase: 'annonce', name: 'Lou', gender: 'femme', role: '', away: 'Sam', visits: 0, cast: true, fiche: 'Elle passe en chaussons.' } })");
  const txt = bg.__calls[0].body.messages[0].content;
  assert.match(txt, /PERSONNAGE À VENIR : glisse que dans quelques minutes, Lou, une habituée de la station, passe au micro/);
  assert.doesNotMatch(txt, /Lou, spécialiste/);
});

test('l’écran : la carte des personnages dans l’onglet Animateurs, vide puis remplie, une fiche dépliée à la fois', () => {
  const p = loadPanel();
  p.run(FAKE_DOM);
  p.run(STUB + "hasKey = true; hasGemini = true; settings.voiceEngine = 'gemini'; selChanged = () => {};" +
    "var __byId = (root, id) => __walk(root, (el) => el.attrs && el.attrs.id === id, [])[0];" +
    "var __card = () => __walk(tabAnimateurs(), (el) => el.className === 'card' && el.kids[0] && el.kids[0].tag === 'h2' && __own(el.kids[0]) === 'Personnages de l’équipe', [])[0];" +
    "var __btn = (root, label) => __tag(root, 'button').find((b) => __own(b) === label);");
  // Vide : une phrase, et le bouton pour en ajouter un. Rien sur des personnages livrés.
  assert.ok(J(p.run("__cls(__card(), 'muted').map(__own)")).includes('Pas encore de personnage dans cette équipe.'));
  p.run("__btn(__card(), 'Ajouter un personnage').on.click();");
  assert.equal(p.run('settings.cast.length'), 1);
  assert.equal(p.run('castOpen'), p.run('settings.cast[0].key'));
  // Sa fiche est dépliée : on lui donne un prénom, un rôle, une fréquence.
  p.run("__byId(__card(), 'mdj-cast-0-name').on.change({ target: { value: ' Lou ' } });" +
    "__byId(__card(), 'mdj-cast-0-role').on.change({ target: { value: 'la voisine du studio' } });" +
    "__byId(__card(), 'mdj-cast-0-fiche').on.change({ target: { value: 'Elle passe en chaussons.' } });");
  assert.deepEqual(J(p.run('[settings.cast[0].name, settings.cast[0].role, settings.cast[0].fiche]')), ['Lou', 'la voisine du studio', 'Elle passe en chaussons.']);
  assert.ok(p.run("!!__byId(__card(), 'mdj-cast-0-voice')"), 'sa voix Gemini');
  assert.ok(p.run("!!__btn(__card(), 'Retirer ce personnage')"));
  // Un second personnage : sa fiche se déplie, la première se replie et montre son prénom et son rôle.
  p.run("__btn(__card(), 'Ajouter un personnage').on.click();");
  assert.equal(p.run('castOpen'), p.run('settings.cast[1].key'));
  assert.ok(!p.run("!!__byId(__card(), 'mdj-cast-0-name')"));
  assert.ok(J(p.run("__cls(__card(), 'swtitle').map(__own)")).includes('Lou'));
  assert.ok(J(p.run("__cls(__card(), 'muted').map(__own)")).includes('la voisine du studio'));
  // L'interrupteur « Ils passent au micro ».
  assert.ok(J(p.run("__cls(__card(), 'swtitle').map(__own)")).includes('Ils passent au micro'));
  // En anglais.
  p.run("settings.uiLang = 'en'; __card = () => __walk(tabAnimateurs(), (el) => el.className === 'card' && el.kids[0] && el.kids[0].tag === 'h2' && __own(el.kids[0]) === 'Team characters', [])[0];");
  assert.ok(p.run("!!__btn(__card(), 'Add a character')"));
  assert.ok(p.run("!!__btn(__card(), 'Remove this character')"));
});
