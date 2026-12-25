import { HttpClient, HttpHeaders, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { map } from 'rxjs/operators';
import { ApiUrlService } from '@core/services/api-url.service';
import { PagedResponse } from '@core/models/paged-response.model';
import {
  SpringPage,
  StockAdjustmentRequest,
  StockAuditFilter,
  StockAuditResponse,
  StockEntryRequest,
  StockExitRequest,
  StockInitializeRequest,
  StockMovement,
  StockMovementFilter,
  StockMovementResult,
  springPageToPagedResponse,
} from '@models/stock.model';

@Injectable({ providedIn: 'root' })
export class StockMovementService {
  private readonly http = inject(HttpClient);
  private readonly api = inject(ApiUrlService);

  getProductMovements(productId: string, filter: StockMovementFilter = {}): Observable<PagedResponse<StockMovement>> {
    return this.http
      .get<SpringPage<StockMovement>>(this.api.url(`/produits/${encodeURIComponent(productId)}/stock-movements`), {
        params: this.toParams(filter, { page: 0, size: 20 }),
      })
      .pipe(map((page) => springPageToPagedResponse(page)));
  }

  auditMovements(filter: StockAuditFilter = {}): Observable<StockAuditResponse> {
    return this.http.get<StockAuditResponse>(this.api.url('/stock/audit/movements'), {
      params: this.toParams(filter, { page: 0, pageSize: 25 }),
    });
  }

  entryStock(request: StockEntryRequest): Observable<StockMovementResult> {
    const headers = this.idempotencyHeaders(request.idempotencyKey);
    return this.http.post<StockMovementResult>(this.api.url('/stock/entry'), request, { headers });
  }

  exitStock(request: StockExitRequest): Observable<StockMovementResult> {
    const headers = this.idempotencyHeaders(request.idempotencyKey);
    return this.http.post<StockMovementResult>(this.api.url('/stock/exit'), request, { headers });
  }

  adjustStock(request: StockAdjustmentRequest): Observable<StockMovementResult> {
    const headers = this.idempotencyHeaders(request.idempotencyKey);
    return this.http.post<StockMovementResult>(this.api.url('/stock/adjustment'), request, { headers });
  }

  initializeStock(request: StockInitializeRequest): Observable<StockMovementResult> {
    const headers = this.idempotencyHeaders(request.idempotencyKey);
    return this.http.post<StockMovementResult>(this.api.url('/stock/initialize'), request, { headers });
  }

  private idempotencyHeaders(idempotencyKey?: string): HttpHeaders {
    if (!idempotencyKey) return new HttpHeaders();
    return new HttpHeaders().set('Idempotency-Key', idempotencyKey);
  }

  private toParams<T extends object>(source: T, defaults: Record<string, string | number>): HttpParams {
    const merged = { ...defaults, ...source } as Record<string, string | number | boolean | undefined | null>;
    return Object.entries(merged).reduce((params, [key, value]) => {
      if (value === undefined || value === null || value === '') {
        return params;
      }
      return params.set(key, String(value));
    }, new HttpParams());
  }
}
