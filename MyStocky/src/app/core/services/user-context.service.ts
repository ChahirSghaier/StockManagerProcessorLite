import { Injectable, computed, inject, signal } from '@angular/core';
import { AuthSessionService } from './auth-session.service';

export interface ActiveCashContext {
  status: 'AUCUNE' | 'OUVERTE' | 'EN_ATTENTE' | 'CLOTUREE';
  sessionId?: string;
  registerName?: string;
  openedAt?: string;
}

export interface UserBusinessContext {
  cash: ActiveCashContext;
  dailySales: number;
  dailyPayments: number;
  pendingApprovals: number;
}

export interface RolePersona {
  tone: 'admin' | 'agent';
  labelKey: string;
  shortLabelKey: string;
  headlineKey: string;
  descriptionKey: string;
  focusKey: string;
  icon: string;
  sessionLabelKey: string;
  salesLabelKey: string;
  paymentsLabelKey: string;
}

@Injectable({ providedIn: 'root' })
export class UserContextService {
  private readonly session = inject(AuthSessionService);
  private readonly contextSignal = signal<UserBusinessContext>({
    cash: { status: 'AUCUNE' },
    dailySales: 0,
    dailyPayments: 0,
    pendingApprovals: 0,
  });

  readonly context = this.contextSignal.asReadonly();
  readonly roleTone = computed(() => {
    return this.rolePersona().tone;
  });
  readonly roleLabel = computed(() => {
    return this.rolePersona().labelKey;
  });
  readonly rolePersona = computed<RolePersona>(() => {
    const role = this.session.role();
    if (role === 'AGENT') {
      const icon = 'assets/files/agent.svg';
      return {
        tone: 'agent',
        labelKey: 'shell.agent_label',
        shortLabelKey: 'shell.agent_short',
        headlineKey: 'shell.agent_headline',
        descriptionKey: 'shell.agent_desc',
        focusKey: 'shell.agent_focus',
        icon,
        sessionLabelKey: 'shell.agent_session',
        salesLabelKey: 'shell.agent_sales',
        paymentsLabelKey: 'shell.agent_payments',
      };
    }
    return {
      tone: 'admin',
      labelKey: 'shell.admin_label',
      shortLabelKey: 'shell.admin_short',
      headlineKey: 'shell.admin_headline',
      descriptionKey: 'shell.admin_desc',
      focusKey: 'shell.admin_focus',
      icon: 'assets/files/admin.svg',
      sessionLabelKey: 'shell.admin_session',
      salesLabelKey: 'shell.admin_sales',
      paymentsLabelKey: 'shell.admin_payments',
    };
  });

  updateContext(context: Partial<UserBusinessContext>): void {
    this.contextSignal.update((current) => ({ ...current, ...context }));
  }
}
