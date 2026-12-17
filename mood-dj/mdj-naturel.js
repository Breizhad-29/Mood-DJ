'use strict';
// ---------------------------------------------------------- des conversations plus naturelles (2.74.0)
// Luc, 14 décembre, après son journal : « que vois-tu comme amélioration possible pour améliorer le naturel des
// conversations ? je te laisse carte blanche », puis « lorsqu'un animateur parle d'un morceau pour le faire découvrir à
// l'autre, l'autre sait de quoi il parle ; plutôt que de poser des questions, il va dans le sens de l'autre et en
// rajoute une couche ». Ce que le journal montrait, et ce que fait ce fichier :
//  - trop d'ingrédients tirés pour une même intervention (sujet, variante, dynamique, tic, détail de fiche, coupure,
//    en plus de l'intention du conducteur) : la recette se voyait (lightenPlan) ;
//  - qui connaît l'histoire d'un titre : un seul, l'autre la découvre (drawKnows) ;
//  - une vanne pour finir chaque intervention (plainEndFor) ;
//  - des promesses faites à l'antenne jamais tenues (promisesNow, promisesAired) ;
//  - une dédicace adressée à un animateur lue par l'autre, sans réaction (hostNamed) ;
//  - une voix de présentateur même au milieu d'une discussion (chatDirection).

// Un prénom d'animateur dans le destinataire d'une dédicace : 'A', 'B', ou '' (aucun, ou les deux).
function hostNamed(to) {
  const norm = (x) => String(x || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
  const words = ' ' + norm(to) + ' ';
  const n = hostNames();
  const hit = (name) => { const k = norm(name); return !!k && words.includes(' ' + k + ' '); };
  const a = hit(n.A);
  const b = hit(n.B) && norm(n.B) !== norm(n.A);
  return a && !b ? 'A' : b && !a ? 'B' : '';
}

// Une intervention, un point de départ : au plus deux ingrédients en plus du sujet (un seul avec l'intention du
// conducteur, un de moins avec le running gag). Ce qui part d'abord : la variante, l'expression fétiche, la coupure,
// la façon de revenir à la musique, l'élément de l'univers, le détail de fiche, puis la dynamique. Ce que l'IA invente
// elle-même (dynamique, variante ou retour « carte blanche ») reste.
// 2.77.4 (Luc, 17 décembre : « un animateur parlait d'un truc dont on ne sait rien, puis passait brutalement à un autre
// sujet ») : le retour à la musique tiré par Mood DJ et l'élément de l'univers à placer comptent aussi (un interlude
// en recevait 3,7 en moyenne, jusqu'à 6) ; sur le début d'un titre (talkover), un seul.
const LIGHT_ORDER = ['variante', 'tic', 'coupure', 'retour', 'univers', 'detail', 'dynamique'];
function lightenPlan(plan, x) {
  const a = plan.angle || {};
  let focus = x.focus || null;
  let dyn = x.dyn || null;
  let lore = x.lore || null;
  const has = {
    variante: !!a.twist,
    tic: !!(focus && focus.tic),
    coupure: plan.cuts === 1,
    retour: !!plan.pivot && plan.pivot !== PIVOT_CARTE,
    // L'univers est le sujet (« nouvelles de la station ») : il ne compte pas.
    univers: !!(lore && !lore.focus),
    detail: !!(focus && focus.facet),
    dynamique: !!(dyn && !dyn.carte)
  };
  const gag = !!(focus && focus.gag);
  const max = Math.max(0, (x.talkover ? 1 : 2) - (x.idea ? 1 : 0) - (gag ? 1 : 0));
  let kept = LIGHT_ORDER.filter((k) => has[k]);
  const dropped = [];
  for (const k of LIGHT_ORDER) {
    if (kept.length <= max) break;
    if (!has[k]) continue;
    dropped.push(k);
    kept = kept.filter((z) => z !== k);
    if (k === 'variante') plan.angle = Object.assign({}, a, { twist: '', txt: String(a.txt || '').replace(twistText(a.twist), '') });
    else if (k === 'tic') focus = Object.assign({}, focus, { tic: null });
    else if (k === 'coupure') plan.cuts = 0;
    else if (k === 'retour') plan.pivot = '';
    else if (k === 'univers') lore = null;
    else if (k === 'detail') focus = Object.assign({}, focus, { facet: null });
    else if (k === 'dynamique') dyn = null;
  }
  return { dyn, focus, lore, dropped, kept: kept.concat(gag ? ['gag'] : [], x.idea ? ['conducteur'] : []) };
}

// Qui connaît l'histoire du titre (les fiches) : celui qui l'a choisi, sinon chacun son tour. L'autre la découvre le
// plus souvent ; parfois il connaît la chanson, pas son histoire ; rarement, pour un classique (avant 2001), tous les
// deux la connaissent, mais l'un en a une version fausse que l'autre corrige.
function drawKnows(s, t) {
  const v = s.variety || (s.variety = {});
  const pk = t && t.pick;
  const who = pk && (pk.who === 'A' || pk.who === 'B') ? pk.who : v.knowLast === 'A' ? 'B' : 'A';
  v.knowLast = who;
  const classic = !!(t && Number(t.year) > 0 && Number(t.year) <= 2000);
  const r = Math.random();
  const mode = classic ? (r < 0.6 ? 'decouvre' : r < 0.85 ? 'chanson' : 'tous') : (r < 0.7 ? 'decouvre' : 'chanson');
  return { who, mode };
}

// Une fin simple, sans vanne ni chute, une fois sur deux : pas pour l'ouverture, le bilan, un jeu, une dédicace, un
// invité au micro ou un changement d'ambiance (ils ont leur propre fin).
function plainEndFor(s, kind, x) {
  if (kind === 'intro' || kind === 'outro' || x.game || x.dedic || x.guest || x.change) return false;
  return Math.random() < 0.5;
}

// Les promesses faites à l'antenne (« je te raconte après », « tu vas râler », un verdict promis) : l'IA les note sur
// une ligne cachée (PROMESSE) ; elles sont rappelées aux deux interventions suivantes, puis oubliées. Une promesse tenue
// (ligne TENUE) part tout de suite.
const PROMISE_OFFERS = 2;
const PROMISES_KEPT = 3;
function promisesNow(s) {
  const v = s && s.variety;
  return v && Array.isArray(v.promises) ? v.promises.filter((x) => x && x.t && x.left > 0).slice(0, 2) : [];
}
// 2.77.4 : une promesse qui nomme le titre suivant (son titre ou son artiste) se tient même quand l'intervention a
// déjà son sujet.
function promiseNamesNext(text, next) {
  if (!next || !text) return false;
  const t = ' ' + themeNorm(text).replace(/[^a-z0-9]+/g, ' ') + ' ';
  const has = (x) => { const k = themeNorm(x).replace(/\([^)]*\)/g, ' ').replace(/[^a-z0-9]+/g, ' ').trim(); return k.length >= 4 && t.includes(' ' + k + ' '); };
  return has(next.title) || has(next.artist);
}
function promisesAired(s, pr) {
  if (!s || !pr) return;
  const v = s.variety || (s.variety = {});
  let list = Array.isArray(v.promises) ? v.promises.slice() : [];
  const offered = (pr.offered || []).map((x) => x.t);
  const words = (t) => new Set(String(t || '').toLowerCase().split(/[^a-zà-ÿ0-9]+/).filter((w) => w.length > 3));
  if (pr.kept && offered.length) {
    const kw = words(pr.kept);
    const score = (t) => [...words(t)].filter((w) => kw.has(w)).length;
    const best = offered.slice().sort((a, b) => score(b) - score(a))[0];
    list = list.filter((x) => x.t !== best);
    dlog('annonce', 'promesse tenue', { promesse: best });
  }
  list = list.map((x) => (offered.includes(x.t) ? Object.assign({}, x, { left: x.left - 1 }) : x)).filter((x) => x.left > 0);
  if (pr.made) {
    list = list.concat([{ t: pr.made, left: PROMISE_OFFERS, at: Date.now() }]).slice(-PROMISES_KEPT);
    dlog('annonce', 'promesse faite à l’antenne', { promesse: pr.made });
  }
  v.promises = list;
}

// La voix d'un animateur au milieu d'une discussion : il parle à l'autre, il n'annonce pas. Le ton d'animateur reste
// pour la réplique qui lance le titre (la dernière) et pour celle qui ouvre l'émission ; le silence avant une chute
// seulement là où il y en a une (la dernière réplique).
function chatDirection(st) {
  return String(st || '')
    .replace(/\b(radio|FM radio|public radio) host\b/i, '$1 host, here simply chatting with the co-host across the table, conversational, not announcing')
    .replace(/[,;]?\s*[^,;.]*\bbefore the punchline\b[^,;.]*/i, '');
}
