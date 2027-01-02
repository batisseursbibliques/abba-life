/* ============================================================
   ABBA LIFE — Carnet du Bâtisseur
   Les données de chaque Bâtisseur sont sauvegardées dans Firebase
   (compte + Firestore) et mises en cache localement pour l'usage
   hors connexion. Voir sync.js pour la couche Firebase.
   ============================================================ */

import { reprogrammer, tester as testerRappel, autoriserAlarmes } from "./rappelsAgenda.js";
import { DECLARATION } from "./declaration.js";
import { estNatif, lireNatif, pauseNatif } from "./voixNative.js";
import { analyser, trouverProjet } from "./dictee.js";
import { echeancesProtection } from "./protection.js";
import { annulerPaiements, fermerAccordeons, initBudget, setBudget, reinitBudget, rendreFinance, rendreAccueil, banniere, apresRevenu, restaurer as restaurerBudget, budgetActuel, budgetPret, chargerCacheLocal, projetsListe, favorisListe, appliquerProjets, lierEpargne, apresEpargne, comptesListe, compteParDefaut, memoriserCompte, estPerso, comptePourCategorie, categoriePersoSeule, dimeBaseDuMois, espaceActivite, activitesVives, activiteChoisie, caissesActivite, categoriesActivite, achatStockSiSuivi, peutDetailler, ouvrirVente, ouvrirDicteeActivite } from "./budget.js";
import { effacer, initEffacer } from "./effacer.js";
import { chargerStockLocal, setStock, reinitStock, stockActuel, restaurerStock, oublierTx } from "./stock.js";

const STORAGE_KEY = "abbalife_data_v1";

const DEFAULT_CHECKLIST = [
  { id: "sommeil", title: "Sommeil & Rythme", items: [
    { id: "s1", label: "Dormir 7–8 heures" },
    { id: "s2", label: "Coucher entre 21h30 et 22h" },
    { id: "s3", label: "Lever vers 5h30" },
    { id: "s4", label: "Pas de téléphone au lit" },
  ]},
  { id: "declaration", title: "Déclaration principale", items: [
    { id: "d1", label: "Déclaration principale — matin" },
    { id: "d2", label: "Déclaration principale — soir" },
  ]},
  { id: "priere", title: "Prière & Communion", items: [
    { id: "p1", label: "Prière du matin" },
    { id: "p2", label: "Prière de l'après-midi" },
    { id: "p3", label: "Prière du soir" },
    { id: "p4", label: "Intercéder pour quelqu'un" },
    { id: "p5", label: "Prier pour ABBA" },
  ]},
  { id: "etude", title: "Étude & Méditation", items: [
    { id: "e1", label: "Lecture biblique du jour" },
    { id: "e2", label: "Lecture d'un livre chrétien" },
    { id: "e3", label: "Méditer un passage" },
  ]},
  { id: "service", title: "Service & Générosité", items: [
    { id: "g1", label: "Encourager quelqu'un" },
    { id: "g2", label: "Faire un don" },
    { id: "g3", label: "Partager sa foi" },
  ]},
];
let SPIRITUAL_CATEGORIES = deepClone(DEFAULT_CHECKLIST);
let TOTAL_ITEMS = computeTotalItems();

// Liste par défaut des 14 modules — les coordinateurs peuvent renommer/compléter
// depuis l'app (les titres des modules 8 à 14 sont volontairement génériques,
// à ajuster une fois le curriculum de ces modules finalisé).
const DEFAULT_MODULES = [
  { id: "m1", titre: "M1 — Disciple de Christ" },
  { id: "m2", titre: "M2 — Guérir des Blessures de l'Âme" },
  { id: "m3", titre: "M3 — Cure d'Âme Personnelle" },
  { id: "m4", titre: "M4 — Aimer" },
  { id: "m5", titre: "M5 — Bâtir le Caractère" },
  { id: "m6", titre: "M6 — Le Saint-Esprit" },
  { id: "m7", titre: "M7 — Victoire par la Prière" },
  { id: "m8", titre: "M8" },
  { id: "m9", titre: "M9" },
  { id: "m10", titre: "M10" },
  { id: "m11", titre: "M11" },
  { id: "m12", titre: "M12" },
  { id: "m13", titre: "M13" },
  { id: "m14", titre: "M14" },
];

/* ============================================================
   LISTE RECOMMANDÉE (déc. 2026) : cases « indispensables » affichées d'emblée, les autres au choix.
   Les cases sont retrouvées par leur intitulé pour garder le même identifiant (donc l'historique de chacun).
   ============================================================ */
const T_ = (re, ...autres) => (l) => re.test(l) && autres.every((r) => r.test(l));
const RECO_CHECKLIST = [
  { id: "sommeil", title: "Sommeil & Rythme", items: [
    { id: "s1", label: "Dormir 7–8 heures", base: true, ok: T_(/dormir/) },
    { id: "s2", label: "Me coucher à l'heure que je me suis fixée", ok: T_(/coucher/) },
    { id: "s3", label: "Me lever à l'heure que je me suis fixée", ok: T_(/lever/) },
    { id: "s4", label: "Pas de téléphone au lit (sauf pour lire la Bible)", base: true, ok: T_(/t[ée]l[ée]phone/) },
  ]},
  { id: "declaration", title: "Déclaration d'identité en Christ", items: [
    { id: "d1", label: "Déclaration d'identité — matin", base: true, ok: T_(/d[ée]claration/, /matin/) },
    { id: "d2", label: "Déclaration d'identité — soir", base: true, ok: T_(/d[ée]claration/, /soir/) },
  ]},
  { id: "priere", title: "Gratitude & Prière", items: [
    { id: "gr1", label: "Remercier Dieu (trois choses)", base: true, ok: T_(/remercier|gratitude/) },
    { id: "p1", label: "Prière du matin", base: true, ok: T_(/pri[eè]re/, /matin/) },
    { id: "p2", label: "Prière de l'après-midi", base: true, ok: T_(/pri[eè]re/, /midi|apr[eè]s/) },
    { id: "p3", label: "Prière du soir", base: true, ok: T_(/pri[eè]re/, /soir/) },
    { id: "p4", label: "Intercéder pour quelqu'un", ok: T_(/interc[ée]d/) },
    { id: "p5", label: "Prier pour mon pays et mon église", ok: T_(/^prier pour/) },
  ]},
  { id: "etude", title: "Étude & Méditation", items: [
    { id: "e1", label: "Lecture biblique du jour", base: true, ok: T_(/bible|biblique/) },
    { id: "e2", label: "Lire un livre ou écouter un enseignement chrétien", ok: T_(/livre|enseignement/) },
    { id: "e3", label: "Méditer un passage", ok: T_(/m[ée]diter/) },
  ]},
  { id: "service", title: "Service & Générosité", items: [
    { id: "g1", label: "Encourager quelqu'un", base: true, ok: T_(/encourager/) },
    { id: "g2", label: "Aider ou bénir quelqu'un concrètement", ok: T_(/\bdon\b|aider|b[ée]nir/) },
    { id: "g3", label: "Partager sa foi", ok: T_(/partager/) },
  ]},
  { id: "planification", title: "Planification", items: [
    { id: "pl1", label: "Bilan de ma journée", base: true, ok: T_(/bilan/) },
    { id: "pl2", label: "Plan de demain", base: true, ok: (l) => /plan/.test(l) && !/bilan/.test(l) },
  ]},
];
function recommander(actuelle) {
  const plat = []; (actuelle || []).forEach((c) => (c.items || []).forEach((i) => plat.push(i)));
  const pris = new Set();
  const sortie = RECO_CHECKLIST.map((cat) => ({ id: cat.id, title: cat.title, items: cat.items.map((r) => {
    const trouve = plat.find((i) => !pris.has(i.id) && r.ok(String(i.label || "").toLowerCase()));
    if (trouve) pris.add(trouve.id);
    return { id: trouve ? trouve.id : r.id, label: r.label, ...(r.base ? { base: true } : {}) };
  }) }));
  const reste = plat.filter((i) => !pris.has(i.id) && String(i.label || "").trim());
  if (reste.length) sortie.push({ id: "autres", title: "Autres cases", items: reste.map((i) => ({ id: i.id, label: i.label })) });
  return sortie;
}
/* Qui voit quoi : si la liste a des cases « indispensables », un nouveau Bâtisseur voit celles-là, plus ce qu'il choisit.
   Les comptes créés avant le changement gardent toutes leurs cases (ils peuvent en retirer). */
const CHECKLIST_NOUVEAUX_DES = "2026-12-07";
function listeAvecChoix() { return SPIRITUAL_CATEGORIES.some((c) => c.items.some((i) => i.base)); }
function compteAncien() {
  try { const t = CURRENT_USER && CURRENT_USER.metadata && CURRENT_USER.metadata.creationTime; return !t || new Date(t) < new Date(CHECKLIST_NOUVEAUX_DES + "T00:00:00Z"); } catch (e) { return true; }
}
function caseVisible(it) {
  if (!listeAvecChoix() || it.base) return true;
  const ch = DATA.settings && DATA.settings.casesChoisies;
  return Array.isArray(ch) ? ch.includes(it.id) : compteAncien();
}
function categoriesVisibles() { return SPIRITUAL_CATEGORIES.map((c) => ({ ...c, items: c.items.filter(caseVisible) })).filter((c) => c.items.length); }
const escH = (x) => String(x).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
let declOuverte = false, choixOuvert = false;
const declNom = () => (CURRENT_USER && String(CURRENT_USER.displayName || "").trim()) || "…";
const declTextes = () => { const n = declNom(); const out = []; DECLARATION.forEach((p) => p.forEach((x) => out.push(x.t.replace("{nom}", n)))); return out; };
/* Lecture à voix haute de la déclaration (voix du téléphone ; service Android dans l'application) */
const DV = { etat: "stop", i: 0, tok: 0, rate: Number(localStorage.getItem("abba_decl_rate")) || 1 };
function declBarHtml() {
  const lib = DV.etat === "play" ? "⏸ Pause" : DV.etat === "pause" ? "▶ Reprendre" : "▶ Écouter";
  return `<button type="button" class="decl-btn decl-play" data-dl="${DV.etat === "play" ? "pause" : "play"}">${lib}</button>${DV.etat !== "stop" ? '<button type="button" class="decl-btn" data-dl="stop" aria-label="Arrêter">⏹</button>' : ""}<select class="decl-rate" data-dl="vitesse" aria-label="Vitesse">${[[0.8, "Lent"], [1, "Normal"], [1.25, "Rapide"]].map(([v, l]) => `<option value="${v}"${DV.rate === v ? " selected" : ""}>${l}</option>`).join("")}</select>`;
}
function declUi() { document.querySelectorAll(".decl-lecteur").forEach((el) => { el.innerHTML = declBarHtml(); }); }
function declMarquer(i) { document.querySelectorAll(".decl-s").forEach((el) => el.classList.toggle("lu", i !== null && Number(el.dataset.i) === i)); }
function declStop() {
  DV.tok++; DV.etat = "stop"; DV.i = 0;
  try { if (estNatif()) pauseNatif().catch(() => {}); else if ("speechSynthesis" in window) window.speechSynthesis.cancel(); } catch (e) { /* ignoré */ }
  declUi(); declMarquer(null);
}
function declPause() {
  if (DV.etat !== "play") return;
  DV.tok++; DV.etat = "pause";
  try { if (estNatif()) pauseNatif().catch(() => {}); else window.speechSynthesis.cancel(); } catch (e) { /* ignoré */ }
  declUi();
}
async function declLire(depuis) {
  const textes = declTextes();
  window.dispatchEvent(new Event("abba:voix-bible"));   // les autres lectures à voix haute s'arrêtent
  DV.tok++; const moi = DV.tok;
  DV.etat = "play"; DV.i = depuis; declUi(); declMarquer(depuis);
  if (estNatif()) {
    try {
      await lireNatif({ textes, depuis, vitesse: DV.rate, titre: "Déclaration d'identité en Christ", details: "ABBA Life",
        onIndex: (i) => { if (moi === DV.tok) { DV.i = i; declMarquer(i); } }, onFin: () => { if (moi === DV.tok) declStop(); }, onErreur: () => { if (moi === DV.tok) declStop(); } });
    } catch (e) { if (moi === DV.tok) declStop(); }
    return;
  }
  if (!("speechSynthesis" in window)) { alert("La lecture à voix haute n'est pas disponible sur cet appareil."); declStop(); return; }
  window.speechSynthesis.cancel();
  textes.forEach((t, i) => {
    if (i < depuis) return;
    const u = new SpeechSynthesisUtterance(t);
    u.lang = "fr-FR"; u.rate = DV.rate;
    u.onstart = () => { if (moi === DV.tok) { DV.i = i; declMarquer(i); } };
    u.onend = () => { if (i === textes.length - 1 && moi === DV.tok) declStop(); };
    u.onerror = (e) => { if (moi === DV.tok && e.error !== "interrupted" && e.error !== "canceled") declStop(); };
    window.speechSynthesis.speak(u);
  });
}
window.addEventListener("abba:voix-bible", () => { if (DV.etat === "play") declStop(); });
window.addEventListener("pagehide", () => { if (DV.etat === "play" && !estNatif()) declStop(); });
function declarationHtml() {
  const nom = declNom();
  let k = 0;
  const corps = DECLARATION.map((p, i) => `<p>${p.map((x, j) => {
    const idx = k++;
    return `<span class="decl-s" data-i="${idx}">${escH(x.t.replace("{nom}", nom))}</span>${x.refs && x.refs.length ? ` <button type="button" class="decl-pj" data-pj="${i}.${j}" aria-label="Voir les versets">📎</button>` : ""}`;
  }).join(" ")}</p>`).join("");
  return `<details class="decl-acc"${declOuverte ? " open" : ""}><summary>📖 Lire ma déclaration</summary><div class="decl-lecteur">${declBarHtml()}</div><p class="small decl-aide">Touche 📎 pour voir les versets d'une phrase. La lecture à voix haute lit seulement le texte.</p><div class="decl-texte">${corps}</div></details>`;
}
/* Le texte de la déclaration ne se copie pas : pas de sélection, pas de menu de copie, pas de glisser-déposer */
function declBrancher(det) {
  det.addEventListener("toggle", () => { declOuverte = det.open; });
  ["copy", "cut", "contextmenu", "dragstart", "selectstart"].forEach((ev) => det.addEventListener(ev, (e) => { if (e.target.closest && e.target.closest(".decl-texte")) e.preventDefault(); }));
  det.addEventListener("click", (e) => {
    const pj = e.target.closest("[data-pj]");
    if (pj) {
      const [i, j] = pj.dataset.pj.split(".").map(Number), x = (DECLARATION[i] || [])[j];
      if (x && window.AbbaVersets) window.AbbaVersets.ouvrir({ refs: x.refs, texte: x.t.replace("{nom}", declNom()) });
      return;
    }
    const b = e.target.closest("button[data-dl]"); if (!b) return;
    const a = b.dataset.dl;
    if (a === "play") declLire(DV.etat === "pause" ? DV.i : 0); else if (a === "pause") declPause(); else if (a === "stop") declStop();
  });
  det.addEventListener("change", (e) => {
    const sel = e.target.closest("select[data-dl='vitesse']"); if (!sel) return;
    DV.rate = Number(sel.value) || 1; try { localStorage.setItem("abba_decl_rate", String(DV.rate)); } catch (x) { /* ignoré */ }
    if (DV.etat === "play") { const depuis = DV.i; declLire(depuis); }
  });
}
function renderChoixCases() {
  const bt = document.getElementById("chooseCasesBtn"), box = document.getElementById("casesChooser");
  if (!bt || !box) return;
  bt.hidden = !listeAvecChoix();
  box.hidden = bt.hidden || !choixOuvert;
  if (box.hidden) return;
  let h = '<p class="settings-hint">Les cases « indispensables » restent toujours. Ajoute celles qui t\'aident, retire les autres.</p>';
  SPIRITUAL_CATEGORIES.forEach((c) => {
    h += `<p class="eyebrow">${escH(c.title)}</p>`;
    c.items.forEach((i) => {
      h += `<label class="check-item"><input type="checkbox" data-choix="${escH(i.id)}" ${i.base ? "checked disabled" : caseVisible(i) ? "checked" : ""}><span>${escH(i.label)}${i.base ? ' <small>(indispensable)</small>' : ""}</span></label>`;
    });
  });
  box.innerHTML = h;
  box.querySelectorAll("input[data-choix]:not([disabled])").forEach((inp) => inp.addEventListener("change", () => {
    const choisies = [];
    SPIRITUAL_CATEGORIES.forEach((c) => c.items.forEach((i) => { if (!i.base) { const el = box.querySelector(`input[data-choix="${i.id}"]`); if (el && el.checked) choisies.push(i.id); } }));
    DATA.settings.casesChoisies = choisies; saveSettingsData(); renderSpiritualPanel(); renderDashboard();
  }));
}
function computeTotalItems() {
  return SPIRITUAL_CATEGORIES.reduce((n, c) => n + c.items.length, 0);
}
function deepClone(x) { return JSON.parse(JSON.stringify(x)); }

const EXPENSE_CATEGORIES = [
  "Dîme", "Offrandes / Missions",
  "Logement", "Nourriture", "Transport", "Communication", "Santé",
  "Habits, hygiène et beauté",
  "Éducation des enfants", "Formation et livres", "Soins aux parents", "Famille et proches",
  "Aide aux pauvres / Générosité",
  "Épargne", "Loisirs / Personnel", "Cérémonies et événements", "Impôts, frais et cotisations", "Autre dépense",
  "Remboursement de dette", "Prêt accordé",
];
const INCOME_CATEGORIES = ["Salaire", "Commerce", "Don reçu", "Autre revenu", "Emprunt reçu", "Remboursement reçu"];
// Argent qui n'est pas un revenu : compte dans le solde, jamais dans la base de la dîme, de l'épargne et de la générosité
const NON_REVENU = ["Emprunt reçu", "Remboursement reçu", "Retrait d'épargne", "Reprise de mon apport", "Vente de matériel", "Paie en marchandise"];   // en marchandise : aucun argent, seule la dîme la compte
const INCOME_CATEGORIES_DICTEE = [...INCOME_CATEGORIES, "Retrait d'épargne"];   // seule la dictée gère le lien avec un projet d'épargne

const GENEROSITY_CATS = ["Offrandes / Missions", "Aide aux pauvres / Générosité"];
const LIVING_EXCLUDE = ["Dîme", "Épargne", ...GENEROSITY_CATS, "Prêt accordé", "Apport à mon activité", "Marchandise pour la maison"];
const CAT_OFFRANDES = "Offrandes / Missions";
// Quand les offrandes ont leur propre part, elles ne comptent plus dans la générosité (pas de double compte)
const categoriesGenerosite = () => (DATA.settings.offerings > 0 ? GENEROSITY_CATS.filter((c) => c !== CAT_OFFRANDES) : GENEROSITY_CATS);
// Partage du cours (module 11) : proposé d'office aux nouveaux comptes ; les anciens gardent le leur
const PARTAGE_COURS = { tithe: 10, offerings: 5, savings: 10, generosity: 5, living: 70 };
const DATE_PARTAGE_COURS = Date.parse("2026-12-31T13:00:00Z");
function completerReglages(enregistres, creationCompte) {
  const base = defaultData().settings;
  // des réglages déjà enregistrés sans part « offrandes » : on ne change rien à leur répartition
  if (enregistres && enregistres.tithe !== undefined) return { ...base, ...enregistres, offerings: enregistres.offerings || 0 };
  const ancien = Date.parse(creationCompte || "") < DATE_PARTAGE_COURS;
  return { ...base, ...(ancien ? { offerings: 0, savings: 20, living: 65 } : {}), ...(enregistres || {}) };
}

const EN_ = !!(window.I18N && window.I18N.lang === "en");
const MONTHS_FR = EN_ ? ["January","February","March","April","May","June","July","August","September","October","November","December"] : ["janvier","février","mars","avril","mai","juin","juillet","août","septembre","octobre","novembre","décembre"];
const DAYS_FR = EN_ ? ["Sun","Mon","Tue","Wed","Thu","Fri","Sat"] : ["dim","lun","mar","mer","jeu","ven","sam"];

/* ---------- Données ---------- */
function defaultData() {
  return {
    settings: { currency: "FCFA", tithe: 10, offerings: 5, savings: 10, generosity: 5, living: 70, postes: [] },
    spiritual: {},
    transactions: [],
    agenda: [],
    dettes: [],
    journal: {},
  };
}
let DATA = defaultData();
let CURRENT_USER = null;
let CURRENT_PROFILE = {};
let IS_ADMIN = false;
let ADMIN_LIST = [];
let unsubSettings = null;
let unsubAgenda = null;
let unsubDettes = null;
let unsubBudget = null;
let unsubStock = null;
let SETTINGS_RECUES = false;
let unsubModulesConfig = null;
let unsubParcours = null;
let MODULES_CONFIG = [];
let MODULES_TERMINES = [];
let unsubCurrentMonth = null;
let unsubChecklist = null;
let unsubAdmins = null;

// Chaque mois (AAAA-MM) de spirituel/bilans/finance vit dans son propre petit document
// côté serveur — ça évite qu'un seul fichier grossisse indéfiniment au fil des années.
let MONTHS_CACHE = {};   // { "2026-08": { spiritual:{}, journal:{}, transactions:[] } }
let LOADED_MONTHS = new Set();
let CURRENT_MONTH_KEY = null; // le mois en cours, toujours synchronisé en direct

function monthKeyOf(dateStr) { return (dateStr || "").slice(0, 7); }
function emptyMonthBucket() { return { spiritual: {}, journal: {}, transactions: [], reserves: {} }; }
function rebuildCombinedData() {
  DATA.spiritual = {};
  DATA.journal = {};
  DATA.transactions = [];
  Object.values(MONTHS_CACHE).forEach((m) => {
    Object.assign(DATA.spiritual, m.spiritual || {});
    Object.assign(DATA.journal, m.journal || {});
    DATA.transactions.push(...(m.transactions || []));
  });
  saveLocalCache(); // copie hors-ligne complète, pratique mais jamais utilisée pour les écritures cloud
}

// Charge un mois précis une seule fois (lecture ponctuelle) — utilisé quand on navigue
// vers un mois passé (Historique, navigation Finance/Spirituel).
async function ensureMonthLoaded(monthKey) {
  if (LOADED_MONTHS.has(monthKey) || !CURRENT_USER) return;
  LOADED_MONTHS.add(monthKey);
  try {
    const data = await window.AbbaSync.getMonthOnce(CURRENT_USER.uid, monthKey);
    MONTHS_CACHE[monthKey] = data
      ? { spiritual: data.spiritual || {}, journal: data.journal || {}, transactions: data.transactions || [], reserves: data.reserves || {} }
      : emptyMonthBucket();
    rebuildCombinedData();
  } catch (err) {
    console.error("Chargement du mois", monthKey, err);
  }
}
// Charge plusieurs mois d'un coup (utilisé par l'Historique) puis rafraîchit l'affichage une seule fois
async function ensureMonthsLoaded(monthKeys, thenRender) {
  await Promise.all(monthKeys.map(ensureMonthLoaded));
  if (thenRender) thenRender();
}

function saveMonthData(monthKey) {
  if (!MONTHS_CACHE[monthKey]) MONTHS_CACHE[monthKey] = emptyMonthBucket();
  rebuildCombinedData();
  if (CURRENT_USER) {
    window.AbbaSync.saveMonth(CURRENT_USER.uid, monthKey, MONTHS_CACHE[monthKey])
      .catch(err => console.error("Sauvegarde du mois", monthKey, err));
  }
}
function saveSettingsData() {
  saveLocalCache();
  if (CURRENT_USER) {
    window.AbbaSync.saveSettings(CURRENT_USER.uid, DATA.settings)
      .catch(err => console.error("Sauvegarde des réglages :", err));
  }
}
function saveAgendaData() {
  saveLocalCache();
  planifierRappels(false);
  if (CURRENT_USER) {
    window.AbbaSync.saveAgenda(CURRENT_USER.uid, DATA.agenda)
      .catch(err => console.error("Sauvegarde de l'agenda :", err));
  }
}

function loadLocalCache() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    return JSON.parse(raw);
  } catch (e) {
    console.error("Lecture du cache local impossible.", e);
    return null;
  }
}
function saveLocalCache() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(DATA));
}

/* ---------- Utilitaires date ---------- */
function todayStr() { return fmtDate(new Date()); }
function fmtDate(d) {
  const y = d.getFullYear(), m = String(d.getMonth() + 1).padStart(2, "0"), day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}
function parseDate(s) { const [y,m,d] = s.split("-").map(Number); return new Date(y, m-1, d); }
function addDays(dateStr, n) { const d = parseDate(dateStr); d.setDate(d.getDate() + n); return fmtDate(d); }
function fmtLong(dateStr) {
  const d = parseDate(dateStr);
  return `${d.getDate()} ${MONTHS_FR[d.getMonth()]} ${d.getFullYear()}`;
}
function fmtNum(n) {
  return Math.round(n).toLocaleString(EN_ ? "en-US" : "fr-FR");
}

/* ---------- État de navigation ---------- */
let spiritViewDate = todayStr();
let financeViewMonth = new Date().getMonth();
let financeViewYear = new Date().getFullYear();

/* ============================================================
   INITIALISATION
   ============================================================ */
// Partout où l'on saisit une date, une heure ou un mois : un toucher n'importe où dans le champ ouvre le calendrier (et pas seulement l'icône)
document.addEventListener("click", (e) => {
  const i = e.target;
  if (i && i.tagName === "INPUT" && ["date", "month", "time"].includes(i.type) && !i.readOnly && !i.disabled && typeof i.showPicker === "function") {
    try { i.showPicker(); } catch (err) { /* déjà ouvert, ou refusé par le navigateur : le champ reste utilisable */ }
  }
}, true);

document.addEventListener("DOMContentLoaded", () => {
  initEffacer({ en: EN_, budget: budgetActuel, appliquer: appliquerEffacement, copie: window.Capacitor?.isNativePlatform?.() ? null : () => exportData({ target: document.getElementById("exportData") }) });
  initBudget({
    en: EN_, data: () => DATA, uid: () => (CURRENT_USER ? CURRENT_USER.uid : null),
    fmtNum, todayStr, monthNames: MONTHS_FR, expenseCats: EXPENSE_CATEGORIES, livingExclude: LIVING_EXCLUDE, nonRevenu: NON_REVENU, get generosityCats() { return categoriesGenerosite(); },
    ensureMonthsLoaded: (keys) => ensureMonthsLoaded(keys), ajouterMouvement, goToTab, rembourserDette: (d, m, compte, date) => mouvementDette(d, m, compte, date), supprimerMouvement: (id) => deleteTx(id), effacerMouvements: (ids) => effacerMouvements(ids), ouvrirMouvement: () => openTxModal(),
    rerender: () => { renderFinancePanel(); renderDashboard(); },
    chargeFixe: (id, c) => {   // prime d'assurance mensuelle : créée, mise à jour ou retirée des charges fixes
      const postes = DATA.settings.postes || [], ancien = postes.find((p) => p.id === id), d = new Date();
      DATA.settings.postes = postes.filter((p) => p.id !== id);
      if (c) DATA.settings.postes.push({ paiement: "mois", categorie: "Impôts, frais et cotisations", debut: moisKey(d.getFullYear(), d.getMonth()), ...ancien, id, type: "fixe", nom: c.nom, valeur: c.valeur, ...(c.jour ? { jour: c.jour } : {}) });
      saveSettingsData(); renderPostesSettingsList();
    },
    viewKey: () => `${financeViewYear}-${String(financeViewMonth + 1).padStart(2, "0")}`,
    detteOuverte, sensDe, pret: () => SETTINGS_RECUES, ouvrirRetrait: (id) => ouvrirRetraitEpargne(id), ouvrirAjout: (id) => ouvrirAjoutEpargne(id),
  });
  setupTheme();
  renderTopbarDate();
  setupTabs();
  setupGotoLinks();
  setupSpiritDateNav();
  setupFinanceMonthNav();
  setupTxModal();
  setupSettings();
  setupPostesSettings();
  setupDettes();
  setupAuthScreen();
  setupChecklistEditor();
  setupAgenda();

  if ("serviceWorker" in navigator) {
    navigator.serviceWorker.register("sw.js", { updateViaCache: "none" }).then((reg) => {
      // Vérifie activement s'il y a une nouvelle version à chaque ouverture de l'app
      reg.update().catch(() => {});
    }).catch(() => {});
  }

  // Démarre l'écoute de l'état de connexion (voir sync.js)
  window.AbbaSync.watchAuth(onAuthChanged);
});

/* ============================================================
   AUTHENTIFICATION
   ============================================================ */
function setupAuthScreen() {
  document.getElementById("authTabLogin").addEventListener("click", () => switchAuthTab("login"));
  document.getElementById("authTabSignup").addEventListener("click", () => switchAuthTab("signup"));

  document.getElementById("loginForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    const email = document.getElementById("loginEmail").value;
    const password = document.getElementById("loginPassword").value;
    const errEl = document.getElementById("loginError");
    errEl.textContent = "";
    try {
      await window.AbbaSync.logIn(email, password);
    } catch (err) {
      errEl.textContent = traduireErreurAuth(err);
    }
  });

  document.getElementById("signupForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    const prenom = document.getElementById("signupPrenom").value.trim();
    const nomFamille = document.getElementById("signupNomFamille").value.trim();
    const telephone = document.getElementById("signupTelephone").value.trim();
    const nom = `${prenom} ${nomFamille}`.trim();
    const email = document.getElementById("signupEmail").value;
    const password = document.getElementById("signupPassword").value;
    const errEl = document.getElementById("signupError");
    errEl.textContent = "";
    try {
      await window.AbbaSync.signUp(nom, telephone, email, password);
    } catch (err) {
      errEl.textContent = traduireErreurAuth(err);
    }
  });

  document.getElementById("logoutBtn").addEventListener("click", async () => {
    await window.AbbaSync.logOut();
  });
}
function switchAuthTab(which) {
  document.getElementById("authTabLogin").classList.toggle("active", which === "login");
  document.getElementById("authTabSignup").classList.toggle("active", which === "signup");
  document.getElementById("loginForm").style.display = which === "login" ? "flex" : "none";
  document.getElementById("signupForm").style.display = which === "signup" ? "flex" : "none";
}
function traduireErreurAuth(err) {
  const code = err && err.code ? err.code : "";
  if (code.includes("email-already-in-use")) return "Cet e-mail a déjà un compte. Essaie « Se connecter ».";
  if (code.includes("invalid-credential") || code.includes("wrong-password") || code.includes("user-not-found")) return "E-mail ou mot de passe incorrect.";
  if (code.includes("weak-password")) return "Mot de passe trop court (8 caractères minimum).";
  if (code.includes("invalid-email")) return "Adresse e-mail invalide.";
  if (code.includes("network-request-failed")) return "Pas de connexion internet. Réessaie plus tard.";
  return "Une erreur est survenue. Réessaie.";
}

/* Connexion unique : sans compte connecté, on envoie vers l'accueil ABBA Bâtisseur (retour automatique ensuite).
   Garde-fou : une seule redirection par minute ; si on revient sans être connecté, l'écran de connexion local s'affiche. */
function allerALAccueil(extra) {
  try {
    const t = Number(sessionStorage.getItem("abba_redir") || 0);
    if (t && Date.now() - t < 60000) return false;
    sessionStorage.setItem("abba_redir", String(Date.now()));
  } catch (e) { return false; }
  const retour = location.pathname + location.search;
  location.replace("/abba-batisseur/?" + (extra || ("retour=" + encodeURIComponent(retour))));
  return true;
}
function accueilConnecte() { try { sessionStorage.removeItem("abba_redir"); } catch (e) {} }

/* ---------- Rappel hebdomadaire : s'inscrire au Parcours Bâtisseur ----------
   Une fenêtre au plus une fois par semaine, à l'entrée dans l'application.
   Elle ne revient plus dès que la personne a demandé l'accès au Parcours (demande, accès validé ou refusé). */
const PARCOURS_RAPPEL_JOURS = 7;
async function rappelParcoursHebdo(user) {
  try {
    if (!user || IS_ADMIN || document.getElementById("parcoursRappel")) return;
    const cle = "abba_rappel_parcours_" + user.uid;
    const dernier = Number(localStorage.getItem(cle) || 0);
    if (dernier === -1) return;                                   // déjà inscrite : plus jamais
    if (dernier && Date.now() - dernier < PARCOURS_RAPPEL_JOURS * 864e5) return;
    let deja;
    try { deja = await window.AbbaSync.aDemandeParcours(user.uid); } catch (e) { return; }   // hors ligne : on ne dit rien
    if (deja) { localStorage.setItem(cle, "-1"); return; }
    if (!CURRENT_USER || CURRENT_USER.uid !== user.uid) return;
    localStorage.setItem(cle, String(Date.now()));
    const o = document.createElement("div"); o.id = "parcoursRappel"; o.className = "modal-overlay open";
    o.innerHTML = `<div class="modal" role="dialog" aria-modal="true">
      <div class="modal-head"><h2>${EN_ ? "Join the Builder Journey" : "Rejoins le Parcours Bâtisseur"}</h2><button type="button" class="modal-close" id="pr-x" aria-label="${EN_ ? "Close" : "Fermer"}">×</button></div>
      <p>${EN_ ? "A 12-month journey with ABBA: 6 months of training, then 6 months of putting it into action, with a coordinator beside you. Request your access, it only takes a minute." : "Un parcours de 12 mois avec ABBA : 6 mois de formation, puis 6 mois de mise en action, avec un coordinateur à tes côtés. Demande ton accès, cela ne prend qu'une minute."}</p>
      <div style="display:flex;gap:10px;flex-wrap:wrap;margin-top:14px;">
        <button type="button" class="btn-primary" id="pr-go">${EN_ ? "I want to join" : "Je m'inscris"}</button>
        <button type="button" class="btn-secondary" id="pr-later">${EN_ ? "Later" : "Plus tard"}</button>
      </div></div>`;
    document.body.appendChild(o);
    const fermer = () => o.remove();
    document.getElementById("pr-x").addEventListener("click", fermer);
    document.getElementById("pr-later").addEventListener("click", fermer);
    document.getElementById("pr-go").addEventListener("click", () => { location.href = "/abba-batisseur/?demande=formation"; });
  } catch (e) { console.error("rappel Parcours:", e); }
}

async function onAuthChanged(user) {
  // On coupe les anciens écouteurs à chaque changement de compte
  if (unsubSettings) { unsubSettings(); unsubSettings = null; }
  if (unsubAgenda) { unsubAgenda(); unsubAgenda = null; }
  if (unsubDettes) { unsubDettes(); unsubDettes = null; }
  if (unsubBudget) { unsubBudget(); unsubBudget = null; }
  if (unsubStock) { unsubStock(); unsubStock = null; }
  reinitStock();
  if (unsubModulesConfig) { unsubModulesConfig(); unsubModulesConfig = null; }
  if (unsubParcours) { unsubParcours(); unsubParcours = null; }
  if (unsubCurrentMonth) { unsubCurrentMonth(); unsubCurrentMonth = null; }
  if (unsubChecklist) { unsubChecklist(); unsubChecklist = null; }
  if (unsubAdmins) { unsubAdmins(); unsubAdmins = null; }

  if (!user) {
    SETTINGS_RECUES = false;
    reinitBudget();
    CURRENT_USER = null;
    IS_ADMIN = false;
    ADMIN_LIST = [];
    MONTHS_CACHE = {};
    LOADED_MONTHS = new Set();
    MODULES_CONFIG = [];
    MODULES_TERMINES = [];
    if (allerALAccueil()) return;
    document.getElementById("authScreen").style.display = "flex";
    document.getElementById("app").style.display = "none";
    return;
  }

  CURRENT_USER = user;
  accueilConnecte();
  document.getElementById("authScreen").style.display = "none";
  document.getElementById("app").style.display = "";
  document.getElementById("accountEmailHint").textContent = `Connecté(e) en tant que ${user.displayName || user.email} (${user.email})`;

  // Charge le profil (prénom) une seule fois
  try {
    CURRENT_PROFILE = await window.AbbaSync.getUserProfile(user.uid) || {};
  } catch (err) {
    console.error("Chargement du profil :", err);
    CURRENT_PROFILE = {};
  }

  // Personnaliser le cadre d'invitation avec le prénom
  const greetingEl = document.getElementById("abbaInviteGreeting");
  if (greetingEl) {
    const prenom = CURRENT_PROFILE.prenom ||
      (CURRENT_USER.displayName ? CURRENT_USER.displayName.split(" ")[0] : "");
    greetingEl.textContent = prenom
      ? `Bienvenue, ${prenom} 👋`
      : "Bienvenue dans ABBA Life 👋";
  }

  // Seul le coordinateur principal (PPV) modifie la checklist et la liste des modules
  IS_ADMIN = window.AbbaSync.isAdminEmail(user.email);
  rappelParcoursHebdo(user);
  document.querySelectorAll(".admin-only").forEach(el => { el.style.display = IS_ADMIN ? "" : "none"; });

  // Écoute en direct la checklist partagée
  unsubChecklist = window.AbbaSync.watchChecklist((categories) => {
    SPIRITUAL_CATEGORIES = (categories && categories.length) ? categories : deepClone(DEFAULT_CHECKLIST);
    TOTAL_ITEMS = computeTotalItems();
    renderSpiritualPanel();
    renderDashboard();
    renderHistorique();
    renderChecklistEditor();
  });

  // Migration transparente et unique depuis l'ancien format (un seul gros document),
  // avant de commencer à écouter les nouvelles données réparties par mois.
  try {
    await window.AbbaSync.migrateLegacyIfNeeded(user.uid);
  } catch (err) {
    console.error("Migration :", err);
  }

  // Réglages (petit document, toujours en direct)
  unsubSettings = window.AbbaSync.watchSettings(user.uid, (settings) => {
    DATA.settings = completerReglages(settings, user.metadata && user.metadata.creationTime);
    SETTINGS_RECUES = true;
    saveLocalCache();
    renderDashboard();
    renderFinancePanel();
    setupSettingsValues();
  });

  // Agenda (petit document, toujours en direct)
  unsubAgenda = window.AbbaSync.watchAgenda(user.uid, (tasks) => {
    DATA.agenda = tasks || [];
    saveLocalCache();
    planifierRappels(false);
    renderAgendaPanel();
    renderDashboard();
  });

  // Dettes (petit document, toujours en direct)
  unsubDettes = window.AbbaSync.watchDettes(user.uid, (list) => {
    DATA.dettes = list || [];
    saveLocalCache();
    renderFinancePanel();
  });

  // Budget (petit document, toujours en direct)
  chargerStockLocal(user.uid);
  unsubStock = window.AbbaSync.watchStock(user.uid, (d) => setStock(d, user.uid));
  chargerCacheLocal(user.uid);
  unsubBudget = window.AbbaSync.watchBudget(user.uid, (d) => setBudget(d, user.uid));

  // Liste partagée des modules (comme la checklist)
  unsubModulesConfig = window.AbbaSync.watchModulesConfig((list) => {
    MODULES_CONFIG = (list && list.length) ? list : deepClone(DEFAULT_MODULES);
    renderModulesList();
    renderModulesEditor();
  });

  // Ma progression personnelle dans les modules
  unsubParcours = window.AbbaSync.watchParcours(user.uid, (modulesTermines) => {
    MODULES_TERMINES = modulesTermines || [];
    renderModulesList();
  });

  // Mois en cours (spirituel + bilans + finance) — toujours en direct, c'est le plus consulté
  const currentMonthKey = todayStr().slice(0, 7);
  CURRENT_MONTH_KEY = currentMonthKey;
  LOADED_MONTHS.add(currentMonthKey);
  unsubCurrentMonth = window.AbbaSync.watchMonth(user.uid, currentMonthKey, (data) => {
    MONTHS_CACHE[currentMonthKey] = data
      ? { spiritual: data.spiritual || {}, journal: data.journal || {}, transactions: data.transactions || [], reserves: data.reserves || {} }
      : (MONTHS_CACHE[currentMonthKey] || emptyMonthBucket());
    rebuildCombinedData();
    renderSpiritualPanel();
    renderFinancePanel();
    renderHistorique();
    renderDashboard();
    renderAgendaPanel();
  });

  // Charge aussi le mois précédent (utile pour la semaine à cheval sur deux mois, sans surcoût notable)
  ensureMonthLoaded(addDays(currentMonthKey + "-01", -1).slice(0, 7)).then(() => {
    rebuildCombinedData();
    renderDashboard();
    renderHistorique();
  });
}

/* ============================================================
   MODE CLAIR / SOMBRE
   ============================================================ */
function setupTheme() {
  const saved = localStorage.getItem("abbalife_theme");
  const preferred = saved || (window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light");
  applyTheme(preferred);
  document.getElementById("themeToggle").addEventListener("click", () => {
    const current = document.documentElement.getAttribute("data-theme") === "dark" ? "dark" : "light";
    applyTheme(current === "dark" ? "light" : "dark");
  });
}
function applyTheme(theme) {
  if (theme === "dark") document.documentElement.setAttribute("data-theme", "dark");
  else document.documentElement.removeAttribute("data-theme");
  localStorage.setItem("abbalife_theme", theme);
}

function renderTopbarDate() {
  const el = document.getElementById("topbarDate");
  const d = new Date();
  let fr = true; try { fr = localStorage.getItem("abba_lang") !== "en"; } catch (e) {}
  try { el.textContent = d.toLocaleDateString(fr ? "fr-FR" : "en-GB", { weekday: "short", day: "numeric", month: "short" }); }
  catch (e) { el.textContent = `${DAYS_FR[d.getDay()]} ${d.getDate()} ${MONTHS_FR[d.getMonth()]}`; }
}

/* ============================================================
   NAVIGATION (onglets)
   ============================================================ */
function setupTabs() {
  const tabs = document.querySelectorAll(".tab, .bnav-btn");
  tabs.forEach(btn => btn.addEventListener("click", () => goToTab(btn.dataset.tab)));
}
function goToTab(name) {
  document.querySelectorAll(".panel").forEach(p => p.classList.remove("active"));
  document.getElementById(`panel-${name}`).classList.add("active");
  document.querySelectorAll(".tab, .bnav-btn").forEach(b => {
    b.classList.toggle("active", b.dataset.tab === name);
  });
  if (name === "finance") fermerAccordeons();   // à l'entrée dans Finance, tout est fermé : la personne choisit
  if (name === "historique") renderHistorique();
  if (name === "accueil") renderDashboard();
  if (name === "agenda") renderAgendaPanel();
  if (name === "bible") window.dispatchEvent(new Event("abba:bible-ouvert"));
  window.scrollTo({ top: 0, behavior: "instant" in window ? "instant" : "auto" });
}
function setupGotoLinks() {
  document.querySelectorAll("[data-goto]").forEach(btn => {
    btn.addEventListener("click", () => goToTab(btn.dataset.goto));
  });
}

/* ============================================================
   MODULE SPIRITUEL
   ============================================================ */
function setupSpiritDateNav() {
  document.getElementById("spiritPrevDay").addEventListener("click", () => {
    spiritViewDate = addDays(spiritViewDate, -1);
    ensureMonthLoaded(monthKeyOf(spiritViewDate)).then(renderSpiritualPanel);
    renderSpiritualPanel();
  });
  document.getElementById("spiritNextDay").addEventListener("click", () => {
    if (spiritViewDate >= todayStr()) return;
    spiritViewDate = addDays(spiritViewDate, 1);
    ensureMonthLoaded(monthKeyOf(spiritViewDate)).then(renderSpiritualPanel);
    renderSpiritualPanel();
  });
}

function renderSpiritualPanel() {
  document.getElementById("spiritCurrentDate").textContent =
    spiritViewDate === todayStr() ? `Aujourd'hui — ${fmtLong(spiritViewDate)}` : fmtLong(spiritViewDate);

  const wrap = document.getElementById("spiritualCategories");
  wrap.innerHTML = "";
  const dayData = DATA.spiritual[spiritViewDate] || {};

  categoriesVisibles().forEach(cat => {
    const done = cat.items.filter(it => dayData[it.id]).length;
    const catEl = document.createElement("div");
    catEl.className = "category";
    catEl.innerHTML = `
      <div class="category-head">
        <span class="category-title">${cat.title}</span>
        <span class="category-frac">${done}/${cat.items.length}</span>
      </div>
    `;
    if (cat.items.some(it => /d[ée]claration/i.test(it.label))) {
      const tmp = document.createElement("div"); tmp.innerHTML = declarationHtml();
      const det = tmp.firstElementChild; declBrancher(det);
      catEl.appendChild(det);
    }
    cat.items.forEach(item => {
      const checked = !!dayData[item.id];
      const row = document.createElement("label");
      row.className = "check-item";
      row.innerHTML = `<input type="checkbox" ${checked ? "checked" : ""} data-item="${item.id}"><span class="${checked ? "done" : ""}">${item.label}</span>`;
      row.querySelector("input").addEventListener("change", (e) => {
        toggleSpiritItem(spiritViewDate, item.id, e.target.checked);
        renderSpiritualPanel();
        renderDashboard();
      });
      catEl.appendChild(row);
    });
    wrap.appendChild(catEl);
  });
  renderChoixCases();
  if (DV.etat === "play") declMarquer(DV.i);
}

// Quand un jour du calendrier de lecture est coché, « Lecture biblique du jour » se coche aussi pour aujourd'hui
window.addEventListener("abba-lecture-faite", () => {
  try {
    const existe = SPIRITUAL_CATEGORIES.some(c => c.items.some(i => i.id === "e1"));
    if (!existe) return;
    const d = todayStr(), mk = monthKeyOf(d);
    ensureMonthLoaded(mk).then(() => {
      if (DATA.spiritual[d] && DATA.spiritual[d].e1) return;
      toggleSpiritItem(d, "e1", true);
      renderSpiritualPanel(); renderDashboard();
    });
  } catch (e) { /* sans gravité */ }
});

function toggleSpiritItem(dateStr, itemId, value) {
  const mk = monthKeyOf(dateStr);
  if (!MONTHS_CACHE[mk]) MONTHS_CACHE[mk] = emptyMonthBucket();
  if (!MONTHS_CACHE[mk].spiritual[dateStr]) MONTHS_CACHE[mk].spiritual[dateStr] = {};
  MONTHS_CACHE[mk].spiritual[dateStr][itemId] = value;
  saveMonthData(mk);
}

function dayPercent(dateStr) {
  const dayData = DATA.spiritual[dateStr];
  if (!dayData) return 0;
  const ids = []; categoriesVisibles().forEach((c) => c.items.forEach((i) => ids.push(i.id)));
  const done = ids.filter((id) => dayData[id]).length;
  return ids.length > 0 ? Math.round((done / ids.length) * 100) : 0;
}

/* ============================================================
   ÉDITEUR DE CHECKLIST (coordinateurs uniquement)
   ============================================================ */
let EDIT_CHECKLIST = [];
function setupChecklistEditor() {
  document.getElementById("addChecklistCategory").addEventListener("click", () => {
    EDIT_CHECKLIST.push({ id: "cat_" + Date.now(), title: "Nouvelle catégorie", items: [] });
    renderChecklistEditorDom();
  });
  document.getElementById("applyRecoBtn").addEventListener("click", () => {
    if (!confirm("Remplacer l'éditeur par la liste recommandée (11-12 cases indispensables, le reste au choix) ? Rien n'est enregistré tant que tu n'appuies pas sur « Enregistrer la checklist ». Les identifiants sont conservés : l'historique de chacun reste intact.")) return;
    EDIT_CHECKLIST = recommander(EDIT_CHECKLIST);
    renderChecklistEditorDom();
  });
  document.getElementById("chooseCasesBtn").addEventListener("click", () => { choixOuvert = !choixOuvert; renderChoixCases(); });
  document.getElementById("saveChecklistBtn").addEventListener("click", async () => {
    // Nettoie les catégories/éléments vides
    const clean = EDIT_CHECKLIST
      .map(c => ({ ...c, title: c.title.trim(), items: c.items.filter(it => it.label.trim() !== "") }))
      .filter(c => c.title !== "" && c.items.length > 0);
    if (clean.length === 0) { alert("Ajoute au moins une catégorie avec un élément."); return; }
    const btn = document.getElementById("saveChecklistBtn");
    const original = btn.textContent;
    try {
      await window.AbbaSync.saveChecklist(clean);
      btn.textContent = "Enregistré ✓";
      setTimeout(() => btn.textContent = original, 1400);
    } catch (err) {
      alert("Impossible d'enregistrer la checklist. Vérifie ta connexion.");
      console.error(err);
    }
  });
}
function renderChecklistEditor() {
  if (!IS_ADMIN) return;
  EDIT_CHECKLIST = deepClone(SPIRITUAL_CATEGORIES);
  renderChecklistEditorDom();
}
function renderChecklistEditorDom() {
  const wrap = document.getElementById("checklistEditor");
  wrap.innerHTML = "";
  EDIT_CHECKLIST.forEach((cat, ci) => {
    const catEl = document.createElement("div");
    catEl.className = "editor-category";
    catEl.innerHTML = `
      <div class="editor-cat-head">
        <input type="text" class="text-input editor-cat-title" value="${escapeAttr(cat.title)}">
        <button type="button" class="btn-danger editor-del-cat" title="Supprimer la catégorie">🗑</button>
      </div>
      <div class="editor-items"></div>
      <button type="button" class="link-btn editor-add-item">+ Ajouter un élément</button>
    `;
    const itemsWrap = catEl.querySelector(".editor-items");
    cat.items.forEach((item, ii) => {
      const row = document.createElement("div");
      row.className = "editor-item-row";
      row.innerHTML = `
        <input type="text" class="text-input editor-item-label" value="${escapeAttr(item.label)}">
        <label class="editor-base" title="Indispensable : affichée d'emblée à tous"><input type="checkbox" class="editor-item-base" ${item.base ? "checked" : ""}> ★</label>
        <button type="button" class="editor-del-item" title="Supprimer">🗑</button>
      `;
      row.querySelector(".editor-item-label").addEventListener("input", (e) => {
        EDIT_CHECKLIST[ci].items[ii].label = e.target.value;
      });
      row.querySelector(".editor-item-base").addEventListener("change", (e) => {
        if (e.target.checked) EDIT_CHECKLIST[ci].items[ii].base = true; else delete EDIT_CHECKLIST[ci].items[ii].base;
      });
      row.querySelector(".editor-del-item").addEventListener("click", () => {
        if (!confirm(`Supprimer "${item.label}" ?`)) return;
        EDIT_CHECKLIST[ci].items.splice(ii, 1);
        renderChecklistEditorDom();
      });
      itemsWrap.appendChild(row);
    });
    catEl.querySelector(".editor-cat-title").addEventListener("input", (e) => {
      EDIT_CHECKLIST[ci].title = e.target.value;
    });
    catEl.querySelector(".editor-del-cat").addEventListener("click", () => {
      if (!confirm(`Supprimer la catégorie "${cat.title}" et tous ses éléments ?`)) return;
      EDIT_CHECKLIST.splice(ci, 1);
      renderChecklistEditorDom();
    });
    catEl.querySelector(".editor-add-item").addEventListener("click", () => {
      EDIT_CHECKLIST[ci].items.push({ id: "it_" + Date.now(), label: "" });
      renderChecklistEditorDom();
    });
    wrap.appendChild(catEl);
  });
}
function escapeAttr(s) {
  return String(s).replace(/&/g,"&amp;").replace(/"/g,"&quot;").replace(/</g,"&lt;");
}

/* ============================================================
   AGENDA — bilan du jour, plan du lendemain, tâches/rendez-vous
   ============================================================ */
function setupAgenda() {
  document.getElementById("saveJournalBtn").addEventListener("click", saveJournal);

  document.getElementById("agendaAddForm").addEventListener("submit", (e) => {
    e.preventDefault();
    const title = document.getElementById("agendaTitle").value.trim();
    const date = document.getElementById("agendaDate").value;
    const time = document.getElementById("agendaTime").value;
    const recurrence = document.getElementById("agendaRecurrence").value;
    const rv = document.getElementById("agendaRappel").value;
    const rappel = time && rv !== "none" ? Number(rv) : null;
    if (!title || !date) return;
    addAgendaTask(title, date, time, "manual", recurrence, rappel);
    if (rappel !== null) planifierRappels(true);   // la demande d'autorisation des notifications se fait ici, après un geste de la personne
    document.getElementById("agendaAddForm").reset();
    majChampRappel();
    document.getElementById("agendaDate").value = todayStr();
    renderAgendaPanel();
    renderDashboard();
  });

  // Pré-remplit la date d'ajout rapide avec aujourd'hui
  const dateInput = document.getElementById("agendaDate");
  if (dateInput) dateInput.value = todayStr();

  // Rappels : le choix n'est possible qu'avec une heure
  document.getElementById("agendaTime").addEventListener("input", majChampRappel);
  document.getElementById("agendaTime").addEventListener("change", majChampRappel);
  majChampRappel();
  const natif = !!(window.Capacitor && window.Capacitor.isNativePlatform && window.Capacitor.isNativePlatform());
  document.getElementById("agendaRappelTools").style.display = natif ? "" : "none";
  document.getElementById("agendaRappelTest").addEventListener("click", async () => {
    const r = await testerRappel(EN_ ? "en" : "fr");
    afficherEtatRappels(r, true);
  });
  document.getElementById("agendaRappelAlarmes").addEventListener("click", () => { autoriserAlarmes(); });
}

/* ---------- Rappels de l'agenda (notifications sur le téléphone, application Android) ---------- */
let rappelTimer = null, rappelDemander = false;
function planifierRappels(demander) {
  rappelDemander = rappelDemander || !!demander;
  clearTimeout(rappelTimer);
  rappelTimer = setTimeout(async () => {
    const d = rappelDemander; rappelDemander = false;
    try { afficherEtatRappels(await reprogrammer(tachesRappels(), { demander: d, lang: EN_ ? "en" : "fr" }), false); }
    catch (e) { console.error("rappels:", e); }
  }, 400);
}
function majChampRappel() {
  const heure = document.getElementById("agendaTime"), sel = document.getElementById("agendaRappel"), hint = document.getElementById("agendaRappelHint");
  if (!heure || !sel || !hint) return;
  const natif = !!(window.Capacitor && window.Capacitor.isNativePlatform && window.Capacitor.isNativePlatform());
  sel.disabled = !heure.value;
  if (!heure.value) sel.value = "none";
  hint.textContent = !heure.value ? (EN_ ? "Choose a time to be able to set a reminder." : "Choisis une heure pour pouvoir demander un rappel.")
    : natif ? (EN_ ? "🔔 The reminder rings on your phone, even when the app is closed." : "🔔 Le rappel sonne sur ton téléphone, même application fermée.")
    : (EN_ ? "Reminders work in the ABBA Bâtisseur Android app." : "Les rappels fonctionnent dans l'application Android ABBA Bâtisseur.");
}
function afficherEtatRappels(r, apresTest) {
  const el = document.getElementById("agendaRappelEtat"), bt = document.getElementById("agendaRappelAlarmes");
  if (!el || !r) return;
  const M = {
    ok: apresTest ? (EN_ ? "Test sent: a notification should appear in about 10 seconds. If it does not, check that notifications are allowed for the app and that battery saving does not block it." : "Test envoyé : une notification doit apparaître dans une dizaine de secondes. Sinon, vérifie que les notifications sont autorisées pour l'application et que l'économie de batterie ne la bloque pas.") : "",
    bloque: EN_ ? "Notifications are blocked for the app: allow them in the phone settings to receive reminders." : "Les notifications sont bloquées pour l'application : autorise-les dans les réglages du téléphone pour recevoir les rappels.",
    "mise-a-jour": EN_ ? "Install the latest version of the app to receive reminders." : "Installe la dernière version de l'application pour recevoir les rappels.",
    erreur: EN_ ? "Reminders could not be scheduled. Try again." : "Les rappels n'ont pas pu être programmés. Réessaie.",
  };
  el.textContent = r.etat === "ok" && r.exact === false
    ? (EN_ ? "For reminders to ring on the minute, allow “Alarms & reminders” for the app." : "Pour que les rappels sonnent à la minute près, autorise « Alarmes et rappels » pour l'application.")
    : (M[r.etat] || "");
  if (bt) bt.style.display = r.etat === "ok" && r.exact === false ? "" : "none";
}

function addAgendaTask(title, date, time, source, recurrence, rappel) {
  const id = "ag_" + Date.now() + "_" + Math.random().toString(36).slice(2, 7);
  const rec = recurrence && recurrence !== "none" ? recurrence : null;
  DATA.agenda.push({
    id, title, date, time: time || "", done: false, source: source || "manual",
    recurrence: rec,
    ...(rec ? { serie: id } : {}),                                  // identifie la série qui se répète (une seule série de rappels)
    ...(typeof rappel === "number" ? { rappel } : {}),              // minutes avant l'heure : 0, 15, 30 ou 60
  });
  saveAgendaData();
}

function toggleAgendaTask(id, done) {
  const t = DATA.agenda.find(a => a.id === id);
  if (!t) return;
  t.done = done;
  // Si la tâche se répète et vient d'être cochée, on programme automatiquement la prochaine occurrence
  if (done && t.recurrence && !t.nextGenerated) {
    const nextDate = t.recurrence === "daily" ? addDays(t.date, 1) : addDays(t.date, 7);
    DATA.agenda.push({
      id: "ag_" + Date.now() + "_" + Math.random().toString(36).slice(2, 7),
      title: t.title, date: nextDate, time: t.time, done: false, source: t.source,
      recurrence: t.recurrence,
      serie: t.serie || t.id,
      ...(typeof t.rappel === "number" ? { rappel: t.rappel } : {}),
    });
    t.nextGenerated = true;
  }
  saveAgendaData();
}

function deleteAgendaTask(id) {
  DATA.agenda = DATA.agenda.filter(a => a.id !== id);
  saveAgendaData();
}

/* ---------- Heure écrite dans le plan du lendemain ----------
   « nourrir les volailles, 7h30 » → tâche « nourrir les volailles » à 07:30. Formes comprises : 7h, 7h30, 7 h 30, 07:30, 19h, 7h30 du soir, 7pm, 7:30 am. */
function extraireHeure(ligne) {
  const re = /(?<![\w:.,])([01]?\d|2[0-3])\s*(?:h|:)\s*([0-5]\d)?(?!\d)(?:\s*(am|pm|du matin|du soir|de l['’]apr[eè]s-midi))?|(?<![\w:.,])(1[0-2]|0?[1-9])\s*(am|pm)\b/i;
  const m = re.exec(ligne);
  if (!m) return { title: ligne, time: "" };
  let h = Number(m[1] !== undefined ? m[1] : m[4]);
  const mn = m[2] ? Number(m[2]) : 0;
  const suf = String(m[3] || m[5] || "").toLowerCase();
  if (/pm|soir|apr/.test(suf) && h < 12) h += 12;
  if (/^am$|matin/.test(suf) && h === 12) h = 0;
  const time = String(h).padStart(2, "0") + ":" + String(mn).padStart(2, "0");
  let avant = ligne.slice(0, m.index).replace(/(^|\s)(à partir de|à|a|vers|dès|de|at)\s*$/i, "$1");
  let apres = ligne.slice(m.index + m[0].length).replace(/^\s*(?:à|a|-|–|jusqu['’]à)\s*(?:[01]?\d|2[0-3])\s*(?:h|:)\s*(?:[0-5]\d)?(?!\d)/i, "");   // « de 7h à 9h » : on garde l'heure de début
  let title = (avant + " " + apres).replace(/\s+/g, " ").trim();
  title = title.replace(/^[\s,;:\-–(@]+|[\s,;:\-–(@]+$/g, "").replace(/\s+(à|a|vers|at|dès|a partir de|à partir de)$/i, "").replace(/[\s,;:\-–(@]+$/g, "").trim();
  return { title: title || ligne, time };
}
function heureEcrite(time) {   // « 07:30 » → « 7h30 » (pour que l'heure se relise et se réenregistre telle quelle)
  const [h, m] = time.split(":");
  return Number(h) + "h" + (m === "00" ? "" : m);
}

function saveJournal() {
  const bilan = document.getElementById("journalBilan").value.trim();
  const planText = document.getElementById("journalPlan").value;
  const today = todayStr();
  const tomorrow = addDays(today, 1);
  const mk = monthKeyOf(today);

  if (!MONTHS_CACHE[mk]) MONTHS_CACHE[mk] = emptyMonthBucket();
  if (!MONTHS_CACHE[mk].journal[today]) MONTHS_CACHE[mk].journal[today] = {};
  MONTHS_CACHE[mk].journal[today].bilan = bilan;
  saveMonthData(mk);

  // Retire les tâches précédemment générées par le plan du même jour, pour éviter les doublons si on ré-enregistre
  DATA.agenda = DATA.agenda.filter(a => a.planSourceDate !== today);

  const lines = planText.split("\n").map(l => l.trim()).filter(l => l !== "");
  let avecRappel = 0;
  lines.forEach(line => {
    // Une heure écrite dans la ligne (« nourrir les volailles, 7h30 ») devient l'heure de la tâche, avec un rappel 15 min avant
    const { title, time } = extraireHeure(line);
    DATA.agenda.push({
      id: "ag_" + Date.now() + "_" + Math.random().toString(36).slice(2, 7),
      title, date: tomorrow, time, done: false, source: "plan", planSourceDate: today,
      ...(time ? { rappel: 15 } : {}),
    });
    if (time) avecRappel++;
  });
  saveAgendaData();
  if (avecRappel) planifierRappels(true);   // la demande d'autorisation des notifications se fait ici, après un geste de la personne

  const btn = document.getElementById("saveJournalBtn");
  const original = btn.textContent;
  btn.textContent = lines.length > 0
    ? (EN_ ? `Saved ✓ (${lines.length} task${lines.length > 1 ? "s" : ""} created for tomorrow${avecRappel ? ", " + avecRappel + " with a reminder" : ""})`
           : `Enregistré ✓ (${lines.length} tâche${lines.length > 1 ? "s" : ""} créée${lines.length > 1 ? "s" : ""} pour demain${avecRappel ? ", dont " + avecRappel + " avec rappel" : ""})`)
    : "Enregistré ✓";
  setTimeout(() => btn.textContent = original, 2200);
  renderAgendaPanel();
  renderDashboard();
}

function renderAgendaPanel() {
  // Recharge le bilan/plan du jour déjà enregistrés (si on revient sur l'onglet)
  const todayJournal = DATA.journal[todayStr()] || {};
  document.getElementById("journalBilan").value = todayJournal.bilan || "";
  const todayPlanTasks = DATA.agenda.filter(a => a.planSourceDate === todayStr());
  document.getElementById("journalPlan").value = todayPlanTasks.map(a => a.title + (a.time ? ", " + heureEcrite(a.time) : "")).join("\n");

  const today = todayStr();
  const late = DATA.agenda.filter(a => !a.done && a.date < today).sort((a,b) => a.date.localeCompare(b.date));
  const todays = DATA.agenda.filter(a => a.date === today).sort((a,b) => (a.time||"99:99").localeCompare(b.time||"99:99"));
  const upcoming = DATA.agenda.filter(a => !a.done && a.date > today).sort((a,b) => a.date.localeCompare(b.date) || (a.time||"").localeCompare(b.time||""));

  renderAgendaList("agendaLate", "agendaLateEmpty", late, true);
  renderAgendaList("agendaToday", "agendaTodayEmpty", todays, false);
  renderAgendaList("agendaUpcoming", "agendaUpcomingEmpty", upcoming, false);
  renderJournalHistory();
}

function renderJournalHistory() {
  const wrap = document.getElementById("journalHistoryList");
  const emptyEl = document.getElementById("journalHistoryEmpty");
  if (!wrap) return;
  const entries = Object.entries(DATA.journal)
    .filter(([date, j]) => j && j.bilan && j.bilan.trim() !== "")
    .sort((a, b) => b[0].localeCompare(a[0]))
    .slice(0, 30);

  wrap.innerHTML = "";
  emptyEl.style.display = entries.length === 0 ? "block" : "none";
  entries.forEach(([date, j]) => {
    const row = document.createElement("div");
    row.className = "editor-category";
    row.innerHTML = `
      <div class="editor-cat-head" style="margin-bottom:4px;">
        <span style="font-weight:600;font-size:13px;">${date === todayStr() ? "Aujourd'hui" : fmtLong(date)}</span>
      </div>
      <p style="font-size:13.5px;line-height:1.5;margin:0;white-space:pre-wrap;">${escapeAttr(j.bilan)}</p>
    `;
    wrap.appendChild(row);
  });
}

function renderAgendaList(wrapId, emptyId, list, markLate) {
  const wrap = document.getElementById(wrapId);
  const emptyEl = document.getElementById(emptyId);
  wrap.innerHTML = "";
  emptyEl.style.display = list.length === 0 ? "block" : "none";
  list.forEach(t => {
    const row = document.createElement("div");
    row.className = "agenda-item" + (markLate ? " late" : "");
    const dateLabel = t.date === todayStr() ? "" : fmtLong(t.date) + (t.time ? " · " : "");
    const recurBadge = (t.recurrence === "daily" ? " · 🔁 tous les jours" : t.recurrence === "weekly" ? " · 🔁 chaque semaine" : "")
      + (typeof t.rappel === "number" ? (t.rappel === 0 ? " · 🔔 à l'heure" : t.rappel === 60 ? " · 🔔 1 h avant" : ` · 🔔 ${t.rappel} min avant`) : "");
    row.innerHTML = `
      <input type="checkbox" ${t.done ? "checked" : ""}>
      <div class="agenda-item-body">
        <div class="agenda-item-title ${t.done ? "done" : ""}">${escapeAttr(t.title)}</div>
        <div class="agenda-item-meta">${dateLabel}${t.time || ""}${recurBadge}</div>
      </div>
      <button type="button" class="agenda-del" title="Supprimer">🗑</button>
    `;
    row.querySelector('input[type="checkbox"]').addEventListener("change", (e) => {
      toggleAgendaTask(t.id, e.target.checked);
      renderAgendaPanel();
      renderDashboard();
    });
    row.querySelector(".agenda-del").addEventListener("click", () => {
      if (!confirm(`Supprimer "${t.title}" de l'agenda ?`)) return;
      deleteAgendaTask(t.id);
      renderAgendaPanel();
      renderDashboard();
    });
    wrap.appendChild(row);
  });
}

function renderReminderBanner() {
  const wrap = document.getElementById("reminderBannerWrap");
  if (!wrap) return;
  const today = todayStr();
  const late = DATA.agenda.filter(a => !a.done && a.date < today);
  // Tâches du jour qui restent à faire (les tâches cochées ne comptent pas), avec ou sans heure
  const todayPending = DATA.agenda.filter(a => !a.done && a.date === today);

  wrap.innerHTML = "";
  // Une seule ligne : les retards d'abord, sinon ce qui reste à faire aujourd'hui
  if (late.length > 0) {
    wrap.innerHTML += `<div class="reminder-banner">⏰ ${late.length} tâche${late.length > 1 ? "s" : ""} en retard — <button class="link-btn" data-goto="agenda" style="color:inherit;">voir l'agenda →</button></div>`;
  } else if (todayPending.length > 0) {
    wrap.innerHTML += `<div class="reminder-banner">📋 ${todayPending.length} tâche${todayPending.length > 1 ? "s" : ""} prévue${todayPending.length > 1 ? "s" : ""} aujourd'hui — <button class="link-btn" data-goto="agenda" style="color:inherit;">voir l'agenda →</button></div>`;
  }
  const ech = dettesAEcheance();
  if (ech.length > 0) {
    const retard = ech.some(d => d.echeance < today);
    const noms = ech.slice(0, 2).map(d => escapeAttr(d.nom)).join(", ") + (ech.length > 2 ? "…" : "");
    wrap.innerHTML += EN_
      ? `<div class="reminder-banner">💸 ${ech.length} payment${ech.length > 1 ? "s" : ""} ${retard ? "overdue or due soon" : "due soon"} (${noms}) — <button class="link-btn" data-goto="finance" style="color:inherit;">see finance →</button></div>`
      : `<div class="reminder-banner">💸 ${ech.length} échéance${ech.length > 1 ? "s" : ""} ${retard ? "dépassée" + (ech.length > 1 ? "s" : "") + " ou proche" + (ech.length > 1 ? "s" : "") : "proche" + (ech.length > 1 ? "s" : "")} (${noms}) — <button class="link-btn" data-goto="finance" style="color:inherit;">voir la finance →</button></div>`;
  }
  const ass = echeancesProtection(budgetActuel().protection, today);
  if (ass.length > 0) {
    const noms = ass.slice(0, 2).map((a) => escapeAttr(a.nom)).join(", ") + (ass.length > 2 ? "…" : "");
    wrap.innerHTML += `<div class="reminder-banner">🛡️ ${EN_ ? "Insurance to pay" : "Assurance à payer"} (${noms}) — <button class="link-btn" data-goto="finance" style="color:inherit;">${EN_ ? "see finance" : "voir les finances"} →</button></div>`;
  }
  wrap.innerHTML += banniere();
  wrap.querySelectorAll("[data-goto]").forEach(btn => btn.addEventListener("click", () => goToTab(btn.dataset.goto)));
}
function timeToMinutes(hhmm) {
  const [h, m] = hhmm.split(":").map(Number);
  return h * 60 + m;
}

/* ============================================================
   TABLEAU DE BORD
   ============================================================ */
function renderDashboard() {
  proteger("bandeau", renderReminderBanner);
  proteger("budget accueil", rendreAccueil);
  proteger("alerte des charges", renderChargesAlerte);
  const pct = dayPercent(todayStr());
  document.getElementById("sealPct").textContent = `${pct}%`;
  const ring = document.getElementById("sealProgressRing");
  const circumference = 2 * Math.PI * 52;
  ring.style.strokeDasharray = circumference;
  ring.style.strokeDashoffset = circumference - (pct / 100) * circumference;

  // semaine
  const strip = document.getElementById("weekStrip");
  strip.innerHTML = "";
  for (let i = 6; i >= 0; i--) {
    const ds = addDays(todayStr(), -i);
    const p = dayPercent(ds);
    const d = parseDate(ds);
    const dot = document.createElement("div");
    dot.className = "week-day";
    let cls = "";
    if (p >= 80) cls = "full"; else if (p > 0) cls = "partial";
    dot.innerHTML = `<div class="week-day-dot ${cls}" title="${DAYS_FR[d.getDay()]} : ${Math.round(p)} %">${DAYS_FR[d.getDay()].charAt(0).toUpperCase()}</div><span class="week-day-label">${DAYS_FR[d.getDay()]}</span>`;
    strip.appendChild(dot);
  }

  // finance du mois courant (mois réel, pas celui navigué)
  const now = new Date();
  const mt = monthTotals(now.getFullYear(), now.getMonth());
  const { entrees, depenses, tithePaid, dimeBase } = mt;
  renderBarreAccueil(mt);
  document.getElementById("dashSolde").textContent = fmtNum(entrees - depenses) + " " + DATA.settings.currency;
  const titheDue = dimeBase * (DATA.settings.tithe / 100);
  document.getElementById("dashTithe").textContent = `${fmtNum(tithePaid)} / ${fmtNum(titheDue)} ${DATA.settings.currency}`;
}

/* Accueil : une barre unique coupée en 4 parts (dîme, épargne, générosité, vie courante).
   La largeur de chaque part = son pourcentage ; la partie pleine = ce qui est déjà fait sur ce qui est dû. */
function renderBarreAccueil(m) {
  const bar = document.getElementById("finBarre"), leg = document.getElementById("finLegende");
  if (!bar || !leg) return;
  const s = DATA.settings;
  const bs = [
    { label: "Dîme", pct: s.tithe, paid: m.tithePaid, color: "var(--gold)" },
    ...(s.offerings > 0 ? [{ label: "Offrandes", pct: s.offerings, paid: m.offeringsPaid, color: "color-mix(in srgb, var(--gold) 55%, white)" }] : []),
    { label: "Épargne", pct: s.savings, paid: m.savingsPaid, color: "var(--navy)" },
    { label: "Générosité", pct: s.generosity, paid: m.generosityPaid, color: "var(--sage)" },
    { label: "Vie courante", pct: s.living, paid: m.livingPaid, color: "var(--ink-soft)" },
  ].map(b => ({ ...b, target: (b.label === "Dîme" ? m.dimeBase : m.revenus) * (b.pct / 100) }));
  bar.innerHTML = bs.map(b => {
    const ratio = b.target > 0 ? Math.min(b.paid / b.target, 1) : (b.paid > 0 ? 1 : 0);
    return `<span class="fin-part" style="flex:${Math.max(b.pct, 1)};--c:${b.color};"><span class="fin-part-fill" style="width:${Math.round(ratio * 100)}%;"></span></span>`;
  }).join("");
  leg.innerHTML = bs.map(b => `<span class="fin-leg"><i style="background:${b.color};"></i><span>${b.label}</span><b>${fmtNum(b.paid)} / ${fmtNum(b.target)}</b></span>`).join("");
}

/* ============================================================
   MODULE FINANCE
   ============================================================ */
function monthTotals(year, month) {
  const txs = DATA.transactions.filter(t => {
    const d = parseDate(t.date);
    return d.getFullYear() === year && d.getMonth() === month;
  });
  const pTxs = txs.filter(estPerso);   // l'argent d'une activité (endroit « Activité ») est compté à part : il reste dans la liste mais pas dans les chiffres
  // marchandise prise comme paie : entrée et sortie sans argent, hors des totaux (la dîme la compte via dimeBaseDuMois)
  const argent = pTxs.filter(t => t.category !== "Paie en marchandise" && t.category !== "Marchandise pour la maison" && !t.nature);
  const entrees = argent.filter(t => t.type === "revenu").reduce((s, t) => s + t.amount, 0);
  const revenus = pTxs.filter(t => t.type === "revenu" && !NON_REVENU.includes(t.category)).reduce((s, t) => s + t.amount, 0);
  const depenses = argent.filter(t => t.type === "depense").reduce((s, t) => s + t.amount, 0);
  const tithePaid = pTxs.filter(t => t.type === "depense" && t.category === "Dîme").reduce((s, t) => s + t.amount, 0);
  const savingsPaid = pTxs.filter(t => t.type === "depense" && t.category === "Épargne").reduce((s, t) => s + t.amount, 0);
  const offeringsPaid = pTxs.filter(t => t.type === "depense" && t.category === CAT_OFFRANDES).reduce((s, t) => s + t.amount, 0);
  const generosityPaid = pTxs.filter(t => t.type === "depense" && categoriesGenerosite().includes(t.category)).reduce((s, t) => s + t.amount, 0);
  const livingPaid = pTxs.filter(t => t.type === "depense" && !LIVING_EXCLUDE.includes(t.category)).reduce((s, t) => s + t.amount, 0);
  const dimeBase = dimeBaseDuMois(txs);   // = revenus, sauf si la dîme se calcule sur le bénéfice d'une activité (réglage)
  return { txs, revenus, dimeBase, entrees, depenses, tithePaid, offeringsPaid, savingsPaid, generosityPaid, livingPaid };
}

// Une erreur dans un bloc d'affichage ne doit jamais vider les autres cartes : on la note et on continue
function proteger(nom, fn) { try { return fn(); } catch (err) { console.error("Affichage « " + nom + " » :", err); } }
function renderFinancePanel() {
  document.getElementById("finCurrentMonth").textContent = `${MONTHS_FR[financeViewMonth]} ${financeViewYear}`;
  const { txs, revenus, dimeBase, entrees, depenses, tithePaid } = monthTotals(financeViewYear, financeViewMonth);
  const cur = DATA.settings.currency;

  document.getElementById("finRevenus").textContent = fmtNum(revenus) + " " + cur;
  document.getElementById("finDepenses").textContent = fmtNum(depenses) + " " + cur;
  document.getElementById("finSolde").textContent = fmtNum(entrees - depenses) + " " + cur;
  const autres = entrees - revenus;
  document.getElementById("finAutresRow").style.display = autres > 0 ? "" : "none";
  document.getElementById("finAutres").textContent = fmtNum(autres) + " " + cur;

  const titheDue = dimeBase * (DATA.settings.tithe / 100);
  document.getElementById("finTitheDue").textContent = fmtNum(titheDue) + " " + cur;
  const pctEl = document.getElementById("finTithePct"); if (pctEl) pctEl.textContent = `(${DATA.settings.tithe} %)`;
  document.getElementById("finTitheGiven").textContent = fmtNum(tithePaid) + " " + cur;
  document.getElementById("finTitheGap").textContent = fmtNum(titheDue - tithePaid) + " " + cur;

  renderBudgetBars(financeViewYear, financeViewMonth);
  renderTxTable(txs.filter(estPerso));   // les mouvements d'une activité sont listés dans « Mon activité », pas ici
  proteger("charges fixes", () => renderPostesTracking(financeViewYear, financeViewMonth, revenus));
  proteger("dettes", renderDettesTracking);
  proteger("résumés", renderAccResumes);
  proteger("bandeau", renderReminderBanner);
  proteger("budget", rendreFinance);
}

function renderBudgetBars(year, month) {
  const { revenus, dimeBase, tithePaid, offeringsPaid, savingsPaid, generosityPaid, livingPaid } = monthTotals(year, month);
  const s = DATA.settings;
  const buckets = [
    { label: "Dîme", pct: s.tithe, paid: tithePaid, color: "var(--gold)" },
    ...(s.offerings > 0 ? [{ label: "Offrandes", pct: s.offerings, paid: offeringsPaid, color: "color-mix(in srgb, var(--gold) 55%, white)" }] : []),
    { label: "Épargne", pct: s.savings, paid: savingsPaid, color: "var(--navy)" },
    { label: "Générosité", pct: s.generosity, paid: generosityPaid, color: "var(--sage)" },
    { label: "Vie courante", pct: s.living, paid: livingPaid, color: "var(--ink-soft)" },
  ];
  const wrap = document.getElementById("budgetBars");
  wrap.innerHTML = "";
  buckets.forEach(b => {
    const target = (b.label === "Dîme" ? dimeBase : revenus) * (b.pct / 100);
    const ratio = target > 0 ? Math.min(b.paid / target, 1.4) : (b.paid > 0 ? 1.4 : 0);
    const row = document.createElement("div");
    row.className = "budget-bar-row";
    row.innerHTML = `
      <span class="budget-bar-label">${b.label} (${b.pct}%)</span>
      <span class="budget-bar-track"><span class="budget-bar-fill" style="width:${Math.min(ratio*100,100)}%; background:${b.color};"></span></span>
      <span class="budget-bar-val">${fmtNum(b.paid)} / ${fmtNum(target)}</span>
    `;
    wrap.appendChild(row);
  });
}

/* ============================================================
   POSTES FIXES (Réglages) — loyer, scolarité, etc. dans "Vie courante"
   ============================================================ */
const CATS_NON_CHARGE = ["Dîme", "Offrandes / Missions", "Épargne", "Prêt accordé", "Remboursement de dette"];
function guessCatPoste(nom) {
  const n = cleNom(nom);
  if (/internet|wifi|forfait|telephone|unite|communication|mtn|moov|celtiis/.test(n)) return "Communication";
  if (/loyer|logement|electricite|courant|eau|sbee|soneb|canal|gaz/.test(n)) return "Logement";
  if (/scolar|ecole|frais|cantine|universite|etude/.test(n)) return "Éducation des enfants";
  if (/sante|medic|pharmac|assurance/.test(n)) return "Santé";
  if (/transport|taxi|moto|carburant|essence/.test(n)) return "Transport";
  return "Autre dépense";
}
const posteCat = (p) => p.categorie || guessCatPoste(p.nom);
const postesDictee = () => (DATA.settings.postes || []).map((p) => ({ id: p.id, nom: p.nom, categorie: posteCat(p) }));
function setupPostesSettings() {
  const selCat = document.getElementById("posteCat");
  selCat.innerHTML = `<option value="">Catégorie : automatique</option>` + EXPENSE_CATEGORIES.filter((c) => !CATS_NON_CHARGE.includes(c)).map((c) => `<option value="${escapeAttr(c)}">${escapeAttr(c)}</option>`).join("");
  document.getElementById("addPosteForm").addEventListener("submit", (e) => {
    e.preventDefault();
    const nom = document.getElementById("posteNom").value.trim();
    const type = document.getElementById("posteType").value;
    const valeur = Number(document.getElementById("posteValeur").value);
    if (!nom || !valeur || valeur <= 0) return;
    const jour = Math.round(Number(document.getElementById("posteJour").value) || 0);
    const categorie = selCat.value, paiement = document.getElementById("posteMode").value;
    if (!DATA.settings.postes) DATA.settings.postes = [];
    const nowD = new Date();
    const p = { id: "poste_" + Date.now(), nom, type, valeur, paiement, debut: moisKey(nowD.getFullYear(), nowD.getMonth()) };
    if (jour >= 1 && jour <= 31) p.jour = jour; else if (paiement === "suivant") p.jour = 5;
    if (categorie) p.categorie = categorie;
    DATA.settings.postes.push(p);
    saveSettingsData();
    document.getElementById("addPosteForm").reset();
    renderPostesSettingsList();
    renderFinancePanel(); renderDashboard();
  });
}
function renderPostesSettingsList() {
  const wrap = document.getElementById("postesList");
  if (!wrap) return;
  const postes = DATA.settings.postes || [];
  wrap.innerHTML = "";
  postes.forEach(p => {
    const row = document.createElement("div");
    row.className = "poste-row";
    const valLabel = p.type === "fixe" ? `${fmtNum(p.valeur)} ${DATA.settings.currency}/mois` : `${p.valeur}% des revenus`;
    const quand = p.paiement === "suivant" ? ` · payé le ${p.jour || 5} du mois suivant` : p.jour ? ` · avant le ${p.jour}` : "";
    row.innerHTML = `
      <div class="poste-row-body"><strong>${escapeAttr(p.nom)}</strong> — ${valLabel}${quand}</div>
      <button type="button" class="poste-edit" title="Modifier" aria-label="Modifier">✏️</button>
      <button type="button" class="poste-del" title="Supprimer">🗑</button>
      <div class="poste-edit-form" hidden>
        <label class="field"><span>Je la paie</span><select class="text-input pe-mode"><option value="mois">Pendant le mois</option><option value="suivant">Le mois suivant (ex. loyer de décembre payé le 5 janvier)</option></select></label>
        <label class="field"><span>Jour du paiement (facultatif)</span><select class="text-input pe-jour"><option value="">Choisir le jour…</option>${Array.from({ length: 31 }, (_, i) => `<option value="${i + 1}"${Number(p.jour) === i + 1 ? " selected" : ""}>${i + 1 === 31 ? "31 (fin du mois)" : i + 1}</option>`).join("")}</select></label>
        <label class="field"><span>Catégorie de la dépense</span><select class="text-input pe-cat"></select></label>
        <button type="button" class="btn-primary pe-ok">Enregistrer</button>
      </div>
    `;
    row.querySelector(".pe-mode").value = p.paiement === "suivant" ? "suivant" : "mois";
    row.querySelector(".pe-cat").innerHTML = `<option value="">Automatique</option>` + EXPENSE_CATEGORIES.filter((c) => !CATS_NON_CHARGE.includes(c)).map((c) => `<option value="${escapeAttr(c)}"${c === p.categorie ? " selected" : ""}>${escapeAttr(c)}</option>`).join("");
    row.querySelector(".poste-edit").addEventListener("click", () => { const f = row.querySelector(".poste-edit-form"); f.hidden = !f.hidden; });
    row.querySelector(".pe-ok").addEventListener("click", () => {
      p.paiement = row.querySelector(".pe-mode").value;
      const j = Math.round(Number(row.querySelector(".pe-jour").value) || 0);
      if (j >= 1 && j <= 31) p.jour = j; else delete p.jour;
      if (p.paiement === "suivant" && !p.jour) p.jour = 5;
      const c = row.querySelector(".pe-cat").value; if (c) p.categorie = c; else delete p.categorie;
      if (!p.debut) { const i = debutPoste(p); p.debut = moisKey(Math.floor(i / 12), i % 12); }
      saveSettingsData(); renderPostesSettingsList(); renderFinancePanel(); renderDashboard();
    });
    row.querySelector(".poste-del").addEventListener("click", () => {
      if (!confirm(`Supprimer la charge "${p.nom}" ?`)) return;
      DATA.settings.postes = DATA.settings.postes.filter(x => x.id !== p.id);
      saveSettingsData();
      renderPostesSettingsList();
      renderFinancePanel(); renderDashboard();
    });
    wrap.appendChild(row);
  });
}

/* ============================================================
   CHARGES FIXES — le voyant travaille PENDANT le mois auquel la charge se rapporte (loyer de décembre = payé le 5 janvier),
   puis devient calme : « à payer avant le… », « en attente de règlement », « convenu pour le… ». Jamais de rouge qui crie.
   Le retard se reporte d'un mois à l'autre ; chaque paiement règle d'abord le plus ancien.
   ============================================================ */
function daysInMonth(year, month) { return new Date(year, month + 1, 0).getDate(); }
const moisKey = (y, m) => `${y}-${String(m + 1).padStart(2, "0")}`;
function debutPoste(p) {   // index du mois de création (y*12+m)
  if (p.debut) { const [y, m] = p.debut.split("-").map(Number); return y * 12 + (m - 1); }
  const ts = Number(String(p.id).replace(/\D/g, "")), d = ts > 1e12 ? new Date(ts) : new Date();
  return d.getFullYear() * 12 + d.getMonth();
}
const CHARGES_DEMANDES = new Set();
function chargerMoisCharges(cles) {   // charge en arrière-plan les mois passés nécessaires au calcul du retard
  const manque = cles.filter((k) => !LOADED_MONTHS.has(k) && !CHARGES_DEMANDES.has(k));
  if (!manque.length || !CURRENT_USER) return;
  manque.forEach((k) => CHARGES_DEMANDES.add(k));
  Promise.all(manque.map((k) => ensureMonthLoaded(k))).then(() => { renderFinancePanel(); renderDashboard(); });
}
function dateEcheance(p, k) {   // date limite de paiement de la charge du mois k
  const suivant = p.paiement === "suivant", ky = suivant ? k + 1 : k, yy = Math.floor(ky / 12), mm = ky % 12;
  return new Date(yy, mm, Math.min(daysInMonth(yy, mm), Math.max(1, Number(p.jour) || (suivant ? 5 : 31))));
}
const jolieDate = (d) => `${d.getDate()} ${MONTHS_FR[d.getMonth()]}`;

function etatPostes(year, month, revenus) {
  const now = new Date(), nowIdx = now.getFullYear() * 12 + now.getMonth(), idx = year * 12 + month, courant = idx === nowIdx;
  const aujourd = new Date(now.getFullYear(), now.getMonth(), now.getDate()), jours = (d) => Math.round((d - aujourd) / 864e5);
  const dim = daysInMonth(year, month), today = now.getDate();
  return (DATA.settings.postes || []).map((p) => {
    const suivant = p.paiement === "suivant";
    const bk = (k) => MONTHS_CACHE[moisKey(Math.floor(k / 12), k % 12)] || {};
    const dueOf = (k) => Math.round(p.type === "fixe" ? p.valeur : (k === idx ? revenus : monthTotals(Math.floor(k / 12), k % 12).revenus) * (p.valeur / 100));
    const payeIn = (k) => (bk(k).transactions || []).filter((t) => t.poste === p.id && estPerso(t)).reduce((a, t) => a + (t.amount || 0), 0);
    const coteIn = (k) => (bk(k).reserves || {})[p.id] || 0;
    const base = { p, due: dueOf(idx), paye: payeIn(idx), cote: coteIn(idx), courant, suivant, retard: 0, retardReste: 0, curReste: 0, total: 0, statut: "vert", cles: [], phase: "" };
    if (!courant) return base;

    const debut = Math.max(debutPoste(p), nowIdx - 11), ks = [];
    for (let k = debut; k <= nowIdx; k++) ks.push(k);
    const cles = ks.map((k) => moisKey(Math.floor(k / 12), k % 12));
    chargerMoisCharges(cles);
    let restePaye = ks.reduce((a, k) => a + payeIn(k), 0);
    const R = ks.reduce((a, k) => a + coteIn(k), 0), rk = {};
    ks.forEach((k) => { const d = dueOf(k), pay = Math.min(restePaye, d); rk[k] = d - pay; restePaye -= pay; });   // le plus ancien d'abord
    const arrKs = ks.filter((k) => k < nowIdx && rk[k] > 0), arrearsRem = arrKs.reduce((a, k) => a + rk[k], 0), curRem = rk[nowIdx];
    const retardReste = Math.max(0, arrearsRem - R), potCur = Math.max(0, R - arrearsRem), curReste = Math.max(0, curRem - potCur);
    const dueM = base.due, limiteJour = suivant ? dim : Math.min(dim, Math.max(1, Number(p.jour) || dim)), jl = limiteJour - today;

    // 1) préparation du mois en cours
    let curStatut = "vert";
    if (curRem > 0 && curReste > 0) {
      const attendu = dueM * Math.min(1, today / limiteJour), couvert = (dueM - curRem) + potCur;
      if (!suivant && jl < 0) curStatut = "attente";
      else { if (couvert < attendu * 0.5) curStatut = "rouge"; else if (couvert < attendu) curStatut = "orange"; if (jl <= 1) curStatut = "rouge"; else if (jl <= 3 && curStatut === "vert") curStatut = "orange"; }
      if (retardReste > 0 && jl > 3 && curStatut !== "attente") curStatut = "vert";   // déjà un retard à traiter : pas de pression en plus
    }
    // 2) retard : calme ; seule une date proche (échéance ou date convenue) réveille le voyant
    let phase = "", jlA = null, arrStatut = "vert", dlTxt = "";
    if (arrearsRem > 0) {
      const convenu = p.convenu ? parseDate(p.convenu) : null, dl = new Date(Math.min(...arrKs.map((k) => dateEcheance(p, k).getTime())));
      if (retardReste === 0) phase = "pret";
      else if (convenu && jours(convenu) >= 0) { phase = "convenu"; jlA = jours(convenu); dlTxt = jolieDate(convenu); }
      else if (jours(dl) >= 0 && !convenu) { phase = "apayer"; jlA = jours(dl); dlTxt = jolieDate(dl); }
      else phase = "attente";
      if (phase === "apayer" || phase === "convenu") arrStatut = jlA <= 1 ? "rouge" : jlA <= 2 ? "orange" : "neutre";
      else if (phase === "attente") arrStatut = "attente";
    }
    const total = arrearsRem + curRem, ordre = [curStatut, arrStatut];
    let statut = total <= 0 ? "vert" : ordre.includes("rouge") ? "rouge" : ordre.includes("orange") ? "orange" : ordre.includes("attente") ? "attente" : ordre.includes("neutre") ? "neutre" : "vert";
    const premier = arrKs.length ? arrKs[0] : null;
    return { ...base, cles, retard: arrearsRem, retardReste, curRem, curReste, potCur, total, statut, phase, jlA, dlTxt, limiteJour, jl, curStatut, arrStatut,
      payeCur: dueM - curRem, moisRetard: premier === null ? "" : MONTHS_FR[premier % 12], pot: R, nowIdx };
  });
}

function consommerReserve(e, montant) {   // l'argent mis de côté sert à payer : on le retire de la réserve, du mois courant vers les plus anciens
  let reste = montant;
  [...e.cles].reverse().forEach((cle) => {
    const b = MONTHS_CACHE[cle]; if (!b || !b.reserves || reste <= 0) return;
    const prise = Math.min(reste, b.reserves[e.p.id] || 0); if (prise <= 0) return;
    b.reserves[e.p.id] -= prise; reste -= prise; saveMonthData(cle);
  });
}

function renderPostesTracking(year, month, revenus) {
  const card = document.getElementById("postesTrackingCard");
  const wrap = document.getElementById("postesTracking");
  const postes = DATA.settings.postes || [];
  if (postes.length === 0) { card.style.display = "none"; return; }
  card.style.display = "";
  wrap.innerHTML = "";
  const cur = DATA.settings.currency, monthKey = moisKey(year, month);

  etatPostes(year, month, revenus).forEach((e) => {
    const { p, due, paye, cote, courant, suivant } = e;
    const pctP = due ? Math.min(100, Math.round((courant ? e.payeCur : paye) / due * 100)) : 0;
    const pctC = due ? Math.min(100 - pctP, Math.round((courant ? e.potCur : cote) / due * 100)) : 0;
    const quand = p.jour ? (suivant ? `à payer le ${p.jour} du mois suivant` : `avant le ${p.jour}`) : "fin du mois";
    let lignes = "";
    if (courant) {
      if (e.curRem <= 0 && e.retard <= 0) lignes += `<p class="poste-track-phrase vert">✅ Payé en entier.</p>`;
      else if (e.curRem > 0) {
        lignes += e.curReste <= 0 ? `<p class="poste-track-phrase vert">✅ Ce mois-ci : tout est prêt, il reste ${fmtNum(e.curRem)} ${cur} à payer, déjà mis de côté.</p>`
          : e.curStatut === "attente" ? `<p class="poste-track-phrase attente">Ce mois-ci : en attente de règlement, il reste ${fmtNum(e.curReste)} ${cur}.</p>`
          : `<p class="poste-track-phrase ${e.curStatut === "vert" ? "neutre" : e.curStatut}">Ce mois-ci : il reste ${fmtNum(e.curReste)} ${cur} à mettre de côté ${suivant ? "avant la fin du mois" : "avant le " + e.limiteJour}.</p>`;
      }
      if (e.retard > 0) {
        const lib = e.phase === "pret" ? `Mois précédent (${e.moisRetard}) : ${fmtNum(e.retard)} ${cur} à payer, déjà mis de côté.`
          : e.phase === "apayer" ? `Mois précédent (${e.moisRetard}) : ${fmtNum(e.retard)} ${cur} à payer avant le ${e.dlTxt}.`
          : e.phase === "convenu" ? `Mois précédent (${e.moisRetard}) : ${fmtNum(e.retard)} ${cur}, convenu pour le ${e.dlTxt}.`
          : `Mois précédent (${e.moisRetard}) : ${fmtNum(e.retard)} ${cur} en attente de règlement.`;
        lignes += `<p class="poste-track-phrase ${e.arrStatut}">${lib}</p>`;
      }
    } else lignes = `<p class="poste-track-phrase">${paye >= due ? "✅ Payé" : paye + cote >= due ? "Couvert" : "Non soldé ce mois-là"}</p>`;
    const reste = courant ? e.total : Math.max(0, due - paye);
    const row = document.createElement("div");
    row.className = "poste-track";
    row.innerHTML = `
      <div class="poste-track-head">
        <span class="poste-dot ${e.statut}"></span>
        <span class="poste-track-title">${escapeAttr(p.nom)}</span>
        <span class="poste-track-date">${quand}</span>
      </div>
      <div class="poste-bar" role="img" aria-label="Payé et mis de côté"><span class="pb-paye" style="width:${pctP}%"></span><span class="pb-cote" style="width:${pctC}%"></span></div>
      <p class="poste-track-nums">Dû ce mois ${fmtNum(due)} · payé ${fmtNum(courant ? e.payeCur : paye)} · de côté ${fmtNum(courant ? e.pot : cote)} ${cur}</p>
      ${lignes}
      ${courant && reste > 0 ? `<div class="poste-track-form">
        <input type="number" inputmode="numeric" class="text-input poste-add-input" placeholder="Montant" min="0">
        <button type="button" class="btn-secondary poste-cote-btn">Mettre de côté</button>
        <button type="button" class="btn-secondary poste-paye-btn">J'ai payé</button>
      </div>
      ${e.pot > 0 ? `<div class="poste-track-liens"><label class="poste-reserve"><input type="checkbox" class="poste-prend" checked> En prenant sur ma réserve (${fmtNum(e.pot)})</label></div>` : ""}
      <button type="button" class="btn-primary poste-solde-btn">Tout est payé (${fmtNum(reste)} ${cur})</button>
      <div class="poste-confirm" hidden>
        <p>Tu confirmes avoir soldé <strong>${escapeAttr(p.nom)}</strong> ? Solde : <strong>${fmtNum(reste)} ${cur}</strong>.<br><span class="small">Le paiement sera enregistré dans Mouvements.</span></p>
        <div class="poste-confirm-btns"><button type="button" class="btn-primary poste-oui">Oui, c'est payé</button><button type="button" class="btn-secondary poste-non">Annuler</button></div>
      </div>
      <div class="poste-track-liens">
        ${e.retard > 0 ? `<button type="button" class="link-btn poste-convenu-btn">${p.convenu ? "Changer la date convenue" : "Date convenue avec le créancier"}</button>` : ""}
      </div>
      <div class="poste-convenu" hidden><input type="date" class="text-input poste-convenu-date" value="${escapeAttr(p.convenu || "")}"><button type="button" class="btn-secondary poste-convenu-ok">Enregistrer</button>${p.convenu ? `<button type="button" class="link-btn poste-convenu-non">Retirer</button>` : ""}</div>` : ""}
    `;
    if (courant && reste > 0) {
      const input = row.querySelector(".poste-add-input"), lire = () => Math.round(Number(input.value) || 0);
      const rafraichir = () => { renderFinancePanel(); renderDashboard(); renderHistorique(); };
      row.querySelector(".poste-cote-btn").addEventListener("click", async () => {
        const amount = lire(); if (amount <= 0) return;
        await ensureMonthLoaded(monthKey);
        if (!MONTHS_CACHE[monthKey]) MONTHS_CACHE[monthKey] = emptyMonthBucket();
        if (!MONTHS_CACHE[monthKey].reserves) MONTHS_CACHE[monthKey].reserves = {};
        MONTHS_CACHE[monthKey].reserves[p.id] = (MONTHS_CACHE[monthKey].reserves[p.id] || 0) + amount;
        saveMonthData(monthKey); rafraichir();
      });
      const payer = async (amount, prendre) => {
        if (amount <= 0) return;
        await ensureMonthLoaded(monthKey);
        if (!MONTHS_CACHE[monthKey]) MONTHS_CACHE[monthKey] = emptyMonthBucket();
        if (prendre) consommerReserve(e, amount);
        await enregistrerTx({ id: newTxId(), type: "depense", category: posteCat(p), date: todayStr(), note: p.nom, amount, poste: p.id });
        rafraichir();
      };
      const prendCoche = () => { const c = row.querySelector(".poste-prend"); return !!(c && c.checked); };
      row.querySelector(".poste-paye-btn").addEventListener("click", () => payer(lire(), prendCoche()));
      const conf = row.querySelector(".poste-confirm");
      row.querySelector(".poste-solde-btn").addEventListener("click", () => { conf.hidden = false; });
      row.querySelector(".poste-non").addEventListener("click", () => { conf.hidden = true; });
      row.querySelector(".poste-oui").addEventListener("click", async () => {
        if (p.convenu) { p.convenu = ""; saveSettingsData(); }
        await payer(reste, prendCoche());
      });
      const bc = row.querySelector(".poste-convenu-btn"), zc = row.querySelector(".poste-convenu");
      if (bc) {
        bc.addEventListener("click", () => { zc.hidden = !zc.hidden; });
        row.querySelector(".poste-convenu-ok").addEventListener("click", () => {
          const v = row.querySelector(".poste-convenu-date").value; if (!v) return;
          p.convenu = v; saveSettingsData(); rafraichir();
        });
        const non = row.querySelector(".poste-convenu-non");
        if (non) non.addEventListener("click", () => { p.convenu = ""; saveSettingsData(); rafraichir(); });
      }
    }
    wrap.appendChild(row);
  });
}

/* Accueil : une seule ligne, calme, pour la charge dont la date approche ; jamais pour un retard « en attente » */
function renderChargesAlerte() {
  const el = document.getElementById("chargesAlerte"); if (!el) return;
  const now = new Date(), y = now.getFullYear(), m = now.getMonth();
  const { revenus } = monthTotals(y, m);
  const mal = etatPostes(y, m, revenus).filter((e) => e.statut === "rouge" || e.statut === "orange")
    .sort((a, b) => (a.statut === "rouge" ? 0 : 1) - (b.statut === "rouge" ? 0 : 1));
  if (!mal.length) { el.hidden = true; return; }
  const e = mal[0], cur = DATA.settings.currency;
  const fenetre = (e.phase === "apayer" || e.phase === "convenu") && (e.arrStatut === "rouge" || e.arrStatut === "orange");
  const texte = fenetre ? `${fmtNum(e.retardReste)} ${cur} à payer avant le ${e.dlTxt}` : `il reste ${fmtNum(e.curReste)} ${cur} à mettre de côté ${e.suivant ? "avant la fin du mois" : "avant le " + e.limiteJour}`;
  el.className = "fin-alerte " + e.statut;
  el.textContent = `${e.statut === "rouge" ? "⚠" : "•"} ${e.p.nom} : ${texte}` + (mal.length > 1 ? ` (+${mal.length - 1} autre${mal.length > 2 ? "s" : ""})` : "");
  el.hidden = false;
}

/* ============================================================
   DETTES ET PRÊTS (Finance, accordéon) — « Je dois » et « On me doit »
   Une dette ancienne n'a pas de champ « sens » : elle est « Je dois ».
   Emprunt reçu / Remboursement reçu : dans le solde, jamais dans la base de la dîme.
   Prêt accordé : sort du solde, mais pas de la « vie courante ».
   Remboursement de dette : dépense de vie courante.
   ============================================================ */
const sensDe = (d) => (d.sens === "du" ? "du" : "dois");
const cleNom = (s) => String(s || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, " ").trim();
const joliNom = (s) => String(s || "").trim().replace(/\s+/g, " ").replace(/(^|[\s-])([a-zà-ÿ])/g, (m, p, c) => p + c.toUpperCase());
const newTxId = () => "tx_" + Date.now() + "_" + Math.random().toString(36).slice(2, 7);
const detteOuverte = (d) => !d.abandon && d.montantRestant > 0;

function saveDettesData() {
  saveLocalCache();
  if (CURRENT_USER) {
    window.AbbaSync.saveDettes(CURRENT_USER.uid, DATA.dettes)
      .catch(err => console.error("Sauvegarde des dettes :", err));
  }
  planifierRappels(false);
}
// La dette ouverte de cette personne, dans ce sens (sans tenir compte des accents ni des majuscules)
function trouverDette(nom, sens) {
  const k = cleNom(nom);
  if (!k) return null;
  return (DATA.dettes || []).find(d => sensDe(d) === sens && cleNom(d.nom) === k && detteOuverte(d)) || null;
}
// Crée la dette (ou la créance) de cette personne, ou augmente celle qui existe déjà
function creerOuAugmenter(sens, nom, montant, echeance) {
  let d = trouverDette(nom, sens);
  if (d) { d.montantInitial += montant; d.montantRestant += montant; }
  else {
    d = { id: "dette_" + Date.now() + "_" + Math.random().toString(36).slice(2, 5), nom: joliNom(nom), sens, montantInitial: montant, montantRestant: montant };
    DATA.dettes.push(d);
  }
  if (echeance) d.echeance = echeance;
  return d;
}
// Fait avancer la barre (remboursement donné ou reçu). Renvoie le montant réellement appliqué, ou 0 si la personne est introuvable.
function faireAvancer(sens, nom, montant) {
  const d = trouverDette(nom, sens);
  if (!d) return 0;
  const m = Math.min(montant, d.montantRestant);
  d.montantRestant -= m;
  return m;
}
async function enregistrerTx(tx) {
  const mk = monthKeyOf(tx.date);
  await ensureMonthLoaded(mk);
  if (!MONTHS_CACHE[mk]) MONTHS_CACHE[mk] = emptyMonthBucket();
  MONTHS_CACHE[mk].transactions.push(tx);
  saveMonthData(mk);
  const dd = parseDate(tx.date);
  financeViewMonth = dd.getMonth(); financeViewYear = dd.getFullYear();
}
function majApresDette() {
  saveDettesData();
  renderFinancePanel(); renderDashboard(); renderHistorique();
}

// Bouton « Rembourser » (dettes) ou « Reçu » (créances) : mouvement + barre, comme la dictée
async function mouvementDette(d, montant, compte, date) {
  const sens = sensDe(d), cur = DATA.settings.currency;
  let m = Math.round(montant);
  if (!m || m <= 0) return;
  if (m > d.montantRestant) {
    if (!confirm(`Le montant dépasse le reste (${fmtNum(d.montantRestant)} ${cur}). Enregistrer seulement ${fmtNum(d.montantRestant)} ${cur} ?`)) return;
    m = d.montantRestant;
  }
  d.montantRestant -= m;
  await enregistrerTx({
    id: newTxId(), type: sens === "dois" ? "depense" : "revenu",
    category: sens === "dois" ? "Remboursement de dette" : "Remboursement reçu",
    date: date || todayStr(), note: sens === "dois" ? `Remboursement — ${d.nom}` : `${d.nom} m'a remboursé`, amount: m, detteId: d.id,
    ...(compte ? { compte: comptePourCategorie(sens === "dois" ? "Remboursement de dette" : "Remboursement reçu", compte) } : {}),
  });
  if (compte) memoriserCompte(comptePourCategorie("Remboursement de dette", compte));
  majApresDette();
}

function echeanceInfo(d) {
  if (!d.echeance || !detteOuverte(d)) return null;
  const today = todayStr(), dd = parseDate(d.echeance);
  const txt = `${dd.getDate()} ${MONTHS_FR[dd.getMonth()]}`;
  if (d.echeance < today) return { txt: `⚠ Échéance dépassée (${txt})`, cls: "late" };
  if (d.echeance <= addDays(today, 3)) return { txt: d.echeance === today ? "⏰ Échéance aujourd'hui" : `⏰ Échéance bientôt (${txt})`, cls: "soon" };
  return { txt: `Échéance : ${txt}`, cls: "" };
}

function carteDette(d) {
  const sens = sensDe(d), cur = DATA.settings.currency, ouverte = detteOuverte(d);
  const pct = d.montantInitial > 0 ? Math.min(100, Math.round(((d.montantInitial - d.montantRestant) / d.montantInitial) * 100)) : 100;
  const etat = d.abandon ? " — Abandonnée" : (d.montantRestant <= 0 ? " — Soldée ✓" : "");
  const ech = echeanceInfo(d);
  const row = document.createElement("div");
  row.className = "dette-track";
  // Présentation compacte : le nom, le reste en gras, une barre fine. Le montant et l'échéance ne s'ouvrent que sur demande.
  row.innerHTML = `
    <div class="dette-track-head"><p class="dette-track-title ${ouverte ? "" : "soldee"}">${escapeAttr(d.nom)}${etat}</p>${ouverte ? `<span class="dette-reste">${fmtNum(d.montantRestant)} ${cur}</span>` : ""}</div>
    <div class="dette-progress-track"><div class="dette-progress-fill ${sens === "du" ? "creance" : ""}" style="width:${pct}%;"></div></div>
    <p class="dette-track-nums">${fmtNum(d.montantInitial)} ${cur} ${sens === "dois" ? "au départ" : "prêtés"} · ${pct} % ${sens === "dois" ? "remboursé" : "reçu"}</p>
    ${ech ? `<p class="dette-ech ${ech.cls}">${ech.txt}</p>` : ""}
    ${sens === "dois" && d.taux && d.taux.valeur > 0 ? `<p class="dette-ech">Intérêt : ${escapeAttr(String(d.taux.valeur).replace(".", ","))} % ${d.taux.unite === "an" ? "par an" : "par mois"}</p>` : ""}
    <div class="dette-actions">
      ${ouverte ? `<button type="button" class="btn-secondary dette-open-repay">${sens === "dois" ? "Rembourser" : "J'ai reçu"}</button>
      <button type="button" class="link-btn dette-open-ech">${d.echeance ? "Changer l'échéance" : "+ Échéance"}</button>
      ${sens === "dois" ? `<button type="button" class="link-btn dette-open-taux">${d.taux && d.taux.valeur > 0 ? "Changer le taux" : "+ Taux d'intérêt"}</button>` : ""}
      ${sens === "du" ? `<button type="button" class="link-btn dette-grace-btn">Faire grâce du reste</button>` : ""}` : ""}
      <button type="button" class="poste-del" title="Supprimer" aria-label="Supprimer">🗑</button>
    </div>
    ${ouverte ? `
    <div class="dette-form-wrap" hidden><div class="dette-track-form">
      <input type="number" class="text-input dette-repay-input" placeholder="${sens === "dois" ? "Montant remboursé" : "Montant reçu"}" min="0" inputmode="numeric">
      ${comptesListe().length ? `<select class="text-input dette-repay-compte" aria-label="Endroit">${optionsComptes(compteParDefaut(), true)}</select>` : ""}
      <button type="button" class="btn-primary dette-repay-btn">Valider</button>
    </div></div>
    <div class="dette-ech-wrap" hidden><label class="dette-ech-edit">Échéance <input type="date" class="text-input dette-ech-input" value="${d.echeance || ""}"></label></div>
    ${sens === "dois" ? `<div class="dette-taux-wrap" hidden><div class="dette-track-form"><input type="number" class="text-input dette-taux-input" min="0" step="any" inputmode="decimal" placeholder="Taux (vide = aucun)" value="${d.taux && d.taux.valeur > 0 ? escapeAttr(String(d.taux.valeur)) : ""}"><select class="text-input dette-taux-unite"><option value="mois"${!d.taux || d.taux.unite !== "an" ? " selected" : ""}>% par mois</option><option value="an"${d.taux && d.taux.unite === "an" ? " selected" : ""}>% par an</option></select><button type="button" class="btn-primary dette-taux-btn">Enregistrer</button></div></div>` : ""}` : ""}
  `;
  row.querySelector(".poste-del").addEventListener("click", () => {
    if (!confirm(`Supprimer « ${d.nom} » de la liste ? Les mouvements déjà enregistrés restent dans tes finances.`)) return;
    DATA.dettes = DATA.dettes.filter(x => x.id !== d.id);
    majApresDette();
  });
  if (ouverte) {
    const formWrap = row.querySelector(".dette-form-wrap"), echWrap = row.querySelector(".dette-ech-wrap"), tauxWrap = row.querySelector(".dette-taux-wrap");
    const ouvrTaux = row.querySelector(".dette-open-taux");
    if (ouvrTaux) {
      ouvrTaux.addEventListener("click", () => { tauxWrap.hidden = !tauxWrap.hidden; formWrap.hidden = true; echWrap.hidden = true; });
      row.querySelector(".dette-taux-btn").addEventListener("click", () => {
        const v = Number(row.querySelector(".dette-taux-input").value);
        if (v > 0) d.taux = { valeur: v, unite: row.querySelector(".dette-taux-unite").value === "an" ? "an" : "mois" }; else delete d.taux;
        majApresDette();
      });
    }
    row.querySelector(".dette-open-repay").addEventListener("click", () => {
      formWrap.hidden = !formWrap.hidden; echWrap.hidden = true; if (tauxWrap) tauxWrap.hidden = true;
      if (!formWrap.hidden) row.querySelector(".dette-repay-input").focus();
    });
    row.querySelector(".dette-open-ech").addEventListener("click", () => { echWrap.hidden = !echWrap.hidden; formWrap.hidden = true; if (tauxWrap) tauxWrap.hidden = true; });
    row.querySelector(".dette-repay-btn").addEventListener("click", () => {
      const input = row.querySelector(".dette-repay-input");
      const montant = Number(input.value);
      if (!montant || montant <= 0) return;
      const cs = row.querySelector(".dette-repay-compte");
      mouvementDette(d, montant, cs ? cs.value : "");
    });
    row.querySelector(".dette-ech-input").addEventListener("change", (e) => {
      if (e.target.value) d.echeance = e.target.value; else delete d.echeance;
      majApresDette();
    });
    const grace = row.querySelector(".dette-grace-btn");
    if (grace) grace.addEventListener("click", () => {
      if (!confirm(`Effacer les ${fmtNum(d.montantRestant)} ${cur} que ${d.nom} te doit encore ? Aucun mouvement d'argent ne sera enregistré.`)) return;
      d.abandon = true;
      majApresDette();
    });
  }
  return row;
}

function totauxDettes() {
  const l = DATA.dettes || [];
  const somme = (sens) => l.filter(d => sensDe(d) === sens && detteOuverte(d)).reduce((s, d) => s + d.montantRestant, 0);
  return { dois: somme("dois"), du: somme("du") };
}
function renderDettesTracking() {
  const l = DATA.dettes || [], cur = DATA.settings.currency;
  const dois = document.getElementById("dettesTracking"), du = document.getElementById("creancesTracking");
  if (!dois || !du) return;
  dois.innerHTML = ""; du.innerHTML = "";
  const parEcheance = (a, b) => (detteOuverte(b) - detteOuverte(a)) || String(a.echeance || "9999").localeCompare(String(b.echeance || "9999"));
  const A = l.filter(d => sensDe(d) === "dois").sort(parEcheance), B = l.filter(d => sensDe(d) === "du").sort(parEcheance);
  A.forEach(d => dois.appendChild(carteDette(d)));
  B.forEach(d => du.appendChild(carteDette(d)));
  document.getElementById("dettesVide").style.display = A.length ? "none" : "";
  document.getElementById("creancesVide").style.display = B.length ? "none" : "";
  const t = totauxDettes();
  const tot = (id, v) => { const e = document.getElementById(id); if (e) e.textContent = v ? `${fmtNum(v)} ${cur}` : ""; };
  tot("dettesDoisTot", t.dois); tot("dettesDuTot", t.du);
}
function renderAccResumes() {
  const s = DATA.settings, t = totauxDettes(), cur = s.currency;
  const set = (id, txt) => { const e = document.getElementById(id); if (e) e.textContent = txt; };
  set("accBudgetSum", `${cur} · ${s.tithe}/${s.offerings > 0 ? s.offerings + "/" : ""}${s.savings}/${s.generosity}/${s.living}`);
  const np = (s.postes || []).length;
  set("accPostesSum", np ? (EN_ ? `${np} item${np > 1 ? "s" : ""}` : `${np} poste${np > 1 ? "s" : ""}`) : (EN_ ? "None" : "Aucun"));
  set("accDettesSum", (t.dois || t.du) ? (EN_ ? `I owe ${fmtNum(t.dois)} · Owed to me ${fmtNum(t.du)}` : `Je dois ${fmtNum(t.dois)} · On me doit ${fmtNum(t.du)}`) : (EN_ ? "None" : "Aucune"));
}
function setupDettes() {
  const ajoutBtn = document.getElementById("detteAjoutBtn"), ajoutWrap = document.getElementById("detteAjoutWrap");
  ajoutBtn.addEventListener("click", () => {
    ajoutWrap.hidden = !ajoutWrap.hidden;
    ajoutBtn.textContent = ajoutWrap.hidden ? "+ Ajouter une dette ou un prêt" : "Fermer";
    if (!ajoutWrap.hidden) document.getElementById("detteNom").focus();
  });
  const majChampTaux = () => { document.getElementById("detteTauxChamp").hidden = document.getElementById("detteSens").value === "du"; };
  document.getElementById("detteSens").addEventListener("change", majChampTaux); majChampTaux();
  document.getElementById("addDetteForm").addEventListener("submit", (e) => {
    e.preventDefault();
    const sens = document.getElementById("detteSens").value === "du" ? "du" : "dois";
    const nom = document.getElementById("detteNom").value.trim();
    const montant = Number(document.getElementById("detteMontant").value);
    const echeance = document.getElementById("detteEcheance").value || "";
    if (!nom || !montant || montant <= 0) return;
    const dd = creerOuAugmenter(sens, nom, montant, echeance);
    const tv = Number(document.getElementById("detteTaux").value);
    if (sens === "dois" && tv > 0) dd.taux = { valeur: tv, unite: document.getElementById("detteTauxUnite").value === "an" ? "an" : "mois" };
    document.getElementById("addDetteForm").reset(); majChampTaux();
    ajoutWrap.hidden = true; ajoutBtn.textContent = "+ Ajouter une dette ou un prêt";
    majApresDette();
  });
}
// Échéances proches ou dépassées (bandeau d'accueil) et rappels du téléphone
function dettesAEcheance() {
  const limite = addDays(todayStr(), 3);
  return (DATA.dettes || []).filter(d => detteOuverte(d) && d.echeance && d.echeance <= limite);
}
function tachesRappels() {
  const cur = DATA.settings.currency;
  const dettes = (DATA.dettes || []).filter(d => detteOuverte(d) && /^\d{4}-\d\d-\d\d$/.test(d.echeance || "")).map(d => ({
    id: "echeance_" + d.id, date: d.echeance, time: "08:00", rappel: 0, done: false,
    title: EN_ ? (sensDe(d) === "dois" ? `Repay ${d.nom} (${fmtNum(d.montantRestant)} ${cur})` : `${d.nom} should repay you ${fmtNum(d.montantRestant)} ${cur}`)
      : (sensDe(d) === "dois" ? `Rembourser ${d.nom} (${fmtNum(d.montantRestant)} ${cur})` : `${d.nom} doit te rembourser ${fmtNum(d.montantRestant)} ${cur}`),
  }));
  return (DATA.agenda || []).concat(dettes);
}

/* ============================================================
   MODULES DU PARCOURS BÂTISSEUR
   ============================================================ */
function saveParcoursData() {
  if (CURRENT_USER) {
    window.AbbaSync.saveParcours(CURRENT_USER.uid, MODULES_TERMINES)
      .catch(err => console.error("Sauvegarde du parcours :", err));
  }
}
function toggleModuleTermine(moduleId, done) {
  if (done && !MODULES_TERMINES.includes(moduleId)) MODULES_TERMINES.push(moduleId);
  if (!done) MODULES_TERMINES = MODULES_TERMINES.filter(id => id !== moduleId);
  saveParcoursData();
  renderModulesList();
}
function renderModulesList() {
  const card = document.getElementById("modulesCard");
  const wrap = document.getElementById("modulesList");
  if (!card || !wrap) return;
  if (!MODULES_CONFIG || MODULES_CONFIG.length === 0) { card.style.display = "none"; return; }
  card.style.display = "";

  const total = MODULES_CONFIG.length;
  const faits = MODULES_TERMINES.length;
  document.getElementById("modulesProgressHint").textContent = `${faits}/${total} modules terminés`;

  wrap.innerHTML = "";
  MODULES_CONFIG.forEach(m => {
    const checked = MODULES_TERMINES.includes(m.id);
    const row = document.createElement("label");
    row.className = "check-item";
    row.innerHTML = `<input type="checkbox" ${checked ? "checked" : ""}><span class="${checked ? "done" : ""}">${escapeAttr(m.titre)}</span>`;
    row.querySelector("input").addEventListener("change", (e) => toggleModuleTermine(m.id, e.target.checked));
    wrap.appendChild(row);
  });
}

/* ---------- Éditeur de la liste des modules (coordinateurs uniquement) ---------- */
let EDIT_MODULES = [];
function setupModulesEditor() {
  document.getElementById("addModuleBtn").addEventListener("click", () => {
    EDIT_MODULES.push({ id: "mod_" + Date.now(), titre: "Nouveau module" });
    renderModulesEditorDom();
  });
  document.getElementById("saveModulesBtn").addEventListener("click", async () => {
    const clean = EDIT_MODULES.map(m => ({ ...m, titre: m.titre.trim() })).filter(m => m.titre !== "");
    if (clean.length === 0) { alert("Ajoute au moins un module."); return; }
    const btn = document.getElementById("saveModulesBtn");
    const original = btn.textContent;
    try {
      await window.AbbaSync.saveModulesConfig(clean);
      btn.textContent = "Enregistré ✓";
      setTimeout(() => btn.textContent = original, 1400);
    } catch (err) {
      alert("Impossible d'enregistrer. Vérifie ta connexion.");
      console.error(err);
    }
  });
}
function renderModulesEditor() {
  if (!IS_ADMIN) return;
  EDIT_MODULES = deepClone(MODULES_CONFIG);
  renderModulesEditorDom();
}
function renderModulesEditorDom() {
  const wrap = document.getElementById("modulesEditor");
  if (!wrap) return;
  wrap.innerHTML = "";
  EDIT_MODULES.forEach((m, i) => {
    const row = document.createElement("div");
    row.className = "editor-item-row";
    row.innerHTML = `
      <input type="text" class="text-input editor-item-label" value="${escapeAttr(m.titre)}">
      <button type="button" class="editor-del-item" title="Supprimer">🗑</button>
    `;
    row.querySelector(".editor-item-label").addEventListener("input", (e) => { EDIT_MODULES[i].titre = e.target.value; });
    row.querySelector(".editor-del-item").addEventListener("click", () => {
      if (!confirm(`Supprimer le module "${m.titre}" ?`)) return;
      EDIT_MODULES.splice(i, 1);
      renderModulesEditorDom();
    });
    wrap.appendChild(row);
  });
}

function renderTxTable(txs) {
  const body = document.getElementById("txTableBody");
  const emptyHint = document.getElementById("txEmptyHint");
  body.innerHTML = "";
  // Le dernier saisi en premier (l'heure de saisie est dans l'identifiant), même s'il porte une date plus ancienne
  const saisi = (t) => Number(String(t.id || "").split("_")[1]) || Date.parse(t.date) || 0;
  const sorted = [...txs].reverse().sort((a, b) => saisi(b) - saisi(a));
  emptyHint.style.display = sorted.length === 0 ? "block" : "none";
  sorted.forEach(t => {
    const row = document.createElement("div");
    row.className = "tx-row";
    const d = parseDate(t.date), entree = t.type === "revenu";
    row.innerHTML = `
      <div class="tx-main"><span class="tx-note">${escapeAttr(t.note || t.category)}</span><span class="tx-amount ${entree ? "tx-amount-in" : "tx-amount-out"}">${entree ? "+" : "−"}${fmtNum(t.amount)}</span></div>
      <div class="tx-sub"><span class="tx-meta">${d.getDate()}/${d.getMonth() + 1} · ${escapeAttr(t.category)}${t.compte && nomDuCompte(t.compte) ? " · " + escapeAttr(nomDuCompte(t.compte)) : ""}</span><button class="tx-del" data-id="${escapeAttr(t.id)}" aria-label="Supprimer">🗑</button></div>`;
    row.querySelector(".tx-del").addEventListener("click", () => deleteTx(t.id));
    body.appendChild(row);
  });
}

function deleteTx(id) {
  const tx = DATA.transactions.find(t => t.id === id);
  // « Je me paie » : le mouvement de l'activité et celui de l'argent personnel vont ensemble
  const liees = tx && tx.paie ? DATA.transactions.filter(t => t.paie === tx.paie) : (tx ? [tx] : []);
  const msg = tx && tx.category === "Écart d'inventaire" ? "Supprimer cet inventaire ? Le stock revient comme avant et le mois redevient provisoire." : liees.some(t => t.prise) ? "Supprimer « Pris pour la maison » ? Le stock revient et tout ce qui allait avec est effacé." : tx && tx.paie ? (/^(Apport|Reprise)/.test(tx.category) ? "Supprimer cet apport ou cette reprise ? Les deux mouvements (ton argent et l'activité) seront supprimés." : "Supprimer ce paiement « Je me paie » ? Les deux mouvements (l'activité et ton argent) seront supprimés.") : `Supprimer ce mouvement (${tx ? fmtNum(tx.amount) + " " + DATA.settings.currency : "?"}) ?`;
  if (!confirm(msg)) return;
  const ids = new Set(liees.map(t => t.id)); ids.add(id);
  DATA.transactions = DATA.transactions.filter(t => !ids.has(t.id));
  oublierTx([...ids]);
  annulerPaiements(liees);
  // supprimer un remboursement : la dette remonte
  let detteRendue = false;
  liees.forEach(x => { const d = x.detteId && (DATA.dettes || []).find(y => y.id === x.detteId); if (d) { d.montantRestant += x.amount; detteRendue = true; } });
  if (detteRendue) saveDettesData();
  new Set(liees.map(t => monthKeyOf(t.date))).forEach(mk => {
    if (MONTHS_CACHE[mk]) {
      MONTHS_CACHE[mk].transactions = (MONTHS_CACHE[mk].transactions || []).filter(t => !ids.has(t.id));
      saveMonthData(mk);
    }
  });
  renderFinancePanel();
  renderDashboard();
  renderHistorique();
}

/* Efface des mouvements sans confirmation (retrait d'une activité) ; l'autre moitié d'un « Je me paie » reste, détachée de son groupe. */
function effacerMouvements(ids) {
  const set = new Set(ids), paies = new Set();
  oublierTx(ids);
  const marque = (t) => { if (set.has(t.id) && t.paie) paies.add(t.paie); };
  DATA.transactions.forEach(marque);
  Object.keys(MONTHS_CACHE).forEach(mk => ((MONTHS_CACHE[mk] && MONTHS_CACHE[mk].transactions) || []).forEach(marque));
  DATA.transactions = DATA.transactions.filter(t => !set.has(t.id));
  DATA.transactions.forEach(t => { if (t.paie && paies.has(t.paie)) delete t.paie; });
  Object.keys(MONTHS_CACHE).forEach(mk => {
    const b = MONTHS_CACHE[mk]; if (!b || !Array.isArray(b.transactions)) return;
    const avant = b.transactions.length; let change = false;
    b.transactions = b.transactions.filter(t => !set.has(t.id)); if (b.transactions.length !== avant) change = true;
    b.transactions.forEach(t => { if (t.paie && paies.has(t.paie)) { delete t.paie; change = true; } });
    if (change) saveMonthData(mk);
  });
  renderFinancePanel(); renderDashboard(); renderHistorique();
}

function setupFinanceMonthNav() {
  document.getElementById("finPrevMonth").addEventListener("click", () => {
    financeViewMonth--; if (financeViewMonth < 0) { financeViewMonth = 11; financeViewYear--; }
    const mk = `${financeViewYear}-${String(financeViewMonth + 1).padStart(2, "0")}`;
    ensureMonthLoaded(mk).then(renderFinancePanel);
    renderFinancePanel();
  });
  document.getElementById("finNextMonth").addEventListener("click", () => {
    const now = new Date();
    if (financeViewYear === now.getFullYear() && financeViewMonth === now.getMonth()) return;
    financeViewMonth++; if (financeViewMonth > 11) { financeViewMonth = 0; financeViewYear++; }
    const mk = `${financeViewYear}-${String(financeViewMonth + 1).padStart(2, "0")}`;
    ensureMonthLoaded(mk).then(renderFinancePanel);
    renderFinancePanel();
  });
}

/* ---------- Endroit de l'argent (espèces, Mobile Money, banque) ---------- */
const optionsComptes = (sel, persoSeul) => comptesListe(persoSeul).map((c) => `<option value="${escapeAttr(c.id)}"${c.id === sel ? " selected" : ""}>${escapeAttr(c.nom)}</option>`).join("");
const nomDuCompte = (id) => { const c = comptesListe().find((x) => x.id === id); return c ? c.nom : ""; };
/* Espace activité : « + Mouvement » propose Espèces, Mobile Money, Banque de L'activité choisie (celle de la pastille, ou celle qu'on choisit
   quand on est sur « Tout »). Espace personnel : seulement les endroits personnels. */
const optionsListe = (liste, sel) => liste.map((c) => `<option value="${escapeAttr(c.id)}"${c.id === sel ? " selected" : ""}>${escapeAttr(c.nom)}</option>`).join("");
function actModal() {
  const w = document.getElementById("txActWrap"), s = document.getElementById("txAct");
  return (w && !w.hidden && s.value) ? s.value : (activiteChoisie() || ((activitesVives()[0] || {}).id || ""));
}
function majTxAct() {
  const w = document.getElementById("txActWrap"), s = document.getElementById("txAct"); if (!w) return;
  const vives = activitesVives(), garde = s.value;
  w.hidden = !(modeAct && !activiteChoisie() && vives.length > 1);
  s.innerHTML = optionsListe(vives, vives.some((x) => x.id === garde) ? garde : (vives[0] ? vives[0].id : ""));
}
function majTxCompte() {
  const wrap = document.getElementById("txCompteWrap"), sel = document.getElementById("txCompte");
  if (!wrap) return;
  const liste = modeAct ? caissesActivite(actModal()) : comptesListe(true);
  wrap.hidden = !liste.length;
  document.getElementById("txCompteLabel").textContent = (modeAct ? (EN_ ? "Business money · " : "Argent de l'activité · ") : "") + (txType === "depense" ? (EN_ ? "Paid with" : "Payé avec (d'où sort l'argent)") : (EN_ ? "Received on" : "Reçu sur (où entre l'argent)"));
  const defaut = modeAct ? (liste[0] ? liste[0].id : "") : compteParDefaut();
  const garde = sel.value; sel.innerHTML = optionsListe(liste, liste.some((c) => c.id === garde) ? garde : (liste.some((c) => c.id === defaut) ? defaut : (liste[0] ? liste[0].id : "")));
  // argent personnel : on demande à chaque fois où il entre ou d'où il sort
  if (!modeAct && liste.length > 1) sel.insertAdjacentHTML("afterbegin", `<option value="">${EN_ ? "Choose…" : "Choisis…"}</option>`);
  if (!modeAct && liste.length > 1 && !liste.some((c) => c.id === garde)) sel.value = "";
  sel.required = !wrap.hidden;
  majTxDetail();
}

/* ---------- Modale nouveau mouvement ---------- */
let txType = "revenu";
let modeAct = false;   // vrai quand « + Mouvement » est ouvert depuis l'espace activité (étape K2)
// Enregistre un mouvement sans passer par le formulaire (utilisé par le budget : dîme et épargne mises de côté)
async function ajouterMouvement(tx) {
  const mk = monthKeyOf(tx.date);
  await ensureMonthLoaded(mk);
  if (!MONTHS_CACHE[mk]) MONTHS_CACHE[mk] = emptyMonthBucket();
  MONTHS_CACHE[mk].transactions.push(tx);
  saveMonthData(mk);
  renderFinancePanel(); renderDashboard(); renderHistorique();
}
function setupTxModal() {
  const overlay = document.getElementById("txModalOverlay");
  document.getElementById("openTxModal").addEventListener("click", () => openTxModal());
  setupDictee();
  document.getElementById("closeTxModal").addEventListener("click", closeTxModal);
  overlay.addEventListener("click", (e) => { if (e.target === overlay) closeTxModal(); });

  document.querySelectorAll("#txTypeSegmented .seg").forEach(btn => {
    btn.addEventListener("click", () => {
      txType = btn.dataset.type;
      document.querySelectorAll("#txTypeSegmented .seg").forEach(b => b.classList.toggle("active", b === btn));
      fillCategorySelect(); majTxCompte();
    });
  });

  document.getElementById("txFavoris").addEventListener("click", (e) => { const b = e.target.closest("[data-fav]"); if (b) choisirFavori(b.dataset.fav); });
  document.getElementById("txCategory").addEventListener("change", () => { majTxProjet(); majTxDette(); majTxCompte(); });
  document.getElementById("txCategory").addEventListener("change", (e) => { const c = document.getElementById("txCompte"); if (c && achatStockSiSuivi(e.target.value, c.value, parseFloat(document.getElementById("txAmount").value), document.getElementById("txDate").value)) closeTxModal(); });
  document.getElementById("txAct").addEventListener("change", () => {   // K3 bis : changer d'activité change les caisses (et les catégories)
    document.getElementById("txCompte").innerHTML = ""; majTxCompte();
    const sel = document.getElementById("txCategory"), garde = sel.value;
    fillCategorySelect();
    if ([...sel.options].some((o) => o.value === garde)) sel.value = garde;
  });
  document.getElementById("txCompte").addEventListener("change", () => {   // K3 : changer de caisse d'activité change les catégories proposées
    if (!modeAct) return;
    const sel = document.getElementById("txCategory"), garde = sel.value;
    fillCategorySelect();
    if ([...sel.options].some((o) => o.value === garde)) sel.value = garde;
  });
  document.getElementById("txDette").addEventListener("change", majTxDette);
  document.getElementById("txForm").addEventListener("change", majTxDetail);   // N3 : après les autres écouteurs
  document.getElementById("txDetail").addEventListener("click", () => {
    const v = (id) => document.getElementById(id).value;
    closeTxModal(); ouvrirVente(v("txCompte"), parseFloat(v("txAmount")), v("txDate"));
  });
  document.getElementById("txProjet").addEventListener("change", () => { document.getElementById("txProjetNouveau").hidden = document.getElementById("txProjet").value !== "nouveau"; });
  document.getElementById("txForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    // Activité qui suit son stock : un achat de stock passe par la fenêtre détaillée (le montant déjà tapé y est repris)
    if (txType === "depense" && document.getElementById("txCompte") && achatStockSiSuivi(document.getElementById("txCategory").value, document.getElementById("txCompte").value, parseFloat(document.getElementById("txAmount").value), document.getElementById("txDate").value)) { closeTxModal(); return; }
    const amount = parseFloat(document.getElementById("txAmount").value);
    if (!amount || amount <= 0) return;
    const sensProjet = txProjetActif(), choix = document.getElementById("txProjet").value;
    const nomNouveau = document.getElementById("txProjetNom").value.trim();
    if (sensProjet === "depot" && choix === "nouveau" && !nomNouveau) { document.getElementById("txProjetNom").focus(); return; }
    const tx = {
      id: "tx_" + Date.now() + "_" + Math.random().toString(36).slice(2, 7),
      type: txType,
      category: document.getElementById("txCategory").value,
      date: document.getElementById("txDate").value || todayStr(),
      note: document.getElementById("txNote").value.trim(),
      amount,
    };
    if (!document.getElementById("txCompteWrap").hidden && document.getElementById("txCompte").value) { tx.compte = comptePourCategorie(tx.category, document.getElementById("txCompte").value); if (!modeAct) memoriserCompte(tx.compte); }
    if (sensProjet) {   // la barre du projet avance (épargne) ou recule (retrait)
      const proj = projetsListe().find((p) => "id:" + p.id === choix);
      if (!tx.note && (proj || nomNouveau)) tx.note = (sensProjet === "depot" ? "Épargne · " : "Retrait · ") + (proj ? proj.nom : nomNouveau);
      if (proj) appliquerProjets([{ type: "ajout", id: proj.id, montant: (sensProjet === "depot" ? 1 : -1) * Math.round(amount) }]);
      else if (sensProjet === "depot" && choix === "nouveau") appliquerProjets([{ type: "nouveau", nom: nomNouveau, cible: Math.round(Number(document.getElementById("txProjetCible").value) || 0), deja: Math.round(amount) }]);
      if (sensProjet === "depot") {
        if (proj || choix === "nouveau") lierEpargne(tx.id, proj && proj.id, amount, nomNouveau);
        else tx.aRanger = true;
      }
    }
    const actDette = txDetteAction();   // remboursement, emprunt, prêt : la barre de la dette avance, comme avec la dictée
    let dettesTouchees = false;
    if (actDette === "remboursement" || actDette === "recu") {
      const d = (DATA.dettes || []).find((x) => x.id === document.getElementById("txDette").value);
      if (d) {
        let m = Math.round(amount);
        if (m > d.montantRestant && !confirm(`Le montant dépasse le reste (${fmtNum(d.montantRestant)} ${DATA.settings.currency}). Enregistrer seulement ${fmtNum(d.montantRestant)} ${DATA.settings.currency} ?`)) return;
        m = Math.min(m, d.montantRestant);
        d.montantRestant -= m; tx.amount = m; tx.detteId = d.id; dettesTouchees = true;
        if (!tx.note) tx.note = actDette === "remboursement" ? `Remboursement à ${d.nom}` : `${d.nom} m'a remboursé`;
      }
    } else if (actDette === "emprunt" || actDette === "pret") {
      const nom = document.getElementById("txDetteNom").value.trim();
      if (nom) {
        const d = creerOuAugmenter(actDette === "emprunt" ? "dois" : "du", nom, Math.round(amount));
        dettesTouchees = true;
        if (!tx.note) tx.note = actDette === "emprunt" ? `Emprunt à ${d.nom}` : `Prêt à ${d.nom}`;
      }
    }
    if (dettesTouchees) saveDettesData();
    const mk = monthKeyOf(tx.date);
    await ensureMonthLoaded(mk); // au cas où on ajoute une transaction pour un mois pas encore en cache
    if (!MONTHS_CACHE[mk]) MONTHS_CACHE[mk] = emptyMonthBucket();
    MONTHS_CACHE[mk].transactions.push(tx);
    saveMonthData(mk);
    const d = parseDate(tx.date);
    financeViewMonth = d.getMonth(); financeViewYear = d.getFullYear();
    renderFinancePanel();
    renderDashboard();
    renderHistorique();
    closeTxModal();
    apresRevenu(tx);
    if (tx.aRanger) apresEpargne([tx]);
  });
}
/* ============================================================
   DICTÉE DES FINANCES : on raconte, l'app propose, on vérifie, on enregistre.
   ============================================================ */
let dicteeLignes = [];
const dEl = (id) => document.getElementById(id);
/* La voix passe par le micro du clavier du téléphone (saisie vocale) : c'est lui qui écoute sans couper. */
function dicteeOuvrir() {
  dEl("dicteeOverlay").classList.add("open"); dEl("dicteeEtat").textContent = "";
  setTimeout(() => { try { dEl("dicteeTexte").focus(); } catch (e) { /* ignoré */ } }, 250);   // le clavier s'ouvre : il ne reste qu'à toucher son micro
}
function dicteeFermer() { dEl("dicteeOverlay").classList.remove("open"); }
function dicteeAnalyser() {
  const texte = dEl("dicteeTexte").value.trim(), etat = dEl("dicteeEtat");
  if (!texte) { etat.textContent = "Dicte ou écris d'abord ce que tu as dépensé et reçu."; return; }
  dicteeLignes = analyser(texte, { aujourdhui: new Date(), lang: EN_ ? "en" : "fr", projets: projetsListe(), postes: postesDictee() }).map((l, i) => ({ ...l, id: i, garde: true }));
  if (!dicteeLignes.length) { etat.textContent = "Je n'ai trouvé aucun montant. Dis les sommes en chiffres ou en lettres (par exemple « 2 000 pour le transport »)."; dEl("dicteeResultat").innerHTML = ""; return; }
  etat.textContent = "";
  dicteeRendre();
}
const DETTE_CAT_ACTION = { "Emprunt reçu": "emprunt", "Remboursement reçu": "recu", "Prêt accordé": "pret", "Remboursement de dette": "remboursement" };
function dicteeSyncDette(l) {   // la catégorie décide s'il y a un lien avec une dette ou un prêt
  const action = DETTE_CAT_ACTION[l.categorie];
  if (action) l.dette = { action, nom: (l.dette && l.dette.nom) || "" }; else delete l.dette;
}
function dicteeDetteHint(l) {
  if (!l.dette) return "";
  const { action, nom } = l.dette, cur = DATA.settings.currency;
  if (!nom.trim()) return "⚠ Écris le nom de la personne pour que la dette suive.";
  const sens = (action === "emprunt" || action === "remboursement") ? "dois" : "du", d = trouverDette(nom, sens);
  if (action === "emprunt" || action === "pret") return d ? `↳ La ${sens === "dois" ? "dette" : "créance"} de ${escapeAttr(d.nom)} sera augmentée (reste ${fmtNum(d.montantRestant)} ${cur}).` : `↳ ${sens === "dois" ? "Une dette" : "Une créance"} « ${escapeAttr(joliNom(nom))} » sera créée.`;
  if (!d) return `⚠ Je ne trouve ${sens === "dois" ? "aucune dette" : "aucune créance"} à ce nom : seul le mouvement sera enregistré. Choisis un nom de la liste.`;
  return l.montant > d.montantRestant ? `↳ La barre de ${escapeAttr(d.nom)} avancera de ${fmtNum(d.montantRestant)} ${cur} (le montant dépasse le reste).` : `↳ La barre de ${escapeAttr(d.nom)} avancera (reste ${fmtNum(d.montantRestant)} ${cur} avant ce mouvement).`;
}
function dicteeCats(type) { return type === "revenu" ? INCOME_CATEGORIES_DICTEE : EXPENSE_CATEGORIES; }
/* ---- Épargne et projets d'épargne dans la dictée ---- */
function dicteeSyncProjet(l) {   // la catégorie décide s'il y a un lien avec un projet d'épargne
  if (l.type === "depense" && l.categorie === "Épargne") {
    if (!l.projet || l.projet.sens !== "depot") { const r = trouverProjet(l.note || "", projetsListe()); l.projet = { sens: "depot", mode: r.mode, id: r.id, nom: r.nom, candidats: r.candidats || [] }; }
  } else if (l.type === "revenu" && l.categorie === "Retrait d'épargne") {
    if (!l.projet || l.projet.sens !== "retrait") { const r = trouverProjet(l.note || "", projetsListe()); l.projet = { sens: "retrait", mode: r.mode, id: r.id, nom: r.nom, candidats: r.candidats || [] }; }
  } else delete l.projet;
}
function dicteeProjetBloc(l) {
  const p = l.projet; if (!p) return "";
  const projets = projetsListe(), depot = p.sens === "depot";
  const valeur = p.mode === "existant" ? "id:" + p.id : p.mode === "nouveau" ? "nouveau" : p.mode === "choisir" ? "?" : "aucun";
  const opts = [];
  if (p.mode === "choisir") opts.push(`<option value="?" selected>— Choisis le projet —</option>`);
  opts.push(`<option value="aucun"${valeur === "aucun" ? " selected" : ""}>${depot ? "Épargne sans projet" : "Retrait de l'épargne en général"}</option>`);
  projets.forEach((x) => opts.push(`<option value="id:${escapeAttr(x.id)}"${valeur === "id:" + x.id ? " selected" : ""}>${escapeAttr(x.nom)}</option>`));
  if (depot) opts.push(`<option value="nouveau"${valeur === "nouveau" ? " selected" : ""}>➕ Créer un nouveau projet…</option>`);
  const nouveau = p.mode === "nouveau" ? `<input type="text" data-f="projetNom" value="${escapeAttr(p.nom || "")}" placeholder="Nom du projet" aria-label="Nom du projet" maxlength="60"><input type="number" inputmode="numeric" min="0" data-f="projetCible" value="${p.cible || ""}" placeholder="Objectif à atteindre (facultatif)" aria-label="Objectif du projet">` : "";
  return `<div class="dictee-projet"><select data-f="projet" aria-label="Projet d'épargne">${opts.join("")}</select>${nouveau}<p class="small dictee-projet-hint">${dicteeProjetHint(l)}</p></div>`;
}
/* « Mis de côté » : la dictée demande pour quoi (épargne, projet, ou charge fixe) */
function dicteeMdLigne(l) {
  const d = l.dest, cur = DATA.settings.currency;
  const postes = DATA.settings.postes || [], projets = projetsListe();
  const val = d.mode === "poste" ? "p:" + d.id : d.mode === "projet" ? "j:" + d.id : d.mode === "epargne" ? "epargne" : d.mode === "nouveau" ? "nouveau" : "?";
  const sel = (v) => (val === v ? " selected" : "");
  const opts = [];
  if (d.mode === "choisir") opts.push(`<option value="?" selected>— Choisis : mis de côté pour quoi ? —</option>`);
  opts.push(`<optgroup label="Épargne"><option value="epargne"${sel("epargne")}>Épargne sans projet</option>${projets.map((j) => `<option value="j:${escapeAttr(j.id)}"${sel("j:" + j.id)}>${escapeAttr(j.nom)}</option>`).join("")}<option value="nouveau"${sel("nouveau")}>➕ Nouveau projet d'épargne${d.nomSuggere ? " « " + escapeAttr(d.nomSuggere) + " »" : ""}</option></optgroup>`);
  if (postes.length) opts.push(`<optgroup label="Charge fixe">${postes.map((p) => `<option value="p:${escapeAttr(p.id)}"${sel("p:" + p.id)}>${escapeAttr(p.nom)}</option>`).join("")}</optgroup>`);
  const nouveau = d.mode === "nouveau" ? `<input type="text" data-f="mdNom" value="${escapeAttr(d.nom || "")}" placeholder="Nom du projet" aria-label="Nom du projet" maxlength="60"><input type="number" inputmode="numeric" min="0" data-f="mdCible" value="${d.cible || ""}" placeholder="Objectif à atteindre (facultatif)" aria-label="Objectif du projet">` : "";
  return `<div class="dictee-mvt dictee-md${l.garde ? "" : " off"}${d.mode === "choisir" ? " doute" : ""}" data-id="${l.id}">
    <div class="dictee-mvt-t"><label class="dictee-garde"><input type="checkbox" data-f="garde" ${l.garde ? "checked" : ""}> </label><span class="dictee-md-titre">Mis de côté</span>
      <input type="number" inputmode="numeric" min="1" data-f="montant" value="${l.montant}" aria-label="Montant"></div>
    <div class="dictee-projet"><select data-f="mdDest" aria-label="Mis de côté pour quoi ?">${opts.join("")}</select>${nouveau}<p class="small dictee-projet-hint">${dicteeMdHint(l)}</p></div>
    <div class="dictee-mvt-b"><input type="date" data-f="date" value="${l.date}" aria-label="Date">${comptesListe().length ? `<select data-f="compte" aria-label="Pris sur">${optionsComptes(l.compte || compteParDefaut(), true)}</select>` : ""}</div></div>`;
}
function dicteeMdHint(l) {
  const d = l.dest, cur = DATA.settings.currency;
  if (d.mode === "choisir") return "⚠ Choisis pour quoi tu as mis cet argent de côté : épargne, projet, ou charge fixe.";
  if (d.mode === "poste") return `↳ Noté comme « mis de côté » pour « ${escapeAttr(d.nom)} ». Ce n'est pas une dépense : aucun mouvement créé, ton solde ne change pas.`;
  if (d.mode === "epargne") return "↳ Épargne simple : enregistrée comme un mouvement Épargne.";
  if (d.mode === "nouveau") return (d.nom || "").trim() ? `↳ Épargne : un projet « ${escapeAttr(d.nom.trim())} » sera créé avec ${fmtNum(l.montant)} ${cur} déjà mis de côté.` : "⚠ Donne un nom au projet.";
  const x = projetsListe().find((y) => y.id === d.id); if (!x) return "";
  return `↳ Épargne : mouvement créé, et la barre de « ${escapeAttr(x.nom)} » avancera : ${fmtNum(x.deja)} → ${fmtNum(x.deja + l.montant)}${x.cible ? " / " + fmtNum(x.cible) : ""} ${cur}.`;
}
/* Une dépense peut payer une charge fixe (« j'ai payé le loyer ») */
function dicteePosteBloc(l) {
  if (!l.poste) return "";
  const postes = DATA.settings.postes || [];
  return `<div class="dictee-projet"><select data-f="posteLien" aria-label="Charge fixe payée"><option value="">Ne compte pour aucune charge fixe</option>${postes.map((p) => `<option value="${escapeAttr(p.id)}"${p.id === l.poste.id ? " selected" : ""}>Paie : ${escapeAttr(p.nom)}</option>`).join("")}</select>${l.poste.id ? `<p class="small dictee-projet-hint">↳ Compte pour « ${escapeAttr(l.poste.nom)} » : ce qui est déjà mis de côté pour elle sert d'abord à payer.</p>` : ""}</div>`;
}
function dicteeProjetHint(l) {
  const p = l.projet; if (!p) return "";
  const cur = DATA.settings.currency, depot = p.sens === "depot";
  if (p.mode === "choisir") return "⚠ Plusieurs projets ressemblent : choisis lequel, ou crée-en un autre.";
  if (p.mode === "nouveau") return (p.nom || "").trim() ? `↳ Un projet « ${escapeAttr(p.nom.trim())} » sera créé avec ${fmtNum(l.montant)} ${cur} déjà mis de côté.` : "⚠ Donne un nom au projet.";
  if (p.mode === "existant") {
    const x = projetsListe().find((y) => y.id === p.id); if (!x) return "";
    if (depot) return `↳ La barre de « ${escapeAttr(x.nom)} » avancera : ${fmtNum(x.deja)} → ${fmtNum(x.deja + l.montant)}${x.cible ? " / " + fmtNum(x.cible) : ""} ${cur}.`;
    const m = Math.min(l.montant, x.deja);
    return m < l.montant ? `↳ La barre de « ${escapeAttr(x.nom)} » reculera de ${fmtNum(m)} ${cur} (il n'y a que ${fmtNum(x.deja)} dans ce projet). Le retrait entre quand même dans ton solde.` : `↳ La barre de « ${escapeAttr(x.nom)} » reculera : ${fmtNum(x.deja)} → ${fmtNum(x.deja - m)} ${cur}. Cet argent entre dans ton solde : dicte aussi ce que tu en fais.`;
  }
  return depot ? "" : "↳ Aucun projet touché : seul le retrait est enregistré.";
}
function dicteeResume() {
  const ok = dicteeLignes.filter((l) => l.garde && l.montant > 0);
  const entrees = ok.filter((l) => l.type === "revenu").reduce((s, l) => s + l.montant, 0);
  const rev = ok.filter((l) => l.type === "revenu" && !NON_REVENU.includes(l.categorie)).reduce((s, l) => s + l.montant, 0);
  const dep = ok.filter((l) => l.type === "depense").reduce((s, l) => s + l.montant, 0);
  const st = DATA.settings, cur = st.currency;
  const vie = rev * (st.living / 100), depVie = ok.filter((l) => l.type === "depense" && !LIVING_EXCLUDE.includes(l.categorie)).reduce((s, l) => s + l.montant, 0);
  let h = `<div class="dictee-resume"><div class="dictee-ligne"><span>Revenus</span><strong>${fmtNum(rev)} ${cur}</strong></div>${entrees > rev ? `<div class="dictee-ligne"><span>Emprunts et remboursements reçus</span><strong>${fmtNum(entrees - rev)} ${cur}</strong></div>` : ""}<div class="dictee-ligne"><span>Dépenses</span><strong>${fmtNum(dep)} ${cur}</strong></div><div class="dictee-ligne dictee-solde"><span>Solde de cette dictée</span><strong>${fmtNum(entrees - dep)} ${cur}</strong></div>`;
  if (rev > 0) h += `<p class="eyebrow">Sur ces revenus, à mettre de côté</p><div class="dictee-ligne"><span>Dîme (${st.tithe} %)</span><strong>${fmtNum(Math.round(rev * st.tithe / 100))} ${cur}</strong></div>${st.offerings > 0 ? `<div class="dictee-ligne"><span>Offrandes (${st.offerings} %)</span><strong>${fmtNum(Math.round(rev * st.offerings / 100))} ${cur}</strong></div>` : ""}<div class="dictee-ligne"><span>Épargne (${st.savings} %)</span><strong>${fmtNum(Math.round(rev * st.savings / 100))} ${cur}</strong></div><div class="dictee-ligne"><span>Générosité (${st.generosity} %)</span><strong>${fmtNum(Math.round(rev * st.generosity / 100))} ${cur}</strong></div><div class="dictee-ligne dictee-solde"><span>Utilisable pour la vie courante (${st.living} %)</span><strong>${fmtNum(Math.round(vie))} ${cur}</strong></div><div class="dictee-ligne"><span>Dépensé en vie courante</span><strong>${fmtNum(depVie)} ${cur}</strong></div><div class="dictee-ligne dictee-solde"><span>Reste utilisable</span><strong>${fmtNum(Math.round(vie - depVie))} ${cur}</strong></div>`;
  return h + "</div>";
}
function dicteeRendre() {
  const zone = dEl("dicteeResultat");
  const lignes = dicteeLignes.map((l) => l.type === "misdecote" ? dicteeMdLigne(l) : `<div class="dictee-mvt${l.garde ? "" : " off"}${l.doute ? " doute" : ""}" data-id="${l.id}">
    <div class="dictee-mvt-t"><label class="dictee-garde"><input type="checkbox" data-f="garde" ${l.garde ? "checked" : ""}> </label>
      <select data-f="type"><option value="revenu"${l.type === "revenu" ? " selected" : ""}>Revenu</option><option value="depense"${l.type === "depense" ? " selected" : ""}>Dépense</option></select>
      <input type="number" inputmode="numeric" min="1" data-f="montant" value="${l.montant}" aria-label="Montant"></div>
    ${comptesListe().length ? `<select data-f="compte" aria-label="Endroit">${optionsComptes(l.compte || compteParDefaut(), true)}</select>` : ""}
    <select data-f="categorie">${dicteeCats(l.type).map((c) => `<option value="${escapeAttr(c)}"${c === l.categorie ? " selected" : ""}>${escapeAttr(c)}</option>`).join("")}</select>
    <div class="dictee-mvt-b"><input type="text" data-f="note" value="${escapeAttr(l.note)}" placeholder="Note" aria-label="Note"><input type="date" data-f="date" value="${l.date}" aria-label="Date"></div>
    ${l.dette ? `<div class="dictee-dette"><input type="text" list="dicteeNoms" data-f="detteNom" value="${escapeAttr(l.dette.nom)}" placeholder="Nom de la personne" aria-label="Personne"><p class="small dictee-dette-hint">${dicteeDetteHint(l)}</p></div>` : ""}
    ${dicteeProjetBloc(l)}
    ${dicteePosteBloc(l)}
    ${l.doute ? '<p class="small dictee-doute">⚠ À vérifier : je ne suis pas sûr du type ou de la catégorie.</p>' : ""}</div>`).join("");
  const nb = dicteeLignes.filter((l) => l.garde && l.montant > 0).length;
  const noms = [...new Set((DATA.dettes || []).filter(detteOuverte).map((d) => d.nom))];
  zone.innerHTML = `<datalist id="dicteeNoms">${noms.map((n) => `<option value="${escapeAttr(n)}"></option>`).join("")}</datalist><p class="eyebrow">Voici ce que j'ai compris — vérifie avant d'enregistrer</p>${lignes}<div id="dicteeResume">${dicteeResume()}</div><button type="button" class="btn-primary full" id="dicteeEnregistrer" ${nb ? "" : "disabled"}>Enregistrer ${nb} mouvement${nb > 1 ? "s" : ""}</button>`;
}
function dicteeChamp(e) {
  const t = e.target.closest("[data-f]"); if (!t) return;
  const row = t.closest(".dictee-mvt"), l = dicteeLignes.find((x) => String(x.id) === row.dataset.id); if (!l) return;
  const f = t.dataset.f;
  if (l.type === "misdecote") {
    const maj = () => { const h = row.querySelector(".dictee-projet-hint"); if (h) h.innerHTML = dicteeMdHint(l); };
    if (f === "garde") { l.garde = t.checked; dicteeRendre(); return; }
    if (f === "montant") { l.montant = Math.max(0, Math.round(Number(t.value) || 0)); maj(); return; }
    if (f === "date") { l.date = t.value; return; }
    if (f === "compte") { l.compte = t.value; return; }
    if (f === "mdNom") { l.dest.nom = t.value; maj(); return; }
    if (f === "mdCible") { l.dest.cible = Math.max(0, Math.round(Number(t.value) || 0)); return; }
    if (f === "mdDest") {
      const v = t.value;
      if (v === "epargne") l.dest = { mode: "epargne" };
      else if (v === "nouveau") l.dest = { mode: "nouveau", nom: l.dest.nomSuggere || l.dest.nom || "", cible: 0 };
      else if (v.startsWith("j:")) { const x = projetsListe().find((y) => y.id === v.slice(2)); l.dest = x ? { mode: "projet", id: x.id, nom: x.nom } : { mode: "choisir", candidats: [] }; }
      else if (v.startsWith("p:")) { const x = (DATA.settings.postes || []).find((y) => y.id === v.slice(2)); l.dest = x ? { mode: "poste", id: x.id, nom: x.nom } : { mode: "choisir", candidats: [] }; }
      dicteeRendre(); return;
    }
    return;
  }
  if (f === "posteLien") { const x = (DATA.settings.postes || []).find((y) => y.id === t.value); l.poste = { id: x ? x.id : "", nom: x ? x.nom : "" }; if (x && l.type === "depense") l.categorie = posteCat(x); dicteeRendre(); return; }
  if (f === "detteNom") { if (l.dette) l.dette.nom = t.value; const h = row.querySelector(".dictee-dette-hint"); if (h) h.innerHTML = dicteeDetteHint(l); return; }
  if (f === "projetNom" || f === "projetCible") {
    if (l.projet) { if (f === "projetNom") l.projet.nom = t.value; else l.projet.cible = Math.max(0, Math.round(Number(t.value) || 0)); }
    const h = row.querySelector(".dictee-projet-hint"); if (h) h.innerHTML = dicteeProjetHint(l); return;
  }
  if (f === "projet") {
    const v = t.value;
    if (v === "aucun") l.projet = { sens: l.projet.sens, mode: "aucun", candidats: [] };
    else if (v === "nouveau") l.projet = { sens: l.projet.sens, mode: "nouveau", nom: (l.projet.nom && l.projet.mode === "nouveau") ? l.projet.nom : "", cible: 0, candidats: [] };
    else if (v.startsWith("id:")) { const x = projetsListe().find((y) => y.id === v.slice(3)); l.projet = { sens: l.projet.sens, mode: x ? "existant" : "aucun", id: x && x.id, nom: x && x.nom, candidats: [] }; }
    dicteeRendre(); return;
  }
  if (f === "garde") l.garde = t.checked;
  else if (f === "montant") l.montant = Math.max(0, Math.round(Number(t.value) || 0));
  else if (f === "type") { l.type = t.value; if (!dicteeCats(l.type).includes(l.categorie)) l.categorie = l.type === "revenu" ? "Autre revenu" : "Autre dépense"; l.doute = false; dicteeSyncDette(l); dicteeSyncProjet(l); }
  else l[f] = t.value;
  if (f === "categorie") { dicteeSyncDette(l); dicteeSyncProjet(l); l.doute = false; }
  if (f === "montant") { const h = row.querySelector(".dictee-projet-hint"); if (h) h.innerHTML = dicteeProjetHint(l); }
  if (f === "type" || f === "garde" || f === "categorie") { dicteeRendre(); return; }   // la liste des catégories change, ou la ligne se grise
  dEl("dicteeResume").innerHTML = dicteeResume();
  const nb = dicteeLignes.filter((x) => x.garde && x.montant > 0).length, bt = dEl("dicteeEnregistrer");
  if (bt) { bt.disabled = !nb; bt.textContent = `Enregistrer ${nb} mouvement${nb > 1 ? "s" : ""}`; }
}
async function dicteeEnregistrer() {
  const aGarder = dicteeLignes.filter((l) => l.garde && l.montant > 0);
  if (!aGarder.length) return;
  if (aGarder.some((l) => l.projet && l.projet.mode === "choisir")) { dEl("dicteeEtat").textContent = "Choisis d'abord le projet d'épargne concerné (ligne marquée ⚠)."; return; }
  if (aGarder.some((l) => l.projet && l.projet.mode === "nouveau" && !(l.projet.nom || "").trim())) { dEl("dicteeEtat").textContent = "Donne un nom au nouveau projet d'épargne."; return; }
  if (aGarder.some((l) => l.type === "misdecote" && l.dest.mode === "choisir")) { dEl("dicteeEtat").textContent = "Choisis d'abord pour quoi tu as mis de côté (ligne marquée ⚠)."; return; }
  if (aGarder.some((l) => l.type === "misdecote" && l.dest.mode === "nouveau" && !(l.dest.nom || "").trim())) { dEl("dicteeEtat").textContent = "Donne un nom au nouveau projet d'épargne."; return; }
  dEl("dicteeEtat").textContent = "";
  const mois = new Set(), opsMd = [], libres = [], liens = [];
  for (const l of aGarder) {
    const date = l.date || todayStr(), mk = monthKeyOf(date);
    await ensureMonthLoaded(mk);
    if (!MONTHS_CACHE[mk]) MONTHS_CACHE[mk] = emptyMonthBucket();
    const bk = MONTHS_CACHE[mk];
    if (l.type === "misdecote") {
      const d = l.dest;
      if (d.mode === "poste") {   // intention seulement : aucun mouvement, le solde ne bouge pas
        if (!bk.reserves) bk.reserves = {};
        bk.reserves[d.id] = (bk.reserves[d.id] || 0) + l.montant; mois.add(mk);
        continue;
      }
      const nomP = d.mode === "projet" ? d.nom : d.mode === "nouveau" ? (d.nom || "").trim() : "";
      const md = { id: newTxId(), type: "depense", category: "Épargne", date, note: nomP ? "Épargne · " + nomP : "Mis de côté", amount: l.montant, ...(comptesListe().length ? { compte: comptePourCategorie("Épargne", l.compte || compteParDefaut()) } : {}) };
      if (d.mode === "projet" || d.mode === "nouveau") liens.push([md.id, d.mode === "projet" ? d.id : null, l.montant, nomP]);
      else { md.aRanger = true; libres.push(md); }
      bk.transactions.push(md); mois.add(mk);
      if (d.mode === "projet") opsMd.push({ type: "ajout", id: d.id, montant: l.montant });
      else if (d.mode === "nouveau") opsMd.push({ type: "nouveau", nom: nomP, cible: d.cible || 0, deja: l.montant });
      continue;
    }
    const tx = { id: newTxId(), type: l.type, category: l.categorie, date, note: (l.note || "").trim(), amount: l.montant };
    if (comptesListe().length) { tx.compte = comptePourCategorie(tx.category, l.compte || compteParDefaut()); memoriserCompte(tx.compte); }
    if (l.poste && l.poste.id && l.type === "depense") {   // paie une charge fixe : d'abord sur ce qui était mis de côté
      tx.poste = l.poste.id;
      if (!bk.reserves) bk.reserves = {};
      bk.reserves[l.poste.id] = Math.max(0, (bk.reserves[l.poste.id] || 0) - l.montant);
    }
    if (tx.type === "depense" && tx.category === "Épargne") {
      const p = l.projet;
      if (p && (p.mode === "existant" || p.mode === "nouveau")) liens.push([tx.id, p.mode === "existant" ? p.id : null, l.montant, p.nom]);
      else { tx.aRanger = true; libres.push(tx); }
    }
    bk.transactions.push(tx); mois.add(mk);
  }
  mois.forEach((mk) => saveMonthData(mk));
  if (opsMd.length) appliquerProjets(opsMd);
  let dettesTouchees = false;
  aGarder.forEach((l) => {
    if (!l.dette || !l.dette.nom.trim()) return;
    const { action, nom } = l.dette;
    if (action === "emprunt") creerOuAugmenter("dois", nom, l.montant);
    else if (action === "pret") creerOuAugmenter("du", nom, l.montant);
    else if (action === "remboursement") faireAvancer("dois", nom, l.montant);
    else if (action === "recu") faireAvancer("du", nom, l.montant);
    dettesTouchees = true;
  });
  if (dettesTouchees) saveDettesData();
  const opsProjets = [];
  aGarder.forEach((l) => {
    const p = l.projet; if (!p) return;
    const signe = p.sens === "retrait" ? -1 : 1;
    if (p.mode === "existant" && p.id) opsProjets.push({ type: "ajout", id: p.id, montant: signe * l.montant });
    else if (p.mode === "nouveau" && p.sens === "depot") opsProjets.push({ type: "nouveau", nom: p.nom, cible: p.cible || 0, deja: l.montant });
  });
  if (opsProjets.length) appliquerProjets(opsProjets);
  liens.forEach((x) => lierEpargne(...x));
  const d = parseDate(aGarder[aGarder.length - 1].date || todayStr());
  financeViewMonth = d.getMonth(); financeViewYear = d.getFullYear();
  renderFinancePanel(); renderDashboard(); renderHistorique();
  dEl("dicteeTexte").value = ""; dicteeLignes = [];
  if (libres.length) setTimeout(() => { dEl("dicteeOverlay").classList.remove("open"); apresEpargne(libres); }, 0);
  dEl("dicteeResultat").innerHTML = `<p class="dictee-ok">✅ ${aGarder.length} mouvement${aGarder.length > 1 ? "s enregistrés" : " enregistré"}. Le suivi financier est à jour.</p><button type="button" class="btn-secondary full" id="dicteeFermerOk">Fermer</button>`;
  dEl("dicteeEtat").textContent = "";
}
function setupDictee() {
  dEl("openDictee").addEventListener("click", () => (espaceActivite() ? ouvrirDicteeActivite() : dicteeOuvrir()));
  dEl("closeDictee").addEventListener("click", dicteeFermer);
  dEl("dicteeOverlay").addEventListener("click", (e) => { if (e.target === dEl("dicteeOverlay")) dicteeFermer(); });
  dEl("dicteeAnalyser").addEventListener("click", dicteeAnalyser);
  const z = dEl("dicteeResultat");
  z.addEventListener("change", dicteeChamp); z.addEventListener("input", (e) => { if (e.target.matches("input[data-f='montant'],input[data-f='note'],input[data-f='detteNom'],input[data-f='projetNom'],input[data-f='projetCible'],input[data-f='mdNom'],input[data-f='mdCible']")) dicteeChamp(e); });
  z.addEventListener("click", (e) => { if (e.target.id === "dicteeEnregistrer") dicteeEnregistrer(); else if (e.target.id === "dicteeFermerOk") dicteeFermer(); });
}

/* N3 : « Détailler les articles vendus » (Revenu > Ventes d'une activité qui suit son stock) */
function majTxDetail() {
  const b = document.getElementById("txDetail"); if (!b) return;
  b.textContent = EN_ ? "Detail the items sold (or sell on credit)" : "Détailler les articles vendus (ou vendre à crédit)";
  b.hidden = !(txType === "revenu" && !document.getElementById("txCompteWrap").hidden && peutDetailler(document.getElementById("txCategory").value, document.getElementById("txCompte").value));
}

function fillCategorySelect() {
  const sel = document.getElementById("txCategory");
  const cats = modeAct ? categoriesActivite(document.getElementById("txCompte").value)[txType === "revenu" ? "revenu" : "depense"] : (txType === "revenu" ? INCOME_CATEGORIES_DICTEE : EXPENSE_CATEGORIES);
  sel.innerHTML = cats.map(c => `<option value="${c}">${c}</option>`).join("");
  // l'achat de stock ouvre sa propre fenêtre quand on le CHOISIT : il ne doit donc pas être déjà sélectionné
  sel.required = true;
  if (modeAct && txType === "depense" && ["Achats de stock", "Matières et fournitures"].includes(cats[0])) { sel.insertAdjacentHTML("afterbegin", '<option value="">Choisis la catégorie…</option>'); sel.value = ""; }
  majTxProjet();
  majTxDette();
}
/* Dette, prêt, remboursement saisi à la main : on choisit la personne et sa barre avance, comme avec la dictée */
function txDetteAction() { return DETTE_CAT_ACTION[document.getElementById("txCategory").value] || ""; }
function majTxDette() {
  const act = txDetteAction(), wrap = document.getElementById("txDetteWrap"), sel = document.getElementById("txDette"), nom = document.getElementById("txDetteNom");
  wrap.hidden = !act;
  if (!act) return;
  const rembourse = act === "remboursement" || act === "recu", sens = (act === "remboursement" || act === "emprunt") ? "dois" : "du";
  document.getElementById("txDetteLabel").textContent = act === "remboursement" ? "À qui je rembourse" : act === "recu" ? "Qui me rembourse" : act === "emprunt" ? "Auprès de qui j'ai emprunté" : "À qui j'ai prêté";
  sel.hidden = !rembourse; nom.hidden = rembourse;
  const hint = document.getElementById("txDetteHint");
  if (rembourse) {
    const garde = sel.value, ouvertes = (DATA.dettes || []).filter((d) => sensDe(d) === sens && detteOuverte(d));
    sel.innerHTML = `<option value="">${ouvertes.length ? "Choisir la personne…" : (sens === "dois" ? "Aucune dette ouverte" : "Personne ne me doit")}</option>` + ouvertes.map((d) => `<option value="${escapeAttr(d.id)}">${escapeAttr(d.nom)} · reste ${fmtNum(d.montantRestant)} ${DATA.settings.currency}</option>`).join("");
    if ([...sel.options].some((o) => o.value === garde)) sel.value = garde;
    const d = ouvertes.find((x) => x.id === sel.value);
    hint.textContent = d ? `↳ La barre de ${d.nom} avancera.` : (ouvertes.length ? "Sans choix, seul le mouvement est enregistré : aucune barre n'avance." : "");
  } else {
    document.getElementById("txDetteNoms").innerHTML = [...new Set((DATA.dettes || []).filter((d) => sensDe(d) === sens).map((d) => d.nom))].map((n) => `<option value="${escapeAttr(n)}">`).join("");
    hint.textContent = "Écris le nom : la dette ou le prêt de cette personne sera créé, ou augmenté s'il existe déjà.";
  }
}
/* M2 : « − Retirer une somme » d'un projet d'épargne (coussin compris) : ouvre + Mouvement sur Revenu › Retrait d'épargne, projet déjà choisi */
function ouvrirRetraitEpargne(id) {
  openTxModal();
  const cat = document.getElementById("txCategory");
  if (![...cat.options].some((o) => o.value === "Retrait d'épargne")) return;
  cat.value = "Retrait d'épargne";
  majTxProjet();
  const sel = document.getElementById("txProjet");
  if ([...sel.options].some((o) => o.value === "id:" + id)) sel.value = "id:" + id;
  const m = document.getElementById("txAmount"); if (m) setTimeout(() => m.focus(), 50);
}
/* « + Ajouter une somme » d'un projet d'épargne : ouvre + Mouvement sur Dépense › Épargne, projet déjà choisi (même chemin que + Mouvement :
   mouvement écrit, barre du projet avancée, argent disponible diminué de l'endroit choisi) */
function ouvrirAjoutEpargne(id) {
  openTxModal();
  const seg = document.querySelector('#txTypeSegmented [data-type="depense"]'); if (seg) seg.click();
  const cat = document.getElementById("txCategory");
  if (![...cat.options].some((o) => o.value === "Épargne")) return;
  cat.value = "Épargne";
  cat.dispatchEvent(new Event("change"));
  const sel = document.getElementById("txProjet");
  if ([...sel.options].some((o) => o.value === "id:" + id)) sel.value = "id:" + id;
  const m = document.getElementById("txAmount"); if (m) setTimeout(() => m.focus(), 50);
}
/* Épargne ou retrait d'épargne saisi à la main : on peut choisir le projet touché */
function txProjetActif() {
  const c = document.getElementById("txCategory").value;
  return (txType === "depense" && c === "Épargne") ? "depot" : (txType === "revenu" && c === "Retrait d'épargne") ? "retrait" : "";
}
function majTxProjet() {
  const sens = txProjetActif(), wrap = document.getElementById("txProjetWrap"), sel = document.getElementById("txProjet");
  wrap.hidden = !sens;
  if (!sens) return;
  const garde = sel.value;
  document.getElementById("txProjetLabel").textContent = sens === "depot" ? "Projet d'épargne concerné" : "Projet dont on retire";
  const opts = [`<option value="aucun">${sens === "depot" ? "Épargne sans projet" : "Retrait de l'épargne en général"}</option>`];
  projetsListe().forEach((p) => opts.push(`<option value="id:${escapeAttr(p.id)}">${escapeAttr(p.nom)}</option>`));
  if (sens === "depot") opts.push(`<option value="nouveau">➕ Créer un nouveau projet…</option>`);
  sel.innerHTML = opts.join("");
  if ([...sel.options].some((o) => o.value === garde)) sel.value = garde;
  document.getElementById("txProjetNouveau").hidden = sel.value !== "nouveau";
}
function openTxModal() {
  modeAct = espaceActivite();
  const bd = document.getElementById("txEspace");
  if (bd) { bd.hidden = !modeAct; const nomAct = modeAct ? ((activitesVives().find((x) => x.id === activiteChoisie()) || {}).nom || "") : "";   // K3 ter : on rappelle l'activité choisie, sans rien demander
    bd.textContent = modeAct ? (nomAct ? (EN_ ? "🏪 In my business: " + nomAct + ". This entry goes into its till, not your personal money." : "🏪 Dans l'activité : " + nomAct + ". Ce mouvement va dans sa caisse, pas dans ton argent personnel.") : (EN_ ? "🏪 In my business: this entry goes into the business till, not your personal money." : "🏪 Dans mon activité : ce mouvement va dans la caisse de l'activité, pas dans ton argent personnel.")) : ""; }
  document.getElementById("txModalTitle").textContent = modeAct ? (EN_ ? "New entry · business" : "Nouveau mouvement · activité") : (EN_ ? "New entry" : "Nouveau mouvement");
  txType = "revenu";
  document.querySelectorAll("#txTypeSegmented .seg").forEach(b => b.classList.toggle("active", b.dataset.type === "revenu"));
  fillCategorySelect();
  document.getElementById("txForm").reset();
  document.getElementById("txDate").value = todayStr();
  document.getElementById("txProjet").innerHTML = "";
  fillCategorySelect();
  document.getElementById("txAct").innerHTML = ""; majTxAct();
  document.getElementById("txCompte").innerHTML = ""; majTxCompte();
  if (modeAct) fillCategorySelect();   // les catégories suivent le modèle de la caisse choisie (K3)
  majTxDetail();
  majTxFavoris();
  document.getElementById("txModalOverlay").classList.add("open");
}
/* Dépenses fréquentes : un toucher remplit le formulaire (type, catégorie, montant, note) ; la personne vérifie puis enregistre. */
function majTxFavoris() {
  const wrap = document.getElementById("txFavoris"), l = favorisListe();
  wrap.hidden = !l.length; if (!l.length) { wrap.innerHTML = ""; return; }
  wrap.innerHTML = `<span class="small">${EN_ ? "Frequent expenses" : "Dépenses fréquentes"}</span><div class="tx-fav-liste">${l.map((f) => `<button type="button" class="tx-fav" data-fav="${escapeAttr(f.id)}">${escapeAttr(f.nom)} · ${fmtNum(f.montant)}</button>`).join("")}</div>`;
}
function choisirFavori(id) {
  const f = favorisListe().find((x) => x.id === id); if (!f) return;
  document.querySelector('#txTypeSegmented [data-type="depense"]').click();
  const cat = document.getElementById("txCategory"); if ([...cat.options].some((o) => o.value === f.categorie)) { cat.value = f.categorie; cat.dispatchEvent(new Event("change")); }
  document.getElementById("txAmount").value = f.montant; document.getElementById("txNote").value = f.nom;
  document.getElementById("txForm").querySelector('[type="submit"]').scrollIntoView({ behavior: "smooth", block: "center" });
}
function closeTxModal() {
  document.getElementById("txModalOverlay").classList.remove("open");
}

/* ============================================================
   HISTORIQUE
   ============================================================ */
function renderHistorique() {
  // S'assure que les mois nécessaires (5 dernières semaines + 6 derniers mois) sont chargés,
  // puis affiche — et réaffiche automatiquement une fois le chargement terminé si besoin.
  const neededMonths = new Set();
  for (let i = 34; i >= 0; i--) neededMonths.add(monthKeyOf(addDays(todayStr(), -i)));
  const now = new Date();
  for (let i = 5; i >= 0; i--) {
    let m = now.getMonth() - i, y = now.getFullYear();
    while (m < 0) { m += 12; y--; }
    neededMonths.add(`${y}-${String(m + 1).padStart(2, "0")}`);
  }
  const missing = [...neededMonths].filter(mk => !LOADED_MONTHS.has(mk));
  if (missing.length > 0) {
    ensureMonthsLoaded(missing, renderHistorique);
  }

  const grid = document.getElementById("historyCalendar");
  grid.innerHTML = "";
  const days = 35;
  for (let i = days - 1; i >= 0; i--) {
    const ds = addDays(todayStr(), -i);
    const p = dayPercent(ds);
    const d = parseDate(ds);
    const cell = document.createElement("div");
    let cls = "cal-cell";
    if (p >= 80) cls += " lvl2"; else if (p > 0) cls += " lvl1";
    cell.className = cls;
    cell.title = `${fmtLong(ds)} — ${p}%`;
    cell.textContent = d.getDate();
    grid.appendChild(cell);
  }

  const chart = document.getElementById("financeHistoryChart");
  chart.innerHTML = "";
  let maxVal = 1;
  const months = [];
  for (let i = 5; i >= 0; i--) {
    let m = now.getMonth() - i, y = now.getFullYear();
    while (m < 0) { m += 12; y--; }
    const { revenus, depenses } = monthTotals(y, m);   // « revenus » = sans les emprunts, remboursements reçus ni retraits d'épargne
    months.push({ m, y, net: revenus - depenses });
    maxVal = Math.max(maxVal, Math.abs(revenus - depenses));
  }
  months.forEach(mo => {
    const h = Math.max(4, (Math.abs(mo.net) / maxVal) * 110);
    const col = document.createElement("div");
    col.className = "bar-col";
    col.innerHTML = `<div class="bar" style="height:${h}px; background:${mo.net >= 0 ? 'var(--sage)' : 'var(--brick)'};" title="${fmtNum(mo.net)} ${DATA.settings.currency}"></div><span class="bar-label">${MONTHS_FR[mo.m].slice(0,3)}</span>`;
    chart.appendChild(col);
  });
}

/* ============================================================
   RÉGLAGES
   ============================================================ */
function setupSettings() {
  ["settingTithe","settingOfferings","settingSavings","settingGenerosity","settingLiving"].forEach(id => {
    document.getElementById(id).addEventListener("input", updateSettingsSum);
  });

  document.getElementById("saveSettings").addEventListener("click", () => {
    DATA.settings.currency = document.getElementById("settingCurrency").value.trim() || "FCFA";
    DATA.settings.tithe = Number(document.getElementById("settingTithe").value) || 0;
    DATA.settings.offerings = Number(document.getElementById("settingOfferings").value) || 0;
    DATA.settings.savings = Number(document.getElementById("settingSavings").value) || 0;
    DATA.settings.generosity = Number(document.getElementById("settingGenerosity").value) || 0;
    DATA.settings.living = Number(document.getElementById("settingLiving").value) || 0;
    saveSettingsData();
    renderDashboard(); renderFinancePanel();
    const btn = document.getElementById("saveSettings");
    const original = btn.textContent;
    btn.textContent = "Enregistré ✓";
    setTimeout(() => btn.textContent = original, 1400);
  });

  document.getElementById("partageCours").addEventListener("click", () => {
    if (!confirm("Adopter le partage du cours : dîme 10 %, offrandes 5 %, épargne 10 %, générosité 5 %, vie courante 70 % ?")) return;
    Object.assign(DATA.settings, PARTAGE_COURS);
    saveSettingsData();
    setupSettingsValues(); renderDashboard(); renderFinancePanel();
  });

  document.getElementById("exportData").addEventListener("click", exportData);
  document.getElementById("importData").addEventListener("change", importData);
  document.getElementById("resetData").addEventListener("click", async () => {
    if (confirm("Es-tu sûr de vouloir effacer toutes tes données (spirituel + finance + agenda) ? Cette action est irréversible et sera aussi supprimée du cloud.")) {
      DATA = defaultData();
      MONTHS_CACHE = {};
      LOADED_MONTHS = new Set();
      restaurerBudget({});   // le budget (soldes, virements, corrections…) et le stock vivent à part : sans ceci ils restaient
      restaurerStock({});
      saveSettingsData();
      saveAgendaData();
      saveDettesData();
      if (CURRENT_USER) {
        try { await window.AbbaSync.deleteAllMonths(CURRENT_USER.uid); } catch (err) { console.error(err); }
      }
      const mk = todayStr().slice(0, 7);
      LOADED_MONTHS.add(mk);
      MONTHS_CACHE[mk] = emptyMonthBucket();
      rebuildCombinedData();
      setupSettingsValues();
      renderSpiritualPanel(); renderFinancePanel(); renderDashboard(); renderHistorique(); renderAgendaPanel();
    }
  });
}
/* « Supprimer mes données Finance » : on lit tous les mois du compte, on calcule, puis on enregistre. */
async function appliquerEffacement(portee, actId) {
  if (!CURRENT_USER || !navigator.onLine || !SETTINGS_RECUES || !budgetPret() || !stockActuel()) throw new Error("connexion nécessaire");
  const tous = await window.AbbaSync.loadAllMonths(CURRENT_USER.uid);
  const mois = {};
  Object.entries(tous).forEach(([mk, m]) => { mois[mk] = { spiritual: m.spiritual || {}, journal: m.journal || {}, transactions: m.transactions || [], reserves: m.reserves || {} }; });
  const res = effacer({ mois, budget: budgetActuel(), stock: stockActuel(), dettes: DATA.dettes || [], settings: DATA.settings }, portee, actId);
  const changes = Object.keys(res.mois).filter((mk) => JSON.stringify(res.mois[mk]) !== JSON.stringify(mois[mk]));
  Object.entries(res.mois).forEach(([mk, m]) => { MONTHS_CACHE[mk] = m; LOADED_MONTHS.add(mk); });
  rebuildCombinedData();
  DATA.dettes = res.dettes; DATA.settings = res.settings;
  restaurerStock(res.stock);
  restaurerBudget(res.budget);
  saveDettesData(); saveSettingsData();
  await Promise.all(changes.map((mk) => window.AbbaSync.saveMonth(CURRENT_USER.uid, mk, res.mois[mk])));
  setupSettingsValues();
  renderFinancePanel(); renderDashboard(); renderHistorique();
}

function setupSettingsValues() {
  const s = DATA.settings;
  document.getElementById("settingCurrency").value = s.currency;
  document.getElementById("settingTithe").value = s.tithe;
  document.getElementById("settingOfferings").value = s.offerings || 0;
  document.getElementById("settingSavings").value = s.savings;
  document.getElementById("partageCours").hidden = Object.entries(PARTAGE_COURS).every(([k, v]) => s[k] === v);
  document.getElementById("settingGenerosity").value = s.generosity;
  document.getElementById("settingLiving").value = s.living;
  updateSettingsSum();
  renderPostesSettingsList();
}
function updateSettingsSum() {
  const total = ["settingTithe","settingOfferings","settingSavings","settingGenerosity","settingLiving"]
    .reduce((s, id) => s + (Number(document.getElementById(id).value) || 0), 0);
  const el = document.getElementById("settingsSum");
  el.textContent = `Total actuel : ${total}%`;
  el.className = "settings-sum " + (total === 100 ? "ok" : "bad");
}

async function exportData() {
  const btn = document.getElementById("exportData");
  const original = btn.textContent;
  btn.textContent = "Préparation…";
  try {
    let allMonths = {};
    if (CURRENT_USER) {
      allMonths = await window.AbbaSync.loadAllMonths(CURRENT_USER.uid); // garantit un export complet, même les mois pas encore ouverts sur cet appareil
    } else {
      allMonths = MONTHS_CACHE;
    }
    const merged = { settings: DATA.settings, agenda: DATA.agenda, budget: budgetActuel(), stock: stockActuel(), spiritual: {}, journal: {}, transactions: [], reserves: {} };
    Object.entries(allMonths).forEach(([mk, m]) => {
      Object.assign(merged.spiritual, m.spiritual || {});
      Object.assign(merged.journal, m.journal || {});
      merged.transactions.push(...(m.transactions || []));
      if (m.reserves && Object.keys(m.reserves).length) merged.reserves[mk] = m.reserves;
    });
    const blob = new Blob([JSON.stringify(merged, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `abba-life-donnees-${todayStr()}.json`;
    a.click();
    URL.revokeObjectURL(url);
  } catch (err) {
    alert("Impossible de préparer l'export. Vérifie ta connexion.");
    console.error(err);
  }
  btn.textContent = original;
}
async function importData(e) {
  const file = e.target.files[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = async () => {
    try {
      const parsed = JSON.parse(reader.result);
      if (!parsed || typeof parsed !== "object") throw new Error("format invalide");

      DATA.settings = parsed.settings ? completerReglages(parsed.settings) : DATA.settings;
      DATA.agenda = parsed.agenda || [];
      DATA.dettes = parsed.dettes || [];
      saveSettingsData();
      saveAgendaData();
      saveDettesData();
      if (parsed.budget) restaurerBudget(parsed.budget);
      if (parsed.stock) restaurerStock(parsed.stock);

      // Répartit les données importées par mois, comme le fait la migration automatique
      const buckets = {};
      function bucket(mk) { if (!buckets[mk]) buckets[mk] = emptyMonthBucket(); return buckets[mk]; }
      Object.entries(parsed.spiritual || {}).forEach(([date, val]) => { bucket(monthKeyOf(date)).spiritual[date] = val; });
      Object.entries(parsed.journal || {}).forEach(([date, val]) => { bucket(monthKeyOf(date)).journal[date] = val; });
      (parsed.transactions || []).forEach((tx) => { bucket(monthKeyOf(tx.date) || "sans-date").transactions.push(tx); });
      Object.entries(parsed.reserves || {}).forEach(([mk, res]) => { bucket(mk).reserves = res; });

      MONTHS_CACHE = buckets;
      LOADED_MONTHS = new Set(Object.keys(buckets));
      rebuildCombinedData();
      if (CURRENT_USER) {
        await Promise.all(Object.entries(buckets).map(([mk, data]) => window.AbbaSync.saveMonth(CURRENT_USER.uid, mk, data)));
      }

      setupSettingsValues();
      renderSpiritualPanel(); renderFinancePanel(); renderDashboard(); renderHistorique(); renderAgendaPanel();
    } catch (err) {
      alert("Ce fichier ne semble pas être un export valide d'ABBA Life.");
      console.error(err);
    }
  };
  reader.readAsText(file);
  e.target.value = "";
}
