'use strict';
// 2.64.0 : les paroles des chansons pour les animateurs (demande de Luc : pour les intros, les désannonces, et ainsi de
// suite). Lues sur YouTube Music quand il les a ; éteint d'office (choix de Luc : une clé gratuite s'épuiserait avant
// d'avoir pu essayer l'extension). Jamais citées à l'antenne : la consigne l'interdit, et une intervention qui recopie
// six mots d'affilée des paroles est réécrite sans elles. (La lecture sur YouTube Music est essayée dans un vrai Chrome :
// tools/smoke-chrome.js, partie 3.)
const test = require('node:test');
const assert = require('node:assert/strict');
const { loadPanel, loadBackground, FAKE_DOM } = require('./helpers');

const J = (x) => JSON.parse(JSON.stringify(x));
const TEXT = "I've been driving all night long\nNo one waiting at the end of the road\nThe radio plays our favourite song\nHighway to the sun, highway to the sun";

function panel() {
  const p = loadPanel();
  p.run(FAKE_DOM);
  p.run(`settings.uiLang = 'fr'; var __log = []; var __asks = 0;
    dlog = (c, m, d) => { __log.push(m); };
    call = async (what, id) => { if (what !== 'lyrics') return null; __asks++; return id === 'vSun' ? { text: ${JSON.stringify(TEXT)}, source: 'LyricFind' } : null; };
    var __sun = { key: 'sun', videoId: 'vSun', title: 'Highway to the Sun', artist: 'Les Routiers' };
    var __none = { key: 'none', videoId: 'vNone', title: 'Instrumental', artist: 'Quelqu’un' };`);
  return p;
}

test('éteint d’office : il faut l’allumer dans les réglages', () => {
  const p = panel();
  assert.equal(p.run('settings.lyrics'), false);
  assert.equal(p.run('lyricsOn()'), false);
  p.run('settings.lyrics = true;');
  assert.equal(p.run('lyricsOn()'), true);
});

test('les paroles sont lues une fois par titre, et l’absence de paroles aussi est gardée', async () => {
  const p = panel();
  const a = J(await p.run('lyricsFor(__sun)'));
  assert.equal(a.source, 'LyricFind');
  assert.equal(a.text, TEXT);
  await p.run('lyricsFor(__sun)');
  assert.equal(await p.run('lyricsFor(__none)'), null);
  await p.run('lyricsFor(__none)');
  assert.equal(p.run('__asks'), 2, 'une demande par titre');
  const pair = J(await p.run('lyricsPair(__none, __sun)'));
  assert.equal(pair.previous, null);
  assert.deepEqual(Object.keys(pair.next), ['title', 'artist', 'text']);
  assert.equal(await p.run('lyricsPair(__none, null)'), null, 'rien à envoyer');
});

test('six mots d’affilée des paroles dans le texte écrit : repéré (pas les mots du titre seuls, pas une idée redite)', async () => {
  const p = panel();
  await p.run('lyricsFor(__sun)');
  const q = (t) => p.run(`quotesLyrics(${JSON.stringify(t)}, [lyricsCache.get('vSun')])`);
  assert.equal(q("Et là, comme il dit : no one waiting at the end of the road. Superbe !"), 'no one waiting at the end');
  assert.equal(q('Une chanson sur la route qui ne finit pas, la radio pour seule compagnie.'), '');
  assert.equal(q('Highway to the Sun, highway to the sun, des Routiers !'), '', 'le titre répété n’est pas une citation');
});

test('la consigne à l’IA : les paroles pour comprendre, jamais à citer', async () => {
  const bg = loadBackground();
  await bg.run(`writeAnnouncement({ kind: 'next', host: 'Jeff', duo: false, turns: 1, next: 'Highway to the Sun de Les Routiers',
    lyrics: { previous: null, next: { title: 'Highway to the Sun', artist: 'Les Routiers', text: ${JSON.stringify(TEXT)} } } })`);
  const prompt = bg.__calls[0].body.messages[0].content;
  assert.match(prompt, /PAROLES, pour toi seulement/);
  assert.match(prompt, /Ne les cite JAMAIS/);
  assert.match(prompt, /— Titre suivant « Highway to the Sun » \(Les Routiers\) :\nI've been driving all night long/);
  const bg2 = loadBackground();
  await bg2.run("writeAnnouncement({ kind: 'next', host: 'Jeff', duo: false, turns: 1, next: 'Highway to the Sun de Les Routiers' })");
  assert.doesNotMatch(bg2.__calls[0].body.messages[0].content, /PAROLES/);
});

test('une intervention qui recopie les paroles est réécrite une fois, sans les paroles', async () => {
  const p = panel();
  p.run(`var __pays = []; claude = async (action, payload) => { if (action !== 'announce') return {};
      __pays.push(JSON.parse(JSON.stringify(payload)));
      return __pays.length === 1 ? 'Écoutez ça : no one waiting at the end of the road, voilà Les Routiers !' : 'Une chanson de route, sans personne au bout : Les Routiers !'; };
    factsFor = async () => ({ text: '', src: '' }); genreFacts = async () => null; weatherLine = async () => '';
    Object.assign(settings, { radio: true, claudeAnnounce: true, radioFreq: 'every', rhythm: 'regulier', guestFreq: 'off', hostPicks: 'off', duo: false, lyrics: true }); hasKey = true;
    var __mk = () => ({ id: 's1', sel: clone(DEFAULT_SEL), queue: [__sun], played: [], lastLines: [], startedAt: Date.now(), transitions: 3 });`);
  const a = J(await p.run("(async () => { var s = __mk(); return prepareAnnouncement(s, 'talkover', __none, __sun, Date.now() + 6e4, { voice: 'later' }); })()"));
  const pays = J(p.run('__pays'));
  assert.equal(pays.length, 2, 'réécrite une fois');
  assert.equal(pays[0].lyrics.next.title, 'Highway to the Sun');
  assert.equal(pays[0].lyrics.previous, null);
  assert.equal(pays[1].lyrics, null, 'la seconde fois, sans les paroles');
  assert.ok(J(p.run('__log')).includes('paroles recopiées dans le texte : réécrit sans les paroles'));
  assert.doesNotMatch(JSON.stringify(a), /no one waiting/);
  // Paroles éteintes : rien n'est demandé à YouTube Music, rien n'est envoyé à l'IA.
  p.run('settings.lyrics = false; __pays.length = 0; __asks = 0; lyricsCache.clear();');
  await p.run("(async () => { var s = __mk(); return prepareAnnouncement(s, 'talkover', __none, __sun, Date.now() + 6e4, { voice: 'later' }); })()");
  assert.equal(p.run('__asks'), 0);
  assert.equal(J(p.run('__pays'))[0].lyrics, null);
});

test('le réglage : la mise en garde dans l’infobulle, pas en orange, allumé ou non (2.64.1)', () => {
  const p = panel();
  for (const on of [false, true]) {
    // 2.71.0 : le réglage est dans Émission › De quoi ils parlent (avant : Réglages › Clés API).
    p.run(`settings.lyrics = ${on}; settings.uiLevel = 'tout';`);
    const rows = J(p.run("__walk(tabEmission(), (el) => el.className === 'swtitle', []).map(__own)"));
    assert.ok(rows.includes('Paroles des chansons'));
    const warns = J(p.run("__walk(tabEmission(), (el) => /\\bwarn\\b/.test(el.className || ''), []).map(__own)"));
    assert.ok(!warns.some((x) => /paroles/i.test(x)), 'pas de message orange : ' + warns.join(' | '));
    const hints = J(p.run("__walk(tabEmission(), (el) => /tiphint/.test(el.className || ''), []).map(__own)"));
    assert.ok(hints.some((x) => /Éteint d'office, car chaque annonce coûte plus cher/.test(x) && /Une fois allumé, il le reste/.test(x)));
  }
});
