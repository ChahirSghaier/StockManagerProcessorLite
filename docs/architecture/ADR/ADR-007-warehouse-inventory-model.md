# ADR-007 — Modèle Warehouse & Inventory SMP Lite v1.1

**Statut :** ACCEPTÉE
**Date :** Juillet 2026
**Moteur :** Alignement du modèle de stock avec le positionnement SMP Lite (petit commerce)

## Contexte

L'audit du domaine Warehouse/Stock/Inventory a révélé 39 anomalies dont 9 P0 bloquantes. Le modèle actuel supporte implicitement 3 modèles de domaine concurrents :

- entrepôt unique (créé par setup)
- multi-entrepôts (API REST ouverte)
- hiérarchie arbitraire (StockLocationPolicy défini mais jamais appelé)

Le code contient des contradictions actives : double écriture stock_json+stock_balances, doubles services de transfert, localisation post-hoc via StockLocationCatalog, validation inexistante.

Cette ADR fige le domaine cible pour SMP Lite v1.0 avant tout refactoring.

## Décisions

### D1 — Mono-entrepôt système

SMP Lite cible les épiceries, boutiques, boucheries, boulangeries, petits commerces. Le modèle réel est :

```
Entreprise
    └── Warehouse système (unique)
            ├── STORE (ROOT)
            │    └── DEPARTMENT (ex: "Rayon Boissons")
            ├── RESERVE (ROOT)
            │    └── STORAGE_AREA (ex: "Stock arrière")
            └── VEHICLE (ROOT, optionnel)
```

- `WarehouseJpa` est conservé comme concept technique
- La création utilisateur est interdite
- La garantie d'unicité est assurée par `SystemWarehouseResolver.get()` et contrainte unique `(company_id)` en base
- Règle métier : `Warehouse count = 1` par company

### D2 — Hiérarchie contrôlée 2 niveaux maximum

```
Warehouse
    └── Location Root (parent IS NULL)
            └── Child Location (depth = 1)
```

Profondeur maximale = 2 (root + 1 niveau enfant). Exemple concret :

```
DEFAULT
 ├── MAGASIN (STORE)
 │    └── Rayon Boissons
 └── RESERVE (RESERVE)
      └── Stock arrière
```

- `LocationHierarchyPolicy.MAX_DEPTH = 2`
- Toute création qui violerait cette profondeur est refusée
- Les hiérarchies profondes (Zone→Allée→Rayon→Bac→Palette→Case) appartiennent à SMP Enterprise

### D3 — Suppression de StockLocationCatalog

Le `StockLocationCatalog` transforme silencieusement les codes (ex: BOUTIQUE → MAGASIN). Un ERP ne doit jamais corriger les données métier sans notification.

- `StockLocationCatalog` est supprimé
- Remplacé par `LocationCodePolicy` qui valide les codes sans les transformer
- Règle : si `type == STORE && !code.equals("MAGASIN")` → `InvalidLocationCodeException`

### D4 — API Warehouse en lecture seule

- `POST /api/admin/warehouses` — supprimé
- `DELETE /api/admin/warehouses/{id}` — supprimé
- `PATCH /api/admin/warehouses/{id}` — supprimé
- `GET /api/admin/warehouse` — conservé (consultation)
- La création du warehouse système est internalisée dans `SetupBootstrapService.createSystemWarehouse()`

### D5 — Stock par Location, pas par Warehouse

Le stock (`StockBalance`) appartient uniquement à `StockLocation`, jamais à `Warehouse`.

```
Product
    └── StockBalance
            └── StockLocation
                    └── Warehouse
```

Justification : pouvoir distinguer MAGASIN (10 unités) de RESERVE (20 unités) pour un même produit sans ambiguïté.

### D6 — Source unique pour le stock

- `stock_json` dans `Product` est supprimé
- `stock_balances` est la source unique de vérité
- `StockJsonReconciliationSweep` est supprimé après migration

### D7 — Unification de la création d'emplacements

Une seule porte d'entrée : `StockLocationAdminService` via `LocationFactory`.

Sont supprimés comme sources de création implicite :
- `DefaultLocationResolver` (auto-créait MAGASIN si aucun STORE)
- `StockBalanceService.resolveLocationCode()` (auto-créait CUSTOM)
- Créations directes dans `Seeder`, `Migration`, tests

## Modèle final

```
Company
    └── Warehouse (SYSTEM, count=1)
            └── StockLocation (parent NULL)
                    ├── MAGASIN (STORE)
                    │    └── Location enfant (ex: "Rayon frais")
                    └── RESERVE (RESERVE)
                         └── Location enfant (ex: "Stock arrière")

StockBalance
    ├── product → Product
    ├── location → StockLocation
    └── quantity
```

## Codes système réservés

| Code       | Type     | Description              |
|------------|----------|--------------------------|
| `MAGASIN`  | STORE    | Stock de vente           |
| `RESERVE`  | RESERVE  | Stock arrière / réserve  |
| `VEHICULE` | VEHICLE  | Stock mobile (optionnel) |

## Règles métier clés

1. `count(warehouse) == 1` par company
2. `depth(location) <= 2` (root = 0, max child = 1)
3. `type == STORE` → `code == "MAGASIN"`
4. `type == RESERVE` → `code == "RESERVE"`
5. `type == VEHICLE` → `code == "VEHICULE"`
6. Stock unitaire = `StockBalance` uniquement
7. Création d'emplacement via `StockLocationAdminService` uniquement

## Impact backend

| Changement | Fichiers impactés |
|------------|-------------------|
| Supprimer CRUD warehouse | `WarehouseController.java`, `WarehouseService.java` (read-only) |
| Ajouter SystemWarehouseResolver | Nouveau fichier |
| Supprimer StockLocationCatalog | `StockLocationCatalog.java` → supprimer |
| Ajouter LocationHierarchyPolicy | Nouveau fichier (remplace l'ancien `StockLocationPolicy`) |
| Supprimer DefaultLocationResolver | `DefaultLocationResolver.java` |
| Corriger type="MAGASIN" | `WarehouseService.java` |
| Supprimer stock_json | `Product.java`, `ProductJpa.java`, services impactés |
| Supprimer double TransferService | Choisir implémentation hexagonale, supprimer l'ancienne |
| Ajouter contrainte unique | `WarehouseJpa.java` : `@Table(uniqueConstraints = ...)` |

## Impact frontend

| Changement | Fichiers impactés |
|------------|-------------------|
| Masquer création warehouse | Page admin entrepôts |
| Afficher warehouse unique (lecture) | Component warehouse detail |
| Navigation cohérente | Routing modules |

### D6 — Source de vérité stock unique

`stock_balances` est la seule source de vérité. `products.stock_json` est supprimé progressivement (Phase 2). `StockJsonReconciliationSweep` est supprimé après migration.

### D7 — Aucune création implicite de Location

Toute création de `StockLocation` passe exclusivement par `StockLocationAdminService` via `LocationFactory`.
- `DefaultLocationResolver` ne crée plus de location automatiquement
- `StockBalanceService.resolveLocationCode()` ne crée plus de location CUSTOM automatiquement
- `StockLocationCatalog` supprimé, remplacé par `LocationCodePolicy` (validation uniquement)

### D8 — Typage fort : LocationType enum, pas de chaîne

Le type d'un emplacement est toujours un `LocationType` enum, jamais une chaîne libre.

```java
// CORRECT
location.setType(LocationType.STORE)

// INTERDIT
location.setType("STORE")
location.setType("MAGASIN")
```

Les valeurs autorisées pour SMP Lite :
- `LocationType.STORE`
- `LocationType.RESERVE`
- `LocationType.VEHICLE`
- `LocationType.CUSTOM`

Les anciennes valeurs `AISLE`, `SHELF`, `HOME`, `WAREHOUSE` sont réservées SMP Pro et supprimées de l'enum.

### D9 — LocationKind : ROOT / DEPARTMENT / STORAGE_AREA

Ajout d'un second enum `LocationKind` qui décrit la nature structurelle :

```java
public enum LocationKind {
    ROOT,           // parent == null
    DEPARTMENT,     // enfant d'un STORE
    STORAGE_AREA    // enfant d'une RESERVE
}
```

| LocationType | LocationKind |
|-------------|--------------|
| STORE       | ROOT         |
| RESERVE     | ROOT         |
| VEHICLE     | ROOT         |
| CUSTOM      | ROOT, DEPARTMENT ou STORAGE_AREA |

### D10 — StockLocation : systèmeCode + label i18n

Le modèle `StockLocation` distingue :
- `systemCode` : identifiant interne stable (ex: `STORE_MAIN`)
- `label` : texte affiché à l'utilisateur, variable selon la langue (ex: `"Magasin principal"`, `"Main Store"`)

La logique métier utilise `type` (enum) et `systemCode`, jamais `label`.

### D11 — STORE obligatoire + structure rayons

R17 : Le Warehouse doit toujours posséder un `StockLocation` de type `STORE`.
R18 : Tout STORE racine doit avoir au moins un `DEPARTMENT` enfant après configuration initiale.

## Références

- Audit complet : `docs/architecture/SMP_LITE_DOMAIN_MODEL.md`
- Audit gouvernance : audit session juillet 2026
- Décisions validées par : propriétaire produit SMP Lite
- Domain Specification v1.1 : `docs/domain/warehouse-inventory-v1.md`

## Chronologie

1. ADR signée → Gel du modèle
2. Phase 0 : Document Domain Specification v1.1
3. Phase P0 : désactiver Warehouse CRUD, SystemWarehouseResolver, supprimer StockLocationCatalog, LocationHierarchyPolicy, simplifier LocationType enum, ajouter LocationKind
4. Phase P1 : unifier création emplacement, fermer DefaultLocationResolver + StockBalanceService auto-create
5. Phase P2 : supprimer stock_json + StockJsonReconciliationSweep, migration deux étapes (freeze → compare → drop)
6. Phase P3 : supprimer double TransferService, découper StockLocationAdminService
7. Phase P4 : tests domaine (16 invariants)
