import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { ApiUrlService } from '../../../core/services/api-url.service';
import { PagedResponse } from '../../../core/models/paged-response.model';
import { QueryParamsBuilder } from '../../../core/utils/query-params-builder';
import { CreateReservationRequest, InventoryAvailabilityResponse, ReservationResponse } from '../models/reservation.model';
import { ReservationListQuery } from '../models/reservation-list-query.model';

@Injectable({ providedIn: 'root' })
export class InventoryReservationService {
  private readonly http = inject(HttpClient);
  private readonly api = inject(ApiUrlService);

  private base(): string {
    return '/admin/inventory/reservations';
  }

  create(request: CreateReservationRequest): Observable<ReservationResponse> {
    return this.http.post<ReservationResponse>(this.api.url(this.base()), request);
  }

  cancel(id: string): Observable<ReservationResponse> {
    return this.http.post<ReservationResponse>(this.api.url(`${this.base()}/${encodeURIComponent(id)}/cancel`), {});
  }

  consume(id: string): Observable<ReservationResponse> {
    return this.http.post<ReservationResponse>(this.api.url(`${this.base()}/${encodeURIComponent(id)}/consume`), {});
  }

  getById(id: string): Observable<ReservationResponse> {
    return this.http.get<ReservationResponse>(this.api.url(`${this.base()}/${encodeURIComponent(id)}`));
  }

  list(query?: ReservationListQuery): Observable<PagedResponse<ReservationResponse>> {
    const params = QueryParamsBuilder.from(query ?? { page: 0, pageSize: 20 }, {
      status: query?.status,
      productId: query?.productId,
      locationCode: query?.locationCode,
      dateFrom: query?.dateFrom,
      dateTo: query?.dateTo,
    });
    return this.http.get<PagedResponse<ReservationResponse>>(this.api.url(this.base()), { params });
  }

  getAvailability(productId: string, unit?: string): Observable<InventoryAvailabilityResponse> {
    let params = new HttpParams();
    if (unit) params = params.set('unit', unit);
    return this.http.get<InventoryAvailabilityResponse>(
      this.api.url(`${this.base()}/availability/${encodeURIComponent(productId)}`), { params },
    );
  }
}
