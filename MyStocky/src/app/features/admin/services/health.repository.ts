import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { ApiUrlService } from '../../../core/services/api-url.service';
import type { DecisionMetricsDetail, HealthResponse } from './health.models';

@Injectable({ providedIn: 'root' })
export class HealthRepository {
  constructor(private readonly http: HttpClient, private readonly apiUrl: ApiUrlService) {}

  getHealth() {
    return this.http.get<HealthResponse>(this.apiUrl.url('admin/health'));
  }

  getDecisionMetrics() {
    return this.http.get<DecisionMetricsDetail>(this.apiUrl.url('admin/decisions/metrics'));
  }
}
