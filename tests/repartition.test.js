'use strict';
// 2.45 : « de quoi ils parlent » en une seule répartition (cinq parts qui font 100 %), et les crans « Jamais,
// Parfois, Souvent » remplacés par des curseurs chiffrés (interludes, choix des animateurs, univers, invités).
const test = require('node:test');
const assert = require('node:assert/strict');
const { loadPanel } = require('./helpers');

const plain = (x) => JSON.parse(JSON.stringify(x));
const sum = (m) => Object.values(m).reduce((a, b) => a + b, 0);

test('répartition : cinq parts qui font 100, sinon la répartition par défaut', () => {
  const p = loadPanel();
  assert.deepEqual([...p.run('MIX_KEYS')], ['titres', 'anecdotes', 'discussions', 'jeux', 'bavardage']);
  assert.equal(sum(plain(p.run('MIX_DEFAULT'))), 100);
  // Rien de réglé, une part qui manque, un total différent de 100, une valeur négative ou du texte : par défaut.
  for (const bad of ['null', '{}', "'abc'", '{ titres: 50, anecdotes: 50 }', '{ titres: 30, anecdotes: 30, discussions: 30, jeux: 30, bavardage: 30 }',
    '{ titres: 120, anecdotes: -20, discussions: 0, jeux: 0, bavardage: 0 }', "{ titres: 'x', anecdotes: 100, discussions: 0, jeux: 0, bavardage: 0 }"]) {
    p.run('settings.talkMix = ' + bad + ';');
    assert.deepEqual(plain(p.run('talkMix()')), plain(p.run('MIX_DEFAULT')), bad);
  }
  p.run('settings.talkMix = { titres: 0, anecdotes: 100, discussions: 0, jeux: 0, bavardage: 0 };');
  assert.equal(p.run('talkMix().anecdotes'), 100);
});

test('curseurs liés : une part bouge, les autres gardent leurs proportions et le total reste à 100', () => {
  const p = loadPanel();
  const set = (mix, key, v) => plain(p.run('setMix(' + JSON.stringify(mix) + ", '" + key + "', " + v + ')'));
  const base = { titres: 20, anecdotes: 30, discussions: 25, jeux: 5, bavardage: 20 };
  // Toutes les positions de tous les curseurs : total à 100, pas de 5, la part demandée est tenue.
  for (const k of Object.keys(base)) {
    for (let v = 0; v <= 100; v += 5) {
      const m = set(base, k, v);
      assert.equal(sum(m), 100, k + ' à ' + v);
      assert.equal(m[k], v);
      assert.ok(Object.values(m).every((x) => x >= 0 && x % 5 === 0), JSON.stringify(m));
    }
  }
  // Les proportions des autres sont gardées : 20, 25, 5 et 20 (70) se partagent 40.
  assert.deepEqual(set(base, 'anecdotes', 60), { titres: 10, anecdotes: 60, discussions: 15, jeux: 5, bavardage: 10 });
  // Une part à 0 reste à 0 quand on bouge une autre.
  const noGame = { titres: 20, anecdotes: 30, discussions: 30, jeux: 0, bavardage: 20 };
  for (let v = 0; v <= 95; v += 5) assert.equal(set(noGame, 'titres', v).jeux, 0);
  // Tout sur une part, puis on la baisse : le reste est partagé entre les autres.
  const all = { titres: 0, anecdotes: 100, discussions: 0, jeux: 0, bavardage: 0 };
  const back = set(all, 'anecdotes', 60);
  assert.deepEqual(back, { titres: 10, anecdotes: 60, discussions: 10, jeux: 10, bavardage: 10 });
  // Une valeur hors du pas ou hors bornes est ramenée dans le pas.
  assert.equal(set(base, 'jeux', 7).jeux, 5);
  assert.equal(set(base, 'jeux', 250).jeux, 100);
  assert.equal(set(base, 'jeux', -5).jeux, 0);
});

test('anciens réglages : convertis en la répartition qu’ils donnaient vraiment à l’antenne', () => {
  const p = loadPanel();
  const from = (st) => plain(p.run('mixFromLegacy(' + JSON.stringify(st) + ')'));
  // Réglages du journal du 28 novembre : « À chaque titre », programme, bavardage « Parfois » à 60 %, anecdotes
  // « Rarement », jeux « Parfois ». Une intervention sur deux tenait le cycle (un programme, deux anecdotes).
  const journal = from({ radioFreq: 'every', programme: true, chat: 'parfois', chatMix: 60, anecdotes: 'rare', games: 'parfois' });
  assert.equal(sum(journal), 100);
  assert.deepEqual(journal, { titres: 15, anecdotes: 30, discussions: 20, jeux: 5, bavardage: 30 });
  // Bavardage sur « Jamais » avec le programme : le programme et ses anecdotes, rien d'autre.
  assert.deepEqual(from({ radioFreq: 'every', programme: true, chat: 'off', chatMix: 50, anecdotes: 'souvent', games: 'souvent' }),
    { titres: 35, anecdotes: 65, discussions: 0, jeux: 0, bavardage: 0 });
  // « Un titre sur trois » : chaque intervention ouvrait un programme.
  assert.deepEqual(from({ radioFreq: 'third', programme: true, chat: 'off' }), { titres: 100, anecdotes: 0, discussions: 0, jeux: 0, bavardage: 0 });
  // « Tout le temps », curseur tout à droite : que du bavardage ; tout à gauche : aucun.
  assert.equal(from({ radioFreq: 'every', programme: true, chat: 'max', chatMix: 100 }).bavardage, 100);
  const left = from({ radioFreq: 'every', programme: true, chat: 'max', chatMix: 0, anecdotes: 'souvent', games: 'parfois' });
  assert.equal(left.bavardage, 0);
  assert.equal(left.titres, 0);
  assert.ok(left.discussions > left.anecdotes && left.jeux === 5, JSON.stringify(left));
  // Jeux sur « Jamais » : la part des jeux est à 0. Sur « Parfois », elle ne disparaît pas à l'arrondi.
  assert.equal(from({ radioFreq: 'every', programme: true, chat: 'souvent', chatMix: 50, anecdotes: 'souvent', games: 'off' }).jeux, 0);
  assert.equal(from({ radioFreq: 'every', programme: true, chat: 'parfois', chatMix: 50, anecdotes: 'max', games: 'parfois' }).jeux, 5);
  // Sans programme : l'ancien tirage parmi tous les angles autour de la musique.
  const free = from({ radioFreq: 'change', programme: true, chat: 'off', anecdotes: 'souvent', games: 'parfois' });
  assert.equal(free.titres, 0);
  assert.equal(free.bavardage, 0);
  assert.ok(free.discussions >= 60 && free.anecdotes >= 20 && free.jeux === 5, JSON.stringify(free));
  // Tout total fait 100, quel que soit le mélange d'anciens réglages.
  for (const chat of ['off', 'parfois', 'souvent', 'max', undefined]) {
    for (const an of ['rare', 'souvent', 'max', undefined]) {
      for (const g of ['off', 'parfois', 'souvent', undefined]) {
        for (const freq of ['every', 'third', 'change']) {
          for (const mixV of [0, 30, 50, 100, undefined, 'x']) {
            const m = from({ radioFreq: freq, programme: true, chat, chatMix: mixV, anecdotes: an, games: g });
            assert.equal(sum(m), 100);
            assert.ok(Object.values(m).every((x) => x >= 0 && x % 5 === 0));
            if (chat === 'off') assert.equal(m.bavardage, 0);
            if (g === 'off') assert.equal(m.jeux, 0);
          }
        }
      }
    }
  }
});

test('mise à jour : conversion une seule fois, les anciens réglages sont retirés ; une installation neuve prend la répartition par défaut', () => {
  const p = loadPanel();
  p.run("Object.assign(settings, { radioFreq: 'every', programme: true, chat: 'parfois', chatMix: 60, anecdotes: 'rare', games: 'parfois', talkMix: null });");
  assert.equal(p.run('migrateMix(true)'), true);
  assert.deepEqual(plain(p.run('settings.talkMix')), { titres: 15, anecdotes: 30, discussions: 20, jeux: 5, bavardage: 30 });
  assert.equal(p.run("'chat' in settings || 'chatMix' in settings || 'anecdotes' in settings || 'games' in settings"), false);
  // Déjà convertie : on n'y touche plus, même si l'auditeur a changé sa répartition entre-temps.
  p.run('settings.talkMix = { titres: 0, anecdotes: 0, discussions: 0, jeux: 0, bavardage: 100 };');
  assert.equal(p.run('migrateMix(true)'), false);
  assert.equal(p.run('settings.talkMix.bavardage'), 100);
  // Installation neuve.
  p.run('settings.talkMix = null;');
  assert.equal(p.run('migrateMix(false)'), true);
  assert.deepEqual(plain(p.run('settings.talkMix')), plain(p.run('MIX_DEFAULT')));
  // Les anciens réglages ne sont plus dans les réglages par défaut ; la répartition y est, pas encore réglée.
  assert.equal(p.run("'chat' in DEFAULT_SETTINGS || 'chatMix' in DEFAULT_SETTINGS || 'anecdotes' in DEFAULT_SETTINGS || 'games' in DEFAULT_SETTINGS"), false);
  assert.equal(p.run('DEFAULT_SETTINGS.talkMix'), null);
});

test('tirage : chaque part est tenue hors programme aussi, et une part à 0 % ne sort jamais', () => {
  const p = loadPanel();
  p.run("Object.assign(settings, { radio: true, programme: false, radioFreq: 'every', claudeAnnounce: true, voiceEngine: 'gemini', duo: true, loreLevel: 0 }); hasGemini = true; hasGemini1 = true; hasKey = true;");
  const run = (mix, kind) => {
    p.run('settings.talkMix = ' + JSON.stringify(mix) + "; var __s = { lastLines: ['a', 'b', 'c'], played: [], queue: [] }; var __out = [];" +
      "for (var i = 0; i < 4000; i++) { var pl = planAnnouncement(__s, '" + kind + "', { title: 'A', artist: 'B' }, { title: 'C', artist: 'D', key: 'k' + i, year: 1999 }, 1e12 + i * 2e5, null, 0, false); __out.push(pl.cat + '|' + angleCat(pl.angle) + '|' + pl.free + '|' + pl.duo); }");
    return [...p.run('__out')].map((x) => x.split('|'));
  };
  const mix = { titres: 10, anecdotes: 35, discussions: 20, jeux: 10, bavardage: 25 };
  for (const kind of ['talkover', 'interlude']) {
    const rows = run(mix, kind);
    for (const k of Object.keys(mix)) {
      const n = rows.filter((r) => r[0] === k).length / 40;
      assert.ok(Math.abs(n - mix[k]) < 4, kind + ', ' + k + ' : ' + n + ' % pour ' + mix[k] + ' %');
    }
    // L'angle tiré est toujours de la catégorie tirée.
    assert.ok(rows.every((r) => r[0] === r[1]));
    // Une conversation (discussion, jeu, bavardage) se joue à deux ; titres et anecdotes ne sont pas des conversations.
    assert.ok(rows.every((r) => (['discussions', 'jeux', 'bavardage'].includes(r[0]) ? r[2] === 'true' && r[3] === 'true' : r[2] === 'false')));
  }
  // Chaque part seule : 4000 interventions de cette catégorie, aucune autre.
  for (const k of Object.keys(mix)) {
    const only = { titres: 0, anecdotes: 0, discussions: 0, jeux: 0, bavardage: 0 };
    only[k] = 100;
    assert.ok(run(only, 'interlude').every((r) => r[0] === k && r[1] === k), k);
  }
  // Un animateur seul (voix de l'ordinateur) : mêmes parts, la présentation simple est son angle « sobre ».
  p.run("settings.voiceEngine = 'systeme';");
  const solo = run(mix, 'talkover');
  for (const k of Object.keys(mix)) {
    const n = solo.filter((r) => r[0] === k).length / 40;
    assert.ok(Math.abs(n - mix[k]) < 4, 'seul, ' + k + ' : ' + n + ' %');
  }
  assert.ok(solo.every((r) => r[0] === r[1] && r[3] === 'false'));
});

test('sans fiche : la part de l’anecdote ou du jeu revient aux contenus qui n’en demandent pas, dans leurs proportions', () => {
  const p = loadPanel();
  p.run("Object.assign(settings, { radio: true, voiceEngine: 'gemini', duo: true, loreLevel: 0 }); hasGemini = true; hasGemini1 = true; hasKey = true;");
  const run = (mix, mixed, role, progLen) => {
    p.run('settings.talkMix = ' + JSON.stringify(mix) + "; var __s = { lastLines: [], played: [], queue: [], variety: { angles: [] } }; var __out = [];" +
      "for (var i = 0; i < 2000; i++) { var pl = { duo: true, free: false, cat: 'anecdotes', long: true, turns: 5, mixed: " + mixed + ", role: " + JSON.stringify(role) + " };" +
      "  var c = replanNoFacts(__s, pl, 'interlude', { title: 'A', artist: 'B' }, " + JSON.stringify(role) + ', ' + progLen + "); __out.push([c, pl.cat, pl.angle.id, pl.free, pl.long, pl.pivot ? 1 : 0, formOf(pl) || ''].join('|')); }");
    return [...p.run('__out')].map((x) => x.split('|'));
  };
  // Titres 10, discussions 30, bavardage 20 : un sixième, la moitié, un tiers.
  const rows = run({ titres: 10, anecdotes: 30, discussions: 30, jeux: 10, bavardage: 20 }, true, 'chronique', 0);
  const part = (k) => rows.filter((r) => r[0] === k).length / 20;
  assert.ok(Math.abs(part('titres') - 16.7) < 5 && Math.abs(part('discussions') - 50) < 6 && Math.abs(part('bavardage') - 33.3) < 6, [part('titres'), part('discussions'), part('bavardage')].join(' / '));
  assert.ok(rows.every((r) => r[0] === r[1] && r[4] === 'false'), 'la catégorie est notée, et ce n’est plus une anecdote longue');
  // Une présentation simple n'est pas une conversation ; une discussion ou un bavardage en est une, avec son retour à la musique.
  assert.ok(rows.filter((r) => r[0] === 'titres').every((r) => r[2] === 'titre' && r[3] === 'false' && r[5] === '0' && r[6] === ''));
  assert.ok(rows.filter((r) => r[0] !== 'titres').every((r) => r[3] === 'true' && r[5] === '1' && r[6] === ''));
  assert.ok(rows.filter((r) => r[0] === 'bavardage').every((r) => r[2] === 'bavardage'));
  // Ni discussion ni bavardage dans la répartition : jamais de conversation (le défaut corrigé par la 2.45).
  const strict = run({ titres: 40, anecdotes: 60, discussions: 0, jeux: 0, bavardage: 0 }, true, 'chronique', 0);
  assert.ok(strict.every((r) => r[0] === 'titres' && r[3] === 'false'));
  // Même quand les titres sont à 0 % : faute de mieux, une présentation simple, jamais une conversation.
  const none = run({ titres: 0, anecdotes: 100, discussions: 0, jeux: 0, bavardage: 0 }, true, 'culture', 0);
  assert.ok(none.every((r) => r[0] === 'titres' && r[2] === 'titre' && r[3] === 'false'));
  // À l'ouverture d'un programme, la présentation est le programme lui-même.
  const open = run({ titres: 100, anecdotes: 0, discussions: 0, jeux: 0, bavardage: 0 }, true, 'programme', 3);
  assert.ok(open.every((r) => r[2] === 'programme' && r[6] === 'programme'));
  // Intervention qui a déjà sa structure (invité, dédicace…) : jamais de bavardage hors musique à la place.
  const held = run({ titres: 0, anecdotes: 20, discussions: 20, jeux: 0, bavardage: 60 }, false, null, 0);
  assert.ok(held.every((r) => r[0] === 'discussions'));
});

test('dosages : un nombre, ou un ancien cran toujours compris (sauvegarde, équipe enregistrée)', () => {
  const p = loadPanel();
  const at = (key, v, fn) => { p.run('settings.' + key + ' = ' + JSON.stringify(v) + ';'); return p.run(fn + '()'); };
  // Interludes : part des titres.
  assert.equal(at('interludes', 'off', 'ilPct'), 0);
  assert.equal(at('interludes', 'parfois', 'ilPct'), 25);
  assert.equal(at('interludes', 'souvent', 'ilPct'), 50);
  assert.equal(at('interludes', 35, 'ilPct'), 35);
  assert.equal(at('interludes', 90, 'ilPct'), 50, 'jamais plus d’un titre sur deux');
  assert.equal(at('interludes', -10, 'ilPct'), 0);
  assert.equal(at('interludes', 'n’importe quoi', 'ilPct'), 25);
  p.run('delete settings.interludes;');
  assert.equal(p.run('ilPct()'), 25);
  // Choix des animateurs : part des titres, un choix au plus tous les trois titres.
  assert.equal(at('hostPicks', 'off', 'pickEvery'), 0);
  assert.equal(at('hostPicks', 'souvent', 'pickEvery'), 4);
  assert.equal(at('hostPicks', 'rare', 'pickEvery'), 7);
  assert.equal(at('hostPicks', 0, 'pickEvery'), 0);
  assert.equal(at('hostPicks', 5, 'pickEvery'), 20);
  assert.equal(at('hostPicks', 20, 'pickEvery'), 5);
  assert.equal(at('hostPicks', 30, 'pickEvery'), 3);
  assert.equal(at('hostPicks', 100, 'pickEvery'), 3);
  // Univers : part des interventions.
  assert.equal(at('loreLevel', 'off', 'lorePct'), 0);
  assert.equal(at('loreLevel', 'discret', 'lorePct'), 15);
  assert.equal(at('loreLevel', 'regulier', 'lorePct'), 30);
  assert.equal(at('loreLevel', 'fort', 'lorePct'), 50);
  assert.equal(at('loreLevel', 40, 'lorePct'), 40);
  assert.equal(at('loreLevel', 95, 'lorePct'), 60);
  // Invités : minutes entre deux visites.
  assert.equal(at('guestFreq', 'off', 'guestEvery'), 0);
  assert.equal(at('guestFreq', 'rare', 'guestEvery'), 60);
  assert.equal(at('guestFreq', 'souvent', 'guestEvery'), 30);
  assert.equal(at('guestFreq', 45, 'guestEvery'), 45);
  assert.equal(at('guestFreq', 0, 'guestEvery'), 0);
  assert.deepEqual([...p.run('GUEST_STEPS')], [0, 120, 90, 60, 45, 30, 20]);
  // Réglages par défaut : des nombres, les mêmes dosages qu'avant.
  assert.deepEqual(plain(p.run('({ il: DEFAULT_SETTINGS.interludes, picks: DEFAULT_SETTINGS.hostPicks, lore: DEFAULT_SETTINGS.loreLevel, guest: DEFAULT_SETTINGS.guestFreq })')),
    { il: 25, picks: 15, lore: 15, guest: 60 });
});

test('interludes en pourcentage : rang fixe en rythme régulier, écart tiré autour de la moyenne en rythme naturel', () => {
  const p = loadPanel();
  const ranks = (pct) => [...p.run('(() => { var out = []; for (var i = 1; i <= 40; i++) if (ilAt(i, ' + pct + ')) out.push(i); return out; })()')];
  // Les anciens crans tombent aux mêmes rangs qu'avant : tous les 4 titres, tous les 2 titres.
  assert.deepEqual(ranks(25), [4, 8, 12, 16, 20, 24, 28, 32, 36, 40]);
  assert.deepEqual(ranks(50).slice(0, 5), [2, 4, 6, 8, 10]);
  assert.deepEqual(ranks(0), []);
  assert.deepEqual(ranks(20), [5, 10, 15, 20, 25, 30, 35, 40]);
  assert.deepEqual(ranks(5), [20, 40]);
  // Une part qui ne tombe pas juste : le compte y est quand même, sans deux interludes collés.
  for (let pct = 5; pct <= 50; pct += 5) {
    const r = ranks(pct);
    assert.equal(r.length, Math.floor(40 * pct / 100), pct + ' %');
    for (let i = 1; i < r.length; i++) assert.ok(r[i] - r[i - 1] >= 2);
  }
  // Rythme régulier : dueKind suit ces rangs.
  p.run("Object.assign(settings, { radio: true, rhythm: 'regulier', radioFreq: 'change', interludes: 20 }); var __s = { transitions: 0 };");
  assert.deepEqual([...p.run("[4, 5, 6, 10].map((i) => dueKind(__s, i, true) || '')")], ['', 'interlude', '', 'interlude']);
  // Rythme naturel : la moyenne des écarts suit la part, jamais moins de 2 titres.
  for (const [pct, lo, hi] of [[50, 2.1, 2.6], [25, 3.7, 4.3], [20, 4.6, 5.4], [10, 9.3, 10.7], [5, 18.5, 21.5]]) {
    const gaps = [...p.run('(() => { var out = []; for (var i = 0; i < 4000; i++) out.push(drawIlGap(' + pct + ')); return out; })()')];
    const mean = gaps.reduce((a, b) => a + b, 0) / gaps.length;
    assert.ok(mean > lo && mean < hi, pct + ' % : écart moyen ' + mean.toFixed(2));
    assert.ok(Math.min(...gaps) >= 2);
  }
  assert.deepEqual([...new Set([...p.run('(() => { var out = []; for (var i = 0; i < 300; i++) out.push(drawIlGap(25)); return out; })()')])].sort(), [3, 4, 5]);
  // Le premier interlude d'une émission tombe au rang moyen, et un changement de réglage retire un écart.
  p.run("Object.assign(settings, { rhythm: 'naturel', interludes: 20 }); var __n = { transitions: 0 };");
  assert.equal(p.run('rhythmOf(__n).il'), 5);
  p.run('settings.interludes = 0;');
  assert.equal(p.run('rhythmOf(__n).il'), 0);
  assert.equal(p.run('interludeDue(__n, 30)'), false);
  // « À chaque titre » avec le programme : la chronique est en vraie pause tant que la part n'est pas à 0.
  p.run("Object.assign(settings, { radioFreq: 'every', programme: true, interludes: 5 });");
  assert.equal(p.run("kindForRole('chronique', 2, {})"), 'interlude');
  p.run('settings.interludes = 0;');
  assert.equal(p.run("kindForRole('chronique', 2, {})"), 'talkover');
});

test('univers de la station : la part réglée est la chance d’une allusion, par-dessus les intros à partir de 50 %', () => {
  const p = loadPanel();
  p.run("Object.assign(settings, { stationLore: 'Le studio est au sous-sol.', aiPower: 'normal' });");
  const count = (pct, kind) => {
    p.run('settings.loreLevel = ' + pct + "; var __n = 0; for (var i = 0; i < 3000; i++) { if (lorePayload({ variety: {} }, '" + kind + "', false)) __n++; }");
    return p.run('__n') / 30;
  };
  assert.equal(count(0, 'interlude'), 0);
  assert.ok(Math.abs(count(20, 'interlude') - 20) < 4);
  assert.ok(Math.abs(count(45, 'interlude') - 45) < 5);
  // Par-dessus une intro de titre : seulement à partir de 50 % (l'ancien « Très présent »).
  assert.equal(count(45, 'talkover'), 0);
  assert.ok(Math.abs(count(50, 'talkover') - 50) < 5);
  // Jamais deux fois de suite dans une même émission.
  p.run("settings.loreLevel = 60; var __v = { variety: {} }; var __seq = []; for (var i = 0; i < 400; i++) __seq.push(lorePayload(__v, 'interlude', false) ? 1 : 0);");
  const seq = [...p.run('__seq')];
  for (let i = 1; i < seq.length; i++) assert.ok(!(seq[i] && seq[i - 1]));
});

test('sauvegarde : un dosage en ancien cran ou en nombre est gardé, la répartition aussi', () => {
  const p = loadPanel();
  // Le contrôle de type de l'import laisse passer les deux écritures d'un dosage.
  assert.deepEqual([...p.run('DOSE_KEYS')].sort(), ['guestFreq', 'hostPicks', 'interludes', 'loreLevel']);
  for (const k of ['interludes', 'hostPicks', 'guestFreq', 'loreLevel']) assert.equal(p.run('typeof DEFAULT_SETTINGS.' + k), 'number');
  const src = require('fs').readFileSync(require('path').join(__dirname, '..', 'mood-dj', 'mdj-etat.js'), 'utf8');
  assert.match(src, /if \(DOSE_KEYS\.includes\(k\) && typeof obj\.settings\[k\] === 'string'\) continue;/);
});
