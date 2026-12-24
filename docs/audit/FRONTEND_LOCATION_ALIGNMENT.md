# Audit d'Alignement Frontend — Module Localisation & Stockage

**Date** : 14 juillet 2026  
**Périmètre** : Types, services, templates, i18n du frontend (`MyStocky`)  
**Référence** : Backend `MyStocky_backend` après refactoring (C1-C3, M5-M6, M8-M9)

---

## Résumé

| Gravité | Nb | Thème |
|---------|----|-------|
| 🔴 Bloquant | 2 | Type enum désynchronisé, `createLocation` envoie des types obsolètes |
| 🟠 Majeur | 3 | Interface `StockLocationSummary` trop large, `locationTypeIcon`/`locationNameKey` manquent les nouveaux types, i18n absente |
| 🟡 Mineur | 2 | `stockOrMovements()` + `canArchive()` divergent, `LocationResolver` NFD legacy |
| ⚪ Suggestion | 1 | `normalizeCode()` inutilisé dans `stock-utils.ts` |

---

## 1. 🔴 Bloquant — Type Enum Désynchronisé

**Fichier** : `stock.model.ts:40`
```typescript
export type StockLocationCreateType = 'RAYON' | 'MAGASIN' | 'DOMICILE' | 'DEPOT' | 'SAV' | 'TRANSIT';
```

**Backend correspondant** : `LocationType.java` — `STORE, AISLE, SHELF, RESERVE, HOME, VEHICLE, WAREHOUSE, CUSTOM`

**Problème** : Les types `RAYON`, `DEPOT`, `SAV`, `TRANSIT` n'existent plus côté backend. Ils ont été renommés respectivement en `AISLE`, `RESERVE`, `WAREHOUSE`, `VEHICLE`.

**Impact** : 
- `createConfiguredLocation("RAYON")` → `UiConfigService.resolveStockLocationCode("RAYON")` → `IllegalArgumentException` (seulement `ENTREPOT|MAGASIN|DOMICILE` acceptés)
- `createLocation({ type: "RAYON", code: "X", warehouseId: "Y" })` → stocke `"RAYON"` comme type → `LocationType.valueOf("RAYON")` lève `IllegalArgumentException`

**Fix** :
```typescript
export type StockLocationCreateType = 'ENTREPOT' | 'MAGASIN' | 'DOMICILE';
```
(Seuls ces 3 sont supportés par `UiConfigService.createStockLocation()`)

---

## 2. 🔴 Bloquant — Liste des types dans le config page

**Fichier** : `stock-location-config.page.ts:254-261`
```typescript
readonly locationTypes: LocationTypeOption[] = [
    { value: 'MAGASIN', label: 'stock.location_config.type_shop_label', ... },
    { value: 'RAYON',   label: 'stock.location_config.type_rayon_label', ... }, // OBSOLÈTE
    { value: 'DOMICILE',label: 'stock.location_config.type_home_label', ... },
    { value: 'DEPOT',   label: 'stock.location_config.type_depot_label', ... }, // OBSOLÈTE
    { value: 'SAV',     label: 'stock.location_config.type_sav_label', ... },   // OBSOLÈTE
    { value: 'TRANSIT', label: 'stock.location_config.type_transit_label', ... },// OBSOLÈTE
];
```

**Fix** : Garder seulement `MAGASIN`, `DOMICILE`, `ENTREPOT` (avec le code `nextAvailableEntrepotCode`). Les autres types (`AISLE`, `SHELF`, etc.) sont créés via `createLocation` complet (avec warehouseId).

---

## 3. 🟠 Majeur — Interface StockLocationSummary trop large

**Fichier** : `stock.model.ts:23-38`
```typescript
export interface StockLocationSummary {
    code: string; label: string;
    description?: string;      // ❌ Backend ne renvoie pas
    totalQuantity?: number;
    quantitySummary?: string;
    quantityByBaseUnit?: Record<string, number>;
    productCount: number; movementCount: number;
    configured: boolean; active: boolean;
    type?: string;              // ❌ Backend ne renvoie pas
    parentCode?: string;        // ❌ Backend ne renvoie pas
    displayOrder: number;
    childrenCount: number;      // ❌ Backend ne renvoie pas
}
```

**Backend `StockLocationActiveResponse`** :
```java
private String code, label;
private BigDecimal totalQuantity;
private String quantitySummary;
private Map<String, BigDecimal> quantityByBaseUnit;
private int productCount;
private long movementCount;
private boolean configured, active;
```

**Impact** : `type`, `parentCode`, `childrenCount`, `description` sont toujours `undefined`. 
- `locationTypeIcon(undefined)` → retourne l'icône rayon par défaut
- `locationNameKey(undefined)` → retourne `''` → affiche `label || code`
- `parentCode` → masqué dans l'UI
- `childrenCount` → 0 → masqué

**Fix** : 
- Soit ajouter les champs manquants au backend DTO (recommandé)
- Soit supprimer leur usage dans le frontend

---

## 4. 🟠 Majeur — locationTypeIcon / locationNameKey obsolètes

**Fichier** : `stock.model.ts:140-161`

```typescript
export function locationTypeIcon(type?: string): string {
    switch (String(type || '').toUpperCase()) {
        case 'MAGASIN': return '...icon_magasin.ico';
        case 'DOMICILE': return '...icon_domicile.ico';
        case 'DEPOT':    return '...icon_depot.ico';    // OBSOLÈTE
        case 'SAV':      return '...icon_sav.ico';       // OBSOLÈTE
        case 'TRANSIT':  return '...icon_transit.ico';   // OBSOLÈTE
        default: return '...icon_rayon.ico';
    }
}
```

**Manquant** : `AISLE`, `SHELF`, `RESERVE`, `VEHICLE`, `WAREHOUSE`, `CUSTOM` (et `STORE` comme alias de MAGASIN)

**Fix** : Ajouter les nouveaux types + renommer les anciens.

---

## 5. 🟠 Majeur — i18n manquante pour les nouveaux types

**Fichier** : `src/assets/i18n/{fr,en,ar}.json`

**Existant** : `type_rayon_*`, `type_shop_*`, `type_home_*`, `type_depot_*`, `type_sav_*`, `type_transit_*`, `location_names.{magasin,rayon,domicile,depot,sav,transit}`

**Manquant** pour les nouveaux types :
- `type_shelf_label` / `type_shelf_desc` (ex-Rayon)
- `type_reserve_label` / `type_reserve_desc` (ex-Dépôt)
- `type_warehouse_label` / `type_warehouse_desc` (ex-SAV)
- `type_vehicle_label` / `type_vehicle_desc` (ex-Transit)
- `type_custom_label` / `type_custom_desc`
- `location_names.{aisle,shelf,reserve,vehicle,warehouse,custom}`

---

## 6. 🟡 Mineur — stockOrMovements vs canArchive divergent

**Fichier** : `stock-location-config.page.ts`

```typescript
// Template (l.130) — vérifie stock ET mouvements
*ngIf="currentLocation()?.configured && !stockOrMovements()"

// canArchive() (l.388-394) — vérifie SEULEMENT le stock
canArchive() {
    return Boolean(location.configured && Number(location.totalQuantity ?? 0) <= 0);
}
```

La fonction `canArchive()` n'est pas utilisée dans le template alors qu'elle correspond au comportement décrit. Le template utilise `stockOrMovements()` qui inclut aussi `movementCount`.

**Fix** : Remplacer `*ngIf="currentLocation()?.configured && !stockOrMovements()"` par `*ngIf="canArchive()"`.

---

## 7. 🟡 Mineur — LocationResolver NFD legacy

**Fichier** : `location-resolver.service.ts:12-18`

```typescript
normalizeCode(locationCode?: string): string {
    return String(locationCode || '')
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .trim()
        .toUpperCase();
}
```

Utilisé par les composants facture. Normalisation NFD qui peut diverger du backend. `resolveLabel()` (l.24-26) détecte encore `RAYON` comme pattern.

**Fix** : Remplacer par `trim().toUpperCase()` simple + patterns mis à jour (`AISLE` au lieu de `RAYON`).

---

## 8. ⚪ Suggestion — normalizeCode() inutilisé

**Fichier** : `stock-utils.ts:66-74`

```typescript
export function normalizeCode(code?: string): string { ... }
```

La fonction est importée par `causal-timeline.page.ts` et `causal-projection.service.ts` mais ces fichiers n'ont pas été mis à jour. Le code NFD+regex est obsolète.

**Fix** : Mettre à jour les appelants à utiliser `trim().toUpperCase()` ou supprimer la fonction.

---

## Plan de correction

| Priorité | Issue | Fichier | Fix |
|----------|-------|---------|-----|
| 🔴 | 1+2 — Types obsolètes | `stock.model.ts`, `stock-location-config.page.ts` | Remplacer `RAYON|DEPOT|SAV|TRANSIT` par `ENTREPOT|MAGASIN|DOMICILE` |
| 🟠 | 3 — Interface trop large | `stock.model.ts` ou backend DTO | Ajouter `type`, `parentCode`, `childrenCount` au backend ou retirer du frontend |
| 🟠 | 4 — locationTypeIcon/locationNameKey | `stock.model.ts` | Ajouter les nouveaux types |
| 🟠 | 5 — i18n | `src/assets/i18n/*.json` | Ajouter les clés pour les nouveaux types |
| 🟡 | 6 — canArchive vs stockOrMovements | `stock-location-config.page.ts` | Utiliser `canArchive()` dans le *ngIf |
| 🟡 | 7 — LocationResolver | `location-resolver.service.ts` | Simplifier NFD + patterns |
| ⚪ | 8 — normalizeCode | `stock-utils.ts` | Mettre à jour/supprimer |
