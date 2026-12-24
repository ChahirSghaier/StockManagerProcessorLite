# Phase 2C Step 3.5.0 — DashboardService Inventory

> Audit uniquement — aucune modification de code.
> Checkpoint de référence : `6d287ce` (Phase 2C Produit/Stock Domain Extraction — CLOSED)
> Baseline tests : 649

---

## 1. Métriques structurelles

| Métrique                 | Valeur                                     |
| ------------------------ | ------------------------------------------ |
| Lignes                   | ~1785 (dont ~1650 de code métier)          |
| Dépendances injectées    | 5                                           |
| Méthodes publiques       | 6 (dont 2 default de l'interface)          |
| Méthodes privées         | ~70                                         |
| Repositories directs     | 3 (`JpaProductRepository`, `JpaStockBalanceRepository`, `JpaAuditLogRepository`) |
| Services appelés         | 2 (`InvoiceQueryService`, `DashboardOptimizationSettingsService`) |
| DTOs retournés           | 2 principaux (`DashboardResponse`, `DashboardEstimativePlanResponse`) |
| Annotations @Transactional | 1 classe-level (`@Transactional(readOnly = true)`) |
| Records internes         | 6 (`RiskComputation`, `MonthWindow`, `ProductOptimizationInput`, `ForecastBacktestResult`, `OptimizationPlan`, `OptimizationRuntimeSettings`) |

---

## 2. Classification par intention CQS

### Méthodes publiques (implements `IDashboardService`)

| Méthode                           | Intent     | Domaine source       | Dépend clairement        |
| --------------------------------- | ---------- | -------------------- | ------------------------ |
| `getDashboardData(String period)` | PROJECTION | Transversal          | Stock, Facture, Produit  |
| `getDashboardData()`              | PROJECTION | Transversal          | délègue à `getDashboardData(String)` |
| `getStatistics(String period)`    | PROJECTION | Transversal          | Stock, Facture, Produit  |
| `getStatistics()`                 | PROJECTION | Transversal          | délègue à `getStatistics(String)` |
| `getRecentActivities(int limit)`  | PROJECTION | Audit                | `JpaAuditLogRepository`  |
| `getEstimativePlan(int horizonMonths)` | PROJECTION | Reporting/Planning | agrège tout le dashboard |

### Groupes de méthodes privées

#### Groupe Stock (~20 méthodes)
| Méthode privée                   | Rôle                                        |
| -------------------------------- | ------------------------------------------- |
| `loadProductsForDashboard()`     | Chargement produits paginé                   |
| `loadStockQuantities()`          | Agrégation quantités par produit             |
| `loadFacturesForDashboard()`     | Chargement factures                          |
| `buildStatistics()`              | Synthèse : stock, ventes, achats du mois     |
| `calculateMetrics()`             | Variations Mois/M-1 (produits, ventes, CA)   |
| `estimateStockCoverageDays()`    | Jours de couverture stock                    |
| `calculateTotalStockValue()`     | Valorisation stock                           |
| `sumProductStockQuantity()`      | Quantité stock d'un produit                  |
| `estimateRevenueFromDemand()`    | Projection CA depuis la demande              |
| `estimateProfitFromDemand()`     | Projection marge depuis la demande           |
| `computeNetInventoryFlowValue()` | Flux net stock (achats - coût ventes)        |
| `sumSalesRevenueForWindow()`     | CA ventes sur fenêtre                        |
| `computeGrossProfitForWindow()`  | Marge brute sur fenêtre                      |
| `extractPaidSalesInvoicesForWindow()` | Filtrage factures payées                |
| `estimateSalesCost()`            | Coût total des ventes                        |
| `estimateInvoiceCost()`          | Coût d'une facture (ligne par ligne)         |
| `sumInvoiceAmount()`             | Montant TTC agrégé                           |

#### Groupe KPI / Indicateurs (~15 méthodes)
| Méthode privée                   | Rôle                                        |
| -------------------------------- | ------------------------------------------- |
| `buildKpiIndicatifs()`           | KPI dashboard : marge, paiement, prévision   |
| `estimateDemandNextMonth()`      | Demande estimée mois prochain                |
| `estimateDemandFromReferenceMonth()` | Calcul moyenne pondérée 50/30/20         |
| `computeDemandForecastBacktest()` | MAPE + accuracy sur mois passé              |
| `extractSalesQuantitiesByMonth()` | Quantités vendues par mois                 |
| `computeRiskSummary()`           | Score risque agrégé                          |
| `computeProjectionConfidenceScore()` | Score confiance prévision                 |
| `resolveConfidenceLevel()`       | Niveau : Faible/Moyenne/Élevée               |

#### Groupe Optimisation linéaire (~15 méthodes)
| Méthode privée                   | Rôle                                        |
| -------------------------------- | ------------------------------------------- |
| `buildProfitOptimization()`      | Optimisation : pivot du dashboard            |
| `toOptimizationInput()`          | Mapping produit → entrée LP                  |
| `solveLinearOptimizationPlan()`  | Orchestrateur LP → fallback greedy           |
| `solveWithSimplex()`             | Simplex (Apache Commons Math)                |
| `solveWithGreedyFallback()`      | Fallback glouton si LP infaisable            |
| `buildPlanFromSolution()`        | Construction plan de préconisation           |
| `computeCategoryCaps()`          | Plafonds par catégorie                       |
| `buildConstraintDiagnostics()`   | Diagnostic saturation contraintes            |
| `buildConstraintDiagnostic()`    | Diagnostic unitaire                          |
| `loadRuntimeSettings()`          | Chargement configuration optimisation        |
| `sanitizePositive()`             | Nettoyage paramètres                         |
| `sanitizeIterations()`           | Nettoyage itérations                         |

#### Groupe Utilitaires génériques (~15 méthodes)
| Méthode privée                   | Rôle                                        |
| -------------------------------- | ------------------------------------------- |
| `safeMoney()`, `positive()`      | Null/negative-safe BigDecimal                |
| `safeDouble()`                   | Null/NaN-safe Double                         |
| `clampDouble()`                  | Bornage double                               |
| `safePercentChange()`            | Changement % sécurisé                        |
| `safeRatioPercent()`             | Ratio % sécurisé                             |
| `roundPercent()`                 | Arrondi à 2 décimales                        |
| `scaleMoney()`                   | Arrondi monétaire à 2 décimales              |
| `safeList()`                     | Null-safe List                               |
| `safeLines()`                    | Null-safe lignes facture                     |
| `normalize(String)`              | Trim/null → null                             |
| `resolveSalePrice()`             | Prix vente sécurisé                          |
| `resolvePurchasePrice()`         | Prix achat sécurisé                          |
| `resolveEffectiveUnitCost()`     | Coût unitaire effectif (achat ou ratio défaut) |
| `resolveUnitMargin()`            | Marge unitaire                               |

#### Groupe Audit / Activité (~2 méthodes)
| Méthode privée                   | Rôle                                        |
| -------------------------------- | ------------------------------------------- |
| `getRecentActivitiesData()`      | Chargement activités récentes                |
| `mapToActivityDTO()`             | Mapping AuditLogJpa → ActivityDTO            |

#### Groupe Projection / Scénarios (~10 méthodes)
| Méthode privée                   | Rôle                                        |
| -------------------------------- | ------------------------------------------- |
| `buildEstimativeInsights()`       | Insights automatiques                        |
| `buildStrategicRecommendations()` | Recommandations stratégiques                 |
| `buildProjectionScenario()`      | Scénario (conservative/base/optimistic)      |
| `monthWindow()`                  | Fenêtre mensuelle calculée                   |
| `isInWindow()`                   | Test appartenance fenêtre                    |
| `resolveMonthIndex()`            | Index 0/1/2 pour weighted average            |
| `resolveInvoiceTimestamp()`      | Fallback timestamps facture                  |
| `resolveProductActivityTimestamp()` | Fallback timestamps produit               |
| `resolveRevenueTimestamp()`      | Fallback timestamps revenu                   |
| `resolveInvoiceBusinessDate()`   | Date métier facture                          |
| `isSalesInvoice()`               | Test type VENTE                              |
| `isSalesInvoiceForDemand()`      | Test VENTE + statut VALIDÉE/PAYÉE            |
| `isPurchaseInvoiceForStock()`    | Test ACHAT + statut VALIDÉE/PAYÉE            |
| `isActiveProduct()`              | Test actif                                   |
| `toQuantity(LigneFacture)`       | Quantité sécurisée ligne facture             |
| `indexProductsById()`            | Index LinkedHashMap produit                  |

---

## 3. Cartographie des dépendances

```
DashboardService (~1785L)
    |
    ├── Repositories (3)
    |   ├── JpaProductRepository         (loadProductsForDashboard)
    |   ├── JpaStockBalanceRepository    (loadStockQuantities)
    |   └── JpaAuditLogRepository        (getRecentActivitiesData)
    |
    ├── Services (2)
    |   ├── InvoiceQueryService          (loadFacturesForDashboard → loadRecentFactures)
    |   └── DashboardOptimizationSettingsService  (loadRuntimeSettings → getOrCreateDefault)
    |
    ├── DTO Dashboard (10+)
    |   ├── DashboardResponse
    |   ├── DashboardEstimativePlanResponse
    |   ├── StatisticsDTO, MetricsDTO, KpiIndicatifsDTO
    |   ├── ProfitOptimizationDTO, OptimizationLineDTO
    |   ├── ConstraintDiagnosticDTO
    |   ├── ActivityDTO
    |   ├── ProjectionPointDTO, ProjectionScenarioDTO
    |
    ├── Domain entities (3)
    |   ├── ProductJpa
    |   ├── StockBalanceJpa
    |   └── AuditLogJpa
    |
    ├── Domain aggregates (2)
    |   ├── Facture, LigneFacture, FactureStatus
    |   └── TypeFacture
    |
    ├── Apache Commons Math (7 imports)
    |   └── SimplexSolver, LinearConstraint, LinearObjectiveFunction, etc.
    |
    └── Records internes (6)
        ├── RiskComputation, MonthWindow
        ├── ProductOptimizationInput
        ├── ForecastBacktestResult
        ├── OptimizationPlan
        └── OptimizationRuntimeSettings
```

### Dépendance critique : Facture (entity domaine)

`DashboardService` importe directement `Facture`, `LigneFacture`, `FactureStatus`, `TypeFacture` depuis `entities.facture` — c'est un couplage fort vers le noyau facturation qui devrait idéalement passer par une interface service.

---

## 4. Détection des responsabilités mélangées

### 4.1 Query + calcul métier + formatage

```java
getDashboardData()          // Query facade
  → loadProductsForDashboard()    // Query repository
  → loadStockQuantities()         // Query repository
  → loadFacturesForDashboard()    // Query service
  → buildStatistics()             // Calcul + mapping DTO
  → calculateMetrics()            // Calcul + mapping DTO
  → buildKpiIndicatifs()          // Calcul + mapping DTO
  → buildProfitOptimization()     // ALGORITHME COMPLEXE (LP Simplex)
  → getRecentActivitiesData()     // Query repository
```

Le mélange le plus préoccupant est l'optimisation linéaire (`buildProfitOptimization` → `solveWithSimplex` → 15 méthodes) logée au milieu des projections de dashboard.

### 4.2 Responsabilités détectées (5 zones)

| Zone              | Lignes approx. | Méthodes | Complexité |
| ----------------- | -------------- | -------- | ---------- |
| **Dashboard**     | ~50            | 6 public | Faible (orchestration) |
| **Stock queries** | ~150           | 8        | Faible     |
| **Sales queries** | ~200           | 12       | Moyenne    |
| **KPI Engine**    | ~300           | 10       | Élevée     |
| **Optimization**  | ~500           | 15       | Très élevée (algorithme LP) |
| **Projections**   | ~250           | 10       | Moyenne    |
| **Utilitaires**   | ~200           | 15       | Faible     |

---

## 5. Candidats d'extraction recommandés

> Classés par risque de régression croissant (du plus isolé au plus couplé).

### Candidat 1 — DashboardActivityQueryService (TRÈS FAIBLE RISQUE)

Méthodes : `getRecentActivities(int)` → `getRecentActivitiesData()` → `mapToActivityDTO()`
Dépendances : `JpaAuditLogRepository`
**Isolation quasi-parfaite** — aucune intersection avec le reste.

### Candidat 2 — DashboardSalesQueryService (RISQUE FAIBLE)

Méthodes : toutes les méthodes de type Sales/Facture (loading + filtrage + aggrégation)
- `loadFacturesForDashboard()`
- `sumSalesRevenueForWindow()`, `computeGrossProfitForWindow()`
- `extractPaidSalesInvoicesForWindow()`
- `estimateSalesCost()`, `estimateInvoiceCost()`, `sumInvoiceAmount()`
- `isSalesInvoice()`, `isSalesInvoiceForDemand()`, `isPurchaseInvoiceForStock()`
- `resolveRevenueTimestamp()`, `resolveInvoiceTimestamp()`, `resolveInvoiceBusinessDate()`
- `safeLines()`, `toQuantity()`
Ces méthodes sont des *queries* pures sur les factures. Elles sont appelées par `buildStatistics`, `calculateMetrics`, `buildKpiIndicatifs`, `estimateStockCoverageDays`, `computeNetInventoryFlowValue`.

### Candidat 3 — DashboardStockQueryService (RISQUE FAIBLE)

Méthodes :
- `loadProductsForDashboard()`, `loadStockQuantities()`
- `calculateTotalStockValue()`, `sumProductStockQuantity()`
- `estimateStockCoverageDays()`
- `indexProductsById()`, `isActiveProduct()`
- `resolveSalePrice()`, `resolvePurchasePrice()`, `resolveEffectiveUnitCost()`, `resolveUnitMargin()`

### Candidat 4 — DashboardKpiService (RISQUE MOYEN)

Méthodes :
- `buildKpiIndicatifs()`, `buildStatistics()`, `calculateMetrics()`
- `estimateDemandNextMonth()`, `estimateDemandFromReferenceMonth()`
- `computeDemandForecastBacktest()`, `extractSalesQuantitiesByMonth()`
- `computeNetInventoryFlowValue()`
- `estimateRevenueFromDemand()`, `estimateProfitFromDemand()`
- `computeRiskSummary()`, `computeProjectionConfidenceScore()`, `resolveConfidenceLevel()`
Ces méthodes *combinent* les données Stock + Sales. Elles sont transverses par nature.

### Candidat 5 — DashboardOptimizationService (RISQUE MOYEN-ÉLEVÉ)

Méthodes :
- `buildProfitOptimization()`
- `toOptimizationInput()`
- `solveLinearOptimizationPlan()` → `solveWithSimplex()` → `solveWithGreedyFallback()` → `buildPlanFromSolution()`
- `computeCategoryCaps()`
- `buildConstraintDiagnostics()`, `buildConstraintDiagnostic()`
- `loadRuntimeSettings()`, `sanitizePositive()`, `sanitizeIterations()`
- Records : `ProductOptimizationInput`, `OptimizationPlan`, `OptimizationRuntimeSettings`
C'est le bloc le plus volumineux (~500L) et le plus autonome — il pourrait vivre comme un service dédié avec sa propre configuration, sans dépendre du reste du dashboard.

### Candidat 6 — DashboardEstimativePlanService (RISQUE FAIBLE)

Méthodes :
- `getEstimativePlan(int horizonMonths)` (publique)
- `buildEstimativeInsights()`, `buildStrategicRecommendations()`
- `buildProjectionScenario()`
- `ratioPercent()`, `safeMoney()`, `positive()`, `safeDouble()`, `clampDouble()`, `safePercentChange()`, `safeRatioPercent()`, `roundPercent()`, `scaleMoney()`
- `monthWindow()`, `isInWindow()`, `resolveMonthIndex()`
- `normalize(String)`
- Records : `RiskComputation`, `MonthWindow`

Les utilitaires de ce groupe sont partagés — une extraction nécessite de les laisser dans DashboardService ou de les dupliquer.

---

## 6. Ordre d'extraction recommandé

```
Itération 1 : DashboardActivityQueryService     (risque: très faible, ~30L)
    ↓
Itération 2 : DashboardSalesQueryService        (risque: faible, ~200L)
    ↓
Itération 3 : DashboardStockQueryService         (risque: faible, ~150L)
    ↓ (checkpoint)
Itération 4 : DashboardOptimizationService       (risque: moyen-élevé, ~500L)
    ↓
Itération 5 : DashboardKpiService                (risque: moyen, ~300L)
    ↓ (checkpoint)
Itération 6 : DashboardEstimativePlanService     (risque: faible, ~250L)
    ↓
Résultat : DashboardService (~100L, pure facade orchestratrice)
```

> Les itérations 2 et 3 peuvent être fusionnées si SalesQuery + StockQuery partagent des méthodes utilitaires communes.

---

## 7. Règles pour l'extraction

1. **Aucun changement** de signature des méthodes publiques de `IDashboardService`
2. **Aucune dépendance REST** dans les nouveaux services (pas de `HttpServletRequest`, `@RequestParam`, etc.)
3. `@Transactional(readOnly = true)` conservé sur le facade
4. Les records internes (`RiskComputation`, `MonthWindow`, etc.) doivent être soit :
   - déplacés dans chaque service cible avec duplication (préféré pour l'isolation),
   - soit mutualisés dans un package `services/dashboard/model/`.
5. Après chaque itération : compilation + 649 tests verts.
6. Le **SimplexSolver** (Apache Commons Math) doit rester encapsulé dans `DashboardOptimizationService` — ne pas le remonter.

---

## 8. Conclusion

`DashboardService` (~1785L) est un agrégateur transversal avec **5 responsabilités distinctes** :

1. **Activité** (audit log) — la plus isolée
2. **Métier Query** (Stock + Sales) — fort couplage aux 3 repositories
3. **KPIs & indicateurs** — logique transverse qui combine Stock + Sales
4. **Optimisation linéaire** — algorithme LP autonome (~500L) avec Simplex
5. **Projections & Recommandations** — aval de l'optimisation

L'ordre d'extraction proposé maximise le ratio **réduction de lignes / risque de régression** en commençant par les blocs les plus isolés.

Prochaines étapes possibles :
- **Step 3.5.1** : Extraction `DashboardActivityQueryService` (30 min, risque très faible)
- **Step 3.5.2** : Extraction `DashboardSalesQueryService` + `DashboardStockQueryService`
- **Step 3.5.3** : Extraction `DashboardOptimizationService` (chantier principal, ~500L)

---
*Audit généré le 07/07/2026 — Aucun fichier Java modifié.*
