/* ============================================================
   TRÉSORERIE À VENIR (module 14.2), dans « Mon activité » : trois mois devant.
   Seul compte l'argent qui bouge vraiment. B.treso[actId]["AAAA-MM"] = { ventes, autres, achats, paie, exception } (prévisions écrites).
   Le reste est repris : caisse, clients avec une date, fournisseurs, charges fixes.
   ============================================================ */
export const ENTREES = ["ventes", "autres"], SORTIES = ["achats", "paie", "exception"];
export function troisMois(cle) {
  const r = [cle];
  while (r.length < 3) { let [y, m] = r[r.length - 1].split("-").map(Number); m++; if (m > 12) { m = 1; y++; } r.push(y + "-" + String(m).padStart(2, "0")); }
  return r;
}
/* Pure. o = { mois: 3 clés, depart, clients: [{montant, echeance}], fournisseurs, charges (par mois), chargesReste (1er mois), saisies } */
export function prevoir(o) {
  let caisse = Math.round(o.depart || 0);
  const dans = (x, i) => { const m = (x.echeance || "").slice(0, 7); return i === 0 ? m <= o.mois[0] : m === o.mois[i]; };
  const somme = (l) => l.reduce((s, x) => s + (x.montant || 0), 0);
  return o.mois.map((cle, i) => {
    const s = (o.saisies || {})[cle] || {}, n = (k) => Math.max(0, Number(s[k]) || 0);
    const clients = somme((o.clients || []).filter((c) => c.echeance && dans(c, i)));   // sans date : on ne compte pas sur cet argent
    const fournisseurs = somme((o.fournisseurs || []).filter((f) => dans(f, i)));          // sans date : à prévoir tout de suite
    const charges = Math.round(i === 0 ? o.chargesReste || 0 : o.charges || 0);
    const entrees = clients + ENTREES.reduce((a, k) => a + n(k), 0), sorties = fournisseurs + charges + SORTIES.reduce((a, k) => a + n(k), 0);
    const debut = caisse; caisse = debut + entrees - sorties;
    return { cle, debut, clients, fournisseurs, charges, entrees, sorties, fin: caisse, saisies: s };
  });
}

let H = null;
export function brancherTreso(h) { H = h; }
const ligne = (a, b) => `<div class="ledger-row"><span>${a}</span><span class="num">${b}</span></div>`;

export function rendreTreso(acts, bande, cle, reste) {
  const w = document.getElementById("budActTresoWrap"); if (!w || !H) return;
  const { t, money, esc, nomMois } = H, mois = troisMois(cle); let alerte = false;
  const noms = { ventes: t("Ventes encaissées prévues", "Expected sales paid"), autres: t("Autres entrées", "Other money in"), achats: t("Achats prévus", "Planned purchases"), paie: t("Ce que je me paie", "My own pay"), exception: t("Dépense exceptionnelle", "One-off expense") };
  w.innerHTML = acts.map((a) => {
    const cr = (H.B().credits || []).filter((c) => c.activiteId === a.id && c.montantRestant > 0), du = (c) => ({ montant: c.montantRestant, echeance: c.echeance });
    const clients = cr.filter((c) => c.sens === "client").map(du), sans = clients.filter((c) => !c.echeance).reduce((s, c) => s + c.montant, 0);
    const p = prevoir({ mois, depart: H.caisse(a), clients, fournisseurs: cr.filter((c) => c.sens !== "client").map(du), charges: H.chargesDe(a), chargesReste: reste(a), saisies: ((H.B().treso || {})[a.id]) || {} });
    const rouge = p.find((x) => x.fin < 0); if (rouge) alerte = true;
    return `${bande ? H.bandeAct(a) : ""}
      ${rouge ? `<div class="plan-bande plan-alerte"><p>${t("Attention : la caisse passerait sous zéro en ", "Warning: the till would go below zero in ")}<b>${nomMois(rouge.cle)}</b>. ${t("Relance les clients, décale un achat ou prévois de l'argent avant.", "Chase customers, delay a purchase or raise money before then.")}</p></div>` : ""}
      ${p.map((x, i) => `<p class="eyebrow" style="margin-top:12px;">${nomMois(x.cle)}</p>
        ${ligne(i ? t("En caisse au début", "In the till at the start") : t("En caisse aujourd'hui", "In the till today"), money(x.debut))}
        ${x.clients ? ligne(t("Clients qui doivent payer", "Customers due to pay"), "+ " + money(x.clients)) : ""}
        ${ENTREES.map((k) => (Number(x.saisies[k]) ? ligne(noms[k], "+ " + money(+x.saisies[k])) : "")).join("")}
        ${x.charges ? ligne(i ? t("Charges fixes", "Fixed costs") : t("Charges encore à payer", "Costs still to pay"), "− " + money(x.charges)) : ""}
        ${x.fournisseurs ? ligne(t("Fournisseurs à payer", "Suppliers to pay"), "− " + money(x.fournisseurs)) : ""}
        ${SORTIES.map((k) => (Number(x.saisies[k]) ? ligne(noms[k], "− " + money(+x.saisies[k])) : "")).join("")}
        <div class="ledger-row total"><span>${t("Reste à la fin du mois", "Left at month end")}</span><span class="num"${x.fin < 0 ? ' style="color:var(--brick);"' : ""}>${money(x.fin)}</span></div>
        <div class="bud-liens"><button type="button" class="link-btn" data-tr="${esc(a.id)}" data-mois="${x.cle}">${t("Mes prévisions", "My forecast")}</button></div>`).join("")}
      ${sans ? `<p class="settings-hint">${t("Non compté : ", "Not counted: ")}${money(sans)}${t(" que des clients doivent sans date de paiement.", " owed by customers with no payment date.")}</p>` : ""}`;
  }).join("");
  w.onclick = (e) => { const b = e.target.closest("[data-tr]"); if (b) saisir(b.dataset.tr, b.dataset.mois, noms); };
  const s = document.getElementById("finActTresoSum");
  if (s) s.textContent = alerte ? t("⚠ Caisse à surveiller", "⚠ Watch your cash") : t("3 mois devant", "3 months ahead");
}

function saisir(actId, cle, noms) {
  const { t } = H, v = (((H.B().treso || {})[actId]) || {})[cle] || {};
  const m = H.ouvrir(`${H.entete(t("Mes prévisions · ", "My forecast · ") + H.nomMois(cle))}
    <p class="settings-hint">${t("Écris seulement l'argent que tu attends vraiment ou que tu vas vraiment sortir. Une vente à crédit ne compte que le mois où le client paie. Les clients et fournisseurs déjà notés, et les charges fixes, sont ajoutés tout seuls.", "Write only money you really expect to receive or pay out. A credit sale counts only in the month the customer pays. Recorded customers, suppliers and fixed costs are added automatically.")}</p>
    ${[...ENTREES, ...SORTIES].map((k) => `<label class="field"><span>${noms[k]}</span><input class="text-input" id="tr_${k}" type="number" inputmode="numeric" min="0" value="${v[k] || ""}" placeholder="0"></label>`).join("")}
    <div class="bud-actions"><button class="btn-primary" id="tr_ok">${t("Enregistrer", "Save")}</button><button class="btn-secondary" data-bud-x>${t("Annuler", "Cancel")}</button></div>`);
  m.classList.add("ret-fen");
  m.querySelector("#tr_ok").addEventListener("click", () => {
    const n = Object.fromEntries([...ENTREES, ...SORTIES].map((k) => [k, Math.max(0, Math.round(+m.querySelector("#tr_" + k).value || 0))]));
    const B = H.B(); B.treso = { ...(B.treso || {}), [actId]: { ...((B.treso || {})[actId] || {}), [cle]: n } };
    H.fermer(); H.change();
  });
}
