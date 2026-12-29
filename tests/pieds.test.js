'use strict';
// 2.77.3 : Luc, 17 décembre (« j'ai l'impression que Jeff et Laeti aiment bien parler des pieds ») : un texte sur sept du 14
// au 16 décembre, surtout le pied de Jeff qui bat la mesure sous la console. Choix de Luc : une famille « Pieds et
// chaussures » au repos toute l'émission, reconnue dans le texte même ; plus de pied dans les sujets autour de la
// musique ; un geste prêté à quelqu'un pendant un titre compte comme un motif.
const test = require('node:test');
const assert = require('node:assert/strict');
const { loadPanel, loadBackground } = require('./helpers');

const J = (x) => JSON.parse(JSON.stringify(x));
const H = 3600e3;
const DAY = 86400000;
const NOW = new Date(2026, 11, 17, 21, 0, 0).getTime();

test('la famille « Pieds et chaussures » : une fois par émission, reconnue dans le texte, sans les tournures où le pied n’en est pas un', () => {
  const p = loadPanel();
  const f = J(p.run("THEME_BASE.find((x) => x.id === 'pieds')"));
  assert.equal(f.name, 'Pieds et chaussures');
  assert.equal(f.en, 'Feet and shoes');
  assert.equal(f.g, 'quotidien');
  assert.equal(f.once, true);
  assert.equal(f.seen, true);
  const seen = (t, skip) => J(p.run('themesSeen(' + JSON.stringify(t) + (skip ? ', new Set(' + JSON.stringify(skip) + ')' : '') + ')'));
  // Ce qu'on a entendu les 15 et 16 décembre.
  for (const t of ['Allez, on tape du pied !', 'un pied qui tape, une épaule qui suit, ça suffit largement',
    'Même pas le pied ? Je négocie, y a toujours un orteil qui triche.', 'Vous gardez le rythme ou vous traînez des pieds ?',
    'les invités repartent avec la chaussure humide', 'installez-vous comme chez vous, même en chaussettes',
    'Toi qui ne bouges jamais, je parie que ton pied bat déjà la mesure sous la console.', 'on garde les bottes aux pieds',
    'Jeff tapait déjà du pied dans l’escalier', 'il trépigne derrière la console', 'Tap your foot, everybody', 'my feet are cold']) {
    assert.deepEqual(seen(t), ['pieds'], t);
  }
  for (const t of ['traduit au pied de la lettre', 'Là, on lève le pied, mais pas trop', 'un été à chasser des Pokémon à pied',
    'ce titre, c’est le pied', 'il a pris son pied', 'tu me casses les pieds', 'un vrai casse-pieds', 'le pied de micro a encore glissé',
    'un pied-de-biche', 'sur un pied d’égalité', 'mettre les pieds dans le plat', 'un pied-à-terre à Brest', 'un cri d’amour au pied d’un arbre',
    'perdre pied', 'son talon d’Achille', 'le foot du dimanche', 'Footloose, Kenny Loggins', 'au pied levé']) {
    assert.deepEqual(seen(t), [], t);
  }
  // Les mots du titre ne comptent pas : « Boot Scootin' Boogie » n'est pas une histoire de bottes.
  assert.deepEqual(seen('Brooks & Dunn, Boot Scootin’ Boogie, c’est parti.', ['boot', 'scootin', 'boogie', 'brooks', 'dunn']), []);
  assert.deepEqual(seen('Boot Scootin’ Boogie, et tout le monde tape du pied.', ['boot', 'scootin', 'boogie']), ['pieds']);
  // Les sujets qui en parlent l'ont, même au-delà de leurs deux premières familles.
  const sub = (t, k) => J(p.run('subjectFams(' + JSON.stringify(t) + ', ' + JSON.stringify(k) + ')'));
  assert.ok(sub('les chaussettes dans les sandales', 'pourcontre').includes('pieds'));
  assert.ok(sub('les pantoufles au bureau', 'pourcontre').includes('pieds'));
  assert.ok(sub('un caillou dans la chaussure pour toujours, ou une manche toujours mouillée', 'dilemme').includes('pieds'));
  assert.ok(!sub('thé ou café', 'quotidien').includes('pieds'));
  // Un détail des fiches ou un souvenir gardé avant la 2.77.3 (classé sans les pieds) l'a aussi.
  assert.ok(J(p.run("facetFams({ text: 'Elle crie quand une algue lui frôle le pied.', f: ['loisirs'] })")).includes('pieds'));
});

test('plus de pied dans les sujets autour de la musique', () => {
  const p = loadPanel();
  const all = J(p.run('Object.keys(ANGLE_TOPICS).flatMap((k) => ANGLE_TOPICS[k])'));
  assert.deepEqual(all.filter((t) => J(p.run('themesSeen(' + JSON.stringify(t) + ')')).length), []);
  assert.doesNotMatch(all.join(' | '), /taper du pied|tapé du pied|sur les pieds/);
  assert.ok(J(p.run('ANGLE_TOPICS.chambre')).includes('sa manie de prédire le titre suivant, toujours à côté'));
  assert.ok(J(p.run('ANGLE_TOPICS.reaction')).includes("qui l'a reconnu en premier"));
  assert.ok(J(p.run('ANGLE_TOPICS.defi')).includes("deviner l'année de sortie à deux ans près"));
  assert.ok(J(p.run('ANGLE_TOPICS.teaser')).includes("l'effet annoncé sur la soirée"));
});

test('au repos toute l’émission, pas la suivante ; ni sujet, ni flash-back qui en parle pendant ce temps', () => {
  const p = loadPanel();
  const team = p.run('teamId()');
  p.run('store = () => {}; airJournal = cleanJournal(' + JSON.stringify([
    { t: NOW - 3 * H, sid: 'cur', team, kind: 'interlude', idea: 'le pied qui bat la mesure sous la console', subj: [], fam: ['pieds'] },
    { t: NOW - 2 * DAY, sid: 'old', team, kind: 'interlude', cat: 'discussions', up: true, idea: 'il tapait déjà du pied dans l’escalier, petite danse', subj: [] },
    { t: NOW - 3 * DAY, sid: 'old2', team, kind: 'interlude', cat: 'discussions', up: true, idea: 'les slows de fin de soirée défendus contre vents et marées', subj: [] }
  ]) + ');');
  assert.ok(p.run("themeResting({ id: 'cur', variety: {} }, " + NOW + ").has('pieds')"), 'trois heures plus tard, dans la même émission');
  assert.ok(!p.run("themeResting({ id: 'next', variety: {} }, " + NOW + ").has('pieds')"), 'l’émission suivante');
  // Le flash-back sur le pied attend : celui sur les slows passe.
  p.run('Math.random = () => 0;');
  const fb = J(p.run("flashbackPick({ id: 'cur' }, null, null, " + NOW + ')'));
  assert.equal(fb.t, NOW - 3 * DAY);
  const fb2 = J(p.run("flashbackPick({ id: 'next' }, null, null, " + NOW + ')'));
  assert.equal(fb2.t, NOW - 2 * DAY);
});

const SETUP = "var __calls = []; var __replies = []; var __logs = []; claude = async (action, payload) => { if (action === 'announce') { __calls.push(JSON.parse(JSON.stringify(payload))); return __replies.length ? __replies.shift() : 'Encore une histoire, numéro ' + __calls.length + ', et puis le titre.'; } return {}; };" +
  "factsFor = async () => ({ text: 'Le titre a été écrit en une nuit.', src: 'wiki' }); genreFacts = async () => ({ title: 'Rock', text: 'Le rock.' }); weatherLine = async () => '';" +
  "speak = async () => {}; call = async () => ({ ok: true }); callSafe = async () => ({ ok: true }); store = () => {}; toldCache = {}; airJournal = []; wikiCache = {}; airLog = { gag: '', chat: [], topics: {} };" +
  "dlog = (cat, msg, data) => { __logs.push({ cat, msg, data: JSON.parse(JSON.stringify(data || {})) }); };" +
  "Object.assign(settings, { radio: true, programme: false, claudeAnnounce: true, radioFreq: 'every', rhythm: 'regulier', guestFreq: 0, hostPicks: 0, loreLevel: 0, voiceEngine: 'systeme', hostName: 'Alex' }); hasKey = true;" +
  "settings.talkMix = { titres: 0, anecdotes: 0, discussions: 0, jeux: 0, bavardage: 100 }; themeCarteBlanche = () => false;" +
  "var __t = (k, title) => ({ key: 'k' + k, title: title || 'Titre ' + k, artist: 'Artiste ' + k, energy: 3 });" +
  "var __s = { id: 's1', sel: clone(DEFAULT_SEL), queue: [], played: [], lastLines: [], startedAt: Date.now(), transitions: 3 };";
const reply = (text, hidden) => text + '\n@@MDJ@@' + JSON.stringify(hidden);

test('à l’antenne : les pieds repérés dans le texte vont au repos même si l’IA ne les nomme pas ; s’ils reviennent, une réécriture', async () => {
  const p = loadPanel();
  p.run(SETUP);
  p.run('__replies.push(' + JSON.stringify(reply('Toi qui ne bouges jamais, je parie que ton pied bat déjà la mesure sous la console.', { carnet: 'le pied sous la console', themes: [] })) + ');');
  const a1 = await p.run("prepareAnnouncement(__s, 'interlude', __t(1), __t(2), Date.now() + 6e4, { voice: 'later' })");
  await p.run('sayIt')(a1);
  assert.ok(J(p.run('airJournal[0].fam')).includes('pieds'));
  const seenLog = J(p.run('__logs')).find((l) => l.msg === 'famille repérée dans le texte');
  assert.deepEqual(seenLog.data, { themes: 'Pieds et chaussures', nommee_par_l_ia: false });
  // La suivante : les pieds sont au repos (l'IA est prévenue) ; elle y revient par un orteil : réécriture, une seule.
  p.run('__replies.push(' + JSON.stringify(reply('Même pas le pied ? Je négocie, y a toujours un orteil qui triche.', { carnet: 'le défi d’immobilité', themes: [] })) + ');' +
    '__replies.push(' + JSON.stringify(reply('Le chauffage du studio souffle comme une forge, et personne n’ose y toucher.', { carnet: 'le chauffage du studio', themes: ['Le studio comme lieu'] })) + ');');
  const a2 = await p.run("prepareAnnouncement(__s, 'interlude', __t(2), __t(3), Date.now() + 6e4, { voice: 'later' })");
  const calls = J(p.run('__calls'));
  assert.equal(calls.length, 3, 'une réécriture');
  assert.ok(calls[1].themeRest.includes('Pieds et chaussures'));
  assert.equal(calls[2].retry.why, 'theme');
  assert.equal(calls[2].retry.quote, 'Pieds et chaussures');
  assert.match(a2.text, /chauffage/);
  // Le titre qui parle de bottes ne réveille rien.
  p.run('__replies.push(' + JSON.stringify(reply('Brooks & Dunn, Boot Scootin’ Boogie, et on y va.', { carnet: 'lancement', themes: [] })) + ');');
  await p.run("prepareAnnouncement(__s, 'interlude', __t(3), __t(4, 'Boot Scootin’ Boogie'), Date.now() + 6e4, { voice: 'later' })");
  assert.equal(p.run('__calls.length'), 4, 'pas de réécriture pour le titre');
});

test('un geste prêté à quelqu’un pendant un titre compte comme un motif', async () => {
  const bg = loadBackground({ reply: 'A: Bon.\nB: Bon.\nCARNET : rien | thèmes : aucun | motifs : aucun' });
  await bg.run('writeAnnouncement(' + JSON.stringify({ kind: 'interlude', host: 'Jeff', cohost: 'Laeti', duo: true, turns: 2, next: 'Titre de Artiste', themes: ['Pieds et chaussures'] }) + ')');
  const b = bg.__calls[0].body;
  assert.match(b.messages[0].content, /une image ou une formule de votre invention, un geste ou une réaction physique prêtée à quelqu'un pendant un titre \(trois au plus/);
  assert.match(b.system[0].text, /FAMILLES DE THÈMES \([^)]+\) : Pieds et chaussures\./);
});
