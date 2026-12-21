/* Chantier Stock et matériel (voir CHANTIER-STOCK.md). Étape N0 : fondations. AUCUN calcul n'est modifié.
   Registre séparé du budget : users/{uid}/priv/stock (+ copie sur le téléphone). */
const vide = () => ({ v: 1, actif: {}, articles: [], mvts: [], materiels: [], mois: {} });
let S = vide(), UID = "", pret = false, dernier = null;
const cle = (uid) => "abba_stock_" + uid;
const miroir = () => { try { if (UID) localStorage.setItem(cle(UID), JSON.stringify(S)); } catch (e) { /* ignoré */ } };

export function chargerStockLocal(uid) {
  UID = uid;
  try { const r = localStorage.getItem(cle(uid)); if (r) { S = { ...vide(), ...JSON.parse(r) }; pret = true; } } catch (e) { /* ignoré */ }
}
export function setStock(doc, uid) { UID = uid; S = { ...vide(), ...(doc || {}) }; pret = true; miroir(); redessiner(); }
export function reinitStock() { S = vide(); UID = ""; pret = false; dernier = null; }
export const stockActuel = () => (pret ? S : undefined);
export function restaurerStock(doc) { if (doc && typeof doc === "object") { S = { ...vide(), ...doc }; pret = true; sauver(); } }

function sauver() {
  miroir();
  if (UID) window.AbbaSync.saveStock(UID, S).catch((err) => console.error("Sauvegarde du stock :", err));
  redessiner();
}
const redessiner = () => { if (dernier) rendreStock(dernier); };
let prevenir = () => {};
export const brancherStock = (f) => { prevenir = f; };
const nouveau = (o) => ({ id: "mat_" + Date.now() + "_" + Math.random().toString(36).slice(2, 6), etat: "service", ...o });
const enregistrer = () => { sauver(); prevenir(); };

/* Un achat de matériel noté par n'importe quel chemin (+ Mouvement, dictée) devient une ligne « Mon matériel », une seule fois (txId). */
export function noterAchats(achats) {
  if (!pret) return;
  const vus = new Set(S.materiels.map((m) => m.txId)), neufs = achats.filter((a) => !vus.has(a.txId));
  if (!neufs.length) return;
  neufs.forEach((a) => S.materiels.push(nouveau(a)));
  miroir(); if (UID) window.AbbaSync.saveStock(UID, S).catch((err) => console.error("Sauvegarde du stock :", err));
  setTimeout(prevenir, 0);
}
export function oublierTx(ids) {
  const set = new Set(ids), avant = S.materiels.length;
  let change = false;
  S.materiels = S.materiels.filter((m) => m.detache || !set.has(m.txId));   // « détaché » : gardé, déplacé ou vendu, il survit à l'effacement de l'achat
  S.materiels.forEach((m) => { if (m.txVente && set.has(m.txVente)) { m.etat = "service"; delete m.txVente; delete m.dateVente; delete m.prix; change = true; } });   // vente annulée
  if (pret && (change || S.materiels.length !== avant)) enregistrer();
}
export function ajouterDeja(actId, lignes, date) {
  if (!pret) return false;
  lignes.forEach((l) => S.materiels.push(nouveau({ actId, nom: l.nom, valeur: l.valeur, ajoute: date })));
  enregistrer(); return true;
}
export const materiel = (id) => S.materiels.find((m) => m.id === id);
export function modifierMateriel(id, champs, date) {
  const m = materiel(id); if (!m) return;
  Object.assign(m, champs);
  if (m.etat === "hors") m.dateHors = m.dateHors || date; else delete m.dateHors;
  enregistrer();
}
export function supprimerMateriel(id) { S.materiels = S.materiels.filter((m) => m.id !== id); enregistrer(); }
export const present = (m) => m.etat !== "hors" && m.etat !== "vendu";
export const materielsDe = (actIds) => S.materiels.filter((m) => actIds.includes(m.actId));
export const valeurMateriel = (actIds) => materielsDe(actIds).filter(present).reduce((s, m) => s + m.valeur, 0);

/* ctx : { acts: [{ id, nom, modele }], t, esc } ; acts = activité choisie, ou toutes les activités vivantes. */
export function rendreStock(ctx) {
  dernier = ctx;
  const w = document.getElementById("budActStockWrap"), sum = document.getElementById("finActStockSum"); if (!w) return;
  const { acts, t, esc } = ctx, avecStock = acts.filter((a) => a.modele !== "momo"), actifs = avecStock.filter((a) => S.actif[a.id]);
  const { money } = ctx, ids = acts.map((a) => a.id), mats = materielsDe(ids), total = valeurMateriel(ids);
  if (sum) sum.textContent = t("Matériel ", "Equipment ") + money(total) + (actifs.length ? t(" · Stock suivi", " · Stock tracked") : "");
  const ETATS = { service: t("En service", "In use"), panne: t("En panne", "Broken down"), hors: t("Hors d'usage ou perdu", "Scrapped or lost"), vendu: t("Vendu", "Sold") };
  const ligne = (m) => `<div class="st-ligne"><div class="st-nom"><b>${esc(m.nom)}</b><small>${ETATS[m.etat]}${acts.length > 1 ? " · " + esc((acts.find((a) => a.id === m.actId) || {}).nom || "") : ""}</small></div><div class="st-droite"><span class="st-val">${money(m.valeur)}</span><button class="link-btn" data-mat="${esc(m.id)}">${t("Modifier", "Edit")}</button></div></div>`;
  const presents = mats.filter(present), partis = mats.filter((m) => !present(m));
  const ouvert = (id) => (document.getElementById(id) || {}).open ? " open" : "";
  const carte = (id, titre, resume, corps) => `<details class="card acc" id="${id}"${ouvert(id)}><summary><span class="acc-title">${titre}</span><span class="acc-hint">${resume}</span></summary><div class="acc-body">${corps}</div></details>`;
  const liste = carte("actMatListe", t("Mon matériel", "My equipment"), money(total), `
    ${presents.map(ligne).join("") || `<p class="st-aide">${t("Aucun matériel noté.", "No equipment recorded.")}</p>`}
    ${partis.length ? `<p class="eyebrow st-titre">${t("Retiré (ne compte plus)", "Removed (no longer counted)")}</p>${partis.map(ligne).join("")}` : ""}
    <button type="button" class="btn-secondary st-bouton" data-stock-deja${pret ? "" : " disabled"}>${t("+ Ajouter ce que j'ai déjà", "+ Add what I already have")}</button>
    <p class="st-aide">${t("Pour un nouvel achat : + Mouvement, Dépense, Achat de matériel. Écris son nom dans la note.", "For a new purchase: + Movement, Expense, Equipment purchase. Write its name in the note.")}</p>`);
  const suivi = avecStock.map((a) => `<div class="st-ligne"><div class="st-nom"><b>${esc(a.nom)}</b><small class="st-etat${S.actif[a.id] ? " oui" : ""}">${S.actif[a.id] ? t("✓ Stock suivi", "✓ Stock tracked") : t("Non suivi", "Not tracked")}</small></div><button type="button" class="link-btn" data-stock-act="${esc(a.id)}"${pret ? "" : " disabled"}>${S.actif[a.id] ? t("Arrêter", "Stop") : t("Suivre mon stock", "Track my stock")}</button></div>`).join("");
  const blocStock = avecStock.length ? carte("actStockListe", t("Mon stock", "My stock"), actifs.length ? t("Suivi activé", "Tracking on") : t("Pas encore activé", "Not turned on"), `
    <p class="st-aide">${t("Suivre ton stock te permettra de savoir ce qu'il te reste et de voir ton vrai bénéfice.", "Tracking your stock will show what you have left and your real profit.")}</p>
    ${suivi}
    <p class="st-aide">${t("La liste de tes articles arrive à la prochaine étape.", "Your list of items comes in the next step.")}</p>`) : "";
  w.innerHTML = `<section class="vue-bloc vue-activite"><h3 class="vue-titre">${t("Stock et matériel", "Stock and equipment")}</h3><div class="vue-corps">
    ${liste}${blocStock}
    <div class="st-regle"><p><b>${t("Stock", "Stock")}</b> : ${t("ce qui se consomme, se revend ou s'use à chaque commande.", "what is used up, resold or consumed with each order.")}</p><p><b>${t("Matériel", "Equipment")}</b> : ${t("ce qui te sert pendant des mois ou des années.", "what serves you for months or years.")}</p></div></div></section>`;
  w.onclick = (e) => {
    const mat = e.target.closest("[data-mat]"); if (mat) { ctx.ouvrirMateriel(mat.dataset.mat); return; }
    if (e.target.closest("[data-stock-deja]")) { ctx.ouvrirDeja(); return; }
    const b = e.target.closest("[data-stock-act]"); if (!b || !pret) return;
    const id = b.dataset.stockAct; if (S.actif[id]) delete S.actif[id]; else S.actif[id] = true;
    sauver();
  };
}
