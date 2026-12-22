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

/* Un document Firestore est limité à 1 Mo : au-delà de 600 000 caractères, les plus vieux mouvements (plus de 3 mois) sont retirés.
   Les quantités et les valeurs ne changent pas ; on garde le dernier prix d'achat de chaque article. */
function alleger() {
  let taille = JSON.stringify(S).length; if (taille <= 600000) return;
  const dernierAchat = new Map(S.mvts.filter((v) => v.sens === "entree" && v.qte > 0).map((v) => [v.articleId, v]));
  const gardes = new Set(dernierAchat.values()), d = new Date(); d.setMonth(d.getMonth() - 3);
  const limite = d.toISOString().slice(0, 10), retires = new Set();
  for (const v of [...S.mvts].sort((a, b) => String(a.date).localeCompare(String(b.date)))) {
    if (taille <= 500000 || String(v.date) >= limite) break;
    if (!gardes.has(v)) { retires.add(v); taille -= JSON.stringify(v).length + 1; }
  }
  S.mvts = S.mvts.filter((v) => !retires.has(v));
}
export const stockBas = (a) => a.seuil > 0 && a.qte <= a.seuil;
/* Ventes détaillées d'un mois (« AAAA-MM ») par article, du plus gros montant au plus petit ; marge = prix de vente − prix d'achat moyen. */
export function meilleuresVentes(actId, cle) {
  const par = new Map();
  S.mvts.filter((v) => v.actId === actId && v.motif === "vente" && v.prix > 0 && String(v.date).slice(0, 7) === cle).forEach((v) => {
    const a = article(v.articleId); if (!a) return;
    const l = par.get(a.id) || { nom: a.nom, unite: a.unite, qte: 0, prix: 0, cout: 0, inconnu: false };
    l.qte += v.qte; l.prix += v.prix; l.cout += v.valeur; if (!v.valeur) l.inconnu = true; par.set(a.id, l);
  });
  return [...par.values()].map((l) => ({ ...l, marge: l.prix - l.cout })).sort((x, y) => y.prix - x.prix);
}
function sauver() {
  alleger();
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
/* ---------- Articles : valeur = coût total en stock ; prix moyen = valeur / qte ---------- */
export const articlesDe = (actIds) => S.articles.filter((a) => actIds.includes(a.actId) && !a.archive);
export const valeurStock = (actIds) => articlesDe(actIds).reduce((s, a) => s + Math.max(0, a.valeur), 0);
export const suit = (actId) => !!S.actif[actId];
export const mvtsDe = (actIds) => S.mvts.filter((v) => actIds.includes(v.actId));
const idNeuf = (p) => p + Date.now() + "_" + Math.random().toString(36).slice(2, 7);
/* lignes : [{ nom, qte, unite, somme }] ; motif : « achat » (avec txId) ou « depart » (déjà possédé, sans argent). */
export function entrerStock(actId, lignes, motif, date, txId) {
  if (!pret) return false;
  lignes.forEach((l) => {
    let a = S.articles.find((x) => x.actId === actId && x.nom.toLowerCase() === l.nom.toLowerCase());
    if (!a) { a = { id: idNeuf("art_"), actId, nom: l.nom, unite: l.unite || "", qte: 0, valeur: 0 }; S.articles.push(a); }
    delete a.archive; a.qte += l.qte; a.valeur += l.somme;
    S.mvts.push({ id: idNeuf("mv_"), date, actId, articleId: a.id, sens: "entree", qte: l.qte, valeur: l.somme, motif, ...(txId ? { txId } : {}) });
  });
  S.actif[actId] = true; enregistrer(); return true;
}
export const article = (id) => S.articles.find((a) => a.id === id);
/* ---------- Ventes (N3) : le stock sort au prix moyen. Sans quantité connue : le dernier prix d'achat. ---------- */
export function coutDe(id, qte) {
  const a = article(id); if (!a || !(qte > 0)) return 0;
  if (a.qte > 0 && a.valeur > 0) return Math.round(qte === a.qte ? a.valeur : (a.valeur / a.qte) * qte);
  const der = S.mvts.filter((v) => v.articleId === id && v.sens === "entree" && v.qte > 0).pop();
  return der ? Math.round((der.valeur / der.qte) * qte) : 0;
}
/* lignes : [{ articleId, qte }]. Renvoie le coût total (à figer sur le mouvement de vente), ou null si le registre n'est pas prêt.
   Vendre plus que le stock connu est permis : la quantité devient négative. */
export function vendreStock(lignes, date, txId, motif = "vente") {
  if (!pret) return null;
  let total = 0;
  lignes.forEach((l) => {
    const a = article(l.articleId); if (!a) return;
    const cout = coutDe(a.id, l.qte);
    a.qte -= l.qte; a.valeur -= cout; total += cout;
    S.mvts.push({ id: idNeuf("mv_"), date, actId: a.actId, articleId: a.id, sens: "sortie", qte: l.qte, valeur: cout, motif, txId, ...(motif === "vente" && l.somme > 0 ? { prix: l.somme } : {}) });
  });
  enregistrer(); return total;
}
/* ---------- Inventaire (N5) ---------- */
export const inventorie = (actId, cle) => !!((S.mois[actId] || {})[cle] || {}).inventaire;
const prixUnite = (a) => {
  if (a.qte > 0 && a.valeur > 0) return a.valeur / a.qte;
  const der = S.mvts.filter((v) => v.articleId === a.id && v.sens === "entree" && v.qte > 0).pop();
  return der ? der.valeur / der.qte : 0;
};
/* saisie : { comptes: { articleId: quantité comptée } } ou { total: valeur comptée }. Ne modifie rien.
   Renvoie les écarts, la perte et le gain (au prix d'achat) ; « complet » : tout ce que l'application voit a été compté. null : le total ne peut pas être réparti. */
export function ecartsInventaire(actId, saisie) {
  const arts = articlesDe([actId]), ecarts = [];
  let complet = true;
  if (saisie.total != null) {
    const bases = arts.filter((a) => a.valeur > 0), vu = bases.reduce((s, a) => s + a.valeur, 0);
    if (!vu) return null;
    let reste = saisie.total;
    bases.forEach((a, i) => {
      const neuf = i === bases.length - 1 ? reste : Math.round(a.valeur * saisie.total / vu);
      reste -= neuf;
      ecarts.push({ id: a.id, dq: saisie.total === 0 ? -a.qte : 0, dv: neuf - a.valeur });
    });
  } else {
    arts.forEach((a) => {
      const q = saisie.comptes[a.id];
      if (q == null) { if (a.qte !== 0) complet = false; return; }
      if (q !== a.qte) ecarts.push({ id: a.id, dq: q - a.qte, dv: Math.round(q * prixUnite(a)) - a.valeur });
    });
  }
  const utiles = ecarts.filter((e) => e.dq || e.dv);
  return { ecarts: utiles, complet, perte: utiles.reduce((s, e) => s + Math.max(0, -e.dv), 0), gain: utiles.reduce((s, e) => s + Math.max(0, e.dv), 0) };
}
export function inventorier(actId, saisie, date, txId) {
  if (!pret) return null;
  const r = ecartsInventaire(actId, saisie); if (!r) return null;
  r.ecarts.forEach((e) => {
    const a = article(e.id), plus = e.dq > 0 || (!e.dq && e.dv > 0), s = plus ? 1 : -1;
    a.qte += e.dq; a.valeur += e.dv;
    S.mvts.push({ id: idNeuf("mv_"), date, actId, articleId: a.id, sens: plus ? "entree" : "sortie", qte: s * e.dq, valeur: s * e.dv, motif: "inventaire", txId });
  });
  if (r.complet) { S.mois[actId] = S.mois[actId] || {}; S.mois[actId][date.slice(0, 7)] = { inventaire: date, ...(r.ecarts.length ? { txId } : {}) }; }
  enregistrer(); return r;
}
export function corrigerArticle(id, champs) { const a = article(id); if (a) { Object.assign(a, champs); enregistrer(); } }
export function supprimerArticle(id) {
  const a = article(id); if (!a) return;
  if (S.mvts.some((v) => v.articleId === id && v.sens === "sortie")) Object.assign(a, { archive: true, qte: 0, valeur: 0 });   // déjà vendu : on garde l'histoire
  else { S.articles = S.articles.filter((x) => x.id !== id); S.mvts = S.mvts.filter((v) => v.articleId !== id); }
  enregistrer();
}

export function oublierTx(ids) {
  const set = new Set(ids), avant = S.materiels.length;
  let change = false;
  Object.values(S.mois).forEach((m) => Object.keys(m).forEach((k) => { if (m[k].txId && set.has(m[k].txId)) { delete m[k]; change = true; } }));   // inventaire supprimé : le mois redevient « provisoire »
  S.mvts = S.mvts.filter((v) => {   // achat ou vente supprimé : le stock revient comme avant
    if (!v.txId || !set.has(v.txId)) return true;
    const a = article(v.articleId), sens = v.sens === "sortie" ? -1 : 1; if (a) { a.qte -= sens * v.qte; a.valeur -= sens * v.valeur; if (v.sens === "sortie") delete a.archive; }
    change = true; return false;
  });
  S.articles = S.articles.filter((a) => a.qte !== 0 || a.valeur !== 0 || S.mvts.some((v) => v.articleId === a.id));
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

/* ctx : { acts: [{ id, nom, modele }], t, esc, money } ; acts = activité choisie, ou toutes les activités vivantes.
   Organisation (retours du 21/12) : deux boutons en haut (Matériel, Stock), puis un accordéon par activité (son stock, son matériel, son suivi). */
export function rendreStock(ctx) {
  dernier = ctx;
  const w = document.getElementById("budActStockWrap"), sum = document.getElementById("finActStockSum"); if (!w) return;
  const { acts, t, esc, money } = ctx, ids = acts.map((a) => a.id);
  const avecStock = acts.filter((a) => a.modele !== "momo"), actifs = avecStock.filter((a) => S.actif[a.id]);
  if (sum) sum.textContent = (actifs.length ? t("Stock ", "Stock ") + money(valeurStock(ids)) + " · " : "") + t("Matériel ", "Equipment ") + money(valeurMateriel(ids));
  const ETATS = { service: t("En service", "In use"), panne: t("En panne", "Broken down"), hors: t("Hors d'usage ou perdu", "Scrapped or lost"), vendu: t("Vendu", "Sold") };
  const ligneMat = (m) => `<div class="st-ligne"><div class="st-nom"><b>${esc(m.nom)}</b><small>${ETATS[m.etat]}</small></div><div class="st-droite"><span class="st-val">${money(m.valeur)}</span><button class="link-btn" data-mat="${esc(m.id)}">${t("Modifier", "Edit")}</button></div></div>`;
  const unite = (a) => a.qte + (a.unite ? " " + esc(a.unite) : "") + (a.qte < 0 ? " · " + t("à vérifier", "to check") : stockBas(a) ? ` · <b class="st-bas">${t("stock bas", "running low")}</b>` : "");
  const ligneArt = (a) => `<div class="st-ligne"><div class="st-nom"><b>${esc(a.nom)}</b><small>${unite(a)}</small></div><div class="st-droite"><span class="st-val">${money(Math.max(0, a.valeur))}</span><button class="link-btn" data-art="${esc(a.id)}">${t("Corriger", "Fix")}</button></div></div>`;
  const ouvert = (id) => (document.getElementById(id) || {}).open ? " open" : "";
  const sous = (titre, resume, corps) => `<p class="st-sous"><b>${titre}</b>${resume ? `<span>${resume}</span>` : ""}</p>${corps}`;
  const accActivite = (a) => {
    const id = "stAct_" + a.id, momo = a.modele === "momo", mats = materielsDe([a.id]), presents = mats.filter(present), partis = mats.filter((m) => !present(m));
    const arts = articlesDe([a.id]).sort((x, y) => x.nom.localeCompare(y.nom)), suivi = !!S.actif[a.id];
    const bas = arts.filter(stockBas).length, ventes = momo ? [] : meilleuresVentes(a.id, ctx.mois).slice(0, 5);
    const resume = (bas ? bas + t(" à racheter · ", " to restock · ") : "") + (momo ? "" : (suivi ? t("Stock ", "Stock ") + money(valeurStock([a.id])) + " · " : "")) + t("Matériel ", "Equipment ") + money(valeurMateriel([a.id]));
    const blocS = momo ? "" : sous(t("Son stock", "Its stock"), suivi ? t("Suivi activé", "Tracking on") : t("Pas suivi", "Not tracked"),
      `${arts.map(ligneArt).join("") || `<p class="st-aide">${suivi ? t("Aucun article pour l'instant.", "No items yet.") : t("Suivre ton stock te permet de savoir ce que tu as.", "Tracking your stock shows what you have.")}</p>`}
       ${arts.length ? `<button type="button" class="btn-secondary full" data-inventaire="${esc(a.id)}">${t("Faire l'inventaire", "Count my stock")}</button>` : ""}
       ${arts.length ? `<button type="button" class="btn-secondary full" data-sortir="${esc(a.id)}">${t("J'ai utilisé, perdu ou pris pour la maison", "Used, lost or taken home")}</button>` : ""}
       ${ventes.length ? `<p class="eyebrow st-titre">${t("Ce qui se vend le mieux ce mois-ci", "Best sellers this month")}</p>${ventes.map((v) => `<div class="st-ligne"><div class="st-nom"><b>${esc(v.nom)}</b><small>${t("vendu : ", "sold: ")}${v.qte}${v.unite ? " " + esc(v.unite) : ""} · ${v.inconnu ? t("marge inconnue (prix d'achat manquant)", "margin unknown (no cost recorded)") : t("marge ", "margin ") + money(v.marge)}</small></div><div class="st-droite"><span class="st-val">${money(v.prix)}</span></div></div>`).join("")}` : ""}
       <div class="st-suivi"><span class="st-etat${suivi ? " oui" : ""}">${suivi ? t("✓ Stock suivi", "✓ Stock tracked") : t("Non suivi", "Not tracked")}</span><button type="button" class="link-btn" data-stock-act="${esc(a.id)}"${pret ? "" : " disabled"}>${suivi ? t("Arrêter", "Stop") : t("Suivre mon stock", "Track my stock")}</button></div>`);
    const blocM = sous(t("Son matériel", "Its equipment"), money(valeurMateriel([a.id])),
      `${presents.map(ligneMat).join("") || `<p class="st-aide">${t("Aucun matériel noté.", "No equipment recorded.")}</p>`}
       ${partis.length ? `<p class="eyebrow st-titre">${t("Retiré (ne compte plus)", "Removed (no longer counted)")}</p>${partis.map(ligneMat).join("")}` : ""}`);
    return `<details class="card acc st-act" id="${id}"${ouvert(id)}><summary><span class="acc-title">${esc(a.nom)}</span><span class="acc-hint">${resume}</span></summary><div class="acc-body">${blocS}${blocM}</div></details>`;
  };
  w.innerHTML = `<div class="st-haut"><button type="button" class="btn-primary st-gros" data-st-genre="materiel"${pret ? "" : " disabled"}>${t("Matériel", "Equipment")}</button><button type="button" class="btn-primary st-gros" data-st-genre="stock"${pret && avecStock.length ? "" : " disabled"}>${t("Stock", "Stock")}</button></div>
    ${acts.map(accActivite).join("") || `<p class="st-aide">${t("Ajoute d'abord une activité.", "Add a business first.")}</p>`}
    <div class="st-regle"><p><b>${t("Stock", "Stock")}</b> : ${t("ce qui se consomme, se revend ou s'use à chaque commande.", "what is used up, resold or consumed with each order.")}</p><p><b>${t("Matériel", "Equipment")}</b> : ${t("ce qui te sert pendant des mois ou des années.", "what serves you for months or years.")}</p></div>`;
  w.onclick = (e) => {
    const art = e.target.closest("[data-art]"); if (art) { ctx.ouvrirArticle(art.dataset.art); return; }
    const mat = e.target.closest("[data-mat]"); if (mat) { ctx.ouvrirMateriel(mat.dataset.mat); return; }
    const g = e.target.closest("[data-st-genre]"); if (g) { ctx.ouvrirChoix(g.dataset.stGenre); return; }
    const so = e.target.closest("[data-sortir]"); if (so) { ctx.ouvrirSortie(so.dataset.sortir); return; }
    const iv = e.target.closest("[data-inventaire]"); if (iv) { ctx.ouvrirInventaire(iv.dataset.inventaire); return; }
    const b = e.target.closest("[data-stock-act]"); if (!b || !pret) return;
    const id = b.dataset.stockAct; if (S.actif[id]) delete S.actif[id]; else S.actif[id] = true;
    sauver();
  };
}
