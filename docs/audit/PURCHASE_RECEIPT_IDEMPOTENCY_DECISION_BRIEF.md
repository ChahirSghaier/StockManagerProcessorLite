Cette version du §7.1 est une bonne consolidation du cadrage technique. Elle améliore notamment la distinction entre identité d’une réception, identité stable d’une ligne de commande et identifiant de corrélation des journaux. Elle intègre aussi le cas critique où le mouvement est validé, mais où la réponse HTTP est perdue.

Mon avis : le document est prêt pour une revue des arbitrages, mais pas encore pour figer le contrat technique. Les choix métier restent ouverts, conformément à son statut.

## Trois points que je renforcerais avant de clôturer §7.1

### 1. Distinguer résultat métier et état technique de l’opération

Les scénarios couvrent les succès, les conflits et les pannes, mais le contrat devra définir comment une opération dont le résultat est incertain est retrouvée et résolue.

Il faudra distinguer au minimum :

- opération acceptée et résultat persistant ;
- opération rejetée sans effet ;
- opération en cours de traitement ;
- opération dont l’issue doit être vérifiée ou réconciliée.

Ces catégories sont des candidates à l’arbitrage, pas une proposition de statuts à introduire directement dans le code. Leur nécessité dépendra des frontières transactionnelles réellement constatées.

### 2. Éviter de supposer que le mouvement et la commande peuvent toujours être validés ensemble

Le document pose correctement la question de l’atomicité. Il faut néanmoins établir si le mouvement stock et la progression de la commande participent effectivement à la même transaction physique et au même gestionnaire transactionnel dans les configurations visées.

Si c’est le cas, les critères de rollback doivent le démontrer. Sinon, il faudra décider d’un mécanisme explicite de récupération et de réconciliation. Une nouvelle tentative ne doit jamais être utilisée comme stratégie de réparation implicite.

### 3. Séparer le contrat d’idempotence du contrat de concurrence

Les scénarios REC-IDEM-03 et REC-IDEM-05 sont complémentaires, mais ils vérifient deux propriétés différentes :

- REC-IDEM-03 : plusieurs requêtes avec la même identité ne doivent produire qu’un seul effet logique.
- REC-IDEM-05 : plusieurs opérations physiques distinctes doivent respecter le reliquat, même lorsqu’elles sont concurrentes.

La première exige l’unicité de l’opération ; la seconde exige la coordination de l’état métier. Une solution qui satisfait l’une ne démontre pas automatiquement l’autre.

## Proposition de clôture documentaire

Je conserverais les 11 scénarios comme base candidate, avec une matrice de décision complémentaire :

| Domaine           | Condition de sortie                                            |
| ----------------- | -------------------------------------------------------------- |
| Identité          | Unité métier, portée, création et durée de vie décidées        |
| Rejeu             | Résultat identique et conflit de contenu définis               |
| Ligne de commande | Identité stable et évolution des lignes arbitrées              |
| Concurrence       | Règle sur le reliquat et traitement des conflits approuvés     |
| Persistance       | Frontières transactionnelles réelles qualifiées                |
| Reprise           | Procédure définie pour les résultats incertains et divergences |
| Tests             | Critères d’acceptation approuvés avant implémentation          |

Le point de vigilance est de ne pas transformer cette matrice en approbation implicite des options recommandées dans les fiches précédentes.

Statut proposé : §7.1 consolidé pour revue, décisions métier ouvertes, contrat d’acceptation non figé, implémentation non autorisée.

La prochaine étape utile est de faire valider les décisions encore ouvertes et de qualifier les frontières transactionnelles réelles par inspection ciblée. Toujours sans exécuter de tests ni modifier le dépôt à ce stade.