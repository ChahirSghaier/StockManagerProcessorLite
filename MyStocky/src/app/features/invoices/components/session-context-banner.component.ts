import { CommonModule } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, OnInit, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';
import { catchError, of } from 'rxjs';
import { AuthSessionService } from '../../../core/services/auth-session.service';
import { UserContextService } from '../../../core/services/user-context.service';
import { AgentDailySessionRepository } from '../../pos-management/data/agent-daily-session.repository';
import { AgentDailySession } from '../../pos-management/models/agent-daily-session.model';

@Component({
  selector: 'app-session-context-banner',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CommonModule, RouterLink, TranslatePipe],
  template: `
    <div class="ctx-bar" [class.ctx-open]="!!activeSession()" [class.ctx-warn]="!activeSession() && !isAdmin()" [class.ctx-admin]="!activeSession() && isAdmin()" role="status">
      <div class="ctx-copy">
        <strong class="ctx-label">
          {{ activeSession()
            ? ('sessions_ui.banner.active' | translate)
            : (isAdmin() ? ('sessions_ui.banner.admin_out' | translate) : ('sessions_ui.banner.agent_required' | translate)) }}
        </strong>
        <span class="ctx-sep" aria-hidden="true">·</span>
        <ng-container *ngIf="activeSession() as s; else noSessText">
          <span class="ctx-meta tabular">{{ s.id }}</span>
          <span class="ctx-sep" aria-hidden="true">·</span>
          <span class="ctx-meta tabular">{{ 'sessions_ui.banner.since' | translate:{ time: formatTime(s.openedAt) } }}</span>
          <span class="ctx-sep" aria-hidden="true">·</span>
          <span class="ctx-meta tabular">{{ s.salesInvoiceCount ?? 0 }} {{ 'sessions_ui.banner.sales_suffix' | translate }}</span>
        </ng-container>
        <ng-template #noSessText>
          <span class="ctx-meta">
            {{ isAdmin()
              ? ('sessions_ui.banner.admin_out_hint' | translate)
              : ('sessions_ui.banner.agent_required_hint' | translate) }}
          </span>
        </ng-template>
      </div>
      <div class="ctx-actions">
        <a *ngIf="!activeSession()" class="ctx-link primary" routerLink="/app/pos-management/daily-session">
          {{ 'sessions_ui.banner.open_action' | translate }}
        </a>
        <a *ngIf="activeSession()" class="ctx-link" routerLink="/app/pos-management/daily-session">
          {{ 'sessions_ui.banner.manage_action' | translate }}
        </a>
        <a class="ctx-link" routerLink="/app/sessions/calendar">
          {{ 'sessions_ui.cockpit.nav_calendar' | translate }}
        </a>
      </div>
    </div>
  `,
  styles: [`
    .ctx-bar {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 10px 16px;
      padding: 10px 14px;
      border-radius: 10px;
      border: 1px solid var(--smp-border);
      background: var(--smp-surface);
      font-size: 0.82rem;
    }
    .ctx-bar.ctx-open {
      background: color-mix(in srgb, var(--smp-success) 5%, var(--smp-surface));
      border-color: color-mix(in srgb, var(--smp-success) 26%, var(--smp-border));
    }
    .ctx-bar.ctx-warn {
      background: color-mix(in srgb, var(--smp-warning) 7%, var(--smp-surface));
      border-color: color-mix(in srgb, var(--smp-warning) 35%, var(--smp-border));
    }
    .ctx-copy { display: flex; flex-wrap: wrap; align-items: center; gap: 7px; min-width: 0; }
    .ctx-label { font-weight: 700; color: var(--smp-text); }
    .ctx-open .ctx-label { color: var(--smp-success-deep); }
    .ctx-warn .ctx-label { color: var(--smp-warning-deep); }
    .ctx-meta, .ctx-sep { color: var(--smp-text-secondary); }
    .ctx-actions { display: flex; align-items: center; gap: 12px; }
    .ctx-link { color: var(--smp-text-secondary); font-weight: 600; text-decoration: none; white-space: nowrap; }
    .ctx-link:hover { color: var(--smp-primary); text-decoration: underline; }
    .ctx-link.primary { color: var(--smp-primary); }
    .tabular { font-variant-numeric: tabular-nums; }
  `],
})
export class SessionContextBannerComponent implements OnInit {
  private readonly sessionRepo = inject(AgentDailySessionRepository);
  private readonly authSession = inject(AuthSessionService);
  private readonly userContext = inject(UserContextService);
  private readonly translate = inject(TranslateService);
  private readonly destroyRef = inject(DestroyRef);

  readonly activeSession = signal<AgentDailySession | null>(null);
  readonly isAdmin = computed(() => this.authSession.role() === 'ADMIN');

  ngOnInit(): void {
    this.sessionRepo.getCurrentSession()
      .pipe(catchError(() => of(null)), takeUntilDestroyed(this.destroyRef))
      .subscribe((sess) => {
        this.activeSession.set(sess);
        this.userContext.updateContext({
          cash: sess
            ? { status: 'OUVERTE', sessionId: sess.id, registerName: 'Session jour', openedAt: sess.openedAt ?? undefined }
            : { status: 'AUCUNE' },
          dailySales: sess?.salesInvoiceCount ?? 0,
          dailyPayments: sess?.paymentCount ?? 0,
        });
      });
  }

  formatTime(value?: string | null): string {
    if (!value) return '—';
    const lang = this.translate.currentLang || 'fr';
    const loc = lang === 'ar' ? 'ar-TN' : lang === 'en' ? 'en-GB' : 'fr-FR';
    return new Date(value).toLocaleTimeString(loc, { hour: '2-digit', minute: '2-digit' });
  }
}
