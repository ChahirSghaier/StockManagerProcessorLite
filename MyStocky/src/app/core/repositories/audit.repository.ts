import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { AuditListFilter, AuditLog } from '../models/audit.model';
import { PagedResponse } from '../models/paged-response.model';
import { ApiUrlService } from '../services/api-url.service';

@Injectable({ providedIn: 'root' })
export class AuditRepository {
  private readonly http = inject(HttpClient);
  private readonly api = inject(ApiUrlService);

  list(filter: AuditListFilter = {}): Observable<PagedResponse<AuditLog>> {
    return this.http.get<PagedResponse<AuditLog>>(this.api.url('/audits'), {
      params: this.toParams({ page: 0, pageSize: 10, ...filter }),
    });
  }

  export(filter: AuditListFilter = {}, format: 'PDF' | 'EXCEL' = 'PDF'): Observable<Blob> {
    return this.http.post(this.api.url('/export/audits'), filter, {
      params: new HttpParams().set('format', format),
      responseType: 'blob',
    });
  }

  private toParams(source: AuditListFilter): HttpParams {
    return Object.entries(source).reduce((params, [key, value]) => {
      if (value === undefined || value === null || value === '') {
        return params;
      }
      return params.set(key, String(value));
    }, new HttpParams());
  }
}
