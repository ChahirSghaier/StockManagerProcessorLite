import { DestroyRef, Injectable, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { IntentKernelService } from '@core/kernel/intent-kernel.service';
import { CausalLinkService } from '@core/kernel/causal-link.service';
import { AuthSessionService } from '@core/services/auth-session.service';
import type { CreateLocationCommand } from '../models/location.model';
import type { StockLocationUpdateRequest } from '../models/stock.model';

export interface StockIntentCommand {
  readonly kind: 'LOCATION_CREATE' | 'LOCATION_UPDATE' | 'LOCATION_ARCHIVE' | 'ENTRY' | 'EXIT' | 'ADJUSTMENT' | 'INITIALIZATION' | 'TRANSFER';
  readonly correlationId: string;
  readonly source: 'STOCK_CONFIG' | 'STOCK_ENTRY' | 'STOCK_EXIT' | 'STOCK_ADJUSTMENT' | 'STOCK_INITIALIZATION' | 'STOCK_TRANSFER';
  readonly resourceKey: string;
  readonly payload: Record<string, unknown>;
}

@Injectable({ providedIn: 'root' })
export class StockIntentFactory {
  private readonly kernel = inject(IntentKernelService);
  private readonly causalLink = inject(CausalLinkService);
  private readonly session = inject(AuthSessionService);
  private readonly destroyRef = inject(DestroyRef);

  private get userId(): string {
    return this.session.user()?.id ?? 'unknown';
  }

  createLocation(command: CreateLocationCommand): void {
    const correlationId = `loc:create:${Date.now()}:${crypto.randomUUID().slice(0, 8)}`;
    this.causalLink.record('LOCATION_CREATE', correlationId);
    this.emit({
      kind: 'LOCATION_CREATE',
      correlationId,
      source: 'STOCK_CONFIG',
      resourceKey: `stock:location:${command.label}`,
      payload: { ...command, userId: this.userId, event: 'location_created' },
    });
  }

  updateLocation(code: string, request: StockLocationUpdateRequest): void {
    const correlationId = `loc:update:${code}:${Date.now()}`;
    this.causalLink.record('LOCATION_UPDATE', correlationId);
    this.emit({
      kind: 'LOCATION_UPDATE',
      correlationId,
      source: 'STOCK_CONFIG',
      resourceKey: `stock:location:${code}`,
      payload: { locationCode: code, ...request, userId: this.userId, event: 'location_updated' },
    });
  }

  archiveLocation(code: string): void {
    const correlationId = `loc:archive:${code}:${Date.now()}`;
    this.causalLink.record('LOCATION_ARCHIVE', correlationId);
    this.emit({
      kind: 'LOCATION_ARCHIVE',
      correlationId,
      source: 'STOCK_CONFIG',
      resourceKey: `stock:location:${code}`,
      payload: { locationCode: code, userId: this.userId, event: 'location_archived' },
    });
  }

  entry(productId: string, quantity: number, unit: string, location: string, reason: string): void {
    this.emitMovement('ENTRY', 'STOCK_ENTRY', `entry:${productId}`, { productId, quantity, unit, location, reason, event: 'stock_entered' });
  }

  exit(productId: string, quantity: number, unit: string, location: string, reason: string): void {
    this.emitMovement('EXIT', 'STOCK_EXIT', `exit:${productId}`, { productId, quantity, unit, location, reason, event: 'stock_exited' });
  }

  adjustment(productId: string, delta: number, unit: string, location: string, reason: string): void {
    this.emitMovement('ADJUSTMENT', 'STOCK_ADJUSTMENT', `adj:${productId}`, {
      productId, quantity: delta, unit, location, reason, event: 'stock_adjusted',
    });
  }

  initialize(productId: string, quantity: number, unit: string, location: string, reason?: string): void {
    this.emitMovement('INITIALIZATION', 'STOCK_INITIALIZATION', `init:${productId}`, {
      productId, quantity, unit, location, reason, event: 'stock_initialized',
    });
  }

  private emitMovement(
    kind: 'ENTRY' | 'EXIT' | 'ADJUSTMENT' | 'INITIALIZATION',
    source: 'STOCK_ENTRY' | 'STOCK_EXIT' | 'STOCK_ADJUSTMENT' | 'STOCK_INITIALIZATION',
    idPrefix: string,
    payload: Record<string, unknown>
  ): void {
    const correlationId = `${kind.toLowerCase()}:${payload['productId']}:${Date.now()}`;
    const parents = this.causalLink.consumeParents(kind);
    this.emit({
      kind,
      correlationId,
      source,
      resourceKey: `stock:${kind.toLowerCase()}:${payload['productId']}`,
      payload: { ...payload, causalParents: parents, userId: this.userId },
    });
  }

  transfer(fromLocation: string, toLocation: string, lines: Array<{ productId: string; unit: string; quantity: number }>): void {
    const correlationId = `transfer:${fromLocation}:${toLocation}:${Date.now()}`;
    const parents = this.causalLink.consumeParents('TRANSFER');
    this.emit({
      kind: 'TRANSFER',
      correlationId,
      source: 'STOCK_TRANSFER',
      resourceKey: `stock:transfer:${fromLocation}:${toLocation}`,
      payload: {
        fromLocation, toLocation, lines,
        causalParents: parents,
        userId: this.userId, event: 'transfer_executed',
      },
    });
  }

  private emit(cmd: StockIntentCommand): void {
    this.kernel.emit(cmd as unknown as Record<string, unknown>).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      error: (err) => console.warn('[StockIntentFactory] Kernel emit failed (non-fatal):', err),
    });
  }
}
