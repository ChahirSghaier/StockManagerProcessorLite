import { Injectable, inject } from '@angular/core';
import { IntentKernelService } from '../../../core/kernel/intent-kernel.service';
import { CausalLinkService } from '../../../core/kernel/causal-link.service';
import { AuthSessionService } from '../../../core/services/auth-session.service';
import type { ServiceConfig } from '../../../features/invoices/models/service-config.model';

export interface ServiceConfigIntentCommand {
  readonly kind: 'SERVICE_CONFIG_SAVE';
  readonly correlationId: string;
  readonly source: 'ADMIN_SERVICES';
  readonly resourceKey: string;
  readonly payload: Record<string, unknown>;
}

@Injectable({ providedIn: 'root' })
export class ServiceConfigIntentFactory {
  private readonly kernel = inject(IntentKernelService);
  private readonly causalLink = inject(CausalLinkService);
  private readonly session = inject(AuthSessionService);

  private get userId(): string {
    return this.session.user()?.id ?? 'unknown';
  }

  save(configs: ServiceConfig[]): void {
    const correlationId = `service-config:save:${Date.now()}:${crypto.randomUUID().slice(0, 8)}`;
    this.causalLink.record('SERVICE_CONFIG_SAVE', correlationId);
    this.emit({
      kind: 'SERVICE_CONFIG_SAVE',
      correlationId,
      source: 'ADMIN_SERVICES',
      resourceKey: `service-config:bulk`,
      payload: { configs, count: configs.length, userId: this.userId, event: 'service_config_saved' },
    });
  }

  private emit(cmd: ServiceConfigIntentCommand): void {
    this.kernel.emit(cmd as unknown as Record<string, unknown>).subscribe({
      error: (err) => console.warn('[ServiceConfigIntentFactory] Kernel emit failed (non-fatal):', err),
    });
  }
}
