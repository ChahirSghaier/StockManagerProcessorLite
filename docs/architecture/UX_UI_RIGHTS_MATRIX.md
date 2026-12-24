# Matrice des droits — UX/UI (rôle × page × action)

- **Statut** : RECON complétée — lecture seule, à valider avant contrat UX/UI.
- **Chemin de vérité appliqué** : `route → component → action UI → guard FE → store/service → endpoint → permission BE → état métier → verdict`.
- **Rôles actifs** : ADMIN / AGENT. Les workflows de caisse relèvent d'AGENT; les anciens comptes CAISSIER restent historiques et ne sont plus autorisés.
- **Légende** : ✔ = impliqué (BE ou FE), ✖ = refusé/absent, ~ = selon état métier, ○ = action non applicable au rôle, ? = à confirmer, ⚠ = écart constaté.
- **Verdict** : C = cohérent (FE↔BE, selon état) ; ⚠C = cohérent mais implicite/fragile ; ✗ = incohérence P0-P3 (réf. RECON §5.5).
- **Référence BE** : `SecurityConfig.java` matchers (M1..M14= lignes 69-82) + contôleurs.

---

## A. Ventes / Facturation (`/app/invoices/**` — guard FE : **AUCUN** ⚠)

| Page / Route | Rôle | Voir | Créer | Modifier | Supprimer | Valider | Retourner | Paiement | Contexte requis | Guard FE | Permission BE | État métier | Verdict |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| Vendre `/invoices/sale` | ADMIN | ✔ | ✔ | brouillon seul | — | ✔ (payer=validation) | — | ✔ | localisation (MAGASIN) | AUTH | POST /api/factures → AUTH | EN_ATTENTE→VALIDEE | C |
| Vendre `/invoices/sale` | AGENT | ✔ | ✔ | brouillon | — | ✔ (payer) | — | ✔ | idem | AUTH | idem | idem | C (⚠ stock-override admin-only front, §S6) |
| Détail `/sale/:invoiceId` | ADMIN | ✔ | — | brouillon (édition propre) | — | ✔ si EN_ATTENTE | ✔ proposé (toujours visible ⚠) | ✔ si reste>0 | — | AUTH | PATCH validation / paiements / retours : AUTH ; annulation AUTH | VALIDEE→PAYEE | ⚠ S3 S4 |
| Détail`/sale/:id` | AGENT | ✔ | — | brouillon | — | ✔ | ✔ proposé ⚠ | ✔ | — | AUTH | idem | idem | ⚠ |
| Brouillons `/invoices/drafts` | ADMIN | ✔ | — | — | ✔ (modal) | — | — | — | — | AUTH | DELETE /factures/{id} AUTH (tout rôle) | EN_ATTENTE | ⚠ S5 (route aussi AGENT) |
| Brouillons | AGENT | ✔ | — | — | ✔ (visible) ⚠ | — | — | — | — | AUTH | idem | — | ✗ S5 |
| Historique `/invoices/history` | ADMIN | ✔ | — | — | (dead code) | — | — | — | — | AUTH | GET /factures AUTH/anonyme | — | ⚠ S1 (vocab statuts) |
| Historique | AGENT | ✔ (URL) ⚠ | — | — | — | — | — | — | — | AUTH | — | ⚠ | ✗ S1 |
| Retours `/invoices/returns(:id)` | ADMIN | ✔ | retour | — | annuler retour | — | ✔ | — | ligne localisation | AUTH | POST /factures/{id}/retours AUTH (assertRetourAllowed) | VALIDEE+ | ⚠ S4 |
| Retours | AGENT | ✔ (URL) | retour ⚠ | — | — | — | ✔ | — | idem | AUTH | idem | — | ⚠ S4 |
| Print `/invoices/print` | BOTH | ✔ | — | — | — | — | — | — | — | AUTH | POST /export/factures/{id}/receipt | — | C |

Notes : risque global = **aucune garde de rôle** sur le module (`S1`) ; seules la session (auth) et les gardes BE in-method (`assert*`) protègent les mutations ; la mod. `retour` rejetée BE sur `EN_ATTENTE`/`ANNULEE` (`S4` P0) alors que FE la propose.

**Verrous pour le contrat UX/UI** : retour visible ⟺ statut VALIDEE/PAYEE/… ; annuler affiché ⟺ statut ≠ ANNULEE (+ avertissement si paiements existants) ; éditer visible ⟺ EN_ATTENTE seulement.

---

## B. Produits (`/app/products/**`)

| Page / Route | Rôle | Voir | Créer | Modifier | Supprimer | Valider | Contexte requis | Guard FE | Permission BE | État métier | Verdict |
|---|---|---|---|---|---|---|---|---|---|---|---|
| Shell `/products` | ADMIN | ✔ | ✔ | — | — | — | location | BOTH | GET /produits (C/A/GET : CAI,AGENT,ADMIN) | — | C |
| Shell | AGENT | ✔ | ✖ caché | — | — | — | — | BOTH | — | — | I1 (FE plus restrictif ; BE AGENT=oui) → si contrat : à trancher |
| Créer `/products/create` | ADMIN | — | ✔ | — | — | — | — | AUTH | POST /produits : AGENT+ADMIN (⚠ FE ADMIN only) | — | ⚠/I1 |
| Créer | AGENT | — | ✖ | — | — | — | — | ADMIN-only | POST AGENT permettre Œ — décision à prendre (documentaire) | | ⚠ |
| Détail `/products/:id` | ADMIN | ✔ arrêts | — | ✔ (identité) | ✔ archiver | — | MAGASIN | BOTH get | G/PUT /produits (AGENT+ADMIN) | état produit (ACTIVE/ARCHIVED) | ~ |
| Détail | AGENT | ✔ | — | ✖ (admin only UI) | ✖ | — | voir stock | BOTH | PUT = AGENT+ADMIN (BE permet) | — | ⚠/1 (FE plus strict) |
| Audit `/products/:id/audit` | BOTH | ✔ | — | — | — | — | — | BOTH | GET movements/… | — | C |
| Pricing /units :id | ADMIN | — | — | ✔ | — | — | — | A | PATCH /pricing, PUT hierarchy (AGENT+ADMIN) | — | ⚠/1 |

---

## C. Stock (`/app/stock/**` — parent FE : BOTH)

| Page / Route | Rôle | Voir | Créer | Modifier | Supprimer | Mvt entrée | Mvt sortie | Contexte requis | Guard FE | Permission BE | États | Verdict |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| Dashboard `/stock/dashboard` | BOTH | ✔ | — | — | — | — | — | location (balances) | BOTH | GET balances/per-location (AGENT,ADMIN) | — | C |
| Org-tree `/stock/organization` | BOTH | ✔ | — | — | — | — | — | — | BOTH | GET /locations/tree (AGENT+ADMIN) | — | C |
| Entrées `/stock/entry` | ADMIN | ✔ | via mouvement | — | — | ✔ | — | localisation | ADMIN (FE) | POST /stock/entry (AGENT+ADMIN BE) | — | ⚠/1 (BE plus permissif que FE) |
| Entrées | AGENT | ✖ route | — | — | — | — | — | — | ADMIN only | BE permet AGENT | — | ⚠ I1 |
| Sorties `/stock/exit` | BOTH | ✔ | — | — | — | — | ✔ | magasin | BOTH | POST /stock/exit (AGENT+ADMIN) | — | C |
| Transferts `/stock/transfers` | AGENT | ✔ depuis page « transfer » (ancienne) | ❌ route admin ? liste admin | — | — | — | — | — | BOTH (page de création) | POST /api/stock/transfer (ADMIN via `@PreAuthorize` ADMIN/MANAGER→ADMIN) ; POST /admin/transfers ADMIN | — | ✗ I2 (AGENT 403 attendu) |
| Transferts (détails admin) | ADMIN | ✔ | ✔ | exécute | annule | — | — | — | ADMIN routes | /admin/transfers ADMIN | DRAFT→EXECUTED | C |
| Locations config `/stock/locations` | ADMIN | ✔ | ✔ | ✔ | archive | — | — | — | ADMIN | PATCH/POST/DELETE ADMIN ; GET l.79 AGENT+ADMIN | MASTER | C |
| Locations détail `/stock/locations/:code` | BOTH | ✔ | — | Config (admin) | — | — | — | — | BOTH | GET AGENT+ADMIN | — | C |
| Counts `/stock/counts` | ADMIN | ✔ | ✔ | validation écart | — | — | — | — | ADMIN | POST /admin/stock/inventory/adjust ADMIN | — | C |
| Sessions inv. `/stock/inventory/:id` | BOTH (⚠, page SANS garde) | ✔ | — | open/submit/cancel ⚠ (actions sans garde rôle) | — | — | — | — | BOTH | POST /admin/inventory/sessions/{id}/open… ADMIN | DRAFT→OPEN→COUNTING→SUBMITTED | ✗ I3 (S2) |
| Inventory count `/inventory/:id/count` | BOTH | ✔ | — | comptage | — | — | — | — | BOTH | POST record-count ADMIN (BE) — FE AGENT accepté | OPEN | ~ |
| Review `/inventory/:id/review` | ADMIN | ✔ | — | — | — | — | — | — | ADMIN | POST submit/approve ADMIN | — | C |
| Reservations `/stock/reservations` | ADMIN | ✔ | ✔ | consume/cancel | — | — | — | — | ADMIN | /admin/inventory/reservations ADMIN | — | C |
| Receiving `/stock/receiving` | ADMIN | ✔ | ✔ | receive/approve | — | — | — | — | ADMIN | /admin/procurement/receiving ADMIN | — | C |
| Returns admin `/stock/returns` | ADMIN | ✔ | ✔ | confirm/complete | cancel | — | — | — | ADMIN | /api/admin/returns ADMIN | — | C |
| Movements `/stock/movements/:productId` | BOTH | ✔ | — | — | — | — | — | — | BOTH | GET movements (CAI…) | — | C |

---

## D. Dashboard & POS

| Page / Route | Rôle | Voir | Contexte requis | Guard FE | Permission BE | Verdict |
|---|---|---|---|---|---|---|
| Dashboard `/app/dashboard` | ADMIN | ✔ | filtre période/source | BOTH | GET /dashboard/** (CAI,AGENT,ADMIN) | C |
| Dashboard | AGENT | ✔ | — | BOTH | idem | ⚠ U6 : tuile « Sauvegarde » non admise (route ADMIN) |
| Session caisse `/pos-management/daily-session` | BOTH | ✔ | — | **AUCUN** (⚠) | POST/GET /agent/daily-sessions (AGENT+ADMIN) | ⚠ S1b : sans garde de rôle ; page utilisable par ADMIN (comportement d'hiérarchie) |
| Sessions audit `/app/agent-sessions` | ADMIN | ✔ | — | ADMIN | GET /admin/daily-sessions (ADMIN) | C |
| Session detail `/app/agent-sessions/:id` | ADMIN | ✔ | — | ADMIN | idem | C |

---

## E. Administration, settings, users

| Page / Route | Rôle | Voir | Créer/Modif | Supprimer | Guard FE | Permission BE | Verdict |
|---|---|---|---|---|---|---|---|
| Users `/users`, `/users/:id`, `/users/create` | ADMIN | ✔ | ✔ | ✔ | ADMIN | /admin/users ADMIN | C |
| Users | AGENT | ✖ route → redirect | — | — | ADMIN | ADMIN | C |
| Settings `/settings` | BOTH | ✔ | — | — | aucun | — | C (écrans locaux) |
| Settings company/stamp/scanner/system | ADMIN | ✔ | ✔ | — | ADMIN | /admin/config…, company ADMIN | C |
| Settings printer | BOTH | ✔ | ✔ (localStorage only) | — | aucun ⚠ | aucun endpoint | C sécurité (pure locale) ; note P3 cohérence |
| Admin `/admin/**` (reports, services, pricing, backup…) | ADMIN | ✔ | ✔ | — | chaque enfant ADMIN | /admin/** ADMIN (M12) | ? `moduleGuard` jamais utilisé — chacun enfant a roleGuard |
| Causal `/causal/**` | BOTH | ✔ | rewind (admin ? vérifier) | — | BOTH parent | /admin/intents (ADMIN+AGENT) ; causal query ADMIN | ~ |
| Inbox `/inbox` | BOTH | ✔ | — | action | BOTH | notifications AUTH | C |
| Entity `/entity/:k` | BOTH | ✔ | — | — | BOTH | — | — |
| License `/license-activation` | ADMIN (modale) | ✔ | activate | — | — | /api/license OPEN/post activation | C |
| Stock-info `/app/stock-info` | BOTH | ✔ | — | — | BOTH | GET technical | C (page non nav) |

---

## F. Matrice de décision finale (par page, obligations du contrat UX)

| Page | Obligation visuelle (proposition) |
|---|---|
| Détail facture | « Retourner » visible ⟺ statut `VALIDEE`/`PAYEE`/`PARTIELLEMENT_PAYEE` (jamais sur `EN_ATTENTE`/`ANNULEE`, refus BE confirmé) ; « Annuler » visible ⟺ ≠ `ANNULEE`, avec avertissement dédié si paiements existants |
| Brouillons | « Reprendre » → route éditeur `sale?invoiceId=` ; « Supprimer » → confirm avec libellé proprio (intent) |
| Historique | Statuts alignés sur `invoice_status` i18n (UNE vocabulaire) ; PAID → « Payée » |
| Vente | « Valider/Encaisser » désactivé + message explicite (stock, total≤0, réf. requise) ; stock-override visuel ADMIN only (voir décision S6) |
| Dashboard AGENT | retirer tuile admin-only (backup) |
| Inventory detail | actions ADMIN-only : masquer pour rôle ≠ ADMIN (ou règle backend symétrisée) |
| Transferts | soit offrir AGENT avec backend correspondant (décision I2), soit retirer du menu AGENT |
| Localisation | badge stable « contexte actif : MAGASIN » visible ; jamais 2 libellés différents |
| Système | les 3 statuts vocabullaires fusionnés dans un enum unique + i18n |

---

## G. Règles de construction du contrat (proposées, à confirmer)
1. **Un seul vocabulaire de statut** exposé (enum + i18n `invoice_status` — étendre FR/AR/EN).
2. **Frontend = projection des règles BE** : une action n'est présentée que si le BE l'accepte (garde statut OU rôle, non simplement l'avis du dev UI).
3. **Action visible mais impossible** → seulement pour _cause métier explicite_ (stock, montant) avec message clair, jamais en vrac silencieux.
4. **Toute action conditionnée par rôle** → vérifiée par `roleGuard` sur la route ET conditionnée dans le template.
5. **403/401 global** : interceptor HTTP central → toast « non autorisé » + redirection explicite (pas de /dashboard muet pour echec guard).
6. **Contexte location** : une seule source côté FE (store central) alimenté par un seul endpoint par rôle (fallback agent), visible dans la zone de l'utilisateur (avenue proposéepar lot 4).
