'use strict';
// 2.79.0 (Luc, 29 décembre) : « voir pour les invités pour qu'ils ne fassent pas leur exposé tout de suite en arrivant.
// ajouter du tchitchat à leur arrivé et faire passer une série de musique. puis ils font une annecdocte sur l'un ou
// plusieurs des morceaux qui sont passés ? » ; « voir aussi pour que les invités demande à passer les morceaux quand ils
// en proposent. voir des invités toucher et maitriser une console c'est pas vraiment autoriser dans les radio ».
const test = require('node:test');
const assert = require('node:assert/strict');
const { loadPanel, loadBackground } = require('./helpers');

const NOW = Date.now;
const RND = Math.random;
test.afterEach(() => { Date.now = NOW; Math.random = RND; });
const J = (x) => JSON.parse(JSON.stringify(x === undefined ? null : x));

const STUDIO = "var __pays = []; var __logs = []; var __radio = []; var __facts = {}; var __asked = [];" +
  "claude = async (action, payload) => { if (action === 'announce') { __pays.push(payload); return 'A: Alors ?\\nB: Alors voilà, une histoire.\\nA: On y va.'; } if (action === 'gemini-tts') return { b64: '' }; return {}; };" +
  "factsFor = async (t, o) => { __asked.push([t.key, !!(o && o.concerts === false)]); return __facts[t.key] ? { text: __facts[t.key], src: 'article' } : { text: '', src: '' }; };" +
  "genreFacts = async () => ({ title: 'Rock', text: 'Le rock naît dans les années 1950.' }); weatherLine = async () => ''; conducteurEnsure = () => {};" +
  "dlog = (a, b, c) => __logs.push([b, c]); radioLog = (s, m) => __radio.push(String(m)); toast = () => {}; store = () => {}; render = () => {};" +
  "Object.assign(settings, PRESET_JEFF_LAETI, { radio: true, programme: false, claudeAnnounce: true, radioFreq: 'ia', rhythm: 'regulier', guestFreq: 60, hostPicks: 0, loreLevel: 0, interludes: 25," +
  " voiceEngine: 'gemini', duo: true, micDistance: 'off', aiPower: 'normal', chat: 'off', uiLang: 'fr', castGuests: true });" +
  "hasKey = true; hasClaude = true; hasGemini = true; hasGemini1 = true; airJournal = []; learn.guests = {}; learn.games = []; learn.ways = {};" +
  "var __t = (k) => ({ key: 'k' + k, title: 'Titre ' + k, artist: 'Artiste ' + k, energy: 3, duration: 240, style: 'rock' });" +
  "var __s = { id: 's1', sel: clone(DEFAULT_SEL), queue: [], played: [], lastLines: [], startedAt: Date.now(), transitions: 3, usedKeys: new Set(), failedKeys: new Set(), status: 'playing' }; session = __s;" +
  "learn.guests.rock = { name: 'Tom', gender: 'homme', style: 'erudit', role: 'spécialiste rock, ancien disquaire', quirk: '', visits: 0 };" +
  "var __spec = (phase, mins) => ({ phase, key: 'rock', name: 'Tom', gender: 'homme', style: 'erudit', role: 'spécialiste rock, ancien disquaire', quirk: '', visits: 0, voice: 'Charon', mins: mins || 30, done: 0, stay: 'A', music: 'rock', lessons: [] });" +
  "var __prep = (prev, next) => prepareAnnouncement(__s, 'interlude', prev, next, Date.now() + 6e4, { voice: 'later' });";
const FICHE = 'Fiche du morceau « Titre » (Wikipédia) : la chanson a été écrite en une nuit, dans un train en panne.';

// Une visite entière, en « Au choix de l'IA » : à chaque enchaînement, l'intervention (ou rien), puis le titre démarre.
function play(p, guest, n) {
  p.run("var __now = 1.8e12; Date.now = () => __now; __s.startedAt = __now - 3600e3; __s.guest = " + guest + ';');
  const out = [];
  for (let i = 0; i < (n || 30) && p.run('!!__s.guest'); i++) {
    out.push(J(p.run("(() => { const t = __s.queue.shift() || __t('v" + i + "'); __s.transitions++; const phase = __s.guest.phase; const peek = announceKind(__s, __s.transitions, 'ended', true, t);" +
      "const k = announceKind(__s, __s.transitions, 'ended', false, t); const at = __s.guest.at ? (__now - __s.guest.at) / 60e3 : 0; if (k) guestAdvance(__s, phase, false, t.key, t);" +
      "guestHears(__s, t); if (!k) guestTick(__s, t); __s.current = t; __now += 240e3; return { k, peek, phase, at, pick: t.gpick ? t.gpick.kind : '' }; })()")));
  }
  return out;
}

test('la visite d’un spécialiste : il papote, trois titres passent, puis il raconte ; entre deux prises de parole, encore de la musique', () => {
  const p = loadPanel();
  p.run(STUDIO);
  for (let v = 0; v < 25; v++) {
    p.run('__s.queue = []; __s.ia = null;');
    const steps = play(p, "__spec('annonce', 30)");
    assert.deepEqual(steps.slice(0, 5).map((x) => [x.phase, !!x.k]), [['annonce', true], ['arrivee', true], ['present', false], ['present', false], ['passage', true]], JSON.stringify(steps));
    assert.equal(steps[4].at, 12, 'douze minutes après son arrivée, trois titres');
    assert.ok(steps.every((x) => x.k === x.peek), 'l’annonce préparée est bien celle qui passe');
    // Après chaque prise de parole, un titre au moins sans intervention ; jamais plus de trois.
    const talk = steps.map((x) => !!x.k);
    for (let i = 4; i < steps.length - 1; i++) if (talk[i] && steps[i].phase === 'passage' && steps[i + 1].phase !== 'depart') assert.equal(talk[i + 1], false);
    assert.ok(!/(false,){4}/.test(talk.join(',') + ','), 'jamais plus de quatre titres sans voix');
    const end = steps[steps.length - 1];
    assert.equal(end.phase, 'depart');
    assert.ok(end.at >= 24 && end.at <= 40, 'une demi-heure environ : ' + end.at);
  }
});

test('pendant la série, seulement ce qui doit être dit ; l’onglet En cours annonce quand il reprend la parole', () => {
  const p = loadPanel();
  p.run(STUDIO + "__s.guest = __spec('arrivee', 30); __s.guest.at = 1; guestAdvance(__s, 'arrivee', false, 'k1', __t(1)); __s.queue = [__t(2), __t(3), __t(4), __t(5)]; __s.ia = null;");
  assert.equal(p.run('guestRunLeft(__s)'), 2, 'encore deux titres à commencer');
  // L'IA voulait parler sur le prochain titre : la musique passe d'abord. Une dédicace, elle, est lue.
  p.run("iaState(__s).mode = 'formule'; __s.ia.steps = { k2: { talk: true, form: 'annonce', cat: 'titres' } };");
  assert.equal(p.run("announceKind(__s, 4, 'ended', true, __s.queue[0])"), null);
  assert.ok(p.run("announceKind(__s, 4, 'ended', true, Object.assign(__t(2), { dedic: { to: 'Léa', msg: 'x' } }))"));
  assert.match(p.run('iaNextText(__s)'), /dans 3 titres/);
  assert.match(p.run("quietReason(4, 'ended', '')"), /une série de titres, puis l'invité reprend la parole/);
  // « Un titre sur trois » : pareil. « À chaque titre » : les animateurs gardent leur rythme, sans l'invité.
  p.run("settings.radioFreq = 'third'; announceKindBase = () => 'talkover';");
  assert.equal(p.run("announceKind(__s, 4, 'ended', true, __s.queue[0])"), null);
  p.run("settings.radioFreq = 'every';");
  assert.equal(p.run("announceKind(__s, 4, 'ended', true, __s.queue[0])"), 'talkover');
  // Un titre zappé ne compte pas dans la série.
  p.run("__s.guest.heard[0].skipped = true;");
  assert.equal(p.run('guestRunLeft(__s)'), 3);
});

test('son arrivée : on papote ; ni fiche, ni notion, ni avis d’expert', async () => {
  const p = loadPanel();
  p.run(STUDIO + "__facts.k2 = " + JSON.stringify(FICHE) + "; __s.guest = __spec('arrivee'); __s.queue = [__t(2)];");
  // Même si une anecdote était tirée pour cette intervention.
  p.run("var __pa = planAnnouncement; planAnnouncement = (...a) => Object.assign(__pa(...a), { cat: 'anecdotes', free: false, angle: { id: 'anecdote', facts: 'next', txt: 'Une anecdote sur le titre.' } });");
  const ann = await p.run('__prep(__t(1), __s.queue[0])');
  const pay = J(p.run('__pays[0]'));
  assert.match(pay.angle, /^Un invité arrive en studio, et on papote/);
  assert.doesNotMatch(pay.angle, /Une anecdote sur le titre/);
  assert.equal(pay.facts, '');
  assert.equal(pay.guest.lesson, null);
  assert.equal(pay.guest.story, null);
  assert.equal(pay.chatMode, true);
  assert.ok([...p.run('ARRIVE_WAYS')].some((x) => x.t === pay.guest.chat), 'un sujet de papotage tiré : ' + pay.guest.chat);
  assert.equal(ann.guestPhase, 'arrivee');
  // La fois d'après, un autre sujet.
  p.run("__s.guest = __spec('arrivee');");
  await p.run('__prep(__t(1), __s.queue[0])');
  assert.notEqual(J(p.run('__pays[1]')).guest.chat, pay.guest.chat);
});

test('après la série : une anecdote sur les titres passés, d’après leurs fiches ; jamais deux fois sur le même', async () => {
  const p = loadPanel();
  p.run(STUDIO + "__facts.k1 = 'Article de l’artiste.'; __facts.k2 = " + JSON.stringify(FICHE) + "; __facts.k9 = " + JSON.stringify(FICHE) + ";" +
    "__s.guest = __spec('arrivee'); guestAdvance(__s, 'arrivee', false, 'k1', __t(1)); for (const k of [2, 3]) { guestHears(__s, __t(k)); guestTick(__s, __t(k)); } __s.queue = [__t(9)];");
  assert.deepEqual(J(p.run('__asked.map((x) => x[0])')), ['k1', 'k2', 'k3'], 'les fiches sont cherchées dès que le titre passe');
  assert.ok(J(p.run('__asked')).every((x) => x[1]), 'sans la recherche de concerts');
  assert.equal(p.run('__s.guest.phase'), 'passage');
  const ann = await p.run('__prep(__t(3), __s.queue[0])');
  const pay = J(p.run('__pays[0]'));
  assert.match(pay.angle, /^L'invité raconte une anecdote vraie sur un ou plusieurs des titres qui viennent de passer/);
  assert.equal(pay.guest.lesson, null);
  assert.deepEqual(pay.guest.story.heard, ['« Titre 1 » de Artiste 1', '« Titre 2 » de Artiste 2', '« Titre 3 » de Artiste 3']);
  assert.deepEqual(pay.guest.story.about, ['« Titre 2 » de Artiste 2', '« Titre 1 » de Artiste 1'], 'le mieux documenté d’abord, rien sans fiche');
  assert.match(pay.facts, /FICHE DE « Titre 2 » de Artiste 2 \(déjà passé\) :\nFiche du morceau/);
  assert.doesNotMatch(pay.facts, /Titre 9|style/, 'rien sur le titre suivant');
  assert.deepEqual(J(ann.guestStory), { key: 'rock', keys: ['k2', 'k1'] });
  // Dite à l'antenne : ces titres ont eu la leur. Une prise de parole sur deux : une notion, comme avant.
  p.run('guestStoryAired(__s, ' + JSON.stringify(J(ann.guestStory)) + "); guestAdvance(__s, 'passage', false, 'k9', __t(9));");
  assert.equal(p.run('__s.guest.phase'), 'present');
  assert.equal(await p.run("guestStory(__s, __s.guest, 'passage', Date.now())"), null);
  p.run('__s.guest.done = 2;');
  assert.deepEqual(J(await p.run("guestStory(__s, __s.guest, 'passage', Date.now())")).keys, ['k9']);
  assert.match(String(p.run('sayIt')), /guestStoryAired\(s, ann\.guestStory\);\s+if \(s && ann\.guestPhase\) guestAdvance\(s, ann\.guestPhase, !!ann\.guestTrio, ann\.nextKey, ann\.nextTrack\)/);
});

test('sans fiche sur les titres passés : une notion, comme avant ; l’émission qui finit : son anecdote à son départ', async () => {
  const p = loadPanel();
  p.run(STUDIO + "__s.guest = __spec('arrivee'); guestAdvance(__s, 'arrivee', false, 'k1', __t(1)); __s.guest.phase = 'passage'; __s.queue = [__t(9)];");
  await p.run('__prep(__t(1), __s.queue[0])');
  const pay = J(p.run('__pays[0]'));
  assert.equal(pay.guest.story, null);
  assert.ok(pay.guest.lesson && pay.guest.lesson.hint);
  p.run("__facts.k1 = 'Article.'; __s.guest.phase = 'depart';");
  await p.run('__prep(__t(1), __s.queue[0])');
  const bye = J(p.run('__pays[1]'));
  assert.match(bye.angle, /avant de partir, il raconte en quelques mots une anecdote vraie/);
  assert.deepEqual(bye.guest.story.about, ['« Titre 1 » de Artiste 1']);
});

test('un personnage : il papote, écoute, puis ramène un titre sur la table ; c’est l’animateur qui raconte', async () => {
  const p = loadPanel();
  p.run(STUDIO + "__facts.k1 = " + JSON.stringify(FICHE) + "; __s.guest = castGuest(CAST_JEFF_LAETI[0], 'arrivee'); __s.queue = [__t(9)]; hasClaude = false;");
  await p.run('__prep(__t(0), __t(1))');
  assert.ok(J(p.run('__pays[0]')).guest.chat);
  p.run("guestAdvance(__s, 'arrivee', false, 'k1', __t(1)); for (const k of [2, 3]) { guestHears(__s, __t(k)); guestTick(__s, __t(k)); }");
  assert.equal(p.run('__s.guest.phase'), 'passage');
  assert.equal(p.run('iaMust(__s, __s.queue[0])'), 'l’invité reprend la parole');
  p.run("settings.radioFreq = 'third'; announceKindBase = () => null;");
  assert.equal(p.run("announceKind(__s, 9, 'ended', true, __s.queue[0])"), 'interlude', 'son tour vient aussi sans le choix de l’IA, avec de la place');
  p.run('settings.interludes = 0;');
  assert.equal(p.run("announceKind(__s, 9, 'ended', true, __s.queue[0])"), 'talkover', 'sans interludes : sur le début du titre');
  p.run('settings.interludes = 25;');
  await p.run('__prep(__t(3), __s.queue[0])');
  const pay = J(p.run('__pays[1]'));
  assert.match(pay.angle, /il revient sur un des titres qui viennent de passer .* et A raconte la vraie anecdote/);
  assert.deepEqual(pay.guest.story.about, ['« Titre 1 » de Artiste 1']);
  assert.match(pay.facts, /un train en panne/);
});

test('les consignes : papotage à l’arrivée, anecdote sur les titres déjà passés, et personne ne touche à la console', async () => {
  const ask = async (guest, extra) => {
    const bg = loadBackground();
    await bg.run('writeAnnouncement(' + JSON.stringify(Object.assign({ kind: 'interlude', host: 'Jeff', duo: true, turns: 5, power: 'normal', cohost: guest ? guest.name : 'Laeti', next: 'Titre B de Y' }, guest ? { guest } : {}, extra || {})) + ')');
    return bg.__calls[0].body.messages[0].content;
  };
  const tom = (phase, x) => Object.assign({ phase, name: 'Tom', gender: 'homme', role: 'spécialiste rock', visits: 1, known: true, away: 'Laeti' }, x || {});
  const mimi = (phase, x) => Object.assign({ phase, name: 'Camille', gender: 'femme', role: 'la serveuse', cast: true, fiche: 'Humour franc.', visits: 1, known: true, away: 'Laeti' }, x || {});
  const story = { about: ['« Tush » de ZZ Top'], heard: ['« Tush » de ZZ Top', '« Lola » de The Kinks'] };
  const HANDS = (n) => new RegExp('MATÉRIEL DU STUDIO : seuls les animateurs y touchent .*' + n + " n'y met jamais les mains.*" + n + ' le demande aux animateurs');
  for (const g of [tom('arrivee', { chat: 'ce que {g} tient dans les mains en entrant', music: true }), mimi('arrivee', { chat: 'ce que {g} tient dans les mains en entrant', music: true }), mimi('arrivee', { chat: 'ce que {g} tient dans les mains en entrant', music: true, trio: true })]) {
    const t = await ask(g);
    assert.match(t, new RegExp('ON PAPOTE : la conversation part de ceci : ce que ' + g.name + ' tient dans les mains en entrant'));
    assert.match(t, /RIEN DE SAVANT CETTE FOIS : pas d'anecdote musicale, pas de notion, pas d'avis d'expert/);
    assert.match(t, new RegExp(g.name + " reste et qu'on écoute d'abord de la musique"));
    assert.doesNotMatch(t, /regard d'expert|À APPRENDRE|RÉPARTITION|TITRES ÉCOUTÉS/);
    assert.match(t, HANDS(g.name));
  }
  const tell = await ask(tom('passage', { story }), { facts: 'FICHE DE « Tush » de ZZ Top (déjà passé) :\nUne prise.' });
  assert.match(tell, /TITRES ÉCOUTÉS PENDANT SA VISITE : « Tush » de ZZ Top ; « Lola » de The Kinks\. ANECDOTE : Tom revient sur « Tush » de ZZ Top et raconte UNE vraie anecdote tirée des FICHES/);
  assert.match(tell, /Ces titres sont DÉJÀ passés/);
  assert.doesNotMatch(tell, /À APPRENDRE|ON PAPOTE/);
  assert.match(tell, HANDS('Tom'));
  assert.match(await ask(tom('depart', { story }), { facts: 'x' }), /Avant de partir, une histoire courte sur la musique qu'on vient d'écouter, A le remercie/);
  assert.match(await ask(mimi('passage', { story }), { facts: 'x' }), /Camille revient sur « Tush » de ZZ Top avec son caractère.* C'est A qui raconte alors UNE vraie anecdote/);
  assert.match(await ask(mimi('passage', { story, trio: true }), { facts: 'x' }), /C'est A ou B qui raconte alors/);
  // Présent sans parler : seulement s'il est évoqué. Le passage éclair aussi. Sans invité : rien.
  assert.match(await ask(mimi('present', { nod: 'la place que {g} s’est faite' })), HANDS('Camille'));
  assert.doesNotMatch(await ask(mimi('present')), /MATÉRIEL DU STUDIO/);
  assert.match(await ask(null, { flash: { name: 'Arthur', gender: 'homme', role: 'un ami', fiche: 'Franc.' } }), HANDS('Arthur'));
  assert.doesNotMatch(await ask(null), /MATÉRIEL DU STUDIO/);
});

// Luc, 29 décembre : « je parlais des invités qui font des lancement de titres. c'est pas normal. »
const T = (s) => s.split('\n').map((l) => ({ speaker: l[0], text: l.slice(3) }));
const flat = (r) => r.turns.map((t) => t.speaker + ': ' + t.text).join('\n');
const NEXT = { title: 'Nightfire (Remastered 2011)', artist: 'Nick Phoenix' };

test('un invité ne lance jamais un titre : sa phrase est retirée, et l’animateur le lance', () => {
  const p = loadPanel();
  const go = (txt, who, next) => J(p.run('hostLaunches(' + JSON.stringify(T(txt)) + ',' + JSON.stringify(who || 'B') + ',' + JSON.stringify(next || NEXT) + ')'));
  // Il a le dernier mot, et il annonce.
  assert.equal(flat(go("A: Alors, ton avis ?\nB: Un bijou, vraiment. Et maintenant, on écoute Nightfire, de Nick Phoenix.")), 'A: Alors, ton avis ?\nB: Un bijou, vraiment.\nA: Nick Phoenix, Nightfire.');
  assert.equal(flat(go('A: Vas-y.\nB: Il a tout écrit la nuit. Nightfire, de Nick Phoenix.')), 'A: Vas-y.\nB: Il a tout écrit la nuit.\nA: Nick Phoenix, Nightfire.');
  // Le début de sa phrase lui reste.
  assert.equal(flat(go("A: Pourquoi celui-là ?\nB: C'est celui qui m'a donné envie de faire ce métier : Nightfire, de Nick Phoenix !")), "A: Pourquoi celui-là ?\nB: C'est celui qui m'a donné envie de faire ce métier.\nA: Nick Phoenix, Nightfire.");
  // Il lance, et l'animateur ajoute un mot.
  assert.equal(flat(go('A: On y est.\nB: Alors je vous lance Nightfire !\nA: Montez le son.')), 'A: On y est.\nA: Montez le son. Nick Phoenix, Nightfire.');
  // Il lance, puis l'animateur lance aussi : une seule fois, par l'animateur.
  assert.equal(flat(go("A: Merci d'être passé.\nB: Merci à vous. Place à Nick Phoenix !\nA: Nightfire, de Nick Phoenix.")), "A: Merci d'être passé.\nB: Merci à vous.\nA: Nightfire, de Nick Phoenix.");
  // Sans nommer le titre.
  assert.equal(flat(go("A: Tu nous quittes ?\nB: Oui, on m'attend. Allez, montez le son !")), "A: Tu nous quittes ?\nB: Oui, on m'attend.\nA: Nick Phoenix, Nightfire.");
  assert.equal(flat(go('A: Tiens, reste là.\nB: Je lance le morceau. Et je file.\nA: Nightfire, de Nick Phoenix.')), 'A: Tiens, reste là.\nB: Et je file.\nA: Nightfire, de Nick Phoenix.');
  // À trois voix ou en passage éclair : c'est le dernier animateur à avoir parlé qui lance.
  assert.equal(flat(go("A: Bonsoir !\nB: Tu restes un peu ?\nC: Pas longtemps. Voici Nightfire, de Nick Phoenix.", 'C')), 'A: Bonsoir !\nB: Tu restes un peu ?\nC: Pas longtemps.\nB: Nick Phoenix, Nightfire.');
  // En anglais, et dans une langue sans liste de mots : le dernier à nommer le titre reste un animateur.
  assert.equal(flat(go("A: One last word?\nB: It was a joy. Here's Nightfire by Nick Phoenix.")), 'A: One last word?\nB: It was a joy.\nA: Nick Phoenix, Nightfire.');
  assert.equal(flat(go('A: Kiitos!\nB: Kiitos teille, oli hauskaa olla täällä, ja seuraavaksi kuullaan Nightfire, Nick Phoenix.')).split('\n').pop(), 'A: Nick Phoenix, Nightfire.');
});

test('demander un titre, en parler ou saluer n’est pas le lancer : rien ne change', () => {
  const p = loadPanel();
  const same = (txt, who, next) => {
    const r = J(p.run('hostLaunches(' + JSON.stringify(T(txt)) + ',' + JSON.stringify(who || 'B') + ',' + JSON.stringify(next || NEXT) + ')'));
    assert.equal(flat(r), txt);
    assert.deepEqual([r.cut, r.add], [[], '']);
  };
  same("A: Une envie ?\nB: Tu peux me passer Nightfire, de Nick Phoenix ? Je l'écoute toujours en voiture.\nA: Vendu. Nightfire, de Nick Phoenix.");
  same("A: Raconte.\nB: Voilà, Nick Phoenix, il a commencé dans un garage. Et personne n'y croyait.\nA: Nightfire, de Nick Phoenix.");
  same("A: Et chez toi ?\nB: Chez moi, on écoute Nick Phoenix tous les soirs.\nA: Alors ce soir aussi. Nightfire !");
  same('A: Merci, et voilà Nightfire, de Nick Phoenix.\nB: Salut, à bientôt !');
  same('A: On repart ?\nB: Allez, on y va.\nA: Nightfire, de Nick Phoenix.');
  // Sans invité au micro, rien à relire.
  same('A: Tu lances ?\nA: Nightfire, de Nick Phoenix.');
  // Une demande sans que l'animateur nomme le titre ensuite : il le lance.
  const ok = J(p.run('hostLaunches(' + JSON.stringify(T("A: Une envie ?\nB: J'aimerais entendre Nightfire, de Nick Phoenix.\nA: Vendu, je te le passe.")) + ",'B'," + JSON.stringify(NEXT) + ')'));
  assert.equal(flat(ok), "A: Une envie ?\nB: J'aimerais entendre Nightfire, de Nick Phoenix.\nA: Vendu, je te le passe. Nick Phoenix, Nightfire.");
});

test('à l’antenne : le texte de l’IA où l’invité lance le titre est corrigé avant la voix, et noté au journal', async () => {
  const p = loadPanel();
  p.run(STUDIO);
  p.run("claude = async (action, payload) => { if (action === 'announce') return \"A: {curious} Alors, Tom ?\\nB: {amused} Un disque écrit en une nuit. Et maintenant, je vous lance Titre suite, d'Artiste suite !\"; return {}; };" +
    "__s.guest = Object.assign(__spec('passage', 30), { at: Date.now() - 12 * 60e3, done: 0, need: 3 }); __logs.length = 0;");
  const ann = await p.run("__prep(__t('avant'), Object.assign(__t('suite'), { title: 'Titre suite', artist: 'Artiste suite' }))");
  assert.match(ann.text, /Un disque écrit en une nuit\.\s+Artiste suite, Titre suite\.$/);
  assert.ok(!/je vous lance/.test(ann.text));
  const log = J(p.run('__logs')).find((x) => /lancé par l’animateur, pas par l’invité/.test(x[0]));
  assert.ok(log, 'noté au journal');
  assert.equal(log[1].invite, 'Tom');
  // La consigne : la dernière réplique est à l'animateur.
  assert.equal(J(ann.stat.lines).pop()[1], 'Artiste suite, Titre suite.');
});
