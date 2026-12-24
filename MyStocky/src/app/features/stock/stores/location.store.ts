import { DestroyRef, Injectable, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Observable, catchError, finalize, of, tap } from 'rxjs';
import { parseError } from '../../../core/utils/store-error.util';
import { PagedResponse } from '@core/models/paged-response.model';
import { LocationService } from '@services/location.service';
import { LocationTreeNode, CreateLocationCommand, LocationUpdateRequest, LocationPolicy } from '@models/location.model';
import { StockLocationSummary, StockLocationProductQuantity, StockMovement, StockMovementFilter, LocationProductsFilter } from '@models/stock.model';
import { StockIntentFactory } from '../services/stock-intent.factory';

export type ActiveLocation = StockLocationSummary;

@Injectable({ providedIn: 'root' })
export class LocationStore {
  private readonly service = inject(LocationService);
  private readonly intentFactory = inject(StockIntentFactory);
  private readonly destroyRef = inject(DestroyRef);
  readonly tree = signal<LocationTreeNode[]>([]);
  readonly activeLocations = signal<ActiveLocation[]>([]);
  readonly policy = signal<LocationPolicy | null>(null);
  readonly loading = signal(false);
  readonly saving = signal(false);
  readonly error = signal<string | null>(null);
  readonly actionError = signal<string | null>(null);
  readonly empty = computed(() => this.activeLocations().length === 0 && !this.loading());
  readonly filters = signal<Record<string, unknown>>({});
  readonly pagination = signal<{ page: number; size: number; total: number }>({ page: 0, size: 20, total: 0 });
  readonly selection = signal<{ selectedId: string | null }>({ selectedId: null });

  load(): void { this.loadActive(); }
  refresh(): void { this.loadActive(); }

  /**
   * Policy de composition (source de vérité backend). Endpoint admin uniquement :
   * les agents n'affichent aucune action de composition.
   */
  loadPolicy(): void {
    this.service.getPolicy().pipe(
      takeUntilDestroyed(this.destroyRef),
      catchError(() => of(null)),
    ).subscribe({
      next: (p) => this.policy.set(p),
    });
  }

  loadTree(): void {
    this.loading.set(true);
    this.error.set(null);
    this.service.getTree().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (t) => { this.tree.set(t); this.loading.set(false); },
      error: (err) => { this.error.set(parseError(err, 'Failed to load location tree')); this.loading.set(false); },
    });
  }

  loadActive(): void {
    this.loading.set(true);
    this.error.set(null);
    this.service.listActive().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (list) => { this.activeLocations.set(list); this.loading.set(false); },
      error: (err) => { this.error.set(parseError(err, 'Failed to load active locations')); this.loading.set(false); },
    });
  }

  create(request: CreateLocationCommand): Observable<StockLocationSummary> {
    this.intentFactory.createLocation(request);
    this.saving.set(true);
    this.actionError.set(null);
    return this.service.create(request).pipe(
      takeUntilDestroyed(this.destroyRef),
      finalize(() => this.saving.set(false)),
      tap(() => {
        this.loadTree();
        this.loadActive();
      }),
      catchError((err) => {
        this.actionError.set(parseError(err, 'Failed to create location'));
        throw err;
      }),
    );
  }

  update(locationCode: string, request: LocationUpdateRequest): Observable<StockLocationSummary> {
    this.intentFactory.updateLocation(locationCode, request);
    this.saving.set(true);
    this.actionError.set(null);
    return this.service.update(locationCode, request).pipe(
      takeUntilDestroyed(this.destroyRef),
      tap((updated) => {
        if (updated?.code) {
          this.activeLocations.update((list) => list.map((l) => (l.code === updated.code ? updated : l)));
        }
        this.loadTree();
        this.loadActive();
      }),
      finalize(() => this.saving.set(false)),
      catchError((err) => {
        this.actionError.set(parseError(err, 'Failed to update location'));
        throw err;
      }),
    );
  }

  loadProducts(locationCode: string, filter: LocationProductsFilter = {}): Observable<PagedResponse<StockLocationProductQuantity>> {
    return this.service.listProducts(locationCode, filter);
  }

  loadMovements(locationCode: string, filter: StockMovementFilter = {}): Observable<PagedResponse<StockMovement>> {
    return this.service.listMovements(locationCode, filter);
  }

  delete(locationCode: string): Observable<void> {
    return this.archive(locationCode);
  }

  archive(locationCode: string): Observable<void> {
    this.intentFactory.archiveLocation(locationCode);
    this.saving.set(true);
    this.actionError.set(null);
    return this.service.archive(locationCode).pipe(
      takeUntilDestroyed(this.destroyRef),
      finalize(() => this.saving.set(false)),
      tap(() => {
        this.loadTree();
        this.loadActive();
      }),
      catchError((err) => {
        this.actionError.set(parseError(err, 'Failed to archive location'));
        throw err;
      }),
    );
  }

  setFilters(f: Record<string, unknown>): void { this.filters.set(f); }
  resetFilters(): void { this.filters.set({}); }
  setPage(page: number): void { this.pagination.update(p => ({ ...p, page })); }
  select(id: string): void { this.selection.set({ selectedId: id }); }
  clearSelection(): void { this.selection.set({ selectedId: null }); }
  clearError(): void { this.error.set(null); }
  clearActionError(): void { this.actionError.set(null); }
}
