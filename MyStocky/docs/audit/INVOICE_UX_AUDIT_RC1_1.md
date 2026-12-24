# Invoice UX Audit — RC1.1

**Date:** 2026-07-10
**Scope:** Sales invoice page only (`/app/invoices/sale`)
**Constraint:** No refactoring during audit — pure observation

---

## 1. Structure de la page

### Fichiers audités

| Fichier | Lignes | Template | Styles | Type |
|---------|--------|----------|--------|------|
| `sales-invoice.page.ts` | 531 | Inline (lignes 27–346) | Inline (lignes 348–374) | Standalone, OnPush |
| `invoice-facade.service.ts` | 628 | — | — | `@Injectable({providedIn: 'root'})` |
| `invoice-domain.service.ts` | 290 | — | — | `@Injectable({providedIn: 'root'})` |
| `invoice-business-item.component.ts` | 617 | Inline | Inline | Standalone, OnPush |
| `invoice-page-skeleton.component.ts` | 100 | Inline | Inline | Standalone |
| `invoice-keyboard-shortcuts.service.ts` | 70 | — | — | `@Injectable({providedIn: 'root'})` |
| `quick-sale.page.ts` | 435 | Inline | Inline | Standalone, OnPush |

### Sections du template

| Zone | Composant actuel | Rôle | Action prévue |
|------|------------------|------|---------------|
| **Skeleton loader** | `<app-invoice-page-skeleton>` | Loading state (conditionnel) | Conserver |
| **Hero** | Inline (`.smp-card.hero`) | Titre, description, badge rôle/stock | Garder |
| **Workflow steps** | Inline (`.steps`) | Indicateur 3 étapes (scan, control, pay) | Garder |
| **Error display** | Inline (`.smp-inline-error`) | Message d'erreur inline | Garder |
| **Meta bar** | Inline (`.invoice-meta`) | Date, client, nb lignes, composition, stock KPI, total | Garder |
| **Customer insights** | `<app-customer-insights-panel>` | Panel insight client (conditionnel) | Conserver |
| **Product search** | `<app-product-business-search>` | Recherche/scan produit | Conserver |
| **Line grid** | `<app-invoice-business-item>` × N | Ligne de panier (qty, prix, remise, total) | Refactor UX |
| **Payment panel** | Inline (`.payment-panel`) | Modes paiement, montant, numpad, récap | **Migrer → `payment-summary`** |
| **Smart action dock** | Inline (`.smart-action-dock`) | Barre sticky bas de page | Garder |
| **Receipt box** | Inline (`.receipt-box`) | Après création: statut, progrès, téléchargement | Garder |

### Dépendances directes

| Service | Fichier | Rôle |
|---------|---------|------|
| `InvoiceFacade` | `services/domain/invoice-facade.service.ts` | State manager central (signals) |
| `InvoiceDomainService` | `services/domain/invoice-domain.service.ts` | Logique métier pure (validation, composition, line mgmt) |
| `InvoiceRepository` | `data/invoice.repository.ts` | API HTTP (CRUD factures + paiement) |
| `InvoiceIntentFactory` | `services/invoice-intent.factory.ts` | Émission événements Intent/Causal |
| `InvoiceInventoryLineService` | `services/invoice-inventory-line.service.ts` | Hydratation stock des lignes |
| `StockResolver` | `services/stock-resolver.service.ts` | Résolution disponibilité stock |
| `ServiceRegistry` | `services/service-registry.service.ts` | Catalogue dynamique des services |
| `BillingEngine` | `services/billing/billing-engine.service.ts` | Stratégie de facturation (Strategy pattern) |
| `PricingResolver` | `services/pricing-resolver.service.ts` | Résolution prix unitaire |
| `LocationResolver` | `services/location-resolver.service.ts` | Normalisation code emplacement |
| `InvoiceKeyboardShortcutsService` | `services/invoice-keyboard-shortcuts.service.ts` | Raccourcis clavier |

---

## 2. Flux métier complet

```
Ouverture page
    │ facade.init()
    │   ├── serviceRegistry.load()          ← GET /admin/services/definitions
    │   └── inventory.loadActiveLocationMap() ← GET /api/stock/locations/active
    ▼
Attente loading (facade.loading())
    │
    ▼
Template principal affiché
    │
    ├── Étape 1 (activeStep = 1)
    │   ├── Recherche/scan produit
    │   │   ├── ProductBusinessSearchComponent (debounce 300ms)
    │   │   ├── BarcodeScannerService (onProductScanned)
    │   │   └── facade.addProductLine(product)
    │   │       ├── domainService.addProductLine()       ← logique incrément/ligne
    │   │       ├── domainService.hydrateLineStock()     ← GET stock/locations/{code}/products/{id}
    │   │       └── touchCart()
    │   │
    │   ├── Ajout service manuel
    │   │   └── facade.addServiceLine(type)
    │   │       └── domainService.addServiceLine()
    │   │
    │   ├── Ajout ligne libre
    │   │   └── facade.addManualLine()
    │   │
    │   └── Édition ligne (qty, prix, remise, suppression)
    │       └── InvoiceBusinessItemComponent (via @Outputs)
    │
    ├── Étape 2 (activeStep = 2)
    │   ├── facade.validatePayment()
    │   │   ├── domainService.validate(lines)           ← validation métier
    │   │   ├── repository.create(createRequest, idempotencyKey)  ← POST /factures
    │   │   ├── repository.pay(invoice.id, payRequest, idempotencyKey) ← PATCH /factures/{id}/paiement
    │   │   └── intentFactory.sale() + intentFactory.payment()
    │   │
    │   └── Erreur → rollbackPayment()
    │       ├── repository.cancel()                      ← PATCH /factures/{id}/annulation
    │       └── repository.delete()                      ← DELETE /factures/{id}
    │
    └── Étape 3 (activeStep = 3)
        └── Affichage receipt-box
            ├── downloadReceipt()  ← POST /export/factures/{id}/receipt (PDF)
            ├── downloadExcel()    ← POST /export/factures/{id}/receipt (Excel)
            └── newSale() | continuePayment()
```

### Points critiques du flux

| Étape | Services appelés | State utilisé | Erreurs possibles | Loading | Vide |
|-------|-----------------|---------------|-------------------|---------|------|
| Init | `serviceRegistry`, `inventory` | `loading()` | Location load fail | skeleton | N/A |
| Add product | `domainService`, `stock hydration` | `lines()`, `lineSuggestions()` | Stock hydration fail, déjà créé | `stockLoading` par ligne | empty cart msg |
| Add service | `domainService` | `lines()` | Service inactif | `servicesLoading()` | N/A |
| Edit line | `domainService` | `lines()` | Stock insuffisant | `stockLoading` | N/A |
| Validate | `domainService.validate()` | `paymentDisabled()` | Ligne vide, stock, total zero | N/A | N/A |
| Create+Pay | `repository.create()` + `repository.pay()` | `transactionState` | HTTP 0, timeout, validation backend | `saving()` | N/A |
| Rollback | `repository.cancel()/delete()` | `transactionState: 'failed'` | Rollback fail | N/A | N/A |

---

## 3. Recherche Produit

Le composant `ProductBusinessSearchComponent` est déjà bien architecturé:

| Caractéristique | Statut | Détail |
|----------------|--------|--------|
| **Composant** | `app-product-business-search` | 213 lignes, standalone, OnPush |
| **Recherche** | API via `ProductRepository.search()` | Requête GET avec terme |
| **Debounce** | 300ms | `debounceTime(300)` |
| **Suggestions** | Dropdown inline (max 6) | `suggestions` signal |
| **Navigation clavier** | Non implémentée dans le composant | Dépend du handler clavier natif |
| **Focus automatique** | Oui | `ngAfterViewInit → focusInput()` |
| **Scan barcode** | Oui | `BarcodeScannerService.onProductScanned` → `facade.addProductLine()` |
| **Après ajout** | Focus retour sur input | Géré manuellement |

**Problème UX:** Après ajout d'un produit (Entrée ou clic), le focus reste sur l'input de recherche mais certaines occurrences perdent le focus complet. Pas de mécanisme garanti de "prêt pour le prochain scan".

---

## 4. Tableau des lignes facture

Le composant `InvoiceBusinessItemComponent` (617 lignes) gère l'affichage et l'édition d'une ligne de panier.

### Structure actuelle d'une ligne:

| Colonne | Type | Éditable |
|---------|------|----------|
| Produit (nom + badge) | Texte + badge (produit/libre/service) | Oui (input text) |
| Quantité | Stepper (- / input / +) | Oui |
| Unité | Select dropdown | Oui |
| Prix unitaire | Input number | Oui |
| Remise | Toggle %/montant + input | Oui |
| Total | Texte calculé | Non (readonly) |
| Supprimer | Bouton × | Oui |

### Analyse

| Critère | Statut |
|---------|--------|
| **Affichage desktop** | Grid avec `table-head` + lignes. Largeur fixe mais non responsive. |
| **Responsive** | Breakpoint 1180px → colonne unique, 820px → stacking |
| **Édition quantité** | Stepper avec +/− boutons + input direct |
| **Édition prix** | Input number avec step 0.001 |
| **Remise** | Toggle PERCENT/FIXED avec input. Bien implémenté. |
| **Suppression ligne** | Oui, avec confirmation implicite |
| **Recalcul automatique** | `touchCart()` → `totalTTC` computed signal |
| **Mutation** | Immutable via `replaceLineById()` avec spread operator |
| **Stock par ligne** | Badge stock (low/ok), stock multi-emplacement |
| **Loading** | `skeleton-pulse` CSS sur ligne en cours d'hydratation |

**Problème:** Le template de ligne fait ~70 lignes de HTML dans `invoice-business-item.component.ts` (lignes 122–617). C'est un monolithe qui mélange présentation, édition, stock, remise et suggestions.

---

## 5. Encaissement

### Situation actuelle — entièrement inline dans `sales-invoice.page.ts`

Le panel de paiement (`.payment-panel`, lignes 209–322) est un **bloc inline** dans le template de la page. Il n'y a PAS de composant `payment-summary` dédié.

### Architecture de l'encaissement

```
payment-panel (inline dans sales-invoice.page.ts)
│
├── Payment head: total TTC
│
├── Payment modes (4 boutons):
│   ├── ESPECES (CASH)
│   ├── TICKET_RESTAURANT (TR)
│   ├── TPE
│   └── CHEQUE (CHQ)
│
├── Cash flow (conditionnel: ESPECES)
│   ├── Input montant reçu
│   └── NumericPadComponent
│
├── Ticket restaurant (conditionnel: TICKET_RESTAURANT)
│   ├── Dénominations (6, 7, 8, 10, 20)
│   ├── Form (quantité + identifiants)
│   └── Total ticket
│
├── Reference input (conditionnel: TR/CHEQUE)
│
├── Payment grid (4 cellules):
│   ├── Montant reçu
│   ├── Montant imputé (envoyé au backend)
│   ├── Restant
│   └── Monnaie / Surplus ticket
│
├── Warning hint (conditionnel: paymentDisabled)
│
├── Quick actions (2 boutons):
│   ├── "Paiement exact" (smp-action-secondary)
│   └── "Encaisser" (smpButton variant primary) ← déclenche facade.validatePayment()
│
└── Receipt box (conditionnel: createdInvoice)
    ├── Status pill (paid/partial)
    ├── Référence
    ├── Montants (payé / restant)
    ├── Barre de progression
    └── Actions (PDF, Excel, nouvelle vente, collecter reste)
```

### Qui possède l'état ?

| Propriété | Propriétaire | Type |
|-----------|-------------|------|
| `receivedAmount` | `InvoiceFacade` | Mutable (propriété simple) |
| `paymentMode` | `InvoiceFacade` | Mutable |
| `paymentReference` | `InvoiceFacade` | Mutable |
| `selectedTicketValue` | `InvoiceFacade` | Mutable |
| `ticketQuantity` | `InvoiceFacade` | Mutable |
| `ticketIdentifiers` | `InvoiceFacade` | Mutable |
| `lines()` | `InvoiceFacade` | `signal<>` |
| `createdInvoice()` | `InvoiceFacade` | `signal<>` |
| `totalTTC()` | `InvoiceFacade` | `computed` |
| `transactionState()` | `InvoiceFacade` | `signal<>` |
| `saving()` | `InvoiceFacade` | `signal<>` |
| `error()` | `InvoiceFacade` | `signal<>` |

**Problème:** les propriétés de paiement (`receivedAmount`, `paymentMode`, etc.) sont des propriétés **mutables (non-signal)** sur la façade. Cela fonctionne avec `OnPush` car le template les référence directement et le changement de détection est déclenché manuellement ou via les `(ngModelChange)` events, mais ce n'est pas idiomatique pour une architecture signaux.

### Qui déclenche `createInvoice()` et `payment()` ?

Une seule méthode: `facade.validatePayment()` (lignes 300–348 de `invoice-facade.service.ts`)

```
validatePayment()
    │
    ├── Vérifie paymentDisabled()
    ├── buildCreateRequest() → InvoiceCreateRequest
    ├── buildPaymentRequest() → InvoicePaymentRequest
    ├── intentFactory.sale(createRequest, payRequest)   ← causal/sourcing
    ├── Si PAS d'invoice existante:
    │   └── repository.create(createRequest, idempotencyKey)
    │       └── switchMap → repository.pay(invoice.id, payRequest, idempotencyKey)
    │
    └── Si invoice existante (draft → paiement):
        └── of(invoice) → switchMap → repository.pay(invoice.id, payRequest, idempotencyKey)
```

### Gestion erreur HTTP 0 (réseau)

Pas de gestion spécifique pour HTTP 0. L'`extractError()` (ligne 611) gère les `HttpErrorResponse` génériques mais sans timeout ni retry.

### Gestion rollback création/paiement

Si `create()` réussit mais `pay()` échoue:

```
transactionState → 'failed'
error → message d'erreur
→ rollbackPayment()
    ├── repository.cancel(invoice.id, motif)
    │   └── catchError → repository.delete(invoice.id)
    │       └── catchError → of(undefined)   ← fail silencieux
    └── reset: createdInvoice = null, transactionState = 'idle'
```

**Problème P1:** Si le rollback échoue (cancel + delete échouent), `transactionState` passe à `'idle'` même si l'invoice existe toujours dans le backend. Aucune notification à l'utilisateur.

### Bouton disabled/loading

| Bouton | Loading | Disabled | Condition |
|--------|---------|----------|-----------|
| Paiement exact | Non | `saving() \|\| totalTTC <= 0 \|\| isTicketRestaurant()` | Classe `smp-action-secondary` |
| Encaisser (validate) | `saving()` | `paymentDisabled()` | `smpButton variant="primary"` |
| Nouvelle vente | Non | Non | `smpButton variant="primary"` |

---

## 6. Services (Installation/Livraison)

### Architecture actuelle

```
ServiceDefinition (modèle statique)
├── type: string
├── labelKey: string
├── icon: string (SVG path)
├── unit: string
├── defaultUnitPrice: number
└── defaultDesignation: string

ServiceConfig (config dynamique backend)
├── serviceType: string
├── isActive: boolean
├── isBillable: boolean
├── taxApplicable: boolean
├── mandatory: boolean
├── defaultUnitPrice?: number
├── sortOrder?: number
└── defaultCost?: number

ServiceRegistry (service frontend)
├── load() → GET /admin/services/definitions
├── getBillable() → ServiceWithConfig[]
└── fallback: 4 hardcodés (MAINTENANCE, LIVRAISON, INSTALLATION, SERVICE)
```

### Flux ajout service dans facture

```
Bouton service (dans line-composer)
    │
    ├── facade.addServiceLine(type)
    │   └── domainService.addServiceLine(lines, type)
    │       ├── Crée InvoiceLineDraft avec { isService: true, unitPrice: registry.getDefaultUnitPrice(type) }
    │       └── Ajoute aux lignes
    │
    └── Nouvelle ligne apparaît dans le grid
        ├── Designation = defaultDesignation
        ├── Prix = defaultUnitPrice (éditable)
        └── Badge "SERVICE"
```

### Problèmes identifiés

| Problème | Sévérité | Description |
|----------|----------|-------------|
| **Prix par défaut à 0** | P1 | Si `defaultUnitPrice` n'est pas configuré dans le backend, le service s'ajoute avec un prix de 0. L'utilisateur doit le corriger manuellement — source d'erreur. |
| **Pas de catalogue visuel** | P2 | Les services sont affichés comme des boutons plats dans la barre d'outils. Pas de distinction claire entre Installation (fixe ~50 DT) et Livraison (variable selon distance). |
| **Validation backend absente** | P2 | Le frontend envoie `prixTtcSaisi: true` pour les services. Le backend n'a pas de validation de plage de prix. |
| **TVA implicite** | P2 | `taxApplicable` existe dans `ServiceConfig` mais n'est pas utilisé par le frontend pour afficher/avertir du taux de TVA appliqué. |

### Quick Sale — Dialog service

Le `QuickSalePage` a une approche différente: dialog modal pour la sélection service (lignes 62–79):

```
Bouton service
    ↓
Dialog overlay
    ├── Prix (input number, pré-rempli avec defaultUnitPrice)
    ├── Commentaire (input text, optionnel)
    └── Confirmer / Annuler
    ↓
Nouvelle ligne QuickSaleLine avec { serviceType, prix, commentaire }
```

**C'est mieux que la page facture pleine** car l'utilisateur voit et valide le prix avant l'ajout.

---

## 7. Design System Gaps

| Élément | Composant cible | Actuel dans la facture | Statut |
|---------|----------------|----------------------|--------|
| **Bouton principal** | `button[smpButton]` ✓ | `smpButton variant="primary"` utilisé (validate, draft, new, receipt) | ✅ Partiel |
| **Bouton secondaire** | `button[smpButton]` | `smp-action-secondary` classe CSS custom | ❌ Pas smpButton |
| **Champ formulaire** | `<app-smp-field>` | Pas utilisé dans `sales-invoice.page.ts` | ❌ |
| **Input nombre** | `<app-smp-number-input>` | Pas utilisé dans la facture | ❌ |
| **Input texte** | `<app-smp-field>` | Pas utilisé | ❌ |
| **Loading** | `<app-skeleton-list>` | `<app-invoice-page-skeleton>` custom | ⚠️ Existe mais dédié |
| **Error** | `<app-error-state>` | Inline custom (`.smp-inline-error`) | ❌ |
| **Empty state** | `<app-empty-state>` | Inline custom (`.empty-cart`) | ❌ |
| **Toast** | `ToastService` | Non utilisé (errors via facade.error signal) | ❌ |
| **Payment modes** | Nouveau composant | Boutons inline | ❌ |
| **Numpad** | `NumericPadComponent` | Utilisé | ✅ |
| **Customer search** | Nouveau composant | Dropdown inline custom | ❌ |

**Note:** `QuickSalePage` utilise `SmpButtonComponent`, `SmpFieldComponent`, `EmptyStateComponent`, `ErrorStateComponent`, `SkeletonListComponent` — bien mieux aligné que la page facture complète.

---

## 8. Problèmes et plan de refactoring

### Problèmes

**P0 (bloquant):**
- Aucun composant `payment-summary` dédié — tout le paiement est inline (120+ lignes de template)
- `receivedAmount`, `paymentMode`, etc. sont des propriétés mutables et non des signaux — incohérent avec le reste de l'architecture

**P1 (important):**
- Après `validatePayment()` échouée (create OK, pay KO), rollback silencieux sans notification utilisateur
- SMART action dock duplique les boutons du payment panel — complexité inutile
- Service ajouté avec `defaultUnitPrice = 0` → prix à 0 sans avertissement

**P2 (souhaitable):**
- Template de ligne (`InvoiceBusinessItemComponent`) = 617 lignes — difficile à maintenir
- Pas de guideline visuelle pour les services (installation vs livraison vs maintenance)
- Focus perdu après ajout produit dans certains cas
- `smp-field` non utilisé dans la page facture complète (utilisé dans QuickSale)

### Plan de refactoring

```
RC-1-FREEZE
    │
    ├── RC1.1.1 — Payment Summary Component
    │   ├── Créer shared/ui/payment-summary.component.ts
    │   ├── Migrer: modes paiement, récap, numpad, grille montants
    │   ├── Migrer: receipt box (après création)
    │   └── Remplacer bloc inline dans sales-invoice.page.ts
    │
    ├── RC1.1.2 — Invoice Layout
    │   ├── Aligner sales-invoice.page.ts sur le Design System
    │   ├── Remplacer smp-action-secondary → button[smpButton]
    │   ├── Remplacer inputs inline → app-smp-field + app-smp-number-input
    │   ├── Remplacer empty-cart inline → app-empty-state
    │   ├── Remplacer inline error → app-error-state + ToastService
    │   └── Nettoyer smart-action-dock (éviter duplication)
    │
    ├── RC1.1.3 — Service Catalog UX
    │   ├── Ajouter visuel catalogue services (type, prix, TVA)
    │   ├── Dialog confirmation prix avant ajout (comme QuickSale)
    │   └── Afficher TVA appliquée par service
    │
    └── RC1.1.4 — Keyboard & Focus UX
        ├── Garantir focus après ajout produit
        ├── Navigation clavier dans suggestions dropdown
        └── Gestion erreur HTTP 0 + timeout
```

### Métriques de succès

| Métrique | Actuel | Cible |
|----------|--------|-------|
| Lignes template `sales-invoice.page.ts` | 320 | < 200 |
| Composants design system utilisés | 3/12 | 10/12 |
| `payment-summary` | Inline | Composant dédié |
| Propriétés mutables (non-signal) | 6 | 0 |
| Covered by `app-error-state` | Non | Oui |
| Covered by `ToastService` | Non | Oui |
