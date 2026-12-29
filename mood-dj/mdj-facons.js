'use strict';
// 2.77.0 (Luc, 16 décembre : « les dialogues sont bons mais je repère des répétitions… les mêmes expressions des
// animateurs qui se répètent. Voir s'il faut faire un plan pour ajouter de la diversité de langage et de dialogue…
// ajouter une énormité d'options » ; puis « les deux » : de la variété dans ce qu'ils disent, et des réglages) :
// les façons de dire. Comme pour l'heure et le nom de la station (2.71.2), Mood DJ tire à chaque intervention une
// façon d'ouvrir, de lancer le titre, d'accueillir ou de saluer un invité, de donner la météo. Ce sont des consignes,
// jamais des phrases à recopier : l'IA les dit avec ses mots. Une façon tirée se repose plusieurs jours (FACON_REST),
// d'une émission à l'autre, pour que les mêmes tournures ne reviennent pas chaque soir.

// Façons de lancer le titre, quand rien d'autre ne dit comment revenir à la musique (le retour d'une conversation
// a sa propre liste, CHAT_PIVOTS).
const LAUNCH_WAYS = [
  { t: "le titre et l'artiste en toute fin, comme une évidence, sans formule de lancement" },
  { t: "l'artiste d'abord, puis le titre en dernier" },
  { t: "le titre glissé au milieu de la dernière phrase, sans « c'est parti », sans « on y va », sans « place à »" },
  { t: "en reprenant un mot de ce qui vient d'être dit" },
  { t: "par une consigne simple et inattendue aux auditeurs (jamais « monter le son »), puis le titre" },
  { t: "en une phrase très courte : le titre et l'artiste, presque rien d'autre" },
  { t: "en avouant une envie toute simple de l'entendre" },
  { t: "par contraste avec ce qu'on vient d'écouter" },
  { t: "en le reliant au moment de la journée, sans redire l'heure" },
  { t: "avec son année et ce qu'elle évoque, en quelques mots, si l'année est connue" },
  { t: "en le présentant comme la réponse à une question laissée en suspens" },
  { t: "en traduisant d'abord son titre en français, puis en le donnant en vrai, s'il est en anglais" },
  { t: "sur le ton d'une confidence, à voix normale" },
  { t: "en nommant celui ou celle qui l'a choisi, si un animateur ou un invité l'a choisi ; sinon très simplement" },
  { t: "en laissant le dernier mot au titre : la phrase s'arrête sur son nom" },
  { t: "comme la suite logique de ce qui vient d'être dit" },
  { t: "après une petite pique à l'autre", duo: true },
  { t: "en rappelant en deux mots ce qu'on vient d'écouter, puis le suivant" },
  { t: "avec un conseil d'écoute tout simple" },
  { t: "avec un chiffre (année, durée, place dans un classement), seulement s'il est dans les fiches" },
  { t: "en citant la ville ou le pays de l'artiste, seulement si les fiches le donnent" },
  { t: "en le dédiant à une sorte d'auditeur bien précise, une seule (jamais ceux qui conduisent, qui cuisinent ou qui travaillent)" },
  { t: "par un clin d'œil à son titre (son nom, un jeu de mots léger)" },
  { t: "en le reliant à un moment de la soirée à l'antenne, s'il y en a un" },
  { t: "à deux voix : l'un dit l'artiste, l'autre le titre", duo: true },
  { t: "l'un commence à le lancer, l'autre le coupe pour le dire à sa place", duo: true },
  { t: "celui qui a le moins parlé le lance, en une phrase", duo: true },
  { t: "en finissant sur l'artiste plutôt que sur le titre" },
  { t: "sans aucun verbe de lancement : ni « on écoute », ni « voici », ni « place à », ni « c'est parti »" },
  { t: "en disant ce qu'on attend de lui ce soir, sans décrire le son" },
  { t: "en t'adressant à quelqu'un qui écoute seul en ce moment", solo: true },
  { t: "comme une évidence partagée entre vous deux, d'un regard", duo: true }
];

// Façons d'ouvrir l'intervention (hors ouverture d'émission, qui a sa liste).
const OPEN_WAYS = [
  { t: "au milieu d'une pensée, comme si la conversation avait commencé hors antenne" },
  { t: "par une réaction d'un mot au titre qui s'achève" },
  { t: "par une question à l'autre", duo: true },
  { t: "par une question aux auditeurs", solo: true },
  { t: "par un fait précis (un nom, une date, un chiffre), sans préambule, s'il est dans les fiches" },
  { t: "par un petit aveu" },
  { t: "par le nom de l'artiste qu'on vient d'écouter" },
  { t: "par une phrase courte, trois ou quatre mots" },
  { t: "par une exclamation sincère, sans « waouh » ni « oh là là »" },
  { t: "en reprenant le fil d'une intervention plus tôt dans la soirée" },
  { t: "par un désaccord immédiat", duo: true },
  { t: "par une image simple liée au moment (la soirée, la route, la nuit qui tombe)" },
  { t: "sans « bon », sans « alors », sans « voilà », sans « allez »" },
  { t: "par un mot de l'autre, repris pour le contester gentiment", duo: true },
  { t: "par une confidence aux auditeurs" },
  { t: "par un « vous » adressé à ceux qui écoutent" },
  { t: "par une question qui n'attend pas de réponse" },
  { t: "par le titre du morceau qui s'achève, dit comme une conclusion" },
  { t: "par ce que l'un pense depuis tout à l'heure, sans inventer d'incident" },
  { t: "par une petite hésitation naturelle, une seule" }
];

// Façons d'ouvrir l'émission. 2.78.0 (Luc, 29 décembre : les répétitions « des ouvertures d'émissions ») : deux fois plus
// de façons, et plus un seul exemple à recopier. « Saluer ceux qui écoutent en faisant autre chose (la route, la cuisine, le
// travail) » avait donné la même phrase le 25 et le 29 décembre : l'IA disait l'exemple mot pour mot. Une façon d'ouvrir se
// repose maintenant trois semaines (FACON_RESTS).
const INTRO_WAYS = [
  { t: "commence par la musique qui arrive, pas par un salut" },
  { t: "commence par l'heure dite à l'oral, simplement" },
  { t: "commence par une question aux auditeurs" },
  { t: "commence par une remarque de l'un sur l'autre", duo: true },
  { t: "commence par un mot sur le jour de la semaine ou la saison, sans météo" },
  { t: "commence par un salut de deux mots, puis va droit au titre" },
  { t: "commence par ce que vous étiez en train de faire juste avant l'antenne, sans inventer d'incident" },
  { t: "commence par une envie pour les heures qui viennent" },
  { t: "commence par le nom de la station, dit comme une signature" },
  { t: "commence par une phrase très courte, puis prends ton temps" },
  { t: "commence par t'adresser à une seule personne qui écoute, sans dire où elle est ni ce qu'elle fait" },
  { t: "commence par une petite promesse sur l'émission, sans en dire trop" },
  { t: "commence au milieu d'une conversation déjà lancée, comme si le micro s'était ouvert trop tôt", duo: true },
  { t: "commence par un désaccord sur le premier titre", duo: true },
  { t: "commence par l'artiste du premier titre, nommé tout de suite" },
  { t: "commence par une devinette sur le premier titre, avec la réponse deux phrases plus loin" },
  { t: "commence par un aveu tout simple" },
  { t: "commence par ce qui change par rapport à la dernière émission, si tu le sais ; sinon par l'ambiance choisie" },
  { t: "commence par un seul mot, puis explique-le" },
  { t: "commence par l'ambiance de l'émission, décrite comme un endroit" },
  { t: "commence par celui des deux qui salue, pendant que l'autre a déjà la tête dans la musique", duo: true },
  { t: "commence par une idée reçue sur le style de ce soir, et dis si tu es d'accord" },
  { t: "commence sans saluer du tout : le salut vient à la fin, juste avant le titre" },
  { t: "commence par une règle du jeu pour l'émission, inventée et bon enfant" },
  { t: "commence par la dernière chose que l'un a dite à l'autre avant l'antenne", duo: true },
  { t: "commence par un remerciement à ceux qui sont là, en trois mots, sans les décrire" }
];

// Façons de saluer un invité qui repart (journal du 16 décembre : « reviens quand tu veux » à chaque départ).
const BYE_WAYS = [
  { t: "un merci simple avec un détail précis de ce qu'il a apporté" },
  { t: "l'invité part sur une dernière phrase qui fait sourire" },
  { t: "l'animateur résume en une phrase ce qu'on a appris" },
  { t: "l'invité laisse un dernier conseil, l'animateur le reprend à sa façon" },
  { t: "l'invité part en coup de vent (un rendez-vous, la route), et on le remarque d'un mot" },
  { t: "l'animateur lui fait promettre de revenir avec un sujet précis" },
  { t: "l'invité remercie le lieu (le café, la place, un objet), pas seulement les animateurs" },
  { t: "pas d'au revoir appuyé : il s'éclipse, et l'animateur le remarque" },
  { t: "l'invité désigne le titre suivant comme cadeau de départ" },
  { t: "ils ne sont pas d'accord jusqu'au bout, et se quittent là-dessus en riant" },
  { t: "l'invité dit en une phrase ce qu'il retient de la soirée" },
  { t: "un au revoir en deux mots, sans formule" }
];

// 2.78.0 : l'invité est resté au studio et se tait cette fois : l'allusion en passant ({g} : son prénom). Une par intervention
// au plus, et une fois sur deux seulement (g.nod, guestTo).
const PRESENT_WAYS = [
  { t: "ce que {g} est en train de faire dans son coin, d'un demi-mot" },
  { t: "un regard ou un sourire de {g}, remarqué par l'un des deux" },
  { t: "l'un des deux prend {g} à témoin, sans attendre de réponse", duo: true },
  { t: "ce que {g} a dit hors antenne pendant le titre, en quelques mots, sans l'inventer sur un artiste" },
  { t: "la place que {g} s'est faite chez vous" },
  { t: "{g} est d'accord avec l'un plutôt qu'avec l'autre, et ça se voit", duo: true },
  { t: "{g} n'a pas l'air de vouloir partir, et ça vous va" },
  { t: "la réaction de {g} pendant le titre qui vient de passer" },
  { t: "l'un des deux baisse la voix pour parler de {g}, qui entend tout", duo: true },
  { t: "{g} se ressert à boire sans demander, comme à la maison" }
];

// 2.79.0 (Luc, 29 décembre : « ajouter du tchitchat à leur arrivé ») : de quoi on papote quand un invité arrive ({g} : son
// prénom). Des choses de tous les jours, vraies au moment où on parle ; rien sur la musique.
const ARRIVE_WAYS = [
  { t: "le trajet de {g} pour venir, et ce qui a failli tout retarder" },
  { t: "le temps qu'il fait dehors, et dans quel état {g} arrive" },
  { t: "ce que {g} tient dans les mains en entrant" },
  { t: "ce que {g} a mangé, ou pas encore, et ce qu'il y a à boire" },
  { t: "la journée de {g} en deux phrases, comparée à la vôtre" },
  { t: "une petite chose du studio que {g} remarque et qui fait réagir" },
  { t: "qui a bonne mine et qui a l'air fatigué, sans ménagement" },
  { t: "ce que {g} serait en train de faire à cette heure-ci sans vous" },
  { t: "un petit désaccord sans importance (la température, la meilleure place, le sucre dans le café)" },
  { t: "ce que {g} vient de croiser en chemin" },
  { t: "la question de tous les jours que l'un de vous voulait poser à {g}" },
  { t: "un projet de week-end ou de vacances, et l'avis de chacun" },
  { t: "un petit service que l'un demande à {g}, qui négocie" },
  { t: "ce que {g} a entendu de l'émission avant d'entrer, et sa pique là-dessus" }
];

// Façons de donner la météo (journal du 16 décembre : « sous un ciel couvert » neuf fois dans les journaux, et la
// prévision collée en fin de réplique).
const WEATHER_WAYS = [
  { t: "glissée dans la conversation, reliée à ce qu'on fait ce soir" },
  { t: "comme un conseil pratique (un parapluie, une écharpe, la route)" },
  { t: "par une question de l'un à l'autre, et l'autre répond avec la prévision", duo: true },
  { t: "en une phrase sèche, façon bulletin, au début de l'intervention" },
  { t: "en comparant avec le temps qu'il fait maintenant" },
  { t: "par ce qu'on voit dehors, puis la prévision" },
  { t: "pour ceux qui sortent ou qui rentrent ce soir" },
  { t: "dite par celui qui ne parlait pas, en passant", duo: true },
  { t: "avec une petite réaction sincère (contente ou résignée)" },
  { t: "en peu de mots, au milieu de l'intervention, jamais en dernier" }
];

// Une façon tirée ne revient pas avant FACON_REST jours, ni parmi les dernières tirées (gardées dans learn.ways).
// 2.78.0 : trois semaines pour les ouvertures d'émission : il n'y en a qu'une ou deux par jour, on s'en souvient mieux.
const FACON_REST = 3 * 86400000;
const FACON_RESTS = { i: 21 * 86400000, a: 7 * 86400000 };
const faconRest = (key) => FACON_RESTS[key] || FACON_REST;
const FACON_KEEP = 40;
function faconUsed(key, now) {
  const all = (learn.ways && learn.ways[key]) || [];
  return all.filter((x) => x && typeof x.t === 'string' && now - (x.at || 0) < faconRest(key));
}
// Tire une façon de la liste (solo ou duo), jamais une qui se repose encore ; si toutes ont servi,
// la plus ancienne. Rend son texte.
function drawFacon(list, key, duo, atMs) {
  const now = atMs || Date.now();
  const ok = list.filter((x) => (duo ? !x.solo : !x.duo));
  if (!ok.length) return '';
  const used = faconUsed(key, now);
  const fresh = ok.filter((x) => !used.some((u) => u.t === x.t));
  let x;
  if (fresh.length) x = pick(fresh);
  else {
    const at = (y) => { const u = used.filter((v) => v.t === y.t).pop(); return u ? u.at : 0; };
    x = ok.slice().sort((a, b) => at(a) - at(b))[0];
  }
  learn.ways = Object.assign({}, learn.ways || {});
  learn.ways[key] = ((learn.ways[key] || []).filter((u) => u && now - (u.at || 0) < faconRest(key))).concat([{ t: x.t, at: now }]).slice(-FACON_KEEP);
  saveLearn();
  return x.t;
}
// Les façons de cette intervention. Le lancement : seulement s'il n'y a pas déjà un retour à la musique (pivot) ni un
// jeu ou un programme qui imposent le leur ; l'ouverture une fois sur deux (une consigne de plus à chaque fois finirait
// par se voir).
function faconsFor(o) {
  const out = {};
  if (o.kind === 'intro') out.intro = drawFacon(INTRO_WAYS, 'i', o.duo, o.now);
  else if (!o.game && Math.random() < 0.5) out.open = drawFacon(OPEN_WAYS, 'o', o.duo, o.now);
  if (!o.pivot && !o.game && !o.programme && o.kind !== 'outro' && Math.random() < 0.7) out.launch = drawFacon(LAUNCH_WAYS, 'l', o.duo, o.now);
  if (o.weather) out.weather = drawFacon(WEATHER_WAYS, 'w', o.duo, o.now);
  if (o.bye) out.bye = drawFacon(BYE_WAYS, 'b', o.duo, o.now);
  return out;
}
const faconCount = () => LAUNCH_WAYS.length + OPEN_WAYS.length + INTRO_WAYS.length + BYE_WAYS.length + WEATHER_WAYS.length + PRESENT_WAYS.length + ARRIVE_WAYS.length;
