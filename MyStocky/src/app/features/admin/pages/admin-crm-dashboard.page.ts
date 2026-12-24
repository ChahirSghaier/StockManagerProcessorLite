import { CommonModule, DecimalPipe, DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { catchError, finalize, of } from 'rxjs';
import { TranslatePipe } from '@ngx-translate/core';
import { PageHeaderComponent } from '../../../shared/ui/page-header.component';
import { KpiCardComponent } from '../../../shared/ui/kpi-card.component';
import { EmptyStateComponent } from '../../../shared/ui/empty-state.component';
import type { CrmDashboardDTO } from '../services/crm.models';
import { CrmRepository } from '../services/crm.repository';
import { CurrencyService } from '../../../core/services/currency.service';
import { SkeletonListComponent } from '../../../shared/ui/skeleton-list.component';

@Component({
  selector: 'app-admin-crm-dashboard-page',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CommonModule, PageHeaderComponent, KpiCardComponent, EmptyStateComponent, SkeletonListComponent, DecimalPipe, DatePipe, RouterLink, TranslatePipe],
  template: `
    <app-page-header
      [eyebrow]="'admin.crm_dashboard.eyebrow' | translate"
      [title]="'admin.crm_dashboard.title' | translate"
      [description]="'admin.crm_dashboard.description' | translate"
    >
      <a class="smp-action-primary" routerLink="/app/admin/customers">
        {{ 'admin.crm_dashboard.customers_btn' | translate }}
      </a>
    </app-page-header>

    <app-skeleton-list *ngIf="loading()" />

    <ng-container *ngIf="dashboard() as d">
      <section class="kpi-row">
        <app-kpi-card
          [label]="'admin.crm_dashboard.kpis.active_customers' | translate"
          [value]="d.kpis.activeCustomers30d | number"
          [hint]="('admin.crm_dashboard.kpis.on' | translate) + ' ' + (d.kpis.totalCustomers | number) + ' ' + ('admin.crm_dashboard.kpis.clients' | translate)"
          tone="primary"
        />
        <app-kpi-card
          [label]="'admin.crm_dashboard.kpis.revenue_30d' | translate"
          [value]="(d.kpis.revenue30d | number:'1.0-0') + ' ' + csym"
          [hint]="('admin.crm_dashboard.kpis.revenue_90d' | translate) + ' : ' + (d.kpis.revenue90d | number:'1.0-0') + ' ' + csym"
          tone="success"
        />
        <app-kpi-card
          [label]="'admin.crm_dashboard.kpis.avg_basket' | translate"
          [value]="(d.kpis.averageTicket90d | number:'1.2-2') + ' ' + csym"
          [hint]="d.kpis.purchaseFrequency90d + ' achats/mois'"
          tone="primary"
        />
        <app-kpi-card
          [label]="'admin.crm_dashboard.kpis.retention' | translate"
          [value]="d.kpis.retentionRate90d | number:'1.1-1'"
          [hint]="'admin.crm_dashboard.kpis.retention_hint' | translate"
          [tone]="d.kpis.retentionRate90d >= 50 ? 'success' : 'warning'"
        />
        <app-kpi-card
          [label]="'admin.crm_dashboard.kpis.new_customers' | translate"
          [value]="d.kpis.newCustomers90d | number"
          [hint]="d.kpis.inactiveCustomers90d + ' ' + ('admin.crm_dashboard.kpis.inactive_hint' | translate)"
          tone="violet"
        />
      </section>

      <div class="two-col">
        <section class="smp-card abc-section">
          <h3>{{ 'admin.crm_dashboard.abc.title' | translate }}</h3>
          <div class="abc-bars" *ngIf="d.abcSegmentation.summary as s">
            <div class="abc-bar-row">
              <span class="abc-label">A</span>
              <div class="abc-track"><div class="abc-fill fill-a" [style.width.%]="s.classAPercentOfTotal"></div></div>
              <span class="abc-value">{{ s.classACount }} clients</span>
            </div>
            <div class="abc-bar-row">
              <span class="abc-label">B</span>
              <div class="abc-track"><div class="abc-fill fill-b" [style.width.%]="s.classBPercentOfTotal"></div></div>
              <span class="abc-value">{{ s.classBCount }} clients</span>
            </div>
            <div class="abc-bar-row">
              <span class="abc-label">C</span>
              <div class="abc-track"><div class="abc-fill fill-c" [style.width.%]="s.classCPercentOfTotal"></div></div>
              <span class="abc-value">{{ s.classCCount }} clients</span>
            </div>
          </div>
          <div class="abc-top-list" *ngIf="d.abcSegmentation.items.length > 0">
            <h4>{{ 'admin.crm_dashboard.abc.top_clients' | translate }}</h4>
            <div *ngFor="let item of d.abcSegmentation.items.slice(0, 10)" class="abc-row">
              <span class="abc-rank" [class]="'abc-' + item.abcClass.toLowerCase()">{{ item.abcClass }}</span>
              <span class="abc-name">{{ item.customerName }}</span>
              <span class="abc-rev">{{ item.revenueTtc | number:'1.0-0' }} {{ csym }}</span>
              <span class="abc-pct">{{ item.revenuePercent | number:'1.1-1' }}%</span>
            </div>
          </div>
        </section>

        <section class="smp-card rfm-section">
          <h3>{{ 'admin.crm_dashboard.rfm.title' | translate }}</h3>
          <div class="rfm-table" *ngIf="d.rfmScores.length > 0">
            <div class="rfm-header">
              <span>{{ 'admin.crm_dashboard.rfm.header_client' | translate }}</span>
              <span>{{ 'admin.crm_dashboard.rfm.header_r' | translate }}</span>
              <span>{{ 'admin.crm_dashboard.rfm.header_f' | translate }}</span>
              <span>{{ 'admin.crm_dashboard.rfm.header_m' | translate }}</span>
              <span>{{ 'admin.crm_dashboard.rfm.header_score' | translate }}</span>
              <span>{{ 'admin.crm_dashboard.rfm.header_segment' | translate }}</span>
            </div>
            <div *ngFor="let r of d.rfmScores.slice(0, 15)" class="rfm-row">
              <span class="rfm-name">{{ r.customerName }}</span>
              <span class="rfm-score" [class.high]="r.recencyScore >= 3">{{ r.recencyScore }}</span>
              <span class="rfm-score" [class.high]="r.frequencyScore >= 3">{{ r.frequencyScore }}</span>
              <span class="rfm-score" [class.high]="r.monetaryScore >= 3">{{ r.monetaryScore }}</span>
              <span class="rfm-total">{{ r.rfmTotal }}</span>
              <span class="rfm-seg" [class]="'seg-' + r.rfmSegment.toLowerCase()">{{ r.rfmSegment }}</span>
            </div>
          </div>
          <app-empty-state *ngIf="d.rfmScores.length === 0" icon="users" [title]="'admin.crm_dashboard.rfm.empty_title' | translate" [description]="'admin.crm_dashboard.rfm.empty_desc' | translate" />
        </section>
      </div>

      <section class="smp-card rec-section" *ngIf="d.recommendations.length > 0">
        <h3>{{ 'admin.crm_dashboard.rec.title' | translate }} ({{ d.recommendations.length }})</h3>
        <div class="rec-list">
          <div *ngFor="let rec of d.recommendations" class="rec-card" [class]="'prio-' + rec.priority.toLowerCase()">
            <div class="rec-header">
              <span class="rec-action" [class]="'act-' + rec.action">{{ rec.action }}</span>
              <span class="rec-priority" [class]="'prio-' + rec.priority.toLowerCase()">{{ rec.priority }}</span>
              <span class="rec-seg" [class]="'seg-' + rec.segment.toLowerCase()">{{ rec.segment }}</span>
            </div>
            <div class="rec-body">
              <strong>{{ rec.customerName }}</strong>
              <p>{{ rec.reason }}</p>
            </div>
          </div>
        </div>
      </section>
    </ng-container>

    <app-empty-state *ngIf="!loading() && !dashboard()" icon="users" [title]="'admin.crm_dashboard.empty.title' | translate" [description]="'admin.crm_dashboard.empty.desc' | translate" />
  `,
  styles: [`
    .loading-text{padding:var(--smp-space-5);text-align:center;color:var(--smp-muted);font-size:1.1rem}
    .kpi-row{display:grid;grid-template-columns:repeat(auto-fill,minmax(210px,1fr));gap:14px;margin-bottom:24px}
    h3{margin:0 0 14px;font-size:1.1rem}h4{margin:12px 0 8px;font-size:.9rem;color:var(--smp-muted)}
    .two-col{display:grid;grid-template-columns:1fr 1fr;gap:20px;margin-bottom:24px}
    @media(max-width:900px){.two-col{grid-template-columns:1fr}}

    .abc-section{padding:20px}
    .abc-bars{display:grid;gap:10px;margin-bottom:16px}
    .abc-bar-row{display:flex;align-items:center;gap:10px}
    .abc-label{width:20px;font-weight:850;font-size:.95rem}
    .abc-track{flex:1;height:22px;background:var(--smp-surface-soft);border-radius:999px;overflow:hidden}
    .abc-fill{height:100%;border-radius:999px;transition:width .4s}
    .fill-a{background:#4caf50}
    .fill-b{background:#ff9800}
    .fill-c{background:#f44336}
    .abc-value{font-size:.8rem;color:var(--smp-muted);width:80px;text-align:end}
    .abc-top-list{display:grid;gap:4px}
    .abc-row{display:flex;align-items:center;gap:10px;padding:6px 0;border-bottom:1px solid var(--smp-border);font-size:.85rem}
    .abc-row:last-child{border:none}
    .abc-rank{width:22px;height:22px;border-radius:50%;display:flex;align-items:center;justify-content:center;font-size:.7rem;font-weight:850;color:#fff}
    .abc-a{background:#4caf50}.abc-b{background:#ff9800}.abc-c{background:#f44336}
    .abc-name{flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
    .abc-rev{font-weight:850;min-width:80px;text-align:end}
    .abc-pct{color:var(--smp-muted);min-width:50px;text-align:end}

    .rfm-section{padding:20px}
    .rfm-table{display:grid;gap:2px;font-size:.82rem}
    .rfm-header{display:grid;grid-template-columns:1fr 28px 28px 28px 40px 70px;gap:6px;padding:6px 0;font-weight:850;color:var(--smp-muted);border-bottom:2px solid var(--smp-border)}
    .rfm-row{display:grid;grid-template-columns:1fr 28px 28px 28px 40px 70px;gap:6px;padding:5px 0;border-bottom:1px solid var(--smp-border);align-items:center}
    .rfm-row:last-child{border:none}
    .rfm-name{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
    .rfm-score{text-align:center;font-weight:700;color:var(--smp-muted);font-size:.75rem;background:var(--smp-surface-soft);border-radius:6px;padding:2px 0}
    .rfm-score.high{color:var(--smp-success);background:var(--smp-success-soft)}
    .rfm-total{text-align:center;font-weight:850}
    .rfm-seg{text-align:center;font-size:.7rem;font-weight:850;padding:2px 6px;border-radius:999px}
    .seg-vip{background:#fff3e0;color:#e65100}
    .seg-loyal{background:#f3e5f5;color:#7b1fa2}
    .seg-regular{background:#e3f2fd;color:#1565c0}
    .seg-at_risk{background:#fbe9e7;color:#bf360c}
    .seg-lost{background:#ffebee;color:#c62828}
    .seg-unknown{background:#f5f5f5;color:#757575}

    .rec-section{padding:20px}
    .rec-list{display:grid;gap:10px}
    .rec-card{padding:14px 16px;border-radius:14px;border:1px solid var(--smp-border);display:grid;gap:8px}
    .rec-card.prio-high{border-inline-start:5px solid #f44336}
    .rec-card.prio-medium{border-inline-start:5px solid #ff9800}
    .rec-card.prio-low{border-inline-start:5px solid #4caf50}
    .rec-header{display:flex;gap:8px;align-items:center}
    .rec-action{font-size:.7rem;font-weight:850;padding:2px 10px;border-radius:999px;background:var(--smp-surface-soft)}
    .act-CLIENT_PERDU{background:#ffebee;color:#c62828}
    .act-RELANCER_CLIENT{background:#fff3e0;color:#e65100}
    .act-OFFRE_FIDELITE{background:#f3e5f5;color:#7b1fa2}
    .act-CLIENT_VIP{background:#fff8e1;color:#f57f17}
    .act-CLIENT_EN_CROISSANCE{background:#e3f2fd;color:#1565c0}
    .act-CLIENT_FIDELE{background:#e8f5e9;color:#2e7d32}
    .rec-priority{font-size:.65rem;font-weight:850;padding:1px 8px;border-radius:999px}
    .prio-HIGH{background:#ffebee;color:#c62828}
    .prio-MEDIUM{background:#fff3e0;color:#e65100}
    .prio-LOW{background:#e8f5e9;color:#2e7d32}
    .rec-seg{font-size:.65rem;font-weight:850;padding:1px 8px;border-radius:999px}
    .rec-body{display:grid;gap:4px}.rec-body strong{font-size:.9rem}.rec-body p{margin:0;font-size:.82rem;color:var(--smp-muted)}

    :host-context(html[dir="rtl"]) .kpi-row{direction:rtl}
    :host-context(html[dir="rtl"]) .two-col{direction:rtl}
    :host-context(html[dir="rtl"]) .abc-section{direction:rtl}
    :host-context(html[dir="rtl"]) .rfm-section{direction:rtl}
    :host-context(html[dir="rtl"]) .rec-section{direction:rtl}
  `],
})
export class AdminCrmDashboardPage {
  private readonly repo = inject(CrmRepository);
  private readonly destroyRef = inject(DestroyRef);

  readonly csym = inject(CurrencyService).symbol();
  readonly dashboard = signal<CrmDashboardDTO | null>(null);
  readonly loading = signal(true);

  constructor() {
    this.repo.getDashboard()
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => this.loading.set(false)),
        catchError(() => { this.loading.set(false); return of(null); })
      )
      .subscribe({ next: (d) => this.dashboard.set(d) });
  }
}
