#!/usr/bin/env node
'use strict';
// 2.60.0 : vérifie les noms du code, sans le lancer. Les scripts du panneau (content scripts) partagent un même
// espace de noms : une faute de frappe dans un nom (une fonction, une variable d'un autre fichier) ne se voyait qu'à
// l'usage, dans Chrome. Ce contrôle lit chaque groupe de scripts comme le navigateur les charge (dans l'ordre du
// manifeste, ou des pages), et signale un nom inconnu, un nom déclaré deux fois, une clé en double, du code jamais
// atteint, etc.
// Usage : node tools/check-names.js   (demande ESLint : npm install, voir package.json)

const fs = require('fs');
const path = require('path');

let Linter;
let globals;
try {
  ({ Linter } = require('eslint'));
  globals = require('globals');
} catch (e) {
  console.error('ESLint manque : lance « npm install » à la racine du dépôt, puis recommence.');
  process.exit(2);
}

const DIR = path.join(__dirname, '..', 'mood-dj');
const manifest = JSON.parse(fs.readFileSync(path.join(DIR, 'manifest.json'), 'utf8'));
const pageScripts = (html) => [...fs.readFileSync(path.join(DIR, html), 'utf8').matchAll(/<script src="([^"]+)"><\/script>/g)].map((m) => m[1]);

// Les groupes : ce qui tourne ensemble partage ses noms.
const groups = [];
for (const cs of manifest.content_scripts) {
  groups.push({ name: cs.world === 'MAIN' ? 'page YouTube Music (' + cs.js.join(', ') + ')' : 'panneau (scripts du contenu)', files: cs.js, env: 'browser' });
}
groups.push({ name: 'arrière-plan', files: [manifest.background.service_worker], env: 'worker' });
for (const html of ['popup.html', 'options.html', 'legal.html', 'legal.en.html']) {
  if (fs.existsSync(path.join(DIR, html))) groups.push({ name: html, files: pageScripts(html), env: 'browser' });
}

const RULES = {
  'no-undef': 'error',
  'no-redeclare': 'error',
  'no-dupe-keys': 'error',
  'no-dupe-args': 'error',
  'no-duplicate-case': 'error',
  'no-dupe-else-if': 'error',
  'no-unreachable': 'error',
  'no-const-assign': 'error',
  'no-func-assign': 'error',
  'no-self-assign': 'error',
  'no-unsafe-finally': 'error',
  'no-unsafe-negation': 'error',
  'use-isnan': 'error',
  'valid-typeof': 'error',
  'no-cond-assign': ['error', 'except-parens'],
  'no-loss-of-precision': 'error',
  'no-compare-neg-zero': 'error'
};

const linter = new Linter({ configType: 'flat' });
let problems = 0;
for (const g of groups) {
  // Un seul texte, fichier après fichier, comme le navigateur les enchaîne ; puis chaque message est rendu à son fichier.
  let code = '';
  const starts = [];
  for (const f of g.files) {
    starts.push({ file: f, line: code.split('\n').length });
    code += fs.readFileSync(path.join(DIR, f), 'utf8') + '\n;\n';
  }
  // 2.69.1 : AbortController existe dans le service worker de Chrome, mais manque à la liste du paquet « globals ».
  const env = g.env === 'worker' ? globals.serviceworker : globals.browser;
  const msgs = linter.verify(code, [{
    // Les commentaires « eslint-disable » d'un fichier (catalog.js) couperaient le contrôle des fichiers suivants.
    linterOptions: { noInlineConfig: true, reportUnusedDisableDirectives: 'off' },
    languageOptions: { ecmaVersion: 2024, sourceType: 'script', globals: Object.assign({}, env, { chrome: 'readonly', module: 'readonly', AbortController: 'readonly' }) },
    rules: RULES
  }]);
  for (const m of msgs) {
    if (!m.ruleId && /noInlineConfig/.test(m.message)) continue;
    let where = starts[0];
    for (const s of starts) if (s.line <= m.line) where = s;
    console.log('✗ ' + where.file + ':' + (m.line - where.line + 1) + ':' + m.column + ' ' + m.message + ' [' + (m.ruleId || 'syntaxe') + '] (' + g.name + ')');
    problems++;
  }
}
if (problems) {
  console.log('\n' + problems + ' problème' + (problems > 1 ? 's' : '') + ' dans les noms du code.');
  process.exit(1);
}
console.log('✅ Noms du code vérifiés (' + groups.length + ' groupes de scripts, ' + groups.reduce((n, g) => n + g.files.length, 0) + ' fichiers).');
