# Audit Fonctionnel Stock + Navigation

**Date:** 13 Juillet 2026  
**Version:** SMP Lite 1.1.0  
**Objectif:** Identifier les problèmes métier et de navigation avant RC1

---

## 1. Navigation Actuelle

### 1.1 Sidebar Navigation (AGENT)

```
📊 Dashboard
📄 Vente rapide
📄 Factures
📦 Produits
🏭 Stock
   ├── Tableau de bord
   └── Arbre emplacements
💰 Session caisse
📥 Boîte de réception
```

**Fichier:** `src/app/core/navigation/navigation.config.ts` (AGENT_NAV)

### 1.2 Sidebar Navigation (ADMIN)

```
📊 Dashboard
📄 Factures
📦 Produits
🏭 Stock
   ├── Tableau de bord
   ├── Entrepôts
   ├── Emplacements
   ├── Arbre emplacements
   ├── Transferts
   ├── Inventaire
   └── Historique
📥 Boîte de réception
👥 Clients
📊 Rapports
🏷️ Promotions
👥 Utilisateurs
⚙️ Paramètres
   ├── Entreprise
   ├── Configuration
   ├── Sessions agent
   └── Système
```

**Fichier:** `src/app/core/navigation/navigation.config.ts` (ADMIN_NAV)

### 1.3 Problèmes Identifiés

| Problème | Impact | Priorité |
|----------|--------|----------|
| **Stock Dashboard** dupliqué dans Stock | Confusion utilisateur | Haute |
| **Emplacements** et **Arbre emplacements** redondants | Navigation confuse | Haute |
| **Historique** dans Stock mais route `/app/causal/timeline` | Incohérence | Moyenne |
| **Produits** sans sous-menu (catégories) | Navigation incomplète | Moyenne |
| **Paramètres** éclaté en plusieurs items | UX fragmentée | Basse |

---

## 2. Navigation Cible (Recommandée)

### 2.1 ADMIN

```
📊 Dashboard

📦 Catalogue
   ├── Produits
   └── Catégories

🏭 Stock
   ├── Vue stock
   ├── Entrepôts
   ├── Emplacements
   ├── Transferts
   ├── Inventaire
   └── Historique

💰 Vente
   ├── Factures
   └── Rapports

👥 Clients

⚙️ Administration
   ├── Utilisateurs
   ├── Paramètres
   ├── Configuration
   └── Sessions agent
```

### 2.2 AGENT

```
📊 Dashboard

💰 Vente
   ├── Vente rapide
   └── Factures

📦 Catalogue
   ├── Produits
   └── Catégories

🏭 Stock
   ├── Vue stock
   └── Emplacements

💰 Session caisse
```

---

## 3. Pages Existantes

### 3.1 Stock

| Route | Page | Statut |
|-------|------|--------|
| `/app/stock/dashboard` | Stock Dashboard | ✅ Existe |
| `/app/stock/warehouses` | Entrepôts | ✅ Existe |
| `/app/stock/locations` | Emplacements | ✅ Existe |
| `/app/stock/locations-tree` | Arbre emplacements | ✅ Existe |
| `/app/stock/transfers` | Transferts | ✅ Existe |
| `/app/stock/counts` | Inventaire | ✅ Existe |
| `/app/stock-info` | Info Stock | ✅ Existe |
| `/app/causal/timeline` | Historique | ✅ Existe |

### 3.2 Produits

| Route | Page | Statut |
|-------|------|--------|
| `/app/products` | Liste produits | ✅ Existe |
| `/app/products/create` | Création produit | ✅ Existe |
| `/app/products/categories` | Catégories | ✅ Existe |

### 3.3 Factures

| Route | Page | Statut |
|-------|------|--------|
| `/app/invoices` | Shell factures | ✅ Existe |
| `/app/invoices/sale` | Vente | ✅ Existe |
| `/app/invoices/quick-sale` | Vente rapide | ✅ Existe |
| `/app/invoices/returns` | Retours | ✅ Existe |
| `/app/invoices/print` | Impression | ✅ Existe |

---

## 4. Pages Manquantes

| Page | Description | Priorité |
|------|-------------|----------|
| **Stock View** | Vue consolidée du stock par emplacement | Haute |
| **Product Initial Stock** | Formulaire initialisation stock produit | Haute |
| **Stock Movement Detail** | Détail mouvement stock | Moyenne |

---

## 5. Actions Métier Manquantes

### 5.1 Stock Initial

**Problème:** Un produit existe mais n'a pas forcément de stock initial.

**Flux recommandé:**

```
Créer produit
       ↓
Stock initial ?
       |
       ├── Oui → créer StockMovement INITIAL
       │          - productId
       │          - quantity
       │          - type: INITIALIZATION
       │          - warehouseId
       │          - locationId
       │          - reason
       │
       └── Non → stock = 0
```

**Avantages:**
- Traçabilité complète
- Inventaire cohérent
- Historique complet

### 5.2 Product → Transfer

**Problème:** Bouton "Transférer" dans page produit est ambigu.

**Clarification:**

```
Produit
 |
 └── Transférer
      ↓
ouvre TransferPage
avec produit pré-sélectionné
```

**Logique:** Le transfert reste dans le module Stock, mais peut être déclenché depuis Produit.

---

## 6. Traductions Manquantes

### 6.1 Clés i18n à vérifier

**Navigation Stock:**
```json
{
  "nav": {
    "stock": {
      "dashboard": "Tableau de bord",
      "warehouses": "Entrepôts",
      "locations": "Emplacements",
      "locations_tree": "Arbre emplacements",
      "transfers": "Transferts",
      "counts": "Inventaire",
      "history": "Historique"
    }
  }
}
```

**Statut actuel:**
- ✅ `nav.stock.dashboard` - Existe
- ✅ `nav.stock.warehouses` - Existe
- ✅ `nav.stock.locations` - Existe
- ✅ `nav.stock.locations_tree` - Existe
- ✅ `nav.stock.transfers` - Existe
- ✅ `nav.stock.counts` - Existe
- ❌ `nav.stock.history` - Manquant (route utilise `nav.history`)

### 6.2 Audit i18n

**Script de validation:** `scripts/validate-i18n.js`

**Résultats:**

✅ **Navigation Stock - Toutes les clés présentes:**
- `nav.stock.dashboard` ✅ FR/EN/AR
- `nav.stock.warehouses` ✅ FR/EN/AR
- `nav.stock.locations` ✅ FR/EN/AR
- `nav.stock.locations_tree` ✅ FR/EN/AR
- `nav.stock.transfers` ✅ FR/EN/AR
- `nav.stock.counts` ✅ FR/EN/AR
- `nav.stock.history` ✅ FR/EN/AR

⚠️ **Clés supplémentaires dans EN (vs FR):**
- `products.units.load_error`
- `products.units.back_to_catalog`

⚠️ **Clés supplémentaires dans AR (vs FR):**
- `stock.location_detail.conversion_hint`
- `products.pricing.title_fallback`
- `products.pricing.error_title`
- `products.pricing.load_error`
- `products.pricing.backToCatalogue`
- `products.pricing.smp_rule`
- `products.pricing.isolated_pricing`
- `products.pricing.guide_text`
- `products.pricing.step1`
- `products.pricing.step2`
- `products.pricing.step3`
- `products.pricing.smpRule`
- `products.pricing.isolatedPricing`
- `products.units.loadError`
- `products.units.backToCatalog`

**Conclusion:** Aucune clé manquante critique pour la navigation Stock. Les clés supplémentaires sont mineures et ne bloquent pas RC1.

---

## 7. Composants à Cartographier

### 7.1 Structure actuelle

```
src/app/features/
├── stock/
│   ├── pages/
│   │   ├── stock-dashboard.page.ts
│   │   ├── warehouses.page.ts
│   │   ├── locations.page.ts
│   │   ├── locations-tree.page.ts
│   │   ├── transfers.page.ts
│   │   └── counts.page.ts
│   └── components/
│       ├── stock-card.component.ts
│       ├── warehouse-card.component.ts
│       └── location-card.component.ts
├── products/
│   ├── pages/
│   │   ├── products.page.ts
│   │   ├── product-create.page.ts
│   │   └── categories.page.ts
│   └── components/
│       ├── product-card.component.ts
│       └── category-card.component.ts
└── causal/
    └── timeline.page.ts
```

### 7.2 Cartographie (à compléter)

| Composant | Utilisé | Doublon | Legacy | Action |
|-----------|---------|---------|--------|--------|
| stock-dashboard.page.ts | ✅ | ❌ | ❌ | Garder |
| warehouses.page.ts | ✅ | ❌ | ❌ | Garder |
| locations.page.ts | ✅ | ⚠️ | ❌ | Fusionner avec locations-tree |
| locations-tree.page.ts | ✅ | ⚠️ | ❌ | Fusionner avec locations |
| transfers.page.ts | ✅ | ❌ | ❌ | Garder |
| counts.page.ts | ✅ | ❌ | ❌ | Garder |
| stock-info.page.ts | ⚠️ | ❌ | ❌ | Évaluer utilité |

---

## 8. Risques

| Risque | Impact | Mitigation |
|--------|--------|------------|
| **Suppression locations** | Rupture navigation | Fusion progressive |
| **Changement navigation** | Formation utilisateur | Documentation + Migration guide |
| **Flux Stock Initial** | Backend modification | Coordination avec backend |
| **Traductions manquantes** | UI en anglais | Audit complet avant RC1 |

---

## 9. Priorité d'Exécution

### Étape 1: Audit Sidebar + Routes
- ✅ Navigation actuelle documentée
- ✅ Navigation cible définie
- ⏳ Implémenter navigation cible

### Étape 2: Audit i18n
- ⏳ Script de validation
- ⏳ Ajouter clés manquantes
- ⏳ Supprimer clés orphelines

### Étape 3: Ajouter flux Stock Initial
- ⏳ Backend: type INITIALIZATION
- ⏳ Frontend: formulaire initialisation
- ⏳ Navigation: lien depuis création produit

### Étape 4: Clarifier Product → Transfer
- ⏳ Déplacer bouton Transfer vers Stock
- ⏳ Ajouter pré-sélection produit
- ⏳ Mettre à jour navigation

### Étape 5: Nettoyage composants
- ⏳ Fusionner locations + locations-tree
- ⏳ Supprimer composants inutilisés
- ⏳ Nettoyer imports

---

## 10. Conclusion

L'architecture backend/frontend est stable, mais l'application révèle maintenant les vrais besoins métier. C'est exactement le bon moment pour faire cet audit avant RC1, car corriger maintenant coûte beaucoup moins cher qu'après packaging final.

**Recommandation:** Procéder par ordre de priorité défini dans la section 9.
