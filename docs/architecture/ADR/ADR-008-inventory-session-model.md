# ADR-008: Inventory Session and Physical Inventory Model v1.0

**Status:** FINAL  
**Date:** 2026-07-17  
**Author:** Domain Architecture  

## Contexte

SMP Lite doit permettre le comptage physique des stocks (inventaire) dans un environnement mono-warehouse. Le processus doit supporter :

- création d'une session d'inventaire
- comptage produit par produit
- validation des écarts
- génération des mouvements de stock correctifs
- traçabilité complète

Avant P6.1, une session préexistante existait mais avec des défauts architecturaux :

- état mal défini (INACTIVE/OPEN/COUNTING/RECONCILING/APPLYING/CLOSED)
- dépendances directes vers le stock sans interface
- pas de scope (toujours FULL)
- pas de mécanisme de snapshot
- pas de gestion d'optimistic locking

## Décisions

### IS-R1 — Snapshot-based inventory

```
Session (DRAFT)
  └── Snapshot des StockBalance au moment de la création
       └── expectedQuantity = currentQuantity au snapshot
```

- `expectedQuantity` est immuable après création de la session
- Les mouvements de stock pendant l'inventaire n'affectent pas les quantités attendues
- Le snapshot est une copie des valeurs, pas une référence live

### IS-R2 — Aggregate boundaries

```
InventorySession (Aggregate Root)
  └── InventorySessionLine (Entity, owned by session)
```

- `InventorySession` est l'agrégat racine
- `InventorySessionLine` n'existe que dans le contexte de sa session
- Pas d'accès direct aux lignes depuis l'extérieur de l'agrégat
- Repository ne gère que `InventorySession`

### IS-R3 — State machine

```
DRAFT ──→ OPEN ──→ COUNTING ──→ REVIEW ──→ APPROVED
  │         │          │                      │
  └──CANCELLED←──┘   └──CANCELLED←──┘        │
                                             CANCELLED (refusé)
```

- `DRAFT` : création, ajout de lignes possible
- `OPEN` : comptage autorisé, plus d'ajout de lignes
- `COUNTING` : comptage en cours (auto-transition depuis OPEN)
- `REVIEW` : tous les produits comptés, en attente d'approbation
- `APPROVED` : état terminal, les corrections sont appliquées
- `CANCELLED` : état terminal, annulation possible depuis DRAFT/OPEN/COUNTING

### IS-R4 — Immutable expected quantities

Une fois la session passée en DRAFT (après snapshot), `expectedQuantity` de chaque ligne est fixe. Seule `countedQuantity` peut changer pendant le comptage.

### IS-R5 — Approval-only stock mutation

Seul le passage en `APPROVED` peut déclencher la génération de mouvements de stock. Aucun `StockMovement` n'est créé avant l'approbation.

### IS-R6 — InventoryScope

```
FULL    → snapshot de tous les stock_balances
LOCATION → snapshot filtré par scope_location_code
```

- `FULL` : inventaire général (par défaut)
- `LOCATION` : inventaire partiel / cyclique

### IS-R7 — Sequence generation

```
InventorySequenceGenerator (port)
  ├── InMemoryInventorySequenceGenerator  (test / !jpa)
  └── JpaInventorySequenceGenerator       (production / jpa)
```

- Utilise une table `inventory_sequences` avec verrouillage transactionnel
- Format : `INV-YYYYMMDD-NNNNNN`
- Jamais de `count()+1` sur les sessions (problème de concurrence)

### IS-R8 — Aggregate boundaries

```
InventorySessionFactory
  ├── InventorySnapshotProvider   → lit StockBalance
  ├── InventorySequenceGenerator  → génère numéro
  └── SystemWarehouseResolver     → résout warehouse courant

Application Service
  └── InventorySessionRepository (port)
       ├── JpaInventorySessionRepositoryAdapter   (jpa profile)
       └── InMemoryInventorySessionRepository     (!jpa profile)
```

### IS-R9 — Optimistic locking

```
InventorySessionJpa
  └── @Version private Long version
```

- Toute sauvegarde concurrente échoue avec `OptimisticLockException`
- Le client doit recharger la session et réappliquer l'opération
- Critique pour le comptage multi-utilisateur (P6.6)

### IS-R10 — Non-empty approval

`approve()` lève `EmptyInventorySessionException` si la session n'a aucune ligne. C'est une garde défensive car le state machine ne permet normalement pas d'arriver en REVIEW sans lignes.

### IS-R11 — Cancel reason requirement

Depuis les états OPEN et COUNTING, `cancel(reason)` exige un motif non-blanc. Depuis DRAFT, le motif est optionnel.

### IS-R12 — Write-frozen states

Les états REVIEW, APPROVED et CANCELLED sont `writeFrozen` : aucune modification des lignes n'est possible (ni ajout, ni comptage).

### IS-R13 — Triangulation par unité

Chaque `InventorySessionLine` est identifiée par un triplet `(productId, locationCode, unit)`. Une même référence produit peut apparaître avec des unités différentes dans la même session.

## Ports

| Port | Responsabilité | Implémentation(s) |
|---|---|---|
| `InventorySessionRepository` | Persistance des sessions | `JpaInventorySessionRepositoryAdapter`, `InMemoryInventorySessionRepository` |
| `InventorySnapshotProvider` | Snapshot des quantités courantes | `InventorySnapshotServiceImpl` |
| `InventorySequenceGenerator` | Génération de numéros de session | `JpaInventorySequenceGenerator`, `InMemoryInventorySequenceGenerator` |
| `SystemWarehouseResolver` | Résolution du warehouse courant | `SimpleWarehouseResolver` |
| `InventoryAdjustmentWriter` | Écriture des mouvements correctifs | (P6.2) |

## Events

| Event | Déclencheur |
|---|---|
| `InventorySessionOpenedEvent` | `open()` |
| `InventorySessionLineCountedEvent` | `recordCount()` |
| `InventorySessionCorrectionCommittedEvent` | `commitCorrections()` |
| `InventorySessionCompletedEvent` | `approve()` (via `close()`) |

## REST API

```
POST   /api/admin/inventory/sessions              → create draft
POST   /api/admin/inventory/sessions/{id}/open     → DRAFT → OPEN
POST   /api/admin/inventory/sessions/{id}/record-count → record count
POST   /api/admin/inventory/sessions/{id}/submit   → COUNTING → REVIEW
POST   /api/admin/inventory/sessions/{id}/approve  → REVIEW → APPROVED
POST   /api/admin/inventory/sessions/{id}/cancel   → cancel
GET    /api/admin/inventory/sessions/{id}          → get session
GET    /api/admin/inventory/sessions               → list all
```

Tous les échanges utilisent des DTOs, jamais les agrégats directement.

## Architecture

```
┌────────────────────────────────────────────────────────────┐
│                     Controller                               │
│  InventorySessionController                                  │
│  DTOs: CreateInventorySessionRequest, RecordCountRequest,   │
│        CancelSessionRequest, InventorySessionResponse,       │
│        InventorySessionLineResponse                          │
└──────────────────────────┬─────────────────────────────────┘
                           │
┌──────────────────────────▼─────────────────────────────────┐
│               Application Services                           │
│  SessionLifecycleService   (open, submit, approve, cancel)   │
│  SessionAggregationService (record count, compute variances) │
│  SessionAdjustmentService  (commit corrections)              │
└──────────────────────────┬─────────────────────────────────┘
                           │
┌──────────────────────────▼─────────────────────────────────┐
│                     Domain Layer                             │
│  InventorySession (aggregate root)                          │
│    ├── open() / recordCount() / submit() / approve()        │
│    ├── cancel() / addLine() / getLinesNeedingAdjustment()   │
│    └── reconstruct() (infrastructure only)                  │
│                                                             │
│  InventorySessionLine (entity)                              │
│    ├── recordCount() / needsAdjustment()                    │
│    └── reconstruct() (infrastructure only)                  │
│                                                             │
│  InventorySessionFactory                                    │
│    └── createDraft() → snapshot + session                   │
│                                                             │
│  Enums: InventorySessionStatus, InventorySessionLineStatus  │
│         InventoryScope, InventoryAdjustmentReason            │
│  Exceptions: InvalidSessionStateException                    │
│              EmptyInventorySessionException                  │
│              InventorySessionAlreadyOpenException            │
└──────────────────────────┬─────────────────────────────────┘
                           │
┌──────────────────────────▼─────────────────────────────────┐
│                     Ports                                    │
│  InventorySessionRepository                                  │
│  InventorySnapshotProvider                                   │
│  InventorySequenceGenerator                                  │
│  SystemWarehouseResolver                                     │
│  InventoryAdjustmentWriter                                   │
└──────────────────────────┬─────────────────────────────────┘
                           │
┌──────────────────────────▼─────────────────────────────────┐
│              Infrastructure Adapters                         │
│  JpaInventorySessionRepositoryAdapter                        │
│  InMemoryInventorySessionRepository                          │
│  InventorySnapshotServiceImpl                                │
│  JpaInventorySequenceGenerator                               │
│  InMemoryInventorySequenceGenerator                          │
│  SimpleWarehouseResolver                                     │
└────────────────────────────────────────────────────────────┘
```

## Rétrocompatibilité

Aucune. P6.1 remplace complètement la session préexistante. Les anciens états (INACTIVE/OPEN/COUNTING/RECONCILING/APPLYING/CLOSED) et les anciennes dépendances directes vers le stock sont abandonnés.

## Références

- `docs/domain/inventory-session-v1.md` — Spécification fonctionnelle P6.1
- `docs/architecture/SMP_ARCHITECTURE_HANDBOOK.md` — Règles architecturales générales
- ADR-007 v2.0 — Warehouse Inventory Domain Model (D5: StockBalance seule source de vérité)
