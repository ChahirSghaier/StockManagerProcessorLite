# Component Audit — MyStocky Frontend

**Date:** 13 July 2026  
**Version:** SMP Lite 1.0.0 RC1  
**Scope:** All `.component.ts` and `.page.ts` files under `src/app/`

---

## Summary

| Status | Count | Details |
|--------|-------|---------|
| **ACTIVE** | 60 | Referenced and used in templates |
| **DELETED** | 4 files (2 folders) | `StockInitializationModalComponent`, old `graph-renderer/` |
| **POTENTIALLY DEAD** | 0 | (all resolved) |

---

## Deletions (this phase)

| Component | Folder | Lines | Reason |
|-----------|--------|-------|--------|
| `StockInitializationModalComponent` | `features/stock/components/stock-initialization-modal/` | 282 | 0 references, selector never used |
| `GraphRendererComponent` (old) | `features/causal/graph-renderer/` | 144 + 3 model files | Replaced by `features/causal/components/graph-renderer.component.ts` |

All imports updated:
- `causal-debugger-invariant.spec.ts` — now imports from `../components/graph-renderer.component`
- `causal-visualization-invariant.spec.ts` — now imports from `../components/graph-renderer.component`

---

## Potentially Dead Components (none remaining)

Both previously identified orphaned components have been deleted.

### Deleted this phase

| Component | File | Reason |
|-----------|------|--------|
| `PeripheralConfigComponent` | `features/settings/components/peripheral-config.component.ts` | 0 references, no usage |
| `InvoiceStatusBadgeComponent` | `features/invoices/components/invoice-header/invoice-status-badge.component.ts` | 0 references, no usage |

---

## Component Inventory

### Shared UI (22 components)
All 22 shared components in `shared/ui/` are ACTIVE.

### Causal (4 components, 11 pages)
- `GraphRendererComponent` — ACTIVE (relocated to `components/`)
- `CausalInspectorComponent`, `CausalDiffCompareComponent`, `CausalReplayTimelineComponent` — ACTIVE
- All 11 causal pages — ACTIVE (route-referenced)

### Dashboard (5 components, 1 page)
All ACTIVE.

### Invoices (7 components, 8 pages)
- 6 components ACTIVE
- `InvoiceStatusBadgeComponent` — POTENTIALLY DEAD
- All 8 invoice pages ACTIVE

### Products (9 components, 7 pages)
All ACTIVE.

### Settings (3 components, 6 pages)
- `DigitalStampConfigComponent`, `SettingsTipsComponent` — ACTIVE
- `PeripheralConfigComponent` — POTENTIALLY DEAD
- All 6 settings pages ACTIVE

### Stock (1 component, 10 pages)
All ACTIVE.

### Admin (13 pages)
All ACTIVE (route-referenced).

### Remaining features
All pages in `auth/`, `entity/`, `inbox/`, `license/`, `pos-management/`, `reports/`, `setup/`, `stock-info/`, `users/`, `welcome/` — ACTIVE.

---

## Notes
- `app-dashboard-page` selector duplicate resolved: stock dashboard → `app-stock-dashboard-page`, main dashboard → `app-main-dashboard-page`.
- Path aliases (`@core/`, `@models/`, `@services/`, `@stores/`) verified correct in all imports.
- No broken imports detected across the codebase.
- `stock-intent.factory.ts` relative imports updated to `@core/` alias.
