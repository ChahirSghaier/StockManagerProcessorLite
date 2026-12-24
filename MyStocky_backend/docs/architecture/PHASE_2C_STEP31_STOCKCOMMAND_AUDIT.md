# Phase 2C — Step 3.1 : StockCommandService Audit

## Métriques

| Métrique | Valeur |
|----------|--------|
| Lignes | 743 |
| Méthodes publiques | 5 |
| Méthodes privées | 13+ |
| Dépendances injectées | 10 (2 optionnelles) |
| Callers directs (prod) | 1 (StockService facade) |
| Callers indirects (prod) | 7 (ProduitService, StockImpactCalculator, VenteProcessor, etc.) |

## Architecture actuelle

```
StockService (facade, implémente IStockService)
    └── StockCommandService (743 lignes)
            │
            ├── initStock()             ← ProduitService.createProduit()
            ├── adjustStock()           ← ProduitService + StockConsistencyChecker
            ├── decrementStock()        ← (non utilisé en prod directement)
            ├── decrementStockBatch()   ← VenteProcessor
            └── applyStockDeltaBatch()  ← 5 callers (factures, achats, retours, legacy)
```

L'injection est indirecte : les callers injectent `IStockService` (Spring → `StockService` → `StockCommandService`).

## Plan d'extraction

### Extraction 1 — StockDeltaBatchService

**Responsabilité** : Opérations batch sur le stock (décréments multi-produits, delta batch, résolution d'unités).

**Méthodes à extraire :**
- `applyStockDeltaBatch(List<StockDeltaLine>, String)` → core method (~150 lignes)
- `decrementStock(String, String, Double, String)` → wrapper simple
- `decrementStockBatch(List<StockDecrementLine>, String)` → conversion + délégation
- `resolveLineUnitsAgainstProductStock(...)` → résolution unités
- `createStockInfoForPositiveDelta(...)` → création stock info pour nouveaux produits
- `sanitizeDeltaLine(...)` → validation/sanitization
- `loadProductJpasByIds(...)` → chargement batch produits
- `loadStockWithBalances(...)` → chargement stock avec balances
- `recalculerStatutStock(...)` → calcul statut produit

**Dépendances à migrer :**
- `JpaProductRepository`
- `JpaStockBalanceRepository`
- `StockWriteService`
- `StockUnitConverter`
- `ProductJsonParser`
- `InventoryWriteGuard` (optionnel)
- `StockJsonWriteModeConfig` (optionnel)
- `StockThresholdPolicy`
- `StockMetricsCalculator`
- `NotificationService`
- `CurrentUserProvider`

### Extraction 2 — StockAdjustService

**Responsabilité** : Ajustement unitaire de stock (IN/OUT/TRANSFER pour un produit).

**Méthodes à extraire :**
- `adjustStock(ProductJpa, AdjustStockRequest, String)` → core adjust (~70 lignes)
- `resolveUnitForAdjust(...)` → résolution unité
- `applyResolvedUnitConversion(...)` → conversion unité
- `getOrCreateStockInfo(...)` → get ou create stock info
- `resolveOperationType(...)` → parsing du type d'opération
- `applyRegularDelta(...)` → application delta IN/OUT
- `applyTransfer(...)` → transfert entre localisations
- `availableUnits(...)` → liste unités disponibles

**Dépendances à migrer :**
- `StockUnitConverter`
- `StockThresholdPolicy`
- `StockMetricsCalculator`
- `CurrentUserProvider`
- `AgentDailySessionService`
- `InventoryWriteGuard` (optionnel)
- `StockJsonWriteModeConfig` (optionnel)
- `ProductJsonParser`
- `NotificationService`

### Extraction 3 — StockInitService

**Responsabilité** : Initialisation du stock à la création d'un produit.

**Méthode :**
- `initStock(ProductJpa, CreateProduitRequest)` → stock initial (~50 lignes)

**Partage** : utilise `loadStockWithBalances()`, `recalculerStatutStock()`, `productJsonParser` — méthodes/dépendances communes avec `StockDeltaBatchService`.

## Ordre d'extraction recommandé

1. **StockDeltaBatchService** — le plus gros morceau, le plus de callers, le plus testé
2. **StockAdjustService** — dépend de StockUnitConverter et StockThresholdPolicy
3. **StockInitService** — le plus petit, un seul caller

Après extraction, `StockCommandService` devient une classe vide ou est supprimée. `StockService` (la facade) injecte les 3 nouveaux services et délègue.

## Tests impactés

- `StockServiceBatchTest.java` — teste directement `StockCommandService` (via `@InjectMocks`). Devra être mis à jour pour injecter `StockDeltaBatchService` et `StockAdjustService`.
- `PurchaseToSaleIntegrationTest.java` — utilise `IStockService` → inchangé si `StockService` facade est maintenue.

## Risques

1. **Méthodes partagées** : `loadStockWithBalances()`, `recalculerStatutStock()`, `notifyThresholdCrossing()` sont appelées par plusieurs méthodes. La duplication doit être évitée :
   - Soit les placer dans une classe utilitaire statique partagée
   - Soit les laisser dans un service et injecter ce service
2. **StockInfo manipulation** : les méthodes `consumeFromLocation()`, `addToLocation()`, `ensureLocationDistribution()` sont importées statiquement depuis `StockLocationSupport`. Elles resteront importées dans chaque service extrait (pas de changement).
3. **Tests** : `StockServiceBatchTest` utilise `@InjectMocks` sur `StockCommandService` — cassera après extraction. À migrer vers les nouveaux services.

---

*Audit généré le 2026-07-07 — Phase 2C Step 3.1*
