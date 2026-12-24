import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { ApiUrlService } from '../../../core/services/api-url.service';
import { InboxResponse } from '../inbox.model';

@Injectable({ providedIn: 'root' })
export class InboxReadService {
  private readonly http = inject(HttpClient);
  private readonly api = inject(ApiUrlService);

  getInbox(page = 0, size = 20) {
    return this.http.get<InboxResponse>(this.api.url('/admin/intents/inbox'), {
      params: { page, size },
    });
  }
}
