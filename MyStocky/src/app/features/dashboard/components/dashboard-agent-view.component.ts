import { CommonModule } from '@angular/common';
import { ChangeDetectionStrategy, Component, EventEmitter, Input, Output, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';
import { CurrencyService } from '../../../core/services/currency.service';
import { AgentDailySession } from '../../pos-management/models/agent-daily-session.model';
import { StockLocationSummary } from '../../stock/models/stock.model';
import { DashboardActivity } from '../models/dashboard.model';
import { EmptyStateComponent } from '../../../shared/ui/empty-state.component';
import { ConfirmModalComponent } from '../../../shared/ui/confirm-modal.component';
import { fadeSlideUp, listStagger } from '../../../shared/animations/dashboard.animations';
import { SmpEnumPipe } from '../../../shared/pipes/smp-enum.pipe';
import { SmpButtonComponent } from '../../../shared/ui/smp-button.component';

@Component({
  selector: 'app-dashboard-agent-view',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CommonModule, RouterLink, TranslatePipe, EmptyStateComponent, ConfirmModalComponent, SmpEnumPipe, SmpButtonComponent],
  animations: [fadeSlideUp, listStagger],
  template: `
    <section class="agent-grid" [@listStagger]="activities.length">
      <article class="smp-card agent-session-card" [@fadeSlideUp]>
        <div class="card-head inline">
          <div>
            <span class="smp-pill success">{{ 'dashboard.agent.my_session' | translate }}</span>
            <h3>{{ 'dashboard.agent.session_title' | translate }}</h3>
            <p>{{ 'dashboard.agent.session_desc' | translate }}</p>
          </div>
          <div class="session-actions">
            <button smpButton variant="primary" size="sm" type="button"
              *ngIf="!dailySession" [disabled]="sessionSaving" [loading]="sessionSaving"
              (click)="openSession.emit()">
              {{ sessionSaving ? ('dashboard.agent.opening' | translate) : ('dashboard.agent.open_register' | translate) }}
            </button>
            <button smpButton variant="danger" size="sm" type="button"
              *ngIf="dailySession" [disabled]="sessionSaving" [loading]="sessionSaving"
              (click)="closeSession.emit()">
              {{ sessionSaving ? ('dashboard.agent.closing' | translate) : ('dashboard.agent.close_register' | translate) }}
            </button>
          </div>
        </div>
        <div class="session-strip">
          <div>
            <span>{{ 'dashboard.agent.date' | translate }}</span>
            <strong>{{ todayLabel }}</strong>
          </div>
          <div>
            <span>{{ 'dashboard.agent.status' | translate }}</span>
            <strong>
              <span class="status-badge" [class.open]="dailySession?.status === 'OPEN'">
                {{ (dailySession?.status | smpEnum:'common') || ('dashboard.agent.none' | translate) }}
              </span>
            </strong>
          </div>
          <div>
            <span>{{ 'dashboard.agent.session_sales' | translate }}</span>
            <strong class="num">{{ number(dailySession?.salesInvoiceCount) }}</strong>
          </div>
          <div>
            <span>{{ 'dashboard.agent.collected_amount' | translate }}</span>
            <strong class="num">{{ money(dailySession?.totalRevenue) }}</strong>
          </div>
        </div>
        <div class="agent-quick-links">
          <a smpButton variant="secondary" size="sm" routerLink="/app/products">{{ 'dashboard.actions.catalog' | translate }}</a>
          <a smpButton variant="secondary" size="sm" routerLink="/app/invoices/quick-sale" *ngIf="dailySession">{{ 'dashboard.actions.quick_sale' | translate }}</a>
          <a smpButton variant="secondary" size="sm" routerLink="/app/invoices/history">{{ 'dashboard.agent.journal' | translate }}</a>
          <a smpButton variant="secondary" size="sm" routerLink="/app/pos-management/daily-session">{{ 'dashboard.agent.session_cockpit' | translate }}</a>
        </div>
      </article>

      <article class="smp-card agent-activity-card" [@fadeSlideUp]>
        <div class="card-head inline">
          <div>
            <span class="smp-pill primary">{{ 'dashboard.agent.my_activity' | translate }}</span>
            <h3>{{ 'dashboard.agent.activity_title' | translate }}</h3>
          </div>
          <a smpButton variant="secondary" size="sm" routerLink="/app/invoices/history">{{ 'dashboard.agent.journal' | translate }}</a>
        </div>

        <div class="agent-charts-section" *ngIf="dailySession; else noSession">
          <div class="agent-fin-cards" *ngIf="financials() as f">
            <div class="agent-fin-box">
              <span>{{ 'dashboard.agent.sold_today' | translate }}</span>
              <strong>{{ money(f.sold) }}</strong>
            </div>
            <div class="agent-fin-box success">
              <span>{{ 'dashboard.agent.collected' | translate }}</span>
              <strong>{{ money(f.collected) }}</strong>
            </div>
            <div class="agent-fin-box warning">
              <span>{{ 'dashboard.agent.remaining' | translate }}</span>
              <strong>{{ money(f.remaining) }}</strong>
            </div>
          </div>

          <div class="agent-chart-group" *ngIf="financials() as f">
            <label>
              <span>{{ 'dashboard.agent.cash_tracking' | translate }}</span>
              <strong>{{ money(f.collected) }} / {{ money(f.sold) }}</strong>
            </label>
            <div class="agent-fin-stacked-bar">
              <div class="bar-segment collected" [style.width.%]="f.collectedPercent"
                [title]="('dashboard.agent.collected' | translate) + ' : ' + money(f.collected)">
                {{ f.collectedPercent }}%
              </div>
              <div class="bar-segment remaining" [style.width.%]="f.remainingPercent" *ngIf="f.remainingPercent > 0"
                [title]="('dashboard.agent.remaining' | translate) + ' : ' + money(f.remaining)">
                {{ f.remainingPercent }}%
              </div>
            </div>
          </div>

          <div class="agent-ops-progress-list">
            <div *ngFor="let op of operations(); trackBy: trackByIndex" class="agent-ops-item">
              <div class="agent-ops-header">
                <span>{{ op.label }}</span>
                <strong class="num">{{ op.count }}</strong>
              </div>
              <div class="agent-ops-bar">
                <div class="agent-ops-bar-fill" [class]="op.class" [style.width.%]="op.percent"></div>
              </div>
            </div>
          </div>
        </div>

        <ng-template #noSession>
          <app-empty-state icon="POS" [title]="'dashboard.agent.no_session' | translate"
            [description]="'dashboard.agent.no_session_desc' | translate" />
        </ng-template>
      </article>

      <article class="smp-card agent-stock-card" [@fadeSlideUp]>
        <div class="card-head inline">
          <div>
            <span class="smp-pill success">{{ 'dashboard.agent.stock' | translate }}</span>
            <h3>{{ 'dashboard.agent.stock_title' | translate }}</h3>
          </div>
          <a smpButton variant="secondary" size="sm" routerLink="/app/products">{{ 'dashboard.actions.catalog' | translate }}</a>
        </div>
        <div class="premium-bar-list" *ngIf="stockBars().length; else emptyStock">
          <a *ngFor="let item of stockBars(); trackBy: trackByIndex" [routerLink]="item.route" [queryParams]="item.queryParams" class="premium-bar-item">
            <div class="bar-header">
              <span class="bar-icon-badge">
                <svg *ngIf="item.icon === 'rayon'" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="16" height="16"><path d="M3 21V9l9-5 9 5v12"/><path d="M9 21v-9h6v9"/></svg>
                <svg *ngIf="item.icon === 'home'" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="16" height="16"><path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><polyline points="9 22 9 12 15 12 15 22"/></svg>
                <svg *ngIf="item.icon === 'stock'" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="16" height="16"><path d="M21 10V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l2-1.14"/><path d="M16.5 9.4L7.55 4.24"/></svg>
              </span>
              <strong class="bar-title">{{ item.label }}</strong>
              <span class="bar-value">{{ item.value }}</span>
            </div>
            <div class="bar-track">
              <div class="bar-progress stock" [style.width.%]="item.percent"></div>
            </div>
            <small class="bar-hint">{{ item.hint }} ({{ item.percent }}%)</small>
          </a>
        </div>
        <ng-template #emptyStock>
          <app-empty-state icon="STK" [title]="'dashboard.agent.stock_empty' | translate"
            [description]="'dashboard.agent.stock_empty_desc' | translate" />
        </ng-template>
      </article>

      <article class="smp-card agent-recent-card" [@fadeSlideUp]>
        <div class="card-head inline">
          <div>
            <span class="smp-pill violet">{{ 'dashboard.agent.recent' | translate }}</span>
            <h3>{{ 'dashboard.agent.recent_title' | translate }}</h3>
          </div>
          <div class="agent-recent-head-actions">
            <small>{{ activities.length }} {{ 'dashboard.agent.events' | translate }}</small>
            <a smpButton variant="secondary" size="sm" routerLink="/app/activity">{{ 'welcome_bar.see_all_activity' | translate }}</a>
            <a smpButton variant="secondary" size="sm" routerLink="/app/reports">{{ 'welcome_bar.sc_my_reports' | translate }}</a>
          </div>
        </div>
        <div class="smp-activity-list" *ngIf="activities.length; else emptyActivity">
          <ng-container *ngFor="let activity of activities; trackBy: trackByIndex">
            <a *ngIf="activity.route; else plainAgentAct" [routerLink]="activity.route" class="agent-act-link">
              <b [class]="activityTone(activity.type)">{{ activity.type | smpEnum:'activity_type' }}</b>
              <div>
                <strong>{{ activity.description || ('dashboard.admin.smp_activity' | translate) }}</strong>
                <span>{{ activity.timestamp | date: 'short' }} - {{ (activity.status | smpEnum:'status') || 'OK' }}</span>
              </div>
            </a>
            <ng-template #plainAgentAct>
              <div>
                <b [class]="activityTone(activity.type)">{{ activity.type | smpEnum:'activity_type' }}</b>
                <div>
                  <strong>{{ activity.description || ('dashboard.admin.smp_activity' | translate) }}</strong>
                  <span>{{ activity.timestamp | date: 'short' }} - {{ (activity.status | smpEnum:'status') || 'OK' }}</span>
                </div>
              </div>
            </ng-template>
          </ng-container>
        </div>
        <ng-template #emptyActivity>
          <app-empty-state icon="AUD" [title]="'dashboard.agent.no_activity' | translate"
            [description]="'dashboard.agent.no_activity_desc' | translate" />
        </ng-template>
      </article>
    </section>
  `,
  styles: [`
    .agent-grid{display:grid;gap:var(--smp-space-5);grid-template-columns:1fr}
    .session-actions,.agent-quick-links{display:flex;gap:var(--smp-space-2);flex-wrap:wrap}
    .agent-quick-links{margin-top:12px}
    .session-strip{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:12px;padding:14px;border-radius:12px;background:var(--smp-surface-soft);margin-top:12px}
    .session-strip div{display:grid;gap:4px}
    .session-strip span{font-size:var(--smp-text-xs);font-weight:600;color:var(--smp-muted)}
    .session-strip strong{font-size:1rem;font-weight:700}
    .status-badge{display:inline-flex;padding:2px 8px;border-radius:999px;background:var(--smp-muted-soft,var(--smp-surface-raised));color:var(--smp-muted);font-size:var(--smp-text-xs);font-weight:700}
    .status-badge.open{background:var(--smp-success-soft);color:var(--smp-success)}
    .num{font-variant-numeric:tabular-nums}
    .agent-charts-section{display:grid;gap:var(--smp-space-4);padding-top:12px}
    .agent-fin-cards{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:10px}
    .agent-fin-box{display:grid;gap:4px;padding:10px 12px;border-radius:10px;border:1px solid var(--smp-border);background:var(--smp-surface-soft)}
    .agent-fin-box span{font-size:var(--smp-text-xs);color:var(--smp-muted);font-weight:600}
    .agent-fin-box strong{font-size:.98rem;font-weight:700;font-variant-numeric:tabular-nums}
    .agent-fin-box.success strong{color:var(--smp-success)}
    .agent-fin-box.warning strong{color:var(--smp-warning)}
    .agent-chart-group{display:grid;gap:8px}
    .agent-chart-group label{display:flex;justify-content:space-between;font-weight:600;color:var(--smp-muted);font-size:.82rem}
    .agent-chart-group label strong{color:var(--smp-text);font-size:.92rem;font-variant-numeric:tabular-nums}
    .agent-fin-stacked-bar{display:flex;height:28px;border-radius:999px;overflow:hidden;background:var(--smp-border)}
    .bar-segment{display:flex;align-items:center;justify-content:center;font-size:var(--smp-text-xs);font-weight:700;color:#fff;transition:width .6s cubic-bezier(.22,1,.36,1)}
    .bar-segment.collected{background:var(--smp-success)}
    .bar-segment.remaining{background:var(--smp-warning)}
    .agent-ops-progress-list{display:grid;gap:10px}
    .agent-ops-item{display:grid;gap:6px}
    .agent-ops-header{display:flex;justify-content:space-between;font-size:.85rem}
    .agent-ops-header span{color:var(--smp-muted)}
    .agent-ops-header strong{font-weight:700}
    .agent-ops-bar{height:8px;border-radius:999px;background:var(--smp-border);overflow:hidden}
    .agent-ops-bar-fill{height:100%;border-radius:999px;transition:width .6s cubic-bezier(.22,1,.36,1)}
    .agent-ops-bar-fill.sales{background:linear-gradient(90deg,var(--smp-success),color-mix(in srgb,var(--smp-success),white 40%))}
    :host-context(html[dir="rtl"]) .agent-ops-bar-fill.sales{background:linear-gradient(-90deg,var(--smp-success),color-mix(in srgb,var(--smp-success),white 40%))}
    .agent-ops-bar-fill.payments{background:linear-gradient(90deg,var(--smp-primary),color-mix(in srgb,var(--smp-primary),white 40%))}
    :host-context(html[dir="rtl"]) .agent-ops-bar-fill.payments{background:linear-gradient(-90deg,var(--smp-primary),color-mix(in srgb,var(--smp-primary),white 40%))}
    .agent-ops-bar-fill.returns{background:linear-gradient(90deg,var(--smp-warning),color-mix(in srgb,var(--smp-warning),white 40%))}
    :host-context(html[dir="rtl"]) .agent-ops-bar-fill.returns{background:linear-gradient(-90deg,var(--smp-warning),color-mix(in srgb,var(--smp-warning),white 40%))}
    .agent-ops-bar-fill.transfers{background:linear-gradient(90deg,var(--smp-violet),color-mix(in srgb,var(--smp-violet),white 40%))}
    :host-context(html[dir="rtl"]) .agent-ops-bar-fill.transfers{background:linear-gradient(-90deg,var(--smp-violet),color-mix(in srgb,var(--smp-violet),white 40%))}
    .premium-bar-list{display:grid;gap:8px}
    .premium-bar-item{display:grid;gap:var(--smp-space-2);padding:14px;border:1px solid var(--smp-border);border-radius:12px;background:var(--smp-surface-soft);text-decoration:none;color:inherit;transition:border-color .25s}
    .premium-bar-item:hover{border-color:var(--smp-primary)}
    .bar-header{display:flex;gap:10px;align-items:center}
    .bar-icon-badge{min-width:36px;min-height:36px;width:36px;height:36px;display:inline-flex;align-items:center;justify-content:center;border-radius:10px;background:var(--smp-surface-raised)}
    .bar-title{flex:1;font-size:.9rem;font-weight:600}
    .bar-value{font-weight:700;font-variant-numeric:tabular-nums}
    .bar-track{height:7px;border-radius:999px;background:var(--smp-border);overflow:hidden}
    .bar-progress{height:100%;border-radius:999px;background:var(--smp-primary);transition:width .8s cubic-bezier(.22,1,.36,1)}
    .bar-progress.stock{background:linear-gradient(90deg,var(--smp-success),var(--smp-primary))}
    :host-context(html[dir="rtl"]) .bar-progress.stock{background:linear-gradient(-90deg,var(--smp-success),var(--smp-primary))}
    .bar-hint{font-size:var(--smp-text-xs);color:var(--smp-muted)}
    .agent-recent-head-actions{display:flex;align-items:center;flex-wrap:wrap;gap:8px}
    .agent-act-link{text-decoration:none;color:inherit;border:1px solid transparent;border-radius:10px;transition:border-color .15s,background .15s}
    .agent-act-link:hover{border-color:var(--smp-primary);background:var(--smp-surface)}
    @media(max-width:640px){.session-strip,.agent-fin-cards{grid-template-columns:repeat(2,minmax(0,1fr))}}
    @media(min-width:900px){.agent-grid{grid-template-columns:1fr 1fr}}
  `],
})
export class DashboardAgentViewComponent {
  readonly trackByIndex = (i: number) => i;
  private readonly translate = inject(TranslateService);
  readonly currencySvc = inject(CurrencyService);

  @Input() dailySession: AgentDailySession | null = null;
  @Input() activities: DashboardActivity[] = [];
  @Input() stockLocations: StockLocationSummary[] = [];
  @Input() sessionSaving = false;

  @Output() readonly openSession = new EventEmitter<void>();
  @Output() readonly closeSession = new EventEmitter<void>();

  readonly todayLabel = new Date().toLocaleDateString();

  readonly financials = computed(() => {
    const daily = this.dailySession;
    if (!daily) return null;
    const sold = daily.totalSalesAmount ?? daily.totalRevenue ?? 0;
    const collected = daily.totalRevenue ?? 0;
    const remaining = daily.remainingToCollect ?? Math.max(0, sold - collected);
    const total = Math.max(collected + remaining, 1);
    return {
      sold, collected, remaining,
      collectedPercent: Math.min(100, Math.round((collected / total) * 100)),
      remainingPercent: Math.max(0, 100 - Math.min(100, Math.round((collected / total) * 100))),
    };
  });

  readonly operations = computed(() => {
    const daily = this.dailySession;
    if (!daily) return [];
    const t = this.translate;
    const sales = daily.salesInvoiceCount ?? 0;
    const payments = daily.paymentCount ?? 0;
    const returns = daily.returnCount ?? 0;
    const transfers = daily.stockTransferCount ?? 0;
    const total = Math.max(sales + payments + returns + transfers, 1);
    return [
      { label: t.instant('dashboard.actions.sale'), count: sales, percent: Math.round((sales / total) * 100), class: 'sales' },
      { label: t.instant('dashboard.kpi.my_payments'), count: payments, percent: Math.round((payments / total) * 100), class: 'payments' },
      { label: t.instant('dashboard.actions.return'), count: returns, percent: Math.round((returns / total) * 100), class: 'returns' },
      { label: t.instant('dashboard.actions.transfer'), count: transfers, percent: Math.round((transfers / total) * 100), class: 'transfers' },
    ];
  });

  readonly stockBars = computed(() => {
    const locations = this.stockLocations;
    if (!locations.length) return [];
    const totalQty = locations.reduce((sum, loc) => sum + (loc.totalQuantity ?? 0), 0) || 1;
    return locations.map((loc) => ({
      label: loc.label,
      value: String(loc.productCount ?? 0),
      percent: Math.round(((loc.totalQuantity ?? 0) / totalQty) * 100),
      hint: this.translate.instant('dashboard.admin.product_count', { count: loc.productCount }),
      icon: (loc as any).type === 'HOME' ? 'home' : 'rayon',
      route: ['/app/stock/locations', loc.code],
      queryParams: {},
    }));
  });

  money(value?: number): string {
    return this.currencySvc.format(value);
  }

  number(value?: number): string {
    return Number(value ?? 0).toLocaleString(this.currencySvc.locale(), { maximumFractionDigits: 0 });
  }

  activityTone(type?: string): string {
    const u = (type ?? '').toLowerCase();
    if (u.includes('vente') || u.includes('paiement') || u.includes('success')) return 'success';
    if (u.includes('retour') || u.includes('warning')) return 'warning';
    if (u.includes('erreur') || u.includes('echec') || u.includes('danger')) return 'danger';
    return 'primary';
  }
}
