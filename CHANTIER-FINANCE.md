# CHANTIER FINANCE — ABBA Life (document de suivi et de reprise)

> **À lire en premier par tout Claude qui reprend ce travail** (compte de Jean, de son épouse, ou autre).
> Ce document contient tout : le but, les règles, l'architecture du code, ce qui est fait, ce qui reste, les détails de chaque étape.
> **Mets à jour la section 9 (Journal de bord) après chaque étape**, et coche les cases de la section 6. Sans cela, le suivant perd le fil.

Dernière mise à jour : 18 décembre 2026 (étapes A à I faites ; reste J).

---

## 1. Le but

Faire de l'onglet **Finance** d'ABBA Life un outil qui aide vraiment une personne à **sortir d'embarras financier, arriver à la liberté financière et maîtriser ses finances** (public : Bâtisseurs, Bénin, FCFA, revenus souvent irréguliers : commerce, activités variables).

Ce qui existe déjà : budget du mois, budget de la semaine avec voyant, charges fixes, dîme/épargne/générosité, projets d'épargne, dettes et prêts, dictée, bilan mensuel.
Ce qu'on ajoute (voir section 6) : argent réellement disponible, plan de sortie de dettes, valeur nette dans le temps, coussin de sécurité, parcours en étapes, tendances budget/réel, saisie rapide, prudence pour revenus irréguliers.

## 2. RÈGLE D'ORGANISATION (exigence de l'utilisateur, à respecter pour TOUT ajout)

L'onglet Finance a été en désordre (« pêle-mêle ») puis a été rangé en accordéons. **On ne doit pas le déranger à nouveau.** Chaque ajout se place là où il doit être :

1. **Un accordéon = un sujet.** Chaque accordéon a un titre court et une ligne-résumé (`acc-hint`) qui dit l'essentiel sans l'ouvrir.
2. **Ce qui appartient à un sujet existant entre dans cet accordéon**, en haut ou en bas selon l'importance, sous un petit titre (`eyebrow`). Exemple : le plan de sortie de dettes va **dans « Dettes et prêts »**, pas ailleurs.
3. **Un sujet nouveau qui n'a pas de place = un nouvel accordéon**, jamais un bloc isolé posé au niveau de l'onglet.
4. **Ordre des accordéons = fréquence d'usage** : ce qu'on regarde tous les jours en haut, ce qu'on règle rarement en bas.
5. **Rien de long dans « Vue d'ensemble »** : elle doit rester lisible d'un coup d'œil (semaine, mois, répartition, charges). Les détails vont dans l'accordéon du sujet.
6. **Même style partout** : `details.card.acc.fin-sec`, `summary > .acc-title + .acc-hint`, contenu dans `.acc-body`. Lignes de chiffres : `.ledger-row`. Petits titres : `.eyebrow`. Textes d'aide : `.settings-hint`. Boutons de lien : `.link-btn`. Ne pas inventer de nouveaux styles si un existant convient.
7. **Pas de doublon** : un même chiffre ne s'affiche qu'à un endroit principal ; ailleurs on met un lien ou un résumé.
8. **Mobile d'abord** (téléphone Android, Chrome) : tout doit tenir sans défilement horizontal ; textes courts ; zones de toucher larges.
9. **Langue** : français d'abord, anglais via `t("fr", "en")` comme dans le reste du code.

### Structure cible de l'onglet Finance (ordre des accordéons)

| # | Accordéon | Id | Contenu | Statut |
|---|-----------|----|---------|--------|
| 1 | **Vue d'ensemble** (ouvert par défaut) | `finSecVue` | Ma semaine · Le mois · Répartition du mois · Mes charges du mois | existe |
| 2 | **Ma situation** | `finSecSituation` | Mon argent disponible (`#budSituationWrap`, **fait**) · Ma valeur nette + courbe (`#budValeurWrap`, **fait**, étape C) · Où j'en suis (étape E : `#budParcoursWrap`) | créé (étape A faite ; C et E à venir) |
| 3 | **Budget** | `finSecBudget` | Budget du mois · (plus tard) Tendances budget/réel sur 6 mois | existe (+ étape F) |
| 4 | **Mouvements** | `finSecMouv` | Liste du mois | existe |
| 5 | **Dettes et prêts** | `finSecDettes` | **Mon plan de sortie de dettes (en haut, `#planDettes`, fait)** · Je dois · On me doit · Ajouter | existe (étape B faite) |
| 6 | **Mes projets d'épargne** | `finSecProjets` | **Coussin de sécurité (en haut, fait)** · autres projets | existe (étape D faite) |
| 7 | **Réglages** | `finSecReglages` | Réglages du budget · Ma répartition biblique · Mes charges fixes · (plus tard) Mes dépenses fréquentes | existe (+ étape G) |

Autres endroits touchés : onglet **Aujourd'hui** (accueil, carte `budAccueil`), onglet **Historique** (graphique « Évolution financière »), fenêtre **+ Mouvement** et fenêtre **Dicter**.

## 3. Comment travailler (obligatoire)

### Dépôts GitHub (organisation `batisseursbibliques`)
- **`abba-life`** : **l'application, SEULE source du code.** On travaille ici, jamais ailleurs.
- **`abba-gestion`** : reçoit une **copie automatique** dans `public/abba-life/` (Firebase Hosting, projet `abba-g`). **Ne jamais modifier cette copie à la main** (le garde-fou `scripts/garde-copie.sh` bloque la publication). Les fichiers partagés `public/abba-batisseur/*` (dont `budget-cible.js`, importé par `budget.js` via `/abba-batisseur/budget-cible.js`) vivent dans `abba-gestion`, pas dans `abba-life`.
- **`ABBA-Parcours`** : les règles Firestore (`firestore.rules`) ont leur source unique ici.

### Cycle de chaque modification (préférence de l'utilisateur)
1. Cloner/mettre à jour `abba-life`, travailler sur une branche (ex. `finance-etape-a`).
2. Vérifier la syntaxe (voir section 8) et tester les calculs avec le petit banc d'essai Node (section 8).
3. **Passer le numéro de cache de `sw.js` à la version suivante** (`const CACHE_NAME = "abba-life-vNN"`), sinon le téléphone garde l'ancienne version.
4. **Fusionner dans `main` et pousser.** Le workflow `.github/workflows/publier-domaine.yml` copie tout dans `abba-gestion/public/abba-life`, ce qui déclenche le déploiement. (Les fichiers `*.md` et `.github/**` ne déclenchent pas de publication.)
5. Vérifier que le workflow « Publier sur batisseursbibliques.org » est en `success` (API GitHub : `/repos/batisseursbibliques/abba-life/actions/runs`).
6. **L'utilisateur regarde sur son téléphone.** Si cela ne lui convient pas : on revient en arrière (`git revert <commit>` puis pousser, ne pas réécrire l'historique).
7. Noter l'étape dans le Journal (section 9).

### Le jeton GitHub
- L'utilisateur donne un jeton au début de chaque session. **Ne jamais l'écrire dans un fichier, un commit, la mémoire ou ce document.** Pour pousser sans le stocker : `git -c http.extraHeader="Authorization: Basic $(printf 'x-access-token:%s' "$TOKEN" | base64 -w0)" push origin main`. Lui rappeler de le révoquer en fin de chantier.
- Le domaine de publication indiqué par le workflow est `batisseursbibliques.org` (l'utilisateur dicte parfois un nom proche : à lui confirmer si besoin).

### Style de collaboration
- L'utilisateur **dicte à la voix** (phrases longues, familières). Reformuler pour confirmer si un point est ambigu. Réponses en **français**, claires, sans jargon, **une seule question à la fois** si nécessaire.
- Il valide les propositions avant les gros chantiers ; une fois validées, on construit sans redemander.
- Dire honnêtement ce qui n'a pas pu être testé sur un vrai écran.

## 4. Architecture du code (ce qu'il faut savoir)

### Fichiers
- `index.html` : structure de tous les onglets (Finance = `#panel-finance`).
- `app.js` (~2 500 lignes) : cœur (données, spirituel, agenda, **finance générale, dettes, charges fixes, dictée, historique**).
- `budget.js` (~500 lignes) : **budget** (mois, semaine, voyant, projets d'épargne, « d'abord Dieu »). Reçoit un contexte `X` d'`app.js` via `initBudget(ctx)`.
- `style.css` : styles (classes `bud-*` pour le budget, `acc`, `ledger-row`, `budget-bar-*`, `dette-*`, `poste-*`).
- `sw.js` : service worker, **numéro de cache à incrémenter**.
- `sync.js` / `firebase-config.js` : synchronisation Firestore. `dictee.js` : analyse de la dictée.

### Données (Firestore par utilisateur `users/{uid}/…`)
- **Document budget** (`users/{uid}/priv/budget`, objet `B` dans `budget.js`) :
  - `weekStart` (0=dimanche … 6=samedi, 1 par défaut) ; `invitations` (bool)
  - `mois` : `{ "2026-12": { revenu, lignes: { "Nourriture": 40000, … }, modes: { "Logement": { mode: "date", jour: 22 }, "Nourriture": { mode: "semaine" } }, creeLe } }`
  - `semaines` : `{ "2026-12-14": { plafond, report, lignes: { cat: montant }, v: 2, creeLe } }` — `v: 2` = calculée avec les modes ; **sans `v` = ancien calcul** (migrée une seule fois pour la semaine en cours dans `migrerSemaineCourante`).
  - `bilans` : `{ "2026-12": { bien, derapage, corriger } }` ; `projets` : `[ { id, nom, cible, date, deja } ]`
- **Transactions** : par mois (`MONTHS_CACHE[mk].transactions`, chargées avec `ensureMonthLoaded(s)`). Forme : `{ id, type: "revenu"|"depense", category, date: "AAAA-MM-JJ", note, amount }`. Pas de champ « compte ».
- **Dettes** (`DATA.dettes`, sauvées par `saveDettesData`) : `{ id, nom, sens: "dois"|"du", montantInitial, montantRestant, echeance?, abandon? }` (sans `sens` = « je dois »).
- **Réglages** (`DATA.settings`) : `currency`, `tithe`, `savings`, `generosity`, `living` (%), `postes` (charges fixes : `{ id, nom, type: "fixe"|"pourcentage", valeur, jour, mode: "mois"|"suivant", categorie }`).

### Catégories (`app.js`)
`EXPENSE_CATEGORIES` : Dîme, Offrandes / Missions, Logement, Nourriture, Transport, Santé, Éducation des enfants, Soins aux parents, Aide aux pauvres / Générosité, Épargne, Loisirs / Personnel, Autre dépense, Remboursement de dette, Prêt accordé.
`INCOME_CATEGORIES` : Salaire, Commerce, Don reçu, Autre revenu, Emprunt reçu, Remboursement reçu (+ « Retrait d'épargne » via dictée/mouvement).
`NON_REVENU` = Emprunt reçu, Remboursement reçu, Retrait d'épargne (comptent dans le solde, **jamais** dans la base de la dîme/épargne/générosité).
`LIVING_EXCLUDE` = Dîme, Épargne, générosité, Prêt accordé (≠ « vie courante »).
`DETTE_CAT_ACTION` : lie les catégories de dette aux actions (remboursement / recu / emprunt / pret).

### Fonctions clés
- `budget.js` : `modeDe/jourDe` (modes d'une ligne), `detailSemaine`, `echeancesSemaine`, `ligneEcheance`, `depensesQuot` (quotidien seul), `alertes`, `reportDe`, `etatSemaine` (voyant), `etapePlan` (formulaire du mois), `repartitionMois` + `etapeFin` (explication), `ouvrirSemaine`, `carteSemaine`, `carteMois`, `carteProjets`, `rendreFinance`, `rendreAccueil`, `appliquerProjets`.
- `app.js` : `renderFinancePanel`, `monthTotals`, `renderBudgetBars`, `etatPostes`/`renderPostesTracking`, `renderDettesTracking`, `mouvementDette`, `faireAvancer`, `creerOuAugmenter`, `trouverDette`, `setupTxModal` (+ `majTxProjet`, `majTxDette`), dictée (`dicteeEnregistrer`…), `renderHistorique`, `renderDashboard`.
- Utilitaires de dates (dans `/abba-batisseur/budget-cible.js`, importé en `C`) : `C.lire, C.plus, C.moisDe, C.joursDuMois, C.debutSemaine, C.ecartJours, C.moisPrecedent`.
- Conventions : `t(fr, en)` pour les textes ; `esc()`/`escapeAttr()` pour tout texte venant de l'utilisateur ; `X.fmtNum(n)` pour les montants ; `proteger("nom", fn)` entoure les blocs d'affichage pour qu'une erreur ne vide pas tout l'écran.

## 5. Déjà fait (avant ce document)

- **Budget par modes** (commit `28751a3`, cache v92) : chaque ligne du budget du mois est « chaque semaine » / « à une date » (jour 1–31) / « au besoin ». Le voyant ne regarde que le quotidien (lignes « chaque semaine », part calculée jour par jour). Les paiements à date s'affichent à part ; alerte précise par poste (« 23 000 de plus que prévu en remboursement de dette ») ; fenêtre d'explication à l'enregistrement du mois ; « Modifier ma semaine » avec détail par poste.
- **Mouvement ↔ dette + paiement partiel** (commit `467ca59`, cache v93) : dans « + Mouvement », la catégorie de dette ouvre un choix de la personne (la barre avance) — aussi pour remboursement reçu, emprunt, prêt. Dans « Ma semaine », un paiement à date s'affiche sur deux lignes (nom, puis « avant le … »), et si une partie est payée, le **reste** s'affiche en gros avec « X payés sur Y ».
- Avant : charges fixes, dettes/créances, projets d'épargne, dictée, bilan mensuel (voir historique git).
- **Limite connue** : le « payé » d'une ligne à date additionne tout le mois pour la catégorie (pas par personne). Décision : on garde (la carte reste simple ; le détail par personne est dans « Dettes et prêts »).
- **Décisions de l'utilisateur** : suivre le mois entier pour la dette sans détail par personne dans la carte ; améliorations proposées validées ; **commencer par les étapes A et B** ; revenus **irréguliers** (activités variables).

## 6. Les étapes (cocher au fur et à mesure)

Ordre conseillé : **A → B → (organisation « Ma situation ») → C → D → E → F → G → H.** Chaque étape est publiée séparément (section 3) et validée sur téléphone.

### [x] ÉTAPE A — Mon argent disponible (accordéon « Ma situation ») — FAITE le 2026-12-18, commit `4d3fc4c`, cache v94 (à valider sur téléphone)
> ⚠ Cette description date d'**avant** la refonte « endroits » (ligne « A bis » du Journal). Pour l'état actuel, voir le Journal et le code : `soldesParCompte`, `B.virements`, champ `compte` de chaque mouvement. Pas besoin de la réécrire.
**Problème** : « Solde » du mois = entrées − sorties du mois seulement ; il affiche −39 000 alors que l'argent réel en poche est inconnu → inquiète à tort et ne reflète pas la réalité.
**À construire** :
- Créer l'accordéon **« Ma situation »** (`finSecSituation`) juste après « Vue d'ensemble », avec résumé (`acc-hint`) : « Disponible : X ».
- Sous-bloc **« Mon argent disponible »** : liste de comptes `B.comptes = [ { id, nom, solde } ]` (suggestions à la création : Espèces, Mobile Money, Banque ; l'utilisateur peut renommer/ajouter/supprimer) + `B.situationRef = { date: "AAAA-MM-JJ", total }` (dernier réajustement).
- Bouton **« Mettre à jour mes soldes »** : l'utilisateur saisit ce qu'il a réellement dans chaque compte ; on enregistre `situationRef`.
- **Solde attendu** = total de réf. + toutes les entrées − toutes les sorties **datées après** la date de réf. (les mouvements du jour de réf. sont supposés déjà comptés). Si l'écart avec le réel saisi est ≠ 0, l'afficher simplement : « Il te manque 2 500 : une dépense non saisie ? » ou « 2 500 de plus que prévu » (ne pas créer de mouvement automatique).
- Dans « Le mois » (Vue d'ensemble), renommer « Solde » en **« Solde du mois »** (flux) et afficher une ligne **« Argent disponible »** (= solde attendu) seulement si les soldes ont été saisis.
- Première utilisation : message d'invitation clair (« Écris ce que tu as aujourd'hui pour que ton solde soit vrai »).
**Fichiers** : `budget.js` (données `B`, fenêtre, bloc d'affichage `rendreSituation`), `index.html` (nouvel accordéon + conteneur `#budSituationWrap`), `app.js` (appel d'affichage + libellé « Solde du mois »), `style.css` si besoin, `sw.js`.
**Réalisation** (`budget.js`, section « MA SITUATION ») : `disponible()` = total saisi + mouvements ensuite ; un mouvement compte s'il est daté après le jour du réajustement, ou du même jour **et saisi après** (heure lue dans l'identifiant `tx_<ms>_…`) ; un mouvement daté avant est supposé déjà compris dans les soldes saisis ; un mouvement sans heure le même jour est ignoré. Données : `B.comptes`, `B.situationRef { date, ts, total, ecart }`. Fonctions : `rendreSituation`, `ouvrirSoldes`, `chargerSituation`. Élément « Argent disponible » dans « Le mois » : `#finDispoRow`.
**Points d'attention** : épargne et « mis de côté » sont des sorties de l'argent disponible ; « Retrait d'épargne » est une entrée ; pas de champ compte dans les transactions (le calcul attendu se fait au niveau du total) ; sauvegarde via `sauver()` (Firestore `saveBudget`).

### [x] ÉTAPE B — Plan de sortie de dettes (dans « Dettes et prêts ») — FAITE le 2026-12-18, commit `485b38f` (fusion `977dc1c`), cache v95 (à valider sur téléphone)
**Problème** : chaque dette a sa barre, mais rien ne les relie ; pas d'ordre, pas de date de fin.
**À construire** (en haut de l'accordéon `finSecDettes`, sous « Mon plan », avant « Je dois ») :
- **Total dû en grand** + barre globale (total remboursé / total initial des dettes « je dois » ouvertes).
- Choix de la **méthode** : « la plus petite d'abord » (défaut), « l'échéance la plus proche », « mon ordre » (réordonnable). Stocké : `B.planDettes = { methode, ordre: [ids], mensualite }`.
- **Mensualité** que la personne peut consacrer aux dettes (pré-remplie avec la ligne « Remboursement de dette » du budget du mois ; modifiable). Pour revenus irréguliers : proposer aussi « mensualité prudente ».
- **Projection** (simulation mois par mois sans intérêt dans un premier temps) : « À ce rythme, tu es libre de dettes en **mars 2027** » ; « Avec 5 000 de plus par mois, ce serait **février 2027** ». Gérer : aucune dette, mensualité vide, projection > 10 ans (« très long : augmente la mensualité »).
- **Dette prioritaire** mise en évidence (« Ta prochaine dette à solder : Prisca, reste 40 000 »).
- Liens : un toucher sur la ligne « Remboursement de dette » de « Ma semaine » **ouvre et fait défiler vers** `finSecDettes` ; le formulaire du budget du mois **pré-remplit** la ligne « Remboursement de dette » avec la somme des échéances du mois (ou la mensualité du plan).
- (Option ultérieure : champ « taux d'intérêt » par dette.)
**Fichiers** : `app.js` (zone dettes : `renderDettesTracking`, nouveau `renderPlanDettes`), `index.html` (conteneur `#planDettes` en tête de `finSecDettes`), `budget.js` (stockage `planDettes`, pré-remplissage, lien depuis la carte semaine), `style.css`, `sw.js`.

**Réalisation** (`budget.js`, section « PLAN DE SORTIE DE DETTES », rendu par `rendrePlanDettes` dans `#planDettes`, tout en haut de `finSecDettes`) : total dû en grand + barre globale (remboursé / initial des dettes « je dois » ouvertes) ; dette prioritaire ; méthode (`petite` par défaut, `echeance`, `ordre` avec boutons ▲▼) ; mensualité (champ ; par défaut = ligne « Remboursement de dette » du budget du mois) ; projection mois par mois sans intérêt (`projeterDettes`, `ordonnerDettes`, exportées) avec 3 phrases : à ce rythme, avec 5 000 de plus, et « mois difficile » (la moitié de la mensualité — ajouté pour les revenus irréguliers, à valider). La mensualité du mois en cours tient compte de ce qui est déjà payé ce mois-ci (`totalCat`). Plus de 10 ans → message « très long ». Liens : toucher la ligne « Remboursement de dette » de « Ma semaine » (ou de la fenêtre de la semaine) ouvre et fait défiler vers `finSecDettes` (`data-bud-dettes`, `versPlanDettes`) ; le formulaire du budget du mois pré-remplit cette ligne avec la mensualité du plan, sinon la somme des échéances du mois (`preRemplirDette`, seulement si le mois n'a pas encore de budget). Données : `B.planDettes { methode, ordre, mensualite }`.
**Mise en page** (même jour, v96) : voir le Journal. Règle retenue : dans un accordéon, un sujet = un `vue-bloc` avec bandeau de titre coloré ; le plus important est surélevé ; le détail se déplie au toucher. Attention : `html[data-espace]` aplatit les `.card` à l'intérieur des accordéons ; pour qu'un bloc reste visible, utiliser `vue-bloc`, pas `.card`. `.settings-hint` a une marge haute de −4px (il chevauche l'élément du dessus) : mettre une marge explicite sous une barre.
**Limites connues** : pas d'intérêts (option ultérieure : champ « taux » par dette) ; le « déjà payé ce mois-ci » n'est exact que si les mouvements du mois en cours sont chargés ; l'accueil et l'Historique ne sont pas touchés.

### [x] ÉTAPE C — Ma valeur nette dans le temps (accordéon « Ma situation ») — FAITE le 2026-12-18, commit `83af876` (fusion `899c3f2`), cache v97 (à valider sur téléphone)
- **Valeur nette** = argent disponible + épargne (somme `deja` des projets) + ce qu'on me doit − ce que je dois.
- Instantané mensuel `B.situation = { "2026-12": { dispo, epargne, creances, dettes, net } }` pris à chaque mise à jour des soldes (et au 1er affichage du mois).
- Courbe/barres sur 6 mois dans « Ma situation » : « Ta situation s'améliore de +X par mois ».
- Onglet Historique : le graphique actuel (entrées − dépenses par mois) est **faussé** (compte emprunts/remboursements reçus) : le renommer « Flux du mois » ou le remplacer par la valeur nette ; décision à valider avec l'utilisateur.

**Réalisation** (`budget.js`, section « MA VALEUR NETTE DANS LE TEMPS ») : bloc `vue-valeur` (`rendreValeur`) sous « Mon argent disponible » (lui aussi passé en `vue-bloc`, titre doré) : valeur nette en grand, bande « Ta situation s'améliore de +X par mois » (ou « recule », ou « stable », ou « première mesure »), courbe SVG des 6 derniers mois (`courbeValeur`, ligne pointillée à zéro si négatif), détail disponible + épargnes + on me doit − je dois. Fonctions pures exportées : `calculerValeur`, `pointsValeur`, `tendanceValeur`. Instantanés `B.situation[mois]` pris à chaque mise à jour des soldes (`prendreInstantane`) et au 1er affichage d'un nouveau mois (seulement quand les mouvements sont chargés : `situationPret`) ; le mois en cours est toujours dessiné avec la valeur du moment ; 36 mois gardés au maximum. Rien n'est affiché tant que les soldes ne sont pas saisis. **Décision de l'utilisateur** : le graphique de l'Historique n'est PAS remplacé ; il est renommé « Flux du mois » (+ phrase d'explication) et son calcul est corrigé (`revenus − dépenses` : les emprunts reçus, remboursements reçus et retraits d'épargne ne comptent plus comme des entrées) ; plus tard, quand la courbe aura 3 à 4 mois, on pourra l'ajouter aussi dans l'Historique à côté du flux. Les noms de mois de la courbe sont abrégés à la main (jan, fév, mars, avr, mai, juin, juil, août, sep, oct, nov, déc) pour éviter « jui » deux fois.
**Limites connues** : la courbe est vide de passé au début (un instantané par mois, à partir du jour où les soldes sont saisis) ; l'instantané du mois en cours n'est pas réécrit à chaque mouvement (la courbe utilise la valeur du moment pour le point du mois courant) ; les projets d'épargne comptent `deja`, donc une épargne saisie sans projet n'est pas dans la valeur nette.

### [x] ÉTAPE D — Coussin de sécurité (dans « Mes projets d'épargne ») — FAITE le 2026-12-18, commit `cbd14ec` (fusion `627fab6`), cache v98 (à valider sur téléphone)
- Projet créé d'office en tête : « Coussin de sécurité », objectif = **1 mois** de dépenses de vie courante (moyenne des 3 derniers mois, sinon budget), puis 3 mois, puis (revenus irréguliers) **6 mois**.
- Afficher « Tu tiens X jours/semaines sans revenu ». S'appuie sur `B.projets` (+ marqueur `type: "coussin"`).

**Réalisation** (`budget.js`, section « COUSSIN DE SÉCURITÉ », `carteCoussin` appelée par `carteProjets`) : « Mes projets d'épargne » est maintenant en deux blocs `vue-bloc` : **Coussin de sécurité** (doré, surélevé, toujours en tête, sans bouton Supprimer) puis **Mes autres projets**. Le coussin est un élément de `B.projets` (`type: "coussin"`, `id: "coussin"`, `niveau` 1/3/6, `depenseMois`, `cible = niveau × depenseMois`, `cibleMois`, `source`, `nbMois`, `deja`) créé d'office par `assurerCoussin` — **seulement quand le document du serveur est arrivé** (`budgetServeur`, posé dans `setBudget`) : aucune écriture automatique ne doit partir d'une copie ancienne du téléphone (même garde ajoutée à l'instantané de la valeur nette). Dépenses d'un mois (`depenseMensuelleVie`, pure) = moyenne des 3 derniers mois entiers de vie courante (≥ 2 mois avec dépenses), sinon total du budget du mois, sinon le dernier mois ; recalculée une fois par mois ou au changement de niveau (`majCoussin`, mois chargés par `chargerCoussin`). Affiche : somme / objectif + barre, « Tu tiens environ N jours/semaines/mois sans aucun revenu » (`joursTenus`, `phraseTenue` : < 14 j en jours, < 60 j en semaines, sinon en mois), objectif en clair avec l'origine du calcul, bouton « Viser 3 mois » puis « Viser 6 mois » quand le niveau est atteint (c'est la personne qui décide), message « coussin complet » à 6 mois. Sans données : invite à préparer le budget du mois. Le coussin est exclu de « Tes projets d'épargne demandent environ… » (`mensualiteProjets`) ; la dictée et « + Mouvement » peuvent le choisir comme n'importe quel projet. Le résumé de l'accordéon montre « Coussin X · N projets ».
**Limites connues** : la dépense d'un mois compte les remboursements de dette dans la vie courante (comme dans tout le reste de l'app) ; l'objectif ne change qu'une fois par mois ; on ne peut pas redescendre de niveau ni supprimer le coussin (à ajouter seulement si l'utilisateur le demande) ; le coussin ne regarde que `deja` (la somme mise de côté dans ce projet).

### [x] ÉTAPE E — Parcours en étapes « Où j'en suis » (dans « Ma situation ») — FAITE le 2026-12-18, commit `e2d23ab` (fusion `e2d23ab`), cache v101 (à valider sur téléphone)
1. Je suis mes dépenses (saisie régulière) → 2. Premier coussin (1 mois) → 3. Sortir des dettes → 4. Coussin de 3 à 6 mois → 5. Faire grandir une activité / investir.
- Étape courante calculée à partir des données ; texte d'encouragement court ; lien vers les modules « création de richesse » du Parcours Bâtisseur (voir `/areas` mémoire ABBA Parcours : modules 14.1/14.2).

**Réalisation** (`budget.js`, section « OÙ J'EN SUIS », bloc `vue-bloc vue-parcours` dans `#budParcoursWrap`, sous « Ma valeur nette ») : fonction pure exportée `etapesParcours({ joursSaisis, coussin, dettesTotal })`. Règles de « faite » : 1 = dépenses saisies sur au moins **5 jours différents parmi les 14 derniers** ; 2 = coussin ≥ **1 mois** de dépenses ; 3 = **plus aucune dette « je dois » ouverte** ; 4 = coussin ≥ **3 mois** ; 5 = jamais « faite » (destination). L'étape en cours est la première non faite (les autres peuvent être faites dans le désordre : elles montrent ✓). Affichage : bande « Mon étape », une phrase d'explication avec le chiffre utile, un bouton adapté (`data-bud-va="finSecProjets"` / `finSecDettes`, ou lien `/ABBA-Parcours/` à l'étape 5), puis la liste des 5 étapes (✓ / ● / numéro). Le résumé de l'accordéon devient « Étape N/5 · Disponible : … ». Nouveau gestionnaire générique : tout bouton `data-bud-va="idAccordéon"` ouvre cet accordéon et y fait défiler.
**Limites connues** : l'étape 1 ne voit que les mouvements chargés (mois en cours et précédent en général) ; un mois sans budget empêche de calculer le coussin (étapes 2 et 4 en attente, avec invitation à préparer le budget) ; les seuils (5 jours sur 14, 1 mois, 3 mois) sont des choix de départ à valider avec l'utilisateur ; pas d'animation ni de message de félicitation lors du passage d'étape (idée possible).

### [x] ÉTAPE F — Budget comparé au réel sur 6 mois (dans « Budget ») — FAITE le 2026-12-18, commit `ca532b9` (fusion `ca532b9`), cache v102 (à valider sur téléphone)
- Sous-bloc « Tendances » : par poste, prévu vs dépensé sur 6 mois (mois à charger avec `ensureMonthsLoaded`), + **taux d'épargne** du mois (épargne / revenus reçus).
- Mettre en évidence les dérapages qui reviennent (poste dépassé ≥ 2 mois sur 3).

**Réalisation** (`budget.js`, section « TENDANCES », bloc `vue-bloc vue-tend` dans `#budTendancesWrap`, sous la carte du budget du mois) : fonctions pures exportées `tendancesPostes(mois, cats)` et `tauxEpargne(revenus, epargne)`. **Taux d'épargne** = catégorie « Épargne » ÷ revenus reçus du mois (hors `nonRevenu` : emprunts, remboursements reçus, retraits d'épargne) ; affiché pour le mois en cours en grand, avec 6 petites barres (un mois chacune) et rappel de la part d'épargne prévue dans la répartition. **Poste par poste** : un rond par mois — rouge = dépassé (dépensé > prévu), vert = respecté (mois fini), anneau = mois en cours encore sous le prévu, vide = pas de budget ce mois-là (seuls les mois avec un budget enregistré dans `B.mois` comptent). **« Ça revient »** : poste dépassé au moins 2 fois parmi ses 3 derniers mois jugés (mois finis, ou déjà dépassés) ; bandeau rouge + mention « dépassé N mois sur M » sous le nom. Les 6 mois sont chargés une fois (`chargerTendances`, puis nouveau rendu). Le résumé de l'accordéon « Budget » devient « Le budget du mois et ses tendances ».
**Limites connues** : seules les catégories de vie courante comptent (pas dîme, épargne, générosité) ; un poste sans ligne au budget mais dépensé n'apparaît qu'à partir d'un mois qui a un budget (dépassé si prévu = 0) ; le taux d'épargne du mois en cours est partiel tant que les revenus du mois n'ont pas tous été saisis ; seuils (6 mois, 2 sur 3) à valider avec l'utilisateur.

### [x] ÉTAPE G — Saisie rapide et rappel d'oubli — FAITE le 2026-12-18, commit `c9871e5` (fusion `c9871e5`), cache v103 (à valider sur téléphone)
- Dans Réglages : « Mes dépenses fréquentes » (nom, catégorie, montant) → boutons rapides dans « + Mouvement » (`B.favoris`).
- Rappel doux : « Aucune dépense saisie depuis 3 jours » dans « Ma semaine » ou l'accueil (un oubli fausse le budget).

**Réalisation** (`budget.js`, section avant `carteReglages` ; `app.js`, `majTxFavoris` / `choisirFavori`) : `B.favoris = [ { id, nom, categorie, montant } ]` (12 au maximum). **Réglages** : nouveau sous-accordéon « Mes dépenses fréquentes » (`#budFavoris`, `carteFavoris`) : liste avec ✕ et formulaire nom / montant / catégorie ; les catégories qui demandent un choix (Épargne, Prêt accordé, Remboursement de dette) n'y sont pas proposées. **+ Mouvement** : rangée de boutons `#txFavoris` ; un toucher bascule sur « Dépense », choisit la catégorie, remplit montant et note, puis fait défiler vers « Enregistrer » : **rien n'est enregistré sans validation** (l'endroit, la date et la note restent modifiables). **Rappel** (`oubliSaisie`, dans `apart` de `carteSemaine`) : bande « Aucune dépense notée depuis N jours » + bouton « + Noter une dépense » (ouvre le formulaire) dès que la dernière dépense connue a 3 jours ou plus ; rien pour quelqu'un qui n'a encore rien noté.
**Limites connues** : le rappel ne voit que les mois chargés (mois en cours et précédent) ; pas de rappel sur l'accueil (idée possible) ; pas de favoris de revenus.

### [x] ÉTAPE H — Revenus irréguliers (transversal) — FAITE le 2026-12-18, commit `68b2263` (fusion `68b2263`), cache v105 (à valider sur téléphone)
- Dans le formulaire du budget du mois : afficher à côté du revenu attendu un **revenu prudent** (le plus bas des 3 à 6 derniers mois reçus) et laisser choisir lequel sert de base.
- Quand un gros revenu arrive (`apresRevenu`) : proposer aussi la part « dettes » en plus de dîme et épargne (règle « d'abord Dieu, ensuite l'avenir, puis les dettes »).

**Réalisation** (`budget.js`) : **1. Revenu prudent** — fonction pure exportée `revenuPrudent(parMois)` : le plus bas des revenus reçus parmi les 6 derniers mois entiers où quelque chose a été reçu (`revenusRecus`, hors emprunts, remboursements reçus, retraits d'épargne) ; **il faut au moins 3 mois**, sinon une phrase d'attente (« Quand tu auras noté tes revenus pendant 3 mois… »). Dans le formulaire du budget du mois (`etapePlan`), sous le champ du revenu : phrase (revenu prudent, nombre de mois, mois le plus haut) + deux choix « Je pars de ce que j'attends » / « Je pars de mon revenu prudent » (`name="budBase"`). Choisir « prudent » remplit le champ (modifiable ; l'enveloppe dîme/épargne/générosité/vie courante suit) ; revenir à « attendu » remet le chiffre d'avant ; écrire son propre chiffre rebascule sur « attendu ». Stocké dans `B.mois[cle]` : `revenu` (la base retenue, inchangé pour tout le reste de l'app) + `base: "attendu"|"prudent"` + `attendu` (le chiffre attendu, pour pouvoir y revenir). `ouvrirMois` charge maintenant 6 mois avant le mois visé. **2. Part « dettes » après un revenu** — fonction pure `partDettesRevenu({ montant, mensualite, dejaCeMois, baseMois, totalDu })` = `montant × mensualité ÷ max(base du mois, montant)`, plafonnée au reste de la mensualité du mois (mensualité − déjà payé en « Remboursement de dette ») et au total dû ; la base du mois = revenu du budget du mois, sinon les revenus reçus du mois. Dans la fenêtre « D'abord Dieu, ensuite l'avenir » (`apresRevenu`) une 3e ligne « Mes dettes → [prochaine dette] » (case cochée, montant modifiable) s'ajoute après dîme et épargne ; à l'enregistrement, la somme est versée à la prochaine dette selon la méthode du plan, puis à la suivante si elle dépasse, par de vrais mouvements « Remboursement de dette » (la barre avance) via le nouveau `X.rembourserDette` (= `mouvementDette` d'`app.js`, qui accepte maintenant une date et le même endroit que le revenu). Rien n'est proposé sans dette « je dois », sans mensualité (plan ou budget du mois) ou si la mensualité du mois est déjà payée.
**Limites connues** : la mensualité vient du plan de dettes ou de la ligne « Remboursement de dette » du budget du mois **en cours** (pas du mois du revenu s'il est ancien) ; « revenu prudent » ne regarde que les mois chargés (6 avant le mois du budget) ; seuils (3 mois minimum, 6 au plus) et règle de proportion à valider avec l'utilisateur ; le chiffre « prudent » n'est pas affiché ailleurs que dans le formulaire du mois.

### [x] ÉTAPE I — Taux d'intérêt facultatif sur les dettes — FAITE le 2026-12-18, commit `34d278e` (fusion `34d278e`), cache v106 (à valider sur téléphone ; l'utilisateur a validé H et demandé de passer à I)
- Champ **facultatif** sur chaque dette : taux + unité (« par mois » / « par an »). Vide = comme aujourd'hui (le montant dû inclut déjà tout).
- Le plan de dettes (`projeterDettes`, `ordonnerDettes`, fonctions pures dans `budget.js`) tient compte des intérêts mois par mois : date de fin réaliste, **total des intérêts estimés**, avertissement si la mensualité ne couvre même pas les intérêts du mois, nouvelle méthode « le taux le plus élevé d'abord ».
- Le montant restant réel d'une dette **n'est jamais modifié automatiquement** par les intérêts (c'est une projection) ; la personne enregistre ce qu'elle paie vraiment.
- Fichiers : `app.js` (formulaire et carte de dette), `budget.js` (calculs + tests).

**Réalisation** : donnée `d.taux = { valeur: nombre en %, unite: "mois" | "an" }` sur une dette « je dois » (absent = comme avant ; aucune écriture automatique ; jamais de changement du `montantRestant`). **Saisie** : formulaire « + Ajouter une dette ou un prêt » (champ « Taux d'intérêt (facultatif) » + « % par mois / % par an », masqué pour « On me doit ») ; sur la carte d'une dette ouverte, bouton « + Taux d'intérêt » / « Changer le taux » (vide = supprime le taux) et ligne « Intérêt : 5 % par mois ». **Calculs** (`budget.js`, fonctions pures exportées) : `tauxMensuelDe(d)` (« par an » = valeur ÷ 12 chaque mois, estimation simple, sans capitalisation annuelle) ; `interetsDuMois(restes, taux)` ; `projeterDettes(restes, mensu, moisDepart, dejaCeMois, taux)` — nouveau 5e paramètre facultatif (tableau de taux mensuels dans le même ordre que `restes`) : en fin de mois les intérêts s'ajoutent à ce qui reste après paiement, et le résultat porte `interets` (total estimé) ; sans taux le résultat est identique à avant. `ordonnerDettes` : nouvelle méthode `taux` (« Le taux le plus élevé d'abord », à égalité la plus petite d'abord). **Plan** (`rendrePlanDettes`) : date de fin et variantes (+5 000, mois difficile) tiennent compte des intérêts ; ligne « Intérêts estimés d'ici là : environ X » ; bande d'alerte « ta mensualité ne couvre même pas les intérêts du mois (environ X) » quand mensualité ≤ intérêts du mois. Anglais : entrées ajoutées dans `lang/en.json`.
**Limites connues** : taux simple ÷ 12 pour « par an » ; les intérêts sont une projection, la personne enregistre ce qu'elle paie vraiment (le reste ne grossit pas tout seul) ; pas de taux sur les créances (« On me doit ») ; la dictée ne crée pas de taux (ajout par la carte ou le formulaire) ; l'ordre « taux » est évalué à chaque affichage d'après les taux saisis.

### [ ] ÉTAPE J — Argent personnel / argent de l'activité (idée de l'utilisateur, pour quelqu'un qui démarre une petite activité ; à concevoir ensemble avant de construire)
Proposition de conception (à valider) : (1) chaque « endroit » (compte) devient **Personnel** ou **Activité** (par défaut Personnel, rien ne change pour ceux qui n'ont pas d'activité) ; (2) les mouvements d'un endroit « Activité » **ne comptent pas** dans le budget personnel, le voyant de la semaine, la dîme, le taux d'épargne, les tendances : un filtre central `estPerso(mouvement)` doit être appliqué partout où les mouvements sont additionnés (`monthTotals`, `depensesVie`, `depensesQuot`, tendances…) ; (3) un virement Activité → Personnel s'appelle **« Je me paie »** et compte comme un revenu personnel ; (4) nouvel accordéon **« Mon activité »** (sujet nouveau) : entrées, sorties, bénéfice du mois, ce que je me suis payé, ce qui reste dans la caisse. C'est le plus gros chantier restant (il touche les calculs) : à faire **après G, H et I**, avec des tests.
**Décision de l'utilisateur (prise)** : **c'est la personne qui choisit**, dans un réglage : « ma dîme se calcule sur **ce que je me verse** » ou « sur **le bénéfice de mon activité** ». Attention au **double comptage** : avec « bénéfice », la base = revenus personnels **hors « Je me paie »** + bénéfice du mois de l'activité (entrées − sorties de l'activité, hors versements à soi-même ; jamais négatif) ; avec « ce que je me verse », la base = revenus personnels y compris « Je me paie ». Le taux reste celui des réglages (`tithe`). Stocker le choix dans `B.activite = { dimeSur: "verse" | "benefice" }`.

## 7. Décisions ouvertes / à demander à l'utilisateur
- ~~Étape C : remplacer le graphique de l'Historique ?~~ Réglé : on le garde, renommé « Flux du mois » et corrigé.
- Étape A : comptes par défaut réglés (Espèces, Mobile Money, Banque). Séparer perso/activité : voir étape J (idée de l'utilisateur, il n'a pas lui-même d'activité aujourd'hui mais veut l'offrir aux petits entrepreneurs).
- Étape B : intérêts sur les dettes → l'utilisateur veut un taux **facultatif** par dette : voir étape I.
- Domaine de publication : confirmer `batisseursbibliques.org`.

## 8. Vérifications avant chaque publication
1. **Syntaxe** : `node --check` ne lit pas les modules ES directement ; copier le fichier en `.mjs` et, pour `budget.js`, remplacer la ligne `import * as C from "/abba-batisseur/budget-cible.js"` par un import relatif de la copie de `abba-gestion/public/abba-batisseur/budget-cible.js` : `cp app.js /tmp/a.mjs && node --check /tmp/a.mjs`.
2. **Banc d'essai des calculs** : copier `budget.js` en `.mjs` dans un dossier avec `budget-cible.js`, y ajouter en bas `export const __t = { … }` (fonctions à tester + un `setB(b, x)` qui remplace `B` et `X`), puis écrire un petit script Node avec de fausses transactions (modèle de la capture : loyer 20 000, dette 30 000, nourriture 5 000, transport 2 000) et vérifier les résultats attendus.
3. **Cache** : incrémenter `sw.js`.
4. **Pas de nouveaux fichiers cachés** : `publier-domaine.yml` copie tout le dépôt sauf `.git`, `.github`, `scripts`, `android-batisseur`, `*.md`, etc. ; un nouveau fichier JS est publié tout seul, mais s'il est importé il doit être dans la liste du `sw.js` si le service worker pré-charge les fichiers (vérifier).
5. **Workflow** vert (section 3, point 5), puis test sur téléphone par l'utilisateur.
6. **Retour arrière** prêt : noter le dernier commit sain dans le Journal.

## 9. JOURNAL DE BORD (le plus récent en haut)

| Date | Étape | Fait | Commit / cache | À vérifier sur téléphone |
|------|-------|------|----------------|--------------------------|
| 2026-12-18 | I | Taux d'intérêt facultatif sur chaque dette « je dois » (formulaire d'ajout et carte) ; plan de dettes avec intérêts : date de fin réaliste, total des intérêts estimés, alerte si la mensualité ne couvre pas les intérêts du mois ; nouvelle méthode « Le taux le plus élevé d'abord » | `34d278e` (fusion `34d278e`) / v106 | Finance > Dettes et prêts : « + Ajouter » avec un taux (par mois ou par an) ; sur une dette existante « + Taux d'intérêt » puis « Enregistrer », la ligne « Intérêt : … » apparaît ; vider le champ supprime le taux ; dans le plan, voir « Intérêts estimés » et la date de fin qui recule ; essayer une mensualité très basse : l'alerte rouge s'affiche ; Modifier > « Le taux le plus élevé d'abord » change la dette prioritaire ; une dette sans taux se comporte comme avant ; clair et sombre ; rien ne dépasse sur le côté |
| 2026-12-18 | H | Revenu prudent dans le formulaire du budget du mois (le plus bas des 3 à 6 derniers mois reçus, au choix comme base du budget) ; part « dettes » proposée après un revenu, à la suite de la dîme et de l'épargne, versée à la prochaine dette (la barre avance) | `68b2263` (fusion `68b2263`) / v105 | Finance > Budget > préparer un mois : sous le revenu, voir le revenu prudent (il faut 3 mois de revenus notés, sinon la phrase d'attente) ; choisir « prudent » remplit le champ et change la répartition ; enregistrer puis rouvrir : le choix est gardé ; noter un revenu (+ Mouvement) : la fenêtre « D'abord Dieu » propose aussi « Mes dettes → nom » ; la cocher et enregistrer : la barre de la dette avance et un remboursement apparaît dans Mouvements ; clair et sombre ; rien ne dépasse sur le côté |
| 2026-12-18 | G | « Mes dépenses fréquentes » (Réglages) ; boutons rapides dans « + Mouvement » (un toucher remplit, la personne enregistre) ; rappel « Aucune dépense notée depuis N jours » dans Ma semaine | `c9871e5` (fusion `c9871e5`) / v103 | Finance > Réglages > Mes dépenses fréquentes : ajouter « Zémidjan 500 Transport » ; ouvrir + Mouvement : le bouton apparaît, un toucher remplit ; le rappel s'affiche après 3 jours sans dépense ; clair et sombre |
| 2026-12-18 | F | Bloc « Tendances » dans l'accordéon Budget : taux d'épargne du mois + 6 barres ; prévu/dépensé poste par poste sur 6 mois (ronds rouge/vert/anneau/vide) ; bandeau « Ça revient » pour les postes dépassés 2 mois sur 3 | `ca532b9` (fusion `ca532b9`) / v102 | Finance > Budget : sous le budget du mois, bloc « Tendances » ; le taux d'épargne ressemble à la réalité ; les ronds correspondent à tes mois ; la légende est claire ; clair et sombre ; rien ne dépasse sur le côté |
| 2026-12-18 | E | Bloc « Où j'en suis » dans Ma situation : parcours en 5 étapes (noter ses dépenses, premier coussin, sortir des dettes, coussin de 3 mois, faire grandir une activité), étape en cours en grand avec explication et bouton, liste ✓/●, résumé d'accordéon « Étape N/5 » ; lien vers le Parcours Bâtisseur à l'étape 5 | `e2d23ab` (fusion `e2d23ab`) / v101 | Finance > Ma situation : bloc « Où j'en suis » sous « Ma valeur nette » ; l'étape en cours correspond à ta situation ; le bouton ouvre Dettes ou Projets ; clair et sombre ; rien ne dépasse |
| 2026-12-18 | A bis (corrigé) | Chaque mouvement porte son endroit (champ `compte`) : + Mouvement, dictée (y compris « mis de côté »), Rembourser / J'ai reçu ; sans champ = Espèces (décision de l'utilisateur) ; soldes de chaque endroit CALCULÉS (solde au réajustement + entrées − sorties + virements) ; nouveau « Déplacer de l'argent » (virements, annulables) ; « Mis de côté » part de l'endroit où le revenu est entré ; réajustement pré-rempli avec les soldes calculés, écart par endroit affiché une seule fois ; message permanent « 400 de plus » supprimé ; l'endroit s'affiche dans la liste des mouvements | cache v100 | Finance > Ma situation : endroits = total ; + Mouvement : champ « Payé avec / Reçu sur » ; Déplacer de l'argent |
| 2026-12-18 | Correctif | « Mes autres projets » : la barre de progression chevauchait le trait pointillé et la phrase « environ X par mois » (marge négative de `.settings-hint`) ; marges explicites sous la barre | `95a08d4` (fusion `8e797b8`) / v99 | Finance > Mes projets d'épargne > Mes autres projets : trait, barre et phrase bien séparés ; clair et sombre |
| 2026-12-18 | A bis (diagnostic, PAS encore corrigé) | Constat : les soldes par endroit (Espèces, Mobile Money, Banque) sont figés à la date du réajustement alors que le total « Argent disponible » bouge avec les mouvements, d'où 31 500 au total pour 900 affichés ; le message « tu avais 400 de plus que prévu » est l'écart gardé du dernier réajustement et reste affiché indéfiniment. Cause : aucune transaction ne porte de compte. Refonte proposée (compte sur chaque mouvement, soldes calculés, virements) en attente de validation de l'utilisateur | — | — |
| 2026-12-18 | D | Coussin de sécurité en tête de « Mes projets d'épargne » (créé d'office, objectif 1 puis 3 puis 6 mois de dépenses, « Tu tiens environ N jours/semaines sans revenu ») ; « Mes projets d'épargne » en deux blocs ; garde `budgetServeur` pour les écritures automatiques | `cbd14ec` (fusion `627fab6`) / v98 | Finance > Mes projets d'épargne : le coussin doré est en haut ; son objectif et « Tu tiens… » s'affichent (ou l'invite à préparer le budget) ; « + Ajouter une somme » fait monter la barre et les jours tenus ; atteindre l'objectif propose « Viser 3 mois » ; « Mes autres projets » reste comme avant ; le coussin n'a pas de bouton Supprimer ; clair et sombre |
| 2026-12-18 | C | « Ma valeur nette » dans Ma situation : total, tendance par mois, courbe 6 mois, détail ; « Mon argent disponible » passé en bloc ; Historique : « Évolution financière » renommé « Flux du mois » et corrigé (sans emprunts ni remboursements reçus) | `83af876` (fusion `899c3f2`) / v97 | Finance > Ma situation : saisir les soldes si besoin ; voir « Ma valeur nette » (total, message « première mesure » au début) ; ajouter un projet d'épargne ou une dette et voir le total bouger ; Historique : le graphique s'appelle « Flux du mois » ; clair et sombre ; rien ne dépasse sur le côté |
| 2026-12-18 | B (mise en page) | Accordéon « Dettes et prêts » rangé en 3 blocs nets, même style que « Vue d'ensemble » (`vue-bloc`) : **Mon plan** surélevé (vert : total en grand, bande « Libre de dettes en… », prochaine dette, résumé sur une ligne, méthode et mensualité cachées derrière « Modifier »), **Je dois** (rouge brique), **On me doit** (bleu) ; chaque personne = petite carte compacte (reste en gras, barre fine ; « Rembourser » / « Échéance » ne s'ouvrent qu'au toucher) ; formulaire « Ajouter » replié derrière un bouton ; ligne « Je dois… · On me doit… » en double supprimée (totaux dans les titres des blocs) ; recouvrement barre/texte corrigé | `d8ba969` (fusion `d2ddad1`) / v96 | Finance > Dettes et prêts : le plan se détache nettement ; « Modifier » ouvre/ferme méthode et mensualité ; « Rembourser » ouvre le champ montant puis « Valider » ; « + Échéance » ouvre la date ; « + Ajouter une dette ou un prêt » ouvre le formulaire ; clair et sombre ; rien ne dépasse sur le côté |
| 2026-12-18 | B | Plan de sortie de dettes en haut de « Dettes et prêts » : total dû + barre, dette prioritaire, méthode (petite d'abord / échéance / mon ordre), mensualité (reprise du budget du mois), date de fin projetée (+ 5 000 de plus, et mois difficile à moitié) ; lien depuis « Ma semaine » ; budget du mois pré-rempli | `485b38f` (fusion `977dc1c`) / v95 | Finance > Dettes et prêts : voir le plan en haut ; changer la méthode et la mensualité (la date de fin change) ; « Mon ordre » : monter/descendre ; toucher « Remboursement de dette » dans Ma semaine (ça ouvre le plan) ; préparer le budget d'un mois sans budget (ligne dette pré-remplie) |
| 2026-12-18 | A | Accordéon « Ma situation » ; « Mon argent disponible » (soldes saisis par endroit : espèces, Mobile Money, banque, + ajout) ; total tenu à jour avec les mouvements ; écart constaté au réajustement ; « Solde » renommé « Solde du mois » + ligne « Argent disponible » dans « Le mois » | `4d3fc4c` / v94 | Ouvrir Finance > Ma situation > Saisir mes soldes ; saisir, enregistrer ; ajouter un mouvement et voir le disponible bouger ; mettre à jour et voir l'écart |
| 2026-12-18 | — | Création de ce document (aucun changement de code) | — | — |
| 2026-12-18 | Avant chantier | Mouvement ↔ dette ; paiement partiel dans la semaine | `467ca59` / v93 | validé par aperçu de l'utilisateur à confirmer |
| 2026-12-18 | Avant chantier | Budget par modes (semaine / date / besoin), alertes précises | `28751a3` / v92 | validé : capture « Il me reste 3 690 », voyant vert |

## 10. Pièges connus
- **Ne jamais** modifier `abba-gestion/public/abba-life/` à la main.
- Une `const` de niveau module utilisée par une fonction doit être **déclarée avant l'appel exécuté au chargement** (erreur « avant initialisation ») ; les appels dans des gestionnaires d'événements sont sûrs.
- Les semaines sans `v` sont de l'ancien calcul : `reportDe` renvoie `null` pour elles (on ne reporte rien).
- Les modes par défaut s'appliquent à un budget de mois sans `modes` (`MODES_DEFAUT` dans `budget.js`).
- Toujours échapper les textes saisis (`esc`, `escapeAttr`) avant de les mettre dans du HTML.
- Les transactions d'un mois ne sont en mémoire que si le mois est chargé : appeler `await X.ensureMonthsLoaded([...])` / `ensureMonthLoaded` avant de calculer sur un autre mois.
- Ne pas écrire le jeton GitHub dans le dépôt.

## 11. Message type pour reprendre depuis un autre compte Claude
> « Je continue le chantier Finance d'ABBA Life. Voici le jeton GitHub (accès aux dépôts batisseursbibliques). Clone `abba-life`, lis entièrement `CHANTIER-FINANCE.md`, respecte la règle d'organisation (section 2), reprends à la première étape non cochée de la section 6, puis publie (fusion dans main), mets à jour le Journal et dis-moi ce que je dois vérifier sur mon téléphone. »
