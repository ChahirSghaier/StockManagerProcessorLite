# Packaging

> Vérifier que le package distribué est complet et fonctionnel.

---

## TC-PKG-01 — Contenu du package

| Fichier | Attendu | Présent |
|---------|---------|---------|
| `SMP-Lite-Setup-*.exe` | Installateur NSIS | ☐ |
| `backend.jar` | Spring Boot embarqué | ☐ |
| `jre/` | JRE minimal (ou auto-download) | ☐ |
| `resources/` | Assets Electron | ☐ |
| `electron/` | Main + preload | (embarqué dans asar) |
| `dist/` | Angular production build | (embarqué dans asar) |

**Résultat :** ✅ / ❌

---

## TC-PKG-02 — Signature

| Critère | Statut |
|---------|--------|
| Installateur signé (Authenticode) | ☐ |
| Aucun avertissement SmartScreen | ☐ |
| Hachage SHA-256 publié | ☐ |

**Résultat :** ✅ / ❌

---

## TC-PKG-03 — Dossiers créés à l'installation

| Chemin | Type | Créé |
|--------|------|------|
| `%APPDATA%/smp-lite/` | Données utilisateur | ☐ |
| `%APPDATA%/smp-lite/logs/` | Logs | ☐ |
| `%APPDATA%/smp-lite/queue/` | Queue offline | ☐ |
| `%APPDATA%/smp-lite/queue/archive/` | Archive | ☐ |
| `%APPDATA%/smp-lite/tmp/` | Temporaire JVM | ☐ |

**Résultat :** ✅ / ❌

---

## TC-PKG-04 — Backup / Restore SQLite

| Étape | Action | Attendu | Résultat |
|-------|--------|---------|----------|
| 1 | Exporter la base | Fichier `.db` généré | ☐ |
| 2 | Supprimer la base originale | Perte simulée | ☐ |
| 3 | Restaurer depuis l'export | Base rétablie | ☐ |
| 4 | Lancer l'application | Données intactes | ☐ |
| 5 | Base corrompue → refus démarrage | Message explicite | ☐ |
| 6 | Restaurer backup → application repart | OK | ☐ |

**Résultat :** ✅ / ❌

---

## TC-PKG-05 — Cycle complet

| Étape | Action | Résultat |
|-------|--------|----------|
| 1 | Installer | ☐ |
| 2 | Lancer + utiliser | ☐ |
| 3 | Désinstaller | ☐ |
| 4 | Réinstaller | ☐ |
| 5 | Lancer | ☐ |

**Résultat :** ✅ / ❌

---

## Synthèse Packaging

| Test | Statut |
|------|--------|
| TC-PKG-01 | ☐ |
| TC-PKG-02 | ☐ |
| TC-PKG-03 | ☐ |
| TC-PKG-04 | ☐ |
| TC-PKG-05 | ☐ |

**Total :** ___ / 5

**Anomalies :**
