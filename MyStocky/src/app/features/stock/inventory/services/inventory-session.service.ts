import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';
import { ApiUrlService } from '@core/services/api-url.service';
import { PagedResponse } from '@core/models/paged-response.model';
import { InventorySessionResponse, CreateInventorySessionRequest, RecordCountRequest, CancelSessionRequest } from '../models/inventory-session.model';
import { InventoryScope } from '../models/inventory-scope.enum';

@Injectable({ providedIn: 'root' })
export class InventorySessionService {
  private readonly http = inject(HttpClient);
  private readonly api = inject(ApiUrlService);

  create(request: CreateInventorySessionRequest): Observable<InventorySessionResponse> {
    return this.http.post<InventorySessionResponse>(this.api.url('/admin/inventory/sessions'), request);
  }

  open(id: string): Observable<InventorySessionResponse> {
    return this.http.post<InventorySessionResponse>(this.api.url(`/admin/inventory/sessions/${encodeURIComponent(id)}/open`), {});
  }

  recordCount(request: RecordCountRequest): Observable<InventorySessionResponse> {
    const { sessionId, ...body } = request;
    return this.http.post<InventorySessionResponse>(
      this.api.url(`/admin/inventory/sessions/${encodeURIComponent(sessionId)}/record-count`),
      body,
    );
  }

  submit(id: string): Observable<InventorySessionResponse> {
    return this.http.post<InventorySessionResponse>(this.api.url(`/admin/inventory/sessions/${encodeURIComponent(id)}/submit`), {});
  }

  approve(id: string): Observable<InventorySessionResponse> {
    return this.http.post<InventorySessionResponse>(this.api.url(`/admin/inventory/sessions/${encodeURIComponent(id)}/approve`), {});
  }

  cancel(id: string, reason?: string): Observable<InventorySessionResponse> {
    return this.http.post<InventorySessionResponse>(
      this.api.url(`/admin/inventory/sessions/${encodeURIComponent(id)}/cancel`),
      { reason } as CancelSessionRequest,
    );
  }

  getById(id: string): Observable<InventorySessionResponse> {
    return this.http.get<InventorySessionResponse>(this.api.url(`/admin/inventory/sessions/${encodeURIComponent(id)}`));
  }

  list(scope?: InventoryScope, page = 0, pageSize = 20): Observable<PagedResponse<InventorySessionResponse>> {
    let params = new HttpParams().set('page', page).set('pageSize', pageSize);
    if (scope) params = params.set('scope', scope);
    return this.http.get<PagedResponse<InventorySessionResponse>>(this.api.url('/admin/inventory/sessions'), { params });
  }
}
