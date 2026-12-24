# Phase 3.13 — UX Mockup Validation

> Produit le : 2026-07-13 (v2)
> Objectif : figer les interactions des écrans critiques avant développement.
> Principe : **aucune ligne de code tant que les 6 maquettes + 3 audits complémentaires ne sont pas validés.**

---

## Règles UX communes (tous les écrans)

1. **Aucun UUID ou identifiant technique** n'est affiché
2. **Contexte produit conservé** : si le produit est connu, il est préchargé et verrouillé
3. **Localisation unique** : présélectionnée et masquée
4. **Unité de base** : préchargée depuis le produit, affichée en clair
5. **Résumé avant/après** visible avant validation (composant unique réutilisé partout)
6. **Retour au contexte d'origine** après validation (fiche produit ou dashboard)
7. **Couleurs par action** : palette cohérente sur tous les écrans (dashboard, historique, KPI, boutons)

---

## Palette de couleurs par type de mouvement

| Action | Couleur | Usage |
|--------|---------|-------|
| Initialisation | 🟣 Violet (#7C3AED) | Badges, timeline, KPI |
| Entrée (IN) | 🟢 Vert (#22C55E) | Badges, timeline, KPI |
| Sortie (OUT) manuelle | 🔴 Rouge foncé (#DC2626) | Badges, timeline, KPI |
| Vente (POS) | 🔴 Rouge (#EF4444) | Badges, timeline, KPI |
| Transfert | 🟠 Orange (#F59E0B) | Badges, timeline, KPI |
| Inventaire (ajustement) | 🔵 Bleu (#3B82F6) | Badges, timeline, KPI |

L'utilisateur apprend visuellement le logiciel : la même couleur signifie la même action partout.

---

## Composant commun : Résumé Avant / Variation / Après

Toutes les opérations de stock utilisent ce même bloc :

```
┌──────────────────────────────────┐
│  Résumé                          │
│                                  │
│  Avant                           │
│  45 Litre                        │
│                                  │
│  Variation                       │
│  +12 Litre                  🟢   │
│                                  │
│  Après                           │
│  57 Litre                        │
└──────────────────────────────────┘
```

Variante pour les transferts (deux lignes) :

```
┌──────────────────────────────────┐
│  Résumé                          │
│                                  │
│  Magasin Principal               │
│  45 → 35 Litre              🔶   │
│                                  │
│  Réserve                         │
│  10 → 20 Litre              🟢   │
└──────────────────────────────────┘
```

---

## Types de mouvements de stock

| Mouvement | Déclencheur | Fréquence | Stock requis |
|-----------|------------|-----------|-------------|
| **Initialisation** | Création produit | Une fois | = 0 |
| **Entrée (IN)** | Réappro fournisseur | Illimité | ≥ 0 |
| **Sortie (OUT)** manuelle | Perte, casse, périmé, don | Illimité | > 0 |
| **Transfert** | Déplacement | Illimité | > 0 source |
| **Vente (POS)** | Facture validée | Automatique | > 0 |
| **Inventaire** | Comptage physique | Illimité | ≥ 0 |

---

## États métier d'un produit

Un produit suit un cycle de vie qui détermine les actions disponibles :

```
BROUILLON (création en cours)
    ↓
CRÉÉ (enregistré, stock = 0)
    ↓
INITIALISÉ (premier stock saisi)
    ↓
EN STOCK (stock > seuil)
    ↓
STOCK FAIBLE (0 < stock ≤ seuil)
    ↓
RUPTURE (stock = 0, déjà initialisé)
    ↓
ARCHIVÉ (désactivé)
```

Règles par état :

| État | Initialiser | Entrée | Sortie | Transfert | Vente | Inventaire |
|------|------------|--------|--------|-----------|-------|------------|
| CRÉÉ | ✅ | ❌ | ❌ | ❌ | ❌ | ❌ |
| EN STOCK | ❌ | ✅ | ✅ | ✅ | ✅ | ✅ |
| STOCK FAIBLE | ❌ | ✅ | ✅ | ✅ | ✅ | ✅ |
| RUPTURE | ❌ | ✅ | ❌ | ❌ | ❌ | ✅ |
| ARCHIVÉ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ |

*(Le statut "BROUILLON" n'existe pas en V1.0 — création synchrone.)*

---

## Sidebar cible

```
Dashboard

Catalogue

Ventes

Stock
    Vue du stock
    Entrée
    Transfert
    Inventaire

Clients

Administration
```

Retiré de la sidebar :
- Entrepôts → accessible depuis Stockage (Administration)
- Emplacements / Location Tree → admin technique, URL directe
- Mouvements → remplacé par "Vue du stock" (simplifié)

---

## Maquette 1 — Fiche produit (bloc stock)

**Devenu le centre du workflow stock.** Toutes les opérations partent d'ici.

```
 ┌──────────────────────────────────────────────────┐
 │  ← Catalogue                    ✎ Modifier        │
 │                                                    │
 │  Huile d'olive 1L                                  │
 │  SKU : HUI001  |  Catégorie : Épicerie            │
 │  Code-barres : 6191234567890                       │
 │                                                    │
 │  ═══════════════════════════════════════════       │
 │  STOCK                                             │
 │                                                    │
 │  69 L                              Valeur : 540 €  │
 │                                                    │
 │  Dernier mouvement : Aujourd'hui 11:30             │
 │  Dernière vente :    Hier 17:45 (INV-00124)        │
 │                                                    │
 │  Détail par emplacement :                          │
 │  🏪  Magasin Principal    45 L                     │
 │  🏭  Réserve               24 L                     │
 │                                                    │
 │  ─── Actions ───────────────────────────────       │
 │                                                    │
 │  🟢  [Entrée]         Ajouter du stock             │
 │  🔴  [Sortie]         Retirer du stock             │
 │  🟠  [Transfert]      Déplacer du stock            │
 │  🔵  [Inventaire]     Ajuster le stock             │
 │  ⚪  [Historique]     Voir les mouvements          │
 │                                                    │
 │  (bouton 🟣 [Initialiser] visible si stock = 0,    │
 │   masqué sinon)                                     │
 │                                                    │
 │  (bouton 🔴 [Sortie] masqué si stock = 0)          │
 ═══════════════════════════════════════════           │
 │                                                    │
 │  (suite : prix, image, catégorie...)               │
 └──────────────────────────────────────────────────┘
```

---

## Maquette 2 — Initialisation / Entrée de stock (composant unique)

**Même écran, seul le comportement change selon le contexte.**

| Contexte | Titre | Stock actuel | Bouton |
|----------|-------|-------------|--------|
| Stock = 0 | Initialisation de stock | 0 | Initialiser (violet) |
| Stock > 0 | Entrée de stock | > 0 | Valider l'entrée (vert) |

```
 ┌──────────────────────────────────────────────────┐
 │  ← Huile d'olive 1L                           ⚙️ │
 │                                                    │
 │  Initialisation de stock         (ou Entrée)       │
 │  ─────────────────────────────                      │
 │                                                    │
 │  Produit                                            │
 │  Huile d'olive 1L  —  SKU : HUI001                 │
 │                                                    │
 │  ┌──────────────────────────────────────────┐      │
 │  │ Stock actuel                             │      │
 │  │                                          │      │
 │  │  0 L                     (ou 45 L)       │      │
 │  │                                          │      │
 │  │  0                                        │      │
 │  │  └───────────────────────────────────►   │      │
 │  │                                            │      │
 │  └──────────────────────────────────────────┘      │
 │                                                    │
 │  Emplacement                                       │
 │  [Magasin Principal           ▼]                   │
 │  (masqué si un seul)                               │
 │                                                    │
 │  Quantité                                          │
 │  [25]                     [Litre ▼]                │
 │  (min: 0.01)                                       │
 │                                                    │
 │  Référence (optionnel, entrée uniquement)           │
 │  [BL-2026-0712]                                    │
 │                                                    │
 │  Notes (optionnel)                                  │
 │  [Premier approvisionnement]                       │
 │                                                    │
 │  ┌──────────────────────────────────────────┐      │
 │  │ Résumé                                   │      │
 │  │  Avant          0 L                      │      │
 │  │  Variation      +25 L              🟢   │      │
 │  │  Après          25 L                     │      │
 │  └──────────────────────────────────────────┘      │
 │                                                    │
 │  🟣 [Initialiser]    ou    🟢 [Valider l'entrée]  │
 └──────────────────────────────────────────────────┘
```

---

## Maquette 3 — Sortie de stock manuelle

**Nouvel écran.** Perte, casse, périmé, don, consommation interne.

```
 ┌──────────────────────────────────────────────────┐
 │  ← Huile d'olive 1L                           ⚙️ │
 │                                                    │
 │  Sortie de stock                                   │
 │  Retrait manuel (perte, casse, don...)              │
 │                                                    │
 │  Produit                                            │
 │  Huile d'olive 1L  —  SKU : HUI001                 │
 │                                                    │
 │  Emplacement                                       │
 │  [Magasin Principal           ▼]                   │
 │                                                    │
 │  Motif                                             │
 │  [Casse                    ▼]                      │
 │  │ Casse                                           │
 │  │ Périmé                                          │
 │  │ Consommation interne                            │
 │  │ Don                                             │
 │  │ Perte                                           │
 │  │ Autre...                                        │
 │                                                    │
 │  Quantité                                          │
 │  [3]                      [Litre ▼]                │
 │  (max: 45 Litre)                                   │
 │                                                    │
 │  Notes (optionnel)                                  │
 │  [Bouteille cassée en déchargement]                │
 │                                                    │
 │  ┌──────────────────────────────────────────┐      │
 │  │ Résumé                                   │      │
 │  │  Avant          45 L                     │      │
 │  │  Variation      -3 L               🔴   │      │
 │  │  Après          42 L                     │      │
 │  └──────────────────────────────────────────┘      │
 │                                                    │
 │  🔴 [Valider la sortie]                           │
 └──────────────────────────────────────────────────┘
```

---

## Maquette 4 — Transfert de stock

**Le stock disponible doit être visuellement dominant.**

```
 ┌──────────────────────────────────────────────────┐
 │  ← Huile d'olive 1L                           ⚙️ │
 │                                                    │
 │  Transfert de stock                                │
 │                                                    │
 │  Produit                                            │
 │  Huile d'olive 1L  —  SKU : HUI001                 │
 │                                                    │
 │  ┌──────────────────────────────────────────┐      │
 │  │                                           │      │
 │  │    Stock disponible                       │      │
 │  │                                          │      │
 │  │    45 L                                   │      │
 │  │                                          │      │
 │  │    (Magasin Principal)                    │      │
 │  │                                           │      │
 │  └──────────────────────────────────────────┘      │
 │                                                    │
 │  Source                                             │
 │  [Magasin Principal           ▼]                    │
 │                                                    │
 │  Destination                                        │
 │  [Réserve                     ▼]                    │
 │  (≠ source)                                         │
 │                                                    │
 │  Quantité à transférer                              │
 │  [10]                      [Litre ▼]               │
 │  (max: 45 Litre — stock disponible)                │
 │                                                    │
 │  ┌──────────────────────────────────────────┐      │
 │  │ Résumé                                   │      │
 │  │  Magasin Principal                       │      │
 │  │    45 → 35 L                       🔶    │      │
 │  │                                          │      │
 │  │  Réserve                                 │      │
 │  │    10 → 20 L                       🟢    │      │
 │  └──────────────────────────────────────────┘      │
 │                                                    │
 │  🟠 [Transférer]                                  │
 └──────────────────────────────────────────────────┘
```

---

## Maquette 5 — Inventaire

```
 ┌──────────────────────────────────────────────────┐
 │  ← Retour                                     ⚙️ │
 │                                                    │
 │  Inventaire de stock                               │
 │                                                    │
 │  Emplacement : [Magasin Principal           ▼]    │
 │  (masqué si un seul)                               │
 │                                                    │
 │  ┌─────── Produit ────────┬─ Attendu ─┬─ Compté ─┐│
 │  │ Huile d'olive 1L       │   45 L    │   45 L   ││
 │  │ SKU: HUI001   🟢 0     │           │          ││
 │  ├─────────────────────────┼───────────┼──────────┤│
 │  │ Farine                 │   30 Kg   │   28 Kg  ││
 │  │ SKU: FAR001   🔴 -2    │           │          ││
 │  ├─────────────────────────┼───────────┼──────────┤│
 │  │ Sucre                  │   20 Kg   │   22 Kg  ││
 │  │ SKU: SUC001   🟢 +2    │           │          ││
 │  └─────────────────────────┴───────────┴──────────┘│
 │                                                    │
 │  ┌──────────────────────────────────────────┐      │
 │  │ Résumé                                   │      │
 │  │  2 ajustements sur 3 produits            │      │
 │  │  Farine : 🔴 -2 Kg                      │      │
 │  │  Sucre  : 🟢 +2 Kg                      │      │
 │  └──────────────────────────────────────────┘      │
 │                                                    │
 │  🔵 [Soumettre les ajustements]                   │
 └──────────────────────────────────────────────────┘
```

---

## Maquette 6 — Historique des mouvements

**Avec colonne Avant / Variation / Après pour chaque ligne.**

```
 ┌──────────────────────────────────────────────────┐
 │  ← Huile d'olive 1L                           ⚙️ │
 │                                                    │
 │  Historique des mouvements                         │
 │  Stock actuel : 69 Litre                           │
 │                                                    │
 │  ─── Aujourd'hui ──────────────────────            │
 │                                                    │
 │  🟣  +25 L           Il y a 2h                    │
 │      Initialisation   Administrateur               │
 │      Magasin Principal                             │
 │      Avant: 0  →  Après: 25                        │
 │                                                    │
 │  ─── Hier ──────────────────────────────           │
 │                                                    │
 │  🔴  -3 L            Il y a 1j                    │
 │      Vente INV-00125  Agent Dupont                 │
 │      Magasin Principal                             │
 │      Avant: 25 →  Après: 22                        │
 │      → Voir la facture                             │
 │                                                    │
 │  ─── 01/07/2026 ───────────────────────           │
 │                                                    │
 │  🟢  +50 L           Il y a 12j                   │
 │      Réappro BL-2026-0701  Administrateur           │
 │      Magasin Principal                             │
 │      Avant: 0  →  Après: 50                        │
 │                                                    │
 │  🟠  -10 L           Il y a 14j                   │
 │      Transfert vers Réserve   Administrateur       │
 │      Magasin Principal → Réserve                  │
 │      Source: 35 → 25   Dest: 10 → 20              │
 │                                                    │
 │  [Charger plus de mouvements...]                   │
 └──────────────────────────────────────────────────┘
```

---

## Récapitulatif des maquettes

| # | Maquette | Statut | Dépend de |
|---|----------|--------|-----------|
| 1 | Fiche produit (bloc stock) | ✅ Mise à jour v2 | — |
| 2 | Initialisation / Entrée (composant unique) | ✅ Mise à jour v2 | État produit |
| 3 | Sortie de stock manuelle | 🆕 Ajoutée | État produit |
| 4 | Transfert | ✅ Mise à jour v2 | État produit |
| 5 | Inventaire | ✅ Mise à jour v2 | État produit |
| 6 | Historique | ✅ Mise à jour v2 | — |

---

## Documents complémentaires (Phase 3.14)

Avant d'implémenter, produire et valider :

| Document | Contenu |
|----------|---------|
| `STOCK_STATE_MACHINE.md` | États métier d'un produit + transitions autorisées |
| `PERMISSIONS_MATRIX.md` | Droits ADMIN/AGENT par état et par action |
| `NAVIGATION_ACTION_MATRIX.md` | Points d'entrée (sidebar, fiche produit, dashboard) → workflow cible |

Ces trois documents sont nécessaires pour figer complètement le comportement avant développement.
