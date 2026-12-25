import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { TranslateService } from '@ngx-translate/core';
import { Observable, map } from 'rxjs';
import { ApiUrlService } from '../../../core/services/api-url.service';
import { PagedResponse } from '../../../core/models/paged-response.model';
import { ListQuery } from '../../../core/models/list-query.model';
import { CategoryUpsertRequest, ProductCategory } from '../models/category.model';

interface BackendCategory {
  id?: string;
  nom?: string;
  description?: string;
  icon?: string;
  couleur?: string;
  parentId?: string | null;
  actif?: boolean;
  nombreEnfants?: number;
  nombreProduits?: number;
  nombreProduitsTotal?: number;
  valeurStockTotal?: number | string;
  valeurCommercialeTotal?: number | string;
  dateCreation?: string;
  dateModification?: string;
}

@Injectable({ providedIn: 'root' })
export class CategoryRepository {
  private readonly http = inject(HttpClient);
  private readonly api = inject(ApiUrlService);
  private readonly translate = inject(TranslateService);

  listByQuery(query: ListQuery): Observable<PagedResponse<ProductCategory>> {
    return this.list(query.search ?? '', query.page, query.pageSize);
  }

  list(query = '', page = 0, size = 10): Observable<PagedResponse<ProductCategory>> {
    let params = new HttpParams();
    if (query.trim()) {
      params = params.set('q', query.trim());
    }
    return this.http
      .get<PagedResponse<BackendCategory>>(this.api.url('/categories'), { params })
      .pipe(
        map((page) => ({
          content: (page.content ?? []).map((cat) => this.mapCategory(cat)),
          totalElements: page.totalElements ?? 0,
          totalPages: page.totalPages ?? 1,
          page: page.page ?? 0,
          pageSize: page.pageSize ?? size,
          hasNext: page.hasNext ?? false,
          hasPrevious: page.hasPrevious ?? false,
        }))
      );
  }

  all(): Observable<ProductCategory[]> {
    return this.http
      .get<BackendCategory[]>(this.api.url('/categories/all'))
      .pipe(map((categories) => categories.map((category) => this.mapCategory(category))));
  }

  getById(categoryId: string): Observable<ProductCategory> {
    return this.http
      .get<BackendCategory>(this.api.url(`/categories/${categoryId}`))
      .pipe(map((category) => this.mapCategory(category)));
  }

  create(request: CategoryUpsertRequest): Observable<ProductCategory> {
    return this.http
      .post<BackendCategory>(this.api.url('/categories'), request)
      .pipe(map((category) => this.mapCategory(category)));
  }

  update(categoryId: string, request: CategoryUpsertRequest): Observable<ProductCategory> {
    return this.http
      .put<BackendCategory>(this.api.url(`/categories/${categoryId}`), request)
      .pipe(map((category) => this.mapCategory(category)));
  }

  delete(categoryId: string): Observable<void> {
    return this.http.delete<void>(this.api.url(`/categories/${categoryId}`));
  }

  assignProducts(categoryId: string, productIds: string[]): Observable<void> {
    return this.http.patch<void>(this.api.url(`/categories/${categoryId}/produits`), {
      categorieId: categoryId,
      produitIds: productIds,
    });
  }

  private mapCategory(category: BackendCategory): ProductCategory {
    const productsCount = this.toNumber(category.nombreProduits);
    return {
      id: category.id ?? '',
      name: category.nom ?? this.translate.instant('categories.unnamedCategory'),
      description: category.description,
      icon: category.icon,
      color: category.couleur,
      parentId: category.parentId ?? null,
      active: category.actif !== false,
      childCount: category.nombreEnfants != null ? this.toNumber(category.nombreEnfants) : undefined,
      productsCount,
      totalProductsCount: category.nombreProduitsTotal != null ? this.toNumber(category.nombreProduitsTotal) : productsCount,
      stockValue: this.toNumber(category.valeurStockTotal),
      commercialValue: this.toNumber(category.valeurCommercialeTotal),
      createdAt: category.dateCreation,
      updatedAt: category.dateModification,
    };
  }

  private toNumber(value: number | string | undefined | null): number {
    const parsed = Number(value ?? 0);
    return Number.isFinite(parsed) ? parsed : 0;
  }
}

