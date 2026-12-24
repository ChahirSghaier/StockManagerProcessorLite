import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { ApiUrlService } from '@core/services/api-url.service';
import { PagedResponse } from '@core/models/paged-response.model';
import { QueryParamsBuilder } from '@core/utils/query-params-builder';
import {
  TransferRequest, TransferResponse,
  TransferOrderResponse, CreateTransferOrderRequest,
} from '@models/transfer.model';
import { TransferListQuery } from '@models/transfer-list-query.model';

@Injectable({ providedIn: 'root' })
export class TransferService {
  private readonly http = inject(HttpClient);
  private readonly api = inject(ApiUrlService);

  transfer(request: TransferRequest): Observable<TransferResponse> {
    return this.http.post<TransferResponse>(this.api.url('/admin/stock/transfers'), request);
  }

  listTransfers(query?: TransferListQuery): Observable<PagedResponse<TransferOrderResponse>> {
    const params = QueryParamsBuilder.from(query ?? { page: 0, pageSize: 20 }, {
      sourceLocation: query?.sourceLocation,
      destinationLocation: query?.destinationLocation,
      dateFrom: query?.dateFrom,
      dateTo: query?.dateTo,
      status: query?.status,
    });
    return this.http.get<PagedResponse<TransferOrderResponse>>(this.api.url('/admin/transfers'), { params });
  }

  getTransfer(id: string): Observable<TransferOrderResponse> {
    return this.http.get<TransferOrderResponse>(this.api.url(`/admin/transfers/${id}`));
  }

  createTransferOrder(request: CreateTransferOrderRequest): Observable<TransferOrderResponse> {
    return this.http.post<TransferOrderResponse>(this.api.url('/admin/transfers'), request);
  }

  executeTransfer(id: string): Observable<TransferOrderResponse> {
    return this.http.post<TransferOrderResponse>(this.api.url(`/admin/transfers/${id}/execute`), {});
  }

  cancelTransfer(id: string): Observable<TransferOrderResponse> {
    return this.http.post<TransferOrderResponse>(this.api.url(`/admin/transfers/${id}/cancel`), {});
  }
}
