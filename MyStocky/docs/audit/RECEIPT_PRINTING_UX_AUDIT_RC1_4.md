# RC1.4.4 — Receipt & Printing UX Audit

**Date**: 2026-07-10
**Baseline**: RC1.4.3-INVOICE-GUARDS (HEAD)

---

## 1. Current Flow Map

```
validatePayment() success
        │
        ▼
transactionState = 'paid'
activeStep = 3
        │
        ├── ❌ NO auto-print
        │
        ├── Smart Dock appears:
        │   [PDF] [Excel] [Nouvelle vente]
        │
        ├── PaymentSummary shows 'paid' state:
        │   ✓ Vente enregistrée
        │   [PDF] [Nouvelle vente]
        │
        └── User must manually click PDF or Excel
```

## 2. Frontend Analysis

### 2.1 `InvoiceFacade.downloadReceipt()` (line 579)

```typescript
downloadReceipt(invoiceId: string): void {
    this.downloadBlob(invoiceId, 'pdf');
}
```

✅ Delegates to private method.

### 2.2 `InvoiceFacade.downloadBlob()` (line 587)

```typescript
private downloadBlob(invoiceId, format): void {
    this.repository.exportReceipt(...).subscribe({
        next: (blob) => {
            this.receiptDownloaded.set(true);
            // create link, click, revoke
        },
        error: () => {
            console.error('Receipt download failed for invoice:', invoiceId);  // ❸ SILENT ERROR
        },
    });
}
```

**Problems:**
- ❸ Error goes only to console — user never knows download failed
- No loading state during download
- No success toast after download
- Duplicated in `invoice-return.page.ts` and `sales-invoice-detail.page.ts`

### 2.3 `InvoiceRepository.exportReceipt()` (line 96)

```typescript
exportReceipt(invoiceId, format, notes): Observable<Blob> {
    return this.http.post(this.api.url(`/export/factures/${invoiceId}/receipt`),
        { includeQr: true, notes, format },
        { responseType: 'blob' });
}
```

✅ Correct API call.

### 2.4 `ThermalPrinterService`

- `printTicket(invoiceId, config, notes)`: POST `/api/printers/print-ticket` → `ThermalPrintResult`
- `printDirectTicket(invoiceData, config, notes)`: POST `/api/printers/print-direct` → `ThermalPrintResult`
- `testPrinter(config)`: POST `/api/printers/test` → `boolean`
- `getPrinterStatus(config)`: POST `/api/printers/status` → `{online, paper, error}`

✅ Service exists and is functional.
✅ Results have `{success, message, error}` format.

### 2.5 `ThermalPrinterConfigService`

- Manages config in `localStorage` under `thermal_printer_config`
- `getConfig()` returns current `ThermalPrinterConfig`
- `hasPrinter()`: implicit — checks if `config.host` is set

❌ No `isConfigured()` convenience method.

### 2.6 `InvoicePrintPage`

- Dedicated route for print preview
- Provides PDF download and thermal print buttons
- Used via navigation, not post-payment

### 2.7 Smart Dock (post-payment)

Current buttons:
```
[PDF] [Excel] [Nouvelle vente]
```

❌ No print button
❌ No receipt status indicator
❌ PDF/Excel disabled until invoice paid (already correct)

### 2.8 PaymentSummary 'paid' state

Current:
```
✓ Vente enregistrée
montant

[PDF reçu]
[Nouvelle vente]
```

❌ No print button
❌ No receipt status (printing/printed/failed)

## 3. Backend Analysis (read-only)

### 3.1 PDF Export Endpoint

```
POST /export/factures/{invoiceId}/receipt
Body: { includeQr, notes, format }
Response: Blob (PDF/Excel)
```

✅ Returns file directly.

### 3.2 Thermal Print Endpoint

```
POST /api/printers/print-ticket
Body: { invoiceId, config, notes }
Response: { success, message, error? }
```

✅ Returns structured result.
⏱️ No timeout documented — must handle client-side.

## 4. Problems Summary

| # | Problem | Location | Priority |
|---|---|---|---|
| P0 | No automatic printing after payment | No trigger in `validatePayment()` success | P0 |
| P0 | No receipt status feedback (printing/printed/failed) | No signal anywhere | P0 |
| P1 | `downloadReceipt()` error goes to console only | `downloadBlob()` error handler | P1 |
| P1 | No loading state during download/print | Missing signal | P1 |
| P1 | No print button in Smart Dock | Smart Dock template | P1 |
| P1 | No print button in PaymentSummary paid state | PaymentSummary template | P1 |
| P2 | No printer availability check before auto-print | Missing guard | P2 |
| P2 | No success toast after download | Missing `toast.success()` | P2 |
| P2 | `downloadBlob()` duplicated in 3 places | facade, detail page, return page | P2 |

## 5. Target Architecture

```
validatePayment() success
        │
        ├── receiptStatus = 'idle'
        │
        ├── if (autoPrintEnabled && printerConfigured)
        │       receiptStatus = 'printing'
        │       receiptService.print(invoice)
        │           ├── success → receiptStatus = 'printed'
        │           └── error   → receiptStatus = 'failed'
        │                           toast.error()
        │
        └── Smart Dock / PaymentSummary
                ├── receiptStatus = 'printed'  → 🟢 Imprimé
                ├── receiptStatus = 'failed'   → 🔴 [Réessayer] [PDF]
                └── receiptStatus = 'idle'     → [Imprimer] [PDF]
```

## 6. Implementation Plan

### RC1.4.4.1 — `downloadReceipt()` silent error → toast
- Inject `ToastService` in facade
- Replace `console.error` with `this.toast.error()`

### RC1.4.4.2 — Create `ReceiptActionService`
- `print(invoice)` → orchestrates thermal + fallback
- `downloadPdf(invoiceId)` → calls `repository.exportReceipt()`
- `downloadExcel(invoiceId)` → calls `repository.exportReceipt()`

### RC1.4.4.3 — Add `receiptStatus` signal
- Type: `'idle' | 'printing' | 'printed' | 'failed'`
- Reset in `newSale()`
- UI in PaymentSummary and Smart Dock

### RC1.4.4.4 — Auto-print config
- Add `autoPrintReceipt` to `CompanyService` (local storage)
- Trigger in `validatePayment()` success

### RC1.4.4.5 — Smart Dock + PaymentSummary update
- Add print button
- Show receipt status

## 7. Acceptance Tests

See RC1.4.4 spec document (user-defined tests).
