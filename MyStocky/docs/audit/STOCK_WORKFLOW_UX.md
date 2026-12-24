# SMP Lite 1.0 RC1 — Validation des workflows métier Stock

> Document produit le : 2026-07-13 (v2)
> Phase 3.12 — Business Workflow Validation (Freeze RC1)
> Principe : **aucune modification de code avant validation des maquettes (Phase 3.13).**

---

## Grille de contrôle transversale

Chaque écran métier doit satisfaire ces 6 critères :

| # | Critère | Vérification |
|---|---------|-------------|
| 1 | **Contexte conservé** | Le produit, l'entrepôt et l'unité sont préchargés lorsqu'ils sont déjà connus. |
| 2 | **Aucun identifiant technique** | Aucun UUID, code interne ou clé technique n'est affiché à l'utilisateur. |
| 3 | **Données minimales** | Ne demander que les informations réellement nécessaires. |
| 4 | **Valeurs par défaut** | Préremplir systématiquement l'unité, la localisation et les autres champs connus. |
| 5 | **Résultat visible** | Afficher clairement l'impact de l'action (stock avant/après, transfert, etc.). |
| 6 | **Retour utilisateur** | Confirmation claire après validation et navigation logique. |

---

## Règles de cohérence (tous les écrans)

- [ ] Un produit déjà connu n'est jamais redemandé
- [ ] Une localisation unique est toujours présélectionnée
- [ ] L'unité de base est toujours affichée et utilisée comme référence interne
- [ ] Les identifiants techniques (UUID, clés internes) ne sont jamais visibles
- [ ] Chaque écran affiche clairement l'impact de l'action avant validation
- [ ] Les actions critiques (initialisation, ajustement inventaire) demandent une confirmation
- [ ] Après une opération réussie, l'utilisateur revient dans son contexte d'origine (fiche produit, tableau de stock...)

---

## La fiche produit comme centre du workflow

Toutes les opérations stock doivent être accessibles depuis la fiche produit :

```
Produit

↓

Stock actuel : 120 Pièce

[Initialiser]   [Entrée]   [Transférer]   [Inventaire]   [Historique]
```

Les actions sont immédiatement accessibles sans navigation intermédiaire.

---

## Typologie des mouvements de stock

| Action | Quand ? | Autorisée | Depuis |
|--------|---------|-----------|--------|
| **Initialisation** | Première mise en stock du produit | Une seule fois | Fiche produit |
| **Entrée (IN)** | Réapprovisionnement fournisseur | Illimité | Fiche produit / Sidebar |
| **Sortie (OUT)** | Vente / Déstockage | Illimité | POS / Fiche produit |
| **Transfert** | Mouvement entre emplacements | Illimité | Fiche produit / Sidebar |
| **Inventaire** | Correction d'écart | Illimité | Sidebar |

---

## Scénario 1 — Cycle Produit → Stock initial (P0)

**Acteur :** ADMIN
**Point de départ :** Sidebar → Produits → Créer

### Parcours attendu

```
Créer un produit
    ↓
  SKU, Nom, Catégorie, Unité de stock (Pièce ✓)
  Prix achat, Prix vente, TVA
    ↓
  [Créer produit]
    ↓
  → Fiche produit (Nom, SKU, Unité, Stock = 0)
    ↓
  [Initialiser le stock]
    ↓
  Écran d'initialisation :
  ┌──────────────────────────────────────┐
  │ Produit                              │
  │ Huile d'olive 1L                     │
  │ SKU : ART001                         │
  │                                      │
  │ Stock actuel                         │
  │ 0 Pièce                              │
  │                                      │
  │ Emplacement                          │
  │ [Magasin Principal              ▼]   │
  │                                      │
  │ Nouveau stock                        │
  │ [120]   [Pièce]                      │
  │                                      │
  │ Notes (optionnel)                    │
  │ [ ]                                  │
  │                                      │
  │ ─── Résumé ────────────────────────  │
  │ Stock actuel      0 Pièce            │
  │ Après validation  120 Pièce   (🟢)  │
  │ ───────────────────────────────────  │
  │                                      │
  │ [Confirmer l'initialisation]         │
  └──────────────────────────────────────┘
    ↓
  Toast succès → retour fiche produit
  Stock affiché : 120 Pièce
```

### Points à contrôler

- [ ] Aucun UUID affiché
- [ ] Nom du produit affiché en titre + SKU
- [ ] Unité préchargée depuis `baseUnit` du produit (lecture seule)
- [ ] Localisation par défaut (Magasin Principal si unique)
- [ ] Résumé "Stock actuel" + "Après validation" avec couleur
- [ ] Action unique : Confirmer (pas de bouton "Soumettre" ambigu)
- [ ] Retour automatique vers la fiche produit

---

## Scénario 2 — Cycle Produit → Transfert (P0)

**Acteur :** ADMIN ou AGENT
**Point de départ :** Fiche produit → [Transférer]

### Parcours attendu

```
Produit : Huile d'olive 1L
Stock : 200 Pièce
  → Magasin Principal : 150
  → Dépôt 2 : 50

  [Transférer]
    ↓
  ┌──────────────────────────────────────┐
  │ Transfert de stock                   │
  │                                      │
  │ Produit                              │
  │ Huile d'olive 1L                     │
  │ SKU : ART001                         │
  │                                      │
  │ Stock disponible                      │
  │ 150 Pièce (Magasin Principal)        │
  │                                      │
  │ Depuis                               │
  │ [Magasin Principal              ▼]   │
  │                                      │
  │ Vers                                 │
  │ [Choisir...                     ▼]   │
  │                                      │
  │ Quantité                             │
  │ [20]   [Pièce]                       │
  │                                      │
  │ [Transférer]                         │
  └──────────────────────────────────────┘
    ↓
  Toast succès → retour fiche produit
  Stock mis à jour : Magasin Principal 130, Dépôt 2 70
```

### Variante : Transfert sans produit (sidebar)

**Point de départ :** Sidebar → Stock → Transferts

```
  ┌──────────────────────────────────────┐
  │ Transfert de stock                   │
  │                                      │
  │ Depuis                               │
  │ [Magasin Principal              ▼]   │
  │                                      │
  │ Vers                                 │
  │ [Dépôt 2                       ▼]   │
  │                                      │
  │ Produit                              │
  │ [Rechercher un produit...]           │
  │ ↓ Coca Cola 1.5L          CC1500    │
  │   Huile d'olive 1L        ART001    │
  │   Farine                  FAR001     │
  │                                      │
  │ (après sélection)                    │
  │ ┌─────────────────────────────────┐ │
  │ │ Huile d'olive 1L              │ │
  │ │ SKU : ART001                  │ │
  │ │ Stock dispo : 150 Pièce       │ │
  │ │ Quantité [20] [Pièce]         │ │
  │ │ [Supprimer]                   │ │
  │ └─────────────────────────────────┘ │
  │                                      │
  │ [+ Ajouter un produit]              │
  │                                      │
  │ [Transférer]                         │
  └──────────────────────────────────────┘
```

### Points à contrôler

- [ ] Aucun champ produit manuel (texte libre)
- [ ] Aucune ressaisie d'information déjà connue
- [ ] Quantité maximale bornée par le stock disponible
- [ ] Stock disponible visible par emplacement source
- [ ] Unité affichée et préchargée
- [ ] Carte produit, pas de ligne de tableau
- [ ] Retour à la fiche produit (si contexte connu)

---

## Scénario 3 — Cycle Vente → Déstockage (P0)

**Acteur :** AGENT
**Point de départ :** Module POS (Vente)

### Parcours attendu

```
Produit en caisse
    ↓
Facture créée
    ↓
Paiement validé
    ↓
Stock OUT automatique
    ↓
Mouvement enregistré
    ↓
Dashboard mis à jour
```

### Points à contrôler

- [ ] Conversion unité vente → unité de base correcte
- [ ] Balance stock exacte après déduction
- [ ] Mouvement OUT créé avec référence facture
- [ ] Dashboard reflète le nouveau stock

---

## Scénario 3bis — Réception fournisseur → Entrée de stock (P0)

**Acteur :** ADMIN
**Point de départ :** Fiche produit → [Entrée] ou Sidebar → Stock → Entrées

### Parcours attendu

```
Produit : Huile d'olive 1L
Stock : 45 Pièce

  [Entrée]
    ↓
  ┌──────────────────────────────────────┐
  │ Entrée de stock                      │
  │                                      │
  │ Produit                              │
  │ Huile d'olive 1L                     │
  │ SKU : ART001                         │
  │                                      │
  │ Stock actuel                         │
  │ 45 Pièce                             │
  │                                      │
  │ Emplacement                          │
  │ [Magasin Principal              ▼]   │
  │                                      │
  │ Quantité reçue                       │
  │ [24]   [Pièce]                       │
  │                                      │
  │ Notes / N° bon de livraison          │
  │ [BL-2026-0712]                       │
  │                                      │
  │ ─── Résumé ────────────────────────  │
  │ Stock actuel       45 Pièce          │
  │ Après réception    69 Pièce   (🟢)  │
  │ ───────────────────────────────────  │
  │                                      │
  │ [Valider l'entrée]                   │
  └──────────────────────────────────────┘
    ↓
  Toast succès → retour fiche produit
  Stock : 69 Pièce
```

### Points à contrôler

- [ ] Même composant / même logique qu'Initialisation (champs identiques)
- [ ] Seul le libellé change : "Entrée" vs "Initialisation"
- [ ] Aucune restriction "une seule fois" (réappro illimité)
- [ ] Stock actuel affiché
- [ ] Résumé avant/après avec couleur
- [ ] Champ "N° bon de livraison" optionnel mais visible

---

## Scénario 4 — Cycle Inventaire (P1)

**Acteur :** ADMIN
**Point de départ :** Sidebar → Stock → Inventaire

### Parcours attendu

```
Emplacement (unique → prérempli)
    ↓
  ┌────────────────────────────────────────────┐
  │ Emplacement : Magasin Principal            │
  │                                            │
  │ Produit            Attendu   Compté   Diff │
  │ Huile d'olive 1L      50      50        0  │
  │  SKU : ART001          Pièce               │
  │                                            │
  │ Farine                 30      28       -2  │
  │  SKU : FAR001          Kg                  │
  │                                            │
  │ Sucre                  20      22       +2  │
  │  SKU : SUC001          Kg                  │
  │                                            │
  │ [Soumettre l'ajustement]                   │
  └────────────────────────────────────────────┘
    ↓
  ConfirmModal
    ↓
  Stocks ajustés → retour dashboard
```

### Points à contrôler

- [ ] Emplacement prérempli si unique
- [ ] Nom produit + SKU affichés (pas d'UUID)
- [ ] Unité visible par ligne
- [ ] Delta calculé avec code couleur (🟢 + / 🔴 -)
- [ ] ConfirmModal avant validation

---

## Scénario 5 — Cycle Stockage (P1)

**Acteur :** ADMIN
**Point de départ :** Sidebar → Stock → Stockage

### Parcours attendu

```
Créer un entrepôt
    ↓
  Magasin Principal créé automatiquement (premier entrepôt)
    ↓
  Visible immédiatement dans :
    • Fiche produit (actions)
    • Initialisation (localisation par défaut)
    • Entrée (localisation par défaut)
    • Transfert (source/destination)
    • Inventaire (emplacement de comptage)
    • Dashboard (entrepôt sélectionné)
```

### Points à contrôler

- [ ] Création automatique du premier entrepôt (déjà fait backend)
- [ ] Visible et présélectionné dans TOUS les écrans de stock
- [ ] Cohérence : le même libellé "Magasin Principal" partout

---

## Scénario 6 — Navigation (P1)

**Critère :** le commerçant doit répondre en moins de 2 secondes à "Où dois-je cliquer ?".

### Structure sidebar cible

```
Stock
├── Vue du stock
├── Entrées
├── Transferts
├── Inventaire
└── Stockage
    └── Entrepôts
```

"Initialiser le stock" n'est pas dans la sidebar : c'est une action exceptionnelle,
accessible uniquement depuis la fiche produit (produit sans stock).

### Points à contrôler

- [ ] Pas de termes techniques (Causal, Location, Tree, Config, Timeline)
- [ ] Actions métier visibles en 1 clic depuis la sidebar
- [ ] Depuis la fiche produit : [Initialiser] [Entrée] [Transférer] [Voir mouvements]
- [ ] Pas d'écran intermédiaire (supprimer la redirection mouvement→transfert)

---

## Synthèse des écarts par scénario

| # | Scénario | Gravité | Écarts identifiés |
|---|----------|---------|-------------------|
| 1 | Produit → Initialisation | 🔴 P0 | UUID affiché, pas de résumé avant/après, unité non préchargée |
| 2 | Produit → Transfert | 🔴 P0 | Produit saisi manuellement, pas d'unité, pas de stock visible, tableau technique |
| 3 | Vente → Déstockage | 🔴 P0 | À vérifier bout en bout (conversion unité, balance) |
| 3b | Réapprovisionnement | 🔴 P0 | Flux inexistant aujourd'hui (IN seulement via adjustStock technique) |
| 4 | Inventaire | 🟠 P1 | Emplacement non prérempli si unique |
| 5 | Stockage | 🟠 P1 | Cohérence cross-écran à valider |
| 6 | Navigation | 🟠 P1 | Sidebar encore technique, écran intermédiaire pour transfert |

---

## Gates de gel RC1

Aucune nouvelle fonctionnalité ni modification de code tant que :

- [ ] **1.** Aucun identifiant technique visible dans les écrans métier
- [ ] **2.** Aucun workflow ne redemande une information déjà connue
- [ ] **3.** Toutes les opérations de stock utilisent l'unité de base de façon cohérente
- [ ] **4.** Tous les écrans de stock utilisent la même logique de sélection d'entrepôt/localisation
- [ ] **5.** La navigation est orientée "actions métier" et non "objets techniques"
- [ ] **6.** Chaque scénario P0 est validé de bout en bout (1, 2, 3, 3b)

---

## Prochaine étape — Phase 3.13 : UX Mockup Validation

Avant d'écrire du code, produire les maquettes finales des 4 écrans critiques :

| # | Écran | Scénario |
|---|-------|----------|
| 1 | **Initialisation de stock** | Scénario 1 |
| 2 | **Entrée / Réception de stock** | Scénario 3bis |
| 3 | **Transfert de stock** | Scénario 2 |
| 4 | **Fiche produit (bloc actions stock)** | Tous |

Format : maquettes textuelles (comme dans ce document) + validation → référence de développement.
