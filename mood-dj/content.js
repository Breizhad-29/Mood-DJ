// Mood DJ — panneau et moteur DJ (monde isolé de l’extension) : démarrage.
// Les fichiers mdj-*.js puis content.js sont chargés dans l’ordre du manifest et partagent la même portée :
// une fonction d’un fichier peut appeler celle d’un autre, mais le code exécuté au chargement ne doit
// utiliser que ce qui est défini dans les fichiers précédents (vérifié par tests/split.test.js).
'use strict';

// ============================================================ démarrage
async function init() {
  try { await loadAll(); } catch (e) { dlog('session', 'chargement incomplet, valeurs de départ : ' + e.message); }
  mountUi();
  // 2.44 : les réglages sont rattachés à une équipe ; les textes d'une équipe livrée sont mis à jour (une seule fois).
  try { migrateTeams(); } catch (e) { dlog('session', 'équipes : ' + e.message); }
  // 2.50 : les personnages d'une équipe livrée sont recopiés dans l'équipe qui les avait (une seule fois).
  try { migrateCast(); } catch (e) { dlog('session', 'personnages : ' + e.message); }
  // 2.68 : les directions de voix revues des personnages d'une équipe livrée, là où elles n'ont pas été retouchées.
  try { migrateCastVoices(); } catch (e) { dlog('session', 'voix des personnages : ' + e.message); }
  // 2.70.1 : ce que l'IA a inventé et qui nomme quelqu'un ou un moment précis ne resservira plus.
  try { cleanMadeNamed(); } catch (e) { dlog('session', 'créations de l’IA : ' + e.message); }
  // 2.47 : les réglages de l'émission sont rattachés à une formule (celle qui leur correspond, sinon « Ma formule »).
  // Qui avait déjà ses réglages apprend une fois où ils sont passés.
  try {
    if (migrateFormulas(settingsExisted)) {
      dlog('session', 'formule d’émission : ' + formulaName(formulaId()));
      if (settingsExisted) setTimeout(() => { try { toast('Nouveau : l’émission a son onglet, avec des formules toutes prêtes ; tes réglages y sont gardés. L’historique est rangé dans « En cours ».', null, 14000); } catch (e) { /* ignore */ } }, mixMigrated ? 19000 : 7000);
    }
  } catch (e) { dlog('session', 'formules : ' + e.message); }
  // 2.45 : le contenu des interventions se règle en pourcentages ; qui avait déjà ses réglages l'apprend une fois.
  if (mixMigrated) {
    dlog('session', 'réglages du contenu convertis en pourcentages', mixMigrated);
    setTimeout(() => { try { toast('Nouveau : ce dont parlent les animateurs se règle en pourcentages (onglet Émission). Tes anciens réglages ont été convertis.', null, 12000); } catch (e) { /* ignore */ } }, 6000);
  }
  // 2.43 : Ticketmaster est retiré. Qui avait sa clé l'apprend une fois, avec le nouveau réglage.
  if (hadTicketmaster) {
    dlog('session', 'Ticketmaster retiré de Mood DJ : clé effacée');
    setTimeout(() => { try { toast('Ticketmaster est retiré de Mood DJ et sa clé a été effacée. Les prochains concerts passent par la recherche Google de Gemini : à allumer dans Émission › De quoi ils parlent › Prochains concerts.', null, 16000); } catch (e) { /* ignore */ } }, 6000);
  }
  // 2.36 : clé Gemini présente mais voix de l'ordinateur : la bascule est proposée une fois. 2.66.0 : de même, une clé
  // payante en puissance Économe se voit proposer la puissance Normale (voir offerAfterKey).
  setTimeout(() => { try { offerOnLoad(); } catch (e) { /* ignore */ } }, 4000);
  // 2.72.0 : ce dont Mood DJ a besoin dans YouTube Music est vérifié à chaque ouverture.
  setTimeout(() => { checkYouTubeMusic().catch((e) => dlog('youtube', 'vérification impossible : ' + e.message)); }, 12000);
  // 2.77.2 : les clés d'IA, une fois par jour (gratuit).
  try { checkKeysDaily(); } catch (e) { /* ignore */ }
  setTimeout(() => checkGridPending(), 1500);
  if (elevenRemoved) dlog('session', 'ElevenLabs retiré de Mood DJ', elevenRemoved);
  if (dataMigration) {
    dlog('session', 'séparation Rap / Hip-hop', { a_reclasser_par_claude: dataMigration.toClaude, repartis_par_annee: dataMigration.byYear });
    if (dataMigration.toClaude) setTimeout(() => classifyLikesLater(), 8000);
  }
  setTimeout(() => checkDuplicate(false), 3000);
  setInterval(() => checkDuplicate(false), 30000);
  try {
    window.speechSynthesis.addEventListener('voiceschanged', () => { if (tab === 'reglages' || tab === 'animateurs') render(); });
  } catch (e) { /* ignore */ }
  try {
    chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
      // Seulement les messages de Mood DJ lui-même (télécommande, service en arrière-plan).
      if (!sender || sender.id !== chrome.runtime.id) return false;
      if (msg && msg.type === 'mdj-toggle-panel') { togglePanel(); return false; }
      if (msg && msg.type === 'mdj-grid-start') {
        const e = (settings.schedule || []).find((x) => x.id === msg.id);
        if (!e) { sendResponse({ ok: false }); return false; }
        sendResponse({ ok: true });
        startScheduled(e);
        return false;
      }
      if (msg && msg.type === 'mdj-remote') {
        handleRemote(msg).then(sendResponse).catch(() => sendResponse(remoteState()));
        return true;
      }
      return false;
    });
  } catch (e) { /* ignore */ }
}

if (document.body) init();
else document.addEventListener('DOMContentLoaded', init);
