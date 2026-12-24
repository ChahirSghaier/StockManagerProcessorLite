# Changelog — SMP Lite

All notable changes to this project will be documented in this file.
The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.0.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [1.1.0] - 2026-08-28 — Production Release

### 🚀 Major Features & Architectural Milestones

#### 1. Historical Cost Snapshot & Deterministic Financial Metrics (R2.2)
- **Immutable Cost Snapshot**: Captured at sale creation time (`coutUnitaireHT` & `coutTotalHT` on `InvoiceLineJpa`), decoupling historical sale reporting from current catalog price fluctuations.
- **Deterministic Profit HT & Margin %**: Standardized calculation via `PricingDomainService.computeHistoricalProfitHT` and `PricingDomainService.computeHistoricalMarginPct`.
- **Legacy Invoice Isolation**: Invoices created prior to R2.2 retain strict `null` cost fields without speculative fallbacks; rendered as `—` (unavailable) in the UI.
- **Partial Dataset Indicators**: Aggregated financial metrics on Dashboard and Reports explicitly display data coverage indicators (`X / Y factures valorisables (Données partielles)`).
- **Weighted Invoice Margin**: Invoice-level margin percentage calculated from aggregate profit and revenue totals rather than simple line averages.

#### 2. Stock Valuation & Commercial Estimation (R2.1)
- **Multi-method Stock Valuation**: Support for Weighted Average Unit Cost (PUMP) and Standard catalog cost.
- **Commercial Value Tracking**: Real-time evaluation of stock at current selling prices.
- **Tax Breakdown Unification**: Single source of truth for VAT/TVA calculations across sales, inventory, and analytics.

#### 3. Sales Invoice Cancellation with Stock Restoration (S14 / S3 / C16)
- **Transactional Cancellation**: Safe cancellation of validated, partially paid, or fully paid sales invoices with automatic inventory restoration.
- **Progressive UX Guardrails**: 2-step confirmation modal when cancelling invoices with recorded payments.
- **Aggregate Exclusion**: Cancelled invoices are automatically excluded from active dashboard and report aggregates.

#### 4. Product Composition & Bundling (S13)
- **Component Relationship Engine**: Support for composite products, ingredient bundles, and recipe tracking.
- **Recursive Cycle Detection**: Prevention of circular dependencies in product definitions.
- **Automated Cost Aggregation**: Bill-of-materials cost rollup for finished goods.

#### 5. Causal OS Workbench (Phase E3)
- **Focused Operational Surface**: Active workbench navigation focused on `Timeline`, `Trace`, and `Explain` panels.
- **Decision Engine (WHY)**: Root-cause analysis for inventory discrepancies, sales anomalies, and stockout events.
- **Invariant Monitoring**: Graph validation and integrity checking.

#### 6. System Security, Licensing & Setup Wizard
- **Setup Wizard Interception**: Dedicated initialization flow (`SetupCompletionFilter` & `setupGuard`) ensuring company profile, administrator credentials, and default storage locations are configured before access.
- **Hardware-bound Licensing**: Machine fingerprint verification (`LicenseEnforcementFilter` & `licenseInterceptor`) with offline grace period support.

---

### 🧪 Verification & Quality Metrics
- **Backend Test Suite**: 30/30 JUnit & MockMvc integration tests passing (100%).
- **Frontend Test Suite**: 470/470 Angular/Jasmine tests passing (100%).
- **State Management**: 16/16 Signal Stores verified against canonical contracts.
- **Architecture Validation**: 0 layer violations across 203 scanned files.
- **UX Audit**: 90/90 pages compliant with design and error handling guidelines.
- **Runtime Proof**: End-to-end HTTP integration tests verified across all 4 financial views.
