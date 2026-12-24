# Campagne 2 — Flux métier

> Parcours réel d'un commerçant : création → stock → vente → reporting.

---

## TC-BIZ-01 — Création société

| Étape | Action | Attendu | Résultat |
|-------|--------|---------|----------|
| 1 | Lancer SMP Lite | Écran de configuration (wizard) | ☐ |
| 2 | Renseigner nom société, pays, devise | Champs valides | ☐ |
| 3 | Valider | Compte admin créé | ☐ |
| 4 | Se connecter | Dashboard admin | ☐ |

**Résultat :** ✅ / ❌

---

## TC-BIZ-02 — Création Warehouse

| Étape | Action | Attendu | Résultat |
|-------|--------|---------|----------|
| 1 | Menu → Stock → Warehouses | Liste vide | ☐ |
| 2 | Cliquer "Nouveau Warehouse" | Formulaire | ☐ |
| 3 | Saisir code + nom | Validation passe | ☐ |
| 4 | Enregistrer | Warehouse apparaît dans la liste | ☐ |
| 5 | Modifier le nom | Édition fonctionnelle | ☐ |
| 6 | Supprimer (si possible) | Suppression confirmée | ☐ |

**Résultat :** ✅ / ❌

---

## TC-BIZ-03 — Création emplacements

| Étape | Action | Attendu | Résultat |
|-------|--------|---------|----------|
| 1 | Menu → Stock → Location Tree | Arbre vide | ☐ |
| 2 | Créer "Réserve" (type WAREHOUSE) | Nœud créé | ☐ |
| 3 | Créer "Rayon A" sous Réserve (type ZONE) | Hiérarchie visible | ☐ |
| 4 | Créer "Étagère A1" sous Rayon A (type SHELF) | 3 niveaux | ☐ |
| 5 | Créer "Rayon B" sous Réserve | Second nœud | ☐ |
| 6 | Naviguer l'arbre | Expand/collapse fluide | ☐ |

**Résultat :** ✅ / ❌

---

## TC-BIZ-04 — Création produits

| Étape | Action | Attendu | Résultat |
|-------|--------|---------|----------|
| 1 | Menu → Products | Liste vide | ☐ |
| 2 | Créer 5 produits avec SKU, libellé, prix | 5 lignes liste | ☐ |
| 3 | Rechercher par SKU | Résultat immédiat | ☐ |
| 4 | Rechercher par libellé | Résultat immédiat | ☐ |
| 5 | Modifier prix | Mise à jour persistée | ☐ |

**Résultat :** ✅ / ❌

---

## TC-BIZ-05 — Entrée de stock

| Étape | Action | Attendu | Résultat |
|-------|--------|---------|----------|
| 1 | Menu → Stock → Info Stock | Écran avec warehouse | ☐ |
| 2 | Sélectionner emplacement "Rayon A" | Stock = 0 | ☐ |
| 3 | Ajouter 100 unités Produit 1 | Stock = 100 | ☐ |
| 4 | Ajouter 50 unités Produit 2 | Stock = 50 | ☐ |
| 5 | Vérifier Dashboard | KPI stock = 150 | ☐ |

**Résultat :** ✅ / ❌

---

## TC-BIZ-06 — Transfert

| Étape | Action | Attendu | Résultat |
|-------|--------|---------|----------|
| 1 | Menu → Stock → Transfer | Formulaire | ☐ |
| 2 | Source = Rayon A, Destination = Étagère A1 | Sélecteurs OK | ☐ |
| 3 | Produit 1, Quantité = 10 | Ligne ajoutée | ☐ |
| 4 | Valider | Toast succès | ☐ |
| 5 | Vérifier Rayon A | Stock = 90 | ☐ |
| 6 | Vérifier Étagère A1 | Stock = 10 | ☐ |

**Résultat :** ✅ / ❌

---

## TC-BIZ-07 — Inventaire

| Étape | Action | Attendu | Résultat |
|-------|--------|---------|----------|
| 1 | Menu → Stock → Inventory Count | Formulaire | ☐ |
| 2 | Sélectionner Rayon A | Lignes = (P1:90, P2:50) | ☐ |
| 3 | Saisir P1 = 88, P2 = 50 | Écart = -2 pour P1 | ☐ |
| 4 | Valider | Toast succès + modal confirm | ☐ |
| 5 | Vérifier Rayon A | Stock P1 = 88 | ☐ |

**Résultat :** ✅ / ❌

---

## TC-BIZ-08 — Vente

| Étape | Action | Attendu | Résultat |
|-------|--------|---------|----------|
| 1 | Menu → Ventes → Nouvelle vente | Écran de vente | ☐ |
| 2 | Scanner/rechercher Produit 1 | Ajouté au panier | ☐ |
| 3 | Quantité = 3 | Total calculé | ☐ |
| 4 | Valider la vente | Ticket imprimé (si imprimante) | ☐ |
| 5 | Vérifier stock P1 | 88 - 3 = 85 | ☐ |

**Résultat :** ✅ / ❌

---

## TC-BIZ-09 — Dashboard

| Étape | Action | Attendu | Résultat |
|-------|--------|---------|----------|
| 1 | Menu → Dashboard | Widgets visibles | ☐ |
| 2 | Vérifier KPIs | Stock total = correct | ☐ |
| 3 | Vérifier graphiques | Données cohérentes | ☐ |
| 4 | Changer période | Filtre fonctionnel | ☐ |

**Résultat :** ✅ / ❌

---

## TC-BIZ-10 — Rapports

| Étape | Action | Attendu | Résultat |
|-------|--------|---------|----------|
| 1 | Menu → Rapports | Liste des rapports | ☐ |
| 2 | Générer rapport stock | PDF/export fonctionnel | ☐ |
| 3 | Générer rapport ventes | Données exactes | ☐ |
| 4 | Vérifier historique mouvements | Toutes les opérations listées | ☐ |

**Résultat :** ✅ / ❌

---

## Synthèse Campagne 2

| Test | Statut |
|------|--------|
| TC-BIZ-01 | ☐ |
| TC-BIZ-02 | ☐ |
| TC-BIZ-03 | ☐ |
| TC-BIZ-04 | ☐ |
| TC-BIZ-05 | ☐ |
| TC-BIZ-06 | ☐ |
| TC-BIZ-07 | ☐ |
| TC-BIZ-08 | ☐ |
| TC-BIZ-09 | ☐ |
| TC-BIZ-10 | ☐ |

**Total :** ___ / 10

**Anomalies :**
