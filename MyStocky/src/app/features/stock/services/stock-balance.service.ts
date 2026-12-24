import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { ApiUrlService } from '@core/services/api-url.service';
import { PagedResponse } from '@core/models/paged-response.model';
import { StockBalanceEntry, StockBalancePerLocation, StockBalanceSummary } from '../models/stock-balance.model';
import {
  AbcAnalysisResponse, DeadStockDTO, ProductHealthScoreDTO, ProductProfitabilityDTO, ProductRotationDTO, RecommendationResponse,
} from '../models/stock-kpi.model';

@Injectable({ providedIn: 'root' })
export class StockBalanceService {
  private readonly http = inject(HttpClient);
  private readonly api = inject(ApiUrlService);

  getSummary(): Observable<StockBalanceSummary> {
    return this.http.get<StockBalanceSummary>(this.api.url('/stock/balances/summary'));
  }

  getPerLocationSummary(): Observable<StockBalancePerLocation[]> {
    return this.http.get<StockBalancePerLocation[]>(this.api.url('/stock/balances/per-location'));
  }

  findByProductId(productId: string): Observable<StockBalanceEntry[]> {
    return this.http.get<StockBalanceEntry[]>(this.api.url(`/stock/balances/product/${productId}`));
  }

  findByLocationCode(locationCode: string): Observable<StockBalanceEntry[]> {
    return this.http.get<StockBalanceEntry[]>(this.api.url(`/stock/balances/location/${locationCode}`));
  }

  getRotation(days = 90, limit = 50): Observable<ProductRotationDTO[]> {
    return this.http.get<ProductRotationDTO[]>(this.api.url(`/dashboard/rotation-stock?days=${days}&limit=${limit}`));
  }

  getDeadStock(days = 90): Observable<DeadStockDTO[]> {
    return this.http.get<DeadStockDTO[]>(this.api.url(`/dashboard/dead-stock?days=${days}`));
  }

  getAbcAnalysis(days = 90): Observable<AbcAnalysisResponse> {
    return this.http.get<AbcAnalysisResponse>(this.api.url(`/dashboard/abc-analysis?days=${days}`));
  }

  getProductProfitability(days = 90, limit = 50): Observable<ProductProfitabilityDTO[]> {
    return this.http.get<ProductProfitabilityDTO[]>(this.api.url(`/dashboard/product-profitability?days=${days}&limit=${limit}`));
  }

  getProductHealth(days = 90, page = 0, pageSize = 20): Observable<PagedResponse<ProductHealthScoreDTO>> {
    return this.http.get<PagedResponse<ProductHealthScoreDTO>>(this.api.url(`/dashboard/product-health?days=${days}&page=${page}&pageSize=${pageSize}`));
  }

  getRecommendations(days = 90): Observable<RecommendationResponse> {
    return this.http.get<RecommendationResponse>(this.api.url(`/dashboard/recommendations?days=${days}`));
  }
}
