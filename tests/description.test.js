'use strict';
// 2.53 : la description a le dernier mot. Avant, « émission spéciale ZZ Top et AC/DC » n'était qu'une ligne parmi les
// réglages du panneau (country, années 2000, Découverte, deux morceaux au plus par artiste) : l'IA faisait un
// compromis, et Mood DJ lui-même écartait tes J'aime (Découverte) et espaçait les passages d'un même artiste.
// Maintenant l'IA renvoie ce qu'elle a compris de la description (« lecture ») ; les artistes qu'elle impose
// échappent aux limites de l'IA comme à celles de Mood DJ, et les choix des animateurs restent dans ce cadre.
const test = require('node:test');
const assert = require('node:assert/strict');
const C = require('../mood-dj/core.js');
const { loadPanel, loadBackground, FAKE_DOM } = require('./helpers');

const J = (x) => JSON.parse(JSON.stringify(x));
const ZZ_AC = { artistes: ['ZZ Top', 'AC/DC'], ouvert: false, style: 'rock', epoque: '', resume: 'ZZ Top + AC/DC · rock · toutes époques' };

test('choix des titres : un artiste imposé peut revenir souvent, en alternance, malgré Découverte et les zaps', () => {
  const t = (artist, title) => ({ artist, title, energy: 3, key: C.keyOf(artist, title) });
  const zz = t('ZZ Top', 'La Grange');
  const ac = t('AC/DC', 'Thunderstruck');
  const focus = new Set(['ZZ Top', 'AC/DC'].map(C.artistKey));
  const base = { target: 3, rnd: () => 0 };
  // Passé il y a deux titres : forte pénalité sans description, presque rien pour un artiste imposé.
  const dist = { [C.artistKey('ZZ Top')]: 2, [C.artistKey('AC/DC')]: 1 };
  assert.ok(C.scoreTrack(zz, Object.assign({ artistDist: dist }, base)) >= 6);
  assert.ok(C.scoreTrack(zz, Object.assign({ artistDist: dist, focus }, base)) < 1);
  // Mais jamais deux fois de suite : après AC/DC, c'est ZZ Top qui passe.
  assert.equal(C.pickTrack([[ac, zz]], Object.assign({ artistDist: dist, focus }, base)).artist, 'ZZ Top');
  // Les zaps passés ne pénalisent pas un artiste imposé.
  const skips = { [C.artistKey('AC/DC')]: 5 };
  assert.ok(C.scoreTrack(ac, Object.assign({ skips }, base)) > C.scoreTrack(ac, Object.assign({ skips, focus }, base)));
  // Découverte écarte tes J'aime, sauf ceux des artistes imposés.
  const excluded = new Set([ac.key]);
  assert.equal(C.pickTrack([[ac]], Object.assign({ excluded }, base)), null);
  assert.equal(C.pickTrack([[ac]], Object.assign({ excluded, focus }, base)).title, 'Thunderstruck');
  // En featuring aussi, et la liste noire reste au-dessus (isBanned inchangé).
  assert.ok(C.artistIn(focus, 'AC/DC feat. Brian Johnson'));
  assert.ok(C.isBanned(new Set([C.artistKey('AC/DC')]), 'AC/DC'));
});

test('consigne de sélection : la description d’abord, les réglages du panneau en complément', () => {
  const bg = loadBackground();
  const sys = bg.run('PLAYLIST_SYSTEM');
  assert.match(sys, /LA DESCRIPTION DE L'UTILISATEUR A LE DERNIER MOT/);
  assert.match(sys, /Si elle impose des artistes[^\n]*ne choisis que leurs morceaux/);
  assert.match(sys, /Des artistes imposés fixent aussi le style et l'époque : toute leur carrière[^\n]*le style et l'époque du panneau ne comptent plus\./);
  assert.match(sys, /Sinon, varie les artistes : pas plus de deux morceaux du même artiste\./);
  assert.match(sys, /liste noire restent interdits, même nommés/);
  // L'outil renvoie la lecture de la description ; elle passe aussi chez Gemini (booléen compris).
  const tool = J(bg.run('PLAYLIST_TOOL'));
  assert.deepEqual(tool.input_schema.required, ['titres', 'lecture']);
  assert.equal(J(bg.run('toGeminiSchema(PLAYLIST_TOOL.input_schema)')).properties.lecture.properties.ouvert.type, 'BOOLEAN');
  // Premier appel : pas encore de lecture. La description passe avant les réglages, présentés comme un complément.
  bg.__p = { prompt: 'émission spéciale ZZ Top et AC/DC', styleHint: 'Country (Outlaw)', moment: 'Soirée', energy: 4, era: 'Années 2000', count: 16,
    discover: true, knownArtists: ['AC/DC', 'Airbourne'], avoidArtists: ['Nickelback'] };
  let u = bg.run('buildPlaylistPrompt(__p)');
  assert.match(u, /^DESCRIPTION DE L'UTILISATEUR \(elle a le dernier mot\) : « émission spéciale ZZ Top et AC\/DC »/);
  assert.match(u, /Réglages du panneau, seulement pour ce que la description ne précise pas :\n- Style : Country \(Outlaw\)\n- Moment : Soirée/);
  assert.ok(u.indexOf('DESCRIPTION') < u.indexOf('Réglages du panneau'));
  assert.match(u, /MODE DÉCOUVERTE[\s\S]*ne sont jamais écartés par ces règles/);
  assert.match(u, /Artistes qu'il écoute déjà \(à éviter en majorité, sauf ceux que la description impose\) : AC\/DC, Airbourne/);
  // Recharges : la lecture est gardée ; Découverte fouille leur répertoire, sans liste d'artistes connus à éviter.
  bg.__p.focus = { artists: ['ZZ Top', 'AC/DC'], open: false, style: 'rock', era: '', sum: 'ZZ Top + AC/DC · rock · toutes époques' };
  bg.__p.avoidArtists = ['AC/DC', 'Nickelback'];
  u = bg.run('buildPlaylistPrompt(__p)');
  assert.match(u, /Lecture déjà faite de cette description, à garder : ZZ Top \+ AC\/DC · rock · toutes époques\. Artistes imposés : ZZ Top, AC\/DC, et aucun autre\./);
  assert.match(u, /MODE DÉCOUVERTE, dans le cadre de la description : pour les artistes imposés, privilégie les faces B/);
  assert.doesNotMatch(u, /70 %|Artistes qu'il écoute déjà/);
  assert.match(u, /à éviter \(sauf ceux que la description impose\) : Nickelback$/m);
  // « et ce genre de groupes » : les artistes proches sont acceptés.
  bg.__p.focus.open = true;
  assert.match(bg.run('buildPlaylistPrompt(__p)'), /Artistes imposés : ZZ Top, AC\/DC, et des artistes proches autour\./);
  // Sans description : les réglages, comme avant.
  assert.match(bg.run("buildPlaylistPrompt({ styleHint: 'Rock', count: 5 })"), /^Réglages du panneau :\n- Style : Rock/);
});

test('réponse de l’IA : les titres et la lecture de la description, nettoyée', async () => {
  const bg = loadBackground();
  bg.__lecture = Object.assign({}, ZZ_AC, { artistes: ['ZZ Top', 'AC/DC', 'zz top', '', 'A'.repeat(90)] });
  bg.run("callText = async () => ({ content: [{ type: 'tool_use', input: { titres: [{ artiste: 'ZZ Top', titre: 'Tush', energie: 4 }, { artiste: 'AC/DC', titre: 'Riff Raff', energie: 9 }], lecture: __lecture } }] });");
  const r = J(await bg.run("proposeTracks({ prompt: 'spécial ZZ Top et AC/DC', count: 2 })"));
  assert.deepEqual(r.tracks.map((t) => t.artist + ' / ' + t.energy), ['ZZ Top / 4', 'AC/DC / 5']);
  assert.deepEqual(r.focus.artists, ['ZZ Top', 'AC/DC', 'A'.repeat(60)]);
  assert.equal(r.focus.open, false);
  assert.equal(r.focus.sum, 'ZZ Top + AC/DC · rock · toutes époques');
  // Une description vague : pas d'artiste imposé, la lecture reste montrée.
  bg.__lecture = { artistes: [], ouvert: false, resume: 'rock tranquille · soirée' };
  assert.deepEqual(J(await bg.run("proposeTracks({ prompt: 'rock tranquille', count: 2 })")).focus, { artists: [], open: true, style: '', era: '', sum: 'rock tranquille · soirée', rare: false });
  // Rien de lisible : pas de lecture.
  bg.__lecture = null;
  assert.equal(J(await bg.run("proposeTracks({ prompt: 'x', count: 2 })")).focus, null);
});

test('choix des animateurs et annonces : dans le cadre des artistes imposés', async () => {
  const bg = loadBackground({ reply: '{"artiste": "ZZ Top", "titre": "Blue Jean Blues", "energie": 2, "pourquoi": "parce que"}' });
  const base = "kind: 'coeur', name: 'Laeti', ambiance: 'spécial ZZ Top et AC/DC', styles: '', energy: 3, avoid: ['ZZ Top – Tush', 'AC/DC – Riff Raff']";
  await bg.run('hostPick({ ' + base + ", focus: { artists: ['ZZ Top', 'AC/DC'], open: false } })");
  let u = bg.__calls[0].body.messages[0].content;
  assert.match(u, /ambiance en cours, « spécial ZZ Top et AC\/DC », avec une énergie/);
  assert.match(u, /L’émission est consacrée à ZZ Top, AC\/DC : choisis un titre de l’un d’eux, et d’aucun autre artiste/);
  assert.match(u, /Pas un de ces titres \(déjà passés ou prévus\) : ZZ Top – Tush ; AC\/DC – Riff Raff\./);
  assert.doesNotMatch(u, /ni un titre de ces artistes|styles :/);
  await bg.run('hostPick({ ' + base + ", focus: { artists: ['ZZ Top', 'AC/DC'], open: true } })");
  u = bg.__calls[1].body.messages[0].content;
  assert.match(u, /L’émission tourne autour de ZZ Top, AC\/DC : choisis un titre de l’un d’eux ou d’un artiste proche\./);
  assert.match(u, /ni un autre titre de ces artistes sauf ZZ Top, AC\/DC/);
  // Sans description : comme avant.
  await bg.run("hostPick({ kind: 'coeur', name: 'Laeti', ambiance: 'Rock · soirée', styles: 'Rock', energy: 3, avoid: ['ZZ Top – Tush'] })");
  assert.match(bg.__calls[2].body.messages[0].content, /\(styles : Rock\)[\s\S]*Pas un de ceux-ci, ni un titre de ces artistes/);
  // Les animateurs connaissent le cadre compris.
  const bg2 = loadBackground();
  await bg2.run("writeAnnouncement({ kind: 'interlude', host: 'Jeff', cohost: 'Laeti', duo: true, turns: 4, next: 'Tush de ZZ Top', ambiance: 'spécial ZZ Top et AC/DC', cadre: 'ZZ Top + AC/DC · rock' })");
  assert.match(bg2.__calls[0].body.messages[0].content, /Cadre musical de l'émission, tel que compris de la description : ZZ Top \+ AC\/DC · rock/);
});

// Une émission de test : la fausse IA rend une lecture et des titres des deux groupes.
const STUB = "var __toasts = []; toast = (m) => { __toasts.push(isRaw(m) ? m.raw : String(m)); }; render = () => {}; var __logs = []; dlog = (c, m, d) => { __logs.push({ c, m, d }); }; store = () => {}; applySound = () => {};" +
  "settings.uiLang = 'fr'; settings.radio = false; hasKey = true; showHistory = []; bannedCache = null;" +
  "learn = { skips: { 'ac dc': 4, 'nickelback': 3 }, skipNames: { 'ac dc': 'AC/DC', nickelback: 'Nickelback' }, banned: {}, recent: [], disliked: {} };" +
  "var __asked = []; var __n = 0; var __round = 0;" +
  "claude = async (action, payload) => { if (action !== 'tracks') return {}; __asked.push(JSON.parse(JSON.stringify(payload))); __round++;" +
  "  var tr = []; for (var i = 0; i < 6; i++) { tr.push({ artist: 'ZZ Top', title: 'ZZ ' + __round + '-' + i, energy: 3 }); tr.push({ artist: 'AC/DC', title: 'AC ' + __round + '-' + i, energy: 3 }); }" +
  "  return { tracks: tr, focus: { artists: ['ZZ Top', 'AC/DC'], open: false, style: 'rock', era: '', sum: 'ZZ Top + AC/DC · rock · toutes époques' } }; };" +
  "artistByName = async () => null; resolveTrack = async (t) => ({ videoId: 'v' + (++__n), duration: 200, type: '' });" +
  "var s = null; var __go = async (snap) => { s = newSession(snap, {}); session = s; await prepareSource(s); s.status = 'playing';" +
  "  await ensureQueue(); s.current = s.queue.shift(); await ensureQueue(); return s.source; };";

test('émission : la lecture est gardée, appliquée au choix des titres, et montrée dans le panneau', async () => {
  const p = loadPanel();
  p.run(FAKE_DOM);
  p.run(STUB);
  p.run("var __snap = Object.assign(clone(DEFAULT_SEL), { source: 'discover', style: 'country', era: 'actuel', moment: 'soiree', prompt: 'émission spéciale ZZ Top et AC/DC' });");
  // L'époque « Actuel » n'impose plus les nouveautés quand une description est là.
  assert.equal(await p.run('__go(__snap)'), 'claude');
  assert.equal(p.run('s.focus.sum'), 'ZZ Top + AC/DC · rock · toutes époques');
  assert.ok(J(p.run('__logs')).some((l) => l.m === 'description comprise' && l.d.autres_artistes === 'aucun'));
  // La file alterne les deux groupes, jamais deux fois de suite le même.
  const order = J(p.run('[s.current].concat(s.queue).map((t) => t.artist)'));
  assert.ok(order.length >= 4);
  for (let i = 1; i < order.length; i++) assert.notEqual(order[i], order[i - 1], order.join(', '));
  // Recharge : la lecture repart avec la demande, et AC/DC (souvent zappé) n'est plus « à éviter ».
  await p.run('fetchClaudePool(s, 12)');
  const asked = J(p.run('__asked'));
  assert.equal(asked[0].focus, null);
  assert.deepEqual(asked[1].focus.artists, ['ZZ Top', 'AC/DC']);
  assert.deepEqual(asked[1].avoidArtists, ['Nickelback']);
  // Le panneau : le mémo sous la case, et ce que l'IA a compris.
  p.run('sel = clone(s.sel);');
  const muted = J(p.run("__cls(tabAmbiance(), 'muted').map(__own)"));
  assert.ok(muted.includes('Ta description a le dernier mot : ce qu’elle précise (artistes, style, époque, énergie) passe devant tes réglages. Ils ne s’y ajoutent que si tu allumes « Diriger avec mes réglages ».'));
  assert.ok(muted.some((m) => m.startsWith('« Spécial ZZ Top et AC/DC » : uniquement eux')));
  assert.ok(muted.includes('Compris : ZZ Top + AC/DC · rock · toutes époques'));
  assert.ok(!muted.some((m) => /n'est pas utilisée/.test(m)));
  // 2.55 : avec Mes J'aime, la description passe devant (choix B) : le panneau le dit, et une croix vide la case.
  p.run("sel.source = 'likes';");
  assert.ok(J(p.run("__cls(tabAmbiance(), 'muted').map(__own)")).includes('Ta description passe devant « Mes J’aime ».'));
  assert.equal(J(p.run("__tag(tabAmbiance(), 'button').filter((b) => b.attrs['aria-label'] === 'Vider la description').length")), 1);
  p.run("sel.prompt = '';");
  assert.equal(J(p.run("__tag(tabAmbiance(), 'button').filter((b) => b.attrs['aria-label'] === 'Vider la description').length")), 0);
  assert.ok(!J(p.run("__cls(tabAmbiance(), 'muted').map(__own)")).some((m) => /passe devant « Mes/.test(m)));
  // Une nouvelle lecture remplace l'ancienne (et sans lecture, plus d'artiste imposé).
  assert.deepEqual(J(p.run("(() => { s.focus = { artists: ['Queen'], open: false, sum: 'Queen' }; return [...focusSet(s)]; })()")), ['queen']);
  assert.equal(p.run("(() => { s.focus = null; return focusSet(s); })()"), null);
});

test('2.55 : la description l’emporte sur Mes J’aime et Similaires, et seulement quand elle est utilisée', async () => {
  const p = loadPanel();
  p.run(STUB);
  const src = (x) => p.run('sourceOf(Object.assign(clone(DEFAULT_SEL), ' + JSON.stringify(x) + '))');
  assert.equal(src({ source: 'likes', prompt: 'spécial ZZ Top' }), 'claude');
  assert.equal(src({ source: 'similar', prompt: 'spécial ZZ Top' }), 'claude');
  assert.equal(src({ source: 'likes', prompt: '  ' }), 'likes');
  assert.equal(src({ source: 'auto', prompt: 'spécial ZZ Top' }), 'auto');
  // Sans clé d'IA, la description ne sert pas : ni pour la musique, ni pour les animateurs, ni dans les libellés.
  p.run('hasKey = false;');
  assert.equal(src({ source: 'likes', prompt: 'spécial ZZ Top' }), 'likes');
  assert.equal(p.run("plainLabel(Object.assign(clone(DEFAULT_SEL), { style: 'rock', moment: 'route', prompt: 'spécial ZZ Top' }))"), 'Rock · route');
  p.run('hasKey = true;');
  assert.equal(p.run("plainLabel(Object.assign(clone(DEFAULT_SEL), { style: 'rock', moment: 'route', prompt: 'spécial ZZ Top' }))"), 'spécial ZZ Top');
  // Radio automatique : son format, jamais une description restée dans la case.
  assert.doesNotMatch(p.run("plainLabel(autoSnap(Object.assign(clone(DEFAULT_SEL), { source: 'auto', prompt: 'spécial ZZ Top' })))"), /ZZ Top/);
  // Au lancement en Mes J'aime avec une description : un message, et l'émission suit la description.
  p.run("bridgeReady = true; call = () => new Promise(() => {}); callSafe = async () => ({ ok: true });");
  p.run("var __snap2 = Object.assign(clone(DEFAULT_SEL), { source: 'likes', prompt: 'émission spéciale ZZ Top et AC/DC' });");
  assert.equal(await p.run('__go(__snap2)'), 'claude');
  // Le message part avant toute attente : inutile d'attendre la fin du lancement.
  p.run("startSession(clone(__snap2), {}).catch(() => {}); 0");
  assert.ok(J(p.run('__toasts')).some((t) => t === 'Ta description passe devant « Mes J’aime » : la sélection suit ce que tu as écrit.'), J(p.run('__toasts')).join(' | '));
});

// 2.55 (journal du 2 décembre) : Last.fm refusait toutes les demandes (« Pro Required »), 24 fois en deux soirées.
test('Last.fm « Pro Required » : coupé au premier refus (2.60.0 : jusqu’à une nouvelle clé), signalé dans les clés', async () => {
  const bg = loadBackground({ fetch: async () => ({ ok: true, json: async () => ({ error: 30, message: 'Pro Required - The owner of this API key must have an active Pro subscription to call this method' }) }) });
  bg.store.lastfmKey = 'k';
  await assert.rejects(bg.run("lastfmGet('artist.getInfo', { artist: 'Daft Punk' })"), /abonnement Pro au propriétaire de cette clé/);
  const p = loadPanel();
  p.run("var __saved = []; store = (o) => __saved.push(JSON.parse(JSON.stringify(o))); dlog = () => {}; hasLastfm = true; lastfmPause = { until: 0 };");
  assert.equal(p.run('lastfmOn()'), true);
  p.run("noteLastfmError(new Error('Last.fm : délai dépassé'))");
  assert.equal(p.run('lastfmOn()'), true, 'une autre erreur ne met pas en pause');
  p.run("noteLastfmError(new Error('Last.fm demande un abonnement Pro au propriétaire de cette clé (« Pro Required »)'))");
  assert.equal(p.run('lastfmOn()'), false);
  const until = p.run('lastfmPause.until');
  assert.ok(until - Date.now() > 3000 * 24 * 3600e3, 'plus de reprise le lendemain : la clé ne change pas toute seule');
  assert.equal(p.run('lastfmPause.pro'), true);
  // Les appels déjà partis échouent à leur tour : une seule pause, notée une fois.
  const n = J(p.run('__saved')).length;
  p.run("noteLastfmError(new Error('Last.fm demande un abonnement Pro au propriétaire de cette clé (« Pro Required »)'))");
  assert.equal(J(p.run('__saved')).length, n);
  assert.ok(J(p.run('__saved')).some((o) => o.lastfmPause && o.lastfmPause.until === until));
  // Pendant la pause, les anecdotes ne demandent rien à Last.fm.
  p.run("var __asked = []; claude = async (a) => { __asked.push(a); return {}; };");
  p.run("extCached = (k, action) => { __asked.push(action); return Promise.resolve({}); };");
  await p.run("Promise.resolve(lastfmOn() ? extCached('lfm:x', 'lastfm', {}) : null)");
  assert.deepEqual(J(p.run('__asked')), []);
  // Une nouvelle clé (ou un test réussi) remet la pause à zéro : Last.fm est de nouveau sollicité.
  p.run('lastfmPause = { until: 0 };');
  assert.equal(p.run('lastfmOn()'), true);
});
