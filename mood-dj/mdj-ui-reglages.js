// Mood DJ — panneau et moteur DJ (monde isolé de l’extension) : onglet Réglages.
// Les fichiers mdj-*.js puis content.js sont chargés dans l’ordre du manifest et partagent la même portée :
// une fonction d’un fichier peut appeler celle d’un autre, mais le code exécuté au chargement ne doit
// utiliser que ce qui est défini dans les fichiers précédents (vérifié par tests/split.test.js).
'use strict';

// ------------------------------------------------------ onglet Réglages
// Genre affiché pour chaque animateur : choisi, sinon déduit de la voix choisie.
function hostGenderUi() {
  const g = settings.voiceGender;
  if (g === 'homme' || g === 'femme') return g;
  if (settings.voiceEngine === 'gemini') return geminiVoices().gA;
  const v = pickVoice();
  return (v && voiceGender(v)) || 'homme';
}
function cohostGenderUi() {
  if (settings.voiceEngine === 'gemini') return geminiVoices().gB;
  return cohostGenderOf(hostGenderUi());
}

// Pages de l'extension : saisie des clés, mentions légales et confidentialité.
function openExtPage(page, focus) {
  try {
    chrome.runtime.sendMessage({ type: 'mdj-open', page, focus: focus || '' }, () => { void chrome.runtime.lastError; });
  } catch (e) {
    toast("Impossible d'ouvrir la page : recharge YouTube Music (F5).", null, 8000);
  }
}

// Toutes les cartes de réglages, fabriquées en une fois : l'onglet Animateurs et l'onglet Réglages y piochent.
function settingsParts() {
  const hostName = (settings.hostName || 'Alex').trim() || 'Alex';
  const coName = (settings.cohostName || 'Sam').trim() || 'Sam';
  const engine = settings.voiceEngine === 'gemini' ? 'gemini' : 'systeme';
  const GENDERS = [['femme', 'Une femme'], ['homme', 'Un homme']];
  const textField = (id, label, value, placeholder, onSave) => h('div', { class: 'section', style: { gap: '6px' } },
    h('label', { class: 'label', for: id }, label),
    h('input', { class: 'input', id, type: 'text', maxlength: '40', value: value || '', placeholder, onchange: (e) => onSave(e.target.value.trim()) }));
  const subhead = (text, note) => h('div', { class: 'subhead' }, h('span', null, text), note ? h('span', { class: 'muted' }, note) : null);
  // Curseur chiffré. o.text(v) : la valeur en clair ; o.note(v) : ce que ça donne à l'antenne ; o.set(v) : range le réglage.
  const doseRow = (id, label, value, o) => {
    const val = h('span', { class: 'label white dose' }, o.text(value));
    // 2.71.0 : o.hint, l'explication va dans l'infobulle (un long paragraphe sous le curseur, sinon).
    const note = o.note ? h('div', { class: o.hint ? 'muted tiphint' : 'muted' }, o.note(value)) : null;
    const tip = o.test ? 'Écouter un exemple' : '';
    return h('div', { class: 'section dosebox' },
      h('div', { class: 'row' }, h('label', { class: 'label', for: id }, label),
        h('span', { class: 'doseend' }, o.test ? h('button', { class: 'btn small', type: 'button', title: tip, 'aria-label': tip, onclick: () => demoAnnouncement(o.test) }, 'Tester') : null, val)),
      h('input', {
        type: 'range', id, min: String(o.min || 0), max: String(o.max), step: String(o.step || 5), value: String(value),
        oninput: (e) => { const v = Number(e.target.value); o.set(v); val.textContent = tr(o.text(v)); if (note) note.textContent = tr(o.note(v)); },
        onchange: () => { saveSettings(); render(); }
      }),
      o.ends ? h('div', { class: 'scale' }, h('span', null, o.ends[0]), h('span', null, o.ends[1])) : null,
      note);
  };
  const pctText = (v) => (v > 0 ? v + ' %' : 'Jamais');

  // ---------------------------------------------------------- Clés API
  const keyBlock = (o) => {
    // Les clés se tapent dans une page de l'extension (chrome-extension://…), jamais dans la page
    // YouTube Music : ses scripts ne peuvent pas les lire ni capter la saisie ou le collage.
    const entry = h('div', { class: 'row' }, h('button', { class: 'btn small', type: 'button', onclick: () => openExtPage('keys', o.storeKey) },
      o.has ? 'Changer la clé…' : 'Saisir la clé…'), h('span', { class: 'muted' }, 'dans une page sécurisée de l’extension'));
    return h('div', { class: 'keyblock' },
      h('div', { class: 'row' }, h('span', { class: 'label white' }, o.title), pill(o.has ? 'Clé enregistrée' : 'Aucune clé')),
      // 2.77.2 : refusée, sans crédit, ou vérifiée (Claude, Gemini gratuite et payante).
      o.has ? keyHealthLine(o.storeKey) : null,
      h('div', { class: 'muted tiphint' }, o.use),
      entry,
      o.extra || o.has ? h('div', { class: 'btns' },
        o.extra || null,
        o.has ? h('button', {
          class: 'btn small', type: 'button',
          onclick: () => { try { chrome.storage.local.remove(o.storeKey); } catch (e) { /* ignore */ } o.removed(); render(); }
        }, 'Supprimer la clé') : null) : null,
      o.has ? null : h('div', { class: 'muted tiphint' }, o.help),
      o.after || null);
  };
  const keyParts = [
    h('h2', { class: 'label white' }, 'Clés API'),
    h('div', { class: 'muted tiphint' }, "Toutes facultatives : sans clé, Mood DJ marche avec son catalogue, des phrases toutes faites et la voix de l'ordinateur."),
    keyBlock({
      id: 'mdj-key', title: 'Claude (Anthropic)', storeKey: 'apiKey', has: hasClaude, placeholder: 'Colle ta clé Claude ici',
      use: 'Écrit les annonces, compose les sélections décrites en toutes lettres et classe tes titres.',
      help: 'Clé à créer dans la console Anthropic, rubrique API Keys.',
      removed: () => { hasClaude = false; syncTextKey(); toast('Clé Claude supprimée.'); },
      extra: h('button', {
        class: 'btn small', type: 'button', disabled: !hasClaude,
        onclick: () => {
          toast('Test de la connexion…', null, 3000);
          claude('test', {}).then((r) => toast('Connexion à Claude réussie' + (r && r.model ? ' (' + r.model + ')' : '') + '.'))
            .catch((e) => toast(e.message, null, 9000));
        }
      }, 'Tester'),
      after: h('div', { class: 'section', style: { gap: '6px' } },
        h('label', { class: 'label', for: 'mdj-model' }, 'Modèle Claude'),
        h('select', { class: 'select', id: 'mdj-model', onchange: (e) => { settings.model = e.target.value; saveSettings(); } },
          C.MODELS.map((m) => h('option', { value: m[0], selected: settings.model === m[0] }, m[1]))))
    }),
    keyBlock({
      id: 'mdj-gemini', title: 'Gemini (Google) · clé gratuite', storeKey: 'geminiKey', has: hasGemini1, placeholder: 'Colle ta clé Google AI Studio ici',
      use: 'Les voix Gemini des animateurs et le duo à deux voix, à choisir dans l’onglet Animateurs › Leur voix et leur ton (la voix de l’ordinateur reste au micro tant que tu ne les choisis pas : chaque voix Gemini compte une requête). Utilisée en premier.',
      help: 'Crée une clé sur aistudio.google.com (bouton « Get API key »), dans un projet sans facturation, puis colle-la ici.',
      removed: () => { hasGemini1 = false; hasGemini = hasGemini2; syncTextKey(); toast('Clé Gemini supprimée.'); },
      extra: testGeminiKeyBtn('geminiKey', hasGemini1)
    }),
    keyBlock({
      id: 'mdj-gemini2', title: 'Gemini (Google) · clé payante, en relais', storeKey: 'geminiKey2', has: hasGemini2, placeholder: 'Colle ta clé Gemini payante ici (facultatif)',
      use: "Prend le relais seulement quand la clé gratuite atteint sa limite (par minute ou du jour). Chaque voix passée par elle est facturée par Google : sur tes crédits, puis sur ta carte.",
      help: "Une clé créée dans un projet Google Cloud lié à un compte de facturation (marquée « Paid » dans AI Studio). Pense à fixer une alerte de budget dans la console Google Cloud.",
      removed: () => { hasGemini2 = false; hasGemini = hasGemini1; syncTextKey(); toast('Clé Gemini payante supprimée.'); },
      extra: testGeminiKeyBtn('geminiKey2', hasGemini2)
    }),
    h('div', { class: 'muted tiphint' }, "Chaque clé reste dans ce navigateur et n'est envoyée qu'à son service (Anthropic, Google, Last.fm, Discogs ou Setlist.fm)." +
      ' Elles n\'apparaissent jamais dans le journal technique, ni dans la sauvegarde.')];
  // Sources d'anecdotes à clé : facultatives, elles complètent MusicBrainz, Wikidata, Deezer et Wikipédia.
  const testSource = (which, has, name) => h('button', {
    class: 'btn small', type: 'button', disabled: !has,
    onclick: () => {
      toast('Test de la connexion à ' + name + '…', null, 3000);
      claude('testsource', { which }).then((r) => {
        // 2.55 : Last.fm répond de nouveau : sa pause est levée.
        if (which === 'lastfm' && r && r.ok && lastfmPause.until) { lastfmPause = { until: 0 }; store({ lastfmPause }); render(); }
        toast(r && r.ok ? 'Connexion à ' + name + ' réussie.' : name + ' ne répond pas comme prévu.');
      }).catch((e) => { if (which === 'lastfm') { noteLastfmError(e); render(); } toast(name + ' : ' + e.message, null, 9000); });
    }
  }, 'Tester');
  const srcBlocks = [
    keyBlock({
      id: 'mdj-lastfm', title: 'Last.fm · clé gratuite', storeKey: 'lastfmKey', has: hasLastfm, placeholder: 'Colle ta clé API Last.fm ici',
      use: "Pour les animateurs : l'audience et les tags des titres, la bio des artistes. Pour « Mix de ce titre » : les artistes proches selon les auditeurs.",
      help: "Connecte-toi sur last.fm, puis crée une clé sur last.fm/api/account/create (un nom d'application suffit, le reste peut rester vide). Colle la « API key », pas le « Shared secret ».",
      removed: () => { hasLastfm = false; toast('Clé Last.fm supprimée.'); },
      extra: testSource('lastfm', hasLastfm, 'Last.fm'),
      // 2.55 : la clé refusée sans abonnement Pro reste visible, avec ce qu'en fait Mood DJ.
      after: hasLastfm && !lastfmOn() ? h('div', { class: 'muted warn' }, (lastfmPause.pro ? 'Last.fm refuse cette clé sans abonnement Pro : Mood DJ ne la sollicite plus, jusqu’à ce que tu en mettes une autre (ou que « Tester » la trouve bonne). Les animateurs ont leurs autres sources.' : 'Last.fm refuse cette clé sans abonnement Pro : Mood DJ ne la sollicite plus pendant 24 heures. Les animateurs ont leurs autres sources.')) : null
    }),
    keyBlock({
      id: 'mdj-discogs', title: 'Discogs · jeton gratuit', storeKey: 'discogsToken', has: hasDiscogs, placeholder: 'Colle ton jeton Discogs ici',
      use: "Pour les animateurs : l'édition d'origine (label, pays, format), les styles précis et les crédits détaillés (producteurs, musiciens, ingénieurs du son).",
      help: 'Connecte-toi sur discogs.com, puis dans Paramètres › Développeurs, clique sur « Générer un nouveau jeton » et colle-le ici.',
      removed: () => { hasDiscogs = false; toast('Jeton Discogs supprimé.'); },
      extra: testSource('discogs', hasDiscogs, 'Discogs')
    }),
    keyBlock({
      id: 'mdj-setlist', title: 'Setlist.fm · clé gratuite', storeKey: 'setlistfmKey', has: hasSetlist, placeholder: 'Colle ta clé API Setlist.fm ici',
      use: "Pour les animateurs : le dernier concert de l'artiste et la place du morceau sur scène (joué à tous les concerts, en ouverture, en rappel… ou jamais).",
      help: 'Crée un compte sur setlist.fm, puis demande une clé sur setlist.fm/settings/api (usage non commercial). Elle arrive en général tout de suite.',
      removed: () => { hasSetlist = false; toast('Clé Setlist.fm supprimée.'); },
      extra: testSource('setlistfm', hasSetlist, 'Setlist.fm')
    }),
    // 2.64.0 : les paroles des chansons, lues sur YouTube Music pour les animateurs. Éteint d'office (choix de Luc : une
    // clé gratuite s'épuiserait avant d'avoir pu essayer l'extension).
    h('div', { class: 'section', style: { gap: '8px' } },
      switchRow('Paroles des chansons', "Quand YouTube Music a les paroles du titre, les animateurs les lisent pour savoir de quoi parle la chanson : intros, désannonces, commentaires plus justes. Ils ne les citent jamais à l'antenne : Mood DJ vérifie, et fait réécrire une intervention qui en recopierait. Éteint d'office, car chaque annonce coûte plus cher à l'IA (le début des paroles, environ 1 800 signes par titre) : une clé gratuite s'épuise bien plus vite. Une fois allumé, il le reste. Pas d'autre clé à créer.",
        settings.lyrics === true, (v) => { settings.lyrics = v; saveSettings(); render(); }),
      // 2.64.1 : la mise en garde sur le coût est dans l'infobulle, plus en orange sous l'interrupteur (choix de Luc).
      h('div', { class: 'btns' }, h('button', {
        class: 'btn small', type: 'button', disabled: !ps.videoId,
        title: 'Cherche les paroles du titre qui passe, sans rien envoyer à l’IA',
        onclick: async () => {
          const np = nowPlaying();
          toast('Recherche des paroles du titre en cours…', null, 3000);
          try {
            const r = await call('lyrics', np.videoId);
            toast(r && r.text ? rawText(inLang('Paroles trouvées pour « ' + np.title + ' » (' + r.text.length + ' signes' + (r.source ? ', source : ' + r.source : '') + ').',
              'Lyrics found for “' + np.title + '” (' + r.text.length + ' characters' + (r.source ? ', source: ' + r.source : '') + ').'))
              : rawText(inLang('Pas de paroles sur YouTube Music pour « ' + np.title + ' ».', 'No lyrics on YouTube Music for “' + np.title + '”.')), null, 6000);
          } catch (e) {
            toast(rawText(tr('Paroles : ') + tr(e.message)), null, 8000);
          }
        }
      }, 'Tester sur le titre en cours'))),
    // 2.43 : les prochaines dates passent par la recherche Google de Gemini (Ticketmaster est retiré). Pas de clé
    // à créer : celle de Gemini sert. Éteint d'office, car Google peut facturer ces recherches.
    h('div', { class: 'section', style: { gap: '8px' } },
      switchRow('Prochains concerts', "Un court flash concert quand l'artiste qui passe a des dates annoncées (au plus une fois tous les 3 jours par artiste), et « près de chez toi » si c'est dans ta ville de la météo.",
        settings.concerts === true, (v) => { settings.concerts = v; saveSettings(); render(); }),
      !hasGemini ? needKey('Il faut une clé Gemini : les dates viennent d’une recherche Google faite par Gemini.') : null,
      h('div', { class: 'muted tiphint' }, 'Les dates viennent d’une recherche Google faite par Gemini, avec ta clé Gemini : aucune autre clé à créer. Google peut facturer ces recherches, à ses tarifs ; Mood DJ en lance douze par jour au plus et garde chaque réponse cinq jours. Les animateurs présentent ces dates comme annoncées, et donnent le mois plutôt que le jour pour une longue série dans la même salle.'),
      h('div', { class: 'btns' }, testSource('concerts', hasGemini && settings.concerts === true, 'la recherche de concerts')),
      h('label', { class: 'label', for: 'mdj-concertcountry' }, 'Concerts annoncés'),
      h('select', { class: 'select', id: 'mdj-concertcountry', onchange: (e) => { settings.concertCountry = e.target.value; saveSettings(); } },
        [['FR', 'En France'], ['BE', 'En Belgique'], ['CH', 'En Suisse'], ['CA', 'Au Canada'], ['LU', 'Au Luxembourg'], ['all', 'Partout dans le monde']]
          .map((o) => h('option', { value: o[0], selected: (settings.concertCountry || 'FR') === o[0] }, o[1]))))
  ];
  // Qui écrit les textes (annonces, sélections décrites, classement des titres).
  const engineNow = settings.textEngine === 'gemini' ? 'gemini' : 'claude';
  const engineNote = !hasClaude && !hasGemini ? 'Aucune clé : les animateurs piochent dans des phrases toutes faites.'
    : engineNow === 'claude' && !hasClaude ? 'Pas de clé Claude : Gemini écrit les textes.'
      : engineNow === 'gemini' && !hasGemini ? 'Pas de clé Gemini : Claude écrit les textes.'
        : (engineNow === 'claude' ? 'Claude écrit les textes' : 'Gemini écrit les textes') + ((engineNow === 'claude' ? hasGemini : hasClaude) ? ', et ' + (engineNow === 'claude' ? 'Gemini' : 'Claude') + ' prend le relais en cas de panne, de limite atteinte ou de crédit épuisé.' : '.');
  const textCard = h('div', { class: 'card' },
    h('h2', { class: 'label white' }, 'Qui écrit les textes ?'),
    h('div', { class: 'muted tiphint' }, 'Annonces, interludes, invités, sélections décrites en toutes lettres, classement de tes titres.'),
    seg([['claude', 'Claude'], ['gemini', 'Gemini']], engineNow, (id) => { settings.textEngine = id; saveSettings(); render(); }, 'Moteur des textes'),
    h('div', { class: 'muted tiphint' }, engineNote),
    engineNow === 'gemini' ? h('div', { class: 'section', style: { gap: '6px' } },
      h('label', { class: 'label', for: 'mdj-gtextmodel' }, 'Modèle Gemini pour les textes'),
      h('select', { class: 'select', id: 'mdj-gtextmodel', onchange: (e) => { settings.geminiTextModel = e.target.value; saveSettings(); } },
        [['gemini-3.8-flash', 'Gemini 3.8 Flash · rapide, conseillé'], ['gemini-4-argon', 'Gemini 4 Argon · plus récent, plus cher']]
          .map((o) => h('option', { value: o[0], selected: (settings.geminiTextModel || 'gemini-3.8-flash') === o[0] }, o[1]))),
      h('div', { class: 'muted tiphint' }, 'Utilise tes clés Gemini (la gratuite, puis la payante en relais). Si Google renomme le modèle, Mood DJ prend tout seul le Flash le plus récent.'),
      h('div', { class: 'btns' }, h('button', {
        class: 'btn small', type: 'button', disabled: !hasGemini,
        onclick: () => {
          toast('Test de Gemini pour les textes…', null, 3000);
          claude('testgeminitext', {}).then((r) => toast('Gemini répond' + (r && r.model ? ' (' + r.model + (r.cle ? ', clé ' + r.cle : '') + ')' : '') + '.'))
            .catch((e) => toast(e.message, null, 9000));
        }
      }, 'Tester'))) : null);
  const POWER_NOTES = {
    // 2.66.0 : Économe est le réglage de départ, une démonstration bridée exprès (Luc) : l'infobulle le dit.
    eco: 'Le réglage de départ : une démonstration, volontairement bridée pour ménager une clé gratuite. Textes courts, écrits par le modèle le plus léger (Claude Haiku 5.5 ou Gemini 3.8 Flash), duo à trois répliques au plus, sans mémoire des animateurs. Le moins cher. Avec une clé payante, passe en Normale ou en Pleine puissance pour la version complète.',
    normal: 'Le modèle choisi plus haut écrit les textes. Les animateurs ont leur personnalité et se souviennent de ce qu’ils racontent d’une émission à l’autre.',
    max: 'Le modèle le plus puissant (Claude Opus 5.5 ou Gemini 4 Argon) écrit des dialogues plus longs et plus travaillés, sauf par-dessus les intros. Plus vivant, mais plus cher (avec Claude, environ deux fois le prix de Sonnet) et un peu plus lent : l’annonce est préparée à l’avance.'
  };
  // Consommation du jour : coût estimé de Claude, et nombre d'appels Gemini par clé.
  const usageLine = () => {
    const today = new Date();
    const day = today.getFullYear() + '-' + (today.getMonth() + 1) + '-' + today.getDate();
    const u = aiUsage && aiUsage.day === day ? aiUsage : { claudeUsd: 0, claudeCalls: 0, geminiFree: 0, geminiPaid: 0 };
    const usd = (u.claudeUsd || 0).toFixed(2);
    return h('div', { class: 'section', style: { gap: '4px' } },
      h('div', { class: 'label' }, 'Consommation du jour (estimation)'),
      h('div', { class: 'muted' }, 'Claude', ' : ≈ ' + (uiIsEnglish() ? usd : usd.replace('.', ',')) + ' $ · ' + (u.claudeCalls || 0) + ' ', (u.claudeCalls || 0) > 1 ? 'appels' : 'appel'),
      h('div', { class: 'muted' }, 'Gemini', ' : ' + (u.geminiFree || 0) + ' ', 'avec la clé gratuite', ' · ' + (u.geminiPaid || 0) + ' ', 'avec la clé payante'),
      settings.concerts === true ? h('div', { class: 'muted' }, 'Recherches de concerts', ' : ' + (u.concerts || 0) + ' / 12') : null,
      h('div', { class: 'muted tiphint' }, 'D’après les tarifs publics de Claude. Les appels Gemini avec la clé payante sont facturés par Google, à ses tarifs.'));
  };
  const CAP_AUTO = { eco: 'Automatique : 40 textes et 60 voix par heure', normal: 'Automatique : 150 textes et 150 voix par heure', max: 'Automatique : 300 textes et 300 voix par heure' };
  const powerCard = h('div', { class: 'card' },
    h('h2', { class: 'label white' }, 'Puissance de l’IA'),
    h('div', { class: 'muted tiphint' }, 'Pour les textes des animateurs : annonces, interludes, invités, bilans.'),
    seg([['eco', 'Économe'], ['normal', 'Normale'], ['max', 'Pleine puissance']], aiPower(), (id) => { settings.aiPower = id; saveSettings(); render(); }, 'Puissance de l’IA'),
    h('div', { class: 'muted tiphint' }, POWER_NOTES[aiPower()]),
    h('label', { class: 'label', for: 'mdj-aicap' }, 'Plafond d’appels par heure'),
    h('select', { class: 'select', id: 'mdj-aicap', onchange: (e) => { settings.aiCap = e.target.value; saveSettings(); render(); } },
      [['auto', CAP_AUTO[aiPower()]], ['20', '20 par heure'], ['40', '40 par heure'], ['80', '80 par heure'], ['150', '150 par heure'], ['300', '300 par heure']]
        .map((o) => h('option', { value: o[0], selected: String(settings.aiCap || 'auto') === o[0] }, o[1]))),
    h('div', { class: 'muted tiphint' }, 'Compté à part pour les textes et pour les voix Gemini. Au-delà, Mood DJ n’appelle plus l’IA jusqu’à l’heure suivante et les animateurs passent aux phrases toutes faites. Ce plafond ne remplace pas une limite de dépenses fixée dans la console du service.'),
    usageLine());
  const srcIntro = h('div', { class: 'muted tiphint' }, "Sources d'anecdotes en plus, facultatives : sans elles, les animateurs puisent déjà dans MusicBrainz, Wikidata, Deezer et Wikipédia.");
  // 2.71.0 : les paroles et les concerts passent dans Émission › De quoi ils parlent (voir whatCard).
  const srcKeys = srcBlocks.slice(0, 3);
  // 2.71.0 (maquette validée par Luc) : en Essentiel, « Pour commencer : une clé Gemini gratuite », en trois étapes ;
  // les clés payantes pour tout débrider ; la puissance ; le reste replié (« Clés facultatives »).
  const keysEssentiel = () => [
    levelBar(),
    hasGemini1 ? card(keyParts[3]) : h('div', { class: 'card keystart' },
      h('div', { class: 'row' }, h('h2', { class: 'label white' }, 'Pour commencer : une clé Gemini gratuite'), pill('Aucune clé')),
      h('div', { class: 'muted' }, 'C’est la seule dont tu as besoin pour essayer : l’IA choisit les titres et les animateurs écrivent leurs annonces. Mood DJ la ménage : c’est une démonstration.'),
      h('ol', { class: 'keysteps' },
        h('li', null, h('span', { class: 'knum', 'aria-hidden': 'true' }, rawText('1')), h('span', { class: 'ktext' }, 'Ouvre Google AI Studio'),
          h('a', { class: 'btn small', href: 'https://aistudio.google.com/apikey', target: '_blank', rel: 'noopener' }, 'Ouvrir')),
        h('li', null, h('span', { class: 'knum', 'aria-hidden': 'true' }, rawText('2')), h('span', { class: 'ktext' }, 'Crée une clé API (« Create API key »), dans un projet sans facturation, et copie-la')),
        h('li', null, h('span', { class: 'knum', 'aria-hidden': 'true' }, rawText('3')), h('span', { class: 'ktext' }, 'Colle-la dans la page sécurisée de l’extension'),
          h('button', { class: 'btn small primary', type: 'button', onclick: () => openExtPage('keys', 'geminiKey') }, 'Saisir la clé…'))),
      h('div', { class: 'muted tiphint' }, "La clé reste dans ce navigateur et n'est envoyée qu'à Google. Elle n'apparaît jamais dans le journal technique, ni dans la sauvegarde.")),
    card(h('h2', { class: 'label white' }, 'Pour tout débrider (payant)'),
      h('div', { class: 'muted' }, 'Une clé payante lève les limites de la démonstration : puissance Normale ou Pleine, animateurs avec mémoire, passage éclair des personnages.'),
      keyParts[2], keyParts[4]),
    powerCard,
    foldCard('keys-more', 'Clés facultatives', 'Qui écrit les textes, sources d’anecdotes (Last.fm, Discogs, Setlist.fm)', () => [
      textCard, card(h('h2', { class: 'label white' }, "Sources d'anecdotes"), srcIntro, srcKeys), keyParts[5]])];
  const keysView = essentiel() ? keysEssentiel() : isFull()
    ? [levelBar(), keyParts[1], cols(card(keyParts[2]), card(keyParts[3]), card(keyParts[4])), cols(textCard, powerCard),
      h('h3', { class: 'label white' }, "Sources d'anecdotes"), srcIntro, cols(card(srcKeys[0]), card(srcKeys[1]), card(srcKeys[2])), keyParts[5]]
    : [levelBar(), card(keyParts), textCard, powerCard, card(h('h2', { class: 'label white' }, "Sources d'anecdotes"), srcIntro, srcKeys)];

  // ------------------------------------------------------------- Langue de la radio, apparence
  const radioLangCard = h('div', { class: 'card' },
    h('h2', { class: 'label white' }, 'Langue de la radio'),
    h('select', { class: 'select', id: 'mdj-radiolang', 'aria-label': 'Langue de la radio', onchange: (e) => { settings.radioLang = e.target.value; saveSettings(); render(); } },
      // Le nom d'une langue s'écrit dans cette langue, jamais traduit.
      RADIO_LANG_LIST.map((o) => h('option', { value: o[0], selected: radioLang() === o[0] }, rawText(o[1])))),
    h('div', { class: 'muted tiphint' }, radioLang() === 'fr'
      ? 'Les animateurs parlent français.'
      : 'Les animateurs parlent la langue choisie : l’IA écrit directement dans cette langue, et les voix Gemini la parlent. Sans IA pour les textes (clé Claude ou Gemini), les animateurs utilisent des phrases toutes faites, en anglais pour toute autre langue que le français. Avec la voix de l’ordinateur, il faut une voix de cette langue installée sur l’ordinateur.'));

  // 2.44 : thème clair ou sombre, aux couleurs de YouTube. « Automatique » suit le réglage de l'ordinateur.
  const uiCard = h('div', { class: 'card' },
    h('h2', { class: 'label white' }, 'Apparence'),
    h('div', { class: 'label' }, 'Thème'),
    seg([['auto', 'Automatique'], ['clair', 'Clair'], ['sombre', 'Sombre']], themeSetting(), (id) => { settings.theme = id; saveSettings(); applyTheme(); render(); }, 'Thème'),
    h('div', { class: 'muted tiphint' }, themeSetting() === 'auto' ? 'Suit le thème clair ou sombre de ton ordinateur.' : themeSetting() === 'clair' ? 'Fond clair, texte sombre.' : 'Fond sombre, texte clair.'),
    h('label', { class: 'label', for: 'mdj-uilang' }, 'Langue de l’interface'),
    h('select', { class: 'select', id: 'mdj-uilang', onchange: (e) => { settings.uiLang = e.target.value; saveSettings(); i18nCache.clear(); render(); } },
      [['auto', 'Automatique (langue de Chrome)'], ['fr', 'Français'], ['en', 'English']].map((o) => h('option', { value: o[0], selected: (settings.uiLang || 'auto') === o[0] }, o[0] === 'auto' ? o[1] : rawText(o[1])))));

  // --------------------------------------------------------------- Voix
  const missing = engine === 'gemini' && !hasGemini ? 'Gemini' : '';
  // 2.71.0 (maquette validée par Luc) : « Leur voix et leur ton » réunit la voix (cette carte), le ton et le son de la
  // voix (ajoutés plus bas, avec l'habillage). En Essentiel, le modèle Gemini, les bruitages, le chant et la distance
  // au micro passent dans « Plus de réglages » (voiceMore).
  const voiceMore = [];
  const voiceCard = h('div', { class: 'card' },
    h('h2', { class: 'label white' }, 'Leur voix et leur ton'),
    subhead('La voix'),
    h('div', { class: 'muted tiphint' }, 'Qui fait parler les animateurs ?'),
    seg([['systeme', 'Ordinateur'], ['gemini', 'Gemini']], engine, (id) => { settings.voiceEngine = id; settings.voiceChosen = true; saveSettings(); render(); }, 'Moteur de voix'),
    h('div', { class: 'muted tiphint' }, engine === 'gemini'
      ? 'Voix naturelles de Google, avec le duo à deux voix. Le ton suit le style de chaque animateur, avec de petits rires ou des pauses quand l’IA écrit les annonces. Chaque intervention compte une requête de plus sur ta clé Gemini : avec une clé gratuite, la limite du jour arrive bien plus vite.'
      : "Les voix installées sur ton ordinateur : gratuites et immédiates, mais plus robotiques. Pas de duo. C'est la voix de départ, pour ménager une clé gratuite : les voix Gemini font la version complète."),
    missing ? needKey('Les voix Gemini demandent une clé Gemini. En attendant, c’est la voix de l’ordinateur qui parle.', { label: 'Ajouter une clé', fn: goKeys }) : null);
  if (engine === 'gemini') {
    const gemItems = [
      h('label', { class: 'label', for: 'mdj-gmodel' }, 'Modèle Gemini'),
      h('select', { class: 'select', id: 'mdj-gmodel', onchange: (e) => { settings.geminiModel = e.target.value; saveSettings(); } },
        h('option', { value: 'gemini-3.8-flash-tts', selected: settings.geminiModel !== 'gemini-3.8-flash-lite-tts' }, 'Gemini 3.8 Flash TTS · meilleure qualité'),
        h('option', { value: 'gemini-3.8-flash-lite-tts', selected: settings.geminiModel === 'gemini-3.8-flash-lite-tts' }, 'Gemini 3.8 Flash-Lite TTS · plus économique')),
      h('div', { class: 'muted tiphint' }, "Dans l'offre gratuite, Google peut utiliser le texte des annonces pour améliorer ses produits. Si Gemini ne répond pas, ou si tes crédits du mois sont épuisés, la voix de l'ordinateur prend le relais : la radio ne devient jamais muette."),
      // 2.69.2 : la bascule automatique sur Flash-Lite TTS. 2.69.3 : les dialogues avec Flash TTS.
      h('div', { class: 'muted tiphint' }, 'Si Flash TTS est surchargé, Mood DJ le réessaie quelques secondes plus tard ; s’il ne revient pas à temps, Flash-Lite TTS le remplace pour cette intervention. S’il ne répond plus du tout, Flash-Lite TTS le remplace trente minutes. Le choix fait ici ne change pas. Les dialogues passent toujours par Flash TTS, plus cher : Flash-Lite TTS y mélange parfois les voix des animateurs. Sans Flash TTS, Flash-Lite les dit réplique par réplique, une voix à la fois.')];
    if (essentiel()) voiceMore.push(subhead('Le modèle Gemini'), gemItems);
    else append(voiceCard, gemItems);
  } else {
    voiceCard.appendChild(h('div', { class: 'muted tiphint' }, "La voix de Claude n'est pas disponible pour les extensions. Pour une voix vraiment humaine, choisis Gemini."));
  }

  // ---------------------------------------------------------- Animateurs
  const hg = hostGenderUi();
  const gv = engine === 'gemini' ? geminiVoices() : null;
  // 2.68 : la hauteur de chaque voix est dite (« assez grave »). closeTo (menu d'un personnage) : le prénom de
  // l'animateur avec qui une voix se confond ; elle n'est pas proposée, et une voix déjà choisie qui se confond
  // repasse en Automatique.
  const geminiSelect = (id, current, auto, gender, onPick, closeTo) => {
    const near = (name) => (closeTo ? closeTo(name) : '');
    const cur = current && !near(current) ? current : '';
    return h('select', { class: 'select', id, onchange: (e) => onPick(e.target.value) },
      h('option', { value: '', selected: !cur }, rawText(tr('Automatique (') + auto + ')')),
      GEMINI_VOICES.filter((v) => v[1] === gender).map((v) => {
        const who = near(v[0]);
        return h('option', { value: v[0], selected: cur === v[0], disabled: !!who },
          rawText(v[0] + ' · ' + geminiTrait(v[2]) + ', ' + pitchLabel(v[3]) + (who ? inLang(' · proche de ', ' · close to ') + who : '')));
      }));
  };
  // 2.77.7 (maquette validée par Luc) : l'accent d'une voix, sous son menu. La liste suit la langue de la radio ; une langue
  // qui n'a qu'un accent n'a pas de menu.
  const accentSelect = (id, label, current, onPick) => (engine === 'gemini' && accentList().length > 1 ? [
    h('label', { class: 'label', for: id }, label),
    h('select', { class: 'select', id, onchange: (e) => onPick(e.target.value) },
      accentList().map((x, i) => h('option', { value: i ? x : '', selected: (accentPicked(current) || langAccent()) === x }, rawText(tr(ACCENTS[x][2]) + (i ? '' : tr(' (au départ)')))))),
    h('div', { class: 'muted tiphint' }, 'L’accent est demandé à la voix Gemini, et l’IA écrit avec les mots de ce pays. Google n’a pas de vrai réglage d’accent : écoute le résultat avec le bouton d’essai de la voix. Les spécialistes invités prennent l’accent des animateurs quand ils ont le même, sinon celui de départ.')] : null);
  let hostVoice;
  if (engine === 'gemini') {
    hostVoice = h('div', { class: 'voicepick' },
      geminiSelect('mdj-gvoice', settings.geminiVoice, gv.a, hg, (v) => { settings.geminiVoice = v; saveSettings(); render(); }),
      hasGemini ? h('button', { class: 'btn small', type: 'button', id: 'mdj-test-a', onclick: () => testGeminiVoice('A') }, 'Tester') : null);
  } else {
    const fr = frenchVoices();
    const others = voices().filter((v) => !/^fr/i.test(v.lang));
    const gLabel = (v) => { const g = voiceGender(v); return g ? ' · ' + inLang(g, g === 'femme' ? 'female' : 'male') : ''; };
    const missingGender = !fr.some((v) => voiceGender(v) === hg);
    hostVoice = [
      h('select', { class: 'select', id: 'mdj-voice', onchange: (e) => { settings.voiceURI = e.target.value; saveSettings(); } },
        h('option', { value: '', selected: !settings.voiceURI }, 'Automatique (une voix ' + (hg === 'femme' ? 'de femme' : "d'homme") + ')'),
        fr.map((v) => h('option', { value: v.voiceURI, selected: settings.voiceURI === v.voiceURI }, rawText(v.name + gLabel(v)))),
        others.length ? h('optgroup', { label: 'Autres langues' }, others.map((v) => h('option', { value: v.voiceURI, selected: settings.voiceURI === v.voiceURI }, rawText(v.name + ' (' + v.lang + ')')))) : null),
      missingGender && fr.length ? h('div', { class: 'muted' }, 'Aucune voix française ' + inLang(hg === 'homme' ? 'masculine' : 'féminine', hg === 'homme' ? 'male' : 'female') +
        " n'est installée sur cet ordinateur. Sous Windows : Paramètres › Heure et langue › Voix. Sur Mac : Réglages › Accessibilité › Contenu énoncé › Voix du système.") : null];
  }
  const duoPossible = engine === 'gemini';
  const cg = settings.duo ? cohostGenderUi() : 'femme';
  // Personnalité (fiche modifiable) et souvenirs gardés, pour l'animateur A ou B.
  const personaBlock = (who) => {
    if (!hasKey) return null;
    ensurePersonas();
    const key = who === 'A' ? 'hostPersona' : 'cohostPersona';
    const id = who === 'A' ? 'mdj-persona-a' : 'mdj-persona-b';
    const n = (hostMemory[who] || []).length;
    return h('div', { class: 'section', style: { gap: '6px' } },
      h('label', { class: 'label', for: id }, 'Personnalité'),
      h('textarea', {
        class: 'input', id, rows: '4', maxlength: '2500', spellcheck: 'true', value: settings[key] || '',
        style: { height: 'auto', minHeight: '104px', padding: '8px 10px', resize: 'vertical', fontFamily: 'inherit', lineHeight: '1.4' },
        onchange: (e) => { settings[key] = e.target.value.trim(); saveSettings(); }
      }),
      h('div', { class: 'muted tiphint' }, 'Ses goûts, une manie, un bout de sa vie : l’IA s’en sert par petites touches. Tu peux la réécrire à ta façon.'),
      h('div', { class: 'btns' },
        h('button', {
          class: 'btn small', type: 'button',
          onclick: () => { settings[key] = makePersona(who === 'A' ? 0 : 1, null, settings[who === 'A' ? 'cohostPersona' : 'hostPersona']); hostMemory[who] = []; saveMemory(); saveSettings(); render(); }
        }, 'Nouvelle personnalité'),
        h('button', {
          class: 'btn small', type: 'button', disabled: !n,
          onclick: () => { hostMemory[who] = []; saveMemory(); toast('Souvenirs oubliés.'); render(); }
        }, 'Oublier ses souvenirs'),
        // 2.36 : ce que l'animateur a raconté de lui à l'antenne, à relire et à oublier un par un.
        n ? h('button', {
          class: 'btn small', type: 'button', 'aria-expanded': memOpen[who] ? 'true' : 'false',
          onclick: () => { memOpen[who] = !memOpen[who]; render(); }
        }, memOpen[who] ? 'Masquer ses souvenirs' : 'Voir ses souvenirs', ' (' + n + ')') : null),
      n && memOpen[who] ? h('div', { class: 'section', style: { gap: '6px' } },
        h('div', { class: 'muted tiphint' }, 'Ce qu’il ou elle a raconté de sa vie à l’antenne, du plus récent au plus ancien. L’IA s’en souvient d’une émission à l’autre, pour ne pas se contredire.'),
        h('div', { style: { display: 'flex', flexDirection: 'column', gap: '6px', maxHeight: '260px', overflowY: 'auto', paddingRight: '4px' } },
          (hostMemory[who] || []).slice().reverse().map((m) => h('div', { style: { display: 'flex', gap: '8px', alignItems: 'center' } },
            // Le souvenir est affiché tel quel, sans passer par la traduction de l'interface.
            h('span', { class: 'muted', style: { flex: '1', minWidth: '0' } }, document.createTextNode(m.t)),
            h('button', {
              class: 'btn small', type: 'button', title: 'Oublier ce souvenir', 'aria-label': 'Oublier ce souvenir', style: { flex: 'none', height: '26px', minWidth: '26px', padding: '0 8px' },
              onclick: () => { hostMemory[who] = (hostMemory[who] || []).filter((x) => x !== m); saveMemory(); render(); }
            }, '×'))))) : null,
      h('label', { class: 'label', for: id + '-story' }, 'Son histoire'),
      h('textarea', {
        class: 'input', id: id + '-story', rows: '3', maxlength: '2000', spellcheck: 'true', value: settings[SLOT[who].story] || '',
        placeholder: 'Son passé, son parcours, ce qu’il ou elle garde pour soi…',
        style: { height: 'auto', minHeight: '80px', padding: '8px 10px', resize: 'vertical', fontFamily: 'inherit', lineHeight: '1.4' },
        onchange: (e) => { settings[SLOT[who].story] = e.target.value.trim(); saveSettings(); }
      }),
      h('div', { class: 'muted tiphint' }, 'Facultatif : son lore personnel. L’IA y fait allusion rarement, et ne trahit jamais un secret.'),
      engine === 'gemini' ? h('div', { class: 'section', style: { gap: '6px' } },
        h('label', { class: 'label', for: id + '-voice' }, 'Direction de la voix (Gemini)'),
        h('input', {
          class: 'input', id: id + '-voice', type: 'text', maxlength: '200', value: settings[who === 'A' ? 'hostVoiceNote' : 'cohostVoiceNote'] || '',
          placeholder: 'ex. : débit posé, un temps avant la chute',
          onchange: (e) => { settings[who === 'A' ? 'hostVoiceNote' : 'cohostVoiceNote'] = e.target.value.trim(); saveSettings(); }
        })) : null,
      aiPower() === 'eco' ? h('div', { class: 'muted' }, 'En mode Économe, les souvenirs ne sont ni rappelés ni enregistrés.')
        : h('div', { class: 'muted' }, n ? 'Souvenirs gardés : ' + n : 'Pas encore de souvenir : ils se créent au fil des émissions.'),
      // Animateurs enregistrés un par un avant la 2.44 : toujours là, à reprendre à cette place. On enregistre
      // maintenant une équipe entière (carte « Équipe »).
      hostProfiles.length ? profilePicker('mdj-prof-' + who, 'Animateurs enregistrés', hostProfiles, [], (p) => loadHostProfile(who, p), deleteHostProfile, null) : null);
  };
  let loreCard = null;
  if (hasKey) {
    ensureLore();
    const nL = (hostMemory.L || []).length;
    loreCard = h('div', { class: 'card' },
      h('h2', { class: 'label white' }, 'L’univers de la station'),
      h('div', { class: 'muted tiphint' }, 'Le studio, des personnages qu’on n’entend jamais, une légende, l’histoire des animateurs et une intrigue en cours. Les animateurs y font allusion de temps en temps, comme des habitués.'),
      h('textarea', {
        class: 'input', id: 'mdj-lore', rows: '6', maxlength: '1500', spellcheck: 'true', value: settings.stationLore || '', 'aria-label': 'L’univers de la station',
        style: { height: 'auto', minHeight: '150px', padding: '8px 10px', resize: 'vertical', fontFamily: 'inherit', lineHeight: '1.4' },
        onchange: (e) => { settings.stationLore = e.target.value.trim(); saveSettings(); }
      }),
      h('div', { class: 'muted tiphint' }, 'Tu peux tout réécrire : c’est toi l’auteur de cet univers. {A} et {B} sont remplacés par les prénoms des animateurs.'),
      // 2.70.6 : le lieu d'où ils animent, où chaque invité est accueilli.
      h('label', { class: 'label', for: 'mdj-place' }, 'Le lieu'),
      h('textarea', {
        class: 'input', id: 'mdj-place', rows: '3', maxlength: '600', spellcheck: 'true', value: settings.stationPlace || '',
        placeholder: 'D’où ils animent : le studio, ce qu’on y trouve, comment on y reçoit…',
        style: { height: 'auto', minHeight: '80px', padding: '8px 10px', resize: 'vertical', fontFamily: 'inherit', lineHeight: '1.4' },
        onchange: (e) => { settings.stationPlace = e.target.value.trim(); saveSettings(); }
      }),
      h('div', { class: 'muted tiphint' }, 'Facultatif : le lieu d’où ils animent. À chaque arrivée d’un invité ou d’un personnage, ils l’y accueillent, chaque fois autrement : un café ou un thé, la meilleure place, un objet du lieu qui l’intrigue… Un ou deux détails suffisent à l’antenne.'),
      aiPower() === 'eco' ? h('div', { class: 'muted' }, 'En mode Économe, l’univers de la station n’est pas utilisé.')
        : doseRow('mdj-lore-dose', 'Allusions à l’univers', lorePct(), {
          max: LORE_MAX, text: pctText, set: (v) => { settings.loreLevel = v; },
          note: (v) => (!v ? 'Les animateurs n’en parlent jamais.'
            : 'Une allusion dans environ ' + v + ' % des pauses et des conversations, jamais deux fois de suite.' + (v >= LORE_OVER ? ' À ce niveau, aussi par-dessus les intros des titres : la station devient un personnage.' : ''))
        }),
      h('div', { class: 'btns' },
        h('button', {
          class: 'btn small', type: 'button',
          onclick: () => { settings.stationLore = makeLore(); hostMemory.L = []; saveMemory(); saveSettings(); render(); }
        }, 'Nouvel univers'),
        h('button', {
          class: 'btn small', type: 'button', disabled: !nL,
          onclick: () => { hostMemory.L = []; saveMemory(); toast('Événements oubliés.'); render(); }
        }, 'Oublier les événements')),
      h('div', { class: 'muted' }, nL ? 'Événements retenus : ' + nL : 'Ce que les animateurs inventent à l’antenne (un incident au studio, l’intrigue qui avance) sera retenu ici.'),
      loreProfiles.length ? profilePicker('mdj-lore-prof', 'Univers enregistrés', loreProfiles, [], loadLoreProfile, deleteLoreProfile, null) : null);
  }
  const pickCard = hasKey ? h('div', { class: 'card' },
    h('h2', { class: 'label white' }, 'Le choix des animateurs'),
    h('div', { class: 'muted tiphint' }, 'De temps en temps, un animateur choisit lui-même un titre : un titre qu’il aime (écouté ce matin, retrouvé après des années, en boucle en ce moment…), ou un titre amené par l’univers de la station. Il le lance avec son histoire, et l’autre donne son verdict.'),
    aiPower() === 'eco' ? h('div', { class: 'muted' }, 'En mode Économe, les animateurs ne choisissent pas de titres.')
      : doseRow('mdj-picks', 'Part des titres', pickPct(), {
        max: PICK_MAX, text: (v) => (v > 0 ? v + ' % des titres' : 'Jamais'), set: (v) => { settings.hostPicks = v; },
        note: (v) => (v > 0 ? 'Environ un titre sur ' + Math.max(3, oneIn(v)) + ', toujours dans ton ambiance.' : 'Seule ta sélection choisit les titres.')
      }),
    h('div', { class: 'muted tiphint' }, 'Le titre est vérifié sur YouTube Music, respecte ta liste noire, n’a pas été entendu dans les dernières 24 heures et apparaît dans « À suivre » avec la mention « choix de … » : tu peux le retirer. Un appel d’IA de plus par titre choisi.')) : null;
  const hostCard = h('div', { class: 'card' },
    h('h2', { class: 'label white' }, 'Animateurs'),
    subhead(hg === 'femme' ? 'Animatrice principale' : 'Animateur principal', 'Parle seul, ou mène le duo.'),
    textField('mdj-host', 'Prénom', settings.hostName, 'Alex', (v) => { settings.hostName = v || 'Alex'; saveSettings(); render(); }),
    h('div', { class: 'label' }, rawText(hostName + inLang(' est', ' is'))),
    seg(GENDERS, hg, (id) => {
      settings.voiceGender = id;
      settings.voiceURI = '';
      if (settings.geminiVoice && genderOfGemini(settings.geminiVoice) !== id) settings.geminiVoice = '';
      saveSettings();
      render();
    }, 'Genre de la voix'),
    h('label', { class: 'label', for: 'mdj-hoststyle' }, 'Style'),
    h('select', { class: 'select', id: 'mdj-hoststyle', onchange: (e) => { settings.hostStyle = e.target.value; saveSettings(); render(); } },
      HOST_STYLE_LABELS.map((x) => h('option', { value: x[0], selected: settings.hostStyle === x[0] }, x[1]))),
    personaBlock('A'),
    h('label', { class: 'label', for: engine === 'gemini' ? 'mdj-gvoice' : 'mdj-voice' }, rawText(tr('Voix de ') + hostName)),
    hostVoice,
    accentSelect('mdj-accent', rawText(tr('Accent de ') + hostName), settings.hostAccent, (v) => { settings.hostAccent = v; saveSettings(); render(); }),
    switchRow("Duo d'animateurs", duoPossible ? 'Deux animateurs qui se répondent et se chambrent' : 'Nécessite les voix Gemini (carte « Leur voix et leur ton »)', settings.duo, (v) => { settings.duo = v; saveSettings(); render(); }));
  let coCard = null;
  if (settings.duo) {
    const coItems = [
      subhead(cg === 'femme' ? 'Coanimatrice' : 'Coanimateur', duoPossible ? null : rawText(tr("Le duo a besoin des voix Gemini : choisis Gemini dans « Leur voix et leur ton ». En attendant, ") + hostName + tr(' parle seul.'))),
      textField('mdj-cohost', 'Prénom', settings.cohostName, 'Sam', (v) => { settings.cohostName = v || 'Sam'; saveSettings(); render(); }),
      h('div', { class: 'label' }, rawText(coName + inLang(' est', ' is'))),
      seg(GENDERS, cg, (id) => {
        settings.cohostGender = id;
        if (settings.geminiVoiceB && genderOfGemini(settings.geminiVoiceB) !== id) settings.geminiVoiceB = '';
        saveSettings(); render();
      }, 'Genre du coanimateur'),
      h('label', { class: 'label', for: 'mdj-cohoststyle' }, 'Style'),
      h('select', { class: 'select', id: 'mdj-cohoststyle', onchange: (e) => { settings.cohostStyle = e.target.value; saveSettings(); render(); } },
        HOST_STYLE_LABELS.map((x) => h('option', { value: x[0], selected: (settings.cohostStyle || 'decale') === x[0] }, x[1]))),
      duoPossible ? personaBlock('B') : null,
      duoPossible && hasKey ? h('div', { class: 'section', style: { gap: '6px' } },
        h('label', { class: 'label', for: 'mdj-relation' }, 'Relation du duo'),
        h('textarea', {
          class: 'input', id: 'mdj-relation', rows: '5', maxlength: '4000', spellcheck: 'true', value: settings.duoRelation || '',
          placeholder: 'Comment ils se parlent, qui taquine qui, qui mène quand, leurs running gags, ce qu’il ne faut jamais faire…',
          style: { height: 'auto', minHeight: '130px', padding: '8px 10px', resize: 'vertical', fontFamily: 'inherit', lineHeight: '1.4' },
          onchange: (e) => { settings.duoRelation = e.target.value.trim(); saveSettings(); }
        }),
        h('div', { class: 'muted tiphint' }, 'Facultatif : la « bible » du duo, envoyée à l’IA à chaque dialogue.'),
        h('div', { class: 'muted tiphint' }, 'Leurs running gags : une ligne qui commence par « Running gags : », les gags séparés par des points-virgules (ou, sous ce titre, une liste avec un tiret par gag ; « Blagues récurrentes » ou « Private jokes » marchent aussi). Mood DJ en place un par émission, à tour de rôle, et leurs mots ne sont jamais mis au repos. Les piques de chacun : une ligne « Qui taquine : … ». Une expression entre guillemets est reconnue partout.')) : null,
      duoPossible ? h('label', { class: 'label', for: 'mdj-gvoiceb' }, rawText(tr('Voix de ') + coName)) : null,
      duoPossible ? h('div', { class: 'voicepick' },
        geminiSelect('mdj-gvoiceb', settings.geminiVoiceB, gv.b, cg, (v) => { settings.geminiVoiceB = v; saveSettings(); render(); }),
        hasGemini ? h('button', { class: 'btn small', type: 'button', id: 'mdj-test-b', onclick: () => testGeminiVoice('B') }, 'Tester') : null) : null,
      accentSelect('mdj-accent-b', rawText(tr('Accent de ') + coName), settings.cohostAccent, (v) => { settings.cohostAccent = v; saveSettings(); render(); }),
      duoPossible && hasGemini ? h('div', { class: 'btns' }, h('button', { class: 'btn small', type: 'button', id: 'mdj-test-duo', onclick: () => testGeminiVoice('duo') }, 'Tester le duo')) : null];
    // Pleine page : l'animateur et son coanimateur côte à côte.
    if (isFull()) coCard = card(coItems);
    else append(hostCard, coItems);
  }

  // ------------------------------------------------------ L'émission (2.45)
  // Quatre blocs : quand ils parlent, de quoi ils parlent, qui passe au studio, l'habillage. Les crans « Jamais,
  // Parfois, Souvent » sont remplacés par des curseurs chiffrés, et les quatre réglages qui pilotaient le même tirage
  // (anecdotes, bavardage, curseur musique ou bavardage, jeux) par une seule répartition.
  const labelTest = (txt, what, tip) => h('div', { class: 'row' }, h('div', { class: 'label' }, txt),
    h('button', { class: 'btn small', type: 'button', title: tip, 'aria-label': tip, onclick: () => demoAnnouncement(what) }, 'Tester'));
  const live = !!(hasKey && settings.claudeAnnounce);
  const progCan = settings.radioFreq === 'every' || settings.radioFreq === 'third';
  // 2.58 : annonces au choix de l'IA ; en carte blanche, la répartition et les interludes ne servent plus.
  const aiFreq = settings.radioFreq === 'ia';
  const aiFree = aiFreq && live && settings.iaFreedom === 'libre';
  const progOn = progCan && settings.programme !== false;
  const cycle = progOn && settings.radioFreq === 'every';

  // ---- 1. Quand ils parlent
  const radioHead = h('div', { class: 'row' },
    h('h2', { class: 'label white' }, 'Quand ils parlent'),
    switchBtn('Mode radio', settings.radio, (v) => { settings.radio = v; saveSettings(); }));
  const ilNote = (v) => (v > 0
    ? 'Une vraie pause avant environ un titre sur ' + oneIn(v) + ' : jingle, fond sonore et un moment d’animation, avec de temps en temps l’heure et la météo.'
    : 'Pas de vraie pause : les animateurs ne parlent que sur le fondu entre deux titres.');
  // 2.71.0 : en Essentiel, l'essentiel de « Quand ils parlent » (mode radio, fréquence, pauses, bilan) ; le reste
  // (l'IA écrit les annonces, sa liberté, rythme naturel, programme, moment de l'annonce) va dans « Plus de réglages ».
  const whenMoreEls = [];
  const more = (x) => { if (x) whenMoreEls.push(x); return x; };
  const whenItems = [radioHead,
    more(switchRow("L'IA écrit les annonces", hasKey ? 'Des annonces variées, écrites à chaque fois par ' + (settings.textEngine === 'gemini' ? (hasGemini ? 'Gemini' : 'Claude') : (hasClaude ? 'Claude' : 'Gemini')) : 'Nécessite une clé Claude ou Gemini (IA et clés)', settings.claudeAnnounce, (v) => { settings.claudeAnnounce = v; saveSettings(); render(); })),
    h('label', { class: 'label', for: 'mdj-freq' }, 'Fréquence des interventions'),
    h('select', { class: 'select', id: 'mdj-freq', onchange: (e) => { settings.radioFreq = e.target.value; saveSettings(); render(); } },
      C.FREQS.map((f) => h('option', { value: f[0], selected: settings.radioFreq === f[0] }, f[1]))),
    // 2.58 : au choix de l'IA : elle écrit le conducteur ; sa liberté, selon la formule ou en carte blanche.
    aiFreq ? h('div', { class: 'muted tiphint' }, 'Tous les six titres environ, l’IA écrit le conducteur des prochains enchaînements : pour chacun, la parole ou la musique seule. Jamais plus de 4 titres d’affilée sans voix. L’intro, les dédicaces, les choix des animateurs, la réponse d’un jeu, un changement d’ambiance et l’arrivée ou le départ d’un invité restent placés par Mood DJ.') : null,
    aiFreq && !live ? h('div', { class: 'muted warn' }, 'Sans IA pour écrire les textes, les animateurs parlent un titre sur trois.') : null,
    more(aiFreq ? h('div', { class: 'label' }, 'Liberté de l’IA') : null),
    more(aiFreq ? seg([['formule', 'Selon ma formule'], ['libre', 'Carte blanche']], settings.iaFreedom === 'libre' ? 'libre' : 'formule', (id) => { settings.iaFreedom = id; saveSettings(); render(); }, 'Liberté de l’IA') : null),
    more(aiFreq ? h('div', { class: 'muted tiphint' }, settings.iaFreedom === 'libre'
      ? 'Carte blanche : l’IA choisit le moment, la forme (annonce sur le fondu ou interlude) et le contenu (titres, anecdote, discussion, jeu, bavardage). « De quoi ils parlent » et « Interludes » ne servent plus.'
      : 'Selon ma formule : l’IA choisit seulement le moment. Ce dont ils parlent suit « De quoi ils parlent », et les pauses suivent « Interludes ».') : null),
    more(aiFreq ? null : switchRow('Rythme naturel', naturalRhythm()
      ? 'Les interventions tombent un peu au hasard autour du réglage, avec la même moyenne : on ne devine plus quand l’animateur va parler. Jamais deux interventions collées.'
      : 'Les interventions tombent toujours au même rang (par exemple tous les 3 titres).',
    naturalRhythm(), (v) => { settings.rhythm = v ? 'naturel' : 'regulier'; saveSettings(); render(); })),
    more(progCan
      ? switchRow('Programme des titres à venir', settings.radioFreq === 'every' ? 'Le programme, puis une chronique, puis un moment de culture' : naturalRhythm() ? 'Les animateurs annoncent les 2 à 4 titres qui arrivent' : 'Les animateurs annoncent les 3 titres qui arrivent',
        settings.programme !== false, (v) => { settings.programme = v; saveSettings(); render(); }) : null),
    more(progOn
      ? h('div', { class: 'muted tiphint', id: 'mdj-prog-note' }, settings.radioFreq === 'every'
        ? "Un cycle de 3 titres : avant le 1er, l'ouverture du programme, sur le fondu ; avant le 2e, la chronique, une vraie pause ; avant le 3e, un moment court, sur le fondu." + (naturalRhythm() ? " En rythme naturel, le cycle fait parfois 4 titres." : '') + " Ce qu'ils disent à chaque fois suit la répartition « De quoi ils parlent ». Les titres annoncés au programme sont verrouillés ; si tu en passes un, les animateurs le sautent aussi."
        : (naturalRhythm() ? "Tous les 2 à 4 titres (tiré au sort), l'annonce présente les titres qui arrivent jusqu'à la suivante, sur le fondu." : "Tous les 3 titres, l'annonce présente les 3 titres qui arrivent, sur le fondu.") + " Les titres annoncés sont verrouillés, et seulement eux ; si tu en passes un, les animateurs le sautent aussi.") : null),
    more(h('div', { class: 'label' }, "Moment de l'annonce")),
    more(seg([['fondu', 'Sur le fondu'], ['intro', "Sur l'intro du suivant"]], settings.announceAt === 'intro' ? 'intro' : 'fondu', (id) => { settings.announceAt = id; saveSettings(); render(); }, "Moment de l'annonce")),
    more(h('div', { class: 'muted tiphint' }, settings.announceAt === 'intro'
      ? "L'animateur parle quand le titre suivant a démarré, musique baissée."
      : "L'animateur commence à parler sur la fin du titre, et sa voix fait le pont avec le suivant, comme à la radio. Dans tous les cas, l'annonce est préparée dès le début du titre en cours.")),
    // Avec le cycle du programme, la pause est celle de la chronique : un interrupteur suffit (avant la 2.45, « Parfois »
    // et « Souvent » y revenaient au même).
    cycle
      ? switchRow('La chronique en vraie pause', ilPct() > 0 ? 'Tous les 3 titres : jingle, fond sonore, et de temps en temps l’heure et la météo' : 'La chronique est dite sur le fondu, sans pause',
        ilPct() > 0, (v) => { settings.interludes = v ? 25 : 0; saveSettings(); render(); })
      : doseRow('mdj-il', 'Interludes', ilPct(), { max: IL_MAX, test: 'interlude', text: (v) => (v > 0 ? v + ' % des titres' : 'Jamais'), note: ilNote, set: (v) => { settings.interludes = v; } }),
    more(aiFree ? h('div', { class: 'muted' }, 'Carte blanche : l’IA choisit elle-même quand faire une pause ; ce curseur ne sert pas.') : null),
    switchRow("Bilan de fin d'émission", 'Quand une sélection fixe arrive au bout, ou avec « Terminer l’émission » : souvenirs, invités, score des jeux, et la prochaine émission de la grille', settings.showRecap !== false,
      (v) => { settings.showRecap = v; saveSettings(); })];
  const whenCard = card(essentiel() ? whenItems.filter((x) => !whenMoreEls.includes(x)) : whenItems);
  const whenMore = essentiel() && whenMoreEls.length ? card(h('h2', { class: 'label white' }, 'Le rythme des annonces'), whenMoreEls) : null;

  // ---- 2. De quoi ils parlent : cinq parts qui font 100 %
  const MIX_UI = {
    titres: ['Présentation des titres', 'Ils annoncent ce qui arrive : le programme à son ouverture, une annonce simple ailleurs.', ''],
    anecdotes: ['Anecdotes', 'Une histoire vraie sur l’artiste ou le morceau, tirée de sa page YouTube Music et de Wikipédia.', 'anecdote'],
    discussions: ['Discussions sur la musique', 'Un chambrage, un désaccord, une devinette, un défi, une note sur dix.', ''],
    jeux: ['Jeux', 'Des jeux sur le titre suivant, tirés des fiches, avec pari et score entre les animateurs (ou posés aux auditeurs). Coche ceux que tu veux entendre.', ''],
    bavardage: ['Bavardage hors musique', 'La vie du studio, un débat absurde, un « tu préfères », un mini-jeu.', 'bavardage']
  };
  // « Sur 20 interventions » : avec des parts par pas de 5 %, chaque contenu tombe sur un nombre entier.
  const MIX_COUNT = { titres: [' présentation', ' présentations'], anecdotes: [' anecdote', ' anecdotes'], discussions: [' discussion', ' discussions'], jeux: [' jeu', ' jeux'], bavardage: [' bavardage', ' bavardages'] };
  // Écrit directement dans les deux langues : des mots seuls ne se traduisent pas par morceaux (voir tr()).
  const MIX_COUNT_EN = { titres: [' track intro', ' track intros'], anecdotes: [' trivia bit', ' trivia bits'], discussions: [' music talk', ' music talks'], jeux: [' game', ' games'], bavardage: [' chit-chat moment', ' chit-chat moments'] };
  const mixSummary = (m) => {
    const en = uiIsEnglish();
    const W = en ? MIX_COUNT_EN : MIX_COUNT;
    return (en ? 'Out of 20 segments: ' : 'Sur 20 interventions : ') + MIX_KEYS.filter((k) => m[k] > 0).map((k) => (m[k] / 5) + W[k][m[k] > 5 ? 1 : 0]).join(', ') + '.';
  };
  const whatCard = (() => {
    const mix = talkMix();
    const els = {};
    const sum = h('div', { class: 'mixsum', id: 'mdj-mix-sum' }, mixSummary(mix));
    // Pendant qu'on tire un curseur, les autres repartent de la répartition de départ : pas de dérive d'arrondi.
    let base = null;
    const show = (m) => {
      for (const k of MIX_KEYS) { els[k].val.textContent = m[k] + ' %'; if (els[k].input !== document.activeElement && Number(els[k].input.value) !== m[k]) els[k].input.value = String(m[k]); }
      sum.textContent = mixSummary(m);
    };
    const rows = MIX_KEYS.map((k) => {
      const [label, desc, test] = MIX_UI[k];
      const val = h('span', { class: 'label white dose' }, mix[k] + ' %');
      const tip = 'Écouter un exemple';
      const input = h('input', {
        type: 'range', id: 'mdj-mix-' + k, min: '0', max: '100', step: String(MIX_STEP), value: String(mix[k]),
        oninput: (e) => { base = base || talkMix(); settings.talkMix = setMix(base, k, Number(e.target.value)); show(settings.talkMix); },
        onchange: () => { base = null; saveSettings(); render(); }
      });
      els[k] = { val, input };
      return h('div', { class: 'section dosebox' },
        h('div', { class: 'row' }, h('label', { class: 'label', for: 'mdj-mix-' + k }, label),
          h('span', { class: 'doseend' }, test ? h('button', { class: 'btn small', type: 'button', title: tip, 'aria-label': tip, onclick: () => demoAnnouncement(test) }, 'Tester') : null, val)),
        input,
        h('div', { class: 'muted tiphint' }, desc),
        // 2.60.0 : les jeux au programme (mdj-jeux.js).
        // 2.71.0 : en Essentiel, les jeux ont leur carte (gamesCard), hors de « Plus de réglages ».
        k === 'jeux' && !essentiel() ? gameChips() : null,
        // 2.77.0 : les rubriques (Le saviez-vous ?, Le pitch, Flash-back…), sous les anecdotes.
        k === 'anecdotes' && !essentiel() ? h('div', null, h('div', { class: 'muted tiphint' }, 'Les rubriques au programme (anecdotes, discussions et bavardage) :'), rubriqueChips()) : null);
    });
    // 2.47 : les répartitions toutes prêtes sont devenues les formules d'émission (en haut de l'onglet).
    return card(h('h2', { class: 'label white' }, 'De quoi ils parlent'),
      h('div', { class: 'muted tiphint' }, 'Cinq contenus se partagent les interventions des animateurs. Bouge un curseur : les autres s’ajustent pour que le total reste à 100 %.'),
      live ? null : needKey('Cette répartition demande une IA pour écrire les textes : sans clé Claude ou Gemini, les animateurs piochent dans des phrases toutes faites.', hasKey ? null : { label: 'Ajouter une clé', fn: goKeys }),
      aiFree ? h('div', { class: 'muted' }, 'Carte blanche : l’IA choisit elle-même de quoi ils parlent ; cette répartition ne sert pas (Quand ils parlent › Liberté de l’IA).') : null,
      rows,
      sum,
      h('div', { class: 'muted tiphint' }, 'Une part à 0 % ne passe jamais à l’antenne. L’accueil, les invités, les dédicaces, les réponses de jeu et les changements d’ambiance gardent leur forme. Sans fiche fiable sur un titre, pas d’anecdote ni de jeu : leur part revient aux autres contenus.' +
        (settings.duo && engine === 'gemini' ? '' : ' Avec un seul animateur, les discussions sont des apartés glissés aux auditeurs : le duo (voix Gemini) leur va bien mieux.')));
  })();

  // 2.71.0 : les paroles et les concerts, venus de Réglages › Clés (organisés par intention : de quoi ils parlent).
  append(whatCard, [subhead('Paroles et concerts'), srcBlocks[3], srcBlocks[4]]);
  // 2.71.0 : en Essentiel, les jeux restent à portée de main ; les parts (« De quoi ils parlent ») sont repliées.
  const gamesCard = essentiel() ? card(h('h2', { class: 'label white' }, 'Les jeux'),
    h('div', { class: 'muted tiphint' }, MIX_UI.jeux[1]),
    gameChips(),
    h('div', { class: 'muted' }, rawText(inLang('Part des jeux : ' + talkMix().jeux + ' % des interventions (Plus de réglages › De quoi ils parlent).',
      'Games: ' + talkMix().jeux + '% of segments (More settings › What they talk about).'))),
    // 2.77.0
    subhead('Les rubriques'),
    rubriqueChips()) : null;

  // ---- 3. Qui passe au studio
  const guestIdx = (() => { const e = guestEvery(); let best = 0; GUEST_STEPS.forEach((m, i) => { if (Math.abs(m - e) < Math.abs(GUEST_STEPS[best] - e)) best = i; }); return best; })();
  const GUEST_TEXT = { 0: 'Jamais', 120: 'Environ toutes les 2 heures', 90: 'Environ toutes les heures et demie', 60: 'Environ toutes les heures', 45: 'Environ toutes les 45 minutes', 30: 'Environ toutes les 30 minutes', 20: 'Environ toutes les 20 minutes' };
  const whoCard = card(h('h2', { class: 'label white' }, 'Qui passe au studio'),
    doseRow('mdj-guest', 'Spécialiste invité', guestIdx, {
      max: GUEST_STEPS.length - 1, step: 1, test: 'guest', ends: ['Jamais', 'Souvent'], hint: true,
      text: (i) => GUEST_TEXT[GUEST_STEPS[i]], set: (i) => { settings.guestFreq = GUEST_STEPS[i]; },
      note: (i) => (GUEST_STEPS[i] ? "Un spécialiste du style qui passe (critique de jazz, producteur de beats, DJ, musicologue…) vient en studio pour une demi-heure environ. À son arrivée, on papote ; puis une série de titres passe, et il raconte une anecdote sur ceux qu'on vient d'écouter" +
        // 2.42 : l'invité ne prend plus toujours la place du second animateur.
        (duoOnAir() ? ' ; il parle avec l’un de tes animateurs, puis avec l’autre' : '') +
        ". Il ne reprend la parole qu'après deux ou trois titres, en interlude : une anecdote, ou une notion de son domaine, jamais deux fois la même ; une fois, à la place, il demande si on peut passer un titre de son style : l'animateur dit oui, ou fait une contre-offre et ils en débattent (le titre de l'invité passe alors à son départ). En partant, il laisse sa sélection de deux ou trois titres. C'est toujours l'animateur qui passe et qui lance les titres. Pendant sa visite, la musique reste dans son style ou un style voisin. Ses textes sont écrits à pleine puissance, quel que soit ton réglage (avec une clé gratuite seule, en puissance Normale), et ses propositions demandent une requête de plus : un peu plus d'IA, seulement pendant sa visite. Chaque spécialité garde son invité d'une émission à l'autre." : "Pas d'invité dans l'émission.") +
        (useGemini() && hasKey ? '' : ' Il faut les voix Gemini.')
    }),
    // Les personnages d'une équipe partagent ce créneau : leur réglage est avec l'équipe (onglet Animateurs).
    castOn() && guestEvery() ? h('div', { class: 'muted tiphint' }, 'Les personnages de ton équipe partagent ce créneau : leur réglage est dans l’onglet Animateurs.') : null,
    guestListView());

  // ---- 4. Habillage et écoute
  // 2.58.1 : rangé en blocs, avec les séparateurs de l'onglet Animateurs (subhead).
  // 2.71.0 (revue de l'ergonomie, maquette validée par Luc le 13 décembre) : le ton et la voix rejoignent les
  // animateurs (carte « Leur voix et leur ton », onglet Animateurs) ; « Toi » passe dans Réglages › Général. Restent
  // ici les jingles, le fond sonore et les essais.
  const gemOk = useGemini();
  const noSfx = emotionSetting() === 'pose' || emotionSetting() === 'intime' || !gemOk;
  const toneHead = [
    labelTest('Émotions des animateurs', 'interlude', 'Écouter un interlude avec ces émotions'),
    seg([['auto', 'Auto'], ['pose', 'Posé'], ['expressif', 'Expressif'], ['dechaine', 'Déchaîné'], ['intime', 'Intime']], emotionSetting(), (id) => { settings.emotion = id; saveSettings(); render(); }, 'Émotions des animateurs'),
    h('div', { class: gemOk ? 'muted tiphint' : 'muted' }, !gemOk ? "Les émotions demandent les voix Gemini : la voix de l'ordinateur reste neutre."
      : emotionSetting() === 'auto' ? 'Le ton suit l’émission et les titres : posé après un titre doux (les vannes entre eux restent), jamais morne après un titre joyeux (sur le début d’un titre, c’est lui qui compte) ; intime au coucher, la nuit ou sur un titre romantique ; posé au travail, en concentration ou en détente (calme, mais vivant : jamais morne ni chuchoté) ; déchaîné en fête ou au sport, seulement sur un titre qui envoie ; un cran de plus pour un jeu gagné, l’arrivée d’un invité ou un changement d’ambiance. Le style de l’animateur compte aussi (un Zen ne s’emballe jamais).' + (session && session.lastEmotion ? ' Dernière intervention : ' + EMO_NAMES[session.lastEmotion] + '.' : '')
      : emotionSetting() === 'intime' ? 'Voix proche du micro, douce et tendre, avec des silences et des respirations : le ton des émissions de nuit et des dédicaces émues. Pas de bruitages.'
      : emotionLevel() === 'pose' ? 'Calme mais vivant : la voix d’une conversation, avec des intonations et un sourire, et un ton par réplique quand il change. Jamais morne ni chuchoté. Pas de bruitages.'
        : emotionLevel() === 'dechaine' ? 'Un plateau très vivant : vrais fous rires, exclamations, emballement, quand la situation s’y prête. Les émotions suivent ce qui se dit : une histoire touchante reste douce.'
          : 'De vrais rires quand c\'est drôle, de la surprise, de l\'émotion : chaque réplique peut avoir son ton (excité, complice, faussement outré…).'),
  ];
  const toneExtra = [
    noSfx ? null : switchRow('Bruitages de plateau', 'Applaudissements, acclamations, ba-dum-tss, roulement de tambour, buzzer, petite victoire',
      settings.sfx !== false, (v) => { settings.sfx = v; saveSettings(); render(); }),
    noSfx || settings.sfx === false ? null : h('div', { class: 'btns' },
      h('button', {
        class: 'btn small', type: 'button',
        onclick: async () => {
          await callSafe('initAudio');
          for (const n of ['applaudissements', 'acclamations', 'badumtss', 'roulement', 'buzzer', 'victoire']) { toast('Bruitage : ' + n, null, 1500); await callSafe('playSfx', n); await sleep(250); }
        }
      }, 'Écouter les bruitages')),
    !gemOk ? null : switchRow('Chanter, à l\'essai', 'Fredonner, chanter le nom de la station, entonner faux pour rire : jamais les paroles d\'une vraie chanson',
      !!settings.sing, (v) => { settings.sing = v; saveSettings(); }),
    !gemOk ? null : h('div', { class: 'btns' },
      h('button', { class: 'btn small', type: 'button', title: 'Un interlude où un animateur chante à coup sûr', onclick: () => demoAnnouncement('chant') }, 'Tester le chant'))
  ];
  const voiceSoundParts = [
    // 2.54 : le son de la voix et la distance au micro (voix Gemini, traitées par la page).
    h('div', { class: 'label' }, 'Son de la voix'),
    gemOk ? seg([['naturel', 'Naturel'], ['radio', 'Radio'], ['fm', 'Radio FM'], ['transistor', 'Transistor']], voiceSound(), (id) => { settings.voiceSound = id; saveSettings(); render(); }, 'Son de la voix') : null,
    h('div', { class: gemOk ? 'muted tiphint' : 'muted' }, !gemOk ? 'Le son de la voix et la distance au micro demandent les voix Gemini.'
      : voiceSound() === 'naturel' ? 'La voix telle que Gemini la rend, sans aucun traitement.'
        : voiceSound() === 'fm' ? 'Le grain d’une grande radio : voix collée en avant, graves de proximité, présence, brillance, compression serrée et légère saturation.'
          : voiceSound() === 'transistor' ? 'Un vieux poste : médiums serrés, saturation et un peu de souffle.'
            : 'Un traitement léger, comme avant : graves coupés, un peu de chaleur et de présence, compression douce.')
  ];
  const voiceMicParts = [
    gemOk ? h('div', { class: 'label' }, 'Distance au micro') : null,
    gemOk ? seg([['auto', 'Variable'], ['off', 'Toujours à sa place']], settings.micDistance === 'off' ? 'off' : 'auto', (id) => { settings.micDistance = id; saveSettings(); render(); }, 'Distance au micro') : null,
    gemOk ? h('div', { class: 'muted tiphint' }, settings.micDistance === 'off' ? 'Les animateurs restent toujours à leur place, face au micro.'
      : 'Plus près du micro la nuit, au coucher ou en ton intime ; de temps en temps, un animateur arrive au micro en parlant. L’IA peut aussi faire dire une réplique de près ou de loin (depuis la console, en se retournant).') : null,
    // 2.54.3 : jusqu'où va « de loin ».
    gemOk && settings.micDistance !== 'off' ? h('div', { class: 'label' }, 'Éloignement') : null,
    gemOk && settings.micDistance !== 'off' ? seg([['1', 'Un peu'], ['2', 'Fond du studio'], ['3', 'Couloir']], String(micFar()), (id) => { settings.micFar = Number(id); saveSettings(); render(); }, 'Éloignement') : null,
    gemOk && settings.micDistance !== 'off' ? h('div', { class: 'muted tiphint' }, micFar() === 1 ? 'De loin, c’est à deux mètres, de l’autre côté de la console : moins de graves et d’aigus, la voix un peu en retrait.'
      : micFar() === 3 ? 'De loin, c’est dans le couloir, porte ouverte : la voix lointaine et étouffée, sans aigus ni graves, nettement moins forte.'
        : 'De loin, c’est au fond du studio, à cinq mètres : la voix perd ses graves et ses aigus, et nettement de volume.') : null,
    gemOk ? h('div', { class: 'btns' },
      h('button', { class: 'btn small', type: 'button', title: 'Une phrase de l’animateur avec ce son', onclick: () => testGeminiVoice('A') }, 'Écouter ce son'),
      h('button', { class: 'btn small', type: 'button', title: 'Près du micro, à sa place, de loin, en arrivant, puis en partant : cinq voix Gemini', onclick: () => testMicPlaces() }, 'Écouter les distances')) : null
  ];
  // La carte « Leur voix et leur ton ». En Essentiel, les bruitages, le chant et la distance au micro passent dans
  // « Plus de réglages ».
  append(voiceCard, [subhead('Le ton'), toneHead, essentiel() ? null : toneExtra, voiceSoundParts, essentiel() ? null : voiceMicParts]);
  if (essentiel()) voiceMore.push(gemOk ? subhead('Bruitages et chant') : null, toneExtra, gemOk ? subhead('La distance au micro') : null, voiceMicParts);
  const radioB = [
    subhead('Jingles et fond sonore'),
    switchRow('Jingles', 'Petits habillages sonores Mood DJ', settings.jingles, (v) => { settings.jingles = v; saveSettings(); }),
    switchRow('Fond sonore', 'Musique discrète sous la voix pendant les interludes', settings.radioBed, (v) => { settings.radioBed = v; saveSettings(); }),
    h('div', { class: 'label' }, 'Habillage sonore'),
    seg([['auto', 'Selon l’ambiance'], ['classique', 'Classique Mood DJ']], settings.soundKit === 'classique' ? 'classique' : 'auto', (id) => { settings.soundKit = id; saveSettings(); render(); }, 'Habillage sonore'),
    h('div', { class: 'muted tiphint' }, settings.soundKit === 'classique' ? 'Toujours le même jingle et le même fond, quelle que soit la musique.'
      : 'Jingles et fond des interludes changent avec la musique : guitares saturées pour le rock, kick et nappe pompée en électro, contrebasse et ride en jazz, bourdon et flûte en celtique, cordes et timbales pour le classique, congas et marimba en latino… Plus doux la nuit, en mineur pour les humeurs sombres, plus rapide quand l’énergie monte. En ce moment : ' + kitName(kitOpts().kit) + '.'),
    h('div', { class: 'btns' }, h('button', {
      class: 'btn small', type: 'button',
      onclick: async () => {
        await callSafe('initAudio');
        const k = kitOpts();
        toast('Habillage « ' + kitName(k.kit) + ' » : jingle, puis fond sonore.', null, 4000);
        await callSafe('playJingle', 0, k);
        await callSafe('bedStart', 0.6, k);
        await sleep(9000);
        await callSafe('bedStop', 1.5);
      }
    }, 'Écouter l’habillage')),
    subhead('Essayer'),
    h('div', { class: 'btns' },
      h('button', { class: 'btn small', type: 'button', onclick: () => demoAnnouncement('talkover') }, 'Écouter une annonce'),
      h('button', { class: 'btn small', type: 'button', onclick: () => demoAnnouncement('interlude') }, 'Écouter un interlude')),
    hasKey && settings.claudeAnnounce ? null : h('div', { class: 'muted' }, "Sans IA pour les textes, l'animateur pioche dans des phrases toutes faites. Avec une clé Claude ou Gemini, il écrit chaque annonce.")];
  const youCard = card(h('h2', { class: 'label white' }, 'Toi'),
    textField('mdj-listener', 'Ton prénom (facultatif)', settings.listenerName, 'Pour signer tes dédicaces à l’antenne', (v) => { settings.listenerName = v; saveSettings(); }),
    textField('mdj-city', 'Ville pour la météo (facultatif)', settings.weatherCity, 'ex. Lyon', (v) => { settings.weatherCity = v; weatherCache.at = 0; saveSettings(); }),
    h('div', { class: 'muted tiphint' }, 'La météo vient d\'Open-Meteo (gratuit, sans compte) : le temps à l\'instant, et les prévisions de la journée, du lendemain et du surlendemain. Jamais deux fois la même information dans la soirée.'),
    // 2.77.0 : la fréquence de la météo (Luc : toutes les deux heures par défaut).
    h('div', { class: 'row' }, h('span', { class: 'label' }, 'Météo à l’antenne'),
      seg([['jamais', 'Jamais'], ['rare', 'Rare'], ['normale', 'Normale']], weatherFreq(), (id) => { settings.weatherFreq = id; saveSettings(); render(); }, 'Météo à l’antenne')),
    h('div', { class: 'muted tiphint' }, 'Normale : un point météo toutes les deux heures environ. Rare : toutes les quatre heures. Il faut une ville.'),
    // 2.72.0 : la bulle d'avis après une intervention.
    switchRow('Ton avis après leurs interventions', 'Pendant trente secondes après chaque intervention écrite par l’IA, une petite bulle au-dessus de la barre de lecture propose de donner ton avis (pouce levé ou baissé), puis une raison (trop long, pas drôle…). Mood DJ en tient compte : interventions plus courtes, ton plus calme à ce moment-là, sujet ou expression au repos. Panneau ouvert, c’est dans En cours › En direct.',
      settings.avisBubble !== false, (v) => { settings.avisBubble = v; saveSettings(); if (!v) hideAvisBubble(); }));
  const soundCard = card(h('h2', { class: 'label white' }, 'Habillage et écoute'), radioB);
  // Dans l'ordre de lecture : quand, quoi, qui, comment.
  const radioCards = [whenCard, whatCard, whoCard, soundCard];

  // ------------------------------------------------------------- Lecture
  const lectureCard = (h('div', { class: 'card' },
    h('h2', { class: 'label white' }, 'Lecture'),
    switchRow('Mood DJ prioritaire', 'Pendant une sélection, YouTube Music ne change plus de titre tout seul', settings.priority !== false, (v) => { settings.priority = v; saveSettings(); }),
    h('div', { class: 'muted tiphint' }, "Les boutons Suivant et Précédent de YouTube Music, Maj+N, Maj+P et les touches multimédia pilotent Mood DJ. Si YouTube Music lance un titre de lui-même, Mood DJ reprend la main. Si tu choisis toi-même un morceau dans YouTube Music, il passe dans le mix et la sélection reprend juste après. La fenêtre « Toujours là ? » est confirmée automatiquement."),
    switchRow('Pas de lecture automatique au chargement', 'Quand la page se recharge, YouTube Music ne relance pas le dernier titre tout seul', settings.blockAutoplay !== false,
      (v) => { settings.blockAutoplay = v; saveSettings(); }),
    switchRow('Masquer le lecteur de YouTube Music en pleine page', 'Le mini-lecteur de Mood DJ prend sa place, en bas', settings.hideYtBar !== false,
      (v) => { settings.hideYtBar = v; saveSettings(); render(); })));

  // ----------------------------------------------------------- Mes J'aime
  const likesInfo = likes.items.length
    ? likes.items.length + ' titres, lus le ' + new Date(likes.at).toLocaleDateString(uiLocale()) + ' à ' + new Date(likes.at).toLocaleTimeString(uiLocale(), { hour: '2-digit', minute: '2-digit' }) + '.'
    : 'Pas encore lus.';
  const tagged = likes.items.filter((it) => { const k = C.keyOf(it.a, it.t); return CAT_BY_KEY.has(k) || meta[k]; }).length;
  const likesCard = (h('div', { class: 'card' },
    h('h2', { class: 'label white' }, "Mes J'aime"),
    h('div', { class: 'muted' }, likesInfo + (likes.items.length ? ' ' + tagged + ' classés par style et énergie' + (classifying ? ' (classement en cours…)' : '') + '.' : '')),
    h('div', { class: 'btns' },
      h('button', {
        class: 'btn small', type: 'button', disabled: likesLoading,
        onclick: () => loadLikes(true).then((it) => toast(it.length + " titres J'aime lus.")).catch((e) => toast(e.message))
      }, likesLoading ? 'Lecture…' : "Actualiser mes J'aime"),
      likes.items.length && hasKey ? h('button', {
        class: 'btn small', type: 'button', disabled: classifying > 0,
        onclick: () => {
          const missingTags = likes.items.map((it) => trackFromItem(it)).filter((t) => !t.tagged);
          if (!missingTags.length) { toast("Tous tes J'aime sont déjà classés."); return; }
          toast('Classement de ' + missingTags.length + ' titres par l’IA…', null, 4000);
          classify(missingTags).then(() => { toast("J'aime classés."); render(); }).catch((e) => toast(e.message));
          render();
        }
      }, 'Tout classer') : null)));

  // ------------------------------------------------------------ Catalogue
  const builtin = CATALOG.filter((t) => !t.learned);
  const styles = new Set(builtin.map((t) => t.style)).size;
  const catCard = (h('div', { class: 'card' },
    h('h2', { class: 'label white' }, 'Catalogue'),
    h('div', { class: 'muted' }, 'Catalogue intégré : ' + builtin.length + ' titres répartis sur ' + styles + ' styles, classés par énergie, humeur et époque. Il fonctionne sans clé API.'),
    switchRow('Mes découvertes', learned.length + ' titres trouvés chez les artistes similaires, ajoutés au catalogue', settings.useLearned !== false, (v) => { settings.useLearned = v; saveSettings(); mergeLearnedIntoCatalog(); render(); }),
    learned.length ? h('div', { class: 'btns' }, h('button', {
      class: 'btn small', type: 'button',
      onclick: () => { learned = []; store({ learnedCat: [] }); mergeLearnedIntoCatalog(); toast('Découvertes effacées du catalogue.'); render(); }
    }, 'Effacer mes découvertes')) : null,
    h('div', { class: 'btns' },
      h('button', {
        class: 'btn small', type: 'button',
        onclick: () => { learn = { skips: {}, skipNames: {}, recent: [], disliked: learn.disliked || {}, guests: learn.guests || {}, banned: learn.banned || {} }; store({ learn }); bannedCache = null; toast('Titres passés et habitudes d\'écoute oubliés (liste noire, « Je n\'aime pas » et invités gardés).', null, 5000); }
      }, "Effacer l'apprentissage"),
      Object.keys(learn.disliked || {}).length ? h('button', {
        class: 'btn small', type: 'button',
        onclick: () => { learn.disliked = {}; dislikedCache = null; store({ learn }); toast("Les titres « Je n'aime pas » peuvent de nouveau passer."); render(); }
      }, "Oublier mes « Je n'aime pas » (" + Object.keys(learn.disliked).length + ')') : null,
      h('button', {
        class: 'btn small', type: 'button',
        onclick: () => { cache = {}; store({ resolveCache: {} }); toast('Cache des recherches vidé.'); }
      }, 'Vider le cache'))));

  // ---------------------------------------------------------- Liste noire
  const banIn = h('input', {
    class: 'input', id: 'mdj-ban', type: 'text', maxlength: '80', placeholder: "Nom d'un artiste",
    onkeydown: (e) => { if (e.key === 'Enter') { e.preventDefault(); const v = banIn.value; banIn.blur(); banArtist(v); } }
  });
  const banned = Object.entries(learn.banned || {}).sort((a, b) => a[1].localeCompare(b[1], 'fr'));
  const disliked = Object.entries(learn.disliked || {}).slice(-40).reverse();
  const banCard = h('div', { class: 'card' },
    h('h2', { class: 'label white' }, 'Liste noire'),
    h('div', { class: 'muted tiphint' }, "Les artistes de cette liste ne passent plus jamais, quelle que soit la source (catalogue, J'aime, similaires, nouveautés, IA), même en featuring. Tu peux aussi en ajouter depuis En cours ou l'Historique."),
    h('div', { class: 'row' }, banIn, h('button', { class: 'btn small', type: 'button', onclick: () => banArtist(banIn.value) }, 'Ajouter')),
    banned.length ? h('div', { class: 'chips' }, banned.map(([k, n]) => h('span', { class: 'ambchip' },
      h('span', { class: 'ambload' }, rawText(n)),
      h('button', { type: 'button', class: 'ambdel', 'aria-label': rawText(inLang('Retirer ' + n + ' de la liste noire', 'Remove ' + n + ' from the blocklist')), title: 'Retirer de la liste noire', onclick: () => unbanArtist(k) }, icon('x', 14)))))
      : h('div', { class: 'muted' }, 'Aucun artiste pour le moment.'),
    subhead("Titres que je n'aime pas", disliked.length ? (Object.keys(learn.disliked).length + ' au total, les plus récents en premier') : 'Aucun : le pouce vers le bas du lecteur en ajoute un.'),
    disliked.length ? h('div', { class: 'histlist' }, disliked.map(([k, label]) => h('div', { class: 'qitem' },
      h('div', { class: 'qtext' }, h('span', { class: 'qa' }, rawText(label))),
      h('button', {
        class: 'x', type: 'button', 'aria-label': rawText(tr('Ne plus détester ') + label), title: 'Ce titre peut de nouveau passer',
        onclick: () => { delete learn.disliked[k]; dislikedCache = null; saveLearn(); toast(rawText(inLang('« ' + label + ' » peut de nouveau passer.', '“' + label + '” can play again.')), null, 3000); render(); }
      }, icon('x', 14))))) : null);

  // ----------------------------------------------------- Journal technique
  const logCard = (h('div', { class: 'card' },
    h('h2', { class: 'label white' }, 'Journal technique'),
    switchRow('Enregistrer le journal', dbgBuf.length + ' évènements gardés ' + WHERE, settings.debugLog !== false, (v) => { settings.debugLog = v; saveSettings(); render(); }),
    h('div', { class: 'btns' },
      h('button', { class: 'btn small', type: 'button', id: 'mdj-dl-log', onclick: () => downloadDebug() }, 'Télécharger'),
      h('button', { class: 'btn small', type: 'button', onclick: () => copyDebug() }, 'Copier'),
      h('button', { class: 'btn small', type: 'button', onclick: () => markProblem() }, 'Signaler un souci'),
      h('a', { class: 'btn small', href: 'mailto:biduletrash@yahoo.com?subject=' + encodeURIComponent('Mood DJ ' + VERSION + inLang(' : un souci', ': an issue')), target: '_blank', rel: 'noopener' }, 'Écrire un mail'),
      h('button', { class: 'btn small', type: 'button', onclick: () => { dbgBuf = []; store({ debugLog: [] }); toast('Journal effacé.'); render(); } }, 'Effacer')),
    h('div', { class: 'muted tiphint' }, "Note tout ce que fait Mood DJ (titres, annonces, voix, fondus, réactions de YouTube Music, erreurs) pour comprendre un souci. Il reste " + WHERE + ", ne contient aucune clé API, mais inclut tes réglages (prénoms, ville de la météo)."),
    h('div', { class: 'muted' }, 'Un bug ? Clique sur « Signaler un souci » juste après, télécharge le journal, puis envoie-le par mail à biduletrash@yahoo.com en racontant ce qui s’est passé. Merci !')));
  const versionLine = h('div', { class: 'muted' }, 'Mood DJ · version ' + VERSION);

  // ------------------------------------------------ À propos, mentions légales
  const aboutCard = h('div', { class: 'card' },
    h('h2', { class: 'label white' }, 'À propos'),
    h('div', { class: 'muted' }, "Mood DJ est une extension indépendante, sans lien avec YouTube, Google, Anthropic ni les autres services utilisés. Elle n'a pas de serveur : tes données restent " + WHERE + ", sauf ce qui part vers les services dont tu as mis la clé. Les voix des animateurs et leurs textes sont produits par des IA."),
    h('div', { class: 'btns' },
      h('button', { class: 'btn small', type: 'button', onclick: () => openExtPage('legal') }, 'Mentions légales et confidentialité'),
      h('button', { class: 'btn small', type: 'button', onclick: () => openExtPage('legal', 'credits') }, 'Sources et crédits')),
    // 2.59.0 : le guide illustré et l'accueil, à rouvrir quand on veut.
    h('div', { class: 'btns' },
      h('button', { class: 'btn small', type: 'button', onclick: () => openGuide() }, 'Ouvrir le guide'),
      h('button', { class: 'btn small', type: 'button', onclick: () => { welcomeStep = 0; render(); } }, 'Revoir l’accueil')),
    versionLine);

  // 2.44 : l'équipe à l'antenne. Un menu déroulant : les équipes livrées, puis celles de l'auditeur.
  const tid = teamId();
  const pack = teamPack(tid);
  const lang = uiIsEnglish() ? 'en' : 'fr';
  const plain = (t) => document.createTextNode(String(t || ''));
  const mine = teamList().filter((t) => !t.builtin);
  const teamSelect = () => h('select', { class: 'select', id: 'mdj-team', 'aria-label': 'Équipe à l’antenne', onchange: (e) => switchTeam(e.target.value) },
    teamList().filter((t) => t.builtin).map((t) => h('option', { value: t.id, selected: t.id === tid }, plain(t.name))),
    mine.length ? h('optgroup', { label: tr('Mes équipes') }, mine.map((t) => h('option', { value: t.id, selected: t.id === tid }, plain(t.name)))) : null);
  // La description d'une équipe livrée vient de sa fiche (mdj-equipes.js), dans la langue de l'interface.
  const teamDesc = () => h('div', { class: 'muted tiphint' }, pack ? plain(pack.desc[lang]) : 'Une de tes équipes. Tout ce que tu changes dans cet onglet est gardé avec elle.');
  const teamButtons = () => h('div', { class: 'btns' },
    h('button', { class: 'btn small', type: 'button', onclick: newTeam, title: 'Garde les animateurs, la relation, l’univers, les personnages, les voix et les souvenirs du moment sous un nouveau nom' }, 'Enregistrer comme nouvelle équipe'),
    settings.duo ? h('button', { class: 'btn small', type: 'button', onclick: swapHosts, title: 'Le coanimateur devient l’animateur principal, et inversement' }, 'Inverser les animateurs') : null,
    pack ? h('button', { class: 'btn small', type: 'button', onclick: resetTeam, title: 'Fiches, relation, univers, personnages et voix d’origine ; les souvenirs sont effacés' }, 'Remettre à neuf')
      : h('button', { class: 'btn small', type: 'button', onclick: () => deleteTeam(tid) }, 'Supprimer cette équipe'));
  const teamKeeps = () => h('div', { class: 'muted tiphint' }, 'Chaque équipe garde ses animateurs, leur relation, son univers, ses personnages, ses voix et ses souvenirs : tu les retrouves en la choisissant de nouveau.');
  const teamCard = h('div', { class: 'card teamcard' },
    h('h2', { class: 'label white' }, 'Équipe à l’antenne'),
    teamSelect(), teamDesc(), teamButtons(), teamKeeps());
  // 2.71.0 (maquette validée par Luc) : en Essentiel, l'équipe et ses animateurs en résumé, une ligne chacun ;
  // « Modifier » ouvre leurs fiches complètes (hostEdit). Les boutons de l'équipe vont dans « Plus de réglages ».
  const styleName = (id) => (HOST_STYLE_LABELS.find((x) => x[0] === id) || [id, id])[1];
  const hostRow = (who) => {
    const name = who === 'A' ? hostName : coName;
    const g = who === 'A' ? hg : cg;
    const st = who === 'A' ? settings.hostStyle : (settings.cohostStyle || 'decale');
    const part = who === 'B' ? (g === 'femme' ? 'coanimatrice' : 'coanimateur') : settings.duo && duoPossible ? 'mène le duo' : 'parle seul';
    return h('div', { class: 'hostsum' },
      h('span', { class: 'hinit', 'aria-hidden': 'true' }, rawText((name[0] || '?').toUpperCase())),
      h('div', { class: 'swtext' }, h('span', { class: 'swtitle' }, rawText(name)),
        h('span', { class: 'muted' }, g === 'femme' ? 'Une femme' : 'Un homme', ' · ', styleName(st), ' · ', part)),
      h('button', { class: 'btn small', type: 'button', 'aria-label': rawText(inLang('Modifier ' + name, 'Edit ' + name)), onclick: () => { hostEdit = true; render(); } }, 'Modifier'));
  };
  const teamSum = h('div', { class: 'card teamcard' },
    h('h2', { class: 'label white' }, 'Équipe à l’antenne'),
    teamSelect(), teamDesc(),
    hostEdit ? h('div', { class: 'btns' }, h('button', { class: 'btn small', type: 'button', onclick: () => { hostEdit = false; render(); } }, 'Refermer les fiches des animateurs'))
      : [hostRow('A'), settings.duo ? hostRow('B') : null,
        switchRow("Duo d'animateurs", duoPossible ? 'Deux animateurs qui se répondent et se chambrent' : 'Nécessite les voix Gemini (carte « Leur voix et leur ton »)', settings.duo, (v) => { settings.duo = v; saveSettings(); render(); })]);
  const teamTools = card(h('h2', { class: 'label white' }, 'Gérer l’équipe'), teamButtons(), teamKeeps());
  const voiceMoreCard = voiceMore.length ? card(h('h2', { class: 'label white' }, 'Leur voix et leur ton : le reste'), voiceMore) : null;
  // Les personnages de l'équipe (2.50) : des habitués de la station qui passent au micro sur le créneau du spécialiste
  // invité. Chaque équipe a les siens, créés ici comme les animateurs : un prénom, qui c'est, sa fiche, sa fréquence,
  // son temps au micro, sa voix. Une fiche à la fois est dépliée.
  const castRaw = castList().map(castClean).filter(Boolean);
  const castBlock = (c, i) => {
    const open = castOpen === c.key;
    const id = 'mdj-cast-' + i;
    const head = h('div', { class: 'row' },
      h('div', { class: 'swtext' },
        // Le prénom et le rôle sont des données de l'auditeur : affichés tels quels.
        h('span', { class: 'swtitle' }, c.name ? plain(c.name) : 'Sans prénom'),
        h('span', { class: 'muted' }, c.role ? plain(c.role) : 'Qui c’est ? Déplie sa fiche pour le dire.')),
      h('button', { class: 'btn small', type: 'button', 'aria-expanded': open ? 'true' : 'false', onclick: () => { castOpen = open ? '' : c.key; render(); } }, open ? 'Fermer' : 'Modifier'));
    if (!open) return h('div', { class: 'section castitem' }, head);
    const set = (patch, redraw) => { castSet(c.key, patch); if (redraw) render(); };
    const area = { height: 'auto', minHeight: '110px', padding: '8px 10px', resize: 'vertical', fontFamily: 'inherit', lineHeight: '1.4' };
    return h('div', { class: 'section castitem' }, head,
      textField(id + '-name', 'Prénom', c.name, 'ex. : Lou', (v) => set({ name: v }, true)),
      h('div', { class: 'label' }, c.name ? rawText(c.name + inLang(' est', ' is')) : 'C’est'),
      seg(GENDERS, c.gender, (g) => set({ gender: g, voice: '' }, true), 'Genre du personnage'),
      h('label', { class: 'label', for: id + '-role' }, 'Qui c’est, en quelques mots'),
      h('input', { class: 'input', id: id + '-role', type: 'text', maxlength: '120', value: c.role, placeholder: 'ex. : la serveuse du bar d’en face', onchange: (e) => set({ role: e.target.value }, true) }),
      h('label', { class: 'label', for: id + '-fiche' }, 'Sa fiche'),
      h('textarea', {
        class: 'input', id: id + '-fiche', rows: '4', maxlength: '1600', spellcheck: 'true', value: c.fiche, style: area,
        placeholder: 'Son caractère, sa façon de parler, ce qu’il ou elle aime, ce qu’on ne lui fera jamais dire…',
        onchange: (e) => set({ fiche: e.target.value })
      }),
      h('div', { class: 'muted tiphint' }, 'Tout ce que l’IA sait de lui ou d’elle : rien ne s’invente au-delà, et un secret de la fiche reste secret.'),
      h('div', { class: 'label' }, 'Il ou elle passe'),
      seg([['souvent', 'Souvent'], ['parfois', 'Parfois'], ['rare', 'Rarement']], c.freq, (v) => set({ freq: v }, true), 'Fréquence de ses visites'),
      h('div', { class: 'label' }, 'Au studio'),
      seg([['squatte', 'Squatte'], ['moment', 'Un moment'], ['peu', 'Peu de temps']], c.stay, (v) => set({ stay: v }, true), 'Temps passé au studio'),
      h('div', { class: 'muted tiphint' }, ({ souvent: 'Souvent : à peu près un passage d’invité sur deux.', parfois: 'Parfois : de temps en temps, jamais deux fois en six heures.', rare: 'Rarement : jamais deux fois en vingt heures.' })[c.freq],
        ' ', ({ squatte: 'Squatte : 45 à 75 minutes au studio.', moment: 'Un moment : 25 à 40 minutes au studio.', peu: 'Peu de temps : 10 à 20 minutes au studio.' })[c.stay],
        ' Entre son arrivée et son départ, ce personnage parle avec l’un, puis avec l’autre, ou se tait.'),
      engine === 'gemini' ? h('label', { class: 'label', for: id + '-voice' }, 'Sa voix') : null,
      engine === 'gemini' ? h('div', { class: 'voicepick' },
        geminiSelect(id + '-voice', c.voice, castVoiceOf(Object.assign({}, c, { voice: '' })), c.gender, (v) => set({ voice: v }, true), voiceCloseTo)) : null,
      accentSelect(id + '-accent', 'Son accent', c.accent, (v) => set({ accent: v }, true)),
      // 2.77.1 (Luc) : sa voix seule, sur une phrase toute faite, sans écrire d'intervention ; les boutons passent sous le menu.
      engine === 'gemini' && hasGemini ? h('div', { class: 'btns' },
        h('button', { class: 'btn small', type: 'button', disabled: !c.name, title: 'Une phrase toute faite, dite avec sa voix et sa direction : une seule demande de voix, sans intervention écrite par l’IA', 'aria-label': 'Écouter sa voix', onclick: () => testCastVoice(c.key) }, 'Écouter sa voix'),
        h('button', { class: 'btn small', type: 'button', disabled: !c.name || settings.castGuests === false, title: 'Écouter ce personnage arriver au micro', 'aria-label': 'Écouter ce personnage arriver au micro', onclick: () => demoAnnouncement('perso', c.key) }, 'Un passage')) : null,
      engine === 'gemini' ? h('div', { class: 'muted tiphint' }, 'Une voix qu’on confondrait avec celle d’un animateur (même genre, même hauteur, même tempérament) n’est pas proposée : un personnage ne doit pas sonner comme eux. En automatique, la voix suit le caractère de sa fiche et sa direction de voix. « Écouter sa voix » fait entendre une phrase toute faite (une demande de voix) ; « Un passage » écrit et joue une vraie intervention.',
        c.voice && voiceCloseTo(c.voice) ? rawText(' ' + inLang(c.voice + ', choisie avant, se confond avec la voix de ' + voiceCloseTo(c.voice) + ' : à l’antenne, c’est la voix automatique.',
          c.voice + ', chosen earlier, sounds too much like ' + voiceCloseTo(c.voice) + ': the automatic voice is used on air.')) : null) : null,
      engine === 'gemini' ? h('label', { class: 'label', for: id + '-vnote' }, 'Direction de la voix (Gemini)') : null,
      engine === 'gemini' ? h('input', { class: 'input', id: id + '-vnote', type: 'text', maxlength: '200', value: c.voiceNote, placeholder: 'ex. : voix vive, répartie rapide, accent du coin', onchange: (e) => set({ voiceNote: e.target.value }) }) : null,
      engine === 'gemini' ? null : h('div', { class: 'muted tiphint' }, 'Avec les voix Gemini (carte « Leur voix et leur ton »), chaque personnage a sa propre voix.'),
      h('div', { class: 'btns' }, h('button', { class: 'btn small', type: 'button', onclick: () => castDelete(c.key) }, 'Retirer ce personnage')));
  };
  const castCard = h('div', { class: 'card' },
    h('h2', { class: 'label white' }, 'Personnages de l’équipe'),
    h('div', { class: 'muted tiphint' }, 'Des habitués de la station qui passent parfois au micro, sur le créneau du spécialiste invité, et restent un moment au studio. Déjà venus, ils sont annoncés par leur prénom, sans être présentés à nouveau. Ils ne sont pas spécialistes de musique : ils font la conversation, à leur façon. Chaque équipe a les siens.'),
    castRaw.length ? castRaw.map(castBlock) : h('div', { class: 'muted' }, 'Pas encore de personnage dans cette équipe.'),
    h('div', { class: 'btns' },
      h('button', { class: 'btn small', type: 'button', disabled: castRaw.length >= CAST_MAX, onclick: () => { const c = castAdd(); if (c) { castOpen = c.key; render(); } } }, 'Ajouter un personnage')),
    castRaw.length ? h('div', { class: 'row' },
      h('div', { class: 'swtext' }, h('span', { class: 'swtitle' }, 'Ils passent au micro'),
        h('span', { class: 'muted' }, !guestEvery() ? 'Règle « Spécialiste invité » ailleurs que sur Jamais (onglet Émission) pour qu’ils passent.'
          : !hasKey || engine !== 'gemini' ? 'Il leur faut une clé pour les textes et les voix Gemini.'
            : 'Une visite par émission au plus, chacun à son rythme ; les autres passages restent aux spécialistes.')),
      switchBtn('Ils passent au micro', settings.castGuests !== false, (v) => { settings.castGuests = v; saveSettings(); render(); })) : null,
    // 2.70.7 : le passage éclair.
    castRaw.length ? h('div', { class: 'muted tiphint' }, 'Passage éclair : avec une clé payante (Claude, ou Gemini avec facturation) et le duo, l’un d’eux peut aussi monter le temps d’une seule intervention, une fois par émission au plus. Sa voix est demandée à part : deux ou trois demandes à Gemini au lieu d’une pour cette intervention.') : null,
    // 2.78.0 : les scènes à trois voix.
    castRaw.length ? h('div', { class: 'muted tiphint' }, 'À trois voix : avec une clé payante et le duo, l’arrivée, le départ et un moment ou deux de la visite d’un personnage se jouent à trois (deux à quatre demandes à Gemini au lieu d’une, quatre fois par visite au plus). Sinon, il parle avec un seul animateur à la fois.') : null);
  // 2.47 : la formule d'émission. Même menu que les équipes : les formules livrées, puis celles de l'auditeur.
  const fid = formulaId();
  const fpack = formulaPack(fid);
  const fmine = formulaList().filter((f) => !f.builtin);
  const formulaCard = h('div', { class: 'card teamcard' },
    h('h2', { class: 'label white' }, 'Formule d’émission'),
    h('select', { class: 'select', id: 'mdj-formula', 'aria-label': 'Formule d’émission', onchange: (e) => switchFormula(e.target.value) },
      formulaList().filter((f) => f.builtin).map((f) => h('option', { value: f.id, selected: f.id === fid }, f.name)),
      fmine.length ? h('optgroup', { label: tr('Mes formules') }, fmine.map((f) => h('option', { value: f.id, selected: f.id === fid }, plain(f.name)))) : null),
    h('div', { class: 'muted tiphint' }, fpack ? fpack.desc : 'Une de tes formules. Tout ce que tu changes dans cet onglet est gardé avec elle.'),
    h('div', { class: 'btns' },
      h('button', { class: 'btn small', type: 'button', onclick: newFormula, title: 'Garde les réglages du moment sous un nouveau nom' }, 'Enregistrer comme nouvelle formule'),
      fpack ? (formulaChanged() ? h('button', { class: 'btn small', type: 'button', onclick: resetFormula, title: 'Les réglages d’origine de cette formule' }, 'Remettre à neuf') : null)
        : h('button', { class: 'btn small', type: 'button', onclick: () => deleteFormula(fid) }, 'Supprimer cette formule')),
    h('div', { class: 'muted tiphint' }, 'Une formule garde le rythme des interventions, ce dont ils parlent, les invités, leurs choix de titres et l’habillage : tu les retrouves en la choisissant de nouveau. Une ambiance enregistrée retient la formule du moment. Ton prénom, ta ville et la grille des émissions restent les mêmes d’une formule à l’autre.'));
  return { formulaCard, teamCard, teamSum, teamTools, castCard, hostCard, coCard, loreCard, pickCard, voiceCard, voiceMoreCard, radioLangCard, uiCard, youCard, keysView, radioCards, whenMore, gamesCard, gridCard: gridCard(), themesCard: hasKey ? themesCard() : null, lectureCard, banCard, likesCard, catCard,
    logCard, backupCard: backupCard(), aboutCard, versionLine };
}

// ---------------------------------------------------------- onglet Animateurs (2.44)
// Sorti des Réglages : l'équipe à l'antenne, ses animateurs, leur univers, leurs voix et la langue de la radio.
function tabAnimateurs() {
  const body = h('div', { class: 'body' });
  const P = settingsParts();
  // Pleine page : l'équipe à gauche (son menu, ses personnages, ses voix, sa langue), puis les deux animateurs côte à
  // côte et leur univers. Panneau latéral, de haut en bas : l'équipe, les animateurs et leur univers, puis les
  // personnages (2.50), les voix et la langue.
  // 2.71.0 (maquette validée par Luc) : en Essentiel, l'équipe en résumé (« Modifier » ouvre les fiches), leur voix et
  // leur ton, et le reste dans « Plus de réglages ».
  if (essentiel()) {
    const more = foldCard('anim-more', 'Plus de réglages', 'Gérer l’équipe, personnages, univers et lieu de la station, bruitages et chant, distance au micro, langue de la radio',
      () => [P.teamTools, P.castCard, P.loreCard, P.voiceMoreCard, P.radioLangCard]);
    const hosts = hostEdit ? [P.hostCard, P.coCard] : null;
    if (isFull()) append(body, [levelBar(), cols([P.teamSum, hosts], [P.voiceCard, more])]);
    else append(body, [levelBar(), P.teamSum, hosts, P.voiceCard, more]);
    return [body];
  }
  if (isFull()) append(body, [levelBar(), cols([P.teamCard, P.castCard, P.voiceCard, P.radioLangCard], [P.hostCard, P.coCard ? null : P.loreCard], P.coCard ? [P.coCard, P.loreCard] : null)]);
  else append(body, [levelBar(), P.teamCard, P.hostCard, P.loreCard, P.castCard, P.voiceCard, P.radioLangCard]);
  return [body];
}

// ---------------------------------------------------------- onglet Émission (2.47)
// Sorti des Réglages : la formule d'émission, puis tout ce qu'elle garde (quand ils parlent, de quoi, qui passe,
// l'habillage, les choix des animateurs), et la grille des émissions.
function tabEmission() {
  const body = h('div', { class: 'body' });
  const P = settingsParts();
  // Pleine page : trois colonnes. Panneau latéral : dans l'ordre de lecture (formule, quand, quoi, qui), la grille à la fin.
  // 2.52 : les familles de thèmes, juste après « De quoi ils parlent ».
  // 2.71.0 : en Essentiel, la formule, quand ils parlent (l'essentiel), les jeux, qui passe au studio et l'habillage ;
  // le reste dans « Plus de réglages ».
  if (essentiel()) {
    const more = foldCard('emi-more', 'Plus de réglages', 'Le rythme des annonces, de quoi ils parlent (les parts, paroles, concerts), le choix des animateurs, les créations de l’IA, la grille des émissions',
      () => [P.whenMore, P.radioCards[1], P.pickCard, P.themesCard, P.gridCard]);
    if (isFull()) append(body, [levelBar(), cols([P.formulaCard, P.radioCards[0]], [P.gamesCard, P.radioCards[2]], [P.radioCards[3], more])]);
    else append(body, [levelBar(), P.formulaCard, P.radioCards[0], P.gamesCard, P.radioCards[2], P.radioCards[3], more]);
    return [body];
  }
  if (isFull()) append(body, [levelBar(), cols([P.formulaCard, P.radioCards[0], P.pickCard], [P.radioCards[1], P.themesCard, P.radioCards[2]], [P.radioCards[3], P.gridCard])]);
  else append(body, [levelBar(), P.formulaCard, P.radioCards[0], P.radioCards[1], P.themesCard, P.radioCards[2], P.pickCard, P.radioCards[3], P.gridCard]);
  return [body];
}

// ---------------------------------------------------------- onglet Réglages
// Quatre rubriques (l'émission a son onglet depuis la 2.47) : le même menu en pleine page, à gauche, et en panneau
// latéral, en haut.
function tabReglages() {
  const body = h('div', { class: 'body' });
  const P = settingsParts();
  const S = soundParts();
  // 2.71.0 (revue de l'ergonomie) : « IA et clés » en premier ; « Toi » (prénom, ville de la météo) dans Général.
  const groups = [
    ['cles', 'IA et clés', 'Claude, Gemini, puissance, sources', () => P.keysView],
    ['son', 'Son', 'Fondu, égaliseur, tempo',
      () => [cols([colTitle('Enchaînements'), S.fadeCard, S.silenceCard, S.tempoCard], [colTitle('Couleur du son'), S.eqCard]), h('div', { class: 'btns' }, S.resetBtn)]],
    ['lecture', 'Lecture et bibliothèque', "Priorité, liste noire, J'aime, catalogue",
      () => cols([P.lectureCard, P.banCard], [P.likesCard, P.catCard])],
    ['general', 'Général', 'Thème, langue, toi, journal, sauvegarde, à propos',
      () => cols([P.uiCard, P.youCard, P.aboutCard], [ytCheckCard(), P.logCard, P.backupCard])]
  ];
  const cur = groups.find((g) => g[0] === regTab) || groups[0];
  const nav = h('nav', { class: 'subnav', 'aria-label': 'Rubriques des réglages' },
    groups.map((g) => h('button', {
      type: 'button', class: g[0] === cur[0] ? 'on' : '', 'aria-current': g[0] === cur[0] ? 'page' : null,
      onclick: () => { regTab = g[0]; panelEl.dataset.tab = ''; render(); }
    }, h('span', null, g[1]), h('span', { class: 'hint' }, g[2]))),
    h('div', { class: 'navfoot' }, P.versionLine));
  append(body, h('div', { class: 'regwrap' }, nav, h('div', { class: 'regmain' }, h('h2', { class: 'regtitle' }, cur[1]), cur[3]())));
  return [body];
}

// ---------------------------------------------------------- créations de l'IA (2.52, 2.57)
// La carte de l'onglet Émission : ce qui se repose, le réglage « Nouvelles créations de l'IA », ce que l'IA a créé
// (familles, sujets, valeurs de cases ; 2.57 : dynamiques, variantes, retours à la musique), à accepter, renommer ou
// modifier, fusionner ou retirer. open : la liste des familles dépliée ; fam : la famille dépliée (une à la fois) ;
// rename : la famille de l'IA en cours de renommage ; play : la façon de jouer dépliée ; edit : la création en cours
// de modification (« d|texte »).
const themeUi = { open: false, fam: '', rename: '', play: false, edit: '' };
const MADE_SHOWN = { d: 'Dynamiques de dialogue', t: 'Variantes de sujet', p: 'Retours à la musique' };
const madeBaseCount = (what) => (what === 'd' ? DYNAMICS.length : what === 't' ? [].concat(...Object.values(TOPIC_TWISTS)).length : CHAT_PIVOTS.length);
// Les sujets des listes livrées qui appartiennent à une famille (pour la montrer dépliée).
function themeBaseSubjects(id) {
  const out = [];
  const add = (list, key) => { for (const t of list) if (subjectFams(t, key).includes(id) && !out.includes(t)) out.push(t); };
  for (const k of Object.keys(CHAT_TOPICS)) add(CHAT_TOPICS[k], k);
  for (const k of Object.keys(CHAT_POOL)) add(CHAT_POOL[k], k);
  for (const k of Object.keys(ANGLE_TOPICS)) add(ANGLE_TOPICS[k], k);
  return out;
}
const themeShown = (t) => String(t).replace(/\{[a-z_]+\}/g, '…');
function themesCard() {
  const en = uiIsEnglish();
  const mode = themeMode();
  const counts = themeCounts();
  const rest = themeResting(session || null, Date.now());
  const fams = themeFamilies();
  const ai = fams.filter((f) => !f.base);
  const pending = ai.filter((f) => f.status !== 'ok');
  const nameOf = (f) => rawText(f.base ? (en ? f.en : f.name) : f.name);
  const undoable = (msg, fn) => {
    const snap = themeSnapshot();
    fn();
    render();
    toast(msg, { label: 'Annuler', fn: () => { themeRestore(snap); render(); } }, 8000);
  };
  const MODE_NOTE = {
    off: 'De temps en temps, l’IA invente elle-même son sujet (carte blanche), dans les familles existantes. Rien de ce qu’elle invente n’est gardé, et elle n’invente pas la façon de jouer.',
    review: 'En carte blanche, l’IA peut inventer un sujet, une valeur (une destination, un loisir…), une famille entière, ou la façon de jouer : une dynamique de dialogue, une variante, une façon de revenir à la musique. Les sujets et les valeurs sont gardés tout de suite ; une nouvelle famille et la façon de jouer attendent ton accord, ici.',
    free: 'En carte blanche, l’IA peut inventer un sujet, une valeur (une destination, un loisir…), une famille entière, ou la façon de jouer : une dynamique de dialogue, une variante, une façon de revenir à la musique. Tout est gardé tout de suite. Tu peux retirer ce qu’elle a créé, ici.'
  };
  const nSubj = themeStore.subjects.length;
  const nVal = Object.values(themeStore.slots || {}).reduce((n, l) => n + l.length, 0);
  const summary = en
    ? fams.length + ' families' + (ai.length ? ' · ' + ai.length + ' created by the AI' + (pending.length ? ', ' + pending.length + ' awaiting approval' : '') : '') +
      (nSubj || nVal ? ' · ' + nSubj + ' topic' + (nSubj === 1 ? '' : 's') + ' and ' + nVal + ' value' + (nVal === 1 ? '' : 's') + ' invented' : '') + '.'
    : fams.length + ' familles' + (ai.length ? ' · ' + ai.length + ' créée' + (ai.length > 1 ? 's' : '') + ' par l’IA' + (pending.length ? ', dont ' + pending.length + ' à valider' : '') : '') +
      (nSubj || nVal ? ' · ' + nSubj + ' sujet' + (nSubj > 1 ? 's' : '') + ' et ' + nVal + ' valeur' + (nVal > 1 ? 's' : '') + ' inventé' + (nSubj + nVal > 1 ? 's' : '') : '') + '.';
  // Une famille de l'IA : ses boutons (accepter, renommer, fusionner, retirer).
  const aiTools = (f) => {
    if (themeUi.rename === f.id) {
      const input = h('input', { class: 'input', type: 'text', maxlength: '40', value: f.name, 'aria-label': 'Nouveau nom de la famille' });
      return h('div', { class: 'btns' }, input,
        h('button', { class: 'btn small', type: 'button', onclick: () => { if (themeRename(f.id, input.value)) { themeUi.rename = ''; render(); } else toast('Un nom de trois lettres au moins.'); } }, 'Enregistrer'),
        h('button', { class: 'btn small', type: 'button', onclick: () => { themeUi.rename = ''; render(); } }, 'Garder ce nom'));
    }
    const others = fams.filter((x) => x.id !== f.id);
    const select = h('select', { class: 'input', 'aria-label': 'Fusionner avec la famille' }, others.map((x) => h('option', { value: x.id }, nameOf(x))));
    return h('div', { class: 'section', style: { gap: '6px' } },
      f.desc ? h('div', { class: 'muted' }, rawText(f.desc)) : null,
      h('div', { class: 'btns' },
        f.status !== 'ok' ? h('button', { class: 'btn small', type: 'button', onclick: () => { themeAccept(f.id); render(); } }, 'Accepter') : null,
        h('button', { class: 'btn small', type: 'button', onclick: () => { themeUi.rename = f.id; render(); } }, 'Renommer'),
        h('button', { class: 'btn small', type: 'button', onclick: () => undoable('Famille retirée : l’IA ne la recréera pas.', () => themeRemove(f.id)) }, 'Retirer')),
      others.length ? h('div', { class: 'btns' }, select,
        h('button', { class: 'btn small', type: 'button', title: 'Ses sujets et ses passages rejoignent l’autre famille',
          onclick: () => undoable('Familles fusionnées.', () => themeMerge(f.id, select.value)) }, 'Fusionner')) : null);
  };
  // Une ligne par famille ; dépliée, ses sujets (ceux inventés par l'IA se retirent un par un).
  const famRow = (f) => {
    const n = counts[f.id] || 0;
    const open = themeUi.fam === f.id;
    const head = h('button', {
      class: 'btn small', type: 'button', 'aria-expanded': open ? 'true' : 'false', style: { justifyContent: 'flex-start', textAlign: 'left', flex: '1', minWidth: '0' },
      onclick: () => { themeUi.fam = open ? '' : f.id; render(); }
    }, nameOf(f));
    const tags = [];
    if (!f.base) tags.push(pill(f.status === 'ok' ? 'IA' : 'IA, à valider'));
    if (rest.has(f.id)) tags.push(pill('au repos'));
    const passes = h('span', { class: 'muted', style: { flex: 'none' } }, en ? n + ' on air' : n + ' passage' + (n > 1 ? 's' : ''));
    const row = h('div', { style: { display: 'flex', gap: '8px', alignItems: 'center' } }, head, tags, passes);
    if (!open) return row;
    const mine = themeStore.subjects.filter((x) => x.f.includes(f.id));
    const base = f.base ? themeBaseSubjects(f.id) : [];
    return h('div', { class: 'section', style: { gap: '6px' } }, row,
      !f.base ? aiTools(f) : null,
      base.length ? h('div', { class: 'muted' }, rawText(base.slice(0, 40).map(themeShown).join(' · ') + (base.length > 40 ? ' …' : ''))) : null,
      mine.length ? h('div', { class: 'label' }, 'Sujets inventés par l’IA') : null,
      mine.map((x) => h('div', { style: { display: 'flex', gap: '8px', alignItems: 'center' } },
        h('span', { class: 'muted', style: { flex: '1', minWidth: '0' } }, rawText(x.t)),
        h('button', {
          class: 'btn small', type: 'button', title: 'Retirer ce sujet', 'aria-label': 'Retirer ce sujet', style: { flex: 'none', height: '26px', minWidth: '26px', padding: '0 8px' },
          onclick: () => { themeRemoveSubject(x.t); render(); }
        }, '×'))),
      !base.length && !mine.length ? h('div', { class: 'muted' }, 'Pas encore de sujet dans cette famille.') : null);
  };
  const values = Object.keys(themeStore.slots || {}).filter((k) => (themeStore.slots[k] || []).length);
  // 2.57 : la façon de jouer inventée par l'IA. Une création : son texte, et ses boutons (accepter, modifier, retirer).
  const madeAll = ['d', 't', 'p'].map((w) => ({ w, list: madeList(w) }));
  const madePending = [].concat(...madeAll.map((x) => x.list.filter((y) => y.status !== 'ok').map((y) => ({ w: x.w, x: y }))));
  const madeRow = (w, x) => {
    const key = w + '|' + x.t;
    if (themeUi.edit === key) {
      const input = h('input', { class: 'input', type: 'text', maxlength: String(MADE_KINDS[w].len), value: x.t, 'aria-label': 'Nouveau texte' });
      return h('div', { class: 'section', style: { gap: '4px' } }, input, h('div', { class: 'btns' },
        h('button', { class: 'btn small', type: 'button', onclick: () => { if (madeEdit(w, x.t, input.value)) { themeUi.edit = ''; render(); } else toast(inLang('Entre ' + MADE_KINDS[w].min + ' et ' + MADE_KINDS[w].len + ' caractères, et pas un doublon.', 'Between ' + MADE_KINDS[w].min + ' and ' + MADE_KINDS[w].len + ' characters, and not a duplicate.')); } }, 'Enregistrer'),
        h('button', { class: 'btn small', type: 'button', onclick: () => { themeUi.edit = ''; render(); } }, 'Garder ce texte')));
    }
    return h('div', { class: 'section', style: { gap: '4px' } },
      h('div', { style: { display: 'flex', gap: '8px', alignItems: 'center' } },
        h('span', { class: 'muted', style: { flex: '1', minWidth: '0' } }, rawText(x.t)), x.status !== 'ok' ? pill('à valider') : null),
      h('div', { class: 'btns' },
        x.status !== 'ok' ? h('button', { class: 'btn small', type: 'button', onclick: () => { madeAccept(w, x.t); render(); } }, 'Accepter') : null,
        h('button', { class: 'btn small', type: 'button', onclick: () => { themeUi.edit = key; render(); } }, 'Modifier'),
        h('button', { class: 'btn small', type: 'button', onclick: () => undoable('Retiré : l’IA ne le réinventera pas.', () => madeRemove(w, x.t)) }, 'Retirer')));
  };
  const nMade = madeAll.reduce((n, x) => n + x.list.length, 0);
  const playSummary = !nMade ? '' : en
    ? 'Way of playing invented by the AI: ' + madeAll.map((x) => x.list.length + ' ' + (x.list.length === 1 ? { d: 'dynamic', t: 'variant', p: 'way back to the music' } : { d: 'dynamics', t: 'variants', p: 'ways back to the music' })[x.w]).join(', ') +
      (madePending.length ? ' (' + madePending.length + ' awaiting approval)' : '') + '.'
    : 'Façon de jouer inventée par l’IA : ' + madeAll.map((x) => x.list.length + ' ' + ({ d: 'dynamique', t: 'variante', p: 'retour à la musique' })[x.w].replace(/^(\S+)/, (m) => m + (x.list.length > 1 ? 's' : ''))).join(', ') +
      (madePending.length ? ' (dont ' + madePending.length + ' à valider)' : '') + '.';
  return card(h('h2', { class: 'label white' }, 'Créations de l’IA'),
    h('div', { class: 'muted tiphint' }, 'De temps en temps, l’IA invente elle-même : un sujet, une valeur (une destination, un loisir…), une famille de thèmes, une dynamique de dialogue, une variante de sujet ou une façon de revenir à la musique. Ce réglage dit ce qu’elle peut en garder.'),
    h('div', { class: 'label' }, 'Nouvelles créations de l’IA'),
    seg([['off', 'Jamais'], ['review', 'À valider'], ['free', 'Libre']], mode, (id) => { settings.themeCreate = id; saveSettings(); render(); }, 'Nouvelles créations de l’IA'),
    h('div', { class: 'muted tiphint' }, MODE_NOTE[mode]),
    h('div', { class: 'muted' }, rawText(summary)),
    playSummary ? h('div', { class: 'muted' }, rawText(playSummary)) : null,
    pending.length || madePending.length ? h('div', { class: 'section', style: { gap: '6px' } },
      h('div', { class: 'label' }, 'À valider'),
      pending.map((f) => h('div', { class: 'section', style: { gap: '4px' } }, h('div', { class: 'swtitle' }, rawText(f.name)), aiTools(f))),
      madePending.map((y) => h('div', { class: 'section', style: { gap: '4px' } }, h('div', { class: 'swtitle' }, MADE_SHOWN[y.w]), madeRow(y.w, y.x)))) : null,
    h('div', { class: 'label' }, 'Familles de thèmes'),
    h('div', { class: 'muted tiphint' }, 'Chaque sujet, chaque élément de l’univers et chaque détail des fiches appartient à une famille (les boissons chaudes, le studio, les voyages…). Une famille qui vient de passer à l’antenne se repose une heure, et toute l’émission pour les personnages, l’intrigue et les légendes de la station, et pour les pieds et les chaussures : les animateurs n’y reviennent pas, même par un détour.'),
    h('div', { class: 'btns' }, h('button', {
      class: 'btn small', type: 'button', 'aria-expanded': themeUi.open ? 'true' : 'false',
      onclick: () => { themeUi.open = !themeUi.open; render(); }
    }, themeUi.open ? 'Masquer les familles' : 'Voir les familles')),
    themeUi.open ? THEME_GROUPS.concat([['ia', 'Créées par l’IA', 'Created by the AI']]).map(([g, fr, enName]) => {
      const list = fams.filter((f) => f.g === g);
      if (!list.length) return null;
      return h('div', { class: 'section', style: { gap: '6px' } }, h('div', { class: 'label' }, rawText(en ? enName : fr)), list.map(famRow));
    }) : null,
    themeUi.open && values.length ? h('div', { class: 'section', style: { gap: '6px' } },
      h('div', { class: 'label' }, 'Valeurs inventées par l’IA'),
      values.map((k) => themeStore.slots[k].map((x) => h('div', { style: { display: 'flex', gap: '8px', alignItems: 'center' } },
        h('span', { class: 'muted', style: { flex: '1', minWidth: '0' } }, rawText(x.v)),
        h('button', {
          class: 'btn small', type: 'button', title: 'Retirer cette valeur', 'aria-label': 'Retirer cette valeur', style: { flex: 'none', height: '26px', minWidth: '26px', padding: '0 8px' },
          onclick: () => { themeRemoveValue(k, x.v); render(); }
        }, '×'))))) : null,
    // 2.57 : la façon de jouer, liste de départ et créations de l'IA.
    h('div', { class: 'label' }, 'Façon de jouer'),
    h('div', { class: 'muted tiphint' }, 'Les dynamiques (comment ils jouent un dialogue : complices, taquins, mauvaise foi…), les variantes (le petit détail qui change un sujet : « c’est arrivé aujourd’hui même ») et les façons de revenir à la musique. Une fois sur douze, l’IA en invente une, une de chaque sorte au plus par émission ; Mood DJ écarte une copie, un motif déjà épuisé ou un texte trop long. Au plus 20 dynamiques, 30 variantes et 20 retours inventés.'),
    h('div', { class: 'btns' }, h('button', {
      class: 'btn small', type: 'button', 'aria-expanded': themeUi.play ? 'true' : 'false',
      onclick: () => { themeUi.play = !themeUi.play; render(); }
    }, themeUi.play ? 'Masquer la façon de jouer' : 'Voir la façon de jouer')),
    themeUi.play ? madeAll.map((x) => h('div', { class: 'section', style: { gap: '6px' } },
      h('div', { class: 'label' }, MADE_SHOWN[x.w]),
      h('div', { class: 'muted' }, rawText(en ? madeBaseCount(x.w) + ' to start with · ' + x.list.length + ' invented by the AI' : madeBaseCount(x.w) + ' de départ · ' + x.list.length + ' inventé' + (x.list.length > 1 ? 's' : '') + ' par l’IA')),
      x.list.map((y) => madeRow(x.w, y)))) : null);
}
