# SMP Lite 1.0 — Release Checklist

> Référentiel unique de validation pour le passage de Release Candidate à SMP Lite 1.0.
> Tout critère non rempli bloque la promotion en production.

---

## 1. Validation Technique

### 1.1 Backend — Spring Boot embarqué

| Critère | Statut | Remarque |
|---|---|---|
| Backend 818 tests verts + frontend 118 tests verts | ☐ | |
| Zéro warning au build | ☐ | |
| API REST documentée (endpoints Stock uniquement) | ☐ | |
| JWT secret généré au premier lancement | ☐ | `main.cjs` génère `jwt-secret` |
| Port dynamique (fallback 8080→8090) | ☐ | `main.cjs:findAvailablePort()` |
| Shutdown graceux (POST /api/shutdown) | ☐ | `main.cjs:before-quit` |
| JVM : Xmx256m, G1GC, StringDeduplication | ☐ | `main.cjs:startBackend()` |
| SQLite WAL mode activé | ☐ | |
| Idempotency-Key côté backend validée | ☐ | |

### 1.2 Frontend — Angular 17.3 + Ionic 8.8

| Critère | Statut | Remarque |
|---|---|---|
| 128 tests verts | ☐ | |
| 0 warning build production | ☐ | |
| Bundle initial < 1 MB (203 kB gzip) | ✅ | 801 kB raw / 203 kB gzip |
| Tous les composants en `OnPush` | ✅ | |
| Tous les `@for` ont un `track` | ✅ | 10/10 dans le domaine Stock |
| `effect()` sans filtre coûteux | ✅ | |
| `computed()` sans boucle sur grands volumes | ✅ | Données Stock = petits ensembles |
| i18n : fr / en / ar cohérents | ✅ | |
| Routes protégées par `roleGuard` | ✅ | 13 routes Stock couvertes |
| Signals partout, pas de ZoneJS leaks | ✅ | `takeUntilDestroyed` sur tous les subscribe |
| `features/inventory/` supprimé | ✅ | |

### 1.3 Electron — Main Process

| Critère | Statut | Remarque |
|---|---|---|
| `contextIsolation: true` | ✅ | `main.cjs:423` |
| `nodeIntegration: false` | ✅ | `main.cjs:424` |
| `sandbox: true` | ✅ | `main.cjs:425` |
| `webSecurity: true` | ✅ | `main.cjs:426` |
| `preload.cjs` exposé sélectivement | ✅ | 27 méthodes, pas de `window.require` |
| Barcode scanner (keystroke burst) | ✅ | `main.cjs:444-462` |
| Outro animation avant fermeture | ✅ | `main.cjs:466-475` |
| Auto-updater configuré | ✅ | `auto-updater.cjs` |
| Single instance lock | ✅ | `main.cjs:42-45` |
| Machine ID pour licence | ✅ | `main.cjs:219-227` |

### 1.4 Offline Queue

| Critère | Statut | Remarque |
|---|---|---|
| Intercepteur HTTP capture les mutations POST/PUT/PATCH/DELETE | ✅ | `offline-queue.interceptor.ts` |
| Login/Setup/Licence exclus (synchrone requis) | ✅ | |
| Headers auth préservés dans la file | ✅ | |
| Queue persistée en JSONL par jour | ✅ | `queue/YYYY-MM-DD.jsonl` |
| Backoff : 30s → 2min → 5min → 15min → 30min | ✅ | `queue-manager.cjs` |
| Max 10 retries → archive | ✅ | |
| Poison messages (4xx) → archive | ✅ | |
| TTL 30 jours → purge automatique | ✅ | `purgeStale()` au démarrage |
| Replay automatique piloté par état (IDLE/WAITING/REPLAYING) | ✅ | `QueueSyncEngine` |
| Événement QUEUE_CHANGED déclenche le sync | ✅ | `EventEmitter` |
| Replay avec vérification santé avant chaque entrée | ✅ | |
| Idempotency-Key transmise au backend | ✅ | |
| SyncStatusComponent visible dans les pages Stock | ✅ | Dashboard, Warehouse, Transfer, Count |
| Métriques exposées (pending, retrying, poisoned, archived) | ✅ | `queue-manager.metrics()` |
| Admin-queue page avec KPIs complets | ✅ | |
| Archive consultable depuis l'UI | ✅ | `getQueueArchiveList()` |

### 1.5 Sécurité

| Critère | Statut | Remarque |
|---|---|---|
| JWT secret persistant au premier lancement | ✅ | |
| Authentification requise pour toute route /api/ | ✅ | |
| Intercepteur auth ajoute Bearer token | ✅ | `auth.interceptor.ts` |
| Intercepteur licence vérifie licence active | ✅ | `license.interceptor.ts` |
| Aucun secret dans le bundle frontend | ✅ | |
| CSP headers dans le package Electron | ☐ | À configurer dans `main.cjs` |

---

## 2. Performance

### 2.1 Temps de démarrage (objectifs)

| Scénario | Cible | Mesuré |
|---|---|---|
| Cold start (premier lancement après install) | < 8 s | ☐ |
| Warm start (lancement normal) | < 4 s | ☐ |
| Backend Spring Boot ready | < 5 s | ☐ |
| Angular chargé + rendu initial | < 2 s | ☐ |
| Queue replay (1000 entrées) | < 30 s | ☐ |

### 2.2 Mémoire (objectifs)

| Processus | Cible | Mesuré |
|---|---|---|
| Electron (Angular + renderer) | < 150 MB | ☐ |
| JVM (Spring Boot + SQLite) | < 256 MB | ☐ |
| Memory-mapped SQLite | < 50 MB | ☐ |
| **Total RAM** | **< 450 MB** | ☐ |

### 2.3 Volume de données (objectifs)

| Métrique | Seuil | Testé |
|---|---|---|
| Produits chargeables sans latence | 5 000 | ☐ |
| Balances de stock sans ralentissement | 10 000 | ☐ |
| Mouvements historiques sans freeze UI | 50 000 | ☐ |
| Location Tree expansible sans lag | 300 nœuds | ☐ |
| Création de 100 ventes offline sans perte | 100 | ☐ |

---

## 3. Tests Fonctionnels

### 3.1 Scénario nominal — Vente

```text
[ ] 1. Créer un produit (code, libellé, prix)
[ ] 2. Créer un entrepôt + emplacement
[ ] 3. Approvisionner le stock (quantité = 100)
[ ] 4. Créer une vente (quantité = 3)
[ ] 5. Vérifier le stock après vente (quantité = 97)
[ ] 6. Imprimer le ticket (si imprimante configurée)
```

### 3.2 Scénario nominal — Transfert

```text
[ ] 1. Créer 2 emplacements (A et B)
[ ] 2. Mettre 50 unités en A
[ ] 3. Transférer 10 unités de A vers B
[ ] 4. Vérifier : A = 40, B = 10
```

### 3.3 Scénario nominal — Inventaire

```text
[ ] 1. Sélectionner un emplacement
[ ] 2. Compter : quantité attendue 50, quantité réelle 47
[ ] 3. Valider l'ajustement
[ ] 4. Vérifier : stock = 47
```

### 3.4 Scénario offline complet

```text
[ ] 1. Installation vierge
[ ] 2. Créer 200 produits
[ ] 3. Backend OFF (kill java.exe)
[ ] 4. Créer 100 ventes, 30 transferts, 20 inventaires
[ ] 5. Fermer brutalement l'application (kill electron.exe)
[ ] 6. Redémarrer l'application
[ ] 7. Backend revient automatiquement
[ ] 8. Queue replay automatique
[ ] 9. Vérifier : tout synchronisé, aucune perte, aucune duplication
```

### 3.5 Crash recovery pendant replay

```text
[ ] 1. Backend ON
[ ] 2. Créer 500 mutations offline
[ ] 3. Backend OFF
[ ] 4. Redémarrer backend
[ ] 5. Pendant le replay : kill java.exe
[ ] 6. Redémarrer
[ ] 7. Le replay reprend
[ ] 8. Vérifier : aucune duplication (grâce à Idempotency-Key)
```

### 3.6 Migration upgrade

```text
[ ] 1. Base de données SMP Lite 0.9 (ou version précédente)
[ ] 2. Installer SMP Lite 1.0 par dessus
[ ] 3. Vérifier que la base est migrée
[ ] 4. Vérifier que les données sont intactes
```

### 3.7 Sauvegarde / Restauration SQLite

```text
[ ] 1. Exporter la base (.db)
[ ] 2. Supprimer la base
[ ] 3. Restaurer depuis l'export
[ ] 4. Vérifier l'intégrité des données
[ ] 5. Tester avec une base corrompue : l'application refuse de démarrer
[ ] 6. Restaurer → l'application repart normalement
```

---

## 4. Packaging

### 4.1 Installateur NSIS

| Critère | Statut | Remarque |
|---|---|---|
| Installation dans `Program Files` | ☐ | |
| Installation utilisateur non admin | ☐ | |
| Création dossier `%APPDATA%/smp-lite` | ☐ | |
| Création SQLite à froid | ☐ | |
| Création Queue + Logs | ☐ | |
| Icône application | ☐ | |
| Association de protocole `smp://` | ☐ | |
| Désinstallation complète | ☐ | |
| Réinstallation sans conflit | ☐ | |

### 4.2 Mise à jour

| Critère | Statut | Remarque |
|---|---|---|
| Auto-updater fonctionnel | ☐ | |
| Mise à jour sans perte de données | ☐ | |
| Rollback possible | ☐ | |
| Notification UI de mise à jour disponible | ☐ | |

---

## 5. Qualité

| Critère | Seuil | Actuel |
|---|---|---|
| Tests backend | 818 / 818 | |
| Tests frontend | 118 / 118 | |
| Build warnings backend | 0 | |
| Build warnings frontend | 0 | |
| Coverage backend (minimal) | > 60 % | |
| Pas de TODO/FIXME dans le code livré | 0 | |
| Documentation technique à jour | ☐ | |
| CHANGELOG.md à jour | ☐ | |

---

## 6. Définition de « Prêt pour la Production »

SMP Lite est considéré **prêt pour la production** (Release Candidate → Release) quand :

### Bloquants (must-have)

1. **Tous les tests backend et frontend au vert** (818 + 118)
2. **Aucun warning de build** (backend + frontend)
3. **Installation fraîche fonctionnelle** sur Windows 10 et 11 (admin + non-admin)
4. **Scénario offline complet validé** (200 produits, 100 ventes offline, crash, recovery)
5. **Aucune perte de donnée** détectée dans les tests offline
6. **Crash recovery** pendant replay validé
7. **Bundle frontend < 1 MB** (203 kB gzip actuel — déjà ✅)
8. **RAM totale < 450 MB** en utilisation normale
9. **Cold start < 8 s**
10. **Désinstallation complète** sans fichier résiduel

### Souhaitables (nice-to-have)

1. Auto-updater validé
2. Sauvegarde / restauration SQLite validée
3. Upgrade depuis version précédente validé
4. Couverture backend > 60 %

### Exclus du périmètre V1

Les fonctionnalités suivantes sont **explicitement exclues** de SMP Lite 1.0 et remises à une version 2.x :

| Fonctionnalité | Version cible |
|---|---|
| Réservations de stock avancées | 2.x |
| Multi-magasin temps réel | 2.x |
| Synchronisation Cloud | 2.x |
| Drag & Drop de l'arbre des emplacements | 2.x |
| Batch / Lot / Série | 2.x |
| Gestion des palettes | 2.x |
| Emplacements dynamiques | 2.x |
| Préparation de commandes (Picking) | 2.x |
| Multi-entrepôts distribués | 2.x |

---

## 7. Procédure de Release

```text
1. [ ] Exécuter la checklist complète
2. [ ] Corriger tout critère non rempli
3. [ ] Geler le code (pas de nouveau commit feature)
4. [ ] Créer le tag : git tag -a v1.0.0 -m "SMP Lite 1.0.0"
5. [ ] Builder le package NSIS
6. [ ] Signer l'installateur (Authenticode)
7. [ ] Publier sur le canal de distribution
8. [ ] Mettre à jour le CHANGELOG.md
9. [ ] Communiquer la release
```

---

## 8. Signature

| Rôle | Nom | Date | Signature |
|---|---|---|---|
| Développeur | | | |
| QA | | | |
| Décision GO/NOGO | | | |
