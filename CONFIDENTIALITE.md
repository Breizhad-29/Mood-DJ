# Mood DJ · Mentions légales et confidentialité

Mood DJ, un DJ et une radio animée pour YouTube Music · dernière mise à jour : 17 décembre 2026. [English version](PRIVACY.md)

## 1. Éditeur

Mood DJ est une extension pour navigateur, gratuite, éditée à titre personnel et non commercial.

- Éditeur et responsable de la publication : Breizhad
- Contact : [biduletrash@yahoo.com](mailto:biduletrash@yahoo.com)
- Distribution : Chrome Web Store (Google). Code source : [github.com/Breizhad-29/Mood-DJ](https://github.com/Breizhad-29/Mood-DJ).
- Hébergement : aucun. Mood DJ n'a ni site ni serveur : il s'exécute entièrement dans le navigateur où il est installé.

## 2. Indépendance et marques

Mood DJ est un projet indépendant. Il n'est ni affilié, ni approuvé, ni soutenu par YouTube, Google, Anthropic, Last.fm, Discogs, Setlist.fm, Deezer, MusicBrainz, la Wikimedia Foundation ou Open-Meteo.

YouTube et YouTube Music sont des marques de Google LLC. Claude est une marque d'Anthropic PBC. Les autres noms cités appartiennent à leurs propriétaires respectifs. Ils ne sont utilisés que pour désigner les services avec lesquels l'extension fonctionne.

## 3. Conditions d'utilisation

- **Ce que fait Mood DJ.** Il pilote la lecture de YouTube Music dans ton navigateur : il choisit les titres selon l'ambiance et une courbe d'énergie, gère le volume et les fondus, et fait parler des animateurs. Tu restes soumis aux [conditions d'utilisation de YouTube](https://www.youtube.com/t/terms). L'extension ne contourne pas les publicités, ne télécharge pas de musique et ne lit aucun autre site que YouTube Music.
- **Clés API et coûts.** Mood DJ marche sans clé (catalogue intégré, voix de l'ordinateur). Les animateurs écrits par l'IA demandent ta propre clé Claude ou Gemini. Les services payants (Claude, la clé Gemini payante) sont facturés à ton compte, selon les conditions de chaque service. Les options qui consomment le plus (paroles des chansons, prochains concerts) sont éteintes au départ. Mood DJ plafonne les appels par heure (selon la puissance de l'IA choisie, ou le plafond que tu fixes dans Réglages › Clés API), mais ce plafond ne remplace pas une limite de dépenses fixée dans la console du service.
- **Exactitude.** Les annonces, anecdotes et sélections sont écrites par une IA à partir de sources publiques. Elles peuvent contenir des erreurs. Elles n'abordent pas la vie privée, la santé, les décès ou les affaires judiciaires des artistes, et ne citent pas de paroles de chansons.
- **Dédicaces.** Les messages que tu écris sont envoyés à l'IA choisie (Claude ou Gemini) pour être mis en forme, puis lus à l'antenne par une voix de synthèse. N'y mets pas d'informations sensibles sur toi ou sur d'autres personnes.
- **Sans garantie.** L'extension est fournie telle quelle, sans garantie de fonctionnement : YouTube Music peut changer à tout moment. Dans les limites permises par la loi, l'éditeur n'est pas responsable des dommages liés à son utilisation, notamment des coûts d'API.

## 4. Ce que Mood DJ change dans YouTube Music

Mood DJ ajoute un panneau à la page de YouTube Music et en modifie quelques comportements, pour que l'émission se déroule sans être coupée. Tout est visible à l'écran, et tout redevient normal quand l'émission se termine ou quand Mood DJ se met en pause.

- **Pendant une émission** : le bouton « suivant » passe par Mood DJ ; les boutons « précédent », « répéter » et « aléatoire » sont grisés (la répétition est coupée, puis remise à la fin) ; un bouton « Terminer l'émission » est ajouté à la barre de lecture ; les choix « Démarrer la radio », « Lire ensuite », « Ajouter à la file d'attente » et « Lecture aléatoire » sont cachés dans les menus « … » ; le « Je n'aime pas » de la barre passe le titre et l'écarte des sélections de Mood DJ ; après une intervention des animateurs, une petite bulle au-dessus de la barre propose de donner ton avis pendant trente secondes (réglable dans Réglages › Général).
- **Panneau** : sur le côté, il recouvre la colonne « À suivre » de la page du lecteur ; en pleine page, il occupe la page (la barre de lecture reste visible).
- **Au chargement de la page** : la lecture automatique de YouTube Music est mise en pause (réglable dans Réglages › Lecture et bibliothèque). Mood DJ vérifie aussi, par quelques demandes à YouTube Music lui-même, que ce dont il a besoin marche toujours (le lecteur, la barre, la recherche, tes J'aime si tu t'en sers, la page d'un artiste, les paroles si elles sont allumées) ; rien n'est envoyé ailleurs.
- **Sur ton compte YouTube Music**, et seulement quand tu le demandes : « J'aime », « Je n'aime pas » et les playlists que tu enregistres.

## 5. Confidentialité (RGPD)

**En bref :** Mood DJ n'a pas de serveur. Il ne collecte rien pour son éditeur, n'affiche pas de publicité et ne contient aucun outil de mesure d'audience. Tes données restent dans ton navigateur. Seul ce qui est nécessaire à chaque fonction part vers le service concerné, et seulement si tu l'utilises. Aucune donnée n'est vendue, ni utilisée pour de la publicité, ni pour évaluer une solvabilité, ni pour autre chose que faire fonctionner Mood DJ.

### Ce qui est gardé dans ton navigateur

Réglages (dont ton prénom et ta ville si tu les indiques), ambiances, formules d'émission, personnalités, relation et souvenirs des animateurs, univers de la station, historique des émissions (avec les titres proposés par les invités), résumé de ce que les animateurs ont dit à l'antenne (gardé 30 jours), textes de leurs interventions et tes avis sur elles pour le bilan d'antenne (gardés 7 jours), titres aimés ou écartés, liste noire, grille des émissions, styles et sous-styles que tu as créés, caches des recherches et des anecdotes, journal technique (les 4 000 derniers événements), clés API et état de chaque clé d'IA (refusée, sans crédit ou vérifiée, avec la date, et une empreinte de la clé pour savoir si elle a changé : jamais la clé elle-même). Tout est stocké dans l'espace de l'extension et n'est envoyé à personne. Les paroles de chansons lues pour les animateurs ne sont pas enregistrées : elles sont oubliées quand la page se ferme. Le journal et la sauvegarde ne sortent du navigateur que si tu cliques pour les télécharger, et ils ne contiennent aucune clé API. Le journal contient en revanche tes réglages (dont ton prénom, ta ville et les fiches des animateurs) : relis-le avant de l'envoyer à quelqu'un.

### Ce qui part vers d'autres services

| Service | Quand | Données envoyées |
| --- | --- | --- |
| YouTube Music (Google) | Toujours : c'est la page où tourne l'extension | Recherches de titres et de clips, lecture, pages des artistes, « J'aime » et « Je n'aime pas », playlists que tu enregistres sur ton compte ; et, si « Paroles des chansons » est allumé, la demande des paroles du titre en cours et du suivant. |
| Claude (Anthropic), sur api.anthropic.com | Avec ta clé Claude | Ambiance choisie et description que tu as écrite, titres joués et à venir (en radio automatique, aussi ceux de tes émissions des trois dernières semaines), artistes et titres de tes « J'aime » (pour les classer par style et énergie), artistes de ta liste noire, prénoms, personnalités, relation et souvenirs des animateurs, univers de la station, résumé de ce qu'ils ont déjà dit à l'antenne, ton prénom si tu l'as indiqué, ville et météo, texte des dédicaces, anecdotes trouvées, nom et précisions des styles et sous-styles que tu crées ; et, si « Paroles des chansons » est allumé, le début des paroles du titre précédent et du suivant. |
| Gemini (Google), sur generativelanguage.googleapis.com | Avec ta clé Gemini | Le texte des annonces à lire, pour fabriquer la voix. Si Gemini écrit les textes (ton choix, ou en relais de Claude) : les mêmes données que pour Claude. Si « Prochains concerts » est allumé : le nom de l'artiste, le titre du morceau et le pays choisi, pour une recherche Google faite par Gemini. Une fois par jour, au démarrage, chaque clé (Claude et Gemini) demande à son service la liste de ses modèles : rien d'autre n'est envoyé, et ce n'est pas facturé. |
| Open-Meteo | Si la météo est activée | Le nom de la ville choisie, puis ses coordonnées. |
| Wikipédia, Wikidata, MusicBrainz, Deezer | Pour les anecdotes | Noms d'artistes et titres de morceaux. |
| Last.fm, Discogs, Setlist.fm | Avec la clé du service | Noms d'artistes et titres de morceaux. |

Chaque service traite ces données selon sa propre politique de confidentialité : [Google](https://policies.google.com/privacy), [Anthropic](https://www.anthropic.com/legal/privacy), [Wikimedia](https://foundation.wikimedia.org/wiki/Policy:Privacy_policy), [Last.fm](https://www.last.fm/legal/privacy), [Discogs](https://www.discogs.com/privacy). Tout passe en HTTPS. Les clés API sont gardées dans ton navigateur et envoyées uniquement au service auquel elles appartiennent.

### Durée et suppression

Les données restent tant que l'extension est installée. Tu peux les effacer à tout moment : Réglages (historique, journal, J'aime, liste noire, clés), ou en désinstallant l'extension, ce qui supprime tout.

### Tes droits

L'éditeur ne détient aucune donnée te concernant. Pour les données envoyées à un service, exerce tes droits (accès, rectification, effacement…) auprès de ce service. Pour une question sur cette page : [biduletrash@yahoo.com](mailto:biduletrash@yahoo.com). Tu peux aussi saisir la [CNIL](https://www.cnil.fr).

### Permissions demandées à Chrome

- **Accès à music.youtube.com** : afficher le panneau et piloter la lecture. Mood DJ ne s'exécute sur aucun autre site.
- **Accès aux services ci-dessus** (api.anthropic.com, generativelanguage.googleapis.com, api.open-meteo.com et geocoding-api.open-meteo.com, *.wikipedia.org, www.wikidata.org et query.wikidata.org, musicbrainz.org, api.deezer.com, ws.audioscrobbler.com pour Last.fm, api.discogs.com, api.setlist.fm) : les interroger depuis l'extension, pour les fonctions décrites plus haut.
- **storage, unlimitedStorage** : garder tes réglages, ton historique et les caches dans le navigateur.
- **alarms** : lancer les émissions de la grille à l'heure prévue.

### Changements

Cette page change avec l'extension : la date en haut indique sa dernière mise à jour.

## 6. Contenus créés par intelligence artificielle

Les animateurs de Mood DJ ne sont pas des personnes réelles. Leurs textes sont écrits par Claude (Anthropic) ou Gemini (Google), selon ton choix. Leurs voix sont des voix de synthèse : Gemini (Google), ou la voix de l'ordinateur. Les invités « spécialistes » sont des personnages fictifs. Les bruitages et jingles sont fabriqués par l'extension. Les animateurs ne lisent et ne chantent jamais les paroles des chansons : quand ils les reçoivent, c'est seulement pour comprendre de quoi parle le titre, et Mood DJ fait réécrire un texte qui en recopierait.

## 7. Sources et crédits

- **Wikipédia** : des extraits d'articles servent de matière aux anecdotes, reformulées par l'IA. Textes sous licence [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/deed.fr), par les contributeurs de Wikipédia.
- **Wikidata** et **MusicBrainz** : données sous licence CC0 (domaine public).
- **Last.fm** : audience, tags et artistes proches, via l'API Last.fm (AudioScrobbler).
- **Discogs** : éditions et crédits. Données fournies par Discogs.
- **Setlist.fm** : historique des concerts, via l'API Setlist.fm (usage non commercial).
- **Recherche Google** : dates de concerts annoncées en ligne, trouvées par Gemini avec l'outil de recherche de Google. L'onglet En cours affiche les suggestions de recherche fournies par Google.
- **Deezer** : informations sur les albums, via l'API Deezer.
- **Open-Meteo** : données météo d'[Open-Meteo.com](https://open-meteo.com), sous licence [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/deed.fr).
- **Paroles des chansons** (option) : celles qu'affiche YouTube Music, avec leur source (LyricFind, Musixmatch…). Elles ne sont ni affichées, ni lues à l'antenne.
- **Catalogue de titres** : une liste d'artistes, de titres et d'années, faite pour l'extension. La musique elle-même est diffusée par YouTube Music, avec les droits gérés par YouTube.

## 8. Licence de l'extension

© 2026 Breizhad. Tous droits réservés. Mood DJ est gratuit, pour un usage personnel : sa copie, sa modification ou sa diffusion ne sont pas autorisées sans l'accord de l'éditeur.
