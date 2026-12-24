# PagedResponse Contract v1.0

## Purpose

Standard contract for all interactive list endpoints. Every list endpoint that serves an interactive UI page MUST return `PagedResponse<T>`.

## JSON Contract

```json
{
  "content": [],
  "page": 0,
  "pageSize": 20,
  "totalElements": 0,
  "totalPages": 0,
  "hasNext": false,
  "hasPrevious": false
}
```

### Field rules

| Field | Type | Rule |
|---|---|---|
| `content` | `T[]` | Current page data only. Never contains the full dataset. |
| `page` | `number` | Zero-based index. Must equal the requested page after backend validation. |
| `pageSize` | `number` | Requested page size after backend validation (may differ from request if capped). |
| `totalElements` | `number` | Global count *after* filters are applied, *before* pagination. |
| `totalPages` | `number` | Calculated by backend as `ceil(totalElements / pageSize)`. |
| `hasNext` | `boolean` | Backend-calculated. `true` when `page < totalPages - 1`. |
| `hasPrevious` | `boolean` | Backend-calculated. `true` when `page > 0`. |

## Standard Query Parameters (wire format)

Every interactive list endpoint accepts these query parameters:

| Parameter | Type | Default | Description |
|---|---|---|---|
| `page` | `int` | `0` | Zero-based page index |
| `pageSize` | `int` | `20` | Items per page (backend may cap) |
| `search` | `string` | — | Free-text search term |
| `sortBy` | `string` | `dateCreation` | Field name to sort by |
| `sortOrder` | `string` | `DESC` | Sort direction: `ASC` or `DESC` |
| `*` | varies | — | Domain-specific filters (status, category, date range, etc.) |

Domain-specific filters are passed as additional query parameters and handled per-endpoint. There is no generic filter DSL.

## ListQuery contract (frontend)

### Base interface

```typescript
export interface ListQuery {
  page: number;
  pageSize: number;
  search?: string;
  sort?: string;
  direction?: 'ASC' | 'DESC';
}

export interface PagedResponse<T> {
  content: T[];
  page: number;
  pageSize: number;
  totalElements: number;
  totalPages: number;
  hasNext: boolean;
  hasPrevious: boolean;
}

export const EMPTY_PAGE: PagedResponse<never> = {
  content: [], page: 0, pageSize: 20,
  totalElements: 0, totalPages: 0,
  hasNext: false, hasPrevious: false
};
```

### Domain-specific queries

Each feature extends `ListQuery` with its own filter fields:

```typescript
export interface InvoiceListQuery extends ListQuery {
  status?: string;
  startDate?: string;
  endDate?: string;
}
```

### QueryParamsBuilder

The `QueryParamsBuilder.from()` utility converts a `ListQuery` to `HttpParams`:

```typescript
QueryParamsBuilder.from(query, { status: 'PAID', startDate: '2024-01-01' })
// Produces: ?page=0&pageSize=20&sortBy=dateCreation&sortOrder=DESC&status=PAID&startDate=2024-01-01
```

Rules:
- `page` → `page` (int)
- `pageSize` → `pageSize` (int)
- `search` → `search` (string)
- `sort` → `sortBy` (defaults to `dateCreation`)
- `direction` → `sortOrder` (defaults to `DESC`)
- Extras are appended verbatim; values that are `null`, `undefined`, `''`, or `'all'` are skipped.

## Java backend

### PagedResponse DTO

```java
@Data @NoArgsConstructor @AllArgsConstructor @Builder
public class PagedResponse<T> implements Serializable {
    private List<T> content;
    private Integer page;
    private Integer pageSize;
    private Long totalElements;
    private Integer totalPages;
    private Boolean hasNext;
    private Boolean hasPrevious;

    public static <T> PagedResponse<T> from(Page<T> page) {
        return PagedResponse.<T>builder()
                .content(page.getContent())
                .page(page.getNumber())
                .pageSize(page.getSize())
                .totalElements(page.getTotalElements())
                .totalPages(page.getTotalPages())
                .hasNext(page.hasNext())
                .hasPrevious(page.hasPrevious())
                .build();
    }
}
```

### Controller pattern

```java
@GetMapping
public ResponseEntity<PagedResponse<CustomerResponse>> list(
        @RequestParam(defaultValue = "0") int page,
        @RequestParam(defaultValue = "20") int pageSize,
        @RequestParam(defaultValue = "dateCreation") String sortBy,
        @RequestParam(defaultValue = "DESC") String sortOrder
) {
    Pageable pageable = PageRequest.of(page, pageSize, Sort.by(Sort.Direction.fromString(sortOrder), sortBy));
    Page<CustomerJpa> page = repository.findAll(pageable);
    return ResponseEntity.ok(PagedResponse.from(page.map(mapper::toDto)));
}
```

### Service pattern

```java
public PagedResponse<CustomerResponse> listAllPaged(int page, int pageSize, String sortBy, String sortOrder) {
    Pageable pageable = sanitizePageable(PageRequest.of(page, pageSize, Sort.by(Sort.Direction.fromString(sortOrder), sortBy)));
    Page<CustomerJpa> page = repository.findAll(pageable);
    return PagedResponse.from(page.map(customerMapper::toResponse));
}
```

## Backend rules

| Rule | Verdict |
|---|---|
| `Page<T>` via `findAll(Pageable)` | ✅ Allowed |
| `PagedResponse.from(page)` wrapper | ✅ Allowed |
| DTO projection with `@Query` | ✅ Allowed (preferred for performance) |
| `List<T>` for interactive list endpoints | ❌ Forbidden (A5-R4) |
| Entity pagination without explicit `ORDER BY` | ❌ Forbidden |
| In-memory pagination of full dataset | ⚠️ Acceptable only when JPA `Pageable` is not feasible (categories, linked invoices, product-health) — document the reason |

## Frontend rules

### Repository

```typescript
listByQuery(query: ListQuery): Observable<PagedResponse<CustomerResponse>>
```

### Store

```typescript
readonly queryState = signal<ListQuery>({ page: 0, pageSize: 20 });

updateQuery(partial: Partial<ListQuery>): void {
  this.queryState.update(q => ({ ...q, ...partial }));
  this.load();
}

load(): void {
  this.service.listByQuery(this.queryState()).subscribe(page => {
    this.content.set(page.content);
    this.page.set(page.page);
    this.totalElements.set(page.totalElements);
  });
}
```

### Template

```html
<app-paginator
  [page]="store.page()"
  [pageSize]="store.pageSize()"
  [totalElements]="store.totalElements()"
  (pageChange)="store.updateQuery({ page: $event })"
/>
```

### Forbidden patterns

| Pattern | Reason | Rule |
|---|---|---|
| `as Customer[]` on HTTP response | Masks contract mismatch | A5-R1 |
| `slice()` on server-paginated results | Breaks pagination contract | A5-R1 |
| Local filtering of server responses | Pagination ignores filter state | A5-R1 |
| `forkJoin` of multiple unpaginated requests | Loads full dataset in memory | Performance |

## Repository migration checklist

When migrating a controller to `PagedResponse`:

1. Change controller return type from `List<T>` / `ResponseEntity<List<T>>` to `PagedResponse<T>` / `ResponseEntity<PagedResponse<T>>`
2. Add standard query params (`page`, `pageSize`, `sortBy`, `sortOrder`)
3. Create domain-specific `*ListQuery extends ListQuery` on the frontend
4. Update frontend repository method to return `Observable<PagedResponse<T>>`
5. Update store/service to extract `.content` and update pagination signals
6. Remove any local `slice()` or frontend-only pagination
7. Verify pagination state is driven by `updateQuery()` + `reload()`
8. Run `npm run arch:check` to confirm A5-R4 passes

## Exceptions (A5-R4 whitelist)

The following endpoints are exempt from the `PagedResponse` requirement. Each is classified by impact category.

### P1 — Analytics (bounded by `limit` or `months`)

| File | Line | Endpoint | Reason |
|---|---|---|---|
| `DashboardController.java` | 101 | Settlement priorities | Top-N bounded |
| `DashboardController.java` | 127 | Product profitability | Top-N bounded |
| `DashboardController.java` | 143 | Rotation stock | Top-N bounded |
| `DashboardController.java` | 152 | Dead stock | Dataset bounded by nature |
| `PricingAnalyticsController.java` | 34 | Divergent products | Top-N bounded |
| `PricingAnalyticsController.java` | 41 | Divergent services | Top-N bounded |
| `ServiceRevenueController.java` | 33 | Top services | Top-N bounded |
| `ServiceRevenueController.java` | 41 | Revenue trend | Limited by months |
| `ProduitController.java` | 249 | Recent activity | Time-bounded |
| `StockBalanceController.java` | 32 | Per-location summary | Bounded by location count |

### P2 — Lookups (dropdowns, trees)

| File | Line | Endpoint | Reason |
|---|---|---|---|
| `AdminStockLocationController.java` | 48 | Location tree | Tree structure |
| `AdminStockLocationController.java` | 86 | Active locations | Dropdown |
| `AgentStockLocationController.java` | 34 | Location tree agent | Tree structure |
| `AgentStockLocationController.java` | 41 | Active locations agent | Dropdown |
| `CategorieController.java` | 107 | All categories | Dropdown |
| `ProduitImageController.java` | 59 | Product images | Entity images |

### P3 — Technical / internal

| File | Line | Endpoint | Reason |
|---|---|---|---|
| `CacheStatsController.java` | 25 | Cache stats | Internal diagnostic |
| `ProduitController.java` | 244 | Stock movements legacy | Legacy compatibility |

### Whitelist maintenance

To add a new exception, edit `A5_R4_EXEMPTIONS` in `tools/architecture-check/a5-rules.ts` with the format `FileName.java:LineNumber` and add an entry in the tables above. Exceptions must have a valid reason (P1/P2/P3).

## Governance

- The A5 architecture rules (`npm run arch:check`) enforce the contract automatically.
- `A5_R4_EXEMPTIONS` in `tools/architecture-check/a5-rules.ts` is the single source of truth for exceptions.
- This document must be updated when exceptions change.
- The D1 audit (`docs/release/A5_DUAL_RETURN_AUDIT.md`) confirms frontend-backend alignment for all migrated endpoints.
- Any new interactive list endpoint MUST return `PagedResponse<T>`. PRs introducing `List<T>` for list endpoints will be rejected.
