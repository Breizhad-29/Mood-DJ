// Mood DJ — panneau et moteur DJ (monde isolé de l’extension) : radio automatique (2.48).
// Chargé après mdj-sources.js et avant mdj-moteur.js (ordre de manifest.json) ; même portée que les autres fichiers.
'use strict';

// ======================================================== radio automatique
// Les animateurs tiennent toute la programmation : l'IA choisit les titres par blocs, dans l'ordre de passage, sans
// le catalogue intégré. Chaque titre arrive avec la raison de sa place, donnée aux animateurs. De temps en temps,
// selon le curseur « Liberté des animateurs », une conversation donne à l'un d'eux une envie de virage : elle est
// dite à l'antenne, signalée par une ligne cachée (« CAP : »), et le bloc suivant la suit, après les titres déjà
// annoncés.
// Chaque format : son nom, ce que l'écran en dit, ce que l'IA en reçoit, et le style qui lui ressemble le plus
// (habillage sonore, spécialiste invité, catalogue de secours).
const AUTO_FORMATS = [
  { id: 'generaliste', name: 'Généraliste', style: 'all', desc: 'De tout, toutes époques : des tubes, des classiques, quelques surprises.',
    brief: "radio généraliste : de tout, tous styles et toutes époques, des années 60 à aujourd'hui, en français et en international ; des titres que tout le monde connaît et quelques surprises" },
  { id: 'tubes', name: 'Tubes de toujours', style: 'all', desc: 'Les grands succès de chaque décennie, ceux que tout le monde fredonne.',
    brief: "radio de tubes : les grands succès populaires de chaque décennie, des années 60 aux années 2010, en français et en international ; des refrains que tout le monde connaît, en variant les décennies et les styles" },
  { id: 'rock', name: 'Rock', style: 'rock', desc: 'Du classic rock à l’indé, des années 60 à aujourd’hui.',
    brief: "radio rock : classic rock, hard rock, punk, new wave, grunge, rock indépendant, rock français, des années 60 à aujourd'hui ; des classiques et des titres moins joués" },
  { id: 'classiques6080', name: 'Classiques 60-80', style: 'all', desc: 'Les classiques : pop, rock, soul, disco, chanson.',
    brief: 'radio des années 60, 70 et 80 : pop, rock, soul, disco, funk, chanson française de ces trois décennies ; rien de sorti après 1989' },
  { id: 'generation8000', name: 'Génération 80-2000', style: 'all', desc: 'New wave, dance, britpop, R&B, variété : de 1980 à 2009.',
    brief: 'radio des années 80, 90 et 2000 : new wave, pop, dance, britpop, R&B, rap grand public, variété française ; uniquement des titres sortis entre 1980 et 2009' },
  { id: 'urbain', name: 'Rap et R&B', style: 'rap', desc: 'Rap, hip-hop, R&B, français et américain.',
    brief: "radio urbaine : rap et hip-hop français et américains, R&B, de l'âge d'or des années 90 à aujourd'hui" },
  { id: 'electro', name: 'Électro et dance', style: 'electro', desc: 'House, french touch, techno, synthwave, dance.',
    brief: "radio électro et dance : house, french touch, techno mélodique, disco-house, synthwave, dance des années 90 à aujourd'hui" },
  { id: 'jazzsoul', name: 'Jazz et soul', style: 'jazz,soul', desc: 'Jazz vocal, soul, funk, rhythm and blues.',
    brief: 'radio jazz et soul : jazz vocal et instrumental accessible, soul, funk, rhythm and blues, néo-soul ; des standards et des pépites' },
  { id: 'classique', name: 'Classique', style: 'classique', desc: 'Du baroque au vingtième siècle, les grandes pages et quelques raretés.',
    brief: "radio de musique classique : du baroque au vingtième siècle, les grandes pages et quelques raretés ; pour chaque œuvre, donne le compositeur comme artiste et un mouvement ou une pièce précise comme titre, tels qu'on les trouve sur les plateformes" },
  { id: 'chill', name: 'Chill', style: 'lofi', desc: 'Downtempo, folk douce, soul feutrée : pour souffler.',
    brief: 'radio calme : downtempo, trip-hop, folk douce, soul feutrée, pop acoustique, électro planante ; rien de brusque' },
  { id: 'chanson', name: 'Chanson française', style: 'all', desc: 'Des grands classiques à la nouvelle scène.',
    brief: "radio de chanson française : des grands classiques des années 50 à la nouvelle scène d'aujourd'hui, en passant par la variété et le rock français ; uniquement des titres chantés en français" },
  { id: 'inde', name: 'Indé et découvertes', style: 'all', desc: 'Des artistes moins connus, des faces B, des scènes d’ailleurs.',
    brief: "radio indépendante : rock, pop, folk et électro indépendants, artistes moins connus, faces B, scènes d'autres pays ; évite les tubes que tout le monde connaît, sans tomber dans l'introuvable" }
];
const AUTO_DEFAULT = 'generaliste';
const autoFormat = (id) => AUTO_FORMATS.find((f) => f.id === id) || AUTO_FORMATS[0];
const isAuto = (x) => !!x && x.source === 'auto';
// Liberté des animateurs, par crans de 25 %. gap : titres entre deux envies ; chance : part des conversations où
// l'envie est proposée une fois ce délai passé ; stay : titres passés dans le virage avant de revenir au format.
const LIB_DEFAULT = 50;
const LIB_RULES = {
  25: { gap: 13, chance: 0.35, stay: 2 },
  50: { gap: 9, chance: 0.5, stay: 3 },
  75: { gap: 7, chance: 0.65, stay: 5 },
  100: { gap: 6, chance: 0.8, stay: 10 }
};
const LIB_NAMES = { 0: 'Format strict', 25: 'Sages', 50: 'Quelques envies', 75: 'Joueurs', 100: 'Carte blanche' };
const libertyOf = (x) => { const v = x && x.liberty; return v === undefined || v === null || v === '' || !Number.isFinite(Number(v)) ? LIB_DEFAULT : Math.max(0, Math.min(100, Math.round(Number(v) / 25) * 25)); };
const libertyRule = (x) => LIB_RULES[libertyOf(x)] || null;
// Écrit directement dans les deux langues : des nombres au milieu de la phrase (voir tr()).
function libertyNote(v) {
  const r = LIB_RULES[v];
  const en = uiIsEnglish();
  if (!r) return en ? 'The hosts stay within the format, with no turn at all.' : 'Les animateurs restent dans le format, sans aucun virage.';
  return en
    ? 'Now and then, a conversation makes a host want to change course: they say so on air, and the music follows two or three tracks later, ' +
      (r.stay >= 10 ? 'until the next whim.' : 'for about ' + r.stay + ' tracks before coming back to the format.') + ' No more than one whim every ' + r.gap + ' tracks.'
    : 'De temps en temps, une conversation donne à un animateur l’envie de changer de cap : il l’annonce, et la musique suit deux ou trois titres plus tard, ' +
      (r.stay >= 10 ? 'jusqu’à la prochaine envie.' : 'pour ' + r.stay + ' titres environ avant de revenir au format.') + ' Pas plus d’une envie tous les ' + r.gap + ' titres.';
}
const libertyPill = (x) => (uiIsEnglish() ? 'Freedom: ' : 'Liberté : ') + tr(LIB_NAMES[libertyOf(x)]).toLowerCase();
const AUTO_FIRST = 8;
const AUTO_BLOCK = 10;

// L'ambiance d'une radio automatique : le format remplace le style, le sous-style, l'humeur, l'époque et la
// description. Le moment, l'énergie, la courbe et la durée restent ceux de l'onglet Ambiance.
function autoSnap(x) {
  const F = autoFormat(x.format);
  return Object.assign({}, x, { source: 'auto', format: F.id, liberty: libertyOf(x), style: F.style, sub: 'all', mood: null, era: 'all', prompt: '', seed: null, likesMix: 'off' });
}
// « Radio rock », « Radio généraliste » : le nom du format tel qu'on le dit (il tient lieu de style dans l'ambiance).
function autoLabel(x) { const n = autoFormat(x && x.format).name; return 'Radio ' + n.charAt(0).toLowerCase() + n.slice(1); }
function autoState(s) {
  const rule = libertyRule(s.sel);
  // La première envie peut venir à partir du quatrième titre.
  return { blocks: 0, thread: '', whim: null, since: rule ? Math.max(0, rule.gap - 4) : 0, fails: 0, caps: [] };
}
const autoLine = (t) => t.artist + ' – ' + t.title;
// Titres à ne pas reproposer : ceux de l'émission, puis ceux des émissions des trois dernières semaines (sans quoi
// l'IA revient vers les mêmes grands tubes d'une émission à l'autre).
function autoExclude(s) {
  const seen = new Set();
  const out = [];
  const add = (line) => { const k = line.toLowerCase(); if (!seen.has(k)) { seen.add(k); out.push(line); } };
  const now = Date.now();
  const old = [];
  for (const e of showHistory || []) {
    if (!e || e.id === s.id || now - (e.end || e.at || 0) > 21 * 86400000) continue;
    for (const t of e.tracks || []) if (t && t.a && t.t) old.push(t.a + ' – ' + t.t);
  }
  for (const line of old.slice(0, 120).reverse()) add(line);
  for (const t of s.played.concat(s.current ? [s.current] : [], s.queue, s.pool)) add(autoLine(t));
  return out.slice(-200);
}
// Titres de la réserve pas encore mis en file, dans l'ordre voulu par l'IA.
const autoWaiting = (s) => s.pool.filter((t) => !s.usedKeys.has(t.key) && !s.failedKeys.has(t.key));

// Demande un bloc de titres à l'IA. Une envie en attente est transmise avec lui : le premier titre fait le pont.
async function fetchAutoBlock(s, count) {
  if (s.fetchingPool || !s.auto) return 0;
  s.fetchingPool = true;
  const a = s.auto;
  const whim = a.whim && !a.whim.sent ? a.whim : null;
  let n = 0;
  try {
    const F = autoFormat(s.sel.format);
    const rule = libertyRule(s.sel);
    const seq = s.played.concat(s.current ? [s.current] : [], s.queue, autoWaiting(s));
    const at = plannedTotal(s);
    const avoidArtists = Object.keys(learn.skips || {}).filter((k) => learn.skips[k] >= 2).map((k) => (learn.skipNames && learn.skipNames[k]) || k).slice(0, 15);
    const r = await claude('autoblock', {
      format: F.name, brief: F.brief, liberty: libertyOf(s.sel),
      moment: C.momentById(s.sel.moment).label, time: new Date().toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' }),
      energy: C.targetEnergy(s.sel, posFromSec(s, at)), energyEnd: C.targetEnergy(s.sel, posFromSec(s, at + count * 215)),
      instrumental: s.sel.moment === 'concentration' || s.sel.moment === 'meditation',
      last: seq.slice(-12).map(autoLine), thread: a.thread,
      whim: whim ? { cap: whim.cap, by: whim.by, idea: whim.idea, stay: rule ? rule.stay : 3 } : null,
      count, exclude: autoExclude(s), avoidArtists, bannedArtists: Object.values(learn.banned || {}).slice(0, 60)
    });
    if (session !== s) return 0;
    for (const t of (r && r.tracks) || []) {
      const key = C.keyOf(t.artist, t.title);
      if (s.poolKeys.has(key) || s.usedKeys.has(key) || C.isBanned(bannedSet(), t.artist)) continue;
      s.poolKeys.add(key);
      s.pool.push({ artist: t.artist, title: t.title, energy: t.energy, year: t.year, flags: '', style: t.style || '', sub: '', key, why: t.why || '', block: a.blocks + 1, turn: whim && !n ? whim.cap : '' });
      n++;
    }
    if (n) {
      a.blocks++;
      a.fails = 0;
      a.thread = (r && r.thread) || a.thread;
      if (whim) whim.sent = true;
    }
    dlog('auto', 'bloc programmé', { bloc: a.blocks, demandes: count, recus: ((r && r.tracks) || []).length, gardes: n, fil: (r && r.thread) || '', virage: whim ? whim.cap : '', titres: s.pool.slice(-n || s.pool.length).map(autoLine) });
  } finally {
    s.fetchingPool = false;
  }
  return n;
}

// Une envie de virage peut-elle être proposée à cette intervention ? o : { guest, dedic, hook, pick, live }.
function autoWhimDue(s, plan, kind, o) {
  const a = s && s.auto;
  if (!a || s.source !== 'auto' || s.demo || !o || !o.live) return false;
  const rule = libertyRule(s.sel);
  if (!rule || kind === 'intro' || kind === 'outro') return false;
  // Un virage à la fois : celui d'avant doit être arrivé, et aucun changement d'ambiance n'attend.
  if ((a.whim && !a.whim.landed) || (s.ambianceChange && !s.ambianceChange.done)) return false;
  if (o.guest || o.dedic || o.hook || o.pick) return false;
  // Une envie naît d'une conversation, pas d'une simple présentation ni d'une anecdote.
  if (!plan || !(plan.free || plan.cat === 'discussions' || plan.cat === 'bavardage')) return false;
  if (a.since < rule.gap) return false;
  // En sélection fixe, pas de virage quand il reste moins d'un quart d'heure.
  if (s.mode === 'fixe' && s.targetSec - contentTime(s) < 900) return false;
  return Math.random() < rule.chance;
}
// L'envie vient d'être dite à l'antenne : les titres pas encore annoncés laissent la place, et le prochain bloc
// prend le virage. keepKey : le titre que cette intervention annonce (il reste, même s'il est encore en file).
function autoWhimAired(s, w, keepKey) {
  const a = s && s.auto;
  if (!a || s.source !== 'auto' || !w || !w.cap || session !== s || s.status !== 'playing') return false;
  if ((a.whim && !a.whim.landed) || (s.ambianceChange && !s.ambianceChange.done)) return false;
  a.whim = { cap: w.cap, by: w.by || '', idea: w.idea || '', at: Date.now(), sent: false, landed: false };
  a.since = 0;
  a.caps = a.caps.concat([w.cap]).slice(-12);
  // La réserve pas encore en file est rendue : elle appartenait à l'ancien cap.
  const waiting = new Set(autoWaiting(s).map((t) => t.key));
  s.pool = s.pool.filter((t) => !waiting.has(t.key));
  for (const k of waiting) s.poolKeys.delete(k);
  // En file : restent les titres verrouillés (annoncés au programme), celui que l'intervention annonce, et les
  // titres demandés, dédicacés ou choisis par un animateur.
  const i = keepKey ? s.queue.findIndex((t) => t.key === keepKey) : -1;
  const keepN = Math.max(lockedCount(s), i + 1);
  const cut = s.queue.splice(keepN);
  const gone = [];
  for (const t of cut) {
    if ((t.dedic && !t.dedic.done) || t.pick || t.guest) { s.queue.push(t); continue; }
    s.usedKeys.delete(t.key);
    s.poolKeys.delete(t.key);
    gone.push(t);
  }
  s.pool = s.pool.filter((t) => !gone.some((g) => g.key === t.key));
  if (s.hook && gone.some((t) => t.key === s.hook.forKey)) s.hook = null;
  // Même mécanique qu'un changement d'ambiance : le premier titre du nouveau cap est annoncé.
  s.ambianceChange = { from: autoFormat(s.sel.format).name, to: w.cap, toEn: w.cap, locked: s.queue.map((t) => t.key), at: Date.now(), done: false, auto: true, by: w.by || '' };
  s.ambUndo = null;
  dlog('auto', 'envie de virage dite à l’antenne', { cap: w.cap, par: w.by || '', idee: w.idea || '', gardes: s.queue.map((t) => t.title), retires: gone.map((t) => t.title) });
  ensureQueue();
  render();
  return true;
}
// Un titre démarre : le compte des titres depuis la dernière envie avance ; le premier titre d'un virage l'acte.
function autoTrackStart(s, t) {
  const a = s && s.auto;
  if (!a || !t) return;
  a.since++;
  if (a.whim && !a.whim.landed && t.turn && t.turn === a.whim.cap) a.whim.landed = true;
}
// « Regénérer la suite » : les titres retirés de la file et la réserve ne reviennent pas ; un nouveau bloc est demandé.
function autoDrop(s, removed) {
  if (!s || s.source !== 'auto') return;
  for (const t of (removed || []).concat(autoWaiting(s))) s.failedKeys.add(t.key);
}
// La programmation automatique ne répond plus : le catalogue intégré prend le relais, dans le style du format.
function autoFallback(s, why) {
  s.source = 'catalog';
  s.levels = C.catalogLevels(CATALOG, s.sel);
  if (s.auto && s.auto.whim && !s.auto.whim.landed) s.auto.whim.landed = true;
  if (s.ambianceChange && s.ambianceChange.auto && !s.ambianceChange.done) s.ambianceChange = null;
  dlog('auto', 'retour au catalogue intégré', { raison: why || '' });
  toast('La programmation automatique ne répond plus' + (why ? ' (' + why + ')' : '') + ' : je continue avec le catalogue intégré.', null, 9000);
}
// Ce que l'annonce doit savoir de la programmation : le format, la raison du titre, et si une envie est permise.
function autoPayload(s, next, whim) {
  if (!s || s.source !== 'auto' || !s.auto) return null;
  return { format: autoFormat(s.sel.format).name, why: (next && next.why) || '', whim: !!whim, liberty: libertyOf(s.sel) };
}
