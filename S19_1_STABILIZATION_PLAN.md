# S19.1 — Stabilization Plan

**Projet :** SMP Lite  
**Date :** 2026-09-03  
**Statut :** plan approuvé pour exécution corrective limitée  
**Prérequis :** S16, S17 et S18 restent verrouillées et inchangées

## 1. Objectif et règle de changement

S19.1 traite uniquement les écarts identifiés par l’audit S19.0. Le périmètre est correctif, limité et traçable : aucun nouveau workflow, aucun changement de schéma, aucun changement de contrat API RC2 et aucune réouverture des baselines S16/S17/S18.

Chaque lockdown doit être livré, testé et vérifié avant l’ouverture du suivant. Une correction ne sera pas considérée comme terminée sur la seule base d’un build : le résultat doit distinguer **CODE**, **TEST**, **RUNTIME**, **UX**, **DATA CONSISTENCY** et **NON VÉRIFIÉ**.

## 2. État initial et risques connus

| Risque | Source | Statut initial | Traitement |
|---|---|---|---|
| Handshake Electron/backend `json.state === 'READY'` | `PHASE_3_1_RUNTIME_BOOTSTRAP_AUDIT.md` | P0 préexistant | S19.1-D, après confirmation sur code/runtime réel |
| Conversion locale Transfer | `transfer.page.ts` | Violation S17 à corriger | S19.1-A |
| Conversion locale Receiving | `receiving-create.page.ts` | Violation S17 à corriger | S19.1-A |
| Actions Transfer non canoniques | `transfer.page.ts` | Écart S18 | S19.1-B |
| Permissions frontend potentiellement divergentes | `stock.routes.ts`, contrat API RC2 | À comparer | S19.1-C |
| Synchronisation après mutation | S19.0 | Non vérifiée | S19.1-D |
| Parcours E2E complets | S19.0 | Non vérifiés | S19.1-D |

## 3. Garde-fous immuables

Les règles suivantes ne peuvent pas être modifiées dans S19.1 :

- **S16 :** hiérarchie physique `SITE → ZONE → EMPLACEMENT`, profondeur maximale 3, parent/enfant source de vérité ; aucune hiérarchie déduite des noms.
- **S17 :** `StockIdentity = (ProductId, LocationId)`, balance en base unit, facteur `PARENT × factor → CHILD`, facteurs positifs, pas de cycle, base unit immuable après historique, `StockUnitConverter` moteur canonique.
- **S17.2 :** le backend est l’autorité finale de `LocationUsagePolicy`.
- **S18 :** composants canoniques, mapping par `FormErrorMapper`, distinction readonly/disabled/locked, double-submit empêché.
- **API RC2 :** endpoints et DTOs stock inchangés ; validation, permissions, atomicité, intent logging et statuts HTTP conservés.
- **Detail/Edit :** `/:id` reste read-only et `/:id/edit` reste le seul parcours de modification.

## 4. S19.1-A — Canonical Conversion Lockdown

### Objectif

Supprimer toute conversion métier locale dans les pages Transfer et Receiving et faire passer la normalisation par l’unique moteur canonique `StockUnitConverter` ou par une commande/service qui l’appelle explicitement.

### Fichiers concernés

| Fichier | Action autorisée |
|---|---|
| `MyStocky/src/app/features/stock/pages/transfer/transfer.page.ts` | Retirer les calculs locaux de facteur et les helpers de conversion de présentation qui reproduisent la règle métier ; conserver uniquement l’affichage délégué à une abstraction canonique. |
| `MyStocky/src/app/features/stock/pages/receiving/receiving-create.page.ts` | Retirer `factorToBase`/calculs locaux équivalents ; utiliser le service/commande canonique pour l’équivalence et la quantité normalisée. |
| Service frontend canonique réellement identifié lors de l’inspection | Réutiliser uniquement s’il existe ; sinon créer un adaptateur applicatif mince, sans deuxième moteur de conversion. |
| Tests Transfer/Receiving existants | Ajouter ou ajuster les tests ciblés sans supprimer de couverture. |

### Invariant protégé

`StockUnitConverter` est l’unique moteur de conversion. Les pages ne doivent plus contenir de logique équivalente à `quantity * factor`, `quantity / factor` ou une table de facteurs autonome.

### Changement interdit

Ne pas modifier les facteurs, les unités, la base unit, les DTOs backend ou la sémantique du packaging. Ne pas transformer le packaging en location.

### Tests requis

- facteurs parent/enfant positifs et orientation correcte ;
- conversion base unit pour unité de base et unité dérivée ;
- quantités décimales et arrondis contractuels ;
- facteur absent, unité invalide et hiérarchie invalide ;
- Transfer source/destination avec unités compatibles ;
- Receiving multi-lignes avec unités dérivées ;
- test statique interdisant les calculs de facteur dans les pages concernées.

### Runtime / UX

- Vérifier que le résumé Transfer affiche la même équivalence avant et après soumission.
- Vérifier que Receiving affiche l’équivalence de chaque ligne sans divergence avec la balance créée.
- Vérifier qu’une erreur d’unité passe par le mapping canonique et reste actionnable.

### GO / NO-GO

**GO** si un seul chemin de conversion est observable, les tests ciblés passent et aucun calcul local de facteur ne subsiste dans les pages.  
**NO-GO** si une page garde une table ou un calcul métier local, ou si les montants en base unit divergent entre aperçu et commande.

## 5. S19.1-B — Actions & States Lockdown

### Objectif

Aligner Transfer sur le contrat S18 appliqué à Entry/Exit : loading, saving, success, error, disabled, focus première erreur, confirmation et feedback après succès.

### Fichiers concernés

| Fichier | Action autorisée |
|---|---|
| `transfer.page.ts` | Remplacer le bouton/formulaire local par `AppFormActionsComponent` si ses entrées/sorties couvrent le besoin ; sinon étendre le composant canonique de façon générique et non spécifique à Transfer. |
| `transfer.page.ts` | Utiliser le mapping d’erreur canonique et `focusFirstError()`. |
| `TransferStore` et tests associés | Vérifier état saving, résultat, erreur et prévention de double soumission. |
| Traductions Transfer | Ajouter uniquement les libellés nécessaires aux états et raisons d’interdiction. |

### Invariant protégé

Une action métier doit avoir des préconditions visibles, empêcher le double-submit, afficher une erreur traduite et revenir à un état cohérent après succès ou échec.

### Tests requis

- bouton désactivé sans produit/source/destination/quantité valide ;
- source et destination identiques rejetées ;
- quantité zéro, négative ou supérieure au stock rejetée ;
- double-clic et touche Entrée pendant `saving` n’envoient qu’une commande ;
- erreur backend champ/global mappée correctement ;
- confirmation annulée sans mutation ;
- succès avec navigation/feedback déterministe ;
- retry après erreur sans état résiduel.

### Runtime / UX

Tester visuellement les états `LOADING`, `READY`, `INVALID`, `SAVING`, `SUCCESS`, `ERROR`, `DISABLED` et `LOCKED` si applicable. Le bouton désactivé doit être accompagné d’une explication des préconditions manquantes.

### GO / NO-GO

**GO** si Transfer se comporte comme Entry/Exit sur action, erreur, loading, focus et double-submit, sans régression de navigation.  
**NO-GO** si l’action reste une implémentation locale divergente ou si un double-clic peut créer deux transferts.

## 6. S19.1-C — Permission Contract Lockdown

### Objectif

Construire une matrice vérifiable entre routes/directives frontend, autorisation backend et règle métier. Corriger uniquement les divergences confirmées ; ne jamais élargir une permission par simple symétrie.

### Fichiers concernés

| Fichier | Action autorisée |
|---|---|
| `MyStocky/src/app/features/stock/stock.routes.ts` | Ajuster un guard uniquement après preuve du contrat backend et de la règle métier. |
| Guards/directives de rôle réels | Vérifier le mapping ADMIN/MANAGER/AGENT. |
| Contrôleurs/services backend correspondants | Lecture et tests d’autorisation ; modification seulement si une divergence backend est confirmée et explicitement dans le périmètre. |
| Nouveau document `docs/audit/S19_1_PERMISSION_MATRIX.md` | Consigner la matrice et les décisions. |

### Matrice minimale à établir

| Opération | API RC2 | Frontend actuel | Règle métier à confirmer | Décision |
|---|---|---|---|---|
| Initialize | ADMIN/MANAGER | à relever | initialisation réservée aux rôles habilités | GO seulement après preuve |
| Entry | ADMIN/MANAGER/AGENT | ADMIN-only observé | rôle opérationnel autorisé ou non | ne pas élargir sans confirmation |
| Exit | ADMIN/MANAGER/AGENT | ADMIN/AGENT observé | vérifier MANAGER | alignement documenté |
| Transfer | ADMIN/MANAGER | ADMIN-only observé | vérifier rôle MANAGER | alignement documenté |
| Receiving | contrat API à localiser | ADMIN-only observé | réception et achat | décision explicite |
| Location config/archive | hors contrat stock central | ADMIN observé | administration uniquement | conserver sauf preuve contraire |

### Tests requis

- chaque rôle autorisé peut atteindre l’écran et appeler l’API ;
- chaque rôle interdit reçoit un refus frontend et backend ;
- absence de contournement par alias de route ;
- location inactive/archivée refusée par backend même si une UI obsolète la propose ;
- messages UX traduits et non techniques pour les refus.

### GO / NO-GO

**GO** si chaque opération possède une décision documentée et si frontend/backend ne divergent pas sans justification métier.  
**NO-GO** si une permission est élargie sans décision, ou si le frontend devient l’autorité de la règle métier.

## 7. S19.1-D — Runtime / E2E Lockdown

### Objectif

Corriger le blocage de démarrage s’il est confirmé sur le code réel, puis exécuter les cinq parcours et leurs cas limites sur backend et application packagée.

### Diagnostic P0 obligatoire

1. Vérifier le DTO réel de `/api/setup/status` et le test HTTP associé.
2. Vérifier le test Electron de `waitForBackend()` et le nom exact du champ attendu.
3. Choisir l’option minimale compatible : contract readiness explicite avec `state: READY` quand HTTP est disponible, sans confondre disponibilité backend et setup terminé.
4. Ajouter un test de contrat qui couvre backend configuré et backend non configuré.
5. Vérifier que le splash se ferme et que le setup wizard reste routé correctement.

### Fichiers candidats

- `MyStocky/electron/main.cjs`
- `MyStocky/electron/preload.cjs`
- `MyStocky/src/app/app.component.ts`
- `MyStocky/src/app/core/services/backend-health.service.ts`
- `MyStocky_backend/.../SetupController.java`
- `MyStocky_backend/.../SetupStatusResponse.java`
- tests HTTP/Electron/bootstrap correspondants

Aucun chemin exact ne doit être supposé avant lecture du fichier réel.

### Scénarios E2E obligatoires

| # | Parcours | Vérifications |
|---|---|---|
| E2E-1 | Product → Packaging → Entry → Stock | création, base unit, packaging, entrée, balance et historique |
| E2E-2 | Location → Activation → Entry | parent/enfant, activation, utilisabilité, refus location inactive/archivée |
| E2E-3 | Stock → Exit | stock suffisant, zéro, négatif, insuffisant, balance non négative |
| E2E-4 | Stock → Transfer | source/destination différentes, atomicité, unités, destination non initialisée, balances |
| E2E-5 | Order → Receiving → Stock | commande, réception multi-lignes, équivalence base unit, mouvements et stock |

### Cas adverses obligatoires

Double-clic, refresh pendant sauvegarde, retour navigateur, deux onglets, location archivée pendant formulaire, produit désactivé, stock modifié concurrentiellement, unité modifiée pendant saisie, champ vide, doublon nom/SKU et valeur très grande.

### Synchronisation post-mutation

Après chaque `CREATE`, `UPDATE`, `ARCHIVE`, `RECEIVE`, `ENTRY`, `EXIT` et `TRANSFER`, vérifier : page courante, liste, détail, selectors et dashboard. Toute donnée ancienne après succès est un NO-GO.

### GO / NO-GO

**GO** si le démarrage packaged est fonctionnel, les cinq scénarios nominaux passent, les cas adverses sont couverts, les balances et historiques sont cohérents et aucune régression de permissions n’est observée.  
**NO-GO** si le splash reste bloqué, si une mutation partiellement exécutée est possible, si la balance diverge ou si un scénario critique reste uniquement théorique.

## 8. Vérification de régression

### Tests ciblés par lockdown

- S19.1-A : tests conversion, Transfer, Receiving et scan statique des pages.
- S19.1-B : tests composant/page/store Transfer et mapping d’erreur.
- S19.1-C : tests guards, autorisation HTTP et matrice de rôles.
- S19.1-D : tests bootstrap, backend integration et E2E packaged.

### Tests de régression obligatoires

- suite frontend complète (`npm test` ou commande équivalente du projet) ;
- build frontend production ;
- suite backend complète Maven ;
- audits existants : enums, DTO, endpoints, stores, architecture, UX ;
- tests SQLite/migrations sans modification de schéma ;
- smoke packaged si l’environnement Windows est disponible.

Aucun test existant ne doit être supprimé pour faire passer le build. Toute erreur doit être classée : **nouvelle**, **préexistante**, ou **environnementale**.

## 9. Reporting exigé à chaque livraison

Chaque lockdown doit fournir :

- fichiers modifiés et raisons ;
- invariants protégés ;
- tests ciblés et résultats ;
- tests de régression et résultats ;
- validation runtime ;
- validation UX observée ;
- synchronisation des données ;
- nouvelles régressions ;
- erreurs préexistantes ;
- risques résiduels ;
- décision GO/NO-GO.

## 10. Critère de clôture S19

S19 ne pourra être déclarée stable que lorsque la matrice suivante sera entièrement verte :

| Axe | Exigence |
|---|---|
| CODE | aucun écart S17/S18 non accepté et aucun contournement architectural |
| TEST | tests ciblés et régression complète passants |
| RUNTIME | démarrage et mutations réelles fonctionnels |
| UX | états et raisons d’interdiction observables et compréhensibles |
| DATA CONSISTENCY | page, liste, détail, selectors, dashboard et ledger synchronisés |
| SECURITY UX | permissions alignées frontend/backend/métier |
| E2E | cinq parcours nominaux et cas limites exécutés |
| REGRESSION | aucune nouvelle régression non résolue |

**État cible :** `S16 LOCKED → inchangé`, `S17 LOCKED → inchangé`, `S18 LOCKED → inchangé`, `S19 → STABLE`.

## 11. Séquence d’exécution recommandée

1. S19.1-A — Conversion canonique.
2. S19.1-B — Actions et états Transfer.
3. S19.1-C — Contrat de permissions.
4. S19.1-D — Runtime et E2E.
5. Rapport final S19 avec matrice verte ou dette résiduelle explicitement acceptée.
