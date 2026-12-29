'use strict';
// ---------------------------------------------------------- les titres proposés par les invités (2.73.0)
// Luc, 14 décembre : « avoir un invité qui fait une annonce de morceau c'est bizarre. peuvent ils faire des
// recommandations ou proposer des titres, que l'animateur validera ou non ? ou fera une contre-offre ? »
// Ses choix : l'invité ne lance plus jamais un titre, c'est toujours l'animateur. Pendant sa visite, l'invité propose
// un titre ; l'animateur l'accepte, ou fait une contre-offre (ils en débattent, le titre de l'animateur passe, et
// celui de l'invité passe à son départ : les deux titres passent). En partant, un spécialiste laisse sa sélection
// (deux ou trois titres) que l'animateur annonce ensuite. Un personnage de l'équipe propose lui aussi un titre, comme
// un ami de passage, sans sélection. Chaque visite garde sa trace dans l'Historique.
//
// Une seule demande d'IA par visite (guestpick), faite dès que l'invité est annoncé : la proposition, la contre-offre
// et la sélection. Chaque titre est cherché sur YouTube Music et passe les mêmes filtres que les choix des animateurs.
// Mood DJ tire la réponse de l'animateur. Les titres entrent dans la file au bon moment (guestRecoPlace) : la
// proposition (ou la contre-offre) juste après l'arrivée de l'invité, son titre à son départ en cas de contre-offre,
// sa sélection juste après son départ.

// Une fois sur deux à peu près, l'animateur fait une contre-offre.
const GUEST_CONTRE_CHANCE = 0.45;
// La sélection d'un spécialiste : trois titres demandés, deux au moins trouvés, sinon rien.
const GUEST_SEL_ASK = 3;
const GUEST_SEL_MIN = 2;
let guestRecoBusy = false;

// Qui reçoit l'invité : son prénom et sa fiche (la contre-offre est la sienne).
function guestHost(g) {
  const S = SLOT[g && g.stay === 'B' ? 'B' : 'A'];
  return { name: (settings[S.name] || S.def).trim() || S.def, persona: stripTics(settings[S.persona] || '') };
}
// Un titre proposé, cherché sur YouTube Music (même rapprochement que pour les choix des animateurs), ou null.
async function guestRecoTrack(s, x, mark) {
  if (!x || !x.title || !x.artist) return null;
  const items = await call('search', x.title + ' ' + x.artist, true).catch(() => null);
  if (session !== s) return null;
  const it = C.bestMatch({ artist: x.artist, title: x.title }, items || [], false);
  const what = x.title + ' — ' + x.artist;
  if (!it) { dlog('annonce', 'proposition de ' + mark.name + ' introuvable', { titre: what, sorte: mark.kind }); return null; }
  const t = trackFromItem(it, { energy: x.energy || 3, flags: '' });
  if (C.isBanned(bannedSet(), t.artist) || s.usedKeys.has(t.key) || s.failedKeys.has(t.key) || isDislikedTrack(t)) {
    dlog('annonce', 'proposition de ' + mark.name + ' écartée (liste noire, je n’aime pas ou déjà passé)', { titre: t.title + ' — ' + t.artist, sorte: mark.kind });
    return null;
  }
  // 2.77.4 : pas un titre entendu dans les 24 h, dans une autre émission.
  const hf = heardFilter(s);
  if (hf && hf(t)) { dlog('annonce', 'proposition de ' + mark.name + ' écartée : déjà entendue dans les dernières 24 heures', { titre: t.title + ' — ' + t.artist, sorte: mark.kind }); return null; }
  const ss = sameSongFilter(s);
  if (ss && ss(t)) { dlog('annonce', 'proposition de ' + mark.name + ' écartée : même chanson déjà passée ou prévue', { titre: t.title + ' — ' + t.artist, sorte: mark.kind }); return null; }
  if (C.apartOut(t, s.sel, apartOk(s.sel))) { dlog('annonce', 'proposition de ' + mark.name + ' écartée : style à part non demandé', { titre: t.title + ' — ' + t.artist, style: t.style }); return null; }
  if (focusClosed(s) && !C.artistIn(focusSet(s), t.artist)) { dlog('annonce', 'proposition de ' + mark.name + ' écartée : hors des artistes de l’émission', { titre: t.title + ' — ' + t.artist }); return null; }
  s.usedKeys.add(t.key);
  return Object.assign({}, t, { id: uid(), gpick: mark });
}
// Dès que l'invité est annoncé (guestPhaseFor) : ses propositions, demandées en une fois.
async function planGuestReco(s) {
  const g = s && s.guest;
  if (!g || g.reco || s.demo || s !== session || !s.queue || !settings.claudeAnnounce || !hasKey || guestRecoBusy) return;
  const cast = castOf(g);
  const host = guestHost(g);
  g.vid = g.vid || uid();
  g.reco = { status: 'pending' };
  guestRecoBusy = true;
  const gs = guestStyles(s);
  const at = (s.playedSec || 0) + (s.current ? s.current.duration || 0 : 0) + sumDur(s.queue.slice(0, 2));
  const ident = { name: g.name, gender: g.gender, role: g.role, cast: !!cast, gkey: g.key, vid: g.vid };
  const drop = (why) => { if (s.guest === g) g.reco = { status: 'none' }; dlog('annonce', 'propositions de ' + g.name + ' : ' + why); };
  try {
    const r = await withTimeout(claude('guestpick', {
      name: g.name, gender: g.gender, role: g.role, quirk: g.quirk || '', cast: !!cast, fiche: cast ? cast.fiche || '' : '',
      host: host.name, persona: host.persona, selection: cast ? 0 : GUEST_SEL_ASK,
      ambiance: plainLabel(s.sel),
      styles: gs ? [...gs].map((id) => (C.styleById(id) || {}).label || id).join(', ') : promptUsed(s.sel) ? (s.focus && s.focus.style) || '' : styleText(s.sel),
      energy: Math.round(C.targetEnergy(s.sel, posFromSec(s, at))) || 3,
      focus: focusSet(s) ? { artists: s.focus.artists, open: s.focus.open } : null,
      avoid: (s.played || []).slice(-30).concat(s.queue).map((t) => t.artist + ' – ' + t.title).concat(focusClosed(s) ? [] : heardNames(s, 30)),
      power: guestPower(), apartOff: apartOff(s.sel), fame: fameNow(s)
    }), Math.max(60000, aiTimeout(25000)));
    if (session !== s || s.guest !== g) return drop('l’invité est déjà reparti');
    const mk = (x, kind, extra) => guestRecoTrack(s, x, Object.assign({ kind }, ident, extra || {}));
    const prop = await mk(r && r.prop, 'prop', { why: noCoeur(r && r.prop && r.prop.why) });
    if (!prop) return drop('aucun titre retenu');
    // Il reprend toujours la parole au moins une fois entre son arrivée et son départ (guestNext, 2.78.0) : la contre-offre
    // a donc toujours son débat.
    const contre = r.contre ? await mk(r.contre, 'contre', { why: noCoeur(r.contre.why), host: host.name }) : null;
    let sel = [];
    for (const x of (r.sel || []).slice(0, cast ? 0 : GUEST_SEL_ASK)) {
      const t = await mk(x, 'sel', {});
      if (t) sel.push(t);
    }
    if (sel.length < GUEST_SEL_MIN) { for (const t of sel) s.usedKeys.delete(t.key); sel = []; }
    sel.forEach((t, i) => { t.gpick.i = i; });
    if (session !== s || s.guest !== g) {
      for (const t of [prop, contre].concat(sel)) if (t) s.usedKeys.delete(t.key);
      return drop('l’invité est déjà reparti');
    }
    const verdict = contre && Math.random() < GUEST_CONTRE_CHANCE ? 'contre' : 'ok';
    if (contre && verdict !== 'contre') s.usedKeys.delete(contre.key);
    Object.assign(g.reco, { status: 'ready', prop, contre: verdict === 'contre' ? contre : null, sel, verdict, placed1: false, placed2: false, debated: false });
    dlog('annonce', 'propositions de ' + g.name, {
      proposition: prop.title + ' — ' + prop.artist, reponse: verdict === 'contre' ? 'contre-offre de ' + host.name + ' : ' + contre.title + ' — ' + contre.artist : 'acceptée',
      selection: sel.map((t) => t.title + ' — ' + t.artist)
    });
    guestRecoEntry(g);
    if (!s.announcing && !s.fadeVoice) guestRecoPlace(s, '');
  } catch (e) {
    drop(e.message);
  } finally {
    guestRecoBusy = false;
  }
}
// La place d'un titre de l'invité dans la file : devant tout ce qui n'est pas verrouillé. Restent devant lui les titres
// annoncés au programme, ceux qui servent de sas à un changement d'ambiance, celui que l'intervention en cours annonce
// (sayingKey), et un titre dont la voix de l'annonce est déjà fabriquée (elle n'est pas jetée).
function guestSlot(s, sayingKey, after) {
  const q = s.queue;
  const prog = programmeOn() && s.programme ? s.programme.keys || [] : [];
  const sas = s.ambianceChange && !s.ambianceChange.done ? s.ambianceChange.locked || [] : [];
  let n = 0;
  while (n < q.length && (prog.includes(q[n].key) || sas.includes(q[n].key))) n++;
  for (const k of [sayingKey, after]) {
    const i = k ? q.findIndex((t) => t.key === k) : -1;
    if (i >= n) n = i + 1;
  }
  const pf = s.prefetch;
  if (n < q.length && pf && pf.voiceAsked && pf.key === q[n].key) n++;
  if (n < q.length && s.fadeVoice && s.fadeVoice.key === q[n].key) n++;
  return Math.min(n, q.length);
}
function guestInsert(s, tracks, sayingKey, after) {
  const list = tracks.filter((t) => t && !s.queue.some((x) => x.key === t.key) && !(s.played || []).some((x) => x && x.key === t.key) && !(s.current && s.current.key === t.key));
  if (!list.length) return 0;
  const n = guestSlot(s, sayingKey, after);
  s.queue.splice(n, 0, ...list);
  return n;
}
// Les titres de l'invité entrent dans la file au bon moment. Appelé quand une intervention de l'invité vient d'être
// dite (sayIt, avec le titre qu'elle annonce), quand un titre démarre, et quand ses propositions arrivent.
function guestRecoPlace(s, sayingKey) {
  if (!s || s !== session || !s.queue || s.status === 'ended') return;
  const g = s.guest;
  const r = g && g.reco;
  let moved = false;
  if (r && r.status === 'ready' && (g.phase === 'passage' || g.phase === 'depart')) {
    if (!r.placed1) {
      // Arrivées trop tard pour une contre-offre (l'invité en est à son départ) : sa proposition est acceptée.
      if (g.phase === 'depart' && r.verdict === 'contre') {
        if (r.contre) s.usedKeys.delete(r.contre.key);
        r.verdict = 'ok';
        r.contre = null;
        guestRecoEntry(g);
      }
      const first = r.verdict === 'contre' ? r.contre : r.prop;
      const at = guestInsert(s, [first], sayingKey);
      r.placed1 = true;
      moved = true;
      dlog('annonce', r.verdict === 'contre' ? 'contre-offre en file' : 'proposition de ' + g.name + ' en file', { titre: first.title + ' — ' + first.artist, place: at });
      radioLog(s, r.verdict === 'contre'
        ? 'Invité : ' + g.name + ' propose « ' + r.prop.title + ' », ' + r.contre.gpick.host + ' fait une contre-offre.'
        : 'Invité : ' + g.name + ' propose « ' + r.prop.title + ' » de ' + r.prop.artist + '.');
    }
    // Contre-offre : la proposition de l'invité passe à son départ.
    if (g.phase === 'depart' && r.verdict === 'contre' && r.placed1 && !r.placed2) {
      const at = guestInsert(s, [r.prop], sayingKey);
      r.placed2 = true;
      moved = true;
      dlog('annonce', 'proposition de ' + g.name + ' en file, pour son départ', { titre: r.prop.title + ' — ' + r.prop.artist, place: at });
    }
  }
  // Sa sélection, juste après son départ (après sa proposition si elle attend encore).
  const left = s.guestSel;
  if (left && !left.placed) {
    left.placed = true;
    s.guestSel = null;
    const at = guestInsert(s, left.tracks, sayingKey, left.after);
    moved = true;
    dlog('annonce', 'sélection de ' + left.name + ' en file', { titres: left.tracks.map((t) => t.title + ' — ' + t.artist), place: at });
    radioLog(s, 'Invité : ' + left.name + ' laisse sa sélection (' + left.tracks.length + ' titres).');
  }
  if (moved) render();
}
// Au départ de l'invité (guestAdvance) : sa sélection attend sa place ; ce qui n'a pas servi est rendu.
function guestRecoLeave(s, g) {
  const r = g && g.reco;
  if (!r || r.status !== 'ready') return;
  if (!r.placed1) for (const t of [r.prop, r.contre]) if (t) s.usedKeys.delete(t.key);
  else if (r.verdict === 'contre' && !r.placed2) s.usedKeys.delete(r.prop.key);
  if (r.sel && r.sel.length) {
    const waiting = r.verdict === 'contre' && r.placed2 && s.queue.some((t) => t.key === r.prop.key) ? r.prop.key : '';
    s.guestSel = { name: g.name, tracks: r.sel.slice(), after: waiting, placed: false };
  }
}
// La trace de la visite dans l'Historique (l'entrée de l'invité dans s.guestList, gardée par recordShow).
function guestRecoEntry(g) {
  const e = g && g.entry;
  const r = g && g.reco;
  if (!e || !r || r.status !== 'ready' || !r.prop) return;
  const v = (t) => ({ t: t.title, a: t.artist, v: t.videoId || '' });
  e.reco = { prop: v(r.prop), contre: r.contre ? v(r.contre) : null, host: r.contre ? r.contre.gpick.host : '', sel: (r.sel || []).map(v) };
}
// Une intervention qui annonce un titre de l'invité doit être dite : sa proposition, la contre-offre, et le premier
// titre de sa sélection (announceKind).
const gpickMust = (s, t) => !!(t && t.gpick && (t.gpick.kind !== 'sel' || !guestSelSaid(s, t.gpick)));
const guestSelSaid = (s, k) => !!(s && s.gselSaid && s.gselSaid[k.vid]);
// Ce que l'intervention dit d'un titre de l'invité (payload guestReco), selon que l'invité est au micro ou reparti.
function guestRecoView(s, next, gTalks, guest) {
  const k = next && next.gpick;
  if (!k) return null;
  const d = (t) => (t ? spokenTitle(t.title) + ' de ' + t.artist : '');
  const base = { name: k.name, gender: k.gender, role: k.role, cast: !!k.cast, vid: k.vid };
  const onStage = !!(gTalks && guest && guest.vid === k.vid);
  const r = onStage ? guest.reco : null;
  if (k.kind === 'prop') {
    if (r && r.verdict === 'contre' && r.debated && r.contre) return Object.assign(base, { mode: 'promesse', prop: d(next), why: k.why, contre: d(r.contre) });
    return Object.assign(base, { mode: onStage ? 'ok' : 'apres', prop: d(next), why: k.why });
  }
  if (k.kind === 'contre') return r && r.prop ? Object.assign(base, { mode: 'contre', prop: d(r.prop), why: r.prop.gpick.why, contre: d(next), contreWhy: k.why }) : null;
  if (k.kind === 'sel') {
    if (!guestSelSaid(s, k)) {
      const rest = [next].concat(s.queue.filter((t) => t !== next && t.gpick && t.gpick.kind === 'sel' && t.gpick.vid === k.vid));
      return Object.assign(base, { mode: 'selection', list: rest.slice(0, GUEST_SEL_ASK).map(d) });
    }
    // Les titres suivants de sa sélection : rappelé une fois sur deux, pas plus.
    return Math.random() < 0.5 ? Object.assign(base, { mode: 'suite' }) : null;
  }
  return null;
}
// L'intervention est passée à l'antenne (sayIt) : la contre-offre a été débattue, la sélection présentée.
function guestRecoAired(s, view) {
  if (!s || !view) return;
  if (view.mode === 'contre' && s.guest && s.guest.vid === view.vid && s.guest.reco) s.guest.reco.debated = true;
  if (view.mode === 'selection') s.gselSaid = Object.assign({}, s.gselSaid, { [view.vid]: true });
}
// Les mots de la file « À venir » : qui a proposé ce titre.
function gpickLabel(k) {
  if (!k) return '';
  if (k.kind === 'contre') return inLang(' · contre-offre de ', ' · counter-offer from ') + k.host;
  if (k.kind === 'sel') return inLang(' · sélection de ', ' · picked by ') + k.name;
  return inLang(' · proposé par ', ' · suggested by ') + k.name;
}
