import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { ApiUrlService } from '../../../core/services/api-url.service';
import type { PricingDashboardResponse } from './pricing-analytics.models';

@Injectable({ providedIn: 'root' })
export class PricingAnalyticsRepository {
  private readonly http = inject(HttpClient);
  private readonly apiUrl = inject(ApiUrlService);

  getDashboard(): Observable<PricingDashboardResponse> {
    return this.http.get<PricingDashboardResponse>(this.apiUrl.url('/admin/pricing-analytics/dashboard'));
  }
}
