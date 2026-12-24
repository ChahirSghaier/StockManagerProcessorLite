# SMP — System Design : Unit Hierarchy Engine

Document de référence pour la hiérarchie logistique des unités commerciales.
Toute évolution backend (MyStocky_backend) ou frontend (MyStocky) doit respecter ce contrat.

## Principe fondamental

Le stock réel est **toujours** conservé dans l'**unité minimale** (unité de base).

Exemples :

| Famille | Base | Niveau 2 | Niveau 3 |
|---------|------|----------|----------|
| Comptage | Pièce | Carton | Palette |
| Poids | Kg | Sac | Palette |
| Volume | Litre | Pack | Palette |

Les unités composées sont des **facettes de lecture/vente/achat**, pas des silos de stock parallèles.

## Modèle produit

Chaque produit possède un `ProductUnitHierarchy` :

```json
{
  "baseUnit": "piece",
  "rules": [
    { "fromUnit": "carton", "toUnit": "piece", "factor": 24 },
    { "fromUnit": "palette", "toUnit": "carton", "factor": 40 }
  ],
  "salePrices": { "piece": 1, "carton": 23, "palette": 850 },
  "purchasePrices": { "piece": 0.8, "carton": 18 }
}
```

### Séparation conversion / tarification

| Concern | Rôle | Exemple |
|---------|------|---------|
| **Conversion** | Quantité saisie → stock base | 6 cartons → 144 pièces |
| **Tarification** | Prix indépendant par niveau | Carton = 23 DT même si 24 × 1 DT = 24 DT |

Le prix d'une palette **n'est jamais calculé automatiquement**. L'administrateur le définit explicitement.

## Backend (MyStocky_backend)

### Services

| Service | Rôle |
|---------|------|
| `UnitHierarchyEngine` | Moteur central : lecture, validation, conversion, stock multi-unités |
| `StockUnitConverter` | Résolution unité saisie → unité stock existante |
| `CommercialUnitSemanticsService` | Libellés, références prix, affichage conditionnement |
| `InvoiceLineUnitEnrichmentService` | Audit conversion sur lignes facture |

### Endpoints

| Méthode | Path | Usage |
|---------|------|-------|
| GET | `/api/produits/{id}/unit-hierarchy` | Page Configuration Unités |
| PUT | `/api/produits/{id}/unit-hierarchy` | Sauvegarde hiérarchie + prix |
| GET | `/api/produits/{id}/stock-availability?localisation=` | Stock multi-unités (vente/achat) |

`GET /api/produits/{id}` inclut aussi `unitHierarchy` dans la réponse.

### Audit

**Mouvements stock** (`StockMovement`) :

- `uniteSaisie`, `quantiteSaisie` — saisie utilisateur
- `unite` — unité stock (base)
- `quantiteConvertie` — quantité en unité stock

**Lignes facture** (`LigneFacture`) :

- `unite`, `quantite` — saisie
- `uniteBase`, `quantiteBase`, `conversionLabel` — trace conversion

## Frontend (MyStocky)

### Page standalone

Route Admin : `/app/products/:productId/units`

Contenu :

1. Unité de base (lecture)
2. Règles de conversion (fromUnit, toUnit, factor)
3. Prix vente / achat par unité (indépendants)
4. Résumé conditionnement
5. Aperçu stock multi-unités

Patterns obligatoires : `PageHeaderComponent`, Repository + mapping DTO, pas de logique stock persistante côté UI.

### Lignes facture (Smart Inventory Lines)

`InvoiceInventoryLineService` est le **seul** moteur partagé vente/achat :

1. Charger `unitHierarchy` du produit
2. Alimenter le sélecteur d'unité via `availableUnits`
3. Appliquer le prix de l'unité choisie depuis `salePrices` / `purchasePrices`
4. Appeler `stock-availability` pour afficher : `500 Pièce | 20.833 Carton | 0.521 Palette`
5. Contrôle vente `Stock First` : convertir quantité saisie en base avant comparaison

Le composant `app-invoice-business-item` affiche :

- Sélecteur unité dynamique (plus de liste fixe si hiérarchie configurée)
- Badge stock avec `displaySummary` ou quantité emplacement convertie

### Repository

`ProductRepository` expose :

- `getUnitHierarchy(productId)`
- `updateUnitHierarchy(productId, request)`
- `getStockAvailability(productId, localisation?)`

Mapping : normaliser les unités backend (`piece`) vers labels UI (`PIECE`) uniquement à la couche présentation.

## Flux métier

### Achat — 6 cartons

```text
Saisie : 6 carton
Conversion : 144 piece
Stock : +144 piece
Audit : "6 carton = 144 piece"
```

### Vente — 2 cartons (stock 500 pièces)

```text
Saisie : 2 carton
Conversion : 48 piece
Stock : 500 - 48 = 452 piece
Affichage : 452 piece | 18.833 carton | ...
```

## Compatibilité

- Produits sans hiérarchie : comportement legacy (unité unique, stock direct)
- Statistiques / dashboard : lisent le stock base via backend
- Factures existantes : champs audit optionnels, rétrocompatibles MongoDB

## Fichiers de pilotage

1. `docs/system_design.md` — ce document (contrat technique)
2. `docs/design-system.md` — grammaire UI
3. `docs/frontend-roadmap.md` — ordre d'implémentation
4. `../BUILD_STATUS.md` — validation build
