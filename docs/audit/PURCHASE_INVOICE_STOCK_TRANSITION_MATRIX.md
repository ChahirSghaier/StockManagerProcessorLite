# Matrice de transition — facture fournisseur et stock

- **Statut :** `MATRICE DE TRANSITION — PRINCIPE MÉTIER APPROUVÉ, DÉCISIONS DÉTAILLÉES EN ATTENTE`
- **Date :** 2026-10-18
- **Nature :** principe métier cible approuvé; décisions détaillées en attente; audit statique
- **Périmètre :** séparation entre facture ACHAT financière, mouvements physiques et chemins historiques

> Ce document ne modifie ni le code, ni les tests, ni les données, ni les baselines ou ADR. Les références aux tests décrivent des assertions présentes; aucun test n'a été exécuté dans cette passe. Le comportement runtime, les données déployées et les consommateurs externes ne sont pas qualifiés.

## 1. Principe métier approuvé

**Décision métier approuvée :** une facture financière ne crée ni ne retire de stock. En particulier, la création, la validation et l'annulation financière d'une facture ACHAT n'entraînent aucun mouvement de stock. Les mouvements de stock relèvent d'opérations physiques : réception acceptée, retour fournisseur et éventuelle correction physique distincte, chacune avec sa propre traçabilité.

Cette approbation porte sur la règle métier cible; elle ne démontre ni n'affirme la conformité actuelle du code, des tests, du runtime ou des données déployées. Les décisions détaillées des sections 7.1 à 7.3 restent à formaliser avant l'implémentation. L'annulation financière ne doit pas être assimilée à une correction physique historique.

Les preuves doivent distinguer explicitement (1) la quantité déclarée comme réceptionnée sur la commande, (2) le mouvement de stock effectivement persisté et (3) le rapprochement documentaire entre commande, réception et facture. Une quantité réceptionnée ou la copie d'un snapshot financier par `withReceived()` ne prouve, à elle seule, ni l'écriture du mouvement ni le rapprochement avec une facture.

De même, une correction financière d'une ligne (prix, quantité facturée ou autre donnée documentaire) n'est pas une correction physique de stock. Toute correction physique doit relever d'une opération distincte, justifiée et traçable.

## 2. Constat statique consolidé

| Sujet | Constat CODE | Couverture TEST statique | Limite |
|---|---|---|---|
| Création REST différée | Le formulaire d'achat envoie `creationEnAttente: true`; le use case de création pending ne déclenche pas le traitement stock. | Aucune preuve d'intégration dédiée à l'absence de mouvement à la création pending n'a été établie dans cette passe. | La création REST non différée suit un autre chemin et peut appeler le traitement stock ACHAT. |
| Validation REST | La validation d'une facture ACHAT pending appelle `processPurchaseStock`, lequel appelle la synchronisation stock. | Un test SQLite attend explicitement une entrée lors de la validation; un test de use case vérifie l'appel au chemin stock ACHAT. | Assertions non exécutées dans cette passe; elles expriment l'ancien comportement, pas la conformité à la cible. |
| Ancien service et processeur | `InvoiceCommandService` synchronise le stock lors de la création ACHAT non différée. `AchatProcessor` possède aussi une synchronisation appelée depuis `AgentFactureService`. | Des assertions attendent l'ancien traitement; certains chemins historiques ne sont pas directement couverts pour leur appelabilité réelle. | Aucun appel interne supplémentaire n'a été trouvé pour certains chemins; cela ne qualifie pas les consommateurs externes ou dynamiques. |
| Annulation financière ACHAT | L'adaptateur produit une sortie à partir des lignes de la facture, sans vérifier l'existence ni la quantité du mouvement d'entrée d'origine. | Un test SQLite attend une sortie compensatrice lors de l'annulation d'une facture ACHAT historique. | Cela ne prouve pas une corruption effective. Une compensation peut retirer du stock physique reçu ou affecté depuis. |
| Retour fournisseur | Le code produit une sortie pour le retour ACHAT et une entrée lors de l'annulation du retour. | Aucun test ciblé ACHAT de retour physique n'a été établi dans cette passe. | À préserver et tester séparément de la validation ou de l'annulation financière. |

Sources principales : [InvoiceCommandService.java](../../MyStocky_backend/src/main/java/ch/sghaier/mystocky/services/facture/InvoiceCommandService.java), [CreateInvoiceUseCase.java](../../MyStocky_backend/src/main/java/ch/sghaier/mystocky/sales/application/invoice/CreateInvoiceUseCase.java), [ValidateInvoiceUseCase.java](../../MyStocky_backend/src/main/java/ch/sghaier/mystocky/sales/application/invoice/ValidateInvoiceUseCase.java), [InvoiceMutationSupportAdapter.java](../../MyStocky_backend/src/main/java/ch/sghaier/mystocky/sales/internal/InvoiceMutationSupportAdapter.java), [InvoiceStockAdapter.java](../../MyStocky_backend/src/main/java/ch/sghaier/mystocky/domain/invoice/integration/stock/InvoiceStockAdapter.java), [InvoiceReturnService.java](../../MyStocky_backend/src/main/java/ch/sghaier/mystocky/services/facture/InvoiceReturnService.java).

Tests statiques pertinents : [ValidateInvoiceUseCaseTest.java](../../MyStocky_backend/src/test/java/ch/sghaier/mystocky/sales/ValidateInvoiceUseCaseTest.java), [InvoiceStockAdapterTest.java](../../MyStocky_backend/src/test/java/ch/sghaier/mystocky/domain/invoice/integration/stock/InvoiceStockAdapterTest.java), [InvoiceMutationsSQLiteIntegrationTest.java](../../MyStocky_backend/src/test/java/ch/sghaier/mystocky/InvoiceMutationsSQLiteIntegrationTest.java), [FactureSaleStockFlowIntegrationTest.java](../../MyStocky_backend/src/test/java/ch/sghaier/mystocky/services/facture/FactureSaleStockFlowIntegrationTest.java).

## 3. Critère de bascule proposé

La séparation ancien/nouveau contrat doit être déterminée par un critère conservé et auditable sur chaque facture. Une date de création seule n'est pas suffisante pour classer avec certitude les factures importées ou migrées.

Avant implémentation, valider :

1. le mécanisme de classement (par exemple une version de contrat, une provenance ou une date accompagnée d'une règle d'import);
2. la valeur attribuée aux factures préexistantes, importées, migrées et de provenance inconnue;
3. le moment ou l'événement qui rend le nouveau contrat applicable;
4. la manière de prouver après coup quel comportement régissait une facture donnée.

Aucun marqueur existant de version de contrat n'a été établi par l'audit statique décrit ici.

## 4. Matrice de transition proposée

| Cas | Traitement proposé | Preuve/décision requise | Si la preuve manque |
|---|---|---|---|
| Facture relevant du nouveau contrat | Création, validation et annulation financières sans mouvement stock. Les réceptions acceptées et retours physiques restent les opérations stock. | Classement auditable de la facture et tests d'acceptation. | Ne pas déduire d'effet stock du seul type ou statut de facture. |
| Facture historique avec entrée facture attribuable | Préserver le mouvement historique. Une éventuelle correction relève d'une opération physique distincte, pas de l'annulation financière. | Rapprochement fiable par référence, origine/motif, produit, unité, emplacement, direction et quantité; mouvements ultérieurs examinés. Distinguer le mouvement stock du relevé de quantité réceptionnée et du rapprochement documentaire. | Pas de compensation automatique, même si un mouvement d'origine candidat est retrouvé. |
| Facture historique sans mouvement retrouvé | Ne pas émettre de sortie à partir des lignes de facture. | Recherche documentée avec les variantes de références et le périmètre de données identifiés. | Classer « mouvement non retrouvé / preuve insuffisante », jamais « mouvement inexistant ». |
| Plusieurs candidats ou provenance ambiguë | Aucune correction automatique; revue explicite, décision motivée et auditée. | Candidats, écarts, acteur habilité et décision conservés. | Laisser le stock inchangé jusqu'à décision. |
| Correction financière documentaire | Corriger les données financières selon le cycle documentaire applicable; ne pas en déduire un mouvement physique. | Nature de la correction et document financier source conservés; éventuelle révision du rapprochement gérée séparément. | Aucun effet stock implicite. |
| Correction physique historique | Opération dédiée, liée au mouvement concerné, avec quantité justifiée, motif et auteur. | Règles d'autorisation et traitement des consommations, retours, transferts et corrections intermédiaires; lien explicite avec le mouvement stock source. | Ne pas compenser sur la seule base du statut de facture ou d'une quantité déclarée réceptionnée. |
| Retour physique fournisseur | Conserver la sortie liée au retour réellement effectué; l'annulation du retour ne corrige que ce mouvement. | Identifiant du retour, quantité, dimensions physiques et mouvement d'origine reliés. | Rejeter ou mettre en revue toute correction sans origine fiable. |
| Vente et retour client | Préserver le comportement existant, hors changement explicitement validé. | Tests de non-régression séparés du flux ACHAT. | Ne pas élargir la modification au domaine vente. |

Les champs `referenceId`, `originType`, `originId`, le motif et la clé d'idempotence peuvent aider à attribuer les mouvements du chemin connu, mais ne démontrent pas la complétude de l'historique. Le chemin d'annulation observé n'interroge pas le mouvement d'origine. L'attribution, même fiable, ne suffit pas à conclure qu'une compensation est sûre après des opérations physiques postérieures.

## 5. Qualification des anciens chemins

| Chemin | Appel interne dans le dépôt | Point d'entrée exposé identifié | Inconnu à conserver |
|---|---|---|---|
| Création/validation REST actuelle | `POST /api/factures` → `CreateInvoiceUseCase`; `PATCH /{id}/validation` → `ValidateInvoiceUseCase`. | Oui, routes présentes dans `FactureController`; la création non différée et la validation pending peuvent déclencher le traitement stock ACHAT. | Usage réel runtime et données de production non observés. |
| `InvoiceCommandService` / `FactureService` | `FactureService.creerEtTraiterFacture` délègue à `InvoiceCommandService`; méthode dépréciée. | Aucun endpoint dédié identifié pour cette méthode dans le contrôleur examiné. | Appels externes, réflexifs ou dynamiques inconnus; ne pas déclarer inactif sur la seule absence d'appel interne trouvé. |
| `AgentFactureService` / `AchatProcessor` | Le service appelle le processeur; `AchatProcessor` conserve la synchronisation stock ACHAT. | Aucun contrôleur appelant trouvé dans le périmètre inspecté. | Service Spring présent; intégrations et appels externes/dynamiques non qualifiés. |

La clôture de chacun de ces chemins (suppression, inaccessibilité, ou contrat explicite) requiert une décision distincte après qualification des appelants. Une recherche statique ne prouve pas l'absence d'usage externe.

## 6. Tests d'acceptation à préparer

| ID | Scénario | Résultat attendu |
|---|---|---|
| ACH-T01 | Création d'une facture ACHAT pending | Facture enregistrée; aucun mouvement de stock ni variation de solde. |
| ACH-T02 | Validation financière sans réception | Statut financier validé; aucun mouvement ni variation de stock. |
| ACH-T03 | Réceptions de 60 puis 40 sur 100, facture validée entre les deux | Vérifier séparément la quantité réceptionnée déclarée, les mouvements stock persistés (60 puis 40) et le rapprochement facture–commande–réception. Le stock reste inchangé à la validation de facture. |
| ACH-T04 | Validation répétée d'une facture déjà validée | Aucun mouvement ou effet supplémentaire. |
| ACH-T05 | Annulation financière d'une nouvelle facture sans mouvement d'origine | Aucune sortie compensatrice. |
| ACH-T06a | Facture historique avec mouvement d'origine identifié | L'identification seule n'autorise aucune sortie. Appliquer uniquement la règle de correction physique historique explicitement approuvée; sans cette autorisation, aucun mouvement compensatoire. Vérifier séparément le mouvement source, les mouvements ultérieurs, le solde et le rapprochement documentaire. |
| ACH-T06b | Facture historique sans mouvement retrouvé, avec plusieurs candidats ou provenance ambiguë | Aucun mouvement compensatoire automatique; stock inchangé et cas marqué pour revue. Distinguer « non retrouvé » de « inexistant » et conserver les preuves et la décision éventuelle. |
| ACH-T07 | Retour physique fournisseur | Sortie correspondant à la seule quantité retournée. |
| ACH-T08 | Annulation d'un retour fournisseur | Correction inverse du seul mouvement de retour d'origine. |
| ACH-T09 | Vente et retour client | Comportement de vente préservé. |
| ACH-T10 | Création non différée, routes REST de mutation actuelles et chemins de services historiques connus | Après la bascule, vérifier par tests d'intégration/API que les routes REST de mutation actuelles ne permettent plus l'ancien effet stock et que les chemins d'invocation internes des services historiques sont retirés, bloqués ou explicitement conformes au nouveau contrat. La seule absence d'une route dédiée ou d'un appel interne dans le dépôt ne prouve pas l'absence d'intégration ou d'invocation externe/dynamique; celles-ci nécessitent un inventaire d'exploitation et une preuve runtime distincte. |
| ACH-T11 | Rejeu de la même réception partielle avec le même identifiant d'opération | Une seule progression de la quantité réceptionnée et un seul mouvement stock correspondant. Vérifier indépendamment l'état de réception, le nombre et la quantité des mouvements persistés, ainsi que le solde. |
| ACH-T12 | Requêtes concurrentes représentant la même opération physique de réception | Malgré concurrence/rejeu, une seule progression et un seul mouvement pour cette opération logique; vérifier l'atomicité et l'absence de double écriture dans la persistance. Une opération physique distincte doit rester comptabilisable séparément. |

Ces scénarios devront être exécutés avant d'affirmer la fiabilité du cycle Achats. Les tests de correction financière devront également vérifier qu'une modification documentaire ne génère pas, par elle-même, de mouvement stock. Les tests T11 et T12 supposent une identité stable de l'opération physique; le choix du contrat de clé d'idempotence et son traitement en concurrence restent à définir et valider avant implémentation. Les tests d'accessibilité T10 couvrent les points d'entrée connus dans le périmètre testé, mais ne remplacent pas la qualification des consommateurs externes ni les preuves runtime.

## 7. Décisions métier ouvertes avant implémentation

Les points ci-dessous sont à décider par les responsables métier/techniques compétents. La matrice ne choisit pas les règles à leur place.

### 7.1 Identité et idempotence d'une réception

- Définir comment une opération physique de réception reçoit une identité stable à travers les nouvelles tentatives.
- Décider le résultat d'une répétition avec le même identifiant et une charge utile identique, puis le traitement d'un identifiant réutilisé avec une quantité, un produit ou une ligne différents.
- Définir la garantie d'unicité persistée qui empêche deux requêtes concurrentes de créer deux mouvements pour la même opération logique.
- Spécifier les résultats après échec avant écriture, échec après écriture, transaction annulée ou réponse perdue, afin qu'une reprise ne duplique ni la progression de réception ni le mouvement.
- Distinguer une répétition technique d'une nouvelle réception physique légitime, qui doit pouvoir être enregistrée séparément.

### 7.2 Invariants du rapprochement documentaire

- Définir les conditions et tolérances d'un rapprochement complet entre quantités commandées, réceptionnées, refusées/endommagées et facturées, ainsi que les écarts qui exigent une revue.
- Définir le traitement des réceptions et facturations partielles, des lignes réparties sur plusieurs commandes, et des éventuels documents financiers couvrant plusieurs commandes.
- Préciser quelles entités et quantités constituent la source de vérité du rapprochement; une quantité réceptionnée déclarée et un mouvement stock persisté restent des preuves distinctes.
- Définir les transitions de statut du rapprochement, leur traçabilité et la possibilité de révision après correction financière ou physique.

### 7.3 Autorisation et preuve pour l'historique

- Désigner les rôles habilités à autoriser une correction physique historique et la séparation des responsabilités attendue.
- Définir les preuves minimales exigées (mouvement source, opérations ultérieures, quantité encore justifiée, motif, documents associés) et les circonstances où elles sont insuffisantes.
- Définir la procédure de revue et de consignation d'une décision lorsque l'historique est incomplet, contradictoire ou ambigu; aucune compensation automatique ne découle de la seule identification d'un mouvement.
- Définir un critère de bascule durable et auditable qui classe aussi les factures importées, migrées et de provenance inconnue; la date seule n'est pas présumée suffisante.

## 8. Gouvernance et séquence

Préparer les arbitrages métier dans cet ordre, sans préjuger de leurs résultats :

1. **§7.1 — Identité et idempotence des réceptions**, pour garantir qu'un rejeu ou des requêtes concurrentes sur une même opération physique ne produisent pas de double mouvement.
2. **§7.2 — Invariants du rapprochement documentaire**, notamment réceptions partielles, écarts, quantités refusées/endommagées et factures couvrant plusieurs commandes.
3. **§7.3 — Historique et bascule**, notamment autorisations de correction, preuves requises et classement durable des factures anciennes, importées ou ambiguës.

Après arbitrage explicite des décisions métier :

4. Qualifier les points d'entrée REST, historiques et externes, en séparant les preuves CODE, TEST, RUNTIME et données.
5. Établir les tests de caractérisation de l'ancien comportement et finaliser les tests d'acceptation selon les décisions approuvées.
6. Exécuter et analyser les tests avant toute modification de code ou de données.

Les changements ultérieurs du cycle Achats devront préserver explicitement les flux de ventes et de retours clients; leur non-régression doit être couverte par ACH-T09 et les tests correspondants. Cette séquence est un ordre de préparation et de validation, pas une autorisation d'implémentation.

**État de preuve de cette matrice :** CODE/TEST = constats statiques seulement; TEST EXÉCUTÉ = aucun dans cette passe; RUNTIME = non observé; bases déployées et consommateurs externes = non qualifiés. L'approbation du principe métier ne constitue pas une validation de conformité ni une autorisation d'implémentation; les décisions détaillées restent en attente.
