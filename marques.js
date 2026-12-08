/* ============================================================
   SURLIGNAGES ET SIGNETS de la Bible (page /lire/) — users/{uid}/marques/{livre_chapitre_verset}
   - Un verset choisi montre sous lui une petite barre : 4 couleurs, « effacer », signet.
   - Les versets marqués se voient dans le texte (fond de couleur, 🔖).
   - Le bouton 🔖 de la barre du haut ouvre « Mes signets et surlignages » (un toucher mène au verset).
   - Sans compte : on lit, on écoute, on cherche ; pour marquer, connexion demandée puis retour au verset.
   ============================================================ */
const S = () => window.AbbaSync;
const B = () => window.AbbaBible;
const EN = () => { try { return localStorage.getItem("abba_lang") === "en"; } catch { return false; } };
const T = (fr, en) => (EN() ? en : fr);
const esc = (x) => String(x).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

const COULEURS = ["jaune", "vert", "bleu", "rose"];
const NOMS = { jaune: ["Jaune", "Yellow"], vert: ["Vert", "Green"], bleu: ["Bleu", "Blue"], rose: ["Rose", "Pink"] };
const M = { user: null, liste: [], map: new Map(), unsub: null, filtre: "tous" };

const cle = (l, c, v) => `${l}_${c}_${v}`;
const ctx = () => { const x = B() && B().contexte && B().contexte(); return x && x.l ? x : null; };

/* ---------- Abonnement aux marques de la personne connectée ---------- */
function ecouter() {
  if (M.unsub) { try { M.unsub(); } catch { /* ignoré */ } M.unsub = null; }
  M.liste = []; M.map = new Map();
  if (!M.user || !S() || !S().watchMarques) { majTout(); return; }
  M.unsub = S().watchMarques(M.user.uid, (l) => {
    M.liste = l.filter((m) => m && m.l && m.c && m.v);
    M.map = new Map(M.liste.map((m) => [cle(m.l, m.c, m.v), m]));
    majTout();
  });
}
function surConnexion(u) { M.user = u || null; ecouter(); }
if (S() && S().watchAuth) S().watchAuth(surConnexion);
else window.addEventListener("load", () => { if (S() && S().watchAuth) S().watchAuth(surConnexion); });

/* ---------- Affichage dans le texte ---------- */
function majTexte() {
  const x = ctx();
  document.querySelectorAll("#bibTexte .bib-verset").forEach((p) => {
    COULEURS.forEach((c) => p.classList.remove("m-" + c));
    const old = p.querySelector(":scope > .bib-signet");
    const m = x ? M.map.get(cle(x.l, x.c, Number(p.dataset.v))) : null;
    if (m && m.couleur) p.classList.add("m-" + m.couleur);
    if (m && m.signet) {
      if (!old) {
        const s = document.createElement("span");
        s.className = "bib-signet"; s.textContent = "🔖"; s.setAttribute("aria-label", T("Signet", "Bookmark"));
        const sup = p.querySelector(":scope > sup");
        p.insertBefore(s, sup || p.firstChild);
      }
    } else if (old) old.remove();
  });
}

/* ---------- Barre sous le verset choisi ---------- */
function majBarre() {
  document.querySelectorAll("#bibTexte .m-barre").forEach((b) => b.remove());
  if (B() && B().enEcoute && B().enEcoute()) return;            // pendant l'écoute le verset avance tout seul : pas de barre
  const p = document.querySelector("#bibTexte .bib-verset.actif");
  const x = ctx();
  if (!p || !x) return;
  const m = M.map.get(cle(x.l, x.c, Number(p.dataset.v))) || {};
  const bar = document.createElement("div");
  bar.className = "m-barre"; bar.setAttribute("role", "group"); bar.setAttribute("aria-label", T("Surligner ou marquer ce verset", "Highlight or bookmark this verse"));
  bar.innerHTML = COULEURS.map((c) => `<button type="button" class="m-dot m-fond-${c}${m.couleur === c ? " on" : ""}" data-mc="${c}" aria-label="${esc(T("Surligner en ", "Highlight ") + T(NOMS[c][0], NOMS[c][1]).toLowerCase())}"></button>`).join("")
    + `<button type="button" class="m-eff" data-mc="" aria-label="${esc(T("Enlever le surlignage", "Remove highlight"))}"${m.couleur ? "" : " disabled"}>✕</button>`
    + `<span class="m-sep"></span>`
    + `<button type="button" class="m-sig${m.signet ? " on" : ""}" data-ms="1" aria-pressed="${m.signet ? "true" : "false"}" aria-label="${esc(m.signet ? T("Retirer le signet", "Remove bookmark") : T("Poser un signet", "Add bookmark"))}">🔖</button>`;
  p.insertAdjacentElement("afterend", bar);
}
function majTout() { majTexte(); majBarre(); if (M.ouvert) dessinerListe(); }
window.addEventListener("abba-bible-rendu", majTout);
window.addEventListener("abba-bible-choix", () => { majTexte(); majBarre(); });

/* ---------- Actions ---------- */
function demanderConnexion(titre, texte) {
  window.dispatchEvent(new CustomEvent("abba-connexion-demandee", { detail: { titre, texte } }));
}
function enregistrer(l, c, v, couleur, signet) {
  const k = cle(l, c, v);
  // affichage immédiat, avant la réponse du serveur
  if (!couleur && !signet) M.map.delete(k); else M.map.set(k, { l, c, v, couleur: couleur || "", signet: !!signet });
  M.liste = [...M.map.values()];
  majTout();
  S().saveMarque(M.user.uid, l, c, v, couleur, signet).catch(() => {});
}
document.addEventListener("click", (e) => {
  const b = e.target.closest && e.target.closest(".m-barre button");
  if (!b) return;
  const p = b.closest(".m-barre").previousElementSibling, x = ctx();
  if (!p || !x) return;
  const v = Number(p.dataset.v);
  if (!M.user) { demanderConnexion(T("Surligner et marquer", "Highlight and bookmark"), T("Pour garder tes surlignages et tes signets, connecte-toi à ton compte ABBA. Tu reviens ici, au même verset.", "To keep your highlights and bookmarks, sign in to your ABBA account. You come back here, to the same verse.")); return; }
  const m = M.map.get(cle(x.l, x.c, v)) || {};
  if (b.dataset.ms) enregistrer(x.l, x.c, v, m.couleur || "", !m.signet);
  else if (b.dataset.mc !== undefined) enregistrer(x.l, x.c, v, b.dataset.mc === m.couleur ? "" : b.dataset.mc, !!m.signet);
});

/* ---------- Liste « Mes signets et surlignages » ---------- */
let panneau = null;
function creerPanneau() {
  panneau = document.createElement("div");
  panneau.id = "marquesPanneau"; panneau.hidden = true; panneau.setAttribute("role", "dialog"); panneau.setAttribute("aria-modal", "true");
  panneau.addEventListener("click", (e) => {
    if (e.target === panneau || e.target.closest("[data-mp=\"fermer\"]")) { fermerListe(); return; }
    const f = e.target.closest("[data-mf]");
    if (f) { M.filtre = f.dataset.mf; dessinerListe(); return; }
    const c = e.target.closest("[data-mp=\"connexion\"]");
    if (c) { fermerListe(); demanderConnexion(T("Mes signets et surlignages", "My bookmarks and highlights"), T("Pour retrouver tes signets et tes surlignages, connecte-toi à ton compte ABBA. Tu reviens ici, à la même page.", "To find your bookmarks and highlights, sign in to your ABBA account. You come back here, to the same page.")); return; }
    const r = e.target.closest("[data-ml]");
    if (r) { const l = Number(r.dataset.ml), ch = Number(r.dataset.mch), v = Number(r.dataset.mv); fermerListe(); if (B() && B().aller) B().aller(l, ch, v); }
  });
  document.body.appendChild(panneau);
}
function ouvrirListe() { if (!panneau) creerPanneau(); M.ouvert = true; panneau.hidden = false; dessinerListe(); }
function fermerListe() { M.ouvert = false; if (panneau) panneau.hidden = true; }
const filtres = () => [["tous", T("Tout", "All")], ["signets", "🔖"], ...COULEURS.map((c) => [c, `<span class="m-dot-s m-fond-${c}"></span>`])];
let jeton = 0;
function dessinerListe() {
  if (!panneau || panneau.hidden) return;
  const tete = `<div class="mp-tete"><h3>${T("Mes signets et surlignages", "My bookmarks and highlights")}</h3><button type="button" class="mp-x" data-mp="fermer" aria-label="${T("Fermer", "Close")}">✕</button></div>`;
  if (!M.user) {
    panneau.innerHTML = `<div class="mp-carte">${tete}<p class="mp-vide">${T("Pour garder tes signets et tes surlignages, connecte-toi à ton compte ABBA.", "To keep your bookmarks and highlights, sign in to your ABBA account.")}</p><button type="button" class="mp-oui" data-mp="connexion">${T("Me connecter", "Sign in")}</button></div>`;
    return;
  }
  let l = [...M.liste];
  if (M.filtre === "signets") l = l.filter((m) => m.signet);
  else if (COULEURS.includes(M.filtre)) l = l.filter((m) => m.couleur === M.filtre);
  l.sort((a, b) => a.l - b.l || a.c - b.c || a.v - b.v);
  const chips = filtres().map(([k, lib]) => `<button type="button" class="mp-f${M.filtre === k ? " on" : ""}" data-mf="${k}">${lib}</button>`).join("");
  const corps = l.length ? l.map((m) => `<button type="button" class="mp-it" data-ml="${m.l}" data-mch="${m.c}" data-mv="${m.v}"><span class="mp-marques">${m.couleur ? `<span class="m-dot-s m-fond-${m.couleur}"></span>` : ""}${m.signet ? "🔖" : ""}</span><span class="mp-ref">${esc(B().nom(m.l))} ${m.c}:${m.v}</span><span class="mp-txt" data-t="${cle(m.l, m.c, m.v)}"></span></button>`).join("")
    : `<p class="mp-vide">${M.liste.length ? T("Rien dans ce filtre.", "Nothing in this filter.") : T("Rien pour l'instant. Touche un verset, puis une couleur ou le signet.", "Nothing yet. Tap a verse, then a colour or the bookmark.")}</p>`;
  panneau.innerHTML = `<div class="mp-carte">${tete}<div class="mp-filtres">${chips}</div><div class="mp-liste">${corps}</div></div>`;
  // le début du verset s'ajoute au fur et à mesure (la Bible garde les textes sur le téléphone)
  const moi = ++jeton;
  l.slice(0, 80).forEach(async (m) => {
    try {
      const t = await B().texteVerset(m.l, m.c, m.v);
      if (moi !== jeton) return;
      const el = panneau.querySelector(`[data-t="${cle(m.l, m.c, m.v)}"]`);
      if (el) el.textContent = t.length > 110 ? t.slice(0, 108) + "…" : t;
    } catch { /* ignoré */ }
  });
}
// bouton 🔖 dans la barre du haut, à côté du bouton jour/nuit
function boutonListe() {
  const o = document.getElementById("lireOutils");
  if (!o || document.getElementById("lireMarques")) return !!o;
  const b = document.createElement("button");
  b.id = "lireMarques"; b.type = "button"; b.textContent = "🔖";
  b.setAttribute("aria-label", T("Mes signets et surlignages", "My bookmarks and highlights"));
  b.addEventListener("click", ouvrirListe);
  o.insertBefore(b, o.firstChild);
  return true;
}
if (!boutonListe()) { let n = 0; const t = setInterval(() => { if (boutonListe() || ++n > 40) clearInterval(t); }, 250); }
