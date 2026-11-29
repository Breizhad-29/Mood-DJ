'use strict';
// Interface en anglais : une donnée affichée seule (titre, artiste, nom d'un style ajouté, nom saisi par l'auditeur,
// texte écrit par l'IA) n'est pas un texte de l'interface. « Soirée », « Fête », « Route », « Sport » et « Aucun » sont
// aussi des clés du dictionnaire (moments, « Aucun » → « None ») : une chanson ou un style qui porte un de ces noms
// était traduit. Ils s'affichent tels quels ; les libellés de l'interface, eux, restent traduits. En français, rien
// ne change.
const test = require('node:test');
const assert = require('node:assert/strict');
const { loadPanel, FAKE_DOM } = require('./helpers');

const plain = (x) => JSON.parse(JSON.stringify(x));
// Un panneau où tout porte un nom du dictionnaire : trois styles ajoutés (« Route », « Sport », « Soirée »), une
// émission en cours (titre « Soirée », artiste « Fête ») et sa suite.
function panel(lang) {
  const p = loadPanel();
  p.run(FAKE_DOM);
  p.run(`settings.uiLang = '${lang}'; settings.radio = true;
    customStyles = [{ id: 'u-route', label: 'Route', subs: [['fete', 'Fête'], ['sport', 'Sport']], kit: 'pop', tracks: [] },
      { id: 'u-sport', label: 'Sport', subs: [['aucun', 'Aucun']], kit: 'pop', tracks: [] }, { id: 'u-soiree', label: 'Soirée', subs: [], kit: 'pop', tracks: [] }];
    applyStyleSet();
    var __t = (v, t, a, x) => Object.assign({ key: C.keyOf(a, t), videoId: v, title: t, artist: a, energy: 3, duration: 200 }, x || {});
    var __sel = (x) => Object.assign(clone(DEFAULT_SEL), { style: 'u-route', sub: 'u-route/fete', moment: 'route', prompt: '' }, x || {});
    var __session = (x) => Object.assign({ id: 's1', status: 'playing', source: 'catalog', mode: 'continu', sel: __sel(), current: __t('v1', 'Soirée', 'Fête'),
      queue: [__t('v2', 'Fête', 'Soirée'), __t('v3', 'Route', 'Sport', { pick: { name: 'Alex', why: 'Aucun' } })],
      timer: { kind: 'off' }, played: [], usedKeys: new Set(), failedKeys: new Set(), span: 60, startedAt: Date.now() - 60000 }, x || {});
    sel = __sel(); session = __session(); ps.videoId = 'v1'; ps.title = 'Soirée'; ps.author = 'Fête';`);
  p.own = (code) => plain(p.run('(' + code + ').map(__own)'));
  return p;
}

test('le défaut et sa parade : un texte égal à une clé du dictionnaire est traduit, sauf s’il est marqué comme donnée', () => {
  const en = panel('en');
  const fr = panel('fr');
  for (const [word, english] of [['Soirée', 'Evening party'], ['Fête', 'Party'], ['Route', 'Road trip'], ['Sport', 'Workout'], ['Aucun', 'None']]) {
    const w = JSON.stringify(word);
    // Un libellé de l'interface reste traduit.
    assert.equal(en.run(`__own(h('span', null, ${w}))`), english);
    // La même chaîne, quand c'est une donnée : telle quelle, comme texte et comme attribut.
    assert.equal(en.run(`__own(h('span', null, rawText(${w})))`), word);
    assert.equal(en.run(`__own(h('span', null, trackTitle(${w})))`), word);
    assert.equal(en.run(`__own(h('span', null, rawOr(${w}, 'Aucun')))`), word);
    assert.equal(en.run(`h('span', { title: rawText(${w}) }).attrs.title`), word);
    assert.equal(fr.run(`__own(h('span', null, ${w})) + '|' + __own(h('span', null, rawText(${w}))) + '|' + __own(h('span', null, trackTitle(${w})))`), word + '|' + word + '|' + word);
  }
  // Sans donnée, le repli est un texte de l'interface : traduit.
  assert.equal(en.run("__own(h('span', null, rawOr('', 'Aucun')))"), 'None');
  assert.equal(en.run("h('input', { placeholder: rawOr('', 'ton prénom') }).attrs.placeholder"), 'your first name');
  assert.equal(fr.run("h('input', { placeholder: rawOr('', 'ton prénom') }).attrs.placeholder"), 'ton prénom');
  // Le titre d'attente d'un morceau choisi dans YouTube Music est le seul « titre » qui soit un texte de l'interface.
  assert.equal(en.run('YT_PICK_TITLE'), 'Titre choisi dans YouTube Music');
  assert.equal(en.run("__own(h('span', null, trackTitle(YT_PICK_TITLE)))"), 'Track picked in YouTube Music');
  assert.equal(fr.run("__own(h('span', null, trackTitle(YT_PICK_TITLE)))"), 'Titre choisi dans YouTube Music');
});

test('En cours, À suivre et mini-lecteur : titre, artiste et style ajouté tels quels', () => {
  const en = panel('en');
  const fr = panel('fr');
  for (const p of [en, fr]) {
    // Titre en cours, puis la file ; l'artiste est le texte posé en tête de sa ligne.
    assert.deepEqual(p.own("__cls(tabEnCours(), 'qt')"), ['Soirée', 'Fête', 'Route']);
    assert.deepEqual(p.own("__cls(tabEnCours(), 'qa')"), ['Fête', 'Soirée', 'Sport']);
    assert.deepEqual(p.own("__cls(miniPlayer(), 'qt').concat(__cls(miniPlayer(), 'qa'))"), ['Soirée', 'Fête']);
    // La raison d'un choix d'animateur, écrite par l'IA, au survol.
    assert.equal(p.run("__cls(tabEnCours(), 'qlock').map((el) => el.attrs.title).includes('Aucun')"), true);
    // Sans session, le mini-lecteur montre ce que joue YouTube Music.
    assert.deepEqual(p.own("(session = null, __cls(miniPlayer(), 'qt').concat(__cls(miniPlayer(), 'qa')))"), ['Soirée', 'Fête']);
    p.run('session = __session()');
  }
  // Le style ajouté « Route » garde son nom ; le moment « Route », libellé de l'interface, reste traduit.
  assert.deepEqual(en.own("__cls(tabEnCours(), 'big')"), ['Route (Fête) · road trip']);
  assert.deepEqual(en.own("__cls(tabEnCours(), 'pill')"), ['Built-in catalog', 'Route (Fête)', 'Road trip', 'Energy 3', 'Continuous']);
  assert.deepEqual(fr.own("__cls(tabEnCours(), 'big')"), ['Route fête · route']);
  assert.deepEqual(fr.own("__cls(tabEnCours(), 'pill')"), ['Catalogue intégré', 'Route fête', 'Route', 'Énergie 3', 'En continu']);
  assert.equal(en.run("styleTextUi(__sel({ style: 'u-route,rock', sub: 'u-route/fete,rock/soft' }))"), 'Route (Fête) and Rock (Soft)');
  assert.equal(en.run("styleTextUi(__sel({ style: 'u-sport,u-soiree,electro', sub: 'all' }))"), 'Sport, Soirée and Electro');
  assert.equal(fr.run("styleTextUi(__sel({ style: 'u-route,rock', sub: 'u-route/fete,rock/soft' })) === styleText(__sel({ style: 'u-route,rock', sub: 'u-route/fete,rock/soft' }))"), true);

  // Les replis restent des textes de l'interface.
  assert.deepEqual(en.own("(session = __session({ status: 'preparing', current: null, queue: [] }), __cls(tabEnCours(), 'qt'))"), ['Preparing…']);
  assert.deepEqual(fr.own("(session = __session({ status: 'preparing', current: null, queue: [] }), __cls(tabEnCours(), 'qt'))"), ['Préparation…']);
  assert.deepEqual(en.own("(session = __session({ status: 'suspended', current: null, queue: [] }), __cls(tabEnCours(), 'qt'))"), ['—']);
  const pending = "(session = __session({ current: __t('v1', YT_PICK_TITLE, '', { guest: true }), queue: [] }), __cls(tabEnCours(), 'qt').concat(__cls(miniPlayer(), 'qt')))";
  assert.deepEqual(en.own(pending), ['Track picked in YouTube Music', 'Track picked in YouTube Music']);
  assert.deepEqual(fr.own(pending), ['Titre choisi dans YouTube Music', 'Titre choisi dans YouTube Music']);
  assert.deepEqual(en.own("(session = null, ps.title = '', ps.author = '', __cls(miniPlayer(), 'qt').concat(__cls(miniPlayer(), 'qa')))"), ['—', '']);

  // Dédicace : le prénom de l'auditeur sert d'exemple dans le champ « De la part de ».
  const from = "(session = __session(), __tag(tabEnCours(), 'input').find((el) => el.attrs.id === 'mdj-ded-from').attrs.placeholder)";
  assert.equal(en.run("settings.listenerName = 'Aucun'; " + from), 'Aucun');
  assert.equal(en.run("settings.listenerName = ''; " + from), 'your first name');
  assert.equal(fr.run("settings.listenerName = ''; " + from), 'ton prénom');
});

test('Historique : les titres et les artistes d’une émission passée tels quels', () => {
  const show = `session = null; histOpen.add('h1');
    showHistory = [{ id: 'h1', at: 1e12, end: 1e12 + 3600e3, label: 'Route · route', styles: 'Route', moment: 'Route', sel: __sel({ sub: 'all' }), guests: [], dedics: [],
      tracks: [{ t: 'Route', a: 'Sport', v: 'v3' }, { t: YT_PICK_TITLE, a: '', v: 'v4', g: 1 }, { t: 'Fête', a: 'Soirée', v: 'v2', sk: 1 }, { t: 'Soirée', a: 'Fête', v: 'v1' }] }];`;
  const en = panel('en');
  const fr = panel('fr');
  for (const p of [en, fr]) {
    p.run(show);
    // Du plus récent au plus ancien.
    assert.deepEqual(p.own("__cls(tabHistorique(), 'qt')").filter((t) => t !== p.run('tr(YT_PICK_TITLE)')), ['Soirée', 'Fête', 'Route']);
    assert.deepEqual(p.own("__cls(tabHistorique(), 'qa')"), ['Fête', 'Soirée', '', 'Sport']);
  }
  // Autour des données, l'interface reste traduite : le titre de la carte, les mentions, le titre d'attente.
  assert.deepEqual(en.own("__cls(tabHistorique(), 'qlock')"), [' · skipped', ' · picked in YouTube Music']);
  assert.deepEqual(fr.own("__cls(tabHistorique(), 'qlock')"), [' · passé', ' · choisi dans YouTube Music']);
  assert.equal(en.own("__cls(tabHistorique(), 'qt')")[2], 'Track picked in YouTube Music');
  assert.ok(en.own("__cls(tabHistorique(), 'label')").includes('Route · road trip'));
  assert.ok(fr.own("__cls(tabHistorique(), 'label')").includes('Route · route'));
});

test('Ambiance et styles : un style ajouté et ses sous-styles gardent leur nom, les libellés restent traduits', () => {
  const en = panel('en');
  const fr = panel('fr');
  // Les puces de style : celles de base traduites (« Électro » → « Electro »), les trois ajoutées telles quelles.
  const styles = plain(en.run("__chips(tabAmbiance(), 'Style')"));
  assert.deepEqual(styles.slice(-3), ['Route', 'Sport', 'Soirée']);
  assert.ok(styles.includes('Electro') && styles.includes('All styles') && !styles.includes('Électro'), styles.join(', '));
  assert.deepEqual(plain(fr.run("__chips(tabAmbiance(), 'Style')")).slice(-3), ['Route', 'Sport', 'Soirée']);
  // Ses sous-styles, sous un titre qui porte son nom. « Tous », lui, est un libellé.
  assert.deepEqual(plain(en.run("__chips(tabAmbiance(), 'Sub-style · Route')")), ['All', 'Fête', 'Sport']);
  assert.deepEqual(plain(fr.run("__chips(tabAmbiance(), 'Sous-style · Route')")), ['Tous', 'Fête', 'Sport']);
  assert.deepEqual(plain(en.run("sel = __sel({ style: 'u-sport', sub: 'all' }); __chips(tabAmbiance(), 'Sub-style · Sport')")), ['All', 'Aucun']);
  // Un style de base : son nom et ses sous-styles passent toujours par le dictionnaire.
  assert.deepEqual(plain(en.run("sel = __sel({ style: 'rap', sub: 'all' }); __chips(tabAmbiance(), 'Sub-style · Rap')")).slice(0, 2), ['All', 'French']);
  // Les moments sont des libellés : « Route », « Soirée », « Fête » et « Sport » y restent traduits.
  const moments = plain(en.run("__chips(tabAmbiance(), 'Moment')"));
  for (const m of ['Road trip', 'Evening party', 'Party', 'Workout']) assert.ok(moments.includes(m), m + ' absent de ' + moments.join(', '));
  for (const m of ['Route', 'Soirée', 'Fête', 'Sport']) assert.ok(!moments.includes(m) && plain(fr.run("__chips(tabAmbiance(), 'Moment')")).includes(m), m);

  // « Gérer les styles » : le nom de chaque style ajouté, ses sous-styles, et le repli quand il n'en a pas.
  for (const p of [en, fr]) p.run('stylesView = { add: false }; var __mine = __cls(tabStyles(), \'card\').find((c) => __cls(c, \'section\').length === customStyles.length); stylesView = null;');
  assert.deepEqual(en.own("__cls(__mine, 'white')"), ['My added styles', 'Route', 'Sport', 'Soirée']);
  assert.deepEqual(fr.own("__cls(__mine, 'white')"), ['Mes styles ajoutés', 'Route', 'Sport', 'Soirée']);
  assert.deepEqual(en.own("__cls(__mine, 'muted')"), ['Fête, Sport', 'Aucun', 'No sub-style']);
  assert.deepEqual(fr.own("__cls(__mine, 'muted')"), ['Fête, Sport', 'Aucun', 'Sans sous-style']);
});

test('Réglages : liste noire, « Je n’aime pas » et noms donnés par l’auditeur tels quels', () => {
  const en = panel('en');
  const fr = panel('fr');
  for (const p of [en, fr]) {
    p.run("session = null; learn.banned = { fete: 'Fête', soiree: 'Soirée', aucun: 'Aucun' }; learn.disliked = { a: 'Fête — Soirée', b: 'Route' }; regTab = 'lecture';");
    assert.deepEqual(p.own("__cls(tabReglages(), 'ambload')"), ['Aucun', 'Fête', 'Soirée']);
    assert.deepEqual(p.own("__cls(__cls(tabReglages(), 'histlist'), 'qa')"), ['Route', 'Fête — Soirée']);
    // Un animateur ou un univers enregistré sous un nom du dictionnaire.
    const options = p.own("__tag(profilePicker('x', 'Animateurs enregistrés', [{ name: 'Fête' }, { name: 'Route' }], [], () => {}, () => {}, null), 'option')");
    assert.deepEqual(options.slice(1), ['Fête', 'Route']);
    assert.equal(options[0], p === en ? 'Saved hosts…' : 'Animateurs enregistrés…');
  }
  // Le reste de la carte est toujours traduit.
  assert.ok(en.own("__cls(tabReglages(), 'white')").includes('Blocklist'));
  assert.ok(fr.own("__cls(tabReglages(), 'white')").includes('Liste noire'));
});
