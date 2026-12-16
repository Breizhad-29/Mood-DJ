'use strict';
// 2.74.0 : demandes de Luc du 14 décembre, après son journal : « que vois-tu comme amélioration possible pour améliorer le
// naturel des conversations ? » (carte blanche), puis « l'autre sait de quoi il parle ; plutôt que de poser des
// questions, il va dans le sens de l'autre et en rajoute une couche ».
const test = require('node:test');
const assert = require('node:assert/strict');
const { loadBackground, loadPanel } = require('./helpers');

const J = (x) => JSON.parse(JSON.stringify(x));
const PZ = { a: 'Fiche de Jeff.', b: 'Fiche de Laeti.', relation: 'Ils se connaissent depuis longtemps.' };
async function ask(extra) {
  const bg = loadBackground();
  await bg.run('writeAnnouncement(' + JSON.stringify(Object.assign({
    kind: 'interlude', host: 'Jeff', cohost: 'Laeti', hostGender: 'homme', cohostGender: 'femme', style: 'pince', cohostStyle: 'chaleureux',
    duo: true, turns: 4, lang: 'fr', next: 'Midnight City de M83', previous: 'Breezeblocks de alt-J', persona: PZ
  }, extra)) + ')');
  const body = bg.__calls[0].body;
  return { user: body.messages[0].content, system: body.system.map((x) => x.text).join('\n') };
}

test('une intervention, un point de départ : au plus deux ingrédients en plus, un seul avec le conducteur, un de moins avec le gag', () => {
  const p = loadPanel();
  p.run("var tw = 'en chuchotant'; var mk = () => ({ angle: { id: 'discussion', twist: tw, txt: 'Discutez.' + twistText(tw) }, cuts: 1 });" +
    "var foc = () => ({ tic: { who: 'A', text: 'Pas mal.' }, facet: { who: 'B', text: 'Ancienne ingénieure du son.' }, gag: '' });");
  // Cinq ingrédients : la variante, le tic et la coupure partent ; le détail et la dynamique restent.
  p.run("var plan = mk(); var r = lightenPlan(plan, { dyn: { id: 'complices', txt: 'ils sont complices' }, focus: foc(), idea: '' });");
  assert.deepEqual(J(p.run('r.dropped')), ['variante', 'tic', 'coupure']);
  assert.deepEqual(J(p.run('r.kept')), ['detail', 'dynamique']);
  assert.equal(p.run('plan.cuts'), 0);
  assert.equal(p.run('plan.angle.txt'), 'Discutez.', 'la variante quitte la consigne');
  assert.equal(p.run('r.focus.tic'), null);
  assert.ok(p.run('r.focus.facet'));
  // Avec l'intention du conducteur : un seul.
  p.run("plan = mk(); r = lightenPlan(plan, { dyn: { id: 'complices', txt: 'x' }, focus: foc(), idea: 'un avis rapide' });");
  assert.deepEqual(J(p.run('r.kept')), ['dynamique', 'conducteur']);
  // Avec le running gag de l'émission, et le conducteur : plus rien d'autre.
  p.run("plan = mk(); var f2 = foc(); f2.gag = 'le compteur de cafés'; r = lightenPlan(plan, { dyn: { id: 'complices', txt: 'x' }, focus: f2, idea: 'une idée' });");
  assert.deepEqual(J(p.run('r.kept')), ['gag', 'conducteur']);
  assert.equal(p.run('r.dyn'), null);
  // Ce que l'IA invente elle-même reste ; deux ingrédients au plus, rien ne part.
  p.run("plan = { angle: { id: 'discussion', txt: 'x' }, cuts: 1 }; r = lightenPlan(plan, { dyn: { id: 'carte', carte: true, txt: '' }, focus: { tic: { who: 'A', text: 'Hum.' } }, idea: '' });");
  assert.deepEqual(J(p.run('r.dropped')), []);
  assert.equal(p.run('r.dyn.carte'), true);
});

test('qui sait quoi : celui qui a choisi le titre le raconte, sinon chacun son tour ; « tous les deux » pour un classique seulement', () => {
  const p = loadPanel();
  p.run("var s = { variety: {} };");
  assert.deepEqual(J(p.run("drawKnows(s, { title: 'X', pick: { who: 'B' } })")).who, 'B');
  const whos = [];
  for (let i = 0; i < 4; i++) whos.push(p.run("drawKnows(s, { title: 'Y' }).who"));
  assert.deepEqual(whos, ['A', 'B', 'A', 'B']);
  const modes = (year) => {
    const out = new Set();
    for (const r of [0.1, 0.65, 0.75, 0.9, 0.99]) { p.run('Math.random = () => ' + r + ';'); out.add(p.run("drawKnows(s, { title: 'Z', year: " + year + ' }).mode')); }
    return [...out].sort();
  };
  assert.deepEqual(modes(1977), ['chanson', 'decouvre', 'tous']);
  assert.deepEqual(modes(2019), ['chanson', 'decouvre'], 'pas « tous les deux » pour un titre récent');
});

test('la consigne « qui sait quoi » : l’autre découvre, ou connaît la chanson, ou en a une version fausse ; et le nouvel exemple', async () => {
  const facts = 'Le titre a été écrit en une nuit.';
  const d = (await ask({ facts, knows: { who: 'B', mode: 'decouvre' } })).user;
  assert.match(d, /QUI SAIT QUOI : seul B \(Laeti\) connaît l’histoire de ce titre \(les fiches\), c’est elle qui la raconte\. A \(Jeff\) la découvre en direct : il pose une ou deux vraies questions/);
  assert.match(d, /il n’ajoute jamais un fait des fiches et ne finit pas les phrases de l’autre/);
  assert.match((await ask({ facts, knows: { who: 'A', mode: 'chanson' } })).user, /B \(Laeti\) connaît la chanson \(elle l’a déjà entendue, peut-être fredonnée\), pas son histoire : elle réagit avec un souvenir ou une impression à elle/);
  assert.match((await ask({ facts, knows: { who: 'A', mode: 'tous' } })).user, /ce classique, ils le connaissent tous les deux, mais seul A \(Jeff\) en connaît la vraie histoire/);
  assert.doesNotMatch((await ask({ knows: { who: 'A', mode: 'decouvre' } })).user, /QUI SAIT QUOI/, 'sans fiche, rien');
  assert.doesNotMatch((await ask({ facts, duo: false, knows: { who: 'A', mode: 'decouvre' } })).user, /QUI SAIT QUOI/, 'seul au micro, rien');
  const bg = loadBackground();
  const all = [...bg.run('DUO_EXAMPLES'), ...bg.run('DUO_EXAMPLES_CUT')].join('\n');
  assert.doesNotMatch(all, /tu me l'as racontée|je fais semblant de découvrir|\nB: Pareil/);
});

test('les jeux : les prénoms avec les rôles, le score avec le meneur ; celui qui pose ouvre l’intervention', async () => {
  const u = (await ask({ express: { game: 'duel', prev: { title: 'A', artist: 'X', dur: '3 min 33 s' }, next: { title: 'B', artist: 'Y', dur: '5 min 45 s' }, chosen: 'avant', won: false, score: { A: 1, B: 2 } } })).user;
  assert.match(u, /JEU « LE DUEL » : A \(Jeff\) demande lequel est le plus long/);
  // 2.74.2 : l'accord suit celui qui répond.
  assert.match(u, /Laeti choisit celui qu'on vient d'écouter : elle se trompe\. Score de la soirée après ce jeu : Jeff 1, Laeti 2 \(Laeti mène\)/);
  assert.match(u, /à dire arrondies, comme à l'oral/);
  assert.match(u, /RÔLES DU JEU : A \(Jeff\) pose et ouvre l’intervention ; B \(Laeti\) répond ou parie\. Ne les inverse jamais\. Le point va à Laeti s’il trouve, sinon à Jeff, qui a posé la question : le score donné est déjà le bon, ne le recalcule pas\. Quand Laeti trouve, c’est Laeti qui dit la bonne réponse, en toutes/);
  const v = (await ask({ express: { game: 'vraifaux', truth: 'vrai', bet: 'vrai', won: true, score: { A: 2, B: 2 } } })).user;
  assert.match(v, /B \(Laeti\) parie « vrai » et Laeti a raison\. Score de la soirée après ce jeu : Jeff 2, Laeti 2 \(égalité\)/);
  assert.doesNotMatch(v, /Score de la soirée après ce jeu : A /);
  // 2.74.2 : celui qui pose change ; B pose, A répond, le score reste par animateur.
  const w = (await ask({ gameAsker: 'B', express: { game: 'qcm', right: 1, chosen: 2, won: false, score: { A: 0, B: 3 } } })).user;
  assert.match(w, /RÔLES DU JEU : B \(Laeti\) pose et ouvre l’intervention ; A \(Jeff\) répond ou parie\. Ne les inverse jamais\. Le point va à Jeff s’il trouve, sinon à Laeti/);
  assert.match(w, /Jeff choisit [^:]+: il se trompe, Laeti donne la bonne\. Score de la soirée après ce jeu : Jeff 0, Laeti 3 \(Laeti mène\)/);
  // Le panneau : celui qui pose ouvre.
  const p = loadPanel();
  p.run("var src = String(prepareAnnouncement);");
  assert.ok(p.run("src.indexOf(\"plan.opener = (hook && hook.asker) || (express && express.asker) || 'A';\", src.indexOf('if (hook || express) {')) > 0"));
});

test('la fin simple, une fois sur deux ; pas pour un jeu, une dédicace, un invité, l’ouverture ; « avec une chute » seulement si le moment s’y prête', async () => {
  const p = loadPanel();
  p.run('Math.random = () => 0.3;');
  assert.equal(p.run("plainEndFor({}, 'talkover', {})"), true);
  for (const x of ['{ game: true }', '{ dedic: true }', '{ guest: true }', '{ change: true }']) assert.equal(p.run("plainEndFor({}, 'interlude', " + x + ')'), false, x);
  assert.equal(p.run("plainEndFor({}, 'intro', {})"), false);
  p.run('Math.random = () => 0.7;');
  assert.equal(p.run("plainEndFor({}, 'interlude', {})"), false);
  const plain = (await ask({ plainEnd: true, power: 'max' })).user;
  assert.match(plain, /FIN SIMPLE, cette fois : pas de vanne ni de chute pour finir/);
  assert.match(plain, /PLEINE PUISSANCE : prends le temps d'écrire un vrai moment de radio, vivant, drôle ou touchant\. /);
  assert.match((await ask({ power: 'max' })).user, /avec une chute si le moment s’y prête/);
});

test('les promesses faites à l’antenne : notées, rappelées deux fois, tenues ou oubliées ; une ligne cachée « aucun » n’est pas un souvenir', async () => {
  const bg = loadBackground();
  const r = J(bg.run("splitMemory('A: Je te raconte après.\\nPROMESSE : Jeff racontera l’histoire du tiroir\\nSOUVENIR A : aucun\\nSOUVENIR B : rien.')"));
  assert.equal(r.spoken, 'A: Je te raconte après.');
  assert.equal(r.mem.promesse, 'Jeff racontera l’histoire du tiroir');
  assert.deepEqual(r.mem.souvenirs, [], 'ni « aucun » ni « rien »');
  assert.equal(J(bg.run("splitMemory('B: Voilà.\\nTENUE : l’histoire du tiroir')")).mem.tenue, 'l’histoire du tiroir');
  const p = loadPanel();
  p.run("var __logs = []; dlog = (c, m, d) => __logs.push(m); var s = { variety: {} };");
  p.run("promisesAired(s, { offered: [], made: 'Jeff racontera l’histoire du tiroir', kept: '' });");
  assert.deepEqual(J(p.run('promisesNow(s)')).map((x) => [x.t, x.left]), [['Jeff racontera l’histoire du tiroir', 2]]);
  p.run('promisesAired(s, { offered: promisesNow(s), made: "Laeti donnera son verdict", kept: "" });');
  assert.deepEqual(J(p.run('promisesNow(s)')).map((x) => [x.t, x.left]), [['Jeff racontera l’histoire du tiroir', 1], ['Laeti donnera son verdict', 2]]);
  // Tenue : elle part ; l'autre, rappelée une fois de plus.
  p.run('promisesAired(s, { offered: promisesNow(s), made: "", kept: "son verdict, enfin" });');
  assert.deepEqual(J(p.run('promisesNow(s)')), [], 'la seconde est tenue ; la première, rappelée deux fois, est oubliée');
  assert.ok(J(p.run('__logs')).includes('promesse tenue'));
  // La consigne : les promesses à tenir, et les lignes PROMESSE et TENUE.
  const u = (await ask({ promises: ['Laeti donnera son verdict'] })).user;
  assert.match(u, /PROMESSES FAITES À L'ANTENNE ET PAS ENCORE TENUES : « Laeti donnera son verdict »\. Tiens-en une cette fois si ça vient naturellement/);
  assert.match(u, /« PROMESSE : … » si quelqu'un vient d'annoncer ou de promettre quelque chose pour plus tard/);
  assert.match(u, /« TENUE : … » si cette intervention tient l'une des promesses citées plus haut/);
  assert.doesNotMatch((await ask({})).user, /TENUE : /, 'pas de promesse à tenir : pas de ligne TENUE');
});

test('une dédicace adressée à un animateur : il réagit, et l’intervention se fait à deux', async () => {
  const p = loadPanel();
  p.run("Object.assign(settings, { hostName: 'Jeff', cohostName: 'Laeti' });");
  assert.equal(p.run("hostNamed('Jeff')"), 'A');
  assert.equal(p.run("hostNamed('pour Laeti, ma radio préférée')"), 'B');
  assert.equal(p.run("hostNamed('Jeff et Laeti')"), '', 'les deux : personne en particulier');
  assert.equal(p.run("hostNamed('Marie')"), '');
  assert.equal(p.run("hostNamed('jéff')"), 'A', 'sans les accents ni la casse');
  const u = (await ask({ dedic: { to: 'Jeff', msg: 'Pour un film revu', from: 'Arthur', toHost: 'A' } })).user;
  assert.match(u, /Cette dédicace est adressée à A \(Jeff\), l’un des animateurs : c’est l’autre qui la lit, et Jeff réagit vraiment/);
  const solo = (await ask({ duo: false, dedic: { to: 'Jeff', msg: 'Salut', toHost: 'A' } })).user;
  assert.match(solo, /Cette dédicace t’est adressée, à toi : lis-la et réagis-y vraiment/);
});

test('la voix au milieu d’une discussion : une conversation, pas une annonce ; le ton d’animateur pour la dernière réplique', () => {
  const p = loadPanel();
  assert.equal(p.run("chatDirection('playful, witty French radio host, light humor')"), 'playful, witty French radio host, here simply chatting with the co-host across the table, conversational, not announcing, light humor');
  assert.equal(p.run("chatDirection('raw passionate rock radio host, gritty; calm, measured pace, audible smile, a beat of silence before the punchline')"),
    'raw passionate rock radio host, here simply chatting with the co-host across the table, conversational, not announcing, gritty; calm, measured pace, audible smile');
  const src = p.run('String(prepareAnnouncement)');
  assert.match(src, /const chatting = \(t, i\) => isDialog\(turns\) && i < turns\.length - 1 && !\(kind === 'intro' && i === 0\)/);
});

test('les béquilles au repos deux jours, et dites à l’IA ; les formats de jeu une fois par émission ; les coupures plus rares', () => {
  const p = loadPanel();
  p.run('learn.formulas = {}; store = () => {};');
  p.run("noteFormulas('B: Ça tombe bien, c’est parti ! Restez avec nous.')");
  assert.deepEqual(Object.keys(J(p.run('learn.formulas'))).sort(), ['parti', 'restez', 'tombebien']);
  assert.deepEqual(J(p.run('stockResting()')).sort(), ["c'est parti", 'restez avec nous', 'ça tombe bien']);
  assert.ok(p.run("!!stockFormula('Allez, ça tombe bien.')"));
  assert.ok(p.run("!!(noteFormulas('Je la reconnais en deux notes.'), stockFormula('Une voix que je repère entre mille.'))"));
  // 2.77.0 : « Pour ou contre » et « Le top 3 express » aussi, une fois par émission.
  assert.ok(p.run("CHAT_FORMATS.filter((f) => f.once).map((f) => f.id).join() === 'dilemme,minijeu,rubrique,pourcontre,top3'"));
  p.run("var s = { variety: { chatFormats: [], chatOnce: ['dilemme', 'minijeu', 'rubrique', 'pourcontre', 'top3'] } }; var seen = new Set(); themeCarteBlanche = () => false;");
  for (let i = 0; i < 40; i++) p.run("s.variety.chatFormats = []; seen.add(chatAngle(s, { id: 'bavardage', txt: '' }, 'interlude').format);");
  assert.ok(!['dilemme', 'minijeu', 'rubrique', 'pourcontre', 'top3'].some((f) => p.run('seen').has(f)), 'déjà passés dans l’émission');
  const src = p.run('String(planAnnouncement)');
  assert.match(src, /cuts: duo && Math\.random\(\) < \(kind === 'talkover' \? 0\.12 : 0\.2\) \? 1 : 0/);
});

test('les consignes : l’oral et les nombres, le point de départ, la coupure motivée, les prénoms, la dynamique et la variante permises, le conducteur', async () => {
  const { user, system } = await ask({ chatMode: true, cuts: 1, dynamic: 'ils sont complices', conducteur: 'un avis rapide sur la soirée' });
  assert.match(system, /C'EST DE L'ORAL : des phrases qu'on dit, pas qu'on écrit/);
  assert.match(system, /une année courte quand c'est clair \(« en 77 »\), des durées arrondies/);
  assert.match(user, /POINT DE DÉPART : amène la conversation à partir de quelque chose de vrai et de récent/);
  assert.match(user, /Pas d'incident inventé au studio/);
  assert.match(user, /l'un coupe la parole à l'autre, une seule fois, et pour une raison \(il connaît la réponse, il proteste, il n'y tient plus\)/);
  assert.match(user, /Le prénom ou le surnom de l'autre : une fois au plus dans toute l'intervention, jamais pour ponctuer la fin d'une réplique/);
  assert.match(user, /Dynamique possible cette fois[^\n]*si elle ne colle pas à ce qui se dit, joue la conversation simplement\) : ils sont complices/);
  assert.match(user, /c’est le point de départ de l’intervention\. Un sujet imposé par l’angle ne sert que s’il s’y rattache naturellement/);
  assert.doesNotMatch((await ask({ chatMode: true, guest: { phase: 'passage', name: 'Tom', gender: 'homme', role: 'spécialiste', away: 'Laeti' } })).user, /POINT DE DÉPART/);
  assert.doesNotMatch((await ask({ chatMode: true, facts: 'Une histoire vraie.' })).user, /POINT DE DÉPART/, 'une histoire à raconter a son point de départ');
  const p = loadPanel();
  assert.match(p.run("twistText('en chuchotant')"), /Variante possible cette fois, seulement si elle colle à ce qui se dit : en chuchotant\./);
});

test('le choix d’un animateur : ses raisons précédentes, pour ne pas reprendre la même image ; et son invité donne un conseil d’écoute une fois par visite', async () => {
  const bg = loadBackground({ reply: '{"artiste":"A","titre":"B","energie":3,"humeurs":"","pourquoi":"x"}' });
  await bg.run("hostPick({ kind: 'coeur', name: 'Laeti', energy: 2, history: [{ title: 'Sea of Love de Cat Power', skipped: false, why: 'une voix que je reconnais en deux notes' }] })");
  const txt = bg.__calls[0].body.messages[0].content;
  assert.match(txt, /« Sea of Love de Cat Power » : écouté jusqu’au bout \(ta raison : « une voix que je reconnais en deux notes »\)/);
  assert.match(txt, /Ta raison de cette fois ne reprend ni les images ni les expressions de tes raisons précédentes/);
  const p = loadPanel();
  p.run("var s = { guest: { phase: 'passage', key: 'rock', lessons: [] } }; Math.random = () => 0.9;");
  assert.equal(p.run('guestLesson(s).exercise'), false);
  p.run("s.guest.phase = 'depart';");
  assert.equal(p.run('guestLesson(s).exercise'), true, 'au départ');
  assert.equal(p.run('guestLesson(s).exercise'), false, 'une fois par visite');
  // La consigne : l'avis à lui, pas tranché ; le conseil d'écoute seulement s'il est permis.
  const g = (extra) => ask({ cohost: 'Tom', guest: Object.assign({ phase: 'passage', name: 'Tom', gender: 'homme', role: 'spécialiste rock', visits: 0, away: 'Laeti' }, extra) });
  assert.match((await g({})).user, /un avis à lui|son avis à lui/);
  assert.doesNotMatch((await g({})).user, /un avis tranché/);
  assert.match((await g({ lesson: { hint: 'un instrument', done: [], exercise: true } })).user, /Tu peux finir par un conseil d'écoute aux auditeurs \(une chose à guetter\), une seule fois/);
});
