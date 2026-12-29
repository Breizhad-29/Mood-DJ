// Mood DJ — panneau et moteur DJ (monde isolé de l’extension) : moteur de lecture : file d’attente, choix des titres, liste noire.
// Les fichiers mdj-*.js puis content.js sont chargés dans l’ordre du manifest et partagent la même portée :
// une fonction d’un fichier peut appeler celle d’un autre, mais le code exécuté au chargement ne doit
// utiliser que ce qui est défini dans les fichiers précédents (vérifié par tests/split.test.js).
'use strict';

// ======================================================== moteur
const styleText = (s) => C.styleText(s);
// 2.55 : la description est utilisée dès qu'elle est remplie (avec une clé d'IA), quelle que soit la source choisie,
// sauf en radio automatique. Sinon, personne ne la reprend : ni la musique, ni les animateurs, ni les libellés.
function promptUsed(s) {
  return !!(s && !isAuto(s) && s.prompt && String(s.prompt).trim() && hasKey);
}
// 2.77.5 (Luc, 24 décembre : « chansons de Noël » pour une soirée cosy, et du rock et de la country de Noël au milieu ; les
// styles joués avant étaient restés choisis au panneau et partaient avec la description) : la description compte seule,
// sauf si l'auditeur allume « Diriger avec mes réglages ». Les réglages du panneau sont alors en pause : l'émission ne
// les voit plus nulle part (titres, courbe, ton, fond sonore), et sel.panel les garde pour l'onglet Ambiance,
// l'historique et « Annuler ». Le moment et l'énergie sont ceux que l'IA lit dans la description (s.focus).
const PANEL_KEYS = ['style', 'sub', 'moment', 'energy', 'mood', 'era', 'curve'];
const promptAlone = (s) => promptUsed(s) && !s.promptPlus;
function aloneSel(snap, focus) {
  if (!promptAlone(snap)) return snap;
  const raw = panelSel(snap);
  const panel = {};
  for (const k of PANEL_KEYS) panel[k] = raw[k] === undefined ? DEFAULT_SEL[k] : raw[k];
  const f = focus || {};
  const mo = C.MOMENTS.find((m) => m.id === f.moment);
  return Object.assign({}, snap, { style: 'all', sub: 'all', mood: null, era: 'all', curve: null, panel,
    moment: mo ? mo.id : DEFAULT_SEL.moment, energy: f.energy || (mo ? mo.energy : DEFAULT_SEL.energy) });
}
// Les réglages tels que l'auditeur les a choisis au panneau.
function panelSel(s) {
  if (!s || !s.panel) return s;
  const o = Object.assign({}, s, s.panel);
  delete o.panel;
  return o;
}
// L'IA ne répond pas : la description ne sert plus à choisir les titres, les réglages du panneau reprennent.
function panelBack(s) {
  if (!s.sel.panel) return;
  s.sel = panelSel(s.sel);
  s.loop = C.momentById(s.sel.moment).loop;
  setSpan(s, C.cycleMinutes(s.sel));
}
// Le moment est-il connu ? Pas quand la description compte seule et n'en évoque aucun.
const momentKnown = (s) => !s.sel.panel || !!(s.focus && s.focus.moment);
// 2.69 : les styles à part (musique asiatique, musiques du monde) que la description, ou la consigne de la radio
// automatique, demande en toutes lettres : ils passent même s'ils ne sont pas choisis au panneau.
function apartOk(snap) {
  const txt = (promptUsed(snap) ? snap.prompt : '') + ' ' + (snap && isAuto(snap) ? autoConsigne(snap) || '' : '');
  return C.apartAsked(txt);
}
// Les styles à part que ni le panneau ni la description ne demandent : l'IA qui choisit des titres les reçoit.
const apartOff = (snap) => C.APART_STYLES.filter((id) => !C.styleList(snap && snap.style).includes(id) && !apartOk(snap).includes(id));
// 2.56 : une radio automatique avec sa consigne : « Radio rock · soirée · « que des groupes bretons » ».
const consigneTail = (s) => { const c = autoConsigne(s); return c ? ' · « ' + c + ' »' : ''; };
function plainLabel(s) {
  if (isAuto(s)) return autoLabel(s) + ' · ' + C.momentById(s.moment).label.toLowerCase() + consigneTail(s);
  if (promptUsed(s)) return s.prompt.trim();
  return styleText(s) + ' · ' + C.momentById(s.moment).label.toLowerCase();
}
function selLabel(s) {
  if (s.seed && s.seed.artist && s.source === 'similar') return 'Dans l’esprit de ' + s.seed.artist + (s.seed.title ? ' – ' + s.seed.title : '');
  return promptUsed(s) ? '« ' + s.prompt.trim() + ' »' : plainLabel(s);
}
// Ambiance dite en anglais par les phrases toutes faites (styles et moment traduits par le dictionnaire).
function ambianceEn(s) {
  if (isAuto(s)) { const mo = C.momentById(s.moment); const c = autoConsigne(s); return autoLabelEn(s) + (mo ? ' · ' + tr(mo.label, true).toLowerCase() : '') + (c ? ' · “' + c + '”' : ''); }
  if (promptUsed(s)) return s.prompt.trim();
  const en = (x) => tr(x, true);
  const names = C.styleList(s.style).map((id) => { const st = C.styleById(id); return st ? en(st.label) : id; });
  const styles = !names.length ? 'all styles' : names.length > 1 ? names.slice(0, -1).join(', ') + ' and ' + names[names.length - 1] : names[0];
  const m = C.momentById(s.moment);
  return styles + (m ? ' · ' + en(m.label).toLowerCase() : '');
}
const moodLabel = (id) => (C.MOODS.find((m) => m[0] === id) || [])[1] || '';
const eraLabel = (id) => C.eraText(id);

// D'où viennent les titres d'une ambiance : description (Claude), radio automatique, similaires, J'aime, nouveautés,
// ou le catalogue intégré.
function sourceOf(snap) {
  if (snap.source === 'auto') return hasKey ? 'auto' : 'catalog';
  // 2.53 : avec une description, l'époque « Actuel » n'impose plus les nouveautés ; 2.55 : Mes J'aime et Similaires
  // non plus. La description a le dernier mot.
  if (promptUsed(snap)) return 'claude';
  if (snap.source === 'similar') return 'similar';
  if (snap.source === 'likes') return 'likes';
  if (snap.era === 'actuel') return 'live';
  return 'catalog';
}
function newSession(snap, opts) {
  snap = aloneSel(snap);
  const mo = C.momentById(snap.moment);
  const source = sourceOf(snap);
  const s = {
    id: uid(), startedAt: Date.now(), mode: snap.mode, source, discover: snap.source === 'discover', sel: snap, focus: null,
    label: selLabel(snap), levels: C.catalogLevels(CATALOG, snap, apartOk(snap)),
    pool: [], poolKeys: new Set(), poolExhausted: false, fetchingPool: false,
    usedKeys: new Set(), failedKeys: new Set(Object.keys(learn.disliked || {})),
    queue: [], played: [], current: null, playedSec: 0,
    status: 'preparing', note: 'Préparation des titres…', transitions: 0,
    timer: { kind: 'off', endAt: 0 }, timerFading: false, lastUserNextAt: 0,
    saveOnly: !!opts.saveOnly, span: C.cycleMinutes(snap), loop: mo.loop, spanOffset: 0, targetSec: 0, endAt: 0,
    announceNext: true, filling: false, fillPromise: null, advancing: false, ending: false,
    expecting: null, lastRemaining: null, silentSince: 0,
    show: opts.show || null
  };
  if (s.source === 'auto') s.auto = autoState(s);
  // Mix de ce titre : le titre de départ ne revient pas tout de suite.
  if (snap.seed && snap.seed.artist) s.usedKeys.add(C.keyOf(snap.seed.artist, snap.seed.title || ''));
  if (s.mode === 'fixe') {
    const min = snap.duration === 'until' ? C.minutesUntil(snap.until) : (Number(snap.duration) || 90);
    s.targetSec = min * 60;
    if (snap.duration === 'until') s.endAt = Date.now() + min * 60000;
  }
  // L'onglet Ambiance montre l'ambiance de l'émission lancée (grille, mix de ce titre…) : sinon il
  // afficherait des « modifications en attente » qui n'en sont pas.
  if (!opts.saveOnly) revertSelToSession(s);
  return s;
}

const sumDur = (list) => list.reduce((a, t) => a + (t && t.duration ? t.duration : 0), 0);
function plannedTotal(s) {
  return s.playedSec + (s.current ? (s.current.duration || 0) : 0) + sumDur(s.queue);
}
function contentTime(s) {
  const cur = s.current;
  const t = cur && ps.videoId === cur.videoId ? (ps.time || 0) : 0;
  return s.playedSec + t;
}
function posFromSec(s, sec) {
  if (s.mode === 'fixe') return C.clamp(s.targetSec ? sec / s.targetSec : 0, 0, 1);
  const x = Math.max(0, sec - (s.spanOffset || 0)) / (Math.max(5, s.span) * 60);
  return s.loop ? x - Math.floor(x) : Math.min(1, x);
}

// Change la durée du cycle sans faire sauter la courbe : on garde la position actuelle.
function setSpan(s, minutes) {
  const now = contentTime(s);
  const p = posFromSec(s, now);
  s.span = Math.max(5, Number(minutes) || 60);
  s.spanOffset = now - p * s.span * 60;
}

function recentSet() {
  return new Set(learn.recent || []);
}
// 2.78.1 (journal de Luc du 29 décembre, 21 h 18 : Blood Upon the Snow à 19 h 54, puis à 21 h 17) : un titre est noté dès
// qu'on l'entend (onTrackStarted). Avant, il ne l'était qu'à sa fin : la page rechargée ou fermée pendant un titre, il
// était oublié et pouvait revenir le jour même. Noté une seule fois par passage : la fin du titre ne le recompte pas.
function remember(t) {
  if (!t || !t.key) return;
  if (t.notedAt && t.notedAt >= (t.playAt || 0)) return;
  learn.recent = (learn.recent || []).filter((k) => k !== t.key);
  learn.recent.push(t.key);
  if (learn.recent.length > 250) learn.recent = learn.recent.slice(-250);
  // Écoutes datées (60 jours) pour les clins d'œil de l'animateur.
  const now = Date.now();
  t.notedAt = now;
  heardCache.set = null;
  const plays = learn.plays || (learn.plays = {});
  const add = (k, max) => { plays[k] = (plays[k] || []).filter((x) => now - x < 60 * 86400000).concat([now]).slice(-max); };
  add(t.key, 20);
  if (t.artist) add('a:' + C.artistKey(t.artist), 60);
  const keys = Object.keys(plays);
  if (keys.length > 1500) {
    keys.sort((a, b) => plays[a][plays[a].length - 1] - plays[b][plays[b].length - 1]);
    for (const k of keys.slice(0, keys.length - 1200)) delete plays[k];
  }
  saveLearn();
}

// Artistes déjà passés dans la dernière heure (titres prévus compris) : un artiste découvert par les similaires n'est
// pas reprogrammé avant qu'un autre ait eu sa chance. 2.77.0 (journal de Luc du 16 décembre : Big Earl et Holy Moly
// trois fois chacun en deux heures, cinq autres artistes deux fois, sur 27 titres) : une fois par heure, au lieu de deux.
const SIM_CAP = 1;
function cappedArtists(s) {
  const now = Date.now();
  const count = new Map();
  const recent = s.played.filter((t) => !t.playAt || now - t.playAt < 3600e3).concat(s.current ? [s.current] : [], s.queue);
  for (const t of recent) { const ak = C.artistKey(t.artist); count.set(ak, (count.get(ak) || 0) + 1); }
  return new Set([...count.entries()].filter((e) => e[1] >= SIM_CAP).map((e) => e[0]));
}
// Nombre d'artistes encore disponibles (titres non joués, artiste pas au plafond) dans une réserve de similaires.
function simArtistsLeft(s, levels) {
  const capped = cappedArtists(s);
  const left = new Set();
  for (const pool of levels || []) for (const t of pool) {
    if (s.usedKeys.has(t.key) || s.failedKeys.has(t.key)) continue;
    const ak = C.artistKey(t.artist);
    if (!capped.has(ak)) left.add(ak);
  }
  return left.size;
}
// Relance l'exploration quand la réserve n'offre plus assez d'artistes différents (au plus toutes les 3 min).
// 2.77.0 : dès qu'il en reste moins de 8 (avant : 6).
const SIM_MIN_LEFT = 8;
function needSimDiversity(s, levels) {
  if (!s.sim || !s.sim.queue.length || Date.now() - (s.sim.divAt || 0) < 180000) return false;
  if (simArtistsLeft(s, levels) >= SIM_MIN_LEFT) return false;
  s.sim.divAt = Date.now();
  dlog('similaires', "peu d'artistes différents en réserve : nouvelle exploration", { disponibles: simArtistsLeft(s, levels), en_attente: s.sim.queue.length });
  return true;
}

const ARTIST_WINDOW = 15;
function pickCtx(s, target) {
  const seq = s.played.concat(s.current ? [s.current] : [], s.queue);
  // Distance (en titres) depuis le dernier passage de chaque artiste : on évite de le reprogrammer trop tôt.
  // 2.77.0 : sur les 15 derniers titres (environ une heure), au lieu de 10.
  const artistDist = {};
  for (let i = seq.length - 1, d = 1; i >= 0 && d <= ARTIST_WINDOW; i--, d++) {
    const ak = C.artistKey(seq[i].artist);
    if (!(ak in artistDist)) artistDist[ak] = d;
  }
  return {
    target, used: s.usedKeys, failed: s.failedKeys, artistDist, banned: bannedSet(), heard: heardFilter(s), sameSong: sameSongFilter(s),
    lastArtists: seq.slice(-3).map((t) => C.artistKey(t.artist)),
    skips: learn.skips, recent: recentSet(), sel: s.sel, apartOk: apartOk(s.sel),
    excluded: s.discover ? discoverExcluded() : null,
    focus: focusSet(s),
    // 2.67.0 : plusieurs styles choisis : glissement de l'un à l'autre (C.styleFlow, C.flowCost). 2.70.0 : aussi avec
    // « Tous les styles », vers les styles voisins.
    flow: C.styleFlow(seq, s.sel),
    // 2.70.0 : un invité en studio : la musique de sa visite (guestStyles) ; les « Je n'aime pas » sous un autre nom.
    guestStyles: guestStyles(s), disliked: dislikedSet(),
    // 2.77.8 : le curseur « Notoriété des titres ».
    fame: fameCtx(s, seq)
  };
}
// 2.70.0 : les « Je n'aime pas » sous leur clé large (C.looseKey) : le même titre sous un autre nom (« – Remastered »,
// « (Live) », un featuring de plus) ne revient pas non plus. Refait quand la liste change (dislikedCache = null).
let dislikedCache = null;
function dislikedSet() {
  const all = learn.disliked || {};
  const n = Object.keys(all).length;
  if (!dislikedCache || dislikedCache.n !== n) {
    const keyOf = (label) => { const l = String(label || ''); const i = l.indexOf(' — '); return i < 0 ? '' : C.looseKey(l.slice(0, i), l.slice(i + 3)); };
    dislikedCache = { n, set: new Set(Object.values(all).map(keyOf).filter((k) => k && !k.endsWith('|'))) };
  }
  return dislikedCache.set;
}
const isDislikedTrack = (t) => !!t && (Object.prototype.hasOwnProperty.call(learn.disliked || {}, t.key) || dislikedSet().has(C.looseKey(t.artist, t.title)));

// 2.53 : artistes imposés par la description (« spécial ZZ Top et AC/DC »), d'après la lecture de l'IA.
// Ils échappent à l'espacement entre artistes, aux zaps passés et au filtre de Découverte.
function focusSet(s) {
  const a = s && s.focus && Array.isArray(s.focus.artists) ? s.focus.artists : [];
  if (!a.length) return null;
  if (!s.focusKeys || s.focusKeys.src !== s.focus) s.focusKeys = { src: s.focus, set: new Set(a.map((x) => C.artistKey(x))) };
  return s.focusKeys.set;
}
// Une émission consacrée à ces seuls artistes (pas « et ce genre de groupes »).
const focusClosed = (s) => !!(focusSet(s) && !s.focus.open);

// ---------------------------------------------------------- liste noire
// Artistes à ne plus jamais passer (learn.banned : clé → nom affiché). Vaut pour toutes les sources.
let bannedCache = null;
function bannedSet() {
  if (!bannedCache) bannedCache = new Set(Object.keys(learn.banned || {}));
  return bannedCache;
}
function banArtist(name) {
  const n = String(name || '').trim();
  if (!n) return;
  learn.banned = learn.banned || {};
  learn.banned[C.artistKey(n)] = n;
  bannedCache = null;
  saveLearn();
  dlog('session', 'artiste en liste noire', { artiste: n });
  const s = session;
  let skipNow = false;
  if (s) {
    const before = s.queue.length;
    s.queue = s.queue.filter((t) => !C.isBanned(bannedSet(), t.artist));
    if (s.pool) s.pool = s.pool.filter((t) => !C.isBanned(bannedSet(), t.artist));
    if (s.queue.length < before && s.status === 'playing') ensureQueue();
    skipNow = !!(s.current && s.status === 'playing' && C.isBanned(bannedSet(), s.current.artist));
  }
  toast(rawText(n + tr(' est en liste noire : plus aucun de ses titres ne passera.')), { label: 'Annuler', fn: () => unbanArtist(C.artistKey(n)) }, 8000);
  if (skipNow) skip();
  render();
}
function unbanArtist(key) {
  if (!learn.banned || !learn.banned[key]) return;
  const n = learn.banned[key];
  delete learn.banned[key];
  bannedCache = null;
  saveLearn();
  toast(rawText(n + tr(' peut de nouveau passer.')), null, 3000);
  render();
}

function discoverExcluded() {
  const ex = new Set(likedKeys);
  for (const id of likedIds) ex.add(id);
  for (const k of learn.recent || []) ex.add(k);
  return ex;
}

// 2.77.4 (Luc, 17 décembre : Working on the Highway à 16 h 30 puis à 19 h 20, Malt Liquor à 16 h 41 puis à 18 h 31,
// dans deux émissions) : un titre entendu dans les dernières 24 heures, quelle que soit l'émission ou la source, ne
// revient pas. D'après les écoutes datées (learn.plays) ; aussi sous un autre nom (« (2001 Remaster) », « & The
// Strangers »). Pas pour une émission consacrée à quelques artistes (focusClosed) ; les dédicaces et les demandes de
// l'auditeur ne passent pas par là. S'il ne reste rien d'autre, C.pickTrack reprend sans ce filtre.
const TRACK_HEARD_MS = 24 * 3600e3;
const HEARD_TAIL = /\s(?:\d{4}\s)?(?:digital(?:ly)?\s)?remaster(?:ed)?(?:\s\d{4})?(?:\sversion)?$|\s(?:single|album|radio)\s(?:version|edit)$|\s(?:mono|stereo)$/;
function heardKey(key) {
  const i = String(key || '').indexOf('|');
  if (i < 0) return '';
  const a = key.slice(0, i).split(/\s(?:and|feat|ft|with|x|et)\s/)[0].trim();
  return '~' + a + '|' + key.slice(i + 1).replace(HEARD_TAIL, '').trim();
}
let heardCache = { at: 0, set: null };
function heardRecently(now) {
  const t = now || Date.now();
  if (heardCache.set && t >= heardCache.at && t - heardCache.at < 30000) return heardCache.set;
  const out = new Set();
  const plays = learn.plays || {};
  for (const k of Object.keys(plays)) {
    if (k.startsWith('a:') || !Array.isArray(plays[k])) continue;
    if (!plays[k].some((x) => t - x < TRACK_HEARD_MS && t - x > -60000)) continue;
    out.add(k);
    out.add(heardKey(k));
  }
  heardCache = { at: t, set: out };
  return out;
}
function heardIn(set, t) {
  if (!set || !t || !t.artist) return false;
  const k = C.keyOf(t.artist, t.title);
  return set.has(t.key || k) || set.has(k) || set.has(heardKey(k));
}
// Le filtre de cette émission : une fonction pour C.pickTrack, ou null (émission consacrée à quelques artistes).
function heardFilter(s) {
  if (focusClosed(s)) return null;
  const set = heardRecently();
  return set.size ? (t) => heardIn(set, t) : null;
}
// 2.77.5 (journal du 24 décembre : Run Rudolph Run par Miranda Lambert, puis par Keith Urban) : une chanson déjà passée ou
// prévue dans l'émission ne revient pas, même par un autre artiste. Pas en musique classique ni de film (« Nocturne »,
// « Main Theme » : un même nom, d'autres œuvres), ni quand la description demande plusieurs versions d'une chanson
// (s.covers) ; les dédicaces et les demandes de l'auditeur ne passent pas par là.
const songOf = (t) => (!t || t.style === 'classique' || t.style === 'bo' ? '' : C.songKey(t.title));
function sameSongFilter(s) {
  if (!s || s.covers) return null;
  const r = (s.guest && s.guest.reco) || {};
  const set = new Set((s.played || []).concat(s.current ? [s.current] : [], s.queue || [], r.prop || [], r.contre || [], r.sel || []).map(songOf).filter(Boolean));
  return set.size ? (t) => set.has(songOf(t)) : null;
}
// Les titres proposés par l'IA, sans une chanson déjà passée ni deux fois la même. Trois versions d'une chanson dans la
// liste : c'est ce que la description demande, le filtre se coupe pour l'émission.
function songsOnce(s, list) {
  const n = {};
  for (const t of list) { const k = songOf(t); if (k) n[k] = (n[k] || 0) + 1; }
  if (!s.covers && Object.values(n).some((x) => x >= 3)) { s.covers = true; dlog('piste', 'plusieurs versions d’une même chanson demandées : elles passent toutes'); }
  if (s.covers) return list;
  const onAir = sameSongFilter(s);
  const seen = new Set((s.pool || []).map(songOf));
  const out = [];
  const cut = [];
  for (const t of list) {
    const k = songOf(t);
    if (k && (seen.has(k) || (onAir && onAir(t)))) { cut.push(t.artist + ' – ' + t.title); continue; }
    if (k) seen.add(k);
    out.push(t);
  }
  if (cut.length) dlog('piste', 'même chanson déjà passée ou prévue, écartée', { titres: cut.slice(0, 8).join(' ; ') });
  return out;
}
// Les titres entendus dans les 24 h, en toutes lettres (historique des émissions), pour les demandes à l'IA.
function heardNames(s, max) {
  const now = Date.now();
  const out = [];
  for (const e of showHistory || []) {
    if (!e || (s && e.id === s.id) || now - (e.end || e.at || 0) > TRACK_HEARD_MS) continue;
    for (const t of (e.tracks || []).slice().reverse()) {
      if (!t || !t.a || !t.t || now - (t.at || e.at || 0) > TRACK_HEARD_MS) continue;
      const line = t.a + ' – ' + t.t;
      if (!out.includes(line)) out.push(line);
    }
  }
  return out.slice(0, max || 40);
}

function availablePool(s) {
  return s.pool.filter((t) => !s.usedKeys.has(t.key) && !s.failedKeys.has(t.key)).length;
}

// 2.72.0 (Luc, 14 décembre ; journal du 12 décembre : 54 titres de Pierre Bachelet proposés par l'IA, introuvables sur
// YouTube Music, beaucoup inventés) : une émission consacrée à quelques artistes prend leurs vrais titres sur leur page
// YouTube Music, du plus écouté au moins écouté. L'IA choisit parmi eux ; un titre qui n'y est pas est écarté. Des
// titres « méconnus » demandés : les plus écoutés de chaque artiste sont retirés de la liste.
const DISCO_MAX_ARTISTS = 4;
const DISCO_SONGS = 50;
const DISCO_TOP_SKIP = 10;
const discoTitleKey = (title) => C.looseKey('', title);
async function focusDiscography(s) {
  if (!focusClosed(s) || s.focus.artists.length > DISCO_MAX_ARTISTS) return null;
  const sig = s.focus.artists.join('|') + (s.focus.rare ? '|rare' : '');
  if (s.disco && s.disco.sig === sig) return s.disco.list.length ? s.disco : null;
  const list = [];
  const byKey = new Map();
  const byTitle = new Map();
  for (const name of s.focus.artists) {
    let page = null;
    try {
      const a = await withTimeout(artistByName(name), 6000);
      page = a && a.id ? await withTimeout(artistPageCached(a.id, DISCO_SONGS), 12000) : null;
    } catch (e) { page = null; }
    const songs = page && Array.isArray(page.songs) ? page.songs : [];
    if (!songs.length) { dlog('piste', 'discographie introuvable sur YouTube Music', { artiste: name }); continue; }
    const skip = s.focus.rare && songs.length > DISCO_TOP_SKIP + 5 ? DISCO_TOP_SKIP : 0;
    let n = 0;
    songs.slice(skip).forEach((x, i) => {
      const artist = String((x.artists && x.artists[0]) || page.name || name).trim();
      const title = String(x.title || '').trim();
      const k = C.looseKey(artist, title);
      if (!title || !x.videoId || byKey.has(k)) return;
      const one = { artist, title, videoId: x.videoId, duration: x.duration || 0, type: x.type || '', rank: skip + i };
      byKey.set(k, one);
      if (!byTitle.has(discoTitleKey(title))) byTitle.set(discoTitleKey(title), one);
      list.push(one);
      n++;
    });
    dlog('piste', 'discographie réelle', { artiste: page.name || name, titres: n, sans_les_plus_connus: skip ? 'oui (' + skip + ' retirés)' : 'non' });
  }
  s.disco = { sig, list, byKey, byTitle };
  return list.length ? s.disco : null;
}
// Un titre de l'IA retrouvé dans la discographie (même artiste et même titre, ou le même titre seulement).
function discoFind(disco, t) {
  return disco.byKey.get(C.looseKey(t.artist, t.title)) || disco.byTitle.get(discoTitleKey(t.title)) || null;
}

async function fetchClaudePool(s, count) {
  if (s.fetchingPool) return;
  s.fetchingPool = true;
  try {
    const seq = s.played.concat(s.current ? [s.current] : [], s.queue, s.pool);
    // 2.77.4 : et les titres entendus dans les 24 h, dans les émissions d'avant.
    const exclude = seq.map((t) => t.artist + ' – ' + t.title).slice(-120).concat(focusClosed(s) ? [] : heardNames(s, 40));
    const fs = focusSet(s);
    let disco = await focusDiscography(s);
    const avoidArtists = Object.keys(learn.skips || {})
      .filter((k) => learn.skips[k] >= 2 && !(fs && fs.has(k)))
      .map((k) => (learn.skipNames && learn.skipNames[k]) || k)
      .slice(0, 15);
    s.poolFame = fameNow(s);
    const res = await claude('tracks', {
      prompt: (s.sel.prompt || '').trim(),
      styleHint: C.styleList(s.sel.style).length ? styleText(s.sel) : '',
      // 2.67.0 : plusieurs styles : l'IA dit lequel chaque titre représente, pour le glissement de l'un à l'autre.
      styleChoices: C.styleList(s.sel.style).length >= 2 ? C.styleList(s.sel.style).map((id) => ({ id, label: (C.styleById(id) || {}).label || id })) : [],
      // 2.77.5 : description seule : aucun réglage du panneau ne part avec elle.
      alone: !!s.sel.panel,
      moment: s.sel.panel ? '' : C.momentById(s.sel.moment).label,
      energy: s.sel.panel ? 0 : s.sel.energy,
      mood: moodLabel(s.sel.mood),
      era: s.sel.era && s.sel.era !== 'all' ? eraLabel(s.sel.era) : '',
      instrumental: s.sel.moment === 'concentration' || s.sel.moment === 'meditation',
      count, exclude, avoidArtists, bannedArtists: Object.values(learn.banned || {}).slice(0, 60), apartOff: apartOff(s.sel),
      discover: !!s.discover, fame: fameNow(s),
      knownArtists: s.discover ? knownArtists().filter((a) => !(fs && C.artistIn(fs, a))) : [],
      focus: s.focus ? { artists: s.focus.artists, open: s.focus.open, style: s.focus.style, era: s.focus.era, sum: s.focus.sum, rare: !!s.focus.rare, energy: s.focus.energy || 0, moment: s.focus.moment || '' } : null,
      // 2.72.0 : les vrais titres des artistes de l'émission, à choisir parmi eux.
      available: disco ? disco.list.filter((x) => !s.usedKeys.has(C.keyOf(x.artist, x.title)) && !s.poolKeys.has(C.keyOf(x.artist, x.title))).slice(0, 160).map((x) => x.artist + ' – ' + x.title) : [],
      rare: !!(s.focus && s.focus.rare)
    });
    // 2.53 : la réponse porte les titres et la lecture de la description (avant : la liste seule).
    const list = Array.isArray(res) ? res : (res && res.tracks) || [];
    if (alive(s) && !s.focus && res && res.focus) {
      s.focus = res.focus;
      dlog('session', 'description comprise', { compris: res.focus.sum, artistes_imposes: res.focus.artists, autres_artistes: res.focus.artists.length ? (res.focus.open ? 'proches acceptés' : 'aucun') : '', style: res.focus.style, epoque: res.focus.era, energie: res.focus.energy || '', moment: res.focus.moment || '', reglages: s.sel.panel ? 'en pause' : 'ajoutés' });
      // 2.77.5 : description seule : la courbe, le ton et le fond sonore suivent le moment et l'énergie qu'elle évoque.
      if (s.sel.panel) {
        s.sel = aloneSel(s.sel, s.focus);
        s.loop = C.momentById(s.sel.moment).loop;
        setSpan(s, C.cycleMinutes(s.sel));
      }
      render();
      // 2.72.0 : la description lue à l'instant consacre l'émission à quelques artistes : ce premier lot passe aussi
      // par leur discographie.
      if (!disco) disco = await focusDiscography(s);
    }
    const dropped = [];
    const hf = heardFilter(s);
    const heardOut = [];
    let kept = 0;
    for (const t0 of songsOnce(s, list)) {
      const found = disco ? discoFind(disco, t0) : null;
      if (disco && !found) { dropped.push(t0.artist + ' – ' + t0.title); continue; }
      const t = found ? Object.assign({}, t0, { artist: found.artist, title: found.title }) : t0;
      const key = C.keyOf(t.artist, t.title);
      if (s.poolKeys.has(key) || s.usedKeys.has(key) || C.isBanned(bannedSet(), t.artist)) continue;
      if (hf && hf(t)) { heardOut.push(t.artist + ' – ' + t.title); continue; }
      // 2.69 : un titre asiatique que ni le panneau ni la description ne demandent est écarté.
      // 2.70.2 : l'humeur donnée par l'IA est gardée (avant, effacée), pour le ton des animateurs.
      const one = markApart({ artist: t.artist, title: t.title, energy: t.energy, year: t.year, flags: t.flags || '', style: t.style || '', sub: '', key });
      // 2.77.8 : l'IA dit si le titre est très connu.
      if (typeof t.known === 'boolean') one.known = t.known;
      if (found) Object.assign(one, { videoId: found.videoId, duration: found.duration, type: found.type });
      s.poolKeys.add(key);
      if (C.apartOut(one, s.sel, apartOk(s.sel))) { dlog('piste', 'titre de l’IA écarté : style à part non demandé', { titre: t.artist + ' – ' + t.title, style: one.style }); continue; }
      s.pool.push(one);
      kept++;
    }
    if (heardOut.length) dlog('piste', 'titres de l’IA déjà entendus dans les 24 h, écartés', { nombre: heardOut.length, titres: heardOut.slice(0, 8).join(' ; ') });
    if (dropped.length) dlog('piste', 'titres de l’IA absents de la discographie, écartés', { nombre: dropped.length, titres: dropped.slice(0, 12).join(' ; ') });
    // Trop peu de titres retenus : la discographie complète la réserve elle-même, dans son ordre (énergie moyenne).
    if (disco && kept < Math.min(5, count)) {
      let added = 0;
      for (const x of disco.list) {
        if (added >= count - kept) break;
        const key = C.keyOf(x.artist, x.title);
        if (s.poolKeys.has(key) || s.usedKeys.has(key) || C.isBanned(bannedSet(), x.artist)) continue;
        s.poolKeys.add(key);
        s.pool.push(markApart({ artist: x.artist, title: x.title, energy: 3, year: 0, flags: '', style: '', sub: '', key, videoId: x.videoId, duration: x.duration, type: x.type }));
        added++;
      }
      if (added) dlog('piste', 'réserve complétée avec la discographie', { titres: added });
    }
  } finally {
    s.fetchingPool = false;
  }
}

// Mélange « Mes J'aime » : 1 titre de tes J'aime, puis 1, 2 ou 3 titres d'artistes similaires.
function pickMix(s, target) {
  const m = s.mix;
  const wantSim = m.n % (m.ratio + 1) !== 0;
  const fromSim = () => (m.levels && m.levels.length
    ? C.pickTrack(m.levels, Object.assign(pickCtx(s, target), { capped: cappedArtists(s), songStrict: true })) || C.pickTrack(m.levels, pickCtx(s, target)) : null);
  const fromLikes = () => C.pickTrack(s.levels, pickCtx(s, target));
  const t = wantSim ? (fromSim() || fromLikes()) : (fromLikes() || fromSim());
  if (t) m.n++;
  return t;
}
function availableMix(s) {
  return s.mix ? s.mix.pool.filter((t) => !s.usedKeys.has(t.key) && !s.failedKeys.has(t.key)).length : 0;
}

// 2.77.4 : un titre entendu dans les 24 h, repris faute d'autre, est noté au journal (une fois par émission).
function pickFor(s, target) {
  const t = pickForSource(s, target);
  if (t && !s.heardNoted) {
    const hf = heardFilter(s);
    if (hf && hf(t)) {
      s.heardNoted = true;
      dlog('piste', 'titre déjà entendu dans les 24 h, repris faute d’autre', { titre: t.artist + ' – ' + t.title });
    }
  }
  return t;
}
function pickForSource(s, target) {
  // Radio automatique : l'ordre est celui voulu par l'IA, pas un tirage selon la courbe d'énergie.
  // 2.70.0 : sans les « Je n'aime pas » ; pendant la visite d'un invité, un titre de son style passe devant.
  if (s.source === 'auto') {
    const w0 = autoWaiting(s).filter((t) => !C.isBanned(bannedSet(), t.artist) && !isDislikedTrack(t));
    // 2.77.4 : pas un titre entendu dans les 24 h, s'il en reste d'autres.
    const hf = heardFilter(s);
    // 2.77.5 : ni une chanson déjà passée dans l'émission.
    const ss = sameSongFilter(s);
    const once = ss ? w0.filter((t) => !ss(t)) : w0;
    const fresh = hf ? once.filter((t) => !hf(t)) : once;
    const w = fresh.length ? fresh : once.length ? once : w0;
    const gs = guestStyles(s);
    return (gs && w.find((t) => gs.has(t.style))) || w[0] || null;
  }
  if (s.source === 'claude') return C.pickTrack([s.pool], pickCtx(s, target));
  if (s.mix) {
    const m = pickMix(s, target);
    if (m) return m;
  }
  let t = s.source === 'similar' ? C.pickTrack(s.levels, Object.assign(pickCtx(s, target), { capped: cappedArtists(s), songStrict: true })) : null;
  if (!t) t = C.pickTrack(s.levels, pickCtx(s, target));
  if (!t && s.source !== 'catalog' && s.discover) return null;
  if (!t) {
    // Catalogue épuisé pour cette ambiance : on autorise les reprises sauf les 15 derniers titres.
    const seq = s.played.concat(s.current ? [s.current] : [], s.queue);
    s.usedKeys = new Set(seq.slice(-15).map((x) => x.key));
    t = C.pickTrack(s.levels, pickCtx(s, target));
  }
  return t;
}

// 2.67.0 : un glissement d'un style à l'autre, noté au journal (combien de titres le style d'avant a duré).
function noteStyleShift(s, t) {
  const f = C.styleFlow(s.played.concat(s.current ? [s.current] : [], s.queue), s.sel);
  if (!f || !f.last || !t.style || !f.styles.includes(t.style) || t.style === f.last) return;
  const name = (id) => (C.styleById(id) || {}).label || id;
  dlog('piste', 'glissement de style', { de: name(f.last), vers: name(t.style), apres: f.run + ' titres', titre: t.artist + ' – ' + t.title });
}

// Sélection fixe : la durée est une cible, pas un compte à la seconde. On ajoute un titre tant
// qu'il manque plus de 2 min : la sélection finit donc un peu avant ou un peu après la cible,
// toujours à la fin d'un titre.
const FIXE_SLACK = 120;
function needMore(s) {
  // 2.55.3 : « Terminer l'émission » demandé : plus aucun titre n'est ajouté.
  if (s.finishAsked) return false;
  if (s.mode === 'fixe') return !s.finishing && plannedTotal(s) < s.targetSec - FIXE_SLACK;
  return s.queue.length < LOOKAHEAD;
}

// 2.77.9 : une coupure Internet. Avant, chaque recherche ratée rayait son titre pour toute l'émission (26 par passage), et
// une émission décrite en toutes lettres repassait au catalogue intégré. Maintenant : quatre nouveaux essais, de plus en
// plus espacés, puis un toutes les 30 secondes.
const NET_WAITS = [2000, 5000, 10000, 20000];
const NET_LATER_MS = 30000;
const NET_GIVE_UP_MS = 5 * 60000;
const netError = (e) => navigator.onLine === false || /failed to fetch|networkerror|load failed/i.test(String((e && e.message) || ''));
// L'IA est injoignable : une vraie coupure (on attend) ou elle seule (le catalogue intégré prend le relais, comme avant) ?
async function aiLost(s, e) {
  if (!netError(e)) return false;
  if (navigator.onLine === false || (s.netFails || 0) < NET_WAITS.length) return true;
  return !(await call('search', 'radio', true).then(() => true, () => false));
}
async function netPause(s, what) {
  s.netFails = (s.netFails || 0) + 1;
  if (s.netFails === 1) dlog('piste', 'pas de réponse (' + what + ') : nouvel essai, aucun titre rayé');
  if (s.netFails <= NET_WAITS.length) {
    await sleep(NET_WAITS[s.netFails - 1]);
    return alive(s) && s.status !== 'ended';
  }
  if (!s.saveOnly && !s.netTimer) {
    s.netTimer = setTimeout(() => {
      s.netTimer = 0;
      if (session === s && (s.status === 'playing' || s.status === 'suspended')) ensureQueue();
    }, NET_LATER_MS);
  }
  return false;
}
function netBack(s) {
  if (s.netFails > 1) dlog('piste', 'les recherches passent de nouveau', { essais: s.netFails });
  s.netFails = 0;
}
// La file est vide à cause de la coupure : l'émission attend son retour, 5 minutes au plus, au lieu de se terminer.
async function waitOnline(s) {
  if (!s.netFails) return;
  s.note = 'Connexion perdue : l’émission reprendra dès son retour.';
  render();
  const end = Date.now() + NET_GIVE_UP_MS;
  while (session === s && s.status === 'playing' && !s.queue.length && s.netFails && Date.now() < end) {
    ensureQueue();
    await waitQueue(s, 1, 30000);
    if (!s.queue.length) await sleep(5000);
  }
}

function ensureQueue(job) {
  // job : la playlist préparée à côté de l'émission (2.77.9).
  const s = job || session;
  if (!s) return Promise.resolve();
  // 2.51 : une nouvelle source se prépare (switchSource) : la file attend qu'elle soit prête.
  if (s.switching) return Promise.resolve();
  if (s.filling) return s.fillPromise;
  s.filling = true;
  s.fillPromise = (async () => {
    try {
      let guard = 0;
      let misses = 0;
      while (alive(s) && s.status !== 'ended' && !s.switching && guard++ < 300 && needMore(s)) {
        if (s.source === 'claude' && (availablePool(s) < 3 || famePoolShort(s)) && !s.poolExhausted) {
          const before = s.pool.length;
          let lost = false;
          try { await fetchClaudePool(s, 12); } catch (e) { s.poolError = e.message; lost = await aiLost(s, e); }
          if (!alive(s)) return;
          if (lost) { if (await netPause(s, 'IA')) continue; break; }
          if (s.pool.length === before && availablePool(s) < 3) s.poolExhausted = true;
        }
        if (s.source === 'auto' && availablePool(s) < 3 && !s.poolExhausted) {
          let got = 0;
          let lost = false;
          try { got = await fetchAutoBlock(s, s.auto.blocks ? AUTO_BLOCK : AUTO_FIRST); } catch (e) { s.poolError = e.message; dlog('auto', 'bloc impossible : ' + e.message); lost = await aiLost(s, e); }
          if (!alive(s)) return;
          if (lost) { if (await netPause(s, 'IA')) continue; break; }
          // Deux blocs vides ou en erreur de suite : le catalogue intégré prend le relais.
          if (!got && ++s.auto.fails >= 2) s.poolExhausted = true;
        }
        if (s.source === 'similar' && s.sim && (availablePool(s) < 4 || needSimDiversity(s, s.levels)) && !s.poolExhausted) {
          const got = await expandSimilar(s, 7).catch(() => 0);
          if (!alive(s)) return;
          if (!got && !s.sim.queue.length) s.poolExhausted = true;
        }
        if (s.mix && s.sim && (availableMix(s) < 4 || needSimDiversity(s, s.mix.levels)) && !s.mix.exhausted) {
          const got = await expandSimilar(s, 6).catch(() => 0);
          if (!alive(s)) return;
          if (!got && !s.sim.queue.length) s.mix.exhausted = true;
        }
        const target = C.targetEnergy(s.sel, posFromSec(s, plannedTotal(s)));
        let cand = pickFor(s, target);
        if (!cand && s.source === 'auto') {
          if (!s.poolExhausted) continue;
          autoFallback(s, s.poolError || '');
          cand = pickFor(s, target);
        }
        if (!cand && s.source === 'claude') {
          s.source = 'catalog';
          panelBack(s);
          s.levels = C.catalogLevels(CATALOG, s.sel, apartOk(s.sel));
          toast('L’IA ne propose plus de titres : je continue avec le catalogue intégré.');
          cand = pickFor(s, target);
        }
        if (!cand) break;
        s.usedKeys.add(cand.key);
        let res = await resolveFor(s, cand);
        if (!alive(s)) return;
        if (res === undefined) {
          s.usedKeys.delete(cand.key);
          // Un titre dont la recherche échoue trois fois alors que les autres passent est laissé de côté.
          s.netKeys = s.netKeys || {};
          if (!s.netFails && (s.netKeys[cand.key] = (s.netKeys[cand.key] || 0) + 1) >= 3) { s.failedKeys.add(cand.key); continue; }
          if (await netPause(s, 'YouTube Music')) continue;
          break;
        }
        netBack(s);
        // Radio automatique : le titre a quitté la réserve pendant sa recherche (une envie de virage, une nouvelle
        // ambiance) : il ne passe pas.
        if (s.source === 'auto' && !s.poolKeys.has(cand.key)) { s.usedKeys.delete(cand.key); continue; }
        // 2.48.1 : un titre proposé par l'IA et absent de YouTube Music est noté au journal. Avant, il disparaissait
        // sans trace : impossible de mesurer combien de titres de la radio automatique manquent.
        if (!res && (s.source === 'auto' || s.source === 'claude')) {
          dlog(s.source === 'auto' ? 'auto' : 'piste', 'titre introuvable sur YouTube Music, écarté', { artiste: cand.artist, titre: cand.title, bloc: cand.block || undefined });
        }
        if (res && s.discover && likedIds.has(res.videoId)) res = null;
        if (!res) {
          s.usedKeys.delete(cand.key);
          s.failedKeys.add(cand.key);
          if (++misses > 25) break;
          continue;
        }
        misses = 0;
        noteStyleShift(s, cand);
        s.queue.push(Object.assign({}, cand, res, { id: uid() }));
        if (s.saveOnly || s.status === 'preparing') {
          s.note = s.saveOnly ? 'Préparation de la playlist : ' + s.queue.length + ' titres trouvés…' : s.note;
        }
        renderSoon();
      }
    } finally {
      s.filling = false;
    }
  })();
  return s.fillPromise;
}

async function waitQueue(s, n, ms) {
  const start = Date.now();
  while (alive(s)) {
    if (s.queue.length >= n) return true;
    const waited = Date.now() - start;
    // 2.51 : une nouvelle source se prépare (switchSource) et remplira la file : on l'attend, jusqu'à 3 minutes.
    // Avant, une file vide à ce moment-là (des titres passés vite) aurait fini l'émission.
    if (s.switching ? waited >= Math.max(ms, 180000) : waited >= ms || !s.filling) break;
    await sleep(200);
  }
  return s.queue.length >= n;
}

// Prépare la source des titres d'une émission : tes J'aime, les artistes similaires, les nouveautés, un premier bloc
// de radio automatique, ou la sélection écrite d'après une description. Au lancement, et depuis la 2.51 quand on
// change de source en cours d'émission, sans couper la musique (switchSource). Renvoie '' si c'est prêt, 'replaced'
// si l'émission a été remplacée entre-temps, ou le message d'une erreur qui empêche cette source (J'aime illisibles).
// Ailleurs, une source qui ne répond pas laisse la place au catalogue intégré, et un message le dit.
async function prepareSource(s) {
  const snap = s.sel;
  if (s.discover || s.source === 'likes') {
    try {
      s.note = "Lecture de tes J'aime…";
      render();
      await loadLikes(false);
    } catch (e) {
      if (s.source === 'likes') return e.message;
      toast(e.message + ' La découverte écarte seulement ton historique Mood DJ.', null, 8000);
    }
    if (!alive(s)) return 'replaced';
  }
  if (s.source === 'likes') {
    try {
      await buildLikesPool(s);
    } catch (e) {
      return e.message;
    }
    if (!alive(s)) return 'replaced';
    const ratio = Number(s.sel.likesMix) || 0;
    if (ratio > 0) {
      s.mix = { ratio, n: 0, pool: [], poolKeys: new Set(), levels: [], exhausted: false };
      try {
        await buildSimilarPool(s);
        dlog('similaires', "mélange avec tes J'aime", { pour_un_jaime: ratio, titres_similaires: s.mix.pool.length });
      } catch (e) {
        dlog('similaires', 'mélange impossible : ' + e.message);
        toast('Titres similaires indisponibles (' + e.message + "). Je joue tes J'aime seuls.", null, 7000);
        s.mix = null;
      }
      if (!alive(s)) return 'replaced';
    }
  } else if (s.source === 'similar') {
    try {
      await buildSimilarPool(s);
    } catch (e) {
      toast('Artistes similaires : ' + e.message + '. Je prends le catalogue intégré.', null, 8000);
      dlog('similaires', 'échec : ' + e.message);
      s.source = 'catalog';
      s.levels = C.catalogLevels(CATALOG, s.sel, apartOk(s.sel));
    }
    if (!alive(s)) return 'replaced';
  } else if (s.source === 'live') {
    try {
      await buildLivePool(s);
    } catch (e) {
      toast('Nouveautés : ' + e.message + '. Je prends les années 2020 à la place.', null, 8000);
      s.sel.era = '2020';
      s.source = snap.prompt.trim() && hasKey ? 'claude' : 'catalog';
      s.levels = C.catalogLevels(CATALOG, s.sel, apartOk(s.sel));
    }
    if (!alive(s)) return 'replaced';
  }

  if (s.source === 'auto') {
    s.note = 'Les animateurs préparent la programmation…';
    render();
    try {
      await fetchAutoBlock(s, AUTO_FIRST);
      if (!s.pool.length) throw new Error('aucun titre reçu');
    } catch (e) {
      if (!alive(s)) return 'replaced';
      autoFallback(s, e.message);
    }
    if (!alive(s)) return 'replaced';
  }
  if (s.source === 'claude') {
    s.note = 'L’IA prépare la sélection…';
    render();
    try {
      const n = s.mode === 'fixe' ? Math.ceil(s.targetSec / 220) + 6 : 16;
      await fetchClaudePool(s, Math.min(60, n));
      if (!s.pool.length) throw new Error('aucun titre reçu');
    } catch (e) {
      s.source = 'catalog';
      panelBack(s);
      s.levels = C.catalogLevels(CATALOG, s.sel, apartOk(s.sel));
      toast('Sélection par l’IA : ' + e.message + '. Je prends le catalogue intégré.');
    }
    if (!alive(s)) return 'replaced';
  }
  return '';
}

// 2.77.9 : l'émission qu'une autre remplace se ferme proprement et rend le lecteur. Avant, elle était seulement marquée
// terminée : si la suivante ne démarrait pas (J'aime sans connexion, aucun titre trouvé), le pont tenait encore la barre
// de YouTube Music, et le titre d'après restait muet. La nouvelle émission reprend le lecteur à son premier titre.
async function closeReplaced(s) {
  if (!s || s.status === 'ended') return;
  const held = s.status !== 'preparing';
  s.status = 'ended';
  s.endedReason = 'replaced';
  s.skipInterlude = true;
  if (s.abortInterlude) s.abortInterlude();
  if (s.fadeVoice) { s.fadeVoice = null; s.announcing = false; }
  wakeEnd(s);
  if (!held) return;
  hush();
  if (s.current) { s.playedSec += s.current.lastTime || 0; s.played.push(s.current); if (!s.current.guest) remember(s.current); s.current = null; }
  recordShow(s);
  dlog('session', 'émission remplacée : le lecteur est rendu', { titres: s.played.length });
  await callSafe('fadeTo', 1, 0.5);
  await callSafe('setRate', 1);
  await callSafe('setInterceptNext', false);
}
// 2.77.9 : « Enregistrer en playlist » pendant une émission. Avant, l'émission en cours s'arrêtait sans le dire.
async function playlistBeside(snap) {
  if (playlistJob) { toast('Une playlist se prépare déjà : un instant.', null, 4000); return; }
  const s = newSession(snap, { saveOnly: true });
  playlistJob = s;
  toast('La playlist se prépare. L’émission continue.', null, 6000);
  try {
    const err = await prepareSource(s);
    if (err) { if (err !== 'replaced') toast(err); return; }
    await ensureQueue(s);
    await savePlaylist(s);
  } finally {
    s.status = 'ended';
    s.endedReason = 'saved';
    if (playlistJob === s) playlistJob = null;
  }
}

async function startSession(snap, opts) {
  if (!bridgeReady) {
    toast("YouTube Music n'est pas encore prêt. Si ça dure, actualise la page.");
    return;
  }
  // Radio automatique : le format tient lieu de style, d'humeur, d'époque et de description.
  if (snap.source === 'auto') {
    snap = autoSnap(snap);
    if (!hasKey) toast('La radio automatique demande une clé Claude ou Gemini : sélection tirée du catalogue intégré.', null, 9000);
  }
  if (snap.prompt.trim() && !hasKey) toast('Pas de clé API : sélection tirée du catalogue intégré.');
  // 2.55 : la description passe devant la source choisie ; on le dit, au cas où elle serait restée d'une autre fois.
  else if (promptUsed(snap) && (snap.source === 'likes' || snap.source === 'similar')) {
    toast(rawText(tr(snap.source === 'likes' ? 'Ta description passe devant « Mes J’aime » : la sélection suit ce que tu as écrit.' : 'Ta description passe devant « Similaires » : la sélection suit ce que tu as écrit.')), null, 6000);
  }
  if (!opts.saveOnly) {
    const a = await call('initAudio').catch(() => null);
    if (!a || !a.ok) toast("Le son passe par le volume du lecteur (l'égaliseur sera actif à la prochaine sélection).");
  }
  checkDuplicate(true);
  dlog('session', 'lancement', {
    source: snap.source, format: snap.source === 'auto' ? snap.format : undefined, sous_format: snap.source === 'auto' ? autoSub(snap).id : undefined, liberte: snap.source === 'auto' ? libertyOf(snap) + ' %' : undefined, consigne: snap.source === 'auto' ? consigneText(snap) || undefined : undefined, mode: snap.mode, style: snap.style, sous: snap.sub, moment: snap.moment, energie: snap.energy, humeur: snap.mood,
    epoque: snap.era, cycle: snap.cycle, duree: snap.duration, libre: snap.prompt ? 'oui' : 'non', reglages: promptUsed(snap) ? (snap.promptPlus ? 'ajoutés à la description' : 'en pause') : undefined, melange: snap.source === 'likes' ? snap.likesMix || 'off' : undefined, notoriete: fameOf(snap) === null ? undefined : FAME_NAMES[fameOf(snap)],
    fondu: effectiveFade(), radio: settings.radio, formule: formulaName(formulaId()), annonces: settings.radioFreq, programme: programmeOn(), interludes: ilPct() + ' %', contenu: mixLine(), invites: guestEvery() ? 'toutes les ' + guestEvery() + ' min' : 'non', choix_animateurs: pickPct() + ' %', univers: lorePct() + ' %', moment_annonce: settings.announceAt,
    voix: settings.voiceEngine, duo: settings.duo, prioritaire: settings.priority, jingles: settings.jingles, fond: settings.radioBed, claude: settings.claudeAnnounce
  });
  if (opts.saveOnly && session && session.status !== 'ended') return playlistBeside(snap);
  const closing = closeReplaced(session);
  const s = newSession(snap, opts);
  session = s;
  if (!opts.saveOnly) { tab = 'encours'; liveView = 'direct'; }
  render();
  await closing;

  const err = await prepareSource(s);
  if (err === 'replaced') return;
  if (err) {
    s.status = 'ended';
    s.note = err;
    render();
    toast(err);
    return;
  }

  if (opts.saveOnly) {
    s.note = 'Préparation de la playlist…';
    render();
    await ensureQueue();
    if (session !== s) return;
    await savePlaylist(s);
    s.status = 'ended';
    s.endedReason = 'saved';
    s.note = 'Playlist préparée.';
    render();
    return;
  }

  s.note = 'Recherche des titres sur YouTube Music…';
  render();
  ensureQueue();
  const ok = await waitQueue(s, 1, 40000);
  if (session !== s) return;
  if (!ok) {
    s.status = 'ended';
    s.endedReason = 'vide';
    s.note = 'Aucun titre trouvé sur YouTube Music.';
    render();
    toast("Aucun titre trouvé. Vérifie ta connexion ou change d'ambiance.");
    return;
  }
  // Programme : les 3 premiers titres doivent être connus pour l'annonce d'ouverture.
  if (programmeOn() && s.queue.length < 3) {
    await waitQueue(s, 3, 12000);
    if (session !== s) return;
  }
  // Fiches des premiers titres cherchées tout de suite : l'intro et les premières annonces les trouvent prêtes.
  if (settings.radio && settings.claudeAnnounce && hasKey) for (const t of s.queue.slice(0, 3)) factsFor(t, { concerts: false }).catch(() => null);
  // 2.64.0 : les paroles du prochain titre, prêtes avant son annonce.
  if (settings.radio && settings.claudeAnnounce && hasKey && lyricsOn() && s.queue[0]) lyricsFor(s.queue[0]).catch(() => null);
  s.status = 'playing';
  s.note = '';
  await callSafe('setInterceptNext', true);
  applySound();
  const first = s.queue.shift();
  const k = announceKind(s, 0, 'start', false, first);
  if (!k) radioLog(s, quietReason(0, 'start'));
  if (k === 'intro') {
    // L'intro passe d'abord, le premier titre monte sous ses derniers mots.
    first.announceKind = null;
    await runIntro(s, first);
    if (session !== s || s.status !== 'playing') return;
    if (s.ramping === first) {
      await s.rampP;
      s.ramping = null;
      s.rampP = null;
      if (session === s && s.current === first && !first.fadingOut) { first.fadeInAt = Date.now(); callSafe('fadeTo', 1, 2.5); }
    } else {
      s.ramping = null;
      first.afterInterlude = true;
      await playTrack(s, first);
    }
  } else {
    first.announceKind = k;
    await playTrack(s, first);
  }
  ensureQueue();
  render();
}

async function playTrack(s, track, opts) {
  if (!track || session !== s) return;
  if (s.fadeVoice && s.fadeVoice.key !== track.key) { hush(); s.fadeVoice = null; s.announcing = false; }
  s.current = track;
  autoTrackStart(s, track);
  // Durée de la fiche du titre (résultat de recherche), gardée à part : track.duration est
  // ensuite complétée par le lecteur.
  if (!track.listedDur) track.listedDur = Number(track.duration) || 0;
  track.lockDur = 0;
  track.durWarned = false;
  track.prevRawDur = 0;
  track.durJumpLogged = false;
  track.fadedIn = false;
  track.fadingOut = false;
  track.tightGo = false;
  track.silenceSkipped = 0;
  track.lastTime = 0;
  track.lastTickAt = 0;
  track.fadeInAt = 0;
  s.lastRemaining = null;
  s.silentSince = 0;
  s.expecting = { videoId: track.videoId, since: Date.now() };
  track.playAt = Date.now();
  track.kickAt = 0;
  // L'annonce préparée pour ce titre reste disponible pour son démarrage (sinon elle serait refaite).
  s.startPrefetch = s.prefetch && s.prefetch.key === track.key ? s.prefetch : null;
  s.prefetch = null;
  dlog('piste', 'lecture « ' + track.title + ' » — ' + track.artist, { vid: track.videoId, energie: track.energy, connu: { true: 'oui', false: 'non' }[knownOf(track)] || '?', intervention: track.announceKind || 'aucune', rang: s.transitions, invite: !!track.guest });
  await callSafe('fadeTo', effectiveFade() > 0 || (opts && opts.silent) ? 0 : 1, 0);
  render();
  let r = null;
  try { r = await call('play', track.videoId, { type: track.type }); } catch (e) { r = null; }
  if (session !== s || s.current !== track) return;
  if (!r || !r.ok) {
    s.expecting = null;
    s.failedKeys.add(track.key);
    s.current = null;
    toast(rawText(inLang('Impossible de lancer « ' + track.title + ' », je passe au suivant.', 'Couldn’t start “' + track.title + '”, skipping to the next one.')));
    // playTrack est presque toujours appelé depuis un enchaînement en cours : advance() refusait alors de
    // repartir, et l'émission restait figée en silence. On attend que l'enchaînement en cours soit fini.
    const again = (n) => setTimeout(() => {
      if (session !== s || s.status !== 'playing' || s.current) return;
      if (s.advancing) { if (n < 60) again(n + 1); return; }
      advance('failed');
    }, 400);
    again(0);
    return;
  }
  callSafe('setRate', effectiveRate());
  if (s.mode === 'continu') ensureQueue();
}
