# P1.2.0 — Audit Dual-Return Backend Inventory

## Résumé

**8 contrôleurs dual-return** (`ResponseEntity<?>` avec branche `List`/`Page`) identifiés.
**20 contrôleurs raw-List** (toujours `List<T>`, jamais paginés) identifiés.
**4 hubs d'adaptation frontend** pour gérer le double format.

---

## Phase A — Endpoints dual-return (migrants immédiats)

Ces endpoints ont déjà un frontend migré vers `listByQuery`/`PagedResponse`.
La branche `List<T>` peut être supprimée sans risque de régression.

| # | Controller | Endpoint | Branche List | Branche Page | Frontend | Risque |
|---|-----------|----------|-------------|-------------|----------|--------|
| 1 | `ServiceExecutionController` | `GET /admin/services/executions` | `List<ServiceExecutionJpa>` | `PagedResponse<ServiceExecutionResponse>` | Migré (listExecutions → store) | ✅ Faible |
| 2 | `AdminUserController` | `GET /admin/users` | `List<AdminUserResponse>` | `PagedResponse<AdminUserResponse>` | Adapté (dual-branch repo) | ⚠️ Moyen |
| 3 | `InventoryReservationController` | `GET /admin/inventory/reservations` | `List<ReservationResponse>` | `PagedResponse<ReservationResponse>` | Migré (store) | ✅ Faible |
| 4 | `ReturnController` | `GET /admin/returns` | `List<Map<String,Object>>` | `PagedResponse<Map<String,Object>>` | Migré (store) | ✅ Faible |
| 5 | `PurchaseOrderController` | `GET /admin/procurement/purchase-orders` | `List<PurchaseOrderResponse>` | `PagedResponse<PurchaseOrderResponse>` | Migré (store) | ✅ Faible |
| 6 | `TransferController` | `GET /admin/transfers` | `List<Map<String,Object>>` | `PagedResponse<Map<String,Object>>` | Migré (store) | ✅ Faible |
| 7 | `FactureController` | `GET /factures` | `List<FactureResponse>` | `PagedResponse<FactureResponse>` | Migré (listByQuery) | ✅ Faible |
| 8 | `AuditController` | `GET /api/audit` | `List<AuditLogJpa>` | `PagedResponse<AuditLogJpa>` | Backend seul | ✅ Faible |

### Sous-phases A

1. **A.1** — Supprimer branche `List` des 6 contrôleurs à risque faible (1,3,4,5,6,7,8)
2. **A.2** — Migrer `AdminUserController` (2) : supprimer branche `List` APRÈS avoir nettoyé le dual-branch frontend

---

## Phase B — Endpoints raw-List (à paginer)

Ces endpoints retournent toujours `List<T>` sans pagination.
Ils doivent migrer vers `PagedResponse`.

### B.1 — Critique métier (volume potentiel élevé)

| # | Controller | Endpoint | Priorité |
|---|-----------|----------|----------|
| 1 | `CustomerController` | `GET /customers` | Haute |
| 2 | `CustomerController` | `GET /customers/active` | Haute |
| 3 | `CustomerController` | `GET /customers/search` | Haute |
| 4 | `SupplierController` | `GET /admin/suppliers` | Haute |
| 5 | `ServiceDefinitionController` | `GET /services` | Haute |
| 6 | `ServiceDefinitionController` | `GET /services/active` | Haute |

### B.2 — Secondaire (volume faible ou usage ponctuel)

| # | Controller | Endpoint | Priorité |
|---|-----------|----------|----------|
| 7 | `AdminPromotionController` | `GET /admin/promotions` | Moyenne |
| 8 | `AdminStockLocationController` | `GET /admin/stock-locations/active` | Moyenne |
| 9 | `AgentStockLocationController` | `GET /api/stock-locations/active` | Moyenne |
| 10 | `AdminInventoryController` | `GET /admin/inventory/{locationId}` | Moyenne |
| 11 | `AdminStockDashboardController` | `GET /admin/stock-dashboard/locations/{locationId}/products` | Moyenne |
| 12 | `CategorieController` | `GET /categories` | Moyenne |
| 13 | `CategorieController` | `GET /categories/all` | Moyenne |
| 14 | `ProduitController` | `GET /produits/stock-movements` | Moyenne |
| 15 | `ProduitImageController` | `GET /produits/{prod_id}/images` | Moyenne |
| 16 | `NotificationController` | `GET /notifications` | Moyenne |
| 17 | `InventorySessionController` | `GET /inventory-sessions` | Moyenne |

### B.3 — Legacy / Usage interne

| # | Controller | Endpoint | Priorité |
|---|-----------|----------|----------|
| 18 | `ProduitController` | `GET /produits/recent-activity` | Basse (bounded by limit) |
| 19 | `CacheStatsController` | `GET /admin/cache/stats` | Basse (admin tool) |

---

## Phase C — Analytics bornés (exceptions documentées)

Ces endpoints retournent `List<T>` mais sont naturellement bornés par un paramètre `limit`.
Conservés en l'état comme exceptions documentées à A5-R4.

| # | Controller | Endpoint | Borne |
|---|-----------|----------|-------|
| 1 | `DashboardController` | `GET /dashboard/settlement-priorities` | limit=5 |
| 2 | `DashboardController` | `GET /dashboard/product-profitability` | limit=10 |
| 3 | `DashboardController` | `GET /dashboard/rotation-stock` | limit=50 |
| 4 | `DashboardController` | `GET /dashboard/dead-stock` | days param |
| 5 | `DashboardController` | `GET /dashboard/product-health` | days param |
| 6 | `PricingAnalyticsController` | `GET /pricing-analytics/products` | limit=10 |
| 7 | `PricingAnalyticsController` | `GET /pricing-analytics/services` | limit=10 |
| 8 | `ServiceRevenueController` | `GET /service-revenue/top` | limit=5 |
| 9 | `ServiceRevenueController` | `GET /service-revenue/trend` | months=12 |
| 10 | `StockBalanceController` | `GET /api/stock-balance/per-location` | borné par nature |

---

## Frontend — Hubs d'adaptation dual-return

Ces fichiers frontend doivent être nettoyés APRÈS la migration backend correspondante.

### Critique — admin-user.repository.ts

```typescript
// L.22-44 — Dual-branch complet
if (response && response.content) {
  // PagedResponse path
} else {
  // Raw array fallback — À SUPPRIMER après migration
}
```

**Action:** Supprimer la branche `else` (raw array) APRÈS migration du `AdminUserController`.

### À surveiller — category.repository.ts

```typescript
// L.30-42 — Wrapper raw array → PagedResponse
// Dépend de GET /categories qui retourne encore List<T>
```

**Action:** Migrer `CategorieController` vers `PagedResponse`, puis simplifier le repo.

---

## Règle de suppression

Pour chaque endpoint dual-return migré :

```
AVANT:
  GET /api/endpoint
  → Si page/pageSize: { content: [...], page: 0, totalElements: N }
  → Sinon: [...]

APRÈS:
  GET /api/endpoint  
  → Toujours: { content: [...], page: 0, pageSize: 20, totalElements: N, totalPages: M, hasNext: bool, hasPrevious: bool }
```

**Contrat unique. Plus de branche conditionnelle.**

---

## Ordre d'exécution recommandé

```
Phase A.1 (6 contrôleurs risque faible)
  ↓
Phase A.2 (AdminUserController + nettoyage frontend)
  ↓
Phase B.1 (6 endpoints critiques métier)
  ↓
Phase B.2 (11 endpoints secondaires)
  ↓
Phase C (10 endpoints analytics — documenter, ne pas migrer)
  ↓
Nettoyage frontend (supprimer les 4 hubs d'adaptation)
  ↓
Validation: npm run arch:check → 0 violations A5-R4
```
