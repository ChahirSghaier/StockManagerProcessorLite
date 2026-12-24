# Audit Product → Stock Workflow

**Date:** 13 Juillet 2026  
**Objectif:** Identifier les endpoints et services existants avant implémentation Phase 3.7.1

---

## 1. Backend Endpoints Audit

### 1.1 Endpoints Existants (déduits du frontend)

| Endpoint | Méthode | Description | Statut |
|----------|---------|-------------|--------|
| `/admin/stock/locations/default` | GET | Emplacement par défaut | ✅ Existe |
| `/admin/stock/locations/active` | GET | Liste emplacements actifs | ✅ Existe |
| `/agent/stock/locations/active` | GET | Liste emplacements actifs (agent) | ✅ Existe |
| `/admin/stock/locations` | POST | Créer emplacement | ✅ Existe |
| `/admin/stock/locations/{code}` | PATCH | Mettre à jour emplacement | ✅ Existe |
| `/admin/stock/locations/{code}` | DELETE | Archiver emplacement | ✅ Existe |
| `/admin/stock/locations/{code}/products` | GET | Produits emplacement | ✅ Existe |
| `/agent/stock/locations/{code}/products` | GET | Produits emplacement (agent) | ✅ Existe |
| `/admin/stock/locations/{code}/movements` | GET | Mouvements emplacement | ✅ Existe |
| `/agent/stock/locations/{code}/movements` | GET | Mouvements emplacement (agent) | ✅ Existe |
| `/produits/stock-movements/recent` | GET | Mouvements récents | ✅ Existe |
| `/produits/{id}/stock-movements` | GET | Mouvements produit | ✅ Existe |
| `/produits/{id}/stock` | PATCH | Ajuster stock produit | ✅ Existe (deprecated) |
| `/admin/stock/transfers` | POST | Créer transfert | ✅ Existe |

### 1.2 Endpoints Manquants

| Endpoint | Méthode | Description | Priorité |
|----------|---------|-------------|----------|
| `/admin/stock/movements` | POST | Créer StockMovement | Haute |
| `/produits/{id}/stock-balance` | GET | Stock actuel produit | Haute |

**Note:** L'endpoint `adjustProductStock` existe mais est marqué deprecated. Il faut vérifier s'il supporte le type INITIALIZATION.

---

## 2. Frontend Services Audit

### 2.1 Repository

**Fichier:** `src/app/features/stock/data/stock.repository.ts`

| Méthode | Description | Utilisation |
|---------|-------------|-------------|
| `getDefaultLocation()` | Emplacement par défaut | ✅ Utilisable |
| `listActiveLocations()` | Liste emplacements | ✅ Utilisable |
| `createLocation()` | Créer emplacement | ✅ Utilisable |
| `updateLocation()` | Mettre à jour emplacement | ✅ Utilisable |
| `archiveLocation()` | Archiver emplacement | ✅ Utilisable |
| `listLocationProducts()` | Produits emplacement | ✅ Utilisable |
| `listLocationMovements()` | Mouvements emplacement | ✅ Utilisable |
| `listRecentMovements()` | Mouvements récents | ✅ Utilisable |
| `listProductMovements()` | Mouvements produit | ✅ Utilisable |
| `adjustProductStock()` | Ajuster stock produit | ⚠️ Deprecated |

### 2.2 Stores

**Fichiers existants:**
- `dashboard.store.ts` - Dashboard stock
- `inventory.store.ts` - Inventaire
- `location.store.ts` - Emplacements
- `sales-context.store.ts` - Contexte ventes
- `transfer.store.ts` - Transferts
- `warehouse.store.ts` - Entrepôts

**Store manquant:**
- `stock-movement.store.ts` - Gestion mouvements stock

### 2.3 Services

**Fichiers existants:**
- `transfer.service.ts` - Service transfert

**Services manquants:**
- `stock-movement.service.ts` - Service mouvements stock

---

## 3. Modèles Existant

### 3.1 StockMovement

**Fichier:** `src/app/features/stock/models/stock.model.ts`

```typescript
export type StockMovementType = 'IN' | 'OUT' | 'TRANSFER' | 'ADJUSTMENT' | 'INITIALIZATION' | 'ENTREE' | 'SORTIE' | 'TRANSFERT' | 'INITIALISATION' | string;

export interface StockMovement {
  id: string;
  produitId?: string;
  sku?: string;
  unite?: string;
  quantite?: number;
  type?: StockMovementType;
  localisationSource?: string;
  localisationDestination?: string;
  origin?: string;
  referenceId?: string;
  referenceNumber?: string;
  factureType?: string;
  factureNature?: string;
  tvaApplicable?: boolean;
  tauxTva?: number;
  notes?: string;
  userId?: string;
  performedBy?: string;
  createdAt?: string;
}
```

✅ **StockMovementType inclut INITIALIZATION**

### 3.2 AdjustStockRequest

```typescript
export interface AdjustStockRequest {
  produitId?: string;
  unite: string;
  quantiteDelta?: number;
  quantiteTransfert?: number;
  quantiteMin?: number;
  quantiteMax?: number;
  localisation?: string;
  destination?: string;
  operationType?: string;
  notes?: string;
}
```

⚠️ **operationType** peut supporter INITIALIZATION (à vérifier)

---

## 4. Architecture Recommandée

### 4.1 Flux Stock Initial

```
ProductPage
    ↓
StockInitializationModal (composant)
    ↓
StockMovementStore (nouveau)
    ↓
StockMovementService (nouveau)
    ↓
StockRepository (existant)
    ↓
Backend
```

### 4.2 Flux Product → Transfer

```
ProductPage
    ↓
TransferStore (existant)
    ↓
TransferService (existant)
    ↓
Backend
```

**Implémentation:**
- ProductPage passe productId via router state ou query params
- TransferPage lit productId et pré-rempli le formulaire

---

## 5. Composants à Créer

### 5.1 StockInitializationModal

**Emplacement:** `src/app/features/stock/components/stock-initialization-modal.component.ts`

**Responsabilité:**
- Formulaire initialisation stock produit
- Validation stock existant
- Création StockMovement type INITIALIZATION

**Inputs:**
- `productId: string`
- `productName: string`

**Outputs:**
- `initialized: EventEmitter<void>`

### 5.2 ProductMovementsView

**Emplacement:** `src/app/features/stock/components/product-movements-view.component.ts`

**Responsabilité:**
- Affichage mouvements filtrés par produit
- Pagination
- Filtres par type/date

**Inputs:**
- `productId: string`

---

## 6. Services à Créer

### 6.1 StockMovementService

**Emplacement:** `src/app/features/stock/services/stock-movement.service.ts`

**Méthodes:**
```typescript
createInitialization(request: StockMovementRequest): Observable<StockMovement>
getProductStockBalance(productId: string): Observable<StockBalance>
```

### 6.2 StockMovementStore

**Emplacement:** `src/app/features/stock/stores/stock-movement.store.ts`

**État:**
```typescript
readonly loading = signal(false)
readonly error = signal<string | null>(null)
readonly productMovements = signal<PagedResponse<StockMovement>>(emptyPagedResponse)
readonly productStockBalance = signal<StockBalance | null>(null)
```

**Méthodes:**
```typescript
loadProductMovements(productId: string, filter: StockMovementFilter)
loadProductStockBalance(productId: string)
initializeStock(request: StockMovementRequest)
```

---

## 7. Routes à Ajouter

### 7.1 Product Movements

**Route:** `/app/products/{id}/movements`

**Composant:** ProductMovementsView (ou page dédiée)

**Guard:** RoleGuard (ADMIN/AGENT)

---

## 8. Traductions à Ajouter

### 8.1 FR

```json
{
  "stock": {
    "initialization": {
      "title": "Initialiser le stock",
      "description": "Définir le stock initial pour ce produit",
      "warehouse": "Entrepôt",
      "location": "Emplacement",
      "quantity": "Quantité",
      "unit": "Unité",
      "reason": "Motif",
      "confirm": "Confirmer",
      "cancel": "Annuler",
      "success": "Stock initial enregistré",
      "error": "Erreur lors de l'initialisation",
      "existing_stock_warning": "Ce produit possède déjà du stock. Voulez-vous ajouter un mouvement initial ?"
    },
    "movements": {
      "title": "Mouvements de stock",
      "filter_by_type": "Filtrer par type",
      "filter_by_date": "Filtrer par date",
      "initialization": "Initialisation",
      "sale": "Vente",
      "transfer": "Transfert",
      "adjustment": "Ajustement"
    }
  }
}
```

### 8.2 EN et AR

À ajouter de manière similaire.

---

## 9. Risques

| Risque | Impact | Mitigation |
|--------|--------|------------|
| Endpoint INITIALIZATION inexistant | Haute | Vérifier backend avant implémentation |
| adjustProductStock deprecated | Moyenne | Créer nouveau endpoint si nécessaire |
| StockBalance endpoint inexistant | Moyenne | Calculer depuis mouvements existants |

---

## 10. Plan d'Action

1. ✅ Audit backend/frontend terminé
2. ⏳ Vérifier backend pour endpoint INITIALIZATION
3. ⏳ Créer StockMovementService
4. ⏳ Créer StockMovementStore
5. ⏳ Créer StockInitializationModal
6. ⏳ Intégrer dans ProductPage
7. ⏳ Créer ProductMovementsView
8. ⏳ Implémenter Product → Transfer avec pré-sélection
9. ⏳ Ajouter traductions
10. ⏳ Tests E2E

---

## Conclusion

L'architecture frontend est prête. Les services repository existent pour la plupart des opérations. Il manque principalement:
- Service/Store dédié pour StockMovement
- Modal d'initialisation
- Vue mouvements filtrée par produit

La priorité est de vérifier le backend pour l'endpoint de création StockMovement avec type INITIALIZATION.
