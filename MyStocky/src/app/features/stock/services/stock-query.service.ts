import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, catchError, map, of } from 'rxjs';
import { PagedResponse } from '@core/models/paged-response.model';
import { ApiUrlService } from '@core/services/api-url.service';
import { AuthSessionService } from '@core/services/auth-session.service';
import { CreateLocationCommand, LocationPolicy, LocationTreeNode } from '../models/location.model';
import {
  DefaultLocationResponse,
  LocationProductsFilter,
  SpringPage,
  StockLocationProductQuantity,
  StockLocationSummary,
  StockLocationUpdateRequest,
  StockMovement,
  StockMovementFilter,
  springPageToPagedResponse,
} from '../models/stock.model';

@Injectable({ providedIn: 'root' })
export class StockQueryService {
  private readonly http = inject(HttpClient);
  private readonly api = inject(ApiUrlService);
  private readonly session = inject(AuthSessionService);

  /**
   * Séparation stricte Admin/Agent : préfixe choisi selon le rôle (E4).
   * Les agents n'atteignent jamais les endpoints admin (même en GET).
   */
  private locationBase(): string {
    return this.session.role() === 'ADMIN' ? '/admin/stock/locations' : '/agent/stock/locations';
  }

  getTree(): Observable<LocationTreeNode[]> {
    return this.http.get<LocationTreeNode[]>(this.api.url(this.locationBase() + '/tree'));
  }

  getPolicy(): Observable<LocationPolicy> {
    return this.http.get<LocationPolicy>(this.api.url(this.locationBase() + '/policy'));
  }

  getDefaultLocation(): Observable<DefaultLocationResponse | null> {
    return this.http.get<DefaultLocationResponse>(this.api.url(this.locationBase() + '/default'));
  }

  getSalesStockLocation(): Observable<{ locationId?: string; locationCode: string; label?: string } | null> {
    return this.http.get<{ locationId?: string; locationCode: string; label?: string }>(
      this.api.url('/sales/stock-location'),
    ).pipe(catchError(() => of(null)));
  }

  listActiveLocations(): Observable<StockLocationSummary[]> {
    return this.http.get<StockLocationSummary[]>(this.api.url(this.locationBase() + '/active'));
  }

  createLocation(command: CreateLocationCommand): Observable<StockLocationSummary> {
    return this.http.post<StockLocationSummary>(this.api.url('/admin/stock/locations'), command);
  }

  updateLocation(locationCode: string, request: StockLocationUpdateRequest): Observable<StockLocationSummary> {
    return this.http.patch<StockLocationSummary>(
      this.api.url(`/admin/stock/locations/${encodeURIComponent(locationCode)}`), request,
    );
  }

  archiveLocation(locationCode: string): Observable<void> {
    return this.http.delete<void>(this.api.url(`/admin/stock/locations/${encodeURIComponent(locationCode)}`));
  }

  listLocationProducts(
    locationCode: string, filter: LocationProductsFilter = {},
  ): Observable<PagedResponse<StockLocationProductQuantity>> {
    const encoded = encodeURIComponent(locationCode);
    return this.http
      .get<SpringPage<StockLocationProductQuantity>>(
        this.api.url(`${this.locationBase()}/${encoded}/products`),
        { params: this.toParams(filter, { page: 0, size: 20 }) },
      )
      .pipe(map((page) => springPageToPagedResponse(page)));
  }

  listLocationMovements(
    locationCode: string, filter: StockMovementFilter = {},
  ): Observable<PagedResponse<StockMovement>> {
    const encoded = encodeURIComponent(locationCode);
    return this.http
      .get<SpringPage<StockMovement>>(
        this.api.url(`${this.locationBase()}/${encoded}/movements`),
        { params: this.toParams(filter, { page: 0, size: 20 }) },
      )
      .pipe(map((page) => springPageToPagedResponse(page)));
  }

  listRecentMovements(filter: StockMovementFilter = {}): Observable<PagedResponse<StockMovement>> {
    return this.http
      .get<SpringPage<StockMovement>>(this.api.url('/produits/stock-movements/recent'), {
        params: this.toParams(filter, { page: 0, size: 20 }),
      })
      .pipe(map((page) => springPageToPagedResponse(page)));
  }

  listProductMovements(productId: string, filter: StockMovementFilter = {}): Observable<PagedResponse<StockMovement>> {
    return this.http
      .get<SpringPage<StockMovement>>(
        this.api.url(`/produits/${encodeURIComponent(productId)}/stock-movements`),
        { params: this.toParams(filter, { page: 0, size: 20 }) },
      )
      .pipe(map((page) => springPageToPagedResponse(page)));
  }

  private toParams<T extends object>(source: T, defaults: Record<string, string | number>): HttpParams {
    const merged = { ...defaults, ...source } as Record<string, string | number | boolean | undefined | null>;
    return Object.entries(merged).reduce((params, [key, value]) => {
      if (value === undefined || value === null || value === '') return params;
      return params.set(key, String(value));
    }, new HttpParams());
  }
}
