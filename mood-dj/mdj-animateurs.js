// Mood DJ — panneau et moteur DJ (monde isolé de l’extension) : personnalités, mémoire, équipes, profils, choix des animateurs, univers de la station, puissance de l’IA.
// Les fichiers mdj-*.js puis content.js sont chargés dans l’ordre du manifest et partagent la même portée :
// une fonction d’un fichier peut appeler celle d’un autre, mais le code exécuté au chargement ne doit
// utiliser que ce qui est défini dans les fichiers précédents (vérifié par tests/split.test.js).
'use strict';

// ------------------------------------------- personnalité et mémoire des animateurs
// Chaque animateur a une fiche stable (goûts, manie, bout de vie, rôle dans le duo), tirée au sort
// une fois puis modifiable dans les Réglages. Ce qu'il révèle de lui à l'antenne est retenu
// (hostMemory) et rappelé à l'IA d'une émission à l'autre.
const PERSONA_POOLS = {
  fr: {
    aime: ['le funk des années 70 et les vinyles d’occasion', 'les grosses guitares et les concerts debout', 'la soul, les cuivres et les voix éraillées',
      'les synthés des années 80, sans aucune honte', 'les ballades qui font pleurer, en cachette', 'le jazz du dimanche matin', 'les tubes de mariage, assumés jusqu’au bout',
      'les groupes que personne ne connaît encore', 'les bandes originales de films', 'le rap des années 90'],
    manie: ['note chaque solo de guitare sur 10', 'tape le rythme sur la table du studio', 'connaît l’année de sortie de tout, et le fait savoir', 'chante les refrains une demi-seconde trop tôt',
      'boit des litres de thé pendant l’émission', 'garde un carnet des meilleurs fondus', 'invente des surnoms à tous les groupes', 'collectionne les vieux billets de concert',
      'refait chaque semaine son classement des meilleurs albums', 'imite les batteurs avec deux crayons'],
    vie: ['a un chat qui s’appelle Riff', 'vient au studio à vélo, par tous les temps', 'apprend la batterie depuis trois ans, sans grands progrès', 'cuisine très mal, mais avec enthousiasme',
      'a vu son premier concert à douze ans, dans un gymnase', 'jardine en écoutant du hard rock', 'part chaque été en road trip avec une playlist de six heures',
      'a un voisin qui joue de l’accordéon le dimanche', 'court un semi-marathon par an', 'collectionne les plantes vertes et en oublie la moitié'],
    deteste: ['les fondus trop longs', 'les remix de ses chansons préférées', 'qu’on parle pendant les intros', 'les karaokés', 'le mot « playlist »',
      'les refrains en anglais approximatif', 'les solos de batterie de plus de deux minutes', 'les chansons qui finissent en fondu'],
    roles: [['la mémoire de la station, qui a tout vu et le rappelle souvent', 'la recrue de l’équipe, qui taquine les goûts « de vieux »'],
      ['la tête bien faite, qui prépare ses fiches', 'l’improvisation incarnée, qui découvre tout en direct'],
      ['le cœur d’artichaut, qui voit de l’amour dans chaque chanson', 'l’esprit critique, qui n’y voit que du marketing'],
      ['le pilier rock', 'la passion pop, assumée sans complexe'],
      ['l’énergie du matin, toujours en forme', 'l’âme de nuit, qui se réveille à peine']],
    fmt: (x) => 'Aime ' + x.aime + '. Manie : ' + x.manie + '. Dans la vie : ' + x.vie + '. Ne supporte pas ' + x.deteste + '.' + (x.role ? ' Dans le duo : ' + x.role + '.' : '')
  },
  en: {
    aime: ['70s funk and second-hand vinyl', 'big guitars and standing-room gigs', 'soul, horns and gravelly voices', '80s synths, with no shame at all',
      'tear-jerking ballads, in secret', 'Sunday-morning jazz', 'wedding anthems, fully owned', 'bands nobody has heard of yet', 'film soundtracks', '90s rap'],
    manie: ['rates every guitar solo out of 10', 'drums along on the studio desk', 'knows the release year of everything, and says so', 'sings the chorus half a second too early',
      'drinks gallons of tea during the show', 'keeps a notebook of the best crossfades', 'gives nicknames to every band', 'collects old concert tickets',
      'redoes a best-albums ranking every week', 'air-drums with two pencils'],
    vie: ['has a cat called Riff', 'cycles to the studio whatever the weather', 'has been learning the drums for three years, with little progress', 'cooks very badly but with enthusiasm',
      'saw a first gig at twelve, in a school gym', 'gardens to hard rock', 'goes on a summer road trip every year with a six-hour playlist',
      'has a neighbour who plays the accordion on Sundays', 'runs one half-marathon a year', 'collects houseplants and forgets half of them'],
    deteste: ['crossfades that drag on', 'remixes of favourite songs', 'people talking over intros', 'karaoke', 'the word "playlist"',
      'choruses in broken English', 'drum solos longer than two minutes', 'songs that end on a fade-out'],
    roles: [['the station veteran, who has seen it all and says so', 'the newcomer, who teases the "old-timer" tastes'],
      ['the organised one, who prepares notes', 'the improviser, who discovers everything live'],
      ['the romantic, who hears love in every song', 'the cynic, who hears only marketing'],
      ['the rock pillar', 'the unapologetic pop lover'],
      ['the morning person, always full of energy', 'the night owl, barely awake']],
    fmt: (x) => 'Loves ' + x.aime + '. Quirk: ' + x.manie + '. In life: ' + x.vie + '. Can’t stand ' + x.deteste + '.' + (x.role ? ' In the duo: ' + x.role + '.' : '')
  }
};
function makePersona(slot, pair, avoid) {
  const P = PERSONA_POOLS[uiIsEnglish() ? 'en' : 'fr'];
  const take = (list) => { const free = list.filter((x) => !(avoid || '').includes(x)); return pick(free.length ? free : list); };
  return P.fmt({ aime: take(P.aime), manie: take(P.manie), vie: take(P.vie), deteste: take(P.deteste), role: pair != null ? P.roles[pair][slot] : '' });
}
// Fiches manquantes : tirées au sort (les deux d'un coup, avec deux rôles qui se répondent).
function ensurePersonas() {
  const P = PERSONA_POOLS[uiIsEnglish() ? 'en' : 'fr'];
  const pair = Math.floor(Math.random() * P.roles.length);
  let changed = false;
  if (!settings.hostPersona) { settings.hostPersona = makePersona(0, pair, settings.cohostPersona); changed = true; }
  if (!settings.cohostPersona) { settings.cohostPersona = makePersona(1, pair, settings.hostPersona); changed = true; }
  if (changed) saveSettings();
}
// ------------------------------------------------ équipes d'animateurs (2.44)
// Une équipe : les animateurs (prénoms, fiches, voix), la relation du duo, l'univers de la station, ses personnages
// (2.50 : les siens, créés dans l'onglet Animateurs) et ses souvenirs. Les équipes livrées sont décrites dans
// mdj-equipes.js, seul fichier qui les nomme ; celles de l'auditeur n'existent que dans « teamStore ». L'équipe à
// l'antenne vit dans les réglages : quand on en change, son état (réglages et souvenirs) est rangé, et retrouvé tel
// quel au retour.
const TEAM_KEYS = ['hostName', 'voiceGender', 'hostStyle', 'hostPersona', 'hostLore', 'hostVoiceNote', 'geminiVoice', 'hostAccent', 'voiceURI',
  'cohostName', 'cohostGender', 'cohostStyle', 'cohostPersona', 'cohostLore', 'cohostVoiceNote', 'geminiVoiceB', 'cohostAccent',
  'duo', 'duoRelation', 'stationLore', 'stationPlace', 'loreLevel', 'castGuests', 'cast', 'presetRev', 'hostCities'];
let teamStore = {};
const cleanTeams = (x) => {
  const out = {};
  if (x && typeof x === 'object') for (const id of Object.keys(x).slice(0, 60)) {
    const t = x[id];
    if (t && t.state && typeof t.state === 'object' && typeof t.name === 'string' && t.name) out[id] = t;
  }
  return out;
};
const copyOf = (v) => (v === undefined ? undefined : clone(v));
const teamPack = (id) => TEAM_PACKS.find((p) => p.id === id) || null;
const teamId = () => (settings.team && (teamPack(settings.team) || teamStore[settings.team]) ? settings.team : TEAM_DEFAULT);
const teamName = (id) => { const p = teamPack(id); return p ? p.name : (teamStore[id] && teamStore[id].name) || ''; };
const userTeamIds = () => Object.keys(teamStore).filter((id) => !teamPack(id)).sort((a, b) => (teamStore[a].made || 0) - (teamStore[b].made || 0));
// Le menu « Équipe » : les équipes livrées, puis celles de l'auditeur dans l'ordre où il les a créées.
const teamList = () => TEAM_PACKS.map((p) => ({ id: p.id, name: p.name, builtin: true })).concat(userTeamIds().map((id) => ({ id, name: teamStore[id].name, builtin: false })));
const saveTeams = () => store({ hostTeams: teamStore });
const teamSnapshot = () => ({ state: Object.fromEntries(TEAM_KEYS.map((k) => [k, copyOf(settings[k])])), mem: clone(hostMemory) });
// Une équipe livrée à son premier chargement : les réglages d'origine, puis les siens.
function teamFresh(pack) {
  const st = {};
  for (const k of TEAM_KEYS) st[k] = copyOf(DEFAULT_SETTINGS[k]);
  return { state: Object.assign(st, clone(pack.settings || {}), { presetRev: pack.rev || 0 }), mem: { A: [], B: [], L: [] } };
}
function teamApply(snap) {
  for (const k of TEAM_KEYS) settings[k] = snap.state[k] === undefined ? copyOf(DEFAULT_SETTINGS[k]) : copyOf(snap.state[k]);
  const m = snap.mem || {};
  hostMemory = { A: cleanMemories(m.A), B: cleanMemories(m.B), L: cleanMemories(m.L) };
}
// Changer d'équipe : celle qu'on quitte est rangée telle qu'elle est, celle qu'on choisit revient comme on l'a laissée.
function switchTeam(id) {
  const cur = teamId();
  if (id === cur || !(teamPack(id) || teamStore[id])) return;
  withUndo(rawText(tr('Équipe à l’antenne : ') + teamName(id)), () => teamSwitchNow(id));
}
// 2.72.0 : le changement lui-même, sans message (aussi pour l'assistant de premier lancement).
function teamSwitchNow(id) {
  const cur = teamId();
  if (id === cur || !(teamPack(id) || teamStore[id])) return;
  teamStore[cur] = Object.assign(teamStore[cur] || { name: teamName(cur), made: Date.now() }, teamSnapshot(), { at: Date.now() });
  const kept = teamStore[id];
  teamApply(kept && kept.state ? kept : teamFresh(teamPack(id)));
  settings.team = id;
  saveTeams();
}
// « Enregistrer comme nouvelle équipe » : l'état du moment devient une équipe à part ; celle d'où l'on vient garde
// l'état dans lequel on l'avait trouvée.
function newTeam() {
  const a = (settings.hostName || 'Alex').trim() || 'Alex';
  const b = (settings.cohostName || 'Sam').trim() || 'Sam';
  const def = settings.duo ? a + ' & ' + b : a;
  let name = '';
  try { name = window.prompt(tr('Nom de cette équipe :'), def); } catch (e) { name = def; }
  name = String(name || '').replace(/\s+/g, ' ').trim().slice(0, 40);
  if (!name) return;
  if (teamList().some((t) => t.name.toLowerCase() === name.toLowerCase())) { toast('Une équipe porte déjà ce nom : choisis-en un autre.'); return; }
  if (userTeamIds().length >= 40) { toast('40 équipes au plus : supprimes-en une avant d’en ajouter.'); return; }
  const id = 'u' + uid();
  teamStore[id] = Object.assign({ name, made: Date.now(), at: Date.now() }, teamSnapshot());
  settings.team = id;
  saveTeams();
  saveSettings();
  toast(rawText(tr('Équipe enregistrée : ') + name));
  render();
}
// Supprimer une équipe de l'auditeur. Si c'est celle de l'antenne, l'équipe de la maison prend le relais.
function deleteTeam(id) {
  const t = teamStore[id];
  if (!t || teamPack(id)) return;
  const onAir = teamId() === id;
  withUndo(rawText(tr('Équipe supprimée : ') + t.name), () => {
    delete teamStore[id];
    if (onAir) {
      const kept = teamStore[TEAM_DEFAULT];
      teamApply(kept && kept.state ? kept : teamFresh(teamPack(TEAM_DEFAULT)));
      settings.team = TEAM_DEFAULT;
    }
    saveTeams();
  }, () => { teamStore[id] = t; saveTeams(); });
}
// Remettre une équipe livrée comme au premier jour (fiches, relation, univers, voix ; souvenirs effacés).
function resetTeam() {
  const pack = teamPack(teamId());
  if (!pack) return;
  withUndo(rawText(tr('Équipe remise à neuf : ') + pack.name), () => { teamApply(teamFresh(pack)); settings.team = pack.id; });
}
// ------------------------------------------------ personnages de l'équipe
// Des habitués de la station qui passent au micro sur le créneau des invités, et qui restent un moment au studio (2.78.0,
// guestNext dans mdj-annonces.js) : ils parlent un coup avec l'un, un coup avec l'autre, ou se taisent. 2.50 : chaque équipe a les siens,
// créés dans l'onglet Animateurs (settings.cast, gardés avec l'équipe). Avant, ils venaient d'une équipe livrée.
// Un personnage : key (stable : ses visites sont retenues dessous), name, gender, role (qui c'est, en quelques mots),
// fiche, voice (voix Gemini, vide : automatique), voiceNote (direction de la voix), accent (ACCENTS, absent : celui de départ), freq, stay, first (le prénom de
// l'animateur qu'il rencontre en premier, facultatif).
const CAST_MAX = 6;
// Fréquence : son poids au tirage, et le temps de repos entre deux visites (une seule visite par émission).
const CAST_FREQ = { souvent: { weight: 5, rest: 0 }, parfois: { weight: 2, rest: 6 }, rare: { weight: 1, rest: 20 } };
// Temps passé au studio, en minutes, entre son arrivée et son départ. 2.78.0 (Luc, 29 décembre : « … arrive et elle
// squatte. parfois elle parle et parfois elle est silencieuse ») : avant, un nombre d'interventions (deux au plus entre
// l'arrivée et le départ), un quart d'heure environ.
const CAST_STAY = { peu: [10, 20], moment: [25, 40], squatte: [45, 75] };
// Part des passages d'invités qui reviennent à un personnage quand l'équipe en a (les autres : un spécialiste).
const CAST_SHARE = 0.6;
const castLine = (x, n) => String(x || '').replace(/\s+/g, ' ').trim().slice(0, n);
// Un personnage propre, quoi qu'on lui donne (réglages, sauvegarde, équipe rangée).
function castClean(c) {
  if (!c || typeof c !== 'object') return null;
  return Object.assign({
    // Clé absente (une vieille sauvegarde) : tirée de son prénom et de son rôle, pour rester la même d'un appel à l'autre.
    key: typeof c.key === 'string' && /^perso:[\w-]{1,40}$/.test(c.key) ? c.key : 'perso:' + textPrint(String(c.name || '') + '|' + String(c.role || '')).replace(/[^\w-]/g, '-'),
    name: castLine(c.name, 30), gender: c.gender === 'homme' ? 'homme' : 'femme', role: castLine(c.role, 120),
    fiche: String(c.fiche || '').trim().slice(0, 1600), voice: GEMINI_VOICES.some((v) => v[0] === c.voice) ? c.voice : '',
    voiceNote: castLine(c.voiceNote, 200), freq: CAST_FREQ[c.freq] ? c.freq : 'parfois', stay: CAST_STAY[c.stay] ? c.stay : 'moment',
    first: castLine(c.first, 30)
  }, ACCENTS[c.accent] ? { accent: c.accent } : {});
}
const castList = () => (Array.isArray(settings.cast) ? settings.cast : []);
// Un personnage à l'antenne : sa fiche, avec de quoi le faire jouer (poids au tirage, repos, passages, voix).
const castView = (c) => Object.assign({}, c, {
  weight: CAST_FREQ[c.freq].weight, restHours: CAST_FREQ[c.freq].rest, mins: CAST_STAY[c.stay],
  voiceStyle: c.voiceNote || 'a regular of the radio station dropping by the studio, natural everyday spoken voice'
});
// Les personnages qui peuvent passer : ceux qui ont un prénom.
const teamCast = () => castList().map(castClean).filter((c) => c && c.name).map(castView);
const castOn = () => teamCast().length > 0 && settings.castGuests !== false;
function castPick(s) {
  if (!castOn()) return null;
  const now = Date.now();
  learn.guests = learn.guests || {};
  const ok = teamCast().filter((c) => {
    const p = learn.guests[c.key];
    // Une seule visite par émission, et un temps de repos pour celui qui doit rester rare.
    return !((s.castSeen || []).includes(c.key)) && !(c.restHours && p && p.last && now - p.last < c.restHours * 3600e3);
  });
  // Part des passages d'invités qui reviennent à un personnage (les autres : un spécialiste, comme avant).
  if (!ok.length || Math.random() >= CAST_SHARE) return null;
  let r = Math.random() * ok.reduce((n, c) => n + c.weight, 0);
  return ok.find((c) => (r -= c.weight) <= 0) || ok[0];
}
const castOf = (g) => (g && g.cast ? teamCast().find((c) => c.key === g.cast) || null : null);
// Les voix des personnages (2.68), clé → voix : d'abord celles choisies à la main qui ne se confondent pas avec un
// animateur (guestVoice), puis, dans l'ordre de la liste, une voix automatique qui évite celles déjà données.
function castVoices(list) {
  const out = {};
  const who = (c) => ({ name: c.name, gender: c.gender, style: 'chaleureux' });
  const cast = list || teamCast();
  for (const c of cast) {
    const mine = c.voice || (settings.guestVoices && settings.guestVoices[c.name]) || '';
    if (mine && guestVoice(who(c), mine) === mine) out[c.key] = mine;
  }
  for (const c of cast) if (!out[c.key]) out[c.key] = castAutoVoice(c, Object.values(out)) || guestVoice(who(c), c.voice, Object.values(out));
  return out;
}
// 2.77.1 (Luc, 16 décembre : il ne distinguait pas l'animatrice de l'éclairagiste de l'équipe livrée) : la voix automatique de l'éclairagiste
// était Leda (jeune, vive), tirée d'après son prénom, alors que sa fiche la dit calme et posée ; la règle de la 2.68.0
// l'acceptait parce qu'elle est plus aiguë que la voix de l'animatrice. Maintenant, le tempérament de la voix suit la fiche (et
// la direction de voix), et la voix diffère de l'animateur du même genre par son tempérament, et si possible par sa hauteur.
const FICHE_MOOD_WORDS = {
  calme: ['calme', 'calmes', 'posé', 'posée', 'doux', 'douce', 'tranquille', 'paisible', 'réservé', 'réservée', 'discret', 'discrète', 'timide', 'lent', 'lente',
    'serein', 'sereine', 'zen', 'mesuré', 'mesurée', 'flegmatique', 'pince-sans-rire', 'calm', 'unhurried', 'quiet', 'gentle', 'soft-spoken', 'slow', 'deadpan', 'measured'],
  vive: ['énergique', 'pétillant', 'pétillante', 'enjoué', 'enjouée', 'enthousiaste', 'bavard', 'bavarde', 'vif', 'vive', 'exubérant', 'exubérante', 'survolté',
    'survoltée', 'rieur', 'rieuse', 'excité', 'excitée', 'impulsif', 'impulsive', 'lively', 'bubbly', 'energetic', 'cheerful', 'bright', 'quick', 'chatty', 'excited', 'loud'],
  nette: ['directe', 'franc', 'franche', 'autoritaire', 'sec', 'sèche', 'carré', 'carrée', 'précis', 'précise', 'stricte', 'strict', 'assuré', 'assurée',
    'firm', 'crisp', 'precise', 'poised', 'controlled', 'brisk', 'authoritative', 'no-nonsense'],
  grain: ['rocailleux', 'rocailleuse', 'âgé', 'âgée', 'vieux', 'vieille', 'bourru', 'bourrue', 'rauque', 'éraillé', 'éraillée', 'gravelly', 'gruff', 'husky', 'raspy', 'deep', 'elderly', 'weathered']
};
// Les tempéraments de voix qui vont à chaque tempérament de fiche, du plus proche au moins proche.
const MOOD_FIT = { calme: ['calme', 'grain', 'nette'], vive: ['vive', 'nette'], nette: ['nette', 'grain', 'calme'], grain: ['grain', 'nette', 'calme'] };
function ficheMood(c) {
  const count = (text, k) => {
    const w = String(text || '').toLowerCase().replace(/[’]/g, "'").split(/[^\p{L}'-]+/u);
    return w.filter((x) => FICHE_MOOD_WORDS[k].includes(x)).length;
  };
  let best = '';
  let top = 0;
  for (const k of Object.keys(FICHE_MOOD_WORDS)) {
    // La direction de voix décrit la voix elle-même : elle compte double.
    const n = count(c && c.fiche, k) + 2 * count(c && (c.voiceNote || ''), k);
    if (n > top) { top = n; best = k; }
  }
  return best;
}
function castAutoVoice(c, avoid) {
  const mood = ficheMood(c);
  if (!mood) return '';
  const gv = geminiVoices();
  const hosts = [gv.a, gv.b];
  const shun = (avoid || []).filter(Boolean);
  const same = GEMINI_VOICES.filter((x) => x[1] === c.gender);
  let pool = same.filter((x) => guestVoiceFits(x[0], hosts) && !shun.includes(x[0]));
  if (!pool.length) pool = same.filter((x) => guestVoiceFits(x[0], hosts));
  if (!pool.length) return '';
  const hostRows = hosts.map(geminiVoiceRow).filter((r) => r && r[1] === c.gender);
  const fit = MOOD_FIT[mood];
  const score = (x) => (fit.includes(voiceMood(x[0])) ? 3 : 0) + (hostRows.every((r) => voiceMood(r[0]) !== voiceMood(x[0])) ? 3 : 0) +
    (hostRows.every((r) => voicePitch(r[0]) !== voicePitch(x[0])) ? 1 : 0);
  const best = Math.max(...pool.map(score));
  const rank = (x) => { const i = fit.indexOf(voiceMood(x[0])); return i < 0 ? 9 : i; };
  let top = pool.filter((x) => score(x) === best);
  const r0 = Math.min(...top.map(rank));
  top = top.filter((x) => rank(x) === r0);
  return top[(Number.parseInt(textPrint(c.name || ''), 36) || 0) % top.length][0];
}
// La voix d'un personnage, parmi ceux de l'équipe (c remplace sa fiche dans la liste, ou s'y ajoute).
function castVoiceOf(c) {
  const team = teamCast();
  const list = team.some((x) => x.key === c.key) ? team.map((x) => (x.key === c.key ? c : x)) : team.concat([c]);
  return castVoices(list)[c.key];
}
// Ce que les animateurs savent des personnages hors de leurs visites (avant la 2.50, une phrase de l'univers de
// l'équipe livrée les nommait) : ajouté à l'univers de la station quand il est envoyé à l'IA.
function castLore() {
  const cast = castOn() ? teamCast() : [];
  return cast.length ? 'Personnages qui passent parfois au micro : ' + cast.map((c) => c.name + (c.role ? ' (' + c.role + ')' : '')).join(' ; ') + '.' : '';
}
// 2.78.0 (Luc, 29 décembre : « juste dire que … arrive ») : ceux que les auditeurs ont déjà entendus n'ont plus à être
// présentés. Ajouté à l'univers envoyé à l'IA, mais pas à son découpage (loreWithCast, mdj-themes.js).
function castKnownLine() {
  const known = castOn() ? teamCast().filter((c) => castKnown(c.key)).map((c) => c.name) : [];
  return known.length ? ' Les auditeurs connaissent déjà ' + known.join(', ') + ' : le prénom suffit, sans redire qui c’est.' : '';
}
// Un habitué : il est déjà venu au moins une fois (sa visite compte dès son arrivée, guestCame).
const castKnown = (key) => !!(learn.guests && learn.guests[key] && learn.guests[key].visits > 0);
// 2.78.0 : la présentation d'un habitué, coupée du texte quand l'IA l'a écrite quand même (« Lou, la serveuse du bar
// d'en face, arrive » devient « Lou arrive »), sans appel d'IA. Seulement une vraie apposition : juste après son prénom,
// une virgule, un déterminant, puis le premier mot d'un bout de son rôle (« serveuse », « éclairagiste »…).
const ROLE_DET = "(?:(?:la|le|les|notre|votre|une?|leur|ma|mon|ta|ton|the|our|your|my|an?)\\s+|l['’]\\s*)";
function trimRoles(text, people) {
  let out = String(text || '');
  const cut = [];
  const esc = (x) => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const det = new RegExp('^' + ROLE_DET, 'iu');
  for (const p of people || []) {
    const name = String((p && p.name) || '').trim();
    if (!name) continue;
    // Le premier mot de chaque bout de son rôle : « la journaliste de l'équipe, leur patronne » → journaliste, patronne.
    const heads = String(p.role || '').split(/[,;]| et /).map((x) => x.trim().replace(det, '').match(/^[\p{L}-]{3,}/u)).filter(Boolean).map((m) => esc(m[0]));
    if (!heads.length) continue;
    // Un déterminant obligatoire au premier bout (« Lou, patronne ou pas, … » reste), facultatif ensuite.
    const role = (q) => '\\s*,\\s*' + ROLE_DET + q + '(?:[\\p{L}-]+\\s+)?(?:' + heads.join('|') + ')(?![\\p{L}])[^,.!?…:;\\n]{0,70}';
    const re = new RegExp('(?<![\\p{L}])(' + esc(name) + ')(' + role('') + '(?:' + role('?') + ')*)(\\s*[,.!?…:;]|(?=\\n)|$)', 'giu');
    out = out.replace(re, (all, n, r, end) => {
      cut.push(n + r);
      const e = end.trim();
      return n + (e === ',' ? '' : e === '' ? '' : /\s$/.test(r) && '!?:;'.includes(e) ? ' ' + e : end);
    });
  }
  return { text: out, cut };
}
const loreWithCast = () => [loreNames(settings.stationLore), castLore()].filter(Boolean).join(' ');
// Le menu des personnages (onglet Animateurs). Chaque changement est gardé avec l'équipe à l'antenne.
function castAdd() {
  const list = castList();
  if (list.length >= CAST_MAX) { toast('6 personnages au plus : retires-en un avant d’en ajouter.'); return null; }
  const c = castClean({ key: 'perso:' + uid(), gender: list.length % 2 ? 'homme' : 'femme' });
  settings.cast = list.concat([c]);
  saveSettings();
  return c;
}
function castSet(key, patch) {
  settings.cast = castList().map((c) => (c && c.key === key ? castClean(Object.assign({}, c, patch)) : c));
  saveSettings();
}
function castDelete(key) {
  const c = castList().find((x) => x && x.key === key);
  if (!c) return;
  withUndo(rawText(tr('Personnage retiré : ') + (castLine(c.name, 30) || tr('sans nom'))), () => {
    settings.cast = castList().filter((x) => x && x.key !== key);
  });
}
// 2.50 : les personnages d'une équipe livrée (jusqu'à la 2.49) sont recopiés, une fois, dans l'équipe qui les avait,
// à l'antenne ou rangée. Ils deviennent des personnages comme les autres : modifiables, et gardés avec l'équipe. Leur
// clé ne change pas (leurs visites sont retenues), et une voix choisie pour leur prénom devient la leur.
function castFromLegacy(c) {
  const voice = (settings.guestVoices && settings.guestVoices[c.name]) || c.voice;
  return castClean({ key: c.key, name: c.name, gender: c.gender, role: c.role, fiche: c.fiche, voice, voiceNote: c.voiceStyle,
    freq: c.weight >= 4 ? 'souvent' : c.restHours >= 12 ? 'rare' : 'parfois', stay: c.passages && c.passages[0] === 0 ? 'peu' : 'moment', first: c.first || '' });
}
function migrateCast() {
  let copied = 0;
  const move = (st) => {
    if (!st || typeof st !== 'object' || !st.teamCast) return;
    const legacy = LEGACY_CASTS[st.teamCast];
    if (legacy && !(Array.isArray(st.cast) && st.cast.length)) { st.cast = legacy.map(castFromLegacy); copied += st.cast.length; }
    st.teamCast = '';
  };
  const before = copied;
  move(settings);
  const onAir = copied > before;
  for (const id of Object.keys(teamStore)) move(teamStore[id] && teamStore[id].state);
  if (!copied) return false;
  saveSettings();
  saveTeams();
  dlog('session', 'personnages : recopiés dans leur équipe', { personnages: copied, a_l_antenne: onAir });
  if (onAir) setTimeout(() => { try { toast('Nouveau : les personnages ont leur menu, dans l’onglet Animateurs. Les tiens y sont : tu peux les modifier, en ajouter ou en retirer.', null, 14000); } catch (e) { /* ignore */ } }, 9000);
  return true;
}
// 2.68 : les directions de voix revues d'une équipe livrée (CAST_VOICE_UPDATES) remplacent les anciennes, dans les
// réglages et les équipes rangées, seulement là où elles n'ont pas été retouchées ; la voix suit si c'était encore
// l'ancienne. Renvoie le nombre de personnages mis à jour.
function migrateCastVoices() {
  let n = 0;
  const fix = (st) => {
    if (!st || typeof st !== 'object' || !Array.isArray(st.cast)) return false;
    let changed = false;
    st.cast = st.cast.map((c) => {
      const u = c && CAST_VOICE_UPDATES.find((x) => x.key === c.key);
      if (!u || castLine(c.voiceNote, 200) !== castLine(u.oldNote, 200)) return c;
      changed = true;
      n++;
      return Object.assign({}, c, { voiceNote: u.note }, u.voice && (c.voice || '') === (u.oldVoice || '') ? { voice: u.voice } : {});
    });
    return changed;
  };
  const onAir = fix(settings);
  let stored = false;
  for (const id of Object.keys(teamStore)) if (fix(teamStore[id] && teamStore[id].state)) stored = true;
  if (onAir) saveSettings();
  if (stored) saveTeams();
  if (n) dlog('session', 'personnages : directions de voix mises à jour', { personnages: n, a_l_antenne: onAir });
  return n;
}
// Conversation jouée avec un personnage au micro : il n'est pas spécialiste de musique, il n'y a donc pas de fiche.
const CAST_ANGLES = {
  arrivee: "Un personnage de l'univers de la station arrive au micro (voir « PERSONNAGE AU MICRO ») : A l'accueille comme une vieille connaissance, l'autre répond avec son caractère, ils échangent sur ce qui l'amène, puis A lance le titre.",
  passage: "Le personnage est toujours au micro avec A. Ils font la conversation suivante, chacun avec son caractère (là où la consigne dit « B », « l'un » ou « l'autre », c'est le personnage) :",
  // 2.73.0 (Luc) : c'est toujours l'animateur qui lance le titre ; le personnage, lui, peut glisser une envie de titre.
  depart: "Dernière intervention du personnage : un dernier échange avec A, à sa façon, puis A lance le titre et le personnage file.",
  // 2.79.0 (Luc, 29 décembre : « que les invités demande à passer les morceaux ») : une demande, pas une annonce.
  reco: "Le personnage est toujours au micro avec A : il demande si on peut passer un titre (voir plus bas), à sa façon, comme un ami de passage au studio ; A répond comme c'est prévu plus bas, et c'est A qui passe et qui lance le titre.",
  reco_titre: "Le titre suivant est celui que le personnage a demandé (voir plus bas).",
  // 2.79.0 (Luc : « faire passer une série de musique. puis ils font une annecdocte sur l'un ou plusieurs des morceaux qui
  // sont passés ») : le personnage n'est pas spécialiste ; il parle du titre, un animateur raconte.
  anecdote: "Le personnage est toujours au micro avec A : il revient sur un des titres qui viennent de passer (voir plus bas), avec son caractère, et A raconte la vraie anecdote de ce titre ; le personnage réagit, la conversation rebondit, puis A lance le titre suivant.",
  depart_anecdote: "Avant de partir, il revient d'un mot sur un des titres qui viennent de passer (voir plus bas), et un animateur en dit la vraie anecdote, en bref.",
  trio_anecdote: "Le personnage (C), toujours au studio, revient sur un des titres qui viennent de passer (voir plus bas), avec son caractère ; A ou B raconte la vraie anecdote de ce titre, l'autre et le personnage réagissent, puis A ou B lance le titre suivant.",
  // 2.78.0 (choix de Luc, 29 décembre : « Parfois les trois ensemble ») : A, B et C (le personnage) au micro.
  trio_arrivee: "Un personnage de l'univers de la station arrive au studio (voir « À TROIS AU MICRO ») : A et B l'accueillent comme une vieille connaissance, il répond avec son caractère, les trois se répondent sur ce qui l'amène, puis A ou B lance le titre.",
  trio_passage: "A, B et le personnage (C), toujours au studio, font ensemble la conversation suivante, chacun avec son caractère, et ne sont pas forcément d'accord :",
  trio_depart: "Le personnage (C) s'en va : un dernier échange à trois, à leur façon, puis A ou B lance le titre et le personnage file.",
  trio_reco: "Le personnage (C), toujours au studio, demande à A et B s'ils peuvent passer un titre (voir plus bas), à sa façon ; A et B répondent, et c'est l'un des deux qui le passe et qui le lance."
};
// ------------------------------------------------ mise à jour des textes d'une équipe livrée
// Quand les fiches d'une équipe livrée changent (2.35, 2.41), les anciens textes sont remplacés par les nouveaux,
// sans toucher aux voix choisies ni aux souvenirs. Un texte retouché par l'auditeur n'est jamais écrasé : la mise à
// jour lui est seulement proposée.
// 2.70.5 : les parcours aussi (hostLore, cohostLore).
const PRESET_TEXT_KEYS = ['hostPersona', 'cohostPersona', 'duoRelation', 'stationLore', 'hostLore', 'cohostLore'];
function textPrint(t) {
  const x = String(t || '');
  let hsh = 2166136261;
  for (let i = 0; i < x.length; i++) { hsh ^= x.charCodeAt(i); hsh = Math.imul(hsh, 16777619); }
  return (hsh >>> 0).toString(36) + ':' + x.length;
}
// Remplace les anciens textes de l'équipe partout où ils sont (réglages, même inversés ; équipes rangées ; anciennes
// listes « Mes animateurs » et « Mes univers »). force : remplace aussi un texte retouché qui porte encore les
// anciennes marques. Renvoie { updated, edited } : textes remplacés, textes retouchés laissés tels quels.
function refreshPackTexts(pack, force) {
  let updated = 0;
  let edited = 0;
  const fresh = (obj, field) => {
    const cur = String((obj && obj[field]) || '');
    if (!cur) return;
    let key = pack.oldPrints[textPrint(cur)];
    if (!key && pack.oldMark.test(cur)) {
      if (!force) { edited++; return; }
      key = pack.textKey(cur);
    }
    if (key && cur !== pack.settings[key]) { obj[field] = pack.settings[key]; updated++; }
  };
  for (const k of PRESET_TEXT_KEYS) fresh(settings, k);
  for (const id of Object.keys(teamStore)) for (const k of PRESET_TEXT_KEYS) fresh(teamStore[id].state, k);
  for (const p of hostProfiles) fresh(p, 'persona');
  for (const p of loreProfiles) { fresh(p, 'lore'); fresh(p, 'relation'); }
  if (updated) {
    // Souvenirs nés des anciennes fiches : ils les feraient revenir.
    for (const who of ['A', 'B', 'L']) hostMemory[who] = (hostMemory[who] || []).filter((m) => !pack.staleMemory(m.t));
    saveMemory();
    store({ hostProfiles, loreProfiles });
    saveTeams();
  }
  return { updated, edited };
}
// 2.70.5 : les personnages d'une équipe livrée (pack.settings.cast), une fois, chez qui a cette équipe, à l'antenne
// ou rangée. Un personnage déjà là (même clé) garde tout ce que l'auditeur a choisi ; seule sa fiche et son rôle
// changent, et seulement s'ils sont encore ceux d'avant (pack.oldCast, recopiés en 2.50). Un personnage absent est
// ajouté (six au plus). Renvoie les prénoms ajoutés et le nombre de fiches mises à jour.
function refreshPackCast(pack) {
  const fresh = (pack.settings && Array.isArray(pack.settings.cast) ? pack.settings.cast : []).map(castClean).filter(Boolean);
  const added = [];
  let updated = 0;
  if (!fresh.length) return { added, updated };
  const old = (key) => (pack.oldCast || []).find((c) => c.key === key);
  const fix = (st) => {
    if (!st || typeof st !== 'object') return false;
    let list = Array.isArray(st.cast) ? st.cast.map(castClean).filter(Boolean) : [];
    let changed = false;
    for (const c of fresh) {
      const i = list.findIndex((x) => x.key === c.key);
      if (i >= 0) {
        const o = old(c.key);
        if (o && castLine(list[i].fiche, 1600) === castLine(o.fiche, 1600)) {
          list[i] = castClean(Object.assign({}, list[i], { fiche: c.fiche, role: castLine(list[i].role, 120) === castLine(o.role, 120) ? c.role : list[i].role }));
          updated++;
          changed = true;
        }
      } else if (list.length < CAST_MAX) {
        list = list.concat([clone(c)]);
        if (!added.includes(c.name)) added.push(c.name);
        changed = true;
      }
    }
    if (changed) st.cast = list;
    return changed;
  };
  const onAir = settings.team === pack.id && fix(settings);
  const kept = teamStore[pack.id] && fix(teamStore[pack.id].state);
  if (onAir) saveSettings();
  if (kept) saveTeams();
  if (onAir || kept) dlog('session', 'équipe livrée : personnages', { equipe: pack.name, ajoutes: added, fiches_mises_a_jour: updated });
  return { added, updated };
}
// 2.70.6 : un réglage nouveau d'une équipe livrée (pack.newFields[révision]) est donné à qui a cette équipe, à l'antenne
// ou rangée, s'il ne l'a pas déjà rempli lui-même. Renvoie le nombre de réglages remplis.
function fillPackFields(pack, from) {
  const keys = [].concat(...Object.keys(pack.newFields || {}).filter((r) => Number(r) > from).map((r) => pack.newFields[r]));
  let n = 0;
  const fill = (st) => {
    if (!st || typeof st !== 'object') return false;
    let changed = false;
    for (const k of keys) if (!String(st[k] || '').trim() && pack.settings[k] !== undefined) { st[k] = clone(pack.settings[k]); n++; changed = true; }
    return changed;
  };
  if (settings.team === pack.id && fill(settings)) saveSettings();
  if (teamStore[pack.id] && fill(teamStore[pack.id].state)) saveTeams();
  if (n) dlog('session', 'équipe livrée : réglages ajoutés', { equipe: pack.name, reglages: keys, remplis: n });
  return n;
}
// 2.78.0 : le temps passé au studio par les personnages d'une équipe livrée (pack.castStay[révision]), chez qui a cette
// équipe, à l'antenne ou rangée : seulement s'il est encore celui d'avant, avec la phrase de la fiche qui le contredit.
function refreshPackStay(pack, from) {
  const list = [].concat(...Object.keys(pack.castStay || {}).filter((r) => Number(r) > from).map((r) => pack.castStay[r]));
  let n = 0;
  const fix = (st) => {
    if (!st || !Array.isArray(st.cast)) return false;
    let changed = false;
    st.cast = st.cast.map((c) => {
      const u = c && list.find((x) => x.key === c.key);
      if (!u || (c.stay || 'moment') !== u.from) return c;
      changed = true;
      n++;
      return Object.assign({}, c, { stay: u.to }, u.oldLine ? { fiche: String(c.fiche || '').replace(u.oldLine, u.line) } : {});
    });
    return changed;
  };
  if (settings.team === pack.id && fix(settings)) saveSettings();
  if (teamStore[pack.id] && fix(teamStore[pack.id].state)) saveTeams();
  if (n) dlog('session', 'équipe livrée : temps passé au studio par ses personnages', { equipe: pack.name, personnages: n });
  return n;
}
// Le lieu d'où l'équipe anime, tel qu'envoyé à l'IA quand un invité arrive ({A} et {B} : les prénoms).
const stationPlaceText = () => loreNames(String(settings.stationPlace || '')).replace(/\s+/g, ' ').trim().slice(0, 600);
// Au démarrage. 1) Première fois avec les équipes (2.44) : à quelle équipe correspondent les réglages d'aujourd'hui ?
// Une équipe livrée si ce sont ses animateurs ; l'équipe de la maison si rien n'a été renommé ; sinon une équipe de
// l'auditeur, créée à son nom. 2) Textes d'une équipe livrée mis à jour depuis la dernière fois.
function migrateTeams() {
  if (settings.team === undefined) {
    const pack = TEAM_PACKS.find((p) => p.matches && p.matches(settings));
    const a = (settings.hostName || 'Alex').trim() || 'Alex';
    const b = (settings.cohostName || 'Sam').trim() || 'Sam';
    if (pack) {
      settings.team = pack.id;
      // Ses personnages d'avant la 2.50, s'il en avait : recopiés juste après (migrateCast).
      settings.teamCast = LEGACY_CASTS[pack.id] ? pack.id : '';
    } else if (a !== DEFAULT_SETTINGS.hostName || (settings.duo && b !== DEFAULT_SETTINGS.cohostName)) {
      let name = settings.duo ? a + ' & ' + b : a;
      if (teamList().some((t) => t.name.toLowerCase() === name.toLowerCase())) name += ' (2)';
      const id = 'u' + uid();
      settings.teamCast = '';
      teamStore[id] = Object.assign({ name, made: Date.now(), at: Date.now() }, teamSnapshot());
      settings.team = id;
      saveTeams();
    } else {
      settings.team = TEAM_DEFAULT;
      settings.teamCast = '';
    }
    saveSettings();
    dlog('session', 'équipes : réglages rattachés à une équipe', { equipe: teamName(settings.team) });
    // Ceux qui connaissaient l'ancien rangement apprennent où sont passées les choses (une seule fois).
    if (Array.isArray(showHistory) && showHistory.length) {
      toast('Nouveau rangement : les animateurs ont leur onglet, avec le choix de l’équipe. « Son » est maintenant une rubrique des Réglages.', null, 16000);
    }
  }
  for (const pack of TEAM_PACKS) {
    if (!pack.rev || !pack.oldPrints) continue;
    const from = settings.presetRev || 0;
    if (from >= pack.rev) continue;
    const r = refreshPackTexts(pack, false);
    const rc = from < 5 ? refreshPackCast(pack) : { added: [] };
    fillPackFields(pack, from);
    refreshPackStay(pack, from);
    settings.presetRev = pack.rev;
    saveSettings();
    if (rc.added.length) {
      setTimeout(() => {
        try { toast(rawText(tr('L’équipe « ') + pack.name + tr(' » a maintenant ses personnages : ') + rc.added.join(', ') + tr('. Tu peux les modifier ou les retirer dans l’onglet Animateurs.')), null, 16000); } catch (e) { /* ignore */ }
      }, 9000);
    }
    if (r.updated) {
      dlog('session', 'équipe livrée : textes mis à jour', Object.assign({ equipe: pack.name, depuis: from }, r));
      toast('L’équipe « ' + pack.name + ' » a été mise à jour. Tes voix et leurs souvenirs sont gardés.', null, 12000);
      render();
    }
    if (r.edited) {
      toast('Tu as retouché les fiches de l’équipe « ' + pack.name + ' » : je ne les ai pas changées. Une nouvelle version existe.', { label: 'Mettre à jour', fn: () => {
        const r2 = refreshPackTexts(pack, true);
        saveSettings();
        render();
        toast(r2.updated ? 'Fiches de l’équipe mises à jour.' : 'Rien à mettre à jour.');
      } }, 20000);
    }
  }
}
// ------------------------------------------- inverser les animateurs, anciennes listes « Mes animateurs » et « Mes univers »
// Chaque animateur occupe une place (A = principal, B = coanimateur) ; ces réglages vont ensemble.
const SLOT = {
  A: { name: 'hostName', gender: 'voiceGender', style: 'hostStyle', persona: 'hostPersona', story: 'hostLore', voiceNote: 'hostVoiceNote', gvoice: 'geminiVoice', accent: 'hostAccent', def: 'Alex' },
  B: { name: 'cohostName', gender: 'cohostGender', style: 'cohostStyle', persona: 'cohostPersona', story: 'cohostLore', voiceNote: 'cohostVoiceNote', gvoice: 'geminiVoiceB', accent: 'cohostAccent', def: 'Sam' }
};
let hostProfiles = [];
let loreProfiles = [];
// Change quelque chose, puis propose « Annuler » (réglages et mémoire d'avant).
// msg : comme pour toast(), un texte de l'interface, ou un texte déjà prêt (rawText) s'il contient un nom.
function withUndo(msg, change, undoMore) {
  const before = { settings: clone(settings), memory: clone(hostMemory) };
  change();
  // Seuls les réglages et les mémoires touchés par ce changement seront remis : un autre réglage modifié
  // entre-temps (puissance, volume…) n'est pas défait.
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  const keys = Object.keys(Object.assign({}, before.settings, settings)).filter((k) => !same(before.settings[k], settings[k]));
  const slots = ['A', 'B', 'L'].filter((k) => !same(before.memory[k], hostMemory[k]));
  saveMemory();
  saveSettings();
  render();
  toast(msg, { label: 'Annuler', fn: () => {
    for (const k of keys) settings[k] = before.settings[k];
    for (const k of slots) hostMemory[k] = before.memory[k];
    if (undoMore) undoMore();
    saveMemory(); saveSettings(); render();
  } }, 12000);
}
function swapHosts() {
  withUndo('Animateurs inversés.', () => {
    const gA = hostGenderUi();
    const gB = settings.duo ? cohostGenderUi() : cohostGenderOf(gA);
    for (const k of ['name', 'style', 'persona', 'story', 'voiceNote', 'gvoice', 'accent']) {
      const a = settings[SLOT.A[k]];
      settings[SLOT.A[k]] = settings[SLOT.B[k]];
      settings[SLOT.B[k]] = a;
    }
    settings.hostName = settings.hostName || 'Alex';
    settings.cohostName = settings.cohostName || 'Sam';
    settings.voiceGender = gB;
    settings.cohostGender = gA;
    settings.voiceURI = '';
    if (settings.hostCities) settings.hostCities = Object.assign({}, settings.hostCities, { a: settings.hostCities.b, b: settings.hostCities.a });
    const m = hostMemory.A;
    hostMemory.A = hostMemory.B;
    hostMemory.B = m;
  });
}
function saveHostProfile(who) {
  const S = SLOT[who];
  const name = (settings[S.name] || S.def).trim();
  const entry = {
    name, gender: who === 'A' ? hostGenderUi() : (settings.duo ? cohostGenderUi() : cohostGenderOf(hostGenderUi())), style: settings[S.style] || '',
    persona: settings[S.persona] || '', story: settings[S.story] || '', voiceNote: settings[S.voiceNote] || '', gvoice: settings[S.gvoice] || '', accent: settings[S.accent] || '',
    memories: clone((hostMemory[who] || []).slice(-MEM_MAX)), at: Date.now()
  };
  const i = hostProfiles.findIndex((x) => x.name.toLowerCase() === name.toLowerCase());
  if (i >= 0) hostProfiles[i] = entry;
  else {
    if (hostProfiles.length >= 40) { toast('40 animateurs au plus : supprimes-en un avant d’en ajouter.'); return; }
    hostProfiles.push(entry);
  }
  store({ hostProfiles });
  toast(rawText(tr(i >= 0 ? 'Animateur mis à jour : ' : 'Animateur enregistré : ') + name));
  render();
}
function loadHostProfile(who, prof) {
  const S = SLOT[who];
  withUndo(rawText(prof.name + tr(who === 'A' ? ' devient l’animateur principal.' : ' devient le coanimateur.')), () => {
    settings[S.name] = prof.name;
    if (prof.gender === 'homme' || prof.gender === 'femme') settings[S.gender] = prof.gender;
    if (prof.style) settings[S.style] = prof.style;
    settings[S.persona] = prof.persona || '';
    settings[S.story] = prof.story || '';
    settings[S.voiceNote] = prof.voiceNote || '';
    settings[S.gvoice] = prof.gvoice || '';
    settings[S.accent] = prof.accent || '';
    if (who === 'A') settings.voiceURI = '';
    hostMemory[who] = clone(prof.memories || []);
  });
}
function deleteHostProfile(prof) {
  hostProfiles = hostProfiles.filter((x) => x !== prof);
  store({ hostProfiles });
  toast(rawText(tr('Animateur supprimé : ') + prof.name));
  render();
}
function saveLoreProfile() {
  const def = loreProfiles.length ? 'Univers ' + (loreProfiles.length + 1) : 'Mon univers';
  let name = '';
  try { name = window.prompt(tr('Nom de cet univers :'), def); } catch (e) { name = def; }
  name = String(name || '').replace(/\s+/g, ' ').trim().slice(0, 60);
  if (!name) return;
  const entry = { name, lore: settings.stationLore || '', relation: settings.duoRelation || '', level: lorePct(), events: clone((hostMemory.L || []).slice(-30)), at: Date.now() };
  const i = loreProfiles.findIndex((x) => x.name.toLowerCase() === name.toLowerCase());
  if (i >= 0) loreProfiles[i] = entry;
  else {
    if (loreProfiles.length >= 40) { toast('40 univers au plus : supprimes-en un avant d’en ajouter.'); return; }
    loreProfiles.push(entry);
  }
  store({ loreProfiles });
  toast(rawText(tr(i >= 0 ? 'Univers mis à jour : ' : 'Univers enregistré : ') + name));
  render();
}
function loadLoreProfile(prof) {
  withUndo(rawText(tr('Univers chargé : ') + prof.name), () => {
    settings.stationLore = prof.lore || '';
    if (prof.relation !== undefined) settings.duoRelation = prof.relation || '';
    if (prof.level || prof.level === 0) settings.loreLevel = prof.level;
    hostMemory.L = clone(prof.events || []);
  });
}
function deleteLoreProfile(prof) {
  loreProfiles = loreProfiles.filter((x) => x !== prof);
  store({ loreProfiles });
  toast(rawText(tr('Univers supprimé : ') + prof.name));
  render();
}
// Liste « Mes animateurs » ou « Mes univers » : choisir, charger, supprimer (les préréglages restent).
function profilePicker(id, label, mine, builtins, onLoad, onDelete, saveBtn) {
  const all = mine.map((p, i) => ({ key: 'u' + i, p })).concat(builtins.map((p, i) => ({ key: 'b' + i, p })));
  const sel = h('select', { class: 'select', id, 'aria-label': label },
    h('option', { value: '' }, label + '…'),
    // Un nom donné par l'auditeur est posé tel quel, jamais pris pour un libellé du dictionnaire.
    all.map((x) => h('option', { value: x.key }, x.p.builtin ? x.p.name + ' · ' + tr('préréglage') : rawText(x.p.name))));
  const chosen = () => (all.find((x) => x.key === sel.value) || {}).p;
  const del = h('button', { class: 'btn small', type: 'button', disabled: true, onclick: () => { const p = chosen(); if (p && !p.builtin) onDelete(p); } }, 'Supprimer');
  sel.addEventListener('change', () => { const p = chosen(); del.disabled = !p || !!p.builtin; });
  return h('div', { class: 'section', style: { gap: '6px' } },
    h('label', { class: 'label', for: id }, label),
    h('div', { class: 'voicepick' }, sel,
      h('button', { class: 'btn small', type: 'button', onclick: () => { const p = chosen(); if (p) onLoad(p); else toast('Choisis d’abord dans la liste.'); } }, 'Charger')),
    h('div', { class: 'btns' }, saveBtn || null, del));
}
// ------------------------------------------- le choix des animateurs
// De temps en temps, un animateur choisit lui-même un titre (son coup de cœur, ou un titre amené par
// l'univers de la station). Il est vérifié sur YouTube Music, glissé après les titres verrouillés, et
// les annonces le font attendre, le lancent puis en reparlent.
// 2.45 : la part des titres choisis par un animateur se règle en pourcentage (avant : Rare, un titre sur six ou
// sept, et Souvent, un sur quatre). Un choix au plus tous les trois titres.
const PICK_OLD = { off: 0, rare: 15, souvent: 25 };
const PICK_MAX = 30;
const pickPct = () => dose(settings.hostPicks, PICK_OLD, PICK_MAX, 15);
const pickEvery = () => (pickPct() ? Math.max(3, oneIn(pickPct())) : 0);
// 2.71.1 (Luc, 14 décembre : « j'entends trop souvent coup de cœur par ci, coup de cœur par là », et ses idées :
// « musique que j'aime bien, morceau que j'ai aimé dernièrement, musique que j'ai écoutée ce matin, hier soir… ») :
// la raison d'un choix varie. Mood DJ la tire au moment du choix ; elle suit le titre (l'allusion avant, le
// lancement, le verdict). from, to : les heures où elle tient (« écouté ce matin » ne se dit pas à 9 h) ; duo :
// seulement à deux.
const PICK_REASONS = [
  { id: 'longtemps', txt: 'un titre aimé depuis longtemps, un vieux compagnon' },
  { id: 'recent', txt: 'un titre découvert ou aimé ces derniers jours' },
  { id: 'matin', txt: 'un titre écouté ce matin', from: 11, to: 24 },
  { id: 'hiersoir', txt: 'un titre écouté hier soir', from: 6, to: 20 },
  { id: 'nuit', txt: 'un titre qui a tenu compagnie tard hier soir, ou cette nuit', from: 6, to: 12 },
  { id: 'boucle', txt: 'un titre écouté en boucle en ce moment' },
  { id: 'tete', txt: 'un titre qui trotte dans la tête depuis quelques jours' },
  { id: 'retrouve', txt: 'un vieux favori retrouvé, pas écouté depuis longtemps' },
  { id: 'souvenir', txt: 'un titre attaché à un petit souvenir personnel (un lieu, une période), cohérent avec la fiche' },
  { id: 'moment', txt: 'un titre qui semble fait pour ce moment-ci (l’heure, le temps qu’il fait, ce qu’on vient d’écouter)' },
  { id: 'plaisir', txt: 'un plaisir coupable, assumé' },
  { id: 'defend', txt: 'un titre défendu d’avance, en sachant que l’autre va râler', duo: true }
];
// Une raison qui tient à cette heure-ci, et pas une des cinq dernières (gardées d'une émission à l'autre).
function pickReason(duo, hour) {
  const recent = Array.isArray(learn.pickReasons) ? learn.pickReasons : [];
  const fits = PICK_REASONS.filter((a) => (!a.duo || duo) && (a.from == null || (hour >= a.from && hour < a.to)));
  const fresh = fits.filter((a) => !recent.includes(a.id));
  const list = fresh.length ? fresh : fits;
  const a = list[Math.floor(Math.random() * list.length)];
  learn.pickReasons = recent.filter((x) => x !== a.id).concat([a.id]).slice(-5);
  saveLearn();
  return a;
}
let pickBusy = false;
async function maybePlanPick(s) {
  const every = pickEvery();
  if (!every || !hasKey || !settings.radio || !settings.claudeAnnounce || aiPower() === 'eco' || pickBusy) return;
  if (!s || s !== session || s.status !== 'playing' || !s.queue) return;
  s.picks = s.picks || { since: 0, n: 0, last: '' };
  s.picks.since++;
  if (s.picks.since < every || s.queue.some((t) => t.pick)) return;
  // 2.48.1 : radio automatique, un virage est en route : le choix attend sa fin (il tomberait au milieu).
  if (autoTurnBusy(s)) {
    const cap = s.auto.whim.cap;
    if (s.picks.heldFor !== cap) { s.picks.heldFor = cap; dlog('annonce', 'choix d’un animateur repoussé : un virage est en route', { virage: cap }); }
    return;
  }
  const duo = useGemini() && settings.duo;
  const who = duo && s.picks.last === 'A' ? 'B' : 'A';
  const S = SLOT[who];
  const name = (settings[S.name] || S.def).trim();
  const loreOn = lorePct() > 0 && (settings.stationLore || '').trim();
  const kind = loreOn && Math.random() < 0.35 ? 'lore' : 'coeur';
  const angle = kind === 'coeur' ? pickReason(duo, new Date().getHours()) : null;
  pickBusy = true;
  s.picks.since = 0;
  try {
    ensurePersonas();
    // Énergie que la courbe vise au moment où le titre choisi passera (après les titres verrouillés).
    const slot = Math.min(lockedCount(s), s.queue.length);
    const at = (s.playedSec || 0) + (s.current ? s.current.duration || 0 : 0) + sumDur(s.queue.slice(0, slot));
    const aimEnergy = Math.round(C.targetEnergy(s.sel, posFromSec(s, at)));
    const r = await withTimeout(claude('hostpick', {
      kind, angle: angle ? angle.txt : '', name, persona: stripTics(settings[S.persona] || ''), story: settings[S.story] || '',
      memories: (hostMemory[who] || []).slice(-8).map((m) => m.t),
      lore: kind === 'lore' ? { text: loreTextFree(), memories: (hostMemory.L || []).slice(-8).map((m) => m.t) } : null,
      // 2.53 : avec une description, les styles du panneau ne comptent plus ; les artistes imposés cadrent le choix.
      ambiance: plainLabel(s.sel), styles: promptUsed(s.sel) ? (s.focus && s.focus.style) || '' : styleText(s.sel), energy: aimEnergy || 3,
      focus: focusSet(s) ? { artists: s.focus.artists, open: s.focus.open } : null,
      history: pickLog.filter((x) => x.who === who && x.name === name).slice(-6).map((x) => ({ title: x.title, skipped: !!x.skipped, why: x.why || '' })),
      // 2.74.2 (journal du 15 décembre : « D.A.N.C.E. » de Justice proposé trois fois, introuvable trois fois).
      // 2.77.4 : et les titres entendus dans les 24 h, dans les émissions d'avant (Working on the Highway, le 17 décembre :
      // choix de l'une à 16 h 30, de l'autre à 19 h 20).
      avoid: (s.played || []).slice(-30).concat(s.queue).map((t) => t.artist + ' – ' + t.title).concat((s.pickMissed || []).slice(-10), focusClosed(s) ? [] : heardNames(s, 30)),
      power: aiPower(), apartOff: apartOff(s.sel), fame: fameNow(s)
    }), aiTimeout(25000));
    if (session !== s || !r) return;
    // Même rapprochement que pour le catalogue : version studio préférée, live, karaoké et remix écartés.
    const items = await call('search', r.title + ' ' + r.artist, true).catch(() => null);
    if (session !== s) return;
    const it = C.bestMatch({ artist: r.artist, title: r.title }, items || [], false);
    if (!it) {
      s.pickMissed = (s.pickMissed || []).concat([r.artist + ' – ' + r.title]).slice(-10);
      dlog('annonce', 'choix de ' + name + ' introuvable', { artiste: r.artist, titre: r.title });
      return;
    }
    const t = trackFromItem(it, { energy: r.energy || 3, flags: r.flags || '' });
    // 2.70.0 : un « Je n'aime pas » non plus (avant, un animateur pouvait le choisir).
    if (C.isBanned(bannedSet(), t.artist) || s.usedKeys.has(t.key) || s.failedKeys.has(t.key) || isDislikedTrack(t)) { dlog('annonce', 'choix de ' + name + ' écarté (liste noire, je n’aime pas ou déjà passé)', { titre: t.title }); return; }
    // 2.77.4 : un titre entendu dans les 24 h (une autre émission) : écarté, et pas reproposé.
    const hf = heardFilter(s);
    if (hf && hf(t)) {
      s.pickMissed = (s.pickMissed || []).concat([t.artist + ' – ' + t.title]).slice(-10);
      dlog('annonce', 'choix de ' + name + ' écarté : déjà entendu dans les dernières 24 heures', { titre: t.title + ' — ' + t.artist });
      return;
    }
    // 2.77.5 : ni une chanson déjà passée ou prévue dans l'émission, même par un autre artiste.
    const ss = sameSongFilter(s);
    if (ss && ss(t)) {
      s.pickMissed = (s.pickMissed || []).concat([t.artist + ' – ' + t.title]).slice(-10);
      dlog('annonce', 'choix de ' + name + ' écarté : même chanson déjà passée ou prévue', { titre: t.title + ' — ' + t.artist });
      return;
    }
    // 2.69 : un titre de musique asiatique ou des musiques du monde que rien ne demande.
    if (C.apartOut(t, s.sel, apartOk(s.sel))) { dlog('annonce', 'choix de ' + name + ' écarté : style à part non demandé', { titre: t.title + ' — ' + t.artist, style: t.style }); return; }
    // 2.53 : émission consacrée à quelques artistes : un choix hors de ce cadre est écarté.
    if (focusClosed(s) && !C.artistIn(focusSet(s), t.artist)) { dlog('annonce', 'choix de ' + name + ' écarté : hors des artistes de l’émission', { titre: t.title + ' — ' + t.artist, artistes: s.focus.artists }); return; }
    // 2.48.1 : une envie de virage a été dite pendant la recherche : ce choix-là est écarté, un autre viendra
    // juste après le virage.
    if (autoTurnBusy(s)) {
      s.picks.since = every;
      dlog('annonce', 'choix de ' + name + ' écarté : un virage est en route', { titre: t.title + ' — ' + t.artist, virage: s.auto.whim.cap });
      return;
    }
    const target = Object.assign({}, t, { id: uid(), pick: { who, name, kind, angle: angle ? angle.txt : '', why: noCoeur(r.why), title: t.title + ' de ' + t.artist, teased: false, discussed: false } });
    s.usedKeys.add(target.key);
    s.queue.splice(Math.min(lockedCount(s), s.queue.length), 0, target);
    s.picks.last = who;
    s.picks.n++;
    dlog('annonce', 'choix de ' + name, { titre: t.title + ' — ' + t.artist, sorte: kind === 'lore' ? 'univers' : 'perso, ' + angle.id, pourquoi: r.why });
    render();
  } catch (e) {
    dlog('annonce', 'choix de ' + name + ' : ' + e.message);
  } finally {
    pickBusy = false;
  }
}
// Un choix d'animateur vient de finir (écouté ou zappé) : on le note pour ses prochains choix.
function logPickOutcome(t) {
  if (!t || !t.pick || t.pick.logged) return;
  t.pick.logged = true;
  t.pick.skipped = !!t.skipped;
  // 2.74.0 : avec sa raison, pour que la suivante ne la reprenne pas.
  pickLog = pickLog.concat([{ who: t.pick.who, name: t.pick.name, title: t.pick.title || (t.title + ' de ' + t.artist), skipped: !!t.skipped, why: String(t.pick.why || '').slice(0, 200), at: Date.now() }]).slice(-40);
  store({ pickLog });
  dlog('annonce', 'choix de ' + t.pick.name + (t.skipped ? ' zappé' : ' écouté jusqu’au bout'), { titre: t.title });
}
// Ce que l'annonce doit savoir des choix des animateurs (le titre suivant, le précédent).
// Les références (refs) ne sont marquées « faites » que quand l'annonce passe vraiment (sayIt).
// stayB : un invité est au micro et c'est le second animateur qui le reçoit (2.42).
function pickPayload(s, prev, next, duo, guestTalks, soloB, stayB) {
  // Avec un invité, seuls les choix de l'animateur qui le reçoit sont évoqués : l'autre n'est pas là.
  const gone = guestTalks ? (stayB ? 'A' : 'B') : '';
  const ok = (k) => k && (soloB && !duo ? k.who === 'B' : !(k.who === gone || (k.who === 'B' && !duo)));
  // Pour l'IA, celui qui reçoit l'invité est « A ».
  const view = (k, extra) => Object.assign({ who: guestTalks && stayB ? 'A' : k.who, name: k.name, kind: k.kind, angle: k.angle || '', why: k.why }, extra || {});
  const now = next && ok(next.pick) ? view(next.pick) : null;
  // Après : le titre qu'on vient d'écouter, ou un choix passé plus tôt dont personne n'a encore reparlé.
  let afterRef = prev && ok(prev.pick) && !prev.pick.discussed ? prev.pick : null;
  if (!afterRef && s && s.pickPending && ok(s.pickPending) && !s.pickPending.discussed) afterRef = s.pickPending;
  const after = afterRef ? view(afterRef, Object.assign(afterRef === (prev && prev.pick) ? {} : { earlier: afterRef.title || '' }, { skipped: !!afterRef.skipped || !!(prev && prev.pick === afterRef && prev.skipped) })) : null;
  // 2.77.4 (Luc, 17 décembre) : plus d'allusion à un choix qui passera plus tard (« À VENIR », depuis la 2.31) : une
  // demi-phrase sans le nommer, que l'auditeur ne pouvait pas comprendre (« moi, plus tard, je reste loin des
  // autoroutes »). Le choix est raconté quand il passe.
  return { view: { hostPick: now, hostPickAfter: after }, refs: { after: afterRef } };
}
// Villes des animateurs : tirées une fois près de la ville de l'auditeur (moins de 50 km environ),
// gardées tant que l'auditeur reste dans le même pays.
let citiesBusy = false;
let citiesFail = { city: '', at: 0 };
function hostCityPair() {
  const city = (settings.weatherCity || '').trim();
  if (!city || !hasKey) return { a: '', b: '' };
  const hc = settings.hostCities;
  if (hc && hc.city === city) return { a: hc.a, b: hc.b };
  const failedLately = citiesFail.city === city && Date.now() - citiesFail.at < 6 * 3600e3;
  if (!citiesBusy && !failedLately) {
    citiesBusy = true;
    claude('hostcities', { city }).then((r) => {
      // Réponse tardive pour une ville qui a changé entre-temps : on l'ignore.
      if ((settings.weatherCity || '').trim() !== city) return;
      const same = hc && hc.country && r.country && hc.country.toLowerCase() === r.country.toLowerCase();
      settings.hostCities = same ? Object.assign({}, hc, { city }) : { city, country: r.country, a: r.a, b: r.b };
      saveSettings();
      dlog('annonce', 'villes des animateurs', settings.hostCities);
    }).catch((e) => { citiesFail = { city, at: Date.now() }; dlog('annonce', 'villes des animateurs : ' + e.message + ' (nouvel essai dans 6 h)'); }).finally(() => { citiesBusy = false; });
  }
  return hc && hc.a ? { a: hc.a, b: hc.b } : { a: '', b: '' };
}
let hostMemory = { A: [], B: [], L: [] };
// Liste des souvenirs affichée dans les Réglages (elle reste ouverte quand on en oublie un).
const memOpen = { A: false, B: false };
// 2.50 : le personnage dont la fiche est dépliée dans l'onglet Animateurs (sa clé).
let castOpen = '';
// Choix des animateurs déjà passés, et s'ils ont été écoutés jusqu'au bout ou zappés (40 derniers).
let pickLog = [];
// Consommation de l'IA du jour (estimation tenue par le service en arrière-plan).
let aiUsage = null;
// Une entrée de mémoire abîmée (sauvegarde, profil) ne doit jamais casser une annonce.
// 2.36 : 100 souvenirs par animateur (30 avant). Les aveux, les questions personnelles et le chambrage en créent
// bien plus qu'avant ; avec 30, un animateur oubliait vite ce qu'il avait dit, et pouvait se contredire.
const MEM_MAX = 100;
const cleanMemories = (list) => (Array.isArray(list) ? list.filter((m) => m && typeof m.t === 'string' && m.t.trim()).slice(-MEM_MAX) : []);
// Deux souvenirs presque identiques (« Alex chante sous la douche », « Alex chante toujours sous la douche ») :
// au moins deux mots porteurs en commun, et 80 % de ceux du plus court. Les prénoms et les petits mots ne comptent pas.
const MEM_SMALL = new Set(('les des une pas est son ses sur pour dans avec que qui elle lui aux par mais plus tres trop tout tous cette cet ces leur leurs the and his her was has not ' +
  'toujours jamais souvent parfois encore deja vraiment absolument beaucoup depuis quand comme').split(' '));
function memWords(t) {
  const names = [settings.hostName, settings.cohostName].map((x) => normSay(x).trim()).filter(Boolean);
  return new Set((normSay(t).match(/[a-z0-9]{3,}/g) || []).filter((w) => !MEM_SMALL.has(w) && !names.includes(w)));
}
function memAlike(a, b) {
  const A = memWords(a);
  const B = memWords(b);
  if (!A.size || !B.size) return false;
  let n = 0;
  for (const w of A) if (B.has(w)) n++;
  return n >= 2 && n / Math.min(A.size, B.size) >= 0.8;
}
// Souvenirs rappelés à l'IA pour une annonce : les 10 plus récents, plus 4 anciens qui tournent d'une annonce à
// l'autre. Un vieux détail ressort ainsi de temps en temps, au lieu de disparaître derrière les nouveaux.
function memFor(who, s) {
  if (aiPower() === 'eco') return [];
  const list = hostMemory[who] || [];
  const recent = list.slice(-10);
  const older = list.slice(0, -10);
  if (!older.length) return recent.map((m) => m.t);
  const v = s && s.variety ? s.variety : null;
  const turn = v ? (v.memTurn = (v.memTurn || 0) + 1) : Math.floor(Math.random() * older.length);
  const n = Math.min(4, older.length);
  const out = [];
  for (let i = 0; i < n; i++) out.push(older[(turn * n + i) % older.length]);
  return out.concat(recent).map((m) => m.t);
}
const saveMemory = debounce(() => store({ hostMemory }), 800);
// who : 'A' ou 'B' (souvenirs d'un animateur), 'L' (ce qui s'est passé dans l'univers de la station).
// 2.52 : fams, les familles de thèmes du souvenir (données par l'IA avec sa ligne « SOUVENIR ») ; à défaut, ses mots.
function rememberSelf(who, text, fams) {
  const t = String(text || '').replace(/\s+/g, ' ').trim().slice(0, 200);
  const f = (Array.isArray(fams) && fams.length ? fams : familiesOf(t)).slice(0, 3);
  if (!t || (who !== 'A' && who !== 'B' && who !== 'L')) return;
  const key = t.toLowerCase().replace(/[^a-z0-9à-ÿ]+/g, ' ').trim();
  const list = hostMemory[who] || [];
  if (list.some((m) => m.t.toLowerCase().replace(/[^a-z0-9à-ÿ]+/g, ' ').trim() === key)) return;
  // Presque le même souvenir : on garde la version la plus complète, remise parmi les récents.
  const twin = list.find((m) => memAlike(m.t, t));
  if (twin) {
    hostMemory[who] = list.filter((m) => m !== twin).concat([{ t: twin.t.length >= t.length ? twin.t : t, at: Date.now(), f: twin.t.length >= t.length && twin.f ? twin.f : f }]);
    saveMemory();
    dlog('annonce', 'souvenir déjà connu (' + who + ')', { texte: t, garde: twin.t.length >= t.length ? twin.t : t });
    return;
  }
  hostMemory[who] = list.concat([{ t, at: Date.now(), f }]).slice(-MEM_MAX);
  saveMemory();
  dlog('annonce', 'souvenir retenu (' + who + ')', { texte: t, themes: f.map(famName).join(', ') });
}
// ------------------------------------------------ univers de la station (lore)
// Un petit monde autour des animateurs : le studio, des personnages qu'on n'entend jamais, une
// légende, leur histoire commune et une intrigue en cours. Tiré au sort, puis modifiable.
const LORE_POOLS = {
  fr: {
    studio: ['un studio au dernier étage d’un vieil immeuble, avec un ascenseur en panne une semaine sur deux', 'un studio installé dans une ancienne boulangerie, où ça sent encore le pain le matin',
      'un studio au sous-sol, sans fenêtre, que tout le monde appelle « le bunker »', 'un studio au-dessus d’un bar à karaoké, qu’on entend parfois à travers le plancher',
      'une péniche amarrée sur le fleuve, qui tangue quand un bateau passe'],
    objet: ['une machine à café qui ne marche que si on la tape du plat de la main', 'un fauteuil qui grince au moindre mouvement', 'une plante verte baptisée Bernadette, qui survit à tout',
      'un vieux juke-box qui ne joue qu’un seul disque', 'une cloche qu’on fait sonner pour chaque anniversaire d’auditeur'],
    perso: ['Gégé, le technicien, qu’on n’entend jamais mais qui râle derrière la vitre', 'Madame Paule, la directrice, qui écoute tout et envoie des textos pendant l’émission',
      'Pixel, le chat du studio, qui marche sur la console', 'Nono, le stagiaire éternel, là depuis six ans', 'le livreur de pizzas du jeudi, devenu un auditeur fidèle'],
    legende: ['la grande coupure de courant de l’hiver dernier, où l’émission a continué à la lampe de poche', 'le jour où le même titre est passé trois fois de suite sans que personne ne s’en rende compte',
      'l’émission spéciale faite en pyjama', 'la fois où un auditeur a appelé pour une demande en mariage, au mauvais numéro', 'l’inondation du studio, et la console sauvée avec un parapluie'],
    histoire: ['{A} et {B} se sont rencontrés dans un karaoké, en se disputant le micro pour la même chanson', '{B} a décroché sa place après avoir envoyé à {A} une démo de vingt minutes, dont quatorze de silence',
      '{A} et {B} ont été colocataires pendant deux ans, et ne sont toujours pas d’accord sur la vaisselle', '{A} a formé {B} à ses débuts, et {B} ne rate jamais une occasion de faire mieux',
      '{A} et {B} ont perdu un pari il y a trois ans et doivent encore un dîner à toute l’équipe'],
    intrigue: ['la station prépare un déménagement, et personne ne sait encore où', 'un concours de karaoké entre animateurs aura lieu à la fin du mois',
      'la direction a promis une surprise pour l’anniversaire de la station', 'quelqu’un vole les biscuits du studio, et l’enquête piétine', 'le studio attend une nouvelle console depuis des semaines'],
    fmt: (x) => 'La station émet depuis ' + x.studio + ', avec ' + x.objet + '. On y croise ' + x.perso1 + ', et ' + x.perso2 + '. Légende de la station : ' + x.legende + '. Leur histoire : ' + x.histoire + '. En ce moment : ' + x.intrigue + '.'
  },
  en: {
    studio: ['a studio on the top floor of an old building, with a lift that breaks down every other week', 'a studio in a former bakery, where it still smells of bread in the morning',
      'a windowless basement studio that everyone calls "the bunker"', 'a studio above a karaoke bar, which can sometimes be heard through the floor', 'a houseboat moored on the river, which rocks whenever a boat goes by'],
    objet: ['a coffee machine that only works if you slap it', 'a chair that creaks at the slightest move', 'a houseplant called Bernadette, which survives everything',
      'an old jukebox that only plays one record', 'a bell rung for every listener’s birthday'],
    perso: ['Gary, the sound engineer, never heard on air but always grumbling behind the glass', 'Mrs Pauline, the station manager, who listens to everything and texts during the show',
      'Pixel, the studio cat, who walks across the mixing desk', 'Noah, the eternal intern, there for six years', 'the Thursday pizza delivery guy, now a loyal listener'],
    legende: ['the great power cut last winter, when the show went on by torchlight', 'the day the same track played three times in a row without anyone noticing',
      'the special show done in pyjamas', 'the time a listener called in to propose, on the wrong number', 'the studio flood, and the mixing desk saved with an umbrella'],
    histoire: ['{A} and {B} met at a karaoke night, fighting over the mic for the same song', '{B} got the job after sending {A} a twenty-minute demo, fourteen minutes of it silence',
      '{A} and {B} shared a flat for two years and still disagree about the washing-up', '{A} trained {B} at the start, and {B} never misses a chance to do better',
      '{A} and {B} lost a bet three years ago and still owe the whole team a dinner'],
    intrigue: ['the station is preparing to move, and nobody knows where yet', 'a karaoke contest between the hosts is coming at the end of the month',
      'the management has promised a surprise for the station’s birthday', 'someone keeps stealing the studio biscuits, and the investigation is going nowhere', 'the studio has been waiting weeks for a new mixing desk'],
    fmt: (x) => 'The station broadcasts from ' + x.studio + ', with ' + x.objet + '. Regulars include ' + x.perso1 + ', and ' + x.perso2 + '. Station legend: ' + x.legende + '. Their story: ' + x.histoire + '. Right now: ' + x.intrigue + '.'
  }
};
function makeLore() {
  const P = LORE_POOLS[uiIsEnglish() ? 'en' : 'fr'];
  const persos = P.perso.slice().sort(() => Math.random() - 0.5);
  // Les prénoms restent {A} et {B} : ils suivent les animateurs (renommés, inversés, rechargés).
  return P.fmt({ studio: pick(P.studio), objet: pick(P.objet), perso1: persos[0], perso2: persos[1], legende: pick(P.legende), histoire: pick(P.histoire), intrigue: pick(P.intrigue) });
}
const loreNames = (t) => String(t || '').replace(/\{A\}/g, (settings.hostName || 'Alex').trim() || 'Alex').replace(/\{B\}/g, (settings.cohostName || 'Sam').trim() || 'Sam');
function ensureLore() {
  if (!settings.stationLore) { settings.stationLore = makeLore(); saveSettings(); }
}
// 2.45 : le dosage de l'univers est la part des interventions qui y font allusion, en pourcentage (avant : Discret
// 15 %, Régulier 30 %, Très présent 50 % ; ces anciens crans sont toujours compris, les équipes fournies s'en servent).
const LORE_OLD = { off: 0, discret: 15, regulier: 30, fort: 50 };
const LORE_MAX = 60;
// À partir de cette part, les allusions passent aussi par-dessus les intros de titres (l'ancien « Très présent »).
const LORE_OVER = 50;
const lorePct = () => dose(settings.loreLevel, LORE_OLD, LORE_MAX, 15);
// Une référence à l'univers pour cette intervention ? Tirée au sort selon le dosage, jamais deux fois de
// suite, plus souvent à l'ouverture, et par-dessus une intro seulement en « Très présent ».
// chat : un moment de bavardage puise volontiers dans l'univers (le studio, ses objets, ses personnages) ;
// chat === 'focus' : des nouvelles de la station, l'univers est le sujet même du bavardage.
function lorePayload(s, kind, chat) {
  const pct = lorePct();
  if (!pct || aiPower() === 'eco') return null;
  const v = s && s.variety ? s.variety : {};
  let chance = pct / 100;
  if (kind === 'intro' || kind === 'outro') chance = Math.min(1, chance * 2);
  if (kind === 'talkover' && pct < LORE_OVER) chance = 0;
  if (chat) chance = Math.max(chance, 0.6);
  // « focus » : le bavardage porte sur la vie de la station, l'univers en est le sujet.
  let go = chat === 'focus' || (!v.loreLast && Math.random() < chance);
  // 2.52 : un seul élément de l'univers, tiré par Mood DJ (loreDraw, mdj-themes.js) : pas encore utilisé dans
  // l'émission, et dont les familles de thèmes ne sont pas au repos. S'il n'y en a aucun, pas d'allusion cette fois.
  ensureLore();
  const el = go ? loreDraw(s, chat === 'focus') : null;
  if (go && !el) dlog('themes', 'pas d’allusion à l’univers : ses éléments sont au repos');
  go = !!el;
  v.loreLast = go;
  if (!go) return null;
  // 2.52.1 : les événements de l'univers qui parlent d'un motif épuisé dans l'émission ne sont plus renvoyés (le sifflet,
  // la pendule du camion…) : c'est par eux que les objets inventés revenaient.
  const mots = motifsUsed(s);
  return { text: loreWithCast() + castKnownLine(), memories: (hostMemory.L || []).map((m) => m.t).filter((t) => motifFree(t, mots)).slice(-10), focus: chat === 'focus', pick: el.text, fams: el.fams, key: el.key, advance: el.advance };
}
const aiPower = () => (settings.aiPower === 'eco' || settings.aiPower === 'max' ? settings.aiPower : 'normal');
// Délai laissé à l'IA : la pleine puissance réfléchit plus longtemps (l'annonce est préparée à l'avance).
const slowModel = () => aiPower() !== 'eco' && (settings.textEngine === 'gemini' ? settings.geminiTextModel === 'gemini-4-argon' : /opus/.test(settings.model || ''));
const aiTimeout = (ms) => (aiPower() === 'max' || slowModel() ? Math.max(ms, 45000) : ms);
// Ce que l'IA reçoit sur les animateurs. guestTalks : l'invité remplace B, sans sa fiche.
// team : émission à deux sans invité au micro. Les deux fiches et la relation partent alors toujours, même quand un
// seul animateur parle : la partie fixe des consignes est la même pour toutes les annonces de l'émission.
// stayB : l'invité est reçu par le second animateur (2.42). C'est sa fiche qui part, à la place « A ».
function personaPayload(duo, guestTalks, s, team, stayB) {
  ensurePersonas();
  const mem = (who) => memFor(who, s);
  // 2.52.1 : un sujet laissé en suspens qui parle d'un motif épuisé est abandonné.
  const thread0 = s && s.variety && s.variety.thread ? s.variety.thread : '';
  const thread = thread0 && motifFree(thread0, motifsUsed(s)) ? thread0 : '';
  const cities = hostCityPair();
  if (guestTalks && stayB) {
    return { a: stripTics(settings.cohostPersona), memA: mem('B'), cityA: cities.b, storyA: settings.cohostLore || '', b: '', memB: [], cityB: '', storyB: '', relation: '', thread: duo ? thread : '' };
  }
  const withB = (duo && !guestTalks) || !!team;
  return { a: stripTics(settings.hostPersona), memA: mem('A'), cityA: cities.a, storyA: settings.hostLore || '', b: withB ? stripTics(settings.cohostPersona) : '', memB: withB ? mem('B') : [], cityB: withB ? cities.b : '',
    storyB: withB ? settings.cohostLore || '' : '',
    relation: withB ? settings.duoRelation || '' : '', thread: duo ? thread : '' };
}

// ------------------------------------------------ dosage des fiches (2.35)
// Chaque annonce est écrite par un appel indépendant : l'IA ne peut pas tenir seule « une fois par heure »
// ou « un running gag par émission », et elle applique donc toute la fiche à chaque fois. C'est Mood DJ
// qui tient le compte : à chaque intervention, il dit quelle expression fétiche est permise (ou aucune),
// lesquelles sont au repos, quel détail personnel peut affleurer (un seul, ou aucun), si le running gag de
// l'émission se place, et de quelle humeur sont les animateurs ce jour-là.
const normSay = (t) => ' ' + String(t || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, ' ').trim() + ' ';
// Le contenu des guillemets est masqué (même longueur) : les découpes ne tombent jamais dedans.
// Guillemets français « … », anglais “ … ” ou droits " … " : une fiche peut être écrite dans n'importe quelle langue.
const maskQuotes = (t) => String(t || '').replace(/«[^«»]*»|“[^“”]*”|"[^"]*"/g, (m) => m[0] + '·'.repeat(m.length - 2) + m[m.length - 1]);
// Expressions entre guillemets d'une fiche. offer : celles de la rubrique « Tics » (proposables de temps en
// temps) ; les autres sont seulement surveillées. rare : marquées « rare » ou « une fois par… ».
function fileSayings(text, who) {
  const src = String(text || '');
  const masked = maskQuotes(src);
  const labels = [];
  const reL = /(?:^|[.!?»”"\n]\s+)([A-ZÀ-Ý][^.:;!?«»“”"\n]{0,60}?)\s*:/g;
  let m;
  while ((m = reL.exec(masked))) labels.push({ at: m.index, name: m[1] });
  const out = [];
  const reQ = /«\s*([^«»]{2,70}?)\s*»|“\s*([^“”]{2,70}?)\s*”|"\s*([^"]{2,70}?)\s*"/g;
  while ((m = reQ.exec(src))) {
    m[1] = m[1] || m[2] || m[3] || '';
    const key = normSay(m[1]).trim();
    if (key.length < 3) continue;
    const lab = labels.filter((l) => l.at < m.index).pop();
    const from = Math.max(masked.lastIndexOf(';', m.index), lab ? lab.at : 0, 0);
    const to = masked.indexOf(';', m.index);
    const clause = masked.slice(from, to < 0 ? Math.min(masked.length, m.index + m[0].length + 60) : to);
    // 2.74.2 : son usage d'après la fiche (« « Oki-doki » pour valider et enchaîner »), dit à l'IA quand il est permis.
    const use = src.slice(from, to < 0 ? Math.min(src.length, m.index + m[0].length + 60) : to).replace(/^[\s;.!?»”"]+/, '').replace(TIC_HEAD, '').trim().slice(0, 160);
    out.push({ who, text: m[1].trim(), key, offer: !!(lab && TIC_LABEL.test(lab.name)), rare: /\brare|une fois par|\bonce (?:an?|per|every)\b/i.test(clause), use });
  }
  return out;
}
const TIC_LABEL = /^(tics?|catchphrases?|expressions?)\b/i;
const TIC_HEAD = /^(tics?|catchphrases?|expressions?)\b[^:«“"]*:\s*/i;
// 2.74.2 (journaux de Luc des 12 et 14 décembre : dix « Oki-doki » à l'antenne, dont six le 14 sans permission ; la fiche
// disait « pour valider et enchaîner », et l'IA le ressortait à chaque titre lancé) : la fiche envoyée à l'IA perd sa
// rubrique « Tics ». Mood DJ dit à chaque intervention lequel est permis, avec son usage (dosage des fiches). La fiche
// ainsi coupée ne change pas d'une intervention à l'autre : la partie fixe des consignes reste en cache.
function stripTics(text) {
  const src = String(text || '');
  const masked = maskQuotes(src);
  const reL = /(?:^|[.!?»”"\n]\s+)([A-ZÀ-Ý][^.:;!?«»“”"\n]{0,60}?)\s*:/g;
  const cuts = [];
  let m;
  while ((m = reL.exec(masked))) {
    if (!TIC_LABEL.test(m[1])) continue;
    const from = masked.indexOf(m[1], m.index);
    // Fin de la rubrique : la fin de sa phrase (une autre expression entre guillemets la prolonge), ou une nouvelle
    // ligne qui commence par une majuscule.
    const end = /[.!?…][»”"]?(?=\s+[A-ZÀ-Ý]|\s*$)|\n(?=[ \t]*[A-ZÀ-Ý])/g;
    end.lastIndex = reL.lastIndex;
    const e = end.exec(masked);
    const to = e ? e.index + e[0].length : masked.length;
    // Rien entre guillemets : ce n'est pas une liste de tics.
    if (!/[«“"]/.test(masked.slice(from, to))) continue;
    cuts.push([from, to]);
    reL.lastIndex = to;
  }
  let out = src;
  for (const [a, b] of cuts.reverse()) out = out.slice(0, a) + out.slice(b);
  return cuts.length ? out.replace(/[ \t]{2,}/g, ' ').replace(/ +\n/g, '\n').trim() : src;
}
// Un tic que Mood DJ n'a pas permis, venu quand même en tête de phrase (« Oki-doki, alors on embarque. ») : coupé sur
// l'ordinateur, sans réécriture par l'IA. Seulement en tête de phrase et suivi d'autre chose : au milieu d'une phrase,
// le retirer la casserait. Une expression en deux phrases compte aussi par sa première (« C'est cadeau. »).
function ticPattern(t) {
  const forms = [String(t || '').trim()];
  const first = forms[0].match(/^(.+?[.!?…])\s+\S/);
  if (first && first[1].split(/\s+/).length >= 2) forms.push(first[1]);
  return forms.map((f) => f.replace(/[.!?…]+$/, '').split(/[\s\-’']+/).map((w) => w.replace(/[.,!?…;:]+$/, '')).filter(Boolean).map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join("[\\s\\-’',.]*")).filter(Boolean);
}
function cutTics(text, focus) {
  if (!focus || focus.hasSayings === false) return { text, cut: [] };
  const allowed = focus.tic ? normSay(focus.tic.text).trim() : '';
  // Une expression que la fiche garde ailleurs que dans ses tics (« Pas mal. », sa réaction à un morceau qu'il adore)
  // reste permise : l'IA la voit encore.
  const kept = normSay([settings.hostPersona, settings.cohostPersona, settings.duoRelation].map(stripTics).join(' | '));
  const cut = [];
  let out = String(text || '');
  for (const x of sayingsOf().filter((y) => y.offer && y.key !== allowed && !kept.includes(' ' + y.key + ' '))) {
    for (const pat of ticPattern(x.text)) {
      // Début de ligne (« B: », « >> », un ton entre accolades) ou fin d'une phrase, puis le tic, sa ponctuation, et la suite.
      const re = new RegExp("(^|\\n|[.!?…]\\s+)((?:[A-Z]: ?)?(?:>> ?)?(?:\\{[^}]*\\} ?)?)" + pat + "[\\s,.!…]*[,.!…]\\s+(?=[\\p{L}«\"])(\\p{L}?)", 'giu');
      out = out.replace(re, (all, pre, head, l) => { cut.push(x.text); return pre + head + (l ? l.toUpperCase() : ''); });
    }
  }
  return { text: out, cut: [...new Set(cut)] };
}
function sayingsOf() {
  const by = new Map();
  for (const x of fileSayings(settings.hostPersona, 'A').concat(fileSayings(settings.cohostPersona, 'B'), fileSayings(settings.duoRelation, 'D'))) {
    const o = by.get(x.key);
    if (!o) by.set(x.key, x);
    else { o.rare = o.rare || x.rare; o.offer = o.offer || x.offer; }
  }
  return [...by.values()];
}
// Détails d'une fiche qui peuvent affleurer un par un (goût, manie, bout de vie…). L'identité du début d'une
// longue fiche, les tics et la façon de réagir n'en font pas partie : ils tiennent au ton, pas au sujet.
function fileFacets(text, who) {
  const src = String(text || '').replace(/\s+/g, ' ').trim();
  const masked = maskQuotes(src);
  const cuts = [0];
  const re = /[.!?…][»”"]?\s+(?=[A-ZÀ-Ý«“"])/g;
  let m;
  while ((m = re.exec(masked))) cuts.push(m.index + m[0].length);
  cuts.push(src.length);
  const segs = [];
  for (let i = 0; i + 1 < cuts.length; i++) segs.push(src.slice(cuts[i], cuts[i + 1]).trim());
  return segs.slice(segs.length > 8 ? 1 : 0)
    .filter((x) => x.length >= 28 && x.length <= 420 && !/^(tics?|catchphrases?|expressions?|r[ée]actions?|dans le duo|in the duo)\b/i.test(x))
    .map((x) => ({ who, text: x }));
}
// Rubriques de la relation du duo (2.70.4, pour toutes les équipes, celles des auditeurs comprises : avant, seul le
// titre « Running gags » était reconnu). Le titre peut être en gras ou après un tiret ; sous un titre sans rien après
// les deux-points, une liste (un tiret ou un numéro par ligne).
const GAG_HEAD = /^[\s\-–—•*#>_]*(?:running[- ]?gags?|running[- ]?jokes?|recurring[- ]?jokes?|inside[- ]?jokes?|private[- ]?jokes?|blagues?\s+(?:r[ée]currentes?|entre eux|maison|privées)|leurs blagues|gags?(?:\s+r[ée]currents?)?)\b/i;
const TEASE_HEAD = /^[\s\-–—•*#>_]*(?:qui taquine|taquineries?|leurs taquineries|leurs piques|who teases|teasing)\b/i;
const LIST_ITEM = /^\s*(?:[-–—•*]|\d+[.)])\s+/;
function headedBlocks(text, head) {
  const lines = String(text || '').split('\n');
  const blocks = [];
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].replace(/\*\*|__/g, '');
    if (!head.test(line)) continue;
    const c = line.indexOf(':');
    const inline = c < 0 ? '' : line.slice(c + 1).trim();
    const items = [];
    // La liste n'est lue que sous un titre seul : sinon, les lignes à tiret qui suivent sont d'autres rubriques.
    let j = i + 1;
    if (!inline) for (; j < lines.length && LIST_ITEM.test(lines[j]); j++) items.push(lines[j].replace(LIST_ITEM, '').replace(/\*\*|__/g, '').trim());
    if (inline || items.length) blocks.push({ inline, items });
    i = j - 1;
  }
  return blocks;
}
// Coupe aux points-virgules, hors parenthèses et guillemets.
function splitGags(text) {
  const out = [];
  let depth = 0;
  let quote = 0;
  let cur = '';
  for (const ch of String(text || '')) {
    if (ch === '(') depth++;
    else if (ch === ')') depth = Math.max(0, depth - 1);
    else if (ch === '«' || ch === '“') quote++;
    else if (ch === '»' || ch === '”') quote = Math.max(0, quote - 1);
    if (ch === ';' && !depth && !quote) { out.push(cur); cur = ''; } else cur += ch;
  }
  out.push(cur);
  return out;
}
// Running gags de la relation du duo : la rubrique « Running gags… : a ; b ; c » (ou sa liste).
function fileGags(relation) {
  const b = headedBlocks(relation, GAG_HEAD)[0];
  if (!b) return [];
  return splitGags(b.inline).concat(b.items)
    .map((x) => x.trim().replace(/\.$/, '')).filter((x) => x.length > 8).slice(0, 8);
}
// Humeur du jour de chaque animateur : tirée une fois par émission, elle fait varier les émissions entre elles.
const DAY_MOODS = ['en pleine forme, envie de parler', 'd’humeur taquine', 'd’humeur rêveuse, un peu dans la lune', 'petite fatigue assumée, économie de mots', 'd’humeur nostalgique',
  'de très bonne humeur, rit pour un rien', 'd’humeur posée, tout en douceur', 'd’humeur curieuse, pose des questions', 'un rien grognon, mais avec le sourire',
  'd’humeur joueuse, cherche la petite bête', 'tout à son affaire, très à l’écoute des morceaux', 'd’humeur généreuse, compliments faciles'];
// Ce qui reste d'une émission à l'autre : le dernier running gag placé, les derniers sujets de bavardage et de discussion.
// topics : par type de discussion musicale, les derniers sujets imposés.
// 2.78.0 (journal de Luc du 29 décembre : la même blague sur le saut dans le vide dans trois émissions sur quatre) : gags et
// facets, quand chaque gag et chaque détail de fiche a été placé ; ils se reposent plusieurs jours, d'une émission à l'autre.
// 2.78.1 : entree, la dernière ouverture où un animateur arrivait au micro en parlant.
let airLog = { gag: '', chat: [], topics: {}, gags: [], facets: [], entree: 0 };
const GAG_REST = 4 * 86400000;
const FACET_REST = 4 * 86400000;
const airRested = (list, text, rest, now) => !(list || []).some((x) => x.t === text && now - x.at < rest);
const airUsed = (list, text, rest, now, keep) => (list || []).filter((x) => x.t !== text && now - x.at < rest).concat([{ t: text, at: now }]).slice(-keep);
function cleanAirLog(x) {
  const strings = (l, n) => (Array.isArray(l) ? l.filter((t) => typeof t === 'string').slice(-n) : []);
  const topics = {};
  if (x && x.topics && typeof x.topics === 'object') for (const k of Object.keys(x.topics).slice(0, 40)) topics[k] = strings(x.topics[k], 60);
  const dated = (l, n) => (Array.isArray(l) ? l : []).filter((y) => y && typeof y.t === 'string' && typeof y.at === 'number').map((y) => ({ t: y.t.slice(0, 420), at: y.at })).slice(-n);
  return { gag: x && typeof x.gag === 'string' ? x.gag : '', chat: strings(x && x.chat, 100), topics, gags: dated(x && x.gags, 20), facets: dated(x && x.facets, 80),
    entree: x && typeof x.entree === 'number' ? x.entree : 0 };
}
const SAY_REST = 25 * 60e3;
const SAY_REST_RARE = 60 * 60e3;
// Ce que cette intervention a le droit de montrer des fiches. speakers : ceux qui parlent ('A', 'B' ou les deux).
function ficheFocus(s, kind, speakers, atMs) {
  if (!s || !s.variety) return null;
  const v = s.variety;
  const now = atMs || Date.now();
  const duo = speakers.length > 1;
  const on = (w) => speakers.includes(w) || (w === 'D' && duo);
  v.said = v.said || {};
  v.n = (v.n || 0) + 1;
  if (!v.mood) { const a = pick(DAY_MOODS); v.mood = { A: a, B: pick(DAY_MOODS.filter((x) => x !== a)) }; }
  const all = sayingsOf().filter((x) => on(x.who));
  const resting = (x) => v.said[x.key] && now - v.said[x.key] < (x.rare ? SAY_REST_RARE : SAY_REST);
  const restSay = all.filter(resting).sort((a, b) => v.said[b.key] - v.said[a.key]).slice(0, 8);
  // Une expression fétiche de temps en temps seulement, jamais deux interventions de suite.
  let tic = null;
  const free = all.filter((x) => x.offer && !resting(x));
  if (free.length && !v.ticLast && Math.random() < (kind === 'talkover' ? 0.25 : 0.4)) {
    const w = (x) => (x.rare ? 0.35 : 1) * (v.said[x.key] ? 0.5 : 1);
    let r = Math.random() * free.reduce((n, x) => n + w(x), 0);
    tic = free.find((x) => (r -= w(x)) <= 0) || free[free.length - 1];
    // Proposée = comptée comme dite. Dans une autre langue que celle de la fiche, l'expression est traduite à
    // l'antenne (« Oki-doki » devient « Okey-dokey ») et noteSayings ne la reconnaîtrait pas dans le texte.
    v.said[tic.key] = now;
  }
  v.ticLast = !!tic;
  // Un seul détail personnel, pas à chaque fois, et jamais le même deux fois de suite dans l'émission.
  let facet = null;
  const slot = { A: 'hostPersona', B: 'cohostPersona' };
  // Le détail vient de la fiche ou des souvenirs (tous, pas seulement les derniers) : une chance sur deux chacun,
  // sinon cent souvenirs noieraient les quelques détails de la fiche.
  let fromFile = [];
  let fromMem = [];
  for (const w of speakers) {
    fromFile = fromFile.concat(fileFacets(settings[slot[w]], w));
    if (aiPower() !== 'eco') fromMem = fromMem.concat((hostMemory[w] || []).map((m) => ({ who: w, text: m.t, f: m.f })));
  }
  // 2.52 : un détail dont la famille de thèmes est au repos (le mug de thé après un café) ne peut pas affleurer.
  const rest = themeResting(s, now);
  // 2.52.1 : ni un détail qui parle d'un motif épuisé dans l'émission.
  const mots = motifsUsed(s, now);
  const awake = (x) => !themeHits(facetFams(x), rest).length && motifFree(x.text, mots);
  const fileN = fromFile.length + fromMem.length;
  fromFile = fromFile.filter(awake);
  fromMem = fromMem.filter(awake);
  const seen = v.facets || [];
  // Pas encore dit dans l'émission, ni ces derniers jours ; à défaut, seulement pas dans l'émission.
  const freshOf = (list) => { const l = list.filter((x) => !seen.includes(x.text)); const r = l.filter((x) => airRested(airLog.facets, x.text, FACET_REST, now)); return r.length ? r : l; };
  let pool = fromFile.concat(fromMem);
  if (fromFile.length && fromMem.length) {
    const first = Math.random() < 0.5 ? fromFile : fromMem;
    pool = freshOf(first).length ? first : first === fromFile ? fromMem : fromFile;
  }
  if (pool.length && Math.random() < (kind === 'interlude' ? 0.55 : kind === 'intro' ? 0.35 : 0.3)) {
    const fresh = freshOf(pool);
    facet = pick(fresh.length ? fresh : pool);
    v.facets = seen.concat([facet.text]).slice(-Math.max(1, Math.min(30, fromFile.length + fromMem.length - 1)));
    if (!s.demo) { airLog.facets = airUsed(airLog.facets, facet.text, FACET_REST, now, 80); store({ airLog }); }
    facet = { who: facet.who, text: facet.text, f: facetFams(facet) };
  }
  // Running gag : un seul par émission, différent de celui de l'émission précédente, placé une seule fois.
  const gags = duo && speakers.includes('B') ? fileGags(settings.duoRelation) : [];
  let gag = null;
  if (gags.length) {
    if (v.gagAt === undefined) {
      // Tous au repos : pas de running gag dans cette émission.
      const others = gags.filter((g) => g !== airLog.gag && airRested(airLog.gags, g, GAG_REST, now));
      v.gag = others.length ? pick(others) : '';
      v.gagAt = 2 + Math.floor(Math.random() * 5);
    }
    // 2.52 : le running gag attend que sa famille de thèmes ne soit plus au repos (le compteur de cafés, pas juste
    // après une conversation sur le café). S'il n'a jamais sa place, il n'est pas placé de l'émission.
    if (v.gag && !v.gagDone && (v.n >= v.gagAt + 3 || (v.n >= v.gagAt && kind !== 'talkover')) && !themeHits(familiesOf(v.gag), rest).length && motifFree(v.gag, mots)) {
      gag = v.gag;
      v.gagDone = true;
      airLog.gag = gag;
      airLog.gags = airUsed(airLog.gags, gag, GAG_REST, now, 20);
      store({ airLog });
    }
  }
  // Humeur du jour (2.43.1) : envoyée à chaque intervention, elle ressortait dans presque toutes (journal du 28/11 :
  // « rêveuse, un peu dans la lune » dans 10 interventions sur 11, « je flotte », « dans les nuages », « redescendre
  // de la lune »). Comme pour les expressions, c'est Mood DJ qui dose : à l'intro, puis une fois sur trois environ,
  // jamais deux interventions de suite.
  const moodOn = kind === 'intro' || (!v.moodLast && Math.random() < 0.4);
  v.moodLast = moodOn;
  // hasSayings, hasFacets : la fiche a-t-elle été comprise ? Une fiche sans guillemets, sans phrases découpables ou
  // écrite dans un autre alphabet n'est pas dosée : l'IA la suit comme avant, sans rien lui interdire.
  return { tic: tic ? { who: tic.who, text: tic.text, use: tic.use || '' } : null, rest: restSay.map((x) => x.text), facet, gag, gagFams: gag ? familiesOf(gag) : [], hasGags: gags.length > 0, hasSayings: all.length > 0, hasFacets: fileN > 0,
    mood: { A: moodOn && speakers.includes('A') ? v.mood.A : '', B: moodOn && speakers.includes('B') ? v.mood.B : '' } };
}
// Après l'écriture : quelles expressions des fiches ont été dites (elles passent « au repos »).
function noteSayings(s, plain, atMs) {
  if (!s || !s.variety) return [];
  const v = s.variety;
  v.said = v.said || {};
  const txt = normSay(plain);
  // 2.74.2 (journal du 15 décembre : « C'est cadeau. » passé sans être compté) : une expression en deux phrases est
  // entendue aussi par sa première.
  const short = (x) => { const f = String(x.text || '').match(/^(.+?[.!?…])\s+\S/); return f && f[1].trim().split(/\s+/).length >= 2 ? normSay(f[1]).trim() : ''; };
  const hit = sayingsOf().filter((x) => txt.includes(' ' + x.key + ' ') || (short(x) && txt.includes(' ' + short(x) + ' ')));
  for (const x of hit) v.said[x.key] = atMs || Date.now();
  return hit.map((x) => x.text);
}
