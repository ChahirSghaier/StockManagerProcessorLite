# SMP-LITE-1.0.0-RC1 — Pre-Release Validation

**Date** : 2026-07-10
**Scope** : Vérification build, installation, smoke test avant tag release

---

## 1. Build

### Frontend (Angular)
- [ ] `npm run build` — succès, 0 warning bloquant
- [ ] Build reproductible (même hash entre deux builds)
- [ ] Version affichée dans l'app : `1.0.0-rc1`

### Backend (Spring Boot)
- [ ] `mvn clean package` — succès
- [ ] JAR exécutable généré
- [ ] Version `1.0.0-rc1`

---

## 2. Installation propre

Sur machine vierge (ou VM/clean sandbox) :

- [ ] Installateur NSIS s'exécute
- [ ] Raccourci bureau créé
- [ ] Lancement application sans erreur
- [ ] Initialisation SQLite (première migration)
- [ ] Création société
- [ ] Activation licence / trial

---

## 3. Smoke test métier

### Flow standard
- [ ] Création premier produit
- [ ] Scanner USB détecté
- [ ] Scan → ajout panier
- [ ] Paiement espèces
- [ ] Reçu PDF téléchargeable
- [ ] Nouvelle vente

### Recovery
- [ ] Crash simulé (kill process)
- [ ] Relance application
- [ ] Modal restauration panier
- [ ] Reprise vente

### RTL
- [ ] Interface arabe cohérente
- [ ] Saisie RTL fonctionnelle

### Résilience
- [ ] Paiement sans réseau (timeout 30s → failed → retry)
- [ ] Impression thermique (si configurée)
- [ ] Rollback paiement

---

## 4. Tag global

Après validation complète :

```bash
git tag -a SMP-LITE-1.0.0-RC1 -m "SMP Lite 1.0.0 Release Candidate 1"
```

---

## Résultat

```
Release Status: PENDING

Build:     [PASS/FAIL]
Install:   [PASS/FAIL]
Smoke:     [PASS/FAIL]
```
