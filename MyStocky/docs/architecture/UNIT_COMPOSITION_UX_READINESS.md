# UNIT_COMPOSITION_UX_READINESS

Ce document formalise la préparation UX pour l'introduction future des unités composées (PIÈCE, PAQUET, CARTON, PALETTE) dans les parcours Stock (Entry / Exit / Transfer). Il s'agit uniquement d'un document de préparation UX/DESIGN : aucune conversion métier ou règle de composition n'est définie ici.

1) UX actuelle de la quantité simple
- Quantité affichée comme nombre localisé (ex. 10 -> "10") et accompagnée du libellé d'unité (ex. "10 pièces").
- Les formulaires présentent un champ `quantité` (input number) et une liste déroulante `unité` affichant les unités disponibles.
- Les résumés et confirmations intègrent explicitement "quantité + unité" (ex. "10 pièces").

2) Représentation UX de PIÈCE
- PIÈCE est la plus petite unité atomique affichée par défaut quand aucune hiérarchie n'est fournie.
- Affichage : "10 pièces" (quantité + libellé), partout où une quantité est présentée.

3) Représentation UX de PAQUET
- PAQUET sera présenté comme une unité alternative dans la dropdown des unités (ex. "2 paquets").
- UX attendu : montrer clairement l'unité choisie, sans faire de conversions automatiques visibles.

4) Représentation UX de CARTON
- CARTON idem PAQUET : une unité possible, affichée en clair dans la dropdown et dans les résumés.
- Aucun calcul de conversion côté client sans API métier.

5) Représentation UX de PALETTE
- PALETTE présentée comme unité possible (ex. "1 palette").
- Toujours afficher quantité + unité.

6) Emplacement du choix d'unité
- Le choix d'unité reste dans l'étape Quantité (workflow step), à côté du champ quantité.
- Dans les confirmations et récapitulatifs, afficher la combinaison "quantité + unité" en tête du message.

7) Affichage quantité + unité
- Toujours présent dans : formulaire, résumé (StockResume), ConfirmModal, toasts de succès/erreur et liste d'historique.
- Utiliser la fonction `unitLabel()` / `unitKey()` pour obtenir le libellé localisé.

8) Affichage stock avant/après
- Les résumés doivent afficher : Stock actuel : XX unités · Variation : ±YY unités · Nouveau stock : ZZ unités
- ConfirmModal doit présenter une version concise et naturelle (ex. "Stock: 25 → 35") et une phrase métier lisible (ex. "Vous allez ajouter 10 pièces à MAGASIN.").

9) Ambiguïtés UX à éviter
- Ne jamais convertir ou normaliser des unités en silence.
- Ne pas auto-sélectionner d'emplacement si plusieurs sont disponibles.
- Exiger une confirmation explicite avant la mutation (Preview → Confirmer → Backend → Résultat).
- Ne pas afficher des noms techniques (productId, locationCode, stockAfter) dans le texte métier.

10) Séparation des responsabilités UX / domaine / backend
- UX : affichage, sélection d'unité, composition visuelle, confirmation et messages humains.
- Domaine/backend : règles de conversion, ratios, conservation des stocks, calculs exacts.
- Règle : aucun calcul de conversion effectué côté client tant que l'API ne fournit pas de règles de composition sécurisées.

Annexes
- Statut actuel : READY FOR DESIGN (S11.2 passesés). Le document est une base pour la conception UI des unités composées.
- Tests : ajouter des tests UI/TU supplémentaires lorsque les composants de composition seront codés et que le backend exposera les règles de conversion.

--
Ce document est volontairement limité à la conception UX et n'introduit aucune règle métier ou conversion technique. Toute implémentation devra être précédée d'un contrat API explicite et d'une validation produit/UX.