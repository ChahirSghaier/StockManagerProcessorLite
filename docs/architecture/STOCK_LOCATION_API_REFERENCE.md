# SMP Lite — Stock Location API Reference

## Warehouse

### GET /api/admin/warehouses

Retourne tous les entrepôts.

### GET /api/admin/warehouses/active

Retourne uniquement les entrepôts actifs.

### GET /api/admin/warehouses/{id}

Retourne un entrepôt par son ID.

### POST /api/admin/warehouses

Crée un entrepôt.

```json
{
  "code": "MAG",
  "name": "Magasin principal",
  "defaultLocationId": "uuid"
}
```

### PUT /api/admin/warehouses/{id}

Met à jour un entrepôt (code, name, defaultLocationId).

### PATCH /api/admin/warehouses/{id}/activate

Active un entrepôt.

### PATCH /api/admin/warehouses/{id}/disable

Désactive un entrepôt (soft delete).

#### WarehouseResponse

```json
{
  "id": "uuid",
  "code": "MAG",
  "name": "Magasin principal",
  "active": true,
  "defaultLocationId": "uuid",
  "locationCount": 5
}
```

---

## StockLocation

### GET /api/admin/stock/locations/active

Retourne tous les emplacements actifs avec leurs statistiques (quantité totale, nombre de produits, nombre de mouvements).

### GET /api/admin/stock/locations/default

Retourne l'emplacement par défaut (configuré dans l'UI).

### GET /api/admin/stock/locations/tree?warehouseId=xxx

Retourne l'arbre hiérarchique des emplacements actifs.

```json
[
  {
    "id": "uuid",
    "code": "MAG",
    "label": "Magasin",
    "type": "STORE",
    "active": true,
    "displayOrder": 0,
    "children": [
      {
        "id": "uuid",
        "code": "MAG-RAYON-A",
        "label": "Rayon A",
        "type": "AISLE",
        "active": true,
        "displayOrder": 1,
        "children": []
      }
    ]
  }
]
```

### POST /api/admin/stock/locations

Crée un emplacement. Deux modes :

**Mode simple** (type uniquement — crée un emplacement configuré auto) :
```json
{ "type": "AISLE" }
```

**Mode avancé** (tous les champs) :
```json
{
  "code": "MAG-RAYON-A",
  "label": "Rayon A",
  "type": "AISLE",
  "warehouseId": "uuid",
  "parentId": "uuid"
}
```

### PATCH /api/admin/stock/locations/{locationCode}

Met à jour un emplacement.

```json
{
  "label": "Rayon A (nouveau nom)",
  "active": true,
  "parentCode": "MAGASIN",
  "displayOrder": 2
}
```

### DELETE /api/admin/stock/locations/{locationCode}

Désactive un emplacement (archivage). Refusé si l'emplacement a des mouvements.

---

## LocationType

Valeurs autorisées :

| Valeur | Usage |
|--------|-------|
| STORE | Emplacement de vente (point de vente) |
| AISLE | Allée / Rayon |
| SHELF | Étagère |
| RESERVE | Réserve / Stock arrière |
| HOME | Domicile / Client |
| VEHICLE | Véhicule de livraison |
| WAREHOUSE | Entrepôt de stockage |
| CUSTOM | Emplacement personnalisé |

---

## Règles de validation

| Règle | Description |
|-------|-------------|
| Code unique | `stock_locations.code` est UNIQUE |
| Warehouse obligatoire | Tout emplacement doit être rattaché à un warehouse |
| Même warehouse | Le parent doit appartenir au même warehouse que l'enfant |
| Pas d'auto-référence | Un emplacement ne peut pas être son propre parent |
| Pas de suppression physique | Les emplacements sont désactivés (active=false), jamais supprimés |
| Désactivation conditionnelle | Un emplacement avec mouvements ne peut pas être désactivé |
