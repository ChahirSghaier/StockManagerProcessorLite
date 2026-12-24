import { Injectable, inject } from '@angular/core';
import { Observable, of } from 'rxjs';
import { IntentKernelService } from '../../../core/kernel/intent-kernel.service';
import type { ManualAdjustmentIntent, IntentResult } from '../intent.model';

@Injectable({ providedIn: 'root' })
export class ManualAdjustmentExecutor {
  private readonly kernel = inject(IntentKernelService);

  execute(intent: ManualAdjustmentIntent): Observable<IntentResult> {
    this.kernel.emit({
      kind: 'MANUAL_ADJUSTMENT',
      correlationId: intent.ctx.correlationId,
      source: 'UI',
      resourceKey: `stock:adjust:${intent.productId}`,
      payload: { ...intent, ctx: undefined },
    } as unknown as Record<string, unknown>).subscribe({
      error: (err) => console.warn('[ManualAdjustmentExecutor] Kernel emit failed:', err),
    });
    return of({ correlationId: intent.ctx.correlationId, success: true });
  }
}
