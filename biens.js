/* ============================================================
   MES BIENS (module 14.2, exercice « Mon inventaire »), avec la valeur nette dans « Ma situation »
   B.biens = [{ id, nom, type, valeur (revente prudente), date (de l'estimation) }]
   Biens personnels seulement : le matériel d'une activité et le « matériel gardé » sont déjà comptés (stock.js).
   Le contexte (données, fenêtres) vient de budget.js.
   ============================================================ */
export const totalBiens = (l) => (l || []).reduce((s, b) => s + (b.valeur || 0), 0);
/* Pure. Part de la hausse (ou baisse) entre le premier et le dernier point connus qui vient des biens. */
export const ecartBiens = (points) => { const p = points.filter((x) => x.net !== null); return p.length < 2 ? 0 : p[p.length - 1].biens - p[0].biens; };

let H = null;
export function brancherBiens(h) { H = h; }
const TYPES = () => ({ terrain: H.t("Terrain", "Land"), maison: H.t("Maison", "House"), vehicule: H.t("Véhicule", "Vehicle"), materiel: H.t("Matériel personnel", "Personal equipment"), autre: H.t("Autre", "Other") });
const jourLisible = (s) => { const [y, m, d] = s.split("-").map(Number); return d + " " + H.X().monthNames[m - 1] + " " + y; };

export function htmlBiens() {
  const { t, money, esc } = H, l = H.B().biens || [], limite = (+H.X().todayStr().slice(0, 4) - 1) + H.X().todayStr().slice(4);
  return `<p class="eyebrow" style="margin-top:12px;">${t("Mes biens", "My assets")}</p>
    ${l.map((b) => `<div class="ledger-row"><span>${esc(b.nom)}<small style="display:block;opacity:.7;">${TYPES()[b.type] || TYPES().autre}${b.date ? " · " + t("estimé le ", "valued on ") + jourLisible(b.date) : ""}${b.date && b.date < limite ? " · " + t("à réestimer", "value again") : ""}</small></span><span class="num">${money(b.valeur)} <button type="button" class="link-btn" data-bien="${esc(b.id)}">${t("Modifier", "Edit")}</button></span></div>`).join("")}
    ${l.length ? "" : `<p class="settings-hint">${t("Terrain, moto, meubles de valeur… Note ce que tu possèdes pour voir ta vraie situation.", "Land, motorbike, valuable furniture… Record what you own to see your real position.")}</p>`}
    <div class="bud-liens"><button type="button" class="link-btn" data-bien="">${t("+ Ajouter un bien", "+ Add an asset")}</button></div>`;
}

export function ouvrirBien(id) {
  const { t, esc } = H, b = (H.B().biens || []).find((x) => x.id === id) || {}, auj = H.X().todayStr();
  const m = H.ouvrir(`${H.entete(t("Mon bien", "My asset"))}
    <p class="settings-hint">${t("Le prix que tu en tirerais vraiment en le revendant, sans te flatter. N'ajoute pas le matériel de ton activité ni le « matériel gardé » : ils sont déjà comptés.", "The price you would really get if you sold it, without flattering yourself. Do not add your business equipment or “equipment kept”: they are already counted.")}</p>
    <label class="field"><span>${t("Nom", "Name")}</span><input class="text-input" id="biNom" value="${esc(b.nom || "")}"></label>
    <label class="field"><span>${t("Type", "Type")}</span><select class="text-input" id="biType">${Object.entries(TYPES()).map(([k, v]) => `<option value="${k}"${k === (b.type || "terrain") ? " selected" : ""}>${v}</option>`).join("")}</select></label>
    <label class="field"><span>${t("Valeur de revente prudente", "Cautious resale value")}</span><input class="text-input" id="biValeur" type="number" inputmode="numeric" min="0" value="${b.valeur || ""}"></label>
    <label class="field"><span>${t("Date de l'estimation", "Date of the valuation")}</span><input class="text-input" id="biDate" type="date" value="${b.date || auj}"></label>
    <p class="auth-error" id="biErr"></p><div class="bud-actions"><button class="btn-primary" id="biOk">${t("Enregistrer", "Save")}</button><button class="btn-secondary" data-bud-x>${t("Annuler", "Cancel")}</button></div>
    ${b.id ? `<button type="button" class="link-btn" id="biSuppr" style="color:var(--brick);">${t("Je ne l'ai plus (retirer)", "I no longer own it (remove)")}</button>` : ""}`);
  m.classList.add("ret-fen");
  const v = (i) => m.querySelector("#" + i);
  const finir = (liste) => { H.B().biens = liste; H.fermer(); H.change(); };
  v("biOk").addEventListener("click", () => {
    const nom = v("biNom").value.trim(), valeur = Math.max(0, Math.round(+v("biValeur").value || 0));
    if (!nom || !valeur) { v("biErr").textContent = t("Écris le nom et la valeur.", "Enter the name and the value."); return; }
    const n = { id: b.id || "bi_" + Date.now().toString(36), nom, type: v("biType").value, valeur, date: v("biDate").value }, l = [...(H.B().biens || [])], i = l.findIndex((x) => x.id === n.id);
    if (i < 0) l.push(n); else l[i] = n;
    finir(l);
  });
  const s = v("biSuppr"); if (s) s.addEventListener("click", () => {
    if (confirm(t("Retirer ce bien de ta liste ?", "Remove this asset from your list?"))) finir((H.B().biens || []).filter((x) => x.id !== b.id));
  });
}
