/* Dictée de l'ESPACE ACTIVITÉ (règles simples, sans serveur). « J'ai acheté 100 cahiers pour 50 000 et 12 mètres de tissu à 1 500 le mètre »
   → une ligne par chose : genre (stock, materiel, charge, autre, entree), nom, quantité, unité, somme. La personne relit avant d'enregistrer. */
import { motsEnChiffres } from "./dictee.js";
const sans = (s) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "");
const UNITE = /^(metres?|m|yards?|kg|kilos?|sacs?|cartons?|paquets?|litres?|bouteilles?|bidons?|boites?|rouleaux?|pieces?|douzaines?|casiers?|pagnes?|tas|bassines?)$/;
const MATERIEL = /\b(materiel|machine|ordinateur|congelateur|frigo|refrigerateur|moto|fer a repasser|imprimante|groupe electrogene|etagere|comptoir|table|chaise|ciseaux|ventilateur|velo|balance)s?\b/;
const CHARGES = [["Salaire ouvrier", /\b(salaire|ouvrier|apprenti|employe)/], ["Transport", /\b(transport|taxi|zem|zemidjan|essence|carburant|livraison)\b/], ["Loyer", /\bloyer\b/],
  ["Électricité / eau", /\b(electricite|courant|sbee|soneb|facture d'eau)\b/], ["Communication", /\b(communication|forfait|internet|appels|credit d'appel)\b/], ["Frais et pertes", /\b(frais|perte)/]];
const ACHAT = /\b(achete\w*|achat|pris|approvisionne\w*|commande|bought)\b/, VENTE = /\b(vendu\w*|vente|encaisse\w*|recu|commission|m'a paye|avance|sold|received)\b/, PAYE = /\b(paye\w*|depense\w*|regle|donne|paid|spent)\b/;
const VIDE = /^(j'ai|jai|j|ai|je|on|a|nous|avons|aussi|et|puis|ensuite|hier|avant-hier|aujourd'hui|de|des|du|la|le|les|un|une|stock|marchandises?|achete\w*|achat|pris|vendu\w*|vente|paye\w*|depense\w*|recu|encaisse\w*|approvisionne\w*|commande|bought|sold|paid|spent|i)$/;
export function analyserActivite(texte, { aujourdhui = new Date(), modele = "commerce" } = {}) {
  let u = String(texte || "").toLowerCase().replace(/[’`]/g, "'").replace(/\s+/g, " ").trim();
  u = motsEnChiffres(u).replace(/(\d)[ .\u00a0\u202f](?=\d{3}(?!\d))/g, "$1").replace(/(\d+) mille\b/g, (m, n) => n * 1000);
  const morceaux = []; let attente = "";
  u.split(/[;!?\n]+|\.(?!\d)|,(?!\d)|\s(?=(?:et|puis|ensuite)\s)/).forEach((p) => { attente += " " + p.trim(); if (/\d/.test(p)) { morceaux.push(attente.trim()); attente = ""; } });
  if (attente.trim() && morceaux.length) morceaux[morceaux.length - 1] += attente;
  let verbe = "";
  return morceaux.map((brut) => {
    const s = sans(brut), v = VENTE.test(s) ? "vente" : ACHAT.test(s) ? "achat" : PAYE.test(s) ? "paye" : verbe; verbe = v;
    const nums = [...s.matchAll(/\d+(?:[.,]\d+)?/g)].map((m) => {
      const avant = s.slice(0, m.index), apres = s.slice(m.index + m[0].length).trim();
      return { n: Number(m[0].replace(",", ".")), brut: m[0], argent: /^(f\b|fcfa|cfa|francs?)/.test(apres) || /(\bpour|\ba|\bde|coute|somme de|total de)\s*$/.test(avant) };
    });
    let prix = [...nums].reverse().find((x) => x.argent) || (nums.length > 1 ? nums.reduce((a, b) => (b.n > a.n ? b : a)) : nums.find((x) => x.n >= 500));
    const q = nums.find((x) => x !== prix), qte = q ? q.n : 1;
    let somme = prix ? Math.round(prix.n) : 0;
    if (q && /\b(chacun|chacune|l'unite|la piece|piece a|le (metre|sac|carton|paquet|kilo|litre|bidon|yard|rouleau)|la (boite|bouteille|douzaine))\b/.test(s)) somme = Math.round(somme * qte);
    // le nom : les mots qui restent avant le prix (« 12 mètres de tissu à 18000 » → Tissu)
    const chez = (brut.match(/(?:^|\s)chez ([a-zà-ÿ'-]+)/) || [])[1] || "";
    let reste = brut.replace(/(^|\s)(à crédit|a credit|chez [a-zà-ÿ'-]+|par mobile money|en espèces)(?=\s|$)/g, "");
    if (prix) reste = reste.replace(new RegExp("\\s*(\\bpour|à|\\ba\\b|à un total de)?\\s*(la somme de )?\\b" + prix.brut.replace(".", "\\.") + "\\b.*$"), (m, a, b, i) => (i > 0 ? "" : m));
    let mots = reste.replace(/\d+(?:[.,]\d+)?|\bf(cfa)?\b|\bfrancs?\b|\bcfa\b/g, " ").replace(/\b(d'|l')/g, "").split(/\s+/).filter(Boolean);
    while (mots.length && (VIDE.test(sans(mots[0])) || /^(pour|à)$/.test(mots[0]))) mots.shift();
    let unite = "";
    if (mots.length && UNITE.test(sans(mots[0]))) { unite = mots.shift(); while (mots.length && /^(de|d'|des|du)$/.test(mots[0])) mots.shift(); }
    while (mots.length && /^(pour|à|a|de|et)$/.test(mots[mots.length - 1])) mots.pop();
    let nom = mots.slice(0, 5).join(" "); nom = nom.charAt(0).toUpperCase() + nom.slice(1);
    const charge = (CHARGES.find(([, r]) => r.test(s)) || [])[0];
    let genre = "autre", categorie = "Autre dépense d'activité";
    if (v === "vente") { genre = "entree"; categorie = modele === "momo" ? "Commission" : modele === "service" ? (/avance/.test(s) ? "Avance de client" : "Paiement de client") : "Ventes"; }
    else if (v === "achat" && MATERIEL.test(s)) { genre = "materiel"; categorie = "Achat de matériel"; }
    else if (charge) { genre = "charge"; categorie = charge; }
    else if (v === "achat" && modele !== "momo") { genre = "stock"; categorie = modele === "service" ? "Matières et fournitures" : "Achats de stock"; }
    const d = new Date(aujourdhui.getTime()), su = sans(u);
    if (/avant-?hier/.test(s)) d.setDate(d.getDate() - 2); else if (/\bhier\b/.test(s) || (/^\W*hier\b/.test(su) && !/aujourd/.test(su))) d.setDate(d.getDate() - 1);
    return { genre, categorie, nom, qte, unite, somme, date: d.toISOString().slice(0, 10), momo: /mobile money|momo/.test(s), credit: /a credit|plus tard/.test(s), four: chez.charAt(0).toUpperCase() + chez.slice(1) };
  });
}
