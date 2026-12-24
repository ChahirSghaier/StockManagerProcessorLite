# RC1.4 — Sales Flow Audit

**Date**: 2026-07-10
**Baseline**: RC1.3-INVOICE-LINE-UX-STABLE (HEAD)
**Audit for**: RC1.4.1 → RC1.4.x Sales Flow Stabilization

---

## 1. Complete Flow Map

```
Nouvelle vente
    │
    ▼
Ajout produits / services
    │
    ├── addProductLine()          → si doublon, incrémente quantité
    ├── addServiceLine()          → prix issu du registry
    ├── addManualLine()           → ligne libre vierge
    └── linkLineToProduct()       → associe ligne libre à un produit
    │
    ▼
Modification lignes
    │
    ├── quantité (stepper / input)
    ├── prix unitaire
    ├── remise (% / fixe)
    ├── désignation
    ├── unité
    └── localisation stock
    │
    ▼
Validation panier
    │
    ├── PaymentSummary affiché
    ├── mode paiement sélectionné
    ├── montant reçu saisi / tokens
    └── bouton Payer activé si paymentDisabled() = false
    │
    ▼
validatePayment()
    │
    ├── 1. Guard paymentDisabled()
    ├── 2. Génération idempotencyKey
    ├── 3. buildCreateRequest() → InvoiceCreateRequest
    ├── 4. POST /factures (avec Idempotency-Key)
    ├── 5. PATCH /factures/{id}/paiement (avec Idempotency-Key)
    ├── 6. Succès → transactionState = 'paid', step = 3
    └── 7. Échec → transactionState = 'failed', erreur affichée
    │
    ▼
Post-paiement
    │
    ├── Smart Dock : téléchargement reçu (PDF/Excel)
    ├── Nouvelle vente (si payé)
    └── Encaisser reste (si partiel)
    │
    ▼
Impression
    │
    ├── InvoicePrintPage (PDF / thermique)
    ├── exportReceipt() → POST /export/factures/{id}/receipt
    └── ThermalPrinterService → POST /api/printers/print-ticket
```

---

## 2. Analyse Facade : `InvoiceFacade`

### 2.1 Transaction State Machine

```
idle ──► creating ──► paying ──► paid
                  │               ▲
                  ▼               │
                failed ───────────┘
                   │
                   ▼ (rollbackPayment)
                 idle
```

État actuel : correct. La machine empêche de re-soumettre un paiement en cours (`paying → paying` impossible).

**Problème potentiel** : `activeStep` est un signal `WritableSignal<number>` initialisé à 1. Il n'est PAS réinitialisé par `transactionState` — c'est le code métier qui le met à jour. Si `validatePayment()` échoue après création facture mais avant paiement (`state='failed'`), le step reste à 2 (paiement). C'est correct car l'utilisateur peut retenter.

### 2.2 Guard `paymentDisabled()` — Ligne 62

```typescript
return  errors.length > 0       // validation produit/service
     || this.saving()            // double-click protection
     || hasStockIssue()          // stock insuffisant
     || this.totalTTC() <= 0     // total nul
     || this.amountSentToBackend(...) <= 0  // montant envoyé nul
     || (requiresReference && !ref);        // reference obligatoire manquante
```

| Condition | Risque |
|---|---|
| `errors.length > 0` | ✅ Bloque les lignes vides, services inactifs, total zéro |
| `this.saving()` | ✅ Anti-double-clic |
| `hasStockIssue()` | ⚠️ **Bloque la vente même si le vendeur veut passer outre** |
| `this.totalTTC() <= 0` | ✅ Bloque les paniers gratuits |
| `amountSentToBackend <= 0` | ✅ Bloque si montant reçu insuffisant |
| reference manquante | ✅ Bloque TPE/chèque sans référence |

### 2.3 `validatePayment()` — Ligne 300

Forces :
- Idempotency key sur les deux appels (create + pay)
- `transactionState` empêche les doubles soumissions
- Rollback disponible après échec

Faiblesses :
- Pas de timeout sur les appels API — le bouton peut rester bloqué si le serveur ne répond pas
- `rollbackPayment()` dépend de l'API d'annulation — si le backend échoue aussi, l'état reste "failed" sans issue
- Pas de sauvegarde automatique du panier avant soumission (si le navigateur crash pendant `creating`, le panier est perdu)

### 2.4 `setExactPayment()` — Ligne 373

```
Si createdInvoice existe : receivedAmount = resteAPayer ?? montantTTC
Sinon : receivedAmount = totalTTC()
```

✅ Simple et efficace.

### 2.5 `continuePayment()` — Ligne 399

```
receivedAmount = resteAPayer
activeStep = 2
```

⚠️ **Risque** : si `resteAPayer` est null/undefined, `receivedAmount` devient `undefined`, ce qui peut désactiver le bouton payer (via `amountSentToBackend <= 0`).

### 2.6 `newSale()` — Ligne 379

Réinitialise TOUS les signaux. ✅ Propre.

Mais... ⚠️ **Perte de la facture précédente en cours** : si l'utilisateur clique "Nouvelle vente" avant d'avoir téléchargé le reçu, il n'y a pas de confirmation. La facture existe en base mais le reçu n'est pas téléchargé.

---

## 3. Validation Panier — Problèmes identifiés

### P0 — Critique

| # | Problème | Localisation | Impact |
|---|---|---|---|
| **P0.1** | **Pas de confirmation avant "Nouvelle vente"** | `newSale()` | Le vendeur peut perdre l'accès rapide au reçu d'une vente terminée |
| **P0.2** | **Stock insuffisant bloque le paiement sans option forcer** | `paymentDisabled()` → `hasStockIssue()` | Blocage caisse si stock réel non synchronisé ; le vendeur ne peut pas vendre le dernier article en rayon |
| **P0.3** | **Panier perdu si le navigateur ferme pendant la vente** | Aucune sauvegarde automatique | Aucune persistance du panier hors brouillon manuel |
| **P0.4** | **Aucune indication utilisateur de l'étape de transaction** | `transactionState` non exposé au template | L'utilisateur ne sait pas si l'appel API est en cours (`creating` vs `paying`), juste `saving` = true |

### P1 — Important

| # | Problème | Localisation | Impact |
|---|---|---|---|
| **P1.1** | `resteAPayer` null peut casser `continuePayment()` | `continuePayment()` | Paiement partiel impossible si le backend ne retourne pas `resteAPayer` |
| **P1.2** | `rollbackPayment()` fragile | Ligne 350 | Dépend de deux appels API qui peuvent aussi échouer ; si les deux échouent, l'état reste "failed" sans issue utilisateur |
| **P1.3** | Pas de feedback différencié "facture créée" vs "paiement échoué" | `validatePayment()` | Si la facture est créée mais le paiement échoue, l'utilisateur ne voit pas que la facture existe |
| **P1.4** | `idempotencyKey` utilise `Date.now()` | Ligne 309 | Peut causer des collisions si deux paiements sont lancés dans la même milliseconde |

### P2 — Souhaitable

| # | Problème | Localisation | Impact |
|---|---|---|---|
| **P2.1** | Pas d'auto-save brouillon | `saveDraft()` | L'utilisateur doit cliquer manuellement "Sauvegarder brouillon" |
| **P2.2** | Pas de restauration panier après fermeture inopinée | Aucun | Si le navigateur crash, le panier est perdu |
| **P2.3** | Pas de timeout API | `validatePayment()` | Si le backend ne répond pas pendant 30s, le bouton reste désactivé |
| **P2.4** | `downloadReceipt()` échoue silencieusement | Ligne 498-520 | L'erreur est loggée mais pas affichée à l'utilisateur |

---

## 4. Paiement — Analyse Détaillée

### 4.1 Flux `validatePayment()`

```
1. paymentDisabled()? → retour
2. idempotencyKey = Date.now() + UUID
3. req = buildCreateRequest()
4. transactionState = 'creating'
5. repository.create(req, idempotencyKey)
     │
     ▼ (succès)
6. createdInvoice = result
7. transactionState = 'paying'
8. saving = true
9. paymentReq = { modePaiement, montant, montantRecu, reference }
10. repository.pay(invoiceId, paymentReq, idempotencyKey)
      │
      ├── (succès)
      │   ├── createdInvoice = updatedInvoice
      │   ├── transactionState = 'paid'
      │   ├── activeStep = 3
      │   └── idempotencyKey = ''
      │
      └── (erreur)
          ├── transactionState = 'failed'
          ├── error = extractError(err)
          └── activeStep conservé à 2
```

### 4.2 Montant envoyé

```typescript
amountSentToBackend(invoice?): number {
  const total = invoice?.resteAPayer ?? this.totalTTC();
  return Math.min(total, this.receivedAmount);
}
```

✅ Correct : n'envoie jamais plus que le total dû.

### 4.3 Modes de paiement

| Mode | Particularité | Risque |
|---|---|---|
| `ESPECES` | Montant libre, monnaie rendue | Aucun |
| `TICKET_RESTAURANT` | Appel à `syncTicketAmount()`, valeurs prédéfinies | ⚠️ `selectedTicketValue` et `ticketQuantity` sont des propriétés mutables, pas des signaux — pas de réactivité |
| `TPE` | `setExactPayment()` appelé automatiquement | OK |
| `CHEQUE` | `setExactPayment()` appelé automatiquement, référence obligatoire | OK |

---

## 5. Brouillons — Analyse

### 5.1 `saveDraft()` — Ligne 406

```
Si createdInvoice → return (ne sauvegarde pas une facture finalisée)
Si pas de lignes → return
Si pas de client sélectionné → return (bloquant)
Si draft existant → PUT /factures/{id}
Sinon → POST /factures
draftSaved = resultat
```

**Problèmes** :
- ❌ Pas de sauvegarde automatique périodique
- ❌ La sauvegarde exige un client sélectionné — pas de brouillon sans client
- ❌ Pas de limite de temps / nombre de brouillons

### 5.2 `loadDraft()` — Ligne 433

```
GET /factures/{id}
→ createdInvoice = resultat
→ activeStep = 2 (va directement au paiement)
```

✅ Simple. Mais : ⚠️ les lignes sont chargées depuis le backend, pas depuis le cache local. Si le draft a été créé il y a longtemps, les prix/stock peuvent avoir changé.

---

## 6. Impression — Analyse

### 6.1 Flux impression

```
Paiement réussi
    │
    ├── Impression automatique ? ❌ PAS D'IMPRESSION AUTOMATIQUE
    │
    ├── Téléchargement manuel via Smart Dock
    │   ├── PDF → POST /export/factures/{id}/receipt → Blob → download
    │   └── Excel → même endpoint, format différent
    │
    └── InvoicePrintPage (route dédiée)
        ├── PDF → exportReceipt()
        └── Thermique → ThermalPrinterService.printTicket()
```

### 6.2 Problèmes impression

| # | Problème | Impact |
|---|---|---|
| **P0** | **Pas d'impression automatique après paiement** | Le vendeur doit cliquer manuellement pour obtenir le reçu. En caisse réelle, l'impression doit être automatique |
| **P1** | `downloadReceipt()` échoue silencieusement (console.error seulement) | L'utilisateur ne sait pas si le téléchargement a échoué |
| **P1** | Pas de gestion d'absence d'imprimante | Si l'imprimante thermique est hors-ligne, pas de fallback vers PDF |
| **P2** | Pas de réimpression depuis l'écran d'accueil (nécessite historique) | Le vendeur doit naviguer vers l'historique pour réimprimer |

---

## 7. Erreurs — Analyse

### 7.1 Gestion actuelle

```typescript
// Signal d'erreur unique
readonly error = signal<string | null>(null);

// extractError() — Ligne 611
private extractError(err: unknown): string {
  if (err instanceof HttpErrorResponse) {
    if (typeof err.error === 'string') return err.error;
    try { ... } catch { ... }
    return err.message;
  }
  return String(err);
}
```

**Problème** : signal unique `error`. Si une erreur survient pendant `validatePayment()`, elle écrase toute erreur précédente. Pas de file d'erreurs, pas d'horodatage.

### 7.2 Cas d'échec non couverts

| Scénario | Comportement actuel |
|---|---|
| Facture créée (POST /factures OK) mais paiement échoue | `transactionState = 'failed'`, erreur affichée. Facture existe en base avec statut `NON_PAYE` |
| Paiement OK mais impression échoue | Aucune conséquence métier — la facture est payée. L'utilisateur peut réimprimer depuis l'historique |
| Double soumission (idempotency key absente) | Protégé par `saving` signal + `idempotencyKey` |
| Connexion perdue pendant `creating` | `transactionState` reste bloqué. L'utilisateur peut rafraîchir, mais le panier est perdu |
| Panier vidé entre `creating` et `paying` | Impossible car `saving` bloque les mutations de lignes |

---

## 8. Recommandations RC1.4

### RC1.4.2 — Payment State Machine

- [x] Exposer `transactionState` dans le template pour feedback utilisateur (animations, messages)
- [ ] Ajouter un timeout API configurable (30s max)
- [ ] `rollbackPayment()` : si l'annulation API échoue, proposer un lien vers l'historique pour gestion manuelle
- [ ] Renforcer `continuePayment()` contre `resteAPayer` null

### RC1.4.3 — Invoice Validation Guards

- [ ] Confirmation avant "Nouvelle vente" si reçu non téléchargé
- [ ] Option "Vente forcée" pour ignorer le stock insuffisant (avec confirmation)
- [ ] Auto-save du panier dans `sessionStorage` à chaque modification de ligne
- [ ] Restauration du panier au `init()` si pas de facture en cours

### RC1.4.4 — Receipt / Printing UX

- [ ] Impression automatique après paiement réussi (configurable)
- [ ] Feedback utilisateur si impression échoue (toast)
- [ ] Fallback PDF si imprimante thermique hors-ligne
- [ ] `downloadReceipt()` → toast d'erreur au lieu de `console.error`

### RC1.4.5 — Sales Flow Freeze

- [ ] Vérifier que tous les toasts marchent après chaque action
- [ ] Vérifier que l'état de la facture est toujours visible
- [ ] Tester manuellement : vente complète → perte connexion → reprise
- [ ] Tester : paiement partiel → complément → impression

---

## 9. Tests Acceptation RC1.4

### Test 1 : Vente complète

```
1. Ajouter 3 produits
2. Sélectionner mode "ESPECES"
3. Saisir montant reçu > total
4. Cliquer Payer
→ Facture créée, statut PAYE
→ Monnaie rendue affichée
→ Smart Dock : PDF + Nouvelle vente
```

### Test 2 : Paiement partiel

```
1. Ajouter 1 produit à 100 DT
2. Sélectionner mode "ESPECES"  
3. Saisir 60 DT
4. Cliquer Payer
→ Facture créée, statut PARTIELLEMENT_PAYE
→ Smart Dock : PDF + Encaisser reste
5. Cliquer "Encaisser reste"
6. Saisir 40 DT
7. Cliquer Payer
→ Facture statut PAYE
```

### Test 3 : Échec paiement

```
1. Ajouter 1 produit
2. Cliquer Payer
3. Simuler erreur API (couper backend)
→ transactionState = 'failed'
→ Message d'erreur visible
→ Facture NON_PAYE en base
→ Rollback possible
```

### Test 4 : Brouillon

```
1. Ajouter 1 produit, sélectionner client
2. Cliquer "Sauvegarder brouillon"
→ Brouillon sauvé
3. Recharger la page
4. Naviguer vers la liste des brouillons
5. Charger le brouillon
→ Lignes restaurées, step = 2
```

### Test 5 : Nouvelle vente sans perte

```
1. Vente terminée (payée)
2. Smart Dock affiché avec reçu
3. Cliquer "Nouvelle vente"
→ Confirmation : "Téléchargez d'abord le reçu ?"
→ Après confirmation, nouvelle vente
```

---

## 10. Architecture Cible — Recommandations

L'architecture actuelle (`facade → service → repository → backend`) est saine. Les problèmes sont des trous dans le state machine et le feedback utilisateur, pas des défauts structurels.

### État actuel

```
SalesInvoicePage (template + événements)
    │
    ▼
InvoiceFacade (orchestration métier)
    │
    ├── InvoiceDomainService (règles métier)
    ├── InvoiceRepository (API backend)
    ├── BillingEngine (stratégies de facturation)
    └── InvoiceIntentFactory (traçabilité)
```

### Recommandations minimales

1. **Exposer `transactionState`** au template pour feedback visuel
2. **Auto-save panier** dans `sessionStorage` via effet sur `lines()`
3. **Confirmation "Nouvelle vente"** via le `ConfirmModalComponent` existant
4. **Timeout API** dans `validatePayment()` via RxJS `timeout()` operator
5. **Toast sur erreur impression** au lieu de `console.error`
6. **Option forcer stock** : toggle dans le guard `paymentDisabled()`

Ces 6 changements couvrent tous les P0 et la plupart des P1 identifiés, sans modifier l'architecture existante.
