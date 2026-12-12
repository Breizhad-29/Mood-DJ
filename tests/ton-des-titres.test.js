'use strict';
// 2.70.2 : demande de Luc du 12 décembre. Les animateurs et les invités ne sont pas excités après un morceau calme ou
// doux, ni mornes après un morceau joyeux : le ton suit les titres, pas seulement le moment. Choix de Luc : le titre qui
// finit, puis le suivant (sur le début d'un titre, celui qui commence) ; l'énergie et les humeurs connues, et l'IA quand
// il en manque.
const test = require('node:test');
const assert = require('node:assert/strict');
const { loadPanel, loadBackground } = require('./helpers');

const J = (x) => JSON.parse(JSON.stringify(x));

test('le caractère d’un titre : énergie et humeurs', () => {
  const p = loadPanel();
  const tone = (t) => J(p.run('trackTone(' + JSON.stringify(t) + ')'));
  assert.deepEqual(tone({ energy: 3, flags: 'm' }), { calm: true, bright: false, label: 'énergie moyenne, mélancolique', known: true });
  assert.deepEqual(tone({ energy: 2, flags: '' }), { calm: true, bright: false, label: 'calme', known: false });
  assert.deepEqual(tone({ energy: 3, flags: 'jd' }), { calm: false, bright: true, label: 'énergie moyenne, joyeux, dansant', known: true });
  assert.deepEqual(tone({ energy: 5, flags: 'i' }), { calm: false, bright: true, label: 'qui envoie, instrumental', known: false });
  assert.deepEqual(tone({ energy: 3 }), { calm: false, bright: false, label: 'énergie moyenne', known: false });
  assert.equal(p.run('trackTone(null)'), null);
});

test('le niveau d’émotion suit le titre qui finit, puis celui qui commence', () => {
  const p = loadPanel();
  p.run("settings.emotion = 'auto'; settings.hostStyle = 'decale';");
  const emo = (moment, kind, prev, next, mood) => p.run('emotionFor(' + JSON.stringify({ sel: { moment, mood: mood || '', energy: 3 } }) + ", '" + kind + "', " + JSON.stringify(prev) + ', ' + JSON.stringify(next) + ', {})');
  const doux = { energy: 3, flags: 'm' };
  const joyeux = { energy: 4, flags: 'j' };
  const envoie = { energy: 5, flags: 'd' };
  // Pas excité après un titre doux, même en fête et avant un titre qui envoie.
  assert.equal(emo('fete', 'interlude', doux, envoie, 'motivant'), 'expressif');
  // Pas morne après un titre joyeux, même au travail.
  assert.equal(emo('travail', 'interlude', joyeux, { energy: 3 }), 'expressif');
  // Entre deux titres doux : posé.
  assert.equal(emo('soiree', 'interlude', doux, doux), 'sobre');
  // Sur le début d'un titre : c'est lui qui compte.
  assert.equal(emo('fete', 'talkover', envoie, doux), 'expressif', 'la voix sur le début d’un titre doux ne s’emballe pas');
  assert.equal(emo('travail', 'talkover', doux, joyeux), 'expressif', 'ni morne sur le début d’un titre joyeux');
  // Un titre qui envoie après un autre, en fête : déchaîné reste possible.
  assert.equal(emo('fete', 'interlude', envoie, envoie, 'motivant'), 'dechaine');
});

test('la demande dit le ton des titres et la courbe à suivre ; une humeur inconnue, l’IA s’y fie', async () => {
  const bg = loadBackground();
  const line = (o) => bg.run('toneLine(' + JSON.stringify(o) + ')');
  const doux = { label: 'calme, mélancolique', known: true, calm: true, bright: false };
  const joyeux = { label: 'enlevé, joyeux', known: true, calm: false, bright: true };
  const inconnu = { label: 'énergie moyenne', known: false, calm: false, bright: false };
  const il = line({ kind: 'interlude', tone: { prev: doux, next: joyeux } });
  assert.match(il, /^TON DE LA MUSIQUE : le titre qui vient de finir est calme, mélancolique ; celui qui arrive est enlevé, joyeux\. Commencez dans le ton du titre qui s’achève \(voix posées, pas d’exclamation ni d’éclat de rire\), puis laissez le ton aller vers celui du titre qui arrive \(de l’entrain, jamais mornes\)/);
  assert.match(line({ kind: 'talkover', tone: { prev: joyeux, next: doux } }), /la voix passe sur le début du titre qui arrive, calme, mélancolique : son ton suit ce titre \(voix posées/);
  assert.match(line({ kind: 'intro', tone: { prev: null, next: joyeux } }), /^TON DE LA MUSIQUE : le titre qui arrive est enlevé, joyeux/);
  assert.match(line({ kind: 'interlude', tone: { prev: inconnu, next: doux } }), /énergie moyenne \(Mood DJ ne connaît que son énergie : si tu connais ce titre, fie-toi à ce que tu sais de lui\)/);
  assert.equal(line({ kind: 'interlude' }), '');
  await bg.run("writeAnnouncement({ kind: 'interlude', host: 'Jeff', cohost: 'Laeti', duo: true, turns: 4, next: 'Tush de ZZ Top', tone: " + JSON.stringify({ prev: doux, next: joyeux }) + ' })');
  assert.match(bg.__calls[0].body.messages[0].content, /TON DE LA MUSIQUE : le titre qui vient de finir est calme, mélancolique/);
  // Le panneau l'envoie.
  const p = loadPanel();
  assert.match(String(p.run('prepareAnnouncement')), /tone: toneView\(prev, next\)/);
  assert.deepEqual(J(p.run("toneView({ energy: 2, flags: 'r' }, null)")), { prev: { label: 'calme, romantique', known: true, calm: true, bright: false }, next: null });
});

test('l’humeur des titres donnés par l’IA est gardée (sans appel en plus)', async () => {
  const bg = loadBackground();
  bg.run("callText = async () => ({ content: [{ type: 'tool_use', name: 'proposer_titres', input: { titres: [{ artiste: 'A', titre: 'B', energie: 2, annee: 1990, humeurs: 'mr' }] } }] });");
  const r = J(await bg.run("proposeTracks({ style: 'rock', count: 1 })"));
  assert.equal(r.tracks[0].flags, 'mr');
  assert.ok(bg.run('PLAYLIST_TOOL.input_schema.properties.titres.items.properties.humeurs'));
  assert.ok(bg.run('AUTO_TOOL.input_schema.properties.titres.items.properties.humeurs'));
  assert.ok(bg.run("PICK_SCHEMA.required.includes('humeurs')"));
  const p = loadPanel();
  assert.match(String(p.run('fetchClaudePool')), /flags: t\.flags \|\| ''/);
  assert.match(String(p.run('maybePlanPick')), /flags: r\.flags \|\| ''/);
});
