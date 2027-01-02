/* ============================================================
   BUDGET — vivre avec un budget : mois → semaines → chaque soir.
   Le budget de la personne vit dans un petit document privé (users/{uid}/priv/budget) :
     weekStart   : jour de début de semaine (0 = dimanche … 6 = samedi), lundi par défaut
     invitations : false si la personne ne veut plus qu'on lui propose de préparer son budget
     mois        : { "2027-01": { revenu, lignes: { "Nourriture": 40000, … }, creeLe } }
     semaines    : { "2027-01-04": { plafond, report, creeLe } }   (clé = premier jour de la semaine)
     bilans      : { "2026-12": { bien, derapage, corriger } }
     projets     : [ { id, nom, cible, date, deja } ]
     favoris     : [ { id, nom, categorie, montant } ]   dépenses fréquentes (boutons rapides dans + Mouvement)
     comptes     : [ { id, nom, solde, type? } ]   (type : "activite" = argent d'une petite activité, compté à part ; absent = personnel)
                     soldes saisis par la personne (espèces, Mobile Money, banque…) au dernier réajustement ; chaque mouvement porte un champ « compte » (sans champ : Espèces)
     virements   : [ { id, date, ts, de, vers, montant, nature? } ]   argent déplacé d'un endroit à l'autre depuis le dernier réajustement (le total ne change pas)
          activites   : [ { id, nom, modele: "commerce"|"service"|"momo"|"autre", creeLe, caisse (principale), caisses: [ids], archivee? } ]  (étapes K1 et K3 ; Mobile Money = 2 caisses : espèces + unités, compte.role "especes"/"unites" ; virement.nature "depot"|"retrait"|"recharge")
     situationRef: { date, ts, total, ecart }  dernier réajustement des soldes ; ecart = réel − attendu à ce moment-là (null la 1re fois)
     planDettes  : { methode: "petite"|"echeance"|"ordre", ordre: [ids de dettes], mensualite }  plan de sortie de dettes (étape B)
     situation   : { "2026-12": { dispo, epargne, creances, dettes, net } }  instantané mensuel de la valeur nette (étape C)
     projets[i] du coussin de sécurité (étape D) : { id: "coussin", type: "coussin", nom, niveau: 1|3|6 (mois de dépenses visés), depenseMois, cible = niveau × depenseMois, cibleMois (mois du dernier calcul), source, nbMois, deja }
   Chaque ligne du budget du mois a un mode (plan.modes : { "Logement": { mode, jour } }) :
     semaine = argent du quotidien, réparti jour par jour ; date = un montant entier payé un jour précis ; besoin = suivi sur le mois entier.
   Le voyant de la semaine ne regarde que les lignes « semaine » ; ce qui reste ou dépasse passe sur la semaine suivante.
   Une semaine enregistrée avec v:2 a été calculée avec ces modes ; sans v, elle date de l'ancien calcul.
   La logique « quand inviter » est partagée avec l'accueil : /abba-batisseur/budget-cible.js
   ============================================================ */
import * as C from "/abba-batisseur/budget-cible.js";
import { brancherBiens, htmlBiens, ouvrirBien, totalBiens, ecartBiens } from "./biens.js";
import { brancherPrix, rendrePrix } from "./prix.js";
import { brancherFacture, rendreFactures } from "./facture.js";
import { brancherTreso, rendreTreso } from "./tresorerie.js";
import { brancherProtection, rendreProtection } from "./protection.js";
import { brancherReperes, rendreReperes, rendreBoutonPret, totalMin, CAT_MIN, partPeriode, revenuNecessaire, ouvrirMinimum, ajuster, proposerPartage } from "./reperes.js";
import { analyserActivite } from "./dictee-act.js";
import { stockActuel, oublierTx, rendreStock, brancherStock, noterAchats, ajouterDeja, materiel, modifierMateriel, supprimerMateriel, materielsDe, valeurMateriel, present, entrerStock, valeurStock, suit, mvtsDe, article, corrigerArticle, supprimerArticle, articlesDe, coutDe, vendreStock, inventorie, ecartsInventaire, inventorier } from "./stock.js";

let X = null;            // contexte fourni par app.js (données, outils)
let B = vide();
let charge = false;      // le budget a-t-il été reçu au moins une fois ?
let budgetServeur = false; // le document du serveur est-il arrivé ? (les écritures automatiques attendent, pour ne jamais écraser le serveur avec une copie ancienne du téléphone)
const WS_CLE = "abba_budget_ws";

function vide() { return { weekStart: 1, invitations: true, mois: {}, semaines: {}, bilans: {}, projets: [], favoris: [], comptes: [], virements: [], credits: [], budgetAct: {}, situationRef: null, planDettes: null, situation: {}, corrections: [], virementsAnciens: [] }; }
const t = (fr, en) => (X && X.en ? en : fr);
const D = () => X.data();
const cur = () => D().settings.currency;
const money = (n) => X.fmtNum(n) + " " + cur();
const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const num = (v) => { const n = parseFloat(String(v).replace(/\s/g, "").replace(",", ".")); return isFinite(n) && n > 0 ? n : 0; };
const arrondi = (n) => (n >= 2000 ? Math.round(n / 100) * 100 : Math.round(n / 10) * 10);
const CAT_EN = { "Habits, hygiène et beauté": "Clothes, hygiene and beauty", "Cérémonies et événements": "Ceremonies and events", "Famille et proches": "Family and relatives", "Formation et livres": "Training and books", "Impôts, frais et cotisations": "Taxes, fees and dues", "Stock utilisé": "Stock used", "Stock perdu": "Stock lost", "Pris pour la maison": "Taken home", "Paie en marchandise": "Pay in goods", "Marchandise pour la maison": "Goods for home", "Écart d'inventaire": "Stock count gap", "Logement": "Housing", "Nourriture": "Food", "Transport": "Transport", "Communication": "Communication", "Santé": "Health", "Éducation des enfants": "Children's education", "Soins aux parents": "Care for parents", "Loisirs / Personnel": "Leisure / Personal", "Autre dépense": "Other spending", "Remboursement de dette": "Debt repayment" };
const catNom = (c) => t(c, CAT_EN[c] || c);
const lignesVie = () => X.expenseCats.filter((c) => !X.livingExclude.includes(c));
const JOURS = () => (X.en ? ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"] : ["dimanche", "lundi", "mardi", "mercredi", "jeudi", "vendredi", "samedi"]);
const nomMois = (cle) => { const [y, m] = cle.split("-").map(Number); return X.monthNames[m - 1] + " " + y; };
const jourCourt = (s) => { const d = C.lire(s); return d.getDate() + " " + X.monthNames[d.getMonth()]; };
const moisDeLaSemaine = (s0) => { const r = new Set(); for (let i = 0; i < 7; i++) r.add(C.moisDe(C.plus(s0, i))); return [...r]; };

/* ---------- Initialisation et données ---------- */
export function initBudget(ctx) {
  brancherStock(() => ctx.rerender());
  X = ctx;
  brancherReperes({ C, t, money, esc, ouvrir, fermer, entete, charger, sauver, nomMois, X: () => X, B: () => B, revenusDuMois: revenusRecus,
    dette: () => { const p = preRemplirDette(C.moisDe(X.todayStr())); return p ? p.montant : 0; }, partVie: () => D().settings.living,
    rendre: () => X.rerender(), minimumChange: () => { const p = coussinProjet(); if (p) { p.source = ""; p.cibleMois = ""; } },
    dejaRembourse: () => (dettesDues().length ? mensualiteDette() : 0) });
  brancherPrix({ t, money, esc, ouvrir, fermer, entete, bandeAct, B: () => B, actes: () => vivesActs(), fixesDe: (a) => (((B.budgetAct || {})[a.id] || {}).charges || []).reduce((s, c) => s + (c.montant || 0), 0), change: () => { sauver(); rendreActivite(); } });
  brancherFacture({ t, money, esc, ouvrir, fermer, entete, bandeAct, B: () => B, actes: () => vivesActs(), aujourdhui: () => X.todayStr(), caisses: (id) => caissesActivite(id),
    clientsOuverts: (id) => (B.credits || []).filter((c) => c.activiteId === id && c.sens === "client" && c.montantRestant > 0 && !c.facture),
    creerCreance: ({ actId, nom, total, reste, echeance, facture }) => { const c = { id: "cr_" + Date.now() + "_" + alea5(), activiteId: actId, sens: "client", nom, montantInitial: total, montantRestant: reste, creeLe: X.todayStr(), facture, ...(echeance ? { echeance } : {}) }; (B.credits = B.credits || []).push(c); return c; },
    encaisser: ({ actId, montant, caisse, date, note, credit, acompte }) => { const a = vivesActs().find((x) => x.id === actId); return X.ajouterMouvement({ id: "tx_" + Date.now() + "_" + alea5(), type: "revenu", category: acompte ? catAvance(a) : catPaiementClient(a), date, note, amount: montant, compte: caisse, ...(credit ? { credit } : {}) }); },
    change: () => { sauver(); rendreActivite(); } });
  brancherTreso({ t, money, esc, ouvrir, fermer, entete, nomMois, bandeAct, B: () => B, caisse: (a) => soldeActivite(a), chargesDe: (a) => (((B.budgetAct || {})[a.id] || {}).charges || []).reduce((s, c) => s + (c.montant || 0), 0), change: () => { sauver(); rendreActivite(); } });
  brancherBiens({ t, money, esc, ouvrir, fermer, entete, X: () => X, B: () => B, change: () => { prendreInstantane(); sauver(); X.rerender(); } });
  brancherProtection({ t, money, esc, ouvrir, fermer, entete, sauver, X: () => X, B: () => B, rendre: () => X.rerender() });
  document.addEventListener("click", (e) => { if (e.target.closest && e.target.closest("[data-bud-soldes]")) { e.preventDefault(); ouvrirSoldes(); } });
  document.addEventListener("click", (e) => { if (e.target.closest && e.target.closest("[data-bud-virement]")) { e.preventDefault(); ouvrirVirement(); } });
  document.addEventListener("click", (e) => { if (e.target.closest && e.target.closest("[data-bud-paie]")) { e.preventDefault(); ouvrirJePaie(); } });
  document.addEventListener("click", (e) => { if (e.target.closest && e.target.closest("[data-bud-apport]")) { e.preventDefault(); ouvrirApportChoix(); } });
  document.addEventListener("click", (e) => { if (e.target.closest && e.target.closest("[data-bud-activites]")) { e.preventDefault(); ouvrirActivitesChoix(); } });
  document.addEventListener("click", (e) => { if (e.target.closest && e.target.closest("[data-bud-entrecaisses]")) { e.preventDefault(); ouvrirEntreCaisses(); } });
  document.addEventListener("click", (e) => { if (e.target.closest && e.target.closest("[data-bud-activer]")) { e.preventDefault(); ouvrirActivation(); } });
  document.addEventListener("click", (e) => { if (e.target.closest && e.target.closest("[data-bud-retirer]")) { e.preventDefault(); ouvrirRetrait(); } });
  document.addEventListener("click", (e) => {   // K5 : budget et charges d'une activité
    const c = e.target.closest && e.target.closest("[data-ba-new],[data-ba-obj],[data-ba-del]"); if (!c) return;
    e.preventDefault();
    if (c.dataset.baNew) ouvrirChargeAct(c.dataset.baNew); else if (c.dataset.baObj) ouvrirObjectifAct(c.dataset.baObj); else supprimerChargeAct(c.dataset.baDel);
  });
  document.addEventListener("click", (e) => {   // K4 : clients et fournisseurs
    const c = e.target.closest && e.target.closest("[data-cr-new],[data-cr-pay],[data-cr-del]"); if (!c) return;
    e.preventDefault();
    if (c.dataset.crNew) ouvrirCredit(c.dataset.crNew, c.dataset.crAct); else if (c.dataset.crPay) ouvrirPaiementCredit(c.dataset.crPay); else supprimerCredit(c.dataset.crDel);
  });
  document.addEventListener("click", (e) => { if (e.target.closest && e.target.closest("[data-bud-espace]")) { e.preventDefault(); basculerEspace(); } });
  document.addEventListener("click", (e) => {   // Mon activité : mois précédent/suivant, supprimer, noter un mouvement
    const c = e.target.closest && e.target.closest("[data-act-mois],[data-act-del],[data-act-nouveau],[data-act-sel]"); if (!c) return;
    e.preventDefault();
    if (c.dataset.actMois) { const courant = C.moisDe(X.todayStr()), cle = moisAct || courant, n = c.dataset.actMois === "1" ? C.moisSuivant(cle) : C.moisPrecedent(cle); moisAct = n > courant ? courant : n; rendreActivite(); }
    else if (c.dataset.actDel) X.supprimerMouvement(c.dataset.actDel);
    else if (c.dataset.actSel) { actSel = c.dataset.actSel; rendreActivite(); }
    else X.ouvrirMouvement();
  });
  document.addEventListener("click", (e) => {
    const a = e.target.closest && e.target.closest("[data-vir-annuler]");
    if (!a) return;
    e.preventDefault();
    B.virements = (B.virements || []).filter((v) => v.id !== a.dataset.virAnnuler);
    sauver(); X.rerender();
  });
  document.addEventListener("click", (e) => { if (e.target.closest && e.target.closest("[data-bud-dettes]")) { e.preventDefault(); versPlanDettes(); } });
  document.addEventListener("click", (e) => {   // dépenses fréquentes (Réglages) et rappel d'oubli
    const c = e.target.closest && e.target.closest("[data-fav-add],[data-fav-del],[data-bud-saisie]"); if (!c) return;
    if (c.hasAttribute("data-bud-saisie")) { const o = document.getElementById("openTxModal"); if (o) o.click(); return; }
    if (c.hasAttribute("data-fav-del")) { B.favoris = (B.favoris || []).filter((f) => f.id !== c.dataset.favDel); sauver(); return; }
    const nom = (document.getElementById("favNom").value || "").trim(), montant = Math.round(num(document.getElementById("favMontant").value)), cat = document.getElementById("favCat").value;
    const err = document.getElementById("favErr");
    if (!nom || !montant) { if (err) err.textContent = t("Écris un nom et un montant.", "Write a name and an amount."); return; }
    B.favoris = (B.favoris || []).concat([{ id: "fav_" + Date.now() + "_" + Math.random().toString(36).slice(2, 5), nom: nom.slice(0, 30), categorie: cat, montant }]).slice(-12);
    sauver();
  });
  document.addEventListener("click", (e) => {   // bouton « data-bud-va » : ouvre l'accordéon nommé et y fait défiler
    const b = e.target.closest && e.target.closest("[data-bud-va]"); if (!b) return;
    const a = document.getElementById(b.dataset.budVa); if (!a) return;
    a.open = true; a.scrollIntoView({ behavior: "smooth", block: "start" });
  });
  document.addEventListener("click", (e) => {
    const ch = e.target.closest && e.target.closest("[data-bud-choix]"); if (ch) { e.preventDefault(); ouvrirChoixBudget(ch.dataset.budChoix); return; }
    const sp = e.target.closest && e.target.closest("[data-bud-suppr]"); if (sp) { e.preventDefault(); supprimerBudget(sp.dataset.budSuppr); return; }
    const b = e.target.closest && e.target.closest("[data-bud-open]");
    if (!b) return;
    e.preventDefault();
    if (b.dataset.budSans) ouvrirMois(b.dataset.cle, { sansBilan: true });
    else ouvrirType(b.dataset.budOpen, b.dataset.cle || "");
  });
}
/* Étape K1 : une activité = { id, nom, modele, creeLe, caisse } ; sa caisse est un endroit « Activité » (compte.activiteId).
   Les endroits « Activité » créés avant K1 (étape J) deviennent automatiquement une activité du même nom (rien ne se perd). Pure, sans danger si répétée. */
export function migrerActivites(b) {
  if (!b || typeof b !== "object") return b;
  if (!Array.isArray(b.activites)) b.activites = [];
  (b.comptes || []).filter((c) => c.type === "activite").forEach((c) => {
    const deja = b.activites.find((a) => a.caisse === c.id || (Array.isArray(a.caisses) && a.caisses.includes(c.id)) || a.id === c.activiteId);
    if (deja) { if (!c.activiteId) c.activiteId = deja.id; return; }
    c.activiteId = c.activiteId || "act_" + c.id;
    b.activites.push({ id: c.activiteId, nom: c.nom, modele: "autre", caisse: c.id });
  });
  b.activites.forEach((a) => assurerCaisses(b, a));
  return b;
}
/* Étape K3 bis : chaque activité garde son argent comme la personne, en trois endroits : Espèces, Mobile Money, Banque.
   Pure, idempotente, identifiants déterminés (jamais de doublon entre deux téléphones) : la caisse principale devient « Espèces »,
   l'ancienne caisse « Unités » de Mobile Money devient « Mobile Money », et les caisses qui manquent sont créées à 0. */
const ROLES_CAISSE = ["especes", "momo", "banque"];
const LIB_ROLE = { especes: ["Espèces", "Cash"], momo: ["Mobile Money", "Mobile Money"], banque: ["Banque", "Bank"] };
export function assurerCaisses(b, a) {
  if (!b || !a || a.archivee) return b;
  const ids = (Array.isArray(a.caisses) && a.caisses.length ? a.caisses : [a.caisse]).filter(Boolean);
  const cs = ids.map((id) => b.comptes.find((c) => c.id === id)).filter(Boolean);
  if (!cs.length) return b;
  const nomDe = (r) => a.nom + " · " + LIB_ROLE[r][0];
  cs.forEach((c) => { if (c.role === "unites") { c.role = "momo"; c.nom = nomDe("momo"); } });
  if (!cs[0].role) { cs[0].role = "especes"; if (cs[0].nom === a.nom) cs[0].nom = nomDe("especes"); }
  const base = cs[0].id;
  ROLES_CAISSE.forEach((r) => {
    if (cs.some((c) => c.role === r)) return;
    const c = { id: base + (r === "momo" ? "m" : "b"), nom: nomDe(r), solde: 0, type: "activite", activiteId: a.id, role: r };
    if (!b.comptes.some((x) => x.id === c.id)) b.comptes.push(c);
    cs.push(b.comptes.find((x) => x.id === c.id));
  });
  const ordre = (c) => { const i = ROLES_CAISSE.indexOf(c.role); return i < 0 ? 9 : i; };
  const trie = cs.slice().sort((x, y) => ordre(x) - ordre(y));
  a.caisses = trie.map((c) => c.id); a.caisse = a.caisses[0];
  return b;
}
export function setBudget(doc, uid) {
  B = { ...vide(), ...(doc || {}) };
  if (!B.mois) B.mois = {}; if (!B.semaines) B.semaines = {}; if (!B.bilans) B.bilans = {}; if (!Array.isArray(B.projets)) B.projets = []; if (!Array.isArray(B.comptes)) B.comptes = []; if (!Array.isArray(B.favoris)) B.favoris = []; if (!Array.isArray(B.virements)) B.virements = []; if (!Array.isArray(B.credits)) B.credits = []; if (!B.budgetAct || typeof B.budgetAct !== "object") B.budgetAct = {};
  if (!Number.isInteger(B.weekStart)) B.weekStart = 1;
  migrerActivites(B);
  demarrerSoldes();
  charge = true; budgetServeur = true;
  migrerSemaineCourante(uid);
  miroir(uid);
  X.rerender();
  lienProfond();
}
export function budgetActuel() { return B; }
export const budgetPret = () => budgetServeur;
export const projetsListe = () => (B.projets || []).map((p) => ({ id: p.id, nom: p.nom, cible: p.cible || 0, deja: p.deja || 0 }));
/* La dictée de l'épargne : chaque opération fait avancer (ou reculer) la barre d'un projet, ou crée un projet.
   ops : { type: "ajout", id, montant } (montant négatif = retrait, jamais sous zéro) | { type: "nouveau", nom, cible, deja } */
export function appliquerProjets(ops) {
  let touche = false;
  (ops || []).forEach((o) => {
    if (o.type === "nouveau") {
      const nom = String(o.nom || "").trim().slice(0, 60); if (!nom) return;
      B.projets.push({ id: "pj_" + Date.now() + "_" + Math.random().toString(36).slice(2, 5), nom, cible: Math.max(0, Math.round(o.cible || 0)), date: "", deja: Math.max(0, Math.round(o.deja || 0)) });
      touche = true;
    } else if (o.type === "ajout") {
      const p = B.projets.find((x) => x.id === o.id); if (!p) return;
      p.deja = Math.max(0, Math.round((p.deja || 0) + o.montant)); touche = true;
    }
  });
  if (touche) sauver();
}
export function reinitBudget() { B = vide(); charge = false; budgetServeur = false; }
export function restaurer(doc) { if (doc && typeof doc === "object") { B = migrerActivites({ ...vide(), ...doc }); sauver(); } }
function miroir(uid) {
  try { localStorage.setItem(WS_CLE, String(B.weekStart)); if (uid) localStorage.setItem("abba_budget_" + uid, JSON.stringify(B)); } catch (e) { /* ignoré */ }
}
export function chargerCacheLocal(uid) {
  try { const r = localStorage.getItem("abba_budget_" + uid); if (r && !charge) { B = migrerActivites({ ...vide(), ...JSON.parse(r) }); demarrerSoldes(); charge = true; } } catch (e) { /* ignoré */ }
}
function sauver() {
  const limite = C.plus(X.todayStr(), -400);
  Object.keys(B.semaines).forEach((k) => { if (k < limite) delete B.semaines[k]; });
  miroir(X.uid());
  const uid = X.uid();
  if (uid) window.AbbaSync.saveBudget(uid, B).catch((err) => console.error("Sauvegarde du budget :", err));
  X.rerender();
}

/* ---------- Modes des lignes ---------- */
const MODES_DEFAUT = { "Nourriture": "semaine", "Transport": "semaine", "Communication": "semaine", "Loisirs / Personnel": "semaine", "Logement": "date", "Éducation des enfants": "date", "Remboursement de dette": "date", "Santé": "besoin", "Soins aux parents": "besoin", "Autre dépense": "besoin" };
const modeDefaut = (c) => MODES_DEFAUT[c] || "besoin";
function jourDefaut(c) {
  if (c === "Logement") { const p = ((D().settings && D().settings.postes) || []).find((x) => /loyer|logement/i.test(x.nom || "") && parseInt(x.jour, 10) > 0); if (p) return Math.min(31, parseInt(p.jour, 10)); }
  return 1;
}
const modeDe = (c, plan) => (plan && plan.modes && plan.modes[c] && plan.modes[c].mode) || modeDefaut(c);
const jourDe = (c, plan) => (plan && plan.modes && plan.modes[c] && plan.modes[c].jour) || jourDefaut(c);
const modeCle = (c, cle) => modeDe(c, planPour(cle));
const MODES_LIB = () => ({ semaine: t("Chaque semaine", "Every week"), date: t("À une date", "On a date"), besoin: t("Au besoin", "As needed") });

/* ---------- Calculs ---------- */
function depensesVie(du, au) {
  const par = {}; let tot = 0;
  txPerso().forEach((x) => {
    if (x.type !== "depense" || x.date < du || x.date > au || X.livingExclude.includes(x.category)) return;
    par[x.category] = (par[x.category] || 0) + x.amount; tot += x.amount;
  });
  return { tot, par };
}
function revenusRecus(cle) {
  const du = debutPlan(cle), au = finPlan(cle);
  return txPerso().filter((x) => x.type === "revenu" && !X.nonRevenu.includes(x.category) && x.date.slice(0, 7) === cle && x.date >= du && x.date <= au).reduce((s, x) => s + x.amount, 0);
}
function totalCat(cle, cat) { return txPerso().filter((x) => x.type === "depense" && x.date.slice(0, 7) === cle && (Array.isArray(cat) ? cat.includes(x.category) : x.category === cat)).reduce((s, x) => s + x.amount, 0); }
const totalLignes = (plan) => Object.values((plan && plan.lignes) || {}).reduce((s, v) => s + v, 0);
/* L2 : un budget de mois peut ne couvrir qu'une période de ce mois (plan.debut / plan.fin, « 2026-12-20 » et « 2026-12-31 ») : début de mois, semaine, période choisie.
   Les jours hors de la période n'ont pas de budget ; le quota par jour se calcule sur le nombre de jours de la période. */
const finDuMois = (cle) => cle + "-" + String(C.joursDuMois(cle)).padStart(2, "0");
export const debutPlan = (cle, p) => { p = p || B.mois[cle]; return p && p.debut && p.debut.slice(0, 7) === cle ? p.debut : cle + "-01"; };
export const finPlan = (cle, p) => { p = p || B.mois[cle]; return p && p.fin && p.fin.slice(0, 7) === cle ? p.fin : finDuMois(cle); };
export const joursPlan = (cle, p) => C.ecartJours(debutPlan(cle, p), finPlan(cle, p)) + 1;
const estPartiel = (cle) => !!B.mois[cle] && joursPlan(cle) < C.joursDuMois(cle);
const libellePlan = (cle, p) => ((p || B.mois[cle]) && joursPlan(cle, p) < C.joursDuMois(cle)) ? jourCourt(debutPlan(cle, p)) + " → " + jourCourt(finPlan(cle, p)) + " " + cle.slice(0, 4) : nomMois(cle);
function planPour(cle) {
  if (B.mois[cle]) return B.mois[cle];
  const avant = Object.keys(B.mois).filter((k) => k < cle && !estPartiel(k)).sort();
  return avant.length ? B.mois[avant[avant.length - 1]] : null;
}
/* Part de chaque ligne « chaque semaine » pour une semaine : calculée jour par jour (un mois fait 4,4 semaines, pas 4). */
function detailSemaine(s0) {
  const par = {};
  for (let i = 0; i < 7; i++) {
    const jr = C.plus(s0, i), mk = C.moisDe(jr), plan = planPour(mk); if (!plan) continue;
    if (B.mois[mk] && (jr < debutPlan(mk) || jr > finPlan(mk))) continue;   // jour hors de la période du budget
    const nj = B.mois[mk] ? joursPlan(mk) : C.joursDuMois(mk);
    lignesVie().forEach((c) => { if (modeDe(c, plan) === "semaine" && plan.lignes[c]) par[c] = (par[c] || 0) + plan.lignes[c] / nj; });
  }
  let tot = 0; Object.keys(par).forEach((c) => { par[c] = arrondi(par[c]); tot += par[c]; });
  return { par, tot };
}
const suggestionSemaine = (s0) => detailSemaine(s0).tot;
/* Les lignes « à une date » qui tombent dans la semaine : montant entier, jour choisi. */
function echeancesSemaine(s0) {
  const fin = C.plus(s0, 6), r = [];
  moisDeLaSemaine(s0).forEach((mk) => {
    const plan = planPour(mk); if (!plan) return;
    lignesVie().forEach((c) => {
      if (modeDe(c, plan) !== "date" || !plan.lignes[c]) return;
      const j = Math.min(jourDe(c, plan), C.joursDuMois(mk)), date = mk + "-" + String(j).padStart(2, "0");
      if (date >= s0 && date <= fin) r.push({ cat: c, montant: plan.lignes[c], date, paye: totalCat(mk, c) });
    });
  });
  return r.sort((a, b) => a.date.localeCompare(b.date));
}
/* Une ligne « à une date » : le nom, puis la date sur la ligne dessous ; si une partie est déjà payée, le reste s'affiche en gros. */
function ligneEcheance(x) {
  const fait = x.paye >= x.montant, partiel = !fait && x.paye > 0;
  const lienPlan = x.cat === "Remboursement de dette" && !fait;
  const quand = fait ? t("payé ✓", "paid ✓") : t("avant le ", "by ") + jourCourt(x.date) + (lienPlan ? t(" · voir mon plan →", " · see my plan →") : "");
  const droite = partiel ? `<span class="num bud-reste-gros">${t("reste ", "left ")}${X.fmtNum(x.montant - x.paye)}<small>${X.fmtNum(x.paye)} ${t("payés sur", "paid of")} ${X.fmtNum(x.montant)}</small></span>` : `<span class="num">${X.fmtNum(x.montant)}</span>`;
  return `<div class="ledger-row bud-ech-ligne${lienPlan ? " bud-ech-lien" : ""}"${lienPlan ? ` data-bud-dettes="1" role="button" tabindex="0"` : ""}><span class="bud-ech-nom">${esc(catNom(x.cat))}<small>${quand}</small></span>${droite}</div>`;
}
/* Dépenses du quotidien seulement (lignes « chaque semaine ») : c'est ce que regarde le voyant. */
function depensesQuot(du, au) {
  const par = {}; let tot = 0;
  txPerso().forEach((x) => {
    if (x.type !== "depense" || x.date < du || x.date > au || X.livingExclude.includes(x.category)) return;
    if (modeCle(x.category, x.date.slice(0, 7)) !== "semaine") return;
    par[x.category] = (par[x.category] || 0) + x.amount; tot += x.amount;
  });
  return { tot, par };
}
/* Lignes « à une date » et « au besoin » : n'alertent que si le total du mois dépasse le prévu. */
function alertes(cle) {
  const plan = planPour(cle); if (!plan) return [];
  const dep = depensesVie(debutPlan(cle), finPlan(cle)), r = [];
  lignesVie().forEach((c) => { if (modeDe(c, plan) === "semaine") return; const prevu = plan.lignes[c] || 0, reel = dep.par[c] || 0; if (reel > prevu) r.push({ cat: c, plus: reel - prevu }); });
  return r;
}
function reportDe(s0) {
  const pr = C.plus(s0, -7), w = B.semaines[pr];
  if (!w || !w.v) return null;   // semaine de l'ancien calcul : on ne reporte rien, ses chiffres mélangeaient loyer et quotidien
  return Math.round((w.plafond || 0) + (w.report || 0) - depensesQuot(pr, C.plus(pr, 6)).tot);
}
/* La semaine en cours, enregistrée avec l'ancien calcul, est recalculée une seule fois. */
function migrerSemaineCourante(uid) {
  const s0 = C.debutSemaine(X.todayStr(), B.weekStart), w = B.semaines[s0];
  if (!w || w.v || !planPour(C.moisDe(s0))) return;
  const d = detailSemaine(s0);
  B.semaines[s0] = { plafond: d.tot, report: 0, lignes: d.par, v: 2, creeLe: w.creeLe || X.todayStr() };
  miroir(uid);
  if (uid) window.AbbaSync.saveBudget(uid, B).catch((err) => console.error("Sauvegarde du budget :", err));
}
function etatSemaine() {
  const auj = X.todayStr(), s0 = C.debutSemaine(auj, B.weekStart), fin = C.plus(s0, 6), w = B.semaines[s0];
  if (!w) return { prepare: false, s0, fin };
  const budget = (w.plafond || 0) + (w.report || 0);
  const depense = depensesQuot(s0, fin).tot, avant = depensesQuot(s0, C.plus(auj, -1)).tot;
  const restants = Math.max(1, C.ecartJours(auj, fin) + 1), ecoules = 8 - restants;
  const objectifJour = Math.max(0, budget - avant) / restants, aujourdhui = depensesQuot(auj, auj).tot;
  const attendu = budget * ecoules / 7;
  const statut = budget <= 0 || depense > budget ? "rouge" : depense > attendu ? "orange" : "vert";
  return { prepare: true, s0, fin, w, budget, depense, reste: budget - depense, restants, objectifJour, aujourdhui, statut, ecoules };
}
function voyantReste(e, col) {   // L3 : « Je peux encore dépenser X cette semaine » (ce n'est pas l'argent en poche)
  const ok = e.reste >= 0;
  return `<div class="bud-voyant bud-reste"><span class="bud-dot" style="background:${col};"></span><div class="bud-reste-txt"><span class="bud-reste-lib">${ok ? t("Je peux encore dépenser", "I can still spend") : t("J'ai dépassé mon budget de", "I'm over my budget by")}</span><span class="bud-reste-ligne"><b class="bud-reste-val${ok ? "" : " ko"}">${money(Math.abs(e.reste))}</b><span class="bud-reste-fin">${t("cette semaine", "this week")}</span></span></div></div><p class="settings-hint bud-reste-note">${t("D'après ton budget, pas l'argent dans ta poche.", "According to your budget, not the money in your pocket.")}</p>`;
}
export function supprimerBudget(cle) {   // L1 : efface le budget du mois et ceux des semaines de ce mois ; les mouvements ne sont pas touchés
  if (!B.mois[cle]) return false;
  if (!confirm(t("Supprimer le budget de " + nomMois(cle) + " ? Tes mouvements ne sont pas touchés : seuls le budget du mois et ceux de ses semaines sont effacés.", "Delete the budget of " + nomMois(cle) + "? Your entries are not touched: only the month budget and its weeks are erased."))) return false;
  const du = cle + "-01", au = cle + "-" + String(C.joursDuMois(cle)).padStart(2, "0"), debut = C.plus(du, -6);
  delete B.mois[cle];
  Object.keys(B.semaines).forEach((k) => { if (k >= debut && k <= au) delete B.semaines[k]; });
  // M1 : un ancien budget sert encore de modèle au mois tant qu'il existe (planPour) : on propose de le supprimer aussi
  for (;;) {
    const ancien = Object.keys(B.mois).filter((k) => k < cle && !estPartiel(k)).sort().pop();
    if (!ancien || !confirm(t("Un budget plus ancien (" + nomMois(ancien) + ") continue de s'appliquer à ce mois tant qu'il existe. Le supprimer aussi ?", "An older budget (" + nomMois(ancien) + ") keeps applying to this month while it exists. Delete it too?"))) break;
    delete B.mois[ancien];
    const d0 = ancien + "-01", f0 = finDuMois(ancien); Object.keys(B.semaines).forEach((k) => { if (k >= C.plus(d0, -6) && k <= f0) delete B.semaines[k]; });
  }
  const cou = coussinProjet(); if (cou) cou.cibleMois = "";   // le coussin recalcule « un mois de dépenses » au lieu de garder l'ancien chiffre
  sauver(); X.rerender();
  return true;
}
const COULEUR = { vert: "var(--sage)", orange: "var(--gold)", rouge: "var(--brick)" };
function phraseStatut(e) {
  if (e.statut === "rouge") return e.budget <= 0 ? t("Le budget de la semaine est épuisé : mets-toi en mode strict.", "This week's budget is used up: stay strict.") : t("Tu as dépassé ton budget de la semaine. Ressaisis-toi : chaque dépense compte maintenant.", "You are over this week's budget. Pull back: every expense counts now.");
  if (e.statut === "orange") return t("Tu dépenses un peu plus vite que prévu. Ralentis un peu pour finir la semaine sereinement.", "You are spending a bit faster than planned. Slow down to finish the week calmly.");
  return t("Tu es dans ton budget. Continue comme ça.", "You are within budget. Keep going.");
}

/* ---------- Fenêtre ---------- */
function ouvrir(html) {
  let o = document.getElementById("budOverlay");
  if (!o) { o = document.createElement("div"); o.id = "budOverlay"; document.body.appendChild(o); }
  o.className = "modal-overlay open";
  o.innerHTML = `<div class="modal bud-modal" role="dialog" aria-modal="true">${html}</div>`;
  o.querySelectorAll("[data-bud-x]").forEach((b) => b.addEventListener("click", fermer));
  return o.firstChild;
}
function fermer() { const o = document.getElementById("budOverlay"); if (o) o.remove(); }
const entete = (titre) => `<div class="modal-head"><h2>${titre}</h2><button type="button" class="modal-close" data-bud-x aria-label="${t("Fermer", "Close")}">×</button></div>`;
async function charger(cles) { try { await X.ensureMonthsLoaded(cles); } catch (e) { /* ignoré */ } }

function ouvrirType(type, cle) {
  const auj = X.todayStr();
  if (type === "mois") ouvrirMois(/^\d{4}-\d\d$/.test(cle) ? cle : C.moisDe(auj));
  else ouvrirSemaine(/^\d{4}-\d\d-\d\d$/.test(cle) ? cle : C.debutSemaine(auj, B.weekStart));
}
// Arrivée depuis l'écran d'invitation de l'accueil (…/abba-life/?budget=mois&cle=2027-01)
let lienFait = false;
function lienProfond() {
  if (lienFait) return;
  let p; try { p = new URLSearchParams(location.search); } catch (e) { return; }
  const type = p.get("budget"); if (type !== "mois" && type !== "semaine") { lienFait = true; return; }
  lienFait = true;
  const cle = p.get("cle") || "";
  try { history.replaceState(null, "", location.pathname + location.hash); } catch (e) { /* ignoré */ }
  let essais = 0;
  const tenter = () => { if (X.pret() || ++essais > 20) { X.goToTab("finance"); ouvrirType(type, cle); } else setTimeout(tenter, 300); };
  tenter();
}

/* ============================================================
   ÉTAPE : bilan du mois qui finit (3 questions)
   ============================================================ */
function ligneBilan(nom, prevu, reel) {
  const depasse = prevu > 0 && reel > prevu;
  return `<tr><td>${esc(nom)}</td><td class="right">${prevu ? X.fmtNum(prevu) : "–"}</td><td class="right" style="${depasse ? "color:var(--brick);font-weight:700;" : ""}">${X.fmtNum(reel)}</td></tr>`;
}
function tableauBilan(cle) {
  const plan = B.mois[cle], du = debutPlan(cle), au = finPlan(cle), dep = depensesVie(du, au);
  const cats = lignesVie().filter((c) => (plan && plan.lignes[c]) || dep.par[c]);
  const recu = revenusRecus(cle);
  let h = `<table class="bud-tab"><thead><tr><th>${t("Poste", "Item")}</th><th class="right">${t("Prévu", "Planned")}</th><th class="right">${t("Réel", "Actual")}</th></tr></thead><tbody>`;
  cats.forEach((c) => { h += ligneBilan(catNom(c), plan ? (plan.lignes[c] || 0) : 0, dep.par[c] || 0); });
  h += `<tr class="total"><td>${t("Vie courante", "Living costs")}</td><td class="right">${plan ? X.fmtNum(totalLignes(plan)) : "–"}</td><td class="right">${X.fmtNum(dep.tot)}</td></tr></tbody></table>`;
  h += `<p class="settings-hint">${t("Revenus reçus", "Income received")} : ${money(recu)}${plan && plan.revenu ? " · " + t("attendus", "expected") + " : " + money(plan.revenu) : ""}</p>`;
  return h;
}
function aActivite(cle) { return !!B.mois[cle] || txPerso().some((x) => x.date.slice(0, 7) === cle); }

async function etapeBilan(cle, suite) {
  await charger([cle]);
  const aInv = vivesActs().filter((a) => suit(a.id) && articlesDe([a.id]).length);
  const b = B.bilans[cle] || {};
  const q = (id, fr, en, v) => `<label class="field"><span>${t(fr, en)}</span><textarea id="${id}" class="text-input" rows="2" maxlength="400">${esc(v || "")}</textarea></label>`;
  const m = ouvrir(`${entete(t("Regard sur ", "Looking back at ") + esc(nomMois(cle)))}
    <p class="settings-hint">${t("Trois questions, une minute. C'est ici qu'on apprend vraiment à gérer son argent.", "Three questions, one minute. This is where you really learn to manage money.")}</p>
    ${tableauBilan(cle)}
    ${(() => { const cs = (B.corrections || []).filter((c) => String(c.date).slice(0, 7) === cle); return cs.length ? `<p class="eyebrow">${t("Mes corrections de ce mois", "My corrections this month")}</p>${cs.map((c) => `<div class="ledger-row"><span>${esc(RAISONS()[c.raison] || "")}${c.lecon ? `<small style="display:block;"><b>${t("Je retiens : ", "I take: ")}</b>${esc(c.lecon)}</small>` : ""}</span><span class="num">${c.ecart > 0 ? "+" : c.ecart < 0 ? "−" : ""}${X.fmtNum(Math.abs(c.ecart || 0))}</span></div>`).join("")}` : ""; })()}
    ${aInv.length ? `<p class="eyebrow">${t("Inventaire du mois (facultatif)", "Monthly stock count (optional)")}</p><p class="settings-hint">${t("Compte ce qu'il y a vraiment en rayon.", "Count what is really on the shelves.")}</p>${aInv.map((a) => inventorie(a.id, cle) ? `<p class="settings-hint">✓ ${esc(a.nom)} : ${t("inventaire fait", "count done")}</p>` : `<button type="button" class="btn-secondary full" data-bilan-inv="${esc(a.id)}">${t("Faire l'inventaire · ", "Count · ")}${esc(a.nom)}</button>`).join("")}` : ""}
    ${q("budQ1", "Qu'est-ce qui a bien marché ?", "What worked well?", b.bien)}
    ${q("budQ2", "Où est-ce que ça a dérapé ?", "Where did it go off track?", b.derapage)}
    ${q("budQ3", "Qu'est-ce que je change le mois prochain ?", "What will I change next month?", b.corriger)}
    <div class="bud-actions"><button class="btn-primary" id="budBilanOk">${suite ? t("Continuer", "Continue") : t("Enregistrer", "Save")}</button>${suite ? `<button class="btn-secondary" id="budBilanSkip">${t("Passer", "Skip")}</button>` : ""}</div>`);
  const enregistrer = () => {
    const v = (id) => m.querySelector("#" + id).value.trim();
    const x = { bien: v("budQ1"), derapage: v("budQ2"), corriger: v("budQ3") };
    if (x.bien || x.derapage || x.corriger) B.bilans[cle] = x; else delete B.bilans[cle];
    sauver();
  };
  m.querySelectorAll("[data-bilan-inv]").forEach((b) => b.addEventListener("click", () => { enregistrer(); ouvrirInventaire(b.dataset.bilanInv, cle, () => etapeBilan(cle, suite)); }));
  m.querySelector("#budBilanOk").addEventListener("click", () => { enregistrer(); if (suite) suite(); else fermer(); });
  const skip = m.querySelector("#budBilanSkip"); if (skip) skip.addEventListener("click", suite);
}

/* ============================================================
   FENÊTRE : budget du mois
   ============================================================ */
/* Revenu prudent (étape H) : le plus bas des revenus reçus parmi les mois entiers précédents (6 au plus, ceux où quelque chose a été reçu).
   parMois : montants reçus, un par mois. Il en faut au moins 3 ; sinon null. Pure. */
export function revenuPrudent(parMois) {
  const l = (parMois || []).filter((v) => v > 0).slice(0, 6);
  return l.length >= 3 ? { montant: Math.round(Math.min(...l)), nb: l.length, haut: Math.round(Math.max(...l)) } : null;
}
const moisAvant = (cle, n) => { const r = []; let c = cle; for (let i = 0; i < n; i++) { c = C.moisPrecedent(c); r.push(c); } return r; };
/* L2 : « Pour quelle durée est ce budget ? » — un mois entier, une semaine (7 jours) ou une période choisie ; une période reste dans UN mois (budget d'un mois avec début et fin). */
function ouvrirChoixBudget(cleDef) {
  const auj = X.todayStr(), cleAuj = C.moisDe(auj), cle0 = /^\d{4}-\d\d$/.test(cleDef || "") ? cleDef : cleAuj;
  const m = ouvrir(`${entete(t("Mon budget", "My budget"))}
    <p class="settings-hint">${t("Pour quelle durée veux-tu faire ce budget ?", "For how long is this budget?")}</p>
    <div class="bud-choix"><button type="button" class="btn-secondary" data-ch="mois">📅 ${t("Un mois entier", "A whole month")}</button><button type="button" class="btn-secondary" data-ch="semaine">🗓️ ${t("Une semaine (7 jours)", "One week (7 days)")}</button><button type="button" class="btn-secondary" data-ch="periode">✏️ ${t("Une période que je choisis", "A period I choose")}</button></div>
    <div id="chZone"></div><p class="bud-err" id="budErr"></p>
    <div class="bud-actions"><button class="btn-secondary" data-bud-x>${t("Annuler", "Cancel")}</button></div>`);
  m.classList.add("ret-fen");
  const zone = m.querySelector("#chZone"), err = m.querySelector("#budErr");
  const aller = (cle, debut, fin) => {
    if (debut && B.mois[cle] && !confirm(t("Tu as déjà un budget pour " + nomMois(cle) + ". Le remplacer par cette période ?", "You already have a budget for " + nomMois(cle) + ". Replace it with this period?"))) return;
    fermer(); ouvrirMois(cle, debut ? { debut, fin, sansBilan: true } : {});
  };
  const finSemaine = (d) => (C.moisDe(C.plus(d, 6)) === C.moisDe(d) ? C.plus(d, 6) : finDuMois(C.moisDe(d)));
  m.querySelectorAll("[data-ch]").forEach((b) => b.addEventListener("click", () => {
    err.textContent = ""; const k = b.dataset.ch;
    m.querySelectorAll("[data-ch]").forEach((x) => x.classList.toggle("on", x === b));
    if (k === "mois") {
      zone.innerHTML = `<label class="field"><span>${t("Quel mois ?", "Which month?")}</span><input class="text-input" id="chMois" type="month" value="${esc(cle0)}"></label><button type="button" class="btn-primary" id="chGo">${t("Continuer", "Continue")}</button>`;
      zone.querySelector("#chGo").addEventListener("click", () => { const v = zone.querySelector("#chMois").value; if (!/^\d{4}-\d\d$/.test(v)) { err.textContent = t("Choisis le mois.", "Choose the month."); return; } aller(v); });
    } else if (k === "semaine") {
      const dates = [[auj, t("À partir d'aujourd'hui", "From today")], [C.plus(auj, 1), t("À partir de demain", "From tomorrow")], [C.plus(C.debutSemaine(auj, B.weekStart), 7), t("Au début de la semaine prochaine", "At the start of next week")]];
      zone.innerHTML = dates.map(([d, lib], i) => `<label class="bud-check"><input type="radio" name="chSem" value="${d}"${i === 0 ? " checked" : ""}> ${lib} · <b>${jourCourt(d)} → ${jourCourt(finSemaine(d))}</b>${finSemaine(d) !== C.plus(d, 6) ? " " + t("(fin du mois ; tu feras le mois suivant ensuite)", "(end of month; you will do the next month afterwards)") : ""}</label>`).join("") + `<button type="button" class="btn-primary" id="chGo" style="margin-top:8px;">${t("Continuer", "Continue")}</button>`;
      zone.querySelector("#chGo").addEventListener("click", () => { const d = zone.querySelector("[name=chSem]:checked").value; aller(C.moisDe(d), d, finSemaine(d)); });
    } else {
      zone.innerHTML = `<label class="field"><span>${t("Du", "From")}</span><input class="text-input" id="chDeb" type="date" value="${esc(auj)}"></label><label class="field"><span>${t("Au", "To")}</span><input class="text-input" id="chFin" type="date" value="${esc(finDuMois(cleAuj))}"></label><button type="button" class="btn-primary" id="chGo">${t("Continuer", "Continue")}</button>`;
      zone.querySelector("#chGo").addEventListener("click", () => {
        const d = zone.querySelector("#chDeb").value, f = zone.querySelector("#chFin").value, re = /^\d{4}-\d\d-\d\d$/;
        if (!re.test(d) || !re.test(f)) { err.textContent = t("Choisis le début et la fin.", "Choose the start and the end."); return; }
        if (f < d) { err.textContent = t("La fin doit venir après le début.", "The end must come after the start."); return; }
        if (C.moisDe(d) !== C.moisDe(f)) { err.textContent = t("Une période reste dans un même mois. Fais d'abord le budget jusqu'au " + jourCourt(finDuMois(C.moisDe(d))) + ", puis un budget pour le mois suivant.", "A period stays within one month. First budget until " + jourCourt(finDuMois(C.moisDe(d))) + ", then a budget for the next month."); return; }
        aller(C.moisDe(d), d, f);
      });
    }
  }));
}
export async function ouvrirMois(cle, opts) {
  opts = opts || {};
  const prev = C.moisPrecedent(cle);
  await charger([cle, ...moisAvant(cle, 6)]);
  if (!opts.sansBilan && !opts.debut && aActivite(prev)) { etapeBilan(prev, () => etapePlan(cle)); return; }
  etapePlan(cle, opts.debut ? { debut: opts.debut, fin: opts.fin } : null);
}
function mensualiteProjets(cle) {
  return B.projets.reduce((s, p) => {
    if (p.type === "coussin") return s;
    const reste = Math.max(0, (p.cible || 0) - (p.deja || 0));
    if (!reste) return s;
    const [y, m] = cle.split("-").map(Number), [y2, m2] = (p.date || cle).slice(0, 7).split("-").map(Number);
    const n = Math.max(1, (y2 - y) * 12 + (m2 - m) + 1);
    return s + reste / n;
  }, 0);
}
function etapePlan(cle, per) {
  const prevKey = C.moisPrecedent(cle), plan = B.mois[cle], planPrev = (B.mois[prevKey] && !estPartiel(prevKey)) ? B.mois[prevKey] : planPour(cle);
  const perio = per || (plan && plan.debut ? { debut: plan.debut, fin: plan.fin } : null), lib = perio ? libellePlan(cle, perio) : nomMois(cle);
  const s = D().settings;
  const dernier = depensesVie(prevKey + "-01", prevKey + "-" + String(C.joursDuMois(prevKey)).padStart(2, "0")).par;
  const neuf = !plan || (!!per && (plan.debut !== per.debut || plan.fin !== per.fin));
  const du = perio ? perio.debut : cle + "-01", au = perio ? perio.fin : finDuMois(cle), partiel = du !== cle + "-01" || au !== finDuMois(cle);
  const part = (c, v) => partPeriode(v, modeDe(c, planPour(cle)), jourDe(c, planPour(cle)), du, au, C.joursDuMois(cle));
  const minParCat = {};
  Object.entries(CAT_MIN).forEach(([k, c]) => { const v = Number(B.reperes && B.reperes.min && B.reperes.min[k]) || 0; if (v) minParCat[c] = v; });
  const aMin = Object.keys(minParCat).length > 0, detteMois = preRemplirDette(cle);
  const minPeriode = Object.entries(minParCat).reduce((a, [c, v]) => a + part(c, v), 0);
  const dettePeriode = detteMois ? part("Remboursement de dette", detteMois.montant) : 0;
  const besoin = revenuNecessaire(minPeriode, dettePeriode, s.living);
  const revenuInit = !neuf ? plan.revenu : partiel ? "" : plan ? plan.revenu : (planPrev ? planPrev.revenu : (revenusRecus(prevKey) || ""));
  const dettes = (D().dettes || []).filter((d) => X.detteOuverte(d) && X.sensDe(d) === "dois").reduce((a, d) => a + d.montantRestant, 0);
  const postes = (s.postes || []).map((p) => `${esc(p.nom)} (${p.type === "fixe" ? money(p.valeur) : p.valeur + " %"})`).join(", ");
  const cats = lignesVie();
  const ancien = (c) => (planPrev && planPrev.lignes[c]) || (dernier[c] ? arrondi(dernier[c]) : 0);
  const valeur = (c) => {
    if (!neuf) return plan.lignes[c] || "";
    if (c === "Remboursement de dette" && detteMois) return part(c, detteMois.montant) || "";
    if (aMin && minParCat[c]) return part(c, minParCat[c]) || "";
    return partiel ? "" : ancien(c) || "";
  };
  const indice = (c) => {
    if (!neuf) return "";
    if (c === "Remboursement de dette" && detteMois) return detteMois.indice;
    const avant = ancien(c) ? t("le mois dernier : ", "last month: ") + X.fmtNum(ancien(c)) : "";
    if (aMin && minParCat[c]) return (part(c, minParCat[c]) ? t("d'après ton minimum", "from your minimum") : t("à payer hors de cette période", "due outside this period")) + (avant ? " · " + avant : "");
    return avant;
  };
  const prud = revenuPrudent(moisAvant(cle, 6).map(revenusRecus));
  let attendu = revenuInit, baseRev = plan && plan.base === "prudent" ? "prudent" : "attendu";
  if (plan && plan.attendu) attendu = plan.attendu;
  const blocPrudent = prud ? `<div class="bud-prudent" id="budPrudent">
      <p class="settings-hint">${t("Revenu prudent", "Cautious income")} : <b>${money(prud.montant)}</b> — ${t("le plus bas de tes " + prud.nb + " derniers mois reçus (le plus haut : " + money(prud.haut) + "). Quand les revenus varient, partir du plus bas évite les mauvaises surprises : ce qui arrive en plus est une bonne nouvelle.", "the lowest of your last " + prud.nb + " months received (the highest: " + money(prud.haut) + "). When income varies, starting from the lowest avoids bad surprises: anything extra is good news.")}</p>
      <label class="bud-check"><input type="radio" name="budBase" value="attendu"${baseRev === "attendu" ? " checked" : ""}> ${t("Je pars de ce que j'attends", "I start from what I expect")}</label>
      <label class="bud-check"><input type="radio" name="budBase" value="prudent"${baseRev === "prudent" ? " checked" : ""}> ${t("Je pars de mon revenu prudent", "I start from my cautious income")}</label>
    </div>` : `<p class="settings-hint">${t("Quand tu auras noté tes revenus pendant 3 mois, l'application te proposera un revenu prudent pour bâtir ton budget.", "Once you have recorded your income for 3 months, the app will offer a cautious income to build your budget on.")}</p>`;
  const m = ouvrir(`${entete(perio ? t("Budget du ", "Budget ") + esc(lib) : t("Budget de ", "Budget for ") + esc(nomMois(cle)))}
    <p class="settings-hint">${t("Écris ce que tu comptes recevoir, et ce que tu prévois pour chaque besoin. Pour chaque besoin, dis quand il se paie : chaque semaine, à une date, ou au besoin. L'application en fera ton budget de chaque semaine.", "Write what you expect to receive and what you plan for each need. For each need, say when it is paid: every week, on a date, or as needed. The app will turn it into your weekly budget.")}</p>
    <label class="field"><span>${perio ? t("Revenu que j'attends sur cette période", "Income I expect in this period") : t("Revenu que j'attends ce mois-ci", "Income I expect this month")} (${esc(cur())})</span><input id="budRev" class="text-input" type="number" inputmode="numeric" min="0" value="${esc(revenuInit)}" placeholder="${t("Ex. 150000", "E.g. 150000")}"></label>
    ${aMin ? `<div class="plan-bande" id="budMin"></div>` : `<p class="settings-hint">${t("Écris ton minimum pour vivre : les lignes se rempliront toutes seules.", "Write your minimum to live: the lines will fill themselves in.")}</p><button type="button" class="link-btn" id="budEcrireMin">${t("Écrire mon minimum", "Write my minimum")}</button>`}
    ${blocPrudent}
    <div class="bud-envel" id="budEnvel"></div>
    <p class="eyebrow" style="margin-top:12px;">${t("Ma vie courante, besoin par besoin", "My living costs, need by need")}</p>
    ${postes ? `<p class="settings-hint">${t("N'oublie pas tes postes fixes", "Don't forget your fixed items")} : ${postes}.</p>` : ""}
    <div class="bud-lignes">${cats.map((c, i) => `<div class="bud-lg"><label class="bud-ligne"><span>${esc(catNom(c))}${c === "Remboursement de dette" && dettes ? `<small>${t("Je dois", "I owe")} ${money(dettes)}</small>` : ""}${indice(c) ? `<small>${indice(c)}</small>` : ""}</span><input class="text-input" type="number" inputmode="numeric" min="0" data-ligne="${i}" value="${esc(valeur(c))}" placeholder="0"></label>
      <div class="bud-mode"><select class="text-input" data-mode="${i}" aria-label="${t("Quand", "When")}">${Object.entries(MODES_LIB()).map(([k, v]) => `<option value="${k}"${modeDe(c, planPour(cle)) === k ? " selected" : ""}>${v}</option>`).join("")}</select><select class="text-input" data-jour="${i}" aria-label="${t("Jour du mois", "Day of month")}"${modeDe(c, planPour(cle)) === "date" ? "" : " hidden"}>${Array.from({ length: 31 }, (_, k) => `<option value="${k + 1}"${jourDe(c, planPour(cle)) === k + 1 ? " selected" : ""}>${t("le ", "on the ")}${k + 1}</option>`).join("")}</select></div></div>`).join("")}</div>
    <p class="bud-reste" id="budReste"></p>
    ${disponible() > 0 ? `<label class="bud-check"><input type="checkbox" id="budAvoir"> ${t("Compter aussi l'argent que j'ai déjà", "Also count the money I already have")} (${money(disponible())})</label>` : ""}
    <div id="budAjust"></div>
    ${B.projets.length ? `<p class="settings-hint" id="budProjetsHint"></p>` : ""}
    <div class="bud-actions"><button class="btn-primary" id="budValider">${t("Valider mon budget", "Save my budget")}</button><button class="btn-secondary" data-bud-x>${t("Plus tard", "Later")}</button></div>
    <p class="auth-error" id="budErr"></p>`);
  const rev = m.querySelector("#budRev"), champs = [...m.querySelectorAll("[data-ligne]")];
  const avoir = () => { const c = m.querySelector("#budAvoir"); return c && c.checked ? disponible() : 0; };
  let avantAjust = null;
  const champDette = champs[cats.indexOf("Remboursement de dette")];
  const conseils = () => {
    const r = num(rev.value), z = m.querySelector("#budAjust"), dispo = Math.round(r * s.living / 100) + avoir();
    const ecart = dispo - champs.reduce((a, c) => a + num(c.value), 0);
    const annuler = avantAjust ? `<button type="button" class="link-btn" data-aj="annuler">${t("Remettre mes montants d'avant", "Put my previous amounts back")}</button>` : "";
    if (!r) { z.innerHTML = annuler; return; }
    if (ecart < 0) { z.innerHTML = `<div class="plan-bande plan-attention"><p>${t("Je peux ajuster les lignes à ton argent : d'abord nourriture, logement, santé et transport, puis la dette et la communication à parts égales, puis le reste.", "I can fit the lines to your money: food, housing, health and transport first, then debt and communication in equal shares, then the rest.")}</p></div><button type="button" class="btn-secondary" data-aj="ajuster">${t("Ajuster mon budget", "Adjust my budget")}</button> ${annuler}`; return; }
    const coupes = avantAjust ? champs.map((c, i) => [cats[i], num(avantAjust[i]) - num(c.value)]).filter((x) => x[1] > 0) : [];
    const detteCoupee = coupes.some((x) => x[0] === "Remboursement de dette");
    z.innerHTML = (coupes.length ? `<p class="settings-hint">${t("J'ai réduit : ", "I reduced: ")}${coupes.map(([c, v]) => esc(catNom(c)) + " −" + X.fmtNum(Math.round(v))).join(", ")}.</p>` : "")
      + (detteCoupee ? `<div class="plan-bande plan-attention"><p>${t("Ta dette n'est pas payée comme prévu. Parle à ton créancier avant la date.", "Your debt is not paid as planned. Talk to your lender before the due date.")}</p></div>` : "")
      + (ecart > 0 && !coupes.length ? `<p class="settings-hint">${t("Il reste ", "There is ")}${money(ecart)}${t(" : pense d'abord à ton coussin de sécurité ou à ta dette, ensuite au confort.", " left: think of your safety cushion or your debt first, then comfort.")}</p>${detteMois && champDette ? `<button type="button" class="link-btn" data-aj="dette">${t("Ajouter à la dette", "Add to debt payment")}</button>` : ""}` : "")
      + annuler;
  };
  const maj = () => {
    const r = num(rev.value), p = (v) => Math.round(r * v / 100);
    m.querySelector("#budEnvel").innerHTML = r ? `<div class="bud-env"><span>${t("Dîme", "Tithe")} ${s.tithe} %</span><b>${money(p(s.tithe))}</b></div>${s.offerings > 0 ? `<div class="bud-env"><span>${t("Offrandes", "Offerings")} ${s.offerings} %</span><b>${money(p(s.offerings))}</b></div>` : ""}<div class="bud-env"><span>${t("Épargne", "Savings")} ${s.savings} %</span><b>${money(p(s.savings))}</b></div><div class="bud-env"><span>${t("Générosité", "Generosity")} ${s.generosity} %</span><b>${money(p(s.generosity))}</b></div><div class="bud-env"><span>${t("Vie courante", "Living costs")} ${s.living} %</span><b>${money(p(s.living))}</b></div>` : "";
    const somme = champs.reduce((a, c) => a + num(c.value), 0), vie = p(s.living) + avoir(), ecart = vie - somme, el = m.querySelector("#budReste");
    if (!r) el.textContent = "";
    else if (ecart >= 0) { el.style.color = "var(--sage)"; el.textContent = t("Il te reste à répartir : ", "Left to allocate: ") + money(ecart); }
    else { el.style.color = "var(--brick)"; el.textContent = t("Tu prévois ", "You plan ") + money(-ecart) + t(" de trop par rapport à ta part de vie courante.", " more than your living-costs share."); }
    const bm = m.querySelector("#budMin");
    if (bm) {
      const couvre = Math.round(r * s.living / 100) + avoir() >= minPeriode + dettePeriode;
      bm.className = "plan-bande" + (r && !couvre ? " plan-attention" : "");
      bm.innerHTML = `<p>${perio ? t("Ton minimum pour cette période : ", "Your minimum for this period: ") : t("Ton minimum pour ce mois : ", "Your minimum for this month: ")}<b>${money(minPeriode + dettePeriode)}</b>${dettePeriode ? t(" (dette comprise)", " (debt included)") : ""}. ${t("Il te faut recevoir au moins ", "You need to receive at least ")}<b>${money(besoin)}</b>.</p>${r ? `<p>${couvre ? t("✓ Ton argent le couvre.", "✓ Your money covers it.") : t("Il te manque ", "You are short ") + "<b>" + money(besoin - r - Math.round(avoir() * 100 / s.living)) + "</b>" + t(" de revenu. Réduis des lignes ou cherche à faire rentrer plus.", " of income. Cut some lines or look for more income.")}</p>` : ""}`;
    }
    conseils();
    const ph = m.querySelector("#budProjetsHint");
    if (ph) ph.textContent = t("Tes projets d'épargne demandent environ ", "Your savings projects need about ") + money(Math.round(mensualiteProjets(cle))) + t(" ce mois-ci (épargne prévue : ", " this month (planned savings: ") + money(p(s.savings)) + ").";
  };
  m.addEventListener("change", (e) => { const i = e.target.dataset && e.target.dataset.mode; if (i == null) return; const j = m.querySelector(`[data-jour="${i}"]`); if (j) j.hidden = e.target.value !== "date"; });
  m.addEventListener("input", (e) => {
    if (e.target === rev && prud) {   // la personne écrit son propre chiffre : c'est son revenu attendu
      baseRev = "attendu"; attendu = rev.value;
      const r0 = m.querySelector('input[name="budBase"][value="attendu"]'); if (r0) r0.checked = true;
    }
    maj();
  });
  m.addEventListener("change", (e) => {
    if (!e.target.name || e.target.name !== "budBase") return;
    if (e.target.value === "prudent") { if (baseRev !== "prudent") attendu = rev.value; baseRev = "prudent"; rev.value = prud.montant; }
    else { baseRev = "attendu"; rev.value = attendu; }
    maj();
  });
  maj();
  m.addEventListener("click", (e) => {
    const a = e.target.dataset && e.target.dataset.aj; if (!a) return;
    const dispo = Math.round(num(rev.value) * s.living / 100) + avoir();
    if (a === "ajuster") {
      avantAjust = avantAjust || champs.map((c) => c.value);
      const res = ajuster(Object.fromEntries(champs.map((c, i) => [cats[i], num(c.value)])), dispo);
      champs.forEach((c, i) => { c.value = res[cats[i]] || ""; });
    } else if (a === "annuler") { champs.forEach((c, i) => { c.value = avantAjust[i]; }); avantAjust = null; }
    else {
      const du_ = dettesDues().reduce((x, d) => x + d.montantRestant, 0), libre = dispo - champs.reduce((x, c) => x + num(c.value), 0);
      champDette.value = Math.round(num(champDette.value) + Math.max(0, Math.min(libre, du_ - num(champDette.value))));
    }
    maj();
  });
  const em = m.querySelector("#budEcrireMin"); if (em) em.addEventListener("click", ouvrirMinimum);
  m.querySelector("#budValider").addEventListener("click", () => {
    const r = num(rev.value); if (!r) { m.querySelector("#budErr").textContent = t("Écris d'abord le revenu que tu attends.", "First write the income you expect."); return; }
    const lignes = {}, modes = {}; champs.forEach((c, i) => { const v = num(c.value); if (!v) return; lignes[cats[i]] = Math.round(v); const md = m.querySelector(`[data-mode="${i}"]`).value; modes[cats[i]] = md === "date" ? { mode: md, jour: Number(m.querySelector(`[data-jour="${i}"]`).value) || 1 } : { mode: md }; });
    B.mois[cle] = { revenu: Math.round(r), lignes, modes, creeLe: (plan && plan.creeLe) || X.todayStr(), ...(perio ? { debut: perio.debut, fin: perio.fin } : {}), ...(prud ? { base: baseRev, attendu: Math.round(num(attendu)) || undefined } : {}) };
    sauver(); etapeFin(cle);
  });
}
function repartitionMois(cle) {
  const plan = B.mois[cle], nj = joursPlan(cle), du = debutPlan(cle), au = finPlan(cle);
  const quotMois = lignesVie().reduce((a, c) => a + (modeDe(c, plan) === "semaine" ? (plan.lignes[c] || 0) : 0), 0);
  const ech = lignesVie().filter((c) => modeDe(c, plan) === "date" && plan.lignes[c]).map((c) => ({ cat: c, montant: plan.lignes[c], date: cle + "-" + String(Math.min(jourDe(c, plan), C.joursDuMois(cle))).padStart(2, "0") }));
  const semaines = [];
  for (let s0 = C.debutSemaine(du, B.weekStart); s0 <= au; s0 = C.plus(s0, 7)) {
    const a = s0 < du ? du : s0, f = C.plus(s0, 6), b = f > au ? au : f;
    const quot = arrondi(quotMois * (C.ecartJours(a, b) + 1) / nj), dates = ech.filter((x) => x.date >= a && x.date <= b);
    semaines.push({ a, b, quot, dates, total: quot + dates.reduce((n, x) => n + x.montant, 0) });
  }
  const besoin = lignesVie().filter((c) => modeDe(c, plan) === "besoin" && plan.lignes[c]).map((c) => ({ cat: c, montant: plan.lignes[c] }));
  return { quotMois, semaines, besoin };
}
function etapeFin(cle) {
  const plan = B.mois[cle], auj = X.todayStr(), r = repartitionMois(cle);
  const parSem = arrondi(r.quotMois * 7 / joursPlan(cle)), parJour = arrondi(r.quotMois / joursPlan(cle));
  const s0 = C.debutSemaine(auj, B.weekStart), semaineDue = cle === C.moisDe(auj) && !B.semaines[s0];
  const lignesSem = r.semaines.map((w) => `<div class="ledger-row"><span>${jourCourt(w.a)} → ${jourCourt(w.b)}</span><span class="num">${X.fmtNum(w.total)}</span></div>${w.dates.length ? `<p class="settings-hint" style="margin:0 0 6px;">${t("dont ", "incl. ")}${w.dates.map((x) => esc(catNom(x.cat).toLowerCase()) + " " + X.fmtNum(x.montant) + t(" le ", " on the ") + C.lire(x.date).getDate()).join(", ")}</p>` : ""}`).join("");
  const m = ouvrir(`${entete(t("Budget enregistré ✓", "Budget saved ✓"))}
    <p>${t("Ton budget de ", "Your budget for ")}<b>${esc(nomMois(cle))}</b>${t(" est prêt.", " is ready.")}</p>
    ${r.quotMois ? `<p>${t("Pour ton quotidien (les besoins « chaque semaine »), cela fait environ ", "For your day-to-day needs (the “every week” items), that comes to about ")}<b>${money(parSem)}</b>${t(" par semaine, soit ", " per week, or ")}<b>${money(parJour)}</b>${t(" par jour.", " per day.")}</p>` : ""}
    <p class="eyebrow" style="margin-top:10px;">${t("Comment c'est réparti", "How it is spread")}</p>
    ${lignesSem}
    ${r.besoin.length ? `<p class="settings-hint">${t("Au besoin, suivi sur le mois entier : ", "As needed, tracked over the whole month: ")}${r.besoin.map((x) => esc(catNom(x.cat)) + " " + X.fmtNum(x.montant)).join(", ")}.</p>` : ""}
    <p class="settings-hint">${t("Une semaine est plus lourde quand un paiement prévu y tombe : ce n'est pas un dépassement.", "A week is heavier when a planned payment falls in it: that is not an overspend.")}</p>
    <div class="bud-actions">${semaineDue ? `<button class="btn-primary" id="budSem">${t("Préparer ma semaine", "Prepare my week")}</button><button class="btn-secondary" data-bud-x>${t("Fermer", "Close")}</button>` : `<button class="btn-primary" data-bud-x>${t("Fermer", "Close")}</button>`}</div>`);
  const b = m.querySelector("#budSem"); if (b) b.addEventListener("click", () => ouvrirSemaine(s0));
}

/* ============================================================
   FENÊTRE : budget de la semaine
   ============================================================ */
export async function ouvrirSemaine(s0) {
  const fin = C.plus(s0, 6), pr = C.plus(s0, -7);
  await charger([...new Set([...moisDeLaSemaine(s0), ...moisDeLaSemaine(pr)])]);
  const w = B.semaines[s0], sugg = suggestionSemaine(s0), reportCalc = reportDe(s0);
  const report = w ? (w.report || 0) : (reportCalc || 0);
  const det = detailSemaine(s0), base = (w && w.v && w.lignes) ? w.lignes : det.par, cats = lignesVie().filter((c) => base[c] != null);
  const valeur = w && w.v ? w.plafond : (sugg || ""), ech = echeancesSemaine(s0);
  const echeances = (D().dettes || []).filter((d) => X.detteOuverte(d) && X.sensDe(d) === "dois" && d.echeance && d.echeance >= s0 && d.echeance <= fin);
  const planOk = !!planPour(C.moisDe(s0));
  const m = ouvrir(`${entete(t("Ma semaine : ", "My week: ") + jourCourt(s0) + " → " + jourCourt(fin))}
    <p class="settings-hint">${planOk ? t("Le montant ci-dessous vient de ton budget du mois. Ajuste-le si cette semaine est différente.", "The amount below comes from your monthly budget. Adjust it if this week is different.") : t("Tu n'as pas encore de budget du mois : écris un montant pour cette semaine, ou prépare d'abord ton budget du mois.", "You have no monthly budget yet: write an amount for this week, or prepare your monthly budget first.")}</p>
    ${reportCalc !== null || w ? `<p class="bud-report" style="color:${report < 0 ? "var(--brick)" : "var(--sage)"};">${report >= 0 ? t("Report de la semaine passée : +", "Carried over from last week: +") : t("Report de la semaine passée : ", "Carried over from last week: ")}${money(report)}${report < 0 ? t(" (tu avais dépassé)", " (you went over)") : t(" (ce qui restait)", " (what was left)")}</p>` : ""}
    ${cats.length ? `<p class="eyebrow">${t("Mon quotidien cette semaine", "My day-to-day this week")} (${esc(cur())})</p><div class="bud-lignes">${cats.map((c, i) => `<label class="bud-ligne"><span>${esc(catNom(c))}</span><input class="text-input" type="number" inputmode="numeric" min="0" data-sl="${i}" value="${esc(base[c])}" placeholder="0"></label>`).join("")}</div><div class="ledger-row total"><span>${t("Total du quotidien", "Day-to-day total")}</span><span class="num" id="budTot"></span></div>`
      : `<label class="field"><span>${t("Mon budget de vie courante pour cette semaine", "My living-costs budget for this week")} (${esc(cur())})</span><input id="budPlaf" class="text-input" type="number" inputmode="numeric" min="0" value="${esc(valeur)}" placeholder="${t("Ex. 35000", "E.g. 35000")}"></label>`}
    <p class="settings-hint" id="budJour"></p>
    ${ech.length ? `<p class="eyebrow">${t("Paiements prévus cette semaine (hors quotidien)", "Planned payments this week (not day-to-day)")}</p>${ech.map(ligneEcheance).join("")}<p class="settings-hint">${t("Pour les changer, modifie ton budget du mois.", "To change them, edit your monthly budget.")}</p>` : ""}
    ${echeances.length ? `<p class="settings-hint">⚠ ${t("Échéances de dettes cette semaine", "Debts due this week")} : ${echeances.map((d) => `${esc(d.nom)} ${money(d.montantRestant)} (${jourCourt(d.echeance)})`).join(", ")}</p>` : ""}
    <label class="field"><span>${t("Ma semaine commence le", "My week starts on")}</span><select id="budWs" class="text-input">${JOURS().map((j, i) => `<option value="${i}"${i === B.weekStart ? " selected" : ""}>${j}</option>`).join("")}</select></label>
    <div class="bud-actions"><button class="btn-primary" id="budSemOk">${t("Valider ma semaine", "Save my week")}</button>${planOk ? "" : `<button class="btn-secondary" id="budVersMois">${t("Préparer mon mois", "Prepare my month")}</button>`}<button class="btn-secondary" data-bud-x>${t("Plus tard", "Later")}</button></div>
    <p class="auth-error" id="budErr"></p>`);
  const plaf = m.querySelector("#budPlaf"), champsSem = [...m.querySelectorAll("[data-sl]")];
  const totalSaisi = () => champsSem.length ? champsSem.reduce((a, c) => a + num(c.value), 0) : num(plaf.value);
  const maj = () => { const tot = totalSaisi(), v = tot + report, el = m.querySelector("#budTot"); if (el) el.textContent = X.fmtNum(Math.round(tot)); m.querySelector("#budJour").textContent = v > 0 ? t("Soit environ ", "That is about ") + money(arrondi(v / 7)) + t(" par jour.", " per day.") : ""; };
  m.addEventListener("input", maj); maj();
  m.querySelector("#budWs").addEventListener("change", (e) => {
    B.weekStart = Number(e.target.value); sauver();
    const auj = X.todayStr(), repere = s0 > auj ? s0 : auj;
    ouvrirSemaine(C.debutSemaine(repere, B.weekStart));
  });
  const vm = m.querySelector("#budVersMois"); if (vm) vm.addEventListener("click", () => ouvrirMois(C.moisDe(s0)));
  m.querySelector("#budSemOk").addEventListener("click", () => {
    const v = totalSaisi(); if (!v) { m.querySelector("#budErr").textContent = t("Écris le montant de ta semaine.", "Write your week's amount."); return; }
    const lignes = {}; champsSem.forEach((c, i) => { const x = num(c.value); if (x) lignes[cats[i]] = Math.round(x); });
    B.semaines[s0] = { plafond: Math.round(v), report, lignes: champsSem.length ? lignes : undefined, v: 2, creeLe: (w && w.creeLe) || X.todayStr() };
    if (!champsSem.length) delete B.semaines[s0].lignes;
    sauver(); fermer();
  });
}

/* ============================================================
   MA SITUATION — « Mon argent disponible » (étape A du chantier Finance, voir CHANTIER-FINANCE.md)
   La personne écrit ce qu'elle a vraiment (espèces, Mobile Money, banque). L'app tient ce total à jour avec les mouvements
   saisis ensuite. Règle : un mouvement compte s'il est daté après le jour du réajustement, ou du même jour mais saisi après
   (l'heure de saisie est dans l'identifiant « tx_<ms>_… »). Un mouvement daté avant est supposé déjà compris dans les soldes.
   ============================================================ */
const COMPTES_DEFAUT = () => [t("Espèces", "Cash"), "Mobile Money", t("Banque", "Bank")];
const idCompte = () => "cpt_" + Date.now() + "_" + Math.random().toString(36).slice(2, 5);
const tsDe = (x) => { const m = /^tx_(\d{10,})_/.exec(x.id || ""); return m ? Number(m[1]) : 0; };
/* Le calcul démarre tout seul à zéro : les mouvements notés comptent sans attendre une saisie de soldes.
   Identifiants fixes : les mouvements gardent leur endroit même si ce démarrage n'est pas encore enregistré. */
function demarrerSoldes() {
  if (B.situationRef || !X) return;
  const [y, m] = X.todayStr().split("-").map(Number), noms = COMPTES_DEFAUT();
  if (!B.comptes.some((c) => c.type !== "activite")) B.comptes = [...["cpt_especes", "cpt_mm", "cpt_banque"].map((id, i) => ({ id, nom: noms[i], solde: 0 })), ...B.comptes];
  B.situationRef = { date: new Date(Date.UTC(y, m - 13, 0)).toISOString().slice(0, 10), ts: 0, total: B.comptes.reduce((a, c) => a + (c.solde || 0), 0), ecart: null, auto: true };
}
const sansDepart = () => !!(B.situationRef && B.situationRef.auto && !B.situationRef.depart);
/* « J'avais déjà de l'argent avant » : une somme de départ par endroit, ajoutée à ce qui est déjà noté (ce n'est pas une correction). */
async function ouvrirDepart() {
  await charger(moisDepuisRef());
  const sol = soldesParCompte(), pers = B.comptes.filter((c) => c.type !== "activite" && !c.archive), note = (c) => (sol[c.id] || 0) - (c.solde || 0);
  const m = ouvrir(`${entete(t("Mon argent d'avant", "Money I already had"))}
    <p class="settings-hint">${t("Écris seulement ce que tu avais AVANT ce que tu as déjà noté dans l'application. Elle l'ajoute au reste. Rien à mettre ? Laisse vide.", "Write only what you had BEFORE what you already recorded in the app. It is added to the rest. Nothing? Leave blank.")}</p>
    ${pers.map((c) => `<label class="field"><span>${esc(c.nom)}</span><input class="text-input" type="number" inputmode="numeric" data-dp="${esc(c.id)}" value="${c.solde || ""}" placeholder="0"></label>`).join("")}
    <p class="bud-reste" id="dpTotal"></p>
    <div class="bud-actions"><button class="btn-primary" id="dpOk">${t("Enregistrer", "Save")}</button><button class="btn-secondary" data-bud-x>${t("Annuler", "Cancel")}</button></div>`);
  const valeur = (c) => Math.round(num(m.querySelector(`[data-dp="${c.id}"]`).value));
  const total = () => { m.querySelector("#dpTotal").textContent = t("Disponible après ajout : ", "Available after adding: ") + money(pers.reduce((a, c) => a + valeur(c) + note(c), 0)); };
  total(); m.addEventListener("input", total);
  m.querySelector("#dpOk").addEventListener("click", () => {
    pers.forEach((c) => { c.solde = valeur(c); });
    B.situationRef.total = B.comptes.reduce((a, c) => a + (c.solde || 0), 0); B.situationRef.depart = true;
    B.situation = {}; prendreInstantane();   // l'argent d'avant n'est pas un gain : la courbe repart d'ici
    fermer(); sauver();
  });
}

function disponible() {
  const r = B.situationRef; if (!r) return null;
  if (aEndroitActivite()) {   // il y a de l'argent d'activité : le disponible ne compte que les endroits personnels
    const sol = soldesParCompte();
    return Math.round(B.comptes.filter((c) => c.type !== "activite").reduce((a, c) => a + (sol[c.id] || 0), 0));
  }
  let tot = r.total;
  D().transactions.forEach((x) => {
    if (!(x.date > r.date || (x.date === r.date && tsDe(x) > (r.ts || 0)))) return;
    tot += x.type === "revenu" ? x.amount : x.type === "depense" ? -x.amount : 0;
  });
  return Math.round(tot);
}
/* ---------- Personnel / Activité (étape J1 du chantier Finance) ----------
   Un endroit est « Personnel » (défaut, pas de champ) ou « Activité » (type: "activite").
   Un mouvement est d'activité si son endroit l'est ; sans champ « compte » il est dans Espèces (comme compteDe).
   Rien d'activité n'entre dans le budget personnel, la dîme, le coussin, la valeur nette, etc. : tout passe par estPerso. */
const CATS_PERSO_SEULES = ["Épargne", "Remboursement de dette", "Dîme", "Prêt accordé", "Emprunt reçu", "Remboursement reçu"];
export const categoriePersoSeule = (cat) => CATS_PERSO_SEULES.includes(cat);
export const aEndroitActivite = () => B.comptes.some((c) => c.type === "activite");
export function estActivite(x) {
  if (!aEndroitActivite()) return false;
  const c = B.comptes.find((k) => k.id === compteDe(x));
  return !!c && c.type === "activite";
}
export const estPerso = (x) => !estActivite(x);
const saisiLe = (t) => Number(String(t.id || "").split("_")[1]) || Date.parse(t.date) || 0;   // heure de saisie
const txPerso = () => (aEndroitActivite() ? D().transactions.filter(estPerso) : D().transactions);
const idPersoDefaut = () => { const e = B.comptes.find((x) => x.id === idEspeces()); if (e && e.type !== "activite") return e.id; const p = B.comptes.find((x) => x.type !== "activite"); return p ? p.id : ""; };
/* Épargne, dette, dîme : jamais payées depuis un endroit d'activité (le choix est ramené à un endroit personnel). */
export function comptePourCategorie(cat, compte) {
  if (!compte || !categoriePersoSeule(cat)) return compte;
  const c = B.comptes.find((k) => k.id === compte);
  return c && c.type === "activite" ? idPersoDefaut() : compte;
}
/* Chaque mouvement porte l'endroit d'où l'argent sort ou où il entre (champ « compte »). Sans champ, ou si l'endroit a été supprimé : Espèces. */
const idEspeces = () => { const pers = B.comptes.filter((x) => x.type !== "activite"), c = pers.find((x) => /esp|cash/i.test(x.nom || "")) || pers[0] || B.comptes[0]; return c ? c.id : ""; };
const compteDe = (x) => (x && x.compte && B.comptes.some((c) => c.id === x.compte)) ? x.compte : idEspeces();
const apresRef = (date, ts) => { const r = B.situationRef; return !!r && (date > r.date || (date === r.date && (ts || 0) > (r.ts || 0))); };
/* Pure : soldes de chaque endroit = solde au réajustement + entrées − sorties + virements, depuis le réajustement. */
export function soldesParCompte() {
  const r = B.situationRef, sol = {}; if (!r) return sol;
  B.comptes.forEach((c) => { sol[c.id] = c.solde || 0; });
  D().transactions.forEach((x) => {
    if (!apresRef(x.date, tsDe(x))) return;
    const id = compteDe(x); if (!(id in sol)) return;
    sol[id] += x.type === "revenu" ? x.amount : x.type === "depense" ? -x.amount : 0;
  });
  (B.virements || []).forEach((v) => {
    if (!apresRef(v.date, v.ts)) return;
    if (v.de in sol) sol[v.de] -= v.montant; if (v.vers in sol) sol[v.vers] += v.montant;
  });
  Object.keys(sol).forEach((k) => { sol[k] = Math.round(sol[k]); });
  return sol;
}
const DERNIER_COMPTE = "abba_dernier_compte";
export const comptesListe = (persoSeul) => (B.situationRef ? B.comptes.filter((c) => !c.archive && (!persoSeul || c.type !== "activite")).map((c) => ({ id: c.id, nom: c.nom, type: c.type === "activite" ? "activite" : "perso" })) : []);
export function compteParDefaut() {
  let m = ""; try { m = localStorage.getItem(DERNIER_COMPTE) || ""; } catch (e) { /* ignoré */ }
  return B.comptes.some((c) => c.id === m) ? m : idEspeces();
}
export function memoriserCompte(id) { try { localStorage.setItem(DERNIER_COMPTE, id); } catch (e) { /* ignoré */ } }
const estActiviteId = (id) => { const c = B.comptes.find((x) => x.id === id); return !!c && c.type === "activite"; };
const nomCompte = (id) => { const c = B.comptes.find((x) => x.id === id); return c ? c.nom : ""; };
function moisDepuisRef() {
  const r = B.situationRef, cles = []; if (!r) return cles;
  for (let k = r.date.slice(0, 7), fin = C.moisDe(X.todayStr()); k <= fin && cles.length < 36; k = C.moisSuivant(k)) cles.push(k);
  return cles;
}
let situationCles = "", situationPret = false;   // situationPret : les mouvements depuis le dernier réajustement sont chargés
function chargerSituation() {
  const cles = moisDepuisRef(), id = cles.join(","); if (!cles.length || id === situationCles) return;
  situationCles = id; situationPret = false;
  charger(cles).then(() => { situationPret = true; rendreSituation(); try { rendreActivite(); } catch (e) { /* ignoré */ } });
}
function rendreSituation() {
  const wrap = document.getElementById("budSituationWrap"); if (!wrap || !X) return;
  const sum = document.getElementById("finSituationSum"), row = document.getElementById("finDispoRow"), val = document.getElementById("finDispo");
  const dispo = disponible(), r = B.situationRef;
  if (dispo === null) {
    wrap.innerHTML = `<section class="vue-bloc vue-dispo"><h3 class="vue-titre">${t("Mon argent disponible", "My available money")}</h3><div class="vue-corps"><p>${t("Écris ce que tu as aujourd'hui (espèces, Mobile Money, banque) pour que ton solde soit vrai. Ensuite, l'application le tient à jour à chaque mouvement.", "Write what you have today (cash, mobile money, bank) so your balance is real. Then the app keeps it up to date with every movement.")}</p><button class="btn-primary" data-bud-soldes>${t("Saisir mes soldes", "Enter my balances")}</button></div></section>`;
    if (sum) sum.textContent = t("À renseigner", "To fill in"); if (row) row.style.display = "none"; return;
  }
  chargerSituation();
  const col = dispo < 0 ? "var(--brick)" : "var(--ink)", sol = soldesParCompte();
  const lignes = B.comptes.filter((c) => c.type !== "activite").map((c) => { const v = sol[c.id] || 0; return `<div class="ledger-row"><span>${esc(c.nom)}</span><span class="num"${v < 0 ? ' style="color:var(--brick);"' : ""}>${X.fmtNum(v)}</span></div>`; }).join("");
  wrap.innerHTML = `<section class="vue-bloc vue-dispo"><h3 class="vue-titre">${t("Mon argent disponible", "My available money")}</h3><div class="vue-corps">
    <p class="bud-dispo" style="color:${col};">${money(dispo)}</p>
    <p class="eyebrow" style="margin-top:10px;">${t("Où est mon argent", "Where my money is")}</p>${lignes}
    ${sansDepart() ? `<div class="plan-bande plan-attention"><p>${t("Tu avais déjà de l'argent avant ce que tu as noté ? Ajoute-le, pour que ton solde soit juste.", "Did you already have money before what you recorded? Add it so your balance is right.")}</p><button type="button" class="btn-primary" data-bud-soldes>${t("J'avais déjà de l'argent", "I already had money")}</button></div>` : ""}
    <p class="settings-hint" style="margin:8px 0 0;">${t("Chaque dépense et chaque entrée met à jour l'endroit que tu choisis dans « + Mouvement » ou la dictée. Rien à retaper.", "Every expense and income updates the place you choose in “+ Movement” or dictation. Nothing to retype.")}</p>
    <div class="bud-liens" style="margin-top:12px;">${B.comptes.filter((c) => c.type !== "activite").length > 1 ? `<button class="link-btn" data-bud-virement>${t("Déplacer de l'argent", "Move money")}</button>` : ""}${sansDepart() ? "" : `<button class="link-btn" data-bud-soldes>${t("Corriger mes soldes", "Correct my balances")}</button>`}</div></div></section>`;
  if (sum) sum.textContent = t("Disponible : ", "Available: ") + X.fmtNum(dispo) + " " + cur();
  if (row && val) { row.style.display = ""; val.textContent = money(dispo); val.style.color = dispo < 0 ? "var(--brick)" : ""; }
}
const RAISONS = () => ({ perdu: t("J'ai perdu de l'argent", "I lost money"), depenses: t("J'ai oublié d'enregistrer des dépenses", "I forgot to record expenses"), entrees: t("J'ai oublié d'enregistrer des entrées", "I forgot to record income"), virement: t("Un virement non noté", "An unrecorded transfer"), erreur: t("Erreur de saisie", "Entry mistake"), autre: t("Autre", "Other") });
async function ouvrirSoldes() {
  if (sansDepart()) return ouvrirDepart();
  await charger(moisDepuisRef());
  const calcules = soldesParCompte();
  // Cette fenêtre ne parle que de l'argent PERSONNEL. Les caisses des activités se gèrent dans « Mon activité » (elles sont conservées telles quelles).
  const persoAvant = B.comptes.filter((c) => c.type !== "activite");
  let liste = (persoAvant.length ? persoAvant.map((c) => ({ ...c, solde: calcules[c.id] != null ? calcules[c.id] : c.solde })) : COMPTES_DEFAUT().map((nom) => ({ id: idCompte(), nom, solde: "" })));
  const m = ouvrir(`${entete(t("Mes soldes", "My balances"))}
    <p class="settings-hint">${persoAvant.length ? t("Voici ce que l'application calcule pour chaque endroit. Change seulement ce qui n'est pas juste : compte ce que tu as vraiment, là, maintenant.", "Here is what the app calculates for each place. Only change what is not right: count what you really have, right now.") : t("Écris ce que tu as vraiment, là, maintenant, dans chaque endroit. Mets 0 s'il n'y a rien.", "Write what you really have, right now, in each place. Put 0 if empty.")}</p>
    <div id="cptListe"></div>
    <button class="btn-secondary" id="cptAjout" type="button">${t("+ Ajouter un endroit", "+ Add a place")}</button>
    <p class="bud-reste" id="cptTotal"></p>
    ${aEndroitActivite() ? `<p class="settings-hint">${t("Ici, c'est seulement ton argent personnel. L'argent de ton activité se gère dans « Mon activité ».", "This is only your personal money. Your business money is managed in “My business”.")}</p>` : ""}
    <div class="bud-actions"><button class="btn-primary" id="cptOk">${t("Enregistrer mes soldes", "Save my balances")}</button><button class="btn-secondary" data-bud-x>${t("Plus tard", "Later")}</button></div>
    <p class="auth-error" id="budErr"></p>`);
  const lire = () => { liste = [...m.querySelectorAll("[data-cp]")].map((r) => ({ id: r.dataset.cp, nom: r.querySelector("[data-cn]").value.trim(), solde: r.querySelector("[data-cs]").value })); };
  const total = () => { m.querySelector("#cptTotal").textContent = t("Total : ", "Total: ") + money(Math.round(liste.reduce((a, c) => a + num(c.solde), 0))); };
  const dessiner = () => {
    m.querySelector("#cptListe").innerHTML = liste.map((c) => `<div class="bud-compte" data-cp="${esc(c.id)}"><input class="text-input" data-cn maxlength="30" value="${esc(c.nom)}" placeholder="${t("Ex. Espèces", "E.g. Cash")}" aria-label="${t("Nom", "Name")}"><input class="text-input" data-cs type="number" inputmode="numeric" min="0" value="${esc(c.solde)}" placeholder="0" aria-label="${t("Montant", "Amount")}"><button type="button" class="link-btn" data-cx aria-label="${t("Retirer", "Remove")}">✕</button></div>`).join("");
    total();
  };
  dessiner();
  m.addEventListener("input", () => { lire(); total(); });
  m.addEventListener("click", (e) => {
    if (e.target.closest("[data-cx]")) { lire(); const id = e.target.closest("[data-cp]").dataset.cp; liste = liste.filter((c) => c.id !== id); dessiner(); }
    else if (e.target.closest("#cptAjout")) { lire(); liste.push({ id: idCompte(), nom: "", solde: "" }); dessiner(); }
  });
  m.querySelector("#cptOk").addEventListener("click", () => {
    lire();
    const utiles = liste.filter((c) => c.nom);
    if (!utiles.length || utiles.every((c) => String(c.solde).trim() === "")) { m.querySelector("#budErr").textContent = t("Écris au moins un solde (0 s'il n'y a rien).", "Write at least one balance (0 if empty)."); return; }
    const avant = disponible(), avantComptes = calcules, persoNeuf = utiles.map((c) => ({ id: c.id, nom: c.nom, solde: Math.round(num(c.solde)) }));
    // les caisses des activités gardent leur solde du moment (le nouveau réajustement part d'aujourd'hui, donc on fige ce qu'elles ont déjà)
    const actNeuf = B.comptes.filter((c) => c.type === "activite").map((c) => ({ ...c, solde: calcules[c.id] != null ? calcules[c.id] : c.solde }));
    const comptes = [...persoNeuf, ...actNeuf];
    const tot = comptes.reduce((a, c) => a + c.solde, 0);   // tous les endroits (sert au calcul quand il n'y a pas d'activité)
    const ecart = avant === null ? null : actNeuf.length
      ? persoNeuf.reduce((a, c) => a + c.solde - (avantComptes[c.id] || 0), 0)   // avec de l'activité : l'écart ne regarde que le personnel
      : tot - avant;
    const diffs = persoNeuf.filter((c) => avantComptes[c.id] != null && c.solde !== avantComptes[c.id]).map((c) => ({ nom: c.nom, d: c.solde - avantComptes[c.id] }));
    // Les virements déjà faits restent visibles dans « Mes virements » (mis de côté, sans effet sur le calcul des soldes) ; cor = la raison de la correction
    const enregistrer = (cor) => {
      if ((B.virements || []).length) B.virementsAnciens = (B.virementsAnciens || []).concat(B.virements.map((v) => ({ ...v, deNom: nomCompte(v.de), versNom: nomCompte(v.vers) })));
      B.comptes = comptes; B.virements = []; B.situationRef = { date: X.todayStr(), ts: Date.now(), total: tot, ecart: ecart || null };
      if (cor) B.corrections = (B.corrections || []).concat([{ id: "cor_" + Date.now(), date: X.todayStr(), ts: Date.now(), ecart: ecart || 0, diffs, ...cor }]);
      prendreInstantane();
      sauver();
    };
    if (avant === null || (!ecart && !diffs.length)) { enregistrer(null); fermer(); return; }
    const detail = diffs.length ? `<div>${diffs.map((x) => `<div class="ledger-row"><span>${esc(x.nom)}</span><span class="num">${x.d > 0 ? "+" : "−"}${X.fmtNum(Math.abs(x.d))}</span></div>`).join("")}</div>` : "";
    const phrase = !ecart ? t("Le total est juste, mais l'argent n'était pas là où l'application le croyait.", "The total is right, but the money was not where the app thought.")
      : ecart < 0 ? t("Tu as ", "You have ") + "<b>" + money(-ecart) + "</b>" + t(" de moins que ce que l'application attendait.", " less than the app expected.")
      : t("Tu as ", "You have ") + "<b>" + money(ecart) + "</b>" + t(" de plus que ce que l'application attendait.", " more than the app expected.");
    const choix = ecart < 0 ? ["perdu", "depenses", "erreur", "autre"] : ecart > 0 ? ["entrees", "erreur", "autre"] : ["virement", "erreur", "autre"];
    const m2 = ouvrir(`${entete(t("Pourquoi cette correction ?", "Why this correction?"))}
      ${detail}<p>${phrase}</p>
      <p class="settings-hint">${t("L'application est là pour t'aider à voir clair dans ton argent. Dis ce qui s'est passé : ça reste noté dans « Mouvements › Mes corrections de soldes ».", "The app is here to help you see clearly with your money. Say what happened: it stays recorded in “Movements › My balance corrections”.")}</p>
      <label class="field"><span>${t("Qu'est-ce qui s'est passé ?", "What happened?")}</span><select id="coRaison"><option value="">${t("Choisis…", "Choose…")}</option>${choix.map((k) => `<option value="${k}">${RAISONS()[k]}</option>`).join("")}</select></label>
      <label class="field"><span>${t("Précise en une phrase (obligatoire si « Autre »)", "Explain in one sentence (required for “Other”)")}</span><input id="coDetail" class="text-input" maxlength="140"></label>
      <label class="field"><span>${t("Qu'est-ce que je retiens ? (facultatif)", "What do I take from this? (optional)")}</span><input id="coLecon" class="text-input" maxlength="140"></label>
      <div class="bud-actions"><button class="btn-primary" id="coOk">${t("Enregistrer la correction", "Save the correction")}</button><button class="btn-secondary" data-bud-x>${t("Annuler", "Cancel")}</button></div>
      <p class="auth-error" id="coErr"></p>`);
    m2.querySelector("#coOk").addEventListener("click", () => {
      const raison = m2.querySelector("#coRaison").value, dt = m2.querySelector("#coDetail").value.trim(), lecon = m2.querySelector("#coLecon").value.trim(), err = m2.querySelector("#coErr");
      if (!raison) { err.textContent = t("Choisis ce qui s'est passé.", "Choose what happened."); return; }
      if (raison === "autre" && !dt) { err.textContent = t("Écris en une phrase ce qui s'est passé.", "Write in one sentence what happened."); return; }
      enregistrer({ raison, detail: dt, lecon });
      ouvrir(`${entete(t("Soldes enregistrés ✓", "Balances saved ✓"))}
        <p>${t("Ta correction est notée dans « Mouvements › Mes corrections de soldes ».", "Your correction is recorded in “Movements › My balance corrections”.")}</p>
        ${ecart ? `<p class="settings-hint">${ecart < 0 ? t("Si une dépense n'avait pas été saisie, note-la avec « + Mouvement » ou la dictée.", "If an expense was not recorded, add it with “+ Movement” or dictation.") : t("Si un revenu n'avait pas été saisi, note-le avec « + Mouvement » ou la dictée.", "If an income was not recorded, add it with “+ Movement” or dictation.")}</p>` : ""}
        <div class="bud-actions"><button class="btn-primary" data-bud-x>${t("Fermer", "Close")}</button></div>`);
    });
  });
}

/* ============================================================
   ACTIVER MON ACTIVITÉ (étape K1 du chantier Finance, voir CHANTIER-FINANCE.md)
   Bouton de l'en-tête de l'onglet Finance (et « + Ajouter une activité » dans « Mon activité »). Pour chaque activité : un nom, un modèle
   (Commerce, Service, Mobile Money, Autre : il servira en K3 pour les catégories et le calcul du bénéfice) et ce qu'il y a dans sa caisse.
   Chaque activité a sa caisse = un endroit « Activité » (compte.activiteId) : tout le filtre central de l'étape J continue de marcher.
   ============================================================ */
const MODELES = () => ({
  commerce: { nom: t("Commerce", "Trade"), aide: t("Tu achètes pour revendre : boutique, vente de crédit, restauration, marché…", "You buy to resell: shop, airtime, food, market…") },
  service: { nom: t("Service", "Service"), aide: t("Tu travailles sur commande : couture, coiffure, réparation, menuiserie…", "You work on orders: sewing, hairdressing, repairs, carpentry…") },
  momo: { nom: "Mobile Money", aide: t("Tu fais des dépôts et des retraits pour les autres : seule ta commission est un gain.", "You handle deposits and withdrawals for others: only your commission is a gain.") },
  autre: { nom: t("Autre", "Other"), aide: t("Une autre activité qui rapporte de l'argent.", "Another activity that earns money.") },
});
function ouvrirActivation() {
  if (!B.situationRef) {   // sans argent personnel renseigné, les mouvements n'ont pas d'« endroit » : on commence par là
    const m0 = ouvrir(`${entete(t("Activer mon activité", "Activate my business"))}
      <p>${t("Pour garder l'argent de ton activité à part, l'application a d'abord besoin de ton argent personnel : ce que tu as vraiment (espèces, Mobile Money, banque).", "To keep your business money apart, the app first needs your personal money: what you really have (cash, Mobile Money, bank).")}</p>
      <div class="bud-actions"><button class="btn-primary" id="actSoldes">${t("Écrire mon argent personnel", "Write my personal money")}</button><button class="btn-secondary" data-bud-x>${t("Plus tard", "Later")}</button></div>`);
    m0.querySelector("#actSoldes").addEventListener("click", () => { fermer(); ouvrirSoldes(); });
    return;
  }
  let lignes = [{ nom: "", modele: "commerce", solde: "", solde2: "", solde3: "" }];
  const premiere = !aActiviteVive();
  const m = ouvrir(`${entete(premiere ? t("Activer mon activité", "Activate my business") : t("Ajouter une activité", "Add a business"))}
    <p class="settings-hint">${t("Pour chaque activité, écris son nom et ce qu'il y a dans sa caisse aujourd'hui. Chaque activité est comptée à part, et toutes restent à part de ton argent personnel.", "For each activity, write its name and what is in its till today. Each activity is counted apart, and all stay apart from your personal money.")}</p>
    <div id="actListe"></div>
    <button class="btn-secondary" id="actAjout" type="button">${t("+ Ajouter une autre activité", "+ Add another activity")}</button>
    <p class="bud-err" id="budErr"></p>
    <div class="bud-actions"><button class="btn-primary" id="actOk">${t("Activer", "Activate")}</button><button class="btn-secondary" data-bud-x>${t("Plus tard", "Later")}</button></div>`);
  const lire = () => { lignes = [...m.querySelectorAll("[data-al]")].map((r) => ({ nom: r.querySelector("[data-an]").value.trim(), modele: r.querySelector("[data-am]").value, solde: r.querySelector("[data-as]").value, solde2: r.querySelector("[data-as2]").value, solde3: r.querySelector("[data-as3]").value })); };
  const dessiner = () => {
    const MO = MODELES();
    m.querySelector("#actListe").innerHTML = lignes.map((l, i) => `<div class="act-ligne" data-al="${i}">
      <div class="act-ligne-t"><input class="text-input" data-an maxlength="30" value="${esc(l.nom)}" placeholder="${t("Nom (ex. Ma boutique)", "Name (e.g. My shop)")}" aria-label="${t("Nom de l'activité", "Activity name")}">${lignes.length > 1 ? `<button type="button" class="link-btn" data-ax aria-label="${t("Retirer", "Remove")}">✕</button>` : ""}</div>
      <select class="text-input" data-am aria-label="${t("Type d'activité", "Type of activity")}">${Object.keys(MO).map((k) => `<option value="${k}"${l.modele === k ? " selected" : ""}>${esc(MO[k].nom)}</option>`).join("")}</select>
      <small class="act-aide">${esc(MO[l.modele].aide)}</small>
      <input class="text-input" data-as type="number" inputmode="numeric" min="0" value="${esc(l.solde)}" placeholder="${t("Espèces : ce qu'il y a dans la caisse (0 s'il n'y a rien)", "Cash: what is in the till (0 if empty)")}" aria-label="${t("Espèces", "Cash")}">
      <input class="text-input" data-as2 type="number" inputmode="numeric" min="0" value="${esc(l.solde2)}" placeholder="${t("Mobile Money (vide si rien)", "Mobile Money (empty if none)")}" aria-label="Mobile Money">
      <input class="text-input" data-as3 type="number" inputmode="numeric" min="0" value="${esc(l.solde3)}" placeholder="${t("Banque (vide si rien)", "Bank (empty if none)")}" aria-label="${t("Banque", "Bank")}">
    </div>`).join("");
  };
  dessiner();
  m.addEventListener("change", (e) => { if (e.target.matches("[data-am]")) { lire(); dessiner(); } });
  m.addEventListener("click", (e) => {
    if (e.target.closest("[data-ax]")) { lire(); lignes.splice(Number(e.target.closest("[data-al]").dataset.al), 1); dessiner(); }
    else if (e.target.closest("#actAjout")) { lire(); lignes.push({ nom: "", modele: "commerce", solde: "", solde2: "", solde3: "" }); dessiner(); }
  });
  m.querySelector("#actOk").addEventListener("click", () => {
    lire();
    const err = m.querySelector("#budErr"), deja = vivesActs().map((a) => a.nom.toLowerCase());
    if (lignes.some((l) => !l.nom)) { err.textContent = t("Donne un nom à chaque activité.", "Give each activity a name."); return; }
    if (lignes.some((l) => String(l.solde).trim() === "")) { err.textContent = t("Écris les espèces de chaque activité (0 s'il n'y en a pas).", "Write the cash of each business (0 if none)."); return; }
    const noms = lignes.map((l) => l.nom.toLowerCase());
    if (new Set(noms).size < noms.length || noms.some((n) => deja.includes(n))) { err.textContent = t("Deux activités ne peuvent pas avoir le même nom.", "Two activities cannot have the same name."); return; }
    if (!Array.isArray(B.activites)) B.activites = [];
    const avant = new Set(B.activites.map((a) => a.id));
    lignes.forEach((l) => creerActivite(l.nom, l.modele, l.solde, l.solde2, l.solde3));
    const neuves = B.activites.filter((a) => !avant.has(a.id)).map((a) => a.id);
    sauver(); fermer();
    setTimeout(() => { actSel = "tout"; versEspace("activite"); ouvrirDeja(neuves); }, 80);
  });
}

const ligneStock = () => `<div class="act-ligne" data-sl><input class="text-input" data-sn maxlength="60" list="stArts" placeholder="${t("Article (ex. Cahier)", "Item (e.g. Notebook)")}"><div class="st-duo"><input class="text-input" data-sq type="number" inputmode="decimal" min="0" placeholder="${t("Quantité", "Quantity")}"><input class="text-input" data-su maxlength="12" placeholder="${t("Unité (m, kg…)", "Unit (m, kg…)")}"></div><input class="text-input" data-ss type="number" inputmode="numeric" min="0" placeholder="${t("Somme pour cette quantité", "Total for this quantity")}"></div>`;
const lireStock = (m) => [...m.querySelectorAll("[data-sl]")].map((r) => ({ nom: r.querySelector("[data-sn]").value.trim(), qte: num(r.querySelector("[data-sq]").value), unite: r.querySelector("[data-su]").value.trim(), somme: Math.round(num(r.querySelector("[data-ss]").value)) })).filter((l) => l.nom || l.qte || l.somme);
const stockValide = (l) => l.every((x) => x.nom && x.qte > 0 && x.somme > 0);
/* Un seul compte par fournisseur (et par activité). resteStock = part du reste due pour du stock : la payer ne touche pas au bénéfice. */
const cleNom = (n) => String(n || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/\s+/g, " ").trim();
const partStock = (c) => Math.min(c.montantRestant, c.resteStock != null ? c.resteStock : (c.achatStock ? c.montantRestant : 0));
const fournisseur = (actId, nom) => { const l = (B.credits || []).filter((c) => c.activiteId === actId && c.sens === "fournisseur" && cleNom(c.nom) === cleNom(nom)); return l.find((c) => c.montantRestant > 0) || l[0]; };
function ajouterDette(actId, nom, total, ech, stock) {
  if (!Array.isArray(B.credits)) B.credits = [];
  let c = fournisseur(actId, nom);
  if (!c) { c = { id: "cr_" + Date.now() + "_" + alea5(), activiteId: actId, sens: "fournisseur", nom: nom.trim(), montantInitial: 0, montantRestant: 0, creeLe: X.todayStr() }; B.credits.push(c); }
  const dejaStock = partStock(c);
  if (c.montantRestant <= 0) { c.montantInitial = 0; delete c.echeance; }   // ancienne dette soldée : on repart sur la même carte
  c.montantInitial += total; c.montantRestant += total; c.resteStock = dejaStock + (stock ? total : 0);
  if (stock) c.achatStock = true;
  if (ech) c.echeance = ech;
}
const phraseAjout = (actId, nom, total, avant = 0) => { const c = nom && fournisseur(actId, nom), r = (c ? c.montantRestant : 0) + avant; return r > 0 ? t("S'ajoute à ta dette chez ", "Adds to your debt with ") + (c ? c.nom : nom) + " : " + money(r) + " → " + money(r + total) : ""; };
const nomsFournisseurs = (actId) => [...new Set((B.credits || []).filter((c) => c.activiteId === actId && c.sens === "fournisseur").map((c) => c.nom))].map((n) => `<option value="${esc(n)}">`).join("");

/* Vente à crédit : le stock sort tout de suite, la somme s'inscrit chez le client. Le coût de la marchandise (resteCout) n'est compté dans le
   bénéfice qu'au fur et à mesure que le client paie, avec l'argent reçu : sinon le mois de la vente montrerait une fausse perte. */
const clientDe = (actId, nom) => { const l = (B.credits || []).filter((c) => c.activiteId === actId && c.sens === "client" && !c.facture && cleNom(c.nom) === cleNom(nom)); return l.find((c) => c.montantRestant > 0) || l[0]; };
function ajouterCreance(actId, nom, total, ech, cout, ref) {
  if (!Array.isArray(B.credits)) B.credits = [];
  let c = clientDe(actId, nom);
  if (!c) { c = { id: "cr_" + Date.now() + "_" + alea5(), activiteId: actId, sens: "client", nom: nom.trim(), montantInitial: 0, montantRestant: 0, creeLe: X.todayStr() }; B.credits.push(c); }
  if (c.montantRestant <= 0) { c.montantInitial = 0; c.resteCout = 0; c.ventes = []; delete c.echeance; }
  c.montantInitial += total; c.montantRestant += total; c.resteCout = (c.resteCout || 0) + cout;
  c.ventes = [...(c.ventes || []), { id: ref, total }];
  if (ech) c.echeance = ech;
}
const phraseClient = (actId, nom, total, avant = 0) => { const c = nom && clientDe(actId, nom), r = (c ? c.montantRestant : 0) + avant; return r > 0 ? t("S'ajoute à ce que te doit ", "Adds to what you are owed by ") + (c ? c.nom : nom) + " : " + money(r) + " → " + money(r + total) : ""; };
const nomsClients = (actId) => [...new Set((B.credits || []).filter((c) => c.activiteId === actId && c.sens === "client").map((c) => c.nom))].map((n) => `<option value="${esc(n)}">`).join("");
/* Un paiement supprimé dans « Mouvements » (encaissement d'un client, avance, paiement à un fournisseur) : la dette revient sur sa carte.
   Vente à crédit : son coût attend de nouveau. Fournisseur : la part due pour du stock redevient « hors bénéfice ». */
export function annulerPaiements(txs) {
  let change = false;
  txs.forEach((x) => {
    const vers = x && (B.versEpargne || {})[x.id];
    if (vers) { vers.forEach((v) => { const p = B.projets.find((y) => y.id === v.id); if (p) p.deja = Math.max(0, (p.deja || 0) - v.montant); }); delete B.versEpargne[x.id]; change = true; }
    if (x && x.prise && (B.prises || []).some((p) => p.id === x.prise)) { B.prises = B.prises.filter((p) => p.id !== x.prise); change = true; }
    if (!x || !x.credit) return;
    const c = (B.credits || []).find((y) => y.id === x.credit); if (!c) return;
    const stockAvant = c.sens === "fournisseur" ? partStock(c) : 0;
    c.montantRestant += x.amount; c.montantInitial = Math.max(c.montantInitial, c.montantRestant);
    if (c.sens === "fournisseur") c.resteStock = stockAvant + (x.stock ? x.amount : 0);
    if (x.coutCredit != null) c.resteCout = (c.resteCout || 0) + x.coutCredit;
    change = true;
  });
  if (change) sauver();
}

/* Achat de stock : l'argent sort de la caisse, le stock monte, le bénéfice ne bouge pas. */
function ouvrirAchat(compteId, montant, date) {
  const jour = date || X.todayStr();
  const c0 = B.comptes.find((c) => c.id === compteId);
  const acts = vivesActs().filter((a) => modeleDe(a) !== "momo" && (c0 ? a.id === c0.activiteId : !activiteSel() || a.id === activiteSel().id)); if (!acts.length) return;
  const m = ouvrir(`${entete(t("Achat de stock", "Buy stock"))}
    ${acts.length > 1 ? `<label class="field"><span>${t("Activité", "Business")}</span><select id="asAct">${acts.map((a) => `<option value="${esc(a.id)}">${esc(a.nom)}</option>`).join("")}</select></label>` : ""}
    <label class="field"><span>${t("Payé avec", "Paid from")}</span><select id="asCaisse"></select></label>
    <div id="asCredit" hidden><p class="settings-hint">${t("Le stock monte tout de suite et ta dette s'inscrit chez le fournisseur. Quand tu paieras, seul l'argent sortira : le bénéfice ne bougera pas.", "The stock goes up now and your debt is recorded with the supplier. When you pay, only the money leaves: profit does not change.")}</p>
      <label class="field"><span>${t("Nom du fournisseur", "Supplier name")}</span><input class="text-input" id="asFour" maxlength="60" autocomplete="off" list="asFours"></label><datalist id="asFours"></datalist><p class="settings-hint" id="asAjout"></p>
      <label class="field"><span>${t("Échéance (facultatif)", "Due date (optional)")}</span><input class="text-input" id="asEch" type="date"></label></div>
    <datalist id="stArts">${articlesDe(acts.map((a) => a.id)).map((a) => `<option value="${esc(a.nom)}">`).join("")}</datalist>
    <div id="asListe">${ligneStock()}</div><button class="btn-secondary" id="asPlus" type="button">${t("+ Un autre article", "+ Another item")}</button>
    <p><b id="asTotal"></b></p>
    <label class="field"><span>${t("Pas le temps de détailler ? Écris seulement la somme totale", "No time for details? Just write the total")}</span><input class="text-input" id="asSeul" type="number" inputmode="numeric" min="0" value="${montant > 0 ? Math.round(montant) : ""}"></label>
    <p class="bud-err" id="budErr"></p>
    <div class="bud-actions"><button class="btn-primary" id="asOk">${t("Enregistrer", "Save")}</button><button class="btn-secondary" data-bud-x>${t("Annuler", "Cancel")}</button></div>`);
  m.classList.add("ret-fen");
  const act = () => { const s = m.querySelector("#asAct"); return s ? acts.find((a) => a.id === s.value) : acts[0]; };
  const caisses = () => {
    m.querySelector("#asCaisse").innerHTML = caissesOuvertes(act()).map((c) => `<option value="${esc(c.id)}"${c.id === compteId ? " selected" : ""}>${esc(libCaisse(c))}</option>`).join("") + `<option value="__credit">${t("Je paierai plus tard (à crédit)", "I will pay later (on credit)")}</option>`;
    m.querySelector("#asFours").innerHTML = nomsFournisseurs(act().id);
    majCredit();
  };
  const majCredit = () => { m.querySelector("#asCredit").hidden = m.querySelector("#asCaisse").value !== "__credit"; };
  caisses();
  m.querySelector("#asCaisse").addEventListener("change", majCredit);
  const s = m.querySelector("#asAct"); if (s) s.addEventListener("change", caisses);
  const majTotal = () => { const tot = lireStock(m).reduce((q, l) => q + l.somme, 0) || Math.round(num(m.querySelector("#asSeul").value)); m.querySelector("#asTotal").textContent = t("Total : ", "Total: ") + money(tot); m.querySelector("#asAjout").textContent = phraseAjout(act().id, m.querySelector("#asFour").value, tot); };
  m.addEventListener("input", majTotal); m.addEventListener("change", majTotal); if (montant > 0) majTotal();
  m.querySelector("#asPlus").addEventListener("click", () => m.querySelector("#asListe").insertAdjacentHTML("beforeend", ligneStock()));
  m.querySelector("#asOk").addEventListener("click", async () => {
    let l = lireStock(m); const seul = Math.round(num(m.querySelector("#asSeul").value)), err = m.querySelector("#budErr");
    if (l.length && seul && seul !== l.reduce((q, x) => q + x.somme, 0)) { err.textContent = t("Le total ne correspond pas aux articles : efface-le ou corrige.", "The total does not match the items: clear it or fix it."); return; }
    if (!l.length && seul > 0) l = [{ nom: t("Divers", "Miscellaneous"), qte: 1, unite: "", somme: seul }];
    if (!l.length || !stockValide(l)) { err.textContent = t("Pour chaque article : nom, quantité et somme.", "For each item: name, quantity and total."); return; }
    const aCredit = m.querySelector("#asCaisse").value === "__credit", four = m.querySelector("#asFour").value.trim();
    if (aCredit && !four) { err.textContent = t("Écris le nom du fournisseur.", "Write the supplier name."); return; }
    m.querySelector("#asOk").disabled = true;
    if (aCredit) {   // achat à crédit : aucune sortie d'argent, le stock monte, la dette s'inscrit chez le fournisseur
      const a0 = act(), ech = m.querySelector("#asEch").value, total = l.reduce((q, x) => q + x.somme, 0);
      if (!entrerStock(a0.id, l, "achat", jour)) { err.textContent = t("Connexion en cours, réessaie.", "Still connecting, try again."); m.querySelector("#asOk").disabled = false; return; }
      ajouterDette(a0.id, four, total, ech, true); sauver(); fermer(); X.rerender(); rendreActivite(); return;
    }
    const a = act(), tx = { id: "tx_" + Date.now() + "_" + Math.random().toString(36).slice(2, 7), type: "depense", category: modeleDe(a) === "service" ? CATS_STOCK[1] : CATS_STOCK[0], date: jour, note: l.map((x) => x.nom).join(", ").slice(0, 80), amount: l.reduce((q, x) => q + x.somme, 0), compte: m.querySelector("#asCaisse").value, stock: true };
    if (!entrerStock(a.id, l, "achat", tx.date, tx.id)) { err.textContent = t("Connexion en cours, réessaie.", "Still connecting, try again."); m.querySelector("#asOk").disabled = false; return; }
    await X.ajouterMouvement(tx); fermer(); X.rerender(); rendreActivite();
  });
}
/* Appelé par « + Mouvement » : si l'activité suit son stock, la fenêtre d'achat détaillé prend le relais. */
export function achatStockSiSuivi(categorie, compteId, montant, date) {
  const c = B.comptes.find((x) => x.id === compteId);
  if (!c || c.type !== "activite" || !CATS_STOCK.includes(categorie)) return false;
  ouvrirAchat(compteId, montant, date); return true;
}
/* Vente détaillée (N3) : proposée seulement pour une caisse d'une activité qui suit son stock et qui a des articles. */
const articlesVendables = (actId) => (suit(actId) ? articlesDe([actId]).sort((x, y) => x.nom.localeCompare(y.nom)) : []);
export function peutDetailler(categorie, compteId) {
  const c = B.comptes.find((x) => x.id === compteId);
  return !!c && c.type === "activite" && categorie === "Ventes" && articlesVendables(c.activiteId).length > 0;
}
const optionsArticles = (arts, choisi) => arts.map((a) => `<option value="${esc(a.id)}"${a.id === choisi ? " selected" : ""}>${esc(a.nom)}</option>`).join("") + `<option value=""${choisi ? "" : " selected"}>${t("Autre chose (pas dans le stock)", "Something else (not in stock)")}</option>`;
const phraseReste = (id, qte) => {
  const a = article(id); if (!a) return "";
  const u = a.unite ? " " + a.unite : "";
  return qte > a.qte ? t("Attention : le stock connu est de ", "Careful: known stock is ") + a.qte + u + t(". Tu peux enregistrer quand même (un achat n'a peut-être pas été noté).", ". You can still save (a purchase may not have been recorded).")
    : t("En stock : ", "In stock: ") + a.qte + u + (qte > 0 ? " → " + Math.round((a.qte - qte) * 100) / 100 + u : "") + (a.seuil > 0 && a.qte - (qte || 0) <= a.seuil ? " · " + t("stock bas, pense à racheter", "running low, restock soon") : "");
};
export function ouvrirVente(compteId, montant, date) {
  const c0 = B.comptes.find((c) => c.id === compteId);
  const acts = vivesActs().filter((a) => a.id === (c0 && c0.activiteId)); if (!acts.length) return;
  const a = acts[0], arts = articlesVendables(a.id); if (!arts.length) return;
  const ligne = () => `<div class="act-ligne" data-vl><select class="text-input" data-va aria-label="${t("Article", "Item")}">${arts.length > 1 ? `<option value="?" selected>${t("Choisis l'article…", "Choose the item…")}</option>${optionsArticles(arts, "?").replace(' value="" selected', ' value=""')}` : optionsArticles(arts, arts[0].id)}</select><div class="st-duo"><input class="text-input" data-vq type="number" inputmode="decimal" min="0" placeholder="${t("Quantité", "Quantity")}"><input class="text-input" data-vs type="number" inputmode="numeric" min="0" placeholder="${t("Somme de la vente", "Sale amount")}"></div><p class="settings-hint" data-vr></p></div>`;
  const m = ouvrir(`${entete(t("Ce que j'ai vendu", "What I sold"))}
    <label class="field"><span>${t("Paiement", "Payment")}</span><select id="veCaisse">${caissesOuvertes(a).map((c) => `<option value="${esc(c.id)}"${c.id === compteId ? " selected" : ""}>${esc(libCaisse(c))}</option>`).join("")}<option value="__credit">${t("Le client paiera plus tard (à crédit)", "The customer will pay later (on credit)")}</option></select></label>
    <div id="veCredit" hidden><p class="settings-hint">${t("Le stock baisse tout de suite et la somme s'inscrit chez le client. L'argent entrera quand il paiera : c'est là que la vente comptera dans ton bénéfice.", "Stock goes down now and the amount is recorded for the customer. The money comes in when they pay: that is when the sale counts in your profit.")}</p>
      <label class="field"><span>${t("Nom du client", "Customer name")}</span><input class="text-input" id="veClient" maxlength="60" autocomplete="off" list="veClients"></label><datalist id="veClients">${nomsClients(a.id)}</datalist><p class="settings-hint" id="veAjout"></p>
      <label class="field"><span>${t("Échéance (facultatif)", "Due date (optional)")}</span><input class="text-input" id="veEch" type="date"></label></div>
    <label class="field"><span>${t("Date", "Date")}</span><input class="text-input" id="veDate" type="date" value="${esc(date || X.todayStr())}"></label>
    <div id="veListe">${ligne()}</div><button class="btn-secondary" id="vePlus" type="button">${t("+ Un autre article", "+ Another item")}</button>
    <p><b id="veTotal"></b></p><p class="settings-hint" id="veGain"></p>
    <p class="bud-err" id="budErr"></p>
    <div class="bud-actions"><button class="btn-primary" id="veOk">${t("Enregistrer", "Save")}</button><button class="btn-secondary" data-bud-x>${t("Annuler", "Cancel")}</button></div>`);
  m.classList.add("ret-fen");
  const lire = () => [...m.querySelectorAll("[data-vl]")].map((r) => ({ r, articleId: r.querySelector("[data-va]").value, qte: num(r.querySelector("[data-vq]").value), somme: Math.round(num(r.querySelector("[data-vs]").value)) }));
  const maj = () => {
    const l = lire(), connus = l.filter((x) => x.articleId && x.somme > 0 && x.qte > 0), total = l.reduce((q, x) => q + x.somme, 0);
    l.forEach((x) => { x.r.querySelector("[data-vr]").textContent = phraseReste(x.articleId, x.qte); });
    m.querySelector("#veTotal").textContent = t("Total de la vente : ", "Sale total: ") + money(total);
    m.querySelector("#veCredit").hidden = m.querySelector("#veCaisse").value !== "__credit";
    m.querySelector("#veAjout").textContent = phraseClient(a.id, m.querySelector("#veClient").value, total);
    const cout = connus.reduce((q, x) => q + coutDe(x.articleId, x.qte), 0), vendu = connus.reduce((q, x) => q + x.somme, 0);
    m.querySelector("#veGain").textContent = connus.length ? t("Cette marchandise t'a coûté ", "These goods cost you ") + money(cout) + (vendu >= cout ? t(" : tu gagnes ", ": you gain ") + money(vendu - cout) : t(" : tu perds ", ": you lose ") + money(cout - vendu)) : "";
  };
  const seul = m.querySelector("[data-vs]"); if (montant > 0) seul.value = Math.round(montant);
  maj(); m.addEventListener("input", maj); m.addEventListener("change", maj);
  m.querySelector("#vePlus").addEventListener("click", () => { m.querySelector("#veListe").insertAdjacentHTML("beforeend", ligne()); maj(); });
  m.querySelector("#veOk").addEventListener("click", async () => {
    const l = lire().filter((x) => x.qte || x.somme), err = m.querySelector("#budErr");
    if (!l.length || !l.every((x) => x.somme > 0 && (!x.articleId || x.qte > 0))) { err.textContent = t("Pour chaque article : quantité et somme.", "For each item: quantity and amount."); return; }
    if (l.some((x) => x.articleId === "?")) { err.textContent = t("Choisis l'article vendu.", "Choose the item sold."); return; }
    const aCredit = m.querySelector("#veCaisse").value === "__credit", client = m.querySelector("#veClient").value.trim();
    if (aCredit && !client) { err.textContent = t("Écris le nom du client.", "Write the customer name."); return; }
    m.querySelector("#veOk").disabled = true;
    if (aCredit) {   // vente à crédit : le stock sort, aucun argent n'entre, la somme s'inscrit chez le client
      const ref = "vc_" + Date.now() + "_" + alea5(), total = l.reduce((q, x) => q + x.somme, 0);
      const cout = vendreStock(l.filter((x) => x.articleId), m.querySelector("#veDate").value || X.todayStr(), ref);
      if (cout === null) { err.textContent = t("Connexion en cours, réessaie.", "Still connecting, try again."); m.querySelector("#veOk").disabled = false; return; }
      ajouterCreance(a.id, client, total, m.querySelector("#veEch").value, cout, ref); sauver(); fermer(); X.rerender(); rendreActivite(); return;
    }
    const noms = l.map((x) => (article(x.articleId) || {}).nom).filter(Boolean).join(", ");
    const tx = { id: "tx_" + Date.now() + "_" + alea5(), type: "revenu", category: "Ventes", date: m.querySelector("#veDate").value || X.todayStr(), note: noms.slice(0, 80), amount: l.reduce((q, x) => q + x.somme, 0), compte: m.querySelector("#veCaisse").value };
    const cout = vendreStock(l.filter((x) => x.articleId), tx.date, tx.id);
    if (cout === null) { err.textContent = t("Connexion en cours, réessaie.", "Still connecting, try again."); m.querySelector("#veOk").disabled = false; return; }
    if (cout) tx.coutStock = cout;   // figé sur le mouvement : bénéfice et dîme le lisent là
    await X.ajouterMouvement(tx); fermer(); X.rerender(); rendreActivite();
  });
}
/* Dictée dans l'espace activité : un achat de stock dicté entre vraiment dans le stock (même geste que la fenêtre « Achat de stock »). */
export function ouvrirDicteeActivite() {
  const acts = vivesActs().filter((a) => !activiteSel() || a.id === activiteSel().id); if (!acts.length) return;
  const m = ouvrir(`${entete(t("🎤 Dicter pour mon activité", "🎤 Dictate for my business"))}
    ${acts.length > 1 ? `<label class="field"><span>${t("Activité", "Business")}</span><select id="daAct">${acts.map((a) => `<option value="${esc(a.id)}">${esc(a.nom)}</option>`).join("")}</select></label>` : ""}
    <p class="settings-hint">${t("Touche la zone, puis le micro 🎤 de ton clavier. Exemple : « J'ai acheté 100 cahiers pour 50 000 et j'ai payé le transport 1 000. »", "Tap the box, then your keyboard microphone 🎤. Dictation is understood best in French.")}</p>
    <textarea id="daTexte" rows="4" class="text-input"></textarea>
    <button type="button" class="btn-primary full" id="daLire">${t("Analyser", "Analyse")}</button>
    <div id="daListe"></div><p class="bud-err" id="budErr"></p>
    <button type="button" class="btn-primary full" id="daOk" hidden>${t("Enregistrer", "Save")}</button>`);
  m.classList.add("ret-fen");
  const q = (s) => m.querySelector(s), act = () => { const s = q("#daAct"); return s ? acts.find((a) => a.id === s.value) : acts[0]; };
  let lignes = [];
  const genres = () => { const c = CATS_MODELE[modeleDe(act())]; return [...c.depense, ...c.revenu]; };
  const estStock = (c) => CATS_STOCK.includes(c);
  const estVente = (c) => c === "Ventes" && articlesVendables(act().id).length > 0;
  const racine = (n) => cleNom(n).split(" ").map((w) => w.replace(/[sx]$/, "")).join(" ");
  const trouver = (nom) => (articlesVendables(act().id).find((a) => racine(a.nom) === racine(nom)) || {}).id || "";
  const rendre = () => {
    const cs = caissesOuvertes(act()), champ = (f, v, ph, num) => `<input class="text-input" data-f="${f}" value="${esc(String(v || ""))}" placeholder="${ph}" aria-label="${ph}"${num ? ' type="number" inputmode="decimal" min="0"' : ""}>`;
    q("#daListe").innerHTML = lignes.map((l, i) => `<div class="act-ligne" data-i="${i}"><select class="text-input" data-f="categorie">${genres().map((c) => `<option${c === l.categorie ? " selected" : ""}>${esc(c)}</option>`).join("")}</select>
      ${estVente(l.categorie) ? `<select class="text-input" data-f="article" aria-label="${t("Article vendu", "Item sold")}">${optionsArticles(articlesVendables(act().id), l.article)}</select>` : ""}
      ${estVente(l.categorie) && l.article ? `${champ("qte", l.qte, t("Quantité", "Quantity"), 1)}<p class="settings-hint">${esc(phraseReste(l.article, num(l.qte)))}</p>` : champ("nom", l.nom, estStock(l.categorie) ? t("Article", "Item") : t("Détail", "Detail"))}
      ${estStock(l.categorie) ? `<div class="st-duo">${champ("qte", l.qte, t("Quantité", "Quantity"), 1)}${champ("unite", l.unite, t("Unité", "Unit"))}</div>` : ""}
      ${champ("somme", l.somme, t("Somme", "Amount"), 1)}
      <select class="text-input" data-f="compte" aria-label="${t("Caisse", "Till")}">${cs.map((c) => `<option value="${esc(c.id)}"${c.id === l.compte ? " selected" : ""}>${esc(libCaisse(c))}</option>`).join("")}${estStock(l.categorie) || estVente(l.categorie) ? `<option value="__credit"${l.compte === "__credit" ? " selected" : ""}>${estStock(l.categorie) ? t("Je paierai plus tard (à crédit)", "I will pay later (on credit)") : t("Le client paiera plus tard (à crédit)", "The customer will pay later (on credit)")}</option>` : ""}</select>
      ${estStock(l.categorie) && l.compte === "__credit" ? `${champ("four", l.four, t("Nom du fournisseur", "Supplier name"))}<p class="settings-hint" data-ajout></p><label class="field"><span>${t("Échéance (facultatif)", "Due date (optional)")}</span><input class="text-input" type="date" data-f="ech" value="${esc(l.ech || "")}"></label>` : ""}
      ${estVente(l.categorie) && l.compte === "__credit" ? `${champ("client", l.client, t("Nom du client", "Customer name"))}<p class="settings-hint" data-ajout></p><label class="field"><span>${t("Échéance (facultatif)", "Due date (optional)")}</span><input class="text-input" type="date" data-f="ech" value="${esc(l.ech || "")}"></label>` : ""}
      <button type="button" class="link-btn" data-oter="${i}">${t("Enlever", "Remove")}</button></div>`).join("");
    q("#daListe").querySelectorAll('[data-f="four"]').forEach((e) => e.setAttribute("list", "daFours"));
    q("#daListe").insertAdjacentHTML("beforeend", `<datalist id="daFours">${nomsFournisseurs(act().id)}</datalist>`);
    q("#daListe").querySelectorAll('[data-f="client"]').forEach((e) => e.setAttribute("list", "daClients"));
    q("#daListe").insertAdjacentHTML("beforeend", `<datalist id="daClients">${nomsClients(act().id)}</datalist>`);
    majAjouts();
    q("#daOk").hidden = !lignes.length;
  };
  const majAjouts = () => {
    const vu = {};
    lignes.forEach((l, i) => {
      const p = q(`[data-i="${i}"] [data-ajout]`); if (!p) return;
      const vente = estVente(l.categorie), nom = vente ? l.client : l.four, k = cleNom(nom), cle = (vente ? "c:" : "f:") + k, somme = Math.round(num(l.somme));
      p.textContent = k ? (vente ? phraseClient : phraseAjout)(act().id, nom, somme, vu[cle] || 0) : ""; vu[cle] = (vu[cle] || 0) + somme;
    });
  };
  const analyser = () => {
    const a = act(), cs = caissesOuvertes(a), mm = cs.find((c) => c.role === "momo");
    lignes = analyserActivite(q("#daTexte").value, { aujourdhui: new Date(X.todayStr() + "T12:00:00"), modele: modeleDe(a) }).map((l) => ({ ...l, compte: l.credit && (estStock(l.categorie) || estVente(l.categorie)) ? "__credit" : ((l.momo && mm) || cs[0] || {}).id, article: l.categorie === "Ventes" ? trouver(l.nom) : "" }));
    q("#budErr").textContent = lignes.length ? "" : t("Je n'ai trouvé aucune somme.", "I found no amount.");
    rendre();
  };
  q("#daLire").addEventListener("click", analyser);
  m.addEventListener("input", (e) => { const r = e.target.closest("[data-i]"), f = e.target.dataset.f; if (r && f) { lignes[r.dataset.i][f] = e.target.value; majAjouts(); } });
  m.addEventListener("change", (e) => { if (e.target.id === "daAct" && lignes.length) analyser(); else if (["categorie", "compte", "article", "qte"].includes(e.target.dataset.f)) { const r = e.target.closest("[data-i]"); if (r && e.target.dataset.f === "categorie") lignes[r.dataset.i].article = e.target.value === "Ventes" ? trouver(lignes[r.dataset.i].nom) : ""; rendre(); } });
  m.addEventListener("click", (e) => { const b = e.target.closest("[data-oter]"); if (b) { lignes.splice(Number(b.dataset.oter), 1); rendre(); } });
  q("#daOk").addEventListener("click", async () => {
    const a = act(), err = q("#budErr");
    const l = lignes.map((x) => ({ ...x, nom: String(x.nom).trim(), somme: Math.round(num(x.somme)), qte: num(x.qte) }));
    if (l.some((x) => !(x.somme > 0) || (estStock(x.categorie) && !(x.nom && x.qte > 0)))) { err.textContent = t("Complète chaque ligne : somme (et article et quantité pour le stock).", "Complete each line: amount (and item and quantity for stock)."); return; }
    if (l.some((x) => estStock(x.categorie) && x.compte === "__credit" && !String(x.four || "").trim())) { err.textContent = t("Écris le nom du fournisseur.", "Write the supplier name."); return; }
    if (l.some((x) => estVente(x.categorie) && x.article && !(x.qte > 0))) { err.textContent = t("Écris la quantité vendue.", "Write the quantity sold."); return; }
    if (l.some((x) => estVente(x.categorie) && x.compte === "__credit" && !String(x.client || "").trim())) { err.textContent = t("Écris le nom du client.", "Write the customer name."); return; }
    q("#daOk").disabled = true;
    for (const x of l) {
      const tx = { id: "tx_" + Date.now() + "_" + alea5(), type: CATS_MODELE[modeleDe(a)].revenu.includes(x.categorie) ? "revenu" : "depense", category: x.categorie, date: x.date, note: x.nom, amount: x.somme, compte: x.compte };
      if (x.compte === "__credit" && estStock(x.categorie)) {   // à crédit : le stock monte, aucun argent ne sort
        if (!entrerStock(a.id, [{ nom: x.nom, qte: x.qte, unite: x.unite, somme: x.somme }], "achat", x.date)) { err.textContent = t("Connexion en cours, réessaie.", "Still connecting, try again."); q("#daOk").disabled = false; return; }
        ajouterDette(a.id, x.four, x.somme, x.ech, true); sauver(); lignes.shift(); continue;
      }
      if (x.compte === "__credit" && estVente(x.categorie)) {   // vente à crédit
        const ref = "vc_" + Date.now() + "_" + alea5(), cout = x.article ? vendreStock([{ articleId: x.article, qte: x.qte, somme: x.somme }], x.date, ref) : 0;
        if (cout === null) { err.textContent = t("Connexion en cours, réessaie.", "Still connecting, try again."); q("#daOk").disabled = false; return; }
        ajouterCreance(a.id, x.client, x.somme, x.ech, cout, ref); sauver(); lignes.shift(); continue;
      }
      if (x.compte === "__credit") tx.compte = caissesOuvertes(a)[0].id;
      if (estStock(x.categorie)) {
        tx.stock = true;
        if (!entrerStock(a.id, [{ nom: x.nom, qte: x.qte, unite: x.unite, somme: x.somme }], "achat", x.date, tx.id)) { err.textContent = t("Connexion en cours, réessaie.", "Still connecting, try again."); q("#daOk").disabled = false; return; }
      }
      if (estVente(x.categorie) && x.article) {
        tx.note = article(x.article).nom;
        const cout = vendreStock([{ articleId: x.article, qte: x.qte, somme: x.somme }], x.date, tx.id);
        if (cout === null) { err.textContent = t("Connexion en cours, réessaie.", "Still connecting, try again."); q("#daOk").disabled = false; return; }
        if (cout) tx.coutStock = cout;
      }
      await X.ajouterMouvement(tx);
      lignes.shift();   // déjà enregistrée : jamais deux fois si on réessaie
    }
    fermer(); X.rerender(); rendreActivite();
  });
}
function ouvrirArticle(id) {
  const a = article(id); if (!a) return;
  const m = ouvrir(`${entete(t("Corriger un article", "Fix an item"))}
    <label class="field"><span>${t("Nom", "Name")}</span><input class="text-input" id="arNom" value="${esc(a.nom)}"></label>
    <label class="field"><span>${t("Unité", "Unit")}</span><input class="text-input" id="arU" value="${esc(a.unite)}"></label>
    <label class="field"><span>${t("Quantité en stock", "Quantity in stock")}</span><input class="text-input" id="arQ" type="number" inputmode="decimal" value="${a.qte}"></label>
    <label class="field"><span>${t("Ce que ce stock a coûté", "What this stock cost")}</span><input class="text-input" id="arV" type="number" inputmode="numeric" min="0" value="${a.valeur}"></label>
    <label class="field"><span>${t("M'avertir quand il en reste (facultatif)", "Warn me when this many are left (optional)")}</span><input class="text-input" id="arS" type="number" inputmode="decimal" min="0" value="${a.seuil || ""}"></label>
    <div class="bud-actions"><button class="btn-primary" id="arOk">${t("Enregistrer", "Save")}</button><button class="btn-secondary" data-bud-x>${t("Annuler", "Cancel")}</button></div>
    <button class="link-btn" id="arSup" type="button">${t("Ajouté par erreur : supprimer", "Added by mistake: delete")}</button>`);
  m.querySelector("#arOk").addEventListener("click", () => { corrigerArticle(id, { nom: m.querySelector("#arNom").value.trim() || a.nom, unite: m.querySelector("#arU").value.trim(), qte: num(m.querySelector("#arQ").value), valeur: Math.max(0, Math.round(num(m.querySelector("#arV").value))), seuil: Math.max(0, num(m.querySelector("#arS").value)) }); fermer(); });
  m.querySelector("#arSup").addEventListener("click", () => { if (confirm(t("Supprimer cet article du stock ? L'argent déjà noté ne change pas.", "Delete this item from stock? Recorded money does not change."))) { supprimerArticle(id); fermer(); } });
}

/* Bouton « Matériel » ou « Stock » de l'écran Stock et matériel : même geste que « + Mouvement », deux choix. */
function ouvrirChoix(genre) {
  const mat = genre === "materiel";
  const m = ouvrir(`${entete(mat ? t("Matériel", "Equipment") : t("Stock", "Stock"))}
    <p class="settings-hint">${mat ? t("Un achat sort de la caisse sans toucher au bénéfice. Ce que tu as déjà ne coûte rien.", "A purchase leaves the till without touching profit. What you already own costs nothing.") : t("Un achat fait monter ton stock sans toucher au bénéfice. Ce que tu as déjà ne coûte rien.", "A purchase raises your stock without touching profit. What you already own costs nothing.")}</p>
    <button type="button" class="btn-primary st-bouton" data-ch="achat">${mat ? t("J'achète du matériel", "I buy equipment") : t("J'achète du stock", "I buy stock")}</button>
    <button type="button" class="btn-secondary st-bouton" data-ch="deja">${t("Ajouter ce que j'ai déjà", "Add what I already have")}</button>`);
  m.addEventListener("click", (e) => {
    const b = e.target.closest("[data-ch]"); if (!b) return;
    fermer();
    setTimeout(() => { if (b.dataset.ch === "deja") ouvrirDeja(null, mat ? "mat" : "stock"); else if (mat) ouvrirAchatMateriel(); else ouvrirAchat(); }, 60);
  });
}
/* Achat de matériel : l'argent sort de la caisse choisie ; ce n'est pas une charge (voir noterAchats). */
function ouvrirAchatMateriel() {
  const acts = vivesActs().filter((a) => !activiteSel() || a.id === activiteSel().id); if (!acts.length) return;
  const m = ouvrir(`${entete(t("Achat de matériel", "Buy equipment"))}
    ${acts.length > 1 ? `<label class="field"><span>${t("Activité", "Business")}</span><select id="amAct">${acts.map((a) => `<option value="${esc(a.id)}">${esc(a.nom)}</option>`).join("")}</select></label>` : ""}
    <label class="field"><span>${t("Nom du matériel", "Name of the equipment")}</span><input class="text-input" id="amNom" maxlength="60" placeholder="${t("Nom (ex. Machine à coudre)", "Name (e.g. Sewing machine)")}"></label>
    <label class="field"><span>${t("Somme payée", "Amount paid")}</span><input class="text-input" id="amSom" type="number" inputmode="numeric" min="0"></label>
    <label class="field"><span>${t("Payé avec", "Paid from")}</span><select id="amCaisse"></select></label>
    <p class="bud-err" id="budErr"></p>
    <div class="bud-actions"><button class="btn-primary" id="amOk">${t("Enregistrer", "Save")}</button><button class="btn-secondary" data-bud-x>${t("Annuler", "Cancel")}</button></div>`);
  m.classList.add("ret-fen");
  const act = () => { const s = m.querySelector("#amAct"); return s ? acts.find((a) => a.id === s.value) : acts[0]; };
  const caisses = () => { m.querySelector("#amCaisse").innerHTML = caissesOuvertes(act()).map((c) => `<option value="${esc(c.id)}">${esc(libCaisse(c))}</option>`).join(""); };
  caisses(); const s = m.querySelector("#amAct"); if (s) s.addEventListener("change", caisses);
  m.querySelector("#amOk").addEventListener("click", async () => {
    const nom = m.querySelector("#amNom").value.trim(), somme = Math.round(num(m.querySelector("#amSom").value)), err = m.querySelector("#budErr");
    if (!nom || !(somme > 0)) { err.textContent = t("Écris le nom et la somme payée.", "Write the name and the amount paid."); return; }
    m.querySelector("#amOk").disabled = true;
    await X.ajouterMouvement({ id: "tx_" + Date.now() + "_" + Math.random().toString(36).slice(2, 7), type: "depense", category: CAT_MATERIEL, date: X.todayStr(), note: nom, amount: somme, compte: m.querySelector("#amCaisse").value });
    fermer(); X.rerender(); rendreActivite();
  });
}
/* Ce qu'on possède déjà : aucune sortie de caisse, bénéfice inchangé. actIds : les activités proposées ; onglet : « stock » ou « mat ».
   Deux onglets (Marchandises ou matières | Matériel) : enregistrer un onglet ne fait pas perdre ce qui est écrit dans l'autre. */
function ouvrirDeja(actIds, onglet) {
  const acts = vivesActs().filter((a) => actIds ? actIds.includes(a.id) : (!activiteSel() || a.id === activiteSel().id)); if (!acts.length) return;
  const ligne = () => `<div class="act-ligne" data-dl><input class="text-input" data-dn maxlength="60" placeholder="${t("Nom (ex. Machine à coudre)", "Name (e.g. Sewing machine)")}"><input class="text-input" data-dv type="number" inputmode="numeric" min="0" placeholder="${t("Ce que ça vaut aujourd'hui", "What it is worth today")}"></div>`;
  const m = ouvrir(`${entete(t("Ajouter ce que j'ai déjà", "Add what I already have"))}
    <p class="settings-hint">${t("Ce que tu possèdes déjà. Aucun argent ne sort de la caisse et le bénéfice ne change pas.", "What you already own. No money leaves the till and profit does not change.")}</p>
    ${acts.length > 1 ? `<label class="field"><span>${t("Activité", "Business")}</span><select id="djAct">${acts.map((a) => `<option value="${esc(a.id)}">${esc(a.nom)}</option>`).join("")}</select></label>` : ""}
    <div class="st-onglets"><button type="button" class="st-onglet" data-dj-tab="stock">${t("Marchandises ou matières", "Goods or supplies")}</button><button type="button" class="st-onglet" data-dj-tab="mat">${t("Matériel", "Equipment")}</button></div>
    <div id="djStock"><div id="djArts">${ligneStock()}</div><button class="btn-secondary" id="djPlusS" type="button">${t("+ Un autre article", "+ Another item")}</button></div>
    <div id="djMat"><div id="djListe">${ligne()}</div><button class="btn-secondary" id="djPlus" type="button">${t("+ Une autre chose", "+ Another item")}</button></div>
    <p class="bud-err" id="budErr"></p><p class="settings-hint" id="djInfo"></p>
    <div class="bud-actions"><button class="btn-primary" id="djOk">${t("Enregistrer", "Save")}</button><button class="btn-secondary" data-bud-x>${t("Plus tard", "Later")}</button></div>`);
  m.classList.add("ret-fen");
  const choisie = () => { const s = m.querySelector("#djAct"); return s ? acts.find((a) => a.id === s.value) : acts[0]; };
  const momo = () => modeleDe(choisie()) === "momo";
  let tab = onglet === "mat" ? "mat" : "stock";
  const montrer = (x) => {
    tab = momo() ? "mat" : x;
    m.querySelector("#djStock").hidden = tab !== "stock"; m.querySelector("#djMat").hidden = tab !== "mat";
    m.querySelector('[data-dj-tab="stock"]').hidden = momo();
    m.querySelectorAll("[data-dj-tab]").forEach((b) => b.classList.toggle("on", b.dataset.djTab === tab));
    m.querySelector("#budErr").textContent = "";
  };
  const lireMat = () => [...m.querySelectorAll("#djListe [data-dl]")].map((r) => ({ nom: r.querySelector("[data-dn]").value.trim(), valeur: Math.round(num(r.querySelector("[data-dv]").value)) })).filter((x) => x.nom || x.valeur);
  const lireArts = () => lireStock(m.querySelector("#djStock"));
  montrer(tab);
  m.addEventListener("click", (e) => { const b = e.target.closest("[data-dj-tab]"); if (b) { m.querySelector("#djInfo").textContent = ""; montrer(b.dataset.djTab); } });
  m.addEventListener("change", (e) => { if (e.target.id === "djAct") montrer(tab); });
  m.querySelector("#djPlusS").addEventListener("click", () => m.querySelector("#djArts").insertAdjacentHTML("beforeend", ligneStock()));
  m.querySelector("#djPlus").addEventListener("click", () => m.querySelector("#djListe").insertAdjacentHTML("beforeend", ligne()));
  m.querySelector("#djOk").addEventListener("click", () => {
    const err = m.querySelector("#budErr"), aid = choisie().id, d = X.todayStr();
    if (tab === "stock") {
      const ls = lireArts();
      if (!ls.length || !stockValide(ls)) { err.textContent = t("Pour chaque article : nom, quantité et somme.", "For each item: name, quantity and total."); return; }
      if (!entrerStock(aid, ls, "depart", d)) { err.textContent = t("Connexion en cours, réessaie dans un instant.", "Still connecting, try again in a moment."); return; }
      m.querySelector("#djArts").innerHTML = ligneStock();
    } else {
      const l = lireMat();
      if (!l.length || l.some((x) => !x.nom || !(x.valeur > 0))) { err.textContent = t("Écris le nom et la valeur de chaque chose.", "Write the name and value of each item."); return; }
      if (!ajouterDeja(aid, l, d)) { err.textContent = t("Connexion en cours, réessaie dans un instant.", "Still connecting, try again in a moment."); return; }
      m.querySelector("#djListe").innerHTML = ligne();
    }
    const autre = tab === "stock" ? lireMat().length : (momo() ? 0 : lireArts().length);   // l'autre onglet contient-il encore du texte ?
    if (!autre) { fermer(); return; }
    const info = tab === "stock" ? t("Marchandises enregistrées. Il reste le matériel à enregistrer.", "Goods saved. The equipment is still to save.") : t("Matériel enregistré. Il reste les marchandises à enregistrer.", "Equipment saved. The goods are still to save.");
    montrer(tab === "stock" ? "mat" : "stock"); m.querySelector("#djInfo").textContent = info;
  });
}
/* Bloc « vente » : prix, puis où va l'argent (argent personnel, ou réinvesti dans une activité, puis sa caisse). sauf : l'activité qu'on retire. */
const optCaisses = (l, lib) => l.map((c) => `<option value="${esc(c.id)}">${esc(lib(c))}</option>`).join("");
const caissesOuvertes = (a) => caissesDe(a).map((id) => B.comptes.find((c) => c.id === id)).filter((c) => c && !c.archive);
function blocVente(sauf) {
  const pers = B.comptes.filter((c) => c.type !== "activite" && !c.archive), acts = vivesActs().filter((a) => a.id !== sauf);
  return `<div class="vente" hidden><label>${t("Prix de vente", "Sale price")}<input class="text-input" data-v-prix type="number" inputmode="numeric" min="0"></label>
    <label>${t("Où va l'argent ?", "Where does the money go?")}<select class="text-input" data-v-dest>${pers.length ? `<option value="perso">${t("Dans mon argent personnel", "To my personal money")}</option>` : ""}${acts.length ? `<option value="act">${t("Réinvesti dans une activité", "Reinvested in a business")}</option>` : ""}</select></label>
    <label data-v-bperso>${t("Dans quoi ?", "Into what?")}<select class="text-input" data-v-perso>${optCaisses(pers, (c) => c.nom)}</select></label>
    <label data-v-bact>${t("Quelle activité ?", "Which business?")}<select class="text-input" data-v-act>${acts.map((a) => `<option value="${esc(a.id)}">${esc(a.nom)}</option>`).join("")}</select></label>
    <label data-v-bact>${t("Dans quelle caisse ?", "Which till?")}<select class="text-input" data-v-caisse></select></label></div>`;
}
function majVente(v) {
  const dest = v.querySelector("[data-v-dest]").value, a = vivesActs().find((x) => x.id === v.querySelector("[data-v-act]").value), s = v.querySelector("[data-v-caisse]"), garde = s.value;
  v.querySelector("[data-v-bperso]").hidden = dest !== "perso";
  v.querySelectorAll("[data-v-bact]").forEach((e) => { e.hidden = dest !== "act"; });
  s.innerHTML = a ? optCaisses(caissesOuvertes(a), libCaisse) : "";
  if ([...s.options].some((o) => o.value === garde)) s.value = garde;
}
const lireVente = (v) => ({ prix: Math.round(num(v.querySelector("[data-v-prix]").value)), lieu: v.querySelector(v.querySelector("[data-v-dest]").value === "act" ? "[data-v-caisse]" : "[data-v-perso]").value });
/* Vente : l'argent entre à l'endroit choisi ; ni bénéfice ni revenu (une chose qu'on avait devient de l'argent). */
async function vendreMateriel(id, prix, compte) {
  const x = materiel(id), tx = { id: "tx_" + Date.now() + "_" + Math.random().toString(36).slice(2, 7), type: "revenu", category: CAT_VENTE_MAT, date: X.todayStr(), note: t("Vente : ", "Sale: ") + x.nom, amount: prix, compte };
  await X.ajouterMouvement(tx);
  modifierMateriel(id, { etat: "vendu", prix, txVente: tx.id, dateVente: tx.date, detache: true });
}
function ouvrirMateriel(id) {
  const x = materiel(id); if (!x) return;
  const opt = (v, lib, cour) => `<option value="${esc(v)}"${cour === v ? " selected" : ""}>${lib}</option>`;
  if (x.etat === "vendu") { ouvrir(`${entete(esc(x.nom))}<p>${t("Vendu : ", "Sold: ")}${money(x.prix)}</p><p class="settings-hint">${t("Pour annuler la vente, supprime-la dans les mouvements.", "To cancel the sale, delete it in the movements.")}</p>`); return; }
  const m = ouvrir(`${entete(t("Modifier le matériel", "Edit equipment"))}
    <label class="field"><span>${t("Nom", "Name")}</span><input class="text-input" id="mtNom" maxlength="60" value="${esc(x.nom)}"></label>
    <label class="field"><span>${t("Valeur estimée", "Estimated value")}</span><input class="text-input" id="mtVal" type="number" inputmode="numeric" min="0" value="${x.valeur}"></label>
    <label class="field"><span>${t("Appartient à", "Belongs to")}</span><select id="mtAct">${opt("", t("Aucune activité : je le garde", "No business: I keep it"), x.actId)}${vivesActs().map((a) => opt(a.id, esc(a.nom), x.actId)).join("")}</select></label>
    <label class="field"><span>${t("État", "State")}</span><select id="mtEtat">${opt("service", t("En service", "In use"), x.etat)}${opt("panne", t("En panne", "Broken down"), x.etat)}${opt("hors", t("Je ne l'ai plus (donné, jeté, perdu)", "I no longer have it"), x.etat)}${opt("vendu", t("Je l'ai vendu", "I sold it"), x.etat)}</select></label>
    ${blocVente()}
    <p class="bud-err" id="budErr"></p>
    <div class="bud-actions"><button class="btn-primary" id="mtOk">${t("Enregistrer", "Save")}</button><button class="btn-secondary" data-bud-x>${t("Annuler", "Cancel")}</button></div>
    ${x.txId ? `<p class="settings-hint">${t("Achat noté par erreur ? Supprime-le dans « Mouvements ».", "Recorded by mistake? Delete it in “Movements”.")}</p>` : `<button class="link-btn" id="mtSup" type="button">${t("Ajouté par erreur : supprimer", "Added by mistake: delete")}</button>`}`);
  m.classList.add("ret-fen");
  const etat = m.querySelector("#mtEtat"), v = m.querySelector(".vente");
  const majEtat = () => { v.hidden = etat.value !== "vendu"; m.querySelector("#mtAct").closest("label").hidden = etat.value === "vendu" || etat.value === "hors"; majVente(v); };
  m.addEventListener("change", majEtat); majEtat();
  m.querySelector("#mtOk").addEventListener("click", async () => {
    const actId = m.querySelector("#mtAct").value, champs = { nom: m.querySelector("#mtNom").value.trim() || x.nom, valeur: Math.max(0, Math.round(num(m.querySelector("#mtVal").value))), actId };
    if (actId !== x.actId) champs.detache = true;
    if (etat.value === "vendu") {
      const { prix, lieu } = lireVente(v);
      if (!(prix > 0 && lieu)) { m.querySelector("#budErr").textContent = t("Écris le prix de vente.", "Write the sale price."); return; }
      m.querySelector("#mtOk").disabled = true; modifierMateriel(id, champs, X.todayStr()); await vendreMateriel(id, prix, lieu);
    } else modifierMateriel(id, { ...champs, etat: etat.value }, X.todayStr());
    fermer(); X.rerender(); rendreActivite();
  });
  const sup = m.querySelector("#mtSup"); if (sup) sup.addEventListener("click", () => { supprimerMateriel(id); fermer(); });
}

/* Déplacer de l'argent d'un endroit à l'autre (retrait, dépôt, envoi Mobile Money) : le total ne change pas. */
function ouvrirVirement() {
  const pers = B.comptes.filter((c) => c.type !== "activite");
  if (pers.length < 2) return;
  const opts = (sel) => pers.map((c) => `<option value="${esc(c.id)}"${c.id === sel ? " selected" : ""}>${esc(c.nom)}</option>`).join("");
  const sol = soldesParCompte();
  const m = ouvrir(`${entete(t("Déplacer de l'argent", "Move money"))}
    <p class="settings-hint">${t("Pour un retrait, un dépôt ou un transfert Mobile Money : ton total ne change pas, seul l'endroit change.", "For a withdrawal, a deposit or a Mobile Money transfer: your total does not change, only the place does.")} ${t("Tu le retrouveras dans « Mouvements ».", "You will find it in “Movements”.")}</p>
    <label class="field"><span>${t("Depuis", "From")}</span><select id="virDe">${opts(pers[1].id)}</select></label>
    <label class="field"><span>${t("Vers", "To")}</span><select id="virVers">${opts(pers[0].id)}</select></label>
    <label class="field"><span>${t("Montant", "Amount")}</span><input class="text-input" id="virMt" type="number" inputmode="numeric" min="0" placeholder="0"></label>
    <p class="settings-hint" id="virInfo"></p><p class="bud-err" id="budErr"></p>
    <div class="bud-actions"><button class="btn-primary" id="virOk">${t("Enregistrer", "Save")}</button><button class="btn-secondary" data-bud-x>${t("Annuler", "Cancel")}</button></div>`);
  const info = () => { const id = m.querySelector("#virDe").value; m.querySelector("#virInfo").textContent = t("Dans ", "In ") + nomCompte(id) + " : " + money(sol[id] || 0); };
  m.querySelector("#virDe").addEventListener("change", info); info();
  m.querySelector("#virOk").addEventListener("click", () => {
    const de = m.querySelector("#virDe").value, vers = m.querySelector("#virVers").value, mt = Math.round(num(m.querySelector("#virMt").value));
    if (de === vers) { m.querySelector("#budErr").textContent = t("Choisis deux endroits différents.", "Choose two different places."); return; }
    if (!mt) { m.querySelector("#budErr").textContent = t("Écris le montant.", "Write the amount."); return; }
    B.virements.push({ id: "vir_" + Date.now() + "_" + Math.random().toString(36).slice(2, 5), date: X.todayStr(), ts: Date.now(), de, vers, montant: mt });
    sauver(); fermer(); X.rerender();
  });
}

/* ============================================================
   « JE ME PAIE » (étape J2 du chantier Finance, voir CHANTIER-FINANCE.md)
   Seul pont entre l'argent de l'activité et l'argent personnel : l'argent sort d'un endroit « Activité » (sortie de l'activité,
   hors bénéfice) et entre dans un endroit personnel comme un REVENU personnel normal (catégorie « Je me paie »).
   Les deux mouvements portent le même champ « paie » : supprimer l'un supprime l'autre (voir deleteTx dans app.js).
   ============================================================ */
export const CAT_PAIE = "Je me paie";
export const CAT_APPORT_PERSO = "Apport à mon activité", CAT_APPORT_ACT = "Apport du propriétaire";
export const CAT_REPRISE_PERSO = "Reprise de mon apport", CAT_REPRISE_ACT = "Reprise par le propriétaire";   // paire inverse : mon argent de départ qui revient (ni revenu, ni dîme, ni perte de l'activité)
const CAT_MATERIEL = "Achat de matériel", CAT_VENTE_MAT = "Vente de matériel";
const HORS_SORTIE = [CAT_PAIE, CAT_REPRISE_ACT];
const HORS_BENEF = [CAT_PAIE, CAT_REPRISE_ACT, CAT_MATERIEL];
const CATS_STOCK = ["Achats de stock", "Matières et fournitures"];
/* N4 : sorties de stock sans argent (mouvement à 0). « Paie en marchandise » est un revenu personnel (il compte pour la dîme), aussitôt consommé. */
const CAT_USAGE = "Stock utilisé", CAT_PERTE = "Stock perdu", CAT_MAISON = "Pris pour la maison", CAT_PAIE_NATURE = "Paie en marchandise";
const CAT_CONSO_NATURE = "Marchandise pour la maison";
const coutVendu = (l) => l.reduce((s, x) => s + (x.coutStock || 0), 0);   // N3/N4 : coût du stock sorti (vendu, utilisé, perdu, jamais payé)
const libCout = (l) => (l.some((x) => x.coutStock && x.type === "depense") ? t("Coût du stock sorti (vendu, utilisé, perdu, inventaire)", "Cost of stock out (sold, used, lost, count)") : t("Coût de la marchandise vendue", "Cost of goods sold"));
const horsBenef = (x) => HORS_BENEF.includes(x.category) || !!x.stock;   // x.stock : achat entré en stock, figé sur le mouvement   // le matériel sort de la caisse mais n'est pas une charge   // paire liée (champ « paie ») : sortie de mon argent + entrée dans la caisse, jamais un gain ni une dépense de vie courante
const peutMePayer = () => B.comptes.some((c) => c.type === "activite" && !c.archive) && B.comptes.some((c) => c.type !== "activite");
function ouvrirJePaie() {
  if (!peutMePayer()) return;
  const act = B.comptes.filter((c) => c.type === "activite" && !c.archive), pers = B.comptes.filter((c) => c.type !== "activite"), sol = soldesParCompte();
  const opts = (l) => l.map((c) => `<option value="${esc(c.id)}">${esc(c.nom)}</option>`).join("");
  const m = ouvrir(`${entete(t("Je me paie", "Pay myself"))}
    <p class="settings-hint">${t("Tu prends de l'argent de ton activité pour toi. Ça compte comme un revenu personnel : il pourra être mis de côté pour la dîme et l'épargne.", "You take money from your business for yourself. It counts as personal income: it can be set aside for tithe and savings.")}</p>
    <label class="field"><span>${t("Pris dans (l'activité)", "Taken from (the business)")}</span><select id="paDe">${opts(act)}</select></label>
    <label class="field"><span>${t("Reçu sur (ton argent)", "Received on (your money)")}</span><select id="paVers">${opts(pers)}</select></label>
    <label class="field"><span>${t("Montant", "Amount")}</span><input class="text-input" id="paMt" type="number" inputmode="numeric" min="0" placeholder="0"></label>
    <label class="field"><span>${t("Date", "Date")}</span><input class="text-input" id="paDate" type="date" value="${X.todayStr()}"></label>
    <p class="settings-hint" id="paInfo"></p><p class="bud-err" id="budErr"></p>
    <div class="bud-actions"><button class="btn-primary" id="paOk">${t("Je me paie", "Pay myself")}</button><button class="btn-secondary" data-bud-x>${t("Annuler", "Cancel")}</button></div>`);
  const info = () => { const id = m.querySelector("#paDe").value, mt = Math.round(num(m.querySelector("#paMt").value)), v = sol[id] || 0; m.querySelector("#paInfo").textContent = t("Dans ", "In ") + nomCompte(id) + " : " + money(v) + (mt > v ? t(" — tu prends plus que ce que l'application voit dans cette caisse.", " — you are taking more than the app sees in this till.") : ""); };
  m.querySelector("#paDe").addEventListener("change", info); m.querySelector("#paMt").addEventListener("input", info); info();
  m.querySelector("#paOk").addEventListener("click", async () => {
    const de = m.querySelector("#paDe").value, vers = m.querySelector("#paVers").value, mt = Math.round(num(m.querySelector("#paMt").value)), date = m.querySelector("#paDate").value || X.todayStr();
    if (!mt) { m.querySelector("#budErr").textContent = t("Écris le montant.", "Write the amount."); return; }
    const ts = Date.now(), gid = "paie_" + ts + "_" + Math.random().toString(36).slice(2, 5), alea = () => Math.random().toString(36).slice(2, 7);
    const sortie = { id: "tx_" + ts + "_" + alea(), type: "depense", category: CAT_PAIE, date, note: t("Je me paie → ", "Pay myself → ") + nomCompte(vers), amount: mt, compte: de, paie: gid };
    const entree = { id: "tx_" + (ts + 1) + "_" + alea(), type: "revenu", category: CAT_PAIE, date, note: t("Je me paie (depuis ", "Pay myself (from ") + nomCompte(de) + ")", amount: mt, compte: vers, paie: gid };
    m.querySelector("#paOk").disabled = true;
    await X.ajouterMouvement(sortie); await X.ajouterMouvement(entree);
    memoriserCompte(vers); fermer();
    apresRevenu(entree);   // propose dîme / épargne / dettes, comme pour n'importe quel revenu
  });
}

/* ============================================================
   APPORT DANS MON ACTIVITÉ (étape O2 du chantier Finance)
   Mettre de l'argent personnel dans la caisse d'une activité. Deux mouvements liés (champ « paie », comme « Je me paie » : supprimer l'un supprime
   l'autre) : une sortie de l'argent personnel (« Apport à mon activité », hors vie courante) et une entrée dans la caisse (« Apport du propriétaire »,
   hors bénéfice). Ce n'est ni un revenu ni une dépense ordinaire : ça ne touche ni le bénéfice, ni la dîme, ni le voyant de la semaine.
   ============================================================ */
/* Fenêtres à deux options (comme « + Mouvement » : revenu / dépense) : la barre de « Mon activité » reste courte. */
function choixDeux(titre, intro, a, b) {
  const bt = (cls, id, lib, aide) => `<button class="${cls}" id="${id}" type="button" style="display:block;width:100%;margin:8px 0;text-align:center;">${lib}<small style="display:block;font-weight:400;opacity:.85;margin-top:2px;">${aide}</small></button>`;
  const m = ouvrir(`${entete(titre)}${intro ? `<p class="settings-hint">${intro}</p>` : ""}${bt("btn-primary", "chA", a.lib, a.aide)}${b ? bt("btn-secondary", "chB", b.lib, b.aide) : ""}<div class="bud-actions"><button class="btn-secondary" data-bud-x>${t("Fermer", "Close")}</button></div>`);
  m.querySelector("#chA").addEventListener("click", a.fn); if (b) m.querySelector("#chB").addEventListener("click", b.fn);
}
function ouvrirActivitesChoix() {
  choixDeux(t("Mes activités", "My businesses"), "", { lib: t("Ajouter une activité", "Add a business"), aide: t("Une nouvelle activité, avec sa caisse.", "A new business, with its till."), fn: () => ouvrirActivation() },
    vivesActs().length ? { lib: t("Retirer une activité", "Remove a business"), aide: t("Ranger ou supprimer une activité.", "Archive or delete a business."), fn: () => ouvrirRetrait() } : null);
}
function ouvrirApportChoix() {
  if (!peutMePayer()) return;
  choixDeux(t("Mon apport", "My capital"), t("Ton apport, c'est l'argent de départ que tu mets dans ton activité. Il reste à toi : tu peux le reprendre.", "Your capital is the starting money you put into your business. It stays yours: you can take it back."),
    { lib: t("Mettre de l'argent", "Put money in"), aide: t("De ton argent personnel vers la caisse de l'activité.", "From your own money to the business till."), fn: () => ouvrirApport() },
    { lib: t("Reprendre mon apport", "Take my capital back"), aide: t("Ton argent de départ revient chez toi, sans dîme.", "Your starting money comes back to you, no tithe."), fn: () => ouvrirReprise() });
}
/* Total de l'argent mis / repris, depuis le début (mouvements chargés depuis le 1er apport) ; actId vide = toutes les activités. */
let apportCharge = "";
function clesApport() {
  const d = B.apportDepuis || (B.situationRef ? String(B.situationRef.date).slice(0, 7) : C.moisDe(X.todayStr())), cles = [];
  for (let k = d, fin = C.moisDe(X.todayStr()); k <= fin && cles.length < 36; k = C.moisSuivant(k)) cles.push(k);
  return cles;
}
/* Tout est recalculé dans l'ordre des saisies, activité par activité : un apport rembourse d'abord ce que la personne doit (marchandise prise
   « à rendre »), seul le surplus est un apport qu'elle peut reprendre. Supprimer un mouvement recalcule donc tout. */
function totauxApport(actId) {
  const res = { mis: 0, repris: 0, enMarch: 0, rembourse: 0, du: 0, reste: 0 };
  (B.activites || []).filter((a) => !actId || a.id === actId).forEach((a) => {
    const ids = caissesDe(a), ev = [];
    D().transactions.forEach((x) => {
      if (!x.paie || !ids.includes(compteDe(x))) return;
      if (/^apport_/.test(x.paie) && x.category === CAT_APPORT_ACT) ev.push({ ts: tsDe(x), k: "mis", v: x.amount });
      else if (/^reprise_/.test(x.paie) && x.category === CAT_REPRISE_ACT) ev.push({ ts: tsDe(x), k: "repris", v: x.amount });
    });
    (B.prises || []).filter((p) => p.actId === a.id && p.mode !== "paie").forEach((p) => ev.push({ ts: p.ts, k: p.mode, v: p.valeur }));
    let dispo = 0, du = 0;
    ev.sort((x, y) => x.ts - y.ts).forEach((e) => {
      if (e.k === "mis") { const r = Math.min(e.v, du); du -= r; res.rembourse += r; res.mis += e.v; dispo += e.v - r; }
      else if (e.k === "repris") { res.repris += e.v; dispo -= e.v; }
      else if (e.k === "apport") { res.enMarch += e.v; dispo -= e.v; }
      else du += e.v;
    });
    res.du += du; res.reste += Math.max(0, dispo - du);
  });
  return res;
}
const duActivites = () => vivesActs().reduce((q, a) => q + totauxApport(a.id).du, 0);
/* Les apports des mois passés doivent être chargés pour savoir ce qui est remboursé. */
let priseCharge = "";
function chargerPrises() {
  if (!(B.prises || []).length) return;
  const cles = clesApport(); if (!cles.length || priseCharge === cles.join()) return;
  priseCharge = cles.join(); charger(cles).then(() => X.rerender());
}

/* Paie en marchandise : la part donnée (dîme, cadeau) est comptée comme donnée ; le reste est consommé à la maison. La somme reste égale à la paie : aucun argent ne bouge. */
const partsNature = (valeur, dime, cadeau) => [{ category: "Dîme", amount: dime }, { category: "Aide aux pauvres / Générosité", amount: cadeau }, { category: CAT_CONSO_NATURE, amount: valeur - dime - cadeau }].filter((p) => p.amount > 0);
/* « J'ai utilisé, perdu ou pris pour la maison » : le stock sort au prix d'achat, aucun argent ne bouge.
   Utilisé ou perdu : le coût réduit le bénéfice. Pris pour la maison : le bénéfice ne bouge pas, et la personne DOIT dire ce que c'est. */
function ouvrirSortie(actId) {
  const a = (B.activites || []).find((x) => x.id === actId); if (!a) return;
  const arts = articlesDe([a.id]).sort((x, y) => x.nom.localeCompare(y.nom)); if (!arts.length) return;
  const choix = (v, titre, aide) => `<label style="display:flex;gap:10px;align-items:flex-start;margin:10px 0;"><input type="radio" name="soMode" value="${v}" style="margin-top:4px;"><span><b>${titre}</b><small style="display:block;opacity:.8;">${aide}</small></span></label>`;
  const m = ouvrir(`${entete(t("Sortir du stock", "Take out of stock"))}
    <label class="field"><span>${t("Article", "Item")}</span><select class="text-input" id="soArt">${arts.map((x) => `<option value="${esc(x.id)}">${esc(x.nom)}</option>`).join("")}</select></label>
    <label class="field"><span>${t("Quantité", "Quantity")}</span><input class="text-input" id="soQte" type="number" inputmode="decimal" min="0"></label>
    <p class="settings-hint" id="soInfo"></p>
    <label class="field"><span>${t("Pourquoi ?", "Why?")}</span><select class="text-input" id="soMotif"><option value="">${t("Choisis…", "Choose…")}</option><option value="usage">${t("Utilisé pour un travail", "Used for a job")}</option><option value="perte">${t("Perdu, cassé ou donné", "Lost, broken or given away")}</option>${peutMePayer() ? `<option value="maison">${t("Pris pour la maison", "Taken home")}</option>` : ""}</select></label>
    <div id="soMaison" hidden><p><b>${t("Ce que tu as pris, c'est quoi ?", "What is what you took?")}</b></p>
      ${choix("paie", t("C'est ma paie", "It is my pay"), t("En marchandise : aucun argent ne bouge. Ça compte pour la dîme, pas pour l'épargne ni la générosité.", "In goods: no money moves. It counts for the tithe, not for savings or generosity."))}
      <div id="soNature" hidden style="margin:0 0 10px 26px;"><p class="settings-hint" id="soDimeInfo"></p>
        <label id="soDimeLigne" style="display:flex;gap:8px;align-items:flex-start;margin:8px 0;"><input type="checkbox" id="soDime" style="margin-top:4px;"><span>${t("J'ai déjà donné la dîme en marchandise", "I have already given the tithe in goods")}</span></label>
        <label class="field"><span>${t("J'en ai donné en cadeau, pour une valeur de (facultatif)", "I gave some as a gift, worth (optional)")}</span><input class="text-input" id="soCadeau" type="number" inputmode="numeric" min="0" placeholder="0"></label></div>
      ${choix("apport", t("Je reprends mon apport", "I take back my capital"), t("Ton apport à reprendre diminue.", "The capital you can take back goes down."))}
      ${choix("dette", t("Je le rendrai à l'activité", "I will give it back"), t("Tu le dois à ton activité. Ton prochain apport rembourse d'abord.", "You owe it to your business. Your next capital repays it first."))}</div>
    <label class="field"><span>${t("Date", "Date")}</span><input class="text-input" id="soDate" type="date" value="${X.todayStr()}"></label>
    <label class="field"><span>${t("Note (facultatif)", "Note (optional)")}</span><input class="text-input" id="soNote" maxlength="60" autocomplete="off"></label>
    <p class="bud-err" id="budErr"></p>
    <div class="bud-actions"><button class="btn-primary" id="soOk">${t("Enregistrer", "Save")}</button><button class="btn-secondary" data-bud-x>${t("Annuler", "Cancel")}</button></div>`);
  m.classList.add("ret-fen");
  const q = (s) => m.querySelector(s);
  const maj = () => {
    const id = q("#soArt").value, n = num(q("#soQte").value), motif = q("#soMotif").value;
    q("#soMaison").hidden = motif !== "maison";
    const choisi = m.querySelector('[name="soMode"]:checked'), paie = motif === "maison" && choisi && choisi.value === "paie", v = n > 0 ? coutDe(id, n) : 0, pc = D().settings.tithe || 0;
    q("#soNature").hidden = !paie;
    q("#soDimeLigne").style.display = pc ? "flex" : "none";
    q("#soDimeInfo").textContent = !v ? t("Écris la quantité pour voir ce que cela vaut.", "Write the quantity to see what it is worth.")
      : t("Ce que tu prends vaut ", "What you take is worth ") + money(v) + "." + (pc ? t(" La dîme (", " The tithe (") + pc + t(" %) est de ", "%) is ") + money(Math.round(v * pc / 100)) + t(". Tu peux la donner en argent (note-le alors comme d'habitude) ou en marchandise (coche la case).", ". You can give it in money (record it as usual) or in goods (tick the box).") : "");
    q("#soInfo").textContent = phraseReste(id, n) + (n > 0 ? " · " + t("valeur au prix d'achat : ", "value at cost: ") + money(coutDe(id, n)) : "");
  };
  maj(); m.addEventListener("input", maj); m.addEventListener("change", maj);
  q("#soOk").addEventListener("click", async () => {
    const err = q("#budErr"), bouton = q("#soOk"), id = q("#soArt").value, n = num(q("#soQte").value), motif = q("#soMotif").value, date = q("#soDate").value || X.todayStr(), mode = motif === "maison" ? (m.querySelector('[name="soMode"]:checked') || {}).value : "";
    const stop = (msg) => { err.textContent = msg; bouton.disabled = false; };
    if (!(n > 0)) return stop(t("Écris la quantité.", "Write the quantity."));
    if (!motif) return stop(t("Choisis pourquoi.", "Choose why."));
    if (motif === "maison" && !mode) return stop(t("Choisis ce que c'est : paie, apport ou à rendre.", "Choose: pay, capital or to give back."));
    const art = article(id), valeur = coutDe(id, n), caisse = caissesOuvertes(a)[0];
    if (!art || !caisse || stockActuel() === undefined) return stop(t("Connexion en cours, réessaie.", "Still connecting, try again."));
    if (motif === "maison" && !(valeur > 0)) return stop(t("Le prix d'achat de cet article n'est pas connu : corrige d'abord sa valeur dans le stock.", "The cost of this item is unknown: fix its value in stock first."));
    const dimeNature = mode === "paie" && q("#soDime").checked ? Math.round(valeur * (D().settings.tithe || 0) / 100) : 0, cadeau = mode === "paie" ? Math.round(num(q("#soCadeau").value)) : 0;
    if (cadeau < 0 || cadeau > valeur - dimeNature) return stop(t("Le cadeau ne peut pas dépasser ", "The gift cannot exceed ") + money(valeur - dimeNature) + ".");
    bouton.disabled = true;
    if (mode === "apport") {
      await charger(clesApport());
      const reste = totauxApport(a.id).reste;
      if (valeur > reste) return stop(t("Il te reste ", "You have ") + money(reste) + t(" d'apport à reprendre, et ceci vaut ", " of capital left, and this is worth ") + money(valeur) + t(". Prends moins, ou choisis un autre cas.", ". Take less, or choose another option."));
    }
    const ts = Date.now(), libelle = (n + (art.unite ? " " + art.unite : "") + " " + art.nom + (q("#soNote").value.trim() ? " — " + q("#soNote").value.trim() : "")).slice(0, 80);
    const tx = { id: "tx_" + ts + "_" + alea5(), type: "depense", category: motif === "usage" ? CAT_USAGE : motif === "perte" ? CAT_PERTE : CAT_MAISON, date, note: libelle, amount: 0, compte: caisse.id, valStock: valeur };
    if (motif !== "maison" && valeur > 0) tx.coutStock = valeur;
    if (vendreStock([{ articleId: id, qte: n }], date, tx.id, motif) === null) return stop(t("Connexion en cours, réessaie.", "Still connecting, try again."));
    const autres = [];
    if (motif === "maison") {
      const prise = { id: "pr_" + ts + "_" + alea5(), actId: a.id, date, ts, mode, valeur };
      if (!Array.isArray(B.prises)) B.prises = [];
      B.prises.push(prise); tx.prise = prise.id;
      if (mode === "paie") {   // revenu et dépense du même montant sur l'argent personnel : le disponible ne bouge pas
        tx.paie = "nature_" + ts;
        const perso = { date, note: libelle, amount: valeur, compte: idPersoDefaut(), paie: tx.paie };
        autres.push({ id: "tx_" + (ts + 1) + "_" + alea5(), type: "revenu", category: CAT_PAIE_NATURE, ...perso });
        partsNature(valeur, dimeNature, cadeau).forEach((p, i) => autres.push({ id: "tx_" + (ts + 2 + i) + "_" + alea5(), type: "depense", category: p.category, ...perso, amount: p.amount, ...(p.category === CAT_CONSO_NATURE ? {} : { nature: true }) }));
      }
      sauver();
    }
    await X.ajouterMouvement(tx);
    for (const x of autres) await X.ajouterMouvement(x);
    fermer(); X.rerender(); rendreActivite();
  });
}
const CAT_ECART = "Écart d'inventaire";
/* « provisoire » tant que le stock suivi n'a pas été compté pour le mois. */
const aCompter = (actId, cle) => suit(actId) && articlesDe([actId]).length > 0 && !inventorie(actId, cle);
/* N5 : inventaire. La perte réduit le bénéfice du mois, le surplus l'augmente ; aucun argent ne bouge. moisVise : bilan d'un mois passé ; retour : revenir au bilan. */
function ouvrirInventaire(actId, moisVise, retour) {
  const a = (B.activites || []).find((x) => x.id === actId); if (!a) return;
  const arts = articlesDe([a.id]).sort((x, y) => x.nom.localeCompare(y.nom)); if (!arts.length) return;
  const auj = X.todayStr(), date0 = moisVise && moisVise < C.moisDe(auj) ? finDuMois(moisVise) : auj;
  const vu = arts.reduce((s, x) => s + Math.max(0, x.valeur), 0);
  const radio = (v, lib, on) => `<label class="bud-check"><input type="radio" name="ivMode" value="${v}"${on ? " checked" : ""}> ${lib}</label>`;
  const m = ouvrir(`${entete(t("Inventaire · ", "Stock count · ") + esc(a.nom))}
    <p class="settings-hint">${t("Compte ce qu'il y a vraiment. Aucun argent ne bouge.", "Count what is really there. No money moves.")}</p>
    ${radio("articles", t("Article par article", "Item by item"), true)}${radio("total", t("Seulement la valeur totale", "Total value only"))}
    <div id="ivArts"><p class="settings-hint">${t("Laisse vide ce que tu n'as pas compté.", "Leave blank what you did not count.")}</p>
      ${arts.map((x) => `<label class="field"><span>${esc(x.nom)} <small>(${t("noté : ", "recorded: ")}${x.qte}${x.unite ? " " + esc(x.unite) : ""})</small></span><input class="text-input" data-iv="${esc(x.id)}" type="number" inputmode="decimal" min="0" placeholder="${t("compté", "counted")}"></label>`).join("")}</div>
    <div id="ivTotal" hidden><label class="field"><span>${t("Valeur de tout ce qui reste, au prix d'achat", "Value of everything left, at cost")} <small>(${t("noté : ", "recorded: ")}${money(vu)})</small></span><input class="text-input" id="ivValeur" type="number" inputmode="numeric" min="0"></label>
      <p class="settings-hint">${t("Les quantités par article ne changent pas, seule la valeur est corrigée.", "Quantities stay the same, only the value is corrected.")}</p></div>
    <label class="field"><span>${t("Date", "Date")}</span><input class="text-input" id="ivDate" type="date" value="${date0}"></label>
    <p class="settings-hint" id="ivInfo"></p><p class="bud-err" id="budErr"></p>
    <div class="bud-actions"><button class="btn-primary" id="ivOk">${t("Enregistrer l'inventaire", "Save the count")}</button><button class="btn-secondary" id="ivNon">${t("Annuler", "Cancel")}</button></div>`);
  m.classList.add("ret-fen");
  const q = (s) => m.querySelector(s), parTotal = () => q('[name="ivMode"]:checked').value === "total";
  const saisie = () => {
    if (parTotal()) { const v = q("#ivValeur").value.trim(); return v === "" || num(v) < 0 ? null : { total: Math.round(num(v)) }; }
    const comptes = {}; m.querySelectorAll("[data-iv]").forEach((i) => { const v = i.value.trim(); if (v !== "" && num(v) >= 0) comptes[i.dataset.iv] = num(v); });
    return Object.keys(comptes).length ? { comptes } : null;
  };
  const maj = () => {
    q("#ivArts").hidden = parTotal(); q("#ivTotal").hidden = !parTotal();
    const s = saisie(), r = s && ecartsInventaire(a.id, s);
    q("#ivInfo").textContent = !s ? "" : !r ? t("La valeur notée est nulle : compte article par article.", "Recorded value is zero: count item by item.")
      : (r.perte ? t("Il manque pour ", "Missing: ") + money(r.perte) + ". " : "") + (r.gain ? t("Tu as en plus pour ", "Extra: ") + money(r.gain) + ". " : "") + (!r.perte && !r.gain ? t("Aucun écart de valeur. ", "No value gap. ") : "") + (r.complet ? "" : t("Tout n'est pas compté : le bénéfice restera provisoire.", "Not everything is counted: profit stays provisional."));
  };
  m.addEventListener("input", maj); m.addEventListener("change", maj);
  const sortir = () => { if (retour) retour(); else fermer(); };
  q("#ivNon").addEventListener("click", sortir);
  q("#ivOk").addEventListener("click", async () => {
    const err = q("#budErr"), bouton = q("#ivOk"), s = saisie(), date = q("#ivDate").value || auj, caisse = caissesOuvertes(a)[0];
    if (!s) { err.textContent = t("Écris ce que tu as compté.", "Write what you counted."); return; }
    if (!caisse || stockActuel() === undefined) { err.textContent = t("Connexion en cours, réessaie.", "Still connecting, try again."); return; }
    bouton.disabled = true;
    const ts = Date.now(), txId = "tx_" + ts + "_" + alea5(), r = inventorier(a.id, s, date, txId);
    if (!r) { bouton.disabled = false; err.textContent = t("La valeur notée est nulle : compte article par article.", "Recorded value is zero: count item by item."); return; }
    if (r.ecarts.length) {
      const note = (t("Inventaire", "Stock count") + (r.perte ? " · " + t("manque ", "missing ") + money(r.perte) : "") + (r.gain ? " · " + t("en plus ", "extra ") + money(r.gain) : "")).slice(0, 80);
      const tx = { id: txId, type: "depense", category: CAT_ECART, date, note, amount: 0, compte: caisse.id, valStock: Math.abs(r.perte - r.gain) };
      if (r.perte !== r.gain) tx.coutStock = r.perte - r.gain;
      await X.ajouterMouvement(tx);
    }
    X.rerender(); rendreActivite(); sortir();
  });
}
const paieMarch = (ids, cle) => (B.prises || []).filter((p) => p.mode === "paie" && ids.includes(p.actId) && p.date.slice(0, 7) === cle).reduce((s, p) => s + p.valeur, 0);
/* Ce qui sort vers la maison comme paie (argent et marchandises), comparé au bénéfice, sur les 3 derniers mois. On prévient, sans bloquer. */
let alerteCharge = "";
function alerteRetraits(acts) {
  const cles = [C.moisDe(X.todayStr())]; cles.push(C.moisPrecedent(cles[0])); cles.push(C.moisPrecedent(cles[1]));
  if (alerteCharge !== cles.join()) { alerteCharge = cles.join(); charger(cles).then(() => rendreActivite()); }
  const txs = D().transactions;
  return acts.map((a) => {
    const ids = caissesDe(a);
    const argent = txs.filter((x) => x.type === "depense" && x.category === CAT_PAIE && cles.includes(String(x.date).slice(0, 7)) && ids.includes(compteDe(x))).reduce((s, x) => s + x.amount, 0);
    const march = (B.prises || []).filter((p) => p.actId === a.id && p.mode === "paie" && cles.includes(p.date.slice(0, 7))).reduce((s, p) => s + p.valeur, 0);
    const gagne = cles.reduce((s, k) => s + beneficeActivite(a, k, txs).benef, 0), pris = argent + march;
    if (!(pris > 0 && pris > Math.max(0, gagne))) return "";
    return `<div class="plan-bande plan-alerte" style="margin:10px 0;"><p><strong>${t("Tu prends plus que ton activité ne gagne.", "You take more than your business earns.")}</strong><br>${esc(a.nom)} : ${t("sur 3 mois, tu as pris ", "over 3 months you took ")}${money(pris)}${t(", elle a gagné ", ", it earned ")}${money(gagne)}.</p></div>`;
  }).join("");
}
async function ouvrirReprise() {
  if (!peutMePayer()) return;
  await charger(clesApport());
  const act = B.comptes.filter((c) => c.type === "activite" && !c.archive), pers = B.comptes.filter((c) => c.type !== "activite"), sol = soldesParCompte();
  const opts = (l, lib) => l.map((c) => `<option value="${esc(c.id)}">${esc(lib(c))}</option>`).join("");
  const m = ouvrir(`${entete(t("Reprendre mon apport", "Take my capital back"))}
    <p class="settings-hint">${t("Ton apport est ton argent de départ. Tu peux le reprendre quand la caisse a de quoi continuer. Ce que l'activité a gagné, c'est avec « Je me paie ».", "Your capital is your starting money. You can take it back when the till has enough to keep going. What the business has earned goes through “Pay myself”.")}</p>
    <label class="field"><span>${t("Pris dans (la caisse de l'activité)", "Taken from (the business till)")}</span><select id="rpDe">${opts(act, (c) => libCaisse(c))}</select></label>
    <label class="field"><span>${t("Reçu sur (ton argent)", "Received on (your money)")}</span><select id="rpVers">${opts(pers, (c) => c.nom)}</select></label>
    <label class="field"><span>${t("Montant", "Amount")}</span><input class="text-input" id="rpMt" type="number" inputmode="numeric" min="0" placeholder="0"></label>
    <label class="field"><span>${t("Date", "Date")}</span><input class="text-input" id="rpDate" type="date" value="${X.todayStr()}"></label>
    <p class="settings-hint" id="rpInfo"></p><p class="bud-err" id="budErr"></p>
    <div class="bud-actions"><button class="btn-primary" id="rpOk">${t("Reprendre mon apport", "Take it back")}</button><button class="btn-secondary" data-bud-x>${t("Annuler", "Cancel")}</button></div>`);
  const actDe = (id) => { const c = B.comptes.find((k) => k.id === id); return c ? c.activiteId : ""; };
  const info = () => {
    const id = m.querySelector("#rpDe").value, mt = Math.round(num(m.querySelector("#rpMt").value)), tot = totauxApport(actDe(id)), v = sol[id] || 0, bg = (B.budgetAct || {})[actDe(id)] || {}, res = bg.reserve || 0;
    let msg = t("Apport à reprendre : ", "Capital left to take back: ") + money(tot.reste) + t(". Dans la caisse : ", ". In the till: ") + money(v) + ".";
    if (mt > tot.reste && tot.reste >= 0) msg += " " + t("Tu reprends plus que ton apport : le reste vient du bénéfice, utilise « Je me paie ».", "You are taking more than your capital: the rest comes from profit, use “Pay myself”.");
    else if (mt > v) msg += " " + t("Tu reprends plus que ce que l'application voit dans cette caisse.", "You are taking more than the app sees in this till.");
    else if (mt && res && v - mt < res) msg += " " + t("Attention : la caisse passerait sous ta réserve (", "Careful: the till would drop below your reserve (") + money(res) + t("). L'activité doit pouvoir continuer.", "). The business must be able to keep going.");
    m.querySelector("#rpInfo").textContent = msg;
  };
  m.querySelector("#rpDe").addEventListener("change", info); m.querySelector("#rpMt").addEventListener("input", info); info();
  m.querySelector("#rpOk").addEventListener("click", async () => {
    const de = m.querySelector("#rpDe").value, vers = m.querySelector("#rpVers").value, mt = Math.round(num(m.querySelector("#rpMt").value)), date = m.querySelector("#rpDate").value || X.todayStr(), err = m.querySelector("#budErr");
    if (!mt) { err.textContent = t("Écris le montant.", "Write the amount."); return; }
    const tot = totauxApport(actDe(de));
    if (!tot.reste) { err.textContent = tot.du ? t("Tu dois encore ", "You still owe ") + money(tot.du) + t(" à ton activité : rembourse d'abord, avec « Mettre de l'argent ».", " to your business: repay first with “Put money in”.") : t("Tu n'as pas d'apport à reprendre dans cette activité. Pour prendre du bénéfice : « Je me paie ».", "You have no capital to take back in this business. To take profit: “Pay myself”."); return; }
    if (mt > tot.reste) { err.textContent = t("Tu reprends plus que ton apport (", "You are taking more than your capital (") + money(tot.reste) + t("). Le reste vient du bénéfice : « Je me paie ».", "). The rest comes from profit: “Pay myself”."); return; }
    const ts = Date.now(), gid = "reprise_" + ts + "_" + Math.random().toString(36).slice(2, 5), alea = () => Math.random().toString(36).slice(2, 7), cde = B.comptes.find((c) => c.id === de);
    const sortie = { id: "tx_" + ts + "_" + alea(), type: "depense", category: CAT_REPRISE_ACT, date, note: t("Reprise de l'apport → ", "Capital taken back → ") + nomCompte(vers), amount: mt, compte: de, paie: gid };
    const entree = { id: "tx_" + (ts + 1) + "_" + alea(), type: "revenu", category: CAT_REPRISE_PERSO, date, note: t("Reprise de mon apport (depuis ", "Capital taken back (from ") + libCaisse(cde) + ")", amount: mt, compte: vers, paie: gid };
    m.querySelector("#rpOk").disabled = true;
    await X.ajouterMouvement(sortie); await X.ajouterMouvement(entree);
    fermer();
  });
}

function ouvrirApport() {
  if (!peutMePayer()) return;
  const act = B.comptes.filter((c) => c.type === "activite" && !c.archive), pers = B.comptes.filter((c) => c.type !== "activite"), sol = soldesParCompte();
  const opts = (l, lib) => l.map((c) => `<option value="${esc(c.id)}">${esc(lib(c))}</option>`).join("");
  const m = ouvrir(`${entete(t("Mettre de l'argent dans mon activité", "Put money into my business"))}
    <p class="settings-hint">${t("Tu mets de ton argent personnel dans la caisse de l'activité. Ce n'est pas un gain pour l'activité : ça n'entre pas dans son bénéfice. Ton argent disponible baisse du même montant.", "You put your own money into the business till. It is not a gain for the business: it does not enter its profit. Your available money goes down by the same amount.")}</p>
    <label class="field"><span>${t("Pris sur (ton argent)", "Taken from (your money)")}</span><select id="apDe">${opts(pers, (c) => c.nom)}</select></label>
    <label class="field"><span>${t("Mis dans (la caisse de l'activité)", "Put into (the business till)")}</span><select id="apVers">${opts(act, (c) => libCaisse(c))}</select></label>
    <label class="field"><span>${t("Montant", "Amount")}</span><input class="text-input" id="apMt" type="number" inputmode="numeric" min="0" placeholder="0"></label>
    <label class="field"><span>${t("Date", "Date")}</span><input class="text-input" id="apDate" type="date" value="${X.todayStr()}"></label>
    <p class="settings-hint" id="apInfo"></p><p class="bud-err" id="budErr"></p>
    <div class="bud-actions"><button class="btn-primary" id="apOk">${t("Mettre dans l'activité", "Put into the business")}</button><button class="btn-secondary" data-bud-x>${t("Annuler", "Cancel")}</button></div>`);
  const info = () => { const id = m.querySelector("#apDe").value, mt = Math.round(num(m.querySelector("#apMt").value)), v = sol[id] || 0; const vers = B.comptes.find((c) => c.id === m.querySelector("#apVers").value), du = vers ? totauxApport(vers.activiteId).du : 0; m.querySelector("#apInfo").textContent = (du ? t("Tu dois ", "You owe ") + money(du) + t(" à cette activité. ", " to this business. ") + (mt ? (mt <= du ? t("Cet apport couvre ", "This covers ") + money(mt) + t(" : tu ne pourras pas le reprendre", ": you will not be able to take it back") + (mt < du ? t(", et il restera ", ", and ") + money(du - mt) + t(" à combler", " will remain") : "") + ". " : money(du) + t(" remboursent ta dette, ", " repay your debt, ") + money(mt - du) + t(" seront ton apport. ", " become your capital. ")) : "") : "") + t("Dans ", "In ") + nomCompte(id) + " : " + money(v) + (mt > v ? t(" — tu mets plus que ce que l'application voit à cet endroit.", " — you are putting in more than the app sees in this place.") : ""); };
  m.querySelector("#apDe").addEventListener("change", info); m.querySelector("#apVers").addEventListener("change", info); charger(clesApport()).then(info); m.querySelector("#apMt").addEventListener("input", info); info();
  m.querySelector("#apOk").addEventListener("click", async () => {
    const de = m.querySelector("#apDe").value, vers = m.querySelector("#apVers").value, mt = Math.round(num(m.querySelector("#apMt").value)), date = m.querySelector("#apDate").value || X.todayStr();
    if (!mt) { m.querySelector("#budErr").textContent = t("Écris le montant.", "Write the amount."); return; }
    const ts = Date.now(), gid = "apport_" + ts + "_" + Math.random().toString(36).slice(2, 5), alea = () => Math.random().toString(36).slice(2, 7);
    const cv = B.comptes.find((c) => c.id === vers);
    const sortie = { id: "tx_" + ts + "_" + alea(), type: "depense", category: CAT_APPORT_PERSO, date, note: t("Apport → ", "Put into → ") + libCaisse(cv), amount: mt, compte: de, paie: gid };
    const entree = { id: "tx_" + (ts + 1) + "_" + alea(), type: "revenu", category: CAT_APPORT_ACT, date, note: t("Apport (depuis ", "Put in (from ") + nomCompte(de) + ")", amount: mt, compte: vers, paie: gid };
    m.querySelector("#apOk").disabled = true;
    await X.ajouterMouvement(sortie); await X.ajouterMouvement(entree);
    const mk = String(date).slice(0, 7); if (!B.apportDepuis || B.apportDepuis > mk) { B.apportDepuis = mk; sauver(); }
    fermer();
  });
}

/* ============================================================
   BASE DE LA DÎME AVEC UNE ACTIVITÉ (étape J4 du chantier Finance, voir CHANTIER-FINANCE.md)
   B.activite = { dimeSur: "verse" | "benefice" } (défaut « verse », champ facultatif).
   « verse » : base = revenus personnels, « Je me paie » compris (comportement de tout le reste de l'app).
   « benefice » : base = revenus personnels SANS « Je me paie » + bénéfice du mois de l'activité (jamais négatif) : pas de double comptage.
   Sans endroit Activité : la base est toujours celle d'avant (aucun changement). Seule la dîme est concernée (épargne, générosité : inchangées).
   ============================================================ */
export const dimeSur = () => (B.activite && B.activite.dimeSur === "benefice" ? "benefice" : "verse");
export function dimeBaseDuMois(txs) {
  // la paie en marchandise n'est pas un revenu en argent (ni épargne ni générosité), mais elle compte pour la dîme
  const rev = txs.filter((x) => estPerso(x) && x.type === "revenu" && (x.category === CAT_PAIE_NATURE || !X.nonRevenu.includes(x.category)));
  const tot = rev.reduce((a, x) => a + x.amount, 0);
  if (!aEndroitActivite() || dimeSur() !== "benefice") return tot;
  const paie = rev.filter((x) => x.category === CAT_PAIE).reduce((a, x) => a + x.amount, 0);
  const act = txs.filter(estActivite);
  const benef = act.filter((x) => x.type === "revenu" && x.category !== CAT_APPORT_ACT && x.category !== CAT_VENTE_MAT).reduce((a, x) => a + x.amount, 0) - act.filter((x) => x.type === "depense" && !horsBenef(x)).reduce((a, x) => a + x.amount, 0);
  return tot - paie + Math.max(0, benef - coutVendu(act));
}
const dimeBaseMois = (cle) => dimeBaseDuMois(D().transactions.filter((x) => x.date.slice(0, 7) === cle));

/* ============================================================
   MON ACTIVITÉ (étape J3 du chantier Finance, voir CHANTIER-FINANCE.md)
   Accordéon « finSecActivite », visible seulement s'il existe un endroit « Activité ». Tout est affiché à part du personnel :
   entrées, sorties, bénéfice du mois (entrées − sorties, SANS « Je me paie »), ce que je me suis payé, caisse (solde des endroits Activité),
   et la liste des mouvements d'activité du mois (masqués de la liste générale « Mouvements »).
   ============================================================ */
/* ---------- Deux espaces (étape K2) : l'espace personnel (comme avant) et l'espace activité ----------
   Un seul bouton (#finEspaceBtn) passe de l'un à l'autre. L'application s'ouvre TOUJOURS sur l'espace personnel : le choix n'est
   jamais mémorisé (pour ne pas noter un mouvement personnel dans l'activité en ouvrant l'application). */
let espace = "perso", actSel = "tout";
/* Étape K3 : catégories propres à chaque modèle d'activité. Mobile Money : pas de « Dépôt » ni « Retrait » ici, ce sont des déplacements entre
   les deux caisses (espèces / unités), jamais des gains ; seule la « Commission » est un revenu. */
const CHARGES_ACT = ["Salaire ouvrier", "Transport", "Loyer", "Électricité / eau", "Communication"];
export const CATS_MODELE = {
  commerce: { revenu: ["Ventes", "Autre entrée"], depense: ["Achats de stock", ...CHARGES_ACT, "Achat de matériel", "Autre dépense d'activité"] },
  service: { revenu: ["Paiement de client", "Avance de client", "Autre entrée"], depense: ["Matières et fournitures", ...CHARGES_ACT, "Achat de matériel", "Autre dépense d'activité"] },
  momo: { revenu: ["Commission", "Autre entrée"], depense: [...CHARGES_ACT, "Frais et pertes", "Achat de matériel", "Autre dépense d'activité"] },
  autre: { revenu: ["Ventes", "Autre entrée"], depense: ["Achats de stock", ...CHARGES_ACT, "Achat de matériel", "Autre dépense d'activité"] },
};
const modeleDe = (a) => (a && CATS_MODELE[a.modele] ? a.modele : "autre");
/* Catégories à proposer pour une caisse d'activité donnée (sinon pour l'activité choisie en haut, sinon « autre »). */
export function categoriesActivite(compteId) {
  const c = B.comptes.find((x) => x.id === compteId);
  const a = (c && (B.activites || []).find((x) => x.id === c.activiteId)) || activiteSel();
  return CATS_MODELE[modeleDe(a)];
}
/* Une activité peut avoir plusieurs caisses (Mobile Money : espèces + unités). caisse = la principale. */
export const caissesDe = (a) => { const ids = a && Array.isArray(a.caisses) && a.caisses.length ? a.caisses : [a && a.caisse]; return ids.filter(Boolean); };
export const libCaisse = (c) => (c && LIB_ROLE[c.role] ? t(LIB_ROLE[c.role][0], LIB_ROLE[c.role][1]) : (c ? c.nom : ""));
export const activitesVives = () => vivesActs().map((a) => ({ id: a.id, nom: a.nom }));
export const activiteChoisie = () => { const a = activiteSel(); return a && !a.archivee ? a.id : ""; };   // "" = « Tout »
/* Les caisses d'UNE activité (Espèces, Mobile Money, Banque) : c'est ce que propose « + Mouvement ». */
export function caissesActivite(actId) {
  const a = vivesActs().find((x) => x.id === actId) || vivesActs()[0];
  return caissesDe(a).map((id) => B.comptes.find((c) => c.id === id)).filter((c) => c && !c.archive).map((c) => ({ id: c.id, nom: libCaisse(c) }));
}
export const soldeActivite = (a, sol) => { const s = sol || soldesParCompte(); return caissesDe(a).reduce((tot, id) => tot + (s[id] || 0), 0); };
/* Crée une activité avec ses trois caisses : Espèces, Mobile Money, Banque (comme l'argent personnel). */
export function creerActivite(nom, modele, solde, soldeMM, soldeBanque) {
  const mod = modeleDe({ modele }), cid = idCompte(), aid = "act_" + cid;
  if (!Array.isArray(B.activites)) B.activites = [];
  const mk = (id, r, v) => ({ id, nom: nom + " · " + t(LIB_ROLE[r][0], LIB_ROLE[r][1]), solde: Math.round(num(v)), type: "activite", activiteId: aid, role: r });
  B.comptes.push(mk(cid, "especes", solde), mk(cid + "m", "momo", soldeMM), mk(cid + "b", "banque", soldeBanque));
  B.activites.push({ id: aid, nom, modele: mod, creeLe: X.todayStr(), caisse: cid, caisses: [cid, cid + "m", cid + "b"] });
  return { aid, cid, ids: [cid, cid + "m", cid + "b"] };
}
const panneauFinanceOuvert = () => { const p = document.getElementById("panel-finance"); return !!p && p.classList.contains("active"); };
/* Vrai seulement quand on est vraiment dans l'espace activité de l'onglet Finance. */
export const espaceActivite = () => espace === "activite" && aActiviteVive() && panneauFinanceOuvert();
const vivesActs = () => (B.activites || []).filter((a) => !a.archivee);
const aActiviteVive = () => vivesActs().length > 0;
const activiteSel = () => (actSel === "tout" ? null : (B.activites || []).find((a) => a.id === actSel) || null);
/* Endroits (caisses) de l'espace activité, ou de la seule activité choisie. */
export function caissesEspace() {
  const a = activiteSel();
  return B.comptes.filter((c) => c.type === "activite" && !c.archive && (!a || caissesDe(a).includes(c.id)));
}
export function caisseParDefaut() {
  const cs = caissesEspace(); let m = ""; try { m = localStorage.getItem(DERNIER_COMPTE) || ""; } catch (e) { /* ignoré */ }
  return (cs.find((c) => c.id === m) || cs[0] || { id: "" }).id;
}
const txEspace = (x) => estActivite(x) && (!activiteSel() || caissesDe(activiteSel()).includes(compteDe(x)));
export const fermerAccordeons = () => document.querySelectorAll("#panel-finance details[open]").forEach((d) => { d.open = false; });
export function versEspace(nom) {
  fermerAccordeons();
  espace = nom === "activite" && aActiviteVive() ? "activite" : "perso";
  rendreActivite();
  window.scrollTo({ top: 0, behavior: "smooth" });
}
function basculerEspace() {
  if (!aActiviteVive()) { ouvrirActivation(); return; }
  versEspace(espace === "activite" ? "perso" : "activite");
}
/* Bouton, titre, bandeau et pastilles : tout ce qui dit clairement dans quel espace on est. */
function habillerEspace() {
  const p = document.getElementById("panel-finance"), btn = document.getElementById("finEspaceBtn"), titre = document.getElementById("finTitre"), band = document.getElementById("finActBandeau");
  if (!p || !btn) return;
  const a = aActiviteVive();
  if (!a) espace = "perso";
  const dedans = a && espace === "activite";
  p.classList.toggle("espace-activite", dedans);
  btn.textContent = !a ? t("🏪 Activer mon activité", "🏪 Activate my business") : dedans ? t("👤 Passer à mon compte personnel", "👤 Switch to my personal account") : t("🏪 Passer à mon activité", "🏪 Switch to my business");
  if (titre) titre.textContent = dedans ? t("Mon activité", "My business") : t("Suivi financier", "Financial tracking");
  if (!band) return;
  if (!dedans) { band.innerHTML = ""; return; }
  const acts = vivesActs(), sel = activiteSel();
  if (actSel !== "tout" && !sel) actSel = "tout";
  band.innerHTML = `<p class="fb-titre">${t("Mon activité", "My business")} · ${esc(sel ? sel.nom : (acts.length > 1 ? t("Toutes mes activités", "All my businesses") : (acts[0] ? acts[0].nom : "")))}</p>
    <p class="fb-aide">${t("Tu es dans l'argent de ton activité, à part de ton argent personnel.", "You are in your business money, apart from your personal money.")}</p>
    ${acts.length > 1 ? `<div class="act-pastilles" role="group" aria-label="${t("Choisir une activité", "Choose a business")}">${acts.map((x) => `<button type="button" class="act-pastille${actSel === x.id ? " actif" : ""}" data-act-sel="${esc(x.id)}">${esc(x.nom)}</button>`).join("")}<button type="button" class="act-pastille${actSel === "tout" ? " actif" : ""}" data-act-sel="tout">${t("Tout", "All")}</button></div>` : ""}
    <div class="fb-actions"><button type="button" class="act-lien" data-bud-activites>${t("Mes activités", "My businesses")}</button>${peutMePayer() ? `<button type="button" class="act-lien" data-bud-paie>${t("Je me paie", "Pay myself")}</button><button type="button" class="act-lien" data-bud-apport>${t("Mon apport", "My capital")}</button>` : ""}</div>`;
}
let moisAct = null, moisActCharge = "";
function rendreActivite() {
  if (!X) return;
  habillerEspace();
  if (!aActiviteVive() || espace !== "activite") return;
  const wv = document.getElementById("budActVueWrap"), wc = document.getElementById("budActCaisseWrap"), wm = document.getElementById("budActMouvWrap"); if (!wv || !wc || !wm) return;
  const courant = C.moisDe(X.todayStr()), cle = moisAct || courant;
  if (moisActCharge !== cle) { moisActCharge = cle; charger([cle]).then(() => rendreActivite()); }
  const clesAp = clesApport(); if (clesAp.length && apportCharge !== clesAp.join()) { apportCharge = clesAp.join(); charger(clesAp).then(() => rendreActivite()); }
  const tx = D().transactions.filter((x) => txEspace(x) && x.date.slice(0, 7) === cle).reverse().sort((a, b) => saisiLe(b) - saisiLe(a));
  const somme = (f) => tx.filter(f).reduce((a, x) => a + x.amount, 0);
  const entrees = somme((x) => x.type === "revenu" && x.category !== CAT_APPORT_ACT && x.category !== CAT_VENTE_MAT), apports = somme((x) => x.type === "revenu" && x.category === CAT_APPORT_ACT), sorties = somme((x) => x.type === "depense" && !horsBenef(x)), paye = somme((x) => x.type === "depense" && x.category === CAT_PAIE);
  noterAchats(D().transactions.filter((x) => x.type === "depense" && x.category === CAT_MATERIEL && estActivite(x)).map((x) => { const c = B.comptes.find((k) => k.id === compteDe(x)); return { txId: x.id, actId: c ? c.activiteId : "", nom: x.note || t("Matériel", "Equipment"), valeur: x.amount, dateAchat: x.date }; }));
  const cout = coutVendu(tx), benef = entrees - sorties - cout, sol = soldesParCompte(), cais = caissesEspace();
  const idsMat = (activiteSel() ? [activiteSel()] : vivesActs()).map((a) => a.id), vMat = valeurMateriel(idsMat), vStock = valeurStock(idsMat), achatStock = somme((x) => x.type === "depense" && !!x.stock), provisoire = idsMat.some(suit), achatMat = somme((x) => x.type === "depense" && x.category === CAT_MATERIEL);
  const act1 = activiteSel(), mod = act1 ? modeleDe(act1) : "tout", ids1 = act1 ? caissesDe(act1) : [];
  // Mobile Money : dépôts, retraits et recharges = déplacements entre les deux caisses du mois (jamais des gains)
  const vm = mod === "momo" ? [...(B.virements || []), ...(B.virementsAnciens || [])].filter((v) => v.nature && ids1.includes(v.de) && ids1.includes(v.vers) && String(v.date).slice(0, 7) === cle).sort((x, y) => String(y.date).localeCompare(String(x.date)) || (y.ts || 0) - (x.ts || 0)) : [];
  const sumNat = (nat) => vm.filter((v) => v.nature === nat).reduce((a, v) => a + v.montant, 0);
  const libEntrees = mod === "momo" ? t("Commissions et autres gains", "Commissions and other gains") : mod === "service" ? t("Encaissé des clients", "Received from clients") : t("Entrées", "Money in");
  const incertain = idsMat.some((id) => aCompter(id, cle));
  const phraseModele = provisoire && mod === "commerce" ? t("Bénéfice = ce que tu as encaissé − tes dépenses du mois − ce que t'a coûté la marchandise vendue. Le stock pas encore vendu ne fait pas baisser le bénéfice. Note le détail de tes ventes pour un chiffre juste. ", "Profit = what you collected − this month's expenses − what the goods sold cost you. Unsold stock does not lower profit. Detail your sales for an accurate figure. ")
    : mod === "commerce" ? t("Bénéfice = ce que tu as encaissé − ce que tu as dépensé ce mois-ci. Du stock acheté mais pas encore vendu fait baisser le bénéfice du mois ; il le fera remonter quand tu le vendras. ", "Profit = what you collected − what you spent this month. Stock bought but not yet sold lowers this month's profit; it will raise it when you sell it. ")
    : mod === "service" ? t("Bénéfice = ce que tes clients t'ont payé (avances comprises) − tes dépenses du mois (tissu, ouvrier, loyer…). Une commande pas encore payée n'est pas encore dans le bénéfice. ", "Profit = what your clients paid you (advances included) − your expenses this month (material, worker, rent…). An order not yet paid is not yet in the profit. ")
    : mod === "momo" ? t("Les dépôts et les retraits ne sont pas des gains : ils changent seulement l'argent de place, entre tes espèces et ton Mobile Money. Seule ta commission est un gain. ", "Deposits and withdrawals are not gains: they only move money between your cash and your Mobile Money. Only your commission is a gain. ") : "";
  const caisse = cais.reduce((a, c) => a + (sol[c.id] || 0), 0);
  const tc = totauxCredits(act1 ? act1.id : "");
  const parAct = (!act1 && vivesActs().length > 1) ? vivesActs().map((x) => ({ nom: x.nom, b: beneficeActivite(x, cle, tx).benef })) : [], resteAct = parAct.length ? benef - parAct.reduce((q, x) => q + x.b, 0) : 0;   // K6 : bénéfice de chaque activité, puis le total
  const brique = (v) => (v < 0 ? ' style="color:var(--brick);"' : "");
  const bloc = (titre, corps) => corps;   // le titre de l'accordéon suffit : plus de cadre intérieur qui le répète
  const multi = !act1 && vivesActs().length > 1;
  const ligne = (x) => `<div class="ledger-row"><span>${jourCourt(x.date)} · ${esc(x.note || x.category)}<small style="display:block;opacity:.7;">${esc(catNom(x.category))}${nomCompte(compteDe(x)) ? " · " + esc(nomCompte(compteDe(x))) : ""}</small></span><span class="num">${x.amount === 0 && (x.valStock || x.coutStock) ? t("stock ", "stock ") + X.fmtNum(x.valStock || x.coutStock) : (x.type === "revenu" ? "+" : "−") + X.fmtNum(x.amount)} <button class="link-btn" data-act-del="${esc(x.id)}" aria-label="${t("Supprimer", "Delete")}">🗑</button></span></div>`;
  wv.innerHTML = bloc(t("Le mois", "The month"), `
    <div class="bud-liens" style="margin:0 0 10px;justify-content:space-between;"><button class="link-btn" data-act-mois="-1" aria-label="${t("Mois précédent", "Previous month")}">‹</button><b>${nomMois(cle)}</b><button class="link-btn" data-act-mois="1" aria-label="${t("Mois suivant", "Next month")}"${cle >= courant ? " disabled" : ""}>›</button></div>
    <p class="eyebrow">${t("Bénéfice du mois", "Profit of the month")}${incertain ? t(" · provisoire", " · provisional") : ""}</p><p class="bud-dispo"${brique(benef)}>${money(benef)}</p>
    <div class="ledger-row"><span>${libEntrees}</span><span class="num">${X.fmtNum(entrees)}</span></div>
    <div class="ledger-row"><span>${t("Sorties", "Money out")}</span><span class="num">${X.fmtNum(sorties)}</span></div>
    ${cout ? `<div class="ledger-row"><span>${libCout(tx)}</span><span class="num">${X.fmtNum(cout)}</span></div>` : ""}
    ${achatStock ? `<div class="ledger-row"><span>${t("Achats de stock (pas une charge)", "Stock bought (not a cost)")}</span><span class="num">${X.fmtNum(achatStock)}</span></div>` : ""}
    ${achatMat ? `<div class="ledger-row"><span>${t("Matériel acheté (pas une charge)", "Equipment bought (not a cost)")}</span><span class="num">${X.fmtNum(achatMat)}</span></div>` : ""}
    ${somme((x) => x.category === CAT_VENTE_MAT) ? `<div class="ledger-row"><span>${t("Vente de matériel (pas un gain)", "Equipment sold (not a gain)")}</span><span class="num">${X.fmtNum(somme((x) => x.category === CAT_VENTE_MAT))}</span></div>` : ""}
    <div class="ledger-row"><span>${t("Ce que je me suis payé", "What I paid myself")}</span><span class="num">${X.fmtNum(paye)}</span></div>
    ${paieMarch(idsMat, cle) ? `<div class="ledger-row"><span>${t("Pris comme paie (marchandise)", "Taken as pay (goods)")}</span><span class="num">${X.fmtNum(paieMarch(idsMat, cle))}</span></div>` : ""}
    ${apports ? `<div class="ledger-row"><span>${t("Mon argent mis dans l'activité (pas un gain)", "My money put into the business (not a gain)")}</span><span class="num">${X.fmtNum(apports)}</span></div>` : ""}
    ${tc.clients ? `<div class="ledger-row"><span>${t("Clients à encaisser", "Clients to collect from")}</span><span class="num">${X.fmtNum(tc.clients)}</span></div>` : ""}
    ${tc.fournisseurs ? `<div class="ledger-row"><span>${t("À payer aux fournisseurs", "To pay suppliers")}</span><span class="num">${X.fmtNum(tc.fournisseurs)}</span></div>` : ""}
    ${dimeSur() === "benefice" && !activiteSel() ? `<div class="ledger-row"><span>${t("Dîme sur ce bénéfice", "Tithe on this profit")}</span><span class="num">${X.fmtNum(Math.round(Math.max(0, benef) * (D().settings.tithe || 0) / 100))}</span></div>` : ""}
    ${parAct.length ? `<p class="eyebrow" style="margin-top:12px;">${t("Bénéfice par activité", "Profit by business")}</p>${parAct.map((x) => `<div class="ledger-row"><span>${esc(x.nom)}</span><span class="num"${brique(x.b)}>${X.fmtNum(x.b)}</span></div>`).join("")}${resteAct ? `<div class="ledger-row"><span>${t("Activités rangées", "Archived businesses")}</span><span class="num"${brique(resteAct)}>${X.fmtNum(resteAct)}</span></div>` : ""}${dimeSur() === "benefice" ? `<p class="settings-hint" style="margin:6px 0 0;">${t("La dîme se calcule sur la somme de tes activités : ce que perd une activité diminue le bénéfice total.", "The tithe is calculated on the total of your businesses: what one business loses lowers the total profit.")}</p>` : ""}` : ""}
    ${mod === "momo" ? `<p class="eyebrow" style="margin-top:12px;">${t("Entre tes caisses (pas des gains)", "Between your tills (not gains)")}</p>
    <div class="ledger-row"><span>${t("Dépôts des clients", "Client deposits")}</span><span class="num">${X.fmtNum(sumNat("depot"))}</span></div>
    <div class="ledger-row"><span>${t("Retraits des clients", "Client withdrawals")}</span><span class="num">${X.fmtNum(sumNat("retrait"))}</span></div>
    <div class="ledger-row"><span>${t("Recharges de mon Mobile Money", "Top-ups of my Mobile Money")}</span><span class="num">${X.fmtNum(sumNat("recharge"))}</span></div>` : ""}
    <p class="settings-hint" style="margin:8px 0 0;">${phraseModele}${t("Le bénéfice ne compte pas ce que tu te paies. Cet argent est à part : il n'entre pas dans ton argent disponible ni dans ton budget (sauf ce que tu te paies), mais il compte dans ta valeur nette.", "Profit does not count what you pay yourself. This money is kept apart: it is not in your available money or budget (except what you pay yourself), but it counts in your net worth.")}</p>`);
  const alerte = alerteRetraits(act1 ? [act1] : vivesActs());
  if (!multi) wv.insertAdjacentHTML("afterbegin", alerte);
  if (multi) {
    const rg = (lib, v, extra) => `<div class="ledger-row"><span>${lib}</span><span class="num"${extra || ""}>${X.fmtNum(v)}</span></div>`;
    const sectionAct = (a) => {
      const ids = caissesDe(a), txa = tx.filter((y) => ids.includes(compteDe(y))), sm = (f) => txa.filter(f).reduce((q, x) => q + x.amount, 0), mA = modeleDe(a), ta = totauxCredits(a.id);
      const e = sm((x) => x.type === "revenu" && x.category !== CAT_APPORT_ACT && x.category !== CAT_VENTE_MAT), so = sm((x) => x.type === "depense" && !horsBenef(x)), as = sm((x) => x.type === "depense" && !!x.stock), am = sm((x) => x.type === "depense" && x.category === CAT_MATERIEL), vmat = sm((x) => x.category === CAT_VENTE_MAT), pa = sm((x) => x.type === "depense" && x.category === CAT_PAIE), ap = sm((x) => x.type === "revenu" && x.category === CAT_APPORT_ACT);
      const bf = beneficeActivite(a, cle, tx).benef, libE = mA === "momo" ? t("Commissions et autres gains", "Commissions and other gains") : mA === "service" ? t("Encaissé des clients", "Received from clients") : t("Entrées", "Money in");
      return bandeAct(a, money(bf)) + rg(t("Bénéfice du mois", "Profit of the month") + (aCompter(a.id, cle) ? t(" · provisoire", " · provisional") : ""), bf, brique(bf)) + rg(libE, e) + rg(t("Sorties", "Money out"), so) + (coutVendu(txa) ? rg(libCout(txa), coutVendu(txa)) : "")
        + (as ? rg(t("Achats de stock (pas une charge)", "Stock bought (not a cost)"), as) : "") + (am ? rg(t("Matériel acheté (pas une charge)", "Equipment bought (not a cost)"), am) : "")
        + (vmat ? rg(t("Vente de matériel (pas un gain)", "Equipment sold (not a gain)"), vmat) : "") + (pa ? rg(t("Ce que je me suis payé", "What I paid myself"), pa) : "") + (paieMarch([a.id], cle) ? rg(t("Pris comme paie (marchandise)", "Taken as pay (goods)"), paieMarch([a.id], cle)) : "")
        + (ap ? rg(t("Mon argent mis dans l'activité (pas un gain)", "My money put into the business (not a gain)"), ap) : "")
        + (ta.clients ? rg(t("Clients à encaisser", "Clients to collect from"), ta.clients) : "") + (ta.fournisseurs ? rg(t("À payer aux fournisseurs", "To pay suppliers"), ta.fournisseurs) : "");
    };
    wv.innerHTML = `${alerte}<div class="bud-liens" style="margin:0 0 10px;justify-content:space-between;"><button class="link-btn" data-act-mois="-1" aria-label="${t("Mois précédent", "Previous month")}">‹</button><b>${nomMois(cle)}</b><button class="link-btn" data-act-mois="1" aria-label="${t("Mois suivant", "Next month")}"${cle >= courant ? " disabled" : ""}>›</button></div>
      <p class="eyebrow">${t("Bénéfice du mois, toutes activités", "Profit of the month, all businesses")}${incertain ? t(" · provisoire", " · provisional") : ""}</p><p class="bud-dispo"${brique(benef)}>${money(benef)}</p>
      ${paye ? rg(t("Ce que je me suis payé", "What I paid myself"), paye) : ""}
      ${dimeSur() === "benefice" ? rg(t("Dîme sur ce bénéfice", "Tithe on this profit"), Math.round(Math.max(0, benef) * (D().settings.tithe || 0) / 100)) : ""}
      ${vivesActs().map(sectionAct).join("")}
      ${resteAct ? rg(t("Activités rangées", "Archived businesses"), resteAct, brique(resteAct)) : ""}
      ${dimeSur() === "benefice" ? `<p class="settings-hint" style="margin:6px 0 0;">${t("La dîme se calcule sur la somme de tes activités : ce que perd une activité diminue le bénéfice total.", "The tithe is calculated on the total of your businesses: what one business loses lowers the total profit.")}</p>` : ""}
      <p class="settings-hint" style="margin:8px 0 0;">${t("Le bénéfice ne compte pas ce que tu te paies. Cet argent est à part : il n'entre pas dans ton argent disponible ni dans ton budget (sauf ce que tu te paies), mais il compte dans ta valeur nette.", "Profit does not count what you pay yourself. This money is kept apart: it is not in your available money or budget (except what you pay yourself), but it counts in your net worth.")}</p>`;
  }
  const ligneCaisse = (c) => `<div class="ledger-row"><span>${esc(libCaisse(c))}</span><span class="num">${X.fmtNum(sol[c.id] || 0)}</span></div>`;
  const caissesVivesDe = (x) => caissesDe(x).map((id) => B.comptes.find((c) => c.id === id)).filter((c) => c && !c.archive);
  wc.innerHTML = bloc(t("Dans la caisse", "In the till"), `
    ${(act1 || vivesActs().length === 1) ? cais.map(ligneCaisse).join("") : vivesActs().map((x) => `<p class="eyebrow caisse-act"><span>${esc(x.nom)}</span><span class="num">${X.fmtNum(soldeActivite(x, sol))}</span></p>${caissesVivesDe(x).map(ligneCaisse).join("")}`).join("")}
    <div class="ledger-row"><span><b>${t("Total", "Total")}</b></span><span class="num"${brique(caisse)}><b>${X.fmtNum(caisse)}</b></span></div>
    <p class="settings-hint" style="margin:8px 0 0;">${t("C'est ce que contient la caisse en ce moment, pas seulement ce mois-ci.", "This is what the till holds right now, not only this month.")}</p>
    ${vMat || vStock || totauxApport(act1 ? act1.id : "").du ? `<p class="eyebrow" style="margin-top:12px;">${t("Ce que vaut mon activité", "What my business is worth")}</p>
    <div class="ledger-row"><span>${t("Caisse", "Till")}</span><span class="num">${X.fmtNum(caisse)}</span></div>
    ${tc.clients ? `<div class="ledger-row"><span>${t("Clients à encaisser", "Clients to collect from")}</span><span class="num">${X.fmtNum(tc.clients)}</span></div>` : ""}
    <div class="ledger-row"><span>${t("Stock (au prix d'achat)", "Stock (at cost)")}</span><span class="num">${X.fmtNum(vStock)}</span></div>
    <div class="ledger-row"><span>${t("Matériel (estimation)", "Equipment (estimate)")}</span><span class="num">${X.fmtNum(vMat)}</span></div>
    ${tc.fournisseurs ? `<div class="ledger-row"><span>${t("Moins : à payer aux fournisseurs", "Less: owed to suppliers")}</span><span class="num">−${X.fmtNum(tc.fournisseurs)}</span></div>` : ""}
    ${totauxApport(act1 ? act1.id : "").du ? `<div class="ledger-row"><span>${t("Ce que je dois rendre à mon activité", "What I owe my business")}</span><span class="num">${X.fmtNum(totauxApport(act1 ? act1.id : "").du)}</span></div>` : ""}
    <div class="ledger-row"><span><b>${t("Total", "Total")}</b></span><span class="num"><b>${X.fmtNum(caisse + tc.clients + vStock + vMat - tc.fournisseurs + totauxApport(act1 ? act1.id : "").du)}</b></span></div>` : ""}
    ${(() => { const ap = totauxApport(act1 ? act1.id : ""); const rg = (lib, v) => `<div class="ledger-row"><span>${lib}</span><span class="num">${X.fmtNum(v)}</span></div>`; return (ap.mis || ap.repris || ap.enMarch || ap.du) ? `<p class="eyebrow" style="margin-top:12px;">${t("Mon argent dans l'activité (mon apport)", "My money in the business (my capital)")}</p>
    <div class="ledger-row"><span>${t("Mis", "Put in")}</span><span class="num">${X.fmtNum(ap.mis)}</span></div>
    <div class="ledger-row"><span>${t("Repris", "Taken back")}</span><span class="num">${X.fmtNum(ap.repris)}</span></div>
    ${ap.enMarch ? rg(t("Repris en marchandise", "Taken back in goods"), ap.enMarch) : ""}${ap.rembourse ? rg(t("A remboursé ce que je devais", "Repaid what I owed"), ap.rembourse) : ""}${ap.du ? rg(t("Je dois encore à l'activité", "I still owe the business"), ap.du) : ""}
    <div class="ledger-row"><span><b>${t("Reste à reprendre", "Left to take back")}</b></span><span class="num"><b>${X.fmtNum(ap.reste)}</b></span></div>` : ""; })()}
    ${mod === "momo" ? `<div class="bud-liens" style="margin-top:10px;"><button class="link-btn" data-bud-entrecaisses>${t("Dépôt, retrait, recharge", "Deposit, withdrawal, top-up")}</button></div>` : ""}`);
  if (multi) {
    const rg = (lib, v, extra) => `<div class="ledger-row"><span>${lib}</span><span class="num"${extra || ""}>${X.fmtNum(v)}</span></div>`;
    let totalTout = 0;
    const sectionCaisse = (a) => {
      const ca = soldeActivite(a, sol), tca = totauxCredits(a.id), vs = valeurStock([a.id]), vm2 = valeurMateriel([a.id]), ap = totauxApport(a.id), vaut = ca + tca.clients + vs + vm2 - tca.fournisseurs + ap.du;
      totalTout += vaut;
      return bandeAct(a, money(ca)) + caissesVivesDe(a).map(ligneCaisse).join("")
        + (vs || vm2 || tca.clients || tca.fournisseurs || ap.du ? `<p class="eyebrow st-titre">${t("Ce que vaut cette activité", "What this business is worth")}</p>${rg(t("Caisse", "Till"), ca)}${tca.clients ? rg(t("Clients à encaisser", "Clients to collect from"), tca.clients) : ""}${vs ? rg(t("Stock (au prix d'achat)", "Stock (at cost)"), vs) : ""}${vm2 ? rg(t("Matériel (estimation)", "Equipment (estimate)"), vm2) : ""}${tca.fournisseurs ? rg(t("Moins : à payer aux fournisseurs", "Less: owed to suppliers"), -tca.fournisseurs) : ""}${ap.du ? rg(t("Ce que je dois rendre à mon activité", "What I owe my business"), ap.du) : ""}<div class="ledger-row"><span><b>${t("Total", "Total")}</b></span><span class="num"><b>${X.fmtNum(vaut)}</b></span></div>` : "")
        + ((ap.mis || ap.repris || ap.enMarch || ap.du) ? `<p class="eyebrow st-titre">${t("Mon argent dans l'activité (mon apport)", "My money in the business (my capital)")}</p>${rg(t("Mis", "Put in"), ap.mis)}${rg(t("Repris", "Taken back"), ap.repris)}${ap.enMarch ? rg(t("Repris en marchandise", "Taken back in goods"), ap.enMarch) : ""}${ap.rembourse ? rg(t("A remboursé ce que je devais", "Repaid what I owed"), ap.rembourse) : ""}${ap.du ? rg(t("Je dois encore à l'activité", "I still owe the business"), ap.du) : ""}<div class="ledger-row"><span><b>${t("Reste à reprendre", "Left to take back")}</b></span><span class="num"><b>${X.fmtNum(ap.reste)}</b></span></div>` : "");
    };
    const parts = vivesActs().map(sectionCaisse).join("");
    wc.innerHTML = `${parts}<div class="ledger-row" style="margin-top:14px;"><span><b>${t("Total des caisses", "Total of the tills")}</b></span><span class="num"${brique(caisse)}><b>${X.fmtNum(caisse)}</b></span></div>
      <div class="ledger-row"><span><b>${t("Ce que valent toutes mes activités", "What all my businesses are worth")}</b></span><span class="num"><b>${X.fmtNum(totalTout)}</b></span></div>
      <p class="settings-hint" style="margin:8px 0 0;">${t("C'est ce que contient la caisse en ce moment, pas seulement ce mois-ci.", "This is what the till holds right now, not only this month.")}</p>`;
  }
  const subAcc = (id, titre, hint, corps) => `<details class="card acc" id="${id}"><summary><span class="acc-title">${titre}</span><span class="acc-hint">${hint}</span></summary><div class="acc-body">${corps}</div></details>`;
  const evMat = materielsDe(idsMat).flatMap((m) => [[m.dateAchat, t("Matériel acheté", "Equipment bought"), m], [m.ajoute, t("Déjà possédé, ajouté", "Already owned, added"), m], [m.dateHors, t("Matériel retiré", "Equipment removed"), m], [m.dateVente, t("Matériel vendu", "Equipment sold"), m]]).concat(mvtsDe(idsMat).map((v) => [v.date, v.motif === "vente" ? t("Stock vendu (au prix d'achat)", "Stock sold (at cost)") : v.motif === "usage" ? t("Stock utilisé", "Stock used") : v.motif === "perte" ? t("Stock perdu", "Stock lost") : v.motif === "maison" ? t("Stock pris pour la maison", "Stock taken home") : v.motif === "achat" ? t("Stock acheté", "Stock bought") : t("Stock déjà possédé", "Stock already owned"), { nom: (article(v.articleId) || {}).nom || "", valeur: v.valeur, actId: v.actId }])).filter((e) => e[0] && e[0].slice(0, 7) === cle).sort((a, b) => b[0].localeCompare(a[0]));
  const ouvertsAct = [...wm.querySelectorAll("details[open]")].map((e) => e.id);
  const vmDe = (a) => (modeleDe(a) === "momo" ? [...(B.virements || []), ...(B.virementsAnciens || [])].filter((v) => v.nature && caissesDe(a).includes(v.de) && caissesDe(a).includes(v.vers) && String(v.date).slice(0, 7) === cle).sort((x, y) => String(y.date).localeCompare(String(x.date)) || (y.ts || 0) - (x.ts || 0)) : []);
  const nbMv = (n) => n + " " + (n > 1 ? t("mouvements", "movements") : t("mouvement", "movement"));
  const mouvDe = (a, suf) => {
    const lst = a ? tx.filter((y) => caissesDe(a).includes(compteDe(y))) : tx, vmA = a ? vmDe(a) : vm, evA = a ? evMat.filter((e) => e[2].actId === a.id) : evMat;
    return subAcc("actMouvListe" + suf, nomMois(cle), nbMv(lst.length), lst.length ? lst.map(ligne).join("") : `<p class="settings-hint">${t("Rien noté ce mois-ci pour l'activité.", "Nothing recorded this month for the business.")}</p>`)
      + (vmA.length ? subAcc("actMouvVir" + suf, t("Dépôts, retraits et recharges", "Deposits, withdrawals and top-ups"), String(vmA.length), vmA.map((v) => `<div class="ledger-row"><span>${jourCourt(v.date)} · ${esc(NATURES()[v.nature] || "")}<small style="display:block;opacity:.7;">${esc(nomCompte(v.de))} → ${esc(nomCompte(v.vers))}</small></span><span class="num">${X.fmtNum(v.montant)}${(B.virements || []).some((x) => x.id === v.id) ? ` <button class="link-btn" data-vir-annuler="${esc(v.id)}">${t("Annuler", "Undo")}</button>` : ""}</span></div>`).join("")) : "")
      + (evA.length ? subAcc("actMouvMat" + suf, t("Stock et matériel", "Stock and equipment"), String(evA.length), evA.map(([d, lib, m]) => `<div class="ledger-row"><span>${jourCourt(d)} · ${esc(m.nom)}<small style="display:block;opacity:.7;">${lib}</small></span><span class="num">${X.fmtNum(m.valeur)}</span></div>`).join("")) : "");
  };
  wm.innerHTML = multi ? vivesActs().map((a) => bandeAct(a) + mouvDe(a, "_" + a.id)).join("") : mouvDe(act1 || null, "");
  ouvertsAct.forEach((k) => { const e = document.getElementById(k); if (e) e.open = true; });
  const sv = document.getElementById("finActVueSum"), sc = document.getElementById("finActCaisseSum"), sm = document.getElementById("finActMouvSum");
  if (sv) sv.textContent = t("Bénéfice : ", "Profit: ") + X.fmtNum(benef);
  if (sc) sc.textContent = X.fmtNum(caisse);
  if (sm) sm.textContent = tx.length + " " + (tx.length > 1 ? t("mouvements", "movements") : t("mouvement", "movement"));
  try { rendreClients(); } catch (err) { console.error("Clients et fournisseurs :", err); }
  try { rendreStock({ money, mois: C.moisDe(X.todayStr()), ouvrirInventaire, ouvrirSortie, ouvrirChoix, ouvrirArticle, ouvrirMateriel, acts: (act1 ? [act1] : vivesActs()).map((a) => ({ id: a.id, nom: a.nom, modele: modeleDe(a) })), t, esc }); } catch (err) { console.error("Stock et matériel :", err); }
  try { rendreBudgetAct(cle, D().transactions); } catch (err) { console.error("Budget d'activité :", err); }
}


/* ============================================================
   MOBILE MONEY : dépôt, retrait, recharge (étape K3 du chantier Finance)
   Une activité « Mobile Money » a deux caisses : Espèces et Unités (l'argent électronique). Un dépôt, un retrait ou une recharge ne sont JAMAIS des
   gains : ce sont des virements entre ces deux caisses (B.virements, champ « nature »). Seule la commission est un revenu (catégorie « Commission »).
   ============================================================ */
const NATURES = () => ({ depot: t("Dépôt d'un client", "Client deposit"), retrait: t("Retrait d'un client", "Client withdrawal"), recharge: t("Recharge de mon Mobile Money", "Top-up of my Mobile Money") });
function ouvrirEntreCaisses() {
  const a = activiteSel(); if (!a || modeleDe(a) !== "momo") return;
  const esp = B.comptes.find((c) => c.activiteId === a.id && c.role === "especes" && !c.archive), uni = B.comptes.find((c) => c.activiteId === a.id && c.role === "momo" && !c.archive); if (!esp || !uni) return;
  const sol = soldesParCompte();
  const radio = (v, txt, coche) => `<label class="bud-check"><input type="radio" name="ecNat" value="${v}"${coche ? " checked" : ""}> ${txt}</label>`;
  const m = ouvrir(`${entete(t("Dépôt, retrait, recharge", "Deposit, withdrawal, top-up"))}
    <p class="settings-hint">${t("Ces opérations déplacent l'argent entre tes deux caisses. Ce ne sont pas des gains : seule ta commission en est un (note-la avec « + Mouvement »).", "These operations move money between your two tills. They are not gains: only your commission is one (record it with “+ Movement”).")}</p>
    ${radio("depot", t("Un client dépose de l'argent : mes espèces montent, mon Mobile Money baisse", "A client deposits money: my cash goes up, my Mobile Money goes down"), true)}
    ${radio("retrait", t("Un client retire de l'argent : mes espèces baissent, mon Mobile Money monte", "A client withdraws money: my cash goes down, my Mobile Money goes up"), false)}
    ${radio("recharge", t("Je recharge mon Mobile Money avec mes espèces", "I top up my Mobile Money with my cash"), false)}
    <label class="field"><span>${t("Montant", "Amount")}</span><input class="text-input" id="ecMt" type="number" inputmode="numeric" min="0" placeholder="0"></label>
    <label class="field"><span>${t("Date", "Date")}</span><input class="text-input" id="ecDate" type="date" value="${esc(X.todayStr())}"></label>
    <p class="settings-hint" id="ecInfo"></p><p class="bud-err" id="budErr"></p>
    <div class="bud-actions"><button class="btn-primary" id="ecOk">${t("Enregistrer", "Save")}</button><button class="btn-secondary" data-bud-x>${t("Annuler", "Cancel")}</button></div>`);
  m.classList.add("ret-fen");
  const nat = () => { const r = m.querySelector('input[name="ecNat"]:checked'); return r ? r.value : "depot"; };
  const sens = () => (nat() === "depot" ? [uni, esp] : [esp, uni]);
  const info = () => {
    const [de] = sens(), mt = Math.round(num(m.querySelector("#ecMt").value)), reste = (sol[de.id] || 0) - mt;
    m.querySelector("#ecInfo").textContent = t("Dans ", "In ") + esp.nom + " : " + money(sol[esp.id] || 0) + " · " + t("Dans ", "In ") + uni.nom + " : " + money(sol[uni.id] || 0) + (mt && reste < 0 ? " — " + t("attention : ", "careful: ") + de.nom + t(" n'a pas assez.", " does not have enough.") : "");
  };
  m.addEventListener("input", info); m.addEventListener("change", info); info();
  m.querySelector("#ecOk").addEventListener("click", () => {
    const err = m.querySelector("#budErr"), mt = Math.round(num(m.querySelector("#ecMt").value)), date = m.querySelector("#ecDate").value;
    if (!mt) { err.textContent = t("Écris le montant.", "Write the amount."); return; }
    if (!date) { err.textContent = t("Choisis la date.", "Choose the date."); return; }
    const [de, vers] = sens();
    B.virements.push({ id: "vir_" + Date.now() + "_" + Math.random().toString(36).slice(2, 5), date, ts: Date.now(), de: de.id, vers: vers.id, montant: mt, nature: nat() });
    sauver(); fermer(); X.rerender(); rendreActivite();
  });
}

/* ============================================================
   CLIENTS ET FOURNISSEURS (étape K4 du chantier Finance)
   Données : B.credits = [{ id, activiteId, sens: "client"|"fournisseur", nom, montantInitial, montantRestant, echeance?, creeLe }]
   Séparé des dettes personnelles (DATA.dettes) : aucun effet sur le plan de dettes ni sur le budget personnel (les clients et fournisseurs comptent dans la valeur nette de l'activité).
   Une vente à crédit n'entre dans le bénéfice qu'au moment où l'argent arrive (bénéfice de caisse).
   ============================================================ */
export function totauxCredits(actId) {
  const vives = vivesActs().map((a) => a.id);
  const l = (B.credits || []).filter((c) => vives.includes(c.activiteId) && (!actId || c.activiteId === actId) && c.montantRestant > 0);
  const som = (s) => l.filter((c) => c.sens === s).reduce((a, c) => a + c.montantRestant, 0);
  return { clients: som("client"), fournisseurs: som("fournisseur") };
}
const catAvance = (a) => (modeleDe(a) === "service" ? "Avance de client" : modeleDe(a) === "momo" ? "Autre entrée" : "Ventes");
const catPaiementClient = (a) => (modeleDe(a) === "service" ? "Paiement de client" : modeleDe(a) === "momo" ? "Autre entrée" : "Ventes");
const alea5 = () => Math.random().toString(36).slice(2, 7);
/* Barre bleue du nom d'une activité (comme dans « Budget et charges ») : sert dans tous les accordéons de l'espace activité quand « Tout » montre plusieurs activités. */
const bandeAct = (a, droite) => `<p class="eyebrow caisse-act"><span>${esc(a.nom)}</span><span class="num">${droite || ""}</span></p>`;
function carteCredit(c, multi) {
  const a = (B.activites || []).find((x) => x.id === c.activiteId), client = c.sens === "client", ouverte = c.montantRestant > 0;
  const pct = c.montantInitial > 0 ? Math.min(100, Math.round(((c.montantInitial - c.montantRestant) / c.montantInitial) * 100)) : 100;
  let ech = "";
  if (c.echeance && ouverte) { const retard = c.echeance < X.todayStr(); ech = `<p class="dette-ech ${retard ? "late" : ""}">${retard ? "⚠ " : ""}${t("Échéance : ", "Due: ")}${jourCourt(c.echeance)}</p>`; }
  return `<div class="dette-track"><div class="dette-track-head"><p class="dette-track-title ${ouverte ? "" : "soldee"}">${esc(c.nom)}${c.facture ? ` · ${esc(c.facture)}` : ""}${multi && a ? ` · ${esc(a.nom)}` : ""}${ouverte ? "" : t(" — Soldé ✓", " — Settled ✓")}</p>${ouverte ? `<span class="dette-reste">${money(c.montantRestant)}</span>` : ""}</div>
    <div class="dette-progress-track"><div class="dette-progress-fill ${client ? "creance" : ""}" style="width:${pct}%;"></div></div>
    <p class="dette-track-nums">${money(c.montantInitial)} ${client ? t("à payer au départ", "to pay at the start") : t("dus au départ", "owed at the start")} · ${pct} % ${client ? t("encaissé", "received") : t("payé", "paid")}</p>${ech}
    <div class="dette-actions">${ouverte ? `<button type="button" class="btn-secondary" data-cr-pay="${esc(c.id)}">${client ? t("J'ai encaissé", "I was paid") : t("J'ai payé", "I paid")}</button>` : ""}<button type="button" class="poste-del" data-cr-del="${esc(c.id)}" title="${t("Supprimer", "Delete")}" aria-label="${t("Supprimer", "Delete")}">🗑</button></div></div>`;
}
function rendreClients() {
  const w = document.getElementById("budActClientsWrap"), s = document.getElementById("finActClientsSum"); if (!w) return;
  const sel = activiteSel(), multi = !sel && vivesActs().length > 1;
  const l = (B.credits || []).filter((c) => vivesActs().some((a) => a.id === c.activiteId) && (!sel || c.activiteId === sel.id));
  const tri = (x, y) => ((y.montantRestant > 0) - (x.montantRestant > 0)) || String(x.echeance || "9999").localeCompare(String(y.echeance || "9999"));
  const cl = l.filter((c) => c.sens === "client").sort(tri), fo = l.filter((c) => c.sens === "fournisseur").sort(tri), tot = totauxCredits(sel ? sel.id : "");
  const vide = (txt) => `<p class="settings-hint">${txt}</p>`;
  const titre = (txt, somme) => `<p class="eyebrow st-titre">${txt}${somme ? " · " + money(somme) : ""}</p>`;
  const acts = sel ? [sel] : vivesActs();
  w.innerHTML = acts.map((a) => {
    const cla = cl.filter((c) => c.activiteId === a.id), foa = fo.filter((c) => c.activiteId === a.id), ta = totauxCredits(a.id);
    return `${multi ? bandeAct(a) : ""}<div class="cr-boite cr-clients">${titre(t("Mes clients me doivent", "My clients owe me"), ta.clients)}
    ${cla.length ? cla.map((c) => carteCredit(c, false)).join("") : vide(t("Aucun client pour l'instant. Une commande avec avance, une vente à crédit : note-la ici pour ne rien oublier.", "No client yet. An order with a deposit, a sale on credit: note it here so nothing is forgotten."))}
    <div class="bud-liens" style="margin-top:10px;"><button class="link-btn" data-cr-new="client" data-cr-act="${esc(a.id)}">+ ${t("Client ou commande", "Client or order")}</button></div></div>
    <div class="cr-boite cr-fours">${titre(t("Je dois à mes fournisseurs", "I owe my suppliers"), ta.fournisseurs)}
    ${foa.length ? foa.map((c) => carteCredit(c, false)).join("") : vide(t("Aucun fournisseur à payer. Du tissu ou du stock pris à crédit : note-le ici.", "No supplier to pay. Fabric or stock taken on credit: note it here."))}
    <div class="bud-liens" style="margin-top:10px;"><button class="link-btn" data-cr-new="fournisseur" data-cr-act="${esc(a.id)}">+ ${t("Fournisseur", "Supplier")}</button></div></div>`;
  }).join("") + `<p class="settings-hint" style="margin:8px 0 0;">${t("Ces sommes ne sont pas encore dans ta caisse ni dans ton bénéfice : elles y entrent (ou en sortent) quand l'argent arrive vraiment.", "These amounts are not yet in your till or profit: they enter (or leave) when the money really moves.")}</p>`;
  if (s) s.textContent = (tot.clients || tot.fournisseurs) ? t("Clients : ", "Clients: ") + X.fmtNum(tot.clients) + " · " + t("Fournisseurs : ", "Suppliers: ") + X.fmtNum(tot.fournisseurs) : t("Aucun", "None");
}
function ouvrirCredit(sens, forceId) {
  const vives = vivesActs(); if (!vives.length) return;
  const sel = activiteSel(), client = sens === "client", choix = !sel && !forceId && vives.length > 1;
  const m = ouvrir(`${entete(client ? t("Nouveau client ou commande", "New client or order") : t("Nouveau fournisseur", "New supplier"))}
    ${choix ? `<label class="field"><span>${t("Pour quelle activité ?", "For which business?")}</span><select class="text-input" id="crAct">${vives.map((a) => `<option value="${esc(a.id)}">${esc(a.nom)}</option>`).join("")}</select></label>` : ""}
    <label class="field"><span>${t("Nom", "Name")}</span><input class="text-input" id="crNom" maxlength="60" autocomplete="off"></label>
    <label class="field"><span>${client ? t("Prix ou montant qu'il te doit en tout", "Price or total he owes you") : t("Montant que tu lui dois", "Amount you owe him")}</span><input class="text-input" id="crMt" type="number" inputmode="numeric" min="0" placeholder="0"></label>
    ${client ? `<label class="field"><span>${t("Avance déjà reçue (facultatif)", "Deposit already received (optional)")}</span><input class="text-input" id="crAv" type="number" inputmode="numeric" min="0" placeholder="0"></label>
    <label class="field"><span>${t("Avance reçue sur", "Deposit received on")}</span><select class="text-input" id="crCaisse"></select></label>` : ""}
    <label class="field"><span>${t("Échéance (facultatif)", "Due date (optional)")}</span><input class="text-input" id="crEch" type="date"></label>
    <p class="bud-err" id="budErr"></p>
    <div class="bud-actions"><button class="btn-primary" id="crOk">${t("Enregistrer", "Save")}</button><button class="btn-secondary" data-bud-x>${t("Annuler", "Cancel")}</button></div>`);
  m.classList.add("ret-fen");
  const actId = () => (m.querySelector("#crAct") ? m.querySelector("#crAct").value : (sel ? sel.id : (forceId || vives[0].id)));
  const majCaisses = () => { const cs = m.querySelector("#crCaisse"); if (cs) cs.innerHTML = caissesActivite(actId()).map((c) => `<option value="${esc(c.id)}">${esc(c.nom)}</option>`).join(""); };
  majCaisses(); if (m.querySelector("#crAct")) m.querySelector("#crAct").addEventListener("change", majCaisses);
  m.querySelector("#crOk").addEventListener("click", async () => {
    const err = m.querySelector("#budErr"), nom = m.querySelector("#crNom").value.trim(), mt = Math.round(num(m.querySelector("#crMt").value)), av = client ? Math.round(num(m.querySelector("#crAv").value)) : 0, ech = m.querySelector("#crEch").value;
    if (!nom) { err.textContent = t("Écris le nom.", "Write the name."); return; }
    if (!mt) { err.textContent = t("Écris le montant.", "Write the amount."); return; }
    if (av < 0 || av >= mt) { err.textContent = av >= mt && av > 0 ? t("Si tout est déjà payé, utilise « + Mouvement » : il n'y a rien à suivre ici.", "If everything is already paid, use “+ Entry”: nothing to track here.") : t("L'avance ne peut pas être négative.", "The deposit cannot be negative."); return; }
    const a = vives.find((x) => x.id === actId()), auj = X.todayStr(), cr = { id: "cr_" + Date.now() + "_" + alea5(), activiteId: a.id, sens, nom, montantInitial: mt, montantRestant: mt - av, creeLe: auj, ...(ech ? { echeance: ech } : {}) };
    m.querySelector("#crOk").disabled = true;
    if (!Array.isArray(B.credits)) B.credits = [];
    if (client) B.credits.push(cr); else ajouterDette(a.id, nom, mt, ech, false);
    sauver();
    if (av > 0) await X.ajouterMouvement({ id: "tx_" + Date.now() + "_" + alea5(), type: "revenu", category: catAvance(a), date: auj, note: t("Avance — ", "Deposit — ") + nom, amount: av, compte: m.querySelector("#crCaisse").value, credit: cr.id });
    fermer(); X.rerender(); rendreActivite();
  });
}
function ouvrirPaiementCredit(id) {
  const c = (B.credits || []).find((x) => x.id === id); if (!c || c.montantRestant <= 0) return;
  const a = (B.activites || []).find((x) => x.id === c.activiteId), client = c.sens === "client", cs = caissesActivite(c.activiteId), cats = CATS_MODELE[modeleDe(a)].depense;
  const m = ouvrir(`${entete(client ? t("J'ai encaissé", "I was paid") : t("J'ai payé", "I paid"))}
    <p class="settings-hint">${esc(c.nom)} · ${t("reste ", "left ")}${money(c.montantRestant)}</p>
    <label class="field"><span>${t("Montant", "Amount")}</span><input class="text-input" id="cpMt" type="number" inputmode="numeric" min="0" placeholder="${esc(String(c.montantRestant))}"></label>
    <label class="field"><span>${client ? t("Reçu sur", "Received on") : t("Payé avec", "Paid with")}</span><select class="text-input" id="cpCaisse">${cs.map((x) => `<option value="${esc(x.id)}">${esc(x.nom)}</option>`).join("")}</select></label>
    ${client || c.montantRestant <= partStock(c) ? "" : `<label class="field"><span>${t("Catégorie", "Category")}</span><select class="text-input" id="cpCat">${cats.filter((x) => !(partStock(c) > 0 && CATS_STOCK.includes(x))).map((x) => `<option>${esc(x)}</option>`).join("")}</select></label>`}
    ${partStock(c) > 0 ? `<p class="settings-hint">${t("Ce stock est déjà dans ton stock : payer fait seulement sortir l'argent, le bénéfice ne change pas.", "This stock is already in your stock: paying only moves the money out, profit does not change.")}</p>` : ""}
    <label class="field"><span>${t("Date", "Date")}</span><input class="text-input" id="cpDate" type="date" value="${esc(X.todayStr())}"></label>
    <p class="bud-err" id="budErr"></p>
    <div class="bud-actions"><button class="btn-primary" id="cpOk">${t("Enregistrer", "Save")}</button><button class="btn-secondary" data-bud-x>${t("Annuler", "Cancel")}</button></div>`);
  m.classList.add("ret-fen");
  m.querySelector("#cpOk").addEventListener("click", async () => {
    const err = m.querySelector("#budErr"), mt = Math.round(num(m.querySelector("#cpMt").value)), date = m.querySelector("#cpDate").value || X.todayStr();
    if (!mt || mt <= 0) { err.textContent = t("Écris le montant.", "Write the amount."); return; }
    if (mt > c.montantRestant) { err.textContent = t("Le montant dépasse le reste (", "The amount is more than what is left (") + money(c.montantRestant) + ")."; return; }
    m.querySelector("#cpOk").disabled = true;
    const ps = client ? 0 : Math.min(mt, partStock(c)), compte = m.querySelector("#cpCaisse").value, cat = m.querySelector("#cpCat"), catS = modeleDe(a) === "service" ? CATS_STOCK[1] : CATS_STOCK[0];
    if (!client) c.resteStock = partStock(c) - ps;   // le stock est payé en premier
    const plusClient = {};
    if (client && c.ventes) {   // vente à crédit : la part du coût qui correspond à l'argent reçu entre dans le bénéfice maintenant
      const cout = mt >= c.montantRestant ? (c.resteCout || 0) : Math.round((c.resteCout || 0) * mt / c.montantRestant);
      c.resteCout = (c.resteCout || 0) - cout; plusClient.coutCredit = cout; if (cout) plusClient.coutStock = cout;
    }
    c.montantRestant -= mt; sauver();
    const noter = (montant, category, plus) => X.ajouterMouvement({ id: "tx_" + Date.now() + "_" + alea5(), type: client ? "revenu" : "depense", category, date, note: (client ? t("Paiement — ", "Payment — ") : t("Payé à ", "Paid to ")) + c.nom, amount: montant, compte, credit: c.id, ...plus });
    if (ps > 0) await noter(ps, catS, { stock: true });
    if (mt > ps) await noter(mt - ps, client ? catPaiementClient(a) : cat.value, plusClient);
    fermer(); X.rerender(); rendreActivite();
  });
}
function supprimerCredit(id) {
  const c = (B.credits || []).find((x) => x.id === id); if (!c) return;
  if (c.sens === "client" && c.ventes && c.montantRestant > 0) { retirerCreance(c); return; }
  if (!confirm(t("Supprimer « " + c.nom + " » de la liste ? Les mouvements déjà enregistrés restent dans ta caisse." + (c.achatStock ? " Le stock entré à cet achat reste aussi : corrige-le dans le stock si besoin." : ""), "Delete “" + c.nom + "” from the list? Movements already recorded stay in your till." + (c.achatStock ? " The stock entered with this purchase stays too: fix it in stock if needed." : "")))) return;
  B.credits = B.credits.filter((x) => x.id !== id); sauver(); rendreActivite();
}
/* Une vente à crédit ne s'efface pas en silence : erreur de saisie (le stock revient) ou client qui ne paiera pas (c'est une perte). */
function retirerCreance(c) {
  const intacte = c.montantRestant === c.montantInitial && c.ventes.reduce((s, v) => s + v.total, 0) === c.montantInitial;
  const a = (B.activites || []).find((x) => x.id === c.activiteId);
  const m = ouvrir(`${entete(t("Retirer « ", "Remove “") + esc(c.nom) + t(" »", "”"))}
    <p class="settings-hint">${t("Il reste ", "Still owed: ")}${money(c.montantRestant)}${t(" à recevoir. Que s'est-il passé ?", ". What happened?")}</p>
    ${intacte ? `<button type="button" class="btn-secondary full" id="rcErreur">${t("Noté par erreur : le stock revient", "Recorded by mistake: stock comes back")}</button>` : ""}
    <button type="button" class="btn-secondary full" id="rcPerte" style="margin-top:10px;">${t("Il ne paiera pas : c'est une perte", "They will not pay: it is a loss")}</button>
    <p class="bud-err" id="budErr"></p><div class="bud-actions"><button type="button" class="btn-secondary" data-bud-x>${t("Annuler", "Cancel")}</button></div>`);
  m.classList.add("ret-fen");
  const oter = () => { B.credits = B.credits.filter((x) => x.id !== c.id); sauver(); fermer(); X.rerender(); rendreActivite(); };
  const err = m.querySelector("#rcErreur");
  if (err) err.addEventListener("click", () => {
    if (stockActuel() === undefined) { m.querySelector("#budErr").textContent = t("Connexion en cours, réessaie.", "Still connecting, try again."); return; }
    oublierTx(c.ventes.map((v) => v.id)); oter();
  });
  m.querySelector("#rcPerte").addEventListener("click", async (e) => {
    e.target.disabled = true;
    const cout = c.resteCout || 0, caisse = caissesOuvertes(a)[0];
    // Mouvement à 0 : aucun argent ne bouge, mais le coût de la marchandise partie réduit le bénéfice.
    if (cout > 0 && caisse) await X.ajouterMouvement({ id: "tx_" + Date.now() + "_" + alea5(), type: "revenu", category: "Ventes", date: X.todayStr(), note: (t("Jamais payé — ", "Never paid — ") + c.nom).slice(0, 80), amount: 0, compte: caisse.id, coutStock: cout });
    oter();
  });
}

/* ============================================================
   BUDGET ET CHARGES D'UNE ACTIVITÉ (étape K5 du chantier Finance)
   Plus léger que le budget personnel (pas de répartition 10/10/10/70) : un objectif de bénéfice du mois, des charges fixes (loyer, ouvrier,
   électricité, communication…) et une réserve (ce qu'on veut toujours garder en caisse). Données : B.budgetAct = { [idActivité]: { objectif, reserve,
   charges: [{ id, nom, montant, cat }] } }. Rien n'est enregistré comme mouvement : une charge se « coche » toute seule quand on note la dépense
   de la même catégorie avec + Mouvement (aucun double comptage, aucun effet sur le bénéfice ni sur l'argent personnel).
   ============================================================ */
export function beneficeActivite(a, cle, txs) {
  const ids = caissesDe(a), l = (txs || []).filter((x) => x.date && x.date.slice(0, 7) === cle && ids.includes(compteDe(x)));
  const entrees = l.filter((x) => x.type === "revenu" && x.category !== CAT_APPORT_ACT && x.category !== CAT_VENTE_MAT).reduce((s, x) => s + x.amount, 0), sorties = l.filter((x) => x.type === "depense" && !horsBenef(x)).reduce((s, x) => s + x.amount, 0);
  const cout = coutVendu(l);
  return { entrees, sorties, cout, benef: entrees - sorties - cout };
}
export function suiviCharges(a, cle, txs) {
  const bg = (B.budgetAct || {})[a.id] || {}, ids = caissesDe(a);
  const pool = {};   // dépenses du mois par catégorie ; si deux charges ont la même catégorie, ce qui est payé s'applique dans l'ordre
  (txs || []).filter((x) => x.type === "depense" && !horsBenef(x) && x.date && x.date.slice(0, 7) === cle && ids.includes(compteDe(x))).forEach((x) => { pool[x.category] = (pool[x.category] || 0) + x.amount; });
  const lignes = (bg.charges || []).map((c) => { const p = Math.min(c.montant, pool[c.cat] || 0); pool[c.cat] = (pool[c.cat] || 0) - p; return { ...c, paye: p, reste: c.montant - p }; });
  return { lignes, total: lignes.reduce((s, c) => s + c.montant, 0), reste: lignes.reduce((s, c) => s + c.reste, 0), objectif: bg.objectif || 0, reserve: bg.reserve || 0 };
}
function blocBudgetAct(a, cle, txs, bande) {
  const s = suiviCharges(a, cle, txs), bf = beneficeActivite(a, cle, txs), sol = soldeActivite(a);
  const barre = (pct, cls) => `<div class="dette-progress-track" style="margin:6px 0;"><div class="dette-progress-fill ${cls || ""}" style="width:${Math.max(0, Math.min(100, pct))}%;"></div></div>`;
  const obj = s.objectif ? `<p class="eyebrow">${t("Objectif de bénéfice", "Profit goal")} · ${nomMois(cle)}</p>${barre(bf.benef / s.objectif * 100)}
    <div class="ledger-row"><span>${t("Bénéfice du mois", "Profit of the month")}</span><span class="num">${X.fmtNum(bf.benef)} / ${X.fmtNum(s.objectif)}</span></div>
    <p class="settings-hint" style="margin:6px 0 0;">${bf.benef >= s.objectif ? t("Objectif atteint ✓ Bravo.", "Goal reached ✓ Well done.") : t("Il te reste ", "You still need ") + money(s.objectif - Math.max(0, bf.benef)) + t(" à gagner ce mois-ci.", " to reach it this month.")}</p>`
    : `<p class="settings-hint" style="margin:0 0 6px;">${t("Pas encore d'objectif de bénéfice pour ce mois. Fixe-t'en un : ce qui se mesure s'améliore.", "No profit goal yet. Set one: what is measured improves.")}</p>`;
  const ch = `<p class="eyebrow" style="margin-top:12px;">${t("Charges fixes du mois", "Fixed costs of the month")}${s.total ? " · " + money(s.total) : ""}</p>`
    + (s.lignes.length ? s.lignes.map((c) => `<div class="ledger-row"><span>${esc(c.nom)}<small style="display:block;opacity:.7;">${esc(c.cat)} · ${money(c.montant)}</small></span><span class="num">${c.reste > 0 ? (c.paye > 0 ? t("reste ", "left ") : "") + X.fmtNum(c.reste) : "✓"} <button type="button" class="poste-del" data-ba-del="${esc(a.id)}|${esc(c.id)}" title="${t("Supprimer", "Delete")}" aria-label="${t("Supprimer", "Delete")}">🗑</button></span></div>`).join("")
      + `<p class="settings-hint" style="margin:6px 0 0;">${s.reste > 0 ? t("Encore à payer : ", "Still to pay: ") + money(s.reste) + ". " : t("Toutes les charges du mois sont payées ✓ ", "All the month's costs are paid ✓ ")}${t("Note la dépense avec « + Mouvement » (même catégorie) : la ligne se coche toute seule.", "Record the expense with “+ Entry” (same category): the line ticks itself.")}</p>`
      : `<p class="settings-hint">${t("Aucune charge fixe. Ajoute le loyer, l'ouvrier, l'électricité, la communication : tu sauras toujours ce qu'il faut couvrir.", "No fixed costs yet. Add rent, worker, electricity, communication: you will always know what must be covered.")}</p>`);
  const res = s.reserve ? `<p class="eyebrow" style="margin-top:12px;">${t("Réserve de l'activité", "Business reserve")}</p>${barre(sol / s.reserve * 100, sol >= s.reserve ? "" : "creance")}
    <div class="ledger-row"><span>${t("Dans la caisse", "In the till")}</span><span class="num">${X.fmtNum(sol)} / ${X.fmtNum(s.reserve)}</span></div>
    <p class="settings-hint" style="margin:6px 0 0;">${sol >= s.reserve ? t("Ta réserve est là ✓ : ton activité peut tenir en cas de mauvais mois.", "Your reserve is there ✓: your business can hold on through a bad month.") : t("Il manque ", "Missing: ") + money(s.reserve - sol) + t(" pour ta réserve : ne le sors pas de la caisse.", " for your reserve: do not take it out of the till.")}</p>` : "";
  return `${bande ? bandeAct(a) : ""}${obj}${ch}${res}
    <div class="bud-liens" style="margin:10px 0 4px;"><button type="button" class="link-btn" data-ba-new="${esc(a.id)}">+ ${t("Charge fixe", "Fixed cost")}</button><button type="button" class="link-btn" data-ba-obj="${esc(a.id)}">${t("Objectif et réserve", "Goal and reserve")}</button></div>`;
}
function rendreBudgetAct(cle, txs) {
  const w = document.getElementById("budActBudgetWrap"), sm = document.getElementById("finActBudgetSum"); if (!w) return;
  const sel = activiteSel(), acts = sel ? [sel] : vivesActs();
  w.innerHTML = acts.map((a) => blocBudgetAct(a, cle, txs, !sel && acts.length > 1)).join("");
  rendrePrix(acts, !sel && acts.length > 1);
  rendreTreso(acts, !sel && acts.length > 1, C.moisDe(X.todayStr()), (a) => suiviCharges(a, C.moisDe(X.todayStr()), txs).reste);
  rendreFactures(acts, !sel && acts.length > 1);
  const reste = acts.reduce((s, a) => s + suiviCharges(a, cle, txs).reste, 0), objs = acts.filter((a) => suiviCharges(a, cle, txs).objectif);
  if (sm) sm.textContent = reste > 0 ? t("Charges à payer : ", "Costs to pay: ") + X.fmtNum(reste) : objs.length ? t("Objectif : ", "Goal: ") + X.fmtNum(objs.reduce((s, a) => s + suiviCharges(a, cle, txs).objectif, 0)) : t("À régler", "To set up");
}
function enregistrerBudgetAct(actId, f) {
  if (!B.budgetAct || typeof B.budgetAct !== "object") B.budgetAct = {};
  const b = B.budgetAct[actId] || { charges: [] }; f(b);
  if (!b.objectif) delete b.objectif; if (!b.reserve) delete b.reserve;
  if (!(b.charges || []).length) delete b.charges;
  if (Object.keys(b).length) B.budgetAct[actId] = b; else delete B.budgetAct[actId];
  sauver(); rendreActivite();
}
function ouvrirObjectifAct(actId) {
  const a = vivesActs().find((x) => x.id === actId); if (!a) return;
  const bg = (B.budgetAct || {})[a.id] || {};
  const m = ouvrir(`${entete(t("Objectif et réserve", "Goal and reserve") + " · " + esc(a.nom))}
    <label class="field"><span>${t("Objectif de bénéfice par mois (0 = aucun)", "Monthly profit goal (0 = none)")}</span><input class="text-input" id="baObj" type="number" inputmode="numeric" min="0" value="${bg.objectif || ""}" placeholder="0"></label>
    <label class="field"><span>${t("Réserve à toujours garder en caisse (0 = aucune)", "Reserve to always keep in the till (0 = none)")}</span><input class="text-input" id="baRes" type="number" inputmode="numeric" min="0" value="${bg.reserve || ""}" placeholder="0"></label>
    <p class="settings-hint">${t("La réserve est l'argent de sécurité de l'activité (stock à racheter, mauvais mois). Elle reste dans la caisse : ce n'est pas une dépense.", "The reserve is the safety money of the business (stock to rebuy, bad months). It stays in the till: it is not an expense.")}</p>
    <div class="bud-actions"><button class="btn-primary" id="baOk">${t("Enregistrer", "Save")}</button><button class="btn-secondary" data-bud-x>${t("Annuler", "Cancel")}</button></div>`);
  m.classList.add("ret-fen");
  m.querySelector("#baOk").addEventListener("click", () => { const o = Math.round(num(m.querySelector("#baObj").value)), r = Math.round(num(m.querySelector("#baRes").value)); fermer(); enregistrerBudgetAct(a.id, (b) => { b.objectif = o; b.reserve = r; }); });
}
function ouvrirChargeAct(actId) {
  const a = vivesActs().find((x) => x.id === actId); if (!a) return;
  const cats = CATS_MODELE[modeleDe(a)].depense.filter((c) => c !== CAT_MATERIEL);
  const m = ouvrir(`${entete(t("Nouvelle charge fixe", "New fixed cost") + " · " + esc(a.nom))}
    <label class="field"><span>${t("Nom (ex. Loyer de l'atelier)", "Name (e.g. Workshop rent)")}</span><input class="text-input" id="bcNom" maxlength="60" autocomplete="off"></label>
    <label class="field"><span>${t("Montant par mois", "Amount per month")}</span><input class="text-input" id="bcMt" type="number" inputmode="numeric" min="0" placeholder="0"></label>
    <label class="field"><span>${t("Catégorie (celle que tu choisiras en notant la dépense)", "Category (the one you will pick when recording the expense)")}</span><select class="text-input" id="bcCat">${cats.map((c) => `<option>${esc(c)}</option>`).join("")}</select></label>
    <p class="bud-err" id="budErr"></p>
    <div class="bud-actions"><button class="btn-primary" id="bcOk">${t("Enregistrer", "Save")}</button><button class="btn-secondary" data-bud-x>${t("Annuler", "Cancel")}</button></div>`);
  m.classList.add("ret-fen");
  m.querySelector("#bcOk").addEventListener("click", () => {
    const nom = m.querySelector("#bcNom").value.trim(), mt = Math.round(num(m.querySelector("#bcMt").value)), cat = m.querySelector("#bcCat").value;
    if (!nom) { m.querySelector("#budErr").textContent = t("Écris le nom.", "Write the name."); return; }
    if (!mt) { m.querySelector("#budErr").textContent = t("Écris le montant.", "Write the amount."); return; }
    fermer(); enregistrerBudgetAct(a.id, (b) => { b.charges = b.charges || []; b.charges.push({ id: "ch_" + Date.now() + "_" + Math.random().toString(36).slice(2, 5), nom, montant: mt, cat }); });
  });
}
function supprimerChargeAct(clef) {
  const [aid, cid] = String(clef).split("|"), c = (((B.budgetAct || {})[aid] || {}).charges || []).find((x) => x.id === cid); if (!c) return;
  if (!confirm(t("Supprimer la charge « " + c.nom + " » ? Les dépenses déjà notées restent dans ta caisse.", "Delete the cost “" + c.nom + "”? Expenses already recorded stay in your till."))) return;
  enregistrerBudgetAct(aid, (b) => { b.charges = (b.charges || []).filter((x) => x.id !== cid); });
}

/* ============================================================
   RETIRER UNE ACTIVITÉ (étape K2 bis du chantier Finance)
   L'argent de la caisse ne disparaît jamais sans destination : vers une autre activité, vers une nouvelle activité, ou « Je me paie ».
   Historique : « garder » (conseillé : l'activité est rangée, ses mouvements restent) ou « effacer » (l'activité, ses mouvements et son compte disparaissent).
   ============================================================ */
const MODELES_OK = (m) => (MODELES()[m] ? m : "autre");
/* Mois à charger pour retrouver tous les mouvements d'une activité (depuis sa création ou le dernier réajustement, avec de la marge). */
function moisDeActivite(a) {
  const dates = [a && a.creeLe, B.situationRef && B.situationRef.date].filter(Boolean).sort();
  let k = C.moisDe(dates[0] || X.todayStr()); for (let i = 0; i < 6; i++) k = C.moisPrecedent(k);
  const cles = [], fin = C.moisDe(X.todayStr());
  for (; k <= fin && cles.length < 48; k = C.moisSuivant(k)) cles.push(k);
  return cles;
}
/* Fait le travail (testé au banc d'essai). o = { actId, dest: "autre"|"nouvelle"|"paie"|"", vers, nouvelle: { nom, modele }, historique: "garder"|"effacer" }. */
export async function retirerActivite(o) {
  const act = vivesActs().find((a) => a.id === o.actId); if (!act) return { err: t("Cette activité n'existe plus.", "This business no longer exists.") };
  const cais = caissesDe(act).map((id) => B.comptes.find((c) => c.id === id)).filter(Boolean); if (!cais.length) return { err: t("Caisse introuvable.", "Till not found.") };
  const compte = cais[0], idsCaisses = cais.map((c) => c.id), sol0 = soldesParCompte(), solde = soldeActivite(act, sol0), auj = X.todayStr(), ts = Date.now(), alea = () => Math.random().toString(36).slice(2, 7);
  let entree = null, idsEnPlus = [];
  // Plusieurs caisses (Mobile Money : espèces + unités) : tout est d'abord ramené dans la caisse principale, pour que le solde suive ensemble
  const ramener = () => cais.slice(1).forEach((c, i) => { const s = sol0[c.id] || 0; if (s > 0) B.virements.push({ id: "vir_" + ts + "_" + alea(), date: auj, ts: ts + i, de: c.id, vers: compte.id, montant: s }); });
  if (solde > 0) {
    if (o.dest === "autre") {
      const a2 = vivesActs().find((a) => a.id === o.vers && a.id !== act.id); if (!a2) return { err: t("Choisis l'autre activité.", "Choose the other business.") };
      ramener();
      B.virements.push({ id: "vir_" + ts + "_" + alea(), date: auj, ts: ts + 10, de: compte.id, vers: a2.caisse, montant: solde });
    } else if (o.dest === "nouvelle") {
      const nom = String((o.nouvelle && o.nouvelle.nom) || "").trim();
      if (!nom) return { err: t("Donne un nom à la nouvelle activité.", "Give the new business a name.") };
      if (vivesActs().some((a) => a.id !== act.id && a.nom.toLowerCase() === nom.toLowerCase())) return { err: t("Deux activités ne peuvent pas avoir le même nom.", "Two businesses cannot have the same name.") };
      ramener();
      const nv = creerActivite(nom, MODELES_OK(o.nouvelle.modele), 0, 0, 0);
      B.virements.push({ id: "vir_" + ts + "_" + alea(), date: auj, ts: ts + 10, de: compte.id, vers: nv.cid, montant: solde });
    } else if (o.dest === "paie") {
      const vers = B.comptes.find((c) => c.id === o.vers && c.type !== "activite"); if (!vers) return { err: t("Choisis où tu reçois l'argent.", "Choose where you receive the money.") };
      ramener();
      const gid = "paie_" + ts + "_" + alea();
      const sortie = { id: "tx_" + (ts + 20) + "_" + alea(), type: "depense", category: CAT_PAIE, date: auj, note: t("Je me paie → ", "Pay myself → ") + vers.nom, amount: solde, compte: compte.id, paie: gid };
      entree = { id: "tx_" + (ts + 21) + "_" + alea(), type: "revenu", category: CAT_PAIE, date: auj, note: t("Je me paie (depuis ", "Pay myself (from ") + compte.nom + ")", amount: solde, compte: vers.id, paie: gid };
      await X.ajouterMouvement(sortie); await X.ajouterMouvement(entree); idsEnPlus.push(sortie.id);
    } else return { err: t("Choisis ce que tu fais du solde.", "Choose what to do with the balance.") };
  }
  if (o.historique === "effacer") {
    await charger(moisDeActivite(act));
    const ids = D().transactions.filter((x) => idsCaisses.includes(compteDe(x))).map((x) => x.id).concat(idsEnPlus);
    await X.effacerMouvements([...new Set(ids)]);
    B.comptes = B.comptes.filter((c) => !idsCaisses.includes(c.id));
    B.activites = B.activites.filter((a) => a.id !== act.id);
    B.credits = (B.credits || []).filter((c) => c.activiteId !== act.id);
    if (B.budgetAct) delete B.budgetAct[act.id];
    B.prix = (B.prix || []).filter((p) => p.actId !== act.id);
    B.docs = (B.docs || []).filter((d) => d.actId !== act.id);
    if (!B.comptes.some((c) => c.type === "activite") && B.situationRef) {   // plus aucune activité : le disponible reprend l'ancienne formule, sur les endroits personnels seulement
      B.situationRef.total = B.comptes.reduce((a, c) => a + (c.solde || 0), 0);
    }
  } else { act.archivee = true; act.archiveeLe = auj; cais.forEach((c) => { c.archive = true; }); }
  if (actSel === act.id) actSel = "tout";
  sauver();
  return { ok: true, entree };
}
async function ouvrirRetrait() {
  const vives = vivesActs(); if (!vives.length) return;
  await Promise.all(vives.map((a) => charger(moisDeActivite(a))));
  const sol = soldesParCompte(), pers = B.comptes.filter((c) => c.type !== "activite" && !c.archive);
  const nb = (a) => D().transactions.filter((x) => caissesDe(a).includes(compteDe(x))).length;
  const opt = (l, sel) => l.map((a) => `<option value="${esc(a.id)}"${a.id === sel ? " selected" : ""}>${esc(a.nom)}</option>`).join("");
  const radio = (nom, val, txt, coche) => `<label class="bud-check"><input type="radio" name="${nom}" value="${val}"${coche ? " checked" : ""}> ${txt}</label>`;
  const m = ouvrir(`${entete(t("Retirer une activité", "Remove a business"))}
    <label class="field"><span>${t("Quelle activité ?", "Which business?")}</span><select id="retAct">${opt(vives, activiteSel() ? activiteSel().id : vives[0].id)}</select></label>
    <p class="settings-hint" id="retInfo"></p>
    <div id="retDest">
      <p class="reg-question">${t("Que fais-tu de ce solde ?", "What do you do with this balance?")}</p>
      ${radio("retDest", "autre", t("Le mettre dans une autre activité", "Put it in another business"), false)}
      <select id="retAutre" class="text-input"></select>
      ${radio("retDest", "nouvelle", t("Le mettre dans une nouvelle activité", "Put it in a new business"), false)}
      <div id="retNouv" hidden><input id="retNom" class="text-input" maxlength="30" placeholder="${t("Nom de la nouvelle activité", "Name of the new business")}"><select id="retMod" class="text-input">${Object.keys(MODELES()).map((k) => `<option value="${k}">${esc(MODELES()[k].nom)}</option>`).join("")}</select></div>
      ${pers.length ? radio("retDest", "paie", t("Me le payer (il devient mon argent personnel)", "Pay it to myself (it becomes my personal money)"), false) : ""}
      <select id="retVers" class="text-input" hidden>${pers.map((c) => `<option value="${esc(c.id)}">${esc(c.nom)}</option>`).join("")}</select>
      <p class="settings-hint">${t("Pour acheter du matériel avec ce solde : mets-le d'abord dans l'activité voulue, puis note l'achat avec « + Mouvement ».", "To buy equipment with this balance: first put it in the business you want, then record the purchase with “+ Movement”.")}</p>
    </div>
    <div id="retMat"></div>
    <p class="reg-question">${t("Que fais-tu de son historique ?", "What do you do with its history?")}</p>
    ${radio("retHist", "garder", `<b>${t("Garder l'historique", "Keep the history")}</b> ${t("(conseillé)", "(recommended)")}`, true)}
    <p class="settings-hint" id="retHintG">${t("L'activité disparaît de ton écran, mais ses mouvements restent gardés. Tu gardes les leçons de cette activité (ce qui a marché, ce qui a coûté trop cher) pour mieux faire la prochaine fois. Tes comptes restent clairs : les bénéfices et la dîme des mois passés ne changent pas.", "The business disappears from your screen, but its movements are kept. You keep the lessons of this business (what worked, what cost too much) to do better next time. Your accounts stay clear: past profits and tithe do not change.")}</p>
    ${radio("retHist", "effacer", `<b>${t("Tout effacer", "Erase everything")}</b>`, false)}
    <p class="settings-hint" id="retHintE"></p>
    <p class="bud-err" id="budErr"></p>
    <div class="bud-actions"><button class="btn-primary" id="retOk">${t("Retirer", "Remove")}</button><button class="btn-secondary" data-bud-x>${t("Annuler", "Cancel")}</button></div>`);
  m.classList.add("ret-fen");
  const val = (n) => { const r = m.querySelector(`input[name="${n}"]:checked`); return r ? r.value : ""; };
  const maj = () => {
    const a = vives.find((x) => x.id === m.querySelector("#retAct").value), s = soldeActivite(a, sol), autres = vives.filter((x) => x.id !== a.id);
    m.querySelector("#retInfo").textContent = s > 0 ? t("La caisse de ", "The till of ") + a.nom + t(" contient ", " holds ") + money(s) + "." : s === 0 ? t("La caisse de ", "The till of ") + a.nom + t(" est vide.", " is empty.") : t("La caisse de ", "The till of ") + a.nom + t(" est en négatif : ", " is negative: ") + money(s) + ".";
    m.querySelector("#retDest").hidden = s <= 0;
    const ra = m.querySelector('input[value="autre"]'); ra.disabled = !autres.length; if (!autres.length && ra.checked) ra.checked = false;
    { const ra2 = m.querySelector("#retAutre"), ancien = ra2.value; ra2.innerHTML = opt(autres, ancien); } m.querySelector("#retAutre").hidden = !autres.length || val("retDest") !== "autre";
    m.querySelector("#retNouv").hidden = val("retDest") !== "nouvelle"; m.querySelector("#retVers").hidden = val("retDest") !== "paie";
    const n = nb(a);
    m.querySelector("#retHintE").textContent = t("L'activité", "The business") + (n ? t(" et ses ", " and its ") + n + t(n > 1 ? " mouvements seront effacés" : " mouvement sera effacé", n > 1 ? " movements will be erased" : " movement will be erased") : t(" sera effacée", " will be erased")) + t(" pour de bon. Attention : cela peut changer d'autres chiffres, comme les bénéfices des mois passés et la dîme si elle est calculée sur le bénéfice. Utile pour effacer des essais.", " for good. Careful: this can change other figures, such as past months' profit and the tithe if it is based on profit. Useful to erase tests.");
  };
  let matDe = "";
  const majMat = () => {
    const a = vives.find((x) => x.id === m.querySelector("#retAct").value), autres = vives.filter((x) => x.id !== a.id), box = m.querySelector("#retMat");
    if (matDe !== a.id) {
      matDe = a.id;
      const l = materielsDe([a.id]).filter(present);
      box.innerHTML = l.length ? `<p class="reg-question">${t("Que devient ce matériel ?", "What happens to this equipment?")}</p>` + l.map((x) => `<div class="act-ligne" data-rm="${esc(x.id)}"><b>${esc(x.nom)}</b>
        <select class="text-input" data-rm-choix><option value="garde">${t("Je le garde", "I keep it")}</option><option value="vendu">${t("Je l'ai vendu", "I sold it")}</option>${autres.length ? `<option value="autre">${t("Il sert à une autre activité", "Another business uses it")}</option>` : ""}<option value="hors">${t("Je ne l'ai plus", "I no longer have it")}</option></select>
        <select class="text-input" data-rm-act aria-label="${t("Quelle activité", "Which business")}" hidden>${opt(autres)}</select>
        ${blocVente(a.id)}
        <p class="st-aide" data-rm-info></p></div>`).join("") : "";
    }
    const INFOS = { garde: t("Il reste à toi et compte dans ta valeur nette.", "It stays yours and counts in your net worth."), hors: t("Il sort de ta liste et ne compte plus. Aucun argent ne bouge.", "It leaves your list and no longer counts. No money moves.") };
    box.querySelectorAll("[data-rm]").forEach((r) => {
      const c = r.querySelector("[data-rm-choix]").value, v = r.querySelector(".vente"), info = r.querySelector("[data-rm-info]");
      r.querySelector("[data-rm-act]").hidden = c !== "autre"; v.hidden = c !== "vendu"; majVente(v);
      info.textContent = INFOS[c] || ""; info.hidden = !INFOS[c];
    });
  };
  m.addEventListener("change", () => { maj(); majMat(); }); maj(); majMat();
  m.querySelector("#retOk").addEventListener("click", async () => {
    const err = m.querySelector("#budErr"), a = vives.find((x) => x.id === m.querySelector("#retAct").value), hist = val("retHist"), s = soldeActivite(a, sol);
    if (hist === "effacer" && !confirm(t("Effacer définitivement cette activité et son historique ?", "Permanently erase this business and its history?"))) return;
    const choix = [...m.querySelectorAll("[data-rm]")].map((r) => ({ id: r.dataset.rm, c: r.querySelector("[data-rm-choix]").value, act: r.querySelector("[data-rm-act]").value, ...lireVente(r.querySelector(".vente")) }));
    if (choix.some((x) => x.c === "vendu" && !(x.prix > 0 && x.lieu))) { err.textContent = t("Écris le prix de chaque matériel vendu.", "Write the price of each item sold."); return; }
    m.querySelector("#retOk").disabled = true;
    choix.filter((x) => x.c !== "hors").forEach((x) => modifierMateriel(x.id, { detache: true }, X.todayStr()));
    const r = await retirerActivite({ actId: a.id, dest: s > 0 ? val("retDest") : "", vers: val("retDest") === "autre" ? m.querySelector("#retAutre").value : m.querySelector("#retVers").value, nouvelle: { nom: m.querySelector("#retNom").value, modele: m.querySelector("#retMod").value }, historique: hist });
    if (r.err) { err.textContent = r.err; m.querySelector("#retOk").disabled = false; return; }
    for (const x of choix) {
      if (x.c === "vendu") await vendreMateriel(x.id, x.prix, x.lieu);
      else modifierMateriel(x.id, x.c === "garde" ? { actId: "" } : x.c === "autre" ? { actId: x.act } : { etat: "hors" }, X.todayStr());
    }
    fermer(); X.rerender(); rendreActivite();
    if (r.entree) apresRevenu(r.entree);
  });
}

/* ============================================================
   MA VALEUR NETTE DANS LE TEMPS (étape C du chantier Finance, voir CHANTIER-FINANCE.md)
   Valeur nette = argent disponible + épargne (somme « déjà » des projets) + ce qu'on me doit − ce que je dois.
   Un instantané par mois (B.situation) est pris à chaque mise à jour des soldes, et au 1er affichage d'un nouveau mois ;
   le mois en cours est toujours dessiné avec la valeur du moment. La courbe montre les 6 derniers mois.
   ============================================================ */
/* Pure : à partir de l'argent disponible, des projets d'épargne et des dettes. */
export function calculerValeur(dispo, projets, dettes, activite) {
  const epargne = (projets || []).reduce((a, p) => a + (p.deja || 0), 0);
  const ouvertes = (dettes || []).filter((d) => !d.abandon && d.montantRestant > 0);
  const somme = (sens) => ouvertes.filter((d) => (d.sens === "du" ? "du" : "dois") === sens).reduce((a, d) => a + d.montantRestant, 0);
  const creances = somme("du"), dues = somme("dois");
  const act = Math.round(activite || 0);   // valeur de mes activités : caisse + clients − fournisseurs (0 sans activité)
  return { dispo: Math.round(dispo), epargne: Math.round(epargne), creances: Math.round(creances), dettes: Math.round(dues), activite: act, net: Math.round(dispo + epargne + creances - dues + act) };
}
/* Pure : les n derniers mois (du plus ancien au plus récent) ; net = null si le mois n'a pas d'instantané ; le mois en cours prend la valeur du moment. */
export function pointsValeur(snap, cleCourante, netVivant, n) {
  const cles = []; for (let k = cleCourante, i = 0; i < (n || 6); i++, k = C.moisPrecedent(k)) cles.unshift(k);
  return cles.map((k) => ({ cle: k, net: k === cleCourante ? netVivant : (snap && snap[k] && typeof snap[k].net === "number" ? snap[k].net : null), biens: (snap && snap[k] && snap[k].biens) || 0 }));
}
/* Pure : évolution moyenne par mois entre le premier et le dernier point connus (null s'il n'y a qu'un mois). */
export function tendanceValeur(points) {
  const pts = points.filter((p) => p.net !== null); if (pts.length < 2) return null;
  const a = pts[0], b = pts[pts.length - 1];
  const [y1, m1] = a.cle.split("-").map(Number), [y2, m2] = b.cle.split("-").map(Number), mois = (y2 - y1) * 12 + (m2 - m1);
  return mois >= 1 ? (b.net - a.net) / mois : null;
}
function valeurActivites() {
  const vives = vivesActs(); if (!vives.length) return valeurMateriel([""]);
  const sol = soldesParCompte(), tc = totauxCredits("");
  return vives.reduce((q, a) => q + soldeActivite(a, sol), 0) + valeurMateriel([...vives.map((a) => a.id), ""]) + valeurStock(vives.map((a) => a.id)) + tc.clients - tc.fournisseurs;
}
function valeurNette() {
  const d = disponible(); if (d === null) return null;
  const du = duActivites(), v = calculerValeur(d, B.projets, D().dettes, valeurActivites() + du);   // l'activité est créancière…
  const biens = totalBiens(B.biens);
  return { ...v, net: v.net - du + biens, duActivite: du, biens };   // … et la personne débitrice
}
function prendreInstantane() {
  const v = valeurNette(); if (!v) return;
  if (!B.situation) B.situation = {};
  B.situation[C.moisDe(X.todayStr())] = v;
  Object.keys(B.situation).sort().slice(0, -36).forEach((k) => delete B.situation[k]);
}
function courbeValeur(points) {
  const W = 300, H = 124, pl = 10, pr = 10, pt = 20, pb = 22, n = points.length;
  const vals = points.filter((p) => p.net !== null).map((p) => p.net);
  const lo = Math.min(0, ...vals), hi = Math.max(0, ...vals), span = hi - lo || 1;
  const x = (i) => pl + i * (W - pl - pr) / Math.max(1, n - 1), y = (v) => pt + (hi - v) / span * (H - pt - pb);
  const connus = points.map((p, i) => ({ ...p, i })).filter((p) => p.net !== null);
  const ligne = connus.length > 1 ? `<polyline points="${connus.map((p) => x(p.i).toFixed(1) + "," + y(p.net).toFixed(1)).join(" ")}" fill="none" stroke="var(--sage)" stroke-width="3" stroke-linejoin="round" stroke-linecap="round"/>` : "";
  const zero = lo < 0 ? `<line x1="${pl}" x2="${W - pr}" y1="${y(0).toFixed(1)}" y2="${y(0).toFixed(1)}" stroke="var(--line)" stroke-width="1" stroke-dasharray="4 4"/>` : "";
  const pts = connus.map((p) => `<circle cx="${x(p.i).toFixed(1)}" cy="${y(p.net).toFixed(1)}" r="${p.i === n - 1 ? 5 : 4}" fill="${p.net >= 0 ? "var(--sage)" : "var(--brick)"}"/>`).join("");
  const dernier = connus[connus.length - 1], xl = dernier ? x(dernier.i) : 0;
  const val = dernier ? `<text x="${(xl > W - 60 ? xl + 4 : xl).toFixed(1)}" y="${Math.max(12, y(dernier.net) - 9).toFixed(1)}" text-anchor="${xl > W - 60 ? "end" : "middle"}" class="vn-val">${esc(X.fmtNum(dernier.net))}</text>` : "";
  const noms = points.map((p, i) => `<text x="${x(i).toFixed(1)}" y="${H - 6}" text-anchor="middle" class="vn-mois">${esc(X.en ? X.monthNames[Number(p.cle.slice(5)) - 1].slice(0, 3) : ["jan", "fév", "mars", "avr", "mai", "juin", "juil", "août", "sep", "oct", "nov", "déc"][Number(p.cle.slice(5)) - 1])}</text>`).join("");
  return `<svg class="vn-svg" viewBox="0 0 ${W} ${H}" role="img" aria-label="${t("Ma valeur nette sur 6 mois", "My net worth over 6 months")}">${zero}${ligne}${pts}${val}${noms}</svg>`;
}
function rendreValeur() {
  const wrap = document.getElementById("budValeurWrap"); if (!wrap || !X) return;
  const v = valeurNette();
  if (!v) {   // soldes pas encore écrits : on peut déjà noter ses biens
    wrap.innerHTML = `<section class="vue-bloc vue-valeur"><h3 class="vue-titre">${t("Ma valeur nette", "My net worth")}</h3><div class="vue-corps">${htmlBiens()}</div></section>`;
    wrap.onclick = (e) => { const b = e.target.closest("[data-bien]"); if (b) ouvrirBien(b.dataset.bien); };
    return;
  }
  const cleCourante = C.moisDe(X.todayStr());
  if (situationPret && budgetServeur && !(B.situation && B.situation[cleCourante])) { prendreInstantane(); setTimeout(() => sauver(), 0); }
  const points = pointsValeur(B.situation, cleCourante, v.net, 6);
  if (points.length) points[points.length - 1].biens = v.biens;   // le mois en cours : les biens d'aujourd'hui
  const hausseBiens = ecartBiens(points), tend = tendanceValeur(points.map((p) => (p.net === null ? p : { ...p, net: p.net - p.biens }))), arr = tend === null ? 0 : arrondi(Math.abs(tend));
  let bande;
  if (tend === null) bande = `<div class="plan-bande plan-attention"><p>${t("Première mesure enregistrée. Reviens le mois prochain : la courbe se dessine avec le temps.", "First measure saved. Come back next month: the curve builds up over time.")}</p></div>`;
  else if (arr === 0) bande = `<div class="plan-bande plan-attention"><p>${t("Ta situation est stable.", "Your situation is stable.")}</p></div>`;
  else if (tend > 0) bande = `<div class="plan-bande"><small>${t("Ta situation s'améliore de", "Your situation improves by")}</small><b>+${esc(X.fmtNum(arr))} ${esc(cur())}</b><small>${t("par mois", "a month")}</small></div>`;
  else bande = `<div class="plan-bande plan-alerte"><small>${t("Ta situation recule de", "Your situation drops by")}</small><b>−${esc(X.fmtNum(arr))} ${esc(cur())}</b><small>${t("par mois", "a month")}</small></div>`;
  const ligne = (lib, val, signe) => `<div class="ledger-row"><span>${lib}</span><span class="num">${signe}${X.fmtNum(val)}</span></div>`;
  wrap.innerHTML = `<section class="vue-bloc vue-valeur"><h3 class="vue-titre">${t("Ma valeur nette", "My net worth")}</h3><div class="vue-corps">
    <p class="plan-total" style="color:${v.net < 0 ? "var(--brick)" : "var(--ink)"};">${money(v.net)}<small>${t("ce que je possède moins ce que je dois", "what I own minus what I owe")}</small></p>
    <div class="vn-detail">${ligne(t("Argent disponible", "Available money"), v.dispo, "")}${ligne(t("Mes biens", "My assets"), v.biens, "+ ")}${vivesActs().length ? ligne(t("Mes activités", "My businesses"), Math.abs(v.activite - valeurMateriel([""])), v.activite - valeurMateriel([""]) < 0 ? "− " : "+ ") : ""}${valeurMateriel([""]) ? ligne(t("Matériel gardé", "Equipment kept"), valeurMateriel([""]), "+ ") : ""}${v.duActivite ? ligne(t("Je dois à mon activité", "I owe my business"), v.duActivite, "− ") : ""}${ligne(t("Mes épargnes", "My savings"), v.epargne, "+ ")}${ligne(t("On me doit", "Owed to me"), v.creances, "+ ")}${ligne(t("Je dois", "I owe"), v.dettes, "− ")}</div>
    ${materielsDe([""]).filter(present).map((x) => `<div class="ledger-row"><span>${esc(x.nom)}<small style="display:block;opacity:.7;">${t("Matériel gardé", "Equipment kept")}</small></span><span class="num">${X.fmtNum(x.valeur)} <button class="link-btn" data-mat-garde="${esc(x.id)}">${t("Modifier", "Edit")}</button></span></div>`).join("")}
    ${htmlBiens()}
    ${bande}
    ${courbeValeur(points)}
    ${hausseBiens ? `<p class="settings-hint">${hausseBiens > 0 ? t("Sur la courbe, la hausse de ", "On the curve, a rise of ") : t("Sur la courbe, la baisse de ", "On the curve, a fall of ")}<b>${money(Math.abs(hausseBiens))}</b>${t(" vient des biens ajoutés, retirés ou réestimés : ce n'est pas de l'argent gagné ou perdu. La phrase au-dessus de la courbe n'en tient pas compte.", " comes from assets added, removed or revalued: it is not money earned or lost. The sentence above the curve leaves it out.")}</p>` : ""}
    </div></section>`;
  wrap.onclick = (e) => {
    const b = e.target.closest("[data-mat-garde]"); if (b) ouvrirMateriel(b.dataset.matGarde);
    const bi = e.target.closest("[data-bien]"); if (bi) ouvrirBien(bi.dataset.bien);
  };
}

/* ============================================================
   COUSSIN DE SÉCURITÉ (étape D du chantier Finance, voir CHANTIER-FINANCE.md)
   Un projet d'épargne créé d'office, toujours en tête de « Mes projets d'épargne » (B.projets, type « coussin », id « coussin »).
   Objectif = niveau × dépenses de vie courante d'un mois, avec niveau 1 puis 3 puis 6 (revenus qui varient). Le montant d'un mois
   est la moyenne des 3 derniers mois entiers (au moins 2 mois de dépenses saisies), sinon le budget du mois, sinon le dernier mois.
   Il est recalculé une fois par mois (et à chaque changement de niveau), pour que l'objectif ne bouge pas à chaque dépense.
   ============================================================ */
const NIVEAUX = [0.25, 1, 3, 6];   // 0.25 = une semaine, le premier palier du module 11
/* Pure : totaux = dépenses de vie courante des 3 derniers mois entiers (0 si rien) ; budget = total des lignes du budget du mois. */
export function depenseMensuelleVie(totaux, budget) {
  const reels = (totaux || []).filter((v) => v > 0), somme = reels.reduce((a, v) => a + v, 0);
  if (reels.length >= 2) return { montant: arrondi(somme / reels.length), source: "reel", n: reels.length };
  if (budget > 0) return { montant: arrondi(budget), source: "budget", n: 0 };
  if (reels.length === 1) return { montant: arrondi(reels[0]), source: "un-mois", n: 1 };
  return null;
}
/* Pure : nombre de jours qu'on tient avec cette somme, sans aucun revenu. */
export const joursTenus = (deja, depenseMois) => (depenseMois > 0 ? Math.floor((deja || 0) / (depenseMois / 30)) : 0);
function phraseTenue(j) {
  if (j < 1) return t("moins d'un jour", "less than a day");
  if (j < 14) return j + t(j > 1 ? " jours" : " jour", j > 1 ? " days" : " day");
  if (j < 60) { const w = Math.round(j / 7); return t("environ ", "about ") + w + t(" semaines", " weeks"); }
  const m = Math.round(j / 30); return t("environ ", "about ") + m + t(" mois", " months");
}
const coussinProjet = () => (B.projets || []).find((p) => p.type === "coussin") || null;
function assurerCoussin() {
  if (!budgetServeur || coussinProjet()) return;
  B.projets.unshift({ id: "coussin", type: "coussin", nom: t("Coussin de sécurité", "Safety cushion"), niveau: 0.25, paliers: true, depenseMois: 0, cible: 0, cibleMois: "", deja: 0, date: "" });
  setTimeout(() => sauver(), 0);
}
let coussinCles = "", coussinPret = false;
function troisMoisPasses() { const cles = []; for (let k = C.moisPrecedent(C.moisDe(X.todayStr())), i = 0; i < 3; i++, k = C.moisPrecedent(k)) cles.push(k); return cles; }
function chargerCoussin() {
  const cles = troisMoisPasses(), id = cles.join(","); if (id === coussinCles) return;
  coussinCles = id; coussinPret = false;
  charger(cles).then(() => { coussinPret = true; rendreFinance(); });
}
function calculerDepenseVie() {
  const min = totalMin(B.reperes); if (min > 0) return { montant: min, source: "minimum", n: 0 };   // le minimum pour vivre écrit par la personne passe avant le calcul
  const cur = C.moisDe(X.todayStr()), plan = planPour(cur);
  const totaux = troisMoisPasses().map((k) => depensesVie(k + "-01", k + "-" + String(C.joursDuMois(k)).padStart(2, "0")).tot);
  return depenseMensuelleVie(totaux, plan ? (estPartiel(cur) ? Math.round(totalLignes(plan) * 30 / joursPlan(cur)) : totalLignes(plan)) : 0);   // un budget de quelques jours est ramené à un mois
}
function majCoussin() {
  const p = coussinProjet(); if (!p) return;
  chargerCoussin();
  if (!coussinPret || !budgetServeur) return;
  if (!p.paliers) { if ((p.niveau || 1) === 1 && !(p.depenseMois && p.deja >= p.depenseMois)) p.niveau = 0.25; p.paliers = true; setTimeout(() => sauver(), 0); }   // une fois : on commence par la semaine
  const cur = C.moisDe(X.todayStr()), niv = p.niveau || 1;
  if (p.source === "manuel" && p.depenseMois) { if (p.cible !== Math.round(niv * p.depenseMois)) { p.cible = Math.round(niv * p.depenseMois); setTimeout(() => sauver(), 0); } return; }   // N : saisi par la personne, on n'y touche jamais
  const r = calculerDepenseVie();   // N : jamais figé : recalculé à chaque affichage (3 mois entiers passés, ou budget du mois), effacé s'il n'y a plus rien
  if (!r) { if (p.depenseMois) { p.depenseMois = 0; p.cible = 0; p.source = ""; p.nbMois = 0; p.cibleMois = cur; setTimeout(() => sauver(), 0); } return; }
  if (p.depenseMois !== r.montant || p.source !== r.source || p.nbMois !== r.n || p.cible !== Math.round(niv * r.montant)) {
    p.depenseMois = r.montant; p.source = r.source; p.nbMois = r.n; p.cibleMois = cur; p.cible = Math.round(niv * r.montant);
    setTimeout(() => sauver(), 0);
  }
}
const origineCoussin = (source, n) => source === "minimum" ? t("ton minimum pour vivre", "your minimum to live") : source === "manuel" ? t("ce que tu as écrit", "what you wrote") : source === "reel" ? t("d'après tes dépenses des ", "based on your spending of the last ") + (n || 3) + t(" derniers mois", " months") : t("d'après ton budget du mois", "based on your monthly budget");
/* N : si la personne a écrit son montant et que ses dépenses réelles (au moins 2 mois) s'en écartent de plus de 15 %, on le lui signale, sans jamais le changer à sa place */
function suggestionReelle(p) {
  if (!p || p.source !== "manuel" || !p.depenseMois) return null;
  const r = calculerDepenseVie();
  return (r && r.source === "reel" && Math.abs(r.montant - p.depenseMois) / p.depenseMois > 0.15) ? r : null;
}
function definirDepenseMois() {
  const p = coussinProjet(); if (!p) return;
  const sug = calculerDepenseVie(), mois0 = C.moisDe(X.todayStr());
  const m = ouvrir(`${entete(t("Mes dépenses du mois", "My monthly spending"))}
    <p class="settings-hint">${t("Environ combien dépenses-tu par mois ? Logement, nourriture, transport, santé… tout ce qu'il faut pour vivre. Ce montant sert à calculer ton coussin ; change-le quand ta situation change.", "About how much do you spend per month? Housing, food, transport, health… everything you need to live. This amount is used to size your cushion; change it when your situation changes.")}</p>
    <label class="field"><span>${t("Dépenses par mois", "Spending per month")} (${esc(cur())})</span><input id="cdMt" class="text-input" type="number" inputmode="numeric" min="0" value="${esc(String(p.depenseMois || (sug ? sug.montant : "") || ""))}" placeholder="0"></label>
    ${sug ? `<p class="settings-hint">${t("Ce que l'application calcule : ", "What the app calculates: ")}${money(sug.montant)} (${origineCoussin(sug.source, sug.n)}).</p>` : ""}
    <p class="bud-err" id="budErr"></p>
    <div class="bud-actions"><button class="btn-primary" id="cdOk">${t("Enregistrer", "Save")}</button>${p.source === "manuel" ? `<button class="btn-secondary" id="cdAuto">${t("Utiliser le calcul automatique", "Use the automatic calculation")}</button>` : ""}<button class="btn-secondary" data-bud-x>${t("Annuler", "Cancel")}</button></div>`);
  m.classList.add("ret-fen");
  m.querySelector("#cdOk").addEventListener("click", () => {
    const v = Math.round(Number(m.querySelector("#cdMt").value) || 0);
    if (v <= 0) { m.querySelector("#budErr").textContent = t("Écris un montant.", "Write an amount."); return; }
    p.depenseMois = v; p.source = "manuel"; p.nbMois = 0; p.cibleMois = mois0; p.cible = Math.round((p.niveau || 1) * v);
    sauver(); fermer(); X.rerender();
  });
  const au = m.querySelector("#cdAuto"); if (au) au.addEventListener("click", () => { p.source = ""; p.depenseMois = 0; p.cible = 0; p.nbMois = 0; p.cibleMois = ""; sauver(); fermer(); X.rerender(); });
}
const NIVEAU_COURT = (n) => n === 0.25 ? t("1 semaine", "1 week") : n + " " + t("mois", "months");
const NIVEAU_LIB = (n) => n === 0.25 ? t("Premier palier : 1 semaine de dépenses", "First step: 1 week of spending") : n === 1 ? t("1 mois de dépenses", "1 month of spending") : n === 3 ? t("3 mois de dépenses", "3 months of spending") : t("6 mois de dépenses, le plus prudent quand les revenus varient", "6 months of spending, the safest when income varies");
/* L'épargne mise de côté sur un revenu va dans le coussin ou un projet ; B.versEpargne[idMouvement] permet de l'annuler. */
const epargneARanger = () => txPerso().filter((x) => x.type === "depense" && x.category === "Épargne" && (x.aRanger || [t("Mis de côté sur un revenu", "Set aside from income"), "Mis de côté sur un revenu"].includes(x.note)) && !(B.versEpargne || {})[x.id]);
/* Épargne saisie à la main ou dictée : garder le lien avec le projet (pour la suppression), ou demander où va l'argent. */
export function lierEpargne(txId, projetId, montant, nom) {
  const p = (B.projets || []).find((y) => y.id === projetId) || [...(B.projets || [])].reverse().find((y) => y.nom === nom);
  if (!p) return;
  B.versEpargne = B.versEpargne || {}; B.versEpargne[txId] = [{ id: p.id, montant: Math.round(montant) }]; sauver();
}
export function apresEpargne(txs) { if (txs.length) rangerEpargne(txs); }
function rangerEpargne(txs) {
  assurerCoussin();
  const cou = coussinProjet(), total = Math.round(txs.reduce((a, x) => a + x.amount, 0)); if (!cou || !total) return;
  const projets = B.projets.filter((p) => p.type !== "coussin" && !(p.cible > 0 && (p.deja || 0) >= p.cible));
  const verser = (parts) => {
    B.versEpargne = B.versEpargne || {};
    const file = Object.entries(parts).filter((e) => e[1] > 0);
    txs.forEach((x) => {
      let r = x.amount; B.versEpargne[x.id] = [];
      for (const e of file) { const v = Math.min(r, e[1]), p = B.projets.find((y) => y.id === e[0]); if (v <= 0 || !p) continue; p.deja = Math.round((p.deja || 0) + v); B.versEpargne[x.id].push({ id: p.id, montant: v }); e[1] -= v; r -= v; }
    });
    sauver(); X.rerender();
    ouvrir(`${entete(t("C'est rangé ✓", "Saved ✓"))}<p>${Object.keys(parts).map((id) => B.projets.find((y) => y.id === id)).filter((p) => p && parts[p.id] > 0).map((p) => `${esc(p.nom)} : <b>${money(p.deja)}</b>`).join("<br>")}</p><div class="bud-actions"><button class="btn-primary" data-bud-x>OK</button></div>`);
  };
  if (!projets.length) return verser({ [cou.id]: total });
  const m = ouvrir(`${entete(t("Où vont ces ", "Where do these ") + money(total) + " ?")}
    ${[cou, ...projets].map((p) => `<button type="button" class="btn-secondary" data-vers="${esc(p.id)}">${esc(p.nom)}</button>`).join(" ")}
    <button type="button" class="btn-primary" id="epPartager">${t("Partager", "Split")}</button>
    <div id="epListe"></div>`);
  m.querySelectorAll("[data-vers]").forEach((b) => b.addEventListener("click", () => verser({ [b.dataset.vers]: total })));
  m.querySelector("#epPartager").addEventListener("click", () => {
    const prop = proposerPartage(total, { id: cou.id, deja: cou.deja || 0 }, projets.map((p) => ({ id: p.id, cible: p.cible || 0, deja: p.deja || 0, date: p.date })), Math.round(0.25 * (cou.depenseMois || totalMin(B.reperes))), C.moisDe(X.todayStr()));
    const z = m.querySelector("#epListe"), liste = [cou, ...projets];
    z.innerHTML = liste.map((p, i) => `<label class="field"><span>${esc(p.nom)}</span><input class="text-input" type="number" inputmode="numeric" min="0" data-part="${i}" value="${prop[p.id] || 0}"></label>`).join("") + `<p class="bud-reste" id="epReste"></p><button type="button" class="btn-primary" id="epOk">${t("Valider le partage", "Confirm the split")}</button>`;
    const champs = [...z.querySelectorAll("[data-part]")], ok = z.querySelector("#epOk");
    const maj = () => { const e = total - champs.reduce((a, c) => a + num(c.value), 0); ok.disabled = e !== 0; z.querySelector("#epReste").textContent = e ? t("Écart à corriger : ", "Difference to fix: ") + money(e) : ""; };
    z.addEventListener("input", maj); maj();
    ok.addEventListener("click", () => verser(Object.fromEntries(liste.map((p, i) => [p.id, num(champs[i].value)]))));
  });
}
function carteCoussin() {
  const a = epargneARanger().reduce((s, x) => s + x.amount, 0);
  return (a ? `<button type="button" class="btn-primary" data-ep-ranger>${t("Ranger mon épargne : ", "Place my savings: ")}${money(a)}</button>` : "") + carteCoussinBase();
}
function carteCoussinBase() {
  const p = coussinProjet(); if (!p) return "";
  majCoussin();
  const niveau = NIVEAUX.includes(p.niveau) ? p.niveau : 1, dm = p.depenseMois || 0, cible = dm ? Math.round(niveau * dm) : 0, deja = p.deja || 0;
  const pct = cible ? Math.min(100, Math.round(deja / cible * 100)) : 0, atteint = cible > 0 && deja >= cible, suivant = NIVEAUX[NIVEAUX.indexOf(niveau) + 1];
  const origine = p.source === "minimum" ? t("ton minimum pour vivre", "your minimum to live") : p.source === "manuel" ? t("ce que tu as écrit", "what you wrote") : p.source === "reel" ? t("d'après tes dépenses des ", "based on your spending of the last ") + (p.nbMois || 3) + t(" derniers mois", " months") : p.source === "budget" ? t("d'après ton budget du mois", "based on your monthly budget") : t("d'après ton dernier mois", "based on your last month");
  let corps;
  if (!dm) {
    corps = `<p class="plan-total">${money(deja)}<small>${t("mis de côté", "set aside")}</small></p>
      <div class="plan-bande plan-attention"><p>${t("Environ combien dépenses-tu par mois ? Écris-le : ton objectif de coussin s'appuie dessus. Tu pourras le changer quand tu veux.", "About how much do you spend per month? Write it: your cushion target is based on it. You can change it whenever you like.")}</p></div>
      <button class="btn-primary" data-bud-cou-dm="1">${t("Écrire mes dépenses du mois", "Write my monthly spending")}</button>
      ${coussinPret ? `<button class="btn-secondary" style="margin-top:8px;" data-bud-open="mois" data-cle="${C.moisDe(X.todayStr())}">${t("Ou préparer mon budget", "Or prepare my budget")}</button>` : ""}`;
  } else {
    const j = joursTenus(deja, dm);
    const bande = deja > 0 ? `<div class="plan-bande"><small>${t("Tu tiens", "You can last")}</small><b>${esc(phraseTenue(j))}</b><small>${t("sans aucun revenu", "with no income at all")}</small></div>` : `<div class="plan-bande plan-attention"><p>${t("Tu n'as pas encore de coussin. Mets de côté une première somme, même petite : chaque jour tenu compte.", "You have no cushion yet. Set aside a first amount, even a small one: every day counts.")}</p></div>`;
    const fin = atteint ? (suivant ? `<div class="plan-bande"><p>${t("Bravo, ce niveau est atteint ✓ Prochaine étape : ", "Well done, this level is reached ✓ Next step: ")}<b>${NIVEAU_COURT(suivant)}</b></p></div><button class="btn-primary" data-cous-niveau="${suivant}">${t("Viser ", "Aim for ")}${NIVEAU_COURT(suivant)}</button>` : `<div class="plan-bande"><p>${t("Bravo, ton coussin est complet ✓ Garde-le pour les temps difficiles.", "Well done, your cushion is complete ✓ Keep it for hard times.")}</p></div>`) : "";
    corps = `<p class="plan-total">${money(deja)}<small>${t("mis de côté sur ", "set aside of ")}${money(cible)}</small></p>
      <div class="budget-bar-track bud-jauge plan-barre"><span class="budget-bar-fill" style="width:${pct}%;background:var(--gold);"></span></div>
      <p class="plan-hint">${pct} %</p>
      ${bande}${fin}
      <div class="plan-prochaine"><span>${t("Objectif", "Target")}</span><b>${esc(NIVEAU_LIB(niveau))}</b></div>
      <p class="plan-petit">${t("Un mois de dépenses : ", "One month of spending: ")}${money(dm)} (${origine}). <button class="link-btn" data-bud-cou-dm="1">${t("Modifier", "Edit")}</button></p>
      ${(() => { const sg = suggestionReelle(p); return sg ? `<div class="plan-bande plan-attention"><p>${t("Tes dépenses réelles des ", "Your real spending of the last ")}${sg.n}${t(" derniers mois : ", " months: ")}<b>${money(sg.montant)}</b>${t(" par mois. ", " per month. ")}<button class="link-btn" data-bud-cou-use="1">${t("Utiliser ce montant", "Use this amount")}</button></p></div>` : ""; })()}`;
  }
  return `<section class="vue-bloc vue-coussin"><h3 class="vue-titre">${t("Coussin de sécurité", "Safety cushion")}</h3><div class="vue-corps">${corps}
    <div class="bud-liens"><button class="link-btn" data-bud-proj-add="${esc(p.id)}">${t("+ Ajouter une somme", "+ Add an amount")}</button><button class="link-btn" data-bud-proj-ret="${esc(p.id)}">${t("− Retirer une somme", "− Withdraw an amount")}</button></div>
    <p class="settings-hint" style="margin-top:8px;">${t("Un coussin t'évite de t'endetter quand ton revenu baisse ou qu'un imprévu arrive.", "A cushion keeps you out of debt when your income drops or the unexpected happens.")}</p></div></section>`;
}

/* ============================================================
   PLAN DE SORTIE DE DETTES (étape B du chantier Finance, voir CHANTIER-FINANCE.md)
   Placé en haut de l'accordéon « Dettes et prêts » (#planDettes). Ne regarde que les dettes « Je dois » encore ouvertes.
   B.planDettes = { methode: "petite" | "echeance" | "ordre", ordre: [ids], mensualite }.
   Sans intérêt pour l'instant : on simule mois par mois, la mensualité sert la dette prioritaire, le surplus passe à la suivante.
   ============================================================ */
const METHODES = () => ({ petite: t("La plus petite d'abord", "Smallest first"), echeance: t("L'échéance la plus proche", "Nearest due date"), taux: t("Le taux le plus élevé d'abord", "Highest rate first"), ordre: t("Mon ordre", "My order") });
const dettesDues = () => (D().dettes || []).filter((d) => X.detteOuverte(d) && X.sensDe(d) === "dois");
const methodeDette = () => (B.planDettes && METHODES()[B.planDettes.methode] ? B.planDettes.methode : "petite");
/* Les dettes dans l'ordre où on les rembourse. Pure : ne dépend que de la liste, de la méthode et de l'ordre choisi. */
/* Taux d'intérêt facultatif d'une dette (étape I) : d.taux = { valeur: nombre en %, unite: "mois" | "an" }.
   Rend le taux MENSUEL en décimal (0 si pas de taux). « Par an » = valeur ÷ 12 chaque mois (estimation simple). Pure. */
export function tauxMensuelDe(d) {
  const x = d && d.taux, v = x ? Number(x.valeur) : 0;
  if (!(v > 0)) return 0;
  return x.unite === "an" ? v / 100 / 12 : v / 100;
}
/* Intérêts d'un mois sur les restes actuels. restes et taux (mensuels, décimaux) sont dans le même ordre. Pure. */
export function interetsDuMois(restes, taux) {
  return restes.reduce((a, r, i) => a + Math.max(0, r) * ((taux && taux[i]) || 0), 0);
}
export function ordonnerDettes(liste, methode, ordre) {
  const l = liste.slice(), pos = (d) => { const i = (ordre || []).indexOf(d.id); return i < 0 ? 1e9 : i; };
  const parReste = (a, b) => a.montantRestant - b.montantRestant;
  if (methode === "taux") return l.sort((a, b) => (tauxMensuelDe(b) - tauxMensuelDe(a)) || parReste(a, b));
  if (methode === "echeance") return l.sort((a, b) => String(a.echeance || "9999-99-99").localeCompare(String(b.echeance || "9999-99-99")) || parReste(a, b));
  if (methode === "ordre") return l.sort((a, b) => (pos(a) - pos(b)) || parReste(a, b));
  return l.sort(parReste);
}
/* Simulation. restes : montants restants dans l'ordre de remboursement ; mensu : somme payée par mois ;
   moisDepart : mois en cours (« AAAA-MM ») ; dejaCeMois : déjà payé ce mois-ci pour les dettes (compte sur la mensualité du mois en cours).
   Rend { fini: « AAAA-MM » du dernier paiement (ou null si plus de 10 ans / pas de mensualité), mois: nombre de mois, longue: bool, fins: [mois où chaque dette est soldée] }. */
export function projeterDettes(restes, mensu, moisDepart, dejaCeMois, taux) {
  const r = restes.map((v) => Math.max(0, v)), fins = r.map(() => null);
  if (!r.some((v) => v > 0)) return { fini: moisDepart, mois: 0, longue: false, fins: r.map(() => moisDepart), interets: 0 };
  if (!(mensu > 0)) return { fini: null, mois: 0, longue: false, fins: fins, interets: 0 };
  let cle = moisDepart, interets = 0;
  for (let n = 1; n <= 120; n++) {
    let pot = n === 1 ? Math.max(0, mensu - (dejaCeMois || 0)) : mensu;
    for (let i = 0; i < r.length && pot > 0; i++) {
      if (r[i] <= 0) continue;
      const v = Math.min(pot, r[i]); r[i] -= v; pot -= v;
      if (r[i] <= 0 && fins[i] === null) fins[i] = cle;
    }
    if (!r.some((v) => v > 0)) return { fini: cle, mois: n, longue: false, fins, interets: Math.round(interets) };
    // fin du mois : les intérêts s'ajoutent à ce qui reste (estimation ; le vrai reste ne change que par les paiements enregistrés)
    if (taux) r.forEach((v, i) => { if (v > 0 && taux[i] > 0) { const x = v * taux[i]; r[i] += x; interets += x; } });
    cle = C.moisSuivant(cle);
  }
  return { fini: null, mois: 120, longue: true, fins, interets: Math.round(interets) };
}
const payeDetteCeMois = () => totalCat(C.moisDe(X.todayStr()), "Remboursement de dette");
function mensualiteDefaut() { const p = planPour(C.moisDe(X.todayStr())); return (p && p.lignes && p.lignes["Remboursement de dette"]) || 0; }
const mensualiteDette = () => (B.planDettes && B.planDettes.mensualite > 0 ? B.planDettes.mensualite : mensualiteDefaut());
/* Pour le formulaire du budget du mois : la mensualité du plan, sinon la somme des échéances de ce mois-là. */
function preRemplirDette(cle) {
  const tot = dettesDues().reduce((a, d) => a + d.montantRestant, 0); if (!tot) return null;
  if (B.planDettes && B.planDettes.mensualite > 0) return { montant: Math.round(Math.min(B.planDettes.mensualite, tot)), indice: t("d'après ton plan de sortie de dettes", "from your debt plan") };
  const ech = dettesDues().filter((d) => d.echeance && d.echeance.slice(0, 7) === cle).reduce((a, d) => a + d.montantRestant, 0);
  return ech ? { montant: Math.round(ech), indice: t("somme de tes échéances de ce mois", "total of this month's due dates") } : null;
}
function versPlanDettes() {
  fermer();
  const d = document.getElementById("finSecDettes"); if (!d) return;
  d.open = true;
  d.scrollIntoView({ behavior: "smooth", block: "start" });
}
const moisLib = (cle) => (cle ? nomMois(cle) : "");
let planOuvert = false;   // la zone « Modifier » du plan est-elle ouverte ?
function rendrePlanDettes() {
  const wrap = document.getElementById("planDettes"); if (!wrap || !X) return;
  const dues = dettesDues(), titre = t("Mon plan de sortie de dettes", "My debt-free plan");
  if (!dues.length) { wrap.innerHTML = `<section class="vue-bloc vue-plan"><h3 class="vue-titre">${titre}</h3><div class="vue-corps"><p class="settings-hint plan-vide">${t("Tu n'as aucune dette en cours. Si tu en as une, ajoute-la plus bas : le plan se construira tout seul.", "You have no debt at the moment. If you have one, add it below: the plan will build itself.")}</p></div></section>`; return; }
  const methode = methodeDette(), ordre = ordonnerDettes(dues, methode, B.planDettes && B.planDettes.ordre);
  const reste = dues.reduce((a, d) => a + d.montantRestant, 0), initial = dues.reduce((a, d) => a + Math.max(d.montantInitial || 0, d.montantRestant), 0);
  const pct = initial > 0 ? Math.max(0, Math.min(100, Math.round((initial - reste) / initial * 100))) : 0;
  const mensu = mensualiteDette(), depuisBudget = !(B.planDettes && B.planDettes.mensualite > 0) && mensu > 0;
  const moisCourant = C.moisDe(X.todayStr()), paye = payeDetteCeMois(), restes = ordre.map((d) => d.montantRestant);
  const taux = ordre.map(tauxMensuelDe), interetMois = interetsDuMois(restes, taux), aTaux = taux.some((x) => x > 0);
  const base = projeterDettes(restes, mensu, moisCourant, paye, taux);
  const plus = projeterDettes(restes, mensu + 5000, moisCourant, paye, taux), demi = projeterDettes(restes, Math.round(mensu / 2), moisCourant, paye, taux);
  const phrase = (p) => p.fini ? moisLib(p.fini) : "";
  let bande = "", petit = "";
  if (!(mensu > 0)) bande = `<div class="plan-bande plan-attention"><p>${t("Écris ce que tu peux payer chaque mois : l'application te dira quand tu seras libre de dettes.", "Write what you can pay each month: the app will tell you when you will be debt-free.")}</p></div>`;
  else if (aTaux && mensu <= interetMois) bande = `<div class="plan-bande plan-alerte"><p>${t("Attention : ta mensualité ne couvre même pas les intérêts du mois (environ ", "Careful: your monthly amount does not even cover this month's interest (about ")}<b>${money(Math.round(interetMois))}</b>${t("). La dette grossit au lieu de baisser. Augmente ce que tu paies, ou parle à la personne pour revoir le taux.", "). The debt grows instead of shrinking. Pay more, or talk to the lender about the rate.")}</p></div>`;
  else if (base.longue) bande = `<div class="plan-bande plan-alerte"><p>${t("À ce rythme, c'est très long (plus de 10 ans). Augmente ta mensualité, même un peu : chaque mois compte.", "At this pace it takes very long (over 10 years). Raise your monthly amount, even a little: every month counts.")}</p></div>`;
  else {
    bande = `<div class="plan-bande"><small>${t("Libre de dettes en", "Debt-free in")}</small><b>${esc(phrase(base))}</b></div>`;
    if (aTaux && base.interets > 0) petit += `<p class="plan-petit">${t("Intérêts estimés d'ici là : environ ", "Estimated interest until then: about ")}<b>${money(base.interets)}</b></p>`;
    if (plus.fini && plus.mois < base.mois) petit += `<p class="plan-petit">${t("Avec 5 000 de plus par mois : ", "With 5,000 more a month: ")}<b>${esc(phrase(plus))}</b></p>`;
    if (mensu >= 2) petit += `<p class="plan-petit">${demi.longue ? t("Un mois difficile, à la moitié (", "A hard month, at half (") + money(Math.round(mensu / 2)) + t(") : très long, garde ta mensualité autant que possible.", "): very long, keep your amount as much as you can.") : t("Un mois difficile, à la moitié (", "A hard month, at half (") + money(Math.round(mensu / 2)) + t(") : ", "): ") + `<b>${esc(phrase(demi))}</b>`}</p>`;
  }
  const premiere = ordre[0], ouvert = planOuvert || !(mensu > 0);
  const liste = methode === "ordre" ? `<div class="bud-ordre">${ordre.map((d, i) => `<div class="ledger-row"><span>${i + 1}. ${esc(d.nom)}<small>${money(d.montantRestant)}</small></span><span class="bud-ordre-btns"><button type="button" class="link-btn" data-plan-monte="${esc(d.id)}" aria-label="${t("Monter", "Move up")}"${i === 0 ? " disabled" : ""}>▲</button><button type="button" class="link-btn" data-plan-descend="${esc(d.id)}" aria-label="${t("Descendre", "Move down")}"${i === ordre.length - 1 ? " disabled" : ""}>▼</button></span></div>`).join("")}</div>` : "";
  wrap.innerHTML = `<section class="vue-bloc vue-plan"><h3 class="vue-titre">${titre}</h3><div class="vue-corps">
    <p class="plan-total">${money(reste)}<small>${t("à rembourser", "left to repay")}</small></p>
    <div class="budget-bar-track bud-jauge plan-barre"><span class="budget-bar-fill" style="width:${pct}%;background:var(--sage);"></span></div>
    <p class="plan-hint">${X.fmtNum(Math.max(0, initial - reste))} ${t("remboursés sur", "repaid of")} ${X.fmtNum(initial)} (${pct} %)</p>
    ${bande}${petit}
    <div class="plan-prochaine"><span>${t("Prochaine à solder", "Next to clear")}</span><b>${esc(premiere.nom)}</b><span class="num">${money(premiere.montantRestant)}</span></div>
    <div class="plan-resume"><span>${mensu > 0 ? t("Je paie ", "I pay ") + money(mensu) + t(" par mois · ", " a month · ") : ""}${METHODES()[methode]}</span><button type="button" class="link-btn" id="planModifier">${ouvert && mensu > 0 ? t("Fermer", "Close") : t("Modifier", "Edit")}</button></div>
    <div class="plan-regl"${ouvert ? "" : " hidden"}>
      <label class="field"><span>${t("Comment veux-tu les rembourser ?", "How do you want to repay them?")}</span><select id="planMethode" class="text-input">${Object.entries(METHODES()).map(([k, v]) => `<option value="${k}"${k === methode ? " selected" : ""}>${v}</option>`).join("")}</select></label>
      ${liste}
      <label class="field"><span>${t("Ce que je peux payer par mois pour mes dettes", "What I can pay each month toward my debts")} (${esc(cur())})</span><input id="planMensu" class="text-input" type="number" inputmode="numeric" min="0" value="${mensu ? esc(Math.round(mensu)) : ""}" placeholder="${t("Ex. 20000", "E.g. 20000")}"></label>
      ${depuisBudget ? `<p class="settings-hint plan-note">${t("Ce montant vient de la ligne « Remboursement de dette » de ton budget du mois. Tu peux le changer ici.", "This amount comes from the “Debt repayment” line of your monthly budget. You can change it here.")}</p>` : ""}
    </div></div></section>`;
  const mod = wrap.querySelector("#planModifier");
  if (mod) mod.addEventListener("click", () => { planOuvert = !(planOuvert || !(mensu > 0)) ; if (mensu > 0) { wrap.querySelector(".plan-regl").hidden = !planOuvert; mod.textContent = planOuvert ? t("Fermer", "Close") : t("Modifier", "Edit"); } });
  const me = wrap.querySelector("#planMethode");
  if (me) me.addEventListener("change", () => { planOuvert = true; B.planDettes = { ...(B.planDettes || {}), methode: me.value, ordre: (B.planDettes && B.planDettes.ordre) || ordre.map((d) => d.id) }; if (me.value === "ordre") B.planDettes.ordre = ordre.map((d) => d.id); sauver(); });
  const mi = wrap.querySelector("#planMensu");
  if (mi) mi.addEventListener("change", () => { planOuvert = true; const v = num(mi.value); B.planDettes = { methode, ordre: ordre.map((d) => d.id), ...(B.planDettes || {}), mensualite: v ? Math.round(v) : 0 }; sauver(); });
  const bouger = (id, delta) => {
    const ids = ordre.map((d) => d.id), i = ids.indexOf(id), j = i + delta; if (i < 0 || j < 0 || j >= ids.length) return;
    [ids[i], ids[j]] = [ids[j], ids[i]]; planOuvert = true; B.planDettes = { ...(B.planDettes || {}), methode: "ordre", ordre: ids }; sauver();
  };
  wrap.querySelectorAll("[data-plan-monte]").forEach((b) => b.addEventListener("click", () => bouger(b.dataset.planMonte, -1)));
  wrap.querySelectorAll("[data-plan-descend]").forEach((b) => b.addEventListener("click", () => bouger(b.dataset.planDescend, 1)));
}

/* ============================================================
   OÙ J'EN SUIS — parcours en 5 étapes (étape E du chantier Finance), dans « Ma situation »
   1 Je note mes dépenses · 2 Premier coussin (1 mois) · 3 Sortir des dettes · 4 Coussin de 3 mois · 5 Faire grandir une activité.
   Chaque étape est « faite » d'après les données ; l'étape en cours = la première qui n'est pas faite ; la 5e n'est jamais « faite ».
   ============================================================ */
/* Pure. e = { joursSaisis, coussin: { deja, depenseMois } | null, dettesTotal } → { etapes: [{ n, fait, cours }], courante } */
export function etapesParcours(e) {
  const c = e.coussin || { deja: 0, depenseMois: 0 }, dm = c.depenseMois || 0, deja = c.deja || 0;
  const fait = [e.joursSaisis >= 5, dm > 0 && deja >= dm, !(e.dettesTotal > 0), dm > 0 && deja >= 3 * dm, false];
  const courante = fait.findIndex((f) => !f) + 1;
  return { etapes: fait.map((f, i) => ({ n: i + 1, fait: f, cours: i + 1 === courante })), courante };
}
function rendreParcours() {
  const wrap = document.getElementById("budParcoursWrap"); if (!wrap || !X) return;
  const auj = X.todayStr(), depuis = C.plus(auj, -13);
  const jours = new Set(txPerso().filter((x) => x.type === "depense" && x.date >= depuis && x.date <= auj).map((x) => x.date)).size;
  const cou = coussinProjet(), dm = (cou && cou.depenseMois) || 0, deja = (cou && cou.deja) || 0;
  const dettesTotal = (D().dettes || []).filter((d) => X.detteOuverte(d) && X.sensDe(d) === "dois").reduce((a, d) => a + d.montantRestant, 0);
  const { etapes, courante } = etapesParcours({ joursSaisis: jours, coussin: cou, dettesTotal });
  const sur = (a, b) => X.fmtNum(Math.round(a)) + " / " + X.fmtNum(Math.round(b)) + " " + cur();
  const TITRES = [t("Je note mes dépenses", "I record my spending"), t("Mon premier coussin", "My first cushion"), t("Je sors des dettes", "I get out of debt"), t("Mon coussin de 3 mois", "My 3-month cushion"), t("Je fais grandir une activité", "I grow an activity")];
  const COURT = [t("Noter ses dépenses", "Record spending"), t("Premier coussin (1 mois)", "First cushion (1 month)"), t("Sortir des dettes", "Get out of debt"), t("Coussin de 3 mois", "3-month cushion"), t("Faire grandir une activité", "Grow an activity")];
  const attenteCoussin = t("Prépare ton budget du mois : l'application en tirera ton objectif.", "Prepare your monthly budget: the app will work out your target from it.");
  const DETAIL = [
    t("Tu as noté des dépenses ", "You recorded spending on ") + jours + t(" jour(s) sur les 14 derniers. Vise 5 jours : on ne maîtrise que ce qu'on voit.", " day(s) out of the last 14. Aim for 5: you can only manage what you see."),
    dm ? t("Mis de côté : ", "Set aside: ") + sur(deja, dm) + t(" (1 mois de dépenses). Ce petit matelas t'évite de retomber dans la dette au premier imprévu.", " (1 month of spending). This small buffer keeps you from falling back into debt at the first surprise.") : attenteCoussin,
    t("Il te reste ", "You still owe ") + money(dettesTotal) + t(" à rembourser. Chaque paiement te rend plus libre : garde le cap sur ton plan.", ". Every payment makes you freer: stay on course with your plan."),
    dm ? t("Mis de côté : ", "Set aside: ") + sur(deja, 3 * dm) + t(" (3 mois de dépenses). Si tes revenus varient, vise 6 mois : c'est ta sécurité pour traverser un mauvais mois.", " (3 months of spending). If your income varies, aim for 6 months: it is your safety for a bad month.") : attenteCoussin,
    t("Ta base est solide. Tu peux maintenant faire grandir une activité ou investir avec sagesse : c'est le thème des modules « Création de richesse » du Parcours Bâtisseur.", "Your foundation is solid. You can now grow an activity or invest wisely: this is the theme of the “Wealth creation” modules of the Builder Journey."),
  ];
  const BOUTON = [
    "", `<button class="btn-secondary" data-bud-va="finSecProjets">${t("Voir mon coussin", "See my cushion")}</button>`,
    `<button class="btn-secondary" data-bud-va="finSecDettes">${t("Voir mon plan de dettes", "See my debt plan")}</button>`,
    `<button class="btn-secondary" data-bud-va="finSecProjets">${t("Voir mon coussin", "See my cushion")}</button>`,
    `<a class="btn-secondary" href="/ABBA-Parcours/" style="display:inline-block;text-decoration:none;">${t("Ouvrir le Parcours Bâtisseur →", "Open the Builder Journey →")}</a>`,
  ];
  const i = courante - 1;
  const liste = etapes.map((e) => `<div class="pc-etape ${e.fait ? "pc-fait" : e.cours ? "pc-cours" : ""}"><span class="pc-pastille">${e.fait ? "✓" : e.n}</span><span>${esc(COURT[e.n - 1])}</span></div>`).join("");
  wrap.innerHTML = `<section class="vue-bloc vue-parcours"><h3 class="vue-titre">${t("Où j'en suis", "Where I stand")}<small>${t("Étape ", "Step ")}${courante} ${t("sur 5", "of 5")}</small></h3><div class="vue-corps">
    <div class="plan-bande"><small>${t("Mon étape", "My step")}</small><b>${esc(TITRES[i])}</b></div>
    <p style="margin:0 0 10px;">${DETAIL[i]}</p>${BOUTON[i]}
    <div class="pc-liste">${liste}</div></div></section>`;
  const sum = document.getElementById("finSituationSum");
  if (sum) sum.textContent = t("Étape ", "Step ") + courante + "/5 · " + sum.textContent;
}

/* ============================================================
   TENDANCES — budget comparé au réel sur 6 mois + taux d'épargne (étape F du chantier Finance), dans l'accordéon « Budget »
   Pour chaque poste de vie courante, un rond par mois : rouge = dépassé, vert = respecté, anneau = mois en cours (pas fini),
   vide = pas de budget ce mois-là. « Ça revient » = poste dépassé au moins 2 fois sur ses 3 derniers mois jugés.
   ============================================================ */
/* Pure. mois = [{ cle, budget: { cat: prévu } | null, depense: { cat: dépensé }, complet }] du plus ancien au plus récent. */
export function tendancesPostes(mois, cats) {
  const lignes = [];
  cats.forEach((cat) => {
    const etats = mois.map((m) => {
      if (!m.budget) return "aucun";
      const prevu = m.budget[cat] || 0, reel = m.depense[cat] || 0;
      if (reel > prevu) return "depasse";
      if (prevu <= 0) return "aucun";
      return m.complet ? "respecte" : "cours";
    });
    if (etats.every((e) => e === "aucun")) return;
    const jug = etats.filter((e) => e === "depasse" || e === "respecte"), dern = jug.slice(-3);
    const depasses = jug.filter((e) => e === "depasse").length, d3 = dern.filter((e) => e === "depasse").length;
    lignes.push({ cat, etats, depasses, suivis: jug.length, revient: dern.length >= 2 && d3 >= 2 && d3 / dern.length >= 2 / 3 });
  });
  return lignes;
}
/* Pure : part des revenus mise de côté, en %, ou null sans revenu. */
export const tauxEpargne = (revenus, epargne) => (revenus > 0 ? Math.max(0, Math.round((epargne || 0) / revenus * 100)) : null);
function clesTendances() { const r = []; for (let k = C.moisDe(X.todayStr()), i = 0; i < 6; i++, k = C.moisPrecedent(k)) r.unshift(k); return r; }
let tendCles = "";
function chargerTendances() { const cles = clesTendances(), id = cles.join(","); if (id === tendCles) return; tendCles = id; charger(cles).then(() => rendreTendances()); }
const moisCourt = (cle) => X.en ? X.monthNames[Number(cle.slice(5)) - 1].slice(0, 3) : ["jan", "fév", "mars", "avr", "mai", "juin", "juil", "août", "sept", "oct", "nov", "déc"][Number(cle.slice(5)) - 1];
function rendreTendances() {
  const wrap = document.getElementById("budTendancesWrap"); if (!wrap || !X) return;
  chargerTendances();
  const cles = clesTendances(), courant = C.moisDe(X.todayStr());
  const mois = cles.map((cle) => {
    const du = debutPlan(cle), au = finPlan(cle), plan = B.mois[cle];
    const tx = txPerso().filter((x) => x.date >= du && x.date <= au);
    const revenus = tx.filter((x) => x.type === "revenu" && !X.nonRevenu.includes(x.category)).reduce((a, x) => a + x.amount, 0);
    const epargne = tx.filter((x) => x.type === "depense" && x.category === "Épargne").reduce((a, x) => a + x.amount, 0);
    return { cle, budget: plan ? plan.lignes : null, depense: depensesVie(du, au).par, complet: cle < courant, revenus, epargne };
  });
  const taux = mois.map((m) => tauxEpargne(m.revenus, m.epargne)), actuel = taux[taux.length - 1];
  const lignes = tendancesPostes(mois, lignesVie()), revient = lignes.filter((l) => l.revient);
  const maxT = Math.max(20, ...taux.map((v) => v || 0));
  const barres = mois.map((m, i) => `<div class="td-col"><small>${taux[i] === null ? "–" : taux[i] + " %"}</small><div class="td-bar" style="height:${taux[i] ? Math.max(3, Math.round(taux[i] / maxT * 56)) : 2}px;"></div><small>${esc(moisCourt(m.cle))}</small></div>`).join("");
  const tete = `<div class="td-ligne td-tete"><span class="td-nom"></span><span class="td-pts">${mois.map((m) => `<span>${esc(moisCourt(m.cle))}</span>`).join("")}</span></div>`;
  const rows = lignes.map((l) => `<div class="td-ligne"><span class="td-nom">${esc(catNom(l.cat))}${l.revient ? `<small class="td-rev">${t("dépassé ", "over ")}${l.depasses}${t(" mois sur ", " months of ")}${l.suivis}</small>` : ""}</span><span class="td-pts">${l.etats.map((e) => `<span class="td-pt td-${e}"></span>`).join("")}</span></div>`).join("");
  const alerte = !lignes.length ? `<p class="settings-hint">${t("Prépare ton budget chaque mois : les tendances apparaîtront ici, poste par poste.", "Prepare your budget every month: the trends will appear here, item by item.")}</p>`
    : revient.length ? `<div class="plan-bande plan-alerte"><p>⚠ ${t("Ça revient : ", "It keeps happening: ")}<b>${revient.map((l) => esc(catNom(l.cat))).join(", ")}</b>. ${t("Ce poste dépasse presque chaque mois : augmente son budget si c'est réaliste, ou ajuste tes habitudes.", "This item goes over almost every month: raise its budget if realistic, or adjust your habits.")}</p></div>`
    : `<div class="plan-bande"><p>${t("Aucun poste ne dérape de façon répétée. Continue !", "No item keeps going over. Keep it up!")}</p></div>`;
  wrap.innerHTML = `<section class="vue-bloc vue-tend"><h3 class="vue-titre">${t("Tendances", "Trends")}<small>${t("6 derniers mois", "last 6 months")}</small></h3><div class="vue-corps">
    <p class="eyebrow">${t("Mon taux d'épargne", "My savings rate")}</p>
    <p class="plan-total">${actuel === null ? "–" : actuel + " %"}<small>${actuel === null ? t("aucun revenu reçu ce mois-ci", "no income received this month") : t("de mes revenus de ce mois mis de côté", "of this month's income set aside")}</small></p>
    <div class="td-barres">${barres}</div>
    <p class="settings-hint" style="margin-bottom:12px;">${t("Ta répartition prévoit ", "Your split plans ")}${esc(String(D().settings.savings))} %.</p>
    <p class="eyebrow">${t("Prévu et dépensé, poste par poste", "Planned and spent, item by item")}</p>
    ${alerte}
    ${lignes.length ? `${tete}${rows}<p class="settings-hint td-legende"><span class="td-pt td-depasse"></span> ${t("dépassé", "over")} <span class="td-pt td-respecte"></span> ${t("respecté", "kept")} <span class="td-pt td-cours"></span> ${t("mois en cours", "current month")} <span class="td-pt td-aucun"></span> ${t("pas de budget", "no budget")}</p>` : ""}
    </div></section>`;
}

/* ============================================================
   AFFICHAGE : cartes de l'onglet Finance
   ============================================================ */
function carteSemaine() {
  const e = etatSemaine();
  if (!e.prepare) {
    const sansMois = !B.mois[C.moisDe(X.todayStr())];
    return `<div class="card bud-card"><p>${sansMois ? t("Tu n'as pas encore de budget.", "You have no budget yet.") : t("Pas encore de budget pour la semaine du ", "No budget yet for the week of ") + jourCourt(e.s0) + "."}</p><button class="btn-primary" ${sansMois ? `data-bud-choix="${C.moisDe(X.todayStr())}"` : `data-bud-open="semaine" data-cle="${e.s0}"`}>${sansMois ? t("Préparer mon budget", "Prepare my budget") : t("Préparer ma semaine", "Prepare my week")}</button></div>`;
  }
  const pct = e.budget > 0 ? Math.min(100, Math.round(e.depense / e.budget * 100)) : 100, col = COULEUR[e.statut];
  const dest = e.aujourdhui > e.objectifJour && e.objectifJour >= 0 ? "var(--brick)" : "var(--ink)";
  const ech = echeancesSemaine(e.s0), al = alertes(C.moisDe(X.todayStr()));
  const apart = (ech.length ? `<div class="bud-ech"><p class="eyebrow">${t("Cette semaine, à payer", "This week, to pay")}</p>${ech.map(ligneEcheance).join("")}</div>` : "")
    + (al.length ? al.map((x) => `<p class="settings-hint" style="color:var(--brick);">⚠ ${money(x.plus)} ${t("de plus que prévu en ", "more than planned for ")}${esc(catNom(x.cat).toLowerCase())}.</p>`).join("") + `<p class="settings-hint">${t("Si c'était voulu, mets ton budget à jour d'un toucher.", "If it was intended, update your budget with one tap.")}</p><button class="link-btn" data-bud-open="mois" data-cle="${C.moisDe(X.todayStr())}" data-bud-sans="1">${t("Mettre à jour mon budget", "Update my budget")}</button>` : "") + oubliSaisie();
  return `<div class="card bud-card"><p class="vue-dates">${jourCourt(e.s0)} → ${jourCourt(e.fin)}</p>
    ${voyantReste(e, col)}
    <div class="budget-bar-track bud-jauge"><span class="budget-bar-fill" style="width:${pct}%;background:${col};"></span></div>
    <p class="settings-hint" style="margin-top:6px;">${t("Quotidien dépensé", "Day-to-day spent")} ${X.fmtNum(e.depense)} / ${money(e.budget)}${e.w.report ? " (" + t("dont report", "incl. carry-over") + " " + X.fmtNum(e.w.report) + ")" : ""}</p>
    <p class="bud-jour">${t("Aujourd'hui", "Today")} : <b style="color:${dest};">${money(e.aujourdhui)}</b> ${t("dépensé · environ", "spent · about")} ${money(Math.round(e.objectifJour))} ${t("permis", "allowed")}</p>
    <p class="settings-hint">${phraseStatut(e)}</p>${apart}
    <button class="link-btn" data-bud-open="semaine" data-cle="${e.s0}">${t("Modifier ma semaine", "Edit my week")}</button></div>`;
}
function carteMois() {
  const cle = X.viewKey(), plan = B.mois[cle], auj = X.todayStr(), du = debutPlan(cle), au = finPlan(cle);
  const passe = cle < C.moisDe(auj), bilan = B.bilans[cle];
  const bilanHtml = bilan ? `<div class="bud-bilan"><p class="eyebrow">${t("Mon bilan", "My review")}</p>${bilan.bien ? `<p>👍 ${esc(bilan.bien)}</p>` : ""}${bilan.derapage ? `<p>⚠ ${esc(bilan.derapage)}</p>` : ""}${bilan.corriger ? `<p>🔧 ${esc(bilan.corriger)}</p>` : ""}</div>` : "";
  const boutonBilan = `<button class="link-btn" data-bud-bilan="${cle}">${bilan ? t("Modifier mon bilan", "Edit my review") : t("Faire le bilan de ce mois", "Review this month")}</button>`;
  if (!plan) {
    return `<div class="card bud-card"><p class="eyebrow">${t("Mon budget de ", "My budget for ")}${esc(nomMois(cle))}</p><p>${t("Aucun budget écrit pour ce mois.", "No budget written for this month.")}</p><button class="btn-primary" data-bud-choix="${cle}">${t("Préparer ce budget", "Prepare this budget")}</button>${bilanHtml}${aActivite(cle) ? boutonBilan : ""}</div>`;
  }
  const dep = depensesVie(du, au), recu = revenusRecus(cle), s = D().settings;
  const cats = lignesVie().filter((c) => plan.lignes[c] || dep.par[c]);
  const lignes = cats.map((c) => {
    const prevu = plan.lignes[c] || 0, reel = dep.par[c] || 0, ratio = prevu ? reel / prevu : (reel ? 1.2 : 0), col = ratio > 1 ? COULEUR.rouge : ratio > 0.8 ? COULEUR.orange : COULEUR.vert;
    return `<div class="budget-bar-row"><span class="budget-bar-label">${esc(catNom(c))}</span><span class="budget-bar-track"><span class="budget-bar-fill" style="width:${Math.min(ratio * 100, 100)}%;background:${col};"></span></span><span class="budget-bar-val">${X.fmtNum(reel)} / ${X.fmtNum(prevu)}</span></div>`;
  }).join("");
  const totPrevu = totalLignes(plan);
  const env = [["Dîme", "Tithe", s.tithe, totalCat(cle, "Dîme")], ...(s.offerings > 0 ? [["Offrandes", "Offerings", s.offerings, totalCat(cle, "Offrandes / Missions")]] : []), ["Épargne", "Savings", s.savings, totalCat(cle, "Épargne")], ["Générosité", "Generosity", s.generosity, totalCat(cle, X.generosityCats)]]
    .map(([fr, en, pc, fait]) => `<div class="ledger-row"><span>${t(fr, en)} (${t("prévu", "planned")} ${money(Math.round(plan.revenu * pc / 100))})</span><span class="num">${X.fmtNum(fait)}</span></div>`).join("");
  const moinsRecu = !passe && cle === C.moisDe(auj) && C.lire(auj).getDate() >= 20 && recu < plan.revenu * 0.8;
  return `<div class="card bud-card"><p class="eyebrow">${plan && plan.debut ? t("Mon budget du ", "My budget ") : t("Mon budget de ", "My budget for ")}${esc(libellePlan(cle))}</p>
    <div class="ledger-row"><span>${t("Revenu attendu", "Expected income")}</span><span class="num">${money(plan.revenu)}</span></div>
    <div class="ledger-row"><span>${t("Revenu reçu", "Income received")}</span><span class="num">${money(recu)}</span></div>
    ${moinsRecu ? `<p class="settings-hint" style="color:var(--brick);">${t("Tu as reçu moins que prévu : ajuste tes postes pour ne pas dépasser.", "You received less than planned: adjust your items so you don't overspend.")}</p>` : ""}
    <p class="eyebrow" style="margin-top:12px;">${t("Vie courante (dépensé / prévu)", "Living costs (spent / planned)")}</p>${lignes}
    <div class="ledger-row total"><span>${t("Total vie courante", "Total living costs")}</span><span class="num">${X.fmtNum(dep.tot)} / ${X.fmtNum(totPrevu)}</span></div>
    <p class="eyebrow" style="margin-top:12px;">${t("D'abord Dieu, ensuite l'avenir (donné)", "God first, then the future (given)")}</p>${env}
    <div class="bud-liens"><button class="link-btn" data-bud-open="mois" data-cle="${cle}" data-bud-sans="1">${t("Modifier ce budget", "Edit this budget")}</button><button class="link-btn" data-bud-suppr="${cle}" style="color:var(--brick);">${t("Supprimer ce budget", "Delete this budget")}</button>${boutonBilan}</div>${bilanHtml}</div>`;
}
function carteProjets() {
  const autres = B.projets.filter((p) => p.type !== "coussin");
  const lignes = autres.map((p) => {
    const cible = p.cible || 0, reste = Math.max(0, cible - (p.deja || 0)), pct = cible ? Math.min(100, Math.round((p.deja || 0) / cible * 100)) : 0;
    const [y, m] = C.moisDe(X.todayStr()).split("-").map(Number), [y2, m2] = (p.date || "").slice(0, 7).split("-").map(Number);
    const n = p.date ? (y2 - y) * 12 + (m2 - m) + 1 : 0;
    const info = !cible ? t("Objectif non défini : tu peux supprimer ce projet et le recréer avec un montant à atteindre.", "No target set: you can delete this project and recreate it with a target amount.") : !p.date ? "" : n <= 0 ? t("Date dépassée", "Date passed") : t("environ ", "about ") + money(Math.round(reste / n)) + t(" par mois pendant ", " a month for ") + n + t(" mois", " months");
    return `<div class="bud-projet"><div class="ledger-row bud-projet-tete"><span><b>${esc(p.nom)}</b>${p.date ? " · " + t("pour", "by") + " " + esc(nomMois(p.date.slice(0, 7))) : ""}</span><span class="num">${X.fmtNum(p.deja || 0)}${cible ? " / " + X.fmtNum(cible) : ""}</span></div>
      <div class="budget-bar-track"><span class="budget-bar-fill" style="width:${pct}%;background:var(--sage);"></span></div>
      ${info ? `<p class="settings-hint">${info}</p>` : ""}
      <div class="bud-liens"><button class="link-btn" data-bud-proj-add="${esc(p.id)}">${t("+ Ajouter une somme", "+ Add an amount")}</button><button class="link-btn" data-bud-proj-ret="${esc(p.id)}">${t("− Retirer une somme", "− Withdraw an amount")}</button><button class="link-btn" data-bud-proj-del="${esc(p.id)}">${t("Supprimer", "Delete")}</button></div></div>`;
  }).join("");
  return `${carteCoussin()}<section class="vue-bloc vue-projets"><h3 class="vue-titre">${t("Mes autres projets", "My other projects")}</h3><div class="vue-corps">
    <p class="settings-hint" style="margin-top:0;">${t("Rentrée scolaire, fêtes, tontine, cérémonie, moto… Ce qu'on prévoit à l'avance ne fait plus exploser le budget. Ces projets durent plusieurs mois : ils ne dépendent pas du mois affiché.", "School fees, holidays, savings circle, ceremony, motorbike… What you plan ahead no longer blows up the budget. These projects last several months: they do not depend on the month shown.")}</p>${lignes || `<p class="empty-hint">${t("Aucun projet pour l'instant.", "No project yet.")}</p>`}
    <button class="btn-secondary" id="budProjAjout" type="button">${t("+ Nouveau projet", "+ New project")}</button></div></section>`;
}
/* ---------- Dépenses fréquentes (étape G) : boutons rapides dans « + Mouvement » ---------- */
export const favorisListe = () => (B.favoris || []).map((f) => ({ id: f.id, nom: f.nom, categorie: f.categorie, montant: f.montant }));
const CATS_SANS_FAV = ["Épargne", "Prêt accordé", "Remboursement de dette"];   // elles demandent un choix (projet, personne) : pas de raccourci
function carteFavoris() {
  const l = B.favoris || [], cats = (X.expenseCats || []).filter((c) => !CATS_SANS_FAV.includes(c));
  return `<details class="card acc" id="budFavoris"><summary><span class="acc-title">${t("Mes dépenses fréquentes", "My frequent expenses")}</span><span class="acc-hint">${l.length ? l.length : t("Aucune", "None")}</span></summary>
    <div class="acc-body"><p class="settings-hint">${t("Elles apparaissent comme boutons dans « + Mouvement » : un toucher remplit tout, il reste à enregistrer.", "They appear as buttons in “+ Movement”: one tap fills everything, you just save.")}</p>
    ${l.map((f) => `<div class="ledger-row"><span>${esc(f.nom)}<small class="td-rev" style="color:var(--ink-soft);">${esc(catNom(f.categorie))}</small></span><span class="num">${X.fmtNum(f.montant)} <button type="button" class="link-btn" data-fav-del="${esc(f.id)}" aria-label="${t("Retirer", "Remove")}">✕</button></span></div>`).join("")}
    <label class="field"><span>${t("Nom", "Name")}</span><input id="favNom" class="text-input" maxlength="30" placeholder="${t("Ex. Zémidjan, Repas midi", "E.g. Taxi, Lunch")}"></label>
    <label class="field"><span>${t("Montant", "Amount")} (${esc(cur())})</span><input id="favMontant" class="text-input" type="number" inputmode="numeric" min="0" placeholder="0"></label>
    <label class="field"><span>${t("Catégorie", "Category")}</span><select id="favCat" class="text-input">${cats.map((c) => `<option value="${esc(c)}">${esc(catNom(c))}</option>`).join("")}</select></label>
    <p class="auth-error" id="favErr"></p><button type="button" class="btn-secondary" data-fav-add>${t("Ajouter", "Add")}</button></div></details>`;
}
/* Rappel d'oubli : plus aucune dépense notée depuis 3 jours (un oubli fausse tout le budget). Rien pour qui n'a encore rien noté. */
function oubliSaisie() {
  const auj = X.todayStr(), dates = txPerso().filter((x) => x.type === "depense" && x.date <= auj).map((x) => x.date).sort();
  if (!dates.length) return "";
  const jours = C.ecartJours(dates[dates.length - 1], auj);
  if (jours < 3) return "";
  return `<div class="plan-bande plan-attention" style="margin-top:8px;"><p>${t("Aucune dépense notée depuis ", "No spending recorded for ")}<b>${jours}</b>${t(" jours. Un oubli fausse ton budget : note-les maintenant.", " days. A missed entry skews your budget: record them now.")}</p></div><button class="btn-secondary" data-bud-saisie>${t("+ Noter une dépense", "+ Record spending")}</button>`;
}
function carteReglages() {
  const ds = dimeSur();
  const choix = (val, titre, texte) => `<label class="reg-choix${ds === val ? " reg-on" : ""}"><input type="radio" name="dimeSur" value="${val}"${ds === val ? " checked" : ""}><span class="reg-choix-txt"><b>${titre}</b><small>${texte}</small></span></label>`;
  return `<details class="card acc" id="budReglages"><summary><span class="acc-title">${t("Réglages du budget", "Budget settings")}</span><span class="acc-hint">${JOURS()[B.weekStart]}</span></summary>
    <div class="acc-body">
    <div class="reg-groupe"><p class="reg-titre">${t("Ma semaine", "My week")}</p>
    <label class="field"><span>${t("Ma semaine commence le", "My week starts on")}</span><select id="budWsReg" class="text-input">${JOURS().map((j, i) => `<option value="${i}"${i === B.weekStart ? " selected" : ""}>${j}</option>`).join("")}</select></label>
    <label class="bud-check"><input type="checkbox" id="budInv"${B.invitations !== false ? " checked" : ""}> ${t("Me proposer de préparer mon budget (début de semaine, fin de mois)", "Remind me to prepare my budget (start of week, end of month)")}</label></div>
    ${aEndroitActivite() ? `<div class="reg-groupe"><p class="reg-titre">${t("Ma dîme et mon activité", "My tithe and my business")}</p>
    <p class="reg-question">${t("Sur quoi calculer ta dîme ?", "What should your tithe be based on?")}</p>
    ${choix("verse", t("Sur ce que je me verse", "On what I pay myself"), t("Ta dîme se calcule sur tes revenus personnels, y compris ce que tu te paies avec « Je me paie ». Le bénéfice de l'activité n'est pas compté en plus.", "Your tithe is calculated on your personal income, including what you pay yourself with “Pay myself”. The business profit is not counted on top."))}
    ${choix("benefice", t("Sur le bénéfice de mon activité", "On my business profit"), t("Ta dîme se calcule sur tes autres revenus personnels, plus le bénéfice du mois de ton activité (jamais en dessous de zéro). Ce que tu te paies n'est alors pas compté une deuxième fois.", "Your tithe is calculated on your other personal income, plus the month's business profit (never below zero). What you pay yourself is then not counted twice."))}</div>` : ""}</div></details>`;
}

/* « Mouvements » : c'est le seul endroit où des listes peuvent s'allonger, chacune dans son accordéon (fermé à l'ouverture) :
   mouvements du mois (app.js), mes virements, ajouts et retraits d'épargne. */
function rendreMouvSpeciaux() {
  const lv = document.getElementById("finMouvVirList"), le = document.getElementById("finMouvEpargneList"); if (!lv || !le || !X) return;
  const cle = X.viewKey(), mois = txPerso().filter((x) => String(x.date).slice(0, 7) === cle);
  const nbm = (n, fr1, frn, en1, enn) => n + " " + (n > 1 ? t(frn, enn) : t(fr1, en1));
  const sM = document.getElementById("finMouvMoisSum"); if (sM) sM.textContent = nbm(mois.length, "mouvement", "mouvements", "movement", "movements");
  const vivants = new Set((B.virements || []).map((v) => v.id));
  const nomV = (id, memo) => nomCompte(id) || memo || "";
  const virs = [...(B.virements || []), ...(B.virementsAnciens || [])].filter((v) => String(v.date).slice(0, 7) === cle && nomV(v.de, v.deNom) && nomV(v.vers, v.versNom) && !estActiviteId(v.de) && !estActiviteId(v.vers)).sort((x, y) => (y.ts || Date.parse(y.date) || 0) - (x.ts || Date.parse(x.date) || 0));
  lv.innerHTML = virs.length ? virs.map((v) => `<div class="ledger-row"><span>${esc(nomV(v.de, v.deNom))} → ${esc(nomV(v.vers, v.versNom))} · ${jourCourt(v.date)}</span><span class="num">${X.fmtNum(v.montant)}${vivants.has(v.id) ? ` <button class="link-btn" data-vir-annuler="${esc(v.id)}">${t("Annuler", "Undo")}</button>` : ""}</span></div>`).join("")
    : `<p class="settings-hint">${t("Aucun virement ce mois-ci. Pour déplacer de l'argent d'un endroit à l'autre : Ma situation › Déplacer de l'argent.", "No transfer this month. To move money between places: My situation › Move money.")}</p>`;
  const sV = document.getElementById("finMouvVirSum"); if (sV) sV.textContent = nbm(virs.length, "virement", "virements", "transfer", "transfers");
  const ep = mois.filter((x) => (x.type === "depense" && x.category === "Épargne") || (x.type === "revenu" && x.category === "Retrait d'épargne")).reverse().sort((x, y) => saisiLe(y) - saisiLe(x));
  const ajouts = ep.filter((x) => x.type === "depense").reduce((a, x) => a + x.amount, 0), retraits = ep.filter((x) => x.type === "revenu").reduce((a, x) => a + x.amount, 0);
  le.innerHTML = ep.length ? ep.map((x) => `<div class="ledger-row"><span>${jourCourt(x.date)} · ${esc(x.note || x.category)}<small style="display:block;opacity:.7;">${x.type === "depense" ? t("Ajout", "Added") : t("Retrait", "Withdrawn")}${nomCompte(compteDe(x)) ? " · " + esc(nomCompte(compteDe(x))) : ""}</small></span><span class="num">${x.type === "depense" ? "+" : "−"}${X.fmtNum(x.amount)}</span></div>`).join("")
    : `<p class="settings-hint">${t("Aucun ajout ni retrait d'épargne ce mois-ci.", "No savings added or withdrawn this month.")}</p>`;
  const lc = document.getElementById("finMouvCorrList"), cors = (B.corrections || []).slice().sort((x, y) => (y.ts || 0) - (x.ts || 0));
  if (lc) lc.innerHTML = cors.length ? cors.map((c) => `<div class="ledger-row"><span>${jourCourt(c.date)} · ${esc(RAISONS()[c.raison] || c.raison || "")}${c.detail ? `<small style="display:block;opacity:.7;">${esc(c.detail)}</small>` : ""}${c.lecon ? `<small style="display:block;"><b>${t("Je retiens : ", "I take: ")}</b>${esc(c.lecon)}</small>` : ""}</span><span class="num"${c.ecart < 0 ? ' style="color:var(--brick);"' : ""}>${c.ecart > 0 ? "+" : c.ecart < 0 ? "−" : ""}${X.fmtNum(Math.abs(c.ecart || 0))}</span></div>`).join("")
    : `<p class="settings-hint">${t("Aucune correction pour l'instant. Quand tu corriges tes soldes, tu dis pourquoi, et ça reste noté ici pour t'aider à apprendre.", "No correction yet. When you correct your balances you say why, and it stays recorded here to help you learn.")}</p>`;
  const sC = document.getElementById("finMouvCorrSum"); if (sC) sC.textContent = nbm(cors.length, "correction", "corrections", "correction", "corrections");
  const sE = document.getElementById("finMouvEpargneSum"); if (sE) sE.textContent = ep.length ? t("Ajouts ", "Added ") + X.fmtNum(ajouts) + (retraits ? " · " + t("retraits ", "withdrawn ") + X.fmtNum(retraits) : "") : t("Aucun ce mois-ci", "None this month");
}
/* Dans « Dettes et prêts » (argent personnel) : ce que la personne doit à ses propres activités. */
function rendreDuActivite() {
  const corps = document.querySelector("#finSecDettes .acc-body"); if (!corps) return;
  let w = document.getElementById("budDuActivite"); if (!w) { w = document.createElement("div"); w.id = "budDuActivite"; corps.prepend(w); }
  const l = vivesActs().map((a) => ({ nom: a.nom, du: totauxApport(a.id).du })).filter((x) => x.du > 0);
  w.innerHTML = l.length ? `<p class="eyebrow">${t("Je dois à mon activité", "I owe my business")}</p>${l.map((x) => `<div class="ledger-row"><span>${esc(x.nom)}</span><span class="num">${money(x.du)}</span></div>`).join("")}<p class="settings-hint">${t("Pour rembourser : Mon activité › Mon apport › Mettre de l'argent.", "To repay: My business › My capital › Put money in.")}</p>` : "";
}
export function rendreFinance() {
  const wsem = document.getElementById("budSemaineWrap"), wm = document.getElementById("budMoisWrap"), wp = document.getElementById("budProjetsWrap"), wr = document.getElementById("budReglagesWrap");
  if (!wsem || !wm || !wp || !wr || !X || !charge) return;
  const ouvertReg = document.getElementById("budReglages") && document.getElementById("budReglages").open, ouvertFav = document.getElementById("budFavoris") && document.getElementById("budFavoris").open;
  assurerCoussin();
  wsem.innerHTML = carteSemaine(); wm.innerHTML = carteMois(); wp.innerHTML = carteProjets(); wr.innerHTML = carteReglages() + carteFavoris();
  try { rendreSituation(); } catch (err) { console.error("Ma situation :", err); }
  try { rendreMouvSpeciaux(); } catch (err) { console.error("Mouvements :", err); }
  try { rendreActivite(); } catch (err) { console.error("Mon activité :", err); }
  try { chargerPrises(); rendreDuActivite(); } catch (err) { console.error("Dû à l'activité :", err); }
  try { rendreReperes(); rendreBoutonPret(); } catch (err) { console.error("Mes deux chiffres :", err); }
  try { rendreProtection(); } catch (err) { console.error("Ma protection :", err); }
  try { rendreValeur(); } catch (err) { console.error("Valeur nette :", err); }
  try { rendreParcours(); } catch (err) { console.error("Où j'en suis :", err); }
  try { rendreTendances(); } catch (err) { console.error("Tendances :", err); }
  try { rendrePlanDettes(); } catch (err) { console.error("Plan de dettes :", err); }
  const rs = document.getElementById("finProjetsSum");
  if (rs) {
    const cou = coussinProjet(), n = B.projets.filter((p) => p.type !== "coussin").length, tot = B.projets.reduce((a, p) => a + (p.deja || 0), 0);
    rs.textContent = (cou ? t("Coussin ", "Cushion ") + X.fmtNum(cou.deja || 0) + (n ? " · " : "") : "") + (n ? n + " " + (n > 1 ? t("projets", "projects") : t("projet", "project")) + (cou ? "" : " · " + X.fmtNum(tot) + " " + t("mis de côté", "set aside")) : (cou ? "" : t("Aucun", "None")));
  }
  if (ouvertReg) document.getElementById("budReglages").open = true;
  if (ouvertFav) document.getElementById("budFavoris").open = true;
  const w = document.getElementById("panel-finance");
  w.querySelectorAll("[data-bud-bilan]").forEach((b) => b.addEventListener("click", () => etapeBilan(b.dataset.budBilan, null)));
  w.querySelectorAll("[data-cous-niveau]").forEach((b) => b.addEventListener("click", () => {
    const p = coussinProjet(), n = Number(b.dataset.cousNiveau); if (!p || !NIVEAUX.includes(n)) return;
    p.niveau = n; p.cible = Math.round(n * (p.depenseMois || 0)); sauver();
  }));
  const aj = document.getElementById("budProjAjout"); if (aj) aj.addEventListener("click", ouvrirProjet);
  w.querySelectorAll("[data-bud-proj-add]").forEach((b) => b.addEventListener("click", () => ajouterSomme(b.dataset.budProjAdd)));
  w.querySelectorAll("[data-ep-ranger]").forEach((b) => b.addEventListener("click", () => rangerEpargne(epargneARanger())));
  w.querySelectorAll("[data-bud-cou-dm]").forEach((b) => b.addEventListener("click", () => definirDepenseMois()));
  w.querySelectorAll("[data-bud-cou-use]").forEach((b) => b.addEventListener("click", () => { const r = calculerDepenseVie(), p = coussinProjet(); if (!r || !p) return; p.depenseMois = r.montant; p.source = r.source; p.nbMois = r.n; p.cibleMois = C.moisDe(X.todayStr()); p.cible = Math.round((p.niveau || 1) * r.montant); sauver(); X.rerender(); }));
  w.querySelectorAll("[data-bud-proj-ret]").forEach((b) => b.addEventListener("click", () => { if (X.ouvrirRetrait) X.ouvrirRetrait(b.dataset.budProjRet); }));
  w.querySelectorAll("[data-bud-proj-del]").forEach((b) => b.addEventListener("click", () => {
    const p = B.projets.find((x) => x.id === b.dataset.budProjDel); if (!p) return;
    if (!confirm(t("Supprimer le projet « " + p.nom + " » ?", "Delete the project “" + p.nom + "”?"))) return;
    B.projets = B.projets.filter((x) => x.id !== p.id); sauver();
  }));
  const ws = document.getElementById("budWsReg"); if (ws) ws.addEventListener("change", () => { B.weekStart = Number(ws.value); sauver(); });
  w.querySelectorAll('[name="dimeSur"]').forEach((r) => r.addEventListener("change", () => { if (!r.checked) return; B.activite = { ...(B.activite || {}), dimeSur: r.value === "benefice" ? "benefice" : "verse" }; sauver(); }));
  const inv = document.getElementById("budInv"); if (inv) inv.addEventListener("change", () => { B.invitations = inv.checked; sauver(); });
}
export function rendreAccueil() {
  const c = document.getElementById("budAccueil");
  if (!c || !X) return;
  if (!charge) { c.hidden = true; return; }
  const adopte = Object.keys(B.mois).length + Object.keys(B.semaines).length > 0;
  c.hidden = false;
  if (!adopte) {
    c.innerHTML = `<p class="eyebrow">${t("Vivre avec un budget", "Live on a budget")}</p><p>${t("Écris ce que tu comptes recevoir et dépenser : l'application t'aide à tenir, semaine après semaine.", "Write what you expect to receive and spend: the app helps you stay on track, week after week.")}</p><button class="btn-primary" data-bud-choix="${C.moisDe(X.todayStr())}">${t("Préparer mon budget", "Prepare my budget")}</button>`;
    return;
  }
  const e = etatSemaine();
  if (!e.prepare) { const sansMois = !B.mois[C.moisDe(X.todayStr())]; c.innerHTML = `<p class="eyebrow">${t("Ma semaine", "My week")}</p><p>${sansMois ? t("Tu n'as pas encore de budget.", "You have no budget yet.") : t("Ta semaine n'a pas encore de budget.", "Your week has no budget yet.")}</p><button class="btn-primary" ${sansMois ? `data-bud-choix="${C.moisDe(X.todayStr())}"` : `data-bud-open="semaine" data-cle="${e.s0}"`}>${sansMois ? t("Préparer mon budget", "Prepare my budget") : t("Préparer ma semaine", "Prepare my week")}</button>`; return; }
  const pct = e.budget > 0 ? Math.min(100, Math.round(e.depense / e.budget * 100)) : 100, col = COULEUR[e.statut];
  c.innerHTML = `<p class="eyebrow">${t("Ma semaine", "My week")}</p>${voyantReste(e, col)}
    <div class="budget-bar-track bud-jauge"><span class="budget-bar-fill" style="width:${pct}%;background:${col};"></span></div>
    <p class="bud-jour">${t("Aujourd'hui", "Today")} : <b>${money(e.aujourdhui)}</b> ${t("dépensé · environ", "spent · about")} ${money(Math.round(e.objectifJour))} ${t("permis", "allowed")}</p>`;
  c.querySelectorAll("[data-goto]").forEach((b) => b.addEventListener("click", () => X.goToTab(b.dataset.goto)));
}
export function banniere() {
  if (!X || !charge) return "";
  const c = C.cible(B, X.todayStr());
  if (!c || c.premier) return "";
  const lib = c.type === "mois" ? t("📅 Prépare ton budget de ", "📅 Prepare your budget for ") + nomMois(c.cle) : t("🗓️ Prépare le budget de ta semaine du ", "🗓️ Prepare your budget for the week of ") + jourCourt(c.cle);
  return `<div class="reminder-banner">${lib} — <button class="link-btn" data-bud-open="${c.type}" data-cle="${c.cle}" style="color:inherit;">${t("préparer →", "prepare →")}</button></div>`;
}

/* ---------- Projets d'épargne ---------- */
function ouvrirProjet() {
  const m = ouvrir(`${entete(t("Nouveau projet d'épargne", "New savings project"))}
    <label class="field"><span>${t("Nom du projet", "Project name")}</span><input id="pjNom" class="text-input" maxlength="60" placeholder="${t("Ex. Rentrée scolaire", "E.g. School fees")}"></label>
    <label class="field"><span>${t("Montant à atteindre", "Target amount")} (${esc(cur())})</span><input id="pjCible" class="text-input" type="number" inputmode="numeric" min="0"></label>
    <label class="field"><span>${t("Pour quel mois ?", "For which month?")}</span><span class="bud-deux"><select id="pjMois" class="text-input"><option value="">${t("Mois", "Month")}</option>${X.monthNames.map((n, i) => `<option value="${String(i + 1).padStart(2, "0")}">${esc(n)}</option>`).join("")}</select><select id="pjAn" class="text-input"><option value="">${t("Année", "Year")}</option>${Array.from({ length: 11 }, (_, i) => new Date().getFullYear() + i).map((y) => `<option value="${y}">${y}</option>`).join("")}</select></span></label>
    <label class="field"><span>${t("Déjà mis de côté (facultatif)", "Already set aside (optional)")}</span><input id="pjDeja" class="text-input" type="number" inputmode="numeric" min="0"></label>
    <div class="bud-actions"><button class="btn-primary" id="pjOk">${t("Enregistrer", "Save")}</button><button class="btn-secondary" data-bud-x>${t("Annuler", "Cancel")}</button></div><p class="auth-error" id="budErr"></p>`);
  m.querySelector("#pjOk").addEventListener("click", () => {
    const nom = m.querySelector("#pjNom").value.trim(), cible = num(m.querySelector("#pjCible").value), date = m.querySelector("#pjAn").value && m.querySelector("#pjMois").value ? m.querySelector("#pjAn").value + "-" + m.querySelector("#pjMois").value : "";
    if (!nom || !cible) { m.querySelector("#budErr").textContent = t("Donne un nom et un montant.", "Give a name and an amount."); return; }
    B.projets.push({ id: "pj_" + Date.now(), nom, cible: Math.round(cible), date: date || "", deja: Math.round(num(m.querySelector("#pjDeja").value)) });
    sauver(); fermer();
  });
}
function ajouterSomme(id) {
  const p = B.projets.find((x) => x.id === id); if (!p) return;
  if (X.ouvrirAjout) { X.ouvrirAjout(id); return; }   // même chemin que + Mouvement › Épargne : mouvement écrit, projet avancé, argent disponible diminué
  const m = ouvrir(`${entete(esc(p.nom))}
    <label class="field"><span>${t("Somme mise de côté pour ce projet", "Amount set aside for this project")} (${esc(cur())})</span><input id="pjPlus" class="text-input" type="number" inputmode="numeric" min="0"></label>
    <div class="bud-actions"><button class="btn-primary" id="pjOk">${t("Ajouter", "Add")}</button><button class="btn-secondary" data-bud-x>${t("Annuler", "Cancel")}</button></div>`);
  m.querySelector("#pjOk").addEventListener("click", () => { const v = num(m.querySelector("#pjPlus").value); if (v) { p.deja = Math.round((p.deja || 0) + v); sauver(); } fermer(); });
}

/* ============================================================
   « D'ABORD DIEU, ENSUITE L'AVENIR » : à chaque revenu reçu, on propose la dîme et l'épargne avant le reste
   ============================================================ */
/* Part « dettes » d'un revenu reçu (étape H). Elle suit la mensualité du plan : chaque revenu en fournit une part proportionnelle
   (mensualité ÷ revenu du mois), sans dépasser ce qui reste à payer ce mois-ci ni le total dû. Pure.
   e : { montant (du revenu), mensualite, dejaCeMois, baseMois (revenu attendu ou reçu du mois), totalDu } */
export function partDettesRevenu(e) {
  if (!(e.mensualite > 0) || !(e.totalDu > 0) || !(e.montant > 0)) return 0;
  const reste = Math.max(0, e.mensualite - (e.dejaCeMois || 0));
  const part = e.montant * e.mensualite / Math.max(e.baseMois || 0, e.montant);
  return Math.round(Math.max(0, Math.min(part, reste, e.totalDu)));
}
export function apresRevenu(tx) {
  if (!X || tx.type !== "revenu" || X.nonRevenu.includes(tx.category) || !estPerso(tx)) return;   // l'argent de l'activité ne déclenche ni dîme ni épargne (étape J1)
  const s = D().settings, cle = tx.date.slice(0, 7), recu = revenusRecus(cle);
  const lignes = [["Dîme", t("Dîme", "Tithe"), s.tithe], ["Offrandes / Missions", t("Offrandes", "Offerings"), s.offerings], ["Épargne", t("Épargne", "Savings"), s.savings]].map(([cat, nom, pc]) => {
    if (!pc) return null;
    if (cat === "Dîme" && tx.category === CAT_PAIE && aEndroitActivite() && dimeSur() === "benefice") return null;   // dîme sur le bénéfice : ce que je me paie n'est pas compté une 2e fois
    const du = (cat === "Dîme" ? dimeBaseMois(cle) : recu) * pc / 100, deja = totalCat(cle, cat), pour = Math.round(tx.amount * pc / 100), reste = Math.round(du - deja);
    const montant = Math.min(pour, reste);
    return montant > 0 ? { cat, nom, pc, montant } : null;
  }).filter(Boolean);
  const dues = ordonnerDettes(dettesDues(), methodeDette(), B.planDettes && B.planDettes.ordre);
  const mDette = partDettesRevenu({ montant: tx.amount, mensualite: mensualiteDette(), dejaCeMois: totalCat(cle, "Remboursement de dette"), baseMois: (B.mois[cle] && B.mois[cle].revenu) || recu, totalDu: dues.reduce((a, d) => a + d.montantRestant, 0) });
  if (mDette > 0) lignes.push({ dette: true, nom: t("Mes dettes", "My debts"), detail: dues[0].nom, montant: mDette });
  if (!lignes.length) return;
  const m = ouvrir(`${entete(t("D'abord Dieu, ensuite l'avenir", "God first, then the future"))}
    <p>${t("Tu viens de recevoir ", "You just received ")}<b>${money(tx.amount)}</b>.${t(" Avant les autres dépenses, mets de côté :", " Before other spending, set aside:")}</p>
    ${lignes.map((l, i) => `<div class="bud-ligne"><label class="bud-check"><input type="checkbox" data-pc="${i}" checked> ${esc(l.nom)}${l.dette ? ` <small>→ ${esc(l.detail)}</small>` : ` (${l.pc} %)`}</label><input class="text-input" type="number" inputmode="numeric" min="0" data-pm="${i}" value="${l.montant}"></div>`).join("")}
    ${mDette > 0 ? `<p class="settings-hint">${t("Ce qui est pour Dieu et pour l'avenir d'abord, puis tes dettes : la somme proposée suit la mensualité de ton plan, et elle va à ta prochaine dette à solder.", "God and the future first, then your debts: the proposed amount follows your plan's monthly payment and goes to the next debt to clear.")}</p>` : ""}
    <p class="settings-hint">${t("Si tu l'as fait (ou si tu le fais maintenant), enregistre-le : ton suivi sera à jour.", "If you have done it (or are doing it now), record it: your tracking will be up to date.")}</p>
    <div class="bud-actions"><button class="btn-primary" id="apOk">${t("C'est fait : l'enregistrer", "Done: record it")}</button><button class="btn-secondary" data-bud-x>${t("Pas maintenant", "Not now")}</button></div>`);
  m.querySelector("#apOk").addEventListener("click", async () => {
    const epargne = [];
    for (let i = 0; i < lignes.length; i++) {
      if (!m.querySelector(`[data-pc="${i}"]`).checked) continue;
      const v = num(m.querySelector(`[data-pm="${i}"]`).value); if (!v) continue;
      if (lignes[i].dette) {   // la somme va à la ou aux prochaines dettes à solder (la barre avance)
        let pot = Math.round(v);
        for (const d of ordonnerDettes(dettesDues(), methodeDette(), B.planDettes && B.planDettes.ordre)) {
          if (pot <= 0) break;
          const part = Math.min(pot, d.montantRestant); if (part <= 0) continue;
          await X.rembourserDette(d, part, tx.compte, tx.date); pot -= part;
        }
        continue;
      }
      const idTx = "tx_" + Date.now() + "_" + Math.random().toString(36).slice(2, 7);
      if (lignes[i].cat === "Épargne") epargne.push({ id: idTx, amount: Math.round(v) });
      await X.ajouterMouvement({ id: idTx, type: "depense", category: lignes[i].cat, date: tx.date, note: t("Mis de côté sur un revenu", "Set aside from income"), amount: Math.round(v), ...(tx.compte ? { compte: tx.compte } : {}) });
    }
    fermer();
    if (epargne.length) rangerEpargne(epargne);
  });
}
