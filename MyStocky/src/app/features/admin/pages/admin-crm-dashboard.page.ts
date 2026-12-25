import { CommonModule, DatePipe, DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { catchError, finalize, of } from 'rxjs';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';
import { ApiUrlService } from '../../../core/services/api-url.service';
import { CurrencyService } from '../../../core/services/currency.service';
import { EmptyStateComponent } from '../../../shared/ui/empty-state.component';
import { ErrorStateComponent } from '../../../shared/ui/error-state.component';
import { PageHeaderComponent } from '../../../shared/ui/page-header.component';
import { SkeletonListComponent } from '../../../shared/ui/skeleton-list.component';
import { SmpButtonComponent } from '../../../shared/ui/smp-button.component';
import { SmpDocumentActionBarComponent } from '../../../shared/ui/smp-document-action-bar.component';
import { StatusBadgeComponent } from '../../../shared/ui/status-badge.component';
import type { CrmDashboardDTO, CrmSalesEvolutionPointDTO } from '../services/crm.models';
import { CrmRepository } from '../services/crm.repository';

type PeriodDays = 30 | 90 | 365;

@Component({
  selector: 'app-admin-crm-dashboard-page',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    CommonModule,
    RouterLink,
    DecimalPipe,
    DatePipe,
    TranslatePipe,
    PageHeaderComponent,
    SmpDocumentActionBarComponent,
    SmpButtonComponent,
    StatusBadgeComponent,
    SkeletonListComponent,
    EmptyStateComponent,
    ErrorStateComponent,
  ],
  template: `
    <div class="crm-page">
      <app-page-header
        [eyebrow]="'admin.crm_dashboard.eyebrow' | translate"
        [title]="'admin.crm_dashboard.title' | translate"
        [description]="'admin.crm_dashboard.description' | translate"
      >
        <div class="header-actions">
          <a smpButton variant="secondary" routerLink="/app/invoices/sale">
            {{ 'admin.crm_dashboard.new_sale_btn' | translate }}
          </a>
          <a smpButton variant="primary" routerLink="/app/admin/customers">
            {{ 'admin.crm_dashboard.customers_btn' | translate }}
          </a>
        </div>
      </app-page-header>

      <div class="preview-banner" *ngIf="isPreviewStub()" role="status">
        <span class="preview-dot" aria-hidden="true"></span>
        <span>{{ 'admin.crm_dashboard.preview_banner' | translate }}</span>
      </div>

      <app-smp-document-action-bar
        [label]="'admin.crm_dashboard.context_label' | translate"
        [reference]="periodLabel() | translate"
        [statusLabel]="(isPreviewStub() ? 'admin.crm_dashboard.source_preview' : 'admin.crm_dashboard.source_live') | translate"
        [statusTone]="isPreviewStub() ? 'warning' : 'success'"
        [hint]="generatedAtHint()"
      >
        <div class="period-switch" role="group" [attr.aria-label]="'admin.crm_dashboard.period_label' | translate">
          <button
            *ngFor="let p of PERIODS"
            type="button"
            class="period-btn"
            [class.active]="selectedPeriod() === p"
            [attr.aria-pressed]="selectedPeriod() === p"
            (click)="selectPeriod(p)"
          >
            {{ ('admin.crm_dashboard.period_' + p) | translate }}
          </button>
        </div>
        <button smpButton variant="secondary" size="sm" type="button" [loading]="loading()" (click)="reload()">
          {{ 'admin.crm_dashboard.refresh_btn' | translate }}
        </button>
      </app-smp-document-action-bar>

      <app-error-state
        *ngIf="!loading() && loadError()"
        [title]="'admin.crm_dashboard.error_title' | translate"
        [description]="'admin.crm_dashboard.error_desc' | translate"
        [retryLabel]="'admin.crm_dashboard.retry_btn' | translate"
        (retry)="reload()"
      />

      <app-skeleton-list *ngIf="loading()" variant="table-row" [rows]="6" />

      <ng-container *ngIf="!loading() && !loadError() && dashboard() as d">
        <!-- METHODOLOGY / DEFINITIONS STRIP -->
        <section class="method-note">
          <strong>{{ 'admin.crm_dashboard.methodology_title' | translate }} :</strong>
          <span>{{ 'admin.crm_dashboard.methodology_desc' | translate:{ days: d.activeDefinitionDays || selectedPeriod() } }}</span>
        </section>

        <!-- 01. PORTFOLIO KPIs -->
        <section class="section-block">
          <div class="section-head">
            <span class="section-index">01</span>
            <div>
              <h2>{{ 'admin.crm_dashboard.section_portfolio' | translate }}</h2>
              <p>{{ 'admin.crm_dashboard.section_portfolio_desc' | translate }}</p>
            </div>
          </div>

          <div class="kpi-grid">
            <article class="kpi-tile tone-primary">
              <span class="kpi-label">{{ 'admin.crm_dashboard.kpis.active_period' | translate:{ days: selectedPeriod() } }}</span>
              <strong class="kpi-value">{{ activePeriodCount(d) | number }}</strong>
              <small class="kpi-hint">
                {{ 'admin.crm_dashboard.kpis.on' | translate }} {{ d.kpis.totalCustomers | number }} {{ 'admin.crm_dashboard.kpis.clients' | translate }}
                <span class="delta" *ngIf="deltaLabel(activePeriodCount(d), d.previousPeriod?.activeCustomers) as dl" [class.up]="dl.positive" [class.down]="!dl.positive">
                  · {{ dl.text }}
                </span>
              </small>
            </article>

            <article class="kpi-tile tone-success">
              <span class="kpi-label">{{ 'admin.crm_dashboard.kpis.revenue_period' | translate:{ days: selectedPeriod() } }}</span>
              <strong class="kpi-value">{{ currencySvc.format(periodRevenue(d)) }}</strong>
              <small class="kpi-hint">
                {{ 'admin.crm_dashboard.kpis.revenue_90d' | translate }} : {{ currencySvc.format(d.kpis.revenue90d) }}
                <span class="delta" *ngIf="deltaLabel(periodRevenue(d), d.previousPeriod?.revenueTtc) as dl" [class.up]="dl.positive" [class.down]="!dl.positive">
                  · {{ dl.text }}
                </span>
              </small>
            </article>

            <article class="kpi-tile tone-neutral">
              <span class="kpi-label">{{ 'admin.crm_dashboard.kpis.avg_basket' | translate }}</span>
              <strong class="kpi-value">{{ currencySvc.format(periodAverageTicket(d)) }}</strong>
              <small class="kpi-hint">
                {{ d.kpis.purchaseFrequency90d | number:'1.1-2' }} {{ 'admin.crm_dashboard.kpis.purchases_per_month' | translate }}
              </small>
            </article>

            <article class="kpi-tile" [class.tone-success]="d.kpis.retentionRate90d >= 50" [class.tone-warning]="d.kpis.retentionRate90d < 50">
              <span class="kpi-label">{{ 'admin.crm_dashboard.kpis.retention' | translate }}</span>
              <strong class="kpi-value">{{ d.kpis.retentionRate90d | number:'1.1-1' }}%</strong>
              <small class="kpi-hint">{{ 'admin.crm_dashboard.kpis.retention_hint' | translate }}</small>
            </article>

            <article class="kpi-tile tone-violet">
              <span class="kpi-label">{{ 'admin.crm_dashboard.kpis.new_customers_period' | translate:{ days: selectedPeriod() } }}</span>
              <strong class="kpi-value">{{ newPeriodCount(d) | number }}</strong>
              <small class="kpi-hint">
                {{ d.kpis.inactiveCustomers90d | number }} {{ 'admin.crm_dashboard.kpis.inactive_hint' | translate }}
              </small>
            </article>
          </div>
        </section>

        <!-- 02. STRICT FINANCIAL SEPARATION -->
        <section class="section-block" *ngIf="d.financial as fin">
          <div class="section-head">
            <span class="section-index">02</span>
            <div>
              <h2>{{ 'admin.crm_dashboard.section_financial' | translate }}</h2>
              <p>{{ 'admin.crm_dashboard.section_financial_desc' | translate }}</p>
            </div>
          </div>

          <div class="fin-grid">
            <article class="fin-card">
              <span class="fin-label">{{ 'admin.crm_dashboard.fin.gross_sales' | translate }}</span>
              <strong class="fin-value">{{ currencySvc.format(fin.grossSalesTtc) }}</strong>
              <small class="fin-hint">{{ fin.invoiceCount }} {{ 'admin.crm_dashboard.fin.invoices_label' | translate }}</small>
            </article>

            <article class="fin-card fin-success">
              <span class="fin-label">{{ 'admin.crm_dashboard.fin.collected' | translate }}</span>
              <strong class="fin-value">{{ currencySvc.format(fin.collectedAmount) }}</strong>
              <small class="fin-hint">{{ collectionRate(fin.collectedAmount, fin.netSalesTtc) | number:'1.0-1' }}% {{ 'admin.crm_dashboard.fin.of_net' | translate }}</small>
            </article>

            <article class="fin-card fin-warning">
              <span class="fin-label">{{ 'admin.crm_dashboard.fin.returns' | translate }}</span>
              <strong class="fin-value">{{ currencySvc.format(fin.returnedAmount) }}</strong>
              <small class="fin-hint">{{ fin.returnsCount }} {{ 'admin.crm_dashboard.fin.returns_label' | translate }}</small>
            </article>

            <article class="fin-card" [class.fin-danger]="fin.remainingBalance > 0">
              <span class="fin-label">{{ 'admin.crm_dashboard.fin.remaining' | translate }}</span>
              <strong class="fin-value">{{ currencySvc.format(fin.remainingBalance) }}</strong>
              <small class="fin-hint">{{ 'admin.crm_dashboard.fin.net_sales' | translate }} : {{ currencySvc.format(fin.netSalesTtc) }}</small>
            </article>
          </div>
        </section>

        <!-- 03. SALES EVOLUTION & SEGMENTS -->
        <div class="two-col" *ngIf="(d.salesEvolution?.length || 0) > 0 || (d.segmentBreakdown?.length || 0) > 0">
          <section class="smp-card panel-box" *ngIf="d.salesEvolution?.length">
            <div class="panel-head">
              <h3>{{ 'admin.crm_dashboard.evolution.title' | translate }}</h3>
              <div class="legend">
                <span class="legend-item"><i class="dot dot-sales"></i>{{ 'admin.crm_dashboard.fin.gross_sales' | translate }}</span>
                <span class="legend-item"><i class="dot dot-paid"></i>{{ 'admin.crm_dashboard.fin.collected' | translate }}</span>
              </div>
            </div>
            <div class="chart-bars" role="img" [attr.aria-label]="'admin.crm_dashboard.evolution.title' | translate">
              <div class="bar-group" *ngFor="let pt of d.salesEvolution">
                <div class="bar-pair">
                  <div class="bar-col sales" [style.height.%]="barHeight(pt.salesTtc)" [title]="pt.label + ' — ' + currencySvc.format(pt.salesTtc)"></div>
                  <div class="bar-col paid" [style.height.%]="barHeight(pt.collectedAmount)" [title]="pt.label + ' — ' + currencySvc.format(pt.collectedAmount)"></div>
                </div>
                <span class="bar-amount">{{ pt.salesTtc > 0 ? (pt.salesTtc | number:'1.0-0') : '0' }}</span>
                <span class="bar-label">{{ pt.label }}</span>
                <small class="bar-sub">{{ pt.invoiceCount }} {{ 'admin.crm_dashboard.evolution.inv_short' | translate }}</small>
              </div>
            </div>
          </section>

          <section class="smp-card panel-box" *ngIf="d.segmentBreakdown?.length">
            <div class="panel-head">
              <h3>{{ 'admin.crm_dashboard.segments.title' | translate }}</h3>
            </div>
            <div class="compact-table">
              <div class="ct-row ct-head seg-cols">
                <span>{{ 'admin.crm_dashboard.segments.col_segment' | translate }}</span>
                <span class="num">{{ 'admin.crm_dashboard.segments.col_count' | translate }}</span>
                <span class="num">{{ 'admin.crm_dashboard.segments.col_active' | translate }}</span>
                <span class="num">{{ 'admin.crm_dashboard.segments.col_revenue' | translate }}</span>
                <span class="num">{{ 'admin.crm_dashboard.segments.col_due' | translate }}</span>
              </div>
              <div class="ct-row seg-cols" *ngFor="let seg of d.segmentBreakdown">
                <span class="seg-name">{{ seg.segment === 'UNASSIGNED' ? ('admin.crm_dashboard.segments.unassigned' | translate) : seg.segment }}</span>
                <span class="num mono">{{ seg.customerCount }}</span>
                <span class="num mono">{{ seg.activeCount }}</span>
                <span class="num mono strong">{{ currencySvc.format(seg.revenueTtc) }}</span>
                <span class="num mono" [class.text-danger]="seg.remainingBalance > 0">{{ currencySvc.format(seg.remainingBalance) }}</span>
              </div>
            </div>
          </section>
        </div>

        <!-- 04. ABC SEGMENTATION & RFM SCORING -->
        <div class="two-col">
          <section class="smp-card panel-box">
            <div class="panel-head">
              <h3>{{ 'admin.crm_dashboard.abc.title' | translate }}</h3>
              <a class="inline-link" routerLink="/app/admin/customers">{{ 'admin.crm_dashboard.customers_btn' | translate }} ↗</a>
            </div>
            <div class="abc-bars" *ngIf="d.abcSegmentation.summary as s">
              <div class="abc-bar-row">
                <span class="abc-label">A</span>
                <div class="abc-track"><div class="abc-fill fill-a" [style.width.%]="s.classAPercentOfTotal"></div></div>
                <span class="abc-value">{{ s.classACount }} {{ 'admin.crm_dashboard.kpis.clients' | translate }}</span>
              </div>
              <div class="abc-bar-row">
                <span class="abc-label">B</span>
                <div class="abc-track"><div class="abc-fill fill-b" [style.width.%]="s.classBPercentOfTotal"></div></div>
                <span class="abc-value">{{ s.classBCount }} {{ 'admin.crm_dashboard.kpis.clients' | translate }}</span>
              </div>
              <div class="abc-bar-row">
                <span class="abc-label">C</span>
                <div class="abc-track"><div class="abc-fill fill-c" [style.width.%]="s.classCPercentOfTotal"></div></div>
                <span class="abc-value">{{ s.classCCount }} {{ 'admin.crm_dashboard.kpis.clients' | translate }}</span>
              </div>
            </div>
            <div class="abc-top-list" *ngIf="d.abcSegmentation.items.length > 0">
              <h4>{{ 'admin.crm_dashboard.abc.top_clients' | translate }}</h4>
              <a
                *ngFor="let item of d.abcSegmentation.items.slice(0, 10)"
                class="abc-row"
                routerLink="/app/admin/customers"
                [queryParams]="{ customerId: item.customerId }"
              >
                <span class="abc-rank" [class]="'abc-' + item.abcClass.toLowerCase()">{{ item.abcClass }}</span>
                <span class="abc-name">
                  <strong>{{ item.customerName }}</strong>
                  <small>{{ item.invoiceCount }} {{ 'admin.crm_dashboard.fin.invoices_label' | translate }}</small>
                </span>
                <span class="abc-rev mono">{{ currencySvc.format(item.revenueTtc) }}</span>
                <span class="abc-pct mono">{{ item.revenuePercent | number:'1.1-1' }}%</span>
              </a>
            </div>
            <app-empty-state
              *ngIf="d.abcSegmentation.items.length === 0"
              icon="users"
              [title]="'admin.crm_dashboard.abc.empty_title' | translate"
              [description]="'admin.crm_dashboard.abc.empty_desc' | translate"
            />
          </section>

          <section class="smp-card panel-box">
            <div class="panel-head">
              <h3>{{ 'admin.crm_dashboard.rfm.title' | translate }}</h3>
              <span class="rfm-legend">{{ 'admin.crm_dashboard.rfm.legend' | translate }}</span>
            </div>
            <div class="compact-table" *ngIf="d.rfmScores.length > 0">
              <div class="ct-row ct-head rfm-cols">
                <span>{{ 'admin.crm_dashboard.rfm.header_client' | translate }}</span>
                <span class="center">{{ 'admin.crm_dashboard.rfm.header_r' | translate }}</span>
                <span class="center">{{ 'admin.crm_dashboard.rfm.header_f' | translate }}</span>
                <span class="center">{{ 'admin.crm_dashboard.rfm.header_m' | translate }}</span>
                <span class="center">{{ 'admin.crm_dashboard.rfm.header_score' | translate }}</span>
                <span>{{ 'admin.crm_dashboard.rfm.header_segment' | translate }}</span>
              </div>
              <a
                *ngFor="let r of d.rfmScores.slice(0, 12)"
                class="ct-row ct-link rfm-cols"
                routerLink="/app/admin/customers"
                [queryParams]="{ customerId: r.customerId }"
              >
                <span class="rfm-name">
                  <strong>{{ r.customerName }}</strong>
                  <small>{{ r.daysSinceLastPurchase }} {{ 'admin.crm_dashboard.rfm.days_ago' | translate }}</small>
                </span>
                <span class="rfm-score" [class.high]="r.recencyScore >= 3">{{ r.recencyScore }}</span>
                <span class="rfm-score" [class.high]="r.frequencyScore >= 3">{{ r.frequencyScore }}</span>
                <span class="rfm-score" [class.high]="r.monetaryScore >= 3">{{ r.monetaryScore }}</span>
                <span class="center mono strong">{{ r.rfmTotal }}</span>
                <span>
                  <app-status-badge [label]="segmentLabel(r.rfmSegment)" [tone]="segmentTone(r.rfmSegment)" />
                </span>
              </a>
            </div>
            <app-empty-state
              *ngIf="d.rfmScores.length === 0"
              icon="users"
              [title]="'admin.crm_dashboard.rfm.empty_title' | translate"
              [description]="'admin.crm_dashboard.rfm.empty_desc' | translate"
            />
          </section>
        </div>

        <!-- 05. TOP PRODUCTS & RECOMMENDATIONS -->
        <div class="two-col-bottom">
          <section class="smp-card panel-box" *ngIf="d.topProducts?.length">
            <div class="panel-head">
              <h3>{{ 'admin.crm_dashboard.products.title' | translate }}</h3>
            </div>
            <div class="compact-table">
              <div class="ct-row ct-head prod-cols">
                <span>{{ 'admin.crm_dashboard.products.col_name' | translate }}</span>
                <span class="num">{{ 'admin.crm_dashboard.products.col_qty' | translate }}</span>
                <span class="num">{{ 'admin.crm_dashboard.products.col_buyers' | translate }}</span>
                <span class="num">{{ 'admin.crm_dashboard.products.col_revenue' | translate }}</span>
              </div>
              <div class="ct-row prod-cols" *ngFor="let p of d.topProducts">
                <span class="ellipsis">{{ p.productName }}</span>
                <span class="num mono">{{ p.quantity }}</span>
                <span class="num mono">{{ p.customerCount }}</span>
                <span class="num mono strong">{{ currencySvc.format(p.revenueTtc) }}</span>
              </div>
            </div>
          </section>

          <section class="smp-card panel-box" *ngIf="d.recommendations.length > 0">
            <div class="panel-head">
              <h3>{{ 'admin.crm_dashboard.rec.title' | translate }} ({{ d.recommendations.length }})</h3>
            </div>
            <div class="rec-list">
              <article *ngFor="let rec of d.recommendations" class="rec-card" [class]="'prio-' + rec.priority.toLowerCase()">
                <div class="rec-top">
                  <app-status-badge [label]="actionLabel(rec.action)" [tone]="priorityTone(rec.priority)" />
                  <span class="rec-prio-text">{{ rec.priority }}</span>
                </div>
                <div class="rec-body">
                  <strong>{{ rec.customerName }}</strong>
                  <p>{{ rec.reason }}</p>
                </div>
                <div class="rec-actions">
                  <a smpButton variant="ghost" size="sm" routerLink="/app/admin/customers" [queryParams]="{ customerId: rec.customerId }">
                    {{ 'admin.crm_dashboard.rec.open_customer' | translate }}
                  </a>
                  <a smpButton variant="link" size="sm" routerLink="/app/invoices/sale" [queryParams]="{ customerId: rec.customerId }">
                    {{ 'admin.crm_dashboard.rec.new_sale' | translate }}
                  </a>
                </div>
              </article>
            </div>
          </section>
        </div>
      </ng-container>

      <app-empty-state
        *ngIf="!loading() && !loadError() && !dashboard()"
        icon="users"
        [title]="'admin.crm_dashboard.empty.title' | translate"
        [description]="'admin.crm_dashboard.empty.desc' | translate"
      />
    </div>
  `,
  styles: [`
    .crm-page{display:grid;gap:16px;min-width:0}
    .header-actions{display:flex;gap:8px;align-items:center;flex-wrap:wrap}
    .preview-banner{display:flex;align-items:center;gap:10px;padding:10px 14px;border-radius:var(--smp-radius-sm);border:1px solid color-mix(in srgb,var(--smp-warning) 40%,transparent);background:var(--smp-warning-soft);color:var(--smp-text);font-size:.8rem}
    .preview-dot{width:8px;height:8px;border-radius:50%;background:var(--smp-warning);flex:0 0 8px}
    .period-switch{display:inline-flex;gap:3px;padding:3px;border:1px solid var(--smp-border);border-radius:8px;background:var(--smp-surface)}
    .period-btn{min-height:28px;padding:3px 10px;border:0;border-radius:6px;background:transparent;color:var(--smp-muted);font-size:.76rem;font-weight:700;cursor:pointer}
    .period-btn.active{background:var(--smp-primary);color:#fff}
    .method-note{padding:9px 13px;border:1px solid var(--smp-border);border-inline-start:3px solid var(--smp-primary);border-radius:var(--smp-radius-sm);background:var(--smp-surface-soft);font-size:.78rem;color:var(--smp-muted);display:flex;gap:6px;flex-wrap:wrap}
    .method-note strong{color:var(--smp-text)}
    .section-block{display:grid;gap:10px}
    .section-head{display:flex;align-items:flex-start;gap:10px}
    .section-index{display:inline-grid;place-items:center;min-width:28px;height:24px;border-radius:6px;background:var(--smp-primary-soft);color:var(--smp-primary);font-size:.72rem;font-weight:800;font-variant-numeric:tabular-nums}
    .section-head h2{margin:0;font-size:.96rem;font-weight:800;color:var(--smp-text)}
    .section-head p{margin:2px 0 0;font-size:.76rem;color:var(--smp-muted)}
    .kpi-grid{display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:10px}
    .kpi-tile{display:grid;gap:4px;padding:12px 14px;border:1px solid var(--smp-border);border-inline-start:3px solid var(--smp-border-strong);border-radius:var(--smp-radius-sm);background:var(--smp-surface)}
    .kpi-tile.tone-primary{border-inline-start-color:var(--smp-primary)}
    .kpi-tile.tone-success{border-inline-start-color:var(--smp-success)}
    .kpi-tile.tone-warning{border-inline-start-color:var(--smp-warning)}
    .kpi-tile.tone-violet{border-inline-start-color:var(--smp-violet)}
    .kpi-label{font-size:.72rem;font-weight:700;color:var(--smp-muted)}
    .kpi-value{font-size:1.2rem;font-weight:800;color:var(--smp-text);font-variant-numeric:tabular-nums}
    .kpi-hint{font-size:.72rem;color:var(--smp-muted)}
    .delta.up{color:var(--smp-success);font-weight:700}
    .delta.down{color:var(--smp-danger);font-weight:700}
    .fin-grid{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:10px}
    .fin-card{display:grid;gap:4px;padding:13px 15px;border:1px solid var(--smp-border);border-radius:var(--smp-radius-md);background:var(--smp-surface)}
    .fin-card.fin-success{background:var(--smp-success-soft);border-color:color-mix(in srgb,var(--smp-success) 30%,transparent)}
    .fin-card.fin-warning{background:var(--smp-warning-soft);border-color:color-mix(in srgb,var(--smp-warning) 30%,transparent)}
    .fin-card.fin-danger{background:var(--smp-danger-soft);border-color:color-mix(in srgb,var(--smp-danger) 30%,transparent)}
    .fin-label{font-size:.72rem;font-weight:700;text-transform:uppercase;letter-spacing:.04em;color:var(--smp-muted)}
    .fin-value{font-size:1.18rem;font-weight:800;color:var(--smp-text);font-variant-numeric:tabular-nums}
    .fin-hint{font-size:.73rem;color:var(--smp-muted)}
    .two-col,.two-col-bottom{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:14px}
    .panel-box{padding:16px 18px;display:grid;gap:12px;align-content:start}
    .panel-head{display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap}
    .panel-head h3{margin:0;font-size:.94rem;font-weight:800;color:var(--smp-text)}
    .panel-box h4{margin:6px 0 2px;font-size:.78rem;font-weight:700;color:var(--smp-muted);text-transform:uppercase;letter-spacing:.04em}
    .inline-link{font-size:.76rem;font-weight:700;color:var(--smp-primary);text-decoration:none}
    .inline-link:hover{text-decoration:underline}
    .legend{display:flex;gap:12px;font-size:.72rem;color:var(--smp-muted)}
    .legend-item{display:inline-flex;align-items:center;gap:5px}
    .dot{width:8px;height:8px;border-radius:2px;display:inline-block}
    .dot-sales{background:var(--smp-primary)}
    .dot-paid{background:var(--smp-success)}
    .chart-bars{display:grid;grid-template-columns:repeat(6,minmax(0,1fr));gap:10px;align-items:end;padding:12px 4px 4px;border-bottom:1px solid var(--smp-border)}
    .bar-group{display:grid;gap:3px;justify-items:center;min-width:0}
    .bar-pair{height:130px;width:100%;max-width:44px;display:flex;align-items:flex-end;justify-content:center;gap:4px}
    .bar-col{width:14px;min-height:3px;border-radius:4px 4px 0 0;transition:height .25s}
    .bar-col.sales{background:var(--smp-primary)}
    .bar-col.paid{background:var(--smp-success)}
    .bar-amount{font-size:.7rem;font-weight:700;color:var(--smp-text);font-variant-numeric:tabular-nums}
    .bar-label{font-size:.66rem;color:var(--smp-muted);white-space:nowrap}
    .bar-sub{font-size:.62rem;color:var(--smp-muted)}
    .compact-table{display:grid;gap:0}
    .ct-row{display:grid;align-items:center;gap:8px;padding:8px 6px;border-bottom:1px solid var(--smp-border-soft);font-size:.8rem}
    .ct-row:last-child{border-bottom:0}
    .ct-head{font-size:.67rem;font-weight:700;text-transform:uppercase;letter-spacing:.04em;color:var(--smp-muted);border-bottom:1px solid var(--smp-border);padding-block:6px}
    .ct-link{text-decoration:none;color:inherit;border-radius:6px}
    .ct-link:hover{background:var(--smp-surface-soft)}
    .seg-cols{grid-template-columns:minmax(90px,1.2fr) 52px 52px minmax(82px,1fr) minmax(82px,1fr)}
    .rfm-cols{grid-template-columns:minmax(110px,1.4fr) 26px 26px 26px 40px minmax(74px,.9fr)}
    .prod-cols{grid-template-columns:minmax(120px,1.6fr) 56px 56px minmax(84px,1fr)}
    .seg-name{font-weight:700;color:var(--smp-text)}
    .rfm-name{display:grid;gap:1px;min-width:0}
    .rfm-name strong{font-size:.8rem;color:var(--smp-text);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
    .rfm-name small{font-size:.68rem;color:var(--smp-muted)}
    .rfm-legend{font-size:.7rem;color:var(--smp-muted)}
    .rfm-score{text-align:center;font-weight:700;font-size:.72rem;background:var(--smp-surface-soft);color:var(--smp-muted);border-radius:4px;padding:2px 0}
    .rfm-score.high{background:var(--smp-success-soft);color:var(--smp-success)}
    .abc-bars{display:grid;gap:8px}
    .abc-bar-row{display:grid;grid-template-columns:22px 1fr 82px;gap:8px;align-items:center}
    .abc-label{font-weight:800;font-size:.84rem;color:var(--smp-text)}
    .abc-track{height:12px;background:var(--smp-surface-soft);border-radius:4px;overflow:hidden}
    .abc-fill{height:100%;transition:width .3s}
    .fill-a,.abc-a{background:var(--smp-success)}
    .fill-b,.abc-b{background:var(--smp-warning)}
    .fill-c,.abc-c{background:var(--smp-danger)}
    .abc-value{font-size:.75rem;color:var(--smp-muted);text-align:end;font-variant-numeric:tabular-nums}
    .abc-top-list{display:grid;gap:2px}
    .abc-row{display:grid;grid-template-columns:22px 1fr auto 46px;align-items:center;gap:10px;padding:7px 6px;border-bottom:1px solid var(--smp-border-soft);text-decoration:none;color:inherit;border-radius:6px;font-size:.8rem}
    .abc-row:hover{background:var(--smp-surface-soft)}
    .abc-row:last-child{border-bottom:0}
    .abc-rank{width:22px;height:22px;border-radius:5px;display:grid;place-items:center;font-size:.68rem;font-weight:800;color:#fff}
    .abc-name{display:grid;min-width:0}
    .abc-name strong{font-size:.8rem;color:var(--smp-text);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
    .abc-name small{font-size:.68rem;color:var(--smp-muted)}
    .abc-rev{font-weight:700;color:var(--smp-text);text-align:end}
    .abc-pct{color:var(--smp-muted);text-align:end}
    .rec-list{display:grid;gap:8px}
    .rec-card{padding:11px 13px;border:1px solid var(--smp-border);border-radius:var(--smp-radius-sm);background:var(--smp-surface);display:grid;gap:6px}
    .rec-card.prio-high{border-inline-start:4px solid var(--smp-danger)}
    .rec-card.prio-medium{border-inline-start:4px solid var(--smp-warning)}
    .rec-card.prio-low{border-inline-start:4px solid var(--smp-success)}
    .rec-top{display:flex;align-items:center;justify-content:space-between;gap:8px}
    .rec-prio-text{font-size:.66rem;font-weight:700;color:var(--smp-muted);letter-spacing:.05em}
    .rec-body strong{font-size:.84rem;color:var(--smp-text)}
    .rec-body p{margin:2px 0 0;font-size:.76rem;color:var(--smp-muted)}
    .rec-actions{display:flex;gap:8px;flex-wrap:wrap}
    .num{text-align:end}.center{text-align:center}.strong{font-weight:800}.mono{font-variant-numeric:tabular-nums}.ellipsis{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.text-danger{color:var(--smp-danger)}
    :host-context(html[dir="rtl"]) .crm-page{direction:rtl}
    @media(max-width:1200px){.kpi-grid{grid-template-columns:repeat(3,minmax(0,1fr))}}
    @media(max-width:980px){.two-col,.two-col-bottom,.fin-grid{grid-template-columns:1fr}.kpi-grid{grid-template-columns:repeat(2,minmax(0,1fr))}}
    @media(max-width:600px){.kpi-grid{grid-template-columns:1fr}.chart-bars{grid-template-columns:repeat(3,minmax(0,1fr))}}
  `],
})
export class AdminCrmDashboardPage {
  private readonly repo = inject(CrmRepository);
  private readonly http = inject(HttpClient);
  private readonly api = inject(ApiUrlService);
  private readonly translate = inject(TranslateService);
  private readonly destroyRef = inject(DestroyRef);
  readonly currencySvc = inject(CurrencyService);

  readonly PERIODS: readonly PeriodDays[] = [30, 90, 365];
  readonly selectedPeriod = signal<PeriodDays>(90);
  readonly dashboard = signal<CrmDashboardDTO | null>(null);
  readonly loading = signal(true);
  readonly loadError = signal(false);
  readonly healthStub = signal(false);

  readonly isPreviewStub = computed(
    () => this.healthStub() || this.dashboard()?.dataSource === 'IN_MEMORY_STUB',
  );

  readonly periodLabel = computed(() => `admin.crm_dashboard.period_${this.selectedPeriod()}`);

  readonly generatedAtHint = computed(() => {
    const raw = this.dashboard()?.generatedAt;
    if (!raw) return this.translate.instant('admin.crm_dashboard.description');
    const dt = new Date(raw);
    const formatted = Number.isNaN(dt.getTime()) ? raw : dt.toLocaleString();
    return `${this.translate.instant('admin.crm_dashboard.updated_at')} : ${formatted}`;
  });

  readonly chartMax = computed(() => {
    const pts: CrmSalesEvolutionPointDTO[] = this.dashboard()?.salesEvolution ?? [];
    const maxVal = pts.reduce((m, p) => Math.max(m, p.salesTtc, p.collectedAmount), 0);
    return maxVal > 0 ? maxVal : 1;
  });

  constructor() {
    this.http
      .get<{ dbStatus?: string }>(this.api.url('/system/health'))
      .pipe(takeUntilDestroyed(this.destroyRef), catchError(() => of(null)))
      .subscribe((health) => {
        if (health?.dbStatus === 'IN_MEMORY_STUB') this.healthStub.set(true);
      });
    this.reload();
  }

  selectPeriod(days: PeriodDays): void {
    if (this.selectedPeriod() === days) return;
    this.selectedPeriod.set(days);
    this.reload();
  }

  reload(): void {
    this.loading.set(true);
    this.loadError.set(false);
    this.repo
      .getDashboard(this.selectedPeriod())
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        catchError(() => {
          this.loadError.set(true);
          return of(null);
        }),
        finalize(() => this.loading.set(false)),
      )
      .subscribe((d) => this.dashboard.set(d));
  }

  activePeriodCount(d: CrmDashboardDTO): number {
    if (d.kpis.activeCustomersPeriod !== undefined) return d.kpis.activeCustomersPeriod;
    return this.selectedPeriod() === 30 ? d.kpis.activeCustomers30d : d.kpis.activeCustomers90d;
  }

  periodRevenue(d: CrmDashboardDTO): number {
    if (d.kpis.revenuePeriod !== undefined) return d.kpis.revenuePeriod;
    return this.selectedPeriod() === 30 ? d.kpis.revenue30d : d.kpis.revenue90d;
  }

  periodAverageTicket(d: CrmDashboardDTO): number {
    return d.kpis.averageTicketPeriod ?? d.kpis.averageTicket90d;
  }

  newPeriodCount(d: CrmDashboardDTO): number {
    return d.kpis.newCustomersPeriod ?? d.kpis.newCustomers90d;
  }

  collectionRate(collected: number, net: number): number {
    if (net <= 0) return 0;
    return Math.min(100, (collected / net) * 100);
  }

  barHeight(value: number): number {
    if (value <= 0) return 2;
    return Math.max(4, Math.min(100, (value / this.chartMax()) * 100));
  }

  deltaLabel(current: number, previous?: number): { text: string; positive: boolean } | null {
    if (previous === undefined || previous <= 0) return null;
    const pct = ((current - previous) / previous) * 100;
    const sign = pct >= 0 ? '+' : '';
    return { text: `${sign}${pct.toFixed(0)}%`, positive: pct >= 0 };
  }

  segmentLabel(seg: string): string {
    const key = `admin.crm_dashboard.rfm_seg.${seg}`;
    const t = this.translate.instant(key);
    return t === key ? seg : t;
  }

  segmentTone(seg: string): 'success' | 'warning' | 'danger' | 'primary' | 'secondary' {
    switch (seg) {
      case 'VIP': return 'warning';
      case 'LOYAL': return 'success';
      case 'REGULAR': return 'primary';
      case 'AT_RISK':
      case 'LOST': return 'danger';
      default: return 'secondary';
    }
  }

  actionLabel(action: string): string {
    const key = `admin.crm_dashboard.actions.${action}`;
    const t = this.translate.instant(key);
    return t === key ? action.replace(/_/g, ' ') : t;
  }

  priorityTone(priority: string): 'danger' | 'warning' | 'success' | 'secondary' {
    switch (priority.toUpperCase()) {
      case 'HIGH': return 'danger';
      case 'MEDIUM': return 'warning';
      case 'LOW': return 'success';
      default: return 'secondary';
    }
  }
}
