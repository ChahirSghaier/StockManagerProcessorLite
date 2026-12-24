# SMP Lite RC-1 Release Notes

**Tag :** RC-1-FREEZE  
**Date :** 2026-07-10  
**Statut :** Architecture Freeze — gel fonctionnel

---

## Architecture

- Architecture fonctionnelle v1.0 gelée et documentée
- Navigation par rôle (ADMIN / AGENT)
- Séparation claire entre administration et opérations
- Suppression du rôle CAISSIER côté expérience utilisateur (ADR-001)
- Backend-first security (ADR-003)
- Ownership domaine par feature (ADR-004)

## Vente

- Vente rapide stabilisée avec états loading / error / empty
- Paiement intégré (création → encaissement → reçu)
- Ligne facture horizontale avec quantité, prix, remise
- Gestion produits + services dans une même facture
- Service avec prix saisi obligatoire

## Stock

- Domaine Stock restauré avec sa propre identité
- Hub Vue générale / Emplacements / Historique
- Plus de fuite architecturale vers le domaine Causal
- Vocabulaire commerçant (Emplacements, Mouvements, Inventaire)

## Administration

- Société éditable après installation (PUT /api/admin/company)
- Page Société avec design system (app-page-header, app-smp-field, button[smpButton])
- Route sécurisée ADMIN uniquement
- Validation métier (devise registry, TVA 0-100, nom obligatoire)

## UX

- Design system appliqué sur les écrans critiques
- Notifications Toast (success / error / warning / info)
- i18n complète FR / EN / AR
- Page Société corrigée (plus de lien vers le wizard)
- Pages Brouillons traduites (17 textes → clés i18n)

## Sécurité

- Routes ADMIN protégées par roleGuard(['ADMIN'])
- Endpoints backend protégés par @PreAuthorize("hasRole('ADMIN')") + SecurityConfig
- Settings protégés (company, stamp, scanner, system)

---

## Périmètre RC-1

### Inclus

| Domaine | Statut |
|---------|--------|
| Architecture & ADRs | ✅ |
| Navigation (AGENT 7, ADMIN 16) | ✅ |
| Routing (Stock, Settings, Causal interne) | ✅ |
| Société éditable | ✅ |
| Vente & Encaissement | ✅ |
| Produits & Catalogue | ✅ |
| Stock (vue, emplacements, historique) | ✅ |
| Services facture | ✅ |
| i18n (FR/EN/AR) | ✅ |
| Toast UX | ✅ |
| Build (frontend + backend) | ✅ |

### Reporté RC-2

| Domaine | Raison |
|---------|--------|
| Design System avancé pages facture (smpButton, app-smp-field) | Non bloquant, amélioration visuelle |
| Multi-TVA | Non requis pour RC-1 |
| Configuration imprimante avancée | Non requis |
| Dashboard analytics | Non requis |
| Migration CAISSIER backend (9 références) | Tracé, non bloquant |

---

## Installation

### Prérequis

- Java 21+
- Node.js 20+
- PostgreSQL 15+ (ou H2 en développement)

### Backend

```bash
cd MyStocky_backend
./mvnw clean package -DskipTests
java -jar target/mystocky-backend.jar
```

### Frontend

```bash
cd MyStocky
npm install
npm run build
```

### Application

Lancer l'application, suivre le wizard de première installation :
1. Création société
2. Compte administrateur
3. Emplacement initial
4. Configuration devise/TVA
5. Licence

---

## Smoke Test

### Parcours ADMIN

1. ✅ Connexion ADMIN
2. ✅ Créer un produit
3. ✅ Initialiser le stock
4. ✅ Créer un utilisateur AGENT
5. ✅ Vérifier navigation ADMIN (16 items)
6. ✅ Modifier la société (Paramètres > Société)
7. ✅ Vérifier impression facture

### Parcours AGENT

1. ✅ Connexion AGENT
2. ✅ Vérifier navigation AGENT (7 items)
3. ✅ Ouvrir la caisse
4. ✅ Créer une vente
5. ✅ Ajouter produit + service
6. ✅ Encaisser
7. ✅ Imprimer la facture

### Sécurité

1. ✅ AGENT ne peut pas accéder à `/app/settings/company`
2. ✅ AGENT ne peut pas accéder à `/app/users`
3. ✅ AGENT ne peut pas accéder à `/app/admin/*`
4. ✅ ADMIN peut accéder à toutes les routes

---

## Bugs connus

| # | Issue | Priorité | Correctif prévu |
|---|-------|----------|-----------------|
| 1 | `BusinessIntent` non exporté dans `intent-tracer.service.ts` | P3 | Import manquant |
| 2 | Route `/app/admin/config` orpheline dans navigation | P3 | Rediriger ou créer page |
| 3 | StockResolver messages d'erreur en anglais uniquement | P3 | i18n |

---

## Contact

Pour tout signalement de bug : ouvrir une issue sur le dépôt du projet.
