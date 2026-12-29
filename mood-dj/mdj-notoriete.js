// Mood DJ — panneau et moteur DJ (monde isolé de l’extension) : la notoriété des titres (2.77.8).
// Les fichiers mdj-*.js puis content.js sont chargés dans l’ordre du manifest et partagent la même portée :
// une fonction d’un fichier peut appeler celle d’un autre, mais le code exécuté au chargement ne doit
// utiliser que ce qui est défini dans les fichiers précédents (vérifié par tests/split.test.js).
'use strict';
// Luc, 29 décembre : « j'ai l'impression que l'extension via l'ia va chercher des titres pas connu à chaque fois. ou à
// tendance à éviter les titres connu ? peut être ajouter une option pour choisir si on veut des titres pas connu, mix, ou
// titre connu ? peut être un réglage via une scroll bar ? » Son journal : la source « Similaires » tirait ses artistes au
// hasard, sans regarder leur audience (3 titres sur 47 dans le catalogue intégré) ; l'IA, elle, choisissait surtout des
// titres connus (10 sur 11). Maquette validée : un curseur à cinq crans sous « Source des titres », sur « Mix » au départ.
//
// sel.fame : 0 (peu connus), 25, 50 (mix), 75, 100 (connus). C'est une part visée, tenue au fil des titres :
//  - Similaires : les artistes à explorer sont pris selon leur audience, lue sur YouTube Music (nextSimArtist) ;
//  - toutes les sources : le choix du prochain titre penche d'un côté ou de l'autre (fameCtx, C.scoreTrack) ;
//  - l'IA (description, choix des animateurs, titres des invités) reçoit la même consigne (background.js, fameLine).
// La radio automatique n'est pas concernée : son format (« Tubes de toujours », « Indé »…) dit déjà ce qu'elle passe.
const FAME_STEPS = [0, 25, 50, 75, 100];
const FAME_NAMES = { 0: 'Peu connus', 25: 'Plutôt peu connus', 50: 'Mix', 75: 'Plutôt connus', 100: 'Connus' };
const FAME_NOTES = { 0: 'Presque que des titres peu connus', 25: 'Environ 1 titre connu sur 4', 50: 'Environ 1 titre connu sur 2', 75: 'Environ 3 titres connus sur 4', 100: 'Presque que des titres connus' };
// Un artiste est « connu » à partir de dix millions d'auditeurs par mois sur YouTube Music. Un million (2.77.8) était trop
// bas : ce chiffre compte aussi les Shorts et les vidéos de fans (journal du 29 décembre, 19 h 48 : des reprises au piano à
// 3,9 M, Hans Zimmer à 366 M ; 13 artistes sur 17 passaient pour connus, 5 à dix millions).
const FAME_KNOWN = 1e7;
// La part visée se tient sur les huit derniers titres, avec un peu de hasard : deux titres connus de suite restent
// possibles sur « Mix » (Luc préfère ce qui est naturel à ce qui est mécanique).
const FAME_WINDOW = 8;
const FAME_LOOSE = 1.2;
const FAME_PULL = 4;
const FAME_PULL_END = 7;

function fameStep(x) {
  const v = x === null || x === undefined || x === '' ? 50 : Number(x);
  return FAME_STEPS.includes(v) ? v : 50;
}
// Le cran de l'ambiance, ou null quand le curseur ne compte pas : radio automatique, ou « Mes J'aime » sans mélange.
function fameOf(x) {
  if (!x || isAuto(x)) return null;
  if (x.source === 'likes' && !(Number(x.likesMix) > 0) && !promptUsed(x)) return null;
  return fameStep(x.fame);
}

// Pendant une émission : la description qui demande des titres méconnus garde le dernier mot (focus.rare).
const fameNow = (s) => (s.focus && s.focus.rare ? null : fameOf(s.sel));

// ------------------------------------------------ un titre, un artiste : connu ou pas ?
// Le catalogue intégré (choisi à la main) sert de repère quand YouTube Music ne donne pas d'audience.
let fameBase = null;
function fameCatalog() {
  if (!fameBase) fameBase = { keys: new Set(BASE_CATALOG.map((t) => t.key)), artists: new Set(BASE_CATALOG.map((t) => C.artistKey(t.artist))) };
  return fameBase;
}
// L'audience d'un artiste (auditeurs par mois), celle qu'on vient de lire ou celle de sa page déjà gardée ; 0 : inconnue.
function artistAudience(name, aud) {
  if (Number(aud) > 0) return Number(aud);
  const id = artistCache.names[normName(name)];
  const p = id && artistCache.pages[id];
  return (p && Number(p.aud)) || 0;
}
function artistKnown(name, aud) {
  const a = artistAudience(name, aud);
  return a ? a >= FAME_KNOWN : fameCatalog().artists.has(C.artistKey(name));
}
// true : connu ; false : peu connu ; null : on ne sait pas (un titre de tes J'aime d'un artiste jamais croisé).
function knownOf(t) {
  if (!t) return null;
  if (typeof t.known === 'boolean') return t.known;
  if (fameCatalog().keys.has(t.key)) return true;
  if (artistKnown(t.artist, t.aud)) return true;
  return artistAudience(t.artist, t.aud) || t.learned || t.simFrom ? false : null;
}

// ------------------------------------------------ la part visée
// Sur les n derniers titres, k étaient connus : le suivant doit-il l'être ? rnd : 0 à 1 (0,5 : sans hasard).
function fameWant(step, n, k, rnd) {
  if (step <= 0) return false;
  if (step >= 100) return true;
  return (step / 100) * (n + 1) - k - 0.5 + (rnd - 0.5) * FAME_LOOSE > 0;
}
// Pour C.pickTrack : le côté voulu pour le prochain titre, d'après ceux déjà passés et prévus. Les choix des animateurs
// et des invités comptent aussi : c'est ce que l'auditeur entend.
function fameCtx(s, seq) {
  const step = fameNow(s);
  if (step === null) return null;
  const last = seq.slice(-FAME_WINDOW).map(knownOf).filter((x) => x !== null);
  return { want: fameWant(step, last.length, last.filter(Boolean).length, Math.random()), pull: step === 0 || step === 100 ? FAME_PULL_END : FAME_PULL, known: knownOf };
}

// ------------------------------------------------ Similaires : quel artiste explorer ensuite ?
// Avant : le premier de la file, tirée au hasard ; un inconnu y avait autant de chances qu'une vedette. Dans un style de
// niche, aucun artiste n'atteint ce seuil : les plus écoutés de la file comptent alors comme « connus » (rel).
const SIM_WINDOW = 12;
function nextSimArtist(s) {
  const q = s.sim.queue;
  const step = fameOf(s.sel);
  // L'artiste de départ d'un « Mix de ce titre » passe d'abord.
  if (step === null || !q.length || q[0].depth === 0) return q.shift();
  const aud = q.map((x) => artistAudience(x.name, x.aud) || (artistKnown(x.name) ? FAME_KNOWN : 0));
  if (!aud.some(Boolean)) return q.shift();
  const f = s.sim.fame || (s.sim.fame = { n: 0, k: 0 });
  const want = fameWant(step, f.n, f.k, 0.5);
  let idx = q.map((x, i) => i).filter((i) => (aud[i] >= FAME_KNOWN) === want);
  const rel = !idx.length;
  if (rel) {
    idx = q.map((x, i) => i).sort((a, b) => (want ? aud[b] - aud[a] : aud[a] - aud[b]) || a - b)
      .slice(0, Math.max(3, Math.ceil(q.length / 4))).sort((a, b) => a - b);
  }
  // Les premiers de la file (les plus proches des artistes de départ). Aux deux bouts du curseur, le plus écouté (ou le
  // moins écouté) de trois tirés au sort.
  idx = idx.slice(0, SIM_WINDOW);
  let i = idx[0];
  if (step === 0 || step === 100) i = shuffle(idx).slice(0, 3).reduce((a, b) => ((want ? aud[b] > aud[a] : aud[b] < aud[a]) ? b : a));
  return Object.assign(q.splice(i, 1)[0], { known: want, rel });
}
// L'artiste est exploré : sa page donne son audience exacte, et le compte avance.
function simArtistSeen(s, a, page) {
  const aud = Number(page && page.aud) || Number(a.aud) || 0;
  if (typeof a.known !== 'boolean') return { aud };
  if (!a.rel && aud) a.known = aud >= FAME_KNOWN;
  const f = s.sim.fame || (s.sim.fame = { n: 0, k: 0 });
  f.n++;
  if (a.known) f.k++;
  return { aud, known: a.known };
}
// Les artistes de départ (tes J'aime) penchent aussi, un peu : leurs voisins leur ressemblent.
function fameSeedBias(x, name) {
  const step = fameOf(x);
  if (step === null || step === 50) return 0;
  return artistKnown(name) === step > 50 ? Math.abs(step - 50) / 50 : 0;
}
// Pour le journal : « 31,2 M », « 450 k », « ? ».
const audText = (n) => (!n ? '?' : n >= 1e9 ? (Math.round(n / 1e8) / 10).toString().replace('.', ',') + ' Md' : n >= 1e6 ? (Math.round(n / 1e5) / 10).toString().replace('.', ',') + ' M' : n >= 1e3 ? Math.round(n / 1e3) + ' k' : String(n));

// ------------------------------------------------ pendant une émission
// Moins de min titres du côté voulu dans la réserve ? Jamais sur « Mix ».
function fameShort(s, pool, min) {
  const step = fameNow(s);
  if (step === null || step === 50) return false;
  return pool.filter((t) => !s.usedKeys.has(t.key) && !s.failedKeys.has(t.key) && knownOf(t) === step > 50).length < min;
}
// La réserve écrite par l'IA d'après une description date d'un autre cran : elle est complétée une fois, s'il n'y reste
// presque plus rien du côté voulu.
const famePoolShort = (s) => s.poolFame !== undefined && s.poolFame !== fameNow(s) && fameShort(s, s.pool, 2);
// Le curseur bouge pendant une émission : tout de suite, comme les clips, sans « Mettre à jour l'ambiance » (la musique
// ne change pas de style). Les titres déjà annoncés restent ; la suite est refaite.
async function applyFameNow() {
  const s = session;
  if (!s || !(s.status === 'playing' || s.status === 'suspended') || fameStep(s.sel.fame) === fameStep(sel.fame)) return;
  s.sel.fame = fameStep(sel.fame);
  const step = fameNow(s);
  if (step === null || s.switching) return;
  toast('Notoriété des titres : dès les prochains titres (la suite non verrouillée est refaite).', null, 5000);
  // Similaires : s'il en manque dans la réserve, d'abord quelques artistes du bon côté, puis la suite.
  if (s.sim) {
    s.sim.fame = null;
    if (fameShort(s, (s.mix || s).pool, LOOKAHEAD)) await expandSimilar(s, 7).catch(() => 0);
  }
  if (session !== s || s.switching || fameNow(s) !== step || s.status === 'ended') return;
  const cut = cutTail(s);
  dlog('session', 'notoriété changée pendant l’émission', { choix: FAME_NAMES[step], titres_refaits: cut.length });
  ensureQueue();
  render();
}

// ------------------------------------------------ le curseur (onglet Ambiance, sous « Source des titres »)
function fameSection() {
  if (fameOf(sel) === null) return null;
  const v0 = fameStep(sel.fame);
  // Le catalogue intégré contient surtout des titres connus : la ligne ne promet pas ce qu'il n'a pas.
  const noteOf = (v) => (v < 50 && sel.source === 'all' && !promptUsed(sel) ? 'Peu connus autant que possible : le catalogue a surtout des titres connus' : FAME_NOTES[v]);
  const val = h('span', { class: 'label white dose' }, FAME_NAMES[v0]);
  const note = h('div', { class: 'muted' }, noteOf(v0));
  return h('div', { class: 'section dosebox fame' },
    h('div', { class: 'row' }, h('label', { class: 'label', for: 'mdj-fame' }, 'Notoriété des titres'), val),
    h('input', {
      type: 'range', id: 'mdj-fame', min: '0', max: '100', step: '25', value: String(v0), 'aria-valuetext': tr(FAME_NAMES[v0]),
      oninput: (e) => {
        const v = fameStep(e.target.value);
        sel.fame = v;
        val.textContent = tr(FAME_NAMES[v]);
        note.textContent = tr(noteOf(v));
        e.target.setAttribute('aria-valuetext', tr(FAME_NAMES[v]));
      },
      onchange: () => { saveSel(); applyFameNow(); }
    }),
    h('div', { class: 'scale' }, h('span', null, 'Peu connus'), h('span', null, 'Mix'), h('span', null, 'Connus')),
    note,
    h('div', { class: 'muted tiphint' }, 'La part de titres connus, pour toutes les sources. Similaires choisit ses artistes selon leur audience sur YouTube Music ; l’IA suit le même réglage pour ta description et pour les choix des animateurs. C’est une cible, pas un compte exact : un style de niche a peu de vrais tubes, et le catalogue intégré contient surtout des titres connus. Une description qui demande des raretés garde le dernier mot. S’applique tout de suite à l’émission en cours. Aucune demande à l’IA en plus, sauf si tu le bouges pendant une émission : il faut parfois chercher des titres du bon côté.'));
}
