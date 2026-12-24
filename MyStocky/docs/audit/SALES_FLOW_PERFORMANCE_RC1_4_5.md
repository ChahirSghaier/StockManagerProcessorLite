# RC1.4.5.4 — Performance & Reliability Audit

**Date** : 2026-07-10
**Scope** : Verify bundle, runtime subscriptions, memory management, reliability
**Status** : PASS (issues documented for RC2)

---

## RxJS Subscriptions Cleanup

Sur **16 subscriptions** dans le flux vente, **15 utilisent `takeUntilDestroyed(this.destroyRef)`** :

| Fichier | Souscription | Cleanup | Verdict |
|---------|-------------|---------|---------|
| `sales-invoice.page.ts:401` | `barcode.barcodeDetected$` | `takeUntilDestroyed` | ✅ |
| `sales-invoice.page.ts:411` | `productsRepo.getById()` | `takeUntilDestroyed` | ✅ |
| `invoice-facade.service.ts:112` | `customerRepo.search()` | `takeUntilDestroyed` | ✅ |
| `invoice-facade.service.ts:147` | `inventory.loadActiveLocationMap()` | `takeUntilDestroyed` | ✅ |
| `invoice-facade.service.ts:177` | `domainService.hydrateLineStock()` | `takeUntilDestroyed` | ✅ |
| `invoice-facade.service.ts:238` | `domainService.searchLineProduct()` | `takeUntilDestroyed` | ✅ |
| `invoice-facade.service.ts:257` | `domainService.hydrateLineStock()` | `takeUntilDestroyed` | ✅ |
| `invoice-facade.service.ts:275` | `domainService.onLineUnitChanged()` | `takeUntilDestroyed` | ✅ |
| `invoice-facade.service.ts:353` | `validatePayment()` pipeline | `takeUntilDestroyed` + `finalize` | ✅ |
| `invoice-facade.service.ts:384` | `repository.cancel()` | `takeUntilDestroyed` | ✅ |
| `invoice-facade.service.ts:517` | `saveDraft()` pipeline | `takeUntilDestroyed` + `finalize` | ✅ |
| `invoice-facade.service.ts:533` | `loadDraft()` pipeline | `takeUntilDestroyed` + `finalize` | ✅ |
| `invoice-facade.service.ts:606` | `repository.exportReceipt()` | `takeUntilDestroyed` | ✅ |
| `product-business-search:108` | `terms.pipe(debounceTime(180))` | `takeUntilDestroyed` | ✅ |
| `product-business-search:122` | `repository.search()` | `takeUntilDestroyed` | ✅ |
| **`barcode-scanner:126`** | **`products.search().subscribe()`** | **Aucun cleanup** | **❌** |

---

## Scanner / Keyboard Listeners

### BarcodeScannerService (`barcode-scanner.service.ts`)

- [x] `fromEvent(window, 'keydown', { capture: true })` — `takeUntilDestroyed(this.destroyRef)` → **ne se désabonne jamais** (service root, durée de vie de l'app)
- [x] `fromEvent(window, 'keyup', { capture: true })` — idem
- [ ] `initElectronBridge()` : `window.electronAPI.onBarcodeScanned()` — **callback jamais retiré**
- [ ] `lookupAndEmit()` (ligne 126) : `this.products.search().subscribe({})` — **pas de cleanup** (pas de takeUntilDestroyed, pas de finalize)

**Risque** : En environnement Electron, les scans déclenchent des requêtes HTTP même après avoir quitté la page de vente.

---

## Timer / Debounce Cleanup

### Cart Save Timer (`invoice-facade.service.ts:416-422`)

- [x] `triggerCartSave()` : `clearTimeout` avant nouveau timer — pattern correct
- [x] Auto-nettoyage après exécution : `this.cartSaveTimer = null`
- [ ] **`clearCartDraft()` (ligne 447) ne vide pas le timer** → une sauvegarde programmée peut écraser le sessionStorage après `newSale()` ou `validatePayment()`.

**Risque** : Bas. Le timer redondant appelle `performCartSave()` qui détecte `createdInvoice() === null` et vide le storage. Pas de corruption de données, mais appel superflu.

### Focus Timeouts (`sales-invoice.page.ts`)

- [ ] `setTimeout(..., 0)` pour le focus (lignes 464, 507, 511, 673, 700) : **IDs non stockés, jamais nettoyés**
- [x] `IntersectionObserver.disconnect()` dans `ngOnDestroy` (ligne 479)

**Risque** : Très bas. Timeouts à délai zéro, exécutés quasi-immédiatement.

---

## API Resilience

### validatePayment() (`invoice-facade.service.ts:319-373`)

| Pattern | Présent ? | Ligne |
|---------|-----------|-------|
| `timeout(30000)` sur `pay()` | ✅ | 348 |
| Idempotency key (`crypto.randomUUID()`) | ✅ | 330 |
| Idempotency key réutilisée create+pay | ✅ | 334-348 |
| Idempotency key nettoyée (success) | ✅ | 360 |
| Idempotency key nettoyée (rollback) | ✅ | 389, 395 |
| Idempotency key nettoyée (newSale) | ✅ | 490 |
| `finalize(() => saving.set(false))` | ✅ | 350 |
| `catchError` dans le pipe | ❌ | Erreur gérée dans `subscribe.error` seulement |
| `retry` / `retryWhen` | ❌ | Pas de retry pour erreurs transitoires |

### extractError() (`invoice-facade.service.ts:712-720`)

| Type d'erreur | Géré ? | Comportement |
|---------------|--------|-------------|
| `HttpErrorResponse` (string body) | ✅ | Message retourné |
| `HttpErrorResponse` (object body) | ✅ | `message` ou `error` property |
| `HttpErrorResponse` (autre) | ✅ | `"HTTP {status}"` |
| `Error` object | ❌ | Message générique perdu |
| `TimeoutError` (RxJS) | ❌ | Message générique perdu |
| String/autre | ❌ | Message générique |

### Rollback resilience (`invoice-facade.service.ts:375-398`)

- [x] Cascade `cancel()` → `delete()` → `of(undefined)`
- [x] Ne jette jamais pendant le rollback

---

## Bundle Size

- [ ] Pas de tag `RC-1-FREEZE` pour comparaison bundle
- [x] Aucun import nouveau dans RC1.4 qui n'existait pas déjà (mêmes modules Angular, mêmes libs)

---

## Résumé des Problèmes

| # | Sévérité | Fichier:ligne | Description |
|---|----------|---------------|-------------|
| C1 | **P1** | `barcode-scanner:126` | `lookupAndEmit().subscribe()` sans cleanup — HTTP appelé même après destruction du composant |
| C2 | **P1** | `barcode-scanner:111-119` | Callback Electron `onBarcodeScanned` jamais retiré — continue après `deactivate()` |
| H1 | **P2** | `barcode-scanner:56-63` | Listeners `keydown`/`keyup` (capture) persistants pour toute la durée de l'app |
| H2 | **P2** | `facade:447-449` | `clearCartDraft()` ne vide pas `cartSaveTimer` |
| H3 | **P2** | `facade:712-720` | `extractError()` ne gère pas `Error` / `TimeoutError` — messages spécifiques perdus |

---

## Résultat

```
Performance Status: PASS

Issues:
P0: (none)
P1: C1, C2 — barcode-scanner subscriptions/callbacks cleanup manquant
P2: H1, H2, H3 — listeners persistants, timer race, extractError limité
```

**Note** : Aucun problème ne bloque le freeze RC1.4. Les fuites listeners du scanner sont pré-existantes et n'impactent pas le flux vente direct. Les correctifs sont à planifier dans RC2.
