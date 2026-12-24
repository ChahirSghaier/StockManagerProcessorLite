# Phase 3.9 — Functional Consistency Audit

**Date:** 13 July 2026  
**Version cible:** SMP Lite 1.0.0 RC1  
**Objectif:** Identifier les ecarts entre le modele metier attendu et l'implementation actuelle, sans modifier le code.

---

## A. Warehouse / Location Hierarchy

### Modele actuel

```
Warehouse (Entrepot)
  └── Zone
        └── Shelf (Rayon)
              └── Bin (Bac)
```

4 niveaux de profondeur. Implementation via `StockLocationJpa` avec `parent_id` recursive. LocationType enum: `WAREHOUSE | ZONE | SHELF | BIN`.

### Modele attendu (SMP Lite)

```
Warehouse (Entrepot)
  └── Location unique par defaut "MAGASIN PRINCIPAL"
```

1 seul niveau obligatoire. Le reste est optionnel et relève de SMP Pro.

### Ecarts constates

| Point | Implementation | Attendu | Impact |
|-------|---------------|---------|--------|
| Profondeur | 4 niveaux obligatoires | 1 niveau obligatoire | UX complexifiee pour petit commerce |
| `LocationTreePage` | Bouton "Create Location" non fonctionnel | Creation fonctionnelle | Blocant si location manquante |
| `WarehouseListPage` | Warehouse visible mais pas dans Transfer | Warehouse selectionnable | Transition vers location automatique |
| `StockLocationAdminService` | Cree WAREHOUSE + ZONE + SHELF + BIN par defaut | Cree uniquement "MAGASIN PRINCIPAL" | Sur-generation d'emplacements inutiles |

### Questions metier

1. Le mode "simple" (1 niveau) peut-il coexister avec le mode "avance" (4 niveaux) dans la meme table ?
2. Si un utilisateur cree 2 Warehouses, faut-il 2 locations par defaut ?
3. La hierarchie est-elle visible dans les ecrans de vente/transfert ?

---

## B. Stock Workflow

### B.1 Initialisation Stock

| Point | Implementation | Attendu | Impact |
|-------|---------------|---------|--------|
| Navigation | Bouton "Initialiser" sur Produit → `/app/causal/timeline/p/:productId` → redirect vers `/app/stock/movements/:productId?operation=INITIALIZATION` | Modal ou page directement pre-remplie avec le produit | UX trop longue (3 etapes) |
| Contexte produit | `productId` transmis dans l'URL | `productId` + `sku` + `label` transmis | L'utilisateur doit re-saisir/rechercher le produit |
| Unite | `quantity` en unite d'achat | `quantity` convertie en unite de stock | StockBalance recoit une quantite dans la mauvaise unite |
| `StockMovementService.initializeStock()` | Appelle backend avec `quantity` et `unitCode` | Doit normaliser via `UnitNormalizer` | Risque de desynchronisation stock |

### B.2 Transfert Stock

| Point | Implementation | Attendu | Impact |
|-------|---------------|---------|--------|
| `TransferPage` | `fromLocationId` / `toLocationId` requis | Doit proposer les Warehouses disponibles | Warehouse creee non visible |
| Produit pre-rempli | `?productId=` non implemente | Produit pre-charge depuis `ProductPage` | L'utilisateur doit re-saisir le produit |
| Unite | Transfert en unite libre | Transfert en unite de base du produit | Risque de quantite incoherente |

### B.3 Inventaire

| Point | Implementation | Attendu | Impact |
|-------|---------------|---------|--------|
| Workflow | Comptage physique puis ajustement | Flux simple : saisir quantite reelle → ecart calcule automatiquement | Processus trop lourd pour un petit commerce |

### B.4 Vente → Stock

| Point | Implementation | Attendu | Impact |
|-------|---------------|---------|--------|
| Deduction stock | Effectuee via `InvoiceService` apres validation | Decoupage `OUT` dans `stock_movements` | OK (deja operationnel) |
| Unite vente vs stock | Pas de verification | Vente en `unite_vente` → stock deduit en `unite_base` | Risque si conversion manquante |

---

## C. Product Intelligence

### Probleme principal

Le contexte produit ne voyage pas entre `ProductPage` et les pages de workflow stock.

### Etat actuel

```
ProductPage (bouton "Initialiser" ou "Transferer")
  ↓
Navigation vers URL avec ?productId=
  ↓
Page destination appelle le store/productService
  ↓
L'utilisateur doit rechercher/selectionner le produit
```

### Etat attendu

```
ProductPage
  ↓
Navigation vers URL avec ?productId=&sku=&label=
  ↓
Page destination pre-remplie
  ↓
Action immediate (initialiser/transferer)
```

### Ecarts

| Point | Implementation | Attendu | Impact |
|-------|---------------|---------|--------|
| `ProductDetailPage` | Bouton pointe vers `/app/stock/movements/:productId` | Doit passer aussi `sku` et `label` en query params | Re-saisie obligatoire |
| `TransferPage` | Pas de `?productId=` dans la route | Doit accepter et charger le produit | Transfert depuis ProductPage en 2 clics impossible |

---

## D. Navigation

### ADMIN_NAG actuelle

```
Dashboard → Catalogue → Stock (Vue stock / Entrepots / Emplacements / Transferts / Inventaire / Mouvements) → Ventes/Factures → Clients → Administration (Utilisateurs / Licence / Paramètres)
```

### Probleme

6 entrees dans la section Stock, dont certaines sont techniques (Entrepots, Emplacements) et d'autres rarement utilisees (Mouvements).

### Simplification proposee

```
Dashboard
Catalogue / Produits
Stock
  ├ Stock actuel (etat des lieux)
  ├ Entrees / Sorties (mouvements quotidiens)
  ├ Inventaire (comptage annuel)
  └ Parametres stockage (entrepots, emplacements — dans Administration)
Ventes
Clients
Administration
  ├ Utilisateurs
  ├ Licence
  ├ Parametres
  ├ Stockage (anciens Entrepots + Emplacements)
  └ Causal Debug (technique)
```

### AGENT_NAG actuelle

```
Dashboard → Catalogue → Stock (Vue stock / Emplacements) → Ventes/Factures
```

### Simplification proposee

```
Dashboard
Catalogue
Stock (vue simplifiee — etat + entrees/sorties)
Ventes
```

---

## E. Decisions gelees pour V1.0

Apres analyse, les decisions suivantes sont proposees pour le feature freeze RC1 :

### E.1 Location Model

| Decision | Valeur |
|----------|--------|
| **Mode retenu** | Simple (1 niveau) |
| **Niveaux obligatoires** | Warehouse + 1 location "Magasin" par defaut |
| **Niveaux optionnels** | Zone, Shelf, Bin (caches en UI, desactives en backend) |
| **`LocationTreePage`** | Masquee de la navigation ADMIN (reliquat technique) |
| **Generation auto** | `StockLocationAdminService` cree 1 location "Magasin Principal" par Warehouse, pas plus |

### E.2 Stock Workflow

| Decision | Valeur |
|----------|--------|
| **Unite de reference** | `product.unite_base` = unite de stock unique et obligatoire |
| **Initialisation** | Page pre-remplie avec `productId` + `label` |
| **Transfert** | `?productId=` implemente pour pre-remplir les lignes |
| **Location par defaut** | Warehouse sans location explicite → utilise "Magasin Principal" |

### E.3 Navigation

| Decision | Valeur |
|----------|--------|
| **Section Stock ADMIN** | 4 entrees max (Stock actuel, Entrees/Sorties, Inventaire, Parametres stockage) |
| **Warehouse/Location** | Deplace dans Administration > Stockage |
| **AGENT** | 1 entree Stock (vue simplifiee) |

### E.4 Ce qui reste en l'etat pour V1.0

| Point | Raison |
|-------|--------|
| `ProductMovementPage` | Fonctionnelle mais UX perfectible → backlog V1.1 |
| `UnitNormalizer` | Conversion existante, a verifier en validation |
| `Causal Timeline` | Bridge technique, ne bloque pas le metier |
| `app/admin/config` | Route inexistante, ne pas creer |
| `Offline` | Operationnel, ne pas toucher |

---

## F. Recommendations pour la validation RC1

1. **SCOPE REDUIT** : Ne tester que le flux metier principal (Installation → Produits → Stock initial → Vente → Facture → Dashboard)
2. **LOCATION** : Creer 1 Warehouse + 1 Magasin uniquement ; ignorer les autres niveaux
3. **STOCK** : Produit avec `unite_base` unique ; pas de conversion complexe
4. **NAVIGATION** : Utiliser la sidebar ADMIN_NAV restructuree (Phase 3.7)
5. **BUGS CONNUS** : `LocationTreePage` "Create Location" non fonctionnel — ne pas testrer ; contourner par `WarehouseFormPage`
6. **NON TESTE** : Causal debug, Offline replay, Location tree, Mouvements avances (reserve V1.1)

---

*Analyse complete — 13 Juillet 2026*
