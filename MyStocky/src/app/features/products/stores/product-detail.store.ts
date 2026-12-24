import { DestroyRef, Injectable, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Observable, catchError, finalize, of, tap } from 'rxjs';
import { EMPTY_PAGE, PagedResponse } from '../../../core/models/paged-response.model';
import { ProductRepository } from '../data/product.repository';
import { CategoryRepository } from '../data/category.repository';
import { ProductCategory } from '../models/category.model';
import { ProductCreateRequest, ProductSummary } from '../models/product.model';
import { ProductIntentFactory } from '../services/product-intent.factory';
import { StockQueryService } from '../../stock/services/stock-query.service';
import { StockMovement } from '../../stock/models/stock.model';
import { parseError } from '../../../core/utils/store-error.util';

@Injectable({ providedIn: 'root' })
export class ProductDetailStore {
  private readonly repository = inject(ProductRepository);
  private readonly categoryRepository = inject(CategoryRepository);
  private readonly stockQueryService = inject(StockQueryService);
  private readonly intentFactory = inject(ProductIntentFactory);
  private readonly destroyRef = inject(DestroyRef);

  readonly product = signal<ProductSummary | null>(null);
  readonly categories = signal<ProductCategory[]>([]);
  readonly movements = signal<PagedResponse<StockMovement>>(EMPTY_PAGE);
  readonly loading = signal(false);
  readonly error = signal<string | null>(null);
  readonly movementsLoading = signal(false);
  readonly saving = signal(false);
  readonly actionError = signal<string | null>(null);
  readonly empty = computed(() => this.product() === null && !this.loading());
  readonly filters = signal<Record<string, unknown>>({});
  readonly pagination = signal<{ page: number; size: number; total: number }>({ page: 0, size: 20, total: 0 });
  readonly selection = signal<{ selectedId: string | null }>({ selectedId: null });

  load(productId: string): void { this.loadProduct(productId); }
  refresh(productId: string): void { this.loadProduct(productId); }

  loadProduct(productId: string): void {
    this.loading.set(true);
    this.error.set(null);
    this.repository.getById(productId).pipe(
      takeUntilDestroyed(this.destroyRef),
      finalize(() => this.loading.set(false)),
      catchError((err) => {
        this.error.set(parseError(err, 'Failed to load product'));
        return of(null as unknown as ProductSummary);
      }),
    ).subscribe((p) => this.product.set(p));
  }

  loadCategories(): void {
    this.categoryRepository.all().pipe(
      takeUntilDestroyed(this.destroyRef),
      catchError((err) => {
        this.error.set(parseError(err, 'Failed to load categories'));
        return of([] as ProductCategory[]);
      }),
    ).subscribe((cats) => this.categories.set(cats));
  }

  loadProductMovements(productId: string): void {
    this.movementsLoading.set(true);
    this.error.set(null);
    this.stockQueryService.listProductMovements(productId, { page: 0, size: 8 }).pipe(
      takeUntilDestroyed(this.destroyRef),
      finalize(() => this.movementsLoading.set(false)),
      catchError((err) => {
        this.error.set(parseError(err, 'Failed to load movements'));
        return of(EMPTY_PAGE as PagedResponse<StockMovement>);
      }),
    ).subscribe((m) => this.movements.set(m));
  }

  update(productId: string, request: ProductCreateRequest): Observable<ProductSummary | null> {
    this.saving.set(true);
    this.actionError.set(null);
    this.intentFactory.update(productId, request as unknown as Record<string, unknown>);
    return this.repository.update(productId, request).pipe(
      takeUntilDestroyed(this.destroyRef),
      finalize(() => this.saving.set(false)),
      tap((updated) => {
        if (updated) this.product.set(updated);
      }),
      catchError((err) => {
        this.actionError.set(parseError(err, 'Failed to update product'));
        throw err;
      }),
    );
  }

  archive(productId: string): Observable<void> {
    this.saving.set(true);
    this.actionError.set(null);
    this.intentFactory.archive(productId);
    return this.repository.deleteProduct(productId).pipe(
      takeUntilDestroyed(this.destroyRef),
      finalize(() => this.saving.set(false)),
      tap(() => {
        this.product.update((product) => product?.id === productId ? { ...product, active: false, status: 'inactif' } : product);
      }),
      catchError((err) => {
        this.actionError.set(parseError(err, 'Failed to archive product'));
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
