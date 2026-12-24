import { DestroyRef, Injectable, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { catchError, finalize, of } from 'rxjs';
import { parseError } from '../../../core/utils/store-error.util';
import { PagedResponse } from '../../../core/models/paged-response.model';
import { CategoryRepository } from '../data/category.repository';
import { ProductCategory } from '../models/category.model';
import { StockQueryService } from '../../stock/services/stock-query.service';
import { StockMovement } from '../../stock/models/stock.model';

@Injectable({ providedIn: 'root' })
export class ProductsStore {
  private readonly categoryRepository = inject(CategoryRepository);
  private readonly stockQueryService = inject(StockQueryService);
  private readonly destroyRef = inject(DestroyRef);

  readonly categories = signal<ProductCategory[]>([]);
  readonly selectedMovements = signal<StockMovement[]>([]);
  readonly selectedMovementsLoading = signal(false);
  readonly loading = signal(false);
  readonly saving = signal(false);
  readonly error = signal<string | null>(null);
  readonly actionError = signal<string | null>(null);
  readonly empty = computed(() => this.categories().length === 0 && !this.loading());
  readonly filters = signal<Record<string, unknown>>({});
  readonly pagination = signal<{ page: number; size: number; total: number }>({ page: 0, size: 20, total: 0 });
  readonly selection = signal<{ selectedId: string | null }>({ selectedId: null });

  load(): void { this.loadCategories(); }
  refresh(): void { this.loadCategories(); }

  loadCategories(): void {
    this.loading.set(true);
    this.error.set(null);
    this.categoryRepository.all().pipe(
      takeUntilDestroyed(this.destroyRef),
      finalize(() => this.loading.set(false)),
      catchError((err) => {
        this.error.set(parseError(err, 'Failed to load categories'));
        return of([] as ProductCategory[]);
      }),
    ).subscribe((cats) => this.categories.set(cats));
  }

  loadSelectedMovements(productId: string): void {
    this.selectedMovementsLoading.set(true);
    this.stockQueryService.listProductMovements(productId, { page: 0, size: 5 }).pipe(
      takeUntilDestroyed(this.destroyRef),
      finalize(() => this.selectedMovementsLoading.set(false)),
      catchError((err) => {
        this.error.set(parseError(err, 'Failed to load movements'));
        return of({ content: [] } as unknown as PagedResponse<StockMovement>);
      }),
    ).subscribe((res) => this.selectedMovements.set((res as any)?.content ?? []));
  }

  setFilters(f: Record<string, unknown>): void { this.filters.set(f); }
  resetFilters(): void { this.filters.set({}); }
  setPage(page: number): void { this.pagination.update(p => ({ ...p, page })); }
  select(id: string): void { this.selection.set({ selectedId: id }); }
  clearSelection(): void { this.selection.set({ selectedId: null }); }
  clearError(): void { this.error.set(null); }
  clearActionError(): void { this.actionError.set(null); }
}
