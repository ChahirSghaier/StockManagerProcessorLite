# Navigation & Action Matrix — SMP Lite 1.0 RC1

> Document produit le : 2026-07-13
> Phase 3.14 — Complément à la spécification UX
> Recense tous les points d'entrée et vérifie que chaque action mène au même workflow avec le contexte produit conservé.

---

## Principe

Un commerçant peut arriver sur une action stock depuis plusieurs points d'entrée. Quel que soit le point d'entrée, le workflow doit être **le même** et le **contexte produit conservé**.

---

## Points d'entrée généraux

| Point d'entrée | Visibilité | Contexte produit |
|---------------|-----------|-----------------|
| Sidebar → Stock → Vue du stock | ADMIN + AGENT | Aucun (vue globale) |
| Sidebar → Stock → Entrée | ADMIN uniquement | Aucun (sélection produit) |
| Sidebar → Stock → Transfert | ADMIN + AGENT | Aucun (sélection produit) |
| Sidebar → Stock → Inventaire | ADMIN uniquement | Aucun (sélection emplacement) |
| Fiche produit → [Initialiser] | ADMIN (stock=0) | Produit connu |
| Fiche produit → [Entrée] | ADMIN (stock>0) | Produit connu |
| Fiche produit → [Sortie] | ADMIN + AGENT (stock>0) | Produit connu |
| Fiche produit → [Transfert] | ADMIN + AGENT (stock>0) | Produit connu |
| Fiche produit → [Inventaire] | ADMIN | Aucun → redirection inventaire |
| Fiche produit → [Historique] | ADMIN + AGENT | Produit connu |
| Dashboard → produit → action | ADMIN + AGENT | Produit connu |

---

## Matrice Action → Workflow

| Action | Point d'entrée | Page cible | Contexte transmis | Écran atteint |
|--------|---------------|-----------|-------------------|---------------|
| **Initialiser** | Fiche produit → [Initialiser] | `/app/stock/init?productId=X` | productId, productName, sku, baseUnit, defaultLocation | Maquette 2 (titre: Initialisation) |
| **Entrée** | Sidebar → Entrée | `/app/stock/entry` | Aucun (sélection produit sur place) | Maquette 2 (titre: Entrée) |
| **Entrée** | Fiche produit → [Entrée] | `/app/stock/entry?productId=X` | productId, productName, sku, baseUnit, currentStock | Maquette 2 (titre: Entrée) |
| **Sortie** | Fiche produit → [Sortie] | `/app/stock/exit?productId=X` | productId, productName, sku, baseUnit, currentStock, locations | Maquette 3 |
| **Transfert** | Sidebar → Transfert | `/app/stock/transfers` | Aucun (sélection produit sur place) | Maquette 4 (multi-produits) |
| **Transfert** | Fiche produit → [Transfert] | `/app/stock/transfers?productId=X` | productId, productName, sku, baseUnit, currentStock, locations | Maquette 4 (produit préchargé) |
| **Inventaire** | Sidebar → Inventaire | `/app/stock/count?locationId=X` | locationId (ou défaut) | Maquette 5 |
| **Inventaire** | Fiche produit → [Inventaire] | `/app/stock/count?locationId=X&productId=Y` | locationId, productId (pré-filtre) | Maquette 5 |
| **Historique** | Fiche produit → [Historique] | `/app/stock/movements/:productId` | productId, productName, sku | Maquette 6 |
| **Vue du stock** | Sidebar → Vue du stock | `/app/stock/dashboard` | Aucun (vue globale) | Dashboard simplifié |

---

## Détail des contextes à transmettre

### Contexte produit complet

Quand le produit est connu, transmettre ces données à l'écran cible :

| Champ | Source | Utilisation |
|-------|--------|-------------|
| `productId` | Route param | Identification backend |
| `productName` | API → `designation` | Affichage titre |
| `sku` | API → `sku` / `reference` | Affichage SKU |
| `baseUnit` | API → `unitHierarchy.baseUnit` | Préchargement unité |
| `currentStock` | API → `stockTotal` | Résumé "Stock actuel" |
| `stockByLocation` | API → `stockByUnit` → distribution | Résumé par emplacement |
| `defaultLocation` | Backend → premier emplacement actif | Préremplissage select |

### Transmission technique

Deux cas :

1. **Navigation avec route param** : `router.navigate(['/app/stock/entry', { productId: id, productName: name, ... }])`
2. **API call** : l'écran reçoit l'ID et charge le reste depuis l'API

**Recommandation V1.0** : transmettre uniquement `productId` en paramètre de route, charger le reste depuis l'API. C'est plus fiable (pas de désync), et le temps de chargement est négligeable.

---

## Vérification : contexte conservé à chaque étape

### Parcours 1 : Fiche produit → Initialisation

```
Fiche produit (Huile d'olive 1L, stock=0)
  → clic [Initialiser]
  → /app/stock/init/HUI001
  → API /produits/HUI001
  → Écran : Huile d'olive 1L, SKU: HUI001, Stock: 0, Unité: Litre
  → Saisie + validation
  → Toast + retour fiche produit
  → Fiche produit : stock = 25 L
```

✅ Contexte conservé à chaque étape.

### Parcours 2 : Sidebar → Entrée

```
Sidebar → Stock → Entrée
  → /app/stock/entry
  → API /produits (recherche)
  → Sélection : Huile d'olive 1L
  → Écran : Huile d'olive 1L, SKU: HUI001, Stock: 45 L, Unité: Litre
  → Saisie + validation
  → Toast + retour Vue du stock
```

✅ Contexte conservé. Pas de contexte antérieur à perdre.

### Parcours 3 : Fiche produit → Transfert

```
Fiche produit (Huile d'olive 1L, stock=69L)
  → clic [Transférer]
  → /app/stock/transfers/HUI001
  → API /produits/HUI001
  → Écran : Huile d'olive 1L, Stock dispo: 45L (Magasin Principal)
  → Source: Magasin Principal, Destination: Réserve
  → Quantité: 10
  → Résumé : 45→35, 10→20
  → [Transférer]
  → Toast + retour fiche produit
  → Fiche produit : stock = 69L (45→35 + 10→20 = 59)
```

✅ Contexte conservé.

---

## Routes cibles (proposition)

| Écran | Route | Paramètres |
|-------|-------|------------|
| Vue du stock | `/app/stock` | — |
| Initialisation | `/app/stock/init/:productId` | `productId` (path) |
| Entrée | `/app/stock/entry` | — |
| Entrée (avec produit) | `/app/stock/entry?productId=X` | `productId` (query) |
| Sortie | `/app/stock/exit?productId=X` | `productId` (query) |
| Transfert | `/app/stock/transfers` | — |
| Transfert (avec produit) | `/app/stock/transfers?productId=X` | `productId` (query) |
| Inventaire | `/app/stock/count` | — |
| Inventaire (avec produit) | `/app/stock/count?productId=X` | `productId` (query) |
| Historique produit | `/app/stock/movements/:productId` | `productId` (path) |

Notes :
- Pas de route `/app/stock/movements/:productId?operation=INITIALIZATION` (écran intermédiaire supprimé)
- Pas de route `/app/causal/timeline/p/:productId` (remplacé par `/app/stock/movements/:productId`)
- Le dashboard est l'entrée par défaut de `/app/stock`

---

## Correspondance sidebar → routes

| Menu sidebar | Route cible | Rôles |
|-------------|------------|-------|
| Stock → Vue du stock | `/app/stock` | ADMIN + AGENT |
| Stock → Entrée | `/app/stock/entry` | ADMIN |
| Stock → Transfert | `/app/stock/transfers` | ADMIN + AGENT |
| Stock → Inventaire | `/app/stock/count` | ADMIN |

---

## Écrans supprimés / remplacés

| Route actuelle | Devenir |
|---------------|---------|
| `/app/stock/movements/:productId` (avec operation) | Remplacé par init/entry/exit directs |
| `/app/causal/timeline` | Renommé / accessible via historique produit |
| `/app/causal/timeline/p/:productId` | Redirigé vers `/app/stock/movements/:productId` |
| `/app/stock/locations-tree` | Route technique conservée, sidebar retirée |
| `/app/stock/warehouses` | Accessible depuis Administration → Stockage |
