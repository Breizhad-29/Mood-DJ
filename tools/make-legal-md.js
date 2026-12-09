#!/usr/bin/env node
'use strict';
// Mood DJ — version publique des mentions légales et de la confidentialité (2.65.0).
// Le Chrome Web Store demande l'adresse publique d'une politique de confidentialité : la page de l'extension
// (mood-dj/legal.html, mood-dj/legal.en.html) ne suffit pas, elle n'existe que dans le navigateur. Ce script en tire
// deux fichiers Markdown à la racine du dépôt, que GitHub affiche comme des pages : CONFIDENTIALITE.md et PRIVACY.md.
// À relancer après chaque changement des pages (node tools/make-legal-md.js) ; tests/confidentialite.test.js vérifie
// qu'ils sont à jour.
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const PAIRS = [['mood-dj/legal.html', 'CONFIDENTIALITE.md'], ['mood-dj/legal.en.html', 'PRIVACY.md']];

const decode = (s) => s.replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"');
function inline(html) {
  return decode(html
    .replace(/<a [^>]*href="(mailto:[^"]+|https?:[^"]+)"[^>]*>([\s\S]*?)<\/a>/g, (m, href, txt) => '[' + txt.trim() + '](' + href + ')')
    .replace(/<a [^>]*href="[^"]*"[^>]*>([\s\S]*?)<\/a>/g, '$1')
    .replace(/<strong>([\s\S]*?)<\/strong>/g, '**$1**')
    .replace(/<[^>]+>/g, '')
    .replace(/\s+/g, ' ')
    .trim());
}

function toMarkdown(html) {
  const main = html.slice(html.indexOf('<main'), html.indexOf('</main>'));
  const out = [];
  const title = (main.match(/<h1>([\s\S]*?)<\/h1>/) || [])[1];
  out.push('# Mood DJ · ' + inline(title || ''), '');
  const sub = (main.match(/<p class="muted">([\s\S]*?)<\/p>/) || [])[1] || '';
  // Le lien vers l'autre langue de l'extension devient celui de l'autre fichier.
  out.push(inline(sub.replace(/<a [^>]*href="legal\.en\.html"[^>]*>([\s\S]*?)<\/a>/, '[$1](PRIVACY.md)')
    .replace(/<a [^>]*href="legal\.html\?fr"[^>]*>([\s\S]*?)<\/a>/, '[$1](CONFIDENTIALITE.md)')), '');
  const re = /<(h2|h3|p|li|tr)( [^>]*)?>([\s\S]*?)<\/\1>/g;
  let m;
  let inTable = false;
  const body = main.slice(main.indexOf('</nav>'));
  while ((m = re.exec(body))) {
    const [, tag, attrs, inner] = m;
    if (attrs && /class="(muted|foot)"/.test(attrs)) continue;
    if (tag !== 'tr' && inTable) { out.push(''); inTable = false; }
    if (tag === 'h2') out.push('', '## ' + inline(inner), '');
    else if (tag === 'h3') out.push('', '### ' + inline(inner), '');
    else if (tag === 'p') out.push(inline(inner), '');
    else if (tag === 'li') out.push('- ' + inline(inner));
    else if (tag === 'tr') {
      const cells = [...inner.matchAll(/<t[hd]>([\s\S]*?)<\/t[hd]>/g)].map((c) => inline(c[1]).replace(/\|/g, '\\|'));
      out.push('| ' + cells.join(' | ') + ' |');
      if (/<th>/.test(inner)) out.push('|' + cells.map(() => ' --- |').join(''));
      inTable = true;
    }
  }
  return out.join('\n').replace(/\n{3,}/g, '\n\n').replace(/(\n- [^\n]*)\n(?=[^-\n|])/g, '$1\n\n').trim() + '\n';
}

function build() {
  return PAIRS.map(([src, dst]) => [dst, toMarkdown(fs.readFileSync(path.join(ROOT, src), 'utf8'))]);
}

if (require.main === module) {
  for (const [dst, md] of build()) {
    fs.writeFileSync(path.join(ROOT, dst), md);
    console.log('✅ ' + dst + ' (' + md.length + ' signes)');
  }
}
module.exports = { build, toMarkdown };
