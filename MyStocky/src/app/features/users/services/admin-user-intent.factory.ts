import { Injectable, inject } from '@angular/core';
import { IntentKernelService } from '../../../core/kernel/intent-kernel.service';
import { CausalLinkService } from '../../../core/kernel/causal-link.service';
import { AuthSessionService } from '../../../core/services/auth-session.service';
import type { AdminUserUpsertRequest, AdminUserStatus } from '../models/admin-user.model';

export interface AdminUserIntentCommand {
  readonly kind: 'ADMIN_USER_CREATE' | 'ADMIN_USER_UPDATE' | 'ADMIN_USER_STATUS_CHANGE';
  readonly correlationId: string;
  readonly source: 'ADMIN_USER_CREATE' | 'ADMIN_USER_EDIT';
  readonly resourceKey: string;
  readonly payload: Record<string, unknown>;
}

@Injectable({ providedIn: 'root' })
export class AdminUserIntentFactory {
  private readonly kernel = inject(IntentKernelService);
  private readonly causalLink = inject(CausalLinkService);
  private readonly session = inject(AuthSessionService);

  private get userId(): string {
    return this.session.user()?.id ?? 'unknown';
  }

  create(request: AdminUserUpsertRequest): void {
    const correlationId = `admin-user:create:${Date.now()}:${crypto.randomUUID().slice(0, 8)}`;
    this.causalLink.record('ADMIN_USER_CREATE', correlationId);
    this.emit({
      kind: 'ADMIN_USER_CREATE',
      correlationId,
      source: 'ADMIN_USER_CREATE',
      resourceKey: `admin-user:${request.username}`,
      payload: { ...request, userId: this.userId, event: 'admin_user_created' },
    });
  }

  update(userId: string, request: AdminUserUpsertRequest): void {
    const correlationId = `admin-user:update:${userId}:${Date.now()}`;
    this.causalLink.record('ADMIN_USER_UPDATE', correlationId);
    this.emit({
      kind: 'ADMIN_USER_UPDATE',
      correlationId,
      source: 'ADMIN_USER_EDIT',
      resourceKey: `admin-user:${userId}`,
      payload: { userId: userId, changes: request, actorId: this.userId, event: 'admin_user_updated' },
    });
  }

  updateStatus(userId: string, status: AdminUserStatus): void {
    const correlationId = `admin-user:status:${userId}:${Date.now()}`;
    this.causalLink.record('ADMIN_USER_STATUS_CHANGE', correlationId);
    this.emit({
      kind: 'ADMIN_USER_STATUS_CHANGE',
      correlationId,
      source: 'ADMIN_USER_EDIT',
      resourceKey: `admin-user:status:${userId}`,
      payload: { userId, newStatus: status, actorId: this.userId, event: 'admin_user_status_changed' },
    });
  }

  private emit(cmd: AdminUserIntentCommand): void {
    this.kernel.emit(cmd as unknown as Record<string, unknown>).subscribe({
      error: (err) => console.warn('[AdminUserIntentFactory] Kernel emit failed (non-fatal):', err),
    });
  }
}
