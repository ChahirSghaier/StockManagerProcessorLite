# Frontend Mapping Specification v1.2 — Warehouse & Inventory

**Status :** SIGNÉE
**Date :** Juillet 2026
**Correspond à :** Domain Spec v1.1, P0 Backend, P0.8 Frontend Alignment Freeze

---

## 1. API Contract Changes

### 1.1 Warehouse

| Ancien | Nouveau | Statut |
|--------|---------|--------|
| `GET /api/admin/warehouses` | `GET /api/admin/warehouse/current` | Changé |
| `GET /api/admin/warehouses/active` | ❌ Supprimé | Supprimé |
| `GET /api/admin/warehouses/{id}` | ❌ Supprimé | Supprimé |
| `POST /api/admin/warehouses` | ❌ Supprimé | Supprimé |
| `PUT /api/admin/warehouses/{id}` | ❌ Supprimé | Supprimé |
| `PATCH /api/admin/warehouses/{id}/activate` | ❌ Supprimé | Supprimé |
| `PATCH /api/admin/warehouses/{id}/disable` | ❌ Supprimé | Supprimé |

### 1.2 StockLocation

| Endpoint | Statut |
|----------|--------|
| `GET /admin/stock/locations/tree` | OK (inchangé) |
| `GET /admin/stock/locations/default` | OK |
| `GET /admin/stock/locations/active` | OK |
| `POST /admin/stock/locations` | OK (type doit être `STORE`/`RESERVE`/`VEHICLE`/`CUSTOM`) |
| `PATCH /admin/stock/locations/{code}` | OK |
| `DELETE /admin/stock/locations/{code}` | OK |

---

## 2. TypeScript Type Changes

### 2.1 Warehouse Model

```typescript
// AVANT
interface Warehouse { id, code, name, active, defaultLocationId, locationCount }
interface WarehouseRequest { code?, name?, defaultLocationId? }

// APRÈS
interface Warehouse { id, code, name, active, defaultLocationId, locationCount }
// WarehouseRequest supprimé — plus de création/édition warehouse
```

### 2.2 LocationType Enum

```typescript
// AVANT
enum LocationType {
  STORE, AISLE, SHELF, RESERVE, HOME, VEHICLE, WAREHOUSE, CUSTOM
}

// APRÈS
enum LocationType {
  STORE = 'STORE',
  RESERVE = 'RESERVE',
  VEHICLE = 'VEHICLE',
  CUSTOM = 'CUSTOM'
}
```

Types supprimés : `AISLE`, `SHELF`, `HOME`, `WAREHOUSE`.

### 2.3 LocationKind (NOUVEAU)

```typescript
enum LocationKind {
  ROOT = 'ROOT',           // parent == null (STORE, RESERVE, VEHICLE)
  DEPARTMENT = 'DEPARTMENT', // enfant d'un STORE (ex: rayon)
  STORAGE_AREA = 'STORAGE_AREA' // enfant d'une RESERVE (ex: zone stock)
}
```

Règle : `LocationKind` contrôle la structure UI, `LocationType` contrôle le rôle stockage.

```typescript
// CORRECT — utiliser Kind pour les décisions d'interface
if (location.kind === LocationKind.DEPARTMENT) { showChildren(); }

// INTERDIT — ne pas utiliser Type pour la structure
if (location.type === 'CUSTOM') { showChildren(); } // ❌
```

### 2.4 StockLocation DTO cible

```typescript
export interface StockLocation {
  id: string;
  code: string;
  label: string;
  type: LocationType;
  kind: LocationKind;
  parentId?: string;
  warehouseId: string;
  active: boolean;
  children: StockLocation[];
  displayOrder: number;
}
```

Le frontend reçoit l'arbre directement du backend (`GET /admin/stock/locations/tree`) — pas de reconstruction côté Angular.

### 2.5 Résolution stock vente

```http
GET /stock/locations/default/sales
```

Retour :

```json
{ "id": "xxx", "type": "STORE", "code": "STORE_MAIN" }
```

Le frontend ne doit pas connaître les codes système (`MAGASIN`, `STORE_MAIN`). Il utilise l'API pour résoudre l'emplacement de vente.

### 2.6 normalizeCode → normalizeTechnicalCode

Renommer pour éviter toute confusion :

```typescript
// AVANT
normalizeCode(x) // sous-entend un mapping sémantique

// APRÈS
normalizeTechnicalCode(x) // trim + uppercase uniquement, aucun mapping
```

### 2.7 StockLocationCreateKind (remplace CreateType)

```typescript
// Pour la création utilisateur (formulaire)
type StockLocationCreateKind = 'DEPARTMENT' | 'STORAGE_AREA';

// Cas 1 — Création système (bootstrap, invisible utilisateur)
// STORE, RESERVE, VEHICLE créés par SetupBootstrapService

// Cas 2 — Création utilisateur (formulaire)
// Disponible : DEPARTMENT, STORAGE_AREA
// Pas disponible : STORE, RESERVE, VEHICLE
```

---

## 2.8 Location Creation Contract (FROZEN v1.2)

### System locations

Créées uniquement par bootstrap (SetupBootstrapService) :

| Code      | Type    | Kind |
|-----------|---------|------|
| `MAGASIN` | `STORE` | `ROOT` |
| `RESERVE` | `RESERVE` | `ROOT` |
| `VEHICULE` | `VEHICLE` | `ROOT` |

### User locations

Créées depuis l'UI (formulaire ou arbre) :

| Kind | Parent autorisé |
|------|----------------|
| `DEPARTMENT` | `STORE` (MAGASIN) |
| `STORAGE_AREA` | `STORE` ou `RESERVE` |

### Payload

```json
{
  "label": "Rayon boissons",
  "kind": "DEPARTMENT",
  "parentCode": "MAGASIN"
}
```

### Frontend interdictions

Le frontend ne doit jamais envoyer pour une création utilisateur :

```json
{ "type": "STORE" }        // ❌
{ "code": "MAGASIN" }      // ❌
{ "warehouseId": "..." }   // ❌
```

### Validation frontend

```typescript
if (!command.parentCode) return; // parent obligatoire
if (!command.label.trim()) return; // label obligatoire
```

---

## 3. Frontend Pages Impact

### 3.1 Pages à supprimer

| Page | Fichier | Raison |
|------|---------|--------|
| Warehouse List | `warehouse-list.page.ts` | Plus de liste multi-entrepôts |
| Warehouse Form | `warehouse-form.page.ts` | Plus de création/édition |

### 3.2 Routes à supprimer

| Route | Fichier |
|-------|---------|
| `/app/stock/warehouses/new` | `stock.routes.ts` |
| `/app/stock/warehouses/:warehouseId` | `stock.routes.ts` |

### 3.3 Navigation à modifier

| Ancien | Nouveau | Fichier |
|--------|---------|---------|
| `nav.stock_warehouses → /app/stock/warehouses` | `nav.stock_warehouse → /app/stock/warehouse` | `navigation.config.ts` |

### 3.4 Pages à adapter

| Page | Changement |
|------|-----------|
| `location-tree.page.ts` | Supprimer sélecteur warehouse, réduire LocationType à {STORE, RESERVE, VEHICLE, CUSTOM} |
| `stock-location-config.page.ts` | Création utilisateur : proposer uniquement DEPARTMENT/STORAGE_AREA, pas STORE/RESERVE |
| `stock-info.page.ts` | Remplacer `'MAGASIN'` → `'STORE'`, `'DOMICILE'` → `'CUSTOM'` |
| `causal-timeline.page.ts` | Remplacer `type === 'MAGASIN'` → `type === 'STORE'` |
| `quick-sale.page.ts` | Remplacer `'MAGASIN'` → utiliser API `/stock/locations/default/sales` |

### 3.5 Nouvelle page : Organization Tree

```
/app/stock/organization
```

Responsabilité : afficher l'arbre d'organisation du magasin.

```
🏪 Magasin
   ├── Rayon boissons
   ├── Rayon hygiène
   │
📦 Réserve
   └── Stock arrière
```

Actions :
- ADMIN : ajouter/renommer/archiver rayon ou zone
- AGENT : lecture seule

---

## 4. normalizeCode → normalizeTechnicalCode

Renommer `normalizeCode` en `normalizeTechnicalCode` pour éviter qu'un développeur ajoute une table de mapping sémantique.

```typescript
// AUTORISÉ
normalizeTechnicalCode(" magasin ")  →  "MAGASIN"

// INTERDIT
normalizeTechnicalCode("BOUTIQUE")   →  "MAGASIN"
```

| Fichier | Usage | Action |
|---------|-------|--------|
| `utils/stock-utils.ts` | `normalizeCode()` | Renommer en `normalizeTechnicalCode()` |
| `invoices/services/location-resolver.service.ts` | `normalizeCode()` | Renommer |
| `invoices/services/stock-resolver.service.ts` | Appels normalizeCode | Renommer |
| `invoices/services/invoice-inventory-line.service.ts` | Appel normalizeCode | Renommer |
| `causal/data/causal-projection.service.ts` | Import normalizeCode | Renommer

---

## 5. Ordre d'implémentation

### Step 0 — Enums frontend (fait)

- [x] `LocationType` : {STORE, RESERVE, VEHICLE, CUSTOM}
- [x] `LocationKind` : {ROOT, DEPARTMENT, STORAGE_AREA}
- [x] `StockLocation` DTO interface

### Step 1 — Warehouse single instance (fait)

- [x] warehouse.model.ts : supprimer `WarehouseRequest`
- [x] warehouse.service.ts : `getCurrent()`
- [x] warehouse.store.ts : `currentWarehouse` signal
- [x] warehouse-list.page.ts : supprimé
- [x] warehouse-form.page.ts : supprimé
- [x] stock.routes.ts : route `warehouses` → supprimée, remplacée par `warehouse`
- [x] navigation.config.ts : lien mis à jour

### Step 2 — Location DTO + Kind (fait)

- [x] models/location.model.ts : LocationType réduit, LocationKind ajouté
- [x] models/stock.model.ts : StockLocationCreateType réduit
- [x] location-tree.page.ts : types réduits, sélecteur warehouse supprimé
- [x] stock-location-config.page.ts : types réduits

### Step 3 — Tree + Organization UX (P0.8 done)

- [x] Route `/app/stock/organization` : arbre organisation
- [x] `stock-location-config.page.ts` : créer DEPARTMENT/STORAGE_AREA, pas STORE/RESERVE (P0.8.1)
- [x] `organization-tree.page.ts` : CreateLocationCommand, kind-based creation (P0.8.1)

### Step 4 — Strings + normalizeCode

- [x] stock-info.page.ts : 'MAGASIN' → 'STORE', 'DOMICILE' → 'CUSTOM'
- [x] causal-timeline.page.ts : 'MAGASIN' → 'STORE'
- [x] Renommer `normalizeCode` → `normalizeTechnicalCode` (P0.8)
- [ ] quick-sale.page.ts : 'MAGASIN' → API `/stock/locations/default/sales`

### Step 5 — Tests

- [ ] warehouse.store.spec.ts : single warehouse test
- [ ] location-tree.component.spec.ts : tree display, depth limit
- [ ] location-form.component.spec.ts : kind coherence, parent required

### Step 6 — API Contract Freeze (P0.8.3)

- [x] Frontend Mapping Spec v1.2 signée
- [x] CreateLocationCommand payload freeze : `{label, kind, parentCode}`
- [x] LocationType hors formulaire création utilisateur
- [x] normalizeTechnicalCode renommage complet
