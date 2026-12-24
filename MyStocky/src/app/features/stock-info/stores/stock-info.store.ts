import { DestroyRef, Injectable, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { catchError, finalize, of } from 'rxjs';
import { EMPTY_PAGE, PagedResponse } from '../../../core/models/paged-response.model';
import { StockQueryService } from '../../stock/services/stock-query.service';
import { StockLocationSummary, StockMovement } from '../../stock/models/stock.model';
import { StockInfoRepository } from '../data/stock-info.repository';
import { StockProduct } from '../models/stock-info.model';
import { parseError } from '../../../core/utils/store-error.util';

@Injectable({ providedIn: 'root' })
export class StockInfoStore {
  private readonly stockQueryService = inject(StockQueryService);
  private readonly infoRepo = inject(StockInfoRepository);
  private readonly destroyRef = inject(DestroyRef);

  readonly locations = signal<StockLocationSummary[]>([]);
  readonly movements = signal<PagedResponse<StockMovement>>(EMPTY_PAGE);
  readonly products = signal<StockProduct[]>([]);
  readonly loadingLocations = signal(false);
  readonly loadingMovements = signal(false);
  readonly loadingProducts = signal(false);
  readonly loading = computed(() => this.loadingLocations() || this.loadingMovements() || this.loadingProducts());
  readonly saving = signal(false);
  readonly error = signal<string | null>(null);
  readonly actionError = signal<string | null>(null);
  readonly empty = computed(() => this.locations().length === 0 && this.products().length === 0 && !this.loading());
  readonly filters = signal<Record<string, unknown>>({});
  readonly pagination = signal<{ page: number; size: number; total: number }>({ page: 0, size: 20, total: 0 });
  readonly selection = signal<{ selectedId: string | null }>({ selectedId: null });

  load(): void { this.loadLocations(); }
  refresh(): void { this.loadLocations(); }

  loadLocations(): void {
    this.loadingLocations.set(true);
    this.error.set(null);
    this.stockQueryService.listActiveLocations().pipe(
      takeUntilDestroyed(this.destroyRef),
      finalize(() => this.loadingLocations.set(false)),
      catchError((err) => {
        this.error.set(parseError(err, 'Failed to load locations'));
        return of([] as StockLocationSummary[]);
      }),
    ).subscribe((locs) => this.locations.set(locs));
  }

  loadMovements(page: number): void {
    if (page < 0) return;
    this.loadingMovements.set(true);
    this.error.set(null);
    this.stockQueryService.listRecentMovements({ page, size: 10 }).pipe(
      takeUntilDestroyed(this.destroyRef),
      finalize(() => this.loadingMovements.set(false)),
      catchError((err) => {
        this.error.set(parseError(err, 'Failed to load movements'));
        return of(EMPTY_PAGE as PagedResponse<StockMovement>);
      }),
    ).subscribe((m) => this.movements.set(m));
  }

  loadProducts(): void {
    this.loadingProducts.set(true);
    this.error.set(null);
    this.infoRepo.getProducts().pipe(
      takeUntilDestroyed(this.destroyRef),
      finalize(() => this.loadingProducts.set(false)),
      catchError((err) => {
        this.error.set(parseError(err, 'Failed to load products'));
        return of([] as StockProduct[]);
      }),
    ).subscribe((p) => this.products.set(p));
  }

  setFilters(f: Record<string, unknown>): void { this.filters.set(f); }
  resetFilters(): void { this.filters.set({}); }
  setPage(page: number): void { this.pagination.update(p => ({ ...p, page })); }
  select(id: string): void { this.selection.set({ selectedId: id }); }
  clearSelection(): void { this.selection.set({ selectedId: null }); }
  clearError(): void { this.error.set(null); }
  clearActionError(): void { this.actionError.set(null); }
}
