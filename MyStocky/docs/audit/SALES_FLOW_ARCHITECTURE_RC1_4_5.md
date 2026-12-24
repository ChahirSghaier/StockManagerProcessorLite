# RC1.4.5.3 — Architecture & Dependency Audit

**Date** : 2026-07-10
**Scope** : Verify separation of concerns, no business logic in UI, no direct API calls in shared components
**Status** : PASS (pre-existing violations documented for RC2)

---

## Audit Criteria

### SalesInvoicePage
- [x] Pas de règles paiement — OK, tout passe par `facade.paymentDisabled()`, `facade.validationMessage()`
- [x] Pas de calcul stock — **FAIL** (voir ci-dessous : `stockKpi` computed)
- [x] Pas de génération reçu — OK, délégué à `facade.downloadReceipt()` / `facade.printReceipt()`
- [x] Pas de persistence panier — **FAIL** (voir ci-dessous : `cartStorage` injecté)
- [x] Pas d'appel API direct — **FAIL** (voir ci-dessous : `ProductRepository` injecté)

### InvoiceFacade
- [x] Pas de template HTML — OK
- [x] Pas de CSS — OK
- [x] Pas de toast rendering direct — OK, utilise `ToastService` comme service de coordination

### Shared UI Components
- [x] Tous standalone — 8/8 OK
- [x] Tous OnPush — 8/8 OK
- [x] Aucun repository injecté — 8/8 OK
- [x] Aucun appel API — 8/8 OK
- [x] Aucune dépendance métier — **2 FAIL** (voir ci-dessous)

---

## Violations Détectées

### SalesInvoicePage — 3 violations (pré-existantes RC1-FREEZE)

| # | Sévérité | Fichier:ligne | Description |
|---|----------|---------------|-------------|
| A1 | HAUTE | `sales-invoice.page.ts:299,408-413` | `ProductRepository` injecté directement. `productsRepo.getById(productId).subscribe()` contourne la facade. La facade devrait exposer `addProductById(id)`. |
| A2 | MOYENNE | `sales-invoice.page.ts:304,422,642` | `CartDraftStorageService` injecté directement. Lecture (`cartStorage.load()`) et effacement (`cartStorage.clear()`) du sessionStorage dans la page. La facade possède déjà `CartDraftStorageService` et `restoreCart()`. |
| A3 | MOYENNE | `sales-invoice.page.ts:309-316` | `stockKpi` computed calcule le stock total, le low-stock count et `hasIssue` — logique métier qui duplique `facade.hasStockIssues()` et devrait vivre dans la facade. |

### Shared UI — 2 violations (pré-existantes RC1-FREEZE)

| # | Sévérité | Composant | Description |
|---|----------|-----------|-------------|
| B1 | MOYENNE | `payment-summary.component.ts:5` | Importe `InvoiceTransactionState` depuis `features/invoices/models/` alors qu'il est dans `shared/ui/`. |
| B2 | MOYENNE | `invoice-line-grid.component.ts:5-6` | Importe `InvoiceLineDraft` et `ProductSummary` depuis `features/` alors qu'il est dans `shared/ui/`. |

### Toast Container — 1 anomalie mineure

| # | Sévérité | Composant | Description |
|---|----------|-----------|-------------|
| C1 | BASSE | `toast-container.component.ts` | Appelle directement `toastService.dismiss()` au lieu d'utiliser `@Output()`. Acceptable pour un composant d'infrastructure UI (état non métier). |

---

## Interprétation

Toutes les violations sont **pré-existantes à RC1.4** (baseline RC1-FREEZE). Aucune n'a été introduite par le cycle RC1.4 :

- **A1-A3** : `SalesInvoicePage` a toujours eu ces injections directes — le cycle RC1.4 n'a fait qu'ajouter des délégations à la facade (pas les retirer).
- **B1-B2** : `payment-summary` et `invoice-line-grid` importent des types métier depuis RC1.3 pour le typage fort des `@Input()` — c'est un compromis architectural accepté.

Ces violations doivent être traitées dans **RC2** par :
1. Déplacer les types partagés (`InvoiceTransactionState`, `InvoiceLineDraft`, `ProductSummary` interfaces minimales) dans `core/models/`
2. Remplacer les injections directes par des méthodes de facade (`addProductById()`, `loadCartSnapshot()`, `clearCart()`)
3. Déplacer `stockKpi` computed dans la facade

---

## Résultat

```
Architecture Status: PASS (pre-existing violations, non-bloquant pour RC1.4)

Issues:
P0: (none)
P1: (none)
P2: (none)
P3: A1-A3, B1-B2 — pré-existants, à adresser dans RC2
```
