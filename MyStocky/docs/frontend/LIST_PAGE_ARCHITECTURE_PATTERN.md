# A5.1/A5.2 — List Query Pattern

## Contexte

Phase A5 (Functional Completion & UX Alignment) vise à rendre l'application
**enterprise-ready**. L'audit A5.1 a révélé que **0 page sur 88 utilise la
pagination backend** (pourtant supportée via `Pageable`/`Page<T>`) et que
seulement **6 pages ont une recherche**.

`InvoiceHistoryPage` est une exception partielle : sa pagination est déjà
serveur, mais sa **recherche est locale** (`visibleInvoices()` computed filter).
Le vrai travail est une **convergence vers un Query Pattern unifié** :
recherche + filtres + pagination + tri centralisés dans la façade.

---

## 1. État des lieux

### Architecture actuelle (ex: InvoiceHistoryPage)

```
InvoiceHistoryPage
  │  appelle: facade.load(page, pageSize, filter)
  │  lit: facade.invoices(), facade.loading()
  │  pagination: <div class="pager"> inline
  │  search: computed(visibleInvoices) — client-side
  │
  ▼
InvoiceFacadeService
  │  signaux: invoices[], loading, error, totalElements, page, pageSize
  │  load(page, pageSize, filter: InvoiceListFilter)
  │
  ▼
InvoiceRepository
  │  GET /factures?page=&pageSize=&statut=&dateFrom=&dateTo=...
  │
  ▼
Backend (Page<T> déjà compatible)
```

### Problèmes

| Problème | Impact |
|---|---|
| `visibleInvoices()` filtre local | Recherche non globale : page 1 filtre 20 lignes, ignore page 2+ |
| Pagination inline dupliquée | Divergence entre pages |
| Pas de `query` state dans la façade | Chaque page reconstruit les paramètres |
| Backend sans `?search=` | Impossible de déléguer la recherche |

---

## 2. Contrats partagés

### 2.1 PagedResponse (existe déjà)

`src/app/core/models/paged-response.model.ts` :

```typescript
export interface PagedResponse<T> {
  content: T[];
  page: number;
  pageSize: number;
  totalElements: number;
  totalPages: number;
  hasNext: boolean;
  hasPrevious: boolean;
}
```

### 2.2 ListQuery (générique, avec sort)

`src/app/core/models/list-query.model.ts` :

```typescript
export interface ListQuery {
  page: number;
  pageSize: number;
  search?: string;
  sort?: string;
  direction?: 'ASC' | 'DESC';
}
```

### 2.3 InvoiceListQuery (extension domaine)

`src/app/features/invoices/models/invoice-list-query.model.ts` :

```typescript
import { ListQuery } from '../../../core/models/list-query.model';

export interface InvoiceListQuery extends ListQuery {
  statut?: string;
  type?: string;
  nature?: string;
  source?: string;
  dateFrom?: string;
  dateTo?: string;
}
```

**Règle :** Chaque domaine étend `ListQuery`. Ne jamais utiliser `ListQuery`
directement dans une façade métier.

### 2.4 BusinessSearchToolbarComponent (créé)

```typescript
<app-business-search-toolbar
  [searchTerm]="search"
  [totalElements]="facade.totalElements()"
  [totalPages]="facade.totalPages()"
  [page]="facade.page()"
  [pageSize]="facade.pageSize()"
  [placeholder]="'invoices.history.search_ph' | translate"
  (searchChange)="onSearch($event)"
  (pageChange)="changePage($event)"
/>
```

| Fait | Pas fait |
|---|---|
| Input debounced (250ms) | Appel HTTP |
| Clear button | Pagination |
| Compteur de résultats | Transformation métier |
| Intègre SmpPaginationComponent | |

### 2.5 SmpPaginationComponent (créé)

```typescript
<app-smp-pagination
  [page]="page"
  [totalPages]="totalPages"
  [totalElements]="totalElements"
  [pageSize]="pageSize"
  (pageChange)="changePage($event)"
/>
```

---

## 3. Pattern cible — Facade avec Query State

### 3.1 Architecture

```
Page
  │
  │  facade.updateQuery({ search: term, page: 0 })
  │  facade.reload()
  │
  ▼
InvoiceFacadeService
  │
  │  query: Signal<InvoiceListQuery>     ← source de vérité
  │  invoices: Signal<InvoiceSummary[]>
  │  loading: Signal<boolean>
  │  error: Signal<string | null>
  │  totalElements: Signal<number>
  │  totalPages: Signal<number>
  │  page: Signal<number>                = computed(() => query().page)
  │  pageSize: Signal<number>            = computed(() => query().pageSize)
  │
  │  updateQuery(partial: Partial<InvoiceListQuery>): void
  │  reload(): void
  │
  ▼
InvoiceRepository
  │  list(query: InvoiceListQuery): Observable<PagedResponse<InvoiceSummary>>
  │
  ▼
Backend GET /factures?page=&pageSize=&search=&sort=&direction=&statut=&...
```

### 3.2 Facade — Détail du contrat

```typescript
@Injectable({ providedIn: 'root' })
export class InvoiceFacadeService {
  private readonly state = signal<InvoiceListQuery>({
    page: 0,
    pageSize: 20,
  });

  // Exposé en lecture seule
  readonly query = this.state.asReadonly();
  readonly invoices = signal<InvoiceSummary[]>([]);
  readonly loading = signal(false);
  readonly error = signal<string | null>(null);
  readonly totalElements = signal(0);
  readonly totalPages = signal(0);
  readonly page = computed(() => this.query().page);
  readonly pageSize = computed(() => this.query().pageSize);

  updateQuery(partial: Partial<InvoiceListQuery>): void {
    this.state.update((current) => ({ ...current, ...partial }));
  }

  reload(): void {
    const query = this.state();
    this.loading.set(true);
    this.error.set(null);
    this.repository.list(query).subscribe({
      next: (page) => {
        this.invoices.set(page.content);
        this.totalElements.set(page.totalElements);
        this.totalPages.set(page.totalPages);
        this.loading.set(false);
      },
      error: (err) => {
        this.error.set(err?.message ?? 'Error loading invoices');
        this.loading.set(false);
      },
    });
  }
}
```

### 3.3 Utilisation dans la page

```typescript
onSearch(term: string): void {
  this.facade.updateQuery({ search: term, page: 0 });
  this.facade.reload();
}

changePage(page: number): void {
  this.facade.updateQuery({ page });
  this.facade.reload();
}

onFilterChange(statut: string): void {
  this.facade.updateQuery({ statut, page: 0 });
  this.facade.reload();
}
```

**Avantages :**
- La façade est la source de vérité de l'état de la liste
- `updateQuery()` accepte un partial — on ne reconstruit jamais l'objet complet
- `reload()` réutilise le query actuel — parfait après delete, create, update
- Les appels à la page sont minimaux et uniformes

---

## 4. Backend — Contrat partagé

### 4.1 Mapping Angular → Spring

```
ListQuery Angular
  │
  │  HttpParams { page, pageSize, search, sort, direction, ...filters }
  │
  ▼
Spring Controller
  │
  │  @RequestParam page, pageSize, search, sort, direction
  │  + filters métier
  │
  ▼
Pageable.from(query)
  │
  ▼
Repository.search(criteria, Pageable)
```

### 4.2 Endpoint cible

```http
GET /api/factures?page=0&pageSize=20&search=dupont&sort=dateFacture&direction=DESC&statut=PAYEE
```

La sérialisation `ListQuery → HttpParams` est dans le repository, pas dans la page.

---

## 5. Stratégie visibleInvoices()

**Tant que le backend ne supporte pas `?search=`, `visibleInvoices()` reste
en place** comme filet de sécurité.

Quand `GET /factures?search=` sera disponible et testé :

```
visibleInvoices()
  ↓
supprimé

facade.invoices()   ← devient la source unique
```

---

## 6. Plan d'implémentation

### A5.6.1 — Modèles + Facade Query State

- Créer `core/models/list-query.model.ts` (avec `sort`, `direction`)
- Créer `features/invoices/models/invoice-list-query.model.ts`
- Modifier `InvoiceFacadeService` :
  - Ajouter `state` signal + `query` asReadonly()
  - Ajouter `updateQuery(partial)` + `reload()`
  - Modifier `load()` → utilise `reload()` ou déprécier
- Modifier `InvoiceRepository.list()` → accepte `InvoiceListQuery`

### A5.6.2 — Intégration SearchToolbar

- Modifier `InvoiceHistoryPage` :
  - Ajouter `<app-business-search-toolbar>`
  - `onSearch()` → `updateQuery({ search, page: 0 }); reload()`
  - `changePage()` → `updateQuery({ page }); reload()`
  - Remplacer `<div class="pager">` inline
- **Ne pas supprimer `visibleInvoices()`** (backup jusqu'au backend search)

### A5.6.3 — Backend search endpoint

- Ajouter `?search=` à `GET /factures`
- Critères : numéro facture, client, fournisseur
- Tests : search by number, by customer, pagination preserved, filters preserved
- Une fois validé : supprimer `visibleInvoices()`

---

## 7. Ordre de migration

| Vague | Page | Domaine |
|---|---|---|
| **1 (POC)** | InvoiceHistory | Invoices |
| **2** | InvoiceDrafts | Invoices |
| **2** | ProductsShell | Products |
| **3** | TransferList | Stock |
| **3** | ReceivingList | Stock |
| **3** | ReturnList | Stock |
| **3** | ReservationList | Stock |
| **4** | ServiceExecutionList | Stock |
| **4** | UsersManagement | Admin |

Chaque vague ne commence qu'après validation complète de la précédente.

---

## 8. Règles de codage

1. **Toute liste DOIT utiliser `BusinessSearchToolbar`**
2. **La façade est la source de vérité** de l'état de la liste (`query` signal)
3. **`updateQuery(partial)` + `reload()`** — pas de `load(args...)` dispersé
4. **`ListQuery` est partagé** (core/models), étendu par domaine
5. **`sort` et `direction` sont prévus** dans le contrat même si pas utilisés
6. **La recherche remet la page à 0**
7. **Le composant page ne gère jamais** debounce, subject, pagination state
8. **Chaque commit** = 1 étape, avec tests
9. **`visibleInvoices()` supprimé** uniquement quand backend `search=` confirmé

---

## 9. Références

| Fichier | Rôle |
|---|---|
| `shared/ui/smp-pagination.component.ts` | Composant pagination |
| `shared/business-search/business-search-toolbar.component.ts` | Composant recherche + pagination |
| `core/models/paged-response.model.ts` | `PagedResponse<T>` existant |
| `core/models/list-query.model.ts` | `ListQuery` (à créer A5.6.1) |
| `features/invoices/models/invoice-list-query.model.ts` | `InvoiceListQuery` (à créer A5.6.1) |
| `features/invoices/services/invoice-facade.service.ts` | Facade cible du POC |
| `features/invoices/pages/invoice-history.page.ts` | Page cible du POC |
| `docs/release/FUNCTIONAL_COMPLETION_MATRIX.md` | Matrice d'audit |
