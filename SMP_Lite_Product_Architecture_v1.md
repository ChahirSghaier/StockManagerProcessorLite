# SMP Lite — Product Architecture v1.0

> Document de référence pour l'organisation fonctionnelle du produit.
> Issu des audits Phase 1 (Stock), Phase 2 (Paramétrage Métier), Phase 3 (Architecture Fonctionnelle).
> Date : Juillet 2026
> **Architecture Freeze : ACTIVE** — Toute modification fonctionnelle doit être conforme à ce document.

---

## Table des matières

1. [Carte des domaines métier](#1-carte-des-domaines-métier)
2. [ADR-001 — Simplification du modèle de rôles](#2-adr-001--simplification-du-modèle-de-rôles)
3. [ADR-002 — Toute fonctionnalité visible doit avoir un parcours complet](#adr-002--toute-fonctionnalité-visible-doit-avoir-un-parcours-complet)
4. [ADR-003 — Les routes ne déterminent pas les permissions](#adr-003--les-routes-ne-déterminent-pas-les-permissions)
5. [ADR-004 — Chaque domaine possède un propriétaire fonctionnel](#adr-004--chaque-domaine-possède-un-propriétaire-fonctionnel)
6. [Menus définitifs](#6-menus-définitifs)
   - [Menu AGENT](#61-menu-agent)
   - [Menu ADMIN](#62-menu-admin)
7. [Parcours utilisateur principaux](#7-parcours-utilisateur-principaux)
   - [Parcours Vente (AGENT)](#71-parcours-vente-agent)
   - [Parcours Gestion Produit (ADMIN)](#72-parcours-gestion-produit-admin)
   - [Parcours Stock](#73-parcours-stock)
   - [Parcours Administration](#74-parcours-administration)
8. [Règles des routes internes (Causal)](#8-règles-des-routes-internes-causal)
9. [Écrans RC-1 obligatoires](#9-écrans-rc-1-obligatoires)
10. [Plan d'implémentation — 5 commits](#10-plan-dimplémentation--5-commits)
11. [Écrans reportés RC-2](#11-écrans-reportés-rc-2)
12. [Principes UX](#12-principes-ux)
13. [Annexe — Correspondance ancienne → nouvelle navigation](#13-annexe--correspondance-ancienne--nouvelle-navigation)

---

## 1. Carte des domaines métier

```
SMP Lite
│
├── VENTE
│   ├── Factures (création, historique, brouillons)
│   ├── Paiement (encaissement, annulation)
│   ├── Retours
│   ├── Session caisse (ouverture/fermeture, suivi)
│   └── Quick Sale
│
├── CATALOGUE
│   ├── Produits (création, édition, consultation)
│   ├── Catégories
│   ├── Services
│   └── Prix et TVA
│
├── STOCK
│   ├── Vue générale (KPIs, alertes)
│   ├── Emplacements (magasins, dépôts, rayons)
│   ├── Historique (mouvements, audit trail)
│   └── Inventaire (workflow complet)
│
├── CLIENTÈLE
│   ├── Clients (création, historique achats)
│   └── CRM (tableau de bord relationnel)
│
├── ADMINISTRATION
│   ├── Utilisateurs (création, rôles)
│   ├── Paramètres société (nom, adresse, devise, TVA)
│   ├── Configuration avancée (numérotation, seuils)
│   ├── Licence et abonnement
│   ├── Périphériques (imprimante, cachet numérique)
│   └── Santé système
│
├── PILOTAGE
│   ├── Tableau de bord (KPIs quotidiens)
│   ├── Rapports
│   ├── Analytics prix
│   ├── Promotions
│   ├── Décisions (indicateurs avancés)
│   └── Outils internes (Causal — non exposé en navigation)
│
└── COMMUNICATION
    ├── Boîte réception (notifications, intents)
    └── File d'attente (tâches asynchrones)
```

---

## 2. ADR-001 — Simplification du modèle de rôles

**Décision d'architecture**

### Contexte

L'application supportait 3 rôles : ADMIN, AGENT, CAISSIER.
Le rôle CAISSIER était géré côté backend (JWT, SecurityConfig, controllers) mais inexistant côté frontend (pas de type `SmpRole`, pas de guards, pas de navigation). Cette asymétrie créait une dette technique sans valeur métier.

### Décision

Le rôle **CAISSIER est supprimé** du modèle produit.

Le workflow caisse est porté par le rôle **AGENT**.

### Modèle de rôles officiel (RC-1)

```
ADMIN
 │
 │── Administration complète
 │── Configuration société
 │── Utilisateurs
 │── Stock avancé (ajustements, inventaire)
 │── Rapports et pilotage
 │── Supervision des sessions agents
 │
AGENT
 │
 │── Vente et encaissement
 │── Session caisse personnelle
 │── Factures (scope personnel)
 │── Consultation produits et stock
 │── Transfert de stock
```

### Impact backend

| Zone | Action |
|------|--------|
| `UserRole.java` (enum) | Supprimer `CAISSIER` |
| `SecurityConfig.java` | Supprimer les règles `hasRole("CAISSIER")` |
| `JwtAuthenticationFilter.java` | Nettoyer la gestion du rôle CAISSIER |
| Controllers avec `@PreAuthorize` CAISSIER | Migrer les permissions CAISSIER → AGENT |
| `FactureController.java` | Vérifier `isScopedInvoiceReader()` — CAISSIER doit devenir AGENT |
| `PosSessionValidator.java` | CAISSIER → AGENT dans les validations de session |
| Tests | Supprimer ou migrer les tests CAISSIER |
| Documentation JWT | Mettre à jour |

### Impact frontend

| Zone | Action |
|------|--------|
| `smp.types.ts` (`SmpRole`) | Déjà limité à `ADMIN \| AGENT` — aucun changement |
| `pack.guard.ts` | Déjà compatible — aucun changement |
| `desktop-shell.component.ts` | Déjà compatible — aucun changement |
| Navigation | Déjà compatible — aucun changement |

### Règle UX finale

Un utilisateur qui travaille derrière une caisse est un **AGENT**.
Ce n'est pas une identité technique différente.
L'AGENT possède sa session caisse, ses ventes, ses encaissements, ses factures.
L'ADMIN supervise.

### Justification

- Réduire la complexité produit, frontend et sécurité
- Deux expériences utilisateur suffisent pour RC-1
- Le rôle CAISSIER était backend-only et créait une dette sans valeur métier
- Un commerçant + ses employés (AGENT) plutôt qu'un ERP avec trop de profils

---

## ADR-002 — Toute fonctionnalité visible doit avoir un parcours complet

### Décision

Une fonctionnalité ne doit apparaître dans le menu que si son parcours complet est validé :

```
Route
 ↓
Page
 ↓
Actions principales
 ↓
Gestion erreurs / loading / empty states
 ↓
Permissions
```

### Exemples

❌ **Mauvais** — fonctionnalité exposée mais inutilisable :
```
Stock
  ↓
Page vide
  ↓
Redirection vers /causal/timeline
```

✅ **Correct** — chaque étape est couverte :
```
Stock
  ↓
Vue stock (KPIs, alertes)
  ↓
Actions autorisées selon le rôle
  ↓
Feedback utilisateur (loading, erreur, vide)
```

### Justification

Éviter les "trous fonctionnels" où l'utilisateur clique sur un élément du menu mais arrive sur une page vide ou une redirection inattendue. Ce principe garantit que la navigation reflète l'état réel du produit.

---

## ADR-003 — Les routes ne déterminent pas les permissions

### Décision

La sécurité reste **backend-first**.

Le frontend :
- Cache ou masque une fonctionnalité pour améliorer l'UX
- Ne protège **jamais** une donnée sensible

Le backend reste le seul responsable de la sécurité :

```
JWT Role
   ↓
SecurityConfig / @PreAuthorize
   ↓
Service métier (vérifications logiques)
```

### Règle

- Le frontend peut **cacher** un bouton ou une page que l'utilisateur ne peut pas utiliser
- Le frontend ne doit **jamais** supposer qu'un utilisateur ne peut pas accéder à une API
- Le backend valide **toujours** les permissions, quelle que soit la requête

### Justification

Un utilisateur peut toujours contourner le frontend (requête curl, Postman, navigateur en mode développeur). La sécurité des données repose exclusivement sur le backend.

---

## ADR-004 — Chaque domaine possède un propriétaire fonctionnel

### Décision

Chaque domaine métier est une unité autonome avec des frontières claires :

```
VENTE           ─    Facture, Paiement, Retour, Session caisse
CATALOGUE       ─    Produit, Service, Prix, Catégorie
STOCK           ─    Emplacement, Mouvement, Inventaire
CLIENTÈLE       ─    Client, CRM
ADMINISTRATION  ─    Utilisateur, Société, Licence, Périphériques
PILOTAGE        ─    Dashboard, Rapport, Promotion
COMMUNICATION   ─    Notification, Intent, File d'attente
```

### Règle

- Une page ne doit pas mélanger les responsabilités de deux domaines
- Une fonctionnalité appartient à **un seul domaine**
- Les routes, composants et services suivent la même arborescence que les domaines

### Justification

Éviter les pages hybrides (ex: facture qui gère aussi du stock) et les services qui mélangent les responsabilités. Cela facilite la maintenance, les tests et l'évolution du produit.

---

## 6. Menus définitifs

### 6.1 Menu AGENT

**8 éléments maximum. Zéro élément grisé ou inaccessible.**
**Même entrée "Stock" que l'ADMIN, mais expérience différente à l'intérieur.**

```
┌─────────────────────────────────────┐
│  🏠  Tableau de bord                │
├─────────────────────────────────────┤
│  🧾  Vente                          │
│  📋  Factures                       │
│  📦  Produits                       │
│  📍  Stock                          │
│  🏪  Ma caisse                      │
│  📬  Messages                       │
├─────────────────────────────────────┤
│  ⚙️  Réglages                       │
└─────────────────────────────────────┘
```

| Élément | Route | Description |
|---------|-------|-------------|
| Tableau de bord | `/app/dashboard` | KPIs agent : mes ventes, mes encaissements, état caisse |
| Vente | `/app/invoices/quick-sale` | Création rapide de facture (produits + services) |
| Factures | `/app/invoices` | Historique, brouillons, retours (limité à ses propres factures) |
| Produits | `/app/products` | Consultation catalogue, détail produit, audit |
| Stock | `/app/stock-info` | Disponibilité, alertes, emplacements accessibles (lecture) |
| Ma caisse | `/app/pos-management/daily-session` | Session du jour : ouverture, encaissements, clôture |
| Messages | `/app/inbox` | Notifications, intentions, approbations |
| Réglages | `/app/settings` | Réglages personnels (thème, langue, imprimante) |

#### Contraintes AGENT (backend)

| Action | Permission |
|--------|-----------|
| Créer/modifier factures (vente) | ✅ |
| Créer/modifier clients | ✅ |
| Gérer sa session caisse | ✅ |
| Consulter produits et stock | ✅ |
| Consulter historique factures | ✅ (scope personnel) |
| Transférer du stock | ✅ (mutation entre emplacements) |
| Créer/modifier produits | ❌ |
| Gérer les utilisateurs | ❌ |
| Accéder aux rapports | ❌ |
| Configurer la société | ❌ |
| Initialisation/entrée/sortie stock admin | ❌ |
| Promotions et analytics | ❌ |

### 6.2 Menu ADMIN

**16 éléments maximum, regroupés par domaines.**
**Même entrée "Stock" que l'AGENT, mais expérience enrichie à l'intérieur.**

```
┌─────────────────────────────────────┐
│  📊  Tableau de bord                │
├─────────────────────────────────────┤
│  🧾  Ventes                         │
│  📋  Factures                       │
│  📦  Produits                       │
│  📍  Stock                          │
│  📬  Messages                       │
├─────────────────────────────────────┤
│  👥  Clients                        │
│  📈  Rapports                       │
│  🏷  Promotions                     │
│  👤  Utilisateurs                   │
│  🖨  Périphériques                  │
├─────────────────────────────────────┤
│  ⚙️  Société                        │
│  🔧  Configuration                  │
│  🛡  Sessions agents                │
│  ❤️  Santé                          │
└─────────────────────────────────────┘
```

| Élément | Route | Description |
|---------|-------|-------------|
| Tableau de bord | `/app/dashboard` | KPIs administrateur : CA, tendances, alertes |
| Ventes | `/app/invoices/sale` | Création de facture avancée (achats inclus) |
| Factures | `/app/invoices` | Toutes les factures (ventes + achats), historique, retours |
| Produits | `/app/products` | Catalogue complet + création/édition/catégories/prix/unités |
| Stock | `/app/stock-info` | Vue générale, emplacements, historique, ajustements |
| Messages | `/app/inbox` | Notifications, intents, approbations |
| Clients | `/app/admin/customers` | Gestion de la clientèle |
| Rapports | `/app/reports` | Rapports d'activité |
| Promotions | `/app/admin/promotions` | Gestion des offres et remises |
| Utilisateurs | `/app/users` | Gestion des comptes AGENT/ADMIN |
| Périphériques | `/app/settings` | Imprimante, cachet numérique |
| Société | `/app/settings/company` | Informations société (modifiables) |
| Configuration | `/app/admin/config` | Paramètres avancés (numérotation, seuils) |
| Sessions agents | `/app/agent-sessions` | Audit des sessions caisse |
| Santé | `/app/settings/system` | État du système |

### Interface TypeScript du menu

```typescript
interface NavItem {
  labelKey: string;
  route: string;
  roles: SmpRole[];        // ['ADMIN','AGENT'] ou ['ADMIN']
  children?: NavItem[];    // sous-entrées (optionnel)
}
```

---

## 7. Parcours utilisateur principaux

### 7.1 Parcours Vente (AGENT)

```
1. Connexion → Tableau de bord
2. [Optionnel] Ouvrir session caisse → "Ma caisse"
3. Vente → "Vente" (Quick Sale)
4. Sélectionner produit (ou service) → ajouter au panier
5. Valider → Paiement (espèces/carte)
6. Facture générée → Impression automatique
7. Retour tableau de bord

Alternatives :
  - Produit non trouvé → Consulter "Produits" → puis "Vente"
  - Client existant → Sélectionner depuis la vente
  - Facture en attente → "Factures" → "Brouillons"
```

### 7.2 Parcours Gestion Produit (ADMIN)

```
1. Connexion → Tableau de bord
2. "Produits" → vue catalogue
3. [Si nouveau] "Nouveau produit" :
   a. Identité (nom, code-barres, catégorie)
   b. Prix (HT/TTC, TVA, devise)
   c. Stock initial (emplacement, quantité)
4. [Si édition] Sélectionner produit → modifier prix/stock/catégorie
5. Retour catalogue
```

### 7.3 Parcours Stock

```
ADMIN :
1. "Stock" → Vue générale (KPIs, alertes, valorisation)
2. [Alerte stock faible] → Cliquer → fiche produit
3. [Réapprovisionnement] → Achat → nouvelle facture achat
4. [Ajustement] → Fiche produit → ajuster stock (entrée/sortie)
5. [Transfert] → Fiche produit → transférer vers autre emplacement
6. [Emplacements] → Gérer les lieux de stockage
7. [Historique] → Audit trail des mouvements

AGENT :
1. "Stock" → Vue synthétique (disponibilité, alertes visibles)
2. [Transfert] → Fiche produit → transférer
3. Consultation emplacements disponibles (lecture)
```

### 7.4 Parcours Administration

```
1. Connexion (première fois) — Wizard :
   a. Société, Devise, TVA
   b. Emplacement par défaut
   c. Périphériques (imprimante)
   d. Activation licence
   e. Tableau de bord

2. Quotidien — ADMIN :
   "Société"       → Modifier coordonnées, logo
   "Utilisateurs"  → Créer/modifier/suspendre un agent
   "Configuration" → Numérotation, seuils, préférences
   "Sessions"      → Vérifier clôtures, écarts de caisse
   "Santé"         → Vérifier connexion base, services
```

---

## 8. Règles des routes internes (Causal)

### Décision

Les routes du module **Causal** (Timeline, Trace, Explain, Effect, Movements, Warehouses)
**restent dans le code** mais **ne sont pas exposées dans la navigation**.

Elles constituent des **outils internes d'audit et de support**.

### Routes concernées

| Route | Usage | Visibilité |
|-------|-------|------------|
| `/app/causal/timeline` | Audit trail des mouvements de stock | ADMIN (accessible depuis "Stock" > "Historique") |
| `/app/causal/trace` | Trace d'intention | Interne (URL directe) |
| `/app/causal/explain` | Explication d'un calcul | Interne (URL directe) |
| `/app/causal/effect` | Impact d'une intention | Interne (URL directe) |
| `/app/causal/movements/:id` | Détail d'un mouvement | Interne (URL directe) |
| `/app/causal/warehouses` | Liste entrepôts (vue causale) | Interne (URL directe) |

### Principe

- Aucun commerçant ne doit voir "Causal" dans son menu.
- Les routes Causal sont accessibles par lien contextuel (ex: depuis la fiche produit, cliquer sur un mouvement → timeline).
- Le libellé "Historique" remplace "Causal Timeline" dans le parcours ADMIN.

---

## 9. Écrans RC-1 obligatoires

### 9.1 Stabilisation flux Facture/Encaissement (P0)

| Composant | Action |
|-----------|--------|
| `FactureController.java` | Vérifier que l'encaissement termine correctement le cycle de vie |
| `VenteProcessor.java` | Confirmer que les lignes service sont exclues du stock |
| `InvoiceWriteService.java` | Vérifier la génération d'ID pour les nouvelles factures |
| `quick-sale.page.ts` | Vérifier le flux complet : sélection → validation → paiement → impression |
| `sales-invoice.page.ts` | Vérifier le flux avancé avec achats |

### 9.2 Nouvelle navigation shell

| Composant | Action |
|-----------|--------|
| `desktop-shell.component.ts` | Définir `navItems[]` avec la nouvelle interface `NavItem { labelKey, route, roles, children? }` |
| `desktop-shell.component.ts` | Remplacer `visibleNav()` (disabled) par `filteredNav()` qui **masque** les items non autorisés |
| `desktop-shell.component.ts` | Organiser les items par domaine métier avec sous-entrées |
| Template | Remplacer `[class.disabled]` par `*ngIf` |
| i18n (fr.json, en.json, ar.json) | Ajouter les nouvelles clés de navigation |

### 9.3 Nettoyage des routes

| Composant | Action |
|-----------|--------|
| `stock.routes.ts` | Remplacer les redirects `/app/stock` → `causal/timeline` par une vraie page stock |
| `stock-info.routes.ts` | Intégrer dans le module Stock avec une route `/app/stock` |
| `app.routes.ts` | Supprimer les routes mortes : `/causal/query`, `/causal/dashboard` (legacy redirects) |
| `app.routes.ts` | Ajouter garde `roleGuard` sur les routes Paramètres (actuellement sans garde) |

### 9.4 Page d'édition société

| Composant | Action |
|-----------|--------|
| **Backend** : Nouveau `CompanySettingsController.java` | `GET /api/company/settings` et `PUT /api/company/settings` |
| **Backend** : `CompanyConfigService.java` | Ajouter `updateCompany(SetupCompanyRequest)` distinct du wizard |
| **Backend** : `SecurityConfig.java` | Ajouter `/api/company/**` → `hasRole("ADMIN")` |
| **Frontend** : `settings.page.ts` | Ajouter formulaire d'édition société (nom, adresse, téléphone, logo) |
| **Frontend** : `settings.repository.ts` | Ajouter `updateCompany(data)` → `PUT /api/company/settings` |

### 9.5 Suppression du rôle CAISSIER (backend)

| Composant | Action |
|-----------|--------|
| `UserRole.java` | Supprimer l'enum `CAISSIER` |
| `SecurityConfig.java` | Supprimer `hasRole("CAISSIER")` — migrer vers AGENT |
| `JwtAuthenticationFilter.java` | Nettoyer la gestion CAISSIER |
| `FactureController.java` | `isScopedInvoiceReader()` : CAISSIER → AGENT |
| `PosSessionValidator.java` | Remplacer CAISSIER par AGENT |
| `ExportController.java` | `ensureAdmin()`/`ensureAgentOrAdmin()` — nettoyer CAISSIER |
| Tous les tests avec `CAISSIER` | Migrer vers AGENT |

---

## 10. Plan d'implémentation — 5 commits

### Commit 1 — Freeze Architecture

- Créer ce document (`SMP_Lite_Product_Architecture_v1.md`) dans `docs/`
- Ajouter la règle : toute nouvelle route doit appartenir à un domaine métier
- Ajouter la règle : toute route supprimée doit être documentée

### Commit 2 — Navigation Shell

- Modifier `desktop-shell.component.ts` :
  - Nouvelle interface `NavItem` avec `labelKey`, `route`, `roles`, `children?`
  - Remplacer `visibleNav()` (disabled) par `filteredNav()` (masqué)
  - Supprimer les `divider` superflus
  - Organiser par domaines métier
- Mettre à jour les clés i18n de navigation

### Commit 3 — Nettoyage Routing + CAISSIER

- Supprimer les redirects `/app/stock/*` → `/app/causal/timeline`
- Remplacer par une vraie page stock à `/app/stock`
- Supprimer les routes legacy : `/causal/query`, `/causal/dashboard`
- Ajouter `roleGuard` sur les routes Paramètres
- Supprimer CAISSIER du backend (enum, security, controllers, tests)
- Migrer les permissions CAISSIER → AGENT

### Commit 4 — Société éditable

- Créer `CompanySettingsController.java` (`GET/PUT /api/company/settings`)
- Ajouter `CompanyConfigService.updateCompany()`
- Configurer `SecurityConfig` pour `/api/company/**` → ADMIN
- Ajouter formulaire d'édition société dans `settings.page.ts`
- Ajouter `updateCompany()` dans `setup.repository.ts`

### Commit 5 — Vérification UX

Tester les deux parcours complets :

```
ADMIN :
  ✓ Connexion
  ✓ Menu complet (16 items max)
  ✓ Société modifiable
  ✓ Stock accessible (vue générale, emplacements, historique)
  ✓ Utilisateurs accessibles (création, édition)
  ✓ Rapports, Promotions, Sessions agents

AGENT :
  ✓ Connexion
  ✓ Uniquement 8 entrées (aucun item grisé)
  ✓ Vente fonctionnelle (produits + services)
  ✓ Caisse (ouverture/fermeture session)
  ✓ Stock (lecture, alertes)
  ✓ Aucune URL admin accessible (redirection dashboard)
  ✓ Aucune route CAISSIER restante dans le backend
```

---

## 11. Écrans reportés RC-2

| Fonctionnalité | Priorité | Justification |
|----------------|----------|---------------|
| Dashboard stock analytique | P2 | Dépend de l'adoption ; les KPIs de base sont dans stock-info |
| Multi-taux TVA | P2 | La majorité des commerçants utilise un seul taux (19%) |
| Page SystemConfig (clés/valeurs) | P2 | Utilisation rare ; configurable en base pour l'instant |
| Configuration numérotation factures | P2 | Le mode legacy convient à la majorité des cas |
| Gestion des arrondis (échelle configurable) | P2 | `MONEY_SCALE=3` est cohérent avec la devise par défaut (TND) |
| Parcours de bienvenue contextuel (tour guidé) | P2 | Amélioration UX, pas bloquant |
| Inventaire (workflow comptage → validation) | P2 | Fonctionnalité avancée ; le moteur existe mais le workflow est partiel |
| Impression directe navigateur (WebUSB/Bluetooth) | P2 | L'impression via API backend fonctionne |

---

## 12. Principes UX

### P1. Menu épuré

Un utilisateur ne voit que les fonctionnalités auxquelles il a accès.

- **Pas d'élément grisé** — si l'utilisateur ne peut pas y accéder, il ne le voit pas
- **Pas de cadenas** — pas de message "fonctionnalité indisponible" dans la navigation
- **Maximum 8 items pour AGENT** — le commerce de proximité ne nécessite pas 20 entrées
- **Maximum 16 items pour ADMIN** — seuil au-delà duquel la navigation devient difficile à mémoriser

### P2. Navigation par domaine métier

Les fonctionnalités sont regroupées par domaine, pas par couche technique.

- ✅ `Stock > Vue générale, Emplacements, Historique`
- ❌ `Admin > Stock, Causal > Timeline, Produits > Mouvements`

### P3. Même entrée, expérience différente

Le libellé du menu est le même pour tous les rôles.
L'expérience à l'intérieur de la page s'adapte au rôle.

- ✅ AGENT clique "Stock" → voit disponibilité et alertes
- ✅ ADMIN clique "Stock" → voit vue générale, emplacements, historique, ajustements
- ❌ AGENT voit "Stock Info" et ADMIN voit "Stock" — vocabulaire différent pour la même fonction

### P4. Vocabulaire métier

Les libellés parlent le langage du commerçant, pas celui du développeur.

- ✅ `"Historique"` au lieu de `"Mouvements"`
- ✅ `"Vente"` au lieu de `"Quick Sale"`
- ✅ `"Messages"` au lieu de `"Boîte réception"`
- ✅ `"Stock"` au lieu de `"Stock Info"` ou `"Causal Timeline"`
- ❌ `"Causal Timeline"` — incompréhensible pour un commerçant

### P5. Rôle = expérience différente, pas juste permissions

ADMIN et AGENT ne sont pas de simples niveaux de droits — ce sont des expériences produit différentes.

- **AGENT** : navigation réduite, focus vente, accès rapide à la caisse
- **ADMIN** : navigation complète, accès à la configuration, pilotage

### P6. Parcours guidé pour les actions critiques

Les actions en plusieurs étapes (création produit, configuration société, inventaire) sont accompagnées :

- Wizard pour la première installation
- Boutons d'action contextuels (pas de menus cachés)
- Messages de confirmation après chaque étape validée

### P7. La configuration est centralisée

Un utilisateur ne cherche pas dans 5 pages différentes pour configurer son logiciel.

- **Paramètres société** : nom, adresse, devise, TVA, logo, langue
- **Configuration** : numérotation, seuils, préférences système
- **Périphériques** : imprimante, cachet numérique
- **Santé** : état du système, diagnostics

---

## 13. Annexe — Correspondance ancienne → nouvelle navigation

| Ancien libellé | Nouveau libellé | Route | Rôle |
|----------------|-----------------|-------|------|
| Dashboard | Tableau de bord | `/app/dashboard` | Tous |
| Invoices (FA) | Factures | `/app/invoices` | Tous |
| Quick Sale | Vente | `/app/invoices/quick-sale` | AGENT |
| Products (PR) | Produits | `/app/products` | Tous |
| Inbox (IB) | Messages | `/app/inbox` | Tous |
| Causal Dashboard | *(supprimé de la navigation)* | — | — |
| Causal Timeline | *(interne — accessible depuis Stock)* | `/app/causal/timeline` | ADMIN |
| Causal Diff | *(supprimé de la navigation)* | — | — |
| Causal Query | *(supprimé de la navigation)* | — | — |
| Customers (CL) | Clients | `/app/admin/customers` | ADMIN |
| Reports (RP) | Rapports | `/app/reports` | ADMIN |
| Pricing Analytics | *(supprimé)* | — | — |
| Promotions (PROM) | Promotions | `/app/admin/promotions` | ADMIN |
| Decisions (DC) | *(supprimé)* | — | — |
| Agent Sessions (SA) | Sessions agents | `/app/agent-sessions` | ADMIN |
| Users (USR) | Utilisateurs | `/app/users` | ADMIN |
| Settings (CFG) | Société | `/app/settings` | ADMIN |
| Admin Services (SV) | *(supprimé)* | — | — |
| Explain (EX) | *(supprimé de la navigation)* | — | — |
| Queue (Q) | *(supprimé)* | — | — |
| System (SYS) | Santé | `/app/settings/system` | ADMIN |
| *(inexistant)* | Stock | `/app/stock-info` | Tous |
| *(inexistant)* | Ma caisse | `/app/pos-management/daily-session` | AGENT |
| *(inexistant)* | Configuration | `/app/admin/config` | ADMIN |
| *(inexistant)* | Périphériques | `/app/settings` | ADMIN |

---

*Document créé le 10 juillet 2026. Ce document est la référence unique pour toute modification de l'architecture fonctionnelle de SMP Lite.*

*ADR-001 à ADR-004 ajoutés le 10 juillet 2026.*
*Voir les fichiers individuels dans `docs/architecture/ADR/`.*
