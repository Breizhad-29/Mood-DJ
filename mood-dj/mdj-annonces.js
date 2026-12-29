// Mood DJ — panneau et moteur DJ (monde isolé de l’extension) : spécialiste invité, préparation et diffusion des annonces, voix.
// Les fichiers mdj-*.js puis content.js sont chargés dans l’ordre du manifest et partagent la même portée :
// une fonction d’un fichier peut appeler celle d’un autre, mais le code exécuté au chargement ne doit
// utiliser que ce qui est défini dans les fichiers précédents (vérifié par tests/split.test.js).
'use strict';

// ------------------------------------------------------- spécialiste invité
// De temps en temps, un invité passe dans l'émission : il prend la place du coanimateur (le dialogue
// reste à deux voix), parle en spécialiste pendant deux ou trois interventions, puis repart.
// Étapes : « annonce » (l'animateur prévient qu'il arrive), « arrivee », « passage », « depart ».
const GUEST_ROLES = {
  rock: [['rock', 'spécialiste rock, ancien disquaire', 'rock'], ['guitare', 'guitariste de studio', 'pince']],
  poprock: [['rock', 'spécialiste rock, ancien disquaire', 'rock'], ['pop', 'journaliste musical, spécialiste pop', 'tele']],
  pop: [['pop', 'journaliste musical, spécialiste pop', 'tele']],
  country: [['country', 'spécialiste de la country, fan de Nashville', 'chaleureux']],
  electro: [['electro', 'DJ et producteur de musique électronique', 'pro']],
  rap: [['rap', 'journaliste spécialiste du rap', 'decale']],
  hiphop: [['rap', 'journaliste spécialiste du rap', 'decale']],
  metal: [['metal', 'spécialiste metal, ancien bassiste', 'rock']],
  blues: [['blues', 'bluesman et guitariste', 'conteur']],
  soul: [['soul', 'spécialiste soul et funk', 'chaleureux']],
  reggae: [['reggae', 'spécialiste du reggae', 'zen']],
  jazz: [['jazz', 'critique de jazz', 'erudit']],
  variete: [['chanson', 'spécialiste de la chanson française', 'conteur']],
  latino: [['latino', 'spécialiste des musiques latines', 'chaleureux']],
  classique: [['classique', 'musicologue', 'erudit']],
  bo: [['cinema', 'critique de cinéma, passionné de musiques de films', 'tele']],
  lofi: [['beats', 'producteur de beats lo-fi', 'zen']],
  asie: [['asie', 'spécialiste de la pop asiatique', 'morning']],
  monde: [['monde', 'spécialiste des musiques du monde', 'generaliste']],
  all: [['histoire', 'historien de la musique', 'erudit'], ['son', 'ingénieur du son', 'pince']]
};
const GUEST_NAMES = {
  femme: ['Emma', 'Sarah', 'Inès', 'Léa', 'Nina', 'Clara', 'Jade', 'Alice', 'Chloé', 'Manon', 'Rose', 'Zoé', 'Elsa', 'Lou'],
  homme: ['Lucas', 'Adam', 'Hugo', 'Karim', 'Théo', 'Paul', 'Bastien', 'Nathan', 'Samir', 'Jules', 'Nolan', 'Gabin', 'Léo', 'Tom']
};
const GUEST_QUIRKS = [
  'finit toujours par conseiller un album à écouter', 'ne jure que par les vinyles', 'a toujours une anecdote de concert',
  'compte les temps avec les doigts sur la table', 'adore les faces B', "parle des instruments comme de vieux amis",
  "a un avis tranché et l'assume", 'cite volontiers le producteur derrière un son', 'connaît les studios mieux que les artistes',
  "s'enthousiasme pour les intros"
];
// 2.45 : le rythme des invités se règle en minutes entre deux visites (avant : Rarement, 60 minutes, et Souvent, 30).
// Pas en pourcentage : un invité reste plusieurs interventions, et son retour dépend de l'heure, pas du nombre de titres.
const GUEST_OLD = { off: 0, rare: 60, souvent: 30 };
const GUEST_STEPS = [0, 120, 90, 60, 45, 30, 20];
const guestEvery = () => dose(settings.guestFreq, GUEST_OLD, 180, 60);
const guestOn = () => guestEvery() > 0 && useGemini() && hasKey && settings.claudeAnnounce;
// Un nom de l'entourage d'un artiste (producteur, patron de label…) : chance par intervention avec fiche. Comme il
// n'est jamais permis deux fois de suite, 0,25 donne environ une intervention sur cinq.
const NAME_CHANCE = 0.25;
const GUEST_REST_MS = 4 * 86400000;
function guestRoleFor(s, next) {
  const st = (next && next.style) || C.onlyStyle(s.sel) || '';
  const own = GUEST_ROLES[st] || GUEST_ROLES.all;
  // 2.77.5 (journal du 24 décembre : le même spécialiste deux soirs de suite) : un invité venu ces derniers jours laisse la
  // place à un autre spécialiste du style, puis à ceux qui parlent de toutes les musiques ; sinon, le plus ancien revient.
  const last = (r) => { const p = learn.guests && learn.guests[r[0]]; return (p && p.last) || 0; };
  const rested = (l) => l.filter((r) => Date.now() - last(r) > GUEST_REST_MS);
  const list = rested(own).length ? rested(own) : rested(GUEST_ROLES.all);
  if (list.length) return pick(list);
  return own.concat(GUEST_ROLES.all).sort((a, b) => last(a) - last(b))[0];
}
// Un invité par spécialité, retenu d'une émission à l'autre : si Gwen revient, c'est la même Gwen.
function guestProfile(role) {
  learn.guests = learn.guests || {};
  let g = learn.guests[role[0]];
  if (!g || !g.name) {
    const gender = Math.random() < 0.5 ? 'femme' : 'homme';
    const taken = new Set([(settings.hostName || 'Alex').trim(), (settings.cohostName || 'Sam').trim()].concat(Object.values(learn.guests).map((x) => x.name)));
    const names = GUEST_NAMES[gender].filter((n) => !taken.has(n));
    g = learn.guests[role[0]] = { name: pick(names.length ? names : GUEST_NAMES[gender]), gender, style: role[2], role: role[1], quirk: pick(GUEST_QUIRKS), visits: 0 };
  }
  g.role = g.gender === 'femme' ? roleFem(role[1]) : role[1];
  g.style = validStyle(g.style || role[2], 'erudit');
  return g;
}
// Spécialité au féminin pour une invitée.
function roleFem(r) {
  return r.replace('ancien disquaire', 'ancienne disquaire').replace('ancien bassiste', 'ancienne bassiste').replace('sonneur de bagad', 'sonneuse de bagad')
    .replace('producteur', 'productrice').replace('passionné', 'passionnée').replace('historien', 'historienne').replace('ingénieur', 'ingénieure')
    .replace('bluesman et guitariste', 'chanteuse de blues et guitariste');
}
// Émission à deux voix : les deux animateurs sont à l'antenne.
const duoOnAir = () => useGemini() && !!settings.duo;
const hostNames = () => ({ A: (settings.hostName || 'Alex').trim() || 'Alex', B: (settings.cohostName || 'Sam').trim() || 'Sam' });
// La voix d'un invité ou d'un personnage. Ni celle d'un des deux animateurs (2.42 : l'un ou l'autre peut le recevoir ;
// 2.68 : même sans duo, l'auditeur connaît la voix du second), ni une voix qu'on confond avec la leur (2.68 : même
// genre, même hauteur, même tempérament, voicesClose). Avant, seule la voix identique était écartée, et la première
// voix libre de la liste prenait sa place : un invité pince-sans-rire tombait sur Achird, aussi grave que l'animateur de l'équipe livrée.
// own : la voix choisie à la main (menu d'un personnage, 2.50 ; avant, une voix retenue pour son prénom), gardée si
// elle ne se confond pas avec un animateur. Sinon, la voix de son style si elle convient ; sinon, parmi celles qui
// conviennent, une autre hauteur que l'animateur du même genre, tirée d'après son prénom (de préférence avec le
// tempérament de la voix de son style) : le même invité garde sa voix d'une visite à l'autre, et deux invités ne
// tombent pas tous sur la même. avoid : des voix à éviter si possible (celles des personnages de l'équipe).
const guestVoiceFits = (v, hosts) => !!geminiVoiceRow(v) && !hosts.includes(v) && !hosts.some((hv) => voicesClose(v, hv));
function guestVoice(g, own, avoid) {
  const gv = geminiVoices();
  const hosts = [gv.a, gv.b];
  const mine = own || (settings.guestVoices && settings.guestVoices[g.name]);
  if (mine && guestVoiceFits(mine, hosts)) return mine;
  const shun = (avoid || []).filter(Boolean);
  const def = (GEMINI_DEFAULTS[g.style] || GEMINI_DEFAULTS.erudit)[g.gender];
  if (def && guestVoiceFits(def, hosts) && !shun.includes(def)) return def;
  const same = GEMINI_VOICES.filter((x) => x[1] === g.gender);
  let pool = same.filter((x) => guestVoiceFits(x[0], hosts) && !shun.includes(x[0]));
  if (!pool.length) pool = same.filter((x) => guestVoiceFits(x[0], hosts));
  if (!pool.length) pool = same.filter((x) => !hosts.includes(x[0]));
  if (!pool.length) return def || mine || '';
  const hostPitches = hosts.filter((hv) => (geminiVoiceRow(hv) || [])[1] === g.gender).map(voicePitch);
  const other = pool.filter((x) => hostPitches.every((p) => p !== voicePitch(x[0])));
  const list = other.length ? other : pool;
  // Tirée d'après son prénom, trois fois plus souvent quand elle a le tempérament de la voix de son style : sans ce
  // tirage, toutes les invitées chaleureuses tombaient sur la même voix.
  const w = (x) => (def && voiceMood(x[0]) === voiceMood(def) ? 3 : 1);
  let r = (Number.parseInt(textPrint(g.name || ''), 36) || 0) % list.reduce((n, x) => n + w(x), 0);
  for (const x of list) { r -= w(x); if (r < 0) return x[0]; }
  return list[0][0];
}
// Un spécialiste invité : il évite aussi les voix des personnages de l'équipe (2.68 ; avant, une invitée chaleureuse
// prenait Laomedeia, la voix d'un personnage).
const specialistVoice = (g) => guestVoice(g, '', castOn() ? Object.values(castVoices()) : []);
// Un animateur dont une voix d'invité est trop proche (menu d'un personnage) : son prénom, sinon ''.
function voiceCloseTo(v) {
  const gv = geminiVoices();
  const n = hostNames();
  if (v === gv.a || voicesClose(v, gv.a)) return n.A;
  if (v === gv.b || voicesClose(v, gv.b)) return n.B;
  return '';
}
// Qui reçoit l'invité (2.42) : 'A' ou 'B'. Jusque-là c'était toujours le premier animateur, et le second cédait sa
// place à chaque fois. D'une visite à l'autre, un invité tombe maintenant sur l'un puis sur l'autre ; un nouveau venu
// est reçu par celui qui n'a pas reçu l'invité précédent. first : le prénom de l'animateur qu'un personnage rencontre
// en premier. Retenu par prénom : l'auditeur peut inverser ses deux animateurs.
function guestStay(key, first) {
  if (!duoOnAir()) return 'A';
  const n = hostNames();
  const side = (name) => (name && name === n.B ? 'B' : name && name === n.A ? 'A' : '');
  const other = (x) => (x === 'A' ? 'B' : 'A');
  const all = learn.guests || {};
  const p = all[key];
  if (p && side(p.with)) return other(side(p.with));
  // Déjà venu, mais avant la 2.42 : c'était avec le premier animateur.
  if (p && p.visits > 0) return 'B';
  if (side(first)) return side(first);
  const last = Object.values(all).filter((x) => x && x.visits > 0).sort((a, b) => (b.last || 0) - (a.last || 0))[0];
  if (!last) return 'A';
  return side(last.with) ? other(side(last.with)) : 'B';
}
// Étape de l'invité pour la prochaine intervention ; crée l'invité quand c'est le moment.
function guestPhaseFor(s, next) {
  if (!s) return '';
  if (s.guest) return s.guest.phase;
  if (!guestOn() || !next || s.ambianceChange) return '';
  const now = Date.now();
  const every = (guestEvery() || 60) * 60e3;
  if (!s.guestNextAt) s.guestNextAt = s.startedAt + Math.max(12 * 60e3, every * 0.45);
  if (now < s.guestNextAt || s.hook) return '';
  // 2.78.0 : l'émission finit bientôt : pas le temps d'une visite.
  if (showLeftMs(s) < GUEST_MIN_LEFT) return '';
  // Si l'équipe a ses personnages, une partie des passages leur revient (2.41).
  const c = castPick(s);
  if (c) {
    s.guest = castGuest(c, 'annonce');
    s.castSeen = (s.castSeen || []).concat([c.key]);
    dlog('annonce', 'personnage prévu', { nom: c.name, voix: s.guest.voice, visites: s.guest.visits, minutes: s.guest.mins, recu_par: hostNames()[s.guest.stay] });
    // 2.73.0 : ce qu'il proposera à l'antenne (mdj-invites.js).
    planGuestReco(s);
    return 'annonce';
  }
  const role = guestRoleFor(s, next);
  const g = guestProfile(role);
  // 2.70.0 : music, le style du titre qui l'a fait venir : la musique de sa visite (guestStyles).
  s.guest = { phase: 'annonce', key: role[0], name: g.name, gender: g.gender, style: g.style, role: g.role, quirk: g.quirk,
    visits: g.visits || 0, voice: specialistVoice(g), mins: drawMins(GUEST_STAY), done: 0, stay: guestStay(role[0]),
    music: (next && next.style) || C.onlyStyle(s.sel) || '', lessons: [] };
  dlog('annonce', 'invité prévu', { nom: g.name, specialite: g.role, style: g.style, voix: s.guest.voice, visites: g.visits || 0, minutes: s.guest.mins, recu_par: hostNames()[s.guest.stay],
    musique: s.guest.music ? [...guestStyles(s)].join(', ') : 'sans contrainte' });
  guestQueue(s);
  planGuestReco(s);
  return 'annonce';
}
// Un personnage de l'équipe en invité. Il est gardé comme les autres invités (nombre de visites, dernière venue).
function castGuest(c, phase) {
  learn.guests = learn.guests || {};
  const p = learn.guests[c.key] || (learn.guests[c.key] = { visits: 0 });
  Object.assign(p, { name: c.name, gender: c.gender, style: 'chaleureux', role: c.role, quirk: '' });
  return { phase, key: c.key, cast: c.key, name: c.name, gender: c.gender, style: 'chaleureux', role: c.role, quirk: '',
    visits: p.visits || 0, voice: castVoiceOf(c), mins: drawMins(c.mins), done: 0,
    stay: guestStay(c.key, c.first) };
}
// 2.78.0 (Luc, 29 décembre : « que les invité soit là plus longtemps… arrive et elle squatte. parfois elle parle et
// parfois elle est silencieuse. ou elle échange un coup avec » l'un « et l'autre avec » l'autre) : une visite se compte en minutes.
// Entre l'arrivée et le départ, l'invité passe d'une étape à l'autre à chaque intervention (guestNext) :
//   'passage' : il parle, avec un animateur puis avec l'autre (g.stay change après chaque prise de parole) ;
//   'present' : il est là et se tait, les deux animateurs font une intervention normale (une allusion au plus, g.nod).
// 2.79.0 (Luc, 29 décembre : « qu'ils ne fassent pas leur exposé tout de suite en arrivant. ajouter du tchitchat à leur
// arrivé et faire passer une série de musique. puis ils font une annecdocte sur l'un ou plusieurs des morceaux qui sont
// passés ») : à son arrivée, on papote, rien de savant ; puis une série de titres (g.need), pendant laquelle il se tait et
// les animateurs ne parlent que s'il le faut ; puis il raconte une anecdote sur un ou plusieurs des titres passés
// (guestStory). Un spécialiste recommence ainsi jusqu'à son départ : une série, une prise de parole.
// Personne ne quitte plus le micro : l'animateur qui ne lui parle pas laisse seulement la parole. Avec une clé payante, son
// arrivée, son départ et un moment ou deux de la visite d'un personnage se jouent à trois voix (choix de Luc, guestTrio).
const guestSpeaks = (phase) => phase === 'arrivee' || phase === 'passage' || phase === 'depart';
// Un spécialiste : assez pour son arrivée, deux ou trois séries de titres et ce qu'il raconte après chacune (2.79.0 ; avant,
// 15 à 20 minutes). Les personnages ont leur propre durée (CAST_STAY).
const GUEST_STAY = [25, 35];
const drawMins = (r) => { const [a, b] = Array.isArray(r) && r.length === 2 ? r : GUEST_STAY; return a + Math.round(Math.random() * (b - a)); };
// Pas de nouvel invité à moins de vingt-cinq minutes de la fin (2.79.0 ; avant, un quart d'heure : il n'aurait pas le temps
// d'écouter une série de titres et d'en parler) ; celui qui est là part au moins cinq minutes avant.
const GUEST_MIN_LEFT = 25 * 60e3;
const GUEST_END_MARGIN = 5 * 60e3;
// Un titre dure environ quatre minutes : la prochaine intervention ne tombe pas avant.
const GUEST_TRACK_MS = 4 * 60e3;
// Présent et muet, il reprend la parole au plus tard après ce temps (g.due, au choix de l'IA : iaMust).
const GUEST_QUIET_MS = 14 * 60e3;
// 2.79.0 : la série de titres qui suit son arrivée, et la plus courte (visite brève, émission qui finit bientôt) ; celles
// d'après font deux ou trois titres.
const GUEST_RUN = 3;
const GUEST_RUN_MIN = 2;
// Les titres passés depuis sa dernière prise de parole, sans ceux que l'auditeur a zappés.
const guestRunDone = (g) => (g.heard || []).slice(g.from || 0).filter((t) => !t.skipped).length;
// Combien de titres de la série doivent encore commencer avant qu'il reprenne la parole (0 : pas de série en cours).
function guestRunLeft(s) {
  const g = s && s.guest;
  return g && g.phase === 'present' && g.need ? Math.max(0, g.need - guestRunDone(g)) : 0;
}
function guestRun(g, first) {
  if (!first) return GUEST_RUN_MIN + (Math.random() < 0.4 ? 1 : 0);
  return Math.max(GUEST_RUN_MIN, Math.min(GUEST_RUN, Math.floor(((g.until || 0) - Date.now()) / GUEST_TRACK_MS)));
}
// Un titre qu'il entend au studio (onTrackStarted, et sayIt pour celui que l'intervention lance). Pour un spécialiste, sa
// fiche est cherchée tout de suite : elle sera prête quand il en parlera.
function guestHears(s, t) {
  const g = s && s.guest;
  if (!g || !g.at || !t || !t.key || s.demo || t.guest) return;
  g.heard = g.heard || [];
  if (g.heard.some((x) => x.key === t.key)) return;
  g.heard.push(t);
  if (settings.claudeAnnounce && hasKey) Promise.resolve(factsFor(t, { concerts: false })).catch(() => {});
}
// Le temps qu'il reste à l'émission (Infinity : sans fin prévue) : sa durée ou son heure de fin, et la minuterie.
function showLeftMs(s) {
  const now = Date.now();
  const out = [];
  if (s && s.mode === 'fixe') {
    if (s.endAt) out.push(s.endAt - now);
    else if (s.targetSec) out.push((s.targetSec - (s.playedSec || 0) - ((s.current && s.current.lastTime) || 0)) * 1000);
  }
  if (s && s.timer && s.timer.endAt) out.push(s.timer.endAt - now);
  return out.length ? Math.max(0, Math.min(...out)) : Infinity;
}
// Sa proposition attend d'être dite : prête, ou déjà dans la file (guestRecoPlace). Il doit être au micro à ce moment-là.
// saying : le titre que l'intervention qui passe annonce (encore dans la file, mais sa proposition vient d'être dite).
function guestRecoWaiting(s, g, saying) {
  const r = g && g.reco;
  if (!r || r.status !== 'ready') return false;
  return !r.placed1 || guestRecoQueued(s, g, saying);
}
const guestRecoQueued = (s, g, saying) => (s.queue || []).some((t) => t.gpick && t.gpick.vid === g.vid && t.gpick.kind !== 'sel' && t.key !== saying);
// Son temps est-il passé, quand viendra la prochaine intervention (dans « ahead » ms) ? Jamais avant sa première prise
// de parole, ni avant le débat sur sa proposition, sauf si l'émission finit ou s'il a dix minutes de retard.
function guestTimeUp(s, g, ahead, saying) {
  const t = Date.now() + (ahead || GUEST_TRACK_MS);
  if (showLeftMs(s) < GUEST_END_MARGIN + (ahead || GUEST_TRACK_MS)) return true;
  if (t < (g.until || 0)) return false;
  return (g.done > 0 && !guestRecoWaiting(s, g, saying)) || t > (g.until || 0) + 10 * 60e3;
}
// L'étape d'après, quand une intervention vient de passer (was : l'étape de cette intervention).
function guestNext(s, g, was, saying) {
  const spoke = guestSpeaks(was);
  // Celui à qui il parlait laisse la place à l'autre.
  if (spoke && duoOnAir()) g.stay = g.stay === 'B' ? 'A' : 'B';
  g.row = spoke ? (g.row || 0) + 1 : 0;
  g.quiet = spoke ? 0 : (g.quiet || 0) + 1;
  g.tracks = 0;
  const left = spoke ? 0 : guestRunLeft(s);
  const ran = !spoke && !!g.need && !left;
  if (spoke) { g.due = false; g.spokeAt = Date.now(); g.from = (g.heard || []).length; g.need = 0; }
  let to;
  if (guestTimeUp(s, g, 0, saying)) to = 'depart';
  // Un titre qu'il a proposé est le prochain : il doit être au micro pour en parler.
  else if (guestRecoQueued(s, g, saying)) to = 'passage';
  // 2.79.0 : une série de titres après son arrivée. Ensuite aussi pour un spécialiste, et pour un personnage après sa
  // première prise de parole ou avant sa proposition ; le reste du temps, un personnage squatte à sa façon.
  else if (spoke && (was === 'arrivee' || !g.cast || g.done === 1 || guestRecoWaiting(s, g, saying))) { g.need = guestRun(g, was === 'arrivee'); to = 'present'; }
  else if (left) to = 'present';
  else if (ran || !g.done || guestRecoWaiting(s, g, saying)) { to = 'passage'; if (ran) g.due = true; }
  else if (spoke) to = g.row >= 3 || Math.random() < 0.6 ? 'present' : 'passage';
  else to = g.quiet < 2 && Math.random() < 0.3 ? 'present' : 'passage';
  guestTo(g, to);
}
function guestTo(g, to) {
  g.phase = to;
  // Un moment ou deux à trois voix dans la visite, en plus de l'arrivée et du départ.
  g.trio = to === 'passage' && g.done > 0 && (g.trios || 0) < 2 && Math.random() < 0.4;
  // Muet : une fois sur deux, une allusion en passant ; sinon, on n'en parle pas du tout.
  g.nod = to === 'present' && Math.random() < 0.5;
}
// Un titre démarre sans qu'une intervention ait fait avancer la visite (onTrackStarted) : le temps passe quand même.
function guestTick(s, track) {
  const g = s && s.guest;
  if (!g || s.demo || (g.phase !== 'passage' && g.phase !== 'present')) return;
  g.tracks = (g.tracks || 0) + 1;
  const ahead = ((track && Number(track.duration)) || 240) * 1000;
  const was = g.phase;
  if (guestTimeUp(s, g, ahead)) guestTo(g, 'depart');
  // 2.79.0 : la série est finie avec ce titre : à la fin de celui-ci, il reprend la parole, quoi qu'il arrive (g.due).
  else if (was === 'present' && g.need) { if (!guestRunLeft(s)) { guestTo(g, 'passage'); g.due = true; } }
  else if (was === 'present' && (g.tracks >= (g.cast ? 2 : 1) || guestRecoWaiting(s, g))) guestTo(g, 'passage');
  if (g.phase === 'passage' && Date.now() + ahead - (g.spokeAt || g.at || 0) > GUEST_QUIET_MS) g.due = true;
  if (g.phase !== was) dlog('annonce', 'invité : ' + (g.phase === 'depart' ? 'son temps est passé, il repart à la prochaine intervention' : 'il reprend la parole à la prochaine intervention'), { nom: g.name, depuis_min: g.at ? Math.round((Date.now() - g.at) / 60e3) : 0 });
}
// 2.78.0 : cette intervention se joue-t-elle à trois voix ? Un personnage seulement (un spécialiste garde son entretien à
// deux), avec une clé payante (deux à quatre demandes de voix au lieu d'une), à son arrivée, à son départ, et un moment ou
// deux de sa visite ; jamais avec une dédicace, un jeu ou une contre-offre, qui ont leur propre partage des rôles.
const trioOn = () => !!settings.duo && useGemini() && hasGemini && paidKey() && !!settings.claudeAnnounce && hasKey;
function guestTrio(g, phase, busy) {
  if (!g || !g.cast || g.noTrio || busy || !guestSpeaks(phase) || !trioOn()) return false;
  return phase !== 'passage' || !!g.trio;
}
// L'étape de l'invité déjà prévu, sans en prévoir un nouveau (2.43.1). Sert à vérifier qu'une annonce prête est
// toujours la bonne. guestPhaseFor, lui, prévoit un invité dès que son heure est passée : appelé dans cette
// vérification, il déclarait périmée l'annonce déjà écrite et dite (journal du 28/11, 15:52 : un personnage « prévu » à
// 9 secondes de la fin du titre, annonce refaite, interlude coupé après 20 secondes d'attente ; trois invités
// prévus dans le journal, trois annonces jetées). L'invité est maintenant prévu à la préparation suivante.
const guestPhaseNow = (s) => (s && s.guest ? s.guest.phase : '');
// 2.70.0 (Luc, 11 décembre : des invités qui parlent plus, qui apprennent quelque chose aux auditeurs, avec une
// musique raccord). Un spécialiste invité (pas un personnage de l'équipe) est au micro : son arrivée, ses passages,
// son départ. Choix de Luc : chacune de ces interventions est un interlude, toujours dite (announceKind) ; son annonce
// aussi, pour que la visite s'enchaîne. 2.79.0 : entre deux, une série de titres (guestNext), plus une à chaque titre.
const guestOnStage = (s) => !!(s && s.guest && !s.guest.cast && guestSpeaks(s.guest.phase));
const guestVisiting = (s) => !!(s && s.guest && !s.guest.cast);
// Choix de Luc (« les invités ne passent que de temps en temps : on peut consommer plus d'IA ») : la pleine puissance
// (le meilleur modèle, plus de répliques et de mots) quel que soit le réglage. Avec une clé gratuite seulement (la
// démonstration bridée), la puissance Normale, ou la pleine si elle est choisie.
const guestPower = () => (paidKey() || aiPower() === 'max' ? 'max' : 'normal');
// La musique de sa visite : le style qui l'a fait venir, et les styles voisins (une disquaire rock entend aussi du
// pop-rock, du metal ou du blues ; jamais de la musique de film). Seulement parmi les styles de la sélection : les
// réserves de titres n'en contiennent pas d'autres.
const GUEST_NEAR_STYLES = {
  rock: ['poprock', 'metal', 'blues'], poprock: ['rock', 'pop'], pop: ['poprock'], metal: ['rock'], blues: ['rock', 'soul', 'jazz'],
  soul: ['blues', 'jazz'], jazz: ['blues', 'soul'], rap: ['hiphop'], hiphop: ['rap'], classique: ['bo'], bo: ['classique']
};
function guestStyles(s) {
  if (!guestVisiting(s) || !s.guest.music) return null;
  return new Set([s.guest.music].concat(GUEST_NEAR_STYLES[s.guest.music] || []));
}
// Les titres déjà prévus quand l'invité est annoncé. Le prochain et ceux annoncés au programme restent (pas les titres
// verrouillés d'un changement d'ambiance : le deuxième serait celui de son arrivée) ; les dédicaces, les demandes et
// les choix des animateurs aussi. En continu, les autres d'un autre style quittent la file (ils pourront revenir plus
// tard) et Mood DJ en choisit d'autres, dans son style. En sélection fixe, la liste ne change pas : ceux de son style
// passent devant.
function guestQueue(s) {
  const gs = guestStyles(s);
  if (!gs || s !== session || s.demo || !s.queue || !s.queue.length) return;
  const prog = (s.programme && s.programme.keys) || [];
  let keepN = 1;
  while (keepN < s.queue.length && prog.includes(s.queue[keepN].key)) keepN++;
  const kept = (t) => (t.dedic && !t.dedic.done) || t.pick || t.guest || t.request || t.gpick;
  const rest = s.queue.slice(keepN);
  const fits = (t) => gs.has(t.style) || kept(t);
  if (rest.every(fits)) return;
  const fixe = s.mode === 'fixe';
  const off = rest.filter((t) => !fits(t));
  s.queue = s.queue.slice(0, keepN).concat(rest.filter(fits), fixe ? off : []);
  if (!fixe && s.usedKeys) for (const t of off) s.usedKeys.delete(t.key);
  dlog('annonce', 'invité : titres prévus ' + (fixe ? 'remis dans l’ordre' : 'rechoisis') + ' pour sa visite', { styles: [...gs].join(', '), ecartes: off.map((t) => t.title + ' — ' + t.artist) });
  if (!fixe) ensureQueue();
}
// Une notion par passage (choix de Luc) : la piste est tirée par Mood DJ, sans revenir sur celles déjà prises dans la
// visite ; l'IA choisit la notion, la dit, et la note sur une ligne cachée (« NOTION : … »). Les notions de chaque invité
// sont gardées d'une visite à l'autre : il n'explique jamais deux fois la même.
const LESSON_KINDS = {
  instrument: "un instrument ou une voix typique du style : comment il sonne, comment on en joue, ce qu'il apporte",
  technique: 'une technique de jeu, de chant ou de studio du style : comment on obtient ce son',
  histoire: "un moment de l'histoire du style : d'où il vient, un lieu, une date, un disque ou un label qui a tout changé",
  vocabulaire: 'un mot de spécialiste (du style ou du métier de l\'invité), expliqué simplement, avec un exemple',
  metier: "un secret de son métier (ce que l'invité fait ou a fait), qui aide à mieux écouter la musique",
  oreille: "une façon d'écouter : à quoi prêter l'oreille dans ce style (la structure d'un morceau, un détail du son, un tic de production)"
};
const LESSONS_KEPT = 40;
function guestLesson(s) {
  const g = s.guest;
  const used = (g.lessons || []).map((x) => x.kind);
  const ids = Object.keys(LESSON_KINDS).filter((k) => !used.includes(k));
  const kind = pick(ids.length ? ids : Object.keys(LESSON_KINDS));
  const p = learn.guests && learn.guests[g.key];
  const before = (p && Array.isArray(p.notions) ? p.notions : []).concat((g.lessons || []).map((x) => x.text)).filter((x, i, l) => x && l.indexOf(x) === i);
  // 2.74.0 : un conseil d'écoute aux auditeurs (« faites l'essai… ») une fois par visite, au départ ou avant.
  const exercise = !g.exerciseDone && (g.phase === 'depart' || Math.random() < 0.35);
  if (exercise) g.exerciseDone = true;
  return { kind, hint: LESSON_KINDS[kind], done: before.slice(-25), exercise };
}
// La notion dite à l'antenne : gardée pour la visite et pour l'invité.
function guestLessonAired(s, lesson) {
  if (!lesson || !lesson.key) return;
  const g = s && s.guest && s.guest.key === lesson.key ? s.guest : null;
  if (g) g.lessons = (g.lessons || []).concat([{ kind: lesson.kind, text: lesson.text }]);
  const p = learn.guests && learn.guests[lesson.key];
  if (p && lesson.text) { p.notions = (Array.isArray(p.notions) ? p.notions : []).concat([lesson.text]).slice(-LESSONS_KEPT); saveLearn(); }
}
// Une intervention avec l'invité a été dite : on passe à l'étape suivante (guestNext). trio : elle s'est jouée à trois.
// 2.77.5 : sa visite compte dès son arrivée (avant : à son départ ; une émission arrêtée avant, et il revenait le lendemain
// comme un inconnu). g.visits, le nombre de ses visites d'avant, ne change pas tant qu'il est là.
function guestCame(s, g) {
  if (!g || g.came || s.demo) return;
  g.came = true;
  const p = learn.guests && learn.guests[g.key];
  const n = hostNames();
  // with : l'animateur qui l'a reçu, pour que ce soit l'autre la prochaine fois.
  if (p) { p.visits = (p.visits || 0) + 1; p.last = Date.now(); p.with = g.stay === 'B' ? n.B : n.A; }
  saveLearn();
}
// L'anecdote est passée à l'antenne (sayIt) : ces titres-là ont eu la leur.
function guestStoryAired(s, story) {
  const g = s && s.guest;
  if (!g || !story || g.key !== story.key) return;
  g.stories = (g.stories || 0) + 1;
  g.told = (g.told || []).concat(story.keys);
}
// 2.79.0 : ce qu'il raconte après une série : une anecdote sur un ou plusieurs des titres passés depuis son arrivée. Les
// deux titres les mieux documentés, avec leurs fiches ; les autres sont seulement nommés. null : pas cette fois (aucune
// fiche, ou au tour d'une notion pour un spécialiste, d'une conversation pour un personnage).
const STORY_TITLES = 2;
const STORY_FACTS = 4000;
async function guestStory(s, g, phase, now) {
  if (!g || s.demo || !(settings.claudeAnnounce && hasKey)) return null;
  // À son départ, seulement s'il n'a encore rien raconté (l'émission finit avant la fin de la série).
  if (phase === 'depart' ? !!g.done : phase !== 'passage') return null;
  if (g.stories && (g.done || 0) % (g.cast ? 3 : 2)) return null;
  const heard = (g.heard || []).filter((t) => t && t.title && !t.skipped);
  const fresh = heard.filter((t) => !(g.told || []).includes(t.key)).slice(-4);
  if (!fresh.length) return null;
  const got = await Promise.all(fresh.map((t) => Promise.resolve(factsFor(t, { concerts: false })).catch(() => null)));
  // Le mieux documenté d'abord : une fiche du morceau, sinon celle de l'artiste ; pas un artiste dont on vient de parler.
  const rate = (t, f) => (/^(Fiche du morceau|Article sur l'album)/m.test(f.text) ? 4 : 0) + Math.min(2, f.text.length / 1500) - (airArtistSoon(s, t.artist, now) ? 3 : 0);
  const best = fresh.map((t, i) => ({ t, f: got[i] })).filter((x) => x.f && x.f.text).sort((a, b) => rate(b.t, b.f) - rate(a.t, a.f)).slice(0, STORY_TITLES);
  const label = (t) => '« ' + spokenTitle(t.title) + ' » de ' + t.artist;
  dlog('annonce', 'invité : ' + (best.length ? 'anecdote sur les titres passés' : 'pas de fiche sur les titres passés'), { nom: g.name, titres: fresh.map((t) => t.title + ' — ' + t.artist), avec_fiche: best.map((x) => x.t.title) });
  if (!best.length) return null;
  return { key: g.key, keys: best.map((x) => x.t.key), about: best.map((x) => label(x.t)), heard: fresh.map(label),
    facts: best.map((x) => 'FICHE DE ' + label(x.t) + ' (déjà passé) :\n' + x.f.text.slice(0, STORY_FACTS)).join('\n'),
    src: best.map((x) => x.f.src).filter(Boolean).join(' / '),
    subjects: best.flatMap((x) => ['a:' + C.artistKey(x.t.artist), 's:' + C.keyOf(x.t.artist, x.t.title)]) };
}
function guestAdvance(s, phase, trio, sayingKey, track) {
  const g = s && s.guest;
  if (!g || g.phase !== phase) return;
  // Muet, il entend aussi le titre que cette intervention lance ; s'il vient de parler, ce titre ouvre la série d'après.
  if (phase === 'present') guestHears(s, track);
  if (phase === 'annonce') { g.phase = 'arrivee'; g.announced = true; }
  else if (phase === 'arrivee') {
    g.at = Date.now();
    g.until = Math.min(g.at + (Number.isFinite(g.mins) ? g.mins : GUEST_STAY[0]) * 60e3, g.at + showLeftMs(s) - GUEST_END_MARGIN);
    // 2.73.0 : l'entrée de la visite garde aussi ses propositions (Historique).
    g.entry = { name: g.name, role: g.role };
    s.guestList = (s.guestList || []).concat([g.entry]);
    guestRecoEntry(g);
    guestCame(s, g);
    guestNext(s, g, phase, sayingKey);
  }
  else if (phase === 'passage') { g.done = (g.done || 0) + 1; if (trio) g.trios = (g.trios || 0) + 1; guestNext(s, g, phase, sayingKey); }
  else if (phase === 'present') guestNext(s, g, phase, sayingKey);
  if (phase === 'arrivee' || phase === 'passage') guestHears(s, track);
  if (phase === 'depart') {
    guestCame(s, g);
    s.guestsSeen = (s.guestsSeen || 0) + 1;
    guestRecoLeave(s, g);
    s.guest = null;
    s.guestNextAt = Date.now() + (guestEvery() || 60) * 60e3;
    dlog('annonce', 'invité : visite finie', { nom: g.name, minutes: g.at ? Math.round((Date.now() - g.at) / 60e3) : 0, prises_de_parole: (g.done || 0) + 2, a_trois_en_plus: g.trios || 0 });
    radioLog(s, 'Invité : ' + g.name + (g.gender === 'femme' ? ' est repartie.' : ' est reparti.'));
    return;
  }
  radioLog(s, 'Invité : ' + g.name + (g.role ? ' (' + g.role + ')' : '') + (g.phase === 'arrivee' ? ' arrive à la prochaine intervention.' : g.phase === 'depart' ? ' repart à la prochaine intervention.' : g.phase === 'present' ? (guestRunLeft(s) ? ' est au studio : une série de titres avant sa prochaine prise de parole.' : ' reste au studio, sans parler cette fois.') : ' est en studio.'));
}
// Réglages : les invités déjà venus (on peut en oublier un : une nouvelle personne prendra sa place).
function guestListView() {
  const list = Object.entries(learn.guests || {}).filter((e) => e[1] && e[1].name && e[1].visits > 0);
  if (!list.length || !guestEvery()) return null;
  return h('div', { class: 'section', style: { gap: '6px' } },
    h('div', { class: 'label' }, 'Invités déjà venus'),
    list.map(([key, g]) => h('div', { class: 'row' },
      h('span', { class: 'muted' }, rawText(g.name + ', ' + g.role + ' · ' + g.visits + inLang(' passage', ' visit') + (g.visits > 1 ? 's' : ''))),
      h('button', {
        class: 'x', type: 'button', 'aria-label': rawText(inLang('Oublier ', 'Forget ') + g.name),
        // Un personnage du duo (2.41) ne se remplace pas : l'oublier remet seulement ses passages à zéro.
        title: rawText(/^perso:/.test(key) ? inLang('Oublier ' + g.name + ' : ses passages repartent de zéro', 'Forget ' + g.name + ': their visits start again from zero')
          : inLang('Oublier ' + g.name + ' : un autre invité viendra pour cette spécialité', 'Forget ' + g.name + ': another guest will come for this specialty')),
        onclick: () => { delete learn.guests[key]; saveLearn(); toast(rawText(g.name + tr(g.gender === 'femme' ? ' oubliée.' : ' oublié.')), null, 3000); render(); }
      }, icon('x', 14)))));
}
// 2.70.0 : l'invité vient apprendre quelque chose aux auditeurs (la notion du passage, voir writeAnnouncement).
const GUEST_ANGLES = {
  // 2.79.0 (Luc : « qu'ils ne fassent pas leur exposé tout de suite en arrivant ») : son arrivée est un moment de papotage.
  arrivee: "Un invité arrive en studio, et on papote : A l'accueille, ils prennent des nouvelles, se taquinent et se répondent du tac au tac, comme des gens contents de se voir. Rien de savant : ni notion, ni anecdote musicale, ni avis d'expert. Puis A lance le titre.",
  anecdote: "L'invité raconte une anecdote vraie sur un ou plusieurs des titres qui viennent de passer (voir plus bas), comme on raconte une histoire à des amis ; A réagit, relance, n'est pas forcément d'accord, puis A lance le titre suivant.",
  passage: "L'invité explique une notion de son domaine, comme un bon prof passionné ; A pose la question que se pose l'auditeur, réagit, n'est pas forcément d'accord.",
  // 2.73.0 : c'est toujours A qui lance le titre (avant : l'invité, « je vous laisse avec… »).
  depart: "Dernière intervention de l'invité : une notion courte, ou ce qu'il retient de la musique entendue pendant sa visite, A le remercie, puis c'est A qui lance le titre.",
  depart_anecdote: "Dernière intervention de l'invité : avant de partir, il raconte en quelques mots une anecdote vraie sur un des titres qui viennent de passer (voir plus bas), A le remercie, puis c'est A qui lance le titre.",
  // 2.73.0 : le passage où l'invité propose un titre (à la place de la notion), et son départ sur ce titre.
  // 2.79.0 : il demande s'ils peuvent le passer (avant : il le proposait, comme si c'était fait).
  reco: "L'invité demande si on peut passer un titre (voir plus bas) et dit pourquoi, en connaisseur ; A répond comme c'est prévu plus bas, et c'est A qui passe et qui lance le titre.",
  depart_reco: "Dernière intervention de l'invité : A le remercie chaleureusement, et le titre suivant est celui qu'il avait demandé (voir plus bas) ; c'est A qui le lance."
};

// opts.voice === 'later' : le texte est écrit tout de suite, la voix seulement quand on la demande (ann.voice()).
// Préparée dès le début du titre, la voix était payée puis jetée chaque fois qu'un titre était zappé (2.36).
// 2.52.1 : la façon d'amener un virage de la radio automatique, tirée à chaque fois ; pas deux fois la même dans
// l'émission tant qu'il en reste (le journal du 1er décembre : « promesse tenue » à chacun des trois virages).
const VIRAGE_WAYS = {
  duo: ["celui qui l'avait voulu savoure, l'autre réagit (ravi, taquin ou sceptique)",
    "l'autre fait mine d'avoir oublié, et celui qui l'avait voulu le lui rappelle, faussement vexé",
    "ils y glissent sans tambour : une demi-phrase pour dire qu'on y est, et le titre fait le reste",
    "celui qui l'avait voulu doute d'un coup, et l'autre le pousse à assumer son choix",
    "l'autre, sceptique tout à l'heure, se laisse prendre et l'avoue à demi-mot",
    "ils parient en une ligne chacun sur ce que les auditeurs vont en penser"],
  solo: ['rappelle-le avec gourmandise', "glisse-y sans tambour, une demi-phrase suffit", 'avoue un petit doute, puis assume ton choix',
    'dis en une phrase ce qui va changer dans les oreilles des auditeurs']
};
function virageWay(s, duo) {
  const list = VIRAGE_WAYS[duo ? 'duo' : 'solo'];
  const v = s.variety || (s.variety = {});
  const used = v.virageWays || [];
  const free = list.filter((x) => !used.includes(x));
  const w = pick(free.length ? free : list);
  v.virageWays = (free.length ? used : []).concat([w]);
  return w;
}
// 2.69.1 : la voix Gemini en panne (journal de Luc, 9 décembre : plus de réponse à partir de 23 h 05). Après un délai
// dépassé, Gemini est mis en pause cinq minutes : la voix de l'ordinateur prend le relais sans attendre, puis Gemini
// est réessayé. Les essais des Réglages (« Tester ») ne regardent pas la pause.
const GEMINI_PAUSE_MS = 5 * 60000;
// En dessous de ce temps, attendre Gemini n'a plus de sens (l'intro a 60 s en tout).
const GEMINI_MIN_WAIT = 8000;
let geminiPauseUntil = 0;
const geminiPaused = () => Date.now() < geminiPauseUntil;
const geminiTimedOut = (e) => !!(e && (e.timeout || /délai dépassé|ne répond pas/i.test(String(e.message || ''))));
const clockOf = (t) => new Date(t).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
// 2.69.2 : la bascule sur Flash-Lite TTS. Le modèle choisi dans les Réglages reste le même ; pendant trente minutes, les
// voix passent par Flash-Lite, puis Flash TTS est réessayé.
// 2.77.6 (journal de Luc du 25 décembre : trois interventions avec la voix de secours pour une surcharge d'une seconde) :
// trente minutes seulement si Flash TTS ne répond plus du tout, ou si sa limite du jour est atteinte. Surchargé (503), il est
// réessayé quelques secondes plus tard, s'il reste le temps (ttsAsk) ; sinon Flash-Lite dit cette intervention seulement.
const FLASH_TTS = 'gemini-3.8-flash-tts';
const LITE_TTS = 'gemini-3.8-flash-lite-tts';
const FLASH_WAIT = 22000;
const LITE_RETRY_WAIT = 25000;
const FLASH_DOWN_MS = 30 * 60000;
let flashDownUntil = 0;
const voiceModel = () => (settings.geminiModel === LITE_TTS || Date.now() < flashDownUntil ? LITE_TTS : FLASH_TTS);
const ttsName = (model) => (model === LITE_TTS ? 'Gemini Flash-Lite' : 'Gemini');
// Flash TTS surchargé (Google répond tout de suite, code 503), ou qui ne répond pas (délai dépassé, demande coupée).
const flashBusy = (e) => /\(code 503\)|high demand/i.test(String((e && e.message) || ''));
const flashStalled = (e) => geminiTimedOut(e) || flashBusy(e);
// Plus la peine de l'essayer avant un moment. (La gratuite à sa limite du jour et la payante surchargée : une surcharge.)
const flashGone = (e) => !flashBusy(e) && (geminiTimedOut(e) || /limite du jour/i.test(String((e && e.message) || '')));
let liteToastAt = 0;
function switchToLite(e) {
  const why = e.message;
  if (!flashGone(e)) {
    dlog('annonce', 'voix : Flash TTS en échec, Flash-Lite TTS pour cette fois', { raison: why });
    // Une fois par demi-heure au plus : Google peut rester surchargé un moment.
    if (Date.now() - liteToastAt < FLASH_DOWN_MS) return;
    liteToastAt = Date.now();
    toast(rawText(inLang('Voix Gemini : Flash TTS est surchargé. Flash-Lite TTS le remplace pour cette fois.',
      'Gemini voice: Flash TTS is overloaded. Flash-Lite TTS stands in this time.')), null, 9000);
    return;
  }
  flashDownUntil = Date.now() + FLASH_DOWN_MS;
  dlog('annonce', 'voix : Flash TTS ne répond pas, bascule sur Flash-Lite TTS', { raison: why, jusqu_a: clockOf(flashDownUntil) });
  toast(rawText(inLang('Voix Gemini : Flash TTS ne répond pas. Mood DJ passe sur Flash-Lite TTS jusqu’à ' + clockOf(flashDownUntil) + ', puis réessaiera.',
    'Gemini voice: Flash TTS isn’t answering. Mood DJ switches to Flash-Lite TTS until ' + clockOf(flashDownUntil) + ', then will try again.')), null, 12000);
}
// 2.77.6 : la direction de voix pour Flash-Lite TTS. Il fabrique chaque réplique à part, et Google prévient que les longues
// directions font dériver la voix : ici, l'accent, le caractère en quelques mots et le ton de l'émission, les mêmes à chaque
// réplique d'une personne. L'émotion de la réplique n'y est pas (ses balises sonores restent dans le texte) ; seul un
// déplacement au micro s'ajoute.
const LITE_TONE = { intime: 'soft, intimate tone', pose: 'relaxed, at a normal speaking volume', dechaine: 'very high energy' };
const LITE_MIC = { loin: 'speaking from across the room', entree: 'walking up to the microphone while talking', sortie: 'walking away from the microphone while talking' };
function liteDirection(own, tone, cue) {
  const parts = String(own || '').split('. ')[0].split(/;\s*/).filter(Boolean);
  const accent = /^native /.test(parts[0] || '') ? parts.shift() : '';
  const short = parts.slice(0, 2).map((x) => x.split(/,\s*/).slice(0, 3).join(', '));
  return [accent].concat(short, LITE_TONE[tone] || '', LITE_MIC[cue] || '').filter(Boolean).join('; ');
}
// Toutes les demandes de voix passent par ici. cap : le temps donné à chaque demande ; until : l'heure à laquelle la voix
// doit être prête. Flash TTS surchargé est réessayé après 4, 8 puis 15 s, tant qu'il reste ensuite FLASH_RETRY_ROOM (le temps
// de Flash TTS, ou de Flash-Lite s'il échoue encore).
const FLASH_RETRY = [4000, 8000, 15000];
const FLASH_RETRY_ROOM = 20000;
function flashRetryWait(ms) { return sleep(ms); }
async function ttsAsk(payload, cap, until) {
  const lite = payload.model === LITE_TTS;
  const p = Object.assign({}, payload, { turns: payload.turns.map((t) => {
    const x = Object.assign({}, t, lite ? { style: t.lite || liteDirection(t.style || payload.style) } : {});
    delete x.lite;
    return x;
  }) });
  if (lite) p.style = p.turns[0].style;
  let busy = null;
  for (let i = 0; ; i++) {
    const left = until ? until - Date.now() : 0;
    try {
      return await withTimeout(claude('gemini-tts', p), i ? Math.min(cap, Math.max(GEMINI_MIN_WAIT, left - 10000)) : cap);
    } catch (e) {
      // Un nouvel essai, plus court, resté sans réponse : c'est encore la surcharge, pas une panne.
      if (busy && geminiTimedOut(e)) throw busy;
      const wait = FLASH_RETRY[i];
      if (lite || !wait || !flashBusy(e) || !(until - Date.now() >= wait + FLASH_RETRY_ROOM)) throw e;
      busy = e;
      dlog('annonce', 'voix : Flash TTS surchargé, nouvel essai dans ' + wait / 1000 + ' s', { essai: i + 2 });
      await flashRetryWait(wait);
    }
  }
}
// 2.69.3 (Luc, 10 décembre : l'animatrice a posé la question, donné la réponse, puis s'est donné le point) : Flash-Lite
// TTS fait parfois dire les répliques d'un animateur avec la voix de l'autre, dans un dialogue (défaut connu, signalé
// sur le forum de Google ; Google le réserve à la voix d'un seul interlocuteur). Choix de Luc : les dialogues passent
// par Flash TTS, en une demande ; sans lui, Flash-Lite TTS réplique par réplique, une voix par demande. Les annonces à
// une voix gardent le modèle des Réglages.
const isDialog = (turns) => (turns || []).some((t) => t.speaker === 'B') && (turns || []).some((t) => t.speaker !== 'B');
// 2.70.7 (choix de Luc, 13 décembre) : le passage éclair. Un personnage de l'équipe passe au studio le temps d'une
// seule intervention, les deux animateurs au micro : trois voix. Réservé aux clés payantes (Claude, ou Gemini avec
// facturation : la voix se demande en deux ou trois morceaux au lieu d'un), une fois par émission au plus, dans un
// interlude, après les premiers titres ; jamais pendant la visite d'un invité, ni avec une dédicace ou un jeu.
const FLASH_CHANCE = 0.25;
const FLASH_AFTER = 3;
const flashOn = () => castOn() && !!settings.duo && useGemini() && hasGemini && paidKey() && !!settings.claudeAnnounce;
function flashPick(s, kind, busy) {
  if (!s || s.demo || s.flashDone || kind !== 'interlude' || !flashOn()) return null;
  if (s.guest || (busy && (busy.dedic || busy.game))) return null;
  if ((s.played || []).length < FLASH_AFTER || Math.random() >= FLASH_CHANCE) return null;
  // Un personnage pas encore venu dans l'émission, d'après sa fréquence (souvent, parfois, rare).
  const all = teamCast();
  const fresh = all.filter((c) => !(s.castSeen || []).includes(c.key));
  const list = fresh.length ? fresh : all;
  if (!list.length) return null;
  let r = Math.random() * list.reduce((n, c) => n + (c.weight || 1), 0);
  const c = list.find((x) => (r -= x.weight || 1) <= 0) || list[list.length - 1];
  const voice = castVoiceOf(c);
  return { key: c.key, name: c.name, gender: c.gender, role: c.role, fiche: c.fiche, accent: accentOf(c), voice, direction: guestDirection({ voice, style: 'chaleureux' }, c, sameGenderHostIsB(c.gender)) };
}
// 2.78.0 : l'invité présent, au format d'un passage éclair, quand une intervention se joue à trois voix (guestTrio).
function guestTrioView(guest, cast) {
  return { trio: true, key: guest.key, name: guest.name, gender: guest.gender, role: guest.role, fiche: cast ? cast.fiche : '', accent: cast ? accentOf(cast) : radioAccent(),
    voice: guest.voice, direction: guestDirection(guest, cast, sameGenderHostIsB(guest.gender)) };
}
// Les morceaux de la voix d'une intervention à trois : les répliques qui se suivent, tant qu'elles n'ont que deux voix, vont
// ensemble (une seule demande, un vrai dialogue : « A B », puis « C A C »). Deux à quatre demandes au lieu d'une. La réplique
// dite en entrant ou en partant est à part : la page lui donne sa distance.
function trioPieces(turns, voices) {
  const groups = [];
  const far = (t) => settings.micDistance !== 'off' && t.speaker === 'C' && ['entree', 'sortie'].includes(micCue(t.emotion));
  for (const t of turns) {
    const last = groups[groups.length - 1];
    const who = last ? new Set(last.turns.map((x) => x.speaker).concat([t.speaker])) : null;
    if (last && !last.mic && !far(t) && who.size <= 2) last.turns.push(t);
    else groups.push({ turns: [t], mic: far(t) ? micCue(t.emotion) : '' });
  }
  return groups.map((g) => {
    const who = [...new Set(g.turns.map((t) => t.speaker))];
    // La demande de voix ne connaît que « A » et « B » : le premier qui parle dans ce morceau, puis l'autre.
    const list = g.turns.map((t) => Object.assign({}, t, { speaker: t.speaker === who[0] ? 'A' : 'B' }));
    return { turns: g.turns, model: who.length > 1 ? FLASH_TTS : voiceModel(), mic: g.mic || 'normal',
      req: { turns: list, voiceA: voices[who[0]], voiceB: voices[who[1] || who[0]], style: g.turns[0].style } };
  });
}
// Les morceaux de la voix d'un passage éclair : les répliques d'A et B qui se suivent (un dialogue en une demande à
// Flash TTS ; avec lite, Flash-Lite réplique par réplique), et celles de C, avec sa voix seule.
// 2.77.1 : l'animateur du même genre qu'un personnage, pour la ligne de contraste de sa voix : B s'il est le seul.
function sameGenderHostIsB(gender) {
  const gv = geminiVoices();
  return genderOfGemini(gv.a) !== gender && genderOfGemini(gv.b) === gender;
}
// 2.77.1 : le prénom du personnage (ou son surnom : « dite … », « que les habitués appellent … ») dit par A ou B juste avant
// sa première réplique, et après sa dernière (journal).
function flashNicknames(f) {
  const out = [f.name];
  const m = String(f.fiche || '').match(/(?:dite?|surnommée?|qu[e’']\s*(?:on|les habitués|tout le monde)\s+appellent?)\s+(\p{Lu}[\p{L}-]+)/u);
  if (m) out.push(m[1]);
  return out.filter(Boolean).map((x) => C.norm(x));
}
function flashNamed(turns, f) {
  const names = flashNicknames(f);
  const has = (t) => !!t && t.speaker !== 'C' && names.some((n) => (' ' + C.norm(t.text) + ' ').includes(' ' + n + ' '));
  const first = turns.findIndex((t) => t.speaker === 'C');
  let last = -1;
  turns.forEach((t, i) => { if (t.speaker === 'C') last = i; });
  return { in: first > 0 && has(turns[first - 1]), out: last >= 0 && turns.slice(last + 1).some(has) };
}
function flashPieces(turns, voices, lite) {
  const groups = [];
  for (const t of turns) {
    const c = t.speaker === 'C';
    const last = groups[groups.length - 1];
    if (last && last.c === c) last.turns.push(t);
    else groups.push({ c, turns: [t] });
  }
  const pieces = [];
  for (const g of groups) {
    if (g.c) {
      // 2.77.5 : sa place au micro (de loin, puis à sa place : il entre en parlant).
      pieces.push({ turns: g.turns, model: lite ? LITE_TTS : voiceModel(), mic: settings.micDistance !== 'off' && ['entree', 'sortie'].includes(micCue(g.turns[0].emotion)) ? micCue(g.turns[0].emotion) : 'normal',
        req: { turns: g.turns.map((t) => Object.assign({}, t, { speaker: 'A' })), voiceA: voices.C, voiceB: voices.C, style: g.turns[0].style } });
    } else if (!lite && isDialog(g.turns)) {
      pieces.push({ turns: g.turns, model: FLASH_TTS, req: { turns: g.turns, voiceA: voices.A, voiceB: voices.B, style: g.turns[0].style } });
    } else {
      for (const sr of speakerRuns(g.turns)) pieces.push({ turns: sr.turns, model: lite ? LITE_TTS : voiceModel(), req: ttsRun(sr.turns, voices.A, voices.B) });
    }
  }
  return pieces;
}
// Les morceaux qui se suivent à la même place au micro n'en font qu'un pour la page.
function micMerge(segs, pieces) {
  const merged = [];
  segs.forEach((sg, i) => {
    const mic = pieces[i].mic || 'normal';
    const last = merged[merged.length - 1];
    if (last && last.mic === mic) last.dur = Math.round((sg.at + sg.dur - last.at) * 1000) / 1000;
    else merged.push({ at: sg.at, dur: sg.dur, mic });
  });
  return merged;
}
// Les morceaux demandés deux à la fois (cap : pour l'ensemble, 30 s au plus chacun), puis assemblés.
async function ttsPieces(pieces, cap, airAt) {
  const parts = new Array(pieces.length);
  const until = Date.now() + cap;
  let next = 0;
  const worker = async () => {
    while (next < pieces.length) {
      const i = next++;
      const wait = Math.min(30000, until - Date.now());
      if (!(wait > 0)) throw new Error('délai dépassé');
      parts[i] = await ttsAsk(Object.assign({}, pieces[i].req, { model: pieces[i].model }), wait, airAt);
    }
  };
  await Promise.all(Array.from({ length: Math.min(LINE_BY_LINE_AT_ONCE, pieces.length) }, worker));
  const joined = joinWavs(parts.map((x) => b64ToBuffer(x.b64)), pieces.slice(1).map((pc) => (pc.turns[0].cut ? 0.08 : 0.28)));
  if (!joined) throw new Error('morceaux de voix illisibles');
  const merged = micMerge(joined.segs, pieces);
  return { buf: joined.buf, segs: merged.length > 1 ? merged : null, cle: parts.map((x) => x.cle).filter(Boolean)[0] || '' };
}
const flashUp = () => Date.now() >= flashDownUntil;
// Pour un dialogue, Flash-Lite réplique par réplique sert après tout échec de Flash TTS (limite du jour de ce modèle,
// surcharge, délai…), sauf une clé refusée ou absente : Flash-Lite n'y changerait rien.
const liteHelps = (e) => !/refusée|aucune clé/i.test(String((e && e.message) || ''));
// Deux demandes à la fois au plus (la clé gratuite a aussi une limite par minute).
const LINE_BY_LINE_AT_ONCE = 2;
// Les répliques qui se suivent du même animateur : un seul morceau.
function speakerRuns(turns) {
  const out = [];
  for (const t of turns || []) {
    const last = out[out.length - 1];
    if (last && (last.turns[0].speaker === 'B') === (t.speaker === 'B')) last.turns.push(t);
    else out.push({ turns: [t] });
  }
  return out;
}
// Les morceaux d'un dialogue (chacun d'un seul animateur, avec sa place au micro) demandés à part, puis assemblés.
// Rend { buf, segs, cle } ; segs : seulement si la place au micro change d'un morceau à l'autre (la page en garde 6).
async function ttsLineByLine(pieces, vA, vB, model, cap) {
  const parts = new Array(pieces.length);
  // cap : pour l'ensemble des demandes (30 s au plus chacune).
  const until = Date.now() + cap;
  let next = 0;
  const worker = async () => {
    while (next < pieces.length) {
      const i = next++;
      const wait = Math.min(30000, until - Date.now());
      if (!(wait > 0)) throw new Error('délai dépassé');
      parts[i] = await ttsAsk(Object.assign(ttsRun(pieces[i].turns, vA, vB), { model }), wait);
    }
  };
  await Promise.all(Array.from({ length: Math.min(LINE_BY_LINE_AT_ONCE, pieces.length) }, worker));
  const gaps = pieces.slice(1).map((pc) => (pc.turns[0].cut ? 0.08 : 0.28));
  const joined = joinWavs(parts.map((x) => b64ToBuffer(x.b64)), gaps);
  if (!joined) throw new Error('morceaux de voix illisibles');
  const merged = micMerge(joined.segs, pieces);
  return { buf: joined.buf, segs: merged.length > 1 ? merged : null, mic: merged.length === 1 ? merged[0].mic : 'normal', cle: parts.map((x) => x.cle).filter(Boolean)[0] || '' };
}
// Un dialogue en entier (test du duo, bilan) : Flash TTS d'abord, sinon Flash-Lite TTS réplique par réplique.
async function speakDialog(turns, vA, vB, style, cap, until) {
  if (flashUp()) {
    try {
      const r = await ttsAsk({ turns, voiceA: vA, voiceB: vB, style, model: FLASH_TTS }, Math.min(FLASH_WAIT, cap), until);
      return { buf: b64ToBuffer(r.b64), segs: null, model: FLASH_TTS, lines: 0, cle: r.cle || '' };
    } catch (e) {
      if (!liteHelps(e)) throw e;
      switchToLite(e);
    }
  }
  const pieces = speakerRuns(turns).map((run) => ({ turns: run.turns, mic: 'normal' }));
  const r = await ttsLineByLine(pieces, vA, vB, LITE_TTS, cap);
  return { buf: r.buf, segs: r.segs, model: LITE_TTS, lines: pieces.length, cle: r.cle };
}
function pauseGemini(why) {
  geminiPauseUntil = Date.now() + GEMINI_PAUSE_MS;
  dlog('annonce', 'voix Gemini en pause ' + Math.round(GEMINI_PAUSE_MS / 60000) + ' minutes', { raison: why, reprise: clockOf(geminiPauseUntil) });
}
async function prepareAnnouncement(s, kind, prev, next, atMs, opts) {
  const now = atMs || Date.now();
  const tp = timeParts(new Date(now));
  const role = roleFor(s, next);
  const progList = role === 'programme' ? programmeOf(s, next) : null;
  // Spécialiste invité : pendant son passage, il remplace le coanimateur (toujours en duo).
  const gPhase = kind === 'intro' ? '' : guestPhaseFor(s, next);
  const guest = gPhase && s.guest ? s.guest : null;
  const gSpeaks = !!(guest && guestSpeaks(gPhase));
  // Dédicace ou demande sur ce titre : lue juste avant lui.
  const dedic = next && next.dedic && !next.dedic.done && kind !== 'intro' ? next.dedic : null;
  // 2.73.0 : un titre proposé par l'invité, et lui au micro pour en parler (sa proposition, la contre-offre, son départ).
  const recoHere = !!(gSpeaks && next && next.gpick && next.gpick.kind !== 'sel' && next.gpick.vid === guest.vid);
  const contreHere = recoHere && next.gpick.kind === 'contre';
  // 2.78.0 : à trois voix (guestTrio), l'invité est « C » et les deux animateurs gardent leur place. Sinon, il prend celle
  // de « B » (gTalks) : une voix de synthèse ne sait faire que deux personnes à la fois.
  const gTrio = gSpeaks && guestTrio(guest, gPhase, !!dedic || hookDue(s, next) || contreHere || !!changeFor(s, next));
  const gTalks = gSpeaks && !gTrio;
  // La contre-offre est celle d'un animateur en particulier (planGuestReco) : c'est lui qui la défend.
  // À son départ, si le titre qu'il avait proposé passe enfin, c'est à ce même animateur de tenir parole.
  const recoBy = contreHere ? next.gpick.host : recoHere && guest.reco && guest.reco.contre && guest.reco.contre.gpick ? guest.reco.contre.gpick.host : '';
  const recoSide = recoBy && duoOnAir() ? (recoBy === hostNames().B ? 'B' : 'A') : '';
  if (recoSide) guest.stay = recoSide;
  // L'invité parle avec le second animateur (2.42) : pour cette intervention, c'est lui que l'IA appelle « A »,
  // avec son prénom, sa fiche, ses souvenirs, ses choix de titres et sa voix. Le premier laisse la parole.
  const stayB = gTalks && guest.stay === 'B' && duoOnAir();
  const plan = planAnnouncement(s, kind, prev, next, atMs, role, progList ? progList.length : 0, !!(gSpeaks || dedic || hookDue(s, next) || (next && (next.pick || next.gpick))));
  // Exemple « anecdote » des Réglages : une vraie histoire sur le titre, tirée des fiches.
  if (s.demo === 'anecdote') {
    plan.angle = (plan.duo ? ANGLES_DUO : ANGLES_SOLO).find((a) => a.id === 'anecdote_oeuvre') || plan.angle;
    plan.long = true;
    if (plan.duo) plan.turns = Math.max(plan.turns || 0, 4);
  }
  const cast = castOf(guest);
  // 2.79.0 : l'anecdote sur les titres passés (pas avec un titre qu'il propose, ni un changement d'ambiance, qui a sa forme).
  const story = gSpeaks && !recoHere && !changeFor(s, next) && !(plan.angle && plan.angle.id === 'programme') ? await guestStory(s, guest, gPhase, now) : null;
  if (gSpeaks && cast) {
    // Un personnage n'est pas un spécialiste : pas de fiche sur le titre, une conversation à sa façon. Le programme
    // garde sa forme quand il s'ouvre ; ailleurs, la chronique ou la culture courte laissent la place.
    plan.duo = true;
    // 2.73.0 : il glisse une envie de titre (sa proposition), à la place de la conversation de son passage.
    const cAngle = (k) => (gTrio && CAST_ANGLES['trio_' + k]) || CAST_ANGLES[k];
    const cTxt = !recoHere ? cAngle(gPhase) : gPhase === 'passage' ? cAngle('reco') : cAngle(gPhase) + ' ' + CAST_ANGLES.reco_titre;
    if (plan.angle && plan.angle.id === 'programme') plan.angle = Object.assign({}, plan.angle, { txt: plan.angle.txt + ' ' + cTxt });
    else if (recoHere) {
      plan.angle = { id: 'perso_reco', txt: cTxt };
      plan.long = false;
    } else if (story) {
      // Un personnage n'est pas spécialiste : il ramène le titre sur la table, et c'est un animateur qui raconte.
      plan.angle = { id: 'perso_anecdote', txt: gPhase === 'depart' ? cAngle('depart') + ' ' + CAST_ANGLES.depart_anecdote : cAngle('anecdote') };
      plan.cat = 'anecdotes';
      plan.long = true;
      plan.free = false;
    } else {
      const talk = gPhase === 'passage' ? otherAngle(s, kind, true, prev) : null;
      plan.angle = { id: 'perso_' + gPhase, txt: cAngle(gPhase) + (talk ? ' ' + talk.txt : ''), topic: talk ? talk.topic || '' : '',
        fams: talk ? talk.fams || [] : [], cb: talk ? talk.cb || '' : '', open: talk ? talk.open || null : null };
      plan.long = false;
      plan.free = true;
      if (!plan.pivot) plan.pivot = drawPivot(s, false);
    }
    plan.turns = Math.max(plan.turns || 0, gTrio ? 5 : gPhase === 'arrivee' ? 4 : 3);
    if (plan.opener === 'B' && gPhase === 'arrivee') plan.opener = 'A';
  } else if (gTalks) {
    plan.duo = true;
    // Pas de vrai ou faux pendant qu'un invité parle (2.42) : le pari et le score sont ceux des deux animateurs.
    // 2.73.0 : sa proposition prend la place de la notion du passage, ou de l'anecdote tirée (sauf un programme).
    const gTxt = !recoHere ? (story ? GUEST_ANGLES[gPhase === 'depart' ? 'depart_anecdote' : 'anecdote'] : GUEST_ANGLES[gPhase]) : gPhase === 'passage' ? GUEST_ANGLES.reco : gPhase === 'depart' ? GUEST_ANGLES.depart_reco : GUEST_ANGLES[gPhase] + ' ' + GUEST_ANGLES.reco;
    if (gPhase === 'arrivee' && !recoHere && !(plan.angle && plan.angle.id === 'programme')) {
      // 2.79.0 : on papote. Pas de fiche : l'IA en ferait un exposé.
      plan.angle = { id: 'invite_arrivee', txt: gTxt };
      plan.cat = 'bavardage';
      plan.free = true;
      if (!plan.pivot) plan.pivot = drawPivot(s, false);
    } else if (story) {
      plan.angle = { id: 'invite_anecdote', txt: gTxt };
      plan.cat = 'anecdotes';
      plan.free = false;
    }
    else if (plan.angle && plan.angle.id !== 'jeu' && (plan.angle.id === 'programme' || (plan.angle.facts && !recoHere))) plan.angle = Object.assign({}, plan.angle, { txt: plan.angle.txt + ' ' + gTxt });
    else plan.angle = { id: recoHere ? 'invite_reco' : 'invite_' + gPhase, txt: gTxt, facts: 'next' };
    // 2.70.0 : plus de place pour l'invité (avant : 3 ou 4 répliques, la place longue seulement à son arrivée).
    plan.turns = Math.max(plan.turns || 0, gPhase === 'depart' ? 4 : 5);
    plan.long = true;
    if (plan.opener === 'B' && gPhase === 'arrivee') plan.opener = 'A';
  }
  // 2.70.0 : un spécialiste au micro : la pleine puissance (guestPower), et la notion de ce passage.
  const gStage = gTalks && !cast;
  const power = gStage ? guestPower() : aiPower();
  // 2.74.0 (journal de Luc du 14 décembre : une dédicace pour un animateur lue par l'autre seul, sans un mot de lui) : une
  // dédicace adressée à l'un des animateurs se joue à deux, et c'est lui qui réagit.
  const dedicHost = dedic && !gTalks ? hostNamed(dedic.to) : '';
  if (dedicHost && duoOnAir() && !s.demo) plan.duo = true;
  if (dedic && plan.duo) plan.turns = Math.max(plan.turns || 0, 3);
  const duo = plan.duo;
  const v = s.variety;
  // En duo, une annonce dite par un seul animateur alterne entre les deux (2.35) : avant, c'était toujours
  // l'animateur principal, qui parlait donc bien plus que l'autre. Sur un choix d'animateur, c'est celui qui a
  // choisi le titre qui le lance.
  const duoShow = settings.voiceEngine === 'gemini' && hasGemini && settings.duo;
  const soloB = !duo && duoShow && !s.demo && kind !== 'intro' && (next && next.pick ? next.pick.who === 'B' : Math.random() < (v.soloLast === 'B' ? 0.25 : v.soloLast === 'A' ? 0.75 : 0.5));
  if (!duo && duoShow && !s.demo) v.soloLast = soloB ? 'B' : 'A';
  const speakers = duo ? (gTalks ? [stayB ? 'B' : 'A'] : ['A', 'B']) : [soloB ? 'B' : 'A'];
  const live = !!(settings.claudeAnnounce && hasKey);
  // 2.73.0 : le passage où l'invité propose un titre n'a pas de notion (sa proposition en tient lieu). 2.79.0 : ni son
  // arrivée (on papote), ni celui où il raconte une anecdote sur les titres passés.
  const lesson = gStage && live && !s.demo && !recoHere && !story && gPhase !== 'arrivee' ? guestLesson(s) : null;
  const desc = (t) => spokenTitle(t.title) + ' de ' + t.artist + (t.year ? ' (' + t.year + ')' : '');
  // La rubrique du programme (chronique, culture courte) n'existe que si elle raconte bien une anecdote (2.45).
  let inProg = programmeOn() && (role === 'chronique' || role === 'culture') && !plan.free && plan.cat === 'anecdotes';
  const ch = changeFor(s, next);
  if (ch) {
    // Radio automatique : le virage a été lancé à l'antenne par un animateur. 2.52.1 : la façon de l'amener est tirée
    // (« promesse tenue » revenait à chaque virage).
    plan.angle = { id: 'changement', txt: ch.auto
      ? (duo ? "Le virage promis tout à l'heure arrive avec ce titre : " + virageWay(s, true) + ', puis ils lancent le titre.'
        : "Le virage que tu avais promis tout à l'heure arrive avec ce titre : " + virageWay(s, false) + ', puis lance le titre.')
      : ch.teased
        ? (duo ? "Le changement d'ambiance annoncé tout à l'heure arrive avec ce titre : ils le rappellent en quelques mots, comme une promesse tenue, l'un réagit, puis ils lancent le titre."
          : "Le changement d'ambiance annoncé tout à l'heure arrive avec ce titre : rappelle-le en quelques mots, comme une promesse tenue, puis lance le titre.")
        : duo
          ? "L'ambiance change avec ce titre : ils l'annoncent avec entrain, l'un réagit au virage (surpris, ravi ou taquin), puis ils lancent le titre."
          : "L'ambiance change avec ce titre : annonce le virage avec entrain, puis le titre." };
    plan.long = false;
    if (duo && progList && progList.length >= 2) plan.turns = Math.max(plan.turns, 3);
  }
  // Titres verrouillés avant un changement : ils appartiennent encore à l'ancienne ambiance.
  const oldAmb = s.ambianceChange && !s.ambianceChange.done && next && s.ambianceChange.locked.includes(next.key) ? s.ambianceChange.from : '';
  // 2.51 : ces titres servent de sas ; la première intervention qui tombe dedans annonce le changement à venir.
  const soon = !ch && kind !== 'intro' && kind !== 'outro' && !s.demo ? changeSoonFor(s, next) : null;
  const c = {
    host: (settings.hostName || 'Alex').trim() || 'Alex', cohost: (settings.cohostName || 'Sam').trim() || 'Sam',
    // Le prénom de l'auditeur ne sert plus qu'à signer ses dédicaces : les animateurs parlent à tous les auditeurs.
    listener: (settings.listenerName || '').trim(),
    greet: tp.greet, time: tp.time, part: tp.part, prev, next, trend: trendOf(prev, next), ambiance: plainLabel(s.sel),
    weather: ''
  };
  // 2.71.2 : le point météo dit le temps à l'instant, la suite de la journée, demain ou après-demain (weatherReport).
  const wx = plan.sayWeather ? await weatherReport(s, now) : null;
  c.weather = wx ? wx.fr : '';
  c.weatherWhen = wx ? wx.when : '';
  c.timeEn = tp.timeEn;
  c.greetEn = tp.greetEn;
  c.ambianceEn = s.sel ? ambianceEn(s.sel) : c.ambiance;
  c.weatherEn = c.weather ? wx.en : '';
  // 2.77.0 : rien de neuf à dire (wx.none) : la météo attend le prochain créneau (dans deux heures), sans réessayer à
  // chaque intervention.
  if (plan.sayWeather && !c.weather) { plan.sayWeather = false; s.variety.weatherAt = wx && wx.none ? now : plan.prevWeatherAt; }
  // Conversation libre à la place du programme : les titres à venir ne sont pas présentés cette fois.
  let progShown = progList && progList.length >= 2 && !plan.free ? progList : null;
  // Conversation à l'ouverture d'un programme : elle sert d'accroche, puis les titres à venir sont rappelés.
  let upcoming = plan.free && progList && progList.length >= 2 ? progList : null;
  // Sans fiche, l'anecdote ou le jeu tirés laissent la place à un autre contenu : le programme et le rappel suivent.
  const noFacts = () => {
    const cat = replanNoFacts(s, plan, kind, prev, role, progList ? progList.length : 0);
    progShown = progList && progList.length >= 2 && !plan.free ? progList : null;
    upcoming = plan.free && progList && progList.length >= 2 ? progList : null;
    return cat;
  };
  // Réponse au jeu posé pendant le programme (vrai ou faux, question en suspens).
  let hookAnswer = null;
  if (hookDue(s, next)) {
    hookAnswer = Object.assign({}, s.hook);
    // Un invité au micro : le pari était celui de l'animateur absent. La réponse est donnée, sans pari ni score.
    if (gTalks) { hookAnswer.bet = null; hookAnswer.won = null; }
    else if (s.hook.type === 'pari' && duo && s.hook.bet) {
      hookAnswer.score = scoreAfter(s, s.hook.won, s.hook.asker);
      if (!s.hook.won && Math.random() < 0.35) hookAnswer.gage = pick(GAGES);
    }
  }
  // Éphéméride (culture courte, au plus 2 fois par émission, espacées de 40 min).
  let eph = null;
  let ephKeys = [];
  if (live && role === 'culture' && !plan.free && plan.cat === 'anecdotes' && !hookAnswer && !ch && rubriqueOn('ephemeride') && (v.ephN || 0) < 2 && now - (v.ephAt || 0) > 40 * 60e3 && Math.random() < 0.4) {
    // Journal d'antenne (2.46) : un fait déjà proposé ne l'est plus. Trois faits au plus sont montrés à l'IA, et tous
    // les trois sont notés quand l'intervention passe (dans le journal du 28/11, le même fait est passé deux fois le
    // même jour, dans deux émissions : l'éphéméride n'avait aucune mémoire).
    const day = new Date(now);
    const ephKey = (x) => 'e:' + day.getDate() + '-' + (day.getMonth() + 1) + ':' + (x.year || '') + ':' + C.norm(String(x.text || '')).slice(0, 50);
    const items = (await ephemerideItems(day, s)).filter((x) => s.demo || !airSeen(ephKey(x))).slice(0, 3);
    if (items.length) {
      ephKeys = items.map(ephKey);
      eph = { date: dayLabel(new Date(now)), items };
      plan.angle = { id: 'ephemeride', txt: duo
        ? "Un moment éphéméride : l'un raconte un fait musical qui s'est passé un jour comme aujourd'hui, l'autre réagit, puis ils relancent le titre."
        : "Un moment éphéméride : raconte un fait musical qui s'est passé un jour comme aujourd'hui, puis relance le titre." };
      plan.long = true;
      if (duo) plan.turns = 3;
      v.ephAt = now;
      v.ephN = (v.ephN || 0) + 1;
    }
  }
  // 2.77.0 : un flash-back (Luc : « tiens, l'autre jour on avait parlé de ça ») : un moment d'une autre émission, tiré
  // de l'historique d'antenne, à la place d'une discussion ou d'un bavardage. Deux fois par émission au plus, espacés.
  let fb = null;
  if (live && !s.demo && !plan.free && (plan.cat === 'discussions' || plan.cat === 'bavardage') && !hookAnswer && !ch && !eph && rubriqueOn('flashback') &&
    (v.flashbackN || 0) < 2 && now - (v.flashbackAt || 0) > FLASHBACK_GAP && Math.random() < FLASHBACK_CHANCE) {
    fb = flashbackPick(s, prev, next, now);
    if (fb) {
      plan.angle = { id: 'flashback', txt: duo ? FLASHBACK_ANGLE.duo : FLASHBACK_ANGLE.solo };
      if (duo) plan.turns = Math.max(plan.turns || 3, 3);
      v.flashbackAt = now;
      v.flashbackN = (v.flashbackN || 0) + 1;
      dlog('annonce', 'flash-back prévu', { souvenir: fb.idea, quand: fb.when, meme_artiste: fb.same });
    }
  }
  let facts = '';
  let factSrc = '';
  let gTitle = '';
  // Sujets de l'anecdote (artiste, titre, style) : pour ne pas raconter deux fois la même histoire.
  const subjects = [];
  const styleSubject = (t) => 'g:' + (((t && t.style) || (s.sel && s.sel.style) || '') + '/' + ((t && t.sub) || (s.sel && s.sel.sub) || ''));
  // Journal d'antenne (2.46) : une anecdote sur cet artiste vient de passer (deux fois la même musicienne à 25 minutes
  // d'écart dans le journal du 28/11). Pas une de plus tout de suite : un autre contenu prend la place.
  const soonArtist = live && !s.demo && !gSpeaks && !eph && plan.cat === 'anecdotes' && plan.angle && /^anecdote/.test(plan.angle.id) && plan.angle.facts && plan.angle.facts !== 'genre'
    ? [plan.angle.facts === 'prev' ? prev : next].filter(Boolean).find((t) => airArtistSoon(s, t.artist, now)) || null : null;
  if (soonArtist) facts = 'AUCUNE FICHE';
  if (story) {
    facts = story.facts;
    factSrc = story.src;
    subjects.push(...story.subjects);
  } else if (plan.angle && plan.angle.facts && live && !soonArtist) {
    if (plan.angle.facts === 'genre') {
      const g = await genreFacts(prev || next, s.sel);
      if (g) { facts = 'Fiche du style « ' + g.title + ' » (Wikipédia) : ' + g.text; factSrc = 'style'; gTitle = g.title; }
      else facts = 'AUCUNE FICHE';
      subjects.push(styleSubject(prev || next));
    } else {
      const whoList = (plan.angle.facts === 'both' ? [prev, next] : [plan.angle.facts === 'prev' ? prev : next]).filter(Boolean);
      // Pas de flash concert dans un jeu : ses dates ne font pas une affirmation à deviner.
      const got = await Promise.all(whoList.map((t) => factsFor(t, { concerts: plan.angle.id !== 'jeu' && t === next })));
      facts = got.map((f) => f.text).filter(Boolean).join('\n');
      factSrc = got.map((f) => f.src).filter(Boolean).join(' / ');
      whoList.forEach((t, i) => { if (got[i].text) subjects.push('a:' + C.artistKey(t.artist), 's:' + C.keyOf(t.artist, t.title)); });
      // Rien sur ce titre ni sur ce groupe : une anecdote de culture musicale sur le style à la place.
      if (!facts && /^anecdote/.test(plan.angle.id) && whoList.length) {
        const who = whoList[whoList.length - 1];
        const g = await genreFacts(who, s.sel);
        if (g) { facts = 'REPLI\nFiche du style « ' + g.title + ' » (Wikipédia) : ' + g.text; factSrc = 'style (repli)'; }
        else facts = 'AUCUNE FICHE';
        subjects.push(styleSubject(who));
      }
    }
  }
  // 2.70.0 : la notion de l'invité s'appuie aussi sur la fiche du style (Wikipédia), en plus de celle du titre.
  if (lesson && facts !== 'AUCUNE FICHE') {
    const gf = await genreFacts(next || prev, s.sel).catch(() => null);
    if (gf && gf.text) { facts = (facts ? facts + '\n' : '') + 'Fiche du style « ' + gf.title + ' » (Wikipédia), pour la notion de l\'invité : ' + gf.text; factSrc = (factSrc ? factSrc + ' + ' : '') + 'style'; }
  }
  // Anecdote sans aucune fiche (2.39) : ni le titre, ni l'artiste, ni le style. L'IA recevait alors « raconte un
  // fait de culture générale vrai et connu » : elle inventait, ou décrivait le son d'un morceau qu'elle n'entend
  // pas (« cette ligne de basse toute ronde »). Un contenu qui n'a pas besoin de fiche prend la place : selon la
  // répartition, une présentation du titre, une discussion ou un bavardage (2.45 ; avant, toujours une conversation).
  if (facts === 'AUCUNE FICHE' && plan.angle && /^anecdote/.test(plan.angle.id)) {
    const was = plan.angle.id;
    dlog('annonce', (soonArtist ? 'anecdote sur ' + soonArtist.artist + ' il y a peu : ' : 'anecdote sans fiche : ') + noFacts() + ' à la place', { angle: was, pour: next ? next.title : '' });
    inProg = false;
    facts = '';
    factSrc = '';
    subjects.length = 0;
  }
  // Feuilleton de la soirée : la culture du style racontée en épisodes, dans l'ordre de l'article.
  let episode = null;
  if (inProg && gTitle && plan.angle && plan.angle.id === 'anecdote_culture') {
    v.episodes = v.episodes || {};
    const ep = v.episodes[gTitle] || (v.episodes[gTitle] = { n: 0, last: '' });
    ep.n++;
    episode = { n: ep.n, title: gTitle, prev: ep.last };
    plan.episodeRef = ep;
  }
  // Le jeu (2.38) : un type de conversation parmi les autres, tiré par planAnnouncement. À l'ouverture d'un
  // programme, en « À chaque titre » : vrai ou faux ou question en suspens sur le deuxième titre annoncé, réponse
  // juste avant lui. Sinon : vrai ou faux express sur le titre suivant. Sans fiche fiable, pas de jeu : une autre
  // conversation prend sa place.
  let express = null;
  let hook = null;
  let hookFacts = '';
  if (plan.angle && plan.angle.id === 'jeu') {
    const gameOn = live && !s.hook && !hookAnswer && !eph && !ch;
    // Pas de question en suspens quand un invité est annoncé : sa réponse tomberait pendant sa visite.
    // 2.60.0 : le jeu en deux temps est un vrai ou faux : seulement si le vrai ou faux est coché.
    if (gameOn && !guest && upcoming && settings.radioFreq === 'every' && gamesOn().includes('vraifaux')) {
      const t2 = upcoming[1];
      const f = await factsFor(t2, { concerts: false });
      if (f.text) {
        const type = Math.random() < 0.57 ? 'pari' : 'question';
        const truth = flip();
        const bets = duo && type === 'pari';
        const asker = duo ? nextAsker(s) : 'A';
        const b = drawBet(truth, asker);
        noteAsker(s, asker);
        hook = { id: uid(), type, forKey: t2.key, title: desc(t2), truth, bet: bets ? b.bet : null, won: bets ? b.won : null, asker,
          subjects: ['a:' + C.artistKey(t2.artist), 's:' + C.keyOf(t2.artist, t2.title)] };
        hookFacts = f.text;
        // La fiche du titre suivant ne sert pas à ce jeu-là.
        facts = '';
        factSrc = '';
        subjects.length = 0;
        plan.angle = Object.assign({}, plan.angle, { txt: duo ? GAME_ANGLE.hook.duo : GAME_ANGLE.hook.solo });
      }
    }
    // 2.60.0 : sept jeux (voir mdj-jeux.js). Le duel n'a besoin que des durées : il se joue même sans fiche.
    if (!hook && gameOn) {
      express = await buildGame(s, prev, next, facts && facts !== 'AUCUNE FICHE' ? facts : '', duo, duo ? nextAsker(s) : 'A');
      if (express) {
        noteGame(s, express.game);
        noteAsker(s, express.asker);
        const g = gameById(express.game);
        plan.angle = Object.assign({}, plan.angle, { txt: duo ? g.duo : g.solo });
      }
    }
    if (hook || express) {
      // 2.60.0 : un jeu en plusieurs essais (l'année, les indices) demande plus de répliques.
      if (duo) plan.turns = Math.max(plan.turns, Math.min(7, (express && express.turns) || 4));
      // 2.74.0 (journal de Luc du 14 décembre : « un à zéro pour toi » à celui qui posait la question, « deux à zéro pour
      // moi » après le bon pari de l'autre) : celui qui pose ouvre (2.74.2 : A ou B, à tour de rôle).
      plan.opener = (hook && hook.asker) || (express && express.asker) || 'A';
    } else {
      dlog('annonce', 'jeu impossible cette fois (pas de fiche fiable, ou un autre jeu en cours) : ' + noFacts() + ' à la place', { pour: next ? next.title : '' });
      facts = '';
      factSrc = '';
      subjects.length = 0;
    }
  }
  const told = subjects.length ? toldFor(subjects) : [];
  // Noms de l'entourage (2.45.1) : un nom « de plus » est permis de temps en temps, jamais deux fois de suite.
  // Tiré par Mood DJ quand l'intervention s'appuie sur une fiche : environ une sur cinq (NAME_CHANCE, sans doublé).
  const withFacts = !!(live && facts && facts !== 'AUCUNE FICHE');
  const nameOk = withFacts && !s.demo && !v.nameLast && Math.random() < NAME_CHANCE;
  if (withFacts && !s.demo) v.nameLast = nameOk;
  const rub = inProg ? rubriqueFor(role, plan.angle, { hookAnswer, express, eph, episode, next }) : null;
  const stats = live && !hook && !express ? statsFor(s, next, now) : '';
  const local = facts && facts !== 'AUCUNE FICHE' ? localHint(facts.replace(/^REPLI\n/, '')) : '';
  const pub = (h) => h && { type: h.type, title: h.title, truth: h.truth, bet: h.bet, won: h.won, question: h.question || '', answer: h.answer || '', said: h.said || '', score: h.score || null, gage: h.gage || '' };
  // Niveau d'émotion de cette intervention (fixe, ou choisi par le mode Auto).
  const emo = s.demo === 'chant' && ['sobre', 'pose'].includes(emotionFor(s, kind, prev, next, {})) ? 'expressif'
    : emotionFor(s, kind, prev, next, { dedic, guestPhase: gPhase, won: !!((hookAnswer && hookAnswer.won) || (express && express.won)), change: !!ch });
  if (s && !s.demo) s.lastEmotion = emo;
  // 2.55.2 : la distance au micro est décidée avant l'écriture (une arrivée, une remarque lancée de loin, un départ,
  // l'arrivée ou le départ d'un invité), pour que le texte, la voix et le son racontent le même déplacement.
  let micPlan = live ? micPlanFor(s, kind, emo, { duo, gTalks, gPhase, opener: plan.opener }) : null;
  const noteMic = () => dlog('annonce', 'distance au micro prévue', { qui: micPlan.who, quoi: MIC_NAMES[micPlan.cue] || micPlan.cue, invite: !!micPlan.guest });
  if (micPlan) noteMic();
  if (emotionSetting() === 'auto') dlog('annonce', 'émotions auto : ' + emo, { kind, energie: next && next.energy, moment: (s.sel || sel).moment, humeur: (s.sel || sel).mood || '' });
  let text = '';
  let hidden = {};
  // Radio automatique (2.48) : l'envie de virage qu'un animateur lance dans cette intervention, s'il y en a une.
  let autoCap = null;
  let rubFirst = true;
  let rewritten = '';
  const payloadSeen = { show: 0, before: 0 };
  let fromClaude = false;
  let textInfo = 'phrases toutes faites';
  const t0 = Date.now();
  // Seul à l'antenne, un animateur ne parle que de ses propres choix (il ne dirait pas « mon choix » pour celui de l'autre).
  const picks = live && !s.demo ? pickPayload(s, prev, next, duo, gTalks, soloB, stayB) : null;
  // 2.73.0 : un titre proposé par un invité (mdj-invites.js).
  const recoView = live && !s.demo ? guestRecoView(s, next, gSpeaks, guest) : null;
  // 2.78.0 : à trois voix, celui des deux animateurs qui avait fait la contre-offre.
  if (recoView && gTrio && recoSide === 'B') recoView.by = 'B';
  // 2.52 : familles de thèmes du sujet imposé. Notées tout de suite : l'intervention suivante, préparée avant que
  // celle-ci passe, ne retombera pas dessus. Les familles au repos (dans l'heure, ou dans l'émission) sont dites à l'IA.
  const famImposed = (plan.angle && plan.angle.fams) || [];
  if (live && !s.demo) themePlanNote(s, famImposed, now);
  // 2.52.1 : les motifs épuisés de l'émission (objets, personnages, surnoms, gags déjà utilisés).
  const mots = live && !s.demo ? motifsUsed(s, now) : [];
  // Dosage des fiches, dynamique du dialogue et humeur du jour : tirés par Mood DJ (voir ficheFocus).
  const focus = live && !s.demo ? ficheFocus(s, kind, speakers, now) : null;
  // Pour l'IA, celui qui reçoit l'invité est « A » : son expression, son détail et son humeur changent d'étiquette.
  const asA = (x) => (x ? Object.assign({}, x, { who: 'A' }) : null);
  let focusView = stayB && focus ? Object.assign({}, focus, { tic: asA(focus.tic), facet: asA(focus.facet), mood: { A: focus.mood.B, B: '' } }) : focus;
  const me = stayB ? { name: c.cohost, style: settings.cohostStyle, gender: hostGenders().cohost } : { name: c.host, style: settings.hostStyle, gender: hostGenders().host };
  let dyn = live && duo && !gSpeaks && !s.demo ? pickDynamic(s, plan.angle, emo) : null;
  // 2.57 : une façon de revenir à la musique à inventer (seulement pour une conversation, qui en a besoin).
  const pivotCb = plan.pivot === PIVOT_CARTE && !!plan.free && live && !s.demo;
  // Émission à deux sans invité au micro : les deux fiches partent toujours, que l'annonce soit un dialogue ou dite
  // par un seul. La partie fixe des consignes est alors la même pour toutes les annonces, et son cache sert à chacune.
  const team = duoShow && !gTalks;
  // 2.70.7 : un personnage en coup de vent, le temps de cette intervention (flashPick).
  // 2.78.0 : ou l'invité lui-même, quand il est là et que cette intervention se joue à trois : mêmes voix, mêmes morceaux.
  const flash = live && duo && gTrio ? guestTrioView(guest, cast) : live && duo && !gTalks ? flashPick(s, kind, { dedic: !!dedic, game: !!(hook || hookAnswer || express) }) : null;
  if (flash && flash.trio) {
    dlog('annonce', 'à trois voix', { avec: flash.name, moment: gPhase, voix: flash.voice });
    micPlan = settings.micDistance !== 'off' && emo !== 'sobre' && gPhase !== 'passage' ? { cue: gPhase === 'arrivee' ? 'entree' : 'sortie', who: 'C', guest: true } : null;
    if (micPlan) noteMic();
  } else if (flash) {
    plan.turns = Math.max(plan.turns || 0, 4);
    dlog('annonce', 'passage éclair prévu', { nom: flash.name, voix: flash.voice });
    // 2.77.5 : lui aussi entre en parlant ; c'est la seule réplique à distance de l'intervention.
    micPlan = settings.micDistance !== 'off' && emo !== 'sobre' ? { cue: 'entree', who: 'C', guest: true } : null;
    if (micPlan) noteMic();
  }
  let memory = null;
  // 2.74.0 : les promesses montrées à l'IA cette fois (promisesNow), comptées quand l'intervention passe.
  let offeredPromises = [];
  // 2.52 : ce que l'IA rapporte d'une carte blanche ou d'une case laissée libre (gardé quand l'intervention passe).
  let create = null;
  // 2.70.0 : la notion de l'invité, gardée quand l'intervention passe (guestLessonAired).
  let lessonAired = null;
  let famAired = famImposed.slice();
  let famRest = [];
  let motAired = [];
  let lore = null;
  if (live) {
    // Univers de la station : un seul élément, tiré par Mood DJ (2.52), et seulement de temps en temps.
    lore = s.demo ? null : lorePayload(s, kind, plan.angle && plan.angle.id === 'bavardage' ? (plan.angle.lore === 'focus' ? 'focus' : true) : false);
    // Ce que Mood DJ permet cette fois : le sujet imposé, l'élément de l'univers, le détail des fiches, le running gag.
    const famAllowed = famImposed.concat((lore && lore.fams) || [], (focus && focus.facet && focus.facet.f) || [], (focus && focus.gagFams) || []);
    // L'élément de l'univers et le running gag sont à placer cette fois : leurs familles passent au repos avec le sujet.
    // Le détail des fiches, lui, n'est que permis : il ne compte que si l'IA dit en avoir parlé.
    for (const f of ((lore && lore.fams) || []).concat((focus && focus.gagFams) || [])) if (!famAired.includes(f)) famAired.push(f);
    const restSet = s.demo ? new Set() : themeResting(s, now);
    famRest = [...restSet].filter((f) => !famAllowed.includes(f));
    // Journal d'antenne (2.46) : ce qui a déjà été dit, dans cette émission et dans les précédentes sur le même sujet
    // (2.52 : ou la même famille de thèmes).
    const lookKeys = [prev, next].filter(Boolean).flatMap((t) => ['a:' + C.artistKey(t.artist), 's:' + C.keyOf(t.artist, t.title)]).concat(subjects);
    const journal = s.demo ? null : airLinesFor(s, { subjects: lookKeys, angle: plan.angle ? plan.angle.id : '', cat: plan.cat, rub: rub ? rub.name : '', now, fams: famAllowed });
    if (!s.demo && (famImposed.length || famRest.length || mots.length || (lore && lore.pick))) {
      dlog('themes', 'familles de cette intervention', { sujet: famImposed.map(famName).join(', ') || (plan.angle && plan.angle.cb ? 'carte blanche' : ''),
        univers: lore ? (lore.fams || []).map(famName).join(', ') : '', au_repos: famRest.map(famName).join(', '), motifs_epuises: mots.map((m) => m.name + (m.prev ? ' (émission d’avant)' : '')).join(', ') });
    }
    if (journal) { payloadSeen.show = journal.show.length; payloadSeen.before = journal.before.length; }
    // Le nom de la rubrique n'ouvre l'intervention qu'une fois sur trois.
    rubFirst = !rub || Math.random() < 0.34;
    // Radio automatique : la raison du titre, et, de temps en temps, une envie de virage née de la conversation.
    const whimDue = autoWhimDue(s, plan, kind, { live: true, guest: !!guest && gPhase !== 'present', dedic: !!dedic, hook: !!(hook || hookAnswer || express),
      pick: !!((next && next.pick) || (picks && (picks.view.hostPick || picks.view.hostPickAfter))) });
    const iaPlan = !s.demo && iaMode() && iaFree() ? iaStep(s, next) : null;
    const iaIdea0 = iaPlan && iaPlan.talk && iaPlan.idea && plan.mixed ? iaPlan.idea : '';
    // 2.74.2 : une idée qui redemande un format déjà fait de l'émission (un « tu préfères ») n'est pas transmise.
    const iaIdea = iaIdea0 && ideaAllowed(s, iaIdea0) ? iaIdea0 : '';
    if (iaIdea0 && !iaIdea) dlog('annonce', 'idée du conducteur écartée : format déjà fait', { idee: iaIdea0 });
    // 2.57 : la façon de jouer laissée à l'IA cette fois, avec les exemples à ne pas recopier.
    const twistCb = !s.demo && plan.angle && plan.angle.twistCb ? plan.angle.twistCb : null;
    const inventView = s.demo || !(dyn && dyn.carte) && !pivotCb && !twistCb ? null : {
      dyn: dyn && dyn.carte ? madeExamples('d') : null,
      pivot: pivotCb ? madeExamples('p', '', !duo) : null,
      twist: !!twistCb
    };
    // 2.64.0 : les paroles du titre d'avant et du suivant, quand YouTube Music les a.
    const lyr = live && !s.demo && lyricsOn() ? await withTimeout(lyricsPair(prev, next), 3500).catch(() => null) : null;
    // 2.67.0 : plusieurs styles : le titre suivant fait glisser la station d'un style à l'autre.
    const shift = ch || soon ? null : styleShiftOf(s, prev, next);
    // 2.74.0 : une intervention, un point de départ ; le reste allégé (lightenPlan).
    if (!s.demo) {
      const lt = lightenPlan(plan, { dyn, focus: focusView, idea: iaIdea, solo: !duo, lore, talkover: kind === 'talkover' });
      dyn = lt.dyn;
      focusView = lt.focus;
      // 2.77.4 : l'élément de l'univers laissé de côté ne passe pas au repos (il n'est pas dit).
      if (lore && !lt.lore) {
        const keepFams = new Set(famImposed.concat((focus && focus.gagFams) || []));
        famAired = famAired.filter((f) => keepFams.has(f) || !(lore.fams || []).includes(f));
        lore = null;
      }
      if (lt.dropped.length) dlog('annonce', 'intervention allégée', { retire: lt.dropped.join(', '), garde: lt.kept.join(', ') || 'rien' });
    }
    // 2.77.4 (choix de Luc : « un sujet à la fois ») : une intervention qui a déjà son sujet (un sujet imposé ou laissé à
    // l'IA, un jeu, une rubrique, un flash-back, un invité ou un personnage au micro, un passage éclair, une dédicace, un
    // changement d'ambiance) ne reçoit ni le verdict sur un choix d'animateur (il attend la suivante : s.pickPending),
    // ni les promesses (sauf celle qui nomme le titre suivant), ni le sujet laissé en suspens. Le 15 décembre, « un
    // verdict tiède » tombait au milieu de « ce qu'on ne sait pas faire à son âge ».
    const ownSubject = !s.demo && !!((plan.angle && (plan.angle.topic || plan.angle.cb || plan.angle.id === 'jeu')) || hook || hookAnswer || express || rub || fb || gSpeaks || flash || dedic || ch);
    const waiting = [];
    if (ownSubject && picks && picks.view.hostPickAfter) {
      picks.view.hostPickAfter = null;
      picks.refs.after = null;
      waiting.push('verdict sur un choix');
    }
    // 2.74.0 (Luc, 14 décembre : « l'autre sait de quoi il parle ; plutôt que de poser des questions, il va dans le sens
    // de l'autre et en rajoute une couche ») : qui connaît l'histoire du titre, et ce que sait l'autre.
    const knows = !s.demo && duo && !gSpeaks && facts && facts !== 'AUCUNE FICHE' && plan.angle && plan.angle.facts && !hook && !express && !eph
      ? drawKnows(s, plan.angle.facts === 'prev' ? prev : next, picks) : null;
    // 2.74.0 : pas une chute à chaque fois.
    const plainEnd = !s.demo && plainEndFor(s, kind, { duo, game: !!(hook || hookAnswer || express), dedic: !!dedic, guest: gSpeaks, change: !!ch });
    let promises = !s.demo && kind !== 'intro' ? promisesNow(s) : [];
    if (ownSubject && promises.length) {
      const due = promises.filter((x) => promiseNamesNext(x.t, next));
      if (due.length < promises.length) waiting.push('promesses');
      promises = due;
    }
    offeredPromises = promises;
    const resting = s.demo ? [] : startersResting(s.lastLines);
    const payload = {
        kind, host: me.name, style: me.style, solo: duo ? '' : soloB ? 'B' : 'A', sparse: settings.radioFreq === 'change', time: tp.time, partOfDay: tp.part, today: dateParts(new Date(now)), lang: radioLang(), accent: accentOf(stayB ? 'B' : 'A'), accentB: (duo && !gTalks) || team ? accentOf('B') : '',
        ambiance: oldAmb || (plan.momentOk || promptUsed(s.sel) ? c.ambiance : isAuto(s.sel) ? autoLabel(s.sel) : styleText(s.sel)),
        // 2.53 : ce que l'IA a compris de la description (pas pendant un changement d'ambiance encore en route).
        cadre: !oldAmb && s.focus && s.focus.sum ? s.focus.sum : '',
        change: ch ? Object.assign({ from: ch.from, to: ch.to, auto: !!ch.auto, by: ch.by || '' }, ch.teased ? { teased: true } : {}) : null, auto: s.demo ? null : autoPayload(s, next, whimDue),
        changeSoon: soon ? { from: soon.ch.from, to: soon.ch.to, left: soon.left } : null,
        previous: prev ? desc(prev) : '', next: desc(next), trend: c.trend,
        weather: c.weather, weatherWhen: c.weatherWhen, recent: (s.lastLines || []).slice(power === 'max' ? -8 : power === 'eco' ? -3 : -5),
        angle: plan.angle ? plan.angle.txt : '', sayTime: plan.sayTime, sayStation: plan.sayStation,
        // 2.71.2 : la façon de dire l'heure et le nom de la station, variée (TIME_WAYS, STATION_WAYS).
        timeWay: plan.sayTime && kind !== 'intro' ? drawWay(TIME_WAYS, s.variety, 'timeWays') : '',
        stationWay: plan.sayStation && kind !== 'intro' ? drawWay(STATION_WAYS, s.variety, 'stationWays') : '',
        momentOk: plan.momentOk, yearOk: plan.yearOk, avoid: plan.avoid, openers: plan.openers, starters: resting,
        // 2.72.0 : les expressions au repos (trop entendues, ou « déjà entendu » dans tes avis), et des interventions plus
        // courtes si tu les as trouvées trop longues.
        restPhrases: s.demo ? [] : restPhrasesNow().slice(0, 10).concat(stockResting(now)).slice(0, 16), shorter: s.demo ? 0 : avisShorter(teamId()),
        // 2.77.0 : les ouvertures des émissions d'avant (à l'intro), et les débuts et lancements des derniers jours.
        introsBefore: kind === 'intro' && !s.demo ? introsBefore(s, now) : [], heard: s.demo ? null : heardLately(s, now),
        flashback: fb ? { when: fb.when, idea: fb.idea, gm: fb.gm, gu: fb.gu, who: fb.who, up: fb.up } : null,
        facons: s.demo ? {} : faconsFor({ kind, duo, now, game: !!(hook || express || hookAnswer), programme: !!progShown, pivot: !!plan.pivot,
          weather: !!c.weather, bye: !!(guest && gPhase === 'depart') }),
        // 2.59.0 : l'intro reste courte, même à pleine puissance (journal du 2 décembre : 49 s d'ouverture).
        turns: duo && power === 'max' && kind !== 'talkover' && kind !== 'intro' ? Math.min(8, (plan.turns || 4) + 2) : kind === 'intro' && duo ? Math.min(4, plan.turns || 4) : plan.turns, opener: plan.opener, facts, long: plan.long,
        role: formOf(plan), programme: progShown ? progShown.map(desc) : null, upcoming: upcoming ? upcoming.map(desc) : null, chatMode: !!plan.free, chatShow: !!(plan.free && chatAlways()), pivot: plan.pivot === PIVOT_CARTE ? '' : plan.pivot || '', programmeCycle: settings.radioFreq === 'every', told,
        nameOk, journal, rubFirst,
        rubrique: rub ? rub.name : '', hook: pub(hook), hookFacts, hookAnswer: pub(hookAnswer), express, ephemeride: eph, episode, stats, local,
        duo, cohost: gTalks ? guest.name : c.cohost, cohostStyle: gTalks ? guest.style : settings.cohostStyle,
        hostGender: me.gender, cohostGender: gTalks ? guest.gender : hostGenders().cohost,
        show: s.show ? { name: s.show.name, wake: !!s.show.wake } : null,
        dedic: dedic ? { to: dedic.to, msg: dedic.msg, from: dedic.from || c.listener, request: dedic.request, toHost: dedicHost && (duo || dedicHost === (soloB ? 'B' : 'A')) ? dedicHost : '' } : null,
        guest: guest ? { phase: gPhase, name: guest.name, gender: guest.gender, role: guest.role, quirk: guest.quirk, visits: guest.visits, away: stayB ? c.host : c.cohost, cast: !!cast,
          // 2.78.0 : un habitué (déjà venu), déjà annoncé dans l'émission, à trois voix, ou présent sans parler.
          known: cast ? castKnown(guest.key) : guest.visits > 0, announced: !!guest.announced, trio: gTrio, nod: gPhase === 'present' && guest.nod ? drawFacon(PRESENT_WAYS, 'g', duo, now) : '', accent: cast ? accentOf(cast) : radioAccent(), fiche: cast ? cast.fiche : '', place: gPhase === 'arrivee' ? placeFresh(stationPlaceText(), now) : '',
          lesson: lesson ? { hint: lesson.hint, done: lesson.done, exercise: !!lesson.exercise } : null,
          // 2.79.0 : de quoi on papote à son arrivée, et les titres passés dont il parle après la série.
          chat: gPhase === 'arrivee' ? drawFacon(ARRIVE_WAYS, 'a', duo, now) : '', music: gPhase === 'arrivee' && !s.demo,
          story: story ? { about: story.about, heard: story.heard } : null } : null,
        flash: flash && !flash.trio ? { name: flash.name, known: castKnown(flash.key), gender: flash.gender, role: flash.role, accent: flash.accent, fiche: flash.fiche, place: placeFresh(stationPlaceText(), now) } : null,
        guestReco: recoView,
        tags: settings.voiceEngine === 'gemini' && hasGemini, emotion: emo, tone: toneView(prev, next), sfx: settings.sfx !== false, sing: !!settings.sing || s.demo === 'chant', singNow: s.demo === 'chant',
        mic: settings.voiceEngine === 'gemini' && hasGemini && settings.micDistance !== 'off',
        micPlan: micPlan ? { cue: micPlan.cue, who: micPlan.who, guest: !!micPlan.guest } : null,
        power, persona: personaPayload(duo, gTalks, s, team, stayB), lore,
        // 2.52 : les familles de thèmes (pour la ligne CARNET), et celles qui sont au repos.
        // 2.77.5 : les personnages déjà nommés dans une ouverture récente, sauf s'ils sont là ou dans ce qui est à dire.
        loreRest: s.demo ? [] : loreRestNow([guest && guest.name, flash && flash.name, dedic && [dedic.to, dedic.msg, dedic.from].join(' ')].concat([prev, next].concat(progShown || [], upcoming || []).map((t) => t && t.artist + ' ' + t.title)), now),
        themes: themeNamesForPrompt(), themeRest: famRest.map(famName).filter(Boolean), motifs: mots.map((m) => m.name),
        focus: focusView, dynamic: dyn ? dyn.txt : '', cuts: duo && !gTalks ? plan.cuts : undefined,
        // 2.57 : ce que l'IA invente cette fois (une dynamique, une variante, une façon de revenir à la musique).
        invent: inventView,
        // 2.58 : au choix de l'IA, en carte blanche : l'intention de son conducteur pour ce moment.
        conducteur: iaIdea,
        lyrics: lyr,
        styleShift: shift,
        knows, plainEnd, promises: promises.map((x) => x.t),
        gameAsker: (hook && hook.asker) || (express && express.asker) || (hookAnswer && hookAnswer.asker) || 'A',
        ...(picks ? picks.view : {})
      };
    if (ownSubject && payload.persona && payload.persona.thread) {
      payload.persona = Object.assign({}, payload.persona, { thread: '' });
      waiting.push('sujet en suspens');
    }
    if (waiting.length) dlog('annonce', 'un sujet à la fois : en attente', { attend: waiting.join(', ') });
    // Lignes cachées (jeu, mémoire, carnet) : jamais lues à l'antenne.
    const readOut = (raw) => {
      let t = typeof raw === 'string' ? raw : '';
      let h = {};
      const cut = t.indexOf('\n@@MDJ@@');
      if (cut >= 0) { try { h = JSON.parse(t.slice(cut + 8)) || {}; } catch (e) { h = {}; } t = t.slice(0, cut); }
      return { text: t, hidden: h };
    };
    try {
      // 2.70.0 : l'invité écrit avec le meilleur modèle, plus lent : jusqu'à 45 s (il est préparé pendant le titre).
      const wait = power === 'max' ? Math.max(45000, aiTimeout(12000)) : aiTimeout(12000);
      let out = readOut(await withTimeout(claude('announce', payload), wait));
      // 2.64.0 : des paroles recopiées (six mots d'affilée) : réécrit une fois, sans les paroles.
      const copied = lyr && out.text ? quotesLyrics(out.text, [prev, next].map((t) => (t && lyricsCache.get(t.videoId)) || null),
        [prev, next].filter(Boolean).flatMap((t) => [t.title, t.artist])) : '';
      if (copied) {
        dlog('annonce', 'paroles recopiées dans le texte : réécrit sans les paroles', { extrait: copied.split(' ').slice(0, 3).join(' ') + '…' });
        payload.lyrics = null;
        out = readOut(await withTimeout(claude('announce', payload), wait));
      }
      // Contrôle après écriture (2.46) : trop proche de ce qui vient d'être dit ? Une seule réécriture, s'il reste le
      // temps avant l'antenne ; sinon, ou si elle échoue, la première version passe.
      if (out.text && !s.demo && kind !== 'intro') {
        const said = (t) => stripTags(takeMarks(parseTurns(t, duo, !!flash)).turns.map((x) => x.text).join(' '));
        const first = said(out.text);
        const skipWords = airSkipWords(s, prev, next, rub ? [rub.name] : []);
        // 2.70.1 : et une formule toute faite encore au repos (stockFormula), d'une émission à l'autre.
        // 2.74.2 : une promesse vraiment tenue cette fois peut se dire « comme promis ».
        let dup = tooClose(first, s.lastLines || [], skipWords) || stockFormula(first, 0, promises.length ? ['promis'] : []);
        // La rubrique avait le droit d'ouvrir l'intervention cette fois : son nom en premiers mots n'est pas une redite.
        if (dup && dup.why === 'debut' && rub && rubFirst && simWords(first).slice(0, 2).join(' ') === simWords(rub.name).slice(0, 2).join(' ')) dup = null;
        // 2.52.1 : un motif épuisé de l'émission revenu dans le texte (le mot lui-même, vérifié sur l'ordinateur ; les
        // mots du titre, de l'artiste et des prénoms ne comptent pas).
        const motHit = dup ? [] : motifHits(first, mots, new Set([...skipWords].map(themeNorm)));
        // 2.52 : l'IA dit (ligne CARNET) de quelles familles de thèmes elle a parlé. Une famille au repos qu'elle a
        // rejointe d'elle-même, par un détour (un souvenir, un objet, une allusion), demande aussi une réécriture.
        // 2.77.3 : et une famille « vue » (les pieds) reconnue dans le texte même, que l'IA la nomme ou non.
        const famSpoken = themeIdsFromNames(out.hidden.themes);
        for (const f of themesSeen(first, new Set([...skipWords].map(themeNorm)))) if (!famSpoken.includes(f)) famSpoken.push(f);
        const drift = dup || motHit.length ? [] : themeHits(famSpoken, new Set(famRest));
        // Une seule réécriture, s'il reste le temps : d'abord pour une redite, puis pour un motif, puis pour un thème.
        const redo = dup ? { why: dup.why, quote: dup.quote, cat: 'annonce', msg: 'trop proche d’une intervention récente', data: { raison: dup.why, extrait: dup.quote } }
          : motHit.length ? { why: 'motif', quote: motHit.map((m) => m.name).join(', '), cat: 'themes', msg: 'motif épuisé revenu', data: { motifs: motHit.map((m) => m.name).join(', ') } }
            : drift.length ? { why: 'theme', quote: drift.map(famName).join(', '), cat: 'themes', msg: 'thème au repos abordé', data: { themes: drift.map(famName).join(', ') } } : null;
        if (redo && (!atMs || atMs - Date.now() > (power === 'max' ? 45000 : 20000))) {
          dlog(redo.cat, redo.msg + ' : réécriture demandée', redo.data);
          try {
            const again = readOut(await withTimeout(claude('announce', Object.assign({}, payload, { retry: { why: redo.why, quote: redo.quote, first } })), Math.min(wait, atMs ? atMs - Date.now() - 5000 : wait)));
            if (again.text) { out = again; rewritten = redo.why; }
          } catch (e) { dlog('annonce', 'réécriture impossible, la première version passe : ' + e.message); }
        } else if (redo) dlog(redo.cat, redo.msg + ', mais plus le temps de réécrire', redo.data);
      }
      // 2.78.0 : l'ouverture aussi est relue, face à celles des émissions d'avant (introTooClose). Une seule réécriture, s'il
      // reste le temps de l'écrire et de la mettre en voix avant la fin de l'attente (s.voiceBy).
      if (out.text && !s.demo && kind === 'intro') {
        const first = stripTags(takeMarks(parseTurns(out.text, duo)).turns.map((x) => x.text).join(' '));
        const dup = introTooClose(first, s, airSkipWords(s, prev, next), now);
        const spare = s.voiceBy ? s.voiceBy - Date.now() : Infinity;
        if (dup && spare > INTRO_REDO_MIN) {
          dlog('annonce', 'ouverture trop proche d’une émission récente : réécriture demandée', { raison: dup.why, extrait: dup.quote });
          try {
            const again = readOut(await withTimeout(claude('announce', Object.assign({}, payload, { retry: { why: dup.why, quote: dup.quote, first } })), Math.min(wait, spare - INTRO_VOICE_KEEP)));
            if (again.text) { out = again; rewritten = dup.why; }
          } catch (e) { dlog('annonce', 'réécriture impossible, la première ouverture passe : ' + e.message); }
        } else if (dup) dlog('annonce', 'ouverture trop proche d’une émission récente, mais plus le temps de réécrire', { raison: dup.why, extrait: dup.quote });
      }
      text = out.text;
      hidden = out.hidden;
      // 2.78.0 : les petits mots de début de réplique déjà entendus il y a peu.
      if (text && !s.demo) {
        const st = cutStarters(text, resting);
        if (st.cut.length) { text = st.text; dlog('annonce', 'petits mots de début coupés', { mots: st.cut.join(' | ') }); }
      }
      if (lesson && text) {
        lessonAired = { key: guest.key, kind: lesson.kind, text: String(hidden.notion || '').replace(/\s+/g, ' ').trim().slice(0, 120) };
        // Sa part de parole (choix de Luc : l'invité parle le plus), notée au journal.
        const words = (who) => parseTurns(text, true).filter((x) => (x.speaker === 'B') === (who === 'B')).map((x) => stripTags(x.text)).join(' ').split(/\s+/).filter(Boolean).length;
        const wb = words('B');
        const wa = words('A');
        dlog('annonce', 'invité : sa part de parole', { invite: guest.name, mots_invite: wb, mots_animateur: wa, part: wa + wb ? Math.round((wb / (wa + wb)) * 100) + ' %' : '', notion: lessonAired.text || '(non rendue)' });
      }
      // 2.52.1 : les motifs utilisés, épuisés jusqu'à la fin de l'émission (comptés tout de suite pour l'intervention
      // suivante, préparée avant que celle-ci passe).
      motAired = s.demo ? [] : motifClean(hidden.motifs, s).map((m) => m.name);
      if (motAired.length) motifPlanNote(s, motAired, now);
      // 2.52 : les familles dont l'intervention a parlé, et ce que l'IA a inventé (sujet, famille, case).
      const famSaid = themeIdsFromNames(hidden.themes);
      for (const f of famSaid) if (!famAired.includes(f)) famAired.push(f);
      // 2.77.3 : les familles « vues » dans le texte (les pieds) passent au repos même si l'IA ne les a pas nommées.
      const famSeen = s.demo ? [] : themesSeen(stripTags(takeMarks(parseTurns(text, duo, !!flash)).turns.map((x) => x.text).join(' ')),
        new Set([...airSkipWords(s, prev, next, rub ? [rub.name] : [])].map(themeNorm)));
      for (const f of famSeen) if (!famAired.includes(f)) famAired.push(f);
      if (famSeen.length) dlog('themes', 'famille repérée dans le texte', { themes: famSeen.map(famName).join(', '), nommee_par_l_ia: famSeen.every((f) => famSaid.includes(f)) });
      if (!s.demo && plan.angle && (plan.angle.cb || plan.angle.open)) {
        create = { list: plan.angle.cb || (plan.angle.open && plan.angle.open.list) || '', duo: !!duo, sujet: plan.angle.cb ? String(hidden.sujet || '') : '',
          famNew: plan.angle.cb && hidden.famNew ? hidden.famNew : null, cases: hidden.cases || {}, fams: famSaid };
        if (plan.angle.cb && !hidden.sujet) dlog('themes', 'carte blanche : aucun sujet rendu par l’IA');
      }
      // 2.57 : la dynamique, la variante ou le retour à la musique inventés (gardés quand l'intervention passe).
      if (inventView) {
        create = create || { list: '', duo: !!duo, sujet: '', famNew: null, cases: {}, fams: famSaid };
        if (inventView.dyn) create.dyn = String(hidden.dyn || '');
        if (twistCb) create.twist = { text: String(hidden.twist || ''), list: twistCb.list, duo: !!twistCb.duo };
        if (pivotCb) create.pivot = { text: String(hidden.pivot || ''), duo: !!duo, solo: !duo };
        const miss = [inventView.dyn && !hidden.dyn ? 'dynamique' : '', twistCb && !hidden.twist ? 'variante' : '', pivotCb && !hidden.pivot ? 'retour à la musique' : ''].filter(Boolean);
        if (miss.length) dlog('themes', 'à inventer, mais rien rendu par l’IA : ' + miss.join(', '));
      }
      if (whimDue && hidden.cap) autoCap = { cap: String(hidden.cap).slice(0, 100), idea: String(hidden.carnet || '').slice(0, 200), by: duo ? (hidden.capWho === 'B' ? c.cohost : hidden.capWho === 'A' ? c.host : '') : (soloB ? c.cohost : c.host) };
      else if (whimDue) dlog('auto', 'envie de virage proposée, mais aucun cap rendu par l’IA');
      textInfo = 'IA (' + secs(Date.now() - t0) + (rewritten ? ', réécrit' : '') + ')';
      if (hidden.cache) dlog('api', 'cache des consignes', { lus: hidden.cache.lus, ecrits: hidden.cache.ecrits, hors_cache: hidden.cache.autres });
      // Mémoire des animateurs : gardée avec l'annonce, et retenue seulement si elle passe à l'antenne
      // (une annonce refaite ou un exemple des Réglages ne laisse aucun faux souvenir).
      if (!s.demo) {
        memory = {
          // Seul à l'antenne, B écrit ses souvenirs sous « SOUVENIR A » (« toi ») : ils lui reviennent.
          souvenirs: (Array.isArray(hidden.souvenirs) ? hidden.souvenirs : []).filter((m) => m && (m.who === 'A' || (m.who === 'B' && !gTalks)))
            // Même chose pour le second animateur quand c'est lui qui reçoit l'invité (il était « A » dans le texte).
            .map((m) => (soloB || stayB ? { who: 'B', text: m.text, themes: m.themes } : m)),
          lore: Array.isArray(hidden.lore) ? hidden.lore : [],
          thread: duo ? String(hidden.suivi || '').slice(0, 200) : null,
          // 2.74.0 : une promesse faite à l'antenne, ou une promesse tenue.
          promesse: String(hidden.promesse || '').slice(0, 200), tenue: String(hidden.tenue || '').slice(0, 200)
        };
      }
      fromClaude = !!text;
    } catch (e) { text = ''; textInfo = 'phrases toutes faites (IA : ' + e.message + ')'; }
  } else if (!hasKey) {
    textInfo = 'phrases toutes faites (pas de clé d’IA)';
  }
  c.sayTime = plan.sayTime;
  c.sayStation = plan.sayStation;
  c.change = ch;
  c.programme = progShown;
  if (!text) {
    const cs = soloB ? Object.assign({}, c, { host: c.cohost }) : c;
    text = duo && kind !== 'talkover' ? (fbEnglish() ? templateDuoEn : templateDuo)(kind, c) : (fbEnglish() ? templateLineEn : templateLine)(kind, cs);
    // Sans Claude, la réponse au jeu est quand même donnée.
    if (hookAnswer) text = (duo && kind !== 'talkover' ? 'A: ' : '') + hookAnswerLine(hookAnswer) + (duo && kind !== 'talkover' ? '\n' : ' ') + text;
    // Sans Claude, la dédicace est quand même lue, en une phrase simple.
    if (dedic) {
      const who = dedic.from || c.listener;
      const line = fbEnglish()
        ? (dedic.request ? 'A request' : 'A dedication') + (who ? ' from ' + who : '') + (dedic.to ? ' for ' + dedic.to : '') + (dedic.msg ? ': ' + dedic.msg : '') + '.'
        : (dedic.request ? 'Une demande' + (who ? ' de ' + who : '') : 'Une dédicace' + (who ? ' de ' + who : '')) + (dedic.to ? ' pour ' + dedic.to : '') + (dedic.msg ? ' : ' + dedic.msg : '') + '.';
      text = (duo && kind !== 'talkover' ? 'A: ' : '') + line + (duo && kind !== 'talkover' ? '\n' : ' ') + text;
    }
  }
  if (!fromClaude) { hook = null; express = null; }
  if (hook) { hook.question = hidden.question || ''; hook.answer = hidden.answer || ''; }
  // 2.74.2 : un tic que Mood DJ n'a pas permis, en tête de phrase, est coupé ici (sans appel d'IA).
  if (fromClaude && focus) {
    const tc = cutTics(text, stayB ? focusView : focus);
    if (tc.cut.length) { text = tc.text; dlog('annonce', 'tic non permis coupé', { tics: tc.cut.join(' | ') }); }
  }
  // 2.78.0 (Luc, 29 décembre : « juste dire que … arrive ») : un habitué, ou l'invité déjà annoncé, n'est plus présenté.
  if (fromClaude && !s.demo) {
    const people = teamCast().filter((x) => castKnown(x.key) && !(guest && guest.key === x.key));
    if (guest && (guest.visits > 0 || (guest.announced && gPhase !== 'annonce'))) people.push(guest);
    const tr2 = trimRoles(text, people);
    if (tr2.cut.length) { text = tr2.text; dlog('annonce', 'présentation d’un habitué coupée', { coupe: tr2.cut.join(' | ') }); }
  }
  const marks = takeMarks(parseTurns(text, duo, !!flash));
  // 2.79.0 (Luc, 29 décembre : « des invités qui font des lancement de titres. c'est pas normal ») : l'invité, ou le
  // personnage de passage, ne lance jamais le titre suivant : c'est rendu à l'animateur (hostLaunches, mdj-invites.js).
  const launched = fromClaude && duo && kind !== 'outro' && (gTalks || flash) ? hostLaunches(marks.turns, gTalks ? 'B' : 'C', next) : null;
  if (launched && (launched.cut.length || launched.add)) dlog('annonce', 'le titre est lancé par l’animateur, pas par l’invité', { invite: gTalks ? guest.name : flash.name, retire: launched.cut.join(' | '), ajoute: launched.add });
  const turns = launched ? launched.turns : marks.turns;
  // 2.70.7 : le passage éclair a bien eu lieu dans le texte : une fois par émission, c'est fait.
  const flashAired = !!(flash && fromClaude && turns.some((t) => t.speaker === 'C'));
  // 2.78.0 : à trois voix, mais l'IA n'a rien écrit pour l'invité : son étape attend, et se jouera à deux voix.
  const trioMissed = !!(flash && flash.trio && !flashAired);
  if (trioMissed) guest.noTrio = true;
  if (flash && flash.trio) {
    dlog('annonce', flashAired ? 'à trois voix : ses répliques' : 'à trois voix prévu, mais l’IA n’a pas écrit de réplique pour ' + flash.name, { repliques: turns.filter((t) => t.speaker === 'C').length, sur: turns.length });
  } else if (flashAired) {
    s.flashDone = flash.key;
    radioLog(s, 'Passage éclair : ' + flash.name + ' (' + flash.role + ').');
    const named = flashNamed(turns, flash);
    dlog('annonce', 'passage éclair : prénom à l’entrée et à la sortie', { entree: named.in, sortie: named.out });
  } else if (flash) dlog('annonce', 'passage éclair prévu, mais l’IA n’a pas écrit de réplique pour ' + flash.name);
  // 2.55.2 : une seule réplique à distance par intervention : celle qui était prévue (posée par Mood DJ si l'IA l'a
  // oubliée) ; une autre, venue de l'IA, n'est gardée qu'en dehors de la pause de 20 minutes.
  const micStage = fromClaude && useGemini() && settings.micDistance !== 'off'
    ? applyMicPlan(turns, micPlan, emo !== 'sobre' && !micResting(s)) : { staged: -1, cue: '' };
  const plain = stripTags(turns.map((t) => t.text).join(' '));
  const sfx = fromClaude && settings.sfx !== false && emo !== 'sobre' && emo !== 'pose' && emo !== 'intime' ? marks.sfx : [];
  if (marks.sfx.length || turns.some((t) => t.emotion)) dlog('annonce', 'émotions', { tons: turns.filter((t) => t.emotion).map((t) => t.speaker + ' ' + t.emotion), bruitages: sfx.map((x) => x.name + ' @' + Math.round(x.at * 100) + '%') });
  // Exemples des Réglages : leur texte reste dans leur propre fausse émission. Une vraie annonce, elle, n'entre dans
  // « les dernières interventions » qu'au moment où elle passe à l'antenne (sayIt).
  if (s.demo) s.lastLines = (s.lastLines || []).concat([plain]).slice(-24);
  // Expressions fétiches entendues dans ce texte : elles passent « au repos » pour les prochaines interventions.
  const said = s.demo ? [] : noteSayings(s, plain, now);
  if (focus || said.length) dlog('annonce', 'dosage des fiches', { qui: speakers.join('+'), tic_permis: focus && focus.tic ? focus.tic.text : '', detail: focus && focus.facet ? focus.facet.text.slice(0, 80) : '', gag: (focus && focus.gag) || '',
    au_repos: focus ? focus.rest.length : 0, entendus: said.join(' | '), dynamique: dyn ? (dyn.carte ? 'carte blanche' : dyn.id) : '', bavardage: (plan.angle && plan.angle.format) || '', retour: plan.pivot === PIVOT_CARTE ? 'carte blanche' : plan.pivot || '', sujet: (plan.angle && plan.angle.topic) || '', variante: (plan.angle && (plan.angle.twistCb ? 'carte blanche' : plan.angle.twist)) || '', coupure: turns.filter((t) => t.cut).length, libre: !!plan.free });
  if (plan.episodeRef) plan.episodeRef.last = plain.slice(0, 300);
  // Mémoire des anecdotes : pour un vrai ou faux, c'est le vrai fait qui est retenu, jamais la version modifiée.
  // Elle est notée « déjà racontée » quand l'annonce passe à l'antenne (sayIt), plus dès sa préparation (2.39) :
  // une annonce préparée puis jamais dite faisait perdre son histoire pour 90 jours.
  // 2.70.1 : le résumé de l'IA (ligne CARNET) d'abord : il garde les faits racontés, même quand ils viennent après les
  // 400 premiers signes du texte (journal du 11 décembre : la même anecdote, racontée tard dans une arrivée d'invité,
  // revenue une heure après).
  const toldText = (hidden.carnet ? String(hidden.carnet).replace(/[.\s]+$/, '') + ' : ' : '') + plain;
  const toldNote = fromClaude && subjects.length ? { subjects: subjects.slice(), text: express ? hidden.answer || '' : toldText } : null;
  if (plan.angle) dlog('annonce', 'angle : ' + plan.angle.id + (plan.cat ? ' (' + plan.cat + ')' : '') + (plan.role ? ' [' + plan.role + ']' : '') + (duo ? ' (duo, ' + plan.turns + ' répliques, ' + plan.opener + ' ouvre)' : ''),
    { heure: plan.sayTime, meteo: plan.sayWeather ? c.weatherWhen || true : false, station: plan.sayStation, moment: plan.momentOk, annee: plan.yearOk, fiche: factSrc || false, deja_raconte: told.length, nom_de_plus: withFacts ? nameOk : undefined,
      rubrique: rub ? rub.name : '', jeu: hook ? hook.type + ' (' + hook.truth + ')' : express ? (express.game === 'vraifaux' ? 'express (' + express.truth + ')' : express.name + (express.won ? ' (gagné)' : ' (perdu)')) : hookAnswer ? 'réponse' : '', feuilleton: episode ? episode.n : 0,
      clin_oeil: [stats ? 'stats' : '', local ? 'local' : ''].filter(Boolean).join('+'), eviter: plan.avoid.join(', ') });
  // La voix : fabriquée une seule fois, tout de suite ou plus tard selon l'appelant.
  const synth = async () => {
  let audio = null;
  let mic = 'normal';
  let segs = null;
  let engine = '';
  let voiceInfo = "voix de l'ordinateur";
  const t1 = Date.now();
  if (settings.voiceEngine === 'gemini' && !hasGemini) voiceWarn(s, "Aucune clé Gemini enregistrée : colle-la dans Réglages › IA et clés, puis clique sur Enregistrer.");
  // 2.69.1 : le temps qu'il reste pour la voix (l'intro doit être prête en 60 s : s.voiceBy) ; trop peu, ou Gemini en
  // pause après un délai dépassé : la voix de l'ordinateur, tout de suite.
  const left = kind === 'intro' && s.voiceBy ? s.voiceBy - Date.now() : Infinity;
  // 2.77.6 : l'heure à laquelle cette voix doit être prête (0 : tout de suite), pour réessayer Flash TTS surchargé.
  const airAt = kind === 'intro' && s.voiceBy ? s.voiceBy : atMs || (s.demo ? testUntil() : 0);
  const paused = geminiPaused();
  if (useGemini() && (paused || left < GEMINI_MIN_WAIT)) {
    voiceInfo = "voix de l'ordinateur (" + (paused ? 'Gemini en pause après un délai dépassé, jusqu’à ' + clockOf(geminiPauseUntil) : 'pas le temps d’attendre Gemini') + ')';
    dlog('annonce', paused ? 'voix Gemini en pause : voix de l’ordinateur' : 'voix Gemini : plus le temps, voix de l’ordinateur', { kind, reste_ms: Number.isFinite(left) ? Math.round(left) : undefined });
  } else if (useGemini()) {
    engine = 'Gemini';
    // 2.69.2 : le modèle de la dernière demande ; seul l'échec de Flash-Lite (ou du modèle choisi) met Gemini en pause.
    let tried = '';
    try {
      const gv = geminiVoices();
      // L'invité parle avec sa propre voix, seulement si Claude a bien écrit son passage.
      const gVoice = gTalks && fromClaude;
      // Les répliques « A » sont alors celles du second animateur : sa voix et sa direction.
      const asB = soloB || (gVoice && stayB);
      // 2.68 : sa propre direction de voix, jamais celle d'un animateur (guestDirection).
      const styleB = gVoice ? guestDirection(guest, cast, stayB) : gv.styleB;
      // Déchaîné : la voix elle-même est poussée (énergie, écarts de ton et de volume), pas seulement
      // le texte. Sans ça, l'indication de jeu de chaque réplique était lissée par le style de base, et
      // « Déchaîné » sonnait plus sage qu'« Expressif » (où les rares indications ressortent).
      const lvl = emo;
      // 2.70.8 : posé = calme mais vivant, au volume d'une conversation, jamais plat ni chuchoté ; et un invité ou un
      // personnage parle à voix normale, sauf en ton intime (Luc : un invité qui a commencé « par un chuchotement »).
      // 2.77.1 : un personnage en passage éclair garde son caractère : en déchaîné, il parle comme en expressif (journal de
      // Luc du 16 décembre : l'éclairagiste, « calme, posée », avait reçu « énergie très haute, théâtrale », comme l'animatrice).
      const lvlOf = (t) => (t && t.speaker === 'C' && flashAired && lvl === 'dechaine' ? 'expressif' : lvl);
      const base = (st, L) => st + (L === 'dechaine' ? '. Overall energy: very high, theatrical and over the top, big swings in pitch, pace and volume, laughs come easily and loudly'
        : L === 'intime' ? '. Overall: intimate late-night tone, very close to the microphone, soft, tender and slow, gentle breaths and pauses, never loud'
        : L === 'pose' ? POSE_VOICE : '');
      const line = (e, L) => (!e ? '' : L === 'intime' ? '. Delivery for this line, softly and intimately: ' + e : L === 'dechaine' ? '. Delivery for this line, played BIG and exaggerated, far more intense than a normal radio host: ' + e
        : L === 'pose' ? (noWhisper(e) ? '. Delivery for this line, calm but alive: ' + noWhisper(e) : '') : '. Delivery for this line: ' + e);
      const visitor = (t) => (t.speaker === 'C' && flashAired) || (t.speaker === 'B' && gVoice);
      const volume = (t) => (lvl !== 'intime' && visitor(t) ? GUEST_VOLUME : '');
      const cutIn = '. This line interrupts the other speaker: jump in immediately, no pause before it';
      const cutOff = '. This line gets cut off by the other speaker: stop abruptly on the last word, no falling intonation, no trailing pause';
      // 2.54 : une réplique jouée près du micro, de loin, ou en arrivant : la position est dite en clair à la voix.
      // 2.74.0 : au milieu d'une discussion à deux, un animateur parle à l'autre, il n'annonce pas (chatDirection) ; le ton
      // d'animateur reste pour la dernière réplique (le titre lancé) et pour l'ouverture de l'émission.
      const chatting = (t, i) => isDialog(turns) && i < turns.length - 1 && !(kind === 'intro' && i === 0) && !visitor(t) && t.speaker !== 'C';
      const own = (t) => (t.speaker === 'C' && flashAired ? flash.direction : t.speaker === 'B' ? styleB : asB ? gv.styleB : gv.styleA);
      const styled = turns.map((t, i) => Object.assign({}, t, { text: voiceCutText(turns, i), style: base(chatting(t, i) ? chatDirection(own(t)) : own(t), lvlOf(t)) + volume(t) + line(visitor(t) && lvl !== 'intime' ? noWhisper(t.emotion) : t.emotion, lvlOf(t)) + micLine(lvl === 'pose' && micCue(t.emotion) === 'pres' ? '' : t.emotion) + (t.cut ? cutIn : '') + (turns[i + 1] && turns[i + 1].cut ? cutOff : ''),
        lite: liteDirection(own(t), visitor(t) && lvl !== 'intime' ? 'pose' : lvlOf(t), settings.micDistance === 'off' ? '' : micCue(t.emotion)) }));
      const vA = asB ? gv.b : gv.a;
      const vB = gVoice ? guest.voice : gv.b;
      // 2.70.7 : passage éclair : A et B ensemble, C avec sa voix seule, puis assemblés. Flash TTS en panne ou en échec
      // (sauf clé refusée) : tout en Flash-Lite, réplique par réplique.
      if (flashAired) {
        const voices = { A: vA, B: vB, C: flash.voice };
        const say = async (lite) => {
          const pieces = flash.trio && !lite ? trioPieces(styled, voices) : flashPieces(styled, voices, lite);
          tried = lite ? LITE_TTS : FLASH_TTS;
          const r = await ttsPieces(pieces, Math.min(left, 45000), airAt);
          audio = r.buf;
          segs = r.segs;
          mic = 'normal';
          voiceInfo = 'Gemini ' + (flash.trio ? 'à trois voix, ' : 'en passage éclair, ') + pieces.length + ' morceaux' + (lite ? ' (Flash-Lite)' : '') + ' (' + secs(Date.now() - t1) + (r.cle && hasGemini2 ? ', clé ' + r.cle : '') + ')';
        };
        try {
          await say(!flashUp());
        } catch (e) {
          if (!flashUp() || !liteHelps(e)) throw e;
          switchToLite(e);
          await say(true);
        }
        return { audio, engine, voiceInfo, mic, segs };
      }
      // 2.55.2 : une réplique à distance dans un dialogue : la voix est demandée en morceaux (la réplique, et ce qui
      // l'entoure), en même temps, puis assemblée ; la page règle la distance de chaque morceau.
      const runs = styled.length > 1 && settings.micDistance !== 'off' ? micRuns(styled, micBase(s, emo)) : null;
      // La voix avec un modèle donné, en cap ms au plus par demande.
      const dialog = isDialog(styled);
      const speakWith = async (model, cap, perLine) => {
        tried = model;
        audio = null;
        segs = null;
        // 2.69.3 : un dialogue réplique par réplique (Flash-Lite TTS), chaque morceau avec sa place au micro.
        if (perLine) {
          const place = micPlace(s, kind, turns, emo);
          const pieces = [];
          for (const run of runs && runs.length > 1 ? runs : [{ turns: styled, mic: place }]) {
            for (const sr of speakerRuns(run.turns)) pieces.push({ turns: sr.turns, mic: run.mic || place });
          }
          const r = await ttsLineByLine(pieces, vA, vB, model, cap);
          audio = r.buf;
          segs = r.segs;
          mic = r.segs ? 'normal' : r.mic;
          voiceInfo = ttsName(model) + ' en duo, ' + pieces.length + ' morceaux un par un (' + secs(Date.now() - t1) + (r.cle && hasGemini2 ? ', clé ' + r.cle : '') + ')';
          return;
        }
        if (runs && runs.length > 1) {
          try {
            const parts = await Promise.all(runs.map((run) => ttsAsk(Object.assign(ttsRun(run.turns, vA, vB), { model }), Math.min(30000, cap), airAt)));
            const gaps = runs.slice(1).map((run) => (run.turns[0].cut ? 0.08 : 0.28));
            const joined = joinWavs(parts.map((x) => b64ToBuffer(x.b64)), gaps);
            if (!joined) throw new Error('morceaux de voix illisibles');
            audio = joined.buf;
            segs = joined.segs.map((sg, i) => Object.assign(sg, { mic: runs[i].mic }));
            mic = 'normal';
            const cle = parts.map((x) => x.cle).filter(Boolean)[0];
            voiceInfo = ttsName(model) + (duo ? ' en duo' : '') + ', ' + runs.length + ' morceaux (' + secs(Date.now() - t1) + (cle && hasGemini2 ? ', clé ' + cle : '') + ')';
            return;
          } catch (e) {
            // 2.69.1 : des morceaux sans réponse, c'est Gemini en panne : pas de seconde demande (elle attendait 40 s
            // de plus). 2.69.2 : Flash TTS surchargé non plus (la bascule sur Flash-Lite s'en charge).
            if (geminiTimedOut(e) || flashStalled(e)) throw e;
            dlog('annonce', 'voix en morceaux impossible : voix d’un seul tenant', { raison: e.message });
            audio = null;
            segs = null;
          }
        }
        mic = micPlace(s, kind, turns, emo);
        const r = await ttsAsk({ turns: styled, voiceA: vA, voiceB: vB, style: asB ? gv.styleB : gv.styleA, model }, Math.min(duo || kind === 'interlude' ? 40000 : 25000, cap), airAt);
        audio = b64ToBuffer(r.b64);
        voiceInfo = ttsName(model) + (duo ? ' en duo' : '') + ' (' + secs(Date.now() - t1) + (r.cle && hasGemini2 ? ', clé ' + r.cle : '') + ')';
      };
      // 2.69.2 (Luc, 9 décembre : Flash TTS ne répondait plus, Flash-Lite TTS si) : Flash TTS a 22 s pour répondre (il
      // répond d'habitude en 4 à 12 s) ; sans réponse, Mood DJ bascule sur Flash-Lite TTS pour trente minutes
      // et refait tout de suite la même demande, s'il reste le temps. 2.77.6 : surchargé, Flash TTS a d'abord été réessayé
      // (ttsAsk), et Flash-Lite ne sert que cette fois (switchToLite).
      // 2.69.3 (choix de Luc) : un dialogue passe par Flash TTS, même avec Flash-Lite choisi ; s'il est en panne, ou
      // échoue (sauf clé refusée), Flash-Lite TTS réplique par réplique.
      const first = dialog ? (flashUp() ? FLASH_TTS : LITE_TTS) : voiceModel();
      // 2.70.0 : un long dialogue (un invité au micro) laisse plus de temps à Flash TTS : 0,1 s par mot au-delà de 100.
      const nWords = stripTags(styled.map((t) => t.text).join(' ')).split(/\s+/).filter(Boolean).length;
      const flashWait = FLASH_WAIT + Math.max(0, nWords - 100) * 100;
      try {
        await speakWith(first, first === FLASH_TTS ? Math.min(left, flashWait) : left, dialog && first === LITE_TTS);
      } catch (e) {
        if (first !== FLASH_TTS || !(dialog ? liteHelps(e) : flashStalled(e))) throw e;
        switchToLite(e);
        const left2 = kind === 'intro' && s.voiceBy ? s.voiceBy - Date.now() : Infinity;
        if (left2 < GEMINI_MIN_WAIT) throw e;
        await speakWith(LITE_TTS, Math.min(left2, dialog ? 40000 : LITE_RETRY_WAIT), dialog);
      }
    } catch (e) {
      audio = null;
      segs = null;
      voiceInfo = "voix de l'ordinateur (Gemini : " + e.message + ')';
      // 2.69.1 : un délai dépassé met Gemini en pause cinq minutes (choix de Luc) : les interventions suivantes
      // n'attendent plus une voix qui ne vient pas. 2.69.2 : seulement si Flash-Lite (ou le modèle choisi) ne répond
      // pas non plus ; après la seule bascule, la prochaine voix essaie Flash-Lite.
      if (geminiTimedOut(e) && tried !== FLASH_TTS) {
        pauseGemini(e.message);
        voiceWarn(s, 'Voix Gemini : ' + e.message + ' (pause de ' + Math.round(GEMINI_PAUSE_MS / 60000) + ' minutes).');
      } else voiceWarn(s, 'Voix Gemini : ' + e.message);
    }
  }
  return { audio, engine, voiceInfo, mic, segs };
  };
  // Journal d'antenne (2.46) : la ligne de cette intervention, notée quand elle passe (sayIt). L'idée vient de l'IA
  // (« CARNET : … ») ; à défaut, la première phrase du texte. Les phrases toutes faites n'y entrent pas.
  // 2.71.1 : « coup de cœur » n'entre pas dans le journal (il était relu par l'IA, et revenait ainsi à l'antenne).
  const idea = noCoeur(String(hidden.carnet || '').trim() || plain.split(/(?<=[.!?…])\s+/)[0].slice(0, 120));
  const air = fromClaude && !s.demo && kind !== 'outro' ? {
    nm: kind === 'intro' ? loreNamed(plain) : undefined, tx: kind === 'intro' ? plain.slice(0, 400) : undefined,
    sid: s.id || '', team: teamId(), kind, cat: plan.cat || '', angle: plan.angle ? plan.angle.id : '', rub: rub ? rub.name : '', who: next ? desc(next) : '', idea,
    // 2.53 : six familles au plus (quatre avant : celles du sujet et de ses cases passaient d'abord, et une famille
    // que l'IA disait avoir abordée pouvait être coupée, donc jamais mise au repos).
    fam: famAired.slice(0, 6), top: plan.angle ? String(plan.angle.topic || (plan.angle.cb ? hidden.sujet || '' : '')).slice(0, 160) : '', lo: lore ? lore.key : '', mot: motAired,
    open: plain.split(/\s+/).slice(0, 4).join(' '),
    // 2.77.0 : la façon de lancer le titre (la fin du texte), le jeu et son issue, l'invité au micro.
    end: endOf(plain), gm: gameNote(duo, hook, express, hookAnswer, c), gu: guest && gPhase !== 'present' ? guest.name : '',
    subj: [next].filter(Boolean).flatMap((t) => ['a:' + C.artistKey(t.artist), 's:' + C.keyOf(t.artist, t.title)]).concat(subjects, ephKeys).filter((x, i, a) => a.indexOf(x) === i)
  } : null;
  if (air) dlog('annonce', 'journal d’antenne', { idee: idea, par_l_ia: !!hidden.carnet, rappels_emission: payloadSeen.show, rappels_avant: payloadSeen.before, reecrit: rewritten || false });
  // 2.72.0 : ce qui est noté de cette intervention pour le bilan d'antenne et les avis, quand elle passe (statNote).
  // Les répliques gardent le prénom de qui parle (A est le second animateur quand c'est lui qui reçoit l'invité, ou
  // quand il parle seul).
  const nameOf = (sp) => (sp === 'C' && flash ? flash.name : sp === 'B' ? (gTalks ? guest.name : c.cohost) : (soloB || stayB ? c.cohost : c.host));
  const leadTone = (kind === 'talkover' || kind === 'intro' || !trackTone(prev)) ? trackTone(next) : trackTone(prev);
  // L'invité : « B » à deux voix, « C » à trois.
  const gWho = gTrio ? 'C' : 'B';
  const gWords = (mine) => turns.filter((t) => (t.speaker === gWho) === mine).map((t) => stripTags(t.text)).join(' ').split(/\s+/).filter(Boolean).length;
  const stat = s.demo || kind === 'outro' ? null : {
    sid: s.id || '', team: teamId(), kind, duo: !!duo, emo, calm: !!(leadTone && leadTone.calm), moment: (s.sel && momentKnown(s) && s.sel.moment) || '',
    time: !!plan.sayTime, station: !!plan.sayStation, weather: c.weatherWhen || (c.weather ? 'now' : ''),
    ai: !!fromClaude, gemini: useGemini(), rewrite: rewritten || '', angle: plan.angle ? plan.angle.id : '', dyn: dyn && dyn.id !== 'carte' ? dyn.id : '',
    mot: air ? (air.mot || []).slice(0, 4) : [],
    guest: guest && gSpeaks && !trioMissed ? { name: guest.name, role: String(guest.role || '').slice(0, 60), share: duo ? Math.round(100 * gWords(true) / Math.max(1, gWords(false) + gWords(true))) / 100 : null, notion: lessonAired ? lessonAired.text : '' } : null,
    names: [c.host, c.cohost, guest && guest.name, flash && flash.name, prev && prev.title, prev && prev.artist, next && next.title, next && next.artist].filter(Boolean),
    lines: turns.map((t) => [nameOf(t.speaker), stripTags(t.text).replace(/\s+/g, ' ').trim()]).filter((l) => l[1]).slice(0, 12).map((l) => [l[0], l[1].slice(0, 400)])
  };
  const infoOf = (voiceInfo) => 'texte : ' + textInfo + ' · ' + voiceInfo + (useGemini() ? ' · émotions ' + (EMO_NAMES[emo] || emo) + (emotionSetting() === 'auto' ? ' (auto)' : '') : '');
  const ann = { text: plain, audio: null, engine: '', voiced: false, voiceP: null, s, kind, role: formOf(plan), saysTime: !!(plan.sayTime || plan.sayWeather), info: infoOf('voix à venir'),
    hook, hookAnswered: hookAnswer ? hookAnswer.id : null, scoreAfter: (hookAnswer && hookAnswer.score) || (express && express.score) || null,
    express, rubrique: fromClaude && rub ? rub.name : '', sting: fromClaude && gSpeaks && !trioMissed && gPhase === 'arrivee' ? 'invite' : fromClaude && rub ? rub.sting : '',
    guestPhase: fromClaude && !trioMissed ? gPhase : '', guestTrio: flashAired && !!flash.trio, guestName: guest ? guest.name : '', sfx, dedic,
    memory: fromClaude ? memory : null, told: toldNote, pickRefs: fromClaude && picks ? picks.refs : null, solo: duo ? '' : soloB ? 'B' : 'A', air, create: fromClaude ? create : null,
    autoCap: fromClaude ? autoCap : null, nextKey: next ? next.key : '', changeSoon: fromClaude && soon ? soon.ch : null,
    micStaged: micStage.staged >= 0, lesson: fromClaude ? lessonAired : null, guestStory: fromClaude && !trioMissed && story ? { key: story.key, keys: story.keys } : null, nextTrack: next || null, guestReco: fromClaude ? recoView : null, stat,
    promises: fromClaude ? { offered: offeredPromises, made: memory ? memory.promesse : '', kept: memory ? memory.tenue : '' } : null,
    // 2.77.0 : la météo dite (jamais redite), le souvenir rappelé (pas avant quinze jours).
    wxKeys: fromClaude && plan.sayWeather && wx && wx.keys ? wx.keys : null, flashT: fromClaude && fb ? fb.t : 0 };
  // ann.voice() : fabrique la voix (une seule fois, même demandée de plusieurs endroits) et rend l'annonce complète.
  ann.voice = () => ann.voiceP || (ann.voiceP = synth().then((v) => {
    ann.audio = v.audio; ann.engine = v.engine; ann.mic = v.mic || 'normal'; ann.segs = v.audio ? v.segs || null : null;
    ann.info = infoOf(v.voiceInfo) + (!v.audio ? '' : ann.segs ? ' · micro ' + ann.segs.map((x) => MIC_NAMES[x.mic] || x.mic).join(' puis ')
      : ann.mic !== 'normal' ? ' · micro ' + (MIC_NAMES[ann.mic] || ann.mic) : '');
    ann.voiced = true;
    return ann;
  }));
  if (!opts || opts.voice !== 'later') await ann.voice();
  return ann;
}

async function getAnnouncement(s, kind, prev, next) {
  const fits = (pf) => pf && pf.key === next.key && pf.kind === kind && pf.promise && (pf.role || null) === roleFor(s, next) && (pf.progKeys || '') === progKeysFor(s, next) &&
    (pf.hookId || '') === hookIdFor(s, next) && (pf.guestPhase || '') === (kind === 'intro' ? '' : guestPhaseNow(s)) && (pf.dedicId || '') === dedicIdOf(next);
  for (const pf of [s.prefetch, s.startPrefetch]) {
    if (!fits(pf)) continue;
    const r = await pf.promise;
    // La voix d'une annonce préparée à l'avance n'est peut-être pas encore faite : on l'attend ici.
    if (r) return r.voice ? r.voice() : r;
  }
  return prepareAnnouncement(s, kind, prev, next);
}

const KIND_NAMES = { intro: 'Intro', talkover: 'Annonce', interlude: 'Interlude', outro: 'Bilan de fin' };
const ROLE_NAMES = { programme: 'Programme', chronique: 'Chronique', culture: 'Culture' };
async function sayIt(ann, opts) {
  const o = opts || {};
  if (!ann || !ann.text) { dlog('annonce', 'rien à dire (texte vide)'); return; }
  if (ann.voice && !ann.voiced) await ann.voice();
  const s = ann.s;
  // Retenue maintenant qu'elle passe à l'antenne (2.37). Elle l'était dès sa préparation : une annonce préparée puis
  // jamais dite restait dans « les dernières interventions » montrées à l'IA, qui y répondait à l'annonce suivante
  // (journal du 28/11 : le verdict d'un vrai ou faux que les auditeurs n'avaient jamais entendu).
  if (s && !s.demo && ann.kind !== 'outro') s.lastLines = (s.lastLines || []).concat([ann.text]).slice(-24);
  if (s && ann.hookAnswered && s.hook && s.hook.id === ann.hookAnswered) {
    if (ann.scoreAfter) s.score = ann.scoreAfter;
    if (!s.demo && s.hook.type === 'pari' && s.hook.bet && ann.scoreAfter) noteGameAired(s.hook.asker, s.hook.won);
    if (s.hook.answer) rememberTold(s.hook.subjects || [], s.hook.answer);
    dlog('annonce', 'jeu : réponse donnée', { type: s.hook.type, vrai: s.hook.truth, score: s.score || null });
    s.hook = null;
  }
  if (s && ann.express && ann.express.score) s.score = ann.express.score;
  if (s && !s.demo && ann.express && ann.express.score) noteGameAired(ann.express.asker, ann.express.won);
  // 2.70.1 : ses formules toutes faites partent au repos deux jours.
  if (s && !s.demo && ann.text) noteFormulas(ann.text);
  // 2.70.0 : la notion expliquée par l'invité, gardée maintenant qu'elle passe à l'antenne (avant son départ).
  if (s && !s.demo && ann.lesson) guestLessonAired(s, ann.lesson);
  if (s && !s.demo && ann.guestReco) guestRecoAired(s, ann.guestReco);
  if (s && !s.demo && ann.guestStory) guestStoryAired(s, ann.guestStory);
  if (s && ann.guestPhase) guestAdvance(s, ann.guestPhase, !!ann.guestTrio, ann.nextKey, ann.nextTrack);
  // 2.73.0 : les titres de l'invité entrent dans la file (après celui que cette intervention annonce).
  if (s && !s.demo) guestRecoPlace(s, ann.nextKey);
  if (s && ann.dedic && !ann.dedic.done) {
    ann.dedic.done = true;
    s.dedicList = (s.dedicList || []).concat([{ to: ann.dedic.to, msg: ann.dedic.msg, request: ann.dedic.request }]);
    dlog('annonce', (ann.dedic.request ? 'demande' : 'dédicace') + ' lue', { pour: ann.dedic.to });
  }
  if (s && !s.demo && ann.told) rememberTold(ann.told.subjects, ann.told.text);
  // 2.52 : ce que l'IA a inventé en carte blanche (un sujet, une famille, une case) est gardé maintenant qu'il passe à
  // l'antenne ; une famille créée rejoint les familles de l'intervention dans le journal.
  if (s && !s.demo && ann.create && ann.air) for (const f of themeApplyCreation(s, ann.create)) if (!ann.air.fam.includes(f)) ann.air.fam = [f].concat(ann.air.fam).slice(0, 6);
  // Journal d'antenne (2.46) : ce qui vient d'être dit est retenu pour les interventions et les émissions suivantes.
  if (s && !s.demo && ann.air) airNote(Object.assign({ t: Date.now() }, ann.air));
  // Radio automatique : l'envie de virage vient d'être dite ; la programmation la suit après les titres annoncés.
  if (s && !s.demo && ann.autoCap) autoWhimAired(s, ann.autoCap, ann.nextKey);
  // 2.51 : le changement d'ambiance à venir vient d'être annoncé (pendant le sas) : il sera rappelé, pas redécouvert.
  if (s && !s.demo && ann.changeSoon && ann.changeSoon === s.ambianceChange && !ann.changeSoon.done) {
    ann.changeSoon.teased = true;
    dlog('annonce', 'changement d’ambiance annoncé à l’avance', { vers: ann.changeSoon.to });
  }
  // Mémoire et choix des animateurs : retenus maintenant que l'annonce passe vraiment.
  if (s && !s.demo && ann.memory) {
    for (const m of ann.memory.souvenirs) rememberSelf(m.who, m.text, themeIdsFromNames(m.themes));
    for (const t of ann.memory.lore) rememberSelf('L', t);
    if (ann.memory.thread !== null && s.variety) s.variety.thread = ann.memory.thread;
  }
  if (s && !s.demo && ann.promises) promisesAired(s, ann.promises);
  if (s && !s.demo && ann.wxKeys) weatherAired(ann.wxKeys);
  if (s && !s.demo && ann.flashT) flashbackAired(ann.flashT);
  if (s && !s.demo && s.variety && ann.stat) s.variety.hotRun = ann.stat.emo === 'dechaine' ? (s.variety.hotRun || 0) + 1 : 0;
  // 2.74.2 (journal du 15 décembre : trois « tu préfères », venus des idées du conducteur) : dit une fois, il est fait.
  if (s && s.variety && /\btu préf[èe]res\b/i.test(ann.text || '')) s.variety.chatOnce = [...new Set((s.variety.chatOnce || []).concat(['dilemme']))];
  if (s && !s.demo && ann.pickRefs) {
    if (ann.pickRefs.after) { ann.pickRefs.after.discussed = true; if (s.pickPending === ann.pickRefs.after) s.pickPending = null; }
  }
  if (s && ann.hook) {
    s.hook = Object.assign({}, ann.hook, { said: ann.text.slice(0, 600) });
    dlog('annonce', 'jeu lancé : ' + (ann.hook.type === 'pari' ? 'vrai ou faux' : 'question en suspens'), { sur: ann.hook.title, vrai: ann.hook.truth, pari: ann.hook.bet || '' });
  }
  dlog('annonce', 'texte', { kind: ann.kind, role: ann.role || '', rubrique: ann.rubrique || '', texte_complet: ann.text });
  // 2.72.0 : notée pour le bilan d'antenne ; la bulle d'avis s'ouvrira quand la voix aura fini.
  const stEntry = s && !s.demo ? statNote(ann) : null;
  radioLog(ann.s, (ann.kind === 'intro' ? 'Intro' : ROLE_NAMES[ann.role] || KIND_NAMES[ann.kind] || 'Annonce') +
    (ann.role && ann.kind === 'interlude' ? ' (interlude)' : '') + (ann.rubrique ? ' « ' + ann.rubrique + ' »' : '') + ' : ' + (ann.info || ''));
  // Petit jingle de la rubrique, juste avant la voix.
  if (ann.sting && settings.jingles && !o.noSting) await callSafe('playSting', ann.sting);
  if (ann.audio) {
    const dur = wavSeconds(ann.audio);
    if (o.onVoiceStart) o.onVoiceStart(dur);
    scheduleSfx(ann.sfx, dur);
    // 2.55.2 : une réplique à distance passée à l'antenne : la pause de 20 minutes commence.
    if (ann.micStaged && ann.s && !ann.s.demo) {
      ann.s.micLast = Date.now();
      if (ann.kind === 'intro') { airLog.entree = Date.now(); store({ airLog }); }
    }
    const r = await call('playVoice', ann.audio, Object.assign(voiceOpts(ann.mic), ann.segs ? { segs: ann.segs } : {})).catch(() => null);
    if (r && r.ok) { avisAfterAir(stEntry); return; }
    clearSfx();
    // Pas de réponse : la voix joue peut-être encore. On la coupe avant de passer à celle de l'ordinateur,
    // pour ne jamais entendre les deux en même temps.
    if (!r) await callSafe('stopVoice');
    const why = VOICE_REASONS[r && r.reason] || 'lecture impossible';
    radioLog(ann.s, 'Voix ' + (ann.engine || '') + ' reçue mais pas lue (' + why + ") : voix de l'ordinateur.");
    voiceWarn(ann.s, 'Voix ' + (ann.engine || '') + ' reçue mais pas lue : ' + why + '.');
  }
  // Voix de l'ordinateur : les bruitages passent avant ou après la phrase.
  const sx = ann.sfx || [];
  for (const x of sx.filter((y) => y.at < 0.5)) await callSafe('playSfx', x.name);
  if ('speechSynthesis' in window) await speak(ann.text);
  for (const x of sx.filter((y) => y.at >= 0.5)) await callSafe('playSfx', x.name);
  avisAfterAir(stEntry);
}

// Bruitages calés dans la voix Gemini, à la place où Claude les a mis (au prorata du texte).
let sfxTimers = [];
function clearSfx() { for (const id of sfxTimers) clearTimeout(id); sfxTimers = []; }
function scheduleSfx(list, dur) {
  clearSfx();
  for (const x of list || []) {
    const ms = Math.max(0, (dur > 0 ? x.at * dur : 0) * 1000 - 150);
    sfxTimers.push(setTimeout(() => callSafe('playSfx', x.name), ms));
  }
}
// Habillage sonore (jingles, fond des interludes) : dans le style de l'ambiance, ou le classique Mood DJ.
const KIT_NAMES = { pop: 'pop', rock: 'rock', electro: 'électro', hiphop: 'hip-hop', chill: 'chill / nuit', jazz: 'jazz', funk: 'funk / disco',
  reggae: 'reggae', tropical: 'latino / tropical', celtique: 'celtique', orchestre: 'orchestre', acoustique: 'acoustique' };
const KIT_NAMES_EN = { electro: 'electro', chill: 'chill / night', tropical: 'Latin / tropical', celtique: 'Celtic', orchestre: 'orchestra', acoustique: 'acoustic' };
// Le nom d'un habillage dans la langue de l'interface.
const kitName = (k) => (uiIsEnglish() && KIT_NAMES_EN[k]) || KIT_NAMES[k] || 'pop';
const kitOpts = () => (settings.soundKit === 'classique' ? { kit: 'pop', energy: 2 } : C.soundKit(soundSel()));
// Émotions : un niveau fixe (Posé, Intime, Expressif, Déchaîné) ou « Auto ».
// 2.71.0 (maquette validée par Luc, 13 décembre) : « Posé » remplace « Sobre » dans le menu ; qui avait choisi Sobre
// passe en Posé (le ton plat que Luc trouvait morne). Le niveau sobre reste dans le code, pour rien d'autre.
const EMO_SETTINGS = ['auto', 'pose', 'intime', 'expressif', 'dechaine'];
// 2.70.8 : « posé » n'est pas un réglage, c'est le niveau calme du mode Auto (avant : « sobre »).
const EMO_NAMES = { sobre: 'sobre', pose: 'posé', intime: 'intime', expressif: 'expressif', dechaine: 'déchaîné' };
const emotionSetting = () => (settings.emotion === 'sobre' ? 'pose' : EMO_SETTINGS.includes(settings.emotion) ? settings.emotion : 'auto');
// Niveau sans contexte (réglage fixe ; en Auto, la valeur moyenne).
const emotionLevel = () => { const x = emotionSetting(); return x === 'auto' ? 'expressif' : x; };
// Auto : le niveau de chaque intervention selon le moment, l'humeur, l'énergie des titres, le style
// de l'animateur et ce qui se passe à l'antenne. ev : { dedic, guestPhase, won, change }.
const CALM_HOSTS = new Set(['zen', 'nuit']);
const CALM_MOMENTS = new Set(['travail', 'matinee', 'concentration', 'detente']);
// 2.70.2 (Luc, 12 décembre : « pas excités après un morceau calme, pas mornes après un morceau joyeux ; raccord avec le
// type de morceau, pas que le moment ») : le caractère d'un titre, d'après son énergie (1 à 5) et ses humeurs (j joyeux,
// d dansant, m mélancolique, r romantique, n nostalgique, i instrumental), celles du catalogue, du classement des J'aime
// ou données par l'IA avec le titre. known : une humeur est connue (sinon, l'énergie seule ; l'IA qui écrit est invitée
// à se fier à ce qu'elle sait du titre).
const TONE_WORDS = { j: 'joyeux', d: 'dansant', m: 'mélancolique', r: 'romantique', n: 'nostalgique', i: 'instrumental' };
const ENERGY_WORDS = ['', 'très calme', 'calme', 'énergie moyenne', 'enlevé', 'qui envoie'];
// Ce qui part avec la demande : le caractère du titre qui finit et de celui qui arrive.
function toneView(prev, next) {
  const v = (t) => { const x = trackTone(t); return x ? { label: x.label, known: x.known, calm: x.calm, bright: x.bright } : null; };
  const o = { prev: v(prev), next: v(next) };
  return o.prev || o.next ? o : null;
}
function trackTone(t) {
  if (!t) return null;
  const f = String(t.flags || '').replace(/[^jdmrni]/g, '');
  const en = Math.max(1, Math.min(5, Number(t.energy) || 3));
  const sad = /[mrn]/.test(f) && !/[jd]/.test(f);
  const calm = en <= 2 || (sad && en <= 3);
  const bright = !calm && (/[jd]/.test(f) || en >= 4);
  const label = [ENERGY_WORDS[en]].concat([...new Set(f.split(''))].map((c) => TONE_WORDS[c])).filter(Boolean).join(', ');
  return { calm, bright, label, known: /[jdmrn]/.test(f) };
}
const HOT_HOSTS = new Set(['morning', 'sport', 'rock', 'tele']);
// 2.70.8 : la direction de voix du ton posé, et le volume d'un invité ou d'un personnage (hors ton intime).
const POSE_VOICE = '. Overall: relaxed and settled, at a normal conversational volume, with natural, varied intonation and a smile in the voice; calm but alive and engaged, never flat, monotone or sleepy, never whispering';
const GUEST_VOLUME = '. Speaks at a normal conversational volume, clear and present, never whispering or hushed';
// Une indication de jeu sans chuchotement (whispering, hushed, under one's breath…) : ce qu'il en reste, ou ''.
const WHISPER_RE = /\b(?:(?:in |with )?(?:almost |nearly )?(?:a |an )?(?:almost |nearly |barely above )?(?:whisper\w*|hush\w*|murmur\w*)(?: tone| voice)?|breathy|barely audible|almost inaudible|under (?:his|her|their|one's) breath|sotto voce|(?:very )?close to the mic\w*|soft-spoken|(?:very )?soft(?:ly)?(?!-)|(?:very )?quiet(?:ly)?)\b/gi;
function noWhisper(e) {
  if (!e) return '';
  return String(e).replace(WHISPER_RE, ' ').replace(/\s*,\s*(?=,|$)/g, '').replace(/^[\s,;:]+|[\s,;:]+$/g, '').replace(/\s{2,}/g, ' ').replace(/\s+,/g, ',')
    .replace(/^(?:and|but|with)\s+/i, '').replace(/\s+(?:and|but|with)$/i, '').trim();
}
const HOT_RUN_MAX = 3;
function emotionFor(s, kind, prev, next, ev) {
  const set = emotionSetting();
  if (set !== 'auto') return set;
  const e = ev || {};
  const sx = (s && s.sel) || sel;
  const moment = sx.moment || '';
  const mood = sx.mood || '';
  const hostSt = settings.hostStyle || 'chaleureux';
  const hour = new Date().getHours();
  const en = (next && next.energy) || sx.energy || 3;
  const pe = (prev && prev.energy) || en;
  // Intime : coucher, méditation, tard dans la nuit sur un titre doux, romantique, dédicace émue.
  if (moment === 'coucher' || moment === 'meditation') return 'intime';
  if ((hour >= 23 || hour < 6) && en <= 2) return 'intime';
  if (mood === 'romantique' && en <= 3 && !e.won) return 'intime';
  if (e.dedic && !e.dedic.request && en <= 2) return 'intime';
  let lv = 1; // 0 sobre, 1 expressif, 2 déchaîné
  // 2.70.1 (journal de Luc du 12 décembre : des invités « déchaînés » en Concentration, sur des titres d'énergie 2) :
  // la concentration et la détente calment aussi.
  if (moment === 'fete' || moment === 'sport') lv = 2;
  else if (CALM_MOMENTS.has(moment)) lv = 0;
  if (['melancolique', 'nostalgique', 'sombre', 'planant', 'reconfortant'].includes(mood)) lv -= 1;
  if (['epique', 'rageur', 'motivant'].includes(mood)) lv += 1;
  if (en >= 5) lv += 1;
  else if (en <= 1) lv -= 1;
  if (en - pe >= 2) lv += 1;
  else if (pe - en >= 2) lv -= 1;
  // Les temps forts de l'émission montent d'un cran, le temps d'une intervention.
  if (e.won || e.guestPhase === 'arrivee' || e.change) lv += 1;
  // 2.70.2 (choix de Luc : le titre qui finit, puis le suivant) : raccord avec les titres. Le ton part du titre qui
  // vient de finir (sur le début d'un titre ou à l'intro, de celui qui commence) : jamais excité après un titre doux,
  // jamais morne après un titre joyeux. 2.70.3 (Luc : « on peut avoir deux morceaux doux, et ils peuvent blaguer entre
  // eux ») : entre deux titres doux, plus de passage à « sobre » (qui ôtait le ton des répliques, donc le jeu des vannes) ;
  // c'est la consigne « TON DE LA MUSIQUE » qui demande une voix posée.
  const pt = trackTone(prev);
  const nt = trackTone(next);
  const lead = kind === 'talkover' || kind === 'intro' || !pt ? nt : pt;
  if (lead && lead.calm) lv = Math.min(lv, 1);
  if (lead && lead.bright) lv = Math.max(lv, 1);
  // 2.70.1 : déchaîné seulement sur un titre qui envoie (énergie 4 ou 5), quelle que soit l'intervention ; avant,
  // seule la voix sur le début d'un titre était retenue, pas les interludes ni l'intro. Et jamais dans un moment calme.
  if (lv >= 2 && (en < 4 || CALM_MOMENTS.has(moment))) lv = 1;
  if (CALM_HOSTS.has(hostSt)) lv = Math.min(lv, 1);
  if (HOT_HOSTS.has(hostSt)) lv = Math.max(lv, 1);
  lv = Math.max(0, Math.min(2, lv));
  // 2.74.2 (journal de Luc du 15 décembre : treize interventions déchaînées de suite pendant la soirée électro) : après
  // trois, une respiration en expressif, sauf sur un temps fort (un point gagné, un changement, un invité qui arrive).
  if (lv === 2 && s && s.variety && (s.variety.hotRun || 0) >= HOT_RUN_MAX && !(e.won || e.change || e.guestPhase === 'arrivee')) lv = 1;
  // 2.72.0 : « ton forcé » dans tes avis : à ce moment-là, un cran plus bas pendant une semaine.
  if (avisCalmer(moment)) lv = Math.max(0, lv - 1);
  if (lv === 0 && (hour >= 22 || hour < 6) && CALM_HOSTS.has(hostSt)) return 'intime';
  // 2.70.8 (Luc, 13 décembre : en Concentration, sur des titres calmes, « une diction beaucoup trop morne » ; « posé et
  // calme, plutôt que ça ») : le niveau calme du mode Auto est « posé », calme mais vivant, avec un ton par réplique
  // et une direction de voix ; « sobre » (sans l'un ni l'autre) ne vient plus que du réglage fixe.
  return ['pose', 'expressif', 'dechaine'][lv];
}

// Durée d'une voix WAV (Gemini) : pour lancer le titre suivant sous les derniers mots.
function wavSeconds(buf) {
  try {
    if (!buf || buf.byteLength < 44) return 0;
    const dv = new DataView(buf);
    const tag = (o) => String.fromCharCode(dv.getUint8(o), dv.getUint8(o + 1), dv.getUint8(o + 2), dv.getUint8(o + 3));
    if (tag(0) !== 'RIFF') return buf.byteLength / 48000;
    let off = 12;
    let byteRate = 0;
    while (off + 8 <= buf.byteLength) {
      const id = tag(off);
      const size = dv.getUint32(off + 4, true);
      if (id === 'fmt ') byteRate = dv.getUint32(off + 16, true);
      if (id === 'data') return byteRate ? Math.min(size, buf.byteLength - off - 8) / byteRate : 0;
      off += 8 + size + (size % 2);
    }
  } catch (e) { /* ignore */ }
  return 0;
}
// 2.55.2 : le son d'un WAV (ou du PCM 16 bits brut, 24 kHz mono, quand il n'a pas d'en-tête).
function wavParts(buf) {
  try {
    if (!buf || !buf.byteLength) return null;
    const dv = new DataView(buf);
    const tag = (o) => String.fromCharCode(dv.getUint8(o), dv.getUint8(o + 1), dv.getUint8(o + 2), dv.getUint8(o + 3));
    if (buf.byteLength < 12 || tag(0) !== 'RIFF') return { ch: 1, rate: 24000, bits: 16, data: new Uint8Array(buf) };
    let off = 12;
    let fmt = null;
    while (off + 8 <= buf.byteLength) {
      const id = tag(off);
      const size = dv.getUint32(off + 4, true);
      if (id === 'fmt ') fmt = { ch: dv.getUint16(off + 10, true), rate: dv.getUint32(off + 12, true), bits: dv.getUint16(off + 22, true) };
      else if (id === 'data') return fmt ? Object.assign(fmt, { data: new Uint8Array(buf, off + 8, Math.min(size, buf.byteLength - off - 8)) }) : null;
      off += 8 + size + (size % 2);
    }
  } catch (e) { /* illisible */ }
  return null;
}
// Assemble des morceaux de voix en un seul WAV, avec un court silence entre deux (gaps, en secondes). Rend aussi où
// commence chaque morceau et combien il dure (secondes), pour que la page règle la distance de chacun.
function joinWavs(bufs, gaps) {
  const parts = (bufs || []).map(wavParts);
  if (!parts.length || parts.some((x) => !x || x.ch !== parts[0].ch || x.rate !== parts[0].rate || x.bits !== parts[0].bits)) return null;
  const { ch, rate, bits } = parts[0];
  const align = ch * bits / 8;
  const bps = rate * align;
  const gapBytes = (sec) => Math.round(Math.max(0, Number(sec) || 0) * rate) * align;
  const segs = [];
  let total = 0;
  parts.forEach((x, i) => {
    if (i) total += gapBytes(gaps && gaps[i - 1]);
    segs.push({ at: Math.round((total / bps) * 1000) / 1000, dur: Math.round((x.data.length / bps) * 1000) / 1000 });
    total += x.data.length;
  });
  const out = new ArrayBuffer(44 + total);
  const dv = new DataView(out);
  const u8 = new Uint8Array(out);
  const w = (o, t) => { for (let k = 0; k < 4; k++) dv.setUint8(o + k, t.charCodeAt(k)); };
  w(0, 'RIFF'); dv.setUint32(4, 36 + total, true); w(8, 'WAVE');
  w(12, 'fmt '); dv.setUint32(16, 16, true); dv.setUint16(20, 1, true); dv.setUint16(22, ch, true); dv.setUint32(24, rate, true);
  dv.setUint32(28, bps, true); dv.setUint16(32, align, true); dv.setUint16(34, bits, true);
  w(36, 'data'); dv.setUint32(40, total, true);
  let off = 44;
  parts.forEach((x, i) => { if (i) off += gapBytes(gaps && gaps[i - 1]); u8.set(x.data, off); off += x.data.length; });
  return { buf: out, segs };
}
// Le titre suivant démarre doucement sous les derniers mots, et le fond sonore s'efface en même temps.
const RAMP_LEAD = 3;
async function startRamp(s, next) {
  // Émission arrêtée entre-temps : le titre suivant ne démarre pas.
  if (session !== s || s.status !== 'playing') return;
  s.ramping = next;
  next.announceKind = null;
  if (settings.radioBed) callSafe('bedStop', RAMP_LEAD + 1);
  dlog(s.inIntro ? 'intro' : 'interlude', 'fondu enchaîné : le titre ' + (s.inIntro ? 'd\'ouverture' : 'suivant') + ' démarre sous les derniers mots', { titre: next.title });
  await playTrack(s, next, { silent: true });
  const t0 = Date.now();
  while (session === s && s.current === next && Date.now() - t0 < 6000 && !(ps.videoId === next.videoId && (ps.time || 0) > 0.15 && !ps.paused)) await sleep(100);
  if (session !== s || s.current !== next || s.status !== 'playing') return;
  next.fadedIn = true;
  next.fadeInAt = Date.now();
  callSafe('fadeTo', 0.3, 1.5);
}

// Ouverture de l'émission : jingle, fond sonore et intro d'abord, musique en pause.
// Avec une voix Gemini (durée connue), le premier titre démarre sous les 4 dernières
// secondes de la voix. « Suivant » coupe l'intro comme un interlude.
const INTRO_LEAD = 4;
const INTRO_WAIT = 60000;
// Ce qu'il faut garder, sur les 60 s, pour que la voix de l'ordinateur prenne le relais à temps.
const INTRO_VOICE_MARGIN = 3000;
// 2.78.0 : une ouverture n'est réécrite que s'il reste de quoi l'écrire et la dire ; la voix garde toujours sa part.
const INTRO_VOICE_KEEP = 18000;
const INTRO_REDO_MIN = 30000;
async function runIntro(s, first) {
  // De la musique passe déjà (nouvelle sélection lancée en cours d'écoute) : elle continue tout
  // doucement pendant la préparation, au lieu d'un long silence, puis s'efface quand l'intro est prête.
  const waitMusic = !ps.paused && !ps.ad && !!ps.videoId;
  if (waitMusic) await callSafe('fadeTo', 0.3, 1.5);
  else {
    await callSafe('fadeTo', 0, 0.4);
    await callSafe('pause');
  }
  // 2.59.0 : rien ne jouait (journal du 2 décembre, 20 h 23 : 28 s sans un son, 17 s d'écriture et 11 s de voix).
  // Le fond sonore de la station tourne doucement pendant que l'intro s'écrit, puis s'efface avant le jingle.
  s.introBed = false;
  if (!waitMusic && settings.radio) {
    const rb = await callSafe('bedStart', 0.3, kitOpts());
    s.introBed = !!(rb && rb.ok);
    if (s.introBed) dlog('intro', 'fond sonore d’attente pendant la préparation');
  }
  const tI = Date.now();
  dlog('intro', 'début', { titre: first.title, musique_d_attente: waitMusic, etat: snapshot() });
  s.inIntro = true;
  s.inInterlude = true;
  s.announcing = true;
  s.skipInterlude = false;
  s.introWaiting = waitMusic;
  const abortP = new Promise((res) => { s.abortInterlude = () => res(null); });
  const guard = setInterval(() => {
    if (session !== s || ps.ad || ps.paused || s.ramping || s.introWaiting) return;
    callSafe('fadeTo', 0, 0.2);
    callSafe('pause');
  }, 700);
  let rampTimer = null;
  try {
    // L'intro est d'abord préparée en entier (texte et voix), sous un message de chargement :
    // le jingle, le fond sonore et la voix s'enchaînent ensuite sans blanc. 60 s au plus.
    s.note = "Les animateurs préparent l'émission…";
    render();
    // 2.69.1 : la voix doit arriver avant la fin des 60 s ; sinon l'intro est dite avec la voix de l'ordinateur
    // (avant, elle sautait : le 9 décembre, 27 s de texte puis 40 s d'attente d'une voix Gemini qui ne venait pas).
    s.voiceBy = tI + INTRO_WAIT - INTRO_VOICE_MARGIN;
    const annP = getAnnouncement(s, 'intro', null, first);
    const ann = await Promise.race([annP, sleep(INTRO_WAIT).then(() => null), abortP]);
    s.voiceBy = 0;
    dlog('intro', 'annonce ' + (ann ? 'prête' : 'absente') + ' après ' + (Date.now() - tI) + ' ms', ann ? { voix: ann.audio ? 'oui' : 'ordinateur' } : undefined);
    // Le fond sonore d'attente s'efface avant le jingle (ou avant la musique, si l'intro n'est pas venue).
    if (s.introBed) {
      s.introBed = false;
      callSafe('bedStop', 0.8);
      if (!s.skipInterlude && session === s) await sleep(800);
    }
    // La musique d'attente s'efface avant le jingle.
    if (s.introWaiting) {
      s.introWaiting = false;
      if (!s.skipInterlude && session === s) {
        await callSafe('fadeTo', 0, 1.5);
        await sleep(1500);
        await callSafe('pause');
      }
    }
    if (ann && session === s && !s.skipInterlude) {
      s.note = "Ouverture de l'émission…";
      render();
      if (settings.jingles) await jingle(s, 0);
      if (settings.radioBed && !s.skipInterlude) callSafe('bedStart', 0.45, kitOpts());
    }
    if (s.skipInterlude) { /* coupée par l'auditeur */ }
    else if (!ann) radioLog(s, "Intro sautée : l'annonce n'était pas prête au bout de " + Math.round(INTRO_WAIT / 1000) + ' s, la musique démarre.');
    else if (session === s) {
      const onVoiceStart = (dur) => {
        if (!(dur > INTRO_LEAD + 2)) return;
        rampTimer = setTimeout(() => {
          rampTimer = null;
          if (session === s && s.inIntro && !s.skipInterlude) s.rampP = startRamp(s, first);
        }, (dur - INTRO_LEAD) * 1000);
      };
      await sayIt(ann, { onVoiceStart });
    }
    // Sans fondu enchaîné (voix de l'ordinateur) : le fond sonore s'efface pendant que la musique monte.
    if (settings.radioBed && !s.ramping) callSafe('bedStop', 2.5);
  } finally {
    if (rampTimer) clearTimeout(rampTimer);
    clearInterval(guard);
    if (s.introBed) { s.introBed = false; callSafe('bedStop', 1); }
    dlog('intro', 'fin après ' + (Date.now() - tI) + ' ms', { fondu_enchaine: s.ramping === first, coupe: !!s.skipInterlude });
    s.inIntro = false;
    s.introWaiting = false;
    s.inInterlude = false;
    s.abortInterlude = null;
    s.announcing = false;
    s.note = '';
  }
}

async function runInterlude(s, prev, next) {
  s.note = 'Interlude radio…';
  render();
  // Musique coupée et en pause. YouTube Music peut relancer tout seul son propre
  // titre suivant en fin de morceau : on le garde en pause tant que l'interlude dure.
  await callSafe('fadeTo', 0, 0.4);
  await callSafe('pause');
  let reguards = 0;
  const tI = Date.now();
  dlog('interlude', 'début', { avant: next ? next.title : '', etat: snapshot() });
  s.inInterlude = true;
  s.skipInterlude = false;
  const abortP = new Promise((res) => { s.abortInterlude = () => res(null); });
  const guard = setInterval(() => {
    if (session !== s || ps.ad || ps.paused || s.ramping) return;
    reguards++;
    callSafe('fadeTo', 0, 0.2);
    callSafe('pause');
  }, 700);
  try {
    const annP = getAnnouncement(s, 'interlude', prev, next);
    // Une rubrique a son propre petit jingle : il remplace celui de l'interlude.
    const early = await Promise.race([annP, sleep(250).then(() => null)]);
    let jinglePlayed = false;
    if (settings.jingles && !(early && early.sting)) { await jingle(s, s.transitions % 3); jinglePlayed = true; }
    // « Suivant » pendant le jingle : le fond sonore ne démarre pas (il tournait ensuite sur les titres suivants).
    if (settings.radioBed && !s.skipInterlude) callSafe('bedStart', 0.45, kitOpts());
    // Pas plus de 20 s de blanc si l'annonce n'est pas prête.
    const tA = Date.now();
    const ann = await Promise.race([annP, sleep(20000).then(() => null), abortP]);
    dlog('interlude', 'annonce ' + (ann ? 'prête' : 'absente') + ' après ' + (Date.now() - tA) + ' ms d\'attente', ann ? { voix: ann.audio ? 'oui' : 'ordinateur' } : undefined);
    if (s.skipInterlude) { /* coupé par l'auditeur */ }
    else if (!ann) radioLog(s, "Interlude écourté : l'annonce n'était pas prête au bout de 20 s, la musique reprend.");
    else if (session === s) {
      let rampTimer = null;
      const onVoiceStart = (dur) => {
        if (!next || !(dur > RAMP_LEAD + 3)) return;
        rampTimer = setTimeout(() => {
          rampTimer = null;
          if (session === s && s.inInterlude && !s.skipInterlude) s.rampP = startRamp(s, next);
        }, (dur - RAMP_LEAD) * 1000);
      };
      await sayIt(ann, { noSting: jinglePlayed, onVoiceStart });
      if (rampTimer) clearTimeout(rampTimer);
    }
    // Sans fondu enchaîné (voix de l'ordinateur) : le fond sonore s'efface pendant que la musique monte.
    if (settings.radioBed && !s.skipInterlude && !s.ramping) {
      callSafe('bedStop', 2.5);
      await sleep(300);
    }
  } finally {
    clearInterval(guard);
    // Interlude coupé ou émission arrêtée : plus de fond sonore, quoi qu'il se soit passé au-dessus.
    if (settings.radioBed && (s.skipInterlude || session !== s || s.status !== 'playing')) callSafe('bedStop', 0.3);
    dlog('interlude', 'fin après ' + (Date.now() - tI) + ' ms', { remis_en_pause: reguards, coupe: !!s.skipInterlude });
    s.inInterlude = false;
    s.abortInterlude = null;
    if (reguards) radioLog(s, 'YouTube Music a voulu relancer un titre pendant l\'interlude : remis en pause.');
    s.note = '';
  }
}

// ------------------------------------------------ son de la voix et distance au micro (2.54)
// Le son (réglage « Son de la voix ») et la distance au micro sont appliqués par la page (yt-bridge.js, playVoice).
const VOICE_SOUND_IDS = ['naturel', 'radio', 'fm', 'transistor'];
const MIC_NAMES = { pres: 'près', loin: 'de loin', entree: 'en arrivant', sortie: 'en partant', normal: 'à sa place' };
// 2.55.2 : la phrase de jeu (en anglais, pour la voix) de chaque position.
const MIC_CUE_TEXT = { entree: 'coming up to the mic', loin: 'away from the mic', sortie: 'walking away from the mic' };
const MIC_STAGES = ['entree', 'loin', 'sortie'];
const MIC_GAP = 20 * 60000;
const ENTREE_REST = 7 * 86400000;
const micResting = (s) => !!(s && s.micLast && Date.now() - s.micLast < MIC_GAP);
// La distance de cette intervention, décidée avant l'écriture : { cue, who, guest }, ou rien. Jamais en ton Sobre ;
// un invité arrive et repart toujours en parlant (2.77.5, Luc, 24 décembre : des invités « en train de monter dans le
// camion » qu'on entendait « déjà installés au micro » ; avant, une fois sur deux) ; sinon, une réplique à distance de temps en temps (une
// intervention sur quatre en duo, une sur huit en solo), jamais dans les 20 minutes qui suivent la précédente.
function micPlanFor(s, kind, emo, o, rnd) {
  const r = rnd || Math.random;
  const x = o || {};
  if (settings.micDistance === 'off' || !useGemini() || emo === 'sobre' || kind === 'outro') return null;
  if (x.gTalks && x.duo) {
    if (x.gPhase === 'arrivee') return { cue: 'entree', who: 'B', guest: true };
    if (x.gPhase === 'depart') return { cue: 'sortie', who: 'B', guest: true };
    return null;
  }
  if (micResting(s)) return null;
  // 2.78.1 (journaux des 26, 27 et 29 décembre : la même arrivée en retard au micro pour ouvrir trois émissions) : à une
  // ouverture, elle se repose une semaine (airLog.entree).
  if (kind === 'intro' && Date.now() - (airLog.entree || 0) < ENTREE_REST) return null;
  if (kind === 'intro') return r() < 0.25 ? { cue: 'entree', who: x.duo && x.opener === 'B' ? 'B' : 'A' } : null;
  if (kind !== 'interlude' && kind !== 'talkover') return null;
  if (r() >= (x.duo ? 0.25 : 0.12)) return null;
  const y = r();
  const cue = !x.duo ? (y < 0.5 ? 'entree' : 'sortie') : y < 0.35 ? 'entree' : y < 0.7 ? 'loin' : 'sortie';
  return { cue, who: x.duo ? (r() < 0.5 ? 'A' : 'B') : 'A' };
}
// Retire d'une indication de jeu la position au micro (« away from the mic, laughing » → « laughing »).
function stripMicCue(e) {
  let t = String(e || '');
  // Le départ d'abord : « walking away from the mic » contient « away from the mic ».
  for (const k of ['sortie', 'entree', 'loin']) t = t.replace(MIC_CUES[k], '');
  return t.replace(/\s{2,}/g, ' ').replace(/^[\s,;:.-]+|[\s,;:.-]+$/g, '');
}
// Après l'écriture : une seule réplique à distance. Celle qui était prévue, posée par Mood DJ si l'IA ne l'a pas
// marquée (une arrivée sur la première réplique de l'animateur, un départ sur la dernière de l'intervention, une
// remarque de loin sur sa première réplique) ; sans plan, celle de l'IA seulement si freeOk.
function applyMicPlan(turns, plan, freeOk) {
  const list = Array.isArray(turns) ? turns : [];
  const cueOf = (t) => micCue(t && t.emotion);
  let keep = -1;
  if (plan && MIC_STAGES.includes(plan.cue)) {
    keep = list.findIndex((t) => cueOf(t) === plan.cue && (list.length === 1 || t.speaker === plan.who));
    if (keep < 0) {
      const mine = list.map((t, i) => (list.length === 1 || t.speaker === plan.who ? i : -1)).filter((i) => i >= 0);
      // 2.77.5 : un invité s'éloigne sur sa dernière réplique, même si A lance ensuite le titre.
      const last = mine.length ? mine[mine.length - 1] : -1;
      keep = plan.cue === 'sortie' ? (last === list.length - 1 || plan.guest ? last : -1) : mine.length ? mine[0] : -1;
      if (keep >= 0) {
        const t = list[keep];
        const rest = stripMicCue(t.emotion);
        t.emotion = MIC_CUE_TEXT[plan.cue] + (rest ? ', ' + rest : '');
      }
    }
  } else if (freeOk) {
    keep = list.findIndex((t) => MIC_STAGES.includes(cueOf(t)));
  }
  list.forEach((t, i) => { if (i !== keep && MIC_STAGES.includes(cueOf(t))) t.emotion = stripMicCue(t.emotion); });
  return { staged: keep, cue: keep >= 0 ? cueOf(list[keep]) : '' };
}
// La place de base d'une intervention (sans mise en scène) : tout près du micro en ton intime, la nuit, au coucher,
// en détente ou en méditation (six fois sur dix), sinon à sa place.
function micBase(s, emo) {
  if (settings.micDistance === 'off') return 'normal';
  if (emo === 'intime') return 'pres';
  const h = new Date().getHours();
  const calm = !!(s && s.sel && ['coucher', 'detente', 'meditation'].includes(s.sel.moment));
  return (h >= 22 || h < 6 || calm) && Math.random() < 0.6 ? 'pres' : 'normal';
}
// Les morceaux de voix d'un dialogue avec une réplique à distance : ce qui la précède, la réplique, ce qui la suit.
function micRuns(turns, base) {
  const k = turns.findIndex((t) => MIC_STAGES.includes(micCue(t.emotion)));
  if (k < 0) return null;
  const runs = [];
  if (k > 0) runs.push({ turns: turns.slice(0, k), mic: base });
  runs.push({ turns: [turns[k]], mic: micCue(turns[k].emotion) });
  if (k < turns.length - 1) runs.push({ turns: turns.slice(k + 1), mic: base });
  return runs;
}
// La demande de voix d'un morceau. Un morceau où seul B parle : demandé comme une voix seule, avec la voix de B.
function ttsRun(turns, vA, vB) {
  const onlyB = turns.every((t) => t.speaker === 'B');
  const list = onlyB ? turns.map((t) => Object.assign({}, t, { speaker: 'A' })) : turns;
  return { turns: list, voiceA: onlyB ? vB : vA, voiceB: vB, style: list[0].style };
}
const voiceSound = () => (VOICE_SOUND_IDS.includes(settings.voiceSound) ? settings.voiceSound : 'radio');
const micFar = () => ([1, 2, 3].includes(Number(settings.micFar)) ? Number(settings.micFar) : 2);
const voiceOpts = (mic) => ({ sound: voiceSound(), mic: settings.micDistance === 'off' ? 'normal' : mic || 'normal', far: micFar() });
// Indications de jeu de l'IA qui disent une position au micro (en anglais, pour la voix de synthèse).
const MIC_CUES = {
  entree: /\b(coming|walking|running|stepping)( back)? (up )?to the mic|\bapproaching the mic/i,
  sortie: /\b(walking|moving|stepping|drifting|turning) away from the mic|\breceding\b|\bfading off[- ]mic/i,
  loin: /\b(away|far) from the mic|\bfrom across the (studio|room)|\boff[- ]mic\b|\bfrom a distance\b/i,
  pres: /\b(close|closer|right up) to the mic|\bleaning (in )?(in)?to the mic|\bclose to the microphone/i
};
function micCue(e) {
  const x = String(e || '');
  for (const k of ['entree', 'sortie', 'loin', 'pres']) if (MIC_CUES[k].test(x)) return k;
  return '';
}
// La position dite en clair à la voix de synthèse : sans ça, « away from the mic » ne joue que sur le ton.
// 2.54.2 : le vocabulaire proposé par Luc (prise de son proche, sèche / lointaine, champ diffus, hors axe).
// De loin, la pièce vient de la voix : la page n'en ajoute presque plus (2.54.1).
// 2.54.3 : l'éloignement (réglage) dit où se trouve l'animateur : au fond du studio par défaut.
const MIC_WHERE = {
  1: 'a couple of metres from the microphone, across the desk',
  2: 'about five metres away, at the far end of the studio, well off-mic',
  3: 'out in the corridor, through the open studio door, about ten metres away, barely reaching the microphone'
};
const MIC_LINES = {
  pres: () => 'close-miked, intimate and dry; lips very close to the microphone, warm proximity effect, full low end, breathy',
  loin: (w) => 'distant, far-field, roomy and wet; ' + w + '; off-axis and muffled; thinner, loses low end, less presence; natural room ambience, some room reverb',
  entree: (w) => 'starts distant, far-field, roomy and off-axis (' + w + '), then walks up to the microphone while talking and ends close-miked, present and dry',
  sortie: (w) => 'starts close-miked, intimate and dry, then goes distant, far-field, roomy and wet: fading off-mic, receding into the distance (' + w + '), thinner, losing low end and presence, off-axis and muffled'
};
function micLine(e) {
  const k = settings.micDistance === 'off' ? '' : micCue(e);
  return k ? '. Microphone placement for this line: ' + MIC_LINES[k](MIC_WHERE[micFar()]) : '';
}
// Distance d'une intervention entière (le son de la page) : la voix de nuit ou le ton intime tout près du micro ;
// de temps en temps, un animateur qui arrive au micro en parlant. La première réplique de l'IA a le dernier mot.
function micPlace(s, kind, turns, emo) {
  if (settings.micDistance === 'off') return 'normal';
  const first = micCue(turns && turns[0] && turns[0].emotion);
  if (first === 'entree') return 'entree';
  // Celui qui s'éloigne en finissant la dernière réplique : la fin de l'intervention part vers le loin.
  if (turns && turns.length && micCue(turns[turns.length - 1].emotion) === 'sortie') return 'sortie';
  // Une intervention d'un seul tenant dite de loin (un animateur seul).
  if (first === 'loin' && turns.length === 1) return 'loin';
  if (first === 'pres' && turns.length === 1) return 'pres';
  // 2.55.2 : plus d'arrivée tirée au hasard par le son seul : elle est décidée avant l'écriture (micPlanFor).
  return micBase(s, emo);
}
// Réglages › « Écouter les distances » : la même voix près du micro, à sa place, puis de loin (trois voix Gemini).
let testingMic = false;
async function testMicPlaces() {
  if (testingMic || testingVoice) return;
  if (!useGemini()) { toast('Il faut les voix Gemini pour écouter les distances.', null, 5000); return; }
  testingMic = true;
  const gv = geminiVoices();
  const host = (settings.hostName || 'Alex').trim() || 'Alex';
  const en = fbEnglish();
  const lines = [
    ['pres', en ? 'Here\'s ' + host + ', right up close to the mic, just between us.' : 'Ici ' + host + ', tout près du micro, rien que pour toi.', 'close to the mic'],
    ['normal', en ? 'And this is ' + host + ' in my usual spot, facing the mic.' : 'Et là, ' + host + ' à ma place habituelle, face au micro.', ''],
    ['loin', en ? 'And now I\'m talking from the other side of the studio!' : 'Et maintenant, je te parle depuis l\'autre bout du studio !', 'away from the mic'],
    ['entree', en ? 'Hang on, I\'m coming back to the mic… there, I\'m here.' : 'Attends, je reviens au micro… voilà, j\'y suis.', 'coming up to the mic'],
    ['sortie', en ? 'Right, I\'ll leave you with this one, I\'m off to the control room…' : 'Bon, je vous laisse avec celui-là, je file en régie…', 'walking away from the mic']
  ];
  await callSafe('initAudio');
  try {
    for (const [place, text, cue] of lines) {
      toast(rawText(tr('Micro : ') + tr(MIC_NAMES[place]) + ' · ' + tr(VOICE_SOUND_NAMES[voiceSound()])), null, 6000);
      const r = await ttsAsk({ turns: [{ speaker: 'A', text, style: gv.styleA + micLine(cue), lite: liteDirection(gv.styleA, '', micCue(cue)) }], voiceA: gv.a, voiceB: gv.b, style: gv.styleA, model: voiceModel() }, 25000);
      const p = await call('playVoice', b64ToBuffer(r.b64), { sound: voiceSound(), mic: place, far: micFar() }).catch(() => null);
      if (!p || !p.ok) { toast('Voix Gemini reçue mais pas lue : ' + (VOICE_REASONS[p && p.reason] || 'lecture impossible') + '.', null, 12000); break; }
      await sleep(500);
    }
  } catch (e) {
    toast('Voix Gemini : ' + e.message, null, 15000);
  } finally {
    testingMic = false;
  }
}
const VOICE_SOUND_NAMES = { naturel: 'Naturel', radio: 'Radio', fm: 'Radio FM', transistor: 'Transistor' };

let testingVoice = false;
// Une voix seule, au modèle de l'antenne (tests des Réglages, bilan de fin) ; Flash TTS sans réponse ou surchargé :
// Flash-Lite TTS la refait.
async function askVoice(turns, voiceA, voiceB, until) {
  const ask = (model, ms) => ttsAsk({ turns, voiceA, voiceB, style: turns[0].style, model }, ms, until);
  const first = voiceModel();
  try {
    return { buf: b64ToBuffer((await ask(first, first === FLASH_TTS ? FLASH_WAIT : LITE_RETRY_WAIT)).b64), used: first };
  } catch (e) {
    if (first !== FLASH_TTS || !flashStalled(e)) throw e;
    switchToLite(e);
    return { buf: b64ToBuffer((await ask(LITE_TTS, LITE_RETRY_WAIT)).b64), used: LITE_TTS };
  }
}
// Un essai demandé dans les Réglages : Flash TTS surchargé est réessayé une fois.
const testUntil = () => Date.now() + 26000;
// 2.77.7 : la phrase d'essai dans les langues qui ont plusieurs accents (un accent mexicain ne s'entend pas en anglais).
const TEST_LINES = {
  de: (n) => 'Hallo, hier ist ' + n + ' von Mood DJ. <short pause> So klingt meine Stimme.',
  es: (n) => 'Hola, soy ' + n + ', de Mood DJ. <short pause> Así suena mi voz.',
  pt: (n) => 'Olá, aqui é ' + n + ', da Mood DJ. <short pause> Esta é a minha voz.',
  nl: (n) => 'Hallo, dit is ' + n + ' van Mood DJ. <short pause> Zo klinkt mijn stem.',
  ar: (n) => 'مرحبا، معكم ' + n + ' من Mood DJ. <short pause> هذا هو صوتي.'
};
const testLine = (n) => (TEST_LINES[radioLang()] ? TEST_LINES[radioLang()](n) : '');
// 2.77.1 (Luc : « juste tester la voix… cela évite de générer une intervention complète… de l'attente et de manger
// inutilement des crédits ») : une phrase toute faite, dite avec la voix du personnage et sa direction, comme à
// l'antenne. Une seule demande de voix, aucun texte demandé à l'IA.
async function testCastVoice(key) {
  if (testingVoice) return;
  const raw = castList().map(castClean).filter(Boolean).find((x) => x.key === key);
  if (!raw || !raw.name) { toast('Donne-lui d’abord un prénom.', null, 4000); return; }
  if (!hasGemini) { toast('Il faut une clé Gemini pour écouter sa voix.', null, 5000); return; }
  testingVoice = true;
  const c = castView(raw);
  const voice = castVoiceOf(c);
  const style = guestDirection({ voice, style: 'chaleureux' }, c, sameGenderHostIsB(c.gender)) + GUEST_VOLUME;
  const text = testLine(c.name) || (fbEnglish() ? 'Hi, it\'s ' + c.name + '. <short pause> I\'m just passing through the studio: this is my voice.'
    : 'Salut, c\'est ' + c.name + '. <short pause> Je ne fais que passer au studio : voilà ma voix.');
  const label = c.name + inLang(' : ', ': ') + voice;
  toast(rawText(tr('Test en cours… (') + label + ')'), null, 8000);
  await callSafe('initAudio');
  try {
    const r = await askVoice([{ speaker: 'A', text, style }], voice, voice, testUntil());
    const p = await call('playVoice', r.buf, voiceOpts('normal')).catch(() => null);
    if (p && p.ok) toast(rawText(label + (r.used === LITE_TTS ? ' · Flash-Lite TTS' : '') + '.'));
    else toast('Voix Gemini reçue mais pas lue : ' + (VOICE_REASONS[p && p.reason] || 'lecture impossible') + '.', null, 12000);
  } catch (e) {
    toast('Voix Gemini : ' + e.message, null, 15000);
  } finally {
    testingVoice = false;
  }
}
async function testGeminiVoice(which) {
  if (testingVoice) return;
  testingVoice = true;
  const gv = geminiVoices();
  const host = (settings.hostName || 'Alex').trim() || 'Alex';
  const cohost = (settings.cohostName || 'Sam').trim() || 'Sam';
  const role = gv.gB === 'femme' ? 'ta coanimatrice' : 'ton coanimateur';
  const en = fbEnglish();
  let turns;
  if (testLine(host)) {
    const a = { speaker: 'A', text: testLine(host), style: gv.styleA };
    turns = which === 'duo' ? [a, { speaker: 'B', text: testLine(cohost), style: gv.styleB }]
      : which === 'B' ? [{ speaker: 'A', text: testLine(cohost), style: gv.styleB }] : [a];
  } else if (en && which === 'B') {
    turns = [{ speaker: 'A', text: 'And I\'m ' + cohost + ', your co-host on Mood DJ! <chuckle> See you during the interludes.', style: gv.styleB }];
  } else if (en && which === 'duo') {
    turns = [
      { speaker: 'A', text: 'You\'re listening to Mood DJ, with ' + host + '…', style: gv.styleA },
      { speaker: 'B', text: '… and ' + cohost + '! <laugh> Shall we play the next track?', style: gv.styleB },
      { speaker: 'A', text: 'Here we go!', style: gv.styleA }
    ];
  } else if (en) {
    turns = [{ speaker: 'A', text: 'Hi, ' + host + ' here on Mood DJ. <short pause> This is my voice for the announcements.', style: gv.styleA }];
  } else if (which === 'B') {
    turns = [{ speaker: 'A', text: 'Et moi, c\'est ' + cohost + ', ' + role + ' sur Mood DJ ! <chuckle> On se retrouve pendant les interludes.', style: gv.styleB }];
  } else if (which === 'duo') {
    turns = [
      { speaker: 'A', text: 'Tu écoutes Mood DJ, avec ' + host + '…', style: gv.styleA },
      { speaker: 'B', text: '… et ' + cohost + ' ! <laugh> On lance le titre suivant ?', style: gv.styleB },
      { speaker: 'A', text: 'Allez, c\'est parti !', style: gv.styleA }
    ];
  } else {
    turns = [{ speaker: 'A', text: 'Salut, ici ' + host + ' sur Mood DJ. <short pause> C\'est ma voix pour les annonces.', style: gv.styleA }];
  }
  // Ce qui est testé, dans la langue de l'interface, avec le prénom de l'animateur tel quel.
  const label = which === 'duo' ? inLang('Duo : ' + gv.a + ' et ' + gv.b, 'Duo: ' + gv.a + ' and ' + gv.b)
    : tr('Voix de ') + (which === 'B' ? cohost + inLang(' : ', ': ') + gv.b : host + inLang(' : ', ': ') + gv.a);
  toast(rawText(tr('Test en cours… (') + label + ')'), null, 8000);
  await callSafe('initAudio');
  try {
    // 2.69.2 : le modèle de l'antenne ; Flash TTS sans réponse : bascule sur Flash-Lite TTS, et le test est refait avec lui.
    let used = '';
    let buf = null;
    let segs = null;
    if (which === 'duo') {
      // 2.69.3 : le duo comme à l'antenne (Flash TTS, sinon Flash-Lite réplique par réplique).
      const d = await speakDialog(turns, gv.a, gv.b, turns[0].style, 40000, testUntil());
      used = d.model;
      buf = d.buf;
      segs = d.segs;
    } else {
      const r = await askVoice(turns, which === 'B' ? gv.b : gv.a, gv.b, testUntil());
      used = r.used;
      buf = r.buf;
    }
    const p = await call('playVoice', buf, Object.assign(voiceOpts('normal'), segs ? { segs } : {})).catch(() => null);
    if (p && p.ok) toast(rawText(label + (used === LITE_TTS ? ' · Flash-Lite TTS' : '') + '.'));
    else toast('Voix Gemini reçue mais pas lue : ' + (VOICE_REASONS[p && p.reason] || 'lecture impossible') + '.', null, 12000);
  } catch (e) {
    toast('Voix Gemini : ' + e.message, null, 15000);
  } finally {
    testingVoice = false;
  }
}

// Exemples à écouter depuis les Réglages : annonce, interlude, anecdote, spécialiste invité.
// L'anecdote et l'invité portent sur le titre en cours s'il y en a un, sinon sur un classique.
let demoBusy = false;
async function demoAnnouncement(what, castKey) {
  if (demoBusy) { toast('Un exemple est déjà en préparation.', null, 2500); return; }
  if (session && session.announcing) { toast("L'animateur parle déjà : réessaie juste après.", null, 3000); return; }
  const live = settings.claudeAnnounce && hasKey;
  if ((what === 'anecdote' || what === 'guest' || what === 'perso') && !live) { toast("Il faut une clé Claude ou Gemini (et « L'IA écrit les annonces ») pour cet exemple.", null, 5000); return; }
  if ((what === 'guest' || what === 'perso') && !useGemini()) { toast("L'invité a besoin des voix Gemini : choisis Gemini dans Animateurs › Leur voix et leur ton.", null, 5000); return; }
  if (what === 'chant') {
    if (!live) { toast("Pour le chant, il faut une IA pour les textes (clé Claude ou Gemini, et « L'IA écrit les annonces »).", null, 6000); return; }
    if (!useGemini()) { toast('Le chant a besoin des voix Gemini : choisis Gemini dans Animateurs › Leur voix et leur ton.', null, 5000); return; }
  }
  // 2.50 : « Tester » d'un personnage fait passer celui-là (sinon, le premier de l'équipe).
  const pc = what === 'perso' ? teamCast().find((c) => c.key === castKey) || teamCast()[0] || null : null;
  if (what === 'perso' && !pc) { toast('Ajoute d’abord un personnage, avec son prénom.', null, 4000); return; }
  demoBusy = true;
  try {
    toast(what === 'anecdote' ? "Recherche d'une anecdote…" : what === 'guest' ? "L'invité arrive en studio…" : what === 'perso' ? rawText(pc.name + tr(' arrive au micro…')) : what === 'chant' ? 'Les animateurs chauffent leur voix…' : what === 'bavardage' ? 'Les animateurs cherchent de quoi parler…' : "Préparation de l'exemple…", null, 4000);
    await callSafe('initAudio');
    await sleep(500);
    const fake = { id: 'demo', sel: session ? session.sel : sel, lastLines: session ? session.lastLines : [], played: [], queue: [], demo: what };
    const mk = (title, artist, energy, year, style) => ({ title, artist, energy, year, style, sub: '', key: C.keyOf(artist, title) });
    const np = nowPlaying();
    const cur = np.videoId && np.artist ? (session && session.current && session.current.videoId === np.videoId ? session.current : trackFromItem({ v: np.videoId, t: np.title, a: np.artist })) : null;
    const prev = mk('Riders on the Storm', 'The Doors', 2, 1971, 'rock');
    const next = (what === 'anecdote' || what === 'guest') && cur ? cur : mk('Born to Run', 'Bruce Springsteen', 5, 1975, 'rock');
    const kind = what === 'talkover' ? 'talkover' : 'interlude';
    if (what === 'perso' && pc) fake.guest = castGuest(pc, 'arrivee');
    if (what === 'guest') {
      const role = guestRoleFor(fake, next);
      const g = guestProfile(role);
      fake.guest = { phase: 'arrivee', key: role[0], name: g.name, gender: g.gender, style: g.style, role: g.role, quirk: g.quirk,
        visits: g.visits || 0, voice: specialistVoice(g), mins: GUEST_STAY[0], done: 0, stay: guestStay(role[0]) };
    }
    const ann = await prepareAnnouncement(fake, kind, prev, next);
    if (kind === 'interlude') {
      if (settings.jingles) await jingle(fake, 1);
      if (settings.radioBed) callSafe('bedStart', 0.45, kitOpts());
    }
    await sayIt(ann);
    if (kind === 'interlude' && settings.radioBed) callSafe('bedStop', 1.5);
  } catch (e) {
    toast('Exemple impossible : ' + e.message, null, 6000);
  } finally {
    demoBusy = false;
  }
}

function voices() {
  try { return window.speechSynthesis.getVoices() || []; } catch (e) { return []; }
}

const MALE_NAMES = /\b(thomas|paul|henri|nicolas|daniel|jacques|claude|mathieu|antoine|guillaume|jean|pierre|r[ée]mi|alain|fabrice|gr[ée]goire|yves|denis|louis|vincent|olivier|f[ée]lix|g[ée]rard|maxime|alexandre|jerome|j[ée]r[ôo]me)\b/i;
const FEMALE_NAMES = /\b(hortense|julie|am[ée]lie|audrey|aur[ée]lie|marie|virginie|c[ée]line|denise|[ée]lo[iï]se|sylvie|caroline|chantal|ariane|brigitte|coralie|jacqueline|jos[ée]phine|l[ée]a|vivienne|yvette|charline|sophie|clara|manon|juliette|alice|camille|louise|google fran[cç]ais)\b/i;

function voiceGender(v) {
  const n = (v && v.name) || '';
  if (/\bfemale\b|femme/i.test(n)) return 'femme';
  if (/\bmale\b|homme/i.test(n)) return 'homme';
  if (FEMALE_NAMES.test(n)) return 'femme';
  if (MALE_NAMES.test(n)) return 'homme';
  return '';
}

// Voix de l'ordinateur dans la langue de la radio (le nom est resté « frenchVoices »).
function frenchVoices() {
  const lang = radioLang();
  // 2.77.7 : quand elle remplace une voix Gemini, celle du pays de l'animateur d'abord (« en-GB »).
  const main = accentOf('A').slice(0, 5);
  const vs = voices().filter((x) => String(x.lang).toLowerCase().startsWith(lang));
  const m = new RegExp(main.replace('-', '[-_]'), 'i');
  return vs.filter((x) => m.test(x.lang)).concat(vs.filter((x) => !m.test(x.lang)));
}

function pickVoice() {
  const vs = voices();
  if (settings.voiceURI) {
    const v = vs.find((x) => x.voiceURI === settings.voiceURI);
    if (v) return v;
  }
  const fr = frenchVoices();
  if (settings.voiceGender && settings.voiceGender !== 'auto') {
    const g = fr.find((x) => voiceGender(x) === settings.voiceGender);
    if (g) return g;
  }
  return fr[0] || null;
}

function speak(text) {
  return new Promise((resolve) => {
    try {
      const u = new SpeechSynthesisUtterance(text);
      u.lang = (RADIO_LANG_LIST.find((x) => x[0] === radioLang()) || RADIO_LANG_LIST[0])[2];
      const v = pickVoice();
      if (v) { u.voice = v; u.lang = v.lang; }
      let done = false;
      const fin = () => { if (!done) { done = true; resolve(); } };
      u.onend = fin;
      u.onerror = fin;
      setTimeout(fin, 25000);
      window.speechSynthesis.cancel();
      window.speechSynthesis.speak(u);
    } catch (e) {
      resolve();
    }
  });
}

async function onTrackStarted(s, track) {
  if (s.timerFading) return;
  const fade = effectiveFade();
  // 2.60.0 : après un enchaînement serré, le titre monte vite (voir mdj-lecture.js).
  const fadeIn = track.xfadeIn || (fade > 0 ? Math.min(2.5, fade * 0.5) : 0);
  track.xfadeIn = 0;
  track.fadeInAt = Date.now();
  const kind = track.announceKind;
  if (!track.guest && !s.demo) remember(track);
  dlog('piste', 'démarrée', { intervention: kind || 'aucune', fondu: fade, montee: fadeIn, etat: snapshot() });
  // Un choix d'animateur qui passe : on pourra en reparler à la prochaine intervention.
  if (track.pick && !track.pick.discussed) s.pickPending = track.pick;
  logPickOutcome((s.played || [])[s.played.length - 1]);
  maybePlanPick(s);
  // 2.79.0 : l'invité au studio entend ce titre (il pourra en parler).
  guestHears(s, track);
  // 2.78.0 : sans intervention sur ce titre, c'est lui qui fait passer le temps de la visite.
  if (!kind) guestTick(s, track);
  guestRecoPlace(s, '');
  if (kind === 'fadevoice') {
    const fv = s.fadeVoice;
    s.announcing = true;
    try {
      if (fv && !fv.finished) {
        callSafe('fadeTo', 0.3, 0.6);
        await fv.done;
      }
    } finally {
      s.announcing = false;
      if (s.fadeVoice === fv) s.fadeVoice = null;
    }
    track.fadeInAt = Date.now();
    if (session !== s || s.current !== track || track.fadingOut || s.timerFading) return;
    callSafe('fadeTo', 1, fv && !fv.finished ? 1.5 : fadeIn || 1.2);
    return;
  }
  if (kind === 'intro' || kind === 'talkover') {
    const prev = kind === 'intro' ? null : (s.played[s.played.length - 1] || null);
    s.announcing = true;
    try {
      const annP = getAnnouncement(s, kind, prev, track);
      // 2.36 : la voix n'est plus fabriquée d'avance (« Suivant » en plein titre : le texte est prêt, pas la voix).
      // Si l'annonce n'est pas prête tout de suite, le titre joue à plein volume et ne baisse qu'au moment où
      // l'animateur parle ; avant, la musique attendait baissée, jusqu'à 15 s.
      const NOT_YET = {};
      const quick = kind === 'talkover' ? await Promise.race([annP, sleep(350).then(() => NOT_YET)]) : null;
      const waiting = quick === NOT_YET;
      if (session !== s || s.current !== track) return;
      if (waiting) callSafe('fadeTo', 1, fadeIn || 1.2);
      else callSafe('fadeTo', 0.28, 0.8);
      if (kind === 'intro' && settings.jingles) await jingle(s, 0);
      // Sur un titre déjà lancé, l'annonce n'est pas attendue plus de 15 s : sinon, pas d'annonce.
      const ann = kind !== 'talkover' ? await annP : waiting ? await Promise.race([annP, sleep(15000).then(() => null)]) : quick;
      if (session !== s || s.current !== track) return;
      if (!ann) { dlog('annonce', 'annonce pas prête après 15 s : titre lancé sans elle'); radioLog(s, 'Annonce trop longue à préparer : titre lancé sans elle.'); }
      else {
        if (waiting) {
          if (track.fadingOut || s.timerFading) return;
          dlog('annonce', 'voix prête après le démarrage du titre : la musique baisse maintenant');
          callSafe('fadeTo', 0.28, 0.8);
          await sleep(600);
          if (session !== s || s.current !== track) return;
        }
        await sayIt(ann);
      }
    } finally {
      s.announcing = false;
    }
    track.fadeInAt = Date.now();
    if (session !== s || s.current !== track || track.fadingOut || s.timerFading) return;
    callSafe('fadeTo', 1, 1.5);
  } else {
    // Après un interlude : montée plus douce, le temps que le fond sonore s'efface.
    callSafe('fadeTo', 1, track.afterInterlude ? Math.max(fadeIn, 2.5) : fadeIn);
  }
}

async function advance(reason) {
  const s = session;
  if (!s || s.advancing || s.status !== 'playing') return;
  s.advancing = true;
  try {
    const cur = s.current;
    if (cur) {
      cur.countedSec = reason === 'ended' ? (cur.duration || cur.lastTime || 0) : (cur.lastTime || 0);
      s.playedSec += cur.countedSec;
      s.played.push(cur);
      if (!cur.guest) remember(cur);
      s.current = null;
      recordShow(s);
    }
    // 2.55.3 : « Terminer l'émission » passe devant la minuterie « Fin du titre » : c'est lui qui demande le bilan.
    if (s.finishing && s.finishAsked) { await endSession('fin', 0); return; }
    if (s.timer.kind === 'end' && cur) { await endSession('timer', 0); return; }
    if (s.finishing) { await endSession('fin', 0); return; }
    let next = s.queue.shift();
    // « Terminer l'émission » demandé pendant l'annonce de ce titre : il passe, et c'est lui le dernier. Retiré de la
    // file entre-temps : l'émission se termine tout de suite.
    if (s.finishAfter) {
      if (!next || next.key !== s.finishAfter) { if (next) s.queue.unshift(next); await endSession('fin', 0); return; }
      s.finishAfter = '';
      s.finishing = true;
    }
    if (!next) {
      if (s.mode === 'fixe' && !s.filling && !needMore(s)) { await endSession('fin', 0); return; }
      s.note = 'Recherche du titre suivant…';
      render();
      ensureQueue();
      await waitQueue(s, 1, 30000);
      if (!s.queue.length) await waitOnline(s);
      if (session !== s || s.status !== 'playing') return;
      next = s.queue.shift();
    }
    if (!next) { await endSession('vide', 0); return; }
    s.note = '';
    s.transitions++;
    // 2.77.5 : l'intervention n'a pas pu être préparée à temps (engineTick) : la musique enchaîne, elle est reportée.
    const why = reason === 'ended' && s.noTime && s.noTime === next.key ? 'late' : reason;
    s.noTime = '';
    let kind = announceKind(s, s.transitions, why, false, next);
    const ch = changeFor(s, next);
    if (ch && kind) { ch.done = true; dlog('session', "nouvelle ambiance annoncée", { de: ch.from, vers: ch.to, titre: next.title }); }
    dlog('piste', 'enchaînement (' + reason + ')', { rang: s.transitions, prevu: kind || 'rien', report: s.pendingKind || '', suivant: next ? next.title : '', restait: s.lastRemaining, etat: snapshot() });
    if (s.fadeVoice) {
      if (s.fadeVoice.key === next.key && reason === 'ended') kind = 'fadevoice';
      else { hush(); s.fadeVoice = null; s.announcing = false; }
    }
    if (!kind) radioLog(s, quietReason(s.transitions, why, s.pendingKind));
    if (kind === 'interlude') {
      await runInterlude(s, cur, next);
      if (session !== s || s.status !== 'playing') return;
      if (s.ramping === next) {
        // Le titre a déjà démarré sous la voix : il monte maintenant à plein volume.
        await s.rampP;
        s.ramping = null;
        s.rampP = null;
        if (session === s && s.current === next && !next.fadingOut) { next.fadeInAt = Date.now(); callSafe('fadeTo', 1, 2); }
        return;
      }
      s.ramping = null;
      next.announceKind = null;
      next.afterInterlude = true;
    } else {
      next.announceKind = kind;
    }
    await playTrack(s, next);
  } finally {
    s.advancing = false;
  }
}

// Fait taire l'animateur tout de suite (voix, fond sonore, voix de l'ordinateur).
function hush() {
  clearSfx();
  callSafe('stopVoice');
  callSafe('bedStop', 0.3);
  try { window.speechSynthesis.cancel(); } catch (e) { /* ignore */ }
}

async function skip() {
  const s = session;
  if (s && s.status === 'playing' && s.inInterlude) {
    // Suivant pendant un interlude : l'animateur se tait et le titre annoncé démarre.
    if (!s.skipInterlude) {
      s.skipInterlude = true;
      hush();
      if (s.abortInterlude) s.abortInterlude();
      radioLog(s, (s.inIntro ? 'Intro coupée' : 'Interlude coupé') + ' : le titre annoncé démarre.');
    }
    return;
  }
  // 2.77.9 : un deuxième clic pendant le fondu ne compte pas (avant, l'artiste était noté deux fois, et à deux l'IA l'évite).
  if (!s || s.status !== 'playing' || s.advancing || s.skipping) return;
  s.skipping = true;
  try {
    if (s.announcing) { hush(); radioLog(s, 'Annonce coupée : passage au titre suivant.'); }
    const cur = s.current;
    if (cur && !cur.skipped) {
      cur.skipped = true;
      noteSkip(cur.artist);
    }
    s.lastUserNextAt = Date.now();
    await callSafe('fadeTo', 0, 0.5);
    await sleep(450);
    advance('skip');
  } finally {
    s.skipping = false;
  }
}
// Un artiste passé : à deux zaps, l'IA l'évite et le catalogue le propose moins.
function noteSkip(artist) {
  const ak = C.artistKey(artist);
  learn.skips = learn.skips || {};
  learn.skips[ak] = (learn.skips[ak] || 0) + 1;
  learn.skipNames = learn.skipNames || {};
  learn.skipNames[ak] = artist;
  learn.skipAt = learn.skipAt || {};
  learn.skipAt[ak] = Date.now();
  saveLearn();
}
// 2.77.9 : un zap s'oublie : un de moins par artiste tous les 30 jours sans nouveau zap (avant, il restait pour toujours).
// Ceux d'avant la 2.77.9 n'ont pas de date : leurs 30 jours commencent au premier chargement.
const SKIP_FADE_MS = 30 * 86400000;
function fadeSkips(now) {
  const skips = learn.skips = learn.skips && typeof learn.skips === 'object' ? learn.skips : {};
  const at = learn.skipAt = learn.skipAt && typeof learn.skipAt === 'object' ? learn.skipAt : {};
  let changed = false;
  for (const k of Object.keys(skips)) {
    if (!(at[k] > 0)) { at[k] = now; changed = true; continue; }
    const n = Math.floor((now - at[k]) / SKIP_FADE_MS);
    if (n <= 0) continue;
    changed = true;
    if ((Number(skips[k]) || 0) > n) { skips[k] -= n; at[k] += n * SKIP_FADE_MS; continue; }
    delete skips[k];
    delete at[k];
    if (learn.skipNames) delete learn.skipNames[k];
  }
  return changed;
}

function onUserNext() {
  const s = session;
  if (!s || s.status !== 'playing') return;
  s.lastUserNextAt = Date.now();
  skip();
}

// Bouton « précédent » (mini-lecteur, barre de YouTube Music, Maj+P, touche multimédia, télécommande).
// 2.61.0 : pendant une émission, il ne fait plus rien (choix de Luc) : revenir au titre d'avant défaisait les annonces
// déjà faites et le fil de l'émission. Le bouton est grisé et un message le dit. Avant : au-delà de 4 s, retour au
// début du titre, sinon au titre d'avant.
function onUserPrev() {
  const s = session;
  if (!s || s.status !== 'playing') return;
  barBlocked('prev');
}

async function endSession(reason, fadeSecs) {
  const s = session;
  if (!s || s.status === 'ended') return;
  dlog('session', 'fin (' + reason + ')', snapshot());
  s.status = 'ending';
  // L'animateur se tait tout de suite (voix, fond sonore), et un interlude en cours est abandonné : avant, « Arrêter »
  // laissait la voix finir, et le titre suivant pouvait encore démarrer après l'arrêt.
  hush();
  s.skipInterlude = true;
  if (s.abortInterlude) s.abortInterlude();
  if (s.fadeVoice) { s.fadeVoice = null; s.announcing = false; }
  if (fadeSecs > 0) {
    await callSafe('fadeTo', 0, fadeSecs);
    await sleep(fadeSecs * 1000 + 150);
  }
  if (reason !== 'stop') await callSafe('pause');
  // Fin normale d'une sélection (durée atteinte) : les animateurs font le bilan. Pas après la minuterie : la
  // musique venait de s'éteindre en fondu, et les animateurs reprenaient la parole à plein volume.
  if (reason === 'fin') await playRecap(s).catch((e) => dlog('annonce', 'bilan raté : ' + e.message));
  // Une nouvelle émission a démarré pendant le bilan : on clôt l'ancienne sans toucher au lecteur.
  if (session !== s) {
    if (s.current) { s.playedSec += s.current.lastTime || 0; s.played.push(s.current); remember(s.current); s.current = null; }
    s.status = 'ended';
    s.endedReason = reason;
    recordShow(s);
    dlog('session', 'bilan interrompu par une nouvelle émission');
    return;
  }
  try { window.speechSynthesis.cancel(); } catch (e) { /* ignore */ }
  wakeEnd(s);
  await callSafe('fadeTo', 1, reason === 'stop' ? 0.8 : 0);
  await callSafe('setRate', 1);
  await callSafe('setInterceptNext', false);
  if (s.current) { s.playedSec += s.current.lastTime || 0; s.played.push(s.current); remember(s.current); s.current = null; }
  s.status = 'ended';
  s.endedReason = reason;
  recordShow(s);
  const msg = {
    fin: s.finishAsked ? 'Émission terminée.' : 'Sélection terminée.',
    timer: 'Minuterie terminée : la musique est en pause.',
    stop: 'Mood DJ est arrêté, la musique continue normalement.',
    vide: "Plus de titres disponibles pour cette ambiance."
  }[reason];
  s.note = msg || '';
  render();
  if (msg) toast(msg);
}

// 2.55.3 : « Terminer l'émission » (onglet En cours), en continu comme en sélection fixe. Le titre en cours va au
// bout, puis viennent le bilan de fin d'émission (s'il est possible) et la pause, comme à la fin d'une sélection
// fixe. « Arrêter » garde la coupure immédiate, et la minuterie son fondu sans bilan.
// Si l'annonce du titre suivant est déjà à l'antenne (voix sur le fondu, fondu enchaîné en route), ce titre-là passe
// encore et c'est lui le dernier (finishAfter) : l'annonce n'est pas coupée en pleine phrase.
// Les titres retirés de la file sont gardés (finishCut) : « Continuer l'émission » les remet, annonce prête comprise.
function recapPossible() {
  return !!(settings.radio && settings.showRecap !== false && settings.claudeAnnounce && hasKey);
}
function finishShow() {
  const s = session;
  if (!s || s.status !== 'playing' || s.finishAsked || s.finishing) return;
  const cur = s.current;
  const keepNext = !!(s.queue[0] && cur && (s.fadeVoice || cur.tightGo));
  s.finishCut = s.queue.splice(keepNext ? 1 : 0);
  s.finishAsked = true;
  if (keepNext) s.finishAfter = s.queue[0].key;
  else s.finishing = true;
  const recap = recapPossible();
  dlog('session', "fin de l'émission demandée", {
    dernier: keepNext ? s.queue[0].title + ' (déjà annoncé)' : cur ? cur.title : 'titre annoncé par l’interlude',
    retires: s.finishCut.length, bilan: recap ? 'oui' : 'non (' + (!settings.radio ? 'animateur coupé' : settings.showRecap === false ? 'bilan désactivé' : 'pas de clé d’IA') + ')'
  });
  radioLog(s, keepNext ? "Fin de l'émission demandée : le titre déjà annoncé sera le dernier." : "Fin de l'émission demandée : ce titre est le dernier.");
  const msg = keepNext
    ? (recap ? 'Le titre déjà annoncé sera le dernier : les animateurs feront ensuite le bilan, puis la musique s’arrêtera.' : 'Le titre déjà annoncé sera le dernier : la musique s’arrêtera ensuite.')
    : (recap ? 'Dernier titre : à la fin du morceau, les animateurs font le bilan, puis la musique s’arrête.' : 'Dernier titre : la musique s’arrêtera à la fin du morceau.');
  toast(msg, { label: 'Annuler', fn: () => continueShow() }, 9000);
  render();
}
// Revenir sur « Terminer l'émission » : les titres retirés reviennent, et la file se remplit de nouveau.
function continueShow(quiet) {
  const s = session;
  if (!s || !s.finishAsked || (s.status !== 'playing' && s.status !== 'suspended')) return;
  s.finishAsked = false;
  s.finishing = false;
  s.finishAfter = '';
  s.recapP = null;
  const back = (s.finishCut || []).filter((t) => !s.queue.some((q) => q.key === t.key) && !(s.current && s.current.key === t.key));
  s.queue.push(...back);
  s.finishCut = null;
  dlog('session', "l'émission continue", { titres_remis: back.length });
  radioLog(s, "L'émission continue.");
  ensureQueue();
  if (!quiet) toast("L'émission continue.");
  render();
}

// Titre choisi à la main dans YouTube Music pendant une sélection : il passe dans le mix,
// puis la sélection reprend (pas de mise en pause).
// Son titre d'attente, tant que YouTube Music n'a pas donné le vrai : un texte de l'interface (traduit à l'affichage).
const YT_PICK_TITLE = 'Titre choisi dans YouTube Music';
function adoptGuest(s, cur) {
  cur.countedSec = cur.lastTime || 0;
  s.playedSec += cur.countedSec;
  s.played.push(cur);
  if (!cur.guest) remember(cur);
  s.transitions++;
  announceKind(s, s.transitions, 'guest', false);
  const g = {
    key: 'yt:' + ps.videoId, videoId: ps.videoId, title: ps.title || YT_PICK_TITLE, artist: ps.author || '',
    duration: ps.duration || 0, type: '', style: cur.style || '', sub: '', energy: cur.energy || 3, year: 0, flags: '', guest: true,
    fadedIn: true, fadingOut: false, fadeInAt: Date.now(), lastTime: ps.time || 0, lastTickAt: Date.now(), silenceSkipped: 0
  };
  s.current = g;
  s.expecting = null;
  s.prefetch = null;
  s.lastRemaining = null;
  callSafe('fadeTo', 1, 0.3);
  const msg = 'Tu as choisi « ' + g.title + ' » dans YouTube Music : il passe dans le mix, la sélection reprend juste après.';
  radioLog(s, msg);
  // Le titre tel quel (son titre d'attente, lui, est un texte de l'interface).
  toast(rawText(inLang(msg, 'You picked “' + (g.title === YT_PICK_TITLE ? tr(g.title) : g.title) + '” in YouTube Music: it plays in the mix, and the selection resumes right after.')), null, 7000);
  render();
}

async function suspend(message) {
  const s = session;
  if (!s || s.status !== 'playing') return;
  s.status = 'suspended';
  hush();
  s.skipInterlude = true;
  if (s.abortInterlude) s.abortInterlude();
  if (s.fadeVoice) { s.fadeVoice = null; s.announcing = false; }
  if (s.current) { s.queue.unshift(s.current); s.current = null; }
  await callSafe('fadeTo', 1, 0.5);
  await callSafe('setRate', 1);
  await callSafe('setInterceptNext', false);
  s.note = message;
  radioLog(s, message + ' Le cycle et les annonces reprendront avec « Reprendre ».');
  render();
  toast(message, { label: 'Reprendre', fn: resume }, 12000);
}

async function resume() {
  const s = session;
  // 2.77.9 : un deuxième clic pendant la reprise ne fait rien (avant, il lançait un deuxième titre).
  if (!s || s.status !== 'suspended' || s.resuming) return;
  s.resuming = true;
  try { await callSafe('initAudio'); } finally { s.resuming = false; }
  if (session !== s || s.status !== 'suspended') return;
  s.status = 'playing';
  s.note = '';
  await callSafe('setInterceptNext', true);
  let next = s.queue.shift();
  // 2.55.3 : « Terminer l'émission » demandé, et plus aucun titre à reprendre : c'est la fin, avec son bilan.
  if (!next && s.finishAsked) { await endSession('fin', 0); return; }
  if (!next) {
    ensureQueue();
    await waitQueue(s, 1, 30000);
    if (!s.queue.length) await waitOnline(s);
    if (session !== s || s.status !== 'playing') return;
    s.note = '';
    next = s.queue.shift();
  }
  if (!next) { await endSession('vide', 0); return; }
  // Le cycle reprend où il en était : on recompte les titres pour les annonces et interludes.
  s.transitions++;
  const k = announceKind(s, s.transitions, 'resume', false, next);
  next.announceKind = k === 'interlude' ? 'talkover' : k;
  radioLog(s, 'Reprise : le cycle continue (énergie, annonces et interludes).');
  await playTrack(s, next);
  render();
}

function setTimer(kind) {
  const s = session;
  if (!s) return;
  const min = Number(kind);
  s.timer = { kind, endAt: min ? Date.now() + min * 60000 : 0 };
  if (s.timerFading) { s.timerFading = false; callSafe('fadeTo', 1, 1); }
  if (s.mode === 'continu' && s.sel.moment === 'coucher') {
    setSpan(s, min ? contentTime(s) / 60 + min : C.cycleMinutes(s.sel));
  }
  render();
}

// 2.67.0 : glissement d'un style à l'autre entre deux titres (plusieurs styles choisis). L'animateur peut le glisser
// dans son annonce (Luc : « on passe au hip-hop ») ; aucun appel d'IA en plus. Null sinon.
function styleShiftOf(s, a, b) {
  const styles = C.styleList(s && s.sel && s.sel.style);
  if (styles.length < 2 || !a || !b || !a.style || !b.style || a.style === b.style) return null;
  if (!styles.includes(a.style) || !styles.includes(b.style)) return null;
  const name = (id) => (C.styleById(id) || {}).label || id;
  return { from: name(a.style), to: name(b.style) };
}
