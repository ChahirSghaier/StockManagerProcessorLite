import { CommonModule } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, DestroyRef, OnInit, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';
import { catchError, finalize, of } from 'rxjs';
import { RouterLink } from '@angular/router';
import { AuthSessionService } from '../../../core/services/auth-session.service';
import { CurrencyService } from '../../../core/services/currency.service';
import { PageHeaderComponent } from '../../../shared/ui/page-header.component';
import { SkeletonListComponent } from '../../../shared/ui/skeleton-list.component';
import { routeTransition } from '../../../shared/animations/dashboard.animations';
import { ReportRepository } from '../data/report.repository';
import {
  AuditExportCriteria,
  ProductsExportCriteria,
  ReportDomain,
  ReportExportFormat,
  ReportHistoryEntry,
  ReportPreviewCriteria,
  ReportPreviewResponse,
  SalesExportCriteria,
} from '../models/report.model';

type MetricTone = 'neutral' | 'accent' | 'success' | 'warning' | 'danger';

interface ReportMetric {
  label: string;
  value: string;
  hint?: string;
  tone?: MetricTone;
}

interface PreviewTable {
  headers: string[];
  rows: string[][];
}

interface DomainConfig {
  id: ReportDomain;
  titleKey: string;
  descKey: string;
  fileBase: string;
}

const HISTORY_STORAGE_KEY = 'smp_report_history_v1';

@Component({
  selector: 'app-reports-page',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CommonModule, FormsModule, RouterLink, PageHeaderComponent, SkeletonListComponent, TranslatePipe],
  animations: [routeTransition],
  template: `
    <div [@routeTransition] class="reports-workspace">
      <app-page-header class="no-print"
        [eyebrow]="'reports.page.eyebrow' | translate"
        [title]="'reports.page.title' | translate"
        [description]="'reports.page.desc' | translate"
      >
        <span class="scope-chip" [class.personal]="!isAdmin()">
          {{ (isAdmin() ? 'welcome_bar.scope_global' : 'welcome_bar.scope_personal') | translate }}
        </span>
        <a class="smp-action-secondary" routerLink="/app/activity">{{ 'welcome_bar.sc_activity' | translate }}</a>
        <a class="smp-action-secondary" *ngIf="isAdmin()" routerLink="/app/audit">{{ 'welcome_bar.sc_audit' | translate }}</a>
      </app-page-header>

      <!-- Domain Tabs -->
      <nav class="domain-tabs no-print" role="tablist" [attr.aria-label]="'reports.page.report_type' | translate">
        <button *ngFor="let d of visibleDomains()"
          type="button"
          role="tab"
          class="domain-tab"
          [class.active]="selectedDomain() === d.id"
          [attr.aria-selected]="selectedDomain() === d.id"
          (click)="selectDomain(d.id)">
          <strong>{{ d.titleKey | translate }}</strong>
          <small>{{ d.descKey | translate }}</small>
        </button>
      </nav>

      <!-- Filters & Actions -->
      <section class="smp-card controls-card no-print">
        <div class="filters-row" [ngSwitch]="selectedDomain()">
          <ng-container *ngSwitchCase="'sales'">
            <label class="field">
              <span>{{ 'reports.page.from' | translate }}</span>
              <input type="date" [(ngModel)]="salesFilter.dateDebut" />
            </label>
            <label class="field">
              <span>{{ 'reports.page.to' | translate }}</span>
              <input type="date" [(ngModel)]="salesFilter.dateFin" />
            </label>
            <label class="field">
              <span>{{ 'reports.page.status' | translate }}</span>
              <select [(ngModel)]="salesFilter.statut">
                <option value="">{{ 'reports.page.all_statuses' | translate }}</option>
                <option value="PAYEE">{{ 'reports.page.paid' | translate }}</option>
                <option value="PARTIELLEMENT_PAYEE">{{ 'reports.page.partially_paid' | translate }}</option>
                <option value="EN_ATTENTE">{{ 'reports.page.unpaid' | translate }}</option>
              </select>
            </label>
          </ng-container>

          <ng-container *ngSwitchCase="'finance'">
            <label class="field">
              <span>{{ 'reports.page.from' | translate }}</span>
              <input type="date" [(ngModel)]="salesFilter.dateDebut" />
            </label>
            <label class="field">
              <span>{{ 'reports.page.to' | translate }}</span>
              <input type="date" [(ngModel)]="salesFilter.dateFin" />
            </label>
          </ng-container>

          <ng-container *ngSwitchCase="'purchases'">
            <label class="field">
              <span>{{ 'reports.page.from' | translate }}</span>
              <input type="date" [(ngModel)]="salesFilter.dateDebut" />
            </label>
            <label class="field">
              <span>{{ 'reports.page.to' | translate }}</span>
              <input type="date" [(ngModel)]="salesFilter.dateFin" />
            </label>
          </ng-container>

          <ng-container *ngSwitchCase="'products'">
            <label class="toggle-field">
              <input type="checkbox" [(ngModel)]="productFilter.actif" />
              <span>{{ 'reports.products.active_only' | translate }}</span>
            </label>
            <label class="field">
              <span>{{ 'reports.products.min_stock' | translate }}</span>
              <input type="number" min="0" [(ngModel)]="productFilter.stockMin" />
            </label>
          </ng-container>

          <ng-container *ngSwitchCase="'audit'">
            <label class="field">
              <span>{{ 'reports.page.from' | translate }}</span>
              <input type="date" [(ngModel)]="auditFilter.dateDebut" />
            </label>
            <label class="field">
              <span>{{ 'reports.page.to' | translate }}</span>
              <input type="date" [(ngModel)]="auditFilter.dateFin" />
            </label>
            <label class="field">
              <span>{{ 'reports.audit.action' | translate }}</span>
              <input type="text" [(ngModel)]="auditFilter.action" />
            </label>
          </ng-container>

          <ng-container *ngSwitchDefault>
            <p class="filter-scope-note">{{ 'reports.page.live_scope_note' | translate }}</p>
          </ng-container>

          <div class="filter-actions">
            <button class="smp-action-primary" type="button" (click)="generateReport()" [disabled]="loading()">
              {{ 'reports.page.generate' | translate }}
            </button>
          </div>
        </div>
      </section>

      <div *ngIf="error()" class="error-banner no-print" role="alert">
        <span>{{ error() }}</span>
        <button class="smp-action-secondary smp-action-sm" type="button" (click)="generateReport()">{{ 'common.retry' | translate }}</button>
      </div>

      <app-skeleton-list *ngIf="loading()" [rows]="4" />

      <!-- Live Document Preview -->
      <section class="smp-card preview-card" *ngIf="generated() && !loading()">
        <header class="preview-header no-print">
          <div>
            <div class="preview-status"><span class="status-dot"></span>{{ 'reports.page.generated' | translate }}</div>
            <h2>{{ currentDomain().titleKey | translate }}</h2>
            <p class="preview-meta">{{ 'reports.page.generated_on' | translate }} {{ generatedAt() | date:'medium' }} · {{ filterSummary() }}</p>
          </div>
          <div class="export-bar">
            <button class="smp-action-primary smp-action-sm" type="button" [disabled]="saving()" (click)="exportFormat('PDF')">
              {{ 'reports.page.download_pdf' | translate }}
            </button>
            <button class="smp-action-secondary smp-action-sm" type="button" [disabled]="saving()" (click)="exportFormat('CSV')">
              {{ 'reports.page.download_csv' | translate }}
            </button>
            <button class="smp-action-secondary smp-action-sm" type="button" (click)="printReport()">
              {{ 'reports.page.print_btn' | translate }}
            </button>
            <button class="smp-action-secondary smp-action-sm xlsx-preview-btn" type="button" [disabled]="saving()" (click)="exportFormat('XLSX')" [title]="'reports.page.xlsx_unavailable' | translate">
              XLSX
            </button>
          </div>
        </header>

        <p class="xlsx-notice no-print" *ngIf="xlsxNotice()">{{ xlsxNotice() }}</p>

        <div class="document-sheet">
          <div class="document-heading">
            <div>
              <span class="document-kicker">SMP LITE · {{ 'reports.page.preview' | translate }} · {{ (isAdmin() ? 'welcome_bar.scope_global' : 'welcome_bar.scope_personal') | translate }}</span>
              <h3>{{ currentDomain().titleKey | translate }}</h3>
              <p class="document-sub">{{ filterSummary() }}</p>
            </div>
            <div class="document-stamp">
              <span>{{ generatedAt() | date:'mediumDate' }}</span>
              <small>{{ 'reports.page.currency_note' | translate }}</small>
            </div>
          </div>

          <div class="preview-kpi-grid">
            <article class="preview-kpi" *ngFor="let metric of metrics()" [ngClass]="metric.tone || 'neutral'">
              <span class="kpi-label">{{ metric.label }}</span>
              <strong class="kpi-value">{{ metric.value }}</strong>
              <small class="kpi-hint" *ngIf="metric.hint">{{ metric.hint }}</small>
            </article>
          </div>

          <div class="data-table-wrap" *ngIf="previewTable().rows.length; else emptyRows">
            <table class="data-table">
              <thead>
                <tr>
                  <th *ngFor="let h of previewTable().headers">{{ h }}</th>
                </tr>
              </thead>
              <tbody>
                <tr *ngFor="let row of previewTable().rows">
                  <td *ngFor="let cell of row">{{ cell }}</td>
                </tr>
              </tbody>
            </table>
          </div>
          <ng-template #emptyRows>
            <p class="empty-rows-note">{{ 'reports.page.no_rows' | translate }}</p>
          </ng-template>

          <footer class="document-footer">
            <span>{{ previewTable().rows.length }} {{ 'reports.page.rows_count' | translate }}</span>
            <span>{{ 'reports.page.confidential' | translate }}</span>
          </footer>
        </div>
      </section>

      <!-- Generation History -->
      <section class="smp-card history-card no-print">
        <div class="history-head">
          <div>
            <h3>{{ 'reports.page.history_title' | translate }}</h3>
            <p>{{ 'reports.page.history_desc' | translate }}</p>
          </div>
          <button class="smp-action-secondary smp-action-sm" type="button" *ngIf="history().length" (click)="clearHistory()">
            {{ 'reports.page.history_clear' | translate }}
          </button>
        </div>

        <div class="data-table-wrap" *ngIf="history().length; else emptyHistory">
          <table class="data-table history-table">
            <thead>
              <tr>
                <th>{{ 'reports.page.history_col_date' | translate }}</th>
                <th>{{ 'reports.page.history_col_report' | translate }}</th>
                <th>{{ 'reports.page.history_col_period' | translate }}</th>
                <th>{{ 'reports.page.history_col_format' | translate }}</th>
                <th>{{ 'reports.page.history_col_summary' | translate }}</th>
                <th>{{ 'reports.page.history_col_actions' | translate }}</th>
              </tr>
            </thead>
            <tbody>
              <tr *ngFor="let entry of history()">
                <td class="nowrap">{{ entry.createdAt | date:'short' }}</td>
                <td><strong>{{ entry.label }}</strong></td>
                <td>{{ entry.periodSummary }}</td>
                <td><span class="format-badge">{{ entry.format }}</span></td>
                <td>{{ entry.metricSummary }}</td>
                <td class="nowrap">
                  <button class="smp-action-secondary smp-action-sm" type="button" (click)="reloadFromHistory(entry)">
                    {{ 'reports.page.history_reload' | translate }}
                  </button>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
        <ng-template #emptyHistory>
          <p class="empty-rows-note">{{ 'reports.page.history_empty' | translate }}</p>
        </ng-template>
      </section>
    </div>
  `,
  styles: [`
    .reports-workspace { display: grid; gap: 18px; }
    .scope-chip { display: inline-flex; align-items: center; padding: 5px 10px; border-radius: 6px; background: var(--smp-primary-soft); color: var(--smp-primary); font-size: .74rem; font-weight: 700; text-transform: uppercase; letter-spacing: .03em; }
    .scope-chip.personal { background: var(--smp-violet-soft); color: var(--smp-violet); }
    .domain-tabs { display: grid; grid-template-columns: repeat(auto-fit, minmax(150px, 1fr)); gap: 10px; }
    .domain-tab { display: grid; gap: 3px; text-align: start; padding: 12px 14px; border: 1px solid var(--smp-border); border-radius: 10px; background: var(--smp-surface); color: var(--smp-text); cursor: pointer; transition: border-color .15s, background .15s; }
    .domain-tab:hover { border-color: var(--smp-primary); background: var(--smp-surface-soft); }
    .domain-tab.active { border-color: var(--smp-primary); background: var(--smp-primary-soft); }
    .domain-tab strong { font-size: .9rem; font-weight: 700; }
    .domain-tab small { font-size: var(--smp-text-xs); color: var(--smp-muted); line-height: 1.3; }
    .controls-card { padding: 16px; }
    .filters-row { display: flex; flex-wrap: wrap; align-items: end; gap: 12px; }
    .field { display: grid; gap: 5px; min-width: 170px; flex: 1 1 170px; }
    .field span, .toggle-field span { color: var(--smp-muted); font-size: var(--smp-text-xs); font-weight: 600; }
    .field input, .field select { min-height: 40px; border: 1px solid var(--smp-border); border-radius: 8px; background: var(--smp-surface-soft); color: var(--smp-text); padding: 6px 10px; }
    .toggle-field { display: flex; align-items: center; gap: 8px; min-height: 40px; }
    .filter-scope-note { margin: 0; color: var(--smp-muted); font-size: var(--smp-text-sm); flex: 1; }
    .filter-actions { margin-inline-start: auto; }
    .preview-card, .history-card { padding: 18px; display: grid; gap: 16px; }
    .preview-header, .history-head { display: flex; align-items: flex-start; justify-content: space-between; gap: 14px; flex-wrap: wrap; }
    .preview-header h2, .history-head h3 { margin: 4px 0 0; font-size: 1.15rem; font-weight: 700; }
    .preview-meta, .history-head p { margin: 4px 0 0; color: var(--smp-muted); font-size: var(--smp-text-sm); }
    .preview-status { color: var(--smp-success); font-size: var(--smp-text-xs); font-weight: 700; }
    .status-dot { display: inline-block; width: 7px; height: 7px; margin-inline-end: 6px; border-radius: 50%; background: currentColor; }
    .export-bar { display: flex; flex-wrap: wrap; gap: 8px; }
    .xlsx-preview-btn { opacity: .8; border-style: dashed; }
    .xlsx-notice { margin: 0; padding: 10px 12px; border-radius: 8px; background: var(--smp-warning-soft); color: var(--smp-warning); font-size: var(--smp-text-sm); font-weight: 600; }
    .document-sheet { padding: 22px; border: 1px solid var(--smp-border); border-radius: 8px; background: var(--smp-surface-soft); display: grid; gap: 18px; }
    .document-heading { display: flex; justify-content: space-between; gap: 16px; flex-wrap: wrap; padding-bottom: 14px; border-bottom: 2px solid var(--smp-primary); }
    .document-kicker { color: var(--smp-primary); font-size: .7rem; font-weight: 700; letter-spacing: .06em; }
    .document-heading h3 { margin: 4px 0 0; font-size: 1.3rem; font-weight: 700; }
    .document-sub { margin: 4px 0 0; color: var(--smp-muted); font-size: var(--smp-text-sm); }
    .document-stamp { text-align: end; display: grid; gap: 2px; color: var(--smp-muted); font-size: var(--smp-text-xs); }
    .preview-kpi-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(160px, 1fr)); gap: 10px; }
    .preview-kpi { padding: 12px; border-radius: 8px; border: 1px solid var(--smp-border); background: var(--smp-surface); display: grid; gap: 4px; }
    .preview-kpi.accent { border-inline-start: 3px solid var(--smp-primary); }
    .preview-kpi.success { border-inline-start: 3px solid var(--smp-success); }
    .preview-kpi.warning { border-inline-start: 3px solid var(--smp-warning); }
    .preview-kpi.danger { border-inline-start: 3px solid var(--smp-danger); }
    .kpi-label { font-size: var(--smp-text-xs); color: var(--smp-muted); font-weight: 600; text-transform: uppercase; }
    .kpi-value { font-size: 1.15rem; font-weight: 700; font-variant-numeric: tabular-nums; }
    .kpi-hint { font-size: var(--smp-text-xs); color: var(--smp-muted); }
    .data-table-wrap { overflow-x: auto; border: 1px solid var(--smp-border); border-radius: 8px; background: var(--smp-surface); }
    .data-table { width: 100%; border-collapse: collapse; font-size: var(--smp-text-sm); }
    .data-table th { text-align: start; padding: 10px 12px; font-size: var(--smp-text-xs); font-weight: 700; color: var(--smp-muted); text-transform: uppercase; border-bottom: 1px solid var(--smp-border); background: var(--smp-surface-soft); white-space: nowrap; }
    .data-table td { padding: 9px 12px; border-bottom: 1px solid var(--smp-border-soft, var(--smp-border)); font-variant-numeric: tabular-nums; }
    .data-table tbody tr:last-child td { border-bottom: none; }
    .nowrap { white-space: nowrap; }
    .format-badge { display: inline-flex; padding: 2px 7px; border-radius: 999px; background: var(--smp-primary-soft); color: var(--smp-primary); font-size: var(--smp-text-xs); font-weight: 700; }
    .empty-rows-note { margin: 0; color: var(--smp-muted); font-size: var(--smp-text-sm); text-align: center; padding: 16px; }
    .document-footer { display: flex; justify-content: space-between; gap: 12px; color: var(--smp-muted); font-size: var(--smp-text-xs); border-top: 1px solid var(--smp-border); padding-top: 10px; }
    .error-banner { display: flex; align-items: center; justify-content: space-between; gap: 12px; padding: 12px 14px; border-radius: 8px; background: var(--smp-danger-soft); color: var(--smp-danger); font-weight: 600; }
    @media print {
      .no-print { display: none !important; }
      .preview-card { border: 0; padding: 0; box-shadow: none; }
      .document-sheet { border: 0; background: #fff; color: #111; padding: 0; }
    }
    @media (max-width: 720px) {
      .document-stamp { text-align: start; }
      .filter-actions { margin-inline-start: 0; width: 100%; }
      .filter-actions button { width: 100%; }
    }
  `],
})
export class ReportsPage implements OnInit {
  private readonly repository = inject(ReportRepository);
  private readonly authSession = inject(AuthSessionService);
  private readonly currencySvc = inject(CurrencyService);
  private readonly translate = inject(TranslateService);
  private readonly destroyRef = inject(DestroyRef);

  readonly isAdmin = computed(() => (this.authSession.role() ?? 'ADMIN') === 'ADMIN');

  readonly domains: DomainConfig[] = [
    { id: 'sales', titleKey: 'reports.sales.title', descKey: 'reports.sales.desc', fileBase: 'rapport-ventes' },
    { id: 'finance', titleKey: 'reports.finance.title', descKey: 'reports.finance.desc', fileBase: 'rapport-finance' },
    { id: 'purchases', titleKey: 'reports.purchases.title', descKey: 'reports.purchases.desc', fileBase: 'rapport-achats' },
    { id: 'products', titleKey: 'reports.products.title', descKey: 'reports.products.desc', fileBase: 'rapport-stock' },
    { id: 'inventory', titleKey: 'reports.inventory.title', descKey: 'reports.inventory.desc', fileBase: 'rapport-inventaires' },
    { id: 'sessions', titleKey: 'reports.sessions.title', descKey: 'reports.sessions.desc', fileBase: 'rapport-sessions' },
    { id: 'audit', titleKey: 'reports.audit.title', descKey: 'reports.audit.desc', fileBase: 'rapport-audit' },
  ];

  private readonly agentAllowedDomains = new Set<ReportDomain>(['sales', 'finance', 'sessions']);
  readonly visibleDomains = computed(() =>
    this.isAdmin() ? this.domains : this.domains.filter((d) => this.agentAllowedDomains.has(d.id)),
  );

  readonly selectedDomain = signal<ReportDomain>('sales');
  readonly preview = signal<ReportPreviewResponse | null>(null);
  readonly generated = signal(false);
  readonly generatedAt = signal(new Date());
  readonly loading = signal(false);
  readonly saving = signal(false);
  readonly error = signal<string | null>(null);
  readonly xlsxNotice = signal<string | null>(null);
  readonly history = signal<ReportHistoryEntry[]>(this.readHistory());

  readonly salesFilter: SalesExportCriteria = { dateDebut: '', dateFin: '', statut: '' };
  readonly productFilter: ProductsExportCriteria = { actif: true, stockMin: undefined };
  readonly auditFilter: AuditExportCriteria = { dateDebut: '', dateFin: '', action: '' };

  readonly currentDomain = computed(() => {
    const allowed = this.visibleDomains();
    return allowed.find((d) => d.id === this.selectedDomain()) ?? allowed[0];
  });

  readonly metrics = computed<ReportMetric[]>(() => {
    const p = this.preview();
    if (!p) return [];
    const domain = this.selectedDomain();

    if (domain === 'sales') {
      const s = p.sales;
      return [
        { label: this.t('reports.sales.total_invoices'), value: this.fmtNum(s?.totalInvoices) },
        { label: this.t('reports.sales.total_revenue'), value: this.currency(s?.totalRevenue), tone: 'accent' },
        { label: this.t('reports.finance.collected'), value: this.currency(s?.totalCollected), tone: 'success' },
        { label: this.t('reports.finance.remaining'), value: this.currency(s?.remainingToCollect), tone: 'warning' },
        { label: this.t('reports.finance.returns'), value: this.currency(s?.returnsAmount), tone: 'danger' },
        { label: this.t('reports.sales.average_ticket'), value: this.currency(s?.averageTicket) },
      ];
    }
    if (domain === 'finance') {
      const f = p.finance;
      return [
        { label: this.t('reports.finance.invoiced'), value: this.currency(f?.totalInvoiced), tone: 'accent' },
        { label: this.t('reports.finance.collected'), value: this.currency(f?.totalCollected), tone: 'success' },
        { label: this.t('reports.finance.remaining'), value: this.currency(f?.remainingToCollect), tone: 'warning' },
        { label: this.t('reports.finance.returns'), value: this.currency(f?.returnsAmount), tone: 'danger' },
        { label: this.t('reports.finance.payment_count'), value: this.fmtNum(f?.paymentCount) },
        { label: this.t('reports.finance.payment_rate'), value: `${this.fmtNum(f?.paymentRatePercent, 1)}%` },
      ];
    }
    if (domain === 'purchases') {
      const pu = p.purchases;
      return [
        { label: this.t('reports.purchases.orders'), value: this.fmtNum(pu?.totalOrders) },
        { label: this.t('reports.purchases.total'), value: this.currency(pu?.totalPurchases), tone: 'accent' },
        { label: this.t('reports.purchases.suppliers'), value: this.fmtNum(pu?.suppliersCount) },
      ];
    }
    if (domain === 'inventory') {
      const inv = p.inventory;
      return [
        { label: this.t('reports.inventory.sessions'), value: this.fmtNum(inv?.totalSessions) },
        { label: this.t('reports.inventory.in_progress'), value: this.fmtNum(inv?.inProgress), tone: 'warning' },
        { label: this.t('reports.inventory.variances'), value: this.fmtNum(inv?.varianceCount), tone: 'danger' },
      ];
    }
    if (domain === 'sessions') {
      const ses = p.sessions;
      return [
        { label: this.t('reports.sessions.total'), value: this.fmtNum(ses?.total) },
        { label: this.t('reports.sessions.open'), value: this.fmtNum(ses?.open), tone: 'success' },
        { label: this.t('reports.sessions.closed'), value: this.fmtNum(ses?.closed) },
        { label: this.t('reports.sessions.collected'), value: this.currency(ses?.totalRevenue), tone: 'accent' },
      ];
    }
    if (domain === 'audit') {
      const a = p.audit;
      return [
        { label: this.t('reports.audit.total_events'), value: this.fmtNum(a?.totalEvents), tone: 'accent' },
        { label: this.t('reports.audit.period'), value: a?.periodStart && a?.periodEnd ? `${a.periodStart.slice(0, 10)} → ${a.periodEnd.slice(0, 10)}` : '—' },
      ];
    }
    const pr = p.products;
    return [
      { label: this.t('reports.products.total_products'), value: this.fmtNum(pr?.totalProducts) },
      { label: this.t('reports.products.stock_value'), value: this.currency(pr?.totalStockValue), tone: 'accent' },
      { label: this.t('reports.products.margin_rate'), value: `${this.fmtNum(pr?.grossMarginRate, 1)}%`, tone: 'success' },
      { label: this.t('reports.products.low_stock'), value: this.fmtNum(pr?.lowStockCount), tone: 'warning' },
      { label: this.t('reports.products.out_of_stock'), value: this.fmtNum(pr?.outOfStockCount), tone: 'danger' },
    ];
  });

  readonly previewTable = computed<PreviewTable>(() => {
    const p = this.preview();
    if (!p) return { headers: [], rows: [] };
    switch (this.selectedDomain()) {
      case 'sales':
        return {
          headers: ['Référence', 'Date', 'Client', 'Statut', 'TTC', 'Encaissé', 'Reste'],
          rows: (p.sales?.rows ?? []).map((r) => [
            r.reference || '—',
            r.date || '—',
            r.partner || '—',
            r.status || '—',
            this.currency(r.totalTtc),
            this.currency(r.paid),
            this.currency(r.remaining),
          ]),
        };
      case 'finance':
        return {
          headers: ['Paiement', 'Facture', 'Date', 'Mode', 'Montant', 'Reste'],
          rows: (p.finance?.rows ?? []).map((r) => [
            r.reference || '—',
            r.invoice || '—',
            r.date || '—',
            r.method || '—',
            this.currency(r.amount),
            this.currency(r.remaining),
          ]),
        };
      case 'purchases':
        return {
          headers: ['Référence', 'Date', 'Fournisseur', 'Statut', 'Total TTC'],
          rows: (p.purchases?.rows ?? []).map((r) => [
            r.reference || '—',
            r.date || '—',
            r.supplier || '—',
            r.status || '—',
            this.currency(r.totalTtc),
          ]),
        };
      case 'products':
        return {
          headers: ['SKU', 'Produit', 'Catégorie', 'Stock', 'Unité', 'Statut', 'Valeur'],
          rows: (p.products?.rows ?? []).map((r) => [
            r.sku || '—',
            r.name || '—',
            r.category || '—',
            this.fmtNum(r.stock),
            r.unit || '—',
            r.status || '—',
            this.currency(r.valuation),
          ]),
        };
      case 'inventory':
        return {
          headers: ['Code', 'Emplacement', 'Statut', 'Comptés', 'Écarts', 'Date'],
          rows: (p.inventory?.rows ?? []).map((r) => [
            r.code || '—',
            r.location || '—',
            r.status || '—',
            r.counted || '—',
            this.fmtNum(r.variances),
            r.date || '—',
          ]),
        };
      case 'sessions':
        return {
          headers: ['Session', 'Agent', 'Date', 'Statut', 'Factures', 'Encaissé'],
          rows: (p.sessions?.rows ?? []).map((r) => [
            r.id || '—',
            r.agent || '—',
            r.date || '—',
            r.status || '—',
            this.fmtNum(r.invoices),
            r.legacy ? 'N/D (legacy)' : this.currency(r.collected ?? 0),
          ]),
        };
      case 'audit':
        return {
          headers: ['Date', 'Action', 'Entité', 'Utilisateur', 'Détails'],
          rows: (p.audit?.rows ?? []).map((r) => [
            r.date || '—',
            r.action || '—',
            r.entity || '—',
            r.user || '—',
            r.details || '—',
          ]),
        };
    }
  });

  ngOnInit(): void {
    this.generateReport();
  }

  selectDomain(domain: ReportDomain): void {
    if (!this.visibleDomains().some((d) => d.id === domain)) return;
    if (this.selectedDomain() === domain) return;
    this.selectedDomain.set(domain);
    this.error.set(null);
    this.xlsxNotice.set(null);
    this.generateReport();
  }

  generateReport(): void {
    this.loading.set(true);
    this.error.set(null);
    this.xlsxNotice.set(null);
    this.repository.getPreview(this.buildPreviewCriteria()).pipe(
      catchError((err) => {
        this.error.set(err?.error?.message || err?.message || this.t('reports.error_preview'));
        return of(null);
      }),
      finalize(() => this.loading.set(false)),
      takeUntilDestroyed(this.destroyRef),
    ).subscribe((data) => {
      if (!data) return;
      this.preview.set(data);
      this.generatedAt.set(new Date());
      this.generated.set(true);
    });
  }

  exportFormat(format: ReportExportFormat): void {
    if (!this.generated() || this.saving()) return;
    this.saving.set(true);
    this.error.set(null);
    this.xlsxNotice.set(null);
    const domain = this.selectedDomain();
    const criteria = this.buildExportCriteria(domain);
    const ext = format.toLowerCase();
    const filename = `${this.currentDomain().fileBase}.${ext}`;

    this.repository.downloadReport(domain, criteria, format).pipe(
      finalize(() => this.saving.set(false)),
      takeUntilDestroyed(this.destroyRef),
    ).subscribe({
      next: (blob) => {
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = filename;
        a.click();
        URL.revokeObjectURL(url);
        this.recordHistory(domain, format, criteria);
      },
      error: (err: HttpErrorResponse) => {
        void this.handleExportError(err, format);
      },
    });
  }

  printReport(): void {
    if (!this.generated()) return;
    window.print();
  }

  filterSummary(): string {
    const domain = this.selectedDomain();
    if (domain === 'sales' || domain === 'finance' || domain === 'purchases') {
      return `${this.salesFilter.dateDebut || this.t('reports.page.all')} → ${this.salesFilter.dateFin || this.t('reports.page.all')}`;
    }
    if (domain === 'audit') {
      return `${this.auditFilter.dateDebut || this.t('reports.page.all')} → ${this.auditFilter.dateFin || this.t('reports.page.all')}`;
    }
    if (domain === 'products') {
      return this.productFilter.actif ? this.t('reports.products.active_only') : this.t('reports.products.all_products');
    }
    return this.t('reports.page.live_scope_short');
  }

  reloadFromHistory(entry: ReportHistoryEntry): void {
    if (!this.visibleDomains().some((d) => d.id === entry.domain)) return;
    this.selectedDomain.set(entry.domain);
    if (entry.domain === 'sales' || entry.domain === 'finance' || entry.domain === 'purchases') {
      this.salesFilter.dateDebut = String(entry.criteria['dateDebut'] ?? '');
      this.salesFilter.dateFin = String(entry.criteria['dateFin'] ?? '');
      this.salesFilter.statut = String(entry.criteria['statut'] ?? '');
    } else if (entry.domain === 'products') {
      this.productFilter.actif = entry.criteria['actif'] !== false;
      this.productFilter.stockMin = entry.criteria['stockMin'] != null ? Number(entry.criteria['stockMin']) : undefined;
    } else if (entry.domain === 'audit') {
      this.auditFilter.dateDebut = String(entry.criteria['dateDebut'] ?? '');
      this.auditFilter.dateFin = String(entry.criteria['dateFin'] ?? '');
      this.auditFilter.action = String(entry.criteria['action'] ?? '');
    }
    this.generateReport();
  }

  clearHistory(): void {
    this.history.set([]);
    try { localStorage.removeItem(HISTORY_STORAGE_KEY); } catch { /* ignore */ }
  }

  private async handleExportError(err: HttpErrorResponse, format: ReportExportFormat): Promise<void> {
    let msg = this.t('reports.error_download');
    if (err.error instanceof Blob) {
      try {
        const text = await err.error.text();
        const parsed = JSON.parse(text);
        if (parsed?.message) msg = parsed.message;
      } catch { /* ignore */ }
    } else if (err.error?.message) {
      msg = err.error.message;
    }
    if (err.status === 501 || format === 'XLSX') {
      this.xlsxNotice.set(msg || this.t('reports.page.xlsx_unavailable'));
    } else {
      this.error.set(msg);
    }
  }

  private buildPreviewCriteria(): ReportPreviewCriteria {
    const domain = this.selectedDomain();
    if (domain === 'sales' || domain === 'finance' || domain === 'purchases') {
      return {
        salesDateFrom: this.salesFilter.dateDebut || undefined,
        salesDateTo: this.salesFilter.dateFin || undefined,
        salesStatus: domain === 'sales' ? (this.salesFilter.statut || undefined) : undefined,
      };
    }
    if (domain === 'audit') {
      return {
        auditDateFrom: this.auditFilter.dateDebut || undefined,
        auditDateTo: this.auditFilter.dateFin || undefined,
        auditAction: this.auditFilter.action?.trim() || undefined,
      };
    }
    return {
      productsActiveOnly: this.productFilter.actif,
      productsStockMin: this.productFilter.stockMin,
    };
  }

  private buildExportCriteria(domain: ReportDomain): Record<string, unknown> {
    if (domain === 'sales' || domain === 'finance' || domain === 'purchases') {
      return { ...this.salesFilter };
    }
    if (domain === 'products') {
      return { ...this.productFilter };
    }
    if (domain === 'audit') {
      return { ...this.auditFilter };
    }
    return {};
  }

  private recordHistory(domain: ReportDomain, format: ReportExportFormat, criteria: Record<string, unknown>): void {
    const firstMetric = this.metrics()[0];
    const entry: ReportHistoryEntry = {
      id: `${Date.now()}`,
      domain,
      label: this.t(this.currentDomain().titleKey),
      format,
      periodSummary: this.filterSummary(),
      metricSummary: firstMetric ? `${firstMetric.label}: ${firstMetric.value}` : '—',
      createdAt: new Date().toISOString(),
      criteria,
    };
    const next = [entry, ...this.history()].slice(0, 20);
    this.history.set(next);
    try { localStorage.setItem(HISTORY_STORAGE_KEY, JSON.stringify(next)); } catch { /* ignore */ }
  }

  private readHistory(): ReportHistoryEntry[] {
    try {
      const raw = localStorage.getItem(HISTORY_STORAGE_KEY);
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }

  private currency(value?: number): string {
    return this.currencySvc.format(value);
  }

  private fmtNum(value?: number, digits = 0): string {
    return Number(value ?? 0).toLocaleString(this.currencySvc.locale(), {
      minimumFractionDigits: digits,
      maximumFractionDigits: digits,
    });
  }

  private t(key: string): string {
    return String(this.translate.instant(key));
  }
}
