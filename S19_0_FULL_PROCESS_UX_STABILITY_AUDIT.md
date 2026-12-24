# S19.0 — Full Process & UX Stability Audit

**Projet :** SMP Lite  
**Périmètre :** audit lecture seule des cinq parcours prioritaires  
**Date :** 2026-09-03  
**Décision :** aucune modification de code effectuée

## 1. Méthode

L’audit a été conduit à partir de la baseline verrouillée, des contrats API RC2, des audits S16/S17/S18 disponibles, des routes Angular et des pages de workflow explicitement inspectées. Le montage Windows interdit les scans récursifs `find`/`grep` depuis le sandbox ; les lectures ont donc été réalisées par chemins explicites. Le répertoire backend réel n’a pas pu être parcouru de façon récursive à cause de cette limitation du montage. Les constats runtime repris ci-dessous proviennent de l’audit préexistant `PHASE_3_1_RUNTIME_BOOTSTRAP_AUDIT.md`.

## 2. Commande demandée — explication

```bash
find '/mnt/c3e8321a-0e4e-4409-9691-8188018a852a/SMP Lite' -maxdepth 4 -type f | sed 's#^#/##' | head -300
```

Cette commande :

1. `find '…/SMP Lite'` parcourt le dossier du projet ;
2. `-maxdepth 4` limite la recherche à quatre niveaux sous ce dossier ;
3. `-type f` ne conserve que les fichiers, pas les répertoires ;
4. `sed 's#^#/##'` ajoute un caractère `/` au début de chaque chemin affiché ; cette transformation est cosmétique et rend les chemins relatifs commençant par `.` moins lisibles ;
5. `head -300` tronque la sortie aux 300 premières lignes.

Pour une sortie plus lisible, la variante utilisée ensuite était :

```bash
cd '/mnt/c3e8321a-0e4e-4409-9691-8188018a852a/SMP Lite' \
  && find . -maxdepth 4 -type f | sort | head -300
```

Sur ce montage FUSE, les scans récursifs ont toutefois été bloqués ou très lents ; l’inspection par chemins explicites a donc été retenue.

## 3. Cartographie vérifiée

| Domaine | Écrans/routes observés | Constat de structure |
|---|---|---|
| Produit | `/app/products/create`, `/:productId`, `/:productId/edit`, `/:productId/units` | Séparation create/detail/edit respectée ; le détail est en lecture seule et expose un lien vers edit. |
| Location | `/app/stock/locations`, `/new`, `/:locationCode`, `organization` | Routes séparées pour configuration, détail et organisation ; vérification runtime de l’usage backend non réalisée. |
| Entry | `/app/stock/entry` | Workflow mono-produit distinct, composants canoniques quantité/location/form-actions/summary, confirmation avant mutation. |
| Exit | `/app/stock/exit` | Workflow distinct, quantité bornée par le stock affiché, confirmation destructive, mapping d’erreur canonique visible. |
| Transfer | `/app/stock/transfers`, `/transfers/new`, `/transfers/:id`, `/transfer` alias | Transfer direct et transfer order sont séparés dans les routes ; la page directe contient encore une logique locale de conversion/validation. |
| Receiving | `/app/stock/receiving`, `/new`, `/:id` | Workflow purchase order/receiving séparé, multi-lignes, redirection vers le détail après création. |

## 4. Matrice des parcours prioritaires

### 4.1 Produit → Packaging → Entry → Stock

| Axe | Verdict | Constat |
|---|---|---|
| CODE | 🟡 Improvement | La création produit expose quatre étapes et inclut unité, composition, pricing et stock initial. Le détail respecte `/:id` read-only et `/:id/edit` modification. La page de création inspectée utilise cependant des modèles et helpers locaux ; l’utilisation du moteur canonique `StockUnitConverter` n’a pas pu être confirmée par le chemin attendu. |
| TEST | 🟡 Improvement | La baseline RC1 rapporte 118/118 tests frontend et 818 tests backend, mais aucun scénario E2E complet Produit → Packaging → Entry → Stock n’est marqué exécuté dans les documents disponibles. |
| RUNTIME | NON VÉRIFIÉ | Le runtime packaged/clean-machine n’a pas été exécuté dans cette session. L’audit bootstrap existant signale en outre un P0 de readiness Electron/backend. |
| UX | 🟡 Improvement | Le parcours est compréhensible et la navigation vers les mouvements existe ; la création produit reste dense et la progression packaging/stock mérite une vérification utilisateur réelle. |
| DATA CONSISTENCY | NON VÉRIFIÉ | Aucun test de synchronisation list/detail/selectors/dashboard après création puis Entry n’a été exécuté. |
| SECURITY UX | 🟡 Improvement | Les guards limitent create/units/pricing/edit à ADMIN. Les préconditions métier backend doivent encore être vérifiées en runtime. |
| Verdict parcours | 🟡 IMPROVEMENT | Structure correcte, preuve bout-en-bout absente. |

### 4.2 Location → Activation → Entry

| Axe | Verdict | Constat |
|---|---|---|
| CODE | 🟡 Improvement | Les routes distinguent configuration et détail. Entry utilise `AppLocationFieldComponent` et affiche un état vide avec lien de création. La conformité finale à `LocationUsagePolicy` et à l’autorité backend n’est pas démontrée par les fichiers inspectés. |
| TEST | 🟡 Improvement | Les audits existants couvrent la migration/architecture et des tests unitaires, mais aucun scénario explicite création → activation → utilisation Entry → archivage bloqué n’est documenté comme passé. |
| RUNTIME | NON VÉRIFIÉ | Activation et usage d’une location réelle non testés dans cette session. |
| UX | 🟡 Improvement | L’état « aucune location » guide vers la création. Il faut encore vérifier que l’état inactif/archivé explique clairement pourquoi l’action est interdite. |
| DATA CONSISTENCY | NON VÉRIFIÉ | Synchronisation location list/detail/selecteurs après activation non prouvée. |
| SECURITY UX | 🟡 Improvement | Configuration de location réservée à ADMIN ; Entry est également réservé à ADMIN dans les routes, ce qui doit être comparé au contrat métier attendu et aux rôles opérationnels. |
| Verdict parcours | 🟡 IMPROVEMENT | Risque principal : différence entre existence, activation et utilisabilité. |

### 4.3 Stock → Exit

| Axe | Verdict | Constat |
|---|---|---|
| CODE | 🟢 Stable sous réserve | La page utilise `AppLocationFieldComponent`, `AppQuantityFieldComponent`, `AppFormActionsComponent`, `AppValidationSummaryComponent` et `FormErrorMapper`. La quantité zéro/négative et le dépassement du stock sont prévenus côté UI ; une confirmation destructive est présente ; le double-submit est protégé par `submitting()` côté workflow. |
| TEST | 🟡 Improvement | La présence de tests unitaires généraux est documentée, mais le cas E2E Exit avec stock insuffisant, refresh pendant save et double-clic n’est pas prouvé. |
| RUNTIME | NON VÉRIFIÉ | Pas de mutation réelle exécutée. Le contrat API exige atomicité, unité compatible, stock non négatif et erreurs 409 ; ces points restent à vérifier en runtime. |
| UX | 🟢 Stable sous réserve | États loading/error/empty et confirmation sont visibles. Le bouton désactivé doit néanmoins être vérifié visuellement avec l’explication des préconditions dans le navigateur. |
| DATA CONSISTENCY | NON VÉRIFIÉ | La mise à jour simultanée balance, détail produit, liste et dashboard n’est pas prouvée. |
| SECURITY UX | 🟢 Stable sous réserve | Route accessible à ADMIN/AGENT et contrat API autorise ces rôles ; autorité backend non testée. |
| Verdict parcours | 🟢 STABLE sous réserve | Meilleur niveau de maturité observé côté frontend, sans preuve E2E/runtime. |

### 4.4 Stock → Transfer

| Axe | Verdict | Constat |
|---|---|---|
| CODE | 🟡 Improvement | La page sépare source/destination et exclut la source du sélecteur destination. Elle implémente toutefois directement `getProductUnitFactorMap` et `qty * factor` dans la page (lignes 276–291), ce qui contrevient à la règle S17 demandant `StockUnitConverter` comme moteur canonique. La page utilise aussi un bouton/form-actions local différent des pages Entry/Exit. |
| TEST | 🟡 Improvement | Aucun scénario documenté de transfert atomique, source insuffisante, même emplacement, destination non initialisée et double-clic n’a été confirmé comme exécuté. |
| RUNTIME | NON VÉRIFIÉ | Le backend n’a pas été parcouru par scan complet ni exécuté dans cette session. |
| UX | 🟡 Improvement | La prévisualisation source/destination est utile et la destination exclut la source. Les erreurs sont affichées via `app-error-state`, mais le composant d’action n’est pas aligné avec le composant canonique utilisé par Entry/Exit. |
| DATA CONSISTENCY | NON VÉRIFIÉ | Atomicité et synchronisation des deux balances non prouvées. |
| SECURITY UX | 🟡 Improvement | La route Transfer est ADMIN-only, conforme au tableau du contrat API pour `/api/stock/transfer`, mais la différence avec les autres opérations doit être expliquée à l’utilisateur si elle est intentionnelle. |
| Verdict parcours | 🟡 IMPROVEMENT | Écart S17 explicite sur la conversion et écart S18 sur les actions. |

### 4.5 Purchase Order → Receiving → Stock

| Axe | Verdict | Constat |
|---|---|---|
| CODE | 🟡 Improvement | Receiving est bien séparé et multi-lignes. La page utilise selectors et composants canoniques, valide fournisseur/location/lignes/unités/prix et redirige vers le détail après création. La conversion est néanmoins calculée localement par `factorToBase`/`getProductUnitFactorMap`, à confronter au moteur canonique S17. |
| TEST | 🟡 Improvement | Aucun scénario documenté Purchase Order → Receiving → Stock avec plusieurs lignes, unité dérivée, erreur backend et reprise après refresh n’est confirmé comme passé. |
| RUNTIME | NON VÉRIFIÉ | Flux réel non exécuté ; la page ne charge explicitement que les fournisseurs dans `ngOnInit`, le comportement des locations et du backend reste à vérifier. |
| UX | 🟡 Improvement | Le formulaire explique les lignes et affiche l’équivalence en unité de base. Les champs quantité/prix sont des inputs locaux et méritent une vérification d’accessibilité et de validation inline. |
| DATA CONSISTENCY | NON VÉRIFIÉ | Création du PO, réception, mouvements et balance stock non vérifiés de bout en bout. |
| SECURITY UX | 🟡 Improvement | Route Receiving réservée à ADMIN ; l’utilisateur doit recevoir une explication si un rôle opérationnel ne peut pas réceptionner. |
| Verdict parcours | 🟡 IMPROVEMENT | Bonne séparation fonctionnelle, preuve d’impact stock absente et conversion locale à résorber/justifier. |

## 5. Défauts transverses

### P0 préexistant — readiness Electron/backend

L’audit `PHASE_3_1_RUNTIME_BOOTSTRAP_AUDIT.md` établit que `main.cjs` attend `json.state === 'READY'`, alors que `SetupStatusResponse` ne contient pas ce champ. Conséquence documentée : le polling Electron peut expirer après 120 secondes et maintenir le splash en échec. Ce défaut est **préexistant**, non introduit par cet audit, et constitue un bloqueur runtime indépendant des cinq parcours métier.

### Écart S17 — conversions locales dans les pages

`transfer.page.ts` et `receiving-create.page.ts` calculent ou exploitent localement des facteurs de conversion. S17 interdit de réimplémenter les facteurs dans une page et désigne `StockUnitConverter` comme moteur canonique. Ce point doit faire l’objet d’un chantier ciblé avant de déclarer Transfer/Receiving stables.

### Écart S18 — cohérence des actions

Entry et Exit utilisent `AppFormActionsComponent`, alors que Transfer rend un bouton local dans `.form-actions`. Cette duplication de convention peut produire des différences de loading, double-submit, focus et accessibilité. Elle doit être confirmée par une revue de composant avant correction.

### Permissions à confirmer

Les routes déclarent Entry ADMIN-only, Transfer ADMIN-only et Receiving ADMIN-only, tandis que le contrat API RC2 autorise Entry à ADMIN/MANAGER/AGENT, Transfer à ADMIN/MANAGER et ne documente pas directement Receiving. Il faut distinguer une restriction frontend volontaire d’un défaut de rôle, puis aligner UI et backend sans déplacer la règle métier dans le frontend.

## 6. CODE / TEST / RUNTIME / UX / NON VÉRIFIÉ

| Catégorie | Résultat de cette passe |
|---|---|
| CODE | Parcours et routes inspectés. Écarts identifiés sur conversions locales, actions Transfer et permissions à confirmer. |
| TEST | Aucun test n’a été supprimé ni modifié. Les résultats historiques disponibles sont repris comme baseline, pas comme preuve S19 bout-en-bout. |
| RUNTIME | Non exécuté dans cette passe ; le montage et l’absence de session applicative rendent la validation runtime impossible. Le P0 bootstrap est documenté antérieurement. |
| UX | Analyse statique uniquement ; aucun PASS UX n’est déduit d’un build ou d’un test unitaire. |
| NON VÉRIFIÉ | E2E clean-machine, atomicité backend, LocationUsagePolicy en runtime, synchronisation stores après mutation, refresh/double-onglet/retour navigateur, et comportement des rôles MANAGER/AGENT. |

## 7. Nouvelles régressions vs erreurs préexistantes

**Nouvelles régressions introduites :** aucune ; aucune modification de code n’a été effectuée.

**Erreurs ou risques préexistants :**

- P0 readiness Electron/backend documenté dans l’audit runtime existant ;
- conversions locales Transfer/Receiving observées dans le code actuel, en tension avec S17 ;
- bouton d’action local Transfer en tension avec S18 ;
- couverture E2E des parcours complets non démontrée ;
- permissions frontend potentiellement plus restrictives que le contrat API sur Entry.

## 8. Recommandations S19.1

1. Corriger ou traiter d’abord le contrat readiness P0, avec test backend/Electron dédié.
2. Auditer `StockUnitConverter` et remplacer les conversions locales Transfer/Receiving par l’abstraction canonique, sans modifier le contrat API.
3. Harmoniser Transfer avec `AppFormActionsComponent` et vérifier le double-submit/focus/error mapping.
4. Établir une matrice de rôles unique frontend/backend pour Entry, Transfer et Receiving.
5. Ajouter cinq scénarios E2E de parcours nominal et les cas limites : quantité zéro, dépassement, double-clic, refresh pendant save, location archivée et stock concurrentement modifié.
6. Réaliser un test runtime packaged sur machine Windows propre avant verdict S19 final.

## 9. Verdict global S19.0

**🟡 IMPROVEMENT — stabilisation nécessaire avant clôture S19.**

L’architecture de navigation et la séparation des workflows sont globalement cohérentes, et Entry/Exit montrent une adoption solide des conventions S18. La phase ne peut cependant pas être déclarée stable : le P0 runtime reste ouvert, les conversions locales contreviennent à S17 dans Transfer/Receiving, l’alignement des rôles doit être confirmé et aucune preuve E2E/runtime des cinq parcours n’est disponible.
