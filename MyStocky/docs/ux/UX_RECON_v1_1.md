# UX/UI v1.1 — RECON Composite Keys & Forms

**Date :** 10 août 2026
**Projet :** SMP Lite (MyStocky)
**Statut :** RECON lecture seule — aucune modification de code
**Borne :** `2e76f6e` (freeze UX/UI v1.0, CLOSED)

---

## 1. Périmètre et méthode

Chantier indépendant **UX/UI v1.1 — Composite Keys & Forms**, ouvert après le freeze v1.0 (non rouvert). Périmètre : clés composées/hiérarchies, formulaires métier, erreurs par champ, états, actions, contexte actif, responsive/densité, adaptation ADMIN/AGENT.

- ~80 pages inventoriées ; **4 équipes d'exploration en parallèle** (hiérarchie/composite keys, produits, opérations stock, settings/setup/users + transverse).
- **Vérification croisée manuelle** des constats majeurs (i18n fr/en, `String(err)`, échec muet receiving, cycle parent, texte libre emplacement, unité « metre », rôle arbre, sélecteur 2 niveaux, sur-réservation).
- Écrans couverts : organization-tree, stock-location-config, stock-location-detail, transfer/transfer-create, causal warehouse/location, product-create (wizard 4 étapes), product-detail/units/pricing/categories + configs, entry/exit, receiving-create/detail, reservation-create, return-create, inventory-session create/count/review, count hérité, setup-wizard, settings, stamp/scanner/printer, user-create/detail, welcome, login, license, product-movement.

## 2. Synthèse

| Sévérité | Nombre | Thèmes dominants |
|---------:|-------:|------------------|
| P0 | 1 | Échec muet (receiving) |
| P1 | 12 | i18n FR absente, cycles parent, codes bruts, rôle AGENT, TVA/prix, saisies incohérentes |
| P2 | 25 | Validation/erreurs, confirmations, feedback succès, sélecteurs, gardes |
| P3 | 15 | i18n en dur, code mort, cosmétique |

## 3. Constats détaillés

Légende thèmes : **CK** clés composées · **F** formulaires · **E** erreurs · **S** états · **A** actions · **C** contexte · **D** droits ADMIN/AGENT

### P0

| # | Thème | Constat | Référence |
|---|-------|---------|-----------|
| R-01 | E | Échec submit/approve/cancel **totalement muet** : `catchError(() => of(false))`, modale fermée sans aucune information | `receiving-detail.page.ts:286-288` |

### P1

| # | Thème | Constat | Référence |
|---|-------|---------|-----------|
| R-02 | E | Wizard création produit : ~19 clés absentes de `fr.json` (step_identity, step_pricing, step_units, step_stock, cancel/prev/next_btn, units_title/desc, unit_hint, stock_title/desc, stock_location_label/placeholder, stock_quantity_label, stock_unit_label, summary_title, err_name_required, err_category_required, err_sku_exists) → **clés brutes affichées en FR** (présentes en/en + ar) | `product-create.page.ts:53-269` ; `fr.json:2952-2998` vs `en.json:2409-2437` |
| R-03 | E | Clés i18n manquantes : `archive_conflict` absent de fr (présente en) ; `parent_location`, `select_parent`, `no_parent`, `children_count`, `display_order` absentes des 3 locales ; `child_kind` absent de fr → libellés bruts | `stock-location-config.page.ts:62-64,95,103-110,352` ; `organization-tree.page.ts:78` |
| R-04 | CK | **Cycle de parent créable** : `parentCandidates()` n'exclut que le code courant ; un descendant sélectionnable comme parent ; aucune validation client | `stock-location-config.page.ts:250-251` |
| R-05 | CK | **Codes bruts sans chemin visuel** : chips mouvements `{{ loc.code }}`, source/dest bruts (détail transfert), titre = code brut avant chargement (causal) ; modèle sans `path` ; aucun breadcrumb dans l'app | `stock-location-detail.page.ts:304` ; `transfer-detail.page.ts:52,56` ; `causal-location-detail.page.ts:155` ; `location.model.ts:14-23` |
| R-06 | D | Arbre : bouton « + » visible pour AGENT (`canAddChild` sans vérification de rôle) mais API création admin-only sans fallback agent → action impossible en silence | `organization-tree.page.ts:65,158-160` ; `stock-query.service.ts:36-38` |
| R-07 | F | Convention `tvaInclusePrixAchat` incohérente entre 3 formulaires : non envoyé à la création, forcé `true` en config prix, repris `?? false` en détail → même prix interprété différemment | `product-create.page.ts:558-577` ; `product-pricing-config.component.ts:235` ; `product-detail.page.ts:498` |
| R-08 | F | Marge estimée calculée sur valeurs brutes TTC sans défalcation TVA (vs éditeur prix en HT) → **marge fausse dès TVA > 0** ; libellés « Prix achat/vente » sans base TTC/HT affichée | `product-create.page.ts:473-480` ; `product-pricing-config.component.ts:189-202` ; `fr.json:2988-2989` |
| R-09 | E | Erreurs backend affichées via `String(err)` brut (texte HTTP complet) ; `parseError` extrait le message mais jamais lu par les pages | `entry.page.ts:562-563` ; `exit.page.ts:487-489` ; `transfer.page.ts:504-506` |
| R-10 | C | `locationCode` en **texte libre** avec placeholder/défaut `'DEFAULT'` (receiving, reservation, inventaire) : combinaison produit+emplacement inexistante non prévenue, aucun contrôle vs `activeLocations()` | `receiving-create.page.ts:44,105` ; `reservation-create.page.ts:54,114` ; `inventory-session-create.page.ts:41-48` |
| R-11 | F | **Sur-réservation possible** : disponibilité non rafraîchie au changement d'unité/emplacement, `isValid()` ignore `availability`, le store garde une valeur périmée en cas d'erreur | `reservation-create.page.ts:47-51,124-130,138-142` ; `inventory-reservation.store.ts:76-81` |
| R-12 | F | **Compté négatif soumissible** : saisie brute sans borne (inventory-count-input), `min="0"` inerte (pas de `<form>`), validation au submit absente | `inventory-count-input.component.ts:39-42` ; `count.page.ts:139-141,161-166` |
| R-13 | F | Unité **« metre »** proposée à la création mais absente de `STOCK_UNITS` et des maps de conversion → produit créé illisible/inéditable dans l'éditeur d'unités | `product-create.page.ts:369` ; `stock-unit.enum.ts:1-11` |

### P2

| # | Thème | Constat | Référence |
|---|-------|---------|-----------|
| R-14 | F | `confirmReceive()` ne contrôle pas `qty ≤ receiveRemaining` (seul `qty>0`) | `receiving-detail.page.ts:261-264` |
| R-15 | A | Archivage/désactivation d'emplacement **sans confirmation** (boutons directs, `ConfirmModalComponent` non importé, clé `archive_confirm` inutilisée) | `stock-location-config.page.ts:122-131` ; `fr.json:2279` |
| R-16 | CK | `canArchive()` ignore les enfants (ne vérifie que stock) : parent avec enfants archivable sans avertissement ; `childrenCount` affiché mais jamais utilisé | `stock-location-config.page.ts:96,374-380` |
| R-17 | E | Arbre : le paragraphe d'erreur affiche `locationStore.error()` (erreur de **chargement**) alors que l'échec de création est dans `actionError` → message trompeur | `organization-tree.page.ts:97-99,197` |
| R-18 | E | « Réessayer » re-soumet la mutation : `(retry)="createLocation()"` / `(retry)="saveLocation()"` → double POST/PATCH possible | `stock-location-config.page.ts:70,117` |
| R-19 | CK | Sélecteur d'emplacement limité à **2 niveaux** (template rend uniquement `node.children`) : un niveau 3 (créable via l'arbre) invisible dans les pickers transfert/entrée/sortie | `location-selector.component.ts:38` |
| R-20 | E | Transfert admin muet : si la destination devient égale à la source après changement, le bouton reste désactivé **sans aucun message** | `transfer-create.page.ts:45,79,129-135` |
| R-21 | E | Erreurs de combinaison non localisées : `no_parent`, `depth_exceeded`, `duplicate_error` mortes ; `app-smp-field [error]`/`[required]` **jamais utilisé dans features/stock** (0 occurrence) | `fr.json:2129-2133` ; `smp-field.component.ts:14,42` |
| R-22 | E | Échec création session inventaire : toast générique, `actionError` du store (message réel) jamais affiché | `inventory-session-create.page.ts:133-136` |
| R-23 | E | `return-create`/`transfer-create` : subscribe **sans handler d'erreur** alors que les stores rethrow | `return-create.page.ts:151-155` ; `transfer-create.page.ts:149-153` |
| R-24 | F | Unité en **texte libre** dans les formulaires admin (receiving/return/reservation) : unités incompatibles saisissables | `receiving-create.page.ts:65` ; `return-create.page.ts:69` ; `reservation-create.page.ts:48` |
| R-25 | E | Messages génériques jetant le détail backend : user-create (`create_error`), user-detail (update/suspend/reset), entry/exit (`submit_error` sans le message renvoyé) | `user-create.page.ts:216-218` ; `user-detail.page.ts:344,379,412` ; `entry.page.ts:551-554` |
| R-26 | E | Attributs `required`/`min`/`max` **inertes** : aucun écran stock n'utilise de balise `<form>` → validation native jamais déclenchée | `entry.page.ts:136` ; `exit.page.ts:148` ; `receiving-create.page.ts:65-67` |
| R-27 | C | Entrée : stock affiché **non filtré par l'emplacement sélectionné** (contrairement à la sortie) → incohérence produit/emplacement visible à l'écran | `entry.page.ts:338-346` vs `exit.page.ts:509-520` |
| R-28 | F | Wizard produit : étapes 2/3/4 **jamais validées** ; unité de stock affichée obligatoire (*) mais jamais contrôlée | `product-create.page.ts:191,423-442` |
| R-29 | F | Règles de conversion sans garde-fou : doublons, `fromUnit == toUnit`, cycles, `factor ≤ 0` filtré en silence ; `chainHints` tronquée sans message ; calcul dépendant de l'ordre des lignes | `product-unit-config.component.ts:269,279-290,388` |
| R-30 | F | Prix de vente < prix d'achat sans erreur ; marges négatives **clampées à 0** (masque le problème) | `product-create.page.ts:148-161,477` ; `product-pricing-config.component.ts:180-201` |
| R-31 | A | Sauvegarde réussie **sans feedback** : création produit, config prix, config unités, user-detail (save/resetPassword/toggle status) ferment/naviguent en silence | `product-create.page.ts:610-615` ; `product-pricing-config.component.ts:251-255` ; `product-unit-config.component.ts:410-418` ; `user-detail.page.ts:340-344,374-378,408-412` |
| R-32 | S | Détail produit **page blanche** si `productId` manquant (`return` silencieux) alors que pages unités/prix gèrent l'erreur | `product-detail.page.ts:376-379` |
| R-33 | D | Catégories : création/édition/suppression **non gated AGENT** ; config prix/unités accessibles en URL directe (`canConfigure="true"` en dur) | `product-categories.page.ts:37,112,118` ; `product-pricing.page.ts:63` ; `product-units.page.ts:51` |
| R-34 | D | Dette freeze v1.0 reprise : `settings`/`settings/printer` sans `roleGuard` (accès direct AGENT, hub contenant `resetSetup`) ; `resetSetup()` sans confirmation destructive | `settings.routes.ts:7,20-22` ; `settings.page.ts:254-257` |
| R-35 | A | Stamp : auto-save debounced 300 ms à chaque frappe + bouton « Sauvegarder » redondant ; « Réinitialiser » persiste immédiatement sans confirmation ; aucun dirty state | `digital-stamp-config.component.ts:159-160,208-233` |
| R-36 | F | Settings serveur : repli **silencieux** `localhost`/`8080` sur champs vides sans message ; `testPrinter()` retourne muet si host vide | `settings.page.ts:263-279` ; `printer-settings.page.ts:164` |
| R-37 | C | Flux clavier : `onNextLine()` vide (commentaire faux « auto-focused by the browser ») ; enchaînement scan → ligne suivante jamais branché côté stock (seulement invoices) | `inventory-session-count.page.ts:152-154` ; `product-selector.component.ts:202-209` |
| R-38 | A | `prompt()` natif pour la raison d'annulation inventaire (rupture UX, non i18n) ; bouton submit comptage toujours actif sans aucune modification | `inventory-session-review.page.ts:201` ; `count.page.ts:80,168` |

### P3

| # | Thème | Constat | Référence |
|---|-------|---------|-----------|
| R-39 | E | Textes en dur non i18n : confirmations françaises (entry/exit), `'RCV'`, `'Receipt failed'`, `'Session ID missing'`, préfixe `Date:` | `entry.page.ts:458,586` ; `exit.page.ts:450` ; `receiving-detail.page.ts:112,270` ; `inventory-session-count.page.ts:132` |
| R-40 | F | Astérisques **dupliqués** (libellé contient déjà `*` + badge `[required]`) et « requis fantôme » (SKU avec `*` sans required) | `smp-field.component.ts:14` ; `fr.json:2967-2971` |
| R-41 | A | Login : bouton désactivé dès champ vide → messages `username_required`/`password_required` inatteignables (code mort) | `login.page.ts:49,115-123` |
| R-42 | F | Setup wizard : pas de `<form>` (Entrée ne soumet pas), pas de navigation avant vers étape validée, backend FAILED = boutons désactivés sans explication | `setup-wizard.page.ts:57-191,109,194,394-399` |
| R-43 | F | Taux TVA sans borne max, envoyé même TVA désactivée | `product-create.page.ts:162-168,568` |
| R-44 | F | SKU auto-généré silencieusement pendant la frappe ; marge estimée = **100 %** si achat = 0 et vente > 0 | `product-create.page.ts:446-469,476-478` |
| R-45 | F | `product-location-config` statique : `@Input` jamais utilisé, 3 emplacements génériques non représentatifs | `product-location-config.component.ts:22-29,47` |
| R-46 | E | `body?.field` du backend lu mais jamais utilisé : erreurs de champ non réattribuées dynamiquement | `product-create.page.ts:624` |
| R-47 | E | Chaînes françaises en dur : « La localisation canonique… », « Une erreur est survenue », jauges mot de passe « Fort/Moyen/Faible », aria-labels, « Admin » | `product-create.page.ts:224,513,529,554` ; `setup-wizard.page.ts:444,478,504` ; `smp-password-field.ts:87-90` ; `user-detail.page.ts:148` |
| R-48 | D | `isAdmin` retombe sur `'ADMIN'` si rôle null (faille de principe) ; `SalesContextService` = code mort (seul son spec le référence) | `stock-location-detail.page.ts:417` ; `sales-context.service.ts:12-14` |
| R-49 | CK | Icônes de mouvements dérivées d'un **code** (switch par sous-chaîne) → icône magasin par défaut pour AISLE/RAYON ; type technique brut dans le sélecteur ; « Stock disponible » global avant choix de source | `stock-location-detail.page.ts:693-694` ; `location-selector.component.ts:36,47` ; `transfer.page.ts:515-526` |
| R-50 | CK | Pages causales dupliquées ; `directionLabel` en dur ; liste causale sans sous-emplacements | `causal-location-detail.page.ts:208-215` ; `causal-location-list.page.ts:99-101` |
| R-51 | F | Code mort : `preferredLocationCode()`, `draft.units.additionalUnits`, CSS `.pricing-guide`/`.categories-pager`, paramètre mort `ancestorsExpanded` | `entry.page.ts:579-582` ; `product-create.page.ts:42` ; `organization-tree.page.ts:23-34` |
| R-52 | S | Licence : aucune validation de format du code (placeholder seul, erreurs globales) ; redirection auto 2 s sans contrôle utilisateur | `license-activation.page.ts:97,102,707-713` |
| R-53 | A | Double système de boutons `smpButton` vs `.smp-action-*` (dette v1.0 conventionnée) ; libellé « Scanner prêt » trompeur (annonce le périphérique, pas la sauvegarde) ; « … » non traduit | `styles.css:375-427` ; `scanner-settings.page.ts:49` ; `printer-settings.page.ts:104` |

## 4. Priorisation proposée (candidats lots — à valider)

| Lot | Thème | Constats | Impact |
|-----|-------|----------|--------|
| **A — i18n & messages FR** | E | R-02, R-03, R-39, R-47 | Affichage cassé en français (clés brutes), 3 locales supportées |
| **B — Clés composées & contexte** | CK/C | R-04, R-05, R-10, R-16, R-19, R-27, R-49, R-50 | Cœur du chantier : chemins visuels, sélection parent sûre, emplacements en sélecteurs |
| **C — Validation & erreurs par champ** | F/E | R-09, R-11, R-12, R-14, R-17, R-18, R-20, R-21, R-22, R-23, R-25, R-26, R-28, R-29, R-30, R-36 | Incohérences de saisie prévenues, erreurs exploitables au champ |
| **D — Actions & états** | A/S | R-01, R-15, R-31, R-32, R-35, R-38, R-41 | Confirmations destructives, feedback de succès systématique |
| **E — Droits ADMIN/AGENT** | D | R-06, R-33, R-34, R-48 | Écrans et actions conformes aux rôles |
| **F — Nettoyages P3** | mixte | R-13, R-37, R-40, R-42, R-43, R-44, R-45, R-46, R-51, R-52, R-53 | Dettes résiduelles |

## 5. Points forts relevés (à préserver)

- Double confirmation (modale) avant mutation sur entry/exit/transfer + clés d'idempotence.
- Prévention source = destination (effet + option désactivée + validation).
- Résumés stock avant/après avec équivalence d'unité.
- Wizard produit : stepper avec états active/completed/future et `goToStep` vers étapes passées.
- Login : erreurs par champ via `app-smp-field [error]` (seul écran), mapping par statut HTTP.
- `ConfirmModalComponent` : trap focus, aria, tons, état processing.
- `parseError` systématique dans les stores ; skeleton/error-state/empty-state généralisés ; support RTL.

## 6. Vérification

- Constats majeurs **vérifiés par relecture directe** (fr/en JSON, code source) : R-02, R-03, R-04, R-05, R-06, R-08, R-09, R-10, R-11, R-12, R-13, R-19, R-01, R-22.
- Aucun fichier modifié. Arbre S11.3 intact (20 fichiers non stagés, inchangés).
