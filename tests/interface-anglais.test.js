'use strict';
// Interface en anglais : un libellé d'un seul mot (moment, style, énergie) inséré dans une phrase n'est pas traduit
// par morceaux par tr(). Il est traduit avant d'y entrer, et les phrases composées (nombres, jours, noms insérés)
// sont écrites directement dans les deux langues. Le français, lui, ne change pas.
const test = require('node:test');
const assert = require('node:assert/strict');
const { loadPanel } = require('./helpers');

const ACCENT = /[éèàçùâêîôûëïœ]/i;
const plain = (x) => JSON.parse(JSON.stringify(x));
// Une ambiance : rock, moment « Route », et ce qu'on y change.
function panel(lang) {
  const p = loadPanel();
  // 2.55 : la description n'est reprise (libellés compris) qu'avec une clé d'IA.
  p.run("settings.uiLang = '" + lang + "'; hasKey = true; var __sel = (x) => Object.assign(clone(DEFAULT_SEL), { style: 'rock', sub: 'all', moment: 'route', prompt: '' }, x || {});");
  p.sel = (x) => '__sel(' + JSON.stringify(x || {}) + ')';
  return p;
}

test('ambiance affichée : en français comme avant, en anglais avec le moment et les styles traduits', () => {
  const fr = panel('fr');
  const en = panel('en');
  const cases = [
    [{}, 'Rock · route', 'Rock · road trip'],
    [{ style: 'rock,jazz,electro', moment: 'soiree' }, 'Rock, jazz et électro · soirée', 'Rock, Jazz and Electro · evening party'],
    [{ style: 'all', moment: 'balade' }, 'Tous styles · balade / marche', 'All styles · stroll / walk'],
    [{ style: 'rock', sub: 'soft,hard' }, 'Rock soft et hard · route', 'Rock (Soft, Hard) · road trip'],
    [{ style: 'rock,rap', sub: 'rock/soft,rap/fr' }, 'Rock (soft) et rap (français) · route', 'Rock (Soft) and Rap (French) · road trip'],
    [{ prompt: ' du rock pour rouler ' }, '« du rock pour rouler »', '“du rock pour rouler”'],
    [{ source: 'similar', seed: { artist: 'Téléphone', title: 'Un autre monde' } }, 'Dans l’esprit de Téléphone – Un autre monde', 'In the spirit of Téléphone – Un autre monde'],
    [{ source: 'auto' }, 'Radio généraliste · route', 'General-interest radio · road trip']
  ];
  for (const [x, f, e] of cases) {
    assert.equal(fr.run('selLabelUi(' + fr.sel(x) + ')'), f);
    // En français, c'est exactement le libellé d'avant (celui qui est enregistré et dit aux animateurs).
    assert.equal(fr.run('selLabelUi(' + fr.sel(x) + ') === selLabel(' + fr.sel(x) + ')'), true, f);
    assert.equal(en.run('selLabelUi(' + en.sel(x) + ')'), e);
  }
  // Tous les moments et tous les styles de base : plus un accent en anglais.
  for (const id of en.run('C.MOMENTS.map((m) => m.id)')) {
    const t = en.run('plainLabelUi(' + en.sel({ moment: id }) + ')');
    assert.ok(!ACCENT.test(t), id + ' → ' + t);
  }
  for (const id of en.run("C.BUILTIN_IDS.filter((x) => x !== 'all')")) {
    const t = en.run('styleTextUi(' + en.sel({ style: id }) + ')');
    assert.ok(t && !ACCENT.test(t), id + ' → ' + t);
  }
  // plainLabel() et selLabel() restent en français : ils servent aux animateurs et à ce qui est enregistré.
  assert.equal(en.run('selLabel(' + en.sel({}) + ')'), 'Rock · route');
});

test('courbe, cycle et énergie de l’onglet Ambiance', () => {
  const fr = panel('fr');
  const en = panel('en');
  assert.equal(fr.run('curveLabelText(' + fr.sel({}) + ')'), 'Route : roule avec des relances');
  assert.equal(en.run('curveLabelText(' + en.sel({}) + ')'), 'Road trip: rolls along with boosts');
  assert.equal(fr.run('curveLabelText(' + fr.sel({ curve: [0, 0.5, 1, 0.5, 0, -0.5, -1, 0] }) + ')'), 'Route : courbe personnalisée');
  assert.equal(en.run('curveLabelText(' + en.sel({ curve: [0, 0.5, 1, 0.5, 0, -0.5, -1, 0] }) + ')'), 'Road trip: custom curve');
  for (const id of en.run('C.MOMENTS.map((m) => m.id)')) {
    const t = en.run('tr(curveLabelText(' + en.sel({ moment: id }) + '))');
    assert.ok(!ACCENT.test(t), id + ' → ' + t);
    const note = en.run('tr(cycleNote(' + en.sel({ moment: id }) + '))');
    assert.ok(!ACCENT.test(note) && !/\bmoment \([^)]*[A-Z]/.test(note), id + ' → ' + note);
  }
  assert.match(fr.run('cycleNote(' + fr.sel({}) + ')'), /Durée choisie selon le moment \(route\)\./);
  assert.match(en.run('tr(cycleNote(' + en.sel({}) + '))'), /Length chosen based on the moment \(road trip\)\./);
  // « Sur 30 min » : un mot seul, que tr() ne traduisait pas.
  assert.equal(fr.run('sel = ' + fr.sel({ moment: 'reveil' }) + '; curveEndText(null)'), 'Sur 30 min');
  assert.equal(en.run('sel = ' + en.sel({ moment: 'reveil' }) + '; tr(curveEndText(null))'), 'Over 30 min');
  assert.equal(en.run('sel = ' + en.sel({ moment: 'route' }) + '; tr(curveEndText(null))'), 'Cycle of 1 h');
  assert.deepEqual(plain(fr.run('[1, 2, 3, 4, 5].map((n) => { sel = ' + fr.sel({}) + '; sel.energy = n; return energyText(); })')), ['1 · Très calme', '2 · Calme', '3 · Équilibré', '4 · Énergique', '5 · À fond']);
  assert.deepEqual(plain(en.run('[1, 2, 3, 4, 5].map((n) => { sel = ' + en.sel({}) + '; sel.energy = n; return tr(energyText()); })')), ['1 · Very calm', '2 · Calm', '3 · Balanced', '4 · Energetic', '5 · Full on']);
});

test('nombres, jours, voix et habillages dans les deux langues', () => {
  const fr = panel('fr');
  const en = panel('en');
  assert.deepEqual(plain(fr.run('[0, 1, 2].map(tracksText)')), ['0 titre', '1 titre', '2 titres']);
  assert.deepEqual(plain(en.run('[0, 1, 2].map(tracksText)')), ['0 tracks', '1 track', '2 tracks']);
  assert.equal(fr.run("[0, 1, 2, 3, 4, 5, 6].map(dayName).join(' ')"), 'dim. lun. mar. mer. jeu. ven. sam.');
  assert.equal(en.run("[0, 1, 2, 3, 4, 5, 6].map(dayName).join(' ')"), 'Sun Mon Tue Wed Thu Fri Sat');
  // Prochaine émission de la grille : « demain à 7 h 30 » / « tomorrow at 7:30 ». Les animateurs gardent le français.
  const at = "new Date(new Date().getFullYear(), new Date().getMonth(), new Date().getDate() + __d, 7, __m)";
  assert.equal(fr.run('var __d = 0, __m = 30; whenText(' + at + ', uiIsEnglish())'), "aujourd'hui à 7 h 30");
  assert.equal(en.run('var __d = 0, __m = 30; whenText(' + at + ', uiIsEnglish())'), 'today at 7:30');
  assert.equal(en.run('__d = 1; __m = 0; whenText(' + at + ', uiIsEnglish())'), 'tomorrow at 7:00');
  assert.equal(en.run('__d = 1; __m = 0; whenText(' + at + ')'), 'demain à 7 h');
  assert.match(en.run('__d = 3; whenText(' + at + ', true)'), /^(Sun|Mon|Tues|Wednes|Thurs|Fri|Satur)day at 7:00$/);
  assert.match(fr.run('var __d = 3, __m = 0; whenText(' + at + ', uiIsEnglish())'), /^(dimanche|lundi|mardi|mercredi|jeudi|vendredi|samedi) à 7 h$/);
  // Chaque voix Gemini et chaque habillage a son mot anglais.
  assert.equal(fr.run("geminiTrait('enjouée')"), 'enjouée');
  for (const t of en.run('GEMINI_VOICES.map((v) => v[2])')) {
    const e = en.run('geminiTrait(' + JSON.stringify(t) + ')');
    assert.ok(en.run('GEMINI_TRAITS_EN[' + JSON.stringify(t) + ']') === e && !ACCENT.test(e), t + ' → ' + e);
  }
  assert.equal(fr.run("kitName('electro') + ' | ' + kitName('celtique') + ' | ' + kitName('inconnu')"), 'électro | celtique | pop');
  for (const k of en.run('Object.keys(KIT_NAMES)')) {
    const e = en.run('kitName(' + JSON.stringify(k) + ')');
    assert.ok(e && !ACCENT.test(e) && !/nuit|celtique|orchestre|acoustique|latino/.test(e), k + ' → ' + e);
  }
});

test('texte déjà prêt : un nom n’est jamais repassé par la traduction par morceaux', () => {
  const p = panel('en');
  // Faux éléments : on regarde ce que h() et append() y déposent.
  p.run("document.createTextNode = (t) => ({ text: t }); document.createElement = (tag) => ({ tag, attrs: {}, kids: [], setAttribute(k, v) { this.attrs[k] = v; }, appendChild(n) { this.kids.push(n); return n; }, addEventListener() {} });");
  // Sans protection, « Invité : » est traduit et le « et » du nom avec lui.
  assert.equal(p.run("h('span', null, 'Invité : Jean et Marie').kids[0].text"), 'Guest: Jean and Marie');
  assert.equal(p.run("h('span', null, rawText('Guest: Jean et Marie')).kids[0].text"), 'Guest: Jean et Marie');
  assert.equal(p.run("h('button', { 'aria-label': rawText('Remove Sur la route – Jean et Marie'), title: 'Supprimer' }).attrs['aria-label']"), 'Remove Sur la route – Jean et Marie');
  assert.equal(p.run("h('button', { title: 'Supprimer' }).attrs.title"), 'Delete');
  assert.equal(p.run("pill(rawText('Fête')).kids[0].text"), 'Fête');
  assert.equal(p.run("pillRaw('Fête').kids[0].text"), 'Fête');
  assert.equal(p.run("pillRaw('')"), null);
  assert.equal(p.run("isRaw(rawText(null)) && rawText(null).raw === '' && !isRaw('x') && !isRaw(null) && !isRaw({})"), true);
  // Un guillemet français resté seul prend la forme du dictionnaire, au lieu de « “ Nom » ».
  assert.equal(p.run("tr('Supprimer « Zzq »')"), 'Delete “ Zzq ”');
  assert.equal(p.run("tr('Réglages actuels : « Zzq ». Enregistrer sous un nom déjà pris met cette ambiance à jour.')"), 'Current settings: “ Zzq ”. Saving under a name already used updates that vibe.');
  // Un titre affiché seul n'est pas touché.
  assert.equal(p.run("tr('« Zzq »')"), '« Zzq »');
});

test('titre d’une émission passée et réglage du son', () => {
  const fr = panel('fr');
  const en = panel('en');
  // Enregistré en français ; en anglais, refait d'après l'ambiance de l'émission.
  assert.equal(fr.run("showTitleText({ label: 'Rock · route', sel: " + fr.sel({}) + ' })'), 'Rock · route');
  assert.equal(en.run("showTitleText({ label: 'Rock · route', sel: " + en.sel({}) + ' })'), 'Rock · road trip');
  assert.equal(en.run("showTitleText({ label: 'Tous styles · soirée', sel: " + en.sel({ style: 'all', moment: 'soiree' }) + ' })'), 'All styles · evening party');
  // Un style supprimé depuis, ou pas d'ambiance enregistrée : le titre enregistré est gardé.
  assert.equal(en.run("showTitleText({ label: 'Bossa · route', sel: " + en.sel({ style: 'c_disparu' }) + ' })'), 'Bossa · route');
  assert.equal(en.run("showTitleText({ label: 'Rock · route' })"), 'Rock · route');
  assert.equal(en.run("showTitleText({ styles: 'Rock' })"), 'Rock');
  assert.equal(en.run('showTitleText({})'), '');
  // « Réglage actuel : route et rock… » : le moment et le style entrent déjà traduits dans la phrase.
  assert.equal(fr.run('soundName(' + fr.sel({}) + ')'), '');
  assert.match(fr.run('C.describeAuto(' + fr.sel({}) + ', soundName(' + fr.sel({}) + '))'), /^Réglage actuel : route et rock, /);
  assert.match(en.run('tr(C.describeAuto(' + en.sel({}) + ', soundName(' + en.sel({}) + ')))'), /^Current setting: road trip and rock, /);
  assert.ok(!ACCENT.test(en.run('tr(C.describeAuto(' + en.sel({ style: 'electro,classique', moment: 'soiree' }) + ', soundName(' + en.sel({ style: 'electro,classique', moment: 'soiree' }) + ')))')));
});
