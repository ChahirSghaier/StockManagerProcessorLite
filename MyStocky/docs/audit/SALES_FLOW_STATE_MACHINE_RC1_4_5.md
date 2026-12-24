# RC1.4.5.2 — Transaction State Machine Audit

**Date** : 2026-07-10
**Scope** : Verify all transaction state transitions are coherent
**Status** : PASS (with documented limitations)

---

## State Map

```
idle
 │
 ├─ add lines → ready (implicit)
 │
 ▼
creating (validatePayment() → POST invoice)
 │
 ├── POST OK
 │      ▼
 │    paying (POST payment)
 │      │
 │      ├── OK + reste = 0 → paid
 │      ├── OK + reste > 0  → partial
 │      └── error           → failed
 │
 └── POST error → failed

partial
 │
 └── continuePayment() → paying → paid

failed
 │
 ├── Retry → continuePayment() or newSale()
 └── View invoice (navigate)

paid
 │
 └── newSale() → idle
```

---

## Transition Verification

### T1 — creating → failed
**Lines** : 367-371
- [x] `transactionState.set('failed')` — line 368
- [x] `saving` jamais `true` si la création échoue (le `switchMap` ne s'exécute pas)
- [x] `createdInvoice` reste `null` → nouvelle facture possible au retry
- [x] `activeStep.set(2)` — ligne 369 → l'utilisateur reste sur l'étape paiement

**Verdict** : PASS

### T2 — paying → failed
**Lines** : 367-371
- [x] `transactionState.set('failed')` — ligne 368
- [x] `createdInvoice` **préservé** (déjà set à la ligne 344 avant `pay()`)
- [x] `activeStep.set(2)` — ligne 369 → retry via `continuePayment()` ou vue facture
- [x] `saving` remis à `false` via `finalize` (ligne 350)

**Verdict** : PASS

### T3 — partial → paid
**Lines** : 328-358, 493-498
- [x] `continuePayment()` ne recrée **pas** de facture — pré-remplit `receivedAmount` + `activeStep=2`
- [x] `validatePayment()` vérifie `if (!this.createdInvoice())` → utilise `of(currentInvoice)` pour contourner le POST création (ligne 334-336)
- [x] `reste > 0 ? 'partial' : 'paid'` — ligne 357
- [x] `activeStep.set(reste > 0 ? 2 : 3)` — ligne 358
- [x] Auto-print seulement si `reste <= 0` (lignes 362-365)

**Verdict** : PASS

### T4 — paid → newSale
**Lines** : 469-491 — 21 reset actions :

| # | Variable | Action | Ligne |
|---|----------|--------|-------|
| 1 | inventory | `clearCache()` | 470 |
| 2 | lines | `set([])` | 471 |
| 3 | **createdInvoice** | `set(null)` | 472 |
| 4 | draftSaved | `set(null)` | 473 |
| 5 | draftSaving / draftLoading | `set(false)` | 474-475 |
| 6 | lineSuggestions | `set({})` | 476 |
| 7 | receivedAmount | `= 0` | 477 |
| 8 | paymentReference | `= ''` | 478 |
| 9 | customerName | `= ''` | 479 |
| 10 | invoiceDate | `= today()` | 480 |
| 11 | error | `set(null)` | 481 |
| 12 | selectedCustomer | `set(null)` | 482 |
| 13 | customers | `set([])` | 483 |
| 14 | activeStep | `set(1)` | 484 |
| 15 | **transactionState** | `set('idle')` | 485 |
| 16 | receiptDownloaded | `set(false)` | 486 |
| 17 | **stockOverrideEnabled** | `set(false)` via clearStockOverride() | 487 |
| 18 | stockOverrideReason | `set(null)` via clearStockOverride() | 487 |
| 19 | **cartDraft** | `cleared` via clearCartDraft() | 488 |
| 20 | **receiptStatus** | `set('idle')` | 489 |
| 21 | idempotencyKey | `= ''` | 490 |

**Gap mineur** : `paymentMode`, `selectedTicketValue`, `ticketQuantity`, `ticketIdentifiers` ne sont **pas** réinitialisés — le mode de paiement persiste entre ventes (comportement intentionnel acceptable).

**Verdict** : PASS (gap documenté, non bloquant)

### T5 — idle → creating guard
**Lines** : facade 78-89, page 171, PaymentSummary 19-73
- [x] **Double protection** :
  - Layer 1 (template) : `ngSwitch` sur `transactionState` cache le bouton Payer pendant `'creating'`/`'paying'`
  - Layer 2 (logique) : `paymentDisabled()` retourne `true` via `saving()` pendant `'paying'`
- [x] `creating` : spinner affiché (pas de bouton Payer dans le DOM)
- [x] `paying` : spinner affiché + `paymentDisabled() = true`

**Verdict** : PASS

### T6 — Refresh resilience
- [ ] `createdInvoice` **non persisté** → Smart Dock masqué après refresh
- [ ] `transactionState` **non persisté** → toujours `'idle'` au rechargement
- [x] Cart draft sessionStorage couvre le scénario **pré-paiement** (lignes en cours)
- [ ] `loadDraft(invoiceId)` ne set pas `transactionState` (reste `'idle'`)
- [ ] Pendant `paying` : état perdu au refresh → utilisateur doit trouver la facture dans l'historique

**Verdict** : ACCEPTABLE (comportement documenté)
> SMP Lite est une caisse locale sans persistance d'état transactionnel. Le backend détient la facture définitive. En cas de refresh pendant `paying`/`paid`/`partial`, l'utilisateur retrouve la facture via l'historique. Le cart draft couvre le scénario critique (lignes pré-paiement). `loadDraft()` ne restore pas `transactionState` — l'interface montre le formulaire de paiement, pas l'état exact (gap P2).

---

## Résultat

```
State Machine Status: PASS

Issues:
P0: (none)
P1: (none)
P2: loadDraft(invoiceId) ne restore pas transactionState — interface affiche le formulaire
      de paiement au lieu de l'état exact (paid/partial/failed). L'utilisateur peut
      continuer le paiement même si la facture est déjà payée (le backend rejettera).
```
