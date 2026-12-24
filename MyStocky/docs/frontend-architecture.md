# SMP Frontend Architecture

SMP n'est pas un SaaS cloud. SMP est une suite ERP/POS locale on-premise avec backend Spring Boot local, frontend Ionic Angular Desktop et Flutter POS Premium.

## Cible produit

Le modèle de rôles actif est limité à `ADMIN` et `AGENT`. Les opérations de caisse et le POS restent des capacités métier accessibles selon les droits de l'Agent, et non un rôle utilisateur distinct.

- Standard: Admin + Agent, stock, produits, facturation, configuration.
- Premium: Standard + gestion caisses POS, sessions avancees et integration Flutter POS.
- Backend: Spring Boot local expose sur `/api`.
- Desktop: Electron charge le build Angular depuis `dist/my-stocky/browser`.
- POS tactile: Flutter se connecte au backend local via LAN/WiFi.

## Structure actuelle

```text
src/app/
  core/
    config/          # modules par pack
    guards/          # setup/auth/module
    http/            # auth + notifications interceptors
    models/          # contrats transverses
    repositories/    # appels API
    services/        # config locale, session, theme, notifications
  shared/
    layouts/         # desktop shell
    ui/              # composants UI globaux
  features/
    auth/
    setup/
    dashboard/
    products/
    invoices/
    stock/
    pos-management/
    settings/
```

## Patterns obligatoires

- Standalone components Angular.
- Smart/Dumb Components: pages orchestrent, composants affichent.
- Repository Pattern: API + mapping DTO.
- Facade Pattern: state UI + orchestration metier.
- Signals pour etat local leger.
- Feature driven by pack via `SMP_MODULES`.
- Wizard Pattern pour setup, achat, vente, paiement et caisse.
- Aucune logique fiscale persistante dans le frontend.

## Setup initial

Le wizard configure:

1. Backend local: host, port, HTTPS.
2. Compte proprietaire via `POST /api/setup/owner` si `GET /api/setup/status` indique un backend vide.
3. Pack Standard/Premium et modules actifs.

La configuration locale est stockee dans `localStorage` sous `smp.local.config.v1`.

## Contrat Design System (UX RC-1)

Toutes les pages orientées utilisateur DOIVENT utiliser les composants suivants du Design System :

- `<app-page-header>` pour l'en-tête de page
- `button[smpButton]` pour tous les boutons d'action (primary/secondary)
- `<app-smp-field>` pour tous les champs de formulaire (label + input/select/textarea)
- `<app-smp-number-input>` pour les champs numériques
- `<app-empty-state>` pour les états vides
- `<app-error-state>` avec `(retry)` pour les états d'erreur
- `<app-skeleton-list>` pour les états de chargement

Les classes CSS natives (`smp-action-primary`, `smp-action-secondary`) sont autorisées uniquement sur les éléments `<a>` (liens de navigation). Les boutons `<button>` doivent exclusivement utiliser la directive `smpButton`.

Les boutons d'action gardent une cible minimale de 44 px, un focus clavier visible et un état natif désactivé pendant le chargement. Les groupes `app-form-actions` s'empilent sur les petits écrans sans réduire la taille globale du texte.

## Design system

- Tokens globaux dans `src/styles.css`.
- Dark/light/system via `ThemeService`.
- Shell desktop avec sidebar collapsible.
- Role contextuel:
  - Admin: analytique, supervision, gestion globale.
  - Agent: workflow rapide, facturation, encaissement.
- Notifications globales non bloquantes via `NotificationService` et `ToastComponent`.
- POST/PUT/PATCH/DELETE notifient automatiquement via interceptor.

## POS/Caisse

Concepts frontend:

- `CashRegister`: caisse physique/tablette/terminal.
- `CashSession`: utilisation active d'une caisse par un utilisateur.
- `CashApproval`: demande/validation admin.
- `CashAudit`: historique metier.
- `PosDeviceConfig`: imprimante, scanner, ticket, tiroir caisse par agent/caisse.

La configuration POS ne doit jamais redevenir globale.

## Produits

Les produits sont decomposes en composants metier:

- `product-pricing-config`: TVA, HT/TTC, marges.
- `product-unit-config`: hiérarchie logistique piece/carton/palette, conversions et prix indépendants par niveau.
- `product-stock-config`: seuils, alertes, quantites.
- `product-location-config`: disponibilite, emplacements, transferts.

Contrat technique: `docs/system_design.md`.

La creation produit reste CRUD simple. Les mouvements stock sont des actions dediees.

## Factures

Deux workflows distincts:

- Purchase Invoice: OCR score-only, fournisseur, entree stock.
- Sales Invoice: caisse, paiement, recu.

OCR doit assister et afficher le score. Il ne doit jamais valider automatiquement une facture.

## Commandes

```bash
npm run build
npm test -- --watch=false --browsers=ChromeHeadless
npm run desktop:start
npm run desktop:pack
```

`desktop:start` lance Electron apres un build Angular development. `desktop:pack` genere un installateur Windows NSIS dans `release/` et conserve `resources/smplite.db` comme seed : le backend applique ses migrations locales au premier demarrage. Ne pas lancer `pack:init-db`, qui estampille `schema.sql` en V36 sans appliquer toutes les migrations.

La notice de confidentialité partagée est `build/privacy-policy.txt`. Le packaging la copie dans les assets Angular et les ressources Electron pour le consentement de confidentialité dans l’application. Elle n’est pas une licence commerciale et ne bloque pas l’installation NSIS. Incrémenter `POLICY_REVISION` à chaque révision de son contenu afin que l’application exige une nouvelle acceptation.
