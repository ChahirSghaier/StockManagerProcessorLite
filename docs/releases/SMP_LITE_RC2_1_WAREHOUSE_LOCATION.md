# SMP Lite — RC2.1 Warehouse & Location Management

Date : 2026-07-12

## Objectif

Mettre à disposition du commerçant la gestion de son organisation physique : entrepôts et emplacements hiérarchiques.

## Livrables

### Warehouse (CRUD)

```
GET    /api/admin/warehouses
GET    /api/admin/warehouses/active
GET    /api/admin/warehouses/{id}
POST   /api/admin/warehouses
PUT    /api/admin/warehouses/{id}
PATCH  /api/admin/warehouses/{id}/activate
PATCH  /api/admin/warehouses/{id}/disable
```

- Pas de suppression physique : désactivation (active=false)
- Code unique, validation warehouse

### Location (CRUD enrichi)

```
GET    /api/admin/stock/locations/active
GET    /api/admin/stock/locations/default
GET    /api/admin/stock/locations/tree?warehouseId=
POST   /api/admin/stock/locations
PATCH  /api/admin/stock/locations/{locationCode}
DELETE /api/admin/stock/locations/{locationCode}
```

- Création enrichie (code, label, type, warehouseId, parentId)
- Hiérarchie parent/enfant validée (même warehouse, pas d'auto-référence)
- Pas de suppression physique : désactivation (active=false)

### Location Tree

```
GET /api/admin/stock/locations/tree?warehouseId=xxx
```

Retourne l'arbre complet des emplacements actifs, trié par displayOrder.

## Statistiques

- 15 nouveaux tests
- 683 tests totaux — 0 failure, 0 error
- 0 régression sur RC1.4

## Modèle

Aucune modification des 5 entités core. Le périmètre RC2.1 ajoute :

- `JpaWarehouseRepository`
- `WarehouseService`
- `AdminWarehouseController`
- `LocationTreeService`
- DTOs : `WarehouseRequest`, `WarehouseResponse`, `LocationTreeResponse`

## Règles

- Un emplacement utilisé par un mouvement ne peut pas être supprimé
- Le parent d'un emplacement doit appartenir au même warehouse
- La hiérarchie est limitée par la cohérence métier, pas techniquement

## Prochaine étape

RC2.2 — Transfert interne entre emplacements
