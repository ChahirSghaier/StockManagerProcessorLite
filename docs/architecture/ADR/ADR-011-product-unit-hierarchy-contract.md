# ADR-011 — Contrat canonique de la hiérarchie unitaire produit

- **Statut :** PROPOSÉ — approbation métier/architecture requise avant tout changement du runtime ou des données
- **Date :** 2026-10-16
- **Contexte :** S18.4 — hiérarchie unitaire et coexistence des représentations historiques
- **Périmètre :** base sémantique et relations de conditionnement propres à un produit, quantités de stock et historique de mouvements
- **Hors périmètre :** arbre des emplacements, conversion de soldes historiques, backfill, suppression de colonnes/tables et changement du format des mouvements

## Contexte et statut des preuves

Le document [RECON_CONDITIONNEMENT_V1.md](../../../MyStocky/docs/ux/RECON_CONDITIONNEMENT_V1.md) marque le contrat de conditionnement comme validé et définit une relation parent → enfant dont le facteur est un entier strictement positif : `1 parent = n enfants`. Il décrit aussi `attributs.unitSystem` comme source de vérité de la hiérarchie.

Ce document est un RECON/contrat UX, pas un ADR d’architecture enregistré dans le répertoire ADR. Les ADR de stock existants, notamment [ADR-007](./ADR-007-warehouse-inventory-model.md) et sa version v2, établissent `stock_balances` comme source de vérité des quantités de stock, mais ne tranchent pas la source canonique des unités de conditionnement d’un produit. [ADR-010](./ADR-010-currency-tax-pricing-contract.md) exclut explicitement les unités et le stock de son périmètre.

Le code persiste la structure active dans le JSON `products.attributs.unitSystem`. Il conserve aussi `products.base_unit`, une colonne scalaire `products.unit_system`, les tables `product_units` et `unit_conversion_rules`, ainsi que les unités déclarées sur les soldes et mouvements. Ces représentations n’ont pas de priorité cohérente dans tous les lecteurs. L’inventaire S18.4 est fourni séparément dans [S18.4_PRODUCT_UNIT_DATA_DIAGNOSTIC.md](../S18.4_PRODUCT_UNIT_DATA_DIAGNOSTIC.md); il décrit un fichier SQLite local ouvert en lecture seule, pas une base de production ni nécessairement une instance applicative active.

## Décisions recommandées — non ratifiées

Les décisions ci-dessous consignent les recommandations soumises à validation. Elles ne sont pas ratifiées : le statut de cet ADR reste `PROPOSÉ`. Elles ne constituent pas une autorisation de modifier le runtime, le schéma, les mouvements ou les données historiques.

### D1 — Source canonique de la hiérarchie produit

Proposition à ratifier :

> `products.attributs.unitSystem` constitue la source canonique de la hiérarchie unitaire du produit, y compris `baseUnit` et `rules[]`. Chaque facteur est un entier strictement positif. Le sens de conversion est parent vers enfant. Aucun facteur ne peut être déduit du seul nom d’une unité.

Cette hiérarchie porte :

- `baseUnit`, l’unité de base sémantique du produit ;
- `rules[]`, les relations de conditionnement `{fromUnit, toUnit, factor}` propres à ce produit.

Le sens est parent → enfant : le facteur indique combien d’unités enfants sont contenues dans une unité parente. Pour des chemins composés, les facteurs se multiplient. Aucun facteur universel ne peut être inféré du nom d’une unité ou d’un autre produit.

Le contrat métier de facteur entier strictement positif est indiqué comme validé dans le RECON UX, mais ce document n’est pas un ADR normatif. Sa ratification dans cet ADR reste requise avant toute modification de compatibilité ou migration de données.

**Clarification à soumettre — `products.unit_system`**

La hiérarchie unitaire (`baseUnit` et `rules[]`) ne doit pas être confondue avec un éventuel système d’unités distinct. Le sens métier de `products.unit_system` reste à confirmer; les schémas historiques et les usages du résolveur ne suffisent pas à établir s’il s’agit d’un mode, d’une unité ou d’un autre concept. Tant que ce sens n’est pas ratifié, cette colonne ne constitue ni une source ni un repli pour résoudre la hiérarchie, et aucune équivalence ne doit être inférée.

Si la proposition D1 est ratifiée, une hiérarchie JSON absente, invalide ou incomplète ne pourra pas être reconstruite depuis `products.base_unit`, `products.unit_system`, `product_units` ou `unit_conversion_rules`. Une divergence entre une hiérarchie JSON valide et `products.base_unit` sera signalée et bloquera l’opération qui dépend de cette hiérarchie; aucune source ne gagnera implicitement et aucune réparation automatique ne sera faite. Le comportement attendu pour les divergences des représentations legacy reste conditionné à la qualification de leur sémantique et de leurs consommateurs.

**Preuves de test à exiger avant implémentation**

- Même hiérarchie résolue par tous les lecteurs pour un JSON valide; facteurs et graphe invalides rejetés explicitement.
- Contradiction JSON / `products.base_unit` rejetée, sans fallback, effet de bord ni modification des données.
- Hiérarchie absente ou invalide classée non analysable plutôt que complétée depuis une représentation legacy.
- `products.unit_system` caractérisé selon le sens métier qui sera approuvé; en attendant, démontrer qu’il ne remplace pas implicitement la hiérarchie.
- Chaque voie d’écriture autorisée maintient atomiquement le JSON et sa projection `base_unit`, ou rejette l’écriture sans mutation; les chemins legacy conservés sont inclus.

### D2 — Projection produit

Proposer `products.base_unit` comme projection de compatibilité de `attributs.unitSystem.baseUnit`, synchronisée par les écritures contrôlées. Cette colonne ne constitue pas une seconde autorité permettant de choisir implicitement une base différente. Une divergence entre JSON et colonne est diagnostiquée et bloque toute réparation automatique.

### D3 — Unité, quantités et immutabilité des soldes

`stock_balances.base_unit` déclare l’unité dans laquelle les quantités `current_quantity` et `reserved_quantity` de la ligne sont exprimées. `stock_balances` reste la source de vérité du solde conformément à ADR-007; la déclaration d’unité de chaque ligne est une preuve historique à respecter, pas une invitation à convertir cette quantité.

Avant toute opération, l’unité du solde doit être compatible avec l’unité canonique résolue pour l’opération. Une divergence ou l’absence d’une conversion démontrée doit produire un diagnostic explicite; aucune identité par défaut ni conversion estimée n’est permise.

Proposition à ratifier : le changement d’unité de base est refusé dès qu’une ligne de solde existe, y compris lorsque `current_quantity` et `reserved_quantity` sont nuls. Toute exception nécessite une procédure distincte démontrant l’équivalence des unités et préservant l’historique. Elle ne peut pas être introduite par un simple changement de configuration.

### D4 — Historique et interprétabilité des mouvements

`stock_movements` est un historique d’opérations, non une configuration de conversion. Ses unités et quantités enregistrées sont des faits historiques. Elles ne sont jamais recalculées avec la hiérarchie courante du produit.

Le schéma actuel ne garantit pas qu’un mouvement conserve le snapshot/version complet des facteurs utilisés. Proposition à ratifier : les nouveaux mouvements devront conserver les informations nécessaires pour interpréter la conversion effectivement utilisée. Le schéma exact, la version de hiérarchie et les champs du snapshot seront définis dans une décision technique distincte. Cette proposition n’autorise aucune modification immédiate du format des mouvements ni des historiques existants. Les mouvements historiques ne sont jamais recalculés avec la hiérarchie courante.

### D5 — Représentations historiques et consommateurs legacy

Proposition à ratifier : traiter les représentations suivantes comme historiques/non canoniques jusqu’à décision distincte :

- `products.unit_system` : colonne scalaire legacy, de sens et d’usage résiduel à confirmer ;
- `product_units` : unités legacy sans relation parent-enfant ni facteur ;
- `unit_conversion_rules` : règles legacy relationnelles, avec facteur stocké en `Double`.

Les conserver jusqu’à l’inventaire de leurs lecteurs et écrivains et pendant la phase de compatibilité. Définir leur éventuel passage en lecture seule ou leur retrait dans une décision ultérieure. Leur présence ne donne pas priorité sur le JSON et ne justifie ni backfill, ni suppression, ni fusion automatique.

### D6 — Conflits sans priorité implicite

Quand les représentations divergent — base JSON/colonne produit, unité produit/unité de solde, JSON/tables legacy, ou unité de mouvement non interprétable — aucune source ne gagne silencieusement. Le cas est classé contradictoire ou non analysable, signalé avec l’identifiant technique du produit et exclu d’une migration automatique. Une intervention manuelle ou une règle de réparation explicitement approuvée est requise.

## Options considérées

| Option | Avantages | Coûts et risques | Position |
|---|---|---|---|
| Continuer à laisser chaque lecteur choisir entre les représentations | Aucun changement immédiat | Résultats métier divergents; le résolveur stock peut ignorer les règles JSON si `unit_system` est renseigné | Rejetée comme cible |
| Choisir `product_units` et `unit_conversion_rules` comme canon | Modèle relationnel interrogeable | Hiérarchie/facteurs actifs stockés dans le JSON; tables legacy ne portent pas toutes les contraintes/domaines requis et ne sont pas écrites par le parcours courant | Non étayée; pas de promotion sans preuve |
| Canon JSON avec projection scalaire et soldes historiques préservés | Correspond au parcours actif, aux tests et au RECON; migration additive possible | Nécessite d’aligner les lecteurs, de qualifier les données et de confirmer formellement le statut normatif du contrat | Recommandée sous réserve d’approbation |

## Conséquences techniques envisagées

- Faire converger les lecteurs backend et frontend vers le même DTO/contenu canonique, sans lecture prioritaire de `unit_system`.
- Maintenir `products.base_unit` synchronisé et vérifier la cohérence à l’écriture.
- Valider à l’écriture les relations, facteurs, unités compatibles, cycles et chemins vers la base; à la lecture, signaler les anciennes hiérarchies invalides au lieu de les filtrer silencieusement.
- Préserver les quantités historiques et les mouvements; les conflits unité produit/solde bloquent l’opération jusqu’à qualification.
- Ne pas modifier les règles de l’arbre des emplacements : celui-ci reste distinct de l’arbre de conditionnement.
- Garder `unit_system`, `product_units` et `unit_conversion_rules` jusqu’à l’inventaire de tous leurs consommateurs et à l’approbation d’une phase de retrait.
- Ne pas revendiquer une précision exacte de bout en bout tant que les `Double`/`float`, conversions décimales, arrondis, mouvements et consommateurs frontend n’ont pas un contrat testé.

## Confirmation et décisions restant à trancher

1. Ratifier ou réviser les recommandations D1 à D5, notamment la source canonique, le blocage du changement de base dès qu’une ligne de solde existe, l’interprétabilité des nouveaux mouvements et la conservation des représentations legacy.
2. Déterminer le rôle historique réel de `products.unit_system` et les consommateurs externes éventuels des tables legacy.
3. Définir l’échelle et les arrondis autorisés pour les quantités fractionnaires, sans perte silencieuse.
4. Approuver séparément chaque règle de résolution des données contradictoires; aucune n’est fixée par le présent ADR proposé.

La définition technique du snapshot des mouvements est une décision distincte et doit être approuvée avant tout changement de format. En attendant ces confirmations, cet ADR ne ratifie aucune décision et n’autorise pas l’implémentation.

## Plan de migration proposé — non autorisé par cet ADR

1. Produire un dry-run en lecture seule sur chaque base ciblée, avec chemin explicite et vérification `mode=ro`; rapporter les produits cohérents, incomplets, contradictoires et non analysables.
2. Revoir les identifiants contradictoires avec les propriétaires métier; ne déduire aucun facteur, base ou unité de solde.
3. Après approbation, déployer d’abord des lecteurs compatibles qui rejettent/diagnostiquent les conflits au lieu d’appliquer une priorité implicite.
4. Ajouter seulement les données canoniques manquantes pour les cas démontrés; garder les anciennes colonnes/tables, et ne convertir aucun solde ou mouvement.
5. Tester l’idempotence, les sauvegardes, les rapports avant/après, l’absence de changement de quantités et le rollback sur copie isolée.
6. Observer la compatibilité puis proposer séparément le retrait des représentations legacy, seulement après preuve d’absence de consommateurs.

## Critères d’acceptation avant implémentation

- L’ADR est ratifié, avec les décisions ouvertes ci-dessus tranchées ou explicitement reportées.
- Chaque lecteur backend/frontend renvoie la même hiérarchie pour un produit canonique; toute divergence produit/solde/legacy est explicite.
- Les opérations stock valides conservent leurs résultats; les opérations rejetées n’écrivent ni solde, ni mouvement, ni événement.
- Les produits historiques incomplets restent utilisables uniquement lorsque l’équivalence d’unité est démontrée; aucun fallback identité issu d’un échec de résolution.
- Le dry-run est déterministe, sans écriture, inclut les identifiants et motifs des cas manuels, et ne divulgue pas les noms, SKU, prix ou autres données commerciales non nécessaires.
- Une migration additive ultérieure est idempotente et prouve qu’elle n’altère aucune quantité ni aucun mouvement.
- Les tests couvrent les formes historiques, unités non reliées, règles invalides, conversions composées/fractionnaires et précision du périmètre adopté.

## Références

- [RECON Conditionnement V1](../../../MyStocky/docs/ux/RECON_CONDITIONNEMENT_V1.md) — contrat UX indiqué comme validé, non ADR normatif.
- [ADR-007 — Modèle Warehouse & Inventory SMP Lite v1.1](./ADR-007-warehouse-inventory-model.md) — stock par emplacement et source unique de vérité du stock.
- [ADR-007 v2 — Warehouse Inventory Domain Model](./ADR-007-warehouse-inventory-model-v2.md) — modèle de stock/entrepôt.
- [ADR-010 — Contrat devise, fiscalité et prix](./ADR-010-currency-tax-pricing-contract.md) — exclut unités, stock et conversion d’unités.
- [Rapport de diagnostic S18.4](../S18.4_PRODUCT_UNIT_DATA_DIAGNOSTIC.md) — inventaire local en lecture seule.
