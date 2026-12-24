import { CommonModule } from '@angular/common';
import { ChangeDetectionStrategy, Component, Input, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';
import { CurrencyService } from '../../../core/services/currency.service';
import { StockLocationSummary } from '../../stock/models/stock.model';
import { DashboardActivity, DashboardPriority, DashboardResponse, DashboardStatistics, DashboardStockBarItem, TopSellingProduct, StockAlertItem } from '../models/dashboard.model';
import { EmptyStateComponent } from '../../../shared/ui/empty-state.component';
import { dashboardSection, listStagger } from '../../../shared/animations/dashboard.animations';
import { SmpEnumPipe } from '../../../shared/pipes/smp-enum.pipe';
import { DashboardLineChartComponent, DailyRevenuePoint } from './dashboard-line-chart.component';
import { DashboardExplainerModalComponent } from './dashboard-explainer-modal.component';

interface FinancialSummaryMetric {
  labelKey: string;
  value: string;
  hint?: string;
  partial?: boolean;
}

@Component({
  selector: 'app-dashboard-admin-view',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CommonModule, RouterLink, TranslatePipe, EmptyStateComponent, SmpEnumPipe, DashboardLineChartComponent, DashboardExplainerModalComponent],
  animations: [dashboardSection, listStagger],
  template: `
    <div class="dashboard-sections">

      <!-- Role Card -->
      <div class="dashboard-row-split" [@dashboardSection]>
        <article class="smp-card role-card">
          <div class="card-head">
            <span class="smp-pill">{{ roleTitle }}</span>
            <h3>{{ roleHeadline }}</h3>
            <p>{{ roleDescription }}</p>
          </div>
          <div class="role-strip">
            <div>
              <span class="role-icon-box"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="16" height="16"><rect x="3" y="4" width="18" height="18" rx="2" ry="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/></svg></span>
              <div><span>{{ 'dashboard.admin.op_date' | translate }}</span><strong>{{ todayLabel }}</strong></div>
            </div>
            <div>
              <span class="role-icon-box"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="16" height="16"><rect x="3" y="11" width="18" height="11" rx="2" ry="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/></svg></span>
              <div><span>{{ 'dashboard.admin.mode' | translate }}</span><strong>{{ role | smpEnum:'role' }}</strong></div>
            </div>
          </div>
        </article>

        <!-- Priority Card -->
        <article class="smp-card priority-card" *ngIf="priorities.length">
          <div class="card-head inline">
            <div>
              <span class="smp-pill warning">{{ 'dashboard.admin.priorities' | translate }}</span>
              <h3>{{ 'dashboard.admin.priorities_title' | translate }}</h3>
            </div>
            <small>{{ priorities.length }} {{ 'dashboard.admin.points' | translate }}</small>
          </div>
          <div class="priority-list">
            <a *ngFor="let p of priorities; trackBy: trackByIndex" [routerLink]="p.route" [queryParams]="p.queryParams" [class]="p.tone">
              <div><b>{{ p.label }}</b><span>{{ p.description }}</span></div>
              <strong>{{ p.value }}</strong>
            </a>
          </div>
        </article>
      </div>

      <section class="smp-card finance-card" *ngIf="financialMetrics().length">
        <div class="card-head finance-head">
          <div>
            <span class="smp-pill success">{{ 'dashboard.admin.finance_pill' | translate }}</span>
            <h3>{{ 'dashboard.admin.finance_title' | translate }}</h3>
            <p>{{ 'dashboard.admin.finance_desc' | translate }}</p>
          </div>
          <span class="finance-period">{{ 'dashboard.admin.finance_current_month' | translate }}</span>
        </div>
        <p class="finance-period-note">{{ 'dashboard.admin.finance_period_note' | translate }}</p>
        <div class="finance-grid">
          <article class="finance-metric" *ngFor="let metric of financialMetrics(); trackBy: trackByIndex">
            <span class="finance-metric-label">{{ metric.labelKey | translate }}</span>
            <strong>{{ metric.value }}</strong>
            <small *ngIf="metric.hint">{{ metric.hint }}</small>
            <span class="finance-badge" *ngIf="metric.partial">{{ 'dashboard.admin.margin_partial' | translate }}</span>
          </article>
        </div>
      </section>

      <!-- Revenue Line Chart + Top 5 Products -->
      <div class="dashboard-row-split" [@dashboardSection]>
        <article class="smp-card chart-card">
          <div class="card-head inline">
            <div>
              <span class="smp-pill primary">{{ 'dashboard.admin.revenue_chart_pill' | translate }}</span>
              <h3>{{ 'dashboard.admin.revenue_chart_title' | translate }}</h3>
              <p>{{ 'dashboard.admin.revenue_chart_desc' | translate:{ period: revenuePeriodLabel } }}</p>
            </div>
            <button class="info-btn" type="button" (click)="showExplainer.set(true)" [title]="'dashboard.explainer.pill' | translate" [attr.aria-label]="'dashboard.explainer.pill' | translate">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="18" height="18" aria-hidden="true"><circle cx="12" cy="12" r="10"/><line x1="12" y1="16" x2="12" y2="12"/><line x1="12" y1="8" x2="12.01" y2="8"/></svg>
            </button>
          </div>
          <app-dashboard-line-chart *ngIf="revenueData.length; else emptyRevenue" [data]="revenueData" />
          <ng-template #emptyRevenue><app-empty-state icon="CA" [title]="'dashboard.admin.revenue_empty' | translate" [description]="'dashboard.admin.revenue_empty_desc' | translate" /></ng-template>
        </article>

        <article class="smp-card chart-card">
          <div class="card-head inline">
            <div>
              <span class="smp-pill success">{{ 'dashboard.admin.top5_pill' | translate }}</span>
              <h3>{{ 'dashboard.admin.top5_title' | translate }}</h3>
            </div>
            <a class="smp-action-secondary" routerLink="/app/products">{{ 'dashboard.admin.view_all' | translate }}</a>
          </div>
          <div class="top5-bar-list" *ngIf="topProducts.length; else emptyTop5">
            <div *ngFor="let product of topProducts; let i = index; trackBy: trackByIndex" class="top5-bar-item">
              <div class="top5-rank">#{{ i + 1 }}</div>
              <div class="top5-info">
                <strong>{{ product.label }}</strong>
                <span>{{ product.salesCount }} {{ 'dashboard.admin.sales_count' | translate }}</span>
              </div>
              <div class="top5-bar-track">
                <div class="top5-bar-fill" [style.width.%]="topProductPercent(product)"></div>
              </div>
            </div>
          </div>
          <ng-template #emptyTop5><app-empty-state icon="PRD" [title]="'dashboard.admin.prod_empty' | translate" [description]="'dashboard.admin.prod_empty_desc' | translate" /></ng-template>
        </article>
      </div>

      <!-- Stock Distribution + Stock Alerts -->
      <div class="dashboard-row-split" [@dashboardSection]>
        <article class="smp-card chart-card">
          <div class="card-head inline">
            <div>
              <span class="smp-pill success">{{ 'dashboard.admin.stock_chart_pill' | translate }}</span>
              <h3>{{ 'dashboard.admin.stock_chart_title' | translate }}</h3>
            </div>
            <a class="smp-action-secondary" routerLink="/app/stock/dashboard">{{ 'dashboard.admin.view_stock' | translate }}</a>
          </div>
          <div class="premium-bar-list" *ngIf="stockBars.length; else emptyStockChart">
            <a *ngFor="let item of stockBars; trackBy: trackByIndex" [routerLink]="item.route" [queryParams]="item.queryParams" class="premium-bar-item">
              <div class="bar-header">
                <span class="bar-icon-badge">
                  <svg *ngIf="item.icon==='rayon'" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="16" height="16"><path d="M3 21V9l9-5 9 5v12"/><path d="M9 21v-9h6v9"/></svg>
                  <svg *ngIf="item.icon==='home'" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="16" height="16"><path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><polyline points="9 22 9 12 15 12 15 22"/></svg>
                  <svg *ngIf="item.icon==='stock'" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="16" height="16"><path d="M21 10V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l2-1.14"/><path d="M16.5 9.4L7.55 4.24"/></svg>
                </span>
                <strong class="bar-title">{{ item.label }}</strong>
                <span class="bar-value">{{ item.value }}</span>
              </div>
              <div class="bar-track"><div class="bar-progress stock" [style.width.%]="item.percent"></div></div>
              <small class="bar-hint">{{ item.hint }} ({{ item.percent }}%)</small>
            </a>
          </div>
          <ng-template #emptyStockChart><app-empty-state icon="STK" [title]="'dashboard.admin.stock_empty' | translate" [description]="'dashboard.admin.stock_empty_desc' | translate" /></ng-template>
        </article>

        <article class="smp-card alerts-card" *ngIf="stockAlerts.length; else emptyAlerts">
          <div class="card-head inline">
            <div>
              <span class="smp-pill warning">{{ 'dashboard.admin.alerts_pill' | translate }}</span>
              <h3>{{ 'dashboard.admin.alerts_title' | translate }}</h3>
              <p>{{ 'dashboard.admin.alerts_desc' | translate }}</p>
            </div>
            <a class="smp-action-secondary" routerLink="/app/stock/dashboard">{{ 'dashboard.admin.view_stock' | translate }}</a>
          </div>
          <div class="alerts-table-wrapper">
            <table class="alerts-table">
              <thead>
                <tr>
                  <th scope="col">{{ 'dashboard.admin.alerts_col_product' | translate }}</th>
                  <th scope="col">{{ 'dashboard.admin.alerts_col_stock' | translate }}</th>
                  <th scope="col">{{ 'dashboard.admin.alerts_col_threshold' | translate }}</th>
                  <th scope="col">{{ 'dashboard.admin.alerts_col_status' | translate }}</th>
                </tr>
              </thead>
              <tbody>
                <tr *ngFor="let alert of stockAlerts; trackBy: trackByIndex" [class]="'alert-row ' + alert.status">
                  <td class="product-cell">{{ alert.productName }}</td>
                  <td><strong>{{ alert.currentStock }}</strong></td>
                  <td>{{ alert.alertThreshold }}</td>
                  <td><span [class]="'alert-badge ' + alert.status">{{ alert.status | smpEnum:'stock_status' }}</span></td>
                </tr>
              </tbody>
            </table>
          </div>
        </article>
        <ng-template #emptyAlerts><app-empty-state icon="STK" [title]="'dashboard.admin.alerts_ok' | translate" [description]="'dashboard.admin.alerts_ok_desc' | translate" /></ng-template>
      </div>

      <!-- Activity Feed -->
      <article class="smp-card activity-card" [@dashboardSection]>
        <div class="card-head inline">
          <div>
            <span class="smp-pill primary">{{ 'dashboard.admin.activity_pill' | translate }}</span>
            <h3>{{ 'dashboard.admin.activity_title' | translate }}</h3>
          </div>
          <small>{{ activities.length }} {{ 'dashboard.admin.activity_events' | translate }}</small>
        </div>
        <div class="smp-activity-list" *ngIf="activities.length; else emptyActivity">
          <div *ngFor="let a of activities; trackBy: trackByIndex">
            <b [class]="activityTone(a.type)">{{ a.type | smpEnum:'activity_type' }}</b>
            <div>
              <strong>{{ a.description || ('dashboard.admin.smp_activity' | translate) }}</strong>
              <span>{{ a.user || ('dashboard.admin.system' | translate) }} - {{ a.timestamp | date:'short' }} - {{ (a.status | smpEnum:'status') || 'OK' }}</span>
            </div>
          </div>
        </div>
        <ng-template #emptyActivity><app-empty-state icon="AUD" [title]="'dashboard.admin.activity_empty' | translate" [description]="'dashboard.admin.activity_empty_desc' | translate" /></ng-template>
      </article>

      <!-- Explainer Modal -->
      <app-dashboard-explainer-modal [isOpen]="showExplainer()" (close)="showExplainer.set(false)" />

    </div>
  `,
  styles: [`
    .dashboard-sections{display:grid;gap:20px}
    .dashboard-row-split{display:grid;grid-template-columns:1fr 1fr;gap:20px}
    .role-strip{display:grid;grid-template-columns:repeat(3,1fr);gap:14px;margin-top:14px;padding:14px;border-radius:14px;background:var(--smp-surface-soft)}
    .role-strip>div{display:flex;gap:var(--smp-space-2);align-items:center}
    .role-icon-box{width:36px;height:36px;display:grid;place-items:center;border-radius:10px;background:var(--smp-surface-raised)}
    .role-strip strong{font-size:.95rem}
    .priority-list{display:grid;gap:8px}
    .priority-list a{display:flex;justify-content:space-between;align-items:center;padding:12px 14px;border-radius:12px;text-decoration:none;color:inherit;transition:background .2s}
    .priority-list a.success{background:var(--smp-success-soft)}
    .priority-list a.warning{background:var(--smp-warning-soft)}
    .priority-list a.danger{background:var(--smp-danger-soft)}
    .priority-list a.primary{background:var(--smp-primary-soft)}
    .priority-list a>div{display:grid;gap:2px}
    .priority-list a b{font-size:var(--smp-text-base)}
    .priority-list a span{font-size:var(--smp-text-sm);color:var(--smp-muted)}
    .priority-list a strong{font-size:1.1rem}
    .premium-bar-list{display:grid;gap:8px}
    .premium-bar-item{display:grid;gap:var(--smp-space-2);padding:14px;border:1px solid var(--smp-border);border-radius:16px;background:var(--smp-surface-soft);text-decoration:none;color:inherit}
    .bar-header{display:flex;gap:10px;align-items:center}
    .bar-icon-badge{min-width:44px;min-height:44px;width:32px;height:32px;display:inline-flex;align-items:center;justify-content:center;border-radius:10px;background:var(--smp-surface-raised)}
    .bar-title{flex:1;font-size:.9rem}
    .bar-value{font-weight:900}
    .bar-track{height:7px;border-radius:999px;background:var(--smp-border);overflow:hidden}
    .bar-progress{height:100%;border-radius:999px;background:var(--smp-primary);transition:width .8s cubic-bezier(.22,1,.36,1)}
    .bar-progress.stock{background:linear-gradient(90deg,var(--smp-success),var(--smp-primary))}
    :host-context(html.rtl) .bar-progress.stock{background:linear-gradient(-90deg,var(--smp-success),var(--smp-primary))}
    .bar-hint{font-size:var(--smp-text-xs);color:var(--smp-muted)}
    .info-btn{background:var(--smp-surface-soft);border:1px solid var(--smp-border);border-radius:10px;padding:6px;cursor:pointer;color:var(--smp-muted);transition:all .15s;min-width:44px;min-height:44px;display:inline-flex;align-items:center;justify-content:center}
    .info-btn:hover{background:var(--smp-primary-soft);color:var(--smp-primary)}
    .top5-bar-list{display:grid;gap:10px}
    .top5-bar-item{display:grid;grid-template-columns:auto 1fr;gap:var(--smp-space-3);align-items:center;padding:var(--smp-space-3);border-radius:14px;background:var(--smp-surface-soft);border:1px solid var(--smp-border)}
    .top5-rank{width:32px;height:32px;display:grid;place-items:center;border-radius:10px;background:var(--smp-primary-soft);color:var(--smp-primary);font-weight:900;font-size:.85rem}
    .top5-info{display:grid;gap:2px}
    .top5-info strong{font-size:var(--smp-text-base)}
    .top5-info span{font-size:var(--smp-text-xs);color:var(--smp-muted);font-weight:700}
    .top5-bar-track{grid-column:1/-1;height:6px;border-radius:999px;background:var(--smp-border);overflow:hidden}
    .top5-bar-fill{height:100%;border-radius:999px;background:linear-gradient(90deg,var(--smp-success),var(--smp-primary));transition:width .8s cubic-bezier(.22,1,.36,1)}
    :host-context(html.rtl) .top5-bar-fill {background:linear-gradient(-90deg,var(--smp-success),var(--smp-primary))}
    .alerts-card{overflow:hidden}
    .alerts-table-wrapper{overflow-x:auto}
    .alerts-table{width:100%;border-collapse:collapse;font-size:.85rem}
    .alerts-table th{text-align:start;padding:10px 14px;font-size:.75rem;font-weight:900;color:var(--smp-muted);text-transform:uppercase;letter-spacing:.04em;border-bottom:2px solid var(--smp-border)}
    .alerts-table td{padding:10px 14px;border-bottom:1px solid var(--smp-border)}
    .alerts-table tr:last-child td{border-bottom:none}
    .alert-row.critical{background:var(--smp-danger-soft)}
    .alert-row.warning{background:var(--smp-warning-soft)}
    .product-cell{font-weight:800}
    .alert-badge{padding:3px 10px;border-radius:999px;font-size:var(--smp-text-xs);font-weight:900;text-transform:uppercase}
    .alert-badge.critical{background:var(--smp-danger);color:white}
    .alert-badge.warning{background:var(--smp-warning);color:white}
    .alert-badge.ok{background:var(--smp-success-soft);color:var(--smp-success)}
    .smp-activity-list{display:grid;gap:10px}
    .smp-activity-list>div{display:grid;grid-template-columns:auto 1fr;gap:10px;align-items:start;padding:10px 12px;border-radius:12px;background:var(--smp-surface-soft)}
    .smp-activity-list b{font-size:.68rem;font-weight:900;padding:3px 8px;border-radius:999px;text-transform:uppercase}
    .smp-activity-list b.success{background:var(--smp-success-soft);color:var(--smp-success)}
    .smp-activity-list b.danger{background:var(--smp-danger-soft);color:var(--smp-danger)}
    .smp-activity-list b.warning{background:var(--smp-warning-soft);color:var(--smp-warning)}
    .smp-activity-list b.primary{background:var(--smp-primary-soft);color:var(--smp-primary)}
    .smp-activity-list strong{font-size:.85rem;display:block}
    .smp-activity-list span{font-size:var(--smp-text-xs);color:var(--smp-muted)}
    .finance-card{margin-bottom:var(--smp-space-5)}
    .finance-head{display:flex;align-items:flex-start;justify-content:space-between;gap:16px}
    .finance-period{flex:none;padding:6px 11px;border-radius:999px;background:var(--smp-primary-soft);color:var(--smp-primary);font-size:var(--smp-text-xs);font-weight:800}
    .finance-period-note{margin:-8px 0 16px;color:var(--smp-muted);font-size:var(--smp-text-sm)}
    .finance-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(180px,1fr));gap:12px}
    .finance-metric{display:grid;align-content:start;gap:7px;min-width:0;padding:14px;border:1px solid var(--smp-border);border-radius:14px;background:var(--smp-surface-soft)}
    .finance-metric-label{color:var(--smp-muted);font-size:var(--smp-text-xs);font-weight:800}
    .finance-metric strong{font-size:clamp(1rem,2vw,1.35rem);overflow-wrap:anywhere}
    .finance-metric small{color:var(--smp-muted);font-size:var(--smp-text-xs)}
    .finance-badge{width:max-content;padding:3px 8px;border-radius:999px;background:var(--smp-warning-soft);color:var(--smp-warning);font-size:var(--smp-text-xs);font-weight:800}
    @media(max-width:900px){.dashboard-row-split{grid-template-columns:1fr}}
    @media(max-width:520px){.finance-head{flex-direction:column}.finance-grid{grid-template-columns:repeat(2,minmax(0,1fr))}.finance-metric{padding:11px}}
    @media(max-width:360px){.finance-grid{grid-template-columns:1fr}}
  `],
})
export class DashboardAdminViewComponent {
  readonly trackByIndex = (i: number) => i;
  private readonly translate = inject(TranslateService);
  readonly currencySvc = inject(CurrencyService);

  @Input() dashboard: DashboardResponse | null = null;
  @Input() activities: DashboardActivity[] = [];
  @Input() stockLocations: StockLocationSummary[] = [];
  @Input() stats: DashboardStatistics = {};
  @Input() priorities: DashboardPriority[] = [];
  @Input() role = 'ADMIN';
  @Input() roleTitle = '';
  @Input() roleHeadline = '';
  @Input() roleDescription = '';
  @Input() stockBars: DashboardStockBarItem[] = [];
  @Input() revenueData: DailyRevenuePoint[] = [];
  @Input() topProducts: TopSellingProduct[] = [];
  @Input() stockAlerts: StockAlertItem[] = [];
  @Input() revenuePeriodLabel = '';

  readonly showExplainer = signal(false);

  readonly todayLabel = new Date().toLocaleDateString();

  money(v?: number): string { return this.currencySvc.format(v); }
  number(v?: number): string { return Number(v ?? 0).toLocaleString(this.currencySvc.locale(), { maximumFractionDigits: 0 }); }
  percent(v?: number): string { return v != null ? `${v}%` : '—'; }

  financialMetrics(): FinancialSummaryMetric[] {
    const metrics: FinancialSummaryMetric[] = [];
    const addMoneyMetric = (key: string, value: number | undefined): void => {
      if (typeof value === 'number' && Number.isFinite(value)) {
        metrics.push({ labelKey: `dashboard.admin.${key}`, value: this.money(value) });
      }
    };

    addMoneyMetric('total_revenue', this.stats.monthlySalesRevenue ?? this.stats.monthlyRevenue);
    addMoneyMetric('total_purchases', this.stats.monthlyPurchases);
    addMoneyMetric('gross_profit_label', this.stats.monthlyGrossProfit);
    addMoneyMetric('net_cash_flow', this.stats.monthlyNetCashFlow);

    const indicative = this.dashboard?.kpiIndicatifs;
    if (typeof indicative?.grossMarginRatePercent === 'number') {
      const hasCoverage = typeof indicative.marginValuatedCount === 'number'
        && typeof indicative.marginTotalCount === 'number';
      metrics.push({
        labelKey: 'dashboard.admin.avg_margin',
        value: this.percent(indicative.grossMarginRatePercent),
        hint: hasCoverage
          ? this.translate.instant('dashboard.admin.margin_coverage', {
            count: indicative.marginValuatedCount,
            total: indicative.marginTotalCount,
          })
          : undefined,
        partial: indicative.marginDataPartial === true,
      });
    }
    if (typeof indicative?.averageTicketTtc === 'number' && Number.isFinite(indicative.averageTicketTtc)) {
      metrics.push({ labelKey: 'dashboard.admin.average_ticket', value: this.money(indicative.averageTicketTtc) });
    }
    if (typeof indicative?.paymentRatePercent === 'number' && Number.isFinite(indicative.paymentRatePercent)) {
      metrics.push({ labelKey: 'dashboard.admin.payment_rate', value: this.percent(indicative.paymentRatePercent) });
    }
    if (typeof indicative?.stockCoverageDays === 'number' && Number.isFinite(indicative.stockCoverageDays)) {
      metrics.push({
        labelKey: 'dashboard.admin.stock_coverage_days',
        value: `${this.number(indicative.stockCoverageDays)} ${this.translate.instant('dashboard.admin.days')}`,
      });
    }
    return metrics;
  }

  activityTone(type?: string): string {
    const u = (type ?? '').toLowerCase();
    if (u.includes('vente') || u.includes('paiement') || u.includes('success')) return 'success';
    if (u.includes('retour') || u.includes('warning')) return 'warning';
    if (u.includes('erreur') || u.includes('echec') || u.includes('danger')) return 'danger';
    return 'primary';
  }

  topProductPercent(product: TopSellingProduct): number {
    const max = this.topProducts.reduce((m, p) => Math.max(m, p.salesCount), 1);
    return Math.round((product.salesCount / max) * 100);
  }

}
