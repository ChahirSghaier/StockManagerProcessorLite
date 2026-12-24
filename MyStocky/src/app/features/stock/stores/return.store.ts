import { DestroyRef, Injectable, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Observable, catchError, finalize, tap } from 'rxjs';
import { parseError } from '@core/utils/store-error.util';
import {
  ReturnService,
} from '@services/return.service';
import {
  ReturnOrderResponse, CreateReturnOrderRequest, CompleteResult,
} from '@models/return.model';
import { ReturnListQuery } from '@models/return-list-query.model';
import { LocationStore } from './location.store';

@Injectable({ providedIn: 'root' })
export class ReturnStore {
  private readonly service = inject(ReturnService);
  private readonly locationStore = inject(LocationStore);
  private readonly destroyRef = inject(DestroyRef);

  readonly activeLocations = this.locationStore.activeLocations;

  loadLocations(): void {
    this.locationStore.loadActive();
  }

  readonly returns = signal<ReturnOrderResponse[]>([]);
  readonly selectedReturn = signal<ReturnOrderResponse | null>(null);
  readonly listLoading = signal(false);
  readonly detailLoading = signal(false);
  readonly actionLoading = signal(false);
  readonly saving = signal(false);
  readonly listError = signal<string | null>(null);
  readonly detailError = signal<string | null>(null);
  readonly actionError = signal<string | null>(null);
  readonly loading = computed(() => this.listLoading() || this.detailLoading() || this.actionLoading() || this.saving());
  readonly error = computed(() => this.listError() || this.detailError());
  readonly empty = computed(() => this.returns().length === 0 && !this.loading());
  readonly filters = signal<Record<string, unknown>>({});
  readonly pagination = signal<{ page: number; size: number; total: number }>({ page: 0, size: 20, total: 0 });
  readonly selection = signal<{ selectedId: string | null }>({ selectedId: null });

  private readonly queryState = signal<ReturnListQuery>({ page: 0, pageSize: 20 });
  readonly query = this.queryState.asReadonly();
  readonly totalElements = signal(0);
  readonly totalPages = signal(0);

  load(): void { this.reload(); }
  refresh(): void { this.reload(); }

  updateQuery(partial: Partial<ReturnListQuery>): void {
    this.queryState.update((current) => ({ ...current, ...partial }));
  }

  reload(): void {
    const q = this.query();
    this.listLoading.set(true);
    this.listError.set(null);
    this.service.listReturns(q).pipe(
      takeUntilDestroyed(this.destroyRef),
      finalize(() => this.listLoading.set(false)),
      tap((page) => {
        this.returns.set(page.content);
        this.totalElements.set(page.totalElements);
        this.totalPages.set(page.totalPages);
      }),
      catchError((err) => {
        this.listError.set(parseError(err, 'Failed to load returns'));
        throw err;
      }),
    ).subscribe();
  }

  loadReturns(): void {
    this.reload();
  }

  loadReturn(id: string): void {
    this.detailLoading.set(true);
    this.detailError.set(null);
    this.service.getReturn(id).pipe(
      takeUntilDestroyed(this.destroyRef),
      finalize(() => this.detailLoading.set(false)),
      tap((r) => this.selectedReturn.set(r)),
      catchError((err) => {
        this.detailError.set(parseError(err, 'Failed to load return'));
        throw err;
      }),
    ).subscribe();
  }

  create(request: CreateReturnOrderRequest): Observable<{ returnOrderId: string }> {
    return this.createReturn(request);
  }

  createReturn(request: CreateReturnOrderRequest): Observable<{ returnOrderId: string }> {
    this.saving.set(true);
    this.actionError.set(null);
    return this.service.createReturn(request).pipe(
      takeUntilDestroyed(this.destroyRef),
      finalize(() => this.saving.set(false)),
      catchError((err) => {
        const msg = parseError(err, 'Failed to create return');
        this.actionError.set(msg);
        throw err;
      }),
    );
  }

  confirmReturn(id: string): Observable<{ returnOrderId: string; status: string }> {
    this.actionLoading.set(true);
    this.actionError.set(null);
    return this.service.confirmReturn(id).pipe(
      takeUntilDestroyed(this.destroyRef),
      finalize(() => this.actionLoading.set(false)),
      tap((r) => this.updateLocalStatus(r.status)),
      catchError((err) => {
        this.actionError.set(parseError(err, 'Failed to confirm return'));
        throw err;
      }),
    );
  }

  completeReturn(id: string): Observable<CompleteResult> {
    this.actionLoading.set(true);
    this.actionError.set(null);
    return this.service.completeReturn(id).pipe(
      takeUntilDestroyed(this.destroyRef),
      finalize(() => this.actionLoading.set(false)),
      tap((r) => {
        if (r.success) this.updateLocalStatus('COMPLETED');
      }),
      catchError((err) => {
        this.actionError.set(parseError(err, 'Failed to complete return'));
        throw err;
      }),
    );
  }

  cancelReturn(id: string): Observable<{ returnOrderId: string; status: string }> {
    this.actionLoading.set(true);
    this.actionError.set(null);
    return this.service.cancelReturn(id).pipe(
      takeUntilDestroyed(this.destroyRef),
      finalize(() => this.actionLoading.set(false)),
      tap((r) => this.updateLocalStatus(r.status)),
      catchError((err) => {
        this.actionError.set(parseError(err, 'Failed to cancel return'));
        throw err;
      }),
    );
  }

  setFilters(f: Record<string, unknown>): void { this.filters.set(f); }
  resetFilters(): void { this.filters.set({}); }
  setPage(page: number): void { this.pagination.update(p => ({ ...p, page })); }
  select(id: string): void { this.selection.set({ selectedId: id }); }
  clearSelection(): void { this.selectedReturn.set(null); this.selection.set({ selectedId: null }); }
  clearError(): void { this.listError.set(null); this.detailError.set(null); }
  clearActionError(): void { this.actionError.set(null); }

  private updateLocalStatus(newStatus: string): void {
    const current = this.selectedReturn();
    if (current) {
      this.selectedReturn.set({ ...current, status: newStatus as ReturnOrderResponse['status'] });
    }
  }
}
