# Phase C: Performance Audit

**Date:** 2026-06-11
**Target:** `MyStocky` Angular 17 SPA (Electron desktop)
**Build:** `ng build --configuration production`

---

## 1. Bundle Size Summary

| Category | Size | Files |
|----------|------|-------|
| **Total output** | **2.45 MB** | 103 files |
| **Total JS** | **1.69 MB** | 98 chunks |
| **CSS** | 123.9 KB | 1 file |
| **Assets (i18n + icons)** | 760.3 KB | 5 files |
| **HTML (index)** | 7.7 KB | 1 file |

### Budget compliance
- **Initial bundle budget:** 1.5 MB warning / 2.5 MB error ✅ (main+polyfills = 125.6 KB)
- **Component style budget:** 6 KB warning / 10 KB error ❌ (6 components exceed 6 KB)

---

## 2. Top JS Chunks by Size

| Rank | Chunk | Size | Type |
|------|-------|------|------|
| 1 | `chunk-YSSGAL2T.js` | **197.1 KB** | Angular animations + common utilities vendor |
| 2 | `chunk-LJRPLVJL.js` | **182.0 KB** | Angular core router/pipes/directives vendor |
| 3 | `main-CRIJDR7M.js` | **91.9 KB** | App shell, routes, guards, auth |
| 4 | `chunk-O7S3UJPY.js` | **79.6 KB** | Shared shared chunk (unidentified) |
| 5 | `chunk-YFV5RHQ7.js` | **77.9 KB** | **DashboardPage** (heaviest feature) |
| 6 | `chunk-6YL25OVK.js` | **63.6 KB** | Shared chunk (unidentified) |
| 7 | `chunk-GVX34QAT.js` | **49.5 KB** | **SettingsPage** |
| 8 | `chunk-MY7AB22F.js` | **46.7 KB** | Shared chunk (unidentified) |

**Top 8 chunks account for 788 KB (47% of all JS).**

Two vendor chunks alone = **379 KB (22%)** — mainly Angular framework internals.

### Feature chunk breakdown

| Feature | Size | Notes |
|---------|------|-------|
| Dashboard | 77.9 KB | Heaviest page; 3 inline sub-components |
| Settings | 49.5 KB | |
| User Detail | 31.3 KB | |
| Users Management | 21.7 KB | |
| Setup Wizard | 38.5 KB | Onboarding only |
| Login | 7.0 KB | |
| License Activation | 6.7 KB | |
| Products (route config) | 1.1 KB | Bulk in shared chunks |
| Invoices (route config) | 0.9 KB | Bulk in shared chunks |
| Stock (route config) | 0.9 KB | Bulk in shared chunks |
| POS Management (route config) | 0.3 KB | Bulk in shared chunks |

---

## 3. Assets

| File | Size | Issue |
|------|------|-------|
| `assets/icone_512.png` | **270.3 KB** | Largest single file; unoptimized PNG |
| `assets/favicon.ico` | **86.3 KB** | Duplicate (also at root); oversized for favicon |
| `assets/i18n/ar.json` | 152.8 KB | Translation data (fetched at runtime) |
| `assets/i18n/fr.json` | 128.8 KB | |
| `assets/i18n/en.json` | 121.3 KB | |

**i18n total: 403 KB** — loaded on demand by language. Arabic is the heaviest (+26% vs English).

---

## 4. Budget Violations (Component Inline CSS)

| Component | Size | Over budget |
|-----------|------|-------------|
| `products-shell.page.ts` | **9.54 KB** | +59% (worst) |
| `dashboard-admin-view.component.ts` | **8.86 KB** | +48% |
| `desktop-shell.component.ts` | **8.29 KB** | +38% |
| `sales-invoice.page.ts` | **7.86 KB** | +31% |
| `invoice-print.page.ts` | **7.12 KB** | +19% |
| `product-detail.page.ts` | **6.17 KB** | +3% |

All 6 exceed the **6 KB warning budget**. None exceed the **10 KB error budget** yet.

---

## 5. Startup & Route Architecture

### Lazy loading
- **All feature routes are lazy-loaded** ✅ (`loadComponent` / `loadChildren`)
- **3 guard layers** on `/app` shell: `setupGuard` → `authGuard` → `licenseGuard`
- Guards are eagerly imported via `app.routes.ts` (in main bundle)

### Initial load sequence
1. `index.html` (7.7 KB)
2. `styles.css` (123.9 KB) — render-blocking
3. `polyfills-FFHMD2TL.js` (33.7 KB)
4. `main-CRIJDR7M.js` (91.9 KB) — contains guards, routes, shell component, auth logic
5. Lazy: dashboard (77.9 KB) or login (7.0 KB) depending on auth state

**Initial JS: 125.6 KB** — well within budget.

### Route count
- **30 lazy routes** across 7 feature modules
- **24 chunks < 5 KB** — many micro-chunks add HTTP/1.1 overhead

---

## 6. Dashboard Performance

### Complexity
- **Dashboard page** is the heaviest feature chunk at **77.9 KB**
- Imports: 7 core services, 6 shared components, 3 external repositories, 2 feature repos
- 3 inline sub-components: admin view (8.86 KB CSS alone), agent view, recent moves
- Uses Ionicon SVG icons inline
- Animations: `fadeSlideUp`, `listStagger`, `kpiCounter`, `routeTransition`, `dashboardSection`

### Data fetching
- `DashboardRepository` fetches aggregated data
- `LicenseRepository` for license status
- `AgentDailySessionRepository` for agent session
- `StockRepository` for stock summaries
- `AuditRepository` for activity log
- Multiple concurrent `forkJoin` calls on init

---

## 7. Identified Issues

### High impact
| # | Issue | Impact | Fix |
|---|-------|--------|-----|
| 1 | **Angular animations vendor chunk: 197 KB** tied to main bundle due to `provideAnimations()` in app.config | Every user pays the cost, even if they never see animations | Evaluate removing animations or lazy-loading animation triggers |
| 2 | **271 KB PNG icon** in assets | Largest single network request for a decorative image | Convert to WebP or SVG; resize to actual display size |
| 3 | **6 components over budget** for inline CSS | Violates design system principle; CSS duplication | Extract shared CSS to `styles.css` utility classes |

### Medium impact
| # | Issue | Impact | Fix |
|---|-------|--------|-----|
| 4 | **24 chunks under 5 KB** (avg ~1.5 KB) | 24 extra HTTP requests for minimal code | Merge sub-5 KB chunks with their parent routes |
| 5 | **Duplicate favicon** (root 86 KB + assets 14.7 KB) | 86 KB wasted; favicon too large | Remove root favicon; optimize to <15 KB |
| 6 | **Dashboard page bundles 3 sub-components inline** | Increases dashboard chunk; components can't be code-split | Lazy-load admin/agent views based on role |
| 7 | **i18n: Arabic JSON heaviest** at 153 KB (+26% vs English) | Slower first-load for Arabic users | Audit translation keys for unused entries |

### Low impact
| # | Issue | Impact | Fix |
|---|-------|--------|-----|
| 8 | **Guard modules eagerly imported** in main bundle | 3 guard functions + their dependencies in main chunk | Use `loadComponent`-style lazy guards? (Angular 17 supports `canMatch` lazy loading) |
| 9 | **`provideAnimations()` in root** enables all animation features | Tree-shaking can't eliminate unused animation builders | Consider `provideNoopAnimations()` for Electron where native animations suffice |
| 10 | **No differential loading** | All browsers get ES2017+ bundle | Angular 17 defaults to ES2017; acceptable |

---

## 8. Priority Recommendations

### Must fix (Phase D)
1. **Optimize `icone_512.png`** (271 KB → ~30 KB WebP) — quick win, biggest reduction
2. **Remove duplicate `favicon.ico`** from root — saves 86 KB
3. **Extract shared component CSS** from over-budget components: `products-shell.page.ts` (9.5 KB) and `dashboard-admin-view.component.ts` (8.9 KB) — moves inline styles to `styles.css` utility classes

### Should fix (Phase D)
4. **Consider lazy `provideAnimations()`** vs `provideNoopAnimations()` for Electron — saves 197 KB vendor chunk if animations aren't critical
5. **Merge sub-5 KB route chunks** — reduces HTTP request count by ~25%

### Nice to have
6. **Audit i18n JSON** for unused keys — potential 20-40 KB savings per language
7. **Lazy-load dashboard sub-components** by role — could save 30-50 KB for agents who never see admin view

---

## 9. Metrics Summary

| Metric | Value | Verdict |
|--------|-------|---------|
| Total JS | 1.69 MB | 🟡 High (but acceptable for Electron) |
| Initial JS (main+polyfills) | 125.6 KB | 🟢 Excellent |
| Lazy-loaded routes | 30/30 (100%) | 🟢 All lazy |
| Component style budget violations | 6 | 🟡 Phase B reduced many; 6 remain |
| Images optimized | No | 🔴 Largest files are unoptimized PNGs |
| Duplicate assets | 1 (favicon) | 🟡 86 KB waste |
| Total build time | 16.5s | 🟢 Fast |
