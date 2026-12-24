import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { ApiUrlService } from '@core/services/api-url.service';
import {
  InventoryLine,
  InventoryAdjustmentRequest,
  InventoryAdjustmentResponse,
} from '@models/inventory.model';

@Injectable({ providedIn: 'root' })
export class InventoryService {
  private readonly http = inject(HttpClient);
  private readonly api = inject(ApiUrlService);

  getInventory(locationId: string): Observable<InventoryLine[]> {
    return this.http.get<InventoryLine[]>(
      this.api.url(`/admin/stock/inventory/${encodeURIComponent(locationId)}`),
    );
  }

  adjust(request: InventoryAdjustmentRequest): Observable<InventoryAdjustmentResponse> {
    return this.http.post<InventoryAdjustmentResponse>(
      this.api.url('/admin/stock/inventory/adjust'),
      request,
    );
  }
}
