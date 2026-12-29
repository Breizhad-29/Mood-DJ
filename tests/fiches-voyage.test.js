'use strict';
// 2.70.5 : demande de l'auteur du 12 décembre. Les fiches de l'équipe livrée sont revues d'après le Codex des
// personnages et le manuscrit de son roman (traits, relation, gestes plutôt que mots), puis l'histoire du roman entre
// dans l'univers de la radio, qui se place après le premier stream de l'interview. L'équipe arrive de nouveau avec
// les quatre personnages de son histoire, et une installation qui avait les textes de la 2.70.4 est mise à jour.
const test = require('node:test');
const assert = require('node:assert/strict');
const { loadPanel } = require('./helpers');

const J = (x) => JSON.parse(JSON.stringify(x));
const STUB = "var __toasts = []; toast = (m) => { __toasts.push(isRaw(m) ? m.raw : String(m)); }; render = () => {}; dlog = () => {}; setTimeout = (f) => f();" +
  "hostProfiles = []; loreProfiles = []; teamStore = {}; hostMemory = { A: [], B: [], L: [] }; settings.uiLang = 'fr';";

test('les fiches tiennent dans les champs de l’onglet Animateurs, et Mood DJ les lit', () => {
  const p = loadPanel();
  const S = J(p.run("teamPack('jefflaeti').settings"));
  // Les limites des champs (mdj-ui-reglages.js) : fiche 2 500, parcours 2 000, univers 1 500, relation 4 000.
  for (const [k, max] of [['hostPersona', 2500], ['cohostPersona', 2500], ['hostLore', 2000], ['cohostLore', 2000], ['stationLore', 1500], ['duoRelation', 4000]]) {
    assert.ok(S[k].length <= max, k + ' : ' + S[k].length + ' > ' + max);
  }
  // Quatre running gags, dont le grand saut ; l'accoutrement suit le marché d'Anna.
  const gags = J(p.run("fileGags(teamPack('jefflaeti').settings.duoRelation)"));
  assert.equal(gags.length, 4);
  assert.match(gags[0], /^l’accoutrement \(Jeff doit le raconter à Laeti/);
  assert.match(gags[3], /^le grand saut/);
  // Plus de petites facettes à faire tourner (16 avant).
  assert.ok(p.run("fileFacets(teamPack('jefflaeti').settings.hostPersona, 'A').length + fileFacets(teamPack('jefflaeti').settings.cohostPersona, 'B').length") >= 24);
  // Leurs expressions fétiches restent reconnues, et les mots de leurs blagues sont protégés.
  p.run("Object.assign(settings, teamPack('jefflaeti').settings);");
  const offered = J(p.run('sayingsOf().filter((x) => x.offer).map((x) => x.text)'));
  for (const t of ['Oki-doki', 'C’est cadeau. Service public.', 'Pas mal.', 'Attends, attends…', 'Ça sent le dossier très lourd']) assert.ok(offered.includes(t), t);
  const words = J(p.run('[...privateJokeWords()]'));
  for (const w of ['accoutrement', 'chewing-gum', 'vertige', 'camille']) assert.ok(words.includes(w), w);
});

test('les traits du roman, et des gestes plutôt que des mots', () => {
  const p = loadPanel();
  const S = J(p.run("teamPack('jefflaeti').settings"));
  assert.match(S.hostPersona, /Il a le vertige/);
  assert.match(S.hostPersona, /Son film culte est 2001, l’Odyssée de l’espace/);
  assert.match(S.hostPersona, /Mass Effect/);
  assert.match(S.cohostPersona, /Elle n’oublie jamais une voix/);
  assert.match(S.cohostPersona, /Fan de base jump/);
  assert.match(S.cohostPersona, /Joe Hisaishi/);
  // L'accoutrement comme dans le roman : Laeti ne sait pas, Anna sait et a fixé son prix.
  assert.match(S.hostLore, /Laeti ne sait pas ce que c’est\. Anna, si : elle a fixé son prix, plus de chewing-gum pendant les prises de son, et Jeff doit tout raconter à Laeti/);
  assert.match(S.duoRelation, /Anna, absente, pèse sur eux/);
  // Le journal du 12 décembre : « je la sous-estime exprès » dit tel quel. La réaction se voit, elle ne se dit plus.
  assert.doesNotMatch(S.hostPersona, /sous-estime exprès/);
  assert.match(S.hostPersona, /Réactions, qui se voient sans se dire/);
  // L'univers : après le premier stream, casual avec Arthur, et rien de ce que le stream a révélé.
  assert.match(S.stationLore, /Depuis ce premier stream/);
  assert.match(S.stationLore, /ils le traitent comme un pote, sans peur ni révérence, et ne reviennent pas à l’antenne sur ce que le monde a appris ce jour-là/);
  assert.match(S.stationLore, /camping-car poids lourd : un tracteur et sa remorque, dont les côtés s’écartent à l’arrêt/);
  assert.doesNotMatch(Object.values(S).filter((v) => typeof v === 'string').join(' '), /Nelya|Aryel|On'morn|432|Stêr-Yen|Momo|juillet 2017/);
  // Camille et Laeti : leurs SMS.
  assert.match(S.cohostLore, /un numéro griffonné sur un sous-bock, et depuis elles s’écrivent/);
});

test('l’équipe arrive avec ses quatre personnages, chacun sa voix', () => {
  const p = loadPanel();
  p.run(STUB + "switchTeam('jefflaeti');");
  const cast = J(p.run('teamCast()'));
  assert.deepEqual(cast.map((c) => [c.key, c.name, c.gender, c.freq, c.stay, c.first]), [
    ['perso:arthur', 'Arthur', 'homme', 'rare', 'moment', 'Jeff'],
    ['perso:camille', 'Camille', 'femme', 'souvent', 'squatte', 'Laeti'],
    ['perso:marielle', 'Marielle', 'femme', 'rare', 'peu', ''],
    ['perso:annaelle', 'Annaëlle', 'femme', 'parfois', 'peu', 'Jeff']]);
  // Rien n'est coupé par castClean (fiche 1 600, rôle 120, direction de voix 200).
  const raw = J(p.run("teamPack('jefflaeti').settings.cast"));
  for (const c of raw) {
    assert.ok(c.fiche.length <= 1600 && c.role.length <= 120 && c.voiceNote.length <= 200, c.name);
    assert.deepEqual(J(p.run('castClean(' + JSON.stringify(c) + ')')), c, c.name);
  }
  assert.match(raw[1].fiche, /Avec Laeti, quelque chose commence/);
  assert.match(raw[2].fiche, /Arthur l’appelle « Dame de fer »/);
  assert.match(raw[3].fiche, /C’est elle qui sait ce qu’est l’accoutrement de Jeff/);
  // Quatre voix différentes, aucune proche de celles des animateurs (Arthur et Camille gardent celles de la 2.68).
  const v = J(p.run('castVoices()'));
  assert.equal(v['perso:arthur'], 'Algenib');
  assert.equal(v['perso:camille'], 'Laomedeia');
  assert.equal(new Set(Object.values(v)).size, 4);
  for (const k of Object.keys(v)) assert.equal(p.run('guestVoiceFits(' + JSON.stringify(v[k]) + ', [geminiVoices().a, geminiVoices().b])'), true, k);
  // Les animateurs les connaissent hors de leurs visites (la phrase ajoutée d'après les personnages).
  assert.match(p.run('loreWithCast()'), /Personnages qui passent parfois au micro : Arthur \(un ami de l’équipe, l’homme de l’interview\) ; Camille[^]*Annaëlle \(l’éclairagiste de l’équipe, la troisième du trio\)\.$/);
});

test('mise à jour d’une installation en 2.70.4 : textes et personnages, sans toucher à ce qui a été retouché', () => {
  const p = loadPanel();
  // Jeff & Laeti à l'antenne, avec les textes de la 2.70.4 et Camille et Arthur recopiés en 2.50 (Camille avec la voix
  // choisie pour elle), et la même équipe rangée telle quelle dans une copie de l'auditeur.
  p.run(STUB + "Object.assign(settings, teamPack('jefflaeti').settings, V2704, { team: 'jefflaeti', presetRev: 4, cast: CAST_SAVED.map((c) => Object.assign({}, c, c.key === 'perso:camille' ? { voice: 'Kore' } : {})) });" +
    "teamStore = { u1: { name: 'Ma régie', state: Object.assign({}, V2704, { cast: CAST_SAVED }), mem: {} } };");
  for (const k of ['hostPersona', 'hostLore', 'cohostPersona', 'cohostLore', 'duoRelation', 'stationLore']) assert.equal(p.run('PRESET_OLD_PRINTS[textPrint(V2704.' + k + ')]'), k, 'empreinte de ' + k);
  p.run('migrateTeams();');
  for (const k of ['hostPersona', 'hostLore', 'cohostPersona', 'cohostLore', 'duoRelation', 'stationLore']) {
    assert.equal(p.run('settings.' + k), p.run("teamPack('jefflaeti').settings." + k), k);
    assert.equal(p.run('teamStore.u1.state.' + k), p.run("teamPack('jefflaeti').settings." + k), 'copie rangée : ' + k);
  }
  assert.equal(p.run('settings.presetRev'), p.run('PRESET_REV'));
  // Camille et Arthur : nouvelles fiches et nouveaux rôles, voix et rythme gardés ; Marielle et Annaëlle arrivent.
  const cast = J(p.run('settings.cast'));
  assert.deepEqual(cast.map((c) => c.name), ['Camille', 'Arthur', 'Marielle', 'Annaëlle']);
  assert.equal(cast[0].voice, 'Kore');
  assert.match(cast[0].fiche, /Avec Laeti, quelque chose commence/);
  assert.equal(cast[1].role, 'un ami de l’équipe, l’homme de l’interview');
  assert.equal(cast[1].freq, 'rare');
  // La copie de l'auditeur reçoit les textes (comme toujours), pas de nouveaux personnages : c'est son équipe.
  assert.deepEqual(J(p.run('teamStore.u1.state.cast.map((c) => c.name)')), ['Camille', 'Arthur']);
  const said = J(p.run('__toasts'));
  assert.ok(said.includes('L’équipe « Jeff & Laeti » a maintenant ses personnages : Marielle, Annaëlle. Tu peux les modifier ou les retirer dans l’onglet Animateurs.'), said.join(' | '));
  // Une seule fois.
  p.run('__toasts = []; migrateTeams();');
  assert.equal(p.run('__toasts.length'), 0);
  assert.equal(p.run('settings.cast.length'), 4);
});

test('mise à jour : une fiche de personnage retouchée est gardée, et l’équipe rangée est mise à jour aussi', () => {
  const p = loadPanel();
  p.run(STUB + "Object.assign(settings, { hostName: 'Alex', team: 'mooddj', presetRev: 4, cast: [] });" +
    "teamStore = { jefflaeti: { name: 'Jeff & Laeti', state: Object.assign({}, teamPack('jefflaeti').settings, V2704, { presetRev: 4, cast: CAST_SAVED.map((c) => Object.assign({}, c, c.key === 'perso:arthur' ? { fiche: c.fiche + ' Il adore les crêpes.' } : {})) }), mem: {} } };" +
    'migrateTeams();');
  const cast = J(p.run('teamStore.jefflaeti.state.cast'));
  assert.deepEqual(cast.map((c) => c.name), ['Camille', 'Arthur', 'Marielle', 'Annaëlle']);
  assert.match(cast[1].fiche, /Il adore les crêpes\.$/, 'retouchée : gardée');
  assert.match(cast[1].role, /un habitué du Ty Loup/, 'son rôle aussi');
  assert.match(cast[0].fiche, /Avec Laeti, quelque chose commence/);
  // L'équipe à l'antenne (celle de la maison) n'a rien reçu.
  assert.deepEqual(J(p.run('settings.cast')), []);
});
