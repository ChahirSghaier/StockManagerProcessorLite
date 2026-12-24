# RECON UX/UI — Ergonomie & Sécurité Métier des Pages

- **Statut** : RECON **validée** — implémentation par lots selon `UX_UI_CONTRACT.md` v1.0 🔒 (suivi §11).
- **Chantier** : UX/UI — Ergonomie & Sécurité Métier des Pages (indépendant de S11.4/S11.4-J, verrouillés).
- **Baseline** : backend `2a72594`, frontend/parent courant — rien n'a été touché.
- **Méthode** : inventaire routes → pages → guards → sécurité backend → états/actions → contexte localisation → matrice rôle × page × action.

---

## 1. Périmètre et sources

Analysés en lecture seule :
- **Frontend Angular `MyStocky`** : routes, guards, nav, pages critiques (invoices, dashboard, products, stock, pos-management), types/enums, i18n.
- **Backend Spring `MyStocky_backend`** : SecurityFilterChain, 56 contrôleurs, rôles (`UserRole`), services de contexte.

Rôles du domaine : **ADMIN / AGENT / CAISSIER** (CAISSIER n'est utilisé nulle part dans les guards frontend ; `MANAGER` est un fantôme backend — `hasAnyRole('ADMIN','MANAGER')` ≈ ADMIN seul).

## 2. Inventaire routes publisher → page → guards

### 2.1 Routes publiques (hors `/app`)
| Route | Page | Note |
|---|---|---|
| `/welcome`, `/setup(/company)`, `/login`, `/license-activation` | WelcomePage, SetupWizardPage, LoginPage, LicenseActivationPage | Publiques par conception |
| `/app` (vide, `**`) | — | redirect → `/welcome` ; aucune page 404 dédiée |

### 2.2 Shell `/app` (DesktopShellComponent) — guards chaîne
`welcomeGuard → setupGuard → authGuard → licenseGuard` (ordre ; `licenseGuard` tolère backend down en offline/trial).

Navigation : `navigation.config.ts` — `AGENT_NAV` (11 liens/4 groupes) et `ADMIN_NAV` (33 liens/6 groupes), filtrée par rôle dans `DesktopShellComponent.filteredNav()`.

### 2.3 Enfants `/app` — synthèse rôle × guard
| Domaine | Garde | ADMIN | AGENT | Notes |
|---|---|---|---|---|
| `/app/dashboard` | — | ✓ | ✓ | Tuile « Sauvegarde » proposée à l'AGENT mais route ADMIN (action morte) |
| `/app/reports` | `roleGuard(['ADMIN'])` | ✓ | ✗ | |
| `/app/products` (parent) | `roleGuard BOTH` | ✓ | ✓ | `create/categories/pricing/units` → ADMIN uniquement ; `detail/audit` → BOTH |
| `/app/invoices/**` | **AUCUN** | ✓ | ✓ | **Tout le module factures accessible à tout utilisateur authentifié** (import mort `roleGuard` dans invoices.routes.ts:2) |
| `/app/causal`, `/app/inbox`, `/app/entity`, `/app/stock-info` | `[ADMIN, AGENT]` | ✓ | ✓ | |
| `/app/stock/**` | parent `[ADMIN, AGENT]` ; enfants `ADMIN` (entry, counts, locations, reservations, receiving, returns/transfers admin, inventory/new, inventory review) | ✓ | partiel | `organization/exit/transfers/movements/:productId/inventory/:id(/count)` → BOTH |
| `/app/pos-management` | **AUCUN** (parent et enfants) | ✓ | ✓ | daily-session sans garde de rôle |
| `/app/agent-sessions` | `roleGuard(['ADMIN'])` | ✓ | ✗ | |
| `/app/users/**`, `/app/admin/**` (16 enfants), `/app/license-activation` | `roleGuard(['ADMIN'])` | ✓ | ✗ | Parent `/app/admin` non gardé, chaque enfant l'est |
| `/app/settings` | aucun ; enfants `company/stamp/scanner/system` ADMIN ; **`printer` SANS garde** | partiel | `printer` ouvert | |

### 2.4 Routes routées mais absentes de la nav (accès par URL directe seulement)
- `/app/stock/counts` (CountPage — **aucun lien du tout**), `/app/stock-info`, `/app/inbox`
- `/app/causal/{diff,trace,explain,effect,movements/:id,locations*}`
- `/app/invoices/{quick-sale,drafts,sale/:id,print,print/:id,returns/:id}`
- `/app/products/:id/{pricing,units,audit}`, `/app/agent-sessions/:id`, `/app/users/{create,:id}`
- `/app/admin/{promotions,decisions,queue,health,stock/consistency,diagnostic,offline-settings,service-executions/…}`
- `/app/stock/{transfers/list,new,:id,reservations/*,receiving/*,returns/*,locations*,inventory/new,:id,:id/count,:id/review}`
- Redirections techniques : `/app/inventory/*` → stock, `/app/daily-session`, `/app/stock/{history,transfer,count,location-tree}`, `/causal/{warehouses*,dashboard,graph,query}`

### 2.5 Pages orphelines (fichiers non référencés par aucune route)
- `features/causal/pages/causal-warehouse-list.page.ts` et `causal-warehouse-detail.page.ts` (legacy remplacé par `locations`)

## 3. Classification critique / secondaire

| Priorité | Pages |
|---|---|
| **P1 Critique** | Vente/création facture (`invoices/sale`), Détail facture (`invoices/sale/:id`), Retours (`invoices/returns`), Historique (`invoices/history`), Brouillons (`invoices/drafts`), Caisse session (`pos-management/daily-session`) |
| **P2 Important** | Produits (shell/detail/create), Stock (entry/exit/transfer/organization/inventory), Dashboard, Locations (config/detail) |
| **P3 Secondaire** | Settings, Users, Admin (reports, services, backup…), Causal, Inbox, Stock-info |

## 4. Matrice rôle × page × action (synthèse contractuelle)

| Action | Page | ADMIN | AGENT | Backend réel |
|---|---|---|---|---|
| Créer/Vendre facture | sale | ✓ | ✓ | AUTH tout rôle (SecurityConfig anyRequest permitAll + auth) |
| Payer facture | detail | ✓ | ✓ | AUTH tout rôle (idem) |
| Annuler facture | detail | ✓ (affiché si ≠ ANNULEE) | ✓ (idem) | AUTH tout rôle — *MAIS visible sur PAYEE/PARTIELLEMENT_PAYEE* |
| Retour facture | detail/returns | ✓ | ✓ | AUTH tout rôle — *-il proposable sur BROUILLON/ANNULEE* |
| Imprimer PDF/Excel | detail/history | ✓ | ✓ | `POST /export/factures/{id}/receipt` AGENT ok |
| Supprimer facture/brouillon | drafts | ✓ | ✓ (sans garde) | `DELETE /factures/{id}` tout rôle authentifié |
| Créer/éditer produit | products | ✓ | ✗ (caché) | `POST/PUT /produits` AGENT+ADMIN (back ouvert) — **front interdit plus que backend** |
| Init stock / pricing | product-detail | ✓ | ✗ | idem AGENT+ADMIN |
| Entrées stock (entry) | entry | ✓ | ✗ (route ADMIN) | `POST /stock/entry` AGENT+ADMIN (back plus permissif) |
| Sorties stock (exit) | exit | ✓ | ✓ | `POST /stock/exit` AGENT+ADMIN |
| Transferts | transfers | ✓ | ✓ | `POST /admin/transfers` **ADMIN seul** — AGENT : bouton visible? (route partagée — à confirmer) |
| Inventaire (session) | inventory | ✓ | ✓ (count) | open/submit → ADMIN-only backend (`/api/admin/inventory/…`) — page `:id` sans garde (AGENT peut cliquer Ouvrir/Compter) |
| Dashboard (filtres) | dashboard | ✓ | ✗ caché | GET /dashboard → tous |
| Backup / admin | dashboard tuile | ✓ | ✗ affiché et routé ADMIN (action morte pour AGENT) | `/api/admin/backup` → ADMIN |
| Settings printer | settings/printer | ✓ | ✓ (sans garde) | — |
| Users / User création | users | ✓ | ✗ | ADMIN |
| Locations admin (config) | stock/locations | ✓ | ✗ | PATCH/POST `locations` ADMIN |

> BACKEND = source de vérité : plusieurs pages front sont **plus restrictives que le backend** (produits AGENT, entry) ; à l'inverse les actions front sans garde s'appuient sur un backend trop permissif (retours sur états interdits, annulation payée, suppression tout rôle) — la **chaîne front→back doit être corrigée des deux côtés**, mais sans toucher au contrat financier S11.4.

## 5. Classification des constats

### 5.1 Dette UX (affichage, cohérence visuelle)
- **U1 Statuts divergents** : 3 vocabulaires de statut (PaymentStatus anglais `UNPAID/PARTIALLY_PAID/PAID/CANCELLED`, `facture-status.generated.ts` français `EN_ATTENTE/VALIDEE/…`, et mapping historique `PAYE/PARTIELLEMENT_PAYE/EN_ATTENTE_APPROBATION`). Badges incohérents selon page (`payment-status.util.ts:4-26` vs `invoice-history.page.ts:293-311`). Un statut backend réel `PAID` tombe dans le « default → À payer » **(mauvaise catégorisation possible des encaissements)**.
- **U2. Code mort UX** : `invoice-history.page.ts` : `showDeleteModal/promptDeleteInvoice/confirmDelete/canPay/isAdmin` absents du template (l.147-157, 191-204, 260-291, 331-336) — actions « fantômes » ; `invoices.routes.ts:2` import mort.
- **U3. Navigation brouillon erronée** : « Reprendre » (`/app/invoices/drafts`) → route `sale/:id` = **détail lecture seule**, alors que l'éditeur de brouillon vit sur `sale?invoiceId=` (`sales-invoice.page.ts:412-416`).
- **U4. Vocabulaire « warehouse » vs « location » vs « localisation » vs « site »** : triple synonymie pour la même entité (`StockLocationJpa`) — pages Causal « warehouses » alimentées depuis StockLocation (cf. §6), `fr.json:2389`, pages legacy orphelines `causal-warehouse-*`.
- **U5. Pas de page 404** : `**` → `/welcome` ; routes mortes redirigées silencieusement.
- **U6. Tuile « Sauvegarde » (backup) affichée à l'AGENT sur le dashboard** (`dashboard.page.ts:312-317`) mais route/back ADMIN → clic → redirect silencieux vers `/app/dashboard` (cf. S2). Idem global : échec guard → redirection vers le dashboard, **jamais un 403/404 explicite**.

### 5.2 Problèmes de sécurité métier (backend + frontend → à corriger dans les lots, sans rouvrir S11.4)
- **S1. Factures : aucune garde de rôle frontend** (`invoices.routes.ts` entier, import mort) — URL directe donne l'ensemble du module à tout utilisateur authentifié. Côté backend, les lectures GET `/api/factures/**` (liste l.318, `{id}` l.231, document, paiements) sont **non scopées et accessibles anonymement** (le `permitAll` global de SecurityConfig.java:82 ne défend que par matcher).
- **S2. Actions visibles mais non autorisées côté backend** : tuile backup AGENT (cf. U6) ; détail `inventory-session-detail` (route sans garde, actions Ouvrir/Valider sans garde rôle) alors que le backend n'autorise que ADMIN.
- **S3. Annuler visible sur facture PAYEE / PARTIELLEMENT_PAYEE** (`sales-invoice-detail.page.ts:267-269` — `canCancel` ne voit pas le statut de paiement). **Vérifié backend** : `assertAnnulationAllowed` ne bloque que `ANNULEE` (`InvoiceCommandService.java:317-325`) — l'annulation d'une facture encaissée est donc **autorisée** (avec restitution stock). Cohérent FE/BE mais **risque métier** : annulation d'un encaissé sans avertissement dédié → à traiter comme feedback/confirmation métier, pas comme trou technique.
- **S4. Retour proposé sur toute facture** : boutons « Retourner » toujours visibles (`sales-invoice-detail.page.ts:34,180`) ; le picker de `invoice-return.page.ts` (filteredInvoices l.435-445, loadRecentInvoices l.383-393) propose aussi les factures `EN_ATTENTE`/`ANNULEE` ; `submitReturn` (l.470-517) sans garde de statut. **Vérifié backend** : `assertRetourAllowed` rejette `ANNULEE` et `EN_ATTENTE` (`InvoiceReturnService.java:333,337`) → **le front propose des factures que le backend refusera systématiquement** (P1 — incohérence front/back confirmée).
- **S5. Suppression sans garde** : `invoice-drafts.page` suppression d'un brouillon sans garde rôle (un AGENT peut supprimer via URL) ; backend `DELETE /api/factures/{id}` = tout rôle authentifié (FactureController:352).
- **S6. Désactivation du stock-override** : `sales-invoice.page.ts:76` — `canOverrideStock` exclusif ADMIN (front only) ; le backend permettrait AGENT selon règles — l'AGENT reste bloqué. (À trancher : règle métier = ADMIN seulement.)
- **S7. Settings/printer sans garde de rôle** — **vérifié** : la page est 100 % locale (`localStorage` `PRINTER_KEY`, `printer-settings.page.ts:180-187`), aucun endpoint backend → pas de risque de sécurité, simple cohérence (P3).
- **S8. `pack.guard` échec → dashboard** : refus de rôle silencieux — jamais de message « non autorisé » (à associer à U6).

### 5.3 Problèmes de navigation / contexte
- **N1.** Contexte `location` : **au moins 4 sources de vérité backend** pour le même concept (cf. §6) ; deux définitions du « défaut localisation » (S1 global `DefaultLocationResolver` vs S2 per-produit `stock.localisation`) — lignes identiques peuvent obtenir des `locationCode` différents.
- **N2.** Pas de fallback `default` pour l'AGENT : `stock-query.service.ts:30-34` prévoit admin→agent pour `active`/`tree` mais pas pour `getDefaultLocation()` (endpoint `/admin/…/default` = ADMIN ; pas d'équivalent `/agent`)** → pour un AGENT, `DefaultLocationService.location` peut être null (403 capturé en `of(null)`).
- **N3.** Nom de la filiale : 3 canaux (DB `/setup/company`|`/admin/company`, licence `companyName`, `localStorage['smp.welcome.company']`) — aucune convergence ; CompanyService (front) n'expose pas le nom (formateur de montants seulement).
- **N4.** Paramètres pays/currency/vatRate : copie locale (`LocalConfigService` localStorage) **jamais re-synchronisée** depuis le backend (`CompanySettingsJpa`) — une modification d'environnement côté backend ne remonte jamais → affichage monétaire divergent (CompanyService lit localStorage).
- **N5.** Caissier : `CASSIER` défini mais jamais utilisé (guards, nav, app) ; `moduleGuard` mort (`pack.access` stubs `true`).

### 5.4 Incohérences frontend/backend (documentées, à arbitrer à part)
- **I1.** Front plus restrictif : produits (AGENT ne voit pas Créer/Éditer alors que backend POST/PUT `/api/produits` autorise AGENT) ; etc. — à trancher : on ouvre le front ou on ferme le back.
- **I2.** Transferts frontend : route/menu AGENT (`/app/stock/transfers`) alors que back `POST /api/admin/transfers` (et `POST /api/stock/transfer`) ADMIN — l'AGENT peut cliquer → 403. (Conf. `transfer.page` route `[ADMIN, AGENT]`.)
- **I3.** Inventory session detail sans garde : route ouverte à AGENT mais actions majeures ADMIN-only back.
- **I4.** Backend GET `factures` anonyme non scopée vs interface client — à corriger côté backend (hors périmètre ?) ou au moins couverture par gardes/erreurs front AMÉLIORÉE.

## 5.5 Priorisation P0–P3 (nature S/U/N/I et priorité P0–P3)

| ID | Nature | Priorité | Constat | Page(s) | Base factuelle |
|----|--------|----------|---------|---------|----------------|
| S4 | S | **P0** | ✅ **Corrigé (L1, commit `f792498`)** — retour proposé sur `EN_ATTENTE`/`ANNULEE` : boutons masqués + picker filtré + page returns gardée (erreur i18n) ; backend refuse toujours → plus d'erreur après clic | detail facture, returns | `InvoiceReturnService.java:333,337` ; `sales-invoice-detail.page.ts:34,180` ; `invoice-return.page.ts:383-445,470-517` ; util + 7 tests `return-eligibility.util.spec.ts` |
| S1 | S | **P1** | ✅ **Corrigé (L2)** — `/app/invoices/**` désormais gardé `roleGuard(['ADMIN','AGENT'])` (app.routes.ts) ; lectures GET factures anonymes non scopées côté backend = dette sécurité hors périmètre (chantier backend) | invoices (tout) | `invoices.routes.ts` (import mort supprimé) ; `FactureController` GET l.231/318 ; `SecurityConfig.java:82` |
| S5 | S | **P1** | ✅ **Corrigé (L2)** — suppression brouillon gardée par statut (bouton caché si ≠ EN_ATTENTE + `promptDelete` refuse) ; modale avec identité n° + date (C13) ; garde de rôle BOTH par `/app/invoices/**` | drafts | `invoice-drafts.page.ts:150-165` ; `FactureController:352` |
| S2 | S | **P1** | ✅ **Corrigé (L3)** — actions visibles mais refusées backend : tuile backup AGENT retirée ; inventory-session-detail open/submit/cancel/approve masquées pour ≠ ADMIN (count reste AGENT) | dashboard, inventory | `dashboard.page.ts:312-317` ; `inventory-session-detail.page.ts:69-95` ; `stock.routes.ts:94-97` |
| S8 | S/U | **P1** | ✅ **Corrigé (L3)** — échec de garde/403 → redirect explicite `/app/forbidden` (page « Accès non autorisé » i18n) ; plus de redirect muet dashboard | global | `pack.guard.ts:27` ; `shared/pages/forbidden.page.ts` |
| I2 | I | **P1** | ✅ **Corrigé (L3, décision I2)** — AGENT : menu transfert retiré, route `/stock/transfers` ADMIN-only, boutons produits cachés ; suppression du « clic → 403 » | transfer | `navigation.config.ts` (AGENT_NAV) ; `stock.routes.ts:50-55` ; `products-shell.page.ts:212` |
| I3 | I | **P1** | ✅ **Corrigé (L3, décision I3)** — actions `open/submit/cancel/approve` masquées pour ≠ ADMIN ; `count` reste AGENT (autorisé backend) | inventory | `inventory-session-detail.page.ts:69-95` ; `stock.routes.ts:94-97` |
| N2 | N | **P1** | ✅ **Corrigé (L4)** — pas de fallback `/agent/.../default` (backend) : le shell affiche désormais l'état `unavailable` explicite quand le défaut est irrésolu (403 AGENT / backend down) — jamais de valeur partielle ; endpoint agent = chantier backend dédié | factures/billing | `stock-query.service.ts:24-28` ; `default-location.service.ts` ; `desktop-shell.component.ts` (locationContext) |
| D1 | N | **P1** | ✅ **Corrigé (L4, front)** — divergence boot `DefaultLocationService.code` ≠ liste active → état `unavailable` affiché (jamais deux valeurs contradictoires) ; résolution produit/global = point D1 restant documenté (C12) | vente, POS | `invoice-inventory-line.service.ts:88-90` vs `DefaultLocationService` ; `desktop-shell.component.ts` |
| S6 | S | **P2** | Stock-override caisse front-only ADMIN (@trancher) | sale | `sales-invoice.page.ts:76,607-613` |
| U1 | U | **P2** | Trois vocabulaires de statut ; `PAID` affiché « À payer » | history, detail | `payment-status.util.ts:4-26` vs `invoice-history.page.ts:293-311` |
| U3 | U/N | **P2** | « Reprendre » brouillon → détail lecture seule au lieu de l'éditeur | drafts | `invoice-drafts.page.ts:108,129` ; `sales-invoice.page.ts:412-416` |
| S3 | S | **P2** | Annuler visible sur payée — autorisé backend (`assertAnnulationAllowed` : ANNULEE only) mais sans avertissement métier | detail | `InvoiceCommandService.java:317-325` |
| N3/N4 | N | **P2** | Nom filiale 3 canaux ; currency/country/vatRate localStorage jamais re-synchronisé | settings, welcome, licence | §6 D5/D6 |
| U2 | U | **P3** | Code mort historique (suppr/payer) absent du template | history | `invoice-history.page.ts:147-157,191-204,260-291,331-336` |
| U4 | U | **P3** | Vocabulaire warehouse/location/localisation/site pour la même entité | causal, stock | §6 D3 |
| U5 | U | **P3** | Pas de page 404 dédiée (`**`→welcome) | global | `app.routes.ts` |
| U6 | U | **P3** | Tuile « Sauvegarde » AGENT sur dashboard (action morte, cf. S2) — à retirer | dashboard | `dashboard.page.ts:317` |
| N5 | N | **P3** | `CAISSIER` jamais branché ; `moduleGuard` mort (stubs `true`) | global | `pack.guard.ts:7-16` |
| S7 | S | **P3** | Printer settings sans garde — 100 % localStorage, aucun endpoint | settings/printer | `printer-settings.page.ts:180-187` |
| U7 | U | **P3** | Badges/hiérarchie incohérents entre pages (détail vs listing) | global | §7 |

Répartition : **P0 : 1 — P1 : 8 — P2 : 5 — P3 : 7**.

## 6. Contexte localisation — sources de vérité (détail)

| # | Source | Endpoint / Storage | Consommateurs |
|---|---|---|---|
| S1 | `DefaultLocationResolver` (global canonique) | `GET /api/admin/stock/locations/default` (cache 15 min, matérialise MAGASIN) | DefaultLocationService → `defaultLocationCode` billing factures |
| S2 | `produit.getDefaultLocation` | `GET /api/produits/{id}/invoice-context` → `defaultLocation = stock.localisation` | InvoiceInventoryLineService (sale line / POS) |
| S3 | liste Active réelle | `GET /api/admin|agent/stock/locations/active` / `tree` | LocationStore (~15 pages) |
| S4 | dérivation quantitative | `GET /api/stock/balances/per-location` (mergée S3) | StockBalanceAdapter → Causal / Dashboard |
| S5 | Contexte société | `setup/company`, `admin/company`, `license`, localStorage (`smp.welcome.company`) | Settings, licence, welcome |
| S6 | Session caisse | `GET /api/agent/daily-sessions/current` | UserContextService (cash/journalier) |

**Divergences clés** :
- **D1** : deux définitions du « default location » (globale S1 vs par produit S2) — risque de location de ligne incohérente.
- **D2** : pas de `/default` pour l'agent (fallback 403 → null).
- **D3** : 4 vocables pour la même entité : `location` / `warehouse` / `localisation` / `site` (POS orphelin).
- **D4** : « BusinessContext » employé pour 2 choses différentes (`UserContextService` = session réellement métier ; `BusinessContextFilter` = filtres UI). Plus `BusinessContextOption` utilisé dans `stock-location-detail.page.ts:494` pour les sources.
- **D5** : currency/country/vatRate backend (CompanySettingsJpa) vs localStorage — divergence invisible.
- **D6** : nom de filière 3 canaux sans convergents.
- **D7** : listes de quantité divergentes (LocationStore vs StockBalanceAdapter).
- **D8** : LocalConfigService = double rôle (installation + format monétaire).

## 7. Synthèse utilisateur (résumé)

| Vue | Constat | Type | Page(s) |
|---|---|---|---|
| Encaissements réels | Statuts affichés divergents ; PAID → « À payer » | Mauvais UX | historique |
| Retour sur brouillon/annulée | Bouton et picker sans garde de statut | Sécurité métier | detail + returns |
| Annulation payée visible | `canCancel` sans test paiement | Sécurité métier | detail |
| Tuile backup pour AGENT | Action visible, route ADMIN | Incohérence | dashboard |
| Reprendre brouillon | Mène au détail lecture seule | Navigation | drafts |
| Inventaire AGENT non gardé | actions ADMIN-only à l'écran | Sécurité | inventory-session-detail |
| Settings printer | sans garde de rôle | Sécurité | settings |
| Location défaut AGENT | possible null (403) | Navigation/contexte | billing lines |
| Nom filiale | 3 sources | Contexte | welcome/licence/settings |

## 8. Plan d'évolution proposé (à valider — aucune implémentation dans cette #[RECON]

### Lot 1 — Cohérence & sûreté des actions factures (critique)
1. `canCancel` : interdire affichage si PAYEE/PARTIELLEMENT_PAYEE (ou désactiver « Annuler » avec message métier si l'usage veut un workflow anti-corruption).
2. Retour : masquer/désactiver si facture `EN_ATTENTE`/`ANNULEE` et filtrer le picker ; aligner avec la garde backend (S11.4-J déjà active).
3. Garde de rôle sur `/app/invoices/**` (roleGuard BOTH) et `/app/pos-management` — en cohérence avec le package auth session.
4. Notation explicite des échecs de permission (toast global « Action non autorisée » lors d'un 403 API + garde de redirection par URL explicite, pas de redirect silencieux unique).

### Lot 2 — Vue métier des factures (états)
5. Harmoniser un seul vocabulaire de statut sur les 3 sources (utiliser `invoice_status` i18n / enum, retirer le custom `EN_ATTENTE_APPROBATION` ou le mettre en accord avec le backend).
6. Supprimer/neutraliser le code mort (suppression/payer dans history) ou le recâbler dans le template.
7. Brouillon : « Reprendre » → route éditeur `sale?invoiceId=` (ou corriger la route `sale/:id` pour ouvrir l'éditeur si l'état est EN_ATTENTE).

### Lot 3 — Sécurité métier restante
8. Garde rôle sur `settings/printer` et `inventory-session/:id` (ou masquer actions admin pour AGENT).
9. Dashboard AGENT : retirer la tuile« Sauvegarde » (route ADMIN) ; ou la vérifier (backup AGENT si métier veut le permettre) avec accord.
10. Transversal : passer la permission `AGENT` pour transfer / entry / inventory selon décision (cohérence frontend↔backend, cf. I1-I3).

### Lot 4 — Contexte unifié
11. Endpoint central de contexte REST (`/api/context` : company + user + locations actives + default + session caisse) en remplacement éclair des S1-S6 (nouveau contrat, dans un lot dédié).
12. `/admin/.../default` → dispo aussi `/agent/.../default` (ou fallback front vers l'admin — selon décision).
13. Nom de filiale unique depuis `/admin/company` pour l'affichage (welcome/licence/settings), `localStorage` du `smp.welcome.company` retiré de la chaîne.
14. Synchronisation pays/currency/vatRate : un seul endpoint `PUT` society + broadcast `localConfig` (ou lire depuis `/admin/company` au chargement ; si backend hors ligne → garde de santé, pas de double écriture locale).

### Lot 5 — Nettoyage
15. Retirer pages orphelines Causal warehouse pages, enums `CASSIER` (ou l'implémenter), `moduleGuard` mort/`PackAccessService` stubs.
16. Créer une page 404 explicite (au lieu de `**`→/welcome).

### Lot 6 — Audit de fermeture
- Route/permissions audit, testable via URL directe + matrice (reproduire S3/S4/S5) ; re-vérification (tableau 7) après lots.

## 9. Contrainte de chantier
- **Aucun changement backend financier** (S11.4/S11.4-J invariants : snapshot, garde retour, calculs).
- La correction du backend (flush des `permitAll`/routes ouvertes) sera **un chantier distinct prioritaire** (sécurité au sens strict), les lots ici ne couvrent que le frontend + contrat de domaine ; ensemble ils seront disposés une fois le contrat UX/UI approuvé.
- Chaque lot est testable de façon isolée (matrice + page).

---

## 10. Prochaines étapes (hors RECON)
1. Validation du **contrat UX/UI** (état affiché, actions par rôle/statut, mot interchange).
2. Décision sur les arbitrages I1-I4 (qui a droit à quoi, à côté du backend).
3. Définition du lot-pilote (recommandé : Lot 1 factures + Lot 2 statuts) — à confirmer.

## 11. Suivi d'implémentation (post-contrat — v1.0 🔒)

| Lot | Contenu | Constats | Statut | Preuve |
|---|---|---|---|---|
| L1 (P0) | Retours : bouton/picker filtrés ; page returns gardée statut | S4 | ✅ **FAIT — commit `f792498`** | 7 tests `return-eligibility.util.spec.ts` ; suite frontend 190/190 |
| L2 (P1) | Gardes `/app/invoices/**` + `/app/pos-management` (roleGuard BOTH) ; suppression brouillon gardée | S1, S5 | ✅ **FAIT** | 5 tests `pack.guard.spec.ts` ; suite frontend 195/195 ; import mort supprimé (`invoices.routes.ts`) ; modale suppression avec date (C13) |
| L3 (P1) | Feedback 403/401/409 + redirects explicites ; tuile backup AGENT ; inventory actions masquées AGENT ; transferts retirés du menu AGENT (I2) | S2, S8, U6, I3, I2 | ✅ **FAIT** | page `/app/forbidden` + guard `UrlTree` explicite (C10) ; tuile backup retirée de la branche AGENT ; inventory-session-detail actions `open/submit/cancel/approve` sous `isAdmin` (count reste AGENT) ; transferts : menu AGENT retiré + route `/stock/transfers` ADMIN-only + bouton produit masqué ; suite frontend 195/195 |
| L3 (P1) | Feedback 403/401/409 + redirects explicites ; tuile backup AGENT ; inventory actions masquées AGENT ; transfert retiré menu AGENT (I2) | S2, S8, U6, I3 | 📋 à venir | — |
| L4 (P1) | Contexte location unifié ; `unavailable` ; fallback AGENT `/default` | N2, D1 | ✅ **FAIT** | shell : pill contexte unique (code · libellé) alimenté par `LocationStore` + `DefaultLocationService` ; défaut absent (403 AGENT) ou hors liste active → `unavailable` i18n ; 3 tests C11 (desktop-shell.component.spec.ts) ; suite 198/198 |
| L5 (P2) | Vocabulaire statuts unique + badges ; « Reprendre » → éditeur ; avertissement annulation payée | U1, U3, S3 | 📋 à venir | — |
| L6 (P3) | Nettoyage code mort / pages orphelines / 404 / CAISSIER / printer / vocabulaire location | U2, U4, U5, N5, S7, U7 | 📋 à venir | — |
| L7 | Audit de fermeture : matrice §2 rejouée route par route | — | 📋 à venir | — |

*(Le backend GET factures anonyme non scopée — S1 volet-back — reste une dette sécurité hors périmètre, à traiter en chantier backend dédié ; rappel §9.)*