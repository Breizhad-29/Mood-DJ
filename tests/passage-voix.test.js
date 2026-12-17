'use strict';
// 2.77.1 : journal de Luc du 16 décembre à 22 h 34. Un personnage est passé au studio sans que son prénom soit dit, avec
// une voix automatique qu'il ne distinguait pas de celle de l'animatrice. Et la mise au repos des expressions plantait
// depuis un rechargement de l'onglet.
const test = require('node:test');
const assert = require('node:assert/strict');
const { loadBackground, loadPanel } = require('./helpers');

const J = (x) => JSON.parse(JSON.stringify(x));

function teamPanel(voiceA, voiceB) {
  const p = loadPanel();
  p.run('Object.assign(settings, teamPack("jefflaeti").settings, { team: "jefflaeti" }); settings.voiceEngine = "gemini";' +
    (voiceA ? ' settings.geminiVoice = ' + JSON.stringify(voiceA) + '; settings.geminiVoiceB = ' + JSON.stringify(voiceB) + ';' : ''));
  return p;
}
const castKey = (p, i) => p.run('teamCast()[' + i + '].key');

test('voix automatique d’un personnage : elle suit sa fiche, et diffère de l’animatrice par le tempérament', () => {
  for (const [a, b] of [['Despina', 'Charon'], [null, null]]) {
    const p = teamPanel(a, b);
    const cast = J(p.run('teamCast().map((c) => ({ key: c.key, voice: c.voice, mood: ficheMood(c) }))'));
    const voices = J(p.run('castVoices()'));
    const gv = J(p.run('geminiVoices()'));
    const host = [gv.a, gv.b].find((v) => p.run('genderOfGemini(' + JSON.stringify(v) + ')') === 'femme');
    // La troisième du trio : fiche « calme, posée » → plus jamais Leda (jeune, vive).
    const calm = cast.find((c) => c.mood === 'calme' && !c.voice);
    assert.ok(calm, 'un personnage calme en voix automatique');
    const v = voices[calm.key];
    assert.notEqual(v, 'Leda');
    assert.ok(['calme', 'grain', 'nette'].includes(p.run('voiceMood(' + JSON.stringify(v) + ')')), v);
    assert.notEqual(p.run('voiceMood(' + JSON.stringify(v) + ')'), p.run('voiceMood(' + JSON.stringify(host) + ')'));
    assert.equal(p.run('voicesClose(' + JSON.stringify(v) + ', ' + JSON.stringify(host) + ')'), false);
    // Deux personnages automatiques n'ont pas la même voix ; une voix choisie à la main reste.
    const auto = cast.filter((c) => !c.voice).map((c) => voices[c.key]);
    assert.equal(new Set(auto).size, auto.length);
    for (const c of cast.filter((x) => x.voice)) assert.equal(voices[c.key], c.voice);
  }
  // Une fiche sans indice de caractère : comme avant (tirage d'après le prénom).
  const p = loadPanel();
  assert.equal(p.run('ficheMood({ fiche: "Elle tient la boulangerie du village.", voiceNote: "" })'), '');
  assert.equal(p.run('ficheMood({ fiche: "Pétillante et bavarde.", voiceNote: "" })'), 'vive');
  assert.equal(p.run('castAutoVoice({ name: "Lou", gender: "femme", fiche: "Elle tient la boulangerie." }, [])'), '');
});

test('passage éclair : la consigne demande son prénom à l’entrée et à la sortie, et le journal le vérifie', async () => {
  const bg = loadBackground();
  await bg.run('writeAnnouncement(' + JSON.stringify({
    kind: 'interlude', host: 'Laeti', cohost: 'Jeff', hostGender: 'femme', cohostGender: 'homme', duo: true, turns: 4, lang: 'fr',
    next: 'Perfect Strangers de Deep Purple', previous: 'Ain’t Talkin’ ’Bout Love de Van Halen', persona: { a: 'Fiche A.', b: 'Fiche B.' },
    flash: { name: 'Lou', gender: 'femme', role: 'la voisine', fiche: 'Lou, dite Loulou. Calme.', place: '' }
  }) + ')');
  const u = bg.__calls[0].body.messages[0].content;
  assert.match(u, /L'auditeur ne voit personne entrer : la réplique d'A ou B juste avant la première de Lou la salue par son prénom \(ou le surnom que lui donne sa fiche\)/);
  assert.match(u, /quand elle repart, l'un des deux la nomme encore/);
  assert.match(u, /Pas de présentation en règle pour autant/);

  const p = loadPanel();
  const f = { name: 'Annaëlle', fiche: 'Annaëlle, dite Anna. La trentaine passée.' };
  const turns = (lines) => lines.map(([speaker, text]) => ({ speaker, text }));
  const named = (lines) => J(p.run('flashNamed(' + JSON.stringify(turns(lines)) + ', ' + JSON.stringify(f) + ')'));
  // Le texte du 16 décembre : jamais nommée.
  assert.deepEqual(named([['A', 'Dream Theater échangeait ses instruments.'], ['B', 'Ils sont un peu malades ?'], ['C', 'Ni l’un ni l’autre.'],
    ['B', 'Euh… elle a déjà refermé la porte, là ?'], ['A', 'Trois phrases et elle file !']]), { in: false, out: false });
  assert.deepEqual(named([['A', 'Dream Theater échangeait ses instruments.'], ['B', 'Tiens, Anna ! Tu tombes bien.'], ['C', 'Ni l’un ni l’autre.'],
    ['A', 'Merci Annaëlle ! Allez, place à Deep Purple.']]), { in: true, out: true });
  assert.match(String(p.run('prepareAnnouncement')), /passage éclair : prénom à l’entrée et à la sortie/);
});

test('passage éclair en ton déchaîné : le personnage parle en expressif, les animateurs restent déchaînés', () => {
  const p = loadPanel();
  const src = String(p.run('prepareAnnouncement'));
  const all = require('fs').readFileSync(require('path').join(__dirname, '..', 'mood-dj', 'mdj-annonces.js'), 'utf8');
  assert.match(all, /const lvlOf = \(t\) => \(t && t\.speaker === 'C' && flashAired && lvl === 'dechaine' \? 'expressif' : lvl\);/);
  assert.match(all, /style: base\(chatting\(t, i\) \? chatDirection\(own\(t\)\) : own\(t\), lvlOf\(t\)\) \+ volume\(t\) \+ line\([^;]*, lvlOf\(t\)\)/);
  assert.ok(src.length > 0);
  // Sa ligne de contraste se règle sur l'animatrice (B ici), pas sur l'animateur.
  p.run('settings.geminiVoice = "Charon"; settings.geminiVoiceB = "Despina";');
  assert.equal(p.run('sameGenderHostIsB("femme")'), true);
  assert.equal(p.run('sameGenderHostIsB("homme")'), false);
});

test('écouter la voix d’un personnage : une phrase toute faite, une seule demande de voix, aucun texte demandé à l’IA', async () => {
  const p = teamPanel('Despina', 'Charon');
  p.run('hasGemini = true; var __asked = []; claude = async (action, payload) => { __asked.push({ action, payload }); return { b64: "" }; };' +
    ' call = async () => ({ ok: true }); callSafe = async () => null; toast = () => {};');
  const key = p.run('teamCast().find((c) => ficheMood(c) === "calme" && !c.voice).key');
  await p.run('testCastVoice(' + JSON.stringify(key) + ')');
  const asked = J(p.run('__asked'));
  assert.equal(asked.length, 1);
  assert.equal(asked[0].action, 'gemini-tts');
  const voice = p.run('castVoices()[' + JSON.stringify(key) + ']');
  assert.equal(asked[0].payload.voiceA, voice);
  assert.equal(asked[0].payload.turns.length, 1);
  assert.match(asked[0].payload.turns[0].text, /^Salut, c'est .+\. <short pause> Je ne fais que passer au studio : voilà ma voix\.$/);
  // Sa direction de voix, comme à l'antenne, et jamais chuchotée.
  assert.match(asked[0].payload.turns[0].style, /calm, unhurried female voice/);
  assert.match(asked[0].payload.turns[0].style, /never whispering/);
  // Le bouton est dans la carte du personnage, à côté de « Un passage ».
  const ui = require('fs').readFileSync(require('path').join(__dirname, '..', 'mood-dj', 'mdj-ui-reglages.js'), 'utf8');
  assert.match(ui, /onclick: \(\) => testCastVoice\(c\.key\) \}, 'Écouter sa voix'\)/);
  assert.match(ui, /onclick: \(\) => demoAnnouncement\('perso', c\.key\) \}, 'Un passage'\)/);
  assert.ok(castKey(p, 0));
});

test('expressions répétées : un jeu enregistré puis relu après un rechargement ne fait plus planter la mise au repos', () => {
  const p = loadPanel();
  const now = Date.now();
  p.run('var __g = { angle: "jeu", team: "t", at: ' + now + ', lines: [["A", "Vrai ou faux ?"]] }; gramsOf(__g);');
  // Les suites de mots ne sont plus enregistrées avec la statistique.
  assert.equal('_grams' in JSON.parse(JSON.stringify(p.run('__g'))), false);
  // Une statistique d'une version d'avant, avec « _grams »: {} : relue, nettoyée, sans planter.
  const old = { angle: 'jeu', team: 't', at: now - 60e3, lines: [['A', 'Vrai ou faux ?']], _grams: {} };
  const said = (n) => ({ angle: 'discussion', team: 't', at: now - n * 60e3, lines: [['A', 'Tu vas me dire que le refrain est trop court.']] });
  p.run('airStats = cleanStats(' + JSON.stringify([old, said(30), said(20)]) + ');');
  assert.equal(p.run('airStats.some((x) => Object.prototype.hasOwnProperty.call(x, "_grams"))'), false);
  p.run('var __logs = []; dlog = (cat, msg) => __logs.push(msg);');
  p.run('statNote({ s: { id: "x" }, stat: ' + JSON.stringify(Object.assign(said(0), { at: undefined })) + ' })');
  assert.deepEqual(J(p.run('__logs')).filter((m) => /expressions répétées/.test(m)), []);
  // L'expression entendue trois fois en quatre jours part au repos.
  assert.ok(J(p.run('restPhrasesNow()')).some((x) => /refrain est trop court/.test(x)), J(p.run('restPhrasesNow()')).join(' | '));
  // Même un reste d'objet vide sur la statistique elle-même ne fait plus planter.
  assert.deepEqual(J([...p.run('gramsOf({ angle: "discussion", lines: [["A", "Le grand frisson du samedi."]], _grams: {} })')]).length > 0, true);
});
