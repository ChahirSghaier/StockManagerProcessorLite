# Routing Audit RC-1

État des lieux après **Commit 3 — Routing Cleanup** (product architecture v1.0).

---

## 1. Cartographie complète des routes

Toutes les routes enfant de `/app` (shell authentifié).

### 1.1 Dashboard

| Route | Guard | Composant | Décision |
|-------|-------|-----------|----------|
| `/app/dashboard` | — *via shell* | `DashboardPage` | ✅ KEEP |

### 1.2 Facturation (Invoices)

| Route | Guard | Composant | Décision |
|-------|-------|-----------|----------|
| `/app/invoices` | — | `InvoicesShellPage` (+ redirect → `sale`) | ✅ KEEP |
| `/app/invoices/quick-sale` | — | `QuickSalePage` | ✅ KEEP |
| `/app/invoices/sale` | — | `SalesInvoicePage` | ✅ KEEP |
| `/app/invoices/sale/:invoiceId` | — | `SalesInvoiceDetailPage` | ✅ KEEP |
| `/app/invoices/drafts` | — | `InvoiceDraftsPage` | ✅ KEEP |
| `/app/invoices/history` | — | `InvoiceHistoryPage` | ✅ KEEP |
| `/app/invoices/returns` | — | `InvoiceReturnPage` | ✅ KEEP |
| `/app/invoices/returns/:invoiceId` | — | `InvoiceReturnPage` | ✅ KEEP |
| `/app/invoices/print` | — | `InvoicePrintPage` | ✅ KEEP |
| `/app/invoices/print/:invoiceId` | — | `InvoicePrintPage` | ✅ KEEP |

> Note : `roleGuard` importé mais pas utilisé dans `invoices.routes.ts`. L'accès est contrôlé au niveau shell (authGuard). Cohérent car les factures sont disponibles pour tout utilisateur authentifié.

### 1.3 Produits (Products)

| Route | Guard | Composant | Décision |
|-------|-------|-----------|----------|
| `/app/products` | ADMIN + AGENT | `ProductsShellPage` | ✅ KEEP |
| `/app/products/create` | ADMIN | `ProductCreatePage` | ✅ KEEP |
| `/app/products/categories` | ADMIN | `ProductCategoriesPage` | ✅ KEEP |
| `/app/products/:productId` | ADMIN + AGENT | `ProductDetailPage` | ✅ KEEP |
| `/app/products/:productId/pricing` | ADMIN | `ProductPricingPage` | ✅ KEEP |
| `/app/products/:productId/units` | ADMIN | `ProductUnitsPage` | ✅ KEEP |
| `/app/products/:productId/audit` | ADMIN + AGENT | `ProductAuditPage` | ✅ KEEP |

### 1.4 Stock informatif

| Route | Guard | Composant | Décision |
|-------|-------|-----------|----------|
| `/app/stock-info` | ADMIN + AGENT | `StockInfoPage` | ✅ KEEP |

### 1.5 Stock opérationnel (nouvelle identité)

| Route | Guard | Composant | Décision |
|-------|-------|-----------|----------|
| `/app/stock` | ADMIN + AGENT | `StockPage` (hub) | ✅ **FIXED** |
| `/app/stock/locations` | — | redirect → `/app/stock` | ✅ KEEP |
| `/app/stock/locations/new` | ADMIN | `StockLocationConfigPage` | ✅ KEEP |
| `/app/stock/locations/:locationCode/config` | ADMIN | `StockLocationConfigPage` | ✅ KEEP |
| `/app/stock/locations/:locationCode` | ADMIN + AGENT | `StockLocationDetailPage` | ✅ KEEP |
| `/app/stock/history` | — | redirect → `/app/causal/timeline` | ✅ **FIXED** (intentional) |

### 1.6 Causal (interne)

| Route | Guard | Composant | Décision |
|-------|-------|-----------|----------|
| `/app/causal` | ADMIN + AGENT | `CausalShellPage` (+ redirect → `timeline`) | ✅ KEEP (interne) |
| `/app/causal/timeline` | ADMIN + AGENT | `CausalTimelinePage` | ✅ KEEP |
| `/app/causal/diff` | ADMIN + AGENT | `CausalDiffPage` | ✅ KEEP |
| `/app/causal/trace` | ADMIN + AGENT | `CausalTracePage` | ✅ KEEP |
| `/app/causal/explain` | ADMIN + AGENT | `CausalExplainPage` | ✅ KEEP |
| `/app/causal/effect` | ADMIN + AGENT | `CausalEffectPage` | ✅ KEEP |
| `/app/causal/dashboard` | — | redirect → `timeline` | ✅ KEEP (legacy) |
| `/app/causal/graph/:intentId` | — | redirect → `trace` | ✅ KEEP (legacy) |
| `/app/causal/query` | — | redirect → `explain` | ✅ KEEP (legacy) |
| `/app/causal/movements/:movementId` | ADMIN + AGENT | `CausalMovementDetailPage` | ✅ KEEP |
| `/app/causal/warehouses` | ADMIN + AGENT | `CausalWarehouseListPage` | ✅ KEEP |
| `/app/causal/warehouses/:locationCode` | ADMIN + AGENT | `CausalWarehouseDetailPage` | ✅ KEEP |

### 1.7 POS Management

| Route | Guard | Composant | Décision |
|-------|-------|-----------|----------|
| `/app/pos-management` | — | redirect → `daily-session` | ✅ KEEP |
| `/app/pos-management/daily-session` | — | `AgentDailySessionPage` | ✅ KEEP |

### 1.8 Sessions agents (audit ADMIN)

| Route | Guard | Composant | Décision |
|-------|-------|-----------|----------|
| `/app/agent-sessions` | ADMIN | `AgentSessionsAuditPage` | ✅ KEEP |
| `/app/agent-sessions/:sessionId` | ADMIN | `AgentSessionDetailPage` | ✅ KEEP |

### 1.9 Messagerie (Inbox)

| Route | Guard | Composant | Décision |
|-------|-------|-----------|----------|
| `/app/inbox` | ADMIN + AGENT | `InboxRoutes` | ✅ KEEP |

### 1.10 Entité

| Route | Guard | Composant | Décision |
|-------|-------|-----------|----------|
| `/app/entity/:resourceKey` | ADMIN + AGENT | `EntityViewPage` | ✅ KEEP |

### 1.11 Rapports (ADMIN only)

| Route | Guard | Composant | Décision |
|-------|-------|-----------|----------|
| `/app/reports` | ADMIN | `ReportsPage` | ✅ KEEP |

### 1.12 Utilisateurs (ADMIN only)

| Route | Guard | Composant | Décision |
|-------|-------|-----------|----------|
| `/app/users` | ADMIN | `UsersManagementPage` | ✅ KEEP |
| `/app/users/create` | ADMIN | `UserCreatePage` | ✅ KEEP |
| `/app/users/:userId` | ADMIN | `UserDetailPage` | ✅ KEEP |

### 1.13 Admin (outils internes)

| Route | Guard | Composant | Décision |
|-------|-------|-----------|----------|
| `/app/admin/services` | ADMIN | `AdminServicesPage` | ✅ KEEP |
| `/app/admin/pricing-analytics` | ADMIN | `PricingAnalyticsPage` | ✅ KEEP |
| `/app/admin/explain` | ADMIN | `ExplainPage` | ✅ KEEP |
| `/app/admin/promotions` | ADMIN | `AdminPromotionsPage` | ✅ KEEP |
| `/app/admin/customers` | ADMIN | `AdminCustomersPage` | ✅ KEEP |
| `/app/admin/decisions` | ADMIN | `AdminDecisionPage` | ✅ KEEP |
| `/app/admin/queue` | ADMIN | `AdminQueuePageComponent` | ✅ KEEP |
| `/app/admin/health` | ADMIN | `AdminHealthPage` | ✅ KEEP |
| `/app/admin/stock/consistency` | ADMIN | `AdminConsistencyPage` | ✅ KEEP |
| `/app/admin/crm-dashboard` | ADMIN | `AdminCrmDashboardPage` | ✅ KEEP |

### 1.14 Settings

| Route | Guard | Composant | Décision |
|-------|-------|-----------|----------|
| `/app/settings` | — *via shell* | `SettingsPage` | ✅ KEEP |
| `/app/settings/company` | **ADMIN** ✅ SECURED | `SettingsPage` | ✅ **FIXED** |
| `/app/settings/stamp` | **ADMIN** ✅ SECURED | `StampSettingsPage` | ✅ **FIXED** |
| `/app/settings/printer` | — | `PrinterSettingsPage` | ✅ KEEP (AGENT+ADMIN) |
| `/app/settings/scanner` | **ADMIN** ✅ SECURED | `ScannerSettingsPage` | ✅ **FIXED** |
| `/app/settings/system` | **ADMIN** ✅ SECURED | `SystemHealthPage` | ✅ **FIXED** |

### 1.15 Legacy redirects

| Route | Cible | Décision |
|-------|-------|----------|
| `/app/daily-session` | `/app/pos-management/daily-session` | ✅ **FIXED** (était → `dashboard`) |
| `/app` (default) | `/app/dashboard` | ✅ KEEP |
| `/` (root) | `/welcome` | ✅ KEEP |
| `**` (wildcard) | `/welcome` | ✅ KEEP |

---

## 2. Routes orphelines

**Orpheline = route dans la navigation sans route Angular correspondante.**

| Route nav | Source | Statut |
|-----------|--------|--------|
| `/app/admin/config` | `nav.configuration` dans `ADMIN_NAV` | ❌ **PRÉ-EXISTANTE** — pas de route Angular. Navigation pointe vers un 404 |

> Note : cette orpheline existait avant le Commit 3. Hors scope immédiat. À corriger dans un commit dédié si la page `Configuration` existe ailleurs (ex : `/app/settings/system`).

---

## 3. Navigation vs Routes (vérification croisée)

### AGENT (7 items)

| Label | Route | Existe ? | Guard compatible ? |
|-------|-------|----------|-------------------|
| Dashboard | `/app/dashboard` | ✅ | — |
| Vente rapide | `/app/invoices/quick-sale` | ✅ | — *(shell auth)* |
| Factures | `/app/invoices` | ✅ | — *(shell auth)* |
| Produits | `/app/products` | ✅ | ADMIN+AGENT |
| Stock | `/app/stock-info` | ✅ | ADMIN+AGENT |
| Ma caisse | `/app/pos-management/daily-session` | ✅ | — *(shell auth)* |
| Messages | `/app/inbox` | ✅ | ADMIN+AGENT |

### ADMIN (13 items + 2 sous-items)

| Label | Route | Existe ? | Guard compatible ? |
|-------|-------|----------|-------------------|
| Dashboard | `/app/dashboard` | ✅ | — |
| Factures | `/app/invoices` | ✅ | — *(shell auth)* |
| Produits | `/app/products` | ✅ | ADMIN+AGENT |
| Stock | `/app/stock-info` | ✅ | ADMIN+AGENT |
| ├ Emplacements | `/app/stock` | ✅ | ADMIN+AGENT |
| └ Historique | `/app/causal/timeline` | ✅ | ADMIN+AGENT |
| Messages | `/app/inbox` | ✅ | ADMIN+AGENT |
| Clients | `/app/admin/customers` | ✅ | ADMIN |
| Rapports | `/app/reports` | ✅ | ADMIN |
| Promotions | `/app/admin/promotions` | ✅ | ADMIN |
| Utilisateurs | `/app/users` | ✅ | ADMIN |
| Réglages | `/app/settings` | ✅ | — *(shell auth)* |
| Société | `/app/settings/company` | ✅ | ADMIN ✅ |
| Configuration | `/app/admin/config` | ❌ **orpheline** | — |
| Sessions agents | `/app/agent-sessions` | ✅ | ADMIN |
| Santé | `/app/settings/system` | ✅ | ADMIN ✅ |

---

## 4. Analyse des redirectTo

```
app.routes.ts
├── /app/reports           → canActivate ADMIN
├── /app/daily-session     → redirectTo '/app/pos-management/daily-session'  ✅ FIXED
├── /app (empty)           → redirectTo 'dashboard'                           ✅ KEEP
├── / (root)               → redirectTo 'welcome'                            ✅ KEEP
└── **                     → redirectTo 'welcome'                            ✅ KEEP

stock.routes.ts
├── /stock/locations       → redirectTo ''           ✅ KEEP (to StockPage)
└── /stock/history         → redirectTo '/app/causal/timeline'  ✅ INTENTIONAL

causal.routes.ts
├── /causal (empty)        → redirectTo 'timeline'   ✅ KEEP (interne)
├── /causal/dashboard      → redirectTo 'timeline'   ✅ KEEP (legacy)
├── /causal/graph/:id      → redirectTo 'trace'      ✅ KEEP (legacy)
└── /causal/query          → redirectTo 'explain'    ✅ KEEP (legacy)

invoices.routes.ts
└── /invoices (empty)      → redirectTo 'sale'       ✅ KEEP

pos-management.routes.ts
└── /pos-management (empty)→ redirectTo 'daily-session'  ✅ KEEP
```

**Verdict :** ✅ Plus aucun redirect métier vers Causal. Seul `/app/stock/history` redirige intentionnellement vers l'engine causal.

---

## 5. Traçage CAISSIER (ADR-001)

### Frontend — `MyStocky/src/`

Résultat : **0 référence** — déjà nettoyé.

### Backend — `MyStocky_backend/src/`

**9 références dans 6 fichiers :**

| Fichier | Ligne | Usage | Action |
|---------|-------|-------|--------|
| `entities/users/UserRole.java` | 6 | `CAISSIER("Caissier")` enum value | À supprimer |
| `config/SecurityConfig.java` | 53 | `.hasAnyRole("CAISSIER", "AGENT", "ADMIN")` | Migrer → supprimer CAISSIER |
| `config/SecurityConfig.java` | 54 | `.hasAnyRole("CAISSIER", "AGENT", "ADMIN")` | Migrer → supprimer CAISSIER |
| `controllers/FactureController.java` | 419 | `hasRole("CAISSIER")` dans condition | Migrer → supprimer CAISSIER |
| `seeders/CashierSeeder.java` | 42 | `setRole("CAISSIER")` | Migrer → AGENT ou supprimer |
| `seeders/CashierSeeder.java` | 49 | Log "CAISSIER CREE" | Migrer → AGENT ou supprimer |
| `controllers/ExportController.java` | 136 | `!hasRole("CAISSIER")` (exclusion) | Supprimer condition |
| `security/JwtAuthenticationFilter.java` | 86 | Normalisation rôle | Supprimer CAISSIER |
| `test/.../PosCashSessionServiceTest.java` | 51 | `"POS-CAISSIER-1"` (code machine) | Renommer (cosmétique) |

**Classification :**
- **À supprimer** : enum, SecurityConfig, FactureController, ExportController, JwtAuthenticationFilter
- **À migrer** : CashierSeeder (remplacer CAISSIER → AGENT, ou supprimer le seeder)
- **Cosmétique** : test (code machine)

---

## 6. Sécurité : état des guards

### Routes ADMIN-only correctement protégées ✅

| Route | Guard |
|-------|-------|
| `/app/reports` | `roleGuard(['ADMIN'])` |
| `/app/users` | `roleGuard(['ADMIN'])` |
| `/app/users/create` | `roleGuard(['ADMIN'])` |
| `/app/users/:userId` | `roleGuard(['ADMIN'])` |
| `/app/agent-sessions` | `roleGuard(['ADMIN'])` |
| `/app/agent-sessions/:sessionId` | `roleGuard(['ADMIN'])` |
| `/app/admin/*` (10 routes) | `roleGuard(['ADMIN'])` sur chaque |
| `/app/settings/company` | `roleGuard(['ADMIN'])` ✅ **SECURED** |
| `/app/settings/stamp` | `roleGuard(['ADMIN'])` ✅ **SECURED** |
| `/app/settings/scanner` | `roleGuard(['ADMIN'])` ✅ **SECURED** |
| `/app/settings/system` | `roleGuard(['ADMIN'])` ✅ **SECURED** |
| `/app/products/create` | `roleGuard(['ADMIN'])` |
| `/app/products/categories` | `roleGuard(['ADMIN'])` |
| `/app/products/:productId/pricing` | `roleGuard(['ADMIN'])` |
| `/app/products/:productId/units` | `roleGuard(['ADMIN'])` |
| `/app/stock/locations/new` | `roleGuard(['ADMIN'])` |
| `/app/stock/locations/:locationCode/config` | `roleGuard(['ADMIN'])` |

### Routes ADMIN+AGENT ✅

| Route | Guard |
|-------|-------|
| `/app/products` | `roleGuard(['ADMIN', 'AGENT'])` |
| `/app/products/:productId` | `roleGuard(['ADMIN', 'AGENT'])` |
| `/app/products/:productId/audit` | `roleGuard(['ADMIN', 'AGENT'])` |
| `/app/stock-info` | `roleGuard(['ADMIN', 'AGENT'])` |
| `/app/stock` | `roleGuard(['ADMIN', 'AGENT'])` |
| `/app/inbox` | `roleGuard(['ADMIN', 'AGENT'])` |
| `/app/causal` | `roleGuard(['ADMIN', 'AGENT'])` |
| `/app/entity/:resourceKey` | `roleGuard(['ADMIN', 'AGENT'])` |

### Routes sans guard explicite (accès via shell authGuard) ⚠️

| Route | Raison |
|-------|--------|
| `/app/dashboard` | Page publique du shell |
| `/app/invoices/*` | Facturation = fonctionnalité de base |
| `/app/pos-management/*` | Caisse = fonctionnalité de base |
| `/app/settings` | Page d'accueil settings |
| `/app/settings/printer` | Impression = AGENT + ADMIN |
| `/app/stock/locations/:locationCode` | Consultation AGENT + ADMIN |

---

## 7. Build status

| Vérification | Statut |
|-------------|--------|
| `npx tsc --noEmit` | ✅ Passé (0 erreur) |

---

## 8. Résumé des changements Commit 3

| # | Changement | Fichier | Statut |
|---|-----------|---------|--------|
| 1 | StockPage créée (hub 3 cartes) | `stock.page.ts` | ✅ |
| 2 | `/app/stock` charge StockPage (plus redirect causal) | `stock.routes.ts` | ✅ |
| 3 | `/app/stock/history` → `/app/causal/timeline` (explicite) | `stock.routes.ts` | ✅ |
| 4 | Routes movements supprimées de stock | `stock.routes.ts` | ✅ |
| 5 | `/app/daily-session` → `/app/pos-management/daily-session` | `app.routes.ts` | ✅ |
| 6 | `roleGuard` sur `/app/settings/company` | `settings.routes.ts` | ✅ |
| 7 | `roleGuard` sur `/app/settings/stamp` | `settings.routes.ts` | ✅ |
| 8 | `roleGuard` sur `/app/settings/scanner` | `settings.routes.ts` | ✅ |
| 9 | `roleGuard` sur `/app/settings/system` | `settings.routes.ts` | ✅ |
| 10 | i18n key `stock.desc` → `nav.stock_desc` | `stock.page.ts` | ✅ |
| 11 | Audit document créé | `docs/audit/ROUTING_AUDIT_RC1.md` | ✅ |
