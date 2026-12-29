'use strict';
// 2.70.1 : d'après le journal de Luc du 12 décembre (54 interventions du 10 au 12 décembre). Des émotions forcées (des
// invités « déchaînés » en Concentration), un animateur qui répondait à une invitée absente (une façon de finir inventée
// et resservie), des formules recopiées (« J'arrive, j'arrive… voilà », « je vous ai gardé quelque chose »), des traits
// de caractère dits au lieu d'être joués, des remarques contre l'ambiance choisie, et un journal qui coupait les textes.
const test = require('node:test');
const assert = require('node:assert/strict');
const { loadPanel, loadBackground } = require('./helpers');

const J = (x) => JSON.parse(JSON.stringify(x));

test('émotions Auto : plus de « déchaîné » sur un titre calme ni dans un moment calme', () => {
  const p = loadPanel();
  p.run("settings.emotion = 'auto'; settings.hostStyle = 'decale';");
  const emo = (moment, mood, en, kind, ev) => p.run('emotionFor(' + JSON.stringify({ sel: { moment, mood, energy: en } }) + ", '" + kind + "', { energy: " + en + ' }, { energy: ' + en + ' }, ' + JSON.stringify(ev || {}) + ')');
  // Le cas du 12 décembre : Concentration, « motivant », un invité qui arrive, des titres d'énergie 2 ou 3.
  for (const en of [2, 3]) {
    for (const kind of ['interlude', 'talkover', 'intro']) assert.notEqual(emo('concentration', 'motivant', en, kind, { guestPhase: 'arrivee' }), 'dechaine', kind + ' ' + en);
  }
  // Un moment calme ne s'emballe jamais, même sur un titre qui envoie.
  assert.notEqual(emo('concentration', 'motivant', 5, 'interlude', { guestPhase: 'arrivee' }), 'dechaine');
  assert.notEqual(emo('detente', 'motivant', 5, 'interlude'), 'dechaine');
  // Fête : déchaîné sur un titre qui envoie, plus sur un titre à 3 (l'interlude n'y échappait pas).
  assert.equal(emo('fete', 'motivant', 5, 'interlude'), 'dechaine');
  assert.equal(emo('fete', 'motivant', 4, 'intro'), 'dechaine');
  assert.equal(emo('fete', 'motivant', 3, 'interlude'), 'expressif');
  assert.equal(emo('fete', '', 3, 'talkover'), 'expressif');
});

test('la consigne « déchaîné » sans quotas ; les indications décrivent la voix', () => {
  const bg = loadBackground();
  const rules = (o) => bg.run('emotionRules(' + JSON.stringify(Object.assign({ tags: true, emotion: 'expressif' }, o)) + ')');
  const d = rules({ emotion: 'dechaine' });
  assert.doesNotMatch(d, /Au moins un vrai fou rire|Six à huit balises|presque chaque réplique|screaming with excitement/);
  assert.match(d, /toujours pour une raison/);
  assert.match(d, /Jusqu'à six balises/);
  for (const lvl of ['expressif', 'dechaine']) assert.match(rules({ emotion: lvl }), /Elle décrit la VOIX[^]*jamais un geste, une posture ou un objet/);
  // Ce que la voix ne peut pas jouer est retiré du ton (la distance au micro reste).
  const p = loadPanel();
  const tone = (x) => p.run('vocalTone(' + JSON.stringify(x) + ')');
  assert.equal(tone('booming like a game show host, arms wide'), 'booming like a game show host');
  assert.equal(tone('mock casual, chewing-gum clicking'), 'mock casual');
  assert.equal(tone('bouncing in his chair, totally hyped'), 'totally hyped');
  assert.equal(tone('curious, leaning in'), 'curious');
  assert.equal(tone('walking away from the mic'), 'walking away from the mic');
  assert.equal(tone('laughing while talking'), 'laughing while talking');
  const m = J(p.run("takeMarks([{ speaker: 'A', text: '{deadpan, chewing slowly} Bon.' }, { speaker: 'B', text: '{sipping, arms crossed} Ah.' }])"));
  assert.equal(m.turns[0].emotion, 'deadpan');
  assert.ok(!m.turns[1].emotion, 'rien de vocal : pas de ton');
});

test('ce que l’IA invente pour resservir ne nomme personne ni un moment précis ; ce qui était gardé est retiré', () => {
  const p = loadPanel();
  p.run("Object.assign(settings, { hostName: 'Jeff', cohostName: 'Laeti', cast: [{ name: 'Camille' }] }); learn.guests = { bo: { name: 'Karim' } }; themeStore = cleanThemeStore({}); var __logs = []; dlog = (c, m, d) => __logs.push(m); store = () => {};");
  assert.match(p.run("madeNamed('jeff lance le titre en deux mots, en répondant à la question de Camille')"), /prénom \((Jeff|Camille)\)/);
  assert.match(p.run("madeNamed('l\\'un parle à Karim')"), /Karim/);
  assert.match(p.run("madeNamed('l\\'un reprend ce qu\\'il a dit tout à l\\'heure')"), /moment précis/);
  assert.match(p.run("madeNamed('l\\'un salue Gérard en partant')"), /Gérard/);
  assert.equal(p.run("madeNamed('l\\'un lance le titre en deux mots, l\\'autre fait mine de ne pas avoir fini')"), '');
  // À l'antenne : refusée.
  const s = "{ id: 's1', variety: {} }";
  assert.equal(p.run("madeAdd(" + s + ", 'p', 'jeff lance le titre en deux mots, en répondant à la question de Camille')"), null);
  assert.ok(J(p.run('__logs')).some((m) => /pas gardée : elle parle d’un prénom/.test(m)));
  // Déjà gardées : retirées au démarrage.
  p.run("themeStore.pivots = [{ t: 'jeff lance le titre en répondant à la question de Camille', status: 'ok', at: 1, uses: 2, last: 1 }, { t: 'le titre arrive au milieu d\\'une phrase, sans transition', status: 'ok', at: 1, uses: 1, last: 1 }];");
  assert.equal(p.run('cleanMadeNamed()'), 1);
  assert.deepEqual(J(p.run('themeStore.pivots.map((x) => x.t)')), ["le titre arrive au milieu d'une phrase, sans transition"]);
  // Et la consigne le demande.
  const bg = loadBackground();
  const src = String(bg.run('writeAnnouncement'));
  assert.match(src, /DYNAMIQUE NEUVE : … », cette dynamique en une phrase courte, comme une entrée de liste, générale : sans prénom/);
  assert.match(src, /RETOUR NEUF : … », cette façon de revenir à la musique en une phrase courte, comme une entrée de liste, générale : sans prénom/);
});

test('plus de phrase toute faite à recopier : micro, titre promis, arrivée d’un invité, question de l’auditeur', async () => {
  const bg = loadBackground();
  const plan = (m, o) => bg.run('micPlanLines(' + JSON.stringify(Object.assign({ tags: true, mic: true, duo: true, host: 'Jeff', cohost: 'Laeti', micPlan: m }, o || {})) + ').join("\\n")');
  const places = new Set();
  for (let i = 0; i < 40; i++) {
    const t = plan({ cue: 'entree', who: 'A' });
    assert.doesNotMatch(t, /« J'arrive, j'arrive… voilà »/);
    places.add(t.match(/il revenait de ([^)]+)\)/)[1]);
  }
  assert.ok(places.size >= 3, 'l’endroit change');
  // Le titre promis : depuis la 2.77.4, plus d'allusion du tout à un choix qui passera plus tard.
  await bg.run("writeAnnouncement({ kind: 'talkover', host: 'Jeff', cohost: 'Laeti', duo: true, turns: 3, next: 'Tush de ZZ Top', hostPickTease: { who: 'A', title: 'X de Y' } })");
  const txt = bg.__calls[0].body.messages[0].content;
  assert.doesNotMatch(txt, /À VENIR/);
  assert.doesNotMatch(txt, /Glisse une allusion \(« tout à l’heure/);
  // L'arrivée d'un invité.
  const bg2 = loadBackground();
  for (let i = 0; i < 12; i++) {
    bg2.__calls.length = 0;
    await bg2.run("writeAnnouncement({ kind: 'interlude', host: 'Jeff', cohost: 'Tom', duo: true, turns: 5, next: 'Titre B de Y', guest: { phase: 'arrivee', name: 'Tom', gender: 'homme', role: 'spécialiste rock', away: 'Laeti', lesson: { hint: 'un instrument', done: [] } } })");
    const t = bg2.__calls[0].body.messages[0].content;
    assert.doesNotMatch(t, /A le dit avec humour en une demi-phrase/);
    assert.doesNotMatch(t, /c'est quoi, au juste/);
    // 2.78.0 : plus personne ne quitte le micro pour laisser sa place ; l'autre animateur est là, et se tait.
    assert.doesNotMatch(t, /a quitté le micro/);
    assert.match(t, /Laeti est là aussi, mais laisse la parole cette fois : aucune réplique pour Laeti, et ne dis jamais que Laeti est ailleurs/);
  }
  // La promesse ne revient plus (2.77.4 ; 0,35 de chance de la 2.70.1 à la 2.77.3).
  const p = loadPanel();
  assert.doesNotMatch(String(p.run('pickPayload')), /TEASE_CHANCE|hostPickTease/);
});

test('les formules toutes faites se reposent deux jours, d’une émission à l’autre', () => {
  const p = loadPanel();
  p.run('learn.formulas = {}; store = () => {};');
  assert.equal(p.run("stockFormula('J’arrive, j’arrive… voilà, on lance la suite.')"), null, 'jamais dite : permise');
  p.run("noteFormulas('A: J’arrive, j’arrive… voilà. B: Tout à l’heure, je vous ai gardé quelque chose.')");
  assert.deepEqual(Object.keys(J(p.run('learn.formulas'))).sort(), ['garde', 'jarrive']);
  assert.deepEqual(J(p.run("stockFormula('Bon. J\\'arrive... j\\'arrive, me voilà.')")), { why: 'formule', quote: "J'arrive... j'arrive" });
  assert.equal(J(p.run("stockFormula('Je vous ai gardé un petit titre pour la fin.')")).why, 'formule');
  assert.equal(p.run("stockFormula('Laeti s’est éclipsée avec la discrétion d’un chat.')"), null, 'pas encore dite');
  assert.equal(p.run("stockFormula('J’arrive, j’arrive.', Date.now() + 49 * 3600e3)"), null, 'deux jours après : permise');
  // Branchée sur le contrôle d'avant l'antenne et sur le passage à l'antenne.
  const src = String(p.run('prepareAnnouncement'));
  assert.match(src, /tooClose\(first, s\.lastLines \|\| \[\], skipWords\) \|\| stockFormula\(first, 0, promises\.length \? \['promis'\] : \[\]\)/);
  assert.match(String(p.run('sayIt')), /noteFormulas\(ann\.text\)/);
});

test('les mots revenus dans l’émission d’avant se reposent ; une anecdote est reconnue par son résumé', () => {
  const p = loadPanel();
  const t0 = Date.now() - 3 * 3600e3;
  p.run('airJournal = ' + JSON.stringify([
    { t: t0, sid: 'avant', idea: 'le camion sans adresse, le GPS qui abandonne' },
    { t: t0 + 1, sid: 'avant', idea: 'les retours de tournage dans le camion' },
    { t: t0 + 2, sid: 'avant', idea: 'un dilemme sur les pâtes' },
    { t: t0 + 3, sid: 'avant', idea: 'les retours de tournage, encore' }
  ]) + ';');
  const words = J(p.run("prevShowWords({ id: 'maintenant', startedAt: Date.now() }, Date.now(), new Set())"));
  assert.ok(words.includes('camion') && words.includes('retours') && words.includes('tournage'), words.join(','));
  assert.ok(!words.includes('pâtes'));
  assert.deepEqual(J(p.run("prevShowWords({ id: 'avant', startedAt: Date.now(), demo: true }, Date.now(), new Set())")), []);
  const radio = String(p.run('planAnnouncement'));
  assert.match(radio, /prevShowWords\(s, atMs, skip\)/);
  // L'anecdote déjà racontée : le résumé de l'IA d'abord.
  assert.match(String(p.run('prepareAnnouncement')), /const toldText = \(hidden\.carnet \?/);
  const bg = loadBackground();
  assert.match(String(bg.run('writeAnnouncement')), /ne t'en sers pas non plus pour un jeu ou une question/);
});

test('un titre promis à l’antenne reste quand l’ambiance change', () => {
  const p = loadPanel();
  p.run("var __s = { status: 'playing', fadeVoice: false, usedKeys: new Set(['a', 'b', 'c']), ambianceChange: { to: 'X', locked: [], done: false }, ambUndo: null, hook: null," +
    " queue: [{ key: 'a' }, { key: 'b', pick: { teased: true } }, { key: 'c', pick: { teased: false } }, { key: 'd', dedic: { done: false } }] }; session = __s; ensureQueue = () => {}; toast = () => {};");
  p.run('changeAmbianceNow();');
  assert.deepEqual(J(p.run('__s.queue.map((t) => t.key)')), ['b', 'd']);
  assert.equal(p.run("__s.usedKeys.has('b')"), true);
  assert.equal(p.run("__s.usedKeys.has('c')"), false);
  assert.match(String(p.run('applyAmbiance')), /if \(keepOnChange\(t\)\)/);
});

test('les fiches se jouent, l’ambiance choisie est respectée, pas de son inventé, un détail seulement s’il va avec', async () => {
  const bg = loadBackground();
  await bg.run("writeAnnouncement({ kind: 'interlude', host: 'Jeff', cohost: 'Laeti', duo: true, turns: 4, next: 'Tush de ZZ Top', focus: { facet: { who: 'A', text: 'Il confond les génériques d’anime et le rock japonais.' } } })");
  const all = bg.__calls[0].body.system.map ? bg.__calls[0].body.system.map((b) => b.text).join('\n') + bg.__calls[0].body.messages[0].content : JSON.stringify(bg.__calls[0].body);
  assert.match(all, /LES FICHES SE JOUENT, ELLES NE SE DISENT PAS/);
  assert.match(all, /je le sous-estime exprès/);
  assert.match(all, /L'AMBIANCE EST CELLE QUE L'AUDITEUR A CHOISIE/);
  assert.match(all, /ne le compare à rien \(un générique, une musique de film/);
  assert.match(all, /seulement s'il a un vrai lien avec ce qui se dit[^]*Jamais pour décrire ou comparer un morceau/);
  // Le choix d'un titre aussi.
  assert.match(String(bg.run('hostPick')), /LES FICHES SE JOUENT/);
});

test('le journal garde le texte entier et la demande envoyée à Gemini', () => {
  const p = loadPanel();
  const long = 'x'.repeat(900);
  const line = p.run('short(' + JSON.stringify({ texte_complet: long, demande: long, texte: long }) + ')');
  const d = JSON.parse(line);
  assert.equal(d.texte_complet.length, 900);
  assert.equal(d.demande.length, 900);
  assert.equal(d.texte.length, 221, 'le reste reste coupé');
  // La demande à Gemini : chaque réplique, sa direction, les voix, le modèle.
  p.run("var __logs = []; dlog = (c, m, d) => __logs.push([c, m, d]); chrome.runtime.sendMessage = (m, cb) => cb({ ok: true, data: { b64: '', mime: 'audio/wav' } });");
  p.run("claude('gemini-tts', { model: 'gemini-3.8-flash-tts', voiceA: 'Puck', voiceB: 'Kore', style: 'radio', turns: [{ speaker: 'A', text: 'Salut.', style: 'warm; very excited' }, { speaker: 'B', text: 'Bonsoir.' }] });");
  const g = J(p.run('__logs')).find((l) => l[1] === 'demande à Gemini');
  assert.equal(g[0], 'voix');
  assert.equal(g[2].modele, 'gemini-3.8-flash-tts');
  assert.equal(g[2].voix, 'Puck (A), Kore (B)');
  assert.equal(g[2].demande, 'A [warm; very excited] Salut.\nB [radio] Bonsoir.');
  // Le texte d'une intervention, en entier.
  assert.match(String(p.run('askService')), /action === 'announce' \? \{ texte_complet: d \}/);
  assert.match(String(p.run('sayIt')), /texte_complet: ann\.text/);
});
