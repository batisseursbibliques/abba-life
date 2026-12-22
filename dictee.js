/* ============================================================
   DICTÉE DES FINANCES : analyse par règles (aucun serveur, aucune IA).
   On raconte sa journée (« j'ai dépensé 2 000 pour le transport, 30 000 sont entrés par Mobile Money »),
   et l'analyse propose des mouvements : revenu ou dépense, montant, catégorie, date, moyen de paiement.
   Rien n'est enregistré sans que la personne ait relu et validé.
   ============================================================ */

const AVEC = "àâäáéèêëíìîïóòôöúùûüçœ", SANS = "aaaaeeeeiiiioooouuuucô".replace("ô", "o");
const unacc = (s) => String(s).replace(/[àâäáéèêëíìîïóòôöúùûüçœ]/g, (c) => SANS[AVEC.indexOf(c)]);   // 1 caractère → 1 caractère : les positions restent alignées
const norm = (s) => String(s || "").toLowerCase().replace(/[’`]/g, "'");

/* ---- Nombres écrits en lettres → chiffres (« deux mille cinq cents » → 2500) ---- */
const UNITES = { zero: 0, dix: 10, un: 1, une: 1, deux: 2, trois: 3, quatre: 4, cinq: 5, six: 6, sept: 7, huit: 8, neuf: 9, dix: 10, onze: 11, douze: 12, treize: 13, quatorze: 14, quinze: 15, seize: 16 };
const DIZAINES = { vingt: 20, trente: 30, quarante: 40, cinquante: 50, soixante: 60, quatrevingt: 80 };
export function motsEnChiffres(texte) {
  const mots = texte.replace(/quatre-vingts?/g, "quatrevingt").split(/(\s+)/);
  const sortie = [];
  let i = 0;
  while (i < mots.length) {
    const m = mots[i];
    const base = unacc(m.replace(/[,.;:!?]+$/, ""));
    const precedent = sortie.length ? sortie[sortie.length - 1] : "";
    const apresChiffre = /\d$/.test(sortie.slice().reverse().find((x) => x.trim()) || "");
    const debutNb = (base in UNITES && base !== "un" && base !== "une") || base in DIZAINES || base === "cent" || base === "cents" || ((base === "mille" || base === "million" || base === "millions") && !apresChiffre);
    if (/^[a-z-]+$/.test(base) && debutNb) {
      // on prend la suite de mots-nombres
      let j = i, total = 0, courant = 0, vu = false, derniere = i;
      const suivant = [];
      while (j < mots.length) {
        const t = mots[j];
        if (/^\s+$/.test(t)) { j++; continue; }
        const w = unacc(t.replace(/[,.;:!?]+$/, "")).split("-");
        let ok = true;
        const memo = { total, courant };
        for (const p of w) {
          if (p === "et" && vu) continue;
          if (p in UNITES) courant += UNITES[p];
          else if (p in DIZAINES) courant += DIZAINES[p];
          else if (p === "cent" || p === "cents") courant = (courant || 1) * 100;
          else if (p === "mille") { total += (courant || 1) * 1000; courant = 0; }
          else if (p === "million" || p === "millions") { total += (courant || 1) * 1000000; courant = 0; }
          else if (p === "" ) continue;
          else { ok = false; break; }
        }
        if (!ok) { total = memo.total; courant = memo.courant; break; }
        vu = true; derniere = j; j++;
        if (/[,.;:!?]$/.test(t)) break;
      }
      // « quatre-vingt(s) » : 4 × 20
      sortie.push(String(total + courant));
      i = derniere + 1;
      continue;
    }
    sortie.push(m); i++;
  }
  return sortie.join("");
}

/* ---- Détection des montants ---- */
const RE_MONTANT = /(\d{1,3}(?:[ .\u00a0\u202f]\d{3})+|\d+(?:[.,]\d+)?)(?:\s*(mille|thousand|k|millions?|m\b))?(?:\s*(?:fcfa|francs?|cfa|f\b))?/g;
function trouverMontants(t) {
  const res = [];
  let m;
  RE_MONTANT.lastIndex = 0;
  while ((m = RE_MONTANT.exec(t))) {
    const brut = m[1], suite = t.slice(m.index + m[0].length, m.index + m[0].length + 3);
    if (/^\s*(h\b|%|heure|min|jour|mois|an\b|hours?\b|hrs?\b|minutes?\b|days?\b|months?\b|years?\b|am\b|pm\b)/.test(t.slice(m.index + brut.length, m.index + brut.length + 8))) continue;   // heures, pourcentages, durées
    let nb = brut.includes(",") && !/^\d{1,3}(,\d{3})+$/.test(brut) ? parseFloat(brut.replace(",", ".")) : Number(brut.replace(/[ .,\u00a0\u202f]/g, ""));
    if (/^\d{1,3}(\.\d{3})+$/.test(brut)) nb = Number(brut.replace(/\./g, ""));
    const u = m[2];
    if (u === "mille" || u === "thousand" || u === "k") nb *= 1000; else if (u && u.startsWith("m")) nb *= 1000000;
    if (!isFinite(nb) || nb <= 0) continue;
    res.push({ debut: m.index, fin: m.index + m[0].length, montant: Math.round(nb) });
  }
  return res;
}

/* ---- Mots-clés ---- */
const REV = /\b(recu|recus|recue|entre|entree|entres|entrees|rentre|rentres|gagne|gagnee|encaisse|touche|perçu|percu|vendu|vente|ventes|salaire|paye de|payee? par|virement recu|don recu|cadeau|bonus|prime|benefice|rembourse par|remboursement recu)\b/;
const DEP = /\b(depense|depensee?s?|achete|achetee?s?|paye|payee?s?|donne|offert|verse|sorti|sortie|sortis|sorties|retire|prete|rembourse|regle|dep)\b/;
const CATS_DEP = [
  ["Dîme", /\b(dime|dimes)\b/],
  ["Cérémonies et événements", /\b(ceremonie|ceremonies|deuil|enterrement|funerailles|obseques|mariage|dot|bapteme|anniversaire)\b/],
  ["Impôts, frais et cotisations", /^(?!.*tontine).*\b(impot|impots|taxe|taxes|cotisation|cotisations|contribution|amende|timbre|passeport|carte d identite|casier judiciaire|acte de naissance|frais (de )?(retrait|envoi|transfert|mobile money|momo|bancaires?|dossier))\b/],
  ["Offrandes / Missions", /\b(offrande|offrandes|mission|missions|eglise|culte|semence|action de grace)\b/],
  ["Famille et proches", /\b(aide|aider|soutien) (a |de |pour )?(mon|ma|mes) (frere|freres|soeur|soeurs|neveu|niece|cousin|cousine|oncle|tante)\b/],
  ["Aide aux pauvres / Générosité", /\b(pauvre|pauvres|aumone|necessiteux|orphelin|veuve|aide a|aider|generosite|bienfaisance)\b/],
  ["Épargne", /\b(epargne|epargnes|epargner|economie|economies|economise|economiser|tontine|cagnotte|cotise|cotiser|mis de cote|mise de cote|met de cote|mets de cote|mettre de cote|mis a cote|mise a cote|mets a cote|mettre a cote|coffre|banque)\b/],
  ["Habits, hygiène et beauté", /\b(vetement|vetements|habit|habits|chaussure|chaussures|sandales|pagne|pagnes|tissu|couture|couturier|couturiere|tailleur|savon|savons|pommade|dentifrice|brosse a dents|serviettes? hygieniques?|couches|deodorant|parfum|maquillage|beaute|coiffure|coiffeur|coiffeuse|tresse|tresses|coupe de cheveux|meches|perruque|huile de corps|lait de (corps|toilette))\b/],
  ["Communication", /\b(communication|communications|unite|unites|appel|appels|internet|data|forfait|forfaits|recharge|recharges|credit telephone|credit telephonique|credit d appel|credit de communication|mtn|moov|celtiis|wifi|telephone|airtime|megas?)\b/],
  ["Logement", /\b(loyer|logement|electricite|courant|sbee|soneb|eau|gaz|canal|reparation maison|maison)\b/],
  ["Nourriture", /\b(nourriture|manger|marche|riz|pain|repas|restaurant|provision|provisions|poisson|viande|legume|legumes|haricot|igname|ignames|huile|tomate|ingredients?|courses|cuisine|nourrir|eau minerale|boisson)\b/],
  ["Transport", /\b(transport|taxi|zem|zemidjan|moto|essence|carburant|bus|billet|deplacement|trajet|voiture|gasoil|parking)\b/],
  ["Santé", /\b(sante|medicament|medicaments|pharmacie|hopital|consultation|docteur|medecin|soins|clinique|analyse|ordonnance)\b/],
  ["Éducation des enfants", /\b(ecole|scolarite|frais scolaires|cahier|cahiers|uniforme|enfant|enfants|fournitures|college|lycee|universite|inscription)\b/],
  ["Formation et livres", /\b(formation|formations|seminaire|livre|livres|mes cours)\b/],
  ["Soins aux parents", /\b(parents|maman|papa|mere|pere|grand-mere|grand-pere|ma mere|mon pere)\b/],
  ["Famille et proches", /\b(frere|freres|soeur|soeurs|neveu|niece|cousin|cousine|oncle|tante|cadeau pour)\b/],
  ["Loisirs / Personnel", /\b(loisir|loisirs|sortie|cinema|fete|boisson|bar)\b/],
];
const CATS_REV = [
  ["Salaire", /\b(salaire|paie|paye|mensuel|traitement)\b/],
  ["Commerce", /\b(vente|ventes|vendu|commerce|client|clients|benefice|boutique|marchandise|activite|travail|prestation|service rendu)\b/],
  ["Don reçu", /\b(don|dons|cadeau|offert par|aide de|soutien)\b/],
];
const MOYENS = [
  ["Mobile Money", /\b(mobile money|momo|mtn|moov|celtiis|flooz|wave|orange money)\b/],
  ["Espèces", /\b(especes|cash|liquide|en main)\b/],
  ["Virement", /\b(virement|banque|compte bancaire|western|moneygram)\b/],
  ["Carte", /\b(carte|visa|mastercard)\b/],
];
const pad = (n) => String(n).padStart(2, "0");
const fmtDate = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
function dateDe(t, aujourdhui) {
  const d = new Date(aujourdhui.getTime());
  if (/\bavant-?hier\b/.test(t)) d.setDate(d.getDate() - 2);
  else if (/\bhier\b/.test(t)) d.setDate(d.getDate() - 1);
  return fmtDate(d);
}


/* ---- Dettes et prêts : « j'ai emprunté 50 000 chez Jean », « j'ai donné 10 000 à Jean pour sa dette »,
        « j'ai prêté 20 000 à Awa », « Awa m'a remboursé 5 000 » ---- */
const STOP_NOM = new Set(["pour", "de", "du", "des", "la", "le", "les", "sur", "hier", "avant-hier", "aujourd'hui", "aujourdhui", "et", "puis", "qui", "car", "comme", "en", "par", "avec", "ce", "cette", "ma", "mon", "sa", "son", "ses", "mes", "a", "au", "aux", "dans", "dette", "rembourse", "remboursement", "partie", "solde", "somme", "fcfa", "francs", "franc", "cfa", "mobile", "money", "momo", "cash", "especes", "ce", "matin", "soir", "midi", "semaine", "parce", "afin", "ensuite", "mais", "ou", "il", "elle", "m'a", "ma"]);
function nomApres(texte) {
  const mots = String(texte || "").trim().split(/\s+/), out = [];
  for (const w of mots) {
    const x = w.replace(/[,.;:!?]+$/, "");
    if (!x || STOP_NOM.has(x) || /\d/.test(x)) break;
    out.push(x);
    if (out.length === 2 || /[,.;:!?]$/.test(w)) break;
  }
  return out.join(" ");
}
const NOM_RE = "((?:[a-z][a-z'-]*)(?:\\s+[a-z][a-z'-]*)?)";
function detecterDette(...textes) {
  for (const t of textes) {
    if (!t) continue;
    let m;
    // Awa m'a remboursé / remboursement reçu de Awa / remboursé par Awa  → remboursement reçu
    if ((m = t.match(new RegExp("\\b" + NOM_RE + "\\s+m'?a\\s+rembourse")))) { const n = nomApres(m[1].replace(/^(j'ai|jai|et|puis|ensuite)\s+/, "")); if (n) return { action: "recu", nom: n }; }
    if ((m = t.match(new RegExp("\\brembourse\\s+par\\s+" + NOM_RE))) || (m = t.match(new RegExp("\\bremboursement\\b.*?\\b(?:de|par)\\s+" + NOM_RE)))) { if (/\b(recu|recus|recue|m'a|par)\b/.test(t)) { const n = nomApres(m[1]); if (n) return { action: "recu", nom: n }; } }
    // emprunt : j'ai emprunté … chez Jean / Jean m'a prêté
    if ((m = t.match(new RegExp("\\bemprunte\\b.*?\\b(?:chez|aupres de|a|de)\\s+" + NOM_RE)))) { const n = nomApres(m[1]); if (n) return { action: "emprunt", nom: n }; }
    if ((m = t.match(new RegExp("\\b" + NOM_RE + "\\s+m'?a\\s+(?:prete|avance)")))) { const n = nomApres(m[1].replace(/^(j'ai|jai|et|puis|ensuite)\s+/, "")); if (n) return { action: "emprunt", nom: n }; }
    // prêt accordé : j'ai prêté … à Awa
    if ((m = t.match(new RegExp("\\bprete\\b.*?\\b(?:a|aupres de)\\s+" + NOM_RE)))) { const n = nomApres(m[1]); if (n) return { action: "pret", nom: n }; }
    // remboursement de ma dette : j'ai remboursé Jean / remboursé … à Jean / donné … à Jean pour sa dette
    if ((m = t.match(new RegExp("\\brembourse\\s+(?!de\\b|a\\b|une?\\b|la\\b|le\\b|les\\b|ma\\b|mon\\b|sa\\b)" + NOM_RE)))) { const n = nomApres(m[1]); if (n && !/\d/.test(n)) return { action: "remboursement", nom: n }; }
    if ((m = t.match(new RegExp("\\brembours\\w*\\b.*?\\ba\\s+" + NOM_RE)))) { const n = nomApres(m[1]); if (n) return { action: "remboursement", nom: n }; }
    if (/\b(dette|rembours\w*)\b/.test(t) && (m = t.match(new RegExp("\\b(?:donne|paye|verse|envoye|remis|rendu)\\b.*?\\ba\\s+" + NOM_RE)))) { const n = nomApres(m[1]); if (n) return { action: "remboursement", nom: n }; }
    if ((m = t.match(new RegExp("\\b(?:dette|rembours\\w*)\\b.*?\\b(?:de|a|chez)\\s+" + NOM_RE))) && /\b(donne|paye|verse|rendu)\b/.test(t)) { const n = nomApres(m[1]); if (n) return { action: "remboursement", nom: n }; }
  }
  return null;
}
const DETTE_TYPES = {
  emprunt: { type: "revenu", categorie: "Emprunt reçu" },
  recu: { type: "revenu", categorie: "Remboursement reçu" },
  pret: { type: "depense", categorie: "Prêt accordé" },
  remboursement: { type: "depense", categorie: "Remboursement de dette" },
};
export { DETTE_TYPES };

/* ============================================================
   ANGLAIS : mêmes règles que le français, pour qui dicte en anglais
   (« I spent 2,000 on transport and received 30,000 from my salary »,
    « I borrowed 50,000 from John », « Awa paid me back 5,000 »)
   ============================================================ */
const EN_UNITS = { zero: 0, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17, eighteen: 18, nineteen: 19 };
const EN_TENS = { twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90 };
const EN_SCALE = new Set(["hundred", "thousand", "million"]);
const enNum = (w) => w in EN_UNITS || w in EN_TENS || EN_SCALE.has(w);
const enClean = (s) => s.toLowerCase().replace(/[,.;:!?]+$/, "");
function motsEnChiffresEN(texte) {   // « two thousand five hundred » → 2500 ; « a hundred and fifty » → 150
  const mots = texte.split(/(\s+)/), sortie = [];
  let i = 0;
  while (i < mots.length) {
    const tok = mots[i];
    if (!tok || /^\s+$/.test(tok)) { sortie.push(tok); i++; continue; }
    const suivant = () => { let k = i + 1; while (k < mots.length && /^\s*$/.test(mots[k])) k++; return k < mots.length ? enClean(mots[k]) : ""; };
    const premier = enClean(tok);
    const aEnTete = premier === "a" && EN_SCALE.has(suivant());   // « a hundred »
    if (aEnTete) { i++; while (i < mots.length && /^\s*$/.test(mots[i])) i++; }
    const debut = aEnTete ? mots[i] : tok;
    const p0 = enClean(debut).split("-");
    if (!p0.every(enNum)) { sortie.push(tok); i++; continue; }
    // on prend la suite de mots-nombres
    let j = i, total = 0, courant = aEnTete ? 0 : 0, nb = 0, derniere = i, ponct = "";
    while (j < mots.length) {
      const t = mots[j];
      if (/^\s+$/.test(t)) { j++; continue; }
      const w = enClean(t).split("-");
      if (w.length === 1 && w[0] === "and" && nb > 0) { j++; continue; }
      if (!w.every(enNum)) break;
      for (const p of w) {
        nb++;
        if (p in EN_UNITS) courant += EN_UNITS[p];
        else if (p in EN_TENS) courant += EN_TENS[p];
        else if (p === "hundred") courant = (courant || 1) * 100;
        else if (p === "thousand") { total += (courant || 1) * 1000; courant = 0; }
        else if (p === "million") { total += (courant || 1) * 1000000; courant = 0; }
      }
      derniere = j; j++;
      if (/[,.;:!?]$/.test(t)) { ponct = t.slice(-1); break; }
    }
    if (nb === 1 && enClean(debut) === "one" && !EN_SCALE.has(suivant())) { sortie.push(tok); i++; continue; }   // « one of my friends »
    sortie.push(String(total + courant) + ponct);
    i = derniere + 1;
  }
  return sortie.join("");
}
const EN = {
  nombres: motsEnChiffresEN,
  REV: /\b(received|receive|got|earned|earnt|collected|sold|sale|sales|salary|wage|wages|income|came in|come in|coming in|bonus|profit|paid me|gave me|sent me|was paid|got paid|been paid|refunded me|deposited|deposit)\b/,
  STRONG_REV: /\b(received|got|earned|earnt|collected|came in|come in|coming in|paid me|gave me|sent me|refunded me|was paid)\b/,
  DEP: /\b(spent|spend|paid|pay|bought|buy|gave|give|donated|donate|sent|transferred|withdrew|withdrawn|invested|lent|loaned|repaid|settled|cost|paying|bought)\b/,
  CATS_DEP: [
    ["Dîme", /\b(tithe|tithes|tithing)\b/],
    ["Offrandes / Missions", /\b(offering|offerings|mission|missions|church|seed|thanksgiving)\b/],
    ["Cérémonies et événements", /\b(ceremony|funeral|burial|wedding|dowry|baptism|birthday)\b/],
    ["Impôts, frais et cotisations", /^(?!.*tontine).*\b(tax|taxes|dues|contribution|fine|stamp|passport|id card|birth certificate|(withdrawal|transfer|bank|momo) fees?)\b/],
    ["Famille et proches", /\b(help|helping|support) (for )?my (brother|sister|nephew|niece|cousin|uncle|aunt)\b/],
    ["Aide aux pauvres / Générosité", /\b(poor|alms|charity|needy|orphan|orphans|widow|widows|generosity|helping|help for)\b/],
    ["Épargne", /\b(saving|savings|saved|save|tontine|set aside|put aside|put away|setting aside|putting aside|piggy bank|bank)\b/],
    ["Habits, hygiène et beauté", /\b(clothes|clothing|shoes|sandals|fabric|tailor|soap|lotion|toothpaste|toothbrush|sanitary pads|diapers|deodorant|perfume|makeup|beauty|haircut|hairdresser|braids|wig)\b/],
    ["Communication", /\b(communication|airtime|data|mobile data|phone credit|phone bill|call|calls|calling|internet|wifi|top up|topup|top-up|recharge|sim|mtn|moov|celtiis)\b/],
    ["Logement", /\b(rent|housing|electricity|power bill|water bill|cable|house repair|repairs at home|home|house|utilities)\b/],
    ["Nourriture", /\b(food|groceries|grocery|market|rice|bread|meal|meals|restaurant|fish|meat|vegetables|beans|yam|yams|oil|tomato|tomatoes|ingredients|cooking|drink|drinks|water|snack|snacks)\b/],
    ["Transport", /\b(transport|taxi|motorbike|moto|zemidjan|zem|fuel|petrol|gasoline|diesel|bus|ticket|fare|trip|car|parking|travel)\b/],
    ["Santé", /\b(health|medicine|medicines|medication|pharmacy|hospital|consultation|doctor|clinic|test|tests|prescription|medical|drugs)\b/],
    ["Éducation des enfants", /\b(school|tuition|school fees|notebook|notebooks|uniform|child|children|kids|supplies|college|university|registration)\b/],
    ["Formation et livres", /\b(training|course|courses|seminar|book|books)\b/],
    ["Soins aux parents", /\b(parents|mother|father|mom|mum|dad|grandmother|grandfather)\b/],
    ["Famille et proches", /\b(brother|sister|nephew|niece|cousin|uncle|aunt|gift for)\b/],
    ["Loisirs / Personnel", /\b(leisure|fun|cinema|movie|movies|party|outing|entertainment|bar)\b/],
  ],
  CATS_REV: [
    ["Salaire", /\b(salary|wage|wages|paycheck|pay check|monthly pay|payroll)\b/],
    ["Commerce", /\b(sale|sales|sold|business|customer|customers|profit|shop|goods|trade|client|clients|service rendered)\b/],
    ["Don reçu", /\b(gift|donation|donations|gave me|support from|help from)\b/],
  ],
  MOYENS: [
    ["Mobile Money", /\b(mobile money|momo|mtn|moov|celtiis|flooz|wave|orange money)\b/],
    ["Cash", /\b(cash|in hand|in cash)\b/],
    ["Transfer", /\b(transfer|bank transfer|wire|western union|moneygram|bank)\b/],
    ["Card", /\b(card|visa|mastercard)\b/],
  ],
  coupure: /(,|\band then\b|\bthen\b|\bafterwards\b|\bi'?ve\b|\bi\b|\band\b)/g,
  dateDe(t, aujourdhui) {
    const dd = new Date(aujourdhui.getTime());
    if (/\bthe day before yesterday\b/.test(t)) dd.setDate(dd.getDate() - 2);
    else if (/\byesterday\b/.test(t)) dd.setDate(dd.getDate() - 1);
    return fmtDate(dd);
  },
  vide: new Set(["i", "i'd", "i'll", "ive", "i've", "im", "i'm", "have", "has", "had", "was", "were", "is", "are", "be", "been", "my", "me", "the", "a", "an", "of", "to", "for", "on", "at", "in", "by", "and", "then", "also", "with", "from", "yesterday", "today", "this", "that", "it", "franc", "francs", "fcfa", "cfa", "mobile", "money", "momo", "came", "some", "about", "day", "before", "ago"]),
  detecter: detecterDetteEN,
};
const STOP_EN = new Set(["for", "to", "from", "as", "on", "at", "in", "by", "with", "and", "then", "because", "his", "her", "their", "my", "the", "a", "an", "back", "repayment", "debt", "loan", "part", "balance", "cash", "mobile", "money", "momo", "this", "that", "morning", "evening", "last", "night", "yesterday", "today", "also", "i", "me", "him", "them", "it", "of", "so", "but", "or", "who", "which", "when", "after", "before", "afterwards", "franc", "francs", "fcfa", "cfa", "some", "half", "all", "is", "was", "owed", "owes", "still"]);
function nomApresEN(texte) {
  const mots = String(texte || "").trim().split(/\s+/), out = [];
  for (const w of mots) {
    const x = w.replace(/[,.;:!?]+$/, "").replace(/'s$/, "");
    if (!x || STOP_EN.has(x) || /\d/.test(x)) break;
    out.push(x);
    if (out.length === 2 || /[,.;:!?]$/.test(w)) break;
  }
  return out.join(" ");
}
function nomAvantEN(texte) {   // « yesterday john » → « john »
  const mots = String(texte || "").trim().split(/\s+/);
  while (mots.length && STOP_EN.has(mots[0].replace(/'s$/, ""))) mots.shift();
  return nomApresEN(mots.join(" "));
}
const NOM_EN = "((?:[a-z][a-z'-]*)(?:\\s+[a-z][a-z'-]*)?)";
function detecterDetteEN(...textes) {
  const R = (s) => new RegExp(s);
  for (const t of textes) {
    if (!t) continue;
    let m, n;
    // remboursement reçu : « Awa paid me back », « repayment from Awa »
    if ((m = t.match(R("\\b" + NOM_EN + "\\s+(?:repaid me|paid me back|paid back me|gave me back|returned me|refunded me|reimbursed me)\\b"))) && (n = nomAvantEN(m[1]))) return { action: "recu", nom: n };
    if ((m = t.match(R("\\b(?:repayment|reimbursement|refund)\\b.*?\\bfrom\\s+" + NOM_EN))) && (n = nomApresEN(m[1]))) return { action: "recu", nom: n };
    if ((m = t.match(R("\\bpaid back (?:by|from)\\s+" + NOM_EN))) && (n = nomApresEN(m[1]))) return { action: "recu", nom: n };
    // emprunt : « I borrowed … from John », « John lent me … »
    if ((m = t.match(R("\\bborrowed\\b.*?\\bfrom\\s+" + NOM_EN))) && (n = nomApresEN(m[1]))) return { action: "emprunt", nom: n };
    if ((m = t.match(R("\\b" + NOM_EN + "\\s+(?:lent|loaned|advanced) me\\b"))) && (n = nomAvantEN(m[1]))) return { action: "emprunt", nom: n };
    if ((m = t.match(R("\\bloan\\b.*?\\bfrom\\s+" + NOM_EN))) && (n = nomApresEN(m[1]))) return { action: "emprunt", nom: n };
    // prêt accordé : « I lent … to Awa », « I lent Awa … »
    if ((m = t.match(R("\\b(?:lent|loaned)\\b.*?\\bto\\s+" + NOM_EN))) && (n = nomApresEN(m[1]))) return { action: "pret", nom: n };
    if ((m = t.match(R("\\b(?:lent|loaned)\\s+(?!me\\b|out\\b|money\\b|him\\b|her\\b|them\\b|some\\b|a\\b|an\\b|the\\b|my\\b)" + NOM_EN))) && (n = nomApresEN(m[1]))) return { action: "pret", nom: n };
    // remboursement de ma dette : « I repaid John », « I paid John back », « I gave … to John for his loan »
    if ((m = t.match(R("\\b(?:repaid|reimbursed|paid back|refunded)\\s+(?!me\\b|my\\b|the\\b|a\\b|an\\b|some\\b|part\\b|half\\b|\\d)" + NOM_EN))) && (n = nomApresEN(m[1]))) return { action: "remboursement", nom: n };
    if ((m = t.match(R("\\bpaid\\s+" + NOM_EN + "\\s+back\\b"))) && (n = nomApresEN(m[1]))) return { action: "remboursement", nom: n };
    if ((m = t.match(R("\\b(?:repaid|repayment|paid back|reimbursed)\\b.*?\\bto\\s+" + NOM_EN))) && (n = nomApresEN(m[1]))) return { action: "remboursement", nom: n };
    if (/\b(debt|loan|repay\w*)\b/.test(t) && /\b(gave|paid|sent|handed|transferred|returned)\b/.test(t) && (m = t.match(R("\\bto\\s+" + NOM_EN))) && (n = nomApresEN(m[1]))) return { action: "remboursement", nom: n };
  }
  return null;
}

/* ============================================================
   ÉPARGNE ET PROJETS : « j'ai mis de côté 10 000 pour la rentrée scolaire »  → épargne + le projet avance
                         « j'ai pris 20 000 sur la rentrée scolaire »          → retrait + le projet recule
   Le nom du projet est reconnu même mal dit (« rentrer scolaire », « rentrée scolaires »).
   ============================================================ */
const VIDE_PROJET = new Set(["le", "la", "les", "l", "un", "une", "des", "du", "de", "d", "pour", "mon", "ma", "mes", "au", "aux", "sur", "en", "et", "dans", "vers", "the", "my", "for", "of", "to", "and", "mis", "mets", "cote", "franc", "francs", "fcfa", "cfa", "epargne", "projet", "project", "savings", "aside", "put", "set"]);
const jetonsProjet = (s) => unacc(norm(s)).replace(/[^a-z0-9\s]/g, " ").split(/\s+/).filter((w) => w.length >= 3 && !VIDE_PROJET.has(w) && !/^\d+$/.test(w));
const racineProjet = (w) => w.replace(/(es|s|e|x|r)$/, "").slice(0, 5);
export function trouverProjet(texte, projets) {   // → { mode: "aucun" | "existant" | "choisir", id?, nom?, candidats }
  const tj = new Set(jetonsProjet(texte).map(racineProjet));
  const sc = (projets || []).map((p) => {
    const pj = jetonsProjet(p.nom).map(racineProjet), m = pj.filter((x) => tj.has(x)).length;
    return { id: p.id, nom: p.nom, m, score: pj.length ? m / pj.length : 0 };
  }).filter((x) => x.m >= 1 && x.score >= 0.5).sort((a, b) => b.score - a.score);
  if (!sc.length) return { mode: "aucun", candidats: [] };
  const proches = sc.filter((x) => x.score >= sc[0].score - 0.2);
  if (proches.length === 1) return { mode: "existant", id: proches[0].id, nom: proches[0].nom, candidats: [], score: proches[0].score, m: proches[0].m };
  return { mode: "choisir", candidats: proches.map((x) => x.id) };
}
const GENERIQUE_PROJET = new Set(["epargne", "moi", "plus tard", "tard", "avenir", "l'avenir", "later", "me", "the future", "future"]);
function nomProjetApres(brut, lang) {   // « mis de côté 10 000 francs pour la moto » → « Moto »
  const re = lang === "en" ? /(?:^|\s)(?:for|towards?|into)\s+(.*)$/i : /(?:^|\s)(?:pour|dans|vers)\s+(.*)$/i;
  const m = String(brut || "").match(re); if (!m) return "";
  const art = lang === "en" ? /^(?:(?:the|my|a|an|our)\s+)+/i : /^(?:(?:(?:la|le|les|un|une|mon|ma|mes|des|du|de la|de|ce|cette)\s+)|(?:l'|d')\s*)+/i;
  let x = m[1].replace(art, "").split(/[,.;:!?]|\s(?:et|puis|ensuite|mais|and|then|but)\s|\d/i)[0].trim();
  x = x.split(/\s+/).filter(Boolean).slice(0, 4).join(" ");
  if (x.length < 3 || GENERIQUE_PROJET.has(unacc(x.toLowerCase()))) return "";
  return x.charAt(0).toUpperCase() + x.slice(1);
}
const RETRAIT = {
  fr: /\b(retire|retires|retirer|retrait|retraits|preleve|preleves|prelever|enleve|enlever|pris|prend|prendre|sorti|sortis|sortie)\b/,
  en: /\b(withdrew|withdraw|withdrawn|withdrawal|took|take|taken|pulled|removed)\b/,
};
const DEPOT = {
  fr: /\b(mis de cote|mise de cote|mets de cote|mettre de cote|mis a cote|mets a cote|epargne|epargner|economise|economiser|cotise|cotiser|depose|deposer|verse|verser|ajoute|ajouter|place|placer|reserve|reserver|garde|mis|mets|mettre)\b/,
  en: /\b(put aside|set aside|put away|saved|save|deposited|deposit|added|contributed|put|set)\b/,
};
const MOTS_EPARGNE = {
  fr: /\b(epargne|epargnes|projet|projets|cagnotte|de cote|tontine)\b/,
  en: /\b(savings|saving|project|projects|fund|piggy bank|tontine)\b/,
};
function detecterEpargne(lang, seg, contexte, nbDansPhrase, brut, cat, projets) {
  const lg = lang === "en" ? "en" : "fr";
  let proj = trouverProjet(seg, projets);
  if (proj.mode === "aucun" && nbDansPhrase === 1) proj = trouverProjet(contexte, projets);
  const surProjet = proj.mode !== "aucun";
  // retrait : « j'ai pris 20 000 sur la rentrée scolaire »
  if (RETRAIT[lg].test(seg) && (MOTS_EPARGNE[lg].test(seg) || surProjet)) return { sens: "retrait", ...proj };
  // dépôt : la catégorie est Épargne, ou un verbe de mise de côté + un projet connu
  if (cat === "Épargne" || (DEPOT[lg].test(seg) && surProjet)) {
    if (surProjet) return { sens: "depot", ...proj };
    const nom = nomProjetApres(brut, lg);
    return nom ? { sens: "depot", mode: "nouveau", nom, cible: 0, candidats: [] } : { sens: "depot", mode: "aucun", candidats: [] };
  }
  return null;
}
export const CAT_RETRAIT = "Retrait d'épargne";

/* ============================================================
   MIS DE CÔTÉ / CHARGES FIXES
   « j'ai mis de côté 5 000 »            → la dictée demande POUR QUOI (épargne, projet, ou charge fixe), jamais de devinette obligée
   « j'ai payé le loyer 20 000 »         → vraie dépense, rattachée à la charge fixe « Loyer »
   Mis de côté pour une charge fixe = une intention : aucun mouvement, le solde ne change pas.
   ============================================================ */
const DE_COTE = {
  fr: /\b(de cote|a cote|reserve|reserver|reservee|reserves)\b/,
  en: /\b(set aside|put aside|put away|setting aside|putting aside|reserved)\b/,
};
const PAYE = {
  fr: /\b(paye|payee|payes|payer|regle|reglee|regler|acquitte|acquittee|verse|donne)\b/,
  en: /\b(paid|pay|settled)\b/,
};
function detecterMisDeCote(lang, seg, contexte, nb, brut, projets, postes) {
  const lg = lang === "en" ? "en" : "fr";
  const cherche = (liste) => { let r = trouverProjet(seg, liste || []); if (r.mode === "aucun" && nb === 1) r = trouverProjet(contexte, liste || []); return r; };
  const pm = cherche(postes), pj = cherche(projets);
  const aP = pm.mode === "existant", aJ = pj.mode === "existant";
  let choix = null;   // "poste" | "projet" | "ambigu"
  if (aP && aJ) choix = pm.m !== pj.m ? (pm.m > pj.m ? "poste" : "projet") : pm.score !== pj.score ? (pm.score > pj.score ? "poste" : "projet") : "ambigu";
  else if (aP) choix = "poste"; else if (aJ) choix = "projet";
  else if (pm.mode === "choisir" || pj.mode === "choisir") choix = "ambigu";
  const deCote = DE_COTE[lg].test(seg), paye = PAYE[lg].test(seg);
  if (paye && !deCote && choix === "poste") {
    const p = (postes || []).find((x) => x.id === pm.id);
    return { kind: "paye", id: pm.id, nom: pm.nom, categorie: p && p.categorie };
  }
  if (!(deCote || (choix === "poste" && DEPOT[lg].test(seg) && !paye))) return null;
  let dest = { mode: "choisir", candidats: [] };
  if (choix === "poste") dest = { mode: "poste", id: pm.id, nom: pm.nom };
  else if (choix === "projet") dest = { mode: "projet", id: pj.id, nom: pj.nom };
  else if (!choix) dest.nomSuggere = nomProjetApres(brut, lg);
  return { kind: "misdecote", dest };
}

/* ---- Analyse ---- */
const FR = {
  nombres: motsEnChiffres, REV, DEP, CATS_DEP, CATS_REV, MOYENS, dateDe, detecter: detecterDette,
  STRONG_REV: /\b(recu|entre|entree|entres|rentre|encaisse|gagne|touche)\b/,
  coupure: /(,|\bet puis\b|\bpuis\b|\bensuite\b|\bj'ai\b|\bj ai\b|\bjai\b|\bet\b)/g,
  vide: new Set(["j'ai", "jai", "ai", "je", "sont", "est", "ete", "de", "des", "du", "la", "le", "les", "un", "une", "pour", "et", "puis", "ensuite", "aussi", "franc", "francs", "fcfa", "cfa", "hier", "aujourd'hui", "aujourdhui", "avant-hier", "avanthier", "par", "en", "a", "mon", "ma", "mes", "l'", "d'", "sur", "avec", "au", "aux", "dans", "ce", "cette", "mobile", "money"]),
};
export function analyser(texteBrut, { aujourdhui = new Date(), lang = "fr", projets = [], postes = [] } = {}) {
  const L = lang === "en" ? EN : FR;
  const u = L.nombres(norm(texteBrut).replace(/\s+/g, " ").trim());   // minuscules, accents gardés (pour la note)
  const t = unacc(u);                                                         // même texte sans accents (pour les mots-clés)
  const montants = trouverMontants(t);
  if (!montants.length) return [];
  // Phrases : on coupe aux points, points-virgules, retours à la ligne
  const bornesPhrase = [];
  const re = /[.;!?\n]+/g; let m;
  while ((m = re.exec(t))) bornesPhrase.push(m.index);
  const finPhrase = (pos) => { const b = bornesPhrase.find((x) => x >= pos); return b === undefined ? t.length : b; };
  const debutPhrase = (pos) => { let d = 0; bornesPhrase.forEach((x) => { if (x < pos) d = x + 1; }); return d; };
  const segments = [];
  const traites = new Set();
  montants.forEach((mt, idx) => {
    if (traites.has(idx)) return;
    const ds = debutPhrase(mt.debut), fs = finPhrase(mt.fin);
    const dans = montants.map((x, k) => ({ ...x, k })).filter((x) => x.debut >= ds && x.fin <= fs);
    dans.forEach((x) => traites.add(x.k));
    // dans une même phrase : on coupe entre deux montants à la dernière coupure (« et », « puis », virgule)
    const coupures = [ds];
    for (let a = 0; a < dans.length - 1; a++) {
      const zone = t.slice(dans[a].fin, dans[a + 1].debut);
      const mm = [...zone.matchAll(L.coupure)];
      coupures.push(mm.length ? dans[a].fin + mm[mm.length - 1].index : dans[a].fin);
    }
    coupures.push(fs);
    dans.forEach((x, a) => segments.push({ texte: t.slice(coupures[a], coupures[a + 1]), brut: u.slice(coupures[a], coupures[a + 1]), montant: x.montant, phrase: t.slice(ds, fs), nbDansPhrase: dans.length }));
  });

  let sens = null;   // « j'ai dépensé 2000 … et 5000 … » : le deuxième montant garde le sens du premier
  const sorties = segments.map((sg) => {
    const seg = sg.texte, contexte = sg.phrase;
    const aRev = L.REV.test(seg), aDep = L.DEP.test(seg);
    let type = null, doute = false;
    if (aRev && !aDep) type = "revenu"; else if (aDep && !aRev) type = "depense";
    else if (aRev && aDep) type = L.STRONG_REV.test(seg) ? "revenu" : "depense";
    if (!type) { // on regarde la phrase entière
      const pr = L.REV.test(contexte), pd = L.DEP.test(contexte);
      if (pr && !pd) type = "revenu"; else if (pd && !pr) type = "depense";
    }
    if (!type) { // la catégorie peut décider
      if (L.CATS_DEP.some(([, r]) => r.test(seg))) type = "depense";
      else if (L.CATS_REV.some(([, r]) => r.test(seg))) type = "revenu";
    }
    if (!type && sens) { type = sens; doute = true; }
    if (!type) { type = "depense"; doute = true; }
    sens = type;
    const liste = type === "revenu" ? L.CATS_REV : L.CATS_DEP;
    let cat = (liste.find(([, r]) => r.test(seg)) || [])[0];
    if (!cat) cat = (liste.find(([, r]) => r.test(contexte)) || [])[0];
    if (!cat) { cat = type === "revenu" ? "Autre revenu" : "Autre dépense"; doute = true; }
    const moyen = (L.MOYENS.find(([, r]) => r.test(seg)) || (sg.nbDansPhrase === 1 ? L.MOYENS.find(([, r]) => r.test(contexte)) : null) || [])[0] || "";
    // note : quelques mots du morceau de phrase, nettoyés (accents conservés)
    const vide = L.vide;
    const mots = sg.brut.replace(RE_MONTANT, " ").replace(/[,.;:!?]/g, " ").split(/\s+/).filter((w) => w && !vide.has(unacc(w)) && !/^\d+h?$/.test(w) && !L.MOYENS.some(([, r]) => r.test(unacc(w))));
    let note = mots.slice(0, 6).join(" ").replace(/\b(d'|l'|j')/g, "");
    note = note.charAt(0).toUpperCase() + note.slice(1);
    // dettes et prêts : le sens, la catégorie et la personne viennent de la phrase
    const dette = L.detecter(seg, sg.nbDansPhrase === 1 ? contexte : "");
    if (dette) {
      const dt = DETTE_TYPES[dette.action];
      type = dt.type; cat = dt.categorie; doute = false; sens = type;
      const nomLisible = dette.nom.replace(/(^|[\s-])([a-z])/g, (mm, p, c) => p + c.toUpperCase());
      note = ({ emprunt: "Emprunt chez ", recu: "Remboursement reçu de ", pret: "Prêt à ", remboursement: "Remboursement à " })[dette.action] + nomLisible;
      return { type, montant: sg.montant, categorie: cat, date: L.dateDe(contexte + " " + seg, aujourdhui), note: [note, moyen && `(${moyen})`].filter(Boolean).join(" "), doute, dette: { action: dette.action, nom: nomLisible } };
    }
    // « mis de côté » : on demande pour quoi ; « payé le loyer » : dépense rattachée à la charge fixe
    const md = RETRAIT[lang === "en" ? "en" : "fr"].test(seg) ? null : detecterMisDeCote(lang, seg, contexte, sg.nbDansPhrase, sg.brut, projets, postes);
    if (md && md.kind === "paye") {
      return { type: "depense", montant: sg.montant, categorie: md.categorie || cat, date: L.dateDe(contexte + " " + seg, aujourdhui), note: [md.nom, moyen && `(${moyen})`].filter(Boolean).join(" "), doute: false, poste: { id: md.id, nom: md.nom } };
    }
    if (md && md.kind === "misdecote") {
      return { type: "misdecote", montant: sg.montant, categorie: "Mis de côté", date: L.dateDe(contexte + " " + seg, aujourdhui), note: "", doute: false, dest: md.dest };
    }
    // épargne et projets : le dépôt fait avancer la barre d'un projet, le retrait la fait reculer
    const ep = detecterEpargne(lang, seg, contexte, sg.nbDansPhrase, sg.brut, cat, projets);
    if (ep) {
      const retrait = ep.sens === "retrait";
      type = retrait ? "revenu" : "depense"; cat = retrait ? CAT_RETRAIT : "Épargne"; doute = false; sens = type;
      const nomP = ep.mode === "existant" ? ep.nom : ep.mode === "nouveau" ? ep.nom : "";
      if (nomP) note = (retrait ? (lang === "en" ? "Withdrawal · " : "Retrait · ") : (lang === "en" ? "Savings · " : "Épargne · ")) + nomP;
      else if (retrait) note = lang === "en" ? "Savings withdrawal" : "Retrait d'épargne";
      return { type, montant: sg.montant, categorie: cat, date: L.dateDe(contexte + " " + seg, aujourdhui), note: [note, moyen && `(${moyen})`].filter(Boolean).join(" "), doute, projet: ep };
    }
    return { type, montant: sg.montant, categorie: cat, date: L.dateDe(contexte + " " + seg, aujourdhui), note: [note, moyen && `(${moyen})`].filter(Boolean).join(" "), doute };
  });
  return sorties;
}
