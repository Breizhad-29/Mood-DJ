// Mood DJ — styles du panneau (injectés dans un Shadow DOM pour ne pas
// interférer avec ceux de YouTube Music).
// 2.44 : toutes les couleurs passent par des variables. Deux palettes, sombre et claire, reprises de YouTube
// (fonds #0f0f0f et #ffffff, gris #212121 / #f2f2f2, texte #f1f1f1 / #0f0f0f, rouge #ff0000). Le thème suit
// l'ordinateur (« Automatique ») ou le choix fait dans Réglages › Général : voir applyTheme() dans mdj-ui.js.
/* exported MDJ_CSS */
var MDJ_DARK = `
  --scheme: dark;
  --bg: #0f0f0f; --bg-2: #181818; --card: #212121; --field: #121212; --ctl: #272727; --ctl-h: #3f3f3f; --hover: rgba(255,255,255,.08);
  --line: #303030; --line-2: #4d4d4d;
  --text: #f1f1f1; --text-2: #aaaaaa; --text-3: #8f8f8f;
  --inv: #f1f1f1; --inv-h: #d9d9d9; --on-inv: #0f0f0f;
  --red: #ff0000; --red-fill: #cc0000; --red-fill-h: #e00000; --red-text: #ff4e45; --on-red: #ffffff;
  --red-05: rgba(255,0,0,.07); --red-10: rgba(255,0,0,.12); --red-25: rgba(255,0,0,.28);
  --pending: #2a1616; --warn: #ffb4a8; --link: #3ea6ff; --focus: #3ea6ff;
  --track: #5a5a5a; --knob: #ffffff; --shadow: rgba(0,0,0,.55);
  --logo-bg: #ffffff; --logo-bg-h: #e5e5e5; --logo-ink: #111111;
  --ok: #5bd16b; --amber: #f2a33a; --amber-bg: #2b2113; --amber-line: #6b4a1a; --amber-text: #e6d3b8;
  --emo-pose: #8ab4f8; --emo-dechaine: #ff6b6b; --emo-intime: #c5a3ff;
`;
var MDJ_LIGHT = `
  --scheme: light;
  --bg: #f9f9f9; --bg-2: #ffffff; --card: #ffffff; --field: #ffffff; --ctl: #f2f2f2; --ctl-h: #e5e5e5; --hover: rgba(0,0,0,.05);
  --line: #e5e5e5; --line-2: #c6c6c6;
  --text: #0f0f0f; --text-2: #606060; --text-3: #717171;
  --inv: #0f0f0f; --inv-h: #303030; --on-inv: #ffffff;
  --red: #ff0000; --red-fill: #cc0000; --red-fill-h: #b00000; --red-text: #cc0000; --on-red: #ffffff;
  --red-05: rgba(255,0,0,.05); --red-10: rgba(255,0,0,.09); --red-25: rgba(255,0,0,.22);
  --pending: #fdecea; --warn: #b3261e; --link: #065fd4; --focus: #065fd4;
  --track: #b0b0b0; --knob: #ffffff; --shadow: rgba(0,0,0,.18);
  --logo-bg: #ffffff; --logo-bg-h: #e5e5e5; --logo-ink: #111111;
  --ok: #1e7d32; --amber: #9a5b00; --amber-bg: #fff4e0; --amber-line: #f0c27a; --amber-text: #5c3a00;
  --emo-pose: #1a73e8; --emo-dechaine: #d93025; --emo-intime: #7e57c2;
`;
var MDJ_CSS = `
.root { ${MDJ_DARK} }
.root[data-theme="clair"] { ${MDJ_LIGHT} }
@media (prefers-color-scheme: light) { .root[data-theme="auto"] { ${MDJ_LIGHT} } }
:host { all: initial; }
* { box-sizing: border-box; }
[hidden] { display: none !important; }
.root { font-family: Roboto, Arial, sans-serif; color: var(--text); color-scheme: var(--scheme); font-size: 14px; }
svg { display: block; }
button { font-family: inherit; }

.launch { position: fixed; right: 20px; bottom: 88px; width: 52px; height: 52px; border-radius: 26px; border: none;
  background: var(--logo-bg); color: var(--logo-ink); display: flex; align-items: center; justify-content: center; cursor: pointer;
  box-shadow: 0 4px 14px var(--shadow); z-index: 2147483000; }
.launch:hover { background: var(--logo-bg-h); }
.launch.on svg { animation: mdjnod 0.9s ease-in-out infinite; }
.launch.shift { right: 400px; }
@keyframes mdjnod { 0%, 100% { transform: translateY(0); } 50% { transform: translateY(-2px); } }

.panel { position: fixed; top: 64px; right: 0; bottom: 72px; width: 380px; max-width: 100vw; background: var(--bg);
  border-left: 1px solid var(--line); display: flex; flex-direction: column; z-index: 2147482999;
  box-shadow: -8px 0 24px var(--shadow); }
.head { display: flex; align-items: center; justify-content: space-between; padding: 8px 6px 8px 16px; }
.brand { display: flex; align-items: center; gap: 10px; font-size: 18px; font-weight: 700; }
.logo { width: 32px; height: 32px; color: var(--text); display: flex; align-items: center; justify-content: center; flex: none; }
.status { font-size: 12px; color: var(--text-2); }
.iconbtn { width: 44px; height: 44px; border: none; background: transparent; color: var(--text); border-radius: 22px;
  display: flex; align-items: center; justify-content: center; cursor: pointer; }
.iconbtn:hover { background: var(--ctl); }
.tabs { display: flex; gap: 2px; padding: 0 8px; border-bottom: 1px solid var(--line); }
.tabs { overflow-x: auto; scrollbar-width: none; }
.tab { flex: none; padding: 12px 7px; font-size: 14px; font-weight: 500; color: var(--text-2); background: none; border: none;
  border-bottom: 2px solid transparent; cursor: pointer; }
.tab:hover { color: var(--text); }
.tab.on { color: var(--text); border-bottom-color: var(--red-text); }
.body { flex: 1; overflow-y: auto; padding: 18px 16px; display: flex; flex-direction: column; gap: 20px; }
.body::-webkit-scrollbar { width: 8px; }
.body::-webkit-scrollbar-thumb { background: var(--line-2); border-radius: 4px; }
.foot { padding: 12px 16px 16px; border-top: 1px solid var(--line); display: flex; flex-direction: column; gap: 10px; }

.label { font-size: 13px; font-weight: 500; color: var(--text-2); margin: 0; }
.label.white { color: var(--text); font-size: 14px; }
.light { font-weight: 400; }
.muted { font-size: 12px; color: var(--text-2); line-height: 1.45; }
.radiolog { display: flex; flex-direction: column; gap: 4px; margin-top: 8px; max-height: 180px; overflow-y: auto; }
.section { display: flex; flex-direction: column; gap: 10px; }
.row { display: flex; align-items: center; justify-content: space-between; gap: 10px; }
.row.start { justify-content: flex-start; }
.grow { flex: 1; min-width: 0; }

.chips { display: flex; flex-wrap: wrap; gap: 8px; }
.chip { min-height: 40px; padding: 0 13px; border-radius: 20px; border: 1px solid var(--line-2); background: var(--ctl); color: var(--text);
  font-size: 13px; font-weight: 500; cursor: pointer; }
.chip:hover { border-color: var(--text-3); }
.chip.on { background: var(--inv); color: var(--on-inv); border-color: var(--text); }
/* Mes ambiances : une pastille pour charger, une petite croix pour supprimer. */
.ambchip { display: inline-flex; align-items: center; min-height: 40px; border-radius: 20px; border: 1px solid var(--line-2); background: var(--ctl); }
.ambchip:hover { border-color: var(--text-3); }
.ambchip.on { background: var(--inv); border-color: var(--text); }
.ambchip button { border: none; background: transparent; color: var(--text); cursor: pointer; font-family: inherit; }
.ambchip.on button { color: var(--on-inv); }
.ambload { padding: 0 6px 0 14px; min-height: 38px; font-size: 13px; font-weight: 500; }
.ambdel { width: 30px; height: 30px; margin-right: 4px; border-radius: 15px; display: flex; align-items: center; justify-content: center; opacity: .7; }
.ambdel:hover { opacity: 1; background: rgba(128,128,128,.25); }
.ambload:focus-visible, .ambdel:focus-visible { outline: 2px solid var(--focus); outline-offset: 1px; }

.input { flex: 1; min-width: 0; height: 44px; background: var(--field); border: 1px solid var(--line-2); border-radius: 8px; color: var(--text);
  font: inherit; font-size: 14px; padding: 0 12px; }
.input::placeholder { color: var(--text-3); }
.input:focus, .select:focus, .chip:focus-visible, .btn:focus-visible, .tab:focus-visible, .switch:focus-visible, .iconbtn:focus-visible, .sq:focus-visible {
  outline: 2px solid var(--focus); outline-offset: 1px; }
.select { width: 100%; height: 44px; background: var(--field); border: 1px solid var(--line-2); border-radius: 8px; color: var(--text);
  font: inherit; font-size: 14px; padding: 0 10px; }
.sq { width: 44px; height: 44px; flex: none; border-radius: 8px; border: none; background: var(--inv); color: var(--on-inv);
  display: flex; align-items: center; justify-content: center; cursor: pointer; }
.divider { display: flex; align-items: center; gap: 12px; color: var(--text-2); font-size: 12px; }
.divider::before, .divider::after { content: ''; flex: 1; height: 1px; background: var(--line); }
input[type=range] { width: 100%; height: 28px; margin: 0; accent-color: var(--red-text); cursor: pointer; }
/* Courbe d'énergie modifiable : des points ronds à faire glisser de haut en bas. */
.curvedit { position: relative; height: 80px; touch-action: none; cursor: ns-resize; border-radius: 6px; }
.curvedit:hover { background: var(--red-05); }
.curvedit.drag { background: var(--red-10); cursor: grabbing; }
.cdot { position: absolute; width: 14px; height: 14px; margin: -7px 0 0 -7px; border-radius: 7px; background: var(--red);
  border: 2px solid var(--card); pointer-events: none; box-shadow: 0 0 0 4px var(--red-25); }
.curvedit svg { position: absolute; inset: 0; }
.cpt { position: absolute; width: 18px; height: 18px; margin: -9px 0 0 -9px; padding: 0; border-radius: 9px;
  border: 2px solid var(--red); background: var(--bg); cursor: ns-resize; touch-action: none; }
.cpt:hover, .cpt.drag { background: var(--red); transform: scale(1.15); }
.curvedit.dense .cpt { width: 13px; height: 13px; margin: -6.5px 0 0 -6.5px; border-width: 2px; }.cpt:focus-visible { outline: 2px solid var(--focus); outline-offset: 2px; }
input[type=range].cyclebar.auto { accent-color: var(--text-3); }
.ticklabels { position: relative; height: 14px; margin-top: -6px; font-size: 10.5px; color: var(--text-3); }
.ticklabels span { position: absolute; transform: translateX(-50%); white-space: nowrap; }
.scale { display: flex; justify-content: space-between; font-size: 12px; color: var(--text-2); }
.card { background: var(--card); border-radius: 10px; padding: 14px; display: flex; flex-direction: column; gap: 10px; }
.card .row + .row { border-top: 1px solid var(--line); padding-top: 6px; }
.keyblock { display: flex; flex-direction: column; gap: 8px; }
.keyblock + .keyblock { border-top: 1px solid var(--line); padding-top: 12px; }
.card .keyblock .row + .row { border-top: none; padding-top: 0; }
.subhead { display: flex; flex-direction: column; gap: 2px; margin-top: 6px; padding-top: 10px; border-top: 1px solid var(--line); }
.subhead > span:first-child { font-size: 13px; font-weight: 600; color: var(--text); }
.card h2 + .subhead { border-top: none; padding-top: 0; margin-top: 0; }
.muted.warn { color: var(--warn); }
/* 2.55 : infobulles. L'icône « i » à côté d'un titre, et la bulle (une seule pour tout le panneau). */
.tipbtn { display: inline-flex; align-items: center; justify-content: center; width: 17px; height: 17px; margin: 0 0 0 6px; padding: 0;
  border-radius: 50%; border: 1px solid var(--line-2); background: transparent; color: var(--text-2); font: italic 600 11px/1 Georgia, 'Times New Roman', serif;
  cursor: help; vertical-align: middle; flex: none; position: relative; top: -1px; }
.tipbtn::after { content: ''; position: absolute; inset: -8px; }
.tipbtn:hover, .tipbtn[aria-expanded="true"] { color: var(--text); border-color: var(--text-2); }
.tipbtn:focus-visible { outline: 2px solid var(--focus); outline-offset: 2px; }
/* 2.55.1 : la bulle passe au-dessus du panneau (2147482999), du bouton et des messages : en 2.55.0, elle était dessous. */
.tipbubble { position: fixed; z-index: 2147483002; max-width: 300px; padding: 10px 12px; border-radius: 10px; background: var(--card); color: var(--text);
  border: 1px solid var(--line-2); box-shadow: 0 8px 24px var(--shadow); font-size: 12.5px; line-height: 1.5; white-space: pre-line; pointer-events: none; }
.tipbubble[hidden] { display: none; }
/* 2.53 : mémo sous « Décris ton ambiance », et ce que l'IA en a compris. */
.memo { display: flex; flex-direction: column; gap: 3px; padding-left: 8px; border-left: 2px solid var(--line-2); }
.muted.understood { color: var(--text); }
/* 2.77.5 : « Diriger avec mes réglages » éteint : les réglages du panneau sont en pause. */
.section.steer { gap: 2px; }
.paused { opacity: .4; }
.paused:hover, .paused:focus-within { opacity: .75; }
.section > .input, .section > .select { flex: none; }

.btn { height: 44px; padding: 0 16px; border-radius: 22px; border: 1px solid var(--line-2); background: var(--ctl); color: var(--text);
  font-size: 14px; font-weight: 500; cursor: pointer; white-space: nowrap; }
.btn:hover { background: var(--ctl-h); }
.btn.small { height: 36px; padding: 0 12px; font-size: 13px; }
.btn.primary { border: none; background: var(--red-fill); color: var(--on-red); font-weight: 700; }
.btn.primary:hover { background: var(--red-fill-h); }
.btn:disabled { opacity: .5; cursor: default; }
.btns { display: flex; gap: 10px; flex-wrap: wrap; }
.btns .btn.grow { flex: 1; }
.voicepick { display: flex; gap: 8px; align-items: center; }
.qlock { color: var(--link); font-size: 11px; }
.voicepick .select { flex: 1; min-width: 0; }

.seg { display: flex; gap: 3px; padding: 3px; border-radius: 23px; background: var(--ctl); }
.seg button { flex: 1; min-height: 40px; border-radius: 20px; border: none; background: transparent; color: var(--text);
  font-size: 13px; font-weight: 500; cursor: pointer; }
.seg button.on { background: var(--inv); color: var(--on-inv); }

.switch { width: 52px; height: 44px; flex: none; border: none; background: transparent; padding: 0; display: flex;
  align-items: center; justify-content: center; cursor: pointer; }
.switch .tr { position: relative; width: 44px; height: 26px; border-radius: 13px; background: var(--track); display: block; transition: background .15s; }
.switch .kn { position: absolute; top: 3px; left: 3px; width: 20px; height: 20px; border-radius: 10px; background: var(--knob); display: block; transition: left .15s; box-shadow: 0 1px 3px rgba(0,0,0,.4); }
.switch[aria-pressed="true"] .tr { background: var(--red); }
.switch[aria-pressed="true"] .kn { left: 21px; }
.swtext { display: flex; flex-direction: column; gap: 2px; min-width: 0; }
.swtitle { font-size: 14px; font-weight: 500; }

.pills { display: flex; flex-wrap: wrap; gap: 6px; }
.pill { padding: 5px 10px; border-radius: 12px; background: var(--ctl); font-size: 12px; }
.now { display: flex; gap: 14px; align-items: center; }
.art { width: 64px; height: 64px; flex: none; border-radius: 6px; background: var(--ctl); display: flex; align-items: center;
  justify-content: center; color: var(--red-text); overflow: hidden; }
.art img { width: 100%; height: 100%; object-fit: cover; }
.bar { height: 4px; border-radius: 2px; background: var(--line-2); overflow: hidden; margin-top: 4px; }
.bar > div { height: 4px; background: var(--red); width: 0; }
.accent { color: var(--red-text); font-weight: 500; font-size: 12px; }
.big { font-size: 16px; font-weight: 500; line-height: 1.35; }

.qitem { display: flex; align-items: center; gap: 10px; padding: 8px 0; border-bottom: 1px solid var(--line); }
.qtext { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 2px; }
.qt { font-size: 14px; font-weight: 500; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.qa { font-size: 12px; color: var(--text-2); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.ebars { display: flex; align-items: flex-end; gap: 3px; height: 18px; flex: none; }
.ebars span { width: 4px; border-radius: 1px; background: var(--line-2); display: block; }
.ebars span.on { background: var(--red); }
.x { width: 32px; height: 32px; flex: none; border: none; background: transparent; color: var(--text-2); border-radius: 16px; cursor: pointer;
  display: flex; align-items: center; justify-content: center; }
.x:hover { background: var(--ctl); color: var(--text); }
.stat { display: flex; align-items: center; gap: 8px; font-size: 12px; color: var(--text-2); min-height: 16px; }

.toast { position: fixed; right: 20px; bottom: 150px; max-width: 340px; background: var(--ctl); color: var(--text); border: 1px solid var(--line-2);
  border-radius: 10px; padding: 12px 14px; font-size: 13px; line-height: 1.4; display: flex; gap: 12px; align-items: center;
  box-shadow: 0 6px 20px var(--shadow); z-index: 2147483001; }
.toast.shift { right: 400px; }
.toast.shift.full { right: 28px; }

/* Pleine page : le panneau occupe la zone de contenu de YouTube Music (entre le bandeau du haut,
   le menu de gauche et le lecteur du bas). Les rubriques se rangent en colonnes. */
.panel.full { width: auto; max-width: none; border-left: none; box-shadow: none; background: var(--bg); }
.panel.full .head { padding: 10px 14px 6px 28px; }
.panel.full .tabs { padding: 0 20px; }
.panel.full .tab { padding: 14px 16px; font-size: 15px; }
.panel.full .body { padding: 24px 28px 32px; container-type: inline-size; }
.panel.full .radiolog { max-height: 460px; }
.panel.full .foot, .panel.full .mini { padding-left: 28px; padding-right: 28px; }
/* Pied de page en une ligne : le résumé à gauche, les boutons à droite. */
.panel.full .foot { flex-direction: row; align-items: center; flex-wrap: wrap; gap: 10px 24px; }
/* Changements d'ambiance en attente pendant une émission. */
.pendingamb { border: 1px solid var(--red); background: var(--pending); }
.foot .pendingamb { flex: 1 1 100%; }
.panel.full .foot > .muted { flex: 1 1 320px; }
.panel.full .foot > .btns { flex: 0 1 460px; margin-left: auto; }
.panel.full .foot > .btn { margin-left: auto; }
/* Mini-lecteur en barre unique (il remplace celui de YouTube Music quand celui-ci est masqué). */
.panel.full .mini { display: grid; grid-template-columns: minmax(220px, 1.1fr) auto minmax(220px, 2fr); align-items: center;
  gap: 4px 28px; padding-top: 8px; padding-bottom: 8px; }
.panel.full .mini > .row:first-child { order: 1; min-width: 0; }
.panel.full .mini > .ctrls { order: 2; }
.panel.full .mini > .seekrow { order: 3; }
.panel.full .mini > .muted { grid-column: 1 / -1; }
.panel.full .now .art { width: 112px; height: 112px; border-radius: 8px; }
.panel.full .card { padding: 18px; }

.cols { display: grid; grid-template-columns: repeat(var(--n, 1), minmax(0, 1fr)); gap: 24px 36px; align-items: start; }
.cols.n2 { --n: 2; }
.cols.n3 { --n: 3; }
.col { display: flex; flex-direction: column; gap: 20px; min-width: 0; }
.coltitle { font-size: 12px; font-weight: 700; letter-spacing: .08em; text-transform: uppercase; color: var(--red-text); margin-bottom: -8px; }
@container (max-width: 1080px) {
  .cols.n3 { --n: 2; }
  .cols.n3 > .col:last-child { grid-column: 1 / -1; }
}
@container (max-width: 700px) {
  .cols.n2, .cols.n3 { --n: 1; }
}
/* Ambiance en pleine page : départ à gauche, sélecteur en cinq colonnes au centre, énergie à droite. */
.ambgrid { display: grid; grid-template-columns: minmax(250px, 1fr) minmax(0, 2.8fr) minmax(270px, 1fr); gap: 24px 32px; align-items: start; }
.picker { display: grid; grid-template-columns: repeat(5, minmax(0, 1fr)); gap: 14px; align-items: start; }
.pcol { display: flex; flex-direction: column; gap: 14px; min-width: 0; padding: 12px 10px; background: var(--bg);
  border: 1px solid var(--line); border-radius: 10px; }
.pcol .section { gap: 8px; }
.pcol .chips { flex-direction: column; flex-wrap: nowrap; gap: 5px; }
.pcol .chip { width: 100%; min-height: 34px; padding: 6px 12px; text-align: left; border-radius: 17px; line-height: 1.25; }
.pcol .muted { font-size: 11.5px; }
@container (max-width: 1350px) {
  .ambgrid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .ambgrid > .amid { grid-column: 1 / -1; order: -1; }
}
@container (max-width: 760px) {
  .ambgrid { grid-template-columns: minmax(0, 1fr); }
  .picker { grid-template-columns: repeat(2, minmax(0, 1fr)); }
}
.card > .subhead:first-child { border-top: none; padding-top: 0; margin-top: 0; }
/* En cours, pleine page : la courbe à gauche, la durée du cycle et la minuterie à droite. */
.curvepair { display: grid; grid-template-columns: minmax(0, 1.5fr) minmax(190px, 1fr); gap: 18px; align-items: start; }
.cpl, .cpr { display: flex; flex-direction: column; gap: 16px; min-width: 0; }
.cpr .chips { gap: 6px; }
.cpr .chip { min-height: 34px; padding: 0 11px; }
/* La rangée courbe + cycle s'étend sous les deux premières colonnes, jusqu'aux dédicaces. */
.cols.withcurve { grid-template-areas: "a b c" "k k c"; }
.cols.n2.withcurve { grid-template-areas: "a b" "k k"; }
.cols.withcurve > .col:nth-child(1) { grid-area: a; }
.cols.withcurve > .col:nth-child(2) { grid-area: b; }
.cols.withcurve > .col:nth-child(3) { grid-area: c; }
.cols.withcurve > .curverow { grid-area: k; min-width: 0; }
.curverow .curvepair { grid-template-columns: minmax(0, 2fr) minmax(220px, 1fr); gap: 28px; }
@container (max-width: 1080px) {
  .cols.n3.withcurve { grid-template-areas: "a b" "k k" "c c"; }
  .cols.n3.withcurve > .col:last-child { grid-column: auto; }
}
@container (max-width: 700px) {
  .cols.withcurve, .cols.n3.withcurve, .cols.n2.withcurve { grid-template-areas: "a" "k" "b" "c"; }
  .curverow .curvepair { grid-template-columns: minmax(0, 1fr); }
}

/* Réglages en pleine page : un menu de rubriques à gauche. */
.regwrap { display: grid; grid-template-columns: 230px minmax(0, 1fr); gap: 36px; align-items: start; }
.subnav { display: flex; flex-direction: column; gap: 4px; position: sticky; top: 0; }
.subnav > button { display: flex; flex-direction: column; gap: 3px; text-align: left; padding: 11px 14px; border-radius: 8px; border: none;
  background: transparent; color: var(--text-2); font: inherit; font-size: 14px; font-weight: 500; cursor: pointer; }
.subnav > button:hover { background: var(--hover); color: var(--text); }
.subnav > button.on { background: var(--ctl); color: var(--text); box-shadow: inset 3px 0 0 var(--red); }
.subnav > button:focus-visible { outline: 2px solid var(--focus); outline-offset: 1px; }
.subnav .hint { font-size: 12px; font-weight: 400; color: var(--text-3); line-height: 1.35; }
.navfoot { padding: 14px 14px 0; }
.regmain { display: flex; flex-direction: column; gap: 20px; min-width: 0; container-type: inline-size; }
.regtitle { margin: 0; font-size: 20px; font-weight: 700; color: var(--text); }
@container (max-width: 760px) {
  .regwrap { grid-template-columns: minmax(0, 1fr); gap: 20px; }
  .subnav { position: static; flex-direction: row; flex-wrap: wrap; }
  .subnav .hint, .navfoot { display: none; }
}
/* 2.70.0 : deux boutons (« Passer » et « Plus jamais … ») passent sous le texte. */
.toast { flex-wrap: wrap; }
.toast > .grow { flex: 1 1 150px; }
.toast button { flex: none; height: 34px; padding: 0 12px; border-radius: 17px; border: none; background: var(--inv); color: var(--on-inv);
  font-size: 13px; font-weight: 500; cursor: pointer; }
.empty { display: flex; flex-direction: column; gap: 12px; align-items: flex-start; }

.mini { border-top: 1px solid var(--line); padding: 10px 12px 10px 14px; display: flex; flex-direction: column; gap: 4px; background: var(--bg-2); }
.rate { display: flex; flex: none; }
.histlist { display: flex; flex-direction: column; max-height: 320px; overflow-y: auto; }
.panel.full .histlist { max-height: 480px; }
/* Journal d'antenne (2.46) : ce qui a été dit pendant l'émission, sous la liste des titres. */
.saidlist { max-height: 260px; overflow-y: auto; border-top: 1px solid var(--line); padding-top: 10px; }
.saidlist > .muted { line-height: 1.4; }
.saidlist > .label { position: sticky; top: 0; background: var(--card); }
.ambchip > span.ambload { display: inline-flex; align-items: center; color: var(--text); font-size: 13px; font-weight: 500; }
.rate .iconbtn { width: 40px; height: 40px; }
.art.small { width: 40px; height: 40px; border-radius: 4px; }
.seekrow { gap: 8px; }
.tm { font-size: 11px; color: var(--text-2); min-width: 36px; font-variant-numeric: tabular-nums; }
.seekrow .tm:last-child { text-align: right; }
input[type=range].seekbar { flex: 1; min-width: 0; height: 20px; }
.ctrls { display: grid; grid-template-columns: 1fr auto 1fr; align-items: center; }
.volbox { display: flex; align-items: center; min-width: 0; }
input[type=range].vol { width: 72px; height: 20px; }
.transport { display: flex; align-items: center; gap: 4px; }
/* 2.61.0 : pendant une émission, le précédent est grisé ; le drapeau (Terminer l'émission) s'allume une fois demandé. */
.iconbtn[aria-disabled="true"] { opacity: .35; cursor: not-allowed; }
.iconbtn[aria-disabled="true"]:hover { background: transparent; }
.transport .iconbtn[aria-pressed="true"] { color: var(--red-text); }
.playbtn { width: 48px; height: 48px; border-radius: 24px; border: none; background: var(--inv); color: var(--on-inv); display: flex;
  align-items: center; justify-content: center; cursor: pointer; }
.playbtn:hover { background: var(--inv-h); }
.playbtn:focus-visible { outline: 2px solid var(--focus); outline-offset: 2px; }

/* ============================================================ finitions (2.44)
   Aplats, pastilles et bords fins, façon YouTube. Le rouge ne sert qu'aux repères : le bouton principal,
   l'onglet et la rubrique choisis, les interrupteurs allumés, les curseurs et les barres. Ce qui est choisi dans une
   liste (pastille, segment) passe en clair sur sombre ou en sombre sur clair, comme les filtres de YouTube. */
.panel { border-left: 1px solid var(--line); box-shadow: -8px 0 24px var(--shadow); }
.panel.full { box-shadow: none; }
.iconbtn { color: var(--text); transition: background .15s; }
.iconbtn:hover { background: var(--hover); }
.tabs { border-bottom: 1px solid var(--line); }
.tab { position: relative; transition: color .15s; }
.tab.on { border-bottom-color: transparent; }
.tab.on::after { content: ''; position: absolute; left: 7px; right: 7px; bottom: -1px; height: 3px; border-radius: 3px 3px 0 0; background: var(--red); }
.body::-webkit-scrollbar-thumb { background: var(--line-2); }
.card { border: 1px solid var(--line); border-radius: 12px; }
.pcol { background: var(--card); border: 1px solid var(--line); border-radius: 12px; }
.btn { border: 1px solid transparent; background: var(--ctl); color: var(--text); transition: background .15s, transform .1s; }
.btn:hover { background: var(--ctl-h); }
.btn:active { transform: translateY(1px); }
.btn.primary:hover { background: var(--red-fill-h); }
a.btn { display: inline-flex; align-items: center; text-decoration: none; color: var(--text); }
.chip, .ambchip { border: 1px solid transparent; transition: background .15s; }
.chip:hover, .ambchip:hover { background: var(--ctl-h); border-color: transparent; }
.chip.on, .ambchip.on { background: var(--inv); color: var(--on-inv); border-color: var(--inv); }
.chip.on:hover, .ambchip.on:hover { background: var(--inv-h); }
.ambchip.on button, .ambchip.on > span.ambload { color: var(--on-inv); }
.seg button { color: var(--text); transition: background .15s, color .15s; }
.seg button:hover { background: var(--hover); }
.seg button.on, .seg button.on:hover { background: var(--inv); color: var(--on-inv); }
.switch[aria-pressed="true"] .tr { background: var(--red); }
.input, .select { border-radius: 10px; transition: border-color .15s, box-shadow .15s; }
.input:focus, .select:focus { outline: none; border-color: var(--focus); box-shadow: 0 0 0 3px color-mix(in srgb, var(--focus) 25%, transparent); }
.select option, .select optgroup { background: var(--card); color: var(--text); }
textarea.input { color: var(--text); }
.pill { border: 1px solid var(--line); }
.art { border-radius: 8px; }
.panel.full .now .art { border-radius: 12px; }
.x:hover { background: var(--hover); color: var(--text); }
.toast { border-radius: 12px; }
.toast button { background: var(--inv); color: var(--on-inv); }
.mini { border-top: 1px solid var(--line); }
.playbtn { transition: transform .1s; }
.playbtn:hover { transform: scale(1.04); }
.subnav > button { transition: background .15s, color .15s; }
.coltitle { color: var(--red-text); }
/* Cinq onglets dans le panneau latéral (380 px) : un peu plus serrés qu'en pleine page. */
.panel:not(.full) .tabs { padding: 0 6px; gap: 0; }
.panel:not(.full) .tab { padding: 12px 5px; font-size: 13.5px; }
.panel:not(.full) .tab.on::after { left: 5px; right: 5px; }
/* Équipe à l'antenne : la carte qui commande tout l'onglet Animateurs. */
.teamcard { border-color: var(--line-2); box-shadow: inset 3px 0 0 var(--red); }
.teamcard .select { font-weight: 500; }
/* Curseurs chiffrés (2.45) : le libellé à gauche, la valeur en clair à droite, la note dessous. */
.dosebox { gap: 4px; }
/* 2.56 : la consigne de la radio automatique, entre l'interrupteur et la liberté des animateurs. */
.card .row + .consigne, .card .consigne + .dosebox { border-top: 1px solid var(--line); padding-top: 10px; }
.card .dosebox + .dosebox, .card .dosebox + .row, .card .row + .dosebox, .card .seg + .dosebox { border-top: 1px solid var(--line); padding-top: 10px; }
.dosebox > .row { align-items: baseline; flex-wrap: wrap; row-gap: 4px; }
.dosebox > .row > .label { flex: none; }
.doseend { display: inline-flex; align-items: center; gap: 10px; flex: none; margin-left: auto; }
.dose { font-variant-numeric: tabular-nums; text-align: right; white-space: nowrap; }
.dosebox input[type=range] { height: 24px; }
.mixsum { font-size: 13px; line-height: 1.45; color: var(--text); background: var(--ctl); border-radius: 8px; padding: 9px 12px; }
/* Rubriques des réglages dans le panneau latéral : une rangée de pastilles en haut, comme en pleine page étroite. */
.panel:not(.full) .regwrap { display: flex; flex-direction: column; align-items: stretch; gap: 16px; }
.panel:not(.full) .subnav { position: static; flex-direction: row; flex-wrap: wrap; gap: 6px; }
.panel:not(.full) .subnav > button { padding: 8px 12px; border-radius: 18px; font-size: 13px; background: var(--ctl); color: var(--text); }
.panel:not(.full) .subnav > button:hover { background: var(--ctl-h); }
.panel:not(.full) .subnav > button.on { background: var(--inv); color: var(--on-inv); box-shadow: none; }
.panel:not(.full) .subnav .hint, .panel:not(.full) .navfoot, .panel:not(.full) .regtitle { display: none; }
.panel:not(.full) .regmain { gap: 20px; }
@container (max-width: 760px) {
  .subnav > button { padding: 8px 12px; border-radius: 18px; background: var(--ctl); }
  .subnav > button.on { background: var(--inv); color: var(--on-inv); box-shadow: none; }
}
@media (prefers-reduced-motion: reduce) { .launch, .btn, .playbtn, .chip, .seg button { transition: none; } .launch.on svg { animation: none; } }

/* 2.59.0 : le guide illustré (bouton « ? ») et l'accueil du premier lancement. */
.iconbtn.on { background: var(--ctl); }
.guide { display: flex; flex-direction: column; gap: 14px; }
.panel.full .guide { max-width: 760px; width: 100%; margin: 0 auto; }
.gtop { display: flex; align-items: center; justify-content: space-between; gap: 10px; flex-wrap: wrap; }
.gcrumb { font-size: 12px; color: var(--text-2); }
.gtitle { margin: 0; font-size: 18px; font-weight: 700; line-height: 1.3; color: var(--text); }
.gintro { color: var(--text-2); line-height: 1.5; }
.gvis { background: var(--bg-2); border: 1px solid var(--line); border-radius: 12px; padding: 20px 16px 16px; display: flex; flex-direction: column; gap: 18px;
  pointer-events: none; user-select: none; overflow: hidden; }
.gvis .card { background: var(--card); }
.gm { position: relative; border-radius: 10px; outline: 2px solid var(--red-25); outline-offset: 5px; padding-left: 16px; }
.gm .gm { outline-offset: 3px; }
.gmark { position: absolute; top: -14px; left: -14px; z-index: 1; min-width: 22px; height: 22px; padding: 0 6px; border-radius: 11px; background: var(--red);
  color: var(--on-red); font-size: 12px; font-weight: 700; display: flex; align-items: center; justify-content: center; box-shadow: 0 0 0 2px var(--bg-2); }
.ghead { padding: 0; }
.ghead .iconbtn { width: 36px; height: 36px; }
.gvis .tabs { padding: 0; }
.gvis .tab { padding: 10px 5px; font-size: 13px; }
.gvis .gm > .tabs { border-bottom: none; }
.glaunchrow { justify-content: space-between; padding: 4px 18px 4px 0; }
.glaunch { width: 52px; height: 52px; border-radius: 26px; background: var(--logo-bg); color: var(--logo-ink); display: flex; align-items: center; justify-content: center;
  box-shadow: 0 4px 14px var(--shadow); }
.gtrack { justify-content: space-between; gap: 8px; }
.gytbar { background: var(--card); border-radius: 12px; padding: 6px 12px; gap: 8px; }
.gtitleline { font-weight: 500; }
.glegend { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 12px; }
.glegend li { display: flex; gap: 10px; align-items: flex-start; line-height: 1.5; }
.gnum { flex: none; min-width: 22px; height: 22px; border-radius: 11px; background: var(--red); color: var(--on-red); font-size: 12px; font-weight: 700;
  display: flex; align-items: center; justify-content: center; margin-top: 1px; }
.gnav { display: flex; gap: 8px; flex-wrap: wrap; align-items: center; }
.gnav .btn.grow { flex: 1 1 120px; }
.gtoc { display: flex; flex-direction: column; gap: 8px; }
.gtoc > button { display: flex; gap: 12px; align-items: center; text-align: left; padding: 12px 14px; border-radius: 10px; border: 1px solid var(--line);
  background: var(--card); color: var(--text); font: inherit; cursor: pointer; }
.gtoc > button:hover { background: var(--ctl); }
.gtoc > button:focus-visible { outline: 2px solid var(--focus); outline-offset: 2px; }
.gtocText { display: flex; flex-direction: column; gap: 2px; }
.gsum { font-size: 12px; color: var(--text-2); }
.welcome { position: absolute; inset: 0; z-index: 6; display: flex; align-items: center; justify-content: center; padding: 20px; background: rgba(0,0,0,.6); }
.wcard { width: 100%; max-width: 360px; display: flex; flex-direction: column; gap: 14px; padding: 22px 20px; border-radius: 14px; background: var(--card);
  color: var(--text); box-shadow: 0 10px 32px var(--shadow); }
.wlist { margin: 0; padding-left: 18px; display: flex; flex-direction: column; gap: 4px; color: var(--text-2); line-height: 1.45; }
.wdots { display: flex; gap: 6px; }
.wdots span { width: 8px; height: 8px; border-radius: 4px; background: var(--line-2); }
.wdots span.on { width: 22px; background: var(--red); }
.tiplink { display: block; margin-top: 8px; padding: 0; border: none; background: none; color: var(--link); font: inherit; font-size: 13px;
  text-decoration: underline; cursor: pointer; }
/* 2.71.0 : Essentiel ou Tout voir, cartes repliées, ce qui demande une clé, l'invitation, les clés pour commencer. */
.levelbar .seg button { min-height: 30px; padding: 0 12px; font-size: 13px; }
.foldcard { padding: 0; gap: 0; }
.foldhead { display: flex; align-items: center; gap: 12px; width: 100%; padding: 14px; border: none; background: none; color: var(--text);
  font: inherit; text-align: left; cursor: pointer; border-radius: 10px; }
.foldhead:hover { background: var(--hover); }
.foldhead:focus-visible { outline: 2px solid var(--focus); outline-offset: -2px; }
.foldtext { display: flex; flex-direction: column; gap: 3px; flex: 1; min-width: 0; }
.foldtitle { font-size: 15px; font-weight: 500; }
.foldtext .muted { font-size: 12px; line-height: 1.4; }
.foldchev { display: flex; color: var(--text-2); transition: transform .15s; }
.foldcard.open .foldchev { transform: rotate(180deg); }
.foldbody { display: flex; flex-direction: column; gap: 14px; padding: 0 14px 14px; }
.foldbody > .card { background: var(--bg-2); }
.needkey { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; }
.needkey .needicon { display: flex; color: var(--text-2); }
.needkey .muted { flex: 1; min-width: 160px; }
.keyinvite { flex-direction: row; gap: 12px; align-items: flex-start; }
.keyinvite > .kicon { display: flex; margin-top: 2px; }
.keyinvite .kbody { display: flex; flex-direction: column; gap: 10px; flex: 1; min-width: 0; }
.chip.more { border-style: dashed; color: var(--text-2); }
.keysteps { margin: 0; padding: 0; list-style: none; display: flex; flex-direction: column; gap: 10px; }
.keysteps li { display: flex; align-items: center; gap: 12px; }
.keysteps .knum { width: 26px; height: 26px; border-radius: 13px; background: var(--ctl-h); display: flex; align-items: center; justify-content: center;
  font-size: 13px; font-weight: 600; flex: none; }
.keysteps .ktext { flex: 1; min-width: 0; }
.hostsum { display: flex; align-items: center; gap: 12px; }
.hostsum .hinit { width: 36px; height: 36px; border-radius: 18px; background: var(--ctl-h); display: flex; align-items: center; justify-content: center;
  font-weight: 600; flex: none; }
.hostsum .swtext { flex: 1; min-width: 0; }
/* 2.72.0 : avis sur les interventions, bilan d'antenne, vérification de YouTube Music. */
.aviscard .row { gap: 8px; }
.quote { font-size: 13px; line-height: 1.45; color: var(--text-2); background: var(--bg-2); border-radius: 8px; padding: 10px 12px; }
.avisbtn.on { background: var(--inv); color: var(--on-inv); }
.avisreasons { display: flex; flex-direction: column; gap: 8px; border-top: 1px solid var(--line); padding-top: 12px; }
.avisbubble { position: fixed; right: 84px; bottom: 92px; z-index: 2147483001; max-width: 420px; }
.avispill { display: flex; align-items: center; gap: 8px; background: var(--card); color: var(--text); border: 1px solid var(--line-2);
  border-radius: 26px; padding: 4px 6px 4px 14px; box-shadow: 0 4px 16px var(--shadow); font-size: 14px; }
.avisbox { display: flex; flex-direction: column; gap: 10px; background: var(--card); color: var(--text); border: 1px solid var(--line-2);
  border-radius: 16px; padding: 12px; box-shadow: 0 4px 16px var(--shadow); font-size: 14px; }
.bline { display: flex; gap: 10px; font-size: 13px; line-height: 1.45; align-items: flex-start; }
.bline svg { flex: none; margin-top: 1px; }
.bline.ok svg { color: var(--ok); }
.bline.warn svg { color: var(--amber); }
.bgrid { display: grid; grid-template-columns: 1fr auto; gap: 8px 12px; font-size: 13px; align-items: baseline; }
.bgrid.two { grid-template-columns: 1fr 1fr; }
.bgrid .warntext { color: var(--amber); }
.tonebar { display: flex; height: 12px; border-radius: 6px; overflow: hidden; background: var(--ctl); }
.tonebar span { display: block; height: 100%; }
.tonekey { display: flex; align-items: center; gap: 6px; }
.dot { width: 10px; height: 10px; border-radius: 5px; flex: none; }
.emo-pose { background: var(--emo-pose); }
.emo-expressif { background: var(--amber); }
.emo-dechaine { background: var(--emo-dechaine); }
.emo-intime { background: var(--emo-intime); }
.emo-sobre { background: var(--text-3); }
.stack { display: flex; flex-direction: column; gap: 4px; font-size: 13px; }
.ytbanner { margin: 4px 12px 8px; background: var(--amber-bg); color: var(--amber-text); border: 1px solid var(--amber-line); border-radius: 12px;
  padding: 12px 14px; display: flex; flex-direction: column; gap: 8px; font-size: 13px; line-height: 1.45; }
.ytbanner strong { color: var(--text); font-size: 14px; }
.ytbanner svg { color: var(--amber); flex: none; }
/* 2.77.2 : état d'une clé d'IA, sous la clé (Réglages › IA et clés). */
.keybad { display: flex; flex-direction: column; gap: 4px; background: var(--amber-bg); color: var(--amber-text); border: 1px solid var(--amber-line); border-radius: 10px; padding: 8px 10px; font-size: 13px; }
.keybad strong { color: var(--text); }
.keybad .row { justify-content: flex-start; gap: 6px; }
.keybad svg { color: var(--amber); flex: none; }
.keyok { display: flex; align-items: center; gap: 4px; }
.keyok svg { color: var(--ok); flex: none; }
.ytbanner .muted { color: var(--amber-text); }
.checklist { display: flex; flex-direction: column; font-size: 13px; }
.checkrow { display: flex; align-items: center; gap: 10px; padding: 8px 0; border-bottom: 1px solid var(--line); }
.checkrow:last-child { border-bottom: none; }
.checkrow.ok svg { color: var(--ok); }
.checkrow.casse svg, .checkrow.casse .muted { color: var(--amber); }
.checkrow.off svg { color: var(--text-3); }
/* 2.72.0 : l'assistant de premier lancement. */
.wizard { position: absolute; inset: 0; z-index: 6; display: flex; flex-direction: column; background: var(--bg); }
.wizard .wbody { flex: 1; overflow-y: auto; padding: 12px 20px 20px; display: flex; flex-direction: column; gap: 16px; }
.wizard .wprog { display: flex; align-items: center; gap: 10px; }
.wizard .wbars { display: flex; gap: 6px; flex: 1; }
.wizard .wbars span { flex: 1; height: 4px; border-radius: 2px; background: var(--ctl-h); }
.wizard .wbars span.on { background: var(--red); }
.wizard h1 { margin: 0; font-size: 24px; line-height: 30px; font-weight: 700; }
.wopts { display: flex; flex-direction: column; gap: 10px; }
.wopt { display: flex; align-items: center; gap: 10px; text-align: left; min-height: 60px; padding: 12px 14px; border-radius: 12px;
  border: 1px solid var(--line); background: var(--card); color: var(--text); cursor: pointer; font: inherit; }
.wopt:hover { background: var(--ctl); }
.wopt.on { border: 2px solid var(--text); padding: 11px 13px; background: var(--ctl); }
.wopt .wtxt { flex: 1; display: flex; flex-direction: column; gap: 3px; }
.wopt .wt { font-size: 15px; font-weight: 500; }
.wopt .ws { font-size: 13px; color: var(--text-2); }
.wkey { display: flex; flex-direction: column; gap: 12px; padding: 14px; border-radius: 12px; background: var(--card); border: 1px solid var(--line-2); }
.wkey ol { margin: 0; padding-left: 20px; line-height: 1.6; color: var(--text-2); font-size: 13px; }
.wtitle { display: flex; align-items: center; gap: 10px; }
.wdemo svg { flex: none; width: 18px; height: 18px; margin-top: 1px; }
.wdemo { display: flex; gap: 10px; padding: 12px 14px; border-radius: 12px; background: var(--bg-2); font-size: 12px; line-height: 1.45; color: var(--text-2); }
.wdemo strong { color: var(--text); font-size: 13px; font-weight: 500; }
.wfoot { border-top: 1px solid var(--line); padding: 12px 20px 16px; display: flex; flex-direction: column; gap: 10px; }
.wfoot .btns .btn { min-height: 44px; }
.wlink { align-self: flex-start; border: none; background: transparent; color: var(--link); font: inherit; font-size: 14px; padding: 10px 0; min-height: 44px; cursor: pointer; }
`;
