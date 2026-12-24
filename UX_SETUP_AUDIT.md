# UX Audit — SMP Lite Setup & First-Run Experience

---

## 1. Current User Journey (Mapped)

```
Windows Installer (NSIS)
    ↓
[Splash Screen] — app-splash-screen component
    │  Logo SMP Lite + tagline
    │  Progress bar (indeterminate)
    │  Diagnostics: "Starting server..."
    │  State transitions: UNKNOWN → INITIALIZING → READY / FAILED
    │  Auto-retry up to 2× on failure
    │  Minimum 3s display
    │  Outro: outro mode (closing)
    ↓
[Router] '' → '/welcome' (redirect)
    ↓
[Welcome Screen] — NEW in RC-1
    │  First install: "Nouvelle installation" / "Restaurer une sauvegarde"
    │  Returning user: "Ouvrir SMP Lite" / "Restaurer une sauvegarde"
    │  Version display, brand logo
    ↓
[Setup Wizard] — setup-wizard.page
    │  Step 1: Company (name, store, address, phone, country, currency, VAT, language)
    │  Step 2: Admin (name, username, password, email) + Business (location type, invoice seed)
    │  Step 3: Operations (reminder, grace, stock alert, offline, multi-location)
    │  Step 4: Peripherals (printer, paper, scanner) + License (activation code)
    │  Step 5: Confirmation → Finalize
    ↓
[Login] — login.page
    │  Username + password → /app/dashboard
    ↓
[License Guard Check] — license.guard
    │  TRIAL_ACTIVE → Dashboard with trial banner
    │  TRIAL_EXPIRED → /license-activation
    │  PENDING_PAYMENT → /license-activation
    ↓
[Dashboard] — first access
    │  Trial banner (30-day countdown)
    │  KPIs, navigation sidebar
```

---

## 2. UX Problems — Screen by Screen

### 2.1 Splash Screen

| # | Problem | Severity | Detail |
|---|---|---|---|
| S1 | Backend diagnostic messages are technical | Medium | "Starting server..." / "Backend unreachable" — a commerçant doesn't think about "servers" |
| S2 | No version number visible | Low | Users can't confirm which version they launched |
| S3 | Indeterminate progress bar gives no ETA | Medium | User doesn't know if startup takes 2s or 60s |
| S4 | No offline fallback explanation | Low | If backend fails 3 times, user sees "Retry" but no explanation of what failed |
| S5 | Splash shows same logo as welcome — no unique identity | Low | The splash could carry more brand weight |

### 2.2 Welcome Screen (New)

| # | Problem | Severity | Detail |
|---|---|---|---|
| W1 | No product description beyond title | Medium | "Bienvenue dans SMP Lite" — but what does it actually do for the user? |
| W2 | Two actions shown without priority | Medium | "Nouvelle installation" and "Restaurer" — first-time user might wonder about "Restaurer" |
| W3 | No visual hierarchy between primary/secondary actions | Low | Both buttons have similar weight |
| W4 | "Version 1.1.0" is hardcoded | Medium | Should read from metadata |

### 2.3 Setup Wizard

| # | Problem | Severity | Detail |
|---|---|---|---|
| SW1 | 5 visible steps create perceived effort | High | User sees "1 2 3 4 5" — psychological barrier |
| SW2 | Step 1 mixes identity + fiscal + system | High | Company name, VAT rate, currency, and language on one screen |
| SW3 | Step 2 is two unrelated sections | Medium | Admin account creation + Business config merged |
| SW4 | Step 4 mixes peripherals + license | High | Choosing a printer and activating a license are unrelated tasks |
| SW5 | "Scanner mode" with emoji icons (⌨️📡📷) | Medium | Emojis render inconsistently across OS; accessibility fail |
| SW6 | Backend-offline message is technical | Low | "Serveur indisponible. Démarrez le backend local puis réessayez." — meaningless to a shopkeeper |
| SW7 | No auto-save between steps | Medium | If user closes browser/tab, all progress is lost |
| SW8 | "TVA" (VAT) asked upfront | Medium | Many small businesses don't know or don't have a VAT number |
| SW9 | Invoice numbering seed is an advanced setting | Low | "INV-000001" — most users don't need to configure this |
| SW10 | Multi-location toggle labelled "(futur)" | Low | Don't show non-functional features during setup |
| SW11 | No tooltip / help icons | Medium | No inline explanations for unfamiliar fields |

### 2.4 License Activation

| # | Problem | Severity | Detail |
|---|---|---|---|
| L1 | Payment flow is manual RIB + WhatsApp | High | User must leave app, do bank transfer, message on WhatsApp, wait for manual activation |
| L2 | RIB and WhatsApp number hardcoded in component | Medium | `LICENSE_RIB` and `OFFICIAL_WHATSAPP_NUMBER` are const values — configuration concern |
| L3 | Confetti only on activation | Low | Fun but may feel unprofessional |
| L4 | "Trial expired" → "J'ai payé" → grace period | Medium | The flow is unclear: user clicks "J'ai payé" but still can't use the app |
| L5 | No "Learn more" about license plans | Low | No pricing or plan comparison available |

### 2.5 Login Page

| # | Problem | Severity | Detail |
|---|---|---|---|
| LG1 | "Reconfigure" button on login is dangerous | High | A shopkeeper could accidentally click and lose all setup progress |
| LG2 | No password visibility toggle | Medium | Users can't verify what they typed |
| LG3 | No "Forgot password" flow | Medium | If admin forgets password, they must reconfigure entirely |
| LG4 | Uses Ionic ion-input instead of native input | Low | Ionic components add weight and potential rendering issues |

### 2.6 First Dashboard Access

| # | Problem | Severity | Detail |
|---|---|---|---|
| D1 | Dashboard with no data is empty | Medium | KPIs show 0 values — demotivating |
| D2 | Trial banner is dismissible? | Low | User might accidentally dismiss and not know about trial expiry |
| D3 | No onboarding tooltip / guide | High | User lands on dashboard with no guidance on what to do next |
| D4 | No sample data | Medium | Creating the first product requires navigating menus |

### 2.7 Navigation & Control

| # | Problem | Severity | Detail |
|---|---|---|---|
| N1 | No global "Back to Welcome" during setup | Low | Once in setup wizard, user can't return to welcome without losing intent |
| N2 | Step indicator doesn't show step titles | Medium | Numbers (1 2 3 4 5) give no context |
| N3 | Cannot skip optional steps | Medium | All steps appear mandatory even if user has no printer |
| N4 | No way to pause and resume later | Medium | Full setup must be completed in one session |

---

## 3. Cognitive Load Analysis

### 3.1 Field Count Per Screen

| Screen | Fields | Type | Load Assessment |
|---|---|---|---|
| Splash | 0 | Passive | Minimal |
| Welcome | 0 | Decision | Low (2 choices) |
| Setup Step 1 | 8 | Input | **HIGH** — 6 inputs + 2 selects |
| Setup Step 2 | 7 | Input | **HIGH** — 2 sections merged |
| Setup Step 3 | 5 | Input | Medium |
| Setup Step 4 | 4 + optional code | Mixed | Medium |
| Setup Step 5 | 0 | Review | Low |
| Login | 2 | Input | Low |
| License | 1 + optional code | Decision | Low-Medium |

**Total fields across wizard: 24+** — this is high for any single-session configuration flow.

### 3.2 Required vs Optional

| Status | Count |
|---|---|
| Required (blocking) | ~10 |
| Optional | ~14 |
| Truly blocking (cannot proceed) | ~6 |

Many optional fields are presented with the same visual weight as required ones.

### 3.3 Decision Fatigue Points

1. **Step 1 → Step 2**: 8 fields → 7 fields with different context (company → admin)
2. **Step 4**: Peripherals setup + license code in one screen — two unrelated mental models
3. **Step 5 → Finalize**: Irreversible action with no "what happens next" explanation

---

## 4. Field Prioritization Matrix

| Field | Current Step | Essential? | Recommended Action |
|---|---|---|---|
| Company Name | 1 | **Yes** | Keep in Step 1 |
| Store Name | 1 | No | Make optional, de-emphasize |
| Address | 1 | No | Move to post-setup settings |
| Phone | 1 | No | Move to post-setup settings |
| Country | 1 | **Yes** | Keep (drives currency/VAT defaults) |
| Currency | 1 | **Yes** | Keep (auto-filled from country) |
| VAT Rate | 1 | Conditional | Move to settings (default from country) |
| Language | 1 | **Yes** | Keep (affects entire wizard) |
| Admin Name | 2 | No | Make optional |
| Admin Username | 2 | **Yes** | Keep |
| Admin Password | 2 | **Yes** | Keep |
| Admin Email | 2 | No | Move to post-setup settings |
| Location Type | 2 | **Yes** | Keep |
| Invoice Seed | 2 | No | Move to settings |
| Reminder Delay | 3 | No | Move to settings (use defaults) |
| Grace Period | 3 | No | Move to settings |
| Stock Alert | 3 | No | Move to settings |
| Offline-First | 3 | No | Can be a default |
| Multi-Location | 3 | No | Remove (labelled "futur") |
| Default Printer | 4 | No | Keep but optional |
| Paper Size | 4 | No | Move to settings |
| Scanner Mode | 4 | No | Move to settings |
| License Code | 4 | Conditional | Keep (can be done later) |

**Result:** Core mandatory fields drop from ~10 to **~5** (company name, country, language, admin username, admin password).

---

## 5. Navigation & Flow Issues

| # | Issue | Impact |
|---|---|---|
| 1 | No "save draft" between steps | Can't recover from crash/close |
| 2 | "Back" resets step signal but fields persist in component memory | Fields are in memory, not in localStorage |
| 3 | No breadcrumb or context within wizard | User doesn't know "why am I filling this?" |
| 4 | Login redirects to `/app/dashboard` which triggers 3 guards | Multiple redirects happen sequentially |
| 5 | No loading state transition between steps | Instant step change can feel jarring |
| 6 | Wizard steps are flat — no sub-steps or grouping | 5 steps of equal weight |

---

## 6. Design Inconsistencies

| # | Element | Inconsistency |
|---|---|---|
| 1 | Button styles | Setup wizard uses `.smp-action-primary` / `.smp-action-secondary`; Login uses `.primary` / `.secondary` |
| 2 | Input styling | Setup wizard uses native `<input>` with manual CSS; Login uses `<ion-input>` |
| 3 | Card border radius | Setup: 14px; Login: 24px; Splash: none |
| 4 | Layout pattern | Setup uses 2-column grid (hero left, form right); Login uses 2-column (copy left, card right); License uses centered card |
| 5 | Error display | Setup: `<p class="error">`; Login: `<p class="error">`; both have different padding/radius |
| 6 | Loading state | Setup: `<p>` text "Opération en cours..."; Login: spinner inside button |
| 7 | Step indicator | Custom CSS dots (not using any design token radius) |
| 8 | Splash uses `<img>` for logo; Login uses same; Welcome uses inline SVG | Three different logo rendering approaches |

---

## 7. Accessibility Review

| # | Issue | WCAG Criterion | Impact |
|---|---|---|---|
| A1 | Scanner modes use emoji only | 1.1.1 Non-text Content | Screen readers cannot interpret ⌨️📡📷 |
| A2 | No aria-labels on wizard inputs | 4.1.2 Name, Role, Value | Fields lack accessible names |
| A3 | Step indicator dots have no aria | 1.3.1 Info and Relationships | Screen reader sees "1 2 3 4 5" with no context |
| A4 | Error messages use color only | 1.4.1 Use of Color | Red text without icon may be missed |
| A5 | No focus indicators on custom buttons | 2.4.7 Focus Visible | Keyboard users cannot navigate |
| A6 | Splash loader animation respects `prefers-reduced-motion` | 1.4.4 Resize Text | ✅ Already handled (one good pattern) |
| A7 | No skip-link or keyboard navigation for wizard | 2.4.1 Bypass Blocks | Long setup cannot be skipped |

---

## 8. Security UX Friction Points

| # | Issue | Detail |
|---|---|---|
| UXS1 | JWT_SECRET env var must be set | If missing, backend crashes silently → splash fails → user sees "Startup failed" with no actionable message |
| UXS2 | Password min 6 chars enforced client-side but not explained | User types 3 chars → nothing happens until submit |
| UXS3 | "Reconfigure" button on login clears localStorage | Could be mistaken for "logout" — irreversible |
| UXS4 | License activation code format is complex | "SMPL.v1.eyJ..." — user might not recognize valid format |

---

## 9. Proposed New Flow (After UX Redesign)

```
[Splash Screen] — branding + simple "Démarrage..." message
    ↓
[Welcome Screen]
    ├── "Créer mon espace" → Setup Wizard (simplified, 3 steps)
    │       Step 1: Votre boutique (name, country, language — 3 fields)
    │       Step 2: Votre compte (username, password — 2 fields)
    │       Step 3: Finalisation (summary + optional license code)
    └── "Restaurer mes données" → Recovery Flow
    ↓
[Login] — username + password (sans "Reconfigure")
    ↓
[Dashboard with Onboarding]
    │  Welcome tooltip: "Commencez par créer votre premier produit"
    │  Trial banner: "30 jours d'essai — 25 jours restants"
    │  Settings link for advanced configuration (VAT, printer, scanner...)
```

**Changes from current:**
- Splash: non-technical messages, version visible
- Welcome: priority to "Créer", visually distinct actions
- Wizard: 3 steps, ~7 fields total, no peripheral/license/license during setup
- Login: remove "Reconfigure" button
- Dashboard: onboarding tooltip, settings deferred

---

## 10. Design Principles for Next Phase

| # | Principle | Rationale |
|---|---|---|
| DP1 | **One context per screen** | Don't mix identity, fiscal, hardware, and licensing |
| DP2 | **Progressive disclosure** | Ask for the minimum to get started; defer advanced settings |
| DP3 | **Human language, not system language** | "Votre boutique" not "Company Information" |
| DP4 | **Visible progress, not numbered steps** | Show progression as "Votre boutique → Votre compte → Terminé" not "1/5" |
| DP5 | **Forgiving by design** | Auto-save between steps, editable later, never "Reconfigure" as only recovery |
| DP6 | **Consistent design tokens** | One button style, one input style, one card radius — across all screens |
| DP7 | **Accessible from day one** | aria-labels, focus indicators, non-color error indicators |
| DP8 | **Offline-resilient messaging** | If backend fails, explain in user terms: "L'application n'a pas pu démarrer correctement" |

---

## 11. Implementation Priorities

| Priority | Action | Screens Affected | Effort |
|---|---|---|---|
| P0 | Remove "Reconfigure" button from login | Login | 1h |
| P0 | Add onboarding tooltip on first dashboard | Dashboard | 4h |
| P1 | Reduce wizard to 3 steps (boutique, compte, finalisation) | Setup wizard | 8h |
| P1 | Auto-save wizard progress to localStorage | Setup wizard | 3h |
| P1 | Defer printer/scanner/license to post-setup settings | Setup wizard, Settings | 6h |
| P1 | Humanize all splash diagnostic messages | Splash, i18n | 2h |
| P2 | Replace emoji icons with SVGs | Setup wizard | 2h |
| P2 | Add version number to splash | Splash | 1h |
| P2 | Add password visibility toggle | Login | 1h |
| P2 | Fix button/input CSS inconsistencies | Setup, Login | 4h |
| P3 | Add aria-labels and focus indicators | All | 4h |
| P3 | Add step title labels to indicator | Setup wizard | 2h |
| P3 | Replace hardcoded version with metadata | Welcome | 1h |

---

## 12. Files Audited

| File | Role |
|---|---|
| `MyStocky/electron/main.cjs` | Electron shell, backend process, startup phase IPC |
| `MyStocky/src/app/app.component.ts` | Root component, splash/outro, backend health listener |
| `MyStocky/src/app/app.routes.ts` | All route definitions with guards |
| `MyStocky/src/app/shared/ui/splash-screen.component.ts` | Splash screen UI (intro + outro) |
| `MyStocky/src/app/core/services/backend-health.service.ts` | Backend state signal (UNKNOWN/INITIALIZING/READY/FAILED) |
| `MyStocky/src/app/core/services/startup-diagnostic.service.ts` | Diagnostic step tracking |
| `MyStocky/src/app/features/welcome/pages/welcome.page.ts` | Welcome screen (NEW) |
| `MyStocky/src/app/core/guards/welcome.guard.ts` | Welcome route guard (NEW) |
| `MyStocky/src/app/core/guards/setup.guard.ts` | Setup route guard |
| `MyStocky/src/app/core/guards/auth.guard.ts` | Auth route guard |
| `MyStocky/src/app/core/guards/license.guard.ts` | License route guard |
| `MyStocky/src/app/features/setup/pages/setup-wizard.page.ts` | Setup wizard (647 lines, inline template) |
| `MyStocky/src/app/features/setup/setup-intent.factory.ts` | Setup intent orchestration |
| `MyStocky/src/app/features/auth/pages/login.page.ts` | Login page (140 lines) |
| `MyStocky/src/app/features/license/pages/license-activation.page.ts` | License activation (755 lines) |
| `MyStocky/src/app/core/services/local-config.service.ts` | Local config read/write |
| `MyStocky/src/app/core/services/auth-session.service.ts` | Session management |
| `MyStocky/src/styles.css` | Global styles + design tokens (~3200+ lines) |
| `MyStocky/src/assets/i18n/fr.json` | French i18n (4326 lines) |
| `MyStocky/src/assets/i18n/en.json` | English i18n (4317 lines) |
| `MyStocky/src/assets/i18n/ar.json` | Arabic i18n (4317 lines) |

---

## 13. Conclusion

**The setup wizard is functional but imposes a high cognitive load** — 24 fields across 5 steps, mixing identity, fiscal, hardware, and licensing concerns. The Welcome Screen (just added) is a good first step but the wizard itself needs simplification.

**Key finding:** The wizard asks for ~10 things that can be deferred to post-setup settings (address, phone, VAT rate, invoice seed, reminder delay, grace period, stock alert, offline mode, printer, scanner). This would reduce the mandatory flow to **3 steps × ~7 fields**.

**Next phase:** Prioritize P0/P1 actions (remove reconfigure button, onboarding, wizard simplification, auto-save, humanized messages) before visual redesign.
