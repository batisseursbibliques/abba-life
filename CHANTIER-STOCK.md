# CHANTIER STOCK ET MATÉRIEL — ABBA Life (document de plan, à relire avant de construire)

> Ce document suit le même esprit que `CHANTIER-FINANCE.md` : tout ce qu'il faut pour reprendre le travail, étape par étape.
> **État : PLAN VALIDÉ le 21/12/2026** (décisions D1 à D10 : les propositions, pas les alternatives). Étape N0 construite. Lire les sections 0 et 0 bis avant de continuer.
> Les règles d'organisation de l'onglet Finance (section 2 de `CHANTIER-FINANCE.md`) s'appliquent à tout ce qui est ajouté ici.

Date du plan : 20 décembre 2026.

---

## 0. Consignes de travail (données par l'utilisateur le 21/12, à suivre depuis n'importe quel compte Claude)

- Au fur et à mesure du travail, **lui signaler** tout détail manqué, tout point à réexpliquer ou tout ce qui est important, et **y réfléchir ensemble** avant de trancher.
- Noter ces échanges et l'avancement **dans ce document**, pour que le travail continue sans problème depuis le compte d'un collègue si les tokens s'épuisent.
- Après chaque étape : fusionner dans `main`, publier, il teste sur son téléphone ; sinon on revient en arrière (`git revert`).
- Le reste du cycle (cache, vérifications, jeton jamais écrit nulle part) : section 3 de `CHANTIER-FINANCE.md`.

## 0 bis. Points repérés en lisant le code (à régler ensemble)

| # | Point | Proposition | État |
|---|---|---|---|
| P1 | Rien n'est prévu pour le **stock et le matériel déjà possédés** avant l'activation : les ventes feraient un stock négatif et un bénéfice trop haut | Un bouton « Ajouter ce que j'ai déjà » : aucune sortie de caisse, bénéfice inchangé | **validé le 21/12** (voir sous le tableau) |
| P2 | Les catégories « Achats de stock » (commerce, autre) et « Matières et fournitures » (service) **existent déjà** | Les réutiliser, sans doublon ; les anciens mouvements restent des dépenses | à confirmer avant N2 |
| P3 | **Achat ou vente à crédit** non décrit (stock qui bouge sans argent) | Vérifier le code des crédits, puis proposer | à étudier avant N2 |
| P4 | Marchandise **prise pour la maison** | Ni perte ni vente : la noter à part | à discuter avant N4 |
| P5 | « Retirer une activité » doit aussi traiter son stock et son matériel (sauvegarde et restauration : fait en N0) | À traiter avec le matériel | N1 |
| P6 | « Retirer une activité » en gardant l'historique : son matériel ne compte plus, alors que la personne le possède peut-être encore | Proposer de le déplacer vers une autre activité | **validé et construit** |

**P6, validé et construit le 21/12** (matériel gardé, vendu, déplacé ou perdu ; la vente n'est ni bénéfice ni revenu, sans dîme) : déplacer vers une autre activité ne convient pas toujours (une machine à coudre ne sert pas à l'édition de documents). Proposition de Claude, au moment de retirer une activité, demander ce que devient le matériel : **Je le garde** (hors activité, compte dans la valeur nette) · **Je l'ai vendu** (l'argent entre où la personne choisit, ni bénéfice ni revenu) · **Il sert à une autre activité** · **Je ne l'ai plus**.

**P1, décision du 21/12** : bouton « Ajouter ce que j'ai déjà » validé. Demande de l'utilisateur : quand on **ajoute une activité de commerce**, l'écran pour ajouter ce qu'on possède déjà **s'ouvre à la suite**, avec le choix de le faire tout de suite ou **« Plus tard »** (le bouton reste disponible dans « Stock et matériel »).
Découpage proposé (à confirmer) : en N1, cet écran sert au **matériel** ; en N2, on y ajoute les **marchandises**. Proposition de Claude : l'ouvrir pour **tous les types d'activité** (Mobile Money : matériel seulement).

## 0 ter. Où on en est (21/12)

- **Fait et publié** : N0 (fondations) ; N1 (matériel, « Ajouter ce que j'ai déjà ») ; devenir du matériel (garder, vendre vers l'argent personnel ou réinvestir dans une caisse au choix d'une activité, autre activité, plus là) ; retours de mise en forme ; N2 (stock simple).
- **Retenu** : les trois caisses (Espèces, Mobile Money, Banque) existent toujours pour chaque activité.
- **N2, à savoir** : le coût des marchandises vendues n'est compté qu'à partir de N3 : d'ici là le bénéfice est « provisoire » (trop haut). La dictée et les dépenses fréquentes notent encore un achat de stock comme une dépense simple.
- **P3 validé le 21/12** (achat à crédit, à construire). **P7 encore à décider** : que devient le stock d'une activité qu'on retire ?

## 0 octies. REPRENDRE ICI (22/12) : cadres Clients/Fournisseurs, puis N4 (validé)

**Ordre de travail : A, puis B. Mettre à jour cette section après chaque publication.**

### A. Cadres de couleur dans « Clients et fournisseurs » (demandé le 22/12, avec captures) — **fait, v146, à voir sur téléphone**
On ne repère pas assez vite ce que les clients doivent et ce qu'on doit aux fournisseurs (une activité ou « Tout »). Deux cadres à fond léger : **clients = vert clair (ou bleu ciel)**, **fournisseurs = rouge très doux**.

### B. N4, décision du 22/12 (il est d'accord avec tout) — **construit, v147, à tester sur téléphone**
- « J'ai utilisé / perdu » (plan N4) **et** « Pris pour la maison ».
- **Pris pour la maison** : sort du stock **au prix d'achat**, **ne touche pas au bénéfice**, et la personne **doit choisir** (rien par défaut) :
  1. **C'est ma paie** : comme « Je me paie » en marchandise ; ni la caisse ni l'argent disponible ne bougent ; **compte pour la dîme** (décision du 22/12).
  2. **Je reprends mon apport** : diminue l'apport restant à reprendre ; limité à ce qui reste.
  3. **Je le rendrai à l'activité** : il doit cette somme à son activité. Les apports suivants remboursent d'abord ; seul le surplus est un apport qu'il peut reprendre. Un apport fait avant ne peut pas être repris sans déduire d'abord la dette.
- **Alerte** (sans bloquer) quand ce qu'il retire (argent et marchandises) dépasse ce que l'activité a gagné sur les 3 derniers mois : « Tu prends plus que ton activité ne gagne. »
- S'il veut payer la marchandise au prix de vente, c'est une vente ordinaire.
- Correction d'une phrase dite à l'utilisateur : en dîme « sur le bénéfice », la marchandise prise **n'est pas** déjà dans le bénéfice ; il faut l'ajouter à la base (une seule fois).

**Comment c'est construit** : bouton « J'ai utilisé, perdu ou pris pour la maison » dans le stock de l'activité (`ouvrirSortie`, `budget.js`). Sortie = mouvement à 0 (`valStock`, `coutStock` si utilisé ou perdu). « Pris pour la maison » = `B.prises` (mode paie / apport / dette) ; la paie ajoute « Paie en marchandise » et « Marchandise pour la maison » sur l'argent personnel. `totauxApport` recalcule apports, reprises et dette dans l'ordre des saisies. Valeur nette : la dette est à la fois due à l'activité et due par la personne (s'annule).

**Limites à connaître** : pas dans la dictée ; la paie en marchandise compte comme un revenu, donc aussi dans les cibles d'épargne et de générosité (à confirmer avec lui) ; on rembourse par un apport seulement (rapporter la marchandise = supprimer le mouvement, en entier) ; la dette d'une activité retirée n'est plus affichée (à voir avec P7).

**N6 construite (v151) : toutes les étapes sont construites. Reste : la relecture sur téléphone par Paul, puis la révocation du jeton GitHub.**

**Tranché le 22/12 (v148)** : on **garde** « C'est ma paie ». L'écran précise qu'aucun argent ne bouge. Elle compte pour la **dîme** seulement : ni revenu en argent, ni épargne, ni générosité, ni enveloppe de vie courante, ni argent disponible. La dîme et le don peuvent se faire en nature.

### C. À garder pour après (ne pas construire sans lui en parler)
- Les marchandises et le matériel notés par « Ajouter ce que j'ai déjà » **ne comptent pas comme un apport** : quelqu'un qui a démarré avec du stock ne peut pas utiliser le choix 2.

## 0 septies. P4 : la discussion (tranchée le 22/12, voir 0 octies)

- **v145** : supprimer un paiement dans « Mouvements » (fournisseur, commande, avance) remet la dette sur sa carte. Ses vérifications sur téléphone (v144 et v145) sont encore à faire.
- **P4, son idée** : rien ne doit partir à la maison sans que ça compte, sinon l'activité s'effondre en silence. La marchandise sort du stock, sans toucher au bénéfice, et la personne choisit : (1) c'est une paie, (2) c'est une reprise de son apport, (3) elle le doit à l'activité (dette personnelle envers l'activité ; les apports suivants la remboursent d'abord et cette part ne peut pas être reprise).
- **Propositions de Claude, à valider** : valeur au prix d'achat moyen ; (2) limité à l'apport restant ; une dette envers l'activité bloque d'abord la reprise d'apport à hauteur de la dette ; alerte quand paies + prises dépassent le bénéfice (les choix 1 et 2 ne ramènent rien dans l'activité) ; la marchandise « déjà possédée » au départ ne compte pas aujourd'hui comme apport.
- **Question posée** : la marchandise prise comme paie compte-t-elle pour la dîme ?

## 0 sexies. Vente à crédit (P8) et accordéons fermés (v144)

- **Demandé le 21/12 (« oui, fais-le avant N4 »)** : la vente à crédit, et dans Finance (compte personnel et activité) **aucun accordéon ouvert par défaut** : la personne choisit. Ils se referment à chaque entrée dans Finance et à chaque changement d'espace.
- **Fait** : dans « Ce que j'ai vendu », « Paiement » > « Le client paiera plus tard (à crédit) » (aussi dans la dictée). Le stock sort tout de suite, la somme s'inscrit chez le client (un seul compte par nom et par activité), aucun argent n'entre.
- **Choix fait en construisant (à confirmer avec lui)** : la vente **et** le coût de la marchandise comptent dans le bénéfice **au paiement**, en proportion de ce qui est payé. Sinon le mois de la vente montrerait une fausse perte. Champs : `credit.ventes`, `credit.resteCout`, `tx.coutCredit`.
- **Retirer une vente à crédit** : « Noté par erreur » (le stock revient ; proposé seulement si rien n'a été encaissé) ou « Il ne paiera pas » (mouvement à 0 qui porte le coût : perte dans le bénéfice). Supprimer un encaissement remet la dette du client.
- Le défaut repéré ici (dette non remise après suppression d'un paiement) est corrigé en v145.
- **Restent à décider** : P4 (avant N4), P7. Ensuite : N4.

## 0 quinquies. N3 construite (v143)

- **Fait** : « Détailler les articles vendus » (+ Mouvement > Revenu > Ventes, activité qui suit son stock), et vente dictée reliée à un article. Le coût est **figé sur le mouvement de vente** (`tx.coutStock`), lu par le bénéfice et la dîme ; le stock sort par un mouvement `sens: "sortie", motif: "vente"`. Supprimer la vente remet le stock. Un article déjà vendu puis supprimé est seulement masqué (`archive`).
- **Choix fait en construisant** : la vente détaillée vaut pour les activités « Commerce » et « Autre » (celles qui ont la catégorie Ventes).
- **P8, à décider** : la **vente à crédit** (client qui paie plus tard) ne fait pas sortir le stock au moment de la vente.
- **Restent ouverts** : P4 (marchandise prise pour la maison, à trancher avant N4), P7 (stock d'une activité retirée).
- Ensuite : N4.

## 0 quater. Retours précédents : retours du 21/12 après test de la v137

**Dernier avancement (21/12, v141) : point 2 (dictée dans l'espace activité) CONSTRUIT, à tester sur téléphone. Reste ensuite : N3.** Bouton 🎤 seul sur la ligne du titre ; fenêtre `ouvrirDicteeActivite` (`budget.js`) ; analyse dans `dictee-act.js` ; un achat de stock dicté entre dans le stock (et active le suivi de l'activité). Limites : achat à crédit non géré par la dictée (bouton « Stock ») ; les ventes dictées ne baissent pas le stock (N3) ; analyse pensée pour le français.

**Avancement (21/12, v140) : AVANT TOUT LE RESTE, « activités rangées » construit (voir journal) : dans tout l'espace activité, quand « Tout » montre plusieurs activités, chaque accordéon est rangé activité par activité avec une barre bleue au nom de l'activité (`bandeAct`) ; plus aucun cadre intérieur qui répète le titre de l'accordéon.**

**Avancement précédent (21/12, v139) : points 3, 4, 5 et 6 CONSTRUITS (v138), point 1 (achat à crédit) CONSTRUIT (v139) ; en attente de test sur téléphone. Restent : 2 (dictée dans l'espace activité), puis N3.**

Lui expliquer simplement, avec des mots concrets. Relire avec lui si un point est ambigu avant de construire.

**A. Obligatoire**
1. **Achat à crédit (P3, validé)** : option « Je paierai plus tard » dans l'achat de stock. Le stock monte tout de suite, la dette s'inscrit chez le fournisseur, et le paiement plus tard fait seulement sortir l'argent (sans toucher au bénéfice).
2. **Dictée** : il souhaite qu'elle soit disponible dans l'espace activité (utile aux commerçants) et qu'un achat de stock dicté entre **vraiment dans le stock**, pas en dépense simple. Aujourd'hui « Dicter » est caché dans l'activité (prévu à l'étape K3 de `CHANTIER-FINANCE.md`, jamais fait). À faire sans rien casser.
3. **Supprimer le cadre intérieur** au titre doré « Stock et matériel » : il répète le titre de l'accordéon et perd de la place.
4. **Un accordéon par activité** dans « Stock et matériel ». Dedans : **son stock**, **son matériel**, et **son bouton de suivi du stock** (la liste « Suivi par activité » en bas disparaît). Mobile Money : matériel seulement. Plus de listes mélangées.
5. **Tout en haut de « Stock et matériel », deux boutons : « Matériel » et « Stock »**. Chacun ouvre une fenêtre comme « + Mouvement », avec deux choix : **Achat** ou **Ajouter ce que j'ai déjà**. Les autres boutons (« + Acheter du stock », les « + Ajouter ce que j'ai déjà » répétés) disparaissent. L'achat de matériel demande : activité, nom, somme, caisse (« + Mouvement » continue de marcher aussi).

**B. À améliorer (il demande d'y réfléchir)**
6. **Écran « Ajouter ce que j'ai déjà »** (surtout après la création d'une activité) : deux onglets, **Marchandises ou matières** | **Matériel**, chacun avec son Enregistrer, pour éviter un long écran. Attention : enregistrer un onglet ne doit pas perdre ce qui est tapé dans l'autre.

**C. Réglé, rien à faire**
- « Sans détail : seulement le total » : il l'accepte (un total seul s'enregistre comme un article « Divers », quantité 1). On peut rendre le libellé plus clair.
- Bénéfice « provisoire » : normal jusqu'à N3.

**Avis de Claude** : l'organisation par activité (points 4 et 5) est meilleure, à adopter. Ordre conseillé : 3, 4, 5, 6 (écran), puis 1 (crédit), puis 2 (dictée), puis N3.

**Technique pour reprendre** : code dans `stock.js` (liste : `rendreStock`) et `budget.js` (`ouvrirAchat`, `ouvrirDeja`, `ouvrirArticle`, `ouvrirMateriel`, `blocVente`, `achatStockSiSuivi`) ; styles `.st-*` en fin de `style.css` ; augmenter le cache dans `sw.js` (actuel : v137) ; dernier commit publié : 8030d7f. **Vérifier à l'écran** (navigateur Playwright à 360 px) : un champ `hidden` avait été réaffiché par le style (corrigé par `.ret-fen [hidden]`). Le jeton GitHub n'est écrit nulle part : le redemander.

## 1. Le but

Aujourd'hui l'application ne connaît d'une activité que **l'argent** : la caisse, les clients, les fournisseurs. Elle ne voit pas ce que la personne **possède** dans son activité : les marchandises, les matières, les outils. Deux conséquences :

1. Quand quelqu'un achète du stock avec 100 000 FCFA, l'application montre une **dépense** de 100 000 et un bénéfice qui s'effondre, alors qu'il n'a rien perdu : il a des marchandises à la place de l'argent.
2. La **valeur nette** (ce que je possède moins ce que je dois) sous-estime ce que vaut l'activité.

Le but : que l'argent qui sort de la caisse pour du stock ou du matériel **reste visible comme une richesse de l'activité**, que le bénéfice soit **juste**, et que les commerçants puissent **suivre leur stock** (ce qui entre, ce qui sort, ce qui reste).

## 2. Ce que Paul a demandé (résumé fidèle)

1. Dans « Mon activité » > « + Mouvement » > Dépense : de nouvelles catégories **« Achat de stock »** et **« Achat de matériel »**.
2. Quand on choisit « Achat de stock » : l'argent sort de la caisse, **mais l'application montre que l'argent est toujours dans l'entreprise**, sous « Stock ».
3. À l'achat, la personne **liste ce qu'elle a acheté** avec la quantité et la somme de chaque chose (tissu : tant de mètres, telle somme ; cahiers, bics…). L'application connaît ainsi son stock.
4. Quand la personne **vend** (Revenu > Vente), elle peut dire **ce qu'elle a vendu, en quelle quantité, pour quelle somme**. L'application **déduit du stock** et calcule ce qui reste.
5. À la fin du mois, la personne peut faire un **inventaire** pour ajuster (il y a toujours des choses non notées).
6. Pour le **service** (couture…) : des matières achetées en quantité et **utilisées de temps en temps**. Quand la personne en prend, elle le note, et l'application **calcule le stock restant**.
7. Pour **tout le monde** (y compris Mobile Money) : l'**achat de matériel** est déduit de la caisse mais **reste visible comme matériel que l'activité possède**. Si le matériel tombe en panne ou est perdu, la personne le **retire** et l'application comprend qu'**il manque quelque chose**.
8. Paul demande un **nom** pour les matières utilisées au fil des commandes (ni marchandises, ni matériel durable).
9. Priorité : le **commerce** est clair et utile ; il faut aussi une solution pour le service et les autres activités, même si c'est plus dur.

## 3. Les mots (vocabulaire à utiliser partout)

| Ce que c'est | Exemples | Nom dans l'application |
|---|---|---|
| Ce qu'on **achète pour revendre** | cahiers, riz, crédit téléphonique, boissons | **Marchandises** (activité « Commerce ») |
| Ce qu'on **achète pour s'en servir au fil des commandes** et qui se consomme | tissu, fil, boutons, farine, peinture, planches | **Matières et fournitures** (activité « Service ») |
| Ce qu'on **achète pour une activité qui n'a pas de nom plus précis** | tout ce qui se consomme ou se revend | **Stock** (activité « Autre ») |
| Ce qui **sert longtemps** et ne se consomme pas | machine à coudre, ordinateur, congélateur, moto, fer à repasser | **Matériel** (toutes les activités) |

Le mot **« Stock »** est le mot commun : dans la catégorie de dépense on écrit toujours **« Achat de stock »** et **« Achat de matériel »**, et dans l'accordéon le titre s'adapte au modèle (Marchandises, Matières et fournitures, Stock).

**Règle simple à afficher dans l'application** (quand la personne hésite entre stock et matériel) :
> *Si ça se consomme, se revend ou s'use à chaque commande : c'est du stock. Si ça te sert pendant des mois ou des années : c'est du matériel.*

Cas de Paul (« j'ai acheté du matériel pour un contrat précis ») : si c'est utilisé **une seule fois** pour ce contrat, c'est une **dépense normale** ; si c'est acheté en quantité et **sorti petit à petit**, c'est du **stock** (matières et fournitures) ; si ça **reste** après le contrat, c'est du **matériel**.

## 4. Les règles de calcul (comment l'application compte)

### 4.1 Le stock

- Chaque article du stock a : un **nom**, une **unité** (pièce, mètre, sac, kg…), une **quantité** en stock et une **valeur** (ce que ça a coûté).
- Le stock est valorisé **au prix d'achat**, jamais au prix de vente. C'est plus prudent.
- Prix de revient moyen : si le même article est acheté plusieurs fois à des prix différents, l'application garde **la moyenne** (valeur totale ÷ quantité). Quand on en sort, on sort au prix moyen.
- **Entrée** : achat de stock. **Sorties** : vente, utilisation pour une commande, perte/casse/don, ajustement d'inventaire.
- Un achat de stock **sort de la caisse** (l'argent baisse) mais **n'est pas une charge** : il n'entre pas dans le bénéfice **au moment de l'achat**. Il devient un coût **au moment où le stock sort** (vendu, utilisé ou perdu).

**Exemple (commerce)**
- Achat : 100 cahiers pour 50 000 (500 chacun) et 200 bics pour 10 000 (50 chacun). Caisse : −60 000. Stock : 60 000. Bénéfice : pas touché.
- Vente : 20 cahiers pour 15 000 (750 chacun). Caisse : +15 000. Le stock baisse de 20 × 500 = 10 000. **Coût du stock vendu : 10 000. Bénéfice sur cette vente : 5 000.**
- Fin de mois, inventaire : il reste 75 cahiers au lieu de 80. Écart : 5 cahiers × 500 = 2 500, noté comme **perte de stock** (vol, casse, vente non notée). Elle réduit le bénéfice du mois.

### 4.2 Le matériel

- Chaque matériel a : un **nom**, une **valeur estimée** (prix payé au départ, que la personne peut réviser), une **date d'achat** et un **état** : *en service*, *en panne*, *hors d'usage*.
- Un achat de matériel **sort de la caisse** mais **n'est pas une charge** : c'est un investissement. Il n'entre pas dans le bénéfice.
- Quand un matériel est déclaré **hors d'usage ou perdu**, sa valeur sort du total « Matériel » : la valeur de l'activité baisse (« il manque quelque chose »). La perte est **notée** (liste des mouvements) mais **n'entre pas dans le bénéfice** : ce n'est pas un mouvement d'argent. (Décision D3 à valider.)
- Pas de calcul d'usure automatique (amortissement) dans cette version : la personne **réévalue** la valeur une ou deux fois par an si elle le souhaite.

### 4.3 Le bénéfice du mois (quand le suivi du stock est activé)

> **Bénéfice = ventes et entrées − charges (hors achats de stock et de matériel) − coût du stock sorti (vendu, utilisé, perdu, écart d'inventaire)**

- Le suivi du stock est **activé par activité** (interrupteur « Je suis mon stock »). **Tant qu'il n'est pas activé, rien ne change** : les achats restent des dépenses comme aujourd'hui.
- Tant qu'**aucun inventaire n'a été fait** pour le mois, le bénéfice est étiqueté **« provisoire »** (les ventes non détaillées n'ont pas encore fait baisser le stock).
- La **dîme sur le bénéfice** (réglage existant) utilise ce bénéfice corrigé.
- Les **charges du mois** (budget d'activité) ne changent pas : les achats de stock et de matériel n'y entrent pas.

### 4.4 Ce que vaut mon activité (et la valeur nette)

> **Valeur de l'activité = caisse + ce que les clients me doivent + stock (au prix d'achat) + matériel (valeur estimée) − ce que je dois aux fournisseurs**

- Chaque chiffre estimé est marqué **« estimation »**.
- Cette valeur alimente la ligne **« Mon activité »** de la valeur nette (déjà en place pour caisse, clients et fournisseurs).
- Ni le stock ni le matériel n'entrent dans **« Mon argent disponible »** : on ne peut pas les dépenser.

## 5. Les écrans (où chaque chose se place)

Principe : **aucun nouvel onglet**, un seul nouvel accordéon, tout le reste dans des endroits existants. Les listes qui grandissent (historiques) vont **uniquement dans « Mouvements »**, chacune dans son accordéon fermé.

### 5.1 Nouvel accordéon « Stock et matériel » (dans Mon activité)

Placé entre « Clients et fournisseurs » et « Budget et charges ». Résumé (`acc-hint`) : *« Stock 120 000 · Matériel 85 000 »*, ou *« Pas encore activé »*.

Contenu, en sous-accordéons **fermés** :
1. **Mes marchandises** (ou *Mes matières et fournitures*, ou *Mon stock*) : liste des articles (nom, quantité, valeur), recherche, boutons **« J'ai utilisé / perdu »** et **« Faire l'inventaire »**. Absent pour Mobile Money.
2. **Mon matériel** : liste (nom, valeur, état), bouton **« Retirer un matériel »**, réévaluation de la valeur.

Première ouverture : une courte carte d'explication (« Suivre ton stock te permet de savoir ce qu'il te reste et de voir ton vrai bénéfice ») et un bouton **« Suivre mon stock »** (interrupteur par activité).

### 5.2 « + Mouvement » (dans l'espace activité)

- **Dépense** : deux nouvelles catégories, **« Achat de stock »** et **« Achat de matériel »** (stock absent pour Mobile Money).
  - *Achat de stock* : la fenêtre propose une **liste de lignes** : *article* (choix dans le stock ou nouvel article), *quantité*, *unité*, *somme*. Le total des lignes devient le montant payé. Lien **« Je ne détaille pas, je mets seulement le total »** (une ligne « Divers »).
  - *Achat de matériel* : *nom*, *somme*, *date*, *état* (en service par défaut). Un matériel par achat (on peut en ajouter plusieurs).
  - Dans les deux cas : l'argent sort de l'endroit choisi (espèces, Mobile Money, banque), comme tous les mouvements.
- **Revenu > Vente** (commerce) : lien facultatif **« Détailler les articles vendus »** : *article*, *quantité*, *somme*. Total des lignes = montant de la vente. Si la quantité dépasse le stock connu, **avertissement** (pas de blocage : des achats ont pu ne pas être notés).
- Une vente sans détail reste possible et fonctionne comme aujourd'hui.

### 5.3 « Ma caisse »

Sous « Mon argent dans l'activité », un cadre **« Ce que vaut mon activité »** : caisse, clients, stock, matériel, moins fournisseurs, total (chaque ligne d'estimation marquée « estimation »). Il apparaît seulement si le stock ou le matériel est activé.

### 5.4 « Vue d'ensemble » (Mon activité)

Rien de long. Deux lignes au plus, **uniquement si activé** : *« Achats de stock du mois (pas une charge) »* et *« Matériel acheté ce mois (investissement) »*, plus l'étiquette **« provisoire »** sur le bénéfice quand le stock n'a pas été compté.

### 5.5 « Mouvements » (Mon activité)

Un nouveau sous-accordéon fermé **« Stock et matériel »** : la liste des mouvements (achat, vente, utilisation, perte, inventaire, matériel retiré), mois par mois, comme les autres listes.

### 5.6 Bilan de fin de mois

Une étape facultative **« Inventaire du mois »** (« Compte ce qu'il y a vraiment en rayon »), avec le bouton « Plus tard ». Elle réutilise la fenêtre d'inventaire de 5.1.

## 6. Ce que vit l'utilisateur (scénarios)

**Commerçant (papeterie).** Il active le suivi du stock. Il achète des cahiers et des bics : *+ Mouvement > Dépense > Achat de stock*, il liste les articles. L'argent sort de la caisse, le stock monte. Chaque jour il enregistre ses ventes (avec ou sans détail). En fin de mois il compte ce qu'il y a et corrige.

**Couturière.** Elle active « Matières et fournitures ». Elle achète 12 mètres de tissu et du fil. Pour une commande, elle ouvre *Mes matières et fournitures > J'ai utilisé* : tissu 3 mètres (note : « robe de Mme X »). Le stock baisse, le coût de la commande apparaît dans son bénéfice. Elle achète une machine : *Achat de matériel*. Si la machine tombe en panne définitivement, elle la retire.

**Mobile Money.** Pas de stock. Il achète un téléphone ou un comptoir : *Achat de matériel*. La valeur de son activité monte, son bénéfice ne bouge pas.

## 7. Données et code (pour celui qui construit)

### 7.1 Principe

- Les **transactions** (`DATA.transactions`) restent la vérité de l'argent. Elles gardent un champ facultatif qui décrit le détail (`lignes`) et les identifiants des mouvements de stock liés (`stockRef`), comme le champ `paie` relie les deux moitiés d'un « Je me paie ».
- Les **articles, mouvements de stock et matériels** vivent dans un **registre séparé**, pas dans les transactions, pour ne pas obliger à charger toute l'histoire.

### 7.2 Modèle de données proposé

```
stock = {
  actif: { [idActivité]: true },
  articles: [ { id, actId, nom, unite, qte, valeur, archive? } ],        // valeur = coût total en stock
  mvts: [ { id, ts, date, actId, articleId, sens, qte, valeur, motif, txId?, note? } ],
       // sens : "entree" | "sortie" ; motif : achat | vente | usage | perte | inventaire | retour
  materiels: [ { id, actId, nom, valeur, dateAchat, etat, txId?, note? } ],  // etat : service | panne | hors
  mois: { [idActivité]: { [aaaa-mm]: { achats, sorti, ecart, inventaireFait } } }  // totaux par mois, pour le bénéfice
}
```

- **Prix moyen** d'un article = `valeur / qte`. Une sortie retire `qte × prix moyen`.
- **Annulation** : supprimer une transaction (achat, vente) **annule** les mouvements de stock liés (via `stockRef`), comme `deleteTx` le fait déjà pour `paie`.
- **Conservation** : on garde le détail des mouvements sur 24 mois ; les totaux par mois (`mois`) sont gardés sans limite, pour que le bénéfice des anciens mois ne change jamais.
- **Quantité négative** : autorisée (avec avertissement), parce qu'un achat peut ne pas avoir été noté.

### 7.3 Où le stocker

Recommandation : **un document séparé** (comme les autres données financières de l'utilisateur) plutôt que dans le document du budget, pour éviter qu'un gros commerçant alourdisse chaque enregistrement et approche la limite de taille d'un document. À vérifier à l'étape N0 : comment le budget est enregistré aujourd'hui (`sauver()`, `miroir()`), et **les règles Firestore** (leur seule source est `ABBA-Parcours/firestore.rules`, voir `REGLES-FIRESTORE.md` : si un nouveau chemin est nécessaire, la règle s'ajoute **là**, pas dans ce dépôt).

### 7.4 Fonctions et points d'appui existants

- Catégories d'activité par modèle (K3) : ajouter *Achat de stock*, *Achat de matériel*, *Ventes détaillées*.
- Exclusion du bénéfice : `HORS_SORTIE` et les calculs de `beneficeActivite`, `suiviCharges`, `dimeBaseDuMois`, `rendreActivite`.
- Valeur de l'activité : `valeurActivites()` dans `budget.js` (déjà : caisse + clients − fournisseurs).
- Suppression liée : `deleteTx` dans `app.js`.
- Sous-accordéons du « Mouvements » : `rendreMouvSpeciaux()` et `rendreActivite()`.
- Bilan mensuel : `etapeBilan()`.

## 8. Les étapes (cocher au fur et à mesure)

Chaque étape est **publiée seule, testée sur téléphone, puis validée** avant la suivante.

- [x] **N0 — Fondations.** *(construite le 21/12, à vérifier sur téléphone ; stockage : `users/{uid}/priv/stock`, les règles actuelles suffisent ; code : `stock.js`)* Lire `sauver()`/`miroir()` et les règles Firestore ; décider du stockage (7.3) ; modèle de données (7.2) vide ; interrupteur « Suivre mon stock » par activité ; accordéon « Stock et matériel » vide avec sa carte d'explication ; aucun changement de calcul. *Test : l'accordéon apparaît, l'interrupteur s'active et se désactive, rien d'autre ne change.*
- [x] **N1 — Matériel (pour toutes les activités, Mobile Money compris).** Catégorie « Achat de matériel » ; liste « Mon matériel » ; retirer un matériel (hors d'usage / perdu) ; réévaluer ; exclusion du bénéfice ; ligne dans « Ce que vaut mon activité » et dans la valeur nette ; mouvements de matériel dans « Mouvements ». *Test : un achat de matériel baisse la caisse, laisse le bénéfice inchangé, apparaît dans le matériel ; le retirer baisse la valeur de l'activité.*
- [x] **N2 — Stock simple.** Catégorie « Achat de stock » avec liste de lignes (nom, quantité, unité, somme) ; création des articles ; liste « Mes marchandises » ; achat exclu du bénéfice ; étiquette « provisoire » ; stock dans « Ce que vaut mon activité ». *Test : un achat de 60 000 baisse la caisse de 60 000, le stock monte de 60 000, le bénéfice ne bouge pas.*
- [x] *(construite le 21/12, v143, à tester sur téléphone)* **N3 — Ventes détaillées (commerce).** « Détailler les articles vendus » dans Revenu > Vente ; sortie de stock au prix moyen ; coût du stock vendu dans le bénéfice ; avertissement de quantité ; annulation d'une vente qui remet le stock. *Test : l'exemple des cahiers (section 4.1) donne un bénéfice de 5 000.*
- [x] *(construite le 22/12, v147, à tester)* **N4 — Utilisation et pertes (service).** « J'ai utilisé / perdu » (article, quantité, motif, note) ; coût dans le bénéfice ; mouvements de stock dans « Mouvements ». *Test : tissu 3 mètres utilisé, stock et bénéfice mis à jour.*
- [x] *(construite le 22/12, v150, à tester)* **N5 — Inventaire.** Fenêtre d'inventaire par article (quantité comptée) et mode « seulement la valeur totale » ; écarts notés en perte ou en gain ; étape facultative dans le bilan de fin de mois ; retrait de l'étiquette « provisoire ». *Test : l'exemple des 75 cahiers donne une perte de 2 500.*
- [x] *(construite le 22/12, v151, relecture sur téléphone à faire)* **N6 — Finitions.** Stock bas (seuil facultatif par article) ; « ce qui se vend le mieux » et marge par article ; anglais ; vérification de la taille des données ; cache et journal de bord ; relecture complète sur téléphone.

## 9. Décisions à valider par Paul

| # | Décision proposée | Alternative |
|---|---|---|
| D1 | Noms : **Marchandises** (commerce), **Matières et fournitures** (service), **Stock** (autre), **Matériel** (durable) | un seul mot « Stock » partout |
| D2 | Stock valorisé **au prix d'achat moyen** | au prix de vente (déconseillé : surestime) |
| D3 | Matériel perdu : la valeur **sort de l'activité** mais **n'entre pas dans le bénéfice** | la compter comme perte du mois |
| D4 | Suivi du stock **facultatif**, activé par activité ; sans activation, rien ne change | toujours actif |
| D5 | Registre **dans un document séparé** | dans le document du budget |
| D6 | Quantité négative **autorisée** avec avertissement | bloquer la vente |
| D7 | Une vente **sans détail** reste possible | détail obligatoire |
| D8 | Bénéfice **« provisoire »** tant que l'inventaire du mois n'est pas fait | pas d'étiquette |
| D9 | Pas d'usure automatique du matériel ; réévaluation manuelle | amortissement automatique |
| D10 | Ordre des étapes : matériel d'abord (simple, utile à tous), puis stock | stock d'abord |

## 10. Ce qui n'entre pas dans ce chantier

Lecture de codes-barres ; plusieurs dépôts ou magasins ; liste de prix ou catalogue ; factures et TVA ; comparaison de prix entre fournisseurs ; revente de matériel (à voir plus tard) ; amortissement automatique ; stock des activités rangées.

## 11. Ce qui pourrait gêner (à garder en tête)

- **L'effort de saisie.** Lister chaque achat et chaque vente détaillée peut décourager. C'est pourquoi le détail est **toujours facultatif** et que l'inventaire de fin de mois rattrape ce qui manque.
- **Le sens du bénéfice change** pour ceux qui activent le suivi : leur bénéfice du mois d'activation peut différer de celui qu'ils connaissaient. Un texte clair l'explique à l'activation.
- **Les chiffres du stock sont des estimations** tant qu'il n'y a pas d'inventaire : ils sont marqués comme tels.
- **La taille des données** pour un gros commerçant : d'où le registre séparé et la conservation limitée du détail.
- **Les suppressions** : annuler un achat ou une vente doit remettre le stock correctement ; c'est testé à chaque étape.
- **Hors connexion** : tout doit fonctionner sans réseau, comme le reste de l'application.
- **Public** : un commerçant du Bénin tient souvent son stock « dans sa tête » ; les écrans doivent rester **courts, clairs et chaleureux**, avec des exemples du quotidien (cahiers, tissu, riz).

## 12. Journal de bord (le plus récent en haut)

| Date | Étape | Ce qui a été fait | Cache | Comment vérifier |
|------|-------|-------------------|-------|------------------|
| 2026-12-22 | N6 | Seuil « stock bas » par article ; meilleures ventes du mois avec marge (ventes détaillées notées à partir de cette version) ; catégories du stock en anglais ; allègement automatique des vieux mouvements au-delà de 600 000 caractères (supprimer un achat ou une vente dont le mouvement a été retiré ne remet plus le stock : faire un inventaire). Testé : écran du stock à 360 px (navigateur simulé), allègement. Dernier commit sain avant : 7a2254e | v151 | Mettre un seuil sur un article, vendre jusqu'en dessous, regarder « stock bas » et les meilleures ventes |
| 2026-12-22 | N5 | Inventaire article par article ou valeur totale (bouton dans le stock de l'activité et dans le bilan du mois), perte ou gain, « provisoire » retiré pour le mois quand tout est compté. Testé : calculs du registre (75 cahiers = perte 2 500, annulation), syntaxe et noms. Fenêtres pas vues à l'écran. Dernier commit sain avant : 890fc9e | v150 | Noter 80 cahiers, en compter 75 : perte 2 500 ; supprimer le mouvement : retour à 80 |
| 2026-12-22 | Dîme et cadeau en nature | Sous « C'est ma paie » : valeur et dîme affichées, case « dîme déjà donnée en marchandise », cadeau facultatif ; comptés comme donnés sans toucher à l'argent (champ `nature`). Testé : syntaxe et répartition, pas à l'écran. Dernier commit sain avant : 50ec458 | v149 | Prendre 5 000 comme paie, cocher la dîme, cadeau 1 000 : dîme donnée +500, générosité +1 000, caisse et disponible inchangés |
| 2026-12-22 | Paie en marchandise | Comptée pour la dîme seulement ; hors revenus, épargne, générosité, totaux du mois et disponible. Testé : syntaxe et calcul de la dîme, pas à l'écran. Dernier commit sain avant : 460a809 | v148 | Prendre 5 000 « C'est ma paie » : revenus et épargne inchangés, dîme à donner +500 (à 10 %) |
| 2026-12-22 | N4 | Utilisé / perdu / pris pour la maison (paie, apport, à rendre), alerte sur 3 mois, dîme. Testé dans un navigateur simulé à 360 px (tous les cas, suppressions, dîme dans les deux réglages). Pas vu sur un vrai téléphone. Dernier commit sain avant : c4c836e | v147 | Prendre pour 10 000 « à rendre », apporter 6 000 : il reste 4 000 à combler |
| 2026-12-22 | Cadres clients / fournisseurs | Clients sur vert clair, fournisseurs sur rouge doux (thème sombre compris). Vu dans un navigateur simulé à 360 px. Dernier commit sain avant : b58b0f3 | v146 | Ouvrir « Clients et fournisseurs » |
| 2026-12-21 | Paiements supprimés | La dette revient sur sa carte. Testé dans un navigateur simulé : commande avec avance, fournisseur. Pas testé : fournisseur de stock à crédit. Dernier commit sain avant : 5ea9dee | v145 | Encaisser puis supprimer le mouvement : le client doit de nouveau la somme |
| 2026-12-21 | Vente à crédit, accordéons | P8 construit (fenêtre de vente et dictée) ; Finance s'ouvre avec tous les accordéons fermés. Testé dans un navigateur simulé à 360 px (vente, paiement partiel, perte, erreur, encaissement supprimé, dictée). Pas vu sur un vrai téléphone. Dernier commit sain avant : d00adae | v144 | Vendre à crédit 20 cahiers pour 15 000 : stock −20, bénéfice inchangé ; encaisser 6 000 : bénéfice +2 000 |
| 2026-12-21 | N3 | Ventes détaillées et vente dictée, coût de la marchandise vendue dans le bénéfice et la dîme, avertissement de quantité, annulation. Testé dans un navigateur simulé (360 px) : exemple des cahiers = bénéfice 5 000. Pas vu sur un vrai téléphone. Dernier commit sain avant : e74c723 | v143 | Vendre 20 cahiers pour 15 000 en détaillant : stock −20, bénéfice +5 000 ; supprimer la vente : le stock revient |
| 2026-12-21 | Crédit partout | Dictée v141 validée par l'utilisateur. « Je paierai plus tard » aussi depuis + Mouvement (Achat de stock ouvre toujours la fenêtre détaillée) et dans la dictée (« chez Koffi », « à crédit »). Un seul compte par fournisseur et par activité (`ajouterDette`), `resteStock` = part hors bénéfice, payée en premier. Testé dans un navigateur simulé (dictée, achat, + Fournisseur, paiement) ; la liste de + Mouvement n'a pas été testée. Dernier commit sain avant : b019341. Reste : N3 | v142 | Acheter à crédit deux fois chez le même nom : une seule carte, les sommes s'ajoutent |
| 2026-12-21 | Dictée activité | Micro sur la ligne du titre ; dictée propre à l'activité (stock, matériel, charges, entrées), relecture avant enregistrement. Testé : phrases d'exemple, eslint, en-tête à 360 et 320 px. La fenêtre de dictée n'a pas été vue à l'écran. Dernier commit sain avant : 532550b | v141 | Mon activité > 🎤 : « J'ai acheté 100 cahiers pour 50 000 » : la caisse baisse, le stock monte, le bénéfice ne bouge pas |
| 2026-12-21 | Activités rangées | Vue d'ensemble, Ma caisse, Clients et fournisseurs, Mouvements, Budget et charges : une barre bleue (nom de l'activité en blanc) par activité quand « Tout » montre plusieurs activités ; cadre intérieur doré supprimé partout (stock compris). Clients et fournisseurs : chaque activité a ses clients, ses fournisseurs et ses boutons « + Client ou commande » / « + Fournisseur » (la fenêtre s'ouvre déjà sur la bonne activité). Mouvements : un accordéon par activité. Ma caisse : caisses, « Ce que vaut cette activité » et apport par activité, puis les totaux. Stock : l'accordéon de chaque activité a un titre blanc sur bleu. Laissés volontairement ensemble : « Ma valeur nette » (résumé personnel), Réglages. Testé : syntaxe et noms (eslint), pas sur un vrai écran. Dernier commit sain avant : 735a4e5 | v140 | Finance > Mon activité > Tout : ouvrir chaque accordéon et vérifier une barre bleue par activité |
| 2026-12-21 | Achat à crédit (P3) | Dans « J'achète du stock » : choix « Je paierai plus tard (à crédit) » dans « Payé avec » ; nom du fournisseur obligatoire, échéance facultative ; le stock monte, aucun mouvement d'argent, une dette s'inscrit dans « Clients et fournisseurs » (`B.credits`, `achatStock: true`). « J'ai payé » sur cette dette : seule l'argent sort, mouvement marqué `stock` (hors bénéfice), sans choix de catégorie. Supprimer la dette laisse le stock (le texte le dit). Testé : syntaxe seulement, pas sur un écran. Dernier commit sain avant : 1d4ac19 | v139 | Acheter 30 000 à crédit : caisse inchangée, stock +30 000, fournisseur 30 000 ; payer : la caisse baisse, le bénéfice ne bouge pas |
| 2026-12-21 | Réorganisation | Points 3 à 6 : cadre intérieur supprimé ; deux boutons Matériel / Stock en haut (chacun : « J'achète » ou « Ajouter ce que j'ai déjà ») ; un accordéon par activité (son stock, son matériel, son suivi ; Mobile Money : matériel seulement) ; achat de matériel par une fenêtre dédiée ; « Ajouter ce que j'ai déjà » à deux onglets (le texte de l'autre onglet est gardé) ; libellé du total clarifié. Testé : affichage dans un navigateur simulé. Les fenêtres n'ont pas été vues sur un vrai écran. Dernier commit sain avant : 75b672c | v138 | Finance > Mon activité > Stock et matériel : les deux boutons, l'accordéon d'une activité, un achat de matériel, puis un « déjà possédé » sur chaque onglet |
| 2026-12-21 | N2 | Achat de stock par articles, « Mon stock », déjà possédé, achat hors bénéfice (marque `stock` sur le mouvement), valeur de l'activité, « provisoire ». Testé dans un navigateur simulé. Dernier commit sain avant : 7157ec3 | v137 | Acheter 100 cahiers : la caisse baisse, le stock monte, le bénéfice ne bouge pas |
| 2026-12-21 | Retours N1 | Retrait d'activité : chaque réponse n'affiche que ses champs (défaut : `hidden` écrasé par le style) ; vente : argent personnel ou réinvesti (activité puis caisse) ; « Mon matériel » et « Mon stock » séparés. Testé dans un navigateur simulé (360 px). Dernier commit sain avant : ccbe885 | v136 | Retirer une activité : essayer les quatre réponses |
| 2026-12-21 | P6 | Retirer une activité : « Que devient ce matériel ? » ; vente de matériel ; « Matériel gardé » dans la valeur nette. Pas encore vu sur un vrai écran. Dernier commit sain avant : 00197ec (+ notes) | v135 | Retirer une activité d'essai qui a un matériel, choisir « Je le garde » : il apparaît sous Ma valeur nette |
| 2026-12-21 | N1 | N0 testée par l'utilisateur (OK). Matériel : catégorie « Achat de matériel » (hors bénéfice), « Mon matériel », « Ajouter ce que j'ai déjà » (aussi après la création d'une activité), modifier / retirer, « Ce que vaut mon activité », valeur nette, mouvements. Pas encore vu sur un vrai écran. Dernier commit sain avant : 7e860d2 | v134 | Acheter un matériel : la caisse baisse, le bénéfice ne bouge pas ; le retirer : la valeur baisse |
| 2026-12-21 | N0 | Accordéon « Stock et matériel », interrupteur par activité (pas pour Mobile Money), registre séparé, export/import ; aucun calcul modifié. Dernier commit sain avant : 680a282 | v133 | Mon activité > Stock et matériel : activer puis arrêter le suivi ; les chiffres ne bougent pas |
| 2026-12-20 | Plan | Idée de Paul, plan écrit pour relecture | — | — |
