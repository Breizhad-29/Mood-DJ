'use strict';
// 2.78.0 (Luc, 29 décembre) : « que les invité soit là plus longtemps… camille arrive et elle squatte. parfois elle parle
// et parfois elle est silencieuse. ou elle échange un coup avec laeti et l'autre avec jeff » ; « juste dire que camille
// arrive » ; les répétitions des interventions et des ouvertures. Son choix : « Parfois les trois ensemble ».
const test = require('node:test');
const assert = require('node:assert/strict');
const { loadPanel, loadBackground } = require('./helpers');

// L'horloge et le tirage du panneau sont ceux de Node : remis en place après chaque test.
const NOW = Date.now;
const RND = Math.random;
test.afterEach(() => { Date.now = NOW; Math.random = RND; });

const J = (x) => JSON.parse(JSON.stringify(x === undefined ? null : x));
const FLASH = 'gemini-3.8-flash-tts';
const LITE = 'gemini-3.8-flash-lite-tts';
const wav = (n) => {
  const b = Buffer.alloc(44 + n * 2);
  b.write('RIFF', 0); b.writeUInt32LE(36 + n * 2, 4); b.write('WAVE', 8); b.write('fmt ', 12); b.writeUInt32LE(16, 16);
  b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22); b.writeUInt32LE(24000, 24); b.writeUInt32LE(48000, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34);
  b.write('data', 36); b.writeUInt32LE(n * 2, 40);
  return b.toString('base64');
};
const STUDIO = "var __asked = []; var __pays = []; var __down = {}; var __logs = []; var __radio = []; var __texts = []; var __wav = '" + wav(2400) + "'; var __text = '';" +
  "claude = async (action, payload) => { if (action === 'announce') { __pays.push(payload); return __texts.length ? __texts.shift() : __text; }" +
  " if (action === 'gemini-tts') { __asked.push({ model: payload.model, speakers: payload.turns.map((t) => t.speaker).join(''), voiceA: payload.voiceA, voiceB: payload.voiceB }); if (__down[payload.model]) throw new Error(__down[payload.model]); return { b64: __wav, cle: '' }; } return {}; };" +
  "factsFor = async () => ({ text: '', src: '' }); genreFacts = async () => null; weatherLine = async () => ''; dlog = (a, b, c) => __logs.push([b, c]); radioLog = (s, m) => __radio.push(String(m)); toast = () => {}; store = () => {};" +
  "Object.assign(settings, teamPack('jefflaeti').settings, { team: 'jefflaeti', radio: true, programme: false, claudeAnnounce: true, radioFreq: 'every', rhythm: 'regulier', guestFreq: 0, hostPicks: 0, loreLevel: 0," +
  " voiceEngine: 'gemini', duo: true, micDistance: 'off', geminiModel: '" + FLASH + "', aiPower: 'normal', chat: 'off', uiLang: 'fr', castGuests: true });" +
  "hasKey = true; hasClaude = true; hasGemini = true; hasGemini1 = true; hasGemini2 = false; airJournal = []; learn.guests = {}; learn.games = [];" +
  "var __t = (k) => ({ key: 'k' + k, title: 'Titre ' + k, artist: 'Artiste ' + k, energy: 3, duration: 240 });" +
  "var __s = { id: 's1', sel: clone(DEFAULT_SEL), queue: [], played: [__t(1), __t(2), __t(3)], lastLines: [], startedAt: Date.now(), transitions: 3 }; session = __s;" +
  "var __who = (n) => teamCast().find((c) => c.name === n);";
const TRIO = 'A: Tiens, Camille !\\nC: Salut vous deux.\\nB: Tu tombes bien, on parlait de toi.\\nA: En bien.\\nC: Menteurs.\\nB: Un peu. Titre 4, Artiste 4.';

test('la durée des visites se règle par personnage, en minutes ; un spécialiste reste une demi-heure environ', () => {
  const p = loadPanel();
  p.run(STUDIO);
  const range = (name) => { const s = new Set(); for (let i = 0; i < 200; i++) s.add(p.run("castGuest(__who('" + name + "'), 'annonce').mins")); return [Math.min(...s), Math.max(...s)]; };
  const cam = range('Camille');
  const art = range('Arthur');
  const mar = range('Marielle');
  assert.ok(cam[0] >= 45 && cam[1] <= 75 && cam[1] - cam[0] > 15, 'Camille squatte : ' + cam);
  assert.ok(art[0] >= 25 && art[1] <= 40, 'Arthur : ' + art);
  assert.ok(mar[0] >= 10 && mar[1] <= 20, 'Marielle : ' + mar);
  assert.deepEqual(J(p.run('GUEST_STAY')), [25, 35]);
});

// Une visite entière, un titre de quatre minutes entre deux interventions (l'horloge avance à la main).
function visit(p, name, mins, extra) {
  p.run("var __now = 1.8e12; Date.now = () => __now; __s.startedAt = __now; __s.guest = null; " + (extra || '') +
    "__s.guest = castGuest(__who('" + name + "'), 'annonce'); __s.guest.mins = " + mins + ';');
  const out = [];
  for (let i = 0; i < 60 && p.run('!!__s.guest'); i++) {
    out.push(J(p.run('({ phase: __s.guest.phase, stay: __s.guest.stay, trio: guestTrio(__s.guest, __s.guest.phase, false), at: (__now - (__s.guest.at || __now)) / 60e3 })')));
    // 2.79.0 : chaque intervention lance un titre, qu'elle entend aussi.
    p.run("guestAdvance(__s, __s.guest.phase, guestTrio(__s.guest, __s.guest.phase, false), '', __t('v" + i + "')); __now += 240e3;");
  }
  return out;
}

test('elle squatte : une heure au studio, elle parle ou se tait, un coup avec l’un, un coup avec l’autre', () => {
  const p = loadPanel();
  p.run(STUDIO);
  const seen = { present: 0, talk: 0, stays: new Set(), trio: 0, visits: 30 };
  for (let v = 0; v < seen.visits; v++) {
    const steps = visit(p, 'Camille', 60);
    // 2.79.0 : d'abord une série de titres, sans elle.
    assert.deepEqual(steps.slice(0, 5).map((x) => x.phase), ['annonce', 'arrivee', 'present', 'present', 'passage'], 'elle papote, écoute, puis reprend la parole');
    assert.equal(steps[steps.length - 1].phase, 'depart');
    const end = steps[steps.length - 1].at;
    assert.ok(end >= 56 && end <= 72, 'une heure environ : ' + end);
    let quiet = 0;
    let lastStay = '';
    let trios = 0;
    let row = 0;
    for (const x of steps.slice(1)) {
      if (x.phase === 'present') { quiet++; row = 0; seen.present++; assert.equal(x.trio, false, 'muette : pas de troisième voix'); assert.ok(quiet <= 2, 'jamais plus de deux silences de suite'); continue; }
      quiet = 0;
      if (x.phase === 'passage') { seen.talk++; row++; assert.ok(row <= 4, 'elle ne parle pas à chaque titre'); if (x.trio) trios++; }
      if (lastStay) assert.notEqual(x.stay, lastStay, 'chaque fois avec l’autre animateur');
      lastStay = x.stay;
      seen.stays.add(x.stay);
    }
    assert.ok(trios <= 2, 'deux moments à trois au plus, en plus de l’arrivée et du départ');
    seen.trio += trios;
    assert.ok(steps.find((x) => x.phase === 'arrivee').trio && steps[steps.length - 1].trio, 'arrivée et départ à trois');
  }
  assert.ok(seen.present > seen.visits * 2 && seen.talk > seen.visits * 4, JSON.stringify(seen));
  assert.deepEqual([...seen.stays].sort(), ['A', 'B']);
  assert.ok(seen.trio > 0);
  assert.equal(p.run("learn.guests['perso:camille'].visits"), 30, 'une visite chacune');
  // Personne ne « revient » : l'autre animateur n'était pas sorti.
  assert.ok(!J(p.run('__radio')).some((x) => /revient/.test(x)));
});

test('des interventions espacées : muet trop longtemps, il reprend la parole ; son heure passée, il s’en va', () => {
  const p = loadPanel();
  p.run(STUDIO + "var __now = 1.8e12; Date.now = () => __now; __s.guest = castGuest(__who('Camille'), 'arrivee'); __s.guest.mins = 60; guestAdvance(__s, 'arrivee'); __s.guest.phase = 'passage'; __s.guest.done = 2; guestAdvance(__s, 'passage'); __s.guest.need = 0; guestTo(__s.guest, 'present');");
  p.run('__now += 240e3; guestTick(__s, __t(5));');
  assert.equal(p.run('__s.guest.phase'), 'present');
  p.run('__now += 240e3; guestTick(__s, __t(6));');
  assert.equal(p.run('__s.guest.phase'), 'passage');
  assert.ok(!p.run('__s.guest.due'));
  p.run('__now += 480e3; guestTick(__s, __t(7));');
  assert.equal(p.run('__s.guest.due'), true, 'au choix de l’IA : cette fois, elle parle');
  p.run('__now += 3600e3; guestTick(__s, __t(8));');
  assert.equal(p.run('__s.guest.phase'), 'depart');
});

test('fin d’émission : l’invité s’en va avant, et personne n’arrive dans les vingt-cinq dernières minutes', () => {
  const p = loadPanel();
  p.run(STUDIO + "var __now = 1.8e12; Date.now = () => __now; __s.mode = 'fixe'; __s.endAt = __now + 30 * 60e3; __s.guest = castGuest(__who('Camille'), 'arrivee'); __s.guest.mins = 60; guestAdvance(__s, 'arrivee');");
  assert.ok(p.run('__s.guest.until <= __s.endAt - GUEST_END_MARGIN'));
  p.run("__now += 22 * 60e3; guestAdvance(__s, 'present');");
  assert.equal(p.run('__s.guest.phase'), 'depart');
  p.run("__s.guest = null; __s.guestNextAt = __now - 1; settings.guestFreq = 30; __s.startedAt = __now - 3600e3; castPick = () => __who('Camille');");
  assert.equal(p.run('guestPhaseFor(__s, __t(4))'), '');
  p.run('__s.endAt = __now + 40 * 60e3;');
  assert.equal(p.run('guestPhaseFor(__s, __t(4))'), 'annonce');
});

test('à trois : une demande de voix par morceau de deux personnes, chacun la sienne ; A, B et C dans le dialogue', async () => {
  const p = loadPanel();
  p.run(STUDIO + "__text = '" + TRIO + "'; __s.guest = castGuest(__who('Camille'), 'arrivee'); __s.guest.visits = 3; learn.guests['perso:camille'].visits = 3; __s.queue = [__t(4)];");
  const ann = await p.run("prepareAnnouncement(__s, 'interlude', __t(3), __t(4), Date.now() + 6e4)");
  const pay = J(p.run('__pays[0]'));
  assert.equal(pay.guest.trio, true);
  assert.equal(pay.guest.known, true);
  assert.equal(pay.flash, null);
  assert.ok(!('away' in pay.guest) || pay.host && pay.cohost !== 'Camille', 'les deux animateurs gardent leur micro');
  const a = J(p.run('__asked'));
  const gv = J(p.run('geminiVoices()'));
  assert.ok(a.length >= 2 && a.length <= 4, 'deux à quatre demandes : ' + a.length);
  assert.equal(a.map((x) => x.speakers).join('').length, 6, 'les six répliques');
  for (const x of a) assert.ok(new Set(x.speakers).size <= 2);
  const used = new Set(a.flatMap((x) => [x.voiceA, x.voiceB]));
  assert.ok(used.has(gv.a) && used.has(gv.b) && used.has('Laomedeia'), [...used].join());
  assert.ok(ann.audio);
  assert.equal(ann.guestTrio, true);
  assert.equal(ann.guestPhase, 'arrivee');
  assert.match(ann.text, /Menteurs/);
  assert.doesNotMatch(ann.text, /C:/);
});

test('à trois : Flash TTS en panne, une voix par demande ; l’IA sans réplique pour elle, l’étape recommence à deux', async () => {
  const p = loadPanel();
  p.run(STUDIO + "__text = '" + TRIO + "'; __down = { '" + FLASH + "': 'surchargé' }; __s.guest = castGuest(__who('Camille'), 'arrivee'); __s.queue = [__t(4)];");
  const ann = await p.run("prepareAnnouncement(__s, 'interlude', __t(3), __t(4), Date.now() + 6e4)");
  assert.ok(ann.audio);
  const lite = J(p.run('__asked')).filter((x) => x.model === LITE);
  assert.ok(lite.length >= 4 && lite.every((x) => new Set(x.speakers).size === 1));
  // Oubliée par l'IA : l'intervention passe, mais son arrivée n'a pas eu lieu.
  p.run("__down = {}; __asked = []; __text = 'A: On continue.\\nB: On continue. Titre 4, Artiste 4.'; __s.guest = castGuest(__who('Camille'), 'arrivee');");
  const miss = await p.run("prepareAnnouncement(__s, 'interlude', __t(3), __t(4), Date.now() + 6e4)");
  assert.equal(miss.guestPhase, '');
  assert.equal(p.run('__s.guest.noTrio'), true);
  assert.equal(p.run("guestTrio(__s.guest, 'arrivee', false)"), false, 'la prochaine fois : à deux voix, sûr');
});

test('à trois : clé payante, voix Gemini et personnages seulement ; jamais pendant un jeu ou une contre-offre', () => {
  const p = loadPanel();
  p.run(STUDIO + "var __g = castGuest(__who('Camille'), 'arrivee');");
  const on = () => p.run("guestTrio(__g, 'arrivee', false)");
  assert.equal(on(), true);
  assert.equal(p.run("guestTrio(__g, 'arrivee', true)"), false, 'jeu, dédicace, contre-offre');
  assert.equal(p.run("guestTrio(Object.assign({}, __g, { cast: '' }), 'arrivee', false)"), false, 'un spécialiste');
  p.run('hasClaude = false;');
  assert.equal(on(), false, 'clé gratuite seule');
  p.run("hasClaude = true; settings.voiceEngine = 'browser';");
  assert.equal(on(), false, 'voix du navigateur');
  p.run("settings.voiceEngine = 'gemini'; settings.duo = false;");
  assert.equal(on(), false, 'un seul animateur');
});

test('elle se tait : les deux animateurs font leur intervention, sans sa voix ni sa fiche', async () => {
  const p = loadPanel();
  p.run(STUDIO + "__text = 'A: Et voilà.\\nB: Titre 4, Artiste 4.'; __s.guest = castGuest(__who('Camille'), 'present'); __s.guest.announced = true; __s.guest.nod = false; __s.queue = [__t(4)];");
  const ann = await p.run("prepareAnnouncement(__s, 'interlude', __t(3), __t(4), Date.now() + 6e4)");
  const pay = J(p.run('__pays[0]'));
  assert.equal(pay.guest.phase, 'present');
  assert.notEqual(pay.cohost, 'Camille');
  assert.equal(ann.guestPhase, 'present');
  assert.ok(!J(p.run('__asked')).some((x) => [x.voiceA, x.voiceB].includes('Laomedeia')));
  const bg = loadBackground();
  const ask = async (nod) => {
    bg.__calls.length = 0;
    await bg.run('writeAnnouncement(' + JSON.stringify({ kind: 'interlude', host: 'Jeff', cohost: 'Laeti', duo: true, turns: 4, next: 'X de Y', guest: { phase: 'present', name: 'Camille', gender: 'femme', role: 'la serveuse', cast: true, known: true, nod } }) + ')');
    return bg.__calls[0].body.messages[0].content;
  };
  assert.match(await ask(''), /CAMILLE EST TOUJOURS LÀ, SANS PARLER : [^]*aucune réplique pour Camille[^]*N'en parle pas du tout/);
  assert.match(await ask('{g} feuillette un magazine'), /Une seule allusion, en passant[^]*Camille feuillette un magazine/);
});

test('un habitué : annoncé par son prénom, sans son métier ; la première fois seulement, un mot sur qui c’est', async () => {
  const bg = loadBackground();
  const ask = async (guest) => {
    bg.__calls.length = 0;
    await bg.run('writeAnnouncement(' + JSON.stringify({ kind: 'interlude', host: 'Jeff', cohost: 'Laeti', duo: true, turns: 4, next: 'X de Y',
      guest: Object.assign({ name: 'Camille', gender: 'femme', role: 'la serveuse du Ty Loup, le bar de Locronan', away: 'Laeti', cast: true, fiche: 'Humour franc.' }, guest) }) + ')');
    return bg.__calls[0].body.messages[0].content;
  };
  const soon = await ask({ phase: 'annonce', known: true, visits: 4 });
  assert.match(soon, /PERSONNAGE À VENIR : dis en passant, en quelques mots, que Camille arrive tout à l'heure, comme on le dirait d'un ami/);
  assert.match(soon, /Pour toi seulement : la serveuse du Ty Loup/);
  assert.match(soon, /son prénom suffit[^.]*\. Ne redis ni son métier/);
  assert.match(await ask({ phase: 'annonce', known: false, visits: 0 }), /glisse que dans quelques minutes, Camille, la serveuse du Ty Loup, le bar de Locronan, passe au micro/);
  // À son arrivée : une seule présentation, et seulement si l'annonce ne l'a pas déjà faite.
  assert.match(await ask({ phase: 'arrivee', known: false, announced: false, visits: 0, trio: true }), /À TROIS AU MICRO : A, B et C = Camille[^]*un mot, un seul, sur qui elle est/);
  const here = await ask({ phase: 'arrivee', known: false, announced: true, visits: 0, trio: true });
  assert.doesNotMatch(here, /un mot, un seul, sur qui elle est/);
  assert.match(here, /Camille a déjà été présentée/);
  assert.match(here, /chaque ligne commence par « A: » ou « B: » \(ou « C: » pour Camille, voir À TROIS AU MICRO\)/);
  assert.match(here, /QUI LANCE LE TITRE : A ou B[^.]*jamais Camille/);
});

test('la présentation d’un habitué écrite quand même par l’IA est coupée, sans nouvelle demande', async () => {
  const p = loadPanel();
  p.run(STUDIO + "__s.queue = [__t(4)]; learn.guests['perso:camille'] = { visits: 5, name: 'Camille' }; __s.guest = castGuest(__who('Camille'), 'annonce');" +
    "__text = 'A: Dans quelques minutes, Camille, la serveuse du Ty Loup, passe nous voir.\\nB: Titre 4, Artiste 4.';");
  const ann = await p.run("prepareAnnouncement(__s, 'interlude', __t(3), __t(4), Date.now() + 6e4)");
  assert.equal(p.run('__pays.length'), 1);
  assert.match(ann.text, /Dans quelques minutes, Camille passe nous voir\./);
  // Une phrase qui parle vraiment d'elle reste entière.
  const keep = "A: Camille, le Ty Loup est vide ce soir, alors ?";
  assert.equal(J(p.run('trimRoles(' + JSON.stringify(keep) + ", [{ name: 'Camille', role: 'la serveuse du Ty Loup, le bar de Locronan' }])")).text || keep, keep);
});

test('ouverture : comparée à celles des émissions d’avant, réécrite une fois si elle leur ressemble', async () => {
  const p = loadPanel();
  const old = "Jeff et Laeti sont là, pour ceux qui sont sur la route, en cuisine ou encore au travail un vingt-cinq décembre, on pense à vous.";
  p.run(STUDIO + "__s.id = 's9'; __s.played = []; __s.queue = [__t(4), __t(5)]; airJournal = [{ sid: 's1', kind: 'intro', t: Date.now() - 4 * 86400000, subj: [], txt: 'ouverture', fam: [], mot: [], tx: " + JSON.stringify(old) + ", open: 'jeff et laeti sont' }];");
  const close = J(p.run("introTooClose('Jeff et Laeti sont là, et vous aussi : bonsoir à ceux qui sont sur la route, en cuisine ou encore au travail.', __s, null, Date.now())"));
  assert.ok(close && close.why, 'trop proche');
  assert.equal(J(p.run("introTooClose('La pluie tape sur les vitres de Locronan, le café est chaud, et la soirée commence avec un vieux disque.', __s, null, Date.now())")), null);
  p.run('__texts = ' + JSON.stringify(['A: Jeff et Laeti sont là, pour ceux qui sont sur la route, en cuisine ou encore au travail.\nB: On commence avec Titre 4, Artiste 4.',
    'A: La pluie tape sur les vitres, le café est chaud.\nB: On commence avec Titre 4, Artiste 4.']) + ';');
  const ann = await p.run("prepareAnnouncement(__s, 'intro', null, __t(4), Date.now() + 12e4)");
  assert.equal(p.run('__pays.length'), 2, 'une seule réécriture');
  assert.match(ann.text, /La pluie tape/);
  assert.ok(J(p.run('__pays[0].introsBefore')).some((x) => /sur la route, en cuisine/.test(x)), 'l’IA voit les ouvertures d’avant');
  // Le titre n'attend pas : trop tard pour réécrire, la première passe.
  p.run('__pays = []; __texts = ' + JSON.stringify(['A: Jeff et Laeti sont là, pour ceux qui sont sur la route, en cuisine ou encore au travail.\nB: On commence avec Titre 4, Artiste 4.']) + ';');
  await p.run("__s.voiceBy = Date.now() + 15e3; prepareAnnouncement(__s, 'intro', null, __t(4), Date.now() + 12e4)");
  assert.equal(p.run('__pays.length'), 1);
});

test('façons d’ouvrir et de présenter : aucune phrase entière à recopier, un prénom à la place de {g}', () => {
  const p = loadPanel();
  const ways = [...p.run('INTRO_WAYS')].map((x) => (typeof x === 'string' ? x : x.t || x[0] || JSON.stringify(x)));
  assert.ok(ways.length >= 24, String(ways.length));
  for (const w of ways) for (const q of String(w).match(/«[^»]*»/g) || []) assert.ok(q.split(/\s+/).length <= 8, w);
  const pr = [...p.run('PRESENT_WAYS')].map((x) => (typeof x === 'string' ? x : x.t || x[0] || JSON.stringify(x)));
  assert.ok(pr.length >= 6 && pr.every((x) => x.includes('{g}')));
});

test('débuts de phrase : « Bon », « Attends » coupés s’ils viennent de servir, jamais un nom propre', () => {
  const p = loadPanel();
  assert.deepEqual(J(p.run("startersResting(['Bon, on y va. Attends, quoi ?', 'Voilà.'])")).sort(), ['attends', 'bon']);
  const cut = (t, r) => { const x = J(p.run('cutStarters(' + JSON.stringify(t) + ', ' + JSON.stringify(r) + ')')); return typeof x === 'string' ? x : x.text; };
  assert.equal(cut('A: Bon, on y va.', ['bon']), 'A: On y va.');
  assert.match(cut('A: Bon Jovi, tout de suite.', ['bon']), /Bon Jovi/);
  assert.match(cut('B: Bonne question.', ['bon']), /Bonne question/);
});

test('jeux : celui qui perd trop souvent a plus de chances ; le premier jeu change de main d’une émission à l’autre', () => {
  const p = loadPanel();
  p.run(STUDIO);
  const A = p.run("gameName('A')");
  const B = p.run("gameName('B')");
  assert.equal(p.run('nextAsker({ variety: {} })'), 'A');
  p.run("noteGameAired('A', false); noteGameAired('A', false); noteGameAired('A', false);");
  assert.deepEqual(J(p.run('learn.games')).map((x) => [x.by, x.win]), [[A, A], [A, A], [A, A]]);
  assert.equal(p.run('nextAsker({ variety: {} })'), 'B', 'nouvelle émission : à l’autre de poser');
  // B a perdu trois fois : 80 % de chances de trouver ; A, à son tour de répondre, 20 %.
  p.run('var __r = 0.75; Math.random = () => __r;');
  assert.equal(p.run("drawWin('A')"), true);
  assert.equal(p.run("drawWin('B')"), false);
  p.run('__r = 0.1;');
  assert.equal(p.run("drawWin('B')"), true, 'jamais joué d’avance');
  assert.notEqual(A, B);
  for (let i = 0; i < 20; i++) p.run("noteGameAired('B', true)");
  assert.equal(p.run('learn.games.length'), 8);
});

test('motifs : vus dans deux émissions de la semaine, ils se reposent trois jours', () => {
  const p = loadPanel();
  p.run(STUDIO + "var __d = 86400000; var __n = Date.now(); airJournal = [{ sid: 'x1', kind: 'interlude', t: __n - 4 * __d, mot: ['base jump'] }, { sid: 'x2', kind: 'interlude', t: __n - 2 * __d, mot: ['base jump', 'accordéon'] }, { sid: 'x3', kind: 'interlude', t: __n - 1 * __d, mot: [] }];");
  const names = () => J(p.run('motifsUsed(__s, __n)')).map((x) => x.name);
  assert.ok(names().includes('base jump'));
  assert.ok(!names().includes('accordéon'), 'une seule émission : il peut resservir');
  p.run('__n += 2 * __d;');
  assert.ok(!names().includes('base jump'), 'repos fini');
});

test('mise à jour de l’équipe : Camille squatte, Arthur prend son temps ; une durée changée à la main reste', () => {
  const p = loadPanel();
  p.run(STUDIO);
  const old = J(p.run("teamPack('jefflaeti').settings.cast"));
  const line = J(p.run("teamPack('jefflaeti').castStay[8].find((x) => x.key === 'perso:arthur')"));
  const cam = old.find((c) => c.key === 'perso:camille');
  const art = old.find((c) => c.key === 'perso:arthur');
  cam.stay = 'moment'; art.stay = 'peu'; art.fiche = art.fiche.replace(line.line, line.oldLine);
  assert.ok(art.fiche.includes(line.oldLine));
  const go = (cast) => { p.run('settings.presetRev = 7; settings.cast = ' + JSON.stringify(cast) + '; migrateTeams();'); return J(p.run('settings.cast')); };
  let c = go(old);
  assert.equal(c.find((x) => x.key === 'perso:camille').stay, 'squatte');
  assert.equal(c.find((x) => x.key === 'perso:arthur').stay, 'moment');
  assert.ok(c.find((x) => x.key === 'perso:arthur').fiche.includes(line.line));
  assert.equal(p.run('settings.presetRev'), 8);
  cam.stay = 'peu';
  c = go(old);
  assert.equal(c.find((x) => x.key === 'perso:camille').stay, 'peu', 'son réglage à lui');
});
