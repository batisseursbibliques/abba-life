/* ============================================================
   MES DEUX CHIFFRES + AVANT D'EMPRUNTER (module 11 du Parcours, « Maîtriser son argent »)
   - Minimum pour vivre et moyenne gagnée sur 6 mois : B.reperes = { min: {poste: montant}, gains: {"AAAA-MM": montant} }
   - Calculateur de prêt : rien n'est enregistré.
   Le contexte (données, fenêtres) vient de budget.js.
   ============================================================ */
export const POSTES_MIN = ["logement", "nourriture", "transport", "communication", "sante", "hygiene", "education", "parents", "impots", "autres", "formation", "famille"];
export const totalMin = (rep) => POSTES_MIN.reduce((a, k) => a + (Number(rep && rep.min && rep.min[k]) || 0), 0);

/* Montant saisi par mois (1), trimestre (3) ou an (12), ramené au mois. */
export const parMois = (montant, freq) => Math.round(Math.max(0, +montant || 0) / (+freq || 1));
/* Revenu à recevoir pour que la part « vie courante » couvre le minimum et la dette. */
export const revenuNecessaire = (min, dette, part) => Math.ceil(((min || 0) + (dette || 0)) * 100 / (part > 0 ? part : 100));

export const CAT_MIN = { logement: "Logement", nourriture: "Nourriture", transport: "Transport", communication: "Communication", sante: "Santé", hygiene: "Habits, hygiène et beauté", education: "Éducation des enfants", parents: "Soins aux parents", impots: "Impôts, frais et cotisations", autres: "Autre dépense", formation: "Formation et livres", famille: "Famille et proches" };
/* Pure. Part d'un montant mensuel pour une période d'un même mois : « à une date » = en entier si le jour tombe dedans, sinon rien ; le reste au prorata des jours. */
export function partPeriode(montant, mode, jour, du, au, joursMois) {
  const d = +du.slice(8), f = +au.slice(8);
  if (mode === "date") { const j = Math.min(jour, joursMois); return j >= d && j <= f ? montant : 0; }
  return Math.round(montant * (f - d + 1) / joursMois);
}

const PRIORITES = [["Nourriture", "Logement", "Santé", "Transport"], ["Remboursement de dette", "Communication"], ["Éducation des enfants", "Soins aux parents", "Impôts, frais et cotisations", "Autre dépense", "Habits, hygiène et beauté"], ["Formation et livres", "Famille et proches"]];
/* Pure. voulu = { catégorie: montant } ; sert chaque groupe dans l'ordre (au prorata s'il manque ; dette et communication à parts égales), le reste des catégories en dernier. */
export function ajuster(voulu, dispo) {
  let reste = Math.max(0, Math.floor(dispo));
  const r = {}, connus = PRIORITES.flat();
  [...PRIORITES, Object.keys(voulu).filter((c) => !connus.includes(c))].forEach((g) => {
    const total = g.reduce((a, c) => a + (voulu[c] || 0), 0), k = total > reste ? reste / total : 1;
    if (g.includes("Communication") && total > reste) {
      /* Parts égales ; ce que le plus petit ne prend pas revient à l'autre. */
      const tri = g.filter((c) => voulu[c]).sort((a, b) => voulu[a] - voulu[b]);
      let dispoG = reste;
      tri.forEach((c, i) => { r[c] = Math.floor(Math.min(voulu[c], dispoG / (tri.length - i))); dispoG -= r[c]; });
    } else g.forEach((c) => { if (voulu[c]) r[c] = Math.floor(voulu[c] * k); });
    reste -= Math.min(total, reste);
  });
  return r;
}

/* Pure. Coussin d'abord jusqu'au palier, puis les projets selon leur besoin du mois (au prorata), le surplus au coussin. */
export function proposerPartage(montant, coussin, projets, palier, mois) {
  const r = { [coussin.id]: Math.min(montant, Math.max(0, palier - coussin.deja)) };
  let reste = montant - r[coussin.id];
  const rang = (c) => +c.slice(0, 4) * 12 + +c.slice(5, 7);
  const besoins = projets.map((p) => [p.id, Math.max(0, Math.ceil((p.cible - p.deja) / (p.date ? Math.max(1, rang(p.date) - rang(mois) + 1) : 12)))]);
  const total = besoins.reduce((a, b) => a + b[1], 0), k = total > reste ? reste / total : 1;
  besoins.forEach(([id, b]) => { r[id] = Math.floor(b * k); });
  r[coussin.id] += reste - besoins.reduce((a, [id]) => a + r[id], 0);
  return r;
}

/* Pure. cles = 6 mois entiers (du plus récent au plus ancien) ; ecrits = B.reperes.gains ; notes = revenus notés par mois.
   Un mois à zéro compte dès que le suivi a commencé ; les mois d'avant sont ignorés. */
export function moyenneGains(cles, ecrits, notes) {
  const e = ecrits || {}, connus = cles.filter((k) => e[k] !== undefined || notes[k] > 0).sort();
  if (!connus.length) return null;
  const pris = cles.filter((k) => k >= connus[0]);
  const total = pris.reduce((a, k) => a + (e[k] !== undefined ? e[k] : notes[k] || 0), 0);
  return { montant: Math.round(total / pris.length), n: pris.length };
}

/* Pure. o = { montant, duree (mois), taux (%), unite: "mois"|"an", base: "depart"|"reste", frais, retenus }.
   mensualités égales ; « reste » = intérêt sur ce qui reste à rembourser. tauxAn = coût réel par an, tout compris. */
export function calculerPret(o) {
  const M = +o.montant || 0, n = Math.round(+o.duree || 0), frais = Math.max(0, +o.frais || 0);
  if (!(M > 0) || !(n > 0) || n > 360 || frais >= M) return null;
  const i = Math.max(0, +o.taux || 0) / 100 / (o.unite === "an" ? 12 : 1);
  const mens = !i ? M / n : o.base === "depart" ? M / n + M * i : M * i / (1 - Math.pow(1 + i, -n));
  const recu = o.retenus ? M - frais : M, total = mens * n + (o.retenus ? 0 : frais), net = M - frais;
  let bas = 0, haut = 2;
  for (let k = 0; k < 80; k++) { const r = (bas + haut) / 2, va = r ? mens * (1 - Math.pow(1 + r, -n)) / r : mens * n; if (va > net) bas = r; else haut = r; }
  return { mensualite: Math.round(mens), recu: Math.round(recu), total: Math.round(total), cout: Math.round(total - recu), tauxAn: Math.round(bas * 1200 * 10) / 10 };
}

/* Pure. Plus grande mensualité supportable : un tiers de la moyenne, sans dépasser ce qui reste après le minimum ; moins ce qu'on rembourse déjà. */
export function mensualiteMax(moyenne, minimum, deja) {
  if (!(moyenne > 0)) return null;
  const plafond = minimum > 0 ? Math.min(moyenne / 3, moyenne - minimum) : moyenne / 3;
  return Math.max(0, Math.floor(plafond - (deja || 0)));
}

/* ---------- Écrans ---------- */
let H = null, demande = "", pret = false;
export function brancherReperes(h) { H = h; }
const six = () => { const r = []; let c = H.C.moisDe(H.X().todayStr()); for (let i = 0; i < 6; i++) { c = H.C.moisPrecedent(c); r.push(c); } return r; };
const notesDe = (cles) => Object.fromEntries(cles.map((k) => [k, H.revenusDuMois(k)]));
const moyenne = () => { const cles = six(); return moyenneGains(cles, (H.B().reperes || {}).gains, notesDe(cles)); };
const champ = (id, lib, v) => `<label class="field"><span>${lib}</span><input class="text-input" id="${id}" type="number" inputmode="numeric" min="0" value="${v || v === 0 ? v : ""}" placeholder="0"></label>`;
const ligne = (a, b) => `<div class="ledger-row"><span>${a}</span><span class="num">${b}</span></div>`;

export function rendreReperes() {
  const sit = document.getElementById("budSituationWrap"); if (!sit || !H || !H.X()) return;
  let w = document.getElementById("budReperesWrap");
  if (!w) { w = document.createElement("div"); w.id = "budReperesWrap"; sit.after(w); }
  const cles = six(), id = cles.join(",");
  if (id !== demande) { demande = id; pret = false; H.charger(cles).then(() => { pret = true; H.rendre(); }); }
  if (!pret) return;
  const { t, money, esc } = H, rep = H.B().reperes || {}, min = totalMin(rep), moy = moyenne();
  const dette = H.dette(), besoin = revenuNecessaire(min, dette, H.partVie());
  let avis = "";
  if (min && moy) avis = moy.montant >= besoin
    ? `<div class="plan-bande"><p>${t("Tes gains couvrent ton minimum. Si l'argent arrive par à-coups, donne-toi un salaire de ", "Your income covers your minimum. If it comes irregularly, pay yourself ")}<b>${money(Math.round(min / 4))}</b>${t(" par semaine.", " a week.")}</p></div>`
    : `<div class="plan-bande plan-attention"><p>${t("Il te manque environ ", "You are short about ")}<b>${money(besoin - moy.montant)}</b>${t(" de revenu par mois. Baisse ce qui peut l'être et cherche à faire rentrer plus.", " of income a month. Cut what you can and look for more income.")}</p></div>`;
  w.innerHTML = `<section class="vue-bloc vue-reperes"><h3 class="vue-titre">${t("Mes deux chiffres", "My two numbers")}</h3><div class="vue-corps">
    ${ligne(t("Mon minimum pour vivre par mois", "My minimum to live per month"), min ? money(min) : "—")}
    ${min && dette ? ligne(t("Ma dette à rembourser par mois", "My debt payment per month"), money(dette)) : ""}
    ${min ? ligne(t("Ce que je dois recevoir au moins", "What I need to receive at least"), money(besoin)) + `<p class="settings-hint">${t("La vie courante est ", "Living costs are ")}${H.partVie()} % ${t("de ce que tu reçois ; le reste va à la dîme et aux autres parts.", "of what you receive; the rest goes to tithe and the other shares.")}</p>` : ""}
    ${ligne(t("Ce que je gagne en moyenne", "My average income") + (moy ? ` <small>(${moy.n} ${t("mois", "months")})</small>` : ""), moy ? money(moy.montant) : "—")}
    ${avis}
    <div class="bud-liens"><button type="button" class="link-btn" id="repMin">${t(min ? "Modifier mon minimum" : "Écrire mon minimum", min ? "Edit my minimum" : "Write my minimum")}</button><button type="button" class="link-btn" id="repGains">${t("Mes 6 derniers mois", "My last 6 months")}</button></div></div></section>`;
  w.querySelector("#repMin").addEventListener("click", ouvrirMinimum);
  w.querySelector("#repGains").addEventListener("click", ouvrirGains);
}

export function ouvrirMinimum() {
  const { t } = H, rep = H.B().reperes || {};
  const L = { logement: t("Logement (loyer, eau, électricité)", "Housing (rent, water, power)"), nourriture: t("Nourriture", "Food"), transport: t("Transport", "Transport"), communication: t("Communication (téléphone, internet)", "Communication (phone, internet)"), sante: t("Santé", "Health"), hygiene: t("Habits et hygiène indispensables", "Essential clothing and hygiene"), education: t("Éducation des enfants", "Children's education"), parents: t("Soins aux parents", "Care for parents"), impots: t("Impôts, frais et cotisations", "Taxes, fees and dues"), autres: t("Autre chose obligatoire", "Other essential"), formation: t("Formation et livres (facultatif)", "Training and books (optional)"), famille: t("Famille et proches (facultatif)", "Family (optional)") };
  const saisi = (k) => (rep.saisi && rep.saisi[k] !== undefined ? rep.saisi[k] : rep.min && rep.min[k]) || "";
  const freq = (k) => `<select class="text-input" id="fq_${k}" aria-label="${t("Fréquence", "Frequency")}">${[[1, t("par mois", "a month")], [3, t("par trimestre", "a quarter")], [12, t("par an", "a year")]].map(([v, l]) => `<option value="${v}"${((rep.freq && rep.freq[k]) || 1) === v ? " selected" : ""}>${l}</option>`).join("")}</select>`;
  const m = H.ouvrir(`${H.entete(t("Mon minimum pour vivre", "My minimum to live"))}
    <p class="settings-hint">${t("La somme en dessous de laquelle tu ne peux pas descendre. Pas les loisirs, pas les cérémonies. La dette est ajoutée d'après ton plan : ne la retape pas. Laisse vide ce qui ne te concerne pas.", "The amount you cannot go below. No leisure, no ceremonies. Debt is added from your plan: do not retype it. Leave blank what does not apply.")}</p>
    ${POSTES_MIN.map((k) => champ("min_" + k, L[k], saisi(k)) + freq(k)).join("")}
    <p class="bud-reste" id="minTotal"></p>
    <div class="bud-actions"><button class="btn-primary" id="repOk">${t("Enregistrer", "Save")}</button><button class="btn-secondary" data-bud-x>${t("Annuler", "Cancel")}</button></div>`);
  m.classList.add("ret-fen");
  const lire = () => {
    const s = {}, f = {}, min = {};
    POSTES_MIN.forEach((k) => { s[k] = Math.max(0, Math.round(+m.querySelector("#min_" + k).value || 0)); f[k] = +m.querySelector("#fq_" + k).value; min[k] = parMois(s[k], f[k]); });
    return { saisi: s, freq: f, min };
  };
  const total = () => { m.querySelector("#minTotal").textContent = t("Minimum par mois : ", "Minimum a month: ") + H.money(totalMin(lire())); };
  total(); m.addEventListener("input", total); m.addEventListener("change", total);
  m.querySelector("#repOk").addEventListener("click", () => {
    H.B().reperes = { ...rep, ...lire() }; H.minimumChange(); H.fermer(); H.sauver();
  });
}

function ouvrirGains() {
  const { t } = H, rep = H.B().reperes || {}, cles = six(), notes = notesDe(cles), e = rep.gains || {};
  const m = H.ouvrir(`${H.entete(t("Mes 6 derniers mois", "My last 6 months"))}
    <p class="settings-hint">${t("Tout ce que tu as gagné chaque mois. Ce que tu as noté est déjà rempli ; complète le reste. Un mois sans rien : écris 0. Laisse vide un mois dont tu ne sais rien.", "Everything you earned each month. What you recorded is filled in; complete the rest. A month with nothing: write 0. Leave blank a month you know nothing about.")}</p>
    ${cles.map((k) => champ("g_" + k, H.nomMois(k), e[k] !== undefined ? e[k] : notes[k] || "")).join("")}
    <div class="bud-actions"><button class="btn-primary" id="repOk">${t("Enregistrer", "Save")}</button><button class="btn-secondary" data-bud-x>${t("Annuler", "Cancel")}</button></div>`);
  m.classList.add("ret-fen");
  m.querySelector("#repOk").addEventListener("click", () => {
    const gains = { ...e };
    cles.forEach((k) => { const s = m.querySelector("#g_" + k).value, v = Math.max(0, Math.round(+s || 0)); if (s === "" || (notes[k] > 0 && v === notes[k])) delete gains[k]; else gains[k] = v; });
    H.B().reperes = { ...rep, gains }; H.fermer(); H.sauver();
  });
}

export function rendreBoutonPret() {
  const avant = document.getElementById("detteAjoutBtn"); if (!avant || !H || document.getElementById("budPretBtn")) return;
  const b = document.createElement("button");
  b.type = "button"; b.id = "budPretBtn"; b.className = "btn-secondary dette-ajout-btn";
  b.textContent = H.t("Avant d'emprunter : calculer le prêt", "Before borrowing: work out the loan");
  b.addEventListener("click", ouvrirPret);
  avant.before(b);
}

function ouvrirPret() {
  const { t, money } = H;
  const offre = (n) => `<p class="eyebrow">${t("Offre ", "Offer ")}${n}</p>
    ${champ("p" + n + "_montant", t("Somme empruntée", "Amount borrowed"))}${champ("p" + n + "_duree", t("Durée en mois", "Length in months"))}
    <label class="field"><span>${t("Taux d'intérêt (%)", "Interest rate (%)")}</span><span class="bud-deux"><input class="text-input" id="p${n}_taux" type="number" inputmode="decimal" min="0" step="any"><select class="text-input" id="p${n}_unite"><option value="mois">${t("par mois", "a month")}</option><option value="an">${t("par an", "a year")}</option></select></span></label>
    <label class="field"><span>${t("Intérêt calculé sur", "Interest worked out on")}</span><select class="text-input" id="p${n}_base"><option value="depart">${t("la somme de départ", "the starting amount")}</option><option value="reste">${t("ce qui reste à rembourser", "what is left to repay")}</option></select></label>
    ${champ("p" + n + "_frais", t("Frais de dossier et assurance", "Fees and insurance"))}
    <label class="bud-check"><input type="checkbox" id="p${n}_retenus"> ${t("Ces frais sont retenus sur la somme prêtée", "These fees are taken out of the loan")}</label>
    <div id="p${n}_res"></div>`;
  const m = H.ouvrir(`${H.entete(t("Avant d'emprunter", "Before borrowing"))}
    <p class="settings-hint">${t("Demande toujours : ce taux, c'est par mois ou par an, et calculé sur quoi ? Rien n'est enregistré ici.", "Always ask: is this rate monthly or yearly, and worked out on what? Nothing is saved here.")}</p>
    ${offre(1)}<button type="button" class="link-btn" id="pret2">${t("+ Comparer avec une 2e offre", "+ Compare with a 2nd offer")}</button><div id="pretB" hidden>${offre(2)}</div>
    <div id="pretAvis"></div>
    <div class="bud-actions"><button class="btn-secondary" data-bud-x>${t("Fermer", "Close")}</button></div>`);
  m.classList.add("ret-fen");
  const v = (id) => m.querySelector("#" + id);
  const calc = () => {
    const rep = H.B().reperes || {}, moy = moyenne(), min = totalMin(rep), max = mensualiteMax(moy && moy.montant, min, H.dejaRembourse());
    const res = [1, 2].map((n) => {
      const r = calculerPret({ montant: v(`p${n}_montant`).value, duree: v(`p${n}_duree`).value, taux: v(`p${n}_taux`).value, unite: v(`p${n}_unite`).value, base: v(`p${n}_base`).value, frais: v(`p${n}_frais`).value, retenus: v(`p${n}_retenus`).checked });
      v(`p${n}_res`).innerHTML = !r ? "" : `${ligne(t("Tu reçois vraiment", "You really receive"), money(r.recu))}${ligne(t("Mensualité", "Monthly payment"), money(r.mensualite))}${ligne(t("Total à payer", "Total to pay"), money(r.total))}
        <div class="ledger-row total"><span>${t("Coût du prêt", "Cost of the loan")}</span><span class="num">${money(r.cout)}</span></div>
        <p class="settings-hint">${t("Coût réel, frais compris : environ ", "Real cost, fees included: about ")}${String(r.tauxAn).replace(".", t(",", "."))} % ${t("par an.", "a year.")}</p>
        ${r.tauxAn > 24 ? `<div class="plan-bande plan-alerte"><p>${t("Au-dessus du taux maximum autorisé (24 % pour les microfinances et autres prêteurs, 14 % pour les banques). Vérifie la limite en vigueur et ne signe pas.", "Above the legal maximum (24% for microfinance and other lenders, 14% for banks). Check the current limit and do not sign.")}</p></div>` : r.tauxAn > 14 ? `<p class="settings-hint">${t("Pour une banque, la limite est de 14 % tout compris : vérifie.", "For a bank the limit is 14% all inclusive: check.")}</p>` : ""}
        ${max === 0 ? `<div class="plan-bande plan-alerte"><p>${t("En ce moment, il ne te reste pas de place pour une nouvelle mensualité.", "Right now you have no room for a new monthly payment.")}</p></div>` : max !== null && r.mensualite > max ? `<div class="plan-bande plan-alerte"><p>${t("Mensualité trop lourde : tu peux supporter au plus ", "Payment too heavy: you can bear at most ")}<b>${money(max)}</b>.</p></div>` : max !== null ? `<div class="plan-bande"><p>${t("La mensualité reste sous ta limite de ", "The payment stays within your limit of ")}<b>${money(max)}</b>.</p></div>` : ""}`;
      return n === 1 || !v("pretB").hidden ? r : null;
    });
    let avis = "";
    if (res[0] && res[1]) avis += res[0].cout === res[1].cout ? `<p>${t("Les deux offres coûtent pareil.", "Both offers cost the same.")}</p>` : `<div class="plan-bande"><p>${t("L'offre ", "Offer ")}<b>${res[0].cout < res[1].cout ? 1 : 2}</b>${t(" coûte moins cher : ", " is cheaper: ")}<b>${money(Math.abs(res[0].cout - res[1].cout))}</b>${t(" de différence.", " difference.")}</p></div>`;
    if (max === null) avis += `<p class="settings-hint">${t("Écris « Mes deux chiffres » (dans Ma situation) pour savoir quelle mensualité tu peux supporter.", "Fill in “My two numbers” (under My situation) to know what monthly payment you can bear.")}</p>`;
    else avis += `<p class="settings-hint">${t("Limite : un tiers de ta moyenne, sans dépasser ce qui reste après ton minimum, moins tes remboursements actuels. Si tes revenus varient, pense à tes mauvais mois.", "Limit: a third of your average, within what is left after your minimum, less current repayments. If income varies, think of your bad months.")}${!min ? " " + t("Ton minimum n'est pas encore écrit.", "Your minimum is not written yet.") : ""}</p>`;
    v("pretAvis").innerHTML = avis;
  };
  m.addEventListener("input", calc); m.addEventListener("change", calc);
  v("pret2").addEventListener("click", () => { v("pretB").hidden = false; v("pret2").hidden = true; calc(); });
  H.charger(six()).then(calc);
}
