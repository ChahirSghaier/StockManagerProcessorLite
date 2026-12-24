import { Injectable, inject } from '@angular/core';
import { Observable, of } from 'rxjs';
import { IntentKernelService } from '../../../core/kernel/intent-kernel.service';
import type { TransferExecutionIntent, IntentResult } from '../intent.model';

@Injectable({ providedIn: 'root' })
export class TransferExecutionExecutor {
  private readonly kernel = inject(IntentKernelService);

  execute(intent: TransferExecutionIntent): Observable<IntentResult> {
    this.kernel.emit({
      kind: 'TRANSFER_EXECUTION',
      correlationId: intent.ctx.correlationId,
      source: 'UI',
      resourceKey: `stock:transfer:${intent.transferOrderId}`,
      payload: { transferOrderId: intent.transferOrderId, ctx: intent.ctx },
    } as unknown as Record<string, unknown>).subscribe({
      error: (err) => console.warn('[TransferExecutionExecutor] Kernel emit failed:', err),
    });
    return of({ correlationId: intent.ctx.correlationId, success: true });
  }
}
