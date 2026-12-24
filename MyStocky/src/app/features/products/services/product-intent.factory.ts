import { Injectable, inject } from '@angular/core';
import { IntentKernelService } from '../../../core/kernel/intent-kernel.service';
import { CausalLinkService } from '../../../core/kernel/causal-link.service';
import { AuthSessionService } from '../../../core/services/auth-session.service';
import type { ProductCreateRequest, ProductPricingUpdateRequest } from '../models/product.model';

export interface ProductIntentCommand {
  readonly kind: 'PRODUCT_CREATE' | 'PRODUCT_UPDATE' | 'PRODUCT_PRICE_CHANGE' | 'PRODUCT_ARCHIVE';
  readonly correlationId: string;
  readonly source: 'PRODUCT_CREATE' | 'PRODUCT_EDIT' | 'PRODUCT_PRICING';
  readonly resourceKey: string;
  readonly payload: Record<string, unknown>;
}

@Injectable({ providedIn: 'root' })
export class ProductIntentFactory {
  private readonly kernel = inject(IntentKernelService);
  private readonly causalLink = inject(CausalLinkService);
  private readonly session = inject(AuthSessionService);

  private get userId(): string {
    return this.session.user()?.id ?? 'unknown';
  }

  create(request: ProductCreateRequest): void {
    const correlationId = `product:create:${Date.now()}:${crypto.randomUUID().slice(0, 8)}`;
    this.causalLink.record('PRODUCT_CREATE', correlationId);
    this.emit({
      kind: 'PRODUCT_CREATE',
      correlationId,
      source: 'PRODUCT_CREATE',
      resourceKey: `product:${request.sku}`,
      payload: { ...request, userId: this.userId, event: 'product_created' },
    });
  }

  update(productId: string, changes: Record<string, unknown>): void {
    const correlationId = `product:update:${productId}:${Date.now()}`;
    this.causalLink.record('PRODUCT_UPDATE', correlationId);
    this.emit({
      kind: 'PRODUCT_UPDATE',
      correlationId,
      source: 'PRODUCT_EDIT',
      resourceKey: `product:${productId}`,
      payload: { productId, changes, userId: this.userId, event: 'product_updated' },
    });
  }

  priceChange(productId: string, request: ProductPricingUpdateRequest): void {
    const correlationId = `product:price:${productId}:${Date.now()}`;
    const parents = this.causalLink.consumeParents('PRODUCT_PRICE_CHANGE');
    this.causalLink.record('PRODUCT_PRICE_CHANGE', correlationId);
    this.emit({
      kind: 'PRODUCT_PRICE_CHANGE',
      correlationId,
      source: 'PRODUCT_PRICING',
      resourceKey: `product:price:${productId}`,
      payload: {
        productId, ...request,
        causalParents: parents,
        userId: this.userId, event: 'price_changed',
      },
    });
  }

  archive(productId: string): void {
    const correlationId = `product:archive:${productId}:${Date.now()}`;
    this.emit({
      kind: 'PRODUCT_ARCHIVE',
      correlationId,
      source: 'PRODUCT_EDIT',
      resourceKey: `product:${productId}`,
      payload: { productId, userId: this.userId, event: 'product_archived' },
    });
  }

  private emit(cmd: ProductIntentCommand): void {
    this.kernel.emit(cmd as unknown as Record<string, unknown>).subscribe({
      error: (err) => console.warn('[ProductIntentFactory] Kernel emit failed (non-fatal):', err),
    });
  }
}
