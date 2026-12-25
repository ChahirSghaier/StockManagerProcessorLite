import { ChangeDetectionStrategy, Component, DestroyRef, OnInit, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { CommonModule } from '@angular/common';
import { RouterLink } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';
import { catchError, of } from 'rxjs';
import { AuthSessionService } from '../../core/services/auth-session.service';
import { UserContextService } from '../../core/services/user-context.service';
import { LocalConfigService } from '../../core/services/local-config.service';
import { CompanyService } from '../../core/services/company.service';
import { SetupRepository } from '../../core/repositories/setup.repository';
import { CompanySetupResponse } from '../../core/models/smp.types';
import { DashboardStore } from '../../features/dashboard/stores/dashboard.store';

const DISMISSED_KEY = 'smp.dashboard.welcome.dismissed.v1';

@Component({
  selector: 'app-dashboard-welcome',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CommonModule, RouterLink, TranslatePipe],
  template: `
    <section class="welcome-card" *ngIf="visible()">
      <div class="welcome-top">
        <div class="welcome-icon-wrap">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" width="28" height="28">
            <path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>
            <polyline points="9 22 9 12 15 12 15 22"/>
          </svg>
        </div>
        <div class="welcome-text">
          <h2>{{ 'dashboard.welcome.title' | translate }}</h2>
          <p class="welcome-subtitle">{{ 'dashboard.welcome.subtitle' | translate }}</p>
        </div>
      </div>

      <div class="welcome-config" *ngIf="companyName()">
        <div class="config-row">
          <span class="config-label">{{ 'dashboard.welcome.config_company' | translate }}</span>
          <strong>{{ companyName() }}</strong>
        </div>
        <div class="config-row">
          <span class="config-label">{{ 'dashboard.welcome.config_currency' | translate }}</span>
          <strong>{{ company.currency }} ({{ company.currencySymbol }})</strong>
        </div>
        <div class="config-row">
          <span class="config-label">{{ 'dashboard.welcome.config_vat' | translate }}</span>
          <strong>{{ company.vatRate }} %</strong>
        </div>
        <div class="config-row" *ngIf="stockLocationCount() > 0">
          <span class="config-label">{{ 'dashboard.welcome.config_locations' | translate }}</span>
          <strong>{{ stockLocationCount() }}</strong>
        </div>
      </div>

      <div class="welcome-checklist">
        <div class="check-item done">
          <svg viewBox="0 0 20 20" fill="currentColor" width="18" height="18"><path fill-rule="evenodd" d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z" clip-rule="evenodd"/></svg>
          <span>{{ 'dashboard.welcome.check_admin' | translate }}</span>
        </div>
        <div class="check-item done">
          <svg viewBox="0 0 20 20" fill="currentColor" width="18" height="18"><path fill-rule="evenodd" d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z" clip-rule="evenodd"/></svg>
          <span>{{ 'dashboard.welcome.check_locations' | translate }}</span>
        </div>
        <div class="check-item done">
          <svg viewBox="0 0 20 20" fill="currentColor" width="18" height="18"><path fill-rule="evenodd" d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z" clip-rule="evenodd"/></svg>
          <span>{{ 'dashboard.welcome.check_finance' | translate }}</span>
        </div>
      </div>

      <div class="welcome-next">
        <h3>{{ 'dashboard.welcome.next_title' | translate }}</h3>
        <div class="next-actions">
          <a *ngIf="isAdmin()" class="next-action primary" routerLink="/app/products/create">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="20" height="20"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>
            <span>{{ 'dashboard.welcome.action_add_product' | translate }}</span>
          </a>
          <a *ngIf="isAgent()" class="next-action success" [routerLink]="agentSaleRoute()">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="20" height="20"><circle cx="9" cy="21" r="1"/><circle cx="20" cy="21" r="1"/><path d="M1 1h4l2.68 13.39a2 2 0 0 0 2 1.61h9.72a2 2 0 0 0 2-1.61L23 6H6"/></svg>
            <span>{{ (agentNeedsSession() ? 'workspaces.shell.open_session_cta' : 'dashboard.welcome.action_first_sale') | translate }}</span>
          </a>
        </div>
      </div>

      <button class="welcome-dismiss" type="button" (click)="dismiss()">
        {{ 'dashboard.welcome.dismiss' | translate }}
      </button>
    </section>
  `,
  styles: [`
    .welcome-card {
      display: grid; gap: 18px; padding: 24px 28px;
      border: 1px solid var(--smp-border); border-radius: 18px;
      background: linear-gradient(135deg, var(--smp-surface) 0%, var(--smp-surface-soft) 100%);
      margin-bottom: 24px;
    }
    .welcome-top { display: flex; align-items: center; gap: 14px; }
    .welcome-icon-wrap {
      width: 48px; height: 48px; display: grid; place-items: center;
      border-radius: 14px; background: var(--smp-primary-soft); color: var(--smp-primary);
      flex-shrink: 0;
    }
    .welcome-text h2 { margin: 0; font-size: 1.2rem; color: var(--smp-text); }
    .welcome-subtitle { margin: 2px 0 0; color: var(--smp-muted); font-size: .88rem; }
    .welcome-config {
      display: grid; gap: 6px; padding: 14px; border-radius: 14px;
      background: var(--smp-surface-soft); border: 1px solid var(--smp-border);
    }
    .config-row { display: flex; justify-content: space-between; font-size: .88rem; }
    .config-label { color: var(--smp-muted); }
    .config-row strong { font-weight: 750; }
    .welcome-checklist { display: grid; gap: 8px; }
    .check-item { display: flex; align-items: center; gap: 10px; font-size: .88rem; font-weight: 600; }
    .check-item.done { color: var(--smp-success); }
    .check-item.done svg { flex-shrink: 0; }
    .welcome-next { display: grid; gap: 10px; }
    .welcome-next h3 { margin: 0; font-size: .92rem; color: var(--smp-text); }
    .next-actions { display: flex; flex-wrap: wrap; gap: 8px; }
    .next-action {
      display: flex; align-items: center; gap: 8px; padding: 10px 16px;
      border-radius: 12px; font-size: .85rem; font-weight: 750;
      text-decoration: none; transition: transform .15s, box-shadow .15s;
    }
    .next-action:hover { transform: translateY(-1px); box-shadow: 0 4px 12px -2px rgba(0,0,0,.15); }
    .next-action.primary { background: var(--smp-primary-soft); color: var(--smp-primary); }
    .next-action.success { background: var(--smp-success-soft); color: var(--smp-success); }
    .next-action.violet { background: var(--smp-violet-soft); color: var(--smp-violet); }
    .welcome-dismiss {
      justify-self: start; padding: 8px 20px; border-radius: 999px;
      border: 1px solid var(--smp-border); background: var(--smp-surface);
      color: var(--smp-muted); font-weight: 750; font-size: .82rem;
      cursor: pointer; transition: all .15s;
    }
    .welcome-dismiss:hover { border-color: var(--smp-primary-soft); color: var(--smp-primary); }
    :host-context(html.rtl) .welcome-top { flex-direction: row-reverse; }
    :host-context(html.rtl) .welcome-dismiss { justify-self: end; }
    :host-context(html.rtl) .config-row { flex-direction: row-reverse; }
  `],
})
export class DashboardWelcomeComponent implements OnInit {
  private readonly destroyRef = inject(DestroyRef);
  private readonly setupRepo = inject(SetupRepository);
  private readonly session = inject(AuthSessionService);
  private readonly userContext = inject(UserContextService);
  private readonly config = inject(LocalConfigService);
  private readonly dashboardStore = inject(DashboardStore);

  readonly company = inject(CompanyService);

  readonly companyName = signal('');
  readonly dismissed = signal(localStorage.getItem(DISMISSED_KEY) === '1');
  readonly visible = computed(() => !this.dismissed());

  readonly isAgent = computed(() => this.session.role() === 'AGENT');
  readonly isAdmin = computed(() => (this.session.role() ?? 'ADMIN') === 'ADMIN');
  readonly agentNeedsSession = computed(
    () => this.isAgent() && this.userContext.context().cash.status !== 'OUVERTE',
  );
  readonly agentSaleRoute = computed(() =>
    this.agentNeedsSession() ? '/app/pos-management/daily-session' : '/app/invoices/sale',
  );

  readonly stockLocationCount = computed(() => this.dashboardStore.stockLocations().length);

  ngOnInit(): void {
    this.setupRepo.getCompany()
      .pipe(
        catchError(() => of(null)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((res: CompanySetupResponse | null) => {
        if (res?.companyName) this.companyName.set(res.companyName);
      });

    this.dashboardStore.loadLocations();
  }

  dismiss(): void {
    localStorage.setItem(DISMISSED_KEY, '1');
    this.dismissed.set(true);
  }
}
