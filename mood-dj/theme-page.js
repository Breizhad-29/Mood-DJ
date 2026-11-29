// Mood DJ — thème des pages de l'extension (télécommande, clés API, mentions légales) : celui choisi dans le panneau
// (Réglages › Général). « Automatique » : rien à faire, la feuille de style suit déjà l'ordinateur.
'use strict';
(function () {
  try {
    chrome.storage.local.get(['settings']).then((d) => {
      const t = d && d.settings && d.settings.theme;
      if (t === 'clair' || t === 'sombre') document.documentElement.dataset.theme = t;
    }).catch(() => {});
  } catch (e) { /* page ouverte hors de l'extension */ }
})();
