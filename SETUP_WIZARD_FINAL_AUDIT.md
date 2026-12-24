# Setup Wizard — Final Audit

## Scope

Audit of the SMP Lite first-launch experience: setup wizard, guards, license activation, and first dashboard access.

---

## 1. First-Launch Decision Chain

```
Electron main.cjs
  ├── Find available port (8080+)
  ├── Spawn backend.jar (Java Spring Boot)
  ├── Create BrowserWindow → load Angular SPA
  └── Poll /api/setup/status for BACKEND_READY

Angular bootstrap ('' → /app/dashboard)
  ├── setupGuard (setup.guard.ts:7)
  │   ├── smp.local.config.v1 exists in localStorage?
  │   │   └── NO  → redirect /setup
  │   └── Backend /api/setup/status.completed === true?
  │       └── NO  → redirect /setup
  ├── authGuard (auth.guard.ts)
  │   └── smp.session.v1 exists?
  │       └── NO  → redirect /login
  └── licenseGuard (license.guard.ts:7)
      ├── /api/license/info.activated === true?          → pass
      ├── !info.trialExpired?                             → pass
      ├── remainingGraceDays > 0?                         → pass
      └── all false                                       → redirect /license-activation
```

**Decision files:**
- `MyStocky/src/app/core/guards/setup.guard.ts` (18 lines)
- `MyStocky/src/app/core/guards/auth.guard.ts` (not audited — standard JWT session)
- `MyStocky/src/app/core/guards/license.guard.ts` (24 lines)
- `MyStocky/src/app/core/services/local-config.service.ts` — writes `smp.local.config.v1` on finalize

---

## 2. Setup Wizard — Current UX Flow

```
[Setup Wizard]
  │
  ├── Step 1: Company Information
  │     Company Name*, Store Name, Address, Phone,
  │     Country*, Currency*, VAT Rate*, Language*
  │     → calls systemInit + companyInit on backend
  │
  ├── Step 2: Admin Account + Business Config
  │     Admin Name, Username*, Password*, Email,
  │     Location Type*, Invoice Numbering Seed
  │     → calls adminInit + locationInit + businessInit
  │
  ├── Step 3: Operations Configuration
  │     Reminder Delay, Grace Period, Stock Alert,
  │     Offline-First toggle, Multi-Location toggle
  │     → calls operationsInit
  │
  ├── Step 4: Peripherals + License
  │     Default Printer, Paper Size, Scanner Mode,
  │     Optional Activation Code input
  │     → calls printerInit + licenseInit
  │
  └── Step 5: Confirmation Summary
        Review all data → "Finalize"
        → calls finalize() → markSetupCompleted()
        → navigate /login
```

**Component file:** `MyStocky/src/app/features/setup/pages/setup-wizard.page.ts` (647 lines, standalone)

---

## 2.5 Welcome Screen — New (Implemented)

New entry point at `/welcome` added as part of RC-1 UX Professionalization.

**Component:** `MyStocky/src/app/features/welcome/pages/welcome.page.ts`

**Guard:** `MyStocky/src/app/core/guards/welcome.guard.ts` — added before `setupGuard` in `/app` route

**Flow:**
```
'' redirect → /welcome
    ├── First install (no smp.local.config.v1)
    │     ├── [Nouvelle installation] → set intent → /setup
    │     └── [Restaurer une sauvegarde] → set intent → /recovery
    └── Returning user (smp.local.config.v1 exists)
          ├── [Ouvrir SMP Lite] → /app/dashboard (skips guards)
          └── [Restaurer une sauvegarde] → /recovery
```

**Rules enforced:**
- `welcomeGuard` passes if `smp.local.config.v1` OR `smp.welcome.intent.v1` is set
- "Nouvelle installation" is never shown when a config exists (prevents accidental reset)
- Original guards unchanged — welcome is a pure UX layer before them

## 3. License Activation — State Machine

States handled in `MyStocky/src/app/features/license/pages/license-activation.page.ts` (755 lines):

| State | Entry | User Action |
|---|---|---|
| `TRIAL_ACTIVE` | Trial automatically created on first setup | Continue to dashboard OR enter activation code |
| `TRIAL_EXPIRED` | 30-day trial ended | Enter activation code OR see payment instructions |
| `PENDING_PAYMENT` | User requested payment via WhatsApp | Wait for admin activation or enter code |
| `ACTIVE_LIFETIME` | Activation code accepted | Confetti animation → dashboard |
| `BLOCKED` | License blocked by admin | Contact author only |

---

## 4. Architecture Assessment

### ✅ Strengths

| Aspect | Status |
|---|---|
| **Offline-first** — all data local, no mandatory internet | ✅ |
| **Backend health polling** — setup guarded by backend readiness | ✅ |
| **Step-by-step wizard** — guided form, not a monolithic page | ✅ |
| **License state machine** — clean separation of states | ✅ |
| **Setup separated from recovery** — no recovery logic mixed in | ✅ (no recovery exists today) |
| **No embedded secrets** — license validation via public key | ✅ |
| **Admin creation secure** — password min 6 chars, no pre-seeded accounts | ✅ |
| **i18n** — wizard fully translated (fr/ar/en) | ✅ |

### ⚠️ Weaknesses / Gaps

| Gap | Impact | Priority |
|---|---|---|
| **Welcome Screen implemented** — user now sees branded `/welcome` before `/setup` | ✅ Resolved in RC-1 | — |
| **No Recovery Flow** — no way to restore a backup without re-running setup | Data loss scenario unhandled | High |
| **No backup-before-setup** — if user re-enters setup, old data silently overwritten | Potential data loss | Medium |
| **Scanner modes use emoji icons** — ⌨️📡📷 are not accessible | Accessibility gap | Low |
| **Step indicator shows all 5 steps upfront** — can be overwhelming | UX concern | Low |

### 🔒 Security Assessment

| Item | Status |
|---|---|
| Admin password stored bcrypt-hashed (Spring Security) | ✅ |
| License activation code validated server-side with RSA public key | ✅ |
| No setup data persisted in plaintext localStorage | ✅ (only config metadata flags) |
| Payment / license page shows RIB and WhatsApp — no secret leakage | ✅ |
| `whatsappUrl()` uses `https://wa.me/` with encodeURIComponent | ✅ |

---

## 5. Completed & Recommended Evolution

### 5.1 Welcome Screen (Écran 0) ✅ DONE in RC-1

Implemented at `/welcome` with guard. Entry point before setup:

```
[Welcome Screen]
  │
  ├── [New Installation] → Setup Wizard Step 1
  │
  └── [Restore Backup]   → Recovery Flow
```

**Rules:**
- Pure UX router — no business logic
- Detect existing `smp.local.config.v1` → if exists, show "Restore" only, hide "New Installation"
- Show version number, brief app description

### 5.2 Recovery Flow

```
[Recovery Flow]
  │
  ├── Select backup file (file dialog)
  ├── Validate archive (format, size, checksum, SMP version)
  ├── Confirmation with explicit warning
  ├── Auto-backup current data → backup_before_restore_timestamp.sqlite
  ├── Restore SQLite database
  ├── Schema migration if needed
  └── Restart application
```

**Architecture rule:** Recovery must be a **separate service** from SetupService, not mixed into `install()` / `finalize()`.

### 5.3 Welcome Screen Responsibilities

**DO:**
- Route to installation or recovery
- Show app branding and version
- Detect first-launch vs returning user

**DON'T:**
- Add repair / diagnostics / DB manager / logs
- Become a monolithic launcher

---

## 6. Files Referenced

| File | Lines | Role |
|---|---|---|
| `MyStocky/electron/main.cjs` | 662 | Electron shell, backend process, health polling |
| `MyStocky/src/app/core/guards/setup.guard.ts` | 18 | Redirects to /setup if not configured |
| `MyStocky/src/app/core/guards/auth.guard.ts` | — | Redirects to /login if not authenticated |
| `MyStocky/src/app/core/guards/license.guard.ts` | 24 | Redirects to /license-activation if blocked |
| `MyStocky/src/app/core/services/local-config.service.ts` | — | Reads/writes `smp.local.config.v1` |
| `MyStocky/src/app/features/setup/pages/setup-wizard.page.ts` | 647 | Setup wizard component (standalone, inline template + styles) |
| `MyStocky/src/app/features/setup/setup-intent.factory.ts` | — | Orchestrates setup API calls |
| `MyStocky/src/app/features/license/pages/license-activation.page.ts` | 755 | License activation component (standalone) |
| `MyStocky/src/app/app.routes.ts` | — | Angular route definitions |

---

## 7. Conclusion

The current setup wizard is **functional and secure** but lacks a Welcome Screen and Recovery Flow. These are **product-level UX gaps**, not security or stability issues. Recommended for v1.2.
