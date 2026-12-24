import { Injectable, inject } from '@angular/core';
import { IntentClientService } from '../intent-client.service';
import type { IntentCommand } from '../intent.model';

@Injectable({ providedIn: 'root' })
export class AdjustmentExecutor {
  private readonly client = inject(IntentClientService);

  execute(productId: string, quantity: number, userId: string, reason?: string): void {
    const command: IntentCommand = {
      kind: 'ADJUSTMENT',
      productId,
      quantity,
      correlationId: crypto.randomUUID(),
      source: 'ui',
      userId,
      metadata: reason ? { reason } : undefined,
    };
    this.client.emit(command).subscribe();
  }
}
