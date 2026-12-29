// Mood DJ — panneau et moteur DJ (monde isolé de l’extension) : les familles de thèmes (2.52).
// Les fichiers mdj-*.js puis content.js sont chargés dans l’ordre du manifest et partagent la même portée :
// une fonction d’un fichier peut appeler celle d’un autre, mais le code exécuté au chargement ne doit
// utiliser que ce qui est défini dans les fichiers précédents (vérifié par tests/split.test.js).
// Chargé après mdj-radio.js (les listes de sujets) et avant mdj-annonces.js (qui s'en sert).
//
// Pourquoi. Jusqu'à la 2.51, Mood DJ empêchait très bien de redire la même phrase (contrôle après écriture) et de
// reprendre le même sujet imposé (aucun avant une centaine d'autres). Mais il comparait des libellés : « thé ou café »,
// « la bouilloire ou la cafetière du studio », « un café toujours trop chaud » et le compteur de cafés du running gag
// étaient pour lui des sujets différents, et pour l'auditeur la même conversation. L'univers de la station et les
// souvenirs des animateurs, renvoyés à presque chaque intervention, ramenaient eux aussi les mêmes thèmes.
// Chaque sujet, chaque élément de l'univers, chaque détail des fiches et chaque intervention passée à l'antenne a donc
// maintenant une ou deux familles de thèmes (39 au départ, 40 depuis la 2.77.3, d'autres créées par l'IA si l'auditeur le permet) ; une
// famille qui vient de passer à l'antenne est « au repos » une heure (une émission entière pour les personnages,
// l'intrigue et les légendes de la station), quel que soit le chemin par lequel elle reviendrait.
'use strict';

// ------------------------------------------------ les 40 familles de départ (39 jusqu'à la 2.77.2)
// g : le groupe (pour l'écran). once : au repos jusqu'à la fin de l'émission, pas seulement une heure.
// seen (2.77.3) : reconnue aussi dans le texte même, sur l'ordinateur (themesSeen), que l'IA la nomme ou non.
// re : les mots qui la trahissent, cherchés dans un texte sans accents et en minuscules (themeNorm). Quelques mots
// anglais aussi : les souvenirs d'une radio en anglais sont écrits en anglais.
const THEME_GROUPS = [
  ['quotidien', 'Vie de tous les jours', 'Everyday life'],
  ['eux', 'Eux-mêmes', 'Themselves'],
  ['sorties', 'Loisirs, voyages et sorties', 'Hobbies, travel and outings'],
  ['duo', 'Le duo et les auditeurs', 'The duo and the listeners'],
  ['station', 'La station', 'The station'],
  ['musique', 'Autour de la musique', 'Around the music']
];
const THEME_BASE = [
  // Vie de tous les jours
  { id: 'boissons', g: 'quotidien', name: 'Boissons chaudes', en: 'Hot drinks',
    re: /\b(cafes?|boit|boire|boivent|tisanes?|bouilloire|cafetieres?|tasses?|mugs?|expressos?|coffees?|tea|teas|kettle)\b|\b(du|un|le|de|au|ou|son|ton|mon|ses|en|ce|leur) thes?\b|\bthes? (ou|vert|noir|glace|brulant)\b/ },
  { id: 'manger', g: 'quotidien', name: 'Manger et grignoter', en: 'Food and snacking',
    re: /\b(repas|manger|mange|manges|mangent|grignot\w*|biscuits?|bonbons?|gateaux?|gouters?|petit-dejeuner|petit dejeuner|dejeuners?|diners?|cuisiner|a cuisine|en cuisine|recettes?|plats?|pates|riz|pizzas?|fromages?|chocolats?|sucre|tartines?|cereales|sandwich\w*|pique-nique|croissants?|frites|soupes?|desserts?|ananas|parfum de glace|faim|snacks?|food|breakfast|lunch|dinner|cookies?|recipes?)\b/ },
  { id: 'sommeil', g: 'quotidien', name: 'Sommeil et fatigue', en: 'Sleep and tiredness',
    re: /\b(sommeil|dormir|dort|dormi|endormi\w*|s'endormir|reveils?|siestes?|fatigue\w*|insomnie\w*|couette|couverture|oreillers?|ronfl\w*|grasse matinee|leve-tot|couche-tard|nuit trop courte|rester au lit|au lit|cauchemars?|sleep\w*|nap|naps|tired|dreams?)\b|\b(un|des|ses|mes|son|ce) reves?\b|\breve (bizarre|fait)\b/ },
  { id: 'corvees', g: 'quotidien', name: 'Corvées et rangement', en: 'Chores and tidying',
    re: /\b(lessive|menage|rangement|ranger|range|vaisselle|aspirateur|repassage|corvees?|poubelles?|fourre-tout|notice de montage|chores?|laundry|dishes|tidy\w*)\b/ },
  { id: 'objets', g: 'quotidien', name: 'Objets perdus ou empruntés', en: 'Lost and borrowed things',
    re: /\b(perdus?|perdues?|egare\w*|cles|clefs|disparition|disparu\w*|emprunte\w*|jamais rendu|poches|objets oublies|au fond d'un tiroir|lost|borrowed|keys)\b/ },
  { id: 'ecrans', g: 'quotidien', name: 'Téléphones et écrans', en: 'Phones and screens',
    re: /\b(telephones?|portables?|smartphones?|chargeurs?|mots? de passe|mise a jour|ecrans?|ordinateurs?|applis?|applications?|notifications?|wifi|reseaux? sociaux?|textos?|sms|imprimante|telecommande|internet|en video|phones?|screens?|passwords?|laptops?)\b|\bpour cent de batterie\b|\bbatterie a \d/ },
  { id: 'meteo', g: 'quotidien', name: 'Météo, chaud et froid', en: 'Weather, hot and cold',
    re: /\b(meteo|chauffage|trop chaud|trop froid|chaleur|froid|pluie|soleil|neige|orages?|canicule|parapluie|temperature|saisons?|weather|rain|snow|heatwave|cold)\b/ },
  { id: 'trajets', g: 'quotidien', name: 'Trajets et transports', en: 'Commutes and transport',
    re: /\b(trajets?|voitures?|conduire|conduit|conduite|routes?|trains?|bus|metro|tram|embouteillages?|bouchons|parking|lit la carte|orientation|gps|escaliers?|ascenseur|circulation|avions?|aeroport|camion|drive|driving|commute|traffic)\b/ },
  { id: 'vetements', g: 'quotidien', name: 'Vêtements', en: 'Clothes',
    re: /\b(vetements?|pulls?|chaussettes?|chaussures?|chemises?|bonnets?|vestes?|tee-shirts?|t-shirts?|tenues?|sweat|echarpes?|manteaux?|costumes?|deguisements?|accoutrement|pyjamas?|lunettes|clothes|shirts?|sweaters?|socks|shoes)\b/ },
  // 2.77.3 (Luc, 17 décembre : les animateurs parlaient beaucoup de pieds ; un texte sur sept du 14 au 16 décembre,
  // surtout le pied de l'animateur impassible qui bat la mesure sous la console). Une fois par émission, et
  // reconnue dans le texte même (seen), pas seulement quand l'IA dit en avoir parlé. Les tournures où le pied n'est
  // pas un pied ne comptent pas : au pied de la lettre, lever le pied, à pied, c'est le pied, prendre son pied, casser
  // les pieds, perdre pied, pied de micro, pied-de-biche, sur un pied d'égalité, mettre les pieds dans le plat,
  // pied-à-terre, talon d'Achille ; ni « foot », qui est aussi le football.
  { id: 'pieds', g: 'quotidien', name: 'Pieds et chaussures', en: 'Feet and shoes', once: true, seen: true,
    re: /(?<!\b(?:au|a) )(?<!\bc'est (?:pas )?le )(?<!\blev\w* le )(?<!\b(?:prend\w*|pris) (?:son|mon|ton|leur|notre|votre) )(?<!\bcass\w* les )(?<!\bcasse-)(?<!\bperd\w* )\bpieds?\b(?! de (?:micro|la lettre|nez|vigne|table|lampe|biche|poule|guerre)\b)(?!-de-)(?! d'(?:egalite|oeuvre))(?! dans le plat)(?!-a-terre| a terre)|\b(?:orteils?|chaussettes?|chaussons?|pantoufles?|chaussures?|godasses?|bottes?|bottines?|semelles?|sandales?|tongs?|trepign\w*|feet|toes?|socks?|shoes?|boots?|slippers?|sneakers?|barefoot|tiptoe\w*)\b|\btalons?\b(?! d'achille)|\b(?:tap|taps|tapping|tapped|stomp\w*) (?:your|my|his|her|their|a|the) foot\b/ },
  { id: 'famille', g: 'quotidien', name: 'Famille et proches', en: 'Family and loved ones',
    re: /\b(famille|familles|freres?|soeurs?|mere|pere|parents?|grand-mere|grand-pere|grands-parents|grand-parent|cousins?|cousines?|tantes?|oncles?|neveux?|nieces?|beau-frere|belle-soeur|voisins?|voisines?|family|brothers?|sisters?|mother|father|mum|mom|dad|grandma|grandpa|aunt|uncle|neighbou?rs?)\b|\bproches?\b(?! de la station)/ },
  { id: 'courses', g: 'quotidien', name: 'Achats et courses', en: 'Shopping and errands',
    re: /\b(achats?|acheter|achete\w*|chariot|caisse automatique|caisses?|supermarche|magasins?|boutiques?|soldes|colis|commandes?|d'occasion|au marche|le marche|du marche|cadeaux?|shopping|buy|bought|purchases?|parcels?)\b|(?<!of )\bcourses?\b/ },
  { id: 'histoires', g: 'quotidien', name: 'Petites histoires du quotidien', en: 'Little everyday stories',
    re: /\b(reconnu\w*|inconnus?|inconnues?|croise|croisee|par hasard|coincidences?|malentendus?|commercants?|file d'attente|salle d'attente|entendue malgre soi|salue|en le prenant pour|question imparable|compliment inattendu|la ou il ne fallait pas|stranger|bumped into|recogni[sz]\w*)\b/ },
  // Eux-mêmes
  { id: 'enfance', g: 'eux', name: 'Enfance et école', en: 'Childhood and school',
    re: /\b(enfance|enfants?|ecoles?|college|lycee|classe|matieres?|maitresse|instit\w*|dessins? animes?|surnoms? d'enfance|quinze ans|dix ans|adolescen\w*|ados?|camarades?|gamins?|childhood|school|kids?)\b/ },
  { id: 'metiers', g: 'eux', name: 'Métiers et parcours', en: 'Jobs and careers',
    re: /\b(metiers?|boulots?|travail|emplois?|carrieres?|stages?|job|jobs|career|cadreur|operateur image|ingenieure? du son|preneuse de son|reportage|tournages?)\b/ },
  { id: 'manies', g: 'eux', name: 'Talents, manies et petites hontes', en: 'Talents, quirks and small embarrassments',
    re: /\b(talents?|manies?|peurs?|superstitions?|honte\w*|honteu\w*|plaisirs? coupables?|defauts?|ridicule|phobie\w*|chewing-gum|quirks?|embarrass\w*|guilty pleasures?)\b/ },
  { id: 'habitudes', g: 'eux', name: 'Résolutions et habitudes', en: 'Resolutions and habits',
    re: /\b(resolutions?|habitudes?|routines?|rituels?|petite victoire|chose apprise|appris cette semaine|objectifs?|new year)\b/ },
  { id: 'sport', g: 'eux', name: 'Sport', en: 'Sport',
    re: /\b(sports?|sportifs?|sportive|courir|jogging|footing|yoga|escalade|patin|surf|tir a l'arc|aviron|badminton|equitation|plongee|golf|randonnees?|gym|muscu\w*|football|foot|rugby|tennis|natation|piscine|ski|velo|running|workout|hik\w*|falaises?)\b|\bmarcher (vite|ou courir)\b/ },
  { id: 'fiction', g: 'eux', name: 'Films, séries, livres et jeux', en: 'Films, series, books and games',
    re: /\b(films?|series?|livres?|bandes? dessinees?|bd|romans?|cinema|fiction|heros|mechants?|documentaires?|jeux? video|jeux? de societe|mangas?|animes?|pulps?|science-fiction|movies?|books?|video games?|board games?|b\.o\.)\b/ },
  { id: 'animaux', g: 'eux', name: 'Animaux', en: 'Animals',
    re: /\b(animal|animaux|chats?|chatons?|chiens?|chiots?|poissons? rouges?|tortues?|perroquets?|hamsters?|oiseaux?|chevaux|cheval|lapins?|canards?|chevres?|cats?|dogs?|pets?|kittens?|puppy)\b/ },
  { id: 'imaginaire', g: 'eux', name: 'Imaginaire et « et si »', en: 'Imagination and what-ifs',
    re: /\b(superpouvoirs?|super-pouvoirs?|superheros|ile deserte|revenir dix secondes|epoque ou on aimerait|inventions?|inventer|n'existe pas|extraterrestres?|futur|teleport\w*|invisible|voler a un metre|robots?|dragons?|what if|superpowers?|time travel)\b/ },
  // Loisirs, voyages et sorties
  { id: 'loisirs', g: 'sorties', name: 'Loisirs', en: 'Hobbies',
    re: /\b(loisirs?|hobby|hobbies|potager|jardin\w*|plantes?|bricolage|bricoler|puzzles?|peche|photos?|tricot\w*|couture|broderie|mots croises|sudoku|escape game|collections?|collectionne\w*|petanque|flechettes|billard|poterie|astronomie|modelisme|calligraphie|paddle|apiculture|sculpture|theatre amateur|balades?|motos?|dessiner|peinture|lego|knitting|gardening|fishing)\b/ },
  { id: 'voyages', g: 'sorties', name: 'Voyages', en: 'Travel',
    re: /\b(voyages?|voyager|vacances|valises?|hotels?|camping|destinations?|etranger|partir loin|une autre langue|une langue|langues|trip|trips|travel\w*|holidays?|vacation|abroad|japon|islande|ecosse|portugal|canada|grece|mexique|nouvelle-zelande|maroc|norvege)\b/ },
  { id: 'sorties', g: 'sorties', name: 'Sorties et rencontres culturelles', en: 'Outings and cultural encounters',
    re: /\b(expos|expositions?|musees?|concerts?|festivals?|theatre|spectacles?|plein air|fete de la musique|bal|fanfares?|chorales?|musiciens? de rue|musicien du coin|vide-greniers?|disquaires?|operas?|cirque|une sortie|gigs?|museums?|exhibitions?)\b/ },
  { id: 'competitions', g: 'sorties', name: 'Grands événements sportifs', en: 'Big sporting events',
    re: /\b(finales?|coupe du monde|coupes? d'europe|jeux olympiques|olympiques?|tour de france|course cycliste|tournois?|supporters?|stades?|maillots?|championnats?|ligue des champions|roland-garros|six nations|super bowl|grands? matchs?|soir de match|matchs?|hymne|crie a chaque but|world cup|olympics|cup final|grand slam)\b/ },
  // Le duo et les auditeurs
  { id: 'duo', g: 'duo', name: 'Leur histoire commune', en: 'Their shared story',
    re: /\b(entre eux|leur premiere emission|premiere emission ensemble|leur histoire|se sont rencontres|colocataires|pari stupide|dette d'honneur|imitation que l'un|ensemble depuis|leurs debuts|their story)\b/ },
  { id: 'auditeurs', g: 'duo', name: 'Les auditeurs', en: 'The listeners',
    re: /\b(auditeurs?|auditrices?|ceux qui ecoutent|listeners?)\b/ },
  // La station
  { id: 'materiel', g: 'station', name: 'Matériel du studio', en: 'Studio gear',
    re: /\b(chaises?|console|micros?|cables?|voyants?|sifflets?|stylos?|lampes?|boutons?|platines?|amplis?|imprimante|pendule|horloge|store|robinet|pannes?|casse|cassee|machine a cafe|jukebox|multiprise|materiel|mixing desk|equipment)\b|\blumiere du studio\b|\b(vieux|le) casque\b|\bcasque qui\b/ },
  { id: 'studio', g: 'station', name: 'Le studio comme lieu', en: 'The studio as a place',
    re: /\b(studio|meilleure place du studio|odeurs?|par la fenetre|affiches?|porte-bonheur|rituel d'avant|avant-emission|couloir|carton jamais deballe|regie|vieux camion|la station emet)\b/ },
  { id: 'personnages', g: 'station', name: 'Les collègues et les personnages', en: 'Colleagues and characters', once: true,
    re: /\b(collegues?|quelqu'un de la station|quelqu'un de l'equipe|equipe|stagiaires?|directrice|directeur|livreur|patronne?|cheffe|visiteurs?|visite surprise|personnages?|habitue\w*|colleagues?)\b/ },
  { id: 'intrigue', g: 'station', name: 'L’intrigue en cours', en: 'The ongoing plot', once: true,
    re: /\b(intrigue|affaire en cours|enquete|demenagement|prepare en secret|surprise pour l'anniversaire|right now|plot)\b/ },
  { id: 'legendes', g: 'station', name: 'Légendes et histoire de la station', en: 'Station legends and history', once: true,
    re: /\b(legendes?|coupure de courant|inondation|emission speciale|vieille histoire de la station|souvenir commun de leurs debuts|histoire de la station|playlist du retour|legends?)\b/ },
  // Autour de la musique
  { id: 'chanter', g: 'musique', name: 'Chanter', en: 'Singing',
    re: /\b(chant|chanter|chante|chantes|chantent|chantait|karaoke|sous la douche|paroles|siffl(?!ets?\b)\w*|fredonn\w*|choeurs?|sing|singing|sings|lyrics|whistl\w*|humming)\b/ },
  { id: 'danser', g: 'musique', name: 'Danser et bouger', en: 'Dancing and moving',
    re: /\b(danse|danses|danser|dansent|dansait|danseurs?|danseuses?|taper du pied|tape du pied|slows?|choregraphie\w*|bouger|valse|salsa|twist|madison|chenille|claquettes|boule a facettes|dance\w*)\b/ },
  { id: 'instrument', g: 'musique', name: 'Jouer d’un instrument', en: 'Playing an instrument',
    re: /\b(instruments?|guitares?|piano|saxophone|harmonica|violon|accordeon|flute|ukulele|trompette|solos?|riffs?|synthes?|basse|batteurs?|drums?|guitars?|lecons)\b|(?<!cent de )\bbatterie\b(?! a \d)/ },
  { id: 'ecoute', g: 'musique', name: 'Façons d’écouter', en: 'Ways of listening',
    re: /\b(volume|monter le son|monte le son|casques?|enceintes?|ecouteurs|en voiture|fenetres ouvertes|dans le noir|petit poste|fond sonore|en sourdine|a fond|en boucle|vinyles?|cassettes?|headphones|speakers)\b/ },
  { id: 'souvenirs', g: 'musique', name: 'Souvenirs musicaux', en: 'Musical memories',
    re: /\b(premier concert|premier disque|quinze ans|c'etait mieux avant|nostalgi\w*|souvenir de musique|premier souvenir|vieux disques|musique de ses|first concert|first record)\b/ },
  { id: 'gouts', g: 'musique', name: 'Goûts et mauvaise foi', en: 'Tastes and bad faith',
    re: /\b(plaisirs? coupables?|mauvaise foi|pretend\w*|classement des meilleurs|pronostics?|gouts musicaux|guilty pleasures?)\b/ },
  { id: 'metier_anim', g: 'musique', name: 'Le métier d’animateur', en: 'The radio host’s craft',
    re: /\b(annoncer|annonce les titres|transitions?|jeux de mots|silences dramatiques|presenter chaque titre|facon de presenter|playlists?|programmation)\b/ },
  { id: 'cliches', g: 'musique', name: 'Clichés et modes d’époque', en: 'Clichés and fashions of the era',
    re: /\b(cliches?|tenues de scene|clips?|pochettes?|coiffures?|pantalons?|epaulettes|moustaches?|de l'epoque|compilations?|briquets?|medleys?|versions longues|se reforment|faux adieux|synthe porte|guitare a deux manches|choeurs qui font|annees (50|60|70|80|90)|fashion)\b/ }
];
const THEME_BY_ID = new Map(THEME_BASE.map((f) => [f.id, f]));
// Repos d'une famille qui vient de passer à l'antenne.
const THEME_REST = 60 * 60e3;
// Une famille tirée pour une intervention préparée mais pas encore dite compte déjà, quelques minutes : deux annonces
// préparées coup sur coup ne tombent pas sur la même famille.
const THEME_PLAN_HOLD = 10 * 60e3;

// Texte sans accents, en minuscules, apostrophes droites, espaces simples.
const themeNorm = (t) => String(t || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[’‘`]/g, "'").replace(/œ/g, 'oe').replace(/\s+/g, ' ').trim();

// Familles des cases : un sujet « {destination} : y aller un jour » parle de voyages, quelle que soit la destination.
const SLOT_FAMS = {
  proche: ['famille'], achat: ['courses'], lieu: ['histoires'], destination: ['voyages'], loisir: ['loisirs'], evenement: ['competitions'], sport: ['sport'], repas: ['manger'],
  vetement: ['vetements'], animal: ['animaux'], instrument: ['instrument'], danse: ['danser'], objet: ['objets'], panne: ['materiel'], patient: ['materiel'],
  interlocuteur: ['imaginaire'], invention: ['imaginaire'], mode: ['cliches'], imite: ['manies'], activite: [], usage: [], ecoute: ['ecoute']
};
// Famille d'office d'une liste, quand rien dans le sujet ne la trahit (« un pari stupide entre eux » parle du duo).
// Les autres listes n'en ont pas : un sujet sans famille (« ni oui ni non, pendant trois répliques ») ne met rien au repos.
const LIST_FAMS = {
  entreEux: ['duo'], auditeurs: ['auditeurs'], auditeur: ['auditeurs'], dilemme: ['imaginaire'], jeux: ['imaginaire'], culture: ['fiction'],
  nouvelles: ['personnages'], studio: ['studio'], famille: ['famille'], courses: ['courses'], histoires: ['histoires'], voyages: ['voyages'],
  sorties: ['sorties'], evenements: ['competitions'], loisirs: ['loisirs'], coulisses: ['studio']
};
// Listes faites pour une famille (2.52) : leur famille est toujours la première de leurs sujets.
const LIST_ALWAYS = new Set(['famille', 'courses', 'histoires', 'voyages', 'sorties', 'evenements', 'loisirs', 'dilemme', 'auditeurs', 'auditeur']);
// Listes des discussions autour de la musique (les angles qui ont des sujets imposés).
const MUSIC_LISTS = new Set(Object.keys(ANGLE_TOPICS));
const famGroup = (id) => { const f = THEME_BY_ID.get(id); return f ? f.g : 'ia'; };
// Sujets que les mots trompent : leur famille est écrite ici.
const SUBJECT_FAMS = {
  'le bulletin du studio (température, humeur, taux de café), sans rapport avec le vrai temps qu\'il fait': ['studio', 'boissons'],
  // Un dilemme reste un dilemme : « imaginaire » d'abord, même quand il parle de café.
  'un café toujours trop chaud, ou toujours tiède': ['imaginaire', 'boissons'],
  'le téléphone arabe à deux': [], 'celui qui rit a perdu': [], 'le mot de passe du jour, pour les habitués': ['auditeurs'],
  'être célèbre pour une chose ridicule, ou inconnu pour une chose géniale': ['imaginaire'], 'le jeu du chaud ou froid': []
};

// Familles d'un texte (un sujet, un souvenir, un élément de l'univers…). list : la liste d'où il vient, pour sa
// famille d'office. Deux familles au plus pour un sujet de liste : au-delà, un sujet mettrait trop de choses au repos.
const themeCache = new Map();
function familiesOf(text, list) {
  const raw = String(text || '');
  const k = (list || '') + '|' + raw;
  const hit = themeCache.get(k);
  if (hit) return hit.slice();
  let out = [];
  if (SUBJECT_FAMS[raw]) out = SUBJECT_FAMS[raw].slice();
  else {
    // Les cases d'abord : elles disent le thème du sujet mieux que ses mots.
    raw.replace(/\{([a-z_]+)\}/g, (m, name) => { for (const f of SLOT_FAMS[name] || []) if (!out.includes(f)) out.push(f); return m; });
    const t = themeNorm(raw.replace(/\{[a-z_]+\}/g, ' '));
    for (const f of THEME_BASE) if (f.re.test(t) && !out.includes(f.id)) out.push(f.id);
    // Dans une discussion autour de la musique, les familles de la musique passent avant les autres (« chanter plus
    // fort que la radio en voiture » parle de chant, pas de transports).
    if (list && MUSIC_LISTS.has(list)) out = out.filter((f) => famGroup(f) === 'musique').concat(out.filter((f) => famGroup(f) !== 'musique'));
    if (list && LIST_FAMS[list] && (!out.length || LIST_ALWAYS.has(list))) for (const f of LIST_FAMS[list]) if (!out.includes(f)) out.push(f);
    // Une famille d'office passe en premier quand elle est trouvée aussi : c'est elle qui dit le mieux le sujet.
    if (list && LIST_FAMS[list]) for (const f of LIST_FAMS[list].slice().reverse()) if (out.includes(f)) out = [f].concat(out.filter((x) => x !== f));
    if (list) out = out.slice(0, 2);
  }
  if (themeCache.size > 4000) themeCache.clear();
  themeCache.set(k, out);
  return out.slice();
}

// ------------------------------------------------ ce que l'IA a créé
// L'IA peut inventer, en « carte blanche », un sujet, une valeur de case ou une famille entière, selon le réglage
// « Nouveaux thèmes par l'IA » (settings.themeCreate) : off (rien n'est gardé), review (par défaut : les familles
// attendent l'accord de l'auditeur, les sujets et les valeurs sont gardés tout de suite) ou free (tout est gardé).
//   fams : { id, name, desc, status: 'ok' | 'pending', at, uses } ; subjects : { t, list, f, duo, at, uses, last } ;
//   slots : { case: [{ v, at }] } ; gone : noms des familles retirées (l'IA ne les recrée pas) ;
//   alias : { nom normalisé: famille } (une famille renommée ou fusionnée garde son ancien nom pour l'IA).
// 2.57 : dyns, twists, pivots : les dynamiques de dialogue, les variantes et les façons de revenir à la musique
//   inventées par l'IA ({ t, status, at, uses, last }, plus id pour une dynamique, list et duo pour une variante, duo et
//   solo pour un retour) ; goneMade : celles que l'auditeur a retirées (l'IA ne les réinvente pas).
let themeStore = { fams: [], subjects: [], slots: {}, gone: [], alias: {}, dyns: [], twists: [], pivots: [], goneMade: [] };
const THEME_FAM_MAX = 20;
const THEME_SUBJ_MAX = 300;
const THEME_SLOT_MAX = 30;
// Par émission, au plus : une famille, trois sujets, trois valeurs de cases ; 2.57 : une dynamique, une variante et une
// façon de revenir à la musique.
const THEME_SHOW_MAX = { f: 1, s: 3, v: 3, d: 1, t: 1, p: 1 };
// 2.57 : les créations sur la façon de jouer. key : leur place dans themeStore ; max : au total (en attente comprises) ;
// min et len : longueur permise, en caractères.
const MADE_KINDS = {
  d: { key: 'dyns', max: 20, min: 15, len: 160, name: 'dynamique' },
  t: { key: 'twists', max: 30, min: 6, len: 100, name: 'variante' },
  p: { key: 'pivots', max: 20, min: 12, len: 160, name: 'retour à la musique' }
};
// Une occasion sur douze (une dynamique à tirer, une variante, un retour à la musique) est laissée à l'IA.
const MADE_CHANCE = 1 / 12;
const TWIST_LISTS = ['recit', 'avis', 'jeu', 'aveu', 'adresse', 'rubrique'];
// Une intervention sur dix qui a un sujet imposé le laisse à l'IA (carte blanche) ; une case sur sept, quand il y en a.
const THEME_CB_CHANCE = 0.1;
const THEME_OPEN_CHANCE = 0.15;
const THEME_MODES = ['off', 'review', 'free'];
const themeMode = () => (THEME_MODES.includes(settings.themeCreate) ? settings.themeCreate : 'review');
const themeStr = (v, n) => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, n) : '');
function cleanThemeStore(x) {
  const o = x && typeof x === 'object' ? x : {};
  const num = (v) => (typeof v === 'number' && isFinite(v) ? v : 0);
  const fams = (Array.isArray(o.fams) ? o.fams : []).filter((f) => f && typeof f.id === 'string' && /^ia_[a-z0-9]{3,12}$/.test(f.id) && themeStr(f.name, 40))
    .map((f) => ({ id: f.id, name: themeStr(f.name, 40), desc: themeStr(f.desc, 160), status: f.status === 'ok' ? 'ok' : 'pending', at: num(f.at) })).slice(-THEME_FAM_MAX);
  const ids = new Set(THEME_BASE.map((f) => f.id).concat(fams.map((f) => f.id)));
  const subjects = (Array.isArray(o.subjects) ? o.subjects : []).filter((x) => x && themeStr(x.t, 160) && themeStr(x.list, 30))
    .map((x) => ({ t: themeStr(x.t, 160), list: themeStr(x.list, 30), f: (Array.isArray(x.f) ? x.f : []).filter((id) => ids.has(id)).slice(0, 3), duo: !!x.duo, at: num(x.at), uses: num(x.uses), last: num(x.last) }))
    .slice(-THEME_SUBJ_MAX);
  const slots = {};
  if (o.slots && typeof o.slots === 'object') {
    for (const k of Object.keys(o.slots).slice(0, 40)) {
      if (!/^[a-z_]{2,20}$/.test(k) || !Array.isArray(o.slots[k])) continue;
      const vals = o.slots[k].filter((x) => x && themeStr(x.v, 60)).map((x) => ({ v: themeStr(x.v, 60), at: num(x.at) })).slice(-THEME_SLOT_MAX);
      if (vals.length) slots[k] = vals;
    }
  }
  const gone = (Array.isArray(o.gone) ? o.gone : []).map((g) => themeStr(g, 40)).filter(Boolean).slice(-60);
  const alias = {};
  if (o.alias && typeof o.alias === 'object') for (const k of Object.keys(o.alias).slice(0, 120)) if (ids.has(o.alias[k])) alias[themeStr(k, 40)] = o.alias[k];
  // 2.57 : la façon de jouer inventée par l'IA.
  const made = (list, K, more) => (Array.isArray(list) ? list : []).filter((x) => x && themeStr(x.t, K.len).length >= K.min)
    .map((x) => Object.assign({ t: themeStr(x.t, K.len), status: x.status === 'ok' ? 'ok' : 'pending', at: num(x.at), uses: num(x.uses), last: num(x.last) }, more(x))).slice(-K.max);
  const dyns = made(o.dyns, MADE_KINDS.d, (x) => ({ id: typeof x.id === 'string' && /^ia_[a-z0-9]{3,12}$/.test(x.id) ? x.id : 'ia_' + uid() }));
  const twists = made(o.twists, MADE_KINDS.t, (x) => ({ list: TWIST_LISTS.includes(x.list) ? x.list : 'recit', duo: !!x.duo }));
  const pivots = made(o.pivots, MADE_KINDS.p, (x) => ({ duo: !!x.duo, solo: !!x.solo && !x.duo }));
  const goneMade = (Array.isArray(o.goneMade) ? o.goneMade : []).map((g) => themeStr(g, 160)).filter(Boolean).slice(-60);
  return { fams, subjects, slots, gone, alias, dyns, twists, pivots, goneMade };
}
const saveThemes = debounce(() => store({ themeStore }), 800);

// Toutes les familles : les 40 de départ, puis celles de l'IA (acceptées ou en attente).
function themeFamilies() {
  return THEME_BASE.map((f) => ({ id: f.id, name: f.name, en: f.en, g: f.g, once: !!f.once, base: true, status: 'ok' }))
    .concat(themeStore.fams.map((f) => ({ id: f.id, name: f.name, en: f.name, g: 'ia', once: false, base: false, status: f.status, desc: f.desc })));
}
function themeFam(id) {
  const b = THEME_BY_ID.get(id);
  if (b) return { id: b.id, name: b.name, en: b.en, g: b.g, once: !!b.once, base: true, status: 'ok' };
  const f = themeStore.fams.find((x) => x.id === id);
  return f ? { id: f.id, name: f.name, en: f.name, g: 'ia', once: false, base: false, status: f.status, desc: f.desc } : null;
}
const famName = (id) => { const f = themeFam(id); return f ? f.name : ''; };
// Une famille qu'un sujet peut faire passer à l'antenne : une famille de départ, ou une famille de l'IA acceptée.
const famOk = (id) => { const f = themeFam(id); return !!f && f.status === 'ok'; };

// Les mots d'un nom de famille ou d'un sujet, pour les comparer.
const THEME_SMALL = new Set(('les des une du de la le et ou en au aux un d l a sa son ses leur leurs qui que quand pour par avec sans sur dans the and of a an to in on ' +
  'est ce cet cette ces tout tous toute jamais encore aussi plus tres trop bien').split(' '));
// Gardés en mémoire : comparer un sujet aux sujets déjà tirés se fait des milliers de fois par émission.
const themeWordCache = new Map();
function themeWords(t) {
  const k = String(t || '');
  let w = themeWordCache.get(k);
  if (!w) {
    w = new Set((themeNorm(k).replace(/['’-]/g, ' ').match(/[a-z0-9]{2,}/g) || []).filter((x) => !THEME_SMALL.has(x)));
    if (themeWordCache.size > 6000) themeWordCache.clear();
    themeWordCache.set(k, w);
  }
  return w;
}
function themeAlike(a, b, min) {
  const A = themeWords(a);
  const B = themeWords(b);
  if (!A.size || !B.size) return false;
  const na = A.key || (A.key = [...A].join(' '));
  const nb = B.key || (B.key = [...B].join(' '));
  if (na === nb || (na.length >= 8 && nb.includes(na)) || (nb.length >= 8 && na.includes(nb))) return true;
  let n = 0;
  for (const w of A) if (B.has(w)) n++;
  return n >= Math.min(2, A.size, B.size) && n / Math.min(A.size, B.size) >= (min || 0.6);
}
// 2.77.3 : les familles « vues » (seen) reconnues dans un texte même, sur l'ordinateur : l'IA ne nommait pas toujours
// les pieds sur sa ligne CARNET (le 16 décembre, « un orteil qui triche » est passé avec « Danser et bouger » au
// repos). skip : les mots du titre, de l'artiste et des prénoms (« Boot Scootin' Boogie » n'est pas une histoire de
// bottes), en minuscules et sans accents.
function themesSeen(text, skip) {
  const t = themeNorm(text);
  const out = [];
  if (!t) return out;
  for (const f of THEME_BASE) {
    if (!f.seen) continue;
    const re = new RegExp(f.re.source, 'g');
    let m;
    while ((m = re.exec(t))) {
      if (!skip || !m[0].split(/[\s'-]+/).some((w) => skip.has(w))) { out.push(f.id); break; }
    }
  }
  return out;
}
// Les familles d'un texte, plus celles qu'on y voit (un souvenir classé avant la 2.77.3 n'avait pas les pieds).
const withSeen = (fams, text) => { const out = (fams || []).slice(); for (const f of themesSeen(text)) if (!out.includes(f)) out.push(f); return out; };
// Les familles nommées par l'IA (ligne CARNET, souvenir) : leurs noms tels qu'écrits dans la liste, ou presque.
function themeIdsFromNames(names) {
  const out = [];
  const fams = themeFamilies();
  for (const raw of Array.isArray(names) ? names : []) {
    const n = themeNorm(String(raw || '').replace(/[«»"“”*]/g, ' ')).replace(/[.!;]+$/, '').trim();
    if (!n || /^(aucun|aucune|rien|none|nothing|-)$/.test(n)) continue;
    let hit = fams.find((f) => themeNorm(f.name) === n || themeNorm(f.en) === n);
    if (!hit && themeStore.alias[n]) hit = themeFam(themeStore.alias[n]);
    if (!hit) hit = fams.find((f) => themeAlike(f.name, n, 0.6) || themeAlike(f.en, n, 0.6));
    if (hit && !out.includes(hit.id)) out.push(hit.id);
  }
  return out.slice(0, 3);
}

// ------------------------------------------------ le repos des familles
// Une famille passée à l'antenne dans l'heure (dans l'émission pour les personnages, l'intrigue et les légendes) est
// au repos, quelle que soit l'émission ou l'équipe ; une famille tirée pour une intervention pas encore dite aussi,
// quelques minutes (v.famPlan).
// Sans heure donnée : celle de l'intervention en préparation (v.planAt, posée par planAnnouncement), sinon maintenant.
function themeResting(s, atMs) {
  const now = atMs || (s && s.variety && s.variety.planAt) || Date.now();
  const out = new Set();
  const once = (id) => { const f = THEME_BY_ID.get(id); return !!(f && f.once); };
  for (const e of airJournal) {
    if (!e.fam || !e.fam.length) continue;
    const age = now - e.t;
    if (age < -60000) continue;
    if (age < THEME_REST) for (const id of e.fam) out.add(id);
    else if (s && s.id && e.sid === s.id) for (const id of e.fam) if (once(id)) out.add(id);
  }
  const v = s && s.variety;
  for (const p of (v && v.famPlan) || []) for (const id of p.f) if (now - p.at < THEME_PLAN_HOLD || once(id)) out.add(id);
  return out;
}
// Les familles d'une intervention qu'on vient de préparer : elles comptent tout de suite pour la suivante.
function themePlanNote(s, fams, atMs) {
  if (!s || !s.variety || !fams || !fams.length) return;
  s.variety.famPlan = (s.variety.famPlan || []).concat([{ f: fams.slice(0, 4), at: atMs || Date.now() }]).slice(-12);
}
const themeHits = (fams, rest) => (fams || []).filter((f) => rest.has(f));

// ------------------------------------------------ sujets
// La liste d'où vient un sujet de papotage (le quotidien, le studio…), pour sa famille d'office.
let chatKeyOf = null;
function papotageKey(text) {
  if (!chatKeyOf) {
    chatKeyOf = new Map();
    for (const k of Object.keys(CHAT_TOPICS)) for (const t of CHAT_TOPICS[k]) chatKeyOf.set(t, k);
  }
  return chatKeyOf.get(text) || '';
}
const aiSubject = (text) => themeStore.subjects.find((x) => x.t === text) || null;
// Familles d'un sujet : celles que l'IA lui a données s'il vient d'elle, sinon celles que trahissent ses mots.
function subjectFams(text, list) {
  const ai = aiSubject(text);
  if (ai) return withSeen(ai.f, text);
  // 2.77.3 : plus les familles vues dans le sujet, même au-delà des deux premières (un sujet sur les chaussettes ne sort
  // pas quand les pieds se reposent).
  return withSeen(familiesOf(text, list === 'papotage' ? papotageKey(text) : list), text);
}
// Un angle de discussion (ou un format de bavardage) a-t-il encore un sujet dont aucune famille n'est au repos ?
const listAwake = (list, key, rest) => list.some((x) => !themeHits(subjectFams(x, key), rest).length);
// Les sujets inventés par l'IA qu'une liste peut tirer (famille acceptée ; à deux seulement s'il le faut).
const aiSubjectsFor = (list, solo) => themeStore.subjects.filter((x) => x.list === list && !(solo && x.duo) && x.f.every(famOk)).map((x) => x.t);
// Un sujet vient d'être tiré : s'il vient de l'IA, il compte un passage (les moins utilisés laissent leur place).
function themeNoteDraw(text) {
  const x = aiSubject(text);
  if (!x) return;
  x.uses++;
  x.last = Date.now();
  saveThemes();
}
// Tous les sujets, pour savoir si un sujet inventé existe déjà (dans sa liste ou dans une autre).
const themeAllItems = () => CHAT_DUO.concat(...Object.values(CHAT_POOL), ...Object.values(ANGLE_TOPICS), themeStore.subjects.map((x) => x.t));
// Valeurs d'une case : celles de la liste, puis celles inventées par l'IA.
const slotValues = (name) => (TOPIC_SLOTS[name] || []).concat(((themeStore.slots || {})[name] || []).map((x) => x.v));
// Cases que l'IA peut remplir elle-même, et ce qu'on lui demande d'y mettre.
const SLOT_OPEN = {
  proche: 'un proche, à toi de dire qui', achat: 'un achat, à toi de dire lequel', lieu: 'un lieu du quotidien, à toi de dire où (« au supermarché »)',
  destination: 'une destination de voyage, à toi de choisir', loisir: 'un loisir, à toi de choisir', sport: 'un sport, à toi de choisir',
  evenement: 'un grand événement sportif, à toi de choisir',
  instrument: 'un instrument, à toi de choisir', danse: 'une danse, à toi de choisir', objet: 'un objet, à toi de dire lequel', panne: 'une petite panne, à toi de dire laquelle',
  repas: 'un repas, à toi de dire lequel', animal: 'un animal, à toi de choisir', vetement: 'un vêtement, à toi de dire lequel',
  interlocuteur: 'un interlocuteur improbable, à toi de choisir', invention: 'une chose à inventer (une fête, un métier…), à toi de choisir',
  portrait: 'une chose du quotidien, à toi de choisir', renverse: 'ce qui a été renversé, à toi de le dire', moment: 'un moment de la journée, à toi de choisir',
  activite: 'une activité, à toi de choisir', usage: 'un usage (« le ménage »), à toi de choisir', top: 'un top 3 du quotidien, à toi de le choisir',
  duel: 'un duel du quotidien (« thé ou café »), à toi de le choisir', patient: 'un objet du studio, à toi de dire lequel'
};
// Une case laissée à l'IA, de temps en temps : elle choisit la valeur, et la rend sur la ligne cachée « CASE … ».
function themeOpenSlot(s, base) {
  if (!themeAiLive(s) || Math.random() >= THEME_OPEN_CHANCE) return '';
  const names = [];
  String(base).replace(/\{([a-z_]+)\}/g, (m, n) => { if (SLOT_OPEN[n] && !names.includes(n)) names.push(n); return m; });
  return names.length ? pick(names) : '';
}
function themeAiLive(s) { return !!(settings.claudeAnnounce && hasKey && s && !s.demo && aiPower() !== 'eco'); }
// Carte blanche : cette fois, l'IA invente le sujet elle-même.
function themeCarteBlanche(s) { return themeAiLive(s) && Math.random() < THEME_CB_CHANCE; }
// Ce que l'IA a déjà créé dans cette émission.
function themeMade(s) {
  if (!s) return {};
  s.variety = s.variety || {};
  return (s.variety.made = s.variety.made || {});
}
function themeCanCreate(s, what) {
  if (themeMode() === 'off') return false;
  const made = themeMade(s);
  if ((made[what] || 0) >= THEME_SHOW_MAX[what]) return false;
  if (what === 'f') return themeStore.fams.length < THEME_FAM_MAX;
  if (MADE_KINDS[what]) return (themeStore[MADE_KINDS[what].key] || []).length < MADE_KINDS[what].max;
  return true;
}
// La consigne d'une carte blanche. music : une discussion autour de la musique (sinon, du bavardage).
function themeCarteText(s, music) {
  return "Cette fois, pas de sujet imposé : invente-le toi-même, dans l'esprit de " + (music ? 'cet angle' : 'ce format') + ', sur un terrain neuf (aucun des thèmes au repos). ' +
    (music ? "Il tient au ressenti et à l'usage du titre, jamais à un fait sur un artiste. " : 'Hors musique : pas de saison, pas d’actualité, pas de lieu précis, et rien de triste. ') +
    "Après le texte, sur sa propre ligne cachée, écris « SUJET : … » : ce sujet en quelques mots, comme une entrée de liste (par exemple « le dernier achat, et s'il en valait la peine »)." +
    (themeCanCreate(s, 'f') ? " S'il n'entre dans aucune des familles de thèmes de la liste, tu peux en créer une, sur une autre ligne cachée : « FAMILLE NEUVE : son nom en deux à quatre mots — ce qu'elle couvre »." : '');
}
const themeOpenText = (slot) => " Ce qui est entre crochets est à toi : choisis-le toi-même, en évitant le banal. Puis, après le texte, sur sa propre ligne cachée, écris « CASE " + slot + " : » suivi de ce que tu as choisi, en quelques mots.";

// ------------------------------------------------ la façon de jouer, inventée par l'IA (2.57)
// Jusqu'à la 2.56, les animateurs tiraient leur façon de jouer dans trois listes fixes : 10 dynamiques de dialogue
// (complices, taquins, mauvaise foi…), les variantes d'un sujet (« c'est arrivé aujourd'hui même ») et 12 façons de
// revenir à la musique. Maintenant, une occasion sur douze est laissée à l'IA, une fois par émission pour chaque sorte :
// elle invente, la note sur une ligne cachée, et Mood DJ l'ajoute à la liste, selon le même réglage que les thèmes
// (Jamais, À valider, Libre). Une création qui copie une entrée existante, qui reprend un motif épuisé de l'émission ou
// qui est trop longue n'est pas gardée.
// Les tirages au hasard passent par madeCarte (les tests le coupent par défaut, pour rester stables).
function madeCarte(s, what) { return themeAiLive(s) && themeCanCreate(s, what) && Math.random() < MADE_CHANCE; }
const madeList = (what) => themeStore[MADE_KINDS[what].key] || [];
const madeOk = (what) => madeList(what).filter((x) => x.status === 'ok');
// Les créations acceptées, prêtes à être tirées avec les listes de départ.
const aiDynamics = () => madeOk('d').map((x) => ({ id: x.id, txt: x.t, ai: true }));
const aiTwists = (list, solo) => madeOk('t').filter((x) => x.list === list && !(solo && x.duo)).map((x) => ({ t: x.t, duo: x.duo, ai: true }));
const aiPivots = () => madeOk('p').map((x) => ({ t: x.t, duo: x.duo, solo: x.solo, ai: true }));
// Une création tirée : un passage de plus.
function madeNoteUse(what, text) {
  const x = madeList(what).find((y) => y.t === text);
  if (!x) return;
  x.uses++;
  x.last = Date.now();
  saveThemes();
}
// Ce que l'IA ne doit pas recopier : la liste de départ, ses créations, et ce que l'auditeur a retiré.
function madeKnown(what) {
  const base = what === 'd' ? DYNAMICS.map((d) => d.txt) : what === 't' ? [].concat(...Object.values(TOPIC_TWISTS)).map((x) => x.t) : CHAT_PIVOTS.map((x) => x.t);
  return base.concat(madeList(what).map((x) => x.t), themeStore.goneMade || []);
}
// Les exemples donnés à l'IA : la liste de départ (pour une variante, celle de la famille du sujet) et ses créations.
function madeExamples(what, list, solo) {
  if (what === 'd') return DYNAMICS.map((d) => d.txt).concat(madeList('d').map((x) => x.t));
  if (what === 't') return (TOPIC_TWISTS[list] || []).filter((x) => !(solo && x.duo)).map((x) => x.t).concat(madeList('t').filter((x) => x.list === list).map((x) => x.t));
  return CHAT_PIVOTS.filter((x) => (solo ? !x.duo : !x.solo)).map((x) => x.t).concat(madeList('p').map((x) => x.t));
}
// La consigne d'une variante à inventer (dans l'angle de l'intervention, comme un sujet en carte blanche).
function twistCarteText(list, solo) {
  const ex = madeExamples('t', list, solo);
  return " Variante de cette fois : invente-la toi-même, un petit détail qui change la façon de traiter ce sujet. Pas une de celles-ci, ni une qui leur ressemble : " +
    ex.map((x) => '« ' + x + ' »').join(', ') + ". Après le texte, sur sa propre ligne cachée, écris « VARIANTE NEUVE : … », cette variante en quelques mots, comme une entrée de liste, générale : sans prénom ni allusion à ce qui se passe cette fois, pour resservir dans n'importe quelle émission.";
}
// Une variante à inventer cette fois ? Rend la liste de variantes du sujet, ou ''.
function twistCarte(s, family) {
  const list = TWIST_OF[family];
  return list && madeCarte(s, 't') ? list : '';
}
// 2.70.1 (journal du 12 décembre) : une façon de revenir à la musique inventée pendant la visite d'un personnage
// (« [l'animateur] lance le titre en répondant à la question de [la serveuse] ») était gardée et resservie les jours
// suivants : l'animateur répondait à une absente. Ce que l'IA invente pour resservir ne nomme personne ni un moment.
function madeNames() {
  const states = [settings].concat(Object.keys(teamStore || {}).map((id) => teamStore[id] && teamStore[id].state).filter(Boolean));
  const out = [];
  for (const st of states) {
    out.push(st.hostName, st.cohostName);
    for (const c of Array.isArray(st.cast) ? st.cast : []) out.push(c && c.name);
  }
  for (const g of Object.values(learn.guests || {})) out.push(g && g.name);
  return [...new Set(out.filter((n) => typeof n === 'string' && n.trim().length >= 3).map((n) => n.trim()))];
}
const MADE_MOMENT = /\b(tout à l[’']heure|hier|ce soir|ce matin|la question d[e’']|comme promis|comme prévu)\b/i;
// Rend ce qui empêche de resservir ce texte (un prénom, un moment précis), ou ''.
function madeNamed(text) {
  const t = String(text || '');
  const plain = themeNorm(t);
  const name = madeNames().find((n) => new RegExp('(^|[^a-z0-9])' + themeNorm(n).replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '($|[^a-z0-9])').test(plain));
  if (name) return 'un prénom (' + name + ')';
  const cap = t.slice(1).match(/(?:^|[\s'’(])([A-ZÀ-Ý][a-zà-ÿ]{2,})/);
  if (cap) return 'un prénom (' + cap[1] + ')';
  const m = t.match(MADE_MOMENT);
  if (m) return 'un moment précis (« ' + m[0] + ' »)';
  // 2.71.1 : une variante sur « le coup de cœur » le ferait revenir à chaque fois (Luc : trop entendu).
  return /\bcoups? de c(?:œ|oe)ur\b/i.test(t) ? 'une formule trop entendue (« coup de cœur »)' : '';
}
// Au démarrage : celles déjà gardées qui nomment quelqu'un ou un moment précis sont retirées (une seule fois suffit :
// les nouvelles sont refusées par madeAdd).
function cleanMadeNamed() {
  let n = 0;
  for (const what of Object.keys(MADE_KINDS)) {
    for (const x of madeList(what).slice()) {
      const why = madeNamed(x.t);
      if (!why) continue;
      madeRemove(what, x.t);
      n++;
      dlog('themes', MADE_KINDS[what].name + ' inventée par l’IA retirée : ' + why, { texte: x.t });
    }
  }
  return n;
}
// Ce que l'IA a inventé, gardé quand l'intervention passe à l'antenne. extra : { list, duo } pour une variante,
// { duo, solo } pour un retour.
function madeAdd(s, what, text, extra) {
  const K = MADE_KINDS[what];
  const raw = String(text || '').replace(/[«»"“”*]/g, ' ').replace(/\s+/g, ' ').replace(/^[\s.]+|[\s.!]+$/g, '');
  if (!K || !raw) return null;
  const t = raw.charAt(0).toLowerCase() + raw.slice(1);
  const why = (r) => { dlog('themes', K.name + ' inventée par l’IA, pas gardée : ' + r, { texte: t.slice(0, 200) }); return null; };
  if (t.length < K.min) return why('trop courte');
  if (t.length > K.len) return why('trop longue');
  const named = madeNamed(raw);
  if (named) return why('elle parle d’' + named + ' : elle ne resservirait pas');
  if (!themeCanCreate(s, what)) return why('déjà une cette émission, ou la liste est pleine');
  const twin = madeKnown(what).find((x) => themeAlike(x, t, 0.6));
  if (twin) return why('elle ressemble à « ' + twin + ' »');
  const mots = motifHits(t, motifsUsed(s));
  if (mots.length) return why('motif épuisé (' + mots.map((m) => m.name).join(', ') + ')');
  const e = extra || {};
  const x = { t, status: themeMode() === 'free' ? 'ok' : 'pending', at: Date.now(), uses: 1, last: Date.now() };
  if (what === 'd') x.id = 'ia_' + uid();
  if (what === 't') { x.list = TWIST_LISTS.includes(e.list) ? e.list : 'recit'; x.duo = !!e.duo; }
  if (what === 'p') { x.duo = !!e.duo; x.solo = !!e.solo && !e.duo; }
  themeStore[K.key] = madeList(what).concat([x]);
  const made = themeMade(s);
  made[what] = (made[what] || 0) + 1;
  saveThemes();
  dlog('themes', K.name + ' inventée par l’IA, gardée', { texte: t, statut: x.status === 'ok' ? 'acceptée' : 'à valider' });
  return t;
}
// Ce que l'auditeur en fait (carte « Créations de l'IA »).
function madeAccept(what, text) {
  const x = madeList(what).find((y) => y.t === text);
  if (!x) return;
  x.status = 'ok';
  saveThemes();
}
function madeRemove(what, text) {
  const n = madeList(what).length;
  themeStore[MADE_KINDS[what].key] = madeList(what).filter((y) => y.t !== text);
  if (madeList(what).length === n) return;
  themeStore.goneMade = (themeStore.goneMade || []).concat([text]).slice(-60);
  saveThemes();
}
function madeEdit(what, text, next) {
  const K = MADE_KINDS[what];
  const x = madeList(what).find((y) => y.t === text);
  const t = themeStr(String(next || '').replace(/[«»"“”*]/g, ' '), K.len + 1);
  if (!x || t.length < K.min || t.length > K.len) return false;
  if (madeList(what).some((y) => y !== x && themeNorm(y.t) === themeNorm(t))) return false;
  x.t = t;
  saveThemes();
  return true;
}

// ------------------------------------------------ l'univers de la station, élément par élément
// Jusqu'à la 2.51, l'univers entier était envoyé avec « glisse une référence » : l'IA prenait chaque fois les mêmes
// éléments (le même personnage, la même intrigue). Il est maintenant découpé en éléments ; Mood DJ en tire un seul,
// pas encore utilisé dans l'émission et dont les familles ne sont pas au repos, le moins utilisé ces 30 derniers jours.
let loreCut = { text: '', els: [] };
function loreElements() {
  const text = loreWithCast();
  if (loreCut.text === text) return loreCut.els;
  const sentences = String(text).split(/(?<=[.!?…»])\s+(?=[A-ZÀ-Ý«“"])/).map((x) => x.trim()).filter(Boolean);
  const parts = [];
  const LABEL = /^(On y croise|Regulars include|Légende|Station legend|Leur histoire|Their story|En ce moment|Right now|Hors antenne|Personnages qui passent|Characters who)\b/i;
  for (const x of sentences) {
    // Une phrase courte (« Une équipe née d'hier, déjà indissociable. ») reste avec la précédente, sauf si elle
    // ouvre une partie de l'univers (« Légende de la station : … »).
    if (parts.length && !LABEL.test(x) && (x.length < 50 || /^(Où|Where)\b/.test(x))) parts[parts.length - 1] += ' ' + x;
    else parts.push(x);
  }
  const castNames = castList().map((c) => themeNorm(c.name)).filter((n) => n.length >= 3);
  const els = parts.map((t) => {
    const n = themeNorm(t);
    let fams;
    if (/^(la station emet|the station broadcasts)/.test(n)) fams = ['studio'].concat(familiesOf(t).filter((f) => f === 'materiel' || f === 'boissons' || f === 'meteo'));
    else if (/^(legende|station legend)/.test(n)) fams = ['legendes'];
    else if (/^(leur histoire|their story)/.test(n)) fams = ['duo'];
    else if (/^(en ce moment|right now)/.test(n)) fams = ['intrigue'];
    else if (/^(on y croise|regulars include|personnages qui passent|characters who)/.test(n) || castNames.some((c) => n.includes(c))) fams = ['personnages'];
    else {
      fams = familiesOf(t).filter((f) => f !== 'histoires');
      if (!fams.length) fams = ['legendes'];
    }
    return { key: n.slice(0, 60), text: t, fams: fams.slice(0, 3) };
  });
  loreCut = { text, els };
  return els;
}
// 2.77.5 (journal du 24 décembre : les deux mêmes personnages dans quatre ouvertures sur cinq, alors que la consigne était
// de ne pas y revenir : c'est Mood DJ qui retirait leur élément au sort) : après une ouverture qui les nomme, les
// personnages de l'univers se reposent quelques jours, et leurs éléments ne sont plus tirés.
const LORE_REST_MS = 4 * 86400000;
// Leurs prénoms : ceux de la liste des personnages, sinon les noms propres des éléments qui parlent d'eux. Pas les animateurs.
function loreNamesAll() {
  const hosts = Object.values(hostNames()).map(themeNorm);
  const cast = castList().map((c) => String((c && c.name) || '').trim()).filter((n) => n.length >= 3);
  const named = cast.length ? [] : loreElements().filter((e) => e.fams.includes('personnages'))
    .flatMap((e) => e.text.split(/\s+/).slice(1).join(' ').match(/(?<![\p{L}'’-])\p{Lu}\p{Ll}{2,}(?![\p{L}])/gu) || []);
  return [...new Set(cast.concat(named))].filter((n) => !hosts.includes(themeNorm(n)) && !/^(madame|monsieur|mrs|mister)$/.test(themeNorm(n)));
}
function loreNamed(text) {
  const t = ' ' + themeNorm(text).replace(/[^a-z0-9]+/g, ' ') + ' ';
  return loreNamesAll().filter((n) => t.includes(' ' + themeNorm(n).replace(/[^a-z0-9]+/g, ' ').trim() + ' '));
}
// Au repos : { names, keys } d'après les ouvertures des derniers jours (e.nm : les personnages qu'elles ont nommés ; une
// ouverture d'avant la 2.77.5 n'en a pas : l'élément qui lui avait été donné les trahit).
function loreResting(atMs) {
  const now = atMs || Date.now();
  const names = new Set();
  const keys = new Set();
  for (const e of airJournal) {
    if (e.kind !== 'intro' || now - e.t > LORE_REST_MS || now - e.t < -60000) continue;
    if (e.lo) keys.add(e.lo);
    const el = !e.nm && e.lo ? loreElements().find((x) => x.key === e.lo) : null;
    for (const n of e.nm || loreNamed(e.idea + ' ' + (el ? el.text : ''))) names.add(n);
  }
  return { names: [...names], keys };
}
// Les noms au repos à ne pas dire cette fois (payload loreRest). except : ce qui les rend légitimes (invité, dédicace, titre).
function loreRestNow(except, atMs) {
  const ok = loreNamed((except || []).filter(Boolean).join(' '));
  return loreResting(atMs).names.filter((n) => !ok.includes(n)).slice(0, 6);
}
const loreFree = (e, r) => !r.keys.has(e.key) && !loreNamed(e.text).some((n) => r.names.includes(n));
// L'univers sans les éléments au repos (choix d'un titre amené par l'univers) ; entier s'il ne reste rien.
function loreTextFree() {
  const r = loreResting();
  return loreElements().filter((e) => loreFree(e, r)).map((e) => e.text).join(' ') || loreWithCast();
}
// L'élément de l'univers de cette intervention, ou null s'il n'y en a aucun de permis (pas d'allusion cette fois).
// focus : le bavardage porte sur l'univers (« des nouvelles de la station ») : il en faut un.
function loreDraw(s, focus, atMs) {
  const els = loreElements();
  if (!els.length) return null;
  const v = s && s.variety ? s.variety : {};
  const used = v.loreUsed || [];
  const rest = themeResting(s, atMs);
  // 2.52.1 : un élément qui contient un motif déjà épuisé dans l'émission non plus.
  const mots = motifsUsed(s, atMs);
  const lr = loreResting(atMs);
  let pool = els.filter((e) => !used.includes(e.key) && !themeHits(e.fams, rest).length && motifFree(e.text, mots) && loreFree(e, lr));
  if (!pool.length && focus) pool = els.filter((e) => !used.includes(e.key) && loreFree(e, lr));
  if (!pool.length && focus) pool = els.filter((e) => !used.includes(e.key));
  if (!pool.length && focus) pool = els.slice();
  if (!pool.length) return null;
  const since = (atMs || Date.now()) - AIR_TTL;
  const seen = (e) => airJournal.filter((x) => x.lo === e.key && x.t >= since).length;
  const low = Math.min(...pool.map(seen));
  const el = pick(pool.filter((e) => seen(e) === low));
  v.loreUsed = used.concat([el.key]).slice(-20);
  // L'intrigue n'avance qu'une fois par émission.
  const advance = el.fams.includes('intrigue') && !v.loreAdvanced;
  if (advance) v.loreAdvanced = true;
  return { key: el.key, text: el.text, fams: el.fams.slice(), advance };
}

// ------------------------------------------------ détails des fiches et souvenirs
// Familles d'un détail de fiche ou d'un souvenir (ceux d'avant la 2.52 n'en ont pas : leurs mots les trahissent).
// 2.77.3 : plus les familles vues dans le texte (un souvenir gardé avant la 2.77.3 n'avait pas les pieds).
const facetFams = (x) => withSeen(x && Array.isArray(x.f) && x.f.length ? x.f : familiesOf(x && x.text), x && x.text);

// ------------------------------------------------ prompt
// Les noms des familles, pour la liste envoyée à l'IA (partie fixe des consignes : elle ne change qu'avec une famille
// créée, acceptée ou retirée).
const themeNamesForPrompt = () => themeFamilies().map((f) => f.name);

// ------------------------------------------------ ce que l'IA rapporte d'une carte blanche
// Appliqué quand l'intervention passe à l'antenne (comme les souvenirs). c : { list, duo, sujet, famNew, cases, fams },
// fams : les familles que l'IA dit avoir abordées. Rend les familles du sujet inventé, avec la famille créée s'il y en a
// une (elle rejoint celles de l'intervention dans le journal).
function themeApplyCreation(s, c) {
  if (!c || !s || s.demo) return (c && c.fams) || [];
  let fams = (c.fams || []).slice();
  const mode = themeMode();
  if (mode === 'off') return fams;
  // La famille nouvelle : seulement si aucune famille existante ne la couvre déjà.
  if (c.famNew && themeStr(c.famNew.name, 60)) {
    const id = themeFamilyFor(s, c.famNew.name, c.famNew.desc);
    if (id && !fams.includes(id)) fams = [id].concat(fams).slice(0, 3);
  }
  if (c.sujet) themeAddSubject(s, c.list, c.sujet, fams, c.duo);
  for (const k of Object.keys(c.cases || {})) themeAddSlotValue(s, k, c.cases[k]);
  // 2.57 : la façon de jouer.
  if (c.dyn) madeAdd(s, 'd', c.dyn);
  if (c.twist && c.twist.text) madeAdd(s, 't', c.twist.text, c.twist);
  if (c.pivot && c.pivot.text) madeAdd(s, 'p', c.pivot.text, c.pivot);
  return fams;
}
// La famille d'une famille nouvelle proposée par l'IA : une famille existante si son nom ou ses mots la couvrent déjà,
// sinon une famille créée (en attente de l'accord de l'auditeur en « À valider »). null : rien (retirée, plafond).
function themeFamilyFor(s, name, desc) {
  const nm = themeStr(String(name).replace(/[«»"“”*]/g, ''), 40).replace(/[.!]+$/, '');
  if (nm.length < 3) return null;
  const same = themeIdsFromNames([nm]);
  if (same.length) return same[0];
  const covered = familiesOf(nm + ' ' + themeStr(desc, 160));
  if (covered.length) { dlog('themes', 'famille proposée par l’IA, déjà couverte', { proposee: nm, famille: famName(covered[0]) }); return covered[0]; }
  if (themeStore.gone.some((g) => themeAlike(g, nm, 0.5))) { dlog('themes', 'famille proposée par l’IA, déjà retirée par l’auditeur', { proposee: nm }); return null; }
  if (!themeCanCreate(s, 'f')) return null;
  const made = themeMade(s);
  const f = { id: 'ia_' + uid(), name: nm.charAt(0).toUpperCase() + nm.slice(1), desc: themeStr(desc, 160), status: themeMode() === 'free' ? 'ok' : 'pending', at: Date.now() };
  themeStore.fams.push(f);
  made.f = (made.f || 0) + 1;
  themeCache.clear();
  saveThemes();
  dlog('themes', 'famille créée par l’IA', { nom: f.name, statut: f.status === 'ok' ? 'acceptée' : 'à valider' });
  return f.id;
}
function themeAddSubject(s, list, text, fams, duo) {
  const t = themeStr(String(text).replace(/^[«"“\s]+|[»"”\s.]+$/g, ''), 140);
  if (t.length < 8 || !list || !themeCanCreate(s, 's')) return null;
  const lower = t.charAt(0).toLowerCase() + t.slice(1);
  const twin = themeAllItems().find((x) => themeAlike(x, lower, 0.6));
  if (twin) { dlog('themes', 'sujet inventé par l’IA, déjà dans la liste', { sujet: lower, proche_de: twin }); return null; }
  const f = (fams && fams.length ? fams : familiesOf(lower)).slice(0, 3);
  themeStore.subjects.push({ t: lower, list, f, duo: !!duo, at: Date.now(), uses: 1, last: Date.now() });
  if (themeStore.subjects.length > THEME_SUBJ_MAX) {
    // Les moins utilisés laissent leur place, à égalité les plus anciens.
    const drop = themeStore.subjects.slice().sort((a, b) => a.uses - b.uses || a.last - b.last)[0];
    themeStore.subjects = themeStore.subjects.filter((x) => x !== drop);
  }
  const made = themeMade(s);
  made.s = (made.s || 0) + 1;
  saveThemes();
  dlog('themes', 'sujet inventé par l’IA, gardé', { liste: list, sujet: lower, familles: f.map(famName).join(', ') });
  return lower;
}
function themeAddSlotValue(s, slot, value) {
  const val = themeStr(String(value).replace(/^[«"“\s]+|[»"”\s.]+$/g, ''), 60);
  if (!SLOT_OPEN[slot] || val.length < 2 || !themeCanCreate(s, 'v')) return null;
  if (slotValues(slot).some((x) => themeNorm(x) === themeNorm(val) || themeAlike(x, val, 0.8))) return null;
  themeStore.slots[slot] = ((themeStore.slots || {})[slot] || []).concat([{ v: val, at: Date.now() }]).slice(-THEME_SLOT_MAX);
  const made = themeMade(s);
  made.v = (made.v || 0) + 1;
  saveThemes();
  dlog('themes', 'valeur de case inventée par l’IA, gardée', { case: slot, valeur: val });
  return val;
}

// ------------------------------------------------ ce que l'auditeur en fait (carte « Familles de thèmes »)
// Passages de chaque famille à l'antenne ces 30 derniers jours (le journal d'antenne ne garde pas plus).
function themeCounts() {
  const out = {};
  for (const e of airJournal) for (const id of e.fam || []) out[id] = (out[id] || 0) + 1;
  return out;
}
function themeSnapshot() { return clone(themeStore); }
function themeRestore(snap) { themeStore = cleanThemeStore(snap); themeCache.clear(); saveThemes(); }
function themeAccept(id) {
  const f = themeStore.fams.find((x) => x.id === id);
  if (!f) return;
  f.status = 'ok';
  saveThemes();
}
function themeRename(id, name) {
  const f = themeStore.fams.find((x) => x.id === id);
  const nm = themeStr(name, 40);
  if (!f || nm.length < 3) return false;
  themeStore.alias[themeNorm(f.name)] = id;
  f.name = nm;
  themeCache.clear();
  saveThemes();
  return true;
}
// Fusionner une famille de l'IA dans une autre : ses sujets et ses passages vont à l'autre, et son nom reste compris.
function themeMerge(id, into) {
  const f = themeStore.fams.find((x) => x.id === id);
  if (!f || !themeFam(into) || id === into) return false;
  const swap = (l) => { const out = l.map((x) => (x === id ? into : x)); return out.filter((x, i) => out.indexOf(x) === i); };
  for (const x of themeStore.subjects) x.f = swap(x.f);
  for (const e of airJournal) if (e.fam && e.fam.includes(id)) e.fam = swap(e.fam);
  for (const k of Object.keys(themeStore.alias)) if (themeStore.alias[k] === id) themeStore.alias[k] = into;
  themeStore.alias[themeNorm(f.name)] = into;
  themeStore.fams = themeStore.fams.filter((x) => x !== f);
  themeCache.clear();
  saveJournal();
  saveThemes();
  return true;
}
// Retirer une famille de l'IA : les sujets nés dedans partent avec elle, et l'IA ne la recréera pas.
function themeRemove(id) {
  const f = themeStore.fams.find((x) => x.id === id);
  if (!f) return false;
  themeStore.fams = themeStore.fams.filter((x) => x !== f);
  themeStore.subjects = themeStore.subjects.filter((x) => !x.f.includes(id) || x.f.length > 1).map((x) => Object.assign(x, { f: x.f.filter((y) => y !== id) }));
  // Ses anciens noms aussi : l'IA ne la recrée sous aucun d'eux.
  const names = [f.name].concat(Object.keys(themeStore.alias).filter((k) => themeStore.alias[k] === id));
  for (const k of Object.keys(themeStore.alias)) if (themeStore.alias[k] === id) delete themeStore.alias[k];
  themeStore.gone = themeStore.gone.concat(names).slice(-60);
  themeCache.clear();
  saveThemes();
  return true;
}
function themeRemoveSubject(text) {
  const n = themeStore.subjects.length;
  themeStore.subjects = themeStore.subjects.filter((x) => x.t !== text);
  if (themeStore.subjects.length !== n) saveThemes();
}
function themeRemoveValue(slot, val) {
  const list = (themeStore.slots || {})[slot] || [];
  themeStore.slots[slot] = list.filter((x) => x.v !== val);
  if (!themeStore.slots[slot].length) delete themeStore.slots[slot];
  saveThemes();
}

// ------------------------------------------------ motifs récurrents (2.52.1)
// D'après le journal du 1er décembre (2.51, 74 interventions de 15 h à 22 h) : ce qui revenait, ce n'étaient pas les
// sujets tirés par Mood DJ, mais des objets que l'IA avait inventés et qu'elle replaçait partout : le sifflet disparu
// (7 interventions), l'arbitre imaginaire (6), la pendule du camion (5), le vieux bonbon (3), les lunettes d'une
// collègue (3). Ils naissaient d'un sujet (« la pendule du studio »), devenaient un événement de l'univers, et revenaient par
// l'univers, le sujet laissé en suspens ou une simple envie de clin d'œil, dans un « tu préfères » comme dans une
// ouverture d'émission. Une heure de repos par famille n'y suffisait pas.
// La ligne CARNET nomme maintenant aussi les « motifs » utilisés (un objet, un personnage, un surnom, un gag concret).
// Un motif passé à l'antenne est épuisé jusqu'à la fin de l'émission : l'IA en reçoit la liste, et Mood DJ vérifie
// lui-même, sur les mots, qu'il ne revient pas (sinon, une réécriture). Dans l'émission suivante, il peut revenir une
// fois, comme un clin d'œil.
// Le mot qui trahit un motif : son premier mot porteur (« pendule » pour « la pendule du camion », « bonbon » pour
// « le vieux bonbon »). Les mots trop courants (le studio, le camion, l'émission…) ne font pas un motif.
const MOTIF_SKIP = new Set(('le la les l un une des du de d mon ma mes ton ta tes son sa ses leur leurs notre nos ce cet cette ces vieux vieil vieille petit petite grand grande gros grosse ' +
  'nouveau nouvel nouvelle fameux fameuse eternel eternelle monsieur madame mademoiselle the a an old little big famous').split(' '));
const MOTIF_GENERIC = new Set(('studio studios station camion regie antenne emission emissions musique titre titres chanson chansons morceau morceaux disque disques auditeur auditeurs ' +
  'auditrice auditrices radio programme soir soiree matin jour nuit heure heures minute minutes semaine fois chose truc histoire idee').split(' '));
function motifHead(name) {
  const words = themeNorm(name).replace(/['’-]/g, ' ').match(/[a-z0-9]{2,}/g) || [];
  const w = words.find((x) => !MOTIF_SKIP.has(x));
  return w && w.length >= 3 && !MOTIF_GENERIC.has(w) ? w : '';
}
// Les motifs que l'IA a nommés, sans les prénoms des animateurs et de l'invité (ils reviennent forcément).
function motifClean(list, s) {
  const names = [settings.hostName, settings.cohostName, s && s.guest && s.guest.name].map((x) => themeNorm(x)).filter(Boolean);
  const out = [];
  for (const raw of Array.isArray(list) ? list : []) {
    const name = themeStr(String(raw || '').replace(/[«»"“”*]/g, ''), 40).replace(/[.!]+$/, '');
    const head = motifHead(name);
    if (!head || names.includes(head) || out.some((x) => x.head === head)) continue;
    out.push({ name, head });
  }
  return out.slice(0, 4);
}
// Les motifs épuisés de l'émission : ceux déjà passés à l'antenne, et ceux d'une intervention préparée mais pas encore
// dite (v.motifPlan). 2.69 (Luc, 9 décembre : le « larsen » d'un animateur revenait à chaque émission) : ceux de l'émission
// d'avant aussi, marqués prev. Un gag passe une fois dans une émission, se repose toute l'émission suivante, et peut
// revenir dans celle d'après. Avant, chaque émission repartait de zéro.
const MOTIF_PLAN_HOLD = 10 * 60e3;
const MOTIF_WEEK = 7 * 86400000;
const MOTIF_REST = 3 * 86400000;
// L'émission d'avant : la dernière du journal d'antenne avant celle-ci (quelle que soit l'équipe : c'est ce que
// l'auditeur a entendu).
function prevShowId(s, now) {
  const start = (s && s.startedAt) || now;
  for (let i = airJournal.length - 1; i >= 0; i--) {
    const e = airJournal[i];
    if (e.sid && e.sid !== (s && s.id) && e.t <= start) return e.sid;
  }
  return '';
}
function motifsUsed(s, atMs) {
  const now = atMs || (s && s.variety && s.variety.planAt) || Date.now();
  const out = [];
  const add = (name, prev) => { const head = motifHead(name); if (head && !out.some((x) => x.head === head)) out.push(prev ? { name, head, prev: true } : { name, head }); };
  if (s && s.id) for (const e of airJournal) if (e.sid === s.id) for (const m of e.mot || []) add(m);
  for (const p of (s && s.variety && s.variety.motifPlan) || []) if (now - p.at < MOTIF_PLAN_HOLD) for (const m of p.m) add(m);
  const before = s && s.id && !s.demo ? prevShowId(s, now) : '';
  if (before) for (const e of airJournal) if (e.sid === before) for (const m of e.mot || []) add(m, true);
  // 2.78.0 (journal de Luc du 29 décembre) : un motif revenu dans au moins deux émissions de la semaine se repose trois jours :
  // une émission de repos ne suffisait pas quand il y en a deux ou trois par jour.
  if (s && s.id && !s.demo) {
    const seen = new Map();
    for (const e of airJournal) {
      if (e.sid === s.id || now - e.t > MOTIF_WEEK || e.t > now) continue;
      for (const m of e.mot || []) {
        const head = motifHead(m);
        if (!head) continue;
        const x = seen.get(head) || { name: m, sids: new Set(), at: 0 };
        x.sids.add(e.sid);
        x.at = Math.max(x.at, e.t);
        seen.set(head, x);
      }
    }
    for (const x of seen.values()) if (x.sids.size >= 2 && now - x.at < MOTIF_REST) add(x.name, true);
  }
  return out;
}
function motifPlanNote(s, names, atMs) {
  if (!s || !s.variety || !names || !names.length) return;
  s.variety.motifPlan = (s.variety.motifPlan || []).concat([{ m: names.slice(0, 4), at: atMs || Date.now() }]).slice(-12);
}
// Un texte contient-il un motif épuisé ? Le mot, au singulier ou au pluriel. skip : les mots du titre, de l'artiste et
// des prénoms (un titre « Sunshine » ne réveille pas le motif « sunshine »).
function motifHits(text, used, skip) {
  if (!used || !used.length) return [];
  const w = themeWords(text);
  return used.filter((m) => !(skip && skip.has(m.head)) && (w.has(m.head) || w.has(m.head + 's') || w.has(m.head + 'x') || w.has(m.head + 'es')));
}
const motifFree = (text, used) => !motifHits(text, used).length;
