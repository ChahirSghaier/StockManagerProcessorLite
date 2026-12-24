import { Injectable, inject, signal, computed, DestroyRef } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { finalize, tap, Observable, EMPTY, catchError } from 'rxjs';
import { parseError } from '@core/utils/store-error.util';
import { InventorySessionService } from '../services/inventory-session.service';
import { InventorySessionResponse, CreateInventorySessionRequest, RecordCountRequest, InventorySessionFilters } from '../models/inventory-session.model';
import { InventoryScope } from '../models/inventory-scope.enum';

@Injectable({ providedIn: 'root' })
export class InventorySessionStore {
  private readonly service = inject(InventorySessionService);
  private readonly destroyRef = inject(DestroyRef);

  readonly sessions = signal<InventorySessionResponse[]>([]);
  readonly selectedSession = signal<InventorySessionResponse | null>(null);
  readonly loading = signal(false);
  readonly saving = signal(false);
  readonly error = signal<string | null>(null);
  readonly actionError = signal<string | null>(null);
  readonly filters = signal<InventorySessionFilters>({});
  readonly search = signal('');
  readonly empty = computed(() => this.sessions().length === 0 && !this.loading());
  readonly pagination = signal<{ page: number; size: number; total: number }>({ page: 0, size: 20, total: 0 });
  readonly selection = signal<{ selectedId: string | null }>({ selectedId: null });

  readonly filteredSessions = computed(() => {
    const f = this.filters();
    const s = this.search().trim().toLowerCase();
    let list = this.sessions();
    if (f.status) list = list.filter(s => s.status === f.status);
    if (f.scope) list = list.filter(s => s.scope === f.scope);
    if (f.createdBy) list = list.filter(s => s.createdBy.toLowerCase().includes(f.createdBy!.toLowerCase()));
    if (s) list = list.filter(session =>
      session.sessionNumber.toLowerCase().includes(s)
      || session.createdBy.toLowerCase().includes(s)
      || session.scope.toLowerCase().includes(s));
    return list;
  });

  load(): void {
    this.loading.set(true);
    this.error.set(null);
    this.service.list(undefined, this.pagination().page, this.pagination().size).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (page) => { this.sessions.set(page.content); this.pagination.set({ page: page.page, size: page.pageSize, total: page.totalElements }); this.loading.set(false); },
      error: (err) => { this.error.set(parseError(err, 'Failed to load inventory sessions')); this.loading.set(false); },
    });
  }

  loadById(id: string): void {
    this.loading.set(true);
    this.error.set(null);
    this.service.getById(id).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (session) => { this.selectedSession.set(session); this.loading.set(false); },
      error: (err) => { this.error.set(parseError(err, 'Failed to load session')); this.loading.set(false); },
    });
  }

  create(request: CreateInventorySessionRequest): Observable<InventorySessionResponse> {
    if (this.saving()) return EMPTY;
    this.saving.set(true);
    this.actionError.set(null);
    return this.service.create(request).pipe(
      takeUntilDestroyed(this.destroyRef),
      finalize(() => this.saving.set(false)),
      tap({
        next: (session) => { this.sessions.update(list => [...list, session]); },
      }),
      catchError((err) => {
        this.actionError.set(parseError(err, 'Failed to create session'));
        throw err;
      }),
    );
  }

  open(id: string): Observable<InventorySessionResponse> {
    if (this.saving()) return EMPTY;
    this.saving.set(true);
    this.actionError.set(null);
    return this.service.open(id).pipe(
      takeUntilDestroyed(this.destroyRef),
      finalize(() => this.saving.set(false)),
      tap((session) => { this.selectedSession.set(session); this.refresh(); }),
      catchError((err) => {
        this.actionError.set(parseError(err, 'Failed to open session'));
        throw err;
      }),
    );
  }

  recordCount(request: RecordCountRequest): Observable<InventorySessionResponse> {
    if (this.saving()) return EMPTY;
    this.saving.set(true);
    this.actionError.set(null);
    return this.service.recordCount(request).pipe(
      takeUntilDestroyed(this.destroyRef),
      finalize(() => this.saving.set(false)),
      tap({
        next: (session) => { this.selectedSession.set(session); },
      }),
      catchError((err) => {
        this.actionError.set(parseError(err, 'Failed to record count'));
        throw err;
      }),
    );
  }

  submit(id: string): Observable<InventorySessionResponse> {
    if (this.saving()) return EMPTY;
    this.saving.set(true);
    this.actionError.set(null);
    return this.service.submit(id).pipe(
      takeUntilDestroyed(this.destroyRef),
      finalize(() => this.saving.set(false)),
      tap((session) => { this.selectedSession.set(session); this.refresh(); }),
      catchError((err) => {
        this.actionError.set(parseError(err, 'Failed to submit session'));
        throw err;
      }),
    );
  }

  approve(id: string): Observable<InventorySessionResponse> {
    if (this.saving()) return EMPTY;
    this.saving.set(true);
    this.actionError.set(null);
    return this.service.approve(id).pipe(
      takeUntilDestroyed(this.destroyRef),
      finalize(() => this.saving.set(false)),
      tap((session) => { this.selectedSession.set(session); this.refresh(); }),
      catchError((err) => {
        this.actionError.set(parseError(err, 'Failed to approve session'));
        throw err;
      }),
    );
  }

  cancel(id: string, reason?: string): Observable<InventorySessionResponse> {
    if (this.saving()) return EMPTY;
    this.saving.set(true);
    this.actionError.set(null);
    return this.service.cancel(id, reason).pipe(
      takeUntilDestroyed(this.destroyRef),
      finalize(() => this.saving.set(false)),
      tap((session) => { this.selectedSession.set(session); this.refresh(); }),
      catchError((err) => {
        this.actionError.set(parseError(err, 'Failed to cancel session'));
        throw err;
      }),
    );
  }

  setFilters(filters: InventorySessionFilters): void {
    this.filters.set(filters);
  }

  setSearch(term: string): void {
    this.search.set(term);
  }

  resetFilters(): void {
    this.filters.set({});
  }

  clearFilters(): void {
    this.filters.set({});
  }

  refresh(): void {
    this.load();
  }

  setPage(page: number): void { this.pagination.update(p => ({ ...p, page })); }
  select(id: string): void { this.selection.set({ selectedId: id }); }
  clearSelection(): void { this.selectedSession.set(null); this.selection.set({ selectedId: null }); }
  clearError(): void { this.error.set(null); }
  clearActionError(): void { this.actionError.set(null); }
}
