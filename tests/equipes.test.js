'use strict';
// 2.44 : les équipes d'animateurs. Un seul menu (onglet Animateurs) : l'équipe de la maison, les équipes livrées,
// puis celles de l'auditeur. Chaque équipe garde ses animateurs, sa relation, son univers, ses voix, ses personnages
// et ses souvenirs. Hors du fichier qui décrit les équipes livrées, plus rien ne nomme leurs animateurs.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { DIR, loadPanel } = require('./helpers');

// Un message qui contient un nom arrive déjà prêt (rawText), dans la langue de l'interface : on note son texte, en français.
const STUB = "var __toasts = []; var __undo = null; toast = (m, u) => { __toasts.push(isRaw(m) ? m.raw : String(m)); __undo = u || null; }; render = () => {}; dlog = () => {}; hostProfiles = []; loreProfiles = []; teamStore = {}; settings.uiLang = 'fr';";

test('les animateurs et personnages d’une équipe livrée ne sont nommés que dans mdj-equipes.js', () => {
  const NAMES = /\b(Jeff|Laeti|Laeticia|Marielle|Annaëlle|Annaelle|Camille|Arthur|Ty Loup|Locronan)\b/;
  // Tout ce que l'extension charge ou affiche, sauf le fichier des équipes, le catalogue de musique (des artistes
  // portent ces prénoms) et l'historique des versions.
  const skip = new Set(['mdj-equipes.js', 'catalog.js', 'LISEZMOI.txt', 'GUIDE-EN.md']);
  const files = fs.readdirSync(DIR).filter((f) => /\.(js|html|css|json)$/.test(f) && !skip.has(f));
  assert.ok(files.includes('background.js') && files.includes('i18n-en.js') && files.includes('mdj-ui-reglages.js'));
  for (const f of files) {
    const hit = fs.readFileSync(path.join(DIR, f), 'utf8').split('\n').map((l, i) => [i + 1, l]).filter(([, l]) => NAMES.test(l))[0];
    assert.ok(!hit, f + ':' + (hit ? hit[0] + ' : ' + hit[1].trim().slice(0, 110) : ''));
  }
  // Le fichier des équipes est chargé avant celui qui s'en sert.
  const order = JSON.parse(fs.readFileSync(path.join(DIR, 'manifest.json'), 'utf8')).content_scripts.find((c) => c.js.includes('content.js')).js;
  assert.ok(order.indexOf('mdj-equipes.js') > 0 && order.indexOf('mdj-equipes.js') < order.indexOf('mdj-animateurs.js'));
});

test('le menu des équipes : la maison d’abord, les équipes livrées, puis celles de l’auditeur', () => {
  const p = loadPanel();
  p.run(STUB);
  assert.equal(p.run('TEAM_DEFAULT'), 'mooddj');
  assert.deepEqual(JSON.parse(JSON.stringify(p.run('teamList()'))).map((t) => t.id + '|' + t.name + '|' + t.builtin), ['mooddj|Mood DJ|true', 'jefflaeti|Jeff & Laeti|true']);
  assert.equal(p.run('teamId()'), 'mooddj');
  // Chaque équipe livrée se décrit dans les deux langues de l'interface.
  for (const t of JSON.parse(JSON.stringify(p.run('TEAM_PACKS.map((x) => x.desc)')))) assert.ok(t.fr.length > 40 && t.en.length > 40);
  // 2.50 : aucune équipe livrée n'avait de personnages. 2.70.5 (choix de l'auteur) : Jeff & Laeti arrivent avec les
  // quatre personnages de leur histoire, et leur description le dit ; l'équipe de la maison n'en a toujours pas.
  assert.deepEqual(JSON.parse(JSON.stringify(p.run('TEAM_PACKS.map((x) => (x.settings.cast || []).length)'))), [0, 4]);
  const desc = JSON.parse(JSON.stringify(p.run('TEAM_PACKS.map((x) => x.desc.fr + " " + x.desc.en)')));
  assert.doesNotMatch(desc[0], /personnage|character/i);
  assert.match(desc[1], /quatre personnages[^]*four characters/);
});

test('changer d’équipe : celle qu’on quitte est rangée telle quelle, celle qu’on choisit revient comme on l’a laissée', () => {
  const p = loadPanel();
  p.run(STUB + "Object.assign(settings, { hostName: 'Alex', cohostName: 'Sam', hostPersona: 'Aime le funk.', cohostPersona: 'Aime le jazz.', duo: true, team: 'mooddj', cast: [] });" +
    "hostMemory = { A: [{ t: 'Alex a raté son train.', at: 1 }], B: [], L: [] };");
  p.run("switchTeam('jefflaeti')");
  assert.equal(p.run('settings.team'), 'jefflaeti');
  assert.equal(p.run('settings.hostName'), 'Jeff');
  assert.equal(p.run('settings.cohostName'), 'Laeti');
  assert.equal(p.run('settings.duoRelation'), p.run("teamPack('jefflaeti').settings.duoRelation"));
  assert.ok(p.run('settings.duoRelation').length > 500);
  // 2.70.5 : l'équipe arrive avec ses quatre personnages (2.50 à 2.70.4 : sans).
  assert.deepEqual(JSON.parse(JSON.stringify(p.run('teamCast().map((c) => c.name)'))), ['Arthur', 'Camille', 'Marielle', 'Annaëlle']);
  assert.equal(p.run('castOn()'), true);
  assert.equal(p.run('settings.presetRev'), p.run("teamPack('jefflaeti').rev"));
  assert.deepEqual(JSON.parse(JSON.stringify(p.run('hostMemory'))), { A: [], B: [], L: [] }, 'une équipe arrive avec ses propres souvenirs');
  assert.match(p.run('__toasts[__toasts.length - 1]'), /^Équipe à l’antenne : Jeff & Laeti$/);
  // On la personnalise (un personnage de plus) et elle vit sa vie…
  p.run("settings.hostVoiceNote = 'plus lent'; hostMemory.B = [{ t: 'Un souvenir de la régie.', at: 2 }]; castSet(castAdd().key, { name: 'Lou', role: 'la voisine du studio' });");
  assert.equal(p.run('teamCast().length'), 5);
  // … puis retour à la maison : on retrouve Alex, sa fiche et son souvenir.
  p.run("switchTeam('mooddj')");
  assert.equal(p.run('settings.hostName'), 'Alex');
  assert.equal(p.run('settings.hostPersona'), 'Aime le funk.');
  assert.deepEqual(JSON.parse(JSON.stringify(p.run('settings.cast'))), [], 'le personnage reste avec son équipe');
  assert.equal(p.run('castOn()'), false);
  assert.equal(p.run('hostMemory.A[0].t'), 'Alex a raté son train.');
  // Et l'autre équipe est restée comme on l'avait laissée.
  p.run("switchTeam('jefflaeti')");
  assert.equal(p.run('settings.hostVoiceNote'), 'plus lent');
  assert.equal(p.run('hostMemory.B[0].t'), 'Un souvenir de la régie.');
  assert.deepEqual(JSON.parse(JSON.stringify(p.run('teamCast().map((c) => c.name + "|" + c.role)'))).slice(-1), ['Lou|la voisine du studio']);
  // « Annuler » remet l'équipe d'avant, avec ses réglages et ses souvenirs.
  p.run("switchTeam('mooddj'); __undo.fn();");
  assert.equal(p.run('settings.team'), 'jefflaeti');
  assert.equal(p.run('settings.hostName'), 'Jeff');
  assert.equal(p.run('hostMemory.B[0].t'), 'Un souvenir de la régie.');
  // Une équipe inconnue, ou celle déjà à l'antenne : rien ne bouge.
  p.run("var __n = __toasts.length; switchTeam('inconnue'); switchTeam('jefflaeti');");
  assert.equal(p.run('__toasts.length'), p.run('__n'));
  // Ce qui n'est pas à l'équipe ne change pas avec elle.
  assert.ok(!p.run('TEAM_KEYS').includes('radioFreq') && !p.run('TEAM_KEYS').includes('chat') && !p.run('TEAM_KEYS').includes('theme'));
});

test('enregistrer comme nouvelle équipe, la retrouver dans le menu, la supprimer', () => {
  const p = loadPanel();
  p.run(STUB + "var __name = 'Les Noctambules'; prompt = () => __name;" +
    "Object.assign(settings, { hostName: 'Nora', cohostName: 'Paul', hostPersona: 'Aime la nuit.', duo: true, team: 'mooddj', cast: [] }); hostMemory = { A: [{ t: 'Nora veille tard.', at: 1 }], B: [], L: [] };");
  p.run('newTeam()');
  const id = p.run('settings.team');
  assert.match(id, /^u/);
  assert.deepEqual(JSON.parse(JSON.stringify(p.run('teamList()'))).map((t) => t.name), ['Mood DJ', 'Jeff & Laeti', 'Les Noctambules']);
  assert.equal(p.run('teamId()'), id);
  assert.equal(p.run('teamName(teamId())'), 'Les Noctambules');
  // Le même nom une seconde fois, ou celui d'une équipe livrée : refusé.
  p.run('newTeam()');
  assert.match(p.run('__toasts[__toasts.length - 1]'), /porte déjà ce nom/);
  p.run("__name = 'mood dj'; newTeam();");
  assert.equal(p.run('teamList().length'), 3);
  // Aller voir ailleurs et revenir : Nora et son souvenir sont là.
  p.run("switchTeam('jefflaeti'); switchTeam('" + id + "');");
  assert.equal(p.run('settings.hostName'), 'Nora');
  assert.equal(p.run('hostMemory.A[0].t'), 'Nora veille tard.');
  // Une équipe enregistrée à partir d'une autre garde les personnages qu'on lui a donnés.
  p.run("switchTeam('jefflaeti'); castSet(castAdd().key, { name: 'Lou' }); __name = 'Ma régie'; newTeam();");
  assert.deepEqual(JSON.parse(JSON.stringify(p.run('teamCast().map((c) => c.name)'))), ['Arthur', 'Camille', 'Marielle', 'Annaëlle', 'Lou']);
  assert.equal(p.run('castOn()'), true);
  const copy = p.run('settings.team');
  // Supprimer l'équipe à l'antenne : la maison prend le relais ; « Annuler » la fait revenir.
  p.run("deleteTeam('" + copy + "')");
  assert.equal(p.run('settings.team'), 'mooddj');
  assert.equal(p.run('teamList().length'), 3);
  p.run('__undo.fn()');
  assert.equal(p.run('settings.team'), copy);
  assert.equal(p.run('teamList().length'), 4);
  // Une équipe livrée ne se supprime pas ; elle se remet à neuf.
  p.run("deleteTeam('jefflaeti'); switchTeam('jefflaeti'); settings.hostPersona = 'réécrite'; hostMemory.A = [{ t: 'x', at: 1 }]; resetTeam();");
  assert.equal(p.run('teamList().length'), 4);
  assert.equal(p.run('settings.hostPersona'), p.run("teamPack('jefflaeti').settings.hostPersona"));
  assert.equal(p.run('hostMemory.A.length'), 0);
});

test('première fois avec les équipes : les réglages d’avant sont rattachés à la bonne', () => {
  // Rien n'a été renommé : l'équipe de la maison.
  let p = loadPanel();
  p.run(STUB + 'settings.team = undefined; migrateTeams();');
  assert.equal(p.run('settings.team'), 'mooddj');
  assert.equal(p.run('settings.teamCast'), '');
  assert.equal(p.run('Object.keys(teamStore).length'), 0);
  // Les animateurs d'une équipe livrée (même inversés) : c'est elle, avec ses personnages.
  p = loadPanel();
  p.run(STUB + "const P = teamPack('jefflaeti').settings; Object.assign(settings, P, { hostName: 'Laeti', cohostName: 'Jeff', hostPersona: P.cohostPersona, cohostPersona: P.hostPersona, presetRev: 3 }); settings.team = undefined; settings.teamCast = ''; migrateTeams();");
  assert.equal(p.run('settings.team'), 'jefflaeti');
  assert.equal(p.run('settings.teamCast'), 'jefflaeti');
  assert.equal(p.run('settings.hostName'), 'Laeti', 'rien d’autre ne bouge');
  assert.equal(p.run('__toasts.length'), 0);
  // Des animateurs à soi : une équipe à leurs noms, avec leurs fiches et leurs souvenirs.
  p = loadPanel();
  p.run(STUB + "Object.assign(settings, { hostName: 'Nora', cohostName: 'Paul', hostPersona: 'Aime la nuit.', duo: true }); hostMemory = { A: [{ t: 'Nora veille tard.', at: 1 }], B: [], L: [] }; settings.team = undefined; migrateTeams();");
  const id = p.run('settings.team');
  assert.match(id, /^u/);
  assert.equal(p.run('teamName(settings.team)'), 'Nora & Paul');
  assert.equal(p.run("teamStore['" + id + "'].state.hostPersona"), 'Aime la nuit.');
  assert.equal(p.run("teamStore['" + id + "'].mem.A[0].t"), 'Nora veille tard.');
  // Seul à l'antenne : l'équipe porte son prénom.
  p = loadPanel();
  p.run(STUB + "Object.assign(settings, { hostName: 'Nora', duo: false }); settings.team = undefined; migrateTeams();");
  assert.equal(p.run('teamName(settings.team)'), 'Nora');
  // Déjà rattaché : rien ne change.
  p.run("var __t = settings.team; migrateTeams();");
  assert.equal(p.run('settings.team'), p.run('__t'));
  assert.equal(p.run('Object.keys(teamStore).length'), 1);
});

test('les équipes sont gardées, sauvegardées et relues proprement', () => {
  const etat = fs.readFileSync(path.join(DIR, 'mdj-etat.js'), 'utf8');
  assert.match(etat, /const BACKUP_KEYS = \[[^\]]*'hostTeams'/);
  assert.match(etat, /teamStore = cleanTeams\(d\.hostTeams\);/);
  const p = loadPanel();
  const clean = JSON.parse(JSON.stringify(p.run("cleanTeams({ u1: { name: 'Ok', state: { hostName: 'A' }, mem: {} }, u2: { name: '', state: {} }, u3: { name: 'Sans état' }, u4: null })")));
  assert.deepEqual(Object.keys(clean), ['u1']);
  assert.deepEqual(JSON.parse(JSON.stringify(p.run('cleanTeams(null)'))), {});
  // Une équipe rangée à l'envers ou incomplète ne casse pas le chargement : les réglages d'origine comblent les trous.
  p.run(STUB + "teamStore = { u1: { name: 'Bancale', state: { hostName: 'Zoé' }, mem: null } }; settings.team = 'mooddj'; switchTeam('u1');");
  assert.equal(p.run('settings.hostName'), 'Zoé');
  assert.equal(p.run('settings.cohostName'), p.run('DEFAULT_SETTINGS.cohostName'));
  assert.deepEqual(JSON.parse(JSON.stringify(p.run('hostMemory'))), { A: [], B: [], L: [] });
});

test('navigation : cinq onglets, Animateurs et Émission sortis des Réglages, quatre rubriques de réglages', () => {
  const ui = fs.readFileSync(path.join(DIR, 'mdj-ui.js'), 'utf8');
  assert.match(ui, /const T = \[\['ambiance', 'Ambiance'\], \['encours', 'En cours'\], \['animateurs', 'Animateurs'\], \['emission', 'Émission'\], \['reglages', 'Réglages'\]\];/);
  assert.match(ui, /tab === 'animateurs'\) content = tabAnimateurs\(\);/);
  const reg = fs.readFileSync(path.join(DIR, 'mdj-ui-reglages.js'), 'utf8');
  const ids = [...reg.slice(reg.indexOf('function tabReglages()')).matchAll(/^\s{4}\['([a-z]+)', /gm)].map((m) => m[1]);
  assert.deepEqual(ids, ['cles', 'son', 'lecture', 'general']); // 2.71.0 : « IA et clés » en premier
  // L'équipe se choisit dans un menu déroulant, en tête de l'onglet Animateurs.
  assert.match(reg, /id: 'mdj-team'[^\n]*onchange: \(e\) => switchTeam\(e\.target\.value\)/);
  assert.match(reg, /function tabAnimateurs\(\)/);
});

test('thèmes : deux palettes complètes, aucune couleur en dur hors des palettes', () => {
  const p = loadPanel();
  const vars = (t) => [...String(t).matchAll(/(--[a-z0-9-]+):/g)].map((m) => m[1]).sort();
  const dark = vars(p.run('MDJ_DARK'));
  const light = vars(p.run('MDJ_LIGHT'));
  assert.deepEqual(dark, light, 'les deux palettes définissent les mêmes couleurs');
  assert.ok(dark.includes('--bg') && dark.includes('--text') && dark.includes('--red') && dark.includes('--card'));
  // Couleurs de YouTube : fonds #0f0f0f et clair, texte #f1f1f1 et #0f0f0f, rouge #ff0000.
  assert.match(p.run('MDJ_DARK'), /--bg: #0f0f0f;.*--text: #f1f1f1;.*--red: #ff0000;/s);
  assert.match(p.run('MDJ_LIGHT'), /--text: #0f0f0f;.*--red: #ff0000;/s);
  const css = String(p.run('MDJ_CSS')).replace(p.run('MDJ_DARK'), '').split(p.run('MDJ_LIGHT')).join('');
  const hard = css.match(/#[0-9a-fA-F]{3,8}\b/g) || [];
  assert.deepEqual(hard, [], 'couleurs en dur : ' + hard.slice(0, 8).join(' '));
  // Chaque couleur utilisée existe dans les palettes.
  const used = new Set([...css.matchAll(/var\((--[a-z0-9-]+)/g)].map((m) => m[1]));
  for (const v of used) if (!['--n'].includes(v)) assert.ok(dark.includes(v), v + ' n’est pas dans les palettes');
  assert.match(css, /\.root\[data-theme="clair"\]/);
  assert.match(css, /@media \(prefers-color-scheme: light\) \{ \.root\[data-theme="auto"\]/);
  // Le réglage : automatique d'office, puis clair ou sombre.
  assert.equal(p.run('DEFAULT_SETTINGS.theme'), 'auto');
  assert.equal(p.run('themeSetting()'), 'auto');
  p.run("settings.theme = 'clair';");
  assert.equal(p.run('themeSetting()'), 'clair');
  p.run("settings.theme = 'rose';");
  assert.equal(p.run('themeSetting()'), 'auto');
  // Les pages de l'extension suivent le même thème.
  for (const f of ['options.html', 'legal.html', 'legal.en.html', 'popup.html']) assert.match(fs.readFileSync(path.join(DIR, f), 'utf8'), /<script src="theme-page\.js"><\/script>/, f);
  const pages = fs.readFileSync(path.join(DIR, 'pages.css'), 'utf8');
  assert.match(pages, /:root\[data-theme="clair"\]/);
  assert.match(pages, /prefers-color-scheme: light/);
});
