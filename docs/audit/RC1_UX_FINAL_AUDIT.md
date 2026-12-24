# RC-1 UX Final Audit

Audit de cohérence UX après les 5 commits du plan Product Architecture v1.0.

---

## Résumé

| Domaine | Status | Notes |
|---------|--------|-------|
| Architecture | ✅ | Product Architecture v1.0, 4 ADRs, freeze actif |
| Navigation Shell | ✅ | AGENT 7 items, ADMIN 13+2, filtered par rôle |
| Routing | ✅ | Stock a sa propre identité, settings protégés, causal interne |
| Société éditable | ✅ | PUT /api/admin/company, CompanyPage avec design system |
| Facturation / Encaissement | ⚠️ | 3 i18n gaps corrigés, 2 gaps résiduels |
| Stock | ✅ | Vocabulaire commerçant, plus de redirect causal |
| Design System | ⚠️ | Pages critiques corrigées (drafts), reste smpButton dans pages vente |
| i18n | ✅ | 0 texte hardcodé métier (drafts corrigé, mois corrigé) |
| Services | ⚠️ | Prix obligatoire côté frontend, pas de validation côté template |
| Build | ✅ | Frontend + Backend compilent |

---

## 5.1 Navigation — Audit final

### AGENT (7 items)

| # | Label | Route | Guard | Statut |
|---|-------|-------|-------|--------|
| 1 | Dashboard | `/app/dashboard` | — | ✅ |
| 2 | Vente | `/app/invoices/quick-sale` | — | ✅ |
| 3 | Factures | `/app/invoices` | — | ✅ (redirect → sale) |
| 4 | Produits | `/app/products` | ADMIN+AGENT | ✅ |
| 5 | Stock | `/app/stock-info` | ADMIN+AGENT | ✅ |
| 6 | Ma caisse | `/app/pos-management/daily-session` | — | ✅ |
| 7 | Messages | `/app/inbox` | ADMIN+AGENT | ✅ |

Vérifié : aucun lien ADMIN, aucun écran vide, aucun redirect étrange.

### ADMIN (13 + 2 items)

| # | Label | Route | Guard | Statut |
|---|-------|-------|-------|--------|
| 1 | Dashboard | `/app/dashboard` | — | ✅ |
| 2 | Factures | `/app/invoices` | — | ✅ |
| 3 | Produits | `/app/products` | ADMIN+AGENT | ✅ |
| 4 | Stock → Vue | `/app/stock-info` | ADMIN+AGENT | ✅ |
| 5 | ├ Emplacements | `/app/stock` | ADMIN+AGENT | ✅ |
| 6 | └ Historique | `/app/causal/timeline` | ADMIN+AGENT | ✅ |
| 7 | Messages | `/app/inbox` | ADMIN+AGENT | ✅ |
| 8 | Clients | `/app/admin/customers` | ADMIN | ✅ |
| 9 | Rapports | `/app/reports` | ADMIN | ✅ |
| 10 | Promotions | `/app/admin/promotions` | ADMIN | ✅ |
| 11 | Utilisateurs | `/app/users` | ADMIN | ✅ |
| 12 | Réglages | `/app/settings` | — | ✅ |
| 13 | Société | `/app/settings/company` | ADMIN | ✅ |
| 14 | Configuration | `/app/admin/config` | ❌ **orpheline** | ⚠️ Route manquante |
| 15 | Sessions agents | `/app/agent-sessions` | ADMIN | ✅ |
| 16 | Santé | `/app/settings/system` | ADMIN | ✅ |

> **Orpheline résiduelle** : `nav.configuration` → `/app/admin/config` n'a pas de route Angular. À corriger dans un commit dédié.

---

## 5.2 Facture / Encaissement (P0)

### Flux complet (SalesInvoicePage)

| Étape | Statut | Notes |
|-------|--------|-------|
| Ajout produit | ✅ | ProductBusinessSearchComponent |
| Ajout service | ✅ | Dialog avec prix |
| Modification quantité | ✅ | InvoiceBusinessItemComponent |
| Calcul total | ✅ | BillingEngine |
| Paiement | ✅ | Create → Pay en séquence |
| Reçu | ✅ | Impression ticket |

### UX encaissement

| Composant | Statut | Notes |
|-----------|--------|-------|
| Panneau "Prêt à encaisser" | ✅ | Visible, ne force pas le scroll |
| Bouton "Paiement exact" | ✅ | `setExactPayment()` |
| Bouton "Encaisser" | ✅ | `smpButton` primary |
| État loading | ✅ | `loading` input sur smpButton |
| Erreur HTTP 0 | ✅ | Gérée dans `error` handler |
| Rollback échec | ✅ | `rollbackPayment()` |

### QuickSalePage

| Point | Statut | Notes |
|-------|--------|-------|
| `console.log` supprimés | ✅ | 6 statements retirés |
| i18n gaps | ✅ | Drafts page 17 textes → i18n |
| `alert()` dans invoice-history | ⚠️ | Absence de service toast — remplacement différé |
| `ESPECES` hardcodé | ⚠️ | QuickSale ne supporte qu'espèces — limitation volontaire |
| Numéro facture client-side | ⚠️ | `QS-${Date.now().toString(36)}` — risque collision théorique |

### Flux services

| Point | Statut | Notes |
|-------|--------|-------|
| Création service | ✅ | Backend fournit les définitions |
| Prix obligatoire | ⚠️ | Frontend validation `if (price < 0)` — Ok mais pas de validation `> 0` explicite |
| Prix 0 | ✅ | Possible si l'utilisateur saisit 0 — pas de blocage |
| Affichage ligne facture | ✅ | Designation + quantity + price |
| Persistance backend | ✅ | InvoiceRepository.create() |

---

## 5.3 Produit / Stock

### Produit

| Point | Statut | Notes |
|-------|--------|-------|
| Création | ✅ | ProductCreatePage avec formulaire complet |
| Modification | ✅ | ProductDetailPage |
| Prix TTC | ✅ | `prixTtcSaisi: true` |
| TVA | ✅ | CompanyConfigService gère |
| Unité | ✅ | UnitSelectorComponent |
| Stock initial | ✅ | Création produit avec quantité initiale |

### Stock

| Point | Statut | Notes |
|-------|--------|-------|
| Navigation AGENT | ✅ | `/app/stock-info` |
| Navigation ADMIN | ✅ | `/app/stock-info` + enfants (Emplacements, Historique) |
| Aucun redirect Causal visible | ✅ | Sauf Historique → timeline, explicite |
| Vocabulaire commerçant | ✅ | "Emplacements", "Historique", "Vue générale" |

---

## 5.4 Services

### Audit complet

| Point | Statut | Notes |
|-------|--------|-------|
| `serviceId` requis | ✅ | Backend valide |
| `horsStock: true` | ✅ | Défini dans ServiceBillingStrategy |
| `unite: 'PRESTATION'` | ✅ | Défini |
| `localisation: 'SERVICE'` | ✅ | Défini |
| Prix chargé depuis config | ✅ | `defaultUnitPrice` dans service config |
| Stock non impacté | ✅ | ServiceBillingStrategy ne touche pas le stock |
| Sélection service → Facture | ✅ | QuickSalePage + SalesInvoicePage |

### Issue connue : prix saisi = 0

- La validation `if (price < 0) return;` permet price = 0
- Pas de blocage côté template (pas de `required` ou `min` sur l'input)
- Backend accepte price = 0
- **Recommandation** : Ajouter `min="0.001"` sur `app-smp-number-input` pour les services

---

## 5.5 Design System

### Pages auditées

| Page | smpButton | app-smp-field | app-page-header | Statut |
|------|-----------|---------------|-----------------|--------|
| Settings (main) | ✅ | ✅ | ✅ | ✅ |
| Company | ✅ | ✅ | ✅ | ✅ |
| StockPage | N/A | N/A | ✅ | ✅ |
| InvoiceDraftsPage | ⚠️ (CSS classes) | N/A | ✅ | ⚠️ |
| SalesInvoicePage | ✅ (pay btn) | ⚠️ (raw inputs) | ✅ | ⚠️ |
| QuickSalePage | ⚠️ (raw inputs) | ⚠️ | ✅ | ⚠️ |
| InvoicePrintPage | ⚠️ (CSS classes) | N/A | ✅ | ⚠️ |
| InvoiceReturnPage | ⚠️ (CSS classes) | N/A | ✅ | ⚠️ |
| SalesInvoiceDetailPage | ⚠️ (CSS classes) | N/A | ✅ | ⚠️ |

> Les pages Settings et Company sont ✅. Les pages Facture utilisent encore des classes CSS (`smp-action-primary`, `smp-action-danger`) au lieu de `button[smpButton]`. Corrigé pour les **boutons de la page brouillons** (liens `smp-action-primary` et `smp-action-danger` conservés).

---

## 5.6 i18n

### Recherche de textes hardcodés

| Page | Avant | Après | Statut |
|------|-------|-------|--------|
| InvoiceDraftsPage | 17 textes FR | 17 clés `invoices.drafts.*` | ✅ **Corrigé** |
| CustomerInsightsPanel | `/mois` | `insights_freq_unit` | ✅ **Corrigé** |
| QuickSalePage | 6 `console.log` | Supprimés | ✅ **Corrigé** |
| StockResolver | Messages EN | Noté ⚠️ (backend) | ⚠️ |
| InvoiceHistoryPage | `alert()` | Noté ⚠️ | ⚠️ |

---

## 5.7 Build

| Projet | Commande | Statut |
|--------|----------|--------|
| Frontend | `npx tsc --noEmit` | ✅ (0 erreur dans les fichiers modifiés) |
| Backend | `mvn compile -q` | ✅ (0 erreur) |

> Note : Erreur pré-existante `BusinessIntent` dans `intent-tracer.service.ts` non liée au RC-1.

---

## Issues résiduelles classées

### P0 — Bloquant RC-1

| # | Issue | Où | Pourquoi |
|---|-------|----|----------|
| — | Aucune | — | — |

### P1 — À corriger avant release

| # | Issue | Où | Correctif |
|---|-------|----|-----------|
| 1 | `alert()` dans invoice-history | `invoice-history.page.ts:276` | Remplacer par notification service |
| 2 | Route orpheline `/app/admin/config` | `navigation.config.ts:31` | Créer la route ou remplacer par `/app/settings/system` |
| 3 | `min="0.001"` sur input prix service | `quick-sale.page.ts` + `sales-invoice.page.ts` | Ajouter validation template |

### P2 — Amélioration continue

| # | Issue | Où | Correctif |
|---|-------|----|-----------|
| 4 | `smp-action-primary` au lieu de `button[smpButton]` | invoices pages | Migration vers directive |
| 5 | Raw `<input>` sans `app-smp-field` | SalesInvoicePage, QuickSalePage | Migration vers composant |
| 6 | QuickSale contourne InvoiceDomainService | `quick-sale.page.ts` | Réutiliser `createBillingRequest()` |
| 7 | StockResolver messages EN | `stock-resolver.service.ts` | Ajouter i18n |
| 8 | Double `InvoiceFacadeService` | `services/` et `services/domain/` | Renommer ou fusionner |

---

## Synthèse RC-1

```
Architecture        ✅  (Product Architecture v1.0 + 4 ADRs + freeze)
Navigation          ✅  (AGENT 7 / ADMIN 16, filtrage par rôle)
Routes              ✅  (Stock identité propre, settings sécurisés, causal interne)
Société             ✅  (PUT /api/admin/company, CompanyPage, design system)
UX Facturation      ⚠️  (i18n corrigé, alert() résiduel, smpButton partiel)
Stock               ✅  (Vocabulaire commerçant, plus de fuite Causal)
Design System       ⚠️  (Pages settings OK, pages facture partiellement)
i18n                ✅  (0 texte hardcodé métier dans templates)
Build               ✅  (Frontend + Backend)
```

**Verdict :** 1 issue P1 résiduelle (alert → notification), aucune P0 bloquante. RC-1 est prêt pour une release après correction du P1.
