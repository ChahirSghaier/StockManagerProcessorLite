# Relevé des décisions métier — §7.1 Réception idempotente

- **Statut global :** préparation des arbitrages; aucune décision détaillée consignée comme approuvée
- **Document de cadrage :** [Décision de travail §7.1 — identité et idempotence des réceptions](./PURCHASE_RECEIPT_IDEMPOTENCY_DECISION_BRIEF.md)
- **Gouvernance :** chaque responsable nominatif et chaque décision restent à consigner explicitement; les rôles proposés ci-dessous ne valent pas désignation.
- **Périmètre :** arbitrages métier et critères préalables aux tests; aucune implémentation autorisée par ce registre

> Aucun arbitrage n'a été fourni dans le cadre de cette préparation. Les champs « Décision consignée » restent donc volontairement ouverts. Les scénarios REC-IDEM sont des propositions à réviser et ne constituent pas des tests exécutés ou approuvés.

## Registre des arbitrages

| Ordre | Décision à arbitrer | Responsable fonctionnel proposé (à désigner) | Parties à consulter | Statut | Décision consignée / preuve attendue |
|---|---|---|---|---|---|
| 1 | Définir l'unité métier d'idempotence, la création de l'identifiant, sa portée et sa durée de vie; préciser reconnaissance après fermeture/redémarrage du client et changement d'instance, tout en distinguant une nouvelle réception physique légitime. | Responsable métier Achats | Exploitation, équipe applicative, propriétaire de l'API | En attente d'arbitrage | À consigner : règle approuvée, exemples rejeu/nouvelle opération, responsable nominatif et date. |
| 2 | Définir le traitement du même identifiant avec charge identique ou différente, ainsi que le contrat de réponse pour rejeu, conflit, état de commande modifié et reliquat insuffisant. | Responsable métier Achats | Équipe applicative, support/exploitation | En attente d'arbitrage | À consigner : résultats attendus par cas, code/forme de réponse si décidé, responsable nominatif et date. |
| 3 | Définir les règles de concurrence des opérations physiques distinctes sur une même ligne et le comportement lorsque leur cumul atteint ou dépasse le reliquat. | Responsable métier Achats | Opérations réception, équipe applicative, exploitation | En attente d'arbitrage | À consigner : règles de cumul, ordre/priorité éventuels et résultats attendus, responsable nominatif et date. |
| 4 | Décider si une ligne de commande doit avoir une identité durable; définir les effets d'une modification, suppression, recréation ou remplacement de ligne déjà référencée par une réception. | Propriétaire métier des commandes d'achat | Équipe domaine procurement, exploitation/données | En attente d'arbitrage | À consigner : décision sur l'identité de ligne, règles de cycle de vie et traitement historique, responsable nominatif et date. |
| 5 | Définir le traitement d'une divergence entre mouvement stock et quantité reçue persistée : détection, rapprochement, autorité de résolution, audit et reprise sans double effet. | Responsable métier Stock/Achats conjointement (nominations à confirmer) | Équipe stock, équipe procurement, exploitation/données | En attente d'arbitrage | À consigner : rôles autorisés, preuves requises, procédure selon chaque divergence et preuve d'audit, responsables nominatifs et date. |
| 6 | Qualifier les frontières transactionnelles et de persistance réelles entre création du mouvement, progression de commande et réponse API; établir comment prouver qu'une écriture stock est validée, absente ou d'issue inconnue après panne. | Responsable technique d'intégration (à désigner) | Équipes stock/procurement, DBA/exploitation | À instruire avant finalisation des tests | À consigner : frontières et ressources réellement partagées, propagation des transactions, comportements d'échec vérifiés et protocole de preuve; ne pas déduire l'état d'un mouvement du seul statut HTTP ou d'une exception. |
| 7 | Approuver le contrat d'acceptation et la version finale des scénarios REC-IDEM, notamment la distinction entre échec avant persistance et résultat transactionnel incertain. | Responsable métier Achats avec validation technique (nominatifs à désigner) | Responsables Stock, QA, équipe applicative, exploitation | En attente après arbitrages 1–6 | À consigner : scénarios retenus, états de départ, données, observables, résultats attendus, environnements et approbateurs/date. |

### États des écritures à distinguer pour REC-IDEM-06/07

Avant de figer les tests, définir les preuves permettant de classer chaque tentative dans l'un de ces états :

1. **Mouvement prouvé absent :** les sources de vérité pertinentes confirment qu'aucun mouvement n'a été validé pour l'opération.
2. **Mouvement prouvé persisté :** un mouvement durable, attribuable sans ambiguïté à l'opération, est confirmé.
3. **Résultat incertain :** les éléments disponibles ne permettent pas de conclure à l'absence ou à la persistance. Ce cas ne doit pas être traité comme un échec certain ni rejoué aveuglément.

La définition des preuves, la méthode de vérification et la procédure de résolution de l'état incertain sont à arbitrer et à qualifier après examen des transactions et dépôts réellement utilisés. L'annotation transactionnelle observée dans le code, à elle seule, n'établit pas que la progression de commande et le mouvement stock participent à la même transaction effective.

## Ordre de travail proposé

1. Arbitrer l'identité métier et sa portée (ligne 1), puis le rejeu/conflit (ligne 2).
2. Arbitrer la concurrence et le reliquat (ligne 3), puis la stabilité de ligne (ligne 4).
3. Arbitrer la résolution des divergences (ligne 5) et qualifier les frontières d'écriture nécessaires pour les scénarios (ligne 6).
4. Finaliser et faire approuver les scénarios d'acceptation (ligne 7), en mettant à jour au besoin la base REC-IDEM-01 à REC-IDEM-11.

Cet ordre organise la préparation; il ne constitue ni une clôture de §7.1 ni une autorisation de développement.

## État de preuve et périmètre

- Les constats de code dans le document de cadrage sont statiques.
- Les tests REC-IDEM sont proposés, pas exécutés ni approuvés comme contrat final.
- Aucune validation runtime, concurrente ou de données déployées n'est affirmée par ce registre.
- Ce document ne modifie pas le code, les tests, les données, les migrations, les ADR ou les baselines.
- La décision métier centrale facture financière / mouvement physique est consignée séparément dans la [matrice de transition](./PURCHASE_INVOICE_STOCK_TRANSITION_MATRIX.md); ce relevé traite uniquement des décisions détaillées §7.1.
