import { Injectable, inject } from '@angular/core';
import { IntentKernelService } from '../../../core/kernel/intent-kernel.service';
import { CausalLinkService } from '../../../core/kernel/causal-link.service';
import { AuthSessionService } from '../../../core/services/auth-session.service';
import type { PromotionDefinition } from './promotion.models';

export interface PromotionIntentCommand {
  readonly kind: 'PROMOTION_CREATE' | 'PROMOTION_UPDATE' | 'PROMOTION_DELETE';
  readonly correlationId: string;
  readonly source: 'ADMIN_PROMOTIONS';
  readonly resourceKey: string;
  readonly payload: Record<string, unknown>;
}

@Injectable({ providedIn: 'root' })
export class PromotionIntentFactory {
  private readonly kernel = inject(IntentKernelService);
  private readonly causalLink = inject(CausalLinkService);
  private readonly session = inject(AuthSessionService);

  private get userId(): string {
    return this.session.user()?.id ?? 'unknown';
  }

  create(promo: PromotionDefinition): void {
    const correlationId = `promotion:create:${Date.now()}:${crypto.randomUUID().slice(0, 8)}`;
    this.causalLink.record('PROMOTION_CREATE', correlationId);
    this.emit({
      kind: 'PROMOTION_CREATE',
      correlationId,
      source: 'ADMIN_PROMOTIONS',
      resourceKey: `promotion:${promo.name}`,
      payload: { ...promo, userId: this.userId, event: 'promotion_created' },
    });
  }

  update(id: number, promo: PromotionDefinition): void {
    const correlationId = `promotion:update:${id}:${Date.now()}`;
    this.causalLink.record('PROMOTION_UPDATE', correlationId);
    this.emit({
      kind: 'PROMOTION_UPDATE',
      correlationId,
      source: 'ADMIN_PROMOTIONS',
      resourceKey: `promotion:${id}`,
      payload: { id, changes: promo, userId: this.userId, event: 'promotion_updated' },
    });
  }

  delete(id: number): void {
    const correlationId = `promotion:delete:${id}:${Date.now()}`;
    this.causalLink.record('PROMOTION_DELETE', correlationId);
    this.emit({
      kind: 'PROMOTION_DELETE',
      correlationId,
      source: 'ADMIN_PROMOTIONS',
      resourceKey: `promotion:${id}`,
      payload: { id, userId: this.userId, event: 'promotion_deleted' },
    });
  }

  private emit(cmd: PromotionIntentCommand): void {
    this.kernel.emit(cmd as unknown as Record<string, unknown>).subscribe({
      error: (err) => console.warn('[PromotionIntentFactory] Kernel emit failed (non-fatal):', err),
    });
  }
}
