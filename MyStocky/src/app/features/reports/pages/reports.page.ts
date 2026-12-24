import { CommonModule } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, OnInit, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';
import { Observable, catchError, finalize, of } from 'rxjs';
import { CurrencyService } from '../../../core/services/currency.service';
import { PageHeaderComponent } from '../../../shared/ui/page-header.component';
import { routeTransition } from '../../../shared/animations/dashboard.animations';
import { ReportRepository } from '../data/report.repository';
import {
  AuditExportCriteria,
  ProductsExportCriteria,
  ReportPreviewCriteria,
  ReportPreviewResponse,
  SalesExportCriteria,
} from '../models/report.model';
import { SkeletonListComponent } from '../../../shared/ui/skeleton-list.component';

type ReportType = 'sales' | 'products' | 'audit';
type MetricTone = 'neutral' | 'accent' | 'success' | 'warning';

interface ReportMetric {
  label: string;
  value: string;
  hint?: string;
  tone?: MetricTone;
}

interface ReportRow {
  label: string;
  value: string;
}

@Component({
  selector: 'app-reports-page',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CommonModule, FormsModule, PageHeaderComponent, SkeletonListComponent, TranslatePipe],
  animations: [routeTransition],
  template: `
    <div [@routeTransition]>
      <app-page-header
        [eyebrow]="'reports.page.eyebrow' | translate"
        [title]="'reports.page.title' | translate"
        [description]="'reports.page.desc' | translate"
      />

      <section class="report-shell">
        <div class="report-controls">
          <div class="report-selector">
            <span class="section-label">{{ 'reports.page.report_type' | translate }}</span>
            <div class="report-type-list" role="radiogroup" [attr.aria-label]="'reports.page.report_type' | translate">
              <button class="report-type" type="button" [class.selected]="selectedType === 'products'" (click)="selectType('products')" role="radio" [attr.aria-checked]="selectedType === 'products'">
                <span class="report-icon">▦</span><span><strong>{{ 'reports.products.title' | translate }}</strong><small>{{ 'reports.products.desc' | translate }}</small></span>
              </button>
              <button class="report-type" type="button" [class.selected]="selectedType === 'sales'" (click)="selectType('sales')" role="radio" [attr.aria-checked]="selectedType === 'sales'">
                <span class="report-icon">◫</span><span><strong>{{ 'reports.sales.title' | translate }}</strong><small>{{ 'reports.sales.desc' | translate }}</small></span>
              </button>
              <button class="report-type" type="button" [class.selected]="selectedType === 'audit'" (click)="selectType('audit')" role="radio" [attr.aria-checked]="selectedType === 'audit'">
                <span class="report-icon">≡</span><span><strong>{{ 'reports.audit.title' | translate }}</strong><small>{{ 'reports.audit.desc' | translate }}</small></span>
              </button>
            </div>
          </div>

          <ng-container [ngSwitch]="selectedType">
            <ng-container *ngSwitchCase="'sales'">
              <label class="field">
                <span>{{ 'reports.page.from' | translate }}</span>
                <input type="date" [(ngModel)]="salesFilter.dateDebut" (ngModelChange)="clearGenerated()" />
              </label>
              <label class="field">
                <span>{{ 'reports.page.to' | translate }}</span>
                <input type="date" [(ngModel)]="salesFilter.dateFin" (ngModelChange)="clearGenerated()" />
              </label>
              <label class="field">
                <span>{{ 'reports.page.status' | translate }}</span>
                <select [(ngModel)]="salesFilter.statut" (ngModelChange)="clearGenerated()">
                  <option value="">{{ 'reports.page.all_statuses' | translate }}</option>
                  <option value="PAYEE">{{ 'reports.page.paid' | translate }}</option>
                  <option value="EN_ATTENTE">{{ 'reports.page.unpaid' | translate }}</option>
                  <option value="PARTIELLEMENT_PAYEE">{{ 'reports.page.partially_paid' | translate }}</option>
                </select>
              </label>
            </ng-container>

            <ng-container *ngSwitchCase="'products'">
              <label class="toggle-field">
                <input type="checkbox" [(ngModel)]="productFilter.actif" (ngModelChange)="clearGenerated()" />
                <span>{{ 'reports.products.active_only' | translate }}</span>
              </label>
              <label class="field">
                <span>{{ 'reports.products.min_stock' | translate }}</span>
                <input type="number" min="0" [(ngModel)]="productFilter.stockMin" (ngModelChange)="clearGenerated()" />
              </label>
            </ng-container>

            <ng-container *ngSwitchCase="'audit'">
              <label class="field">
                <span>{{ 'reports.page.from' | translate }}</span>
                <input type="date" [(ngModel)]="auditFilter.dateDebut" (ngModelChange)="clearGenerated()" />
              </label>
              <label class="field">
                <span>{{ 'reports.page.to' | translate }}</span>
                <input type="date" [(ngModel)]="auditFilter.dateFin" (ngModelChange)="clearGenerated()" />
              </label>
              <label class="field">
                <span>{{ 'reports.audit.action' | translate }}</span>
                <input type="text" [(ngModel)]="auditFilter.action" (ngModelChange)="clearGenerated()" />
              </label>
            </ng-container>
          </ng-container>

          <div class="actions">
            <button class="smp-action-primary" type="button" (click)="generateReport()" [disabled]="loading()">
              <span aria-hidden="true">↗</span> {{ 'reports.page.generate' | translate }}
            </button>
          </div>
        </div>

        <app-skeleton-list *ngIf="loading()" [rows]="3" />

        <section class="report-preview" *ngIf="generated() && !loading()">
          <header class="preview-header">
            <div>
              <div class="preview-status"><span class="status-dot"></span>{{ 'reports.page.generated' | translate }}</div>
              <h2>{{ reportTitle() }}</h2>
              <p class="preview-meta">{{ 'reports.page.generated_on' | translate }} {{ generatedAt | date:'mediumDate' }} · {{ filterSummary() }}</p>
            </div>
            <button class="smp-action-primary" type="button" (click)="downloadSelectedPdf()" [disabled]="saving()">
              <span aria-hidden="true">↓</span> {{ 'reports.page.download_pdf' | translate }}
            </button>
          </header>

          <div class="document-preview">
            <div class="document-heading"><span class="document-kicker">SMP LITE · {{ 'reports.page.preview' | translate }}</span><h3>{{ reportTitle() }}</h3><span>{{ generatedAt | date:'medium' }}</span></div>
            <div class="preview-grid">
            <article class="preview-kpi" *ngFor="let metric of metrics()" [class.accent]="metric.tone === 'accent'" [class.success]="metric.tone === 'success'" [class.warning]="metric.tone === 'warning'" [title]="metric.hint || ''">
              <span class="kpi-label">{{ metric.label }}</span>
              <strong class="kpi-value">{{ metric.value }}</strong>
              <small class="kpi-hint" *ngIf="metric.hint">{{ metric.hint }}</small>
            </article>
          </div>

            <div class="report-table" *ngIf="rows().length">
              <div class="row head"><span>{{ 'reports.page.filter' | translate }}</span><span>{{ 'reports.page.value' | translate }}</span></div>
              <div class="row" *ngFor="let row of rows()"><span>{{ row.label }}</span><strong>{{ row.value }}</strong></div>
            </div>
            <div class="document-footer"><span>{{ rows().length }} {{ 'reports.page.criteria' | translate }}</span><span>{{ 'reports.page.confidential' | translate }}</span></div>
          </div>
        </section>

        <section class="empty-preview" *ngIf="!generated() && !loading()">
          <span class="empty-icon" aria-hidden="true">▤</span>
          <strong>{{ 'reports.page.empty_title' | translate }}</strong>
          <span>{{ 'reports.page.empty_desc' | translate }}</span>
        </section>

        <div *ngIf="error()" class="error-banner">
          <span>{{ error() }}</span>
          <button class="smp-action-secondary" type="button" (click)="generateReport()">{{ 'common.retry' | translate }}</button>
        </div>
      </section>
    </div>
  `,
  styles: [`
    .report-shell { display: grid; gap: 18px; }
    .report-controls { display: grid; gap: 18px; padding: 18px; border: 1px solid var(--smp-border); border-radius: 12px; background: var(--smp-surface); }
    .report-selector { display: grid; gap: 10px; }
    .section-label { color: var(--smp-muted); font-size: .78rem; font-weight: 850; }
    .report-type-list { display: grid; grid-template-columns: repeat(3, 1fr); gap: 10px; }
    .report-type { display: flex; align-items: flex-start; gap: 10px; text-align: start; padding: 12px; border: 1px solid var(--smp-border); border-radius: 10px; background: var(--smp-surface-soft); color: var(--smp-text); cursor: pointer; }
    .report-type.selected { border-color: var(--smp-primary); box-shadow: 0 0 0 2px color-mix(in srgb, var(--smp-primary) 18%, transparent); }
    .report-type strong, .report-type small { display: block; }
    .report-type small { margin-top: 3px; color: var(--smp-muted); font-size: .75rem; }
    .report-icon { color: var(--smp-primary); font-size: 1.25rem; line-height: 1; }
    .field { display: grid; gap: 6px; }
    .field.wide { grid-column: span 2; }
    .field span, .toggle-field span { color: var(--smp-muted); font-size: .78rem; font-weight: 800; }
    .field input, .field select { min-height: 42px; border: 1px solid var(--smp-border); border-radius: 8px; background: var(--smp-surface-soft); color: var(--smp-text); padding: 8px 10px; }
    .toggle-field { display: flex; align-items: center; gap: 10px; min-height: 68px; }
    .toggle-field input { width: 18px; height: 18px; accent-color: var(--smp-primary); }
    .actions { display: flex; align-items: end; justify-content: flex-end; }
    .report-preview, .empty-preview { border: 1px solid var(--smp-border); border-radius: 12px; background: var(--smp-surface); padding: 18px; }
    .empty-preview { display: grid; gap: 8px; min-height: 140px; place-content: center; text-align: center; color: var(--smp-muted); }
    .empty-preview strong { color: var(--smp-text); }
    .empty-icon { color: var(--smp-primary); font-size: 2rem; }
    .preview-header { display: flex; align-items: center; justify-content: space-between; gap: 14px; margin-bottom: 16px; }
    .preview-header h2 { margin: 6px 0 0; font-size: 1.25rem; color: var(--smp-text); }
    .preview-status { color: var(--smp-success); font-size: .76rem; font-weight: 850; }
    .status-dot { display: inline-block; width: 7px; height: 7px; margin-inline-end: 6px; border-radius: 50%; background: currentColor; }
    .preview-meta { margin: 5px 0 0; color: var(--smp-muted); font-size: .78rem; }
    .document-preview { max-width: 980px; margin: auto; padding: 24px; border: 1px solid var(--smp-border); background: var(--smp-surface-soft); }
    .document-heading { display: grid; gap: 5px; padding-bottom: 16px; border-bottom: 2px solid var(--smp-primary); }
    .document-heading h3 { margin: 0; color: var(--smp-text); font-size: 1.4rem; }
    .document-heading > span:last-child { color: var(--smp-muted); font-size: .78rem; }
    .document-kicker { color: var(--smp-primary); font-size: .7rem; font-weight: 900; letter-spacing: .08em; }
    .document-footer { display: flex; justify-content: space-between; gap: 12px; margin-top: 18px; color: var(--smp-muted); font-size: .72rem; }
    .preview-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(150px, 1fr)); gap: 12px; }
    .preview-kpi { padding: 14px; border-radius: 8px; background: var(--smp-surface-soft); border: 1px solid var(--smp-border); }
    .preview-kpi.accent { background: var(--smp-primary-soft); }
    .preview-kpi.success { background: var(--smp-success-soft); }
    .preview-kpi.warning { background: var(--smp-warning-soft); }
    .kpi-label { display: block; margin-bottom: 4px; font-size: .74rem; color: var(--smp-muted); font-weight: 800; text-transform: uppercase; }
    .kpi-value { font-size: 1.25rem; color: var(--smp-text); }
    .report-table { display: grid; margin-top: 16px; border: 1px solid var(--smp-border); border-radius: 8px; overflow: hidden; }
    .row { display: grid; grid-template-columns: 1fr minmax(120px, auto); gap: 12px; padding: 10px 12px; border-top: 1px solid var(--smp-border); }
    .row:first-child { border-top: 0; }
    .row.head { background: var(--smp-surface-soft); color: var(--smp-muted); font-weight: 900; }
    .smp-action-primary { display: inline-flex; align-items: center; justify-content: center; gap: 8px; min-height: 42px; padding: 9px 16px; border-radius: 8px; border: 0; background: var(--smp-primary); color: #fff; font-weight: 850; cursor: pointer; }
    .smp-action-primary:disabled { opacity: .55; cursor: not-allowed; }
    .smp-action-secondary { min-height: 38px; padding: 8px 14px; border-radius: 8px; border: 1px solid var(--smp-border); background: var(--smp-surface); color: var(--smp-text); font-weight: 800; }
    .error-banner { display: flex; align-items: center; justify-content: space-between; gap: 12px; padding: 12px 14px; border-radius: 8px; background: var(--smp-danger-soft); color: var(--smp-danger); font-weight: 800; }
    @media (max-width: 820px) {
      .report-type-list { grid-template-columns: 1fr; }
      .report-controls { grid-template-columns: 1fr; }
      .field.wide { grid-column: auto; }
      .document-preview { padding: 14px; }
      .preview-header { align-items: stretch; flex-direction: column; }
      .actions { justify-content: stretch; }
    }
  `],
})
export class ReportsPage implements OnInit {
  private readonly repository = inject(ReportRepository);
  private readonly currencySvc = inject(CurrencyService);
  private readonly translate = inject(TranslateService);
  private readonly destroyRef = inject(DestroyRef);

  readonly preview = signal<ReportPreviewResponse | null>(null);
  readonly generated = signal(false);
  readonly loading = signal(false);
  readonly saving = signal(false);
  readonly error = signal<string | null>(null);
  generatedAt = new Date();

  selectedType: ReportType = 'products';

  readonly salesFilter: SalesExportCriteria = {
    dateDebut: '',
    dateFin: '',
    statut: '',
  };

  readonly productFilter: ProductsExportCriteria = {
    actif: true,
    stockMin: undefined,
  };

  readonly auditFilter: AuditExportCriteria = {
    dateDebut: '',
    dateFin: '',
  };

  readonly metrics = computed<ReportMetric[]>(() => {
    const preview = this.preview();
    if (!preview) return [];

    if (this.selectedType === 'sales') {
      const sales = preview.sales;
      const hasProfit = sales?.grossProfit != null;
      const profitHint = sales?.isPartialMargin
        ? `${sales.valuatedInvoicesCount} / ${sales.totalPaidInvoicesCount} factures valorisables (Données partielles)`
        : (!hasProfit ? this.t('reports.sales.gross_profit_unavailable') : undefined);

      return [
        { label: this.t('reports.sales.total_invoices'), value: this.formatNumber(sales?.totalInvoices), tone: 'neutral' },
        { label: this.t('reports.sales.total_revenue'), value: this.currency(sales?.totalRevenue), tone: 'accent' },
        {
          label: this.t('reports.sales.gross_profit'),
          value: hasProfit ? this.currency(sales?.grossProfit) : '—',
          hint: profitHint,
          tone: hasProfit ? ((sales?.grossProfit ?? 0) >= 0 ? 'success' : 'warning') : 'neutral',
        },
        ...(sales?.grossMarginRate != null
          ? [{
              label: 'Marge %',
              value: `${this.formatNumber(sales.grossMarginRate, 1)}%`,
              hint: sales?.isPartialMargin ? 'Données partielles' : undefined,
              tone: (sales.grossMarginRate >= 0 ? 'success' : 'warning') as 'success' | 'warning',
            }]
          : []),
        { label: this.t('reports.sales.pending_invoices'), value: this.formatNumber(sales?.pendingInvoices), tone: 'warning' },
        { label: this.t('reports.sales.average_ticket'), value: this.currency(sales?.averageTicket), tone: 'neutral' },
      ];
    }

    if (this.selectedType === 'audit') {
      const audit = preview.audit;
      return [
        { label: this.t('reports.audit.total_events'), value: this.formatNumber(audit?.totalEvents), tone: 'accent' },
        { label: this.t('reports.audit.period'), value: this.auditPeriodLabel(), tone: 'neutral' },
      ];
    }

    const products = preview.products;
    return [
      { label: this.t('reports.products.total_products'), value: this.formatNumber(products?.totalProducts), tone: 'neutral' },
      { label: this.t('reports.products.stock_value'), value: this.currency(products?.totalStockValue), tone: 'accent' },
      { label: this.t('reports.products.margin_rate'), value: `${this.formatNumber(products?.grossMarginRate, 1)}%`, tone: 'success' },
      { label: this.t('reports.products.coverage_days'), value: this.coverageDaysLabel(products?.stockCoverageDays), tone: 'neutral' },
    ];
  });

  readonly rows = computed<ReportRow[]>(() => {
    if (!this.generated()) return [];
    if (this.selectedType === 'sales') {
      return [
        { label: this.t('reports.page.from'), value: this.salesFilter.dateDebut || this.t('reports.page.all') },
        { label: this.t('reports.page.to'), value: this.salesFilter.dateFin || this.t('reports.page.all') },
        { label: this.t('reports.page.status'), value: this.statusLabel(this.salesFilter.statut) },
      ];
    }
    if (this.selectedType === 'audit') {
      return [
        { label: this.t('reports.page.from'), value: this.auditFilter.dateDebut || this.t('reports.page.all') },
        { label: this.t('reports.page.to'), value: this.auditFilter.dateFin || this.t('reports.page.all') },
        { label: this.t('reports.audit.action'), value: this.auditFilter.action || this.t('reports.page.all') },
      ];
    }
    return [
      { label: this.t('reports.products.active_only'), value: this.productFilter.actif ? this.t('reports.page.yes') : this.t('reports.page.no') },
      { label: this.t('reports.products.min_stock'), value: this.productFilter.stockMin != null ? String(this.productFilter.stockMin) : this.t('reports.page.all') },
    ];
  });

  ngOnInit(): void {
    this.generateReport();
  }

  selectType(type: ReportType): void {
    this.selectedType = type;
    this.clearGenerated();
  }

  clearGenerated(): void {
    this.generated.set(false);
    this.error.set(null);
  }

  filterSummary(): string {
    if (this.selectedType === 'sales') return `${this.salesFilter.dateDebut || this.t('reports.page.all')} → ${this.salesFilter.dateFin || this.t('reports.page.all')}`;
    if (this.selectedType === 'audit') return `${this.auditFilter.dateDebut || this.t('reports.page.all')} → ${this.auditFilter.dateFin || this.t('reports.page.all')}`;
    return this.productFilter.actif ? this.t('reports.products.active_only') : this.t('reports.products.all_products');
  }

  generateReport(): void {
    this.loading.set(true);
    this.error.set(null);
    this.repository.getPreview(this.previewCriteria()).pipe(
      catchError((err) => {
        this.error.set(err?.message ?? this.t('reports.error_preview'));
        return of(null);
      }),
      finalize(() => this.loading.set(false)),
      takeUntilDestroyed(this.destroyRef),
    ).subscribe((data) => {
      if (!data) return;
      this.preview.set(data);
      this.generatedAt = new Date();
      this.generated.set(true);
    });
  }

  private previewCriteria(): ReportPreviewCriteria {
    if (this.selectedType === 'sales') {
      return {
        salesDateFrom: this.salesFilter.dateDebut || undefined,
        salesDateTo: this.salesFilter.dateFin || undefined,
        salesStatus: this.salesFilter.statut || undefined,
      };
    }
    if (this.selectedType === 'audit') {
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

  private statusLabel(value?: string): string {
    switch (value) {
      case 'PAYEE': return this.t('reports.page.paid');
      case 'EN_ATTENTE': return this.t('reports.page.unpaid');
      case 'PARTIELLEMENT_PAYEE': return this.t('reports.page.partially_paid');
      default: return this.t('reports.page.all_statuses');
    }
  }

  downloadSelectedPdf(): void {
    if (!this.generated()) return;
    if (this.selectedType === 'sales') {
      this.downloadPdf(() => this.repository.downloadSalesPdf(this.salesFilter), 'rapport-ventes.pdf');
      return;
    }
    if (this.selectedType === 'audit') {
      this.downloadPdf(() => this.repository.downloadAuditPdf(this.auditFilter), 'rapport-audit.pdf');
      return;
    }
    this.downloadPdf(() => this.repository.downloadProductsPdf(this.productFilter), 'rapport-stock.pdf');
  }

  reportTitle(): string {
    if (this.selectedType === 'sales') return this.t('reports.sales.title');
    if (this.selectedType === 'audit') return this.t('reports.audit.title');
    return this.t('reports.products.title');
  }

  private t(key: string): string {
    return String(this.translate.instant(key));
  }

  private downloadPdf(fn: () => Observable<Blob>, filename: string): void {
    this.saving.set(true);
    fn().pipe(
      catchError(() => {
        this.error.set(this.t('reports.error_download'));
        return of(null);
      }),
      finalize(() => this.saving.set(false)),
      takeUntilDestroyed(this.destroyRef),
    ).subscribe((blob) => {
      if (!blob) return;
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      a.click();
      URL.revokeObjectURL(url);
    });
  }

  currency(value?: number): string {
    return this.currencySvc.format(value);
  }

  auditPeriodLabel(): string {
    const audit = this.preview()?.audit;
    if (!audit?.periodStart || !audit?.periodEnd) return '-';
    return `${audit.periodStart.slice(0, 10)} -> ${audit.periodEnd.slice(0, 10)}`;
  }

  private formatNumber(value?: number, digits = 0): string {
    return Number(value ?? 0).toLocaleString('fr', {
      minimumFractionDigits: digits,
      maximumFractionDigits: digits,
    });
  }

  private coverageDaysLabel(days?: number | null): string {
    if (days == null || !Number.isFinite(days) || days <= 0) return '—';
    if (days > 999) return '> 2,7 ans';
    return `${Math.round(days)} j`;
  }
}
