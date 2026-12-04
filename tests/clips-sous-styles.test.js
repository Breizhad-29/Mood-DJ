'use strict';
// 2.63.0 : deux demandes de Luc.
// 1. « Clips vidéo » (réglage d'ambiance, trois choix : peu importe, de préférence, uniquement) : le clip officiel
//    d'un titre est cherché dans les vidéos de YouTube Music ; lancé en version vidéo ; repère « clip » dans À suivre.
// 2. Créer un sous-style dans n'importe quel style (de base ou ajouté) : l'IA trouve ses titres, il rejoint les
//    sous-styles du style, ses titres restent dans ce navigateur.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { DIR, loadPanel, loadBackground, FAKE_DOM } = require('./helpers');

const J = (x) => JSON.parse(JSON.stringify(x));

function panel() {
  const p = loadPanel();
  p.run(FAKE_DOM);
  p.run(`settings.uiLang = 'fr'; hasKey = true; var __searches = []; var __toasts = []; var __claude = [];
    store = () => {}; render = () => {};
    toast = (msg, action) => { __toasts.push({ msg: String(msg && msg.raw !== undefined ? msg.raw : msg), action: action ? String(action.label) : '' }); };
    var __items = {};
    call = async (what, q, mode) => { __searches.push([what, q, mode === true ? 'titres' : mode === false ? 'tout' : mode]); return (__items[mode === 'videos' ? 'videos' : 'titres'] || []); };
    claude = async (action, payload) => { __claude.push([action, payload]); return __reply; };
    var __reply = null;
    var __cand = { key: C.keyOf('Lilith Czar', 'Trouble Finds You'), artist: 'Lilith Czar', title: 'Trouble Finds You', style: 'rock', energy: 4 };
    var __song = { videoId: 'atv1', title: 'Trouble Finds You', artists: ['Lilith Czar'], subtitle: 'Lilith Czar', duration: 221, type: 'MUSIC_VIDEO_TYPE_ATV' };
    var __clip = { videoId: 'omv1', title: 'Lilith Czar - Trouble Finds You (Official Video)', artists: ['Lilith Czar'], subtitle: 'Lilith Czar • 291 k vues', duration: 236, type: 'MUSIC_VIDEO_TYPE_OMV' };
    var __fan = { videoId: 'ugc1', title: 'Trouble Finds You - Lilith Czar (cover)', artists: ['Quelqu’un'], subtitle: 'Quelqu’un', duration: 230, type: 'MUSIC_VIDEO_TYPE_UGC' };`);
  return p;
}
const resolve = (p, clips, cand) => p.run(`resolveFor({ sel: Object.assign(clone(DEFAULT_SEL), { clips: '${clips}' }) }, ${cand || '__cand'})`);

test('clips « peu importe » : la version titre, comme avant (recherche dans les titres)', async () => {
  const p = panel();
  p.run("__items = { titres: [__song], videos: [__clip] };");
  const r = J(await resolve(p, 'any'));
  assert.equal(r.videoId, 'atv1');
  assert.ok(!r.clip);
  assert.deepEqual(J(p.run('__searches')).map((x) => x[2]), ['titres']);
});

test('clips « de préférence » : le clip officiel s’il existe, sinon la version titre', async () => {
  const p = panel();
  p.run("__items = { titres: [__song], videos: [__fan, __clip] };");
  const r = J(await resolve(p, 'prefer'));
  assert.equal(r.videoId, 'omv1', 'le clip officiel, pas la reprise d’un fan');
  assert.equal(r.clip, true);
  assert.equal(r.type, 'MUSIC_VIDEO_TYPE_OMV', 'lancé en version vidéo');
  assert.deepEqual(J(p.run('__searches')).map((x) => x[2]), ['videos']);
  // Pas de clip officiel : la version titre.
  const q = panel();
  q.run("__items = { titres: [__song], videos: [__fan] };");
  const r2 = J(await resolve(q, 'prefer'));
  assert.equal(r2.videoId, 'atv1');
  assert.deepEqual(J(q.run('__searches')).map((x) => x[2]), ['videos', 'titres']);
});

test('clips « uniquement » : un titre sans clip officiel est écarté (et la recherche gardée une semaine)', async () => {
  const p = panel();
  p.run("__items = { titres: [__song], videos: [__fan] };");
  assert.equal(await resolve(p, 'only'), null);
  assert.equal(await resolve(p, 'only'), null);
  assert.deepEqual(J(p.run('__searches')).map((x) => x[2]), ['videos'], 'une seule recherche : la réponse est gardée');
  // Un titre déjà connu en version clip (tes J'aime) : pris tel quel.
  const q = panel();
  const r = J(await resolve(q, 'only', "Object.assign({}, __cand, { videoId: 'omv9', type: 'MUSIC_VIDEO_TYPE_OMV', duration: 240 })"));
  assert.equal(r.videoId, 'omv9');
  assert.equal(r.clip, true);
  assert.deepEqual(J(q.run('__searches')), []);
});

test('le filtre « vidéos » de la recherche : celui des titres, champ 2 au lieu du champ 1', () => {
  const src = fs.readFileSync(path.join(DIR, 'yt-bridge.js'), 'utf8');
  const songs = Buffer.from(src.match(/SONGS_PARAMS = '([^']+)'/)[1], 'base64');
  const videos = Buffer.from(src.match(/VIDEOS_PARAMS = '([^']+)'/)[1], 'base64');
  assert.equal(songs.length, videos.length);
  assert.deepEqual([...songs].map((b, i) => (b === videos[i] ? null : [i, b, videos[i]])).filter(Boolean), [[5, 0x08, 0x10]]);
  assert.match(src, /if \(songsOnly === 'videos'\) body\.params = VIDEOS_PARAMS;/);
});

test('le réglage dans l’onglet Ambiance, la pastille dans En cours, le repère « clip » dans À suivre', () => {
  const p = panel();
  p.run("session = null; sel.clips = 'any';");
  const labels = J(p.run("__tag(tabAmbiance(), 'button').map(__own)"));
  for (const x of ['Peu importe', 'De préférence', 'Uniquement']) assert.ok(labels.includes(x), x);
  p.run(`var __t = (k, x) => Object.assign({ key: k, videoId: 'v' + k, title: k, artist: 'Artiste ' + k, energy: 3, duration: 200 }, x || {});
    session = { id: 's1', status: 'playing', source: 'catalog', mode: 'continu', sel: Object.assign(clone(DEFAULT_SEL), { clips: 'prefer' }), current: __t('A'),
      queue: [__t('B', { clip: true, type: 'MUSIC_VIDEO_TYPE_OMV' }), __t('C')], timer: { kind: 'off' }, played: [], playedSec: 0, transitions: 3,
      usedKeys: new Set(), failedKeys: new Set(), span: 60, startedAt: Date.now() - 600000 };
    ps = { videoId: 'vA', time: 30, duration: 200 };`);
  const pills = J(p.run("__cls(tabEnCours(), 'pill').map(__own)"));
  assert.ok(pills.includes('Clips de préférence'), pills.join(' | '));
  const tags = J(p.run("__cls(tabEnCours(), 'qlock').map(__own)"));
  assert.deepEqual(tags.filter((x) => /clip/.test(x)), [' · clip'], 'seul le titre trouvé en clip est marqué');
});

test('sous-style ajouté dans un style de base : il rejoint ses sous-styles, sans toucher au style de base', () => {
  const p = panel();
  const before = J(p.run("C.styleById('rock').subs")).length;
  p.run(`customSubs = [{ id: 'u-rock-breton', style: 'rock', label: 'Rock breton', tracks: ['Tri Yann|La Jument de Michao|rock|u-rock-breton|4|1972|j', 'Matmatah|Lambé an dro|rock|u-rock-breton|5|1998|j'] }];
    applyStyleSet();`);
  const subs = J(p.run("C.styleById('rock').subs"));
  assert.equal(subs.length, before + 1);
  assert.deepEqual(subs[subs.length - 1], ['u-rock-breton', 'Rock breton', 'user']);
  assert.equal(p.run("C.BUILTIN_LABELS.rock !== undefined && C.STYLES.find((s) => s.id === 'rock') !== C.styleById('metal')"), true);
  assert.equal(p.run("CATALOG.filter((t) => t.sub === 'u-rock-breton').length"), 2);
  // Son nom n'est pas traduit (en anglais aussi).
  p.run("settings.uiLang = 'en';");
  assert.equal(p.run("subName(C.styleById('rock'), 'Rock breton')"), 'Rock breton');
  assert.equal(p.run("subShown(C.styleById('rock'), 'Rock breton').raw"), 'Rock breton');
  // Choisi seul : seuls ses titres passent.
  p.run("sel = Object.assign(clone(DEFAULT_SEL), { style: 'rock', sub: 'rock/u-rock-breton' });");
  // (Les niveaux suivants sont les replis habituels : tout le style si le sous-style s'épuise.)
  const keys = J(p.run("C.catalogLevels(CATALOG, sel)[0].map((t) => t.title)"));
  assert.deepEqual(keys.sort(), ['La Jument de Michao', 'Lambé an dro']);
  // Supprimé : il disparaît, et l'ambiance revient à tout le rock.
  p.run('deleteSub(customSubs[0]);');
  assert.equal(J(p.run("C.styleById('rock').subs")).length, before);
  assert.equal(p.run('sel.sub'), 'all');
});

test('créer un sous-style : l’IA reçoit le style et le nom, les titres vont tous dans le sous-style', async () => {
  const p = panel();
  p.run(`__reply = { tracks: Array.from({ length: 12 }, (_, i) => ({ artist: 'Groupe ' + i, title: 'Chanson ' + i, energy: 3, year: 1990, flags: '' })) };
    stylesView = { subStyle: 'rock', subName: 'Rock breton', subDetails: 'des groupes bretons' };`);
  await p.run('generateSub()');
  const [action, payload] = J(p.run('__claude[0]'));
  assert.equal(action, 'newstyle');
  assert.equal(payload.name, 'Rock');
  assert.deepEqual(payload.subOnly, { id: 'u-rock-breton', name: 'Rock breton' });
  assert.equal(payload.details, 'des groupes bretons');
  p.run('acceptSub();');
  assert.deepEqual(J(p.run('customSubs.map((x) => [x.style, x.id, x.label, x.tracks.length])')), [['rock', 'u-rock-breton', 'Rock breton', 12]]);
  assert.equal(p.run("CATALOG.filter((t) => t.style === 'rock' && t.sub === 'u-rock-breton').length"), 12);
  const t = J(p.run('__toasts')).pop();
  assert.equal(t.action, 'Le choisir');
  // Un nom déjà pris dans ce style : refusé.
  p.run("stylesView = { subStyle: 'rock', subName: 'rock breton' };");
  await p.run('generateSub()');
  assert.equal(p.run('stylesView.subError'), 'Ce sous-style existe déjà dans ce style.');
  // Le choisir : l'ambiance passe sur ce sous-style.
  p.run("selChanged = () => {}; chooseSub('rock', 'u-rock-breton');");
  assert.equal(p.run('sel.style + " " + sel.sub'), 'rock rock/u-rock-breton');
});

test('la demande à l’IA : un seul sous-style, tous les morceaux rangés dedans', async () => {
  const bg = loadBackground();
  bg.run(`var __calls = []; callText = async (body) => { __calls.push(body); return { content: [{ type: 'tool_use', input: { nom: 'Rock', famille_sonore: 'rock',
    sous_styles: [{ id: 'autre', nom: 'Autre' }], titres: [{ artiste: 'Tri Yann', titre: 'La Jument de Michao', sous_style: 'autre', energie: 4, annee: 1972 }, { artiste: 'Matmatah', titre: 'Lambé an dro', energie: 5, annee: 1998 }] } }] }; };`);
  const r = JSON.parse(JSON.stringify(await bg.run("newStyle({ name: 'Rock', subs: [['hard', 'Hard'], ['soft', 'Soft']], subOnly: { id: 'u-rock-breton', name: 'Rock breton' }, details: 'des groupes bretons', count: 40 })")));
  assert.deepEqual(r.tracks.map((t) => t.sub), ['u-rock-breton', 'u-rock-breton']);
  const prompt = bg.run('__calls[0].messages[0].content');
  assert.match(prompt, /Sous-style demandé : « Rock breton »\. Précisions : des groupes bretons\./);
  assert.match(prompt, /identifiant « u-rock-breton »/);
  assert.match(prompt, /ses sous-styles actuels : Hard, Soft/);
  assert.doesNotMatch(prompt, /\n\n/, 'pas de ligne vide');
});

test('changer les clips pendant une émission : tout de suite, la suite non verrouillée est refaite', () => {
  const p = panel();
  p.run(`var __t = (k) => ({ key: k, videoId: 'v' + k, title: k, artist: 'Artiste ' + k, energy: 3, duration: 200 });
    var __filled = 0; ensureQueue = () => { __filled++; }; autoDrop = () => {}; lockedCount = () => 1;
    session = { id: 's1', status: 'playing', source: 'catalog', mode: 'continu', sel: Object.assign(clone(DEFAULT_SEL), { clips: 'any' }), current: __t('A'),
      queue: [__t('B'), __t('C'), __t('D')], timer: { kind: 'off' }, played: [], usedKeys: new Set(['B', 'C', 'D']), failedKeys: new Set() };
    sel.clips = 'only'; applyClipsNow();`);
  assert.equal(p.run('session.sel.clips'), 'only');
  assert.deepEqual(J(p.run('session.queue.map((t) => t.key)')), ['B'], 'le titre verrouillé reste');
  assert.equal(p.run('__filled'), 1);
  assert.equal(p.run("pendingAmb(session)"), null, 'rien à « mettre à jour » ensuite');
});
