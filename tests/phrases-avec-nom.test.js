'use strict';
// Interface en anglais : dans une phrase composée (« Ne plus passer … », « Voix de … », « Ambiance « … » chargée. »),
// la donnée (artiste, titre, nom d'ambiance, prénom) n'est pas traduite avec la phrase. Passée entière à h(), la
// phrase allait dans tr(), qui traduit les morceaux connus puis les petits mots de liaison (« et », « ou », « pour »,
// « jour »…), y compris dans le nom : « Bigflo et Oli » devenait « Bigflo and Oli », « Rock pour la route » devenait
// « Rock for la route ». La partie fixe est maintenant traduite à part, et la donnée posée telle quelle (rawText).
// En français, rien ne change.
const test = require('node:test');
const assert = require('node:assert/strict');
const { loadPanel, FAKE_DOM } = require('./helpers');

const ARTIST = 'Bigflo et Oli';
const DUO = 'Simon et Garfunkel';
const TITLE = 'Le jour et la nuit';
const AMB = 'Rock pour la route';
const NAME = 'Jean et Marie';
const CONAME = 'Paul ou Virginie';
const STYLE = 'Bal pour tous';
const plain = (x) => JSON.parse(JSON.stringify(x));

// Un panneau où chaque donnée contient un petit mot de liaison : une émission en cours (artiste « Bigflo et Oli »,
// titre « Le jour et la nuit »), un titre découvert et un choix d'animateur dans la suite.
// toast() pose son message dans un faux élément : __said garde chaque message tel qu'il est affiché, __toast() le dernier.
function panel(lang) {
  const p = loadPanel();
  p.run(FAKE_DOM);
  p.run(`settings.uiLang = '${lang}'; settings.radio = true;
    var __t = (v, t, a, x) => Object.assign({ key: C.keyOf(a, t), videoId: v, title: t, artist: a, energy: 3, duration: 200 }, x || {});
    var __sel = (x) => Object.assign(clone(DEFAULT_SEL), { style: 'rock', sub: 'all', moment: 'route', prompt: '' }, x || {});
    var __session = (x) => Object.assign({ id: 's1', status: 'playing', source: 'catalog', mode: 'continu', sel: __sel(), mix: true, current: __t('v1', '${TITLE}', '${ARTIST}'),
      queue: [__t('v2', 'Deux', '${DUO}', { simFrom: '${ARTIST}' }), __t('v3', 'Trois', 'Oli', { pick: { name: '${NAME}', why: 'x' } })],
      timer: { kind: 'off' }, played: [], usedKeys: new Set(), failedKeys: new Set(), span: 60, startedAt: Date.now() - 60000 }, x || {});
    sel = __sel(); session = __session(); ps.videoId = 'v1'; ps.title = '${TITLE}'; ps.author = '${ARTIST}';
    toastEl = document.createElement('div'); panelEl = { hidden: true }; render = () => {};
    var __said = []; var __realToast = toast; toast = (m, a, ms) => { __realToast(m, a, ms); __said.push(__own(toastEl.kids[0])); };
    var __toast = () => (__said.length ? __said[__said.length - 1] : null);
    var __btn = (root, label) => __tag(root, 'button').find((el) => el.attrs['aria-label'] === label || __own(el) === label);`);
  return p;
}
// Deux panneaux, et une même vérification dans les deux langues : (code, attendu en français, attendu en anglais).
// get : ce que rend le code ; own : le texte des éléments qu'il rend ; toast : ce que toast() affiche après lui.
function panels() {
  const fr = panel('fr');
  const en = panel('en');
  const each = (how) => (code, f, e) => { assert.deepEqual(plain(fr.run(how(code))), f); assert.deepEqual(plain(en.run(how(code))), e); };
  return { fr, en, run: (code) => { fr.run(code); en.run(code); }, get: each((c) => c), own: each((c) => '(' + c + ').map(__own)'), toast: each((c) => c + '; __toast()') };
}

test('le défaut : un nom pris dans une phrase passée entière à h() est traduit avec elle, sauf si elle est déjà prête', () => {
  const { fr, en } = panels();
  // tr() n'a pas changé : une phrase de l'interface sans donnée reste traduite par morceaux, petits mots compris.
  assert.equal(en.run("tr('Fondu dans 0:12 · Arrêt à la fin du titre')"), 'Fade in 0:12 · Stopping at the end of the track');
  assert.equal(en.run("tr('Ne plus passer " + ARTIST + "')"), 'Never play Bigflo and Oli');
  assert.equal(en.run("tr('Mes ambiances : " + AMB + "')"), 'My vibes: Rock for la route');
  assert.equal(en.run("__own(h('span', null, 'Voix de " + NAME + "'))"), 'Voice of Jean and Marie');
  // La parade : le morceau fixe traduit à part, la donnée collée ensuite, le tout posé tel quel.
  assert.equal(en.run("__own(h('span', null, rawText(tr('Voix de ') + '" + NAME + "')))"), 'Voice of ' + NAME);
  assert.equal(fr.run("__own(h('span', null, rawText(tr('Voix de ') + '" + NAME + "')))"), 'Voix de ' + NAME);
  assert.equal(en.run("h('button', { title: rawText(tr('Ne plus jamais passer ') + '" + ARTIST + "') }).attrs.title"), 'Never play again ' + ARTIST);
});

test('En cours et Historique : l’artiste, le titre et le prénom restent tels quels dans les phrases', () => {
  const t = panels();
  // 2.61.0 : « Plus jamais … », dans le message du « Je n'aime pas » (à la place du bouton sous le titre en cours).
  t.get("ensureQueue = () => {}; noteDislike(nowPlaying()); __own(toastEl.kids[1])", 'Plus jamais ' + ARTIST, 'Never again ' + ARTIST);
  // À suivre : la mention « découverte » (au survol) et le choix d'un animateur.
  t.get("__cls(tabEnCours(), 'qlock').map((el) => el.attrs.title).filter((x) => /proche|similar/.test(x || ''))",
    ['Découverte : artiste proche de ' + ARTIST], ['Discovery: artist similar to ' + ARTIST]);
  t.get("__cls(tabEnCours(), 'qlock').map(__own).filter((x) => /choix|pick/.test(x))", [' · choix de ' + NAME], [' · pick by ' + NAME]);
  // Flash concert : l'artiste et les sources.
  t.run("concertNote = { at: Date.now(), artist: '" + ARTIST + "', sources: ['a.com', 'b.fr'], suggest: '' };");
  t.own("__cls(concertNoteCard(), 'muted')",
    ['Concerts de ' + ARTIST + ' : dates trouvées par la recherche Google de Gemini (a.com, b.fr). À vérifier auprès de la billetterie.'],
    ['Concerts by ' + ARTIST + ": dates found by Gemini's Google search (a.com, b.fr). Check with the box office."]);
  t.run('concertNote.sources = [];');
  t.own("__cls(concertNoteCard(), 'muted')",
    ['Concerts de ' + ARTIST + ' : dates trouvées par la recherche Google de Gemini. À vérifier auprès de la billetterie.'],
    ['Concerts by ' + ARTIST + ": dates found by Gemini's Google search. Check with the box office."]);
  // Historique : le bouton de liste noire d'un titre passé (nom lu par un lecteur d'écran, et au survol).
  t.run(`session = null; histOpen.add('h1'); showHistory = [{ id: 'h1', at: 1e12, end: 1e12 + 3600e3, label: 'Rock · route', styles: 'Rock', moment: 'Route', sel: __sel(), guests: [], dedics: [],
    tracks: [{ t: '${TITLE}', a: '${ARTIST}', v: 'v1' }] }];`);
  t.get("__tag(tabHistorique(), 'button').filter((el) => (el.attrs.title || '').includes('" + ARTIST + "')).map((el) => [el.attrs['aria-label'], el.attrs.title])",
    [['Ne plus passer ' + ARTIST, 'Ne plus jamais passer ' + ARTIST]], [['Never play ' + ARTIST, 'Never play again ' + ARTIST]]);
});

test('Ambiance, styles et grille : le titre de départ, l’ambiance enregistrée et le brouillon d’un style', () => {
  const t = panels();
  // Source « Similaires » : la ligne de départ, avec ou sans titre.
  t.run("sel = __sel({ source: 'similar', seed: { artist: '" + DUO + "', title: '" + TITLE + "' } }); savedAmb = [{ name: '" + AMB + "', sel: clone(ambSnap(sel)), at: 1 }];");
  t.own("__cls(__cls(tabAmbiance(), 'seedrow'), 'label')", ['Dans l’esprit de ' + DUO + ' – ' + TITLE], ['In the spirit of ' + DUO + ' – ' + TITLE]);
  // Mes ambiances : « Réglages actuels : « … ». »
  t.get("__cls(ambianceSection(), 'muted').map(__own)[0]",
    'Réglages actuels : « ' + AMB + ' ». Enregistrer sous un nom déjà pris met cette ambiance à jour.',
    'Current settings: “' + AMB + '”. Saving under a name already used updates that vibe.');
  t.run("sel = __sel({ source: 'similar', seed: { artist: '" + DUO + "' } });");
  t.own("__cls(__cls(tabAmbiance(), 'seedrow'), 'label')", ['Dans l’esprit de ' + DUO], ['In the spirit of ' + DUO]);
  // Aucune ambiance enregistrée ne correspond : la phrase seule, toujours traduite.
  t.get("__cls(ambianceSection(), 'muted').map(__own)[0]", 'Enregistrer sous un nom déjà pris met cette ambiance à jour.', 'Saving under a name already used updates that vibe.');
  // La grille : les ambiances proposées pour une émission.
  t.get("__tag(gridCard(), 'option').map(__own).filter((x) => x.includes('" + AMB + "'))", ['Mes ambiances : ' + AMB], ['My vibes: ' + AMB]);
  // Le brouillon d'un style ajouté : ses sous-styles (écrits par l'IA) et quelques titres.
  t.run(`sel = __sel(); stylesView = { add: true, name: 'x', draft: { name: '${STYLE}', kit: 'pop', subs: [['a', 'Valse et java'], ['b', 'Musette']],
    tracks: [{ artist: '${ARTIST}', title: '${TITLE}', sub: 'a' }, { artist: '${DUO}', title: 'Deux', sub: 'b' }] } };`);
  t.own("__cls(__cls(tabStyles(), 'pendingamb'), 'muted')",
    ['Sous-styles : Valse et java (1), Musette (1) · habillage sonore : pop.', 'Par exemple : ' + ARTIST + ' – ' + TITLE + ' · ' + DUO + ' – Deux…'],
    ['Sub-styles: Valse et java (1), Musette (1) · sound design: pop.', 'For example: ' + ARTIST + ' – ' + TITLE + ' · ' + DUO + ' – Deux…']);
  t.run('stylesView.draft.subs = [];');
  t.get("__cls(__cls(tabStyles(), 'pendingamb'), 'muted').map(__own)[0]", 'Sous-styles : aucun · habillage sonore : pop.', 'Sub-styles: none · sound design: pop.');
});

test('Réglages et Animateurs : « Voix de … », la note du coanimateur, « Automatique (…) » et « Ne plus détester … »', () => {
  const t = panels();
  const labels = "__tag([__P.hostCard, __P.coCard], 'label').map(__own).filter((x) => /^Voi/.test(x))";
  // Voix de l'ordinateur : pas de duo possible, la note le dit avec le prénom de l'animateur.
  t.run("Object.assign(settings, { hostName: '" + NAME + "', cohostName: '" + CONAME + "', duo: true, voiceEngine: 'systeme' }); session = null; learn.disliked = { a: '" + ARTIST + ' — ' + TITLE + "' }; var __P = settingsParts();");
  t.get(labels, ['Voix de ' + NAME], ['Voice of ' + NAME]);
  t.get("__cls(__cls([__P.hostCard, __P.coCard], 'subhead'), 'muted').map(__own).filter((x) => x.includes('" + NAME + "'))",
    ['Le duo a besoin des voix Gemini : choisis Gemini dans « Leur voix et leur ton ». En attendant, ' + NAME + ' parle seul.'],
    ['The duo needs Gemini voices: choose Gemini under “Their voice and tone”. Meanwhile, ' + NAME + ' talks solo.']);
  // Voix Gemini : une ligne par animateur, et la voix prise d'office dans chaque menu.
  t.run("settings.voiceEngine = 'gemini'; hasGemini = true; __P = settingsParts();");
  t.get(labels, ['Voix de ' + NAME, 'Voix de ' + CONAME], ['Voice of ' + NAME, 'Voice of ' + CONAME]);
  const gv = plain(t.fr.run('[geminiVoices().a, geminiVoices().b]'));
  t.get("__tag([__P.hostCard, __P.coCard], 'option').map(__own).filter((x) => /^Automati/.test(x))", gv.map((v) => 'Automatique (' + v + ')'), gv.map((v) => 'Automatic (' + v + ')'));
  // Titres « Je n'aime pas » : le bouton qui en retire un.
  t.get("__tag(__P.banCard, 'button').map((el) => el.attrs['aria-label']).filter((x) => (x || '').includes('" + TITLE + "'))",
    ['Ne plus détester ' + ARTIST + ' — ' + TITLE], ['Stop disliking ' + ARTIST + ' — ' + TITLE]);
  t.toast("__btn(__P.banCard, __tag(__P.banCard, 'button').map((el) => el.attrs['aria-label']).find((x) => (x || '').includes('" + TITLE + "'))).on.click()",
    '« ' + ARTIST + ' — ' + TITLE + ' » peut de nouveau passer.', '“' + ARTIST + ' — ' + TITLE + '” can play again.');
});

test('messages : liste noire, ambiances et formule d’émission', () => {
  const t = panels();
  // 2.55 : la description n'est reprise (libellés compris) qu'avec une clé d'IA.
  t.run('session = null; hasKey = true;');
  t.toast("banArtist('" + ARTIST + "')", ARTIST + ' est en liste noire : plus aucun de ses titres ne passera.', ARTIST + ' is blocklisted: none of their tracks will play anymore.');
  // Le journal technique note le message tel qu'il est affiché, pas un objet.
  assert.match(t.en.run('dbgBuf[dbgBuf.length - 1]'), /\[message\] Bigflo et Oli is blocklisted: /);
  assert.match(t.fr.run('dbgBuf[dbgBuf.length - 1]'), /\[message\] Bigflo et Oli est en liste noire : /);
  t.toast("unbanArtist(C.artistKey('" + ARTIST + "'))", ARTIST + ' peut de nouveau passer.', ARTIST + ' can play again.');
  // Mes ambiances.
  t.toast("sel = __sel(); savedAmb = []; saveAmbiance('" + AMB + "')", 'Ambiance « ' + AMB + ' » enregistrée.', 'Vibe “' + AMB + '” saved.');
  t.toast("saveAmbiance('" + AMB + "')", 'Ambiance « ' + AMB + ' » mise à jour.', 'Vibe “' + AMB + '” updated.');
  t.toast('formulaStore = {}; loadAmbiance(savedAmb[0])', 'Ambiance « ' + AMB + ' » chargée.', 'Vibe “' + AMB + '” loaded.');
  t.toast('deleteAmbiance(savedAmb[0])', 'Ambiance « ' + AMB + ' » supprimée.', 'Vibe “' + AMB + '” deleted.');
  // Une ambiance qui ramène sa formule : le nom de l'ambiance tel quel, la formule livrée traduite ; « Garder ma formule ».
  t.run("settings.formula = 'equilibre'; savedAmb = [{ name: '" + AMB + "', sel: clone(ambSnap(sel)), at: 1, formula: 'culture' }];");
  t.toast('loadAmbiance(savedAmb[0])', 'Ambiance « ' + AMB + ' » chargée. Formule d’émission : Culture musicale.', 'Vibe “' + AMB + '” loaded. Show formula: Music culture.');
  t.toast('toastEl.kids[1].on.click()', 'Formule d’émission : Équilibrée', 'Show formula: Balanced');
  // Une formule de l'auditeur garde son nom ; une formule disparue est signalée.
  t.run("formulaStore = { f1: { name: '" + NAME + "', made: 1, at: 1, state: formulaSnapshot() } }; savedAmb[0].formula = 'f1';");
  t.toast('loadAmbiance(savedAmb[0])', 'Ambiance « ' + AMB + ' » chargée. Formule d’émission : ' + NAME + '.', 'Vibe “' + AMB + '” loaded. Show formula: ' + NAME + '.');
  t.toast("switchFormula('culture')", 'Formule d’émission : Culture musicale', 'Show formula: Music culture');
  t.toast("switchFormula('f1')", 'Formule d’émission : ' + NAME, 'Show formula: ' + NAME);
  t.toast("deleteFormula('f1')", 'Formule supprimée : ' + NAME, 'Formula deleted: ' + NAME);
  t.toast("savedAmb[0].formula = 'f-disparue'; loadAmbiance(savedAmb[0])",
    'Ambiance « ' + AMB + ' » chargée. Sa formule d’émission n’existe plus : la formule actuelle est gardée.',
    'Vibe “' + AMB + '” loaded. Its show formula no longer exists: the current formula is kept.');
  // Reprendre l'ambiance précédente d'une émission : sa description, écrite par l'auditeur.
  t.run("session = __session({ sel: __sel({ prompt: 'du rock pour rouler' }), ambUndo: { sel: __sel({ prompt: '" + AMB + "' }), change: null, lockedDropped: [], removed: [] } }); canUndoAmb = () => true; ensureQueue = () => {}; refreshSessionSel = () => {}; revertSelToSession = () => {};");
  t.toast('undoAmbiance()', 'Ambiance précédente rétablie : « ' + AMB + ' ».', 'Previous vibe restored: “' + AMB + '”.');
});

test('messages : styles ajoutés, grille des émissions et « Mix de ce titre »', async () => {
  const t = panels();
  t.run('session = null; customStyles = []; applyStyleSet();');
  // Ajouter un style, lui demander des titres de plus, le supprimer.
  t.toast("stylesView = { add: true, details: '', draft: { name: '" + STYLE + "', kit: 'pop', live: '', subs: [], tracks: Array.from({ length: 12 }, (_, i) => ({ artist: 'A' + i, title: 'T' + i })) } }; acceptDraft()",
    'Style « ' + STYLE + ' » ajouté : 12 titres.', 'Style “' + STYLE + '” added: 12 tracks.');
  for (const p of [t.fr, t.en]) {
    p.run("claude = async () => ({ subs: [], tracks: [{ artist: 'B1', title: 'U1' }, { artist: 'B2', title: 'U2' }] });");
    await p.run('completeStyle(customStyles[0])');
  }
  t.get('__toast()', '« ' + STYLE + ' » : 2 titres de plus (14 en tout).', '“' + STYLE + '”: 2 more tracks (14 in total).');
  for (const p of [t.fr, t.en]) {
    p.run("claude = async () => { throw new Error('Clé API manquante.'); };");
    await p.run('completeStyle(customStyles[0])');
  }
  // Le nom du style tel quel ; le message d'erreur, texte de l'interface, reste traduit.
  t.get('__toast()', STYLE + ' : Clé API manquante.', STYLE + ': ' + t.en.run("tr('Clé API manquante.')"));
  t.run("stylesView = { add: false }; var __del = () => __tag(tabStyles(), 'button').filter((el) => /^(Supprimer|Delete|Confirmer la suppression|Confirm deletion)$/.test(__own(el)))[0].on.click();");
  t.toast('__del(); __del()', 'Style « ' + STYLE + ' » supprimé.', 'Style “' + STYLE + '” deleted.');
  t.run('stylesView = null;');
  // La grille : ajouter, modifier, retirer une émission.
  const draft = (id) => "Object.assign(gridDraft, { id: " + id + ", name: '" + AMB + "', days: [1], time: '20:00', minutes: 60, amb: '', wake: false })";
  t.toast("settings.schedule = []; " + draft("''") + '; saveGridEntry()', 'Émission « ' + AMB + ' » ajoutée à la grille.', 'Show “' + AMB + '” added to the schedule.');
  t.toast(draft('settings.schedule[0].id') + '; saveGridEntry()', 'Émission « ' + AMB + ' » modifiée.', 'Show “' + AMB + '” updated.');
  t.fr.run("__btn(gridCard(), 'Supprimer " + AMB + "').on.click()");
  t.en.run("__btn(gridCard(), 'Delete " + AMB + "').on.click()");
  t.get('__toast()', '« ' + AMB + ' » retirée de la grille.', '“' + AMB + '” removed from the schedule.');
  // Une émission de la grille qui démarre (ou pas).
  for (const p of [t.fr, t.en]) {
    p.run("waitBridge = async () => false; var __show = { id: 'e1', name: '" + AMB + "', days: [1], time: '20:00', minutes: 60, amb: '', wake: false };");
    await p.run('startScheduled(__show)');
  }
  t.get('__toast()', "L'émission « " + AMB + " » n'a pas pu démarrer : YouTube Music n'était pas prêt.", 'The show “' + AMB + "” couldn't start: YouTube Music wasn't ready.");
  for (const p of [t.fr, t.en]) {
    p.run('waitBridge = async () => true; startSession = async () => {};');
    await p.run('startScheduled(__show)');
  }
  t.get('__toast()', 'Émission programmée : « ' + AMB + ' » commence.', 'Scheduled show: “' + AMB + '” is starting.');
  for (const p of [t.fr, t.en]) await p.run('__show.wake = true; startScheduled(__show)');
  t.get('__toast()', 'Réveil : « ' + AMB + ' » commence.', 'Wake-up: “' + AMB + '” is starting.');
  // « Mix de ce titre » : Claude classe d'abord le titre, puis le mix part ; l'ambiance proposée est nommée dans la
  // langue de l'interface.
  for (const p of [t.fr, t.en]) {
    p.run("session = null; hasKey = true; classify = async () => {}; ps.videoId = 'v1'; ps.title = '" + TITLE + "'; ps.author = '" + ARTIST + "'; startFromUi = () => {}; savedAmb = []; __said = [];");
    await p.run('mixFromTrack()');
  }
  t.get('__said', ['Claude écoute « ' + TITLE + ' » pour trouver son style…', 'Mix dans l’esprit de ' + ARTIST + ' – ' + TITLE + ' : Tous styles, énergie 3.'],
    ['Claude is listening to “' + TITLE + '” to find its style…', 'Mix in the spirit of ' + ARTIST + ' – ' + TITLE + ': All styles, energy 3.']);
  t.toast('toastEl.kids[1].on.click()', 'Ambiance « Dans l’esprit de ' + ARTIST + ' » enregistrée.', 'Vibe “In the spirit of ' + ARTIST + '” saved.');
  t.get('savedAmb[0].name', 'Dans l’esprit de ' + ARTIST, 'In the spirit of ' + ARTIST);
});

test('messages : équipes, animateurs, univers, invités et test des voix', async () => {
  const t = panels();
  t.run("session = null; window.prompt = () => '" + NAME + "'; hostProfiles = []; loreProfiles = []; teamStore = { u1: { name: '" + CONAME + "', made: 1, state: {}, mem: {} } };");
  // Les équipes de l'auditeur.
  t.toast("switchTeam('u1')", 'Équipe à l’antenne : ' + CONAME, 'Team on air: ' + CONAME);
  t.toast('newTeam()', 'Équipe enregistrée : ' + NAME, 'Team saved: ' + NAME);
  t.toast('deleteTeam(teamId())', 'Équipe supprimée : ' + NAME, 'Team deleted: ' + NAME);
  t.toast('newFormula()', 'Formule enregistrée : ' + NAME, 'Formula saved: ' + NAME);
  // Animateurs et univers enregistrés un par un.
  t.toast("settings.hostName = '" + NAME + "'; saveHostProfile('A')", 'Animateur enregistré : ' + NAME, 'Host saved: ' + NAME);
  t.toast("saveHostProfile('A')", 'Animateur mis à jour : ' + NAME, 'Host updated: ' + NAME);
  t.toast("loadHostProfile('B', hostProfiles[0])", NAME + ' devient le coanimateur.', NAME + ' is now the co-host.');
  t.toast("loadHostProfile('A', hostProfiles[0])", NAME + ' devient l’animateur principal.', NAME + ' is now the main host.');
  t.toast('deleteHostProfile(hostProfiles[0])', 'Animateur supprimé : ' + NAME, 'Host deleted: ' + NAME);
  t.toast('saveLoreProfile()', 'Univers enregistré : ' + NAME, 'Universe saved: ' + NAME);
  t.toast('saveLoreProfile()', 'Univers mis à jour : ' + NAME, 'Universe updated: ' + NAME);
  t.toast('loadLoreProfile(loreProfiles[0])', 'Univers chargé : ' + NAME, 'Universe loaded: ' + NAME);
  t.toast('deleteLoreProfile(loreProfiles[0])', 'Univers supprimé : ' + NAME, 'Universe deleted: ' + NAME);
  // Un invité qu'on oublie.
  t.run("settings.guestFreq = 60; learn.guests = { jazz: { name: '" + NAME + "', role: 'critique', gender: 'femme', visits: 2 } };");
  t.fr.run("__btn(guestListView(), 'Oublier " + NAME + "').on.click()");
  t.en.run("__btn(guestListView(), 'Forget " + NAME + "').on.click()");
  t.get('__toast()', NAME + ' oubliée.', NAME + ' forgotten.');
  // Test d'une voix Gemini : le prénom de l'animateur, puis la voix.
  const gv = plain(t.fr.run("Object.assign(settings, { hostName: '" + NAME + "', cohostName: '" + CONAME + "', duo: true, voiceEngine: 'gemini' }); [geminiVoices().a, geminiVoices().b]"));
  t.en.run("Object.assign(settings, { hostName: '" + NAME + "', cohostName: '" + CONAME + "', duo: true, voiceEngine: 'gemini' });");
  const voiceTest = async (which, f, e) => {
    for (const p of [t.fr, t.en]) {
      p.run("__said = []; claude = async () => ({ b64: '' }); call = async () => ({ ok: true }); callSafe = async () => null;");
      await p.run("testGeminiVoice('" + which + "')");
    }
    t.get('__said', ['Test en cours… (' + f + ')', f + '.'], ['Testing… (' + e + ')', e + '.']);
  };
  await voiceTest('A', 'Voix de ' + NAME + ' : ' + gv[0], 'Voice of ' + NAME + ': ' + gv[0]);
  await voiceTest('B', 'Voix de ' + CONAME + ' : ' + gv[1], 'Voice of ' + CONAME + ': ' + gv[1]);
  await voiceTest('duo', 'Duo : ' + gv[0] + ' et ' + gv[1], 'Duo: ' + gv[0] + ' and ' + gv[1]);
});

test('messages : titre choisi dans YouTube Music, demande à l’antenne et titre impossible à lancer', async () => {
  const t = panels();
  // Un titre lancé à la main pendant une émission.
  t.toast("ps.videoId = 'v9'; ps.title = '" + TITLE + "'; ps.author = '" + ARTIST + "'; adoptGuest(session, session.current)",
    'Tu as choisi « ' + TITLE + ' » dans YouTube Music : il passe dans le mix, la sélection reprend juste après.',
    'You picked “' + TITLE + '” in YouTube Music: it plays in the mix, and the selection resumes right after.');
  // Le journal de l'animateur, lui, garde sa phrase en français (elle est traduite à l'affichage).
  assert.match(t.en.run('session.radioLog[session.radioLog.length - 1].msg'), /^Tu as choisi « Le jour et la nuit » dans YouTube Music/);
  // Demande à l'antenne : introuvable, artiste en liste noire, puis trouvée.
  const ask = async (found, f, e) => {
    for (const p of [t.fr, t.en]) {
      p.run('session = __session(); call = async () => ' + found + ';');
      await p.run("sendDedication({ to: 'Zoé', msg: '', from: '', ask: '" + TITLE + "' })");
    }
    t.get('__toast()', f, e);
  };
  await ask('[]', 'Je n\'ai pas trouvé « ' + TITLE + ' » sur YouTube Music. Essaie avec le titre et l\'artiste.', "I couldn't find “" + TITLE + '” on YouTube Music. Try the track title and the artist.');
  const item = "[{ videoId: 'v7', title: '" + TITLE + "', a: '" + ARTIST + "', t: '" + TITLE + "' }]";
  t.run("learn.banned = { [C.artistKey('" + ARTIST + "')]: '" + ARTIST + "' }; bannedCache = null;");
  await ask(item, ARTIST + ' est dans ta liste noire : retire-le d\'abord (Réglages › Lecture et bibliothèque).', ARTIST + ' is on your blocklist: remove it first (Settings › Playback and library).');
  t.run('learn.banned = {}; bannedCache = null;');
  await ask(item, 'Demande trouvée : « ' + TITLE + ' » de ' + ARTIST + '. Les animateurs la liront juste avant ce titre.',
    'Request found: “' + TITLE + '” by ' + ARTIST + '. The hosts will read it just before this track.');
  // Pendant la recherche.
  for (const p of [t.fr, t.en]) {
    p.run('session = __session(); call = async () => []; __said = [];');
    await p.run("sendDedication({ to: '', msg: '', from: '', ask: '" + TITLE + "' })");
  }
  t.get('__said[0]', 'Recherche de « ' + TITLE + ' » sur YouTube Music…', 'Searching for “' + TITLE + '” on YouTube Music…');
  // Un titre que YouTube Music refuse de lancer.
  for (const p of [t.fr, t.en]) {
    p.run('session = __session(); call = async () => null; callSafe = async () => null;');
    await p.run("playTrack(session, __t('v5', '" + TITLE + "', '" + ARTIST + "'))");
  }
  t.get('__toast()', 'Impossible de lancer « ' + TITLE + ' », je passe au suivant.', 'Couldn’t start “' + TITLE + '”, skipping to the next one.');
});
