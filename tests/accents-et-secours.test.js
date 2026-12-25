'use strict';
// 2.77.6 : d'après le journal de Luc du 25 décembre (12 h 09). Un animateur a changé de voix et pris l'accent québécois :
// son style (Rock) était le seul à ne pas nommer la langue, et Flash TTS, surchargé une seconde, avait laissé la place à
// Flash-Lite TTS pour trente minutes. Demande de Luc : l'accent précisé dans toutes les langues, une voix de secours plus
// rare, et plus stable.
const test = require('node:test');
const assert = require('node:assert/strict');
const { loadPanel, loadBackground } = require('./helpers');

const J = (x) => JSON.parse(JSON.stringify(x));
const FLASH = 'gemini-3.8-flash-tts';
const LITE = 'gemini-3.8-flash-lite-tts';
const BUSY = 'Gemini : ' + FLASH + ' is currently experiencing high demand. Please try again later. (code 503).';
const wav = (n) => {
  const b = Buffer.alloc(44 + n * 2);
  b.write('RIFF', 0); b.writeUInt32LE(36 + n * 2, 4); b.write('WAVE', 8); b.write('fmt ', 12); b.writeUInt32LE(16, 16);
  b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22); b.writeUInt32LE(24000, 24); b.writeUInt32LE(48000, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34);
  b.write('data', 36); b.writeUInt32LE(n * 2, 40);
  return b.toString('base64');
};
// __fail : les réponses de Flash TTS, l'une après l'autre (un message d'erreur, ou '' pour une voix). __waits : les attentes.
const STUDIO = "var __asked = []; var __fail = []; var __waits = []; var __logs = []; var __toasts = []; var __wav = '" + wav(2400) + "';" +
  "claude = async (action, payload) => { if (action === 'announce') return settings.duo ? 'A: {laughing} Bonsoir, on lance la suite.\\nB: {excited} Et quelle suite !\\nA: {softly} Allez !' : '{laughing} Bonsoir, on lance la suite.';" +
  " if (action === 'gemini-tts') { __asked.push(JSON.parse(JSON.stringify(payload))); const why = payload.model === '" + FLASH + "' ? __fail.shift() : ''; if (why) throw new Error(why); return { b64: __wav, cle: 'payante' }; } return {}; };" +
  "flashRetryWait = async (ms) => { __waits.push(ms); };" +
  "factsFor = async () => ({ text: '', src: '' }); genreFacts = async () => null; weatherLine = async () => ''; dlog = (a, b, c) => __logs.push([b, c]); toast = (m) => __toasts.push(isRaw(m) ? m.raw : String(m));" +
  "Object.assign(settings, { radio: true, programme: false, claudeAnnounce: true, radioFreq: 'every', rhythm: 'regulier', guestFreq: 0, hostPicks: 0, loreLevel: 0, voiceEngine: 'gemini', duo: true, micDistance: 'off', emotion: 'expressif', hostName: 'Alex', hostStyle: 'rock', cohostName: 'Sam', geminiModel: '" + FLASH + "', uiLang: 'fr' });" +
  "hasKey = true; hasGemini = true; hasGemini1 = true; airJournal = []; store = () => {};" +
  "var __t = (k) => ({ key: 'k' + k, title: 'Titre ' + k, artist: 'Artiste ' + k, energy: 3 });" +
  "var __s = { id: 's1', sel: clone(DEFAULT_SEL), queue: [], played: [], lastLines: [], startedAt: Date.now(), transitions: 3 };";
const models = (p) => J(p.run('__asked')).map((x) => x.model);
const say = (p, k, lead) => p.run("prepareAnnouncement(__s, 'interlude', __t(" + k + "), __t(" + (k + 1) + "), Date.now() + " + lead + ')');

test('l’accent en tête de chaque direction de voix : tous les styles, toutes les langues, animateurs, invités et personnages', () => {
  const p = loadPanel();
  p.run(STUDIO);
  // Chaque style nomme la langue : c'est ce mot qui est remplacé dans les autres langues.
  for (const [k, v] of Object.entries(J(p.run('GEMINI_STYLES')))) assert.match(v, /\bFrench\b/, k);
  for (const [lang, , region] of J(p.run('RADIO_LANG_LIST'))) {
    p.run("settings.radioLang = '" + lang + "';");
    const [adj, accent] = J(p.run("ACCENTS['" + region + "']"));
    assert.match(accent, /^native .+, .+ (accent|pronunciation)$/, region);
    const gv = J(p.run('geminiVoices()'));
    for (const st of [gv.styleA, gv.styleB]) {
      assert.ok(st.startsWith(accent + '; '), region + ' : ' + st);
      assert.ok(st.includes(adj + ' '), region + ' : ' + st);
      if (lang !== 'fr') assert.doesNotMatch(st, /French/, region);
    }
    assert.ok(p.run("guestDirection({ style: 'erudit', voice: 'Gacrux' }, null, false)").startsWith(accent + '; '), region);
    assert.ok(p.run("guestDirection({ voice: 'Gacrux', style: 'chaleureux' }, castView(castClean({ name: 'Lou' })), false)").startsWith(accent + '; '), region);
  }
  p.run("settings.radioLang = 'en';");
  assert.match(p.run('geminiVoices().styleA'), /General American accent; raw passionate American rock radio host/);
  // Un accent écrit par l'auditeur dans la direction de la voix a le dernier mot.
  p.run("settings.radioLang = 'fr'; settings.hostVoiceNote = 'accent marseillais, voix grave';");
  assert.equal(p.run('geminiVoices().styleA'), p.run('GEMINI_STYLES.rock') + '; accent marseillais, voix grave');
  assert.match(p.run('geminiVoices().styleB'), /^native speaker from France/);
});

test('les textes : la variété de la langue est dite à l’IA', async () => {
  const p = loadPanel();
  p.run(STUDIO + "var __pay = null; var __c = claude; claude = async (a, x) => { if (a === 'announce') __pay = x; return __c(a, x); };");
  await say(p, 1, 6e4);
  assert.deepEqual([p.run('__pay.lang'), p.run('__pay.accent')], ['fr', 'fr-FR']);
  const bg = loadBackground();
  assert.match(bg.run("radioLangRule('fr', 'fr-FR')"), /VARIÉTÉ DE LA LANGUE : le français de France, mots/);
  assert.match(bg.run("radioLangRule('en', 'en-US')"), /VARIÉTÉ DE LA LANGUE : l'anglais américain, mots/);
  assert.doesNotMatch(bg.run("radioLangRule('it', 'it-IT')"), /VARIÉTÉ/);
});

test('Flash TTS surchargé : réessayé quelques secondes plus tard, sans voix de secours', async () => {
  const p = loadPanel();
  p.run(STUDIO + '__fail = [' + JSON.stringify(BUSY) + ', ' + JSON.stringify(BUSY) + ", ''];");
  const ann = await say(p, 1, 6e4);
  assert.deepEqual(models(p), [FLASH, FLASH, FLASH]);
  assert.deepEqual(J(p.run('__waits')), [4000, 8000]);
  assert.match(ann.info, /Gemini en duo \(/);
  assert.deepEqual(J(p.run('__toasts')), [], 'rien à dire : la voix habituelle est là');
});

test('toujours surchargé, ou plus le temps : Flash-Lite pour cette intervention seulement', async () => {
  const p = loadPanel();
  p.run(STUDIO + '__fail = Array(9).fill(' + JSON.stringify(BUSY) + ');');
  const ann = await say(p, 1, 6e4);
  assert.deepEqual(models(p), [FLASH, FLASH, FLASH, FLASH, LITE, LITE, LITE]);
  assert.deepEqual(J(p.run('__waits')), [4000, 8000, 15000]);
  assert.match(ann.info, /Flash-Lite en duo, 3 morceaux/);
  assert.equal(p.run('flashUp()'), true, 'pas de bascule de trente minutes');
  assert.match(J(p.run('__toasts')).join('\n'), /Flash TTS est surchargé\. Flash-Lite TTS le remplace pour cette fois\./);
  // L'intervention suivante réessaie Flash TTS ; plus que 15 s : pas de nouvel essai, et le message n'est pas redit.
  p.run('__asked = []; __waits = [];');
  await say(p, 2, 15000);
  assert.deepEqual(models(p), [FLASH, LITE, LITE, LITE]);
  assert.deepEqual(J(p.run('__waits')), []);
  assert.equal(J(p.run('__toasts')).length, 1);
  p.run("__asked = []; __fail = [];");
  await say(p, 3, 6e4);
  assert.deepEqual(models(p), [FLASH]);
});

test('ce qui est une surcharge, et ce qui met Flash TTS de côté trente minutes', async () => {
  const p = loadPanel();
  p.run(STUDIO);
  const gone = (m) => p.run('flashGone(new Error(' + JSON.stringify(m) + '))');
  assert.equal(gone(BUSY), false);
  assert.equal(gone('Gemini ne répond pas (45 s)'), true);
  assert.equal(gone('La clé Gemini gratuite a atteint sa limite du jour : elle se recharge sous 24 heures.'), true);
  assert.equal(gone('Les deux clés Gemini sont à sec. La gratuite a atteint sa limite du jour (elle se recharge sous 24 heures). La payante : ' + BUSY), false);
  // Un nouvel essai resté sans réponse, juste après une surcharge : pas une panne.
  p.run('__fail = [' + JSON.stringify(BUSY) + ", 'délai dépassé'];");
  await say(p, 1, 6e4);
  assert.deepEqual(models(p), [FLASH, FLASH, LITE, LITE, LITE]);
  assert.equal(p.run('flashUp()'), true);
});

test('la voix de secours : une consigne courte, la même à chaque réplique d’un animateur', async () => {
  const p = loadPanel();
  p.run(STUDIO + "flashDownUntil = Date.now() + 6e5; settings.hostVoiceNote = 'calm, measured pace, slightly low voice, audible smile, a beat of silence before the punchline';");
  await say(p, 1, 6e4);
  const asked = J(p.run('__asked'));
  const styles = asked.map((x) => x.turns[0].style);
  assert.equal(styles.length, 3);
  assert.equal(styles[0], styles[2], 'le même animateur, la même consigne');
  assert.equal(styles[0], 'native speaker from France, standard metropolitan French accent; raw passionate French rock radio host, gritty, confident; calm, measured pace, slightly low voice');
  assert.match(styles[1], /^native speaker from France/);
  assert.ok(asked.every((x) => x.style === x.turns[0].style && !('lite' in x.turns[0])));
  // Avec Flash TTS, la direction reste entière.
  p.run('flashDownUntil = 0; __asked = [];');
  await say(p, 2, 6e4);
  assert.match(J(p.run('__asked'))[0].turns[0].style, /Delivery for this line: laughing/);
  assert.ok(J(p.run('__asked'))[0].turns.every((t) => !('lite' in t)));
  // Le ton de l'émission, et un déplacement au micro.
  assert.match(p.run("liteDirection(geminiVoices().styleA, 'dechaine', 'entree')"), /; very high energy; walking up to the microphone while talking$/);
  assert.equal(p.run("liteDirection('voix douce. Delivery for this line: laughing')"), 'voix douce');
  for (const st of Object.keys(p.run('GEMINI_STYLES'))) {
    p.run("settings.hostStyle = '" + st + "';");
    assert.ok(p.run("liteDirection(geminiVoices().styleA, 'pose')").length <= 230, st);
  }
});

test('le bilan de fin, dit par un seul animateur : Flash-Lite si Flash TTS est surchargé, plus la voix de l’ordinateur', async () => {
  const p = loadPanel();
  p.run(STUDIO + 'settings.duo = false; __fail = [' + JSON.stringify(BUSY) + '];');
  const r = await p.run("askVoice([{ speaker: 'A', text: 'Bonsoir.', style: geminiVoices().styleA }], 'Puck', 'Kore', 0)");
  assert.equal(r.used, LITE);
  assert.deepEqual(models(p), [FLASH, LITE]);
  assert.equal(p.run('voiceModel()'), FLASH);
});
