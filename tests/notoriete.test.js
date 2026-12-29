'use strict';
// 2.77.8 (Luc, 29 décembre : « j'ai l'impression que l'extension via l'ia va chercher des titres pas connu à chaque
// fois […] peut être un réglage via une scroll bar ? ») : le curseur « Notoriété des titres », et la source gardée quand
// l'ambiance est mise à jour pendant une émission.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { DIR, loadBackground, loadPanel, FAKE_DOM } = require('./helpers');

const J = (x) => JSON.parse(JSON.stringify(x));
function panel() {
  const p = loadPanel();
  p.run(`${FAKE_DOM}; var __logs = []; dlog = (c, m, o) => __logs.push([c, m, o]); render = () => {}; applySound = () => {};
    settings.uiLang = 'fr'; hasKey = false; var __said = []; toast = (m) => __said.push(m);
    var __t = (a, n, x) => Object.assign({ artist: a, title: a + ' ' + n, key: C.keyOf(a, a + ' ' + n), style: 'rock', sub: '', energy: 3, flags: '', year: 2015, videoId: 'v' + a + n, duration: 200 }, x || {});
    var __s = (x, y) => Object.assign(newSession(Object.assign(clone(DEFAULT_SEL), { style: 'rock', moment: 'route' }, x || {}), {}), { status: 'playing' }, y || {});`);
  return p;
}
// Les fonctions de lecture d'une audience, prises dans yt-bridge.js.
function bridge() {
  const src = fs.readFileSync(path.join(DIR, 'yt-bridge.js'), 'utf8');
  const cut = (a, b) => src.slice(src.indexOf(a), src.indexOf(b, src.indexOf(a)));
  const ctx = vm.createContext({});
  vm.runInContext(cut('  function textOf(t) {', '\n  }\n') + '\n  }\n' + cut('  function countOf(text) {', '  async function artistPage(') + '\nthis.countOf = countOf; this.audienceOf = audienceOf;', ctx);
  return ctx;
}

test('l’audience d’un artiste se lit dans la langue du compte', () => {
  const b = bridge();
  const cases = [
    ['29.1M monthly audience', 29.1e6], ['29,1 M d’auditeurs par mois', 29.1e6], ['Audience mensuelle : 512 k', 512e3], ['1,2 Mio. Hörer', 1.2e6], ['12,3万', 123e3],
    ['450 mil oyentes', 450e3], ['1,2 mi de ouvintes', 1.2e6], ['850 тыс. слушателей', 850e3], ['3,4 млн слушателей', 3.4e6], ['29만명', 290e3], ['1.2億', 1.2e8],
    ['12 345 auditeurs', 12345], ['12.345 Hörer', 12345], ['987 auditeurs', 987], ['450 B dinleyici', 450e3], ['1,2 B aylık dinleyici', 1200], ['1,2 Md d’auditeurs par mois', 1.2e9], ['1.2B monthly audience', 1.2e9], ['1,2 Mrd. Hörer', 1.2e9], ['1,2 mil M de oyentes', 1.2e9], ['3,4 jt pendengar', 3.4e6], ['1,2 mill. lyttere', 1.2e6],
    ['Artiste', 0], ['', 0], ['1,2 लाख', 0]
  ];
  for (const [text, n] of cases) assert.equal(b.countOf(text), n, text);
  // Des abonnés, quand YouTube Music ne donne pas les auditeurs : cinq fois moins nombreux, en gros.
  assert.equal(b.audienceOf({ runs: [{ text: '450K subscribers' }] }), 2.25e6);
  assert.equal(b.audienceOf({ runs: [{ text: '450 k abonnés' }] }), 2.25e6);
  assert.equal(b.audienceOf({ runs: [{ text: '450K monthly audience' }] }), 450e3);
  assert.equal(b.audienceOf(undefined), 0);
});

// Une page d'artiste comme YouTube Music la renvoie (forme décrite par ytmusicapi), lue par le vrai yt-bridge.js.
async function readPage(head) {
  const src = fs.readFileSync(path.join(DIR, 'yt-bridge.js'), 'utf8');
  const end = src.lastIndexOf('})();');
  const runs = (text) => ({ runs: [{ text }] });
  const near = (id, name, sub) => ({ musicTwoRowItemRenderer: { title: runs(name), subtitle: sub ? runs(sub) : undefined, navigationEndpoint: { browseEndpoint: { browseId: id,
    browseEndpointContextSupportedConfigs: { browseEndpointContextMusicConfig: { pageType: 'MUSIC_PAGE_TYPE_ARTIST' } } } } } });
  const json = { header: { musicImmersiveHeaderRenderer: Object.assign({ title: runs('Vedette') }, head(runs)) },
    contents: { sectionListRenderer: { contents: [{ musicCarouselShelfRenderer: { contents: [near('UC1', 'Voisin un', '2,3 M d’auditeurs par mois'), near('UC2', 'Voisin deux', '450 k abonnés'), near('UC3', 'Voisin trois')] } }] } } };
  const el = () => ({ addEventListener() {}, querySelector: () => null, querySelectorAll: () => [] });
  const ctx = { console, URL, Date, Math, JSON, Promise, setTimeout: () => 0, clearTimeout() {}, setInterval: () => 0, clearInterval() {}, location: { origin: 'https://music.youtube.com', href: 'https://music.youtube.com/' },
    document: Object.assign(el(), { getElementById: () => null, cookie: '', documentElement: el(), body: el() }), navigator: { language: 'fr' }, addEventListener() {}, postMessage() {}, MutationObserver: function () { this.observe = () => {}; },
    ytcfg: { get: (k) => (k === 'INNERTUBE_CONTEXT' ? { client: {} } : '') }, fetch: async () => ({ ok: true, json: async () => json }) };
  ctx.window = ctx;
  vm.createContext(ctx);
  vm.runInContext(src.slice(0, end) + 'window.__artistPage = artistPage;' + src.slice(end), ctx);
  return J(await ctx.__artistPage('UC0', 5));
}
test('la page d’un artiste donne son audience et celle de ses voisins', async () => {
  const p = await readPage((runs) => ({ monthlyListenerCount: runs('29,1 M d’auditeurs par mois'), subscriptionButton: { subscribeButtonRenderer: { subscriberCountText: runs('3,86 M') } } }));
  assert.equal(p.aud, 29.1e6);
  assert.deepEqual(p.similar.map((x) => [x.id, x.aud]), [['UC1', 2.3e6], ['UC2', 2.25e6], ['UC3', 0]]);
  const q = await readPage((runs) => ({ subscriptionButton: { subscribeButtonRenderer: { subscriberCountText: runs('300 k') } } }));
  assert.equal(q.aud, 1.5e6, 'sans auditeurs, d’après ses abonnés');
  assert.equal((await readPage(() => ({}))).aud, 0);
});

test('Similaires, de bout en bout : les artistes explorés, leurs titres marqués, l’audience gardée, le journal', async () => {
  const p = panel();
  p.run(`artistCache = { names: {}, pages: {} }; saveArtistCache = () => {};
    var __asked = []; call = async (what, id) => { __asked.push(id); const big = id[0] === 'B'; return { id, name: (big ? 'Grande vedette ' : 'Petit groupe ') + id, aud: big ? 4e7 : 9e3, about: '', similar: [],
      songs: [1, 2, 3, 4].map((n) => ({ videoId: id + n, title: 'Chanson ' + id + n, artists: [(big ? 'Grande vedette ' : 'Petit groupe ') + id], duration: 200 })) }; };
    session = __s({ source: 'similar', fame: 75 }, { source: 'similar', pool: [], levels: [[]] });
    session.sim = { queue: [], seen: new Set(), done: [], energy: 3 };
    for (let i = 0; i < 30; i++) { const big = i % 5 === 0; session.sim.queue.push({ depth: 1, from: 'X', id: (big ? 'B' : 'P') + i, name: (big ? 'Grande vedette B' : 'Petit groupe P') + i, aud: big ? 4e7 : 9e3 }); }`);
  assert.ok(await p.run('expandSimilar(session, 8)') > 0);
  assert.equal(J(p.run('__asked')).filter((x) => x[0] === 'B').length, 6, 'trois artistes connus sur quatre');
  const pool = J(p.run('session.pool.map((t) => [t.videoId[0], t.known, t.aud])'));
  assert.ok(pool.length >= 16);
  for (const [k, known, aud] of pool) assert.deepEqual([known, aud], k === 'B' ? [true, 4e7] : [false, 9e3]);
  assert.equal(p.run("artistAudience('Grande vedette B0')"), 4e7, 'l’audience reste connue sans relire la page');
  const log = J(p.run("__logs.find((x) => x[1] === 'exploration')[2]"));
  assert.equal(log.notoriete, 'Plutôt connus');
  assert.ok(Object.values(log.auditeurs_par_mois).includes('40 M') && Object.values(log.auditeurs_par_mois).includes('9 k'));
  assert.ok(log.titres_connus > log.titres / 2);
});

test('connu ou pas : l’audience, le catalogue intégré, l’avis de l’IA', () => {
  const p = panel();
  const known = (code) => p.run('knownOf(' + code + ')');
  assert.equal(known("__t('Zorglub Trio', 1, { aud: 3e7 })"), true);
  assert.equal(known("__t('Zorglub Trio', 1, { aud: 2e4 })"), false);
  assert.equal(known("__t('Zorglub Trio', 1, { aud: 3.9e6 })"), false, 'des reprises au piano à 3,9 M (journal du 29 décembre)');
  assert.equal(known("__t('Zorglub Trio', 1)"), null, 'rien pour en juger');
  assert.equal(known("__t('Zorglub Trio', 1, { learned: true })"), false);
  assert.equal(known('BASE_CATALOG[0]'), true);
  assert.equal(known("__t('Zorglub Trio', 1, { known: true })"), true);
  assert.equal(known("Object.assign({}, BASE_CATALOG[0], { known: false })"), false);
});

test('Similaires : les artistes suivent le curseur, avant ils sortaient au hasard', () => {
  const p = panel();
  const share = (fame) => p.run(`(() => {
    const s = __s({ source: 'similar', fame: ${fame} });
    s.sim = { queue: [], seen: new Set(), done: [], energy: 3 };
    for (let i = 0; i < 80; i++) s.sim.queue.push({ depth: 1, id: 'U' + i, name: 'Inconnu numéro ' + i, aud: i % 4 ? 2e4 + i : 5e7 + i });
    let k = 0;
    for (let i = 0; i < 16; i++) { const a = nextSimArtist(s); if (simArtistSeen(s, a, { aud: a.aud }).known) k++; }
    return k + '/' + s.sim.queue.length;
  })()`);
  assert.equal(share(0), '0/64');
  assert.equal(share(25), '4/64');
  assert.equal(share(50), '8/64');
  assert.equal(share(75), '12/64');
  assert.equal(share(100), '16/64');
});

test('les audiences du journal du 29 décembre : cinq artistes connus sur dix-sept', () => {
  const p = panel();
  const list = { 'John Williams': 215e6, 'The Original Movies Orchestra': 28e3, 'Nick Phoenix': 3.1e6, Pianistec: 3.9e6, 'James Newton Howard': 63.8e6, 'Luke Chu': 122e3, 'Christopher Lennertz': 100e6, 'Hans Zimmer': 366e6, 'Inon Zur': 1e6,
    'David Arnold': 72e3, 'Karl Jenkins': 4.7e6, 'Mathias Fritsche': 22.5e6, 'Bear McCreary': 5.2e6, 'John Barry': 265e3, 'Anna Lapwood': 2.8e6, 'Jerry Goldsmith': 4.3e6, 'John Dreamer': 1.6e6 };
  assert.deepEqual(Object.keys(list).filter((n) => p.run(`artistKnown(${JSON.stringify(n)}, ${list[n]})`)), ['John Williams', 'James Newton Howard', 'Christopher Lennertz', 'Hans Zimmer', 'Mathias Fritsche']);
  assert.deepEqual(J(p.run('[366e6, 1.23e9, 9e3, 0].map(audText)')), ['366 M', '1,2 Md', '9 k', '?']);
});

test('Similaires : style de niche, artiste de départ, audiences illisibles', () => {
  const p = panel();
  const s = "var __q = __s({ source: 'similar', fame: 100 }); __q.sim = { queue: [], seen: new Set(), done: [], energy: 3 };";
  // Aucun artiste au seuil : les plus écoutés du lot, qui comptent alors comme connus.
  p.run(s + "for (let i = 0; i < 40; i++) __q.sim.queue.push({ depth: 1, id: 'N' + i, name: 'Niche numéro ' + i, aud: 1000 * (i + 1) }); var __a = nextSimArtist(__q);");
  assert.ok(p.run('__a.aud') >= 30000, 'parmi le quart le plus écouté : ' + p.run('__a.aud'));
  assert.equal(p.run('simArtistSeen(__q, __a, { aud: __a.aud }).known'), true);
  // « Mix de ce titre » : son artiste d'abord, même peu connu.
  p.run(s + "__q.sim.queue.push({ depth: 0, id: 'S', name: 'Départ discret', aud: 10 }, { depth: 1, id: 'K', name: 'Vedette bidon', aud: 9e7 });");
  assert.equal(p.run('nextSimArtist(__q).id'), 'S');
  assert.equal(p.run('nextSimArtist(__q).id'), 'K');
  // Rien de lisible : comme avant, le premier de la file.
  p.run(s + "__q.sim.queue.push({ depth: 1, id: 'A', name: 'Sans audience un', aud: 0 }, { depth: 1, id: 'B', name: 'Sans audience deux', aud: 0 });");
  assert.equal(p.run('nextSimArtist(__q).id'), 'A');
  assert.equal(p.run("__q.sim.fame"), undefined);
  // La page de l'artiste dément l'audience affichée chez ses voisins : c'est elle qui compte.
  p.run(s + "__q.sim.queue.push({ depth: 1, id: 'P', name: 'Surestimé', aud: 2e7 });");
  assert.equal(p.run('simArtistSeen(__q, nextSimArtist(__q), { aud: 3e4 }).known'), false);
});

test('au fil des titres, la part de titres connus suit le curseur', () => {
  const p = panel();
  const share = (fame) => p.run(`(() => {
    const s = __s({ source: 'similar', fame: ${fame} });
    s.pool = [];
    for (let i = 0; i < 260; i++) s.pool.push(__t('Artiste ' + i, 1, { known: i % 2 === 0, simFrom: 'X', energy: 2 + i % 3 }));
    s.levels = C.poolLevels(s.pool, s.sel);
    let k = 0;
    for (let i = 0; i < 80; i++) {
      const t = C.pickTrack(s.levels, pickCtx(s, 3));
      s.usedKeys.add(t.key); s.played.push(t);
      if (t.known) k++;
    }
    return k / 80;
  })()`);
  const within = (fame, lo, hi) => { const v = share(fame); assert.ok(v >= lo && v <= hi, 'cran ' + fame + ' : ' + v); };
  within(0, 0, 0.06);
  within(25, 0.14, 0.38);
  within(50, 0.38, 0.62);
  within(75, 0.62, 0.86);
  within(100, 0.94, 1);
});

test('le curseur ne compte pas pour la radio automatique, ni pour Mes J’aime sans mélange', () => {
  const p = panel();
  const f = (x) => p.run('fameOf(Object.assign(clone(DEFAULT_SEL), ' + x + '))');
  assert.equal(f('{}'), 50, 'Mix au départ');
  assert.equal(f('{ fame: undefined }'), 50, 'réglages enregistrés avant la 2.77.8');
  assert.equal(f('{ fame: null }'), 50);
  assert.equal(f("{ source: 'auto', fame: 100 }"), null);
  assert.equal(f("{ source: 'likes', fame: 100 }"), null);
  assert.equal(f("{ source: 'likes', likesMix: '2', fame: 100 }"), 100);
  assert.equal(p.run("fameNow(__s({ source: 'similar', fame: 100 }, { focus: { artists: [], rare: true } }))"), null, 'des titres méconnus demandés par la description');
  assert.equal(p.run("fameNow(__s({ source: 'similar', fame: 0 }))"), 0);
});

test('la même consigne pour l’IA : description, choix des animateurs et titres des invités', async () => {
  const bg = loadBackground({ apiKey: 'sk-test' });
  const ask = (x) => { bg.__p = Object.assign({ prompt: 'du rock pour rouler', count: 12 }, x); return bg.run('buildPlaylistPrompt(__p)'); };
  assert.match(ask({ fame: 100 }), /NOTORIÉTÉ DES TITRES, sauf si la description demande autre chose : presque que des titres que beaucoup de gens reconnaissent/);
  assert.match(ask({ fame: 0 }), /presque que des titres peu connus du grand public/);
  assert.match(ask({ fame: 50 }), /environ un titre sur deux/);
  for (const x of [{}, { fame: null }, { fame: 100, rare: true }, { fame: 100, focus: { artists: ['ZZ Top'], open: false, rare: true } }]) assert.doesNotMatch(ask(x), /NOTORIÉTÉ DES TITRES/, JSON.stringify(x));
  // Découverte n'écarte les tubes que sur les deux crans « peu connus ».
  for (const fame of [undefined, 0, 25]) assert.match(ask({ discover: true, fame }), /Évite les tubes les plus connus/, String(fame));
  for (const fame of [50, 75, 100]) {
    assert.doesNotMatch(ask({ discover: true, fame }), /Évite les tubes/, String(fame));
    assert.match(ask({ discover: true, fame }), /Au moins 70 % des artistes/, String(fame));
  }
  const pickAsk = async (fn, x) => {
    bg.run('__calls.length = 0');
    bg.__p = Object.assign({ kind: 'coeur', name: 'Zoé', guest: 'Zoé', energy: 3 }, x);
    await bg.run(fn + '(__p)').catch(() => null);
    return JSON.stringify(bg.run('__calls'));
  };
  for (const fn of ['hostPick', 'guestPick']) {
    assert.match(await pickAsk(fn, { fame: 100 }), /L’auditeur veut surtout des titres connus/, fn);
    assert.match(await pickAsk(fn, { fame: 0 }), /L’auditeur veut surtout des titres peu connus/, fn);
    const mix = await pickAsk(fn, { fame: 50 });
    assert.ok(mix.includes('CONTRAINTES'), fn);
    assert.doesNotMatch(mix, /L’auditeur veut surtout/, fn);
  }
});

test('le curseur dans l’onglet Ambiance : à cinq crans, sur Mix, caché quand il ne sert pas', () => {
  const p = panel();
  p.run('session = null; sel = clone(DEFAULT_SEL);');
  const slider = () => p.run("__tag(tabAmbiance(), 'input').filter((x) => x.attrs.id === 'mdj-fame').length");
  // Essentiel (dans « Affiner », déplié), Tout voir, et plein écran.
  for (const view of ["settings.uiLevel = 'essentiel'; settings.panelFull = false; uiOpen.add('amb-affiner')", "settings.uiLevel = 'tout'; settings.panelFull = false", "settings.uiLevel = 'tout'; settings.panelFull = true"]) {
    p.run(view);
    p.run("sel.source = 'similar';");
    assert.equal(slider(), 1, 'affichage ' + view);
    p.run("sel.source = 'auto';");
    assert.equal(slider(), 0, 'radio automatique, affichage ' + view);
  }
  p.run("sel.source = 'similar'; sel.fame = undefined; var __f = fameSection();");
  assert.ok(J(p.run("__tag(__f, 'span').map(__own)")).includes('Mix'));
  assert.deepEqual(J(p.run("(() => { const a = __tag(__f, 'input')[0].attrs; return [a.min, a.max, a.step, a['aria-valuetext']]; })()")), ['0', '100', '25', 'Mix']);
  p.run("__tag(__f, 'input')[0].on.input({ target: Object.assign(__tag(__f, 'input')[0], { value: '100' }) });");
  assert.equal(p.run('sel.fame'), 100);
  assert.ok(J(p.run("__cls(__f, 'muted').map(__own)")).includes('Presque que des titres connus'));
  p.run("sel.source = 'all'; sel.fame = 0;");
  assert.ok(J(p.run("__cls(fameSection(), 'muted').map(__own)")).some((x) => /autant que possible/.test(x)), 'le catalogue ne promet pas ce qu’il n’a pas');
});

test('pendant une émission : la suite est refaite, les titres annoncés restent, rien de cherché s’il y a de quoi', async () => {
  const p = panel();
  p.run(`var __explored = 0; expandSimilar = async () => { __explored++; return 0; }; var __filled = 0; ensureQueue = () => { __filled++; return Promise.resolve(); };
    lockedCount = () => 1;
    session = __s({ source: 'similar', fame: 50 }, { source: 'similar', current: __t('Un', 1), queue: [__t('Deux', 1), __t('Trois', 1), __t('Quatre', 1, { pick: { name: 'Zoé', teased: true } })] });
    session.sim = { queue: [], seen: new Set(), done: [], energy: 3, fame: { n: 5, k: 1 } };
    session.pool = []; for (let i = 0; i < 9; i++) session.pool.push(__t('Vedette ' + i, 1, { known: true }));
    for (const t of session.queue) session.usedKeys.add(t.key);
    sel = Object.assign(clone(session.sel), { fame: 100 });`);
  await p.run('applyFameNow()');
  assert.equal(p.run('session.sel.fame'), 100);
  assert.deepEqual(J(p.run('session.queue.map((t) => t.artist)')), ['Deux', 'Quatre'], 'le titre annoncé et celui qu’un animateur a promis restent');
  assert.equal(p.run("session.usedKeys.has(C.keyOf('Trois', 'Trois 1'))"), false);
  assert.equal(p.run('__explored'), 0);
  assert.equal(p.run('__filled'), 1);
  assert.match(p.run('__said[0]'), /dès les prochains titres/);
  // De l'autre côté, la réserve est vide : quelques artistes sont explorés d'abord.
  p.run('sel.fame = 0;');
  await p.run('applyFameNow()');
  assert.equal(p.run('__explored'), 1);
  // Rien n'a bougé : rien à faire.
  await p.run('applyFameNow()');
  assert.equal(p.run('__filled'), 2);
});

test('une description : la liste de l’IA est complétée une seule fois après un changement de cran', () => {
  const p = panel();
  p.run("var __c = __s({ fame: 100 }, { source: 'claude', pool: [__t('Un', 1, { known: false }), __t('Deux', 1, { known: false }), __t('Trois', 1, { known: true })] });");
  assert.equal(p.run('famePoolShort(__c)'), false, 'première liste pas encore demandée');
  p.run('__c.poolFame = 50;');
  assert.equal(p.run('famePoolShort(__c)'), true);
  p.run('__c.poolFame = 100;');
  assert.equal(p.run('famePoolShort(__c)'), false, 'déjà redemandée');
  p.run('__c.sel.fame = 50;');
  assert.equal(p.run('famePoolShort(__c)'), false, 'Mix prend de tout');
});

test('« Mettre à jour l’ambiance » garde Similaires et Mes J’aime (journal du 29 décembre)', () => {
  const p = panel();
  for (const source of ['similar', 'likes']) {
    const r = J(p.run(`(() => {
      const s = __s({ source: '${source}' }, { source: '${source}' });
      s.pool = ['Un', 'Deux', 'Trois'].map((a) => __t(a, 1));
      s.sim = { queue: [], seen: new Set(), done: [], energy: 3 };
      s.sel.energy = 5;
      refreshSessionSel(s);
      return { artists: Array.from(new Set([].concat(...s.levels).map((t) => t.artist))), energy: s.sim.energy };
    })()`));
    assert.deepEqual(r.artists.sort(), ['Deux', 'Trois', 'Un'], source + ' : ses titres, pas le catalogue intégré');
    assert.equal(r.energy, 5);
  }
  assert.ok(p.run("(() => { const s = __s({}, { source: 'catalog' }); refreshSessionSel(s); return s.levels[0].length; })()") > 50, 'le catalogue reste le catalogue');
});

test('Similaires : un autre style refait la réserve, une autre énergie non', () => {
  const p = panel();
  const source = (was, now) => p.run(`(() => { const s = __s(${JSON.stringify(was)}, { source: 'similar' }); sel = Object.assign(clone(s.sel), ${JSON.stringify(now)}); const x = pendingAmb(s); return !!(x && x.source); })()`);
  assert.equal(source({ source: 'similar' }, { style: 'electro' }), true);
  assert.equal(source({ source: 'similar' }, { era: '80' }), true);
  assert.equal(source({ source: 'similar' }, { energy: 5 }), false);
  assert.equal(source({ source: 'similar', seed: { artist: 'A', title: 'B' } }, { style: 'electro' }), false, 'un Mix de ce titre part toujours du même');
  assert.equal(source({ source: 'likes', likesMix: '2' }, { style: 'electro' }), true);
  assert.equal(source({ source: 'all' }, { style: 'electro' }), false);
  assert.equal(source({ source: 'similar' }, { fame: 100 }), false, 'le curseur s’applique sans mise à jour');
});
