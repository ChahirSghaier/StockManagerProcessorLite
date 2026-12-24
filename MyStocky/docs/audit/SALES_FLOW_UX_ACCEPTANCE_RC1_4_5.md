# RC1.4.5.1 — UX Acceptance Audit

**Date** : 2026-07-10
**Scope** : Sales flow UX acceptance before RC1.4 freeze
**Status** : PASS

---

## Section 1 — Vente complète

Scénario : Nouvelle vente → Scanner produit → 3 articles → Modifier quantité → Paiement espèces → Valider

### Recherche produit
- [x] Scanner USB détecté — `BarcodeScannerService` keyboard-wedge (50ms interval, min 3 chars, Enter/Tab terminators)
- [x] Focus revient après ajout — Scanner : `prepareForNextScan()` clear + refocus ; Manuel : `focusNewLineQuantity()`
- [x] Suggestions enrichies visibles — `ProductSuggestionCardComponent` avec designation, price, unit, packaging
- [x] Enter fonctionne — `(keyup.enter)="confirmScan()"`

### Ligne facture
- [x] Quantité tactile 44×44 — `width:44px; height:44px; min-width:44px; min-height:44px`
- [x] Prix modifiable — `PriceCellComponent` : `(ngModelChange)="onValueChange($event)"` → `valueChange.emit()`
- [x] Suppression protégée — Modal `confirmRemove` avec `tone="warning"` pour lignes non vides
- [x] Feedback après modification — Mise à jour réactive immédiate (signaux)

### Paiement
- [x] PaymentSummary visible — Toujours rendu (pas de `*ngIf`), état interne via `ngSwitch`
- [x] État "creating" visible — `*ngSwitchCase="'creating'"` : spinner + message traduit
- [x] État "paying" visible — `*ngSwitchCase="'paying'"` : spinner + message traduit
- [x] État "paid" visible — `*ngSwitchCase="'paid'"` : checkmark + montant + statut reçu

### Après paiement
- [x] Smart Dock affiché — `*ngIf="facade.createdInvoice() as invoice"`
- [x] Impression disponible — Bouton Print quand `facade.isInvoicePaid(invoice)`
- [x] PDF disponible — Toujours visible si facture existe
- [x] Excel disponible — Toujours visible si facture existe
- [x] Nouvelle vente protégée — 3 cas : sans facture (direct), payé sans reçu (confirm + download), autre (confirm)

---

## Section 2 — Paiement partiel

Scénario : Total 100 DT → 60 DT → PARTIAL → 40 DT → PAID

- [x] `transactionState = partial` — `resteAPayer > 0 ? 'partial' : 'paid'` (facade line 357)
- [x] activeStep reste paiement — `activeStep.set(reste > 0 ? 2 : 3)` (facade line 358)
- [x] "Encaisser reste" visible — Bouton dans le Smart Dock (`!facade.isInvoicePaid(invoice)`)
- [x] reçu final non imprimé — Auto-print seulement si `reste <= 0` (facade lines 362-365)
- [x] complément possible — `continuePayment()` pré-remplit `receivedAmount` avec `resteAPayer`
- [x] Paiement complété → PAID → Receipt flow — `transactionState='paid'`, `activeStep=3`

---

## Section 3 — Erreurs utilisateur

### Ligne vide
- [x] Paiement bloqué — `paymentDisabled()` retourne `true` si `EMPTY_LINES`
- [x] Message clair — `invoices.sale_page.msg_add_line` : "Ajoutez au moins une ligne produit"

### Total zéro
- [x] Paiement bloqué — `paymentDisabled()` : `totalTTC() <= 0`

### Stock insuffisant Agent
- [x] Modal affiché — `onPayClicked()` : `hasStockIssues() && canOverrideStock()`
- [x] Forçage impossible — `canOverrideStock` = `role === 'ADMIN'` → `false` pour Agent

### Stock insuffisant Admin
- [x] Modal — `stockOverrideConfirm` avec titre et message traduits
- [x] Forcer vente — `enableStockOverride()` + `validatePayment()`
- [x] Paiement accepté — `stockOverrideEnabled = true` désactive le blocage

---

## Section 4 — Recovery

### Refresh navigateur
- [x] Modal restauration après refresh — `ngOnInit()` charge `sessionStorage` → `restoreCartConfirm`
- [x] Reprendre fonctionne — `restoreCart()` restaure lignes, client, mode, montant
- [x] Nouvelle vente supprime snapshot — `onCancelRestoreCart()` → `cartStorage.clear()`
- [x] Pas de duplication lignes — `clearCartDraft()` + `createdInvoice()` check

---

## Section 5 — Messages utilisateur

- [x] `alert(` : **0 occurrence** dans `features/invoices/`
- [x] `console.log(` : **0 occurrence** dans `features/invoices/`
- [x] `console.error(` : **0 occurrence** dans `features/invoices/`
- [x] Toutes les erreurs passent par ToastService ou ConfirmModal — `facade.error()` → `smp-inline-error`, `ToastService` pour download/print, `ConfirmModal` pour actions guardées

---

## Section 6 — RTL

Zones critiques avec `<html dir="rtl">`:
- [x] PaymentSummary — `:host-context(html[dir="rtl"]) .ps-panel { direction:rtl }`
- [x] InvoiceHeader — `:host-context(html[dir="rtl"]) .ih-grid { direction:ltr; text-align:start }`
- [x] InvoiceLineGrid — `:host-context(html[dir="rtl"]) .business-head { direction: rtl }`
- [x] Smart Dock — `sales-invoice.page.ts` : `.smart-action-dock` → `direction:rtl`
- [x] Toast — `toast-container.component.ts` : `inset-inline-end:auto; inset-inline-start:16px` + `slideInRtl`
- [x] Modals — `confirm-modal.component.ts` : `html.rtl .modal-actions { flex-direction: row-reverse }`

---

## Résultat

```
UX Status: PASS

Issues:
P0: (none)
P1: (none)
P2: (none)
```
