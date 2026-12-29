// Mood DJ — panneau et moteur DJ (monde isolé de l’extension) : état, réglages, journal technique et sauvegarde.
// Les fichiers mdj-*.js puis content.js sont chargés dans l’ordre du manifest et partagent la même portée :
// une fonction d’un fichier peut appeler celle d’un autre, mais le code exécuté au chargement ne doit
// utiliser que ce qui est défini dans les fichiers précédents (vérifié par tests/split.test.js).
// Dépend de core.js (MDJ_CORE), catalog.js (MDJ_CATALOG_RAW), i18n-en.js et ui-style.js (MDJ_CSS).
'use strict';

window.__moodDjContent = true;

const C = MDJ_CORE;
// Où restent les données (repris dans quelques textes de l'interface).
const WHERE = 'dans ce navigateur';
const CATALOG = C.parseCatalog(typeof MDJ_CATALOG_RAW === 'string' ? MDJ_CATALOG_RAW : '');
const LOOKAHEAD = 5;
const VERSION = '2.78.2';
// Catalogue intégré complet : CATALOG n'en garde que les styles présents (retirés ou non), plus les
// titres des styles ajoutés par l'IA (applyStyleSet).
const BASE_CATALOG = CATALOG.slice();
const CAT_BY_KEY = new Map(CATALOG.map((t) => [t.key, t]));
let customStyles = [];
// 2.63.0 : sous-styles créés par l'auditeur (avec l'IA), dans n'importe quel style : { id, style, label, details, tracks, at }.
let customSubs = [];

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const uid = () => Math.random().toString(36).slice(2, 10);
const clone = (o) => JSON.parse(JSON.stringify(o));
function debounce(fn, ms) {
  let t = null;
  return function () {
    const args = arguments;
    clearTimeout(t);
    t = setTimeout(() => fn.apply(null, args), ms);
  };
}
function withTimeout(promise, ms) {
  return Promise.race([promise, new Promise((_, rej) => setTimeout(() => rej(new Error('délai dépassé')), ms))]);
}

// ============================================================ état
// 2.65.1 : ce qui change pour une installation neuve (voir loadAll) : ce qui coûte le plus d'IA est éteint au départ.
const NEW_USER_SETTINGS = { aiPower: 'eco', uiLevel: 'essentiel' };
const DEFAULT_SETTINGS = {
  // 2.71.0 (Luc, 13 décembre : « l'extension n'est pas très new users friendly ») : l'affichage. « essentiel » (les
  // nouveaux utilisateurs) garde les réglages principaux et replie le reste ; « tout » (les installations existantes)
  // montre tout, comme avant. keyNudgeOff : l'invitation à ajouter une clé, refermée par « Plus tard ».
  uiLevel: 'tout', keyNudgeOff: false,
  // 2.72.0 : les pannes de YouTube Music écartées par « Plus tard » (le bandeau revient si la liste change).
  ytCheckLater: '',
  // 2.72.0 : la bulle d'avis après une intervention (Réglages › Général › Toi).
  avisBubble: true,
  fade: 6, eq: { bass: 0, mid: 0, treble: 0 }, boost: false, autoSound: true, tempo: 100, skipSilence: true,
  welcomeSeen: false, gameList: null, radio: true, radioFreq: 'third', announceAt: 'fondu', voiceURI: '', voiceGender: 'auto', claudeAnnounce: true, model: 'claude-sonnet-5-5', panelOpen: false, panelFull: false, hideYtBar: false, oneBar: true, lyrics: false, blockAutoplay: true, curveBrush: 'moyen', concerts: false, concertCountry: 'FR', teamCast: '', theme: 'auto', guestFreq: 60, sfx: true, sing: false, voiceSound: 'radio', micDistance: 'auto', micFar: 2, schedule: [], showRecap: true, tight: true, soundKit: 'auto', emotion: 'auto', radioLang: 'fr', uiLang: 'auto', textEngine: 'claude', geminiTextModel: 'gemini-3.8-flash', rhythm: 'naturel',
  hostName: 'Alex', hostStyle: 'chaleureux', listenerName: '', weatherCity: '', interludes: 25, jingles: true, radioBed: true,
  voiceEngine: 'systeme',
  geminiVoice: '', geminiVoiceB: '', geminiModel: 'gemini-3.8-flash-tts', duo: true, priority: true, debugLog: true, similarDepth: 'proche', useLearned: true, cohostName: 'Sam', cohostStyle: 'decale', cohostGender: 'auto',
  programme: true, aiPower: 'normal', aiCap: 'auto', hostPersona: '', cohostPersona: '', stationLore: '', stationPlace: '', loreLevel: 15, duoRelation: '', hostVoiceNote: '', cohostVoiceNote: '', hostAccent: '', cohostAccent: '', hostCities: null, hostLore: '', cohostLore: '', hostPicks: 15, castGuests: true, presetRev: 0,
  // 2.45 : « de quoi ils parlent », cinq parts en pourcentages qui font 100 (voir MIX_KEYS). null : pas encore réglé.
  // Les dosages (interludes, hostPicks, loreLevel en % ; guestFreq en minutes) sont des nombres ; les anciens crans
  // (« parfois », « rare »…) restent compris, dans une sauvegarde ou une équipe enregistrée.
  talkMix: null,
  // 2.47 : la formule d'émission à l'antenne (voir FORMULA_PACKS). Vide : pas encore rattachée.
  formula: '',
  // 2.50 : les personnages de l'équipe, créés dans l'onglet Animateurs (voir castClean). teamCast, plus haut : l'équipe
  // livrée dont venaient les personnages avant la 2.50, lue seulement pour les recopier (migrateCast).
  cast: [],
  // voiceChosen : l'auditeur a choisi lui-même son moteur de voix ; voiceOffered : la bascule lui a déjà été proposée.
  // powerOffered (2.66.0) : la puissance Normale a déjà été proposée, à l'arrivée d'une clé payante en mode Économe.
  voiceChosen: false, voiceOffered: false, powerOffered: false,
  // 2.52 : ce que l'IA peut créer en carte blanche (familles de thèmes, sujets, valeurs de cases) : 'off', 'review'
  // (les familles attendent l'accord de l'auditeur) ou 'free'. Voir mdj-themes.js.
  themeCreate: 'review',
  // 2.58 : annonces « Au choix de l'IA » : 'formule' (elle choisit le moment ; le contenu et les interludes suivent la
  // formule) ou 'libre' (carte blanche : le moment, la forme et le contenu).
  iaFreedom: 'formule'
};
const DEFAULT_SEL = {
  style: 'rock', sub: 'all', moment: 'route', energy: 3, mood: null, era: 'all', prompt: '',
  mode: 'continu', duration: '90', until: '18:30', source: 'all', cycle: 'auto', likesMix: 'off', curve: null, seed: null,
  // 2.63.0 : clips vidéo (« any » peu importe, « prefer » de préférence, « only » uniquement).
  clips: 'any',
  // 2.77.8 : notoriété des titres, de 0 (peu connus) à 100 (connus) ; 50 : mix. Voir mdj-notoriete.js.
  fame: 50,
  // Radio automatique (2.48) : source « auto », avec son format et la liberté laissée aux animateurs.
  // 2.49 : subformat, le sous-format du format (null : celui d'office).
  format: 'generaliste', subformat: null, liberty: 50,
  // 2.56 : consigne de la radio automatique (« ce soir, que des groupes bretons »). Elle a le dernier mot sur le format.
  consigne: '',
  // 2.77.5 : « Diriger avec mes réglages » : les réglages du panneau s'ajoutent à la description (éteint : elle seule).
  promptPlus: false
};

let settings = clone(DEFAULT_SETTINGS);
let sel = clone(DEFAULT_SEL);
// Mes ambiances : des réglages d'Ambiance enregistrés sous un nom, à recharger d'un clic.
let savedAmb = [];
const AMB_FIELDS = ['style', 'sub', 'moment', 'energy', 'mood', 'era', 'prompt', 'mode', 'duration', 'until', 'source', 'cycle', 'likesMix', 'curve', 'seed', 'format', 'subformat', 'liberty', 'consigne', 'promptPlus', 'clips'];
const ambSnap = (x) => { const o = {}; for (const k of AMB_FIELDS) o[k] = x[k] === undefined ? DEFAULT_SEL[k] : x[k]; return o; };
// 2.77.9 : le choix des clips vidéo est gardé aussi. Une ambiance ou une émission enregistrée avant ne le connaît pas : le
// choix du panneau reste, et elle est reconnue sans lui.
const ambLoad = (x) => { const o = clone(ambSnap(x)); if (x.clips === undefined) delete o.clips; return o; };
const sameAmb = (a, b) => AMB_FIELDS.every((k) => (k === 'clips' && (a[k] === undefined || b[k] === undefined)) || JSON.stringify(a[k] ?? DEFAULT_SEL[k] ?? null) === JSON.stringify(b[k] ?? DEFAULT_SEL[k] ?? null));
let learn = { skips: {}, skipNames: {}, recent: [] };
let cache = {};
// hasKey : une IA peut écrire les textes (clé Claude, ou clé Gemini). hasClaude : clé Claude seule.
let hasKey = false;
let hasClaude = false;
const syncTextKey = () => { hasKey = hasClaude || hasGemini; };
let hasGemini = false;
// Deux clés Gemini : la gratuite (geminiKey) et la payante en relais (geminiKey2).
let hasGemini1 = false;
let hasGemini2 = false;
// Sources à clé facultatives : Last.fm (tags, audience, artistes proches) et Discogs (éditions, crédits).
let hasLastfm = false;
let hasDiscogs = false;
// Concerts : Setlist.fm (ce qui est joué sur scène). Les prochaines dates passent par la recherche Google de Gemini
// (réglage « concerts », 2.43) ; hadTicketmaster : une clé Ticketmaster était enregistrée, elle vient d'être effacée.
let hasSetlist = false;
let hadTicketmaster = false;
// 2.45 : anciens réglages du contenu convertis en pourcentages au démarrage (pour le journal et un message, une fois).
let mixMigrated = null;
// Des réglages existaient déjà au chargement (mise à jour, pas installation neuve).
let settingsExisted = false;
// Dosages qui acceptent un ancien cran (texte) ou un nombre.
const DOSE_KEYS = ['interludes', 'hostPicks', 'guestFreq', 'loreLevel'];
let likes = { at: 0, items: [] };
let likedKeys = new Set();
let likedIds = new Set();
let meta = {};
let likesLoading = false;
let classifying = 0;
let session = null;
// 2.77.9 : « Enregistrer en playlist » pendant une émission : la liste se prépare à part, l'antenne continue.
let playlistJob = null;
// Ce travail est-il encore attendu ? L'émission du moment, ou la playlist en préparation.
const alive = (s) => !!s && (session === s || playlistJob === s);
let ps = {};
// 2.77.9 : quand le lecteur a donné son état pour la dernière fois.
let psAt = 0;
let bridgeReady = false;
let tab = 'ambiance';
let starting = false;

// Pendant l'import d'une sauvegarde, plus aucune écriture (sauf le journal) jusqu'au rechargement :
// un réglage enregistré à ce moment écraserait ce qui vient d'être importé.
let importing = false;
function store(obj) {
  if (importing && !(obj && Object.keys(obj).length === 1 && 'debugLog' in obj)) return;
  try { chrome.storage.local.set(obj); } catch (e) { /* contexte de l'extension invalide */ }
}

// ===================================================== journal technique
// Garde les derniers évènements dans ce navigateur (jamais les clés API), pour comprendre
// ce qui s'est passé : à télécharger ou copier depuis Réglages › Journal technique.
const DEBUG_MAX = 4000;
let dbgBuf = [];
let dbgDirty = false;
// 2.70.1 (demande de Luc, 12 décembre) : le texte entier de chaque intervention et la demande envoyée à Gemini sont
// gardés en entier (jusqu'à 6 000 signes) ; le reste est coupé à 220 signes, comme avant.
const FULL_LOG_KEYS = new Set(['texte_complet', 'demande']);
function short(v) {
  try {
    return JSON.stringify(v, (k, x) => {
      if (x instanceof ArrayBuffer) return '<' + x.byteLength + ' octets>';
      if (typeof x === 'string' && FULL_LOG_KEYS.has(k)) return x.length > 6000 ? x.slice(0, 6000) + '…' : x;
      if (typeof x === 'string' && x.length > 220) return x.slice(0, 220) + '…';
      if (typeof x === 'number' && !Number.isInteger(x)) return Math.round(x * 100) / 100;
      return x;
    });
  } catch (e) { return String(v); }
}
function dlog(cat, msg, data) {
  try {
    if (settings && settings.debugLog === false) return;
    const d = new Date();
    const line = d.toTimeString().slice(0, 8) + '.' + String(d.getMilliseconds()).padStart(3, '0') +
      ' [' + cat + '] ' + msg + (data === undefined ? '' : ' ' + short(data));
    dbgBuf.push(line);
    if (dbgBuf.length > DEBUG_MAX + 300) dbgBuf = dbgBuf.slice(-DEBUG_MAX);
    dbgDirty = true;
  } catch (e) { /* ignore */ }
}
// Le journal (jusqu'à 4 000 lignes, près d'1 Mo) est réécrit en entier à chaque enregistrement : une fois
// toutes les 30 s suffit, plus à la fermeture de la page. L'export lit le journal en mémoire, toujours à jour.
setInterval(() => { if (dbgDirty) { dbgDirty = false; store({ debugLog: dbgBuf.slice(-DEBUG_MAX) }); } }, 30000);
window.addEventListener('pagehide', () => { if (dbgDirty) store({ debugLog: dbgBuf.slice(-DEBUG_MAX) }); });
document.addEventListener('visibilitychange', () => { if (document.hidden && dbgDirty) { dbgDirty = false; store({ debugLog: dbgBuf.slice(-DEBUG_MAX) }); } });
// 2.60.0 : « ResizeObserver loop… » est un avertissement sans gravité du navigateur (une mise en page qui se reprend),
// pas une erreur de Mood DJ : il n'encombre plus le journal.
const HARMLESS_ERRORS = /ResizeObserver loop/i;
window.addEventListener('error', (e) => { if (!HARMLESS_ERRORS.test(String(e.message || ''))) dlog('erreur', (e.message || 'erreur') + (e.filename ? ' @' + String(e.filename).split('/').pop() + ':' + e.lineno : '')); });
window.addEventListener('unhandledrejection', (e) => dlog('erreur', 'promesse rejetée : ' + ((e.reason && e.reason.message) || String(e.reason))));
function snapshot() {
  const s = session;
  return {
    vid: ps.videoId, t: ps.time, dur: ps.duration, pause: ps.paused, etat: ps.state, pub: ps.ad, held: !!ps.held,
    audio: ps.audio, gain: ps.gain, vol: ps.volume, voixVol: ps.voiceVol, muet: ps.muted,
    session: s ? s.status : 'aucune', titre: s && s.current ? s.current.title : '', file: s ? s.queue.length : 0,
    annonce: s ? !!s.announcing : false, interlude: s ? !!s.inInterlude : false, enchainement: s ? !!s.advancing : false
  };
}
function debugText() {
  const head = [
    'Journal technique Mood DJ ' + VERSION + ' — exporté le ' + new Date().toLocaleString('fr-FR'),
    'Navigateur : ' + navigator.userAgent,
    'Clés : Claude ' + (hasClaude ? 'oui' : 'non') + ' · Gemini ' + (hasGemini ? 'oui' : 'non'),
    'Réglages : ' + short(settings),
    'État actuel : ' + short(snapshot()),
    '----'
  ];
  return head.concat(dbgBuf.slice(-DEBUG_MAX)).join('\n');
}
function downloadDebug() {
  try {
    const blob = new Blob([debugText()], { type: 'text/plain;charset=utf-8' });
    const a = document.createElement('a');
    const d = new Date();
    const stamp = d.getFullYear() + String(d.getMonth() + 1).padStart(2, '0') + String(d.getDate()).padStart(2, '0') + '-' +
      String(d.getHours()).padStart(2, '0') + String(d.getMinutes()).padStart(2, '0');
    a.href = URL.createObjectURL(blob);
    a.download = 'mood-dj-journal-' + stamp + '.txt';
    document.body.appendChild(a);
    a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 2000);
    toast('Journal téléchargé : ' + a.download + '. Tu peux l’envoyer par mail en racontant ce qui s’est passé.');
  } catch (e) { toast('Téléchargement impossible : ' + e.message); }
}
async function copyDebug() {
  try { await navigator.clipboard.writeText(debugText()); toast('Journal copié : colle-le dans ton mail en racontant ce qui s’est passé.'); }
  catch (e) { toast('Copie impossible ici : utilise « Télécharger ».'); }
}
function markProblem() {
  dlog('SIGNAL', '========== Souci signalé par l\'utilisateur ==========', snapshot());
  store({ debugLog: dbgBuf.slice(-DEBUG_MAX) });
  toast('Moment noté dans le journal technique. Pense à le télécharger dans Réglages.');
}

// ======================================================== sauvegarde
// Exporter : un fichier avec les réglages, les J'aime classés, les découvertes et les mémoires des
// animateurs (jamais les clés API ni le journal). Importer : le même fichier, par exemple sur un autre
// ordinateur.
const BACKUP_KEYS = ['settings', 'sel', 'savedAmbiances', 'showHistory', 'learn', 'resolveCache', 'likes', 'trackMeta', 'learnedCat', 'artistCache', 'wikiCache', 'toldCache', 'airJournal', 'dataVersion', 'customStyles', 'customSubs', 'hostMemory', 'hostTeams', 'showFormulas', 'hostProfiles', 'loreProfiles', 'pickLog', 'airLog', 'themeStore'];
// Celles qui sont des listes ; les autres sont des objets, sauf dataVersion (un nombre).
const BACKUP_LISTS = ['savedAmbiances', 'showHistory', 'learnedCat', 'airJournal', 'customStyles', 'customSubs', 'hostProfiles', 'loreProfiles', 'pickLog'];
async function exportData() {
  try {
    const all = await chrome.storage.local.get(BACKUP_KEYS);
    const out = { format: 'mood-dj-sauvegarde', version: VERSION, origine: 'extension', exporteLe: new Date().toISOString(), donnees: {} };
    for (const k of BACKUP_KEYS) if (all[k] !== undefined) out.donnees[k] = all[k];
    const blob = new Blob([JSON.stringify(out)], { type: 'application/json' });
    const a = document.createElement('a');
    const d = new Date();
    a.href = URL.createObjectURL(blob);
    a.download = 'mood-dj-sauvegarde-' + d.getFullYear() + String(d.getMonth() + 1).padStart(2, '0') + String(d.getDate()).padStart(2, '0') + '.json';
    document.body.appendChild(a);
    a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 2000);
    const n = (out.donnees.trackMeta ? Object.keys(out.donnees.trackMeta).length : 0);
    toast('Sauvegarde prête : ' + a.download + ' (' + n + ' titres classés, ' + ((out.donnees.learnedCat || []).length) + ' découvertes). Les clés API n\'y sont pas.', null, 8000);
    dlog('sauvegarde', 'export', { titres_classes: n, decouvertes: (out.donnees.learnedCat || []).length, octets: blob.size });
  } catch (e) { toast('Export impossible : ' + e.message); }
}
async function importData(file) {
  if (session && session.status !== 'ended') { toast("Arrête la sélection en cours avant d'importer une sauvegarde."); return; }
  try {
    const j = JSON.parse(await file.text());
    if (!j || j.format !== 'mood-dj-sauvegarde' || !j.donnees || typeof j.donnees !== 'object') throw new Error("ce fichier n'est pas une sauvegarde Mood DJ");
    const obj = {};
    for (const k of BACKUP_KEYS) if (j.donnees[k] !== undefined) obj[k] = j.donnees[k];
    // Réglages : un réglage connu garde son type (un fichier modifié ne peut pas y glisser n'importe quoi).
    if (obj.settings && typeof obj.settings === 'object') {
      for (const k of Object.keys(obj.settings)) {
        const def = DEFAULT_SETTINGS[k];
        if (def === undefined || def === null) continue;
        if (DOSE_KEYS.includes(k) && typeof obj.settings[k] === 'string') continue;
        if (Array.isArray(def) ? !Array.isArray(obj.settings[k]) : typeof obj.settings[k] !== typeof def) delete obj.settings[k];
      }
    } else delete obj.settings;
    // 2.77.9 : une partie abîmée du fichier est laissée de côté, elle ne remplace pas ce qui est déjà là.
    for (const k of Object.keys(obj)) {
      if (BACKUP_LISTS.includes(k) ? !Array.isArray(obj[k]) : k === 'dataVersion' ? !(Number(obj[k]) > 0) : !isObj(obj[k])) delete obj[k];
    }
    if (obj.learnedCat) obj.learnedCat = cleanLearned(obj.learnedCat);
    if (obj.likes) obj.likes = cleanLikes(obj.likes);
    if (obj.learn) obj.learn = cleanLearn(obj.learn);
    if (!Object.keys(obj).length) throw new Error('la sauvegarde est vide');
    importing = true;
    await chrome.storage.local.set(obj);
    dlog('sauvegarde', 'import', { depuis: j.origine || '?', version: j.version || '?', du: j.exporteLe || '?', elements: Object.keys(obj) });
    store({ debugLog: dbgBuf.slice(-DEBUG_MAX) });
    toast('Sauvegarde importée (' + (j.origine || 'Mood DJ') + ' ' + (j.version || '') + '). Rechargement…', null, 4000);
    setTimeout(() => location.reload(), 1500);
  } catch (e) { importing = false; toast('Import impossible : ' + e.message, null, 8000); }
}
function backupCard() {
  const file = h('input', { type: 'file', accept: 'application/json,.json', style: { display: 'none' }, onchange: (e) => { const f = e.target.files && e.target.files[0]; if (f) importData(f); e.target.value = ''; } });
  return h('div', { class: 'card' },
    h('h2', { class: 'label white' }, 'Sauvegarde'),
    h('div', { class: 'muted' }, "Un fichier avec tes réglages, tes J'aime classés, tes découvertes et la mémoire des animateurs, pour les garder ou les reprendre sur un autre ordinateur. Les clés API ne sont jamais dans le fichier."),
    h('div', { class: 'btns' },
      h('button', { class: 'btn small', type: 'button', onclick: () => exportData() }, 'Exporter'),
      h('button', { class: 'btn small', type: 'button', onclick: () => file.click() }, 'Importer'),
      file));
}

// 2.77.9 : une donnée abîmée est laissée de côté, le reste se charge. Avant, une seule ligne illisible arrêtait tout : la
// liste noire, l'ambiance et l'état des clés gardaient leurs valeurs de départ, et pouvaient être écrasés ensuite.
const isObj = (x) => !!x && typeof x === 'object' && !Array.isArray(x);
const cleanLearned = (l) => (Array.isArray(l) ? l.filter((r) => Array.isArray(r) && typeof r[0] === 'string' && r[0] && typeof r[1] === 'string' && r[1]) : []);
const cleanLikes = (x) => ({ at: Number(x && x.at) || 0, items: x && Array.isArray(x.items) ? x.items.filter((i) => isObj(i) && i.v) : [] });
function cleanLearn(x) {
  const l = Object.assign({ skips: {}, skipNames: {}, recent: [] }, isObj(x) ? x : {});
  for (const k of ['skips', 'skipNames', 'skipAt', 'banned', 'disliked', 'plays', 'asianArtists']) if (k in l && !isObj(l[k])) l[k] = {};
  if (!Array.isArray(l.recent)) l.recent = [];
  return l;
}
// Une étape du chargement : si elle échoue, elle est notée au journal et les autres continuent.
function loadPart(name, fn) {
  try { fn(); } catch (e) { dlog('session', 'chargement : ' + name + ' illisible, laissé de côté (' + e.message + ')'); }
}
async function loadAll() {
  const d = await chrome.storage.local.get(['keyHealth', 'lastfmPause', 'settings', 'sel', 'learn', 'resolveCache', 'apiKey', 'likes', 'trackMeta', 'elevenKey', 'geminiKey', 'geminiKey2', 'debugLog', 'learnedCat', 'artistCache', 'wikiCache', 'dataVersion', 'toldCache', 'airJournal', 'savedAmbiances', 'lastfmKey', 'discogsToken', 'setlistfmKey', 'ticketmasterKey', 'hostTeams', 'showFormulas', 'showHistory', 'customStyles', 'customSubs', 'hostMemory', 'hostProfiles', 'loreProfiles', 'pickLog', 'airLog', 'aiUsage', 'themeStore', 'airStats', 'aiCount']);
  if (Array.isArray(d.debugLog)) dbgBuf = d.debugLog.filter(Boolean).slice(-DEBUG_MAX);
  loadPart('historique', () => { showHistory = Array.isArray(d.showHistory) ? d.showHistory.filter((x) => x && x.id && Array.isArray(x.tracks)) : []; });
  hasSetlist = !!d.setlistfmKey;
  // 2.43 : Ticketmaster est retiré. Sa clé ne sert plus à rien : elle est effacée de ce navigateur.
  hadTicketmaster = !!d.ticketmasterKey;
  if (hadTicketmaster) { try { chrome.storage.local.remove('ticketmasterKey'); } catch (e) { /* ignore */ } }
  hasLastfm = !!d.lastfmKey;
  lastfmPause = d.lastfmPause && typeof d.lastfmPause === 'object' ? d.lastfmPause : { until: 0 };
  hasDiscogs = !!d.discogsToken;
  loadPart('ambiances enregistrées', () => { savedAmb = Array.isArray(d.savedAmbiances) ? d.savedAmbiances.filter((a) => a && a.name && a.sel) : []; });
  wikiCache = d.wikiCache && typeof d.wikiCache === 'object' ? d.wikiCache : {};
  toldCache = d.toldCache && typeof d.toldCache === 'object' ? d.toldCache : {};
  loadPart('journal d’antenne', () => { airJournal = cleanJournal(d.airJournal); });
  loadPart('équipes', () => { teamStore = cleanTeams(d.hostTeams); });
  loadPart('formules', () => { formulaStore = cleanFormulas(d.showFormulas); });
  loadPart('mémoires des animateurs', () => { hostProfiles = Array.isArray(d.hostProfiles) ? d.hostProfiles.filter((x) => x && typeof x.name === 'string' && x.name).map((x) => Object.assign(x, { memories: cleanMemories(x.memories) })) : []; });
  loadPart('univers', () => { loreProfiles = Array.isArray(d.loreProfiles) ? d.loreProfiles.filter((x) => x && typeof x.name === 'string' && x.name).map((x) => Object.assign(x, { events: cleanMemories(x.events) })) : []; });
  loadPart('mémoire des animateurs', () => {
    const hm = d.hostMemory && typeof d.hostMemory === 'object' ? d.hostMemory : {};
    hostMemory = { A: cleanMemories(hm.A), B: cleanMemories(hm.B), L: cleanMemories(hm.L) };
  });
  loadPart('choix des animateurs', () => { pickLog = Array.isArray(d.pickLog) ? d.pickLog.filter((x) => x && typeof x.title === 'string').slice(-40) : []; });
  loadPart('interventions', () => {
    airLog = cleanAirLog(d.airLog);
    // 2.78.1 : les arrivées au micro d'avant n'étaient pas datées : une première semaine de repos.
    if (d.airLog && !airLog.entree) { airLog.entree = Date.now(); store({ airLog }); }
  });
  // 2.52 : ce que l'IA a créé (familles de thèmes, sujets, valeurs de cases), voir mdj-themes.js.
  loadPart('thèmes', () => { themeStore = cleanThemeStore(d.themeStore); });
  aiUsage = d.aiUsage && typeof d.aiUsage === 'object' ? d.aiUsage : null;
  // 2.72.0 : les interventions des sept derniers jours et les demandes à l'IA par émission (bilan d'antenne).
  loadPart('bilan d’antenne', () => { airStats = cleanStats(d.airStats); });
  loadPart('demandes à l’IA', () => { aiCount = cleanAiCount(d.aiCount); });
  learned = cleanLearned(d.learnedCat);
  artistCache = isObj(d.artistCache) && isObj(d.artistCache.pages) ? Object.assign({ names: {} }, d.artistCache) : { names: {}, pages: {} };
  loadPart('réglages', () => {
    settings = Object.assign(clone(DEFAULT_SETTINGS), d.settings || {});
    // 2.45 : une installation mise à jour garde son émission, ses anciens réglages sont convertis une fois.
    const hadSettings = !!(d.settings && typeof d.settings === 'object' && Object.keys(d.settings).length);
    const oldMix = hadSettings ? { bavardage: settings.chat, curseur: settings.chatMix, anecdotes: settings.anecdotes, jeux: settings.games } : null;
    settingsExisted = hadSettings;
    // 2.65.1 : un nouvel utilisateur (aucun réglage enregistré) démarre économe (Luc : avec une clé gratuite, il serait
    // « siphonné en moins de deux » et ne pourrait pas tester l'extension). Ce qui coûte le plus d'IA est éteint au
    // départ : puissance « Économe » (le modèle le plus léger, textes courts, ni souvenirs, ni univers, ni choix de titres
    // par les animateurs, 40 textes et 60 voix par heure au plus) ; les paroles, les prochains concerts, la pleine
    // puissance, « Au choix de l'IA » et la radio automatique l'étaient déjà. Les réglages d'un utilisateur existant ne
    // changent pas, et tout se rallume dans les réglages ; une fois choisi, le réglage est gardé.
    if (!hadSettings) {
      Object.assign(settings, NEW_USER_SETTINGS);
      store({ settings });
      dlog('session', 'nouvel utilisateur : réglages économes', NEW_USER_SETTINGS);
    }
    // 2.61.1 : un seul lecteur partout, celui de YouTube Music (choix de Luc) : sa barre n'est plus masquée en pleine
    // page par défaut. Une installation qui la masquait (l'ancien défaut) la retrouve, une fois (oneBar). Le réglage reste
    // (Réglages › Lecture et bibliothèque) pour qui préfère le mini-lecteur de Mood DJ en pleine page.
    if (hadSettings && d.settings.oneBar !== true) {
      settings.hideYtBar = false;
      settings.oneBar = true;
      store({ settings });
    }
    if (migrateMix(hadSettings)) {
      if (hadSettings) mixMigrated = { avant: oldMix, apres: mixLine() };
      store({ settings });
    }
    // 2.22.1 : l'animateur breton n'existe plus ; il devient chaleureux (ou décalé pour le coanimateur).
    if (settings.hostStyle === 'breton') settings.hostStyle = 'chaleureux';
    if (settings.cohostStyle === 'breton') settings.cohostStyle = 'decale';
    settings.eq = Object.assign({ bass: 0, mid: 0, treble: 0 }, settings.eq || {});
  });
  loadPart('découvertes', () => mergeLearnedIntoCatalog());
  sel = Object.assign(clone(DEFAULT_SEL), isObj(d.sel) ? d.sel : {});
  sel.prompt = typeof sel.prompt === 'string' ? sel.prompt : '';
  sel.consigne = typeof sel.consigne === 'string' ? sel.consigne : '';
  learn = cleanLearn(d.learn);
  cache = isObj(d.resolveCache) ? d.resolveCache : {};
  hasClaude = !!d.apiKey;
  loadPart('ancienne voix', () => {
    // 2.3 : ElevenLabs n'est plus proposé. Sa clé est effacée de ce navigateur et la voix passe sur Gemini.
    if (d.elevenKey || settings.voiceEngine === 'eleven' || 'elevenVoiceId' in settings || 'elevenModel' in settings) {
      if (d.elevenKey) { try { chrome.storage.local.remove('elevenKey'); } catch (e) { /* ignore */ } }
      const wasEleven = settings.voiceEngine === 'eleven';
      if (wasEleven) settings.voiceEngine = d.geminiKey ? 'gemini' : 'systeme';
      delete settings.elevenVoiceId; delete settings.elevenVoiceName; delete settings.elevenModel;
      if (d.elevenKey || wasEleven) elevenRemoved = { cle_effacee: !!d.elevenKey, voix: settings.voiceEngine };
      store({ settings });
    }
  });
  hasGemini1 = !!d.geminiKey;
  hasGemini2 = !!d.geminiKey2;
  hasGemini = hasGemini1 || hasGemini2;
  syncTextKey();
  // 2.77.2 : l'état des clés d'IA, tenu par le service (mdj-bilan.js).
  loadPart('état des clés', () => noteKeyPrints(d));
  keyHealth = d.keyHealth && typeof d.keyHealth === 'object' ? d.keyHealth : {};
  likes = cleanLikes(d.likes);
  meta = isObj(d.trackMeta) ? d.trackMeta : {};
  loadPart('titres classés', () => {
    // 2.2 : « Rap » et « Hip-hop » sont séparés. Les titres classés « rap » avant la séparation
    // sont revus une fois : par Claude s'il y a une clé (reclassement en arrière-plan),
    // sinon d'après l'année (avant 2004 : hip-hop). Les titres du catalogue intégré suivent seuls.
    if ((Number(d.dataVersion) || 0) < 22) {
      let toClaude = 0;
      let byYear = 0;
      for (const k of Object.keys(meta)) {
        const m = meta[k];
        if (!m || m.s !== 'rap') continue;
        if (hasKey) { delete meta[k]; toClaude++; } else if (m.y && m.y < 2004) { m.s = 'hiphop'; byYear++; }
      }
      for (const r of learned) if (r[2] === 'rap' && r[5] && r[5] < 2004) { r[2] = 'hiphop'; byYear++; }
      store({ trackMeta: meta, learnedCat: learned, dataVersion: 22 });
      mergeLearnedIntoCatalog();
      if (toClaude || byYear) dataMigration = { toClaude, byYear };
    }
  });
  loadPart('J’aime', () => indexLikes());
  customStyles = Array.isArray(d.customStyles) ? d.customStyles.filter((x) => x && x.id && x.label) : [];
  customSubs = Array.isArray(d.customSubs) ? d.customSubs.filter((x) => x && x.id && x.style && x.label) : [];
  loadPart('styles', () => applyStyleSet());
  // 2.77.9 : les zaps s'oublient avec le temps.
  loadPart('zaps', () => { if (fadeSkips(Date.now())) saveLearn(); });
}
let dataMigration = null;

// Liste des styles (retirés, ajoutés) et catalogue qui va avec.
function applyStyleSet() {
  C.setStyleSet(settings.hiddenStyles || [], customStyles, customSubs);
  const ok = new Set(C.STYLES.map((s) => s.id));
  CATALOG.length = 0;
  for (const t of BASE_CATALOG) if (ok.has(t.style)) CATALOG.push(t);
  const extra = C.parseCatalog(customStyles.concat(customSubs).map((cs) => (cs.tracks || []).join('\n')).join('\n'));
  for (const t of extra) if (ok.has(t.style)) CATALOG.push(t);
  CAT_BY_KEY.clear();
  for (const t of CATALOG) if (!CAT_BY_KEY.has(t.key)) CAT_BY_KEY.set(t.key, t);
  mergeLearnedIntoCatalog();
}
// Styles et sous-styles connus, pour l'IA qui classe tes titres.
const styleGuideText = () => C.STYLES.filter((s) => s.id !== 'all')
  .map((s) => s.id + ' : ' + (s.subs.length ? s.subs.map((x) => x[0] + (String(x[1]).toLowerCase() !== x[0] ? ' (' + x[1] + ')' : '')).join(', ') : '(aucun sous-style)'))
  .join('\n') + '\nautre : (aucun sous-style)';
let elevenRemoved = null;

const saveSettings = debounce(() => store({ settings }), 300);
const saveSel = debounce(() => store({ sel }), 400);
const saveMeta = debounce(() => store({ trackMeta: meta }), 1500);
const saveLearn = debounce(() => store({ learn }), 1000);
const saveCache = debounce(() => {
  const keys = Object.keys(cache);
  if (keys.length > 2500) {
    keys.sort((a, b) => (cache[a].at || 0) - (cache[b].at || 0));
    for (const k of keys.slice(0, keys.length - 2000)) delete cache[k];
  }
  store({ resolveCache: cache });
}, 2000);

// 2.66.0 : une clé vient d'être enregistrée. Plus rien ne s'allume d'office (Luc : avec une clé gratuite, Mood DJ n'est
// qu'une démonstration, volontairement bridée pour ménager la clé ; la version complète demande une clé payante). Avant,
// la première clé Gemini faisait passer aux voix Gemini : c'est ce qui use le plus une clé gratuite (une voix par
// intervention). Un seul message propose ce qui débride, une fois :
//  - firstGemini : première clé Gemini, et la voix de l'ordinateur n'a pas été choisie exprès → les voix Gemini et le duo ;
//  - paid ('claude' ou 'gemini') : une clé payante, en puissance Économe → la puissance Normale.
// L'auditeur garde la main : rien ne change s'il ne touche pas au bouton, et tout reste dans les réglages. Les phrases
// valent aussi au chargement (offerOnLoad), quand les clés ont été saisies sans onglet YouTube Music ouvert.
// 2.66.1 : la page des clés s'ouvre dans un autre onglet. Le message partait sur l'onglet YouTube Music resté derrière,
// s'effaçait avant qu'on y revienne, et ne revenait plus (déjà « proposé ») : Luc ne l'a jamais vu. Onglet caché, la
// proposition attend (pendingOffer, les clés arrivées entre-temps réunies) et s'affiche au retour sur l'onglet ; elle
// ne compte comme faite qu'une fois affichée.
let pendingOffer = null;
const OFFER_MS = 30000;
function offerAfterKey(o) {
  const voice = !!o.firstGemini && settings.voiceEngine === 'systeme' && !settings.voiceChosen;
  const power = !!o.paid && aiPower() === 'eco' && !settings.powerOffered;
  if (!voice && !power) return false;
  if (typeof document !== 'undefined' && document.hidden) {
    const was = pendingOffer;
    pendingOffer = { firstGemini: !!(o.firstGemini || (was && was.firstGemini)), paid: o.paid || (was && was.paid) || '' };
    if (!was) dlog('session', 'clé d’IA : proposition gardée pour le retour sur l’onglet', { voix_gemini: voice, puissance_normale: power });
    return false;
  }
  pendingOffer = null;
  if (voice) settings.voiceOffered = true;
  if (power) settings.powerOffered = true;
  saveSettings();
  dlog('session', 'clé d’IA : débridage proposé', { cle_payante: o.paid || 'non', voix_gemini: voice, puissance_normale: power });
  const toVoices = () => { settings.voiceEngine = 'gemini'; settings.voiceChosen = true; };
  const toNormal = () => { settings.aiPower = 'normal'; };
  const done = (msg) => { saveSettings(); render(); toast(msg); };
  if (voice && power) {
    toast('Ta clé est payante, mais Mood DJ reste volontairement bridé : puissance Économe et voix de l’ordinateur, sans duo.',
      { label: 'Tout débrider', fn: () => { toVoices(); toNormal(); done('Puissance Normale et voix Gemini activées.'); } }, OFFER_MS);
  } else if (power) {
    toast('Ta clé est payante, mais Mood DJ reste volontairement bridé, en puissance Économe. Pour la version complète, passe en Normale ou en Pleine puissance.',
      { label: 'Passer en Normale', fn: () => { toNormal(); done('Puissance Normale activée.'); } }, OFFER_MS);
  } else {
    toast(hasGemini1
      ? 'Ta clé Gemini est là, mais la voix de l’ordinateur reste au micro, sans duo, pour ménager une clé gratuite : chaque voix Gemini compte une requête de plus.'
      : 'Ta clé Gemini est là, mais la voix de l’ordinateur reste au micro, sans duo : chaque voix Gemini est facturée par Google.',
    { label: 'Passer aux voix Gemini', fn: () => { toVoices(); done('Voix Gemini activées.'); } }, OFFER_MS);
  }
  return true;
}
// Au chargement : les clés ont pu être saisies sans onglet YouTube Music ouvert (ou avant la 2.36, pour Gemini). Même
// proposition, une seule fois.
function offerOnLoad() {
  return offerAfterKey({ firstGemini: hasGemini && !settings.voiceOffered, paid: hasClaude ? 'claude' : hasGemini2 ? 'gemini' : '' });
}
// Retour sur l'onglet YouTube Music : la proposition gardée s'affiche, une seconde plus tard (le temps de voir la page).
function offerWhenVisible() {
  if (!pendingOffer || document.hidden) return;
  const o = pendingOffer;
  setTimeout(() => { if (!document.hidden && pendingOffer === o) offerAfterKey(o); }, 1000);
}
try { document.addEventListener('visibilitychange', offerWhenVisible); } catch (e) { /* ignore */ }
try {
  chrome.storage.onChanged.addListener((changes, area) => {
    // 2.77.2 : une clé refusée, rechargée ou vérifiée (service) : bandeau et Réglages à jour, et une ligne au journal.
    for (const k of ['apiKey', 'geminiKey', 'geminiKey2']) if (area === 'local' && changes[k]) noteKeyPrints({ [k]: changes[k].newValue });
    if (area === 'local' && changes.keyHealth) { keyHealthChanged(changes.keyHealth.oldValue, changes.keyHealth.newValue); render(); }
    if (area === 'local' && changes.apiKey) { const had = hasClaude; hasClaude = !!changes.apiKey.newValue; syncTextKey(); if (!had && hasClaude) offerAfterKey({ paid: 'claude' }); render(); }
    // Consommation du jour, tenue par le service : affichée au prochain affichage des Réglages.
    if (area === 'local' && changes.aiUsage) aiUsage = changes.aiUsage.newValue || null;
    if (area === 'local' && changes.geminiKey) { const had = hasGemini; hasGemini1 = !!changes.geminiKey.newValue; hasGemini = hasGemini1 || hasGemini2; syncTextKey(); if (!had && hasGemini) offerAfterKey({ firstGemini: true }); render(); }
    if (area === 'local' && changes.lastfmKey) { hasLastfm = !!changes.lastfmKey.newValue; lastfmPause = { until: 0 }; store({ lastfmPause }); render(); }
    if (area === 'local' && changes.setlistfmKey) { hasSetlist = !!changes.setlistfmKey.newValue; render(); }
    if (area === 'local' && changes.discogsToken) { hasDiscogs = !!changes.discogsToken.newValue; render(); }
    if (area === 'local' && changes.geminiKey2) { const had = hasGemini; const hadPaid = hasGemini2; hasGemini2 = !!changes.geminiKey2.newValue; hasGemini = hasGemini1 || hasGemini2; syncTextKey(); offerAfterKey({ firstGemini: !had && hasGemini, paid: !hadPaid && hasGemini2 ? 'gemini' : '' }); render(); }
  });
} catch (e) { /* ignore */ }
