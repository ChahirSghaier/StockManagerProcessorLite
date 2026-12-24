# SMP Architecture Handbook

Règles communes à tous les domaines. Ce document est la référence pour tout développement sur SMP Lite.

## 1. Conventions DDD

### 1.1 Bounded Contexts

| Context | Package | Database prefix | Owner |
|---|---|---|---|
| Warehouse & Inventory | `inventory/` | `stock_*`, `location_*` | Domain Architecture |
| Sales | `sales/` | `facture_*`, `vente_*` | Sales Domain |
| Purchasing | `purchasing/` | `achat_*`, `commande_*` | Purchasing Domain |
| POS | `pos/` | `session_*`, `caisse_*` | POS Domain |
| Customer | `customer/` | `client_*` | Customer Domain |
| Supplier | `supplier/` | `fournisseur_*` | Supplier Domain |

### 1.2 Aggregates

Tout aggregate doit :

- Avoir un ID unique (UUID string de préférence)
- Être chargé et persisté via un repository
- Être créé par une Factory dédiée (pas de `new Entity()` hors Factory)
- Publier des événements métier via `DomainEventPublisher`

### 1.3 Value Objects

Immutables, sans identité propre. Utilisés pour encapsuler des règles métier :

- `StockKey(productId, locationCode, unit)`
- `Money(amount, currency)`
- `Quantity(value, unit)`

### 1.4 Domain Events

Nommage : `{Aggregate}{Action}Event` (ex: `InventorySessionOpened`)

Chaque événement porte :

- `eventId` (UUID)
- `aggregateId`
- `timestamp`
- `payload` (données spécifiques)

## 2. Structure des packages

### Backend

```
domain/
    entity/         ← JPA entities (`*Jpa`)
    jparepo/        ← Spring Data repositories
    event/          ← Domain events
    exception/      ← Domain exceptions

services/
    {domain}/       ← Application services

inventory/
    domain/         ← Domain model (non-JPA)
        vo/         ← Value objects
        event/      ← Domain events
    internal/       ← Internal implementation
    acl/            ← Anti-corruption layer
    session/        ← Inventory sessions (P6)

dto/
    {domain}/       ← Request/Response DTOs

controllers/
    {domain}/       ← REST controllers

export/
    generator/      ← PDF/CSV generators

utilities/          ← Cross-cutting utilities
```

### Frontend

```
src/app/
    {domain}/
        pages/      ← Pages (routing)
        components/ ← UI components
        services/   ← HTTP services
        models/     ← TypeScript interfaces
        store/      ← State management (NgRx/ signals)
```

## 3. Règles des Aggregates Roots

### 3.1 Création

- `new Aggregate()` est interdit hors de la Factory
- La Factory est testée unitairement
- La Factory valide les invariants avant création

### 3.2 Mutation

- Toute mutation passe par une méthode métier nommée (`approve()`, `cancel()`, etc.)
- Pas de setters publics pour les champs métier
- Les événements sont émis APRÈS validation des invariants

### 3.3 Persistance

- Le Repository est l'interface exclusive de persistance
- `save()` émet les événements accumulés
- `findById()` retourne l'aggregat entièrement hydraté

## 4. Événements métier

### 4.1 Publication

```java
public class DomainEventPublisher {
    void publish(DomainEvent event);
    void publishAll(List<DomainEvent> events);
}
```

### 4.2 Souscription

Les event handlers sont dans le package `services/{domain}/handler/` :

```
services/
    inventory/
        handler/
            InventorySessionOpenedHandler.java
            InventorySessionApprovedHandler.java
```

### 4.3 Nomenclature

| Type | Format | Exemple |
|---|---|---|
| Événement | `{Aggregate}{PastTenseVerb}` | `InventorySessionOpened` |
| Commande | `{Aggregate}{ImperativeVerb}` | `OpenInventorySession` |
| Handler | `{Event}Handler` | `InventorySessionOpenedHandler` |

## 5. Règles de transaction

- Chaque opération métier est une transaction unique
- Les événements sont publiés APRÈS commit (transactional outbox pattern si nécessaire)
- `@Transactional` sur les services applicatifs, jamais sur les repositories
- Pas de transaction spanning multiple aggregates (eventual consistency)

## 6. Conventions API REST

### 6.1 Endpoints

```
POST   /{domain}/{resource}        → create
GET    /{domain}/{resource}        → list
GET    /{domain}/{resource}/{id}   → get
PUT    /{domain}/{resource}/{id}   → update
DELETE /{domain}/{resource}/{id}   → delete
POST   /{domain}/{resource}/{id}/{action} → action (state machine)
```

### 6.2 Pagination

```
GET /{resource}?page=0&size=20&sort=field,asc
```

### 6.3 Status codes

| Code | Usage |
|---|---|
| 200 | OK (GET, PUT) |
| 201 | Created (POST) |
| 204 | No Content (DELETE) |
| 400 | Bad Request (validation) |
| 404 | Not Found |
| 409 | Conflict (state machine) |
| 422 | Unprocessable Entity (business rule) |

### 6.4 Error format

```json
{
  "status": 422,
  "code": "SESSION_ALREADY_OPEN",
  "message": "Une session d'inventaire est déjà ouverte pour cet entrepôt",
  "details": { "sessionId": "abc-123" }
}
```

## 7. Conventions frontend

### 7.1 Pages vs Components

- Une **page** = une route Angular
- Un **composant** = réutilisable, embarqué dans une page

### 7.2 State management

- Les données critiques (stock, commandes) passent par un store NgRx ou signals
- Les données UI locales restent dans le composant
- Les actions utilisateur → service → store → UI update

### 7.3 i18n

- Tous les libellés passent par `translate` pipe ou directive
- Clés i18n : `{domain}.{resource}.{field}.{variant}`

## 8. Nomenclature des ADR

### 8.1 Convention

```
ADR-{numéro:03d}-{titre-kebab-case}.md
```

Exemple : `ADR-007-warehouse-inventory-model-v2.md`

### 8.2 Template

```markdown
# ADR-{numéro}: {Titre}

**Status:** {DRAFT | PROPOSED | APPROVED | FINAL | SUPERSEDED}
**Date:** {YYYY-MM-DD}
**Supersedes:** {ADR précédent (optionnel)}
**Author:** {Auteur}

## Contexte

## Décisions

### D{n} — {Titre de la décision}

## Conséquences

## Rétrocompatibilité
```

## 9. Stratégie de tests

| Type | Cible | Technologie |
|---|---|---|
| Unitaires | Domain model, Value Objects, Services | JUnit 5 + Mockito |
| Intégration | Repositories + JPA | Spring Boot Test + H2 |
| Contrat | API endpoints | `@WebMvcTest` + `MockMvc` |
| End-to-end | Parcours critiques (vente, transfert, inventaire) | Spring Boot Test + H2 |

- Les tests sont dans le même module, package miroir
- Nom : `{Classe}Test`
- Privilégier les assertions fluides (AssertJ)

## 10. Règles d'injection de dépendances

- Constructeur injection (`@RequiredArgsConstructor`)
- `@Autowired(required = false)` uniquement pour les dépendances optionnelles (guards, audit)
- Pas de `@Value` sur les champs métier
- Les services applicatifs ne dépendent que d'interfaces (ports), pas de l'infra directement

## 11. Interdictions

| Règle | Explication |
|---|---|
| `new Entity()` hors Factory | Violation de l'encapsulation DDD |
| Création implicite | Toute création est explicite via un service/commande |
| Dual-write | Une seule source de vérité par donnée |
| Setter public métier | Les mutations passent par des méthodes nommées |
| `@Transactional` dans les repositories | La transaction est gérée au niveau service |
| Dépendance circulaire entre services | Interdit — utiliser événements ou orchestrateur |
| Logique métier dans les contrôleurs | Les contrôleurs sont des coquilles vides |
| Logique métier dans les entités JPA | Les entités JPA = persistence model, pas domaine |
