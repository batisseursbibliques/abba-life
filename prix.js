/* ============================================================
   MES PRIX (module 14.2, « Le prix et le seuil de rentabilité »), dans « Mon activité »
   B.prix = [{ id, actId, nom, prix, matiere, emballage, transport, commission, autre, fixes (null = charges fixes de l'activité), qte }]
   Même calcul que le Parcours : marge = prix − coûts variables ; seuil = charges fixes ÷ marge.
   ============================================================ */
export const COUTS = ["matiere", "emballage", "transport", "commission", "autre"];

/* Pure. fixesAuto = total des charges fixes de l'activité. */
export function calculerPrix(p, fixesAuto) {
  const n = (v) => Math.max(0, Number(v) || 0);
  const variable = COUTS.reduce((s, k) => s + n(p[k]), 0), prix = n(p.prix), marge = prix - variable;
  const fixes = p.fixes === null || p.fixes === undefined || p.fixes === "" ? n(fixesAuto) : n(p.fixes), qte = Math.round(n(p.qte));
  return {
    variable, marge, fixes, qte,
    seuil: marge > 0 ? Math.ceil(fixes / marge) : null,
    complet: qte ? Math.round(variable + fixes / qte) : null,
    benef: qte ? Math.round(marge * qte - fixes) : null,
  };
}

let H = null;
export function brancherPrix(h) { H = h; }
const ligne = (a, b, rouge) => `<div class="ledger-row"><span>${a}</span><span class="num"${rouge ? ' style="color:var(--brick);"' : ""}>${b}</span></div>`;
const alerte = (txt) => `<div class="plan-bande plan-alerte"><p>${txt}</p></div>`;

function resultat(p, auto) {
  const { t, money } = H, r = calculerPrix(p, auto);
  if (!(Number(p.prix) > 0)) return "";
  let h = ligne(t("Coûts d'une unité", "Cost of one unit"), money(r.variable)) + ligne(t("Ce que je gagne sur une unité", "What I earn on one unit"), money(r.marge), r.marge <= 0);
  if (r.marge <= 0) return h + alerte(t("Ton prix ne couvre pas le coût d'une unité : plus tu vends, plus tu perds. Augmente le prix ou baisse les coûts.", "Your price does not cover the cost of one unit: the more you sell, the more you lose. Raise the price or cut costs."));
  h += r.fixes ? `<div class="ledger-row total"><span>${t("À vendre par mois pour ne rien perdre", "To sell per month to break even")}</span><span class="num">${r.seuil}</span></div><p class="settings-hint">${t("Charges à couvrir : ", "Costs to cover: ")}${money(r.fixes)} (${t("environ ", "about ")}${Math.ceil(r.seuil / 30)} ${t("par jour", "a day")}).</p>`
    : `<p class="settings-hint">${t("Aucune charge fixe comptée : ajoute-les pour savoir combien vendre.", "No fixed costs counted: add them to know how many to sell.")}</p>`;
  if (r.qte) h += ligne(t("Prix de revient, charges comprises", "Full unit cost, fixed costs included"), money(r.complet), r.complet > Number(p.prix))
    + ligne(t("Avec " + r.qte + " vendus : bénéfice du mois", "With " + r.qte + " sold: profit of the month"), money(r.benef), r.benef < 0);
  return h;
}

export function rendrePrix(acts, bande) {
  const w = document.getElementById("budActPrixWrap"); if (!w || !H) return;
  const { t, esc, money } = H, tous = H.B().prix || [];
  w.innerHTML = acts.map((a) => {
    const l = tous.filter((p) => p.actId === a.id), auto = H.fixesDe(a);
    const doubles = l.filter((p) => p.fixes === null || p.fixes === undefined).length > 1 && auto > 0;
    return `${bande ? H.bandeAct(a) : ""}${doubles ? alerte(t("Plusieurs produits comptent chacun toutes les charges. Ouvre-les et écris la part que chacun doit couvrir.", "Several products each count all the fixed costs. Open them and write the share each must cover.")) : ""}
      ${l.map((p) => `<div style="margin-bottom:14px;"><div class="bud-liens" style="justify-content:space-between;"><b>${esc(p.nom)}</b><button type="button" class="link-btn" data-prix="${esc(p.id)}">${t("Modifier", "Edit")}</button></div>${ligne(t("Prix de vente", "Selling price"), money(p.prix))}${resultat(p, auto)}</div>`).join("")}
      ${l.length ? "" : `<p class="settings-hint">${t("Avant de fixer un prix, compte ce que te coûte chaque unité. Tu sauras combien vendre pour ne rien perdre.", "Before setting a price, count what each unit costs you. You will know how many to sell to break even.")}</p>`}
      <div class="bud-liens" style="margin:6px 0 12px;"><button type="button" class="link-btn" data-prix-new="${esc(a.id)}">+ ${t("Produit ou service", "Product or service")}</button></div>`;
  }).join("");
  w.onclick = (e) => {
    const m = e.target.closest("[data-prix]"), n = e.target.closest("[data-prix-new]");
    if (m) { const p = (H.B().prix || []).find((x) => x.id === m.dataset.prix); if (p) ouvrir(p.actId, p); }
    else if (n) ouvrir(n.dataset.prixNew, {});
  };
  const s = document.getElementById("finActPrixSum"), nb = tous.filter((p) => acts.some((a) => a.id === p.actId)).length;
  if (s) s.textContent = nb ? nb + " " + t(nb > 1 ? "produits" : "produit", nb > 1 ? "products" : "product") : t("Combien vendre ?", "How many to sell?");
}

function ouvrir(actId, p) {
  const { t, esc, money } = H, a = H.actes().find((x) => x.id === actId); if (!a) return;
  const auto = H.fixesDe(a);
  const champ = (id, lib, v, ph) => `<label class="field"><span>${lib}</span><input class="text-input" id="px_${id}" type="number" inputmode="decimal" min="0" step="any" value="${v || v === 0 ? v : ""}" placeholder="${ph || "0"}"></label>`;
  const m = H.ouvrir(`${H.entete(t("Mon prix", "My price") + " · " + esc(a.nom))}
    <label class="field"><span>${t("Produit ou service", "Product or service")}</span><input class="text-input" id="px_nom" maxlength="60" value="${esc(p.nom || "")}" autocomplete="off"></label>
    ${champ("prix", t("Prix de vente d'une unité", "Selling price of one unit"), p.prix)}
    <p class="eyebrow">${t("Ce que coûte UNE unité", "What ONE unit costs")}</p>
    ${champ("matiere", t("Matière ou marchandise", "Materials or goods"), p.matiere)}${champ("emballage", t("Emballage", "Packaging"), p.emballage)}${champ("transport", t("Transport", "Transport"), p.transport)}${champ("commission", t("Commission", "Commission"), p.commission)}${champ("autre", t("Autre", "Other"), p.autre)}
    <p class="eyebrow">${t("Chaque mois", "Each month")}</p>
    ${champ("fixes", t("Charges fixes que ce produit doit couvrir", "Fixed costs this product must cover"), p.fixes, auto ? String(auto) : "0")}
    <p class="settings-hint">${auto ? t("Vide = toutes les charges de « Budget et charges » : ", "Blank = all costs from “Budget and costs”: ") + money(auto) + "." : t("Loyer, électricité, salaires… Tu peux aussi les noter dans « Budget et charges ».", "Rent, power, wages… You can also record them under “Budget and costs”.")}</p>
    ${champ("qte", t("Combien je pense en vendre (facultatif)", "How many I expect to sell (optional)"), p.qte)}
    <div id="px_res"></div><p class="auth-error" id="px_err"></p>
    <div class="bud-actions"><button class="btn-primary" id="px_ok">${t("Enregistrer", "Save")}</button><button class="btn-secondary" data-bud-x>${t("Annuler", "Cancel")}</button></div>
    ${p.id ? `<button type="button" class="link-btn" id="px_suppr" style="color:var(--brick);">${t("Retirer ce produit", "Remove this product")}</button>` : ""}`);
  m.classList.add("ret-fen");
  const v = (i) => m.querySelector("#px_" + i), num = (i) => Math.max(0, Number(v(i).value) || 0);
  const lire = () => ({ id: p.id || "px_" + Date.now().toString(36), actId, nom: v("nom").value.trim(), prix: num("prix"), ...Object.fromEntries(COUTS.map((k) => [k, num(k)])), fixes: v("fixes").value === "" ? null : num("fixes"), qte: num("qte") });
  const voir = () => { v("res").innerHTML = resultat(lire(), auto); };
  voir(); m.addEventListener("input", voir);
  const finir = (liste) => { H.B().prix = liste; H.fermer(); H.change(); };
  v("ok").addEventListener("click", () => {
    const n = lire();
    if (!n.nom || !n.prix) { v("err").textContent = t("Écris le produit et son prix.", "Enter the product and its price."); return; }
    const l = [...(H.B().prix || [])], i = l.findIndex((x) => x.id === n.id);
    if (i < 0) l.push(n); else l[i] = n;
    finir(l);
  });
  const s = v("suppr"); if (s) s.addEventListener("click", () => { if (confirm(t("Retirer ce produit ?", "Remove this product?"))) finir((H.B().prix || []).filter((x) => x.id !== p.id)); });
}
