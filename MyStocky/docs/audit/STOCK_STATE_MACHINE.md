# Stock State Machine — SMP Lite 1.0 RC1

> Document produit le : 2026-07-13
> Phase 3.14 — Complément à la spécification UX
> Définit les états métier d'un produit et les transitions autorisées.

---

## Principe

Un produit ne traverse pas seulement des états techniques (créé, modifié, archivé).
Il traverse des états **métier** qui reflètent sa situation réelle dans le stock.

Ces états déterminent :
- les actions disponibles dans l'interface
- l'affichage des boutons (visibles/masqués)
- les règles de validation backend

---

## Diagramme d'états

```
                  [Création produit]
                         │
                         ▼
                    ┌──────────┐
                    │  CRÉÉ    │────────────┐
                    │ stock=0  │            │
                    └────┬─────┘            │
                         │                  │
                     Initialiser            │
                         │                  │
                         ▼                  │
                    ┌──────────┐            │
                    │INITIALISÉ│            │
                    │ stock>0  │            │
                    └────┬─────┘            │
                         │                  │
                     Entrée/Sortie          │
                     Transfert/Vente        │
                         │                  │
                         ▼                  │
                    ┌──────────┐            │
               ┌───►│EN STOCK  │            │
               │    │ stock>0  │            │
               │    └────┬─────┘            │
               │         │                  │
               │     Entrée/Sortie          │
               │     Transfert/Vente        │
               │         │                  │
               │         ▼                  │
               │    ┌──────────┐            │
               │    │  STOCK   │            │
               │    │  FAIBLE  │            │
               │    │  0<X≤S   │            │
               │    └────┬─────┘            │
               │         │                  │
               │     Entrée                 │
               │         │                  │
               │         ▼                  │
               │    ┌──────────┐            │
               └────┤RUPTURE   │            │
                    │ stock=0  │            │
                    │ init=oui │            │
                    └────┬─────┘            │
                         │                  │
                      Entrée                │
                         │                  │
                         └──────────────────┘
                    (retour vers EN STOCK)

                    ┌──────────┐
                    │ ARCHIVÉ  │←── depuis n'importe quel état
                    └──────────┘
```

---

## Table des états

| État | stock | init déjà faite | Déclencheur | Actions possibles |
|------|-------|----------------|-------------|-------------------|
| **CRÉÉ** | = 0 | Non | Produit enregistré | Initialiser |
| **INITIALISÉ** | > 0 | Oui | 1er mouvement IN | Entrée, Sortie, Transfert, Vente, Inventaire |
| **EN STOCK** | > seuil | Oui | Stock > seuil alerté | Entrée, Sortie, Transfert, Vente, Inventaire |
| **STOCK FAIBLE** | 0 < X ≤ seuil | Oui | Stock passé sous seuil | Entrée, Sortie, Transfert, Vente, Inventaire |
| **RUPTURE** | = 0 | Oui | Dernière sortie ou vente | Entrée, Inventaire |
| **ARCHIVÉ** | X | Oui | Désactivation manuelle | Aucune (consultation seule) |

---

## Seuil de stock faible

Défini au niveau du produit (backend, seuil par produit ou par défaut).

- Si `0 < stock ≤ seuil_alerte` → état **STOCK FAIBLE**
- Si `stock = 0` et `init_effectuée = true` → état **RUPTURE**
- Si `stock = 0` et `init_effectuée = false` → état **CRÉÉ**

---

## Transitions détaillées

### CRÉÉ → INITIALISÉ

| Déclencheur | Mouvement | Condition |
|-------------|-----------|-----------|
| Initialisation | INITIALIZATION | Stock = 0 |

### INITIALISÉ → EN STOCK

| Déclencheur | Condition |
|-------------|-----------|
| Entrée, Transfert (IN) | Stock > seuil d'alerte |

### EN STOCK → STOCK FAIBLE

| Déclencheur | Condition |
|-------------|-----------|
| Sortie, Vente, Transfert (OUT) | Stock passe à 0 < X ≤ seuil |

### EN STOCK / STOCK FAIBLE → RUPTURE

| Déclencheur | Condition |
|-------------|-----------|
| Sortie, Vente | Stock = 0 |

### RUPTURE → EN STOCK

| Déclencheur | Condition |
|-------------|-----------|
| Entrée | Stock > seuil |

### RUPTURE → STOCK FAIBLE

| Déclencheur | Condition |
|-------------|-----------|
| Entrée | 0 < stock ≤ seuil |

### N'importe quel état → ARCHIVÉ

| Déclencheur | Action |
|-------------|--------|
| Désactivation produit | Archive manuelle |

---

## Règles de transition backend

1. Tout mouvement de stock modifie la quantité et **déclenche le recalcul de l'état**
2. Le statut est stocké dans `ProductJpa.statut`
3. L'état détermine les actions autorisées (frontend + backend)
4. Les transitions sont **automatiques** — aucun workflow manuel

---

## Implémentation

| Partie | Responsabilité |
|--------|---------------|
| Backend | Recalcul du statut après chaque mouvement (déjà existant dans `stockDeltaCommandService.recalculerStatutStock`) |
| Frontend | Affichage/masquage des boutons selon `product.status` |
| Frontend | Badge de statut sur la fiche produit et le catalogue |

La logique backend existe déjà en partie (`stockDeltaCommandService.recalculerStatutStock`).
La cartographie exacte entre les statuts backend actuels et les états métier ci-dessus est à vérifier.
