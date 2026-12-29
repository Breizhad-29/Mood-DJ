'use strict';
// 2.68 : les invités et les personnages ne sonnent plus comme les animateurs. Chaque voix Gemini a sa hauteur
// (repères d'AI Studio) ; une voix d'invité n'est jamais celle d'un animateur, avec ou sans duo, ni une voix qu'on
// confond avec la leur (même genre, même hauteur, même tempérament). Les spécialistes ont leur propre direction de
// voix (plus celle d'un animateur du même style), avec une ligne de contraste ; les directions de voix revues des
// personnages d'une équipe livrée remplacent les anciennes là où elles n'ont pas été retouchées.
const test = require('node:test');
const assert = require('node:assert/strict');
const { loadPanel, FAKE_DOM } = require('./helpers');

const J = (x) => JSON.parse(JSON.stringify(x));
const DUO = "Object.assign(settings, PRESET_JEFF_LAETI, { radio: true, claudeAnnounce: true, voiceEngine: 'gemini', guestFreq: 'rare', hostPicks: 'off', castGuests: true }); hasGemini = true; hasGemini1 = true; hasKey = true; learn.guests = {};";
// Tous les spécialistes possibles, pour les deux genres et quelques prénoms.
const ALL_GUESTS = "(() => { const out = []; for (const st of Object.keys(GUEST_ROLES)) for (const r of GUEST_ROLES[st]) for (const gender of ['homme', 'femme']) " +
  "for (const name of GUEST_NAMES[gender]) out.push({ key: r[0], name, gender, style: r[2] }); return out; })()";

test('les 30 voix ont un genre, un caractère, un tempérament et une hauteur (repères d’AI Studio)', () => {
  const p = loadPanel();
  p.run("settings.uiLang = 'fr';");
  const voices = J(p.run('GEMINI_VOICES'));
  assert.equal(voices.length, 30);
  for (const v of voices) {
    assert.ok(['homme', 'femme'].includes(v[1]), v[0]);
    assert.ok(p.run('VOICE_PITCHES').includes(v[3]), v[0] + ' : hauteur ' + v[3]);
    assert.ok(p.run('VOICE_MOODS')[v[2]], v[0] + ' : tempérament du caractère « ' + v[2] + ' »');
  }
  const pitch = (n) => voices.find((v) => v[0] === n)[3];
  assert.deepEqual(['Zephyr', 'Charon', 'Umbriel', 'Schedar', 'Sulafat', 'Laomedeia', 'Algenib'].map(pitch), ['haute', 'basse', 'moyenne-basse', 'moyenne-basse', 'moyenne', 'haute', 'basse']);
  // Une hauteur dite dans le menu, en français et en anglais.
  assert.equal(p.run("pitchLabel('moyenne-basse')"), 'assez grave');
  p.run("settings.uiLang = 'en';");
  assert.equal(p.run("pitchLabel('moyenne-basse')"), 'lower-middle');
});

test('deux voix se confondent : même genre, même hauteur, même tempérament', () => {
  const p = loadPanel();
  const close = (a, b) => p.run('voicesClose(' + JSON.stringify(a) + ', ' + JSON.stringify(b) + ')');
  assert.equal(close('Umbriel', 'Schedar'), true, 'Jeff et l’ancienne voix d’Arthur');
  assert.equal(close('Umbriel', 'Achird'), true);
  assert.equal(close('Sulafat', 'Aoede'), true);
  assert.equal(close('Umbriel', 'Algenib'), false, 'plus grave, et du grain');
  assert.equal(close('Umbriel', 'Orus'), false, 'même hauteur, mais une voix nette');
  assert.equal(close('Sulafat', 'Gacrux'), false);
  assert.equal(close('Sulafat', 'Laomedeia'), false);
  assert.equal(close('Puck', 'Laomedeia'), false, 'pas le même genre');
  assert.equal(close('Umbriel', 'Umbriel'), false, 'la voix identique est écartée à part');
  assert.equal(close('Inconnue', 'Umbriel'), false);
});

test('un spécialiste n’a jamais la voix d’un animateur, ni une voix qui se confond avec la leur, avec ou sans duo', () => {
  const p = loadPanel();
  p.run(DUO);
  for (const duo of [true, false]) {
    p.run('settings.duo = ' + duo + ';');
    const gv = J(p.run('geminiVoices()'));
    assert.deepEqual([gv.a, gv.b], ['Umbriel', 'Sulafat']);
    const all = J(p.run(ALL_GUESTS + '.map((g) => [g.key, g.gender, g.name, specialistVoice(g)])'));
    assert.ok(all.length > 400);
    for (const [key, gender, name, v] of all) {
      const what = key + ' ' + gender + ' ' + name + ' : ' + v;
      assert.ok(v && v !== gv.a && v !== gv.b, what);
      assert.ok(!p.run("voicesClose('" + v + "', 'Umbriel') || voicesClose('" + v + "', 'Sulafat')"), what);
      assert.equal(p.run("genderOfGemini('" + v + "')"), gender, what);
    }
  }
});

test('la voix d’un spécialiste : celle de son style si elle convient, sinon une autre hauteur, la même d’une visite à l’autre', () => {
  const p = loadPanel();
  p.run(DUO + "settings.castGuests = false;");
  const v = (name, gender, style) => p.run('specialistVoice(' + JSON.stringify({ name, gender, style }) + ')');
  // Les voix de leur style conviennent : elles restent.
  assert.equal(v('Clara', 'femme', 'erudit'), 'Gacrux');
  assert.equal(v('Tom', 'homme', 'rock'), 'Algenib');
  assert.equal(v('Hugo', 'homme', 'erudit'), 'Sadaltager');
  // 2.67 : un guitariste pince-sans-rire prenait Achird, aussi grave et aussi calme que Jeff (Umbriel).
  const guitar = J(p.run("GUEST_NAMES.homme.map((n) => specialistVoice({ name: n, gender: 'homme', style: 'pince' }))"));
  assert.ok(!guitar.includes('Achird') && !guitar.includes('Umbriel') && !guitar.includes('Zubenelgenubi') && !guitar.includes('Schedar'), guitar.join(', '));
  for (const x of guitar) assert.notEqual(p.run("voicePitch('" + x + "')"), p.run("voicePitch('Umbriel')"), x + ' : une autre hauteur que Jeff');
  assert.ok(new Set(guitar).size >= 3, 'pas tous la même voix : ' + [...new Set(guitar)].join(', '));
  // Une invitée chaleureuse : plus la voix de Laeti (Sulafat), une voix plus haute.
  const warm = J(p.run("GUEST_NAMES.femme.map((n) => specialistVoice({ name: n, gender: 'femme', style: 'chaleureux' }))"));
  for (const x of warm) assert.equal(p.run("geminiVoiceRow('" + x + "')[3]"), 'haute', x);
  assert.ok(new Set(warm).size >= 2, [...new Set(warm)].join(', '));
  // Le même invité garde sa voix.
  assert.equal(v('Bastien', 'homme', 'pince'), v('Bastien', 'homme', 'pince'));
  // Une voix retenue pour son prénom (avant la 2.50) reste, si elle ne se confond pas avec un animateur.
  p.run("settings.guestVoices = { Bastien: 'Charon', Nolan: 'Achird' };");
  assert.equal(v('Bastien', 'homme', 'pince'), 'Charon');
  assert.notEqual(v('Nolan', 'homme', 'pince'), 'Achird');
});

test('un spécialiste évite les voix des personnages de l’équipe, quand ils passent au micro', () => {
  const p = loadPanel();
  p.run(DUO);
  assert.deepEqual(J(p.run('castVoices()')), { 'perso:camille': 'Laomedeia', 'perso:arthur': 'Algenib' });
  const rap = J(p.run("GUEST_NAMES.femme.map((n) => specialistVoice({ name: n, gender: 'femme', style: 'decale' }))"));
  assert.ok(!rap.includes('Laomedeia'), 'la voix de Camille : ' + rap.join(', '));
  const rock = J(p.run("GUEST_NAMES.homme.map((n) => specialistVoice({ name: n, gender: 'homme', style: 'rock' }))"));
  assert.ok(!rock.includes('Algenib'), 'la voix d’Arthur : ' + rock.join(', '));
  // Personnages coupés : la voix de leur style revient.
  p.run('settings.castGuests = false;');
  assert.equal(p.run("specialistVoice({ name: 'Tom', gender: 'homme', style: 'rock' })"), 'Algenib');
});

test('un personnage : sa voix choisie reste, sauf si elle se confond avec un animateur ; l’automatique évite les autres personnages', () => {
  const p = loadPanel();
  p.run(DUO);
  // Arthur avec son ancienne voix (Schedar) : elle se confond avec celle de Jeff (Umbriel).
  p.run("settings.cast[1].voice = 'Schedar';");
  assert.equal(p.run("voiceCloseTo('Schedar')"), 'Jeff');
  assert.equal(p.run("voiceCloseTo('Algenib')"), '');
  assert.equal(p.run("voiceCloseTo('Aoede')"), 'Laeti');
  assert.equal(p.run("voiceCloseTo('Umbriel')"), 'Jeff');
  const arthur = p.run("castGuest(teamCast()[1], 'annonce').voice");
  assert.notEqual(arthur, 'Schedar');
  assert.equal(p.run("voiceCloseTo('" + arthur + "')"), '');
  // Sans duo, la voix de Laeti reste écartée.
  p.run("settings.duo = false; settings.cast[0].voice = 'Sulafat';");
  assert.notEqual(p.run("castGuest(teamCast()[0], 'annonce').voice"), 'Sulafat');
  // Une voix choisie qui convient reste, même proche d'un autre personnage.
  p.run("settings.duo = true; settings.cast[0].voice = 'Gacrux'; settings.cast[1].voice = 'Algenib';");
  assert.deepEqual(J(p.run('castVoices()')), { 'perso:camille': 'Gacrux', 'perso:arthur': 'Algenib' });
  // Deux personnages en voix automatique : pas la même voix.
  p.run("settings.cast = [{ key: 'perso:a', name: 'Lou', gender: 'femme', voice: '' }, { key: 'perso:b', name: 'Mona', gender: 'femme', voice: '' }];");
  const auto = J(p.run('castVoices()'));
  assert.notEqual(auto['perso:a'], auto['perso:b']);
  for (const x of Object.values(auto)) assert.equal(p.run("voiceCloseTo('" + x + "')"), '', x);
});

test('la direction de voix d’un spécialiste : la sienne, jamais celle d’un animateur, avec une ligne de contraste', () => {
  const p = loadPanel();
  p.run(DUO);
  const dir = (guest, onB) => p.run('guestDirection(' + JSON.stringify(guest) + ', null, ' + !!onB + ')');
  const hostA = p.run('geminiVoices().styleA');
  const hostB = p.run('geminiVoices().styleB');
  // Le guitariste pince-sans-rire, reçu par Jeff (pince-sans-rire lui aussi) : plus « deadpan … radio host ».
  const guitar = dir({ style: 'pince', voice: 'Rasalgethi' });
  assert.doesNotMatch(guitar, /deadpan|radio host/);
  // 2.77.6 : l'accent d'abord, le même pour tout le monde.
  const accent = p.run("ACCENTS['fr-FR'][1]") + '; ';
  assert.ok(guitar.startsWith(accent + 'knowledgeable specialist'), guitar);
  assert.match(guitar, /not a radio presenter/);
  assert.match(guitar, /higher, lighter register than the host/);
  assert.ok(hostA.startsWith(accent) && !guitar.includes(hostA.split('; ')[1]));
  // Une invitée chaleureuse reçue par Laeti (chaleureuse elle aussi) : un style voisin, et un registre plus haut.
  const warm = dir({ style: 'chaleureux', voice: 'Achernar' }, true);
  assert.ok(warm.startsWith(accent + 'curious, articulate guest'), warm);
  assert.match(warm, /higher, lighter register than the host/);
  assert.ok(hostB.startsWith(accent) && !warm.includes(hostB.split('; ')[1]));
  // Un spécialiste rock reçu par Jeff : son style à lui ; une voix plus grave ; une invitée reçue par Jeff : pas de
  // registre comparé.
  assert.match(dir({ style: 'rock', voice: 'Enceladus' }), /; rough-edged musician.*deeper, lower register than the host/);
  assert.doesNotMatch(dir({ style: 'erudit', voice: 'Gacrux' }), /register than the host/);
  // Chaque style d'animateur a son style d'invité, et aucun ne parle d'animateur.
  for (const k of Object.keys(p.run('GEMINI_STYLES'))) {
    assert.ok(p.run('GUEST_VOICE_STYLES')[k], k);
    assert.doesNotMatch(p.run('GUEST_VOICE_STYLES')[k], /host|presenter|French/, k);
  }
  // Deux animateurs aux styles qui se suivent : le style de l'invité en trouve un autre.
  assert.ok(!['erudit', 'conteur'].includes(p.run("guestVoiceStyleId('erudit', ['erudit', 'conteur'])")));
});

test('les directions de voix revues des personnages remplacent les anciennes, seulement si elles n’ont pas été retouchées', () => {
  const p = loadPanel();
  const OLD_CAMILLE = 'lively barmaid of a village bar in Brittany, sparkling, frank humor, quick comeback, warm and direct, natural everyday spoken French';
  const OLD_ARTHUR = 'calm man with dry, caustic humor, a natural storyteller who takes his time, understated, a hint of a smile in the voice, natural everyday spoken French';
  p.run("var __logs = []; dlog = (a, b, c) => __logs.push([a, b, c]); store = () => {};" +
    'settings.cast = [{ key: "perso:camille", name: "Camille", gender: "femme", voice: "Laomedeia", voiceNote: ' + JSON.stringify(OLD_CAMILLE) + ' },' +
    ' { key: "perso:arthur", name: "Arthur", gender: "homme", voice: "Schedar", voiceNote: ' + JSON.stringify(OLD_ARTHUR) + ' },' +
    ' { key: "perso:lou", name: "Lou", gender: "femme", voice: "Kore", voiceNote: "voix vive" }];' +
    'teamStore = { u1: { name: "Ma régie", state: { cast: [{ key: "perso:arthur", name: "Arthur", gender: "homme", voice: "Charon", voiceNote: ' + JSON.stringify(OLD_ARTHUR + ' ') + ' }] } },' +
    ' u2: { name: "Retouchée", state: { cast: [{ key: "perso:arthur", name: "Arthur", gender: "homme", voice: "Schedar", voiceNote: "calme, sa voix à moi" }] } } };');
  assert.equal(p.run('migrateCastVoices()'), 3);
  const cast = J(p.run('settings.cast'));
  assert.equal(cast[0].voice, 'Laomedeia');
  assert.match(cast[0].voiceNote, /^bright, quick voice of a village barmaid in Brittany, higher and livelier than the hosts/);
  assert.equal(cast[1].voice, 'Algenib');
  assert.match(cast[1].voiceNote, /^deep, slightly gravelly voice of a man from the Breton countryside/);
  assert.deepEqual([cast[2].voice, cast[2].voiceNote], ['Kore', 'voix vive']);
  // Une équipe rangée : la direction est remplacée, la voix choisie à la main (Charon) reste.
  assert.deepEqual(J(p.run('[teamStore.u1.state.cast[0].voice, teamStore.u1.state.cast[0].voiceNote]')), ['Charon', p.run('ARTHUR_VOICE_NOTE')]);
  // Une direction retouchée n'est pas touchée, ni la voix qui va avec.
  assert.deepEqual(J(p.run('[teamStore.u2.state.cast[0].voice, teamStore.u2.state.cast[0].voiceNote]')), ['Schedar', 'calme, sa voix à moi']);
  assert.ok(J(p.run('__logs')).some((l) => l[1] === 'personnages : directions de voix mises à jour'));
  // Une seule fois.
  assert.equal(p.run('migrateCastVoices()'), 0);
  // Les nouvelles directions tiennent dans le champ (200 signes) et ne nomment pas de langue.
  for (const k of ['CAMILLE_VOICE_NOTE', 'ARTHUR_VOICE_NOTE']) {
    assert.ok(p.run(k).length <= 200, k);
    assert.doesNotMatch(p.run(k), /French/, k);
  }
});

test('le menu « Sa voix » d’un personnage : la hauteur de chaque voix, et les voix trop proches d’un animateur écartées', () => {
  const p = loadPanel();
  p.run(FAKE_DOM);
  p.run("render = () => {}; dlog = () => {}; store = () => {}; hostProfiles = []; loreProfiles = []; teamStore = {}; settings.uiLang = 'fr'; selChanged = () => {};" +
    DUO + "settings.cast[1].voice = 'Schedar'; castOpen = 'perso:arthur';" +
    "var __byId = (root, id) => __walk(root, (el) => el.attrs && el.attrs.id === id, [])[0];");
  p.run("var __sel = __byId(tabAnimateurs(), 'mdj-cast-1-voice'); var __opts = __tag(__sel, 'option');");
  const opts = J(p.run('__opts.map((o) => [o.value, __own(o), o.attrs.disabled !== undefined, o.attrs.selected !== undefined])'));
  const byVoice = Object.fromEntries(opts.map((o) => [o[0], o]));
  // L'ancienne voix d'Arthur se confond avec celle de Jeff : écartée, et le menu montre la voix automatique.
  assert.match(byVoice.Schedar[1], /^Schedar · posée, assez grave · proche de Jeff$/);
  assert.equal(byVoice.Schedar[2], true);
  assert.equal(byVoice.Schedar[3], false);
  assert.equal(byVoice[''][3], true);
  assert.match(byVoice[''][1], /^Automatique \(/);
  assert.equal(byVoice.Umbriel[2], true, 'la voix de Jeff elle-même');
  assert.equal(byVoice.Algenib[2], false);
  assert.equal(byVoice.Algenib[1], 'Algenib · rocailleuse, grave');
  // L'explication du menu dit pourquoi, et que la voix choisie avant n'est pas utilisée.
  const hints = J(p.run("__cls(tabAnimateurs(), 'tiphint').map(__own).join(' | ')"));
  assert.match(hints, /n’est pas proposée : un personnage ne doit pas sonner comme eux/);
  assert.match(hints, /Schedar, choisie avant, se confond avec la voix de Jeff : à l’antenne, c’est la voix automatique\./);
});
