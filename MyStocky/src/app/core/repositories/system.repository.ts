import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { SystemHealthResponse } from '../models/smp.types';
import { ApiUrlService } from '../services/api-url.service';

@Injectable({ providedIn: 'root' })
export class SystemRepository {
  private readonly http = inject(HttpClient);
  private readonly api = inject(ApiUrlService);

  health(): Observable<SystemHealthResponse> {
    return this.http.get<SystemHealthResponse>(this.api.url('/system/health'));
  }
}
