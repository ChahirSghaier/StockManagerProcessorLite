import { Injectable, inject } from '@angular/core';
import { Observable, of } from 'rxjs';
import { IntentKernelService } from '../../../core/kernel/intent-kernel.service';
import type { ReturnExecutionIntent, IntentResult } from '../intent.model';

@Injectable({ providedIn: 'root' })
export class ReturnExecutionExecutor {
  private readonly kernel = inject(IntentKernelService);

  execute(intent: ReturnExecutionIntent): Observable<IntentResult> {
    this.kernel.emit({
      kind: 'RETURN_EXECUTION',
      correlationId: intent.ctx.correlationId,
      source: 'UI',
      resourceKey: `return:execute:${intent.returnOrderId}`,
      payload: { returnOrderId: intent.returnOrderId, ctx: intent.ctx },
    } as unknown as Record<string, unknown>).subscribe({
      error: (err) => console.warn('[ReturnExecutionExecutor] Kernel emit failed:', err),
    });
    return of({ correlationId: intent.ctx.correlationId, success: true });
  }
}
