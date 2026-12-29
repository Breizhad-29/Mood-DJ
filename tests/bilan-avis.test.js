'use strict';
// 2.72.0 (Luc, 14 décembre, maquette validée) : le bilan d'antenne (vue « Bilan » d'En cours) et les avis sur les
// interventions (👍 / 👎, puis une raison), avec ce que Mood DJ en retient.
const test = require('node:test');
const assert = require('node:assert/strict');
const { loadPanel, loadBackground, FAKE_DOM } = require('./helpers');

const J = (x) => JSON.parse(JSON.stringify(x));
const TEXT = 'var __text = (x) => !x ? "" : x.text !== undefined ? x.text : Array.isArray(x) ? x.map(__text).join(" ") : (x.kids || []).map(__text).join(" ");';
function panel() {
  const p = loadPanel();
  p.run(FAKE_DOM);
  p.run(TEXT);
  p.run("settings.uiLang = 'fr'; session = { id: 's1', status: 'playing', sel: clone(DEFAULT_SEL) }; airStats = []; aiCount = {}; learn.avis = {}; learn.restPhrases = {};" +
    "panelEl = document.createElement('div'); panelEl.hidden = true; avisEl = document.createElement('div'); avisEl.hidden = true;" +
    "var __toasts = []; toast = (m) => { __toasts.push(m && m.raw !== undefined ? m.raw : String(m)); }; render = () => {};" +
    "var __logs = []; dlog = (c, m, d) => { __logs.push({ m, d }); };" +
    // Une intervention passée à l'antenne : ses répliques et ce que le plan en disait.
    "var __air = (o) => { const e = statNote({ s: session, audio: null, stat: Object.assign({ sid: 's1', team: 'jefflaeti', kind: 'interlude', duo: true, emo: 'expressif', calm: false, moment: 'route'," +
    "  time: false, station: false, weather: '', ai: true, gemini: false, rewrite: '', angle: 'vanne', dyn: 'taquin', mot: [], guest: null, names: ['A1', 'B1']," +
    "  lines: [['A1', 'Bon, on reprend la route tranquillement ce soir.'], ['B1', 'Et la suite arrive tout de suite.']] }, o || {}) }); avisAfterAir(e); return e; };");
  return p;
}

test('une intervention passe : elle est notée sept jours, la bulle d’avis s’ouvre quand elle est finie (panneau fermé, IA, bulle allumée)', () => {
  const p = panel();
  p.run("statNote({ s: session, audio: null, stat: { sid: 's1', team: 't', kind: 'interlude', ai: true, gemini: false, lines: [['A1', 'Pendant.']] } });");
  assert.equal(p.run('avisEl.hidden'), true, 'pas pendant qu’ils parlent');
  p.run('airStats = [];');
  p.run('__air();');
  assert.equal(p.run('airStats.length'), 1);
  const e = J(p.run('airStats[0]'));
  assert.deepEqual(e.lines[0], ['A1', 'Bon, on reprend la route tranquillement ce soir.']);
  assert.equal(e.words, 15);
  assert.equal(e.dur, Math.round(15 / 2.4));
  assert.equal(p.run('lastAir === airStats[0]'), true);
  assert.equal(p.run('avisEl.hidden'), false);
  assert.match(p.run('__text(avisEl)'), /Leur intervention \?/);
  // Panneau ouvert, bulle éteinte, ou texte sans IA : pas de bulle.
  p.run('hideAvisBubble(); panelEl.hidden = false; __air();');
  assert.equal(p.run('avisEl.hidden'), true);
  p.run('panelEl.hidden = true; settings.avisBubble = false; __air();');
  assert.equal(p.run('avisEl.hidden'), true);
  p.run('settings.avisBubble = true; __air({ ai: false });');
  assert.equal(p.run('avisEl.hidden'), true);
  // Une émission de démonstration n'est pas notée.
  p.run("statNote({ s: { id: 'demo', demo: true }, stat: { lines: [['A', 'x']] } });");
  assert.equal(p.run('airStats.length'), 4);
  // Dans sayIt : la bulle s'ouvre après la voix.
  const src = require('fs').readFileSync(require('path').join(__dirname, '..', 'mood-dj', 'mdj-annonces.js'), 'utf8');
  assert.match(src, /if \(r && r\.ok\) \{ avisAfterAir\(stEntry\); return; \}/);
});

test('👎 « trop long » : un cran plus court (trois au plus) ; 👍 « bien dosé » en rend un ; la demande à l’IA suit', async () => {
  const p = panel();
  p.run('__air();');
  p.run("avisVote(lastAir, -1);");
  assert.match(p.run("avisReason(lastAir, 'long')"), /un peu plus courtes/);
  assert.equal(p.run("avisShorter('jefflaeti')"), 1);
  for (let i = 0; i < 4; i++) p.run("__air(); avisVote(lastAir, -1); avisReason(lastAir, 'long');");
  assert.equal(p.run("avisShorter('jefflaeti')"), 3);
  p.run("__air(); avisVote(lastAir, 1);");
  assert.match(p.run("avisReason(lastAir, 'dose')"), /reprennent un peu de longueur/);
  assert.equal(p.run("avisShorter('jefflaeti')"), 2);
  // La demande : en duo, des mots en moins ; seul, une ligne.
  const bg = loadBackground();
  const ask = async (o) => { await bg.run('writeAnnouncement(' + JSON.stringify(Object.assign({ kind: 'interlude', host: 'A1', cohost: 'B1', lang: 'fr', next: 'X de Y' }, o)) + ')'); return bg.__calls[bg.__calls.length - 1].body.messages[0].content; };
  assert.match(await ask({ duo: true, turns: 4 }), /Écris 4 répliques, 80 mots au plus/);
  assert.match(await ask({ duo: true, turns: 4, shorter: 2 }), /Écris 4 répliques, 64 mots au plus/);
  assert.match(await ask({ shorter: 2 }), /L'AUDITEUR TROUVE LES INTERVENTIONS UN PEU LONGUES : reste environ 20 % sous les longueurs indiquées\./);
  assert.doesNotMatch(await ask({}), /UN PEU LONGUES/);
});

test('👎 « ton forcé » : le ton automatique descend d’un cran à ce moment-là, une semaine', () => {
  const p = panel();
  p.run("settings.emotions = 'auto'; settings.hostStyle = 'chaleureux';");
  const emo = () => p.run("emotionFor({ sel: Object.assign(clone(DEFAULT_SEL), { moment: 'fete', mood: null }) }, 'interlude', { energy: 5, flags: 'd' }, { energy: 5, flags: 'd' }, {})");
  assert.equal(emo(), 'dechaine');
  p.run("__air({ moment: 'fete' }); avisVote(lastAir, -1); avisReason(lastAir, 'force');");
  assert.equal(p.run("avisCalmer('fete')"), true);
  assert.equal(emo(), 'expressif');
  assert.equal(p.run("avisCalmer('route')"), false);
});

test('👎 « à côté du sujet » et « pas drôle » : l’angle et la dynamique se reposent', () => {
  const p = panel();
  p.run("__air({ angle: 'vanne', dyn: 'taquin' }); avisVote(lastAir, -1); avisReason(lastAir, 'cote');");
  assert.equal(p.run("avisResting('angle', 'vanne')"), true);
  const picked = J(p.run("Array.from({ length: 30 }, () => pickAngle([{ id: 'vanne' }, { id: 'autre' }], [], () => true).id)"));
  assert.ok(picked.every((x) => x === 'autre'), 'un angle au repos ne revient qu’en dernier recours');
  assert.equal(p.run("pickAngle([{ id: 'vanne' }], [], () => true).id"), 'vanne');
  p.run("__air({ angle: 'x', dyn: 'taquin' }); avisVote(lastAir, -1); avisReason(lastAir, 'drole');");
  assert.equal(p.run("avisResting('dyn', 'taquin')"), true);
  assert.equal(p.run("avisResting('angle', 'x')"), true);
  const s = "{ variety: { dyn: [], ends: [] } }";
  const dyns = J(p.run('Array.from({ length: 40 }, () => (pickDynamic(' + s + ", null, 'expressif') || {}).id)"));
  assert.ok(!dyns.includes('taquin'), dyns.join(','));
});

test('une expression entendue trois fois en quatre jours (2.77.0) se repose ; elle est refusée avant l’antenne et signalée à l’IA', async () => {
  const p = panel();
  for (let i = 0; i < 2; i++) p.run('__air();');
  assert.deepEqual(J(p.run('restPhrasesNow()')), []);
  p.run('__air();');
  const rest = J(p.run('restPhrasesNow()'));
  assert.ok(rest.some((x) => /reprend la route/.test(x)), rest.join(' | '));
  assert.ok(!rest.some((x) => /mood|dj/.test(x)));
  assert.equal(J(p.run("stockFormula('Allez, on reprend la route tranquillement, avec ça.')")).why, 'formule');
  assert.equal(p.run("stockFormula('Une route de nuit, rien de plus.')"), null);
  const bg = loadBackground();
  await bg.run("writeAnnouncement({ kind: 'interlude', host: 'A1', lang: 'fr', next: 'X de Y', restPhrases: ['reprend la route tranquillement'] })");
  assert.match(bg.__calls[0].body.messages[0].content, /EXPRESSIONS AU REPOS \(trop entendues ces derniers jours\) : « reprend la route tranquillement »\. Ne les emploie pas, même un peu changées\./);
});

test('👎 « déjà entendu » : ce que l’intervention reprenait d’une autre, et ses motifs, se reposent cinq jours', () => {
  const p = panel();
  p.run("__air({ lines: [['A1', 'Le grand saut du toit, encore une fois.']] });");
  p.run("__air({ lines: [['B1', 'Pas encore le grand saut du toit !']], mot: ['compteur de cafés'] }); avisVote(lastAir, -1); avisReason(lastAir, 'entendu');");
  const rest = J(p.run('restPhrasesNow()'));
  assert.ok(rest.some((x) => /grand saut du toit/.test(x)), rest.join(' | '));
  assert.ok(rest.includes('compteur de cafés'));
});

test('le bilan : en bref, le ton, l’heure et la station, ce qui revient, les invités, les avis, l’IA', () => {
  const p = panel();
  const t0 = Date.now() - 3600e3;
  p.run('var __t = ' + t0 + '; var __n = 0; var __now = Date.now; Date.now = () => __t + (__n++) * 300000;');
  p.run("__air({ kind: 'intro', time: true, station: true, emo: 'pose' });");
  p.run("__air({ emo: 'expressif', station: true });");
  p.run("__air({ emo: 'dechaine', calm: true, time: true });");
  p.run("__air({ emo: 'expressif', weather: 'tomorrow', rewrite: 'contenu', guest: { name: 'Karim', role: 'ingénieur du son', share: 0.7, notion: 'la piste temporaire' } });");
  p.run("__air({ emo: 'pose', time: true, station: true }); avisVote(lastAir, -1); avisReason(lastAir, 'long');");
  p.run('Date.now = __now;');
  p.run("countAi('announce'); countAi('announce'); countAi('gemini-tts'); countAi('tracks');");
  const d = J(p.run("(() => { const d = bilanData('show'); delete d.list; return d; })()"));
  assert.deepEqual(d.emo, { pose: 2, expressif: 2, dechaine: 1 });
  assert.equal(d.time.n, 3);
  assert.equal(d.station.n, 3);
  assert.equal(d.together, 1, 'l’ouverture ne compte pas');
  assert.equal(d.hotAfterCalm, 1);
  assert.deepEqual(d.weather, ['tomorrow']);
  assert.deepEqual(d.rew, { contenu: 1 });
  assert.deepEqual(d.guests.map((g) => [g.name, g.n, g.notions[0]]), [['Karim', 1, 'la piste temporaire']]);
  assert.deepEqual([d.up, d.down, d.downR], [0, 1, { long: 1 }]);
  assert.deepEqual(d.ai, { texte: 2, voix: 1, autres: 1 });
  assert.ok(d.phrases.some((x) => /reprend la route/.test(x.text) && x.n === 5));
  const brief = J(p.run("bilanBrief(bilanData('show'))"));
  assert.ok(brief.warn.some((x) => /L’heure et la station dans la même intervention : 1 fois/.test(x)));
  assert.ok(brief.warn.some((x) => /« Déchaîné » après un titre doux : 1 fois/.test(x)));
  assert.ok(brief.warn.some((x) => /Une expression revient trop : « [^»]*reprend la route[^»]* » \(5 fois\)/.test(x)));
  assert.ok(brief.warn.some((x) => /1 pouce vers le bas : « trop long »/.test(x)));
  // La vue, et le texte à copier.
  p.run("liveView = 'bilan';");
  const view = p.run('__text(tabBilan())');
  for (const w of ['En bref', 'Le ton', 'L’heure, la station, la météo', 'Ce qui revient', 'Avant l’antenne', 'Invités', 'Tes avis', 'L’IA utilisée', 'Copier le bilan']) assert.ok(view.includes(w), w);
  assert.match(view, /Ce que Mood DJ en a retenu : Interventions plus courtes d’environ 10 %\./);
  const txt = p.run("bilanText(bilanData('show'), 'show')");
  assert.match(txt, /^Mood DJ \d+\.\d+\.\d+ — bilan d’antenne — /);
  assert.match(txt, /IA : 2 textes, 1 voix, 1 autres demandes/);
  // Sans intervention : un écran d'attente.
  p.run('airStats = [];');
  assert.match(p.run('__text(tabBilan())'), /Pas encore de bilan/);
});

test('la carte « Dernière intervention » d’En direct : les répliques, l’avis, la raison et ce qui est retenu', () => {
  const p = panel();
  p.run('__air();');
  let c = p.run('__text(avisCard(session))');
  assert.match(c, /Dernière intervention/);
  assert.match(c, /« A1 : Bon, on reprend la route tranquillement ce soir\. – B1 : Et la suite arrive tout de suite\. »/);
  assert.match(c, /Ton avis \?/);
  p.run("avisVote(lastAir, -1); avisReason(lastAir, 'cote');");
  c = p.run('__text(avisCard(session))');
  assert.match(c, /Qu’est-ce qui n’allait pas \? \(facultatif\)/);
  assert.match(c, /Noté : ce genre de sujet se repose une semaine\./);
  // Une autre émission : pas de carte.
  assert.equal(p.run("avisCard({ id: 's2' })"), null);
});

test('en anglais : le bilan, la carte d’avis, la bulle et la vérification de YouTube Music sont traduits', () => {
  const p = panel();
  p.run("settings.uiLang = 'en';");
  p.run("__air({ kind: 'intro', time: true, station: true, emo: 'pose' }); __air({ weather: 'tomorrow', rewrite: 'contenu', guest: { name: 'Karim', role: '', share: 0.6, notion: '' } });");
  p.run("avisVote(lastAir, -1); avisReason(lastAir, 'long');");
  p.run("ytCheck = { at: Date.now(), items: YT_CHECK_IDS.map((id) => ({ id, state: id === 'jaime' ? 'casse' : id === 'paroles' ? 'off' : 'ok', note: id === 'paroles' ? 'éteintes' : '' })), fails: 'jaime' };");
  const out = J(p.run(`(() => {
    const out = [];
    const look = (x) => { const t = __text(x); const m = t.match(/[^\\s]*[éèàùâêîôûçœ«»][^\\s]*/g); if (m) out.push(...m); };
    look(tabBilan()); look(avisCard(session)); look(ytBanner()); look(ytCheckCard());
    hideAvisBubble(); panelEl.hidden = true; showAvisBubble(lastAir); look(avisEl);
    return out;
  })()`));
  // Les textes dits à l'antenne (en français ici) restent tels quels.
  assert.deepEqual(out.filter((w) => !/reprend|tranquillement|arrive|Bon,|soir|suite/.test(w)), []);
  assert.match(p.run('__text(ytBanner())'), /YouTube Music has changed[^]*Mood DJ can no longer read your “Likes”/);
  assert.match(p.run('__text(ytCheckCard())'), /The player[^]*works[^]*broken[^]*Lyrics[^]*off/);
});
