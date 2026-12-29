// Mood DJ — panneau et moteur DJ (monde isolé de l’extension) : animateur radio : rythme, programme des 3 titres, jeux, phrases toutes faites, variété, grille d’émissions, dédicaces.
// Les fichiers mdj-*.js puis content.js sont chargés dans l’ordre du manifest et partagent la même portée :
// une fonction d’un fichier peut appeler celle d’un autre, mais le code exécuté au chargement ne doit
// utiliser que ce qui est défini dans les fichiers précédents (vérifié par tests/split.test.js).
'use strict';

// ===================================================== animateur radio
const HOST_STYLE_LABELS = [['chaleureux', 'Chaleureux'], ['decale', 'Décalé'], ['nuit', 'Voix de nuit'], ['pro', 'Pro FM'],
  ['generaliste', 'Radio généraliste'], ['sport', 'Commentateur sportif'], ['tele', 'Présentateur télé'],
  ['rock', 'Rock\'n\'roll'], ['erudit', 'Mélomane érudit'], ['morning', 'Matinale survoltée'], ['conteur', 'Conteur nostalgique'],
  ['pince', 'Pince-sans-rire'], ['zen', 'Zen']];
// Interludes : la part des titres précédés d'une vraie pause, en pourcentage (2.45). Avant : trois crans, Jamais,
// Parfois (un titre sur quatre) et Souvent (un sur deux) ; ces anciennes valeurs sont toujours comprises.
const IL_OLD = { off: 0, parfois: 25, souvent: 50 };
const IL_MAX = 50;
// Lit un dosage : un ancien cran (table), ou un nombre borné ; def si rien n'est réglé.
function dose(v, old, max, def) {
  if (typeof v === 'string' && old[v] !== undefined) return old[v];
  const n = Number(v);
  return v !== null && v !== undefined && v !== '' && Number.isFinite(n) ? Math.max(0, Math.min(max, Math.round(n))) : def;
}
const ilPct = () => dose(settings.interludes, IL_OLD, IL_MAX, 25);
// « Un titre sur N », pour dire une part à l'écran.
const oneIn = (p) => (p > 0 ? Math.max(1, Math.round(100 / p)) : 0);

// Voix Gemini (nom, genre, caractère, hauteur). 2.68 : la hauteur vient des repères d'AI Studio (lower, lower middle,
// middle, higher pitch) ; elle sert à donner aux invités une voix qu'on ne confond pas avec celle d'un animateur.
const GEMINI_VOICES = [
  ['Achird', 'homme', 'amicale', 'moyenne-basse'], ['Puck', 'homme', 'enjouée', 'moyenne'], ['Sadachbia', 'homme', 'vive', 'basse'], ['Fenrir', 'homme', 'enthousiaste', 'moyenne-basse'],
  ['Algieba', 'homme', 'douce', 'basse'], ['Enceladus', 'homme', 'soufflée', 'basse'], ['Charon', 'homme', 'informative', 'basse'], ['Orus', 'homme', 'ferme', 'moyenne-basse'],
  ['Iapetus', 'homme', 'claire', 'moyenne-basse'], ['Umbriel', 'homme', 'décontractée', 'moyenne-basse'], ['Algenib', 'homme', 'rocailleuse', 'basse'], ['Rasalgethi', 'homme', 'informative', 'moyenne'],
  ['Alnilam', 'homme', 'ferme', 'moyenne-basse'], ['Schedar', 'homme', 'posée', 'moyenne-basse'], ['Zubenelgenubi', 'homme', 'décontractée', 'moyenne-basse'], ['Sadaltager', 'homme', 'savante', 'moyenne'],
  ['Sulafat', 'femme', 'chaleureuse', 'moyenne'], ['Laomedeia', 'femme', 'enjouée', 'haute'], ['Zephyr', 'femme', 'lumineuse', 'haute'], ['Autonoe', 'femme', 'lumineuse', 'moyenne'],
  ['Despina', 'femme', 'douce', 'moyenne'], ['Achernar', 'femme', 'tendre', 'haute'], ['Aoede', 'femme', 'légère', 'moyenne'], ['Callirrhoe', 'femme', 'décontractée', 'moyenne'],
  ['Kore', 'femme', 'ferme', 'moyenne'], ['Leda', 'femme', 'jeune', 'haute'], ['Erinome', 'femme', 'claire', 'moyenne'], ['Vindemiatrix', 'femme', 'douce', 'moyenne'],
  ['Pulcherrima', 'femme', 'directe', 'moyenne'], ['Gacrux', 'femme', 'mûre', 'moyenne']
];
// La hauteur, du plus grave au plus aigu, et ce qu'on en dit dans un menu de voix.
const VOICE_PITCHES = ['basse', 'moyenne-basse', 'moyenne', 'haute'];
const PITCH_LABELS = { basse: 'grave', 'moyenne-basse': 'assez grave', moyenne: 'médium', haute: 'aiguë' };
const PITCH_LABELS_EN = { basse: 'low', 'moyenne-basse': 'lower-middle', moyenne: 'middle', haute: 'high' };
// Le tempérament d'une voix (2.68), d'après son caractère : calme, vive, nette, ou avec du grain. Deux voix du même
// genre, de la même hauteur et du même tempérament se confondent à l'oreille (Umbriel et Schedar, Sulafat et Aoede).
const VOICE_MOODS = {
  amicale: 'calme', chaleureuse: 'calme', 'décontractée': 'calme', douce: 'calme', 'soufflée': 'calme', 'posée': 'calme', tendre: 'calme', 'légère': 'calme',
  'enjouée': 'vive', vive: 'vive', enthousiaste: 'vive', jeune: 'vive', lumineuse: 'vive',
  informative: 'nette', ferme: 'nette', claire: 'nette', directe: 'nette', savante: 'nette',
  rocailleuse: 'grain', 'mûre': 'grain'
};
const geminiVoiceRow = (name) => GEMINI_VOICES.find((v) => v[0] === name) || null;
const voicePitch = (name) => { const v = geminiVoiceRow(name); return v ? VOICE_PITCHES.indexOf(v[3]) : -1; };
const voiceMood = (name) => { const v = geminiVoiceRow(name); return v ? VOICE_MOODS[v[2]] || '' : ''; };
// Deux voix qu'on confond : même genre, même hauteur, même tempérament (une voix n'est pas « proche » d'elle-même :
// la voix identique est écartée à part).
function voicesClose(a, b) {
  const x = geminiVoiceRow(a);
  const y = geminiVoiceRow(b);
  return !!(x && y && x[0] !== y[0] && x[1] === y[1] && x[3] === y[3] && VOICE_MOODS[x[2]] === VOICE_MOODS[y[2]]);
}
// La hauteur dite dans un menu de voix (« assez grave »), en anglais dans l'interface anglaise.
const pitchLabel = (p) => (uiIsEnglish() ? PITCH_LABELS_EN[p] : PITCH_LABELS[p]) || '';
// Le caractère d'une voix, en anglais dans l'interface (un mot seul n'est pas traduit par morceaux).
const GEMINI_TRAITS_EN = { amicale: 'friendly', 'enjouée': 'playful', vive: 'lively', enthousiaste: 'enthusiastic', douce: 'soft', 'soufflée': 'breathy', informative: 'informative',
  ferme: 'firm', claire: 'clear', 'décontractée': 'relaxed', rocailleuse: 'gravelly', 'posée': 'composed', savante: 'knowledgeable', chaleureuse: 'warm', lumineuse: 'bright',
  tendre: 'tender', 'légère': 'light', jeune: 'youthful', directe: 'direct', 'mûre': 'mature' };
const geminiTrait = (t) => (uiIsEnglish() && GEMINI_TRAITS_EN[t]) || t;
const GEMINI_DEFAULTS = {
  chaleureux: { homme: 'Achird', femme: 'Sulafat' },
  decale: { homme: 'Puck', femme: 'Laomedeia' },
  nuit: { homme: 'Algieba', femme: 'Despina' },
  pro: { homme: 'Sadachbia', femme: 'Zephyr' },
  generaliste: { homme: 'Iapetus', femme: 'Aoede' },
  sport: { homme: 'Alnilam', femme: 'Autonoe' },
  tele: { homme: 'Rasalgethi', femme: 'Erinome' },
  rock: { homme: 'Algenib', femme: 'Kore' },
  erudit: { homme: 'Sadaltager', femme: 'Gacrux' },
  morning: { homme: 'Fenrir', femme: 'Leda' },
  conteur: { homme: 'Schedar', femme: 'Achernar' },
  pince: { homme: 'Umbriel', femme: 'Pulcherrima' },
  zen: { homme: 'Enceladus', femme: 'Vindemiatrix' }
};
const GEMINI_STYLES = {
  chaleureux: 'warm, friendly French radio host, smiling, relaxed pace',
  decale: 'playful, witty French radio host, light humor, lively and bouncy',
  nuit: 'late-night French radio host, calm, intimate, slow and smooth',
  pro: 'energetic professional French FM radio host, punchy, clear and confident',
  generaliste: 'versatile French public radio host, clear, curious and warm, natural mid pace',
  sport: 'excited French sports commentator calling a live match, fast, rising intensity, bursts of enthusiasm',
  tele: 'big-smile French TV game show presenter, emphatic, theatrical suspense, addressing a studio audience',
  rock: 'raw passionate French rock radio host, gritty, confident, a bit rebellious',
  erudit: 'cultured French music connoisseur, precise, thoughtful, measured pace',
  morning: 'hyper-energetic French morning show host, very fast, bouncy, big enthusiasm',
  conteur: 'nostalgic French storyteller, tender, dreamy, slow and evocative',
  pince: 'deadpan French radio host, dry humor, flat understated delivery, faintly ironic',
  zen: 'very soft, slow, soothing French voice, calm breathing, relaxing'
};
// La direction de voix d'un spécialiste invité (2.68). Avant, il reprenait celle d'un animateur du même style
// (GEMINI_STYLES, « French radio host… ») : le guitariste de studio, pince-sans-rire, avait mot pour mot la direction
// d'un animateur pince-sans-rire, et une invitée chaleureuse celle d'une animatrice chaleureuse. Ici, des gens qui passent au studio, pas des présentateurs ;
// l'accent est ajouté devant (guestDirection, 2.77.6).
const GUEST_VOICE_STYLES = {
  chaleureux: 'warm, open guest who loves talking about their passion, smiling, chatty everyday speech',
  decale: 'quirky, cheeky guest with playful timing, jokes like a friend at the table',
  // 2.70.8 : plus « soft-spoken… intimate » (un invité qui commençait en chuchotant) ; calme, à voix normale.
  nuit: 'unhurried, low-key guest, relaxed and thoughtful, thinks aloud between phrases, at a normal speaking volume',
  pro: 'confident music-industry professional, crisp and practical, gets straight to the point',
  generaliste: 'curious, articulate guest, clear and natural, conversational pace',
  sport: 'excitable fan who gets carried away, fast bursts of enthusiasm, then catches their breath',
  tele: 'expressive, animated guest who loves a good story, big emphasis, a touch theatrical',
  rock: 'rough-edged musician, raw and passionate, a little gruff, speaks plainly and with conviction',
  erudit: 'knowledgeable specialist, precise and thoughtful, measured, chooses words carefully',
  morning: 'bubbly, very energetic guest, quick and bouncy, laughs easily',
  conteur: 'old-school storyteller, slow and evocative, lingers on memories',
  pince: 'dry, wry technician, few words, sardonic understatement, matter-of-fact',
  zen: 'very calm, slow, soothing guest, relaxed breathing, gentle'
};
// Un spécialiste qui a le style d'un des animateurs prend, pour sa voix seulement, un style voisin (ce qu'il dit ne
// change pas).
const GUEST_STYLE_NEXT = { chaleureux: 'generaliste', decale: 'morning', nuit: 'conteur', pro: 'erudit', generaliste: 'chaleureux', sport: 'pro',
  tele: 'decale', rock: 'tele', erudit: 'conteur', morning: 'tele', conteur: 'erudit', pince: 'erudit', zen: 'nuit' };
function guestVoiceStyleId(style, hostStyles) {
  let st = validStyle(style, 'erudit');
  for (let i = 0; i < 4 && hostStyles.includes(st); i++) st = GUEST_STYLE_NEXT[st];
  return hostStyles.includes(st) ? Object.keys(GUEST_VOICE_STYLES).find((k) => !hostStyles.includes(k)) : st;
}
// Ce qui sépare l'invité de l'animateur qui le reçoit : pas une voix de présentateur, et, entre deux voix du même
// genre, un registre plus haut ou plus grave, selon la voix qu'il a reçue (guestVoice).
function guestContrast(guestV, hostV) {
  const parts = ['a guest visiting the studio, not a radio presenter: everyday speaking voice, no announcer polish'];
  const g = geminiVoiceRow(guestV);
  const hv = geminiVoiceRow(hostV);
  if (g && hv && g[1] === hv[1]) {
    const d = voicePitch(g[0]) - voicePitch(hv[0]);
    parts.push(d > 0 ? 'a noticeably higher, lighter register than the host'
      // 2.78.2 : jamais « plus grave » pour une voix de femme : elle finit par sonner comme celle d'un homme.
      : d < 0 ? (g[1] === 'femme' ? 'a calmer, rounder timbre than the host' : 'a noticeably deeper, lower register than the host')
      : 'a timbre and rhythm clearly different from the host');
  }
  return parts.join('; ');
}
// La direction de voix de l'invité qui parle, reçu par l'animateur A, ou par B (onB). Un personnage garde la sienne
// (sa fiche, onglet Animateurs) ; un spécialiste prend celle de son style d'invité.
function guestDirection(guest, cast, onB) {
  const gv = geminiVoices();
  const hostStyles = [validStyle(settings.hostStyle, 'chaleureux'), validStyle(settings.cohostStyle, 'decale')];
  const base = cast ? cast.voiceStyle : GUEST_VOICE_STYLES[guestVoiceStyleId(guest.style, hostStyles)];
  return withAccent(cast ? accentOf(cast) : radioAccent(), base, cast ? cast.voiceNote : '') + '; ' + guestContrast(guest.voice, onB ? gv.b : gv.a);
}
const genderOfGemini = (name) => (GEMINI_VOICES.find((v) => v[0] === name) || [])[1] || '';
const validStyle = (x, d) => (GEMINI_DEFAULTS[x] ? x : d);
// Langue parlée par la radio (les voix Gemini sont multilingues ; la voix de l'ordinateur doit exister dans la langue).
const RADIO_LANG_LIST = [['fr', 'Français', 'fr-FR'], ['en', 'English', 'en-US'], ['de', 'Deutsch', 'de-DE'], ['es', 'Español', 'es-ES'], ['it', 'Italiano', 'it-IT'],
  ['pt', 'Português', 'pt-BR'], ['nl', 'Nederlands', 'nl-NL'], ['pl', 'Polski', 'pl-PL'], ['sv', 'Svenska', 'sv-SE'], ['da', 'Dansk', 'da-DK'], ['no', 'Norsk', 'nb-NO'],
  ['fi', 'Suomi', 'fi-FI'], ['cs', 'Čeština', 'cs-CZ'], ['tr', 'Türkçe', 'tr-TR'], ['ja', '日本語', 'ja-JP'], ['ko', '한국어', 'ko-KR'], ['ar', 'العربية', 'ar-SA'], ['hi', 'हिन्दी', 'hi-IN']];
const radioLang = () => (RADIO_LANG_LIST.some((x) => x[0] === settings.radioLang) ? settings.radioLang : 'fr');
// 2.77.6 (Luc, 25 décembre : un animateur a changé de voix et pris l'accent québécois ; « il faut aussi que cela corrige pour
// toutes les langues… il y a la prononciation anglaise et l'américaine ») : les voix Gemini n'ont aucun réglage d'accent,
// elles le devinent. Chaque direction de voix commence donc par l'accent, en clair, pour les animateurs, les invités et les
// personnages. Par langue et région : [l'adjectif des directions (GEMINI_STYLES), l'accent, son nom dans le menu].
// 2.77.7 (Luc : « ajouter un type d'accent dans la sélection de la voix ») : plusieurs accents pour les langues parlées
// dans plusieurs pays ; celui de la langue (RADIO_LANG_LIST) est au départ. L'identifiant commence par le code de la langue.
const ACCENTS = {
  'fr-FR': ['French', 'native speaker from France, standard metropolitan French accent', 'France'],
  'fr-FR-sud': ['French', 'native speaker from the south of France, sunny Provençal French accent', 'Sud de la France'],
  'fr-CA': ['Québécois', 'native speaker from Quebec, Québécois French accent', 'Québec'],
  'fr-BE': ['Belgian', 'native speaker from Belgium, Belgian French accent', 'Belgique'],
  'fr-CH': ['Swiss', 'native speaker from French-speaking Switzerland, Swiss French accent', 'Suisse'],
  'en-US': ['American', 'native speaker from the United States, General American accent', 'États-Unis'],
  'en-US-sud': ['American', 'native speaker from the American South, Southern American accent', 'Sud des États-Unis'],
  'en-GB': ['British', 'native speaker from England, standard British accent', 'Royaume-Uni'],
  'en-GB-ecosse': ['Scottish', 'native speaker from Scotland, Scottish English accent', 'Écosse'],
  'en-IE': ['Irish', 'native speaker from Ireland, Irish English accent', 'Irlande'],
  'en-AU': ['Australian', 'native speaker from Australia, Australian English accent', 'Australie'],
  'de-DE': ['German', 'native speaker from Germany, standard German accent', 'Allemagne'],
  'de-AT': ['Austrian', 'native speaker from Austria, Austrian German accent', 'Autriche'],
  'de-CH': ['Swiss', 'native speaker from German-speaking Switzerland, Swiss German accent', 'Suisse'],
  'es-ES': ['Spanish', 'native speaker from Spain, Castilian Spanish accent', 'Espagne'],
  'es-MX': ['Mexican', 'native speaker from Mexico, Mexican Spanish accent', 'Mexique'],
  'es-AR': ['Argentinian', 'native speaker from Argentina, Rioplatense Spanish accent', 'Argentine'],
  'it-IT': ['Italian', 'native speaker from Italy, standard Italian accent'],
  'pt-BR': ['Brazilian', 'native speaker from Brazil, Brazilian Portuguese accent', 'Brésil'],
  'pt-PT': ['Portuguese', 'native speaker from Portugal, European Portuguese accent', 'Portugal'],
  'nl-NL': ['Dutch', 'native speaker from the Netherlands, standard Dutch accent', 'Pays-Bas'],
  'nl-BE': ['Flemish', 'native speaker from Flanders in Belgium, Flemish Dutch accent', 'Belgique'],
  'pl-PL': ['Polish', 'native speaker from Poland, standard Polish accent'],
  'sv-SE': ['Swedish', 'native speaker from Sweden, standard Swedish accent'],
  'da-DK': ['Danish', 'native speaker from Denmark, standard Danish accent'],
  'nb-NO': ['Norwegian', 'native speaker from Norway, Oslo Norwegian accent'],
  'fi-FI': ['Finnish', 'native speaker from Finland, standard Finnish accent'],
  'cs-CZ': ['Czech', 'native speaker from the Czech Republic, standard Czech accent'],
  'tr-TR': ['Turkish', 'native speaker from Turkey, Istanbul Turkish accent'],
  'ja-JP': ['Japanese', 'native speaker from Japan, standard Tokyo Japanese accent'],
  'ko-KR': ['Korean', 'native speaker from South Korea, standard Seoul Korean accent'],
  'ar-SA': ['Arabic', 'native Arabic speaker, Modern Standard Arabic pronunciation', 'Arabe standard'],
  'ar-EG': ['Egyptian', 'native speaker from Egypt, Egyptian Arabic accent', 'Égypte'],
  'hi-IN': ['Hindi', 'native speaker from India, standard Hindi accent']
};
// L'accent de départ de la langue de la radio (« fr-FR », « en-US »…), puis tous ceux de cette langue, lui en premier.
const langAccent = () => (RADIO_LANG_LIST.find((x) => x[0] === radioLang()) || RADIO_LANG_LIST[0])[2];
const accentList = () => [langAccent()].concat(Object.keys(ACCENTS).filter((id) => id !== langAccent() && id.startsWith(radioLang() + '-')));
// L'accent choisi pour une voix (vide : celui de départ). Choisi pour une autre langue, il attend qu'on y revienne ; avec la
// voix de l'ordinateur, il n'y a pas de choix d'accent.
const accentPicked = (id) => (id && settings.voiceEngine === 'gemini' && id !== langAccent() && accentList().includes(id) ? id : '');
// L'accent d'une voix : 'A', 'B', ou un personnage.
const accentOf = (who) => accentPicked(who === 'A' ? settings.hostAccent : who === 'B' ? settings.cohostAccent : who && who.accent) || langAccent();
// Celui des spécialistes invités : l'accent des animateurs quand ils ont le même (une radio du Québec reçoit des
// Québécois), sinon celui de départ.
const radioAccent = () => (!settings.duo || accentOf('A') === accentOf('B') ? accentOf('A') : langAccent());
// Une direction de voix avec son accent devant. Sans choix dans le menu, une direction écrite par l'auditeur qui parle déjà
// d'un accent (« accent marseillais ») a le dernier mot : rien n'est ajouté.
const withAccent = (id, style, note) => (id === langAccent() && /\baccents?\b/i.test(String(note || '')) ? '' : ACCENTS[id][1] + '; ') + style;
// Phrases toutes faites (sans IA) et phrases de test : en français pour une radio en français,
// en anglais pour toutes les autres langues.
const fbEnglish = () => radioLang() !== 'fr';
// Genre du coanimateur : choisi, ou l'inverse de l'animateur.
function cohostGenderOf(hostGender) {
  if (settings.cohostGender === 'homme' || settings.cohostGender === 'femme') return settings.cohostGender;
  return hostGender === 'femme' ? 'homme' : 'femme';
}
function geminiVoices() {
  const hs = validStyle(settings.hostStyle, 'chaleureux');
  const cs = validStyle(settings.cohostStyle, 'decale');
  const hostGender = settings.voiceGender === 'femme' ? 'femme' : 'homme';
  const a = settings.geminiVoice || GEMINI_DEFAULTS[hs][hostGender];
  const gA = genderOfGemini(a) || hostGender;
  const wantB = cohostGenderOf(gA);
  let b = settings.geminiVoiceB || GEMINI_DEFAULTS[cs][wantB];
  if (b === a && !settings.geminiVoiceB) b = (GEMINI_VOICES.find((v) => v[1] === wantB && v[0] !== a) || [b])[0];
  const lg = (st, who, x) => withAccent(accentOf(who), st.replace(/French/g, ACCENTS[accentOf(who)][0]), x);
  // Direction de la voix propre à chaque animateur (réglage, ou équipe livrée).
  const note = (x) => (String(x || '').trim() ? '; ' + String(x).trim().slice(0, 200) : '');
  const sA = lg(GEMINI_STYLES[hs], 'A', settings.hostVoiceNote) + note(settings.hostVoiceNote);
  return { a, b, gA, gB: genderOfGemini(b) || wantB, style: sA, styleA: sA, styleB: lg(GEMINI_STYLES[cs], 'B', settings.cohostVoiceNote) + note(settings.cohostVoiceNote) };
}
// Genres utilisés pour les accords dans les annonces écrites par Claude.
function hostGenders() {
  if (useGemini()) { const gv = geminiVoices(); return { host: gv.gA, cohost: gv.gB }; }
  const g = hostGenderUi();
  return { host: g, cohost: cohostGenderOf(g) };
}
const stripTags = (t) => String(t || '').replace(/<[^<>]{1,25}>/g, ' ').replace(/\s+/g, ' ').trim();
const useGemini = () => settings.voiceEngine === 'gemini' && hasGemini;
const VOICE_REASONS = {
  decode: "le son reçu n'a pas pu être décodé",
  blocked: 'le navigateur bloque le son tant que tu n\'as pas cliqué sur la page',
  audio: 'le son de la page n\'est pas disponible',
  empty: 'le son reçu est vide'
};
function voiceWarn(s, msg) {
  if (s && s.voiceErrorShown) return;
  if (s) s.voiceErrorShown = true;
  toast(msg + " Je prends la voix de l'ordinateur.", null, 12000);
}

// Repères écrits par Claude : {ton de la réplique} au début d'une réplique, {{bruitage}} à sa place, et
// « >> » en tête d'une réplique qui coupe la parole à la précédente (2.35).
// Ils sont retirés du texte dit ; le ton va à la voix Gemini, les bruitages sont joués au bon moment, et
// la coupure est notée sur la réplique (t.cut) pour le jeu de la voix.
const SFX_OK = new Set(['applaudissements', 'acclamations', 'badumtss', 'roulement', 'buzzer', 'victoire']);
// 2.70.1 (journal du 12 décembre : « arms wide », « chewing-gum clicking », « bouncing in his chair ») : seul ce que la
// voix peut jouer reste dans le ton d'une réplique. Les morceaux qui décrivent un geste, une posture ou un objet sont
// retirés ; la distance au micro (« coming up to the mic ») reste.
const NOT_VOICE = /\b(arms?|hands?|fingers?|chair|seat|table|desk|console|chewing|gum|click\w*|lean\w*|nod\w*|shrug\w*|sip\w*|squint\w*|wink\w*|point\w*|bounc\w*|stand\w*|sitting|sits|eyes?|eyebrows?|clap\w*|wav(e|es|ing)|tapping|drumming|head|stretch\w*|jump\w*|danc\w*|pacing|mug|cup|coffee|tea|glass|paper|cable|headphones?)\b/i;
function vocalTone(raw) {
  const parts = String(raw || '').split(/\s*,\s*|\s+and\s+(?=[a-z]+ing\b)/i).map((x) => x.trim()).filter(Boolean);
  const keep = parts.filter((x) => /\bmic\b/i.test(x) || !NOT_VOICE.test(x));
  return keep.join(', ');
}
function takeMarks(turns) {
  const sfx = [];
  let pos = 0;
  let before = null;
  for (const t of turns) {
    let txt = String(t.text || '');
    // « >> » en tête (avant ou après le ton et une balise sonore) : cette réplique coupe la précédente.
    const cut = /^>\s*>+/.test(txt.replace(/<[^<>]{1,25}>|\{(?!\{)[^{}]{0,80}\}/g, ' ').trimStart());
    txt = txt.replace(/>\s*>+/g, ' ').replace(/^\s+/, '');
    const em = txt.match(/^\s*\{(?!\{)([^{}]{2,80})\}\s*/);
    if (em) { t.emotion = vocalTone(em[1]); txt = txt.slice(em[0].length); }
    // On ne se coupe pas la parole à soi-même, et la première réplique ne coupe personne.
    if (cut && before && before !== t.speaker) t.cut = true;
    before = t.speaker;
    let clean = '';
    let last = 0;
    const re = /\{\{\s*([a-zàâçéèêëîïôûùü-]{3,20})\s*\}\}/gi;
    let m;
    while ((m = re.exec(txt))) {
      clean += txt.slice(last, m.index);
      const name = m[1].toLowerCase().replace(/[^a-z]/g, (ch) => ({ é: 'e', è: 'e', ê: 'e', à: 'a' }[ch] || ''));
      if (SFX_OK.has(name)) sfx.push({ name, pos: pos + clean.length });
      last = m.index + m[0].length;
    }
    clean += txt.slice(last);
    // Une indication égarée au milieu d'une phrase n'est jamais lue.
    t.text = clean.replace(/\{[^{}]{0,80}\}/g, ' ').replace(/[{}]/g, '').replace(/\s+/g, ' ').trim();
    pos += t.text.length + 1;
  }
  const total = Math.max(1, pos);
  return { turns: mergeTurns(turns.filter((t) => t.text)), sfx: sfx.slice(0, 3).map((x) => ({ name: x.name, at: Math.min(1, x.pos / total) })) };
}
// Deux répliques de suite du même animateur n'en font qu'une pour la voix (2.40). Écrites sur deux lignes
// (« A: Aïe. » puis « A: T'as un point… »), elles étaient dites comme deux prises séparées, avec un blanc entre
// les deux et une nouvelle intonation : une des causes du dialogue haché.
function mergeTurns(turns) {
  const out = [];
  for (const t of turns) {
    const last = out[out.length - 1];
    if (last && last.speaker === t.speaker && !t.cut) {
      last.text = (last.text + ' ' + t.text).trim();
      if (!last.emotion && t.emotion) last.emotion = t.emotion;
    } else out.push(t);
  }
  return out;
}
// Texte donné à la voix autour d'une coupure de parole : la phrase coupée s'arrête sur un tiret, pas sur des
// points de suspension (que la voix lit comme un silence), et celle qui coupe ne commence pas par « … ».
// Écrits « à chaque… » puis « … respiration », les deux silences se suivaient, à l'endroit même où ça devait fuser.
function voiceCutText(turns, i) {
  let text = String(turns[i].text || '');
  if (turns[i].cut) text = text.replace(/^\s*(?:…|\.{3})\s*/, '');
  if (turns[i + 1] && turns[i + 1].cut) text = text.replace(/\s*(?:…|\.{3})\s*$/, ' —');
  return text;
}

// Découpe un dialogue « A: … / B: … » en répliques. withC (2.70.7) : pendant un passage éclair, « C: » aussi.
function parseTurns(text, duo, withC) {
  if (!duo) return [{ speaker: 'A', text }];
  const turns = [];
  const re = withC ? /^\s*([ABC])\s*[:：]\s*(.+)$/ : /^\s*([AB])\s*[:：]\s*(.+)$/;
  for (const line of String(text).split('\n')) {
    const m = line.match(re);
    if (m) turns.push({ speaker: m[1], text: m[2].trim() });
    else if (line.trim() && turns.length) turns[turns.length - 1].text += ' ' + line.trim();
  }
  return turns.length ? turns : [{ speaker: 'A', text: String(text).replace(/\n/g, ' ') }];
}

// Type d'annonce pour la transition n° idx (0 = premier titre). peek : sans consommer l'état.
// Journal de l'animateur (onglet En cours) : ce qu'il fait, et pourquoi il se tait.
function radioLog(s, msg) {
  if (!s) return;
  dlog('radio', msg);
  s.radioLog = (s.radioLog || []).concat([{ at: Date.now(), msg }]).slice(-8);
  if (s === session) updateRadioCard(s);
}
// Met à jour la carte « Animateur radio » sur place, sans redessiner le panneau.
function radioLogItems(s) {
  const log = (s.radioLog || []).slice().reverse();
  return log.length
    ? log.map((e) => h('div', { class: 'muted' }, new Date(e.at).toTimeString().slice(0, 5) + ' · ' + e.msg))
    : [h('div', { class: 'muted' }, "Rien pour l'instant : le journal se remplit à chaque changement de titre.")];
}
function updateRadioCard(s) {
  if (!R.radioLog || !R.radioLog.isConnected) return;
  R.radioLog.replaceChildren(...radioLogItems(s));
  if (R.radioPlan) R.radioPlan.textContent = tr(nextRadioPlan(s));
}
const secs = (ms) => (ms / 1000).toFixed(1).replace('.', ',') + ' s';

async function jingle(s, variant) {
  const r = await callSafe('playJingle', variant, kitOpts());
  if (!r || !r.ok) radioLog(s, "Jingle muet : le son de la page n'est pas encore activé (clique sur la page YouTube Music, puis relance).");
  return r;
}

function quietReason(idx, reason, pending) {
  if (!settings.radio) return 'Mode radio coupé : pas d\'annonce.';
  if (reason === 'takeover' && !pending) return "Titre remplacé par YouTube Music : pas d'annonce.";
  if (SKIP_REASONS.includes(reason) && pending) {
    const who = { late: 'Plus le temps de préparer', skip: 'Titre passé', failed: 'Titre illisible', takeover: 'Titre remplacé par YouTube Music', guest: 'Titre choisi dans YouTube Music' }[reason];
    return who + ' : ' +
      (pending === 'interlude' ? "l'interlude prévu est reporté" : "l'annonce prévue est reportée") + ' au prochain enchaînement.';
  }
  if (reason === 'skip') return "Titre passé : pas d'annonce, pour ne pas couper ton geste.";
  if (reason === 'late') return "Plus le temps de préparer l'annonce : la musique enchaîne.";
  if (reason === 'failed') return "Titre précédent illisible : pas d'annonce.";
  if (guestRunLeft(session)) return "Pas d'annonce : une série de titres, puis l'invité reprend la parole.";
  if (settings.radioFreq === 'change') return "Pas d'annonce : réglage « seulement quand l'ambiance change ».";
  if (iaMode()) return "Pas d'annonce : l'IA laisse la musique enchaîner.";
  if (programmeOn()) return "Pas d'annonce : ce titre était déjà au programme.";
  return "Pas d'annonce sur ce titre : réglage « un titre sur trois ».";
}

// Prochaine intervention prévue (pour l'onglet En cours).
// Plan affiché dans En cours, avec l'invité s'il y en a un.
function nextRadioPlan(s) {
  const base = nextRadioPlanBase(s);
  const g = s && s.guest;
  if (!g || !settings.radio) return base;
  const what = g.phase === 'annonce' ? (g.gender === 'femme' ? ' annoncée bientôt' : ' annoncé bientôt') : g.phase === 'arrivee' ? ' arrive à la prochaine intervention'
    : g.phase === 'depart' ? ' repart à la prochaine intervention' : g.phase === 'present' ? ' au studio, sans parler cette fois' : ' en studio';
  return base + ' Invité : ' + g.name + ' (' + g.role + ')' + what + '.';
}
function nextRadioPlanBase(s) {
  if (!settings.radio) return 'Mode radio coupé.';
  // 2.58 : au choix de l'IA, d'après son conducteur (et le garde-fou).
  if (iaMode() && s && s.queue) return iaNextText(s);
  if (programmeOn() && s.queue) {
    let keys = s.programme ? s.programme.keys.slice() : [];
    for (let k = 1; k <= Math.min(12, s.queue.length); k++) {
      const t = s.queue[k - 1];
      const role = roleFrom(s, t, keys);
      const kind = kindForRole(role, s.transitions + k, s);
      if (role === 'programme') keys = programmeList(s, t).map((x) => x.key);
      if (kind) {
        const what = role === 'programme' ? 'le programme des prochains titres' : role === 'chronique' ? 'la chronique' + (kind === 'interlude' ? ' (interlude)' : '')
          : role === 'culture' ? 'un moment de culture musicale' : 'un interlude';
        return 'Prochaine intervention : ' + what + (k === 1 ? ' au prochain titre.' : ' dans ' + k + ' titres.');
      }
    }
    return 'Prochaine intervention : le programme des prochains titres.';
  }
  if (settings.radioFreq === 'change' && !ilPct()) return "Prochaine annonce : quand tu changeras l'ambiance.";
  for (let k = 1; k <= 12; k++) {
    const kind = announceKind({ announceNext: s.announceNext, pendingKind: s.pendingKind, rhythm: s.rhythm, transitions: s.transitions }, s.transitions + k, 'ended', true);
    if (kind) {
      const what = kind === 'interlude' ? 'interlude' : 'annonce';
      return 'Prochaine intervention : ' + what + (k === 1 ? ' au prochain titre.' : ' dans ' + k + ' titres.');
    }
  }
  return "Prochaine annonce : quand tu changeras l'ambiance.";
}

// Intervention prévue à ce rang. Si le titre est passé, elle est reportée au prochain
// enchaînement normal (l'interlude l'emporte sur une simple annonce).
const KIND_RANK = { interlude: 2, talkover: 1 };
const betterKind = (a, b) => ((KIND_RANK[b] || 0) > (KIND_RANK[a] || 0) ? b : a) || null;
// Changement d'ambiance en cours : le premier titre de la nouvelle ambiance est annoncé.
function changeFor(s, t) {
  const ch = s && s.ambianceChange;
  return ch && !ch.done && !ch.pending && t && !ch.locked.includes(t.key) ? ch : null;
}
// 2.51 : les titres déjà annoncés servent de sas entre deux ambiances. Tant que le titre qui va passer en fait partie, et
// que le changement n'a pas encore été annoncé, les animateurs peuvent l'annoncer ou l'amener doucement. Pas pour un
// virage de la radio automatique (l'envie a déjà été dite), ni après « Dès le titre suivant » (pas de sas), ni tant que
// la nouvelle ambiance se prépare (pending : elle pourrait encore échouer).
// left : titres de l'ancienne ambiance qui restent, celui qui va passer compris (d'après la file : un titre du sas a pu
// en être retiré).
function changeSoonFor(s, t) {
  const ch = s && s.ambianceChange;
  if (!ch || ch.done || ch.pending || ch.auto || ch.now || ch.teased || !t || !ch.locked.includes(t.key)) return null;
  const i = s.queue.findIndex((x) => x.key === t.key);
  return { ch, left: 1 + s.queue.slice(i + 1).filter((x) => ch.locked.includes(x.key)).length };
}

// ------------------------------------------- programme : cycle de 3 titres
// Le programme présente le titre qui démarre et les 2 suivants. En « À chaque titre », il est
// suivi d'une chronique (interlude, anecdote développée) puis d'un moment de culture courte.
// En « Un titre sur trois », seul le programme est dit. Un titre sauté est sauté aussi par les
// animateurs ; un titre hors programme (remplaçant, nouvelle ambiance) ouvre un nouveau programme.
const programmeOn = () => settings.radio && settings.programme !== false && (settings.radioFreq === 'every' || settings.radioFreq === 'third');
function programmeList(s, t) {
  const i = s.queue.indexOf(t);
  const rest = i >= 0 ? s.queue.slice(i + 1) : s.queue.slice(0);
  const out = [t];
  const newAmb = !!changeFor(s, t);
  const max = programmeMax(s);
  for (const x of rest) {
    if (out.length >= max) break;
    // Le programme s'arrête avant le changement d'ambiance : le premier titre de la nouvelle en ouvre un autre.
    if (!!changeFor(s, x) !== newAmb) break;
    out.push(x);
  }
  return out;
}
// Programme présenté avec ce titre. Quand le titre vient d'ouvrir un programme, c'est la liste retenue à ce
// moment-là (2.37). Avec le rythme naturel, la longueur du programme suivant est tirée juste après l'ouverture :
// recalculée, la liste n'avait plus la même longueur, l'annonce préparée (texte et voix déjà payés) ne
// correspondait plus et elle était refaite au démarrage du titre, souvent trop tard pour être dite.
function programmeOf(s, t) {
  const keys = s && s.programme && s.programme.keys;
  if (keys && t && keys[0] === t.key && s.queue && !s.queue.includes(t)) {
    return [t].concat(keys.slice(1).map((k) => s.queue.find((x) => x.key === k)).filter(Boolean));
  }
  return programmeList(s, t);
}
function roleFrom(s, t, keys) {
  if (changeFor(s, t)) return 'programme';
  const pos = keys.indexOf(t.key);
  if (pos <= 0) return 'programme';
  if (settings.radioFreq === 'every') return pos === 1 ? 'chronique' : 'culture';
  return null;
}
function roleFor(s, t) {
  if (!programmeOn() || !s || !s.queue || !s.played || !t) return null;
  return roleFrom(s, t, s.programme ? s.programme.keys : []);
}
function kindForRole(role, idx, s) {
  if (settings.radioFreq === 'every') {
    if (role === 'chronique') return ilPct() ? 'interlude' : 'talkover';
    return 'talkover';
  }
  const il = interludeDue(s || {}, idx);
  if (role === 'programme') return il ? 'interlude' : 'talkover';
  // Rythme naturel : l'interlude attend le prochain programme et le présente lui-même, pour ne
  // jamais tomber juste avant ou juste après une annonce.
  if (naturalRhythm()) return null;
  return il ? 'interlude' : null;
}
// ------------------------------------------- vrai ou faux et question en suspens
// Mood DJ tire au sort vrai ou faux, et si le coanimateur a raison : le jeu ne penche jamais du même côté.
const GAGES = ['avouer un plaisir coupable musical', 'annoncer le titre suivant en rimes', "faire un compliment sincère à l'autre sur sa façon d'animer",
  "dire du bien d'un style de musique qu'il ou elle n'aime pas", 'lancer le titre suivant comme un présentateur de télé-achat'];
const flip = () => (Math.random() < 0.5 ? 'vrai' : 'faux');
function drawBet(truth, asker) {
  const won = drawWin(asker);
  return { won, bet: won ? truth : truth === 'vrai' ? 'faux' : 'vrai' };
}
// 2.74.2 (journal de Luc du 15 décembre : le même animateur répondait à tous les jeux depuis la 2.74.0) : celui qui pose
// change à chaque jeu (nextAsker) ; le point va à celui qui répond s'il trouve, sinon à celui qui pose.
function scoreAfter(s, won, asker) {
  const sc = Object.assign({ A: 0, B: 0 }, s.score || {});
  const ask = asker === 'B' ? 'B' : 'A';
  sc[won ? (ask === 'A' ? 'B' : 'A') : ask]++;
  return sc;
}
// 2.78.0 (journal de Luc du 29 décembre : « un, zéro » pour la même animatrice dans trois émissions, l'autre qui « donne sa
// langue au chat » à chaque fois) : chaque émission repartait de zéro, avec le même qui pose le premier jeu, et un tirage à
// pile ou face qui l'avait favorisée. Les derniers jeux passés à l'antenne sont maintenant gardés, par prénom, d'une
// émission à l'autre (learn.games) : le premier jeu revient à celui qui n'a pas posé le dernier, et celui qui a perdu le
// plus souvent ces derniers temps a plus de chances de trouver.
const GAMES_KEPT = 8;
const gameLog = () => (Array.isArray(learn.games) ? learn.games.filter((x) => x && x.by && x.win) : []).slice(-GAMES_KEPT);
const gameName = (who) => { const n = { A: settings.hostName || 'Alex', B: settings.cohostName || 'Sam' }; return String(n[who === 'B' ? 'B' : 'A']).trim(); };
// Celui qui répond va-t-il trouver ? Une chance sur deux, corrigée par les derniers jeux (de 20 à 80 %).
function drawWin(asker) {
  if (!settings.duo) return Math.random() < 0.5;
  const me = gameName(asker === 'B' ? 'A' : 'B');
  const other = gameName(asker === 'B' ? 'B' : 'A');
  const log = gameLog();
  const lead = log.filter((x) => x.win === me).length - log.filter((x) => x.win === other).length;
  return Math.random() < Math.max(0.2, Math.min(0.8, 0.5 - 0.12 * lead));
}
// Un jeu à deux vient de passer à l'antenne (sayIt).
function noteGameAired(asker, won) {
  const ask = asker === 'B' ? 'B' : 'A';
  learn.games = gameLog().concat([{ by: gameName(ask), win: gameName(won ? (ask === 'A' ? 'B' : 'A') : ask), at: Date.now() }]).slice(-GAMES_KEPT);
  saveLearn();
}
function nextAsker(s) {
  if (s && s.variety && s.variety.gameAsker) return s.variety.gameAsker === 'A' ? 'B' : 'A';
  const last = gameLog().pop();
  return last && last.by === gameName('A') ? 'B' : 'A';
}
function noteAsker(s, asker) {
  if (s && s.variety) s.variety.gameAsker = asker === 'B' ? 'B' : 'A';
}
// 2.74.2 : les formats d'une fois par émission déjà faits, dits au conducteur ; une idée du conducteur qui en redemande
// un est oubliée (journal de Luc du 15 décembre : trois « tu préfères » demandés par le conducteur).
const ONCE_LABELS = { dilemme: 'un « tu préfères »', minijeu: 'un mini-jeu entre eux', rubrique: 'une fausse rubrique', pourcontre: 'un « pour ou contre »', top3: 'un top 3' };
const ONCE_RE = { dilemme: /\btu préf[èe]res?\b|\bdilemme/i, minijeu: /\bmini[- ]?jeu/i, rubrique: /\bfausse rubrique/i, pourcontre: /\bpour ou contre\b/i, top3: /\btop (?:3|trois)\b/i };
const onceDone = (s) => ((s && s.variety && s.variety.chatOnce) || []).filter((k) => ONCE_LABELS[k]).map((k) => ONCE_LABELS[k]);
function ideaAllowed(s, idea) {
  const done = (s && s.variety && s.variety.chatOnce) || [];
  return !done.some((k) => ONCE_RE[k] && ONCE_RE[k].test(String(idea || '')));
}
// La réponse est due sur le titre visé, ou à la prochaine intervention si ce titre a été passé.
const hookDue = (s, t) => !!(s && s.hook && s.queue && t && (t.key === s.hook.forKey || !s.queue.some((x) => x.key === s.hook.forKey)));
const hookIdFor = (s, t) => (hookDue(s, t) ? s.hook.id : '');
function hookAnswerLine(h) {
  if (fbEnglish()) {
    return h.type === 'question'
      ? 'To answer the question from earlier about ' + h.title + (h.answer ? ': ' + h.answer : '') + '.'
      : 'The answer to the true or false from earlier: it was ' + (h.truth === 'faux' ? 'false' : 'true') + '.' + (h.answer ? ' ' + h.answer : '');
  }
  return h.type === 'question'
    ? 'Pour répondre à la question de tout à l\'heure sur ' + h.title + (h.answer ? ' : ' + h.answer : '') + '.'
    : 'Réponse au vrai ou faux de tout à l\'heure : c\'était ' + h.truth + '.' + (h.answer ? ' ' + h.answer : '');
}

function commitProgramme(s, t) {
  const list = programmeList(s, t);
  s.programme = { keys: list.map((x) => x.key), at: Date.now() };
  drawProgLen(s);
  dlog('annonce', 'programme', { titres: list.map((x) => x.title + ' — ' + x.artist), suivant_sur: programmeMax(s) + ' titres' });
}

// Un titre avec une dédicace, ou choisi par un animateur, a toujours son annonce, même si aucune n'était prévue.
function announceKind(s, idx, reason, peek, nextTrack) {
  let k = announceKindBase(s, idx, reason, peek, nextTrack);
  // 2.73.0 : un titre proposé par un invité (sa proposition, la contre-offre, le premier de sa sélection) aussi.
  if (!k && settings.radio && idx > 0 && nextTrack && (nextTrack.dedic || ((nextTrack.pick || gpickMust(s, nextTrack)) && settings.claudeAnnounce && hasKey))) k = 'talkover';
  // 2.70.0 (choix de Luc) : un spécialiste invité parle en interlude (sans interludes dans les Réglages : sur le début du
  // titre) ; son annonce est toujours dite, pour que sa visite s'enchaîne. 2.79.0 (Luc : « faire passer une série de
  // musique ») : plus à chaque titre. Après son arrivée, puis entre deux prises de parole, une série de titres sans
  // intervention, sauf ce qui doit être dit (iaMust) ; « À chaque titre » et le programme gardent la leur, sans l'invité.
  if (settings.radio && idx > 0 && nextTrack && k !== 'intro' && !SKIP_REASONS.includes(reason)) {
    if (guestOnStage(s)) k = ilPct() > 0 ? 'interlude' : k || 'talkover';
    else if (!k && guestVisiting(s) && s.guest.phase === 'annonce') k = 'talkover';
    // Un personnage, quand sa série est finie : c'est son tour (g.due).
    else if (!k && s.guest && s.guest.phase === 'passage' && s.guest.due) k = 'talkover';
    else if (k && !iaMode() && !programmeOn() && settings.radioFreq !== 'every' && guestRunLeft(s) && !iaMust(s, nextTrack)) k = null;
  }
  // 2.79.0 : le papotage de son arrivée et ce qu'il raconte après la série ont besoin de place : un interlude, pour un
  // personnage aussi (sur le début d'un titre : 35 à 55 mots en tout).
  if (k === 'talkover' && ilPct() > 0 && idx > 0 && s.guest && (s.guest.phase === 'arrivee' || (s.guest.phase === 'passage' && s.guest.due)) && !SKIP_REASONS.includes(reason)) k = 'interlude';
  // 2.58 : au choix de l'IA, chaque enchaînement réel compte pour le garde-fou et pour le conducteur suivant.
  if (!peek && iaMode() && s && s.queue) iaNote(s, idx, nextTrack, k);
  return k;
}
// « late » (2.77.5) : plus le temps de préparer l'intervention.
const SKIP_REASONS = ['skip', 'failed', 'takeover', 'guest', 'late'];
function announceKindBase(s, idx, reason, peek, nextTrack) {
  if (!settings.radio) return null;
  // 2.58 : au choix de l'IA (le faux état de nextRadioPlanBase n'a pas de file : il passe par iaNextText).
  if (iaMode() && s && s.queue) return iaKind(s, idx, reason, peek, nextTrack);
  if (programmeOn() && nextTrack && s.queue && s.played) {
    if (idx === 0) { if (!peek) commitProgramme(s, nextTrack); return 'intro'; }
    if (SKIP_REASONS.includes(reason)) return null;
    if (!peek) s.pendingKind = null;
    const role = roleFor(s, nextTrack);
    const kind = kindForRole(role, idx, s);
    if (!peek && role === 'programme' && kind) commitProgramme(s, nextTrack);
    if (!peek && settings.radioFreq !== 'every') advanceRhythm(s, idx, kind === 'interlude', false);
    return kind;
  }
  if (idx === 0) return 'intro';
  const due = dueKind(s, idx, peek);
  if (SKIP_REASONS.includes(reason)) {
    if (due && !peek) s.pendingKind = betterKind(s.pendingKind, due);
    return null;
  }
  const r = betterKind(due, s.pendingKind);
  if (!peek) s.pendingKind = null;
  if (changeFor(s, nextTrack)) return betterKind(r, 'talkover');
  return r;
}

// ------------------------------------------- annonces au choix de l'IA (2.58)
// Demandé par Luc le 3 décembre : l'IA choisit elle-même quand les animateurs parlent (deux titres de suite, puis une
// annonce, un titre, du tchitchat…), au lieu de « à chaque titre » ou « un titre sur trois ». Tous les six titres
// environ, elle écrit le conducteur des prochains enchaînements (action « conducteur ») : pour chacun, la parole ou la
// musique seule. En « Carte blanche », aussi la forme (annonce sur le fondu ou interlude) et le contenu (titres,
// anecdote, discussion, jeu, bavardage) ; « Selon ma formule », la forme suit la part d'interludes et le contenu suit
// « De quoi ils parlent ». Restent placés par Mood DJ : l'intro, les dédicaces, les choix des animateurs, la réponse
// d'un jeu, l'annonce d'un changement d'ambiance, l'arrivée et le départ d'un invité. Garde-fou choisi par Luc : jamais
// plus de 4 titres d'affilée sans voix (au plus 3 enchaînements muets de suite). Sans IA pour écrire, ce réglage
// revient à « un titre sur trois ».
const IA_MAX_SILENT = 3;
const IA_BLOCK = 6;
const IA_CATS = ['titres', 'anecdotes', 'discussions', 'jeux', 'bavardage'];
const iaMode = () => !!(settings.radio && settings.radioFreq === 'ia' && settings.claudeAnnounce && hasKey);
const iaFree = () => settings.iaFreedom === 'libre';
// État du conducteur, dans l'émission : steps (décision par titre), past (les derniers enchaînements réels), silent
// (enchaînements muets de suite), mode (formule ou libre au moment du conducteur).
function iaState(s) {
  if (!s.ia) s.ia = { steps: {}, past: [], silent: 0, fetching: false, failAt: 0, mode: '' };
  return s.ia;
}
// La décision du conducteur pour ce titre (null : pas encore de conducteur, ou il a été écrit pour l'autre réglage).
function iaStep(s, t) {
  const st = s && s.ia;
  if (!st || !t || st.mode !== (iaFree() ? 'libre' : 'formule')) return null;
  return st.steps[t.key] || null;
}
// Ce que Mood DJ place lui-même : une intervention obligatoire avant ce titre (rend sa raison, ou '').
function iaMust(s, t) {
  if (!t) return '';
  if (t.dedic && !t.dedic.done) return 'dédicace';
  if (t.pick && settings.claudeAnnounce && hasKey) return 'choix d’un animateur';
  if (gpickMust(s, t) && settings.claudeAnnounce && hasKey) return 'proposition d’un invité';
  if (changeFor(s, t)) return 'changement d’ambiance';
  if (hookDue(s, t)) return 'réponse du jeu';
  if (s.guest && (s.guest.phase === 'arrivee' || s.guest.phase === 'depart')) return s.guest.phase === 'arrivee' ? 'arrivée de l’invité' : 'départ de l’invité';
  // 2.78.0 : un invité au studio qui n'a pas parlé depuis un moment, ou dont la série de titres est finie (g.due, guestTick).
  if (s.guest && s.guest.phase === 'passage' && s.guest.due) return 'l’invité reprend la parole';
  return '';
}
// La décision pour l'enchaînement vers t, sans rien changer. silent : enchaînements muets juste avant.
function iaDecide(s, idx, t, silent) {
  const d = iaStep(s, t);
  let why = d ? 'conducteur' : 'sans conducteur';
  // Sans conducteur (pas encore arrivé, ou l'IA n'a pas répondu) : un titre sur trois.
  let talk = d ? d.talk : silent >= 2;
  let must = iaMust(s, t);
  // 2.79.0 : la série de titres d'un invité (guestRunLeft : combien doivent encore commencer avant qu'il parle). step :
  // le rang de cet enchaînement, 1 pour le prochain (l'onglet En cours regarde plus loin).
  const run = guestRunLeft(s);
  if (run && !must) {
    const step = Math.max(1, idx - (s.transitions || 0));
    if (step <= run && silent < IA_MAX_SILENT) return { kind: null, why: 'série de titres avant que l’invité reprenne la parole', d };
    if (step === run + 1) must = 'l’invité reprend la parole';
  }
  if (!talk && must) { talk = true; why = must; }
  if (!talk && silent >= IA_MAX_SILENT) { talk = true; why = 'garde-fou'; }
  if (!talk) return { kind: null, why, d };
  // La forme : celle du conducteur en carte blanche ; sinon la part d'interludes (rythme naturel), comme ailleurs.
  let kind;
  if (iaFree() && d && d.talk) kind = d.form === 'interlude' ? 'interlude' : 'talkover';
  else { const r = rhythmOf(s); kind = r.every && idx >= r.il ? 'interlude' : 'talkover'; }
  return { kind, why, d };
}
function iaKind(s, idx, reason, peek, nextTrack) {
  conducteurEnsure(s);
  if (idx === 0) return 'intro';
  const st = iaState(s);
  const dec = iaDecide(s, idx, nextTrack, st.silent);
  // Titre passé, illisible ou remplacé : l'intervention prévue attend le prochain enchaînement.
  if (SKIP_REASONS.includes(reason)) {
    if (dec.kind && !peek) s.pendingKind = betterKind(s.pendingKind, dec.kind);
    return null;
  }
  let k = betterKind(dec.kind, s.pendingKind);
  if (!peek) {
    s.pendingKind = null;
    // Un interlude dit : le suivant est tiré plus loin (la part d'interludes, en formule).
    if (k === 'interlude') { const r = rhythmOf(s); if (r.every) r.il = idx + drawIlGap(r.every); }
    if (dec.why !== 'conducteur' && dec.kind) dlog('annonce', 'conducteur : intervention placée par Mood DJ (' + dec.why + ')', { pour: nextTrack ? nextTrack.title : '', muets_avant: st.silent });
  }
  if (changeFor(s, nextTrack)) k = betterKind(k, 'talkover');
  return k;
}
// Un enchaînement réel : il compte pour le garde-fou, et le conducteur suivant le connaîtra.
function iaNote(s, idx, t, k) {
  const st = iaState(s);
  st.silent = idx === 0 || k ? 0 : st.silent + 1;
  if (idx === 0 || !t) return;
  const d = iaStep(s, t);
  st.past = st.past.concat([{ title: t.title, artist: t.artist, kind: k || '', cat: k && d && d.talk ? d.cat || '' : '' }]).slice(-10);
}
// « Prochaine intervention » de l'onglet En cours, d'après le conducteur.
function iaNextText(s) {
  const st = iaState(s);
  let silent = st.silent;
  for (let k = 1; k <= Math.min(8, s.queue.length); k++) {
    const t = s.queue[k - 1];
    const dec = iaDecide(s, s.transitions + k, t, silent);
    if (dec.kind) {
      // Écrit directement dans les deux langues : un nombre au milieu de la phrase (voir tr()).
      const il = dec.kind === 'interlude';
      const ai = dec.why === 'conducteur';
      return inLang('Prochaine intervention : ' + (il ? 'un interlude' : 'une annonce') + (k === 1 ? ' au prochain titre' : ' dans ' + k + ' titres') + (ai ? ' (choix de l’IA).' : '.'),
        'Next segment: ' + (il ? 'an interlude' : 'an announcement') + (k === 1 ? ' at the next track' : ' in ' + k + ' tracks') + (ai ? ' (the AI’s choice).' : '.'));
    }
    silent++;
  }
  return st.fetching ? "Prochaine intervention : l'IA prépare son conducteur." : "Prochaine intervention : au choix de l'IA.";
}
// Demande le conducteur des prochains enchaînements quand il en reste moins de deux d'avance.
function conducteurEnsure(s) {
  if (!iaMode() || !s || s !== session || s.demo || !s.queue || s.status === 'ended' || s.finishing) return;
  const st = iaState(s);
  const mode = iaFree() ? 'libre' : 'formule';
  if (st.mode && st.mode !== mode) { st.steps = {}; st.mode = ''; }
  if (st.fetching || Date.now() - st.failAt < 60000) return;
  const q = s.queue;
  let ahead = 0;
  while (ahead < q.length && iaStep(s, q[ahead])) ahead++;
  const todo = q.slice(ahead, ahead + IA_BLOCK);
  // Rien à prévoir, assez d'avance, ou presque rien d'arrivé dans la file (on attend qu'elle se remplisse).
  if (!todo.length || ahead >= 2 || (ahead === 1 && todo.length < 3)) return;
  st.fetching = true;
  conducteurFetch(s, st, mode, q.slice(0, ahead), todo).catch((e) => { st.failAt = Date.now(); dlog('annonce', 'conducteur impossible : ' + e.message); })
    .finally(() => { st.fetching = false; });
}
async function conducteurFetch(s, st, mode, before, todo) {
  // Ce qui est déjà prévu compte comme passé : le garde-fou part du bon compte.
  let silent = st.silent;
  const planned = before.map((t) => { const d = iaStep(s, t); silent = d && d.talk ? 0 : silent + 1; return { title: t.title, artist: t.artist, kind: d && d.talk ? (mode === 'libre' && d.form === 'interlude' ? 'interlude' : 'annonce') : '', cat: d && d.talk ? d.cat || '' : '', planned: true }; });
  const tp = timeParts(new Date());
  const r = await withTimeout(claude('conducteur', {
    mode, duo: duoOnAir(), ambiance: plainLabel(s.sel), moment: momentKnown(s) ? C.momentById(s.sel.moment).label : '', time: tp.time, done: onceDone(s),
    silent, maxSilent: IA_MAX_SILENT, games: !!(settings.claudeAnnounce && hasKey && !s.hook),
    past: st.past.slice(-8).map((x) => ({ title: x.title, artist: x.artist, kind: x.kind ? (x.kind === 'interlude' ? 'interlude' : 'annonce') : '', cat: x.cat })).concat(planned),
    tracks: todo.map((t) => ({ title: t.title, artist: t.artist, year: t.year || 0, energy: t.energy || 3, must: iaMust(s, t) }))
  }), aiTimeout(25000));
  if (session !== s) return;
  const steps = (r && Array.isArray(r.steps)) ? r.steps : [];
  if (!steps.length) throw new Error('aucun conducteur rendu');
  st.mode = mode;
  const shown = [];
  todo.forEach((t, i) => {
    const x = steps.find((y) => y.i === i + 1);
    if (!x) return;
    st.steps[t.key] = { talk: !!x.talk, form: x.form === 'interlude' ? 'interlude' : 'annonce', cat: IA_CATS.includes(x.cat) ? x.cat : '', idea: noCoeur(x.idea).slice(0, 160) };
    shown.push(t.title + ' : ' + (x.talk ? (mode === 'libre' ? (x.form === 'interlude' ? 'interlude' : 'annonce') + (x.cat ? ', ' + x.cat : '') : 'parole') + (x.idea ? ' (' + x.idea + ')' : '') : 'musique seule'));
  });
  // Les décisions des titres qui ne sont plus dans la file sont oubliées.
  const keep = new Set(s.queue.map((t) => t.key).concat(s.current ? [s.current.key] : []));
  for (const k of Object.keys(st.steps)) if (!keep.has(k)) delete st.steps[k];
  dlog('annonce', 'conducteur', { mode, muets_avant: silent, enchainements: shown });
  render();
}

// ------------------------------------------- rythme « naturel »
// Au lieu de tomber pile tous les N titres, la prochaine intervention est tirée au sort dans une
// fourchette autour du réglage (même moyenne) : annonce tous les 2 à 4 titres au lieu de 3, interlude
// tous les 3 à 5 au lieu de 4 (25 %), tous les 2 ou 3 (50 %), programme de 2 à 4 titres. Le tirage est fait d'avance : En cours sait quand tombe la suivante, et les titres
// annoncés au programme sont verrouillés (lockedCount).
const naturalRhythm = () => settings.rhythm !== 'regulier';
const IL_GAPS = { 50: [2, 2, 3], 25: [3, 4, 5] };
const TALK_GAPS = [2, 3, 4];
const drawGap = (a) => a[Math.floor(Math.random() * a.length)];
// Écart jusqu'au prochain interlude, pour une part p (en %) : tiré autour de la moyenne 100 / p, jamais moins de 2.
function drawIlGap(p) {
  if (IL_GAPS[p]) return drawGap(IL_GAPS[p]);
  const g = 100 / p;
  return Math.max(2, Math.round(g + (Math.random() * 2 - 1) * Math.max(1, g / 4)));
}
// Rythme régulier : l'interlude tombe à rang fixe, pour n'importe quelle part (25 % : rangs 4, 8, 12 ; 30 % : 4, 7, 10).
const ilAt = (idx, p) => p > 0 && idx > 0 && Math.floor(idx * p / 100) > Math.floor((idx - 1) * p / 100);
// r.every : la part des interludes (en %) au moment du dernier tirage ; r.il : le rang du prochain.
function rhythmOf(s) {
  if (!s.rhythm) s.rhythm = { talk: 3, il: oneIn(ilPct()), every: ilPct(), progLen: 3 };
  const r = s.rhythm;
  // Réglage des interludes changé en cours d'émission : nouveau tirage à partir de maintenant.
  if (r.every !== ilPct()) { r.every = ilPct(); r.il = r.every ? (s.transitions || 0) + drawIlGap(r.every) : 0; }
  return r;
}
const interludeDue = (s, idx) => {
  if (!naturalRhythm()) return ilAt(idx, ilPct());
  const r = rhythmOf(s);
  return !!(r.every && idx >= r.il);
};
// Après l'enchaînement « idx » (jamais en simple coup d'œil) : on tire les prochains écarts.
function advanceRhythm(s, idx, didInterlude, didTalk) {
  if (!naturalRhythm()) return;
  const r = rhythmOf(s);
  if (didInterlude) {
    r.il = idx + drawIlGap(r.every || 25);
    if (r.talk <= idx + 1) r.talk = idx + 2;
  }
  if (didTalk) {
    r.talk = idx + drawGap(TALK_GAPS);
    // Jamais un interlude collé juste après une annonce.
    if (r.every && r.il === idx + 1) r.il++;
  }
}
// Longueur du prochain programme (titres présentés d'un coup).
function programmeMax(s) {
  if (!naturalRhythm() || !s) return 3;
  return rhythmOf(s).progLen || 3;
}
function drawProgLen(s) {
  if (!naturalRhythm()) return;
  // En « À chaque titre », 3 ou parfois 4 (un deuxième moment de culture) ; sinon 2 à 4.
  rhythmOf(s).progLen = settings.radioFreq === 'every' ? drawGap([3, 3, 4]) : drawGap([2, 3, 4]);
}

function dueKind(s, idx, peek) {
  if (naturalRhythm()) {
    const r = rhythmOf(s);
    const il = interludeDue(s, idx);
    let kind = null;
    let talk = false;
    if (il) kind = 'interlude';
    else if (settings.radioFreq === 'every') kind = 'talkover';
    else if (settings.radioFreq === 'change') {
      const x = s.announceNext;
      if (!peek) s.announceNext = false;
      kind = x ? 'talkover' : null;
    } else if (idx >= r.talk) { kind = 'talkover'; talk = true; }
    if (il && settings.radioFreq === 'third' && idx >= r.talk) talk = true;
    if (!peek) advanceRhythm(s, idx, il, talk);
    return kind;
  }
  if (ilAt(idx, ilPct())) return 'interlude';
  if (settings.radioFreq === 'every') return 'talkover';
  if (settings.radioFreq === 'change') {
    const r = s.announceNext;
    if (!peek) s.announceNext = false;
    return r ? 'talkover' : null;
  }
  return idx % 3 === 0 ? 'talkover' : null;
}

function timeParts(d) {
  const hh = d.getHours();
  const mm = d.getMinutes();
  const time = hh + ' h' + (mm ? ' ' + String(mm).padStart(2, '0') : '');
  const part = hh < 5 ? 'nuit' : hh < 12 ? 'matin' : hh < 14 ? 'midi' : hh < 18 ? 'après-midi' : hh < 23 ? 'soirée' : 'nuit';
  const greet = hh >= 5 && hh < 18 ? 'Bonjour' : 'Bonsoir';
  const timeEn = (hh % 12 || 12) + (mm ? ':' + String(mm).padStart(2, '0') : '') + (hh < 12 ? ' AM' : ' PM');
  const greetEn = hh >= 5 && hh < 12 ? 'Good morning' : hh >= 12 && hh < 18 ? 'Good afternoon' : 'Good evening';
  return { time, part, greet, timeEn, greetEn };
}

// 2.77.5 (journal du 24 décembre : personne ne disait qu'on était le 24 décembre) : la date du jour et les grandes fêtes.
// Les jours fériés et les fêtes propres à la France seulement si la station y est (settings.hostCities).
const DATE_DAYS = ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi'];
const DATE_MONTHS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
const FEASTS = { '1-1': 'le jour de l’An', '14-2': 'la Saint-Valentin', '1-4': 'le 1er avril', '31-10': 'Halloween', '24-12': 'le réveillon de Noël', '25-12': 'le jour de Noël', '31-12': 'le réveillon du Nouvel An' };
const FEASTS_FR = { '6-1': 'l’Épiphanie', '2-2': 'la Chandeleur', '1-5': 'le 1er mai, férié', '8-5': 'le 8 mai, férié', '21-6': 'la fête de la Musique', '14-7': 'le 14 juillet, fête nationale', '15-8': 'le 15 août, férié', '1-11': 'la Toussaint, fériée', '11-11': 'le 11 novembre, férié' };
// Dimanche de Pâques (calendrier grégorien), en { month, day }.
function easterOf(y) {
  const a = y % 19, b = Math.floor(y / 100), c = y % 100, d = Math.floor(b / 4), e = b % 4;
  const g = Math.floor((8 * b + 13) / 25), h2 = (19 * a + b - d - g + 15) % 30, i = Math.floor(c / 4), k = c % 4;
  const l = (32 + 2 * e + 2 * i - h2 - k) % 7, m = Math.floor((a + 11 * h2 + 22 * l) / 451), n = h2 + l - 7 * m + 114;
  return { month: Math.floor(n / 31), day: (n % 31) + 1 };
}
function dateParts(d) {
  const day = d.getDate();
  const month = d.getMonth() + 1;
  const fr = !settings.hostCities || !settings.hostCities.country ? radioLang() === 'fr' : settings.hostCities.country === 'France';
  const key = day + '-' + month;
  const ea = easterOf(d.getFullYear());
  const since = Math.round((Date.UTC(d.getFullYear(), month - 1, day) - Date.UTC(d.getFullYear(), ea.month - 1, ea.day)) / 86400000);
  const feast = FEASTS[key] || (fr && FEASTS_FR[key]) || (since === 0 ? 'le dimanche de Pâques' : fr && since === 1 ? 'le lundi de Pâques, férié' : fr && since === 39 ? 'le jeudi de l’Ascension, férié' : fr && since === 50 ? 'le lundi de Pentecôte' : '');
  // Ce qui approche ou vient de passer, en décembre et au tout début de l'année.
  const near = feast ? '' : month === 12 && day < 24 ? 'Noël est dans ' + (25 - day) + ' jours' : month === 12 ? 'entre Noël et le Nouvel An' : month === 1 && day <= 7 ? 'les premiers jours de l’année' : '';
  return { date: DATE_DAYS[d.getDay()] + ' ' + (day === 1 ? '1er' : day) + ' ' + DATE_MONTHS[month - 1], feast, near };
}

function trendOf(prev, next) {
  if (!prev) return '';
  const d = (next.energy || 3) - (prev.energy || 3);
  return d >= 1 ? 'monte' : d <= -1 ? 'redescend' : 'reste stable';
}

let weatherCache = { city: '', at: 0, data: null };
// 2.71.2 : une prévision (w.later : la suite de la journée ; w.days : demain, après-demain), dite en une phrase.
const wxRange = (x, en) => (x.min === x.max ? x.min + (en ? ' degrees' : ' degrés') : (en ? 'from ' + x.min + ' to ' + x.max + ' degrees' : 'de ' + x.min + ' à ' + x.max + ' degrés'));
// Le risque de pluie, seulement quand le temps annoncé est sec et que le risque est réel.
const wxRain = (x, en) => (x.rain >= 40 && !(x.code >= 51) ? (en ? ', ' + x.rain + '% chance of rain' : ', risque de pluie ' + x.rain + ' %') : '');
const wxPart = (x, en) => (en ? x.descEn : x.desc) + ', ' + wxRange(x, en) + wxRain(x, en);
function fmtWeather(w, when) {
  if (!w) return '';
  const now = w.temp + ' degrés à ' + w.city + (w.desc ? ', ' + w.desc : '');
  const d = w.days || [];
  // Le même temps tout à l'heure : « pareil », plutôt que de répéter la description.
  if (when === 'today' && w.later) return now + ' ; ' + w.later.label + ', ' + (w.later.desc === w.desc ? 'pareil, ' + wxRange(w.later) + wxRain(w.later) : wxPart(w.later));
  if ((when === 'tomorrow' || when === 'days') && d[0]) {
    const first = 'demain ' + d[0].day + ' à ' + w.city + ', ' + wxPart(d[0]);
    return when === 'days' && d[1] ? first + ' ; ' + d[1].day + ', ' + wxPart(d[1]) : first;
  }
  return now;
}
function fmtWeatherEn(w, when) {
  if (!w) return '';
  const now = w.temp + ' degrees in ' + w.city + (w.descEn ? ', ' + w.descEn : '');
  const d = w.days || [];
  if (when === 'today' && w.later) return now + '; ' + w.later.labelEn + ', ' + (w.later.descEn === w.descEn ? 'more of the same, ' + wxRange(w.later, true) + wxRain(w.later, true) : wxPart(w.later, true));
  if ((when === 'tomorrow' || when === 'days') && d[0]) {
    const first = 'tomorrow, ' + d[0].dayEn + ', in ' + w.city + ': ' + wxPart(d[0], true);
    return when === 'days' && d[1] ? first + '; ' + d[1].dayEn + ': ' + wxPart(d[1], true) : first;
  }
  return now;
}
async function weatherData() {
  const city = (settings.weatherCity || '').trim();
  if (!city) return null;
  if (weatherCache.city === city && Date.now() - weatherCache.at < 30 * 60e3) return weatherCache.data;
  try {
    const w = await withTimeout(claude('weather', { city }), 6000);
    weatherCache = { city, at: Date.now(), data: w };
  } catch (e) {
    weatherCache = { city, at: Date.now(), data: null };
  }
  return weatherCache.data;
}
// 2.71.2 (Luc, 14 décembre : « la météo est donnée à l'instant ; ajouter le prévisionnel pour la journée en cours, le
// lendemain et le surlendemain, mais du coup espacer les points météo ») : ce que dit chaque point météo, tiré selon
// l'heure, jamais deux fois de suite le même. now : à l'instant ; today : à l'instant puis la suite de la journée ;
// tomorrow : demain ; days : demain et après-demain. Après minuit, pas de « demain » (on ne sait plus lequel).
const WEATHER_WHEN = [
  { id: 'now', w: [2, 3, 2, 1] },
  { id: 'today', w: [1, 4, 3, 2] },
  { id: 'tomorrow', w: [0, 1, 2, 4] },
  { id: 'days', w: [0, 0, 1, 2] }
];
function weatherWhen(w, hour, last, isNew) {
  if (!w) return 'now';
  const slot = hour < 5 ? 0 : hour < 12 ? 1 : hour < 18 ? 2 : 3;
  const can = { now: true, today: !!w.later, tomorrow: !!(w.days && w.days[0]), days: !!(w.days && w.days[1]) };
  // 2.77.0 : isNew(id) : cette information n'a pas déjà été dite (weatherFresh). Rien de neuf : '' (pas de météo).
  const pool = WEATHER_WHEN.filter((x) => can[x.id] && x.w[slot] > 0 && (!isNew || isNew(x.id)));
  if (isNew && !pool.length) return '';
  const fresh = pool.filter((x) => x.id !== last);
  const list = fresh.length ? fresh : pool;
  let r = Math.random() * list.reduce((n, x) => n + x.w[slot], 0);
  for (const x of list) { r -= x.w[slot]; if (r < 0) return x.id; }
  return list.length ? list[list.length - 1].id : 'now';
}
async function weatherReport(s, atMs) {
  const w = await weatherData();
  if (!w) return null;
  const v = s.variety || (s.variety = {});
  const when = weatherWhen(w, new Date(atMs || Date.now()).getHours(), v.weatherWhen, s.demo ? null : (id) => weatherFresh(w, id, atMs));
  if (!when) return { none: true };
  v.weatherWhen = when;
  return { fr: fmtWeather(w, when), en: fmtWeatherEn(w, when), when, keys: weatherKeys(w, when, atMs) };
}
// 2.71.2 : façons de dire l'heure et le nom de la station, tirées par Mood DJ, jamais les mêmes que les deux
// dernières (Luc : « X heures Y sur Mood DJ » revenait dans près d'une intervention sur quatre).
const TIME_WAYS = [
  'exacte, à la façon radio',
  'arrondie, comme on la dit entre amis (« un peu après… », « bientôt… », « … et quart »)',
  'glissée dans une phrase, en passant, pas en ouverture',
  'juste avant le titre suivant, en fin d’intervention',
  'reliée à ce que vivent les auditeurs à cette heure-ci, sans en faire une phrase à part'
];
const STATION_WAYS = [
  '« ici Mood DJ », simplement',
  '« vous êtes bien sur Mood DJ »',
  'glissé dans une phrase, en passant, pas en ouverture',
  'juste avant le titre suivant, en fin d’intervention',
  'avec le prénom de celui ou celle qui le dit, comme une signature',
  'à ta façon, sans « vous écoutez Mood DJ »'
];
function drawWay(list, v, key) {
  const used = (v[key] || []).slice(-2);
  const i = pickWhere(list.map((x, k) => k), (k) => !used.includes(k));
  const k = i === undefined ? Math.floor(Math.random() * list.length) : i;
  v[key] = used.concat([k]).slice(-2);
  return list[k];
}

const pick = (a) => a[Math.floor(Math.random() * a.length)];
// Un élément au hasard parmi ceux qui passent le test, sans tester toute la liste (2.52.1 : comparer chaque sujet à
// tous ceux déjà tirés dans l'émission coûtait trop sur de longues listes). undefined : aucun ne passe.
function pickWhere(list, ok) {
  const order = (list || []).map((x, i) => i);
  for (let i = order.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); const t = order[i]; order[i] = order[j]; order[j] = t; }
  for (const i of order) if (ok(list[i])) return list[i];
  return undefined;
}
const cap = (t) => t.charAt(0).toUpperCase() + t.slice(1);

const progNames = (list) => list.map((t) => spokenTitle(t.title) + ' de ' + t.artist);
const progText = (names) => (names.length === 2 ? names[0] + ', puis ' + names[1]
  : names.slice(0, -1).join(', puis ') + ', et pour finir ' + names[names.length - 1]);
function templateDuo(kind, c) {
  const nx = spokenTitle(c.next.title) + ', de ' + c.next.artist;
  if (c.programme) {
    const names = progNames(c.programme);
    return 'A: ' + (kind === 'intro' ? c.greet + ' à toutes et à tous ! ' + c.host + ' et ' + c.cohost + ' avec vous sur Mood DJ. ' : '') +
      'Au programme des prochaines minutes : ' + progText(names) + '.\nB: Et on commence tout de suite avec ' + names[0] + ' !';
  }
  if (kind === 'intro') {
    return 'A: ' + c.greet + ' à toutes et à tous ! ' + c.host + ' et ' + c.cohost + ' avec vous sur Mood DJ.\n' +
      'B: Au programme ' + ({ matin: 'ce matin', midi: 'ce midi', 'après-midi': 'cet après-midi', soirée: 'ce soir', nuit: 'cette nuit' }[c.part] || 'aujourd\'hui') + ' : ' + c.ambiance + '. On commence avec ' + nx + '.';
  }
  const w = c.weather ? ' ' + tplWeather(c, false) : '';
  const a = (tplTimeStation(c, false) + w).trim();
  const back = c.prev ? "C'était " + spokenTitle(c.prev.title) + ', de ' + c.prev.artist + '. ' : '';
  return 'A: ' + (a || back || 'On reste en musique.') + '\n' +
    'B: ' + (a ? back : '') + pick(['On enchaîne avec ', 'La suite, ', 'Et maintenant, ']) + nx + ' !';
}

// Les prochains titres ne changent plus quand tu modifies l'ambiance : ils sont au programme
// et leurs annonces sont prêtes. Sans programme : les 3 prochains. Avec le programme : les titres
// déjà annoncés, plus le titre qui ouvre le programme suivant (son annonce est en préparation) ; et
// quand le programme en cours est fini, tout le programme suivant, déjà préparé.
const LOCKED = 3;
function lockedCount(s) {
  if (!s || !s.queue || !programmeOn() || !s.programme) return Math.min(LOCKED, s && s.queue ? s.queue.length : LOCKED);
  const keys = s.programme.keys;
  let n = 0;
  while (n < s.queue.length && keys.includes(s.queue[n].key)) n++;
  const next = n < s.queue.length ? (n === 0 ? programmeList(s, s.queue[0]).length : 1) : 0;
  return Math.max(1, Math.min(s.queue.length, n + next));
}

// Phrases de secours quand Claude n'est pas disponible.
// Titre tel qu'on le dit à l'antenne : sans « (Remastered) », « (album ver.) », « - Live »…
function spokenTitle(title) {
  let t = String(title || '')
    .replace(/\s*[([][^)\]]*\b(remaster(ed)?|ver\.?|version|edit|mix|mono|stereo|deluxe|bonus|official|audio|video|clip|lyrics?|explicit|radio|single|album|hd|4k)\b[^)\]]*[)\]]/gi, '')
    .trim();
  const dash = t.match(/^(.*?)\s+-\s+(.*)$/);
  if (dash) {
    const a = dash[1].trim();
    const b = dash[2].trim();
    if (/remaster|version|edit|mix|live|mono|stereo|radio|single|ver\.?/i.test(b) || C.norm(a) === C.norm(b)) t = a;
  }
  return t || String(title || '');
}

function templateLine(kind, c) {
  const nx = spokenTitle(c.next.title) + ', de ' + c.next.artist;
  // 2.35 : les animateurs parlent à tous les auditeurs (« vous »), sans prénom.
  const call = '';
  if (c.programme) {
    const head = kind === 'intro' ? c.greet + ' à toutes et à tous ! Ici ' + c.host + ' sur Mood DJ, avec ' + c.ambiance + '. '
      : c.change ? "Changement d'ambiance : place à " + c.change.to + ' ! ' : '';
    return head + 'Au programme des prochaines minutes : ' + progText(progNames(c.programme)) + '. On commence tout de suite !';
  }
  if (kind === 'intro') {
    return pick([
      c.greet + ' à toutes et à tous ! Ici ' + c.host + ' sur Mood DJ. Au programme : ' + c.ambiance + '. On commence avec ' + nx + '.',
      c.greet + ", c'est " + c.host + '. Installez-vous, on part sur ' + c.ambiance + ', et ça commence avec ' + nx + '.'
    ]);
  }
  if (kind === 'interlude') {
    const w = c.weather ? ' ' + tplWeather(c, false) : '';
    const back = c.prev ? pick(["C'était " + spokenTitle(c.prev.title) + ', de ' + c.prev.artist + '.', "Vous venez d'écouter " + c.prev.artist + '.']) : '';
    const ts = tplTimeStation(c, false);
    return pick([
      ts + w + ' ' + back + ' ' + cap(call + 'on enchaîne avec ' + nx + '.'),
      back + ' ' + ts + w + ' ' + cap(call + "la suite, c'est " + nx + '.')
    ]).replace(/\s+/g, ' ').trim();
  }
  const lead = c.trend === 'monte' ? pick(["on monte d'un cran avec ", 'ça accélère avec ', "on remet de l'énergie avec "])
    : c.trend === 'redescend' ? pick(['on redescend en douceur avec ', 'un peu de calme avec ', 'on respire un peu avec '])
      : pick(['on reste dans le même esprit avec ', 'on continue avec ', 'place à ']);
  const tag = Math.random() < 0.25 ? " C'est " + c.host + ' sur Mood DJ.' : '';
  if (c.change) return "Changement d'ambiance : place à " + c.change.to + ' ! ' + cap(call + 'on commence avec ' + c.next.artist + ', ' + spokenTitle(c.next.title) + '.');
  return cap(call + lead + c.next.artist + ', ' + spokenTitle(c.next.title) + '.') + tag;
}

// Phrases toutes faites en anglais (radio dans une autre langue que le français).
const progNamesEn = (list) => list.map((t) => spokenTitle(t.title) + ' by ' + t.artist);
// 2.71.2 (pour les deux langues) : dans les textes de secours aussi, l'heure et le nom de la station sont deux phrases, dites de plusieurs
// façons, et seulement quand le plan les demande (sayStation absent : textes d'avant, la station reste dite).
function tplTimeStation(c, en) {
  const out = [];
  if (c.sayStation !== false) {
    out.push(en ? pick(["You're listening to Mood DJ" + (c.host ? ' with ' + c.host : '') + '.', 'This is Mood DJ.', "You're tuned to Mood DJ."])
      : pick(['Vous écoutez Mood DJ' + (c.host ? ' avec ' + c.host : '') + '.', 'Ici Mood DJ.', 'Vous êtes bien sur Mood DJ.']));
  }
  if (c.sayTime !== false && (en ? c.timeEn : c.time)) {
    out.push(en ? pick(["It's " + c.timeEn + '.', 'The time: ' + c.timeEn + '.']) : pick(['Il est ' + c.time + '.', "À l'horloge : " + c.time + '.']));
  }
  return out.join(' ');
}
// La météo des textes de secours : à l'instant (« Dehors, … »), ou une prévision (« Côté météo, … »).
const tplWeather = (c, en) => (c.weatherWhen && c.weatherWhen !== 'now'
  ? (en ? 'Weather-wise, ' + c.weatherEn + '.' : 'Côté météo, ' + c.weather + '.')
  : (en ? 'Outside, ' + c.weatherEn + '.' : 'Dehors, ' + c.weather + '.'));
const progTextEn = (names) => (names.length === 2 ? names[0] + ', then ' + names[1]
  : names.slice(0, -1).join(', then ') + ', and to finish, ' + names[names.length - 1]);
const PART_EN = { matin: 'this morning', midi: 'this lunchtime', 'après-midi': 'this afternoon', soirée: 'tonight', nuit: 'tonight' };
function templateDuoEn(kind, c) {
  const nx = spokenTitle(c.next.title) + ', by ' + c.next.artist;
  const hi = c.greetEn + ', everyone! ' + c.host + ' and ' + c.cohost + ' with you on Mood DJ.';
  if (c.programme) {
    const names = progNamesEn(c.programme);
    return 'A: ' + (kind === 'intro' ? hi + ' ' : '') + 'Coming up in the next few minutes: ' + progTextEn(names) + '.\nB: And we start right now with ' + names[0] + '!';
  }
  if (kind === 'intro') {
    return 'A: ' + hi + '\nB: On the menu ' + (PART_EN[c.part] || 'today') + ': ' + c.ambianceEn + '. We start with ' + nx + '.';
  }
  const w = c.weatherEn ? ' ' + tplWeather(c, true) : '';
  const a = (tplTimeStation(c, true) + w).trim();
  const back = c.prev ? 'That was ' + spokenTitle(c.prev.title) + ', by ' + c.prev.artist + '. ' : '';
  return 'A: ' + (a || back || 'More music coming up.') + '\n' +
    'B: ' + (a ? back : '') + pick(['Up next, ', 'Coming up, ', 'And now, ']) + nx + '!';
}
function templateLineEn(kind, c) {
  const nx = spokenTitle(c.next.title) + ', by ' + c.next.artist;
  const call = '';
  const changeTo = c.change ? c.change.toEn || c.change.to : '';
  if (c.programme) {
    const head = kind === 'intro' ? c.greetEn + ', everyone! This is ' + c.host + ' on Mood DJ, with ' + c.ambianceEn + '. '
      : c.change ? 'Change of mood: here comes ' + changeTo + '! ' : '';
    return head + 'Coming up in the next few minutes: ' + progTextEn(progNamesEn(c.programme)) + '. Let\'s get started!';
  }
  if (kind === 'intro') {
    return pick([
      c.greetEn + ', everyone! This is ' + c.host + ' on Mood DJ. On the menu: ' + c.ambianceEn + '. We start with ' + nx + '.',
      c.greetEn + ", it's " + c.host + '. Make yourselves comfortable, we\'re going for ' + c.ambianceEn + ', starting with ' + nx + '.'
    ]);
  }
  if (kind === 'interlude') {
    const w = c.weatherEn ? ' ' + tplWeather(c, true) : '';
    const back = c.prev ? pick(['That was ' + spokenTitle(c.prev.title) + ', by ' + c.prev.artist + '.', 'You just heard ' + c.prev.artist + '.']) : '';
    const ts = tplTimeStation(c, true);
    return pick([
      ts + w + ' ' + back + ' ' + cap(call + 'up next, ' + nx + '.'),
      back + ' ' + ts + w + ' ' + cap(call + "here's what's next: " + nx + '.')
    ]).replace(/\s+/g, ' ').trim();
  }
  const lead = c.trend === 'monte' ? pick(["let's turn it up a notch with ", 'picking up the pace with ', 'more energy now with '])
    : c.trend === 'redescend' ? pick(["let's bring it down gently with ", 'a little calm now with ', 'time to breathe with '])
      : pick(['staying in the same mood with ', 'carrying on with ', 'here comes ']);
  const tag = Math.random() < 0.25 ? ' This is ' + c.host + ' on Mood DJ.' : '';
  if (c.change) return 'Change of mood: here comes ' + changeTo + '! ' + cap(call + 'we start with ' + c.next.artist + ', ' + spokenTitle(c.next.title) + '.');
  return cap(call + lead + c.next.artist + ', ' + spokenTitle(c.next.title) + '.') + tag;
}

function b64ToBuffer(b64) {
  const bin = atob(b64);
  const u = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i);
  return u.buffer;
}

// ------------------------------------------------- variété des annonces
// Chaque prise de parole reçoit un « angle » tiré au sort (sans reprendre les derniers),
// l'heure et la météo ne reviennent que de temps en temps, et les mots déjà trop entendus
// sont signalés à Claude pour qu'il les évite.
const ANGLES_DUO = [
  { id: 'chambre', w: 3, txt: "L'un des deux chambre gentiment l'autre (ses goûts musicaux, sa façon d'annoncer, une petite manie d'animateur) ; l'autre se défend avec humour, puis l'un des deux lance le titre suivant." },
  { id: 'debat', w: 3, prev: true, txt: "Petit désaccord amical sur le titre qu'on vient d'écouter : l'un adore, l'autre est moins convaincu, chacun défend son avis en une phrase, puis ils lancent le suivant. Si tu ne connais pas précisément ce morceau, reste sur le ressenti et l'usage, sans décrire un instrument ni un passage." },
  { id: 'devinette', w: 2, facts: 'next', txt: "A fait deviner le titre suivant à B avec un indice sur l'artiste ou l'ambiance du morceau ; B tente une réponse, juste ou drôlement à côté, puis A dévoile le titre et l'artiste." },
  { id: 'anecdote', w: 2, facts: 'next', txt: "L'un raconte l'histoire vraie du titre suivant (pourquoi ou pour qui il a été écrit, à quelle occasion, ce qu'il raconte vraiment) ou une anecdote sur son groupe ; l'autre relance avec une question, une surprise ou une vanne, le premier complète, puis ils lancent le titre." },
  { id: 'anecdote_prev', w: 2, facts: 'prev', txt: "Ils reviennent sur le titre qu'on vient d'écouter en racontant son histoire vraie (pourquoi il a été écrit, pour quel événement, ce qu'il raconte) ou une anecdote sur son groupe ; l'autre réagit et relance, puis ils lancent le suivant." },
  { id: 'anecdote_oeuvre', w: 2, facts: 'next', txt: "Si les fiches disent que le titre suivant apparaît dans un film, une série, un animé, un jeu vidéo, une pub célèbre, ou qu'il a marqué un événement (cérémonie, compétition sportive, concert historique), l'un le raconte et l'autre réagit ; sinon, ils racontent l'histoire du morceau. Puis ils le lancent." },
  { id: 'anecdote_culture', w: 2, facts: 'genre', txt: "Un moment de culture musicale sur le style qu'on écoute : ses origines, un lieu ou une époque mythique, un pionnier, un instrument, son lien avec le cinéma, les séries ou les animés… L'un raconte, l'autre réagit, puis ils lancent le titre suivant." },
  { id: 'anecdote_samples', share: 0.6, facts: 'next', txt: "Si les fiches parlent d'un sample, d'un emprunt ou d'une reprise célèbre (le titre suivant a été samplé ou repris, ou c'est lui-même une reprise plus connue que l'original), l'un le raconte et l'autre réagit ; sinon, ils racontent l'histoire du morceau. Puis ils le lancent." },
  { id: 'anecdote_studio', share: 0.6, facts: 'next', txt: "Les coulisses de l'enregistrement du titre suivant, d'après les fiches : une prise unique, un accident gardé au mixage, un instrument bricolé, un son devenu célèbre… L'un raconte, l'autre s'étonne ; sinon, l'histoire du morceau. Puis ils le lancent." },
  { id: 'anecdote_instrument', share: 0.6, facts: 'next', txt: "Un instrument ou un matériel de légende du groupe suivant (une guitare, un orgue, une batterie, un ampli), d'après les fiches ; sinon une anecdote sur le groupe. L'autre réagit, puis ils lancent le titre." },
  { id: 'anecdote_nom', share: 0.6, facts: 'next', txt: "L'origine du nom du groupe suivant, du titre ou de son album, ou l'histoire de sa pochette, d'après les fiches ; sinon une anecdote sur le groupe. L'autre réagit, puis ils lancent le titre." },
  { id: 'anecdote_revanche', share: 0.6, facts: 'next', txt: "Si les fiches le disent : un échec devenu succès pour le titre suivant ou son groupe (refusé par les maisons de disques, flop à sa sortie puis culte, sauvé de justesse) ; sinon l'histoire du morceau. L'autre réagit, puis ils le lancent." },
  { id: 'anecdote_epoque', share: 0.6, facts: 'next', year: true, txt: "Retour sur l'année de sortie du titre suivant : un fait marquant et certain de cette année-là (actualité, mode, technologie, autre tube), relié au morceau si possible. L'autre réagit, puis ils lancent le titre." },
  { id: 'anecdote_lien', share: 0.6, facts: 'both', txt: "Un vrai lien entre l'artiste qu'on vient d'écouter et le suivant, d'après les fiches (un membre en commun, une première partie, une influence avouée, le même producteur, la même ville) ; à défaut, un point commun réel (époque, ville, style). Puis ils lancent le titre." },
  { id: 'lien', w: 2, prev: true, txt: "Ils trouvent un lien amusant ou inattendu entre le titre écouté et le suivant (l'ambiance, l'énergie, le thème, les titres eux-mêmes), sans inventer de fait sur les artistes, puis lancent le suivant." },
  { id: 'vanne', w: 2, txt: "Une vanne bon enfant sur le style musical, ses clichés ou le titre du morceau suivant ; l'autre surenchérit, puis l'un des deux annonce le titre." },
  { id: 'reaction', w: 2, facts: 'prev', txt: "Ils réagissent à chaud au titre qu'on vient d'écouter, avec des avis différents, puis enchaînent sur le suivant. Si tu ne connais pas précisément ce morceau, reste sur le ressenti et l'usage, sans décrire un instrument ni un passage." },
  { id: 'auditeur', w: 1, txt: "Ils s'adressent directement aux auditeurs, à tous ceux qui écoutent, d'une question complice ou d'une consigne lancée à la cantonade, puis lancent le titre." },
  // Nouveaux types de discussion autour de la musique (2.35).
  { id: 'mode_emploi', w: 2, txt: "Le mode d'emploi du titre suivant : l'un donne, avec le sérieux d'une notice, la façon de l'écouter ; l'autre ajoute une consigne ou en conteste une. Puis ils le lancent." },
  { id: 'defi', w: 1.5, txt: "L'un lance à l'autre un petit défi à tenir pendant le titre suivant ; l'autre relève, négocie ou triche déjà. Puis ils lancent le titre." },
  { id: 'aveu', w: 2, txt: "L'un fait un petit aveu musical, sans prétendre avoir rencontré un artiste ni assisté à un concert précis ; l'autre réagit selon son caractère (compatit, se moque gentiment, ou avoue pire). Puis ils lancent le titre suivant." },
  { id: 'coulisses', w: 1.5, prev: true, txt: "Ils racontent ce qui s'est passé dans le studio pendant le titre qu'on vient d'écouter ; l'un accuse, l'autre nie, confirme ou en rajoute. Puis ils lancent le suivant." },
  { id: 'teaser', w: 1.5, txt: "Ils font monter l'envie du titre suivant sans le nommer tout de suite ; l'autre s'impatiente ou essaie de deviner ; puis ils le nomment et le lancent." },
  { id: 'verdict', w: 1.5, prev: true, txt: "Chacun donne sa note sur dix au titre qu'on vient d'écouter et la justifie en quelques mots : des notes généreuses (on ne descend jamais un titre de la programmation), mais jamais la même. Puis ils lancent le suivant." },
  { id: 'question', w: 2, txt: "L'un pose à l'autre une question personnelle sur son rapport à la musique ; l'autre répond franchement en une ou deux phrases (sans faux souvenir avec un vrai artiste), puis retourne la question ou lance le titre suivant." },
  { id: 'jeu', game: true, facts: 'next', txt: "Un vrai ou faux express sur le titre suivant ou son artiste, tiré des fiches : l'un affirme, l'autre parie, et la réponse tombe tout de suite (détails plus bas) ; puis ils lancent le titre." },
  { id: 'bavardage', w: 2, txt: "Un moment de bavardage, hors musique : ils parlent d'autre chose, comme deux collègues entre deux disques, en quelques répliques légères et sans chercher la vanne à tout prix ; puis l'un des deux revient à la musique et lance le titre suivant." },
  { id: 'rappel', w: 1, history: true, txt: "Ils rebondissent sur une remarque d'une annonce précédente (voir la liste) comme un running gag, puis passent au titre suivant." },
  // 2.77.0 : des rubriques (Luc, 16 décembre : « du style « le savais-tu » »), chacune avec son nom à l'antenne
  // (rubriqueFor) et un réglage (RUBRIQUES, mdj-jeux.js).
  { id: 'anecdote_saviez', share: 0.8, facts: 'next', rub: 'saviez', txt: "Rubrique « Le saviez-vous ? » : l'un l'annonce, puis donne UN fait surprenant et vrai sur le titre suivant ou son artiste, tiré des fiches et pas encore raconté (pas l'anecdote la plus connue) ; l'autre réagit (n'y croit pas, demande un détail, en tire une conclusion idiote), puis ils lancent le titre." },
  { id: 'anecdote_metier', share: 0.6, facts: 'genre', rub: 'metier', txt: "Rubrique « Le mot du métier » : l'un explique en deux phrases un mot de la musique (un instrument, une technique, un terme de studio ou de scène) lié au style ou au titre suivant, d'après les fiches ; l'autre le reformule avec ses mots, juste ou de travers, puis ils lancent le titre." },
  { id: 'anecdote_chiffre', share: 0.5, facts: 'next', rub: 'chiffre', txt: "Rubrique « Le chiffre » : l'un donne UN chiffre tiré des fiches sur le titre suivant ou son artiste (une année, une durée, une place dans un classement, un nombre de ventes, de semaines, de musiciens) et ce qu'il raconte ; l'autre réagit, puis ils lancent le titre. Si les fiches n'ont aucun chiffre sûr, un fait vrai à la place, sans annoncer de chiffre." },
  { id: 'pitch', w: 1.2, rub: 'pitch', txt: "Rubrique « Le pitch » : l'un raconte le titre suivant comme la bande-annonce d'un film, en deux phrases (le héros, l'enjeu), d'après son titre et ce que les fiches disent de son sujet, sans citer les paroles ni inventer de fait sur l'artiste ; l'autre donne le genre du film ou son casting idéal, puis ils lancent le titre." }
];
const ANGLES_SOLO = [
  { id: 'sobre', w: 3, txt: "Annonce simple et efficace : le titre et l'artiste, avec une touche personnelle." },
  { id: 'reaction', w: 2, txt: "Un mot à chaud sur le titre qu'on vient d'écouter, puis le suivant." },
  { id: 'teaser', w: 2, txt: "Donne envie du titre suivant avec une image ou une sensation, puis nomme-le." },
  { id: 'lien', w: 2, txt: "Un lien rapide entre le titre écouté et le suivant." },
  { id: 'anecdote', w: 1, facts: 'next', txt: "Raconte l'histoire vraie du titre suivant (pourquoi ou pour qui il a été écrit, à quelle occasion) ou une anecdote sur son artiste, puis annonce-le." },
  { id: 'anecdote_prev', w: 1, facts: 'prev', txt: "Raconte l'histoire vraie du titre qu'on vient d'écouter (pourquoi il a été écrit, pour quel événement) ou une anecdote sur son groupe, puis annonce le suivant." },
  { id: 'anecdote_oeuvre', w: 1, facts: 'next', txt: "Si les fiches disent que le titre suivant apparaît dans un film, une série, un animé, un jeu vidéo ou qu'il a marqué un événement, raconte-le ; sinon, raconte son histoire. Puis annonce-le." },
  { id: 'anecdote_culture', w: 1, facts: 'genre', txt: "Un fait de culture musicale sur le style qu'on écoute (ses origines, un pionnier, un lieu mythique, son lien avec le cinéma ou les séries), puis annonce le titre suivant." },
  { id: 'anecdote_samples', share: 0.6, facts: 'next', txt: "Si les fiches parlent d'un sample, d'un emprunt ou d'une reprise célèbre du titre suivant, raconte-le ; sinon raconte son histoire. Puis annonce-le." },
  { id: 'anecdote_studio', share: 0.6, facts: 'next', txt: "Raconte les coulisses de l'enregistrement du titre suivant d'après les fiches (une prise unique, un accident gardé, un son devenu célèbre) ; sinon son histoire. Puis annonce-le." },
  { id: 'anecdote_instrument', share: 0.6, facts: 'next', txt: "Parle d'un instrument ou d'un matériel de légende du groupe suivant d'après les fiches ; sinon d'une anecdote sur le groupe. Puis annonce le titre." },
  { id: 'anecdote_nom', share: 0.6, facts: 'next', txt: "Raconte l'origine du nom du groupe suivant, du titre, de son album ou de sa pochette, d'après les fiches ; sinon une anecdote sur le groupe. Puis annonce le titre." },
  { id: 'anecdote_revanche', share: 0.6, facts: 'next', txt: "Si les fiches le disent, raconte comment le titre suivant ou son groupe est passé de l'échec au succès ; sinon raconte son histoire. Puis annonce-le." },
  { id: 'anecdote_epoque', share: 0.6, facts: 'next', year: true, txt: "Un fait marquant et certain de l'année de sortie du titre suivant (actualité, mode, technologie, autre tube), relié au morceau si possible, puis annonce-le." },
  { id: 'anecdote_lien', share: 0.6, facts: 'both', txt: "Un vrai lien entre l'artiste qu'on vient d'écouter et le suivant d'après les fiches (membre commun, première partie, influence, même ville) ; à défaut un point commun réel. Puis annonce le titre." },
  { id: 'vanne', w: 1, txt: "Un trait d'humour léger sur le titre ou l'artiste suivant." },
  { id: 'mode_emploi', w: 1.5, txt: "Le mode d'emploi du titre suivant, donné avec le sérieux d'une notice : la façon de l'écouter. Puis annonce-le." },
  { id: 'aveu', w: 1, txt: "Un petit aveu musical, glissé aux auditeurs comme une confidence (sans prétendre avoir rencontré un artiste ni assisté à un concert précis), puis annonce le titre suivant." },
  { id: 'coulisses', w: 1, prev: true, txt: "Raconte en une phrase ce qui s'est passé dans le studio pendant le titre qu'on vient d'écouter, puis annonce le suivant." },
  { id: 'jeu', game: true, facts: 'next', txt: "Un vrai ou faux express sur le titre suivant ou son artiste, tiré des fiches, posé aux auditeurs : la réponse tombe après une courte pause (détails plus bas) ; puis annonce le titre." },
  { id: 'bavardage', w: 2, solo: true, txt: "Un mot de bavardage, hors musique, comme une confidence glissée à l'antenne ; puis reviens à la musique et annonce le titre suivant." },
  // 2.77.0 : les rubriques, seul au micro.
  { id: 'anecdote_saviez', share: 0.8, facts: 'next', rub: 'saviez', txt: "Rubrique « Le saviez-vous ? » : annonce-la, puis donne UN fait surprenant et vrai sur le titre suivant ou son artiste, tiré des fiches et pas encore raconté ; une réaction à toi, puis annonce le titre." },
  { id: 'anecdote_metier', share: 0.6, facts: 'genre', rub: 'metier', txt: "Rubrique « Le mot du métier » : explique en deux phrases un mot de la musique (instrument, technique, terme de studio ou de scène) lié au style ou au titre suivant, d'après les fiches, puis annonce le titre." },
  { id: 'anecdote_chiffre', share: 0.5, facts: 'next', rub: 'chiffre', txt: "Rubrique « Le chiffre » : UN chiffre tiré des fiches sur le titre suivant ou son artiste, et ce qu'il raconte, puis annonce le titre. Sans chiffre sûr dans les fiches, un fait vrai à la place." },
  { id: 'pitch', w: 1, rub: 'pitch', txt: "Rubrique « Le pitch » : raconte le titre suivant comme la bande-annonce d'un film, en deux phrases, sans citer les paroles ni inventer de fait sur l'artiste, puis annonce-le." }
];
// Sujets précis pour les angles qui finissent sinon toujours pareil (la même vanne trois fois
// dans la soirée) : un sujet est tiré au sort à chaque fois, sans reprise dans la session.
// Bavardage, hors musique (2.35). « Papotage » : 146 sujets sans saison, sans actualité et sans lieu précis, rangés
// par famille ; les familles valent pour un animateur seul comme pour un duo, sauf « entreEux », qui demande deux
// animateurs. Cinq autres formats ont chacun leurs sujets (CHAT_POOL) : en tout, 260 sujets hors musique.
// 2.52 : sept familles de plus (la famille, les achats, les petites histoires du quotidien, les voyages, les sorties,
// les grands événements sportifs, les loisirs), soit 97 sujets : 243 sujets de papotage, 358 hors musique. Les familles de thèmes de mdj-themes.js
// (boissons, studio, voyages…) sont une autre chose : elles disent de quoi parle chaque sujet, quelle que soit sa liste.
const CHAT_TOPICS = {
  quotidien: ["le repas raté (ou réussi) du jour", "la nuit trop courte de la veille", "le café ou le thé du moment, et la tasse de trop", "un rêve bizarre fait cette nuit", "ce qu'il y a de prévu en sortant du studio", "le réveil qui n'a pas sonné", "une course oubliée, encore", "les clés perdues, puis retrouvées au pire endroit", "un vêtement mis à l'envers sans s'en rendre compte", "la lessive qui attend depuis trop longtemps", "un téléphone à trois pour cent de batterie", "la liste de choses à faire qui ne raccourcit jamais", "le seul plat qu'on sait vraiment faire", "la sieste, pour ou contre", "{repas} idéal", "un objet acheté sans raison et jamais utilisé", "une notice de montage impossible à suivre", "le tiroir fourre-tout que tout le monde a chez soi", "une plante qu'on essaie de garder en vie", "le grignotage de fin de soirée", "un mot de passe oublié pour la dixième fois", "le rangement toujours remis à demain", "une recette tentée après l'avoir vue en vidéo", "la tasse préférée, et pourquoi on n'en change pas", "ce qu'on trouve au fond de ses poches aujourd'hui"],
  studio: ["une disparition dans le studio : {objet}", "une petite panne dans le studio : {panne}", "un message reçu d'un collègue ou d'un proche de la station", "un petit rituel d'avant-émission", "ce qui traîne sur la table du studio", "le chauffage du studio, éternel sujet de discorde", "la chaise du studio qui grince", "un câble dont personne ne sait à quoi il sert", "le bouton de la console qu'il ne faut surtout pas toucher", "le casque qui a rendu l'âme", "un mot mystérieux retrouvé collé sur la console", "la réserve de biscuits du studio, et qui la vide", "la lumière du studio, trop forte ou trop faible", "une vieille affiche accrochée au mur", "le stylo qui ne marche jamais quand il faut", "un carton jamais déballé dans un coin", "la pendule du studio, toujours un peu en avance", "un micro capricieux", "la meilleure place du studio, que tout le monde se dispute", "une odeur inexpliquée dans le studio", "la bouilloire ou la cafetière du studio, et ses humeurs", "le ménage du studio, et à qui c'est le tour", "une mise à jour du matériel qui a tout déréglé", "les objets oubliés par les visiteurs", "ce qu'on voit par la fenêtre du studio, sans dire où", "ce qu'un collègue écoute en boucle hors antenne", "le carnet où quelqu'un note tout", "un vieil objet retrouvé au fond d'un tiroir du studio", "le porte-bonheur du studio", "le voyant rouge de l'antenne, et ce qu'on fait quand il s'éteint"],
  soi: ["le métier d'avant la radio", "un souvenir d'enfance lié à un long trajet", "le pire talent caché", "une bonne résolution déjà abandonnée", "une chose apprise cette semaine", "ce qui fait rire en ce moment", "le métier rêvé quand on était enfant", "une peur un peu ridicule", "une collection commencée et jamais finie", "un sport tenté une seule fois : {sport}", "le plus beau raté en cuisine", "une langue qu'on aurait aimé parler", "un surnom d'enfance", "la matière détestée à l'école", "un petit plaisir un peu honteux, qui n'a rien de musical", "un objet gardé depuis toujours", "le pire cadeau jamais reçu", "le meilleur conseil jamais reçu", "une superstition qu'on respecte quand même", "un talent parfaitement inutile", "ce qu'on ferait d'une journée sans rien de prévu", "un jeu d'enfance auquel on rejouerait bien", "une manie de rangement", "une chose qu'on ne sait toujours pas faire à son âge", "le premier petit boulot", "une habitude prise récemment", "ce qu'on emporte toujours en voyage", "une invention qu'on aimerait voir exister", "le sens de l'orientation, ou son absence", "une petite victoire de la semaine"],
  jeux: ["un débat absurde : le superpouvoir le plus inutile", "un débat absurde : la pire invention du quotidien", "un top 3 improvisé : {top}", "ce qu'on emporterait sur une île déserte (pas de disque)", "un débat absurde : le meilleur moment de la journée", "un débat absurde : chat ou chien, sans se fâcher", "un débat absurde : le meilleur parfum de glace", "un débat absurde : la meilleure place dans une voiture", "un débat absurde : sucré ou salé au petit-déjeuner", "un débat absurde : escalier ou ascenseur", "un débat absurde : l'ananas sur la pizza", "l'époque où on aimerait passer une semaine", "le métier qu'on ferait pendant une seule journée", "pouvoir revenir dix secondes en arrière : pour quoi faire", "trois objets pour décrire quelqu'un", "le pire nom possible pour {animal}", "inventer {invention} qui n'existe pas", "le mot le plus drôle de la langue", "la devise que pourrait avoir le studio", "le classement des jours de la semaine", "une règle à ajouter à un jeu de société", "le meilleur bruit du quotidien", "la question à poser à {interlocuteur}", "un sport qui devrait exister", "le pire superhéros imaginable", "un débat absurde : {duel}"],
  culture: ["un film ou une série vus récemment, sans rien divulguer", "un jeu vidéo ou un jeu de société du moment", "un livre ou une bande dessinée en cours", "un film vu dix fois sans s'en lasser", "le méchant de fiction préféré", "une série jamais terminée", "un dessin animé d'enfance", "un livre commencé trois fois", "le pire film vu jusqu'au bout", "une réplique de film qu'on ressort à tout propos", "un personnage de fiction avec qui on partirait en voyage", "un jeu auquel on triche un peu", "un documentaire qui a fait changer d'avis", "le héros de fiction le plus agaçant", "une fin d'histoire qu'on aurait écrite autrement, sans rien divulguer"],
  entreEux: ["{vetement} de l'autre aujourd'hui", "un mot que l'un des deux n'arrive jamais à prononcer", "le dernier fou rire hors antenne", "un compliment sincère, pour une fois", "un pari stupide entre eux", "ce que l'un a emprunté à l'autre et jamais rendu", "la fois où l'un a sauvé la mise à l'autre", "qui arrive toujours le premier, et qui le dernier", "le défaut de l'autre qu'on finit par trouver attachant", "un secret de polichinelle entre eux", "ce que l'un sait faire et que l'autre lui envie", "qui range, et qui dérange", "le souvenir de leur première émission ensemble", "un désaccord vieux de plusieurs années, toujours pas réglé", "ce que l'un mange et que l'autre ne supporte pas", "qui conduit, et qui lit la carte", "le cadeau que l'un devrait offrir à l'autre", "l'imitation que l'un fait de l'autre", "ce qu'ils feraient s'ils échangeaient leurs places une journée", "la dette d'honneur que l'un doit encore à l'autre", "le loisir de l'autre qu'on ne comprend pas du tout"],
  famille: ["une nouvelle d'un frère ou d'une sœur", "le repas de famille du week-end, et qui a relancé le débat", "ce que {proche} a dit ce matin", "l'appel d'un parent pendant la préparation de l'émission", "le groupe de discussion de la famille, et ses messages de six heures du matin", "une tradition de famille un peu bizarre", "l'anniversaire d'un proche à ne pas oublier", "ce qu'on a hérité d'un grand-parent (un objet, une manie, une expression)", "les vacances chez les grands-parents", "le cousin qui sait tout sur tout", "un conseil reçu d'un proche, suivi ou pas", "{proche} qui écoute l'émission, et l'a fait savoir"],
  courses: ["le dernier achat, et s'il en valait la peine", "un achat prévu depuis des mois et toujours repoussé", "la liste de courses, et ce qui finit vraiment dans le chariot", "l'article oublié à chaque fois en faisant les courses", "la caisse automatique qui refuse un article", "un achat sur un coup de tête, regretté ou assumé", "la file choisie au supermarché, toujours la plus lente", "un colis attendu qui n'arrive pas", "un objet acheté en double sans le savoir", "les soldes, pour ou contre", "le marché du week-end", "{achat} à acheter bientôt, et l'hésitation entre deux modèles", "le cadeau à trouver pour quelqu'un", "une trouvaille d'occasion pour presque rien"],
  histoires: ["reconnu {lieu} par un auditeur ou une auditrice, à la voix", "une conversation entendue malgré soi {lieu}", "un inconnu qui a rendu service", "le voisin croisé dans une tenue improbable", "un ancien camarade de classe retrouvé par hasard", "un malentendu avec un commerçant", "une question imparable posée par un enfant", "un chien du quartier qui a suivi quelqu'un jusqu'au studio", "avoir salué quelqu'un en le prenant pour un autre", "un compliment inattendu d'un inconnu", "un fou rire là où il ne fallait pas", "une coïncidence étonnante de la semaine"],
  voyages: ["le dernier voyage, et le détail qu'on n'oublie pas", "un voyage prévu bientôt, et ce qu'il reste à préparer", "le voyage rêvé, un jour", "la valise faite trop tôt ou trop tard", "un voyage où rien ne s'est passé comme prévu", "le plat découvert en voyage", "un mot appris dans une autre langue, en voyage", "la pire nuit d'hôtel ou de camping", "le souvenir rapporté de voyage, et où il est maintenant", "partir loin ou rester près, pour les prochaines vacances", "un trajet en train mémorable", "la ville où on aimerait vivre un an", "les photos de voyage que personne ne veut regarder", "{destination} : y aller un jour, ou jamais"],
  sorties: ["la dernière expo vue", "l'œuvre devant laquelle on est resté planté au musée", "un musicien de rue qui a fait s'arrêter tout le monde", "le groupe du bal ou de la fête de village", "la fanfare ou la chorale du quartier", "un petit festival, et le moment qu'on en garde", "une discussion avec un musicien du coin, après son spectacle", "une séance de cinéma en plein air", "un spectacle de théâtre ou d'humour", "un souvenir de fête de la musique", "des vieux disques dénichés dans un vide-grenier", "le disquaire du coin et ses conseils", "un cours essayé une seule fois (poterie, danse, chant…)", "le spectacle vu enfant qui a tout déclenché"],
  // Les grands événements sportifs : vécus par les animateurs (un souvenir, une habitude), jamais un résultat du jour.
  evenements: ["la finale regardée entre amis, et qui criait le plus fort", "le grand match manqué à cause d'un contretemps", "les superstitions de supporter (le maillot pas lavé, la même place sur le canapé)", "une grande compétition vue enfant, et le souvenir qu'on en garde", "l'ambiance d'un stade, la première fois", "le sport qu'on ne regarde qu'aux Jeux olympiques", "l'hymne avant un grand match, et la chair de poule", "le pronostic raté en beauté", "une soirée devant un sport dont on ne connaît pas les règles", "le voisin qui crie à chaque but", "le passage d'une course cycliste au bord de la route", "{evenement} : vibrer devant l'écran, ou s'en moquer complètement", "le maillot ou l'écharpe gardés depuis un grand soir de match", "le cri de joie qui a réveillé tout l'immeuble"],
  loisirs: ["le loisir du moment, et depuis quand ça dure", "un loisir abandonné au bout de trois séances", "le matériel acheté pour un loisir, encore dans son carton", "le potager ou les plantes du balcon, et la récolte de la semaine", "le bricolage du week-end, et ce qui a mal tourné", "la randonnée du dimanche, et le raccourci qui n'en était pas un", "un puzzle de mille pièces, et la pièce qui manque", "la soirée jeux de société, et le mauvais perdant", "la pêche, ou l'art d'attendre", "la photo ratée devenue la préférée", "un tricot ou une couture commencés pour un cadeau", "les mots croisés ou le sudoku du matin", "un escape game, et qui a trouvé la solution", "la balade à vélo ou à moto, et la route préférée", "une compétition entre amis (pétanque, fléchettes, billard)", "{loisir} : essayer un jour, ou jamais"]
};
const CHAT_SOLO = [].concat(CHAT_TOPICS.quotidien, CHAT_TOPICS.studio, CHAT_TOPICS.soi, CHAT_TOPICS.jeux, CHAT_TOPICS.culture,
  CHAT_TOPICS.famille, CHAT_TOPICS.courses, CHAT_TOPICS.histoires, CHAT_TOPICS.voyages, CHAT_TOPICS.sorties, CHAT_TOPICS.evenements, CHAT_TOPICS.loisirs);
const CHAT_DUO = CHAT_SOLO.concat(CHAT_TOPICS.entreEux);
const CHAT_POOL = {
  // 2.77.0 : « Pour ou contre » et « Le top 3 express » (30 sujets chacun, hors musique).
  pourcontre: ["l'ananas sur la pizza", "les chaussettes dans les sandales", "le réveil sans bouton « encore cinq minutes »", "les vacances à la montagne plutôt qu'à la mer", "manger le dessert avant le plat", "les messages vocaux", "les pantoufles au bureau", "le pain d'hier grillé", "dormir la fenêtre ouverte en hiver", "les jeux de société le dimanche", "les listes de courses sur papier", "faire la vaisselle tout de suite", "les chats qui dorment sur le clavier", "les surprises d'anniversaire", "le thé plutôt que le café", "les selfies en vacances", "se lever tôt le samedi", "les parapluies pliants", "plier son linge au carré", "les apéros qui durent", "les plats réchauffés le lendemain", "les ronds-points", "les gens qui applaudissent à l'atterrissage", "le tutoiement d'office", "les répondeurs avec une musique d'attente", "marcher sous la pluie sans capuche", "les crêpes salées au petit-déjeuner", "les noms de wifi rigolos", "les chansons qu'on fredonne au travail", "garder ses vieux tickets de concert"],
  top3: ["les trois pires moments pour éternuer", "les trois objets qu'on oublie toujours en partant", "les trois meilleures excuses pour arriver en retard", "les trois bruits les plus agaçants d'une maison", "les trois choses qu'on ne prête jamais", "les trois meilleures odeurs du matin", "les trois pires endroits pour s'endormir", "les trois questions qu'on n'ose jamais poser au garagiste", "les trois plats qu'on rate toujours", "les trois inventions les plus inutiles de la cuisine", "les trois meilleures façons de perdre une heure", "les trois pires cadeaux reçus", "les trois choses qu'on fait seul en voiture", "les trois mots qu'on prononce mal exprès", "les trois signes qu'un dimanche est réussi", "les trois pires réveils possibles", "les trois choses qu'on garde « au cas où »", "les trois meilleurs endroits pour un pique-nique", "les trois manies qu'on a tous en vacances", "les trois pires façons de commencer une semaine", "les trois choses qu'on emporte sur une île déserte, sans musique", "les trois choses qu'on ne range jamais", "les trois meilleurs bruits de l'hiver", "les trois pires boutons d'une télécommande", "les trois choses qu'on dit en ouvrant le frigo", "les trois pires moments pour avoir le hoquet", "les trois métiers qu'on aurait aimé essayer une journée", "les trois meilleures pâtisseries du dimanche", "les trois choses qui sentent les vacances", "les trois promesses qu'on ne tient jamais en janvier"],
  dilemme: ["ne plus jamais manger de fromage, ou ne plus jamais manger de chocolat", "avoir toujours trop chaud, ou toujours trop froid", "parler toutes les langues, ou parler aux animaux", "vivre sans téléphone, ou sans chaussures", "être toujours en avance d'une heure, ou en retard de dix minutes", "voler à un mètre du sol, ou être invisible seulement quand personne ne regarde", "éternuer des paillettes, ou rire comme une porte qui grince", "ne manger que des pâtes, ou ne plus jamais en manger", "être annoncé par un crieur à chaque entrée dans une pièce, ou applaudi à chaque sortie", "tout savoir sur un seul sujet, ou un peu sur tout", "la montagne sans jamais redescendre, ou la mer sans jamais se baigner", "des mains à la place des pieds, ou des pieds à la place des mains", "dire tout ce qu'on pense, ou ne plus jamais donner son avis", "revivre toujours le même lundi, ou sauter tous les week-ends", "un dragon de la taille d'un chat, ou un chat de la taille d'un dragon", "ne plus jamais faire la queue, ou ne plus jamais chercher ses clés", "une mémoire parfaite, ou pouvoir tout oublier à volonté", "vivre dans un phare, ou sur une péniche", "se téléporter mais arriver toujours en retard, ou voler mais très lentement", "être célèbre pour une chose ridicule, ou inconnu pour une chose géniale", "ne parler qu'en rimes, ou ne parler qu'en questions", "un café toujours trop chaud, ou toujours tiède", "connaître la fin de tous les films, ou ne jamais voir la fin d'aucun", "un caillou dans la chaussure pour toujours, ou une manche toujours mouillée", "un jardin sans maison, ou une maison sans fenêtres", "être le meilleur du monde à un jeu que personne ne connaît, ou moyen à tout", "vivre cent ans dans le passé, ou cent ans dans le futur", "un robot qui fait le ménage mais commente tout, ou pas de robot", "ne plus jamais avoir sommeil, ou ne plus jamais avoir faim", "le petit-déjeuner à tous les repas, ou plus jamais de petit-déjeuner", "savoir réparer tout ce qui casse, ou ne jamais rien casser", "toujours dire la vérité, ou toujours mentir très mal", "un sac sans fond impossible à ranger, ou des poches minuscules toujours pleines", "lire deux fois plus vite, ou tout retenir du premier coup", "un double qui fait toutes les corvées mais raconte tout, ou tout faire soi-même", "ne plus pouvoir s'asseoir, ou ne plus pouvoir rester debout", "une chambre dans une bibliothèque, ou dans une boulangerie", "mettre le monde sur pause cinq minutes par jour, ou l'accélérer pendant une heure", "être suivi partout par un canard affectueux, ou par une chèvre jalouse", "avoir un avis sur tout, ou ne jamais avoir d'avis sur rien"],
  minijeu: ["ni oui ni non, pendant trois répliques", "le mot interdit : l'un impose un mot que l'autre ne doit plus dire", "trois mots pour décrire la journée, pas un de plus", "la phrase à finir : l'un commence, l'autre termine", "le portrait chinois express : si l'autre était {portrait}", "deviner à quoi pense l'autre en trois questions", "l'alphabet : chaque réplique commence par la lettre suivante", "vrai ou faux sur la vie du studio, ouvertement pour rire", "dire le plus de choses possible en une seule phrase", "pierre, feuille, ciseaux, raconté à la radio", "le jeu des contraires : répondre l'inverse de ce qu'on pense", "inventer la définition d'un mot qui n'existe pas", "le téléphone arabe à deux", "celui qui rit a perdu", "ne répondre que par des questions"],
  rubrique: ["l'horoscope du studio, ouvertement farfelu", "le conseil pratique du jour, parfaitement inutile", "le mot du jour, inventé de toutes pièces", "la minute philosophie de comptoir", "le bulletin de santé de {patient}", "le bulletin du studio (température, humeur, taux de café), sans rapport avec le vrai temps qu'il fait", "les petites annonces du studio (objet perdu, chaise à donner)", "le classement de la semaine dans le studio", "le record du monde le plus inutile, inventé pour l'occasion", "la recette express impossible à réussir", "le point circulation dans le couloir du studio", "la bonne résolution de la semaine, à ne surtout pas tenir", "le flash info du studio, où rien d'important ne s'est passé", "la leçon de savoir-vivre à l'antenne", "le dicton du jour, inventé", "la question existentielle de la semaine", "le bilan sportif de l'équipe (monter l'escalier compte)", "le guide de survie en studio", "l'objet du mois, élu à l'unanimité moins une voix", "la minute bricolage, sans outil et sans résultat"],
  nouvelles: ["quelqu'un de la station a fait parler de lui aujourd'hui", "un objet du studio a encore fait des siennes", "l'affaire en cours à la station a un peu avancé", "quelqu'un de la station a laissé un mot", "une petite réparation de fortune", "une visite surprise hors antenne", "un pari en cours dans l'équipe", "la dernière lubie de quelqu'un de l'équipe", "ce que l'équipe prépare en secret", "une vieille histoire de la station qui ressort", "une dispute pour rire dans l'équipe, et qui l'a gagnée", "un coup de fil reçu hors antenne", "ce que quelqu'un a cuisiné pour toute l'équipe", "un objet de la station qu'il faudrait remplacer depuis longtemps", "le rangement du studio, encore repoussé", "une idée d'émission spéciale lancée par quelqu'un de l'équipe", "un souvenir commun de leurs débuts", "une nouvelle règle dans le studio", "un petit exploit de quelqu'un de l'équipe", "ce que quelqu'un de l'équipe a oublié au studio"],
  auditeurs: ["une question lancée aux auditeurs, sans attendre de réponse", "un petit défi lancé aux auditeurs d'ici la fin du prochain titre", "un merci à ceux qui écoutent depuis longtemps", "un sondage pour rire auprès des auditeurs", "le conseil du jour aux auditeurs, parfaitement inutile", "une devinette posée aux auditeurs, avec la réponse à la prochaine intervention", "un vote à main levée, invisible à la radio", "la permission officielle de ne rien faire pendant trois minutes", "un mot pour ceux qui viennent d'arriver", "un mot pour ceux qui sont là depuis le début", "une excuse officielle, offerte aux auditeurs, pour être en retard", "un engagement solennel pris devant les auditeurs", "un secret confié aux auditeurs, à ne pas répéter", "un compliment collectif aux auditeurs", "une consigne de sécurité absurde", "une question de goût posée aux auditeurs, hors musique", "une minute de gratitude, sans ironie", "un pari pris avec les auditeurs", "le mot de passe du jour, pour les habitués", "une promesse faite aux auditeurs, à tenir plus tard dans l'émission"]
};
// Les formats du bavardage : le même angle « bavardage » (donc la même fréquence), mais six façons de le faire.
// duoOnly : il faut deux animateurs ; long : pas par-dessus une intro ; lore : s'appuie sur l'univers de la station.
const CHAT_FORMATS = [
  { id: 'papotage', w: 5,
    duo: "Un moment de bavardage, hors musique : ils parlent d'autre chose, comme deux collègues entre deux disques, en quelques répliques légères et sans chercher la vanne à tout prix ; puis l'un des deux revient à la musique et lance le titre suivant. Sujet imposé cette fois :",
    solo: "Un mot de bavardage, hors musique, comme une confidence glissée à l'antenne ; puis reviens à la musique et annonce le titre suivant. Sujet imposé cette fois :" },
  // 2.74.0 : once, une fois par émission au plus (trois « tu préfères » dans la soirée du 14 décembre).
  { id: 'dilemme', w: 2, once: true,
    duo: "Un « tu préfères », hors musique : l'un soumet à l'autre un dilemme absurde, l'autre choisit et se justifie avec le plus grand sérieux, puis renvoie la question en une ligne ; ensuite l'un des deux revient à la musique et lance le titre suivant. Le dilemme :",
    solo: "Un dilemme absurde, hors musique, soumis aux auditeurs : réponds-y toi-même avec le plus grand sérieux, en une ou deux phrases, puis annonce le titre suivant. Le dilemme :" },
  { id: 'minijeu', w: 1.5, duoOnly: true, long: true, once: true,
    duo: "Un mini-jeu express entre eux, hors musique, en trois ou quatre répliques : l'un des deux le perd, ou le fait dérailler ; puis ils lancent le titre suivant. Le jeu :" },
  { id: 'rubrique', w: 1.5, once: true,
    duo: "Une fausse rubrique, hors musique, annoncée avec le plus grand sérieux et ouvertement farfelue (personne ne doit pouvoir la croire vraie, et aucun fait réel n'y est affirmé) : l'un la présente, l'autre joue le jeu ou la démonte ; puis ils lancent le titre suivant. La rubrique :",
    solo: "Une fausse rubrique, hors musique, annoncée avec le plus grand sérieux et ouvertement farfelue (personne ne doit pouvoir la croire vraie, et aucun fait réel n'y est affirmé), en deux phrases ; puis annonce le titre suivant. La rubrique :" },
  { id: 'nouvelles', w: 2, lore: true,
    duo: "Des nouvelles de la vie de la station, hors antenne et hors musique, racontées comme un petit potin entre collègues, en s'appuyant sur l'univers de la station ; puis ils lancent le titre suivant. Le sujet :",
    solo: "Des nouvelles de la vie de la station, hors antenne et hors musique, glissées comme un petit potin, en t'appuyant sur l'univers de la station ; puis annonce le titre suivant. Le sujet :" },
  // 2.77.0 : deux formats de plus, une fois par émission (rubriques : réglage dans l'onglet Émission).
  { id: 'pourcontre', w: 1.5, once: true, rub: 'pourcontre',
    duo: "« Pour ou contre », hors musique : l'un défend une cause avec mauvaise foi, l'autre prend le parti contraire, chacun un argument, et l'un finit par céder ou par changer de camp ; puis ils lancent le titre suivant. Le sujet :",
    solo: "« Pour ou contre », hors musique : défends une cause avec un argument de mauvaise foi, puis l'argument contraire, et tranche ; puis annonce le titre suivant. Le sujet :" },
  { id: 'top3', w: 1.5, once: true, rub: 'top3',
    duo: "« Le top 3 express », hors musique : l'un donne son top 3 en trois répliques rapides, l'autre en conteste un et propose le sien ; puis ils lancent le titre suivant. Le top :",
    solo: "« Le top 3 express », hors musique : ton top 3, en trois phrases rapides, avec un mot pour chaque ; puis annonce le titre suivant. Le top :" },
  { id: 'auditeurs', w: 1.5,
    duo: "Un mot directement pour les auditeurs, pour tous ceux qui écoutent, hors musique ; l'autre renchérit ou tempère ; puis ils lancent le titre suivant. Le sujet :",
    solo: "Un mot directement pour les auditeurs, pour tous ceux qui écoutent, hors musique ; puis annonce le titre suivant. Le sujet :" }
];
// Discussions autour de la musique : sujets imposés, tirés sans reprise dans l'émission (51 avant la 2.35, 249 depuis).
// 2.77.3 (Luc, 17 décembre : les animateurs parlaient beaucoup de pieds) : plus de pied dans ces sujets (« sa façon de
// taper du pied à contretemps », « qui a tapé du pied », « ne pas taper du pied », « l'effet annoncé sur les épaules et
// sur les pieds ») : l'IA, qui n'entend pas la musique, s'y rabattait déjà d'elle-même.
// Les sujets tiennent au ressenti et à l'usage d'un titre plus qu'à sa technique : l'IA n'entend pas le morceau.
const ANGLE_TOPICS = {
  chambre: ["un plaisir coupable musical inavouable", "ce qu'il ou elle boit pendant l'émission", "sa manie de prédire le titre suivant, toujours à côté", "sa manie de chanter faux les refrains", "son attachement à un vieux matériel (platine, casque, vieil ampli)", "son retard au début de l'émission", "ses jeux de mots ratés", "sa playlist pour {activite}", "ses théories farfelues sur les groupes", "un karaoké raté", "sa manie de noter les solos de guitare", "son air de connaisseur quand il ou elle ne connaît pas", "le grignotage en douce pendant les chansons", "sa tenue imaginée aujourd'hui", "son premier concert", "sa façon de danser", "sa façon d'annoncer les titres", "sa façon de monter le son sans prévenir", "ses transitions un peu trop longues", "sa mémoire des dates, qu'il ou elle étale volontiers", "ses imitations de {imite}", "sa batterie imaginaire sur le bord de la table", "sa mauvaise foi sur un style qu'il ou elle prétend détester", "ses pronostics musicaux jamais vérifiés", "son sifflement approximatif", "sa façon de fermer les yeux sur les ballades", "son classement des meilleurs albums, refait chaque semaine", "ses histoires qui commencent toujours pareil", "son casque réglé beaucoup trop fort", "sa manie de finir les phrases des chansons", "son grand sérieux quand il ou elle parle du vrai son", "sa nostalgie du c'était mieux avant", "ses fredonnements pendant que l'autre parle", "sa façon de présenter chaque titre comme le meilleur de tous les temps", "son incapacité à retenir les paroles", "ses solos de guitare imaginaire", "ses surnoms pour tous les groupes", "sa collection de billets de concert", "son vocabulaire de spécialiste", "ses silences dramatiques avant d'annoncer un titre"],
  debat: ["à écouter {ecoute} ou {ecoute}", "plutôt pour {usage} ou pour {usage}", "à fond ou en sourdine", "pour danser ou pour rester assis", "à chanter à tue-tête ou à écouter sans un mot", "chanson de début ou de fin de soirée", "une fois suffit, ou deux fois de suite", "seul ou à plusieurs", "le matin ou tard le soir", "tube ou chef-d'œuvre", "trop entendu ou jamais assez", "meilleur sur scène ou sur disque (question de goût, sans rien affirmer)", "le refrain ou les couplets", "le titre du morceau, bien ou mal choisi", "a-t-il bien vieilli", "à passer à un mariage, ou surtout pas", "à mettre en réveil, ou surtout pas", "au karaoké : facile ou piège", "les yeux fermés ou en faisant autre chose", "plaisir coupable ou fierté assumée", "en entier ou juste le refrain", "à siffler ou impossible à siffler", "slow ou pas slow", "pour un trajet court ou pour un long voyage", "ce qu'on fait pendant le refrain", "la voix", "la longueur du morceau", "le début du morceau", "le solo, s'il y en a un", "la batterie", "la basse", "le son de la production"],
  reaction: ["l'effet que ça fait", "l'envie que ça donne", "le frisson, ou pas", "la voix", "le refrain qui reste en tête", "l'énergie", "le volume auquel on l'a écouté", "le moment où on a monté le son", "qui a chanté par-dessus", "qui l'a reconnu en premier", "l'humeur dans le studio après le morceau", "ce qu'on aurait envie de faire maintenant", "le silence juste après", "{resume} pour le résumer", "le sourire que ça met", "la nostalgie que ça réveille", "l'envie de le remettre tout de suite", "ce qui reste en tête après", "la tête que faisait l'autre", "le riff, s'il y en a un", "la batterie", "le son", "le début du morceau", "la fin du morceau"],
  vanne: ["les clichés du style", "le titre du morceau", "le nom du groupe", "{mode} de l'époque", "les tenues de scène", "la longueur des solos", "les fans du genre", "l'heure qu'il est", "les pochettes de disques", "les clips de l'époque", "les danses de l'époque", "les noms d'albums à rallonge", "le premier rang des concerts", "le karaoké", "les reprises de fin de mariage", "les sonneries de téléphone", "les compilations de station-service", "le slow", "les chorégraphies", "les rappels en concert", "la boule à facettes", "les briquets et les téléphones levés", "les solos de batterie", "les chœurs qui font oh oh oh", "les intros interminables", "les fins en fondu", "les faux adieux à la scène", "les titres avec une parenthèse", "les groupes qui se reforment", "le synthé porté en bandoulière", "la guitare à deux manches", "les medleys", "les versions longues"],
  devinette: ["un indice sur l'ambiance du morceau", "trois mots, pas un de plus", "le jeu du chaud ou froid", "par élimination", "un indice sur l'époque", "un indice sur le titre lui-même, façon charade", "un mime sonore décrit à la radio", "un indice volontairement trop facile"],
  lien: ["l'énergie qui monte ou qui retombe", "les titres des deux morceaux", "ce qu'on fait en les écoutant", "le contraste entre les deux", "l'époque de chacun", "le même état d'esprit", "un mot qui irait aux deux", "l'ordre dans lequel il faut les écouter", "ce que le premier prépare pour le second", "le fil de l'émission"],
  auditeur: ["une question sur leur façon d'écouter (casque, enceintes, voiture)", "un petit défi pendant le prochain titre", "la consigne du moment (monter le son, chanter, ne rien faire)", "un pari sur ceux qui chantent déjà", "un merci, simplement", "une invitation à rester pour la suite", "une promesse pour la suite de l'émission", "un secret de programmation glissé à mi-voix", "un rendez-vous donné pour plus tard dans l'émission", "un conseil d'écoute", "une dédicace collective, à tous ceux qui écoutent", "la permission officielle de chanter faux"],
  mode_emploi: ["le volume", "le lieu", "la position (assis, debout, allongé)", "avec qui", "ce qu'il faut avoir sous la main", "ce qu'il est interdit de faire pendant", "la préparation", "la dose recommandée", "les effets secondaires", "les contre-indications"],
  defi: ["ne pas chanter le refrain", "deviner l'année de sortie à deux ans près", "deviner la durée du morceau à dix secondes près", "tenir sans monter le son", "ne pas faire de batterie sur la table", "annoncer le prochain titre sans reprendre son souffle", "siffler l'air sans se tromper", "rester assis jusqu'au bout", "ne faire aucun commentaire avant la fin", "reconnaître le morceau en moins de {nombre} secondes", "ne pas dire le mot {mot} jusqu'à la prochaine intervention", "garder le silence complet pendant tout le titre", "compter les refrains", "mimer le morceau sans bouger les bras", "trouver {nombre} adjectifs avant la fin"],
  aveu: ["un style qu'il ou elle prétend ne pas aimer", "ce qu'il ou elle chante sous la douche", "un instrument abandonné au bout de trois leçons : {instrument}", "son vrai niveau au karaoké", "des paroles chantées de travers depuis toujours (sans en citer)", "ne pas savoir siffler", "ne pas savoir taper dans les mains en rythme", "pleurer sur les ballades", "écouter le même morceau {fois} fois de suite", "couper les morceaux avant la fin", "lire les notes de pochette en entier", "la musique un peu honteuse du ménage", "danser seul dans sa cuisine", "ne jamais retenir les titres", "confondre deux groupes depuis des années", "avoir fait semblant de connaître un groupe", "chanter plus fort que la radio en voiture", "le premier disque acheté, et pourquoi", "une danse jamais maîtrisée : {danse}", "applaudir toujours au mauvais moment", "ne pas reconnaître les instruments à l'oreille", "monter le son dès que personne ne regarde"],
  coulisses: ["qui chantait", "qui dansait", "qui a renversé {renverse}", "qui regardait ailleurs", "qui a monté le son en douce", "ce qui a failli tomber", "qui a fait la batterie sur la table", "qui a quitté le studio en courant", "ce qu'on a mangé en cachette", "le fou rire étouffé"],
  question: ["son premier souvenir de musique", "la musique de ses quinze ans", "l'instrument qu'il ou elle aurait voulu jouer", "ce qu'il ou elle écoute pour se donner du courage", "ce qu'il ou elle écoute quand ça ne va pas", "chanter ou siffler", "casque ou enceintes", "vinyle, cassette ou rien du tout", "la première fois qu'il ou elle a dansé en public", "ce qu'il ou elle fredonne sans s'en rendre compte", "un style appris à aimer sur le tard", "un style auquel il ou elle ne comprend rien", "la musique qu'il ou elle met pour {moment}", "le silence, pour ou contre", "ce qu'il ou elle écoute en travaillant", "la musique du réveil idéal (un style, pas un titre)", "la musique qu'il ou elle n'ose pas mettre devant les autres", "le son qui le ou la calme tout de suite"],
  teaser: ["une sensation", "un indice d'ambiance", "une promesse", "un seul mot", "l'effet annoncé sur la soirée", "ce que ça va faire dans le studio", "un avertissement solennel", "un compte à rebours"]
};
// Cases à remplir (2.35) : un sujet peut contenir {case} ; la valeur est tirée à chaque fois. Quand le sujet
// revient, des dizaines d'émissions plus tard, ce n'est plus tout à fait le même.
const TOPIC_SLOTS = {
  objet: ["le stylo qui marchait encore", "le chargeur", "la multiprise", "le coussin", "le sucre", "la télécommande", "les ciseaux", "le tournevis", "la tasse de l'un des deux", "le parapluie", "le carnet", "la lampe de bureau", "le rouleau de scotch", "les clés du placard", "le dernier biscuit"],
  panne: ["la lumière qui clignote", "la porte qui ne ferme plus", "un voyant inconnu qui s'allume", "la chaise qui s'affaisse", "le robinet qui goutte", "le chauffage qui siffle", "un écran qui s'éteint tout seul", "l'horloge arrêtée", "le store coincé", "un bouton resté enfoncé"],
  repas: ["le petit-déjeuner", "le goûter", "le pique-nique", "le repas de minuit", "le sandwich"],
  sport: ["l'escalade", "le patin à glace", "le yoga", "le surf", "le tir à l'arc", "l'aviron", "le badminton", "l'équitation", "la plongée", "le golf"],
  top: ["les pires excuses pour arriver en retard", "les meilleurs bruits du quotidien", "les objets les plus inutiles d'une cuisine", "les meilleures raisons de rester au lit", "les phrases qu'on dit tous les lundis", "les pires cadeaux", "les meilleurs endroits pour une sieste", "les choses qu'on perd toujours", "les meilleurs goûters", "les pires idées de déguisement", "les inventions qui manquent", "les meilleures odeurs"],
  duel: ["douche ou bain", "stylo ou crayon", "couette ou couverture", "côté fenêtre ou côté couloir", "pâtes ou riz", "lève-tôt ou couche-tard", "marcher ou courir", "thé ou café", "carnet ou téléphone", "ville ou campagne", "escalier roulant ou escalier tout court", "tartine ou céréales", "chaussettes dépareillées ou pas de chaussettes", "mer ou montagne", "lundi matin ou dimanche soir"],
  animal: ["un chat", "un chien", "un poisson rouge", "une tortue", "un perroquet", "un hamster"],
  interlocuteur: ["un extraterrestre", "un voyageur venu du futur", "un dinosaure", "soi-même à dix ans", "un chat qui saurait parler", "le dernier dragon"],
  invention: ["une fête", "un sport", "un métier", "un jour de la semaine", "un panneau de signalisation", "un mot"],
  vetement: ["le pull", "les chaussures", "la chemise", "le bonnet", "les chaussettes", "la veste", "le tee-shirt"],
  portrait: ["un objet", "un plat", "un meuble", "un moyen de transport", "un outil", "un dessert", "un bruit", "un vêtement"],
  patient: ["la cafetière", "la chaise qui grince", "la plante verte", "l'imprimante", "le vieux casque", "la bouilloire"],
  activite: ["le sport", "le ménage", "la cuisine", "le bricolage", "les longs trajets"],
  imite: ["chanteurs", "batteurs", "guitaristes", "chefs d'orchestre", "présentateurs"],
  usage: ["le ménage", "le sport", "la route", "le canapé", "la cuisine", "le réveil", "la douche", "un long trajet", "un dimanche matin", "un lundi matin", "un vendredi soir", "les jours sans", "une fête", "une soirée tranquille", "ranger son bureau", "marcher vite", "ne rien faire", "se donner du courage"],
  ecoute: ["en voiture", "au casque", "sur de grosses enceintes", "sur un petit poste", "en fond sonore", "fenêtres ouvertes", "dans le noir", "en marchant"],
  resume: ["un seul mot", "deux mots", "trois mots"],
  mode: ["les coiffures", "les pantalons", "les lunettes", "les vestes à épaulettes", "les moustaches", "les chaussures"],
  mot: ["génial", "super", "voilà", "bref", "carrément", "franchement", "évidemment", "magnifique", "énorme", "incroyable"],
  nombre: ["trois", "quatre", "cinq"],
  instrument: ["la guitare", "le piano", "la batterie", "le saxophone", "l'harmonica", "le violon", "l'accordéon", "la flûte à bec", "le ukulélé", "la trompette"],
  danse: ["la valse", "le rock", "la salsa", "le slow", "le twist", "le madison", "la chenille", "les claquettes"],
  fois: ["cinq", "dix", "vingt"],
  renverse: ["son café", "le pot à crayons", "la pile de disques", "un verre d'eau", "la plante", "le paquet de biscuits"],
  moment: ["cuisiner", "conduire la nuit", "le dimanche matin", "se réveiller", "travailler", "courir", "ranger", "s'endormir", "fêter une bonne nouvelle", "bouder"],
  // 2.52 : cases des nouvelles familles de papotage.
  proche: ["la grand-mère", "le petit frère", "la sœur aînée", "le cousin", "la tante", "le neveu", "la voisine", "le meilleur ami d'enfance"],
  achat: ["un vélo", "un canapé", "des chaussures de marche", "un téléphone", "une lampe", "un barbecue", "une plante", "une tente"],
  lieu: ["au supermarché", "à la boulangerie", "à la station-service", "chez le coiffeur", "dans le train", "au marché", "à la poste", "dans une salle d'attente"],
  destination: ["le Japon", "l'Islande", "l'Écosse", "le Portugal", "le Canada", "la Grèce", "le Mexique", "la Nouvelle-Zélande", "le Maroc", "la Norvège"],
  evenement: ["la finale de la Coupe du monde", "les Jeux olympiques", "le Tour de France", "le Tournoi des Six Nations", "la finale de Roland-Garros", "la Ligue des champions", "le Super Bowl", "les championnats du monde d'athlétisme"],
  loisir: ["la poterie", "l'astronomie", "le modélisme", "la calligraphie", "le paddle", "l'apiculture", "la sculpture sur bois", "le théâtre amateur"],
  choix: ["ne plus jamais manger de fromage", "ne plus jamais manger de chocolat", "avoir toujours trop chaud", "avoir toujours trop froid", "parler toutes les langues", "parler aux animaux", "vivre sans téléphone", "vivre sans chaussures", "être toujours en avance d'une heure", "être toujours en retard de dix minutes", "voler à un mètre du sol", "être invisible seulement quand personne ne regarde", "éternuer des paillettes", "rire comme une porte qui grince", "ne manger que des pâtes", "être annoncé par un crieur à chaque entrée dans une pièce", "être applaudi à chaque sortie", "tout savoir sur un seul sujet", "savoir un peu de tout", "avoir des mains à la place des pieds", "dire tout ce qu'on pense", "ne plus jamais donner son avis", "revivre toujours le même lundi", "sauter tous les week-ends", "avoir un dragon de la taille d'un chat", "avoir un chat de la taille d'un dragon", "ne plus jamais faire la queue", "ne plus jamais chercher ses clés", "avoir une mémoire parfaite", "pouvoir tout oublier à volonté", "vivre dans un phare", "vivre sur une péniche", "se téléporter mais arriver toujours en retard", "voler mais très lentement", "être célèbre pour une chose ridicule", "ne parler qu'en rimes", "ne parler qu'en questions", "connaître la fin de tous les films", "avoir un caillou dans la chaussure pour toujours", "avoir une manche toujours mouillée", "être le meilleur du monde à un jeu que personne ne connaît", "vivre cent ans dans le passé", "vivre cent ans dans le futur", "avoir un robot qui fait le ménage mais commente tout", "ne plus jamais avoir sommeil", "ne plus jamais avoir faim", "prendre le petit-déjeuner à tous les repas", "savoir réparer tout ce qui casse", "ne jamais rien casser", "toujours dire la vérité", "toujours mentir très mal", "lire deux fois plus vite", "tout retenir du premier coup", "ne plus pouvoir s'asseoir", "ne plus pouvoir rester debout", "dormir dans une bibliothèque", "dormir dans une boulangerie", "mettre le monde sur pause cinq minutes par jour", "être suivi partout par un canard affectueux", "être suivi partout par une chèvre jalouse", "avoir un avis sur tout", "ne jamais avoir d'avis sur rien"]
};
// Variantes (2.35) : un petit décalage ajouté au sujet, une fois sur deux (toujours, il deviendrait une habitude).
// duo : la variante demande deux animateurs.
const TOPIC_TWISTS = {
  recit: [{t: "c'est arrivé aujourd'hui même"}, {t: "c'était il y a très longtemps"}, {t: "ça dure depuis une semaine"}, {t: "raconté par celui des deux qui n'y était pas", duo: true}, {t: "chacun a sa version", duo: true}, {t: "l'un des deux découvre l'histoire à l'antenne", duo: true}, {t: "c'est une catastrophe minuscule"}, {t: "c'est devenu une affaire d'État dans le studio"}, {t: "personne d'autre n'a rien remarqué"}, {t: "raconté comme un fait divers"}, {t: "raconté comme une petite annonce"}, {t: "avec un détail absurdement précis"}, {t: "et ce n'est toujours pas réglé"}, {t: "et tout s'est bien fini, à la surprise générale"}],
  avis: [{t: "l'un des deux a changé d'avis depuis la dernière fois", duo: true}, {t: "ils en ont déjà parlé hors antenne", duo: true}, {t: "à trancher en dix secondes"}, {t: "en comptant les points", duo: true}, {t: "avec l'avis de quelqu'un de la station, absent aujourd'hui"}, {t: "d'accord pour une fois, mais pas pour la même raison", duo: true}, {t: "sans jamais dire j'aime ni j'aime pas"}],
  jeu: [{t: "l'un des deux triche un peu", duo: true}, {t: "pris beaucoup trop au sérieux"}, {t: "avec un enjeu dérisoire"}, {t: "ça se retourne contre celui qui l'a lancé", duo: true}, {t: "c'est la revanche d'une fois précédente", duo: true}, {t: "les règles changent en cours de route"}, {t: "personne ne gagne", end: 'nul'}, {t: "avec un arbitre imaginaire"}],
  aveu: [{t: "c'est la première fois que c'est dit à l'antenne"}, {t: "l'autre le savait déjà", duo: true}, {t: "avec une précision inattendue"}, {t: "regretté aussitôt dit"}, {t: "l'autre promet de ne jamais le répéter", duo: true}, {t: "raconté comme si c'était très grave"}, {t: "et c'est un peu une fierté, au fond"}],
  adresse: [{t: "à voix basse, comme un secret"}, {t: "très solennellement"}, {t: "avec un faux règlement officiel"}, {t: "en s'y reprenant à deux fois"}, {t: "comme une annonce de gare"}, {t: "avec beaucoup trop de précautions"}],
  rubrique: [{t: "c'est le tout premier numéro"}, {t: "c'est le dernier numéro, faute de succès"}, {t: "présentée par celui des deux qui n'y croit pas", duo: true}, {t: "interrompue avant la fin", duo: true}, {t: "avec un sponsor imaginaire"}, {t: "en version raccourcie, pour cause de retard"}]
};
// Famille de variantes de chaque type de discussion, de chaque famille de papotage et de chaque format de bavardage.
// 2.77.0 : « Pour ou contre » prend les variantes d'un avis, « Le top 3 express » celles d'un jeu.
const TWIST_OF = {"pourcontre": "avis", "top3": "jeu", "pitch": "recit", "chambre": "recit", "debat": "avis", "reaction": "avis", "devinette": "jeu", "auditeur": "adresse", "defi": "jeu", "aveu": "aveu", "coulisses": "recit", "question": "aveu", "quotidien": "recit", "studio": "recit", "soi": "aveu", "jeux": "jeu", "culture": "avis", "entreEux": "recit", "dilemme": "jeu", "minijeu": "jeu", "rubrique": "rubrique", "nouvelles": "recit", "auditeurs": "adresse", "famille": "recit", "courses": "recit", "histoires": "recit", "voyages": "recit", "sorties": "avis", "evenements": "recit", "loisirs": "aveu"};
const TOPIC_LABEL = {"devinette": "Forme imposée cette fois", "lien": "Lien imposé cette fois", "mode_emploi": "Point de la notice imposé cette fois", "defi": "Défi imposé cette fois", "aveu": "Aveu imposé cette fois", "coulisses": "Détail imposé cette fois", "question": "Question imposée cette fois", "teaser": "Forme imposée cette fois"};
// Conversations (2.38) : une conversation se joue toujours à deux quand l'émission a un duo, prend trois à cinq
//   répliques, et revient à la musique d'une façon tirée à chaque fois ; à l'ouverture d'un programme, elle sert
//   d'accroche, puis les titres à venir sont rappelés. Leur part dans l'émission : voir « de quoi ils parlent ».
// Sujets de bavardage retenus d'une émission à l'autre (sur 260) : aucun ne revient avant une centaine d'autres.
const CHAT_KEEP = 100;
// ------------------------------------------- de quoi ils parlent (2.45)
// Jusqu'à la 2.44, quatre réglages pilotaient le même tirage : « Anecdotes », « Bavardage et discussions », le
// curseur « musique ou bavardage » et « Jeux ». Ils se recouvraient : avec le programme, « Anecdotes » ne changeait
// rien tant que le bavardage était sur « Jamais » ; sans programme, « Jamais » n'empêchait ni les débats ni les
// jeux ; et une anecdote sans fiche devenait une conversation, même sur « Jamais » (418 interventions sur 5 899
// dans une simulation de 500 émissions). Une seule répartition les remplace : cinq parts qui font 100.
//   titres      : ils présentent ce qui arrive (le programme à son ouverture, une annonce simple ailleurs) ;
//   anecdotes   : une histoire vraie, tirée des fiches (la chronique et la culture courte du programme) ;
//   discussions : une conversation autour de la musique (chambrage, débat, devinette, défi, verdict…) ;
//   jeux        : le vrai ou faux ;
//   bavardage   : une conversation hors musique (la vie du studio, un débat absurde, un mini-jeu…).
// La catégorie est tirée à chaque intervention selon ces parts ; une part à 0 ne sort jamais. L'intro, les invités,
// les dédicaces, les réponses de jeu, les choix d'animateur et les changements d'ambiance gardent leur forme.
const MIX_KEYS = ['titres', 'anecdotes', 'discussions', 'jeux', 'bavardage'];
const MIX_DEFAULT = { titres: 20, anecdotes: 30, discussions: 25, jeux: 5, bavardage: 20 };
const MIX_STEP = 5;
function cleanMix(m) {
  if (!m || typeof m !== 'object') return null;
  const out = {};
  let sum = 0;
  for (const k of MIX_KEYS) {
    const n = Number(m[k]);
    if (m[k] === null || m[k] === '' || !Number.isFinite(n) || n < 0) return null;
    out[k] = Math.round(n);
    sum += out[k];
  }
  return sum === 100 ? out : null;
}
const talkMix = () => cleanMix(settings.talkMix) || MIX_DEFAULT;
// Partage « total » entre des clés, par pas de 5, au plus près des poids donnés (plus fort reste).
function shareOut(raw, keys, total) {
  const units = Math.round(total / MIX_STEP);
  const w = keys.map((k) => Math.max(0, Number(raw[k]) || 0));
  const tot = w.reduce((a, b) => a + b, 0);
  const exact = w.map((x) => (tot > 0 ? x / tot * units : units / keys.length));
  const n = exact.map(Math.floor);
  let left = units - n.reduce((a, b) => a + b, 0);
  const order = exact.map((x, i) => [x - Math.floor(x), i]).sort((p, q) => q[0] - p[0] || p[1] - q[1]);
  for (let i = 0; left > 0; i++, left--) n[order[i % order.length][1]]++;
  const out = {};
  keys.forEach((k, i) => { out[k] = n[i] * MIX_STEP; });
  return out;
}
// Répartition arrondie au pas. keep : une part voulue, même petite, ne tombe pas à 0 (elle est prise à la plus grosse).
function roundMix(raw, keep) {
  const mix = shareOut(raw, MIX_KEYS, 100);
  if (keep) {
    for (const k of MIX_KEYS) {
      if (mix[k] === 0 && Number(raw[k]) > 0) {
        const big = MIX_KEYS.reduce((a, b) => (mix[b] > mix[a] ? b : a));
        if (mix[big] > MIX_STEP) { mix[big] -= MIX_STEP; mix[k] = MIX_STEP; }
      }
    }
  }
  return mix;
}
// Curseurs liés : une part est fixée, les autres se partagent le reste en gardant leurs proportions.
function setMix(mix, key, value) {
  const v = Math.max(0, Math.min(100, Math.round((Number(value) || 0) / MIX_STEP) * MIX_STEP));
  const others = MIX_KEYS.filter((k) => k !== key);
  const out = shareOut(mix, others, 100 - v);
  out[key] = v;
  return cleanMix(out) || Object.assign({}, MIX_DEFAULT);
}
// Réglages d'avant la 2.45 : la répartition qu'ils donnaient vraiment à l'antenne.
const OLD_CHAT = { off: 0, parfois: 0.5, souvent: 0.85, max: 1 };
const OLD_ANECDOTES = { rare: 0.35, souvent: 2.6, max: 7 };
const OLD_GAMES = { off: 0, parfois: 2, souvent: 5 };
function mixFromLegacy(st) {
  const conv = OLD_CHAT[st.chat] !== undefined ? OLD_CHAT[st.chat] : 0.5;
  const n = Number(st.chatMix);
  const off = (st.chatMix !== null && st.chatMix !== '' && Number.isFinite(n) ? Math.max(0, Math.min(100, n)) : 50) / 100;
  // Poids des trois familles autour de la musique dans l'ancien tirage (liste du duo).
  const aw = (OLD_ANECDOTES[st.anecdotes] || OLD_ANECDOTES.souvent) * 4;
  const gw = OLD_GAMES[st.games] !== undefined ? OLD_GAMES[st.games] : 2;
  const dw = 28;
  const music = aw + gw + dw;
  const prog = st.programme !== false && (st.radioFreq === 'every' || st.radioFreq === 'third');
  // Hors conversation : le cycle du programme (un programme, deux anecdotes), le programme seul, ou le tirage libre.
  const base = prog && st.radioFreq === 'every' ? { titres: 1 / 3, anecdotes: 2 / 3, discussions: 0, jeux: 0 }
    : prog ? { titres: 1, anecdotes: 0, discussions: 0, jeux: 0 }
      : { titres: 0, anecdotes: aw / music, discussions: dw / music, jeux: gw / music };
  const m = conv * (1 - off);
  return roundMix({
    titres: (1 - conv) * base.titres,
    anecdotes: (1 - conv) * base.anecdotes + m * aw / music,
    discussions: (1 - conv) * base.discussions + m * dw / music,
    jeux: (1 - conv) * base.jeux + m * gw / music,
    bavardage: conv * off
  }, true);
}
// Une installation mise à jour garde son émission : ses anciens réglages sont convertis une fois.
function migrateMix(hadSettings) {
  if (cleanMix(settings.talkMix)) return false;
  settings.talkMix = hadSettings ? mixFromLegacy(settings) : Object.assign({}, MIX_DEFAULT);
  for (const k of ['chat', 'chatMix', 'anecdotes', 'games']) delete settings[k];
  return true;
}
const MIX_NAMES = { titres: 'titres', anecdotes: 'anecdotes', discussions: 'discussions', jeux: 'jeux', bavardage: 'bavardage' };
const mixLine = (m) => MIX_KEYS.map((k) => MIX_NAMES[k] + ' ' + (m || talkMix())[k] + ' %').join(', ');
// L'émission tourne presque toute à la conversation : le ton « entre amis » vaut pour toute l'émission.
const chatAlways = () => { const m = talkMix(); return m.discussions + m.jeux + m.bavardage >= 90; };
// ------------------------------------------- formules d'émission (2.47)
// Une formule : tous les réglages de l'émission sous un nom (quand ils parlent, de quoi, qui passe au studio,
// l'habillage). Quatre sont livrées ; l'auditeur enregistre les siennes. Même principe que les équipes : la formule à
// l'antenne vit dans les réglages ; quand on en change, celle qu'on quitte est rangée telle qu'elle est, et on la
// retrouve comme on l'avait laissée. Une ambiance enregistrée et une émission de l'historique retiennent leur formule.
const SHOW_KEYS = ['radioFreq', 'rhythm', 'programme', 'announceAt', 'interludes', 'showRecap', 'talkMix', 'guestFreq', 'hostPicks',
  'emotion', 'sfx', 'sing', 'jingles', 'radioBed', 'soundKit', 'iaFreedom'];
const FORMULA_DEFAULT = 'equilibre';
const FORMULA_PACKS = [
  { id: 'equilibre', name: 'Équilibrée', desc: 'Un peu de tout : des présentations, des anecdotes, des discussions, un jeu de temps en temps.', settings: {} },
  { id: 'culture', name: 'Culture musicale', desc: 'À chaque titre, avec le programme, la chronique et beaucoup d’anecdotes ; un spécialiste passe souvent.',
    settings: { radioFreq: 'every', programme: true, interludes: 25, talkMix: { titres: 20, anecdotes: 55, discussions: 20, jeux: 5, bavardage: 0 }, guestFreq: 45 } },
  { id: 'copains', name: 'Bande de copains', desc: 'À chaque titre, sans programme : ils discutent, se chambrent, jouent, et choisissent plus souvent leurs titres.',
    settings: { radioFreq: 'every', programme: false, interludes: 15, talkMix: { titres: 5, anecdotes: 15, discussions: 30, jeux: 10, bavardage: 40 }, guestFreq: 120, hostPicks: 25, emotion: 'expressif' } },
  { id: 'sobre', name: 'Sobre', desc: 'Un titre sur trois, sans pause ni invité : ils présentent, racontent une histoire de temps en temps, et laissent la musique.',
    settings: { radioFreq: 'third', programme: true, interludes: 0, talkMix: { titres: 60, anecdotes: 30, discussions: 10, jeux: 0, bavardage: 0 }, guestFreq: 0, hostPicks: 0, emotion: 'sobre', sfx: false, sing: false } }
];
let formulaStore = {};
const cleanFormulas = (x) => {
  const out = {};
  if (x && typeof x === 'object') for (const id of Object.keys(x).slice(0, 60)) {
    const f = x[id];
    if (f && f.state && typeof f.state === 'object' && typeof f.name === 'string' && f.name) out[id] = f;
  }
  return out;
};
const formulaPack = (id) => FORMULA_PACKS.find((p) => p.id === id) || null;
const formulaId = () => (settings.formula && (formulaPack(settings.formula) || formulaStore[settings.formula]) ? settings.formula : FORMULA_DEFAULT);
const formulaKnown = (id) => !!(id && (formulaPack(id) || formulaStore[id]));
const formulaName = (id) => { const p = formulaPack(id); return p ? p.name : (formulaStore[id] && formulaStore[id].name) || ''; };
// Le nom à afficher : celui d'une formule livrée passe par la traduction, celui de l'auditeur reste tel qu'il l'a écrit.
const formulaShown = (id) => (formulaPack(id) ? tr(formulaPack(id).name) : formulaName(id));
const userFormulaIds = () => Object.keys(formulaStore).filter((id) => !formulaPack(id)).sort((a, b) => (formulaStore[a].made || 0) - (formulaStore[b].made || 0));
const formulaList = () => FORMULA_PACKS.map((p) => ({ id: p.id, name: p.name, builtin: true })).concat(userFormulaIds().map((id) => ({ id, name: formulaStore[id].name, builtin: false })));
const saveFormulas = () => store({ showFormulas: formulaStore });
// La répartition n'est jamais « pas encore réglée » dans une formule : elle y est toujours écrite.
const showValue = (k, v) => (k === 'talkMix' ? Object.assign({}, cleanMix(v) || MIX_DEFAULT) : v === undefined ? undefined : clone(v));
const formulaSnapshot = () => Object.fromEntries(SHOW_KEYS.map((k) => [k, showValue(k, settings[k])]));
// Une formule livrée à son premier chargement : les réglages d'origine, puis les siens.
function formulaFresh(pack) {
  const st = {};
  for (const k of SHOW_KEYS) st[k] = showValue(k, DEFAULT_SETTINGS[k]);
  return Object.assign(st, clone((pack && pack.settings) || {}));
}
function formulaApply(state) {
  for (const k of SHOW_KEYS) settings[k] = showValue(k, state[k] === undefined ? DEFAULT_SETTINGS[k] : state[k]);
}
const sameShow = (a, b) => SHOW_KEYS.every((k) => JSON.stringify(showValue(k, a[k])) === JSON.stringify(showValue(k, b[k])));
// Changer de formule : celle qu'on quitte est rangée telle qu'elle est, celle qu'on choisit revient comme on l'a laissée.
// quiet : sans message (l'appelant a le sien).
function switchFormula(id, quiet) {
  const cur = formulaId();
  if (id === cur || !formulaKnown(id)) return false;
  const before = clone(formulaStore);
  const change = () => {
    formulaStore[cur] = Object.assign(formulaStore[cur] || { name: formulaName(cur), made: Date.now() }, { state: formulaSnapshot(), at: Date.now() });
    const kept = formulaStore[id];
    formulaApply(kept && kept.state ? kept.state : formulaFresh(formulaPack(id)));
    settings.formula = id;
    saveFormulas();
  };
  if (quiet) { change(); saveSettings(); return true; }
  withUndo(rawText(tr('Formule d’émission : ') + formulaShown(id)), change, () => { formulaStore = before; saveFormulas(); });
  return true;
}
// « Enregistrer comme nouvelle formule » : les réglages du moment deviennent une formule à part ; celle d'où l'on vient
// garde l'état dans lequel on l'avait trouvée.
function newFormula() {
  let name = '';
  try { name = window.prompt(tr('Nom de cette formule :'), ''); } catch (e) { name = ''; }
  name = String(name || '').replace(/\s+/g, ' ').trim().slice(0, 40);
  if (!name) return;
  if (formulaList().some((f) => f.name.toLowerCase() === name.toLowerCase())) { toast('Une formule porte déjà ce nom : choisis-en un autre.'); return; }
  if (userFormulaIds().length >= 40) { toast('40 formules au plus : supprimes-en une avant d’en ajouter.'); return; }
  const id = 'f' + uid();
  formulaStore[id] = { name, made: Date.now(), at: Date.now(), state: formulaSnapshot() };
  settings.formula = id;
  saveFormulas();
  saveSettings();
  toast(rawText(tr('Formule enregistrée : ') + name));
  render();
}
// Supprimer une formule de l'auditeur. Si c'est celle de l'antenne, la formule d'origine prend le relais.
function deleteFormula(id) {
  const f = formulaStore[id];
  if (!f || formulaPack(id)) return;
  const onAir = formulaId() === id;
  withUndo(rawText(tr('Formule supprimée : ') + f.name), () => {
    delete formulaStore[id];
    if (onAir) {
      const kept = formulaStore[FORMULA_DEFAULT];
      formulaApply(kept && kept.state ? kept.state : formulaFresh(formulaPack(FORMULA_DEFAULT)));
      settings.formula = FORMULA_DEFAULT;
    }
    saveFormulas();
  }, () => { formulaStore[id] = f; saveFormulas(); });
}
// Remettre une formule livrée comme au premier jour.
function resetFormula() {
  const pack = formulaPack(formulaId());
  if (!pack) return;
  withUndo(rawText(tr('Formule remise à neuf : ') + formulaShown(pack.id)), () => { formulaApply(formulaFresh(pack)); settings.formula = pack.id; });
}
// Une formule livrée a-t-elle été modifiée ? (pour proposer « Remettre à neuf »)
const formulaChanged = () => { const pack = formulaPack(formulaId()); return !!pack && !sameShow(formulaSnapshot(), formulaFresh(pack)); };
// Premier lancement après la mise à jour : les réglages de l'émission sont rattachés à une formule. Celle qui leur
// correspond, sinon une formule « Ma formule » créée avec eux. Une installation neuve prend la formule d'origine.
function migrateFormulas(hadSettings) {
  if (formulaKnown(settings.formula)) return false;
  const now = formulaSnapshot();
  const match = FORMULA_PACKS.find((p) => sameShow(now, formulaFresh(p)));
  // Une sauvegarde d'avant la 2.47 restaurée sur des formules déjà créées : celle qui a ces réglages est reprise.
  const mine = userFormulaIds().find((id) => sameShow(now, formulaStore[id].state));
  if (match || !hadSettings) settings.formula = match ? match.id : FORMULA_DEFAULT;
  else if (mine) settings.formula = mine;
  else {
    const id = 'f' + uid();
    const base = uiIsEnglish() ? 'My formula' : 'Ma formule';
    let name = base;
    for (let i = 2; i < 60 && formulaList().some((f) => f.name.toLowerCase() === name.toLowerCase()); i++) name = base + ' ' + i;
    formulaStore[id] = { name, made: Date.now(), at: Date.now(), state: now };
    settings.formula = id;
    saveFormulas();
  }
  saveSettings();
  return true;
}
// Ce que donne une formule, en une ligne (onglet Ambiance).
function formulaLine() {
  const m = talkMix();
  const top = MIX_KEYS.filter((k) => m[k] > 0).sort((a, b) => m[b] - m[a]).slice(0, 2);
  const en = uiIsEnglish();
  const FREQ = en ? { every: 'on every track', third: 'on one track in three', change: 'only when the vibe changes', ia: 'when the AI chooses' } : { every: 'à chaque titre', third: 'un titre sur trois', change: 'seulement quand l’ambiance change', ia: 'quand l’IA le choisit' };
  const NAMES = en ? { titres: 'track intros', anecdotes: 'trivia', discussions: 'music talk', jeux: 'games', bavardage: 'chit-chat' } : { titres: 'présentations', anecdotes: 'anecdotes', discussions: 'discussions', jeux: 'jeux', bavardage: 'bavardage' };
  const g = guestEvery();
  return (en ? 'They speak ' : 'Ils parlent ') + (FREQ[settings.radioFreq] || FREQ.third) + ' · ' + top.map((k) => NAMES[k] + ' ' + m[k] + ' %').join(', ') +
    ' · ' + (g ? (en ? 'a guest about every ' + g + ' min' : 'un invité toutes les ' + g + ' min environ') : (en ? 'no guest' : 'pas d’invité'));
}
function drawCat(mix, can) {
  const keys = MIX_KEYS.filter((k) => mix[k] > 0 && (!can || can(k)));
  if (!keys.length) return null;
  let r = Math.random() * keys.reduce((n, k) => n + mix[k], 0);
  for (const k of keys) { r -= mix[k]; if (r <= 0) return k; }
  return keys[keys.length - 1];
}
// Retour à la musique, à la fin d'une conversation. Chacune finit par lancer un titre : sans consigne, l'IA
// revenait presque toujours par le même mot (« Bref, … » cinq fois sur dix au premier essai réel). La façon de
// revenir est donc tirée à chaque fois, jamais une des quatre dernières. duo : il faut être deux.
// 2.77.4 (Luc, 17 décembre : des conversations qui changent brutalement de sujet) : quatre façons qui coupaient la
// conversation avant sa chute sont retirées (« l'un coupe court d'un mot », « sans aucune transition, en coupant la
// conversation dans son élan », « pendant que l'autre n'a pas tout à fait fini », « l'heure qui tourne… sans finir son
// idée ») : vingt restent.
const CHAT_PIVOTS = [
  { t: "celui qui est en train de perdre la discussion lance le titre pour changer de sujet", duo: true },
  { t: "l'un rappelle qu'il y a quand même une émission à faire, et lance le titre", duo: true },
  { t: "le titre suivant sert de chute ou de réponse à ce qui vient d'être dit" },
  { t: "ils remettent la suite de la conversation à après le titre, et le lancent", duo: true },
  { t: "la question est laissée aux auditeurs, puis le titre est lancé" },
  { t: "un petit temps, puis le titre est lancé très simplement, sans mot de liaison" },
  { t: "c'est celui qui a le moins parlé qui lance le titre, en une phrase", duo: true },
  { t: "le titre est lancé comme une évidence, sur le ton de la conversation, sans changer de voix" },
  { t: "tu t'interromps toi-même, amusé d'être parti si loin, et tu lances le titre", solo: true },
  // 2.77.0 : douze façons de plus (Luc, 16 décembre : « une énormité d'options »).
  { t: "l'un tranche la discussion d'une phrase, et le titre sert de verdict", duo: true },
  { t: "ils tombent d'accord sur un seul point, et lancent le titre là-dessus", duo: true },
  { t: "l'un promet de reprendre la discussion plus tard, et tient la porte au titre", duo: true },
  { t: "la dernière réplique est une question, et le titre y répond à sa place" },
  { t: "le titre est lancé sur un mot de la conversation qui fait écho à son nom" },
  { t: "l'un donne le titre, l'autre seulement l'artiste, en deux répliques très courtes", duo: true },
  { t: "le titre est lancé comme une récompense pour celui qui a eu raison", duo: true },
  { t: "on revient à la musique en s'excusant à peine d'avoir bavardé" },
  { t: "le titre arrive sur un petit rire partagé, sans phrase de liaison", duo: true },
  { t: "tu reviens à la musique en t'adressant à quelqu'un qui écoute seul en ce moment", solo: true },
  { t: "la conversation s'arrête net sur une chute, et le titre suit, nommé en trois mots" }
];
// 2.57 : une fois sur douze, l'IA invente elle-même sa façon de revenir à la musique (PIVOT_CARTE, voir mdj-themes.js) ;
// ses retours acceptés rejoignent la liste.
const PIVOT_CARTE = '@carte';
function drawPivot(s, solo) {
  const v = s.variety;
  if (madeCarte(s, 'p')) return PIVOT_CARTE;
  const last = v.pivots || [];
  const ok = CHAT_PIVOTS.concat(aiPivots()).filter((x) => (solo ? !x.duo : !x.solo));
  // 2.77.0 : un retour à la musique se repose aussi trois jours, d'une émission à l'autre (façons de dire, learn.ways).
  const now = Date.now();
  const days = s.demo ? [] : faconUsed('p', now).map((u) => u.t);
  const fresh = ok.filter((x) => !last.includes(x.t) && !days.includes(x.t));
  const fresh2 = fresh.length ? fresh : ok.filter((x) => !last.includes(x.t));
  const x = pick(fresh2.length ? fresh2 : ok);
  if (x.ai) madeNoteUse('p', x.t);
  v.pivots = last.concat([x.t]).slice(-4);
  if (!s.demo) {
    learn.ways = Object.assign({}, learn.ways || {});
    learn.ways.p = ((learn.ways.p || []).filter((u) => u && now - (u.at || 0) < FACON_REST)).concat([{ t: x.t, at: now }]).slice(-FACON_KEEP);
    saveLearn();
  }
  return x.t;
}
// Le jeu (vrai ou faux) est un type de conversation parmi les autres (2.38). Jusqu'à la 2.36, il avait sa propre
// règle (70 % des programmes, plus l'express) : dans le journal du 28/11, 27 interventions sur 61 portaient un jeu.
// 2.45 : sa part est celle de « jeux » dans la répartition.
// À l'ouverture d'un programme, en « À chaque titre » : la question porte sur le deuxième titre, la réponse tombe
// juste avant lui. Sinon : le vrai ou faux express, question, pari et réponse d'un seul tenant.
const GAME_ANGLE = {
  hook: { duo: "Le jeu en deux temps décrit plus bas (la question maintenant, la réponse plus tard), joué entre eux comme un pari entre amis ; puis les titres à venir.",
    solo: "Le jeu en deux temps décrit plus bas (la question maintenant, la réponse plus tard), posé aux auditeurs ; puis les titres à venir." }
};
// Dynamique d'un dialogue (2.35) : comment ils le jouent, tirée en plus de l'angle (de quoi ils parlent).
// Sans elle, chaque dialogue recevait « ils se chambrent » : toujours le même ton.
const DYNAMICS = [
  { id: 'complices', calm: true, txt: "ils sont sur la même longueur d'onde : complicité tranquille, ils s'amusent ensemble, aucune pique" },
  { id: 'taquin', txt: "l'un taquine gentiment, l'autre encaisse avec humour et rend la pareille en une ligne" },
  { id: 'mauvaise_foi', txt: "l'un est d'une mauvaise foi assumée, l'autre le lui fait remarquer sans s'énerver" },
  { id: 'ailleurs', txt: "l'un a la tête ailleurs, occupé à autre chose dans le studio, et l'autre le ramène à l'antenne" },
  { id: 'presse', txt: "l'un veut lancer le titre tout de suite, l'autre a encore quelque chose à dire, et y arrive" },
  { id: 'sincere', calm: true, txt: 'pas de vanne cette fois : un enthousiasme simple et sincère, partagé' },
  { id: 'curieux', calm: true, txt: "l'un pose de vraies questions et l'autre répond : on sent la curiosité, pas un numéro de duettistes" },
  { id: 'pose', calm: true, quiet: true, txt: 'ton posé, peu de mots, on prend son temps' },
  // 2.77.0 : des formes de dialogue (Luc, 16 décembre : « de la diversité de langage et de dialogue »).
  { id: 'deuxvoix', txt: "une histoire racontée à deux voix : chacun en dit un morceau, et ils se corrigent sur un détail" },
  { id: 'fauxdepart', txt: "un faux départ : l'un commence, se reprend (mauvais mot, mauvais sujet), et repart ; l'autre en profite d'une ligne" },
  { id: 'resume', txt: "l'un résume de travers ce que l'autre vient de dire, et l'autre rectifie avec patience" },
  { id: 'suspens', txt: "l'un pose une question à laquelle personne ne répond vraiment, et elle reste en l'air, avec le sourire" },
  { id: 'surenchere', hot: true, txt: "ils renchérissent l'un sur l'autre jusqu'à l'absurde, puis l'un des deux arrête tout d'un mot" },
  { id: 'desaccord', end: 'nul', txt: 'un vrai petit désaccord, courtois, que personne ne gagne' }
];
// Ces angles portent déjà leur dynamique (chambrage, débat, vanne, devinette) : on n'en tire pas une autre.
const OWN_DYNAMIC = new Set(['chambre', 'debat', 'vanne', 'devinette', 'defi', 'verdict']);
function pickDynamic(s, angle, emo) {
  if (angle && OWN_DYNAMIC.has(angle.id)) return null;
  const v = s.variety;
  // 2.57 : une fois sur douze, l'IA invente la dynamique (pas en ton intime ou sobre : il y faut une dynamique calme).
  if (emo !== 'intime' && emo !== 'sobre' && madeCarte(s, 'd')) return { id: 'carte', carte: true, txt: '' };
  const recent = v.dyn || [];
  const story = !!(angle && (/^anecdote/.test(angle.id) || angle.id === 'ephemeride' || angle.id === 'programme'));
  const ok = (d) => (emo === 'intime' || emo === 'sobre' ? d.calm : emo === 'dechaine' ? !d.quiet : true)
    && (!story || d.calm || d.id === 'taquin') && (!d.hot || emo === 'expressif' || emo === 'dechaine');
  // 2.52.1 : une fin sans vainqueur une fois par émission (voir drawTwist).
  const ends = v.ends || [];
  // 2.57 : avec les dynamiques inventées par l'IA et acceptées (jamais tenues pour calmes).
  const all = DYNAMICS.concat(aiDynamics());
  // 2.72.0 : une dynamique jugée « pas drôle » se repose une semaine.
  const pool = all.filter((d) => ok(d) && !recent.includes(d.id) && !(d.end && ends.includes(d.end)) && !avisResting('dyn', d.id));
  const use = pool.length ? pool : all.filter((d) => ok(d) && !(d.end && ends.includes(d.end)));
  const d = use.length ? use[Math.floor(Math.random() * use.length)] : DYNAMICS[0];
  if (d.ai) madeNoteUse('d', d.txt);
  v.dyn = recent.concat([d.id]).slice(-3);
  if (d.end) v.ends = ends.concat([d.end]);
  return d;
}
// Tire le sujet imposé d'un angle, sans reprise dans l'émission ni d'une émission à l'autre. Pour le bavardage,
// les 100 derniers sujets (tous formats) sont écartés ; pour chaque type de discussion musicale, les derniers
// sujets tirés, à hauteur de 70 % de sa liste : une petite liste (8 ou 10 sujets) ne retombe plus sur le même
// sujet deux émissions de suite.
// 2.52 : listKey, la liste d'où viennent les sujets (« papotage », un format, un angle) : un sujet dont une famille de
// thèmes est au repos (mdj-themes.js) ne sort que s'il n'y a pas d'autre choix, même jamais tiré.
function drawTopic(s, key, list, isChat, listKey) {
  const v = s.variety;
  v.topics = v.topics || {};
  airLog.topics = airLog.topics || {};
  const used = v.topics[key] || [];
  const before = isChat ? airLog.chat : (airLog.topics[key] || []);
  const unused = list.filter((x) => !used.includes(x));
  const free = unused.filter((x) => !before.includes(x));
  const rest = themeResting(s);
  const calm = (x) => !themeHits(subjectFams(x, listKey || key), rest).length;
  // 2.52.1 : ni un jumeau d'un sujet déjà tiré dans l'émission (« un dragon de la taille d'un chat » après « avoir un
  // chat de la taille d'un dragon »), ni un sujet qui parle d'un motif épuisé (la pendule, après la pendule du camion).
  const said = v.saidTopics || [];
  const mots = motifsUsed(s);
  const fresh = (x) => calm(x) && motifFree(x, mots) && !said.some((y) => themeAlike(x, y, 0.6));
  const any = () => true;
  const topic = pickWhere(free, fresh) || pickWhere(unused, fresh) || pickWhere(free, calm) || pickWhere(unused, calm) || pickWhere(free, any) || pickWhere(unused, any) || pick(list);
  themeNoteDraw(topic);
  v.topics[key] = (unused.length ? used : []).concat([topic]);
  if (!s.demo) {
    if (isChat) airLog.chat = airLog.chat.filter((x) => x !== topic).concat([topic]).slice(-CHAT_KEEP);
    else airLog.topics[key] = before.filter((x) => x !== topic).concat([topic]).slice(-Math.max(1, Math.floor(list.length * 0.7)));
    store({ airLog });
  }
  return topic;
}
// Remplit les {cases} d'un sujet. La même case deux fois donne deux valeurs différentes, et une valeur déjà tirée
// dans l'émission ne revient pas tant que la moitié de sa liste n'est pas passée.
// 2.52 : les valeurs inventées par l'IA s'ajoutent à celles de la liste, et une valeur dont la famille de thèmes est
// au repos (« la cafetière » après un café) ne sort que s'il n'y a pas d'autre choix. open : la case laissée à l'IA,
// marquée entre crochets.
function fillSlots(s, text, open) {
  const v = s.variety;
  v.slots = v.slots || {};
  const here = [];
  const rest = themeResting(s);
  const said = v.saidTopics || [];
  const mots = motifsUsed(s);
  let opened = false;
  return String(text).replace(/\{([a-z_]+)\}/g, (m, name) => {
    if (open && name === open && !opened && SLOT_OPEN[name]) { opened = true; return '[' + SLOT_OPEN[name] + ']'; }
    const list = slotValues(name);
    if (!list.length) return '';
    const recent = v.slots[name] || [];
    const calm = (x) => !themeHits(familiesOf(x), rest).length;
    // 2.52.1 : pas une valeur jumelle d'un sujet déjà tiré dans l'émission (la moitié de dilemme « avoir un chat de la
    // taille d'un dragon » après « un dragon de la taille d'un chat »), ni une valeur qui parle d'un motif épuisé.
    const fresh = (x) => calm(x) && motifFree(x, mots) && !said.some((y) => themeAlike(x, y, 0.6));
    const free0 = list.filter((x) => !here.includes(x) && !recent.includes(x));
    const other = list.filter((x) => !here.includes(x));
    // D'abord une valeur neuve, pas tirée récemment et dont la famille ne se repose pas, puis une valeur qui ne se
    // repose pas (même tirée récemment), puis comme avant.
    const val = pickWhere(free0, fresh) || pickWhere(other, fresh) || pickWhere(free0, calm) || pickWhere(other, calm) || pickWhere(free0, () => true) || pick(other);
    here.push(val);
    v.slots[name] = recent.concat([val]).slice(-Math.floor(list.length / 2));
    return val;
  });
}
// Une variante, une fois sur deux, dans la famille du sujet ; jamais une des quatre dernières de l'émission.
// 2.52.1 : une variante qui parle d'un motif épuisé (« avec un arbitre imaginaire », après l'arbitre du tableau de bord)
// ne sort plus, et une fin sans vainqueur (end: 'nul') sert une fois par émission (« match nul » trois fois le 1er/12).
function drawTwist(s, family, solo) {
  const v = s.variety;
  const ends = v.ends || [];
  const mots = motifsUsed(s);
  // 2.57 : avec les variantes inventées par l'IA et acceptées pour cette famille.
  const list = (TOPIC_TWISTS[TWIST_OF[family]] || []).concat(aiTwists(TWIST_OF[family], solo)).filter((x) => !(solo && x.duo) && !(x.end && ends.includes(x.end)) && motifFree(x.t, mots));
  if (!list.length || Math.random() >= 0.5) return '';
  const recent = v.twists || [];
  const free = list.filter((x) => !recent.includes(x.t));
  const tw = pick(free.length ? free : list);
  if (tw.ai) madeNoteUse('t', tw.t);
  v.twists = recent.concat([tw.t]).slice(-4);
  if (tw.end) v.ends = ends.concat([tw.end]);
  return tw.t;
}
// 2.74.0 : permise, pas imposée (les interventions qui cumulaient sujet, variante, dynamique et tic sonnaient fabriquées).
const twistText = (tw) => (tw ? ' Variante possible cette fois, seulement si elle colle à ce qui se dit : ' + tw + '.' : '');
// Une précision pour certaines familles de papotage (2.52). Les grands événements sportifs : l'IA ne connaît ni les
// scores ni les résultats du jour, et inventerait.
const CHAT_NOTES = {
  evenements: " C'est un souvenir ou une habitude à eux : jamais un score, un résultat ou une actualité sportive (tu ne les connais pas), et aucun fait inventé sur une équipe ou un sportif réels."
};
// Les sujets tirés dans l'émission, une fois remplis (2.52.1) : leurs jumeaux ne sortent plus.
function noteSaidTopic(s, topic) {
  if (!s || !s.variety || !topic || s.demo) return;
  s.variety.saidTopics = (s.variety.saidTopics || []).concat([String(topic).replace(/\[[^\]]*\]/g, ' ')]).slice(-80);
}
// Les sujets d'un format de bavardage, avec ceux que l'IA a inventés pour lui (2.52).
const chatList = (fmtId, solo) => (fmtId === 'papotage' ? (solo ? CHAT_SOLO : CHAT_DUO) : CHAT_POOL[fmtId]).concat(aiSubjectsFor(fmtId, solo));
// Familles d'un sujet tiré, avec celles de ses cases une fois remplies (« la cafetière » dans « le bulletin de santé de
// {patient} »). Trois au plus.
function topicFams(base, topic, listKey) {
  const out = subjectFams(base, listKey);
  const vals = [];
  const re = new RegExp('^' + String(base).replace(/[.*+?^$()|[\]\\]/g, '\\$&').replace(/\\?\{[a-z_]+\\?\}/g, '(.+?)') + '$');
  const m = String(topic).match(re);
  if (m) for (const x of m.slice(1)) vals.push(x);
  for (const x of vals) for (const f of familiesOf(x)) if (!out.includes(f)) out.push(f);
  return out.slice(0, 3);
}
function chatAngle(s, angle, kind) {
  const v = s.variety;
  const solo = !!angle.solo;
  const last = v.chatFormats || [];
  const rest = themeResting(s);
  // 2.52 : un format dont tous les sujets sont au repos (les nouvelles de la station, quand les personnages ont déjà
  // fait leur passage de l'émission) laisse la place aux autres.
  const awake = (f) => listAwake(chatList(f.id, solo), f.id, rest);
  const once = v.chatOnce || [];
  const ok = (f) => !(f.duoOnly && solo) && !(f.long && kind === 'talkover') && !(f.lore && (!lorePct() || aiPower() === 'eco' || s.demo)) && !(f.once && once.includes(f.id)) &&
    !(f.rub && !rubriqueOn(f.rub));
  const pool0 = CHAT_FORMATS.filter((f) => ok(f) && !last.includes(f.id));
  const pool = pool0.filter(awake).length ? pool0.filter(awake) : pool0;
  const use = pool.length ? pool : CHAT_FORMATS.filter(ok);
  let r = Math.random() * use.reduce((n, f) => n + f.w, 0);
  const fmt = use.find((f) => (r -= f.w) <= 0) || use[0];
  v.chatFormats = [fmt.id];
  if (fmt.once) v.chatOnce = once.concat([fmt.id]);
  const head = solo ? fmt.solo : fmt.duo;
  // 2.52 : carte blanche, de temps en temps : l'IA invente le sujet (sans le libellé « Sujet imposé cette fois : »).
  if (themeCarteBlanche(s)) {
    return Object.assign({}, angle, { format: fmt.id, lore: fmt.lore ? 'focus' : '', base: '', topic: '', twist: '', cb: fmt.id, fams: [],
      txt: head.replace(/\s*(Sujet imposé cette fois|Le dilemme|Le jeu|La rubrique|Le sujet)\s*:\s*$/, '') + ' ' + themeCarteText(s, false) });
  }
  // Un « tu préfères » sur deux est inédit : deux moitiés tirées au hasard parmi 62 (2.52 : pas quand l'imaginaire se
  // repose ; un dilemme de la liste, qui parle aussi d'autre chose, peut encore sortir).
  const base = fmt.id === 'dilemme' && Math.random() < 0.5 && !themeHits(subjectFams('{choix}, ou {choix}', 'dilemme'), rest).length ? '{choix}, ou {choix}'
    : drawTopic(s, 'bavardage', chatList(fmt.id, solo), true, fmt.id);
  const open = themeOpenSlot(s, base);
  const topic = fillSlots(s, base, open);
  noteSaidTopic(s, topic);
  // Le papotage prend les variantes de la famille du sujet (le quotidien, le studio, eux-mêmes…).
  const family = fmt.id === 'papotage' ? Object.keys(CHAT_TOPICS).find((k) => CHAT_TOPICS[k].includes(base)) : fmt.id;
  // 2.57 : de temps en temps, la variante est laissée à l'IA.
  const twCb = twistCarte(s, family);
  const twist = twCb ? '' : drawTwist(s, family, solo);
  return Object.assign({}, angle, { format: fmt.id, lore: fmt.lore ? 'focus' : '', base, topic, twist, twistCb: twCb ? { list: twCb, duo: !solo } : null, fams: topicFams(base, topic, fmt.id), open: open ? { slot: open, list: fmt.id } : null,
    txt: head + ' ' + topic + '.' + (CHAT_NOTES[family] || '') + (twCb ? twistCarteText(twCb, solo) : twistText(twist)) + (open ? themeOpenText(open) : '') });
}
// solo : un seul animateur parle (pas de variante qui en demande deux).
function withTopic(s, angle, kind, solo) {
  if (angle && angle.id === 'bavardage') return chatAngle(s, angle, kind);
  const list0 = angle && ANGLE_TOPICS[angle.id];
  if (!list0) return angle;
  // 2.52 : carte blanche de temps en temps, et les sujets inventés par l'IA pour cet angle.
  if (themeCarteBlanche(s)) return Object.assign({}, angle, { base: '', topic: '', twist: '', cb: angle.id, fams: [], txt: angle.txt + ' ' + themeCarteText(s, true) });
  const list = list0.concat(aiSubjectsFor(angle.id, solo));
  const base = drawTopic(s, angle.id, list, false, angle.id);
  const open = themeOpenSlot(s, base);
  const topic = fillSlots(s, base, open);
  noteSaidTopic(s, topic);
  const twCb = twistCarte(s, angle.id);
  const twist = twCb ? '' : drawTwist(s, angle.id, solo);
  return Object.assign({}, angle, { base, topic, twist, twistCb: twCb ? { list: twCb, duo: !solo } : null, fams: topicFams(base, topic, angle.id), open: open ? { slot: open, list: angle.id } : null,
    txt: angle.txt + ' ' + (TOPIC_LABEL[angle.id] || 'Sujet imposé cette fois') + ' : ' + topic + ' (déjà utilisé dans l\'émission, il ne doit pas revenir).' + (twCb ? twistCarteText(twCb, solo) : twistText(twist)) + (open ? themeOpenText(open) : '') });
}

const STOP_WORDS = new Set(('alors aussi avant avec avoir bien cette cela comme dans deux elle elles encore entre fait faire juste leurs maintenant mais même parce petit petite place pour quand quoi sans sont suite tout toute toujours très vient voilà votre ' +
  'mood titre titres morceau chanson heures heure degrés minutes ensemble juste ouais enfin tiens allez écoute écoutez voyez dites disons quand même aujourd autre autres chose choses').split(' '));
// Mots de 4 lettres qui ne sont jamais des tics. Les autres (« chef », « film », « clip », « bref », « whoa »)
// échappaient à la liste des mots trop entendus, qui ne comptait qu'à partir de 5 lettres (2.35).
const STOP4 = new Set(('avec pour dans mais elle vous nous tout tous bien très trop plus sans sont sous vers chez puis donc même déjà rien cela ceci ceux leur quoi quel hein allô allo ' +
  'être fait faut peut veut vais suis sera avez êtes aura dire sais sait vois voit voir veux peux dois doit mets tard soir nuit jour fois deux cinq sept huit neuf onze zéro vrai faux tant mood ' +
  'bon, ici, moi, toi, lui, eux, oui, non').split(/[ ,]+/).filter((x) => x.length === 4));

// Les angles « anecdote » : histoire du titre suivant, du précédent, film/série/événement, culture du style, et
// sept angles plus pointus (share 0.6 : chacun sort un peu moins que les quatre premiers).
const angleWeight = (a) => (/^anecdote/.test(a.id) ? a.share || 1 : a.w || 1);
function pickAngle(list, recent, ok, weight) {
  const wf = weight || angleWeight;
  // 2.72.0 : un angle au repos après tes avis (« à côté du sujet », « pas drôle ») ne revient qu'en dernier recours.
  const pool = list.filter((a) => ok(a) && !recent.includes(a.id) && !avisResting('angle', a.id));
  const use = pool.length ? pool : list.filter(ok);
  let r = Math.random() * use.reduce((n, a) => n + wf(a), 0);
  for (const a of use) { r -= wf(a); if (r <= 0) return a; }
  return use[use.length - 1];
}
const isAnecdote = (a) => /^anecdote/.test(a.id);
// Catégorie d'un angle, dans la répartition « de quoi ils parlent ».
const angleCat = (a) => (isAnecdote(a) ? 'anecdotes' : a.game ? 'jeux' : a.id === 'bavardage' ? 'bavardage' : a.id === 'sobre' || a.id === 'titre' || a.id === 'programme' ? 'titres' : 'discussions');
// Culture courte : plutôt la culture du style, un film ou une série, que l'histoire détaillée d'un titre.
const CULTURE_W = { anecdote_culture: 3, anecdote_oeuvre: 2, anecdote_epoque: 1.5, anecdote: 1, anecdote_prev: 1, anecdote_lien: 1 };
const PROGRAMME_ANGLE = {
  solo: "Présente avec entrain le programme des prochaines minutes, puis lance le premier titre.",
  duo: "A présente le programme des prochaines minutes ; B réagit à l'un des titres (envie, surprise ou petite vanne) ; puis l'un des deux lance le premier."
};
// Présentation simple d'un titre, à deux (seul : l'angle « sobre »). Ni histoire, ni débat, ni jeu : c'est la part
// « titres » de la répartition, hors ouverture d'un programme. Pas de description du son : l'IA n'entend pas le titre.
const TITRE_ANGLE = { id: 'titre', txt: "Présentation simple du titre qui arrive : l'un donne le titre et l'artiste, l'autre ajoute un mot à lui (une envie, une attente, un souvenir d'écoute), et l'un des deux le lance. Court et net : ni anecdote, ni débat, ni jeu, et rien sur le son du morceau." };
// Angle d'une catégorie de la répartition. o : { duo, role, progLen, okA, recent }. null : rien de possible maintenant.
function catAngle(cat, o) {
  const list = o.duo ? ANGLES_DUO : ANGLES_SOLO;
  if (cat === 'titres') {
    if (o.role === 'programme' && o.progLen >= 2) return { id: 'programme', txt: o.duo ? PROGRAMME_ANGLE.duo : PROGRAMME_ANGLE.solo };
    return o.duo ? TITRE_ANGLE : list.find((a) => a.id === 'sobre');
  }
  if (cat === 'bavardage') return list.find((a) => a.id === 'bavardage');
  // 2.77.0 : une rubrique éteinte dans l'onglet Émission ne sort pas.
  const pool = list.filter((a) => angleCat(a) === cat && (!a.rub || rubriqueOn(a.rub)) && (!o.okA || o.okA(a)));
  if (!pool.length) return null;
  // Culture courte : plutôt la culture du style, un film ou une série, que l'histoire détaillée d'un titre.
  return pickAngle(pool, o.recent || [], () => true, cat === 'anecdotes' && o.role === 'culture' ? (a) => CULTURE_W[a.id] || 0.6 : null);
}

// Mots qui reviennent dans plusieurs des dernières annonces, et débuts de phrase déjà utilisés.
// Petits mots anglais, pour une radio en anglais (les autres langues n'ont pas de liste : seuls les mots de
// 5 lettres et plus y sont comptés, comme avant).
const STOP_EN = new Set(('about there their these those which would could should really think going gonna track music little right where while after before being every never always still again ' +
  'listening tonight today because other maybe through thing things something people gotta wanna great comes coming here’s what’s let’s next song songs').split(' '));
function overused(lines, skip) {
  // La liste des petits mots de 4 lettres est française : ils ne sont comptés que pour une radio en français.
  // Dans une autre langue, « that », « with » ou « nicht » auraient rempli la liste des mots à éviter.
  const lang = radioLang();
  const count = new Map();
  for (const l of lines) {
    // Les apostrophes séparent les mots (« l'autre », « qu’il ») : seuls les vrais mots sont comptés.
    const words = new Set((String(l).toLowerCase().match(/[a-zàâçéèêëîïôûùüÿœ-]{4,}/g) || [])
      .map((x) => x.replace(/^-+|-+$/g, '')).filter((x) => (x.length >= 5 ? !STOP_WORDS.has(x) && !(lang === 'en' && STOP_EN.has(x)) : lang === 'fr' && x.length === 4 && !STOP4.has(x)) && !skip.has(x)));
    for (const x of words) count.set(x, (count.get(x) || 0) + 1);
  }
  // Un mot court ne devient suspect qu'à partir de trois interventions.
  return [...count.entries()].filter((e) => e[1] >= (e[0].length >= 5 ? 2 : 3)).sort((a, b) => b[1] - a[1]).slice(0, 16).map((e) => e[0]);
}
// 2.70.1 (journal du 12 décembre : « les retours de tournage », « le camion », « le GPS » d'une émission à l'autre, sans
// être des motifs notés) : les mots revenus plusieurs fois dans l'émission d'avant (son journal d'antenne) se reposent
// aussi dans celle-ci.
// 2.70.3 (Luc : « regarde si ces modifications ne suppriment pas leur private joke ») : les mots de leurs blagues à eux
// (les running gags et les munitions de la fiche du duo, les expressions fétiches) ne sont jamais mis au repos ici.
function prevShowWords(s, atMs, skip) {
  const sid = s && s.id && !s.demo ? prevShowId(s, atMs || Date.now()) : '';
  if (!sid) return [];
  const not = new Set([...(skip || []), ...privateJokeWords()]);
  return overused(airJournal.filter((e) => e.sid === sid).map((e) => e.idea), not);
}
// 2.70.4 : mêmes rubriques que pour les running gags (GAG_HEAD, TEASE_HEAD), pour toutes les équipes.
function privateJokeWords() {
  const rel = settings.duoRelation || '';
  const paras = [];
  for (const b of headedBlocks(rel, GAG_HEAD).concat(headedBlocks(rel, TEASE_HEAD))) paras.push(b.inline, ...b.items);
  const said = typeof sayingsOf === 'function' ? sayingsOf().map((x) => x.text) : [];
  return new Set(paras.concat(said).join(' ').toLowerCase().split(/[^a-zàâçéèêëîïôûùüÿœ-]+/).map((w) => w.replace(/^-+|-+$/g, '')).filter((w) => w.length >= 4));
}
// 2.70.1 : des formules toutes faites qui revenaient d'une émission à l'autre (journal du 12 décembre : « J'arrive,
// j'arrive… voilà » quatre fois en une journée, « je vous ai gardé quelque chose » six fois en trois jours). Le contrôle
// des huit dernières interventions ne voit pas d'une émission à l'autre : une fois dite, chacune se repose deux jours.
const STOCK_FORMULAS = [
  { id: 'jarrive', re: /\bj'?arrive\W{1,4}j'?arrive\b/i },
  { id: 'garde', re: /\b(je vous ai|j'vous ai|je t'ai|on vous a) gard[ée]e?s? (quelque chose|un (petit )?(titre|truc|morceau))/i },
  { id: 'secret', re: /\b(titre|morceau) secret\b/i },
  { id: 'entend', re: /\bon t'entend à peine\b/i },
  { id: 'regie', re: /\bje file en r[ée]gie\b/i },
  { id: 'revenir', re: /\bbon,? pour revenir à\b/i },
  { id: 'aujuste', re: /\bc'est quoi,? au juste\b/i },
  { id: 'comparaison', re: /\bavec (la discrétion|l'élégance|la grâce|la souplesse) d'une? /i },
  // 2.71.1 (Luc, 14 décembre : « j'entends trop souvent coup de cœur par ci, coup de cœur par là »).
  { id: 'coeur', re: /\bcoups? de c(?:œ|oe)ur\b/i },
  // 2.71.2 (Luc, 14 décembre) : « vingt et une heures quatre sur Mood DJ », l'heure et la station dans la même phrase.
  { id: 'heurestation', re: /\bheures?\b[^.!?\n]{0,40}\bsur mood dj\b/i },
  // 2.74.0 (journal de Luc du 14 décembre) : les béquilles. Au repos deux jours, et dites à l'IA (say) tant qu'elles
  // se reposent : « ça tombe bien » collait deux choses sans rapport, « c'est parti » finissait une intervention sur trois.
  { id: 'tombebien', re: /(^|[^a-zà-ÿ])ça tombe bien\b/i, say: 'ça tombe bien' },
  // 2.74.2 (journaux des 14 et 15 décembre : « Comme promis », « Promesse tenue », « ce que j'avais promis » pour ouvrir
  // trois changements d'ambiance de suite).
  { id: 'promis', re: /\bpromesse tenue\b|\bcomme (?:je l'avais |on l'avait |on l'a |je l'ai )?promis\b|\bce que j'avais promis\b/i, say: 'comme promis, promesse tenue' },
  { id: 'parti', re: /\bc'est parti\b/i, say: "c'est parti" },
  { id: 'justela', re: /\bjuste là\s*[!.]/i, say: 'juste là' },
  { id: 'restez', re: /\brestez? avec nous\b/i, say: 'restez avec nous' },
  { id: 'ecoutent', re: /\bceux qui nous écoutent\b/i, say: 'pour ceux qui nous écoutent' },
  { id: 'trembler', re: /\bsans (trembler|détour)\b|\bje l'assume\b/i, say: 'je le dis sans trembler, je l’assume' },
  { id: 'rienvu', re: /\brien vu,? (j'ai )?rien entendu\b/i, say: "j'ai rien vu, rien entendu" },
  { id: 'plusfort', re: /\b(dis|peux) le dire plus fort\b|\bdis-le plus fort\b/i, say: 'dis-le plus fort' },
  { id: 'deuxnotes', re: /\ben deux notes\b|\bentre mille\b/i, say: 'reconnaître une voix en deux notes, entre mille' },
  // 2.78.0 (journal du 29 décembre) : « montez le son » et « on enchaîne avec » dans une intervention sur dix.
  { id: 'monteson', re: /\bmont(?:e|ez|ons) (?:donc |un peu |bien )?le (?:son|volume)\b/i, say: 'monte le son' },
  { id: 'enchaine', re: /\bon enchaîne (?:avec|sur)\b/i, say: 'on enchaîne avec' },
  // 2.78.0 : la même liste d'auditeurs pour ouvrir deux émissions, le 25 et le 29 décembre (« à vous sur la route, à vous
  // en cuisine, à vous qui bossez »). Trois semaines de repos.
  { id: 'auditoire', rest: 21 * 86400000, say: 'saluer ceux qui sont sur la route, en cuisine ou au travail',
    re: /\b(?:vous|ceux|celles)\b[^.!?\n]{0,60}(?:\broute\b|\bvolant\b|\bvoiture\b|cuisin|fourneaux|\bbureau\b|\bboulot\b|\bboss|\btravaill?)[^.!?\n]{0,80}(?:\broute\b|\bvolant\b|\bvoiture\b|cuisin|fourneaux|\bbureau\b|\bboulot\b|\bboss|\btravaill?)/i },
  // 2.78.1 (journaux du 26 au 29 décembre) : l'arrivée au micro (« Bon, je m'assois », « Bon, je m'installe ») et le passage
  // éclair (« t'arrives pile pour… », « je file ») toujours joués avec les mêmes mots.
  { id: 'installe', rest: 7 * 86400000, re: /\bje m'(?:assois|assieds|installe)\b/i, say: "je m'assois, je m'installe" },
  { id: 'pile', rest: 7 * 86400000, re: /\b(?:t'|tu )(?:arrives|tombes) (?:pile|à pic)(?![a-zà-ÿ])|\bvous (?:arrivez|tombez) (?:pile|à pic)(?![a-zà-ÿ])/i, say: 'tu arrives pile pour' },
  { id: 'file', rest: 4 * 86400000, re: /\bje file\b/i, say: 'je file' },
  { id: 'toutlemonde', re: /\bquestion que tout le monde se pose\b/i, say: 'une question que tout le monde se pose' }
];
// 2.74.0 : les béquilles au repos en ce moment, dites à l'IA avec les expressions trop entendues (payload restPhrases).
function stockResting(atMs) {
  const now = atMs || Date.now();
  const f = learn.formulas || {};
  return STOCK_FORMULAS.filter((x) => x.say && f[x.id] && now - f[x.id] < (x.rest || STOCK_REST_MS)).map((x) => x.say);
}
// 2.71.1 : là où un texte de l'IA est gardé puis relu par l'IA (la raison d'un choix d'animateur, le journal
// d'antenne, le conducteur), « coup de cœur » devient « choix » : l'expression ne revient plus par ce chemin.
const noCoeur = (t) => String(t || '').replace(/\bcoups? de c(?:œ|oe)ur\b/gi, 'choix');
const STOCK_REST_MS = 48 * 3600 * 1000;
const stockText = (t) => String(t || '').replace(/[’‘]/g, "'");
function stockFormula(text, atMs, skip) {
  const t = stockText(text);
  const now = atMs || Date.now();
  for (const f of STOCK_FORMULAS) {
    if (skip && skip.includes(f.id)) continue;
    const m = t.match(f.re);
    if (m && now - ((learn.formulas || {})[f.id] || 0) < (f.rest || STOCK_REST_MS)) return { why: 'formule', quote: m[0] };
  }
  // 2.72.0 : une expression au repos (entendue quatre fois en deux jours, ou « déjà entendu » dans tes avis).
  const rest = restPhraseHit(text);
  return rest ? { why: 'formule', quote: rest } : null;
}
// Une intervention passe à l'antenne : ses formules toutes faites partent au repos.
function noteFormulas(text) {
  const t = stockText(text);
  const hits = STOCK_FORMULAS.filter((f) => f.re.test(t));
  if (!hits.length) return;
  learn.formulas = Object.assign({}, learn.formulas || {});
  for (const f of hits) learn.formulas[f.id] = Date.now();
  saveLearn();
}
// 2.78.0 (journal de Luc du 29 décembre : « Bon, » dans 19 interventions sur 45, « Attends, » dans 12) : les petits mots qui
// ouvrent une réplique. Un par intervention, et jamais celui qu'on vient d'entendre : les autres sont coupés, sans appel
// d'IA (« Bon, on y va » devient « On y va »). Dans les langues où Mood DJ parle le plus ; jamais un « oui » ni un « non ».
const STARTERS = ['bon', 'attends', 'attendez', 'alors', 'allez', 'écoute', 'écoutez', 'franchement', 'eh bien', 'du coup', 'bref',
  'well', 'wait', 'okay', 'ok', 'listen', 'look', 'alright', 'all right', 'honestly', 'bueno', 'espera', 'oye', 'mira', 'vale', 'allora', 'aspetta', 'senti', 'beh', 'warte', 'na ja', 'tja', 'bom', 'olha', 'então'];
const STARTER_SRC = '(' + STARTERS.slice().sort((a, b) => b.length - a.length).join('|') + ')';
function startersIn(text) {
  const out = [];
  const re = new RegExp('(?:^|\\n|[.!?…]\\s+)(?:[A-C]\\s*:\\s*)?(?:>>\\s*)?(?:\\{[^}]*\\}\\s*)?' + STARTER_SRC + '\\s*[,…]', 'giu');
  for (const m of String(text || '').matchAll(re)) out.push(m[1].toLowerCase());
  return out;
}
// Ceux des quatre dernières interventions.
const startersResting = (lines) => [...new Set((lines || []).slice(-4).flatMap(startersIn))];
function cutStarters(text, resting) {
  const used = new Set(resting || []);
  const cut = [];
  let out = String(text || '');
  // Deux passes : « Bon, alors, on y va ».
  for (let i = 0; i < 2; i++) {
    const seen = new Set();
    out = out.replace(new RegExp('(^|\\n|[.!?…]\\s+)((?:[A-C]\\s*:\\s*)?(?:>>\\s*)?(?:\\{[^}]*\\}\\s*)?)' + STARTER_SRC + '\\s*[,…]\\s+(\\p{L})', 'giu'), (all, pre, head, w, l) => {
      const k = w.toLowerCase();
      if (!used.has(k) && !seen.size) { seen.add(k); return all; }
      if (!used.has(k) && i) return all;
      cut.push(w);
      return pre + head + l.toUpperCase();
    });
  }
  return { text: out, cut };
}
function openings(lines) {
  return lines.map((l) => String(l).split(/\s+/).slice(0, 4).join(' ')).filter((x) => x.length > 6);
}
// Contrôle après écriture (2.46) : ce texte ressemble-t-il trop à ce qui vient d'être dit ? Fait sur l'ordinateur,
// sans appel d'IA. Trois signes, du plus sûr au plus large :
//   debut   : les trois mêmes premiers mots qu'une des huit dernières interventions ;
//   formule : une suite de sept mots reprise à l'identique (les titres, les artistes et les rubriques ne comptent pas) ;
//   contenu : la moitié des mots porteurs en commun avec une des huit dernières.
// Seuils réglés sur le journal du 28/11 (55 interventions) : ils y relèvent l'éphéméride dite deux fois et les
// débuts de rubrique identiques, pas les interventions simplement voisines (40 % de mots communs au plus).
const simWords = (t) => String(t).toLowerCase().replace(/[’']/g, ' ').match(/[a-zàâçéèêëîïôûùüÿœ0-9]+/g) || [];
function sharedRun(a, b) {
  let best = 0;
  let end = 0;
  const prev = new Array(b.length + 1).fill(0);
  for (let i = 1; i <= a.length; i++) {
    let diag = 0;
    for (let j = 1; j <= b.length; j++) {
      const up = prev[j];
      prev[j] = a[i - 1] === b[j - 1] ? diag + 1 : 0;
      if (prev[j] > best) { best = prev[j]; end = i; }
      diag = up;
    }
  }
  return a.slice(end - best, end);
}
function tooClose(text, lines, skip) {
  const w = simWords(text);
  const recent = (lines || []).slice(-24).map(simWords).filter((x) => x.length >= 6);
  if (w.length < 8 || !recent.length) return null;
  const not = skip || new Set();
  const open = w.slice(0, 3).join(' ');
  if (recent.slice(-8).some((l) => l.slice(0, 3).join(' ') === open)) return { why: 'debut', quote: String(text).trim().split(/\s+/).slice(0, 5).join(' ') };
  for (const l of recent) {
    const run = sharedRun(w, l);
    if (run.length >= 7 && run.filter((x) => !not.has(x)).length >= 5) return { why: 'formule', quote: run.join(' ') };
  }
  const key = (ws) => new Set(ws.filter((x) => x.length > 3 && !STOP_WORDS.has(x) && !STOP4.has(x) && !not.has(x)));
  const k = key(w);
  if (k.size >= 8) {
    for (const l of recent.slice(-8)) {
      const kl = key(l);
      let n = 0;
      for (const x of k) if (kl.has(x)) n++;
      if (kl.size >= 8 && n / Math.min(k.size, kl.size) >= 0.5) return { why: 'contenu', quote: '' };
    }
  }
  return null;
}
// Mots des titres, des artistes, des prénoms et de la rubrique : ils reviennent forcément, ils ne comptent pas.
function airSkipWords(s, prev, next, extra) {
  const txt = [prev, next].concat((s.played || []).slice(-8)).filter(Boolean).map((t) => t.title + ' ' + t.artist)
    .concat([settings.hostName, settings.cohostName, s.guest && s.guest.name, 'mood dj'], extra || []).filter(Boolean).join(' ');
  return new Set(simWords(txt));
}

// Une autre conversation autour de la musique, sans fiche nécessaire : pour remplacer le jeu quand aucune fiche
// fiable ne permet de le poser.
function otherAngle(s, kind, duo, prev) {
  const lines = (s.lastLines || []).slice(-6);
  const list = (duo ? ANGLES_DUO : ANGLES_SOLO).filter((a) => angleCat(a) === 'discussions' && !a.facts && (!a.history || lines.length >= 2) && (!a.prev || !!prev));
  return withTopic(s, pickAngle(list, ((s.variety && s.variety.angles) || []).slice(-3), () => true), kind, !duo);
}
// Pas de fiche fiable pour l'anecdote ou le jeu tirés : leur part revient aux contenus qui n'en demandent pas
// (titres, discussions, bavardage), dans les proportions de la répartition. Jusqu'à la 2.44, une conversation
// prenait toujours la place, même quand le réglage n'en voulait aucune. Rend la nouvelle catégorie.
function replanNoFacts(s, plan, kind, prev, role, progLen) {
  const duo = !!plan.duo;
  const cat = drawCat(talkMix(), (k) => k === 'titres' || k === 'discussions' || (k === 'bavardage' && plan.mixed)) || 'titres';
  if (cat === 'titres') {
    plan.angle = catAngle('titres', { duo, role, progLen });
    plan.free = false;
    plan.pivot = '';
    if (duo && plan.angle.id === 'programme') plan.turns = Math.max(plan.turns || 0, 3);
  } else {
    plan.angle = cat === 'bavardage' ? withTopic(s, catAngle('bavardage', { duo }), kind, !duo) : otherAngle(s, kind, duo, prev);
    // Une intervention qui a déjà sa structure (dédicace, invité, réponse d'un jeu) la garde : la discussion s'y glisse,
    // elle ne la remplace pas (2.46 ; trouvé par la simulation : une conversation libre prenait la place d'une dédicace).
    plan.free = !!plan.mixed;
    if (plan.free && !plan.pivot) plan.pivot = drawPivot(s, !duo);
  }
  plan.cat = cat;
  plan.long = false;
  return cat;
}
// Forme du créneau réellement tenue : le programme, ou la rubrique (chronique, culture courte) quand elle raconte
// bien une anecdote. Une conversation ou une simple présentation n'en ont pas.
const formOf = (plan) => (plan.free ? null : plan.role === 'programme' ? 'programme' : plan.cat === 'anecdotes' ? plan.role : null);
// noFree : cette intervention a déjà sa structure (invité au micro, dédicace, réponse d'un jeu, choix d'un animateur).
function planAnnouncement(s, kind, prev, next, atMs, role, progLen, noFree) {
  const now = atMs || Date.now();
  const v = s.variety || (s.variety = { angles: [], timeAt: 0, weatherAt: 0, stationAt: 0, momentAt: 0 });
  // 2.52 : l'heure de l'intervention, pour savoir quelles familles de thèmes sont au repos à ce moment-là.
  v.planAt = now;
  const lines = (s.lastLines || []).slice(-6);
  const duoOn = settings.voiceEngine === 'gemini' && hasGemini && settings.duo;
  // Exemple « bavardage » des Réglages : toujours un moment de bavardage, quel que soit le réglage.
  const demoChat = s.demo === 'bavardage';
  // Le jeu : il faut une IA pour l'écrire, et pas de jeu déjà en attente de sa réponse.
  const gameCan = !!(settings.claudeAnnounce && hasKey && !s.demo && !s.hook);
  const mix = talkMix();
  const can = (k) => k !== 'jeux' || gameCan;
  const opening = role === 'programme' && progLen >= 2;
  // mixed : l'intervention suit la répartition. Jamais pour l'intro, ni quand elle a déjà sa structure.
  const mixed = !!(kind !== 'intro' && !noFree && !s.demo && !changeFor(s, next));
  // Catégorie de cette intervention. Hors répartition : la forme du créneau (programme, anecdote de la chronique ou
  // de la culture courte, tant que les anecdotes ont une part), sinon un tirage sans le bavardage hors musique.
  // 2.58 : au choix de l'IA, en carte blanche : le contenu prévu par son conducteur.
  const iaPick = mixed && iaMode() && iaFree() ? iaStep(s, next) : null;
  const iaCat = iaPick && iaPick.talk && IA_CATS.includes(iaPick.cat) && mix && can(iaPick.cat) ? iaPick.cat : '';
  const cat = demoChat ? 'bavardage' : kind === 'intro' ? null
    : iaCat ? iaCat
    : mixed ? drawCat(mix, can) || 'titres'
      : opening ? 'titres'
        : (role === 'chronique' || role === 'culture') && mix.anecdotes > 0 ? 'anecdotes'
          : drawCat(mix, (k) => k !== 'bavardage' && can(k)) || 'titres';
  // Conversation à la place de la forme habituelle du créneau : une discussion, un jeu, un bavardage ; ou une
  // anecdote à l'ouverture d'un programme (elle sert d'accroche, puis les titres à venir sont rappelés).
  const free = demoChat || (mixed && (cat === 'discussions' || cat === 'jeux' || cat === 'bavardage' || (cat === 'anecdotes' && opening)));
  // Une conversation se joue à deux, même par-dessus le fondu, où un seul animateur parle d'habitude six fois sur dix.
  const duo = duoOn && (kind !== 'talkover' || free || Math.random() < 0.4);
  // 2.52 : un angle de discussion dont tous les sujets ont une famille de thèmes au repos laisse la place aux autres.
  const rest = themeResting(s, now);
  const okA = (a) => (!a.history || lines.length >= 2) && (a.facts !== 'prev' || !!prev) && (a.facts !== 'both' || !!prev) && (!a.year || !!(next && next.year)) && (!a.prev || !!prev) &&
    (!a.game || gameCan) && (!ANGLE_TOPICS[a.id] || listAwake(ANGLE_TOPICS[a.id].concat(aiSubjectsFor(a.id, !duo)), a.id, rest));
  const recent = v.angles.slice(-3);
  let angle = cat ? catAngle(cat, { duo, role, progLen, okA, recent }) || catAngle('titres', { duo, role, progLen }) : null;
  angle = withTopic(s, angle, kind, !duo);
  const min = 60000;
  // 2.71.2 (Luc, 14 décembre) : l'heure toutes les 25 à 30 minutes, le nom de la station toutes les 20 à 25, et
  // jamais les deux dans la même intervention, sauf à l'intro (celui qui attend depuis le plus longtemps passe
  // d'abord) ; la météo, plus riche avec ses prévisions, toutes les 60 à 75 minutes, et sans le nom de la station.
  const timeGap = (kind === 'talkover' ? 45 : 25 + 5 * Math.random()) * min;
  const stationGap = (kind === 'talkover' ? 35 : 20 + 5 * Math.random()) * min;
  // 2.77.0 (journal de Luc du 16 décembre : deux fois « demain, bruine » en 1 h 17) : toutes les 2 heures (réglage :
  // jamais, rare, normale), et jamais deux fois la même information (weatherReport).
  const sayWeather = kind === 'interlude' && weatherFreq() !== 'jamais' && now - v.weatherAt > (weatherGapMin() + 15 * Math.random()) * min;
  let sayTime = kind === 'intro' || ((kind === 'interlude' || (kind === 'talkover' && Math.random() < 0.3)) && now - v.timeAt > timeGap);
  let sayStation = kind === 'intro' || (!sayWeather && (kind === 'interlude' || (kind === 'talkover' && Math.random() < 0.3)) && now - v.stationAt > stationGap);
  if (kind !== 'intro' && sayTime && sayStation) {
    if ((now - v.timeAt) / timeGap >= (now - v.stationAt) / stationGap) sayStation = false;
    else sayTime = false;
  }
  const plan = {
    duo, angle,
    sayTime, sayWeather, sayStation,
    momentOk: kind === 'intro' || (now - v.momentAt > 15 * min && Math.random() < 0.35),
    yearOk: Math.random() < 0.25,
    turns: duo ? (kind === 'talkover' ? (free ? pick([3, 3, 4]) : 2) : pick(kind === 'intro' ? [2, 3] : free ? [3, 4, 4, 5, 5] : [2, 3, 3, 4, 4, 5])) : 0,
    long: false,
    opener: duo && kind !== 'intro' && Math.random() < 0.4 ? 'B' : 'A',
    free, cat, mixed,
    // Une coupure de parole, de temps en temps seulement : la réplique qui coupe sera marquée « >> ».
    // 2.74.0 (journal de Luc du 14 décembre : 7 coupures en 25 interventions, souvent sur une demi-phrase sans raison) :
    // environ une fois sur six (avant : une sur quatre sur le début d'un titre, deux sur cinq en interlude).
    cuts: duo && Math.random() < (kind === 'talkover' ? 0.12 : 0.2) ? 1 : 0
  };
  // Une anecdote a le droit de prendre plus de place.
  if (angle && /^anecdote/.test(angle.id)) {
    plan.long = true;
    if (duo) plan.turns = kind === 'talkover' ? 3 : pick([4, 5, 5, 6]);
  }
  if (angle && angle.id === 'programme' && duo) plan.turns = kind === 'interlude' ? 4 : 3;
  // Conversation à l'ouverture d'un programme : une réplique de plus, pour le rappel des titres à venir.
  if (free && duo && opening) plan.turns = Math.max(plan.turns, 4);
  if (free) plan.pivot = drawPivot(s, !duo);
  // Un mini-jeu ou un dilemme demande au moins quatre répliques.
  if (duo && angle && (angle.format === 'minijeu' || angle.format === 'dilemme') && kind !== 'talkover') plan.turns = Math.max(plan.turns, 4);
  plan.role = role || null;
  const skip = new Set([prev, next].concat((s.played || []).slice(-8)).filter(Boolean).flatMap((t) => (t.title + ' ' + t.artist).toLowerCase().split(/[^a-zàâçéèêëîïôûùüÿœ]+/)));
  // Les prénoms des animateurs et leurs expressions fétiches ne sont pas des « mots trop entendus » : les
  // prénoms sont normaux, et les expressions ont leur propre dosage (ficheFocus).
  const own = [settings.hostName, settings.cohostName, s.guest && s.guest.name].concat(sayingsOf().map((x) => x.text));
  for (const w of own.filter(Boolean).join(' ').toLowerCase().split(/[^a-zàâçéèêëîïôûùüÿœ]+/)) if (w) skip.add(w);
  // Mots et images déjà entendus plusieurs fois dans toute l'émission (pas seulement les dernières annonces).
  // 2.69 : les motifs au repos (de l'émission ou de celle d'avant) d'abord : les mots ordinaires (« vraiment »,
  // « franchement ») ne les chassent plus de la liste, qui s'arrête à 16 mots.
  const rested = s.demo ? [] : motifsUsed(s, atMs).map((m) => m.head).filter((w) => !skip.has(w));
  const now16 = rested.concat(overused((s.lastLines || []).slice(-24), skip).filter((w) => !rested.includes(w))).slice(0, 16);
  // 2.70.1 : et jusqu'à six mots revenus plusieurs fois dans l'émission d'avant (prevShowWords).
  plan.avoid = now16.concat(prevShowWords(s, atMs, skip).filter((w) => !now16.includes(w)).slice(0, 6));
  plan.openers = openings(lines.slice(-4));
  // Noté tout de suite : deux préparations simultanées ne tirent pas le même angle.
  plan.prevWeatherAt = v.weatherAt;
  notePlan(s, plan, atMs);
  return plan;
}

function notePlan(s, plan, atMs) {
  const v = s.variety;
  const now = atMs || Date.now();
  if (plan.angle) v.angles = v.angles.concat([plan.angle.id]).slice(-6);
  if (plan.sayTime) v.timeAt = now;
  if (plan.sayWeather) v.weatherAt = now;
  if (plan.sayStation) v.stationAt = now;
  if (plan.momentOk) v.momentAt = now;
}

// Le nom à chercher pour un artiste (2.39) : le nom entier d'un groupe (« Earth, Wind & Fire », « Simon &
// Garfunkel », « Bob Marley & The Wailers »), l'artiste principal d'une collaboration (« Lady Gaga & Bradley
// Cooper »). Jusqu'à la 2.38, tout nom était coupé à la première virgule ou au premier « & » : 79 artistes du
// catalogue (158 titres) étaient cherchés sous un autre nom, parfois celui d'un autre groupe (« Earth »).
// La même règle est écrite dans background.js (firstArtistName) ; un test vérifie qu'elles donnent la même chose.
function mainArtist(name) {
  const full = String(name || '').replace(/\s+(?:feat\.?|ft\.?|featuring)\s.*$/i, '').replace(/\s+/g, ' ').trim();
  const m = full.match(/^(.*?)(?:,| & | x | × )(.*)$/i);
  if (!m) return full;
  const first = m[1].trim();
  // La première partie n'est un artiste à elle seule que si elle ressemble à un nom complet (deux mots au moins),
  // et si la suite n'est pas son groupe d'accompagnement (« & The Wailers », « & His Comets »).
  if (first.split(/\s+/).length < 2) return full;
  return /^(the|his|her|les|los|las|sus|ses|sons|friends)\b/i.test(m[2].trim()) ? full : first;
}
// Fiches gardées en cache : celles d'avant la 2.39 sont refaites une fois (mauvais article possible : l'album à la
// place de la chanson, un autre groupe à la place du bon).
const WIKI_REV = 2;
const wikiFresh = (c) => !!c && c.rev === WIKI_REV && Date.now() - c.at < WIKI_TTL;
// Ce que la page YouTube Music de l'artiste dit de lui (pour des anecdotes vraies).
async function artistFacts(name) {
  if (!name) return '';
  try {
    const a = await withTimeout(artistByName(mainArtist(name)), 4000);
    if (!a || !a.id) return '';
    const known = artistCache.pages[a.id];
    const page = await withTimeout(artistPageCached(a.id, (known && known.max) || 5), 5000);
    return (page && page.about) || '';
  } catch (e) { return ''; }
}

const progKeysFor = (s, t) => (roleFor(s, t) === 'programme' ? programmeOf(s, t).map((x) => x.key).join('|') : '');

// Article Wikipédia de l'artiste (formation, nom, membres, concerts, coulisses), gardé 60 jours.
async function artistWiki(name) {
  if (!name) return null;
  const k = 'artist:' + C.artistKey(mainArtist(name));
  const c = wikiCache[k];
  if (wikiFresh(c)) return c.text ? c : null;
  try {
    const r = await withTimeout(claude('wikiartist', { artist: name }), 8000);
    wikiCache[k] = { at: Date.now(), rev: WIKI_REV, text: (r && r.text) || '', lang: (r && r.lang) || '' };
    saveWikiCache();
    return wikiCache[k].text ? wikiCache[k] : null;
  } catch (e) { return null; }
}
// Sources structurées (MusicBrainz, Wikidata, Deezer, Wikipédia retrouvé par Wikidata), gardées 60 jours.
// Une réponse arrivée après le délai est quand même gardée : elle servira à l'annonce suivante.
function extCached(k, action, payload, ms, onErr) {
  const c = wikiCache[k];
  if (wikiFresh(c)) return Promise.resolve(c.data);
  const p = claude(action, payload).then((data) => {
    wikiCache[k] = { at: Date.now(), rev: WIKI_REV, data: data || {} };
    saveWikiCache();
    return data || {};
  });
  return withTimeout(p, ms).catch((e) => { if (onErr) onErr(e); return null; });
}
// 2.55 : Last.fm refuse maintenant certaines clés sans abonnement Pro (« Pro Required » : 24 refus en deux soirées
// dans le journal du 2 décembre). Au premier refus, Mood DJ ne le sollicite plus pendant 24 heures, et le dit dans
// Réglages › IA et clés. Une nouvelle clé remet le compteur à zéro.
// 2.60.0 : le refus ne passe pas tout seul (le journal du 4 décembre le montrait chaque jour, trois fois de suite au
// lancement) : Last.fm reste coupé jusqu'à ce que la clé change (ou que « Tester » la trouve bonne). Les appels déjà
// partis au moment du refus ne sont notés qu'une fois.
const LASTFM_PRO_PAUSE = 3650 * 24 * 3600e3;
let lastfmPause = { until: 0 };
const lastfmOn = () => hasLastfm && Date.now() >= (Number(lastfmPause.until) || 0);
function noteLastfmError(e) {
  const m = String((e && e.message) || e || '');
  if (!/abonnement Pro|Pro Required/i.test(m)) return;
  if (!lastfmOn()) return;
  lastfmPause = { until: Date.now() + LASTFM_PRO_PAUSE, at: Date.now(), pro: true };
  store({ lastfmPause });
  dlog('api', 'Last.fm coupé : la clé demande un abonnement Pro (il revient avec une nouvelle clé)');
}
const artistK = (name) => C.artistKey(mainArtist(name));
// Prochains concerts de l'artiste, dans le pays choisi, sur les 9 prochains mois : une recherche Google faite par
// Gemini avec la clé Gemini de l'auditeur (2.43, à la place de Ticketmaster). Gardés 5 jours ; proposés aux
// animateurs au plus une fois tous les 3 jours pour un même artiste. Chaque recherche peut être facturée par Google :
// le service en lance douze par jour au plus, et une recherche qui échoue n'est pas retentée avant une demi-heure.
const CONCERT_KEEP = 5 * 86400000;
const CONCERT_WAIT = 9000;
const concertsOn = () => settings.concerts === true && hasGemini;
const concertLines = new Map();
const concertAsks = new Map();
let concertPause = 0;
// Le dernier flash concert proposé aux animateurs : l'onglet En cours montre d'où viennent ses dates, avec les
// « suggestions de recherche » que Google demande d'afficher à côté d'un résultat de sa recherche.
let concertNote = null;
async function concertsFor(t) {
  // Même titre redemandé (fiches préparées à l'avance, puis annonce) : même ligne.
  const kept = concertLines.get(t.key);
  if (kept && Date.now() - kept.at < 2 * 3600e3) return kept.line;
  const line = await concertsLine(t);
  if (line) concertLines.set(t.key, { at: Date.now(), line });
  return line;
}
// Les réponses de plus de 5 jours et les restes de Ticketmaster sont retirés de la mémoire des fiches.
function pruneConcerts() {
  const now = Date.now();
  for (const k of Object.keys(wikiCache)) {
    if (/^tm(said)?:/.test(k) || (k.startsWith('gsc:') && now - wikiCache[k].at > CONCERT_KEEP)) delete wikiCache[k];
  }
}
// Une seule recherche à la fois par artiste. Sa réponse est gardée même si l'annonce ne l'a pas attendue jusqu'au bout.
function concertSearch(k, t, country) {
  let p = concertAsks.get(k);
  if (p) return p;
  p = claude('concerts', { artist: t.artist, title: t.title, country }).then((r) => {
    // Plafond du jour atteint : on n'y revient pas avant une heure.
    if (r && r.capped) { concertPause = Date.now() + 3600e3; dlog('annonce', 'concerts : plafond de recherches du jour atteint'); return null; }
    if (!r || !Array.isArray(r.events)) return null;
    pruneConcerts();
    const c = wikiCache[k] = { at: Date.now(), events: r.events, suggest: typeof r.suggest === 'string' ? r.suggest : '', sources: Array.isArray(r.sources) ? r.sources.slice(0, 6) : [] };
    saveWikiCache();
    dlog('annonce', 'concerts : recherche faite', { artiste: t.artist, dates: r.events.length, cle: r.cle || '', sources: c.sources.join(', ') });
    return c;
  }).catch((e) => {
    concertPause = Date.now() + 30 * 60e3;
    dlog('annonce', 'concerts : ' + e.message + ' (nouvel essai dans une demi-heure)');
    return null;
  }).finally(() => { concertAsks.delete(k); });
  concertAsks.set(k, p);
  return p;
}
// Les dates, dites comme un animateur les dirait. Trois soirs ou plus dans la même ville le même mois : le mois
// suffit (« plusieurs soirs en décembre à Paris »). C'est aussi là que la recherche se trompe parfois d'un jour.
function concertItems(list, home) {
  const near = (e) => (home && C.norm(e.city) === home ? ', près de chez toi' : '');
  const fmt = (e) => {
    const [y, m, d] = e.date.split('-').map(Number);
    return dayLabel(new Date(y, m - 1, d)) + ' ' + y + ' à ' + e.city + (e.venue ? ' (' + e.venue + ')' : '') + (e.festival ? ', au festival ' + e.festival : '') + near(e);
  };
  // D'abord une date dans ta ville si elle existe, puis les plus proches dans le temps.
  const sorted = list.slice().sort((a, b) => (home && C.norm(b.city) === home ? 1 : 0) - (home && C.norm(a.city) === home ? 1 : 0) || a.date.localeCompare(b.date));
  const groups = [];
  for (const e of sorted) {
    const gk = C.norm(e.city) + '|' + e.date.slice(0, 7);
    const g = groups.find((x) => x.k === gk);
    if (g) g.list.push(e); else groups.push({ k: gk, list: [e] });
  }
  const out = [];
  for (const g of groups) {
    const e = g.list[0];
    const [y, m] = e.date.split('-').map(Number);
    if (g.list.length >= 3) out.push('plusieurs soirs en ' + MONTHS[m - 1] + ' ' + y + ' à ' + e.city + (e.venue ? ' (' + e.venue + ')' : '') + near(e));
    else for (const x of g.list) out.push(fmt(x));
  }
  return out.slice(0, 4);
}
async function concertsLine(t) {
  const ak = artistK(t.artist);
  const country = settings.concertCountry === 'all' ? '' : (settings.concertCountry || 'FR');
  const k = 'gsc:' + ak + '|' + country;
  const saidK = 'gscsaid:' + ak;
  if (wikiCache[saidK] && Date.now() - wikiCache[saidK].at < 3 * 86400000) return '';
  let c = wikiCache[k];
  if (!c || Date.now() - c.at > CONCERT_KEEP) {
    if (Date.now() < concertPause) return '';
    c = await withTimeout(concertSearch(k, t, country), CONCERT_WAIT).catch(() => null);
    if (!c) return '';
  }
  const iso = (ms) => new Date(ms).toISOString().slice(0, 10);
  const today = iso(Date.now());
  const limit = iso(Date.now() + 270 * 86400000);
  // Gardées cinq jours : une date passée entre-temps ne s'annonce plus.
  const list = (c.events || []).filter((e) => e && typeof e.date === 'string' && e.city && e.date >= today && e.date <= limit);
  if (!list.length) return '';
  const items = concertItems(list, C.norm(settings.weatherCity || ''));
  wikiCache[saidK] = { at: Date.now() };
  saveWikiCache();
  concertNote = { artist: t.artist, at: Date.now(), suggest: c.suggest || '', sources: c.sources || [] };
  return 'Concerts à venir de ' + t.artist + " (d'après une recherche en ligne, à présenter comme annoncés ; nous sommes le " + dayLabel(new Date()) + ' ' + new Date().getFullYear() + ') : ' + items.join(' ; ') + '.';
}
// 2.64.0 : les paroles (choix de Luc : pour les intros, les désannonces, et ainsi de suite ; réglage « lyrics », éteint
// d'office : chaque annonce coûte plus cher, une clé gratuite s'épuiserait vite). Lues sur YouTube Music quand il les a,
// gardées le temps de la page (une demande
// par titre), envoyées à l'IA en partie (LYRICS_MAX signes) pour qu'elle sache de quoi parle la chanson. Jamais lues à
// l'antenne : la consigne l'interdit, et quotesLyrics() fait réécrire l'intervention sans les paroles si six mots
// d'affilée en sont recopiés.
const LYRICS_MAX = 1800;
const LYRIC_RUN = 6;
const lyricsCache = new Map();
const lyricsOn = () => settings.lyrics === true;
async function lyricsFor(t) {
  if (!t || !t.videoId) return null;
  if (lyricsCache.has(t.videoId)) return lyricsCache.get(t.videoId);
  let r = null;
  try {
    r = await call('lyrics', t.videoId);
  } catch (e) {
    dlog('annonce', 'paroles indisponibles : ' + e.message, { titre: t.title });
    return null;
  }
  const v = r && r.text ? { title: t.title, artist: t.artist, text: String(r.text), source: String(r.source || '').slice(0, 40) } : null;
  if (lyricsCache.size >= 120) lyricsCache.delete(lyricsCache.keys().next().value);
  lyricsCache.set(t.videoId, v);
  dlog('annonce', v ? 'paroles trouvées' : 'pas de paroles sur YouTube Music', { titre: t.title, signes: v ? v.text.length : 0, source: v ? v.source : '' });
  return v;
}
// Ce qui part à l'IA : le titre, l'artiste et le début des paroles, pour le titre d'avant et le suivant.
async function lyricsPair(prev, next) {
  const [a, b] = await Promise.all([prev ? lyricsFor(prev) : null, next ? lyricsFor(next) : null]);
  if (!a && !b) return null;
  const view = (x) => (x ? { title: x.title, artist: x.artist, text: x.text.slice(0, LYRICS_MAX) } : null);
  return { previous: view(a), next: view(b) };
}
// Six mots d'affilée des paroles dans le texte écrit (sans compter ceux qui ne sont que les mots du titre) : recopié.
function lyricGrams(x) {
  const titleW = new Set(plainWords(x.title).split(' '));
  const w = plainWords(x.text).split(' ').filter(Boolean);
  const out = new Set();
  for (let i = 0; i + LYRIC_RUN <= w.length; i++) {
    const g = w.slice(i, i + LYRIC_RUN);
    if (!g.every((y) => titleW.has(y))) out.add(g.join(' '));
  }
  return out;
}
// 2.77.0 (journal de Luc du 16 décembre : trois réécritures pour rien) : les titres eux-mêmes (« A Girl's Gotta Do (What
// A Girl's Gotta Do) », « Save a Horse (Ride a Cowboy) ») sont souvent dans leurs paroles ; dits à l'antenne, ce n'est pas
// une citation. titles : les titres et artistes dont les mots ne comptent pas.
const lyricPlain = (x) => String(x || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
function quotesLyrics(text, list, titles) {
  let t = ' ' + lyricPlain(text) + ' ';
  const names = [];
  for (const x of titles || []) {
    const full = lyricPlain(x);
    if (!full) continue;
    names.push(full);
    // Le titre sans ses parenthèses, et chaque parenthèse à part.
    const main = lyricPlain(String(x).replace(/[([][^)\]]*[)\]]/g, ' '));
    if (main) names.push(main);
    for (const m of String(x).match(/[([]([^)\]]+)[)\]]/g) || []) names.push(lyricPlain(m));
  }
  for (const n of names.filter((n) => n.split(' ').length >= 2).sort((a, b) => b.length - a.length)) t = t.split(' ' + n + ' ').join(' | ');
  const pieces = t.split('|').map((p) => p.trim().split(' ').filter(Boolean));
  for (const x of list || []) {
    if (!x) continue;
    const grams = lyricGrams(x);
    for (const w of pieces) for (let i = 0; i + LYRIC_RUN <= w.length; i++) if (grams.has(w.slice(i, i + LYRIC_RUN).join(' '))) return w.slice(i, i + LYRIC_RUN).join(' ');
  }
  return '';
}

// Toutes les fiches d'un titre : page YouTube Music de l'artiste, son article Wikipédia, l'article du morceau,
// puis les faits MusicBrainz, Wikidata et Deezer.
// opts.concerts === false : sans les prochains concerts (fiches préparées d'avance, jeux). Leur recherche peut
// être facturée et le flash n'est proposé qu'une fois tous les trois jours : on ne la lance que pour le dire.
async function factsFor(t, opts) {
  if (!t) return { text: '', src: '' };
  const ak = artistK(t.artist);
  const [about, wiki0, song0, mbA, mbR, dz, lfm, dg] = await Promise.all([
    artistFacts(t.artist), artistWiki(t.artist), songFacts(t),
    extCached('mba:' + ak, 'mbartist', { artist: t.artist }, 7000),
    // Deux recherches au lieu d'une (version d'origine), à une demande par seconde : un peu plus de temps laissé.
    extCached('mbr:' + t.key, 'mbrecording', { artist: t.artist, title: t.title }, 10000),
    extCached('dz:' + t.key, 'deezer', { artist: t.artist, title: t.title, duration: t.listedDur || t.duration || 0 }, 5000),
    lastfmOn() ? extCached('lfm:' + t.key, 'lastfm', { artist: t.artist, title: t.title }, 5000, noteLastfmError) : null,
    hasDiscogs ? extCached('dg:' + t.key, 'discogs', { artist: t.artist, title: t.title }, 6000) : null
  ]);
  // Concerts : prochaines dates (recherche Google de Gemini, gardées 5 jours) et place du morceau sur scène (Setlist.fm).
  const concertsP = concertsOn() && !(opts && opts.concerts === false) ? concertsFor(t) : Promise.resolve('');
  const setlistP = hasSetlist && mbA && mbA.mbid
    ? extCached('sl:' + mbA.mbid + '|' + t.key, 'setlist', { mbid: mbA.mbid, artist: t.artist, title: t.title }, 5000)
    : Promise.resolve(null);
  const artistQ = (mbA && mbA.qid) || '';
  const songQ = (mbR && mbR.qid) || '';
  // Pas d'article trouvé par la recherche : Wikidata donne le bon, en français, en anglais ou dans une autre langue.
  const [wd, wikiQ, songQd] = await Promise.all([
    artistQ || songQ ? extCached('wd:' + artistQ + '|' + songQ, 'wikidata', { artistQ, songQ }, 4000) : null,
    !wiki0 && artistQ ? extCached('wq:' + artistQ, 'wikiqid', { qid: artistQ, kind: 'artist', style: t.style || '' }, 4000) : null,
    !song0 && songQ ? extCached('wq:' + songQ + ':song', 'wikiqid', { qid: songQ, kind: 'song', style: t.style || '' }, 4000) : null
  ]);
  const [concerts, sl] = await Promise.all([concertsP, setlistP]);
  const wiki = wiki0 || (wikiQ && wikiQ.text ? wikiQ : null);
  const song = song0 || (songQd && songQd.text ? songQd : null);
  const LANG_NAMES = { en: 'anglais', br: 'breton', ga: 'irlandais', gd: 'gaélique écossais', cy: 'gallois', de: 'allemand', es: 'espagnol', it: 'italien', pt: 'portugais', nl: 'néerlandais', sv: 'suédois', fi: 'finnois', no: 'norvégien', ja: 'japonais', ko: 'coréen', zh: 'chinois', ar: 'arabe' };
  const en = (x) => (x && x.lang && x.lang !== 'fr' ? ', en ' + (LANG_NAMES[x.lang] || x.lang) + ' : traduis' : '');
  // Deezer : la popularité ; la date et l'album seulement si MusicBrainz n'a rien (Deezer donne souvent
  // ceux d'une compilation). Le tempo est gardé mais pas dit : Deezer le donne parfois doublé ou divisé par deux.
  const mbDated = !!(mbR && /Première sortie/.test(mbR.text || ''));
  const dzLine = dz ? [!mbDated && dz.release ? 'sorti le ' + dz.release + (dz.album ? ' (album « ' + dz.album + ' »)' : '') : '',
    dz.rank >= 750000 ? 'très écouté sur Deezer' : ''].filter(Boolean).join(', ') : '';
  // Ordre des fiches (2.39). Les consignes en gardent 8 500 signes : ce qui vient en dernier est coupé. La fiche du
  // morceau, la meilleure matière pour une anecdote sur le titre, venait tout à la fin. Elle passe juste après
  // les faits courts ; l'article de l'artiste et sa bio Last.fm, plus longs et moins précis, ferment la marche.
  // Article de l'album du même nom, faute d'article sur la chanson : dit comme tel, pour que son histoire ne soit
  // pas racontée comme celle de la chanson.
  const songHead = song && song.kind === 'album'
    ? "Article sur l'album du même nom « " + t.title + ' » (Wikipédia' + en(song) + " ; c'est l'album, pas la chanson : n'attribue pas à la chanson ce qui est dit de l'album) : "
    : 'Fiche du morceau « ' + t.title + ' » (Wikipédia' + en(song) + ') : ';
  const text = [
    mbA && mbA.text ? "Données sur l'artiste " + t.artist + ' (MusicBrainz, noms d\'instruments en anglais : traduis) : ' + mbA.text : '',
    mbR && mbR.text ? 'Données sur le morceau « ' + t.title + ' » (MusicBrainz) : ' + mbR.text : '',
    wd && wd.artist ? "Données sur l'artiste " + t.artist + ' (Wikidata) : ' + wd.artist : '',
    wd && wd.song ? 'Données sur le morceau « ' + t.title + ' » (Wikidata) : ' + wd.song : '',
    dzLine ? 'Le morceau « ' + t.title + ' » (Deezer) : ' + dzLine + '.' : '',
    concerts,
    sl && sl.text ? 'Sur scène (Setlist.fm) : ' + sl.text : '',
    dg && dg.text ? 'Le morceau « ' + t.title + ' » (Discogs) : ' + dg.text : '',
    lfm && lfm.song ? 'Écoutes du morceau (Last.fm, tags en anglais : traduis) : ' + lfm.song : '',
    song ? songHead + song.text : '',
    about ? "Fiche de l'artiste " + t.artist + ' (YouTube Music) : ' + about : '',
    wiki ? "Article sur l'artiste " + t.artist + ' (Wikipédia' + en(wiki) + ') : ' + wiki.text : '',
    lfm && lfm.artist ? "L'artiste " + t.artist + ' (Last.fm, en anglais si pas de version française : traduis) : ' + lfm.artist : ''
  ].filter(Boolean).join('\n');
  const src = [about ? 'artiste' : '', wiki ? (wiki === wiki0 ? 'article' : 'article-' + (wiki.lang || '?')) : '', song ? (song.kind === 'album' ? 'album' : song === song0 ? 'morceau' : 'morceau-' + (song.lang || '?')) : '',
    mbA && mbA.text ? 'mb-artiste' : '', mbR && mbR.text ? 'mb-morceau' : '', wd && (wd.artist || wd.song) ? 'wikidata' : '', dzLine ? 'deezer' : '',
    dg && dg.text ? 'discogs' : '', lfm && (lfm.song || lfm.artist) ? 'lastfm' : '',
    sl && sl.text ? 'setlist' : '', concerts ? 'concerts' : ''].filter(Boolean).join('+');
  return { text, src };
}
const MONTHS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
const dayLabel = (d) => (d.getDate() === 1 ? '1er' : d.getDate()) + ' ' + MONTHS[d.getMonth()];
// « Ça s'est passé un 25 novembre » : faits musicaux du jour, d'abord ceux qui touchent aux artistes de ce soir.
async function ephemerideItems(d, s) {
  const k = 'eph:' + d.getDate() + '-' + (d.getMonth() + 1);
  let c = wikiCache[k];
  if (!c || Date.now() - c.at >= WIKI_TTL) {
    try {
      const r = await withTimeout(claude('ephemeride', { day: d.getDate(), month: d.getMonth() + 1 }), 7000);
      c = wikiCache[k] = { at: Date.now(), items: Array.isArray(r && r.items) ? r.items.slice(0, 40) : [] };
      saveWikiCache();
    } catch (e) { return []; }
  }
  const names = s.played.concat(s.current ? [s.current] : [], s.queue).map((t) => C.norm(t.artist)).filter((a) => a.length > 3);
  const word = C.norm(styleText(s.sel)).split(' ')[0] || '';
  const score = (x) => { const n = C.norm(x.text); return (names.some((a) => n.includes(a)) ? 3 : 0) + (word.length > 2 && n.includes(word) ? 1 : 0) + Math.random(); };
  return (c.items || []).slice().sort((a, b) => score(b) - score(a)).slice(0, 10);
}
// Petites statistiques d'écoute pour un clin d'œil (au plus une fois toutes les 30 min).
function statsFor(s, t, now) {
  const v = s.variety;
  if (!t || now - (v.statsAt || 0) < 30 * 60e3 || Math.random() > 0.3) return '';
  const plays = learn.plays || {};
  // 2.78.1 : sans le passage en cours, noté dès le début du titre.
  const within = (arr) => (arr || []).filter((x) => now - x < 30 * 86400000 && x !== t.notedAt).length;
  const n = within(plays[t.key]);
  const na = within(plays['a:' + C.artistKey(t.artist)]);
  let txt = '';
  // 2.35 : dit comme une statistique de la station (sa programmation), jamais comme les habitudes de quelqu'un.
  if (n >= 3) txt = 'Ce titre est déjà passé ' + n + " fois à l'antenne de Mood DJ ces 30 derniers jours : c'est un habitué de la programmation.";
  else if (na >= 8) txt = na + ' titres de ' + t.artist + " sont passés à l'antenne de Mood DJ ces 30 derniers jours.";
  if (txt) v.statsAt = now;
  return txt;
}
// Clin d'œil local : la fiche parle de la ville de l'auditeur.
function localHint(facts) {
  const city = (settings.weatherCity || '').trim();
  if (!city || !facts) return '';
  const esc = city.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const re = new RegExp(esc, 'i');
  const body = String(facts).replace(/^(?:Fiche|Article)[^:\n]{0,120}:\s*/gm, '');
  const sentence = body.split(/(?<=[.!?])\s+|\n/).find((x) => re.test(x));
  return sentence ? 'la fiche mentionne : « ' + sentence.trim().slice(0, 220) + " », ce qui parle aux auditeurs de la région de " + city + '.' : '';
}
// Nom de la rubrique (et son petit jingle) pour la chronique et la culture courte.
function rubriqueFor(role, angle, o) {
  if (o.hookAnswer) return { name: o.hookAnswer.type === 'pari' ? 'Vrai ou faux, la réponse' : 'La réponse', sting: 'pari' };
  if (o.express) return { name: gameById(o.express.game).rub, sting: 'pari' };
  if (o.eph) return { name: "Ça s'est passé un " + o.eph.date, sting: 'ephemeride' };
  if (o.episode) return { name: 'Le feuilleton de la soirée', sting: 'feuilleton' };
  const id = angle && angle.id;
  if (id === 'anecdote_epoque' && o.next && o.next.year) return { name: 'Retour en ' + o.next.year, sting: 'culture' };
  // 2.77.0 : les rubriques ont leur nom à l'antenne.
  const RUB_OF = { anecdote_saviez: 'saviez', anecdote_metier: 'metier', anecdote_chiffre: 'chiffre', pitch: 'pitch', flashback: 'flashback' };
  if (RUB_OF[id]) return { name: rubriqueName(RUB_OF[id]), sting: id === 'pitch' || id === 'flashback' ? 'histoire' : 'culture' };
  if (role === 'chronique') return { name: "L'histoire derrière le tube", sting: 'histoire' };
  return { name: 'La minute culture', sting: 'culture' };
}

// ------------------------------------------------- grille d'émissions
// settings.schedule : [{ id, name, days: [0..6], time: 'HH:MM', minutes (0 = en continu), amb (nom
// d'une de Mes ambiances, ou '' pour les réglages enregistrés avec l'émission), sel, wake, on }].
const DAY_NAMES = ['dim.', 'lun.', 'mar.', 'mer.', 'jeu.', 'ven.', 'sam.'];
const DAY_NAMES_EN = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
// Le jour dans la langue de l'interface.
const dayName = (d) => (uiIsEnglish() ? DAY_NAMES_EN : DAY_NAMES)[d];
function scheduleSnap(e) {
  const a = e.amb ? savedAmb.find((x) => x.name === e.amb) : null;
  const snap = Object.assign(clone(DEFAULT_SEL), clone(a ? a.sel : (e.sel || sel)));
  snap.prompt = snap.prompt || '';
  // 2.77.8 : la notoriété des titres n'est pas gardée avec une ambiance : c'est celle du curseur.
  snap.fame = fameStep(sel.fame);
  // 2.77.9 : les clips vidéo le sont ; une ambiance enregistrée avant ne les connaît pas : le choix du panneau.
  const kept = a ? a.sel : e.sel;
  if (!kept || kept.clips === undefined) snap.clips = clipMode(sel);
  if (Number(e.minutes) > 0) { snap.mode = 'fixe'; snap.duration = String(Number(e.minutes)); } else snap.mode = 'continu';
  if (e.wake && !a && !e.sel) snap.moment = 'reveil';
  return snap;
}
function waitBridge(ms) {
  return new Promise((resolve) => {
    const t0 = Date.now();
    const tick = () => { if (bridgeReady || Date.now() - t0 > ms) resolve(bridgeReady); else setTimeout(tick, 500); };
    tick();
  });
}
let scheduledBusy = false;
async function startScheduled(e) {
  if (scheduledBusy) return;
  scheduledBusy = true;
  try {
    if (!(await waitBridge(60000))) { toast(rawText(inLang("L'émission « " + e.name + " » n'a pas pu démarrer : YouTube Music n'était pas prêt.", 'The show “' + e.name + "” couldn't start: YouTube Music wasn't ready.")), null, 12000); return; }
    autoplayGuardOn = false;
    dlog('session', 'émission programmée', { nom: e.name, heure: e.time, duree: e.minutes || 'continu', reveil: !!e.wake });
    toast(rawText((e.wake ? inLang('Réveil : ', 'Wake-up: ') : inLang('Émission programmée : ', 'Scheduled show: ')) + inLang('« ' + e.name + ' » commence.', '“' + e.name + '” is starting.')), null, 8000);
    // 2.47 : une ambiance enregistrée retient sa formule d'émission ; la grille la reprend avec elle.
    const amb = e.amb ? savedAmb.find((x) => x.name === e.amb) : null;
    if (amb && formulaKnown(amb.formula) && amb.formula !== formulaId()) { switchFormula(amb.formula, true); dlog('session', 'formule de l’ambiance', { formule: formulaName(amb.formula) }); }
    await startSession(scheduleSnap(e), { show: { id: e.id, name: e.name, wake: !!e.wake, minutes: Number(e.minutes) || 0 } });
    if (e.wake && session && session.show && session.show.id === e.id) wakeRamp(session);
  } finally {
    scheduledBusy = false;
  }
}
// Réveil en douceur : le volume part bas et remonte sur trois minutes jusqu'au réglage habituel.
// 2.77.9 : l'auditeur garde la main (dès qu'il touche au volume, la montée s'arrête), et une émission arrêtée ou
// remplacée pendant la montée rend le volume habituel (wakeEnd). Avant, il était remis toutes les 10 secondes, et un
// arrêt en route le laissait bas.
async function wakeRamp(s) {
  const target = Math.max(30, Math.min(100, Number(ps.volume) || 70));
  let v = Math.round(target * 0.15);
  const w = s.wake = { target, set: v, at: Date.now(), id: 0 };
  await callSafe('setVolume', v);
  if (s.wake !== w) return;
  const step = Math.max(1, Math.round((target - v) / 18));
  w.id = setInterval(() => {
    if (session !== s || s.status === 'ended') { wakeEnd(s); return; }
    if (wakeTouched(w)) {
      wakeStop(s);
      dlog('session', 'réveil : le volume est réglé à la main, la montée s’arrête', { pose: w.set, choisi: ps.volume });
      return;
    }
    v = Math.min(target, v + step);
    w.set = v;
    w.at = Date.now();
    callSafe('setVolume', v);
    if (v >= target) wakeStop(s);
  }, 10000);
}
// Le lecteur dit son volume deux fois par seconde : un écart avec le dernier volume posé vient de l'auditeur (le son
// coupé aussi). Un état d'avant ce volume ne prouve rien.
function wakeTouched(w) {
  if (psAt < w.at + 1000) return false;
  return !!ps.muted || (Number.isFinite(Number(ps.volume)) && Math.abs(Number(ps.volume) - w.set) > 2);
}
// La montée s'arrête là où elle en est.
function wakeStop(s) {
  const w = s && s.wake;
  if (!w) return null;
  clearInterval(w.id);
  s.wake = null;
  return w;
}
// L'émission s'arrête pendant la montée : le volume habituel revient, sauf si l'auditeur a choisi le sien.
function wakeEnd(s) {
  const w = wakeStop(s);
  if (w && !wakeTouched(w)) callSafe('setVolume', w.target);
}
// Onglet ouvert par la grille (aucun n'était prêt) : l'émission démarre dès qu'il est chargé.
async function checkGridPending() {
  try {
    const { gridPending } = await chrome.storage.local.get(['gridPending']);
    if (!gridPending || Date.now() - gridPending.at > 5 * 60000) return;
    await chrome.storage.local.remove('gridPending');
    const e = (settings.schedule || []).find((x) => x.id === gridPending.id);
    if (e) startScheduled(e);
  } catch (err) { /* ignore */ }
}
// Prochaine émission de la grille (pour l'annoncer en fin d'émission et l'afficher).
function nextScheduled(fromMs) {
  const list = (settings.schedule || []).filter((e) => e && e.on !== false && e.time && (e.days || []).length);
  let best = null;
  const from = new Date(fromMs || Date.now());
  for (const e of list) {
    const [hh, mm] = e.time.split(':').map(Number);
    for (let d = 0; d < 8; d++) {
      const x = new Date(from.getFullYear(), from.getMonth(), from.getDate() + d, hh || 0, mm || 0);
      if (x <= from || !e.days.includes(x.getDay())) continue;
      if (!best || x < best.at) best = { e, at: x };
      break;
    }
  }
  return best;
}
// en : écrit en anglais pour l'interface (« today at 7:30 ») ; les animateurs, eux, reçoivent le français.
function whenText(at, en) {
  const now = new Date();
  const d0 = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const days = Math.round((new Date(at.getFullYear(), at.getMonth(), at.getDate()) - d0) / 86400000);
  if (en) {
    return (days === 0 ? 'today' : days === 1 ? 'tomorrow' : ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'][at.getDay()]) +
      ' at ' + at.getHours() + ':' + String(at.getMinutes()).padStart(2, '0');
  }
  const hm = at.getHours() + ' h' + (at.getMinutes() ? ' ' + String(at.getMinutes()).padStart(2, '0') : '');
  return (days === 0 ? "aujourd'hui" : days === 1 ? 'demain' : ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi'][at.getDay()]) + ' à ' + hm;
}

// Bilan de fin d'émission : quelques souvenirs, les invités, le score, puis la prochaine émission de la grille.
// 2.59.0 : le bilan s'écrit et se met en voix pendant le dernier titre (dernier d'une sélection fixe, ou après
// « Terminer l'émission »), pour passer dès que la musique s'arrête. Avant, il n'était demandé qu'une fois la musique
// en pause : un silence de 10 à 25 s. last : le titre qui joue encore, compté dans le bilan.
const RECAP_LEAD = 75;
function lastTrackNow(s) {
  if (!s || s.status !== 'playing' || !s.current || s.current.guest) return false;
  if (s.finishing) return true;
  return s.mode === 'fixe' && !s.queue.length && !s.filling && !needMore(s);
}
async function prepareRecap(s, last) {
  const played = s.played.concat(last ? [last] : []).filter((t) => t && t.title && !t.guest);
  if (played.length < 3) return null;
  const counts = {};
  for (const t of played) counts[t.artist] = (counts[t.artist] || 0) + 1;
  const artists = Object.entries(counts).sort((a, b) => b[1] - a[1]).map((x) => x[0]);
  const kept = played.filter((t) => !t.skipped);
  const highlights = [kept[0], kept[Math.floor(kept.length / 2)], kept[kept.length - 1]].filter((t, i, a) => t && a.indexOf(t) === i).map((t) => spokenTitle(t.title) + ' de ' + t.artist);
  const nx = nextScheduled();
  const tp = timeParts(new Date(Date.now() + (last ? Math.max(0, ((ps.duration || last.duration || 0) - (ps.time || 0))) * 1000 : 0)));
  const duo = useGemini() && settings.duo;
  const g = hostGenders();
  const host = (settings.hostName || 'Alex').trim() || 'Alex';
  const cohost = (settings.cohostName || 'Sam').trim() || 'Sam';
  const sec = (s.playedSec || 0) + (last ? (Number(last.duration) || ps.duration || 0) : 0);
  radioLog(s, last ? 'Bilan de fin : préparé pendant le dernier titre…' : 'Bilan de fin : préparation…');
  const t0 = Date.now();
  let text = '';
  try {
    text = await withTimeout(claude('announce', {
      kind: 'outro', host, style: settings.hostStyle, listener: (settings.listenerName || '').trim(), time: tp.time, partOfDay: tp.part, today: dateParts(new Date()), lang: radioLang(), accent: accentOf('A'), accentB: duo ? accentOf('B') : '',
      sayTime: false, duo, turns: duo ? 4 : 0, cohost, cohostStyle: settings.cohostStyle, hostGender: g.host, cohostGender: g.cohost,
      tags: useGemini(), emotion: emotionFor(s, 'outro', null, null, {}), sfx: false, sing: false, recent: (s.lastLines || []).slice(-4),
      show: s.show ? { name: s.show.name } : null, power: aiPower(), persona: personaPayload(duo, false, null), lore: lorePayload(s, 'outro'),
      recap: { count: played.length, minutes: Math.max(1, Math.round(sec / 60)), artists, highlights,
        guests: (s.guestList || []).map((x) => x.name + ' (' + x.role + ')'), dedics: (s.dedicList || []).length, score: s.score || null,
        hostName: host, cohostName: cohost, next: nx ? { name: nx.e.name, when: whenText(nx.at) } : null }
    }), aiTimeout(15000));
  } catch (e) { dlog('annonce', 'bilan : ' + e.message); return null; }
  if (!text || session !== s) return null;
  const turns = takeMarks(parseTurns(String(text).split('\n@@MDJ@@')[0], duo)).turns;
  const plain = stripTags(turns.map((x) => x.text).join(' '));
  let audio = null;
  // 2.69.1 : Gemini en pause après un délai dépassé : le bilan est dit avec la voix de l'ordinateur.
  if (useGemini() && !geminiPaused()) {
    try {
      const gv = geminiVoices();
      // 2.77.6 : préparé pendant le dernier titre, il reste le temps de réessayer Flash TTS (ttsAsk).
      const until = last ? t0 + (RECAP_LEAD - 15) * 1000 : 0;
      const styled = turns.map((x) => Object.assign({}, x, { style: (x.speaker === 'B' ? gv.styleB : gv.styleA) + (x.emotion ? '. Delivery for this line: ' + x.emotion : '') }));
      if (isDialog(styled)) {
        // 2.69.3 : un bilan à deux voix comme les annonces (Flash TTS, sinon Flash-Lite réplique par réplique).
        // Toutes les répliques à la même place au micro : l'audio assemblé suffit (pas de morceaux à placer).
        audio = (await speakDialog(styled, gv.a, gv.b, gv.styleA, 40000, until)).buf;
      } else {
        // 2.77.6 : Flash TTS en échec : Flash-Lite TTS dit ce bilan (avant, c'était la voix de l'ordinateur).
        audio = (await askVoice(styled, gv.a, gv.b, until)).buf;
      }
    } catch (e) {
      dlog('annonce', 'bilan, voix : ' + e.message);
      if (geminiTimedOut(e)) pauseGemini(e.message);
    }
  }
  dlog('annonce', 'bilan prêt en ' + (Date.now() - t0) + ' ms', { titres: played.length, voix: audio ? 'Gemini' : 'ordinateur', pendant_le_dernier_titre: !!last });
  return { plain, audio, count: played.length, nx: !!nx };
}
// Pendant le dernier titre (appelé par la lecture) : le bilan se prépare une fois, à RECAP_LEAD s de la fin.
function maybePrepareRecap(s, remaining) {
  if (s.recapP || !(remaining > 3 && remaining < RECAP_LEAD) || !recapPossible() || !lastTrackNow(s)) return;
  const last = s.current;
  const rec = { key: last.key, done: false, value: null, promise: null };
  rec.promise = prepareRecap(s, last).catch((e) => { dlog('annonce', 'bilan : ' + e.message); return null; })
    .then((v) => { rec.done = true; rec.value = v; return v; });
  s.recapP = rec;
  dlog('annonce', 'bilan : préparation pendant le dernier titre', { titre: last.title, reste: Math.round(remaining) });
}
async function playRecap(s) {
  if (!recapPossible()) return;
  const lastPlayed = s.played[s.played.length - 1];
  // Préparé pour ce titre-là : sinon (titre passé, émission prolongée…), il est refait maintenant.
  const rec = s.recapP && lastPlayed && s.recapP.key === lastPlayed.key ? s.recapP : null;
  s.recapP = null;
  if (!rec && s.played.filter((t) => t && t.title && !t.guest).length < 3) return;
  const pre = rec ? rec.promise : prepareRecap(s, null);
  // Pas encore prêt : le fond sonore de la station tourne pendant qu'il s'écrit, au lieu d'un silence.
  let r = rec && rec.done ? rec.value : null;
  let waitBed = false;
  if (!(rec && rec.done)) {
    const b = await callSafe('bedStart', 0.3, kitOpts());
    waitBed = !!(b && b.ok);
    r = await pre;
  }
  if (!r || session !== s) { if (waitBed) callSafe('bedStop', 1.5); return; }
  if (waitBed) { callSafe('bedStop', 0.8); await sleep(800); }
  if (settings.jingles) await jingle(s, 2);
  if (session !== s) return;
  if (settings.radioBed) callSafe('bedStart', 0.45, kitOpts());
  await sayIt({ text: r.plain, audio: r.audio, engine: r.audio ? 'Gemini' : '', s, kind: 'outro', info: 'bilan de ' + r.count + ' titres' + (r.nx ? ', prochaine émission annoncée' : '') });
  if (settings.radioBed) callSafe('bedStop', 2);
}

// ------------------------------------------------ dédicaces et demandes
// Une dédicace s'accroche à un titre : les animateurs la lisent juste avant lui. Une demande
// (« Tri Martolod d'Alan Stivell ») est cherchée sur YouTube Music et passe juste après le titre en cours.
function dedicTargetIndex(s) {
  const cur = s.current;
  const d = (cur && (ps.duration || cur.duration)) || 0;
  const left = d ? d - (ps.time || 0) : 999;
  // Annonce du prochain titre déjà en route, ou plus le temps de la refaire : le suivant d'après.
  return s.fadeVoice || left < 40 ? 1 : 0;
}
async function sendDedication(o) {
  const s = session;
  if (!s || (s.status !== 'playing' && s.status !== 'suspended')) { toast('Lance une sélection pour envoyer une dédicace.'); return false; }
  if (!settings.radio) { toast("Active le mode radio pour que les animateurs lisent ta dédicace."); return false; }
  const to = String(o.to || '').trim().slice(0, 60);
  const msg = String(o.msg || '').trim().slice(0, 280);
  const from = String(o.from || '').trim().slice(0, 40);
  const ask = String(o.ask || '').trim().slice(0, 120);
  if (!to && !msg && !ask) { toast('Écris à qui tu la dédies, un message ou un titre à demander.'); return false; }
  const dedic = { id: uid(), to, msg, from, request: !!ask, at: Date.now() };
  let target = null;
  if (ask) {
    toast(rawText(inLang('Recherche de « ' + ask + ' » sur YouTube Music…', 'Searching for “' + ask + '” on YouTube Music…')), null, 4000);
    const items = await call('search', ask, true).catch(() => null);
    const it = (items || []).find((x) => x && x.videoId && !SKIP_VERSION.test(x.title || ''));
    if (session !== s) return false;
    if (!it) { toast(rawText(inLang('Je n\'ai pas trouvé « ' + ask + ' » sur YouTube Music. Essaie avec le titre et l\'artiste.', "I couldn't find “" + ask + '” on YouTube Music. Try the track title and the artist.')), null, 7000); return false; }
    const t = trackFromItem(it, { energy: 3 });
    if (C.isBanned(bannedSet(), t.artist)) { toast(rawText(t.artist + tr(' est dans ta liste noire : retire-le d\'abord (Réglages › Lecture et bibliothèque).')), null, 7000); return false; }
    const idx = Math.min(dedicTargetIndex(s), s.queue.length);
    target = Object.assign({}, t, { id: uid(), request: true, dedic });
    s.usedKeys.add(target.key);
    s.queue.splice(idx, 0, target);
  } else {
    const idx = Math.min(dedicTargetIndex(s), Math.max(0, s.queue.length - 1));
    target = s.queue[idx];
    if (!target) { toast('Pas encore de titre à suivre : réessaie dans un instant.'); return false; }
    if (target.dedic) { toast('Une dédicace est déjà prévue sur le prochain titre : réessaie après.', null, 5000); return false; }
    target.dedic = dedic;
  }
  dlog('session', ask ? 'demande à l\'antenne' : 'dédicace', { pour: to, message: msg, de: from, titre: target.title, artiste: target.artist });
  radioLog(s, (ask ? 'Demande' : 'Dédicace') + (to ? ' pour ' + to : '') + ' : lue juste avant « ' + target.title + ' ».');
  toast(rawText((ask ? inLang('Demande trouvée : « ' + target.title + ' » de ' + target.artist + '. ', 'Request found: “' + target.title + '” by ' + target.artist + '. ') : '') + tr('Les animateurs la liront juste avant ce titre.')), null, 7000);
  render();
  return true;
}
const dedicIdOf = (t) => (t && t.dedic && t.dedic.id) || '';
