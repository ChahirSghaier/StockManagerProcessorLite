import { computed, DestroyRef, Injectable, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { catchError, finalize, of } from 'rxjs';
import { EMPTY_PAGE, PagedResponse } from '../../../core/models/paged-response.model';
import { StockQueryService } from '../../stock/services/stock-query.service';
import { StockLocationSummary, StockMovement } from '../../stock/models/stock.model';
import { parseError } from '../../../core/utils/store-error.util';

@Injectable({ providedIn: 'root' })
export class DashboardStore {
  private readonly stockQueryService = inject(StockQueryService);
  private readonly destroyRef = inject(DestroyRef);

  readonly stockLocations = signal<StockLocationSummary[]>([]);
  readonly recentMovements = signal<PagedResponse<StockMovement>>(EMPTY_PAGE);
  readonly loading = signal(false);
  readonly saving = signal(false);
  readonly error = signal<string | null>(null);
  readonly actionError = signal<string | null>(null);
  readonly empty = computed(() => this.stockLocations().length === 0 && !this.loading());
  readonly filters = signal<Record<string, unknown>>({});
  readonly pagination = signal<{ page: number; size: number; total: number }>({ page: 0, size: 20, total: 0 });
  readonly selection = signal<{ selectedId: string | null }>({ selectedId: null });

  loadLocations(): void {
    this.loading.set(true);
    this.error.set(null);
    this.stockQueryService.listActiveLocations().pipe(
      takeUntilDestroyed(this.destroyRef),
      finalize(() => this.loading.set(false)),
      catchError((err) => {
        this.error.set(parseError(err, 'Failed to load locations'));
        return of([] as StockLocationSummary[]);
      }),
    ).subscribe((locs) => this.stockLocations.set(locs));
  }

  loadRecentMovements(filter: { page: number; size: number }): void {
    this.loading.set(true);
    this.error.set(null);
    this.stockQueryService.listRecentMovements(filter).pipe(
      takeUntilDestroyed(this.destroyRef),
      finalize(() => this.loading.set(false)),
      catchError((err) => {
        this.error.set(parseError(err, 'Failed to load recent movements'));
        return of(EMPTY_PAGE as unknown as PagedResponse<StockMovement>);
      }),
    ).subscribe((m) => this.recentMovements.set(m));
  }

  refresh(): void { this.loadLocations(); }
  clearError(): void { this.error.set(null); }
  clearSelection(): void { this.selection.set({ selectedId: null }); }
}
