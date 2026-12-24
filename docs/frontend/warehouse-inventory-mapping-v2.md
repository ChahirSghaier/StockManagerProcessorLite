# Frontend Mapping v2.0 — Location Creation Contract

> État: **FINAL** (2026-07-16)
> Remplace: v1.2

## Domain Model

```
Warehouse (1 système)
   |
   +-- StockLocation
        |
        +-- LocationType (SYSTÈME — jamais exposé à l'utilisateur)
        |     STORE      → root du magasin
        |     RESERVE    → root de la réserve
        |     VEHICLE    → root du véhicule
        |     CUSTOM     → tout emplacement utilisateur
        |
        +-- LocationKind (CHOIX UTILISATEUR)
              ROOT           → réservé au bootstrap système
              DEPARTMENT     → rayon, sous un magasin
              STORAGE_AREA   → zone de stockage, sous un rayon
```

## Règles métier

| Règle | Détail |
|-------|--------|
| Hiérarchie | max depth 2 (ROOT → DEPARTMENT → STORAGE_AREA) |
| Création système | `LocationFactory.createSystemRoot()` — bootstrap uniquement |
| Création utilisateur | `LocationFactory.createChild()` — kind=DEPARTMENT ou STORAGE_AREA |
| Code généré | `PARENTCODE_LABEL_NORMALISÉ` — jamais saisi par l'utilisateur |
| Parent obligatoire | Sauf pour les racines système (ROOT) |
| STORAGE_AREA | Ne peut pas avoir d'enfant |

## API Endpoints

### POST /api/admin/stock/locations — Nouveau format (uniquement)

```json
{
  "label": "Rayon Boissons",
  "kind": "DEPARTMENT",
  "parentCode": "MAGASIN"
}
```

**Réponse 201:**

```json
{
  "code": "MAGASIN_RAYON_BOISSONS",
  "label": "Rayon Boissons",
  "kind": "DEPARTMENT",
  "type": "CUSTOM",
  "parentCode": "MAGASIN",
  "active": true
}
```

**Erreurs:**

| Status | Condition |
|--------|-----------|
| 400 | Requête vide ou mal formée |
| 400 | `kind` invalide (pas dans LocationKind) |
| 400 | `parentCode` introuvable |
| 400 | `kind=ROOT` en création utilisateur |
| 400 | Profondeur max dépassée |
| 409 | Code déjà existant (généré) |
| 500 | Erreur interne |

### GET /api/admin/stock/locations/tree

```json
[
  {
    "id": "uuid",
    "code": "MAGASIN",
    "label": "Magasin",
    "type": "STORE",
    "kind": "ROOT",
    "active": true,
    "displayOrder": 100,
    "children": [
      {
        "id": "uuid",
        "code": "MAGASIN_RAYON_BOISSONS",
        "label": "Rayon Boissons",
        "type": "CUSTOM",
        "kind": "DEPARTMENT",
        "active": true,
        "displayOrder": 0,
        "children": []
      }
    ]
  }
]
```

### GET /api/admin/stock/locations/active

```json
[
  {
    "code": "MAGASIN",
    "label": "Magasin",
    "kind": "ROOT",
    "displayOrder": 100,
    "active": true,
    "productCount": 42,
    "movementCount": 150
  }
]
```

## Frontend UX

### Écran Organisation Stock (`/app/stock/organization`)

```
🏪 MAGASIN (Emplacement système)
   ├── [ + Ajouter un rayon ]
   ├── Rayon Boissons
   │    ├── [ + Ajouter une zone ]
   │    └── Zone de stockage
   └── Rayon Alimentaire

📦 RESERVE (Emplacement système)
   └── Zone stock arrière
```

### Actions par type

| Type | Kind | Actions |
|------|------|---------|
| STORE | ROOT | + Ajouter un rayon |
| CUSTOM | DEPARTMENT | + Ajouter une zone |
| CUSTOM | STORAGE_AREA | Aucune (enfant interdit) |
| RESERVE | ROOT | + Ajouter une zone |
| VEHICLE | ROOT | + Ajouter une zone |

### Interdictions UI

- Créer un STORE ou RESERVE ou VEHICLE utilisateur
- Créer un ROOT
- Supprimer un emplacement système
- Créer sous un STORAGE_AREA

## i18n

```json
{
  "stock.location.kind.root": {
    "fr": "Emplacement système",
    "en": "System location",
    "ar": "موقع النظام"
  },
  "stock.location.kind.department": {
    "fr": "Rayon",
    "en": "Department",
    "ar": "قسم"
  },
  "stock.location.kind.storage_area": {
    "fr": "Zone de stockage",
    "en": "Storage area",
    "ar": "منطقة تخزين"
  }
}
```

## Legacy Bridge (supprimé en v3.0)

L'ancien format avec `type`, `code`, `warehouseId` n'est plus accepté.
La bascule legacy a été supprimée après la migration P3.

## Domain Safety Gate

Aucun `new StockLocationJpa()` hors de `LocationFactory.java` et des tests.
