'use strict';
// 2.72.0 (Luc, 14 décembre : « on va travailler sur les 6 propositions », dont le ménage des consignes envoyées à l'IA) :
// des consignes qui se contredisaient ou se répétaient d'une ligne à l'autre de la demande.
const test = require('node:test');
const assert = require('node:assert/strict');
const { loadBackground, loadPanel } = require('./helpers');

const PZ = { a: 'Fiche de Jeff.', b: 'Fiche de Laeti.', relation: 'Ils se connaissent depuis longtemps.' };
async function ask(extra) {
  const bg = loadBackground();
  await bg.run('writeAnnouncement(' + JSON.stringify(Object.assign({
    kind: 'interlude', host: 'Jeff', cohost: 'Laeti', hostGender: 'homme', cohostGender: 'femme', style: 'pince', cohostStyle: 'chaleureux',
    duo: true, turns: 4, lang: 'fr', next: 'Midnight City de M83', previous: 'Breezeblocks de alt-J', persona: PZ
  }, extra)) + ')');
  const body = bg.__calls[0].body;
  return { user: body.messages[0].content, system: body.system.map((x) => x.text).join('\n') };
}

test('FORMAT DUO ne redécrit pas A et B quand les deux ont une fiche (ils le sont dans la partie fixe)', async () => {
  const both = await ask({});
  assert.match(both.system, /A = Jeff, un homme, style /);
  assert.match(both.user, /FORMAT DUO : l'émission est animée à deux\. A = Jeff, B = Laeti\. Chacun garde/);
  assert.doesNotMatch(both.user, /FORMAT DUO[^\n]*style /);
  // Sans fiche pour B, la partie fixe ne parle que de A : FORMAT DUO présente toujours les deux.
  const one = await ask({ persona: { a: 'Fiche de Jeff.' } });
  assert.match(one.user, /FORMAT DUO : l'émission est animée à deux\. A = Jeff, un homme, style [^\n]*B = Laeti, une femme, style /);
});

test('la première ligne ne dit plus de quoi parler quand l’angle, le programme ou la conversation le dit', async () => {
  const plain = await ask({ duo: false, persona: {} });
  assert.match(plain.user, /Un mot sur le titre qu'on vient d'écouter ou sur son artiste, puis annonce le suivant\./);
  const angled = await ask({ duo: false, persona: {}, angle: 'Raconte comment le groupe est passé de l’échec au succès.' });
  assert.doesNotMatch(angled.user, /Un mot sur le titre qu'on vient d'écouter/);
  assert.match(angled.user, /^C'est une pause entre deux titres, sur un fond musical[^\n]*Le titre suivant est annoncé à la fin\./);
  const prog = await ask({ programme: ['Midnight City de M83', 'Breezeblocks de alt-J'] });
  assert.doesNotMatch(prog.user, /Un mot sur le titre qu'on vient d'écouter/);
  const over = await ask({ kind: 'talkover', duo: false, persona: {}, angle: 'Une vanne sur le style.' });
  assert.doesNotMatch(over.user, /Tu peux revenir d'un mot sur le titre précédent/);
  assert.match(over.user, /Le titre suivant est annoncé \(titre et artiste\)\./);
});

test('retour à la musique : plus de doublon avec le rappel des titres, ni de « jamais au milieu » contre les façons de dire l’heure', async () => {
  const withRecall = await ask({ chatMode: true, pivot: "l'un coupe court d'un mot et lance le titre", upcoming: ['Midnight City de M83', 'Breezeblocks de alt-J'] });
  const ret = withRecall.user.split('\n').find((l) => l.startsWith('RETOUR À LA MUSIQUE'));
  assert.ok(ret);
  assert.doesNotMatch(ret, /La conversation passe d'abord/, 'déjà dans TITRES À VENIR');
  assert.match(withRecall.user, /TITRES À VENIR[^\n]*La conversation passe d'abord/);
  assert.doesNotMatch(ret, /jamais au milieu/);
  const alone = await ask({ chatMode: true, pivot: "l'un coupe court d'un mot et lance le titre" });
  assert.match(alone.user, /RETOUR À LA MUSIQUE[^\n]*La conversation passe d'abord, et la musique ne revient qu'à la fin\./);
  // La façon de revenir « au milieu de la conversation » n'existe plus, et les façons de dire l'heure ou la station non plus.
  const p = loadPanel();
  assert.ok(!JSON.stringify(p.run('CHAT_PIVOTS')).includes('au milieu de la conversation'));
  assert.ok(!JSON.stringify(p.run('TIME_WAYS')).includes('au milieu'));
  assert.ok(!JSON.stringify(p.run('STATION_WAYS')).includes('au milieu'));
});

test('avec un spécialiste invité, B n’est plus décrit comme un complice de toujours, et pas d’exemple entre complices', async () => {
  const guest = { phase: 'arrivee', name: 'Karim', gender: 'homme', role: 'ingénieur du son de cinéma', away: 'Laeti', visits: 0 };
  const g = await ask({ guest, turns: 5 });
  assert.doesNotMatch(g.user, /deux complices qui se connaissent par cœur/);
  assert.match(g.user, /entre l'animateur et son invité/);
  assert.doesNotMatch(g.user, /Exemple du ton recherché/);
  assert.doesNotMatch(g.user, /Ils se chambrent, s'envoient des vannes gentilles/);
  // Un personnage de l'équipe (Camille…) reste un complice.
  const c = await ask({ guest: Object.assign({}, guest, { cast: true, name: 'Camille', gender: 'femme' }) });
  assert.match(c.user, /deux complices qui se connaissent par cœur/);
});

test('le ton de la musique ne promet plus de running gag (le dosage des fiches décide)', async () => {
  const bg = loadBackground();
  const tone = { prev: { label: 'calme', known: true, calm: true }, next: { label: 'joyeux', known: true, bright: true } };
  for (const duo of [true, false]) {
    const line = bg.run('toneLine(' + JSON.stringify({ kind: 'interlude', duo, tone }) + ')');
    assert.doesNotMatch(line, /running gags/);
  }
});
