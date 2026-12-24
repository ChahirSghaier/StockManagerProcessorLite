import { Injectable, inject } from '@angular/core';
import { IntentKernelService } from '../../../core/kernel/intent-kernel.service';
import { CausalLinkService } from '../../../core/kernel/causal-link.service';
import { AuthSessionService } from '../../../core/services/auth-session.service';
import type { CategoryUpsertRequest } from '../models/category.model';

export interface CategoryIntentCommand {
  readonly kind: 'CATEGORY_CREATE' | 'CATEGORY_UPDATE' | 'CATEGORY_DELETE';
  readonly correlationId: string;
  readonly source: 'CATEGORY_CREATE' | 'CATEGORY_EDIT';
  readonly resourceKey: string;
  readonly payload: Record<string, unknown>;
}

@Injectable({ providedIn: 'root' })
export class CategoryIntentFactory {
  private readonly kernel = inject(IntentKernelService);
  private readonly causalLink = inject(CausalLinkService);
  private readonly session = inject(AuthSessionService);

  private get userId(): string {
    return this.session.user()?.id ?? 'unknown';
  }

  create(request: CategoryUpsertRequest): void {
    const correlationId = `category:create:${Date.now()}:${crypto.randomUUID().slice(0, 8)}`;
    this.causalLink.record('CATEGORY_CREATE', correlationId);
    this.emit({
      kind: 'CATEGORY_CREATE',
      correlationId,
      source: 'CATEGORY_CREATE',
      resourceKey: `category:${request.nom}`,
      payload: { ...request, userId: this.userId, event: 'category_created' },
    });
  }

  update(categoryId: string, request: CategoryUpsertRequest): void {
    const correlationId = `category:update:${categoryId}:${Date.now()}`;
    this.causalLink.record('CATEGORY_UPDATE', correlationId);
    this.emit({
      kind: 'CATEGORY_UPDATE',
      correlationId,
      source: 'CATEGORY_EDIT',
      resourceKey: `category:${categoryId}`,
      payload: { categoryId, changes: request, userId: this.userId, event: 'category_updated' },
    });
  }

  delete(categoryId: string): void {
    const correlationId = `category:delete:${categoryId}:${Date.now()}`;
    this.causalLink.record('CATEGORY_DELETE', correlationId);
    this.emit({
      kind: 'CATEGORY_DELETE',
      correlationId,
      source: 'CATEGORY_EDIT',
      resourceKey: `category:${categoryId}`,
      payload: { categoryId, userId: this.userId, event: 'category_deleted' },
    });
  }

  private emit(cmd: CategoryIntentCommand): void {
    this.kernel.emit(cmd as unknown as Record<string, unknown>).subscribe({
      error: (err) => console.warn('[CategoryIntentFactory] Kernel emit failed (non-fatal):', err),
    });
  }
}
