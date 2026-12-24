# RC1 Installation Validation Report

**Status:** PENDING

| | |
|---|---|
| **OS** | |
| **Machine** | |
| **Installer version** | SMPL-Setup-1.0.0-rc1.exe |
| **Date** | |
| **Result** | PASS / FAIL |

---

## 1. Clean Install

| Check | Result | Notes |
|-------|--------|-------|
| Installer launches | | |
| Installation completes without errors | | |
| Shortcut created on desktop | | |
| Application appears in installed programs list | | |
| Version displayed correctly | | |

---

## 2. First Startup

| Check | Result | Notes |
|-------|--------|-------|
| Application launches from shortcut | | |
| Bundled JRE detected (`resources/jre/bin/java.exe`) | | |
| Backend starts automatically | | |
| Backend port detected (8080 or fallback) | | |
| SQLite database created in `userData` | | |
| Setup wizard appears | | |
| No MongoDB / H2 dependency errors | | |

---

## 3. Setup Wizard

| Step | Result | Notes |
|------|--------|-------|
| Company registration | | |
| Admin account creation | | |
| Default warehouse/location created | | |
| License activation or trial start | | |
| First login succeeds | | |
| Dashboard loads | | |

---

## 4. Database Initialization

| Check | Result | Notes |
|-------|--------|-------|
| `smplite.db` exists in `userData` | | |
| All 58+ tables created (Hibernate DDL) | | |
| Schema migrations executed (`flyway_schema_history`) | | |
| `PRAGMA integrity_check` → `ok` | | |
| No schema errors in logs | | |

---

## 5. License Flow

| Check | Result | Notes |
|-------|--------|-------|
| Trial starts on fresh install | | |
| License status persisted across restart | | |
| Invalid license rejected gracefully | | |
| License activation works (if license key available) | | |

---

## 6. First Transaction (Smoke Test)

| Step | Result | Notes |
|------|--------|-------|
| Create product category | | |
| Create product (with price/stock) | | |
| Create sale | | |
| Invoice generated | | |
| Stock movement created (decrease) | | |
| Dashboard reflects changes | | |

---

## 7. Upgrade Path

| Check | Result | Notes |
|-------|--------|-------|
| Install newer build over existing | | |
| Existing database preserved | | |
| License/activation persists | | |
| All data accessible after upgrade | | |
| Settings preserved | | |

---

## Acceptance

| Area | Status |
|------|--------|
| Installer | |
| First startup | |
| Database creation | |
| Setup wizard | |
| License flow | |
| First transaction | |
| Upgrade path | |
| **Overall** | |
