# F6.1 — Frontend Inventory Sessions — Mapping v1

> Audit document: maps the backend P6.1 Inventory Sessions API to the Angular frontend.
> Created: 2026-07-17 | Phase: F6.1.1

---

## 1. Architecture Decision

**Two viable approaches per existing precedent:**

| Approach | Structure | Routes | Precedent |
|---|---|---|---|
| **A — Inside existing `features/stock/`** | `stock/pages/inventory-session/`, `stock/services/` extend existing files | `/app/stock/inventory/*` | `organization/`, `inventory-count/`, `transfer/` |
| **B — New feature module `features/inventory-sessions/`** | Self-contained with own routes, models, services, store | `/app/inventory-sessions/*` | `invoices/`, `products/`, `causal/` |

**Recommendation: Approach A** (inside `features/stock/`) because:
- Inventory Sessions are a Stock sub-domain (same nav parent)
- Reuses `@models`, `@services`, `@stores` path aliases
- Shares `stock-intent.factory.ts` for intents
- Consistent with Organization (location tree) under Stock
- Routes stay `/app/stock/inventory/*`, matching the nav tree

---

## 2. REST API Contract Audit

### 2.1 Endpoints InventorySessionController

| Method | Path | Backend Param | Response | Status |
|---|---|---|---|---|
| `POST` | `/api/admin/inventory/sessions` | `@RequestBody CreateInventorySessionRequest` | `InventorySessionResponse` | 201 |
| `POST` | `/api/admin/inventory/sessions/{id}/open` | `@PathVariable UUID id` | `InventorySessionResponse` | 200 |
| `POST` | `/api/admin/inventory/sessions/count` | `@RequestBody RecordCountRequest` | `InventorySessionResponse` | 200 |
| `POST` | `/api/admin/inventory/sessions/{id}/submit` | `@PathVariable UUID id` | `InventorySessionResponse` | 200 |
| `POST` | `/api/admin/inventory/sessions/{id}/approve` | `@PathVariable UUID id` | `InventorySessionResponse` | 200 |
| `POST` | `/api/admin/inventory/sessions/{id}/cancel` | `@RequestBody CancelSessionRequest` | `InventorySessionResponse` | 200 |
| `GET` | `/api/admin/inventory/sessions/{id}` | `@PathVariable UUID id` | `InventorySessionResponse` | 200 |
| `GET` | `/api/admin/inventory/sessions` | `@RequestParam(required=false) InventoryScope scope` | `List<InventorySessionResponse>` | 200 |

Backend base URL pattern: `this.api.url('/admin/inventory/sessions')` via `ApiUrlService`.

### 2.2 DTOs (aligned with backend)

**`CreateInventorySessionRequest`:**
```typescript
export interface CreateInventorySessionRequest {
  scope: InventoryScope;
  locationCode?: string;  // required when scope = LOCATION
}
```

**`RecordCountRequest` (called from Counting page):**
```typescript
export interface RecordCountRequest {
  sessionId: string;
  lineId: string;
  countedQuantity: number;
}
```

**`CancelSessionRequest`:**
```typescript
export interface CancelSessionRequest {
  reason?: string;
}
```

### 2.3 Response shape

**`InventorySessionResponse`** (backend `record`):
```typescript
export interface InventorySessionResponse {
  id: string;
  sessionNumber: string;
  status: InventorySessionStatus;
  scope: InventoryScope;
  locationCode?: string;
  warehouseCode: string;
  lines: InventorySessionLineResponse[];
  totalExpectedQuantity: number;
  totalCountedQuantity: number;
  totalDifference: number;
  createdAt: string;      // ISO-8601
  openedAt?: string;
  countedAt?: string;
  reviewedAt?: string;
  approvedAt?: string;
  cancelledAt?: string;
  cancelReason?: string;
  createdBy: string;
}

export interface InventorySessionLineResponse {
  id: string;
  productId: string;
  sku: string;
  label: string;
  unit: string;
  expectedQuantity: number;
  countedQuantity: number | null;
  difference: number | null;
}
```

---

## 3. TypeScript Models

### 3.1 Enums

```typescript
// File: features/stock/models/inventory-session.model.ts

export enum InventorySessionStatus {
  DRAFT = 'DRAFT',
  OPEN = 'OPEN',
  COUNTING = 'COUNTING',
  REVIEW = 'REVIEW',
  APPROVED = 'APPROVED',
  CANCELLED = 'CANCELLED',
}

export enum InventoryScope {
  FULL = 'FULL',
  LOCATION = 'LOCATION',
}
```

### 3.2 Interfaces

```typescript
// Same file

export interface InventorySessionResponse { /* see 2.3 */ }

export interface InventorySessionLineResponse { /* see 2.3 */ }

export interface CreateInventorySessionRequest {
  scope: InventoryScope;
  locationCode?: string;
}

export interface RecordCountRequest {
  sessionId: string;
  lineId: string;
  countedQuantity: number;
}

export interface CancelSessionRequest {
  reason?: string;
}
```

### 3.3 UI-specific types (not from backend)

```typescript
// Store-level types
export interface InventorySessionFilters {
  status?: InventorySessionStatus;
  scope?: InventoryScope;
  dateFrom?: string;
  dateTo?: string;
}

export interface InventorySessionPagination {
  page: number;
  size: number;
  total: number;
}

export interface InventorySessionStatistics {
  totalSessions: number;
  draftCount: number;
  openCount: number;
  countingCount: number;
  approvedCount: number;
  cancelledCount: number;
}
```

---

## 4. REST Service

Pattern: `@Injectable({providedIn:'root'})`, `inject(HttpClient)`, `inject(ApiUrlService)`, returns `Observable<T>`.

```typescript
// File: features/stock/services/inventory-session.service.ts

@Injectable({ providedIn: 'root' })
export class InventorySessionService {
  private readonly http = inject(HttpClient);
  private readonly api = inject(ApiUrlService);

  create(request: CreateInventorySessionRequest): Observable<InventorySessionResponse> {
    return this.http.post<InventorySessionResponse>(
      this.api.url('/admin/inventory/sessions'), request,
    );
  }

  open(id: string): Observable<InventorySessionResponse> {
    return this.http.post<InventorySessionResponse>(
      this.api.url(`/admin/inventory/sessions/${encodeURIComponent(id)}/open`), {},
    );
  }

  recordCount(request: RecordCountRequest): Observable<InventorySessionResponse> {
    return this.http.post<InventorySessionResponse>(
      this.api.url('/admin/inventory/sessions/count'), request,
    );
  }

  submit(id: string): Observable<InventorySessionResponse> {
    return this.http.post<InventorySessionResponse>(
      this.api.url(`/admin/inventory/sessions/${encodeURIComponent(id)}/submit`), {},
    );
  }

  approve(id: string): Observable<InventorySessionResponse> {
    return this.http.post<InventorySessionResponse>(
      this.api.url(`/admin/inventory/sessions/${encodeURIComponent(id)}/approve`), {},
    );
  }

  cancel(id: string, reason?: string): Observable<InventorySessionResponse> {
    return this.http.post<InventorySessionResponse>(
      this.api.url(`/admin/inventory/sessions/${encodeURIComponent(id)}/cancel`),
      { reason } as CancelSessionRequest,
    );
  }

  getById(id: string): Observable<InventorySessionResponse> {
    return this.http.get<InventorySessionResponse>(
      this.api.url(`/admin/inventory/sessions/${encodeURIComponent(id)}`),
    );
  }

  list(scope?: InventoryScope): Observable<InventorySessionResponse[]> {
    let params = new HttpParams();
    if (scope) params = params.set('scope', scope);
    return this.http.get<InventorySessionResponse[]>(
      this.api.url('/admin/inventory/sessions'), { params },
    );
  }
}
```

No business logic — pure HTTP.

---

## 5. Repository

Optional: only if admin→agent fallback or pagination mapping is needed.

Current backend returns `List<InventorySessionResponse>` directly (no Spring Page), so no pagination mapping is needed yet. Skip repository in v1; add if GET /sessions grows pagination later.

---

## 6. Store (Signals)

Pattern: `@Injectable({providedIn:'root'})`, `signal<T>()` fields, `inject(Service)`, `inject(DestroyRef)`, `takeUntilDestroyed()`.

```typescript
// File: features/stock/stores/inventory-session.store.ts

@Injectable({ providedIn: 'root' })
export class InventorySessionStore {
  private readonly service = inject(InventorySessionService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly toast = inject(ToastService);
  private readonly translate = inject(TranslateService);

  // State signals
  readonly sessions = signal<InventorySessionResponse[]>([]);
  readonly selectedSession = signal<InventorySessionResponse | null>(null);
  readonly loading = signal(false);
  readonly saving = signal(false);
  readonly error = signal<string | null>(null);

  // UI state
  readonly filters = signal<InventorySessionFilters>({});
  readonly pagination = signal<InventorySessionPagination>({ page: 0, size: 20, total: 0 });
  readonly statistics = signal<InventorySessionStatistics | null>(null);

  // Derived
  readonly filteredSessions = computed(() => {
    const f = this.filters();
    let list = this.sessions();
    if (f.status) list = list.filter(s => s.status === f.status);
    if (f.scope) list = list.filter(s => s.scope === f.scope);
    return list;
  });

  // Actions
  load(): void {
    this.loading.set(true);
    this.error.set(null);
    this.service.list(this.filters().scope).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (list) => { this.sessions.set(list); this.loading.set(false); },
      error: (err) => { this.error.set(this.parseError(err, 'Failed to load sessions')); this.loading.set(false); },
    });
  }

  loadById(id: string): void {
    this.loading.set(true);
    this.error.set(null);
    this.service.getById(id).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (session) => { this.selectedSession.set(session); this.loading.set(false); },
      error: (err) => { this.error.set(this.parseError(err, 'Failed to load session')); this.loading.set(false); },
    });
  }

  create(request: CreateInventorySessionRequest): Observable<InventorySessionResponse> | null {
    this.saving.set(true);
    const result = this.service.create(request).pipe(
      takeUntilDestroyed(this.destroyRef),
      tap({
        next: (session) => {
          this.sessions.update(list => [...list, session]);
          this.saving.set(false);
          this.toast.success(this.translate.instant('inventory.session.created_msg', { num: session.sessionNumber }));
        },
        error: (err) => {
          this.saving.set(false);
          this.toast.error(this.translate.instant('inventory.session.create_error'));
        },
      }),
    );
    return result;
  }

  open(id: string): void {
    this.saving.set(true);
    this.service.open(id).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (session) => { this.selectedSession.set(session); this.saving.set(false); this.refresh(); },
      error: (err) => { this.saving.set(false); this.toast.error(this.parseError(err, 'Open failed')); },
    });
  }

  recordCount(request: RecordCountRequest): void {
    this.saving.set(true);
    this.service.recordCount(request).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (session) => { this.selectedSession.set(session); this.saving.set(false); },
      error: (err) => { this.saving.set(false); this.toast.error(this.parseError(err, 'Count failed')); },
    });
  }

  submit(id: string): void {
    this.saving.set(true);
    this.service.submit(id).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (session) => { this.selectedSession.set(session); this.saving.set(false); this.refresh(); },
      error: (err) => { this.saving.set(false); this.toast.error(this.parseError(err, 'Submit failed')); },
    });
  }

  approve(id: string): void {
    this.saving.set(true);
    this.service.approve(id).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (session) => { this.selectedSession.set(session); this.saving.set(false); this.refresh(); },
      error: (err) => { this.saving.set(false); this.toast.error(this.parseError(err, 'Approve failed')); },
    });
  }

  cancel(id: string, reason?: string): void {
    this.saving.set(true);
    this.service.cancel(id, reason).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (session) => { this.selectedSession.set(session); this.saving.set(false); this.refresh(); },
      error: (err) => { this.saving.set(false); this.toast.error(this.parseError(err, 'Cancel failed')); },
    });
  }

  refresh(): void {
    this.load();
  }

  private parseError(err: unknown, fallback: string): string {
    if (err instanceof HttpErrorResponse && err.error?.message) return err.error.message;
    return fallback;
  }
}
```

---

## 7. Routes

### 7.1 Add to `features/stock/stock.routes.ts`

```typescript
{
  path: 'inventory',
  canActivate: [roleGuard(['ADMIN', 'AGENT'])],
  children: [
    {
      path: '',
      loadComponent: () => import('./pages/inventory-session-list/inventory-session-list.page')
        .then(m => m.InventorySessionListPage),
    },
    {
      path: 'new',
      canActivate: [roleGuard(['ADMIN'])],
      loadComponent: () => import('./pages/inventory-session-create/inventory-session-create.page')
        .then(m => m.InventorySessionCreatePage),
    },
    {
      path: ':id',
      loadComponent: () => import('./pages/inventory-session-detail/inventory-session-detail.page')
        .then(m => m.InventorySessionDetailPage),
    },
    {
      path: ':id/count',
      canActivate: [roleGuard(['ADMIN', 'AGENT'])],
      loadComponent: () => import('./pages/inventory-session-count/inventory-session-count.page')
        .then(m => m.InventorySessionCountPage),
    },
    {
      path: ':id/review',
      canActivate: [roleGuard(['ADMIN'])],
      loadComponent: () => import('./pages/inventory-session-review/inventory-session-review.page')
        .then(m => m.InventorySessionReviewPage),
    },
  ],
},
```

### 7.2 Route aliases (optional, for UX)

```typescript
{ path: 'inventory-sessions', redirectTo: 'inventory' },  // in stock.routes.ts
```

---

## 8. Navigation

### 8.1 Add to `core/navigation/navigation.config.ts`

Under `ADMIN_NAV` stock children (after `nav.stock_counts`):

```typescript
{ labelKey: 'nav.stock_inventory_sessions', route: '/app/stock/inventory', icon: 'IS', roles: ['ADMIN', 'AGENT'] },
```

Under `AGENT_NAV`, the stock entry currently has no children — add:

```typescript
{
  labelKey: 'nav.stock', route: '/app/stock/dashboard', icon: 'ST', roles: ['AGENT'],
  children: [
    { labelKey: 'nav.stock_inventory_sessions', route: '/app/stock/inventory', icon: 'IS', roles: ['AGENT'] },
  ],
},
```

### 8.2 NavItem icons

Use short icon codes; propose `IS` for Inventory Sessions. Must be added to the icon set.

### 8.3 Nav keys to add in `assets/i18n/en.json`

```json
"nav": {
  "stock_inventory_sessions": "Inventory Sessions",
  "stock_inventory_sessions_desc": "Count, review and approve inventory sessions"
}
```

---

## 9. Permissions

Based on backend `InventorySessionController` (no `@PreAuthorize` on controller, except `InventoryReservationController` which is separate):

| Action | Route | Role |
|---|---|---|
| List sessions | `/inventory` | ADMIN, AGENT |
| View session | `/inventory/:id` | ADMIN, AGENT |
| Create session | `/inventory/new` | ADMIN |
| Count (recordCount) | `/inventory/:id/count` | ADMIN, AGENT |
| Submit session | `/inventory/:id/submit` | ADMIN |
| Approve session | `/inventory/:id/approve` | ADMIN |
| Cancel session | `/inventory/:id/cancel` | ADMIN, AGENT |

---

## 10. Component Tree

```
Inventory Session List (page)
├── InventoryToolbarComponent (search, filters, create btn)
├── InventoryFilterComponent (status, scope, date range)
├── @for session in sessions
│   ├── StatusBadgeComponent (color-coded DRAFT/OPEN/COUNTING/REVIEW/APPROVED/CANCELLED)
│   ├── SummaryComponent (sessionNumber, date, lines count, difference)
│   └── Button group (open/detail/cancel)

Inventory Session Create (page)
├── Scope selector (FULL / LOCATION)
├── Location picker (only when scope=LOCATION)
└── Confirm + Create button

Inventory Session Detail (page)
├── PageHeader (sessionNumber, status badge, dates)
├── SummaryComponent (KPIs: totalExpected, totalCounted, difference)
├── InventoryLineTableComponent (all lines with expected/counted/diff)
├── Timeline (events: opened, counted, submitted, approved)
└── Action buttons (open/count/submit/approve/cancel based on status)

Inventory Session Count (page)
├── Scanner / search bar
├── @for line in session.lines
│   ├── Product info (sku, label, unit, expected)
│   ├── CountInputComponent (quantity field + touch input)
│   └── DifferenceChipComponent (real-time: expected - entered)
└── Submit count button

Inventory Session Review (page)
├── SummaryComponent (KPIs with difference highlighted)
├── InventoryLineTableComponent
│   └── DifferenceChipComponent per line (green/red/orange)
├── Reason input (for approve/cancel)
└── Approve / Cancel buttons
```

---

## 11. Reusable Components

| Component | File | Inputs | Outputs |
|---|---|---|---|
| `InventoryStatusBadgeComponent` | `components/inventory-status-badge/` | `status: InventorySessionStatus` | — |
| `InventorySummaryComponent` | `components/inventory-summary/` | `session: InventorySessionResponse` | — |
| `InventoryLineTableComponent` | `components/inventory-line-table/` | `lines: InventorySessionLineResponse[]`, `showCountInput: boolean` | `countChange: RecordCountRequest` |
| `InventoryCountInputComponent` | `components/inventory-count-input/` | `line: InventorySessionLineResponse` | `counted: number` |
| `InventoryDifferenceChipComponent` | `components/inventory-difference-chip/` | `expected: number`, `counted: number \| null` | — |
| `InventoryToolbarComponent` | `components/inventory-toolbar/` | — | `create: EventEmitter`, `filterChange: EventEmitter<InventorySessionFilters>` |
| `InventoryFilterComponent` | `components/inventory-filter/` | `filters: InventorySessionFilters` | `filterChange: EventEmitter<InventorySessionFilters>` |

---

## 12. i18n Keys (~80 keys)

### 12.1 Structure

All keys under `inventory.session.*` namespace (consistent with existing `stock.*` pattern):

```
"inventory": {
  "session": {
    "title": "Inventory Sessions",
    "subtitle": "Count, review and approve stock",
    "desc": "Create inventory sessions to count stock, track differences and approve adjustments.",
    "list": { "title", "empty_title", "empty_desc", "error_title", "retry", "create_btn", "refresh" },
    "create": {
      "title", "desc", "scope_label", "scope_full", "scope_location",
      "location_label", "location_ph",
      "submit_btn", "saving", "created_msg", "create_error"
    },
    "detail": {
      "title", "desc", "back_btn", "kpi_expected", "kpi_counted", "kpi_difference",
      "timeline_title", "timeline_created", "timeline_opened", "timeline_counted",
      "timeline_submitted", "timeline_approved", "timeline_cancelled"
    },
    "count": {
      "title", "desc", "search_ph", "col_sku", "col_label", "col_expected",
      "col_counted", "col_diff", "submit_btn", "saving", "success_msg", "error_msg"
    },
    "review": {
      "title", "desc", "approve_btn", "cancel_btn", "reason_label", "reason_ph",
      "approve_confirm", "cancel_confirm", "success_approve", "success_cancel",
      "error_approve", "error_cancel"
    },
    "action": {
      "open", "open_confirm", "submit", "submit_confirm", "approve", "approve_confirm",
      "cancel", "cancel_confirm_required", "cancel_confirm_optional"
    },
    "error": {
      "load_list", "load_detail", "create", "open", "count", "submit", "approve", "cancel"
    },
    "toast": {
      "created", "opened", "counted", "submitted", "approved", "cancelled",
      "create_error", "open_error", "count_error", "submit_error", "approve_error", "cancel_error"
    }
  },
  "line": {
    "count": "lines",
    "expected": "Expected",
    "counted": "Counted",
    "difference": "Difference",
    "unit": "Unit"
  },
  "summary": {
    "expected": "Expected total",
    "counted": "Counted total",
    "difference": "Total difference",
    "lines_total": "Total lines"
  },
  "review": {
    "difference_low": "Green",
    "difference_medium": "Orange",
    "difference_high": "Red"
  },
  "count": {
    "touch_input": "Touch input"
  }
}
```

### 12.2 Status badge labels (add to existing stock translations)

```json
"status": {
  "DRAFT": "Draft",
  "OPEN": "Open",
  "COUNTING": "Counting",
  "REVIEW": "Review",
  "APPROVED": "Approved",
  "CANCELLED": "Cancelled"
}
```

---

## 13. Intent Factory

Add new intents to the existing `stock-intent.factory.ts`:

```typescript
export type StockIntentCommandKind =
  | 'LOCATION_CREATE' | 'LOCATION_UPDATE' | 'LOCATION_ARCHIVE'
  | 'ADJUSTMENT' | 'TRANSFER'
  | 'SESSION_CREATE'       // new
  | 'SESSION_OPEN'         // new
  | 'SESSION_COUNT'        // new
  | 'SESSION_SUBMIT'       // new
  | 'SESSION_APPROVE'      // new
  | 'SESSION_CANCEL';      // new
```

New methods in `StockIntentFactory`:

```typescript
createInventorySession(scope: InventoryScope, locationCode?: string): void {
  const correlationId = `session:create:${Date.now()}:${crypto.randomUUID().slice(0, 8)}`;
  this.causalLink.record('SESSION_CREATE', correlationId);
  this.emit({
    kind: 'SESSION_CREATE',
    correlationId,
    source: 'STOCK_CONFIG',
    resourceKey: `stock:session:create`,
    payload: { scope, locationCode, userId: this.userId, event: 'inventory_session_created' },
  });
}

openSession(sessionId: string): void { /* ... */ }
recordCount(sessionId: string, lineId: string, countedQuantity: number): void { /* ... */ }
submitSession(sessionId: string): void { /* ... */ }
approveSession(sessionId: string): void { /* ... */ }
cancelSession(sessionId: string, reason?: string): void { /* ... */ }
```

---

## 14. Testing Strategy

### 14.1 Unit Tests

| Test file | Coverage |
|---|---|
| `inventory-session.service.spec.ts` | Each HTTP method: correct URL, method, body, params |
| `inventory-session.store.spec.ts` | Each action: calls service, updates signals, error handling |
| `inventory-session-list.page.spec.ts` | Renders sessions from store, filter interaction, empty/error states |
| `inventory-session-detail.page.spec.ts` | Loads session by ID, displays KPIs, lines, action buttons |
| `inventory-session-count.page.spec.ts` | Input field updates, submit action, validation |
| `inventory-session-review.page.spec.ts` | Difference display, approve/cancel flow |

### 14.2 Testing patterns (from existing)

**Service test** — `provideHttpClientTesting()`, `HttpTestingController`, verify URL/method/body:

```typescript
it('create calls POST /admin/inventory/sessions', () => {
  const req = httpMock.expectOne(api.url('/admin/inventory/sessions'));
  expect(req.request.method).toBe('POST');
  expect(req.request.body).toEqual({ scope: InventoryScope.FULL });
  req.flush(mockSession);
});
```

**Store test** — Jasmine spy on service, inject store, call action, assert signal values:

```typescript
it('load sets sessions from service', () => {
  service.list.and.returnValue(of([mockSession]));
  store.load();
  expect(store.sessions().length).toBe(1);
  expect(store.loading()).toBe(false);
});
```

**Page test** — `TestBed.configureTestingModule`, `TranslateModule.forRoot({ loader: FakeLoader })`, mock store signals, component fixture:

```typescript
const mockStore = {
  sessions: signal([]).asReadonly(),
  loading: signal(false).asReadonly(),
  error: signal(null).asReadonly(),
  load: jasmine.createSpy('load'),
};
TestBed.configureTestingModule({
  imports: [InventorySessionListPage, TranslateModule.forRoot(...)],
  providers: [{ provide: InventorySessionStore, useValue: mockStore }],
});
```

---

## 15. File Tree (new files)

```
features/stock/
├── stock.routes.ts                           # MODIFIED: add inventory/* children
├── models/
│   └── inventory-session.model.ts            # NEW: enums + interfaces + DTOs
├── services/
│   ├── inventory-session.service.ts          # NEW: REST HTTP calls
│   ├── inventory-session.service.spec.ts     # NEW: tests
│   └── stock-intent.factory.ts               # MODIFIED: add session intents
├── stores/
│   ├── inventory-session.store.ts            # NEW: signals store
│   └── inventory-session.store.spec.ts       # NEW: tests
├── pages/
│   ├── inventory-session-list/
│   │   └── inventory-session-list.page.ts    # NEW
│   ├── inventory-session-create/
│   │   └── inventory-session-create.page.ts  # NEW
│   ├── inventory-session-detail/
│   │   ├── inventory-session-detail.page.ts  # NEW
│   │   └── inventory-session-detail.page.spec.ts
│   ├── inventory-session-count/
│   │   ├── inventory-session-count.page.ts   # NEW
│   │   └── inventory-session-count.page.spec.ts
│   └── inventory-session-review/
│       ├── inventory-session-review.page.ts  # NEW
│       └── inventory-session-review.page.spec.ts
└── components/
    ├── inventory-status-badge/
    │   ├── inventory-status-badge.component.ts    # NEW
    │   └── inventory-status-badge.component.spec.ts
    ├── inventory-summary/
    │   └── inventory-summary.component.ts         # NEW
    ├── inventory-line-table/
    │   └── inventory-line-table.component.ts      # NEW
    ├── inventory-count-input/
    │   └── inventory-count-input.component.ts     # NEW
    ├── inventory-difference-chip/
    │   └── inventory-difference-chip.component.ts # NEW
    ├── inventory-toolbar/
    │   └── inventory-toolbar.component.ts         # NEW
    └── inventory-filter/
        └── inventory-filter.component.ts          # NEW
```

### Modified files (existing):

```
core/navigation/navigation.config.ts       # Add nav items
assets/i18n/en.json                        # Add ~80 translation keys
assets/i18n/fr.json                        # Add ~80 translation keys
features/stock/stock.routes.ts             # Add inventory/* child routes
features/stock/services/stock-intent.factory.ts  # Add session intents
```
