# MyStocky — registre consolidé candidat des décisions métier et propositions

> **Statut : BROUILLON NON OFFICIEL — À SOUMETTRE À VALIDATION MÉTIER ET DE GOUVERNANCE**  
> **Date de consolidation : 2026-10-18**  
> Ce document regroupe les décisions, propositions, questions ouvertes, écarts de conformité et gates techniques relevés dans l'audit transversal existant et les échanges ACH-01/ACH-02. Il ne ratifie aucune proposition, ne remplace pas encore les documents sources et n'autorise aucune modification du runtime ou des données.

## 1. Mode de lecture et statuts

Pour chaque domaine, distinguer :

1. **Règle approuvée ou contrat à préserver** : décision dont la source indique une approbation ou un statut final dans son périmètre. La reprise dans ce brouillon ne l'étend pas.
2. **Question métier ouverte** : choix qui exige un arbitrage explicite.
3. **Écart code/règle** : différence observée statiquement entre la règle documentée et le code. Un écart n'est pas une nouvelle décision métier.
4. **Gate technique** : preuve ou approbation technique nécessaire à l'intégration ou au déploiement. Un contrat métier approuvé ne lève pas automatiquement ce gate.

Les statuts proposés pour le futur registre sont :

- **APPROUVÉE — GELÉE** : décision explicitement approuvée par les responsables compétents, avec périmètre et version définis.
- **À ARBITRER** : question de décision métier sans choix ratifié.
- **PROPOSITION** : option ou formulation soumise à examen; non contraignante.
- **COMPORTEMENT EXISTANT NON APPROUVÉ** : fait observé dans le code ou les données, sans preuve d'approbation métier.
- **CONTRADICTION DÉTECTÉE** : incompatibilité à clarifier entre sources ou entre contrat et implémentation.

Une suite de tests, du code présent, un document non suivi ou le mot « FINAL » isolé ne suffisent pas à prouver une approbation pour tout le produit. Les preuves d'audit sont qualifiées ci-après comme **DOC** (règle écrite), **CODE** (inspection statique), **TEST** (test référencé ou exécuté), **RUNTIME** (exécution établie) et **DONNÉES** (état de données examiné).

## 2. Registre consolidé candidat

| ID candidat | Domaine / statut du constat | Règle approuvée à préserver | Question métier ouverte | Écart CODE / documentaire constaté | Gate technique |
|---|---|---|---|---|---|
| GOV-01 | Gouvernance — **PROPOSITION** | Préserver les décisions approuvées et leur historique. | Quel est le propriétaire du registre central, quelles autorités approuvent et quelle version produit est couverte? | Sources réparties entre ADR, audits, RECON UX et registres spécialisés; plusieurs documents non suivis et des collisions de numéros existent. | Définir autorité, périmètre, approbateurs et liens de preuve avant publication comme référentiel officiel. |
| STOCK-LOC-01 | Emplacements — source marquée **FINAL** | ADR-007 v2 : warehouse unique SMP Lite; modèle d'emplacements hiérarchisé; création et codes contrôlés côté backend. V2 supersède v1.1. | Compatibilité des bridges, données et clients historiques; rattachement des anciens gels UI aux versions produit. Le modèle cible n'est pas à rouvrir. | Des références historiques ou bridges peuvent encore exister; leur présence ne révoque pas la règle. | Inventaire des consommateurs et validation de compatibilité avant retrait de tout bridge ou transition. |
| STOCK-LEDGER-01 | Historique et solde — **AMBIGUÏTÉ DOCUMENTAIRE** | Distinguer le journal des mouvements et l'état courant du solde; ADR-007 v2 indique `StockBalanceJpa` comme source de vérité du solde. | Le ledger est-il l'autorité des faits de changement et le solde la projection reconstruisible, ou l'une des sources a-t-elle une autre portée? | Architecture RC2 décrit le Stock Ledger Pattern et qualifie le ledger de journal métier; ADR-007 v2 qualifie `StockBalanceJpa` de source de vérité. Le vocabulaire mérite clarification, sans conclure à un défaut runtime. | Établir les invariants, la reconstruction/réconciliation et les preuves de cohérence avant changement de persistance. |
| UNIT-PACK-01 | Conditionnements — contrat UX indiqué **VALIDÉ** | RECON_CONDITIONNEMENT_V1 : relation parent → enfant, facteur entier strictement positif, « 1 parent = n enfants ». Préserver ce contrat dans son périmètre. | Quelle représentation des unités est canonique? Quel est le sens de `products.unit_system`? | La règle UX du facteur ne ratifie pas l'autorité des représentations proposées dans ADR-011; JSON, `base_unit`, `unit_system`, `product_units` et `unit_conversion_rules` coexistent. | Ratification distincte du modèle de représentation, inventaire des lecteurs/écrivains/données, tests avant migration ou changement de fallback. |
| UNIT-HIST-01 | Unités historiques — **À ARBITRER** | Les unités et quantités consignées dans les mouvements et soldes historiques doivent être préservées; pas de conversion implicite sur la seule base de l'unité courante. | Changement d'unité de base, conversions prouvées, conflit de données, snapshot des facteurs et procédure de réparation. | ADR-011 est PROPOSÉ; S18.10 indique qu'aucune dépréciation n'est autorisée sans qualifier les consommateurs externes. | Qualifier toutes les voies d'écriture, les données et les consommateurs; plan de compatibilité et preuves de non-réécriture avant migration. |
| MONEY-01 | Contrat monétaire/fiscal — **APPROUVÉ / AMENDÉ selon ADR-010** | Devise opérationnelle de société; prix achat de référence HT et vente de référence TTC; `NULL` distinct de zéro; préserver les snapshots historiques; détails de taxe et précision selon ADR-010, D2 amendé le 2026-10-09. | Les remises décrites dans les artefacts S20 constituent une question séparée; leur présence ne les ratifie pas. | S19.3 contient une formulation antérieure des bases de prix. D'après ADR-010 amendé, elle est remplacée et doit être reliée comme source supersédée, non remise en arbitrage. | ADR-010 distingue contrat et intégration : la preuve de précision/round-trip et la compatibilité restent des gates techniques. |
| MONEY-02 | Adoption Money v2 — **GATE TECHNIQUE NON LEVÉ dans les sources** | Le contrat ratifié n'autorise pas à lui seul la mise en service de Money v2. | Provenance/statut des modifications Money v2 du worktree et autorisation explicite d'intégration/déploiement. | Contrôleur, service, migrations V29/V30 et tests sont présents dans le worktree alors qu'ADR-010 indique intégration opérationnelle non autorisée et preuve de précision en attente. La présence des tests ne prouve pas leur exécution ni la conformité complète. | Établir provenance, réussir le gate de précision, la validation API/persistance et la compatibilité des données; obtenir une autorisation distincte. |
| BUY-01 / ACH-01 | Facture fournisseur / stock — principe **APPROUVÉ**; ACH-01 **PROPOSITION À VALIDER** pour ses précisions | Une facture financière ACHAT ne crée ni ne retire de stock. Création, validation, paiement ou annulation ne sont pas des opérations physiques. Réception acceptée, retour fournisseur et correction physique distincte relèvent d'opérations traçables propres. | La proposition ACH-01 précise le reliquat ouvert et sa clôture; autorité, motifs et conditions de clôture restent à décider. | La matrice achats décrit des chemins hérités qui synchronisent le stock à la création/validation ou annulation d'une facture ACHAT. C'est un écart à la règle approuvée, pas une raison de rouvrir le principe. Tests qui affirment l'ancien comportement sont des éléments de test, pas des décisions. | Définir et approuver la transition des historiques; faire des tests d'acceptation alignés sur le principe; ne pas compenser automatiquement les anciens dossiers ambigus. |
| BUY-02 / ACH-02 | Rejeu/correction de réception — **PROPOSITION NON APPROUVÉE** | Aucune règle détaillée d'idempotence ou de correction n'est déclarée approuvée par ce registre. | Identité durable, rejeu identique/divergent, recherche d'état après résultat incertain, correction distincte, autorisation, délai, stock déjà consommé et période clôturée. | Le flux connu ne démontre pas d'identité durable de réception. Une preuve de rollback SQLite antérieure ne démontre ni le rejeu ni la concurrence en production. | Décisions métier validées, stockage et transactions cibles établis, tests de répétition/concurrence/échec exécutés avant intégration. |
| BUY-03 | Rapprochement achats — **À ARBITRER** | Une quantité facturée ou déclarée reçue ne prouve pas seule un mouvement physique ou un rapprochement documentaire. | Rapprochement commande/facture/réception, sur-réception, écarts, reliquat, retours et annulations. | Des comportements existent dans le code, mais le registre indique des règles détaillées incomplètes et des preuves de test non exécutées dans l'audit courant. | Établir les états et liens persistants, puis couvrir le cycle financier et physique séparément. |
| INVENTORY-01 | Sessions d'inventaire — ADR-008 **FINAL**; conformité à qualifier | Snapshot, états et corrections associées à l'approbation selon ADR-008. Ne pas rouvrir la règle sur la base d'un écart d'implémentation. | Existe-t-il un autre chemin d'application des corrections, ou le raccordement à l'approbation est-il incomplet? C'est d'abord une question de diagnostic technique. | Le contrôleur/use case inspecté approuve et sauvegarde; `SessionAdjustmentService` est séparé et aucun appel depuis ce chemin n'a été trouvé. Ce constat statique n'établit pas le comportement de toutes les configurations runtime. | Tracer tous les call sites, la transaction et les configurations; vérifier le parcours jusqu'aux mouvements. Si défaut confirmé, corriger la conformité et tester erreurs/rejeux. |
| SALES-01 | Vente/paiement/retour — **COMPORTEMENT EXISTANT NON APPROUVÉ** pour le déclencheur de stock | Aucune nouvelle règle n'est déduite du comportement observé. | Déclencheur de sortie physique; paiements partiels; retour, remboursement, annulation et reprise. | Le code déclenche actuellement une sortie de vente au premier paiement et possède des traitements de retour/annulation; cela ne ratifie pas la politique. | Après arbitrage, tester toutes les transitions dans une configuration de persistance représentative. |
| TRANSFER-01 | Transferts — **COMPORTEMENT EXISTANT NON APPROUVÉ** comme politique générale | ADR-003 backend-first s'applique à la sécurité; elle ne spécifie pas la politique métier de transfert/rejeu. | Clé/fingerprint, concurrence, échec entre OUT et IN, reprise/compensation et annulation. | `ImmediateTransferUseCase` contient une request key et écrit des mouvements directionnels; cela n'établit pas une décision générale approuvée ni l'atomicité déployée. | Établir transaction réelle et cohérence des mouvements; tests de panne entre écritures, rejeu, concurrence et reprise. |
| OFFLINE-01 | Offline — **CONTRADICTION DOC/CODE À QUALIFIER** | Aucun périmètre plus large que celui approuvé et documenté n'est inféré. | Endpoints admissibles, ordre, TTL, archivage 4xx, conflits, rejeu, annulation et sémantique de HTTP 202. | La documentation vise les opérations stock; l'intercepteur statique peut mettre en queue plus largement les mutations `/api/`. Il transmet une clé existante mais n'en crée pas. | Définir un contrat par route et tester le replay; distinguer « mis en queue » d'une opération métier accomplie. |
| SEC-01 | Sécurité — principe **ACCEPTÉ selon ADR-003** | La sécurité est backend-first; masquer une fonction dans l'UI n'autorise ni ne protège l'accès API. | Matrice exhaustive des droits par action/rôle/ressource; la matrice UI ne prouve pas la protection de chaque endpoint. | `SecurityConfig` et `UserRole` sont des implémentations; elles ne constituent pas une preuve exhaustive de couverture. | Tests HTTP d'accès autorisé/interdit par route sensible et revue des chemins/configurations de déploiement. |
| GOV-02 | Identifiants et autorité documentaire — **CONTRADICTION DÉTECTÉE** | Préserver les décisions normatives, en citant leur version et leur périmètre. | Quel namespace global attribuer aux ADR et qui tranche les conflits? | Deux documents ADR-005 existent dans des répertoires distincts; plusieurs familles de numérotation coexistent. | Utiliser chemin/namespace/version jusqu'à la résolution; définir l'index et les règles de supersession. |

## 3. Décisions et contrats existants à préserver

Cette liste rapporte le statut indiqué par les sources examinées; elle ne réapprouve ni n'étend leur portée.

1. **Facture fournisseur sans effet de stock** — principe approuvé par la [matrice de transition achats](PURCHASE_INVOICE_STOCK_TRANSITION_MATRIX.md). La transition des historiques reste ouverte.
2. **Contrat monétaire/fiscal** — ADR-010 approuvé et D2 amendé le 2026-10-09; gate de précision/intégration distinct.
3. **Warehouse et emplacements** — ADR-007 v2 marqué FINAL et supersédant v1.1.
4. **Conditionnement** — RECON UX de conditionnement indiquant le facteur entier positif parent → enfant comme validé. Cela ne ratifie pas la source canonique de toutes les représentations historiques.
5. **Session d'inventaire** — ADR-008 marqué FINAL; l'écart éventuel de réalisation est à qualifier comme conformité, non comme réouverture de la règle.
6. **Sécurité backend-first** — ADR-003 marqué ACCEPTÉ; l'UI n'est pas l'autorité d'accès aux données.
7. **Décisions Architecture RC2 marquées ACCEPTED** — à préserver dans leur portée/version, sous réserve de résoudre les ambigüités de numérotation et de vocabulaire.

## 4. Contradictions documentaires et écarts à résoudre

| Point | Qualification | Traitement candidat |
|---|---|---|
| S19.3 vs D2 amendé d'ADR-010 | Texte antérieur supersédé selon ADR-010; pas un nouvel arbitrage métier. | Marquer le statut supersédé et référencer l'amendement. |
| Chemins ACHAT qui écrivent le stock | Écart de conformité au principe approuvé. | Arbitrer seulement le classement et la transition des données historiques, pas le principe. |
| Money v2 présent dans le worktree vs gate ADR-010 | Contrat métier et autorisation technique sont deux choses distinctes. | Établir provenance et approbation; ne pas déployer avant la preuve technique et l'autorisation. |
| ADR-008 vs raccordement des corrections | Écart statique à qualifier; pas encore une preuve d'absence runtime. | Tracer les chemins complets avant de corriger ou d'affirmer une non-conformité runtime. |
| Contrat UX conditionnement vs ADR-011 | La règle du facteur est indiquée validée; l'autorité des représentations est encore proposée. | Préserver le premier contrat et traiter séparément la question des représentations. |
| Stock Ledger vs solde source de vérité | Ambiguïté de définition/périmètre des termes. | Préciser journal historique, solde courant et reconstruction. |
| Documentation offline vs intercepteur | Périmètre documentaire plus restreint que le périmètre statique du code. | Décider les routes admissibles et le contrat de replay. |
| ADR-007 v1/v2 et anciens gels UI | V2 indique explicitement qu'il supersède v1; les gels peuvent relever de versions différentes. | Associer chaque règle à une version produit. |
| Numéros ADR réutilisés | Collision de numéros, notamment ADR-005 dans deux répertoires. | Référencer par chemin, namespace et version jusqu'à normalisation. |
| Documents non suivis et provenance | Le worktree comprend des sources non suivies ou modifiées, dont des documents de décision et fichiers Money v2. | Faire établir origine, propriétaire et autorité avant de les intégrer au corpus officiel. |

## 5. Fiches d'arbitrage priorisées

Les fiches ci-dessous ne réouvrent pas les règles identifiées comme déjà approuvées. Toute recommandation est une **proposition non approuvée**.

### A1 — Transition des factures ACHAT historiques

1. **Question :** comment classifier les factures historiques/importées/inconnues et traiter leurs effets historiques sans annuler à tort un mouvement physique?
2. **Faits :** principe sans effet stock approuvé; des chemins hérités écrivent des mouvements; la facture ou la quantité déclarée ne prouve pas la réception physique.
3. **Options :** classification persistante par version/provenance; transition datée avec règle d'import; revue/quarantaine des cas non attribuables. Aucune option ne remet le principe en débat.
4. **Proposition non approuvée :** absence de compensation automatique lorsque la preuve du mouvement réel est insuffisante.
5. **Critères :** facture financière du contrat cible sans mouvement; réception/retour séparés; chaque historique classé; cas ambigus sans compensation automatique.
6. **Dépendances :** ACH-02, rapprochement commande/facture/réception, import et données historiques.
7. **Conséquences :** services/processeurs et anciens tests concernés; classification et compatibilité des dossiers persistés à définir avant changement.

### A2 — ACH-01 : reliquat et clôture

1. **Question :** comment définir le reliquat ouvert et qui peut l'annuler ou le clôturer, pour quels motifs et avec quelles conséquences?
2. **Faits :** le principe facture≠stock est approuvé; la matrice achats maintient les décisions détaillées ouvertes. La formulation ACH-01 proposée précise qu'une facture de 100 unités ne justifie pas une entrée de 100 si seulement 80 ont été physiquement reçues.
3. **Options :** maintenir le reliquat jusqu'à réception; permettre annulation explicite de la quantité restante; autoriser une clôture sous contrôle, avec motif, acteur et historique. Les conséquences sur commande, facture et réception doivent être différenciées.
4. **Proposition non approuvée :** conserver le reliquat ouvert tant qu'il n'est ni reçu ni explicitement annulé/clôturé par un rôle autorisé.
5. **Critères :** scénario 80 reçues/20 restantes; absence de mouvement pour les 20 non reçues; clôture traçable et sans effet stock; aucune clôture implicite du fait du paiement ou de la validation facture.
6. **Dépendances :** A1, ACH-02, règles de commande et rapprochement.
7. **Conséquences :** statuts/règles du domaine achat, données de reliquat, droits et compatibilité des parcours utilisateurs.

### A3 — ACH-02 : rejeu et correction d'une réception

1. **Question :** comment identifier/rejouer une réception incertaine et comment corriger une réception erronée sans réécrire l'historique?
2. **Faits :** le texte ACH-02 soumis est **PROPOSITION NON APPROUVÉE**. Il distingue enregistrement initial, rejeu et correction comme opérations séparées.
3. **Options :** rejeu identique retournant le résultat initial; rejet d'un contenu divergent sous la même identité; consultation d'état après timeout; correction par nouvelle opération liée avec mouvement compensateur. L'autorisation et le délai de correction restent distincts.
4. **Proposition non approuvée :** rejeu identique sans second mouvement; rejeu divergent refusé; correction liée, motivée et traçable, avec identité distincte; examen métier au cas par cas après consommation/clôture/inventaire jusqu'à définition de règles plus précises.
5. **Critères :** timeout post-commit consultable; un seul mouvement par opération; divergence détectée; correction et rejeu de correction sans double effet; impacts aval (consommation, inventaire, clôture) explicitement évalués.
6. **Dépendances :** A1/A2, identité stable de ligne, permissions, concurrence et transactions.
7. **Conséquences :** API, modèles de réception/correction, journal persistant, mouvements et clients offline; aucun code d'idempotence autorisé par la seule proposition.

### A4 — Autorité et historique des unités

1. **Question :** quelle représentation fait autorité, que signifie `unit_system`, et quelle réponse donner aux divergences sans reconstituer implicitement des données?
2. **Faits :** règle de conditionnement parent/enfant et facteur entier positif indiquée validée; ADR-011 reste proposé; S18.10 interdit la dépréciation tant que les consommateurs ne sont pas qualifiés.
3. **Options :** ratifier une représentation canonique et ses projections; rejeter les incohérences; migration/réparation contrôlée après inventaire des consommateurs.
4. **Proposition non approuvée :** préserver l'historique, ne pas convertir ou déprécier automatiquement.
5. **Critères :** D1–D6 explicitement décidés; divergences détectables sans mutation; voies d'écriture et consommateurs identifiés; mouvements historiques inchangés.
6. **Dépendances :** conditionnements, stock, réceptions, inventaires, intégrations et données importées.
7. **Conséquences :** modèle, mappers, API, migrations éventuelles et clients externes.

### A5 — Gate technique Money v2

1. **Question :** quelles preuves autorisent l'intégration opérationnelle du contrat Money v2 déjà ratifié?
2. **Faits :** ADR-010 approuve le contrat mais signale la preuve technique de précision en attente et l'intégration opérationnelle non autorisée; des fichiers Money v2 sont présents dans le worktree.
3. **Options :** maintenir le gate fermé; autoriser un périmètre ciblé après preuves; transition versionnée avec lecture des données legacy.
4. **Proposition non approuvée :** aucun déploiement avant la preuve et la clarification de provenance/approbation.
5. **Critères :** round-trip exact par devise/échelle; `NULL`/zéro; fiscalité, historique, tests de persistance/API/migrations; compatibilité et plan de retour arrière; approbation de déploiement.
6. **Dépendances :** ADR-010, S19, données, clients; remises S20 séparées.
7. **Conséquences :** endpoints et colonnes persistantes, migration et déploiement frontend/backend.

### A6 — Conformité d'ADR-008

1. **Question :** l'application des corrections est-elle raccordée ailleurs, ou l'approbation inspectée est-elle incomplète?
2. **Faits :** ADR-008 final associe les corrections à l'approbation; le chemin inspecté approuve/sauvegarde; un service de correction existe séparément, sans appel trouvé depuis ce chemin.
3. **Options :** call site alternatif à documenter; wiring manquant; autre configuration à établir. Ce sont des hypothèses de diagnostic, pas des règles métier concurrentes.
4. **Proposition non approuvée :** ne pas modifier avant traçage exhaustif des chemins et transactions.
5. **Critères :** flux endpoint→état→mouvements prouvé; succès/échec/rejeu/redémarrage cohérents; résultat conforme à ADR-008.
6. **Dépendances :** transaction, writer stock, garde d'idempotence et états d'inventaire.
7. **Conséquences :** risque de session approuvée sans correction ou de double correction; ne pas rejouer de données historiques avant diagnostic.

### A7 — Vente, paiement, retour, annulation

1. **Question :** quel acte déclenche la sortie physique d'une vente et comment traiter retours/remboursements et reprises?
2. **Faits :** le code déclenche une sortie au premier paiement; cela est un comportement existant, pas une règle métier ratifiée par le présent audit.
3. **Options :** sortie à validation; sortie au premier paiement; réservation puis sortie; acte physique distinct.
4. **Proposition non approuvée :** aucune option choisie.
5. **Critères :** matrice paiement partiel/complet, retry, retours partiels/totaux, annulation/remboursement et mouvements attendus.
6. **Dépendances :** POS, paiement, fiscalité, retours, stock et offline.
7. **Conséquences :** processeurs, historique, API et cohérence financière/stock.

### A8 — Offline, queue et replay

1. **Question :** quelles mutations sont admissibles hors ligne et quelle garantie représente HTTP 202?
2. **Faits :** documentation centrée sur stock; intercepteur plus large; clé existante transmise, sans création par l'intercepteur.
3. **Options :** allowlist route par route; queue uniquement pour les API ayant un contrat de replay; refuser les mutations non rejouables.
4. **Proposition non approuvée :** ne pas élargir la queue au-delà du périmètre documenté avant décision.
5. **Critères :** endpoints, ordre, TTL, 4xx, conflits et retries documentés; 202 signifie mise en queue, pas succès métier; redémarrage et reprise testés.
6. **Dépendances :** ACH-02, vente, achats, permissions, APIs backend.
7. **Conséquences :** intercepteur, queue Electron, messages utilisateur et mutations déjà en attente.

### A9 — Transferts et permissions

1. **Question :** comment garantir les mouvements OUT/IN et définir les droits effectifs par action?
2. **Faits :** logique de clé et écritures directionnelles existent; ADR-003 impose une sécurité backend-first; l'exhaustivité des permissions n'est pas établie par cet audit.
3. **Options :** transaction atomique si réellement partagée; journal durable avec reprise/compensation; matrice explicite par rôle/ressource.
4. **Proposition non approuvée :** ne pas considérer l'implémentation actuelle comme contrat sans preuve de panne/reprise et de contrôle d'accès.
5. **Critères :** pas de perte/double mouvement en retry/concurrence; tests d'accès HTTP autorisés/refusés sur toutes routes sensibles.
6. **Dépendances :** offline, ACH-02, stockage, modèle d'emplacement et rôles.
7. **Conséquences :** mouvements, opérations, autorisations, clients et historiques.

## 6. Sources consolidées et provenance

Les sources restent en place; ce document les référence sans les modifier ni les remplacer.

- Achats : [matrice facture-stock](PURCHASE_INVOICE_STOCK_TRANSITION_MATRIX.md), [journal d'idempotence](PURCHASE_RECEIPT_IDEMPOTENCY_DECISION_LOG.md), [brief d'idempotence](PURCHASE_RECEIPT_IDEMPOTENCY_DECISION_BRIEF.md).
- Unités : [ADR-011](../architecture/ADR/ADR-011-product-unit-hierarchy-contract.md), [S18.5](../architecture/S18.5_UNIT_DECISION_MATRIX.md), [S18.10](../architecture/S18.10_LEGACY_REPRESENTATION_EXIT_GATE.md), RECON UX de conditionnement dans `MyStocky/docs/ux/RECON_CONDITIONNEMENT_V1.md`.
- Finance : [ADR-010](../architecture/ADR/ADR-010-currency-tax-pricing-contract.md), [S19.3](../architecture/ADR/S19.3-decision-validation-gate.md), sources S20 Money/remises.
- Stock/inventaire : [ADR-007 v2](../architecture/ADR/ADR-007-warehouse-inventory-model-v2.md), [ADR-008](../architecture/ADR/ADR-008-inventory-session-model.md), [architecture RC2](../architecture/ARCHITECTURE_DECISIONS_RC2.md).
- Sécurité : ADR-003 et configuration backend `SecurityConfig`.
- Offline : `MyStocky/docs/OFFLINE_MODE.md` et `MyStocky/src/app/core/http/offline-queue.interceptor.ts`.

Les sources ACH-01/ACH-02 et plusieurs éléments S20/ADR sont des fichiers non suivis selon l'état Git relevé antérieurement; leurs auteurs et approbations doivent être établis. Il existe aussi des collisions de numéros ADR, dont deux documents ADR-005 distincts. Jusqu'à résolution, citer les sources par chemin, version et statut, jamais par numéro seul. La provenance des changements préexistants du dépôt n'est pas attribuée par ce registre.

## 7. Avis de revue et ordre de préparation

La revue du registre consolidé est **favorable à la poursuite de la consolidation documentaire**, sans approbation globale du registre et sans autorisation d'intégration technique. Cet avis confirme les garde-fous suivants :

- préserver la distinction entre règle approuvée, question ouverte, comportement existant, écart de conformité et gate technique;
- interpréter tout statut FINAL dans le périmètre et la version de sa source;
- ne pas déduire l'approbation métier du code ou des tests;
- garder ACH-01 et ACH-02 au statut de propositions non approuvées, et ne pas transformer leur examen en autorisation de changer les processeurs ACHAT;
- maintenir ADR-011 au statut PROPOSÉ; la règle UX des conditionnements ne ratifie pas la source canonique ni le traitement des représentations historiques;
- séparer l'approbation métier du feu vert technique Money v2, des migrations et du déploiement.

Ordre de traitement proposé, sous réserve des dépendances du registre :

1. **Gouvernance et provenance** : nommer propriétaires/approbateurs, préciser les versions produit, qualifier les chemins, statuts et preuves d'approbation des sources; encadrer les fichiers non suivis et les collisions ADR.
2. **Préservation des décisions existantes** : confirmer périmètre et référence normative des contrats déjà approuvés; consigner séparément les écarts à diagnostiquer, sans rouvrir le principe facture fournisseur ≠ stock.
3. **Arbitrages métier** : soumettre séparément chaque question ouverte, y compris reliquat/clôture, identité/rejeu/correction de réception, unités historiques, vente et offline; enregistrer les options, décideur, approbateur et critères.
4. **Gates techniques** : définir puis vérifier les preuves propres à chaque changement, notamment compatibilité, données historiques, transactions, reprise/idempotence, précision Money et effets externes. Un gate levé n'est pas une autorisation générale de déploiement.

Les travaux sur les historiques d'achat ne doivent entraîner aucune compensation automatique. Le gate Money v2 reste distinct du contrat monétaire approuvé. La qualification des lecteurs, écrivains, consommateurs externes et données historiques précède toute dépréciation d'unités.

**Décision immédiate proposée :** poursuivre la consolidation documentaire tout en gardant ce registre brouillon non officiel. La validation officielle, les arbitrages métier et les autorisations techniques demeurent séparés et en attente.

## 8. Modèle de gouvernance proposé pour l'index central

1. **Un point d'entrée unique** : après validation, ce registre peut devenir l'index central des décisions et propositions; les registres spécialisés existants restent liés comme sources de détail. Ne pas entretenir deux textes normatifs concurrents.
2. **Métadonnées obligatoires par décision** : ID namespacé stable, domaine, formulation testable, statut, périmètre/version produit, responsable métier, approbateur, responsable technique, date et historique des amendements.
3. **Quatre champs séparés** : décision approuvée; question ouverte; écart code/règle; gate technique/déploiement. Ajouter les preuves et leurs limites, en qualifiant DOC, CODE, TEST, RUNTIME et DONNÉES.
4. **Propositions non normatives** : options, recommandation éventuelle, conséquences, critères d'acceptation, dépendances, risques historiques et compatibilité. Une proposition change de statut uniquement après approbation explicite enregistrée.
5. **Versionnement et supersession** : tout amendement indique la décision remplacée, la portée, les consommateurs concernés, les données à préserver et la transition; l'historique reste consultable.
6. **Séparation des gates** : approbation métier, conformité/validation technique, puis autorisation de déploiement sont des jalons distincts.
7. **Résolution des identifiants** : attribuer namespaces/IDs globaux, préserver les numéros existants comme alias et enregistrer les collisions.
8. **Validation de ce document** : confirmer son emplacement, son statut futur (brouillon ou référentiel officiel), les propriétaires et approbateurs, puis approuver les décisions une par une. Sa création comme brouillon ne gèle aucune règle.

## 9. Limites de preuve

- Le présent registre réutilise l'audit transversal existant; il ne prétend pas être une réinspection exhaustive de tous les modules ni de toutes les configurations.
- **CODE** : observations statiques rapportées dans l'audit précédent; elles ne prouvent pas toutes les voies runtime.
- **TEST** : aucun test n'a été lancé pour produire ce document. Des tests ciblés antérieurs ont été rapportés, mais ne valent ni ratification ni preuve universelle.
- **RUNTIME** : aucun déploiement ou processus actif n'est qualifié par ce document.
- **DONNÉES** : les historiques ambigus ne sont pas reclassifiés ou compensés par ce document.
- L'état Git était déjà sale; les changements préexistants ne sont pas attribués à la création de ce brouillon.

**Arrêt :** document candidat consolidé pour examen. Aucune décision n'est gelée par sa simple présence ici; aucune intégration ou modification métier n'est autorisée par ce brouillon.
