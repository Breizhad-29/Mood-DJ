'use strict';
// 2.52 : les familles de thèmes (39 au départ, 40 depuis la 2.77.3 avec « Pieds et chaussures »). Chaque sujet, élément de l'univers, détail des fiches et intervention passée à
// l'antenne a une famille ; une famille entendue se repose une heure (l'émission pour les personnages, l'intrigue et
// les légendes). Et la carte blanche : l'IA invente un sujet, une valeur de case ou une famille, selon le réglage.
const test = require('node:test');
const assert = require('node:assert/strict');
const { loadPanel, loadBackground, FAKE_DOM } = require('./helpers');

const plain = (x) => JSON.parse(JSON.stringify(x));
const MIN = 60e3;

test('les 40 familles : six groupes, des noms uniques, et chacune a des sujets', () => {
  const p = loadPanel();
  const fams = plain(p.run('THEME_BASE.map((f) => ({ id: f.id, g: f.g, name: f.name, en: f.en, once: !!f.once }))'));
  assert.equal(fams.length, 40);
  assert.equal(new Set(fams.map((f) => f.id)).size, 40);
  assert.equal(new Set(fams.map((f) => f.name)).size, 40);
  assert.ok(fams.every((f) => f.en && f.name));
  assert.deepEqual([...new Set(fams.map((f) => f.g))], plain(p.run('THEME_GROUPS.map((g) => g[0])')));
  assert.deepEqual(fams.filter((f) => f.once).map((f) => f.id), ['pieds', 'personnages', 'intrigue', 'legendes']);
  // Chaque famille a au moins un sujet dans les listes (papotage, formats, discussions autour de la musique).
  const count = plain(p.run("(() => { const c = {}; const add = (l, k) => l.forEach((t) => familiesOf(t, k).forEach((f) => { c[f] = (c[f] || 0) + 1; }));" +
    'Object.keys(CHAT_TOPICS).forEach((k) => add(CHAT_TOPICS[k], k)); Object.keys(CHAT_POOL).forEach((k) => add(CHAT_POOL[k], k)); Object.keys(ANGLE_TOPICS).forEach((k) => add(ANGLE_TOPICS[k], k)); return c; })()'));
  for (const f of fams) assert.ok(count[f.id] >= 1, 'famille sans sujet : ' + f.id);
});

test('classement : le café sous toutes ses formes, les cases, les listes faites pour une famille, la musique d’abord', () => {
  const p = loadPanel();
  const fam = (t, list) => plain(p.run('familiesOf(' + JSON.stringify(t) + ', ' + JSON.stringify(list || '') + ')'));
  // Ce que la 2.51 tenait pour des sujets différents : une seule famille.
  for (const t of ['le café ou le thé du moment, et la tasse de trop', 'la tasse préférée, et pourquoi on n\'en change pas', 'thé ou café',
    'la bouilloire ou la cafetière du studio, et ses humeurs', 'ce qu\'il ou elle boit pendant l\'émission', 'le compteur de cafés (Laeti annonce un chiffre, Jeff corrige)']) {
    assert.ok(fam(t).includes('boissons'), t);
  }
  assert.deepEqual(fam('un café toujours trop chaud, ou toujours tiède', 'dilemme'), ['imaginaire', 'boissons']);
  // La famille d'une case : une destination, c'est un voyage.
  assert.deepEqual(fam('{destination} : y aller un jour, ou jamais', 'voyages'), ['voyages']);
  assert.deepEqual(fam('ce que {proche} a dit ce matin', 'famille'), ['famille']);
  // Une liste faite pour une famille la donne toujours, en premier.
  assert.deepEqual(fam('la randonnée du dimanche, et le raccourci qui n\'en était pas un', 'loisirs'), ['loisirs', 'sport']);
  // Dans une discussion autour de la musique, les familles de la musique d'abord.
  assert.deepEqual(fam('chanter plus fort que la radio en voiture', 'aveu'), ['chanter', 'ecoute']);
  // Les pièges : « en ce moment » n'est pas l'intrigue, la batterie d'un téléphone n'est pas un instrument.
  assert.ok(!fam('ce qui fait rire en ce moment', 'soi').includes('intrigue'));
  assert.deepEqual(fam('un téléphone à trois pour cent de batterie', 'quotidien'), ['ecrans']);
  assert.deepEqual(fam('ni oui ni non, pendant trois répliques', 'minijeu'), []);
  // Les grands événements sportifs : leur famille, et jamais un résultat du jour (l'IA ne le connaît pas).
  assert.deepEqual(fam('{evenement} : vibrer devant l\'écran, ou s\'en moquer complètement', 'evenements').slice(0, 1), ['competitions']);
  assert.match(p.run('CHAT_NOTES.evenements'), /jamais un score, un résultat ou une actualité sportive/);
  // Deux familles au plus pour un sujet de liste.
  for (const k of ['quotidien', 'studio', 'soi', 'famille', 'courses']) for (const t of p.run('CHAT_TOPICS.' + k)) assert.ok(fam(t, k).length <= 2, t);
});

test('repos : une heure après son passage, l’émission entière pour les personnages, quelques minutes pour une intervention préparée', () => {
  const p = loadPanel();
  p.run('store = () => {}; var __now = Date.now();' +
    "airJournal = cleanJournal([{ t: __now - 30 * 60e3, sid: 's1', idea: 'le café', subj: [], fam: ['boissons'] }, { t: __now - 70 * 60e3, sid: 's0', idea: 'la chaise', subj: [], fam: ['materiel'] }," +
    "{ t: __now - 3 * 3600e3, sid: 's1', idea: 'Marielle', subj: [], fam: ['personnages', 'meteo'] }, { t: __now - 3 * 3600e3, sid: 's0', idea: 'l’intrigue', subj: [], fam: ['intrigue'] }]);" +
    "var __s = { id: 's1', variety: {} };");
  const rest = () => [...p.run('themeResting(__s, __now)')].sort();
  // Le café (il y a 30 minutes), les personnages (dans cette émission) ; pas la chaise (70 minutes), pas l'intrigue d'une
  // autre émission, ni la météo d'il y a trois heures.
  assert.deepEqual(rest(), ['boissons', 'personnages']);
  // Une intervention préparée compte tout de suite, dix minutes.
  p.run("themePlanNote(__s, ['voyages'], __now - 5 * 60e3); themePlanNote(__s, ['sport'], __now - 15 * 60e3);");
  assert.deepEqual(rest(), ['boissons', 'personnages', 'voyages']);
  // Le journal garde les familles, le sujet imposé et l'élément de l'univers.
  const e = plain(p.run("cleanJournal([{ t: __now, sid: 's', idea: 'x', subj: [], fam: ['boissons', 'BAD!', 3], top: 'thé ou café', lo: 'la station emet' }])[0]"));
  assert.deepEqual(e.fam, ['boissons']);
  assert.equal(e.top, 'thé ou café');
  assert.equal(e.lo, 'la station emet');
  // Les émissions passées sont rappelées aussi par famille.
  p.run("airJournal = cleanJournal([{ t: __now - 2 * 86400e3, sid: 'hier', cat: 'bavardage', angle: 'bavardage', idea: 'Laeti et son cinquième café', subj: [], fam: ['boissons'] }]);");
  assert.equal(plain(p.run("airLinesFor({ id: 's1' }, { subjects: [], angle: 'chambre', cat: 'discussions', rub: '', now: __now, fams: ['boissons'] })")).before.length, 1);
  assert.equal(plain(p.run("airLinesFor({ id: 's1' }, { subjects: [], angle: 'chambre', cat: 'discussions', rub: '', now: __now, fams: ['voyages'] })")).before.length, 0);
});

test('tirage : un sujet, une valeur de case, un format ou un angle dont la famille se repose ne sort pas', () => {
  const p = loadPanel();
  p.run("store = () => {}; airJournal = []; airLog = { gag: '', chat: [], topics: {} }; var __now = Date.now(); var __s = { id: 's1', variety: { angles: [], planAt: __now } };" +
    "airJournal = cleanJournal([{ t: __now - 10 * 60e3, sid: 's1', idea: 'le café', subj: [], fam: ['boissons', 'materiel', 'imaginaire', 'auditeurs'] }]);");
  // Aucun sujet de papotage ne parle de café ou du matériel du studio.
  for (let i = 0; i < 60; i++) {
    const t = p.run("drawTopic(__s, 'bavardage', CHAT_DUO, true, 'papotage')");
    const f = plain(p.run('subjectFams(' + JSON.stringify(t) + ", 'papotage')"));
    assert.ok(!f.includes('boissons') && !f.includes('materiel') && !f.includes('imaginaire'), t + ' : ' + f);
  }
  // Les cases : « le bulletin de santé de {patient} » ne tombe ni sur la cafetière ni sur la bouilloire.
  for (let i = 0; i < 40; i++) assert.doesNotMatch(p.run("fillSlots(__s, 'le bulletin de santé de {patient}')"), /cafetière|bouilloire/);
  // Tout au repos : on prend quand même un sujet (jamais de trou).
  p.run("airJournal = cleanJournal([{ t: __now - 60e3, sid: 's1', idea: 'x', subj: [], fam: ['auditeurs'] }]);");
  assert.ok(p.run("drawTopic(__s, 'bavardage', CHAT_POOL.auditeurs, true, 'auditeurs')"));
  // Les formats : le « tu préfères » (toujours de l'imaginaire) ne sort pas quand l'imaginaire se repose.
  p.run("hasKey = false; airJournal = cleanJournal([{ t: __now - 60e3, sid: 's1', idea: 'x', subj: [], fam: ['imaginaire'] }]);");
  const formats = [];
  for (let i = 0; i < 80; i++) { p.run('__s.variety.chatFormats = [];'); formats.push(p.run("chatAngle(__s, { id: 'bavardage', solo: false }, 'interlude').format")); }
  assert.ok(!formats.includes('dilemme'), formats.join(','));
  // Les angles de discussion : « un mot aux auditeurs » (tous ses sujets parlent des auditeurs) ne sort pas.
  p.run("Object.assign(settings, { claudeAnnounce: true, radioFreq: 'every', programme: false }); settings.talkMix = { titres: 0, anecdotes: 0, discussions: 100, jeux: 0, bavardage: 0 };" +
    "airJournal = cleanJournal([{ t: __now - 60e3, sid: 's1', idea: 'x', subj: [], fam: ['auditeurs'] }]); var __ids = [];" +
    "for (var i = 0; i < 60; i++) { var pl = planAnnouncement(__s, 'interlude', { title: 'A', artist: 'B' }, { title: 'C', artist: 'D', key: 'k' + i }, __now + i * 1000, null, 0, false); __ids.push(pl.angle.id); }");
  assert.ok(!plain(p.run('__ids')).includes('auditeur'));
});

test('univers : découpé en éléments, un seul par intervention, pas deux fois dans l’émission, l’intrigue avance une fois', () => {
  const p = loadPanel();
  p.run("store = () => {}; airJournal = []; settings.stationLore = 'La station émet depuis une péniche, avec une machine à café qu’il faut taper. On y croise Gary, l’ingénieur du son, et Pixel, le chat du studio. Légende de la station : la grande coupure de courant. Leur histoire : {A} et {B} se sont rencontrés dans un karaoké. En ce moment : quelqu’un vole les biscuits du studio.';" +
    "settings.cast = []; var __s = { id: 's1', variety: {} };");
  const els = plain(p.run('loreElements()'));
  assert.deepEqual(els.map((e) => e.fams[0]), ['studio', 'personnages', 'legendes', 'duo', 'intrigue']);
  assert.ok(els[0].fams.includes('boissons'), 'la machine à café');
  // Cinq tirages : cinq éléments différents ; au sixième, plus rien (tout a servi, ou se repose).
  const picks = [];
  for (let i = 0; i < 5; i++) { const x = plain(p.run('loreDraw(__s, false, Date.now())')); if (x) picks.push(x); }
  assert.equal(new Set(picks.map((x) => x.key)).size, picks.length);
  assert.equal(p.run('loreDraw(__s, false, Date.now())'), null);
  // « Des nouvelles de la station » en a besoin : il en reçoit un quand même.
  assert.ok(p.run('loreDraw(__s, true, Date.now())'));
  // L'intrigue n'avance qu'une fois dans l'émission.
  const intr = picks.filter((x) => x.fams.includes('intrigue'));
  assert.equal(intr.length, 1);
  assert.equal(intr[0].advance, true);
  // Une famille au repos écarte son élément (la machine à café, après un café).
  p.run("var __s2 = { id: 's2', variety: {} }; airJournal = cleanJournal([{ t: Date.now() - 60e3, sid: 's2', idea: 'x', subj: [], fam: ['boissons'] }]);");
  for (let i = 0; i < 4; i++) { const x = plain(p.run('loreDraw(__s2, false, Date.now())')); if (x) assert.ok(!x.fams.includes('boissons'), x.text); }
});

test('fiches : un détail ou un souvenir dont la famille se repose n’affleure pas, le running gag attend', () => {
  const p = loadPanel();
  p.run("store = () => {}; Object.assign(settings, PRESET_JEFF_LAETI); hostMemory = { A: [{ t: 'Jeff a fait le tour de l’Islande en van', at: 1, f: ['voyages'] }], B: [], L: [] };" +
    "airJournal = cleanJournal([{ t: Date.now() - 60e3, sid: 's1', idea: 'x', subj: [], fam: ['boissons', 'voyages', 'metiers'] }]);");
  for (let i = 0; i < 40; i++) {
    const fo = plain(p.run("ficheFocus({ id: 's1', variety: { n: 0 } }, 'interlude', ['A', 'B'], Date.now())"));
    if (fo.facet) {
      assert.ok(!/thé ou café|mug|Islande|cadreur|ingénieure du son/.test(fo.facet.text), fo.facet.text);
      assert.ok(!fo.facet.f.some((f) => ['boissons', 'voyages', 'metiers'].includes(f)));
    }
  }
  // Le compteur de cafés (running gag) attend que le café ne se repose plus.
  p.run("var __v = { id: 's1', variety: { n: 10, gagAt: 0, gag: 'le compteur de cafés (Laeti annonce un chiffre, Jeff corrige : « Cinquième, Laet’. »)' } };");
  assert.equal(p.run("ficheFocus(__v, 'interlude', ['A', 'B'], Date.now()).gag"), null);
  p.run('airJournal = [];');
  assert.match(p.run("ficheFocus(__v, 'interlude', ['A', 'B'], Date.now()).gag"), /compteur de cafés/);
  // Un souvenir retenu garde ses familles (données par l'IA, sinon ses mots).
  p.run("rememberSelf('B', 'Laeti a appris le surf au Portugal', ['sport', 'voyages']); rememberSelf('A', 'Jeff boit son café sans sucre');");
  assert.deepEqual(plain(p.run('hostMemory.B[0].f')), ['sport', 'voyages']);
  assert.ok(plain(p.run('hostMemory.A[1].f')).includes('boissons'));
});

test('consignes : la liste des familles (en cache), les thèmes au repos, le carnet et les souvenirs avec leurs familles, l’univers élément par élément', async () => {
  const bg = loadBackground({ reply: "A: Cinquième café, Laet'.\nB: Quatrième !\nCARNET : le compteur de cafés | thèmes : Boissons chaudes\nSOUVENIR B : a renversé son mug | thèmes : Boissons chaudes, Matériel du studio\nSUJET : le café du matin, trop fort.\nFAMILLE NEUVE : Les bonnes manières — la politesse, le savoir-vivre\nCASE destination : la Patagonie" });
  const ask = async (payload) => {
    bg.__calls.length = 0;
    const out = await bg.run('writeAnnouncement(' + JSON.stringify(payload) + ')');
    const b = bg.__calls[0].body;
    return { out, stable: b.system[0].text, variable: b.system[1] ? b.system[1].text : '', user: b.messages[0].content };
  };
  const base = { kind: 'interlude', host: 'Jeff', cohost: 'Laeti', duo: true, turns: 3, next: 'Titre de Artiste', persona: { a: 'fiche', b: 'fiche', memA: ['a vu Blur en 1998'], memB: [] } };
  const one = await ask(Object.assign({ themes: ['Boissons chaudes', 'Voyages'], themeRest: ['Boissons chaudes'] }, base));
  assert.match(one.stable, /FAMILLES DE THÈMES \([^)]+\) : Boissons chaudes ; Voyages\./);
  assert.match(one.user, /THÈMES AU REPOS, déjà abordés tout à l'heure : n'y va pas, même par un détour, un souvenir, un objet ou une allusion : Boissons chaudes\./);
  assert.match(one.user, /puis « \| thèmes : » et la ou les familles de thèmes de la liste dont vous avez parlé \(deux au plus\)/);
  assert.match(one.user, /en une courte phrase à la troisième personne, suivie de « \| thèmes : » et de sa famille de thèmes/);
  // Les souvenirs : pour la cohérence, plus « une allusion de temps en temps ».
  assert.match(one.variable, /pour rester cohérent, sans le contredire ; n'y reviens pas de toi-même/);
  assert.doesNotMatch(one.variable, /une allusion de temps en temps/);
  // Les lignes cachées : rien n'est lu, tout repart vers le panneau.
  const [spoken, hidden] = one.out.split('\n@@MDJ@@');
  assert.equal(spoken, "A: Cinquième café, Laet'.\nB: Quatrième !");
  const hd = JSON.parse(hidden);
  assert.equal(hd.carnet, 'le compteur de cafés');
  assert.deepEqual(hd.themes, ['Boissons chaudes']);
  assert.deepEqual(hd.souvenirs, [{ who: 'B', text: 'a renversé son mug', themes: ['Boissons chaudes', 'Matériel du studio'] }]);
  assert.equal(hd.sujet, 'le café du matin, trop fort');
  assert.deepEqual(hd.famNew, { name: 'Les bonnes manières', desc: 'la politesse, le savoir-vivre' });
  assert.deepEqual(hd.cases, { destination: 'la Patagonie' });
  // La même liste de familles, une autre liste au repos : la partie fixe (le cache) ne bouge pas.
  const two = await ask(Object.assign({ themes: ['Boissons chaudes', 'Voyages'], themeRest: ['Voyages'] }, base));
  assert.equal(two.stable, one.stable);
  // Sans familles (une ancienne demande) : le carnet d'avant, sans thèmes.
  const old = await ask(base);
  assert.doesNotMatch(old.user, /thèmes|THÈMES/);
  // L'univers : un élément, et l'intrigue qui avance ou pas.
  const lore = (pick, advance) => ({ text: 'La station émet depuis un camion. En ce moment : un déménagement.', memories: [], pick, advance, fams: [] });
  const l1 = await ask(Object.assign({ lore: lore('En ce moment : un déménagement.', true) }, base));
  assert.match(l1.user, /glisse UNE référence à cet univers, et à cet élément-là seulement : « En ce moment : un déménagement »/);
  assert.match(l1.user, /n'en parle pas cette fois, ni de ce qui s'est déjà passé\. Tu peux faire avancer un tout petit peu l'intrigue en cours\./);
  const l2 = await ask(Object.assign({ lore: lore('La station émet depuis un camion.', false) }, base));
  assert.match(l2.user, /L'intrigue en cours n'avance pas cette fois\./);
  // La réécriture pour un thème au repos.
  const r = await ask(Object.assign({ retry: { why: 'theme', quote: 'Boissons chaudes', first: 'Encore un café.' } }, base));
  assert.match(r.user, /RÉÉCRITURE DEMANDÉE : ta première version revenait sur un thème au repos, déjà abordé tout à l'heure \(« Boissons chaudes »\), même par un détour/);
});

// Une émission de test : la fausse IA rend le texte voulu.
const SETUP = "var __calls = []; var __replies = []; claude = async (action, payload) => { if (action === 'announce') { __calls.push(JSON.parse(JSON.stringify(payload))); var r = __replies.length ? __replies.shift() : 'Encore une histoire, numéro ' + __calls.length + ', et puis le titre.'; return r; } return {}; };" +
  "factsFor = async () => ({ text: 'Le titre a été écrit en une nuit.', src: 'wiki' }); genreFacts = async () => ({ title: 'Rock', text: 'Le rock.' }); weatherLine = async () => '';" +
  "speak = async () => {}; call = async () => ({ ok: true }); callSafe = async () => ({ ok: true }); store = () => {}; toldCache = {}; airJournal = []; wikiCache = {}; airLog = { gag: '', chat: [], topics: {} };" +
  "Object.assign(settings, { radio: true, programme: false, claudeAnnounce: true, radioFreq: 'every', rhythm: 'regulier', guestFreq: 0, hostPicks: 0, loreLevel: 0, voiceEngine: 'systeme', hostName: 'Alex' }); hasKey = true;" +
  "settings.talkMix = { titres: 0, anecdotes: 0, discussions: 0, jeux: 0, bavardage: 100 };" +
  "var __t = (k) => ({ key: 'k' + k, title: 'Titre ' + k, artist: 'Artiste ' + k, energy: 3 });" +
  "var __mk = (id) => ({ id: id || 's1', sel: clone(DEFAULT_SEL), queue: [], played: [], lastLines: [], startedAt: Date.now(), transitions: 3 });";
const reply = (text, hidden) => text + '\n@@MDJ@@' + JSON.stringify(hidden);

test('à l’antenne : les familles du sujet et celles dites par l’IA vont au journal ; un détour par un thème au repos est réécrit', async () => {
  const p = loadPanel();
  p.run(SETUP + "var __s = __mk(); themeCarteBlanche = () => false;");
  p.run('__replies.push(' + JSON.stringify(reply('Le dernier voyage de Sam, un train de nuit vers la mer, quatorze heures sans dormir.', { carnet: 'le train de nuit de Sam', themes: ['Voyages', 'Trajets et transports'] })) + ');');
  const a1 = await p.run("prepareAnnouncement(__s, 'interlude', __t(1), __t(2), Date.now() + 6e4, { voice: 'later' })");
  await p.run('sayIt')(a1);
  const e1 = plain(p.run('airJournal[0]'));
  assert.ok(e1.fam.includes('voyages') && e1.fam.includes('trajets'), JSON.stringify(e1.fam));
  // Le sujet imposé est noté avec l'intervention.
  assert.ok(e1.top && plain(p.run('__calls[0]')).angle.includes(e1.top), e1.top);
  // La suivante reçoit ces familles au repos, et revient quand même au train : réécriture, une seule.
  p.run('__replies.push(' + JSON.stringify(reply('Tiens, en parlant de train, le mien avait trois heures de retard ce matin, une épopée.', { carnet: 'le train en retard', themes: ['Trajets et transports'] })) + ');' +
    '__replies.push(' + JSON.stringify(reply('Le chauffage du studio a encore décidé de souffler comme une forge, et personne n’ose y toucher.', { carnet: 'le chauffage du studio', themes: ['Le studio comme lieu'] })) + ');');
  const a2 = await p.run("prepareAnnouncement(__s, 'interlude', __t(2), __t(3), Date.now() + 6e4, { voice: 'later' })");
  const calls = plain(p.run('__calls'));
  assert.equal(calls.length, 3, 'une réécriture');
  assert.ok(calls[1].themeRest.includes('Voyages') && calls[1].themeRest.includes('Trajets et transports'));
  assert.equal(calls[2].retry.why, 'theme');
  assert.equal(calls[2].retry.quote, 'Trajets et transports');
  assert.match(a2.text, /chauffage/);
  await p.run('sayIt')(a2);
  assert.ok(plain(p.run('airJournal[1].fam')).includes('studio'));
  // Pas le temps (l'antenne est dans dix secondes) : la première version passe.
  p.run('__replies.push(' + JSON.stringify(reply('Et le chauffage, encore lui, qui siffle à chaque fois qu’on lance un disque.', { carnet: 'le chauffage, encore', themes: ['Le studio comme lieu'] })) + ');');
  await p.run("prepareAnnouncement(__s, 'interlude', __t(3), __t(4), Date.now() + 1e4, { voice: 'later' })");
  assert.equal(p.run('__calls.length'), 4);
});

test('carte blanche : l’IA invente le sujet ; il est gardé selon le réglage, sans doublon, avec sa famille', async () => {
  const p = loadPanel();
  p.run(SETUP + "var __s = __mk(); themeCarteBlanche = () => true; themeStore = cleanThemeStore({}); settings.themeCreate = 'review';");
  const air = async (text, hidden) => {
    p.run('__replies.push(' + JSON.stringify(reply(text, hidden)) + ');');
    const a = await p.run("prepareAnnouncement(__s, 'interlude', __t(Math.random()), __t(Math.random()), Date.now() + 6e4, { voice: 'later' })");
    await p.run('sayIt')(a);
    return a;
  };
  // La consigne : pas de sujet imposé, la ligne SUJET, et la famille neuve permise.
  const a1 = await air('Bon, la politesse se perd, paraît-il, mais pas chez nous, jamais de la vie.', { carnet: 'la politesse', themes: ['Les bonnes manières'], sujet: 'la politesse qui se perd, ou pas', famNew: { name: 'Les bonnes manières', desc: 'politesse et savoir-vivre' } });
  const c1 = plain(p.run('__calls[0]'));
  assert.match(c1.angle, /Cette fois, pas de sujet imposé : invente-le toi-même/);
  assert.match(c1.angle, /« FAMILLE NEUVE : son nom en deux à quatre mots — ce qu'elle couvre »/);
  assert.doesNotMatch(c1.angle, /Sujet imposé cette fois :/);
  // « À valider » : la famille attend, son sujet est gardé mais ne sort pas encore.
  const st = plain(p.run('themeStore'));
  assert.equal(st.fams.length, 1);
  assert.equal(st.fams[0].status, 'pending');
  assert.deepEqual(st.subjects.map((x) => x.t), ['la politesse qui se perd, ou pas']);
  assert.deepEqual(st.subjects[0].f, [st.fams[0].id]);
  assert.deepEqual(plain(p.run('airJournal[0].fam')), [st.fams[0].id]);
  assert.equal(p.run('airJournal[0].top'), 'la politesse qui se perd, ou pas');
  const list = st.subjects[0].list;
  assert.deepEqual(plain(p.run('aiSubjectsFor(' + JSON.stringify(list) + ', false)')), []);
  p.run('themeAccept(themeStore.fams[0].id)');
  assert.deepEqual(plain(p.run('aiSubjectsFor(' + JSON.stringify(list) + ', false)')), ['la politesse qui se perd, ou pas']);
  // Une famille neuve déjà couverte par les 39 n'est pas créée : le café du matin, c'est « Boissons chaudes ».
  // Et une seule famille neuve par émission, de toute façon.
  p.run('__s = __mk("s2"); var __n2 = themeStore.subjects.length;');
  await air('Mon café de ce matin était bien trop fort, je tremble encore un peu, regardez.', { carnet: 'le café trop fort', themes: [], sujet: 'le café du matin, beaucoup trop fort', famNew: { name: 'Le café du matin', desc: 'le café' } });
  assert.equal(p.run('themeStore.fams.length'), 1);
  assert.ok(plain(p.run('airJournal[1].fam')).includes('boissons'));
  // Un sujet qui existe déjà (à l'apostrophe près) n'est pas gardé deux fois.
  const n = p.run('themeStore.subjects.length');
  await air('Lisbonne, le tram vingt-huit, et ce vendeur de châtaignes inoubliable sur la place.', { carnet: 'Lisbonne', themes: ['Voyages'], sujet: 'le dernier voyage, et le détail qu’on n’oublie pas' });
  assert.equal(p.run('themeStore.subjects.length'), n);
  // Trois sujets au plus par émission.
  const said = { 'les cadeaux d’anniversaire ratés de toute une vie': 'Mon pire cadeau ? Une lampe en forme de poisson, offerte deux années de suite.',
    'le pire nom de wifi entendu chez des amis': 'Chez Paulo, le réseau s’appelle « Pas pour toi », et franchement ça marche.',
    'la meilleure façon de plier un drap-housse': 'Le drap-housse, personne ne sait le plier, c’est un mystère national.' };
  for (const t of Object.keys(said)) await air(said[t], { carnet: t, themes: [], sujet: t });
  assert.equal(p.run('themeStore.subjects.length - __n2'), 3);
  // « Jamais » : rien n'est gardé.
  p.run("settings.themeCreate = 'off'; __s = __mk('s3');");
  const before = p.run('themeStore.subjects.length');
  await air('Encore un sujet tout neuf, les plantes qui ne poussent que chez les autres.', { carnet: 'les plantes', themes: [], sujet: 'les plantes qui ne poussent que chez les autres', famNew: { name: 'La chance des autres', desc: 'ce qui marche toujours mieux ailleurs' } });
  assert.equal(p.run('themeStore.subjects.length'), before);
  assert.equal(p.run('themeStore.fams.length'), 1);
  assert.doesNotMatch(plain(p.run('__calls[__calls.length - 1]')).angle, /FAMILLE NEUVE/);
});

test('cases laissées à l’IA : la valeur choisie rejoint la liste, une seule fois', async () => {
  const p = loadPanel();
  p.run(SETUP + "var __s = __mk(); themeCarteBlanche = () => false; themeOpenSlot = (s, base) => (/\\{destination\\}/.test(base) ? 'destination' : ''); themeStore = cleanThemeStore({});" +
    "settings.themeCreate = 'free'; drawTopic = () => '{destination} : y aller un jour, ou jamais';" +
    // Le format « tu préfères » compose parfois son propre dilemme sans passer par drawTopic : un essai sur quinze
    // échouait. Ici, le bavardage simple, dont le sujet vient de drawTopic.
    "CHAT_FORMATS.forEach((f) => { if (f.id !== 'papotage') f.w = 0; });");
  p.run('__replies.push(' + JSON.stringify(reply('La Patagonie, le vent, les glaciers : un jour, promis, j’y vais avec un bonnet.', { carnet: 'la Patagonie', themes: ['Voyages'], cases: { destination: 'la Patagonie' } })) + ');');
  const a = await p.run("prepareAnnouncement(__s, 'interlude', __t(1), __t(2), Date.now() + 6e4, { voice: 'later' })");
  const c = plain(p.run('__calls[0]'));
  assert.match(c.angle, /\[une destination de voyage, à toi de choisir\] : y aller un jour, ou jamais/);
  assert.match(c.angle, /« CASE destination : »/);
  await p.run('sayIt')(a);
  assert.ok([...p.run("slotValues('destination')")].includes('la Patagonie'));
  // Déjà dans la liste (« l'Islande ») : pas de doublon.
  assert.equal(p.run("themeAddSlotValue(__s, 'destination', 'l’Islande')"), null);
});

test('ce que l’auditeur en fait : accepter, renommer, fusionner, retirer (et l’IA ne recrée pas une famille retirée)', () => {
  const p = loadPanel();
  p.run("store = () => {}; var __s = { id: 's1', variety: {} }; settings.themeCreate = 'review'; themeStore = cleanThemeStore({}); airJournal = [];" +
    "var __id = themeFamilyFor(__s, 'Les bonnes manières', 'politesse et savoir-vivre'); themeAddSubject(__s, 'papotage', 'la politesse qui se perd, ou pas', [__id], false);");
  assert.match(p.run('__id'), /^ia_/);
  // Le nom compris, même un peu différent.
  assert.deepEqual(plain(p.run("themeIdsFromNames(['les bonnes manieres', 'Boissons chaudes', 'aucun'])")), [p.run('__id'), 'boissons']);
  // Renommée : l'ancien nom reste compris.
  assert.equal(p.run("themeRename(__id, 'Savoir-vivre')"), true);
  assert.deepEqual(plain(p.run("themeIdsFromNames(['Les bonnes manières'])")), [p.run('__id')]);
  // Fusionnée dans une famille de départ : ses sujets et ses passages la suivent.
  p.run("airJournal = cleanJournal([{ t: Date.now(), sid: 's1', idea: 'x', subj: [], fam: [__id] }]); var __snap = themeSnapshot(); themeMerge(__id, 'habitudes');");
  assert.equal(p.run('themeStore.fams.length'), 0);
  assert.deepEqual(plain(p.run('themeStore.subjects[0].f')), ['habitudes']);
  assert.deepEqual(plain(p.run('airJournal[0].fam')), ['habitudes']);
  assert.deepEqual(plain(p.run("themeIdsFromNames(['Savoir-vivre'])")), ['habitudes']);
  // Annuler rend tout comme avant.
  p.run('themeRestore(__snap);');
  assert.equal(p.run('themeStore.fams.length'), 1);
  // Retirée : ses sujets partent avec elle, et l'IA ne la recrée pas.
  p.run('themeRemove(__id); __s.variety.made = {};');
  assert.equal(p.run('themeStore.fams.length'), 0);
  assert.equal(p.run('themeStore.subjects.length'), 0);
  assert.equal(p.run("themeFamilyFor(__s, 'Savoir vivre', 'la politesse')"), null);
  // Vingt familles de l'IA au plus.
  p.run("['zorblax', 'quintor', 'frimbal', 'gloxan', 'tarvim', 'plonkel', 'drevix', 'mazorn', 'krilbo', 'snovet', 'pludrix', 'wexmor', 'yarblo', 'zentic', 'fobrel', 'grazzo', 'hulvim', 'jexpar', 'kordu', 'lumbax', 'mirvok', 'nerpol', 'oxtrel', 'pazzim', 'quorbi']" +
    ".forEach((n) => { __s.variety.made = {}; themeFamilyFor(__s, n, ''); });");
  assert.equal(p.run('themeStore.fams.length'), 20);
  // Tout part dans la sauvegarde, et se range au chargement.
  assert.ok([...p.run('BACKUP_KEYS')].includes('themeStore'));
  const clean = plain(p.run("cleanThemeStore({ fams: [{ id: 'pas bon', name: 'x' }, { id: 'ia_ok1234', name: 'Bonne famille', status: 'ok' }], subjects: [{ t: 'un sujet', list: 'papotage', f: ['ia_ok1234', 'inconnue'] }], slots: { destination: [{ v: 'la Lune' }], 'MAUVAIS': [{ v: 'x' }] } })"));
  assert.deepEqual(clean.fams.map((f) => f.id), ['ia_ok1234']);
  assert.deepEqual(clean.subjects[0].f, ['ia_ok1234']);
  assert.deepEqual(Object.keys(clean.slots), ['destination']);
  assert.equal(p.run('DEFAULT_SETTINGS.themeCreate'), 'review');
});

test('écran : la carte « Familles de thèmes » et les thèmes de chaque intervention dans l’historique', () => {
  const p = loadPanel();
  p.run(FAKE_DOM);
  p.run("hasKey = true; store = () => {}; render = () => {}; settings.uiLang = 'fr'; airJournal = cleanJournal([{ t: Date.now() - 60e3, sid: 'x', cat: 'bavardage', idea: 'le café', subj: [], fam: ['boissons'] }]);" +
    "themeStore = cleanThemeStore({ fams: [{ id: 'ia_abc123', name: 'Les bonnes manières', desc: 'politesse', status: 'pending' }], subjects: [{ t: 'la politesse qui se perd', list: 'papotage', f: ['ia_abc123'] }], slots: { destination: [{ v: 'la Patagonie' }] } });");
  const text = (x) => { const out = []; const walk = (y) => { if (Array.isArray(y)) return y.forEach(walk); if (!y) return; if (y.text !== undefined) out.push(y.text); (y.kids || []).forEach(walk); }; walk(x); return out.join(' | '); };
  const closed = text(p.run('themesCard()'));
  assert.match(closed, /Familles de thèmes/);
  assert.match(closed, /Jamais \| À valider \| Libre/);
  assert.match(closed, /41 familles · 1 créée par l’IA, dont 1 à valider · 1 sujet et 1 valeur inventés\./);
  assert.match(closed, /À valider \| Les bonnes manières \| politesse \| Accepter \| Renommer \| Retirer/);
  assert.doesNotMatch(closed, /Boissons chaudes \| au repos/);
  p.run("themeUi.open = true; themeUi.fam = 'boissons';");
  const open = text(p.run('themesCard()'));
  assert.match(open, /Vie de tous les jours \| Boissons chaudes \| au repos \| 1 passage/);
  assert.match(open, /le café ou le thé du moment, et la tasse de trop/);
  assert.match(open, /Créées par l’IA \| Les bonnes manières \| IA, à valider/);
  assert.match(open, /Valeurs inventées par l’IA \| la Patagonie/);
  // L'historique dit les thèmes de chaque intervention.
  const said = text(p.run("saidList({ id: 'x' })"));
  assert.match(said, /bavardage · le café — thèmes : Boissons chaudes/);
});
