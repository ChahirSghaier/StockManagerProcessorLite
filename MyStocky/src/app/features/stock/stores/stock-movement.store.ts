import { computed, DestroyRef, Injectable, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Observable, catchError, EMPTY, finalize, of, tap } from 'rxjs';
import { PagedResponse } from '@core/models/paged-response.model';
import { EMPTY_PAGE } from '@core/models/paged-response.model';
import { parseError } from '@core/utils/store-error.util';
import {
  StockAdjustmentRequest,
  StockEntryRequest,
  StockExitRequest,
  StockInitializeRequest,
  StockMovement,
  StockMovementFilter,
  StockMovementResult,
} from '@models/stock.model';
import { StockMovementService } from '@services/stock-movement.service';
import { StockIntentFactory } from '../services/stock-intent.factory';

@Injectable({ providedIn: 'root' })
export class StockMovementStore {
  private readonly service = inject(StockMovementService);
  private readonly intentFactory = inject(StockIntentFactory);
  private readonly destroyRef = inject(DestroyRef);

  readonly movements = signal<PagedResponse<StockMovement>>(EMPTY_PAGE);
  readonly loading = signal(false);
  readonly saving = signal(false);
  readonly error = signal<string | null>(null);
  readonly actionError = signal<string | null>(null);
  readonly empty = computed(() => this.movements().content.length === 0 && !this.loading());
  readonly filters = signal<Record<string, unknown>>({});
  readonly pagination = signal<{ page: number; size: number; total: number }>({ page: 0, size: 20, total: 0 });
  readonly selection = signal<{ selectedId: string | null }>({ selectedId: null });

  loadProductMovements(productId: string, filter: StockMovementFilter = {}): void {
    this.loading.set(true);
    this.error.set(null);

    this.service.getProductMovements(productId, filter).pipe(
      takeUntilDestroyed(this.destroyRef),
      finalize(() => this.loading.set(false)),
      catchError((err) => {
        this.error.set(parseError(err, 'Failed to load product movements'));
        return of(EMPTY_PAGE as PagedResponse<StockMovement>);
      })
    ).subscribe((movements) => {
      this.movements.set(movements);
    });
  }



  entry(request: StockEntryRequest): Observable<StockMovementResult> {
    return this.save(
      () => this.intentFactory.entry(request.productId, request.quantity, request.unit, request.locationCode, request.reason),
      () => this.service.entryStock(request)
    );
  }

  exit(request: StockExitRequest): Observable<StockMovementResult> {
    return this.save(
      () => this.intentFactory.exit(request.productId, request.quantity, request.unit, request.locationCode, request.reason),
      () => this.service.exitStock(request)
    );
  }

  adjustment(request: StockAdjustmentRequest): Observable<StockMovementResult> {
    return this.save(
      () => this.intentFactory.adjustment(
        request.productId,
        Number(request.quantity ?? 0),
        request.unit,
        request.locationCode,
        request.reason
      ),
      () => this.service.adjustStock(request)
    );
  }

  initialize(request: StockInitializeRequest): Observable<StockMovementResult> {
    return this.save(
      () => this.intentFactory.initialize(request.productId, request.quantity, request.unit, request.locationCode, request.reason),
      () => this.service.initializeStock(request)
    );
  }

  private save(intent: () => void, call: () => Observable<StockMovementResult>): Observable<StockMovementResult> {
    if (this.loading()) return EMPTY;
    this.loading.set(true);
    this.error.set(null);

    return call().pipe(
      takeUntilDestroyed(this.destroyRef),
      tap({ next: () => intent() }),
      finalize(() => this.loading.set(false)),
      catchError((err) => {
        this.error.set(parseError(err, 'Failed to save stock movement'));
        throw err;
      })
    );
  }

  clearError(): void { this.error.set(null); }
  clearSelection(): void { this.selection.set({ selectedId: null }); }
}
