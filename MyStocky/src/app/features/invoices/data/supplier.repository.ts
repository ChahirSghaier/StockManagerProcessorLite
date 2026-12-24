import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { ApiUrlService } from '@core/services/api-url.service';
import { PagedResponse } from '@core/models/paged-response.model';
import { ListQuery } from '@core/models/list-query.model';
import { SupplierSummary } from '../models/supplier-summary.model';

@Injectable({ providedIn: 'root' })
export class SupplierRepository {
  private readonly http = inject(HttpClient);
  private readonly api = inject(ApiUrlService);

  listByQuery(query: ListQuery): Observable<PagedResponse<SupplierSummary>> {
    const params = new HttpParams()
      .set('q', query.search ?? '')
      .set('page', String(query.page ?? 0))
      .set('pageSize', String(query.pageSize ?? 10))
      .set('active', 'true');
    return this.http.get<PagedResponse<SupplierSummary>>(this.api.url('/admin/procurement/suppliers'), { params });
  }

  getById(id: string): Observable<SupplierSummary> {
    return this.http.get<SupplierSummary>(this.api.url(`/admin/procurement/suppliers/${encodeURIComponent(id)}`));
  }
}
