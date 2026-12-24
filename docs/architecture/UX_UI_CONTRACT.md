# Contrat UX/UI v1.0 — Ergonomie & Sécurité Métier des Pages

- **Statut** : **v1.0 VERROUILLÉ 🔒** (validation domaine ; S6 fixé).
- **Basé sur** : `UX_UI_ERGONOMICS_SECURITY_RECON.md` (validée — 21 constats P0-P3) et `UX_UI_RIGHTS_MATRIX.md` (validée — 30+ pages × ADMIN/AGENT).
- **Périmètre** : frontend `MyStocky` uniquement, sauf décisions explicites (I1-I3, S6). Backend = source de vérité. **S11.4/S11.4-J hors périmètre (verrouillés)**.
- **Principe directeur** : le frontend est une *projection UX des règles métier backend* ; il n'autorise jamais, il ne fait que refléter, expliquer et (le cas échéant) verrouiller ce que le backend permet.
- **Ordre d'exécution** : `L1 → tests → RECON post-L1 → L2…L7`. **L1 ne corrige que S4/P0** — aucun P1/P2 embarqué.

---

## 1. États métier → actions (matrice statut × action — bloc factures)

Sources de vérité : `FactureStatus` (EN_ATTENTE, VALIDEE, PAYEE, PARTIELLEMENT_PAYEE, ANNULEE) + `assert*` backend.

| Statut | Éditer | Valider | Payer | Annuler | Retourner | Supprimer (brouillon) |
|---|---|---|---|---|---|---|
| EN_ATTENTE | ✔ | ✔ | ✖ (backend) | ✔ (annulable) | ✖ (back refuse) | ✔ (page brouillons) |
| VALIDEE | ✖ | ✖ | ✔ | ✔ | ✔ | ✖ |
| PARTIELLEMENT_PAYEE | ✖ | ✖ | ✔ (reste dû) | ✔ (avertissement) | ✔ | ✖ |
| PAYEE | ✖ | ✖ | ✖ | ✔ (avertissement) | ✔ | ✖ |
| ANNULEE | ✖ | ✖ | ✖ | ✖ | ✖ | ✖ |

**Règle C1 (règle P0 — priorité absolue)** : *Une action que le backend refuse systématiquement dans l'état courant ne doit pas être présentée comme disponible.* Concrètement pour les retours : bouton et picker filtrés sur `{VALIDEE, PAYEE, PARTIELLEMENT_PAYEE}` (refus backend vérifiés : `InvoiceReturnService.assertRetourAllowed` rejette EN_ATTENTE et ANNULEE).

**Règle C2 (actions conditionnelles)** : une action conditionnée par l'état (ou le rôle) est soit (a) absente, soit (b) désactivée **avec message explicatif** (« Motif : facture déjà payée »). Le choix (a)/(b) est fixé par la matrice §2.

**Règle C3 (annulation)** : afficher « Annuler » sur tout statut ≠ ANNULEE (cohérent avec `assertAnnulationAllowed`), mais : si la facture a des paiements (PAYEE ou PARTIELLEMENT_PAYEE ou paiements existants), exiger une **double confirmation avec conséquence explicite** : « Cette facture est partiellement/totalement encaissée. L'annulation restitue le stock et supprime l'historique de paiement. » (voir §6).

## 2. ADMIN × AGENT → permissions par page/action (référence)

Matrice exhaustive = `UX_UI_RIGHTS_MATRIX.md` (doc validé, non reproduit ici). Résumé contractuel :

| Domaine | ADMIN | AGENT | Remarque |
|---|---|---|---|
| Vendre / Payer / Détail facture | ✔ | ✔ | sauf décision S6 (override stock) |
| Retours factures | ✔ | ✔ | états filtrés (C1) |
| Brouillons (supprimer) | ✔ | ✔ | rôle identique FE ; backend tolère tout rôle — décision §9 |
| Produits (créer/éditer/pricing) | ✔ | ✖ (caché) | **I1 tranchée** (§9) — BE autorise AGENT |
| Stock entry | ✔ | ✖ (tranche) | **I1 tranchée** (§9) — BE autorise AGENT |
| Stock exit / transfer AGENT | ✔ | ✔ exit / ⚠ transfer | **I2 tranchée** (§9) |
| Inventory (count) | ✔ | ✔ (count) ; actions admin cachées à l'AGENT | **I3 tranchée** (§9) |
| Locations (config) | ✔ | ✖ | |
| Settings (company/stamp/scanner/system) | ✔ | ✖ | printer = local (aucun risque) |
| Users / Admin / Backup / Reports | ✔ | ✖ | dashboard AGENT : retirer tuile « Sauvegarde » |
| Caisse quotidienne | ✔ (consultation propre) | ✔ (ouverture/clôture) | sans garde de rôle : garde `roleGuard` BOTH sur `/app/pos-management` |

**Règle C4 (règle d'or des rôles)** : toute action non offerte au rôle courant est **absente de l'UI** (jamais « cliquable puis 403 »), sauf cas de dégradation explicite prévu au contrat (C2-b).

## 3. Règle P0 formalisée (aucune action FE contredite par le backend)

**Règle C5** : pour chaque action de l'UI, la condition d'affichage `FE(action)` doit être une *approximation conservatrice* de l'acceptation `BE(action, état, rôle)` :

```text
FE(action) visible  ⟹  BE(action) possible sur cet état (ou, au pire, sur un sous-ensemble de ces états)
```

**Règle C6** : la suppression du besoin de « test pour voir » : si `BE` refuse dans un cas, `FE` ne le propose **jamais** dans ce cas (4xx n'est jamais un parcours UX prévu, seulement un garde-fou de dernier recours).

**Règle C7** : à l'inverse, `FE` peut être **plus restrictif que** `BE` (cacher un produit/action) — mais alors la décision doit être tracée dans le contrat (cas I1-I3), jamais implicite.

## 4. Navigation et visibilité des pages

- **Règle C8** : `AGENT_NAV` et `ADMIN_NAV` (filtres `roles` existants) sont **la seule source** des pages proposées. Toute page absente de la nav d'un rôle reste accessible par URL → décision de domaine :
  - Pages internes (détails, formulaires) : gardées par `roleGuard` comme aujourd'hui, **mais** retour d'échec explicite (C12).
  - Pages hors nav : soit retirées du routeur (route morte supprimée, ex. `causal-warehouse-*`), soit ajoutées à la nav, soit gardées + documentées.
- **Règle C9** : une page de « réglage/diagnostic » non accessible dans la nav d'un rôle ne doit **jamais être atteinte par un lien** visible à ce rôle (corrige U6 — tuile « Sauvegarde » retirée du tableau AGENT).
- **Règle C10** : les redirections silencieuses d'échec de garde sont remplacées par une **redirection explicite + message** (voir §7 `forbidden`). La redirection muette vers `/app/dashboard` (comportement actuel de `roleGuard`) est interdite pour les écrans critiques.

## 5. Location / contexte → source unique affichée

- **Règle C11** : un **seul contexte location affiché** dans la zone persistante du shell (topbar/sidebar) : code + libellé + type (ex. `MAGASIN · Magasin principal`).
- Alimentation : à terme un endpoint de contexte central (chantier 4) ; **en attendant**, la règle contractuelle est : la valeur affichée provient **exclusivement** de `LocationStore` (liste active) + `DefaultLocationService` (défaut) — les deux doivent produire la même valeur au chargement, sinon **le shell affiche un état `unavailable` explicite** (jamais deux valeurs contradictoires selon la page).
- **Règle C12** : le défaut location d'une ligne de facture est calculé **une seule fois** au moment de la création (brouillon) — résolution depuis le produit (`invoice-context`) ET depuis le défaut global doivent concorder ; en cas de divergence, c'est la valeur du contexte global qui prévaut et le point D1 est documenté en P1 au backlog (pas de résolution silencieuse par page).

## 6. Actions dangereuses → confirmation + conséquence explicite

Liste fermée (fixée au contrat) :

| Action | Confirmation | Conséquence affichée obligatoirement |
|---|---|---|
| Annuler facture (avec paiements) | Double confirmation | Restitution stock ; historique de paiement supprimé |
| Annuler facture (sans paiements) | Simple | Restitution stock |
| Supprimer brouillon | Simple + identité de la facture (n°/date) | Suppression définitive |
| Annuler retour | Simple | Restitution du stock retourné ; le montant retourné n'est plus déduit du reste à payer |
| Fermer session caisse | Modale avec `declaredCash` (existant) | Écart éventuel affiché |
| Exécuter transfert / valider inventaire | Simple (existante) | Impact stock (ex. « 12 unités quittent MAGASIN ») |

**Règle C13** : chaque modale de confirmation affiche : objet précis (n°, date, montant), action, et **au moins une conséquence** (en français naturel, i18n). Interdit : confirmation générique « Voulez-vous continuer ? ».

## 7. États d'écran normalisés

Le contrat impose 6 états visuels uniformes sur toutes les pages de données :

| État | Affichage requis | Détail |
|---|---|---|
| `loading` | Skeleton (pattern `invoice-page-skeleton` existant) | pas de spinner seul sur écran plein |
| `empty` | Message i18n + action primaire si pertinente | ex. « Aucune facture » + [Nouvelle vente] |
| `error` | Bannière avec message métier compréhensible (pas de code brut) | libellés i18n |
| `forbidden` | Page/bloc explicite « Action non autorisée » (403 gardé) | pas de redirect muet |
| `unavailable` | Action désactivée + motif (« Motif : … ») | cas C2-b |
| `success` | Feedback positif contextuel (toast/check) | après mutation réussie |

**Règle C14** : tout 401 → session expirée (re-login) ; tout 403 → `forbidden` (avec rôle attendu affiché) ; tout 409 → message métier issu du domaine (les `ConflictException` backend existantes sont déjà libellées).

**Règle C15** : les erreurs réseau/back indisponible → `unavailable` global avec réessai (déjà partiellement couvert par `offlineQueueInterceptor`).

## 8. Terminologie et hiérarchie visuelle communes

- **Règle C16 (vocabulaire unique)** : un seul vocabulaire de statut dans l'UI : enum `invoice_status` i18n (FR/AR/EN) — `EN_ATTENTE / VALIDEE / PARTIELLEMENT_PAYEE / PAYEE / ANNULEE`. Le mapping historique `PAYE/PARTIELLEMENT_PAYE/EN_ATTENTE_APPROBATION` (history) et le vocabulaire PaymentStatus anglais (`UNPAID/PAID…`) sont **unifiés** (couche de traduction unique, badge unique). Correction de U1 (P2).
- **Règle C17 (couleurs)** : teintes de statut fixes (ex. : EN_ATTENTE = neutre/gris, VALIDEE = bleu, PAYEE = vert, PARTIELLEMENT_PAYEE = orange, ANNULEE = rouge) — mêmes classes CSS partout (`payment-status.util` unique).
- **Règle C18 (hiérarchie)** : toute page de détail = (1) en-tête avec identité + statut (badge en tête, pas enfoui), (2) actions primaires dans une barre d'action persistante, (3) contenu organisé en sections titrées. Pas d'actions dans des zones non évidentes (footer bas de page inaccessible).
- **Règle C19 (vocabulaire location)** : `location`/`emplacement` unique (retirer `warehouse`/`localisation`/`site` des libellés UI — U4).

## 9. Décisions I1/I2/I3/S6 (tranchées et verrouillées)

| Décision | Constat | Décision verrouillée |
|---|---|---|
| **I1 — AGENT Produits/Entry** | FE plus restrictif que BE | **FE strict conservé** (AGENT ne crée ni n'édite les produits, pas d'entrées stock) ; droits réels des agents décidés par rôle FE et **documentés** — le backend reste plus permissif. |
| **I2 — Transferts AGENT** | Page/menu BOTH, back ADMIN | **Retirer du menu AGENT** (et garde AGENT sur les routes transfert admin) ; un transfert agent futur = chantier backend dédié. |
| **I3 — Inventory detail** | Page BOTH, actions admin sans garde | **Masquer les actions `open/submit/cancel` pour ≠ ADMIN** (page consultable AGENT) — symétrique au backend. |
| **S6 — Stock override caisse** | Front-only ADMIN | **ADMIN seul.** Action masquée pour AGENT ; garde frontend + permission backend (si absente, à documenter comme dette) ; **confirmation explicite** dans l'UI si l'opération modifie directement une valeur de stock. Règle de principe : **AGENT = opérations métier normales ; ADMIN = opérations de correction/override.** |

## 10. Critères d'acceptation testables (pré-implémentation)

Chaque règle C1-C19 donne lieu à des critères automatisables (tests frontend `*page.spec.ts` existants) :

- **C1** : pour chaque statut × action factures, l'élément d'action est absent ou désactivé avec motif ⟺ backend accepte. (test unitaire par état)
- **C4/C5** : pour chaque action visible à un rôle, il existe un test de route (URL directe) prouvant `roleGuard` et/ou l'absence d'appel API refusé (mock 403 jamais attendu en parcours normal).
- **C11/C12** : le shell affiche une seule valeur de location ; test de cohérence `LocationStore.defaultCode === DefaultLocationService.code` au boot (sinon `unavailable`).
- **C16** : un badge par statut, libellé i18n identique sur les 3 locales ; aucun `paymentStatusLabel` divergent.
- **C13** : chaque action dangereuse a un test de modale (contenu texte incluant la conséquence).
- **C14** : tests de comportement 401/403/409 (toast/message) sur page critique.

## 11. Découpage en lots (ordre = priorité RECON)

| Lot | Contenu | Constats | Tests |
|---|---|---|---|
| **L1 (P0)** | Retours : bouton/picker filtrés aux états autorisés ; page returns guard statut | S4 | unitaires statut × action ; test picker |
| **L2 (P1)** | Gardes `/app/invoices/**` (roleGuard BOTH) + `/app/pos-management` ; suppression brouillon gardée | S1, S5 | tests routes directes |
| **L3 (P1)** | Feedback 403/401/409 global + redirects explicites ; retrait tuile backup AGENT ; inventory actions masquées AGENT ; retrait transfert menu AGENT (décision I2) | S2, S8, U6, I3, I2 | tests `forbidden` et absence d'action |
| **L4 (P1)** | Contexte location unifié affiché ; divergence boot → `unavailable` ; fallback agent `/default` (ou décision) | N2, D1 | test cohérence location |
| **L5 (P2)** | Vocabulaire statuts unique + badges + hiérarchie détail ; « Reprendre » brouillon → éditeur ; avertissement annulation payée | U1, U3, S3 | tests badges i18n, test navigation brouillon |
| **L6 (P3)** | Nettoyage : code mort history, pages orphelines, 404, `CAISSIER`/`moduleGuard`, printer note, vocabulaire location UI | U2, U4, U5, N5, S7, U7 | tests de régression nav |
| **L7** | Audit de fermeture : matrice §2 rejouée à 100 % (test E2E route par route) | — | E2E |

Chaque lot est indépendant et testable ; l'ordre L1→L7 est obligatoire (P0 d'abord).

## 12. Tests obligatoires par lot

1. **Tests unitaires** : condition d'affichage de chaque action (état × rôle) sur les pages du lot.
2. **Tests de routes** : accès URL directe pour chaque rôle (accept/redirect/forbidden explicite).
3. **Tests de composants** : badge, modale de confirmation (contenu), états loading/empty/error/forbidden/unavailable sur la page concernée.
4. **Tests d'intégration front-back** (où applicable) : appel mocké → réponses 200/403/409 cohérentes avec l'UI affichée.
5. **Aucune régression S11.4/S11.4-J** : suite backend (957 tests) rejouée avant/après chaque lot backend-touchant (aucun lot ne doit toucher le backend financier sans validation).

---

## Verdict requis

Ce contrat v1.0 est **proposé** : après ta validation, il devient verrouillable et l'implémentation commence par le **Lot L1 (S4/P0)**. Toute divergence signalée par les tests sera traitée comme anomalie de contrat (amendement documenté), pas comme contournement d'implémentation.