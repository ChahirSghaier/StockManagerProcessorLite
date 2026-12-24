# RECON CHANTIER E — Location Composition & Setup Initialization (V1)

Date : 2026-08-13
Statut : **E0/E1 réalisés — socle E commité (`611578b`)**
Contrat : ADR-005 (Invariants 1-9), commits L-F backend A/B→E/V12

## 1. Contexte

Chantier E : stabiliser le contrat architectural de composition des localisations
(MAGASIN root / DOMICILE hors arbre / RAYON enfant de MAGASIN), l'initialisation
idempotente (`ensureDefaultLocations`), le wizard (section Emplacements), la policy
unique, le runtime et l'UX frontend.

**Règle posée par l'utilisateur avant toute modification** : E0 d'abord —
`git status`, `git diff` complet, inventaire des 30 fichiers modifiés + 16 untracked,
séparation stricte WIP utilisateur / chantier E, aucun reset/stash/checkout destructif.

## 2. État des repos

| Repo | HEAD | WT |
|---|---|---|
| `MyStocky_backend` | `b59225a` (chantier D gelé) | 30 fichiers modifiés, 16 untracked |
| `SMP Lite` (frontend) | `f197daf` (post-L1..L4 recert) | 2 gitlinks périmés, 2 docs modifiés, 2 untracked |

## 3. Contrat déjà commité (≈90 % du backend E)

- `LocationFactory` : `createSystemRoot` restreint à `STORE`/`HOME` (:20), label
  « Domicile » (:73), `order=103` (:82) — **référence `HOME` qui n'existe qu'en WIP**.
- `SetupBootstrapService.ensureDefaultLocations()` (:369) : création/normalisation
  idempotente de `MAGASIN` (STORE/ROOT) + `DOMICILE` (HOME/ROOT), normalisation des
  DOMICILE legacy (:392-407), appelé depuis le bootstrap (:221, état canonique).
- `LocationHierarchyPolicy` (commit `c202e86`, L-F A/B) : « enforce Location Composition
  Contract — STORE parent only for children, HOME cannot have children », avec
  `validateForCreate` et `validateParentChange`.
- `StockLocationPolicy`, `DefaultLocationResolver`, `SalesStockLocationResolver`.
- Tests commités : `LocationFactoryTest`, `LocationFactoryIntegrationTest`,
  `SetupBootstrapServiceTest`, `StockLocationPolicyTest`, `DefaultLocationResolverTest`,
  `SalesStockLocationResolverTest`.
- Frontend Angular : wizard 3 étapes (Boutique / Administrateur / Résumé — **aucune
  section Emplacements**), `location.store`/`location.service`, pages
  `stock-location-config`/`stock-location-detail`, `default-location.service`,
  `setup.repository`, modèles générés `location-kind`/`location-type`/`setup-step`.

## 4. Inventaire WIP backend — 30 M + 16 ??

### 4.1 Fichiers chantier E (6 main + 3 tests M + 2 tests ??)

| Fichier | Diff | Note |
|---|---|---|
| `domain/location/LocationType.java` | **+1 ligne : `HOME`** | Pièce manquante : `LocationFactory` :20/73/82 et `SetupBootstrapService` :392/394/405 référencent `HOME` → HEAD ne compile pas sans ce WIP |
| `services/stock/migration/StockLocationHierarchyMigrationService.java` | case `HOME → analyzeStore` ; `runMigration` → `@Transactional(readOnly=true)` déléguant à `runDryRun` (write DISABLED, log « DIAGNOSTIC tool ») | -74 lignes de logique d'écriture |
| `dto/stock/TransferRequest.java` | `from/toLocationId` → `from/toLocationCode` | Renommage ADR-005 v1.2 (écart S10) |
| `services/stock/StockTransferService.java` | getters alignés sur le renommage | idem |
| `domain/stock/application/StockQueryService.java` | package `query` → `application` (1 ligne) | |
| `services/produit/StockLocationAdminService.java` | + injection `LocationHierarchyPolicy`, `validateParentChange` sur PATCH parent (:180-183) | Validation hiérarchique sur PATCH — ADR-005 v1.2 |
| `StockLocationAdminServiceTest` (M, +56) | tests validation PATCH | E |
| `AdminTransferControllerHttpTest` (M), `TransferServiceTest` (M, 20) | alignés sur renommage codes | E |
| `services/stock/LocationHierarchyPolicyTest` (??, 200 l) | matrice `validateForCreate` : ROOT libre ; DEPARTMENT/STORAGE_AREA interdits sans parent ; ROOT→ROOT interdit ; chaîne Magasin→Rayon→Sous-Rayon→Réserve ; anti-cycle | E |
| `services/SetupIdempotencyTest` (??, 73 l) | `ensureDefaultLocations()` ×3 → exactement 2 locations (MAGASIN STORE/ROOT, DOMICILE HOME/ROOT), pas de doublons | E |

### 4.2 Fichiers S11.4 / hors E (intouchés dans E)

- Facture : `InvoiceStockAdapter`, `FactureTotalsService`, `InvoiceCommandService`,
  `InvoiceQueryService`, `VenteProcessor`, `ProductPurchaseInvoiceResponse` + tests
  `FactureServiceTest`, `FactureTotalsServiceTest`, `SaleFinancialContractTest`, `VenteProcessorTest`.
- Produit : `ProductJpa`, `ProductUnitJpa`, `UnitConversionRuleJpa`, `ProduitCommandService`,
  `ProduitMapper`, `ProduitQueryService`, `StockLifecycleCommandService`.
- Exceptions (usage commun E/S11.4) : `ApiError` (+9), `BusinessException` (+11),
  `ConflictException` (+5), `GlobalExceptionHandler` (+7).

### 4.3 Untracked hors E

`ddl-audit.txt`, 6 × `smplite-*.db.bak` (sauvegardes S92/S93), `CompositeKeyIntegrationTest`,
`FactureTest`, `GlobalSQLiteSchemaIntegrityProbeTest`, `InvoiceStockLifecycleIntegrationTest`,
`ProductIdentityIntegrationTest`, `ProductReadConsistencyIntegrationTest`.

## 5. Inventaire WT frontend

- **Gitlinks sans `.gitmodules`** : `MyStocky` @ `243cd03` (conforme), `MyStocky_backend`
  @ `b352521` vs actuel `b59225a` → pointeur périmé (ne pas committer sans décision).
- `docs/adr/ADR-005-warehouse-internalization.md` : +16 — Invariant 8 (alignement
  `LocationKind`/`LocationType`, Audit S10) et Invariant 9 (état canonique bootstrap, Audit S11).
- `docs/release/STOCK_MODULE_AUDIT.md` : +335.
- Untracked : `docs/ux/RECON_CHANTIER_D_V1.md` (chantier D), `s11_4_purchase_line_pricing_discount_recon.md`.

## 6. Constats

| # | Constat | Sévérité |
|---|---|---|
| F1 | Le WIP E utilisateur = exactement les écarts S10 G1-G6 (ADR-005 v1.2) : `HOME`, index unique DB, validation hiérarchique sur PATCH, renommage `from/toLocationCode`, migration en diagnostic | Info |
| F2 | HEAD ne compile pas isolément ; le minimum vital E est le **+1 ligne `LocationType.HOME`** | Majeure |
| F3 | `runMigration` en écriture est **volontairement désactivé** dans le WIP (diagnostic readOnly) — position de sécurité, pas une régression | Info |
| F4 | Wizard Angular : 3 étapes sans section Emplacements → **écart E3 réel, côté frontend** | Majeure |
| F5 | Aucun code Angular E dans le WT → le frontend E partira de `HEAD f197daf` | Info |
| F6 | Contrat backend E ~90 % commité (LocationFactory, SetupBootstrapService, LocationHierarchyPolicy, resolvers, tests) | Info |
| F7 | Le WIP E n'est **jamais commité** → risque de perte (aucun commit, WT seul) | Moyenne |

## 7. Règles de séparation (gelées)

- Aucun reset / stash / checkout destructif.
- Toute modification future commence par un audit `git diff` préalable.
- WIP S11.4 (facture/produit/exceptions) intouché par le chantier E.
- Commit E = uniquement fichiers E (§4.1) + les 2 tests untracked E, après validation.
- Les 7 échecs de tests connus (V7 ×3, InvoiceStockAdapterTest, VenteProcessorTest,
  FactureServiceTest ×2) restent hors périmètre E.

## 8. Prochaine étape (E1, sur validation)

1. Valider le constat F1 (WIP E = écarts G1-G6 S10) et l'inventaire.
2. Lancer les tests E ciblés sur le WT complet : `SetupIdempotencyTest`,
   `LocationHierarchyPolicyTest`, `SetupBootstrapServiceTest`, `LocationFactoryTest`,
   `LocationFactoryIntegrationTest`, `StockLocationAdminServiceTest`, `TransferServiceTest`.
3. Décider : valider l'état WIP E tel quel (tests verts → commit) ou corriger/compléter.
4. Formaliser le modèle (E1), l'initialisation (E2), le wizard (E3), API/policy (E4),
   runtime (E5), UX (E6), validation (E7) — selon la feuille de route utilisateur.

## 9. E1 — Preuve, contrat et commit (2026-08-13)

### E1-A — Tests de preuve du WIP (WT complet, 7 suites)

`mvnw test -Dtest=SetupIdempotencyTest,LocationHierarchyPolicyTest,SetupBootstrapServiceTest,
LocationFactoryTest,LocationFactoryIntegrationTest,StockLocationAdminServiceTest,TransferServiceTest`

→ **64 tests, 0 échec, 0 erreur, 0 skip — BUILD SUCCESS.**

| Suite | Tests |
|---|---|
| SetupIdempotencyTest | 1 (idempotence ×3, exactement MAGASIN+DOMICILE) |
| LocationHierarchyPolicyTest | 13 (root/département/stockage, anti-cycle, chaîne profonde) |
| SetupBootstrapServiceTest | 4 |
| LocationFactoryTest | 16 |
| LocationFactoryIntegrationTest | 11 |
| StockLocationAdminServiceTest | 14 (validation PATCH) |
| TransferServiceTest | 5 (renommage codes) |

### E1-B — Vérification du contrat de composition (lecture seule)

`LocationHierarchyPolicy` (commité `c202e86`) encode tous les invariants :
- racine : seul `ROOT` sans parent ; un `ROOT` ne peut jamais être enfant ;
- `MAGASIN` (STORE/ROOT) → enfants `DEPARTMENT` (Rayon) ou `STORAGE_AREA` (Réserve) ;
- `DOMICILE` (HOME/ROOT) → **aucun enfant autorisé** (« Seul un emplacement de type
  Magasin (STORE) peut avoir des enfants ») ;
- DEPARTMENT → sous-rayon/réserve ; STORAGE_AREA → feuille ; anti-cycle ;
- le wizard ne décide pas la structure : il délègue à la policy (source unique).

### E1-C — Commit du socle backend E

Protocole worktree (HEAD + patch E seul) : compilation OK **et** 64/64 tests verts
sans le WIP S11.4 → le socle E est autonome et intégrable.

**Commit `611578b`** — `feat(stock): E - socle Location Composition` (11 fichiers,
+359/−90) :

- `LocationType` : +`HOME` (pièce manquante qui bloquait la compilation isolée du HEAD) ;
- `StockLocationHierarchyMigrationService` : `case HOME → analyzeStore`, `runMigration`
  désactivé (diagnostic read-only, délégué à `runDryRun`) — **aucune réactivation de write
  pendant E** ;
- `TransferRequest`/`StockTransferService` : `from/toLocationId` → `from/toLocationCode`
  (ADR-005 v1.2, écart S10) ;
- `StockQueryService` : package `query` → `application` ;
- `StockLocationAdminService` : injection `LocationHierarchyPolicy` + `validateParentChange`
  sur PATCH parent ;
- tests : `StockLocationAdminServiceTest` (+14), `AdminTransferControllerHttpTest`,
  `TransferServiceTest` (5), + nouveaux `LocationHierarchyPolicyTest` (13),
  `SetupIdempotencyTest` (1).

Séparation vérifiée avant commit : aucun fichier S11.4 stagé ; aucune référence résiduelle
aux anciens getters/package (grep vide). WIP S11.4 intact : 21 fichiers modifiés restants
+ untracked non E. F7 (risque de perte du WIP E) résolu.

## 10. Prochaines étapes

- **E2 — Initialisation canonique** : vérifier `ensureDefaultLocations` sur installations
  partielles/restarts (SetupIdempotencyTest déjà vert ; étendre si besoin).
- **E3 — Wizard section Emplacements** (gros morceau frontend) : MAGASIN obligatoire +
  Rayons + DOMICILE système visuellement séparé + composition avant finalisation ;
  le wizard appelle le domaine, ne décide pas les règles.
- **E4 — Policy/API** : supprimer les règles hardcodées Angular ; permissions Admin/Agent.
- **E5 — Runtime**, **E6 — UX**, **E7 — Validation + checkpoint + commit séparé.**

## 11. E2 — Initialisation canonique / convergence (2026-08-13)

### Décision
E2 avant E3 (verrouiller le comportement avant de construire le wizard dessus).
Backend uniquement, aucun changement frontend.

### Écart trouvé (E2-0)
`StockLocationJpa` n'avait **pas** l'index unique JPA `idx_stock_locations_code`
(existant dans `schema.sql:54` en production) alors que le schéma de test H2 est généré
par `ddl-auto=create-drop` avec `sql.init.mode=never` → la garantie anti-doublon n'était
**pas testée ni présente en test**. Alignement : `@Table(indexes = @Index(...unique))`
sur l'entité. Impact prod nul (`ddl-auto=none`, `schema.sql` reste la source).

### Livrables
- `StockLocationJpa.java` : + index unique `code` (alignement JPA/schema.sql, ADR-005 Inv. 8)
- `SetupInitializationConvergenceTest.java` (nouveau, 12 scénarios) :

| Scénario | Résultat |
|---|---|
| DB vide → MAGASIN + DOMICILE canoniques (STORE/HOME, ROOT, parent null, actifs) | ✓ |
| `ensureDefaultLocations()` ×3 → exactement 2 roots (`f(f(S)) = f(S)`) | ✓ |
| MAGASIN conforme existant → aucune duplication | ✓ |
| MAGASIN legacy (CUSTOM/DEPARTMENT/inactif/avec parent) → normalisé STORE/ROOT sans parent | ✓ |
| DOMICILE legacy (RESERVE/inactif) → normalisé HOME/ROOT | ✓ |
| Setup partiel (MAGASIN + RAYON) → DOMICILE créé, RAYON reste enfant de MAGASIN | ✓ |
| Structure complète ×2 → strictement identique, exactement 2 roots | ✓ |
| HOME avec parent → rejeté (policy) | ✓ |
| RAYON en root → rejeté (policy) | ✓ |
| HOME avec enfants → rejeté (policy) | ✓ |
| Index unique : second MAGASIN → `DataIntegrityViolationException` | ✓ |
| Relecture canonique : 1 instance par code | ✓ |

### Preuves
- WT complet (8 suites) : **76/76 verts** (64 E1 + 12 E2) — BUILD SUCCESS
- Worktree HEAD(`611578b`) + E2 seul : **12/12 verts** (autonomie prouvée)

### Commit
**`30a09a8`** — `test(stock): E2 - convergence initialisation canonique ...`
(2 fichiers, +243/−1). WIP S11.4 intact (35 entrées WT restantes).

## 12. E3 — Wizard section Emplacements (2026-08-13)

### Décision
Le wizard reste un orchestrateur : il envoie une intention (nom du magasin + labels de
rayons), la hiérarchie/codes/kind sont décidés par le backend uniquement
(`LocationHierarchyPolicy`/`LocationFactory`/`SetupBootstrapService`). DOMICILE jamais
saisissable (système). Backend d'abord (E3-E), puis frontend (E3-A→D).

### Livrables backend (E3-E)
- `SetupLocationRequest` étendu : `storeName` + `aisles: List<String>` (builder conservé).
- `LocationFactory.childCode(parentCode, label)` rendu public — source de vérité des
  codes (format `MAGASIN_RAYON_EPICERIE`, normalisé majuscules/`_`, max 20).
- `SetupBootstrapService.executeLocationStep` : `applyStoreName()` (MAGASIN label
  réinitialisé si absent/vide) + `createAisles()` (filtre blanks, distinct, skip si code
  existant → idempotent), exécutés uniquement lors du premier passage (bloc
  `locationCode == null`).
- `SetupController` : builder `SetupLocationRequest.builder()...build()` (l'ancien
  constructeur 2-args avait disparu avec Lombok).
- `SetupLocationStepIntegrationTest` (nouveau, 6 scénarios) :

| Scénario | Résultat |
|---|---|
| Setup sans rayons → MAGASIN + DOMICILE canoniques | ✓ |
| 2 rayons → enfants DEPARTMENT de MAGASIN, DOMICILE hors arbre | ✓ |
| Dédup blanks/duplicats → rayons uniques | ✓ |
| `storeName` → label MAGASIN | ✓ |
| Idempotence : second appel → aucun doublon | ✓ |
| Double exécution (2× executeLocationStep) → ignorée | ✓ |

### Livrables frontend (E3-A→D)
- `SetupLocationRequest` TS (`smp.types.ts`) : `storeName?`/`aisles?` ; `setupLocation()`
  → POST `/setup/location` (`setup.repository.ts`).
- `setup-wizard.page.ts` : wizard **4 étapes** (`WizardStep = 1|2|3|4`) — Boutique /
  Compte / Emplacements / Aperçu-Finalisation :
  - Panneau 3 : carte MAGASIN (input prérempli `companyName`, rayons ajout/retrait,
    badge obligatoire) + carte DOMICILE système séparée (hors hiérarchie).
  - Panneau 4 : aperçu arbre (`displayStoreName` + rayons + DOMICILE) avant finalisation.
  - Soumission : `setupLocation({ locationType: 'MAGASIN', storeName, aisles })` puis
    `quickFinalize(...)`.
  - Draft v3 (`smp.setup.draft.v2` → migration step 3 → 4) : `storeLocationName` +
    `aisles` persistés, reprise/retour arrière sûrs.
- i18n `fr/en/ar.json` : clés `step_1..4_*`, `location_*`, `preview_*`,
  `error_store_location` ; `step_of` passe à total 4.

### Preuves
- Backend WT complet : suite E (9 classes) **73/73 verts** — BUILD SUCCESS
- Worktree HEAD(`30a09a8`) + E3-E seul : **70/70 verts** (autonomie prouvée)
- Frontend : build production complet OK (WT, 108 s, chunk `setup-wizard-page` 36,66 kB) ;
  worktree HEAD(`f8085a7`) + E3 : **0 erreur nouvelle** (l'erreur `fromLocationCode`
  TS2561 sur `TransferRequest` est préexistante au HEAD, liée au WIP stock non commité,
  hors périmètre E) ; aucun spec setup existant → rien à casser.

### Commits (séparés, protocole worktree)
- **Backend `fa9eac1`** — `feat(stock): E3-E - section setup emplacements ...`
  (5 fichiers, +223/−3). WIP S11.4 intact.
- **Frontend `d534886`** (branche `release/1.0-rc2`, repo `MyStocky`) —
  `feat(setup): E3-B/C/D - section emplacements du wizard ...`
  (6 fichiers, +331/−58). WIP stock/invoices/products/docs intact.

### Écarts connus (hors périmètre E)
- HEAD `f8085a7` du repo `MyStocky` ne compile pas seul (TS2561 `fromLocationCode`,
  dépendance au WIP `transfer.model.ts` non commité) — corrigé au commit du WIP S11.4
  correspondant ; ne bloque pas E3 (0 erreur ajoutée).
- Gitlinks racine `MyStocky`/`MyStocky_backend` volontairement non commités (pas de
  `.gitmodules`).

## 13. E4 — Fin des règles hiérarchiques hardcodées (2026-08-13)

### Décision
`LocationHierarchyPolicy` reste la **seule source de vérité** : elle est exposée telle
quelle (image JSON) plutôt que d'envoyer des règles par page. Le frontend consomme la
policy et ne décide rien en son absence (boutons masqués, liste parents complète en
défensif). Séparation stricte Admin/Agent : préfixe d'URL choisi par rôle, plus aucun
fallback `catchError` admin→agent ; les agents ne composent pas la hiérarchie (lecture
seule) et le bypass `SecurityConfig` est fermé.

### Livrables backend
- `LocationHierarchyPolicy` : constantes `CREATABLE_CHILD_KINDS` (DEPARTMENT,
  STORAGE_AREA) et `ROOT_TYPES_ALLOWING_CHILDREN` (STORE) ; `describePolicy()` ;
  `doValidate` refactoré sur ces constantes.
- DTO record `LocationPolicyResponse(creatableKinds, kindRules)` + record
  `ParentKindRule(parentKind, parentTypes, childKinds)`.
- `AdminStockLocationController` : `GET /api/admin/stock/locations/policy`.
- `AgentStockLocationController` : `GET /api/agent/stock/locations/default` (miroir
  lecture du défaut).
- `SecurityConfig` : retrait de la dérogation `GET /api/admin/stock/locations/**` pour
  AGENT (brèche fermée).
- Tests : `LocationHierarchyPolicyTest$PolicyDescription` ×4 (childs sous ROOT, childs
  sous DEPARTMENT, childs sous STORAGE_AREA, exactitude de l'image), `getPolicy`
  Admin HTTP (200 + JSON), `getDefaultLocation` Agent HTTP ×2.

### Livrables frontend
- `location.model.ts` : `LocationPolicy`, `LocationParentKindRule` + helper
  `childKindsFor(policy, kind, type)` (null si policy absente, [] si règle absente ou
  type parent non conforme).
- `stock.model.ts` : `StockLocationSummary.kind?` (le DTO backend l'envoyait déjà).
- `stock-query.service.ts` : `locationBase()` par `session.role()` (ADMIN →
  `/admin/stock/locations`, sinon `/agent/...`) ; fallbacks `catchError` supprimés ;
  `getTree()` transféré ici + `getPolicy()`.
- `location.service.ts` / `location.store.ts` : délégation `getTree`, `getPolicy()` +
  signal `policy` + `loadPolicy()`.
- `stock-location-config.page.ts` : sélecteur parent toujours affiché (fini le
  « MAGASIN (Forcé) »), `createParentCode` transmis tel quel, `parentCandidatesForKind()`
  filtré par policy, `isSystemLocation()` basé sur `type` (STORE/HOME) et non plus
  `code === 'MAGASIN'`.
- `organization-tree.page.ts` : `childKindOptions()` via policy, `canAddChild()` false
  si policy non chargée, `openAddChild()` réinitialise le kind sur la 1re option
  autorisée.
- Specs : `location.service.spec.ts` réécrit (préfixe rôle, test de fallback supprimé) ;
  `organization-tree.page.spec.ts` +3 (jamais sous HOME, masqué sans policy, options
  restreintes) ; `stock-location-config.page.spec.ts` +3 (filtrage parents, liste
  complète sans policy, parentCode transmis tel quel).

### Preuves
- Backend : suite E étendue **88/88 verts** (policy ×4 + endpoints admin/agent HTTP +
  dépendances) ; worktree HEAD(`fa9eac1`) + E4 seul : **88/88 verts** (autonomie).
- Frontend : suite complète **370/370 SUCCESS** (351 + 19 E4) ; worktree
  HEAD(`d534886`) + E4 : build = **0 erreur nouvelle** (TS2561 `fromLocationCode`
  identique à la référence HEAD+E3 — préexistante, liée au WIP stock non commité).

### Commits (séparés, protocole worktree)
- **Backend `aac3ac8`** — `feat(security): E4 - suppression regles hierarchiques
  hardcodees Angular ...` (8 fichiers, dont `LocationPolicyResponse` nouveau). WIP S11.4
  intact (aucun fichier E4 résiduel dans `git status`).
- **Frontend `ffb1386`** (branche `release/1.0-rc2`, repo `MyStocky`) —
  `feat(stock): E4 - fin regles hierarchiques hardcodees Angular ...`
  (10 fichiers). WIP stock/invoices/docs intact.

### Notes d'infrastructure
- `git worktree remove --force` a supprimé le node_modules réel du repo principal via
  la junction pointée depuis le worktree (node_modules vide, builder
  `@angular-devkit/build-angular` introuvable) — corrigé par `npm ci` ; ne plus créer de
  junction node_modules entre worktree et repo principal.

## 14. Déblocage local temporaire — divergence schéma SQLite (2026-08-13)

### Contexte
Erreurs 500 transversales en local (factures, dashboard/product-profitability,
reports/preview, daily-sessions agent+admin) — cause unique prouvée par la stack :

```text
InvoiceQueryService.toFacture/bulkToFacture
  → PaymentLedgerRepository.findByInvoice_IdOrderByCreatedAtAsc
    → [SQLITE_ERROR] no such column: plj1_0.operation_type
```

Divergence entre le code commité du chantier INVOICE (`b59225a`, 2026-08-12, champs
`operation_type`, `refund_count`, `total_refund_amount` ajoutés aux entités) et la base
locale `smplite.db` (01/08) créée depuis un `schema.sql` antérieur, avec
`spring.jpa.hibernate.ddl-auto=none` (aucune migration auto). `agent_daily_sessions`
présentait la même divergence (2 colonnes), mais tolérée au boot (build quotidien en
mode shadow). Aucun lien avec E1→E4 (aucun fichier du chemin ne touche le chantier E).

### Action (déblocage local temporaire — non commité — smplite.db uniquement)
```sql
ALTER TABLE payment_ledger ADD COLUMN operation_type varchar(255);
ALTER TABLE agent_daily_sessions ADD COLUMN refund_count INTEGER;
ALTER TABLE agent_daily_sessions ADD COLUMN total_refund_amount FLOAT;
```
- Appliqué via driver sqlite-jdbc local (jshell → classe jetable `DbCheck`), colonnes
  NULL ajoutées, données existantes inchangées.
- Vérifié : backend redémarré, **0 erreur SQLITE au boot**, ports 8080/4200 OK.
- Aucun fichier source touché : WIP S11.4 backend (35 entrées) et WIP stock frontend
  (14 entrées) intacts.

### Item ouvert — INVOICE — Schema synchronization (hors chantier E)
Le vrai correctif est du ressort du chantier INVOICE, séparément de E :
- `PaymentLedgerJpa.operation_type` — entité commitée `b59225a` sans migration/schéma
  correspondant.
- `AgentDailySessionJpa.refund_count` / `total_refund_amount` — idem.
- Aligner `schema.sql` (colonnes absentes).
- Aligner `MigrationRunner` : « SQLite schema is current at version 12 » ne doit plus
  signifier « à jour » alors que des colonnes contractuelles manquent (version 13 + ALTER
  idempotents au démarrage).
- Critère de sortie : une base neuve créée depuis zéro ne reproduit plus auncun des
  500 (factures, dashboard, reports, daily-sessions).

## 15. E5 — Runtime : résolution canonique des localisations (2026-08-14)

### Contrat validé par l'utilisateur (avant toute modification)

1. **Legacy `ENTREPOT_A`** : toléré en lecture seule, **aucune migration/nettoyage de
   données**, **0 nouvelle écriture** — toute nouvelle écriture doit cibler un code
   existant dans `stock_locations`.
2. **Multi-STORE actifs** : résolution déterministe par **tri `display_order ASC,
   id ASC`** (un `display_order` NULL est traité comme le plus grand), pas de rejet
   d'ambiguïté — règle documentée dans le code.
3. **Frontend totalement hors périmètre** (backend strict).

Invariants posés : `DefaultLocationResolver` = autorité de résolution (`où`),
`StockBalanceJpa` = source de vérité du stock (`combien`) ; les deux ne se substituent
jamais l'un à l'autre.

### Étape 1 — Déterminisme du resolver (fait, testé)

`JpaStockLocationRepository` : 4 méthodes ordonnées nouvelles
(`findActiveByTypeOrdered`, `findActiveByKindOrdered`, `findAllActiveOrdered`,
`findByTypeAndParentIsNullOrdered`) sur `coalesce(l.displayOrder, 2147483647) asc,
l.id asc` — commentaire règle E5 au-dessus des requêtes ; l'ancienne
`findByTypeAndParentIsNull` est conservée (utilisée hors résolution automatique).
`DefaultLocationResolver.resolveDefaultStoreCode` réécrit sur streams ordonnés ;
`SalesStockLocationResolver` (2 méthodes) branché. Tests : 2 nouveaux
(`shouldPickLowestDisplayOrderAmongMultipleActiveStores`,
`shouldPickLowestIdOnTiedDisplayOrder`) — **6/6 resolver, 5/5 sales**, 0 occurrence
des anciennes méthodes en production.

### Étape 2 — Assainissement legacy `ENTREPOT_A` (fait, testé)

- `StockLocationSupport.getDefaultFallback()` : lit le pont volatil
  (`setDefaultFallback`, auparavant écrit mais jamais lu) avec repli
  `LocationCodePolicy.MAGASIN` — le pont est désormais vivant.
- Les 5 usages de `LocationDisplayHelper.DEFAULT_LOCATION` remplacés par le pont :
  `StockLocationSupport` (addToLocation, consumeFromLocation, choosePrimaryLocation,
  resolveLocationForDelta ×2) ; mutations product : `StockLifecycleCommandService`
  (l.253), `StockDeltaCommandService` (l.172/l.310), `FacturePurchaseProductService`
  (l.137).
- `LocationDisplayHelper.DEFAULT_LOCATION` **supprimée** ; `ENTREPOT_A`/`DOMICILE`
  conservées `@Deprecated` (fixtures legacy uniquement).
- **Preuve 0 régression** (protocole stash ×2) : les 7 échecs de la suite complète
  (2F+5E : FactureServiceTest ×2, InvoiceStockAdapterTest, V7_NormalizeUnitValues ×3,
  VenteProcessorTest) sont **préexistants** (WIP S11.4 non commité) — répliqués sans
  les changements E5.

### Étape 3 — Garde d'existence ciblée payload (fait, testé)

Décision utilisateur : la garde bloque uniquement les codes **fournis dans les
requêtes** ; les mutations qui suivent la localisation portée par le stock existant
d'un produit restent possibles (continuité legacy, aucun code hors canonique ne peut
être produit via payload).

- `StockLocationGuard` (nouveau, `@Component`) : `requireKnownLocation(code)` →
  normalisation + `existsByCode` sur `stock_locations`, sinon
  `IllegalArgumentException` explicite.
- Branchages : `StockDeltaCommandService.applyStockDeltaBatch` (tête de la boucle de
  pré-validation, **avant toute écriture** — refus atomique),
  `StockLifecycleCommandService.adjustStock` (localisation + destination),
  `StockLifecycleCommandService.initStock` (localisation du payload de création).
- Bug réel trouvé puis corrigé : `normalizeLocationCode("  ")` retourne `""` (et non
  null) → la garde applique `trimToNull` avant le contrôle.
- Tests : `StockLocationGuardTest` 3/3 (nouveau) ; `StockServiceBatchTest` 10/10 dont
  `decrementStockBatchShouldRejectUnknownExplicitLocationBeforeAnyMutation` ;
  intégration **36/36** : SalesStockContextControllerHttpTest,
  StockLocationAdminServiceTest, AdminStockLocationControllerHttpTest,
  StockWorkflowServiceHistoryTest, FactureSaleStockFlowIntegrationTest,
  InvoiceStockLifecycleIntegrationTest.

### Étape 4 — Élimination du littéral `"DEFAULT"` (fait, testé)

Remplacé par la résolution canonique (`DefaultLocationResolver.getDefaultLocationCode`)
dans les 3 sites qui forgaient l'écriture :

| Site | Avant | Après |
|---|---|---|
| `InvoiceStockAdapter.aggregateLines` (achat sans localisation) | `"DEFAULT"` | `getDefaultLocationCode()` |
| `JpaInventorySessionRepositoryAdapter.resolveLocationCode` (session sans scope) | `"DEFAULT"` | `getDefaultLocationCode()` |
| `InventoryReservationController.createReservation` (locationCode absent) | `"DEFAULT"` | `getDefaultLocationCode()` |

Hors périmètre (documenté, inoffensifs) : fragment d'idempotency key
`StockCommandService` (l.487, jamais résolu comme localisation) ; unité `"DEFAULT"`
d'`InventoryReservationController.getAvailability` (endpoint de lecture, aucune
écriture). Tests : `@MockBean`/mock `DefaultLocationResolver` ajoutés
(InvoiceStockAdapterTest, FactureServiceTest, SaleFinancialContractTest);
intégration inventaire **35/35** (AdminInventoryControllerHttpTest,
InventoryReservationControllerHttpTest 14/14, InventorySessionControllerHttpTest 18/18).

### Étape 5 — Atomicité du transfert (vérifié et verrouillé)

- **RC2** `StockCommandService.transfer` : `@Transactional`, `StockTransferPolicy`
  rejette `source == destination`, quantité > 0, balances + mouvements dans la même
  transaction.
- **Legacy** `StockLifecycleCommandService.applyTransfer` : exécuté dans
  `adjustStock` `@Transactional`, rejet source == destination, quantité ≤ 0 rejetée.
- Verrou : `adjustTransferShouldRejectSameSourceAndDestinationBeforeAnyMutation`
  (aucune mutation avant le rejet).

### Étape 6 — Inventaire canonique (fait, testé)

`InventoryAdjustmentService.adjust` : garde `requireKnownLocation(locationId)` sur le
payload **avant toute écriture** (le champ était requis mais non vérifié contre
`stock_locations`). Test : `adjustShouldRejectUnknownLocationBeforeAnyMutation` (7/7
sur la classe).

### Étape 7 — Suite complète : classification exhaustive (0 régression E5)

Suite : **1047 tests, 2F + 31E, 18 skipped**. Classification :

| Groupe | Classe | Statut |
|---|---|---|
| Préexistants (7) | FactureServiceTest ×2, InvoiceStockAdapterTest, V7 ×3, VenteProcessorTest | Prouvés par stash (sans E5) |
| Intrinsèques WIP (2) | FactureStockRollbackIntegrationTest, InvoiceDuplicateExecutionIntegrationTest | Échouent **isolés** — contextes `TestApplication` personnalisés du WIP, hors E5 |
| Cascade d'ordre H2 (24) | ProduitServiceCrudIntegrationTest, StockLocationAdminServiceLazyLoad, ProductIdentity, ProductReadConsistency, InvoiceStockLifecycle | Passent en isolation / lot restreint — les contextes partiels WIP écrasent le schéma `mem:testdb` partagé (`DB_CLOSE_DELAY=-1`) |

Toutes les classes E5 ciblées : **vertes**. Aucune régression E5.

### État

Fichiers E5 modifiés (non commités, à séparer du WIP avant commit) :
`JpaStockLocationRepository`, `DefaultLocationResolver`, `SalesStockLocationResolver`,
`StockLocationSupport`, `StockLifecycleCommandService`, `StockDeltaCommandService`,
`FacturePurchaseProductService`, `LocationDisplayHelper`, `InvoiceStockAdapter`,
`JpaInventorySessionRepositoryAdapter`, `InventoryReservationController`,
`InventoryAdjustmentService`, `StockLocationGuard` (nouveau) + 8 fichiers de test.
Référence nécessaire pour l'étape 8 : RECON de validation finale avec l'utilisateur
(run complet, smoke test des flux Entry/Exit/Transfer/Inventory sur DB réelle) avant
commit séparé — protocole worktree E1-E4.
