import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { ApiUrlService } from '../../../core/services/api-url.service';
import { PagedResponse } from '../../../core/models/paged-response.model';
import { DashboardAggregateResponse, DashboardResponse, DashboardStatistics } from '../models/dashboard.model';
import { ProductProfitabilityDTO, DeadStockDTO, AbcAnalysisResponse, ProductHealthScoreDTO, RecommendationResponse } from '../../stock/models/stock-kpi.model';

@Injectable({ providedIn: 'root' })
export class DashboardRepository {
  private readonly http = inject(HttpClient);
  private readonly api = inject(ApiUrlService);

  getDashboard(): Observable<DashboardResponse> {
    return this.http.get<DashboardResponse>(this.api.url('/dashboard'));
  }

  getAggregate(period?: string): Observable<DashboardAggregateResponse> {
    let params: HttpParams | undefined;
    if (period) {
      params = (params ?? new HttpParams()).set('period', period);
    }
    return this.http.get<DashboardAggregateResponse>(this.api.url('/dashboard/aggregate'), { params });
  }

  getActivities(limit = 12): Observable<DashboardResponse> {
    const params = new HttpParams().set('limit', limit);
    return this.http.get<DashboardResponse>(this.api.url('/dashboard/activities'), { params });
  }

  getStatistics(): Observable<DashboardStatistics> {
    return this.http.get<DashboardStatistics>(this.api.url('/dashboard/statistics'));
  }

  getProductProfitability(days = 90, limit = 50): Observable<ProductProfitabilityDTO[]> {
    const params = new HttpParams().set('days', days).set('limit', limit);
    return this.http.get<ProductProfitabilityDTO[]>(this.api.url('/dashboard/product-profitability'), { params });
  }

  getDeadStock(days = 90): Observable<DeadStockDTO[]> {
    const params = new HttpParams().set('days', days);
    return this.http.get<DeadStockDTO[]>(this.api.url('/dashboard/dead-stock'), { params });
  }

  getAbcAnalysis(days = 90): Observable<AbcAnalysisResponse> {
    const params = new HttpParams().set('days', days);
    return this.http.get<AbcAnalysisResponse>(this.api.url('/dashboard/abc-analysis'), { params });
  }

  getProductHealth(days = 90, page = 0, pageSize = 20): Observable<PagedResponse<ProductHealthScoreDTO>> {
    const params = new HttpParams().set('days', days).set('page', page).set('pageSize', pageSize);
    return this.http.get<PagedResponse<ProductHealthScoreDTO>>(this.api.url('/dashboard/product-health'), { params });
  }

  getRecommendations(days = 90): Observable<RecommendationResponse> {
    const params = new HttpParams().set('days', days);
    return this.http.get<RecommendationResponse>(this.api.url('/dashboard/recommendations'), { params });
  }
}
