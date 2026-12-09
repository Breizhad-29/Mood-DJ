#!/usr/bin/env node
'use strict';
// 2.60.0 : essai d'affichage et de son dans un vrai Chrome, sans YouTube Music. Les tests (tests/*.test.js) ne dessinent
// pas la page ; ici, le panneau est chargé comme sur YouTube Music (mêmes scripts, dans l'ordre du manifeste, avec un
// faux « chrome.storage ») :
//  1. chaque onglet, chaque sous-onglet des réglages, chaque page du guide et l'accueil s'affichent, en français et en
//     anglais, sans erreur dans la console ;
//  2. le son de l'animateur (yt-bridge.js) : une voix traitée à l'avance, un fond sonore en boucle qui se raccorde
//     sans clic, l'arrêt d'une voix en cours.
// Usage : node tools/smoke-chrome.js   (demande Playwright : npm install ; CHROME=/chemin/vers/chrome pour un Chrome
// déjà installé, sinon « npx playwright install chromium »).

const http = require('http');
const fs = require('fs');
const path = require('path');

let chromium;
try { ({ chromium } = require('playwright')); } catch (e) {
  console.error('Playwright manque : lance « npm install » à la racine du dépôt, puis recommence.');
  process.exit(2);
}

const DIR = path.join(__dirname, '..', 'mood-dj');
const manifest = JSON.parse(fs.readFileSync(path.join(DIR, 'manifest.json'), 'utf8'));
const contentJs = manifest.content_scripts.find((c) => c.world !== 'MAIN').js;

const CHROME_STUB = `<script>
const q = new URLSearchParams(location.search);
window.__store = { settings: { uiLang: q.get('lang') || 'fr', theme: q.get('theme') || 'sombre', welcomeSeen: q.get('welcome') !== '1', panelOpen: true, panelFull: q.get('full') === '1' } };
window.chrome = {
  runtime: { id: 'essai', lastError: null, getURL: (p) => '/mood-dj/' + p, sendMessage: (msg, cb) => { if (cb) setTimeout(() => cb({ ok: false, error: 'hors ligne' }), 5); }, onMessage: { addListener() {} } },
  storage: { local: { get: async () => window.__store, set: async (o) => { Object.assign(window.__store, o); } }, session: { get: async () => ({}), set: async () => {} }, onChanged: { addListener() {} } },
  i18n: { getUILanguage: () => 'fr' }
};
</script>`;
const PANEL_PAGE = '<!doctype html><html><head><meta charset="utf-8"><title>Mood DJ, essai</title></head><body style="margin:0;background:#030303;height:100vh">' +
  CHROME_STUB + contentJs.map((f) => '<script src="/mood-dj/' + f + '"></script>').join('') + '</body></html>';
const BRIDGE_PAGE = `<!doctype html><html><head><meta charset="utf-8"></head><body><script>
window.__srcs = [];
const _cbs = AudioContext.prototype.createBufferSource;
AudioContext.prototype.createBufferSource = function () { const n = _cbs.call(this); window.__srcs.push(n); return n; };
let __id = 0;
window.rpc = (method, ...args) => new Promise((res) => {
  const id = 'e' + (++__id);
  const h = (e) => { const m = e.data; if (m && m.__mdj === 'bridge' && m.kind === 'res' && m.id === id) { window.removeEventListener('message', h); res(m); } };
  window.addEventListener('message', h);
  window.postMessage({ __mdj: 'content', kind: 'req', id, method, args }, location.origin);
});
window.wav = (sec) => {
  const sr = 24000, n = Math.floor(sr * sec), b = new ArrayBuffer(44 + n * 2), d = new DataView(b);
  const w = (o, s) => { for (let i = 0; i < s.length; i++) d.setUint8(o + i, s.charCodeAt(i)); };
  w(0, 'RIFF'); d.setUint32(4, 36 + n * 2, true); w(8, 'WAVE'); w(12, 'fmt '); d.setUint32(16, 16, true); d.setUint16(20, 1, true); d.setUint16(22, 1, true);
  d.setUint32(24, sr, true); d.setUint32(28, sr * 2, true); d.setUint16(32, 2, true); d.setUint16(34, 16, true); w(36, 'data'); d.setUint32(40, n * 2, true);
  for (let i = 0; i < n; i++) d.setInt16(44 + i * 2, Math.round(9000 * Math.sin(2 * Math.PI * 220 * i / sr) * (0.5 + 0.5 * Math.sin(2 * Math.PI * 3 * i / sr))), true);
  return b;
};
</script><script src="/mood-dj/yt-bridge.js"></script></body></html>`;

// 2.61.0 : une barre de YouTube Music de poche (mêmes balises et classes que la vraie), un menu « … » ouvert, et le pont.
// La boucle tourne NONE → ALL → ONE comme dans YouTube Music ; le 👍 et le 👎 changent like-status.
const BAR_PAGE = `<!doctype html><html><head><meta charset="utf-8"></head><body>
<ytmusic-player-bar repeat-mode_="ONE">
  <div class="left-controls-buttons"><button class="previous-button">⏮</button><button class="next-button">⏭</button></div>
  <div class="middle-controls-buttons"><ytmusic-like-button-renderer like-status="INDIFFERENT">
    <div id="button-shape-dislike"><button>👎</button></div><div id="button-shape-like"><button>👍</button></div>
  </ytmusic-like-button-renderer></div>
  <div class="right-controls-buttons"><button class="repeat">🔁</button><button class="shuffle">🔀</button></div>
</ytmusic-player-bar>
<ytmusic-popup-container><ytmusic-menu-popup-renderer>
  <ytmusic-menu-navigation-item-renderer id="radio">Démarrer la radio</ytmusic-menu-navigation-item-renderer>
  <ytmusic-menu-service-item-renderer id="ensuite">Lire ensuite</ytmusic-menu-service-item-renderer>
  <ytmusic-menu-service-item-renderer id="file">Ajouter à la file d'attente</ytmusic-menu-service-item-renderer>
  <ytmusic-menu-navigation-item-renderer id="playlist">Ajouter à une playlist</ytmusic-menu-navigation-item-renderer>
</ytmusic-menu-popup-renderer></ytmusic-popup-container>
<div id="movie_player"></div>
<script>
const $ = (q) => document.querySelector(q);
$('#movie_player').getVideoData = () => ({ video_id: 'vid1', title: 'Titre', author: 'Artiste' });
// 2.64.0 : les paroles. Une configuration et des réponses de YouTube Music de poche : la page « suivant » d'un titre
// (onglet Paroles cliquable pour vid1, grisé pour vid2), puis la page de l'onglet.
window.ytcfg = { get: (k) => ({ INNERTUBE_CONTEXT: { client: { clientName: 'WEB_REMIX', clientVersion: '1.0' } }, INNERTUBE_API_KEY: 'cle' })[k] };
const __tabs = (id, off) => ({ contents: { singleColumnMusicWatchNextResultsRenderer: { tabbedRenderer: { watchNextTabbedResultsRenderer: { tabs: [
  { tabRenderer: { title: 'À suivre' } },
  { tabRenderer: { title: 'Paroles', unselectable: off, endpoint: { browseEndpoint: { browseId: 'MPLYt_' + id } } } },
  { tabRenderer: { title: 'Similaires', endpoint: { browseEndpoint: { browseId: 'MPTRt_' + id } } } }] } } } } });
const __lyr = { contents: { sectionListRenderer: { contents: [{ musicDescriptionShelfRenderer: {
  description: { runs: [{ text: 'Première ligne\\nDeuxième ligne' }] }, footer: { runs: [{ text: 'Source : LyricFind' }] } } }] } } };
window.fetch = async (url, opts) => {
  const body = opts && opts.body ? JSON.parse(opts.body) : {};
  if (/\\/next\\?/.test(url)) return { ok: true, json: async () => __tabs(body.videoId, body.videoId !== 'vid1') };
  if (/\\/browse\\?/.test(url) && /^MPLYt_/.test(body.browseId || '')) return { ok: true, json: async () => __lyr };
  return { ok: false, status: 404, json: async () => ({}) };
};
$('#radio').data = { navigationEndpoint: { watchEndpoint: { videoId: 'x', playlistId: 'RDAMVMx' } }, icon: { iconType: 'MIX' } };
$('#ensuite').data = { serviceEndpoint: { queueAddEndpoint: { queueInsertPosition: 'INSERT_AFTER_CURRENT_VIDEO' } }, icon: { iconType: 'QUEUE_PLAY_NEXT' } };
$('#file').data = { serviceEndpoint: { queueAddEndpoint: { queueInsertPosition: 'INSERT_AT_END' } }, icon: { iconType: 'ADD_TO_REMOTE_QUEUE' } };
$('#playlist').data = { navigationEndpoint: { addToPlaylistEndpoint: { videoId: 'x' } }, icon: { iconType: 'ADD_TO_PLAYLIST' } };
window.__clicks = { prev: 0, repeat: 0, shuffle: 0, dislike: 0 };
const bar = $('ytmusic-player-bar');
const modes = ['NONE', 'ALL', 'ONE'];
$('.repeat').addEventListener('click', () => { __clicks.repeat++; bar.setAttribute('repeat-mode_', modes[(modes.indexOf(bar.getAttribute('repeat-mode_')) + 1) % 3]); });
$('.shuffle').addEventListener('click', () => { __clicks.shuffle++; });
$('.previous-button').addEventListener('click', () => { __clicks.prev++; });
const rate = $('ytmusic-like-button-renderer');
$('#button-shape-dislike button').addEventListener('click', () => { __clicks.dislike++; rate.setAttribute('like-status', 'DISLIKE'); });
$('#button-shape-like button').addEventListener('click', () => { rate.setAttribute('like-status', rate.getAttribute('like-status') === 'LIKE' ? 'INDIFFERENT' : 'LIKE'); });
window.__evts = [];
window.addEventListener('message', (e) => { const m = e.data; if (m && m.__mdj === 'bridge' && m.kind === 'evt' && m.type !== 'state' && m.type !== 'log') __evts.push(m.type + (m.what ? ':' + m.what : '') + (m.status ? ':' + m.status : '')); });
let __id = 0;
window.rpc = (method, ...args) => new Promise((res) => {
  const id = 'b' + (++__id);
  const h = (e) => { const m = e.data; if (m && m.__mdj === 'bridge' && m.kind === 'res' && m.id === id) { window.removeEventListener('message', h); res(m); } };
  window.addEventListener('message', h);
  window.postMessage({ __mdj: 'content', kind: 'req', id, method, args }, location.origin);
});
</script><script src="/mood-dj/yt-bridge.js"></script></body></html>`;

const TYPES = { '.js': 'text/javascript; charset=utf-8', '.css': 'text/css', '.png': 'image/png', '.html': 'text/html; charset=utf-8', '.json': 'application/json' };
function serve() {
  const root = path.join(__dirname, '..');
  const srv = http.createServer((req, res) => {
    const u = new URL(req.url, 'http://x');
    if (u.pathname === '/panneau.html') { res.writeHead(200, { 'content-type': TYPES['.html'] }); res.end(PANEL_PAGE); return; }
    if (u.pathname === '/barre.html') { res.writeHead(200, { 'content-type': TYPES['.html'] }); res.end(BAR_PAGE); return; }
    if (u.pathname === '/pont.html') { res.writeHead(200, { 'content-type': TYPES['.html'] }); res.end(BRIDGE_PAGE); return; }
    if (u.pathname === '/favicon.ico') { res.writeHead(204); res.end(); return; }
    const f = path.normalize(path.join(root, decodeURIComponent(u.pathname)));
    if (!f.startsWith(root) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { missing.push(u.pathname); res.writeHead(404); res.end(); return; }
    res.writeHead(200, { 'content-type': TYPES[path.extname(f)] || 'application/octet-stream' });
    fs.createReadStream(f).pipe(res);
  });
  return new Promise((r) => srv.listen(0, '127.0.0.1', () => r(srv)));
}

const fails = [];
const missing = [];
const check = (ok, what) => { if (!ok) fails.push(what); };

async function main() {
  const srv = await serve();
  const base = 'http://127.0.0.1:' + srv.address().port;
  const browser = await chromium.launch(Object.assign({ args: ['--autoplay-policy=no-user-gesture-required'] }, process.env.CHROME ? { executablePath: process.env.CHROME } : {}));
  let views = 0;
  try {
    // 1. Le panneau, en français et en anglais.
    for (const lang of ['fr', 'en']) {
      const page = await browser.newPage({ viewport: { width: 1280, height: 1000 } });
      const errs = [];
      page.on('pageerror', (e) => errs.push(String(e)));
      page.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); });
      await page.goto(base + '/panneau.html?welcome=1&lang=' + lang);
      await page.waitForFunction(() => typeof panelEl !== 'undefined' && panelEl && panelEl.childElementCount > 0, null, { timeout: 15000 });
      const res = await page.evaluate(async () => {
        const out = [];
        const wait = () => new Promise((r) => setTimeout(r, 60));
        const look = (label) => {
          const txt = panelEl.textContent || '';
          out.push({ label, ok: panelEl.childElementCount > 1 && txt.length > 40 });
        };
        look('accueil');
        if (typeof closeWelcome === 'function') closeWelcome();
        await wait();
        for (const t of ['ambiance', 'encours', 'animateurs', 'emission']) { setTab(t); await wait(); look('onglet ' + t); }
        for (const r of ['son', 'cles', 'lecture', 'general']) { setTab('reglages'); regTab = r; render(); await wait(); look('réglages ' + r); }
        openGuide(); await wait(); look('guide, sommaire');
        for (const c of GUIDE) for (let i = 0; i < c.pages.length; i++) { openGuide(c.id, i); await wait(); look('guide ' + c.id + ' ' + (i + 1)); }
        closeGuide();
        return out;
      });
      for (const r of res) { views++; check(r.ok, lang + ' : ' + r.label + ' vide'); }
      // En anglais : aucun mot français resté en route dans les onglets et le guide.
      if (lang === 'en') {
        const fr = await page.evaluate(() => (panelEl.textContent.match(/\b(?:Réglages|Émission|Ambiance|Animateurs|Fondu enchaîné|Enchaînement serré)\b/g) || []).slice(0, 5));
        check(!fr.length, 'en : texte français visible (' + fr.join(', ') + ')');
      }
      check(!errs.length, lang + ' : erreurs dans la console : ' + errs.slice(0, 3).join(' | '));
      await page.close();
    }
    // 2. Le son de l'animateur.
    const page = await browser.newPage();
    const errs = [];
    page.on('pageerror', (e) => errs.push(String(e)));
    page.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); });
    await page.goto(base + '/pont.html');
    await page.waitForTimeout(300);
    const audio = await page.evaluate(async () => {
      const out = {};
      out.init = (await rpc('initAudio')).result;
      const t = performance.now();
      out.voix = (await rpc('playVoice', wav(2), { sound: 'fm', mic: 'entree', far: 2 })).result;
      out.voixMs = Math.round(performance.now() - t);
      const v = __srcs.find((n) => n.buffer && !n.loop && n.buffer.numberOfChannels === 2);
      out.voixRendue = v ? +v.buffer.duration.toFixed(2) : 0;
      out.fonds = {};
      for (const kit of ['rock', 'jazz', 'electro']) {
        const r = (await rpc('bedStart', 0.45, { kit, energy: 4 })).result;
        const src = __srcs.filter((n) => n.loop).pop();
        const d = src && src.buffer ? src.buffer.getChannelData(0) : null;
        let p99 = 0;
        if (d) { const st = []; for (let i = 1; i < Math.min(d.length, 48000); i++) st.push(Math.abs(d[i] - d[i - 1])); st.sort((a, b) => a - b); p99 = st[Math.floor(st.length * 0.99)]; }
        out.fonds[kit] = { ok: !!(r && r.ok), boucle: !!d, raccord: d ? Math.abs(d[d.length - 1] - d[0]) : 1, p99 };
        await rpc('bedStop', 0.05);
      }
      const p = rpc('playVoice', wav(3), { sound: 'radio' });
      await new Promise((r) => setTimeout(r, 500));
      out.arret = (await rpc('stopVoice')).result;
      out.voixArretee = (await p).result;
      return out;
    });
    check(audio.voix && audio.voix.ok, 'son : la voix n’a pas été jouée');
    check(audio.voix && /ms$/.test(audio.voix.pret || ''), 'son : la voix n’a pas été traitée à l’avance (' + (audio.voix && audio.voix.pret) + ')');
    check(audio.voixRendue >= 2.5, 'son : la voix traitée devrait garder sa traîne (' + audio.voixRendue + ' s)');
    check(audio.voixMs >= 1900 && audio.voixMs < 4000, 'son : la fin de la voix devrait tomber sur sa durée (' + audio.voixMs + ' ms pour 2 s)');
    for (const [kit, f] of Object.entries(audio.fonds)) {
      check(f.ok && f.boucle, 'son : fond ' + kit + ' sans boucle');
      check(f.raccord <= Math.max(0.01, f.p99 * 1.5), 'son : fond ' + kit + ', clic au raccord de la boucle (' + f.raccord.toFixed(4) + ')');
    }
    check(audio.arret && audio.arret.stopped === 1 && audio.voixArretee && audio.voixArretee.ok, 'son : l’arrêt d’une voix en cours');
    check(!errs.length, 'son : erreurs dans la console : ' + errs.slice(0, 3).join(' | '));
    await page.close();

    // 2.61.2 : un menu « … » de YouTube Music (même balise, même ordre d'empilement d'une centaine) ouvert par-dessus le
    // panneau, en pleine page et sur le côté : c'est lui qu'on doit voir, pas le panneau.
    for (const full of [true, false]) {
      const mp = await browser.newPage({ viewport: { width: 1280, height: 800 } });
      await mp.goto(base + '/panneau.html?welcome=1' + (full ? '&full=1' : ''));
      await mp.waitForFunction(() => typeof panelEl !== 'undefined' && panelEl && panelEl.childElementCount > 0, null, { timeout: 15000 });
      const top = await mp.evaluate(() => {
        if (typeof closeWelcome === 'function') closeWelcome();
        render();
        const dd = document.createElement('tp-yt-iron-dropdown');
        dd.style.cssText = 'position:fixed;z-index:103;left:950px;top:300px;width:200px;height:200px;display:block;background:#333';
        document.body.appendChild(dd);
        const el = document.elementFromPoint(1050, 400);
        return el === dd ? 'menu' : (el && el.id) || (el && el.tagName) || '?';
      });
      check(top === 'menu', (full ? 'pleine page' : 'côté') + ' : le menu « … » de YouTube Music passe derrière Mood DJ (' + top + ')');
      await mp.close();
    }

    // 2.62.0 : page du lecteur ouverte, panneau sur le côté : il s'élargit pour englober la colonne de YouTube Music
    // (À suivre, Paroles…), et reprend sa place quand la page du lecteur se ferme.
    {
      const sp = await browser.newPage({ viewport: { width: 1600, height: 900 } });
      await sp.goto(base + '/panneau.html?welcome=1');
      await sp.waitForFunction(() => typeof panelEl !== 'undefined' && panelEl && panelEl.childElementCount > 0, null, { timeout: 15000 });
      const boxes = await sp.evaluate(async () => {
        const wait = (ms) => new Promise((r) => setTimeout(r, ms));
        if (typeof closeWelcome === 'function') closeWelcome();
        const pg = document.createElement('ytmusic-player-page');
        const col = document.createElement('div');
        col.id = 'side-panel';
        col.style.cssText = 'position:fixed;left:900px;top:64px;width:420px;bottom:72px;background:#222';
        pg.appendChild(col);
        document.body.appendChild(pg);
        render();
        await wait(700);
        const box = () => { const r = panelEl.getBoundingClientRect(); return [Math.round(r.left), Math.round(r.right)]; };
        const open = box();
        col.style.top = '1000px';
        await wait(700);
        return { open, closed: box() };
      });
      check(JSON.stringify(boxes.open) === '[900,1600]', 'côté : le panneau devrait englober la colonne de la page du lecteur ' + JSON.stringify(boxes.open));
      check(JSON.stringify(boxes.closed) === '[1220,1600]', 'côté : le panneau devrait reprendre sa place ' + JSON.stringify(boxes.closed));
      await sp.close();
    }

    // 3. La barre de YouTube Music pendant une émission (2.61.0).
    const bp = await browser.newPage();
    const berrs = [];
    bp.on('pageerror', (e) => berrs.push(String(e)));
    await bp.goto(base + '/barre.html');
    await bp.waitForTimeout(300);
    const barRes = await bp.evaluate(async () => {
      const wait = (ms) => new Promise((r) => setTimeout(r, ms));
      const shown = (id) => getComputedStyle(document.getElementById(id)).display !== 'none';
      const out = {};
      await rpc('setInterceptNext', true);
      await wait(700);
      out.boucleCoupee = document.querySelector('ytmusic-player-bar').getAttribute('repeat-mode_');
      out.grise = getComputedStyle(document.querySelector('.previous-button')).opacity;
      out.menu = ['radio', 'ensuite', 'file', 'playlist'].map(shown);
      const before = Object.assign({}, __clicks);
      __evts.length = 0;
      for (const q of ['.previous-button', '.repeat', '.shuffle', '#button-shape-dislike button']) { document.querySelector(q).click(); await wait(450); }
      out.clics = { prev: __clicks.prev - before.prev, repeat: __clicks.repeat - before.repeat, shuffle: __clicks.shuffle - before.shuffle, dislike: __clicks.dislike - before.dislike };
      out.evts = __evts.slice();
      await rpc('setInterceptNext', false);
      await wait(700);
      out.boucleRemise = document.querySelector('ytmusic-player-bar').getAttribute('repeat-mode_');
      out.menuApres = ['radio', 'ensuite', 'file', 'playlist'].map(shown);
      out.griseApres = getComputedStyle(document.querySelector('.previous-button')).opacity;
      __evts.length = 0;
      document.querySelector('#button-shape-like button').click();
      await wait(800);
      out.jaime = __evts.slice();
      out.paroles = (await rpc('lyrics', 'vid1')).result;
      out.sansParoles = (await rpc('lyrics', 'vid2')).result;
      return out;
    });
    check(barRes.boucleCoupee === 'NONE', 'barre : la boucle devrait être coupée pendant l’émission (' + barRes.boucleCoupee + ')');
    check(Number(barRes.grise) < 0.5, 'barre : le précédent devrait être grisé (' + barRes.grise + ')');
    check(JSON.stringify(barRes.menu) === '[false,false,false,true]', 'barre : menu « … » pendant l’émission ' + JSON.stringify(barRes.menu));
    check(JSON.stringify(barRes.clics) === '{"prev":0,"repeat":0,"shuffle":0,"dislike":0}', 'barre : YouTube Music a reçu des clics gardés ' + JSON.stringify(barRes.clics));
    check(JSON.stringify(barRes.evts) === '["prev","blocked:repeat","blocked:shuffle","dislike"]', 'barre : événements ' + JSON.stringify(barRes.evts));
    check(barRes.boucleRemise === 'ONE', 'barre : la boucle devrait revenir à la fin (' + barRes.boucleRemise + ')');
    check(JSON.stringify(barRes.menuApres) === '[true,true,true,true]', 'barre : menu « … » après l’émission ' + JSON.stringify(barRes.menuApres));
    check(Number(barRes.griseApres) === 1, 'barre : le précédent devrait redevenir normal (' + barRes.griseApres + ')');
    check(JSON.stringify(barRes.jaime) === '["rated:LIKE"]', 'barre : 👍 hors émission ' + JSON.stringify(barRes.jaime));
    check(JSON.stringify(barRes.paroles) === JSON.stringify({ text: 'Première ligne\nDeuxième ligne', source: 'LyricFind' }), 'paroles : ' + JSON.stringify(barRes.paroles));
    check(barRes.sansParoles === null, 'paroles : onglet grisé, il ne devrait rien y avoir ' + JSON.stringify(barRes.sansParoles));
    check(!berrs.length, 'barre : erreurs dans la page : ' + berrs.slice(0, 3).join(' | '));
    await bp.close();
  } finally {
    await browser.close();
    srv.close();
  }
  if (missing.length) fails.push('fichiers introuvables : ' + Array.from(new Set(missing)).join(', '));
  if (fails.length) {
    console.log('✗ ' + fails.join('\n✗ '));
    process.exit(1);
  }
  console.log('✅ Essai dans Chrome : ' + views + ' vues du panneau et du guide (français et anglais), voix et fonds sonores, barre de YouTube Music.');
}
main().catch((e) => { console.error(e); process.exit(1); });
