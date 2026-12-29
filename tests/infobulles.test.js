'use strict';
// 2.55 : les explications d'un réglage (classe « tiphint ») passent dans une infobulle : une petite icône « i » à côté
// du titre du réglage, une seule bulle pour tout le panneau. Les informations du direct, les avertissements et les
// listes restent affichés. Ces tests dessinent de vrais onglets dans un petit DOM qui connaît les voisins et les parents.
const test = require('node:test');
const assert = require('node:assert/strict');
const { loadPanel } = require('./helpers');

const J = (x) => JSON.parse(JSON.stringify(x));

// Un DOM minimal, mais avec ce dont les infobulles ont besoin : voisins, parents, sélecteurs simples (balise ou classe).
const RICH_DOM = `
(() => {
  class N {
    constructor(tag) { this.tag = tag; this.kids = []; this.attrs = {}; this.style = {}; this.dataset = {}; this.on = {}; this.parentNode = null; this.className = ''; this.hidden = false; }
    get classList() {
      const self = this;
      const list = () => self.className.split(/\\s+/).filter(Boolean);
      return { add(c) { if (!list().includes(c)) self.className = list().concat([c]).join(' '); }, remove(c) { self.className = list().filter((x) => x !== c).join(' '); },
        contains(c) { return list().includes(c); }, toggle() {} };
    }
    setAttribute(k, v) { this.attrs[k] = String(v); } getAttribute(k) { return k in this.attrs ? this.attrs[k] : null; } removeAttribute(k) { delete this.attrs[k]; }
    appendChild(n) { if (n.parentNode) n.remove(); n.parentNode = this; this.kids.push(n); return n; }
    remove() { if (this.parentNode) { const k = this.parentNode.kids; k.splice(k.indexOf(this), 1); this.parentNode = null; } }
    replaceChildren(...l) { this.kids = []; l.forEach((x) => this.appendChild(x)); }
    addEventListener(k, fn) { this.on[k] = fn; }
    get children() { return this.kids.filter((k) => k instanceof N); }
    get childNodes() { return this.kids; }
    get firstChild() { return this.kids[0] || null; }
    get lastChild() { return this.kids[this.kids.length - 1] || null; }
    get parentElement() { return this.parentNode instanceof N ? this.parentNode : null; }
    get firstElementChild() { return this.children[0] || null; }
    get previousElementSibling() { if (!this.parentNode) return null; const c = this.parentNode.children; const i = c.indexOf(this); return i > 0 ? c[i - 1] : null; }
    get textContent() { return this.kids.map((k) => (k instanceof N ? k.textContent : k.text)).join(''); }
    set textContent(t) { this.kids = [{ text: String(t) }]; }
    matches(sel) { return sel.split(',').some((s) => { s = s.trim(); return s[0] === '.' ? this.classList.contains(s.slice(1)) : this.tag === s; }); }
    querySelectorAll(sel) { const out = []; const walk = (n) => { for (const c of n.children) { if (c.matches(sel)) out.push(c); walk(c); } }; walk(this); return out; }
    querySelector(sel) { return this.querySelectorAll(sel)[0] || null; }
  }
  document.createElement = (tag) => new N(tag);
  document.createElementNS = (ns, tag) => new N(tag);
  document.createTextNode = (t) => ({ text: String(t) });
  globalThis.__N = N;
})();
var __draw = (content) => { const box = document.createElement('div'); for (const c of [].concat(content)) if (c) box.appendChild(c); return box; };
var __tips = (box) => box.querySelectorAll('.tipbtn').map((b) => ({ title: b.parentNode.textContent.replace(/i$/, '').trim(), text: tipText(b) }));
`;

function panel(lang) {
  const p = loadPanel();
  p.run(RICH_DOM);
  p.run("settings.uiLang = '" + (lang || 'fr') + "'; render = () => {}; hasKey = true; hasClaude = true; hasGemini = true; settings.voiceEngine = 'gemini'; session = null;");
  return p;
}

test('onglet Ambiance : chaque explication rejoint le titre de son réglage, rien ne reste sous les boutons', () => {
  const p = panel();
  p.run("sel = Object.assign(clone(DEFAULT_SEL), { prompt: 'spécial ZZ Top', source: 'likes', likesMix: '2' }); var __box = __draw(tabAmbiance());");
  const before = p.run("__box.querySelectorAll('.tiphint').length");
  const moved = p.run('hintsToTips(__box)');
  assert.ok(moved >= 10 && moved === before, moved + ' / ' + before);
  assert.equal(p.run("__box.querySelectorAll('.tiphint').length"), 0);
  const tips = J(p.run('__tips(__box)'));
  const of = (title) => tips.find((t) => t.title === title);
  // Le mémo de la description (2.53) : dans l'infobulle de sa question (2.71.0 : « Qu’as-tu envie d’écouter ? »).
  assert.match(of('Qu’as-tu envie d’écouter ?').text, /^Envoyé à [^\n]+\n\nTa description a le dernier mot[^]*« Spécial ZZ Top et AC\/DC »[^]*Avec Découverte : leurs faces B/);
  assert.match(of('Source des titres').text, /Tes titres J'aime, filtrés selon l'ambiance/);
  assert.match(of('Mélanger avec des titres similaires').text, /Un titre de tes J'aime, puis deux titres/);
  // Le mode d'emploi de la courbe va sur son titre, pas sur le réglage du pinceau juste au-dessus.
  assert.match(of('Courbe d’énergie'.replace('’', "'")).text, /^Attrape la courbe/);
  assert.equal(of('Pinceau'), undefined);
  // Interrupteur : sa description passe dans l'infobulle de son titre.
  assert.equal(of('Radio automatique').text.split('\n\n')[0], 'Les animateurs font toute la programmation');
  // Ce qui reste affiché : la description qui passe devant « Mes J'aime ».
  const left = J(p.run("__box.querySelectorAll('.muted').map((e) => e.textContent)"));
  assert.ok(left.includes('Ta description passe devant « Mes J’aime ».'));
});

// 2.56 : la radio automatique et sa consigne : le mémo de la consigne va sur son titre.
test('radio automatique : le mémo de la consigne rejoint « Consigne pour la radio », la liberté garde le sien', () => {
  const p = panel();
  p.run("sel = autoSnap(Object.assign(clone(DEFAULT_SEL), { source: 'auto', format: 'rock', consigne: 'spécial ZZ Top' })); var __box = __draw(tabAmbiance());");
  const before = p.run("__box.querySelectorAll('.tiphint').length");
  assert.equal(p.run('hintsToTips(__box)'), before);
  const tips = J(p.run('__tips(__box)'));
  const of = (title) => tips.find((t) => t.title === title);
  assert.match(of('Consigne pour la radio').text, /^Ta consigne a le dernier mot[^]*\n\n« Spécial ZZ Top et AC\/DC » : uniquement eux, et pas d’envie de virage\./);
  assert.match(of('Liberté des animateurs').text, /De temps en temps, une conversation/);
});

test('ce qui reste affiché : avertissements, informations, nombres de titres ; et une explication sans titre', () => {
  const p = panel();
  // Sans clé : la ligne sous la description reste visible (2.71.0 : neutre, avec un cadenas, plus en orange).
  p.run("hasKey = false; sel = clone(DEFAULT_SEL); var __box = __draw(tabAmbiance()); hintsToTips(__box);");
  assert.ok(J(p.run("__box.querySelectorAll('.needkey').map((e) => e.textContent)")).includes('Avec une clé Claude ou Gemini ; sinon, compose-la juste en dessous.'));
  assert.equal(p.run("__box.querySelectorAll('.warn').length"), 0);
  // Gérer les styles : le nombre de titres de chaque style reste affiché.
  p.run("hasKey = true; stylesView = { add: false }; var __st = __draw(tabAmbiance()); stylesView = null; hintsToTips(__st);");
  assert.ok(J(p.run("__st.querySelectorAll('.muted').map((e) => e.textContent)")).some((t) => / titres au catalogue$/.test(t)));
  // Une explication sans titre au-dessus d'elle : laissée telle quelle.
  p.run("var __lone = document.createElement('div'); var __x = h('div', { class: 'muted tiphint' }, 'Seule'); __lone.appendChild(__x);");
  assert.equal(p.run('hintsToTips(__lone)'), 0);
  assert.equal(p.run("__lone.querySelectorAll('.tiphint').length"), 1);
});

test('la bulle relit le texte à chaque ouverture (curseurs), et plusieurs explications partagent une icône', () => {
  const p = panel();
  p.run("var __b = document.createElement('div'); var __t = h('h2', { class: 'label' }, 'Titre'); var __e1 = h('div', { class: 'muted tiphint' }, 'Un');" +
    "var __e2 = h('div', { class: 'muted tiphint' }, 'Deux'); __b.appendChild(__t); __b.appendChild(h('div', { class: 'seg' })); __b.appendChild(__e1); __b.appendChild(__e2); hintsToTips(__b);");
  assert.equal(p.run("__b.querySelectorAll('.tipbtn').length"), 1);
  assert.equal(p.run("tipText(__t.lastChild)"), 'Un\n\nDeux');
  // Un curseur change son explication après coup : la bulle montre la nouvelle.
  p.run("__e1.textContent = 'Un, revu';");
  assert.equal(p.run("tipText(__t.lastChild)"), 'Un, revu\n\nDeux');
  // L'icône est un vrai bouton, annoncé et fermé au départ.
  assert.deepEqual(J(p.run("({ tag: __t.lastChild.tag, label: __t.lastChild.attrs['aria-label'], expanded: __t.lastChild.attrs['aria-expanded'] })")),
    { tag: 'button', label: 'Explication', expanded: 'false' });
});

test('les autres onglets : Animateurs, Émission et les quatre rubriques des Réglages, sans explication orpheline', () => {
  const p = panel();
  for (const [name, code] of [['Animateurs', 'tabAnimateurs()'], ['Émission', 'tabEmission()'],
    ['Son', "(regTab = 'son', tabReglages())"], ['Clés', "(regTab = 'cles', tabReglages())"], ['Lecture', "(regTab = 'lecture', tabReglages())"], ['Général', "(regTab = 'general', tabReglages())"]]) {
    p.run('var __o = __draw(' + code + '); var __n = hintsToTips(__o);');
    assert.equal(p.run("__o.querySelectorAll('.tiphint').length"), 0, name);
    assert.ok(p.run('__n') >= 3, name + ' : ' + p.run('__n'));
  }
  // La météo : sur le champ de sa ville (2.71.0 : carte « Toi », Réglages › Général), et plus sur l'habillage sonore.
  p.run("var __gen = __draw((regTab = 'general', tabReglages())); hintsToTips(__gen); var __em = __draw(tabEmission()); hintsToTips(__em);");
  assert.match(J(p.run('__tips(__gen)')).find((t) => /^Ville pour la météo/.test(t.title)).text, /Open-Meteo/);
  assert.doesNotMatch(J(p.run('__tips(__em)')).find((t) => t.title === 'Habillage sonore').text, /Open-Meteo/);
});

// 2.58 : « Au choix de l'IA » : son explication sur « Fréquence des interventions », celle de sa liberté sur son titre.
test('annonces au choix de l’IA : les explications rejoignent leur réglage', () => {
  const p = panel();
  p.run("settings.radioFreq = 'ia'; settings.iaFreedom = 'libre'; settings.claudeAnnounce = true; var __ia = __draw(tabEmission()); hintsToTips(__ia);");
  assert.equal(p.run("__ia.querySelectorAll('.tiphint').length"), 0);
  const tips = J(p.run('__tips(__ia)'));
  assert.match(tips.find((t) => t.title === 'Fréquence des interventions').text, /l’IA écrit le conducteur/);
  assert.match(tips.find((t) => t.title === 'Liberté de l’IA').text, /^Carte blanche : l’IA choisit le moment/);
});

test('en anglais : la bulle montre la traduction', () => {
  const p = panel('en');
  p.run("sel = Object.assign(clone(DEFAULT_SEL), { prompt: '' }); var __box = __draw(tabAmbiance()); hintsToTips(__box);");
  const tips = J(p.run('__tips(__box)'));
  assert.match(tips.find((t) => t.title === 'What do you feel like hearing?').text, /Your description has the final say/);
});

// 2.55.1 : en 2.55.0, la bulle s'ouvrait sous le panneau (niveau 10 contre 2 147 482 999) : invisible.
test('la bulle passe au-dessus du panneau, du bouton et des messages', () => {
  const css = require('fs').readFileSync(require('path').join(__dirname, '..', 'mood-dj', 'ui-style.js'), 'utf8');
  const levels = [...css.matchAll(/z-index:\s*(\d+)/g)].map((m) => Number(m[1]));
  const bubble = Number((css.match(/\.tipbubble \{[^}]*z-index:\s*(\d+)/) || [])[1]);
  assert.ok(bubble > 0);
  assert.equal(bubble, Math.max(...levels));
  assert.ok(bubble > Number((css.match(/flex-direction: column; z-index:\s*(\d+)/) || [])[1]), 'au-dessus du panneau');
});
