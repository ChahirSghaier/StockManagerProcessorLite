import { ChangeDetectionStrategy, Component, DestroyRef, Input, OnInit, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { CommonModule } from '@angular/common';
import { RouterLink } from '@angular/router';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';
import { catchError, of } from 'rxjs';
import { AuthSessionService } from '../../core/services/auth-session.service';
import { UserContextService } from '../../core/services/user-context.service';
import { CompanyService } from '../../core/services/company.service';
import { CurrencyService } from '../../core/services/currency.service';
import { SetupRepository } from '../../core/repositories/setup.repository';
import { CompanySetupResponse } from '../../core/models/smp.types';

interface WelcomeShortcut {
  labelKey: string;
  route: string;
  tone: 'primary' | 'success' | 'neutral';
  icon: 'session' | 'quick' | 'catalog' | 'sales' | 'dashboard' | 'stock' | 'purchases' | 'reports' | 'audit' | 'activity';
}

const COLLAPSED_KEY = 'smp.dashboard.welcome.collapsed.v2';

@Component({
  selector: 'app-dashboard-welcome',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CommonModule, RouterLink, TranslatePipe],
  template: `
    <section class="op-welcome" *ngIf="!collapsed(); else collapsedBar" [attr.aria-label]="'welcome_bar.aria_label' | translate">
      <div class="op-main">
        <div class="op-avatar" aria-hidden="true">{{ initials() }}</div>
        <div class="op-identity">
          <div class="op-greeting-line">
            <h2>{{ greetingText() }}</h2>
            <span class="op-role-tag" [class.agent]="isAgent()">{{ roleLabel() }}</span>
            <span class="op-session-tag" *ngIf="isAgent()" [class.open]="agentSessionOpen()">
              {{ (agentSessionOpen() ? 'welcome_bar.session_open' : 'welcome_bar.session_closed') | translate }}
            </span>
          </div>
          <div class="op-meta">
            <span *ngIf="companyName()"><strong>{{ companyName() }}</strong></span>
            <span class="meta-sep" *ngIf="companyName()" aria-hidden="true">·</span>
            <span>{{ todayFormatted() }}</span>
            <ng-container *ngIf="periodLabel">
              <span class="meta-sep" aria-hidden="true">·</span>
              <span>{{ 'welcome_bar.period' | translate }}: <strong>{{ periodLabel }}</strong></span>
            </ng-container>
            <span class="meta-sep" aria-hidden="true">·</span>
            <span>{{ company.currency }}<ng-container *ngIf="company.vatRate"> · {{ 'welcome_bar.vat' | translate }} {{ company.vatRate }}%</ng-container></span>
          </div>
        </div>
        <button class="op-toggle" type="button" (click)="setCollapsed(true)" [title]="'welcome_bar.collapse' | translate" [attr.aria-label]="'welcome_bar.collapse' | translate">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="16" height="16"><polyline points="18 15 12 9 6 15"/></svg>
        </button>
      </div>

      <nav class="op-shortcuts" [attr.aria-label]="'welcome_bar.shortcuts_aria' | translate">
        <a *ngFor="let item of shortcuts()" [routerLink]="item.route" [class]="'op-link ' + item.tone">
          <ng-container [ngSwitch]="item.icon">
            <svg *ngSwitchCase="'session'" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="14" height="14"><rect x="3" y="4" width="18" height="16" rx="2"/><line x1="3" y1="10" x2="21" y2="10"/></svg>
            <svg *ngSwitchCase="'quick'" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="14" height="14"><polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/></svg>
            <svg *ngSwitchCase="'catalog'" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="14" height="14"><path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z"/></svg>
            <svg *ngSwitchCase="'sales'" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="14" height="14"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/></svg>
            <svg *ngSwitchCase="'dashboard'" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="14" height="14"><rect x="3" y="3" width="7" height="7"/><rect x="14" y="3" width="7" height="7"/><rect x="14" y="14" width="7" height="7"/><rect x="3" y="14" width="7" height="7"/></svg>
            <svg *ngSwitchCase="'stock'" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="14" height="14"><polygon points="12 2 2 7 12 12 22 7 12 2"/><polyline points="2 17 12 22 22 17"/><polyline points="2 12 12 17 22 12"/></svg>
            <svg *ngSwitchCase="'purchases'" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="14" height="14"><path d="M6 2L3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4z"/><line x1="3" y1="6" x2="21" y2="6"/></svg>
            <svg *ngSwitchCase="'reports'" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="14" height="14"><line x1="18" y1="20" x2="18" y2="10"/><line x1="12" y1="20" x2="12" y2="4"/><line x1="6" y1="20" x2="6" y2="14"/></svg>
            <svg *ngSwitchCase="'audit'" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="14" height="14"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/></svg>
            <svg *ngSwitchCase="'activity'" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="14" height="14"><polyline points="22 12 18 12 15 21 9 3 6 12 2 12"/></svg>
          </ng-container>
          <span>{{ item.labelKey | translate }}</span>
        </a>
      </nav>
    </section>

    <ng-template #collapsedBar>
      <div class="op-collapsed">
        <span class="op-collapsed-label">
          <strong>{{ greetingText() }}</strong>
          <span class="meta-sep" aria-hidden="true">·</span>
          <span>{{ companyName() || 'SMP Lite' }}</span>
          <span class="meta-sep" aria-hidden="true">·</span>
          <span>{{ todayFormatted() }}</span>
        </span>
        <button class="op-expand-btn" type="button" (click)="setCollapsed(false)">
          {{ 'welcome_bar.expand' | translate }}
        </button>
      </div>
    </ng-template>
  `,
  styles: [`
    .op-welcome {
      display: grid;
      gap: 10px;
      padding: 12px 16px;
      border: 1px solid var(--smp-border);
      border-inline-start: 4px solid var(--smp-primary);
      border-radius: 12px;
      background: var(--smp-surface);
      margin-bottom: 14px;
    }
    .op-main {
      display: flex;
      align-items: center;
      gap: 12px;
      min-width: 0;
    }
    .op-avatar {
      width: 38px;
      height: 38px;
      border-radius: 10px;
      background: var(--smp-primary-soft);
      color: var(--smp-primary);
      display: grid;
      place-items: center;
      font-size: 0.85rem;
      font-weight: 700;
      flex-shrink: 0;
    }
    .op-identity {
      flex: 1;
      min-width: 0;
      display: grid;
      gap: 3px;
    }
    .op-greeting-line {
      display: flex;
      align-items: center;
      flex-wrap: wrap;
      gap: 8px;
    }
    .op-greeting-line h2 {
      margin: 0;
      font-size: 1rem;
      font-weight: 700;
      color: var(--smp-text);
      line-height: 1.2;
    }
    .op-role-tag, .op-session-tag {
      display: inline-flex;
      align-items: center;
      padding: 2px 8px;
      border-radius: 6px;
      font-size: 0.72rem;
      font-weight: 700;
      background: var(--smp-primary-soft);
      color: var(--smp-primary);
      text-transform: uppercase;
      letter-spacing: 0.03em;
    }
    .op-role-tag.agent {
      background: var(--smp-violet-soft);
      color: var(--smp-violet);
    }
    .op-session-tag {
      background: var(--smp-warning-soft);
      color: var(--smp-warning);
    }
    .op-session-tag.open {
      background: var(--smp-success-soft);
      color: var(--smp-success);
    }
    .op-meta {
      display: flex;
      align-items: center;
      flex-wrap: wrap;
      gap: 6px;
      font-size: 0.8rem;
      color: var(--smp-muted);
    }
    .op-meta strong { color: var(--smp-text); font-weight: 600; }
    .meta-sep { opacity: 0.5; }
    .op-toggle {
      width: 32px;
      height: 32px;
      border: 1px solid var(--smp-border);
      border-radius: 8px;
      background: var(--smp-surface-soft);
      color: var(--smp-muted);
      display: grid;
      place-items: center;
      cursor: pointer;
      flex-shrink: 0;
      transition: border-color .15s, color .15s;
    }
    .op-toggle:hover { border-color: var(--smp-primary); color: var(--smp-primary); }
    .op-shortcuts {
      display: flex;
      flex-wrap: wrap;
      gap: 7px;
      padding-top: 8px;
      border-top: 1px solid var(--smp-border);
    }
    .op-link {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      padding: 6px 11px;
      border-radius: 8px;
      border: 1px solid var(--smp-border);
      background: var(--smp-surface-soft);
      color: var(--smp-text);
      text-decoration: none;
      font-size: 0.8rem;
      font-weight: 600;
      white-space: nowrap;
      transition: border-color .15s, background .15s, color .15s;
    }
    .op-link:hover { border-color: var(--smp-primary); color: var(--smp-primary); background: var(--smp-surface); }
    .op-link.primary { background: var(--smp-primary-soft); border-color: transparent; color: var(--smp-primary); }
    .op-link.success { background: var(--smp-success-soft); border-color: transparent; color: var(--smp-success); }
    .op-link:focus-visible, .op-toggle:focus-visible, .op-expand-btn:focus-visible {
      outline: 2px solid var(--smp-primary);
      outline-offset: 2px;
    }
    .op-collapsed {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 10px;
      padding: 7px 12px;
      margin-bottom: 12px;
      border: 1px solid var(--smp-border);
      border-radius: 10px;
      background: var(--smp-surface-soft);
      font-size: 0.8rem;
      color: var(--smp-muted);
    }
    .op-collapsed-label { display: flex; flex-wrap: wrap; gap: 6px; align-items: center; }
    .op-collapsed-label strong { color: var(--smp-text); }
    .op-expand-btn {
      padding: 4px 10px;
      border: 1px solid var(--smp-border);
      border-radius: 6px;
      background: var(--smp-surface);
      color: var(--smp-primary);
      font-size: 0.76rem;
      font-weight: 600;
      cursor: pointer;
    }
    :host-context(html[dir="rtl"]) .op-main { text-align: right; }
    @media (max-width: 720px) {
      .op-welcome { padding: 10px 12px; }
      .op-shortcuts { gap: 6px; }
      .op-link { font-size: 0.76rem; padding: 6px 9px; }
    }
  `],
})
export class DashboardWelcomeComponent implements OnInit {
  private readonly destroyRef = inject(DestroyRef);
  private readonly setupRepo = inject(SetupRepository);
  private readonly session = inject(AuthSessionService);
  private readonly userContext = inject(UserContextService);
  private readonly currencySvc = inject(CurrencyService);
  private readonly translate = inject(TranslateService);

  readonly company = inject(CompanyService);

  @Input() periodLabel = '';
  @Input() sessionActive?: boolean | null;

  readonly companyName = signal('');
  readonly collapsed = signal(localStorage.getItem(COLLAPSED_KEY) === '1');

  readonly isAgent = computed(() => this.session.role() === 'AGENT');
  readonly agentSessionOpen = computed(() => {
    if (this.sessionActive != null) return this.sessionActive;
    return this.userContext.context().cash.status === 'OUVERTE';
  });

  readonly displayName = computed<string>(() => {
    const u = this.session.user();
    return u?.fullName || 'SMP Lite';
  });
  readonly initials = computed(() =>
    this.displayName()
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((part: string) => part[0]?.toUpperCase() ?? '')
      .join('') || 'SM',
  );

  readonly greetingText = computed(() =>
    this.translate.instant('welcome_bar.greeting', { name: this.displayName() }),
  );
  readonly roleLabel = computed(() => this.session.role() ?? 'ADMIN');
  readonly todayFormatted = computed(() =>
    new Date().toLocaleDateString(this.currencySvc.locale(), {
      weekday: 'short',
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    }),
  );

  readonly shortcuts = computed<WelcomeShortcut[]>(() => {
    if (this.isAgent()) {
      return [
        { labelKey: 'welcome_bar.sc_my_session', route: '/app/pos-management/daily-session', tone: this.agentSessionOpen() ? 'neutral' : 'primary', icon: 'session' },
        { labelKey: this.agentSessionOpen() ? 'welcome_bar.sc_quick_sale' : 'welcome_bar.sc_sale', route: this.agentSessionOpen() ? '/app/invoices/quick-sale' : '/app/invoices/sale', tone: 'success', icon: 'quick' },
        { labelKey: 'welcome_bar.sc_catalog', route: '/app/products', tone: 'neutral', icon: 'catalog' },
        { labelKey: 'welcome_bar.sc_my_sales', route: '/app/invoices/history', tone: 'neutral', icon: 'sales' },
        { labelKey: 'welcome_bar.sc_activity', route: '/app/activity', tone: 'neutral', icon: 'activity' },
        { labelKey: 'welcome_bar.sc_my_reports', route: '/app/reports', tone: 'neutral', icon: 'reports' },
      ];
    }
    return [
      { labelKey: 'welcome_bar.sc_dashboard', route: '/app/dashboard', tone: 'primary', icon: 'dashboard' },
      { labelKey: 'welcome_bar.sc_stock', route: '/app/stock/dashboard', tone: 'neutral', icon: 'stock' },
      { labelKey: 'welcome_bar.sc_purchases', route: '/app/stock/receiving', tone: 'neutral', icon: 'purchases' },
      { labelKey: 'welcome_bar.sc_sessions', route: '/app/agent-sessions', tone: 'neutral', icon: 'session' },
      { labelKey: 'welcome_bar.sc_activity', route: '/app/activity', tone: 'neutral', icon: 'activity' },
      { labelKey: 'welcome_bar.sc_reports', route: '/app/reports', tone: 'neutral', icon: 'reports' },
      { labelKey: 'welcome_bar.sc_audit', route: '/app/audit', tone: 'neutral', icon: 'audit' },
    ];
  });

  ngOnInit(): void {
    this.setupRepo.getCompany()
      .pipe(
        catchError(() => of(null)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((res: CompanySetupResponse | null) => {
        if (res?.companyName) this.companyName.set(res.companyName);
      });
  }

  setCollapsed(value: boolean): void {
    this.collapsed.set(value);
    try {
      localStorage.setItem(COLLAPSED_KEY, value ? '1' : '0');
    } catch { /* ignore */ }
  }
}
