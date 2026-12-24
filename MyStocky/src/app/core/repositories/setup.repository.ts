import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import {
  AdminCompanyRequest,
  CompanySetupResponse,
  SetupAdminRequest,
  SetupCompanyRequest,
  SetupLocationRequest,
  SetupStatusResponse,
} from '../models/smp.types';
import { ApiUrlService } from '../services/api-url.service';

@Injectable({ providedIn: 'root' })
export class SetupRepository {
  private readonly http = inject(HttpClient);
  private readonly api = inject(ApiUrlService);

  status(): Observable<SetupStatusResponse> {
    return this.http.get<SetupStatusResponse>(this.api.url('/setup/status'));
  }

  getCompany(): Observable<CompanySetupResponse> {
    return this.http.get<CompanySetupResponse>(this.api.url('/setup/company'));
  }

  setupCompany(data: SetupCompanyRequest): Observable<SetupStatusResponse> {
    return this.http.post<SetupStatusResponse>(this.api.url('/setup/company'), data);
  }

  setupAdmin(data: SetupAdminRequest): Observable<SetupStatusResponse> {
    return this.http.post<SetupStatusResponse>(this.api.url('/setup/admin'), data);
  }

  setupLocation(data: SetupLocationRequest): Observable<SetupStatusResponse> {
    return this.http.post<SetupStatusResponse>(this.api.url('/setup/location'), data);
  }

  finalizeSetup(): Observable<SetupStatusResponse> {
    return this.http.post<SetupStatusResponse>(this.api.url('/setup/finalize'), {});
  }

  getCompanyAdmin(): Observable<CompanySetupResponse> {
    return this.http.get<CompanySetupResponse>(this.api.url('/admin/company'));
  }

  updateCompanyAdmin(data: AdminCompanyRequest): Observable<CompanySetupResponse> {
    return this.http.put<CompanySetupResponse>(this.api.url('/admin/company'), data);
  }
}
