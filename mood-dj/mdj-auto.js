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
// 2.49 : chaque format a ses sous-formats (une époque, une langue, une couleur), le premier étant celui d'office.
// Un sous-format « tout » ne restreint rien. Les autres précisent la consigne de l'IA (brief), et cat oriente le
// catalogue de secours : époques, sous-styles, et style seulement quand il reste dans le format.
const AUTO_ALL = (name) => ({ id: 'tout', name, desc: '', brief: '' });
const AUTO_FORMATS = [
  { id: 'generaliste', name: 'Généraliste', style: 'all', desc: 'De tout, tous styles : des tubes et quelques surprises.',
    brief: 'radio généraliste : de tout, tous styles, en français et en international ; des titres que tout le monde connaît et quelques surprises',
    // Le journal du 29/11 : « toutes époques » sonnait comme une radio nostalgie (14 titres des années 60 sur 26).
    // Une radio généraliste passe surtout des titres récents : c'est maintenant le sous-format d'office.
    subs: [
      { id: 'actuelle', name: 'D’aujourd’hui', desc: 'Les succès des dernières années, jusqu’aux plus récents que l’IA connaît.',
        brief: "les titres des dernières années : la plupart sortis depuis 2018, jusqu'aux plus récents que tu connais, et quelques succès des années 2010 ; rien d'avant 2010", cat: { era: '2010,2020,actuel' } },
      { id: 'recente', name: 'Depuis 2000', desc: 'Les années 2000, 2010 et 2020 : des tubes et des titres moins attendus.',
        brief: 'uniquement des titres sortis depuis 2000, en mêlant les années 2000, 2010 et 2020, avec une bonne part de titres récents', cat: { era: '2000,2010,2020,actuel' } },
      { id: 'depuis80', name: 'Depuis 1980', desc: 'Des années 80 à aujourd’hui, avec une bonne moitié de titres récents.',
        brief: 'des titres sortis depuis 1980, dont au moins la moitié depuis 2010', cat: { era: '80,90,2000,2010,2020,actuel' } },
      { id: 'toutes', name: 'Toutes époques', desc: 'Des années 60 à aujourd’hui : des tubes, des classiques, quelques surprises.',
        brief: "toutes les époques, des années 60 à aujourd'hui, en variant les décennies" }
    ] },
  { id: 'tubes', name: 'Tubes de toujours', style: 'all', desc: 'Les grands succès de chaque décennie, ceux que tout le monde fredonne.',
    brief: "radio de tubes : les grands succès populaires de chaque décennie, des années 60 aux années 2010, en français et en international ; des refrains que tout le monde connaît, en variant les décennies et les styles",
    subs: [
      AUTO_ALL('Toutes décennies'),
      { id: 'fr', name: 'Tubes français', desc: 'Les grands succès chantés en français.', brief: 'uniquement des tubes chantés en français' },
      { id: 'inter', name: 'Tubes internationaux', desc: 'Les grands succès en anglais et d’ailleurs, sans titre en français.', brief: 'uniquement des tubes internationaux, aucun titre chanté en français' },
      { id: 'recents', name: 'Depuis 2000', desc: 'Les grands succès des années 2000 à aujourd’hui.', brief: 'uniquement des tubes sortis depuis 2000', cat: { era: '2000,2010,2020,actuel' } }
    ] },
  { id: 'rock', name: 'Rock', style: 'rock', desc: 'Du classic rock à l’indé, des années 60 à aujourd’hui.',
    brief: "radio rock : classic rock, hard rock, punk, new wave, grunge, rock indépendant, rock français, des années 60 à aujourd'hui ; des classiques et des titres moins joués",
    subs: [
      AUTO_ALL('Tout le rock'),
      { id: 'classic', name: 'Classic rock', desc: 'Les grands du rock et du hard rock, des années 60 aux années 80.',
        brief: 'surtout du classic rock et du hard rock des années 60, 70 et 80', cat: { sub: 'rock/classic,rock/hard', era: '60,70,80' } },
      { id: 'actuel', name: 'Rock d’aujourd’hui', desc: 'Le rock depuis 2000 : indé, garage, alternatif.',
        brief: 'uniquement du rock sorti depuis 2000 : rock indépendant, garage, alternatif, post-punk', cat: { era: '2000,2010,2020,actuel' } },
      { id: 'fr', name: 'Rock français', desc: 'Le rock chanté en français, des années 70 à aujourd’hui.', brief: "uniquement du rock chanté en français, des années 70 à aujourd'hui" }
    ] },
  { id: 'classiques6080', name: 'Classiques 60-80', style: 'all', desc: 'Les classiques : pop, rock, soul, disco, chanson.',
    brief: 'radio des années 60, 70 et 80 : pop, rock, soul, disco, funk, chanson française de ces trois décennies ; rien de sorti après 1989',
    subs: [
      AUTO_ALL('Les trois décennies'),
      { id: '60', name: '1960-1969', desc: 'Les années 60 : pop, soul, yéyé, rock’n’roll.', brief: 'uniquement des titres sortis entre 1960 et 1969', cat: { era: '60' } },
      { id: '70', name: '1970-1979', desc: 'Les années 70 : rock, soul, disco, funk.', brief: 'uniquement des titres sortis entre 1970 et 1979', cat: { era: '70' } },
      { id: '80', name: '1980-1989', desc: 'Les années 80 : synthés, new wave, pop, variété.', brief: 'uniquement des titres sortis entre 1980 et 1989', cat: { era: '80' } }
    ] },
  { id: 'generation8000', name: 'Génération 80-2000', style: 'all', desc: 'New wave, dance, britpop, R&B, variété : de 1980 à 2009.',
    brief: 'radio des années 80, 90 et 2000 : new wave, pop, dance, britpop, R&B, rap grand public, variété française ; uniquement des titres sortis entre 1980 et 2009',
    subs: [
      AUTO_ALL('Les trois décennies'),
      { id: '80', name: '1980-1989', desc: 'Les années 80 : new wave, synthés, variété.', brief: 'uniquement des titres sortis entre 1980 et 1989', cat: { era: '80' } },
      { id: '90', name: '1990-1999', desc: 'Les années 90 : britpop, dance, R&B, grunge.', brief: 'uniquement des titres sortis entre 1990 et 1999', cat: { era: '90' } },
      { id: '2000', name: '2000-2009', desc: 'Les années 2000 : pop, R&B, électro, rock.', brief: 'uniquement des titres sortis entre 2000 et 2009', cat: { era: '2000' } }
    ] },
  { id: 'urbain', name: 'Rap et R&B', style: 'rap', desc: 'Rap, hip-hop, R&B, français et américain.',
    brief: "radio urbaine : rap et hip-hop français et américains, R&B, de l'âge d'or des années 90 à aujourd'hui",
    subs: [
      AUTO_ALL('Tout le rap et R&B'),
      { id: 'fr', name: 'Rap français', desc: 'Le rap français, des pionniers à aujourd’hui.', brief: "uniquement du rap français et francophone, des années 90 à aujourd'hui", cat: { sub: 'rap/fr' } },
      { id: 'us', name: 'Rap US', desc: 'Le rap américain, de l’âge d’or à la trap.', brief: "uniquement du rap américain, de l'âge d'or des années 90 à aujourd'hui", cat: { sub: 'rap/us' } },
      { id: 'rnb', name: 'Plutôt R&B', desc: 'R&B et soul moderne, des années 90 à aujourd’hui.', brief: "surtout du R&B et de la soul moderne, des années 90 à aujourd'hui, avec un peu de rap chanté" }
    ] },
  { id: 'electro', name: 'Électro et dance', style: 'electro', desc: 'House, french touch, techno, synthwave, dance.',
    brief: "radio électro et dance : house, french touch, techno mélodique, disco-house, synthwave, dance des années 90 à aujourd'hui",
    subs: [
      AUTO_ALL('Toute l’électro'),
      { id: 'house', name: 'House et french touch', desc: 'House, disco-house, french touch.', brief: 'surtout de la house, de la disco-house et de la french touch', cat: { sub: 'electro/house' } },
      { id: 'dance', name: 'Dance', desc: 'Les tubes dance, des années 90 à aujourd’hui.', brief: "surtout des tubes dance et eurodance, des années 90 à aujourd'hui", cat: { sub: 'electro/dance' } },
      { id: 'techno', name: 'Techno et synthwave', desc: 'Techno mélodique, synthwave, électro planante.', brief: "surtout de la techno mélodique, de la synthwave et de l'électro planante", cat: { sub: 'electro/techno,electro/synthwave' } }
    ] },
  { id: 'jazzsoul', name: 'Jazz et soul', style: 'jazz,soul', desc: 'Jazz vocal, soul, funk, rhythm and blues.',
    brief: 'radio jazz et soul : jazz vocal et instrumental accessible, soul, funk, rhythm and blues, néo-soul ; des standards et des pépites',
    subs: [
      AUTO_ALL('Jazz et soul'),
      { id: 'jazz', name: 'Jazz', desc: 'Jazz vocal et instrumental, des standards aux pépites.', brief: 'uniquement du jazz, vocal et instrumental', cat: { style: 'jazz' } },
      { id: 'soul', name: 'Soul et funk', desc: 'Soul, funk, rhythm and blues, Motown.', brief: 'uniquement de la soul, du funk et du rhythm and blues', cat: { style: 'soul' } },
      { id: 'neosoul', name: 'Néo-soul', desc: 'La soul d’aujourd’hui, depuis la fin des années 90.', brief: 'surtout de la néo-soul et de la soul sortie depuis 1995', cat: { style: 'soul', era: '90,2000,2010,2020,actuel' } }
    ] },
  { id: 'classique', name: 'Classique', style: 'classique', desc: 'Du baroque au vingtième siècle, les grandes pages et quelques raretés.',
    brief: "radio de musique classique : du baroque au vingtième siècle, les grandes pages et quelques raretés ; pour chaque œuvre, donne le compositeur comme artiste et un mouvement ou une pièce précise comme titre, tels qu'on les trouve sur les plateformes",
    subs: [
      AUTO_ALL('Toutes époques'),
      { id: 'baroque', name: 'Baroque', desc: 'Bach, Vivaldi, Haendel et leurs contemporains.', brief: 'uniquement de la musique baroque (environ 1600 à 1750)', cat: { sub: 'classique/baroque' } },
      { id: 'romantique', name: 'Classique et romantique', desc: 'De Mozart à Tchaïkovski.', brief: 'uniquement des œuvres des périodes classique et romantique (environ 1750 à 1900)', cat: { sub: 'classique/romantique' } },
      { id: 'piano', name: 'Piano', desc: 'Des œuvres pour piano seul, de toutes les époques.', brief: 'uniquement des œuvres pour piano seul' }
    ] },
  { id: 'chill', name: 'Chill', style: 'lofi', desc: 'Downtempo, folk douce, soul feutrée : pour souffler.',
    brief: 'radio calme : downtempo, trip-hop, folk douce, soul feutrée, pop acoustique, électro planante ; rien de brusque',
    subs: [
      AUTO_ALL('Tout le chill'),
      { id: 'lofi', name: 'Lo-fi et downtempo', desc: 'Lo-fi, trip-hop, électro douce.', brief: 'surtout du lo-fi, du downtempo et du trip-hop', cat: { sub: 'lofi/lofi,lofi/downtempo' } },
      { id: 'folk', name: 'Folk douce', desc: 'Folk et pop acoustiques : des voix et des guitares.', brief: 'surtout de la folk et de la pop acoustiques' },
      { id: 'planant', name: 'Planant', desc: 'Électro planante et ambient, avec peu de paroles.', brief: "surtout de l'électro planante et de l'ambient, avec peu ou pas de paroles", cat: { sub: 'lofi/chillelectro' } }
    ] },
  { id: 'chanson', name: 'Chanson française', style: 'all', desc: 'Des grands classiques à la nouvelle scène.',
    brief: "radio de chanson française : des grands classiques des années 50 à la nouvelle scène d'aujourd'hui, en passant par la variété et le rock français ; uniquement des titres chantés en français",
    subs: [
      AUTO_ALL('Toutes époques'),
      { id: 'classiques', name: 'Les grands classiques', desc: 'Brel, Brassens, Piaf, Barbara, Aznavour et les autres.', brief: 'surtout les grands classiques de la chanson, des années 50 aux années 70', cat: { era: '50,60,70' } },
      { id: 'variete', name: 'Variété', desc: 'La variété française des années 70, 80 et 90.', brief: 'surtout la variété française des années 70, 80 et 90', cat: { era: '70,80,90' } },
      { id: 'nouvelle', name: 'Nouvelle scène', desc: 'La chanson d’aujourd’hui, depuis 2010.', brief: 'uniquement des titres sortis depuis 2010', cat: { era: '2010,2020,actuel' } }
    ] },
  { id: 'inde', name: 'Indé et découvertes', style: 'all', desc: 'Des artistes moins connus, des faces B, des scènes d’ailleurs.',
    brief: "radio indépendante : rock, pop, folk et électro indépendants, artistes moins connus, faces B, scènes d'autres pays ; évite les tubes que tout le monde connaît, sans tomber dans l'introuvable",
    subs: [
      AUTO_ALL('Tout l’indé'),
      { id: 'rock', name: 'Rock indé', desc: 'Indie rock, garage, post-punk.', brief: 'surtout du rock indépendant, du garage et du post-punk', cat: { style: 'rock', sub: 'rock/inde' } },
      { id: 'folk', name: 'Pop et folk indé', desc: 'Indie pop, folk, chanteurs à guitare.', brief: "surtout de l'indie pop et de la folk indépendante", cat: { style: 'pop', sub: 'pop/indie' } },
      { id: 'electro', name: 'Électro indé', desc: 'Électro indépendante, chillwave, expériences douces.', brief: "surtout de l'électro indépendante et de la chillwave", cat: { style: 'electro' } }
    ] }
];
const AUTO_DEFAULT = 'generaliste';
const autoFormat = (id) => AUTO_FORMATS.find((f) => f.id === id) || AUTO_FORMATS[0];
// 2.49 : le sous-format choisi ; absent ou inconnu (format changé, ambiance d'avant la 2.49) : celui d'office.
const autoSub = (x) => { const F = autoFormat(x && x.format); return F.subs.find((u) => u.id === (x && x.subformat)) || F.subs[0]; };
// Le nom du format tel que l'IA et les animateurs le reçoivent : « Généraliste · D’aujourd’hui », « Rock ».
const autoFormatName = (x) => { const F = autoFormat(x && x.format); const U = autoSub(x); return F.name + (U.id !== 'tout' ? ' · ' + U.name : ''); };
const isAuto = (x) => !!x && x.source === 'auto';
// 2.56 : la consigne de la radio automatique (« ce soir, que des groupes bretons », « spécial ZZ Top », « pas de rap »).
// Elle a le dernier mot sur le format, le sous-format et la liberté ; les animateurs la connaissent aussi. Elle a sa
// propre case : une description restée dans la case du mode normal ne détourne pas la radio.
const CONSIGNE_MAX = 200;
const consigneText = (x) => String((x && x.consigne) || '').replace(/\s+/g, ' ').trim().slice(0, CONSIGNE_MAX).trim();
// Celle qui sert vraiment : en radio automatique, avec une clé d'IA (sans clé, le catalogue ne sait pas la lire).
const autoConsigne = (x) => (isAuto(x) && hasKey ? consigneText(x) : '');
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
// 2.49 : le sous-format est gardé s'il appartient au format (sinon, celui d'office, noté null). Il oriente le
// catalogue de secours : ses époques, ses sous-styles, et son style quand il en a un.
function autoSnap(x) {
  const F = autoFormat(x.format);
  const U = autoSub(Object.assign({}, x, { format: F.id }));
  const cat = U.cat || {};
  return Object.assign({}, x, { source: 'auto', format: F.id, subformat: U === F.subs[0] ? null : U.id, liberty: libertyOf(x), style: cat.style || F.style, sub: cat.sub || 'all', mood: null, era: cat.era || 'all', prompt: '', seed: null, likesMix: 'off' });
}
// « Radio rock », « Radio généraliste · Toutes époques » : le nom du format tel qu'on le dit (il tient lieu de style
// dans l'ambiance), avec son sous-format quand ce n'est pas celui d'office : « Radio généraliste » reste court. L'IA
// et les animateurs, eux, reçoivent toujours le sous-format qui précise le format (autoFormatName).
const autoSubShown = (x) => { const U = autoSub(x); return U !== autoFormat(x && x.format).subs[0] ? U : null; };
function autoLabel(x) {
  const n = autoFormat(x && x.format).name;
  const U = autoSubShown(x);
  return 'Radio ' + n.charAt(0).toLowerCase() + n.slice(1) + (U ? ' · ' + U.name : '');
}
// En anglais : le nom de la radio et celui du sous-format, traduits chacun.
function autoLabelEn(x) {
  const n = autoFormat(x && x.format).name;
  const U = autoSubShown(x);
  return tr('Radio ' + n.charAt(0).toLowerCase() + n.slice(1), true) + (U ? ' · ' + tr(U.name, true) : '');
}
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
    const U = autoSub(s.sel);
    const rule = libertyRule(s.sel);
    const seq = s.played.concat(s.current ? [s.current] : [], s.queue, autoWaiting(s));
    const at = plannedTotal(s);
    // 2.56 : les artistes que la consigne impose ne sont jamais « à éviter », même souvent zappés.
    const fs = focusSet(s);
    const avoidArtists = Object.keys(learn.skips || {}).filter((k) => learn.skips[k] >= 2 && !(fs && fs.has(k))).map((k) => (learn.skipNames && learn.skipNames[k]) || k).slice(0, 15);
    const consigne = autoConsigne(s.sel);
    const r = await claude('autoblock', {
      // 2.56 : la consigne, et ce que l'IA en a compris au premier bloc (gardé pour les suivants).
      consigne, focus: consigne && s.focus ? { artists: s.focus.artists, open: s.focus.open, style: s.focus.style, era: s.focus.era, sum: s.focus.sum } : null,
      format: F.name, brief: F.brief, liberty: libertyOf(s.sel),
      // 2.49 : le sous-format, quand il précise le format (une époque, une langue, une couleur).
      sub: U.id !== 'tout' ? { name: U.name, brief: U.brief } : null,
      moment: C.momentById(s.sel.moment).label, time: new Date().toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' }),
      energy: C.targetEnergy(s.sel, posFromSec(s, at)), energyEnd: C.targetEnergy(s.sel, posFromSec(s, at + count * 215)),
      instrumental: s.sel.moment === 'concentration' || s.sel.moment === 'meditation',
      last: seq.slice(-12).map(autoLine), thread: a.thread,
      whim: whim ? { cap: whim.cap, by: whim.by, idea: whim.idea, stay: rule ? rule.stay : 3 } : null,
      count, exclude: autoExclude(s), avoidArtists, bannedArtists: Object.values(learn.banned || {}).slice(0, 60), apartOff: apartOff(s.sel)
    });
    if (session !== s) return 0;
    if (consigne && !s.focus && r && r.focus) {
      s.focus = r.focus;
      dlog('auto', 'consigne comprise', { consigne, compris: r.focus.sum, artistes_imposes: r.focus.artists, autres_artistes: r.focus.artists.length ? (r.focus.open ? 'proches acceptés' : 'aucun') : '', style: r.focus.style, epoque: r.focus.era });
      render();
    }
    const tracks = (r && r.tracks) || [];
    // 2.48.1 : les titres du virage (pont d'entrée compris), tels que l'IA les a marqués ; sinon, les premiers du
    // bloc, autant que le cran de liberté en demande. Tant qu'il en reste à passer, pas de choix d'animateur.
    const stay = whim ? (rule ? rule.stay : 3) : 0;
    const marked = !!whim && tracks.some((t) => t.virage === true);
    for (const t of songsOnce(s, tracks)) {
      const key = C.keyOf(t.artist, t.title);
      if (s.poolKeys.has(key) || s.usedKeys.has(key) || C.isBanned(bannedSet(), t.artist)) continue;
      s.poolKeys.add(key);
      // 2.69 : pas de musique asiatique ni de musiques du monde que ni le format ni la consigne ne demandent.
      const one = markApart({ artist: t.artist, title: t.title, energy: t.energy, year: t.year, flags: t.flags || '', style: t.style || '', sub: '', key, why: t.why || '', block: a.blocks + 1 });
      if (C.apartOut(one, s.sel, apartOk(s.sel))) { dlog('auto', 'titre écarté : style à part non demandé', { titre: t.artist + ' – ' + t.title, style: one.style }); continue; }
      const inTurn = !!whim && (marked ? t.virage === true : n < stay);
      s.pool.push(Object.assign(one, { turn: whim && !n ? whim.cap : '', inTurn: inTurn ? whim.cap : '' }));
      n++;
    }
    if (n) {
      a.blocks++;
      a.fails = 0;
      a.thread = (r && r.thread) || a.thread;
      if (whim) whim.sent = true;
    }
    // 2.48.1 : chaque titre avec sa raison, et ceux du virage marqués : le journal montre où l'IA place le retour.
    dlog('auto', 'bloc programmé', { bloc: a.blocks, demandes: count, recus: tracks.length, gardes: n, fil: (r && r.thread) || '', virage: whim ? whim.cap : '',
      titres: s.pool.slice(-n || s.pool.length).map((t) => autoLine(t) + (t.inTurn ? ' [virage]' : '') + (t.why ? ' : ' + t.why : '')) });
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
  // 2.56 : une consigne qui n'accepte que quelques artistes (« spécial ZZ Top et AC/DC ») : aucun virage ne la quitte.
  if (focusClosed(s)) return false;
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
    if ((t.dedic && !t.dedic.done) || t.pick || t.guest || t.gpick) { s.queue.push(t); continue; }
    s.usedKeys.delete(t.key);
    s.poolKeys.delete(t.key);
    gone.push(t);
  }
  s.pool = s.pool.filter((t) => !gone.some((g) => g.key === t.key));
  if (s.hook && gone.some((t) => t.key === s.hook.forKey)) s.hook = null;
  // Même mécanique qu'un changement d'ambiance : le premier titre du nouveau cap est annoncé.
  s.ambianceChange = { from: autoFormatName(s.sel), to: w.cap, toEn: w.cap, locked: s.queue.map((t) => t.key), at: Date.now(), done: false, auto: true, by: w.by || '' };
  s.ambUndo = null;
  dlog('auto', 'envie de virage dite à l’antenne', { cap: w.cap, par: w.by || '', idee: w.idea || '', gardes: s.queue.map((t) => t.title), retires: gone.map((t) => t.title) });
  ensureQueue();
  render();
  return true;
}
// 2.48.1 : un virage est en route tant que son bloc n'est pas arrivé, puis tant qu'un de ses titres reste à passer
// (en file ou en réserve). Un choix d'animateur attend sa fin : glissé après les titres verrouillés, il tombait au
// milieu (« Nightcall » entre deux titres de bossa nova, journal du 29/11).
function autoTurnBusy(s) {
  const a = s && s.auto;
  const w = a && a.whim;
  if (!w || s.source !== 'auto') return false;
  if (!w.sent && !w.landed) return true;
  const inTurn = (t) => !!t && t.inTurn === w.cap;
  return (s.queue || []).some(inTurn) || autoWaiting(s).some(inTurn);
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
  s.levels = C.catalogLevels(CATALOG, s.sel, apartOk(s.sel));
  if (s.auto && s.auto.whim && !s.auto.whim.landed) s.auto.whim.landed = true;
  if (s.ambianceChange && s.ambianceChange.auto && !s.ambianceChange.done) s.ambianceChange = null;
  dlog('auto', 'retour au catalogue intégré', { raison: why || '' });
  toast('La programmation automatique ne répond plus' + (why ? ' (' + why + ')' : '') + ' : je continue avec le catalogue intégré.', null, 9000);
}
// Ce que l'annonce doit savoir de la programmation : le format, la raison du titre, et si une envie est permise.
function autoPayload(s, next, whim) {
  if (!s || s.source !== 'auto' || !s.auto) return null;
  // 2.49 : avec le sous-format (« Généraliste · D’aujourd’hui ») : une envie de virage ne part pas à l'opposé de son époque.
  // 2.56 : avec la consigne de l'auditeur, qui passe avant le format.
  const consigne = autoConsigne(s.sel);
  return Object.assign({ format: autoFormatName(s.sel), why: (next && next.why) || '', whim: !!whim, liberty: libertyOf(s.sel) }, consigne ? { consigne } : {});
}
