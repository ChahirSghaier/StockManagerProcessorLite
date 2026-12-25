import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';
import { CrmDashboardDTO } from './crm.models';
import { ApiUrlService } from '../../../core/services/api-url.service';

@Injectable({ providedIn: 'root' })
export class CrmRepository {
  private readonly http = inject(HttpClient);
  private readonly api = inject(ApiUrlService);

  getDashboard(periodDays?: number): Observable<CrmDashboardDTO> {
    const params = periodDays ? new HttpParams().set('periodDays', String(periodDays)) : undefined;
    return this.http.get<CrmDashboardDTO>(this.api.url('/crm/dashboard'), { params });
  }
}
