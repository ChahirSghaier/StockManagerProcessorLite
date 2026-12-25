import { CommonModule } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, OnInit, computed, effect, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';
import { Subject, catchError, forkJoin, interval, of, takeUntil, timeout } from 'rxjs';
import { AuditLog } from '../../../core/models/audit.model';
import { PagedResponse } from '../../../core/models/paged-response.model';
import { AuditRepository } from '../../../core/repositories/audit.repository';
import { LocalConfigService } from '../../../core/services/local-config.service';
import { CurrencyService } from '../../../core/services/currency.service';
import { ToastService } from '../../../core/services/toast.service';
import { AuthSessionService } from '../../../core/services/auth-session.service';
import { TranslationService } from '../../../core/services/translation.service';
import { UserContextService } from '../../../core/services/user-context.service';
import { DashboardStore } from '../stores/dashboard.store';
import { ErrorStateComponent } from '../../../shared/ui/error-state.component';
import { KpiCardComponent, KpiTone } from '../../../shared/ui/kpi-card.component';
import { PageHeaderComponent } from '../../../shared/ui/page-header.component';
import { SkeletonListComponent } from '../../../shared/ui/skeleton-list.component';
import { BusinessContextFilterComponent } from '../../../shared/ui/business-context-filter.component';
import { ConfirmModalComponent } from '../../../shared/ui/confirm-modal.component';
import { SmpAlertBannerComponent } from '../../../shared/ui/smp-alert-banner.component';
import { DashboardWelcomeComponent } from '../../../shared/ui/dashboard-welcome.component';
import { SmpButtonComponent } from '../../../shared/ui/smp-button.component';
import { AgentDailySessionRepository } from '../../pos-management/data/agent-daily-session.repository';
import { SessionIntentFactory } from '../../pos-management/services/session-intent.factory';
import { AgentDailySession } from '../../pos-management/models/agent-daily-session.model';
import { StockLocationSummary, StockMovement } from '../../stock/models/stock.model';
import { DashboardRepository } from '../data/dashboard.repository';
import { DashboardActivity, DashboardAggregateResponse, DashboardPriority, DashboardResponse, TopSellingProduct, StockAlertItem } from '../models/dashboard.model';
import { DailyRevenuePoint } from '../components/dashboard-line-chart.component';
import { DashboardAgentViewComponent } from '../components/dashboard-agent-view.component';
import { DashboardAdminViewComponent } from '../components/dashboard-admin-view.component';
import { DashboardRecentMovesComponent } from '../components/dashboard-recent-moves.component';
import { dashboardSection, kpiCounter, routeTransition } from '../../../shared/animations/dashboard.animations';

interface KpiCard {
  label: string;
  value: string;
  hint: string;
  trend: string;
  tone: KpiTone;
  link?: string;
  queryParams?: Record<string, string>;
}

interface BusinessAction {
  label: string;
  icon: string;
  route: string;
  queryParams?: Record<string, string>;
  tone: 'primary' | 'success' | 'warning' | 'danger' | 'violet';
}

@Component({
  selector: 'app-main-dashboard-page',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    CommonModule, FormsModule, RouterLink,
    PageHeaderComponent, KpiCardComponent, ErrorStateComponent,
    SkeletonListComponent, BusinessContextFilterComponent,
    TranslatePipe,
    DashboardAgentViewComponent, DashboardAdminViewComponent, DashboardRecentMovesComponent,
    SmpAlertBannerComponent, DashboardWelcomeComponent, SmpButtonComponent],
  animations: [routeTransition, dashboardSection, kpiCounter],
  template: `
    <div [@routeTransition]>
      <app-page-header
        [eyebrow]="'dashboard.page.eyebrow' | translate"
        [title]="(isAgent() ? 'dashboard.page.title_agent' : 'dashboard.page.title_admin') | translate"
        [description]="(isAgent() ? 'dashboard.page.desc_agent' : 'dashboard.page.desc_admin') | translate"
        [subtitle]="'dashboard.page.subtitle' | translate"
      >
        <span class="scope-chip" [class.personal]="isAgent()" *ngIf="dashboard()?.scope || isAgent()">
          {{ (isAgent() ? 'welcome_bar.scope_personal' : 'welcome_bar.scope_global') | translate }}
        </span>
        <a smpButton variant="secondary" size="sm" routerLink="/app/home">{{ 'workspaces.hub.home_nav' | translate }}</a>
        <a smpButton variant="secondary" size="sm" routerLink="/app/activity">{{ 'welcome_bar.sc_activity' | translate }}</a>
        <a smpButton variant="secondary" size="sm" routerLink="/app/reports">{{ (isAgent() ? 'welcome_bar.sc_my_reports' : 'welcome_bar.sc_reports') | translate }}</a>
        <a smpButton variant="secondary" size="sm" *ngIf="isAdmin()" routerLink="/app/audit">{{ 'welcome_bar.sc_audit' | translate }}</a>
        <button smpButton variant="secondary" size="sm" type="button" [loading]="loading()" (click)="load()">{{ 'dashboard.page.refresh' | translate }}</button>
        <a smpButton variant="secondary" size="sm" *ngIf="isAdmin()" routerLink="/app/settings">{{ 'dashboard.page.config' | translate }}</a>
      </app-page-header>

      <app-skeleton-list *ngIf="loading() && !hasAnyData()" [rows]="3" />

      <app-error-state *ngIf="error() as msg" [title]="'dashboard.page.error_title' | translate" [description]="msg" [retryLabel]="'dashboard.page.retry' | translate" (retry)="load()" />

      <div class="partial-error-banner" *ngIf="!error() && partialErrors().length">
        <span>{{ 'dashboard.page.partial_error' | translate }}</span>
        <button smpButton variant="warning" size="sm" type="button" (click)="load()">{{ 'dashboard.page.retry' | translate }}</button>
      </div>

      <!-- Compact operational header bar -->
      <app-dashboard-welcome
        [periodLabel]="isAdmin() ? dashboardPeriodLabel() : ('dashboard.kpi.trend_day' | translate)"
        [sessionActive]="isAgent() ? !!dailySession() : null"
      />

      <!-- Accès directs aux opérations principales -->
      <app-business-context-filter
        *ngIf="isAdmin() && displaying()"
        [eyebrow]="'dashboard.filters.eyebrow' | translate"
        [title]="'dashboard.filters.title' | translate"
        [description]="'dashboard.filters.desc' | translate"
        [period]="selectedPeriod()"
        [periodOptions]="dashboardPeriodOptions()"
        [source]="selectedSource()"
        [sourceOptions]="dashboardSourceOptions()"
        (periodChange)="setDashboardPeriod($event)"
        (sourceChange)="setDashboardSource($event)"
      />

      <section class="business-actions-strip" *ngIf="displaying()" [@kpiCounter]>
        <a *ngFor="let action of businessActions(); trackBy: trackByIndex"
          [routerLink]="action.route" [queryParams]="action.queryParams"
          [class]="'biz-action ' + action.tone">
          <b [ngSwitch]="action.icon">
            <svg *ngSwitchCase="'VEN'" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="24" height="24"><circle cx="9" cy="21" r="1"/><circle cx="20" cy="21" r="1"/><path d="M1 1h4l2.68 13.39a2 2 0 0 0 2 1.61h9.72a2 2 0 0 0 2-1.61L23 6H6"/></svg>
            <svg *ngSwitchCase="'RET'" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="24" height="24"><polyline points="1 4 1 10 7 10"/><path d="M3.51 15a9 9 0 1 0 2.13-9.36L1 10"/></svg>
            <svg *ngSwitchCase="'PRD'" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="24" height="24"><line x1="16.5" y1="9.4" x2="7.5" y2="4.21"/><path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z"/><polyline points="3.27 6.96 12 12.01 20.73 6.96"/><line x1="12" y1="22.08" x2="12" y2="12"/></svg>
            <svg *ngSwitchCase="'STK'" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="24" height="24"><polygon points="12 2 2 7 12 12 22 7 12 2"/><polyline points="2 17 12 22 22 17"/><polyline points="2 12 12 17 22 12"/></svg>
            <svg *ngSwitchCase="'SAV'" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="24" height="24"><path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2z"/><polyline points="17 21 17 13 7 13 7 21"/><polyline points="7 3 7 8 15 8"/></svg>
            <svg *ngSwitchCase="'QCK'" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="24" height="24"><polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/></svg>
            <svg *ngSwitchCase="'ACT'" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="24" height="24"><polyline points="22 12 18 12 15 21 9 3 6 12 2 12"/></svg>
            <svg *ngSwitchCase="'FAC'" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="24" height="24"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/></svg>
          </b>
          <span>{{ action.label }}</span>
        </a>
      </section>

      <!-- Level 2: Unified stock and operational alerts -->
      <app-smp-alert-banner *ngIf="displaying()"
        [alerts]="stockAlertItems()"
        [priorities]="priorities()"
      />

      <!-- Level 3: Clickable KPIs with explicit period context -->
      <section class="kpi-grid" *ngIf="displaying() && hasData()" [@kpiCounter]>
        <app-kpi-card *ngFor="let card of kpis(); trackBy: trackByIndex"
          [label]="card.label" [value]="card.value" [hint]="card.hint"
          [trend]="card.trend" [tone]="card.tone"
          [link]="card.link" [queryParams]="card.queryParams" />
      </section>

      <ng-container *ngIf="displaying() && isAgent()">
        @defer {
          <app-dashboard-agent-view
            [dailySession]="dailySession()"
            [activities]="activities()"
            [stockLocations]="dashboardStore.stockLocations()"
            [sessionSaving]="sessionSaving()"
            (openSession)="openDailySession()"
            (closeSession)="promptCloseDailySession()"
          />
        }
      </ng-container>

      <div class="modal-overlay" *ngIf="showCloseDailySessionModal()" (click)="cancelCloseDailySession()" role="alertdialog" aria-modal="true" aria-labelledby="dashboard-close-modal-title">
        <div class="modal-box" (click)="$event.stopPropagation()">
          <h3 id="dashboard-close-modal-title">{{ 'pos_management.daily_session.modal_title' | translate }}</h3>
          <p>{{ 'pos_management.daily_session.modal_desc' | translate }}</p>
          <details class="close-note-details">
            <summary>{{ 'pos_management.daily_session.modal_note_toggle' | translate }}</summary>
            <textarea
              id="dashboard-close-note"
              [(ngModel)]="dailySessionCloseNote"
              rows="2"
              [placeholder]="'pos_management.daily_session.modal_note_ph' | translate"
            ></textarea>
          </details>
          <label>{{ 'pos_management.daily_session.declared_cash_label' | translate }}</label>
          <input id="dashboard-declared-cash" class="cash-input" type="number" [(ngModel)]="dailySessionDeclaredCash" min="0" step="0.001" [placeholder]="'pos_management.daily_session.declared_cash_ph' | translate" />
          <div class="modal-actions">
            <button smpButton variant="secondary" type="button" (click)="cancelCloseDailySession()">{{ 'pos_management.daily_session.modal_cancel' | translate }}</button>
            <button smpButton variant="danger" type="button" [disabled]="sessionSaving()" [loading]="sessionSaving()" (click)="confirmCloseDailySession()">
              {{ sessionSaving() ? ('pos_management.daily_session.modal_closing' | translate) : ('pos_management.daily_session.modal_confirm' | translate) }}
            </button>
          </div>
        </div>
      </div>

      <ng-container *ngIf="displaying() && !isAgent()">
        @defer {
          <app-dashboard-admin-view
            [dashboard]="dashboard()"
            [activities]="activities()"
            [stockLocations]="dashboardStore.stockLocations()"
            [stats]="statistics()"
            [role]="session.role() ?? 'ADMIN'"
            [roleTitle]="roleTitle()"
            [roleHeadline]="roleHeadline()"
            [roleDescription]="roleDescription()"
            [stockBars]="stockBars()"
            [revenueData]="revenueChartData()"
            [revenuePeriodLabel]="dashboardPeriodLabel()"
            [topProducts]="topSellingProducts()"
            [stockAlerts]="stockAlertItems()"
            [priorities]="priorities()"
          />
        }

        @defer {
          <app-dashboard-recent-moves
            [movements]="recentMovements()"
            [liveMode]="liveMode()"
            (toggleLive)="toggleLiveMode()"
          />
        }
      </ng-container>
    </div>
  `,
  styles: [`
    .business-actions-strip{display:flex;flex-wrap:wrap;gap:var(--smp-space-3);margin-bottom:16px}
    .biz-action{display:flex;align-items:center;gap:var(--smp-space-3);padding:var(--smp-space-5) var(--smp-space-6);border-radius:18px;border:1px solid var(--smp-border);text-decoration:none;color:inherit;background:var(--smp-surface-soft);transition:all .2s;font-size:var(--smp-text-md);font-weight:800;min-height:60px;flex:1 0 auto;min-width:140px;justify-content:center}
    .biz-action svg{flex-shrink:0;width:24px;height:24px}
    .biz-action:hover{transform:translateY(-2px);box-shadow:var(--smp-shadow-soft)}
    .biz-action.success:hover{border-color:var(--smp-success-soft);background:var(--smp-success-soft)}
    .biz-action.warning:hover{border-color:var(--smp-warning-soft);background:var(--smp-warning-soft)}
    .biz-action.danger:hover{border-color:var(--smp-danger-soft);background:var(--smp-danger-soft)}
    .biz-action.primary:hover{border-color:var(--smp-primary-soft);background:var(--smp-primary-soft)}
    .biz-action.violet:hover{border-color:var(--smp-violet-soft);background:var(--smp-violet-soft)}
    .scope-chip{display:inline-flex;align-items:center;padding:5px 10px;border-radius:6px;background:var(--smp-primary-soft);color:var(--smp-primary);font-size:.74rem;font-weight:700;text-transform:uppercase;letter-spacing:.03em}
    .scope-chip.personal{background:var(--smp-violet-soft);color:var(--smp-violet)}
    .kpi-grid{display:grid;grid-template-columns:repeat(4,1fr);gap:14px;margin-bottom:24px}
    .partial-error-banner{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:12px 16px;border:1px solid var(--smp-warning);border-radius:14px;background:var(--smp-warning-soft);color:var(--smp-warning);font-weight:700;font-size:.9rem;margin-bottom:16px}
    .partial-error-banner button{flex-shrink:0}
    @media(max-width:1100px){.kpi-grid{grid-template-columns:repeat(2,1fr)}}
    @media(max-width:480px){.kpi-grid{grid-template-columns:1fr}}
    .modal-overlay{position:fixed;inset:0;background:rgba(0,0,0,.4);display:grid;place-items:center;z-index:1000;padding:16px}
    .modal-box{background:var(--smp-surface);border-radius:16px;padding:18px;max-width:420px;width:100%;max-height:calc(100dvh - 32px);overflow-y:auto;display:grid;gap:var(--smp-space-3);box-shadow:var(--smp-shadow-lg)}
    .modal-box h3{margin:0;font-size:1.15rem;line-height:1.3}
    .modal-box p{margin:0;color:var(--smp-muted);font-size:var(--smp-density-text-body);line-height:1.45}
    .modal-box label{font-weight:800;font-size:var(--smp-density-text-body);color:var(--smp-muted);text-transform:uppercase;letter-spacing:.03em}
    .modal-box .cash-input{box-sizing:border-box;width:100%;min-height:var(--smp-density-control-height);border:1px solid var(--smp-border);border-radius:10px;padding:8px 10px;font-size:var(--smp-density-text-body);font-weight:850;background:var(--smp-surface-soft);color:var(--smp-text);outline:0}
    .modal-box .cash-input:focus{border-color:var(--smp-primary);box-shadow:0 0 0 3px var(--smp-primary-soft)}
    .modal-box textarea{box-sizing:border-box;width:100%;min-height:var(--smp-density-control-height);border:1px solid var(--smp-border);border-radius:10px;padding:8px 10px;font-size:var(--smp-density-text-body);resize:vertical;background:var(--smp-surface-soft);color:var(--smp-text)}
    .modal-box .close-note-details{font-size:var(--smp-density-text-body);color:var(--smp-muted)}
    .modal-box .close-note-details summary{cursor:pointer;font-weight:800}
    .modal-actions{display:flex;flex-wrap:wrap;gap:8px;justify-content:flex-end;margin-top:var(--smp-space-2)}
    .close-confirm-btn{min-height:var(--smp-density-control-height);padding:8px 14px;border-radius:10px;border:none;background:var(--smp-danger);color:#fff;font-weight:800;cursor:pointer;transition:opacity .15s}
    .close-confirm-btn:disabled{opacity:.5;cursor:not-allowed}
    .business-actions-strip{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,148px),1fr));gap:8px;margin-bottom:12px}
    .biz-action{min-width:0;min-height:52px;justify-content:flex-start;gap:10px;padding:10px 12px;border-radius:var(--smp-radius-md);font-size:var(--smp-density-text-body);line-height:1.3;transition:border-color .15s,background .15s,box-shadow .15s}
    .biz-action svg{width:20px;height:20px}
    .biz-action:focus-visible{outline:3px solid var(--smp-focus-ring,var(--smp-primary));outline-offset:2px}
    @media(max-width:480px){.business-actions-strip{grid-template-columns:repeat(2,minmax(0,1fr));gap:7px}.biz-action{min-height:48px;padding:9px 10px;gap:8px}}
    @media(max-width:860px){.close-confirm-btn{min-height:var(--smp-density-touch-target)}}
  `],
})
export class DashboardPage implements OnInit {
  readonly trackByIndex = (i: number) => i;
  readonly config = inject(LocalConfigService);
  readonly session = inject(AuthSessionService);
  readonly currencySvc = inject(CurrencyService);
  private readonly toast = inject(ToastService);
  private readonly translate = inject(TranslateService);
  private readonly translationService = inject(TranslationService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly translationVersion = signal(1);

  constructor() {
    this.translate.onLangChange
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(() => this.translationVersion.update(v => v + 1));
  }

  private readonly repository = inject(DashboardRepository);
  private readonly auditRepository = inject(AuditRepository);
  private readonly dailySessionRepository = inject(AgentDailySessionRepository);
  private readonly sessionIntentFactory = inject(SessionIntentFactory);
  readonly dashboardStore = inject(DashboardStore);

  readonly dashboard = signal<DashboardResponse | null>(null);
  readonly activities = signal<DashboardActivity[]>([]);
  readonly adminAudit = signal<AuditLog[]>([]);
  readonly dailySession = signal<AgentDailySession | null>(null);
  readonly liveMode = signal(false);
  private stopLive = new Subject<void>();
  readonly loading = signal(false);
  readonly error = signal<string | null>(null);
  readonly partialErrors = signal<string[]>([]);

  private readonly errorNotificationEffect = effect(() => {
    const err = this.dashboardStore.error();
    if (err) {
      this.partialErrors.update((list) => (list.includes(err) ? list : [...list, err]));
    }
  }, { allowSignalWrites: true });
  readonly sessionSaving = signal(false);
  readonly showCloseDailySessionModal = signal(false);
  dailySessionCloseNote = '';
  dailySessionDeclaredCash: number | null = null;
  readonly selectedPeriod = signal('month');
  readonly selectedSource = signal('all');

  readonly topSellingProducts = signal<TopSellingProduct[]>([]);
  readonly stockAlertItems = signal<StockAlertItem[]>([]);
  readonly revenueChartData = signal<DailyRevenuePoint[]>([]);

  readonly recentMovements = computed(() => this.dashboardStore.recentMovements().content ?? []);

  readonly isAgent = computed(() => this.session.role() === 'AGENT');
  readonly isAdmin = computed(() => (this.session.role() ?? 'ADMIN') === 'ADMIN');
  readonly hasData = computed(() => {
    const stats = this.statistics();
    return (stats.totalProducts ?? 0) > 0 || (stats.salesInvoicesCount ?? 0) > 0;
  });
  readonly hasAnyData = computed(() =>
    !!this.dashboard() ||
    this.activities().length > 0 ||
    this.dashboardStore.stockLocations().length > 0 ||
    this.dashboardStore.recentMovements().content.length > 0,
  );
  readonly displaying = computed(() => !this.loading() || this.hasAnyData());
  readonly statistics = computed(() => this.dashboard()?.statistics ?? {});

  readonly dashboardPeriodOptions = computed(() => {
    this.translationVersion();
    return [
      { value: 'today', label: this.translate.instant('dashboard.filters.period_today') },
      { value: 'week', label: this.translate.instant('dashboard.filters.period_week') },
      { value: 'month', label: this.translate.instant('dashboard.filters.period_month') },
      { value: 'quarter', label: this.translate.instant('dashboard.filters.period_quarter') },
    ];
  });
  readonly dashboardPeriodLabel = computed(() =>
    this.dashboardPeriodOptions().find((option) => option.value === this.selectedPeriod())?.label ?? '',
  );

  readonly dashboardSourceOptions = computed(() => {
    this.translationVersion();
    return [
      { value: 'all', label: this.translate.instant('dashboard.filters.source_all') },
      { value: 'stock', label: this.translate.instant('dashboard.filters.source_stock') },
      { value: 'payment', label: this.translate.instant('dashboard.filters.source_payment') },
      { value: 'document', label: this.translate.instant('dashboard.filters.source_document') },
      { value: 'returns', label: this.translate.instant('dashboard.filters.source_returns') },
    ];
  });

  readonly filteredActivities = computed(() => {
    const source = this.selectedSource();
    const list = this.activities();
    if (source === 'all') return list;
    return list.filter((act) => {
      const type = (act.type || '').toLowerCase();
      const desc = (act.description || '').toLowerCase();
      if (source === 'stock') return type.includes('stock') || desc.includes('stock') || desc.includes('emplacement');
      if (source === 'payment') return type.includes('payment') || desc.includes('paiement');
      if (source === 'document') return type.includes('document') || desc.includes('ocr');
      if (source === 'returns') return type.includes('return') || desc.includes('retour');
      return true;
    });
  });

  readonly businessActions = computed<BusinessAction[]>(() => {
    this.translationVersion();
    const t = this.translate;
    if (this.isAgent()) {
      const actions: BusinessAction[] = [
        { label: t.instant('dashboard.actions.sale'), icon: 'VEN', route: '/app/invoices/sale', tone: 'success' },
      ];
      if (this.dailySession()) {
        actions.push({ label: t.instant('dashboard.actions.quick_sale'), icon: 'QCK', route: '/app/invoices/quick-sale', tone: 'success' });
      }
      actions.push(
        { label: t.instant('dashboard.actions.return'), icon: 'RET', route: '/app/invoices/returns', tone: 'warning' },
        { label: t.instant('dashboard.actions.catalog'), icon: 'PRD', route: '/app/products', tone: 'primary' },
        { label: t.instant('welcome_bar.sc_activity'), icon: 'ACT', route: '/app/activity', tone: 'violet' },
      );
      return actions;
    }
    return [
      { label: t.instant('dashboard.actions.sale'), icon: 'VEN', route: '/app/invoices/sale', tone: 'success' },
      { label: t.instant('dashboard.actions.return'), icon: 'RET', route: '/app/invoices/returns', tone: 'warning' },
      { label: t.instant('dashboard.actions.catalog'), icon: 'PRD', route: '/app/products', tone: 'primary' },
      { label: t.instant('dashboard.actions.stock'), icon: 'STK', route: '/app/stock/dashboard', tone: 'success' },
      { label: t.instant('welcome_bar.sc_activity'), icon: 'ACT', route: '/app/activity', tone: 'violet' },
    ];
  });

  readonly kpis = computed<KpiCard[]>(() => {
    this.translationVersion();
    const stats = this.statistics();
    const fin = this.dashboard()?.financial;
    const t = this.translate;
    if (this.isAgent()) {
      const daily = this.dailySession();
      const agentCards: KpiCard[] = [
        {
          label: t.instant('dashboard.kpi.my_sales'),
          value: this.money(stats.monthlySalesRevenue ?? stats.monthlyRevenue),
          hint: `${this.number(stats.salesInvoicesCount)} ${t.instant('dashboard.admin.sales_invoices_unit')} · ${t.instant('dashboard.filters.period_month')}`,
          trend: t.instant('welcome_bar.scope_personal'),
          tone: 'success',
          link: '/app/invoices/history',
          queryParams: { type: 'VENTE' },
        },
        {
          label: t.instant('dashboard.kpi.my_collected'),
          value: this.money(fin?.collectedAmount ?? daily?.totalRevenue),
          hint: daily ? t.instant('dashboard.kpi.my_collected_hint') : t.instant('dashboard.agent.no_session_desc'),
          trend: daily?.openedAt ? `${t.instant('dashboard.agent.from_session')} ${this.time(daily.openedAt)}` : t.instant('dashboard.kpi.trend_day'),
          tone: 'primary',
          link: '/app/invoices/history',
          queryParams: { status: 'PAYEE' },
        },
        {
          label: t.instant('dashboard.admin.remaining_label'),
          value: this.money(fin?.remainingToCollect),
          hint: `${this.number(stats.pendingInvoices)} ${t.instant('dashboard.admin.pending_invoices_unit')}`,
          trend: t.instant('dashboard.kpi.trend_day'),
          tone: (fin?.remainingToCollect ?? 0) > 0 ? 'warning' : 'success',
          link: '/app/invoices/history',
          queryParams: { status: 'EN_ATTENTE' },
        },
        {
          label: t.instant('welcome_bar.sc_my_session'),
          value: daily ? t.instant('welcome_bar.session_open') : t.instant('welcome_bar.session_closed'),
          hint: daily ? `${this.number(daily.salesInvoiceCount)} ${t.instant('dashboard.admin.sales_invoices_unit')}` : t.instant('dashboard.agent.session_not_open'),
          trend: daily ? 'LIVE' : t.instant('dashboard.kpi.trend_open'),
          tone: daily ? 'success' : 'warning',
          link: '/app/pos-management/daily-session',
        },
      ];
      return agentCards;
    }
    const periodTag = this.dashboardPeriodLabel() || t.instant('dashboard.filters.period_month');
    const adminCards: KpiCard[] = [
      {
        label: t.instant('dashboard.kpi.daily_revenue'),
        value: this.money(stats.monthlySalesRevenue ?? stats.monthlyRevenue),
        hint: `${this.number(stats.salesInvoicesCount)} ${t.instant('dashboard.admin.sales_invoices_unit')} · ${periodTag}`,
        trend: this.trendLabel(this.dashboard()?.metrics?.revenueChangePercent),
        tone: 'success',
        link: '/app/invoices/history',
        queryParams: { type: 'VENTE' },
      },
      {
        label: t.instant('dashboard.admin.collected_label'),
        value: this.money(fin?.collectedAmount),
        hint: `${t.instant('dashboard.admin.payment_rate')}: ${this.percent(this.dashboard()?.kpiIndicatifs?.paymentRatePercent)}`,
        trend: periodTag,
        tone: 'primary',
        link: '/app/invoices/history',
        queryParams: { status: 'PAYEE' },
      },
      {
        label: t.instant('dashboard.admin.remaining_label'),
        value: this.money(fin?.remainingToCollect),
        hint: `${this.number(stats.pendingInvoices)} ${t.instant('dashboard.admin.pending_invoices_unit')}`,
        trend: periodTag,
        tone: (fin?.remainingToCollect ?? 0) > 0 ? 'warning' : 'success',
        link: '/app/invoices/history',
        queryParams: { status: 'EN_ATTENTE' },
      },
      {
        label: t.instant('dashboard.kpi.low_stock'),
        value: this.number(this.stockAlertItems().length),
        hint: t.instant('dashboard.admin.product_count', { count: stats.totalProducts ?? 0 }),
        trend: stats.totalProducts ? `${this.number(stats.totalProducts)} ${t.instant('dashboard.kpi.products').toLowerCase()}` : '—',
        tone: this.stockAlertItems().length > 0 ? 'danger' : 'success',
        link: '/app/stock/dashboard',
      },
    ];
    return adminCards;
  });

  readonly priorities = computed<DashboardPriority[]>(() => {
    this.translationVersion();
    const t = this.translate;
    const items: DashboardPriority[] = [];
    const unconfigured = this.dashboardStore.stockLocations().filter((l) => !l.configured).length;
    if (unconfigured > 0) items.push({ label: t.instant('dashboard.admin.priority_locations'), value: String(unconfigured), description: t.instant('dashboard.admin.priority_locations_desc'), route: '/app/stock/locations', tone: 'primary' });
    return items;
  });

  readonly roleTitle = computed(() => {
    this.translationVersion();
    return this.translate.instant('dashboard.admin.role_title', { role: this.session.role() ?? 'ADMIN' });
  });
  readonly roleHeadline = computed(() => {
    this.translationVersion();
    return this.translate.instant('dashboard.admin.role_headline');
  });
  readonly roleDescription = computed(() => {
    this.translationVersion();
    return this.translate.instant('dashboard.admin.role_desc');
  });

  readonly stockBars = computed(() => {
    const locations = this.dashboardStore.stockLocations();
    if (!locations.length) return [];
    const totalQty = locations.reduce((s, l) => s + (l.totalQuantity ?? 0), 0) || 1;
    return locations.map((loc) => ({
      label: loc.label, value: String(loc.productCount ?? 0),
      percent: Math.round(((loc.totalQuantity ?? 0) / totalQty) * 100),
      hint: this.translate.instant('dashboard.admin.product_count', { count: loc.productCount }),
      icon: loc.type === 'HOME' ? 'home' as const : 'rayon' as const,
      route: ['/app/stock/locations', loc.code], queryParams: {},
    }));
  });

  ngOnInit(): void {
    this.load();
  }

  load(): void {
    this.loading.set(true);
    this.error.set(null);
    this.partialErrors.set([]);
    const admin = this.isAdmin();
    const isAgent = this.isAgent();
    const TIMEOUT = 8000;
    let hasError = false;
    const onError = (label: string) => {
      hasError = true;
      this.partialErrors.update((list) => (list.includes(label) ? list : [...list, label]));
      return of(null);
    };

    this.dashboardStore.loadLocations();
    this.dashboardStore.loadRecentMovements({ page: 0, size: 8 });

    forkJoin({
      agg: this.repository.getAggregate(this.selectedPeriod()).pipe(timeout(TIMEOUT), catchError(() => onError('aggregate'))),
      act: this.repository.getActivities(10).pipe(timeout(TIMEOUT), catchError(() => onError('activities'))),
      audit: admin ? this.auditRepository.list({ page: 0, pageSize: 8 }).pipe(timeout(TIMEOUT), catchError(() => onError('audit'))) : of(null),
      daily: isAgent ? this.dailySessionRepository.getCurrentSession().pipe(timeout(TIMEOUT), catchError(() => onError('daily-session'))) : of(null),
    })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(({ agg, act, audit, daily }) => {
        if (agg) {
          this.dashboard.set(agg.dashboard);
          if (agg.dashboard?.recentActivities && !act?.recentActivities?.length) {
            this.activities.set(agg.dashboard.recentActivities);
          }
          if (agg.topSellingProducts?.length) {
            this.topSellingProducts.set(agg.topSellingProducts.map(p => ({ ...p, label: p.productName ?? p.label })));
          }
          if (agg.stockAlerts) this.stockAlertItems.set(agg.stockAlerts);
          if (agg.revenueChart) this.revenueChartData.set(agg.revenueChart);
        }
        if (act?.recentActivities) {
          this.activities.set(act.recentActivities);
        }
        if (admin && audit) {
          this.adminAudit.set(audit.content ?? []);
        }
        if (isAgent) {
          this.dailySession.set(daily);
        }
        this.loading.set(false);
        if (hasError && !this.dashboard() && !this.activities().length) {
          this.error.set(this.translate.instant('dashboard.page.load_error'));
        }
      });
  }

  setDashboardPeriod(period: string): void { this.selectedPeriod.set(period); this.load(); }
  setDashboardSource(source: string): void { this.selectedSource.set(source); }

  toggleLiveMode(): void {
    this.liveMode.update((v) => !v);
    if (this.liveMode()) {
      this.stopLive = new Subject<void>();
      interval(30_000)
        .pipe(
          takeUntil(this.stopLive),
          takeUntilDestroyed(this.destroyRef),
        )
        .subscribe(() => this.dashboardStore.loadRecentMovements({ page: 0, size: 8 }));
    } else {
      this.stopLive.next();
      this.stopLive.complete();
    }
  }

  openDailySession(): void {
    if (!this.isAgent() || this.sessionSaving()) return;
    this.sessionSaving.set(true);
    this.sessionIntentFactory.open();
    this.dailySessionRepository.openSession({}).pipe(catchError(() => of(null)), takeUntilDestroyed(this.destroyRef)).subscribe((session) => {
      if (session) {
        this.dailySession.set(session);
        this.toast.success(this.translate.instant('pos_management.daily_session.session_opened'));
      }
      this.sessionSaving.set(false);
    });
  }

  promptCloseDailySession(): void { this.dailySessionCloseNote = ''; this.dailySessionDeclaredCash = null; this.showCloseDailySessionModal.set(true); }
  cancelCloseDailySession(): void { this.showCloseDailySessionModal.set(false); }

  confirmCloseDailySession(): void {
    if (!this.isAgent() || this.sessionSaving()) return;
    this.sessionSaving.set(true);
    this.sessionIntentFactory.close({ closeNote: this.dailySessionCloseNote || undefined, declaredCash: this.dailySessionDeclaredCash ?? undefined });
    this.dailySessionRepository.closeSession({ closeNote: this.dailySessionCloseNote || undefined, declaredCash: this.dailySessionDeclaredCash ?? undefined }).pipe(catchError(() => of(null)), takeUntilDestroyed(this.destroyRef)).subscribe(() => {
      this.dailySession.set(null);
      this.sessionSaving.set(false);
      this.showCloseDailySessionModal.set(false);
    });
  }

  money(v?: number): string { return this.currencySvc.format(v); }
  number(v?: number): string { return Number(v ?? 0).toLocaleString(this.currencySvc.locale(), { maximumFractionDigits: 0 }); }
  percent(v?: number): string { return typeof v === 'number' ? `${v}%` : '-'; }
  time(v?: string): string { return v ? new Date(v).toLocaleTimeString() : ''; }
  trendLabel(v?: number): string {
    if (v == null) return '-';
    return v >= 0 ? `+${v}%` : `${v}%`;
  }

}
