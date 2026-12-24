# RC1 Gap Analysis — Implementation vs Freeze Specification

**Date:** 13 July 2026  
**Référence:** `SMP_LITE_1.0_FUNCTIONAL_SPEC_FREEZE.md`  
**Principe:** Liste fermée de corrections. Aucun ajout fonctionnel.

---

## Conformance Matrix

| Fonction | Freeze Spec | Code actuel | Écart | Priorité |
|----------|------------|-------------|-------|----------|
| Location auto-création | Warehouse → 1 Location "Magasin Principal" | WarehouseService.create() ne crée aucune location | ❌ NON-CONFORMANT | 🔴 Haute |
| Transfer contexte produit | `?productId=` → pré-remplir TransferPage | TransferPage ignore tout query param | ❌ NON-CONFORMANT | 🔴 Haute |
| Sidebar ADMIN | Stock (État/Mouvements/Inventaire) + Admin Stockage | stock_warehouses + stock_locations_tree visibles | ⚠️ PARTIEL | 🔴 Haute |
| Sidebar AGENT | Stock (vue simplifiée) | stock_locations_tree présent pour AGENT | ⚠️ PARTIEL | 🔴 Haute |
| Unité base obligatoire | `unite_base` requis sur tout produit | ProductCreatePage n'a pas de champ unité | ❌ NON-CONFORMANT | 🟡 Moyenne |
| LocationTree navigation | Masquée, accessible via URL directe uniquement | Dans ADMIN_NAV + AGENT_NAV | ⚠️ PARTIEL | 🟡 Moyenne |
| Initialisation contexte | `productId` préchargé depuis ProductPage | ✅ CONFORMANT | — | 🟢 OK |
| ProductMovementPage route | `/app/stock/movements/:productId` | ✅ CONFORMANT | — | 🟢 OK |
| Offline | Gelé (aucun changement) | ✅ CONFORMANT | — | 🟢 OK |
| Causal bridge | `/app/causal/timeline/p/:productId` redirect | ✅ CONFORMANT | — | 🟢 OK |

---

## 🔴 Corrections obligatoires avant RC1

### 1. Location auto-création

**Situation:** `WarehouseService.create()` (backend) sauvegarde l'entité sans créer de location par défaut. Le frontend n'appelle pas non plus `LocationStore.create()` après création d'entrepôt.

**Cible (backend):** Dans `WarehouseService.create()`, après `save(warehouse)`, appeler `StockLocationAdminService.createConfiguredLocation()` pour créer une location "MAGASIN_PRINCIPAL" liée au warehouse.

**Fichiers:**
- `MyStocky_backend/.../WarehouseService.java` — ajouter appel à `StockLocationAdminService`
- `MyStocky_backend/.../StockLocationAdminService.java` — vérifier que `createConfiguredLocation()` accepte un `warehouseId`

**Critère d'acceptation:** Créer un entrepôt → 1 Location "MAGASIN PRINCIPAL" créée automatiquement → visible dans les sélecteurs de transfert.

---

### 2. Transfer contexte produit

**Situation:** Les boutons "Transférer" depuis ProductDetailPage naviguent vers `ProductMovementPage` avec `?operation=TRANSFER`, qui affiche un lien vers `/app/stock/transfers?productId=:id`. Mais `TransferPage` ignore ce query param — l'utilisateur doit ressaisir le produit manuellement.

**Cible (frontend):** Dans `TransferPage`, injecter `ActivatedRoute`, lire `productId` des query params, et pré-remplir la ligne de transfert.

**Fichiers:**
- `src/app/features/stock/pages/transfer/transfer.page.ts` — injecter `ActivatedRoute`, lire `productId` query param, charger le produit
- `src/app/features/stock/stores/transfer.store.ts` — optionnel: ajouter méthode `setProductId(productId)`

**Critère d'acceptation:** Naviguer depuis ProductDetailPage "Transférer" → TransferPage avec le produit pré-rempli.

---

### 3. Sidebar ADMIN

**Situation actuelle:**
```
Stock
 ├ stock_view (Dashboard)
 ├ stock_warehouses ← à supprimer
 ├ stock_locations_tree ← à supprimer
 ├ stock_transfers
 ├ stock_counts
 └ stock_movements
```

**Cible (freeze spec):**
```
Stock
 ├ Etat du stock (dashboard)
 ├ Mouvements (transfers + movements)
 ├ Inventaire (counts)
```

**Et dans Administration:**
```
Administration
 └ Stockage (warehouses + locations)
```

**Fichiers:**
- `src/app/core/navigation/navigation.config.ts` — restructurer ADMIN_NAV

**Critère d'acceptation:** Sidebar ADMIN = Dashboard / Catalogue / Stock (État/Mouvements/Inventaire) / Ventes / Clients / Administration (Utilisateurs/Licence/Paramètres/Stockage)

---

### 4. Sidebar AGENT

**Situation actuelle:**
```
Stock
 ├ stock_view (Dashboard)
 └ stock_locations_tree ← à supprimer
```

**Cible:** Stock → vue simplifiée = `stock_view` uniquement.

**Fichiers:**
- `src/app/core/navigation/navigation.config.ts` — retirer `stock_locations_tree` de AGENT_NAV

**Critère d'acceptation:** Sidebar AGENT = Dashboard / Catalogue / Stock (dashboard) / Ventes.

---

## 🟡 Corrections souhaitables (avant RC1 si temps)

### 5. Unité base obligatoire

**Situation:** ProductCreatePage n'a pas de champ `unite_base`. Le modèle le rend optionnel.

**Cible:** Ajouter un champ `unité de base` sur le formulaire de création produit (select: pièce, kg, litre, mètre). Le back-end valide que `unite_base` est renseigné.

**Périmètre:** Si le temps manque, mettre la validation backend uniquement (warning → valeur par défaut "pièce").

### 6. LocationTree navigation

**Situation:** `stock_locations_tree` dans ADMIN_NAV et AGENT_NAV.

**Cible:** Retirer des deux navigations. La route `/app/stock/locations-tree` reste accessible via URL directe.

**Note:** Déjà couvert par les items 3 et 4 (sidebar).

---

## 🟢 Gelé (aucun changement)

| Fonction | Justification |
|----------|---------------|
| Offline | Opérationnel, ne pas toucher |
| Causal | Maintenance mode, bridge technique conservé |
| Initialisation produit | ✅ Déjà conforme |
| ProductMovementPage | ✅ Déjà conforme |
| LocationTree "Create Location" | ✅ Déjà retiré |
| Dashboard | KPIs existants, test en validation |
| Inventaire | Workflow simple existant |

---

## Plan de correction

### Étape 1 — Sidebar (frontend, sans risque)
1. Retirer `stock_warehouses` et `stock_locations_tree` de ADMIN_NAV
2. Ajouter `stock_storage` dans Administration
3. Retirer `stock_locations_tree` de AGENT_NAV
4. #Vérifier: `ng test` -> 118/118

### Étape 2 — Location auto-création (backend)
1. `WarehouseService.create()` → après save, créer "MAGASIN_PRINCIPAL"
2. Build backend → `npm run backend:build`
3. #Vérifier: build OK

### Étape 3 — Transfer contexte (frontend)
1. Injecter `ActivatedRoute` dans `TransferPage`
2. Lire `?productId=` et pré-remplir la ligne
3. #Vérifier: `ng test` -> 118/118

### Étape 4 — Repackage
1. `npm run desktop:pack` → nouveau setup.exe
2. Postcheck SHA256

---

*Document gelé — 13 Juillet 2026 — servira de checklist pour la validation RC1*
