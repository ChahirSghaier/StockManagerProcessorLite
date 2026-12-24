import { Injectable, inject } from '@angular/core';
import { Observable, of } from 'rxjs';
import { IntentKernelService } from '../../../core/kernel/intent-kernel.service';
import type { PurchaseReceiptIntent, IntentResult } from '../intent.model';

@Injectable({ providedIn: 'root' })
export class PurchaseReceiptExecutor {
  private readonly kernel = inject(IntentKernelService);

  execute(intent: PurchaseReceiptIntent): Observable<IntentResult> {
    this.kernel.emit({
      kind: 'PURCHASE_RECEIPT',
      correlationId: intent.ctx.correlationId,
      source: 'UI',
      resourceKey: `procurement:receipt:${intent.purchaseOrderId}`,
      payload: { purchaseOrderId: intent.purchaseOrderId, lines: intent.lines, ctx: intent.ctx },
    } as unknown as Record<string, unknown>).subscribe({
      error: (err) => console.warn('[PurchaseReceiptExecutor] Kernel emit failed:', err),
    });
    return of({ correlationId: intent.ctx.correlationId, success: true });
  }
}
