# INVOICE HEADER UX AUDIT — RC1.1.2.1

Date: 2026-07-10
Page: `sales-invoice.page.ts` (457 lines)
Audit type: Pre-refactoring baseline

---

## 1. Cartographie du header actuel

### 1.1 Hero section (lines 30–41)

```html
<section class="smp-card hero">
  <div>
    <span class="smp-pill">{{ hero_pill | translate }}</span>
    <h3>{{ hero_title | translate }}</h3>
    <p>{{ hero_desc | translate }}</p>
  </div>
  <div class="hero-badge">
    <span>{{ hero_stock | translate }}</span>
    <strong>{{ hero_out | translate }}</strong>
    <small>{{ facade.session.role() | smpEnum:'role' }}</small>
  </div>
</section>
```

### 1.2 Steps section (lines 43–49)

```html
<section class="steps" [attr.aria-label]="...">
  <div *ngFor="let step of steps(); trackBy: trackByIndex" [class]="step.state">
    <b>{{ step.index }}</b>
    <strong>{{ step.label | translate }}</strong>
    <span>{{ step.description | translate }}</span>
  </div>
</section>
```

### 1.3 Invoice Meta bar (lines 58–100)

```html
<section class="invoice-meta smp-card">
  <label>        → Invoice date      → <input type="date" [(ngModel)]="facade.invoiceDate">
  <div>          → Customer selector → pill + dropdown with search
  <div>          → Total lines       → facade.lines().length
  <div>          → Composition       → PRODUCT_ONLY / SERVICE_ONLY / MIXED badge
  <div>          → Stock KPI         → stockKpi() computed — total stock + low count alert
  <div>          → Total to pay      → facade.currencySvc.format(facade.totalTTC())
</section>
```

| Zone | Actuel | Problème | Action |
|------|--------|----------|--------|
| Titre facture | Héro textuel : "Desktop sale with guided payment" | Pas le numéro de facture ; texte marketing perçu comme titre de page. Pas lié à l'objet métier (la facture en cours). | Remplacer par titre dynamique (numéro facture ou "Nouvelle vente") |
| Numéro facture | Absent tant que facture non créée (dans `createdInvoice()` du Smart Dock) | Invisible pendant la saisie ; utilisateur ne peut pas référencer la facture avant validation backend. | Afficher numéro dès l'ouverture (avant même création backend) |
| Client | Selecteur dropdown dans carte meta | Fonctionnel mais pas hiérarchisé ; mélangé avec date, KPI, total. L'info client est noyée. | Card client dédiée |
| Date | `<input type="date">` dans carte meta | Formulaire basique, pas de Design System, pas de `app-smp-field`. | Utiliser `app-smp-field` ou card date |
| Statut | Absent avant création backend ; badges `paid/partial/not_paid` dans le reçu seulement | Aucun indicateur de statut visible dans le header pendant le workflow. | Ajouter statut (Brouillon / En cours / Payée / Partielle) |
| Paiement | Seulement le total TTC dans la barre meta | Le total est présent mais pas le mode de paiement ni l'avancement. Info paiement fragmentée (meta + payment summary panel). | Card paiement récapitulative |
| Actions | Smart Action Dock (bas de page) + paiement dans le panel | Deux points d'action ; le header n'a pas de boutons d'action. | Actions contextuelles dans le header (sauvegarde, retour, etc.) |

---

## 2. Responsabilité actuelle du header

### Ce que le header contient

| Élément | Responsabilité | Présent dans header? |
|---------|---------------|---------------------|
| Titre de page | Information | Oui (héro) |
| Numéro facture | Information | Non (manquant) |
| Sélection date | Saisie métier | ✅ Oui (`facade.invoiceDate`) |
| Sélection client | Saisie métier | ✅ Oui (`facade.selectedCustomer`) |
| Composition facture | Information (lecture seule) | ✅ Oui (`facade.invoiceComposition()`) |
| Stock KPI | Information (lecture seule) | ✅ Oui (`stockKpi()` computed) |
| Total à payer | Information | ✅ Oui (`facade.totalTTC()`) |
| Statut paiement | Information | Non (manquant avant création) |
| Mode paiement | Information | Non (dans payment summary panel) |
| Actions (imprimer, télécharger) | Action | Non (dans smart dock après création) |
| Workflow steps | Guidance | ✅ Oui (`steps()` computed) |
| Pills/étiquettes | Information | ✅ Oui (`smp-pill`, `composition-badge`) |

### Couplage identifié

| Couplage | Sévérité | Note |
|----------|----------|------|
| `facade.invoiceDate` | Mutable | Propriété mutable directement bindée via `[(ngModel)]` |
| `facade.selectedCustomer()` | Signal | OK — lecture seule dans template, mutation via `facade.selectCustomer()` |
| `facade.lines()` | Signal | OK — lecture seule (`.length`, stock KPI) |
| `facade.session.role()` | Signal | OK — lecture seule (héro badge) |
| `showCustomers` / `customerSearch` | Local state | OK — UI locale pour dropdown |
| `stockKpi()` computed | Lecture seule | OK — pure computed |
| `customerSearch$` Subject + debounce | Logique | OK — dans `ngOnInit()` |

**Conclusion :** Le header actuel mêle 3 responsabilités distinctes :
1. **Information** (titre, statut, total)
2. **Saisie** (date, client)
3. **Guidance** (workflow steps, KPI stock)

---

## 3. Dette Design System

### Ce qui utilise le Design System

| Élément | DS ? | Détail |
|---------|------|--------|
| `smp-card` hero | ✅ | OK |
| `smp-card` invoice-meta | ✅ | OK |
| `smp-pill` | ✅ | OK |
| `smp-page-host` (host) | ✅ | OK |
| `smp-inline-error` | ✅ | OK |
| Design tokens (`--smp-*`) | ✅ | Utilisés dans tous les styles |

### Ce qui n'utilise PAS le Design System

| Élément | Problème |
|---------|----------|
| `<input type="date">` | Input natif, pas `app-smp-field` |
| `.hero` card | Styles inline (`@media(max-width:820px){.hero{display:grid}}`), pas de composant DS dédié |
| `.steps` section | CSS inline complet : `.steps div`, `.steps div b`, `.steps div.done`, `.steps div.active`, `@keyframes stepPulse` — pas de composant DS |
| `.invoice-meta` grid | CSS inline complet : `grid-template-columns`, `.invoice-meta div`, `.invoice-meta span`, `.invoice-meta strong` — pas de composant DS |
| `.customer-selector` | CSS inline complet : `.customer-selector`, `.customer-pill`, `.customer-dropdown`, `.customer-option` — pas de composant DS |
| `.hero-badge` | CSS inline (non visible dans l'extrait car potentiellement défini ailleurs) |
| `.composition-badge` | CSS inline (`.service-only`, `.mixed`) |
| `button` (sans directive) | Boutons sans `smpButton` directive ni `smp-action-*` classes (`.clear-btn`, `.customer-option`) |

### Métrique dette Design System

- Lignes CSS inline : ~30 lignes dans le tableau `styles[]` pour le header (hero + steps + invoice-meta + customer-selector)
- Classes DS utilisées : 5 classes (`smp-card`, `smp-pill`, `smp-page-host`, `smp-inline-error`, `smp-danger`)
- Classes locales : ~40 classes CSS définies dans le composant
- Composants DS utilisables mais absents : `app-page-header`, `app-smp-field`, `smpButton`

---

## 4. Nouvelle structure UX proposée

### Cible

```
┌──────────────────────────────────────────────────────────┐
│ ← Retour (bouton navigation)                              │
│                                                           │
│ [Eyebrow]  Facture de vente                               │
│                                                           │
│ ╔══════════════════╗  ╔══════════════════╗               │
│ ║     Client       ║  ║    Paiement      ║               │
│ ║  Mohamed         ║  ║  En attente      ║               │
│ ║  + fidélité      ║  ║  Total: 45.20€   ║               │
│ ╚══════════════════╝  ╚══════════════════╝               │
│                                                           │
│ ╔══════════════════╗  ╔══════════════════╗               │
│ ║     Date         ║  ║    Statut        ║               │
│ ║  10/07/2026      ║  ║  Brouillon       ║               │
│ ╚══════════════════╝  ╚══════════════════╝               │
└──────────────────────────────────────────────────────────┘
```

### Principes

1. **Hiérarchie verticale claire** — pas de grille uniforme où tout est mélangé
2. **Cards métier** — chaque bloc a une responsabilité (Client, Paiement, Date, Statut)
3. **Numéro facture visible** — même avant création backend
4. **Statut visible** — tout le long du workflow (Brouillon → En cours → Payée)
5. **Actions dans le header** — sauvegarde brouillon, retour, actions contextuelles via `<ng-content>` dans `app-page-header`

---

## 5. Responsive

### Desktop POS (>1180px)
Header complet : 4 cards (Client, Paiement, Date, Statut) + titre + actions

### Tablette (820-1180px)
Grille 2×2 pour les cards
Titre reduit (pas de description)

### Mobile / Petit écran (<820px)
Stack vertical : titre → cards en 1 colonne
Informations essentielles seulement : Client + Total + Statut
Date et métriques secondaires disponibles via expansion

---

## 6. RTL

### Audit actuel

```css
:host-context(html[dir="rtl"]) .invoice-meta{direction:rtl}
```

Uniquement `direction:rtl` sur la grille `.invoice-meta`. Pas de support RTL pour :
- `.hero` section
- `.customer-dropdown` (position: absolute — dépend de left/right)
- `.customer-pill` (flex-direction implicite)
- `.steps` (pas de direction RTL)
- `input[type="date"]` (comportement natif variable selon navigateur)

**Problème :** Les dropdowns et sélecteurs ne sont pas testés en RTL. Le `inset-inline-start` utilisé dans `app-page-header` est correct, mais le header actuel n'utilise pas cette approche (il utilise `left`/`right` ou direction standard).

---

## 7. Problèmes identifiés

### P0 — Critique

| ID | Problème | Détail |
|----|----------|--------|
| H1 | Pas de titre facture | Le numéro de facture n'est pas visible avant validation backend ; le titre "Desktop sale with guided payment" est un texte marketing, pas un titre métier. |
| H2 | Info client noyée | Le sélecteur client est mélangé dans une grille avec date, KPI, total. Pas de hiérarchie — l'utilisateur cherche l'info client et ne la trouve pas immédiatement. |
| H3 | Statut invisible | Aucun indicateur de statut dans le header ; les badges `paid/partial` sont uniquement dans le `receipt-box` en bas du panel paiement. |

### P1 — Important

| ID | Problème | Détail |
|----|----------|--------|
| H4 | Pas de `app-page-header` | Le composant DS existe et est utilisé par la page détail (`sales-invoice-detail.page.ts`), mais pas par la page vente. |
| H5 | CSS header inline | ~30 lignes de CSS inline dans le composant pour le header (hero + steps + invoice-meta). |
| H6 | Aucun `app-smp-field` | Le champ date est un `<input>` natif sans wrapper DS. |

### P2 — Amélioration

| ID | Problème | Détail |
|----|----------|--------|
| H7 | `.steps` n'est pas un composant DS | Workflow steps avec CSS inline et animation — pourrait être extrait en composant réutilisable. |
| H8 | Back navigation absente | Pas de bouton "← Retour" dans le header de la page vente (alors que la page détail en a un). |
| H9 | Pas d'actions dans le header | Les boutons "Sauvegarder brouillon" et "Vider le panier" sont dans `.composer-actions`, pas dans le header. |
| H10 | Support RTL incomplet | Seulement `.invoice-meta{direction:rtl}` ; pas de garantie pour dropdowns, pills, steps. |

---

## 8. Décision : Option A ou B ?

### Critère

> Si une partie possède sa propre responsabilité métier et son propre cycle d'évolution, elle devient un composant.

### Analyse

Le header de la page vente a :
- **Saisie métier** : date (modifiable), client (sélectionnable)
- **Affichage métier** : statut, numéro facture, composition, total, stock KPI
- **Guidance** : workflow steps

Le premier cycle d'évolution est **cet audit + refactoring**.
Les cycles futurs incluront :
- Extraction du client selector (couplé à `showCustomers`, `customerSearch$`)
- Migration du workflow steps en composant réutilisable
- Support RTL complet

Le cycle d'évolution est suffisamment riche pour justifier un composant dédié.

### Verdict

**Option B — `invoice-header.component.ts`**

| Raison | Détail |
|--------|--------|
| Responsabilité claire | Le header gère l'identité de la facture (numéro, date, client, statut, total) |
| Cycle d'évolution propre | Extraction future du client selector, steps, responsive — tout dans un périmètre défini |
| Réutilisabilité | Potentiel : partager avec la page détail (qui a son propre header mais pourrait être harmonisé) |
| Testabilité | Composant isolé = tests unitaires isolés |

### Architecture cible

```
sales-invoice.page
├── app-page-header          ← Titre + actions (DS standard)
├── invoice-header           ← Métier facture (date, client, statut, total)
├── app-customer-insights    ← (déjà existant)
├── active-workspace
│   ├── lines-panel
│   │   ├── line-composer
│   │   ├── line-grid
│   │   └── line-footer
│   └── payment-panel
│       └── app-payment-summary
└── smart-action-dock
```

---

## 9. Plan de migration

### Commit RC1.1.2.1 — Audit + Décision
**Ce document.** Aucun code.

### Commit RC1.1.2.2 — Extraction `InvoiceHeaderComponent`
- Créer `src/app/features/invoices/components/invoice-header.component.ts`
- Déplacer : `hero` → `app-page-header`, `invoice-meta` → `invoice-header`
- Garder `.steps` dans la page pour l'instant (pourrait être extrait plus tard)
- Déplacer CSS : `.invoice-meta`, `.customer-selector`, `.hero` → composant
- Déplacer translation keys concernées
- Inputs : `invoiceDate`, `customerLabel()`, `selectedCustomer()`, `customers()`, `totalLines`, `totalTTC`, `composition`, `stockKpi`, `createdInvoice` (pour statut)
- Outputs : `dateChange`, `customerSelect`, `customerSearch`, `customerClear`
- Supprimer CSS inline du page host
- Ajuster responsive

### Commit RC1.1.2.3 — Redesign UX
- Remplacer la grille `.invoice-meta` par des cards métier (Client, Paiement, Date, Statut)
- Ajouter numéro facture dans le header (même avant création)
- Ajouter statut visible (Brouillon / En cours / Payée / Partielle)
- Utiliser `app-page-header` pour le titre + actions
- Utiliser `app-smp-field` pour la date
- Ajouter bouton ← Retour

### Commit RC1.1.2.4 — Responsive + RTL
- Vérifier toutes les cards en responsive
- Ajouter RTL support pour tous les nouveaux sélecteurs/cards
- Tester `inset-inline-start` vs `left`/`right`
- Tester dropdown client en RTL
- Tester `input[type="date"]` en RTL (ou remplacer par un custom)

---

## 10. Métriques cibles

| Métrique | Actuel | Cible |
|----------|--------|-------|
| Lignes CSS inline header (page) | ~30 lignes | 0 (tout dans composant) |
| Composants DS utilisés | 5 classes | 8+ (app-page-header, app-smp-field, smpButton, etc.) |
| Dépendances directes facade (template) | ~6 | < 4 (via inputs) |
| Actions header | 0 | 3+ (retour, sauvegarde, actions contextuelles) |
| Statut visible | Non | Oui (en permanence) |
| Numéro facture visible | Non | Oui (dès que disponible) |
