/* ============================================================
   MA PROTECTION (module 11 du Parcours : « Le crédit » et « L'épargne et la protection »), dans « Ma situation »
   B.protection = { assurances: [{ id, nom, protege, prime, freq (mois), echeance, debut, attente (mois), fixe }],
                    cautions:   [{ id, qui, montant, fin }] }
   Une caution est un risque, pas une dette : elle n'entre jamais dans la valeur nette.
   Le contexte (données, fenêtres) vient de budget.js.
   ============================================================ */
export const ALERTE_JOURS = 14;
const lire = (s) => { const [y, m, d] = s.split("-").map(Number); return Date.UTC(y, m - 1, d); };
export const joursAvant = (date, auj) => Math.round((lire(date) - lire(auj)) / 864e5);
/* Pure. date + n mois ; « jour » garde le jour d'origine (31 janvier → 28 février → 31 mars). */
export function plusMois(date, n, jour) {
  const [y, m, d] = date.split("-").map(Number), x = new Date(Date.UTC(y, m - 1 + n, 1));
  const fin = new Date(Date.UTC(x.getUTCFullYear(), x.getUTCMonth() + 1, 0)).getUTCDate();
  x.setUTCDate(Math.min(jour || d, fin));
  return x.toISOString().slice(0, 10);
}
export const parMois = (a) => Math.ceil((a.prime || 0) / (a.freq || 1));
/* Pure. Assurances dont l'échéance est passée ou arrive dans les 14 jours. */
export const echeancesProtection = (p, auj) => ((p && p.assurances) || [])
  .filter((a) => a.echeance && joursAvant(a.echeance, auj) <= ALERTE_JOURS).sort((a, b) => a.echeance.localeCompare(b.echeance));
export const risqueCautions = (p, auj) => ((p && p.cautions) || []).filter((c) => !c.fin || c.fin >= auj).reduce((s, c) => s + (c.montant || 0), 0);

/* ---------- Écrans ---------- */
let H = null;
export function brancherProtection(h) { H = h; }
const donnees = () => { const p = H.B().protection || {}; return { assurances: p.assurances || [], cautions: p.cautions || [] }; };
const jourLisible = (s) => { const [y, m, d] = s.split("-").map(Number); return d + " " + H.X().monthNames[m - 1] + " " + y; };
const FREQ = () => ({ 1: H.t("chaque mois", "every month"), 3: H.t("tous les 3 mois", "every 3 months"), 6: H.t("tous les 6 mois", "every 6 months"), 12: H.t("chaque année", "every year") });

function enregistrer(p) { H.B().protection = p; H.fermer(); H.sauver(); H.rendre(); }

export function rendreProtection() {
  const sit = document.getElementById("budSituationWrap"); if (!sit || !H || !H.X()) return;
  let w = document.getElementById("budProtectionWrap");
  if (!w) { w = document.createElement("div"); w.id = "budProtectionWrap"; (document.getElementById("budReperesWrap") || sit).after(w); }
  const { t, money, esc } = H, p = donnees(), auj = H.X().todayStr(), risque = risqueCautions(p, auj);
  const assurance = (a) => {
    const j = a.echeance ? joursAvant(a.echeance, auj) : null, debut = a.attente && a.debut ? plusMois(a.debut, a.attente) : "";
    const infos = [a.protege ? esc(a.protege) : "", a.prime ? money(a.prime) + " " + FREQ()[a.freq || 1] + ((a.freq || 1) > 1 ? ` (${t("soit ", "i.e. ")}${money(parMois(a))} ${t("par mois à mettre de côté", "a month to set aside")})` : "") : "",
      a.echeance ? t("Échéance : ", "Due: ") + jourLisible(a.echeance) : "", debut && debut > auj ? t("Délai d'attente : protège à partir du ", "Waiting period: covers from ") + jourLisible(debut) : debut ? "" : a.attente ? t("Délai d'attente : ", "Waiting period: ") + a.attente + t(" mois", " months") : ""].filter(Boolean);
    const alerte = j !== null && j <= ALERTE_JOURS ? `<div class="plan-bande plan-${j < 0 ? "alerte" : "attention"}"><p>${j < 0 ? t("Échéance dépassée : sans paiement, tu n'es peut-être plus protégé.", "Payment overdue: you may no longer be covered.") : j === 0 ? t("À payer aujourd'hui.", "Due today.") : t("À payer dans ", "Due in ") + j + t(" jour(s).", " day(s).")}</p></div>` : "";
    return `<div class="bud-projet"><div class="ledger-row"><span><b>${esc(a.nom)}</b></span><span><button type="button" class="link-btn" data-ass="${esc(a.id)}">${t("Modifier", "Edit")}</button></span></div>${infos.map((x) => `<p class="settings-hint">${x}</p>`).join("")}${alerte}${alerte ? `<button type="button" class="link-btn" data-paye="${esc(a.id)}">${t("J'ai payé : passer à l'échéance suivante", "I have paid: move to next due date")}</button>` : ""}</div>`;
  };
  const caution = (c) => `<div class="ledger-row"><span>${esc(c.qui)}<small style="display:block;opacity:.7;">${c.fin ? (c.fin < auj ? t("Terminée le ", "Ended on ") : t("Jusqu'au ", "Until ")) + jourLisible(c.fin) : t("Sans date de fin", "No end date")}</small></span><span class="num">${money(c.montant)} <button type="button" class="link-btn" data-cau="${esc(c.id)}">${t("Modifier", "Edit")}</button></span></div>`;
  w.innerHTML = `<section class="vue-bloc vue-protection"><h3 class="vue-titre">${t("Ma protection", "My protection")}</h3><div class="vue-corps">
    <p class="eyebrow">${t("Ce qui est protégé", "What is covered")}</p>
    ${p.assurances.length ? p.assurances.map(assurance).join("") : `<p class="settings-hint">${t("Aucune assurance notée. Une maladie ou un accident peut vider ton épargne.", "No insurance recorded. Illness or an accident can wipe out your savings.")}</p>`}
    <div class="bud-liens"><button type="button" class="link-btn" data-ass="">${t("+ Ajouter une assurance", "+ Add an insurance")}</button></div>
    <p class="eyebrow" style="margin-top:12px;">${t("Ce que je risque de payer pour quelqu'un", "What I may have to pay for someone")}</p>
    ${p.cautions.length ? p.cautions.map(caution).join("") + `<div class="ledger-row total"><span>${t("Risque total", "Total at risk")}</span><span class="num">${money(risque)}</span></div><p class="settings-hint">${t("Ce n'est pas une dette : ce montant n'est pas retiré de ta valeur nette. Mais si la personne ne paie pas, c'est toi qui paies.", "This is not a debt: it is not taken off your net worth. But if the person does not pay, you will.")}</p>` : `<p class="settings-hint">${t("Aucune caution : tu ne t'es porté garant pour personne.", "No guarantee: you have not stood surety for anyone.")}</p>`}
    <div class="bud-liens"><button type="button" class="link-btn" data-cau="">${t("+ Je me suis porté garant", "+ I stood as guarantor")}</button></div></div></section>`;
  w.onclick = (e) => {
    const b = e.target.closest("[data-ass],[data-cau],[data-paye]"); if (!b) return;
    if (b.hasAttribute("data-ass")) ouvrirAssurance(b.dataset.ass);
    else if (b.hasAttribute("data-cau")) ouvrirCaution(b.dataset.cau);
    else {
      const q = donnees(), a = q.assurances.find((x) => x.id === b.dataset.paye); if (!a) return;
      if (!confirm(t("Passer à l'échéance suivante ? Pense aussi à noter la dépense.", "Move to the next due date? Remember to record the expense too."))) return;
      a.echeance = plusMois(a.echeance, a.freq || 1, a.jour); enregistrer(q);
    }
  };
}

const champ = (id, lib, type, v) => `<label class="field"><span>${lib}</span><input class="text-input" id="${id}" type="${type}" ${type === "number" ? 'inputmode="numeric" min="0"' : ""} value="${v || v === 0 ? H.esc(v) : ""}"></label>`;
const boutons = (existe) => `<p class="auth-error" id="proErr"></p><div class="bud-actions"><button class="btn-primary" id="proOk">${H.t("Enregistrer", "Save")}</button><button class="btn-secondary" data-bud-x>${H.t("Annuler", "Cancel")}</button></div>${existe ? `<button type="button" class="link-btn" id="proSuppr" style="color:var(--brick);">${H.t("Supprimer", "Delete")}</button>` : ""}`;
const nouvelId = (p) => p + Date.now().toString(36);

function ouvrirAssurance(id) {
  const { t } = H, a = donnees().assurances.find((x) => x.id === id) || {};
  const m = H.ouvrir(`${H.entete(t("Mon assurance", "My insurance"))}
    ${champ("asNom", t("Nom", "Name"), "text", a.nom)}${champ("asProtege", t("Ce qu'elle protège", "What it covers"), "text", a.protege)}
    ${champ("asPrime", t("Prime à payer", "Premium"), "number", a.prime)}
    <label class="field"><span>${t("Je la paie", "I pay it")}</span><select class="text-input" id="asFreq">${Object.entries(FREQ()).map(([k, v]) => `<option value="${k}"${+k === (a.freq || 1) ? " selected" : ""}>${v}</option>`).join("")}</select></label>
    ${champ("asEch", t("Prochaine échéance", "Next due date"), "date", a.echeance)}
    ${champ("asDebut", t("Souscrite le (facultatif)", "Taken out on (optional)"), "date", a.debut)}
    ${champ("asAttente", t("Délai d'attente en mois (facultatif)", "Waiting period in months (optional)"), "number", a.attente)}
    <label class="bud-check" id="asFixeZone"><input type="checkbox" id="asFixe"${a.fixe ? " checked" : ""}> ${t("Ajouter à mes charges fixes", "Add to my fixed charges")}</label>
    ${boutons(!!a.id)}`);
  m.classList.add("ret-fen");
  const v = (i) => m.querySelector("#" + i);
  const majFixe = () => { v("asFixeZone").hidden = v("asFreq").value !== "1"; };
  v("asFreq").addEventListener("change", majFixe); majFixe();
  v("proOk").addEventListener("click", () => {
    const nom = v("asNom").value.trim(), freq = +v("asFreq").value || 1, prime = Math.max(0, Math.round(+v("asPrime").value || 0));
    if (!nom) { v("proErr").textContent = t("Écris le nom de l'assurance.", "Enter the insurance name."); return; }
    const fixe = freq === 1 && prime > 0 && v("asFixe").checked, ech = v("asEch").value;
    if ((fixe || a.fixe) && !H.X().pret()) { v("proErr").textContent = t("Attends la connexion pour modifier les charges fixes.", "Wait for the connection to change fixed charges."); return; }
    const n = { id: a.id || nouvelId("as_"), nom, protege: v("asProtege").value.trim(), prime, freq, echeance: ech, jour: ech ? (ech === a.echeance && a.jour ? a.jour : +ech.slice(8)) : 0, debut: v("asDebut").value, attente: Math.max(0, Math.round(+v("asAttente").value || 0)), fixe };
    const q = donnees(), i = q.assurances.findIndex((x) => x.id === n.id);
    if (i < 0) q.assurances.push(n); else q.assurances[i] = n;
    if (fixe || a.fixe) H.X().chargeFixe("poste_" + n.id, fixe ? { nom, valeur: prime, jour: n.jour } : null);
    enregistrer(q);
  });
  const s = v("proSuppr"); if (s) s.addEventListener("click", () => {
    if (!confirm(t("Supprimer cette assurance ?", "Delete this insurance?"))) return;
    if (a.fixe && !H.X().pret()) { v("proErr").textContent = t("Attends la connexion pour modifier les charges fixes.", "Wait for the connection to change fixed charges."); return; }
    if (a.fixe) H.X().chargeFixe("poste_" + a.id, null);
    const q = donnees(); q.assurances = q.assurances.filter((x) => x.id !== a.id); enregistrer(q);
  });
}

function ouvrirCaution(id) {
  const { t } = H, c = donnees().cautions.find((x) => x.id === id) || {};
  const m = H.ouvrir(`${H.entete(t("Je me suis porté garant", "I stood as guarantor"))}
    <p class="settings-hint">${t("Ne te porte garant que d'une somme que tu pourrais payer toi-même sans mettre ta famille en difficulté.", "Only guarantee an amount you could pay yourself without putting your family in difficulty.")}</p>
    ${champ("caQui", t("Pour qui", "For whom"), "text", c.qui)}${champ("caMontant", t("Montant", "Amount"), "number", c.montant)}${champ("caFin", t("Jusqu'au (facultatif)", "Until (optional)"), "date", c.fin)}
    ${boutons(!!c.id)}`);
  m.classList.add("ret-fen");
  const v = (i) => m.querySelector("#" + i);
  v("proOk").addEventListener("click", () => {
    const qui = v("caQui").value.trim(), montant = Math.max(0, Math.round(+v("caMontant").value || 0));
    if (!qui || !montant) { v("proErr").textContent = t("Écris pour qui et le montant.", "Enter who it is for and the amount."); return; }
    const n = { id: c.id || nouvelId("ca_"), qui, montant, fin: v("caFin").value }, q = donnees(), i = q.cautions.findIndex((x) => x.id === n.id);
    if (i < 0) q.cautions.push(n); else q.cautions[i] = n;
    enregistrer(q);
  });
  const s = v("proSuppr"); if (s) s.addEventListener("click", () => {
    if (!confirm(t("Supprimer cette caution ?", "Delete this guarantee?"))) return;
    const q = donnees(); q.cautions = q.cautions.filter((x) => x.id !== c.id); enregistrer(q);
  });
}
