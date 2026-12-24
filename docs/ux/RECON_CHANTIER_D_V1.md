# RECON CHANTIER D — Annulation et Remboursement (V1)

Date : 2026-08-12
Statut : Implémenté (périmètre validé E1 + E2 + E4)
Contrat : Implementation Plan V2 (principes D1-D7)

## 1. Contexte

Le plan V2 « Annulation et Remboursement » prévoyait : `RemboursementFacture`,
`PaymentLedgerJpa.operationType`, `InvoicePaymentService.rembourserFactureAnnulee`,
`POST /api/v1/invoices/sales/{factureId}/refund`, `AgentDailySessionJpa`
`refundCount`/`totalRefundAmount` + `recordRefund`, restitution stock à l'annulation,
matrice de 9 scénarios de test.

**Constat majeur de la RECON** : le plan était déjà implémenté à ~95 % dans le
working-tree backend (jamais committé) : domaine (`Facture.totalPaid()/totalRefunded()/
remainingToRefund()`, `historiqueRemboursements`), service de remboursement complet
(idempotence par `idempotencyKey`, plafond, ledger, `recordRefund` caisse), DTO,
mapper, caisse, restitution stock, test d'intégration 9 scénarios.

Rappel : le backend a évolué au-delà de la borne `f9ec175` (HEAD actuel `d8f3e20`,
commits L-F backend dont migration V12).

## 2. Constats RECON (lecture seule, tous vérifiés à la main)

| # | Constat | Sévérité | Sort |
|---|---|---|---|
| E1 | `RefundRequest` importé dans `FactureController` (:15) mais **aucun endpoint HTTP** — service non exposé | Majeure | Corrigé |
| E2 | **Bug latent** : `InvoiceQueryService.toFacture` (:898) n'hydrate pas le `PaymentLedger` → tous les GET renvoient `totalRefunded=0`/`remainingToRefund=montant` après remboursement (alors que `InvoicePaymentService.loadFacture` :211 l'hydrate) | Majeure | Corrigé |
| E3 | `CashReconciliationEngine.computeExpected` ignore `totalRefundAmount` → attendu caisse surestimé du montant remboursé (SURPLUS fictif) | Moyenne | **Hors périmètre** (décision utilisateur : politique de réconciliation inchangée) |
| E4 | `refundCount`/`totalRefundAmount` non initialisés à l'ouverture/préparation de session (restaient null) | Mineure | Corrigé |

Correction de RECON : `RemboursementFacture.java` **existe** (`entities/facture/`,
15 lignes, builder) — le rapport préliminaire l'avait déclaré absent à tort (glob `*Refund*`
raté).

## 3. Périmètre validé (utilisateur, 12/08/2026)

**E1 + E2 + E4. E3 exclu.**

## 4. Implémentation

### E1 — Endpoint HTTP de remboursement
`FactureController.java` : `POST /api/factures/{id}/remboursement`
(convention repo : POST pour les retours ; le plan V2 proposait `/api/v1/invoices/sales/...`
qui ne correspond pas au contrôleur existant `/api/factures`).

### E2 — Hydratation du ledger en lecture
- `JpaPaymentLedgerRepository` : + `findByInvoice_IdInOrderByCreatedAtAsc(List<String>)`
- `InvoiceQueryService` : `hydrateLedger(facture, ledgers)` (mapping REFUND →
  `RemboursementFacture` identique au chemin écriture), appliqué dans `toFacture`
  (lecture simple) et `bulkToFacture` (lecture batch, une seule requête `In`).

### E4 — Initialisation session caisse
`AgentDailySessionService` : `setRefundCount(0)` + `setTotalRefundAmount(0.0)` aux
3 créations de session (`openSession`, `prepareDailySessions`, `markAdministrativePresence`).

### Tests ajoutés
- `FactureControllerHttpTest` : +3 (200 + user courant, 400 body invalide, 409 conflit)
- `InvoiceCancellationAndRefundIntegrationTest` : +2 (Cas 10 : la lecture `getFactureById`
  restitue `totalPaid=100`/`totalRefunded=100`/`remainingToRefund=0` après remboursement ;
  Cas 11 : ouverture de session initialise les compteurs à 0)

## 5. Résultats tests

- Ciblés (intégration + contrôleur) : **46/46 SUCCESS**
- Suite complète : 1013 tests — **7 échecs non imputables au chantier D**, tous
  reproduits en isolation :
  1. `V7_NormalizeUnitValuesMigrationTest` ×3 : liste de migrations codée en dur jusqu'à
     V11 vs `LATEST_SCHEMA_VERSION` = 12 (introduit par le commit backend `d8f3e20`)
  2. `InvoiceStockAdapterTest.cancellation_of_sale_performs_entry` : NPE dans
     `StockWorkflowFacade.entry` — WIP utilisateur sur `InvoiceStockAdapter`
  3. `VenteProcessorTest` : UnnecessaryStubbingException — WIP utilisateur
     (`VenteProcessor`, `VenteProcessorTest`)
  4. `FactureServiceTest` ×2 : NPE processeur null — WIP utilisateur sur
     `InvoiceCommandService`
- Compilation isolée : worktree HEAD + diff stagé → **zéro erreur** imputable au
  chantier D (HEAD `d8f3e20` ne compile pas seul : LocationFactory/SetupBootstrapService
  dépendent du WIP `LocationType` non commité — état préexistant).

## 5bis. Commit

**`b59225a`** — feat(invoice): D - endpoint remboursement facture annulee (POST
/{id}/remboursement), hydratation PaymentLedger en lecture (E2), init compteurs caisse
(E4) + tests (11 scenarios). 19 fichiers, +709/−9.

## 6. État du working-tree au moment du chantier

Le backend contenait un WIP utilisateur massif (41 fichiers modifiés + untracked).
Le socle fonctionnel du plan D (domaine, service, caisse, stock, tests 9 scénarios)
était dans ce WIP, non committé. Le commit du chantier D **doit** inclure ce socle
(sinon `FactureController` ne compile pas : `rembourserFactureAnnulee` absent de HEAD).

Composition du commit (à valider par l'utilisateur) :
- Mes changements : `FactureController`, `JpaPaymentLedgerRepository`,
  `InvoiceQueryService` (5 blocs, hors blocs remise S11.4), `AgentDailySessionService`
  (inits + `recordRefund` WIP D), hunks tests (`FactureControllerHttpTest`,
  `FactureServiceTest` l.188)
- WIP D : `Facture`, `FactureResponse`, `FactureMapper`, `FactureService`,
  `InvoicePaymentService`, `AgentDailySessionJpa`, `PaymentLedgerJpa`,
  `InvoiceStockAdapter` (guard EN_ATTENTE) — + untracked `RefundRequest`,
  `RemboursementFacture`, `InvoiceCancellationAndRefundIntegrationTest`
- Reste du WIP S11.4 (`ProductJpa`, `TransferRequest`, remises `InvoiceQueryService`,
  throw « Localisation manquante » `InvoiceStockAdapter`, …) : **non commité**

## 7. Hors périmètre / dette documentée

- E3 (réconciliation caisse) : intégrer `totalRefundAmount` à `computeExpected` —
  décision politique à trancher plus tard
- Échecs de tests préexistants ci-dessus (à corriger dans leur chantier d'origine)
- Frontend : aucune consommation des champs `totalRefunded`/`remainingToRefund`
  (constat : zéro référence dans `src/`) — chantier 100 % backend
