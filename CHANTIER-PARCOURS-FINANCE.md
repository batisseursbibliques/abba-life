# CHANTIER « PARCOURS → FINANCES » : mettre le cours en pratique dans ABBA Life

Document de suivi et de reprise. Dernière mise à jour : 31 décembre 2026.

## 1. À lire en premier (tout Claude qui reprend)

- **But** : une personne en formation doit pouvoir appliquer dans l'onglet Finances d'ABBA Life ce que le Parcours enseigne sur l'argent (modules 11, 14.1 et 14.2). Le chantier doit être terminé vite : pas d'ajout hors de cette liste sans l'accord de l'utilisateur.
- **Règles de travail** : lire `CHANTIER-FINANCE.md`, sections 2 (organisation de l'onglet), 3 (cycle et jeton), 8 (vérifications) et 10 (pièges).
- **Dépôts** (organisation `batisseursbibliques`) : `abba-life` (application), `ABBA-Parcours` (cours : `content/` et `content/en/`, cache dans `sw.js`), `abba-gestion` (copie automatique, ne pas la modifier à la main).
- **Langues** : français et anglais, toujours les deux.
- Après chaque point : cocher la section 2, écrire dans la section 5, puis publier.

## 2. État des points

| N° | Point | État |
|----|-------|------|
| 1 | Minimum pour vivre, moyenne sur 6 mois, coussin d'une semaine | Fait (Life v159) |
| 2 | « Avant d'emprunter » : coût du prêt, comparaison, règle du tiers | Fait (Life v159) |
| 3 | Offrandes proposées à chaque revenu ; partage 10 / 5 / 10 / 5 / 70 | Fait (Life v160), testé |
| 4 | Renvois du M11 vers Life, exemple de Koffi à 11 % | Fait (Parcours v215) |
| 5 | Assurances et cautions | Fait (Life v161), à tester |
| 6 | Biens (terrain, moto…) dans la valeur nette | Fait (Life v162), à tester |
| 7 | Prix de revient et seuil de rentabilité | Fait (Life v164), testé |
| 8 | Devis et facture | Fait (Life v165), testé ; APK 4 |
| 9 | Trésorerie prévisionnelle | Fait (Life v167), à tester |
| 10 | Renvois du M14 vers Life | Fait (Parcours v216) |

Ordre conseillé : 5, 6, 7, 8, 9, 10.

## 3. Ce que chaque point doit faire

Les choix ci-dessous sont des **propositions**. L'utilisateur peut les changer. Présenter le point en quelques lignes avant de le construire.

### Point 5. Assurances et cautions (M11, leçons « Le crédit » et « L'épargne et la protection »)
- Où : « Ma situation », bloc « Ma protection ».
- Assurances : nom, ce qu'elle protège, prime, fréquence, échéance, délai d'attente. Rappel avant l'échéance. La prime peut devenir une charge fixe du budget.
- Cautions (« je me suis porté garant ») : pour qui, montant, jusqu'à quand. Montrées comme un **risque**, pas comme une dette, sans les retirer de la valeur nette.
- Réussi si : on voit d'un coup d'œil ce qui est protégé et ce qu'on risque de payer pour quelqu'un.

### Point 6. Mes biens (M14.2, exercice « Mon inventaire »)
- Où : « Ma situation », avec la valeur nette.
- Liste : nom, type (terrain, maison, véhicule, matériel personnel, autre), valeur de revente prudente, date de l'estimation.
- Valeur nette : ligne séparée « Mes biens ». Le matériel d'une activité, déjà compté dans le stock, ne doit pas l'être deux fois.
- Réussi si : la valeur nette montre séparément l'argent disponible et les biens.

### Point 7. Prix de revient et seuil de rentabilité (M14.2, leçon 6, exercice « Le prix et le seuil de rentabilité »)
- Où : « Mon activité », par activité.
- Coûts variables par unité, coûts fixes du mois, prix de vente ; résultat : marge par unité et nombre à vendre pour ne rien perdre.
- Reprendre la même formule que le calculateur du Parcours (`prixCalc` dans `ABBA-Parcours/formation.js`).
- Test du cours : 60 000 ÷ 350 donne environ 172 unités.

### Point 8. Devis et facture (M14.2, leçon « Facturer »)
- Où : « Mon activité », lié à « Clients et fournisseurs ».
- Devis et facture avec numéro qui suit sans trou, date, vendeur, client, lignes, total, acompte, reste. Partage en image ou PDF.
- Une facture non payée apparaît chez le client, sans compter deux fois la vente.
- **Écrire clairement que ce n'est pas la facture normalisée** de l'administration. Vérifier les mentions obligatoires avec la leçon.

### Point 9. Trésorerie prévisionnelle (M14.2, leçon 6)
- Où : « Mon activité », par activité.
- Trois mois devant : caisse de départ, entrées attendues (avec les clients qui doivent), sorties prévues (charges, fournisseurs), solde de fin de mois. Alerte si le solde passe sous zéro.
- Différent du bénéfice : ne compter que l'argent qui bouge vraiment.

### Point 10. Renvois du M14 vers Life
- Encadré « Mets-le en pratique dans ABBA Life » à la fin des leçons concernées de `m14.json` et `m14b.json` (fr et en), comme dans `m11.json`.

## 4. Vérifications
- Syntaxe et banc d'essai (CHANTIER-FINANCE.md, section 8).
- Numéro de cache de `sw.js` augmenté ; tout nouveau fichier JS ajouté à la liste du `sw.js`.
- « Supprimer mes données Finance » (`effacer.js`) efface aussi les nouvelles données.
- Publication vérifiée (workflows en succès), puis test sur le téléphone par l'utilisateur.

## 5. Journal
- **31/12/2026** : points 1, 2 et 4 faits. Fichier `reperes.js`. Test sur téléphone à faire.
- **31/12/2026** : point 3 publié (v160), validé par l'utilisateur avant construction. Partage : dîme 10, offrandes 5, épargne 10, générosité 5, vie courante 70. Nouveaux comptes seulement ; les anciens gardent leur répartition (`offerings` = 0) et ont le bouton « Adopter le partage du cours » (Réglages). Quand la part offrandes existe, « Offrandes / Missions » ne compte plus dans la générosité. Retour arrière : `git revert` du commit du point 3.
- **31/12/2026** : point 3 testé par l'utilisateur, OK.
- **31/12/2026** : point 5 publié (v161). Fichier `protection.js`, données `B.protection`. Bloc « Ma protection » dans « Ma situation » ; bannière 14 jours avant l'échéance (dans l'application, pas de notification du téléphone) ; « charges fixes » proposé seulement pour une prime mensuelle. Retour arrière : `git revert` du commit du point 5. Ensuite : point 6.
- **31/12/2026** : point 6 publié (v162). Fichier `biens.js`, données `B.biens` (biens personnels seulement). La valeur nette les inclut sur une ligne « Mes biens » ; la tendance (« ta situation s'améliore de… ») les exclut, et une note explique la part de la courbe qui vient des biens. Retour arrière : `git revert` du commit du point 6. Ensuite : point 7.
- **31/12/2026** : correctif v163, demandé après essai sur téléphone, avant le point 7. Le calcul des soldes démarre seul à zéro (`demarrerSoldes`) ; « J'avais déjà de l'argent » ajoute la somme d'avant ; « + Mouvement » demande l'endroit ; valeur nette : total en haut puis détail ; titre « Mes deux chiffres » visible ; hors connexion, `watchBudget` ne prend plus « rien reçu » pour « vide ». Testé en Node/jsdom, à tester sur téléphone. Ensuite : point 7.
- **31/12/2026** : points 5, 6 et correctif v163 testés par l'utilisateur, OK. Point 7 publié (v164) : fichier `prix.js`, données `B.prix`, accordéon « Mes prix » dans « Mon activité ». Ensuite : point 8.
- **01/01/2027** : point 8 publié (v165) : fichier `facture.js`, données `B.docs`, `B.vendeurs`, `B.numDocs`, accordéon « Devis et factures ». Limite connue : l'APK Android n'a pas les modules de partage de fichier, il n'envoie que le texte par WhatsApp (image et PDF depuis Chrome). Un nouvel APK lèverait la limite (à décider avec l'utilisateur). Ensuite : point 9.
- **01/01/2027** : APK 4 d'essai (branche `apk-essai`, release « essai », module `AbbaPartage`) ; web v166 prêt. APRÈS le test de l'utilisateur : fusionner `apk-essai` dans `main` (publie la release des membres), puis passer `VERSION_APK` à 4 dans `abba-gestion/public/abba-batisseur/hub.js` (et son cache `sw.js`) pour proposer la mise à jour.
- **01/01/2027** : APK 4 testé par l'utilisateur et publié aux membres (`VERSION_APK` = 4, cache hub v45). Reste : point 9 puis point 10.
- **01/01/2027** : point 9 publié (v167) : fichier `tresorerie.js`, données `B.treso`, accordéon « Trésorerie à venir ». Reste le point 10.
- **01/01/2027** : point 10 publié. Les dix points sont faits. Restent les essais de l'utilisateur (v167, v216) et le report de l'exemple de Koffi (11 %) dans le manuel Word.

## 6. Message pour reprendre depuis un autre compte Claude
> Je continue le chantier « Parcours → Finances » d'ABBA Life. Voici le jeton GitHub. Clone `abba-life`, lis entièrement `CHANTIER-PARCOURS-FINANCE.md`, reprends au premier point non fait de la section 2, présente-moi ce que tu vas construire, puis publie et mets le document à jour.
