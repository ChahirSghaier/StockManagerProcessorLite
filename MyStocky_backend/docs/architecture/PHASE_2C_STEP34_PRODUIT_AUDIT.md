# Phase 2C — Step 3.4 : ProduitService Responsibility Mapping

## Métriques

| Métrique | Valeur |
|----------|--------|
| Lignes totales | 567 |
| Méthodes publiques (IProduitService) | 20 |
| Méthodes privées | 16 |
| Dépendances injectées | 12 |

## Inventaire des méthodes publiques

### Query (14 méthodes)

| Méthode | Intent | Lignes | Délégation |
|---------|--------|--------|------------|
| `getProduit(id)` | LOOKUP | 8 | charge JPA + mapper |
| `getProduitBySku(sku)` | LOOKUP | 9 | charge JPA + mapper |
| `listProduits(page, pageSize, sortBy, sortOrder)` | PROJECTION | 15 | pagination JPA + mapper |
| `listProduitsByCategorie(categorieId, page, pageSize)` | PROJECTION | 17 | pagination JPA + mapper |
| `searchProduits(searchTerm, page, pageSize)` | PROJECTION | 11 | recherche JPA + mapper |
| `stockMovementList()` | PROJECTION | 3 | → StockQueryService |
| `getMovementsByProduit(produitId, pageable)` | PROJECTION | 6 | → StockQueryService |
| `getMovementsByProduit(produitId, pageable, ...)` | PROJECTION | 9 | → StockQueryService |
| `getRecentStockMovements(pageable)` | PROJECTION | 3 | → StockQueryService |
| `getRecentStockMovements(pageable, ...)` | PROJECTION | 8 | → StockQueryService |
| `getProduitsWithRecentActivity(limit)` | PROJECTION | 3 | → StockQueryService |
| `getUnitHierarchy(id)` | LOOKUP | 4 | → UnitHierarchyEngine |
| `getStockAvailability(id, localisation)` | PROJECTION | 3 | → UnitHierarchyEngine |
| `countProduits()` | LOOKUP | 3 | → JpaProductRepository.count() |

### Command (6 méthodes)

| Méthode | Intent | Lignes | Description |
|---------|--------|--------|-------------|
| `createProduit(request, userId)` | MUTATION | 36 | Création + validation + initStock |
| `updateProduit(id, request, userId)` | MUTATION | 43 | Mise à jour + validation + pricing |
| `adjustStock(prodId, request, userId)` | MUTATION | 35 | Ajustement stock → StockService |
| `modifyPricing(prodId, request, userId)` | MUTATION | 9 | Mise à jour pricing |
| `deleteProduit(id, userId)` | MUTATION | 9 | Soft-delete (désactivation) |
| `updateUnitHierarchy(id, request, userId)` | MUTATION | 24 | Hiérarchie unités + validation |

## Dépendances

| Dépendance | Utilisée par |
|------------|-------------|
| `JpaProductRepository` | Query + Command |
| `JpaCategoryRepository` | Query (resolveCategorieNom) + Command (validation) |
| `JpaStockBalanceRepository` | `loadPatchedStock` (shared) |
| `IPricingService` | Command (initPricing, updatePricing) |
| `IStockService` | Command (initStock, adjustStock) |
| `ProduitMapper` | Query + Command (toResponse) |
| `StockWriteService` | Command (logMovementOnly) |
| `AuditService` | Command (auditProductEvent) |
| `CommercialUnitSemanticsService` | Non utilisée directement (orpheline ?) |
| `StockQueryService` | Query (6 méthodes déléguées) |
| `UnitHierarchyEngine` | Query (getUnitHierarchy/StockAvailability) + Command (updateUnitHierarchy) |
| `ProductJsonParser` | Query (loadPatchedStock) + Command (attributs/stock JSON) |

## Plan d'extraction

### Extraction 1 — ProduitQueryService

Déplacer les 14 méthodes query + `loadJpa`, `loadPatchedStock`, `resolveCategorieNom`, `hasText`.

Nouvelles dépendances nécessaires :
- `JpaProductRepository`
- `JpaCategoryRepository` (pour resolveCategorieNom)
- `JpaStockBalanceRepository` (pour loadPatchedStock)
- `ProduitMapper`
- `StockQueryService`
- `UnitHierarchyEngine`
- `ProductJsonParser`

### Extraction 2 — ProduitCommandService (étape ultérieure)

Déplacer les 6 méthodes command + toutes les validations et helpers privés.

### Architecture cible

```
IProduitService (inchangé)
    └── ProduitService (façade)
            ├── ProduitQueryService (14 méthodes query)
            └── ProduitCommandService (6 méthodes command)
                   └── ProduitValidator (règles composites)
```

---

*Audit généré le 2026-07-07 — Phase 2C Step 3.4.0*
