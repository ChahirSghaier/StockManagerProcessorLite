# SMP Lite — Warehouse Domain Migration Status

**Date:** 2026-07-16  
**Status:** COMPLETED

## Résumé

Migration complète du modèle legacy (multi-warehouse, types libres, création implicite) vers un modèle domaine strict (LocationFactory, enums, invariants).

## Phases

| Phase | Description | Statut | Date |
|-------|------------|--------|------|
| P0 | Architecture stabilization | ✅ | 2026-07-15 |
| P0.8 | Frontend contract freeze | ✅ | 2026-07-15 |
| P1 | Domain factory migration | ✅ | 2026-07-16 |
| P2 | Organization UX migration | ✅ | 2026-07-16 |
| P3 | Legacy removal | ✅ | 2026-07-16 |
| P4 | Documentation v2.0 | ✅ | 2026-07-16 |

## Restant

| Phase | Description | Statut | Priorité |
|-------|------------|--------|----------|
| P5 | Stock authority migration (`stock_json` → `StockBalanceJpa`) | ⏳ | Haute |
| P6 | Advanced inventory (inventaire avancé, réconciliation) | ⏳ | Moyenne |

## Métriques

| Métrique | Avant | Après |
|----------|-------|-------|
| `new StockLocationJpa()` hors Factory | ~8 | **0** |
| Sources de vérité parallèles | 2 (`stock_json` + `stock_balances`) | 1 (P5) |
| Types d'emplacements | 8+ (AISLE, SHELF, HOME, WAREHOUSE, STORE...) | **4** (STORE, RESERVE, VEHICLE, CUSTOM) |
| Pages warehouse CRUD | 3 | **0** |
| Tests | ~700 | 732 (0 nouveau failure) |
| Erreurs TS frontend | 2 | **0** |

## Architecture final

```
Controller → Service → LocationFactory → Repository
                        ↕
                  LocationCodePolicy
                  LocationHierarchyPolicy

Presentation:
  LocationDisplayHelper (read-only, pas de décision métier)
```
