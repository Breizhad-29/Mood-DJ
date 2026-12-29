'use strict';
// 2.60.0 : les jeux des animateurs. Jusqu'ici, la part « jeux » ne contenait que des vrai ou faux (pari, question
// en deux temps, express) : Luc les trouvait redondants (4 décembre). Six autres jeux s'y ajoutent. Comme pour le vrai
// ou faux, c'est Mood DJ qui décide de l'issue (qui gagne, à quel indice on trouve, où est la bonne réponse) ; la
// bonne réponse vient des fiches, et quand la fiche donne le fait en clair (année, origine, membres, durée), Mood DJ
// le lit lui-même et le donne à l'IA, qui n'a plus qu'à jouer la scène.
// Un jeu ne revient pas avant que deux autres soient passés ; les jeux se cochent dans l'onglet Émission.

const GAMES = [
  { id: 'vraifaux', name: 'Vrai ou faux', en: 'True or false', rub: 'Vrai ou faux',
    duo: "Un vrai ou faux express sur le titre suivant ou son artiste, tiré des fiches : l'un affirme, l'autre parie, et la réponse tombe tout de suite (détails plus bas) ; puis ils lancent le titre.",
    solo: "Un vrai ou faux express sur le titre suivant ou son artiste, tiré des fiches, posé aux auditeurs : la réponse tombe après une courte pause (détails plus bas) ; puis annonce le titre." },
  { id: 'annee', name: 'Devine l’année', en: 'Guess the year', rub: 'Devine l’année',
    duo: "Un jeu : l'un fait deviner à l'autre l'année de sortie du titre suivant, en répondant « plus tôt » ou « plus tard » (détails plus bas) ; puis ils lancent le titre.",
    solo: "Un jeu posé aux auditeurs : deviner l'année de sortie du titre suivant, avec un indice (détails plus bas) ; puis annonce le titre." },
  { id: 'quichante', name: 'Qui chante ?', en: 'Who sings?', rub: 'Qui chante ?',
    // 2.74.1 (journal de Luc du 14 décembre, 23 h 19 : les trois indices d'un coup, celui qui répond marque le point sans
    // dire le nom, et l'autre donne la réponse en lançant le titre) : un indice à la fois, et celui qui trouve dit le nom.
    duo: "Un jeu : l'un fait deviner à l'autre l'artiste du titre suivant, un indice à la fois, du plus difficile au plus facile (détails plus bas) ; celui qui trouve dit le nom lui-même, puis ils lancent le titre.",
    solo: "Un jeu posé aux auditeurs : deviner l'artiste du titre suivant en trois indices tirés des fiches, du plus difficile au plus facile (détails plus bas) ; la réponse, c'est le titre lancé." },
  { id: 'qcm', name: 'Trois réponses', en: 'Three answers', rub: 'La question à trois réponses',
    duo: "Un jeu : une question sur le titre suivant ou son artiste, tirée des fiches, avec trois réponses au choix ; l'autre choisit (détails plus bas) ; puis ils lancent le titre.",
    solo: "Un jeu posé aux auditeurs : une question sur le titre suivant ou son artiste, tirée des fiches, avec trois réponses au choix, puis la bonne après une courte pause (détails plus bas) ; puis annonce le titre." },
  { id: 'intrus', name: 'L’intrus', en: 'Odd one out', rub: 'L’intrus',
    duo: "Un jeu : quatre musiciens, dont un n'a jamais joué dans le groupe suivant ; l'autre doit trouver l'intrus (détails plus bas) ; puis ils lancent le titre.",
    solo: "Un jeu posé aux auditeurs : quatre musiciens, dont un n'a jamais joué dans le groupe suivant ; l'intrus est donné après une courte pause (détails plus bas) ; puis annonce le titre." },
  { id: 'duel', name: 'Le duel', en: 'The duel', rub: 'Le duel',
    duo: "Un jeu : le titre qu'on vient d'écouter contre celui qui arrive, lequel est le plus long ? L'autre tranche (détails plus bas) ; puis ils lancent le titre.",
    solo: "Un jeu posé aux auditeurs : le titre qu'on vient d'écouter contre celui qui arrive, lequel est le plus long ? Réponse après une courte pause (détails plus bas) ; puis annonce le titre." },
  { id: 'origine', name: 'D’où ils viennent ?', en: 'Where are they from?', rub: 'D’où ils viennent ?',
    duo: "Un jeu : d'où vient l'artiste du titre suivant ? Trois lieux au choix, un seul est le bon ; l'autre choisit (détails plus bas) ; puis ils lancent le titre.",
    solo: "Un jeu posé aux auditeurs : d'où vient l'artiste du titre suivant ? Trois lieux au choix, la bonne réponse après une courte pause (détails plus bas) ; puis annonce le titre." },
  // 2.77.0 (Luc, 16 décembre : « ajouter des jeux… une énormité d'options ») : quatre jeux de plus.
  { id: 'avant', name: 'Avant la gloire', en: 'Before fame', rub: 'Avant la gloire',
    duo: "Un jeu : à part la musique, quel métier a exercé l'artiste du titre suivant ? Trois réponses au choix, une seule vraie, tirée des fiches ; l'autre choisit (détails plus bas) ; puis ils lancent le titre.",
    solo: "Un jeu posé aux auditeurs : à part la musique, quel métier a exercé l'artiste du titre suivant ? Trois réponses au choix, la vraie après une courte pause (détails plus bas) ; puis annonce le titre." },
  { id: 'motpourmot', name: 'Mot pour mot', en: 'Word for word', rub: 'Mot pour mot',
    duo: "Un jeu : l'un traduit au pied de la lettre, en français, le titre du morceau suivant ; l'autre doit retrouver le vrai titre (détails plus bas) ; puis ils lancent le titre.",
    solo: "Un jeu posé aux auditeurs : le titre du morceau suivant, traduit au pied de la lettre en français ; le vrai titre tombe après une courte pause (détails plus bas) ; puis annonce-le." },
  { id: 'plusmoins', name: 'Plus ou moins', en: 'Higher or lower', rub: 'Plus ou moins',
    duo: "Un jeu : l'un fait deviner un nombre sur le titre suivant ou son groupe, en répondant seulement « plus » ou « moins » (détails plus bas) ; puis ils lancent le titre.",
    solo: "Un jeu posé aux auditeurs : un nombre à deviner sur le titre suivant ou son groupe, avec un indice, puis la réponse (détails plus bas) ; puis annonce le titre." },
  { id: 'mythe', name: 'Mythe ou réalité', en: 'Myth or fact', rub: 'Mythe ou réalité',
    duo: "Un jeu : l'un raconte une histoire étonnante sur l'artiste ou le titre suivant ; l'autre dit si c'est un mythe ou la réalité (détails plus bas) ; puis ils lancent le titre.",
    solo: "Un jeu posé aux auditeurs : une histoire étonnante sur l'artiste ou le titre suivant, mythe ou réalité ? La réponse après une courte pause (détails plus bas) ; puis annonce le titre." }
];
const GAME_IDS = GAMES.map((g) => g.id);
const gameById = (id) => GAMES.find((g) => g.id === id) || GAMES[0];
// Les jeux cochés (tous par défaut). Un réglage vide ou abîmé vaut « tous ».
function gamesOn() {
  const g = Array.isArray(settings.gameList) ? settings.gameList.filter((x) => GAME_IDS.includes(x)) : [];
  return g.length ? g : GAME_IDS.slice();
}

// ------------------------------------------------------------------ ce que Mood DJ lit lui-même dans une fiche
// Les étiquettes viennent de background.js (MusicBrainz) : « Première sortie : 1978-05-12. », « Groupe formé en
// 1973 (Sydney, Australie) », « Originaire de : Sydney, Australie. », « Membres principaux : Angus Young (guitare) ; … ».
function factYear(text) {
  const m = String(text || '').match(/Première sortie : [^\n]*?\b(1[89]\d\d|20[0-4]\d)\b/);
  return m ? Number(m[1]) : 0;
}
function factOrigin(text) {
  const t = String(text || '');
  let m = t.match(/Originaire de : ([^\n.]{3,80})\./);
  if (m) return m[1].trim();
  m = t.match(/(?:Groupe|Artiste)[^\n]{0,40}? (?:formé|né|née)[^\n(]{0,30}\(([^)\n]{3,80})\)/);
  return m ? m[1].trim() : '';
}
function factMembers(text) {
  const m = String(text || '').match(/Membres principaux : ([^\n]+?)(?: \(et d'autres\))?\.(?:\n|$)/);
  if (!m) return [];
  const seen = new Set();
  return m[1].split(' ; ').map((x) => x.replace(/\s*\([^)]*\)\s*$/, '').trim())
    .filter((x) => x.length >= 3 && x.length <= 40 && !seen.has(x.toLowerCase()) && seen.add(x.toLowerCase()));
}
// 2.77.0 : un autre métier que la musique, d'après Wikidata (« métiers : chanteur, guitariste, boxeur »). Les métiers de
// la musique, du spectacle et ceux qu'on exerce souvent après la gloire (acteur, animateur, écrivain…) ne comptent pas.
const MUSIC_JOB = /chant|musici|guitar|compos|auteur|interpr|parolier|batteu|bassist|pianist|rappeu|jockey|\bdj\b|producteu|artiste|violon|clavi|saxo|trompet|arrangeu|enregistr|musique|son\b|acteu|actric|comédi|animat|télé|personnalit|affaires|entrepreneu|philanthrop|militant|écrivain|romanci|scénari|réalisat|danseu|chorégraph|poète|singer|songwriter|musician|guitarist|drummer|bassist|pianist|rapper|producer|composer|lyricist|vocalist|actor|actress|presenter|writer|dancer/i;
function factBefore(text) {
  const m = String(text || '').match(/métiers : ([^;\n]+)/);
  if (!m) return '';
  const jobs = m[1].split(',').map((x) => x.trim()).filter((x) => x.length >= 3 && x.length <= 40 && !MUSIC_JOB.test(x));
  return jobs[0] || '';
}
// 2.77.0 : un titre en anglais d'au moins deux mots (« Mot pour mot » : traduit au pied de la lettre).
const EN_SMALL = /\b(the|a|an|my|your|you|i|me|i'm|we|of|in|on|to|for|with|love|don't|it's|is|are|be|all|so|baby|night|girl|man|heart|time|go|got|gotta)\b/i;
const FR_SMALL = /\b(le|la|les|des|une|est|et|mon|ma|tes|pour|avec|dans|sur|qui|que|je|tu|il|elle|nous|vous)\b/i;
function englishTitle(title) {
  const t = String(title || '').replace(/[([][^)\]]*[)\]]/g, ' ').replace(/\s+/g, ' ').trim();
  const words = t.split(' ').filter(Boolean);
  return words.length >= 2 && words.length <= 9 && /^[A-Za-z0-9'’!?.,&\- ]+$/.test(t) && EN_SMALL.test(t) && !FR_SMALL.test(t) ? t : '';
}
// 2.77.0 : un nombre à faire deviner (« Plus ou moins »), lu dans la fiche ou dans les données du titre.
function plusMoinsValue(cur, nx, facts) {
  const f = String(facts || '');
  const out = [];
  const dur = Math.round(Number(nx && (nx.duration || nx.listedDur)) || 0);
  if (dur >= 90 && dur <= 900) out.push({ what: 'la durée du titre suivant, en minutes et secondes', value: dur, kind: 'duree' });
  const formed = f.match(/(?:Groupe formé en|formation : )\s*(1[89]\d\d|20[0-4]\d)/);
  if (formed) out.push({ what: "l'année de formation du groupe", value: Number(formed[1]), kind: 'annee' });
  const mem = factMembers(f).length;
  if (mem >= 3 && mem <= 12) out.push({ what: 'le nombre de membres principaux du groupe (fiche)', value: mem, kind: 'nombre' });
  return out.length ? pick(out) : null;
}
// Des intrus de secours, quand le titre d'avant n'en fournit pas : des musiciens connus, avec leur groupe.
const INTRUS_SPARE = {
  rock: [['Dave Grohl', 'Foo Fighters'], ['Slash', "Guns N' Roses"], ['Flea', 'Red Hot Chili Peppers'], ['The Edge', 'U2'], ['Brian May', 'Queen'], ['Matt Bellamy', 'Muse'], ['Jack White', 'The White Stripes'], ['Lars Ulrich', 'Metallica'], ['Keith Richards', 'The Rolling Stones'], ['Thom Yorke', 'Radiohead']],
  pop: [['Chris Martin', 'Coldplay'], ['Adam Levine', 'Maroon 5'], ['Brandon Flowers', 'The Killers'], ['Dan Reynolds', 'Imagine Dragons'], ['Bono', 'U2'], ['Freddie Mercury', 'Queen']],
  autre: [['Paul McCartney', 'The Beatles'], ['Mick Jagger', 'The Rolling Stones'], ['Dave Grohl', 'Foo Fighters'], ['Chris Martin', 'Coldplay'], ['Bono', 'U2'], ['Flea', 'Red Hot Chili Peppers']]
};
const fmtDur = (sec) => Math.floor(sec / 60) + ' min ' + String(Math.round(sec % 60)).padStart(2, '0');

// Le temps de lire la fiche du titre d'avant (souvent déjà en cache) : pour l'intrus, un vrai musicien d'un autre groupe.
async function intrusFrom(s, cur, nx, facts) {
  const lower = String(facts || '').toLowerCase();
  const ok = (name, band) => name && !lower.includes(String(name).toLowerCase()) && C.artistKey(band || '') !== C.artistKey(nx.artist);
  if (cur && cur.artist && C.artistKey(cur.artist) !== C.artistKey(nx.artist)) {
    try {
      const f = await withTimeout(factsFor(cur, { concerts: false }), 4000);
      const mem = factMembers(f && f.text).filter((x) => ok(x, cur.artist));
      if (mem.length) return { name: pick(mem), band: cur.artist };
    } catch (e) { /* pas de fiche à temps : un intrus de secours */ }
  }
  const style = String(nx.style || (s.sel && s.sel.style) || '').split(',')[0];
  const list = (INTRUS_SPARE[style] || INTRUS_SPARE.autre).filter(([n, b]) => ok(n, b));
  if (!list.length) return null;
  const [name, band] = pick(list);
  return { name, band };
}

// Les jeux possibles pour ce titre, d'après ce que la fiche contient.
function gamesPossible(cur, nx, facts) {
  const f = String(facts || '');
  const rich = f.length > 200;
  const out = [];
  if (f.trim()) out.push('vraifaux', 'qcm');
  if (factYear(f)) out.push('annee');
  if (rich && (factOrigin(f) || factYear(f) || /formé en|né en|née en/.test(f))) out.push('quichante');
  if (factMembers(f).length >= 3) out.push('intrus');
  const a = Number(cur && (cur.duration || cur.listedDur)) || 0;
  const b = Number(nx && (nx.duration || nx.listedDur)) || 0;
  if (cur && a > 60 && b > 60 && Math.abs(a - b) >= 8 && cur.title !== nx.title) out.push('duel');
  if (factOrigin(f)) out.push('origine');
  // 2.77.0
  if (factBefore(f)) out.push('avant');
  if (nx && englishTitle(nx.title)) out.push('motpourmot');
  if (plusMoinsValue(cur, nx, f)) out.push('plusmoins');
  if (f.length > 400) out.push('mythe');
  return out;
}

// Le jeu de cette fois : parmi les jeux cochés et possibles, jamais un des deux derniers (sauf s'il n'y a que lui).
function pickGame(s, possible) {
  const on = gamesOn().filter((g) => possible.includes(g));
  if (!on.length) return null;
  const last = (s.variety && s.variety.gamesLast) || [];
  const fresh = on.filter((g) => !last.includes(g));
  return pick(fresh.length ? fresh : on);
}
function noteGame(s, id) {
  const v = s.variety || (s.variety = {});
  v.gamesLast = (v.gamesLast || []).concat([id]).slice(-2);
}

// L'issue du jeu, tirée par Mood DJ. duo : l'un pose le jeu, l'autre joue (2.74.2 : à tour de rôle). Le score de la
// soirée et les gages suivent les mêmes règles.
async function buildGame(s, cur, nx, facts, duo, asker) {
  const id = pickGame(s, gamesPossible(cur, nx, facts));
  if (!id) return null;
  // 2.74.2 : celui qui pose (A ou B, à tour de rôle).
  const ask = duo && asker === 'B' ? 'B' : 'A';
  const won = duo ? drawWin(ask) : Math.random() < 0.5;
  const base = { game: id, name: gameById(id).name, won, asker: ask, score: duo ? scoreAfter(s, won, ask) : null, gage: duo && !won && Math.random() < 0.35 ? pick(GAGES) : '' };
  if (id === 'vraifaux') {
    const truth = flip();
    const b = drawBet(truth, ask);
    return Object.assign(base, { truth, bet: b.bet, won: b.won, score: duo ? scoreAfter(s, b.won, ask) : null, gage: duo && !b.won && Math.random() < 0.35 ? pick(GAGES) : '' });
  }
  if (id === 'annee') {
    const year = factYear(facts);
    const sign = Math.random() < 0.5 ? -1 : 1;
    const g1 = year + sign * (4 + Math.floor(Math.random() * 6));
    const g2 = year - sign * (1 + Math.floor(Math.random() * 3));
    const g3 = won ? year : year + sign * (1 + Math.floor(Math.random() * 2));
    const guesses = won && Math.random() < 0.4 ? [g1, year] : [g1, g2, g3];
    return Object.assign(base, { year, guesses: guesses.map((g) => Math.min(g, new Date().getFullYear())), turns: guesses.length * 2 + 1 });
  }
  if (id === 'quichante') {
    // À quel indice B trouve (1, 2 ou 3) ; 0 : il donne sa langue au chat.
    const at = won ? 1 + Math.floor(Math.random() * 3) : 0;
    return Object.assign(base, { at, origin: factOrigin(facts), year: factYear(facts), turns: at ? at * 2 + 1 : 7 });
  }
  if (id === 'qcm' || id === 'origine') {
    const right = 1 + Math.floor(Math.random() * 3);
    const wrong = [1, 2, 3].filter((x) => x !== right);
    return Object.assign(base, { right, chosen: won ? right : pick(wrong), place: id === 'origine' ? factOrigin(facts) : '' });
  }
  if (id === 'intrus') {
    const members = factMembers(facts);
    const intrus = await intrusFrom(s, cur, nx, facts);
    if (!intrus || members.length < 3) return null;
    const three = members.slice().sort(() => Math.random() - 0.5).slice(0, 3);
    const pos = 1 + Math.floor(Math.random() * 4);
    const names = three.slice();
    names.splice(pos - 1, 0, intrus.name);
    const wrongPick = pick([1, 2, 3, 4].filter((x) => x !== pos));
    return Object.assign(base, { names, pos, chosen: won ? pos : wrongPick, intrus });
  }
  if (id === 'avant') {
    const right = 1 + Math.floor(Math.random() * 3);
    const wrong = [1, 2, 3].filter((x) => x !== right);
    return Object.assign(base, { right, chosen: won ? right : pick(wrong), job: factBefore(facts) });
  }
  if (id === 'motpourmot') return Object.assign(base, { title: englishTitle(nx.title), tries: won ? 1 + Math.floor(Math.random() * 2) : 2 });
  if (id === 'plusmoins') {
    const pm = plusMoinsValue(cur, nx, facts);
    if (!pm) return null;
    const v = pm.value;
    const step = pm.kind === 'duree' ? 45 + Math.floor(Math.random() * 60) : pm.kind === 'annee' ? 5 + Math.floor(Math.random() * 8) : 2 + Math.floor(Math.random() * 2);
    const sign = Math.random() < 0.5 ? -1 : 1;
    const near = pm.kind === 'duree' ? 10 + Math.floor(Math.random() * 15) : 1;
    const g1 = v + sign * step;
    const g2 = v - sign * Math.max(near, Math.round(step / 2));
    const g3 = won ? v : v + sign * near;
    const guesses = [g1, g2, g3].map((g) => (pm.kind === 'nombre' ? Math.max(1, g) : pm.kind === 'annee' ? Math.min(g, new Date().getFullYear()) : Math.max(30, g)));
    return Object.assign(base, { what: pm.what, kind: pm.kind, value: v, guesses, fmt: pm.kind === 'duree' ? guesses.map(fmtDur).concat([fmtDur(v)]) : null });
  }
  if (id === 'mythe') {
    const truth = flip();
    const b = drawBet(truth, ask);
    return Object.assign(base, { truth, bet: b.bet, won: b.won, score: duo ? scoreAfter(s, b.won, ask) : null, gage: duo && !b.won && Math.random() < 0.35 ? pick(GAGES) : '' });
  }
  if (id === 'duel') {
    const a = Math.round(Number(cur.duration || cur.listedDur) || 0);
    const b = Math.round(Number(nx.duration || nx.listedDur) || 0);
    const longer = a > b ? 'avant' : 'suivant';
    return Object.assign(base, { prev: { title: cur.title, artist: cur.artist, dur: fmtDur(a) }, next: { title: nx.title, artist: nx.artist, dur: fmtDur(b) },
      longer, chosen: won ? longer : (longer === 'avant' ? 'suivant' : 'avant'), diff: Math.abs(a - b) });
  }
  return null;
}

// 2.77.0 : les rubriques (Luc, 16 décembre : « ajouter des jeux, ou du style « le savais-tu » … une énormité
// d'options », puis « les deux » : de la variété, et un réglage pour chacune). Toutes allumées par défaut ; chacune
// s'éteint dans l'onglet Émission, sous les jeux. Aucune ne demande d'appel d'IA en plus.
const RUBRIQUES = [
  { id: 'saviez', name: 'Le saviez-vous ?', en: 'Did you know?' },
  { id: 'metier', name: 'Le mot du métier', en: 'Trade talk' },
  { id: 'chiffre', name: 'Le chiffre', en: 'The number' },
  { id: 'pitch', name: 'Le pitch', en: 'The pitch' },
  { id: 'flashback', name: 'Flash-back', en: 'Flashback' },
  { id: 'ephemeride', name: 'Ça s’est passé un…', en: 'On this day' },
  { id: 'pourcontre', name: 'Pour ou contre', en: 'For or against' },
  { id: 'top3', name: 'Le top 3 express', en: 'Quick top 3' }
];
const RUBRIQUE_IDS = RUBRIQUES.map((r) => r.id);
function rubriquesOn() {
  const r = Array.isArray(settings.rubriqueList) ? settings.rubriqueList.filter((x) => RUBRIQUE_IDS.includes(x)) : null;
  return r || RUBRIQUE_IDS.slice();
}
const rubriqueOn = (id) => rubriquesOn().includes(id);
const rubriqueName = (id) => { const r = RUBRIQUES.find((x) => x.id === id); return r ? r.name : ''; };
function rubriqueChips() {
  const on = rubriquesOn();
  return h('div', { class: 'chips', role: 'group', 'aria-label': 'Les rubriques au programme' }, RUBRIQUES.map((r) => {
    const lit = on.includes(r.id);
    return h('button', {
      type: 'button', class: 'chip' + (lit ? ' on' : ''), 'aria-pressed': String(lit),
      onclick: () => {
        const next = lit ? on.filter((x) => x !== r.id) : on.concat([r.id]);
        settings.rubriqueList = next.length === RUBRIQUE_IDS.length ? null : RUBRIQUE_IDS.filter((x) => next.includes(x));
        saveSettings();
        render();
      }
    }, r.name);
  }));
}

// Le choix des jeux (onglet Émission, sous la part « Jeux ») : plusieurs à la fois, au moins un.
function gameChips() {
  const on = gamesOn();
  return h('div', { class: 'chips', role: 'group', 'aria-label': 'Les jeux au programme' }, GAMES.map((g) => {
    const lit = on.includes(g.id);
    return h('button', {
      type: 'button', class: 'chip' + (lit ? ' on' : ''), 'aria-pressed': String(lit),
      onclick: () => {
        const next = lit ? on.filter((x) => x !== g.id) : on.concat([g.id]);
        if (!next.length) { toast('Garde au moins un jeu (ou mets la part « Jeux » à 0 %).'); return; }
        settings.gameList = next.length === GAME_IDS.length ? null : GAME_IDS.filter((x) => next.includes(x));
        saveSettings();
        render();
      }
    }, g.name);
  }));
}
