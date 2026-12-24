import { computed, DestroyRef, Injectable, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { finalize, tap, Observable, catchError } from 'rxjs';
import { parseError } from '@core/utils/store-error.util';
import { InventoryService } from '@services/inventory.service';
import { LocationStore, ActiveLocation } from './location.store';
import {
  InventoryLine,
  InventoryAdjustmentRequest,
  InventoryAdjustmentResponse,
} from '@models/inventory.model';

@Injectable({ providedIn: 'root' })
export class InventoryStore {
  private readonly service = inject(InventoryService);
  private readonly locationStore = inject(LocationStore);
  private readonly destroyRef = inject(DestroyRef);
  readonly lines = signal<InventoryLine[]>([]);
  readonly lastAdjustment = signal<InventoryAdjustmentResponse | null>(null);
  readonly loading = signal(false);
  readonly saving = signal(false);
  readonly error = signal<string | null>(null);
  readonly actionError = signal<string | null>(null);
  readonly empty = computed(() => this.lines().length === 0 && !this.loading());
  readonly filters = signal<Record<string, unknown>>({});
  readonly pagination = signal<{ page: number; size: number; total: number }>({ page: 0, size: 20, total: 0 });
  readonly selection = signal<{ selectedId: string | null }>({ selectedId: null });
  readonly activeLocations = this.locationStore.activeLocations;
  readonly locationsLoading = this.locationStore.loading;

  loadLocations(): void {
    this.locationStore.loadActive();
  }

  loadInventory(locationId: string): void {
    this.loading.set(true);
    this.error.set(null);
    this.service.getInventory(locationId).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (l) => { this.lines.set(l); this.loading.set(false); },
      error: (err) => { this.error.set(parseError(err, 'Failed to load inventory')); this.loading.set(false); },
    });
  }

  adjust(request: InventoryAdjustmentRequest): Observable<InventoryAdjustmentResponse> {
    this.loading.set(true);
    this.error.set(null);
    return this.service.adjust(request).pipe(
      takeUntilDestroyed(this.destroyRef),
      finalize(() => this.loading.set(false)),
      tap((r) => { this.lastAdjustment.set(r); }),
      catchError((err) => {
        this.error.set(parseError(err, 'Adjustment failed'));
        throw err;
      }),
    );
  }

  clearError(): void { this.error.set(null); }
  clearSelection(): void { this.selection.set({ selectedId: null }); }
}
