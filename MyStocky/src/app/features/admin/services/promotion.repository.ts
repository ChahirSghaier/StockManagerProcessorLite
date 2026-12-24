import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { map } from 'rxjs/operators';
import { PromotionDefinition } from './promotion.models';
import { ApiUrlService } from '../../../core/services/api-url.service';
import { PagedResponse } from '../../../core/models/paged-response.model';
import { QueryParamsBuilder } from '../../../core/utils/query-params-builder';
import { PromotionListQuery } from '../models/promotion-list-query.model';

@Injectable({ providedIn: 'root' })
export class PromotionRepository {
  private readonly http = inject(HttpClient);
  private readonly api = inject(ApiUrlService);

  listByQuery(query: PromotionListQuery): Observable<PagedResponse<PromotionDefinition>> {
    const params = QueryParamsBuilder.from(query);
    return this.http.get<PagedResponse<PromotionDefinition>>(this.api.url('/admin/promotions'), { params });
  }

  list(): Observable<PagedResponse<PromotionDefinition>> {
    return this.http.get<PagedResponse<PromotionDefinition>>(this.api.url('/admin/promotions'));
  }

  getById(id: number): Observable<PromotionDefinition> {
    return this.http.get<PromotionDefinition>(this.api.url(`/admin/promotions/${id}`));
  }

  create(promo: PromotionDefinition): Observable<PromotionDefinition> {
    return this.http.post<PromotionDefinition>(this.api.url('/admin/promotions'), promo);
  }

  update(id: number, promo: PromotionDefinition): Observable<PromotionDefinition> {
    return this.http.put<PromotionDefinition>(this.api.url(`/admin/promotions/${id}`), promo);
  }

  delete(id: number): Observable<void> {
    return this.http.delete<void>(this.api.url(`/admin/promotions/${id}`));
  }
}
