/* ============================================================
   DEVIS ET FACTURES (module 14.2, « Facturer »), dans « Mon activité »
   B.docs = [{ id, type: "devis"|"facture", num, actId, date, client, clientTel, clientIfu, lignes: [{ d, q, pu }], tva (%), paye, echeance, paiement, annulee }]
   B.vendeurs[actId] = { nom, adresse, tel, rccm, ifu, paiement, tva (bool) } ; B.numDocs[actId][type] = dernier numéro (jamais réutilisé).
   Une facture enregistrée ne se modifie pas : on l'annule. Elle ne crée ni vente ni stock ; ce qui reste dû va chez le client.
   Ce n'est PAS la facture normalisée de la DGI, et le document le dit.
   ============================================================ */
const PREFIXE = { devis: "DEV", facture: "FAC" };
export const numeroDoc = (type, n) => PREFIXE[type] + "-" + String(n).padStart(3, "0");
/* Pure. */
export function totauxDoc(d) {
  const ht = Math.round((d.lignes || []).reduce((s, l) => s + (Number(l.q) || 0) * (Number(l.pu) || 0), 0));
  const tva = Math.round(ht * (Number(d.tva) || 0) / 100), total = ht + tva, paye = Math.round(Number(d.paye) || 0);
  return { ht, tva, total, paye, reste: Math.max(0, total - paye) };
}
const jour = (s) => (s ? s.split("-").reverse().join("/") : "");

let H = null;
export function brancherFacture(h) { H = h; }
const natif = () => !!(window.Capacitor && window.Capacitor.isNativePlatform && window.Capacitor.isNativePlatform());
/* Module natif de l'APK (version 4 et plus) : la page ne peut pas envoyer de fichier toute seule dans l'application. */
const partageNatif = () => { const C = window.Capacitor; if (!natif() || !/ABBABatisseur\/([4-9]|\d\d)/.test(navigator.userAgent)) return null; return (C.Plugins && C.Plugins.AbbaPartage) || (typeof C.registerPlugin === "function" ? C.registerPlugin("AbbaPartage") : null); };
const vendeur = (actId) => (H.B().vendeurs || {})[actId] || {};
const champ = (id, lib, v, type, ph) => `<label class="field"><span>${lib}</span><input class="text-input" id="fx_${id}" type="${type || "text"}"${type === "number" ? ' inputmode="numeric" min="0"' : ""} value="${H.esc(v === undefined || v === null ? "" : String(v))}" placeholder="${H.esc(ph || "")}" autocomplete="off"></label>`;

export function rendreFactures(acts, bande) {
  const w = document.getElementById("budActDocsWrap"); if (!w || !H) return;
  const { t, esc, money } = H, docs = H.B().docs || [];
  w.innerHTML = acts.map((a) => {
    const l = docs.filter((d) => d.actId === a.id).sort((x, y) => (y.date + y.id).localeCompare(x.date + x.id));
    return `${bande ? H.bandeAct(a) : ""}${l.map((d) => {
      const x = totauxDoc(d), c = d.type === "facture" ? (H.B().credits || []).find((y) => y.facture === d.num && y.activiteId === d.actId) : null;
      const etat = d.annulee ? t("Annulée", "Cancelled") : d.type === "devis" ? (d.facture ? t("Facturé : ", "Invoiced: ") + d.facture : t("Devis", "Quote")) : c && c.montantRestant > 0 ? t("Reste ", "Left ") + money(c.montantRestant) : c ? t("Payée ✓", "Paid ✓") : x.reste > 0 ? t("Reste à l'émission : ", "Left when issued: ") + money(x.reste) : t("Payée ✓", "Paid ✓");
      return `<div class="ledger-row"${d.annulee ? ' style="opacity:.55;"' : ""}><span>${d.num} · ${esc(d.client)}<small style="display:block;opacity:.7;">${jour(d.date)} · ${etat}</small></span><span class="num">${money(x.total)} <button type="button" class="link-btn" data-doc="${esc(d.id)}">${t("Ouvrir", "Open")}</button></span></div>`;
    }).join("")}
    ${l.length ? "" : `<p class="settings-hint">${t("Fais un devis avant le travail, une facture après. Les numéros se suivent tout seuls.", "Make a quote before the work, an invoice after. Numbers follow on by themselves.")}</p>`}
    <div class="bud-liens" style="margin:8px 0 12px;"><button type="button" class="link-btn" data-doc-new="devis" data-act="${esc(a.id)}">+ ${t("Devis", "Quote")}</button><button type="button" class="link-btn" data-doc-new="facture" data-act="${esc(a.id)}">+ ${t("Facture", "Invoice")}</button><button type="button" class="link-btn" data-doc-moi="${esc(a.id)}">${t("Mes informations", "My details")}</button></div>`;
  }).join("");
  w.onclick = (e) => {
    const o = e.target.closest("[data-doc]"), n = e.target.closest("[data-doc-new]"), m = e.target.closest("[data-doc-moi]");
    if (o) { const d = (H.B().docs || []).find((x) => x.id === o.dataset.doc); if (d) voir(d); }
    else if (n) ecrire(n.dataset.act, n.dataset.docNew);
    else if (m) mesInfos(m.dataset.docMoi);
  };
  const s = document.getElementById("finActDocsSum"), nb = docs.filter((d) => !d.annulee && acts.some((a) => a.id === d.actId)).length;
  if (s) s.textContent = nb ? nb + " " + t(nb > 1 ? "documents" : "document", nb > 1 ? "documents" : "document") : t("Aucun", "None");
}

const dernier = (actId, type) => (((H.B().numDocs || {})[actId] || {})[type] || 0);
const fixerDernier = (actId, type, n) => { const B = H.B(); B.numDocs = { ...(B.numDocs || {}), [actId]: { ...((B.numDocs || {})[actId] || {}), [type]: n } }; };
const saisi = (e) => Math.min(999999, Math.max(0, Math.round(Number(e && e.value) || 0)));

function mesInfos(actId, suite) {
  const { t } = H, a = H.actes().find((x) => x.id === actId); if (!a) return;
  const v = vendeur(actId);
  const m = H.ouvrir(`${H.entete(t("Mes informations", "My details"))}
    <p class="settings-hint">${t("Elles apparaissent en haut de tes devis et factures.", "They appear at the top of your quotes and invoices.")}</p>
    ${champ("nom", t("Nom de l'entreprise", "Business name"), v.nom || a.nom)}${champ("adresse", t("Adresse", "Address"), v.adresse)}${champ("tel", t("Téléphone", "Phone"), v.tel, "tel")}
    ${champ("rccm", t("Numéro RCCM (si tu en as un)", "RCCM number (if any)"), v.rccm)}${champ("ifu", t("Numéro IFU (si tu en as un)", "IFU tax number (if any)"), v.ifu)}
    ${champ("paiement", t("Comment on te paie", "How to pay you"), v.paiement, "text", t("Ex. Mobile Money au 01…, ou espèces", "E.g. Mobile Money on 01…, or cash"))}
    <label class="bud-check"><input type="checkbox" id="fx_tva"${v.tva ? " checked" : ""}> ${t("Je suis autorisé à facturer la TVA (18 %)", "I am allowed to charge VAT (18%)")}</label>
    <p class="settings-hint">${t("Ne coche que si tu es au régime réel. Dans le doute, demande à la DGI ou à un comptable.", "Tick only if you are under the real tax regime. If in doubt, ask the tax office or an accountant.")}</p>
    <p class="eyebrow">${t("Numérotation", "Numbering")}</p>
    ${champ("ndevis", t("Numéro du prochain devis", "Next quote number"), dernier(actId, "devis") + 1, "number")}${champ("nfacture", t("Numéro de la prochaine facture", "Next invoice number"), dernier(actId, "facture") + 1, "number")}
    <p class="settings-hint">${t("Tu faisais déjà des factures ? Écris le numéro qui suit ta dernière. On peut avancer, jamais revenir en arrière : deux documents n'ont pas le même numéro.", "Already invoicing? Enter the number after your last one. You can move forward, never back: no two documents share a number.")}</p>
    <p class="auth-error" id="fx_err"></p>
    <div class="bud-actions"><button class="btn-primary" id="fx_ok">${t("Enregistrer", "Save")}</button><button class="btn-secondary" data-bud-x>${t("Annuler", "Cancel")}</button></div>`);
  m.classList.add("ret-fen");
  m.querySelector("#fx_ok").addEventListener("click", () => {
    const g = (i) => m.querySelector("#fx_" + i).value.trim();
    const nums = ["devis", "facture"].map((type) => ({ type, n: saisi(m.querySelector("#fx_n" + type)) }));
    if (nums.some((x) => x.n <= dernier(actId, x.type))) { m.querySelector("#fx_err").textContent = t("Ce numéro est déjà passé. Le plus petit possible : devis " + (dernier(actId, "devis") + 1) + ", facture " + (dernier(actId, "facture") + 1) + ".", "That number is already used. Lowest possible: quote " + (dernier(actId, "devis") + 1) + ", invoice " + (dernier(actId, "facture") + 1) + "."); return; }
    nums.forEach((x) => fixerDernier(actId, x.type, x.n - 1));
    H.B().vendeurs = { ...(H.B().vendeurs || {}), [actId]: { nom: g("nom") || a.nom, adresse: g("adresse"), tel: g("tel"), rccm: g("rccm"), ifu: g("ifu"), paiement: g("paiement"), tva: m.querySelector("#fx_tva").checked } };
    H.fermer(); H.change(); if (suite) suite();
  });
}

/* modele : devis à reprendre (modifier, ou transformer en facture) */
function ecrire(actId, type, modele, modifier) {
  if (!vendeur(actId).nom) return mesInfos(actId, () => ecrire(actId, type, modele, modifier));
  const { t, esc, money } = H, a = H.actes().find((x) => x.id === actId); if (!a) return;
  const d = modele || {}, v = vendeur(actId), auj = H.aujourdhui(), fac = type === "facture";
  const ouverts = fac ? H.clientsOuverts(actId) : [], caisses = fac ? H.caisses(actId) : [];
  const m = H.ouvrir(`${H.entete((fac ? t("Facture", "Invoice") : t("Devis", "Quote")) + " · " + esc(a.nom))}
    ${!modifier && !dernier(actId, type) ? `${champ("num", fac ? t("Numéro de cette facture", "Number of this invoice") : t("Numéro de ce devis", "Number of this quote"), 1, "number")}<p class="settings-hint">${t("Première fois ici. Si tu en as déjà fait ailleurs, écris le numéro qui suit ton dernier ; sinon laisse 1. La suite se compte toute seule.", "First time here. If you made some elsewhere, enter the number after your last one; otherwise keep 1. The rest follows by itself.")}</p>` : ""}
    ${champ("client", t("Client", "Customer"), d.client)}${champ("ctel", t("Son téléphone (facultatif)", "Phone (optional)"), d.clientTel, "tel")}${champ("cifu", t("Son IFU (si c'est une entreprise)", "Tax number (if a business)"), d.clientIfu)}
    <p class="eyebrow">${t("Ce qui est vendu", "Items")}</p><div id="fx_lignes"></div>
    <button type="button" class="link-btn" id="fx_plus">+ ${t("Ajouter une ligne", "Add a line")}</button>
    <p class="bud-reste" id="fx_total"></p>
    ${champ("date", t("Date", "Date"), modifier ? d.date : auj, "date")}
    ${champ("ech", fac ? t("Date limite de paiement (facultatif)", "Payment due date (optional)") : t("Devis valable jusqu'au", "Quote valid until"), modifier || !fac ? d.echeance : "", "date")}
    ${champ("paiement", t("Conditions de paiement", "Payment terms"), d.paiement !== undefined ? d.paiement : v.paiement)}
    ${fac ? `${champ("paye", t("Déjà payé (acompte ou tout)", "Already paid (deposit or all)"), "", "number", "0")}
      <label class="field"><span>${t("Cet argent payé", "This money paid")}</span><select class="text-input" id="fx_caisse"><option value="">${t("est déjà noté (ou je le noterai)", "is already recorded (or I will)")}</option>${caisses.map((c) => `<option value="${esc(c.id)}">${t("à noter maintenant sur ", "record now on ")}${esc(c.nom)}</option>`).join("")}</select></label>
      <label class="field"><span>${t("Ce qui reste à payer", "What is left to pay")}</span><select class="text-input" id="fx_suivi"><option value="nouveau">${t("L'ajouter à « Mes clients me doivent »", "Add to “My clients owe me”")}</option>${ouverts.map((c) => `<option value="deja">${t("Déjà noté chez ", "Already under ")}${esc(c.nom)} (${money(c.montantRestant)})</option>`).join("")}<option value="non">${t("Ne pas le suivre", "Do not track it")}</option></select></label>
      <p class="settings-hint">${t("Si cette vente est déjà chez le client (vente à crédit), choisis « Déjà noté » pour ne pas la compter deux fois. La facture ne sort rien du stock. Une fois enregistrée, elle ne se modifie plus.", "If this sale is already under the customer (credit sale), choose “Already under” so it is not counted twice. The invoice takes nothing out of stock. Once saved it cannot be edited.")}</p>` : ""}
    <p class="auth-error" id="fx_err"></p>
    <div class="bud-actions"><button class="btn-primary" id="fx_ok">${t("Enregistrer", "Save")}</button><button class="btn-secondary" data-bud-x>${t("Annuler", "Cancel")}</button></div>`);
  m.classList.add("ret-fen");
  const q = (i) => m.querySelector("#fx_" + i), tva = v.tva ? 18 : 0;
  let lignes = (d.lignes && d.lignes.length ? d.lignes : [{ d: "", q: 1, pu: "" }]).map((l) => ({ ...l }));
  const lire = () => { lignes = [...m.querySelectorAll("[data-l]")].map((r) => ({ d: r.querySelector("[data-d]").value, q: r.querySelector("[data-q]").value, pu: r.querySelector("[data-p]").value })); };
  const total = () => { const x = totauxDoc({ lignes, tva, paye: fac ? q("paye").value : 0 }); q("total").textContent = t("Total : ", "Total: ") + money(x.total) + (x.paye ? " · " + t("reste ", "left ") + money(x.reste) : ""); };
  const dessiner = () => {
    q("lignes").innerHTML = lignes.map((l, i) => `<div data-l style="margin-bottom:10px;"><input class="text-input" data-d maxlength="80" placeholder="${t("Produit ou service", "Product or service")}" value="${esc(l.d || "")}"><div class="bud-deux" style="margin-top:4px;"><input class="text-input" data-q type="number" inputmode="decimal" min="0" step="any" placeholder="${t("Quantité", "Quantity")}" value="${esc(String(l.q ?? ""))}"><input class="text-input" data-p type="number" inputmode="numeric" min="0" placeholder="${t("Prix d'une unité", "Unit price")}" value="${esc(String(l.pu ?? ""))}"></div>${lignes.length > 1 ? `<button type="button" class="link-btn" data-lx="${i}" style="color:var(--brick);">${t("Retirer la ligne", "Remove line")}</button>` : ""}</div>`).join("");
    total();
  };
  dessiner();
  m.addEventListener("input", () => { lire(); total(); });
  m.addEventListener("click", (e) => {
    const x = e.target.closest("[data-lx]");
    if (x) { lire(); lignes.splice(+x.dataset.lx, 1); dessiner(); } else if (e.target.closest("#fx_plus")) { lire(); lignes.push({ d: "", q: 1, pu: "" }); dessiner(); }
  });
  q("ok").addEventListener("click", async () => {
    lire();
    const client = q("client").value.trim(), ut = lignes.filter((l) => l.d.trim() && Number(l.q) > 0 && Number(l.pu) > 0).map((l) => ({ d: l.d.trim(), q: Number(l.q), pu: Number(l.pu) }));
    const incompletes = lignes.some((l) => (l.d.trim() || l.pu) && !(l.d.trim() && Number(l.q) > 0 && Number(l.pu) > 0));
    if (!client) { q("err").textContent = t("Écris le nom du client.", "Enter the customer's name."); return; }
    if (!ut.length || incompletes) { q("err").textContent = t("Chaque ligne a besoin d'un nom, d'une quantité et d'un prix.", "Each line needs a name, a quantity and a price."); return; }
    const doc = { id: modifier ? d.id : "doc_" + Date.now().toString(36), type, actId, date: q("date").value || auj, client, clientTel: q("ctel").value.trim(), clientIfu: q("cifu").value.trim(), lignes: ut, tva, paye: fac ? Math.max(0, Math.round(+q("paye").value || 0)) : 0, echeance: q("ech").value, paiement: q("paiement").value.trim(), vendeur: { ...v } };
    const x = totauxDoc(doc);
    if (x.paye > x.total) { q("err").textContent = t("Le montant payé dépasse le total.", "The amount paid is more than the total."); return; }
    const suivi = fac ? q("suivi").value : "non", caisse = fac ? q("caisse").value : "";
    q("ok").disabled = true;
    const B = H.B(), docs = [...(B.docs || [])];
    if (modifier) { doc.num = d.num; docs[docs.findIndex((y) => y.id === d.id)] = doc; }
    else {
      const n = q("num") ? Math.max(1, saisi(q("num"))) : dernier(actId, type) + 1;
      fixerDernier(actId, type, n);
      doc.num = numeroDoc(type, n); docs.push(doc);
      if (fac && d.id) { const i = docs.findIndex((y) => y.id === d.id); if (i >= 0) docs[i] = { ...docs[i], facture: doc.num }; }
    }
    B.docs = docs;
    const credit = fac && suivi === "nouveau" && x.reste > 0 ? H.creerCreance({ actId, nom: client, total: x.total, reste: x.reste, echeance: doc.echeance, facture: doc.num }) : null;
    H.change();
    if (x.paye > 0 && caisse) await H.encaisser({ actId, montant: x.paye, caisse, date: doc.date, note: doc.num + " — " + client, credit: credit && credit.id, acompte: x.reste > 0 });
    H.fermer(); H.change(); voir(doc);
  });
}

/* Les lignes du document, communes à l'image et au texte. */
export function contenuDoc(d, t, money) {
  const v = d.vendeur || {}, x = totauxDoc(d), fac = d.type === "facture";
  const l = [{ s: v.nom || "", gros: 1 }, { s: [v.adresse, v.tel].filter(Boolean).join(" · ") }, { s: [v.rccm && "RCCM " + v.rccm, v.ifu && "IFU " + v.ifu].filter(Boolean).join(" · ") },
    { s: (fac ? t("FACTURE", "INVOICE") : t("DEVIS", "QUOTE")) + " " + d.num + (d.annulee ? " — " + t("ANNULÉE", "CANCELLED") : ""), gros: 1, haut: 1 }, { s: t("Date : ", "Date: ") + jour(d.date) },
    { s: t("Client : ", "Customer: ") + d.client }, { s: [d.clientTel, d.clientIfu && "IFU " + d.clientIfu].filter(Boolean).join(" · ") }, { trait: 1 }];
  d.lignes.forEach((y) => l.push({ s: y.d }, { s: "   " + y.q + " × " + money(y.pu), d: money(Math.round(y.q * y.pu)) }));
  l.push({ trait: 1 });
  if (d.tva) l.push({ s: t("Total hors taxe", "Total before tax"), d: money(x.ht) }, { s: "TVA " + d.tva + " %", d: money(x.tva) });
  l.push({ s: t("TOTAL", "TOTAL"), d: money(x.total), gros: 1 });
  if (!d.tva) l.push({ s: t("TVA non applicable", "VAT not applicable") });
  if (x.paye) l.push({ s: t("Acompte ou somme déjà payée", "Already paid"), d: "− " + money(x.paye) }, { s: t("Reste à payer", "Left to pay"), d: money(x.reste), gros: 1 });
  if (d.echeance) l.push({ s: (fac ? t("À payer avant le ", "Payment due by ") : t("Devis valable jusqu'au ", "Quote valid until ")) + jour(d.echeance), haut: 1 });
  if (d.paiement) l.push({ s: t("Paiement : ", "Payment: ") + d.paiement });
  l.push({ s: fac ? t("Signature ou cachet :", "Signature or stamp:") : t("Bon pour accord, le client :", "Agreed, the customer:"), haut: 1 }, { s: " ", haut: 1 }, { s: " ", haut: 1 });
  if (fac) l.push({ s: t("Ce document n'est pas une facture normalisée (MECeF) de la DGI.", "This is not a certified (MECeF) tax invoice."), petit: 1 });
  return l.filter((y) => y.trait || y.s);
}

function dessiner(d) {
  const L = 800, m = 40, c = document.createElement("canvas"), g = c.getContext("2d");
  const police = (y) => (y.gros ? "bold 30px" : y.petit ? "18px" : "23px") + " Arial, sans-serif";
  const rangs = [];
  contenuDoc(d, H.t, H.money).forEach((y) => {
    if (y.trait) return rangs.push(y);
    g.font = police(y);
    const max = L - 2 * m - (y.d ? g.measureText(y.d).width + 20 : 0), mots = y.s.split(" "); let cur = "";
    const morceaux = [];
    mots.forEach((w) => { const essai = cur ? cur + " " + w : w; if (cur && g.measureText(essai).width > max) { morceaux.push(cur); cur = w; } else cur = essai; });
    morceaux.push(cur);
    morceaux.forEach((s, i) => rangs.push({ ...y, s, d: i === morceaux.length - 1 ? y.d : "", haut: i ? 0 : y.haut }));
  });
  const h = (y) => (y.trait ? 24 : (y.gros ? 42 : y.petit ? 28 : 34) + (y.haut ? 22 : 0));
  c.width = L; c.height = 2 * m + rangs.reduce((s, y) => s + h(y), 0);
  g.fillStyle = "#fff"; g.fillRect(0, 0, c.width, c.height);
  let p = m;
  rangs.forEach((y) => {
    p += h(y);
    if (y.trait) { g.fillStyle = "#999"; g.fillRect(m, p - 12, L - 2 * m, 2); return; }
    g.font = police(y); g.fillStyle = y.petit ? "#555" : "#111"; g.textAlign = "left"; g.fillText(y.s, m, p - 8);
    if (y.d) { g.textAlign = "right"; g.fillText(y.d, L - m, p - 8); }
  });
  return c;
}

/* PDF d'une page contenant l'image JPEG du document (aucune bibliothèque). */
export function pdfImage(jpeg, l, h) {
  const enc = new TextEncoder(), parts = [], pos = [];
  let n = 0; const add = (x) => { const b = typeof x === "string" ? enc.encode(x) : x; parts.push(b); n += b.length; };
  const obj = (i, corps) => { pos[i] = n; add(`${i} 0 obj\n`); corps.forEach(add); add("\nendobj\n"); };
  const W = 595, Ht = Math.round(W * h / l), flux = `q ${W} 0 0 ${Ht} 0 0 cm /I Do Q`;
  add("%PDF-1.4\n");
  obj(1, ["<</Type/Catalog/Pages 2 0 R>>"]);
  obj(2, ["<</Type/Pages/Kids[3 0 R]/Count 1>>"]);
  obj(3, [`<</Type/Page/Parent 2 0 R/MediaBox[0 0 ${W} ${Ht}]/Resources<</XObject<</I 4 0 R>>>>/Contents 5 0 R>>`]);
  obj(4, [`<</Type/XObject/Subtype/Image/Width ${l}/Height ${h}/ColorSpace/DeviceRGB/BitsPerComponent 8/Filter/DCTDecode/Length ${jpeg.length}>>\nstream\n`, jpeg, "\nendstream"]);
  obj(5, [`<</Length ${flux.length}>>\nstream\n${flux}\nendstream`]);
  const xref = n;
  add(`xref\n0 6\n0000000000 65535 f \n${[1, 2, 3, 4, 5].map((i) => String(pos[i]).padStart(10, "0") + " 00000 n \n").join("")}trailer\n<</Size 6/Root 1 0 R>>\nstartxref\n${xref}\n%%EOF`);
  const out = new Uint8Array(n); let o = 0; parts.forEach((b) => { out.set(b, o); o += b.length; });
  return out;
}

const octets = (url) => Uint8Array.from(atob(url.split(",")[1]), (c) => c.charCodeAt(0));
async function envoyer(nom, type, donnees) {
  const fichier = new File([donnees], nom, { type }), p = partageNatif();
  if (p) {
    const base64 = await new Promise((ok, non) => { const r = new FileReader(); r.onload = () => ok(String(r.result).split(",")[1]); r.onerror = non; r.readAsDataURL(fichier); });
    try { await p.partager({ nom, type, donnees: base64 }); } catch (e) { alert(H.t("Le partage n'a pas marché : fais une capture d'écran.", "Sharing failed: take a screenshot.")); console.error(e); }
    return;
  }
  if (navigator.canShare && navigator.canShare({ files: [fichier] })) { try { await navigator.share({ files: [fichier] }); return; } catch (e) { if (e.name === "AbortError") return; } }
  const a = document.createElement("a"); a.href = URL.createObjectURL(fichier); a.download = nom; document.body.appendChild(a); a.click(); a.remove();
}

function voir(d) {
  const { t, money } = H, c = dessiner(d), texte = contenuDoc(d, t, money).map((y) => (y.trait ? "———" : y.s + (y.d ? " : " + y.d : ""))).join("\n");
  const m = H.ouvrir(`${H.entete(d.num)}
    <img alt="${d.num}" src="${c.toDataURL("image/png")}" style="width:100%;border:1px solid var(--line);border-radius:6px;">
    ${natif() && !partageNatif() ? `<p class="settings-hint">${t("Pour envoyer l'image : fais une capture d'écran, ou mets à jour l'application.", "To send the picture, take a screenshot, or update the app.")}</p>
      <div class="bud-actions"><button class="btn-primary" id="fx_wa">${t("Envoyer le texte par WhatsApp", "Send the text on WhatsApp")}</button></div>`
      : `<div class="bud-actions"><button class="btn-primary" id="fx_img">${t("Partager l'image", "Share the image")}</button><button class="btn-secondary" id="fx_pdf">PDF</button></div>`}
    <div class="bud-liens" style="margin-top:12px;">
      ${d.type === "devis" && !d.facture ? `<button type="button" class="link-btn" id="fx_fac">${t("Transformer en facture", "Turn into an invoice")}</button><button type="button" class="link-btn" id="fx_mod">${t("Modifier", "Edit")}</button>` : ""}
      ${!d.annulee ? `<button type="button" class="link-btn" id="fx_annul" style="color:var(--brick);">${d.type === "devis" ? t("Annuler ce devis", "Cancel this quote") : t("Annuler cette facture", "Cancel this invoice")}</button>` : ""}
      <button type="button" class="link-btn" data-bud-x>${t("Fermer", "Close")}</button></div>`);
  m.classList.add("ret-fen");
  const q = (i) => m.querySelector("#fx_" + i);
  if (q("img")) q("img").addEventListener("click", () => c.toBlob((b) => envoyer(d.num + ".png", "image/png", b), "image/png"));
  if (q("pdf")) q("pdf").addEventListener("click", () => envoyer(d.num + ".pdf", "application/pdf", pdfImage(octets(c.toDataURL("image/jpeg", 0.92)), c.width, c.height)));
  if (q("wa")) q("wa").addEventListener("click", () => { location.href = "https://wa.me/?text=" + encodeURIComponent(texte); });
  if (q("fac")) q("fac").addEventListener("click", () => { H.fermer(); ecrire(d.actId, "facture", d); });
  if (q("mod")) q("mod").addEventListener("click", () => { H.fermer(); ecrire(d.actId, "devis", d, true); });
  if (q("annul")) q("annul").addEventListener("click", () => {
    if (!confirm(t("Annuler " + d.num + " ? Il reste dans la liste avec la mention « Annulée ». L'argent déjà noté reste dans ta caisse.", "Cancel " + d.num + "? It stays in the list marked cancelled. Money already recorded stays in your till."))) return;
    const B = H.B(); B.docs = (B.docs || []).map((y) => (y.id === d.id ? { ...y, annulee: true } : y));
    if (d.type === "facture") B.credits = (B.credits || []).filter((y) => !(y.facture === d.num && y.activiteId === d.actId));
    H.fermer(); H.change();
  });
}
