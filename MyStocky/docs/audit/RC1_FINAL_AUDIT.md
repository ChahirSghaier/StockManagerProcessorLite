# Audit Final RC1 — Installation, Setup & Stock

Date : 2026-07-15  
Périmètre : Initialisation app → Setup wizard → Stock module  
Couverture : Backend (Java/Spring) + Frontend (Angular/Ionic)

---

## Résumé

| Domaine | Nb findings |
|---------|------------|
| 🔴 Critique | 8 |
| 🟡 Modéré | 12 |
| 🟢 Faible | 10 |
| ✅ Validé | 6 sections |

---

## 🔴 Critiques

### C1 — Aucune création automatique du schéma de base de données

**Fichier :** `backend: application.properties:35` — `spring.jpa.hibernate.ddl-auto=none`  
**Fichier :** `backend: db/migration/V1__initial_schema.sql` — fichier vide (0 octet)

**Problème :** Hibernate ne crée pas les tables (`ddl-auto=none`). Flyway n'est pas configuré (la migration V1 est vide). Les scripts `.js` MongoDB dans `db/migration/` sont des artefacts obsolètes.

**Conséquence :** Au premier lancement avec une base vierge, l'application échoue immédiatement avec `Table not found`. Aucun seed ni script SQL n'est exécuté. **L'application est actuellement impossible à démarrer sur une installation propre.**

**Solution :** Soit (a) activer `ddl-auto=update`, soit (b) ajouter le schéma SQL dans V1__initial_schema.sql, soit (c) utiliser `PlatformTransactionManager` + `DataSourceInitializer`.

---

### C2 — SetupCompletionFilter et LicenseEnforcementFilter sont du code mort

**Fichiers :**
- `backend: security/SetupCompletionFilter.java:14` — pas de `@Component`, pas enregistré
- `backend: security/LicenseEnforcementFilter.java:14` — pas de `@Component`, pas enregistré
- `backend: config/SecurityConfig.java:40-85` — aucun des deux filtres n'apparaît

**Problème :** Ces filtres ont été écrits pour :
1. Bloquer les endpoints non-setup tant que le wizard n'est pas terminé (`SetupCompletionFilter`)
2. Valider la licence via `X-Machine-Id` sur chaque requête (`LicenseEnforcementFilter`)

**Conséquence :** Aucun des deux mécanismes de sécurité n'est actif. Seuls les guards frontend protègent l'accès. Un appel API direct peut contourner la complétion du setup.

---

### C3 — Le guard setup ignore les erreurs backend

**Fichier :** `frontend: core/guards/setup.guard.ts:16`

```typescript
catchError(() => of(true))  // ← passe l'utilisateur même si backend injoignable
```

**Problème :** Quand le backend est injoignable ou retourne une erreur, le guard laisse passer l'utilisateur vers l'application au lieu de le rediriger vers `/setup`.

**Conséquence :** L'utilisateur arrive dans l'app avec un état indéfini → erreurs opaques, crashs.

---

### C4 — Mot de passe en clair dans localStorage

**Fichier :** `frontend: features/setup/pages/setup-wizard.page.ts:497`

```typescript
draft.adminPassword = this.adminPassword();  // plaintext!
```

**Problème :** Le brouillon de setup sauvegarde le mot de passe administrateur en clair dans localStorage. Toute extension ou script dans le même origin peut le lire.

---

### C5 — Endpoint POST /admin/stock/movements inexistant

**Fichier :** 
- `frontend: stock-movement.service.ts:36-41` — appelle `POST /admin/stock/movements`
- `backend:` — aucun contrôleur n'expose ce endpoint

**Problème :** La page d'entrée stock (`entry.page.ts`) appelle `movementStore.initializeStock()` qui envoie une requête vers `POST /api/admin/stock/movements`. Aucun contrôleur backend ne correspond.

**Conséquence :** Toutes les entrées de stock retournent 404. **Fonctionnalité cassée.**

---

### C6 — Auto-finalize contourne la licence (quick-finalize)

**Fichier :** `backend: controllers/SetupController.java:122-129`

```java
if (licenseKey == null || licenseKey.isBlank()) {
    licenseKey = "SMPL-QUICK-" + System.currentTimeMillis();
}
```

**Problème :** Le `POST /api/setup/quick-finalize` crée une fausse licence au lieu d'en exiger une valide. Ce n'est pas un bug de prod (utilisé pour le wizard rapide) mais c'est un contournement complet de la validation.

---

### C7 — SYSTÈME_IMMUTABLE_BOUND setté avant SYSTEM_INITIALIZED

**Fichier :** `backend: services/SetupBootstrapService.java:426-430`

```java
systemConfigService.saveConfig(SystemConfigKey.SYSTEM_IMMUTABLE_BOUND, "true");  // line 426
setupStateService.advanceStep();                                                  // line 428
systemConfigService.saveConfig(SystemConfigKey.SYSTEM_INITIALIZED, "true");       // line 430
```

**Problème :** Il y a une fenêtre entre la ligne 426 et 430 où le système est marqué `IMMUTABLE_BOUND` mais pas encore `INITIALIZED`. Si le process crash entre les deux, le système est dans un état irréversible : immutable mais pas initialisé.

---

### C8 — Double système de types d'emplacement (stale)

**Fichier :** `frontend: models/location.model.ts:1-30`  
**Déjà documenté dans STOCK_ALIGNMENT_AUDIT.md (C2)**

**Problème :** `location-tree.page.ts` utilise les anciens types (`WAREHOUSE/ZONE/SHELF/BIN` → `MAGASIN/RAYON/DOMICILE`) tandis que le backend attend les nouveaux (`STORE/AISLE/SHELF/RESERVE/HOME/VEHICLE/WAREHOUSE/CUSTOM`). Les maps de conversion sont obsolètes.

---

## 🟡 Modérés

### M1 — Aucun cache sur SystemConfigService

**Fichier :** `backend: services/SystemConfigService.java`

Chaque appel à `getConfig()` fait une requête SQLite. Pas de `@Cacheable`. Pour un appel appelé fréquemment (chaque requête HTTP), cela peut devenir un bottleneck.

### M2 — ensureDefaultWarehouse() jamais appelé dans le flux normal

**Fichier :** `backend: services/SetupBootstrapService.java:383-413`

La méthode `ensureDefaultWarehouse()` n'est appelée que par `autoAdvanceToLicense()` (voie express). Le flux normal du wizard (`executeLocationStep`) ne crée pas l'entrepôt par défaut. Si l'utilisateur passe par le wizard complet, aucun entrepôt ni emplacement MAGASIN n'est créé.

### M3 — Activation de licence silencieusement ignorée

**Fichier :** `backend: services/SetupBootstrapService.java:274-276`

```java
try {
    LicenseActivationResult result = licenseLifecycleService.activateLicense(request);
} catch (Exception e) {
    log.warn("License activation failed (non-fatal): {}", e.getMessage());
}
```

Si l'activation échoue, le warn log est le seul feedback. L'utilisateur voit son écran passer à l'étape suivante sans savoir que la licence n'est pas activée.

### M4 — @Valid manquant sur AdminTransferController

**Fichier :** `backend: controllers/AdminTransferController.java:25`

```java
public ResponseEntity<TransferResponse> transfer(@RequestBody TransferRequest request) {
```

Pas de `@Valid`. Les validations JSR-380 sur `TransferRequest` ne sont pas appliquées.

### M5 — Démarrage navigateur : pas de boucle de retry

**Fichier :** `frontend: app.component.ts:125-131`

En mode navigateur (non Electron), `checkCurrent()` est appelé UNE FOIS sans retry. Le splash se ferme au premier `NavigationEnd`. Si le backend est lent, l'utilisateur arrive sur une page blanche.

### M6 — Genre utilisateur hardcodé "MASCULIN"

**Fichier :** `backend: services/SetupBootstrapService.java:186`

```java
user.setGender("MASCULIN");
```

Le genre devrait venir de la requête ou être optionnel.

### M7 — customLabel accepté mais jamais appliqué à l'emplacement

**Fichier :** `backend: services/SetupBootstrapService.java:239`

`request.getCustomLabel()` n'est utilisé que dans le message d'audit. L'emplacement est toujours créé avec `locationType` comme label.

### M8 — Password en clair dans le brouillon + pas de validation de longueur au restore

**Fichier :** `frontend: setup-wizard.page.ts:497,504-522`

Le brouillon sauvegarde le password en clair. Au restore (`restoreDraft`), la longueur minimale de 6 caractères n'est pas re-vérifiée. Un brouillon corrompu pourrait passer.

### M9 — Licence guard : timeout 5s trop long + double vérification

**Fichier :** `frontend: license.guard.ts:12` + `desktop-shell.component.ts:318-331`

Le timeout de 5s peut faire passer des utilisateurs sur connexion lente. La double vérification (guard + shell) peut créer une boucle de redirection si les deux divergent.

### M10 — Page /setup accessible après complétion

**Fichier :** `frontend: app.routes.ts:15-16`

Aucun guard sur `/setup` et `/setup/company`. Un utilisateur authentifié peut revenir sur le wizard et potentiellement réinitialiser des paramètres.

### M11 — Aucun @ExceptionHandler dans les contrôleurs

**Fichier :** `SetupController.java`, `AdminTransferController.java`, etc.

Toutes les exceptions remontent au handler Spring par défaut → réponse 500 avec stack trace (ou corps vide si `server.error.include-stacktrace=never`).

### M12 — Démarrage setup sans vérification health initiale

**Fichier :** `frontend: setup-wizard.page.ts:361`

`ngOnInit()` est vide. Aucun appel initial à `BackendHealthService.check()`. Si l'utilisateur arrive directement sur `/setup` (bookmark), l'état health peut être `UNKNOWN` et les boutons désactivés sans message explicite.

---

## 🟢 Faibles

### W1 — Messages d'erreur en français hardcodés

**Fichiers :** `SecurityConfig.java:70,76`, `setup-wizard.page.ts:434,461,480`

Les messages 401/403 et les erreurs du wizard sont en dur en français au lieu d'utiliser des clés de traduction.

### W2 — Aucune distinction entre "clé absente" et "valeur vide" dans SystemConfigService

**Fichier :** `SystemConfigService.java:41-44`

`getConfig(key, defaultValue)` retourne la valeur par défaut dans les deux cas (clé absente OU valeur vide). Peut masquer des bugs.

### W3 — Les appels setup n'ont pas de timeout

**Fichier :** `frontend: setup-wizard.page.ts:411-483`

Si le backend ne répond pas, les requêtes HTTP restent pendantes indéfiniment. `loading` reste `true`. Utiliser `finalize` au lieu de `complete` + timeout sur les appels.

### W4 — Aucune réconciliation backend après restore du draft

**Fichier :** `frontend: setup-wizard.page.ts:504-522`

Si le brouillon dit "step 2" mais le backend est à l'étape 0 (reset DB), l'utilisateur est sur un mauvais step sans avertissement.

### W5 — Aucun guard multi-onglet sur le setup

L'utilisateur peut ouvrir deux onglets de setup en parallèle. Pas de mécanisme de verrouillage. Les états pourraient diverger.

### W6 — `/setup/company` route orpheline

**Fichier :** `frontend: app.routes.ts:19-21`

Charge le même composant que `/setup` mais sans paramètre de différenciation. Si l'utilisateur arrive sur cette URL, aucun step spécifique n'est affiché.

### W7 — Seeders bloqués par SAFE mode par défaut

**Fichier :** `AdminSeeder.java`, `ProduitSeeder.java`

Les seeders sont conditionnés par `mystocky.seed.default-users=true` (défaut: SAFE mode). Sur une installation propre, aucune donnée de démo n'est chargée.

### W8 — Draft ignore quota errors silencieusement

**Fichier :** `frontend: setup-wizard.page.ts:499-501`

```typescript
try { localStorage.setItem(DRAFT_KEY, JSON.stringify(draft)); } catch { /* silencieux */ }
```

Si localStorage est plein, l'utilisateur perd sa progression sans feedback.

### W9 — Clés de traduction manquantes dans `location_names`

**Déjà documenté dans STOCK_ALIGNMENT_AUDIT.md**  
Les clés `type_reserve_*`, `type_warehouse_*`, `type_vehicle_*` sont maintenant ajoutées (✅).

### W10 — NormalizeCode() sur-normalise (déjà documenté)

**Fichier :** `stock-utils.ts:66-72`

---

## ✅ Validé

| Domaine | Statut | Notes |
|---------|--------|-------|
| Build backend (Maven) | ✅ | Compile, pas d'erreur |
| Build Angular | ✅ | Compile, pas d'erreur |
| Packaging `.exe` | ✅ | Rapport précédent |
| Routes stock protégées | ✅ | `[welcomeGuard, setupGuard, authGuard, licenseGuard]` sur `/app` parent |
| Auth JWT | ✅ | Filtre présent, extraction token/role/userId OK |
| CORS | ✅ | `localhost:*`, `smp://*` OK pour l'écosystème |
| Wizard pas à pas fonctionnel | ✅ | 3 étapes, validation, brouillon, navigation |
| Splash screen diagnostic | ✅ | INIT → JRE → BACKEND → DATABASE, retry, close |
| Guard chain complète | ✅ | welcome → setup → auth → license → pack/role |
| Logging setup events | ✅ | IntentLog + step events |
| Idempotence ensureDefaultWarehouse | ✅ | `existsByCode("DEFAULT")` OK |
| Backend LocationType enum | ✅ | 8 types alignés frontend/backend |
| Normalisation code emplacement | ✅ | `trim().toUpperCase()` sans NFD |
| i18n location_types | ✅ | Nouvelles clés ajoutées (fr/en/ar) |
| Config page canArchive() | ✅ | Basé sur stock, pas mouvements |
| Pagination DB-side | ✅ | `findByLocationCodePaginated()` |

---

## Matrice de conformité RC1

| Exigence | Statut | Note |
|----------|--------|------|
| Installation propre fonctionnelle | ❌ C1 | Pas de schéma DB automatique |
| Wizard setup complet sans crash | ❌ C3, C5 | Guard bypass + endpoint manquant |
| Configuration société persistée | ✅ | CompanySettingsJpa OK |
| Création admin OK | ✅ | Avec hash password, audit |
| Création emplacement par défaut | ✅ | MAGASIN avec warehouse DEFAULT |
| Entrée/sortie stock OK | ❌ C5 | Endpoint /admin/stock/movements manquant |
| Transfert stock OK | ✅ | AdminTransferController + StockTransferService |
| Inventaire OK | ✅ | AdminInventoryController OK |
| Dashboard stock OK | ✅ | StockBalanceController OK |
| Arbre des emplacements OK | ❌ C8 | Types obsolètes dans tree page |
| Licence validation | ❌ C6, M3 | Quick-finalize bypass, activation silencieuse |
| Sécurité API | ❌ C2 | Filtres setup/license jamais exécutés |
| Réinstallation propre | ❌ | Non testé (DB schema manquant) |
| Internationalisation | ✅ | fr/en/ar, quelques hardcodings résiduels (W1) |

---

## Recommandations par priorité

### 🔴 À faire avant RC1

1. **Ajouter la création automatique du schéma DB** (`ddl-auto=update` ou V1.sql avec `spring.sql.init.mode=always`)
2. **Créer le endpoint `POST /admin/stock/movements`** dans un nouveau `AdminStockMovementController` ou rediriger `initializeStock` vers `PATCH /produits/{id}/stock`
3. **Corriger `setup.guard.ts`** — remplacer `catchError(() => of(true))` par une redirection vers `/setup`
4. **Enregistrer `SetupCompletionFilter`** dans la chaîne de filtres Spring Security
5. **Supprimer le mot de passe en clair du draft** — ne stocker qu'un flag "admin created"
6. **Verrouiller `SYSTEM_IMMUTABLE_BOUND`** après `SYSTEM_INITIALIZED` (swap lignes 426 et 430)
7. **Remplacer hardcoded "MAGASIN"** dans `autoAdvanceToLicense()` par la valeur configurée
8. **Appeler `ensureDefaultWarehouse()` dans le flux normal du wizard** (`executeLocationStep` ou après `executeAdminStep`)

### 🟡 À faire avant v1.0

1. Ajouter `@Valid` sur `AdminTransferController.transfer()`
2. Ajouter un cache sur `SystemConfigService` (Caffeine ou ConcurrentHashMap)
3. Remplacer les messages d'erreur français hardcodés par des clés i18n
4. Ajouter timeout HTTP sur les appels setup
5. Ajouter retry automatique sur échec step wizard
6. Aligner les types de `location.model.ts` avec le nouveau système
7. Ajouter `@ExceptionHandler` global ou dans les contrôleurs setup

### 🟢 Améliorations

1. Ajouter `finalize`/`timeout` sur les observables setup (remplacer `complete`)
2. Valider la longueur du password au restore du draft
3. Ajouter état "loading initial" sur la page setup
4. Bloquer `/setup` si déjà complété (vérification backend)
5. Vérifier compatibilité SQLite `DROP COLUMN` dans les migrations
