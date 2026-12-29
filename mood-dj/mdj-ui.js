// Mood DJ — panneau et moteur DJ (monde isolé de l’extension) : interface : bases, langue de l’interface, Mes ambiances, commandes, onglet Ambiance.
// Les fichiers mdj-*.js puis content.js sont chargés dans l’ordre du manifest et partagent la même portée :
// une fonction d’un fichier peut appeler celle d’un autre, mais le code exécuté au chargement ne doit
// utiliser que ce qui est défini dans les fichiers précédents (vérifié par tests/split.test.js).
'use strict';

// ======================================================== interface
let host = null;
let rootEl = null;
let panelEl = null;
let launchEl = null;
let toastEl = null;
let toastTimer = null;
let R = {};
let pendingRender = false;
const renderSoon = debounce(() => render(), 200);

// Texte déjà prêt : écrit dans la langue de l'interface, ou qui contient un nom (titre, artiste, émission,
// ambiance). h() et append() le posent tel quel, sans le repasser par tr(), qui pourrait retoucher ce nom.
const rawText = (s) => ({ raw: s === null || s === undefined ? '' : String(s) });
const isRaw = (x) => !!x && typeof x === 'object' && typeof x.raw === 'string';
// Une donnée affichée seule (titre, artiste, nom saisi par l'auditeur) n'est pas un texte de l'interface : sans cela,
// en anglais, un titre « Soirée » ou un artiste « Fête » serait pris pour un libellé du dictionnaire et traduit.
// rawOr() : la donnée telle quelle, ou, s'il n'y en a pas, un repli de l'interface (qui, lui, reste traduit).
const rawOr = (s, fallback) => (s ? rawText(s) : fallback);
// Titre d'un morceau. Seul le titre d'attente d'un morceau choisi dans YouTube Music (son vrai titre n'est pas encore
// connu) est un texte de l'interface.
const trackTitle = (t) => (t === YT_PICK_TITLE ? t : rawText(t));

function h(tag, props) {
  const el = document.createElement(tag);
  if (props) {
    for (const k of Object.keys(props)) {
      const v = props[k];
      if (v === null || v === undefined) continue;
      if (v === false && !k.startsWith('aria-')) continue;
      if (k === 'class') el.className = v;
      else if (k === 'style' && typeof v === 'object') Object.assign(el.style, v);
      else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2).toLowerCase(), v);
      else if (k === 'value') el.value = v;
      else if (k === 'hidden') el.hidden = !!v;
      else el.setAttribute(k, v === true ? '' : isRaw(v) ? v.raw : TR_ATTRS.has(k) ? tr(String(v)) : String(v));
    }
  }
  for (let i = 2; i < arguments.length; i++) append(el, arguments[i]);
  return el;
}
function append(el, c) {
  if (c === null || c === undefined || c === false) return;
  if (Array.isArray(c)) { for (const x of c) append(el, x); return; }
  el.appendChild(typeof c === 'string' ? document.createTextNode(tr(c)) : typeof c === 'number' ? document.createTextNode(String(c)) : isRaw(c) ? document.createTextNode(c.raw) : c);
}

// ------------------------------------------------ langue de l'interface
// Le code est écrit en français ; en anglais, chaque texte affiché passe par tr() au moment où il
// est mis dans la page : correspondance exacte dans le dictionnaire (i18n-en.js), sinon les morceaux
// connus d'une phrase composée (« Prochaine intervention : » + « dans » + …) sont traduits un à un.
const I18N_EN = typeof MDJ_I18N_EN === 'object' && MDJ_I18N_EN ? MDJ_I18N_EN : {};
const TR_ATTRS = new Set(['title', 'placeholder', 'aria-label', 'alt', 'aria-valuetext']);
const I18N_GLUE = [
  [/Nouvel essai possible dans/g, 'Try again in'], [/\bdans (\d)/g, 'in $1'], [/\bles (\d+) /g, 'the $1 '], [/\b(\d+) titres\b/g, '$1 tracks'], [/\b(\d+) titre\b/g, '$1 track'],
  [/\btitres\b/g, 'tracks'], [/\ble titre\b/g, 'the track'], [/\bappels\b/g, 'calls'], [/\ben une heure\b/g, 'in one hour'],
  [/\ble maximum\b/g, 'the maximum'], [/\brevient\b/g, 'is back'],
  [/ et /g, ' and '], [/ ou /g, ' or '], [/ avec /g, ' with '], [/ pour /g, ' for '], [/ sur /g, ' on '], [/ puis /g, ' then '],
  [/\bjours?\b/g, (m) => (m === 'jour' ? 'day' : 'days')], [/\bminutes\b/g, 'minutes'], [/ à (\d)/g, ' at $1'], [/\baujourd’hui\b|\baujourd'hui\b/g, 'today'],
  [/\bdemain\b/g, 'tomorrow'], [/^Environ /g, 'About '], [/^Fin · /g, 'End · '], [/^Sur /g, 'Over '], [/^Cycle de /g, 'Cycle of '], [/ : /g, ': '],
  // Un guillemet français resté seul (son voisin est parti avec un morceau traduit) : même forme que le dictionnaire.
  [/« /g, '“ '], [/ »/g, ' ”']
];
const i18nCache = new Map();
let i18nFrags = null;
const uiLocale = () => (uiIsEnglish() ? 'en-GB' : 'fr-FR');
function uiIsEnglish() {
  const s = settings && settings.uiLang;
  if (s === 'en') return true;
  if (s === 'fr') return false;
  let l = '';
  try { l = chrome.i18n.getUILanguage(); } catch (e) { l = navigator.language || 'fr'; }
  return !/^fr/i.test(l || 'fr');
}
// force : traduit même si l'interface est en français (phrases de la radio en anglais).
function tr(s, force) {
  if (typeof s !== 'string' || !s || (!force && !uiIsEnglish())) return s;
  const hit = i18nCache.get(s);
  if (hit !== undefined) return hit;
  let out = I18N_EN[s];
  if (out === undefined) {
    const t = s.trim();
    if (t && t !== s && I18N_EN[t] !== undefined) out = s.replace(t, I18N_EN[t]);
  }
  if (out === undefined) {
    if (!i18nFrags) i18nFrags = Object.keys(I18N_EN).filter((k) => k.trim().length >= 4 && /[\s:·,.!?’']/.test(k.trim())).sort((a, b) => b.length - a.length);
    // Décennies : « années 80, 90 et 2000 » → « the 80s, 90s and 2000s ».
    out = s.replace(/([Aa])nnées ((?:\d{2,4})(?:(?:, | et )\d{2,4})*)/g,
      (m, a, l) => (a === 'A' ? 'The ' : 'the ') + l.replace(/\d{2,4}/g, '$&s').replace(/ et /g, ' and '));
    let hits = 0;
    for (const k of i18nFrags) if (out.includes(k)) { out = out.split(k).join(I18N_EN[k]); hits++; }
    // Petits mots de liaison restés entre les morceaux : seulement dans une phrase de l'interface déjà
    // reconnue (jamais dans un titre de chanson ou un nom d'artiste affiché seul).
    if (hits || out !== s) for (const [re, en] of I18N_GLUE) out = out.replace(re, en);
  }
  if (i18nCache.size > 6000) i18nCache.clear();
  i18nCache.set(s, out);
  return out;
}
// Une phrase composée (nombre, pluriel, nom inséré) s'écrit directement dans les deux langues : tr() ne
// traduit pas par morceaux un mot seul (« titres », « Énergie », « Sur »).
const inLang = (fr, en) => (uiIsEnglish() ? en : fr);
const tracksText = (n) => n + inLang(' titre' + (n > 1 ? 's' : ''), ' track' + (n === 1 ? '' : 's'));
// Libellés des listes (moments, styles) dans la langue de l'interface : inséré dans une phrase, un libellé
// d'un seul mot (« Route », « Électro ») n'est pas traduit par morceaux. Il l'est ici, avant d'y entrer.
const momentName = (id) => tr(C.momentById(id).label);
// Un style ajouté porte le nom donné par l'auditeur, et ses sous-styles sont écrits par l'IA : ce ne sont pas des
// libellés du dictionnaire. styleName() et subName() : le nom dans la langue de l'interface, à insérer dans un texte.
// styleShown() et subShown() : le même nom, à passer à h() (qui traduit lui-même un style de base).
const styleName = (st) => (st.custom ? st.label : tr(st.label));
// 2.63.0 : un sous-style créé par l'auditeur (marqué « user ») garde son nom tel quel, comme un style ajouté.
const userSub = (st, label) => st.subs.some((x) => x[2] === 'user' && x[1] === label);
const subName = (st, label) => (st.custom || userSub(st, label) ? label : tr(label));
const styleShown = (st) => (st.custom ? rawText(st.label) : st.label);
const subShown = (st, label) => (st.custom || userSub(st, label) ? rawText(label) : label);
// « Rock, jazz et électro », « Rock soft et hard » / « Rock, Jazz and Electro », « Rock (Soft, Hard) ».
function styleTextUi(s) {
  if (!uiIsEnglish()) return styleText(s);
  const l = C.styleList(s && s.style);
  if (!l.length) return 'All styles';
  const parts = l.map((id) => {
    const st = C.styleById(id);
    const subs = C.subsOf(s, id).map((x) => subName(st, (st.subs.find((y) => y[0] === x) || [])[1] || x));
    return styleName(st) + (subs.length ? ' (' + subs.join(', ') + ')' : '');
  });
  return parts.length > 1 ? parts.slice(0, -1).join(', ') + ' and ' + parts[parts.length - 1] : parts[0];
}
// L'ambiance telle qu'on l'affiche : « Rock · route » / « Rock · road trip ». plainLabel() et selLabel()
// restent en français : ils servent aux animateurs, au journal et à ce qui est enregistré.
function plainLabelUi(s) {
  if (!uiIsEnglish()) return plainLabel(s);
  if (promptUsed(s)) return s.prompt.trim();
  if (isAuto(s)) { const c = autoConsigne(s); return autoLabelEn(s) + ' · ' + momentName(s.moment).toLowerCase() + (c ? ' · “' + c + '”' : ''); }
  return styleTextUi(s) + ' · ' + momentName(s.moment).toLowerCase();
}
function selLabelUi(s) {
  if (!uiIsEnglish()) return selLabel(s);
  if (s.seed && s.seed.artist && s.source === 'similar') return 'In the spirit of ' + s.seed.artist + (s.seed.title ? ' – ' + s.seed.title : '');
  return promptUsed(s) ? '“' + s.prompt.trim() + '”' : plainLabelUi(s);
}
const SVGNS = 'http://www.w3.org/2000/svg';
function sv(tag, attrs) {
  const el = document.createElementNS(SVGNS, tag);
  for (const k of Object.keys(attrs || {})) el.setAttribute(k, attrs[k]);
  for (let i = 2; i < arguments.length; i++) if (arguments[i]) el.appendChild(arguments[i]);
  return el;
}

// Le logo (2.60.1) : le sourire au casque, dessiné en pixels sur une grille de 16 × 16. Les icônes de la barre de
// Chrome (icons/) et les pages (popup.html, options.html) reprennent exactement ce tracé.
const LOGO_D = 'M5 1h6v1h-6zM3 2h2v1h-2zM11 2h2v1h-2zM2 3h1v1h-1zM13 3h1v1h-1zM1 4h1v1h-1zM5 4h6v1h-6zM14 4h1v1h-1zM1 5h1v1h-1zM4 5h1v1h-1zM11 5h1v1h-1zM14 5h1v1h-1zM1 6h1v1h-1zM3 6h1v1h-1zM12 6h1v1h-1zM14 6h1v1h-1zM0 7h4v1h-4zM12 7h4v1h-4zM0 8h4v1h-4zM6 8h1v1h-1zM9 8h1v1h-1zM12 8h4v1h-4zM0 9h4v1h-4zM6 9h1v1h-1zM9 9h1v1h-1zM12 9h4v1h-4zM0 10h4v1h-4zM12 10h4v1h-4zM0 11h4v1h-4zM5 11h1v1h-1zM10 11h1v1h-1zM12 11h4v1h-4zM1 12h2v1h-2zM4 12h1v1h-1zM6 12h4v1h-4zM11 12h1v1h-1zM13 12h2v1h-2zM4 13h1v1h-1zM11 13h1v1h-1zM5 14h6v1h-6z';

function icon(name, size) {
  const z = String(size || 20);
  const base = { width: z, height: z, viewBox: '0 0 24 24', 'aria-hidden': 'true' };
  const stroke = Object.assign({ fill: 'none', stroke: 'currentColor', 'stroke-width': '2', 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }, base);
  switch (name) {
    case 'casque': return sv('svg', Object.assign({}, base, { viewBox: '0 0 16 16', 'shape-rendering': 'crispEdges' }), sv('path', { fill: 'currentColor', d: LOGO_D }));
    case 'flag': return sv('svg', stroke, sv('path', { d: 'M5 21V4' }), sv('path', { d: 'M5 4h12l-2.5 4.5L17 13H5' }));
    case 'flagOn': return sv('svg', stroke, sv('path', { d: 'M5 21V4' }), sv('path', { d: 'M5 4h12l-2.5 4.5L17 13H5z', fill: 'currentColor' }));
    case 'vinyl': return sv('svg', stroke, sv('circle', { cx: '12', cy: '12', r: '8.5' }), sv('circle', { cx: '12', cy: '12', r: '2.5' }), sv('path', { d: 'M12 5.5a6.5 6.5 0 0 1 6.5 6.5' }));
    case 'close': return sv('svg', stroke, sv('path', { d: 'M6 6l12 12M18 6L6 18' }));
    // 2.71.0 : le cadenas des fonctions qui demandent une clé, la clé de l'invitation, le chevron des cartes repliées.
    case 'lock': return sv('svg', stroke, sv('rect', { x: '5', y: '11', width: '14', height: '10', rx: '2' }), sv('path', { d: 'M8 11V8a4 4 0 0 1 8 0v3' }));
    case 'key': return sv('svg', stroke, sv('circle', { cx: '8', cy: '15', r: '4' }), sv('path', { d: 'M11 12l8-8M16 7l3 3M14 9l2 2' }));
    case 'chevron': return sv('svg', stroke, sv('path', { d: 'M6 9l6 6 6-6' }));
    case 'help': return sv('svg', stroke, sv('circle', { cx: '12', cy: '12', r: '9' }), sv('path', { d: 'M9.6 9.3a2.5 2.5 0 0 1 4.8 1c0 1.7-2.4 2.1-2.4 3.7' }), sv('path', { d: 'M12 17.3h.01' }));
    case 'expand': return sv('svg', stroke, sv('path', { d: 'M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5' }));
    case 'shrink': return sv('svg', stroke, sv('path', { d: 'M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5' }));
    case 'sparkle': return sv('svg', Object.assign({ fill: 'currentColor' }, base), sv('path', { d: 'M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8zM18.5 15l.8 2.2 2.2.8-2.2.8-.8 2.2-.8-2.2-2.2-.8 2.2-.8z' }));
    case 'mic': return sv('svg', stroke, sv('rect', { x: '9', y: '3', width: '6', height: '11', rx: '3' }), sv('path', { d: 'M5 11a7 7 0 0 0 14 0M12 18v3' }));
    case 'x': return sv('svg', stroke, sv('path', { d: 'M7 7l10 10M17 7L7 17' }));
    case 'play': return sv('svg', Object.assign({ fill: 'currentColor' }, base), sv('path', { d: 'M8 5v14l11-7z' }));
    case 'pause': return sv('svg', Object.assign({ fill: 'currentColor' }, base), sv('path', { d: 'M7 5h4v14H7zM13 5h4v14h-4z' }));
    case 'prev': return sv('svg', Object.assign({ fill: 'currentColor' }, base), sv('path', { d: 'M6 5h2v14H6zM19 5v14L9 12z' }));
    case 'next': return sv('svg', Object.assign({ fill: 'currentColor' }, base), sv('path', { d: 'M16 5h2v14h-2zM5 5v14l10-7z' }));
    case 'heart': return sv('svg', stroke, sv('path', { d: 'M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z' }));
    case 'heartOn': return sv('svg', Object.assign({ fill: 'currentColor' }, base), sv('path', { d: 'M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z' }));
    case 'ban': return sv('svg', stroke, sv('circle', { cx: '12', cy: '12', r: '8.5' }), sv('path', { d: 'M6 6l12 12' }));
    case 'mixseed': return sv('svg', stroke, sv('circle', { cx: '12', cy: '12', r: '2.5' }), sv('path', { d: 'M7.8 7.8a6 6 0 0 0 0 8.4M16.2 7.8a6 6 0 0 1 0 8.4M5 5a10 10 0 0 0 0 14M19 5a10 10 0 0 1 0 14' }));
    // 2.72.0 : l'avis sur une intervention (pouce levé), et les lignes du bilan (coche, alerte).
    case 'thumbUp': return sv('svg', stroke, sv('path', { d: 'M14 9V5a3 3 0 0 0-3-3l-4 9v11h11.3a2 2 0 0 0 2-1.7l1.4-9a2 2 0 0 0-2-2.3zM7 22H4a2 2 0 0 1-2-2v-7a2 2 0 0 1 2-2h3' }));
    case 'check': return sv('svg', stroke, sv('path', { d: 'M5 12l5 5L20 7' }));
    case 'minus': return sv('svg', stroke, sv('circle', { cx: '12', cy: '12', r: '9' }), sv('path', { d: 'M8 12h8' }));
    case 'warn': return sv('svg', stroke, sv('path', { d: 'M12 3l10 18H2z' }), sv('path', { d: 'M12 10v5M12 18v.5' }));
    case 'thumbDown': return sv('svg', stroke, sv('path', { d: 'M10 15v4a3 3 0 0 0 3 3l4-9V2H5.7a2 2 0 0 0-2 1.7l-1.4 9a2 2 0 0 0 2 2.3zM17 2h3a2 2 0 0 1 2 2v7a2 2 0 0 1-2 2h-3' }));
    case 'thumbDownOn': return sv('svg', Object.assign({ fill: 'currentColor' }, base), sv('path', { d: 'M10 15v4a3 3 0 0 0 3 3l4-9V2H5.7a2 2 0 0 0-2 1.7l-1.4 9a2 2 0 0 0 2 2.3zM18 2h2a2 2 0 0 1 2 2v7a2 2 0 0 1-2 2h-2z' }));
    case 'vol': return sv('svg', stroke, sv('path', { d: 'M4 9v6h4l5 4V5L8 9zM16 9a4 4 0 0 1 0 6M18.5 6.5a8 8 0 0 1 0 11' }));
    case 'mute': return sv('svg', stroke, sv('path', { d: 'M4 9v6h4l5 4V5L8 9zM16 9l5 6M21 9l-5 6' }));
    default: return sv('svg', base);
  }
}

// Dernier clic ou touche sur la page YouTube Music (hors panneau Mood DJ) : sert à savoir si
// un changement de titre vient de toi ou de YouTube Music.
let lastPageAction = 0;
const markPageAction = (e) => {
  try { if (host && e.composedPath && e.composedPath().includes(host)) return; } catch (err) { /* ignore */ }
  lastPageAction = Date.now();
};
document.addEventListener('pointerdown', markPageAction, true);
document.addEventListener('keydown', markPageAction, true);

// Thème du panneau (2.44) : « auto » suit l'ordinateur, sinon clair ou sombre. Posé sur la racine du panneau ; les
// palettes sont dans ui-style.js.
const themeSetting = () => (settings.theme === 'clair' || settings.theme === 'sombre' ? settings.theme : 'auto');
function applyTheme() {
  const root = rootEl && rootEl.querySelector('.root');
  if (root) root.dataset.theme = themeSetting();
}
function mountUi() {
  host = document.createElement('div');
  host.id = 'mooddj-host';
  host.setAttribute('data-version', VERSION);
  host.style.cssText = 'position:fixed;top:0;left:0;width:0;height:0;z-index:2147483000;';
  // Fermé : les scripts de la page YouTube Music ne peuvent pas lire le contenu du panneau.
  rootEl = host.attachShadow({ mode: 'closed' });
  const style = document.createElement('style');
  style.textContent = MDJ_CSS;
  rootEl.appendChild(style);
  const wrap = h('div', { class: 'root' });
  wrap.dataset.theme = themeSetting();
  rootEl.appendChild(wrap);
  launchEl = h('button', { class: 'launch', type: 'button', title: 'Mood DJ', 'aria-label': 'Ouvrir Mood DJ', onclick: togglePanel }, icon('casque', 32));
  panelEl = h('aside', { class: 'panel', 'aria-label': 'Mood DJ' });
  panelEl.hidden = !settings.panelOpen;
  toastEl = h('div', { class: 'toast', role: 'status' });
  toastEl.hidden = true;
  // 2.72.0 : la bulle d'avis, au-dessus de la barre de YouTube Music, après une intervention (panneau fermé).
  avisEl = h('div', { class: 'avisbubble', role: 'group', 'aria-label': 'Ton avis sur leur intervention' });
  avisEl.hidden = true;
  wrap.appendChild(launchEl);
  wrap.appendChild(panelEl);
  wrap.appendChild(toastEl);
  wrap.appendChild(avisEl);
  // Les raccourcis clavier de YouTube Music ne doivent pas réagir quand on tape dans le panneau.
  for (const type of ['keydown', 'keyup', 'keypress']) host.addEventListener(type, (e) => e.stopPropagation());
  // YouTube Music écoute le clavier tout en haut de la page (espace = lecture/pause, Maj+N…) et voit
  // les touches tapées dans le panneau comme venant de la page. On les arrête dès le départ, au
  // niveau de la fenêtre : la saisie continue normalement (l'action par défaut n'est pas annulée),
  // et Entrée/Échap sont renvoyées au champ lui-même, sans ressortir du panneau.
  const guardKeys = (e) => {
    const path = e.composedPath ? e.composedPath() : [];
    if (!host || !path.includes(host)) return;
    e.stopImmediatePropagation();
    if (e.type === 'keydown' && e.isTrusted && (e.key === 'Enter' || e.key === 'Escape')) {
      // Panneau fermé (shadow root « closed ») : le chemin vu d'ici s'arrête à l'hôte.
      const t = path[0] !== host ? path[0] : (rootEl && rootEl.activeElement);
      if (t && t.dispatchEvent && t !== host) {
        t.dispatchEvent(new KeyboardEvent('keydown', {
          key: e.key, code: e.code, shiftKey: e.shiftKey, ctrlKey: e.ctrlKey, altKey: e.altKey, metaKey: e.metaKey,
          bubbles: true, composed: false, cancelable: true
        }));
      }
    }
  };
  for (const type of ['keydown', 'keyup', 'keypress']) window.addEventListener(type, guardKeys, true);
  rootEl.addEventListener('focusout', () => {
    setTimeout(() => { if (pendingRender && !editingField()) { pendingRender = false; render(); } }, 50);
  });
  wireTips(rootEl);
  document.body.appendChild(host);
  setInterval(() => { if (!host.isConnected && document.body) document.body.appendChild(host); }, 2000);
  render();
}

// ------------------------------------------------------------------ infobulles (2.55)
// Les explications d'un réglage (classe « tiphint ») ne s'affichent plus sous lui : une petite icône « i » à côté de son
// titre les montre dans une bulle, au survol, au clavier (Tab) ou au clic (le clic la garde ouverte). Une seule bulle
// pour tout le panneau, placée pour ne pas sortir du panneau. Les informations du direct, les avertissements et les
// listes restent affichés. Une explication sans titre au-dessus d'elle reste affichée aussi.
const TIP_ANCHORS = 'h2, .label, label, .swtitle, .coltitle';
let tipEl = null;
let tipFor = null;
let tipPinned = false;
const isTipAnchor = (x) => !!(x && x.matches && x.matches(TIP_ANCHORS));
// Le titre d'une explication : en remontant ses voisins d'avant (un titre, une ligne « titre + valeur », la ligne
// d'un interrupteur), puis ceux de ses parents, sur trois niveaux au plus.
function tipAnchor(el, stop) {
  let node = el;
  for (let depth = 0; node && node !== stop && depth < 3; depth++) {
    for (let p = node.previousElementSibling; p; p = p.previousElementSibling) {
      if (p.classList && p.classList.contains('tiphint')) continue;
      if (isTipAnchor(p)) return p;
      // Un petit bloc « titre + champ » (section) juste au-dessus : son titre.
      if (p.classList && p.classList.contains('section') && isTipAnchor(p.firstElementChild)) return p.firstElementChild;
      if (p.classList && (p.classList.contains('row') || p.classList.contains('subhead'))) {
        const sw = p.querySelector('.swtitle');
        if (sw) return sw;
        if (isTipAnchor(p.firstElementChild)) return p.firstElementChild;
        if (p.classList.contains('subhead') && p.firstElementChild) return p.firstElementChild;
      }
    }
    node = node.parentElement;
  }
  return null;
}
function hintsToTips(root) {
  if (!root || !root.querySelectorAll) return 0;
  let n = 0;
  for (const el of Array.from(root.querySelectorAll('.tiphint'))) {
    const a = tipAnchor(el, root);
    if (!a) continue;
    let btn = Array.from(a.children || []).find((x) => x.classList && x.classList.contains('tipbtn'));
    if (!btn) {
      btn = h('button', { type: 'button', class: 'tipbtn', 'aria-label': 'Explication', 'aria-expanded': 'false' }, 'i');
      btn._hints = [];
      a.appendChild(btn);
    }
    btn._hints.push(el);
    el.remove();
    n++;
  }
  return n;
}
// Le texte est relu à chaque ouverture : une explication qui suit un curseur reste à jour.
const tipText = (btn) => ((btn && btn._hints) || []).map((e) => String(e.textContent || '').trim()).filter(Boolean).join('\n\n');
function showTip(btn, pin) {
  const text = tipText(btn);
  if (!text || !rootEl) return;
  if (!tipEl) {
    tipEl = h('div', { class: 'tipbubble', role: 'tooltip', id: 'mdj-tip' });
    tipEl.hidden = true;
    (rootEl.querySelector('.root') || rootEl).appendChild(tipEl);
  }
  if (tipFor && tipFor !== btn) { tipFor.removeAttribute('aria-describedby'); tipFor.setAttribute('aria-expanded', 'false'); }
  tipEl.textContent = text;
  // 2.59.0 : la page du guide qui parle de cet écran (la bulle se garde ouverte au clic, le lien se clique alors).
  const spot = guideSpotFor(btn.parentElement ? btn.parentElement.textContent : '');
  tipEl.appendChild(h('button', { type: 'button', class: 'tiplink', onclick: (e) => { e.stopPropagation(); openGuide(spot[0], spot[1]); } }, 'Voir dans le guide'));
  tipEl.hidden = false;
  tipFor = btn;
  tipPinned = !!pin;
  btn.setAttribute('aria-describedby', 'mdj-tip');
  btn.setAttribute('aria-expanded', 'true');
  placeTip(btn);
}
function placeTip(btn) {
  const r = btn.getBoundingClientRect();
  const pr = panelEl && !panelEl.hidden ? panelEl.getBoundingClientRect() : { left: 0, right: window.innerWidth, width: window.innerWidth };
  tipEl.style.maxWidth = Math.max(180, Math.min(300, pr.width - 24)) + 'px';
  const bw = tipEl.offsetWidth;
  const bh = tipEl.offsetHeight;
  const left = Math.max(pr.left + 8, Math.min(r.left + r.width / 2 - bw / 2, pr.right - bw - 8));
  let top = r.bottom + 8;
  if (top + bh > window.innerHeight - 8) top = Math.max(8, r.top - bh - 8);
  tipEl.style.left = Math.round(left) + 'px';
  tipEl.style.top = Math.round(top) + 'px';
}
function hideTip() {
  if (tipFor) { tipFor.removeAttribute('aria-describedby'); tipFor.setAttribute('aria-expanded', 'false'); }
  tipFor = null;
  tipPinned = false;
  if (tipEl) tipEl.hidden = true;
}
function wireTips(target) {
  const btnOf = (e) => (e.composedPath ? e.composedPath() : [e.target]).find((x) => x && x.classList && x.classList.contains('tipbtn')) || null;
  target.addEventListener('mouseover', (e) => { const b = btnOf(e); if (b && !tipPinned) showTip(b, false); });
  target.addEventListener('mouseout', (e) => { const b = btnOf(e); if (b && !tipPinned && tipFor === b) hideTip(); });
  target.addEventListener('focusin', (e) => { const b = btnOf(e); if (b && tipFor !== b) showTip(b, false); });
  target.addEventListener('focusout', (e) => { const b = btnOf(e); if (b && !tipPinned && tipFor === b) hideTip(); });
  // Le clic garde la bulle ouverte (et ne déclenche pas le réglage dont le titre porte l'icône) ; un clic ailleurs la ferme.
  target.addEventListener('click', (e) => {
    const b = btnOf(e);
    if (b) { e.preventDefault(); e.stopPropagation(); if (tipFor === b && tipPinned) hideTip(); else showTip(b, true); return; }
    if (tipFor) hideTip();
  }, true);
  target.addEventListener('keydown', (e) => { if (e.key === 'Escape' && tipFor) hideTip(); });
  target.addEventListener('scroll', () => { if (tipFor) hideTip(); }, true);
}

let miniDragging = false;
let dragTimer = null;
function setDragging(on, delay) {
  clearTimeout(dragTimer);
  if (on) {
    miniDragging = true;
    dragTimer = setTimeout(() => setDragging(false, 0), 2500);
    return;
  }
  dragTimer = setTimeout(() => {
    miniDragging = false;
    if (pendingRender && !editingField()) { pendingRender = false; render(); }
  }, delay || 0);
}
function editingField() {
  if (miniDragging) return true;
  const a = rootEl && rootEl.activeElement;
  return !!(a && (a.tagName === 'INPUT' && ['text', 'password', 'time', 'search'].includes(a.type)));
}

function togglePanel() {
  panelEl.hidden = !panelEl.hidden;
  settings.panelOpen = !panelEl.hidden;
  saveSettings();
  render();
}

function toggleFull() {
  settings.panelFull = !settings.panelFull;
  saveSettings();
  render();
}

// Pleine page : on mesure la zone de contenu de YouTube Music (sous le bandeau du haut, à droite
// du menu de gauche, au-dessus du lecteur) et on y cale le panneau. Le menu de gauche peut être
// réduit ou agrandi à tout moment : la mesure est refaite régulièrement.
function visibleRect(sel) {
  for (const el of document.querySelectorAll(sel)) {
    const r = el.getBoundingClientRect();
    if (r.width > 0 && r.height > 0 && r.right > 0 && getComputedStyle(el).visibility !== 'hidden') return r;
  }
  return null;
}
function contentBox() {
  const nav = visibleRect('ytmusic-nav-bar, #nav-bar-background');
  const bar = visibleRect('ytmusic-player-bar');
  let left = 0;
  for (const sel of ['#guide-wrapper', 'ytmusic-guide-renderer', '#mini-guide', '#mini-guide-renderer']) {
    const r = visibleRect(sel);
    if (r && r.left < 40 && r.right < innerWidth / 2) left = Math.max(left, r.right);
  }
  const top = nav ? Math.max(0, nav.bottom) : 64;
  const bottom = hideBar() ? 0 : bar && bar.top < innerHeight ? Math.max(0, innerHeight - bar.top) : 72;
  return { top: Math.round(top), left: Math.round(left), bottom: Math.round(bottom) };
}
// En pleine page, la barre de lecture de YouTube Music peut être masquée : le mini-lecteur de
// Mood DJ la remplace. Elle reste en place (juste invisible) pour que ses boutons marchent encore.
const hideBar = () => !!settings.panelFull && settings.hideYtBar !== false && panelEl && !panelEl.hidden;
// 2.61.0 : un seul lecteur à l'écran. Le mini-lecteur de Mood DJ n'est là que quand la barre de YouTube Music est
// masquée (pleine page) ; sinon, c'est elle le lecteur (panneau sur le côté, ou pleine page avec la barre gardée).
// 2.61.1 : la barre n'est plus masquée par défaut : le mini-lecteur ne revient que si on le choisit dans les réglages.
const miniShown = () => hideBar();

// 2.61.0 : « Terminer l'émission » dans la barre de YouTube Music, juste après ⏭, pendant une émission. C'est un bouton
// de Mood DJ posé dans la page : YouTube Music ne le connaît pas. S'il ne trouve pas sa place (barre changée par
// YouTube), le panneau garde le sien en secours (finishRow). barFinishOk : le bouton est en place dans la barre.
let barFinishEl = null;
let barFinishOk = false;
const finishInPlayer = () => miniShown() || barFinishOk;
function syncYtBar() {
  const st = finishState();
  if (!st || typeof document.querySelector !== 'function') {
    if (barFinishEl) barFinishEl.style.display = 'none';
    barFinishOk = false;
    return;
  }
  if (!barFinishEl || !barFinishEl.isConnected) {
    const next = document.querySelector('ytmusic-player-bar .next-button');
    if (!next || !next.parentNode) { barFinishOk = false; return; }
    if (!barFinishEl) barFinishEl = barFinishButton();
    // Un drapeau laissé par une version d'avant (extension rechargée sans recharger la page) : retiré.
    const old = document.getElementById('mooddj-finish');
    if (old && old !== barFinishEl) old.remove();
    next.after(barFinishEl);
    dlog('interface', "« Terminer l'émission » posé dans la barre de YouTube Music");
  }
  // L'état et la langue : une langue changée dans les réglages refait le titre du bouton.
  const key = st + (uiIsEnglish() ? '|en' : '|fr');
  if (barFinishEl.dataset.state !== key) {
    barFinishEl.dataset.state = key;
    const label = tr(finishTitle(st));
    barFinishEl.title = label;
    barFinishEl.setAttribute('aria-label', label);
    barFinishEl.setAttribute('aria-pressed', String(st === 'asked'));
    barFinishEl.replaceChildren(icon(st === 'asked' ? 'flagOn' : 'flag', 24));
  }
  barFinishEl.style.display = 'inline-flex';
  barFinishOk = true;
}
function barFinishButton() {
  const b = document.createElement('button');
  b.type = 'button';
  b.id = 'mooddj-finish';
  // Les couleurs de la barre de YouTube Music (toujours sombre) : blanc, un peu atténué, plein au survol.
  b.style.cssText = 'width:40px;height:40px;margin:0 4px;padding:0;border:none;border-radius:50%;background:transparent;' +
    'color:#fff;opacity:.8;display:inline-flex;align-items:center;justify-content:center;cursor:pointer;flex:none;';
  b.addEventListener('mouseenter', () => { b.style.opacity = '1'; b.style.background = 'rgba(255,255,255,.1)'; });
  b.addEventListener('mouseleave', () => { b.style.opacity = '.8'; b.style.background = 'transparent'; });
  b.addEventListener('click', (e) => { e.stopPropagation(); ctl.finish(); });
  return b;
}
// Un bouton de la barre de YouTube Music gardé par Mood DJ pendant l'émission (voir yt-bridge.js) : le message dit
// pourquoi il ne répond pas.
const BLOCKED_MSG = {
  prev: 'Pas de retour en arrière pendant une émission.',
  repeat: 'Lecture en boucle indisponible pendant une émission : elle reviendra à la fin.',
  shuffle: 'Lecture aléatoire indisponible pendant une émission : Mood DJ choisit chaque titre.'
};
function barBlocked(what) {
  if (BLOCKED_MSG[what]) toast(BLOCKED_MSG[what], null, 3500);
}
function setYtBarHidden(on) {
  if (on && !document.getElementById('mooddj-hidebar-style')) {
    const st = document.createElement('style');
    st.id = 'mooddj-hidebar-style';
    st.textContent = 'html.mooddj-hidebar ytmusic-player-bar, html.mooddj-hidebar #player-bar-background ' +
      '{ visibility: hidden !important; pointer-events: none !important; }';
    (document.head || document.documentElement).appendChild(st);
  }
  document.documentElement.classList.toggle('mooddj-hidebar', on);
}
// 2.61.2 : les menus et fenêtres de YouTube Music (« … », Ajouter à une playlist, ses messages) passent au-dessus de
// Mood DJ, en pleine page comme sur le côté. Avec la barre de YouTube Music de nouveau affichée en pleine page (2.61.1),
// son menu « … » s'ouvrait derrière le panneau : ces fenêtres ont un ordre d'empilement d'une centaine, le panneau 2100
// (et le maximum sur le côté). Le fond gris d'une fenêtre passe juste dessous.
function popupsAbove() {
  if (typeof document.getElementById !== 'function' || document.getElementById('mooddj-popups-style')) return;
  const st = document.createElement('style');
  st.id = 'mooddj-popups-style';
  st.textContent = 'tp-yt-iron-overlay-backdrop { z-index: 2147483100 !important; } ' +
    'tp-yt-iron-dropdown, tp-yt-paper-dialog, tp-yt-paper-toast { z-index: 2147483101 !important; }';
  (document.head || document.documentElement).appendChild(st);
}
// 2.62.0 : sur le côté, quand la page du lecteur de YouTube Music est ouverte, le panneau couvre sa colonne de droite
// (À suivre, Paroles, Contenus similaires) jusqu'au bord de la fenêtre, au lieu de se poser à côté (demande de Luc :
// pendant une émission, la file de YouTube Music ne sert à rien, c'est celle de Mood DJ qui compte). Rien si la colonne
// est introuvable ou trop étroite : le panneau garde sa place habituelle (380 px à droite).
const SIDE_MIN = 380;
function playerSideLeft() {
  if (typeof document.querySelectorAll !== 'function') return 0;
  const r = visibleRect('ytmusic-player-page #side-panel, ytmusic-player-page .side-panel');
  if (!r || r.width < 150 || r.height < 150 || r.top > innerHeight / 2 || r.bottom < innerHeight / 2) return 0;
  const left = Math.round(Math.min(r.left, innerWidth - SIDE_MIN));
  return left > 0 && innerWidth - left > SIDE_MIN + 10 ? left : 0;
}
let fullTimer = null;
let lastBox = '';
function placePanel() {
  if (!panelEl) return;
  const full = !!settings.panelFull && !panelEl.hidden;
  setYtBarHidden(hideBar());
  panelEl.classList.toggle('full', full);
  toastEl.classList.toggle('full', full);
  // Les menus de YouTube Music (trois points, ajout à une playlist…) doivent rester au-dessus (popupsAbove).
  popupsAbove();
  host.style.zIndex = full ? '2100' : '2147483000';
  if (!full) {
    const side = panelEl.hidden ? 0 : playerSideLeft();
    const key = side ? 'side:' + side : '';
    if (key !== lastBox) {
      lastBox = key;
      panelEl.style.top = panelEl.style.bottom = '';
      panelEl.style.left = side ? side + 'px' : '';
      panelEl.style.width = side ? 'auto' : '';
      // Le message en bas passe à gauche du panneau, quelle que soit sa largeur.
      toastEl.style.right = side ? (innerWidth - side + 20) + 'px' : '';
      if (side) dlog('interface', 'panneau posé sur la colonne de la page du lecteur', { gauche: side, largeur: innerWidth - side });
    }
    // La page du lecteur s'ouvre et se ferme sans prévenir : on regarde trois fois par seconde, panneau ouvert.
    if (panelEl.hidden) { if (fullTimer) { clearInterval(fullTimer); fullTimer = null; } }
    else if (!fullTimer) fullTimer = setInterval(placePanel, 300);
    return;
  }
  if (lastBox.startsWith('side:')) { panelEl.style.width = ''; toastEl.style.right = ''; }
  const b = contentBox();
  const key = b.top + ',' + b.left + ',' + b.bottom;
  if (key !== lastBox) {
    lastBox = key;
    panelEl.style.top = b.top + 'px';
    panelEl.style.left = b.left + 'px';
    panelEl.style.bottom = b.bottom + 'px';
  }
  if (!fullTimer) fullTimer = setInterval(placePanel, 300);
}
addEventListener('resize', () => placePanel());

function setTab(t) {
  tab = t;
  guide = null;
  render();
}

// Deux copies de Mood DJ dans Chrome (une ancienne version restée active, ou l'onglet pas
// rechargé après une mise à jour) : elles se disputeraient la lecture et les annonces.
let dupWarnedAt = 0;
function otherCopy() {
  if (!host) return null;
  const others = Array.from(document.querySelectorAll('#mooddj-host')).filter((x) => x !== host);
  return others.length ? (others[0].getAttribute('data-version') || 'ancienne') : null;
}
function checkDuplicate(force) {
  const v = otherCopy();
  if (!v || (!force && Date.now() - dupWarnedAt < 10 * 60000)) return !!v;
  dupWarnedAt = Date.now();
  const what = v === VERSION ? 'deux copies de la version ' + VERSION + ', chargées depuis deux dossiers'
    : v === 'ancienne' ? "une ancienne version et la " + VERSION : 'la version ' + v + ' et la ' + VERSION;
  dlog('session', 'deux copies de Mood DJ actives', { autre: v, celle_ci: VERSION });
  toast('Attention : deux Mood DJ tournent dans Chrome (' + what + '). Elles se disputent la lecture. ' +
    "Dans chrome://extensions, supprime ou désactive l'ancienne, puis recharge cet onglet.", null, 30000);
  return true;
}

// msg : un texte de l'interface (traduit à l'affichage), ou un texte déjà prêt (rawText) s'il contient un nom.
function toast(msg, action, ms) {
  dlog('message', isRaw(msg) ? msg.raw : String(msg));
  if (!toastEl) return;
  toastEl.replaceChildren(h('div', { class: 'grow' }, msg));
  // 2.70.0 : un ou plusieurs boutons (« Passer » et « Plus jamais … » après un « Je n'aime pas »).
  for (const a of (Array.isArray(action) ? action : [action]).filter(Boolean)) {
    toastEl.appendChild(h('button', { type: 'button', onclick: () => { toastEl.hidden = true; a.fn(); } }, a.label));
  }
  toastEl.classList.toggle('shift', !panelEl.hidden);
  toastEl.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { toastEl.hidden = true; }, ms || 6000);
}

function render() {
  if (!panelEl) return;
  launchEl.classList.toggle('on', !!(session && session.status === 'playing'));
  syncYtBar();
  launchEl.hidden = !panelEl.hidden;
  launchEl.setAttribute('aria-label', tr(panelEl.hidden ? 'Ouvrir Mood DJ' : 'Fermer Mood DJ'));
  toastEl.classList.toggle('shift', !panelEl.hidden);
  // 2.72.0 : panneau ouvert, la bulle d'avis s'efface (la carte « Dernière intervention » d'En direct prend le relais).
  if (avisEl && !panelEl.hidden && !avisEl.hidden) hideAvisBubble();
  placePanel();
  if (panelEl.hidden) { R = {}; return; }
  if (editingField()) { pendingRender = true; return; }
  const oldBody = panelEl.querySelector('.body');
  const keepScroll = oldBody && panelEl.dataset.tab === tab ? oldBody.scrollTop : 0;
  R = {};
  let content;
  // L'historique est une vue de « En cours » (2.47) : un ancien lien vers son onglet y mène.
  if (tab === 'historique') { tab = 'encours'; liveView = 'historique'; }
  // 2.59.0 : le guide prend la place des onglets ; l'accueil du premier lancement se pose par-dessus le panneau.
  if (!settings.welcomeSeen && welcomeStep < 0) welcomeStep = 0;
  if (guide) content = guideView();
  else if (tab === 'encours') content = liveView === 'historique' ? tabHistorique() : liveView === 'bilan' ? tabBilan() : tabEnCours();
  else if (tab === 'animateurs') content = tabAnimateurs();
  else if (tab === 'emission') content = tabEmission();
  else if (tab === 'reglages') content = tabReglages();
  else content = tabAmbiance();
  hideTip();
  // 2.72.0 : le bandeau « YouTube Music a changé », au-dessus des onglets.
  panelEl.replaceChildren(...[header(), guide || !ytBannerOn() ? null : ytBanner(), guide || !keyBannerOn() ? null : keyBanner(), guide ? null : tabsBar(), ...content, miniShown() ? miniPlayer() : null, welcomeStep >= 0 ? welcomeView() : null].filter(Boolean));
  hintsToTips(panelEl);
  panelEl.dataset.tab = guide ? 'guide-' + (guide.toc ? 'toc' : guide.ch + '-' + guide.pg) : tab;
  const nb = panelEl.querySelector('.body');
  if (nb && keepScroll) nb.scrollTop = keepScroll;
  updateLive();
}

function statusText() {
  const s = session;
  if (!s) return 'Prêt';
  return { preparing: 'Préparation…', playing: 'En cours', suspended: 'En pause', ending: 'Fin…', ended: 'Terminé' }[s.status] || '';
}

function header() {
  return h('div', { class: 'head' },
    h('div', { class: 'brand' }, h('div', { class: 'logo' }, icon('casque', 32)), 'Mood DJ'),
    h('div', { class: 'row' },
      h('span', { class: 'status' }, statusText()),
      // 2.59.0 : le guide illustré.
      h('button', {
        class: 'iconbtn' + (guide ? ' on' : ''), type: 'button', onclick: toggleGuide, title: guide ? 'Fermer le guide' : 'Guide de Mood DJ',
        'aria-label': guide ? 'Fermer le guide' : 'Ouvrir le guide de Mood DJ', 'aria-pressed': String(!!guide)
      }, icon('help', 20)),
      h('button', {
        class: 'iconbtn', type: 'button', onclick: toggleFull,
        title: settings.panelFull ? 'Revenir au panneau latéral' : 'Pleine page',
        'aria-label': settings.panelFull ? 'Revenir au panneau latéral' : 'Afficher Mood DJ en pleine page'
      }, icon(settings.panelFull ? 'shrink' : 'expand', 20)),
      h('button', { class: 'iconbtn', type: 'button', 'aria-label': 'Fermer le panneau', onclick: togglePanel }, icon('close', 20))));
}

function tabsBar() {
  // 2.44 : « Animateurs » sort des Réglages ; « Son » y entre (c'est une de leurs rubriques).
  // 2.47 : « Émission » sort des Réglages ; « Historique » se range dans « En cours ».
  const T = [['ambiance', 'Ambiance'], ['encours', 'En cours'], ['animateurs', 'Animateurs'], ['emission', 'Émission'], ['reglages', 'Réglages']];
  return h('nav', { class: 'tabs', 'aria-label': 'Onglets Mood DJ' },
    T.map(([id, label]) => h('button', {
      type: 'button', class: 'tab' + (tab === id ? ' on' : ''), 'aria-current': tab === id ? 'page' : null,
      // Revenir sur « En cours » pendant une émission montre le direct, pas l'historique laissé ouvert.
      onclick: () => { if (id === 'encours' && tab !== 'encours' && djActive()) liveView = 'direct'; setTab(id); }
    }, label)));
}

function section(title, content) {
  return h('div', { class: 'section' }, h('h2', { class: 'label' }, title), content);
}

// Pleine page : les rubriques se rangent en colonnes (qui se replient si la fenêtre est étroite).
const isFull = () => !!settings.panelFull;
function cols() {
  const list = Array.from(arguments).filter((c) => c && (!Array.isArray(c) || c.some(Boolean)));
  return h('div', { class: 'cols n' + list.length }, list.map((c) => h('div', { class: 'col' }, c)));
}
const colTitle = (t) => h('div', { class: 'coltitle' }, t);
const card = (...kids) => h('div', { class: 'card' }, kids);
// 2.71.0 : les clés d'abord (« IA et clés »).
let regTab = 'cles';
// Onglet « En cours » : l'émission en direct, ou les émissions passées.
let liveView = 'direct';
function liveNav() {
  // 2.72.0 : le bilan d'antenne, troisième vue.
  return seg([['direct', 'En direct'], ['historique', 'Historique'], ['bilan', 'Bilan']], liveView === 'historique' || liveView === 'bilan' ? liveView : 'direct', (id) => { liveView = id; panelEl.dataset.tab = ''; render(); }, 'En direct ou historique');
}

function chips(options, current, onPick) {
  return h('div', { class: 'chips' }, options.map((o) => h('button', {
    type: 'button', class: 'chip' + (o[0] === current ? ' on' : ''), 'aria-pressed': String(o[0] === current),
    onclick: () => onPick(o[0])
  }, o[1])));
}

// ------------------------------------------------ 2.71.0 : Essentiel ou Tout voir
// Revue de l'ergonomie (Luc, 13 décembre) : un nouvel utilisateur voit l'essentiel de chaque onglet, et le reste se
// replie dans des cartes (« Affiner », « Plus de réglages ») ; « Tout voir » montre tout, comme avant.
const essentiel = () => settings.uiLevel === 'essentiel';
// Les cartes repliées que l'auditeur a dépliées, le temps de la page.
const uiOpen = new Set();
// « + 11 autres » sous les styles et les moments.
const ambMore = { styles: false, moments: false };
// Onglet Animateurs en Essentiel : les fiches complètes des animateurs ouvertes par « Modifier ».
let hostEdit = false;
// « + Enregistrer la mienne » (ambiances prêtes à l'emploi, en Essentiel) : le nom à donner.
let ambSaveOpen = false;
function levelBar() {
  return h('div', { class: 'row levelbar' },
    h('span', { class: 'muted' }, 'Affichage'),
    seg([['essentiel', 'Essentiel'], ['tout', 'Tout voir']], essentiel() ? 'essentiel' : 'tout', (id) => {
      settings.uiLevel = id;
      saveSettings();
      dlog('ui', 'affichage', { choix: id });
      render();
    }, 'Affichage'));
}
// Une carte repliée : son titre, ce qu'elle contient, et son contenu quand elle est dépliée (kids : une fonction).
function foldCard(id, title, summary, kids) {
  const open = uiOpen.has(id);
  return h('div', { class: 'card foldcard' + (open ? ' open' : '') },
    h('button', {
      type: 'button', class: 'foldhead', 'aria-expanded': open ? 'true' : 'false',
      onclick: () => { if (open) uiOpen.delete(id); else uiOpen.add(id); render(); }
    },
    h('span', { class: 'foldtext' }, h('span', { class: 'foldtitle' }, title), h('span', { class: 'muted' }, summary)),
    h('span', { class: 'foldchev' }, icon('chevron', 20))),
    open ? h('div', { class: 'foldbody' }, typeof kids === 'function' ? kids() : kids) : null);
}
// Ce qui demande une clé ou les voix Gemini : une ligne neutre, avec un cadenas (avant la 2.71.0 : un texte orange,
// qui faisait croire à une panne). go : un bouton qui mène où l'activer.
function needKey(text, go) {
  return h('div', { class: 'needkey' }, h('span', { class: 'needicon' }, icon('lock', 14)), h('span', { class: 'muted' }, text),
    go ? h('button', { class: 'btn small', type: 'button', onclick: go.fn }, go.label) : null);
}
function goKeys() {
  regTab = 'cles';
  setTab('reglages');
}

// Époques : plusieurs décennies peuvent être allumées en même temps.
function eraChips() {
  const list = C.eraList(sel.era);
  const isOn = (id) => (id === 'all' ? !list.length : list.includes(id));
  return h('div', { class: 'chips' }, C.ERAS.map((o) => h('button', {
    type: 'button', class: 'chip' + (isOn(o[0]) ? ' on' : ''), 'aria-pressed': String(isOn(o[0])),
    onclick: () => { sel.era = C.toggleEra(sel.era, o[0]); selChanged(); }
  }, o[1])));
}

function seg(options, current, onPick, label) {
  return h('div', { class: 'seg', role: 'group', 'aria-label': label || null }, options.map((o) => h('button', {
    type: 'button', class: o[0] === current ? 'on' : '', 'aria-pressed': String(o[0] === current), onclick: () => onPick(o[0])
  }, o[1])));
}

function switchBtn(label, value, onChange) {
  const btn = h('button', { type: 'button', class: 'switch', 'aria-label': label, 'aria-pressed': String(!!value) },
    h('span', { class: 'tr' }, h('span', { class: 'kn' })));
  btn.addEventListener('click', () => {
    const v = btn.getAttribute('aria-pressed') !== 'true';
    btn.setAttribute('aria-pressed', String(v));
    onChange(v, btn);
  });
  return btn;
}

function switchRow(title, desc, value, onChange) {
  const sw = switchBtn(title, value, onChange);
  // 2.55 : la description passe dans l'infobulle du titre (row._desc reste modifiable : la bulle lit son texte).
  const descEl = desc ? h('span', { class: 'muted tiphint' }, desc) : null;
  const row = h('div', { class: 'row' }, h('div', { class: 'swtext' }, h('span', { class: 'swtitle' }, title), descEl), sw);
  row._switch = sw;
  row._desc = descEl;
  return row;
}

function pill(text) {
  return text ? h('span', { class: 'pill' }, text) : null;
}
// Pastille au texte déjà prêt (écrit dans la langue de l'interface, ou qui contient un nom propre) :
// posée telle quelle, sans passer par tr().
function pillRaw(text) {
  return text ? pill(rawText(text)) : null;
}

function energyBars(n) {
  return h('div', { class: 'ebars', role: 'img', 'aria-label': inLang('Énergie ' + n + ' sur 5', 'Energy ' + n + ' out of 5') },
    [6, 9, 12, 15, 18].map((px, i) => h('span', { class: i < n ? 'on' : '', style: { height: px + 'px' } })));
}

function curveCard(selx, sess) {
  const path = sv('path', { d: C.curvePath(selx, 340, 80), fill: 'none', style: 'stroke:' + (sess ? 'var(--line-2)' : 'var(--red)'), 'stroke-width': '3', 'stroke-linecap': 'round', 'vector-effect': 'non-scaling-stroke' });
  R.curvePath = path;
  const svgEl = sv('svg', { width: '100%', height: '80', viewBox: '0 0 340 80', preserveAspectRatio: 'none', role: 'img', 'aria-label': tr("Courbe d'énergie") },
    sv('line', { x1: '0', y1: '70', x2: '340', y2: '70', style: 'stroke:var(--line-2)', 'stroke-width': '1', 'vector-effect': 'non-scaling-stroke' }),
    sv('line', { x1: '0', y1: '40', x2: '340', y2: '40', style: 'stroke:var(--line)', 'stroke-width': '1', 'stroke-dasharray': '4 4', 'vector-effect': 'non-scaling-stroke' }),
    sv('line', { x1: '0', y1: '10', x2: '340', y2: '10', style: 'stroke:var(--line)', 'stroke-width': '1', 'stroke-dasharray': '4 4', 'vector-effect': 'non-scaling-stroke' }),
    path);
  // Repères de temps sous la courbe : petit trait au quart d'heure, moyen à la demi-heure, grand à l'heure.
  const total = curveMinutes(selx, sess);
  const tickLabels = h('div', { class: 'ticklabels', 'aria-hidden': 'true' });
  if (total > 0) {
    const xOf = (m) => 10 + (m / total) * 320;
    const every = total > 720 ? 60 : total > 360 ? 30 : 15;
    const labelEvery = total <= 60 ? 15 : total <= 180 ? 30 : total <= 480 ? 60 : 120;
    for (let m = every; m < total; m += every) {
      const big = m % 60 === 0;
      const mid = !big && m % 30 === 0;
      const len = big ? 9 : mid ? 6 : 3.5;
      svgEl.appendChild(sv('line', {
        x1: xOf(m).toFixed(1), y1: '70', x2: xOf(m).toFixed(1), y2: String(70 + len),
        style: 'stroke:' + (big ? 'var(--text-2)' : mid ? 'var(--text-3)' : 'var(--line-2)'), 'stroke-width': big ? '1.5' : '1', 'vector-effect': 'non-scaling-stroke'
      }));
      if (m % labelEvery === 0 && total - m >= labelEvery / 2) {
        tickLabels.appendChild(h('span', { style: { left: (xOf(m) / 340 * 100).toFixed(2) + '%' } }, C.fmtDuration(m)));
      }
    }
  }
  if (sess) {
    R.markerLine = sv('line', { x1: '10', y1: '6', x2: '10', y2: '74', style: 'stroke:var(--text)', 'stroke-width': '1.5', 'vector-effect': 'non-scaling-stroke' });
    svgEl.appendChild(R.markerLine);
  }
  R.curveLabel = h('span', { class: 'muted', style: { textAlign: 'right' } }, curveLabelText(selx));
  R.curveEnd = h('span', null, curveEndText(sess));
  // Dans l'onglet Ambiance, la courbe se modifie directement : on l'attrape où l'on veut et on la tire.
  const editor = sess ? null : curveEditor(svgEl);
  return h('div', { class: 'card' },
    h('div', { class: 'row' }, h('h2', { class: 'label white', style: { fontSize: '13px' } }, "Courbe d'énergie"), R.curveLabel),
    // 2.55 : le mode d'emploi de la courbe, dans l'infobulle de son titre.
    sess ? null : h('div', { class: 'muted tiphint' }, 'Attrape la courbe où tu veux et tire-la vers le haut ou le bas ; glisse de côté pour la redessiner.'),
    editor ? editor.wrap : svgEl,
    tickLabels.childNodes.length ? tickLabels : null,
    h('div', { class: 'scale' }, h('span', null, sess ? 'Joué' : 'Début'), R.curveEnd),
    sess ? null : h('div', { class: 'row' },
      h('span', { class: 'label' }, 'Pinceau'),
      seg(CURVE_BRUSHES.map((b) => [b[0], b[1]]), curveBrush()[0], (v) => { settings.curveBrush = v; saveSettings(); render(); },
        'Largeur de la zone de courbe déplacée')),
    sess || !C.hasCustomCurve(selx) ? null : h('div', { class: 'row' },
      h('span', { class: 'muted' }, 'Courbe personnalisée.'),
      C.hasCustomCurve(selx) ? h('button', {
        class: 'btn small', type: 'button',
        onclick: () => { sel.curve = null; selChanged(); toast('Courbe du moment « ' + momentName(sel.moment) + ' » rétablie.', null, 3000); }
      }, 'Courbe du moment') : null));
}

// Durée couverte par la courbe, en minutes : la sélection fixe, sinon un cycle.
function curveMinutes(selx, sess) {
  if (sess) return sess.mode === 'fixe' ? (sess.targetSec || 0) / 60 : sess.span || C.cycleMinutes(selx);
  if (selx.mode === 'fixe') return selx.duration === 'until' ? C.minutesUntil(selx.until) : Number(selx.duration) || 90;
  return C.cycleMinutes(selx);
}

function curveLabelText(selx) {
  const mo = C.momentById(selx.moment);
  return tr(mo.label) + inLang(' : ', ': ') + (C.hasCustomCurve(selx) ? inLang('courbe personnalisée', 'custom curve') : tr(mo.desc));
}

// Édition libre de la courbe : on l'attrape n'importe où sur le fil et on la tire. La zone autour
// suit en douceur (largeur réglée par le « pinceau ») ; en glissant de côté, on la redessine.
// La courbe est gardée sur 48 points, ce qui suffit pour un tracé fin sans à-coups.
const CURVE_RES = 48;
const CURVE_BRUSHES = [['fin', 'Fin', 0.035], ['moyen', 'Moyen', 0.07], ['large', 'Large', 0.14]];
const curveBrush = () => CURVE_BRUSHES.find((b) => b[0] === settings.curveBrush) || CURVE_BRUSHES[1];
function curveEditor(svgEl) {
  const wrap = h('div', { class: 'curvedit', title: 'Attrape la courbe et tire-la' }, svgEl);
  const dot = h('div', { class: 'cdot' });
  dot.hidden = true;
  wrap.appendChild(dot);
  let lastP = null;
  const posOf = (ev) => {
    const r = wrap.getBoundingClientRect();
    const px = (ev.clientX - r.left) / r.width * 340;
    const py = (ev.clientY - r.top) / r.height * 80;
    return { p: Math.max(0, Math.min(1, (px - 10) / 320)), e: Math.max(1, Math.min(5, 1 + (70 - py) / 15)) };
  };
  const showDot = (p) => {
    lastP = p;
    const e = C.targetEnergy(sel, p);
    dot.style.left = ((10 + p * 320) / 340 * 100).toFixed(2) + '%';
    dot.style.top = (70 - (e - 1) * 15).toFixed(1) + 'px';
    dot.hidden = false;
  };
  const ensure = () => {
    sel.curve = C.hasCustomCurve(sel) && sel.curve.length === CURVE_RES ? sel.curve.slice() : C.resampleCurve(C.curvePattern(sel), CURVE_RES);
  };
  // Rapproche la courbe du point visé, à plein au centre, de moins en moins sur les côtés.
  const pull = (p, e) => {
    const base = Number(sel.energy) || 3;
    const diff = e - C.targetEnergy(sel, p);
    const sig = curveBrush()[2];
    for (let i = 0; i < CURVE_RES; i++) {
      const d = i / (CURVE_RES - 1) - p;
      const w = Math.exp(-(d * d) / (2 * sig * sig));
      sel.curve[i] = Math.round(Math.max(1 - base, Math.min(5 - base, sel.curve[i] + diff * w)) * 100) / 100;
    }
    updateCurve();
    showDot(p);
  };
  wrap.addEventListener('pointermove', (ev) => { if (!wrap.classList.contains('drag')) showDot(posOf(ev).p); });
  wrap.addEventListener('pointerleave', () => { if (!wrap.classList.contains('drag')) { dot.hidden = true; lastP = null; } });
  wrap.addEventListener('pointerdown', (ev) => {
    ev.preventDefault();
    setDragging(true);
    wrap.setPointerCapture(ev.pointerId);
    wrap.classList.add('drag');
    ensure();
    const a = posOf(ev);
    pull(a.p, a.e);
    const move = (me) => { setDragging(true); const q = posOf(me); pull(q.p, q.e); };
    const up = () => {
      wrap.removeEventListener('pointermove', move);
      wrap.removeEventListener('pointerup', up);
      wrap.removeEventListener('pointercancel', up);
      wrap.classList.remove('drag');
      saveSel();
      updateSummary();
      liveUpdate();
      setDragging(false, 300);
      render();
    };
    wrap.addEventListener('pointermove', move);
    wrap.addEventListener('pointerup', up);
    wrap.addEventListener('pointercancel', up);
  });
  R.curveHandles = () => { if (lastP !== null && !dot.hidden) showDot(lastP); };
  return { wrap };
}

function curveEndText(s) {
  if (s) {
    if (s.mode === 'fixe') return 'Fin · ' + C.fmtDuration(s.targetSec / 60);
    return s.loop ? 'Cycle de ' + C.fmtDuration(s.span) : inLang('Sur ', 'Over ') + C.fmtDuration(s.span);
  }
  if (sel.mode === 'fixe') {
    return 'Fin · ' + (sel.duration === 'until' ? sel.until : C.fmtDuration(Number(sel.duration) || 90));
  }
  const mo = C.momentById(sel.moment);
  const m = C.cycleMinutes(sel);
  return mo.loop ? 'Cycle de ' + C.fmtDuration(m) : inLang('Sur ', 'Over ') + C.fmtDuration(m);
}

function cycleNote(selx) {
  const mo = C.momentById(selx.moment);
  const m = C.cycleMinutes(selx);
  const auto = !selx.cycle || selx.cycle === 'auto';
  const base = mo.loop
    ? "La courbe d'énergie se répète toutes les " + C.fmtDuration(m) + '.'
    : "La courbe d'énergie se déroule sur " + C.fmtDuration(m) + ', puis reste à ce niveau.';
  return base + (auto ? ' Durée choisie selon le moment (' + tr(mo.label).toLowerCase() + ').' : ' Court : ça varie vite. Long : changements plus progressifs.') +
    ' Durée indicative : le cycle suit les titres choisis et peut varier de quelques minutes.';
}

// Durée du cycle : une barre à faire glisser (de 10 min à 4 h, par pas plus fins pour les durées
// courtes), et un bouton « Auto » qui reprend la durée prévue pour le moment choisi.
const CYCLE_STEPS = [15, 30, 45, 60, 75, 90, 105, 120, 135, 150, 165, 180, 195, 210, 225, 240];
function cycleChips(selx, onPick) {
  const auto = !selx.cycle || selx.cycle === 'auto';
  const span = C.momentById(selx.moment).span;
  const cur = auto ? span : Number(selx.cycle) || span;
  const nearest = (m) => CYCLE_STEPS.reduce((bi, v, i) => (Math.abs(v - m) < Math.abs(CYCLE_STEPS[bi] - m) ? i : bi), 0);
  const val = h('span', { class: 'label white' }, auto ? 'Auto · ' + C.fmtDuration(span) : C.fmtDuration(cur));
  const range = h('input', {
    type: 'range', class: 'cyclebar' + (auto ? ' auto' : ''), min: '0', max: String(CYCLE_STEPS.length - 1), step: '1', value: String(nearest(cur)),
    'aria-label': 'Durée du cycle', 'aria-valuetext': C.fmtDuration(cur),
    oninput: (e) => {
      const m = CYCLE_STEPS[Number(e.target.value)];
      val.textContent = C.fmtDuration(m);
      e.target.classList.remove('auto');
      e.target.setAttribute('aria-valuetext', C.fmtDuration(m));
    },
    onchange: (e) => onPick(String(CYCLE_STEPS[Number(e.target.value)]))
  });
  return h('div', { class: 'section', style: { gap: '6px' } },
    h('div', { class: 'row' }, val,
      h('button', {
        type: 'button', class: 'chip' + (auto ? ' on' : ''), 'aria-pressed': String(auto),
        title: inLang('Durée prévue pour le moment « ' + C.momentById(selx.moment).label + ' »', 'Length planned for the moment “' + momentName(selx.moment) + '”'), onclick: () => onPick('auto')
      }, 'Auto (' + C.fmtDuration(span) + ')')),
    range,
    h('div', { class: 'scale' }, h('span', null, '15 min'), h('span', null, '4 h')));
}

function updateCurve() {
  if (R.curvePath) R.curvePath.setAttribute('d', C.curvePath(sel, 340, 80));
  if (R.curveLabel) R.curveLabel.textContent = tr(curveLabelText(sel));
  if (R.curveHandles) R.curveHandles();
}

function summaryText() {
  let source = sel.prompt.trim() ? (hasKey ? 'proposés par l’IA' : 'catalogue intégré (clé API manquante)') : 'catalogue intégré';
  if (sel.source === 'auto') source = !hasKey ? 'catalogue intégré (clé API manquante)' : autoConsigne(sel) ? 'programmés par les animateurs, selon ta consigne' : 'programmés par les animateurs';
  else if (promptUsed(sel)) { /* 2.55 : la description passe devant la source */ }
  else if (sel.source === 'likes') source = "tirés de tes J'aime" + (Number(sel.likesMix) ? ' + ' + sel.likesMix + inLang(' similaire' + (sel.likesMix === '1' ? '' : 's') + ' pour 1', ' similar for 1') : '');
  else if (sel.source === 'similar') source = 'artistes similaires (YouTube Music)';
  else if (sel.era === 'actuel') source = 'nouveautés YouTube Music';
  if (sel.source === 'discover') source += ', sans tes J\'aime';
  if (sel.mode === 'fixe') {
    const min = sel.duration === 'until' ? C.minutesUntil(sel.until) : (Number(sel.duration) || 90);
    const n = Math.max(1, Math.round(min / 4));
    const dl = sel.duration === 'until' ? "jusqu'à " + sel.until + ' (' + C.fmtDuration(min) + ')' : C.fmtDuration(min);
    return 'Environ ' + n + ' titres · ' + dl + ' · ' + source;
  }
  return 'En continu · titres ' + source;
}
function updateSummary() {
  if (R.summary) R.summary.textContent = tr(summaryText());
}
function energyText() {
  return sel.energy + ' · ' + tr(C.ENERGY_LABELS[sel.energy - 1]);
}

function selChanged() {
  saveSel();
  render();
  liveUpdate();
}

// ------------------------------------------------------ Mes ambiances
function saveAmbiance(name) {
  const n = String(name || '').trim().slice(0, 40) || plainLabelUi(sel).slice(0, 40);
  const i = savedAmb.findIndex((a) => a.name.toLowerCase() === n.toLowerCase());
  // 2.47 : l'ambiance retient la formule d'émission du moment (pas l'équipe).
  const entry = { name: n, sel: clone(ambSnap(sel)), at: Date.now(), formula: formulaId() };
  if (i >= 0) savedAmb[i] = entry;
  else {
    if (savedAmb.length >= 40) { toast('40 ambiances au plus : supprime-en une avant d’en ajouter.'); return; }
    savedAmb.push(entry);
  }
  store({ savedAmbiances: savedAmb });
  toast(rawText(i >= 0 ? inLang('Ambiance « ' + n + ' » mise à jour.', 'Vibe “' + n + '” updated.') : inLang('Ambiance « ' + n + ' » enregistrée.', 'Vibe “' + n + '” saved.')), null, 3000);
  render();
}
// La formule retenue avec une ambiance ou une émission passée : elle revient avec elle, et se défait d'un clic.
// Rend le message à afficher, ou null si rien n'a changé (pas de formule retenue, ou déjà à l'antenne).
// what : le début du message, déjà dans la langue de l'interface (il peut contenir le nom d'une ambiance). Le message
// rendu est un texte déjà prêt : toast() ne le repasse pas par la traduction par morceaux.
function recallFormula(id, what) {
  if (!id || id === formulaId()) return null;
  if (!formulaKnown(id)) return { text: rawText(what + tr(' Sa formule d’émission n’existe plus : la formule actuelle est gardée.')), action: null };
  const back = formulaId();
  switchFormula(id, true);
  return { text: rawText(what + ' ' + tr('Formule d’émission : ') + formulaShown(id) + '.'), action: { label: 'Garder ma formule', fn: () => { switchFormula(back, true); render(); toast(rawText(tr('Formule d’émission : ') + formulaShown(back))); } } };
}
function loadAmbiance(a) {
  sel = Object.assign(clone(sel), ambLoad(a.sel));
  const loaded = inLang('Ambiance « ' + a.name + ' » chargée.', 'Vibe “' + a.name + '” loaded.');
  const f = recallFormula(a.formula, loaded);
  selChanged();
  // Seul le choix des clips diffère de l'émission en cours : il s'applique tout de suite, comme au panneau.
  if (!pendingAmb(session)) applyClipsNow();
  if (f) toast(f.text, f.action, 12000);
  else toast(rawText(loaded), { label: 'Lancer', fn: () => startFromUi(false) }, 6000);
}
function deleteAmbiance(a) {
  savedAmb = savedAmb.filter((x) => x !== a);
  store({ savedAmbiances: savedAmb });
  toast(rawText(inLang('Ambiance « ' + a.name + ' » supprimée.', 'Vibe “' + a.name + '” deleted.')), {
    label: 'Annuler', fn: () => { savedAmb.push(a); store({ savedAmbiances: savedAmb }); render(); }
  }, 6000);
  render();
}
// 2.71.0 (maquette validée par Luc, 13 décembre) : des ambiances prêtes à l'emploi, en un clic (style, moment,
// énergie, humeur). En Essentiel, les ambiances enregistrées s'y ajoutent, et « + Enregistrer la mienne » en crée une.
const AMB_PRESETS = [
  { id: 'concentration', name: 'Concentration', sel: { style: 'lofi', moment: 'concentration', energy: 2, mood: null } },
  { id: 'matin', name: 'Matin tranquille', sel: { style: 'all', moment: 'matinee', energy: 2, mood: 'reconfortant' } },
  { id: 'nuit', name: 'Route de nuit', sel: { style: 'rock', moment: 'route', energy: 3, mood: 'planant' } },
  { id: 'soiree', name: 'Soirée entre amis', sel: { style: 'pop', moment: 'soiree', energy: 4, mood: 'joyeux' } },
  { id: 'fete', name: 'Fête', sel: { style: 'electro', moment: 'fete', energy: 5, mood: 'dansant' } }
];
const presetOn = (p) => sel.source !== 'auto' && !(sel.prompt && sel.prompt.trim()) && (!sel.sub || sel.sub === 'all') && (!sel.era || sel.era === 'all') &&
  Object.keys(p.sel).every((k) => JSON.stringify(sel[k] ?? null) === JSON.stringify(p.sel[k] ?? null));
function loadPreset(p) {
  sel = Object.assign(clone(sel), { sub: 'all', era: 'all', prompt: '', curve: null, seed: null, source: sel.source === 'auto' ? 'all' : sel.source }, clone(p.sel));
  dlog('ui', 'ambiance prête à l’emploi', { ambiance: p.id });
  selChanged();
  toast(rawText(inLang('Ambiance « ' + p.name + ' » choisie.', 'Vibe “' + tr(p.name) + '” picked.')), { label: 'Lancer', fn: () => startFromUi(false) }, 6000);
}
function presetSection(compact) {
  const chip = (label, on, fn) => h('button', { type: 'button', class: 'chip' + (on ? ' on' : ''), 'aria-pressed': String(on), onclick: fn }, label);
  let nameIn = null;
  if (compact && ambSaveOpen) {
    nameIn = h('input', {
      class: 'input', id: 'mdj-ambname', type: 'text', maxlength: '40', placeholder: rawText(inLang('Nom, ex. ', 'Name, e.g. ') + plainLabelUi(sel).slice(0, 30)),
      onkeydown: (e) => { if (e.key === 'Enter') { e.preventDefault(); const v = nameIn.value; ambSaveOpen = false; saveAmbiance(v); } }
    });
  }
  return h('div', { class: 'section' },
    h('h2', { class: 'label' }, 'Prêtes à l’emploi'),
    h('div', { class: 'chips' },
      AMB_PRESETS.map((p) => chip(p.name, presetOn(p), () => loadPreset(p))),
      compact ? savedAmb.map((a) => chip(rawText(a.name), sameAmb(a.sel, sel), () => loadAmbiance(a))) : null,
      compact ? h('button', { type: 'button', class: 'chip more', 'aria-expanded': ambSaveOpen ? 'true' : 'false', onclick: () => { ambSaveOpen = !ambSaveOpen; render(); } }, '+ Enregistrer la mienne') : null),
    nameIn ? h('div', { class: 'row' }, nameIn, h('button', { class: 'btn small', type: 'button', onclick: () => { ambSaveOpen = false; saveAmbiance(nameIn.value); } }, 'Enregistrer')) : null,
    h('div', { class: 'muted tiphint' }, compact ? 'Un clic règle le style, le moment, l’énergie et l’humeur. Tes ambiances enregistrées s’ajoutent à la liste ; « Tout voir » permet de les supprimer.'
      : 'Un clic règle le style, le moment, l’énergie et l’humeur.'));
}

function ambianceSection() {
  const nameIn = h('input', {
    class: 'input', id: 'mdj-ambname', type: 'text', maxlength: '40', placeholder: rawText(inLang('Nom, ex. ', 'Name, e.g. ') + plainLabelUi(sel).slice(0, 30)),
    onkeydown: (e) => { if (e.key === 'Enter') { e.preventDefault(); const v = nameIn.value; nameIn.blur(); saveAmbiance(v); } }
  });
  const current = savedAmb.find((a) => sameAmb(a.sel, sel));
  return h('div', { class: 'section' },
    h('h2', { class: 'label' }, 'Mes ambiances'),
    // Menu déroulant, classé par nom ; choisir une ambiance la charge aussitôt.
    savedAmb.length
      ? h('div', { class: 'row' },
        h('select', {
          class: 'select', id: 'mdj-ambpick', 'aria-label': 'Choisir une de mes ambiances',
          onchange: (e) => { const a = savedAmb[Number(e.target.value)]; if (a) loadAmbiance(a); }
        },
        current ? null : h('option', { value: '', selected: true, disabled: true }, 'Choisir une ambiance… (' + savedAmb.length + ')'),
        savedAmb.map((a, i) => [a, i]).sort((x, y) => x[0].name.localeCompare(y[0].name, 'fr'))
          .map(([a, i]) => h('option', { value: String(i), selected: a === current }, rawText(a.name + ' — ' + styleTextUi(a.sel) + ', ' + momentName(a.sel.moment).toLowerCase())))),
        current ? h('button', { class: 'iconbtn', type: 'button', 'aria-label': rawText(inLang('Supprimer ', 'Delete ') + current.name), title: rawText(inLang('Supprimer « ' + current.name + ' »', 'Delete “' + current.name + '”')), onclick: () => deleteAmbiance(current) }, icon('x', 18)) : null)
      : h('div', { class: 'muted' }, 'Règle une ambiance (style, moment, énergie…), donne-lui un nom et enregistre-la pour la retrouver d’un clic.'),
    h('div', { class: 'row' }, nameIn,
      h('button', { class: 'btn small', type: 'button', onclick: () => saveAmbiance(nameIn.value) }, 'Enregistrer')),
    savedAmb.length ? h('div', { class: 'muted' }, rawText((current ? inLang('Réglages actuels : « ' + current.name + ' ». ', 'Current settings: “' + current.name + '”. ') : '') +
      tr('Enregistrer sous un nom déjà pris met cette ambiance à jour.'))) : null,
    h('div', { class: 'muted tiphint' }, 'Une ambiance retient aussi la formule d’émission du moment : elle revient avec elle.'));
}

function startFromUi(saveOnly) {
  if (starting) return;
  starting = true;
  startSession(clone(sel), { saveOnly: !!saveOnly })
    .catch((e) => toast('Erreur : ' + e.message))
    .finally(() => { starting = false; render(); });
}

// ---------------------------------------------------- commandes de lecture
function nowPlaying() {
  const cur = session && session.current;
  if (cur && ps.videoId === cur.videoId) return { videoId: cur.videoId, title: cur.title, artist: cur.artist, duration: cur.duration };
  return { videoId: ps.videoId || '', title: ps.title || '', artist: ps.author || '', duration: 0 };
}

function djActive() {
  return !!(session && session.status === 'playing');
}

// Au rechargement de la page, YouTube Music relance tout seul le dernier titre. Mood DJ le met
// en pause tant que tu n'as rien lancé toi-même (une sélection, une ambiance, Lecture, un clic
// dans YouTube Music), pour ne pas se mélanger avec la préparation d'une émission.
const PAGE_LOADED_AT = Date.now();
let autoplayGuardOn = true;
let autoplayBlocked = 0;
function autoplayGuard() {
  if (!autoplayGuardOn) return;
  if (settings.blockAutoplay === false || session || starting || Date.now() - PAGE_LOADED_AT > 45000 || lastPageAction > PAGE_LOADED_AT) {
    autoplayGuardOn = false;
    return;
  }
  if (ps.ad || ps.paused || !ps.videoId) return;
  autoplayBlocked++;
  callSafe('pause');
  if (autoplayBlocked === 1) dlog('session', 'lecture automatique de YouTube Music mise en pause au chargement', { titre: ps.title || '' });
}

const ctl = {
  toggle: () => {
    autoplayGuardOn = false;
    // Pendant la préparation de l'intro, « Lecture » ne se bat plus avec elle : on saute l'intro
    // et le premier titre démarre tout de suite.
    if (session && session.inIntro && session.status === 'playing') {
      radioLog(session, "Lecture demandée pendant la préparation : l'intro est sautée.");
      return skip();
    }
    return callSafe(ps.paused ? 'resume' : 'pause');
  },
  next: () => (djActive() ? skip() : callSafe('ytNext')),
  prev: () => (djActive() ? onUserPrev() : callSafe('ytPrev')),
  finish: () => toggleFinish(),
  seek: (sec) => callSafe('seek', Math.max(0, Number(sec) || 0)),
  volume: (v) => callSafe('setVolume', v),
  like: () => toggleLike(),
  dislike: () => toggleDislike(),
  mix: () => mixFromTrack()
};

// « Mix de ce titre » : une nouvelle sélection en continu qui part de l'artiste du titre en cours
// et de ses artistes proches, avec le même style, sous-style et niveau d'énergie (le moment est gardé).
let mixing = false;
async function mixFromTrack() {
  const np = nowPlaying();
  if (!np.videoId || !np.artist) { toast('Aucun titre en cours pour lancer un mix.'); return; }
  if (mixing || starting) return;
  mixing = true;
  try {
    const cur = session && session.current && session.current.videoId === np.videoId ? session.current : null;
    let t = cur || trackFromItem({ v: np.videoId, t: np.title, a: np.artist });
    if (!t.tagged && !t.style && hasKey) {
      toast(rawText(inLang('L’IA écoute « ' + np.title + ' » pour trouver son style…', 'The AI is listening to “' + np.title + '” to find its style…')), null, 4000);
      await withTimeout(classify([t]), 9000).catch(() => null);
      t = trackFromItem({ v: np.videoId, t: np.title, a: np.artist });
    }
    const styleOk = t.style && C.STYLES.some((x) => x.id === t.style);
    const subOk = styleOk && t.sub && C.styleById(t.style).subs.some((x) => x[0] === t.sub);
    sel = Object.assign(clone(DEFAULT_SEL), {
      source: 'similar', mode: 'continu', moment: sel.moment, cycle: sel.cycle,
      style: styleOk ? t.style : 'all', sub: subOk ? t.style + '/' + t.sub : 'all',
      energy: Math.max(1, Math.min(5, Math.round(Number(t.energy) || Number(sel.energy) || 3))), fame: fameStep(sel.fame),
      seed: { artist: np.artist, title: np.title }
    });
    saveSel();
    dlog('session', 'mix de ce titre', { titre: np.title, artiste: np.artist, style: sel.style, sous: sel.sub, energie: sel.energy });
    // Le nom proposé pour l'ambiance : dans la langue de l'interface (une fois enregistré, il n'est plus traduit).
    const name = (tr('Dans l’esprit de ') + np.artist).slice(0, 40);
    toast(rawText(inLang('Mix dans l’esprit de ', 'Mix in the spirit of ') + np.artist + ' – ' + np.title + inLang(' : ', ': ') + styleTextUi(sel) + inLang(', énergie ', ', energy ') + sel.energy + '.'),
      { label: 'Enregistrer', fn: () => saveAmbiance(name) }, 10000);
    startFromUi(false);
  } finally {
    mixing = false;
  }
}

// « Je n'aime pas » : noté dans YouTube Music, le titre est passé et ne revient plus dans
// les sélections Mood DJ. Un second clic l'annule.
// 2.61.0 : le 👎 de la barre de YouTube Music fait la même chose pendant une émission (le pont garde le clic et
// l'envoie ici). Le message propose de mettre l'artiste en liste noire (« Plus jamais … »), à la place du bouton
// « Ne plus passer … » de l'ancienne carte « En lecture ».
const isDisliked = (np) => !!(np && np.videoId && learn.disliked && learn.disliked[C.keyOf(np.artist, np.title)]);
async function toggleDislike() {
  const np = nowPlaying();
  if (!np.videoId) return;
  const was = isDisliked(np);
  try {
    await call('rate', np.videoId, was ? 'remove' : 'dislike');
  } catch (e) {
    toast(e.message);
    return;
  }
  if (was) {
    forgetDislike(np);
    toast('« Je n\'aime pas » retiré : ce titre peut de nouveau passer.', null, 3500);
    return;
  }
  // 2.70.0 (choix de Luc) : le titre n'est plus coupé : il va jusqu'au bout, et le message propose « Passer ».
  noteDislike(np, false, true);
  updateLive();
}
function forgetDislike(np) {
  const key = C.keyOf(np.artist, np.title);
  if (!learn.disliked || !learn.disliked[key]) return;
  delete learn.disliked[key];
  dislikedCache = null;
  saveLearn();
  updateLive();
}
// Le titre rejoint la liste des « Je n'aime pas » (et quitte celle des J'aime), sort de la file, et le message propose
// la liste noire pour l'artiste. 2.70.0 : le titre en cours n'est plus passé ; skippable : le message propose aussi
// « Passer », tant que c'est lui qui joue.
function noteDislike(np, passed, skippable) {
  learn.disliked = learn.disliked || {};
  const key = C.keyOf(np.artist, np.title);
  learn.disliked[key] = (np.artist || '') + ' — ' + (np.title || '');
  dislikedCache = null;
  const keys = Object.keys(learn.disliked);
  if (keys.length > 3000) for (const k of keys.slice(0, keys.length - 3000)) delete learn.disliked[k];
  if (likedIds.has(np.videoId)) {
    likes.items = likes.items.filter((x) => x.v !== np.videoId);
    indexLikes();
    store({ likes });
  }
  saveLearn();
  dlog('lecture', "je n'aime pas", { titre: np.title, artiste: np.artist });
  const s = session;
  if (s) {
    s.failedKeys.add(key);
    // 2.70.0 : aussi le même titre sous un autre nom (C.looseKey).
    const loose = C.looseKey(np.artist, np.title);
    for (let i = s.queue.length - 1; i >= 0; i--) if (s.queue[i].key === key || C.looseKey(s.queue[i].artist, s.queue[i].title) === loose) s.queue.splice(i, 1);
    if (s.status === 'playing') ensureQueue();
  }
  const who = np.artist ? mainArtist(np.artist) : '';
  const acts = [];
  const vid = np.videoId;
  if (skippable && session && session.status === 'playing') acts.push({ label: tr('Passer'), fn: () => { if (nowPlaying().videoId === vid) ctl.next(); } });
  if (who) acts.push({ label: rawText(tr('Plus jamais ') + who), fn: () => banArtist(who) });
  toast(passed ? "Je n'aime pas : titre passé, il ne reviendra plus." : skippable && session && session.status === 'playing'
    ? "Je n'aime pas : le titre va jusqu'au bout, puis il ne reviendra plus." : "Je n'aime pas : ce titre ne reviendra plus dans Mood DJ.", acts, 10000);
}
// 2.61.0 : J'aime et Je n'aime pas donnés dans la barre de YouTube Music hors émission (ou 👍 pendant) : YouTube
// Music les enregistre lui-même ; Mood DJ met juste ses listes à jour (sans passer le titre).
function onYtRated(videoId, status) {
  const np = nowPlaying();
  if (!np.videoId || np.videoId !== videoId) return;
  if (status === 'DISLIKE') {
    if (!isDisliked(np)) noteDislike(np);
    return;
  }
  if (isDisliked(np)) forgetDislike(np);
  const liked = likedIds.has(videoId);
  if (status === 'LIKE' && !liked) likes.items.unshift({ v: videoId, t: np.title, a: np.artist, d: np.duration || ps.duration || 0, y: '' });
  else if (status === 'INDIFFERENT' && liked) likes.items = likes.items.filter((x) => x.v !== videoId);
  else return;
  if (!likes.at) likes.at = Date.now();
  indexLikes();
  store({ likes });
  dlog('lecture', status === 'LIKE' ? "j'aime (barre de YouTube Music)" : "j'aime retiré (barre de YouTube Music)", { titre: np.title, artiste: np.artist });
  updateLive();
}

// 2.61.0 : « Terminer l'émission », un seul bouton qui va et vient : dans le mini-lecteur, dans la barre de YouTube
// Music, dans la télécommande. '' : pas de bouton (pas d'émission en cours, ou la fin déjà en route d'elle-même).
function finishState() {
  const s = session;
  if (!s || s.status !== 'playing') return '';
  if (s.finishAsked) return 'asked';
  return s.finishing ? '' : 'ask';
}
function toggleFinish() {
  const st = finishState();
  if (st === 'asked') continueShow();
  else if (st === 'ask') finishShow();
  syncYtBar();
}
const finishTitle = (st) => (st === 'asked' ? 'Continuer l’émission' : 'Terminer l’émission');

let lastVolume = 80;
async function toggleLike() {
  const np = nowPlaying();
  if (!np.videoId) return;
  const liked = likedIds.has(np.videoId);
  try {
    await call('rate', np.videoId, liked ? 'remove' : 'like');
    if (liked) {
      likes.items = likes.items.filter((x) => x.v !== np.videoId);
      toast("Retiré de tes J'aime.", null, 2500);
    } else {
      likes.items.unshift({ v: np.videoId, t: np.title, a: np.artist, d: np.duration || ps.duration || 0, y: '' });
      toast("Ajouté à tes J'aime.", null, 2500);
    }
    if (!likes.at) likes.at = Date.now();
    indexLikes();
    store({ likes });
    updateLive();
  } catch (e) {
    toast(e.message);
  }
}

function miniPlayer() {
  const np = nowPlaying();
  const mini = h('div', { class: 'mini' });
  R.mini = { videoId: np.videoId, el: mini };
  if (!np.videoId) {
    mini.appendChild(h('div', { class: 'muted' }, 'Rien en lecture pour le moment.'));
    return mini;
  }
  R.mini.like = h('button', { class: 'iconbtn', type: 'button', 'aria-label': "J'aime", 'aria-pressed': String(likedIds.has(np.videoId)), onclick: ctl.like },
    icon(likedIds.has(np.videoId) ? 'heartOn' : 'heart', 20));
  R.mini.dislike = h('button', {
    class: 'iconbtn', type: 'button', 'aria-label': "Je n'aime pas", title: "Je n'aime pas : passe le titre, il ne reviendra plus",
    'aria-pressed': String(isDisliked(np)), onclick: ctl.dislike
  }, icon(isDisliked(np) ? 'thumbDownOn' : 'thumbDown', 20));
  mini.appendChild(h('div', { class: 'row' },
    h('div', { class: 'art small' }, h('img', { src: 'https://i.ytimg.com/vi/' + np.videoId + '/default.jpg', alt: '' })),
    h('div', { class: 'qtext' }, h('span', { class: 'qt' }, np.title ? trackTitle(np.title) : '—'), h('span', { class: 'qa' }, rawText(np.artist))),
    h('div', { class: 'rate' },
      h('button', {
        class: 'iconbtn', type: 'button', 'aria-label': 'Mix de ce titre',
        title: 'Mix de ce titre : une sélection dans le même esprit (artistes proches, même style et même énergie)', onclick: ctl.mix
      }, icon('mixseed', 20)),
      R.mini.dislike, R.mini.like)));

  R.mini.cur = h('span', { class: 'tm' }, C.fmtTime(ps.time));
  R.mini.rem = h('span', { class: 'tm' }, '');
  const bar = h('input', { type: 'range', class: 'seekbar', min: '0', max: String(Math.max(1, Math.round(ps.duration || np.duration || 1))), step: '1', value: String(Math.round(ps.time || 0)), 'aria-label': 'Position dans le titre' });
  bar.addEventListener('pointerdown', () => setDragging(true));
  bar.addEventListener('input', () => { setDragging(true); R.mini.cur.textContent = C.fmtTime(Number(bar.value)); });
  bar.addEventListener('change', () => {
    ctl.seek(Number(bar.value));
    setDragging(false, 600);
  });
  R.mini.bar = bar;
  mini.appendChild(h('div', { class: 'row seekrow' }, R.mini.cur, bar, R.mini.rem));

  R.mini.play = h('button', { class: 'playbtn', type: 'button', 'aria-label': ps.paused ? 'Lecture' : 'Pause', onclick: () => ctl.toggle().then(() => setTimeout(updateLive, 250)) },
    icon(ps.paused ? 'play' : 'pause', 24));
  const vol = h('input', { type: 'range', class: 'vol', min: '0', max: '100', step: '1', value: String(ps.muted ? 0 : (ps.volume ?? 100)), 'aria-label': 'Volume' });
  vol.addEventListener('pointerdown', () => setDragging(true));
  vol.addEventListener('input', () => { setDragging(true); ctl.volume(Number(vol.value)); });
  vol.addEventListener('change', () => { if (Number(vol.value) > 0) lastVolume = Number(vol.value); setDragging(false, 300); });
  R.mini.vol = vol;
  R.mini.mute = h('button', {
    class: 'iconbtn', type: 'button', 'aria-label': 'Couper le son',
    onclick: () => {
      const v = Number(vol.value);
      if (v > 0) { lastVolume = v; vol.value = '0'; ctl.volume(0); } else { vol.value = String(lastVolume || 80); ctl.volume(lastVolume || 80); }
    }
  }, icon(ps.muted || !ps.volume ? 'mute' : 'vol', 20));
  R.mini.prev = h('button', { class: 'iconbtn', type: 'button', 'aria-label': 'Titre précédent', onclick: ctl.prev }, icon('prev', 22));
  R.mini.finish = h('button', { class: 'iconbtn', type: 'button', onclick: ctl.finish });
  mini.appendChild(h('div', { class: 'ctrls' },
    h('div', { class: 'volbox' }, R.mini.mute, vol),
    h('div', { class: 'transport' }, R.mini.prev, R.mini.play,
      h('button', { class: 'iconbtn', type: 'button', 'aria-label': 'Titre suivant', onclick: ctl.next }, icon('next', 22)),
      R.mini.finish),
    h('span', null)));
  updateMini();
  return mini;
}

function updateMini() {
  const M = R.mini;
  if (!M || !M.el) return;
  const np = nowPlaying();
  if (np.videoId !== M.videoId) {
    if (!miniDragging && M.el.isConnected) M.el.replaceWith(miniPlayer());
    return;
  }
  if (!np.videoId) return;
  const d = ps.duration || np.duration || 0;
  if (!miniDragging) {
    M.bar.max = String(Math.max(1, Math.round(d || 1)));
    M.bar.value = String(Math.round(ps.time || 0));
    M.cur.textContent = C.fmtTime(ps.time);
    M.vol.value = String(ps.muted ? 0 : (ps.volume ?? 100));
  }
  M.rem.textContent = d ? '-' + C.fmtTime(Math.max(0, d - (ps.time || 0))) : '';
  const wantPlay = !!ps.paused;
  if (M.play.dataset.state !== String(wantPlay)) {
    M.play.dataset.state = String(wantPlay);
    M.play.replaceChildren(icon(wantPlay ? 'play' : 'pause', 24));
    M.play.setAttribute('aria-label', tr(wantPlay ? 'Lecture' : 'Pause'));
  }
  const liked = likedIds.has(np.videoId);
  if (M.like.getAttribute('aria-pressed') !== String(liked)) {
    M.like.setAttribute('aria-pressed', String(liked));
    M.like.replaceChildren(icon(liked ? 'heartOn' : 'heart', 20));
  }
  const disliked = isDisliked(np);
  if (M.dislike && M.dislike.getAttribute('aria-pressed') !== String(disliked)) {
    M.dislike.setAttribute('aria-pressed', String(disliked));
    M.dislike.replaceChildren(icon(disliked ? 'thumbDownOn' : 'thumbDown', 20));
  }
  // 2.61.0 : pendant une émission, pas de retour en arrière ; le drapeau termine l'émission ou la fait continuer.
  const onAir = !!(session && session.status === 'playing');
  if (M.prev && M.prev.dataset.off !== String(onAir)) {
    M.prev.dataset.off = String(onAir);
    M.prev.setAttribute('aria-disabled', String(onAir));
    M.prev.title = onAir ? tr('Indisponible pendant une émission') : '';
  }
  const fin = finishState();
  if (M.finish && M.finish.dataset.state !== fin) {
    M.finish.dataset.state = fin;
    M.finish.hidden = !fin;
    M.finish.setAttribute('aria-pressed', String(fin === 'asked'));
    M.finish.setAttribute('aria-label', tr(finishTitle(fin)));
    M.finish.title = tr(finishTitle(fin));
    M.finish.replaceChildren(icon(fin === 'asked' ? 'flagOn' : 'flag', 22));
  }
  const muted = ps.muted || !ps.volume;
  if (M.mute.dataset.muted !== String(muted)) {
    M.mute.dataset.muted = String(muted);
    M.mute.replaceChildren(icon(muted ? 'mute' : 'vol', 20));
  }
}

// Télécommande (fenêtre de l'icône de l'extension). label : l'ambiance, déjà dans la langue de l'interface
// (plainLabelUi). La télécommande l'affiche telle quelle, comme le titre et l'artiste : elle ne connaît ni les
// styles ajoutés ni ce que l'auditeur a écrit, et retraduire ce texte en changerait des morceaux au hasard.
function remoteState() {
  const np = nowPlaying();
  const s = session;
  return {
    videoId: np.videoId, title: np.title, artist: np.artist,
    time: ps.time || 0, duration: ps.duration || np.duration || 0, paused: !!ps.paused,
    volume: ps.muted ? 0 : (ps.volume ?? 100), liked: !!(np.videoId && likedIds.has(np.videoId)),
    ad: !!ps.ad,
    session: s && s.status !== 'ended' ? {
      status: s.status, label: plainLabelUi(s.sel), mode: s.mode, finish: finishState(),
      next: s.queue[0] ? s.queue[0].title + ' · ' + s.queue[0].artist : ''
    } : null
  };
}

async function handleRemote(msg) {
  const v = msg.value;
  switch (msg.cmd) {
    case 'toggle': await ctl.toggle(); break;
    case 'next': await ctl.next(); break;
    case 'prev': await ctl.prev(); break;
    case 'seek': await ctl.seek(v); break;
    case 'volume': await ctl.volume(v); break;
    case 'like': await ctl.like(); break;
    case 'finish': await ctl.finish(); break;
    case 'stop': if (session && session.status !== 'ended') await endSession('stop', 0); break;
    case 'mark': markProblem(); break;
    case 'panel':
      if (panelEl.hidden) togglePanel();
      break;
    default: break;
  }
  await sleep(msg.cmd === 'state' ? 0 : 250);
  return remoteState();
}

// ------------------------------------------------------ onglet Ambiance
function sourceNote() {
  if (sel.source === 'likes') {
    const n = likes.items.length;
    const st = likesLoading ? "Lecture de tes J'aime…" : n ? n + " titres J'aime chargés." : "Tes J'aime seront lus au lancement (compte connecté).";
    return "Tes titres J'aime, filtrés selon l'ambiance et rangés selon la courbe d'énergie. " + st +
      (hasKey ? '' : " Sans clé API, seuls ceux présents dans le catalogue sont classés par style.");
  }
  if (sel.source === 'similar') {
    const tagged = likes.items.filter((it) => trackFromItem(it).tagged).length;
    const likeNote = !likes.items.length ? " Les artistes de départ viennent d'abord de tes J'aime (lus au lancement), sinon du catalogue."
      : tagged ? " Les artistes de départ viennent d'abord de tes J'aime qui collent à l'ambiance (" + tagged + ' classés par style), puis du catalogue.'
        : hasKey ? " Tes J'aime ne sont pas encore classés par style : l’IA les classe au premier lancement, ils serviront de départ ensuite."
          : " Pour partir de tes J'aime, il faut les classer par style (clé Claude ou Gemini).";
    return "Mood DJ part de quelques artistes qui collent à l'ambiance, explore leurs « Vous aimerez peut-être aussi » sur YouTube Music et pioche dans leurs titres les plus écoutés." + likeNote + " La réserve s'agrandit toute seule pendant l'écoute, et chaque titre découvert rejoint ton catalogue personnel (" + learned.length + ' titres pour l\'instant).' +
      (hasKey ? ' L’IA estime leur style, leur énergie et leur époque.' : " Sans clé API, l'énergie des titres découverts reste approximative.");
  }
  if (sel.source === 'discover') {
    return "Aucun titre de tes J'aime ni de ton historique Mood DJ." + (hasKey
      ? ' L’IA va chercher des artistes et des morceaux moins évidents.'
      : ' Sans clé API, la découverte reste limitée au catalogue intégré.');
  }
  return "Catalogue intégré, ou l’IA si tu décris l'ambiance.";
}
