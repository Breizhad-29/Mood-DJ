'use strict';
// 2.59.0 : le guide illustré (bouton « ? » de l'en-tête) et l'accueil du premier lancement. Neuf chapitres, un par
// écran du panneau ; chaque page dessine l'écran avec de vrais éléments du panneau, numérotés, et sa légende.
const test = require('node:test');
const assert = require('node:assert/strict');
const { loadPanel, FAKE_DOM } = require('./helpers');

const J = (x) => JSON.parse(JSON.stringify(x));

function panel(lang) {
  const p = loadPanel();
  p.run(FAKE_DOM);
  p.run("settings.uiLang = '" + (lang || 'fr') + "'; hasKey = true; hasClaude = true; hasGemini = true; session = null;"
    + "panelEl = document.createElement('div'); rootEl = document.createElement('div');"
    + "launchEl = document.createElement('button'); toastEl = document.createElement('div');"
    + "placePanel = () => {}; updateLive = () => {}; editingField = () => false; hintsToTips = () => 0;");
  return p;
}
// Tout le texte d'un élément (et de ses enfants), tel qu'il s'affiche.
const TEXT = 'var __text = (x) => !x ? "" : x.text !== undefined ? x.text : Array.isArray(x) ? x.map(__text).join(" ") : (x.kids || []).map(__text).join(" ");';

test('neuf chapitres, dans l’ordre des écrans, chacun avec ses pages', () => {
  const p = panel();
  const ch = J(p.run('GUIDE.map((c) => [c.id, c.pages.length])'));
  assert.deepEqual(ch.map((c) => c[0]), ['debut', 'ambiance', 'energie', 'encours', 'animateurs', 'emission', 'son', 'auto', 'cles']);
  assert.ok(ch.every((c) => c[1] >= 1));
  assert.equal(ch.reduce((n, c) => n + c[1], 0), 20); // 2.71.0 : « Leur voix et leur ton »
});

test('chaque page dessine sa maquette, avec autant de repères numérotés que de lignes de légende', () => {
  const p = panel();
  const pages = J(p.run(`(() => {
    const out = [];
    GUIDE.forEach((c, ci) => c.pages.forEach((pg, gi) => {
      const vis = pg.vis();
      const marks = __cls(vis, 'gmark').map(__own).sort((x, y) => x - y); // l'ordre de lecture peut différer de l'ordre du dessin
      out.push({ id: c.id + gi, cls: vis.className, inert: 'inert' in vis.attrs, hidden: vis.attrs['aria-hidden'], marks, items: pg.items.length,
        both: pg.items.every((it) => it[0] && it[1]) && !!(pg.t[0] && pg.t[1] && pg.intro[0] && pg.intro[1]), tab: pg.go && pg.go.tab });
    }));
    return out;
  })()`));
  for (const pg of pages) {
    assert.equal(pg.cls, 'gvis', pg.id);
    assert.ok(pg.inert && pg.hidden === 'true', pg.id + ' : la maquette ne se clique pas et n’est pas lue deux fois');
    assert.deepEqual(pg.marks, Array.from({ length: pg.items }, (x, i) => String(i + 1)), pg.id);
    assert.ok(pg.both, pg.id + ' : français et anglais');
    assert.ok(['ambiance', 'encours', 'animateurs', 'emission', 'reglages'].includes(pg.tab), pg.id + ' : « Essayer » mène à un vrai onglet');
  }
});

test('la page affiche le fil, le titre, la maquette, la légende et les boutons', () => {
  const p = panel();
  p.run(TEXT + "guide = { ch: 1, pg: 1 }; var __v = guideView();");
  assert.equal(p.run("__own(__cls(__v, 'gcrumb')[0])"), '2. Ambiance · page 2 sur 2');
  assert.equal(p.run("__own(__cls(__v, 'gtitle')[0])"), 'Compose ton ambiance');
  assert.equal(p.run("__cls(__v, 'gvis').length"), 1);
  assert.equal(p.run("__tag(__v, 'li').length"), 4);
  assert.deepEqual(J(p.run("__cls(__v, 'gnav')[0].kids.map(__own)")), ['‹ Précédent', 'Suivant ›', 'Essayer']);
  // La dernière page du guide : « Sommaire » à la place de « Suivant ».
  p.run("guide = { ch: GUIDE.length - 1, pg: GUIDE[GUIDE.length - 1].pages.length - 1 }; __v = guideView();");
  assert.deepEqual(J(p.run("__cls(__v, 'gnav')[0].kids.map(__own)")), ['‹ Précédent', 'Sommaire', 'Essayer']);
});

test('Précédent et Suivant traversent les chapitres, et reviennent au sommaire aux deux bouts', () => {
  const p = panel();
  p.run("openGuide('debut', 2); guideGo(1);");
  assert.deepEqual(J(p.run('guide')), { ch: 1, pg: 0 });
  p.run('guideGo(-1);');
  assert.deepEqual(J(p.run('guide')), { ch: 0, pg: 2 });
  p.run("openGuide('debut', 0); guideGo(-1);");
  assert.deepEqual(J(p.run('guide')), { toc: true });
  p.run("openGuide('cles', 2); guideGo(1);");
  assert.deepEqual(J(p.run('guide')), { toc: true });
  // Un numéro de page trop grand reste dans le chapitre ; un chapitre inconnu ouvre le sommaire.
  p.run("openGuide('son', 9);");
  assert.deepEqual(J(p.run('guide')), { ch: 6, pg: 0 });
  p.run("openGuide('nulle-part');");
  assert.deepEqual(J(p.run('guide')), { toc: true });
});

test('le guide prend la place des onglets, et le bouton « ? » de l’en-tête l’ouvre et le ferme', () => {
  const p = panel();
  p.run('settings.welcomeSeen = true; render();');
  const helpBtn = "__walk(header(), (el) => el.attrs && /guide/i.test(el.attrs['aria-label'] || ''), [])[0]";
  assert.equal(p.run(helpBtn + ".attrs['aria-label']"), 'Ouvrir le guide de Mood DJ');
  p.run(helpBtn + '.on.click();');
  assert.equal(p.run('panelEl.dataset.tab'), 'guide-toc');
  assert.equal(p.run("__cls(panelEl, 'tabs').length"), 0, 'pas de barre d’onglets sous le guide');
  assert.equal(p.run("__cls(panelEl, 'gtoc')[0].kids.length"), 9);
  assert.equal(p.run(helpBtn + ".attrs['aria-label']"), 'Fermer le guide');
  assert.equal(p.run(helpBtn + ".className"), 'iconbtn on');
  // Un chapitre du sommaire, puis « ? » referme : retour à l'onglet d'avant.
  p.run("__cls(panelEl, 'gtoc')[0].kids[4].on.click();");
  assert.equal(p.run('panelEl.dataset.tab'), 'guide-4-0');
  p.run(helpBtn + '.on.click();');
  assert.equal(p.run('guide'), null);
  assert.equal(p.run('panelEl.dataset.tab'), 'ambiance');
});

test('« Essayer » ferme le guide sur le bon écran (onglet, sous-onglet des réglages, vue du direct)', () => {
  const p = panel();
  p.run("settings.welcomeSeen = true; openGuide('son', 0); __cls(panelEl, 'gnav')[0].kids[2].on.click();");
  assert.deepEqual(J(p.run('[guide, tab, regTab]')), [null, 'reglages', 'son']);
  p.run("openGuide('cles', 1); __cls(panelEl, 'gnav')[0].kids[2].on.click();");
  assert.deepEqual(J(p.run('[tab, regTab]')), ['reglages', 'lecture']);
  p.run("openGuide('encours', 1); __cls(panelEl, 'gnav')[0].kids[2].on.click();");
  assert.deepEqual(J(p.run('[tab, liveView]')), ['encours', 'direct']);
  p.run("openGuide('emission', 2); __cls(panelEl, 'gnav')[0].kids[2].on.click();");
  assert.equal(p.run('tab'), 'emission');
  // Changer d'onglet ferme aussi le guide.
  p.run("openGuide('auto', 0); setTab('animateurs');");
  assert.deepEqual(J(p.run('[guide, tab]')), [null, 'animateurs']);
});

test('l’accueil du premier lancement : quatre étapes, une seule fois', () => {
  const p = panel();
  p.run('settings.welcomeSeen = false; welcomeStep = -1; render();');
  assert.equal(p.run('welcomeStep'), 0);
  assert.equal(p.run("__cls(panelEl, 'welcome').length"), 1);
  assert.equal(p.run("__cls(panelEl, 'welcome')[0].attrs.role"), 'dialog');
  const btns = "__cls(__cls(panelEl, 'wcard')[0], 'btns')[0].kids.filter(Boolean)";
  assert.deepEqual(J(p.run(btns + '.map(__own)')), ['Passer', 'Suivant']);
  p.run(btns + '[1].on.click();');
  p.run(btns + '[1].on.click();');
  p.run(btns + '[1].on.click();');
  assert.equal(p.run('welcomeStep'), 3);
  // Avec une clé, pas de bouton « Ajouter une clé ».
  assert.deepEqual(J(p.run(btns + '.map(__own)')), ['Ouvrir le guide', 'C’est parti']);
  p.run(btns + '[1].on.click();');
  assert.equal(p.run('welcomeStep'), -1);
  assert.equal(p.run('settings.welcomeSeen'), true);
  assert.equal(p.run("__cls(panelEl, 'welcome').length"), 0);
  p.run('render();');
  assert.equal(p.run("__cls(panelEl, 'welcome').length"), 0, 'ne revient pas');
});

test('l’accueil sans clé propose d’en ajouter une, et « Ouvrir le guide » ouvre le sommaire', () => {
  const p = panel();
  p.run("hasKey = false; settings.welcomeSeen = false; welcomeStep = 3; render();");
  const btns = "__cls(__cls(panelEl, 'wcard')[0], 'btns')[0].kids.filter(Boolean)";
  assert.deepEqual(J(p.run(btns + '.map(__own)')), ['Ouvrir le guide', 'Ajouter une clé', 'C’est parti']);
  p.run(btns + '[1].on.click();');
  assert.deepEqual(J(p.run('[welcomeStep, settings.welcomeSeen, tab, regTab, guide]')), [-1, true, 'reglages', 'cles', null]);
  // « Revoir l'accueil » (Réglages › Général, ou le sommaire du guide) le remet, sans toucher au réglage.
  p.run("openGuide(); __cls(panelEl, 'gtoc')[0]; __walk(panelEl, (el) => __own(el) === 'Revoir l’accueil', [])[0].on.click();");
  assert.deepEqual(J(p.run('[welcomeStep, guide]')), [0, null]);
  p.run("welcomeStep = 3; render(); " + btns + '[0].on.click();');
  assert.deepEqual(J(p.run('guide')), { toc: true });
});

test('« Voir dans le guide » : chaque infobulle mène à la page qui parle de son réglage', () => {
  const p = panel();
  const spot = (t, a, r) => J(p.run(`tab = '${t}'; regTab = '${r || 'general'}'; guideSpotFor(${JSON.stringify(a)})`));
  assert.deepEqual(spot('ambiance', 'Décris ton ambiance i'), ['ambiance', 0]);
  assert.deepEqual(spot('ambiance', 'Sous-style · Rock i'), ['ambiance', 1]);
  assert.deepEqual(spot('ambiance', 'Courbe d’énergie i'), ['energie', 0]);
  assert.deepEqual(spot('ambiance', 'Durée du cycle i'), ['energie', 1]);
  assert.deepEqual(spot('ambiance', 'Mode de lecture i'), ['energie', 1]);
  assert.deepEqual(spot('ambiance', 'Consigne pour la radio i'), ['auto', 0]);
  assert.deepEqual(spot('encours', 'Dédicace ou demande i'), ['encours', 1]);
  assert.deepEqual(spot('encours', 'Minuterie i'), ['encours', 0]);
  assert.deepEqual(spot('animateurs', 'Allusions à l’univers i'), ['animateurs', 2]);
  assert.deepEqual(spot('animateurs', 'Émotions des animateurs i'), ['animateurs', 1]);
  assert.deepEqual(spot('animateurs', 'Duo d’animateurs i'), ['animateurs', 0]);
  assert.deepEqual(spot('emission', 'Jingles i'), ['emission', 2]);
  assert.deepEqual(spot('emission', 'Anecdotes i'), ['emission', 1]);
  assert.deepEqual(spot('emission', 'Fréquence des interventions i'), ['emission', 0]);
  assert.deepEqual(spot('reglages', 'Tempo i', 'son'), ['son', 0]);
  assert.deepEqual(spot('reglages', 'Liste noire i', 'lecture'), ['cles', 1]);
  assert.deepEqual(spot('reglages', 'Plafond d’appels i', 'cles'), ['cles', 0]);
  assert.deepEqual(spot('reglages', 'Thème i', 'general'), ['cles', 2]);
  // Et chaque cible existe.
  assert.equal(p.run(`[['ambiance',0],['ambiance',1],['energie',0],['energie',1],['auto',0],['encours',0],['encours',1],['animateurs',0],['animateurs',1],['emission',0],['emission',1],['emission',2],['son',0],['cles',0],['cles',1],['cles',2]]
    .every(([id, pg]) => { const c = GUIDE.find((x) => x.id === id); return c && c.pages[pg]; })`), true);
});

test('la bulle d’une infobulle porte le lien vers le guide', () => {
  const p = panel();
  p.run("tab = 'emission'; rootEl.querySelector = () => null;"
    + "var __lbl = document.createElement('div'); __lbl.appendChild(document.createTextNode('Jingles'));"
    + "var __btn = document.createElement('button'); __btn._hints = [{ textContent: 'Explication.' }]; __lbl.appendChild(__btn); __btn.parentElement = __lbl;"
    + "__lbl.textContent; Object.defineProperty(__lbl, 'textContent', { get: () => 'Jingles i' });"
    + "panelEl.getBoundingClientRect = () => ({ left: 0, right: 400, width: 400 }); __btn.removeAttribute = () => {}; __btn.getBoundingClientRect = () => ({ left: 0, right: 10, width: 10, top: 0, bottom: 10 });"
    + "showTip(__btn, true);");
  const link = "__cls(tipEl, 'tiplink')[0]";
  assert.equal(p.run(link + ' && __own(' + link + ')'), 'Voir dans le guide');
  p.run(link + '.on.click({ stopPropagation() {} });');
  assert.deepEqual(J(p.run('guide')), { ch: 5, pg: 2 });
});

test('en anglais, le guide et l’accueil sont entièrement traduits', () => {
  const p = panel('en');
  p.run(TEXT);
  const fr = J(p.run(`(() => {
    const out = [];
    const look = (x) => { const t = __text(x); const m = t.match(/[^\\s]*[éèàùâêîôûçœ«»][^\\s]*/g); if (m) out.push(...m); };
    guide = { toc: true }; look(guideView());
    GUIDE.forEach((c, ci) => c.pages.forEach((pg, gi) => { guide = { ch: ci, pg: gi }; look(guideView()); }));
    hasKey = false; for (let w = 0; w < WELCOME.length; w++) { welcomeStep = w; look(welcomeView()); }
    return out;
  })()`));
  assert.deepEqual(fr, []);
  p.run('guide = { ch: 0, pg: 0 };');
  assert.equal(p.run("__own(__cls(guideView(), 'gcrumb')[0])"), '1. Getting started · page 1 of 3');
});
