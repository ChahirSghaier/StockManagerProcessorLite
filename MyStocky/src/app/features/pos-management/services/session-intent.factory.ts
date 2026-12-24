import { Injectable, inject } from '@angular/core';
import { IntentKernelService } from '../../../core/kernel/intent-kernel.service';
import { CausalLinkService } from '../../../core/kernel/causal-link.service';
import { AuthSessionService } from '../../../core/services/auth-session.service';
import type { AgentDailySessionRequest } from '../models/agent-daily-session.model';

export interface SessionIntentCommand {
  readonly kind: 'SESSION_OPENED' | 'SESSION_CLOSED' | 'CASH_VERIFICATION';
  readonly correlationId: string;
  readonly source: 'POS_SESSION';
  readonly resourceKey: string;
  readonly payload: Record<string, unknown>;
}

@Injectable({ providedIn: 'root' })
export class SessionIntentFactory {
  private readonly kernel = inject(IntentKernelService);
  private readonly causalLink = inject(CausalLinkService);
  private readonly session = inject(AuthSessionService);

  private get userId(): string {
    return this.session.user()?.id ?? 'unknown';
  }

  open(): void {
    const correlationId = `session:open:${Date.now()}:${crypto.randomUUID().slice(0, 8)}`;
    this.causalLink.record('SESSION_OPENED', correlationId);
    this.emit({
      kind: 'SESSION_OPENED',
      correlationId,
      source: 'POS_SESSION',
      resourceKey: `session:open:${this.userId}`,
      payload: { userId: this.userId, event: 'session_opened' },
    });
  }

  close(request: AgentDailySessionRequest): void {
    const correlationId = `session:close:${Date.now()}:${crypto.randomUUID().slice(0, 8)}`;
    this.causalLink.record('SESSION_CLOSED', correlationId);
    this.emit({
      kind: 'SESSION_CLOSED',
      correlationId,
      source: 'POS_SESSION',
      resourceKey: `session:close:${this.userId}`,
      payload: { ...request, userId: this.userId, event: 'session_closed' },
    });
  }

  verifyCash(sessionId: string, data: Record<string, unknown>): void {
    const correlationId = `session:cash:verify:${sessionId}:${Date.now()}`;
    this.causalLink.record('CASH_VERIFICATION', correlationId);
    this.emit({
      kind: 'CASH_VERIFICATION',
      correlationId,
      source: 'POS_SESSION',
      resourceKey: `session:cash:${sessionId}`,
      payload: { sessionId, data, userId: this.userId, event: 'cash_verified' },
    });
  }

  private emit(cmd: SessionIntentCommand): void {
    this.kernel.emit(cmd as unknown as Record<string, unknown>).subscribe({
      error: (err) => console.warn('[SessionIntentFactory] Kernel emit failed (non-fatal):', err),
    });
  }
}
