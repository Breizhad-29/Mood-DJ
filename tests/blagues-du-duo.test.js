'use strict';
// 2.70.4 : question de Luc du 12 décembre (« est-ce que les modifications ne concernent que l'équipe livrée, ou
// l'ensemble des animateurs que les utilisateurs pourraient créer ? »). Les running gags et les munitions d'une fiche
// de duo sont reconnus sous d'autres titres, en gras ou en liste : la rotation (un par émission) et la protection de
// leurs mots marchent pour toutes les équipes.
const test = require('node:test');
const assert = require('node:assert/strict');
const { loadPanel } = require('./helpers');

const J = (x) => JSON.parse(JSON.stringify(x));
const gagsOf = (p, rel) => J(p.run('fileGags(' + JSON.stringify(rel) + ')'));

test('les running gags sous d’autres titres, en gras ou en liste', () => {
  const p = loadPanel();
  // Le format de l'équipe livrée marche toujours.
  assert.equal(p.run('fileGags(PRESET_JEFF_LAETI.duoRelation).length'), 3);
  // D'autres titres.
  assert.deepEqual(gagsOf(p, 'Ils se tutoient.\nBlagues récurrentes : la plante verte du studio ; le vélo crevé de Sam.'),
    ['la plante verte du studio', 'le vélo crevé de Sam']);
  assert.deepEqual(gagsOf(p, 'Private jokes: the broken coffee machine; the van that never starts.'),
    ['the broken coffee machine', 'the van that never starts']);
  // En gras, après un tiret.
  assert.deepEqual(gagsOf(p, '- **Running gags** : les chaussettes dépareillées ; le GPS qui parle breton.'),
    ['les chaussettes dépareillées', 'le GPS qui parle breton']);
  // En liste sous un titre seul.
  assert.deepEqual(gagsOf(p, 'Leurs blagues :\n- la plante verte du studio\n- le vélo crevé de Sam\n\nCe qu’ils ne font jamais : se couper la parole.'),
    ['la plante verte du studio', 'le vélo crevé de Sam']);
  // Un titre suivi de sa liste, mais avec du texte après les deux-points : les lignes à tiret suivantes sont d'autres
  // rubriques, pas des gags.
  assert.deepEqual(gagsOf(p, '- Running gags : la plante verte du studio\n- Qui taquine : Sam, sur les goûts d’Alex'),
    ['la plante verte du studio']);
  // Pas de titre : rien (l'IA lit quand même toute la relation).
  assert.deepEqual(gagsOf(p, 'Ils se chambrent sur la plante verte du studio.'), []);
  assert.deepEqual(gagsOf(p, 'Gagner une manche, c’est le jeu préféré d’Alex.'), []);
});

test('les mots de leurs blagues à eux sont protégés, quel que soit le titre', () => {
  const p = loadPanel();
  p.run("settings.duoRelation = 'Ils se tutoient.\\nWho teases: Sam, about the trombone.\\nBlagues récurrentes :\\n- la plante verte du studio\\n- le vélo crevé';");
  const words = J(p.run('[...privateJokeWords()]'));
  for (const w of ['trombone', 'plante', 'verte', 'studio', 'vélo', 'crevé']) assert.ok(words.includes(w), w + ' : ' + words.join(','));
  assert.ok(!words.includes('tutoient'), words.join(','));
});

test('l’infobulle de la relation du duo dit comment écrire les running gags', () => {
  const fs = require('node:fs');
  const ui = fs.readFileSync(require('node:path').join(__dirname, '..', 'mood-dj', 'mdj-ui-reglages.js'), 'utf8');
  assert.match(ui, /Leurs running gags : une ligne qui commence par « Running gags : »/);
});
