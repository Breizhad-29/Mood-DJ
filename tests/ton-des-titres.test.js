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
  // Entre deux titres doux : la voix est posée (consigne TON DE LA MUSIQUE), mais le ton des répliques reste, pour
  // que les vannes entre eux se jouent (2.70.3 ; en 2.70.2, « sobre »).
  assert.equal(emo('soiree', 'interlude', doux, doux), 'expressif');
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
  const il = line({ kind: 'interlude', duo: true, tone: { prev: doux, next: joyeux } });
  assert.match(il, /^TON DE LA MUSIQUE : le titre qui vient de finir est calme, mélancolique ; celui qui arrive est enlevé, joyeux\. Commencez dans le ton du titre qui s’achève \(à voix posée mais vivante, au volume d’une conversation normale, avec des intonations : jamais chuchotée ni monocorde, sans crier ni s’exclamer fort ; les vannes et les piques restent les bienvenues, avec des sourires et de petits rires\), puis laissez le ton aller vers celui du titre qui arrive \(de l’entrain, jamais mornes\)/);
  assert.match(il, /Le ton de la musique règle la façon de dire, pas l’envie de blaguer : leurs vannes entre eux et leurs piques ont leur place après un titre doux comme après un titre joyeux\.$/);
  // 2.72.0 : un seul animateur, la phrase au singulier.
  assert.match(line({ kind: 'interlude', tone: { prev: doux, next: joyeux } }), /Commence dans le ton[^]*puis laisse le ton[^]*l’humour et les petites piques ont leur place/);
  assert.match(line({ kind: 'talkover', tone: { prev: joyeux, next: doux } }), /la voix passe sur le début du titre qui arrive, calme, mélancolique : son ton suit ce titre \(à voix posée/);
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

test('2.70.3 : leurs blagues restent, même entre deux titres doux', () => {
  // La consigne sur l'ambiance laisse les vannes entre animateurs.
  const bg = loadBackground();
  assert.match(String(bg.run('writeAnnouncement')), /Les vannes entre animateurs restent permises, y compris sur leurs goûts/);
  // Les mots de leurs blagues à eux ne sont jamais mis au repos d'une émission à l'autre.
  const p = loadPanel();
  p.run("settings.duoRelation = 'Comment ils se parlent : tutoiement.\\nQui taquine : Jeff souvent ; Laeti avec ses munitions : l’accoutrement, le chewing-gum.\\nRunning gags, un seul par émission : l’accoutrement ; le compteur de cafés.';");
  const t0 = Date.now() - 3 * 3600e3;
  p.run('airJournal = ' + JSON.stringify([
    { t: t0, sid: 'avant', idea: 'l’accoutrement de Jeff, le camion' },
    { t: t0 + 1, sid: 'avant', idea: 'encore l’accoutrement, et le camion' },
    { t: t0 + 2, sid: 'avant', idea: 'le compteur de cafés, les cafés de Laeti' },
    { t: t0 + 3, sid: 'avant', idea: 'les cafés du matin' }
  ]) + ';');
  const words = J(p.run("prevShowWords({ id: 'maintenant', startedAt: Date.now() }, Date.now(), new Set())"));
  assert.ok(words.includes('camion'), words.join(','));
  assert.ok(!words.includes('accoutrement') && !words.includes('cafés'), 'leurs blagues à eux : ' + words.join(','));
});
