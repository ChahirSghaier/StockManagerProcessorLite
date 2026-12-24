# Permissions Matrix — SMP Lite 1.0 RC1

> Document produit le : 2026-07-13
> Phase 3.14 — Complément à la spécification UX
> Définit les droits ADMIN et AGENT par état du produit et par action.

---

## Principe

Les permissions sont déterminées par **deux axes** :

1. **Rôle** : ADMIN ou AGENT
2. **État métier du produit** : CRÉÉ, EN STOCK, STOCK FAIBLE, RUPTURE, ARCHIVÉ

Pas de granularité plus fine en V1.0. Pas de permissions par emplacement ou par catégorie.

---

## Matrice générale

| Action | ADMIN (CRÉÉ) | ADMIN (EN STOCK) | ADMIN (RUPTURE) | AGENT (EN STOCK) | AGENT (RUPTURE) |
|--------|:----------:|:---------------:|:---------------:|:---------------:|:---------------:|
| Initialiser | ✅ | ❌ (masqué) | ❌ | ❌ | ❌ |
| Entrée (IN) | ❌ | ✅ | ✅ | ❌ | ❌ |
| Sortie (OUT) manuelle | ❌ | ✅ | ❌ | ✅ | ❌ |
| Transfert | ❌ | ✅ | ❌ | ✅ | ❌ |
| Vente (POS) | ❌ | ✅ | ❌ | ✅ | ❌ |
| Inventaire | ❌ | ✅ | ✅ | ❌ | ❌ |
| Modifier produit | ✅ | ✅ | ✅ | ❌ | ❌ |
| Archiver produit | ✅ | ✅ | ✅ | ❌ | ❌ |
| Voir historique | ✅ | ✅ | ✅ | ✅ | ✅ |

---

## Détail par rôle

### ADMIN

| État | Actions disponibles |
|------|-------------------|
| **CRÉÉ** | ✏️ Modifier, 🗑️ Archiver, 🟣 Initialiser, 📋 Voir historique |
| **EN STOCK** | 🟢 Entrée, 🔴 Sortie manuelle, 🟠 Transfert, 🔵 Inventaire, 🛒 Vente (dérogation), ✏️ Modifier, 📋 Voir historique |
| **STOCK FAIBLE** | 🟢 Entrée, 🔴 Sortie manuelle, 🟠 Transfert, 🔵 Inventaire, 📋 Voir historique |
| **RUPTURE** | 🟢 Entrée (réappro), 🔵 Inventaire, 📋 Voir historique |
| **ARCHIVÉ** | 📋 Voir historique (consultation seule) |

### AGENT

| État | Actions disponibles |
|------|-------------------|
| **CRÉÉ** | 📋 Voir historique (aucune action stock) |
| **EN STOCK** | 🔴 Sortie manuelle (perte/casse), 🟠 Transfert, 🛒 Vente, 📋 Voir historique |
| **STOCK FAIBLE** | 🔴 Sortie manuelle, 🟠 Transfert, 🛒 Vente, 📋 Voir historique |
| **RUPTURE** | 📋 Voir historique (aucune action stock) |
| **ARCHIVÉ** | 📋 Voir historique (consultation seule) |

---

## Règles métier associées

### Règle 1 : Agent ne crée pas de stock

Un AGENT ne peut jamais **augmenter** le stock.

Actions interdites :
- ❌ Initialiser (stock = 0 → > 0)
- ❌ Entrée (augmentation)
- ❌ Inventaire (modification validée)

Actions autorisées :
- ✅ Sortie manuelle (perte, casse)
- ✅ Transfert (déplacement, pas de création)
- ✅ Vente (dans le cadre du POS)

### Règle 2 : Stock = 0 bloque les sorties

Quand `stock = 0` (état CRÉÉ ou RUPTURE) :
- ✅ Entrée autorisée
- ❌ Sortie / Transfert / Vente bloqués

### Règle 3 : Initialisation verrouillée après première utilisation

Une fois `initialization_effectuée = true` :
- ❌ Plus jamais d'initialisation
- ✅ Entrée pour tous les réapprovisionnements ultérieurs

### Règle 4 : Archivé = lecture seule

Un produit archivé :
- ❌ Aucune mutation possible
- ✅ Consultation (fiche produit, historique)
- ✅ Restauration possible (réactivation) par ADMIN uniquement

---

## Implémentation recommandée

| Mécanisme | Où |
|-----------|-----|
| Masquage des boutons par rôle | Frontend (template *ngIf / @if) |
| Masquage des boutons par état | Frontend (basé sur `product.status`) |
| Vérification backend | `ProduitCommandService` + `CurrentUserProvider.hasRole()` |
| Statut produit | `ProductJpa.statut` (déjà existant, à synchroniser avec les états ci-dessus) |

### Principe de sécurité

Le frontend peut masquer les boutons, mais le backend **doit** vérifier :

```java
if (!canUserPerformAction(userId, product, actionType)) {
    throw new SecurityException("Action non autorisée pour ce rôle/état");
}
```

La méthode `canUserPerformAction` consulte :
1. Le rôle de l'utilisateur
2. L'état du produit (`ProductJpa.statut`)
3. L'action demandée

---

## Résumé visuel

```
                    ┌─────────────────────────────────────────────┐
                    │              ADMIN              │   AGENT   │
                    ├──────┬──────┬──────┬──────┬──────┬──────┬──────┤
                    │CRÉÉ  │STOCK │FAIBLE│RUPT. │ARCH. │STOCK │RUPT. │
────────────────────┼──────┼──────┼──────┼──────┼──────┼──────┼──────┤
Initialiser         │  ✅  │  ❌  │  ❌  │  ❌  │  ❌  │  ❌  │  ❌  │
Entrée              │  ❌  │  ✅  │  ✅  │  ✅  │  ❌  │  ❌  │  ❌  │
Sortie manuelle     │  ❌  │  ✅  │  ✅  │  ❌  │  ❌  │  ✅  │  ❌  │
Transfert           │  ❌  │  ✅  │  ✅  │  ❌  │  ❌  │  ✅  │  ❌  │
Vente               │  ❌  │  ✅  │  ✅  │  ❌  │  ❌  │  ✅  │  ❌  │
Inventaire          │  ❌  │  ✅  │  ✅  │  ✅  │  ❌  │  ❌  │  ❌  │
Modifier            │  ✅  │  ✅  │  ✅  │  ✅  │  ❌  │  ❌  │  ❌  │
Archiver            │  ✅  │  ✅  │  ✅  │  ✅  │  ❌  │  ❌  │  ❌  │
Voir historique     │  ✅  │  ✅  │  ✅  │  ✅  │  ✅  │  ✅  │  ✅  │
────────────────────┴──────┴──────┴──────┴──────┴──────┴──────┴──────┘
```
