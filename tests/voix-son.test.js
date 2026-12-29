'use strict';
// 2.54 : le son de la voix (Naturel, Radio, Radio FM, Transistor) et la distance au micro (près, à sa place, de loin,
// en arrivant). La voix Gemini joue la position d'une réplique (indication de jeu de l'IA, dite en clair) ; la page
// (yt-bridge.js) traite le son de toute l'intervention : grain d'antenne, graves de proximité, pièce entendue de loin.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { loadPanel, loadBackground } = require('./helpers');

const J = (x) => JSON.parse(JSON.stringify(x));

// La chaîne de la voix de yt-bridge.js, isolée, sur un faux contexte audio qui note chaque réglage.
function loadVoiceChain() {
  const src = fs.readFileSync(path.join(__dirname, '..', 'mood-dj', 'yt-bridge.js'), 'utf8');
  const i = src.indexOf('  // ------------------------------------ son de la voix et distance au micro (2.54)');
  const j = src.indexOf('  function radioVolume() {');
  if (!(i > 0 && j > i)) throw new Error('repères de la chaîne de la voix introuvables');
  const param = (v) => {
    const p = { value: v, ev: [] };
    p.cancelScheduledValues = (t) => { p.ev.push(['cancel', t]); };
    p.setValueAtTime = (x, t) => { p.ev.push(['set', x, t]); p.value = x; };
    p.linearRampToValueAtTime = (x, t) => { p.ev.push(['ramp', x, t]); };
    return p;
  };
  const node = (extra) => Object.assign({ links: [], connect(n) { this.links.push(n); return n; } }, extra);
  const ctx = {
    sampleRate: 48000, currentTime: 10, destination: node({ name: 'destination' }),
    createBiquadFilter: () => node({ type: '', frequency: param(350), Q: param(1), gain: param(0) }),
    createGain: () => node({ gain: param(1) }),
    createConvolver: () => node({ buffer: null }),
    createWaveShaper: () => node({ curve: null, oversample: 'none' }),
    createDynamicsCompressor: () => node({ threshold: param(-24), knee: param(30), ratio: param(12), attack: param(0.003), release: param(0.25) }),
    createBufferSource: () => node({ buffer: null, loop: false, started: false, start() { this.started = true; } }),
    createBuffer: (ch, n) => ({ ch, n, data: Array.from({ length: ch }, () => new Float32Array(n)), getChannelData(k) { return this.data[k]; } })
  };
  const sb = { A: { ctx }, R: {}, Math, Object, String, Float32Array, noiseBuffer: () => ({ noise: true }), radioVolume: () => 1, blog: () => {} };
  vm.createContext(sb);
  vm.runInContext(src.slice(i, j) + '\nthis.api = { VOICE_SOUNDS, MIC_PLACES, voiceSetting, voiceApply, voiceSegs, driveCurve, radioChain, liveVoiceChain, buildVoiceChain };', sb);
  sb.api.ctx = ctx;
  sb.api.R = sb.R;
  return sb.api;
}

test('page : la chaîne de la voix, par défaut le traitement d’avant, et les quatre sons', () => {
  const v = loadVoiceChain();
  assert.equal(v.liveVoiceChain(), true);
  const V = v.R.v;
  // L'ordre : distance au micro (sec + pièce), puis l'antenne, jusqu'au volume général.
  assert.deepEqual([V.prox.links[0] === V.top, V.top.links[0] === V.farLp, V.farLp.links.includes(V.room), V.farLp.links.includes(V.dry), V.room.links[0] === V.wet], [true, true, true, true, true]);
  let n = V.mix;
  // 2.54.3 : le niveau de la distance après la compression (sinon elle remonte la voix lointaine).
  for (const k of ['hp', 'mud', 'warm', 'pres', 'air', 'lp', 'shaper', 'comp', 'makeup', 'limit', 'level', 'out']) { assert.equal(n.links[0], V[k], k); n = V[k]; }
  assert.equal(V.out.links[0], v.R.master);
  assert.equal(v.R.voiceIn, V.prox);
  assert.ok(V.noise.started && V.noise.loop);
  // Par défaut, exactement le traitement « radio » d'avant la 2.54.
  assert.deepEqual([V.hp.frequency.value, V.warm.gain.value, V.pres.gain.value, V.comp.threshold.value, V.comp.ratio.value, V.makeup.gain.value, V.shaper.curve],
    [90, 2, 3, -20, 3.5, 1.1, null]);
  assert.deepEqual([V.limit.threshold.value, V.limit.ratio.value], [0, 1]);
  // Radio FM : graves de proximité, présence, brillance, compression serrée, saturation.
  v.voiceApply(v.voiceSetting({ sound: 'fm' }), 20, 8);
  assert.deepEqual([V.warm.gain.value, V.pres.gain.value, V.air.gain.value, V.comp.ratio.value, V.makeup.gain.value], [4, 4.5, 3, 6, 1.6]);
  assert.ok(V.shaper.curve && V.shaper.curve.length === 2048);
  assert.deepEqual([V.limit.threshold.value, V.limit.ratio.value], [-2, 20]);
  // Naturel : rien (pas de compression, pas de saturation, filtres à plat).
  v.voiceApply(v.voiceSetting({ sound: 'naturel' }), 30, 8);
  assert.deepEqual([V.hp.frequency.value, V.warm.gain.value, V.pres.gain.value, V.air.gain.value, V.comp.ratio.value, V.makeup.gain.value, V.shaper.curve], [20, 0, 0, 0, 1, 1, null]);
  // Transistor : bande étroite (le coupe-haut sous la moitié de la fréquence d'échantillonnage) et souffle pendant la voix seulement.
  v.voiceApply(v.voiceSetting({ sound: 'transistor' }), 40, 5);
  assert.deepEqual([V.hp.frequency.value, V.lp.frequency.value], [380, 3400]);
  assert.deepEqual(J(V.noiseGain.gain.ev.filter((e) => e[2] >= 40)), [['set', 0, 40], ['ramp', 0.006, 40.15], ['set', 0.006, 45], ['ramp', 0, 45.4]]);
  // Son inconnu (ou nom hérité d'Object) : le traitement « radio ».
  assert.equal(v.voiceSetting({ sound: 'toString' }).sound, 'radio');
  assert.equal(v.voiceSetting(null).mic, 'normal');
});

test('page : près, loin, et l’entrée qui glisse de loin vers la place habituelle', () => {
  const v = loadVoiceChain();
  v.liveVoiceChain();
  const V = v.R.v;
  v.voiceApply(v.voiceSetting({ mic: 'pres' }), 10, 6);
  assert.deepEqual([V.prox.gain.value, V.wet.gain.value], [3, 0]);
  assert.deepEqual([V.farLp.frequency.value, V.level.gain.value], [20000, 1]);
  // 2.54.3 : trois éloignements. Par défaut, le fond du studio : moins de graves et d'aigus, l'air qui coupe les
  // aigus, et un niveau nettement plus bas après la compression. La pièce reste discrète (trop d'écho en 2.54.0).
  const far = (f) => { v.voiceApply(v.voiceSetting({ mic: 'loin', far: f }), 20, 6); return [V.prox.gain.value, V.top.gain.value, V.dry.gain.value, V.wet.gain.value, V.farLp.frequency.value, V.level.gain.value]; };
  assert.deepEqual(far(undefined), [-12, -10, 0.48, 0.2, 5500, 0.62]);
  assert.deepEqual(far(1), [-8, -7, 0.62, 0.16, 20000, 0.85]);
  assert.deepEqual(far(3), [-16, -14, 0.36, 0.24, 3200, 0.45]);
  assert.equal(v.voiceSetting({ mic: 'loin', far: 7 }).far, 2);
  for (const f of [1, 2, 3]) { const m = v.voiceSetting({ mic: 'loin', far: f }).from; assert.ok(m.wet <= 0.25 && m.dry > m.wet, 'pièce discrète ' + f); }
  assert.equal(V.room.buffer.n, 12000);
  // Entrée : la pièce s'efface et la voix revient en deux secondes et demie au plus.
  v.voiceApply(v.voiceSetting({ mic: 'entree' }), 30, 12);
  const wet = J(V.wet.gain.ev.filter((e) => e[2] >= 30));
  assert.deepEqual(wet, [['set', 0.2, 30], ['set', 0.2, 30.4], ['ramp', 0, 32.9]]);
  assert.deepEqual(J(V.level.gain.ev.filter((e) => e[0] === 'ramp' && e[2] >= 30)), [['ramp', 1, 32.9]]);
  assert.deepEqual(J(V.farLp.frequency.ev.filter((e) => e[0] === 'ramp' && e[2] >= 30)), [['ramp', 20000, 32.9]]);
  assert.ok(J(V.wet.gain.ev).some((e) => e[0] === 'cancel' && e[1] === 30));
  assert.deepEqual(J(V.prox.gain.ev.filter((e) => e[0] === 'ramp' && e[2] >= 30)), [['ramp', 0, 32.9]]);
  // Sortie (2.54.2) : à sa place, puis vers le loin sur les dernières secondes.
  v.voiceApply(v.voiceSetting({ mic: 'sortie' }), 50, 12);
  assert.deepEqual(J(V.wet.gain.ev.filter((e) => e[0] !== 'cancel' && e[2] >= 50)), [['set', 0, 50], ['set', 0, 59.2], ['ramp', 0.2, 61.7]]);
  assert.deepEqual(J(V.prox.gain.ev.filter((e) => e[0] === 'ramp' && e[2] >= 50)), [['ramp', -12, 61.7]]);
  // Une intervention courte : la sortie ne commence jamais avant 0,4 s.
  v.voiceApply(v.voiceSetting({ mic: 'sortie' }), 70, 1);
  assert.deepEqual(J(V.dry.gain.ev.filter((e) => e[0] === 'ramp' && e[2] >= 70)), [['ramp', 0.48, 71.2]]);
  // Saturation douce : bornée à ±1, croissante, et peu de gain sur une voix faible.
  const c = v.driveCurve(0.6);
  assert.equal(Math.round(c[0] * 1000), -1000);
  assert.equal(Math.round(c[c.length - 1] * 1000), 1000);
  for (let k = 1; k < c.length; k++) assert.ok(c[k] >= c[k - 1]);
  const mid = c.length / 2;
  assert.ok((c[mid + 10] - c[mid - 10]) / (20 * 2 / (c.length - 1)) < 2.5);
});

// 2.55.2 : une intervention en morceaux : chaque morceau a sa place, changée dans le silence qui les sépare.
test('page : une réplique de loin au milieu, une arrivée qui glisse pendant son morceau, un départ jusqu’à la fin du sien', () => {
  const v = loadVoiceChain();
  v.liveVoiceChain();
  const V = v.R.v;
  const set = v.voiceSetting({ sound: 'fm', far: 2, segs: [{ at: 0, dur: 2, mic: 'normal' }, { at: 2.28, dur: 1.5, mic: 'loin' }, { at: 4.06, dur: 3, mic: 'pres' }, { at: 7, dur: 'x' }] });
  assert.equal(set.mic, 'normal');
  assert.equal(set.segs.length, 3);
  v.voiceApply(set, 10, 7.06);
  v.voiceSegs(set, 10);
  const ev = (p) => J(p.ev.filter((e) => e[0] !== 'cancel').map((e) => [e[0], e[1], Math.round(e[2] * 100) / 100]));
  // Le niveau : normal, puis de loin (dans le silence, 50 ms avant le morceau), puis près du micro.
  assert.deepEqual(ev(V.level.gain).slice(-3), [['set', 1, 10], ['set', 0.62, 12.23], ['set', 1, 14.01]]);
  assert.deepEqual(ev(V.prox.gain).slice(-2), [['set', -12, 12.23], ['set', 3, 14.01]]);
  assert.equal(set.s, v.VOICE_SOUNDS.fm);
  // Une arrivée : du loin vers sa place pendant son morceau ; un départ : vers le loin jusqu'à la fin du sien.
  const glide = v.voiceSetting({ segs: [{ at: 0, dur: 4, mic: 'entree' }, { at: 4.28, dur: 2.5, mic: 'sortie' }] });
  v.voiceApply(glide, 20, 6.78);
  v.voiceSegs(glide, 20);
  const lvl = ev(V.level.gain).filter((e) => e[2] >= 20);
  assert.deepEqual(lvl.slice(-6), [['set', 0.62, 20], ['set', 0.62, 20.2], ['ramp', 1, 23.4], ['set', 1, 24.23], ['set', 1, 24.78], ['ramp', 0.62, 26.78]]);
});

test('IA : une réplique à distance seulement quand la demande le dit (2.55.2), et la consigne d’écriture de chaque position', () => {
  const bg = loadBackground();
  const rules = (o) => bg.run('emotionRules(' + JSON.stringify(Object.assign({ tags: true, emotion: 'expressif' }, o)) + ')');
  assert.match(rules({ mic: true }), /DISTANCE AU MICRO : une réplique dite loin du micro, en arrivant ou en partant ne vient que quand la demande le dit \(« DISTANCE AU MICRO, CETTE FOIS »\), et une seule\.[^\n]*\{close to the mic\}/);
  assert.doesNotMatch(rules({ mic: false }), /DISTANCE AU MICRO/);
  assert.doesNotMatch(rules({ mic: true, emotion: 'sobre' }), /DISTANCE AU MICRO/);
  assert.match(rules({ mic: true, emotion: 'intime' }), /seulement quand la demande le dit/);
  assert.doesNotMatch(rules({ mic: true, emotion: 'intime' }), /away from the mic/);
  // La consigne de cette intervention, avec le prénom de celui qui bouge, et ce qu'il faut écrire.
  const plan = (m, o) => bg.run('micPlanLines(' + JSON.stringify(Object.assign({ tags: true, mic: true, duo: true, host: 'Jeff', cohost: 'Laeti', micPlan: m }, o || {})) + ').join("\\n")');
  // 2.70.1 : plus de phrase toute faite à recopier (« J'arrive, j'arrive… voilà » revenait sans cesse).
  assert.match(plan({ cue: 'entree', who: 'B' }), /^DISTANCE AU MICRO, CETTE FOIS : Laeti \(B\) arrive au micro en parlant \(il revenait de [^)]+\)[^]*sa première réplique commence par \{coming up to the mic\}[^]*Pas de formule toute faite \(pas de « j'arrive, j'arrive »[^]*L'autre peut le remarquer/i);
  assert.match(plan({ cue: 'loin', who: 'A' }), /Jeff \(A\) lance une réplique depuis l'autre bout du studio[^]*\{away from the mic\}[^]*pas de « reviens au micro, on t'entend à peine »[^]*de retour au micro/);
  for (let i = 0; i < 20; i++) assert.doesNotMatch(plan({ cue: i % 2 ? 'entree' : 'sortie', who: 'A' }, { duo: i % 3 > 0 }), /« J'arrive, j'arrive… voilà »|« Je file en régie/);
  assert.match(plan({ cue: 'sortie', who: 'A' }), /Jeff \(A\) s'éloigne du micro en finissant : la DERNIÈRE réplique de l'intervention est la sienne, elle commence par \{walking away from the mic\}/);
  assert.match(plan({ cue: 'entree', who: 'B', guest: true }, { cohost: 'Camille' }), /Camille \(B\), l'invité, entre dans le studio et arrive au micro en parlant/);
  assert.match(plan({ cue: 'sortie', who: 'B', guest: true }, { cohost: 'Camille' }), /Camille \(B\), l'invité, repart en parlant : sa dernière réplique commence par \{walking away from the mic\}[^]*Ensuite, il n'est plus au micro : A finit seul/);
  assert.match(plan({ cue: 'entree', who: 'A' }, { duo: false }), /^DISTANCE AU MICRO, CETTE FOIS : tu arrives au micro en parlant[^]*Commence ton texte par \{coming up to the mic\}/);
  assert.equal(plan(null), '');
  assert.equal(plan({ cue: 'entree', who: 'A' }, { mic: false }), '');
  // Dans la demande, après les motifs.
  return bg.run("writeAnnouncement({ kind: 'interlude', host: 'Jeff', cohost: 'Laeti', duo: true, turns: 4, tags: true, mic: true, next: 'Tush de ZZ Top', micPlan: { cue: 'loin', who: 'B' } })").then(() => {
    assert.match(bg.__calls[0].body.messages[0].content, /DISTANCE AU MICRO, CETTE FOIS : Laeti \(B\) lance une réplique/);
  });
});

test('panneau : la position lue dans l’indication de jeu, dite en clair, et la distance de l’intervention', () => {
  const p = loadPanel();
  // Une heure fixe, en journée : la voix de nuit ne joue pas au hasard dans ce test.
  p.run('var __RealDate = Date; Date = class extends __RealDate { constructor(...a) { if (a.length) super(...a); else super(2026, 11, 2, 15, 0, 0); } static now() { return new __RealDate(2026, 11, 2, 15, 0, 0).getTime(); } };');
  const cue = (e) => p.run('micCue(' + JSON.stringify(e) + ')');
  assert.equal(cue('away from the mic, laughing'), 'loin');
  assert.equal(cue('shouting from across the studio'), 'loin');
  assert.equal(cue('coming up to the mic'), 'entree');
  assert.equal(cue('softly, close to the mic'), 'pres');
  assert.equal(cue('very excited'), '');
  assert.equal(cue('walking away from the mic, still laughing'), 'sortie');
  assert.equal(cue('fading off-mic'), 'sortie');
  // 2.54.2 : le vocabulaire de prise de son proposé par Luc.
  assert.match(p.run("micLine('away from the mic')"), /^\. Microphone placement for this line: distant, far-field, roomy and wet; about five metres away, at the far end of the studio, well off-mic; off-axis and muffled; thinner, loses low end, less presence; natural room ambience/);
  // 2.54.3 : l'éloignement choisi est dit à la voix.
  p.run('settings.micFar = 3;');
  assert.match(p.run("micLine('away from the mic')"), /out in the corridor, through the open studio door/);
  assert.match(p.run("micLine('coming up to the mic')"), /starts distant, far-field, roomy and off-axis \(out in the corridor/);
  assert.deepEqual(J(p.run("voiceOpts('loin')")), { sound: 'radio', mic: 'loin', far: 3 });
  p.run("settings.micFar = 'x';");
  assert.equal(p.run('micFar()'), 2);
  assert.match(p.run("micLine('close to the mic')"), /close-miked, intimate and dry/);
  assert.match(p.run("micLine('walking away from the mic')"), /starts close-miked, intimate and dry, then goes distant, far-field, roomy and wet: fading off-mic, receding into the distance/);
  assert.match(p.run("micLine('coming up to the mic')"), /starts distant, far-field[^]*ends close-miked, present and dry/);
  assert.equal(p.run("micLine('very excited')"), '');
  p.run("settings.micDistance = 'off';");
  assert.equal(p.run("micLine('away from the mic')"), '');
  assert.equal(p.run("micPlace({ sel: { moment: 'soiree' } }, 'interlude', [{ emotion: 'coming up to the mic' }], 'intime')"), 'normal');
  assert.deepEqual(J(p.run("voiceOpts('loin')")), { sound: 'radio', mic: 'normal', far: 2 });
  p.run("settings.micDistance = 'auto'; settings.voiceSound = 'fm';");
  assert.deepEqual(J(p.run("voiceOpts('loin')")), { sound: 'fm', mic: 'loin', far: 2 });
  p.run("settings.voiceSound = 'n importe quoi';");
  assert.equal(p.run("voiceOpts().sound"), 'radio');
  // La première réplique annonce une arrivée : toute l'intervention part de loin.
  assert.equal(p.run("micPlace({ sel: { moment: 'soiree' } }, 'interlude', [{ emotion: 'coming up to the mic' }, { emotion: '' }], 'expressif')"), 'entree');
  // Celui qui s'éloigne sur la dernière réplique : la fin de l'intervention part vers le loin.
  assert.equal(p.run("micPlace({ sel: { moment: 'soiree' } }, 'interlude', [{ emotion: '' }, { emotion: 'walking away from the mic' }], 'intime')"), 'sortie');
  // Ton intime, ou une confidence dite seul : près du micro.
  assert.equal(p.run("micPlace({ sel: { moment: 'soiree' } }, 'interlude', [{ emotion: '' }], 'intime')"), 'pres');
  assert.equal(p.run("micPlace({ sel: { moment: 'soiree' } }, 'talkover', [{ emotion: 'close to the mic' }], 'expressif')"), 'pres');
  // 2.55.2 : plus d'arrivée tirée au hasard par le son seul (elle est décidée avant l'écriture).
  for (let k = 0; k < 200; k++) assert.equal(p.run("micPlace({ sel: { moment: 'soiree' } }, 'interlude', [{ emotion: '' }], 'expressif')"), 'normal');
  // Une intervention d'un seul tenant dite de loin.
  assert.equal(p.run("micPlace({ sel: { moment: 'soiree' } }, 'talkover', [{ emotion: 'away from the mic' }], 'expressif')"), 'loin');
});

// Un WAV minuscule (en-tête + un peu de silence), en base64.
function tinyWav() {
  const n = 2400;
  const b = Buffer.alloc(44 + n * 2);
  b.write('RIFF', 0); b.writeUInt32LE(36 + n * 2, 4); b.write('WAVE', 8); b.write('fmt ', 12); b.writeUInt32LE(16, 16);
  b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22); b.writeUInt32LE(24000, 24); b.writeUInt32LE(48000, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34);
  b.write('data', 36); b.writeUInt32LE(n * 2, 40);
  return b.toString('base64');
}

test('à l’antenne : la voix reçoit la position de la réplique, la page le son et la distance', async () => {
  const p = loadPanel();
  p.run("var __tts = []; var __rpc = []; var __replies = []; claude = async (action, payload) => {" +
    " if (action === 'gemini-tts') { __tts.push(JSON.parse(JSON.stringify(payload))); return { b64: " + JSON.stringify(tinyWav()) + " }; }" +
    " if (action === 'announce') { __pay = JSON.parse(JSON.stringify(payload)); return __replies.shift() || 'Bonsoir.'; } return {}; }; var __pay = null;" +
    "factsFor = async () => ({ text: 'Le titre a été écrit en une nuit.', src: 'wiki' }); genreFacts = async () => ({ title: 'Rock', text: 'Le rock.' }); weatherLine = async () => '';" +
    "speak = async () => {}; call = async (m, ...a) => { __rpc.push([m, a.slice(1)]); return { ok: true }; }; callSafe = async () => ({ ok: true }); store = () => {}; toldCache = {}; airJournal = []; wikiCache = {}; airLog = { gag: '', chat: [], topics: {} };" +
    "Object.assign(settings, { radio: true, programme: false, claudeAnnounce: true, radioFreq: 'every', rhythm: 'regulier', guestFreq: 0, hostPicks: 0, loreLevel: 0, voiceEngine: 'gemini', hostName: 'Alex', emotion: 'expressif', voiceSound: 'fm', micDistance: 'auto', duo: false });" +
    "hasKey = true; hasGemini = true; settings.talkMix = { titres: 0, anecdotes: 0, discussions: 0, jeux: 0, bavardage: 100 };" +
    // 2.55.2 : pas de plan de distance tiré au hasard ici : la réplique de loin vient du texte.
    "micPlanFor = () => null;" +
    "var __t = (k) => ({ key: 'k' + k, title: 'Titre ' + k, artist: 'Artiste ' + k, energy: 3 });" +
    "var __s = { id: 's1', sel: clone(DEFAULT_SEL), queue: [], played: [], lastLines: [], startedAt: Date.now(), transitions: 3 };");
  p.run("__replies.push('{away from the mic, laughing} Je suis encore à la console, mais je vous entends ! On enchaîne.');");
  const ann = await p.run("prepareAnnouncement(__s, 'interlude', __t(1), __t(2), Date.now() + 6e4, {})");
  // L'IA a reçu la consigne de distance ; la voix, la position en clair.
  assert.equal(p.run('__pay.mic'), true);
  const tts = J(p.run('__tts'));
  assert.equal(tts.length, 1);
  assert.match(tts[0].turns[0].style, /Delivery for this line: away from the mic, laughing\. Microphone placement for this line: distant, far-field, roomy and wet/);
  // Seul au micro, sans plan : la réplique de loin de l'IA est gardée (hors de la pause de 20 minutes) ; toute
  // l'intervention est dite de loin.
  assert.equal(ann.mic, 'loin');
  assert.equal(ann.micStaged, true);
  // La page reçoit le son choisi et la distance de l'intervention.
  await p.run('sayIt')(ann);
  const play = J(p.run("__rpc.filter((r) => r[0] === 'playVoice')"));
  assert.equal(play.length, 1);
  assert.deepEqual(play[0][1][0], { sound: 'fm', mic: ann.mic, far: 2 });
  // Distance coupée : aucune consigne à l'IA, et la page garde l'animateur à sa place.
  p.run("settings.micDistance = 'off'; __tts = []; __rpc = []; __replies.push('{away from the mic} Encore moi.');");
  const ann2 = await p.run("prepareAnnouncement(__s, 'interlude', __t(2), __t(3), Date.now() + 6e4, {})");
  assert.equal(p.run('__pay.mic'), false);
  assert.doesNotMatch(J(p.run('__tts'))[0].turns[0].style, /Microphone placement/);
  await p.run('sayIt')(ann2);
  assert.deepEqual(J(p.run("__rpc.filter((r) => r[0] === 'playVoice')"))[0][1][0], { sound: 'fm', mic: 'normal', far: 2 });
});

// 2.60.0 : la voix est traitée à l'avance, hors temps réel : la même chaîne, construite dans un autre contexte
// audio (sa propre fréquence d'échantillonnage), sans toucher à la chaîne en direct de la page.
test('page : la chaîne de la voix se construit aussi dans un contexte hors temps réel', () => {
  const v = loadVoiceChain();
  const off = Object.assign({}, v.ctx, { sampleRate: 32000 });
  const V = v.buildVoiceChain(off);
  assert.equal(V.sr, 32000);
  assert.equal(v.R.v, undefined, 'la chaîne en direct n’est pas construite');
  v.voiceApply(v.voiceSetting({ sound: 'naturel' }), 0, 5, V);
  // Le coupe-haut ne dépasse jamais la moitié de la fréquence d'échantillonnage du contexte où il vit.
  assert.equal(V.lp.frequency.value, 15800);
  assert.equal(V.farLp.frequency.value, 15800);
  assert.equal(V.noise.started, false, 'le souffle démarre avec le rendu, pas avant');
  assert.equal(v.radioChain(), true);
  assert.ok(v.R.master && v.R.voiceOut && v.R.bedGain && v.R.jingleGain);
  assert.equal(v.R.voiceIn, undefined, 'les sorties de l’animateur n’allument plus la chaîne en direct');
});
