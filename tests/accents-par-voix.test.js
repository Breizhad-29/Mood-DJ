'use strict';
// 2.77.7 : un accent par voix. Demande de Luc (25 décembre) : « ajouter une possibilité d'ajouter un type d'accent dans la
// sélection de la voix », maquette validée : un menu sous la voix de chaque animateur et de chaque personnage.
const test = require('node:test');
const assert = require('node:assert/strict');
const { loadPanel, loadBackground, FAKE_DOM } = require('./helpers');

const J = (x) => JSON.parse(JSON.stringify(x));
const BASE = "hasKey = true; hasGemini = true; hasGemini1 = true; store = () => {}; toast = () => {};" +
  "Object.assign(settings, { voiceEngine: 'gemini', duo: true, hostName: 'Alex', cohostName: 'Sam', uiLang: 'fr', uiLevel: 'tout' });";
const starts = (p, code, id) => assert.ok(p.run(code).startsWith(p.run("ACCENTS['" + id + "'][1]") + '; '), code + ' : ' + p.run(code));

test('la liste suit la langue de la radio, celui de départ en premier ; une langue sans choix n’a pas de menu', () => {
  const p = loadPanel();
  p.run(BASE);
  const list = (lang) => { p.run("settings.radioLang = '" + lang + "';"); return J(p.run('accentList().map((x) => ACCENTS[x][2] || x)')); };
  assert.deepEqual(list('fr'), ['France', 'Sud de la France', 'Québec', 'Belgique', 'Suisse']);
  assert.deepEqual(list('en'), ['États-Unis', 'Sud des États-Unis', 'Royaume-Uni', 'Écosse', 'Irlande', 'Australie']);
  assert.deepEqual(list('pt'), ['Brésil', 'Portugal']);
  for (const l of ['it', 'no', 'ja', 'hi']) assert.equal(list(l).length, 1, l);
  // Tout accent d'un menu a un nom, et l'arrière-plan sait le dire à l'IA.
  const bg = loadBackground();
  for (const [l] of J(p.run('RADIO_LANG_LIST'))) {
    p.run("settings.radioLang = '" + l + "';");
    const ids = J(p.run('accentList()'));
    if (ids.length > 1) for (const id of ids) { assert.ok(p.run("ACCENTS['" + id + "'][2]"), id); assert.ok(bg.run("RADIO_VARIETIES['" + id + "']"), id); }
  }
});

test('chaque voix a le sien : animateurs, personnages ; les spécialistes invités suivent les animateurs', () => {
  const p = loadPanel();
  p.run(BASE + "settings.radioLang = 'en'; settings.cohostAccent = 'en-GB';");
  starts(p, 'geminiVoices().styleA', 'en-US');
  starts(p, 'geminiVoices().styleB', 'en-GB');
  assert.match(p.run('geminiVoices().styleB'), /\bBritish\b/);
  const cast = (a) => "guestDirection({ voice: 'Gacrux', style: 'chaleureux' }, castView(castClean({ name: 'Lou', accent: '" + a + "' })), false)";
  starts(p, cast('en-IE'), 'en-IE');
  starts(p, cast(''), 'en-US');
  // Deux accents différents : l'invité garde celui de départ ; le même : il le prend.
  const guest = "guestDirection({ voice: 'Gacrux', style: 'erudit' }, null, false)";
  starts(p, guest, 'en-US');
  p.run("settings.hostAccent = 'en-GB';");
  starts(p, guest, 'en-GB');
  // Une autre langue : l'accent anglais attend ; de retour, il est là. Un identifiant inconnu ne compte pas.
  p.run("settings.radioLang = 'fr';");
  starts(p, 'geminiVoices().styleA', 'fr-FR');
  p.run("settings.radioLang = 'en';");
  starts(p, 'geminiVoices().styleA', 'en-GB');
  p.run("settings.hostAccent = 'en-XX';");
  starts(p, 'geminiVoices().styleA', 'en-US');
  assert.equal(p.run("'accent' in castClean({ name: 'Lou', accent: 'martien' })"), false);
  // Choisi dans le menu, il passe avant une direction de voix qui parle d'un accent.
  p.run("settings.hostAccent = 'en-IE'; settings.hostVoiceNote = 'a hint of a Welsh accent';");
  starts(p, 'geminiVoices().styleA', 'en-IE');
  // Voix de l'ordinateur : pas de choix d'accent.
  p.run("settings.voiceEngine = 'systeme';");
  assert.equal(p.run("accentOf('A')"), 'en-US');
});

test('gardé avec l’équipe, et suit l’animateur quand le duo est inversé', () => {
  const p = loadPanel();
  p.run(BASE + "render = () => {}; settings.hostAccent = 'fr-CA'; settings.cohostAccent = 'fr-BE'; swapHosts();");
  assert.deepEqual([p.run('settings.hostAccent'), p.run('settings.cohostAccent')], ['fr-BE', 'fr-CA']);
  assert.deepEqual([p.run('teamSnapshot().state.hostAccent'), p.run('teamSnapshot().state.cohostAccent')], ['fr-BE', 'fr-CA']);
});

test('les menus : sous la voix de chaque animateur et de chaque personnage, avec les voix Gemini', () => {
  const p = loadPanel();
  p.run(FAKE_DOM + BASE + "render = () => {}; var __k = castAdd().key; castSet(__k, { name: 'Lou', gender: 'femme' }); castOpen = __k;" +
    "var __sel = (id) => { var out = __walk(tabAnimateurs(), (el) => el.tag === 'select' && (el.attrs.id === id || el.id === id), []); return out[0] || null; };");
  const names = (id) => J(p.run("(() => { var s = __sel('" + id + "'); return s ? __walk(s, (el) => el.tag === 'option', []).map((o) => o.kids.map((k) => k.text).join('')) : null; })()"));
  const fr = ['France (au départ)', 'Sud de la France', 'Québec', 'Belgique', 'Suisse'];
  assert.deepEqual(names('mdj-accent'), fr);
  assert.deepEqual(names('mdj-accent-b'), fr);
  assert.deepEqual(names('mdj-cast-0-accent'), fr);
  p.run("__sel('mdj-accent-b').on.change({ target: { value: 'fr-CA' } }); __sel('mdj-cast-0-accent').on.change({ target: { value: 'fr-CH' } });");
  assert.equal(p.run('settings.cohostAccent'), 'fr-CA');
  assert.equal(p.run('teamCast()[0].accent'), 'fr-CH');
  p.run("settings.radioLang = 'it';");
  assert.equal(names('mdj-accent'), null, 'une langue à un seul accent : pas de menu');
  p.run("settings.radioLang = 'fr'; settings.voiceEngine = 'systeme';");
  assert.equal(names('mdj-accent'), null, 'voix de l’ordinateur : pas de menu');
});

test('les textes : à chacun les mots de son pays, sans caricature', async () => {
  const bg = loadBackground();
  const rule = (a, b) => bg.run('radioLangRule(' + JSON.stringify(a.slice(0, 2)) + ', ' + JSON.stringify(a) + ', ' + JSON.stringify(b || '') + ')');
  assert.match(rule('fr-FR', 'fr-CA'), /A parle le français de France, B parle le français du Québec ; .*aucun cliché/);
  assert.match(rule('fr-CA', 'fr-CA'), /VARIÉTÉ DE LA LANGUE : le français du Québec, mots.*aucun cliché/);
  assert.doesNotMatch(rule('fr-FR', 'fr-FR'), /cliché/);
  assert.match(rule('en-GB', 'en-US'), /A parle l'anglais britannique, B parle l'anglais américain/);
  const ask = async (o) => {
    bg.__calls.length = 0;
    await bg.run('writeAnnouncement(' + JSON.stringify(Object.assign({ kind: 'interlude', host: 'Alex', cohost: 'Lou', duo: true, turns: 4, lang: 'fr', accent: 'fr-FR', next: 'X de Y' }, o)) + ')');
    return JSON.stringify(bg.__calls[0].body);
  };
  const guest = (accent) => ({ guest: { phase: 'passage', name: 'Lou', gender: 'femme', role: 'la voisine', cast: true, fiche: 'Elle passe.', accent } });
  assert.match(await ask(guest('fr-BE')), /Lou parle le français de Belgique/);
  assert.doesNotMatch(await ask(guest('fr-FR')), /Lou parle le français/);
  assert.match(await ask({ cohost: 'Sam', flash: { name: 'Lou', gender: 'femme', role: 'la voisine', fiche: 'Elle passe.', accent: 'fr-CA' } }), /Lou parle le français du Québec/);
});

test('la phrase d’essai : dans la langue de la radio, pour celles qui ont un menu', async () => {
  const p = loadPanel();
  p.run(BASE + "var __asked = []; claude = async (a, x) => { __asked.push(JSON.parse(JSON.stringify(x))); return { b64: 'QUJD' }; }; call = async () => ({ ok: true }); callSafe = async () => ({ ok: true });" +
    "settings.radioLang = 'es'; settings.hostAccent = 'es-MX';");
  await p.run("testGeminiVoice('A')");
  const one = J(p.run('__asked'))[0].turns[0];
  assert.match(one.text, /^Hola, soy Alex/);
  assert.match(one.style, /^native speaker from Mexico/);
  await p.run("testGeminiVoice('duo')");
  assert.deepEqual(J(p.run('__asked'))[1].turns.map((t) => [t.speaker, t.text.slice(0, 15).trim()]), [['A', 'Hola, soy Alex,'], ['B', 'Hola, soy Sam,']]);
  for (const [l] of J(p.run('RADIO_LANG_LIST'))) {
    p.run("settings.radioLang = '" + l + "';");
    assert.equal(!!p.run("testLine('Alex')"), p.run('accentList().length > 1') && !['fr', 'en'].includes(l), l);
  }
});
