import { computed, DestroyRef, Injectable, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { catchError, finalize, of } from 'rxjs';
import { ProductRepository } from '../data/product.repository';
import { ProductSummary } from '../models/product.model';
import { parseError } from '../../../core/utils/store-error.util';

@Injectable({ providedIn: 'root' })
export class ProductStore {
  private readonly repository = inject(ProductRepository);
  private readonly destroyRef = inject(DestroyRef);

  readonly product = signal<ProductSummary | null>(null);
  readonly loading = signal(false);
  readonly saving = signal(false);
  readonly error = signal<string | null>(null);
  readonly actionError = signal<string | null>(null);
  readonly empty = computed(() => !this.product() && !this.loading());
  readonly filters = signal<Record<string, unknown>>({});
  readonly pagination = signal<{ page: number; size: number; total: number }>({ page: 0, size: 20, total: 0 });
  readonly selection = signal<{ selectedId: string | null }>({ selectedId: null });

  getById(id: string): void {
    this.loading.set(true);
    this.error.set(null);
    this.repository.getById(id).pipe(
      takeUntilDestroyed(this.destroyRef),
      finalize(() => this.loading.set(false)),
      catchError((err) => {
        this.error.set(parseError(err, 'Failed to load product'));
        return of(null as unknown as ProductSummary);
      }),
    ).subscribe((p) => this.product.set(p));
  }

  refresh(): void { this.loading.set(true); }
  clearError(): void { this.error.set(null); }
  clearSelection(): void { this.selection.set({ selectedId: null }); }
}
