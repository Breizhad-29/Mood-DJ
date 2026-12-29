// Mood DJ — panneau et moteur DJ (monde isolé de l’extension) : anecdotes déjà racontées, Wikipédia, catalogue personnel, artistes de départ, réserve de titres.
// Les fichiers mdj-*.js puis content.js sont chargés dans l’ordre du manifest et partagent la même portée :
// une fonction d’un fichier peut appeler celle d’un autre, mais le code exécuté au chargement ne doit
// utiliser que ce qui est défini dans les fichiers précédents (vérifié par tests/split.test.js).
'use strict';

// Anecdotes déjà racontées (par artiste, par titre et par style), gardées 90 jours :
// elles sont rappelées à Claude pour qu'il raconte autre chose la fois suivante.
let toldCache = {};
let toldSaveTimer = null;
const TOLD_TTL = 90 * 86400000;
function toldFor(subjects) {
  const now = Date.now();
  const out = [];
  for (const k of subjects) for (const e of toldCache[k] || []) if (now - e.at < TOLD_TTL && !out.includes(e.t)) out.push(e.t);
  return out.slice(-5);
}
function rememberTold(subjects, text) {
  const t = String(text || '').replace(/\s+/g, ' ').trim().slice(0, 400);
  if (!t || !subjects.length) return;
  const now = Date.now();
  for (const k of subjects) toldCache[k] = (toldCache[k] || []).filter((e) => now - e.at < TOLD_TTL).concat([{ t, at: now }]).slice(-4);
  clearTimeout(toldSaveTimer);
  toldSaveTimer = setTimeout(() => {
    const keys = Object.keys(toldCache);
    if (keys.length > 500) {
      const last = (k) => Math.max(0, ...toldCache[k].map((e) => e.at));
      keys.sort((a, b) => last(a) - last(b));
      for (const k of keys.slice(0, keys.length - 500)) delete toldCache[k];
    }
    store({ toldCache });
  }, 3000);
}

// ============================================================ journal d'antenne (2.46)
// Ce qui a été dit, une ligne par intervention passée à l'antenne : gardé 30 jours, d'une émission à l'autre.
// Jusqu'à la 2.45, les textes n'étaient retenus que le temps de l'émission (les 24 derniers) : au début de la
// suivante, les animateurs ne savaient plus ce qu'ils avaient dit la veille. Dans le journal technique du 28/11, le
// même fait d'éphéméride est passé deux fois le même jour, dans deux émissions.
//   t : heure de passage · sid : émission · team : équipe à l'antenne · kind, cat, angle, rub : la forme
//   who : le titre lancé · idea : de quoi ils ont parlé, en une ligne (écrite par l'IA avec son texte)
//   open : les premiers mots · subj : sujets (a:artiste, s:titre, g:style, e:fait d'éphéméride)
//   2.52 : fam : familles de thèmes (mdj-themes.js : celles du sujet imposé, et celles que l'IA dit avoir abordées) ·
//   top : le sujet imposé · lo : l'élément de l'univers proposé à l'IA (sa clé)
//   2.52.1 : mot : les motifs utilisés (objets, personnages, surnoms, gags concrets), nommés par l'IA
//   2.77.0 : end : la phrase qui lance le titre (les derniers mots) · gm : le jeu et son issue · gu : l'invité au micro
//   · up : 👍 de l'auditeur sur cette intervention
//   2.77.5 : nm : les personnages de l'univers nommés dans une ouverture (loreResting, mdj-themes.js)
// Un seul journal : ce que l'auditeur a entendu, quelle que soit l'équipe (elle est notée sur chaque ligne).
let airJournal = [];
let airSaveTimer = null;
const AIR_TTL = 30 * 86400000;
const AIR_MAX = 4000;
function cleanJournal(x) {
  const now = Date.now();
  const str = (v, n) => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, n) : '');
  return (Array.isArray(x) ? x : []).filter((e) => e && typeof e.t === 'number' && now - e.t < AIR_TTL && now - e.t > -86400000 && typeof e.idea === 'string' && e.idea.trim())
    .map((e) => ({ t: e.t, sid: str(e.sid, 40), team: str(e.team, 40), kind: str(e.kind, 12), cat: str(e.cat, 14), angle: str(e.angle, 24), rub: str(e.rub, 60), who: str(e.who, 120),
      idea: noCoeur(str(e.idea, 160)), open: str(e.open, 40), subj: (Array.isArray(e.subj) ? e.subj : []).filter((k) => typeof k === 'string' && k).slice(0, 10).map((k) => k.slice(0, 90)),
      fam: (Array.isArray(e.fam) ? e.fam : []).filter((k) => typeof k === 'string' && /^[a-z_0-9]{2,20}$/.test(k)).slice(0, 6), top: str(e.top, 160), lo: str(e.lo, 60),
      mot: (Array.isArray(e.mot) ? e.mot : []).map((k) => str(k, 40)).filter(Boolean).slice(0, 4),
      end: str(e.end, 90), gm: str(e.gm, 140), gu: str(e.gu, 40), up: e.up === true, tx: e.kind === 'intro' && e.tx ? str(e.tx, 400) : undefined, nm: Array.isArray(e.nm) ? e.nm.map((k) => str(k, 40)).filter(Boolean).slice(0, 8) : undefined }))
    .sort((a, b) => a.t - b.t).slice(-AIR_MAX);
}
function saveJournal() {
  clearTimeout(airSaveTimer);
  airSaveTimer = setTimeout(() => store({ airJournal }), 3000);
}
// Une intervention vient de passer à l'antenne.
function airNote(e) {
  const one = cleanJournal([e]);
  if (!one.length) return;
  const now = Date.now();
  airJournal = airJournal.filter((x) => now - x.t < AIR_TTL).concat(one).slice(-AIR_MAX);
  saveJournal();
}
// Un sujet déjà passé à l'antenne depuis « since » (par défaut : dans tout le journal).
const airSeen = (key, since) => airJournal.some((e) => e.t >= (since || 0) && e.subj.includes(key));
const AIR_CAT = { titres: 'présentation', anecdotes: 'anecdote', discussions: 'discussion', jeux: 'jeu', bavardage: 'bavardage' };
const airLine = (e) => (AIR_CAT[e.cat] ? AIR_CAT[e.cat] + ' · ' : '') + e.idea;
function airAgo(ms) {
  const d = Math.floor(ms / 86400000);
  return d >= 2 ? 'il y a ' + d + ' jours' : d === 1 ? 'hier' : ms > 3 * 3600e3 ? 'plus tôt aujourd’hui' : 'tout à l’heure';
}
// Les lignes à rappeler à l'IA avant un texte : toute l'émission en cours, puis, des émissions passées, seulement ce
// qui touche le même artiste, le même titre, le même style, le même type de conversation ou la même rubrique.
// 2.52 : ou la même famille de thèmes (o.fams : celles du sujet imposé, de l'élément de l'univers et du détail permis).
function airLinesFor(s, o) {
  const now = (o && o.now) || Date.now();
  const eco = aiPower() === 'eco';
  const live = airJournal.filter((e) => now - e.t < AIR_TTL);
  const show = live.filter((e) => e.sid === s.id).slice(eco ? -8 : -24);
  const keys = new Set((o && o.subjects) || []);
  const fams = new Set((o && o.fams) || []);
  const conv = o && (o.cat === 'discussions' || o.cat === 'bavardage' || o.cat === 'jeux');
  const before = live.filter((e) => e.sid !== s.id && (e.subj.some((k) => keys.has(k)) || (conv && o.angle && e.angle === o.angle) || (o && o.rub && e.rub === o.rub) ||
    (e.fam || []).some((k) => fams.has(k)))).slice(eco ? -4 : -12);
  return { show: show.map(airLine), before: before.map((e) => airAgo(now - e.t) + ' : ' + airLine(e)) };
}
// Une anecdote sur cet artiste vient-elle de passer ? 45 minutes entre deux, 15 quand l'émission tourne autour de lui.
function airArtistSoon(s, artist, now) {
  const key = 'a:' + C.artistKey(artist);
  const around = (s.played || []).slice(-9).concat((s.queue || []).slice(0, 3));
  const share = around.length ? around.filter((t) => t && C.artistKey(t.artist) === C.artistKey(artist)).length / around.length : 0;
  const win = (share > 1 / 3 ? 15 : 45) * 60e3;
  return airJournal.some((e) => e.cat === 'anecdotes' && now - e.t < win && now - e.t >= 0 && e.subj.includes(key));
}
// 2.77.0 (journal de Luc du 16 décembre : l'interview d'un personnage de l'univers dans trois des quatre dernières ouvertures) : les
// ouvertures des émissions d'avant, pour que l'IA n'en reprenne ni le sujet ni la tournure.
function introsBefore(s, now) {
  const t = now || Date.now();
  // 2.78.0 : leur début mot pour mot (tx), et plus seulement les quatre premiers mots.
  return airJournal.filter((e) => e.kind === 'intro' && e.sid !== (s && s.id) && t - e.t < AIR_TTL).slice(-6)
    .map((e) => airAgo(t - e.t) + ' : ' + e.idea + (e.tx ? ' (début : « ' + e.tx.slice(0, 120) + '… »)' : e.open ? ' (début : « ' + e.open + '… »)' : ''));
}
// 2.78.0 (Luc, 29 décembre) : une ouverture trop proche d'une des dernières ? Jusque-là, c'étaient les seuls textes de
// l'antenne que Mood DJ ne relisait pas. Mêmes signes que pour les autres (tooClose), et les formules toutes faites.
const INTROS_COMPARED = 8;
function introTooClose(text, s, skip, now) {
  const t = now || Date.now();
  const past = airJournal.filter((e) => e.kind === 'intro' && e.sid !== (s && s.id) && t - e.t < AIR_TTL).slice(-INTROS_COMPARED).map((e) => e.tx || e.open || '').filter(Boolean);
  const words = simWords(text);
  // Les journaux d'avant n'ont que les quatre premiers mots : ils suffisent pour un même début.
  const open = words.slice(0, 3).join(' ');
  if (words.length >= 8 && past.some((x) => simWords(x).slice(0, 3).join(' ') === open)) return { why: 'debut', quote: String(text).trim().split(/\s+/).slice(0, 5).join(' ') };
  return tooClose(text, past, skip) || stockFormula(text);
}
// 2.77.0 : débuts et lancements entendus ces trois derniers jours, hors émission en cours (celle-ci a déjà les siens) :
// l'IA ne recommence ni ne lance un titre de la même façon d'un jour à l'autre.
const HEARD_MS = 3 * 86400000;
function heardLately(s, now) {
  const t = now || Date.now();
  const past = airJournal.filter((e) => e.sid !== (s && s.id) && t - e.t < HEARD_MS);
  const uniq = (list) => list.filter((x, i, a) => x && a.indexOf(x) === i);
  return { opens: uniq(past.map((e) => e.open)).slice(-12), ends: uniq(past.map((e) => e.end)).slice(-12) };
}
// Oublier une émission, ou tout le journal.
function airForget(sid) {
  airJournal = sid ? airJournal.filter((e) => e.sid !== sid) : [];
  saveJournal();
}

// Article Wikipédia du style joué (culture musicale).
const STYLE_WIKI = {
  rock: 'Rock', 'rock/hard': 'Hard rock', 'rock/sudiste': 'Rock sudiste', 'rock/inde': 'Rock indépendant', poprock: 'Pop rock',
  country: 'Musique country', 'country/outlaw': 'Outlaw country', pop: 'Pop (musique)', electro: 'Musique électronique', 'electro/house': 'House music',
  'electro/techno': 'Techno', 'electro/synthwave': 'Synthwave', rap: 'Rap', hiphop: 'Hip-hop', metal: 'Metal', 'metal/symphonique': 'Metal symphonique',
  blues: 'Blues', 'blues/folk': 'Musique folk', soul: 'Musique soul', 'soul/funk': 'Funk', 'soul/disco': 'Disco', reggae: 'Reggae', 'reggae/dancehall': 'Dancehall',
  jazz: 'Jazz', latino: 'Musique latine', 'latino/reggaeton': 'Reggaeton', 'latino/flamenco': 'Flamenco',
  classique: 'Musique classique', bo: 'Musique de film', 'bo/jeux': 'Musique de jeu vidéo', lofi: 'Lofi hip-hop',
  asie: 'K-pop', 'asie/jpop': 'J-pop', 'asie/anime': 'Anison', 'asie/citypop': 'City pop', monde: 'Musiques du monde', 'monde/afro': 'Afrobeats',
  'rock/punk': 'Punk rock', 'rock/grunge': 'Grunge', 'rock/prog': 'Rock progressif', 'electro/dnb': 'Drum and bass', 'electro/trance': 'Trance (musique)',
  'electro/ambient': 'Ambient', 'pop/synth': 'Synthpop', 'pop/indie': 'Indie pop', 'jazz/manouche': 'Jazz manouche',
  'monde/zouk': 'Zouk'
};
async function genreFacts(t, sel) {
  const st = (t && t.style) || (sel ? C.onlyStyle(sel) : '');
  const sub = (t && t.sub) || (sel ? C.onlySub(sel) : '');
  const custom = C.STYLES.find((x) => x.id === st && x.custom);
  const title = STYLE_WIKI[st + '/' + sub] || STYLE_WIKI[st] || (custom ? custom.label : '');
  if (!title) return null;
  const k = 'style2:' + title;
  let c = wikiCache[k];
  if (!c || Date.now() - c.at >= WIKI_TTL) {
    try {
      const r = await withTimeout(claude('wikipage', { title, lang: 'fr', parts: true }), 7000);
      c = wikiCache[k] = { at: Date.now(), text: (r && r.text) || '', parts: Array.isArray(r && r.parts) ? r.parts.slice(0, 14) : [], rot: 0, lang: 'fr' };
    } catch (e) { return null; }
  }
  if (!c.text && !(c.parts && c.parts.length)) return null;
  let text = c.text;
  const parts = c.parts || [];
  if (parts.length) {
    // Deux parties de l'article, différentes à chaque fois : on ne raconte pas toujours la même histoire.
    const r0 = (c.rot || 0) % parts.length;
    const picked = [parts[r0]].concat(parts.length > 1 ? [parts[(r0 + 1) % parts.length]] : []);
    c.rot = (r0 + 2) % parts.length;
    text = (text ? text + '\n' : '') + picked.join('\n');
  }
  saveWikiCache();
  return { title, text, lang: 'fr' };
}

async function songFacts(t) {
  if (!t || !t.title || !t.artist) return null;
  const k = C.keyOf(t.artist, t.title);
  const c = wikiCache[k];
  if (wikiFresh(c)) return c.text ? c : null;
  try {
    const r = await withTimeout(claude('wiki', { title: t.title, artist: t.artist }), 9000);
    wikiCache[k] = { at: Date.now(), rev: WIKI_REV, text: (r && r.text) || '', lang: (r && r.lang) || '', kind: (r && r.kind) || '' };
    saveWikiCache();
    return wikiCache[k].text ? wikiCache[k] : null;
  } catch (e) { return null; }
}

function saveArtistCache() {
  clearTimeout(artistSaveTimer);
  artistSaveTimer = setTimeout(() => {
    const ids = Object.keys(artistCache.pages);
    if (ids.length > 1500) {
      ids.sort((a, b) => artistCache.pages[a].at - artistCache.pages[b].at);
      for (const id of ids.slice(0, ids.length - 1500)) delete artistCache.pages[id];
    }
    // Les noms d'artistes (nom → identifiant) n'étaient jamais élagués : on garde les 3 000 derniers.
    const names = Object.keys(artistCache.names);
    if (names.length > 3000) for (const k of names.slice(0, names.length - 3000)) delete artistCache.names[k];
    store({ artistCache });
  }, 3000);
}
function learnedToTrack(r) {
  // 2.69 : un titre asiatique rangé ailleurs par le classement passe dans « Pop asiatique » (markApart).
  return markApart({
    artist: r[0], title: r[1], style: r[2] || '', sub: r[3] || '', energy: r[4] || 3, year: r[5] || 0, flags: r[6] || '',
    videoId: r[7] || '', type: r[8] || '', key: C.keyOf(r[0], r[1]), learned: true, aud: Number(r[9]) || 0
  });
}
// Ajoute (ou retire) le catalogue personnel au catalogue utilisé par les sélections.
function mergeLearnedIntoCatalog() {
  let n = 0;
  for (const t of CATALOG) if (!t.learned) CATALOG[n++] = t;
  CATALOG.length = n;
  pushLearned(learned);
}
function pushLearned(rows) {
  if (settings.useLearned === false) return;
  const ok = new Set(C.STYLES.map((s) => s.id));
  for (const r of rows) {
    const t = learnedToTrack(r);
    if (t.style && ok.has(t.style) && !CAT_BY_KEY.has(t.key)) CATALOG.push(t);
  }
}
// 2.77.9 : les clés des découvertes, gardées d'un ajout à l'autre (la liste peut compter 20 000 titres).
let learnedIdx = { src: null, keys: null };
function learnedKeys() {
  if (learnedIdx.src !== learned) learnedIdx = { src: learned, keys: new Set(learned.map((r) => C.keyOf(r[0], r[1]))) };
  return learnedIdx.keys;
}
// Au-delà du maximum, les plus anciennes partent par paquets : la liste n'est pas refaite à chaque ajout.
const LEARNED_TRIM = 200;
// 2.77.9 : les nouveaux titres s'ajoutent au catalogue sans le refaire en entier (avant, 0,15 à 0,25 s par ajout avec
// 20 000 découvertes).
function addLearned(tracks) {
  const have = learnedKeys();
  const rows = [];
  for (const t of tracks) {
    if (!t.artist || !t.title || !t.videoId || !t.style || !t.key || have.has(t.key) || CAT_BY_KEY.has(t.key)) continue;
    have.add(t.key);
    rows.push([t.artist, t.title, t.style, t.sub || '', t.energy || 3, t.year || 0, t.flags || '', t.videoId, t.type || '', t.aud || 0]);
  }
  if (!rows.length) return 0;
  learned.push(...rows);
  if (learned.length > LEARNED_MAX) {
    learned = learned.slice(LEARNED_TRIM - LEARNED_MAX);
    mergeLearnedIntoCatalog();
  } else pushLearned(rows);
  store({ learnedCat: learned });
  return rows.length;
}

async function artistByName(name) {
  const k = normName(name);
  if (artistCache.names[k]) return { id: artistCache.names[k], name };
  const r = await call('findArtist', name).catch(() => null);
  if (r && r.id) { artistCache.names[k] = r.id; saveArtistCache(); }
  return r;
}
async function artistPageCached(id, n) {
  const c = artistCache.pages[id];
  if (c && Date.now() - c.at < ARTIST_TTL && (c.max >= n || c.songs.length < c.max) && c.about !== undefined && c.aud !== undefined) {
    return {
      id, name: c.name, about: c.about, aud: c.aud, similar: c.similar.map((x) => ({ id: x[0], name: x[1], aud: x[2] || 0 })),
      songs: c.songs.slice(0, n).map((x) => ({ videoId: x[0], title: x[1], artists: [x[2]], type: x[3], duration: x[4] }))
    };
  }
  const p = await call('artistPage', id, n);
  if (p) {
    artistCache.pages[id] = {
      name: p.name, at: Date.now(), max: n, about: String(p.about || '').slice(0, 1000),
      // 2.77.8 : l'audience (auditeurs par mois), la sienne et celle de ses voisins.
      aud: Number(p.aud) || 0,
      similar: (p.similar || []).map((x) => [x.id, x.name, Number(x.aud) || 0]),
      songs: (p.songs || []).map((x) => [x.videoId, x.title, (x.artists && x.artists[0]) || p.name, x.type || '', x.duration || 0])
    };
    if (p.name) artistCache.names[normName(p.name)] = id;
    saveArtistCache();
  }
  return p;
}

// Artistes de départ : ceux du catalogue intégré qui collent à l'ambiance.
// Morceaux qui collent à l'ambiance : style obligatoire, sous-style et époque si assez de choix.
function matchSel(pool, sel) {
  let p = pool;
  p = p.filter((t) => C.styleFits(t, sel));
  if (C.hasSubs(sel)) { const p2 = p.filter((t) => C.subFits(t, sel)); if (p2.length >= 3) p = p2; }
  if (sel.era && sel.era !== 'all' && sel.era !== 'actuel') {
    const p3 = p.filter((t) => C.eraMatch(t.year, sel.era, new Date().getFullYear()));
    if (p3.length >= 3) p = p3;
  }
  return p;
}
// Un artiste par morceau tiré au sort, favorisé si son énergie colle et s'il revient souvent.
function rankArtists(pool, sel) {
  const target = Number(sel.energy) || 3;
  const best = new Map();
  const count = new Map();
  for (const t of pool) count.set(t.artist, (count.get(t.artist) || 0) + 1);
  for (const t of pool) {
    const v = Math.random() + (Math.abs((t.energy || 3) - target) <= 1 ? 1 : 0) + Math.min(1, Math.log2(count.get(t.artist)) * 0.4) + fameSeedBias(sel, t.artist);
    if (!best.has(t.artist) || best.get(t.artist) < v) best.set(t.artist, v);
  }
  return Array.from(best.entries()).sort((a, b) => b[1] - a[1]).map((x) => x[0]);
}

// Artistes de départ : d'abord ceux de tes J'aime qui collent à l'ambiance (une fois classés
// par style), puis le catalogue intégré pour compléter.
function similarSeeds(sel, max) {
  // « Mix de ce titre » : on part de l'artiste du titre aimé.
  if (sel.seed && sel.seed.artist) return { names: [sel.seed.artist], likes: 0 };
  const n = max || 6;
  const liked = likes.items.map((it) => trackFromItem(it)).filter((t) => t.tagged && t.artist);
  const notBanned = (a) => !C.isBanned(bannedSet(), a);
  const fromLikes = liked.length ? rankArtists(matchSel(liked, sel), sel).filter(notBanned).slice(0, n) : [];
  const have = new Set(fromLikes.map(normName));
  let cat = matchSel(CATALOG.filter((t) => !t.learned), sel);
  if (!cat.length) cat = CATALOG.filter((t) => !t.learned);
  const fromCat = rankArtists(cat, sel).filter((a) => !have.has(normName(a)) && notBanned(a)).slice(0, n - fromLikes.length);
  return { names: fromLikes.concat(fromCat), likes: fromLikes.length };
}

// J'aime pas encore classés : Claude les classe en arrière-plan pour les prochaines fois.
function classifyLikesLater() {
  if (!hasKey || classifying) return;
  const missing = likes.items.map((it) => trackFromItem(it)).filter((t) => !t.tagged).slice(0, 400);
  if (!missing.length) return;
  dlog('similaires', "classement en arrière-plan de " + missing.length + " J'aime");
  classify(missing).catch((e) => dlog('similaires', "classement des J'aime raté : " + e.message));
}

async function buildSimilarPool(s) {
  const far = settings.similarDepth === 'loin';
  s.sim = { queue: [], seen: new Set(), done: [], far, busy: false, energy: Number(s.sel.energy) || 3 };
  if (!likes.items.length && ps.loggedIn) {
    s.note = "Lecture de tes J'aime…";
    render();
    await withTimeout(loadLikes(false), 10000).catch(() => null);
    if (!alive(s)) return;
  }
  const picked = similarSeeds(s.sel, 6);
  const seeds = picked.names;
  if (!seeds.length) throw new Error("pas d'artiste de départ pour cette ambiance");
  for (const n of seeds) s.sim.seen.add(normName(n));
  s.sim.seeds = seeds;
  s.sim.fromLikes = picked.likes;
  s.note = 'Recherche des artistes proches de ' + seeds.slice(0, 3).join(', ') + (picked.likes ? " (tes J'aime)" : '') + '…';
  render();
  dlog('similaires', 'artistes de départ', { graines: seeds, depuis_mes_jaime: picked.likes, loin: far });
  classifyLikesLater();
  const level1 = [];
  for (const name of seeds) {
    if (!alive(s)) return;
    const a = await artistByName(name).catch(() => null);
    if (!a || !a.id) continue;
    const pg = await artistPageCached(a.id, 5).catch(() => null);
    if (!pg) continue;
    for (const x of pg.similar || []) {
      const k = normName(x.name);
      if (s.sim.seen.has(k)) continue;
      s.sim.seen.add(k);
      level1.push(Object.assign({ depth: 1, from: pg.name || name }, x));
    }
  }
  if (!level1.length) throw new Error("YouTube Music ne propose pas d'artistes similaires pour cette ambiance");
  if (far) {
    // Similaires des similaires : on s'éloigne des artistes de départ.
    s.note = 'Exploration plus loin dans les artistes similaires…';
    render();
    const level2 = [];
    for (const a of shuffle(level1).slice(0, 6)) {
      if (!alive(s)) return;
      const pg = await artistPageCached(a.id, 5).catch(() => null);
      if (!pg) continue;
      for (const x of pg.similar || []) {
        const k = normName(x.name);
        if (s.sim.seen.has(k)) continue;
        s.sim.seen.add(k);
        level2.push(Object.assign({ depth: 2, from: pg.name || a.name }, x));
      }
    }
    s.sim.queue = shuffle(level2).concat(shuffle(level1));
  } else {
    s.sim.queue = shuffle(level1);
  }
  // Mix de ce titre : l'artiste de départ ouvre le bal avec ses autres titres.
  if (s.sel.seed && s.sel.seed.artist) {
    const a = await artistByName(s.sel.seed.artist).catch(() => null);
    // Avec Last.fm : les artistes proches selon ses auditeurs s'intercalent avec ceux de YouTube Music.
    if (lastfmOn()) {
      const r = await withTimeout(claude('lastfmsimilar', { artist: s.sel.seed.artist, limit: 25 }), 6000).catch((e) => { noteLastfmError(e); return null; });
      const extra = [];
      for (const x of ((r && r.artists) || []).slice(0, 10)) {
        if (!alive(s) || extra.length >= 6) break;
        const k = normName(x.name);
        if (s.sim.seen.has(k)) continue;
        const b = await withTimeout(artistByName(x.name), 4000).catch(() => null);
        if (!b || !b.id) continue;
        s.sim.seen.add(k);
        extra.push({ depth: 1, from: s.sel.seed.artist, id: b.id, name: b.name || x.name, lastfm: true });
      }
      if (!alive(s)) return;
      const rest = s.sim.queue.splice(0);
      while (extra.length || rest.length) {
        if (rest.length) s.sim.queue.push(rest.shift());
        if (extra.length) s.sim.queue.push(extra.shift());
      }
      dlog('similaires', 'artistes proches ajoutés par Last.fm', { depart: s.sel.seed.artist, noms: s.sim.queue.filter((q) => q.lastfm).map((q) => q.name) });
    }
    if (a && a.id) s.sim.queue.unshift({ depth: 0, from: '', id: a.id, name: a.name || s.sel.seed.artist });
  }
  const tgt = s.mix || s;
  tgt.pool = [];
  tgt.poolKeys = new Set();
  // 2.77.0 : dix artistes au départ, trois titres chacun (avant : huit, six titres) : plus d'artistes différents.
  await expandSimilar(s, 10);
  if (!alive(s)) return;
  if (!tgt.pool.length) throw new Error('aucun titre trouvé chez les artistes similaires');
}

const SKIP_VERSION = /\b(live|en concert|remix|karaok[ée]|sped up|slowed|nightcore)\b/i;
const SIM_SONGS = 3;
// Ajoute à la réserve les titres de quelques artistes similaires de plus.
async function expandSimilar(s, nArtists) {
  if (!s.sim || s.sim.busy) return 0;
  s.sim.busy = true;
  const tgt = s.mix || s;
  try {
    const fresh = [];
    const names = [];
    const auds = {};
    const later = [];
    let used = 0;
    const wantLive = /\blive\b|concert/i.test(s.sel.prompt || '');
    while (used < nArtists && s.sim.queue.length) {
      if (!alive(s)) return 0;
      // 2.77.8 : selon le curseur « Notoriété des titres » (avant : le premier de la file, tirée au hasard).
      const a = nextSimArtist(s);
      if (C.isBanned(bannedSet(), a.name)) continue;
      // 2.77.9 : une page qui ne répond pas (réseau) : l'artiste sera réessayé plus tard, deux fois au plus. Avant, une
      // coupure vidait toute la file des artistes à explorer.
      let lost = false;
      const pg = await artistPageCached(a.id, 8).catch(() => { lost = true; return null; });
      if (lost) {
        a.miss = (a.miss || 0) + 1;
        if (a.miss < 3) later.push(a);
        if (later.length >= 3) break;
      }
      if (!pg) continue;
      used++;
      const artistName = pg.name || a.name;
      names.push(artistName);
      const seen = simArtistSeen(s, a, pg);
      auds[artistName] = audText(seen.aud);
      // Les similaires de cet artiste nourrissent les explorations suivantes.
      for (const x of pg.similar || []) {
        const k = normName(x.name);
        if (s.sim.seen.has(k)) continue;
        s.sim.seen.add(k);
        s.sim.queue.push(Object.assign({ depth: (a.depth || 1) + 1, from: artistName }, x));
      }
      let kept = 0;
      for (const it of pg.songs || []) {
        if (kept >= SIM_SONGS) break;
        if (!wantLive && SKIP_VERSION.test(it.title || '')) continue;
        const t = trackFromItem(it, { style: C.onlyStyle(s.sel), sub: C.onlySub(s.sel), energy: s.sim.energy });
        if (!t.artist) { t.artist = artistName; t.key = C.keyOf(t.artist, t.title); }
        if (!t.key || !t.videoId || tgt.poolKeys.has(t.key) || s.usedKeys.has(t.key)) continue;
        if ((s.discover || s.mix) && likedIds.has(t.videoId)) continue;
        t.simFrom = a.from;
        t.aud = seen.aud;
        if (typeof seen.known === 'boolean') t.known = seen.known;
        tgt.poolKeys.add(t.key);
        fresh.push(t);
        kept++;
      }
    }
    s.sim.queue.push(...later);
    if (!fresh.length) return 0;
    const missing = fresh.filter((t) => !t.tagged);
    if (hasKey && missing.length) {
      s.note = 'L’IA classe ' + missing.length + ' titres découverts (style, énergie, époque)…';
      renderSoon();
      try { await classify(missing, (s.sel.prompt || '').trim()); } catch (e) { dlog('similaires', 'classement raté : ' + e.message); }
    }
    if (!alive(s)) return 0;
    tgt.pool.push(...fresh);
    tgt.levels = C.poolLevels(tgt.pool, s.sel, apartOk(s.sel));
    s.sim.done.push(...names);
    const added = addLearned(fresh.filter((t) => t.tagged));
    dlog('similaires', 'exploration', { artistes: names, auditeurs_par_mois: auds, notoriete: fameOf(s.sel) === null ? undefined : FAME_NAMES[fameOf(s.sel)], titres_connus: fresh.filter((t) => t.known).length, titres: fresh.length, classes: fresh.filter((t) => t.tagged).length, catalogue_perso: learned.length, nouveaux: added, en_attente: s.sim.queue.length });
    if (s.status === 'preparing') s.note = 'Préparation des titres…';
    return fresh.length;
  } finally {
    s.sim.busy = false;
  }
}

function knownArtists() {
  const count = new Map();
  for (const it of likes.items) {
    const a = it.a || '';
    if (a) count.set(a, (count.get(a) || 0) + 1);
  }
  return Array.from(count.entries()).sort((a, b) => b[1] - a[1]).slice(0, 40).map((x) => x[0]);
}
