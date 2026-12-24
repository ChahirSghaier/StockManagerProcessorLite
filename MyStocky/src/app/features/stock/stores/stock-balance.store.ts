import { computed, DestroyRef, Injectable, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { catchError, finalize, of } from 'rxjs';
import { parseError } from '@core/utils/store-error.util';
import { StockBalanceService } from '../services/stock-balance.service';
import { StockBalanceSummary, StockBalancePerLocation } from '../models/stock-balance.model';

@Injectable({ providedIn: 'root' })
export class StockBalanceStore {
  private readonly service = inject(StockBalanceService);
  private readonly destroyRef = inject(DestroyRef);

  readonly summary = signal<StockBalanceSummary | null>(null);
  readonly perLocation = signal<StockBalancePerLocation[]>([]);
  readonly loading = signal(false);
  readonly saving = signal(false);
  readonly summaryError = signal<string | null>(null);
  readonly perLocationError = signal<string | null>(null);
  readonly error = computed(() => (this.summaryError() && this.perLocationError() ? this.summaryError() : null));
  readonly actionError = signal<string | null>(null);
  readonly empty = computed(() => !this.summary() && this.perLocation().length === 0 && !this.loading());
  readonly filters = signal<Record<string, unknown>>({});
  readonly pagination = signal<{ page: number; size: number; total: number }>({ page: 0, size: 20, total: 0 });
  readonly selection = signal<{ selectedId: string | null }>({ selectedId: null });

  load(): void {
    this.loading.set(true);
    this.summaryError.set(null);
    this.perLocationError.set(null);
    this.service.getSummary().pipe(
      takeUntilDestroyed(this.destroyRef),
      finalize(() => this.loading.set(false)),
      catchError((err) => {
        this.summaryError.set(parseError(err, 'Failed to load stock balance'));
        return of(null);
      }),
    ).subscribe((s) => {
      if (s) this.summary.set(s);
    });
    this.service.getPerLocationSummary().pipe(
      takeUntilDestroyed(this.destroyRef),
      catchError((err) => {
        this.perLocationError.set(parseError(err, 'Failed to load per-location balance'));
        return of([]);
      }),
    ).subscribe((locs) => this.perLocation.set(locs));
  }

  refresh(): void { this.load(); }
  clearError(): void { this.summaryError.set(null); this.perLocationError.set(null); }
  clearSelection(): void { this.selection.set({ selectedId: null }); }
}
