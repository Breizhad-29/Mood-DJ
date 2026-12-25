'use strict';
// 2.47 : les formules d'émission. Un menu (onglet Émission) : les formules livrées, puis celles de l'auditeur. Une
// formule garde le rythme des interventions, ce dont ils parlent, les invités, les choix de titres et l'habillage.
// Une ambiance enregistrée retient la formule du moment (pas l'équipe) ; l'historique se range dans « En cours ».
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { DIR, loadPanel } = require('./helpers');

// Un message qui contient un nom arrive déjà prêt (rawText) : on note son texte.
const STUB = "var __toasts = []; var __undo = null; toast = (m, u) => { __toasts.push(isRaw(m) ? m.raw : String(m)); __undo = u || null; }; render = () => {}; dlog = () => {}; formulaStore = {}; savedAmb = []; settings.uiLang = 'fr';";
const J = (x) => JSON.parse(JSON.stringify(x));
const last = (p) => p.run('__toasts[__toasts.length - 1]');

test('le menu des formules : quatre formules livrées, « Équilibrée » d’office, qui ne change rien aux réglages d’origine', () => {
  const p = loadPanel();
  p.run(STUB);
  assert.deepEqual(J(p.run('formulaList()')).map((f) => f.id + '|' + f.name + '|' + f.builtin),
    ['equilibre|Équilibrée|true', 'culture|Culture musicale|true', 'copains|Bande de copains|true', 'sobre|Sobre|true']);
  assert.equal(p.run('formulaId()'), 'equilibre');
  // La formule d'origine, c'est exactement une installation neuve.
  assert.equal(p.run("sameShow(formulaFresh(formulaPack('equilibre')), DEFAULT_SETTINGS)"), true);
  for (const pack of J(p.run('FORMULA_PACKS'))) {
    assert.ok(pack.desc.length > 40, pack.id);
    for (const k of Object.keys(pack.settings)) assert.ok(p.run('SHOW_KEYS').includes(k), pack.id + ' règle « ' + k + ' », qui n’est pas un réglage d’émission');
    const m = pack.settings.talkMix;
    if (m) {
      assert.equal(Object.values(m).reduce((a, b) => a + b, 0), 100, pack.id);
      for (const v of Object.values(m)) assert.equal(v % 5, 0, pack.id);
    }
  }
  // Les formules livrées ne sont pas des copies l'une de l'autre.
  const fresh = J(p.run('FORMULA_PACKS.map((x) => JSON.stringify(formulaFresh(x)))'));
  assert.equal(new Set(fresh).size, 4);
  // Une formule et une équipe ne se marchent pas dessus : aucun réglage en commun.
  assert.deepEqual(J(p.run('SHOW_KEYS.filter((k) => TEAM_KEYS.includes(k))')), []);
  // Tout réglage d'émission existe dans les réglages d'origine.
  assert.deepEqual(J(p.run('SHOW_KEYS.filter((k) => !(k in DEFAULT_SETTINGS))')), []);
});

test('changer de formule : celle qu’on quitte est rangée telle quelle, celle qu’on choisit revient comme on l’a laissée', () => {
  const p = loadPanel();
  p.run(STUB + "Object.assign(settings, { formula: 'equilibre', hostName: 'Zoé', radioFreq: 'every', interludes: 40, guestFreq: 30 }); settings.talkMix = { titres: 10, anecdotes: 10, discussions: 10, jeux: 10, bavardage: 60 };");
  assert.equal(p.run("switchFormula('sobre')"), true);
  assert.equal(p.run('settings.formula'), 'sobre');
  assert.equal(p.run('settings.radioFreq'), 'third');
  assert.equal(p.run('ilPct()'), 0);
  assert.equal(p.run('guestEvery()'), 0);
  assert.equal(p.run('pickPct()'), 0);
  assert.equal(p.run('settings.sfx'), false);
  assert.deepEqual(J(p.run('talkMix()')), { titres: 60, anecdotes: 30, discussions: 10, jeux: 0, bavardage: 0 });
  assert.equal(p.run('settings.hostName'), 'Zoé', 'l’équipe ne bouge pas');
  assert.equal(last(p), 'Formule d’émission : Sobre');
  // On la retouche…
  p.run('settings.interludes = 10;');
  // … retour à la première : elle revient comme on l'avait laissée, retouches comprises.
  p.run("switchFormula('equilibre')");
  assert.equal(p.run('settings.radioFreq'), 'every');
  assert.equal(p.run('ilPct()'), 40);
  assert.equal(p.run('guestEvery()'), 30);
  assert.deepEqual(J(p.run('talkMix()')), { titres: 10, anecdotes: 10, discussions: 10, jeux: 10, bavardage: 60 });
  // … et la seconde aussi.
  p.run("switchFormula('sobre')");
  assert.equal(p.run('ilPct()'), 10);
  assert.equal(p.run('formulaChanged()'), true);
  // Annuler : les réglages ET le rangement reviennent.
  p.run('__undo.fn()');
  assert.equal(p.run('settings.formula'), 'equilibre');
  assert.equal(p.run('ilPct()'), 40);
  // Une formule inconnue, ou celle déjà à l'antenne : rien ne bouge.
  assert.equal(p.run("switchFormula('nimporte')"), false);
  assert.equal(p.run("switchFormula('equilibre')"), false);
});

test('une formule livrée se remet à neuf ; « Remettre à neuf » n’est proposé que si elle a changé', () => {
  const p = loadPanel();
  p.run(STUB + "switchFormula('culture');");
  assert.equal(p.run('formulaChanged()'), false);
  assert.equal(p.run('guestEvery()'), 45);
  p.run("settings.guestFreq = 0; settings.talkMix = { titres: 100, anecdotes: 0, discussions: 0, jeux: 0, bavardage: 0 };");
  assert.equal(p.run('formulaChanged()'), true);
  p.run('resetFormula()');
  assert.equal(p.run('formulaChanged()'), false);
  assert.equal(p.run('guestEvery()'), 45);
  assert.deepEqual(J(p.run('talkMix()')), { titres: 20, anecdotes: 55, discussions: 20, jeux: 5, bavardage: 0 });
  assert.equal(last(p), 'Formule remise à neuf : Culture musicale');
  p.run('__undo.fn()');
  assert.equal(p.run('guestEvery()'), 0);
});

test('mes formules : enregistrer sous un nom, retrouver, supprimer (avec retour à la formule d’origine)', () => {
  const p = loadPanel();
  p.run(STUB + "settings.interludes = 35; settings.guestFreq = 20;");
  p.prompt = () => '  Soirée   calme ';
  p.run('newFormula()');
  const id = p.run('settings.formula');
  assert.match(id, /^f/);
  assert.equal(p.run('formulaName(settings.formula)'), 'Soirée calme');
  assert.deepEqual(J(p.run('formulaList()')).map((f) => f.name + '|' + f.builtin).slice(4), ['Soirée calme|false']);
  assert.equal(last(p), 'Formule enregistrée : Soirée calme');
  // Le même nom une seconde fois, ou celui d'une formule livrée : refusé.
  p.run('newFormula()');
  assert.match(last(p), /porte déjà ce nom/);
  p.prompt = () => 'sobre';
  p.run('newFormula()');
  assert.match(last(p), /porte déjà ce nom/);
  assert.equal(p.run('userFormulaIds().length'), 1);
  // Annuler la saisie : rien.
  p.prompt = () => null;
  p.run('newFormula()');
  assert.equal(p.run('userFormulaIds().length'), 1);
  // On passe à une formule livrée, puis on revient : ses réglages sont là.
  p.run("switchFormula('sobre')");
  assert.equal(p.run('ilPct()'), 0);
  p.run("switchFormula('" + id + "')");
  assert.equal(p.run('ilPct()'), 35);
  assert.equal(p.run('guestEvery()'), 20);
  // Supprimée pendant qu'elle est à l'antenne : la formule d'origine prend le relais.
  p.run("deleteFormula('" + id + "')");
  assert.equal(p.run('settings.formula'), 'equilibre');
  assert.equal(p.run('userFormulaIds().length'), 0);
  assert.equal(last(p), 'Formule supprimée : Soirée calme');
  p.run('__undo.fn()');
  assert.equal(p.run('settings.formula'), id);
  assert.equal(p.run('ilPct()'), 35);
  assert.equal(p.run('userFormulaIds().length'), 1);
  // Une formule livrée ne se supprime pas.
  p.run("deleteFormula('culture')");
  assert.equal(p.run("!!formulaPack('culture')"), true);
});

test('mise à jour : les réglages déjà faits deviennent « Ma formule », une installation neuve prend la formule d’origine', () => {
  // Installation neuve.
  let p = loadPanel();
  p.run(STUB);
  assert.equal(p.run('migrateFormulas(false)'), true);
  assert.equal(p.run('settings.formula'), 'equilibre');
  assert.equal(p.run('userFormulaIds().length'), 0);
  assert.equal(p.run('migrateFormulas(false)'), false, 'une seule fois');
  // Réglages d'avant la mise à jour, qui ne ressemblent à aucune formule livrée : gardés tels quels, sous un nom.
  p = loadPanel();
  p.run(STUB + "settings.radioFreq = 'every'; settings.interludes = 45; settings.talkMix = { titres: 0, anecdotes: 50, discussions: 50, jeux: 0, bavardage: 0 };");
  const before = JSON.stringify(p.run('formulaSnapshot()'));
  p.run('migrateFormulas(true)');
  assert.equal(p.run('formulaName(settings.formula)'), 'Ma formule');
  assert.equal(JSON.stringify(p.run('formulaSnapshot()')), before, 'aucun réglage ne change à la mise à jour');
  assert.equal(JSON.stringify(p.run('formulaStore[settings.formula].state')), before);
  // Une sauvegarde d'avant la 2.47 restaurée par-dessus : les mêmes réglages reprennent la même formule ; d'autres
  // réglages donnent une seconde formule, sous un nom qui n'est pas déjà pris.
  p.run("settings.formula = ''; migrateFormulas(true)");
  assert.equal(p.run('userFormulaIds().length'), 1);
  assert.equal(p.run('formulaName(settings.formula)'), 'Ma formule');
  p.run("settings.formula = ''; settings.interludes = 5; migrateFormulas(true)");
  assert.equal(p.run('userFormulaIds().length'), 2);
  assert.equal(p.run('formulaName(settings.formula)'), 'Ma formule 2');
  // Réglages d'origine jamais touchés : c'est la formule d'origine, sans doublon.
  p = loadPanel();
  p.run(STUB);
  p.run('migrateFormulas(true)');
  assert.equal(p.run('settings.formula'), 'equilibre');
  assert.equal(p.run('userFormulaIds().length'), 0);
  // content.js fait ce rattachement au chargement, après celui des équipes.
  const content = fs.readFileSync(path.join(DIR, 'content.js'), 'utf8');
  assert.ok(content.indexOf('migrateFormulas(settingsExisted)') > content.indexOf('migrateTeams()'));
  // Les formules de l'auditeur sont gardées, et partent dans la sauvegarde.
  const etat = fs.readFileSync(path.join(DIR, 'mdj-etat.js'), 'utf8');
  assert.match(etat, /formulaStore = cleanFormulas\(d\.showFormulas\)/);
  assert.ok(J(p.run('BACKUP_KEYS')).includes('showFormulas'));
});

test('une ambiance enregistrée retient la formule du moment, et la ramène avec elle', () => {
  const p = loadPanel();
  p.run(STUB + "switchFormula('copains', true); sel.style = 'rock';");
  p.run("saveAmbiance('Apéro')");
  assert.equal(p.run('savedAmb[0].formula'), 'copains');
  assert.equal(p.run("'team' in savedAmb[0]"), false, 'l’ambiance ne retient pas l’équipe');
  // Plus tard, sur une autre formule : charger l'ambiance ramène la sienne.
  p.run("switchFormula('sobre', true); settings.interludes = 5;");
  p.run('loadAmbiance(savedAmb[0])');
  assert.equal(p.run('settings.formula'), 'copains');
  assert.equal(p.run('pickPct()'), 25);
  assert.equal(last(p), 'Ambiance « Apéro » chargée. Formule d’émission : Bande de copains.');
  assert.equal(p.run('__undo.label'), 'Garder ma formule');
  // « Garder ma formule » : la formule d'avant revient, avec ses retouches ; l'ambiance, elle, reste chargée.
  p.run('__undo.fn()');
  assert.equal(p.run('settings.formula'), 'sobre');
  assert.equal(p.run('ilPct()'), 5);
  assert.equal(p.run('sel.style'), 'rock');
  // Déjà sur la bonne formule : le message habituel, avec « Lancer ».
  p.run("switchFormula('copains', true); loadAmbiance(savedAmb[0])");
  assert.equal(last(p), 'Ambiance « Apéro » chargée.');
  assert.equal(p.run('__undo.label'), 'Lancer');
  // Une ambiance d'avant la 2.47 (sans formule) : la formule du moment est gardée.
  p.run("switchFormula('sobre', true); loadAmbiance({ name: 'Vieille', sel: clone(ambSnap(sel)) })");
  assert.equal(p.run('settings.formula'), 'sobre');
  assert.equal(p.run('__undo.label'), 'Lancer');
  // Sa formule a été supprimée depuis : on le dit, sans rien changer.
  p.run("loadAmbiance({ name: 'Orpheline', sel: clone(ambSnap(sel)), formula: 'fdisparue' })");
  assert.equal(p.run('settings.formula'), 'sobre');
  assert.match(last(p), /Sa formule d’émission n’existe plus/);
});

test('historique : rangé dans « En cours », chaque émission garde sa formule', () => {
  const p = loadPanel();
  p.run(STUB + "showHistory = []; switchFormula('culture', true);");
  p.run("recordShow({ id: 's1', startedAt: 1, sel: clone(sel), mode: 'continu', played: [{ artist: 'A', title: 'T', videoId: 'v' }], current: null })");
  assert.equal(p.run('showHistory[0].formula'), 'culture');
  assert.equal(p.run('showHistory[0].formulaName'), 'Culture musicale');
  const ui = fs.readFileSync(path.join(DIR, 'mdj-ui.js'), 'utf8');
  // Un ancien lien vers l'onglet Historique mène à sa vue, dans « En cours ».
  assert.match(ui, /if \(tab === 'historique'\) \{ tab = 'encours'; liveView = 'historique'; \}/);
  // 2.72.0 : le bilan d'antenne, troisième vue d'« En cours ».
  assert.match(ui, /content = liveView === 'historique' \? tabHistorique\(\) : liveView === 'bilan' \? tabBilan\(\) : tabEnCours\(\);/);
  assert.match(ui, /tab === 'emission'\) content = tabEmission\(\);/);
  const tabs = fs.readFileSync(path.join(DIR, 'mdj-ui-onglets.js'), 'utf8');
  for (const fn of ['function tabEnCours()', 'function tabHistorique()']) {
    const i = tabs.indexOf(fn);
    assert.ok(i > 0 && tabs.slice(i, i + 400).includes('body.appendChild(liveNav());'), fn);
  }
  assert.match(tabs, /recallFormula\(e\.formula, /);
  // Lancer une émission montre le direct, pas l'historique laissé ouvert.
  assert.match(fs.readFileSync(path.join(DIR, 'mdj-moteur.js'), 'utf8'), /tab = 'encours'; liveView = 'direct';/);
});

test('écran : la formule se choisit en tête de l’onglet Émission et dans l’onglet Ambiance ; la grille reprend celle de l’ambiance', () => {
  const reg = fs.readFileSync(path.join(DIR, 'mdj-ui-reglages.js'), 'utf8');
  assert.match(reg, /id: 'mdj-formula'[^\n]*onchange: \(e\) => switchFormula\(e\.target\.value\)/);
  assert.match(reg, /function tabEmission\(\)/);
  assert.ok(!/MIX_PRESETS/.test(reg), 'les répartitions toutes prêtes sont devenues les formules');
  const tabs = fs.readFileSync(path.join(DIR, 'mdj-ui-onglets.js'), 'utf8');
  assert.match(tabs, /pickSelect\('mdj-amb-team'/);
  assert.match(tabs, /pickSelect\('mdj-amb-formula'/);
  const radio = fs.readFileSync(path.join(DIR, 'mdj-radio.js'), 'utf8');
  assert.match(radio, /if \(amb && formulaKnown\(amb\.formula\) && amb\.formula !== formulaId\(\)\) \{ switchFormula\(amb\.formula, true\);/);
});

test('la formule en une ligne (onglet Ambiance), dans les deux langues', () => {
  const p = loadPanel();
  p.run(STUB);
  assert.equal(p.run('formulaLine()'), 'Ils parlent un titre sur trois · anecdotes 30 %, discussions 25 % · un invité toutes les 60 min environ');
  p.run("switchFormula('sobre', true)");
  assert.equal(p.run('formulaLine()'), 'Ils parlent un titre sur trois · présentations 60 %, anecdotes 30 % · pas d’invité');
  p.run("settings.uiLang = 'en'; switchFormula('copains', true)");
  assert.equal(p.run('uiIsEnglish()'), true);
  assert.equal(p.run('formulaLine()'), 'They speak on every track · chit-chat 40 %, music talk 30 % · a guest about every 120 min');
  // Le nom d'une formule livrée se traduit ; celui d'une formule de l'auditeur reste tel qu'il l'a écrit.
  assert.equal(p.run("formulaShown('equilibre')"), 'Balanced');
  p.prompt = () => 'Ma formule du soir';
  p.run('newFormula()');
  assert.equal(p.run('formulaShown(settings.formula)'), 'Ma formule du soir');
});
