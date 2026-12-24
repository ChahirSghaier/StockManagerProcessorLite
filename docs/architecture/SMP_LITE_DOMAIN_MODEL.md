# SMP Lite — Domain Model Reference

## 1. Objectif

Ce document décrit le modèle de stock de SMP Lite, ses invariants métier et ses règles d'architecture. Il constitue la référence pour toute évolution du domaine. Toute modification des entités ou des règles listées ici doit être justifiée par un besoin métier explicite et validée avant implémentation.

---

## 2. Principes métier invariants

```
RULE-001   Le stock disponible n'est jamais stocké dans Product.
RULE-002   Toute entrée/sortie/déplacement de stock génère un StockMovement.
RULE-003   StockBalance représente l'état calculé courant par (produit, emplacement).
RULE-004   Aucune opération métier ne modifie StockBalance directement.
RULE-005   Les API exposent des DTO, jamais les entités JPA.
RULE-006   Un mouvement est horodaté et tracé (userId, origin, referenceId).
RULE-007   Toute modification de stock est idempotente (idempotencyKey).
RULE-008   StockBalance.currentQuantity ne peut jamais être négatif,
           sauf si l'option stock négatif est explicitement activée.
RULE-009   Une Location référencée par StockMovement ne peut pas être
           supprimée physiquement. Elle est désactivée (active=false).
RULE-010   Toute correction issue d'un comptage physique (inventaire)
           génère un StockMovement de type ADJUSTMENT_IN ou ADJUSTMENT_OUT.
RULE-011   Une opération d'inventaire ne modifie jamais StockBalance
           directement. La mise à jour est effectuée par le mouvement.
RULE-012   Les dashboards stock sont des projections read-only.
RULE-013   Aucune opération utilisateur ne modifie le stock depuis un dashboard.
RULE-014   Toute vente POS utilise automatiquement warehouse.defaultLocation.
RULE-015   L'utilisateur POS ne choisit pas un emplacement de sortie en version 1.x.
```

---

## 3. Entités principales

### 3.1 Product

Champs clés :
- `id: String` — identifiant unique
- `sku: String` — code produit
- `stockJson: String` — JSON contenant les informations d'unité et de conditionnement (ex: `{"l": {"unite": "l", "quantiteActuelle": 10}}`)
- `attributs: String` — JSON pour les métadonnées (unitSystem, etc.)
- `actif: boolean`

Règles :
- Le champ `stock` a été supprimé (RULE-001).
- `stockJson` contient uniquement les informations d'unité et de conditionnement (conversion, emballage).
- `stockJson` n'est pas une source de stock. Les quantités physiques sont calculées depuis StockBalance.

### 3.2 Warehouse

Champs clés :
- `id: String`
- `code: String` (unique)
- `name: String`
- `active: Boolean` (default: true)
- `defaultLocation: StockLocationJpa` (facultatif, @OneToOne)
- `locations: List<StockLocationJpa>` (enfant)

Règles :
- Un entrepôt est le conteneur racine d'emplacements.
- Un entrepôt peut avoir un emplacement par défaut utilisé par la vente (POS).

### 3.3 Location

Champs clés :
- `id: String`
- `code: String` (unique)
- `label: String`
- `type: String` — voir LocationType enum (STORE, AISLE, SHELF, RESERVE, HOME, VEHICLE, WAREHOUSE, CUSTOM)
- `active: Boolean`
- `displayOrder: Integer`
- `warehouse: WarehouseJpa` (@ManyToOne, `warehouse_id`)
- `parent: StockLocationJpa` (@ManyToOne, `parent_id`) — auto-référence hiérarchique
- `children: List<StockLocationJpa>` (inverse)

Règles :
- La hiérarchie est illimitée (parent/enfants).
- Un emplacement racine n'a pas de parent (`parent IS NULL`).
- Le type est une chaîne ; l'enum `LocationType` sert de référentiel de valeurs autorisées.

### 3.4 StockBalance

Champs clés :
- `id: Long` (auto-généré)
- `product: ProductJpa` (@ManyToOne, `product_id`)
- `location: StockLocationJpa` (@ManyToOne, `location_id`)
- `currentQuantity: Double` (default: 0.0)
- `reservedQuantity: Double` (default: 0.0)
- `lastMovementTimestamp: LocalDateTime`

Contrainte : UNIQUE `(product_id, location_id)`

Règles :
- StockBalance est une **projection** (état courant), pas une source de vérité.
- Recalculable à partir de StockMovement (RULE-003).
- Ne doit jamais être modifié directement par une opération métier (RULE-004).

### 3.5 StockMovement

Champs clés :
- `id: String`
- `product: ProductJpa` (@ManyToOne, `product_id`)
- `type: String` (ex: SALE, PURCHASE, TRANSFER_OUT, TRANSFER_IN, ADJUSTMENT, etc.)
- `fromLocation: StockLocationJpa` (optionnel — null si entrée)
- `toLocation: StockLocationJpa` (optionnel — null si sortie)
- `quantite: Double`
- `unite: String`
- `timestamp: LocalDateTime`
- `userId: String`
- `origin: String` / `originType: String` / `originId: String`
- `transferId: String` (UUID) — relie les mouvements d'un même transfert (TRANSFER_OUT + TRANSFER_IN)
- `referenceId: String` / `referenceNumber: String`
- `idempotencyKey: String` (unique, pour idempotence)

Règles :
- **Source de vérité unique** du stock (RULE-002).
- Un transfert génère deux mouvements : TRANSFER_OUT depuis l'origine, TRANSFER_IN vers la destination.
- Un ajustement génère un mouvement ADJUSTMENT.

---

## 4. Relations entre entités

```
Warehouse 1 ─── * StockLocation
StockLocation 1 ─── * StockLocation (parent → children)
StockLocation 1 ─── * StockBalance
Product      1 ─── * StockBalance
StockLocation 1 ─── * StockMovement (fromLocation)
StockLocation 1 ─── * StockMovement (toLocation)
Product      1 ─── * StockMovement
```

Lecture :
- Un entrepôt contient N emplacements.
- Un emplacement peut avoir N enfants (hiérarchie).
- Un produit a un solde par emplacement.
- Un emplacement reçoit/envoie des mouvements.
- Un mouvement porte un produit.

---

## 5. Flux métier de stock

### Vente (POS)

```
1. Panier validé → décrementStockBatch()
2. Pour chaque ligne :
   a. Lecture de stockJson (Product) pour vérifier la disponibilité par unité
   b. Création d'un StockMovement (type=SALE, fromLocation=warehouse.defaultLocation)
   c. Mise à jour de StockBalance (product_id, location_id) — currentQuantity -= quantite
```

### Transfert interne

```
Transfer #TR-001 (transferId = uuid)
┌─────────────────────────────────────────────┐
│ Produit X, Quantité 10, A → B               │
├─────────────────────────────────────────────┤
│ Movement #1: TRANSFER_OUT  from=A  to=B     │
│ Movement #2: TRANSFER_IN   from=A  to=B     │
└─────────────────────────────────────────────┘

1. Requête : FROM locationA, TO locationB, product, quantity
2. Validation : stock suffisant dans locationA
3. Génération d'un transferId (UUID) commun
4. Création de deux mouvements (même transferId) :
   a. StockMovement (type=TRANSFER_OUT, fromLocation=A, toLocation=B, transferId)
   b. StockMovement (type=TRANSFER_IN, fromLocation=A, toLocation=B, transferId)
5. Mise à jour des Soldes :
   a. StockBalance(A).currentQuantity -= quantity
   b. StockBalance(B).currentQuantity += quantity
```

### Inventaire

```
1. Pour chaque (product, location) :
   a. Stock théorique = StockBalance.currentQuantity
   b. Stock compté = saisie utilisateur
   c. Écart = compté - théorique
2. Si écart ≠ 0 :
   a. Création StockMovement (type=ADJUSTMENT, location, quantite=écart)
   b. Mise à jour StockBalance
```

### Ajustement

```
1. Requête : product, location, quantity, operation (IN | OUT)
2. Création StockMovement (type=ADJUSTMENT)
3. Mise à jour StockBalance
```

---

## 6. Règles d'architecture

```
ARC-001   Les contrôleurs REST ne contiennent aucune logique métier.
          Leur rôle : valider la requête et déléguer au service applicatif.

ARC-002   Les services applicatifs (ex: TransferService, InventoryService)
          encapsulent les règles métier.

ARC-003   Les repositories sont la seule couche d'accès aux données.
          Aucun service ne manipule directement EntityManager ou JDBC.

ARC-004   Les DTO d'API sont totalement découplés des entités JPA.
          Aucun DTO n'est utilisé comme entité, et vice-versa.

ARC-005   Les composants Angular n'appellent que des API REST.
          Aucune logique métier dans le frontend.

ARC-006   Les IDs exposés par l'API sont des UUIDs (String).
          Les IDs purement techniques internes (StockBalance.id)
          peuvent rester des Long auto-générés. Un ID exposé par
          l'API ne doit jamais être un Long.

ARC-007   Toute variation de stock traverse StockMovementService.
          Aucun code ne crée/modifie StockBalance sans passer par ce service.
```

---

## 7. Backward compatibility

Le modèle actuel (RC1.4) rompt avec RC1 sur les points suivants :

| RC1 | RC1.4 |
|---|---|
| `ProductJpa.stock` (Double) | Supprimé — stock porté par `stockJson` + `StockBalance` |
| Stockage plat | Hiérarchie d'emplacements (parent/enfants) |
| `LocationType` limité (DEPOT, SAV, TRANSIT) | `LocationType` étendu (STORE, AISLE, SHELF, RESERVE, HOME, VEHICLE, WAREHOUSE, CUSTOM) |
| `StockLocationJpa.location` (String) | Supprimé — remplacé par `StockLocationJpa.parent` (FK) |
| Mouvements sans `fromLocation`/`toLocation` | Mouvements liés aux emplacements |

Aucune migration automatique n'est fournie entre RC1 et RC1.4. Le schéma SQLite n'est pas rétrocompatible.

---

## 8. Décisions gelées (SMP Lite 1.x)

Les décisions suivantes sont considérées comme définitives pour toute la version 1.x. Toute remise en cause nécessite une validation explicite.

| # | Décision | Justification |
|---|---|---|
| D-001 | Le stock total n'est plus stocké dans Product | Évite la duplication avec StockBalance + stockJson |
| D-002 | StockMovement est la seule source de vérité | Garantit la traçabilité et la reproductibilité de l'état |
| D-003 | StockBalance est une projection, pas une source | Permet le recalcul en cas de corruption |
| D-004 | Hiérarchie d'emplacements illimitée | Correspond à la réalité physique des magasins (rayon → étagère → case) |
| D-005 | Les IDs sont des UUIDs (sauf StockBalance.id) | Découplage, sécurité, merge offline-friendly |
| D-006 | Les informations d'unité et de conditionnement sont dans Product.stockJson. StockBalance contient uniquement des quantités scalaires. | StockBalance n'a pas d'unité — l'unité est une propriété du Produit et des Mouvements |
| D-007 | La vente utilise `warehouse.defaultLocation` comme emplacement de sortie | Zéro friction vendeur dans le flux caisse |
| D-008 | La sélection manuelle d'emplacement dans la caisse (POS) n'est pas disponible en version 1.x | Évite la complexité dans le flux de vente ; sera étudiée en version ultérieure |

---

*Document créé le 2026-07-11 — valide pour SMP Lite 1.x.*
