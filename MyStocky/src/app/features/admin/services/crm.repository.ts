import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { CrmDashboardDTO } from './crm.models';
import { ApiUrlService } from '../../../core/services/api-url.service';

@Injectable({ providedIn: 'root' })
export class CrmRepository {
  private readonly http = inject(HttpClient);
  private readonly api = inject(ApiUrlService);

  getDashboard(): Observable<CrmDashboardDTO> {
    return this.http.get<CrmDashboardDTO>(this.api.url('/crm/dashboard'));
  }
}
