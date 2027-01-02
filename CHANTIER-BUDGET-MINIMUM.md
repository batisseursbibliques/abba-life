# CHANTIER « BUDGET À PARTIR DU MINIMUM » (suite de « Parcours → Finances »)

Validé par l'utilisateur le 01/01/2027. Règles de travail : `CHANTIER-FINANCE.md`, sections 2, 3, 8 et 10. Français et anglais. Jeton jamais écrit dans un fichier.

## Points
- [x] 1. Minimum complet (`reperes.js`) : mêmes noms que le budget (Logement, Nourriture, Transport, Communication, Santé, Habits/hygiène, Éducation des enfants, Soins aux parents, Impôts/frais/cotisations, Autre obligation ; Formation et Famille facultatives ; ni Loisirs ni Cérémonies). Montant par mois, trimestre ou an, ramené au mois. Dette reprise du plan de sortie de dettes (pas retapée). Garder les montants déjà écrits.
- [x] 1b. Revenu nécessaire = (minimum + dette) ÷ part de vie courante. Corriger « Mes deux chiffres », qui compare les gains au minimum sans les parts.
- [x] 2. Création du budget (`budget.js`, `ouvrirChoixBudget`, `etapePlan`) : après la durée, afficher le minimum de la période et le revenu nécessaire ; vérifier le revenu attendu dès la saisie (pas de question oui/non) ; lignes pré-remplies depuis le minimum, modifiables ; indiquer le montant du mois dernier. Sans minimum écrit : inviter à l'écrire.
- [x] 3. Semaine et période : lignes « chaque semaine » au prorata des jours ; « à une date » en entier seulement si la date tombe dedans ; « au besoin » au prorata.
- [x] 4. Revenu insuffisant : dîme et autres parts sur le reçu ; servir nourriture, logement, santé, transport, puis le reste ; montrer le manque ; dette : conseiller de parler au créancier, ne pas réduire en silence ; option « compter l'argent que j'ai déjà ».
- [x] 5. Surplus : proposer coussin, dette ou confort.

Vérifications : syntaxe, essais Node, cache `sw.js` augmenté, `effacer.js`, workflow de publication en succès, puis essai sur téléphone par l'utilisateur.

## Journal
- 01/01/2027 : cahier ouvert.
- 01/01/2027 : points 1 et 1b publiés (v169), à tester sur téléphone. Les anciens montants sont gardés ; « autres » devient « Autre chose obligatoire » (le téléphone est à déplacer dans Communication par la personne). Ensuite : point 2.
- 01/01/2027 : points 2 et 3 (à la création du budget) publiés (v170), à tester. Un budget déjà enregistré garde ses montants. `ouvrirSemaine` inchangée. Ensuite : point 4.
- 01/01/2027 : points 4 et 5 publiés (v171). Surplus : bouton pour la dette, conseil écrit pour le coussin et le confort. Reste : essais de l'utilisateur sur téléphone.

## Reprendre depuis un autre compte
> Voici le jeton GitHub. Clone `abba-life`, lis `CHANTIER-BUDGET-MINIMUM.md`, reprends au premier point non coché, publie et mets le cahier à jour.

- 01/01/2027 : décision de l'utilisateur (v172) : la dette ne passe pas avant la communication ; les deux se partagent à parts égales, après nourriture, logement, santé, transport.

## Point 6 : ranger l'épargne (validé le 02/01/2027)
- [x] « C'est fait » : sans autre projet → coussin ; sinon choisir coussin, projet ou Partager (coussin d'abord jusqu'à 1 semaine, puis projets selon le besoin du mois). Bouton « Ranger mon épargne » pour ce qui n'est pas rangé. Suppression : coussin/projet et dette (`detteId`, nouveaux mouvements seulement) reviennent. Publié v173, à tester.
- [x] « + Mouvement » sans projet choisi et dictée : même question (v174), à tester. Avec un projet choisi, la suppression retire aussi la somme.
