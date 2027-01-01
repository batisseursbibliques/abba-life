/* « Supprimer mes données Finance » (Réglages). Rien ici ne touche à la prière, à l'agenda, au journal ni aux pourcentages.
   portee : "tout" | "perso" | "activites" (toutes) | "vider" (une activité reste, à zéro) | "supprimer" (une activité).
   Règle : on efface seulement le côté choisi ; l'autre côté et ses soldes ne changent pas. */

/* Pure : reçoit les données, rend les nouvelles (sans modifier les originales). */
export function effacer(donnees, portee, actId) {
  const d = JSON.parse(JSON.stringify(donnees));
  const B = d.budget, S = d.stock, mois = d.mois;
  const persoAussi = portee === "tout" || portee === "perso";
  const actAussi = portee !== "perso";
  const comptes = B.comptes || [], activites = B.activites || [];
  const une = portee === "vider" || portee === "supprimer";
  const idsAct = new Set(!actAussi ? [] : une ? [actId] : activites.map((a) => a.id));
  const act = activites.find((a) => a.id === actId);
  const caissesUne = new Set(!une || !act ? [] : [act.caisse].concat(act.caisses || []).filter(Boolean));
  const estCaisseAct = (c) => c.type === "activite";
  const vise = new Set(comptes.filter((c) => (estCaisseAct(c) ? actAussi && (!une || caissesUne.has(c.id) || c.activiteId === actId) : persoAussi)).map((c) => c.id));
  const especes = (() => { const p = comptes.filter((c) => !estCaisseAct(c)); const e = p.find((c) => /esp|cash/i.test(c.nom || "")) || p[0] || comptes[0]; return e ? e.id : ""; })();
  const compteDe = (x) => (x.compte && comptes.some((c) => c.id === x.compte) ? x.compte : especes);
  const estTxAct = (x) => { const c = comptes.find((k) => k.id === compteDe(x)); return !!c && estCaisseAct(c); };
  const aEffacer = (x) => (portee === "tout" ? true : portee === "perso" ? !estTxAct(x) : portee === "activites" ? estTxAct(x) : estTxAct(x) && vise.has(compteDe(x)));

  // Mouvements
  const retires = new Set(), paiesRetirees = new Set();
  Object.values(mois).forEach((m) => (m.transactions || []).forEach((x) => { if (aEffacer(x)) { retires.add(x.id); if (x.paie) paiesRetirees.add(x.paie); } }));
  Object.values(mois).forEach((m) => {
    m.transactions = (m.transactions || []).filter((x) => !retires.has(x.id));
    m.transactions.forEach((x) => { if (x.paie && paiesRetirees.has(x.paie)) delete x.paie; if (actAussi && x.prise) delete x.prise; });
    if (persoAussi) m.reserves = {};
  });

  // Virements : un virement entre le côté effacé et le côté gardé ne doit pas changer le solde gardé
  const ref = B.situationRef;
  const apres = (v) => !!ref && (v.date > ref.date || (v.date === ref.date && (v.ts || 0) > (ref.ts || 0)));
  const touche = (v) => vise.has(v.de) || vise.has(v.vers);
  (B.virements || []).forEach((v) => {
    if (!apres(v) || !touche(v)) return;
    const de = comptes.find((c) => c.id === v.de), vers = comptes.find((c) => c.id === v.vers);
    if (de && !vise.has(de.id)) de.solde = (de.solde || 0) - v.montant;
    if (vers && !vise.has(vers.id)) vers.solde = (vers.solde || 0) + v.montant;
  });
  B.virements = (B.virements || []).filter((v) => !touche(v));
  B.virementsAnciens = portee === "tout" || portee === "perso" ? [] : (B.virementsAnciens || []).filter((v) => !touche(v));

  // Activités
  if (actAussi) {
    const de = (id) => !une || id === actId;
    B.credits = (B.credits || []).filter((c) => !de(c.activiteId));
    B.prises = (B.prises || []).filter((p) => !de(p.actId));
    Object.keys(B.budgetAct || {}).forEach((k) => { if (de(k)) delete B.budgetAct[k]; });
    B.prix = (B.prix || []).filter((p) => !de(p.actId));
    B.docs = (B.docs || []).filter((d) => !de(d.actId));
    [B.vendeurs, B.numDocs, B.treso].forEach((o) => Object.keys(o || {}).forEach((k) => { if (de(k)) delete o[k]; }));
    if (portee === "vider") comptes.forEach((c) => { if (vise.has(c.id)) c.solde = 0; });
    else { B.comptes = comptes.filter((c) => !(estCaisseAct(c) && vise.has(c.id))); B.activites = activites.filter((a) => !idsAct.has(a.id)); }
    if (!une) delete B.apportDepuis;
    if (S) {
      const garde = (id) => (une ? id !== actId : false);
      S.articles = (S.articles || []).filter((a) => garde(a.actId));
      S.mvts = (S.mvts || []).filter((v) => garde(v.actId));
      S.materiels = (S.materiels || []).filter((m) => garde(m.actId));
      S.mois = S.mois || {}; S.actif = S.actif || {};
      Object.keys(S.mois).forEach((k) => { if (!garde(k)) delete S.mois[k]; });
      if (portee !== "vider") Object.keys(S.actif).forEach((k) => { if (!garde(k)) delete S.actif[k]; });
    }
  }

  // Personnel
  if (persoAussi) {
    Object.assign(B, { mois: {}, semaines: {}, bilans: {}, projets: [], favoris: [], planDettes: null, corrections: [], reperes: null, protection: null, biens: [] });
    delete B.apportDepuis;
    d.dettes = [];
    d.settings = { ...d.settings, postes: [] };
    // S'il reste une activité, les endroits personnels sont gardés à zéro : ses soldes se calculent depuis la même date de référence
    if (portee === "perso" && (B.activites || []).length) B.comptes.forEach((c) => { if (!estCaisseAct(c)) c.solde = 0; });
    else B.comptes = (B.comptes || []).filter((c) => estCaisseAct(c));
  }
  if (persoAussi || actAussi) B.situation = {};

  // Référence des soldes
  if (B.situationRef) {
    const restent = (B.comptes || []).some(estCaisseAct);
    if (portee === "tout" || !(B.comptes || []).length) B.situationRef = null;
    else if (!restent) B.situationRef = { ...B.situationRef, total: B.comptes.reduce((s, c) => s + (c.solde || 0), 0), ecart: null };
    else if (persoAussi) B.situationRef = { ...B.situationRef, total: 0, ecart: null };
  }
  return d;
}

/* ---------- Écran (Réglages) ---------- */
export function initEffacer(ctx) {
  const zone = document.getElementById("effacerFinance"); if (!zone) return;
  const t = (fr, en) => (ctx.en ? en : fr);
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  zone.setAttribute("data-no-i18n", "");
  zone.innerHTML = `<button type="button" class="btn-danger">${t("Supprimer mes données Finance", "Delete my Finance data")}</button>`;
  let fenetre = null;
  const fermer = () => { if (fenetre) fenetre.remove(); fenetre = null; };
  const montrer = (titre, corps) => {
    fermer();
    fenetre = document.createElement("div"); fenetre.className = "modal-overlay open"; fenetre.setAttribute("data-no-i18n", "");
    fenetre.innerHTML = `<div class="modal bud-modal" role="dialog" aria-modal="true"><div class="modal-head"><h2>${titre}</h2><button type="button" class="modal-close" data-x aria-label="${t("Fermer", "Close")}">×</button></div>${corps}</div>`;
    fenetre.querySelector("[data-x]").addEventListener("click", fermer);
    document.body.appendChild(fenetre);
    return fenetre;
  };
  const bouton = (libelle, attr) => `<button type="button" class="btn-secondary" style="display:block;width:100%;margin:8px 0;text-align:left;" ${attr}>${libelle}</button>`;

  const choisir = () => {
    const acts = (ctx.budget().activites || []);
    const f = montrer(t("Que veux-tu supprimer ?", "What do you want to delete?"),
      bouton(t("Tout : personnel et activités", "Everything: personal and businesses"), 'data-p="tout"')
      + bouton(t("Mes données personnelles seulement", "My personal data only"), 'data-p="perso"')
      + (acts.length ? bouton(t("Toutes mes activités", "All my businesses"), 'data-p="activites"')
        + bouton(t("Vider une activité (elle reste, à zéro)", "Empty one business (it stays, at zero)"), 'data-u="vider"')
        + bouton(t("Supprimer une activité avec tout ce qui la concerne", "Delete one business and everything in it"), 'data-u="supprimer"') : ""));
    f.querySelectorAll("[data-p]").forEach((b) => b.addEventListener("click", () => confirmer(b.dataset.p)));
    f.querySelectorAll("[data-u]").forEach((b) => b.addEventListener("click", () => {
      const g = montrer(t("Quelle activité ?", "Which business?"), acts.map((a) => bouton(esc(a.nom) + (a.archivee ? t(" (rangée)", " (archived)") : ""), `data-a="${esc(a.id)}"`)).join(""));
      g.querySelectorAll("[data-a]").forEach((c) => c.addEventListener("click", () => confirmer(b.dataset.u, c.dataset.a)));
    }));
  };

  const confirmer = (portee, actId) => {
    const nom = esc(((ctx.budget().activites || []).find((a) => a.id === actId) || {}).nom || "");
    const perso = t("tes mouvements, virements, corrections de soldes, budgets, dettes et prêts, projets d'épargne et soldes", "your entries, transfers, balance corrections, budgets, debts and loans, savings projects and balances");
    const activite = t("les mouvements, caisses, clients, fournisseurs, stock et matériel", "entries, tills, customers, suppliers, stock and equipment");
    const texte = {
      tout: t("Tout ton Finance : ", "All your Finance data: ") + perso + t(", et toutes tes activités.", ", and all your businesses."),
      perso: t("Tes données personnelles : ", "Your personal data: ") + perso + t(". Tes activités restent.", ". Your businesses stay."),
      activites: t("Toutes tes activités : ", "All your businesses: ") + activite + t(". Tes données personnelles restent.", ". Your personal data stays."),
      vider: t("Le contenu de « " + nom + " » : ", "The content of “" + nom + "”: ") + activite + t(". L'activité reste, à zéro.", ". The business stays, at zero."),
      supprimer: t("L'activité « " + nom + " » avec ", "The business “" + nom + "” with ") + activite + ".",
    }[portee];
    const f = montrer(t("Confirmer la suppression", "Confirm deletion"), `<p>${texte}</p><p><b>${t("C'est définitif.", "This cannot be undone.")}</b></p>
      ${ctx.copie ? bouton(t("Télécharger une copie avant", "Download a copy first"), "data-copie") : ""}
      <button type="button" class="btn-danger" data-oui style="display:block;width:100%;margin:8px 0;">${t("Oui, supprimer", "Yes, delete")}</button>${bouton(t("Annuler", "Cancel"), "data-non")}
      <p class="settings-hint" data-err></p>`);
    f.querySelector("[data-non]").addEventListener("click", fermer);
    const c = f.querySelector("[data-copie]"); if (c) c.addEventListener("click", ctx.copie);
    f.querySelector("[data-oui]").addEventListener("click", async (e) => {
      const b = e.currentTarget, err = f.querySelector("[data-err]");
      b.disabled = true; err.textContent = t("Suppression en cours…", "Deleting…");
      try {
        await ctx.appliquer(portee, actId);
        montrer(t("C'est fait", "Done"), `<p>${t("Les données choisies sont supprimées.", "The selected data has been deleted.")}</p>`);
      } catch (ex) {
        console.error("effacement :", ex); b.disabled = false;
        err.textContent = t("La suppression n'a pas pu se terminer. Vérifie ta connexion et réessaie.", "Deletion could not finish. Check your connection and try again.");
      }
    });
  };
  zone.querySelector("button").addEventListener("click", choisir);
}
