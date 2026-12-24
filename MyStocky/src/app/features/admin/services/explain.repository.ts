import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { ApiUrlService } from '../../../core/services/api-url.service';
import type { ExplainResponse, EntityType } from './explain.models';

@Injectable({ providedIn: 'root' })
export class ExplainRepository {
  private readonly http = inject(HttpClient);
  private readonly apiUrl = inject(ApiUrlService);

  getExplanation(entityType: EntityType, entityId: string): Observable<ExplainResponse> {
    return this.http.get<ExplainResponse>(
      this.apiUrl.url(`/admin/explain/${entityType}/${entityId}`)
    );
  }
}
