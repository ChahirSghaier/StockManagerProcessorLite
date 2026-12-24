# SMP Lite — RC1.4 Sales Flow Stabilization

**Version** : RC1.4-SALES-FLOW-FREEZE
**Date** : 2026-07-10
**Prérequis** : RC1.3 (Invoice Grid UX)

---

## Périmètre

RC1.4 stabilise le flux de vente complet de la caisse SMP Lite :
saisie produit → paiement → reçu → nouvelle vente.

---

## Contenu

### RC1.4.1 — Sales Flow Audit
- Audit complet du flux vente : 10 sections, 12 problèmes identifiés, 6 recommandations minimales
- Base de référence pour tout le cycle RC1.4

### RC1.4.2 — Payment State Machine
- Nouvel état `'partial'` dans `InvoiceTransactionState`
- `PaymentSummaryComponent` : 6 états UI (idle/creating/paying/paid/partial/failed) via `ngSwitch`
- `continuePayment()` sécurisé : `resteAPayer ?? totalTTC()`
- Idempotency key simplifiée (`crypto.randomUUID()`)
- Timeout 30s sur `repository.pay()`
- 10 clés i18n (fr/en/ar) pour les états transaction

### RC1.4.3 — Invoice Guards
- **Confirmation Nouvelle vente** : 3 cas (sans facture, impayé, payé sans reçu). Raccourci F8 protégé.
- **Stock Override contrôlé** : `ADMIN` peut forcer, `AGENT` non. Modal de confirmation tracée (`stockOverrideReason`).
- **Auto-save panier** (sessionStorage) : sauvegarde 500ms debounced, restauration sur modal "Reprendre / Nouvelle vente".
- 4 modales `app-confirm-modal` indépendantes dans la page.

### RC1.4.4 — Receipt & Printing UX
- `ReceiptActionService` : orchestration PDF/Excel/thermique
- `receiptStatus` signal : idle → printing → printed/failed
- Auto-print opt-in (`localStorage: smp.auto_print_receipt`)
- Smart Dock : point d'entrée unique des actions post-paiement (Imprimer, PDF, Excel, Nouvelle vente)
- `PaymentSummary` : badges de statut reçu (printing/printed/failed)
- i18n restructurée sous namespace `receipt.*`

### RC1.4.5 — Acceptance Audits
- **UX Acceptance** : 6 sections, 100% PASS
- **State Machine** : 6 transitions vérifiées, 1 P2 documenté
- **Architecture** : séparation des responsabilités vérifiée, 5 violations pré-existantes
- **Performance** : abonnements RxJS, timers, API resilience, scanner cleanup

---

## Tags de référence

```
RC1.4-PAYMENT-STATE-MACHINE
RC1.4.3-INVOICE-GUARDS
RC1.4.4-RECEIPT-PRINTING
RC1.4-SALES-FLOW-FREEZE       ← tag courant
```

---

## Problèmes connus (RC2)

| # | Priorité | Description |
|---|----------|-------------|
| P1 | Scanner | `lookupAndEmit().subscribe()` sans cleanup ; callback Electron jamais retiré |
| P2 | Architecture | `ProductRepository` et `CartDraftStorageService` injectés dans la page |
| P2 | Architecture | Types métier importés dans `shared/ui/` (`payment-summary`, `invoice-line-grid`) |
| P2 | Architecture | `stockKpi` computed logique métier dans la page |
| P2 | State Machine | `loadDraft()` ne restore pas `transactionState` |
| P3 | Performance | `clearCartDraft()` ne vide pas le timer ; `extractError()` limité |
