'use strict';
// 2.65.0 : préparation du Chrome Web Store (Luc, 4 décembre). Le nom devient « Mood DJ » (sans la marque YouTube),
// et la page de confidentialité est revue : elle doit dire tout ce que fait l'extension, tous les sites contactés,
// toutes les permissions, sans parler de ce qui n'existe plus. Sa version publique (CONFIDENTIALITE.md, PRIVACY.md,
// tirée des pages par tools/make-legal-md.js) doit rester à jour : c'est l'adresse donnée au store.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { DIR } = require('./helpers');

const ROOT = path.join(DIR, '..');
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');
const manifest = JSON.parse(read('mood-dj/manifest.json'));
const PAGES = ['mood-dj/legal.html', 'mood-dj/legal.en.html', 'CONFIDENTIALITE.md', 'PRIVACY.md'];

test('le nom : « Mood DJ » tout court ; « pour YouTube Music » dans la description (132 signes au plus)', () => {
  assert.equal(manifest.name, 'Mood DJ');
  assert.equal(manifest.short_name, 'Mood DJ');
  assert.ok(manifest.description.length <= 132, manifest.description.length + ' signes');
  assert.match(manifest.description, /pour YouTube Music/);
  assert.doesNotMatch(manifest.name, /YouTube/);
});

test('la version publique de la page est à jour (node tools/make-legal-md.js)', () => {
  const { build } = require(path.join(ROOT, 'tools', 'make-legal-md.js'));
  for (const [dst, md] of build()) assert.equal(read(dst), md, dst + ' : relance node tools/make-legal-md.js');
});

test('chaque site contacté et chaque permission sont dits, en français, en anglais et dans la version publique', () => {
  const hosts = manifest.host_permissions.map((h) => h.replace(/^https:\/\/(\*\.)?/, '').replace(/\/\*$/, ''));
  for (const rel of PAGES) {
    const text = read(rel);
    for (const h of hosts) assert.ok(text.includes(h), rel + ' : ' + h);
    for (const perm of manifest.permissions) assert.ok(text.includes(perm), rel + ' : permission ' + perm);
  }
});

test('ce qui n’existe plus n’y est plus ; ce qui est nouveau y est', () => {
  for (const rel of PAGES) {
    const text = read(rel);
    assert.doesNotMatch(text, /fondu enchaîné réel|second lecteur|lecteur intégré|second player|embedded player/i, rel);
    assert.doesNotMatch(text, /n'est pas publiée|is not published/i, rel);
    assert.match(text, /paroles|lyrics/i, rel + ' : les paroles');
    assert.match(text, /clips|music video/i, rel + ' : les clips');
    assert.match(text, /sous-styles|sub-styles/i, rel + ' : les sous-styles');
    assert.match(text, /Ce que Mood DJ change dans YouTube Music|What Mood DJ changes in YouTube Music/, rel);
    assert.match(text, /vendue|sold/, rel + ' : aucune donnée vendue');
    assert.match(text, /empreinte de la clé|fingerprint of the key/, rel + ' : état des clés (2.77.2)');
    assert.match(text, /17 décembre 2026|December 17, 2026/, rel + ' : date');
  }
});

test('les deux langues ont les mêmes parties', () => {
  const ids = (rel) => [...read(rel).matchAll(/<section class="card" id="([^"]+)"/g)].map((m) => m[1]);
  assert.deepEqual(ids('mood-dj/legal.en.html'), ids('mood-dj/legal.html'));
  assert.deepEqual(ids('mood-dj/legal.html'), ['editeur', 'marques', 'conditions', 'youtube', 'confidentialite', 'ia', 'credits', 'licence']);
});
