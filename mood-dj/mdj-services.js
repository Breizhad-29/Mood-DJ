// Mood DJ — panneau et moteur DJ (monde isolé de l’extension) : pont avec la page YouTube Music, appels à l’IA, son, recherche, J’aime et nouveautés, artistes similaires.
// Les fichiers mdj-*.js puis content.js sont chargés dans l’ordre du manifest et partagent la même portée :
// une fonction d’un fichier peut appeler celle d’un autre, mais le code exécuté au chargement ne doit
// utiliser que ce qui est défini dans les fichiers précédents (vérifié par tests/split.test.js).
'use strict';

// ======================================================== pont (RPC)
const pending = new Map();
let rpcSeq = 0;
function call(method) {
  const args = Array.prototype.slice.call(arguments, 1);
  return new Promise((resolve, reject) => {
    const id = (++rpcSeq) + '-' + uid();
    // La réponse de playVoice arrive à la fin de la voix : le délai suit la durée réelle (un dialogue
    // en duo dépasse parfois la minute ; avant, Mood DJ croyait la voix perdue et lançait celle de
    // l'ordinateur par-dessus).
    const ms = method === 'playVoice' ? Math.max(60000, (wavSeconds(args[0]) + 20) * 1000) : method === 'search' || method === 'createPlaylist' || method === 'findArtist' || method === 'artistPage' ? 20000
      : method === 'play' ? 16000 : method === 'browseTracks' ? 90000 : method === 'playJingle' ? 10000 : 8000;
    const timeout = setTimeout(() => {
      pending.delete(id);
      dlog('pont', 'pas de réponse : ' + method);
      reject(new Error('YouTube Music ne répond pas (' + method + ')'));
    }, ms);
    const logIt = !!LOGGED_RPC[method];
    if (logIt) dlog('pont→', method, args.length ? args : undefined);
    pending.set(id, { resolve, reject, timeout, method, logIt, t0: Date.now() });
    window.postMessage({ __mdj: 'content', kind: 'req', id, method, args }, location.origin);
  });
}
// ================================================ 2.72.0 : vérification de YouTube Music
// Luc, 14 décembre (sixième proposition) : une bonne partie de Mood DJ repose sur l'intérieur de la page de YouTube
// Music ; le jour où Google la change, une fonction peut cesser de marcher sans rien dire. À chaque ouverture, Mood DJ
// vérifie ce dont il a besoin (sans rien envoyer à personne : quelques demandes à YouTube Music lui-même, comme en temps
// normal) ; une panne revue une minute plus tard s'affiche dans un bandeau, le détail dans Réglages › Général.
const YT_CHECK_SONG = 'Daft Punk Get Lucky';
const YT_CHECK_ARTIST = 'Daft Punk';
const YT_CHECK_IDS = ['lecteur', 'barre', 'recherche', 'jaime', 'artiste', 'paroles'];
let ytCheck = null; // { at, items: [{ id, state: 'ok' | 'casse' | 'off', note }], fails: 'id,id' }
let ytChecking = false;
async function runYtCheck() {
  const items = [];
  const add = (id, state, note) => items.push({ id, state, note: String(note || '').slice(0, 120) });
  const page = await call('selfCheck').catch(() => null);
  add('lecteur', page && page.player ? 'ok' : 'casse', page ? '' : 'la page ne répond pas');
  add('barre', page && page.bar ? 'ok' : 'casse');
  let song = null;
  try {
    const found = await call('search', YT_CHECK_SONG, true);
    song = Array.isArray(found) ? found.find((x) => x && x.videoId && x.title) : null;
    add('recherche', song ? 'ok' : 'casse', song ? '' : 'aucun titre lisible');
  } catch (e) { add('recherche', 'casse', e.message); }
  // Les J'aime : seulement pour qui s'en sert déjà (Mood DJ les a lus au moins une fois).
  if (!likedKeys.size) add('jaime', 'off', 'pas utilisés');
  else if (page && !page.loggedIn) add('jaime', 'off', 'pas connecté à YouTube Music');
  else {
    try {
      const l = await call('browseTracks', 'VLLM', 3, true);
      add('jaime', Array.isArray(l) && l.length ? 'ok' : 'casse', Array.isArray(l) && l.length ? '' : 'liste vide ou illisible');
    } catch (e) { add('jaime', /Connecte-toi/.test(e.message) ? 'off' : 'casse', e.message); }
  }
  try {
    const a = await call('findArtist', YT_CHECK_ARTIST);
    const pg = a && a.id ? await call('artistPage', a.id, 3) : null;
    add('artiste', pg && Array.isArray(pg.songs) && pg.songs.length ? 'ok' : 'casse', a && a.id ? '' : 'artiste introuvable');
  } catch (e) { add('artiste', 'casse', e.message); }
  if (!settings.lyrics) add('paroles', 'off', 'éteintes');
  else if (!song) add('paroles', 'off', 'pas de titre pour essayer');
  else {
    try { await call('lyrics', song.videoId); add('paroles', 'ok'); } catch (e) { add('paroles', 'casse', e.message); }
  }
  return { at: Date.now(), items, fails: items.filter((x) => x.state === 'casse').map((x) => x.id).join(',') };
}
// again : une panne n'est retenue que si elle se retrouve une minute plus tard (une coupure passagère ne compte pas).
async function checkYouTubeMusic(again) {
  if (ytChecking) return ytCheck;
  if (typeof navigator !== 'undefined' && navigator.onLine === false) { dlog('youtube', 'vérification remise : pas de connexion'); return ytCheck; }
  ytChecking = true;
  try {
    const r = await runYtCheck();
    const firstFails = r.fails;
    if (firstFails && again !== false) {
      dlog('youtube', 'vérification : à revoir dans une minute', { en_panne: firstFails });
      await new Promise((ok) => setTimeout(ok, 60000));
      const r2 = await runYtCheck();
      // Ne reste en panne que ce qui l'était les deux fois.
      const both = new Set(firstFails.split(','));
      for (const it of r2.items) if (it.state === 'casse' && !both.has(it.id)) it.state = 'ok';
      r2.fails = r2.items.filter((x) => x.state === 'casse').map((x) => x.id).join(',');
      ytCheck = r2;
    } else ytCheck = r;
    dlog('youtube', 'vérification de YouTube Music', Object.fromEntries(ytCheck.items.map((x) => [x.id, x.state + (x.note ? ' (' + x.note + ')' : '')])));
    render();
    return ytCheck;
  } finally {
    ytChecking = false;
  }
}
// Le bandeau : des pannes, pas encore écartées par « Plus tard » (jusqu'à ce que la liste des pannes change).
const ytBannerOn = () => !!(ytCheck && ytCheck.fails && settings.ytCheckLater !== ytCheck.fails);

const LOGGED_RPC = { play: 1, pause: 1, resume: 1, fadeTo: 1, playVoice: 1, playJingle: 1, bedStart: 1, bedStop: 1, stopVoice: 1, seek: 1, initAudio: 1, setInterceptNext: 1, setRate: 1 };
function callSafe() {
  return call.apply(null, arguments).catch(() => null);
}

window.addEventListener('message', (e) => {
  if (e.source !== window) return;
  const m = e.data;
  if (!m || m.__mdj !== 'bridge') return;
  if (m.kind === 'res') {
    const p = pending.get(m.id);
    if (!p) return;
    pending.delete(m.id);
    clearTimeout(p.timeout);
    if (p.logIt) dlog('pont←', p.method + ' (' + (Date.now() - p.t0) + ' ms)', m.ok ? m.result : { erreur: m.error });
    if (m.ok) p.resolve(m.result); else p.reject(new Error(m.error));
  } else if (m.kind === 'evt') {
    if (m.type === 'state') {
      ps = m.data || {};
      psAt = Date.now();
      if (!bridgeReady) { bridgeReady = true; applySound(); }
      autoplayGuard();
      onTick();
      syncYtBar();
    } else if (m.type === 'next') {
      onUserNext();
    } else if (m.type === 'prev') {
      onUserPrev();
    } else if (m.type === 'avswitch') {
      // 2.62.0 : bouton Titre / Vidéo de la page du lecteur : le changement d'identifiant qui suit est le même morceau.
      if (session) session.avSwitchAt = Date.now();
      dlog('piste', 'bouton Titre / Vidéo de YouTube Music');
    } else if (m.type === 'blocked') {
      barBlocked(m.what);
    } else if (m.type === 'dislike') {
      // 2.61.0 : 👎 de la barre de YouTube Music pendant une émission (le pont a gardé le clic).
      toggleDislike();
    } else if (m.type === 'rated') {
      onYtRated(m.videoId, m.status);
    } else if (m.type === 'log') {
      dlog('pont', m.msg, m.data);
    } else if (m.type === 'youthere') {
      if (session) radioLog(session, 'YouTube Music demandait « Toujours là ? » : confirmé, la musique continue.');
    } else if (m.type === 'ready') {
      bridgeReady = true;
      applySound();
    }
  }
});

// ======================================================== Claude
// 2.77.9 : le service coupe une demande sans réponse (textAbortMs, background.js) et passe à l'autre IA ; ceci est un
// filet, si le service lui-même s'arrête sans répondre. Un style complet, long à écrire, a plus de temps.
const AI_WAIT_MS = 300000;
const AI_WAIT_LONG_MS = 480000;
function claude(action, payload) {
  return withTimeout(askService(action, payload), action === 'newstyle' ? AI_WAIT_LONG_MS : AI_WAIT_MS);
}
function askService(action, payload) {
  const t0 = Date.now();
  // 2.72.0 : comptée par émission, pour le bilan d'antenne.
  try { countAi(action); } catch (e) { /* le bilan n'empêche rien */ }
  const info = payload && payload.kind ? ' (' + payload.kind + (payload.duo ? ', duo' : '') + ')' : payload && payload.turns ? ' (' + payload.turns.length + ' réplique' + (payload.turns.length > 1 ? 's' : '') + ')' : '';
  // 2.70.1 : ce qui part vers la voix Gemini, réplique par réplique, avec la direction de chacune (jamais la clé).
  if (action === 'gemini-tts' && payload && Array.isArray(payload.turns)) {
    const two = payload.turns.some((t) => t && t.speaker === 'B');
    dlog('voix', 'demande à Gemini', { modele: payload.model || 'réglage', voix: two ? (payload.voiceA || '') + ' (A), ' + (payload.voiceB || '') + ' (B)' : payload.voiceA || '',
      demande: payload.turns.map((t) => (two ? (t.speaker === 'B' ? 'B' : 'A') + ' ' : '') + '[' + String(t.style || payload.style || '').replace(/\s+/g, ' ').trim() + '] ' + String(t.text || '')).join('\n') });
  }
  return new Promise((resolve, reject) => {
    try {
      chrome.runtime.sendMessage({ type: 'mdj-claude', action, payload }, (res) => {
        const err = chrome.runtime.lastError;
        const ms = Date.now() - t0;
        if (err) { dlog('api', action + info + ' échec ' + ms + ' ms : ' + err.message); reject(new Error(err.message)); return; }
        if (!res) { dlog('api', action + info + ' sans réponse ' + ms + ' ms'); reject(new Error('pas de réponse')); return; }
        if (res.ok) {
          const d = res.data;
          // 2.70.1 : le texte d'une intervention, en entier (avec ses indications de ton et ses lignes cachées).
          dlog('api', action + info + ' ok ' + ms + ' ms', typeof d === 'string' ? (action === 'announce' ? { texte_complet: d } : { texte: d }) : d && d.b64 ? { audio: Math.round(d.b64.length * 0.75) + ' octets', type: d.mime } : undefined);
          resolve(d);
        } else { dlog('api', action + info + ' échec ' + ms + ' ms : ' + res.error); reject(new Error(res.error)); }
      });
    } catch (e) {
      reject(new Error('extension rechargée : actualise la page'));
    }
  });
}

// ======================================================== son
function soundSel() {
  return session && session.status !== 'ended' ? session.sel : aloneSel(sel);
}
function effectiveEq() {
  return settings.autoSound ? C.autoEq(soundSel()) : settings.eq;
}
function effectiveFade() {
  const f = Number(settings.fade) || 0;
  return settings.autoSound ? C.autoFade(soundSel(), f) : f;
}
function effectiveRate() {
  return session && session.status === 'playing' ? (Number(settings.tempo) || 100) / 100 : 1;
}
function applySound() {
  if (!bridgeReady) return;
  callSafe('setEq', effectiveEq());
  callSafe('setBoost', !!settings.boost);
}

// ======================================================== recherche
// 2.63.0 : « Clips vidéo » (réglage d'ambiance, choix de Luc : les trois). Le clip officiel d'un titre est cherché dans
// les vidéos de YouTube Music (clip officiel, ou vidéo de la chaîne officielle de l'artiste). « De préférence » : le clip
// s'il existe, sinon la version titre ; « Uniquement » : un titre sans clip est écarté. Gardé dans le même cache que
// les titres, sous la clé du titre suivie de « |clip ».
const CLIP_MODES = [['any', 'Peu importe'], ['prefer', 'De préférence'], ['only', 'Uniquement']];
const CLIP_TYPES = ['MUSIC_VIDEO_TYPE_OMV', 'MUSIC_VIDEO_TYPE_OFFICIAL_SOURCE_MUSIC'];
const clipMode = (s) => (s && (s.clips === 'prefer' || s.clips === 'only') ? s.clips : 'any');
async function resolveClip(t) {
  const lenient = t.style === 'classique' || t.style === 'bo';
  const ck = t.key + '|clip';
  const c = cache[ck];
  // 2.77.5 : une vidéo trop longue gardée par une version d'avant est cherchée de nouveau.
  if (c && !(c.v && C.tooLong({ duration: c.d, type: c.t }, lenient))) {
    if (c.v) return { videoId: c.v, duration: c.d || 0, type: c.t || CLIP_TYPES[0], ytTitle: c.n || t.title, clip: true };
    if (Date.now() - (c.at || 0) < 7 * 864e5) return null;
  }
  let items;
  try {
    items = await call('search', t.title + ' ' + t.artist, 'videos');
  } catch (e) {
    return undefined;
  }
  const m = C.bestMatch(t, (items || []).filter((x) => CLIP_TYPES.includes(x.type)), lenient);
  cache[ck] = m ? { v: m.videoId, d: m.duration || 0, t: m.type, n: m.title, at: Date.now() } : { v: null, at: Date.now() };
  saveCache();
  return m ? { videoId: m.videoId, duration: m.duration || 0, type: m.type, ytTitle: m.title, clip: true } : null;
}
// Le titre à jouer pour un candidat de l'émission, selon le réglage des clips.
async function resolveFor(s, cand) {
  const mode = clipMode(s && s.sel);
  if (mode !== 'any') {
    const clip = cand.videoId && CLIP_TYPES.includes(cand.type)
      ? { videoId: cand.videoId, duration: cand.duration || 0, type: cand.type, clip: true } : await resolveClip(cand);
    if (clip || mode === 'only') return clip;
  }
  return cand.videoId ? { videoId: cand.videoId, duration: cand.duration || 0, type: cand.type || '' } : await resolveTrack(cand);
}

async function resolveTrack(t) {
  const lenient = t.style === 'classique' || t.style === 'bo';
  const c = cache[t.key];
  if (c && !(c.v && C.tooLong({ duration: c.d, type: c.t }, lenient))) {
    if (c.v) return { videoId: c.v, duration: c.d || 0, type: c.t || '', ytTitle: c.n || t.title };
    if (Date.now() - (c.at || 0) < 7 * 864e5) return null;
  }
  const q = t.title + ' ' + t.artist;
  let m;
  // undefined : la recherche n'a pas pu se faire (réseau) ; null : elle s'est faite, et le titre n'y est pas. Une
  // erreur n'est jamais mise en cache (2.77.9 : la deuxième recherche non plus).
  try {
    m = C.bestMatch(t, await call('search', q, true), lenient);
    if (!m) m = C.bestMatch(t, await call('search', q, false), lenient);
  } catch (e) {
    return undefined;
  }
  if (!m) {
    cache[t.key] = { v: null, at: Date.now() };
    saveCache();
    return null;
  }
  cache[t.key] = { v: m.videoId, d: m.duration || 0, t: m.type || '', n: m.title, at: Date.now() };
  saveCache();
  return { videoId: m.videoId, duration: m.duration || 0, type: m.type || '', ytTitle: m.title };
}

// ===================================================== J'aime et nouveautés
function indexLikes() {
  likedKeys = new Set(likes.items.map((x) => C.keyOf(x.a, x.t)));
  likedIds = new Set(likes.items.map((x) => x.v));
}

function firstArtist(it) {
  if (it.artists && it.artists.length) return it.artists[0];
  return String(it.subtitle || '').split(' • ')[0] || '';
}

const LIKES_TTL = 12 * 3600e3;
let likesRetryAt = 0;
async function loadLikes(force) {
  if (!force && likes.items.length && (Date.now() - likes.at < LIKES_TTL || Date.now() < likesRetryAt)) return likes.items;
  if (!ps.loggedIn) throw new Error("Connecte-toi à YouTube Music pour utiliser tes J'aime.");
  likesLoading = true;
  render();
  try {
    const items = (await call('browseTracks', 'VLLM', 3000, true)) || [];
    // 2.77.9 : YouTube Music renvoie parfois une page vide : la liste gardée reste, et la lecture sera refaite dans une
    // heure. Avant, elle était remplacée par une liste vide.
    if (!items.length && likes.items.length) {
      likesRetryAt = Date.now() + 3600e3;
      dlog('session', "J'aime : YouTube Music a renvoyé une liste vide, l'ancienne est gardée", { titres: likes.items.length });
      if (force) throw new Error("YouTube Music a renvoyé une liste vide : l'ancienne est gardée. Réessaie plus tard.");
      return likes.items;
    }
    likesRetryAt = 0;
    likes = {
      at: Date.now(),
      items: items.map((it) => ({ v: it.videoId, t: it.title, a: firstArtist(it), d: it.duration || 0, y: it.type || '' }))
    };
    indexLikes();
    store({ likes });
    return likes.items;
  } finally {
    likesLoading = false;
    render();
  }
}

function applyMeta(t) {
  const c = CAT_BY_KEY.get(t.key);
  if (c) {
    Object.assign(t, { style: c.style, sub: c.sub, energy: c.energy, year: c.year, flags: c.flags, tagged: true });
    return markApart(t);
  }
  const m = meta[t.key];
  if (m) Object.assign(t, { style: m.s || '', sub: m.ss || '', energy: m.e || 3, year: m.y || 0, flags: m.f || '', tagged: true });
  return markApart(t);
}

// ------------------------------------------------ musique asiatique (2.69)
// Luc, 9 décembre : passer d'un rock occidental à un rock ou une pop asiatique, « pour une radio c'est pas naturel ».
// La musique asiatique ne passe que si « Pop asiatique » est choisi (C.apartOut). Encore faut-il la reconnaître :
// le classement par l'IA rangeait un groupe de rock japonais en Rock. Un titre est asiatique s'il est écrit en coréen,
// en japonais ou en chinois, ou s'il est d'un artiste asiatique connu : ceux du catalogue intégré, et ceux que l'IA a
// reconnus (learn.asianArtists : clé d'artiste → sous-style ; revérification unique des J'aime, checkAsianArtists).
let asianBuiltIn = null;
function asianArtistSub(artist) {
  if (!asianBuiltIn) {
    asianBuiltIn = new Map();
    for (const t of CATALOG) if (t.style === 'asie' && !t.learned && !asianBuiltIn.has(C.artistKey(t.artist))) asianBuiltIn.set(C.artistKey(t.artist), t.sub || '');
  }
  const k = C.artistKey(artist);
  if (asianBuiltIn.has(k)) return asianBuiltIn.get(k);
  const mine = learn.asianArtists && learn.asianArtists[k];
  return typeof mine === 'string' ? mine : null;
}
function markApart(t) {
  if (!t || t.style === 'asie') return t;
  const script = C.asianScript((t.artist || '') + ' ' + (t.title || ''));
  const known = script ? null : asianArtistSub(t.artist);
  if (!script && known === null) return t;
  const subs = C.styleById('asie').subs.map((x) => x[0]);
  const fromScript = script === 'kpop' || script === 'jpop' ? script : '';
  // Un titre classé rock ou métal devient du « Rock asiatique ».
  const rocky = ['rock', 'metal', 'poprock'].includes(t.style);
  t.style = 'asie';
  t.sub = known && subs.includes(known) ? known : rocky ? 'rock' : fromScript;
  return t;
}

function trackFromItem(it, defaults) {
  const artist = it.a !== undefined ? it.a : firstArtist(it);
  const title = it.t !== undefined ? it.t : it.title;
  const t = Object.assign({
    artist, title, key: C.keyOf(artist, title),
    videoId: it.v || it.videoId, duration: it.d || it.duration || 0, type: it.y || it.type || '',
    style: '', sub: '', energy: 3, year: 0, flags: '', tagged: false
  }, defaults || {});
  return applyMeta(t);
}

async function classify(tracks, prompt) {
  classifying++;
  try {
    for (let i = 0; i < tracks.length; i += 80) {
      const batch = tracks.slice(i, i + 80);
      const res = await claude('classify', {
        items: batch.map((t, j) => ({ id: String(j), artist: t.artist, title: t.title })),
        prompt: prompt || '', styleGuide: styleGuideText()
      });
      for (const r of res || []) {
        const t = batch[Number(r.id)];
        if (!t) continue;
        meta[t.key] = { s: r.style, ss: r.sub, e: r.energy, y: r.year, f: r.flags };
        if (typeof r.fit === 'number') t.fit = r.fit;
        if (!CAT_BY_KEY.has(t.key)) applyMeta(t);
      }
      saveMeta();
    }
  } finally {
    classifying--;
  }
}

// 2.69 (choix de Luc) : une seule fois, Mood DJ demande à l'IA lesquels des artistes de tes J'aime et de ton catalogue
// personnel, déjà classés, viennent d'Asie de l'Est : avant la 2.69, un groupe de rock japonais était rangé en Rock.
// Seulement des noms d'artistes, en une demande ; ceux que l'écriture ou le catalogue font déjà reconnaître n'y sont
// pas. Une installation sans titre classé n'a rien à revérifier.
const ASIAN_CHECK_MAX = 400;
async function checkAsianArtists(tracks, hadMeta) {
  if (learn.asiaChecked || !hasKey) return 0;
  if (!hadMeta && !learned.length) { learn.asiaChecked = Date.now(); saveLearn(); return 0; }
  const names = [];
  const seen = new Set();
  const add = (artist, style) => {
    const k = C.artistKey(artist);
    if (!artist || !k || seen.has(k) || style === 'asie' || C.asianScript(artist) || asianArtistSub(artist) !== null) return;
    seen.add(k);
    names.push(String(artist));
  };
  for (const t of tracks || []) add(t.artist, t.style);
  for (const r of learned) add(r[0], r[2]);
  const found = names.length ? await claude('asianartists', { artists: names.slice(0, ASIAN_CHECK_MAX) }) : [];
  learn.asianArtists = learn.asianArtists || {};
  for (const r of Array.isArray(found) ? found : []) learn.asianArtists[C.artistKey(r.artist)] = r.sub || '';
  const keys = Object.keys(learn.asianArtists);
  if (keys.length > 2000) for (const k of keys.slice(0, keys.length - 2000)) delete learn.asianArtists[k];
  learn.asiaChecked = Date.now();
  saveLearn();
  mergeLearnedIntoCatalog();
  dlog('session', 'musique asiatique : artistes revérifiés', { envoyes: Math.min(names.length, ASIAN_CHECK_MAX), asiatiques: (found || []).map((r) => r.artist).join(', ') });
  return (found || []).length;
}
// Après la revérification, les titres déjà chargés d'une émission sont reclassés, et ses niveaux refaits.
function reapplyApart(s) {
  if (!s) return;
  for (const t of s.pool || []) markApart(t);
  if (s.mix) for (const t of s.mix.pool || []) markApart(t);
  if (s.source === 'likes' || s.source === 'similar') s.levels = C.poolLevels(s.pool, s.sel, apartOk(s.sel));
  if (s.mix) s.mix.levels = C.poolLevels(s.mix.pool, s.sel, apartOk(s.sel));
}

async function buildLikesPool(s) {
  const items = await loadLikes(false);
  if (!items.length) throw new Error("Aucun titre J'aime trouvé sur ton compte.");
  const hadMeta = Object.keys(meta).length > 0;
  const tracks = items.map((it) => trackFromItem(it));
  if (hasKey) {
    const missing = tracks.filter((t) => !t.tagged);
    if (missing.length) {
      s.note = "L'IA classe tes J'aime (" + missing.length + ' titres à découvrir)…';
      render();
      try { await classify(missing.slice(0, 160)); } catch (e) { toast('Classement : ' + e.message); }
      if (missing.length > 160) {
        classify(missing.slice(160)).then(() => {
          if (alive(s)) s.levels = C.poolLevels(s.pool, s.sel, apartOk(s.sel));
        }).catch(() => {});
      }
    }
  }
  s.pool = tracks;
  s.levels = C.poolLevels(tracks, s.sel, apartOk(s.sel));
  // La revérification ne retarde pas le début de l'émission : ses titres sont reclassés quand elle arrive.
  if (hasKey && !learn.asiaChecked) {
    checkAsianArtists(tracks, hadMeta).then((n) => { if (n && alive(s)) reapplyApart(s); })
      .catch((e) => dlog('session', 'musique asiatique : revérification impossible (' + e.message + '), réessayée plus tard'));
  }
}

const NEW_WORDS = /nouveaut|new|fresh|release|hotlist|hits|today|radar|sorties/i;
const GENERIC = new Set(['nouveautes', 'new', 'hits', 'hotlist', 'musique']);

function rankPlaylists(pls, query) {
  const year = new Date().getFullYear();
  const keys = C.tokens(query).filter((w) => !GENERIC.has(w) && w.length >= 3);
  return (pls || [])
    .map((p, i) => {
      const yrs = (p.title.match(/(19|20)\d\d/g) || []).map(Number);
      const old = yrs.some((y) => y < year - 1) || /ann[ée]es\s/i.test(p.title);
      const tt = C.tokens(p.title);
      const rel = keys.length ? keys.some((k) => tt.includes(k)) : true;
      const score = (NEW_WORDS.test(p.title) ? 2 : 0) + (rel ? 2 : 0) + (6 - Math.min(i, 6)) * 0.1;
      return { p, score, ok: /youtube music/i.test(p.subtitle) && !old };
    })
    .filter((x) => x.ok)
    .sort((a, b) => b.score - a.score);
}

async function buildLivePool(s) {
  // Une recherche par style choisi (4 au plus) ; chaque titre garde le style de sa playlist.
  const queries = C.liveQueries(s.sel).slice(0, 4);
  const perQuery = queries.length > 1 ? 1 : 2;
  const perList = Math.max(40, Math.round(150 / queries.length));
  s.note = 'Recherche des nouveautés sur YouTube Music…';
  render();
  const seen = new Set();
  const tracks = [];
  const chosen = [];
  const tagOf = new Map();
  for (const q of queries) {
    let ranked = [];
    try { ranked = rankPlaylists(await call('searchPlaylists', q.query), q.query); } catch (e) { continue; }
    let picks = ranked.filter((x) => x.score >= 2).slice(0, perQuery).map((x) => x.p);
    if (!picks.length && ranked.length) picks = [ranked[0].p];
    for (const p of picks) {
      if (chosen.some((c) => c.browseId === p.browseId)) continue;
      chosen.push(p);
      const items = await call('browseTracks', p.browseId, perList, false).catch(() => []);
      for (const it of items || []) {
        if (!it.videoId || seen.has(it.videoId)) continue;
        seen.add(it.videoId);
        const t = trackFromItem(it, { style: q.style, sub: q.sub, year: new Date().getFullYear() });
        tagOf.set(t, q);
        tracks.push(t);
      }
    }
  }
  if (!chosen.length) throw new Error('aucune playlist de nouveautés trouvée');
  if (!tracks.length) throw new Error('playlists vides');
  s.liveNames = chosen.map((p) => p.title);
  const prompt = (s.sel.prompt || '').trim();
  if (hasKey) {
    s.note = 'L’IA écoute les nouveautés…';
    render();
    try { await classify(tracks.slice(0, 160), prompt); } catch (e) { toast('Classement : ' + e.message); }
    // Le style vient de la playlist ; on garde l'énergie et l'humeur estimées.
    for (const t of tracks) {
      const q = tagOf.get(t);
      // Le style vient de la playlist ; si elle couvre « tous styles », on garde celui estimé par Claude. 2.69 : sauf
      // si Claude y voit de la musique asiatique ou des musiques du monde (une K-pop dans une playlist pop).
      if (q && q.style && !(C.APART_STYLES.includes(t.style) && t.style !== q.style)) { t.style = q.style; t.sub = q.sub; }
      t.year = new Date().getFullYear();
    }
  }
  for (const t of tracks) markApart(t);
  s.pool = tracks;
  // 2.69 : les styles à part que rien ne demande restent dehors (sauf s'il ne reste rien d'autre).
  const kept = tracks.filter((t) => !C.apartOut(t, s.sel, apartOk(s.sel)));
  s.levels = [kept.length ? kept : tracks];
}

// ================================================== artistes similaires
// Catalogue personnel : titres découverts chez les artistes similaires, classés, gardés ici.
// Une entrée : [artiste, titre, style, sous-style, énergie, année, humeurs, videoId, type].
let learned = [];
const LEARNED_MAX = 20000;
let artistCache = { names: {}, pages: {} };
const ARTIST_TTL = 30 * 86400000;
const normName = (x) => String(x || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '');
const shuffle = (a) => { const b = a.slice(); for (let i = b.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [b[i], b[j]] = [b[j], b[i]]; } return b; };
let artistSaveTimer = 0;
// Fiches Wikipédia des morceaux (anecdotes), gardées 60 jours.
let wikiCache = {};
let wikiSaveTimer = null;
const WIKI_TTL = 60 * 86400000;
function saveWikiCache() {
  clearTimeout(wikiSaveTimer);
  wikiSaveTimer = setTimeout(() => {
    const keys = Object.keys(wikiCache);
    if (keys.length > 4000) {
      keys.sort((a, b) => wikiCache[a].at - wikiCache[b].at);
      for (const k of keys.slice(0, keys.length - 4000)) delete wikiCache[k];
    }
    store({ wikiCache });
  }, 3000);
}
