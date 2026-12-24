import { Injectable, inject } from '@angular/core';
import { IntentKernelService } from '../../../core/kernel/intent-kernel.service';
import { CausalLinkService } from '../../../core/kernel/causal-link.service';
import { AuthSessionService } from '../../../core/services/auth-session.service';
import type { Customer } from './customer.models';

export interface CustomerIntentCommand {
  readonly kind: 'CUSTOMER_CREATE' | 'CUSTOMER_UPDATE' | 'CUSTOMER_DELETE';
  readonly correlationId: string;
  readonly source: 'ADMIN_CUSTOMERS';
  readonly resourceKey: string;
  readonly payload: Record<string, unknown>;
}

@Injectable({ providedIn: 'root' })
export class CustomerIntentFactory {
  private readonly kernel = inject(IntentKernelService);
  private readonly causalLink = inject(CausalLinkService);
  private readonly session = inject(AuthSessionService);

  private get userId(): string {
    return this.session.user()?.id ?? 'unknown';
  }

  create(customer: Customer): void {
    const correlationId = `customer:create:${Date.now()}:${crypto.randomUUID().slice(0, 8)}`;
    this.causalLink.record('CUSTOMER_CREATE', correlationId);
    this.emit({
      kind: 'CUSTOMER_CREATE',
      correlationId,
      source: 'ADMIN_CUSTOMERS',
      resourceKey: `customer:${customer.code}`,
      payload: { ...customer, userId: this.userId, event: 'customer_created' },
    });
  }

  update(id: number, customer: Customer): void {
    const correlationId = `customer:update:${id}:${Date.now()}`;
    this.causalLink.record('CUSTOMER_UPDATE', correlationId);
    this.emit({
      kind: 'CUSTOMER_UPDATE',
      correlationId,
      source: 'ADMIN_CUSTOMERS',
      resourceKey: `customer:${id}`,
      payload: { id, changes: customer, userId: this.userId, event: 'customer_updated' },
    });
  }

  delete(id: number): void {
    const correlationId = `customer:delete:${id}:${Date.now()}`;
    this.causalLink.record('CUSTOMER_DELETE', correlationId);
    this.emit({
      kind: 'CUSTOMER_DELETE',
      correlationId,
      source: 'ADMIN_CUSTOMERS',
      resourceKey: `customer:${id}`,
      payload: { id, userId: this.userId, event: 'customer_deleted' },
    });
  }

  private emit(cmd: CustomerIntentCommand): void {
    this.kernel.emit(cmd as unknown as Record<string, unknown>).subscribe({
      error: (err) => console.warn('[CustomerIntentFactory] Kernel emit failed (non-fatal):', err),
    });
  }
}
