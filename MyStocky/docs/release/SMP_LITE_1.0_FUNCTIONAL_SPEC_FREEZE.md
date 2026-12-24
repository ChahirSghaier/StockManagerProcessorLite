# SMP Lite 1.0 — Functional Specification Freeze

**Date:** 13 July 2026  
**Statut:** GELÉ — aucune modification fonctionnelle sans décision explicite  
**Prochaine étape:** Validation RC1 sur machine cible  

Ce document fixe le périmètre métier de SMP Lite 1.0. Il sert de référence pour décider ce qui est corrigé avant RC1, reporté en V1.1, ou appartient à SMP Pro.

---

## 1. Positionnement produit

### Cible
- Épicerie, boutique, pharmacie, petite entreprise, POS mono-site
- Desktop offline, licence lifetime
- Un utilisateur technique (pas un logisticien)

### Non-cible (V1.1 / SMP Pro)
- Entrepôt multi-zone, logistique, cross-docking
- Analyse ABC, rotation stock avancée, KPI supply chain
- Multi-sites synchronisés

---

## 2. Modèle de stockage (Location)

### Gelé pour V1.0

```
Entrepôt (Warehouse)
  └── Magasin Principal (Location unique, créée automatiquement)
```

- Le backend reste générique (`parent_id`, `LocationType` WAREHOUSE|ZONE|SHELF|BIN)
- L'interface expose uniquement le mode simplifié

### Comportement attendu

| Action | Résultat |
|--------|----------|
| Créer un entrepôt | `StockLocationAdminService` crée 1 Location "Magasin Principal" automatiquement |
| Transférer | Source/Destination = "Magasin Principal" ou entrepôt, pas de LocationId technique visible |
| Vente | Déduction sur la Location par défaut de l'entrepôt |
| Inventaire | Comptage sur le "Magasin Principal" |

### Exclu V1.0
- LocationTree (page masquée de la navigation)
- Création manuelle de Zone / Shelf / Bin
- Multi-locations par entrepôt

### Rétrocompatibilité
- Les colonnes `parent_id`, `type`, `warehouse_id` restent dans `stock_locations`
- Les endpoints REST existants restent inchangés
- `StockLocationAdminService` est modifié pour créer 1 seule location par défaut

---

## 3. Unité de stock

### Règle V1.0

```
Product
 ├── unite_base    ← unité de référence du stock (obligatoire)
 ├── unite_vente   ← unité de vente (peut être différente)
 └── conversion    ← facteur de conversion (ex: 1 carton = 24 pièces)
```

Toute opération stock (initialisation, transfert, vente, inventaire) utilise `unite_base` comme unité de compte interne.

### Comportement attendu

| Opération | Unité saisie | Unité stock |
|-----------|-------------|-------------|
| Initialiser | `unite_vente` (carton) → converti → stocké en `unite_base` (pièces) |
| Vente | `unite_vente` (carton) → converti → déduit en `unite_base` (pièces) |
| Transfert | `unite_base` uniquement |
| Inventaire | `unite_base` uniquement |

### Exclu V1.0
- Conversion automatique inverse (déstockage en unité vente)
- Unité composée (ex: pièce + kg)
- Validation de conversion manquante (warning log, pas de blocage)

---

## 4. Workflow stock

### 4.1 Initialisation

```
ProductPage
  ↓  clic "Initialiser"
ProductMovementPage (productId préchargé dans l'URL)
  ↓  qty + location (Magasin Principal par défaut)
StockMovementService.initializeStock()
  ↓
Balance mise à jour
```

**Règle :** Une action lancée depuis un produit ne doit jamais demander à l'utilisateur de rechercher ce même produit.

### 4.2 Transfert

```
ProductPage (optionnel)
  ↓  clic "Transférer"
TransferPage (productId préchargé si depuis ProductPage)
  ↓  source + destination + lignes
StockMovementService.transferStock()
  ↓
Balances mises à jour
```

### 4.3 Inventaire

```
CountPage
  ↓  saisie quantité réelle
StockMovementService.adjustStock()
  ↓
Écart = quantité système - quantité réelle
Balance mise à jour
```

### 4.4 Vente

```
InvoicePage (validation)
  ↓
StockMovementService.recordOut()
  ↓
Balance déduite (unité base)
```

### Routes gelées

| Route | Page | Statut |
|-------|------|--------|
| `/app/stock/movements/:productId` | `ProductMovementPage` | ✅ V1.0 (INITIALIZATION + historique) |
| `/app/stock/transfer` | `TransferPage` | ✅ V1.0 |
| `/app/stock/count` | `CountPage` | ✅ V1.0 |
| `/app/stock/dashboard` | Stock Dashboard | ✅ V1.0 |
| `/app/causal/timeline/p/:productId` | → redirect → `/app/stock/movements/:productId` | ✅ Pont technique conservé |
| `/app/stock/location-tree` | `LocationTreePage` | 🟡 Masqué de la navigation, accessible via URL directe |
| `/app/causal/*` | Causal debug | 🟢 Existant, non testé en validation |

---

## 5. Navigation

### ADMIN_NAV (gelée)

```
Dashboard
Catalogue / Produits
Stock
  ├ Stock actuel
  ├ Entrées / Sorties
  ├ Inventaire
  └ Stockage (Paramètres)
Ventes / Factures
Clients
Administration
  ├ Utilisateurs
  ├ Licence
  ├ Paramètres
  └ Stockage avancé (V1.1)
```

### AGENT_NAV (gelée)

```
Dashboard
Catalogue
Stock (vue simplifiée)
Ventes
```

### Éléments supprimés de la navigation (existants en backend)

| Élément | Raison |
|---------|--------|
| Entrepôts (sidebar) | Remplacé par "Stockage" |
| Emplacements (sidebar) | Trop technique pour V1.0, masqué |
| Mouvements (sidebar) | Fusionné dans "Entrées / Sorties" |
| LocationTree | V1.1 |

---

## 6. Périmètre de validation RC1

### Testé obligatoirement

1. **Installation** : machine vierge → setup → dashboard
2. **Catalogue** : créer un produit avec `unite_base`
3. **Stock initial** : initialiser depuis ProductPage → balance correcte
4. **Vente** : facture → stock déduit → balance cohérente
5. **Transfert** : entrepôt A → B → balances mises à jour
6. **Inventaire** : saisir quantité → écart calculé → ajustement
7. **Dashboard** : KPIs cohérents avec les mouvements
8. **Navigation** : ADMIN et AGENT sidebar complète

### Non testé (V1.1)

- Causal debug, timeline, inspector
- Offline replay (crash, reprise)
- Location tree (création manuelle)
- Mouvements avancés (historique détaillé)
- Conversion d'unité complexe

### Bugs connus (contournés)

| Bug | Contournement |
|-----|---------------|
| LocationTree "Create Location" cassé | Créer warehouse via `WarehouseFormPage` → location automatique créée |
| Transfer depuis ProductPage sans `?productId=` | Naviguer via Stock > Transfer, sélectionner manuellement le produit |
| Initialisation sans unité base | Définir `unite_base` sur le produit avant initialisation |

---

## 7. Roadmap post-V1.0

### V1.1 (priorisé)

- Contexte produit (`?productId=`) dans TransferPage
- LocationTree fonctionnel (création magasin)
- Cache navigateur pour offline first
- Unité de conversion avancée
- Rapport de stock exportable

### SMP Pro (non planifié)

- Multi-sites synchronisés
- Zones / Rayons / Bacs
- Analyse ABC / rotation
- KPI supply chain
- API publique

---

## 8. Décisions d'architecture gelées

| Décision | Valeur |
|----------|--------|
| Backend générique, UI simplifiée | Le modèle `StockLocation` reste complet; l'interface n'expose que le niveau Warehouse + Magasin |
| `ddl-auto=validate` | Base pré-initialisée livrée avec l'installateur |
| `unite_base` obligatoire | Tout produit doit avoir une unité de base avant toute opération stock |
| Offline asynchrone | Queue + replay engine, ne bloque pas le métier |
| Causal bridge conservé | `/app/causal/timeline/p/:productId` redirige vers Stock, ne pas supprimer |
| `LocationTreePage` masquée | Reliquat technique accessible via URL, pas de lien dans la navigation |
| Bouton "Create Location" | Retiré du template `LocationTreePage` pour éviter la confusion |

---

*Document gélé — 13 Juillet 2026*  
*Prochaine révision : après validation RC1*
