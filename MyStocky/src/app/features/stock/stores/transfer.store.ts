import { DestroyRef, Injectable, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Observable, catchError, finalize, tap } from 'rxjs';
import { parseError } from '@core/utils/store-error.util';
import { TransferService } from '@services/transfer.service';
import { LocationStore, ActiveLocation } from './location.store';
import {
  TransferRequest, TransferResponse,
  TransferOrderResponse, CreateTransferOrderRequest,
} from '@models/transfer.model';
import { TransferListQuery } from '@models/transfer-list-query.model';
import { StockIntentFactory } from '../services/stock-intent.factory';

@Injectable({ providedIn: 'root' })
export class TransferStore {
  private readonly service = inject(TransferService);
  private readonly locationStore = inject(LocationStore);
  private readonly intentFactory = inject(StockIntentFactory);
  private readonly destroyRef = inject(DestroyRef);
  readonly lastTransfer = signal<TransferResponse | null>(null);
  readonly quickLoading = signal(false);
  readonly error = signal<string | null>(null);
  readonly activeLocations = this.locationStore.activeLocations;
  readonly locationsLoading = this.locationStore.loading;

  private readonly queryState = signal<TransferListQuery>({ page: 0, pageSize: 20 });

  readonly query = this.queryState.asReadonly();
  readonly transfers = signal<TransferOrderResponse[]>([]);
  readonly selectedTransfer = signal<TransferOrderResponse | null>(null);
  readonly listLoading = signal(false);
  readonly detailLoading = signal(false);
  readonly actionLoading = signal(false);
  readonly saving = signal(false);
  readonly listError = signal<string | null>(null);
  readonly detailError = signal<string | null>(null);
  readonly actionError = signal<string | null>(null);
  readonly loading = computed(() => this.quickLoading() || this.listLoading() || this.detailLoading() || this.actionLoading() || this.saving());
  readonly empty = computed(() => this.transfers().length === 0 && !this.loading());

  readonly totalElements = signal(0);
  readonly totalPages = signal(0);
  readonly page = computed(() => this.query().page);
  readonly pageSize = computed(() => this.query().pageSize);

  readonly filters = signal<Record<string, unknown>>({});
  readonly pagination = signal<{ page: number; size: number; total: number }>({ page: 0, size: 20, total: 0 });
  readonly selection = signal<{ selectedId: string | null }>({ selectedId: null });

  loadLocations(): void {
    this.locationStore.loadActive();
  }

  load(): void { this.reload(); }
  refresh(): void { this.reload(); }

  updateQuery(partial: Partial<TransferListQuery>): void {
    this.queryState.update((current) => ({ ...current, ...partial }));
  }

  reload(): void {
    const q = this.query();
    this.listLoading.set(true);
    this.listError.set(null);
    this.service.listTransfers(q).pipe(
      takeUntilDestroyed(this.destroyRef),
      finalize(() => this.listLoading.set(false)),
      tap((r) => {
        this.transfers.set(r.content);
        this.totalElements.set(r.totalElements);
        this.totalPages.set(r.totalPages);
      }),
      catchError((err) => {
        this.listError.set(parseError(err, 'Failed to load transfers'));
        throw err;
      }),
    ).subscribe();
  }

  transfer(request: TransferRequest, unit?: string): Observable<TransferResponse> {
    this.intentFactory.transfer(request.fromLocationCode, request.toLocationCode,
      request.items.map((i) => ({ productId: i.productId, unit: unit ?? 'piece', quantity: i.quantity })));
    this.quickLoading.set(true);
    this.error.set(null);
    return this.service.transfer(request).pipe(
      takeUntilDestroyed(this.destroyRef),
      finalize(() => this.quickLoading.set(false)),
      tap((r) => this.lastTransfer.set(r)),
      catchError((err) => {
        this.error.set(parseError(err, 'Transfer failed'));
        throw err;
      }),
    );
  }

  loadTransfers(): void {
    this.reload();
  }

  loadTransfer(id: string): void {
    this.detailLoading.set(true);
    this.detailError.set(null);
    this.service.getTransfer(id).pipe(
      takeUntilDestroyed(this.destroyRef),
      finalize(() => this.detailLoading.set(false)),
      tap((r) => this.selectedTransfer.set(r)),
      catchError((err) => {
        this.detailError.set(parseError(err, 'Failed to load transfer'));
        throw err;
      }),
    ).subscribe();
  }

  create(request: CreateTransferOrderRequest): Observable<TransferOrderResponse> {
    return this.createTransfer(request);
  }

  createTransfer(request: CreateTransferOrderRequest): Observable<TransferOrderResponse> {
    this.saving.set(true);
    this.actionError.set(null);
    return this.service.createTransferOrder(request).pipe(
      takeUntilDestroyed(this.destroyRef),
      finalize(() => this.saving.set(false)),
      catchError((err) => {
        this.actionError.set(parseError(err, 'Failed to create transfer'));
        throw err;
      }),
    );
  }

  executeTransfer(id: string): Observable<TransferOrderResponse> {
    this.actionLoading.set(true);
    this.actionError.set(null);
    return this.service.executeTransfer(id).pipe(
      takeUntilDestroyed(this.destroyRef),
      finalize(() => this.actionLoading.set(false)),
      tap((r) => this.selectedTransfer.set(r)),
      catchError((err) => {
        this.actionError.set(parseError(err, 'Failed to execute transfer'));
        throw err;
      }),
    );
  }

  delete(id: string): Observable<TransferOrderResponse> {
    return this.cancelTransfer(id);
  }

  cancelTransfer(id: string): Observable<TransferOrderResponse> {
    this.actionLoading.set(true);
    this.actionError.set(null);
    return this.service.cancelTransfer(id).pipe(
      takeUntilDestroyed(this.destroyRef),
      finalize(() => this.actionLoading.set(false)),
      tap((r) => this.selectedTransfer.set(r)),
      catchError((err) => {
        this.actionError.set(parseError(err, 'Failed to cancel transfer'));
        throw err;
      }),
    );
  }

  setFilters(f: Record<string, unknown>): void { this.filters.set(f); }
  resetFilters(): void { this.filters.set({}); }
  setPage(page: number): void { this.pagination.update(p => ({ ...p, page })); }
  select(id: string): void { this.selection.set({ selectedId: id }); }
  clearSelection(): void { this.selectedTransfer.set(null); this.selection.set({ selectedId: null }); }
  clearError(): void { this.listError.set(null); this.detailError.set(null); this.error.set(null); }
  clearActionError(): void { this.actionError.set(null); }
}
