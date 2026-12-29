'use strict';
// 2.70.8 : retour de Luc du 13 décembre, après un essai en Concentration sur des titres calmes : « ils parlaient
// calmement, mais peut-être un peu trop : une diction beaucoup trop morne pour être naturel », et « un invité qui a
// commencé son discours par un chuchotement ». Son choix : « posé et calme, plutôt que ça » (calme mais vivant).
const test = require('node:test');
const assert = require('node:assert/strict');
const { loadPanel, loadBackground } = require('./helpers');

const J = (x) => JSON.parse(JSON.stringify(x));
// 2.74.1 : ces tests dépendaient de l'heure réelle (après 23 h, le mode Auto passe en intime) : l'horloge du panneau est
// fixée à 15 h.
const AFTERNOON = "var __RD = Date; Date = function (...a) { return a.length ? new __RD(...a) : new __RD(2026, 11, 14, 15, 0); };" +
  'Date.now = () => new __RD(2026, 11, 14, 15, 0).getTime(); Date.UTC = __RD.UTC; Date.parse = __RD.parse; Date.prototype = __RD.prototype;';
const panel = () => { const p = loadPanel(); p.run(AFTERNOON); return p; };

test('le niveau calme du mode Auto est « posé », plus « sobre »', () => {
  const p = panel();
  p.run("settings.emotion = 'auto'; settings.hostStyle = 'decale';");
  const emo = (moment, prev, next, ev, mood) => p.run('emotionFor(' + JSON.stringify({ sel: { moment, mood: mood || '', energy: 2 } }) + ", 'interlude', " + JSON.stringify(prev) + ', ' + JSON.stringify(next) + ', ' + JSON.stringify(ev || {}) + ')');
  const calme = { energy: 2 };
  // Le cas du 13 décembre : Concentration, des titres calmes.
  for (const m of ['concentration', 'travail', 'detente', 'matinee']) assert.equal(emo(m, calme, calme), 'pose', m);
  assert.equal(emo('soiree', calme, calme, {}, 'melancolique'), 'pose', 'une humeur mélancolique aussi');
  // Un invité qui arrive monte d'un cran, comme avant ; le coucher reste intime.
  assert.equal(emo('concentration', calme, calme, { guestPhase: 'arrivee' }), 'expressif');
  assert.equal(emo('coucher', calme, calme), 'intime');
  // 2.71.0 : « Posé » est aussi un réglage fixe, à la place de « Sobre » ; qui avait choisi Sobre passe en Posé.
  p.run("settings.emotion = 'pose';");
  assert.equal(emo('fete', { energy: 5 }, { energy: 5 }), 'pose');
  p.run("settings.emotion = 'sobre';");
  assert.equal(p.run('emotionSetting()'), 'pose');
  assert.equal(emo('fete', { energy: 5 }, { energy: 5 }), 'pose');
  assert.deepEqual(JSON.parse(JSON.stringify(p.run('EMO_SETTINGS'))), ['auto', 'pose', 'intime', 'expressif', 'dechaine']);
  assert.equal(p.run("EMO_NAMES.pose"), 'posé');
});

test('la consigne du ton posé : vivant, au volume d’une conversation, jamais chuchoté', () => {
  const bg = loadBackground();
  const rules = (o) => bg.run('emotionRules(' + JSON.stringify(Object.assign({ tags: true }, o)) + ')');
  const pose = rules({ emotion: 'pose', sfx: true, mic: true, sing: true });
  assert.match(pose, /TON POSÉ : un moment calme, des animateurs posés mais bien vivants/);
  assert.match(pose, /Jamais morne, monocorde ni endormi, jamais chuchoté ni tout bas : le volume d'une conversation normale\./);
  assert.match(pose, /TON DE CHAQUE RÉPLIQUE[^\n]*\{warm and smiling\}/, 'un ton par réplique, comme en expressif');
  assert.match(pose, /jamais \{whispering\}, \{softly\} ni \{close to the mic\}/);
  assert.doesNotMatch(pose, /BRUITAGES/, 'pas de bruitages dans un moment calme');
  assert.match(pose, /DISTANCE AU MICRO[^\n]*reste au micro\.$/m, 'pas de confidence collée au micro');
  assert.match(pose, /fredonner, à voix normale, avec \{humming\}/);
  // Sobre ne change pas ; en expressif, plus d'exemple de chuchotement, et jamais pour un invité.
  assert.match(rules({ emotion: 'sobre' }), /deux fois au plus/);
  const expr = rules({ emotion: 'expressif' });
  assert.doesNotMatch(expr, /whispering/);
  assert.match(expr, /Jamais de chuchotement pour un invité ou un personnage, ni pour commencer une intervention\./);
  // Après un titre doux : posée, mais vivante.
  const doux = { label: 'calme', known: false, calm: true, bright: false };
  assert.match(bg.run('toneLine(' + JSON.stringify({ kind: 'interlude', tone: { prev: doux, next: doux } }) + ')'), /à voix posée mais vivante, au volume d’une conversation normale, avec des intonations : jamais chuchotée ni monocorde/);
});

test('les indications de chuchotement retirées', () => {
  const p = panel();
  const nw = (e) => p.run('noWhisper(' + JSON.stringify(e) + ')');
  assert.equal(nw('whispering, conspiratorial'), 'conspiratorial');
  assert.equal(nw('softly, close to the mic'), '');
  assert.equal(nw('moved, almost a whisper'), 'moved');
  assert.equal(nw('in a hushed voice, amused'), 'amused');
  assert.equal(nw('soft-spoken and warm'), 'warm');
  assert.equal(nw('thoughtful, quietly amused'), 'thoughtful, amused');
  assert.equal(nw('warm and smiling'), 'warm and smiling');
  assert.equal(nw(''), '');
});

const wav = (n) => {
  const b = Buffer.alloc(44 + n * 2);
  b.write('RIFF', 0); b.writeUInt32LE(36 + n * 2, 4); b.write('WAVE', 8); b.write('fmt ', 12); b.writeUInt32LE(16, 16);
  b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22); b.writeUInt32LE(24000, 24); b.writeUInt32LE(48000, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34);
  b.write('data', 36); b.writeUInt32LE(n * 2, 40);
  return b.toString('base64');
};

test('à l’antenne, en Concentration : la voix posée, et un visiteur à voix normale', async () => {
  const p = panel();
  // L'équipe livrée et ses personnages, une clé Claude, le duo, des titres calmes ; un passage éclair forcé, pour avoir
  // un visiteur dans la même intervention.
  const text = 'A: {amused} On reste au calme.\\nB: {softly} Tranquille.\\nC: {whispering, conspiratorial} Je passe juste.\\nA: Allez, la suite.';
  p.run("var __asked = []; var __pays = []; var __wav = '" + wav(2400) + "';" +
    "claude = async (action, payload) => { if (action === 'announce') { __pays.push(payload); return '" + text + "'; }" +
    " if (action === 'gemini-tts') { __asked.push({ speakers: payload.turns.map((t) => t.speaker).join(''), styles: payload.turns.map((t) => t.style) }); return { b64: __wav, cle: '' }; } return {}; };" +
    "factsFor = async () => ({ text: '', src: '' }); genreFacts = async () => null; weatherLine = async () => ''; dlog = () => {}; toast = () => {}; store = () => {};" +
    "Object.assign(settings, teamPack('jefflaeti').settings, { team: 'jefflaeti', radio: true, programme: false, claudeAnnounce: true, radioFreq: 'every', rhythm: 'regulier', guestFreq: 0, hostPicks: 0, loreLevel: 0, emotion: 'auto'," +
    " voiceEngine: 'gemini', duo: true, micDistance: 'off', geminiModel: 'gemini-3.8-flash-tts', aiPower: 'normal', chat: 'off', uiLang: 'fr', castGuests: true });" +
    "hasKey = true; hasClaude = true; hasGemini = true; hasGemini1 = true; hasGemini2 = false; airJournal = []; learn.guests = {};" +
    "var __t = (k) => ({ key: 'k' + k, title: 'Titre ' + k, artist: 'Artiste ' + k, energy: 2 });" +
    "var __s = { id: 's1', sel: Object.assign(clone(DEFAULT_SEL), { moment: 'concentration', energy: 2 }), queue: [], played: [__t(1), __t(2), __t(3)], lastLines: [], startedAt: Date.now(), transitions: 3 };" +
    'Math.random = () => 0;');
  const ann = await p.run("prepareAnnouncement(__s, 'interlude', __t(3), __t(4), Date.now() + 6e4)");
  assert.equal(J(p.run('__pays[0]')).emotion, 'pose');
  assert.ok(ann.audio);
  const styles = [].concat(...J(p.run('__asked')).map((x) => x.styles));
  assert.equal(styles.length, 4);
  // Les animateurs : la direction du ton posé, sur chaque réplique ; leurs indications gardées, sans chuchotement.
  for (const i of [0, 1, 3]) assert.match(styles[i], /calm but alive and engaged, never flat, monotone or sleepy, never whispering/);
  assert.match(styles[0], /Delivery for this line, calm but alive: amused/);
  assert.doesNotMatch(styles[1], /softly/, '« softly » retiré');
  // Le visiteur : sa voix à lui, à volume normal, son indication sans chuchotement.
  assert.match(styles[2], /a guest visiting the studio/);
  assert.match(styles[2], /Speaks at a normal conversational volume, clear and present, never whispering or hushed/);
  assert.match(styles[2], /calm but alive: conspiratorial/);
  assert.doesNotMatch(styles[2], /whispering,/);
});

test('Annaëlle : sa direction de voix ne dit plus « low volume », chez qui l’a déjà aussi', () => {
  const p = panel();
  const note = () => p.run("settings.cast.find((c) => c.key === 'perso:annaelle').voiceNote");
  p.run("Object.assign(settings, teamPack('jefflaeti').settings, { team: 'jefflaeti' });");
  assert.doesNotMatch(note(), /low volume|soft,/);
  assert.match(note(), /quiet manner but normal speaking volume/);
  // Une équipe installée en 2.70.5 à 2.70.7 : mise à jour au démarrage ; retouchée par l'auditeur : gardée.
  p.run("settings.cast.find((c) => c.key === 'perso:annaelle').voiceNote = ANNAELLE_OLD_NOTE;");
  assert.equal(p.run('migrateCastVoices()'), 1);
  assert.equal(note(), p.run('ANNAELLE_VOICE_NOTE'));
  p.run("settings.cast.find((c) => c.key === 'perso:annaelle').voiceNote = 'voix à moi';");
  assert.equal(p.run('migrateCastVoices()'), 0);
  assert.equal(note(), 'voix à moi');
});
