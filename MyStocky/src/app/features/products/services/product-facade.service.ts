import { Injectable, computed, inject, signal } from '@angular/core';
import { Observable, catchError, finalize, of, tap } from 'rxjs';
import { ProductPage, ProductRepository } from '../data/product.repository';
import { ProductListQuery } from '../models/product-list-query.model';
import { ProductSummary } from '../models/product.model';

@Injectable({ providedIn: 'root' })
export class ProductFacadeService {
  private readonly repository = inject(ProductRepository);

  private readonly state = signal<ProductListQuery>({ page: 0, pageSize: 12 });

  readonly query = this.state.asReadonly();
  readonly products = signal<ProductSummary[]>([]);
  readonly loading = signal(false);
  readonly error = signal<string | null>(null);
  readonly totalElements = signal(0);
  readonly totalPages = signal(0);
  readonly page = computed(() => this.query().page);
  readonly pageSize = computed(() => this.query().pageSize);
  readonly lastQuery = signal('');

  updateQuery(partial: Partial<ProductListQuery>): void {
    this.state.update((current) => ({ ...current, ...partial }));
  }

  reload(): void {
    const q = this.state();
    this.lastQuery.set(q.search ?? '');
    this.loading.set(true);
    this.error.set(null);
    this.repository.listByQuery(q).pipe(
      catchError(() => {
        this.error.set('Catalogue indisponible. Verifiez le serveur ou les droits.');
        return of({ content: [], totalElements: 0, totalPages: 0, number: q.page, size: q.pageSize });
      }),
      tap((result) => {
        this.products.set(result.content ?? []);
        this.totalElements.set(result.totalElements ?? 0);
        this.totalPages.set(result.totalPages ?? 0);
      }),
      finalize(() => this.loading.set(false)),
    ).subscribe();
  }

  search(query = '', page = 0, size = this.pageSize()): Observable<ProductPage> {
    this.loading.set(true);
    this.error.set(null);
    this.lastQuery.set(query.trim());
    return this.repository.search(query, page, size).pipe(
      catchError(() => {
        this.error.set('Catalogue indisponible. Verifiez le serveur ou les droits.');
        return of({ content: [], totalElements: 0, totalPages: 0, number: page, size });
      }),
      tap((result) => {
        this.products.set(result.content ?? []);
        this.totalElements.set(result.totalElements ?? 0);
        this.totalPages.set(result.totalPages ?? 0);
      }),
      finalize(() => this.loading.set(false)),
    );
  }
}
