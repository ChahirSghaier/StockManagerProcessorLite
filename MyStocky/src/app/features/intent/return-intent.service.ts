import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { ApiUrlService } from '../../core/services/api-url.service';

export interface ReturnIntentRequest {
  productId: string;
  unit: string;
  quantity: number;
  location: string;
  reason: string;
  originalMovementId: string;
}

export interface ReturnIntentResult {
  returnOrderId: string;
  success: boolean;
  movementId?: string;
  errorMessage?: string;
}

@Injectable({ providedIn: 'root' })
export class ReturnIntentService {
  private readonly http = inject(HttpClient);
  private readonly api = inject(ApiUrlService);

  create(intent: ReturnIntentRequest): Observable<{ returnOrderId: string }> {
    return this.http.post<{ returnOrderId: string }>(this.api.url('/admin/returns'), {
      direction: 'CUSTOMER_RETURN',
      locationCode: intent.location,
      createdBy: 'user',
      lines: [
        {
          productId: intent.productId,
          unit: intent.unit,
          quantity: intent.quantity,
          originalMovementId: intent.originalMovementId,
          reason: intent.reason,
        },
      ],
    });
  }

  confirm(returnOrderId: string): Observable<{ returnOrderId: string; status: string }> {
    return this.http.post<{ returnOrderId: string; status: string }>(
      this.api.url(`/admin/returns/${returnOrderId}/confirm`),
      {},
    );
  }

  complete(returnOrderId: string): Observable<ReturnIntentResult> {
    return this.http.post<ReturnIntentResult>(
      this.api.url(`/admin/returns/${returnOrderId}/complete`),
      {},
    );
  }

  cancel(returnOrderId: string): Observable<{ returnOrderId: string; status: string }> {
    return this.http.post<{ returnOrderId: string; status: string }>(
      this.api.url(`/admin/returns/${returnOrderId}/cancel`),
      {},
    );
  }
}
