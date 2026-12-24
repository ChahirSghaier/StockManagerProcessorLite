# Campagne 4 — Performance

> Mesures objectives de performance sur la machine cible.

## Configuration de test

| Champ | Valeur |
|-------|--------|
| OS | |
| CPU | |
| RAM | |
| Disque (HDD/SSD/NVMe) | |
| Contexte | Machine vierge / Déjà utilisée |

---

## TC-PERF-01 — Démarrage à froid

*Mesuré après installation, premier lancement.*

| Métrique | Cible | Mesure | Statut |
|----------|-------|--------|--------|
| Splash → Backend ready | < 8 s | _ s | ☐ |
| Backend ready → UI interactive | < 2 s | _ s | ☐ |
| **Total cold start** | **< 8 s** | _ s | ☐ |

**Résultat :** ✅ / ❌

---

## TC-PERF-02 — Démarrage à chaud

*Mesuré au deuxième lancement (cache JVM + Angular).*

| Métrique | Cible | Mesure | Statut |
|----------|-------|--------|--------|
| **Total warm start** | **< 4 s** | _ s | ☐ |

**Résultat :** ✅ / ❌

---

## TC-PERF-03 — Mémoire

*Mesuré après 10 minutes d'utilisation normale.*

| Processus | Cible | Mesure | Statut |
|-----------|-------|--------|--------|
| Electron (Angular) | < 150 MB | _ MB | ☐ |
| JVM (Spring Boot) | < 256 MB | _ MB | ☐ |
| SQLite (cache OS) | < 50 MB | _ MB | ☐ |
| **Total RAM** | **< 450 MB** | _ MB | ☐ |

**Résultat :** ✅ / ❌

---

## TC-PERF-04 — Replay 1000 opérations

| Étape | Action | Mesure |
|-------|--------|--------|
| 1 | Créer 1000 mutations offline | |
| 2 | Backend ON | |
| 3 | Chronométrer le replay | _ s |
| 4 | Vérifier queue = 0 | |

| Métrique | Cible | Mesure | Statut |
|----------|-------|--------|--------|
| **1000 replay** | **< 30 s** | _ s | ☐ |

**Résultat :** ✅ / ❌

---

## TC-PERF-05 — Navigation

| Écran | Attendu | Mesure | Statut |
|-------|---------|--------|--------|
| Dashboard | Chargement < 1 s | _ s | ☐ |
| Products (5000) | Recherche < 500 ms | _ ms | ☐ |
| Location Tree (300 nœuds) | Expand/collapse fluide | | ☐ |
| Stock Info (5000 balances) | Affichage < 2 s | _ s | ☐ |
| Transfer | Sélecteurs réactifs | | ☐ |
| Inventory Count | Chargement lignes < 1 s | _ s | ☐ |

**Résultat :** ✅ / ❌

---

## TC-PERF-06 — Stress test données

| Étape | Action | Résultat |
|-------|--------|----------|
| 1 | Injecter 5000 produits | ☐ |
| 2 | Injecter 300 emplacements | ☐ |
| 3 | Injecter 50000 mouvements | ☐ |
| 4 | Dashboard | Temps de réponse acceptable | ☐ |
| 5 | Recherche produits | Temps de réponse acceptable | ☐ |
| 6 | Location Tree | Pas de freeze | ☐ |
| 7 | Générer rapport stock | Terminé sans erreur | ☐ |

**Résultat :** ✅ / ❌

---

## Synthèse Campagne 4

| Test | Statut |
|------|--------|
| TC-PERF-01 | ☐ |
| TC-PERF-02 | ☐ |
| TC-PERF-03 | ☐ |
| TC-PERF-04 | ☐ |
| TC-PERF-05 | ☐ |
| TC-PERF-06 | ☐ |

**Total :** ___ / 6

**Anomalies :**
