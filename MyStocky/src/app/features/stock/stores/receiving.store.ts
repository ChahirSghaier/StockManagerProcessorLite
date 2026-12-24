import { DestroyRef, Injectable, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Observable, catchError, finalize, forkJoin, map, of, tap } from 'rxjs';
import { parseError } from '../../../core/utils/store-error.util';
import { ReceivingService } from '../services/receiving.service';
import {
  CreatePurchaseOrderRequest, CreateSupplierRequest, PurchaseOrderResponse, ReceiveRequest, SupplierResponse,
} from '../models/receiving.model';
import { ReceivingListQuery } from '../models/receiving-list-query.model';
import { SupplierListQuery } from '../models/supplier-list-query.model';

@Injectable({ providedIn: 'root' })
export class ReceivingStore {
  private readonly service = inject(ReceivingService);
  private readonly destroyRef = inject(DestroyRef);

  readonly purchaseOrders = signal<PurchaseOrderResponse[]>([]);
  readonly selectedPurchaseOrder = signal<PurchaseOrderResponse | null>(null);
  readonly selectedSupplier = signal<SupplierResponse | null>(null);
  readonly suppliers = signal<SupplierResponse[]>([]);
  readonly loading = signal(false);
  readonly saving = signal(false);
  readonly refreshingPurchaseOrder = signal(false);
  readonly error = signal<string | null>(null);
  readonly actionError = signal<string | null>(null);
  readonly refreshError = signal<string | null>(null);
  readonly empty = computed(() => this.purchaseOrders().length === 0 && !this.loading());
  readonly filters = signal<Record<string, unknown>>({});
  readonly pagination = signal<{ page: number; size: number; total: number }>({ page: 0, size: 20, total: 0 });
  readonly selection = signal<{ selectedId: string | null }>({ selectedId: null });

  private readonly queryState = signal<ReceivingListQuery>({ page: 0, pageSize: 20 });
  readonly query = this.queryState.asReadonly();
  readonly listLoading = signal(false);
  readonly listError = signal<string | null>(null);
  readonly totalElements = signal(0);
  readonly totalPages = signal(0);

  private readonly supplierQueryState = signal<SupplierListQuery>({ page: 0, pageSize: 20, active: true });
  readonly supplierQuery = this.supplierQueryState.asReadonly();
  readonly supplierLoading = signal(false);
  readonly supplierError = signal<string | null>(null);
  readonly supplierTotalElements = signal(0);
  readonly supplierTotalPages = signal(0);

  load(): void { this.reload(); }
  refresh(): void { this.reload(); }

  updateQuery(partial: Partial<ReceivingListQuery>): void {
    this.queryState.update((current) => ({ ...current, ...partial }));
  }

  reload(): void {
    const q = this.query();
    this.listLoading.set(true);
    this.listError.set(null);
    this.service.listPurchaseOrders(q).pipe(
      takeUntilDestroyed(this.destroyRef),
      finalize(() => this.listLoading.set(false)),
      tap((r) => {
        this.purchaseOrders.set(r.content);
        this.totalElements.set(r.totalElements);
        this.totalPages.set(r.totalPages);
      }),
      catchError((err) => {
        this.listError.set(parseError(err, 'Failed to load purchase orders'));
        throw err;
      }),
    ).subscribe();
  }

  loadPurchaseOrders(): void {
    this.reload();
  }

  loadPurchaseOrder(id: string): void {
    this.loading.set(true);
    this.error.set(null);
    this.refreshError.set(null);
    this.selectedSupplier.set(null);
    this.service.getPurchaseOrder(id).pipe(
      takeUntilDestroyed(this.destroyRef),
      catchError(err => {
        this.error.set(parseError(err, 'Failed to load purchase order'));
        return of(null);
      }),
      finalize(() => this.loading.set(false)),
    ).subscribe(po => {
      this.selectedPurchaseOrder.set(po);
      if (po?.supplierId) {
        this.service.getSupplier(po.supplierId).pipe(
          takeUntilDestroyed(this.destroyRef),
          catchError(() => of(null)),
        ).subscribe(supplier => this.selectedSupplier.set(supplier));
      }
    });
  }

  create(request: CreatePurchaseOrderRequest): Observable<PurchaseOrderResponse | null> {
    return this.createPurchaseOrder(request);
  }

  createSupplier(request: CreateSupplierRequest): Observable<SupplierResponse> {
    return this.service.createSupplier(request);
  }

  createPurchaseOrder(request: CreatePurchaseOrderRequest): Observable<PurchaseOrderResponse | null> {
    this.saving.set(true);
    this.actionError.set(null);
    return this.service.createPurchaseOrder(request).pipe(
      takeUntilDestroyed(this.destroyRef),
      tap(po => this.purchaseOrders.update(list => [po, ...list])),
      catchError(err => {
        this.actionError.set(parseError(err, 'Failed to create purchase order'));
        return of(null);
      }),
      finalize(() => this.saving.set(false)),
    );
  }

  submitPurchaseOrder(id: string): Observable<boolean> {
    this.saving.set(true);
    this.actionError.set(null);
    return this.service.submitPurchaseOrder(id).pipe(
      takeUntilDestroyed(this.destroyRef),
      tap(() => this.refreshSelectedPo(id)),
      map(() => true),
      catchError(err => {
        this.actionError.set(parseError(err, 'Failed to submit purchase order'));
        return of(false);
      }),
      finalize(() => this.saving.set(false)),
    );
  }

  approvePurchaseOrder(id: string): Observable<boolean> {
    this.saving.set(true);
    this.actionError.set(null);
    return this.service.approvePurchaseOrder(id).pipe(
      takeUntilDestroyed(this.destroyRef),
      tap(() => this.refreshSelectedPo(id)),
      map(() => true),
      catchError(err => {
        this.actionError.set(parseError(err, 'Failed to approve purchase order'));
        return of(false);
      }),
      finalize(() => this.saving.set(false)),
    );
  }

  cancelPurchaseOrder(id: string): Observable<boolean> {
    this.saving.set(true);
    this.actionError.set(null);
    return this.service.cancelPurchaseOrder(id).pipe(
      takeUntilDestroyed(this.destroyRef),
      tap(() => this.refreshSelectedPo(id)),
      map(() => true),
      catchError(err => {
        this.actionError.set(parseError(err, 'Failed to cancel purchase order'));
        return of(false);
      }),
      finalize(() => this.saving.set(false)),
    );
  }

  loadSuppliers(): void {
    this.supplierLoading.set(true);
    this.supplierError.set(null);
    const q = this.supplierQuery();
    this.service.listSuppliers(q).pipe(
      takeUntilDestroyed(this.destroyRef),
      finalize(() => this.supplierLoading.set(false)),
      tap((r) => {
        this.suppliers.set(r.content);
        this.supplierTotalElements.set(r.totalElements);
        this.supplierTotalPages.set(r.totalPages);
      }),
      catchError((err) => {
        this.supplierError.set(parseError(err, 'Failed to load suppliers'));
        return of({ content: [] as SupplierResponse[], page: 0, pageSize: 20, totalElements: 0, totalPages: 0, hasNext: false, hasPrevious: false });
      }),
    ).subscribe(r => this.suppliers.set(r.content));
  }

  receiveLine(orderId: string, request: ReceiveRequest): Observable<boolean> {
    this.saving.set(true);
    this.actionError.set(null);
    return this.service.receiveLine(orderId, request).pipe(
      takeUntilDestroyed(this.destroyRef),
      tap(response => {
        if (response.success) {
          this.reloadPurchaseOrder(orderId);
        } else {
          this.actionError.set(parseError(response.error, 'Failed to receive goods'));
        }
      }),
      map(response => response.success),
      catchError(err => {
        this.actionError.set(parseError(err, 'Failed to receive goods'));
        return of(false);
      }),
      finalize(() => this.saving.set(false)),
    );
  }

  reloadPurchaseOrder(id: string): void {
    this.refreshingPurchaseOrder.set(true);
    this.refreshError.set(null);
    this.service.getPurchaseOrder(id).pipe(
      takeUntilDestroyed(this.destroyRef),
      catchError(err => {
        this.refreshError.set(parseError(err, 'Failed to refresh purchase order'));
        return of(null);
      }),
      finalize(() => this.refreshingPurchaseOrder.set(false)),
    ).subscribe(po => {
      if (po) {
        this.selectedPurchaseOrder.set(po);
        this.purchaseOrders.update(list =>
          list.map(p => p.id === po.id ? po : p)
        );
      }
    });
  }

  setFilters(f: Record<string, unknown>): void { this.filters.set(f); }
  resetFilters(): void { this.filters.set({}); }
  setPage(page: number): void { this.pagination.update(p => ({ ...p, page })); }
  select(id: string): void { this.selection.set({ selectedId: id }); }
  clearSelection(): void { this.selection.set({ selectedId: null }); this.selectedPurchaseOrder.set(null); }
  clearError(): void { this.error.set(null); }
  clearActionError(): void { this.actionError.set(null); }

  private refreshSelectedPo(id: string): void {
    this.service.getPurchaseOrder(id).pipe(
      takeUntilDestroyed(this.destroyRef),
      catchError(() => of(null)),
    ).subscribe(po => {
      if (po) {
        this.selectedPurchaseOrder.set(po);
        this.purchaseOrders.update(list =>
          list.map(p => p.id === po.id ? po : p)
        );
      }
    });
  }
}
