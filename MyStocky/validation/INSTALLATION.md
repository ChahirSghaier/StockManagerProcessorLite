# Campagne 1 — Installation

> Vérifier que SMP Lite s'installe et démarre correctement sur une machine vierge.

## Configuration test

| Champ | Valeur |
|-------|--------|
| OS | |
| Version | |
| RAM | |
| Disque | |
| Utilisateur | |

---

## TC-INST-01 — Installation Windows 10 (admin)

| Étape | Action | Attendu | Résultat |
|-------|--------|---------|----------|
| 1 | Lancer `SMP-Lite-Setup-*.exe` | Assistant d'installation apparaît | ☐ |
| 2 | Accepter la licence | Case à cocher disponible | ☐ |
| 3 | Choisir dossier d'installation (defaut: `Program Files`) | Chemin correct | ☐ |
| 4 | Lancer l'installation | Barre de progression | ☐ |
| 5 | Terminer l'installation | Écran "Terminé" avec case "Lancer SMP Lite" | ☐ |

**Résultat final :** ✅ / ❌

---

## TC-INST-02 — Installation Windows 11 (admin)

*Mêmes étapes que TC-INST-01.*

**Résultat final :** ✅ / ❌

---

## TC-INST-03 — Utilisateur standard (non-admin)

| Étape | Action | Attendu | Résultat |
|-------|--------|---------|----------|
| 1 | Lancer l'installateur sans élévation | Installation dans `%LOCALAPPDATA%\Programs\` | ☐ |
| 2 | Vérifier l'absence de UAC | Pas de demande admin | ☐ |
| 3 | Premier lancement | Application démarre | ☐ |

**Résultat final :** ✅ / ❌

---

## TC-INST-04 — Premier démarrage

| Étape | Action | Attendu | Résultat |
|-------|--------|---------|----------|
| 1 | Lancer SMP Lite | Splash screen visible | ☐ |
| 2 | Attendre chargement | Backend ready (≤ 8s) | ☐ |
| 3 | Vérifier SQLite | `%APPDATA%/smp-lite/` contient `*.db` | ☐ |
| 4 | Vérifier Queue | `%APPDATA%/smp-lite/queue/` existe | ☐ |
| 5 | Vérifier Logs | `%APPDATA%/smp-lite/logs/` contient `electron.log` | ☐ |
| 6 | Vérifier Archive | `%APPDATA%/smp-lite/queue/archive/` existe | ☐ |

**Résultat final :** ✅ / ❌

---

## TC-INST-05 — Désinstallation

| Étape | Action | Attendu | Résultat |
|-------|--------|---------|----------|
| 1 | Panneau de configuration → Désinstaller | SMP Lite dans la liste | ☐ |
| 2 | Lancer la désinstallation | Confirmation demandée | ☐ |
| 3 | Confirmer | Barre de progression | ☐ |
| 4 | Vérifier dossier install | Supprimé | ☐ |
| 5 | Vérifier %APPDATA% | Données utilisateur conservées (optionnel) | ☐ |

**Résultat final :** ✅ / ❌

---

## TC-INST-06 — Réinstallation

| Étape | Action | Attendu | Résultat |
|-------|--------|---------|----------|
| 1 | Installer après désinstallation | Aucun conflit | ☐ |
| 2 | Premier lancement | Base SQLite recréée | ☐ |
| 3 | Vérifier données | Aucune donnée résiduelle | ☐ |

**Résultat final :** ✅ / ❌

---

## TC-INST-07 — Mise à jour (upgrade)

| Étape | Action | Attendu | Résultat |
|-------|--------|---------|----------|
| 1 | Installer version N | Application fonctionnelle | ☐ |
| 2 | Installer version N+1 *par dessus* | Mise à jour sans erreur | ☐ |
| 3 | Vérifier base de données | Données intactes | ☐ |
| 4 | Vérifier version | Nouvelle version affichée | ☐ |

**Résultat final :** ✅ / ❌

---

## Synthèse Campagne 1

| Test | Statut |
|------|--------|
| TC-INST-01 | ☐ |
| TC-INST-02 | ☐ |
| TC-INST-03 | ☐ |
| TC-INST-04 | ☐ |
| TC-INST-05 | ☐ |
| TC-INST-06 | ☐ |
| TC-INST-07 | ☐ |

**Total :** ___ / 7

**Anomalies :**
