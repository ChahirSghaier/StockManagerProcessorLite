import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { ApiUrlService } from '@core/services/api-url.service';
import { PagedResponse } from '@core/models/paged-response.model';
import { QueryParamsBuilder } from '@core/utils/query-params-builder';
import {
  ReturnOrderResponse, CreateReturnOrderRequest, CompleteResult,
} from '@models/return.model';
import { ReturnListQuery } from '@models/return-list-query.model';

@Injectable({ providedIn: 'root' })
export class ReturnService {
  private readonly http = inject(HttpClient);
  private readonly api = inject(ApiUrlService);

  listReturns(query?: ReturnListQuery): Observable<PagedResponse<ReturnOrderResponse>> {
    const params = QueryParamsBuilder.from(query ?? { page: 0, pageSize: 20 }, {
      status: query?.status,
      direction: query?.returnDirection,
      locationCode: query?.locationCode,
    });
    return this.http.get<PagedResponse<ReturnOrderResponse>>(this.api.url('/admin/returns'), { params });
  }

  getReturn(id: string): Observable<ReturnOrderResponse> {
    return this.http.get<ReturnOrderResponse>(this.api.url(`/admin/returns/${id}`));
  }

  createReturn(request: CreateReturnOrderRequest): Observable<{ returnOrderId: string }> {
    return this.http.post<{ returnOrderId: string }>(this.api.url('/admin/returns'), request);
  }

  confirmReturn(id: string): Observable<{ returnOrderId: string; status: string }> {
    return this.http.post<{ returnOrderId: string; status: string }>(this.api.url(`/admin/returns/${id}/confirm`), {});
  }

  completeReturn(id: string): Observable<CompleteResult> {
    return this.http.post<CompleteResult>(this.api.url(`/admin/returns/${id}/complete`), {});
  }

  cancelReturn(id: string): Observable<{ returnOrderId: string; status: string }> {
    return this.http.post<{ returnOrderId: string; status: string }>(this.api.url(`/admin/returns/${id}/cancel`), {});
  }
}
