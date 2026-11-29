'use strict';
// 2.49 : les sous-formats de la radio automatique. Journal du 29/11 : une radio « Généraliste » sonnait comme une radio
// nostalgie (14 titres des années 60 sur 26, aucun des années 90 ni des années 2020). Chaque format a maintenant ses
// sous-formats (une époque, une langue, une couleur) ; celui d'office de « Généraliste » est « D’aujourd’hui ».
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { DIR, loadPanel, loadBackground, FAKE_DOM } = require('./helpers');

const J = (x) => JSON.parse(JSON.stringify(x));
const ACCENT = /[éèàçùâêîôûëïœ]/i;

test('chaque format a au moins trois sous-formats, le premier d’office ; noms, descriptions, consignes, traductions', () => {
  const p = loadPanel();
  const F = J(p.run('AUTO_FORMATS'));
  const styles = J(p.run('C.STYLES.map((s) => ({ id: s.id, subs: (s.subs || []).map((x) => x.id || x[0]) }))'));
  const eras = J(p.run('C.ERAS.map((e) => e[0])'));
  const known = (k) => p.run('I18N_EN[' + JSON.stringify(k) + '] !== undefined');
  for (const f of F) {
    assert.ok(f.subs.length >= 3, f.id);
    assert.equal(new Set(f.subs.map((u) => u.id)).size, f.subs.length, f.id);
    assert.equal(new Set(f.subs.map((u) => u.name)).size, f.subs.length, f.id);
    f.subs.forEach((u, i) => {
      const where = f.id + '/' + u.id;
      assert.ok(u.name.length >= 3, where);
      // « années 60 » dans un nom serait abîmé par la traduction des décennies.
      assert.doesNotMatch(u.name, /années/i, where);
      assert.ok(known(u.name), where + ' : nom sans traduction anglaise');
      if (u.id === 'tout') {
        assert.equal(i, 0, where + ' : « tout » ne peut être que celui d’office');
        assert.equal(u.brief, '', where);
      } else {
        assert.ok(u.desc.length > 15 && known(u.desc), where + ' : description sans traduction anglaise');
        assert.ok(u.brief.length > 20, where + ' : consigne');
      }
      // Le catalogue de secours : des époques, des sous-styles et un style qui existent, sans sortir du format.
      const cat = u.cat || {};
      if (cat.style) {
        assert.ok(styles.some((s) => s.id === cat.style), where + ' : style inconnu');
        assert.ok(f.style === 'all' || f.style.split(',').includes(cat.style), where + ' : style hors du format');
      }
      for (const e of cat.era ? cat.era.split(',') : []) assert.ok(eras.includes(e), where + ' : époque ' + e);
      for (const pair of cat.sub ? cat.sub.split(',') : []) {
        const [st, sb] = pair.split('/');
        const style = styles.find((s) => s.id === st);
        assert.ok(style && style.subs.includes(sb), where + ' : sous-style ' + pair);
        assert.ok((cat.style || f.style).split(',').includes(st), where + ' : sous-style hors du style');
      }
    });
  }
  // Généraliste : d'office, des titres récents ; « Toutes époques » garde le mélange d'avant.
  const g = F.find((f) => f.id === 'generaliste');
  assert.equal(g.subs[0].id, 'actuelle');
  assert.doesNotMatch(g.brief, /années 60|toutes époques/i, 'le format seul ne dit plus d’époque');
  assert.match(g.subs[0].brief, /depuis 2018/);
  assert.match(g.subs[0].brief, /rien d'avant 2010/);
  assert.match(g.subs.find((u) => u.id === 'toutes').brief, /des années 60 à aujourd'hui/);
});

test('autoSnap garde le sous-format s’il est celui du format, sinon prend celui d’office ; il oriente le catalogue de secours', () => {
  const p = loadPanel();
  const snap = (x) => { const s = J(p.run('autoSnap(' + JSON.stringify(x) + ')')); return [s.subformat, s.style, s.sub, s.era]; };
  assert.deepEqual(snap({ format: 'generaliste' }), [null, 'all', 'all', '2010,2020,actuel']);
  assert.deepEqual(snap({ format: 'generaliste', subformat: 'actuelle' }), [null, 'all', 'all', '2010,2020,actuel'], 'celui d’office est noté null');
  assert.deepEqual(snap({ format: 'generaliste', subformat: 'toutes' }), ['toutes', 'all', 'all', 'all']);
  assert.deepEqual(snap({ format: 'rock', subformat: 'toutes' }), [null, 'rock', 'all', 'all'], 'le sous-format d’un autre format');
  assert.deepEqual(snap({ format: 'urbain', subformat: 'fr' }), ['fr', 'rap', 'rap/fr', 'all']);
  assert.deepEqual(snap({ format: 'inde', subformat: 'rock' }), ['rock', 'rock', 'rock/inde', 'all']);
  assert.deepEqual(snap({ format: 'jazzsoul', subformat: 'neosoul' }), ['neosoul', 'soul', 'all', '90,2000,2010,2020,actuel']);
  // Sans IA, le catalogue de secours suit le sous-format : « D’aujourd’hui », rien d'avant 2010.
  const years = J(p.run("C.catalogLevels(CATALOG, autoSnap({ format: 'generaliste' }))[0].map((t) => t.year)"));
  assert.ok(years.length >= 20, years.length + ' titres');
  assert.ok(years.every((y) => y >= 2010), 'le plus ancien : ' + Math.min(...years));
  const sixties = J(p.run("C.catalogLevels(CATALOG, autoSnap({ format: 'classiques6080', subformat: '60' }))[0].map((t) => t.year)"));
  assert.ok(sixties.length && sixties.every((y) => y >= 1960 && y <= 1969));
});

const STUB = "toast = () => {}; render = () => {}; dlog = () => {}; store = () => {}; applySound = () => {};" +
  "settings.uiLang = 'fr'; hasKey = true; showHistory = []; learn = { skips: {}, banned: {}, recent: [], disliked: {} }; bannedCache = null;" +
  "var __asked = []; claude = async (action, payload) => { if (action !== 'autoblock') return {}; __asked.push(JSON.parse(JSON.stringify(payload))); return { thread: '', tracks: [] }; };" +
  "var __new = (extra) => { var s = newSession(autoSnap(Object.assign(clone(DEFAULT_SEL), { source: 'auto' }, extra || {})), {}); session = s; s.status = 'playing'; return s; };";

test('le sous-format est dit à l’IA de programmation et aux animateurs ; un sous-format « tout » n’ajoute rien', async () => {
  const p = loadPanel();
  p.run(STUB + "var g = __new({ format: 'generaliste' });");
  await p.run('fetchAutoBlock(g, 8)');
  const q = J(p.run('__asked[0]'));
  assert.equal(q.format, 'Généraliste');
  assert.equal(q.sub.name, 'D’aujourd’hui');
  assert.match(q.sub.brief, /depuis 2018/);
  // Les animateurs savent l'époque du format : une envie de virage ne part pas à l'opposé.
  assert.equal(J(p.run('autoPayload(g, null, false)')).format, 'Généraliste · D’aujourd’hui');
  p.run("var r = __new({ format: 'rock' });");
  await p.run('fetchAutoBlock(r, 8)');
  assert.equal(J(p.run('__asked[1]')).sub, null);
  assert.equal(J(p.run('autoPayload(r, null, false)')).format, 'Rock');
  p.run("var f = __new({ format: 'rock', subformat: 'fr' });");
  await p.run('fetchAutoBlock(f, 8)');
  assert.deepEqual(J(p.run('__asked[2]')).sub, { name: 'Rock français', brief: "uniquement du rock chanté en français, des années 70 à aujourd'hui" });
  assert.equal(J(p.run('autoPayload(f, null, false)')).format, 'Rock · Rock français');
  // La consigne du programmateur : le sous-format juste après le format, et il passe avant.
  const bg = loadBackground();
  const base = { format: 'Généraliste', brief: 'radio généraliste : de tout', liberty: 50, count: 10, last: [], exclude: [] };
  const txt = bg.run('buildAutoPrompt')(Object.assign({}, base, { sub: { name: 'D’aujourd’hui', brief: "la plupart sortis depuis 2018 ; rien d'avant 2010" } }));
  assert.match(txt, /FORMAT DE LA RADIO : « Généraliste »\. radio généraliste : de tout\nSOUS-FORMAT : « D’aujourd’hui » : la plupart sortis depuis 2018 ; rien d'avant 2010\. Le sous-format passe avant la description du format\./);
  assert.doesNotMatch(bg.run('buildAutoPrompt')(base), /SOUS-FORMAT/);
  assert.doesNotMatch(bg.run('buildAutoPrompt')(Object.assign({}, base, { sub: { name: 'Vide', brief: '' } })), /SOUS-FORMAT/);
});

test('le nom de la radio montre le sous-format quand ce n’est pas celui d’office, en français comme en anglais', () => {
  const p = loadPanel();
  const fr = (x) => p.run('autoLabel(' + JSON.stringify(x) + ')');
  const en = (x) => p.run('autoLabelEn(' + JSON.stringify(x) + ')');
  assert.equal(fr({ format: 'generaliste' }), 'Radio généraliste');
  assert.equal(en({ format: 'generaliste' }), 'General-interest radio');
  assert.equal(fr({ format: 'generaliste', subformat: 'toutes' }), 'Radio généraliste · Toutes époques');
  assert.equal(en({ format: 'generaliste', subformat: 'toutes' }), 'General-interest radio · All eras');
  assert.equal(fr({ format: 'classiques6080', subformat: '70' }), 'Radio classiques 60-80 · 1970-1979');
  assert.equal(en({ format: 'classiques6080', subformat: '70' }), '60s–80s classics radio · 1970–1979');
  assert.equal(p.run("plainLabel(autoSnap({ format: 'rock', subformat: 'fr', moment: 'route' }))"), 'Radio rock · Rock français · route');
  assert.equal(p.run("ambianceEn(autoSnap({ format: 'rock', subformat: 'fr', moment: 'route' }))"), 'Rock radio · French rock · road trip');
  // En anglais, plus un accent, quel que soit le sous-format.
  for (const f of J(p.run('AUTO_FORMATS'))) {
    for (const u of f.subs) {
      const t = en({ format: f.id, subformat: u.id });
      assert.ok(!ACCENT.test(t), f.id + '/' + u.id + ' → ' + t);
    }
  }
});

test('le sous-format part avec l’ambiance ; une ambiance d’avant la 2.49 prend celui d’office ; l’écran le propose sous le format', () => {
  const p = loadPanel();
  p.run(FAKE_DOM);
  p.run("settings.uiLang = 'fr'; hasKey = true; toast = () => {}; store = () => {}; savedAmb = [];" +
    "var __sec = (root, title) => __cls(root, 'section').find((el) => el.kids[0] && el.kids[0].tag === 'h2' && __own(el.kids[0]) === title);");
  assert.ok(J(p.run('AMB_FIELDS')).includes('subformat'));
  p.run("sel = autoSnap(Object.assign(clone(DEFAULT_SEL), { source: 'auto', format: 'generaliste', subformat: 'toutes' })); saveAmbiance('Ma radio');" +
    "sel = autoSnap(Object.assign(clone(DEFAULT_SEL), { source: 'auto', format: 'generaliste', subformat: 'depuis80' })); loadAmbiance(savedAmb[0]);");
  assert.equal(p.run('sel.subformat'), 'toutes');
  // Une ambiance enregistrée avant la 2.49 n'a pas de sous-format : celui d'office.
  p.run("loadAmbiance({ name: 'Ancienne', sel: { source: 'auto', format: 'generaliste', liberty: 50, moment: 'repas' } });");
  assert.equal(p.run('sel.subformat'), null);
  assert.equal(p.run('autoSub(sel).id'), 'actuelle');
  // Pendant l'émission, changer de sous-format passe par « Mettre à jour l'ambiance », comme changer de format.
  const lecture = fs.readFileSync(path.join(DIR, 'mdj-lecture.js'), 'utf8');
  assert.match(lecture.match(/const MUSIC_KEYS = \[[^\]]*\];/)[0], /'subformat'/);
  assert.match(lecture.match(/const AMB_KEYS = \[[^\]]*\];/)[0], /'subformat'/);
  // L'historique reprend une émission avec les valeurs d'office pour ce qui lui manque ; le journal note le sous-format.
  assert.match(fs.readFileSync(path.join(DIR, 'mdj-ui-onglets.js'), 'utf8'), /sel = Object\.assign\(clone\(sel\), clone\(ambSnap\(e\.sel\)\)\);/);
  assert.match(fs.readFileSync(path.join(DIR, 'mdj-moteur.js'), 'utf8'), /sous_format: snap\.source === 'auto' \? autoSub\(snap\)\.id : undefined/);
  // À l'écran : les sous-formats sous le format, celui d'office allumé.
  p.run("sel = autoSnap(Object.assign(clone(DEFAULT_SEL), { source: 'auto', format: 'generaliste' }));");
  assert.deepEqual(J(p.run("__chips(tabAmbiance(), 'Sous-format · Généraliste')")), ['D’aujourd’hui', 'Depuis 2000', 'Depuis 1980', 'Toutes époques']);
  assert.deepEqual(J(p.run("__cls(__sec(tabAmbiance(), 'Sous-format · Généraliste'), 'on').map(__own)")), ['D’aujourd’hui']);
  // Un clic : le sous-format change, et le catalogue de secours suit.
  p.run("selChanged = () => {}; __cls(__sec(tabAmbiance(), 'Sous-format · Généraliste'), 'chip').find((c) => __own(c) === 'Toutes époques').on.click();");
  assert.deepEqual([p.run('sel.subformat'), p.run('sel.era')], ['toutes', 'all']);
  // Un autre format repart de son sous-format d'office ; le même format garde le sien.
  p.run("__cls(__sec(tabAmbiance(), 'Format de la radio'), 'chip').find((c) => __own(c) === 'Généraliste').on.click();");
  assert.equal(p.run('sel.subformat'), 'toutes');
  p.run("__cls(__sec(tabAmbiance(), 'Format de la radio'), 'chip').find((c) => __own(c) === 'Rock').on.click();");
  assert.deepEqual([p.run('sel.format'), p.run('sel.subformat')], ['rock', null]);
  assert.deepEqual(J(p.run("__chips(tabAmbiance(), 'Sous-format · Rock')")), ['Tout le rock', 'Classic rock', 'Rock d’aujourd’hui', 'Rock français']);
  // En anglais : le titre et les puces traduits.
  p.run("settings.uiLang = 'en'; sel = autoSnap(Object.assign(clone(DEFAULT_SEL), { source: 'auto', format: 'generaliste' }));");
  assert.deepEqual(J(p.run("__chips(tabAmbiance(), 'Sub-format · General')")), ['Today', 'Since 2000', 'Since 1980', 'All eras']);
});
