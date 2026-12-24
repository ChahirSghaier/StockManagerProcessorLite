import { DestroyRef, Injectable, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Observable, catchError, finalize, map, of, tap } from 'rxjs';
import { parseError } from '../../../core/utils/store-error.util';
import { InventoryReservationService } from '../services/inventory-reservation.service';
import { CreateReservationRequest, InventoryAvailabilityResponse, ReservationResponse } from '../models/reservation.model';
import { ReservationListQuery } from '../models/reservation-list-query.model';

@Injectable({ providedIn: 'root' })
export class InventoryReservationStore {
  private readonly service = inject(InventoryReservationService);
  private readonly destroyRef = inject(DestroyRef);

  readonly reservations = signal<ReservationResponse[]>([]);
  readonly selectedReservation = signal<ReservationResponse | null>(null);
  readonly availability = signal<InventoryAvailabilityResponse | null>(null);
  readonly availabilityLoading = signal(false);
  readonly availabilityError = signal<string | null>(null);
  readonly loading = signal(false);
  readonly saving = signal(false);
  readonly error = signal<string | null>(null);
  readonly actionError = signal<string | null>(null);
  readonly empty = computed(() => this.reservations().length === 0 && !this.loading());
  readonly filters = signal<Record<string, unknown>>({});
  readonly pagination = signal<{ page: number; size: number; total: number }>({ page: 0, size: 20, total: 0 });
  readonly selection = signal<{ selectedId: string | null }>({ selectedId: null });

  private readonly queryState = signal<ReservationListQuery>({ page: 0, pageSize: 20 });
  readonly query = this.queryState.asReadonly();
  readonly listLoading = signal(false);
  readonly listError = signal<string | null>(null);
  readonly totalElements = signal(0);
  readonly totalPages = signal(0);

  load(productId?: string): void { this.reload(); }
  refresh(productId?: string): void { this.reload(); }

  loadList(productId?: string): void {
    this.reload();
  }

  updateQuery(partial: Partial<ReservationListQuery>): void {
    this.queryState.update((current) => ({ ...current, ...partial }));
  }

  reload(): void {
    const q = this.query();
    this.listLoading.set(true);
    this.listError.set(null);
    this.service.list(q).pipe(
      takeUntilDestroyed(this.destroyRef),
      finalize(() => this.listLoading.set(false)),
      tap((page) => {
        this.reservations.set(page.content);
        this.totalElements.set(page.totalElements);
        this.totalPages.set(page.totalPages);
      }),
      catchError((err) => {
        this.listError.set(parseError(err, 'Failed to load reservations'));
        throw err;
      }),
    ).subscribe();
  }

  loadById(id: string): void {
    this.loading.set(true);
    this.error.set(null);
    this.service.getById(id).pipe(
      takeUntilDestroyed(this.destroyRef),
      catchError(err => {
        this.error.set(parseError(err, 'Failed to load reservation'));
        return of(null);
      }),
      finalize(() => this.loading.set(false)),
    ).subscribe(r => this.selectedReservation.set(r));
  }

  private availabilityRequestId = 0;

  loadAvailability(productId: string, unit?: string): void {
    const requestId = ++this.availabilityRequestId;
    this.availabilityLoading.set(true);
    this.availabilityError.set(null);
    this.service.getAvailability(productId, unit).pipe(
      takeUntilDestroyed(this.destroyRef),
      finalize(() => {
        if (requestId === this.availabilityRequestId) this.availabilityLoading.set(false);
      }),
      catchError(err => {
        if (requestId !== this.availabilityRequestId) return of(null);
        this.availabilityError.set(parseError(err, 'Failed to load availability'));
        return of(null);
      }),
    ).subscribe(a => {
      if (requestId !== this.availabilityRequestId) return;
      this.availability.set(a);
    });
  }

  create(request: CreateReservationRequest): Observable<ReservationResponse | null> {
    this.saving.set(true);
    this.actionError.set(null);
    return this.service.create(request).pipe(
      takeUntilDestroyed(this.destroyRef),
      tap(r => this.reservations.update(list => [...list, r])),
      catchError(err => {
        this.actionError.set(parseError(err, 'Failed to create reservation'));
        return of(null);
      }),
      finalize(() => this.saving.set(false)),
    );
  }

  delete(id: string): Observable<void> {
    return this.cancel(id).pipe(map(() => void 0));
  }

  cancel(id: string): Observable<ReservationResponse | null> {
    this.saving.set(true);
    this.actionError.set(null);
    return this.service.cancel(id).pipe(
      takeUntilDestroyed(this.destroyRef),
      catchError(err => {
        this.actionError.set(parseError(err, 'Failed to cancel reservation'));
        return of(null);
      }),
      finalize(() => this.saving.set(false)),
    );
  }

  consume(id: string): Observable<ReservationResponse | null> {
    this.saving.set(true);
    this.actionError.set(null);
    return this.service.consume(id).pipe(
      takeUntilDestroyed(this.destroyRef),
      catchError(err => {
        this.actionError.set(parseError(err, 'Failed to consume reservation'));
        return of(null);
      }),
      finalize(() => this.saving.set(false)),
    );
  }

  setFilters(f: Record<string, unknown>): void { this.filters.set(f); }
  resetFilters(): void { this.filters.set({}); }
  setPage(page: number): void { this.pagination.update(p => ({ ...p, page })); }
  select(id: string): void { this.selection.set({ selectedId: id }); }
  clearSelection(): void { this.selection.set({ selectedId: null }); this.selectedReservation.set(null); }
  clearError(): void { this.error.set(null); }
  clearActionError(): void { this.actionError.set(null); }
}
