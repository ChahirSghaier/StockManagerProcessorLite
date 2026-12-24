# RECON Conditionnement — Contrat de composition produit (facteurs entiers)

- **Statut** : **CONTRAT VALIDÉ 🔒 + LOT IMPLÉMENTÉ ET COMMITÉ** (RECON post-lot : toutes suites vertes).
- **Nature** : reconnaissance lecture seule pour le contrat ; implémentation minimale du lot dédié (commits `f9ec175` backend / `f2df87a` frontend) ; les 16 fichiers WT + 3 docs UX du chantier S11.3 restent intacts.
- **Portée** : conditionnement produit `Palette → Carton → Packet → Pièce` (modèle de composition **propre au produit**). Hors périmètre : l'arbre **emplacement** (Lot C, CLOSED sur `067daa8`).
- **Références** : `UX_FREEZE_v1.0.md`, `UX_RECON_v1_1.md`, `UX_UI_CONTRACT_V1.1.md` (contrat CK/F/E).

---

## 0. Séquencement (décision utilisateur — verrouillée)

Le présent RECON révèle un problème métier plus profond que le formulaire : `UnitHierarchyEngine` accepte des facteurs décimaux et n'impose pas l'anti-cycle côté backend, et des portes d'entrée supplémentaires (création/modification produit par attributs) ne valident ni facteur ni cycle.

```text
RECON Conditionnement
        ↓
CONTRAT ℕ* 🔒  (le présent document)
        ↓
Lot dédié conditionnement / règles de conversion
        ↓
tests backend + frontend + intégration
        ↓
RECON post-lot
        ↓
commit
        ↓
reprise de l'ordre A → G
```

- **Ce lot dédié ne doit PAS entrer dans le Lot E (ADMIN/AGENT)** — discipline de périmètre verrouillée (P-A4 du contrat v1.1).
- **Lot E (ADMIN/AGENT) reste l'étape suivante de l'ordre A → G**, sans attendre le lot conditionnement, et inversement le lot conditionnement n'est pas conditionné au Lot E.
- Aucune correction de ce contrat avant l'ouverture du lot dédié.

---

## 1. Règle métier verrouillée (décision utilisateur — VALIDÉE)

> Une relation de conditionnement représente un nombre **entier naturel strictement positif** d'unités enfants contenues dans exactement une unité parent.

- `1 unité_parent = n unités_enfant` avec **n ∈ ℕ\*** (n ≥ 1, entier strictement positif).
- `1`, `2`, `6`, `24`, `40` sont valides ; `0`, `0.5`, `2.5`, `24.5` sont refusés.
- **Aucune conversion implicite par arrondi ni coercition silencieuse** — refus au formulaire **et** au backend.

| Valide | Refusé |
| --- | --- |
| Palette → Carton = 40 ; Carton → Packet = 24 ; Packet → Pièce = 6 | Carton → Pièce = 24,5 |
| Palette → Carton = 30 ; Carton → Packet = 12 ; Packet → Pièce = 1 | Palette → Carton = 2,5 |
| Packet → Pièce = 1 | Packet → Pièce = 0,5 |

**Deux hiérarchies distinctes, jamais fusionnées** :
- **Arbre emplacement** (Magasin → Étage → Rayon…) : structure de stockage, Lot C verrouillé.
- **Arbre conditionnement produit** : composition de vente/stock, facteurs entiers, propre à chaque produit (Produit A : 40/24/1 ; Produit B : 30/12/1 — hiérarchie identique, facteurs différents).

**Double autorité** : le frontend empêche immédiatement la saisie invalide ; le backend **revalide systématiquement** (aucune configuration où le frontend est la seule protection).

**Anti-cycle backend obligatoire** : le backend doit refuser une hiérarchie cyclique, même si le frontend l'a déjà empêchée.

**Hors de ce verrou** : le snapshot du `factorMap` dans l'historique (Q7) reste une décision de **traçabilité/historisation** distincte — elle ne retarde pas le verrou ℕ*.

---

## 2. Réponses aux 10 questions de la RECON

### Q1 — Unités définies globalement ?
Frontend : `src/app/core/models/stock-unit.enum.ts` — `STOCK_UNITS = [PIECE, PACKET, CARTON, PALETTE, KILOGRAMME, GRAMME, LITRE, MILLILITRE]`, mappings `UI_MAP`/`BACKEND_MAP`, `toUiUnit`/`toBackendUnit` (backend en minuscules), `unitKey`.
Backend : **pas de référentiel global vérifié à l'écriture** — `UnitNormalizer.normalize` accepte toute chaîne ; `attributs.unitSystem` parsé librement.
Écart constaté (rappel F7/CK — sans code) : le wizard offre `'metre'` (`product-create.page.ts:369`) absent de `STOCK_UNITS` → valeur UI hors référentiel.

### Q2 — Unités autorisées par produit ?
Aucune restriction par produit : les règles sont libres côté front (`product-unit-config.component.ts` `addRule`) et backend (`UnitHierarchyEngine.applyRequest`). Seuls des **presets** proposent des combinaisons :
- produit pesable : `KILOGRAMME → GRAMME = 1000` ;
- liquide : `LITRE → MILLILITRE = 1000` ;
- conditionné : `PALETTE→CARTON=40, CARTON→PACKET=24, PACKET→PIECE=6` (`product-unit-config.component.ts:414-416`).

### Q3 — Où est stocké `productId` ?
Pas de table dédiée : la hiérarchie est **dérivée des attributs JSON du produit** (`ProductJpa.attributs.unitSystem`).
Système **parallèle legacy** : tables `product_units` (`ProductUnitJpa`) et `unit_conversion_rules` (`UnitConversionRuleJpa`, contrainte unique `(product_id, from_unit, to_unit)`), alimentées **uniquement** par des services de migration/audit (`ProductUnitMigrationService`, `BaseUnitMigrationService`, `UnitAuditService`), jamais par l'API courante (`JpaUnitConversionRuleRepository` sans écriture métier).

### Q4 — Où sont stockés `fromUnit` / `toUnit` / `factor` ?
- **Source de vérité** : `attributs.unitSystem.baseUnit` + `attributs.unitSystem.rules[]` (`{fromUnit, toUnit, factor}`) — écrits par `ProduitCommandService.updateUnitHierarchy` (`ProduitCommandService.java:224-247`) via `ProductUnitHierarchy.toUnitSystemAttribute()` (`ProductUnitHierarchy.java:86-102`), lus par `fromProductAttributes` (`ProductUnitHierarchy.java:28`).
- **Prix par unité** : `attributs.unitPricing.vente` / `achat` (clés d'unité → montant).
- Écriture API : `PUT /{id}/unit-hierarchy` (`ProduitController.java:193`), payload `UpdateProductUnitHierarchyRequest`.

### Q5 — Facteurs réellement propres au produit ?
Oui : `rules[]` vit dans les attributs du produit. Deux produits peuvent partager la même structure d'arbre avec des facteurs différents (A : 40/24/1 ; B : 30/12/1) — l'identité de la composition est `(productId, fromUnit, toUnit, factor)`.

### Q6 — Usage des conversions (stock / vente / réservation) ?
- **Stock** : `UnitHierarchyEngine` — résolution d'unité → base, vues par unité (`buildStockViews`, division `HALF_UP` échelle 3, `UnitHierarchyEngine.java:284`) ; `StockUnitConverter` — `tryResolveToExistingStockUnit`, **rejette déjà les fractions** pour les unités à comptage naturel (« multiple entier requis »), snapshot `UnitViewSnapshot(baseUnit, factorToBase)`.
- **Vente** : `invoice-business-item.component.ts` — `factorToBaseByUnit`, `salesAllowedUnits`, `conditioningSummary`, `baseStockAtLocation`, prix par unité.
- **Réservation / lignes d'inventaire** : `invoice-inventory-line.service.ts` — `buildFactorMap(hierarchy)` (factorMap du moment).
- Les mouvements stockent la **quantité convertie en base** au moment de l'opération.

### Q7 — L'historique conserve-t-il la composition ?
Partiellement : `StockMovementJpa` snapshot **l'unité saisie et la quantité** (`uniteSaisie`, `quantiteSaisie`, `quantiteConvertie`, `unite`) — mais **pas le factorMap complet**. La relecture en unité secondaire dépend de la hiérarchie courante du produit. Décision contractuelle à prendre : snapshot de composition ou lecture courante.

### Q8 — Règles backend existantes ?
`UnitHierarchyEngine.applyRequest` (`UnitHierarchyEngine.java:166-203`) :
- `baseUnit` obligatoire ;
- `fromUnit`/`toUnit` obligatoires et différents ;
- **factor > 0 uniquement — aucune vérification d'entier** (`:183-185`) → `24,5` et `2,5` sont **acceptés aujourd'hui** ;
- **aucune détection de cycle** : la propagation itérative est bornée par un garde (`maxIterations = max(8, rules*6)`) — un cycle laisse des unités non résolues ou produit des arrondis dans la propagation inverse.
`validateHierarchyAgainstStock` (`:205-220`) : unité de stock = `baseUnit` obligatoire. `ProduitValidator` : `unitPricing` exige un système composé.
Legacy `UnitConversionRuleJpa.factor` = `Double` non contraint.

### Q9 — Représentation dans le wizard ?
`product-create.page.ts` : unité par défaut `{baseUnit: 'piece', additionalUnits: []}` (`:377`, `:657`) et **`additionalUnits` n'est jamais rempli** → le wizard ne configure **aucune règle de conditionnement**. La composition ne se règle que via l'écran dédié `product-unit-config` (Lot D / R-29), qui **autorise aujourd'hui les décimaux** : `input type="number" min="0.001" step="0.001"` (`product-unit-config.component.ts:87`), sauvegarde rejetant seulement `factor <= 0` ou `from === to` (`:431`).

### Q10 — Prévention composition incohérente / cyclique ?
Frontend (Lot D) : anti-cycle par parcours de chaîne (`chainHints` walk `:267-282`), anti-doublon (`rule_duplicate`, `:359`), `from ≠ to`.
Backend : **aucun anti-cycle, aucun entier strict** — le seul garde-fou est `factor > 0` + `from ≠ to`.
Arbre emplacement ≠ arbre conditionnement : aucune passerelle de validation croisée (hors périmètre, Lot C clos).

---

## 3. Verrous contractuels à poser (aucune implémentation avant validation)

1. **Facteur ∈ ℕ\*** : validation `Number.isInteger(factor) && factor >= 1` au formulaire (remplacer `min=0.001 step=0.001`) **et** au backend (les 3 portes d'écriture, voir §5).
2. **Unités restreintes au référentiel** : aligner les unités proposées (wizard `'metre'` vs `STOCK_UNITS`) — écart F7/R-13, à trancher (suppression ou référentiel étendu) hors lot courant.
3. **Arrondis** : avec des facteurs entiers, les divisions d'affichage (échelle 3, HALF_UP) ne produisent plus d'arrondi trompeur sur des quantités en base entières ; les divisions non entières doivent être **refusées** (jamais arrondies).
4. **Historique** : trancher le snapshot de composition (Q7) — reporté, sans impact sur le verrou n°1.
5. **Anti-cycle backend** : obligatoire (décision utilisateur §1) — à poser sur les mêmes 3 portes.

## 4. Verdict

- La règle **n ∈ ℕ\*** est **VALIDÉE** comme contrat de la composition produit (verrou utilisateur).
- Les constats ci-dessus (écart `'metre'`, décimaux acceptés au formulaire et au backend, absence d'anti-cycle backend) sont **signalés, non corrigés** — la correction relève du **lot dédié conditionnement** (voir §0), pas du Lot E.
- **Aucune modification de code avant l'ouverture du lot dédié** ; les 16 fichiers WT + 2 docs UX du chantier S11.3 restent intacts.

## 5. Audit des portes d'entrée du facteur (requis avant toute modification)

Vérification demandée : le type exact de `factor` du DTO/domain jusqu'au stockage JSON, et les chemins d'écriture alternatifs qui accepteraient `24.5`.

### 5.1 Chaîne de type du facteur (chemin live)

| Maillon | Type | Référence |
| --- | --- | --- |
| DTO requête `UnitConversionRuleRequest.factor` | `BigDecimal`, `@NotNull @Positive` (≥ 0 exclu, **pas d'entier**) | `dto/produit/UnitConversionRuleRequest.java:29-32` |
| DTO requête parent `UpdateProductUnitHierarchyRequest` | `List<UnitConversionRuleRequest>` | `dto/produit/UpdateProductUnitHierarchyRequest.java:26-28` |
| Domain `entities/stock/UnitConversionRule.factor` | `BigDecimal` | `entities/stock/UnitConversionRule.java:17` |
| Stockage | JSON `attributs.unitSystem.rules[].factor` (ObjectMapper, BigDecimal) | `ProductUnitHierarchy.toUnitSystemAttribute()` : `entities/stock/ProductUnitHierarchy.java:86-102` |
| Lecture | `BigDecimal` via `fromProductAttributes` | `entities/stock/ProductUnitHierarchy.java:42-58` |
| Réponse `UnitConversionRuleResponse.factor` | `BigDecimal` | `dto/produit/UnitConversionRuleResponse.java:29-30` |
| Frontend `product.model.ts` `factor` | `number` | `src/app/features/products/models/product.model.ts` |

→ **Tout le chemin live est `BigDecimal`** : le type ne bloque pas `24.5` (seule `@Positive` s'applique). Corriger `applyRequest()` seul ne suffirait pas : il faut couvrir toutes les portes d'écriture.

### 5.2 Portes d'écriture du facteur (analyse exhaustive)

| Porte | Endpoint | Chemin | Validation factor existante | Validation cycle existante |
| --- | --- | --- | --- | --- |
| **P1** | `PUT /{id}/unit-hierarchy` | `ProduitCommandService.updateUnitHierarchy` → `UnitHierarchyEngine.applyRequest` | `factor > 0` uniquement (`UnitHierarchyEngine.java:183-185`) — **décimal accepté** | **Aucune** (garde itérative `max(8, rules*6)` seulement) |
| **P2** | `POST /produits` | `createProduit` : attributs bruts du client passés tels quels | **Aucune** — `ProduitValidator.validateCompositeUnitSystemRules` ne vérifie ni le facteur ni le cycle (from ≠ to + baseUnit + unité de stock = baseUnit uniquement, `ProduitValidator.java:85-100`) | **Aucune** |
| **P3** | `PUT /produits/{id}` | `updateProduit` : remplacement total des attributs (`ProduitCommandService.java:139-142`) | **Aucune** (même validateur que P2) | **Aucune** |

- **Legacy** : table `unit_conversion_rules` (`UnitConversionRuleJpa.factor` = `Double` non contraint) — **aucun writer métier** (interfaces JPA uniquement ; alimentation par migrations/audit : `ProductUnitMigrationService`, `BaseUnitMigrationService`, `UnitAuditService`). Table `product_units` (`ProductUnitJpa`) : pas de champ facteur.
- **Pas de porte d'import produits** (aucun endpoint d'import JSON).
- **Frontend** : les règles ne sont envoyées que par `product-unit-config` (P1, via le service `updateUnitHierarchy`) ; le wizard ne remplit jamais `additionalUnits` (Q9) — mais le formulaire accepte les décimaux (`min=0.001 step=0.001`, `product-unit-config.component.ts:87`).

### 5.3 Conséquence pour le lot dédié

Le verrou ℕ* + anti-cycle doit être posé **aux 3 portes P1/P2/P3** (et non à `applyRequest` seul). Point de passage commun recommandé pour P2/P3 : `ProduitValidator.validateCompositeUnitSystemRules` (déjà invoqué sur les deux chemins) ; pour P1 : `UnitHierarchyEngine.applyRequest`. Le legacy reste hors périmètre (non écrit par l'API).

---

## 6. Ouverture du lot dédié conditionnement (validation utilisateur du cadrage)

**Statut** : cadrage **VERROUILLÉ** par l'utilisateur. Lot dédié, **hors Lot E** (discipline P-A4).

### 6.1 Périmètre verrouillé

- **Contrat ℕ\*** 🔒 : facteur entier strictement positif (`1`, `2`, `6`, `24`, `40` valides ; `0`, `0.5`, `2.5`, `24.5` refusés), aucune coercition par arrondi.
- **P1/P2/P3 convergent vers une même validation métier** — pas de durcissement isolé de `applyRequest()`.
- **Anti-cycle backend obligatoire sur les 3 portes** (le front ne doit jamais être la seule protection).
- **`BigDecimal` conservé sur le chemin live** : on n'utilise pas le changement de type pour imposer l'intégralité (entier = `stripTrailingZeros().scale() <= 0`).
- **Legacy hors périmètre** : `ProductUnitJpa` / `UnitConversionRuleJpa.factor = Double` n'est pas un chemin d'écriture métier → non corrigé.
- **Aucun arrondi** pour rendre un facteur décimal acceptable.

### 6.2 Ordre de validation commun (verrouillé, dans cet ordre)

```text
unitSystem
 ├─ baseUnit présente
 ├─ rules présentes et structurelles
 ├─ fromUnit / toUnit présents
 ├─ fromUnit != toUnit
 ├─ unités appartenant au référentiel autorisé
 ├─ factor != null
 ├─ factor > 0
 ├─ factor est entier
 ├─ aucune relation dupliquée
 └─ aucun cycle
```

Cas impossibles quelle que soit la porte (critère d'acceptation) :

```text
Produit A
Carton → Pièce = 24.5       ❌
Carton → Pièce = 0          ❌
Carton → Pièce = -2         ❌
Carton → Carton = 24        ❌
Carton → Pièce = 24
Pièce  → Carton = 1         ❌ cycle
```

### 6.3 Séquencement

```text
Lot dédié conditionnement → RECON ciblée (le présent §7) → implémentation minimale
→ tests backend + frontend + intégration → RECON post-lot → commit
→ reprise de l'ordre A → G (Lot E ADMIN/AGENT ensuite, sans absorption)
```

---

## 7. RECON d'implémentation (ciblée — aucun code avant validation de ce plan)

### 7.1 Constats

| # | Constat | Preuve |
| --- | --- | --- |
| R1 | **Aucun anti-cycle backend** : propagation itérative bornée (`maxIterations = max(8, rules*6)`), unités cycliques non résolues ; `UnitGraph.factorToBase` retombe sur `ONE` quand le nœud manque | `UnitHierarchyEngine.java`, `StockUnitConverter.java`, `entities/stock/UnitGraph.java:14-18` |
| R2 | **P1 accepte les décimaux** : `applyRequest` ne rejette que `factor <= 0` (`UnitHierarchyEngine.java:183-185`) ; DTO `@Positive` seul (`UnitConversionRuleRequest.java:29-32`) | confirmé §5.1 |
| R3 | **P2/P3 sans validation facteur/cycle** : `ProduitValidator.validateCompositeUnitSystemRules` ne vérifie ni facteur ni cycle (from ≠ to non vides → mode composé, baseUnit, stock=baseUnit, unitPricing) | `ProduitValidator.java:85-100` |
| R4 | **Filtrage silencieux à la lecture** : `fromProductAttributes.toPositiveBigDecimal` jette les facteurs ≤ 0 ; une règle invalide stockée par P2/P3 est **stockée puis ignorée** (données mortes, pas de rejet) | `ProductUnitHierarchy.java:50-53,141-154` |
| R5 | **`hasCompositeRules` partiel** : une seule règle `CARTON→CARTON=24` ne déclenche pas le mode composé → stockée telle quelle puis filtrée | `ProduitValidator.java:85-100` |
| R6 | **Référentiel unités existant mais inutilisé à l'écriture** : `UnitCode` (15 unités canoniques + alias, `normalizeToCode` lève `UnknownUnitException`) ; `UnitNormalizer.normalize` permissif (laisse `metre` non normalisé) | `entities/stock/UnitCode.java`, `utilities/UnitNormalizer.java:31-40` |
| R7 | **Pas de contrôle de doublons backend** : deux règles identiques (`carton→piece`) — la première gagne à la lecture, les suivantes stockées | `ProductUnitHierarchy.java:42-59` |
| R8 | **Deux chemins de validation divergents** : P2/P3 via `validateCompositeUnitSystemRules(Map)` ; P1 via `applyRequest(DTO)` + `validateHierarchyAgainstStock` | §5.2 |
| R9 | **Tests existants** : `UnitHierarchyEngineTest` (3 tests : conversion, vues, prix — aucun rejet) ; `ProduitControllerHttpTest` **aucun test unit-hierarchy** ; `UnitNormalizerTest`/`ProductJsonParserTest`/`StockUnitConverterTest` existants ; front `product-unit-config.component.spec.ts` (8 tests : doublon/même unité/cycle/chaîne/save — **aucun test entier**) | `src/test/...` |
| R10 | **`'metre'` proposé dans le wizard** (`product-create.page.ts:369`) sans alias `UnitCode` → échec `UnknownUnitException` à l'usage | §2 Q1/Q9 |

### 7.2 Conception cible (validation commune unique)

- **Point de passage unique** : `ProduitValidator` — nouvelle méthode cœur `validateUnitSystem(String baseUnit, List<UnitConversionRule> rules)` appliquant l'ordre verrouillé §6.2 (normalisation `UnitNormalizer` ; référentiel `UnitCode.fromAlias`/`normalizeToCode` ; entier via `stripTrailingZeros().scale() <= 0` — utilitaire existant `UnitNormalizer.hasFractionalPart` ; doublons sur `(fromUnit, toUnit)` ; cycle par parcours du graphe dirigé `from→to`).
- **P1** : `updateUnitHierarchy` (ou `applyRequest`) construit la hiérarchie puis appelle la validation commune, avant `validateHierarchyAgainstStock` ; `@Positive` du DTO conservé (ne remplace pas).
- **P2/P3** : `validateCompositeUnitSystemRules` parse `attributs.unitSystem.rules` (même forme que `fromProductAttributes`) → `List<UnitConversionRule>` → validation commune ; contrôle `unité de stock = baseUnit` conservé.
- **Front** : `product-unit-config` — facteur entier ≥ 1 (`step=1`, `min=1`, `Number.isInteger` avant submit) ; `'metre'` à retirer ou aligner (décision du lot, écart R10).
- **Sans changement de type** : `BigDecimal` reste partout ; aucun arrondi ajouté.

### 7.3 Plan de tests du lot

- **Backend unitaire** : `ProduitValidatorTest` (nouveau) — matrice complète : `24.5`, `0`, `-2`, `from==to`, cycle (`piece→carton` + `carton→piece`), doublon, unité inconnue, factor null, baseUnit absente, cas valides (40/24/1, 30/12/1, Packet→Pièce=1) ; `UnitHierarchyEngineTest` — ajouts : rejets P1 (décimal, cycle, doublon).
- **Backend HTTP** : `ProduitControllerHttpTest` — P1 400 sur `24.5`/cycle ; P2/P3 400 sur `attributs.unitSystem` invalides ; 200 sur config valide.
- **Front** : `product-unit-config.component.spec.ts` — facteur non entier rejeté (message explicite, i18n), facteur `1` accepté.
- **Intégration** : `ProduitServiceCrudIntegrationTest` — create/update avec `unitSystem` valide/invalide (aucune règle morte stockée).
- **RECON post-lot** : suite complète front + backend, build, i18n-check, état du WT préservé (16 fichiers + 2 docs UX intacts).

### 7.4 Ordre d'implémentation minimal (à n'exécuter qu'après validation du présent plan)

1. `ProduitValidator` : validation commune (`validateUnitSystem`).
2. P2/P3 : brancher dans `validateCompositeUnitSystemRules`.
3. P1 : brancher dans `updateUnitHierarchy` après `applyRequest`.
4. Front `product-unit-config` : contrainte entière ≥ 1.
5. Tests (matrice §7.3) → RECON post-lot → commit du lot (hors A→G).

> **Aucune ligne de code n'a été modifiée au cours de cette RECON.**

---

## 8. RECON post-lot (verdict)

**Implémenté et commité** (plan §7 validé GO utilisateur) :

| Élément | Réalisation | Preuve |
| --- | --- | --- |
| Validation commune | `ProduitValidator.validateUnitSystem(baseUnit, rules)` — ordre 10 étapes verrouillé (baseUnit, structure, from/to, from≠to, référentiel `UnitCode`, factor≠null, >0, entier `stripTrailingZeros().scale() ≤ 0`, doublons, cycle DFS) | `ProduitValidator.java` |
| P1 | `ProduitCommandService.updateUnitHierarchy` : appel après `applyRequest`, avant `validateHierarchyAgainstStock` (1 ligne, staging sélectif — hunks utilisateur `PRODUCT_SKU_ALREADY_EXISTS` exclus) | commit backend `f9ec175` |
| P2/P3 | `validateCompositeUnitSystemRules` strict : parse non filtrant (R4 — plus aucune règle morte stockée), `hasRules` compte toute règle même `from==to` (R5), rejets 400 | idem |
| Front | `product-unit-config` : `min=1 step=1`, `Number.isInteger(factor)` au save (message i18n existant `rules_invalid` — aucune clé ajoutée, JSON WT intacts) | commit frontend `f2df87a` |
| Matrice tests | 28 unitaires `ProduitValidatorTest` (9 cas × P1/P2/P3) + 5 intégration (`rien stocké` vérifié : `findBySku` vide après rejet) + 2 front (2.5 rejeté, factor 1 accepté) | — |

**Résultats** : backend **990/990** (dont 28 + 18), frontend **287/287**, build OK, i18n inchangée (375 clés / 0 manquante).

**Revalidation 2026-08-12 (cycle complet rejoué)** : suite backend re-exécutée `mvn test` → **Tests run: 990, Failures: 0, Errors: 0, Skipped: 18 — BUILD SUCCESS** (02:29) ; suite frontend complète (post lots E/F/G) → **351 SUCCESS, 0 échec** (dont `product-unit-config.component.spec` : rejet 2.5 → `rules_invalid`, factor 1 accepté) ; build production OK ; i18n `products.unit_config.rules_invalid` présente ×3 (aucune clé ajoutée au lot). Branchements re-vérifiés : `ProduitValidator.validateUnitSystem` (`ProduitValidator.java:54`), P2/P3 `ProduitCommandService.java:64,129`, P1 `:233`, front `product-unit-config.component.ts:88,434`. Le présent document rejoint l'historique (commit docs).

**Points restants (hors périmètre, documentés)** :
- R10 : option `'metre'` du wizard (`product-create.page.ts:369`) — valeur sans alias `UnitCode` ; un produit composé l'utilisant serait rejeté en P1/P2/P3 (comportement contractuel). Correctif UI différé (fichier WT du chantier S11.3, non touché).
- Q7 : snapshot du factorMap dans l'historique — décision de traçabilité séparée, non retenue dans ce lot.
- Legacy `ProductUnitJpa` / `UnitConversionRuleJpa.factor = Double` : non corrigé (hors chemin d'écriture métier).
- Backend : delta utilisateur non commité (28 fichiers) préservé intégralement en WT (hunks `ProduitCommandService` exclus du commit lot).
