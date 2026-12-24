# UX Freeze v1.0

**Date :** 13 juillet 2026
**Projet :** SMP Lite (MyStocky)
**Statut :** 🎉 Validé

---

## 1. Périmètre gelé

Tous les écrans et workflows listés ci-dessous sont figés. Aucune modification de navigation, de workflow ou de comportement ne sera acceptée sans demande d'évolution (change request).

### Écrans fonctionnels

| # | Écran | Route | Rôle |
|---|-------|-------|------|
| 1 | Dashboard simplifié | `/app/dashboard` | ADMIN + AGENT |
| 2 | Fiche produit (bloc stock) | `/app/products/:productId` | ADMIN + AGENT |
| 3 | Initialisation / Entrée de stock | `/app/stock/entry?productId=` | ADMIN |
| 4 | Sortie manuelle | `/app/stock/exit?productId=` | ADMIN + AGENT |
| 5 | Transfert | `/app/stock/transfers?productId=` | ADMIN + AGENT |
| 6 | Historique des mouvements | `/app/stock/movements/:productId` | ADMIN + AGENT |
| 7 | Dashboard stock admin | `/app/stock/dashboard` | ADMIN + AGENT |
| 8 | Comptage d'inventaire | `/app/stock/counts` | ADMIN |
| 9 | Liste entrepôts | `/app/stock/warehouses` | ADMIN |
| 10 | Formulaire entrepôt | `/app/stock/warehouses/new` / `/:id` | ADMIN |
| 11 | Arborescence emplacements | `/app/stock/locations-tree` | ADMIN |
| 12 | Sidebar + Topbar (shell) | — | ADMIN + AGENT |

### Navigation

- **ADMIN :** Dashboard → Catalogue → Stock (Dashboard, Entrée, Transfert, Inventaire, Historique) → Ventes → Clients → Administration (Utilisateurs, Licence, Paramètres, Entrepôts)
- **AGENT :** Dashboard → Catalogue (Produits) → Stock (Dashboard) → Ventes (Factures)

---

## 2. Règles métier validées

### États produit

```
CREATED        → CRÉÉ (stock ≤ 0, jamais initialisé)
IN_STOCK       → EN STOCK (stock > 0, au-dessus du seuil d'alerte)
LOW_STOCK      → STOCK FAIBLE (stock > 0, ≤ seuil d'alerte)
OUT_OF_STOCK   → RUPTURE (stock ≤ 0, déjà initialisé)
ARCHIVED       → ARCHIVÉ (active === false)
```

### Actions par état

| État | Init | Entrée | Sortie | Transfert | Inventaire |
|------|------|--------|--------|-----------|------------|
| CRÉÉ | ✅ ADMIN | ❌ | ❌ | ❌ | ✅ ADMIN |
| EN STOCK | ❌ | ✅ ADMIN | ✅ | ✅ | ✅ ADMIN |
| STOCK FAIBLE | ❌ | ✅ ADMIN | ✅ | ✅ | ✅ ADMIN |
| RUPTURE | ❌ | ✅ ADMIN | ❌ | ❌ | ✅ ADMIN |
| ARCHIVÉ | ❌ | ❌ | ❌ | ❌ | ❌ |

### Couleurs métier

| Opération | Couleur | Variable CSS |
|-----------|---------|-------------|
| Initialisation | Violet | `--smp-violet` |
| Entrée | Vert | `--smp-success` |
| Sortie | Rouge | `--smp-danger` |
| Transfert | Orange | `--smp-warning` |
| Inventaire | Bleu | `--smp-primary` |

### Permissions

- **ADMIN :** Crée des produits, ajuste le stock (entrée/init/inventaire), consulte tout
- **AGENT :** Vend, transfère, sort (`SORTIE`), ne peut jamais augmenter le stock
- Les routes sont protégées par `roleGuard(['ADMIN'])` ou `roleGuard(['ADMIN', 'AGENT'])`
- Les boutons d'action sur la fiche produit doublent la vérification au niveau composant

### Flux de transfert

- Le bouton "Transférer" sur la fiche produit ouvre `/app/stock/transfers?productId=` (formulaire)
- Route ouverte ADMIN + AGENT
- Soumission orange, Résumé multi-lignes

### Flux RUPTURE → Entrée

- Le query param `operation=init|entry` est passé depuis la fiche produit
- La page d'entrée le priorise sur le fallback `stockBefore > 0`
- RUPTURE → restock = vert (Entrée), pas violet (Initialisation)

---

## 3. Conventions UX

### Composant Résumé (`StockResumeComponent`)

- Mode simple : `Avant → Variation → Après` (entrée, sortie, init)
- Mode multi-lignes : par emplacement `avant → après` + delta (transfert)
- `tone` accepte : `'violet' | 'green' | 'red' | 'orange' | 'blue'`

### Messages utilisateur

- Succès : `ToastService.success()` (toast)
- Erreur : `ErrorStateComponent` (bannière avec retry)
- Chargement : `SkeletonListComponent`
- Vide : `EmptyStateComponent`

### Badges d'état (fiche produit)

| État | Clé i18n | Traduction FR |
|------|----------|--------------|
| CRÉÉ | `products.detail.status_created` | CRÉÉ |
| EN STOCK | `products.detail.status_active` | Produit actif |
| STOCK FAIBLE | `products.detail.status_lowstock` | Stock faible |
| RUPTURE | `products.detail.status_out_of_stock` | Rupture stock |
| ARCHIVÉ | `products.detail.status_archived` | Archivé |

### Timelines (historique)

- Regroupement par jour : Aujourd'hui / Hier / date
- Pills colorées par type de mouvement
- Quantité avec signe (+/-)
- Temps relatif (À l'instant / X min / Xh / Xj)
- Pagination par append (bouton "Charger plus")

---

## 4. Décisions d'architecture

| Décision | Valeur |
|----------|--------|
| Routes d'opération stock | Query param `?productId=` (pas path param) |
| Route historique produit | Path param `/:productId` |
| Aucun UUID affiché | Les identifiants techniques ne sont jamais exposés |
| Contexte produit préservé | Navigation depuis la fiche produit vers opérations |
| Composant Résumé partagé | `StockResumeComponent` pour toutes les opérations |
| Motifs de sortie hardcodés | `CASSE`, `PERIME`, `CONSOMMATION_INTERNE`, `DON`, `PERTE`, `AUTRE` |
| Palette couleurs par mouvement | 🟣 init, 🟢 entry, 🔴 exit/sortie/vente, 🟠 transfer, 🔵 inventory |
| Deux systèmes boutons coexistants | `button[smpButton]` + `.smp-action-*` classes (harmonisation reportée) |
| Pas d'accordéon sidebar | Navigation plate pour tous les rôles (évolution reportée) |
| i18n | `@ngx-translate/core`, 3 locales (FR/EN/AR), RTL supporté |

---

## 5. Hors périmètre (évolutions futures)

- **Accordéon sidebar** : transformation des groupes parents/enfants en navigation repliable
- **Harmonisation Design System** : unification des boutons, tokens, radius, spacing
- **Système d'icônes unifié** : suppression des doublons SVG, icône WH, CL/USR distincts
- **Couleurs métier** : transfert en orange partout, MOVEMENT_CFG en classes CSS
- **Breadcrumb** : fil d'Ariane navigable
- **Menu utilisateur** : dropdown avatar dans la topbar
- **Permissions refactor** : `availableActions(state)` centralisé
- **Notifications** : alertes stock bas / réapprovisionnement

---

## 6. Métriques de validation

| Métrique | Valeur |
|----------|--------|
| Tests unitaires | 128 / 128 ✅ |
| Build production | ✅ (802 kB raw, 204 kB gzip) |
| Build warnings | 0 |
| Langues | FR, EN, AR |
| Clés i18n | ~4 600 par locale |
| Composants audités | 54 fichiers |
| Correctifs appliqués | Lots 1-3 (18 fichiers modifiés) |

---

## 7. Signatures

**Validé par :** Audit UX Consistency Final, 13 juillet 2026

**Prochaine étape recommandée :** Phase 4.0 — Design System Harmonization (chantier distinct, sans impact fonctionnel)

---

## 8. UX/UI v1.0 — FINAL FREEZE (10 août 2026)

```
UX/UI v1.0 — FINAL FREEZE

P0 = 0
P1 = 0

Les écarts P2/P3 identifiés par L7 sont acceptés comme
dettes hors blocage et ne font pas partie de l'implémentation
UX/UI v1.0.

Aucune correction opportuniste post-freeze.

P2 :
- settings/settings/printer : roleGuard manquant en accès direct AGENT
- resetSetup() : confirmation destructive absente
- invoice-history.canPay() : code mort / logique obsolète

P3 :
- ~140 références i18n historiques absentes des locales,
  préexistantes au chantier.

Validation :
- Contract UX/UI v1.0 conforme
- ADMIN/AGENT conforme
- C16 global conforme
- Location context conforme
- 223/223 tests
- build OK
- aucune régression S11.3
```

**Borne finale :** chantier « UX/UI Ergonomie & Sécurité Métier v1.0 » — **CLOSED 🔒**

- L1 → L7 terminés ; P0 = **0** ; P1 = **0**
- Contrat UX/UI v1.0 respecté ; **223/223** tests ; build OK
- Aucune modification backend ; aucun impact S11.4/S11.4-J
- P2/P3 explicitement reportés (voir tableau ci-dessus), à traiter dans des chantiers indépendants commençant par leur propre RECON

| Écart | Priorité | Décision |
|-------|---------:|----------|
| `settings` / `settings/printer` sans `roleGuard` (accès direct AGENT) | P2 | Documenter — futur lot sécurité |
| `resetSetup()` sans confirmation destructive | P2 | Documenter — futur lot UX dangereux |
| `invoice-history.canPay()` mort + sémantique obsolète | P2 | Documenter — nettoyage futur |
| ~140 clés i18n absentes des locales (préexistant) | P3 | Documenter — dette préexistante |
