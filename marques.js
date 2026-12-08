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
const M = { user: null, liste: [], map: new Map(), unsub: null, filtre: "tous", mode: "", choisi: "" };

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
  document.querySelectorAll("#bibTexte .m-menu, #bibTexte .m-plus").forEach((b) => b.remove());
  const p = document.querySelector("#bibTexte .bib-verset.actif");
  const x = ctx();
  if (!p || !x) return;
  const k = cle(x.l, x.c, Number(p.dataset.v));
  if (k !== M.choisi) { M.choisi = k; M.mode = ""; }   // autre verset : tout se replie
  const plus = document.createElement("button");
  plus.type = "button"; plus.className = "m-plus"; plus.textContent = "⋯";
  plus.setAttribute("aria-label", T("Actions sur ce verset", "Verse actions")); plus.setAttribute("aria-expanded", M.mode ? "true" : "false");
  p.appendChild(plus);
  if (M.mode === "menu") {
    const menu = document.createElement("div");
    menu.className = "m-menu";
    const sig = (M.map.get(k) || {}).signet;
    menu.innerHTML = [["couleurs", "🖍️", T("Surligner", "Highlight")], ["signet", "🔖", sig ? T("Retirer le signet", "Remove bookmark") : T("Poser un signet", "Bookmark")], ["copier", "📋", T("Copier", "Copy")], ["partager", "📤", T("Partager", "Share")], ["comparer", "⇄", T("Comparer", "Compare")]]
      .map(([a, i, t]) => `<button type="button" data-ma="${a}"><span aria-hidden="true">${i}</span>${t}</button>`).join("");
    p.insertAdjacentElement("afterend", menu);
  }
  if (M.mode !== "couleurs") return;
  const m = M.map.get(cle(x.l, x.c, Number(p.dataset.v))) || {};
  const bar = document.createElement("div");
  bar.className = "m-barre"; bar.setAttribute("role", "group"); bar.setAttribute("aria-label", T("Surligner ou marquer ce verset", "Highlight or bookmark this verse"));
  bar.innerHTML = COULEURS.map((c) => `<button type="button" class="m-dot m-fond-${c}${m.couleur === c ? " on" : ""}" data-mc="${c}" aria-label="${esc(T("Surligner en ", "Highlight ") + T(NOMS[c][0], NOMS[c][1]).toLowerCase())}"></button>`).join("")
    + `<button type="button" class="m-eff" data-mc="" aria-label="${esc(T("Enlever le surlignage", "Remove highlight"))}"${m.couleur ? "" : " disabled"}>✕</button>`;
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
  M.mode = "";
  if (b.dataset.mc !== undefined) enregistrer(x.l, x.c, v, b.dataset.mc === m.couleur ? "" : b.dataset.mc, !!m.signet);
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

/* ---------- Menu ⋯ : surligner, signet, copier, partager, comparer ---------- */
function bulle(t) {
  const d = document.createElement("div"); d.className = "m-bulle"; d.setAttribute("role", "status"); d.textContent = t;
  document.body.appendChild(d); setTimeout(() => d.remove(), 2200);
}
const nomVersion = (id) => (B().versions().find((v) => v.id === id) || {}).nom || "";
async function copier(t) {
  try { await navigator.clipboard.writeText(t); }
  catch {
    const z = document.createElement("textarea"); z.value = t; document.body.appendChild(z); z.select();
    const ok = document.execCommand("copy"); z.remove(); if (!ok) { bulle(T("Copie impossible", "Could not copy")); return; }
  }
  bulle(T("Verset copié", "Verse copied"));
}
async function action(a) {
  const x = ctx(); if (!x) return;
  const v = Number(M.choisi.split("_")[2]);
  M.mode = a === "couleurs" ? "couleurs" : ""; majBarre();
  if (a === "couleurs") return;
  if (a === "signet") {
    if (!M.user) { demanderConnexion(T("Poser un signet", "Bookmark"), T("Connecte-toi à ton compte ABBA pour garder tes signets. Tu reviens au même verset.", "Sign in to keep your bookmarks. You come back to the same verse.")); return; }
    const m = M.map.get(cle(x.l, x.c, v)) || {};
    enregistrer(x.l, x.c, v, m.couleur || "", !m.signet);
    bulle(m.signet ? T("Signet retiré", "Bookmark removed") : T("Signet posé", "Bookmarked"));
    return;
  }
  if (a === "comparer") { comparer(x.l, x.c, v, x.version); return; }
  const texte = `« ${await B().texteVerset(x.l, x.c, v)} »\n${B().nom(x.l)} ${x.c}:${v} (${nomVersion(x.version)})`;
  if (a === "copier") { copier(texte); return; }
  if (navigator.share) { navigator.share({ text: texte }).catch(() => {}); return; }
  // application Android : pas de partage du système, on propose WhatsApp (ou copier)
  panneauSimple(T("Partager", "Share"), `<button type="button" class="mp-oui" data-s="wa">WhatsApp</button><button type="button" class="mp-oui" data-s="cp">${T("Copier pour coller ailleurs", "Copy to paste elsewhere")}</button>`, (b, fermer) => {
    fermer(); if (b.dataset.s === "wa") location.href = "https://wa.me/?text=" + encodeURIComponent(texte); else copier(texte);
  });
}
function panneauSimple(titre, corps, surChoix) {
  const d = document.createElement("div"); d.id = "versetPanneau"; d.setAttribute("role", "dialog"); d.setAttribute("aria-modal", "true");
  d.innerHTML = `<div class="mp-carte"><div class="mp-tete"><h3>${esc(titre)}</h3><button type="button" class="mp-x" aria-label="${T("Fermer", "Close")}">✕</button></div>${corps}</div>`;
  d.addEventListener("click", (e) => {
    if (e.target === d || e.target.closest(".mp-x")) { d.remove(); return; }
    const b = e.target.closest("[data-s]"); if (b && surChoix) surChoix(b, () => d.remove());
  });
  document.body.appendChild(d); return d;
}
async function comparer(l, c, v, actuelle) {
  const autres = B().versions().filter((x) => x.id !== actuelle);
  if (!autres.length) return;
  let choix = autres[0].id;
  try { const g = localStorage.getItem("abba_bible_compare"); if (autres.some((x) => x.id === g)) choix = g; } catch { /* ignoré */ }
  const d = panneauSimple(`${B().nom(l)} ${c}:${v}`, `<div class="mp-liste"><b>${esc(nomVersion(actuelle))}</b><p data-c="1">…</p><select class="mp-f" aria-label="${T("Version à comparer", "Version to compare")}">${autres.map((x) => `<option value="${esc(x.id)}"${x.id === choix ? " selected" : ""}>${esc(x.nom)}</option>`).join("")}</select><p data-c="2">…</p></div>`);
  const absent = T("Texte indisponible (connexion nécessaire la première fois).", "Text unavailable (connect once first).");
  const mettre = async (n, id) => { const t = await B().texteVerset(l, c, v, id); d.querySelector(`[data-c="${n}"]`).textContent = t || absent; };
  d.querySelector("select").addEventListener("change", (e) => { try { localStorage.setItem("abba_bible_compare", e.target.value); } catch { /* ignoré */ } mettre(2, e.target.value); });
  mettre(1, actuelle); mettre(2, choix);
}
// en capture : le toucher sur ⋯ ne doit pas être pris pour un toucher sur le verset
document.addEventListener("click", (e) => {
  const plus = e.target.closest && e.target.closest(".m-plus");
  if (plus) { e.stopPropagation(); M.mode = M.mode ? "" : "menu"; majBarre(); return; }
  const a = e.target.closest && e.target.closest(".m-menu [data-ma]");
  if (a) action(a.dataset.ma);
}, true);
