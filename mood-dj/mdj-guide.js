// Mood DJ — le guide illustré et l'accueil (2.59.0).
// Le bouton « ? » de l'en-tête ouvre le guide dans le panneau : un sommaire de neuf chapitres, une page par écran du
// panneau. Chaque page montre une maquette faite des vrais éléments du panneau (puces, interrupteurs, menus, boutons,
// avec leurs styles), inerte, avec des repères numérotés, et la légende de chaque repère en dessous. « Essayer » ferme
// le guide et ouvre le bon onglet. Au premier lancement, un accueil en quatre étapes (trois avant la 2.66.0). Dans une
// infobulle, « Voir dans le guide » ouvre la page de l'écran où l'on se trouve.
// Les textes du guide sont écrits dans les deux langues (G) : ils ne passent pas par le dictionnaire.
'use strict';

// null : guide fermé ; { toc: true } : le sommaire ; { ch, pg } : un chapitre et une page.
let guide = null;
// Étape de l'accueil affichée (0 à 3), ou -1.
let welcomeStep = -1;
const G = (fr, en) => rawText(inLang(fr, en));
const gNoop = () => {};
// Le prénom de l'animateur principal, tel qu'il est réglé.
const gHost = () => (settings.hostName || 'Alex').trim() || 'Alex';

// ------------------------------------------------ maquettes
// Un élément de la maquette, entouré et numéroté.
const gMark = (n, el) => h('div', { class: 'gm' }, el, h('span', { class: 'gmark', 'aria-hidden': 'true' }, String(n)));
// La maquette elle-même : inerte (ni clic, ni clavier), cachée aux lecteurs d'écran (la légende dit tout).
function gFrame(...kids) {
  const el = h('div', { class: 'gvis', inert: true, 'aria-hidden': 'true' }, kids);
  // Les explications des vrais éléments (infobulles) n'ont rien à faire dans la maquette : la légende les remplace.
  for (const t of Array.from(el.querySelectorAll('.tiphint, .tipbtn'))) t.remove();
  return el;
}
// Un champ de saisie, dans sa ligne (seul dans une colonne, il s'écraserait).
const gInput = (o) => h('div', { class: 'row' }, h('input', Object.assign({ class: 'input', type: 'text', tabindex: '-1' }, o)));
const gLabelRow = (label, value) => h('div', { class: 'row' }, h('span', { class: 'label' }, label), value ? h('span', { class: 'label white dose' }, value) : null);
const gRange = (value, max) => h('input', { type: 'range', min: '0', max: String(max || 100), value: String(value), tabindex: '-1' });
const gSelect = (options, current) => h('select', { class: 'select', tabindex: '-1' }, options.map((o) => h('option', { value: o[0], selected: o[0] === current }, o[1])));
const gBtn = (label, cls) => h('button', { type: 'button', class: 'btn ' + (cls || 'small'), tabindex: '-1' }, label);
const gDose = (label, value, pos) => h('div', { class: 'section dosebox' }, gLabelRow(label, value), gRange(pos));
const gKey = (name, btn) => h('div', { class: 'row' }, h('span', { class: 'label white' }, name), gBtn(btn));
const gTrack = (title, artist, extra) => h('div', { class: 'row gtrack' },
  h('span', { class: 'gtitleline' }, rawText(title), h('span', { class: 'muted' }, rawText(' — ' + artist))), extra ? pill(extra) : null);

// 2.61.0 : le lecteur du bas pendant une émission (barre de YouTube Music ou mini-lecteur) : précédent grisé, ⏭, le
// drapeau « Terminer l'émission », le 👎.
function gBarMock() {
  const ib = (name, extra) => h('span', Object.assign({ class: 'iconbtn' }, extra || {}), icon(name, 20));
  return h('div', { class: 'row gytbar' },
    gMark(2, h('div', { class: 'transport' }, ib('prev', { 'aria-disabled': 'true' }), h('span', { class: 'playbtn' }, icon('pause', 20)), ib('next'))),
    gMark(3, ib('flag')),
    h('span', { class: 'grow' }),
    gMark(4, ib('thumbDown')));
}

function gHeadMock() {
  const ib = (name) => h('span', { class: 'iconbtn' }, icon(name, 20));
  return h('div', { class: 'head ghead' },
    h('div', { class: 'brand' }, h('div', { class: 'logo' }, icon('casque', 32)), 'Mood DJ'),
    h('div', { class: 'row' }, h('span', { class: 'status' }, 'Prêt'), gMark(2, ib('help')), gMark(3, ib('expand')), ib('close')));
}
function gTabsMock() {
  return h('nav', { class: 'tabs' }, [['ambiance', 'Ambiance'], ['encours', 'En cours'], ['animateurs', 'Animateurs'], ['emission', 'Émission'], ['reglages', 'Réglages']]
    .map(([id, label]) => h('span', { class: 'tab' + (id === 'ambiance' ? ' on' : '') }, label)));
}
// La courbe d'énergie du panneau, pour le moment choisi (la vraie, inerte ici).
function gCurve() {
  try { return curveCard(clone(sel), null); } catch (e) { return h('div', { class: 'muted' }, "Courbe d'énergie"); }
}

// ------------------------------------------------ les chapitres
// Chaque page : titre, introduction, maquette (repères 1, 2, 3…), légende (un texte par repère, dans l'ordre), et ce
// qu'« Essayer » ouvre : { tab, reg, live }.
const GUIDE = [
  { id: 'debut', t: ['Premiers pas', 'Getting started'], sum: ['Lancer une émission, le panneau, avec ou sans IA', 'Start a show, the panel, with or without AI'], pages: [
    { t: ['Lancer une émission en trois gestes', 'Start a show in three steps'],
      intro: ['Mood DJ fait de YouTube Music ta radio : des titres choisis pour ton ambiance, enchaînés en fondu, et des animateurs qui parlent entre les morceaux.',
        'Mood DJ turns YouTube Music into your own radio: tracks picked for your vibe, crossfaded, and hosts who talk between songs.'],
      vis: () => gFrame(
        gMark(1, section('Style', chips([['rock', 'Rock'], ['pop', 'Pop'], ['electro', 'Électro'], ['jazz', 'Jazz']], 'rock', gNoop))),
        gMark(2, section('Moment', chips([['travail', 'Travail'], ['route', 'Route'], ['soiree', 'Soirée'], ['coucher', 'Coucher']], 'route', gNoop))),
        gMark(3, h('div', { class: 'btns' }, gBtn('Lancer en continu', 'primary grow')))),
      items: [
        ['Choisis un style, ou plusieurs. Tu peux aussi décrire ton ambiance avec tes mots, tout en haut de l’onglet Ambiance.', 'Pick a style, or several. You can also describe your vibe in your own words, at the very top of the Vibe tab.'],
        ['Choisis le moment : il donne l’énergie de départ et la façon dont elle évolue (Route, Travail, Soirée, Coucher…).', 'Pick the moment: it sets the starting energy and how it moves (Drive, Work, Evening, Bedtime…).'],
        ['Lance : la musique démarre, les animateurs ouvrent l’émission, et l’onglet En cours suit le direct.', 'Start: the music begins, the hosts open the show, and the Now playing tab follows it live.']],
      go: { tab: 'ambiance' } },
    { t: ['Le panneau', 'The panel'],
      intro: ['Tout Mood DJ tient dans ce panneau, posé sur YouTube Music.', 'All of Mood DJ lives in this panel, on top of YouTube Music.'],
      vis: () => gFrame(gHeadMock(), gMark(1, gTabsMock()), h('div', { class: 'row glaunchrow' }, h('span', { class: 'muted' }, G('YouTube Music', 'YouTube Music')), gMark(4, h('span', { class: 'glaunch' }, icon('casque', 32))))),
      items: [
        ['Cinq onglets : Ambiance (quoi écouter), En cours (le direct et l’historique), Animateurs (qui parle, et comment), Émission (de quoi et quand), Réglages (IA et clés, son, sauvegarde). En haut des onglets, « Essentiel » garde les réglages principaux et replie le reste ; « Tout voir » montre tout.', 'Five tabs: Vibe (what to play), Now playing (live and history), Hosts (who talks, and how), Show (what about and when), Settings (AI and keys, sound, backup). At the top of the tabs, “Essentials” keeps the main settings and folds the rest away; “Show all” shows everything.'],
        ['« ? » ouvre ce guide. Les petits « i » à côté des réglages les expliquent dans une bulle, avec un lien vers la bonne page du guide.', '“?” opens this guide. The small “i” next to settings explain them in a bubble, with a link to the right page of the guide.'],
        ['Pleine page : Mood DJ prend tout l’écran et les réglages se rangent en colonnes.', 'Full page: Mood DJ takes the whole screen and settings are laid out in columns.'],
        ['Le bouton rond au casque, en bas à droite de YouTube Music, ouvre et ferme le panneau ; le petit bonhomme hoche la tête pendant une émission.', 'The round headphones button, bottom right of YouTube Music, opens and closes the panel; the little face nods along during a show.']],
      go: { tab: 'ambiance' } },
    { t: ['Avec ou sans IA', 'With or without AI'],
      intro: ['Mood DJ marche sans rien configurer. Une clé d’IA le rend bien plus vivant.', 'Mood DJ works with no setup at all. An AI key makes it far more alive.'],
      vis: () => gFrame(
        gMark(1, h('div', { class: 'card' }, h('div', { class: 'muted' }, G('Sans clé : catalogue intégré, phrases toutes faites, voix de l’ordinateur.', 'No key: built-in catalog, ready-made phrases, computer voice.')))),
        gMark(2, h('div', { class: 'card' }, gKey('Claude (Anthropic)', 'Saisir la clé…'))),
        gMark(3, h('div', { class: 'card' }, gKey('Gemini (Google) · clé gratuite', 'Saisir la clé…')))),
      items: [
        ['Sans clé, tout fonctionne déjà, en version réduite : le catalogue intégré, des phrases toutes faites et la voix de l’ordinateur.', 'Without a key, everything already works in a lighter version: the built-in catalog, ready-made phrases and the computer voice.'],
        ['Avec une clé Claude, l’IA choisit les titres d’après ta description, et les animateurs écrivent chaque annonce.', 'With a Claude key, the AI picks tracks from your description, and the hosts write every announcement.'],
        ['Avec une clé Gemini, ils ont de vraies voix et peuvent parler à deux. Gemini peut aussi écrire les textes, à la place de Claude.', 'With a Gemini key, they get real voices and can talk as a duo. Gemini can also write the texts instead of Claude.']],
      go: { tab: 'reglages', reg: 'cles' } }] },

  { id: 'ambiance', t: ['Ambiance', 'Vibe'], sum: ['Décrire ou composer ce que tu veux écouter', 'Describe or build what you want to hear'], pages: [
    { t: ['Décris, ou compose', 'Describe, or build'],
      intro: ['En haut de l’onglet Ambiance, plusieurs façons de dire ce que tu veux écouter.', 'At the top of the Vibe tab, several ways to say what you want to hear.'],
      vis: () => gFrame(
        gMark(1, h('div', { class: 'section' }, h('span', { class: 'label white' }, 'Qu’as-tu envie d’écouter ?'),
          h('div', { class: 'row' }, h('input', { class: 'input', type: 'text', tabindex: '-1', placeholder: 'ex. rock pour rouler la nuit sous la pluie' }), h('span', { class: 'sq' }, icon('sparkle', 20))))),
        gMark(2, section('Source des titres', seg(C.SOURCES, 'all', gNoop))),
        gMark(3, section('Prêtes à l’emploi', chips([['c', 'Concentration'], ['m', 'Matin tranquille'], ['n', 'Route de nuit'], ['f', 'Fête']], 'n', gNoop))),
        gMark(4, h('div', { class: 'divider' }, 'ou compose-la'))),
      items: [
        ['Décris ton ambiance avec tes mots (« spécial ZZ Top et AC/DC », « rock pour rouler la nuit »), puis Entrée ou ✨. Ta description compte seule ; « Diriger avec mes réglages », qui apparaît en dessous, lui ajoute ton style, ton énergie, ton humeur et ton époque. Elle demande une clé d’IA.', 'Describe your vibe in your own words (“ZZ Top and AC/DC special”, “rock for a night drive”), then Enter or ✨. Your description counts on its own; “Steer with my settings”, which appears below, adds your style, energy, mood and era to it. It needs an AI key.'],
        ['La source des titres : tout le catalogue, tes J’aime, la Découverte (des artistes que tu connais moins) ou les Similaires. Juste en dessous, « Notoriété des titres » dose les titres connus et peu connus. En affichage Essentiel, les deux sont dans « Affiner ».', 'Where tracks come from: the whole catalog, your likes, Discovery (artists you know less) or Similar artists. Just below, “How well-known tracks are” balances well-known and little-known tracks. In the Essentials display, both are under “Fine-tune”.'],
        ['Prêtes à l’emploi : une ambiance toute faite en un clic (style, moment, énergie, humeur). Tes ambiances enregistrées s’y ajoutent (« + Enregistrer la mienne »), avec la formule d’émission.', 'Ready to play: a ready-made vibe in one click (style, moment, energy, mood). Your saved vibes join them (“+ Save mine”), with the show formula.'],
        ['Ou compose-la, juste en dessous : style, moment, énergie, humeur et époque.', 'Or build it, just below: style, moment, energy, mood and era.']],
      go: { tab: 'ambiance' } },
    { t: ['Compose ton ambiance', 'Build your vibe'],
      intro: ['Chaque réglage s’allume d’un clic ; rien n’est obligatoire, sauf le moment.', 'Each setting lights up with one click; nothing is required except the moment.'],
      vis: () => gFrame(
        gMark(1, section('Style', chips([['all', 'Tous les styles'], ['rock', 'Rock'], ['country', 'Country'], ['blues', 'Blues / folk']], 'rock', gNoop))),
        gMark(2, section('Sous-style · Rock', chips([['tous', 'Tous'], ['hard', 'Hard'], ['inde', 'Indé'], ['punk', 'Punk']], 'hard', gNoop))),
        gMark(3, section('Moment', chips([['reveil', 'Réveil'], ['route', 'Route'], ['apero', 'Apéro'], ['fete', 'Fête']], 'route', gNoop))),
        gMark(4, section(['Époque ', h('span', { class: 'light' }, '(facultatif)')], chips([['all', 'Toutes'], ['70', 'Années 70'], ['80', 'Années 80'], ['90', 'Années 90']], '80', gNoop)))),
      items: [
        // 2.67.0 : plusieurs styles glissent de l'un à l'autre.
        ['Style : allumes-en un ou plusieurs. Plusieurs styles ne se croisent pas à chaque titre : Mood DJ en joue quelques-uns d’un style, puis glisse vers un autre, chacun à parts égales. La Pop asiatique et les Musiques du monde ne passent que si tu les choisis. « + Ajouter un style » en crée un nouveau, que l’IA décrit ; « + Ajouter un sous-style » en ajoute un dans un style existant (l’IA trouve ses titres).', 'Style: switch on one or several. Several styles don’t alternate every track: Mood DJ plays a few of one style, then glides to another, each with an equal share. Asian pop and World music only play when you choose them. “+ Add a style” creates a new one, described by the AI; “+ Add a sub-style” adds one inside an existing style (the AI finds its tracks).'],
        ['Sous-style : affine le style (Hard, Indé, Punk…). Sans sous-style choisi, le style est pris en entier. En affichage Essentiel, les sous-styles, l’humeur et l’époque sont dans « Affiner », et « + 11 autres » montre tous les styles.', 'Sub-style: narrows the style (Hard, Indie, Punk…). With none chosen, the whole style is used. In the Essentials display, sub-styles, mood and era are under “Fine-tune”, and “+ 11 more” shows every style.'],
        ['Moment : il règle l’énergie de départ et la courbe d’énergie (Route : avec des relances ; Coucher : de plus en plus doux).', 'Moment: sets the starting energy and the energy curve (Drive: with boosts; Bedtime: softer and softer).'],
        ['Humeur et époque, facultatives. Plusieurs décennies peuvent être allumées à la fois.', 'Mood and era are optional. Several decades can be switched on at once.']],
      go: { tab: 'ambiance' } }] },

  { id: 'energie', t: ['Énergie et durée', 'Energy and length'], sum: ['La courbe d’énergie, le continu et la sélection fixe', 'The energy curve, continuous play and fixed selections'], pages: [
    { t: ['L’énergie', 'Energy'],
      intro: ['L’énergie va de 1 (très calme) à 5 (à fond). Elle suit une courbe dans le temps.', 'Energy goes from 1 (very calm) to 5 (full blast). It follows a curve over time.'],
      vis: () => gFrame(
        gMark(1, h('div', { class: 'section' }, gLabelRow('Énergie', G('3 · Équilibré', '3 · Balanced')), gRange(50, 100))),
        gMark(2, gCurve())),
      items: [
        ['Énergie : le niveau de départ, choisi par le moment ; tu peux le changer.', 'Energy: the starting level, set by the moment; you can change it.'],
        ['Courbe d’énergie : attrape-la où tu veux et tire-la vers le haut ou le bas ; glisse de côté pour la redessiner. Le pinceau (Fin, Moyen, Large) règle la largeur de la zone qui bouge ; « Courbe du moment » remet celle d’origine.', 'Energy curve: grab it anywhere and drag it up or down; slide sideways to redraw it. The brush (Fine, Medium, Wide) sets how wide the moving zone is; “Moment curve” restores the original.']],
      go: { tab: 'ambiance' } },
    { t: ['En continu, ou sélection fixe', 'Continuous, or fixed selection'],
      intro: ['Deux façons d’écouter, en bas de l’onglet Ambiance.', 'Two ways to listen, at the bottom of the Vibe tab.'],
      vis: () => gFrame(
        gMark(1, section('Mode de lecture', seg([['continu', 'En continu'], ['fixe', 'Sélection fixe']], 'continu', gNoop))),
        gMark(2, section('Durée du cycle', chips(C.CYCLES.slice(0, 5), 'auto', gNoop))),
        gMark(3, section('Durée', chips(C.DURATIONS, '60', gNoop)))),
      items: [
        ['En continu, l’émission ne s’arrête jamais d’elle-même. Pour finir : le drapeau « Terminer l’émission » du lecteur (avec le bilan des animateurs), ou la minuterie.', 'In continuous mode, the show never stops by itself. To end it: the player’s “End the show” flag (with the hosts’ wrap-up), or the timer.'],
        ['La durée du cycle règle la courbe d’énergie, qui recommence à chaque cycle. Ce n’est pas la durée de l’émission.', 'The cycle length shapes the energy curve, which starts over at each cycle. It is not the length of the show.'],
        ['En sélection fixe : une durée, ou « Jusqu’à une heure » pour un trajet. La fin tombe à la fin d’un titre, puis les animateurs font le bilan. « Enregistrer en playlist » la garde dans ta bibliothèque.', 'In a fixed selection: a length, or “Until a set time” for a trip. It ends at the end of a track, then the hosts wrap up. “Save as playlist” keeps it in your library.']],
      go: { tab: 'ambiance' } }] },

  { id: 'encours', t: ['En cours', 'Now playing'], sum: ['Le direct, la suite, les dédicaces et l’historique', 'Live, what’s next, dedications and history'], pages: [
    { t: ['Le direct', 'Live'],
      intro: ['Pendant une émission, l’onglet En cours montre l’ambiance et ce qui vient ; le titre qui passe est dans le lecteur du bas.', 'During a show, the Now playing tab shows the vibe and what’s coming; the track on air is in the player at the bottom.'],
      vis: () => gFrame(
        gMark(1, h('div', { class: 'section' }, h('div', { class: 'muted' }, 'Ambiance'), h('div', { class: 'big' }, rawText('Rock · Route')),
          h('div', { class: 'stat' }, icon('mic', 16), h('span', null, G('Fondu dans 0:42', 'Fade in 0:42'))))),
        gBarMock(),
        gMark(5, section('Minuterie', chips(C.TIMERS, 'off', gNoop)))),
      items: [
        ['L’ambiance, et une ligne d’infos quand il y a quelque chose à dire : fondu, minuterie, fin prévue, publicité.', 'The vibe, and an info line when there is something to say: fade, timer, planned end, ad.'],
        ['Le lecteur du bas : la barre de YouTube Music (ou le mini-lecteur de Mood DJ, si tu as choisi de la masquer en pleine page). ⏭ passe au titre suivant, ⏸ met en pause. Pendant une émission, le précédent, la boucle et la lecture aléatoire sont grisés, et les menus « … » n’ont plus « Démarrer la radio », « Lire ensuite » ni « Ajouter à la file d’attente ».', 'The player at the bottom: the YouTube Music bar (or the Mood DJ mini-player, if you chose to hide it in full page). ⏭ skips to the next track, ⏸ pauses. During a show, previous, repeat and shuffle are greyed out, and the “…” menus lose “Start radio”, “Play next” and “Add to queue”.'],
        ['Le drapeau, juste après ⏭ : terminer l’émission. Le titre en cours va au bout, puis les animateurs font le bilan et la musique s’arrête. Un second clic : l’émission continue.', 'The flag, right after ⏭: end the show. The current track plays to the end, then the hosts wrap up and the music stops. A second click keeps the show going.'],
        ['Je n’aime pas : le titre va jusqu’au bout (« Passer » le coupe), puis ne reviendra plus, même sous un autre nom. Le message propose aussi « Plus jamais … » pour l’artiste.', 'Dislike: the track plays to the end (“Skip” cuts it), then never comes back, even under another name. The message also offers “Never again …” for the artist.'],
        ['Minuterie : la musique s’éteint en douceur au bout du temps choisi, ou à la fin du titre.', 'Timer: the music fades out gently after the chosen time, or at the end of the track.']],
      go: { tab: 'encours', live: 'direct' } },
    { t: ['La suite, la radio, l’historique', 'What’s next, the radio, history'],
      intro: ['Plus bas dans le même onglet.', 'Further down the same tab.'],
      vis: () => gFrame(
        gMark(1, section('À suivre', [gTrack('La Grange', 'ZZ Top', G('verrouillé', 'locked')), gTrack('Highway to Hell', 'AC/DC', null)])),
        gMark(2, h('div', { class: 'muted' }, G('Prochaine intervention : annonce dans 2 titres.', 'Next segment: announcement in 2 tracks.'))),
        gMark(3, h('div', { class: 'card' }, h('span', { class: 'label white' }, 'Dédicace ou demande'), gInput({ placeholder: G('Pour…', 'For…') }))),
        gMark(4, seg([['direct', 'En direct'], ['historique', 'Historique'], ['bilan', 'Bilan']], 'direct', gNoop))),
      items: [
        ['À suivre : les prochains titres. Ceux déjà annoncés sont verrouillés ; retire un titre avec sa croix, ou « Regénérer la suite ».', 'Up next: the coming tracks. Those already announced are locked; remove a track with its cross, or “Regenerate the rest”.'],
        ['Quand les animateurs reparlent, et leur journal : ce qu’ils ont dit, ou pourquoi ils se sont tus. Plus haut, « Dernière intervention » : leurs répliques, et ton avis (pouce levé ou baissé, puis une raison), dont Mood DJ tient compte.', 'When the hosts speak next, and their log: what they said, or why they stayed quiet. Higher up, “Last segment”: their lines, and your opinion (thumbs up or down, then a reason), which Mood DJ takes into account.'],
        ['Dédicace ou demande : un message, ou un titre à demander ; les animateurs le lisent juste avant le titre.', 'Dedication or request: a message, or a track to request; the hosts read it just before the track.'],
        ['Historique : chaque émission est gardée (titres, invités, score des jeux). Réécoute un titre, reprends une ambiance, ou enregistre une playlist. Bilan : la dernière émission ou les sept derniers jours en un coup d’œil (le ton, l’heure et la station, ce qui revient trop, les invités, tes avis), à copier pour l’envoyer.', 'History: every show is kept (tracks, guests, game score). Play a track again, reuse a vibe, or save a playlist. Report: the last show or the last seven days at a glance (tone, time and station name, what comes back too often, guests, your feedback), to copy and send.']],
      go: { tab: 'encours', live: 'direct' } }] },

  { id: 'animateurs', t: ['Animateurs', 'Hosts'], sum: ['L’équipe, les voix, l’univers de la station', 'The team, voices, the station’s world'], pages: [
    { t: ['L’équipe et les animateurs', 'The team and the hosts'],
      intro: ['Les animateurs ont un prénom, un caractère et une voix, et se souviennent d’une émission à l’autre.', 'The hosts have a name, a personality and a voice, and remember from one show to the next.'],
      vis: () => gFrame(
        gMark(1, h('div', { class: 'section' }, h('span', { class: 'label' }, 'Équipe à l’antenne'), gSelect([['mooddj', 'Mood DJ']], 'mooddj'))),
        gMark(2, h('div', { class: 'card' }, h('span', { class: 'label' }, 'Prénom'), gInput({ value: gHost() }),
          h('span', { class: 'label' }, 'Style'), gSelect([['chaleureux', 'Chaleureux']], 'chaleureux'))),
        gMark(3, h('div', { class: 'row' }, h('span', { class: 'label' }, rawText(tr('Voix de ') + gHost())), gBtn('Tester'))),
        gMark(4, switchRow('Duo d\'animateurs', null, true, gNoop))),
      items: [
        ['Équipe à l’antenne : une équipe toute prête, ou la tienne (« Enregistrer comme nouvelle équipe »). Elle garde ses animateurs, leurs voix et leurs personnages.', 'Team on air: a ready-made team, or your own (“Save as new team”). It keeps its hosts, their voices and their characters.'],
        ['Chaque animateur : prénom, style, personnalité et histoire. « Oublier ses souvenirs » le fait repartir de zéro.', 'Each host: name, style, personality and backstory. “Forget memories” makes them start fresh.'],
        ['Sa voix (une voix Gemini, dont le menu dit la hauteur, ou celle de l’ordinateur), et « Tester » pour l’écouter.', 'Their voice (a Gemini voice, with its pitch shown in the menu, or the computer’s), and “Test” to hear it.'],
        ['Duo : deux animateurs qui se répondent, se chambrent et ne sont pas toujours d’accord. Il demande les voix Gemini.', 'Duo: two hosts who answer each other, tease each other and don’t always agree. It needs the Gemini voices.']],
      go: { tab: 'animateurs' } },
    // 2.71.0 : le ton et le son de la voix ont rejoint les animateurs (avant : Émission › Habillage et écoute).
    { t: ['Leur voix et leur ton', 'Their voice and tone'],
      intro: ['Comment ils sonnent : la voix, le ton, le son de la radio.', 'How they sound: the voice, the tone, the radio sound.'],
      vis: () => gFrame(
        gMark(1, h('div', { class: 'section' }, h('div', { class: 'subhead' }, h('span', null, 'La voix')), seg([['systeme', 'Ordinateur'], ['gemini', 'Gemini']], 'gemini', gNoop))),
        gMark(2, h('div', { class: 'section' }, h('div', { class: 'subhead' }, h('span', null, 'Le ton')), seg([['auto', 'Auto'], ['pose', 'Posé'], ['expressif', 'Expressif'], ['dechaine', 'Déchaîné'], ['intime', 'Intime']], 'auto', gNoop))),
        gMark(3, h('div', { class: 'section' }, h('span', { class: 'label' }, 'Son de la voix'), seg([['naturel', 'Naturel'], ['radio', 'Radio'], ['fm', 'Radio FM'], ['transistor', 'Transistor']], 'fm', gNoop))),
        gMark(4, h('div', { class: 'section' }, h('span', { class: 'label' }, 'Distance au micro'), seg([['auto', 'Variable'], ['off', 'Toujours à sa place']], 'auto', gNoop)))),
      items: [
        ['La voix : celle de l’ordinateur (gratuite, plus robotique, sans duo), ou les voix Gemini (naturelles, avec le duo), qui demandent une clé Gemini.', 'Voice: the computer’s (free, more robotic, no duo), or the Gemini voices (natural, with the duo), which need a Gemini key.'],
        ['Le ton : Auto suit le moment et les titres (posé quand c’est calme, expressif en soirée, déchaîné en fête, intime au coucher) ; ou un ton fixe. Posé : calme mais vivant, jamais morne ni chuchoté. Les bruitages et le chant se règlent juste en dessous.', 'Tone: Auto follows the moment and the tracks (settled when it’s calm, expressive in the evening, wild at a party, intimate at bedtime); or a fixed tone. Settled: calm but lively, never dull or whispered. Sound effects and singing are set just below.'],
        ['Le son de la voix : naturel, ou un son de radio, de la plus légère au vieux transistor.', 'Voice sound: natural, or a radio sound, from light to an old transistor.'],
        ['La distance au micro : de près la nuit, de loin depuis la console, en arrivant ou en partant. En affichage Essentiel, elle est dans « Plus de réglages ».', 'Distance from the mic: close at night, far from the console, walking in or out. In the Essentials display, it’s under “More settings”.']],
      go: { tab: 'animateurs' } },
    { t: ['L’univers et les personnages', 'The station’s world and characters'],
      intro: ['Ce qui fait vivre la station autour des animateurs.', 'What brings the station to life around the hosts.'],
      vis: () => gFrame(
        gMark(1, gDose('Allusions à l’univers', '15 %', 15)),
        gMark(2, h('div', { class: 'row' }, h('span', { class: 'label white' }, 'Personnages de l’équipe'), gBtn('Ajouter un personnage'))),
        gMark(3, h('div', { class: 'section' }, h('span', { class: 'label white' }, 'Langue de la radio'), gSelect([['fr', 'Français']], 'fr')))),
      items: [
        ['L’univers de la station : son histoire, ses lieux, ses légendes, glissés de temps en temps (le curseur en règle la part).', 'The station’s world: its story, places and legends, slipped in now and then (the slider sets how often).'],
        ['Personnages : des habitués qui passent au micro, avec leur caractère, et une voix qu’on ne confond pas avec celle des animateurs (en automatique, elle suit leur fiche ; « Écouter sa voix » la fait entendre sans écrire d’intervention).', 'Characters: regulars who drop by the mic, each with their own personality, and a voice you can’t mistake for the hosts’ (automatic voices follow their profile; “Hear their voice” plays it without writing a segment).'],
        ['Langue de la radio : les animateurs peuvent parler une autre langue que celle du panneau. Avec les voix Gemini, chaque voix a son accent, dans le menu juste en dessous d’elle (France, Québec, Royaume-Uni, Mexique…).', 'Radio language: the hosts can speak a different language from the panel’s. With the Gemini voices, each voice has its own accent, in the menu right below it (France, Quebec, United Kingdom, Mexico…).']],
      go: { tab: 'animateurs' } }] },

  { id: 'emission', t: ['Émission', 'Show'], sum: ['Quand ils parlent, de quoi, l’habillage, la grille', 'When they talk, about what, sound branding, schedule'], pages: [
    { t: ['La formule et le rythme', 'Formula and rhythm'],
      intro: ['L’onglet Émission règle la façon d’animer, d’un coup ou réglage par réglage.', 'The Show tab sets how the show is hosted, all at once or setting by setting.'],
      vis: () => gFrame(
        gMark(1, h('div', { class: 'section' }, h('span', { class: 'label white' }, 'Formule d’émission'), gSelect([['equilibree', 'Équilibrée']], 'equilibree'))),
        gMark(2, h('div', { class: 'section' }, h('span', { class: 'label' }, 'Fréquence des interventions'), gSelect(C.FREQS, 'third'))),
        gMark(3, gDose('Interludes', '25 % des titres', 25)),
        gMark(4, switchRow("Bilan de fin d'émission", null, true, gNoop))),
      items: [
        ['Formule d’émission : tout le réglage de l’émission en un choix (Équilibrée, Culture musicale, Bande de copains, Sobre), ou la tienne.', 'Show formula: the whole show setup in one choice (Balanced, Music culture, Bunch of friends, Subdued), or your own.'],
        ['Quand ils parlent : un titre sur trois, à chaque titre, seulement au changement d’ambiance, ou au choix de l’IA (jamais plus de 4 titres sans voix).', 'When they talk: one track in three, every track, only when the vibe changes, or the AI’s choice (never more than 4 tracks without a voice).'],
        ['Interludes : une vraie pause, avec jingle, fond sonore, et de temps en temps l’heure et la météo.', 'Interludes: a real break, with a jingle, background music, and now and then the time and weather.'],
        ['Bilan de fin d’émission : à la fin d’une sélection fixe, ou après « Terminer l’émission ».', 'End-of-show recap: at the end of a fixed selection, or after “End the show”.']],
      go: { tab: 'emission' } },
    { t: ['De quoi ils parlent', 'What they talk about'],
      intro: ['Cinq parts qui font 100 %, ce que l’IA peut inventer, et (en bas de « De quoi ils parlent ») les paroles des chansons et les prochains concerts.', 'Five shares adding up to 100%, what the AI may invent, and (at the bottom of “What they talk about”) song lyrics and upcoming concerts.'],
      vis: () => gFrame(
        gMark(1, h('div', { class: 'card' }, gDose('Anecdotes', '30 %', 30), gDose('Discussions sur la musique', '25 %', 25), gDose('Bavardage hors musique', '20 %', 20))),
        gMark(2, h('div', { class: 'section' }, h('span', { class: 'label' }, 'Nouvelles créations de l’IA'), seg([['jamais', 'Jamais'], ['valider', 'À valider'], ['libre', 'Libre']], 'valider', gNoop))),
        gMark(3, gDose('Spécialiste invité', 'Environ toutes les heures', 50)),
        gMark(4, gDose('Part des titres', '15 % des titres', 15))),
      items: [
        ['De quoi ils parlent : présentations des titres, anecdotes vraies tirées de fiches, discussions, jeux et bavardage ; les parts font 100 %. Sous « Jeux », coche les jeux que tu veux entendre (vrai ou faux, devine l’année, qui chante ?, l’intrus…).', 'What they talk about: track intros, true stories from fact sheets, music talk, games and chit-chat; the shares add up to 100%. Under “Games”, tick the games you want to hear (true or false, guess the year, who sings?, odd one out…).'],
        ['Créations de l’IA : des sujets et des façons de jouer qu’elle invente, à valider par toi, ou libres.', 'AI creations: topics and ways of playing it invents, for you to approve, or free.'],
        ['Spécialiste invité : de temps en temps, un invité passe au studio, parle à chaque titre et apprend une chose aux auditeurs ; il propose aussi un titre, que l’animateur accepte ou contre, et laisse sa sélection en partant. La musique suit son style.', 'Guest specialist: now and then, a guest drops by the studio, talks at every track and teaches listeners something; they also suggest a track, which the host accepts or counters, and leave their selection on the way out. The music follows their style.'],
        ['Le choix des animateurs : une part des titres choisis par eux, amenés par un souvenir, un titre écouté la veille, un vieux favori…', 'The hosts’ picks: a share of tracks chosen by them, brought in with a memory, a track heard the night before, an old favourite…']],
      go: { tab: 'emission' } },
    { t: ['Habillage et grille', 'Branding and schedule'],
      intro: ['Le son de l’émission, et les émissions à heure fixe. Le ton et le son de la voix sont dans l’onglet Animateurs (« Leur voix et leur ton »).', 'How the show sounds, and shows at set times. Tone and voice sound are in the Hosts tab (“Their voice and tone”).'],
      vis: () => gFrame(
        gMark(1, h('div', { class: 'section' }, h('div', { class: 'subhead' }, h('span', null, 'Jingles et fond sonore')), switchRow('Jingles', null, true, gNoop))),
        gMark(2, h('div', { class: 'section' }, h('span', { class: 'label' }, 'Habillage sonore'), seg([['auto', 'Selon l’ambiance'], ['classique', 'Classique Mood DJ']], 'auto', gNoop))),
        gMark(3, h('div', { class: 'btns' }, gBtn('Écouter une annonce'), gBtn('Écouter un interlude'))),
        gMark(4, h('div', { class: 'row' }, h('span', { class: 'label white' }, 'Grille des émissions'), gBtn('Ajouter à la grille')))),
      items: [
        ['Jingles et fond sonore : l’habillage de la station, et la musique discrète sous la voix pendant les interludes.', 'Jingles and background music: the station’s branding, and the soft music under the voice during interludes.'],
        ['Habillage sonore : il change avec la musique (guitares pour le rock, nappe en électro…), ou reste toujours le même.', 'Sound branding: it changes with the music (guitars for rock, pads for electro…), or always stays the same.'],
        ['Essayer : une annonce ou un interlude, tout de suite, avec les réglages du moment.', 'Try: an announcement or an interlude, right now, with the current settings.'],
        ['Grille des émissions : une émission lancée à heure fixe, certains jours (le réveil en douceur, par exemple). Chrome doit rester ouvert.', 'Show schedule: a show started at a set time on chosen days (a gentle wake-up, for example). Chrome must stay open.']],
      go: { tab: 'emission' } }] },

  { id: 'son', t: ['Son', 'Sound'], sum: ['Fondus, tempo et égaliseur', 'Fades, tempo and equalizer'], pages: [
    { t: ['Le son', 'Sound'],
      intro: ['Dans Réglages › Son : comment les titres s’enchaînent et sonnent.', 'In Settings › Sound: how tracks flow and sound.'],
      vis: () => gFrame(
        gMark(1, h('div', { class: 'section' }, gLabelRow('Fondu entre les titres', '6 s'), gRange(40, 100))),
        gMark(2, h('div', { class: 'card' }, switchRow('Enchaînement serré', null, true, gNoop), switchRow('Sauter les silences', null, true, gNoop))),
        gMark(3, h('div', { class: 'section' }, gLabelRow('Tempo', '100 %'), gRange(50, 100))),
        gMark(4, h('div', { class: 'card' }, gLabelRow('Basses', '+2 dB'), gRange(60, 100), switchRow('Boost voiture', null, false, gNoop)))),
      items: [
        ['Fondu : la durée du passage d’un titre à l’autre.', 'Fade: how long the switch from one track to the next takes.'],
        ['Enchaînement serré : quand personne ne parle, le titre suivant se charge pendant la fin du fondu, sans blanc. « Sauter les silences » coupe les blancs au début et à la fin des titres.', 'Tight segue: when nobody talks, the next track loads during the end of the fade, with no gap. “Skip silences” trims the gaps at the start and end of tracks.'],
        ['Tempo : accélère ou ralentit légèrement la musique.', 'Tempo: speeds the music up or slows it down slightly.'],
        ['Égaliseur : basses, médiums, aigus. « Boost voiture » pour la route ; « Adapter à l’ambiance » règle le son selon le style.', 'Equalizer: bass, mids, treble. “Car boost” for the road; “Match the vibe” tunes the sound to the style.']],
      go: { tab: 'reglages', reg: 'son' } }] },

  { id: 'auto', t: ['Radio automatique', 'Automatic radio'], sum: ['L’IA programme tout, selon ta consigne', 'The AI programs everything, following your brief'], pages: [
    { t: ['La radio automatique', 'Automatic radio'],
      intro: ['Dans l’onglet Ambiance : les animateurs font toute la programmation, comme une vraie radio.', 'In the Vibe tab: the hosts do all the programming, like a real station.'],
      vis: () => gFrame(
        gMark(1, h('div', { class: 'card autocard on' }, switchRow('Radio automatique', null, true, gNoop))),
        gMark(2, h('div', { class: 'section' }, h('span', { class: 'label white' }, 'Consigne pour la radio'), gInput({ value: G('ce soir, que des groupes bretons', 'tonight, only Breton bands').raw }))),
        gMark(3, section('Format de la radio', chips(AUTO_FORMATS.slice(0, 4).map((f) => [f.id, f.name]), AUTO_FORMATS[0].id, gNoop))),
        gMark(4, h('div', { class: 'section dosebox' }, gLabelRow('Liberté des animateurs', LIB_NAMES[50]), gRange(50, 100),
          h('div', { class: 'scale' }, h('span', null, LIB_NAMES[0]), h('span', null, LIB_NAMES[100]))))),
      items: [
        ['Radio automatique : l’IA programme les titres dans l’ordre, et les animateurs présentent leurs choix. Elle demande une clé d’IA.', 'Automatic radio: the AI programs the tracks in order, and the hosts present their picks. It needs an AI key.'],
        ['Consigne pour la radio : « ce soir, que des groupes bretons », « pas de rap », « parlez de la mer »… Elle a le dernier mot sur le format.', 'Brief for the radio: “tonight, only Breton bands”, “no rap”, “talk about the sea”… It has the last word over the format.'],
        ['Format et sous-format : la couleur de la radio (Généraliste, Tubes de toujours, Rock…), puis une époque ou une langue.', 'Format and sub-format: the station’s colour (Mainstream, All-time hits, Rock…), then an era or a language.'],
        ['Liberté des animateurs : de « Format strict » à « Carte blanche », ils lancent plus ou moins d’envies de virage, que la musique suit quelques titres plus tard.', 'Hosts’ freedom: from “Strict format” to “Free rein”, they suggest more or fewer turns, which the music follows a few tracks later.']],
      go: { tab: 'ambiance' } }] },

  { id: 'cles', t: ['Clés et sauvegarde', 'Keys and backup'], sum: ['Les clés d’IA, la lecture, le journal, la sauvegarde', 'AI keys, playback, the log, backup'], pages: [
    { t: ['Les clés d’IA', 'AI keys'],
      intro: ['Dans Réglages › IA et clés. Elles restent dans ton navigateur.', 'In Settings › API keys. They stay in your browser.'],
      vis: () => gFrame(
        gMark(1, h('div', { class: 'card' }, h('span', { class: 'label white' }, 'Pour commencer : une clé Gemini gratuite'), gKey('Ouvre Google AI Studio', 'Ouvrir'), gKey('Colle-la dans la page sécurisée de l’extension', 'Saisir la clé…'))),
        gMark(2, h('div', { class: 'card' }, h('span', { class: 'label white' }, 'Pour tout débrider (payant)'), gKey('Claude (Anthropic)', 'Saisir la clé…'), gKey('Gemini (Google) · clé payante, en relais', 'Saisir la clé…'))),
        gMark(3, h('div', { class: 'section' }, h('span', { class: 'label white' }, 'Puissance de l’IA'), seg([['eco', 'Économe'], ['normal', 'Normale'], ['max', 'Pleine puissance']], aiPower(), gNoop))),
        gMark(4, h('div', { class: 'section' }, h('span', { class: 'label' }, 'Plafond d’appels par heure'), gSelect([['auto', aiPower() === 'eco' ? 'Automatique : 40 textes et 60 voix par heure' : aiPower() === 'max' ? 'Automatique : 300 textes et 300 voix par heure' : 'Automatique : 150 textes et 150 voix par heure']], 'auto')))),
      items: [
        ['Pour commencer, une clé Gemini gratuite suffit : trois étapes, sur Google AI Studio, puis dans la page sécurisée de l’extension. Avec elle, l’IA choisit les titres et les animateurs écrivent leurs annonces (en démonstration, bridée exprès).', 'To start, a free Gemini key is enough: three steps, on Google AI Studio, then in the extension’s secure page. With it, the AI picks the tracks and the hosts write their announcements (as a demo, held back on purpose).'],
        ['Pour tout débrider : une clé Claude (Sonnet est conseillé, Opus est le plus vivant, Haiku le plus économique), ou une clé Gemini payante, qui prend aussi le relais quand la gratuite est épuisée. Les voix se choisissent dans l’onglet Animateurs › Leur voix et leur ton. Les clés facultatives (sources d’anecdotes) sont repliées en bas.', 'Gemini provides the voices (to pick in the Hosts tab › Voices), and can write too. A free key is enough to try it; a paid key takes over when the free one runs out.'],
        ['Puissance de l’IA : économe au départ (une démonstration, bridée exprès pour ménager une clé gratuite), normale ou pleine puissance avec une clé payante (la version complète : des textes plus riches, plus chers).', 'AI power: economy at first (a demo, held back on purpose so a free key lasts), normal or full power with a paid key (the full version: richer texts, more expensive).'],
        ['Plafond d’appels et consommation du jour : un garde-fou contre les mauvaises surprises.', 'Call cap and today’s usage: a safeguard against bad surprises.']],
      go: { tab: 'reglages', reg: 'cles' } },
    { t: ['Lecture et bibliothèque', 'Playback and library'],
      intro: ['Dans Réglages › Lecture et bibliothèque.', 'In Settings › Playback and library.'],
      vis: () => gFrame(
        gMark(1, switchRow('Mood DJ prioritaire', null, true, gNoop)),
        gMark(2, h('div', { class: 'row' }, h('span', { class: 'label white' }, 'Liste noire'), gBtn('Ajouter'))),
        gMark(3, h('div', { class: 'row' }, h('span', { class: 'label white' }, "Mes J'aime"), gBtn("Actualiser mes J'aime")))),
      items: [
        ['Mood DJ prioritaire : pendant une émission, YouTube Music ne change plus de titre tout seul, et son bouton Suivant pilote Mood DJ (le précédent est bloqué).', 'Mood DJ in charge: during a show, YouTube Music no longer changes tracks on its own, and its Next button drives Mood DJ (previous is blocked).'],
        ['Liste noire : un artiste qui ne passe plus jamais, quelle que soit la source. Tes pouces vers le bas y sont listés aussi.', 'Blocklist: an artist that never plays again, whatever the source. Your thumbs-down are listed there too.'],
        ['Tes J’aime de YouTube Music, classés par style par l’IA, servent de source et de point de départ.', 'Your YouTube Music likes, sorted by style by the AI, serve as a source and a starting point.']],
      go: { tab: 'reglages', reg: 'lecture' } },
    { t: ['Journal et sauvegarde', 'Log and backup'],
      intro: ['Dans Réglages › Général.', 'In Settings › General.'],
      vis: () => gFrame(
        gMark(1, h('div', { class: 'section' }, h('span', { class: 'label' }, 'Thème'), seg([['auto', 'Automatique'], ['clair', 'Clair'], ['sombre', 'Sombre']], 'auto', gNoop))),
        gMark(2, h('div', { class: 'card' }, h('span', { class: 'label white' }, 'Journal technique'), h('div', { class: 'btns' }, gBtn('Signaler un souci'), gBtn('Télécharger')))),
        gMark(3, h('div', { class: 'card' }, h('span', { class: 'label white' }, 'Sauvegarde'), h('div', { class: 'btns' }, gBtn('Exporter'), gBtn('Importer'))))),
      items: [
        ['Thème clair ou sombre, et langue du panneau (français ou anglais).', 'Light or dark theme, and the panel language (French or English).'],
        ['Journal technique : en cas de souci, « Signaler un souci » puis « Télécharger », et envoie le fichier. Juste au-dessus, « YouTube Music » : ce que Mood DJ y vérifie à chaque ouverture ; si Google change sa page, un bandeau le dit.', 'Technical log: if something goes wrong, “Report a problem” then “Download”, and send the file. Just above, “YouTube Music”: what Mood DJ checks there every time it opens; if Google changes its page, a banner says so.'],
        ['Sauvegarde : « Exporter » garde tes réglages, ambiances, équipes et la mémoire des animateurs dans un fichier (jamais les clés) ; « Importer » les remet, par exemple sur un autre ordinateur.', 'Backup: “Export” saves your settings, vibes, teams and the hosts’ memory in a file (never the keys); “Import” brings them back, on another computer for example.']],
      go: { tab: 'reglages', reg: 'general' } }] }
];

// ------------------------------------------------ ouvrir, fermer, naviguer
function openGuide(id, pg) {
  hideTip();
  const ch = GUIDE.findIndex((c) => c.id === id);
  guide = ch >= 0 ? { ch, pg: Math.max(0, Math.min(pg || 0, GUIDE[ch].pages.length - 1)) } : { toc: true };
  if (panelEl && panelEl.hidden) togglePanel();
  else render();
  dlog('ui', 'guide ouvert', { page: ch >= 0 ? GUIDE[ch].id + ' ' + ((guide.pg || 0) + 1) : 'sommaire' });
}
function closeGuide() {
  guide = null;
  render();
}
const toggleGuide = () => (guide ? closeGuide() : openGuide());
function guideGo(dir) {
  if (!guide || guide.toc) return;
  let { ch, pg } = guide;
  pg += dir;
  if (pg < 0) { ch--; if (ch < 0) { guide = { toc: true }; render(); return; } pg = GUIDE[ch].pages.length - 1; }
  if (pg >= GUIDE[ch].pages.length) { ch++; pg = 0; if (ch >= GUIDE.length) { guide = { toc: true }; render(); return; } }
  guide = { ch, pg };
  render();
}
// « Essayer » : le guide se ferme sur le bon écran.
function guideTry(go) {
  guide = null;
  if (go.reg) regTab = go.reg;
  if (go.live) liveView = go.live;
  setTab(go.tab || 'ambiance');
}

// L'écran où l'on se trouve → la page du guide qui en parle (lien « Voir dans le guide » des infobulles).
function guideSpotFor(anchorText) {
  const a = String(anchorText || '');
  if (tab === 'encours') return /suivre|Dédicace|Historique|intervention/i.test(a) ? ['encours', 1] : ['encours', 0];
  // 2.71.0 : la page « Leur voix et leur ton » (le ton, le son de la voix, la distance au micro) est la deuxième.
  if (tab === 'animateurs') {
    if (/univers|lieu|Personnage|Langue|passent au micro|Passage éclair/i.test(a)) return ['animateurs', 2];
    if (/Qui fait parler|Modèle Gemini|Émotion|Bruitage|Chant|Son de la voix|Distance|Éloignement/i.test(a)) return ['animateurs', 1];
    return ['animateurs', 0];
  }
  if (tab === 'emission') {
    if (/Jingle|Fond sonore|Habillage|Grille/i.test(a)) return ['emission', 2];
    if (/Présentation|Anecdote|Discussion|Jeux|Bavardage|création|famille|Façon|invité|choix|Part des titres|Paroles|concerts/i.test(a)) return ['emission', 1];
    return ['emission', 0];
  }
  if (tab === 'reglages') return regTab === 'son' ? ['son', 0] : regTab === 'cles' ? ['cles', 0] : regTab === 'lecture' ? ['cles', 1] : ['cles', 2];
  if (/Radio automatique|Consigne|Format|Liberté/i.test(a)) return ['auto', 0];
  if (/Énergie|Courbe|Pinceau|cycle|Mode de lecture|Durée|Minuterie/i.test(a)) return /Mode|Durée|cycle/i.test(a) ? ['energie', 1] : ['energie', 0];
  if (/Style|Moment|Humeur|Époque|Sous-style/i.test(a)) return ['ambiance', 1];
  return ['ambiance', 0];
}

// ------------------------------------------------ affichage
function guideView() {
  const body = h('div', { class: 'body' });
  const wrap = h('div', { class: 'guide' });
  body.appendChild(wrap);
  if (!guide || guide.toc) {
    wrap.appendChild(h('div', { class: 'gtop' },
      h('h2', { class: 'gtitle' }, G('Guide de Mood DJ', 'Mood DJ guide')),
      h('button', { class: 'btn small', type: 'button', onclick: closeGuide }, G('Fermer le guide', 'Close the guide'))));
    wrap.appendChild(h('div', { class: 'gintro' }, G('Neuf chapitres, un par écran du panneau. Chaque page montre l’écran, avec des repères numérotés et ce qu’ils font.',
      'Nine chapters, one per screen of the panel. Each page shows the screen, with numbered markers and what they do.')));
    wrap.appendChild(h('div', { class: 'gtoc' }, GUIDE.map((c, i) => h('button', { type: 'button', onclick: () => { guide = { ch: i, pg: 0 }; render(); } },
      h('span', { class: 'gnum' }, String(i + 1)),
      h('span', { class: 'gtocText' }, h('span', { class: 'label white' }, G(c.t[0], c.t[1])), h('span', { class: 'gsum' }, G(c.sum[0], c.sum[1])))))));
    wrap.appendChild(h('div', { class: 'btns' }, h('button', { class: 'btn small', type: 'button', onclick: () => { guide = null; welcomeStep = 0; render(); } }, G('Revoir l’accueil', 'See the welcome again'))));
    return [body];
  }
  const c = GUIDE[guide.ch];
  const p = c.pages[guide.pg];
  const last = guide.ch === GUIDE.length - 1 && guide.pg === c.pages.length - 1;
  wrap.appendChild(h('div', { class: 'gtop' },
    h('button', { class: 'btn small', type: 'button', onclick: () => { guide = { toc: true }; render(); } }, G('‹ Sommaire', '‹ Contents')),
    h('span', { class: 'gcrumb' }, G((guide.ch + 1) + '. ' + c.t[0] + (c.pages.length > 1 ? ' · page ' + (guide.pg + 1) + ' sur ' + c.pages.length : ''),
      (guide.ch + 1) + '. ' + c.t[1] + (c.pages.length > 1 ? ' · page ' + (guide.pg + 1) + ' of ' + c.pages.length : '')))));
  wrap.appendChild(h('h2', { class: 'gtitle' }, G(p.t[0], p.t[1])));
  wrap.appendChild(h('div', { class: 'gintro' }, G(p.intro[0], p.intro[1])));
  let vis = null;
  try { vis = p.vis(); } catch (e) { dlog('ui', 'guide : maquette impossible', { page: c.id, erreur: e.message }); }
  if (vis) wrap.appendChild(vis);
  wrap.appendChild(h('ol', { class: 'glegend' }, p.items.map((it, i) => h('li', null, h('span', { class: 'gnum', 'aria-hidden': 'true' }, String(i + 1)), h('span', null, G(it[0], it[1]))))));
  wrap.appendChild(h('div', { class: 'gnav' },
    h('button', { class: 'btn small', type: 'button', onclick: () => guideGo(-1) }, G('‹ Précédent', '‹ Previous')),
    h('button', { class: 'btn small', type: 'button', onclick: () => guideGo(1) }, last ? G('Sommaire', 'Contents') : G('Suivant ›', 'Next ›')),
    h('button', { class: 'btn primary grow', type: 'button', onclick: () => guideTry(p.go) }, G('Essayer', 'Try it'))));
  return [body];
}

// ------------------------------------------------ l'accueil du premier lancement
const WELCOME = [
  { t: ['Bienvenue sur Mood DJ', 'Welcome to Mood DJ'],
    x: ['Mood DJ fait de YouTube Music ta radio : des titres choisis pour ton ambiance, enchaînés en fondu, et des animateurs qui parlent entre les morceaux.',
      'Mood DJ turns YouTube Music into your own radio: tracks picked for your vibe, crossfaded, and hosts who talk between songs.'] },
  { t: ['Choisis, puis lance', 'Choose, then start'],
    x: ['Dans l’onglet Ambiance, décris ce que tu veux écouter ou compose-le (style, moment, énergie), puis « Lancer ». L’onglet En cours suit le direct.',
      'In the Vibe tab, describe what you want to hear or build it (style, moment, energy), then “Start”. The Now playing tab follows the show live.'] },
  { t: ['Donne-leur de la voix', 'Give them a voice'],
    x: ['Sans clé, Mood DJ marche avec le catalogue intégré et la voix de l’ordinateur. Avec une clé Claude ou Gemini (Réglages › IA et clés), l’IA choisit les titres et les animateurs écrivent chaque annonce. Le guide « ? » montre tout, écran par écran.',
      'Without a key, Mood DJ uses the built-in catalog and the computer voice. With a Claude or Gemini key (Settings › API keys), the AI picks tracks and the hosts write every announcement. The “?” guide shows everything, screen by screen.'] },
  // 2.66.0 : Luc veut qu'on sache dès le départ qu'avec une clé gratuite, Mood DJ n'est qu'une démonstration, bridée
  // exprès pour ménager la clé ; la version complète demande une clé payante (Claude, ou Gemini avec facturation).
  { t: ['Une démonstration, volontairement bridée', 'A demo, held back on purpose'],
    x: ['Au départ, Mood DJ ménage l’IA pour qu’une clé gratuite tienne. Ce que tu entends alors n’est qu’une démonstration :',
      'At first, Mood DJ goes easy on the AI so a free key lasts. What you hear then is only a demo:'],
    l: [['puissance Économe : modèle léger, textes courts, animateurs sans mémoire ;', 'Economy power: a light model, short texts, hosts without memory;'],
      ['voix de l’ordinateur, sans duo ;', 'the computer voice, no duo;'],
      ['paroles, concerts et radio automatique éteints.', 'lyrics, concerts and automatic radio off.']],
    y: ['Avec une clé payante, Claude ou Gemini, débride tout : puissance Normale ou Pleine (Réglages › IA et clés), voix Gemini et duo (onglet Animateurs › Leur voix et leur ton).',
      'With a paid key, Claude or Gemini, unlock everything: Normal or Full power (Settings › API keys), Gemini voices and the duo (Hosts tab › Voices).'] }
];
function closeWelcome(then) {
  welcomeStep = -1;
  if (!settings.welcomeSeen) { settings.welcomeSeen = true; saveSettings(); }
  if (then === 'guide') openGuide();
  else if (then === 'keys') guideTry({ tab: 'reglages', reg: 'cles' });
  else render();
}
// 2.72.0 (revue de l'ergonomie, maquette validée par Luc le 14 décembre) : l'assistant de premier lancement remplace
// l'accueil en quatre pages de texte : trois questions (l'ambiance, les animateurs avec ton prénom et ta ville, la clé
// gratuite, avec l'avertissement « démonstration volontairement bridée »), puis « Lancer ». Seule une nouvelle
// installation le voit. WELCOME (l'accueil en texte) reste pour oldWelcomeView, que plus rien n'affiche.
let wiz = null;
const WIZ_PRESET_SUB = {
  concentration: ['Lo-fi calme, pour travailler', 'Calm lo-fi, for working'],
  matin: ['Tous les styles, doux et réconfortant', 'All styles, soft and comforting'],
  nuit: ['Rock planant, pour rouler', 'Dreamy rock, for driving'],
  soiree: ['Pop joyeuse', 'Happy pop'],
  fete: ['Électro qui fait danser', 'Electro to dance to']
};
function wizState() {
  if (!wiz) wiz = { step: 0, preset: 'nuit', team: teamId(), hosts: settings.radio !== false, name: settings.listenerName || '', city: settings.weatherCity || '' };
  return wiz;
}
function wizSummary(w) {
  const p = AMB_PRESETS.find((x) => x.id === w.preset);
  return [p ? tr(p.name) : inLang('Ton ambiance', 'Your vibe'), w.hosts ? teamName(w.team) : inLang('sans animateurs', 'no hosts'),
    hasGemini && settings.voiceEngine === 'gemini' ? inLang('voix Gemini', 'Gemini voices') : inLang('voix de l’ordinateur', 'computer voice')].join(' · ');
}
// go : 'launch' (tout appliquer et lancer), 'skip' (le panneau tel qu'il est), 'self' (choisir soi-même, onglet Ambiance).
function finishWizard(go) {
  const w = wizState();
  if (go === 'launch') {
    const p = AMB_PRESETS.find((x) => x.id === w.preset);
    if (p) { sel = Object.assign(clone(sel), { sub: 'all', era: 'all', prompt: '', curve: null, seed: null, source: sel.source === 'auto' ? 'all' : sel.source }, clone(p.sel)); selChanged(); }
    settings.radio = !!w.hosts;
    if (w.hosts && w.team !== teamId()) teamSwitchNow(w.team);
    settings.listenerName = String(w.name || '').trim().slice(0, 40);
    settings.weatherCity = String(w.city || '').trim().slice(0, 60);
    weatherCache.at = 0;
  }
  dlog('ui', 'assistant de premier lancement', { suite: go, ambiance: go === 'launch' ? w.preset : '', animateurs: go === 'launch' ? (w.hosts ? teamName(w.team) : 'non') : '', ville: !!String(w.city || '').trim() });
  wiz = null;
  welcomeStep = -1;
  settings.welcomeSeen = true;
  saveSettings();
  if (go === 'self') { setTab('ambiance'); return; }
  if (go === 'launch') { startFromUi(false); return; }
  render();
}
function wizardView() {
  const w = wizState();
  const go = (n) => { w.step = n; render(); };
  const opt = (on, title, sub, fn) => h('button', { type: 'button', class: 'wopt' + (on ? ' on' : ''), role: 'radio', 'aria-checked': String(on), onclick: fn },
    h('span', { class: 'wtxt' }, h('span', { class: 'wt' }, title), sub ? h('span', { class: 'ws' }, sub) : null), on ? icon('check', 20) : null);
  const field = (id, label, hint, val, set) => h('div', { class: 'section' },
    h('label', { class: 'label white', for: id }, label, ' ', h('span', { class: 'muted' }, G('(facultatif)', '(optional)'))),
    h('input', { class: 'input', id, type: 'text', maxlength: '60', value: val, oninput: (e) => set(e.target.value) }),
    h('div', { class: 'muted' }, hint));
  const head = (title, sub) => [h('h1', null, title), h('div', { class: 'muted' }, sub)];
  let body;
  let foot;
  if (w.step === 0) {
    body = [head(G('Qu’as-tu envie d’écouter\u00a0?', 'What do you feel like hearing?'), G('Choisis une ambiance pour commencer. Tu pourras tout changer ensuite dans l’onglet Ambiance.', 'Pick a vibe to start with. You can change everything later in the Vibe tab.')),
      h('div', { class: 'wopts', role: 'radiogroup', 'aria-label': G('Ambiance de départ', 'Starting vibe').raw },
        AMB_PRESETS.map((p) => opt(w.preset === p.id, rawText(tr(p.name)), G(...(WIZ_PRESET_SUB[p.id] || ['', ''])), () => { w.preset = p.id; render(); }))),
      h('button', { type: 'button', class: 'wlink', onclick: () => finishWizard('self') }, G('Je préfère choisir moi-même', 'I’d rather choose myself'))];
    foot = [h('div', { class: 'btns' },
      h('button', { class: 'btn grow', type: 'button', onclick: () => finishWizard('skip') }, G('Passer', 'Skip')),
      h('button', { class: 'btn primary grow', type: 'button', onclick: () => go(1) }, G('Suivant', 'Next')))];
  } else if (w.step === 1) {
    body = [head(G('Des animateurs entre les morceaux\u00a0?', 'Hosts between the tracks?'), G('Comme à la radio : ils annoncent les titres, racontent, se chambrent un peu.', 'Like on the radio: they introduce the tracks, tell stories, tease each other a little.')),
      h('div', { class: 'wopts', role: 'radiogroup', 'aria-label': G('Animateurs', 'Hosts').raw },
        TEAM_PACKS.map((p) => opt(w.hosts && w.team === p.id, p.id === 'mooddj' ? G('Oui, l’équipe de la maison', 'Yes, the house team') : rawText(inLang('Oui, ', 'Yes, ') + p.name),
          p.short ? G(p.short.fr, p.short.en) : null, () => { w.hosts = true; w.team = p.id; render(); })),
        opt(!w.hosts, G('Non, juste la musique', 'No, just the music'), G('Les titres s’enchaînent, sans voix', 'Tracks follow one another, no voices'), () => { w.hosts = false; render(); })),
      field('mdj-wiz-name', G('Ton prénom', 'Your first name'), G('Pour signer tes dédicaces à l’antenne. Il reste sur ton ordinateur.', 'To sign your dedications on air. It stays on your computer.'), w.name, (v) => { w.name = v; }),
      field('mdj-wiz-city', G('Ta ville', 'Your city'), G('Pour la météo et ses prévisions, de temps en temps à l’antenne.', 'For the weather and its forecast, now and then on air.'), w.city, (v) => { w.city = v; })];
    foot = [h('div', { class: 'btns' },
      h('button', { class: 'btn grow', type: 'button', onclick: () => go(0) }, G('Retour', 'Back')),
      h('button', { class: 'btn primary grow', type: 'button', onclick: () => go(2) }, G('Suivant', 'Next')))];
  } else {
    body = [head(w.hosts ? G('Leur donner la parole avec l’IA\u00a0?', 'Let AI give them a voice?') : G('Laisser l’IA choisir tes titres\u00a0?', 'Let AI pick your tracks?'),
      G('Sans clé, Mood DJ marche déjà : titres du catalogue intégré, annonces simples, voix de l’ordinateur.', 'Without a key, Mood DJ already works: tracks from the built-in catalog, simple announcements, the computer voice.')),
      hasKey ? h('div', { class: 'wkey' }, h('div', { class: 'wtitle' }, icon('check', 20), h('strong', null, G('Ta clé est en place', 'Your key is set')))) :
        h('div', { class: 'wkey' },
          h('div', { class: 'wtitle' }, icon('key', 20), h('strong', null, G('Une clé Gemini gratuite', 'A free Gemini key'))),
          h('div', { class: 'muted' }, G('Les animateurs écrivent chaque intervention, et l’IA choisit des titres pour ton ambiance. Deux minutes, avec un compte Google.', 'The hosts write every segment, and the AI picks tracks for your vibe. Two minutes, with a Google account.')),
          h('ol', null, h('li', null, G('Ouvre Google AI Studio', 'Open Google AI Studio')), h('li', null, G('Crée une clé', 'Create a key')), h('li', null, G('Colle-la dans Mood DJ', 'Paste it into Mood DJ'))),
          h('button', { class: 'btn', type: 'button', onclick: () => openExtPage('keys', 'geminiKey') }, G('Ajouter une clé gratuite', 'Add a free key'))),
      h('div', { class: 'wdemo' }, icon('lock', 18), h('div', { class: 'stack' },
        h('strong', null, G('Une démonstration, volontairement bridée', 'A demo, held back on purpose')),
        h('span', null, G('Avec une clé gratuite, Mood DJ ménage l’IA pour qu’elle tienne : textes courts, voix de l’ordinateur, sans duo. Une clé payante (Claude, ou Gemini avec facturation) débride tout.',
          'With a free key, Mood DJ goes easy on the AI so it lasts: short texts, the computer voice, no duo. A paid key (Claude, or Gemini with billing) unlocks everything.'))))];
    foot = [h('div', { class: 'muted' }, rawText(wizSummary(w))), h('div', { class: 'btns' },
      h('button', { class: 'btn grow', type: 'button', onclick: () => go(1) }, G('Retour', 'Back')),
      h('button', { class: 'btn primary grow', type: 'button', onclick: () => finishWizard('launch') }, G('Lancer', 'Start')))];
  }
  return h('div', { class: 'wizard', role: 'dialog', 'aria-modal': 'true', 'aria-label': G('Bienvenue sur Mood DJ', 'Welcome to Mood DJ').raw },
    header(),
    h('div', { class: 'wbody' },
      h('div', { class: 'wprog' }, h('div', { class: 'wbars', 'aria-hidden': 'true' }, [0, 1, 2].map((k) => h('span', { class: k <= w.step ? 'on' : '' }))),
        h('span', { class: 'muted' }, G((w.step + 1) + ' sur 3', (w.step + 1) + ' of 3'))),
      body),
    h('div', { class: 'wfoot' }, foot));
}
function welcomeView() {
  return wizardView();
}
function oldWelcomeView() {
  const i = Math.max(0, Math.min(welcomeStep, WELCOME.length - 1));
  const w = WELCOME[i];
  const lastStep = i === WELCOME.length - 1;
  return h('div', { class: 'welcome', role: 'dialog', 'aria-modal': 'true', 'aria-label': G('Bienvenue sur Mood DJ', 'Welcome to Mood DJ').raw },
    h('div', { class: 'wcard' },
      h('div', { class: 'wdots', 'aria-hidden': 'true' }, WELCOME.map((x, k) => h('span', { class: k === i ? 'on' : '' }))),
      h('div', { class: 'gtitle' }, G(w.t[0], w.t[1])),
      h('div', { class: 'gintro' }, G(w.x[0], w.x[1])),
      w.l ? h('ul', { class: 'wlist' }, w.l.map((it) => h('li', null, G(it[0], it[1])))) : null,
      w.y ? h('div', { class: 'gintro' }, G(w.y[0], w.y[1])) : null,
      h('div', { class: 'btns' },
        lastStep
          ? [h('button', { class: 'btn small', type: 'button', onclick: () => closeWelcome('guide') }, G('Ouvrir le guide', 'Open the guide')),
            hasKey ? null : h('button', { class: 'btn small', type: 'button', onclick: () => closeWelcome('keys') }, G('Ajouter une clé', 'Add a key')),
            h('button', { class: 'btn primary grow', type: 'button', onclick: () => closeWelcome() }, G('C’est parti', 'Let’s go'))]
          : [h('button', { class: 'btn small', type: 'button', onclick: () => closeWelcome() }, G('Passer', 'Skip')),
            h('button', { class: 'btn primary grow', type: 'button', onclick: () => { welcomeStep = i + 1; render(); } }, G('Suivant', 'Next'))])));
}
