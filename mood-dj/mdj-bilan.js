// Mood DJ — panneau et moteur DJ (monde isolé de l’extension) : bilan d’antenne et avis sur les interventions (2.72.0).
// Les fichiers mdj-*.js puis content.js sont chargés dans l’ordre du manifest et partagent la même portée :
// une fonction d’un fichier peut appeler celle d’un autre, mais le code exécuté au chargement ne doit
// utiliser que ce qui est défini dans les fichiers précédents (vérifié par tests/split.test.js).
'use strict';

// ======================================================== mémoire de l'antenne
// 2.72.0 (Luc, 14 décembre : « on va travailler sur les 6 propositions », maquette validée à 18 h 33) : chaque
// intervention passée à l'antenne est notée sept jours (ses répliques, son ton, l'heure, la station, la météo, une
// réécriture, l'invité, ton avis), pour le bilan d'antenne et les avis. Tout reste dans le navigateur.
const STATS_KEEP_MS = 7 * 864e5;
const STATS_MAX = 300;
let airStats = [];
// Les demandes à l'IA, par émission : textes des interventions, voix, autres (titres, fiches, choix…).
let aiCount = {};
// La dernière intervention passée à l'antenne (carte « Dernière intervention », bulle d'avis).
let lastAir = null;
const saveStats = debounce(() => store({ airStats, aiCount }), 1500);
const EMO_ORDER = ['pose', 'expressif', 'dechaine', 'intime', 'sobre'];
function cleanStats(list) {
  const now = Date.now();
  const out = (Array.isArray(list) ? list : []).filter((x) => x && typeof x.at === 'number' && now - x.at < STATS_KEEP_MS && Array.isArray(x.lines)).slice(-STATS_MAX);
  // 2.77.1 : les suites de mots d'un jeu (un ensemble vide) étaient enregistrées avec la statistique, et relues comme un
  // objet vide après un rechargement : la mise au repos des expressions plantait ensuite à chaque intervention.
  for (const x of out) if (Object.prototype.hasOwnProperty.call(x, '_grams') && !(x._grams instanceof Set)) delete x._grams;
  return out;
}
function cleanAiCount(o) {
  const out = {};
  if (!o || typeof o !== 'object') return out;
  for (const k of Object.keys(o)) {
    const v = o[k];
    if (v && typeof v === 'object' && Date.now() - (Number(v.at) || 0) < STATS_KEEP_MS) out[k] = { texte: Number(v.texte) || 0, voix: Number(v.voix) || 0, autres: Number(v.autres) || 0, at: Number(v.at) || 0 };
  }
  return out;
}
function countAi(action) {
  const s = session;
  if (!s || s.demo || !s.id) return;
  const c = aiCount[s.id] || (aiCount[s.id] = { texte: 0, voix: 0, autres: 0, at: Date.now() });
  if (action === 'announce') c.texte++;
  else if (action === 'gemini-tts') c.voix++;
  else c.autres++;
  c.at = Date.now();
  saveStats();
}
// Une intervention passe à l'antenne (sayIt) : elle est notée et ses expressions trop entendues partent au repos. La
// bulle d'avis s'ouvre quand elle est finie (avisAfterAir).
function statNote(ann) {
  const st = ann && ann.stat;
  if (!st || !ann.s || ann.s.demo) return null;
  const words = st.lines.map((l) => l[1]).join(' ').split(/\s+/).filter(Boolean).length;
  const e = Object.assign({}, st, { at: Date.now(), words, dur: Math.round(ann.audio ? wavSeconds(ann.audio) : words / 2.4), voiceFail: !!(st.gemini && !ann.audio) });
  delete e.gemini;
  airStats = cleanStats(airStats.concat([e]));
  lastAir = e;
  try { restRepeated(e); } catch (err) { dlog('themes', 'expressions répétées : ' + err.message); }
  saveStats();
  return e;
}
const avisAfterAir = (e) => { if (e && e.ai && lastAir === e) showAvisBubble(e); };

// ======================================================== expressions qui reviennent
// Les suites de trois mots d'une intervention, une fois chacune : sans les prénoms, les titres et les artistes, ni le
// nom de la station, l'heure ou la météo (dites exprès), et avec au moins deux mots qui ne sont pas des mots outils.
const GRAM_STOP = new Set(("le la les l de du des d un une et à a au aux en on je j tu t il elle ils elles nous vous ce c ça cet cette ces se s sa son ses " +
  "ma mon mes ta ton tes leur leurs que qu qui quoi ne n pas plus y est es suis sont été être avoir ai as ont avec pour par sur dans mais ou où donc " +
  "ni si me m te lui eux là ici oui non tout tous toute très bien fait faire va vas aller the a an and of to is it you i in on that this").split(' '));
// 2.74.2 (journal du 15 décembre : « zéro pour toi », le score des jeux, mis au repos, et les jeux suivants réécrits avec un
// score faux) : ni les nombres ni le score.
const GRAM_SKIP = /^(mood|dj|heures?|minuit|midi|degrés?|degrees?|o'clock|zéro|deux|trois|quatre|cinq|six|sept|huit|neuf|dix|onze|douze|vingt|trente|cent|mille|points?|score)$/;
// Les mots de tous les jours : comptés dans le bilan, jamais mis au repos.
const TIC_WORDS = ['allez', 'voilà', 'bon', 'bref', 'alors', 'carrément', 'franchement', 'écoutez'];
function wordsOf(text) {
  return String(text || '').toLowerCase().replace(/[’‘]/g, "'").split(/[^\p{L}\p{N}']+/u).map((w) => w.replace(/^'+|'+$/g, '')).filter(Boolean);
}
// 2.77.1 : gardées à part de la statistique (jamais enregistrées), et un reste d'une version d'avant est ignoré.
const keepGrams = (e, set) => { Object.defineProperty(e, '_grams', { value: set, enumerable: false, configurable: true, writable: true }); return set; };
function gramsOf(e) {
  if (e._grams instanceof Set) return e._grams;
  // Un jeu a ses formules (« vrai ou faux », le score) : elles ne comptent pas comme des expressions répétées.
  if (e.angle === 'jeu') return keepGrams(e, new Set());
  const skip = new Set(wordsOf((e.names || []).join(' ')));
  const out = new Set();
  // Phrase par phrase : une suite ne chevauche pas deux phrases (« … dessus ? Bon, on reprend »).
  for (const piece of (e.lines || []).flatMap((l) => String(l[1] || '').split(/[.!?…;:]+/))) {
    const w = wordsOf(piece);
    for (let i = 0; i + 2 < w.length; i++) {
      const g = w.slice(i, i + 3);
      if (g.some((x) => skip.has(x) || GRAM_SKIP.test(x) || /\d/.test(x))) continue;
      if (g.filter((x) => !GRAM_STOP.has(x)).length < 2) continue;
      out.add(g.join(' '));
    }
  }
  return keepGrams(e, out);
}
// Des suites qui se chevauchent (« reprend la route » et « la route ce ») se recollent en une seule expression.
function mergeGrams(list) {
  const out = list.slice();
  let changed = true;
  while (changed) {
    changed = false;
    for (let i = 0; i < out.length && !changed; i++) {
      for (let j = 0; j < out.length && !changed; j++) {
        if (i === j) continue;
        const a = out[i].split(' ');
        const b = out[j].split(' ');
        if (a.slice(-2).join(' ') === b.slice(0, 2).join(' ')) {
          out[i] = a.concat(b.slice(2)).join(' ');
          out.splice(j, 1);
          changed = true;
        }
      }
    }
  }
  return out;
}
// Combien d'interventions contiennent chaque suite (parmi list), et les expressions recollées les plus fréquentes.
function repeatedPhrases(list, min) {
  const count = {};
  for (const e of list) for (const g of gramsOf(e)) count[g] = (count[g] || 0) + 1;
  const hot = Object.keys(count).filter((g) => count[g] >= min);
  return mergeGrams(hot.sort((a, b) => count[b] - count[a])).map((p) => {
    const parts = [];
    const w = p.split(' ');
    for (let i = 0; i + 2 < w.length; i++) parts.push(count[w.slice(i, i + 3).join(' ')] || 0);
    return { text: p, n: Math.min(...parts) };
  }).filter((x) => x.n >= min).sort((a, b) => b.n - a.n);
}
// Une expression entendue dans quatre interventions ou plus en deux jours, de la même équipe, se repose deux jours
// (proposition validée par Luc avec la maquette). 2.77.0 (journal de Luc du 16 décembre : « dans quelques minutes »,
// « avant le prochain titre », « tu vas me dire que »… revenaient d'un jour à l'autre sans jamais atteindre quatre fois
// en deux jours) : trois interventions en quatre jours suffisent, et l'expression se repose cinq jours.
const REST_PHRASE_MS = 5 * 86400000;
const REPEAT_WINDOW_MS = 4 * 86400000;
const REPEAT_REST = 3;
function restRepeated(e) {
  const mine = gramsOf(e);
  if (!mine.size) return;
  const recent = airStats.filter((x) => x.at >= e.at - REPEAT_WINDOW_MS && x.team === e.team);
  for (const p of repeatedPhrases(recent, REPEAT_REST)) if (p.text.split(' ').some((w, i, a) => i + 2 < a.length && mine.has(a.slice(i, i + 3).join(' ')))) restPhrase(p.text, 'répétée ' + p.n + ' fois');
}
function restPhrase(text, why) {
  const t = String(text || '').trim().slice(0, 80);
  if (!t) return;
  const now = Date.now();
  const all = Object.assign({}, learn.restPhrases || {});
  for (const k of Object.keys(all)) if (!(all[k] && all[k].until > now)) delete all[k];
  if (!all[t]) dlog('themes', 'expression au repos cinq jours', { expression: t, pourquoi: why });
  all[t] = { until: now + REST_PHRASE_MS, why: String(why || '').slice(0, 40) };
  const keys = Object.keys(all).sort((a, b) => all[b].until - all[a].until).slice(0, 60);
  learn.restPhrases = Object.fromEntries(keys.map((k) => [k, all[k]]));
  saveLearn();
}
function restPhrasesNow() {
  const now = Date.now();
  const all = learn.restPhrases || {};
  // 2.74.2 : une expression mise au repos avant la 2.74.2 avec un nombre ou un score (« zéro pour toi ») ne compte plus.
  return Object.keys(all).filter((k) => all[k] && all[k].until > now && !wordsOf(k).some((w) => GRAM_SKIP.test(w) || /\d/.test(w)));
}
// Une expression au repos revenue dans un texte (contrôle avant l'antenne, voir stockFormula) : l'une de ses suites de
// trois mots (celles qui comptent, avec deux mots qui ne sont pas des mots outils) suffit.
function phraseWindows(p) {
  const w = wordsOf(p);
  if (w.length < 3) return [w.join(' ')];
  const out = [];
  for (let i = 0; i + 2 < w.length; i++) {
    const g = w.slice(i, i + 3);
    if (g.filter((x) => !GRAM_STOP.has(x)).length >= 2) out.push(g.join(' '));
  }
  return out.length ? out : [w.join(' ')];
}
function restPhraseHit(text) {
  const list = restPhrasesNow();
  if (!list.length) return '';
  const t = ' ' + wordsOf(text).join(' ') + ' ';
  for (const p of list) {
    const hit = phraseWindows(p).find((g) => g && t.includes(' ' + g + ' '));
    if (hit) return hit;
  }
  return '';
}

// ======================================================== avis sur les interventions
// Luc a choisi « 👍 / 👎, puis une raison ». Ce que Mood DJ en retient, pour l'équipe à l'antenne :
//   trop long : ses interventions un cran plus courtes (trois crans au plus, 10 % chacun) ; « bien dosé » en rend un ;
//   ton forcé : à ce moment-là (Concentration, Soirée…), le ton automatique descend d'un cran pendant une semaine ;
//   à côté du sujet : ce genre de sujet (l'angle) se repose une semaine ;
//   pas drôle : cette façon de jouer le dialogue (la dynamique) se repose une semaine, et l'angle trois jours ;
//   déjà entendu : ses expressions déjà entendues ces sept jours, et ses motifs, se reposent cinq jours (2.77.0).
const AVIS_DOWN = [['long', 'Trop long'], ['drole', 'Pas drôle'], ['cote', 'À côté du sujet'], ['entendu', 'Déjà entendu'], ['force', 'Ton forcé']];
const AVIS_UP = [['drole', 'Drôle'], ['juste', 'Juste'], ['dose', 'Bien dosé'], ['info', 'Bonne info']];
const AVIS_WEEK = 7 * 864e5;
const avisState = () => {
  const a = learn.avis && typeof learn.avis === 'object' ? learn.avis : {};
  for (const k of ['short', 'calmer', 'angle', 'dyn']) if (!a[k] || typeof a[k] !== 'object') a[k] = {};
  learn.avis = a;
  return a;
};
const avisResting = (kind, id) => { const m = learn.avis && learn.avis[kind]; return !!(id && m && m[id] > Date.now()); };
const avisShorter = (team) => Math.max(0, Math.min(3, Number(learn.avis && learn.avis.short && learn.avis.short[team]) || 0));
const avisCalmer = (moment) => avisResting('calmer', moment);
const avisLabel = (v, r) => ((v > 0 ? AVIS_UP : AVIS_DOWN).find((x) => x[0] === r) || [])[1] || '';
function avisVote(e, v) {
  if (!e || !e.ai) return;
  if (e.av && e.av.v === v) return;
  e.av = { v, r: '', msg: '', at: Date.now() };
  // 2.77.0 : un 👍 marque aussi l'intervention dans le journal d'antenne (les flash-back y puisent).
  airMarkUp(e.at, v > 0);
  dlog('annonce', 'avis sur l’intervention', { avis: v > 0 ? 'j’aime' : 'je n’aime pas', genre: e.kind, equipe: teamName(e.team) || e.team });
  saveStats();
}
function avisReason(e, r) {
  if (!e || !e.av || e.av.r === r) return '';
  const a = avisState();
  const now = Date.now();
  const L = (fr, en) => inLang(fr, en);
  let msg = '';
  if (e.av.v < 0) {
    if (r === 'long') {
      a.short[e.team] = Math.min(3, avisShorter(e.team) + 1);
      msg = L('Noté : leurs prochaines interventions seront un peu plus courtes.', 'Noted: their next segments will be a little shorter.');
    } else if (r === 'force') {
      if (e.moment) a.calmer[e.moment] = now + AVIS_WEEK;
      msg = L('Noté : à ce moment-là, leur ton descend d’un cran pendant une semaine.', 'Noted: at this time of day, their tone goes down a notch for a week.');
    } else if (r === 'cote') {
      if (e.angle) a.angle[e.angle] = now + AVIS_WEEK;
      msg = L('Noté : ce genre de sujet se repose une semaine.', 'Noted: this kind of topic rests for a week.');
    } else if (r === 'drole') {
      if (e.dyn) a.dyn[e.dyn] = now + AVIS_WEEK;
      if (e.angle) a.angle[e.angle] = Math.max(a.angle[e.angle] || 0, now + 3 * 864e5);
      msg = L('Noté : cette façon de plaisanter se repose une semaine.', 'Noted: this kind of joke rests for a week.');
    } else if (r === 'entendu') {
      restHeard(e);
      msg = L('Noté : ce qu’ils avaient déjà dit se repose cinq jours.', 'Noted: what they had already said rests for five days.');
    }
  } else if (r === 'dose' && avisShorter(e.team) > 0) {
    a.short[e.team] = avisShorter(e.team) - 1;
    msg = L('Noté : leurs interventions reprennent un peu de longueur.', 'Noted: their segments get a little longer again.');
  }
  e.av.r = r;
  e.av.msg = msg || L('Merci, c’est noté.', 'Thanks, noted.');
  dlog('annonce', 'raison de l’avis', { avis: e.av.v > 0 ? 'j’aime' : 'je n’aime pas', raison: avisLabel(e.av.v, r), angle: e.angle || '', dynamique: e.dyn || '' });
  saveLearn();
  saveStats();
  return e.av.msg;
}
// « Déjà entendu » : les suites de mots de l'intervention entendues dans une autre ces sept derniers jours, et ses
// motifs (un objet, un gag…), au repos cinq jours.
function restHeard(e) {
  const mine = gramsOf(e);
  const seen = new Set();
  for (const x of airStats) if (x !== e && x.team === e.team) for (const g of gramsOf(x)) if (mine.has(g)) seen.add(g);
  const phrases = mergeGrams([...seen]);
  for (const p of phrases.slice(0, 8)) restPhrase(p, 'déjà entendu (avis)');
  for (const m of (e.mot || []).slice(0, 3)) restPhrase(m, 'déjà entendu (avis)');
  return phrases.length + (e.mot || []).length;
}
// Ce que Mood DJ a retenu des avis, pour une équipe (bilan).
function avisKept(team) {
  const out = [];
  const n = avisShorter(team);
  if (n) out.push(inLang('Interventions plus courtes d’environ ' + (n * 10) + ' %.', 'Segments about ' + (n * 10) + '% shorter.'));
  const a = learn.avis || {};
  const live = (m) => Object.keys(m || {}).filter((k) => m[k] > Date.now());
  const calm = live(a.calmer).map((m) => tr(C.momentById(m).label));
  if (calm.length) out.push(inLang('Ton plus calme en ', 'Calmer tone in ') + calm.join(', ') + '.');
  const ang = live(a.angle).length + live(a.dyn).length;
  if (ang) out.push(inLang(ang + (ang > 1 ? ' sujets ou façons de plaisanter au repos.' : ' sujet ou façon de plaisanter au repos.'), ang + (ang > 1 ? ' topics or kinds of joke resting.' : ' topic or kind of joke resting.')));
  const ph = restPhrasesNow().length;
  if (ph) out.push(inLang(ph + (ph > 1 ? ' expressions au repos.' : ' expression au repos.'), ph + (ph > 1 ? ' phrases resting.' : ' phrase resting.')));
  return out;
}

// --------------------------------------------------- avis : les boutons (carte « Dernière intervention » et bulle)
function avisThumbs(e, after) {
  const v = e.av ? e.av.v : 0;
  const one = (val, name, label) => h('button', {
    class: 'iconbtn avisbtn' + (v === val ? ' on' : ''), type: 'button', 'aria-pressed': String(v === val), 'aria-label': label, title: label,
    onclick: () => { avisVote(e, val); if (after) after(); }
  }, icon(name, 20));
  return [one(1, 'thumbUp', 'J’ai aimé cette intervention'), one(-1, 'thumbDown', 'Je n’ai pas aimé cette intervention')];
}
function avisChips(e, after) {
  if (!e.av) return null;
  const list = e.av.v > 0 ? AVIS_UP : AVIS_DOWN;
  return h('div', { class: 'chips', role: 'group', 'aria-label': e.av.v > 0 ? 'Ce qui t’a plu' : 'Ce qui n’allait pas' },
    list.map(([id, label]) => h('button', {
      type: 'button', class: 'chip' + (e.av.r === id ? ' on' : ''), 'aria-pressed': String(e.av.r === id),
      onclick: () => { const m = avisReason(e, id); if (after) after(m); }
    }, label)));
}
// Les répliques d'une intervention, en une ligne : « Prénom : … – Prénom : … ».
function airExcerpt(e, max) {
  const t = (e.lines || []).map((l) => (e.lines.length > 1 && l[0] ? l[0] + ' : ' : '') + l[1]).join(' – ');
  return t.length > (max || 260) ? t.slice(0, max || 260).replace(/\s+\S*$/, '') + '…' : t;
}
const KIND_LABELS = { intro: 'ouverture', interlude: 'pause entre deux titres', talkover: 'sur le début du titre' };
function ago(at) {
  const m = Math.max(0, Math.round((Date.now() - at) / 60000));
  return m < 1 ? inLang('à l’instant', 'just now') : inLang('il y a ' + m + ' min', m + ' min ago');
}
function avisCard(s) {
  const e = lastAir;
  if (!e || !s || e.sid !== s.id || Date.now() - e.at > 30 * 60e3) return null;
  const who = [...new Set((e.lines || []).map((l) => l[0]).filter(Boolean))].join(' & ');
  return h('div', { class: 'card aviscard' },
    h('div', { class: 'row' }, icon('mic', 18), h('h2', { class: 'label white grow' }, 'Dernière intervention'), h('span', { class: 'muted' }, rawText(ago(e.at)))),
    h('div', { class: 'muted' }, rawText([who, tr(KIND_LABELS[e.kind] || ''), e.dur ? e.dur + ' s' : ''].filter(Boolean).join(' · '))),
    h('div', { class: 'quote' }, rawText(qt(airExcerpt(e, 260)))),
    e.ai ? h('div', { class: 'row' }, h('span', { class: 'grow' }, 'Ton avis ?'), avisThumbs(e, () => render())) : null,
    e.ai && e.av ? h('div', { class: 'avisreasons' },
      h('div', { class: 'muted' }, e.av.v > 0 ? 'Qu’est-ce qui t’a plu ? (facultatif)' : 'Qu’est-ce qui n’allait pas ? (facultatif)'),
      avisChips(e, () => render()),
      e.av.msg ? h('div', { class: 'muted' }, rawText(e.av.msg)) : null) : null);
}

// --------------------------------------------------- avis : la bulle au-dessus de la barre de YouTube Music
// Trente secondes après chaque intervention écrite par l'IA, panneau fermé (choix validé avec la maquette).
const AVIS_BUBBLE_MS = 30000;
let avisEl = null;
let avisTimer = 0;
let avisFor = null;
function hideAvisBubble() {
  clearTimeout(avisTimer);
  avisFor = null;
  if (avisEl) avisEl.hidden = true;
}
function showAvisBubble(e) {
  if (!avisEl || settings.avisBubble === false || !panelEl || !panelEl.hidden) return;
  avisFor = e;
  drawAvisBubble();
  clearTimeout(avisTimer);
  avisTimer = setTimeout(hideAvisBubble, AVIS_BUBBLE_MS);
}
function drawAvisBubble() {
  const e = avisFor;
  if (!avisEl || !e) return;
  const close = h('button', { class: 'x', type: 'button', 'aria-label': 'Fermer', onclick: hideAvisBubble }, icon('close', 16));
  const solo = new Set((e.lines || []).map((l) => l[0])).size < 2;
  if (e.av && !e.av.r) {
    avisEl.replaceChildren(h('div', { class: 'avisbox' },
      h('div', { class: 'row' }, h('span', { class: 'grow' }, e.av.v > 0 ? 'Qu’est-ce qui t’a plu ?' : 'Qu’est-ce qui n’allait pas ?'), close),
      avisChips(e, (m) => { hideAvisBubble(); if (m) toast(rawText(m), null, 5000); })));
  } else {
    avisEl.replaceChildren(h('div', { class: 'avispill' }, icon('mic', 18), h('span', null, solo ? 'Son intervention ?' : 'Leur intervention ?'),
      avisThumbs(e, () => { drawAvisBubble(); clearTimeout(avisTimer); avisTimer = setTimeout(hideAvisBubble, 20000); }), close));
  }
  avisEl.hidden = false;
}

// ======================================================== bilan d'antenne
// Une vue de l'onglet En cours, à côté de l'Historique : la dernière émission, ou les sept derniers jours.
let bilanSpan = 'show';
const EMO_LABELS = { pose: 'Posé', expressif: 'Expressif', dechaine: 'Déchaîné', intime: 'Intime', sobre: 'Sobre' };
const REWRITE_LABELS = { debut: 'même début', formule: 'formule toute faite', contenu: 'redite', motif: 'motif au repos', theme: 'thème au repos' };
const WEATHER_WHEN_LABELS = { now: 'à l’instant', today: 'la journée', tomorrow: 'demain', days: 'demain et après-demain' };
function bilanEntries(span) {
  const list = cleanStats(airStats);
  if (span === 'week') return list;
  const sid = session && list.some((x) => x.sid === session.id) ? session.id : list.length ? list[list.length - 1].sid : '';
  return list.filter((x) => x.sid === sid);
}
const avg = (a) => (a.length ? a.reduce((n, x) => n + x, 0) / a.length : 0);
function bilanData(span) {
  const list = bilanEntries(span);
  if (!list.length) return null;
  const sids = [...new Set(list.map((x) => x.sid))];
  const byShow = sids.map((id) => list.filter((x) => x.sid === id));
  const emo = {};
  for (const x of list) if (x.emo) emo[x.emo] = (emo[x.emo] || 0) + 1;
  const gaps = (key) => byShow.flatMap((sh) => { const at = sh.filter((x) => x[key]).map((x) => x.at); return at.slice(1).map((a, i) => (a - at[i]) / 60000); });
  const timeN = list.filter((x) => x.time).length;
  const stationN = list.filter((x) => x.station).length;
  const weather = list.filter((x) => x.weather).map((x) => x.weather);
  const together = byShow.flatMap((sh) => sh.filter((x, i) => x.time && x.station && !(i === 0 && x.kind === 'intro')));
  const ai = list.filter((x) => x.ai);
  const phrases = repeatedPhrases(ai, 3).slice(0, 5);
  const tics = TIC_WORDS.map((w) => ({ w, n: ai.filter((x) => (x.lines || []).some((l) => wordsOf(l[1]).includes(w))).length })).filter((t) => t.n >= 4);
  const rew = {};
  for (const x of list) if (x.rewrite) rew[x.rewrite] = (rew[x.rewrite] || 0) + 1;
  const guests = {};
  for (const x of list) {
    if (!x.guest || !x.guest.name) continue;
    const g = guests[x.guest.name] || (guests[x.guest.name] = { name: x.guest.name, role: x.guest.role || '', n: 0, share: [], notions: [] });
    g.n++;
    if (typeof x.guest.share === 'number') g.share.push(x.guest.share);
    if (x.guest.notion && !g.notions.includes(x.guest.notion)) g.notions.push(x.guest.notion);
  }
  const votes = list.filter((x) => x.av);
  const reasons = (v) => { const r = {}; for (const x of votes) if (x.av.v === v && x.av.r) r[x.av.r] = (r[x.av.r] || 0) + 1; return r; };
  const aiTot = { texte: 0, voix: 0, autres: 0 };
  for (const id of sids) { const c = aiCount[id]; if (c) { aiTot.texte += c.texte; aiTot.voix += c.voix; aiTot.autres += c.autres; } }
  const teams = [...new Set(list.map((x) => x.team).filter(Boolean))];
  return {
    list, sids, from: list[0].at, to: list[list.length - 1].at, teams, emo,
    time: { n: timeN, gap: avg(gaps('time')) }, station: { n: stationN, gap: avg(gaps('station')) }, weather, together: together.length,
    hotAfterCalm: list.filter((x) => x.emo === 'dechaine' && x.calm).length,
    phrases, tics, rew, voiceFail: list.filter((x) => x.voiceFail).length, guests: Object.values(guests),
    up: votes.filter((x) => x.av.v > 0).length, down: votes.filter((x) => x.av.v < 0).length, upR: reasons(1), downR: reasons(-1),
    kept: teams.flatMap((t) => avisKept(t)).filter((x, i, a) => a.indexOf(x) === i), ai: aiTot
  };
}
const plural = (n, one, many) => n + ' ' + (n > 1 ? many : one);
// Des guillemets à la française ou à l'anglaise, selon la langue de l'interface.
const qt = (t) => inLang('« ' + t + ' »', '“' + t + '”');
const reasonText = (v, r) => Object.keys(r).map((k) => qt(tr(avisLabel(v, k)).toLowerCase()) + (r[k] > 1 ? ' ×' + r[k] : '')).join(', ');
// « En bref » : ce qui va bien, puis ce qui accroche.
function bilanBrief(d) {
  const ok = [];
  const warn = [];
  const E = (fr, en) => inLang(fr, en);
  if ((d.time.n || d.station.n) && !d.together && (!d.time.gap || d.time.gap >= 20)) ok.push(E('L’heure, la station et la météo bien espacées', 'Time, station name and weather well spaced'));
  if (d.together) warn.push(E('L’heure et la station dans la même intervention : ' + plural(d.together, 'fois', 'fois'), 'Time and station name in the same segment: ' + plural(d.together, 'time', 'times')));
  const ai = d.list.filter((x) => x.ai).length;
  if (ai && !d.hotAfterCalm) ok.push(E('Le ton suit les titres : aucun « déchaîné » après un titre doux', 'The tone follows the tracks: never “wild” after a soft track'));
  if (d.hotAfterCalm) warn.push(E('« Déchaîné » après un titre doux : ' + plural(d.hotAfterCalm, 'fois', 'fois'), '“Wild” after a soft track: ' + plural(d.hotAfterCalm, 'time', 'times')));
  for (const p of d.phrases.filter((x) => x.n >= REPEAT_REST).slice(0, 2)) warn.push(E('Une expression revient trop : « ' + p.text + ' » (' + p.n + ' fois)', 'A phrase comes back too often: “' + p.text + '” (' + p.n + ' times)'));
  if (d.down) warn.push(E(plural(d.down, 'pouce vers le bas', 'pouces vers le bas') + (Object.keys(d.downR).length ? ' : ' + reasonText(-1, d.downR) : ''), plural(d.down, 'thumbs down', 'thumbs down') + (Object.keys(d.downR).length ? ': ' + reasonText(-1, d.downR) : '')));
  if (d.voiceFail) warn.push(E(plural(d.voiceFail, 'intervention', 'interventions') + ' avec la voix de l’ordinateur (Gemini n’a pas répondu)', plural(d.voiceFail, 'segment', 'segments') + ' with the computer voice (Gemini did not answer)'));
  const rw = Object.values(d.rew).reduce((n, x) => n + x, 0);
  if (rw >= 3 && rw > d.list.length / 4) warn.push(E(plural(rw, 'texte réécrit', 'textes réécrits') + ' avant l’antenne', plural(rw, 'text rewritten', 'texts rewritten') + ' before going on air'));
  if (!warn.length) ok.push(E('Rien qui accroche', 'Nothing to report'));
  return { ok, warn };
}
const dayFmt = (at) => new Date(at).toLocaleDateString(uiLocale(), { weekday: 'long', day: 'numeric', month: 'long' });
const hourFmt = (at) => new Date(at).toLocaleTimeString(uiLocale(), { hour: '2-digit', minute: '2-digit' });
function bilanTitle(d, span) {
  if (span === 'week') return inLang('Les 7 derniers jours', 'The last 7 days');
  const day = dayFmt(d.from);
  return day.charAt(0).toUpperCase() + day.slice(1) + ', ' + hourFmt(d.from) + ' – ' + hourFmt(d.to);
}
function bilanSub(d, span) {
  const teams = d.teams.map((t) => teamName(t)).filter(Boolean).join(', ');
  const show = span === 'week' ? null : showHistory.find((x) => x.id === d.sids[0]);
  return [teams, show ? show.label : '', span === 'week' ? inLang(plural(d.sids.length, 'émission', 'émissions'), plural(d.sids.length, 'show', 'shows')) : show ? inLang(plural(show.tracks.length, 'titre', 'titres'), plural(show.tracks.length, 'track', 'tracks')) : '',
    inLang(plural(d.list.length, 'intervention', 'interventions'), plural(d.list.length, 'segment', 'segments'))].filter(Boolean).join(' · ');
}
// Le bilan en texte, pour le copier (et me l'envoyer).
function bilanText(d, span) {
  const E = (fr, en) => inLang(fr, en);
  const b = bilanBrief(d);
  const out = ['Mood DJ ' + VERSION + ' — ' + E('bilan d’antenne', 'on-air report') + ' — ' + bilanTitle(d, span), bilanSub(d, span), ''];
  for (const x of b.ok) out.push('✓ ' + x);
  for (const x of b.warn) out.push('! ' + x);
  out.push('', E('Le ton : ', 'Tone: ') + EMO_ORDER.filter((k) => d.emo[k]).map((k) => tr(EMO_LABELS[k]) + ' ' + d.emo[k]).join(', '));
  out.push(E('L’heure : ', 'Time: ') + d.time.n + (d.time.gap ? E(', toutes les ', ', every ') + Math.round(d.time.gap) + ' min' : '') + ' · ' +
    E('la station : ', 'station name: ') + d.station.n + (d.station.gap ? E(', toutes les ', ', every ') + Math.round(d.station.gap) + ' min' : '') + ' · ' +
    E('la météo : ', 'weather: ') + d.weather.length + (d.weather.length ? ' (' + d.weather.map((w) => tr(WEATHER_WHEN_LABELS[w] || w)).join(', ') + ')' : ''));
  if (d.phrases.length) out.push(E('Ce qui revient : ', 'What comes back: ') + d.phrases.map((p) => qt(p.text) + ' ' + p.n).join(', '));
  if (d.tics.length) out.push(E('Mots de tous les jours : ', 'Everyday words: ') + d.tics.map((t) => t.w + ' ' + t.n).join(', '));
  if (Object.keys(d.rew).length) out.push(E('Réécritures : ', 'Rewrites: ') + Object.keys(d.rew).map((k) => tr(REWRITE_LABELS[k] || k) + ' ' + d.rew[k]).join(', '));
  for (const g of d.guests) out.push(E('Invité : ', 'Guest: ') + g.name + ', ' + g.n + E(' passage(s)', ' visit(s)') + (g.share.length ? ', ' + Math.round(avg(g.share) * 100) + E(' % de la parole', '% of the talk') : '') + (g.notions.length ? ' — ' + g.notions.join(' ; ') : ''));
  out.push(E('Tes avis : ', 'Your feedback: ') + '+' + d.up + ' / -' + d.down + (Object.keys(d.downR).length ? ' (' + reasonText(-1, d.downR) + ')' : ''));
  if (d.kept.length) out.push(E('Retenu : ', 'Kept: ') + d.kept.join(' '));
  out.push(E('IA : ', 'AI: ') + d.ai.texte + E(' textes, ', ' texts, ') + d.ai.voix + E(' voix, ', ' voices, ') + d.ai.autres + E(' autres demandes', ' other requests'));
  return out.join('\n');
}
async function copyBilan(d, span) {
  try {
    await navigator.clipboard.writeText(bilanText(d, span));
    toast('Bilan copié : colle-le dans un message.');
  } catch (e) {
    toast('Copie impossible : télécharge plutôt le journal.');
  }
}
function tabBilan() {
  const body = h('div', { class: 'body' });
  body.appendChild(liveNav());
  const d = bilanData(bilanSpan);
  const spanSel = h('div', { class: 'row' }, h('label', { class: 'muted', for: 'mdj-bilan-span' }, 'Sur'),
    h('select', { class: 'select grow', id: 'mdj-bilan-span', onchange: (e) => { bilanSpan = e.target.value; render(); } },
      h('option', { value: 'show', selected: bilanSpan === 'show' ? 'selected' : null }, 'La dernière émission'),
      h('option', { value: 'week', selected: bilanSpan === 'week' ? 'selected' : null }, 'Les 7 derniers jours')));
  body.appendChild(spanSel);
  if (!d) {
    body.appendChild(h('div', { class: 'empty' }, h('div', { class: 'label white' }, 'Pas encore de bilan'),
      h('div', { class: 'muted' }, 'Le bilan se remplit au fil des émissions, à chaque intervention des animateurs. Il garde les sept derniers jours.')));
    return [body];
  }
  const b = bilanBrief(d);
  const line = (ok, text) => h('div', { class: 'bline' + (ok ? ' ok' : ' warn') }, icon(ok ? 'check' : 'warn', 18), h('span', null, rawText(text)));
  const grid = (rows) => h('div', { class: 'bgrid' }, rows.filter(Boolean).flatMap(([k, v, cls]) => [h('span', { class: 'muted' }, k), h('span', { class: cls || '' }, rawText(String(v)))]));
  const total = EMO_ORDER.reduce((n, k) => n + (d.emo[k] || 0), 0);
  const cards = [
    card(h('h2', { class: 'label white' }, 'En bref'), b.ok.map((x) => line(true, x)), b.warn.map((x) => line(false, x))),
    total ? card(h('h2', { class: 'label white' }, 'Le ton'),
      h('div', { class: 'tonebar', 'aria-hidden': 'true' }, EMO_ORDER.filter((k) => d.emo[k]).map((k) => h('span', { class: 'emo-' + k, style: { width: (100 * d.emo[k] / total) + '%' } }))),
      h('div', { class: 'bgrid two' }, EMO_ORDER.filter((k) => d.emo[k]).map((k) => h('span', { class: 'tonekey' }, h('span', { class: 'dot emo-' + k }), rawText(tr(EMO_LABELS[k]) + ' · ' + d.emo[k]))))) : null,
    card(h('h2', { class: 'label white' }, 'L’heure, la station, la météo'), grid([
      ['L’heure', inLang(plural(d.time.n, 'fois', 'fois'), plural(d.time.n, 'time', 'times')) + (d.time.gap >= 1 ? inLang(' · toutes les ', ' · every ') + Math.round(d.time.gap) + ' min' : '')],
      ['Le nom de la station', inLang(plural(d.station.n, 'fois', 'fois'), plural(d.station.n, 'time', 'times')) + (d.station.gap >= 1 ? inLang(' · toutes les ', ' · every ') + Math.round(d.station.gap) + ' min' : '')],
      ['La météo', d.weather.length ? inLang(plural(d.weather.length, 'fois', 'fois'), plural(d.weather.length, 'time', 'times')) + ' · ' + [...new Set(d.weather)].map((w) => tr(WEATHER_WHEN_LABELS[w] || w)).join(', ') : inLang('aucune', 'none')],
      ['L’heure et la station ensemble', d.together ? inLang(plural(d.together, 'fois', 'fois'), plural(d.together, 'time', 'times')) : inLang('jamais (hors ouverture)', 'never (except the opening)'), d.together ? 'warntext' : '']
    ])),
    d.phrases.length || d.tics.length ? card(h('h2', { class: 'label white' }, 'Ce qui revient'),
      grid(d.phrases.map((p) => [rawText(qt(p.text)), inLang(p.n + ' fois', p.n + ' times'), p.n >= REPEAT_REST ? 'warntext' : '']).concat(d.tics.map((t) => [rawText(qt(t.w)), inLang(t.n + ' fois', t.n + ' times')]))),
      h('div', { class: 'muted' }, 'Une expression entendue 3 fois ou plus en quatre jours se repose cinq jours. Les mots de tous les jours (« allez », « voilà »…) restent.')) : null,
    card(h('h2', { class: 'label white' }, 'Avant l’antenne'), grid([
      ['Textes réécrits', Object.keys(d.rew).length ? Object.values(d.rew).reduce((n, x) => n + x, 0) + ' (' + Object.keys(d.rew).map((k) => tr(REWRITE_LABELS[k] || k) + ' ' + d.rew[k]).join(', ') + ')' : '0'],
      ['Voix de l’ordinateur à la place de Gemini', d.voiceFail || inLang('aucune', 'none')]
    ])),
    d.guests.length ? card(h('h2', { class: 'label white' }, 'Invités'), d.guests.map((g) => h('div', { class: 'stack' },
      h('div', null, rawText(g.name + (g.role ? ', ' + g.role : '') + ' · ' + inLang(plural(g.n, 'passage', 'passages'), plural(g.n, 'visit', 'visits')) + (g.share.length ? ' · ' + Math.round(avg(g.share) * 100) + inLang(' % de la parole', '% of the talk') : ''))),
      g.notions.length ? h('div', { class: 'muted' }, rawText(inLang('Notions expliquées : ', 'Explained: ') + g.notions.join(' ; '))) : null))) : null,
    card(h('h2', { class: 'label white' }, 'Tes avis'),
      h('div', { class: 'bline' }, icon('thumbUp', 16), h('span', null, rawText(String(d.up) + (Object.keys(d.upR).length ? ' · ' + reasonText(1, d.upR) : '')))),
      h('div', { class: 'bline' }, icon('thumbDown', 16), h('span', null, rawText(String(d.down) + (Object.keys(d.downR).length ? ' · ' + reasonText(-1, d.downR) : '')))),
      d.kept.length ? h('div', { class: 'muted' }, rawText(inLang('Ce que Mood DJ en a retenu : ', 'What Mood DJ kept from it: ') + d.kept.join(' '))) : null,
      d.up + d.down ? null : h('div', { class: 'muted' }, 'Après chaque intervention, donne ton avis dans la bulle ou dans En direct.')),
    card(h('h2', { class: 'label white' }, 'L’IA utilisée'), grid([['Textes écrits', d.ai.texte], ['Voix fabriquées', d.ai.voix], ['Autres demandes', d.ai.autres]])),
    h('div', { class: 'btns' },
      h('button', { class: 'btn grow', type: 'button', onclick: () => copyBilan(d, bilanSpan) }, 'Copier le bilan'),
      h('button', { class: 'btn grow', type: 'button', onclick: () => downloadDebug() }, 'Télécharger le journal'))
  ];
  body.appendChild(h('div', { class: 'section' }, h('div', { class: 'big' }, rawText(bilanTitle(d, bilanSpan))), h('div', { class: 'muted' }, rawText(bilanSub(d, bilanSpan)))));
  for (const c of cards.filter(Boolean)) body.appendChild(c);
  return [body];
}

// ======================================================== vérification de YouTube Music : à l'écran
// Le bandeau en haut du panneau quand une panne dure, et la carte de Réglages › Général (maquette validée).
const YT_CHECK_LABELS = { lecteur: 'Le lecteur', barre: 'La barre du bas', recherche: 'La recherche de titres', jaime: 'Mes « J’aime »', artiste: 'La page d’un artiste', paroles: 'Les paroles' };
const YT_CHECK_EFFECTS = {
  lecteur: 'Mood DJ ne pilote plus le lecteur : une émission ne peut pas démarrer. Recharge la page (F5).',
  barre: 'La barre du bas a changé : « Terminer l’émission » reste dans l’onglet En cours.',
  recherche: 'La recherche de titres ne répond plus : seuls les titres déjà trouvés peuvent passer.',
  jaime: 'Mood DJ ne lit plus tes « J’aime » : choisis une autre source dans l’onglet Ambiance.',
  artiste: 'Les pages d’artistes ne se lisent plus : les artistes similaires et les émissions consacrées à un artiste en pâtissent.',
  paroles: 'Les paroles ne se lisent plus : les animateurs s’en passent.'
};
function ytReport() {
  dlog('SIGNAL', '========== YouTube Music a changé ==========', { en_panne: ytCheck ? ytCheck.fails : '', detail: ytCheck ? ytCheck.items.filter((x) => x.state === 'casse').map((x) => x.id + ' : ' + x.note).join(' ; ') : '' });
  store({ debugLog: dbgBuf.slice(-DEBUG_MAX) });
  toast('Panne notée dans le journal technique : télécharge-le, puis envoie-le par mail (Réglages › Général).', { label: 'Télécharger', fn: () => downloadDebug() }, 12000);
}
// ------------------------------------------------------ état des clés d'IA
// 2.77.2 (Luc, 17 décembre : « si une des clés payantes est périmée, est-ce que quelque chose l'indique dans
// l'extension ? »). Le service note l'état de chaque clé (keyHealth, avec une empreinte de la clé, jamais la clé) ;
// le panneau le montre sous la clé (Réglages › IA et clés), dans un bandeau quand une clé ne marche plus, et vérifie
// les clés une fois par jour au démarrage (une demande gratuite : la liste des modèles).
let keyHealth = {};
const keyPrints = {};
const HEALTH_NAMES = ['apiKey', 'geminiKey2', 'geminiKey'];
const KEY_LABELS = { apiKey: 'Clé Claude', geminiKey: 'Clé Gemini gratuite', geminiKey2: 'Clé Gemini payante' };
const KEY_STATES = { refused: 'refusée', credits: 'sans crédit', acces: 'accès refusé' };
// Même empreinte que le service (background.js keyPrint).
function keyPrintOf(k) {
  let x = 0x811c9dc5;
  for (const ch of String(k || '')) { x ^= ch.codePointAt(0); x = Math.imul(x, 0x01000193) >>> 0; }
  return x.toString(36) + ':' + String(k || '').length;
}
function noteKeyPrints(d) {
  for (const n of HEALTH_NAMES) if (d && n in d) keyPrints[n] = d[n] ? keyPrintOf(d[n]) : '';
}
// L'état noté pour la clé enregistrée aujourd'hui (celui d'une clé remplacée ne compte plus).
function keyStateOf(name) {
  const x = keyHealth && keyHealth[name];
  return x && keyPrints[name] && x.print === keyPrints[name] ? x : null;
}
const keyBad = (name) => { const x = keyStateOf(name); return x && x.state !== 'ok' ? x : null; };
// Une clé payante refusée ne compte plus comme payante (passage éclair, pleine puissance des invités…).
const paidKey = () => (hasClaude && (keyBad('apiKey') || {}).state !== 'refused') || (hasGemini2 && (keyBad('geminiKey2') || {}).state !== 'refused');
function keyHealthChanged(before, after) {
  keyHealth = after && typeof after === 'object' ? after : {};
  for (const n of HEALTH_NAMES) {
    const a = (before || {})[n];
    const b = keyHealth[n];
    if (!b || (a && a.print === b.print && a.state === b.state && a.why === b.why)) continue;
    dlog('cles', KEY_LABELS[n] + (b.state === 'ok' ? ' : elle marche' : ' : ' + KEY_STATES[b.state]), { pourquoi: b.why || '', verifiee: !!b.checked });
  }
}
const keyDayLabel = (at) => {
  const d = new Date(at);
  const today = new Date();
  const yest = new Date(Date.now() - 86400000);
  return d.toDateString() === today.toDateString() ? inLang('aujourd’hui', 'today')
    : d.toDateString() === yest.toDateString() ? inLang('hier', 'yesterday')
      : d.toLocaleDateString(inLang('fr-FR', 'en-GB'), { day: 'numeric', month: 'long' });
};
const keyWhenLabel = (at) => keyDayLabel(at) + inLang(' à ', ' at ') + hourFmt(at);
// Ce qui se passe pendant ce temps-là, et quoi faire.
function keyEffect(name, x) {
  // 2.77.9 : la payante prend le relais aussi dans ces deux cas ; la gratuite est réessayée une fois par heure.
  if (name === 'geminiKey' && hasGemini2 && (x.state === 'credits' || x.state === 'acces')) return 'En attendant, la clé payante fait tout (facturée). Mood DJ réessaie celle-ci une fois par heure.';
  if (x.state === 'credits') return name === 'apiKey'
    ? 'Mood DJ réessaie à chaque demande : elle remarchera dès que le compte Anthropic sera rechargé. En attendant, les textes passent par Gemini s’il a une clé, sinon les animateurs disent des phrases toutes faites.'
    : 'Mood DJ réessaie à chaque demande : elle remarchera dès que le projet Google aura de nouveau du crédit.';
  if (x.state === 'acces') return 'Mood DJ réessaie à chaque demande. Vérifie la clé dans la console de son service (API activée, restrictions, facturation).';
  return name === 'apiKey' ? 'Mood DJ ne s’en sert plus : les textes passent par Gemini s’il a une clé, sinon les animateurs disent des phrases toutes faites. Remplace-la, ou supprime-la.'
    : name === 'geminiKey2' ? 'Mood DJ ne s’en sert plus : la clé gratuite continue seule et, à sa limite, la voix de l’ordinateur prend le relais. Remplace-la, ou supprime-la.'
      : 'Mood DJ ne s’en sert plus' + (hasGemini2 ? ' : la clé payante fait tout (facturée).' : '.') + ' Remplace-la, ou supprime-la.';
}
// La ligne sous la clé, dans Réglages › IA et clés.
function keyHealthLine(name) {
  const x = keyStateOf(name);
  if (!x) return null;
  if (x.state === 'ok') return x.checked ? h('div', { class: 'muted keyok' }, icon('check', 14), rawText(' ' + inLang('Vérifiée ', 'Checked ') + keyWhenLabel(x.checked) + '.')) : null;
  return h('div', { class: 'keybad', role: 'status' },
    h('div', { class: 'row' }, icon('warn', 16), h('strong', null, rawText(cap1(tr(KEY_STATES[x.state] || x.state)) + inLang(' depuis ', ' since ') + keyWhenLabel(x.at)))),
    x.why ? h('div', null, rawText(keyWhy(x) + '.')) : null,
    h('div', { class: 'muted' }, keyEffect(name, x)));
}
const cap1 = (t) => String(t || '').charAt(0).toUpperCase() + String(t || '').slice(1);
// La raison, avec une majuscule (traduite quand c'est une raison connue).
const keyWhy = (x) => tr(String(x.why || '').charAt(0).toUpperCase() + String(x.why || '').slice(1));
function keyBannerItems() { return HEALTH_NAMES.map((n) => [n, keyBad(n)]).filter((x) => x[1]); }
const keyBannerSig = () => keyBannerItems().map(([n, x]) => n + ':' + x.state + ':' + x.print).join('|');
function keyBannerOn() {
  const sig = keyBannerSig();
  const later = settings.keyBannerLater;
  return !!sig && !(later && later.sig === sig && Date.now() < later.until);
}
function keyBanner() {
  const items = keyBannerItems();
  return h('div', { class: 'ytbanner', role: 'status' },
    h('div', { class: 'row' }, icon('warn', 18), h('strong', { class: 'grow' }, items.length > 1 ? 'Des clés d’IA ne marchent plus'
      : rawText(tr(KEY_LABELS[items[0][0]]) + ' ' + tr(KEY_STATES[items[0][1].state] || '')))),
    items.map(([n, x]) => h('div', null, items.length > 1 ? h('strong', null, rawText(tr(KEY_LABELS[n]) + inLang(' : ', ': '))) : null,
      x.why ? rawText(keyWhy(x) + '. ') : null, keyEffect(n, x))),
    h('div', { class: 'btns' },
      h('button', { class: 'btn small primary', type: 'button', onclick: () => goKeys() }, 'Ouvrir IA et clés'),
      h('button', { class: 'btn small', type: 'button', onclick: () => { settings.keyBannerLater = { sig: keyBannerSig(), until: Date.now() + 20 * 3600000 }; saveSettings(); render(); } }, 'Plus tard')));
}
// Le bouton « Tester » d'une clé Gemini, chacune à part.
function testGeminiKeyBtn(name, has) {
  return h('button', {
    class: 'btn small', type: 'button', disabled: !has,
    title: name === 'geminiKey2' ? 'Une toute petite demande de texte avec cette clé seule (quelques mots, facturés une fraction de centime)' : 'Une toute petite demande de texte avec cette clé seule',
    onclick: () => {
      toast('Test de la clé…', null, 3000);
      claude('testgeminikey', { which: name }).then((r) => toast(rawText(tr(KEY_LABELS[name]) + inLang(' : elle marche', ': it works') +
        (r && r.limit ? inLang(', mais elle a atteint sa limite ', ', but it has reached its limit ') + (r.limit === 'jour' ? inLang('du jour', 'for the day') : inLang('par minute', 'per minute')) : '') +
        (r && r.model ? ' (' + r.model + ')' : '') + '.'), null, 6000))
        .catch((e) => toast(rawText(tr(KEY_LABELS[name]) + inLang(' : ', ': ') + e.message), null, 12000));
    }
  }, 'Tester');
}
// Le contrôle du jour, au démarrage : gratuit (la liste des modèles), une fois par jour, sans retarder l'émission.
const KEY_CHECK_DELAY = 20000;
function checkKeysDaily() {
  const day = new Date().toDateString();
  if (!(hasClaude || hasGemini) || (learn && learn.keyCheckDay === day)) return;
  setTimeout(() => {
    if (learn) { learn.keyCheckDay = day; saveLearn(); }
    claude('checkkeys', {}).then((r) => dlog('cles', 'contrôle du jour', r || {})).catch((e) => dlog('cles', 'contrôle du jour impossible : ' + e.message));
  }, KEY_CHECK_DELAY);
}

function ytBanner() {
  const fails = String(ytCheck.fails || '').split(',').filter(Boolean);
  return h('div', { class: 'ytbanner', role: 'status' },
    h('div', { class: 'row' }, icon('warn', 18), h('strong', { class: 'grow' }, 'YouTube Music a changé')),
    fails.map((id) => h('div', null, YT_CHECK_EFFECTS[id] || '')),
    fails.length < YT_CHECK_IDS.length ? h('div', { class: 'muted' }, 'Le reste marche.') : null,
    h('div', { class: 'btns' },
      h('button', { class: 'btn small primary', type: 'button', onclick: ytReport }, 'Signaler'),
      h('button', { class: 'btn small', type: 'button', onclick: () => { settings.ytCheckLater = ytCheck.fails; saveSettings(); render(); } }, 'Plus tard')));
}
function ytCheckCard() {
  const c = ytCheck;
  const status = (x) => (x.state === 'ok' ? 'marche' : x.state === 'casse' ? 'en panne' : x.note || 'pas utilisé');
  return card(
    h('div', { class: 'row' }, h('h2', { class: 'label white grow' }, 'YouTube Music'),
      h('span', { class: 'muted' }, c ? rawText(inLang('vérifié à ', 'checked at ') + hourFmt(c.at)) : ytChecking ? 'vérification…' : 'pas encore vérifié')),
    c ? h('div', { class: 'checklist' }, c.items.map((x) => h('div', { class: 'checkrow ' + x.state },
      icon(x.state === 'ok' ? 'check' : x.state === 'casse' ? 'warn' : 'minus', 16),
      h('span', { class: 'grow' }, YT_CHECK_LABELS[x.id] || x.id), h('span', { class: 'muted' }, status(x))))) : null,
    h('div', { class: 'muted tiphint' }, 'Vérifié à chaque ouverture de YouTube Music, sans rien envoyer à personne : quelques demandes à YouTube Music lui-même. Si Google change sa page, tu le sais tout de suite.'),
    h('div', { class: 'btns' }, h('button', {
      class: 'btn small', type: 'button', disabled: ytChecking,
      onclick: async () => { const p = checkYouTubeMusic(false); render(); await p; render(); }
    }, ytChecking ? 'Vérification…' : 'Vérifier maintenant')));
}
