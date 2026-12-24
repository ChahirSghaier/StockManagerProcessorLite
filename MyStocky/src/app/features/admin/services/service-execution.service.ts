import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { ApiUrlService } from '@core/services/api-url.service';
import { PagedResponse } from '../../../core/models/paged-response.model';
import { QueryParamsBuilder } from '../../../core/utils/query-params-builder';
import { ServiceExecutionResponse, CreateServiceExecutionRequest } from '../models/service-execution.model';
import { ServiceExecutionListQuery } from '../models/service-execution-list-query.model';

@Injectable({ providedIn: 'root' })
export class ServiceExecutionService {
  private readonly http = inject(HttpClient);
  private readonly api = inject(ApiUrlService);

  listExecutions(query?: ServiceExecutionListQuery): Observable<PagedResponse<ServiceExecutionResponse>> {
    const params = QueryParamsBuilder.from(query ?? { page: 0, pageSize: 20 }, {
      status: query?.status,
      dateFrom: query?.dateFrom,
      dateTo: query?.dateTo,
      technician: query?.technician,
      customer: query?.customer,
      locationCode: query?.locationCode,
    });
    return this.http.get<PagedResponse<ServiceExecutionResponse>>(this.api.url('/admin/services/executions'), { params });
  }

  getExecution(id: string): Observable<ServiceExecutionResponse> {
    return this.http.get<ServiceExecutionResponse>(this.api.url(`/admin/services/executions/${id}`));
  }

  createExecution(request: CreateServiceExecutionRequest): Observable<ServiceExecutionResponse> {
    return this.http.post<ServiceExecutionResponse>(this.api.url('/admin/services/executions'), request);
  }

  startExecution(id: string): Observable<ServiceExecutionResponse> {
    return this.http.patch<ServiceExecutionResponse>(this.api.url(`/admin/services/executions/${id}/start`), {});
  }

  completeExecution(id: string): Observable<ServiceExecutionResponse> {
    return this.http.patch<ServiceExecutionResponse>(this.api.url(`/admin/services/executions/${id}/complete`), {});
  }

  cancelExecution(id: string, reason?: string): Observable<ServiceExecutionResponse> {
    return this.http.patch<ServiceExecutionResponse>(this.api.url(`/admin/services/executions/${id}/cancel`), { reason });
  }

  deleteExecution(id: string): Observable<void> {
    return this.http.delete<void>(this.api.url(`/admin/services/executions/${id}`));
  }

  getExecutionsByInvoice(invoiceId: string): Observable<ServiceExecutionResponse[]> {
    return this.http.get<ServiceExecutionResponse[]>(this.api.url(`/admin/services/executions/by-invoice/${invoiceId}`));
  }
}
