'use strict';
// 2.60.1 : le logo de Mood DJ, le sourire au casque (choisi par Luc parmi quatre propositions). Un dessin en pixels sur
// une grille de 16 × 16 : les icônes de la barre de Chrome (icons/), le bouton rond de YouTube Music, l'en-tête du
// panneau, de la télécommande et de la page des clés, et le dossier logo/ du dépôt. Ces tests vérifient que les quatre
// icônes déclarées existent à la bonne taille, et que tout le monde dessine le même casque.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { DIR, loadPanel, FAKE_DOM } = require('./helpers');

const manifest = JSON.parse(fs.readFileSync(path.join(DIR, 'manifest.json'), 'utf8'));

// Largeur et hauteur d'un PNG, lues dans son en-tête (bloc IHDR).
function pngSize(file) {
  const b = fs.readFileSync(file);
  assert.equal(b.toString('latin1', 1, 4), 'PNG', file + ' : pas un PNG');
  assert.equal(b.toString('latin1', 12, 16), 'IHDR', file);
  return [b.readUInt32BE(16), b.readUInt32BE(20)];
}

// Le tracé du casque, tel que le panneau le dessine.
function panelPath() {
  const p = loadPanel();
  return p.run('LOGO_D');
}
const pathIn = (text) => {
  const m = text.match(/viewBox="0 0 16 16"[^>]*>\s*(?:<title>[^<]*<\/title>\s*)?(?:<rect[^>]*\/>\s*)?<path fill="[^"]+" d="([^"]+)"/);
  return m ? m[1] : null;
};

test('les icônes déclarées existent, en 16, 32, 48 et 128 pixels', () => {
  assert.deepEqual(Object.keys(manifest.icons).sort((a, b) => a - b), ['16', '32', '48', '128']);
  for (const [size, rel] of Object.entries(manifest.icons)) {
    assert.deepEqual(pngSize(path.join(DIR, rel)), [Number(size), Number(size)], rel);
  }
  for (const [size, rel] of Object.entries(manifest.action.default_icon)) {
    assert.deepEqual(pngSize(path.join(DIR, rel)), [Number(size), Number(size)], rel);
  }
});

test('le panneau dessine le casque : 16 × 16 pixels nets, dans la couleur du texte', () => {
  const p = loadPanel();
  p.run(FAKE_DOM);
  const svg = p.run("icon('casque', 32)");
  assert.equal(svg.attrs.viewBox, '0 0 16 16');
  assert.equal(svg.attrs['shape-rendering'], 'crispEdges');
  assert.equal(svg.attrs.width, '32');
  assert.equal(svg.kids[0].attrs.fill, 'currentColor');
  assert.equal(svg.kids[0].attrs.d, p.run('LOGO_D'));
  // Que des carrés d'un pixel de haut, sur la grille : le dessin reste net agrandi deux fois.
  for (const r of p.run('LOGO_D').match(/M[^z]+z/g)) assert.match(r, /^M\d+ \d+h\d+v1h-\d+z$/);
});

test('la télécommande, la page des clés, les mentions légales et le dossier logo dessinent le même casque', () => {
  const d = panelPath();
  for (const rel of ['popup.html', 'options.html', 'legal.html', 'legal.en.html']) {
    assert.equal(pathIn(fs.readFileSync(path.join(DIR, rel), 'utf8')), d, rel);
  }
  for (const rel of ['mood-dj-logo.svg', 'mood-dj-logo-trait.svg']) {
    assert.equal(pathIn(fs.readFileSync(path.join(DIR, '..', 'logo', rel), 'utf8')), d, 'logo/' + rel);
  }
});

test('le bouton de YouTube Music et le guide portent le casque, plus le disque', () => {
  const ui = fs.readFileSync(path.join(DIR, 'mdj-ui.js'), 'utf8');
  const guide = fs.readFileSync(path.join(DIR, 'mdj-guide.js'), 'utf8');
  assert.match(ui, /class: 'launch'[^\n]*icon\('casque', 32\)/);
  assert.match(ui, /class: 'logo' \}, icon\('casque', 32\)/);
  assert.match(guide, /class: 'glaunch' \}, icon\('casque', 32\)/);
  assert.doesNotMatch(ui + guide, /class: '(?:logo|g?launch)' \}, icon\('vinyl'/);
  const style = fs.readFileSync(path.join(DIR, 'ui-style.js'), 'utf8');
  assert.match(style, /\.launch\.on svg \{ animation: mdjnod /);
  assert.match(style, /prefers-reduced-motion: reduce\)[^\n]*\.launch\.on svg \{ animation: none; \}/);
});
