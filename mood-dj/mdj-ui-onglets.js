// Mood DJ — panneau et moteur DJ (monde isolé de l’extension) : onglets : gérer les styles, En cours, la grille, Historique, Son.
// Les fichiers mdj-*.js puis content.js sont chargés dans l’ordre du manifest et partagent la même portée :
// une fonction d’un fichier peut appeler celle d’un autre, mais le code exécuté au chargement ne doit
// utiliser que ce qui est défini dans les fichiers précédents (vérifié par tests/split.test.js).
'use strict';

// ------------------------------------------------------- gérer les styles
// Retirer ou remettre les styles de base ; ajouter un style : l'IA (Claude ou Gemini, selon ton
// réglage) propose ses sous-styles et une centaine de vrais titres classés, gardés dans ce navigateur.
let stylesView = null; // { add, name, details, count, busy, draft, error, confirmDel, busyId }
const trackKeyOfLine = (l) => { const p = String(l).split('|'); return C.keyOf(p[0] || '', p[1] || ''); };
function uniqueStyleId(label) {
  const base = 'u-' + (C.slugId(label) || 'style');
  let id = base;
  for (let i = 2; C.STYLES.some((s) => s.id === id) || C.BUILTIN_IDS.includes(id) || customStyles.some((s) => s.id === id); i++) id = base + '-' + i;
  return id;
}
function draftLines(id, tracks) {
  return tracks.map((t) => [t.artist, t.title, id, t.sub || '', t.energy || 3, t.year || 0, t.flags || ''].join('|'));
}
async function generateStyle() {
  const v = stylesView;
  const name = (v.name || '').trim();
  if (!name) { v.error = 'Donne un nom au style.'; render(); return; }
  if (C.STYLES.some((s) => s.label.toLowerCase() === name.toLowerCase())) { v.error = 'Ce style existe déjà.'; render(); return; }
  v.busy = true; v.error = ''; v.draft = null; v.busyAt = Date.now(); render();
  // Le bouton montre depuis combien de temps l'IA cherche (ça peut prendre une minute ou deux).
  const tick = setInterval(() => { if (v.busy && (tab === 'reglages' || tab === 'animateurs')) render(); }, 1000);
  try {
    const r = await claude('newstyle', { name, details: (v.details || '').trim(), count: Number(v.count) || 100 });
    if (!r || !r.tracks || r.tracks.length < 10) throw new Error("L'IA n'a trouvé que " + ((r && r.tracks && r.tracks.length) || 0) + ' titres : précise le style et réessaie.');
    v.draft = r;
  } catch (e) {
    v.error = e.message;
  } finally {
    v.busy = false;
    clearInterval(tick);
    render();
  }
}
function acceptDraft() {
  const v = stylesView;
  const r = v.draft;
  const id = uniqueStyleId(r.name);
  customStyles.push({ id, label: r.name, subs: r.subs, kit: r.kit, live: r.live, details: (v.details || '').trim(), tracks: draftLines(id, r.tracks), at: Date.now() });
  store({ customStyles });
  applyStyleSet();
  dlog('session', 'style ajouté', { id, nom: r.name, titres: r.tracks.length, sous_styles: r.subs.map((s) => s[0]).join(', '), famille: r.kit });
  stylesView = { add: false, justAdded: id };
  toast(rawText(inLang('Style « ' + r.name + ' » ajouté : ' + r.tracks.length + ' titres.', 'Style “' + r.name + '” added: ' + r.tracks.length + ' tracks.')), { label: 'Le choisir', fn: () => { sel.style = id; sel.sub = 'all'; stylesView = null; selChanged(); } }, 9000);
  render();
}
async function completeStyle(cs) {
  stylesView.busyId = cs.id; render();
  try {
    const r = await claude('newstyle', { name: cs.label, details: cs.details || '', count: 60, subs: cs.subs, avoid: (cs.tracks || []).map((l) => { const p = l.split('|'); return p[0] + ' – ' + p[1]; }) });
    const have = new Set((cs.tracks || []).map(trackKeyOfLine));
    for (const s of r.subs || []) if (!cs.subs.some((x) => x[0] === s[0]) && cs.subs.length < 8) cs.subs.push(s);
    const fresh = (r.tracks || []).filter((t) => !have.has(C.keyOf(t.artist, t.title)));
    cs.tracks = (cs.tracks || []).concat(draftLines(cs.id, fresh));
    store({ customStyles });
    applyStyleSet();
    toast(rawText(inLang('« ' + cs.label + ' » : ' + fresh.length + ' titres de plus (' + cs.tracks.length + ' en tout).', '“' + cs.label + '”: ' + fresh.length + ' more tracks (' + cs.tracks.length + ' in total).')), null, 6000);
  } catch (e) {
    // Le nom du style tel quel ; le message d'erreur, lui, est un texte de l'interface.
    toast(rawText(cs.label + inLang(' : ', ': ') + tr(e.message)), null, 8000);
  } finally {
    if (stylesView) stylesView.busyId = '';
    render();
  }
}
// 2.63.0 : créer un sous-style dans n'importe quel style (de base ou ajouté) : un nom, des précisions, et l'IA trouve
// de vrais titres de ce sous-style, gardés dans ce navigateur comme ceux des styles ajoutés (customSubs).
function uniqueSubId(styleId, label) {
  const st = C.styleById(styleId);
  const base = 'u-' + (C.slugId(label) || 'sous-style');
  let id = base;
  for (let i = 2; st.subs.some((x) => x[0] === id) || customSubs.some((x) => x.style === styleId && x.id === id); i++) id = base + '-' + i;
  return id;
}
const subStyleChoices = () => C.STYLES.filter((s) => s.id !== 'all');
const subLine = (cs) => { const st = C.STYLES.find((x) => x.id === cs.style); return (st ? (st.custom ? st.label : tr(st.label)) : cs.style) + ' › ' + cs.label; };
async function generateSub() {
  const v = stylesView;
  const name = (v.subName || '').trim();
  const st = C.STYLES.find((x) => x.id === v.subStyle);
  if (!st || st.id === 'all') { v.subError = 'Choisis le style.'; render(); return; }
  if (!name) { v.subError = 'Donne un nom au sous-style.'; render(); return; }
  if (st.subs.some((x) => String(x[1]).toLowerCase() === name.toLowerCase())) { v.subError = 'Ce sous-style existe déjà dans ce style.'; render(); return; }
  v.subBusy = true; v.subError = ''; v.subDraft = null; v.subBusyAt = Date.now(); render();
  const tick = setInterval(() => { if (v.subBusy && stylesView === v) render(); }, 1000);
  const id = uniqueSubId(st.id, name);
  try {
    const r = await claude('newstyle', { name: st.label, subs: st.subs.map((x) => [x[0], x[1]]), subOnly: { id, name }, details: (v.subDetails || '').trim(), count: Number(v.subCount) || 40 });
    if (!r || !r.tracks || r.tracks.length < 8) throw new Error("L'IA n'a trouvé que " + ((r && r.tracks && r.tracks.length) || 0) + ' titres : précise le sous-style et réessaie.');
    v.subDraft = { style: st.id, id, name, tracks: r.tracks };
  } catch (e) {
    v.subError = e.message;
  } finally {
    v.subBusy = false;
    clearInterval(tick);
    render();
  }
}
function chooseSub(styleId, subId) {
  sel.style = styleId;
  sel.sub = styleId + '/' + subId;
  stylesView = null;
  selChanged();
}
function acceptSub() {
  const v = stylesView;
  const d = v.subDraft;
  customSubs.push({ id: d.id, style: d.style, label: d.name, details: (v.subDetails || '').trim(),
    tracks: draftLines(d.style, d.tracks.map((t) => Object.assign({}, t, { sub: d.id }))), at: Date.now() });
  store({ customSubs });
  applyStyleSet();
  dlog('session', 'sous-style ajouté', { style: d.style, id: d.id, nom: d.name, titres: d.tracks.length });
  v.subDraft = null;
  v.subName = '';
  v.subDetails = '';
  toast(rawText(inLang('Sous-style « ' + d.name + ' » ajouté : ' + d.tracks.length + ' titres.', 'Sub-style “' + d.name + '” added: ' + d.tracks.length + ' tracks.')),
    { label: 'Le choisir', fn: () => chooseSub(d.style, d.id) }, 9000);
  render();
}
async function completeSub(cs) {
  stylesView.subBusyId = cs.id + '@' + cs.style; render();
  try {
    const st = C.styleById(cs.style);
    const r = await claude('newstyle', { name: st.label, subs: st.subs.map((x) => [x[0], x[1]]), subOnly: { id: cs.id, name: cs.label }, details: cs.details || '', count: 40,
      avoid: (cs.tracks || []).map((l) => { const p = l.split('|'); return p[0] + ' – ' + p[1]; }) });
    const have = new Set((cs.tracks || []).map(trackKeyOfLine));
    const fresh = (r.tracks || []).filter((t) => !have.has(C.keyOf(t.artist, t.title)));
    cs.tracks = (cs.tracks || []).concat(draftLines(cs.style, fresh.map((t) => Object.assign({}, t, { sub: cs.id }))));
    store({ customSubs });
    applyStyleSet();
    toast(rawText(inLang('« ' + cs.label + ' » : ' + fresh.length + ' titres de plus (' + cs.tracks.length + ' en tout).', '“' + cs.label + '”: ' + fresh.length + ' more tracks (' + cs.tracks.length + ' in total).')), null, 6000);
  } catch (e) {
    toast(rawText(cs.label + inLang(' : ', ': ') + tr(e.message)), null, 8000);
  } finally {
    if (stylesView) stylesView.subBusyId = '';
    render();
  }
}
function deleteSub(cs) {
  // Choisi dans l'ambiance : retiré d'abord (le style reste, en entier ou avec ses autres sous-styles).
  if (C.subsOf(sel, cs.style).includes(cs.id)) sel.sub = C.toggleSub(sel, cs.style, cs.id);
  customSubs = customSubs.filter((x) => x !== cs);
  store({ customSubs });
  applyStyleSet();
  sel.sub = C.cleanSubs(sel);
  saveSel();
  dlog('session', 'sous-style supprimé', { style: cs.style, id: cs.id, nom: cs.label });
  toast(rawText(inLang('Sous-style « ' + cs.label + ' » supprimé.', 'Sub-style “' + cs.label + '” deleted.')), null, 4000);
}
function subStyleCard(v) {
  const choices = subStyleChoices();
  if (!v.subStyle || !choices.some((s) => s.id === v.subStyle)) v.subStyle = (C.styleList(sel.style)[0]) || (choices[0] || {}).id || '';
  const st = C.STYLES.find((x) => x.id === v.subStyle);
  return h('div', { class: 'card' },
    h('h2', { class: 'label white' }, 'Ajouter un sous-style'),
    h('div', { class: 'muted tiphint' }, "Dans un style de base ou ajouté : donne un nom (et, si tu veux, des précisions), l'IA trouve de vrais titres de ce sous-style. Il rejoint les sous-styles du style ; ses titres restent dans ce navigateur."),
    h('label', { class: 'label', for: 'mdj-substyle-st' }, 'Dans le style'),
    h('select', { class: 'select', id: 'mdj-substyle-st', disabled: v.subBusy, onchange: (e) => { v.subStyle = e.target.value; v.subDraft = null; render(); } },
      choices.map((s) => h('option', { value: s.id, selected: s.id === v.subStyle }, styleShown(s)))),
    st && st.subs.length ? h('div', { class: 'muted' }, rawText(tr('Déjà : ') + st.subs.map((x) => subName(st, x[1])).join(', ') + '.')) : null,
    h('label', { class: 'label', for: 'mdj-substyle' }, 'Nom du sous-style'),
    h('input', { class: 'input', id: 'mdj-substyle', type: 'text', maxlength: '30', value: v.subName || '', placeholder: 'ex. Rock breton, Stoner, Chanson réaliste…', disabled: v.subBusy, oninput: (e) => { v.subName = e.target.value; } }),
    h('label', { class: 'label', for: 'mdj-substyle-d' }, 'Précisions (facultatif)'),
    h('input', { class: 'input', id: 'mdj-substyle-d', type: 'text', maxlength: '200', value: v.subDetails || '', placeholder: 'ex. des groupes bretons, des années 70 à aujourd’hui', disabled: v.subBusy, oninput: (e) => { v.subDetails = e.target.value; } }),
    h('div', { class: 'label' }, 'Nombre de titres'),
    seg([['40', '40'], ['60', '60']], String(v.subCount || 40), (id) => { v.subCount = Number(id); render(); }, 'Nombre de titres'),
    !hasKey ? h('div', { class: 'muted' }, 'Il faut une clé Claude ou Gemini (Réglages › IA et clés).') : null,
    h('div', { class: 'btns' }, h('button', { class: 'btn primary small', type: 'button', disabled: v.subBusy || !hasKey, onclick: generateSub },
      v.subBusy ? "L'IA cherche… " + Math.round((Date.now() - (v.subBusyAt || Date.now())) / 1000) + ' s' : "Créer avec l'IA")),
    v.subBusy ? h('div', { class: 'muted' }, 'Ça peut prendre une minute : l’IA cherche de vrais titres de ce sous-style.') : null,
    v.subError ? h('div', { class: 'muted', role: 'alert' }, v.subError) : null,
    v.subDraft ? h('div', { class: 'card pendingamb' },
      // Le nom du sous-style, les artistes et les titres : des données, posées telles quelles.
      h('div', { class: 'label white' }, rawText(subLine({ style: v.subDraft.style, label: v.subDraft.name }) + inLang(' : ', ': ') + tracksText(v.subDraft.tracks.length))),
      h('div', { class: 'muted' }, rawText(tr('Par exemple : ') + v.subDraft.tracks.slice(0, 5).map((t) => t.artist + ' – ' + t.title).join(' · ') + '…')),
      h('div', { class: 'btns' },
        h('button', { class: 'btn primary small', type: 'button', onclick: acceptSub }, 'Ajouter ce sous-style'),
        h('button', { class: 'btn small', type: 'button', onclick: generateSub }, 'Recommencer'),
        h('button', { class: 'btn small', type: 'button', onclick: () => { v.subDraft = null; render(); } }, 'Annuler'))) : null,
    h('div', { class: 'label white' }, 'Mes sous-styles ajoutés'),
    customSubs.length ? null : h('div', { class: 'muted' }, 'Aucun pour le moment.'),
    customSubs.map((cs) => {
      const live = C.STYLES.some((x) => x.id === cs.style);
      const busy = v.subBusyId === cs.id + '@' + cs.style;
      const delKey = cs.id + '@' + cs.style;
      return h('div', { class: 'section', style: { gap: '4px' } },
        h('div', { class: 'row' }, h('span', { class: 'label white' }, rawText(subLine(cs))), pill(tracksText((cs.tracks || []).length))),
        live ? null : h('div', { class: 'muted' }, 'Son style est retiré : remets-le pour entendre ce sous-style.'),
        h('div', { class: 'btns' },
          h('button', { class: 'btn small', type: 'button', disabled: !hasKey || !!v.subBusyId || !live, onclick: () => completeSub(cs) }, busy ? 'Recherche…' : '+ 40 titres'),
          h('button', { class: 'btn small', type: 'button', disabled: !live, onclick: () => chooseSub(cs.style, cs.id) }, 'Le choisir'),
          h('button', {
            class: 'btn small', type: 'button',
            onclick: () => {
              if (v.confirmSubDel !== delKey) { v.confirmSubDel = delKey; render(); return; }
              v.confirmSubDel = '';
              deleteSub(cs);
              render();
            }
          }, v.confirmSubDel === delKey ? 'Confirmer la suppression' : 'Supprimer')));
    }));
}
function toggleBuiltinStyle(id, on) {
  const hidden = new Set(settings.hiddenStyles || []);
  if (on) hidden.delete(id); else hidden.add(id);
  settings.hiddenStyles = [...hidden];
  saveSettings();
  applyStyleSet();
  sel.sub = C.cleanSubs(sel);
  saveSel();
  render();
}
const countByStyle = () => { const m = {}; for (const t of CATALOG) m[t.style] = (m[t.style] || 0) + 1; return m; };

function tabStyles() {
  const v = stylesView;
  const body = h('div', { class: 'body' });
  const counts = countByStyle();
  // Ajouter un style.
  const addCard = h('div', { class: 'card' },
    h('h2', { class: 'label white' }, 'Ajouter un style'),
    h('div', { class: 'muted tiphint' }, "Donne un nom (et, si tu veux, des précisions) : l'IA propose les sous-styles et une centaine de vrais titres classés par énergie et par époque. Ils restent dans ce navigateur, et tu peux en demander d'autres ensuite."),
    h('label', { class: 'label', for: 'mdj-newstyle' }, 'Nom du style'),
    h('input', { class: 'input', id: 'mdj-newstyle', type: 'text', maxlength: '40', value: v.name || '', placeholder: 'ex. Bossa nova, Shoegaze, Musique des Balkans…', disabled: v.busy, oninput: (e) => { v.name = e.target.value; } }),
    h('label', { class: 'label', for: 'mdj-newstyle-d' }, 'Précisions (facultatif)'),
    h('input', { class: 'input', id: 'mdj-newstyle-d', type: 'text', maxlength: '200', value: v.details || '', placeholder: 'ex. plutôt festif, années 70 à aujourd’hui, avec du fest-noz', disabled: v.busy, oninput: (e) => { v.details = e.target.value; } }),
    h('div', { class: 'label' }, 'Nombre de titres'),
    seg([['60', '60'], ['100', '100'], ['120', '120']], String(v.count || 100), (id) => { v.count = Number(id); render(); }, 'Nombre de titres'),
    !hasKey ? h('div', { class: 'muted' }, 'Il faut une clé Claude ou Gemini (Réglages › IA et clés).') : null,
    h('div', { class: 'btns' }, h('button', { class: 'btn primary small', type: 'button', disabled: v.busy || !hasKey, onclick: generateStyle }, v.busy ? "L'IA cherche… " + Math.round((Date.now() - (v.busyAt || Date.now())) / 1000) + ' s' : "Créer avec l'IA")),
    v.busy ? h('div', { class: 'muted' }, 'Ça peut prendre une ou deux minutes : l’IA cherche de vrais titres, puis chacun est vérifié.') : null,
    v.error ? h('div', { class: 'muted', role: 'alert' }, v.error) : null,
    v.draft ? h('div', { class: 'card pendingamb' },
      h('div', { class: 'label white' }, rawText(inLang('« ' + v.draft.name + ' » : ', '“' + v.draft.name + '”: ') + tracksText(v.draft.tracks.length))),
      // Sous-styles écrits par l'IA, artistes et titres : des données, posées telles quelles après le libellé traduit.
      h('div', { class: 'muted' }, rawText(tr('Sous-styles : ') + (v.draft.subs.length ? v.draft.subs.map((s) => s[1] + ' (' + v.draft.tracks.filter((t) => t.sub === s[0]).length + ')').join(', ') : inLang('aucun', 'none')) +
        tr(' · habillage sonore : ') + kitName(v.draft.kit) + '.')),
      h('div', { class: 'muted' }, rawText(tr('Par exemple : ') + v.draft.tracks.slice(0, 5).map((t) => t.artist + ' – ' + t.title).join(' · ') + '…')),
      h('div', { class: 'btns' },
        h('button', { class: 'btn primary small', type: 'button', onclick: acceptDraft }, 'Ajouter ce style'),
        h('button', { class: 'btn small', type: 'button', onclick: generateStyle }, 'Recommencer'),
        h('button', { class: 'btn small', type: 'button', onclick: () => { v.draft = null; render(); } }, 'Annuler'))) : null);
  // Styles ajoutés.
  const mine = h('div', { class: 'card' },
    h('h2', { class: 'label white' }, 'Mes styles ajoutés'),
    customStyles.length ? null : h('div', { class: 'muted' }, 'Aucun pour le moment.'),
    customStyles.map((cs) => h('div', { class: 'section', style: { gap: '4px' } },
      // Le nom du style et de ses sous-styles : des données, posées telles quelles.
      h('div', { class: 'row' }, h('span', { class: 'label white' }, rawText(cs.label)), pill(tracksText((cs.tracks || []).length))),
      h('div', { class: 'muted' }, rawOr((cs.subs || []).map((s) => s[1]).join(', '), 'Sans sous-style')),
      h('div', { class: 'btns' },
        h('button', { class: 'btn small', type: 'button', disabled: !hasKey || !!v.busyId, onclick: () => completeStyle(cs) }, v.busyId === cs.id ? 'Recherche…' : '+ 60 titres'),
        h('button', { class: 'btn small', type: 'button', onclick: () => { sel.style = cs.id; sel.sub = 'all'; stylesView = null; selChanged(); } }, 'Le choisir'),
        h('button', {
          class: 'btn small', type: 'button',
          onclick: () => {
            if (v.confirmDel !== cs.id) { v.confirmDel = cs.id; render(); return; }
            customStyles = customStyles.filter((x) => x.id !== cs.id);
            customSubs = customSubs.filter((x) => x.style !== cs.id);
            store({ customStyles, customSubs });
            applyStyleSet();
            sel.sub = C.cleanSubs(sel); saveSel();
            v.confirmDel = '';
            toast(rawText(inLang('Style « ' + cs.label + ' » supprimé.', 'Style “' + cs.label + '” deleted.')), null, 4000);
            render();
          }
        }, v.confirmDel === cs.id ? 'Confirmer la suppression' : 'Supprimer')))));
  // Styles de base.
  const hidden = new Set(settings.hiddenStyles || []);
  const base = h('div', { class: 'card' },
    h('h2', { class: 'label white' }, 'Styles de base'),
    h('div', { class: 'muted tiphint' }, 'Un style retiré disparaît des choix, et ses titres ne passent plus, même avec « Tous les styles ». Tu peux le remettre quand tu veux.'),
    C.BUILTIN_IDS.filter((id) => id !== 'all').map((id) => {
      const on = !hidden.has(id);
      const lab = (C.BUILTIN_LABELS[id] || id);
      const row = switchRow(lab, on ? (counts[id] || 0) + ' titres au catalogue' : 'Retiré', on, (x) => toggleBuiltinStyle(id, x));
      // Le nombre de titres reste affiché : c'est une information, pas une explication.
      if (row._desc) row._desc.classList.remove('tiphint');
      return row;
    }));
  const subCard = subStyleCard(v);
  append(body, isFull() ? cols([addCard, subCard], [mine, base]) : [addCard, subCard, mine, base]);
  const foot = h('div', { class: 'foot' },
    h('div', { class: 'btns' }, h('button', { class: 'btn', type: 'button', onclick: () => { stylesView = null; render(); } }, "Retour à l'ambiance")));
  return [body, foot];
}

// Radio automatique : ce qu'était l'ambiance avant de l'allumer, pour la retrouver en l'éteignant.
let autoBack = null;
// 2.61.0 : « Mix de ce titre » quand le mini-lecteur de Mood DJ n'est pas à l'écran (panneau sur le côté, où la barre
// de YouTube Music est le seul lecteur) et qu'aucune émission ne tourne : une sélection dans le même esprit que le titre
// qui passe (artistes proches, même style, même énergie). Titre et artiste posés tels quels.
function mixCard() {
  if (miniShown() || (session && session.status !== 'ended')) return null;
  const np = nowPlaying();
  if (!np.videoId) return null;
  return h('div', { class: 'card' },
    h('div', { class: 'row' },
      h('div', { class: 'qtext' },
        h('span', { class: 'muted' }, 'En écoute dans YouTube Music'),
        h('span', { class: 'qt' }, np.title ? trackTitle(np.title) : '—'),
        h('span', { class: 'qa' }, rawText(np.artist))),
      h('button', {
        class: 'btn small', type: 'button', onclick: ctl.mix,
        title: 'Mix de ce titre : une sélection dans le même esprit (artistes proches, même style et même énergie)'
      }, 'Mix de ce titre')));
}

// Les clips pendant une émission : tout de suite, sans « Mettre à jour l'ambiance » (la musique ne change pas de
// style) ; la suite non verrouillée est refaite avec le nouveau choix, comme « Regénérer la suite ».
function applyClipsNow() {
  const s = session;
  if (!s || !(s.status === 'playing' || s.status === 'suspended') || clipMode(s.sel) === clipMode(sel)) return;
  s.sel.clips = clipMode(sel);
  const n = lockedCount(s);
  const cut = s.queue.splice(n);
  for (const t of cut) s.usedKeys.delete(t.key);
  autoDrop(s, cut);
  ensureQueue();
  dlog('session', 'clips vidéo changés pendant l’émission', { choix: s.sel.clips, titres_refaits: cut.length });
  toast('Clips vidéo : dès les prochains titres (la suite non verrouillée est refaite).', null, 5000);
}

function tabAmbiance() {
  if (stylesView) return tabStyles();
  const body = h('div', { class: 'body' });
  // 2.48 : radio automatique. Un interrupteur, un format, et la liberté laissée aux animateurs.
  const auto = isAuto(sel);
  const setAuto = (on) => {
    if (on) {
      autoBack = { style: sel.style, sub: sel.sub, mood: sel.mood, era: sel.era, prompt: sel.prompt, source: sel.source, seed: sel.seed, likesMix: sel.likesMix };
      sel = autoSnap(sel);
      if (!hasKey) toast('La radio automatique demande une clé Claude ou Gemini (Réglages › IA et clés).', null, 8000);
    } else {
      Object.assign(sel, autoBack && autoBack.source !== 'auto' ? autoBack : { source: 'all' });
      autoBack = null;
    }
    selChanged();
  };
  const lib = libertyOf(sel);
  const libVal = h('span', { class: 'label white dose' }, LIB_NAMES[lib]);
  const libNote = h('div', { class: 'muted tiphint' }, libertyNote(lib));
  const setLiberty = (v) => {
    sel.liberty = v;
    // La liberté s'applique tout de suite à l'émission en cours : ce n'est pas un changement d'ambiance.
    if (session && session.source === 'auto' && session.status !== 'ended') session.sel.liberty = v;
  };
  const autoCard = h('div', { class: 'card autocard' + (auto ? ' on' : '') },
    switchRow('Radio automatique', 'Les animateurs font toute la programmation', auto, setAuto),
    auto ? null : h('div', { class: 'muted tiphint' }, 'Choisis un format et lance : l’IA programme les titres dans l’ordre, comme une vraie radio, sans passer par le catalogue. Les animateurs présentent leurs choix, et peuvent changer de cap sur un coup de tête.'),
    // 2.56 : la consigne de la radio, qui a le dernier mot sur le format (sa propre case, voir consigneText).
    auto && hasKey ? consigneSection() : null,
    auto ? h('div', { class: 'section dosebox' },
      h('div', { class: 'row' }, h('label', { class: 'label', for: 'mdj-liberty' }, 'Liberté des animateurs'), libVal),
      h('input', {
        type: 'range', id: 'mdj-liberty', min: '0', max: '100', step: '25', value: String(lib),
        oninput: (e) => { const v = libertyOf({ liberty: e.target.value }); setLiberty(v); libVal.textContent = tr(LIB_NAMES[v]); libNote.textContent = libertyNote(v); },
        onchange: () => { saveSel(); render(); }
      }),
      h('div', { class: 'scale' }, h('span', null, LIB_NAMES[0]), h('span', null, LIB_NAMES[100])),
      libNote) : null,
    auto && !hasKey ? h('div', { class: 'muted warn' }, 'Sans clé Claude ou Gemini, les titres viennent du catalogue intégré, dans le style du format.') : null,
    auto && hasKey && !(settings.radio && settings.claudeAnnounce) ? h('div', { class: 'muted' }, 'Mode radio ou textes de l’IA coupés : la programmation reste automatique, sans envie de virage.') : null);
  const fmt = autoFormat(sel.format);
  const fsub = autoSub(sel);
  const formatSec = auto ? section('Format de la radio', [
    // Un autre format repart de son sous-format d'office.
    chips(AUTO_FORMATS.map((f) => [f.id, f.name]), fmt.id, (id) => { sel = autoSnap(Object.assign({}, sel, { format: id, subformat: id === fmt.id ? sel.subformat : null })); selChanged(); }),
    h('div', { class: 'muted tiphint' }, fmt.desc)]) : null;
  // 2.49 : le sous-format, comme le sous-style d'un style : une époque, une langue ou une couleur du format.
  const subFmtSec = auto ? section('Sous-format · ' + tr(fmt.name), [
    chips(fmt.subs.map((u) => [u.id, u.name]), fsub.id, (id) => { sel = autoSnap(Object.assign({}, sel, { subformat: id })); selChanged(); }),
    fsub.desc ? h('div', { class: 'muted tiphint' }, fsub.desc) : null]) : null;
  const srcSec = (h('div', { class: 'section' },
    h('h2', { class: 'label' }, 'Source des titres'),
    seg(C.SOURCES, sel.source || 'all', (id) => { sel.source = id; sel.seed = null; selChanged(); }, 'Source des titres'),
    h('div', { class: 'muted tiphint' }, sourceNote()),
    sel.source === 'similar' && sel.seed && sel.seed.artist ? h('div', { class: 'row seedrow' },
      h('span', { class: 'label white' }, rawText(tr('Dans l’esprit de ') + sel.seed.artist + (sel.seed.title ? ' – ' + sel.seed.title : ''))),
      h('button', { class: 'x', type: 'button', 'aria-label': 'Ne plus partir de ce titre', title: 'Revenir aux artistes de départ habituels', onclick: () => { sel.seed = null; selChanged(); } }, icon('x', 16))) : null,
    sel.source === 'likes' ? h('div', { class: 'label' }, 'Mélanger avec des titres similaires') : null,
    sel.source === 'likes' ? seg([['off', "Que mes J'aime"], ['1', '1 pour 1'], ['2', '1 pour 2'], ['3', '1 pour 3']], sel.likesMix || 'off', (id) => { sel.likesMix = id; saveSel(); render(); liveUpdate(); }, "Mélange avec des titres similaires") : null,
    sel.source === 'likes' && sel.likesMix && sel.likesMix !== 'off' ? h('div', { class: 'muted tiphint' },
      "Un titre de tes J'aime, puis " + (sel.likesMix === '1' ? 'un titre' : sel.likesMix === '2' ? 'deux titres' : 'trois titres') +
      " d'artistes proches de ceux que tu aimes (leurs « Vous aimerez peut-être aussi » sur YouTube Music), et ainsi de suite. Repère « découverte » dans À suivre.") : null,
    sel.source === 'similar' ? h('div', { class: 'label' }, 'Exploration') : null,
    sel.source === 'similar' ? seg([['proche', 'Artistes proches'], ['loin', 'Plus loin']], settings.similarDepth === 'loin' ? 'loin' : 'proche', (id) => { settings.similarDepth = id; saveSettings(); render(); }, 'Exploration des artistes similaires') : null,
    sel.source === 'similar' ? h('div', { class: 'muted tiphint' }, settings.similarDepth === 'loin'
      ? 'Plus loin : les similaires des similaires, pour sortir des sentiers battus.'
      : 'Artistes proches : les similaires directs des artistes de départ.') : null));
  // 2.77.8 : la part de titres connus (mdj-notoriete.js).
  const fameSec = auto ? null : fameSection();
  // 2.63.0 : clips vidéo, pour toutes les sources (radio automatique comprise).
  const clipNow = clipMode(sel);
  const clipSec = h('div', { class: 'section' },
    h('h2', { class: 'label' }, 'Clips vidéo'),
    seg(CLIP_MODES, clipNow, (id) => { sel.clips = id; saveSel(); applyClipsNow(); render(); }, 'Clips vidéo'),
    h('div', { class: 'muted tiphint' }, clipNow === 'only'
      ? 'Seulement des titres qui ont un clip officiel, lancés en version vidéo. La sélection est plus courte : beaucoup de titres anciens ou rares n’ont pas de clip. Repère « clip » dans À suivre.'
      : clipNow === 'prefer' ? 'Quand un titre a un clip officiel, Mood DJ lance le clip (version vidéo) ; sinon la version titre. Repère « clip » dans À suivre.'
        : 'Mood DJ lance la version titre (le son de l’album). Le bouton Titre / Vidéo de YouTube Music permet toujours de passer au clip.'));
  const live = showLive();
  let steerRow = null;
  const input = h('input', {
    class: 'input', id: 'mdj-prompt', type: 'text', placeholder: 'ex. rock pour rouler la nuit sous la pluie', value: sel.prompt,
    oninput: (e) => { sel.prompt = e.target.value; saveSel(); updateSummary(); if (steerRow) steerRow.hidden = !sel.prompt.trim(); },
    // 2.56.1 : le bandeau « Mettre à jour l'ambiance » apparaît dès qu'on quitte la case.
    onchange: () => liveUpdate(),
    onkeydown: (e) => { if (e.key === 'Enter') { e.preventDefault(); input.blur(); launchOrApply(); } }
  });
  const modelName = (C.MODELS.find((m) => m[0] === settings.model) || C.MODELS[0])[1].split(' · ')[0];
  // 2.77.5 (Luc, 24 décembre ; maquette validée le même jour) : la description compte seule ; ce bouton lui ajoute les
  // réglages du panneau. Visible seulement quand la case est remplie.
  const filled = () => !!(hasKey && sel.prompt && sel.prompt.trim());
  const alone = filled() && !sel.promptPlus;
  steerRow = hasKey ? h('div', { class: 'section steer' },
    switchRow('Diriger avec mes réglages', 'Coupé : ta description compte seule, et tes réglages (style, moment, énergie, humeur, époque) sont en pause. Allumé : ils s’ajoutent à ta description pour choisir les titres et donner le ton. Aucune demande à l’IA en plus.', !!sel.promptPlus, (v) => { sel.promptPlus = v; selChanged(); }),
    sel.promptPlus ? h('div', { class: 'muted' }, rawText(steerText())) : null) : null;
  if (steerRow) steerRow.hidden = !filled();
  const promptSec = (h('div', { class: 'section' },
    // 2.71.0 : « Décris ton ambiance » devient une question.
    h('label', { class: 'label white', for: 'mdj-prompt' }, 'Qu’as-tu envie d’écouter ?'),
    h('div', { class: 'row' }, input,
      // 2.55 : une croix pour vider la case (une description oubliée passe devant la source choisie).
      sel.prompt && sel.prompt.trim() ? h('button', {
        class: 'x', type: 'button', 'aria-label': 'Vider la description', title: 'Vider la description',
        onclick: () => { sel.prompt = ''; saveSel(); render(); }
      }, icon('close', 16)) : null,
      h('button', {
        class: 'sq', type: 'button', 'aria-label': live ? 'Appliquer à l’émission en cours' : 'Demander à Claude', title: live ? 'Appliquer à l’émission en cours' : 'Demander à Claude',
        onclick: () => { if (!sel.prompt.trim()) { input.focus(); return; } launchOrApply(); }
      }, icon('sparkle', 20))),
    // 2.71.0 : sans clé, une ligne neutre (avant : un texte orange, qui faisait croire à une panne).
    hasKey ? h('div', { class: 'muted tiphint' }, 'Envoyé à ' + (settings.textEngine === 'gemini' && hasGemini || !hasClaude ? 'Gemini' : modelName)) : needKey('Avec une clé Claude ou Gemini ; sinon, compose-la juste en dessous.'),
    // 2.53 : petit mémo sur la description qui a le dernier mot, et ce que l'IA en a compris pour l'émission en cours.
    hasKey ? promptMemo() : null,
    steerRow,
    hasKey ? promptUnderstood() : null));
  const divider = h('div', { class: 'divider' }, alone ? 'réglages en pause' : filled() ? 'et dirige-la' : 'ou compose-la');

  // Styles et sous-styles : on peut en allumer plusieurs. Un style sans sous-style choisi est pris en entier.
  const styles = C.styleList(sel.style);
  const multiChips = (options, isOn, onPick) => h('div', { class: 'chips' }, options.map((o) => h('button', {
    type: 'button', class: 'chip' + (isOn(o[0]) ? ' on' : ''), 'aria-pressed': String(isOn(o[0])), onclick: () => onPick(o[0])
  }, o[1])));
  // 2.71.0 : en Essentiel, huit styles (et ceux qui sont choisis), puis « + N autres ».
  const ESS_STYLES = ['all', 'rock', 'pop', 'electro', 'hiphop', 'jazz', 'lofi', 'classique'];
  const ess = essentiel();
  const shownStyles = C.STYLES.filter((x) => !ess || ambMore.styles || ESS_STYLES.includes(x.id) || styles.includes(x.id));
  const hiddenStyles = C.STYLES.length - shownStyles.length;
  const styleBtns = h('div', { class: 'btns' },
    h('button', { class: 'btn small', type: 'button', onclick: () => { stylesView = { add: true }; render(); } }, '+ Ajouter un style'),
    h('button', { class: 'btn small', type: 'button', onclick: () => { stylesView = { add: false, subStyle: styles.length === 1 ? styles[0] : '' }; render(); } }, '+ Ajouter un sous-style'),
    h('button', { class: 'btn small', type: 'button', onclick: () => { stylesView = { add: false }; render(); } }, 'Gérer les styles'));
  const styleSec = section('Style', [
    multiChips(shownStyles.map((x) => [x.id, styleShown(x)]), (id) => (id === 'all' ? !styles.length : styles.includes(id)), (id) => {
      sel.style = C.toggleStyle(sel.style, id);
      sel.sub = C.cleanSubs(sel);
      selChanged();
    }),
    // 2.67.0 : plusieurs styles ne se croisent plus à chaque titre : ils glissent de l'un à l'autre (C.flowCost).
    // 2.70.0 : vers le style voisin d'abord ; avec « Tous les styles » aussi.
    !styles.length ? h('div', { class: 'muted tiphint' }, 'Tous les styles, enchaînés avec cohérence : quelques titres d’un style, puis on glisse vers un style voisin (du hip-hop vers la soul, du blues vers le rock ou la country) ; pas de musique de film entre un hip-hop et une country.') : null,
    styles.length > 1 ? h('div', { class: 'muted tiphint' }, styles.length + ' styles, enchaînés en douceur : quelques titres d’un style, puis on glisse vers un autre, d’abord le plus proche (du hip-hop vers la soul plutôt que vers le rock), chacun à parts égales. Touche un style pour le retirer, « Tous les styles » pour tout effacer.') : null,
    // 2.69 : la musique asiatique et les musiques du monde sont à part.
    h('div', { class: 'muted tiphint' }, 'La Pop asiatique et les Musiques du monde ne passent que si tu les choisis (ou si ta description les demande) : « Tous les styles » ne les prend pas, et un titre asiatique n’entre pas dans une émission rock ou pop.'),
    hiddenStyles ? h('div', { class: 'chips' }, h('button', { type: 'button', class: 'chip more', onclick: () => { ambMore.styles = true; render(); } },
      rawText(inLang('+ ' + hiddenStyles + ' autres', '+ ' + hiddenStyles + ' more')))) : null,
    ess ? null : styleBtns]);
  const subSec = styles.filter((id) => C.styleById(id).subs.length).map((id) => {
    const st = C.styleById(id);
    const mine = C.subsOf(sel, id);
    return section(st.custom ? rawText(tr('Sous-style · ') + st.label) : 'Sous-style · ' + tr(st.label), multiChips([['all', 'Tous']].concat(st.subs.map((x) => [x[0], subShown(st, x[1])])),
      (x) => (x === 'all' ? !mine.length : mine.includes(x)),
      (x) => { sel.sub = C.toggleSub(sel, id, x); selChanged(); }));
  });
  // 2.71.0 : en Essentiel, six moments (et celui qui est choisi), puis « + N autres ».
  const ESS_MOMENTS = ['concentration', 'travail', 'route', 'soiree', 'fete', 'detente'];
  const shownMoments = C.MOMENTS.filter((m) => !ess || ambMore.moments || ESS_MOMENTS.includes(m.id) || m.id === sel.moment);
  const hiddenMoments = C.MOMENTS.length - shownMoments.length;
  const momentMore = hiddenMoments ? h('button', { type: 'button', class: 'chip more', onclick: () => { ambMore.moments = true; render(); } },
    rawText(inLang('+ ' + hiddenMoments + ' autres', '+ ' + hiddenMoments + ' more'))) : null;
  const momentChips = chips(shownMoments.map((m) => [m.id, m.label]), sel.moment, (id) => {
    sel.moment = id;
    sel.energy = C.momentById(id).energy;
    // Un nouveau moment apporte sa propre courbe : la courbe personnalisée est remplacée.
    if (C.hasCustomCurve(sel)) toast("Courbe d'énergie du moment « " + momentName(id) + ' » reprise à la place de ta courbe personnalisée.', null, 4000);
    sel.curve = null;
    selChanged();
  });
  if (momentMore) momentChips.appendChild(momentMore);
  const momentSec = section('Moment', momentChips);

  R.energyVal = h('span', { class: 'label white' }, energyText());
  const range = h('input', {
    type: 'range', id: 'mdj-energy', min: '1', max: '5', step: '1', value: String(sel.energy),
    oninput: (e) => { sel.energy = Number(e.target.value); R.energyVal.textContent = tr(energyText()); updateCurve(); },
    onchange: () => { saveSel(); liveUpdate(); }
  });
  const energySec = (h('div', { class: 'section' },
    h('div', { class: 'row' }, h('label', { class: 'label', for: 'mdj-energy' }, 'Énergie'), R.energyVal),
    range,
    h('div', { class: 'scale' }, h('span', null, 'Très calme'), h('span', null, 'À fond'))));
  const curve = curveCard(sel, null);

  const moodSec = (section(['Humeur ', h('span', { class: 'light' }, '(facultatif)')],
    chips(C.MOODS.map((m) => [m[0], m[1]]), sel.mood, (id) => { sel.mood = sel.mood === id ? null : id; selChanged(); })));
  const eraSec = (section(['Époque ', h('span', { class: 'light' }, '(facultatif)')],
    [eraChips(),
      C.eraList(sel.era).length > 1 ? h('div', { class: 'muted tiphint' }, C.eraText(sel.era) + ' mélangées. Touche une décennie pour la retirer, « Toutes » pour tout effacer.') : null,
      sel.era === 'actuel' ? h('div', { class: 'muted tiphint' }, sel.source === 'likes'
        ? "Actuel : tes J'aime sortis ces 12 derniers mois (date estimée)."
        : "Actuel : titres tirés des playlists de nouveautés de YouTube Music pour ce style.") : null]));

  // 2.77.5 : en pause, les réglages restent là, en gris (on peut les changer : ils serviront si on les rallume).
  if (alone) for (const el of [styleSec, styleBtns, momentSec, energySec, curve, moodSec, eraSec].concat(subSec)) el.classList.add('paused');
  const modeSec = (h('div', { class: 'section' },
    h('h2', { class: 'label' }, 'Mode de lecture'),
    seg([['continu', 'En continu'], ['fixe', 'Sélection fixe']], sel.mode, (id) => { sel.mode = id; saveSel(); render(); }, 'Mode de lecture'),
    h('div', { class: 'muted tiphint' }, sel.mode === 'fixe'
      ? "Toute la sélection est préparée d'un coup, et la courbe d'énergie s'étale sur la durée choisie."
      : "Garde quelques titres d'avance et s'adapte si tu changes d'ambiance en cours de route.")));
  const timing = [];
  // La durée du cycle se règle juste sous la courbe d'énergie qu'elle étire ou resserre.
  const cycleSec = sel.mode === 'continu'
    ? section('Durée du cycle', [
      cycleChips(sel, (id) => { sel.cycle = id; selChanged(); }),
      h('div', { class: 'muted tiphint' }, cycleNote(sel))])
    : null;
  if (sel.mode === 'fixe') {
    timing.push(section('Durée', [chips(C.DURATIONS, sel.duration, (id) => { sel.duration = id; saveSel(); render(); }),
      h('div', { class: 'muted tiphint' }, sel.duration === 'until'
        ? "Heure visée : le titre en cours à cette heure-là est joué jusqu'au bout, puis la sélection s'arrête."
        : 'Durée visée : la sélection peut finir quelques minutes avant ou après, sans jamais couper le dernier titre.')]));
    if (sel.duration === 'until') {
      timing.push(h('div', { class: 'row start' },
        h('label', { class: 'label', for: 'mdj-until' }, 'Fin à'),
        h('input', {
          class: 'input', id: 'mdj-until', type: 'time', value: sel.until, style: { flex: '0 0 130px' },
          onchange: (e) => { sel.until = e.target.value || '18:30'; saveSel(); updateSummary(); if (R.curveEnd) R.curveEnd.textContent = tr(curveEndText(null)); }
        })));
    }
  }
  const radioRow = switchRow('Mode radio', 'Une voix annonce les titres', settings.radio, (v) => { settings.radio = v; saveSettings(); });
  // 2.47 : avant de lancer, trois choix : la musique (cet onglet), l'équipe et la formule d'émission.
  const txt = (t) => document.createTextNode(String(t || ''));
  const pickSelect = (id, label, list, cur, mineLabel, onPick) => h('select', { class: 'select', id, 'aria-label': label, onchange: (e) => onPick(e.target.value) },
    list.filter((x) => x.builtin).map((x) => h('option', { value: x.id, selected: x.id === cur }, x.plain ? txt(x.name) : x.name)),
    list.some((x) => !x.builtin) ? h('optgroup', { label: tr(mineLabel) }, list.filter((x) => !x.builtin).map((x) => h('option', { value: x.id, selected: x.id === cur }, txt(x.name)))) : null);
  const fLine = h('div', { class: 'muted' });
  fLine.textContent = formulaLine();
  const showSec = h('div', { class: 'section showpick' },
    h('h2', { class: 'label' }, 'L’émission'),
    radioRow,
    h('label', { class: 'label', for: 'mdj-amb-team' }, 'Équipe à l’antenne'),
    pickSelect('mdj-amb-team', 'Équipe à l’antenne', teamList().map((t) => Object.assign({ plain: true }, t)), teamId(), 'Mes équipes', (id) => switchTeam(id)),
    h('label', { class: 'label', for: 'mdj-amb-formula' }, 'Formule d’émission'),
    pickSelect('mdj-amb-formula', 'Formule d’émission', formulaList(), formulaId(), 'Mes formules', (id) => switchFormula(id)),
    fLine,
    h('div', { class: 'btns' },
      h('button', { class: 'btn small', type: 'button', onclick: () => setTab('animateurs') }, 'Régler l’équipe'),
      h('button', { class: 'btn small', type: 'button', onclick: () => setTab('emission') }, 'Régler la formule')));
  // 2.71.0 : sans clé, une invitation à en ajouter une (à la place des textes orange) ; « Plus tard » la referme.
  const keyInvite = !hasKey && !settings.keyNudgeOff ? h('div', { class: 'card keyinvite' },
    h('span', { class: 'kicon' }, icon('key', 22)),
    h('div', { class: 'kbody' },
      h('div', null, 'Avec une clé Gemini gratuite, l’IA choisit tes titres et les animateurs écrivent chaque annonce. Deux minutes suffisent.'),
      h('div', { class: 'btns' },
        h('button', { class: 'btn small', type: 'button', onclick: goKeys }, 'Ajouter une clé'),
        h('button', { class: 'btn small', type: 'button', onclick: () => { settings.keyNudgeOff = true; saveSettings(); render(); } }, 'Plus tard')))) : null;
  if (ess && !auto) {
    // 2.71.0 (maquette validée par Luc, 13 décembre) : l'essentiel (décrire, prêtes à l'emploi, style, moment,
    // énergie), le reste replié dans « Affiner », et l'émission en résumé.
    const hn = (settings.hostName || 'Alex').trim() || 'Alex';
    const cn = (settings.cohostName || 'Sam').trim() || 'Sam';
    const names = settings.duo && useGemini() ? inLang(hn + ' et ' + cn, hn + ' and ' + cn) : hn;
    const freq = (C.FREQS.find((f) => f[0] === settings.radioFreq) || C.FREQS[0])[1];
    const radioSum = card(
      h('div', { class: 'row' }, h('h2', { class: 'label white' }, 'Les animateurs'),
        switchBtn('Mode radio', settings.radio, (v) => { settings.radio = v; saveSettings(); render(); })),
      h('div', { class: 'muted' }, settings.radio ? [rawText(names + ' · '), freq] : 'Mode radio coupé : la musique seule, sans voix.'),
      h('div', { class: 'btns' },
        h('button', { class: 'btn small', type: 'button', onclick: () => setTab('animateurs') }, 'Choisir l’équipe'),
        h('button', { class: 'btn small', type: 'button', onclick: () => setTab('emission') }, 'Quand ils parlent')));
    const affiner = foldCard('amb-affiner', 'Affiner', 'Radio automatique, source et notoriété des titres, clips, sous-styles, humeur, époque, courbe d’énergie, durée, mode de lecture',
      () => [autoCard, srcSec, fameSec, clipSec, styleBtns, subSec, curve, cycleSec, moodSec, eraSec, modeSec, timing]);
    const top = [mixCard(), keyInvite, promptSec, presetSection(true)];
    if (isFull()) append(body, [levelBar(), cols([top, radioSum], [styleSec, momentSec, energySec, affiner])]);
    else append(body, [levelBar(), top, divider, styleSec, momentSec, energySec, affiner, radioSum]);
  } else if (isFull()) {
    // Trois colonnes dans l'ordre où l'on compose : d'où viennent les titres, quelle musique, quel rythme.
    // Au centre, cinq colonnes côte à côte, de gauche à droite : style → sous-style → moment → humeur → époque.
    const pcol = (kids) => h('div', { class: 'pcol' }, kids);
    const subCol = subSec.length ? subSec : section('Sous-style', h('div', { class: 'muted' },
      styles.length ? 'Pas de sous-style pour ce choix.' : 'Choisis un ou plusieurs styles à gauche pour voir leurs sous-styles.'));
    const picker = h('div', { class: 'picker' }, pcol(styleSec), pcol(subCol), pcol(momentSec), pcol(moodSec), pcol(eraSec));
    // Radio automatique : le format et son sous-format tiennent lieu de style, de sous-style, d'humeur et d'époque ;
    // reste le moment.
    const autoPicker = auto ? h('div', { class: 'picker' }, pcol(formatSec), pcol(subFmtSec), pcol(momentSec)) : null;
    append(body, [levelBar(), h('div', { class: 'ambgrid' },
      h('div', { class: 'col aleft' }, colTitle('Point de départ'), mixCard(), keyInvite, autoCard, auto ? null : promptSec, auto ? null : card(presetSection(false)), card(ambianceSection()), auto ? null : srcSec, fameSec, card(clipSec), card(showSec)),
      h('div', { class: 'col amid' }, colTitle(auto ? 'Compose ta radio' : alone ? 'Réglages en pause' : filled() ? 'Dirige ta description' : 'Compose ton ambiance'), auto ? autoPicker : picker),
      h('div', { class: 'col aright' }, colTitle('Énergie et durée'), energySec, curve, cycleSec, modeSec, timing))]);
  } else {
    append(body, [levelBar(), auto ? [mixCard(), keyInvite, autoCard, formatSec, subFmtSec, ambianceSection(), momentSec, energySec, curve, cycleSec, modeSec, timing, clipSec, showSec]
      : [mixCard(), keyInvite, autoCard, promptSec, presetSection(false), ambianceSection(), srcSec, fameSec, clipSec, divider, styleSec, subSec, momentSec, energySec, curve, cycleSec, moodSec, eraSec, modeSec, timing, showSec]]);
  }

  const foot = h('div', { class: 'foot' });
  const bar = pendingAmbBar();
  if (bar) foot.appendChild(bar);
  R.summary = h('div', { class: 'muted' }, summaryText());
  foot.appendChild(R.summary);
  // 2.51 : pendant une émission, l'action principale est la mise à jour (bandeau), sans couper la musique. Le bouton
  // du bas, lui, repart de zéro : nouvelle émission, intro, titre en cours coupé. Il ne s'appelle plus « Lancer en
  // continu » et n'est plus le bouton principal.
  const onAir = !!(session && (session.status === 'playing' || session.status === 'preparing' || session.status === 'suspended'));
  if (onAir) {
    foot.appendChild(h('div', { class: 'muted' }, bar ? 'Ou repars de zéro avec ces réglages : « Nouvelle émission » relance tout, avec son intro, et coupe le titre en cours.'
      : 'Une émission est en cours : ce que tu changes ici s’applique avec « Mettre à jour l’ambiance », sans couper la musique. « Nouvelle émission » repart de zéro, avec son intro.'));
  }
  const mainClass = onAir ? 'btn grow' : 'btn primary grow';
  if (sel.mode === 'fixe') {
    foot.appendChild(h('div', { class: 'btns' },
      h('button', { class: mainClass, type: 'button', disabled: starting, onclick: () => startFromUi(false) }, 'Créer la sélection'),
      h('button', { class: 'btn', type: 'button', disabled: starting, onclick: () => startFromUi(true) }, 'Enregistrer en playlist')));
  } else {
    foot.appendChild(h('div', { class: 'btns' },
      h('button', { class: mainClass, type: 'button', disabled: starting, onclick: () => startFromUi(false) }, onAir ? 'Nouvelle émission' : 'Lancer en continu')));
  }
  return [body, foot];
}

// ------------------------------------------------------ onglet En cours
function statusLabel(s) {
  if (s.status === 'preparing') return 'Préparation';
  if (s.status === 'suspended') return 'En pause';
  if (s.status === 'ended') return 'Terminé';
  return ps.paused ? 'En pause' : 'En lecture';
}

// 2.55.3 : « Terminer l'émission ». Une fois demandé : ce qui va se passer, et de quoi revenir en arrière. Rien quand
// la fin est déjà en route d'elle-même (heure d'arrivée d'une sélection fixe atteinte).
// 2.61.0 : le bouton est dans le lecteur du bas (barre de YouTube Music ou mini-lecteur) ; ici seulement en secours,
// quand aucun des deux ne l'a (barre de YouTube Music introuvable ou changée).
function finishRow(s) {
  const recap = recapPossible();
  if (s.finishAsked) {
    const note = s.finishAfter
      ? (recap ? 'Le titre déjà annoncé est le dernier de l’émission : les animateurs feront ensuite le bilan, puis la musique s’arrêtera.' : 'Le titre déjà annoncé est le dernier de l’émission : la musique s’arrêtera ensuite.')
      : (recap ? 'Dernier titre de l’émission : à la fin du morceau, les animateurs font le bilan, puis la musique s’arrête.' : 'Dernier titre de l’émission : la musique s’arrêtera à la fin du morceau.');
    return h('div', { class: 'card' },
      h('div', { class: 'muted' }, note),
      h('div', { class: 'btns' }, h('button', { class: 'btn small', type: 'button', onclick: () => continueShow() }, 'Continuer l’émission')));
  }
  if (s.finishing || finishInPlayer()) return null;
  return h('div', { class: 'btns' }, h('button', {
    class: 'btn grow', type: 'button', onclick: finishShow,
    title: recap ? 'Le titre en cours va au bout, puis les animateurs font le bilan de l’émission (à partir de trois titres écoutés) et la musique s’arrête.'
      : 'Le titre en cours va au bout, puis la musique s’arrête. Pour un bilan des animateurs, active « Bilan de fin d’émission » (onglet Émission).'
  }, 'Terminer l’émission'));
}

function liveNote() {
  const s = session;
  if (!s) return '';
  if (s.status !== 'playing') return s.note || '';
  if (ps.ad) return 'Publicité en cours : Mood DJ reprend juste après.';
  if (s.note) return s.note;
  const parts = [];
  if (s.finishAsked) parts.push(s.finishAfter ? 'Fin de l’émission après le titre annoncé' : 'Dernier titre de l’émission');
  const cur = s.current;
  if (cur && ps.videoId === cur.videoId) {
    const d = ps.duration || cur.duration || 0;
    const rem = d - (ps.time || 0);
    const fade = effectiveFade();
    if (d && rem > 0 && rem < 120) parts.push(fade > 0 ? 'Fondu dans ' + C.fmtTime(Math.max(0, rem - fade)) : 'Titre suivant dans ' + C.fmtTime(rem));
  }
  if (s.timer.endAt) parts.push('Arrêt dans ' + C.fmtDuration(Math.ceil((s.timer.endAt - Date.now()) / 60000)));
  else if (s.timer.kind === 'end') parts.push('Arrêt à la fin du titre');
  if (s.mode === 'fixe' && s.endAt) parts.push('Fin prévue à ' + new Date(s.endAt).toLocaleTimeString(uiLocale(), { hour: '2-digit', minute: '2-digit' }));
  return parts.join(' · ');
}

// Le bloc « suggestions de recherche » de Google, montré tel qu'il est fourni (ses styles, ses liens) dans sa propre
// bulle : Google demande de l'afficher à côté d'un résultat de sa recherche. Rien d'actif n'y entre : ni script, ni
// cadre, ni gestionnaire d'événement, ni lien autre que https.
function searchSuggestEl(html) {
  try {
    const doc = new DOMParser().parseFromString(String(html || ''), 'text/html');
    for (const bad of doc.querySelectorAll('script, iframe, frame, object, embed, link, meta, base, form, input, button, textarea, select')) bad.remove();
    for (const el of doc.querySelectorAll('*')) {
      for (const a of [...el.attributes]) {
        if (/^on/i.test(a.name) || a.name === 'srcdoc') el.removeAttribute(a.name);
        else if (/^(href|src|xlink:href|action|formaction)$/i.test(a.name) && !/^https:\/\//i.test(a.value.trim())) el.removeAttribute(a.name);
      }
      if (el.tagName === 'A') { el.setAttribute('target', '_blank'); el.setAttribute('rel', 'noopener noreferrer'); }
    }
    if (!doc.body || !doc.body.textContent.trim()) return null;
    const host = document.createElement('div');
    host.className = 'gsearch';
    const sh = host.attachShadow({ mode: 'closed' });
    for (const st of doc.querySelectorAll('style')) sh.appendChild(document.importNode(st, true));
    for (const n of [...doc.body.childNodes]) if (n.nodeName !== 'STYLE') sh.appendChild(document.importNode(n, true));
    return host;
  } catch (e) { return null; }
}
// D'où viennent les dates du dernier flash concert proposé aux animateurs (affiché une demi-heure).
function concertNoteCard() {
  const n = concertNote;
  if (!n || Date.now() - n.at > 30 * 60e3) return null;
  return h('div', { class: 'card' },
    // L'artiste et les sources tels quels, entre les morceaux traduits de la phrase.
    h('div', { class: 'muted' }, rawText(tr('Concerts de ') + n.artist + tr(' : dates trouvées par la recherche Google de Gemini') + (n.sources && n.sources.length ? ' (' + n.sources.slice(0, 3).join(', ') + ')' : '') + tr('. À vérifier auprès de la billetterie.'))),
    n.suggest ? searchSuggestEl(n.suggest) : null);
}
function tabEnCours() {
  const s = session;
  const body = h('div', { class: 'body' });
  // 2.47 : l'historique des émissions est une vue de cet onglet.
  body.appendChild(liveNav());
  if (!s) {
    body.appendChild(h('div', { class: 'empty' },
      h('div', { class: 'label white' }, 'Aucune sélection en cours'),
      h('div', { class: 'muted' }, 'Choisis une ambiance et lance une sélection.'),
      h('button', { class: 'btn', type: 'button', onclick: () => setTab('ambiance') }, "Aller à l'onglet Ambiance")));
    return [body];
  }
  const full = isFull();
  const colA = [];
  const colB = [];
  const colC = [];
  colA.push(h('div', { class: 'section' },
    h('div', { class: 'muted' }, 'Ambiance'),
    h('div', { class: 'big' }, rawText(selLabelUi(s.sel))),
    h('div', { class: 'pills' },
      pill({ auto: 'Radio automatique', claude: 'Proposé par Claude', likes: "Mes J'aime", live: 'Nouveautés YouTube Music', similar: 'Artistes similaires' }[s.source] || 'Catalogue intégré'),
      s.source === 'auto' ? pill(libertyPill(s.sel)) : null,
      s.discover ? pill('Découverte') : null,
      promptUsed(s.sel) && !s.sel.promptPlus ? null : pillRaw(styleTextUi(s.sel)),
      momentKnown(s) ? pill(C.momentById(s.sel.moment).label) : null,
      pill(inLang('Énergie ', 'Energy ') + s.sel.energy),
      s.sel.mood ? pill(moodLabel(s.sel.mood)) : null,
      pill(s.mode === 'fixe' ? 'Sélection fixe · ' + C.fmtDuration(s.targetSec / 60) : 'En continu'),
      clipMode(s.sel) === 'any' ? null : pill(clipMode(s.sel) === 'only' ? 'Clips uniquement' : 'Clips de préférence'))));
  // 2.61.0 : plus de carte « En lecture » (pochette, titre, Passer, Pause, Arrêter). Le lecteur du bas fait déjà tout
  // cela : la barre de YouTube Music (avec « Terminer l'émission » ajouté après ⏭), ou en pleine page le mini-lecteur de
  // Mood DJ. Restent ici la ligne d'infos (fondu, minuterie, fin prévue, publicité), masquée quand elle est vide, la carte
  // « dernier titre » après « Terminer l'émission », la reprise quand Mood DJ s'est mis en pause tout seul, et
  // « Terminer l'émission » en secours si le lecteur du bas ne l'a pas.
  R.note = h('div', { class: 'stat' }, icon('mic', 16), h('span', null, ''));
  R.note.hidden = !liveNote();
  colA.push(R.note);
  if (s.status === 'playing') {
    const finishEl = finishRow(s);
    if (finishEl) colA.push(finishEl);
  } else if (s.status === 'suspended') {
    colA.push(h('div', { class: 'card' },
      h('div', { class: 'muted' }, 'Le cycle, les annonces et les interludes reprennent avec « Reprendre ».'),
      h('div', { class: 'btns' },
        h('button', { class: 'btn primary grow', type: 'button', onclick: resume }, 'Reprendre'),
        h('button', { class: 'btn grow', type: 'button', onclick: () => { s.status = 'ended'; render(); } }, 'Terminer'))));
  }
  // 2.72.0 : la dernière intervention et ton avis (👍 / 👎, puis une raison).
  const avisEl2 = avisCard(s);
  if (avisEl2) colA.push(avisEl2);
  // 2.53 : ce que l'IA a compris de la description (affiché tel quel).
  // 2.56 : ce que l'IA a compris de la consigne d'une radio automatique.
  if ((s.source === 'claude' || s.source === 'auto') && s.focus && s.focus.sum) colA.push(understoodLine(s));
  // Radio automatique : le fil de la programmation en cours, écrit par l'IA (affiché tel quel).
  if (s.source === 'auto' && s.auto && s.auto.thread && s.status !== 'ended') {
    const th = h('div', { class: 'muted' });
    th.textContent = (uiIsEnglish() ? 'Programming: ' : 'Programmation : ') + s.auto.thread;
    colA.push(th);
  }
  // Nouvelle ambiance en attente derrière les titres déjà prévus : on peut l'avancer.
  const ch = s.ambianceChange;
  if (ch && ch.pending && !ch.done && s.status !== 'ended') {
    // 2.51 : une nouvelle source se prépare, la musique continue.
    colA.push(h('div', { class: 'card' }, h('div', { class: 'muted' },
      rawText(inLang('Préparation de la nouvelle ambiance : « ' + ch.to + ' »… La musique continue.', 'Preparing the new vibe: “' + (ch.toEn || ch.to) + '”… The music keeps playing.')))));
  } else if (ch && !ch.done && s.status === 'playing') {
    const waiting = s.queue.filter((t) => ch.locked.includes(t.key)).length;
    const after = (waiting ? ', après ' + (waiting === 1 ? 'le titre déjà prévu' : 'les ' + waiting + ' titres déjà prévus') : ', dès le prochain titre') + '.';
    // Le cap d'un virage est écrit par l'IA : affiché tel quel, sans traduction par morceaux.
    const turnLine = ch.auto ? h('div', { class: 'muted' }) : null;
    if (turnLine) turnLine.textContent = (uiIsEnglish() ? 'Turn ahead: “' + ch.to + '”' + (ch.by ? ' (' + ch.by + '’s idea)' : '') : 'Virage prévu : « ' + ch.to + ' »' + (ch.by ? ' (une envie de ' + ch.by + ')' : '')) + tr(after);
    colA.push(h('div', { class: 'card' },
      turnLine || h('div', { class: 'muted' }, rawText(inLang('Nouvelle ambiance prévue : « ' + ch.to + ' »', 'New vibe planned: “' + (ch.toEn || ch.to) + '”') + tr(after))),
      h('div', { class: 'btns' },
        waiting && !ch.now ? h('button', { class: 'btn small', type: 'button', onclick: changeAmbianceNow }, 'Changer maintenant') : null,
        canUndoAmb(s) ? h('button', { class: 'btn small', type: 'button', title: 'Revenir à l’ambiance d’avant, tant que la nouvelle n’a pas commencé', onclick: undoAmbiance }, 'Annuler') : null)));
  }
  // Réglages modifiés dans l'onglet Ambiance, pas encore appliqués.
  if (pendingAmb(s)) {
    colA.push(h('div', { class: 'card' },
      h('div', { class: 'muted' }, 'Des changements d’ambiance attendent ta validation dans l’onglet Ambiance.'),
      h('div', { class: 'btns' }, h('button', { class: 'btn small', type: 'button', onclick: () => setTab('ambiance') }, 'Voir'))));
  }
  // Flash concert : la source des dates, et les suggestions de recherche de Google.
  const concertEl = concertNoteCard();
  if (concertEl) colA.push(concertEl);
  const curveEl = curveCard(s.sel, s);
  let cycleEl = null;
  if (s.mode === 'continu' && (s.status === 'playing' || s.status === 'suspended')) {
    cycleEl = (section('Durée du cycle', [
      cycleChips(s.sel, (id) => {
        sel.cycle = id;
        saveSel();
        s.sel.cycle = id;
        if (!(s.timer.endAt && s.sel.moment === 'coucher')) setSpan(s, C.cycleMinutes(s.sel));
        for (const t of s.queue.splice(lockedCount(s))) s.usedKeys.delete(t.key);
        ensureQueue();
        render();
      }),
      h('div', { class: 'muted tiphint' }, cycleNote(s.sel))]));
  }
  // En pleine page, le titre en cours passe en tête ; la courbe vient après.
  if (!full) colA.push(curveEl, cycleEl);

  // En pleine page : la courbe à gauche, la durée du cycle à sa droite et la minuterie dessous (tout
  // tient à l'écran). La minuterie est ajoutée plus bas, dans le même bloc.
  const curveSide = full ? h('div', { class: 'cpr' }, cycleEl) : null;
  // Pleine page : ce bloc s'étend sous « En ce moment » et « À suivre », jusqu'aux dédicaces.
  const curveBlock = full ? h('div', { class: 'curvepair' }, h('div', { class: 'cpl' }, curveEl), curveSide) : null;

  const shown = full ? 10 : 8;
  const upcoming = s.queue.slice(0, shown);
  const list = h('div', { class: 'section' }, h('h2', { class: 'label' }, 'À suivre' + (s.queue.length > shown ? ' (' + s.queue.length + ' titres)' : '')));
  if (!upcoming.length) {
    list.appendChild(h('div', { class: 'muted' }, s.status === 'ended' ? (s.finishAsked ? 'Émission terminée.' : 'Sélection terminée.')
      : s.finishAsked ? 'Plus rien : l’émission se termine après ce titre.' : s.filling ? 'Recherche des titres…' : 'Rien pour le moment.'));
  }
  const lockN = lockedCount(s);
  upcoming.forEach((t, i) => {
    const row = list.appendChild(h('div', { class: 'qitem' },
      h('div', { class: 'qtext' }, h('span', { class: 'qt' }, trackTitle(t.title)),
        h('span', { class: 'qa' }, rawText(t.artist), i < lockN && s.status !== 'ended' ? h('span', { class: 'qlock', title: programmeOn() ? 'Verrouillé : ce titre est annoncé au programme, il ne changera pas' : 'Verrouillé : ce titre ne changera pas, son annonce est déjà prête' }, ' · verrouillé') : null,
          changeFor(s, t) && (i === 0 || !changeFor(s, s.queue[i - 1])) ? h('span', { class: 'qlock', title: "L'animateur annoncera la nouvelle ambiance sur ce titre" }, s.ambianceChange.auto ? ' · virage' : ' · nouvelle ambiance') : null,
          s.mix && t.simFrom ? h('span', { class: 'qlock', title: rawText(tr('Découverte : artiste proche de ') + t.simFrom) }, ' · découverte') : null,
          t.dedic && !t.dedic.done ? h('span', { class: 'qlock', title: t.dedic.to ? rawText(inLang('Pour ', 'For ') + t.dedic.to) : '' }, t.request ? ' · demande' : ' · dédicace') : null,
          // La raison du choix est écrite par l'IA : au survol, telle quelle.
          t.pick ? h('span', { class: 'qlock', title: rawText(t.pick.why) }, rawText(tr(' · choix de ') + t.pick.name)) : null,
          // 2.73.0 : un titre proposé par un invité, la contre-offre de l'animateur, la sélection de l'invité.
          t.gpick ? h('span', { class: 'qlock', title: rawText(t.gpick.why || '') }, rawText(gpickLabel(t.gpick))) : null,
          t.clip ? h('span', { class: 'qlock', title: 'Clip officiel : il passe en version vidéo' }, ' · clip') : null)),
      energyBars(t.energy),
      s.status === 'ended' ? null : h('button', {
        class: 'x', type: 'button', 'aria-label': rawText(inLang('Retirer ', 'Remove ') + t.title),
        onclick: () => { const r = s.queue.splice(i, 1)[0]; if (r) s.failedKeys.add(r.key); ensureQueue(); render(); }
      }, icon('x', 16))));
    // Radio automatique : la raison du titre, écrite par l'IA (au survol, telle quelle).
    if (t.why && row.firstChild) row.firstChild.title = t.why;
  });
  colB.push(list);

  if (s.status === 'playing' || s.status === 'suspended') {
    const notes = {
      off: 'La musique continue jusqu’à la fin de la sélection.',
      end: 'La lecture s’arrête à la fin du titre en cours.'
    };
    colC.push(dedicCard(s));
    const timerEl = h('div', { class: 'section' },
      h('h2', { class: 'label' }, 'Minuterie'),
      chips(C.TIMERS, s.timer.kind, setTimer),
      h('div', { class: 'muted tiphint' }, notes[s.timer.kind] || 'Le volume baisse doucement sur la dernière minute, puis la lecture s’arrête.'));
    if (full) curveSide.appendChild(timerEl); else colC.push(timerEl);
  }
  if (full) {
    const grid = cols([colTitle('En ce moment')].concat(colA), [colTitle('À suivre')].concat(colB), colC.length ? [colTitle('Dédicaces')].concat(colC) : null);
    if (curveBlock) { grid.classList.add('withcurve'); grid.appendChild(h('div', { class: 'curverow' }, curveBlock)); }
    append(body, grid);
  }
  else append(body, [colA, colB, colC]);

  const foot = h('div', { class: 'foot' });
  const btns = h('div', { class: 'btns' });
  if (s.status === 'playing' || s.status === 'suspended') {
    if (s.mode === 'fixe') {
      btns.appendChild(h('button', {
        class: 'btn grow', type: 'button',
        // 2.55.3 : prolonger annule aussi « Terminer l'émission » (les titres retirés reviennent).
        onclick: () => { if (s.finishAsked) continueShow(true); s.recapP = null; s.targetSec += 1800; if (s.endAt) s.endAt += 1800000; s.ending = false; s.finishing = false; ensureQueue(); toast('Sélection prolongée de 30 minutes.'); render(); }
      }, 'Prolonger de 30 min'));
    } else if (!s.finishAsked) {
      btns.appendChild(h('button', {
        class: 'btn grow', type: 'button',
        onclick: () => { const n = lockedCount(s); const cut = s.queue.splice(n); for (const t of cut) s.usedKeys.delete(t.key); autoDrop(s, cut); ensureQueue(); toast('Suite regénérée (' + (n === 1 ? 'le prochain titre reste verrouillé' : 'les ' + n + ' prochains titres restent verrouillés') + ').'); render(); }
      }, 'Regénérer la suite'));
    }
  } else if (s.status === 'ended') {
    btns.appendChild(h('button', { class: 'btn grow', type: 'button', onclick: () => setTab('ambiance') }, 'Nouvelle sélection'));
  }
  btns.appendChild(h('button', { class: 'btn', type: 'button', onclick: () => savePlaylist(s) }, 'Enregistrer en playlist'));
  foot.appendChild(btns);
  return [body, foot];
}

function updateLive() {
  updateMini();
  const s = session;
  if (!s || !R.note) return;
  const span = R.note.lastChild;
  const note = liveNote();
  if (span) span.textContent = tr(note);
  R.note.hidden = !note;
  if (R.markerLine) {
    const p = posFromSec(s, contentTime(s));
    const x = (10 + p * 320).toFixed(1);
    R.markerLine.setAttribute('x1', x);
    R.markerLine.setAttribute('x2', x);
  }
}

// Carte « Dédicace ou demande » de l'onglet En cours. Le brouillon survit aux rafraîchissements.
const dedDraft = { to: '', msg: '', ask: '', from: '' };
let dedSending = false;
function dedicCard(s) {
  const field = (k, id, label, ph, max) => h('div', { class: 'section', style: { gap: '4px' } },
    h('label', { class: 'label', for: id }, label),
    h('input', { class: 'input', id, type: 'text', maxlength: String(max), placeholder: ph, value: dedDraft[k], oninput: (e) => { dedDraft[k] = e.target.value; } }));
  const pending = s.queue.filter((t) => t.dedic && !t.dedic.done).length;
  return h('div', { class: 'card' },
    h('h2', { class: 'label white' }, 'Dédicace ou demande'),
    h('div', { class: 'muted tiphint' }, 'Les animateurs la lisent juste avant le prochain titre. Avec un titre demandé, il passe juste après celui en cours.'),
    field('to', 'mdj-ded-to', 'Pour', 'ex. Marie, qui fête ses 30 ans', 60),
    field('msg', 'mdj-ded-msg', 'Message (facultatif)', 'ex. Bon anniversaire, on pense fort à toi !', 280),
    field('ask', 'mdj-ded-ask', 'Titre demandé (facultatif)', "ex. Tri Martolod d'Alan Stivell", 120),
    field('from', 'mdj-ded-from', 'De la part de', rawOr((settings.listenerName || '').trim(), 'ton prénom'), 40),
    h('div', { class: 'btns' }, h('button', {
      class: 'btn primary grow', type: 'button', disabled: dedSending || !settings.radio,
      onclick: async () => {
        dedSending = true; render();
        const ok = await sendDedication({ to: dedDraft.to, msg: dedDraft.msg, ask: dedDraft.ask, from: dedDraft.from || settings.listenerName || '' }).catch((e) => { toast(e.message); return false; });
        dedSending = false;
        if (ok) { dedDraft.to = ''; dedDraft.msg = ''; dedDraft.ask = ''; }
        render();
      }
    }, dedSending ? 'Recherche…' : "Envoyer à l'antenne")),
    !settings.radio ? h('div', { class: 'muted warn' }, 'Active le mode radio pour que les animateurs la lisent.') : null,
    pending ? h('div', { class: 'muted' }, pending + (pending > 1 ? ' dédicaces en attente.' : ' dédicace en attente.')) : null);
}

// ----------------------------------------------- Réglages : la grille
const gridDraft = { id: '', name: '', days: [], time: '20:00', minutes: 60, amb: '', wake: false };
const DAY_ORDER = [1, 2, 3, 4, 5, 6, 0];
function resetGridDraft() { Object.assign(gridDraft, { id: '', name: '', days: [], time: '20:00', minutes: 60, amb: '', wake: false }); }
function saveGridEntry() {
  const name = gridDraft.name.trim().slice(0, 50);
  if (!name) { toast("Donne un nom à l'émission."); return; }
  if (!gridDraft.days.length) { toast('Choisis au moins un jour.'); return; }
  if (!/^\d{1,2}:\d{2}$/.test(gridDraft.time)) { toast("Choisis l'heure de début."); return; }
  const list = (settings.schedule || []).slice();
  const prev = list.find((x) => x.id === gridDraft.id);
  const e = {
    id: gridDraft.id || uid(), name, days: gridDraft.days.slice().sort(), time: gridDraft.time, minutes: Number(gridDraft.minutes) || 0,
    amb: gridDraft.amb, sel: gridDraft.amb ? null : (prev && !prev.amb && prev.sel ? prev.sel : clone(ambSnap(sel))), wake: !!gridDraft.wake, on: prev ? prev.on !== false : true
  };
  const i = list.findIndex((x) => x.id === e.id);
  if (i >= 0) list[i] = e; else list.push(e);
  settings.schedule = list;
  saveSettings();
  toast(rawText(i >= 0 ? inLang('Émission « ' + name + ' » modifiée.', 'Show “' + name + '” updated.') : inLang('Émission « ' + name + ' » ajoutée à la grille.', 'Show “' + name + '” added to the schedule.')), null, 4000);
  resetGridDraft();
  render();
}
function gridCard() {
  const list = (settings.schedule || []).slice().sort((a, b) => a.time.localeCompare(b.time));
  const nx = nextScheduled();
  // Les lignes de la grille sont écrites directement dans les deux langues (jours, heure, noms insérés).
  const daysText = (d) => (d.length === 7 ? inLang('tous les jours', 'every day') : d.length === 5 && [1, 2, 3, 4, 5].every((x) => d.includes(x)) ? inLang('en semaine', 'on weekdays')
    : d.length === 2 && d.includes(0) && d.includes(6) ? inLang('le week-end', 'on weekends') : DAY_ORDER.filter((x) => d.includes(x)).map(dayName).join(' '));
  const rowText = (e) => daysText(e.days) + inLang(' à ' + e.time.replace(':', ' h '), ' at ' + e.time) + ' · ' + (e.minutes ? C.fmtDuration(e.minutes) : inLang('en continu', 'continuous')) +
    ' · ' + (e.amb ? inLang('ambiance « ' + e.amb + ' »', 'vibe “' + e.amb + '”') : (e.sel ? styleTextUi(e.sel) : inLang('réglages actuels', 'current settings'))) + (e.on === false ? inLang(' · en pause', ' · paused') : '');
  const rows = list.map((e) => h('div', { class: 'qitem' },
    h('div', { class: 'qtext' },
      h('span', { class: 'qt' }, rawText((e.wake ? '⏰ ' : '') + e.name)),
      h('span', { class: 'qa' }, rawText(rowText(e)))),
    h('button', { class: 'x', type: 'button', title: e.on === false ? 'Réactiver' : 'Mettre en pause', 'aria-label': rawText((e.on === false ? inLang('Réactiver ', 'Resume ') : inLang('Mettre en pause ', 'Pause ')) + e.name),
      onclick: () => { e.on = e.on === false; saveSettings(); render(); } }, icon(e.on === false ? 'play' : 'pause', 14)),
    h('button', { class: 'x', type: 'button', title: 'Modifier', 'aria-label': rawText(inLang('Modifier ', 'Edit ') + e.name),
      onclick: () => { Object.assign(gridDraft, { id: e.id, name: e.name, days: e.days.slice(), time: e.time, minutes: e.minutes || 0, amb: e.amb || '', wake: !!e.wake }); render(); } }, icon('sparkle', 14)),
    h('button', { class: 'x', type: 'button', title: 'Lancer maintenant', 'aria-label': rawText(inLang('Lancer ' + e.name + ' maintenant', 'Start ' + e.name + ' now')), onclick: () => startScheduled(e) }, icon('next', 14)),
    h('button', { class: 'x', type: 'button', title: 'Supprimer', 'aria-label': rawText(inLang('Supprimer ', 'Delete ') + e.name),
      onclick: () => {
        settings.schedule = (settings.schedule || []).filter((x) => x.id !== e.id); saveSettings(); render();
        toast(rawText(inLang('« ' + e.name + ' » retirée de la grille.', '“' + e.name + '” removed from the schedule.')), { label: 'Annuler', fn: () => { settings.schedule = (settings.schedule || []).concat([e]); saveSettings(); render(); } }, 6000);
      } }, icon('x', 14))));
  const nameIn = h('input', { class: 'input', id: 'mdj-grid-name', type: 'text', maxlength: '50', placeholder: 'ex. Rock du jeudi soir', value: gridDraft.name, oninput: (ev) => { gridDraft.name = ev.target.value; } });
  const timeIn = h('input', { class: 'input', id: 'mdj-grid-time', type: 'time', value: gridDraft.time, style: { flex: '0 0 130px' }, onchange: (ev) => { gridDraft.time = ev.target.value || '20:00'; } });
  return h('div', { class: 'card' },
    h('h2', { class: 'label white' }, "Grille des émissions"),
    h('div', { class: 'muted' }, nx ? rawText(inLang('Prochaine émission : « ' + nx.e.name + ' », ', 'Next show: “' + nx.e.name + '”, ') + whenText(nx.at, uiIsEnglish()) + '.') : 'Programme des émissions à heure fixe, ou un réveil en musique.'),
    rows.length ? h('div', { class: 'histlist' }, rows) : null,
    h('div', { class: 'subhead' }, h('span', null, gridDraft.id ? "Modifier l'émission" : 'Nouvelle émission')),
    h('div', { class: 'section', style: { gap: '4px' } }, h('label', { class: 'label', for: 'mdj-grid-name' }, 'Nom'), nameIn),
    h('div', { class: 'label' }, 'Jours'),
    h('div', { class: 'chips' }, DAY_ORDER.map((d) => h('button', {
      type: 'button', class: 'chip' + (gridDraft.days.includes(d) ? ' on' : ''), 'aria-pressed': String(gridDraft.days.includes(d)),
      onclick: () => { gridDraft.days = gridDraft.days.includes(d) ? gridDraft.days.filter((x) => x !== d) : gridDraft.days.concat(d); render(); }
    }, dayName(d)))),
    h('div', { class: 'row start' }, h('label', { class: 'label', for: 'mdj-grid-time' }, 'Début'), timeIn),
    h('label', { class: 'label', for: 'mdj-grid-dur' }, 'Durée'),
    h('select', { class: 'select', id: 'mdj-grid-dur', onchange: (ev) => { gridDraft.minutes = Number(ev.target.value); } },
      [[0, 'En continu (jusqu\'à ce que tu arrêtes)'], [30, '30 min'], [45, '45 min'], [60, '1 h'], [90, '1 h 30'], [120, '2 h'], [180, '3 h'], [240, '4 h']]
        .map((o) => h('option', { value: String(o[0]), selected: Number(gridDraft.minutes) === o[0] }, o[1]))),
    h('label', { class: 'label', for: 'mdj-grid-amb' }, 'Ambiance'),
    h('select', { class: 'select', id: 'mdj-grid-amb', onchange: (ev) => { gridDraft.amb = ev.target.value; } },
      h('option', { value: '', selected: !gridDraft.amb }, gridDraft.id ? 'Celle enregistrée avec cette émission' : "Les réglages actuels de l'onglet Ambiance"),
      savedAmb.map((a) => h('option', { value: a.name, selected: gridDraft.amb === a.name }, rawText(tr('Mes ambiances : ') + a.name)))),
    savedAmb.length ? h('div', { class: 'muted tiphint' }, 'Une de tes ambiances amène aussi sa formule d’émission.') : null,
    switchRow('Réveil en douceur', "Ouvre YouTube Music si besoin, volume qui monte doucement sur trois minutes, animateurs du matin", gridDraft.wake, (v) => { gridDraft.wake = v; }),
    h('div', { class: 'btns' },
      h('button', { class: 'btn primary grow', type: 'button', onclick: saveGridEntry }, gridDraft.id ? 'Enregistrer' : 'Ajouter à la grille'),
      gridDraft.id ? h('button', { class: 'btn', type: 'button', onclick: () => { resetGridDraft(); render(); } }, 'Annuler') : null),
    h('div', { class: 'muted' }, "Chrome doit être ouvert et l'ordinateur allumé (pas en veille) à l'heure prévue. Si aucun onglet YouTube Music n'est ouvert, Mood DJ en ouvre un. Selon les réglages de Chrome, la musique peut attendre un clic sur la page pour démarrer."));
}

// --------------------------------------------------- onglet Historique
const histOpen = new Set();
function fmtShowDate(at, end) {
  const d = new Date(at);
  const day = d.toLocaleDateString(uiLocale(), { weekday: 'short', day: 'numeric', month: 'short' });
  const hm = (x) => new Date(x).toLocaleTimeString(uiLocale(), { hour: '2-digit', minute: '2-digit' });
  const min = Math.max(1, Math.round((end - at) / 60000));
  return day + ' · ' + hm(at) + ' → ' + hm(end) + ' (' + C.fmtDuration(min) + ')';
}
// Journal d'antenne (2.46) : ce que les animateurs ont dit pendant une émission, une ligne par intervention.
const AIR_CAT_EN = { titres: 'intro', anecdotes: 'trivia', discussions: 'music talk', jeux: 'game', bavardage: 'chit-chat' };
function saidList(e) {
  const said = airJournal.filter((x) => x.sid === e.id);
  if (!said.length) return null;
  const en = uiIsEnglish();
  const hm = (t) => new Date(t).toLocaleTimeString(uiLocale(), { hour: '2-digit', minute: '2-digit' });
  // Le texte vient de l'IA, dans la langue de la radio : il est affiché tel quel, jamais traduit par morceaux.
  // 2.52 : les familles de thèmes de l'intervention, pour voir ce qui se repose ensuite.
  const famsOf = (x) => (x.fam || []).map((id) => { const f = themeFam(id); return f ? (en ? f.en : f.name) : ''; }).filter(Boolean);
  const line = (x) => {
    const el = h('div', { class: 'muted' });
    const fams = famsOf(x);
    // 2.52.1 : et ses motifs (les objets, personnages ou gags qu'elle a utilisés, épuisés pour le reste de l'émission).
    const mot = x.mot || [];
    el.textContent = hm(x.t) + ' · ' + ((en ? AIR_CAT_EN : AIR_CAT)[x.cat] ? (en ? AIR_CAT_EN : AIR_CAT)[x.cat] + ' · ' : '') + x.idea + (fams.length ? (en ? ' — themes: ' : ' — thèmes : ') + fams.join(', ') : '') +
      (mot.length ? (en ? ' — motifs: ' : ' — motifs : ') + mot.join(', ') : '');
    return el;
  };
  return h('div', { class: 'section saidlist', style: { gap: '4px' } },
    h('div', { class: 'label' }, 'Ce qui a été dit'),
    said.map(line),
    h('div', { class: 'btns' }, h('button', {
      class: 'btn small', type: 'button', title: 'Les animateurs pourront reparler de ces sujets',
      onclick: () => {
        const old = airJournal.slice();
        airForget(e.id); render();
        toast('Ce qui a été dit dans cette émission est oublié.', { label: 'Annuler', fn: () => { airJournal = old; saveJournal(); render(); } }, 8000);
      }
    }, 'Oublier ce qui a été dit')));
}
// Textes composés de l'historique, écrits directement dans les deux langues : tr() ne traduit pas par
// morceaux un mot seul (« titres », « émission »), et un nom d'invité ou d'animateur doit rester tel quel.
function histText(kind, n, names) {
  const en = uiIsEnglish();
  const s = n > 1 ? 's' : '';
  if (kind === 'shows') return n + (en ? ' show' : ' émission') + s;
  if (kind === 'tracks') return tracksText(n);
  if (kind === 'skipped') return n + (en ? ' skipped' : ' passé' + s);
  if (kind === 'dedics') return n + (en ? ' dedication' : ' dédicace') + s;
  if (kind === 'guests') return (en ? 'Guest' + s + ': ' : 'Invité' + s + ' : ') + names;
  if (kind === 'said') return n + (en ? ' segment' + s + ' noted' : ' intervention' + s + ' notée' + s);
  return '';
}
const histHeadText = (shows, tracks) => histText('shows', shows) + ', ' + histText('tracks', tracks) +
  (uiIsEnglish() ? '. The last ' + HISTORY_MAX + ' are kept.' : '. Les ' + HISTORY_MAX + ' dernières sont gardées.');
// Le moment d'une émission est enregistré par son libellé français. Son identifiant est gardé avec l'ambiance :
// on repart de lui pour avoir le libellé d'aujourd'hui ; sans lui, le libellé enregistré passe par le dictionnaire.
function showMoment(e) {
  // 2.77.5 : une description seule a son propre moment, pas celui du panneau (gardé avec l'ambiance).
  const mo = e.sel && !(e.sel.prompt && !e.sel.promptPlus) && C.MOMENTS.find((m) => m.id === e.sel.moment);
  return tr(mo ? mo.label : e.moment || '');
}
// Le titre d'une émission passée est enregistré en français : en anglais, il est refait d'après son ambiance
// (sauf si un de ses styles a été supprimé depuis : le titre enregistré est alors gardé).
function showTitleText(e) {
  if (uiIsEnglish() && e.sel) {
    const ids = String(e.sel.style || '').split(',').filter((x) => x && x !== 'all');
    if (ids.length === C.styleList(e.sel.style).length) return selLabelUi(e.sel);
  }
  return e.label || e.styles || '';
}
function showCard(e) {
  const open = histOpen.has(e.id);
  const nSaid = airJournal.filter((x) => x.sid === e.id).length;
  const live = session && session.id === e.id && session.status !== 'ended';
  const kept = e.tracks.filter((x) => !x.sk);
  const nSkipped = e.tracks.length - kept.length;
  const pills = h('div', { class: 'pills' },
    pillRaw(histText('tracks', e.tracks.length)),
    nSkipped ? pillRaw(histText('skipped', nSkipped)) : null,
    e.sel && e.sel.source === 'auto' ? pill('Radio automatique') : null,
    pillRaw(showMoment(e)),
    (e.guests || []).length ? pillRaw(histText('guests', e.guests.length, e.guests.map((g) => g.name).join(', '))) : null,
    (e.dedics || []).length ? pillRaw(histText('dedics', e.dedics.length)) : null,
    e.score && (e.score.A || e.score.B) ? pillRaw('Score ' + (e.host || 'A') + ' ' + (e.score.A || 0) + ' – ' + (e.score.B || 0) + ' ' + (e.cohost || 'B')) : null,
    // Le nom d'une formule de l'auditeur est écrit tel quel (pas de traduction par morceaux).
    e.formulaName ? pillRaw((uiIsEnglish() ? 'Formula: ' : 'Formule : ') + (formulaPack(e.formula) ? formulaShown(e.formula) : e.formulaName)) : null,
    nSaid ? pillRaw(histText('said', nSaid)) : null,
    live ? pill('En cours') : null);
  const list = !open ? null : h('div', { class: 'histlist' }, e.tracks.slice().reverse().map((x, i) => h('div', { class: 'qitem' },
    h('div', { class: 'qtext' }, h('span', { class: 'qt' }, trackTitle(x.t)), h('span', { class: 'qa' }, rawText(x.a),
      x.sk ? h('span', { class: 'qlock' }, ' · passé') : null, x.g ? h('span', { class: 'qlock' }, ' · choisi dans YouTube Music') : null)),
    x.v ? h('button', {
      class: 'x', type: 'button', 'aria-label': rawText(inLang('Écouter ', 'Listen to ') + x.t), title: djActive() ? 'Ouvrir dans un nouvel onglet (une sélection est en cours)' : 'Écouter ce titre',
      onclick: () => { if (djActive()) { window.open('https://music.youtube.com/watch?v=' + encodeURIComponent(x.v), '_blank'); return; } autoplayGuardOn = false; callSafe('play', x.v, {}); }
    }, icon('play', 14)) : null,
    bannedSet().has(C.artistKey(x.a)) ? null : h('button', {
      class: 'x', type: 'button', 'aria-label': rawText(tr('Ne plus passer ') + x.a), title: rawText(tr('Ne plus jamais passer ') + x.a), onclick: () => banArtist(x.a)
    }, icon('ban', 14)))));
  return h('div', { class: 'card' },
    h('div', { class: 'row' },
      h('div', { class: 'grow' }, h('div', { class: 'muted' }, fmtShowDate(e.at, e.end)), h('div', { class: 'label white' }, showTitleText(e) ? rawText(showTitleText(e)) : 'Émission')),
      h('button', { class: 'iconbtn', type: 'button', 'aria-expanded': String(open), 'aria-label': open ? 'Replier' : 'Voir les titres',
        title: open ? 'Replier' : 'Voir les titres', onclick: () => { if (open) histOpen.delete(e.id); else histOpen.add(e.id); render(); } }, icon(open ? 'shrink' : 'expand', 18))),
    pills,
    list,
    open ? guestRecoHist(e) : null,
    open ? saidList(e) : null,
    h('div', { class: 'btns' },
      e.sel ? h('button', {
        class: 'btn small', type: 'button', title: 'Recharger les réglages de cette émission dans l\'onglet Ambiance',
        onclick: () => {
          sel = Object.assign(clone(sel), clone(ambSnap(e.sel))); saveSel();
          // 2.47 : la formule de cette émission revient avec son ambiance.
          const f = recallFormula(e.formula, tr('Ambiance de cette émission chargée.'));
          setTab('ambiance');
          if (f) toast(f.text, f.action, 12000);
          else toast('Ambiance de cette émission chargée.', { label: 'Lancer', fn: () => startFromUi(false) }, 6000);
        }
      }, 'Reprendre cette ambiance') : null,
      h('button', { class: 'btn small', type: 'button', onclick: () => playlistFromTracks('Mood DJ · ' + (showTitleText(e) || inLang('émission', 'show')) + ' · ' + new Date(e.at).toLocaleDateString(uiLocale(), { day: '2-digit', month: '2-digit' }), kept.map((x) => x.v)) }, 'Enregistrer en playlist'),
      live ? null : h('button', {
        class: 'btn small', type: 'button',
        onclick: () => {
          const i = showHistory.findIndex((x) => x.id === e.id);
          if (i < 0) return;
          const [gone] = showHistory.splice(i, 1);
          saveHistory(); render();
          toast('Émission retirée de l\'historique.', { label: 'Annuler', fn: () => { showHistory.splice(i, 0, gone); saveHistory(); render(); } }, 6000);
        }
      }, 'Supprimer')));
}
// 2.73.0 : les titres proposés par les invités de l'émission (sa proposition, la contre-offre, sa sélection), à
// écouter ou à garder en playlist.
function guestRecoHist(e) {
  const visits = (e.guests || []).filter((g) => g && g.reco && g.reco.prop);
  if (!visits.length) return null;
  const row = (x, note) => h('div', { class: 'qitem' },
    h('div', { class: 'qtext' }, h('span', { class: 'qt' }, trackTitle(x.t)), h('span', { class: 'qa' }, rawText(x.a), h('span', { class: 'qlock' }, rawText(note)))),
    x.v ? h('button', {
      class: 'x', type: 'button', 'aria-label': rawText(inLang('Écouter ', 'Listen to ') + x.t), title: djActive() ? 'Ouvrir dans un nouvel onglet (une sélection est en cours)' : 'Écouter ce titre',
      onclick: () => { if (djActive()) { window.open('https://music.youtube.com/watch?v=' + encodeURIComponent(x.v), '_blank'); return; } autoplayGuardOn = false; callSafe('play', x.v, {}); }
    }, icon('play', 14)) : null);
  const day = new Date(e.at).toLocaleDateString(uiLocale(), { day: '2-digit', month: '2-digit' });
  return h('div', { class: 'section', style: { gap: '6px' } },
    h('div', { class: 'label' }, 'Ce que les invités ont proposé'),
    visits.map((g) => {
      const r = g.reco;
      const all = [r.prop].concat(r.contre ? [r.contre] : [], r.sel || []);
      return h('div', { class: 'histlist' },
        h('div', { class: 'muted' }, rawText(g.name + ', ' + g.role)),
        row(r.prop, inLang(' · sa proposition', ' · their suggestion')),
        r.contre ? row(r.contre, inLang(' · contre-offre de ', ' · counter-offer from ') + (r.host || e.host || '')) : null,
        (r.sel || []).map((x) => row(x, inLang(' · sa sélection', ' · their selection'))),
        h('div', { class: 'btns' }, h('button', {
          class: 'btn small', type: 'button', title: 'Une playlist avec ces titres, dans ta bibliothèque YouTube Music',
          onclick: () => playlistFromTracks('Mood DJ · ' + inLang('Les titres de ', 'Picks from ') + g.name + ' · ' + day, all.map((x) => x.v))
        }, rawText(inLang('Les titres de ' + g.name + ' en playlist', g.name + '’s tracks as a playlist')))));
    }));
}
function tabHistorique() {
  const body = h('div', { class: 'body' });
  body.appendChild(liveNav());
  if (!showHistory.length) {
    body.appendChild(h('div', { class: 'empty' },
      h('div', { class: 'label white' }, 'Aucune émission pour le moment'),
      h('div', { class: 'muted' }, 'Chaque émission est notée ici au fil de l\'eau : les titres joués, les invités et le score des jeux. Tu pourras la reprendre ou la garder en playlist.'),
      h('button', { class: 'btn', type: 'button', onclick: () => setTab('ambiance') }, "Aller à l'onglet Ambiance")));
    return [body];
  }
  const total = showHistory.reduce((n, e) => n + e.tracks.length, 0);
  const head = h('div', { class: 'muted' });
  head.textContent = histHeadText(showHistory.length, total);
  const cards = showHistory.map(showCard);
  // Journal d'antenne (2.46) : il sert à ne pas se répéter d'une émission à l'autre.
  // 2.77.0 : l'historique d'antenne (Luc : « dans l'ordre chronologique… des flash-back »), à télécharger.
  const hc = historyCounts();
  const airHead = airJournal.length ? h('div', null,
    h('div', { class: 'muted' }, 'Ce que les animateurs ont dit à l’antenne est gardé 30 jours, pour qu’ils ne se répètent pas d’une émission à l’autre, et pour leurs flash-back. Ouvre une émission pour le lire.'),
    h('div', { class: 'row' }, h('span', { class: 'muted' }, rawText(inLang('Historique d’antenne : ' + hc.days + ' jours, ' + hc.tracks + ' titres, ' + hc.air + ' interventions.',
      'On-air history: ' + hc.days + ' days, ' + hc.tracks + ' tracks, ' + hc.air + ' segments.'))),
      h('button', { class: 'btn small', type: 'button', title: 'Tout ce qui est passé à l’antenne, jour par jour, dans un fichier texte', onclick: downloadHistory }, 'Télécharger l’historique'))) : null;
  if (isFull()) append(body, [head, airHead, h('div', { class: 'cols n2' }, h('div', { class: 'col' }, cards.filter((_, i) => i % 2 === 0)), h('div', { class: 'col' }, cards.filter((_, i) => i % 2 === 1)))]);
  else append(body, [head, airHead, cards]);
  const foot = h('div', { class: 'foot' },
    airJournal.length ? h('button', {
      class: 'btn', type: 'button', title: 'Les animateurs oublient tout ce qu’ils ont dit',
      onclick: () => {
        const old = airJournal.slice();
        airForget(); render();
        toast('Journal d’antenne effacé.', { label: 'Annuler', fn: () => { airJournal = old; saveJournal(); render(); } }, 8000);
      }
    }, 'Effacer le journal d’antenne') : null,
    h('button', {
      class: 'btn', type: 'button',
      onclick: () => {
        const old = showHistory;
        showHistory = session && session.status !== 'ended' ? showHistory.filter((x) => x.id === session.id) : [];
        saveHistory(); render();
        toast('Historique effacé.', { label: 'Annuler', fn: () => { showHistory = old; saveHistory(); render(); } }, 8000);
      }
    }, "Effacer l'historique"));
  return [body, foot];
}

// ---------------------------------------------------------- cartes du son (rubrique « Son » des Réglages, 2.44)
function soundParts() {
  const fadeVal = h('span', { class: 'label white' }, settings.fade ? settings.fade + ' s' : 'Aucun');
  const fadeNote = h('div', { class: 'muted' }, fadeNoteText());
  const fadeCard = (h('div', { class: 'card' },
    h('div', { class: 'row' }, h('label', { class: 'label white', for: 'mdj-fade' }, 'Fondu entre les titres'), fadeVal),
    h('input', {
      type: 'range', id: 'mdj-fade', min: '0', max: '12', step: '1', value: String(settings.fade),
      oninput: (e) => { settings.fade = Number(e.target.value); fadeVal.textContent = settings.fade ? settings.fade + ' s' : tr('Aucun'); fadeNote.textContent = tr(fadeNoteText()); },
      onchange: saveSettings
    }),
    h('div', { class: 'scale' }, h('span', null, 'Coupure sèche'), h('span', null, '12 s')),
    fadeNote,
    // 2.60.0 : remplace le « Fondu enchaîné réel » (second lecteur, retiré).
    switchRow('Enchaînement serré',
      settings.tight !== false
        ? "Quand personne ne parle entre deux titres, le suivant se charge pendant la fin du fondu et monte vite : presque plus de blanc."
        : "Le titre descend jusqu'au bout, puis le suivant se charge et monte doucement.",
      settings.tight !== false, (v) => { settings.tight = v; saveSettings(); render(); })));

  const eq = effectiveEq();
  const db = (v) => (v > 0 ? '+' : '') + v + ' dB';
  const autoRow = switchRow("Adapter à l'ambiance", settings.autoSound ? C.describeAuto(soundSel(), soundName(soundSel())) : 'Réglage manuel', settings.autoSound, (v) => {
    if (!v) settings.eq = clone(C.autoEq(soundSel()));
    settings.autoSound = v;
    saveSettings();
    applySound();
    render();
  });
  const bands = [['bass', 'Basses'], ['mid', 'Médiums'], ['treble', 'Aigus']].map(([k, label]) => {
    const val = h('span', { class: 'label white', style: { fontSize: '13px' } }, db(eq[k]));
    return h('div', { class: 'section', style: { gap: '4px' } },
      h('div', { class: 'row' }, h('label', { class: 'label', for: 'mdj-eq-' + k }, label), val),
      h('input', {
        type: 'range', id: 'mdj-eq-' + k, min: '-12', max: '12', step: '1', value: String(eq[k]),
        oninput: (e) => {
          if (settings.autoSound) {
            settings.eq = clone(C.autoEq(soundSel()));
            settings.autoSound = false;
            autoRow._switch.setAttribute('aria-pressed', 'false');
            if (autoRow._desc) autoRow._desc.textContent = tr('Réglage manuel');
          }
          settings.eq[k] = Number(e.target.value);
          val.textContent = db(settings.eq[k]);
          callSafe('setEq', settings.eq);
        },
        onchange: saveSettings
      }));
  });
  const eqCard = (h('div', { class: 'card' },
    h('h2', { class: 'label white' }, 'Égaliseur'),
    bands,
    switchRow('Boost voiture', 'Plus de basses et de présence à volume moyen', settings.boost, (v) => { settings.boost = v; saveSettings(); applySound(); }),
    autoRow,
    ps.audio ? null : h('div', { class: 'muted' }, "L'égaliseur s'active au lancement d'une sélection.")));

  const tempoVal = h('span', { class: 'label white' }, settings.tempo + ' %');
  const tempoCard = (h('div', { class: 'card' },
    h('div', { class: 'row' }, h('label', { class: 'label white', for: 'mdj-tempo' }, 'Tempo'), tempoVal),
    h('input', {
      type: 'range', id: 'mdj-tempo', min: '90', max: '110', step: '1', value: String(settings.tempo),
      oninput: (e) => { settings.tempo = Number(e.target.value); tempoVal.textContent = settings.tempo + ' %'; callSafe('setRate', effectiveRate()); },
      onchange: saveSettings
    }),
    h('div', { class: 'scale' }, h('span', null, '90 %'), h('span', null, '110 %')),
    h('div', { class: 'muted tiphint' }, 'La hauteur des voix reste naturelle. Le tempo ne s’applique que pendant une sélection Mood DJ.')));

  const silenceCard = (h('div', { class: 'card' },
    switchRow('Sauter les silences', 'En début et en fin de titre', settings.skipSilence, (v) => { settings.skipSilence = v; saveSettings(); })));
  const resetBtn = h('button', {
    class: 'btn', type: 'button',
    onclick: () => {
      Object.assign(settings, { fade: 6, eq: { bass: 0, mid: 0, treble: 0 }, boost: false, autoSound: true, tempo: 100, skipSilence: true });
      saveSettings(); applySound(); callSafe('setRate', effectiveRate()); render();
    }
  }, 'Réinitialiser le son');
  return { fadeCard, eqCard, tempoCard, silenceCard, resetBtn };
}

// En anglais, le moment et le style sont traduits avant d'entrer dans la phrase « Réglage actuel : … ».
const soundName = (x) => (uiIsEnglish() && x ? (momentName(x.moment) + ' and ' + styleTextUi(x)).toLowerCase() : '');
function fadeNoteText() {
  if (!settings.autoSound) return 'Durée appliquée telle quelle.';
  const f = effectiveFade();
  return f === Number(settings.fade) ? 'Adapté à l’ambiance : ' + (f ? f + ' s' : inLang('aucun', 'none')) + ' en ce moment.' : 'Adapté à l’ambiance : ' + f + ' s en ce moment.';
}

// 2.56.1 : Entrée (ou ✨) dans « Décris ton ambiance » ou « Consigne pour la radio ». Sans émission, lance. Pendant
// une émission, applique les changements comme « Mettre à jour l'ambiance » : le titre en cours va au bout, les titres
// déjà annoncés passent encore, puis les animateurs annoncent le changement. Avant, Entrée lançait une nouvelle
// émission et coupait le titre en cours (journal du 3 décembre : « The Jack » coupé à 4 min 31).
const showLive = () => !!(session && (session.status === 'playing' || session.status === 'suspended'));
function launchOrApply() {
  if (!showLive()) { startFromUi(false); return; }
  if (pendingAmb(session)) applyAmbiance(false);
  else render();
}

// 2.56 : la consigne de la radio automatique. Pendant une émission, une nouvelle consigne passe par le bandeau
// « Mettre à jour l'ambiance », comme un changement de format.
function consigneSection() {
  const c = consigneText(sel);
  const input = h('input', {
    class: 'input', id: 'mdj-consigne', type: 'text', maxlength: String(CONSIGNE_MAX), value: sel.consigne || '',
    placeholder: 'ex. ce soir, que des groupes bretons',
    oninput: (e) => { sel.consigne = e.target.value; saveSel(); updateSummary(); },
    onchange: () => liveUpdate(),
    onkeydown: (e) => { if (e.key === 'Enter') { e.preventDefault(); input.blur(); launchOrApply(); } }
  });
  return h('div', { class: 'section consigne' },
    h('label', { class: 'label white', for: 'mdj-consigne' }, 'Consigne pour la radio'),
    h('div', { class: 'row' }, input,
      c ? h('button', {
        class: 'x', type: 'button', 'aria-label': 'Vider la consigne', title: 'Vider la consigne',
        onclick: () => { sel.consigne = ''; saveSel(); render(); liveUpdate(); }
      }, icon('close', 16)) : null),
    h('div', { class: 'memo' },
      h('div', { class: 'muted tiphint' }, 'Ta consigne a le dernier mot : ce qu’elle précise (artistes, style, époque, ce qu’elle exclut) passe devant le format et la liberté des animateurs. Ils la connaissent aussi : un ton ou un sujet à leur demander, ils en tiennent compte.'),
      h('div', { class: 'muted tiphint' }, '« Spécial ZZ Top et AC/DC » : uniquement eux, et pas d’envie de virage. Ajoute « et ce genre de groupes » pour ouvrir à des artistes proches. La liste noire reste prioritaire.')),
    consigneUnderstood());
}
// Ce que l'IA a compris de la consigne de l'émission en cours (tant que la case n'a pas changé).
function consigneUnderstood() {
  const s = session;
  if (!s || s.status === 'ended' || s.source !== 'auto' || !s.focus || !s.focus.sum || consigneText(s.sel) !== consigneText(sel)) return null;
  return understoodLine(s);
}

// 2.53 : mémo sous « Décris ton ambiance ». La description a le dernier mot sur les réglages du panneau.
// 2.55 : le mémo passe dans l'infobulle du titre ; reste affiché ce qui change le lancement : une description
// remplie passe devant « Mes J'aime » ou « Similaires ».
function promptMemo() {
  const over = !!(sel.prompt && sel.prompt.trim()) && (sel.source === 'likes' || sel.source === 'similar');
  return h('div', { class: 'memo' },
    over ? h('div', { class: 'muted' }, sel.source === 'likes' ? 'Ta description passe devant « Mes J’aime ».' : 'Ta description passe devant « Similaires ».') : null,
    h('div', { class: 'muted tiphint' }, 'Ta description a le dernier mot : ce qu’elle précise (artistes, style, époque, énergie) passe devant tes réglages. Ils ne s’y ajoutent que si tu allumes « Diriger avec mes réglages ».'),
    h('div', { class: 'muted tiphint' }, '« Spécial ZZ Top et AC/DC » : uniquement eux, sans limite de morceaux. Ajoute « et ce genre de groupes » pour ouvrir à des artistes proches.'),
    h('div', { class: 'muted tiphint' }, 'Avec Découverte : leurs faces B et albums moins connus. La liste noire reste prioritaire.'));
}
// 2.77.5 : ce que « Diriger avec mes réglages » ajoute à la description, sous le bouton.
function steerText() {
  const en = uiIsEnglish();
  const list = [C.styleList(sel.style).length ? (en ? styleTextUi(sel) : styleTextUi(sel).toLowerCase()) : '', momentName(sel.moment).toLowerCase(),
    en ? 'energy ' + sel.energy + ' out of 5' : 'énergie ' + sel.energy + ' sur 5', sel.mood ? tr(moodLabel(sel.mood)).toLowerCase() : '',
    sel.era && sel.era !== 'all' ? tr(C.eraText(sel.era)).toLowerCase() : ''];
  return (en ? 'Added: ' : 'S’ajoutent : ') + list.filter(Boolean).join(' · ');
}
// Ce que l'IA a compris de la description de l'émission en cours (tant que le champ n'a pas changé).
function promptUnderstood() {
  const s = session;
  if (!s || s.status === 'ended' || !s.focus || !s.focus.sum || !s.sel || (s.sel.prompt || '').trim() !== (sel.prompt || '').trim()) return null;
  return understoodLine(s);
}
function understoodLine(s) {
  const el = h('div', { class: 'muted understood' });
  el.textContent = (uiIsEnglish() ? 'Understood: ' : 'Compris : ') + s.focus.sum;
  return el;
}
