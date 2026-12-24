# Warehouse Inventory Domain v2.0

> Spécification du domaine de gestion des emplacements de stock.

## Agrégats

### Aggregate Root : Warehouse

```
Warehouse
 ├── id: String
 ├── code: String (unique)
 ├── name: String
 ├── active: Boolean
 └── locations: List<StockLocation>
```

Règles :
- Un seul warehouse système par société (R1)
- Immuable après bootstrap (R2)
- Ses locations sont créées au setup (R3)

### Entity : StockLocation

```
StockLocation
 ├── id: String (UUID)
 ├── code: String (généré backend)
 ├── label: String
 ├── type: LocationType (système)
 ├── kind: LocationKind (choix utilisateur)
 ├── active: Boolean
 ├── displayOrder: Integer
 ├── parent: StockLocation (nullable)
 ├── warehouse: Warehouse
 └── children: List<StockLocation>
```

### Enums

```
LocationType { STORE, RESERVE, VEHICLE, CUSTOM }
LocationKind { ROOT, DEPARTMENT, STORAGE_AREA }
```

## Flux de création

### System Root (bootstrap)

```
SetupBootstrapService
  → LocationFactory.createSystemRoot(type, code, warehouse)
    → LocationCodePolicy.validateCodeForType(code, type)
    → StockLocationJpa (type, kind=ROOT, parent=null)
    → LocationHierarchyPolicy.validateForCreate(location, null)
    → Repository.save()
```

### User Location (frontend)

```
OrganizationTreePage
  → POST /api/admin/stock/locations {label, kind, parentCode}
    → StockLocationAdminService.createLocationFromCommand()
      → LocationFactory.createChild(parent, label, kind, warehouse)
        → valide parent non-null
        → valide kind != ROOT
        → valide label non-blank
        → génère code = parentCode + "_" + normalizedLabel
        → set type = CUSTOM
        → LocationHierarchyPolicy.validateForCreate(location, parent)
        → Repository.save()
```

## Invariants

| ID  | Règle                                              | Vérifié par                   |
| --- | -------------------------------------------------- | ----------------------------- |
| R1  | Une société possède un warehouse système            | SetupBootstrapService         |
| R2  | Le warehouse système est immuable                   | Architecture (pas d'API write)|
| R3  | Les locations système sont créées au bootstrap      | SetupBootstrapService         |
| R4  | Les utilisateurs créent uniquement DEPARTMENT/STORAGE_AREA | LocationFactory        |
| R5  | Aucun code n'est fourni par le frontend             | Contrat API                   |
| R6  | Les codes sont générés backend                      | LocationFactory               |
| R7  | Profondeur maximale = 2                             | LocationHierarchyPolicy       |
| R8  | Une location ne peut avoir qu'un parent du même warehouse | LocationFactory         |
| R9  | Pas de cycle hiérarchique                           | LocationHierarchyPolicy       |
| R10 | StockBalance est la source de vérité                | (P5)                          |
| R11 | Une location archivée ne reçoit plus de mouvement   | Services métier               |
| R12 | Toute création passe par LocationFactory            | Domain Safety Gate            |

## Domain Events (futur)

À implémenter :
- `LocationCreated` — après création dans LocationFactory
- `LocationArchived` — après archivage
- `LocationCodeGenerated` — après génération de code

## Presentation Helpers

### LocationDisplayHelper

- `toDisplayLabel(code)` → label lisible pour l'UI
- `replaceCodesByLabels(text)` → remplacement dans les notifications

Interdiction stricte d'utiliser ce helper dans :
- `LocationFactory`
- `LocationCodePolicy`
- `LocationHierarchyPolicy`
- Services de décision métier (StockBalanceService, TransferService)
