import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { ApiUrlService } from '@core/services/api-url.service';
import { PagedResponse } from '@core/models/paged-response.model';
import { LocationTreeNode, CreateLocationCommand, LocationUpdateRequest, LocationPolicy } from '@models/location.model';
import { DefaultLocationResponse, StockLocationSummary, StockLocationProductQuantity, StockMovement, StockMovementFilter, LocationProductsFilter } from '@models/stock.model';
import { StockQueryService } from './stock-query.service';

@Injectable({ providedIn: 'root' })
export class LocationService {
  private readonly http = inject(HttpClient);
  private readonly api = inject(ApiUrlService);
  private readonly stockQuery = inject(StockQueryService);

  getTree(): Observable<LocationTreeNode[]> {
    return this.stockQuery.getTree();
  }

  getPolicy(): Observable<LocationPolicy> {
    return this.stockQuery.getPolicy();
  }

  getDefaultLocation(): Observable<DefaultLocationResponse | null> {
    return this.stockQuery.getDefaultLocation();
  }

  listActive(): Observable<StockLocationSummary[]> {
    return this.stockQuery.listActiveLocations();
  }

  create(command: CreateLocationCommand): Observable<StockLocationSummary> {
    return this.stockQuery.createLocation(command);
  }

  update(locationCode: string, request: LocationUpdateRequest): Observable<StockLocationSummary> {
    return this.stockQuery.updateLocation(locationCode, request);
  }

  archive(locationCode: string): Observable<void> {
    return this.stockQuery.archiveLocation(locationCode);
  }

  listProducts(locationCode: string, filter: LocationProductsFilter = {}): Observable<PagedResponse<StockLocationProductQuantity>> {
    return this.stockQuery.listLocationProducts(locationCode, filter);
  }

  listMovements(locationCode: string, filter: StockMovementFilter = {}): Observable<PagedResponse<StockMovement>> {
    return this.stockQuery.listLocationMovements(locationCode, filter);
  }
}
