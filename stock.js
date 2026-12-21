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

/* ctx : { acts: [{ id, nom, modele }], t, esc } ; acts = activité choisie, ou toutes les activités vivantes. */
export function rendreStock(ctx) {
  dernier = ctx;
  const w = document.getElementById("budActStockWrap"), sum = document.getElementById("finActStockSum"); if (!w) return;
  const { acts, t, esc } = ctx, avecStock = acts.filter((a) => a.modele !== "momo"), actifs = avecStock.filter((a) => S.actif[a.id]);
  if (sum) sum.textContent = actifs.length ? t("Suivi activé", "Tracking on") : avecStock.length ? t("Pas encore activé", "Not turned on yet") : t("Matériel : bientôt", "Equipment: soon");
  const blocs = avecStock.map((a) => `<div class="ledger-row"><span>${esc(a.nom)}<small style="display:block;opacity:.7;">${S.actif[a.id] ? t("Stock suivi", "Stock tracked") : t("Stock non suivi", "Stock not tracked")}</small></span><button class="link-btn" data-stock-act="${esc(a.id)}"${pret ? "" : " disabled"}>${S.actif[a.id] ? t("Arrêter le suivi", "Stop tracking") : t("Suivre mon stock", "Track my stock")}</button></div>`).join("");
  w.innerHTML = `<section class="vue-bloc vue-activite"><h3 class="vue-titre">${t("Stock et matériel", "Stock and equipment")}</h3><div class="vue-corps">
    <p class="settings-hint">${t("Suivre ton stock te permettra de savoir ce qu'il te reste et de voir ton vrai bénéfice.", "Tracking your stock will show what you have left and your real profit.")}</p>
    ${blocs}
    <p class="settings-hint">${t("Si ça se consomme, se revend ou s'use à chaque commande : c'est du stock. Si ça te sert pendant des mois ou des années : c'est du matériel.", "If it is used up, resold or consumed with each order, it is stock. If it serves you for months or years, it is equipment.")}</p>
    <p class="settings-hint" style="margin-bottom:0;">${t("En préparation : la liste du stock et du matériel arrive aux prochaines étapes. Pour l'instant, aucun de tes chiffres ne change.", "In progress: the stock and equipment lists come in the next steps. For now, none of your figures change.")}</p></div></section>`;
  w.onclick = (e) => {
    const b = e.target.closest("[data-stock-act]"); if (!b || !pret) return;
    const id = b.dataset.stockAct; if (S.actif[id]) delete S.actif[id]; else S.actif[id] = true;
    sauver();
  };
}
