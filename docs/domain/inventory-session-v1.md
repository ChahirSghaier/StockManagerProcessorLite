# Inventory Session Domain Specification v1.1

**Status:** FINAL  
**Date:** 2026-07-17  
**Author:** Domain Architecture  
**Depends on:** Warehouse & Inventory v2.0 (ADR-007)

---

## 1. Objectif

Permettre aux commerces de réaliser des inventaires physiques sans interrompre l'activité : comptage par zone, écart constaté, validation, ajustement.

---

## 2. Agrégats

### 2.1 InventorySession

```
InventorySession
├── id: String (UUID)
├── sessionNumber: String (auto-généré, ex: INV-20260717-001)
├── status: SessionStatus
├── scope: InventoryScope (FULL | LOCATION)
├── scopeLocationCode: String (nullable, FK → StockLocation si scope=LOCATION)
├── createdBy: String (userId)
├── startedAt: LocalDateTime
├── completedAt: LocalDateTime (nullable)
├── approvedAt: LocalDateTime (nullable)
├── cancelledAt: LocalDateTime (nullable)
├── cancelReason: String (nullable)
├── totalExpected: BigDecimal
├── totalCounted: BigDecimal
├── totalDifference: BigDecimal
├── notes: String
│
├── lines: List<InventorySessionLine>
│
├── version: Integer (optimistic lock)
├── createdDate: LocalDateTime
└── lastModifiedDate: LocalDateTime
```

### 2.2 InventorySessionLine

```
InventorySessionLine
├── id: String (UUID)
├── productId: String (FK → Product)
├── locationCode: String (FK → StockLocation)
├── unit: String (commercial unit)
├── expectedQuantity: BigDecimal (snapshot au moment DRAFT)
├── countedQuantity: BigDecimal (nullable, saisi pendant comptage)
├── difference: BigDecimal (calculated = counted - expected)
├── reason: String (optionnel : casse, vol, erreur saisie, etc.)
│
├── sessionId: String (FK → InventorySession)
├── countedAt: LocalDateTime (nullable)
└── countedBy: String (userId, nullable)
```

### 2.3 InventoryScope

```java
public enum InventoryScope {
    FULL,       // Tous les emplacements de l'entrepôt
    LOCATION    // Un emplacement spécifique (scopeLocationCode)
}
```

---

## 3. États

```
DRAFT ──→ OPEN ──→ COUNTING ──→ REVIEW ──→ APPROVED
  │         │         │
  └─────────┴─────────┴──→ CANCELLED
                                  │
                                  └─ cancelReason obligatoire si OPEN ou COUNTING
```

### 3.1 DRAFT

- Créée avec les quantités attendues (snapshot StockBalance via SystemWarehouseResolver)
- Modifiable : on peut ajouter/supprimer des lignes
- Aucun comptage encore saisi
- Annulable sans raison

### 3.2 OPEN

- La session est ouverte pour comptage
- Les lignes sont figées (plus d'ajout/suppression)
- Annulable avec cancelReason

### 3.3 COUNTING

- Au moins une ligne a été comptée
- Les comptages sont saisis ligne par ligne
- On peut revenir sur une ligne déjà comptée
- Annulable avec cancelReason

### 3.4 REVIEW

- Toutes les lignes sont comptées
- Lecture seule : validation des écarts
- Plus d'annulation possible (uniquement rejet par approbation)

### 3.5 APPROVED

- Écarts validés et appliqués à StockBalance via `StockMovement(ADJUSTMENT)`
- État terminal (immuable)

### 3.6 CANCELLED

- Session annulée
- État terminal (immuable)
- cancelReason obligatoire si la session était OPEN ou COUNTING

---

## 4. Invariants

| ID | Règle | Détail |
|---|---|---|
| IS-R1 | Une seule session OPEN/COUNTING/REVIEW par warehouse | Pas de chevauchement d'inventaires physiques |
| IS-R2 | Lignes figées après OPEN | Plus d'ajout/suppression de lignes une fois le comptage commencé |
| IS-R3 | expectedQuantity = snapshot au moment DRAFT | Lu depuis StockBalance au moment de la création, n'évolue plus |
| IS-R4 | countedQuantity nullable | Une ligne non comptée = pas encore saisie |
| IS-R5 | difference = countedQuantity - expectedQuantity | Calculé automatiquement, jamais saisi |
| IS-R6 | Aucun ajustement avant APPROVED | StockBalance n'est pas modifiée pendant le comptage |
| IS-R7 | Session APPROVED → lines en lecture seule | Plus aucune modification possible |
| IS-R8 | Session vide = refus à l'approbation | Impossible d'approuver 0 ligne |
| IS-R9 | difference ≠ 0 → StockMovement(ADJUSTMENT) à l'approbation | Chaque écart génère un mouvement |
| IS-R10 | SessionNumber auto-généré sécurisé | Format INV-YYYYMMDD-NNN via InventorySequence (pas count+1) |
| IS-R11 | Mouvements durant session autorisés | L'écart est calculé par rapport au snapshot initial, pas au stock courant |
| IS-R12 | cancelReason obligatoire si cancel depuis OPEN ou COUNTING | Justification requise pour les annulations après début de comptage |

---

## 5. Comportement du snapshot

```
10h00 : Création session → expectedQuantity = 100 (snapshot)
10h05 : Vente de 10 unités → StockBalance = 90
10h10 : Comptage → countedQuantity = 95
        difference = 95 - 100 = -5 (écart, pas 95 - 90 = +5)
```

Les mouvements durant une session sont autorisés (le magasin reste ouvert).
L'écart est toujours calculé par rapport au snapshot initial, ce qui évite la confusion
entre écoulés commerciaux et erreurs de stock.

À l'approbation, l'ajustement appliqué à StockBalance est :
```
StockBalance = StockBalance_actuel + difference
```
Soit : 90 + (-5) = 85 (le stock réel après ajustement).

---

## 6. Scope de l'inventaire

### FULL

```
POST /api/inventory/sessions
{
    "scope": "FULL",
    "notes": "Inventaire mensuel"
}
```

→ Le backend résout l'entrepôt via `SystemWarehouseResolver`
→ Lit toutes les lignes de StockBalance
→ Génère une session complète

### LOCATION

```
POST /api/inventory/sessions
{
    "scope": "LOCATION",
    "scopeLocationCode": "BOISSONS",
    "notes": "Inventaire rayon boissons"
}
```

→ Scope limité à un emplacement et ses sous-emplacements
→ Prépare le cycle counting et les inventaires tournants

Note : le payload ne contient jamais `warehouseCode`. Le backend utilise
`SystemWarehouseResolver.getCurrentWarehouse()` (mono-company, ADR-007 D1).

---

## 7. Générateur de sessionNumber

Utiliser un compteur transactionnel (pas count+1 en mémoire) :

```sql
create table inventory_sequence (
    date_prefix varchar(10) not null,
    last_seq    integer not null default 0,
    primary key (date_prefix)
);
```

```
INV-20260717-001 → date_prefix=20260717, last_seq=1
INV-20260717-002 → date_prefix=20260717, last_seq=2
```

Implémentation :

```java
@Transactional
public String nextSessionNumber() {
    String prefix = LocalDate.now().format(DateTimeFormatter.BASIC_ISO_DATE);
    InventorySequence seq = repository
        .findById(prefix)
        .orElse(new InventorySequence(prefix, 0));
    seq.setLastSeq(seq.getLastSeq() + 1);
    repository.save(seq);
    return "INV-" + prefix + "-" + String.format("%03d", seq.getLastSeq());
}
```

---

## 8. Flux nominal

```
1. Créer Draft
   → Résoudre entrepôt via SystemWarehouseResolver
   → Lire StockBalance (scope FULL ou LOCATION)
   → Générer une ligne par (productId, locationCode, unit)
   → Statut = DRAFT

2. Ouvrir la session
   → Vérifier IS-R1
   → Statut = OPEN

3. Compter
   → Saisir countedQuantity pour une ligne
   → Calculer difference
   → Statut → COUNTING
   → Possibilité de modifier une ligne déjà comptée

4. Soumettre pour révision
   → Vérifier que toutes les lignes sont comptées
   → Statut = REVIEW

5. Approuver
   → Vérifier IS-R8
   → Vérifier IS-R9
   → Pour chaque ligne avec difference ≠ 0 :
        Créer StockMovement(ADJUSTMENT)
   → Appliquer les mouvements à StockBalance
   → Statut = APPROVED
```

---

## 9. Écarts et ajustements

Chaque ligne écartée génère un `StockMovement` :

```
MovementType: ADJUSTMENT
│
├── difference > 0 → IN (inventaire > stock attendu)
└── difference < 0 → OUT (inventaire < stock attendu)
```

Le mouvement est lié à la session pour traçabilité :

```
StockMovement.origin = "INVENTORY_SESSION"
StockMovement.originId = sessionId
```

---

## 10. Permissions

| Action | ADMIN | AGENT |
|---|---|---|
| Créer session | ✅ | ❌ |
| Ouvrir session | ✅ | ❌ |
| Compter | ✅ | ✅ |
| Modifier comptage | ✅ | ✅ |
| Soumettre review | ✅ | ❌ |
| Approuver | ✅ | ❌ |
| Annuler | ✅ | ❌ |
| Consulter historique | ✅ | ✅ |

---

## 11. Événements

| Événement | Déclencheur | Payload |
|---|---|---|
| `InventorySessionCreated` | Création Draft | sessionId, scope, scopeLocationCode, lineCount |
| `InventorySessionOpened` | Ouverture | sessionId, openedAt |
| `InventoryCountRecorded` | Saisie comptage | sessionId, lineId, countedQuantity, difference |
| `InventorySessionSubmitted` | Soumission review | sessionId, totalDifference |
| `InventorySessionApproved` | Approbation | sessionId, adjustmentCount |
| `InventorySessionCancelled` | Annulation | sessionId, cancelReason |
| `InventoryAdjustmentApplied` | Ajustement appliqué | sessionId, movementId, productId, delta |

---

## 12. API Contract

### 12.1 Endpoints

```
POST   /api/inventory/sessions                    → create draft session
GET    /api/inventory/sessions                     → list sessions (paginated)
GET    /api/inventory/sessions/{id}                → get session detail
POST   /api/inventory/sessions/{id}/start          → open session (DRAFT → OPEN)
POST   /api/inventory/sessions/{id}/count          → record count for a line
POST   /api/inventory/sessions/{id}/submit         → submit for review (COUNTING → REVIEW)
POST   /api/inventory/sessions/{id}/approve        → approve & apply adjustments
POST   /api/inventory/sessions/{id}/cancel         → cancel session
DELETE /api/inventory/sessions/{id}                → delete draft only
```

### 12.2 Request / Response

**POST /api/inventory/sessions**

```json
{
    "scope": "FULL",
    "notes": "Inventaire hebdomadaire"
}
```

ou

```json
{
    "scope": "LOCATION",
    "scopeLocationCode": "BOISSONS",
    "notes": "Inventaire rayon boissons"
}
```

Note : `warehouseCode` absent du payload. Résolu par `SystemWarehouseResolver`.

---

**POST /api/inventory/sessions/{id}/count**

```json
{
    "lineId": "line-001",
    "countedQuantity": 150,
    "reason": "casse"
}
```

Response: `200`

```json
{
    "id": "line-001",
    "expectedQuantity": 200,
    "countedQuantity": 150,
    "difference": -50
}
```

---

**POST /api/inventory/sessions/{id}/cancel**

```json
{
    "cancelReason": "Erreur de sélection du rayon"
}
```

---

**GET /api/inventory/sessions/{id}**

Response: `200`

```json
{
    "id": "session-001",
    "sessionNumber": "INV-20260717-001",
    "status": "COUNTING",
    "scope": "LOCATION",
    "scopeLocationCode": "BOISSONS",
    "createdBy": "user-001",
    "startedAt": "2026-07-17T08:00:00",
    "totalExpected": 10000,
    "totalCounted": 9850,
    "totalDifference": -150,
    "notes": "Inventaire rayon boissons",
    "cancelReason": null,
    "lines": [
        {
            "id": "line-001",
            "productId": "p-001",
            "productName": "Produit A",
            "locationCode": "BOISSONS-01",
            "unit": "piece",
            "expectedQuantity": 200,
            "countedQuantity": 150,
            "difference": -50,
            "reason": "casse",
            "countedAt": "2026-07-17T10:30:00",
            "countedBy": "user-002"
        }
    ]
}
```

---

## 13. Tables SQL

```sql
create table inventory_sequence (
    date_prefix varchar(10) not null primary key,
    last_seq    integer not null default 0
);

create table inventory_sessions (
    id                  varchar(255) primary key,
    session_number      varchar(50) not null unique,
    status              varchar(20) not null default 'DRAFT',
    scope               varchar(20) not null default 'FULL',
    scope_location_code varchar(255),
    created_by          varchar(255) not null,
    started_at          timestamp,
    completed_at        timestamp,
    approved_at         timestamp,
    cancelled_at        timestamp,
    cancel_reason       varchar(255),
    total_expected      decimal(19,2) default 0,
    total_counted       decimal(19,2) default 0,
    total_difference    decimal(19,2) default 0,
    notes               text,
    version             integer default 0,
    created_at          timestamp not null,
    updated_at          timestamp not null,
    foreign key (scope_location_code) references stock_locations(code)
);

create table inventory_session_lines (
    id                  varchar(255) primary key,
    session_id          varchar(255) not null,
    product_id          varchar(255) not null,
    location_code       varchar(255) not null,
    unit                varchar(50) not null default 'piece',
    expected_quantity   decimal(19,2) not null,
    counted_quantity    decimal(19,2),
    difference          decimal(19,2) default 0,
    reason              varchar(255),
    counted_at          timestamp,
    counted_by          varchar(255),
    foreign key (session_id) references inventory_sessions(id),
    foreign key (product_id) references products(id),
    foreign key (location_code) references stock_locations(code)
);

create unique index idx_session_lines_product_location
    on inventory_session_lines(session_id, product_id, location_code);
```

---

## 14. Frontend

### 14.1 Pages

| Page | Route | Statut |
|---|---|---|
| Inventory Session List | `/inventory/sessions` | Nouvelle |
| Create Session | `/inventory/sessions/new` | Nouvelle |
| Session Detail | `/inventory/sessions/:id` | Nouvelle |
| Counting Screen (mobile) | `/inventory/sessions/:id/count` | Nouvelle |
| Review Screen | `/inventory/sessions/:id/review` | Nouvelle |

La page de comptage doit être conçue pour une utilisation en magasin :

```
┌─────────────────────────────────────┐
│  Inventaire : Rayon Boissons         │
│  Ligne 5 / 42                        │
├─────────────────────────────────────┤
│                                     │
│  Coca Cola 33cl                     │
│                                     │
│  Attendu :        120               │
│                                     │
│  Compté :       [ ___ ]             │
│                                     │
│  Écart :          -20               │
│                                     │
│  Motif :      [Casse ─▼]           │
│                                     │
│  ┌────────────┐  ┌────────────┐    │
│  │  ← Préc.  │  │  Suiv. →   │    │
│  └────────────┘  └────────────┘    │
├─────────────────────────────────────┤
│  [Valider et continuer]             │
└─────────────────────────────────────┘
```

Avec support futur du scan code-barres et de la recherche rapide.

### 14.2 Composants réutilisables

| Composant | Usage |
|---|---|
| `SessionStatusBadge` | Badge de statut DRAFT / OPEN / COUNTING / REVIEW / APPROVED / CANCELLED |
| `DifferenceCell` | Affiche l'écart (positif en vert, négatif en rouge) |
| `CountingInput` | Champ de saisie du comptage avec validation mobile |
| `SessionSummary` | Résumé : total attendu, compté, écart |
| `ScopeSelector` | Sélecteur FULL / LOCATION avec arbre des emplacements |

### 14.3 i18n

```
inventory.session.status.draft
inventory.session.status.open
inventory.session.status.counting
inventory.session.status.review
inventory.session.status.approved
inventory.session.status.cancelled
inventory.session.line.expected
inventory.session.line.counted
inventory.session.line.difference
inventory.session.line.reason
inventory.session.action.new
inventory.session.action.start
inventory.session.action.count
inventory.session.action.submit
inventory.session.action.approve
inventory.session.action.cancel
inventory.session.scope.full
inventory.session.scope.location
inventory.session.toast.created
inventory.session.toast.opened
inventory.session.toast.counted
inventory.session.toast.submitted
inventory.session.toast.approved
inventory.session.toast.cancelled
inventory.session.error.alreadyOpen
inventory.session.error.emptySession
inventory.session.error.lineNotFound
inventory.session.error.wrongStatus
inventory.session.error.cancelReasonRequired
```

---

## 15. Rétrocompatibilité

- Aucun impact sur les API existantes (nouveau domaine, nouveaux endpoints)
- Les sessions d'inventaire n'affectent StockBalance qu'à l'approbation
- Les ajustements utilisent le `StockWriteService` existant via `ADJUSTMENT` MovementType
- Les verrous optimistes (version) évitent les conflits de modification simultanée
- Le mono-warehouse est respecté : `warehouseCode` n'est jamais exposé au frontend
