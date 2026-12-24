import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';
import { ApiUrlService } from '../../../core/services/api-url.service';
import type { DecisionResponse, DecisionTimelineResponse, EntityType } from './decision.models';

@Injectable({ providedIn: 'root' })
export class DecisionRepository {
  private readonly http = inject(HttpClient);
  private readonly apiUrl = inject(ApiUrlService);

  getDecisions(entityType: EntityType, entityId: string, asOf?: string): Observable<DecisionResponse> {
    const params = asOf ? new HttpParams().set('asOf', asOf) : undefined;
    return this.http.get<DecisionResponse>(
      this.apiUrl.url(`/admin/explain/decision/${entityType}/${entityId}`),
      { params },
    );
  }

  getTimeline(entityType: EntityType, entityId: string, from: string, to: string): Observable<DecisionTimelineResponse> {
    const params = new HttpParams().set('from', from).set('to', to);
    return this.http.get<DecisionTimelineResponse>(
      this.apiUrl.url(`/admin/explain/decision/${entityType}/${entityId}/timeline`),
      { params },
    );
  }
}
