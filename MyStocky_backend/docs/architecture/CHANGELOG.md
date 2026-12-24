# Architecture Changelog

## Phase 5 — RC1 Functional Audit — CLOSED

### Defauts corrigés suite à l'audit fonctionnel probe (81 PASS / 0 FAIL)

| Défaut | Endpoint impacté | Cause racine | Correctif |
|--------|------------------|--------------|-----------|
| 500 sur `GET /api/produits/{id}/pricing` (GET invalide) | `/api/produits/{id}/pricing` | `HttpRequestMethodNotSupportedException` tombait dans le handler générique 500 | `GlobalExceptionHandler` → 405 METHOD_NOT_ALLOWED |
| 500 sur `GET /api/dashboard/dead-stock`, `/product-health`, `/recommendations` | Dashboard analytics | `buildStockByProduct` lisait la quantité à l'index 2 alors que la projection retourne `[productId, code, commercialUnit, total]` (index 3) — masqué tant que tous les balances avaient `location_id` NULL (INNER JOIN vide) | Index corrigé (`row[3]`) |
| 500 sur balances, mouvements récents, consistency dry-run | `/api/stock/balances/*`, `/api/produits/{id}/stock-movements`, `/api/stock/consistency/*` | `LazyInitializationException` sur proxies `StockLocationJpa` hors session (résolveur de localisation désormais matérialise réellement MAGASIN → FKs réelles exposent la latence) | Transactions `@Transactional(readOnly = true)` sur `StockBalanceQueryService`, `StockQueryService`, `StockConsistencyChecker` ; plus de fuite d'entité : `StockBalanceEntryResponse` DTO |
| 500 sur création de facture sans localisation | `/api/factures` | `DefaultLocationResolver` levait `NotFoundException` quand aucune localisation active n'existait | Matérialisation paresseuse de la racine `MAGASIN` (STORE/ROOT) via `LocationFactory`, normalisation des lignes legacy |
| 500 sur `POST /api/export/factures/{id}/receipt` avec mauvais Content-Type | Export reçu | `HttpMediaTypeNotSupportedException` tombait dans le handler générique 500 | `GlobalExceptionHandler` → 415 UNSUPPORTED_MEDIA_TYPE |

### Garanties conservées
- 872 tests, 0 failure, 0 error (21 skipped)
- Audit fonctionnel : 16 sections, 81 PASS / 0 FAIL
- Architecture A5 : 0 violation

---

## Phase 3.0 — Packaging & Deployment Architecture Audit — CLOSED

### Architectural Decision Record: Persistence Strategy

**Decision**: Embedded database (H2) by default, MySQL/MariaDB optional (Option C).

**Rationale**:
- Target market (Tunisian small businesses, local install, simplicity) demands zero-config embedded default.
- MySQL option enables multi-user / central-server scenarios without a separate product.
- SMP Pro evolution path: same business code, different persistence provider.

**Architecture Rule** (frozen before Phase 3.1):
> The persistence engine is abstracted from packaging. The Setup Wizard selects a persistence provider (Embedded or MySQL), but the rest of the application never depends on this choice.
> - Electron does not know which database is in use.
> - The backend starts with a profile (`embedded` or `mysql`).
> - The Setup Wizard writes only the configuration.
> - Business code remains unchanged.

**Deployment modes**:

| Mode | Database | Profile | Setup path |
|------|----------|---------|------------|
| SMP Lite Standard | Embedded H2 | `embedded` | Welcome → License → Company → Admin → Install → Done |
| SMP Lite Advanced | Embedded or MySQL | `embedded` or `mysql` | Same + Storage Type step (Host/Port/User/Password if MySQL) |

**Key findings from audit** (`PACKAGING_AUDIT.md`):

| Priority | Problem | Impact |
|----------|---------|--------|
| 🔴 P0 | Health check `state: READY` contract mismatch | 120s startup timeout, UI appears frozen |
| 🔴 P0 | `bin/` directory — stale full backend copy (MongoDB, SSL, v1.0.0) | Accidental launch of obsolete config |
| 🟠 P1 | H2 file detection: `smplite.db` vs `smplite.mv.db` | Setup wizard may misdetect existing database |

**Next**: Phase 3.1 — Runtime Bootstrap Audit (fix P0/P1, unify startup contract, define health API).

---

## Phase 2C — Execution Flow Audit & CQS Formalization — CLOSED

### Step 3 — God Class Extraction — Domaine Stock fermé

#### Step 3.3 — Extract StockLifecycleCommandService

Deuxième extraction : `StockCommandService` passe de ~340 à ~30 lignes (facade pure).

**Créé :** `StockLifecycleCommandService` (~300 lignes)
- initStock, adjustStock, decrementStock, decrementStockBatch
- Helpers métier : resolveUnitForAdjust, applyResolvedUnitConversion, getOrCreateStockInfo, resolveOperationType, applyRegularDelta, applyTransfer, requiresAdminAuthorization
- Dépendances de cycle de vie : StockUnitConverter, StockThresholdPolicy, StockMetricsCalculator, CurrentUserProvider, AgentDailySessionService, ProductJsonParser
- Délègue à StockDeltaCommandService pour les opérations delta

**Modifié :** `StockCommandService` (~30 lignes)
- Devient une simple façade orchestrant StockLifecycleCommandService + StockDeltaCommandService
- Conserve l'interface publique inchangée pour StockService

**Architecture finale du domaine Stock :**
```
StockService (facade IStockService, inchangée)
    └── StockCommandService (30L, facade interne)
            ├── StockLifecycleCommandService (300L — init/adjust/decrement)
            └── StockDeltaCommandService (350L — applyStockDeltaBatch)
```

**Invariant :** 0 changement pour les appelants, IStockService inchangé, 649 tests verts.

#### Step 3.2 — Extract StockDeltaCommandService

`StockCommandService` (743 lignes → ~340 lignes) extrait selon la stratégie « deux familles métier » :

**Créé :** `StockDeltaCommandService`
- `applyStockDeltaBatch(...)` — cœur transactionnel utilisé par 5 services (AchatProcessor, StockImpactCalculator, PurchaseReturnService, InvoiceReturnService, StockLegacyGatewayImpl)
- Helpers privés : sanitizeDeltaLine, loadProductJpasByIds, resolveLineUnitsAgainstProductStock, etc.
- Méthodes partagées (package-private) : loadStockWithBalances, recalculerStatutStock, notifyThresholdCrossing

**Modifié :** `StockCommandService`
- Conserve : initStock, adjustStock, decrementStock, decrementStockBatch, applyStockDeltaBatch (délégation)
- Perd : loadProductJpasByIds, sanitizeDeltaLine, resolveLineUnitsAgainstProductStock, createStockInfoForPositiveDelta, notifyThresholdCrossing, loadStockWithBalances, recalculerStatutStock
- Perd les dépendances repositories directes : JpaProductRepository, JpaStockBalanceRepository, StockWriteService, NotificationService

**Invariant respecté :**
- Aucune signature publique modifiée
- IStockService / StockService facade inchangés
- 0 changement pour les appelants

### Step 2.4 — CQS consistency verification

- Written `PHASE_2C_STEP24_CQS_VERIFICATION.md` comparing intent distribution vs Step 0 audit
- Verified all 213 endpoints match their expected classification
- Documented 4 EXPORT endpoints as legitimate file exports (PDF/XLSX)
- AuthController (`validateToken`) documented as MUTATION per HTTP verb rule
- Discrepancies between audit (215 endpoints, ~30 ADMIN) and implementation (213, 12 ADMIN) explained:
  - ADMIN intent reserved for configuration/maintenance, not URL path
  - LOOKUP refined from ~25 to 38 by disambiguating detail vs list endpoints
- Step 2 formally closed — CQS intent model is a verified architectural contract

### Step 2.3 — CQS architecture guard (UnitArchitectureGuardTest)

3 new test methods enforcing CQS rules (total: 9 tests):

- `allEndpointsHaveIntent` : every @GetMapping/@PostMapping/@PutMapping/@PatchMapping/@DeleteMapping must have @Intent (Level 1)
- `httpVerbIntentCoherence` : GET≠MUTATION, POST≠LOOKUP/PROJECTION, PUT/PATCH/DELETE=MUTATION (Level 2)
- `intentCoverageReport` : prints distribution table with counts per IntentType (Level 3)

Guard rules:
- GET → LOOKUP, PROJECTION, EXPORT, SYSTEM, ADMIN (MUTATION forbidden)
- POST → MUTATION, ADMIN, SYSTEM, EXPORT (LOOKUP, PROJECTION forbidden)
- PUT, PATCH, DELETE → MUTATION (LOOKUP, PROJECTION, EXPORT forbidden)

### Step 2.2 — Controller annotation (47 controllers, 213 endpoints)

All 47 controllers annotated with `@Intent`:
- MUTATION: 77 | PROJECTION: 77 | LOOKUP: 38 | ADMIN: 12 | SYSTEM: 5 | EXPORT: 4

Endpoints without @Intent discovered and fixed:
- `AuthController` (login → MUTATION, validateToken → MUTATION)
- `AdminSeedController` (status → SYSTEM, seedDemo → MUTATION)

### Step 2.1 — Intent model infrastructure

- `ch.sghaier.mystocky.api.IntentType` enum (MUTATION, PROJECTION, LOOKUP, EXPORT, ADMIN, SYSTEM)
- `ch.sghaier.mystocky.api.Intent` annotation (`@Target(METHOD)`, `@Retention(RUNTIME)`)
- Javadoc usage rules: `GET` → PROJECTION/LOOKUP/EXPORT/ADMIN/SYSTEM; `POST/PUT/PATCH/DELETE` → MUTATION/ADMIN

### Step 1 — Controller repository dependency removal

- `AuthController`: `JpaUserRepository` → `AdminUserService.findByUsernameOrEmail()`
- `AdminSeedController`: `JpaCategoryRepository`/`JpaProductRepository` → `ICategorieService.countCategories()`/`IProduitService.countProduits()`
- Guard test: `noControllerRepositoryDependency` scans `controllers/` for `private final Jpa*Repository`

---

## Phase 2B — Unit Kernel Refactoring — CLOSED

### Objectif
Centraliser la gestion des unités commerciales et supprimer les implémentations locales divergentes.

### Changements majeurs

- `UnitNormalizer` devient l'unique point de normalisation des chaînes d'unité.
- `UnitCode` devient la source de vérité pour :
  - labels d'affichage
  - classification des unités de comptage naturel
  - métadonnées d'unité
- `UnitCode.getDisplayLabel(String)` remplace tous les `labelForUnit()` locaux.
- `UnitCode.isNaturalCountUnit(String)` remplace les `Set.of("piece","carton","palette")`.

### Flux architectural

```
Input utilisateur
      |
      v
UnitNormalizer.normalize()
      |
      v
UnitCode
      |
      +--> Display (getDisplayLabel)
      +--> Classification (isNaturalCountUnit)
      +--> Validation/canonical (canonicalName)
```

### Fichiers migrés

| Fichier | Suppression |
|---------|-------------|
| CommercialUnitSemanticsService | `normalizeUnit` + `labelForUnit` |
| StockUnitConverter | `normalizeUnit` + `Set.of(...)` |
| StockCommandService | `normalizeUnit` |
| ProductUnitMigrationService | `normalizeUnit` |
| ProductStockView | `normalizeUnit` |
| PdfExportGenerator | `formatInvoiceUnit` |
| UnitGraphService | `labelForUnit` + `Set.of(...)` + string comparisons |
| UnitConversionService | `normalizeUnit` |
| UnitHierarchyEngine | `normalizeUnit` + `labelForUnit` |

### Garde-fous ajoutés (UnitArchitectureGuardTest)

- `noPrivateNormalizeUnit` — interdit les nouvelles méthodes `private normalizeUnit()`
- `noLocalLabelForUnit` — interdit les nouvelles méthodes `labelForUnit()` locales
- `noSetOfNaturalCount` — interdit les `Set.of("piece","carton","palette")`

### Violations connues restantes (3 fichiers)

Les violations ci-dessous ont été résorbées par Step 4.

---

### Step 4 — Wrapper normalization — CLOSED

Suppression de tous les wrappers `normalizeUnit()` privés dans le code métier.

#### Step 4.1 — StockLocationAdminService

- **8 call sites inlinés** : `normalizeUnit(arg)` → `arg != null ? UnitNormalizer.normalize(arg) : ""`
- La méthode `private String normalizeUnit(String value)` a été supprimée
- Compilation + 649 tests verts

#### Step 4.2 — UnitHierarchyEngine

- **12 call sites inlinés** : `normalizeUnit(arg)` → `arg != null ? UnitNormalizer.normalize(arg) : ""`
- `ProduitService.java` était déjà clean (entrée obsolète dans KNOWN_VIOLATIONS)
- Méthode `private String normalizeUnit(Object value)` supprimée
- `labelForUnit(String)` conservée comme dette documentée (normalisation défensive + capitalisation + fallback "Unite" — hors scope de Step 4)
- Compilation + 649 tests verts

#### Step 4.3 — Mise à jour des guards

- `KNOWN_VIOLATIONS` renommée en `LABEL_WRAPPER_VIOLATIONS`
- Contient uniquement `UnitHierarchyEngine.java` (pour `labelForUnit`)
- Commentaire explicite sur la raison du maintien
- `noPrivateNormalizeUnit` : ✅ plus aucune violation connue
- `noLocalLabelForUnit` : ⏳ 1 violation connue documentée

### Métriques

- Tests : 649
- Architecture Guards : 9 tests (3 unit, 1 controller, 3 CQS, 2 baseline)
- `noPrivateNormalizeUnit` : 0 violation
- `noLocalLabelForUnit` : 1 violation connue (`UnitHierarchyEngine.labelForUnit()`)
- Failures : 0
- Errors : 0
- Build : SUCCESS

---
## Phase 3.3 — Database Provider Migration — IN PROGRESS

### Architectural Decision Record: Replace H2 with SQLite

**Decision**: SQLite replaces H2 as the sole embedded production database for SMP Lite.

**Rationale**:
- SMP Lite is a standalone offline desktop application. SQLite better matches the product model:
  - **Portability**: single `.db` file, no server process
  - **Backup/restore**: file-level copy, trivial for end users
  - **Resource consumption**: minimal (no JVM-level DB server, native library)
  - **Installation complexity**: identical to H2 (JDBC driver, no external deps)
  - **Maintainability**: SQLite is the de-facto standard for embedded desktop databases

**Changes**:
- `org.xerial:sqlite-jdbc` added as runtime dependency
- `com.h2database:h2` moved to test scope (tests still use H2 in-memory for speed)
- Custom Hibernate 6 dialect (`SQLiteDialect`) created in `config/` package
- `application.properties`: H2 datasource config replaced with SQLite
- `pom.xml` description updated

**Frozen rules**:
1. SQLite is the only supported embedded production database.
2. No MySQL profile.
3. No H2 runtime dependency.
4. Electron remains database-provider agnostic.
5. Database lifecycle owned by Spring Boot.

**Architecture**:
```
Electron
    ↓
Embedded JRE
    ↓
Spring Boot
    ↓
Hibernate/JPA
    ↓
SQLite JDBC (org.xerial:sqlite-jdbc)
    ↓
smplite.db
```

**Database file**: `smplite.db` in the application user data directory (relative path, resolved by Electron's `cwd`).

**Test strategy**: Tests continue using H2 in-memory (`jdbc:h2:mem:testdb;MODE=MYSQL`) for speed and deterministic behavior. SQLite integration verified via application startup.

---

## Architecture Status

**Architecture Freeze : ACTIVE**

### Core Invariants

| Invariant | Enforcement |
|-----------|-------------|
| `UnitNormalizer` est l'unique normaliseur d'unités | Architecture Guard `noPrivateNormalizeUnit` (0 violation) |
| `UnitCode` est la source de vérité des unités (labels + classification) | Architecture Guards `noLocalLabelForUnit` et `noSetOfNaturalCount` |
| Aucun controller n'accède directement aux `JpaRepository` | Architecture Guard `noControllerRepositoryDependency` |
| Tous les endpoints exposés possèdent `@Intent` | Architecture Guard `allEndpointsHaveIntent` (213/213) |
| Les verbes HTTP respectent le modèle CQS | Architecture Guard `httpVerbIntentCoherence` |
| `StockService` demeure l'unique façade publique du domaine Stock | Contrat architectural (API publique inchangée) |
| Dette architecturale documentée | `UnitHierarchyEngine.labelForUnit()` — wrapper d'affichage (normalisation défensive, capitalisation, fallback `"Unite"`) |
