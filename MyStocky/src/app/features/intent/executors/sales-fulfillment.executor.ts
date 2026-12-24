import { Injectable, inject } from '@angular/core';
import { Observable, of } from 'rxjs';
import { IntentKernelService } from '../../../core/kernel/intent-kernel.service';
import type { SalesFulfillmentIntent, IntentResult } from '../intent.model';

@Injectable({ providedIn: 'root' })
export class SalesFulfillmentExecutor {
  private readonly kernel = inject(IntentKernelService);

  execute(intent: SalesFulfillmentIntent): Observable<IntentResult> {
    this.kernel.emit({
      kind: 'SALES_FULFILLMENT',
      correlationId: intent.ctx.correlationId,
      source: 'UI',
      resourceKey: `sales:fulfill:${intent.salesOrderId}`,
      payload: { salesOrderId: intent.salesOrderId, ctx: intent.ctx },
    } as unknown as Record<string, unknown>).subscribe({
      error: (err) => console.warn('[SalesFulfillmentExecutor] Kernel emit failed:', err),
    });
    return of({ correlationId: intent.ctx.correlationId, success: true });
  }
}
