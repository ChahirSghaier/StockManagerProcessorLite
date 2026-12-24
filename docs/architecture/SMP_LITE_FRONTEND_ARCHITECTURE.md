# SMP Lite Frontend Architecture

> **Statut : Référence officielle — gelé pour SMP Lite 1.x**
>
> Ce document définit les frontières du frontend Angular.
> Le frontend n'est pas organisé par écrans, mais par **bounded contexts**
> qui reflètent exactement le Domain Model backend.
>
> **Tout développement frontend doit respecter ce document.**
>
> Dernière mise à jour : 2026-07-12

---

## 1. Objectif

Assurer une **symétrie stricte** entre le backend et le frontend.

Le backend est organisé autour de cinq concepts métier
(`Warehouse`, `Location`, `StockBalance`, `StockMovement`, `Product`).
Le frontend reprend exactement ces mêmes frontières, avec
un service, un store, des modèles et des pages par domaine.

Cette symétrie :

- réduit la complexité cognitive
- facilite les tests
- rend les APIs lisibles
- prépare SMP Lite 1.x à évoluer sans accumuler de dette technique

---

## 2. Architecture des dossiers

```
src/
  app/
    core/                       # Singleton : guards, interceptors, kernel
    shared/                     # Composants réutilisables, pipes, layouts
    features/
      inventory/                # Warehouse, Location, Transfer, Adjustment, Dashboard
      catalog/                  # Produits, Catégories, Tarifs, Taxes
      sales/                    # POS, Factures, Paiements, Sales Context
      administration/           # Utilisateurs, Licences, Configuration, Permissions, Logs
      auth/                     # Login
      setup/                    # Wizard d'initialisation
      welcome/                  # Page d'accueil
      ...
```

Toute nouvelle fonctionnalité s'ajoute dans un bounded context existant.
La création d'un nouveau bounded context est une **décision d'architecture**.

### 2.1 Convention interne d'un bounded context

```
features/inventory/
  warehouse/
    pages/          warehouse-list.page.ts, warehouse-form.page.ts
    components/     warehouse-card.component.ts, warehouse-selector.component.ts
    services/       warehouse.service.ts
    stores/         warehouse.store.ts
    models/         warehouse.model.ts
  location/
    pages/          location-tree.page.ts
    components/     location-tree-node.component.ts
    services/       location.service.ts
    stores/         location.store.ts
    models/         location.model.ts
  transfer/
    pages/          transfer.page.ts
    components/     transfer-item-row.component.ts
    services/       transfer.service.ts
    stores/         transfer.store.ts
    models/         transfer.model.ts
  inventory/ (adjustment)
    pages/          inventory.page.ts
    components/     inventory-table.component.ts, inventory-line.component.ts, inventory-adjust-dialog.ts
    services/       inventory.service.ts
    stores/         inventory.store.ts
    models/         inventory.model.ts
  dashboard/
    pages/          dashboard.page.ts
    components/     dashboard-kpi-card.component.ts, dashboard-location-card.component.ts
    services/       dashboard.service.ts
    stores/         dashboard.store.ts
    models/         dashboard.model.ts
```

---

## 3. Bounded Contexts

### 3.1 Inventory

Responsabilités : Warehouse, Location, Transfer, Inventory (adjustment), Dashboard.

| Backend Controller           | Angular Service       | Store             | Pages                        |
| ---------------------------- | --------------------- | ----------------- | ---------------------------- |
| `AdminWarehouseController`   | `WarehouseService`    | `WarehouseStore`  | WarehouseList, WarehouseForm |
| `AdminStockLocationController` + `LocationTreeService` | `LocationService` | `LocationStore` | LocationTree |
| `AdminTransferController`    | `TransferService`     | `TransferStore`   | TransferPage                 |
| `AdminInventoryController`   | `InventoryService`    | `InventoryStore`  | InventoryPage, AdjustDialog  |
| `AdminStockDashboardController` | `DashboardService` | `DashboardStore`  | DashboardPage                |
| `SalesStockContextController` | `SalesContextService` | `SalesContextStore` | POS (intégré)              |

Routes Angular :

```
/inventory/warehouses
/inventory/locations/tree
/inventory/transfers
/inventory/adjustments
/inventory/dashboard
```

### 3.2 Catalog

Responsabilités : Produits, Catégories, Tarifs, Taxes.

| Backend Controller | Angular Service | Store | Pages |
|---|---|---|---|
| `ProduitController`, etc. | (existant) | (existant) | (existant) |

Conservé sans modification pour SMP Lite 1.x.

### 3.3 Sales

Responsabilités : POS, Factures, Paiements, Sales Context.

| Backend Controller | Angular Service | Store | Pages |
|---|---|---|---|
| `FactureController`, etc. | (existant) | (existant) | (existant) |
| `SalesStockContextController` | `SalesContextService` | `SalesContextStore` | POS (intégré) |

Conservé sans modification pour SMP Lite 1.x.
Sales Context intégré au POS existant.

### 3.4 Administration

Responsabilités : Utilisateurs, Licences, Configuration, Permissions, Logs.

Conservé sans modification pour SMP Lite 1.x.

---

## 4. Règles d'architecture (gelées)

```
FRONT-001   Aucun HttpClient dans les composants.
            L'appel HTTP est toujours dans un Service.

FRONT-002   Les composants (pages et composants UI) ne connaissent que les Stores.
            Ils n'appellent jamais directement un Service HTTP ou un Repository.

            Chaîne : Page → Store → Service → REST

FRONT-003   Les Services ne contiennent aucune logique métier.
            Ils encapsulent uniquement les appels REST.
            La logique métier est exécutée par le backend.

FRONT-004   Les Stores Signals représentent uniquement l'état UI.
            Pas de logique métier dans les Stores.

FRONT-005   Toute règle métier est exécutée par le backend.
            Le frontend ne fait que projeter l'état.

FRONT-006   Une page appelle un ou plusieurs Stores.
            Jamais directement un Service HTTP.

FRONT-007   Chaque endpoint REST possède un DTO TypeScript dédié.
            Modèle = interface TypeScript = DTO backend.

FRONT-008   Aucun modèle TypeScript partagé entre deux bounded contexts.
            Si un type est utilisé par deux contextes, c'est un signe
            que les frontières sont mal définies.

FRONT-009   Les pages ne reconstruisent jamais des données déjà calculées
            par le backend. Exemple : LocationTreeResponse est affiché
            directement via un composant récursif, sans transformation.

FRONT-010   Les modèles TypeScript doivent rester strictement alignés
            avec les DTO backend. Aucune transformation structurelle
            n'est autorisée dans les Services.

            Exemple :
              WarehouseResponse (backend) → Warehouse (TypeScript)
              même structure, pas de mapping inutile.
```

---

## 5. Mapping Controller → Service

Chaque contrôleur REST backend **d'un bounded context inventory**
donne lieu à **exactement un** service Angular :

```
AdminWarehouseController   →   WarehouseService
                                GET    /api/admin/warehouses
                                POST   /api/admin/warehouses
                                PUT    /api/admin/warehouses/{id}
                                PATCH  /api/admin/warehouses/{id}/activate
                                PATCH  /api/admin/warehouses/{id}/disable

StockLocationController     →   LocationService
                                GET    /api/admin/stock/locations/tree?warehouseId=
                                POST   /api/admin/stock/locations
                                PUT    /api/admin/stock/locations/{code}
                                PATCH  /api/admin/stock/locations/{code}/activate
                                PATCH  /api/admin/stock/locations/{code}/disable

AdminTransferController     →   TransferService
                                POST   /api/admin/stock/transfers

AdminInventoryController    →   InventoryService
                                GET    /api/admin/stock/inventory/{locationId}
                                POST   /api/admin/stock/inventory/adjust

AdminStockDashboardController → DashboardService
                                GET    /api/admin/stock/locations/{locationId}/summary
                                GET    /api/admin/stock/locations/{locationId}/products
                                GET    /api/admin/stock/warehouses/{warehouseId}/summary

SalesStockContextController →   SalesContextService
                                GET    /api/sales/stock-location
```

---

## 6. Convention des suffixes

| Suffixe | Signification | Exemple |
|---------|---------------|---------|
| `page` | Composant associé à une route | `warehouse-list.page.ts` |
| `component` | Composant réutilisable | `location-tree-node.component.ts` |
| `dialog` | Fenêtre modale | `inventory-adjust-dialog.ts` |
| `service` | Appels HTTP | `warehouse.service.ts` |
| `store` | State management (Signals) | `warehouse.store.ts` |
| `model` | Interface TypeScript / DTO | `warehouse.model.ts` |

Aucune ambiguïté.

---

## 7. Signaux (Stores)

Chaque Store expose exactement trois signaux :

```typescript
class WarehouseStore {
  readonly data: Signal<Warehouse[]>
  readonly loading: Signal<boolean>
  readonly error: Signal<string | null>
  readonly reload: () => void
}
```

Pas de logique métier.

Le Store appelle le Service HTTP, stocke le résultat,
expose les signaux.

---

## 8. Évolution

### Autorisé

- Ajouter une page dans un bounded context existant.
- Ajouter un service si un nouveau contrôleur REST apparaît.
- Ajouter un composant réutilisable dans `shared/`.
- Ajouter un store pour un nouveau domaine.

### Interdit

- Créer un dossier `stock-v2/`.
- Dupliquer un endpoint dans plusieurs services.
- Introduire de la logique métier côté Angular.
- Réorganiser les bounded contexts sans décision d'architecture.
- Partager un modèle TypeScript entre deux bounded contexts.

---

## 9. Ce qui est conservé sans modification

- Standalone Components
- Repository Pattern (découpé par domaine)
- Guards (welcome, setup, auth, license, role)
- Lazy Loading
- Desktop Shell (`core/shared/layouts/`)
- Internationalisation (`@ngx-translate/core`)
- Alias TypeScript (à créer : `@core/`, `@shared/`, `@features/`, `@models/`)

---

## 10. Ce qui sera supprimé progressivement

- `features/stock-info/` — remplacé par `features/inventory/dashboard/`
- `features/causal/` — conservé en mode maintenance. Suppression uniquement
  si les besoins d'audit métier sont entièrement couverts par Inventory Dashboard.
- Legacy `stock.repository.ts` fallback admin/agent — remplacé par les services par domaine
- SVG charts inline — extraits en composants réutilisables
- Anciens modèles RC1 (`stock-kpi.model.ts`, `stock-balance.model.ts`) — remplacés par les DTO alignés backend
