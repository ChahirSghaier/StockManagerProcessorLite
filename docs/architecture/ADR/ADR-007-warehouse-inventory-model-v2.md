# ADR-007: Warehouse Inventory Domain Model v2.0

**Status:** FINAL  
**Date:** 2026-07-16  
**Supersedes:** ADR-007 v1.1 (2026-07-15)  
**Author:** Domain Architecture  

## Contexte

SMP Lite doit supporter épiceries, boutiques et petits commerces sans introduire la complexité d'un WMS entreprise.

Le modèle initial permettait :
- plusieurs warehouses,
- types d'emplacements incohérents (AISLE, SHELF, HOME, WAREHOUSE),
- création implicite par normalisation silencieuse,
- codes saisis par le frontend,
- `Product.stock_json` comme source de vérité parallèle.

Ces choix sont abandonnés.

## Décisions

### D1 — Warehouse unique

```
Company
   └── System Warehouse (1)
```

- Créé automatiquement au setup système
- Jamais supprimé par l'utilisateur
- Jamais modifié (read-only après bootstrap)
- Multi-warehouse réservé à SMP Pro

### D2 — Location Model

```
Warehouse
 ├── STORE        (root)         ─── ROOT
 │    └── DEPARTMENT              ─── CUSTOM
 │         └── STORAGE_AREA       ─── CUSTOM
 ├── RESERVE      (root)         ─── ROOT
 └── VEHICLE      (root)         ─── ROOT
```

- `LocationType` : STORE, RESERVE, VEHICLE, CUSTOM (système, jamais exposé)
- `LocationKind` : ROOT, DEPARTMENT, STORAGE_AREA (choix utilisateur)
- Hiérarchie : `depth ≤ 2` (ROOT → DEPARTMENT → STORAGE_AREA)

### D3 — Creation Authority

Toute création de `StockLocationJpa` passe par `LocationFactory` :

```
Controller → Application Service → LocationFactory → Repository
```

- `createSystemRoot(type, code, warehouse)` — bootstrap uniquement
- `createChild(parent, label, kind, warehouse)` — création utilisateur

Interdit :
- `new StockLocationJpa()` hors de `LocationFactory`
- Auto-création implicite
- Normalisation silencieuse des codes

### D4 — Code Ownership

- Le frontend ne fournit jamais de code
- Le backend génère le code depuis `parentCode + label`
- `LocationCodePolicy` valide les codes racine
- `LocationHierarchyPolicy` valide la profondeur

### D5 — Source of Truth

```
StockBalanceJpa ← seule source de vérité (P5.13)
```

## Architecture

```
┌─────────────────────────────────────────────────────┐
│                    Controller                        │
│  AdminStockLocationController                       │
└──────────────────────┬──────────────────────────────┘
                       │
┌──────────────────────▼──────────────────────────────┐
│               Application Service                    │
│  StockLocationAdminService                           │
│  LocationTreeService                                  │
└──────────────────────┬──────────────────────────────┘
                       │
┌──────────────────────▼──────────────────────────────┐
│               Domain Layer                           │
│  ┌──────────────┐  ┌──────────────┐                 │
│  │ LocationType  │  │ LocationKind  │                 │
│  └──────────────┘  └──────────────┘                 │
│  ┌──────────────────────────────────┐               │
│  │ LocationFactory                  │               │
│  │  + createSystemRoot()            │               │
│  │  + createChild()                 │               │
│  └──────────────────────────────────┘               │
│  ┌──────────────────────────────────┐               │
│  │ LocationCodePolicy               │               │
│  │ LocationHierarchyPolicy          │               │
│  └──────────────────────────────────┘               │
└──────────────────────┬──────────────────────────────┘
                       │
┌──────────────────────▼──────────────────────────────┐
│               Repository Layer                       │
│  JpaStockLocationRepository                          │
└─────────────────────────────────────────────────────┘
```

## Presentation Layer (read-only)

```
┌─────────────────────────────────────────────────────┐
│              LocationDisplayHelper                   │
│  toDisplayLabel() — labels pour UI                   │
│  replaceCodesByLabels() — notifications              │
│                                                      │
│  Interdit :                                          │
│  - création, modification, validation métier         │
└─────────────────────────────────────────────────────┘
```

## Rétrocompatibilité

Un bridge legacy temporaire existe dans `AdminStockLocationController` :
- Log `LEGACY_LOCATION_CREATE_USED` pour tracer les appels anciens
- À supprimer après migration de tous les clients
