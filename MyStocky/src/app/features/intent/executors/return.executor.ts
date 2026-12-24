import { Injectable, inject } from '@angular/core';
import { IntentClientService } from '../intent-client.service';
import type { IntentCommand } from '../intent.model';

@Injectable({ providedIn: 'root' })
export class ReturnExecutor {
  private readonly client = inject(IntentClientService);

  execute(productId: string, quantity: number, userId: string): void {
    const command: IntentCommand = {
      kind: 'RETURN',
      productId,
      quantity: Math.abs(quantity),
      correlationId: crypto.randomUUID(),
      source: 'ui',
      userId,
    };
    this.client.emit(command).subscribe();
  }
}
