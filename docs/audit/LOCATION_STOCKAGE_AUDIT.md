# Audit Architectural — Module Localisation & Stockage

**Date** : 14 juillet 2026  
**Périmètre** : Entités, services backend, pages frontend, flux de mouvement, règles métier  
**Contexte** : RC-1, UX Freeze v1.0, pool-size=1

---

## 1. Résumé Exécutif

| Gravité | Nb | Thème |
|---------|----|-------|
| 🔴 Critique | 4 | Incohérence de vérité de stock, fuite mémoire, désynchronisation entité/catalogue, pagination non-bornée |
| 🟠 Majeur | 5 | Dualité des références, normalisation, calcul analytique côté client, archive condition, pool-size latent |
| 🟡 Mineur | 4 | Champs dépréciés, frontend pas à pas, seuil LOW_STOCK dupliqué, in-memory sorting |
| ⚪ Suggestion | 3 | Index manquant, cache default location, tests |

---

## 2. Problèmes Détectés

---

### 🔴 C1 — Triple vérité de stock (balance, distribution, projection)

**Fichiers** :
- `StockBalanceJpa.java` — `currentQuantity` par product+location
- `StockInfo.java` — `quantiteActuelle` + `quantitesParLocalisation` (JSON stock)
- `StockProjectionService.java` — projection rejouée depuis les mouvements
- `StockConsistencyChecker.java` — comparaison

**Description** : Trois sources distinctes de la quantité de stock coexistent :
1. `StockBalanceJpa.currentQuantity` (table `stock_balances`, une ligne par product+location)
2. `StockInfo.quantitesParLocalisation` (carte JSON intégrée au JSON du produit)
3. `StockProjectionService` (rejoue `StockMovementJpa` pour calculer les quantités attendues)

**Impact** : Toute écriture (`writeStockChange`) doit mettre à jour les trois sources. Si une seule échoue, l'écart est silencieux. Les rapports de cohérence (`StockConsistencyChecker`) existent mais ne sont pas exécutés en production (ils sont en mode log-only).

**Solution** : 
- Établir `StockBalanceJpa` comme source unique de vérité (SSoT) pour les quantités par location
- Éliminer la carte `quantitesParLocalisation` de `StockInfo` (migrer via script)
- Faire de `StockProjectionService` un watchdog passif (alerte si écart)
- Ajouter une contrainte DB `CHECK` sur `stock_balances.current_quantity >= 0` (sauf réservation)

---

### 🔴 C2 — Pagination in-memory (getMovementsByLocation)

**Fichier** : `StockQueryService.java:56-78`

```java
public Page<StockMovementCommand> getMovementsByLocation(..., Pageable pageable) {
    List<StockMovementJpa> all = new ArrayList<>();
    all.addAll(jpaStockMovementRepository.findByFromLocationCode(locationCode));
    all.addAll(jpaStockMovementRepository.findByToLocationCode(locationCode));
    // ... filter in memory
    return paginate(all, safePageable);
}
```

**Description** : Charge TOUS les mouvements liés à une location en mémoire (`List<StockMovementJpa>`) avant pagination. Pour une location très active (ex: MAGASIN avec 50 000+ mouvements), cela provoque une OOM ou un GC pause.

**Impact** : Dégradation progressive avec le volume. Sur pool-size=1 et DB SQLite, une requête qui charge 50 000 lignes bloque la connexion pendant plusieurs secondes → timeout 30s → erreur 500.

**Solution** :
- Remplacer par une seule requête JPQL avec `OR` sur `fromLocation.id` / `toLocation.id` (index existants `idx_movements_from_location`, `idx_movements_to_location`)
- Utiliser `Pageable` directement dans le `@Query` JPA
- Limiter `MAX_MOVEMENTS_FOR_LOCATION_STATS` (5000 déjà) mais l'utiliser aussi pour la pagination

---

### 🔴 C3 — Désynchronisation StockLocationJpa / StockLocationCatalog

**Fichiers** : 
- `StockLocationCatalog.java` — codes connus : `ENTREPOT_A`, `MAGASIN`, `DOMICILE`, plus `ENTREPOT_[B-Z]`
- `DefaultLocationResolver.java:82-98` — crée `MAGASIN-01` comme fallback
- `UiConfigService.java` — config par défaut = `[ENTREPOT_A]`

**Description** : Le `DefaultLocationResolver` peut créer automatiquement une entité `StockLocationJpa` avec code `MAGASIN-01`. Mais `StockLocationCatalog.normalizeCode("MAGASIN-01")` ne le reconnaît pas — il ne matche aucun pattern connu → renvoie `"MAGASIN-01"` tel quel. Par contre `StockLocationCatalog.ALIASES` mappe `MAGASIN` → `MAGASIN`. Donc `"MAGASIN"` et `"MAGASIN-01"` sont deux codes différents du point de vue du catalogue mais conceptuellement identiques.

**Impact** : 
- `StockMovementResponse.from()` appelle `StockLocationCatalog.normalizeCode()` sur les codes → peut retourner des codes inconsistants
- `replaceCodesByLabels()` ne remplace pas `MAGASIN-01` par "Magasin" (car le pattern `LOCATION_CODE_PATTERN` n'inclut pas le suffixe `-01`)
- L'UI peut afficher des codes bruts au lieu d'étiquettes compréhensibles

**Solution** :
- Soit ajouter `MAGASIN-01`, `MAGASIN-02`, etc. aux alias
- Soit modifier `DefaultLocationResolver` pour utiliser `MAGASIN` (sans suffixe) comme code par défaut
- Soit supprimer la création automatique de fallback (préférer un échec explicite si aucun emplacement actif)

---

### 🔴 C4 — Fuite mémoire possible sur buildLocationStatsByCode

**Fichier** : `StockLocationAdminService.java:501-511`

```java
private Map<String, LocationStats> buildLocationStatsByCode() {
    Map<String, LocationStats> statsByCode = new LinkedHashMap<>();
    aggregateProductStockLocations(statsByCode, jpaProductRepository.findByActifTrue());
    aggregateMovementLocations(statsByCode,
        stockMovementRepository.findAllByOrderByTimestampDesc(
            PageRequest.of(0, MAX_MOVEMENTS_FOR_LOCATION_STATS, ...)
        ).getContent()
    );
    return statsByCode;
}
```

**Description** : Cette méthode est appelée à chaque `listActiveLocations()`. Elle charge TOUS les produits actifs (potentiellement des milliers) et TOUS leurs stocks JSON, puis TOUS les 5000 mouvements récents. Le parsing JSON (`productJsonParser.parseStock`) pour chaque produit est coûteux.

**Impact** : En production avec 10 000+ produits, chaque appel à la liste des emplacements consomme ~500ms-2s et charge des Mo de données JSON en heap.

**Solution** :
- Implémenter un cache court (TTL 60s) pour les stats de location
- Ou mieux : ajouter une table `location_stats` matérialisée, mise à jour via événements `StockMovementEvent`
- Utiliser des agrégations SQL (`SUM`, `COUNT`) au lieu de tout charger en mémoire

---

### 🟠 M5 — Dualité des références de localisation dans StockMovementJpa

**Fichier** : `StockMovementJpa.java`

```java
// FK vers StockLocationJpa
@ManyToOne @JoinColumn(name = "from_location_id") StockLocationJpa fromLocation;
@ManyToOne @JoinColumn(name = "to_location_id") StockLocationJpa toLocation;

// @Deprecated — codes string dérivés
@Deprecated public String getLocalisationSource() { ... getCode(); }
@Deprecated public String getLocalisationDestination() { ... getCode(); }
```

**Description** : Le flux complet (écriture dans `StockWriteService`, lecture dans `StockQueryService`, DTO `StockMovementResponse`, rapports) utilise encore les méthodes dépréciées pour les codes. La `StockMovementCommand` (DTO de transfert) utilise des `String localisationSource/Destination`. Rien n'utilise les entités `fromLocation`/`toLocation` FK.

**Impact** : Les FK `from_location_id`/`to_location_id` sont stockées en base mais jamais lues via l'entité relation. Si la table `stock_locations` est modifiée (archivage, rename), les FK pointent vers des enregistrements orphelins. La jointure est perdue.

**Solution** :
- Faire migrer `StockMovementCommand` pour utiliser `fromLocationId`/`toLocationId` (UUID) au lieu de codes string
- Supprimer les méthodes `@Deprecated` après migration
- Ajouter une requête de vérification des FK orphelines

---

### 🟠 M6 — Normalisation incohérente entre frontend et backend

**Fichiers** :
- Frontend : `stock-location-config.page.ts:455-463` — `normalizeLocationCode()` avec NFD+regex
- Backend : `StockLocationCatalog.normalizeCode()` — NFD+regex+ALIASES

**Description** : Le frontend a sa propre logique de normalisation (dans le template et la page component) qui NE correspond PAS exactement à celle du backend. Notamment :
- Le frontend n'a pas d'`ALIASES` map (WAREHOUSE_A → ENTREPOT_A, etc.)
- Le frontend normalise pour l'affichage mais pas via `StockLocationCatalog.toDisplayLabel()`

**Impact** : La sélection de `currentLocation()` (trouver l'emplacement par code) peut échouer silencieusement si les normalisations divergent.

**Solution** :
- Exposer les codes normalisés directement depuis l'API (backend renvoie déjà des codes normalisés dans `listActiveLocations`)
- Le frontend ne devrait JAMAIS re-normaliser — faire confiance aux codes envoyés par le backend
- Supprimer `normalizeLocationCode()` du frontend

---

### 🟠 M7 — Calcul analytique côté client (performance + incohérence)

**Fichier** : `stock-location-detail.page.ts:392-413` — `analytics` computed signal

**Description** : La page de détail recalcule `purchaseValue`, `saleValue`, `marginPotential`, `missingRefs` pour TOUS les produits de l'emplacement à chaque changement de signal. Ce calcul parcourt toute la liste des produits (potentiellement 200+) et appelle `productPurchaseValue()` et `productSaleValue()` qui sont O(n) sur les références.

**Impact** : 
- Recalcul à chaque rafraîchissement de filtre, pagination, tri
- Doublon avec la logique serveur dans `StockLocationDashboardService`

**Solution** :
- Déplacer ce calcul côté serveur (endpoint `/api/admin/stock/locations/{code}/analytics`)
- Conserver un résumé allégé côté client pour l'affichage instantané (cache le temps du chargement)

---

### 🟠 M8 — Condition d'archivage divergente (frontend vs backend)

**Fichiers** :
- Frontend : `stock-location-config.page.ts:377-381` — `canArchive()` : `configured && totalQuantity <= 0 && movementCount <= 0`
- Backend : `StockLocationAdminService.java:169-188` — `archiveConfiguredLocation()` : `isActive(stats) || hasAnyMovement`

**Description** : Le backend vérifie aussi `hasAnyMovement` via `countByFromLocationCodeOrToLocationCode`, mais le frontend vérifie uniquement `movementCount` (un sous-ensemble). De plus :
- `isActive(stats)` vérifie `quantityByBaseUnit > 0 || productCount > 0 || movementCount > 0`
- Le frontend vérifie `totalQuantity <= 0` mais le backend vérifie `quantityByBaseUnit`
- Ces deux métriques peuvent diverger si les unités de base diffèrent

**Impact** : 
- Le bouton "Archiver" peut être affiché alors que le backend le refuse (mauvaise UX)
- Le bouton peut être masqué alors que l'archivage est possible

**Solution** :
- Centraliser la règle d'archivage derrière un endpoint `GET /api/admin/stock/locations/{code}/archive-check`
- Le frontend appelle cet endpoint pour décider l'affichage du bouton

---

### 🟠 M9 — Pool-size=1 latent (connection leak sur requêtes lentes)

**Description** : `hikari.maximum-pool-size=1` protège contre `SQLITE_BUSY_SNAPSHOT` mais expose à un `Connection is not available, request timed out after 30000ms` si une transaction dépasse 30s. Les requêtes `getMovementsByLocation` (chargement en mémoire) et `buildLocationStatsByCode` (parsing JSON) peuvent prendre >5s, pendant lesquelles toute autre requête est bloquée.

Ce n'est pas un bug du module Location per se, mais les patterns d'accès aux données de ce module rendent le problème plus probable.

**Impact immédiat** : Le timeout 30s a été observé en production (logs utilisateur).

**Solution** :
- Requêtes optimisées (voir C2, C4) pour réduire le temps par transaction en dessous de 1s
- Augmenter `spring.datasource.hikari.connection-timeout=60000` (60s) pour les cas exceptionnels
- Déplacer les opérations lourdes (buildLocationStatsByCode) vers des requêtes asynchrones

---

### 🟡 m10 — Champ `active` ambigu (Booléen vs Calculé)

**Fichiers** :
- `StockLocationJpa.active` — `Boolean` en base
- `StockLocationActiveResponse.active` — `isActive(stats)` calculé

**Description** : Le champ `active` dans la réponse n'est PAS le `active` de l'entité JPA. C'est un calcul basé sur la présence de stock ou mouvement. Si l'entité a `active=false` (désactivé manuellement) mais a encore du stock, `isActive()` retourne `true` (car `hasPositiveQuantityByUnit`). La réponse dit `"active": true` alors que l'entité est désactivée.

**Impact** : Confusion métier : un emplacement désactivé mais avec stock apparaît "actif". Impossible de savoir via l'API si l'emplacement est activement utilisé ou hérite de stock résiduel.

**Solution** :
- Renommer le champ calculé en `hasStock` ou `inUse`
- Exposer séparément `active` (entité) et `hasStock` (calculé)

---

### 🟡 m11 — Seuil LOW_STOCK dupliqué

**Fichiers** :
- `StockLocationDashboardService.java:25` — `LOW_STOCK_THRESHOLD = 10.0`
- Frontend (probablement) — `alertStock` sur le produit

**Description** : Le seuil de "stock faible" est défini en dur (10.0) dans `StockLocationDashboardService` et probablement aussi dans les produits. Si le seuil métier change, un seul côté est mis à jour.

**Solution** :
- Centraliser le seuil dans une configuration (table `app_settings` ou `application.properties`)
- L'exposer via une API config pour que le frontend l'utilise

---

### 🟡 m12 — `listLocationProductQuantities` itère tous les produits

**Fichier** : `StockLocationAdminService.java:190-240`

```java
List<ProductJpa> products = jpaProductRepository.findByActifTrue();
for (ProductJpa product : products) {
    appendLocationProductRows(rows, product, locationCode);
}
```

**Description** : Pour chaque appel paginé à la liste des produits d'un emplacement, la méthode charge TOUS les produits actifs (peut-être 10 000+) puis pour chacun :
1. Parse le JSON stock (`productJsonParser.parseStock`)
2. Normalise la distribution
3. Applique les filtres et tri
4. Ne garde que la page demandée

**Impact** : Impossible d'utiliser pour une location avec 5000+ produits. Le garbage collector souffre.

**Solution** :
- Ajouter une table de jonction `product_location_quantities` matérialisée
- Ou utiliser une requête JPQL avec `LIKE` sur le JSON stock (si PostgreSQL, `jsonb`)
- Ou ajouter un cache des `StockLocationProductQuantityResponse` par location

---

### 🟡 m13 — In-Memory sorting + filter sur listLocationProductQuantities

**Fichier** : `StockLocationAdminService.java:230-237`

**Description** : Le tri et le filtrage sont effectués en mémoire après chargement de tous les produits. Aucune délégation à la base de données. Même problème que C12 mais amplifié : le tri est O(n log n) sur tous les produits, pas seulement ceux de l'emplacement.

**Solution** : Même que C12 (table matérialisée ou requête JPQL dédiée).

---

### ⚪ s14 — Index manquant sur `fromLocation.code` / `toLocation.code`

**Fichier** : `JpaStockMovementRepository.java`

**Description** : Les requêtes `findByFromLocationCode()` et `findByToLocationCode()` cherchent par code string, mais les index existants sont sur `from_location_id` et `to_location_id` (FK). Aucun index n'existe sur les colonnes de code via la table de jointure.

**Solution** : Ajouter `@Index(name = "idx_movements_from_code", columnList = "from_location_code")` si une colonne de code existe, ou forcer les requêtes à utiliser les FK.

---

### ⚪ s15 — Cache `DefaultLocationResolver` non invalidé sur crash

**Fichier** : `DefaultLocationResolver.java:27` — `cachedDefaultCode`

**Description** : Le cache est invalidé via des événements Spring (`LocationCreatedEvent`, `LocationArchivedEvent`, `LocationUpdatedEvent`). Si l'application crash avant la publication d'un événement (ex: exception dans un listener), le cache reste obsolète.

**Solution** : Ajouter un TTL (5 minutes) au cache comme fallback d'invalidation.

---

### ⚪ s16 — Localisation dans les notifications

**Fichier** : `NotificationService.java:165`

```java
String formattedMessage = StockLocationCatalog.replaceCodesByLabels(message);
```

**Description** : Les notifications remplacent les codes par des labels FR (`"Magasin"`, `"Entrepot A"`). Si la langue de l'utilisateur est EN ou AR, le message contient du français.

**Solution** : L'internationalisation des notifications dépasse le périmètre RC-1. À planifier pour v1.1.

---

## 3. Diagramme de Flux — Mouvement de Stock

```
[Frontend] → StockMovementCreateRequest (locationSource/Destination = code string)
   ↓
[StockLifecycleCommandService] → StockMovementCommand (localisationSource/Destination = code string)
   ↓
[StockWriteService.writeStockChange()] → StockMovementJpa (fromLocation/toLocation = FK entity)
   ↓                                     → StockBalanceService.applyDelta()
   ↓                                       → StockBalanceJpa.currentQuantity
[StockQueryService] → StockMovementCommand (localisationSource/Destination = String via @Deprecated)
   ↓
[StockMovementResponse] → normalizeCode() appliqué
   ↓
[Frontend] affiche les codes/labels
```

**Problème** : Les codes string transitent partout, les FK JPA ne sont presque jamais utilisées pour la lecture.

---

## 4. Diagramme de Flux — Liste des Emplacements

```
[GET /api/admin/stock/locations/active]
   ↓
[StockLocationAdminService.listActiveLocations()]
   ↓
[UiConfigService.getConfiguredStockLocationCodes()] → [ENTREPOT_A, ...]
   ↓
[buildLocationStatsByCode()]
   ↓
  ├─ aggregateProductStockLocations() → parcourt TOUS les produits → parseStock JSON
  └─ aggregateMovementLocations() → charge 5000 mouvements récents
   ↓
[Fusion configuredCodes + statsByCode keys]
   ↓
[StockLocationActiveResponse] (code, label, totalQuantity, productCount, movementCount, configured, active)
```

---

## 5. Diagramme de Classes Simplifié

```
┌──────────────────┐       ┌───────────────────────┐
│  WarehouseJpa     │1──N→ │  StockLocationJpa      │
│  - code (String)  │       │  - code (String)       │
│  - name (String)  │       │  - label (String)      │
│  - active (Bool)  │       │  - type (String)       │
│  - defaultLocation│       │  - active (Boolean)    │
└──────────────────┘       │  - displayOrder        │
                           │  - warehouse → FK      │
┌──────────────────┐       │  - parent → self FK    │
│  StockBalanceJpa  │       └───────┬───────────────┘
│  - product → FK   │N────1┘       │parent
│  - location → FK  │               │
│  - currentQty     │               │1
│  - reservedQty    │       ┌───────┴───────────────┐
└──────────────────┘       │  StockMovementJpa       │
                           │  - fromLocation → FK    │
┌──────────────────┐       │  - toLocation → FK      │
│  StockInfo (JSON) │       │  - type (IN/OUT/...)   │
│  - quantiteActuelle│      │  - quantite             │
│  - quantitesPar-   │      │  - referenceId          │
│    Localisation    │      │  - idempotencyKey       │
└──────────────────┘       └───────────────────────┘
```

---

## 6. Plan de Correction (Prioritaire)

| Priorité | Issue | Effort | Dépendances |
|----------|-------|--------|-------------|
| 🔴 | C2 + C4 — Pagination in-memory + stats loading | 3j | Aucune |
| 🔴 | C1 — SSoT StockBalance (migration + suppression JSON distribution) | 5j | Plan de migration |
| 🔴 | C3 — Désynchronisation MAGASIN-01 / MAGASIN | 0.5j | Aucune |
| 🟠 | M9 — Pool-size=1 timeout (optimisation + timeout) | 2j | C2 |
| 🟠 | M5 — Migration FK fromLocation/toLocation | 3j | Plan de migration |
| 🟠 | M6 — Normalisation frontend/backend incohérente | 0.5j | Aucune |
| 🟠 | M8 — Condition d'archivage centralisée | 1j | Aucune |
| 🟡 | M10 — Champ `active` renommé en `hasStock` | 0.5j | Aucune |
| 🟡 | C12 — Itération de tous les produits | 3j | Aucune |

**Total estimé** : 18.5 jours-homme

---

## 7. Recommandations Immédiates (RC-1 Blocker)

1. **Fix C2** — Remplacer `getMovementsByLocation()` par une requête JPQL paginée (évite le timeout 30s)
2. **Fix C3** — Changer `DefaultLocationResolver` pour utiliser `"MAGASIN"` au lieu de `"MAGASIN-01"` (cohérence catalogue)
3. **Fix M9** — Augmenter `connection-timeout=60000` en attendant l'optimisation des requêtes
4. **Fix site M6** — Supprimer la re-normalisation dans le frontend (utiliser les codes normalisés du backend)
