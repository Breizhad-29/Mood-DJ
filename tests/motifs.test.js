'use strict';
// 2.52.1 : d'après le journal du 1er décembre (2.51, 74 interventions de 15 h à 22 h). Ce qui revenait, c'étaient des
// objets inventés par l'IA (le sifflet disparu 7 fois, l'arbitre imaginaire 6, la pendule du camion 5, le vieux bonbon 3),
// le même dilemme sous deux formes (le dragon de la taille d'un chat, 4 fois), les fins « match nul » et « promesse
// tenue » à chaque virage. Les motifs nommés par l'IA sont épuisés jusqu'à la fin de l'émission.
// 2.69 : et toute l'émission suivante (le « larsen » de Jeff revenait à chaque émission).
const test = require('node:test');
const assert = require('node:assert/strict');
const { loadPanel, loadBackground, FAKE_DOM } = require('./helpers');

const plain = (x) => JSON.parse(JSON.stringify(x));

test('motifs : le mot qui les trahit, sans prénoms ni mots trop courants ; épuisés dans l’émission, au pluriel aussi', () => {
  const p = loadPanel();
  const head = (n) => p.run('motifHead(' + JSON.stringify(n) + ')');
  assert.equal(head('la pendule du camion'), 'pendule');
  assert.equal(head('le vieux bonbon'), 'bonbon');
  assert.equal(head('arbitre imaginaire'), 'arbitre');
  assert.equal(head('les lunettes d’une collègue'), 'lunettes');
  assert.equal(head('le camion'), '', 'trop courant : le camion est leur studio');
  assert.equal(head('l’émission'), '');
  // Les prénoms des animateurs ne font pas un motif.
  p.run("Object.assign(settings, { hostName: 'Alex', cohostName: 'Sam' });");
  assert.deepEqual(plain(p.run("motifClean(['Sam', 'la pendule du camion', 'Pendule', 'le studio', 'arbitre imaginaire'], {})")).map((m) => m.name), ['la pendule du camion', 'arbitre imaginaire']);
  // Épuisés : ceux de cette émission (pas d'une autre), et ceux d'une intervention préparée, dix minutes.
  p.run("store = () => {}; var __now = Date.now(); airJournal = cleanJournal([{ t: __now - 3 * 3600e3, sid: 's1', idea: 'x', subj: [], mot: ['sifflet', 'arbitre imaginaire'] }," +
    "{ t: __now - 60e3, sid: 's0', idea: 'y', subj: [], mot: ['pendule du camion'] }]); var __s = { id: 's1', startedAt: __now - 4 * 3600e3, variety: {} }; motifPlanNote(__s, ['vieux bonbon'], __now - 5 * 60e3); motifPlanNote(__s, ['tasse ébréchée'], __now - 30 * 60e3);");
  assert.deepEqual(plain(p.run('motifsUsed(__s, __now)')).map((m) => m.head), ['sifflet', 'arbitre', 'bonbon']);
  // 2.69 : ceux de l'émission d'avant aussi (marqués prev), pas ceux d'une émission venue après le début de celle-ci.
  p.run("airJournal = airJournal.concat(cleanJournal([{ t: __now - 5 * 3600e3, sid: 's00', idea: 'z', subj: [], mot: ['larsen', 'sifflet'] }])).sort((a, b) => a.t - b.t);");
  assert.deepEqual(plain(p.run('motifsUsed(__s, __now)')).map((m) => [m.head, !!m.prev]), [['sifflet', false], ['arbitre', false], ['bonbon', false], ['larsen', true]]);
  // Retrouvés dans un texte, au singulier ou au pluriel, sans accents ; pas dans les mots du titre.
  const hits = (t, skip) => plain(p.run('motifHits(' + JSON.stringify(t) + ', motifsUsed(__s, __now), ' + (skip ? 'new Set(' + JSON.stringify(skip) + ')' : 'null') + ')')).map((m) => m.head);
  assert.deepEqual(hits('Et voilà Laeti qui cherche encore ses sifflets derrière la console !'), ['sifflet']);
  assert.deepEqual(hits('L’ARBITRE a tranché, et le bonbon nous regarde.'), ['arbitre', 'bonbon']);
  assert.deepEqual(hits('On lance Whistle de Flo Rida.'), []);
  assert.deepEqual(hits('On lance Arbitre de Machin.', ['arbitre']), []);
});

test('consignes : le carnet nomme les motifs, la liste des motifs épuisés part avec la demande, la réécriture dit lequel', async () => {
  const bg = loadBackground({ reply: "A: La pendule avance encore.\nB: Quatre minutes, c'est ma réserve.\nCARNET : la pendule du camion en avance | thèmes : Matériel du studio | motifs : pendule du camion, aucun" });
  const ask = async (payload) => {
    bg.__calls.length = 0;
    const out = await bg.run('writeAnnouncement(' + JSON.stringify(payload) + ')');
    return { out, user: bg.__calls[0].body.messages[0].content };
  };
  const base = { kind: 'interlude', host: 'Jeff', cohost: 'Laeti', duo: true, turns: 3, next: 'Titre de Artiste', themes: ['Matériel du studio'] };
  const one = await ask(Object.assign({ motifs: ['sifflet', 'arbitre imaginaire'] }, base));
  // 2.69 : aussi un bruit ou un incident du studio, une image ou une formule inventée.
  assert.match(one.user, /puis « \| motifs : » et les choses que vous avez utilisées et qui pourraient devenir une manie : un objet, un personnage, un surnom, un gag, un bruit ou un incident du studio, une image ou une formule de votre invention/);
  assert.match(one.user, /MOTIFS DÉJÀ UTILISÉS DANS CETTE ÉMISSION OU LA PRÉCÉDENTE, au repos : n'y fais plus allusion, ni en passant, ni transformés, ni comme clin d'œil : sifflet, arbitre imaginaire\./);
  const hidden = JSON.parse(one.out.split('\n@@MDJ@@')[1]);
  assert.equal(hidden.carnet, 'la pendule du camion en avance');
  assert.deepEqual(hidden.themes, ['Matériel du studio']);
  assert.deepEqual(hidden.motifs, ['pendule du camion']);
  assert.doesNotMatch((await ask(base)).user, /MOTIFS DÉJÀ UTILISÉS/);
  const r = await ask(Object.assign({ retry: { why: 'motif', quote: 'pendule du camion', first: 'La pendule avance.' } }, base));
  assert.match(r.user, /RÉÉCRITURE DEMANDÉE : ta première version reprenait un motif déjà utilisé dans l'émission ou la précédente \(« pendule du camion »\) : il ne doit plus apparaître du tout/);
  // Le virage de la radio automatique : plus de « promesse tenue » imposée.
  const v = await ask(Object.assign({ change: { from: 'Rock', to: 'surf', auto: true, by: 'Laeti' } }, base));
  assert.match(v.user, /VIRAGE : avec ce titre, on prend le cap lancé à l'antenne tout à l'heure par Laeti \(« surf »\)\. Rappelle-le en quelques mots \(qui l'avait voulu, pourquoi\), de la façon que dit l'angle, puis lance le titre\. Ne dis ni « changement d'ambiance » ni « promesse tenue »\./);
});

const SETUP = "var __calls = []; var __replies = []; claude = async (action, payload) => { if (action === 'announce') { __calls.push(JSON.parse(JSON.stringify(payload))); var r = __replies.length ? __replies.shift() : 'Encore une histoire, numéro ' + __calls.length + ', et puis le titre.'; return r; } return {}; };" +
  "factsFor = async () => ({ text: 'Le titre a été écrit en une nuit.', src: 'wiki' }); genreFacts = async () => ({ title: 'Rock', text: 'Le rock.' }); weatherLine = async () => '';" +
  "speak = async () => {}; call = async () => ({ ok: true }); callSafe = async () => ({ ok: true }); store = () => {}; toldCache = {}; airJournal = []; wikiCache = {}; airLog = { gag: '', chat: [], topics: {} };" +
  "Object.assign(settings, { radio: true, programme: false, claudeAnnounce: true, radioFreq: 'every', rhythm: 'regulier', guestFreq: 0, hostPicks: 0, loreLevel: 0, voiceEngine: 'systeme', hostName: 'Alex', cohostName: 'Sam' }); hasKey = true;" +
  "settings.talkMix = { titres: 0, anecdotes: 0, discussions: 0, jeux: 0, bavardage: 100 }; themeCarteBlanche = () => false;" +
  "var __t = (k) => ({ key: 'k' + k, title: 'Titre ' + k, artist: 'Artiste ' + k, energy: 3 });" +
  "var __mk = (id) => ({ id: id || 's1', sel: clone(DEFAULT_SEL), queue: [], played: [], lastLines: [], startedAt: Date.now(), transitions: 3 });";
const reply = (text, hidden) => text + '\n@@MDJ@@' + JSON.stringify(hidden);

test('à l’antenne : un motif utilisé est épuisé, il revient dans un texte : réécriture ; plus le temps : la première version passe', async () => {
  const p = loadPanel();
  p.run(SETUP + 'var __s = __mk();');
  p.run('__replies.push(' + JSON.stringify(reply('La pendule du studio avance de quatre minutes, et Sam refuse qu’on la règle.', { carnet: 'la pendule en avance', themes: ['Matériel du studio'], motifs: ['pendule du studio', 'Sam'] })) + ');');
  const a1 = await p.run("prepareAnnouncement(__s, 'interlude', __t(1), __t(2), Date.now() + 6e4, { voice: 'later' })");
  // Compté tout de suite (l'intervention suivante peut être préparée avant), et noté au journal quand il passe.
  assert.deepEqual(plain(p.run('motifsUsed(__s)')).map((m) => m.name), ['pendule du studio']);
  await p.run('sayIt')(a1);
  assert.deepEqual(plain(p.run('airJournal[0].mot')), ['pendule du studio']);
  // La suivante : la liste part avec la demande ; le texte y revient (au pluriel), une réécriture.
  p.run('__replies.push(' + JSON.stringify(reply('Avec toutes ces pendules qui avancent, on finira avant d’avoir commencé, non ?', { carnet: 'les pendules' })) + ');' +
    '__replies.push(' + JSON.stringify(reply('Un inconnu m’a tenu la porte trois fois ce matin, j’en suis encore tout ému.', { carnet: 'la porte tenue' })) + ');');
  const a2 = await p.run("prepareAnnouncement(__s, 'interlude', __t(2), __t(3), Date.now() + 6e4, { voice: 'later' })");
  const c = plain(p.run('__calls'));
  assert.deepEqual(c[1].motifs, ['pendule du studio']);
  assert.equal(c[2].retry.why, 'motif');
  assert.equal(c[2].retry.quote, 'pendule du studio');
  assert.match(a2.text, /inconnu/);
  // Plus le temps (l'antenne dans dix secondes) : la première version passe.
  p.run('__replies.push(' + JSON.stringify(reply('Et la pendule, elle, n’a toujours pas bougé de ses quatre minutes.', { carnet: 'la pendule encore' })) + ');');
  await p.run("prepareAnnouncement(__s, 'interlude', __t(3), __t(4), Date.now() + 1e4, { voice: 'later' })");
  assert.equal(p.run('__calls.length'), 4);
  // 2.69 : l'émission suivante, il se repose encore (un gag ne revient pas deux émissions de suite) ; celle d'après,
  // il peut revenir.
  p.run("var __s2 = __mk('s2');");
  assert.deepEqual(plain(p.run('motifsUsed(__s2)')), [{ name: 'pendule du studio', head: 'pendule', prev: true }]);
  p.run("airJournal.push(Object.assign(cleanJournal([{ t: Date.now(), sid: 's2', idea: 'autre chose', subj: [], mot: ['tasse ébréchée'] }])[0]));" +
    "var __s3 = __mk('s3'); __s3.startedAt = Date.now() + 1000;");
  assert.deepEqual(plain(p.run('motifsUsed(__s3)')).map((m) => m.head), ['tasse']);
});

test('tirage : ni un sujet, ni une valeur, ni un élément de l’univers, ni un souvenir, ni une variante qui parle d’un motif épuisé', () => {
  const p = loadPanel();
  p.run("store = () => {}; settings.cast = []; var __now = Date.now(); var __s = { id: 's1', variety: { angles: [], planAt: __now } };" +
    "airJournal = cleanJournal([{ t: __now - 2 * 3600e3, sid: 's1', idea: 'x', subj: [], mot: ['pendule du studio', 'arbitre imaginaire', 'machine à café'] }]);");
  for (let i = 0; i < 80; i++) assert.doesNotMatch(p.run("drawTopic(__s, 'bavardage', CHAT_DUO, true, 'papotage')"), /pendule/);
  // La variante « avec un arbitre imaginaire » ne sort plus ; l'univers non plus, quand il parle de la machine à café.
  for (let i = 0; i < 200; i++) assert.notEqual(p.run("drawTwist(__s, 'jeux', false)"), 'avec un arbitre imaginaire');
  p.run("settings.stationLore = 'La station émet depuis une péniche, avec une machine à café qu’il faut taper. Légende de la station : la grande coupure de courant.';");
  for (let i = 0; i < 4; i++) { const x = plain(p.run('loreDraw(__s, false, __now)')); if (x) assert.doesNotMatch(x.text, /machine à café/); }
  // Les événements de l'univers et le sujet laissé en suspens qui en parlent ne repartent pas vers l'IA.
  p.run("hostMemory = { A: [], B: [], L: [{ t: 'La pendule du studio avance de quatre minutes.', at: 1 }, { t: 'Le chauffage a lâché.', at: 2 }] }; settings.loreLevel = 60; __s.variety.loreUsed = []; __s.variety.loreLast = false;" +
    "settings.stationLore = 'Légende de la station : la grande coupure de courant. En ce moment : un déménagement.'; var __lp = null; for (var i = 0; i < 30 && !__lp; i++) { __s.variety.loreLast = false; __s.variety.loreUsed = []; __lp = lorePayload(__s, 'interlude', true); }");
  assert.deepEqual(plain(p.run('__lp.memories')), ['Le chauffage a lâché.']);
  p.run("__s.variety.thread = 'qui a déréglé la pendule ?';");
  assert.equal(p.run('personaPayload(true, false, __s, true, false).thread'), '');
  p.run("__s.variety.thread = 'qui a mangé le dernier biscuit ?';");
  assert.equal(p.run('personaPayload(true, false, __s, true, false).thread'), 'qui a mangé le dernier biscuit ?');
  // Un souvenir d'animateur qui en parle n'affleure pas.
  p.run("Object.assign(settings, { hostPersona: '', cohostPersona: '' }); hostMemory.A = [{ t: 'Alex a réglé la pendule du studio une fois, en cachette.', at: 1 }, { t: 'Alex collectionne les cartes postales de phares.', at: 2 }];");
  for (let i = 0; i < 30; i++) {
    const fo = plain(p.run("ficheFocus(__s, 'interlude', ['A'], __now)"));
    if (fo.facet) assert.doesNotMatch(fo.facet.text, /pendule/);
  }
});

test('jumeaux : un dilemme déjà entendu ne revient pas sous une autre forme dans l’émission', () => {
  const p = loadPanel();
  p.run("store = () => {}; airJournal = []; var __s = { id: 's1', variety: { angles: [] } }; noteSaidTopic(__s, 'avoir un dragon de la taille d’un chat, ou vivre dans un phare');");
  for (let i = 0; i < 60; i++) {
    const t = p.run("fillSlots(__s, '{choix}, ou {choix}')");
    assert.doesNotMatch(t, /dragon de la taille d.un chat|chat de la taille d.un dragon|vivre dans un phare/, t);
  }
  // (chaque tirage repart d'une liste neuve : on ne teste que le jumeau)
  for (let i = 0; i < 60; i++) assert.notEqual(p.run("__s.variety.topics = {}; airLog.chat = []; drawTopic(__s, 'bavardage', CHAT_POOL.dilemme, true, 'dilemme')"), 'un dragon de la taille d\'un chat, ou un chat de la taille d\'un dragon');
  // Un sujet tiré est noté, une fois rempli.
  p.run("hasKey = false; var __a = chatAngle(__s, { id: 'bavardage', solo: false }, 'interlude');");
  assert.ok(plain(p.run('__s.variety.saidTopics')).includes(p.run('__a.topic')));
});

test('fins sans vainqueur une fois par émission ; un virage amené chaque fois autrement', () => {
  const p = loadPanel();
  p.run("var __s = { id: 's1', variety: { angles: [] } }; var __tw = []; for (var i = 0; i < 300; i++) __tw.push(drawTwist(__s, 'jeux', false));" +
    "var __dy = []; for (var i = 0; i < 300; i++) { var d = pickDynamic(__s, { id: 'bavardage' }, 'expressif'); __dy.push(d ? d.id : ''); }");
  const nul = plain(p.run('__tw')).filter((x) => x === 'personne ne gagne').length + plain(p.run('__dy')).filter((x) => x === 'desaccord').length;
  assert.equal(nul, 1, 'une seule fin sans vainqueur dans l’émission');
  // Les façons d'amener un virage : toutes différentes avant d'en reprendre une.
  const ways = [];
  for (let i = 0; i < 6; i++) ways.push(p.run('virageWay(__s, true)'));
  assert.equal(new Set(ways).size, 6);
  assert.ok(ways.every((w) => !/promesse tenue/.test(w)));
});

test('classement corrigé : le sifflet est un objet, les lunettes un vêtement, le bonbon se mange', () => {
  const p = loadPanel();
  const fam = (t) => plain(p.run('familiesOf(' + JSON.stringify(t) + ')'));
  assert.ok(fam('le sifflet disparu derrière la console').includes('materiel'));
  assert.ok(!fam('le sifflet disparu derrière la console').includes('chanter'));
  assert.ok(fam('son sifflement approximatif').includes('chanter'));
  assert.ok(fam('les lunettes oubliées sur la console').includes('vetements'));
  assert.ok(!fam('les lunettes oubliées sur la console').includes('cliches'));
  assert.deepEqual(plain(p.run("topicFams('{mode} de l\\'époque', 'les lunettes de l\\'époque', 'vanne')")).slice(0, 1), ['cliches']);
  assert.ok(fam('le vieux bonbon derrière la console').includes('manger'));
});

test('historique : chaque intervention dit ses motifs', () => {
  const p = loadPanel();
  p.run(FAKE_DOM);
  p.run("store = () => {}; settings.uiLang = 'fr'; airJournal = cleanJournal([{ t: Date.now() - 60e3, sid: 'x', cat: 'bavardage', idea: 'la pendule en avance', subj: [], fam: ['materiel'], mot: ['pendule du camion'] }]);");
  const out = [];
  const walk = (y) => { if (Array.isArray(y)) return y.forEach(walk); if (!y) return; if (y.text !== undefined) out.push(y.text); (y.kids || []).forEach(walk); };
  walk(p.run("saidList({ id: 'x' })"));
  assert.match(out.join(' | '), /bavardage · la pendule en avance — thèmes : Matériel du studio — motifs : pendule du camion/);
});
