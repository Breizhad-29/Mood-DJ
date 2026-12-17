'use strict';
// 2.77.0 : la mémoire longue (Luc, 16 décembre : « je repère des répétitions : artistes, l'intro de l'interview déjà
// abordée hier, la météo, les mêmes expressions » ; puis « un fichier historique avec tout le nécessaire pour que l'IA
// pioche dedans : l'historique des morceaux, des interventions, des jeux, etc., dans l'ordre chronologique. Ce qui
// pourrait donner des « tiens, l'autre jour on avait parlé de ça », des flash-back »).
// Mood DJ se souvenait bien à l'intérieur d'une émission, mal d'un jour à l'autre. Ici : ce que le journal d'antenne
// garde de plus (la façon de lancer, les jeux, les invités, les 👍), la météo jamais redite, les objets du lieu qui se
// reposent, l'historique d'antenne téléchargeable, et les flash-back qui y puisent.

// ------------------------------------------------------------------ ce que le journal garde de plus
// La phrase qui lance le titre : la dernière du texte, ses dix derniers mots au plus.
function endOf(plain) {
  const parts = String(plain || '').replace(/\s+/g, ' ').trim().split(/(?<=[.!?…])\s+/).filter(Boolean);
  const last = parts.length ? parts[parts.length - 1] : '';
  return last.split(' ').slice(-10).join(' ').slice(0, 90);
}
// Le jeu de l'intervention et son issue, en une ligne (avec les prénoms) : « Trois réponses : A pose, B se trompe… ».
function gameNote(duo, hook, express, hookAnswer, c) {
  const nA = (c && c.host) || 'A';
  const nB = (c && c.cohost) || 'B';
  const asks = (x) => (x && x.asker === 'B' ? nB : nA);
  const answers = (x) => (x && x.asker === 'B' ? nA : nB);
  const sc = (x) => (duo && x && x.score ? ' (score : ' + nA + ' ' + x.score.A + ', ' + nB + ' ' + x.score.B + ')' : '');
  let out = '';
  if (express) {
    const name = gameById(express.game).name;
    out = duo ? name + ' : ' + asks(express) + ' pose, ' + answers(express) + (express.won ? ' trouve' : ' se trompe') + sc(express)
      : name + ', posé aux auditeurs';
  } else if (hookAnswer && hookAnswer.bet) {
    out = 'Vrai ou faux, la réponse : ' + (duo ? answers(hookAnswer) + (hookAnswer.won ? ' gagne son pari' : ' perd son pari') + sc(hookAnswer) : 'donnée aux auditeurs');
  } else if (hook) {
    out = (hook.type === 'pari' ? 'Vrai ou faux posé' : 'Question posée') + (duo ? ' par ' + asks(hook) : ' aux auditeurs') + (hook.title ? ' sur ' + hook.title : '');
  }
  return out.slice(0, 140);
}
// Un 👍 de l'auditeur : l'intervention correspondante (passée à quelques secondes près) est marquée dans le journal.
function airMarkUp(at, up) {
  if (!at) return;
  let best = null;
  for (const e of airJournal) if (Math.abs(e.t - at) < 15000 && (!best || Math.abs(e.t - at) < Math.abs(best.t - at))) best = e;
  if (!best) return;
  best.up = !!up;
  saveJournal();
}

// ------------------------------------------------------------------ la météo, jamais redite
// Luc a choisi « toutes les 2 h, jamais la même info », avec un réglage : jamais, rare (toutes les 4 h), normale.
const WEATHER_FREQS = ['jamais', 'rare', 'normale'];
const weatherFreq = () => (WEATHER_FREQS.includes(settings.weatherFreq) ? settings.weatherFreq : 'normale');
const WEATHER_GAP_MIN = { rare: 240, normale: 120 };
const weatherGapMin = () => WEATHER_GAP_MIN[weatherFreq()] || 120;
// Une information météo déjà dite ne revient pas pendant 12 heures, d'une émission à l'autre : « demain, bruine » ne
// passe qu'une fois dans la soirée, même si la suivante en donne aussi demain et après-demain.
const WEATHER_KEEP_MS = 12 * 3600e3;
const wxSig = (t) => C.norm(String(t || '').replace(/[0-9]+/g, ' ')).replace(/\s+/g, ' ').trim().slice(0, 80);
function weatherKeys(w, when, atMs) {
  const d = new Date(atMs || Date.now());
  const day = d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate();
  const j1 = 'j1:' + day + ':' + wxSig(fmtWeather(w, 'tomorrow'));
  if (when === 'now') return ['now:' + day + ':' + Math.floor(d.getHours() / 3)];
  if (when === 'today') return ['today:' + day + ':' + (d.getHours() < 14 ? 'am' : 'pm')];
  if (when === 'tomorrow') return [j1];
  if (when === 'days') return [j1, 'j2:' + day + ':' + wxSig(fmtWeather(w, 'days'))];
  return [when + ':' + day];
}
function weatherSaidKeys(atMs) {
  const now = atMs || Date.now();
  const all = learn.weatherSaid && typeof learn.weatherSaid === 'object' ? learn.weatherSaid : {};
  return Object.keys(all).filter((k) => now - all[k] < WEATHER_KEEP_MS);
}
const weatherFresh = (w, when, atMs) => { const said = weatherSaidKeys(atMs); return !weatherKeys(w, when, atMs).some((k) => said.includes(k)); };
// La météo vient de passer à l'antenne.
function weatherAired(keys, atMs) {
  if (!keys || !keys.length) return;
  const now = atMs || Date.now();
  const all = {};
  const old = learn.weatherSaid && typeof learn.weatherSaid === 'object' ? learn.weatherSaid : {};
  for (const k of Object.keys(old)) if (now - old[k] < WEATHER_KEEP_MS) all[k] = old[k];
  for (const k of keys) all[k] = now;
  learn.weatherSaid = all;
  saveLearn();
}

// ------------------------------------------------------------------ les objets du lieu se reposent
// Journal du 16 décembre : le sous-bock et la boule à neige du lieu, déjà là la veille, revenaient à chaque passage.
// Un élément de la description du lieu dont le mot principal a servi de motif ces trois derniers jours n'est pas
// envoyé à l'IA cette fois (la description garde sa première phrase).
const PLACE_REST_MS = 3 * 86400000;
function recentMotifHeads(atMs) {
  const now = atMs || Date.now();
  const out = new Set();
  for (const e of airJournal) if (now - e.t < PLACE_REST_MS) for (const m of e.mot || []) { const h = motifHead(m); if (h) out.add(h); }
  return out;
}
function placeFresh(text, atMs) {
  const src = String(text || '');
  const heads = recentMotifHeads(atMs);
  if (!src || !heads.size) return src;
  const sentences = src.split(/(?<=[.!?])\s+/);
  const out = [];
  sentences.forEach((sent, i) => {
    if (i === 0) { out.push(sent); return; }
    const head = sent.match(/^[^:]*:\s*/);
    const body = head ? sent.slice(head[0].length) : sent;
    const parts = body.split(/,\s+|\s*;\s+/);
    const kept = parts.filter((p) => { const w = themeWords(p); return ![...heads].some((h) => w.has(h) || w.has(h + 's')); });
    if (!kept.length) return;
    if (kept.length === parts.length) { out.push(sent); return; }
    out.push((head ? head[0] : '') + kept.join(', ').replace(/[.!?]*$/, '') + '.');
  });
  return out.join(' ');
}

// ------------------------------------------------------------------ l'historique d'antenne
// Tout ce que Mood DJ garde, dans l'ordre : les émissions (titres joués, avec leur heure depuis la 2.77.0, et qui les a
// choisis), ce qui s'est dit à l'antenne (le journal d'antenne, 30 jours), les jeux et leur issue, les invités, les 👍.
const HIST_DAYS = ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi'];
const hhmm = (t) => { const d = new Date(t); return String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0'); };
const dayHead = (t) => { const d = new Date(t); return HIST_DAYS[d.getDay()] + ' ' + dayLabel(d) + ' ' + d.getFullYear(); };
const AIR_KIND = { intro: 'ouverture', interlude: 'entre deux titres', talkover: 'sur le début du titre', outro: 'fin' };
// Les événements, du plus ancien au plus récent : { t, sid, kind: 'show' | 'track' | 'air', text }.
function historyEvents(atMs) {
  const now = atMs || Date.now();
  const ev = [];
  const shows = (showHistory || []).filter((x) => x && x.at && now - x.at < AIR_TTL);
  for (const sh of shows) {
    const team = [sh.host, sh.cohost].filter(Boolean).join(' & ');
    ev.push({ t: sh.at, sid: sh.id, kind: 'show', text: 'Émission « ' + (sh.label || '') + ' »' + (sh.moment ? ', ' + sh.moment : '') + (team ? ' (' + team + ')' : '') +
      (sh.score && (sh.score.A || sh.score.B) ? ' · score des jeux : ' + sh.host + ' ' + sh.score.A + ', ' + sh.cohost + ' ' + sh.score.B : '') +
      ((sh.guests || []).length ? ' · invités : ' + sh.guests.map((g) => g.name || g).filter(Boolean).join(', ') : '') });
    (sh.tracks || []).forEach((x, i) => {
      // Avant la 2.77.0, les titres n'avaient pas leur heure : ils suivent le début de l'émission, dans l'ordre.
      const t = x.at || sh.at + (i + 1);
      ev.push({ t, sid: sh.id, kind: 'track', text: '♪ ' + x.a + ' – ' + x.t + (x.p ? ' (choisi par ' + x.p + ')' : '') + (x.sk ? ' (passé)' : '') });
    });
  }
  for (const e of airJournal) {
    if (now - e.t >= AIR_TTL) continue;
    ev.push({ t: e.t, sid: e.sid, kind: 'air', text: '[' + (AIR_KIND[e.kind] || e.kind) + (e.rub ? ' · ' + e.rub : '') + '] ' + e.idea +
      (e.gm ? ' — ' + e.gm : '') + (e.gu ? ' — invité : ' + e.gu : '') + (e.up ? ' — 👍' : '') + (e.who ? ' → ' + e.who : '') });
  }
  return ev.sort((a, b) => a.t - b.t || (a.kind === 'show' ? -1 : b.kind === 'show' ? 1 : 0));
}
function historyText(atMs) {
  const now = atMs || Date.now();
  const lines = ['Historique d’antenne Mood DJ — ' + dayHead(now) + ', ' + hhmm(now), 'Les émissions et ce qui s’est dit à l’antenne, ces 30 derniers jours, dans l’ordre.', ''];
  let day = '';
  for (const e of historyEvents(now)) {
    const d = dayHead(e.t);
    if (d !== day) { day = d; lines.push('', '== ' + d + ' =='); }
    lines.push((e.kind === 'show' ? '' : '  ') + hhmm(e.t) + ' ' + e.text);
  }
  return lines.join('\n') + '\n';
}
function downloadHistory() {
  try {
    const blob = new Blob([historyText()], { type: 'text/plain;charset=utf-8' });
    const a = document.createElement('a');
    const d = new Date();
    a.href = URL.createObjectURL(blob);
    a.download = 'mood-dj-historique-' + d.getFullYear() + String(d.getMonth() + 1).padStart(2, '0') + String(d.getDate()).padStart(2, '0') + '.txt';
    document.body.appendChild(a);
    a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 2000);
    toast(inLang('Historique d’antenne téléchargé : ' + a.download + '.', 'On-air history downloaded: ' + a.download + '.'));
  } catch (e) { toast(inLang('Téléchargement impossible : ', 'Download failed: ') + e.message); }
}
// Ce que l'historique contient (onglet Historique).
function historyCounts(atMs) {
  const ev = historyEvents(atMs);
  const days = new Set(ev.map((e) => dayHead(e.t)));
  return { days: days.size, tracks: ev.filter((e) => e.kind === 'track').length, air: ev.filter((e) => e.kind === 'air').length };
}

// ------------------------------------------------------------------ les flash-back
// Une intervention d'une autre émission, il y a six heures au moins, de la même équipe : l'IA y revient, avec le
// vrai moment (« mardi soir », « hier »). D'abord ce qui touche l'artiste qui passe, puis ce que l'auditeur a aimé (👍),
// un jeu, un invité. Un souvenir déjà rappelé ne revient pas avant quinze jours.
const FLASHBACK_MIN_AGE = 6 * 3600e3;
const FLASHBACK_REUSE = 15 * 86400000;
const FLASHBACK_GAP = 45 * 60e3;
const FLASHBACK_CHANCE = 0.3;
function flashbackWhen(t, now) {
  const d = new Date(t);
  const n = new Date(now);
  const h = d.getHours();
  const part = h < 5 ? 'dans la nuit' : h < 12 ? 'matin' : h < 18 ? 'après-midi' : 'soir';
  const day0 = new Date(n.getFullYear(), n.getMonth(), n.getDate()).getTime();
  const dayT = new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  const days = Math.round((day0 - dayT) / 86400000);
  if (days <= 0) return part === 'dans la nuit' ? 'cette nuit' : 'ce ' + part;
  if (days === 1) return part === 'dans la nuit' ? 'la nuit dernière' : 'hier ' + part;
  if (days < 7) return HIST_DAYS[d.getDay()] + (part === 'dans la nuit' ? ', dans la nuit' : ' ' + part);
  if (days < 14) return 'la semaine dernière';
  return 'il y a ' + days + ' jours';
}
function flashbackPick(s, prev, next, atMs) {
  const now = atMs || Date.now();
  const used = learn.flashUsed && typeof learn.flashUsed === 'object' ? learn.flashUsed : {};
  const team = teamId();
  const keys = new Set([prev, next].filter(Boolean).map((x) => 'a:' + C.artistKey(x.artist)));
  // 2.77.3 : ni un souvenir d'une famille au repos (les pieds, une fois passés dans l'émission), ni d'un motif épuisé.
  const rest = themeResting(s, now);
  const mots = motifsUsed(s, now);
  const scored = [];
  for (const e of airJournal) {
    if (e.sid === (s && s.id) || e.team !== team || e.kind === 'intro' || now - e.t < FLASHBACK_MIN_AGE || now - e.t >= AIR_TTL) continue;
    if (used[e.t] && now - used[e.t] < FLASHBACK_REUSE) continue;
    if (!e.idea || e.idea.length < 20) continue;
    if (themeHits(withSeen(familiesOf(e.idea), e.idea), rest).length || !motifFree(e.idea, mots)) continue;
    const same = e.subj.some((k) => keys.has(k));
    const sc = (same ? 5 : 0) + (e.up ? 3 : 0) + (e.gm ? 2 : 0) + (e.gu ? 2 : 0) + (e.cat === 'anecdotes' || e.cat === 'discussions' ? 1 : 0) + (now - e.t < 3 * 86400000 ? 1 : 0);
    if (sc >= 2) scored.push({ e, sc, same });
  }
  if (!scored.length) return null;
  const top = scored.sort((a, b) => b.sc - a.sc || b.e.t - a.e.t).slice(0, 6);
  let r = Math.random() * top.reduce((n, x) => n + x.sc, 0);
  let got = top[0];
  for (const x of top) { r -= x.sc; if (r < 0) { got = x; break; } }
  const e = got.e;
  return { t: e.t, when: flashbackWhen(e.t, now), idea: e.idea, gm: e.gm || '', gu: e.gu || '', who: e.who || '', up: !!e.up, same: got.same };
}
function flashbackAired(t, atMs) {
  if (!t) return;
  const now = atMs || Date.now();
  const all = {};
  const old = learn.flashUsed && typeof learn.flashUsed === 'object' ? learn.flashUsed : {};
  for (const k of Object.keys(old)) if (now - old[k] < FLASHBACK_REUSE) all[k] = old[k];
  all[t] = now;
  learn.flashUsed = all;
  saveLearn();
  dlog('annonce', 'flash-back passé à l’antenne', { souvenir_du: dayHead(Number(t)) + ' ' + hhmm(Number(t)) });
}
const FLASHBACK_ANGLE = {
  duo: "Un flash-back : l'un des deux se souvient d'un moment passé à l'antenne (voir FLASH-BACK plus bas) et y revient, l'autre complète, conteste ou s'en amuse ; puis ils relancent la musique.",
  solo: "Un flash-back : tu reviens sur un moment passé à l'antenne (voir FLASH-BACK plus bas), en une ou deux phrases, puis tu relances la musique."
};
