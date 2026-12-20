/* Boutons flottants (✏️ notes et bulle « guide ») : cachés dès qu'une fenêtre est ouverte
   (verset, notes, formulaires, fenêtres du coordinateur…), pour ne jamais recouvrir un bouton ou du texte.
   Ils reviennent à la fermeture. Le script ne fait que poser la classe « fenetre-ouverte » sur <html> ; le style est dans style.css (ABBA Life). */
(function () {
  "use strict";
  var SELECTEURS = [
    ".bib-fond", ".modal-overlay.open", ".fiche-overlay", ".soutien-fond", ".cadre-overlay",
    "#notesEcran", "#noteVerset", "#abba-guide-fond",
    "body > div[style*='inset:0']", "body > div[style*='inset: 0']"
  ].join(",");
  var racine = document.documentElement, attente = 0;

  function visible(el) {
    if (!el || !el.getClientRects().length) return false;
    var cs = getComputedStyle(el);
    return cs.display !== "none" && cs.visibility !== "hidden";
  }
  function verifier() {
    attente = 0;
    var ouverte = false, liste = document.querySelectorAll(SELECTEURS), i;
    for (i = 0; i < liste.length; i++) { if (visible(liste[i])) { ouverte = true; break; } }
    racine.classList.toggle("fenetre-ouverte", ouverte);
  }
  function planifier() { if (!attente) attente = requestAnimationFrame(verifier); }

  function demarrer() {
    new MutationObserver(planifier).observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ["class", "style", "hidden"] });
    window.addEventListener("popstate", planifier);
    verifier();
  }
  if (document.body) demarrer(); else document.addEventListener("DOMContentLoaded", demarrer);
})();
