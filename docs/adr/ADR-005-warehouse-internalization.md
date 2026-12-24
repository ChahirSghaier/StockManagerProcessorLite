# ADR-005 : Warehouse comme Implémentation Interne Backend (Confinement Infrastructure & Modèle Location-First)

* **Statut** : Accepté / Validé
* **Date** : 2026-07-27
* **Contexte** : Migration Stock RC2 — Alignement du Domaine Métier SMP Lite

---

## Contexte et Problématique

Historiquement, l'application SMP Lite exposait le concept `Warehouse` (Entrepôt) au travers de ses API REST, ses DTOs, son interface utilisateur Angular et sa base de données. 

Cependant, le métier réel des commerçants utilisateurs de SMP Lite repose sur une organisation plus directe et intuitive :
- Un **Magasin** (`STORE`) comme emplacement principal de vente et de stock par défaut ;
- Des **Rayons** (`AISLE`) rattachés au Magasin ;
- Un **Domicile** (`HOME`) comme emplacement alternatif.

L'exposition de `Warehouse` comme pivot métier ajoutait une couche d'abstraction inutile et déconnectée des réalités opérationnelles.

---

## Décision d'Architecture

1. **Confinement de `Warehouse`** :
   Le concept `Warehouse` est désormais une **implémentation technique interne d'infrastructure backend**. Il est strictement confiné à la persistance (JPA, SQLite) et aux routines d'initialisation (`SetupBootstrapService`).
   Warehouse est rigoureusement confiné aux composants techniques nécessaires à la transition : JPA, persistance et bootstrap uniquement.
   **Aucune nouvelle dépendance métier ne peut être introduite.**
   
2. **Exclusion complète du Métier & Contrats Publics** :
   `Warehouse` ne fait plus partie :
   - Du vocabulaire métier ;
   - Des API REST publiques exposées ;
   - Des DTOs frontend et backend ;
   - De l'interface utilisateur Angular ;
   - Des fichiers de traduction i18n (`fr`, `en`, `ar`).

3. **Modèle universel `Location-First`** :
   Toutes les opérations fonctionnelles du domaine (Ventes, Achats, Réceptions, Retours, Transferts, Réservations, Inventaires) s'exécutent exclusivement via `locationCode`.

4. **Invariants du Domaine** :
   - Toute opération de stock cible obligatoirement un `locationCode`.
   - Les Rayons (`AISLE`) sont obligatoirement enfants d'un Magasin (`STORE`).
   - Le `MAGASIN` est l'emplacement principal créé automatiquement lors du Setup (1 seul emplacement racine `MAGASIN` actif).
   - Les transferts et réservations s'effectuent uniquement de `Location` à `Location`.

5. **Rôle de `DefaultLocationContextResolver`** :
   `DefaultLocationContextResolver` ne crée pas un nouvel emplacement. Il résout uniquement l'emplacement métier par défaut (`MAGASIN`) dans le contexte technique existant.
   ```
   SetupBootstrapService
           |
           v
   Création MAGASIN
           |
           v
   DefaultLocationContextResolver
           |
           v
   Résolution du MAGASIN actif
   ```

---

## Invariants Supplémentaires

### Invariant 6 — Unicité du Magasin
Une installation possède un seul emplacement racine `MAGASIN` actif.
Cela protège contre :
- création accidentelle de plusieurs magasins ;
- duplication du contexte stock ;
- incohérences POS.

### Invariant 7 — Warehouse confiné
Warehouse ne peut être référencé que depuis les packages suivants :
- `domain.entity` (entités JPA)
- `domain.jparepo` (repositories JPA)
- `services.database` (migration)
- `services.system` (résolveur technique)
- `domain.location` (LocationFactory, infrastructure de création)
- `inventory.acl` (adaptateur technique)

Toute nouvelle dépendance depuis un service métier (`services.facture`, `services.stock`, `services.produit`, `services.admin`) est interdite.

### Invariant 8 — LocationKind & LocationType Alignement (Audit S10)
- `LocationType.HOME` est la représentation canonique de l'emplacement Domicile (UI alias `DOMICILE`).
- `LocationKind.DEPARTMENT` est la représentation canonique d'un Rayon (subdivision organisationnelle du Magasin, visible client).
- `LocationKind.STORAGE_AREA` est la représentation d'une Zone de stockage (subdivision technique interne, réserve).
- L'unicité de `stock_locations.code` est garantie par un index SQL `UNIQUE` (`idx_stock_locations_code`).

### Invariant 9 — État canonique du Bootstrap (Audit S11)
Une installation neuve ou le déclenchement du bootstrap garantissent un état déterministe et idempotent.
L'état canonique initial est strictement le suivant :
- `MAGASIN` = `STORE / ROOT` sans enfants.
- `DOMICILE` = `HOME / ROOT` sans parent.
- **Aucun** emplacement métier `RAYON` (ou autre enfant) n'est créé automatiquement par le système.
- Les redémarrages successifs préservent cet état exact et interdisent la création de doublons (garanti par l'index `idx_stock_locations_code`).

---

## Architecture Guard

### Règles ArchUnit appliquées

```java
// Interdit : controllers public → Warehouse
noClasses().that().resideInAPackage("..controllers..")
    .and().doNotHaveAnnotation(Hidden.class)
    .should().dependOnClassesThat().haveSimpleNameContaining("Warehouse")

// Interdit : DTO REST → Warehouse
noClasses().that().resideInAPackage("..dto..")
    .should().dependOnClassesThat().haveSimpleNameContaining("Warehouse")

// Interdit : domain business services → Warehouse
noClasses().that().resideInAnyPackage("..services.facture..", "..services.stock..", "..services.produit..", "..services.admin..")
    .should().dependOnClassesThat().haveSimpleNameContaining("Warehouse")

// Autorisé uniquement : persistence, bootstrap, technical resolver
```

---

## Conséquences

- **Positif** : Simplification de l'expérience utilisateur et alignement parfait avec le vocabulaire du commerçant.
- **Positif** : Contrats d'API explicites et uniformes (`locationCode`).
- **Période de transition** : Les tables SQLite et entités JPA (`WarehouseJpa`) restent temporairement en place comme conteneur technique d'infrastructure sans impacter le domaine métier.
- **Dette technique documentée** : `SalesStockLocationResolver`, `StockLocationDashboardService`, `StockLocationAdminService` utilisent encore Warehouse — refactorisation planifiée en Option A.
- **Évolution future (Option A)** : Une fois le modèle stabilisé, la suppression physique de la table `warehouses` et des entités JPA sera exécutée dans une étape technique isolée et sans risque de régression métier.

## Résultat Attendu — Phase 1.5

À la fin de cette phase :

```
Le système possède un modèle métier Location-first.

Le commerçant raisonne en :
    MAGASIN
       ├── Rayon A
       ├── Rayon B

    DOMICILE

Le backend peut encore utiliser Warehouse temporairement,
mais aucun flux métier n'en dépend.
```

---

## Historique des Révisions

| Version | Date | Description |
|---------|------|-------------|
| 1.0 | 2026-07-27 | Version initiale — confinement Warehouse + modèle Location-first |
| 1.1 | 2026-07-28 | Ajout Invariant 6 (unicité magasin), Invariant 7 (confinement), rôle DefaultLocationContextResolver, règles ArchUnit, résultat attendu Phase 1.5 |
| 1.2 | 2026-08-04 | Correction des 6 écarts S10 (G1-G6) : `LocationType.HOME`, index unique DB `code`, validation hiérarchique sur `PATCH`, renommage `fromLocationCode`/`toLocationCode` |
| 1.3 | 2026-08-04 | Audit S11 — Implémentation Invariant 9 : État canonique au bootstrap (`MAGASIN` + `DOMICILE` sans enfants auto-créés) |
