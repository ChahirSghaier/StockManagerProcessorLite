# Audit d'alignement Backend ↔ Frontend — Module Stock

Date : 2026-07-15  
Périmètre : Toutes les pages, services, stores, modèles du module `features/stock/`  
Méthode : Revue exhaustive page par page, comparaison DTO/endpoint backend vs types/appels frontend

---

## Résumé

| Sévérité | Nb |
|----------|----|
| 🔴 Critique | 2 |
| 🟡 Modéré | 3 |
| 🟢 Faible | 3 |
| ✅ Aligné | 9 pages / 7 services / 7 stores |

---

## 🔴 Critiques

### C1 — Point mort manquant `POST /admin/stock/movements`

**Fichier(s) :**
- `frontend: stock-movement.service.ts:36-41` — appelle `POST /admin/stock/movements`
- `frontend: entry.page.ts:240-246` — utilise `movementStore.initializeStock()`
- `frontend: stock-movement.store.ts:34-46` — délègue au service

**Problème :** Aucun contrôleur backend n'expose `POST /api/admin/stock/movements`.  
La recherche `grep -r "stock/movements" *.java` dans le backend ne retourne **aucun résultat**.

**Conséquence :** Toutes les entrées de stock (entry.page.ts) échouent en 404. La fonctionnalité d'initialisation/entrée stock est **totalement cassée**.

**Piste :** Le endpoint `PATCH /api/produits/{prod_id}/stock` existe dans `ProduitController.adjustStock()` et pourrait être utilisé via `adjustStock()` du store (déjà utilisé par la page exit). Il faudrait remplacer l'appel à `initializeStock` par `adjustStock` avec `operationType: 'ENTREE'` ou `operationType: 'INITIALISATION'`.

---

### C2 — Double système de types d'emplacement (stale)

**Fichier(s) :** `frontend: location.model.ts:1-30`, `location-tree.page.ts:22`

**Problème :** Deux modèles de types coexistent :

| Système | Enum/Types | Utilisé par |
|---------|-----------|-------------|
| **Ancien** (`location.model.ts`) | `WAREHOUSE`, `ZONE`, `SHELF`, `BIN` | `location-tree.page.ts`, `location.service.ts`, `LocationStore` |
| **Nouveau** (`stock.model.ts`) | `STORE`, `AISLE`, `SHELF`, `RESERVE`, `HOME`, `VEHICLE`, `WAREHOUSE`, `CUSTOM` | `stock-location-config.page.ts`, `stock.repository.ts` |

Les maps de conversion dans `location.model.ts` sont obsolètes :

```typescript
// Stale — mappe vers MAGASIN/RAYON/DOMICILE que le backend n'utilise plus
const BACKEND_TYPE_MAP = {
  WAREHOUSE: 'MAGASIN',   // backend attend maintenant 'STORE'
  ZONE: 'RAYON',           // backend attend 'AISLE'
  SHELF: 'RAYON',          // backend attend 'SHELF'
  BIN: 'DOMICILE',         // backend attend 'HOME'
};

// Ne couvre pas les nouveaux types backend (STORE, AISLE, SHELF, etc.)
const FRONTEND_TYPE_MAP = {
  MAGASIN: 'WAREHOUSE',
  RAYON: 'SHELF',
  DOMICILE: 'BIN',
  DEPOT: 'WAREHOUSE',
  SAV: 'ZONE',
  TRANSIT: 'ZONE',
};
```

**Conséquence :**
1. Créer un emplacement depuis l'arbre (`location-tree.page.ts`) envoie les types historiques (`MAGASIN`, `RAYON`, `DOMICILE`) que le backend ne reconnaît plus
2. Lire l'arbre depuis le backend renvoie les nouveaux types ; faute de mapping, ils passent en clair et s'affichent mal dans l'interface arbre
3. Les icônes et libellés (`locationTypeIcon`, `locationNameKey`) ne couvrent pas les valeurs que l'arbre produit (`WAREHOUSE`, `ZONE`, `BIN`)

---

## 🟡 Modérés

### M1 — `location.service.ts` type de retour tronqué pour `listActive()`

**Fichier :** `frontend: location.service.ts:42-46`

Le type de retour déclaré omet 7+ champs que le backend `StockLocationActiveResponse` envoie :

```typescript
// Déclaré (tronqué) :
{ code, label, totalQuantity, quantitySummary, productCount, active }

// Backend envoie aussi :
// type, description, parentCode, displayOrder, childrenCount,
// movementCount, configured, quantityByBaseUnit
```

**Impact :** Les données supplémentaires sont reçues mais perdues dans le typage. L' `ActiveLocation` du `LocationStore` (location.store.ts:6-13) est aussi tronqué. La page `stock-location-detail.page.ts` utilise `StockRepository.listActiveLocations()` qui retourne `StockLocationSummary` (complet), pas le service tronqué — donc la page détail n'est pas impactée. Mais le store reste incomplet.

---

### M2 — `StockMovement` frontend manque 3 champs du backend

| Champ backend | Dans frontend ? |
|--------------|-----------------|
| `uniteSaisie` | ❌ |
| `quantiteSaisie` | ❌ |
| `quantiteConvertie` | ❌ |

**Fichier :** `frontend: stock.model.ts:87-107` vs `backend: StockMovementResponse`

**Impact :** Faible — ces champs ne sont pas utilisés dans les templates actuels. Ils le seront si un affichage « unité saisie → unité stock » est ajouté.

---

### M3 — `normalizeCode()` sur-normalise vs backend

**Fichier :** `frontend: stock-utils.ts:66-72`

```typescript
export function normalizeCode(code?: string): string {
  return String(code || '')
    .trim().toUpperCase()
    .replace(/[^A-Z0-9]+/g, '_')  // <— remplace espaces/tirets par _
    .replace(/^_+|_+$/g, '');
}
```

Le config page utilise `(code || '').trim().toUpperCase()` sans transformation en underscore. Le backend ne normalise plus les codes en underscore. Il y a une incohérence : `normalizeCode("MAIN-STORE")` → `"MAIN_STORE"` alors que le backend attendrait `"MAIN-STORE"`.

---

## 🟢 Faibles

### W1 — `StockLocationSummary.childrenCount` required mais pourrait être absent

**Fichier :** `frontend: stock.model.ts:37` — `childrenCount: number` (non-optional)  
Backend : `int childrenCount` toujours présent. Pas de risque réel.

### W2 — `StockLocationSummary.type` optional mais utilisé sans check

**Fichier :** `frontend: stock-location-detail.page.ts:51` : `{{ loc.type | smpEnum:'location' }}`  
`type` est déclaré `type?: string` donc potentiellement `undefined`. En pratique tous les emplacements ont un type. Risque minime.

### W3 — `StockLocationSummary` a `description?` mais backend le fournit

**Fichier :** `frontend: stock.model.ts:26` — `description?: string` (optional)  
Backend : `String description` (nullable). Cohérent.

---

## ✅ Pages alignées (aucun problème)

| Page | Statut | Notes |
|------|--------|-------|
| `stock.page.ts` (hub) | ✅ | Simple template statique, pas d'appel API |
| `stock-location-config.page.ts` | ✅ | Déjà audité et corrigé |
| `stock-location-detail.page.ts` | ✅ | Utilise `StockRepository` avec DTO complets ; pagination, filtres, analytics OK |
| `dashboard.page.ts` | ✅ | `StockBalanceSummary` ↔ `StockBalanceSummaryResponse` ; tous les champs alignés |
| `exit.page.ts` | ✅ | Appelle `adjustStock` via `PATCH /produits/{id}/stock` qui existe |
| `transfer.page.ts` | ✅ | `TransferService.transfer()` → `POST /admin/stock/transfers` qui existe |
| `count.page.ts` | ✅ | `InventoryStore` → endpoints inventaire qui existent |
| `product-movement.page.ts` | ✅ | Délègue à `ProductMovementsViewComponent` via `StockRepository` |
| `warehouse-list.page.ts` | ✅ | `WarehouseStore.loadAll()` → `GET /admin/warehouses` |
| `warehouse-form.page.ts` | ✅ | CRUD warehouse correct |
| `location-tree.page.ts` | ❌ C2 | Voir critique C2 |

---

## Détail des endpoints backend existants (confirmé)

| Endpoint Backend | Frontend associé | Existe ? |
|-----------------|-----------------|----------|
| `GET /api/admin/stock/locations/tree` | `LocationService.getTree()` | ✅ |
| `GET /api/admin/stock/locations/default` | `LocationService.getDefaultLocation()` | ✅ |
| `GET /api/admin/stock/locations/active` | `LocationService.listActive()`, `StockRepository.listActiveLocations()` | ✅ |
| `POST /api/admin/stock/locations` | `LocationService.create()`, `StockRepository.createLocation()` | ✅ |
| `PATCH /api/admin/stock/locations/{code}` | `LocationService.update()`, `StockRepository.updateLocation()` | ✅ |
| `DELETE /api/admin/stock/locations/{code}` | `LocationService.archive()`, `StockRepository.archiveLocation()` | ✅ |
| `GET /api/admin/stock/locations/{code}/products` | `StockRepository.listLocationProducts()` | ✅ |
| `GET /api/admin/stock/locations/{code}/movements` | `StockRepository.listLocationMovements()` | ✅ |
| `GET /api/admin/stock/locations/{id}/summary` | `DashboardService.getLocationSummary()` | ✅ |
| `GET /api/admin/stock/locations/{id}/products` | `DashboardService.getLocationProducts()` | ✅ |
| `POST /api/admin/stock/movements` | **`StockMovementService.initializeStock()`** | ❌ **MANQUANT** |
| `PATCH /api/produits/{id}/stock` | `StockMovementService.adjustStock()` | ✅ |
| `POST /api/admin/stock/transfers` | `TransferService.transfer()` | ✅ |
| `GET /api/admin/stock/inventory/{locationId}` | `InventoryService.getInventory()` | ✅ |
| `POST /api/admin/stock/inventory/adjust` | `InventoryService.adjust()` | ✅ |
| `GET /api/stock/balances/summary` | `StockBalanceRepository.getSummary()` | ✅ |
| `GET /api/stock/balances/per-location` | `StockBalanceRepository.getPerLocationSummary()` | ✅ |
| `GET /api/stock/balances/product/{id}` | `StockBalanceRepository.findByProductId()` | ✅ |
| `GET /api/stock/balances/location/{code}` | `StockBalanceRepository.findByLocationCode()` | ✅ |
| `GET /api/admin/warehouses` | `WarehouseService.listAll()` | ✅ |
| `GET /api/admin/warehouses/active` | `WarehouseService.listActive()` | ✅ |
| `POST /api/admin/warehouses` | `WarehouseService.create()` | ✅ |
| `PUT /api/admin/warehouses/{id}` | `WarehouseService.update()` | ✅ |

---

## DTO Alignment Matrix

### StockLocationActiveResponse ↔ StockLocationSummary

| Backend | Frontend | Match |
|---------|----------|-------|
| `code: String` | `code: string` | ✅ |
| `label: String` | `label: string` | ✅ |
| `description: String` | `description?: string` | ✅ |
| `totalQuantity: BigDecimal` | `totalQuantity?: number` | ✅ |
| `quantitySummary: String` | `quantitySummary?: string` | ✅ |
| `quantityByBaseUnit: Map` | `quantityByBaseUnit?: Record` | ✅ |
| `productCount: int` | `productCount: number` | ✅ |
| `movementCount: long` | `movementCount: number` | ✅ |
| `configured: boolean` | `configured: boolean` | ✅ |
| `active: boolean` | `active: boolean` | ✅ |
| `type: String` | `type?: string` | ✅ |
| `parentCode: String` | `parentCode?: string` | ✅ |
| `displayOrder: int` | `displayOrder: number` | ✅ |
| `childrenCount: int` | `childrenCount: number` | ✅ |

### StockLocationProductQuantityResponse ↔ StockLocationProductQuantity

| Backend | Frontend | Match |
|---------|----------|-------|
| Tous les champs | Tous les champs | ✅ |

### StockMovementResponse ↔ StockMovement

| Backend | Frontend | Match |
|---------|----------|-------|
| `uniteSaisie` | ❌ Manquant | 🟢 Faible |
| `quantiteSaisie` | ❌ Manquant | 🟢 Faible |
| `quantiteConvertie` | ❌ Manquant | 🟢 Faible |
| Tous les autres | Tous les autres | ✅ |

---

## Recommandations

1. **🔴 Priorité 1 — C1** : Remplacer l'appel à `initializeStock()` dans `entry.page.ts` par `adjustStock()` avec `operationType: 'ENTREE'` (ou `'INITIALISATION'`). Supprimer ou réimplémenter `stock-movement.service.ts:initializeStock()`.

2. **🔴 Priorité 2 — C2** : Soit (a) migrer `location-tree.page.ts` vers le nouveau système de types (`StockLocationCreateType`), soit (b) aligner les maps de `location.model.ts` sur les nouveaux types backend (`STORE`, `AISLE`, `SHELF`, `RESERVE`, `HOME`, `VEHICLE`, `WAREHOUSE`, `CUSTOM`).

3. **🟡 M1** : Mettre à jour les types de retour dans `location.service.ts` et `LocationStore.ActiveLocation` pour inclure tous les champs de `StockLocationActiveResponse`.

4. **🟡 M2** : Ajouter `uniteSaisie`, `quantiteSaisie`, `quantiteConvertie` à `StockMovement` pour alignement futur.

5. **🟡 M3** : Simplifier `normalizeCode()` dans `stock-utils.ts` pour correspondre à `trim().toUpperCase()` sans transformation underscore — ou supprimer la fonction si elle n'est plus utilisée.
