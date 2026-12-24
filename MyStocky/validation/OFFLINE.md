# Campagne 3 — Offline

> Valider le comportement hors ligne : queue, replay, crash recovery, idempotence.

---

## TC-OFF-01 — Queue de base

| Étape | Action | Attendu | Résultat |
|-------|--------|---------|----------|
| 1 | Application en ligne | Aucune entrée en queue | ☐ |
| 2 | Backend OFF (kill java.exe via task manager) | SyncStatus passe en orange | ☐ |
| 3 | Créer 5 ventes | Toast succès (HTTP 202) | ☐ |
| 4 | Backend ON | SyncStatus passe en vert | ☐ |
| 5 | Attendre replay automatique | Queue = 0 | ☐ |
| 6 | Vérifier les ventes | Toutes présentes côté backend | ☐ |

**Résultat :** ✅ / ❌

---

## TC-OFF-02 — Volume offline

| Étape | Action | Attendu | Résultat |
|-------|--------|---------|----------|
| 1 | Backend OFF | | ☐ |
| 2 | Créer 50 ventes (API mutation) | 50 entrées en queue | ☐ |
| 3 | Créer 10 transferts | 10 entrées en queue | ☐ |
| 4 | Créer 5 inventaires | 5 entrées en queue | ☐ |
| 5 | Vérifier queue admin | Total = 65 | ☐ |
| 6 | Backend ON | Replay démarre | ☐ |
| 7 | Attendre queue = 0 | Replay terminé | ☐ |
| 8 | Vérifier stocks | Tous les mouvements appliqués | ☐ |

**Résultat :** ✅ / ❌

---

## TC-OFF-03 — Crash pendant queue

| Étape | Action | Attendu | Résultat |
|-------|--------|---------|----------|
| 1 | Backend OFF | | ☐ |
| 2 | Créer 20 ventes | 20 en queue | ☐ |
| 3 | Fermer Electron brutalement (Alt+F4 ou kill) | Application disparaît | ☐ |
| 4 | Relancer SMP Lite | Démarrage normal | ☐ |
| 5 | Backend revient | Queue toujours présente (20) | ☐ |
| 6 | Replay automatique | 20 rejouées | ☐ |
| 7 | Vérifier | Aucune perte, aucune duplication | ☐ |

**Résultat :** ✅ / ❌

---

## TC-OFF-04 — Crash pendant replay

| Étape | Action | Attendu | Résultat |
|-------|--------|---------|----------|
| 1 | Backend OFF | | ☐ |
| 2 | Créer 200 mutations | 200 en queue | ☐ |
| 3 | Backend ON | Replay démarre | ☐ |
| 4 | Pendant le replay : kill java.exe | Replay échoue, passe en WAITING | ☐ |
| 5 | Backend ON (redémarrage automatique) | Replay reprend | ☐ |
| 6 | Vérifier | Aucune duplication (Idempotency-Key) | ☐ |
| 7 | Vérifier stocks | Tous les mouvements exactement 1 fois | ☐ |

**Résultat :** ✅ / ❌

---

## TC-OFF-05 — Poison message

| Étape | Action | Attendu | Résultat |
|-------|--------|---------|----------|
| 1 | Backend OFF | | ☐ |
| 2 | Créer 1 vente avec produit inexistant | 1 en queue | ☐ |
| 3 | Backend ON | Replay tente la vente | ☐ |
| 4 | Backend répond 404 (produit inconnu) | Entrée archivée (poison) | ☐ |
| 5 | Vérifier admin-queue | Poison count = 1 | ☐ |
| 6 | Vérifier archive | Entrée consultable | ☐ |
| 7 | Vérifier reste de la queue | Les autres ventes passent | ☐ |

**Résultat :** ✅ / ❌

---

## TC-OFF-06 — TTL

| Étape | Action | Attendu | Résultat |
|-------|--------|---------|----------|
| 1 | Backend OFF | | ☐ |
| 2 | Créer 1 entrée en queue | | ☐ |
| 3 | Modifier manuellement timestamp (J-31) | Entrée âgée de 31 jours | ☐ |
| 4 | Redémarrer l'application | `purgeStale()` s'exécute | ☐ |
| 5 | Vérifier queue | Entrée archivée (TTL) | ☐ |
| 6 | Vérifier archive | Entrée dans archive/ | ☐ |

**Résultat :** ✅ / ❌

---

## TC-OFF-07 — SyncStatus indicator

| Étape | Action | Attendu | Résultat |
|-------|--------|---------|----------|
| 1 | Application en ligne | Badge vert partout | ☐ |
| 2 | Backend OFF | Badge orange avec nombre | ☐ |
| 3 | Backend ON + replay | Badge redevient vert | ☐ |
| 4 | Vérifier pages : Dashboard, Warehouse, Transfer, Count | Toutes affichent le badge | ☐ |

**Résultat :** ✅ / ❌

---

## Synthèse Campagne 3

| Test | Statut |
|------|--------|
| TC-OFF-01 | ☐ |
| TC-OFF-02 | ☐ |
| TC-OFF-03 | ☐ |
| TC-OFF-04 | ☐ |
| TC-OFF-05 | ☐ |
| TC-OFF-06 | ☐ |
| TC-OFF-07 | ☐ |

**Total :** ___ / 7

**Anomalies :**
