# Audit UX du module Stock — SMP Lite 1.0 RC1

> Produit le : 2026-07-13
> Base : code livré à `447ef8b1` (Phase 3.11 terminée, tous les P0 fermés)
> Principe : **aucune modification de code avant validation de ce document et du workflow associé.**

---

## Périmètre

Écrans du module Stock accessibles depuis la sidebar ADMIN et AGENT :

| Écran                       | Route                                               | Rôles     |
| --------------------------- | --------------------------------------------------- | --------- |
| État du stock (Dashboard)   | `/app/stock/dashboard`                              | ADMIN+AGT |
| Stock info (vue détaillée)  | `/app/stock/info`                                   | ADMIN+AGT |
| Initialisation stock        | `/app/stock/movements/:productId?operation=INIT`    | ADMIN     |
| Transfert                   | `/app/stock/transfers`                              | ADMIN+AGT |
| Inventaire                  | `/app/stock/counts`                                 | ADMIN     |
| Entrepôts (warehouses)      | `/app/stock/warehouses`                             | ADMIN     |
| Arbre des emplacements      | `/app/stock/locations-tree`                         | ADMIN     |
| Mouvements (timeline)       | `/app/causal/timeline`                              | ADMIN+AGT |

---

## Grille de notation

| Symbole | Gravité      | Définition                                                    |
| ------- | ------------ | ------------------------------------------------------------- |
| 🔴      | Critique     | Bloquant métier. Un commerçant ne peut pas utiliser l'écran.  |
| 🟠      | Important    | Frein à l'adoption. Perte de temps ou confusion.              |
| 🟡      | Moyen        | Amélioration souhaitable. Impact faible sur le flux.          |
| ⚪      | Information  | Constat sans impact immédiat.                                 |

---

## Écran 1 — Initialisation Stock

**Route :** `/app/stock/movements/:productId?operation=INITIALIZATION`

### Rendu actuel (résumé)

```
Product                   <-- UUID b6b7a8cc-4d0d-4fab-...
Location                  <-- select avec codes techniques
Quantity                  <-- input nombre
Unit                      <-- input texte libre (placeholder "piece")
Notes                     <-- input texte
[Confirm]
```

| # | Écart                                              | Gravité | Recommandation                                                                 |
|---|----------------------------------------------------|---------|-------------------------------------------------------------------------------|
| 1 | **UUID affiché comme identifiant produit**          | 🔴      | Afficher `Nom produit` + `SKU : XXXX` + `Code-barres : XXXX`. L'UUID reste interne. |
| 2 | **Unité en texte libre, non préchargée**           | 🟠      | Précharger `baseUnit` depuis le produit (pièce/kg/litre/mètre). Lecture seule ou select verrouillé. |
| 3 | **Emplacement obligatoire même s'il est unique**   | 🟠      | S'il n'existe qu'un seul emplacement actif, le présélectionner et masquer le champ.        |
| 4 | **Quantité sans indication d'unité visuelle**      | 🟡      | Afficher l'unité à côté du champ quantité (ex: `125` `Pièce`).                |
| 5 | **Libellé "Location" non métier**                  | 🟡      | Remplacer par "Emplacement" avec `Entrepôt` / `Magasin` comme en-tête de groupe.         |
| 6 | **Aucun lien retour vers la fiche produit**        | 🟡      | Ajouter un bouton "Retour à la fiche produit".                                |

---

## Écran 2 — Transfert

**Route :** `/app/stock/transfers` et `/app/stock/transfers?productId=...`

### Rendu actuel (résumé)

```
Source Location           <-- select codes techniques
Destination Location      <-- select codes techniques

Items to Transfer     [+ Add Item]

Product ID                <-- input texte libre "e.g. prod-123"
Quantity                  <-- input nombre

[Execute Transfer]
```

| # | Écart                                                | Gravité | Recommandation                                                               |
|---|------------------------------------------------------|---------|-----------------------------------------------------------------------------|
| 1 | **Produit saisi manuellement (texte libre)**          | 🔴      | Remplacer par un sélecteur de produits (recherche + autocomplétion).         |
| 2 | **Aucune information produit affichée**               | 🔴      | Afficher nom + SKU + unité pour chaque ligne.                               |
| 3 | **Pas de champ unité par ligne**                      | 🔴      | Ajouter l'unité (préchargée depuis `baseUnit` du produit).                  |
| 4 | **Workflow en 3 clics depuis la fiche produit**       | 🟠      | Si `?productId=` est présent, afficher le produit directement sans ligne vide. |
| 5 | **Tableau technique vs carte métier**                 | 🟠      | Remplacer la table par des cartes produit avec image et infos claires.      |
| 6 | **Libellés "Source Location" / "Destination Location"** | 🟡    | "Depuis" / "Vers" avec noms d'emplacements compréhensibles.                 |
| 7 | **Pas d'aperçu du stock source avant transfert**      | 🟡      | Afficher le stock disponible du produit à l'emplacement source.             |
| 8 | **Quantité sans unité visible**                       | 🟡      | Afficher l'unité à côté de la quantité (ex: `12` `Pièce`).                  |

---

## Écran 3 — Inventaire (Count)

**Route :** `/app/stock/counts`

### Rendu actuel (résumé)

```
Location                  <-- select codes techniques

Product         Expected    Counted    Diff
SKU-001         50          50         0
```

| # | Écart                                                | Gravité | Recommandation                                                               |
|---|------------------------------------------------------|---------|-----------------------------------------------------------------------------|
| 1 | **Emplacement sélectionné manuellement**              | 🟡      | Si un seul emplacement, présélectionner et masquer.                         |
| 2 | **Affichage SKU ou UUID selon les données**           | 🟡      | Toujours afficher Nom + SKU. Ne jamais montrer d'UUID.                     |
| 3 | **Pas de confirmation unité visible par ligne**       | ⚪      | L'unité est déjà affichée (`{{ line.unit }}`). Correct.                     |
| 4 | **Comptage sans scanner**                             | ⚪      | Hors scope V1.0.                                                            |

---

## Écran 4 — Dashboard Stock

**Route :** `/app/stock/dashboard`

| # | Écart                                                | Gravité | Recommandation                                                               |
|---|------------------------------------------------------|---------|-----------------------------------------------------------------------------|
| 1 | **"units" en dur dans le template**                   | 🟡      | Remplacer par une valeur dynamique ou retirer.                              |
| 2 | **Double sélection (entrepôt puis emplacement)**      | ⚪      | Cohérent avec la hiérarchie. Pas de modification.                           |

---

## Écran 5 — Stock Info

**Route :** `/app/stock/info`

| # | Écart                                                | Gravité | Recommandation                                                               |
|---|------------------------------------------------------|---------|-----------------------------------------------------------------------------|
| 1 | **Aucun accès direct aux actions stock**              | 🟡      | Ajouter des boutons d'action rapide (Init, Transfert, Inventaire).          |
| 2 | **Tableau des mouvements technique**                  | ⚪      | Correct pour un écran d'analyse. Pas de modification.                       |

---

## Écran 6 — Entrepôts (Warehouses)

**Route :** `/app/stock/warehouses`

| # | Écart                                                | Gravité | Recommandation                                                               |
|---|------------------------------------------------------|---------|-----------------------------------------------------------------------------|
| 1 | **Écran purement technique réservé ADMIN**            | ⚪      | Conforme au périmètre. Pas de modification.                                 |

---

## Écran 7 — Arbre des emplacements

**Route :** `/app/stock/locations-tree`

| # | Écart                                                | Gravité | Recommandation                                                               |
|---|------------------------------------------------------|---------|-----------------------------------------------------------------------------|
| 1 | **Non visible dans la sidebar (retiré en P1)**        | ⚪      | Déjà corrigé. Route existe mais navigation masquée.                         |

---

## Écran 8 — Timeline des mouvements

**Route :** `/app/causal/timeline`

| # | Écart                                                | Gravité | Recommandation                                                               |
|---|------------------------------------------------------|---------|-----------------------------------------------------------------------------|
| 1 | **Module Causal vs attente métier simple**            | 🟡      | Pour V1.0, un tableau chronologique simple suffirait. Le module Causal est surdimensionné. |
| 2 | **Libellé "Causal" incompréhensible pour un commerçant** | 🟡    | Renommer l'entrée de navigation en "Mouvements" ou "Historique stock".      |

---

## Navigation globale

| # | Écart                                                | Gravité | Recommandation                                                               |
|---|------------------------------------------------------|---------|-----------------------------------------------------------------------------|
| 1 | **Transfert depuis fiche produit : 2 écrans au lieu d'un** | 🟠 | Depuis `product-detail`, cliquer "Transfer" → `/app/stock/movements/:id` (écran intermédiaire) → lien vers transfer page. Remplacer par un lien direct vers `/app/stock/transfers?productId=:id`. |
| 2 | **Initialisation depuis fiche produit : 1 écran mais UUID affiché** | 🟠 | Le mouvement direct est correct, mais l'écran manque d'informations produit. |
| 3 | **Module Causal dans sidebar**                        | 🟡      | Remplacer "Mouvements" (pointant vers Causal) par un lien direct vers `/app/stock/info` avec filtre mouvements. |
| 4 | **Pas de page "Stockage" dans la sidebar ADMIN**      | 🟡      | La section "Stockage" prévue en P1 (sidebar) n'affiche que les entrepôts. Cohérent avec V1.0. |

---

## Synthèse

| Gravité | Total | Dont bloquant RC1 |
| ------- | ----- | ----------------- |
| 🔴      | 5     | 5                 |
| 🟠      | 7     | 0 (fortement conseillés) |
| 🟡      | 10    | 0                 |
| ⚪      | 5     | 0                 |

### 🔴 Bloquants

1. **Initialisation : UUID affiché** — le commerçant voit un identifiant technique sans valeur
2. **Transfert : produit saisi manuellement** — impossible à utiliser en l'état
3. **Transfert : aucune information produit visible** — lignes sans nom, SKU, unité
4. **Transfert : pas d'unité** — la quantité est un nombre sans contexte
5. **Transfert : tableau technique** — pas adapté au workflow métier (carte + sélecteur)

### Décision requise

Avant toute modification :

1. Valider ce diagnostic écart par écart
2. Lire et valider le document `STOCK_WORKFLOW_UX.md` qui décrit les parcours utilisateur complets
3. Prioriser les corrections en fonction de la campagne validation RC1
