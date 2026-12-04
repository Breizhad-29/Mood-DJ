'use strict';
// 2.57 : l'IA invente aussi la façon de jouer. Jusqu'à la 2.56, les animateurs tiraient leur façon de jouer dans trois
// listes fixes : 10 dynamiques de dialogue, les variantes d'un sujet et 12 façons de revenir à la musique. Maintenant,
// une occasion sur douze est laissée à l'IA (une fois par émission pour chaque sorte) : elle invente, le note sur une
// ligne cachée, et Mood DJ l'ajoute à la liste selon le réglage « Nouvelles créations de l'IA » (Jamais, À valider,
// Libre). Une copie, un motif épuisé ou un texte trop long n'est pas gardé. La carte « Familles de thèmes » devient
// « Créations de l'IA ».
const test = require('node:test');
const assert = require('node:assert/strict');
const { loadPanel, loadBackground, FAKE_DOM } = require('./helpers');

const plain = (x) => JSON.parse(JSON.stringify(x));
const reply = (text, hidden) => text + '\n@@MDJ@@' + JSON.stringify(hidden);

test('le stockage : trois listes neuves, nettoyées et plafonnées ; un ancien stockage les reçoit vides', () => {
  const p = loadPanel();
  assert.deepEqual(plain(p.run('cleanThemeStore({})')).dyns, []);
  const st = plain(p.run("cleanThemeStore({ dyns: [{ id: 'ia_abc123', t: 'l’un joue les experts, l’autre pose des questions naïves', status: 'ok', uses: 2 }, { t: 'court' }]," +
    " twists: [{ t: 'raconté à l’envers', list: 'recit', duo: 1 }, { t: 'une liste inconnue', list: 'zzz' }], pivots: [{ t: 'un silence, puis le titre part tout seul', solo: true }], goneMade: ['x'] })"));
  assert.deepEqual(st.dyns.map((x) => [x.id, x.status, x.uses]), [['ia_abc123', 'ok', 2]], 'trop court : écarté');
  assert.deepEqual(st.twists.map((x) => [x.t, x.list, x.duo, x.status]), [['raconté à l’envers', 'recit', true, 'pending'], ['une liste inconnue', 'recit', false, 'pending']]);
  assert.deepEqual(st.pivots.map((x) => [x.solo, x.duo]), [[true, false]]);
  assert.deepEqual(st.goneMade, ['x']);
  // Plafonds : 20 dynamiques, 30 variantes, 20 retours.
  const many = (n, f) => Array.from({ length: n }, (_, i) => f(i));
  const big = plain(p.run('cleanThemeStore(' + JSON.stringify({ dyns: many(25, (i) => ({ t: 'dynamique inventée numéro ' + i })), twists: many(35, (i) => ({ t: 'variante ' + i, list: 'avis' })), pivots: many(25, (i) => ({ t: 'retour inventé numéro ' + i })) }) + ')'));
  assert.deepEqual([big.dyns.length, big.twists.length, big.pivots.length], [20, 30, 20]);
  assert.deepEqual(plain(p.run('THEME_SHOW_MAX')), { f: 1, s: 3, v: 3, d: 1, t: 1, p: 1 });
});

test('ce qui est gardé : selon le réglage, une seule par émission, ni copie, ni motif épuisé, ni texte trop court ou trop long', () => {
  const p = loadPanel();
  p.run("var __logs = []; dlog = (c, m, d) => { __logs.push(m); }; store = () => {}; themeStore = cleanThemeStore({}); airJournal = []; settings.themeCreate = 'review';" +
    "var __s = { id: 's1', variety: {} };");
  const add = (w, t, extra) => p.run('madeAdd(__s, ' + JSON.stringify(w) + ', ' + JSON.stringify(t) + ', ' + JSON.stringify(extra || {}) + ')');
  // « À valider » : gardée, en attente.
  assert.equal(add('d', '« L’un joue les experts, l’autre pose des questions faussement naïves. »'), 'l’un joue les experts, l’autre pose des questions faussement naïves');
  assert.equal(p.run('themeStore.dyns[0].status'), 'pending');
  assert.match(p.run('themeStore.dyns[0].id'), /^ia_[a-z0-9]+$/);
  // Une seule dynamique par émission.
  assert.equal(add('d', 'l’un raconte tout au ralenti, l’autre accélère pour lui'), null);
  assert.ok(plain(p.run('__logs')).some((m) => /déjà une cette émission/.test(m)));
  // Une copie (même idée qu'une dynamique de départ) : pas gardée.
  p.run("__s = { id: 's2', variety: {} };");
  assert.equal(add('d', 'l’un taquine gentiment, l’autre encaisse avec humour'), null);
  assert.ok(plain(p.run('__logs')).some((m) => /ressemble à/.test(m)));
  // Trop court, trop long.
  assert.equal(add('d', 'complices'), null);
  assert.equal(add('d', 'x'.repeat(170)), null);
  // Un motif épuisé de l'émission : pas gardée.
  p.run("motifsUsed = () => [{ name: 'la pendule du camion', head: 'pendule' }];");
  assert.equal(add('d', 'l’un ne quitte pas la pendule des yeux, l’autre le ramène au micro'), null);
  assert.ok(plain(p.run('__logs')).some((m) => /motif épuisé/.test(m)));
  p.run('motifsUsed = () => [];');
  // « Libre » : acceptée tout de suite. Une variante garde sa liste, un retour dit s'il faut être deux.
  p.run("settings.themeCreate = 'free';");
  assert.equal(add('t', 'raconté comme un bulletin météo', { list: 'recit', duo: false }), 'raconté comme un bulletin météo');
  assert.deepEqual(plain(p.run('themeStore.twists[0]')).list, 'recit');
  assert.equal(p.run('themeStore.twists[0].status'), 'ok');
  assert.equal(add('p', 'l’un fait mine de raccrocher le téléphone et lance le titre', { duo: true, solo: false }), 'l’un fait mine de raccrocher le téléphone et lance le titre');
  assert.equal(p.run('themeStore.pivots[0].duo'), true);
  // « Jamais » : rien.
  p.run("settings.themeCreate = 'off'; __s = { id: 's3', variety: {} };");
  assert.equal(add('t', 'raconté du point de vue du micro', { list: 'recit' }), null);
  // Liste pleine : 20 dynamiques au plus.
  p.run("settings.themeCreate = 'free'; themeStore.dyns = Array.from({ length: 20 }, (_, i) => ({ id: 'ia_x' + i, t: 'dynamique inventée numéro ' + i, status: 'ok', uses: 0, last: 0, at: 0 })); __s = { id: 's4', variety: {} };");
  assert.equal(add('d', 'l’un parle en chuchotant, l’autre en criant, sans raison'), null);
});

test('les créations acceptées sont tirées avec les listes de départ ; celles en attente, jamais', () => {
  const p = loadPanel();
  p.run("store = () => {}; themeStore = cleanThemeStore({ dyns: [{ id: 'ia_ok0001', t: 'l’un joue les experts, l’autre les candides', status: 'ok' }, { id: 'ia_wait01', t: 'l’un fait tout au ralenti, l’autre presse', status: 'pending' }]," +
    " twists: [{ t: 'raconté comme un bulletin météo', list: 'recit', status: 'ok' }, { t: 'raconté à reculons', list: 'recit', status: 'pending' }]," +
    " pivots: [{ t: 'l’un fait mine de raccrocher le téléphone et lance le titre', duo: true, status: 'ok' }, { t: 'un retour en attente de validation', status: 'pending' }] });" +
    "motifsUsed = () => [];");
  p.run("var __d = []; for (var i = 0; i < 400; i++) { var __s = { variety: {} }; var d = pickDynamic(__s, null, 'expressif'); __d.push(d.id); }");
  const ids = plain(p.run('__d'));
  assert.ok(ids.includes('ia_ok0001'), 'la dynamique acceptée sort');
  assert.ok(!ids.includes('ia_wait01'), 'celle en attente, jamais');
  assert.ok(p.run("themeStore.dyns[0].uses") > 0);
  // En ton intime ou sobre, seulement des dynamiques calmes : jamais une de l'IA.
  p.run("var __c = []; for (var i = 0; i < 300; i++) __c.push(pickDynamic({ variety: {} }, null, 'sobre').id);");
  assert.ok(!plain(p.run('__c')).includes('ia_ok0001'));
  p.run("var __t = []; for (var i = 0; i < 600; i++) __t.push(drawTwist({ variety: {} }, 'quotidien', false));");
  const tw = plain(p.run('__t'));
  assert.ok(tw.includes('raconté comme un bulletin météo'));
  assert.ok(!tw.includes('raconté à reculons'));
  p.run("var __p = []; for (var i = 0; i < 400; i++) __p.push(drawPivot({ variety: {} }, false));");
  const pv = plain(p.run('__p'));
  assert.ok(pv.includes('l’un fait mine de raccrocher le téléphone et lance le titre'));
  assert.ok(!pv.includes('un retour en attente de validation'));
  // Seul à l'antenne : pas un retour qui demande d'être deux.
  p.run("var __q = []; for (var i = 0; i < 400; i++) __q.push(drawPivot({ variety: {} }, true));");
  assert.ok(!plain(p.run('__q')).includes('l’un fait mine de raccrocher le téléphone et lance le titre'));
});

test('consignes : l’IA invente la dynamique ou le retour à la musique, sans recopier les exemples, et le dit sur une ligne cachée', async () => {
  const bg = loadBackground({ reply: "A: Alors, l'expert, ton avis ?\nB: Je ne suis expert de rien.\nDYNAMIQUE NEUVE : l'un joue les experts, l'autre les candides\nRETOUR NEUF : l'un éteint la lumière du studio et lance le titre\nCARNET : l'expert" });
  const base = { kind: 'interlude', host: 'Jeff', cohost: 'Laeti', duo: true, turns: 4, next: 'Titre de Artiste', chatMode: true, pivot: '', angle: 'Un moment de bavardage.' };
  let out = await bg.run('writeAnnouncement')(Object.assign({}, base, { invent: { dyn: ['ils sont complices', 'l’un taquine'], pivot: ['l’un coupe court d’un mot'], twist: false } }));
  const u = bg.__calls[0].body.messages[0].content;
  assert.match(u, /Dynamique de cette intervention : invente-la toi-même[^\n]*« ils sont complices », « l’un taquine »[^\n]*« DYNAMIQUE NEUVE : … »/);
  assert.match(u, /RETOUR À LA MUSIQUE, cette fois : invente-le toi-même[^\n]*« l’un coupe court d’un mot »[^\n]*« RETOUR NEUF : … »/);
  const cut = out.indexOf('\n@@MDJ@@');
  assert.equal(out.slice(0, cut), "A: Alors, l'expert, ton avis ?\nB: Je ne suis expert de rien.", 'les lignes cachées ne sont jamais lues');
  const h = JSON.parse(out.slice(cut + 8));
  assert.equal(h.dyn, "l'un joue les experts, l'autre les candides");
  assert.equal(h.pivot, "l'un éteint la lumière du studio et lance le titre");
  // Pas demandées cette fois : les lignes restent cachées, mais ne sont pas retenues.
  out = await bg.run('writeAnnouncement')(Object.assign({}, base, { pivot: 'le titre arrive sans transition', dynamic: 'ils sont complices' }));
  assert.doesNotMatch(out, /DYNAMIQUE NEUVE|RETOUR NEUF|"dyn"|"pivot"/);
  assert.match(bg.__calls[1].body.messages[0].content, /RETOUR À LA MUSIQUE, cette fois : le titre arrive sans transition/);
  // Une variante demandée (dans l'angle) : sa ligne est retenue.
  bg.__reply = "A: Bon.\nB: Bon.\nVARIANTE NEUVE : raconté comme un bulletin météo";
  out = await bg.run('writeAnnouncement')(Object.assign({}, base, { invent: { twist: true } }));
  assert.equal(JSON.parse(out.slice(out.indexOf('\n@@MDJ@@') + 8)).twist, 'raconté comme un bulletin météo');
  // Seul à l'antenne : pas de dynamique à inventer.
  await bg.run('writeAnnouncement')(Object.assign({}, base, { duo: false, invent: { dyn: ['x'] } }));
  assert.doesNotMatch(bg.__calls[3].body.messages[0].content, /DYNAMIQUE NEUVE/);
});

// Une émission de test à deux, dont l'IA est stubée : __replies, la réponse suivante ; __calls, ce qui lui est envoyé.
const SETUP = "var __calls = []; var __replies = []; claude = async (action, payload) => { if (action === 'announce') { __calls.push(JSON.parse(JSON.stringify(payload))); return __replies.length ? __replies.shift() : 'A: Bon.\\nB: Bon.'; } return {}; };" +
  "factsFor = async () => ({ text: 'Le titre a été écrit en une nuit.', src: 'wiki' }); genreFacts = async () => ({ title: 'Rock', text: 'Le rock.' }); weatherLine = async () => '';" +
  "speak = async () => {}; call = async () => ({ ok: true }); callSafe = async () => ({ ok: true }); store = () => {}; toldCache = {}; airJournal = []; wikiCache = {}; airLog = { gag: '', chat: [], topics: {} };" +
  "Object.assign(settings, { radio: true, programme: false, claudeAnnounce: true, radioFreq: 'every', rhythm: 'regulier', guestFreq: 0, hostPicks: 0, loreLevel: 0, voiceEngine: 'gemini', duo: true, emotion: 'expressif', hostName: 'Laeti', cohostName: 'Jeff', themeCreate: 'review' });" +
  "hasKey = true; hasGemini = true; hasGemini1 = true; settings.micDistance = 'off'; micPlanFor = () => null;" +
  "settings.talkMix = { titres: 0, anecdotes: 0, discussions: 0, jeux: 0, bavardage: 100 }; themeStore = cleanThemeStore({}); themeCarteBlanche = () => false; themeOpenSlot = () => '';" +
  "var __t = (k) => ({ key: 'k' + k, title: 'Titre ' + k, artist: 'Artiste ' + k, energy: 3 });" +
  "var __mk = (id) => ({ id: id || 's1', sel: clone(DEFAULT_SEL), queue: [], played: [], lastLines: [], startedAt: Date.now(), transitions: 3 });";

test('à l’antenne : la création demandée part avec l’intervention et n’est gardée que si elle passe à l’antenne', async () => {
  const p = loadPanel();
  p.run(SETUP + "var __s = __mk(); madeCarte = (s, w) => w === 'd' || w === 'p';");
  p.run('__replies.push(' + JSON.stringify(reply('A: Alors, l’expert ?\nB: Moi ? Jamais.', { carnet: 'l’expert', themes: [], dyn: 'l’un joue les experts, l’autre les candides', pivot: 'l’un éteint la lumière du studio et lance le titre' })) + ');');
  const a = await p.run("prepareAnnouncement(__s, 'interlude', __t(1), __t(2), Date.now() + 6e4, { voice: 'later' })");
  const c = plain(p.run('__calls[0]'));
  assert.ok(c.invent && c.invent.dyn.length >= 10, 'les dynamiques à ne pas recopier');
  assert.ok(c.invent.dyn.includes("ils sont sur la même longueur d'onde : complicité tranquille, ils s'amusent ensemble, aucune pique"));
  assert.equal(c.dynamic, '');
  assert.ok(c.chatMode && c.invent.pivot.length >= 10 && c.pivot === '', 'retour à inventer : pas de retour imposé');
  // Préparée, pas encore dite : rien de gardé.
  assert.equal(p.run('themeStore.dyns.length'), 0);
  await p.run('sayIt')(a);
  const st = plain(p.run('themeStore'));
  assert.deepEqual(st.dyns.map((x) => [x.t, x.status]), [['l’un joue les experts, l’autre les candides', 'pending']]);
  assert.deepEqual(st.pivots.map((x) => [x.t, x.duo]), [['l’un éteint la lumière du studio et lance le titre', true]]);
  // Une seule de chaque par émission : plus rien n'est demandé ensuite.
  p.run('madeCarte = __madeCarte; Math.__r = Math.random; Math.random = () => 0;');
  try {
    assert.equal(p.run("madeCarte(__s, 'd')"), false);
    assert.equal(p.run("madeCarte(__s, 'p')"), false);
    assert.equal(p.run("madeCarte(__s, 't')"), true, 'la variante, elle, reste à faire');
    assert.equal(p.run("madeCarte(__mk('s2'), 'd')"), true, 'une autre émission');
    // Pas d'IA pour écrire (pas de clé, puissance économe, exemple des Réglages) : jamais.
    p.run("hasKey = false;");
    assert.equal(p.run("madeCarte(__mk('s3'), 'd')"), false);
    p.run("hasKey = true; settings.aiPower = 'eco';");
    assert.equal(p.run("madeCarte(__mk('s4'), 'd')"), false);
    p.run("settings.aiPower = 'normal';");
    assert.equal(p.run("madeCarte(Object.assign(__mk('s5'), { demo: 'talkover' }), 'd')"), false);
  } finally { p.run('Math.random = Math.__r;'); }
});

test('à l’antenne : une variante à inventer va dans l’angle, avec les variantes de la famille du sujet', async () => {
  const p = loadPanel();
  p.run(SETUP + "var __s = __mk(); madeCarte = (s, w) => w === 't'; settings.themeCreate = 'free';");
  p.run('__replies.push(' + JSON.stringify(reply('A: Ce matin, il pleuvait des cordes.\nB: Et tu as pris ton vélo, évidemment.', { carnet: 'la pluie', themes: [], twist: 'raconté comme un bulletin météo' })) + ');');
  const a = await p.run("prepareAnnouncement(__s, 'interlude', __t(1), __t(2), Date.now() + 6e4, { voice: 'later' })");
  const c = plain(p.run('__calls[0]'));
  assert.match(c.angle, /Variante de cette fois : invente-la toi-même[^]*« VARIANTE NEUVE : … »/);
  assert.equal(c.invent.twist, true);
  await p.run('sayIt')(a);
  const st = plain(p.run('themeStore.twists'));
  assert.equal(st.length, 1);
  assert.equal(st[0].t, 'raconté comme un bulletin météo');
  assert.equal(st[0].status, 'ok', 'réglage Libre');
  assert.ok(plain(p.run('TWIST_LISTS')).includes(st[0].list));
  // L'IA n'a rien rendu : rien de gardé, et le journal le dit.
  p.run("var __logs = []; dlog = (c2, m) => { __logs.push(m); }; __s = __mk('s2');");
  p.run('__replies.push(' + JSON.stringify(reply('A: Bon.\nB: Bon.', { carnet: 'rien', themes: [] })) + ');');
  const b = await p.run("prepareAnnouncement(__s, 'interlude', __t(3), __t(4), Date.now() + 6e4, { voice: 'later' })");
  await p.run('sayIt')(b);
  assert.equal(p.run('themeStore.twists.length'), 1);
  assert.ok(plain(p.run('__logs')).includes('à inventer, mais rien rendu par l’IA : variante'));
});

test('écran : la carte « Créations de l’IA », la façon de jouer à valider, modifier ou retirer', () => {
  const p = loadPanel();
  p.run(FAKE_DOM);
  p.run("hasKey = true; store = () => {}; render = () => {}; var __toasts = []; toast = (m) => __toasts.push(m); settings.uiLang = 'fr'; settings.themeCreate = 'review'; airJournal = [];" +
    "themeStore = cleanThemeStore({ dyns: [{ id: 'ia_abc123', t: 'l’un joue les experts, l’autre les candides', status: 'pending' }], twists: [{ t: 'raconté comme un bulletin météo', list: 'recit', status: 'ok' }], pivots: [] });");
  const text = (x) => { const out = []; const walk = (y) => { if (Array.isArray(y)) return y.forEach(walk); if (!y) return; if (y.text !== undefined) out.push(y.text); (y.kids || []).forEach(walk); }; walk(x); return out.join(' | '); };
  const closed = text(p.run('themesCard()'));
  assert.match(closed, /^Créations de l’IA/);
  assert.match(closed, /Nouvelles créations de l’IA/);
  assert.match(closed, /Façon de jouer inventée par l’IA : 1 dynamique, 1 variante, 0 retour à la musique \(dont 1 à valider\)\./);
  assert.match(closed, /À valider \| Dynamiques de dialogue \| l’un joue les experts, l’autre les candides \| à valider \| Accepter \| Modifier \| Retirer/);
  assert.match(closed, /Familles de thèmes/);
  assert.match(closed, /Façon de jouer \|[^|]*\| Voir la façon de jouer/);
  p.run('themeUi.play = true;');
  const open = text(p.run('themesCard()'));
  assert.match(open, /Dynamiques de dialogue \| 10 de départ · 1 inventé par l’IA/);
  assert.match(open, /Variantes de sujet \| \d+ de départ · 1 inventé par l’IA \| raconté comme un bulletin météo \| Modifier \| Retirer/);
  assert.match(open, /Retours à la musique \| 12 de départ · 0 inventé par l’IA/);
  // Accepter, modifier, retirer.
  p.run("madeAccept('d', themeStore.dyns[0].t);");
  assert.equal(p.run('themeStore.dyns[0].status'), 'ok');
  assert.equal(p.run("madeEdit('d', themeStore.dyns[0].t, 'trop court')"), false);
  assert.equal(p.run("madeEdit('d', themeStore.dyns[0].t, 'l’un joue les grands experts, l’autre les candides')"), true);
  p.run("madeRemove('t', 'raconté comme un bulletin météo');");
  assert.equal(p.run('themeStore.twists.length'), 0);
  // Retirée : l'IA ne peut plus la réinventer.
  p.run("motifsUsed = () => []; dlog = () => {}; settings.themeCreate = 'free';");
  assert.equal(p.run("madeAdd({ id: 'z', variety: {} }, 't', 'Raconté comme un bulletin météo', { list: 'avis' })"), null);
});
