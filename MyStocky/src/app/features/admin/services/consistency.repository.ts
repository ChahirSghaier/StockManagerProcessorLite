import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { ApiUrlService } from '../../../core/services/api-url.service';
import type { ConsistencyReport, RebuildReport } from './consistency.models';

@Injectable({ providedIn: 'root' })
export class ConsistencyRepository {
  private readonly http = inject(HttpClient);
  private readonly api = inject(ApiUrlService);

  check(): Observable<ConsistencyReport> {
    return this.http.get<ConsistencyReport>(this.api.url('/admin/stock/consistency'));
  }

  dryRun(): Observable<ConsistencyReport> {
    return this.http.post<ConsistencyReport>(this.api.url('/admin/stock/consistency/dry-run'), {});
  }

  rebuildAll(): Observable<RebuildReport> {
    return this.http.post<RebuildReport>(this.api.url('/admin/stock/consistency/rebuild'), {});
  }

  rebuildProduct(productId: string): Observable<RebuildReport> {
    return this.http.post<RebuildReport>(this.api.url(`/admin/stock/consistency/rebuild/product/${productId}`), {});
  }

  rebuildLocation(locationCode: string): Observable<RebuildReport> {
    return this.http.post<RebuildReport>(this.api.url(`/admin/stock/consistency/rebuild/location/${locationCode}`), {});
  }
}
