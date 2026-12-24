import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { ApiUrlService } from '../services/api-url.service';
import type { IntentLogEntry, PagedIntentLog } from './kernel.types';

@Injectable({ providedIn: 'root' })
export class IntentKernelService {
  private readonly http = inject(HttpClient);
  private readonly api = inject(ApiUrlService);

  emit(intent: Record<string, unknown>): Observable<unknown> {
    return this.http.post(this.api.url('/admin/intents'), intent);
  }

  inbox(): Observable<unknown> {
    return this.http.get(this.api.url('/admin/intents/inbox'));
  }

  recentIntents(page = 0, size = 20): Observable<PagedIntentLog> {
    return this.http.get<PagedIntentLog>(this.api.url('/admin/intents/recent'), {
      params: { page: String(page), size: String(size) },
    });
  }

  intentById(id: string): Observable<IntentLogEntry> {
    return this.http.get<IntentLogEntry>(this.api.url(`/admin/intents/${id}`));
  }
}
