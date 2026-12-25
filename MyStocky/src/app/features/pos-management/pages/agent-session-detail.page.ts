import { CommonModule } from '@angular/common';
import { ChangeDetectionStrategy, Component, ChangeDetectorRef, DestroyRef, OnInit, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { catchError, finalize, of } from 'rxjs';
import { TranslateService, TranslatePipe } from '@ngx-translate/core';
import { EmptyStateComponent } from '../../../shared/ui/empty-state.component';
import { ErrorStateComponent } from '../../../shared/ui/error-state.component';
import { KpiCardComponent } from '../../../shared/ui/kpi-card.component';
import { PageHeaderComponent } from '../../../shared/ui/page-header.component';
import { SkeletonListComponent } from '../../../shared/ui/skeleton-list.component';
import { AgentDailySessionRepository } from '../data/agent-daily-session.repository';
import { AgentDailySessionDetail, AgentDailySessionEvent } from '../models/agent-daily-session.model';
import { CurrencyService } from '../../../core/services/currency.service';
import { AuthSessionService } from '../../../core/services/auth-session.service';
import { SmpEnumPipe } from '../../../shared/pipes/smp-enum.pipe';
import { SmpButtonComponent } from '../../../shared/ui/smp-button.component';
import { SmpDocumentActionBarComponent } from '../../../shared/ui/smp-document-action-bar.component';
import { StatusBadgeComponent } from '../../../shared/ui/status-badge.component';

interface SessionDocHistoryItem {
  id: string;
  sessionId: string;
  format: 'PDF' | 'CSV';
  createdAt: string;
  summary: string;
}

type DetailTab = 'summary' | 'invoices' | 'payments' | 'returns' | 'activity' | 'report';

@Component({
  selector: 'app-agent-session-detail-page',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    CommonModule,
    RouterLink,
    TranslatePipe,
    PageHeaderComponent,
    KpiCardComponent,
    EmptyStateComponent,
    ErrorStateComponent,
    SkeletonListComponent,
    SmpEnumPipe,
    SmpButtonComponent,
    SmpDocumentActionBarComponent,
    StatusBadgeComponent,
  ],
  template: `
    <app-page-header class="no-print"
      [eyebrow]="'pos_management.session_detail.eyebrow' | translate"
      [title]="title()"
      [description]="'pos_management.session_detail.description' | translate"
    >
      <a smpButton variant="secondary" size="sm" [routerLink]="backRoute()">{{ 'pos_management.session_detail.back_btn' | translate }}</a>
      <button smpButton variant="secondary" size="sm" type="button" [loading]="loading()" (click)="load()">{{ 'pos_management.session_detail.refresh_btn' | translate }}</button>
    </app-page-header>

    <app-skeleton-list *ngIf="loading()" [rows]="6" />
    <div class="smp-card" *ngIf="error()">
      <app-error-state [title]="'error.default_title' | translate" [description]="error() ?? ''" [retryLabel]="'error.retry_btn' | translate" (retry)="load()" />
    </div>

    <ng-container *ngIf="!loading() && detail() as data">
      <!-- Provenance & Legacy Disclosure -->
      <section class="legacy-banner" *ngIf="data.session?.legacySnapshot" role="note">
        <strong>{{ 'pos_management.session_detail.legacy_title' | translate }}</strong>
        <p>{{ 'pos_management.session_detail.legacy_desc' | translate }}</p>
      </section>

      <!-- Cash variance or auto-close review alert -->
      <section class="review-banner" *ngIf="data.session?.autoClosed || data.session?.cashStatus === 'SHORTAGE' || data.session?.cashStatus === 'SURPLUS'" role="alert">
        <strong>{{ 'pos_management.session_detail.review.alert_title' | translate }}</strong>
        <p>
          <span *ngIf="data.session?.autoClosed">{{ 'pos_management.session_detail.review.auto_closed_msg' | translate }} </span>
          <span *ngIf="data.session?.cashStatus === 'SHORTAGE'">{{ 'pos_management.session_detail.review.shortage_msg' | translate:{ amount: money(data.session?.cashDifference) } }} </span>
          <span *ngIf="data.session?.cashStatus === 'SURPLUS'">{{ 'pos_management.session_detail.review.surplus_msg' | translate:{ amount: money(data.session?.cashDifference) } }} </span>
        </p>
      </section>

      <!-- Closing Report Documents Bar -->
      <app-smp-document-action-bar
        class="no-print docs-bar-wrap"
        [label]="'pos_management.session_detail.docs_pill' | translate"
        [reference]="data.session?.id || ''"
        [statusLabel]="statusLabel(data.session?.status)"
        [statusTone]="data.session?.status === 'OPEN' ? 'success' : data.session?.cashStatus === 'SHORTAGE' ? 'danger' : 'secondary'"
        [hint]="'pos_management.session_detail.docs_desc' | translate:{ id: data.session?.id || '' }"
      >
        <button smpButton variant="primary" size="sm" type="button" [disabled]="exporting()" [loading]="exporting()" (click)="exportReport('PDF')">
          {{ 'pos_management.session_detail.export_pdf' | translate }}
        </button>
        <button smpButton variant="secondary" size="sm" type="button" [disabled]="exporting()" (click)="exportReport('CSV')">
          {{ 'pos_management.session_detail.export_csv' | translate }}
        </button>
        <button smpButton variant="secondary" size="sm" type="button" (click)="printSession()">
          {{ 'pos_management.session_detail.print_btn' | translate }}
        </button>
      </app-smp-document-action-bar>

      <p class="export-error no-print" *ngIf="exportError()" role="alert">{{ exportError() }}</p>

      <!-- KPI Summary -->
      <section class="kpi-row">
        <app-kpi-card
          [label]="'pos_management.session_detail.kpi_invoices' | translate"
          [value]="data.session?.legacySnapshot && data.session?.salesInvoiceCount == null ? 'N/D' : number(data.session?.salesInvoiceCount)"
          [hint]="'pos_management.session_detail.kpi_invoices_hint' | translate"
          trend="jour" tone="primary" />
        <app-kpi-card
          [label]="'pos_management.session_detail.kpi_collected' | translate"
          [value]="moneyOrNd(data.session?.totalRevenue, data.session?.legacySnapshot)"
          [hint]="'pos_management.session_detail.kpi_collected_hint' | translate"
          trend="cash" tone="success" />
        <app-kpi-card
          [label]="'pos_management.session_detail.kpi_remaining' | translate"
          [value]="moneyOrNd(data.session?.remainingToCollect, data.session?.legacySnapshot)"
          [hint]="'pos_management.session_detail.kpi_remaining_hint' | translate"
          trend="reste" tone="warning" />
        <app-kpi-card
          [label]="'pos_management.session_detail.kpi_presence' | translate"
          [value]="presenceLabel(data.session)"
          [hint]="data.session?.autoClosed ? ('pos_management.session_detail.kpi_presence_hint' | translate) : ('pos_management.session_detail.kpi_presence_hint_default' | translate)"
          trend="audit" tone="violet" />
      </section>

      <!-- Tab Navigation -->
      <nav class="detail-tabs no-print" role="tablist">
        <button type="button" role="tab" class="tab-btn" [class.active]="activeTab() === 'summary'" (click)="activeTab.set('summary')">
          {{ 'pos_management.session_detail.tabs.summary' | translate }}
        </button>
        <button type="button" role="tab" class="tab-btn" [class.active]="activeTab() === 'invoices'" (click)="activeTab.set('invoices')">
          {{ 'pos_management.session_detail.tabs.invoices' | translate }} <span class="tab-count tabular">{{ data.invoices?.totalElements || 0 }}</span>
        </button>
        <button type="button" role="tab" class="tab-btn" [class.active]="activeTab() === 'payments'" (click)="activeTab.set('payments')">
          {{ 'pos_management.session_detail.tabs.payments' | translate }} <span class="tab-count tabular">{{ data.payments?.totalElements || 0 }}</span>
        </button>
        <button type="button" role="tab" class="tab-btn" [class.active]="activeTab() === 'returns'" (click)="activeTab.set('returns')">
          {{ 'pos_management.session_detail.tabs.returns' | translate }} <span class="tab-count tabular">{{ data.returns?.totalElements || 0 }}</span>
        </button>
        <button type="button" role="tab" class="tab-btn" [class.active]="activeTab() === 'activity'" (click)="activeTab.set('activity')">
          {{ 'pos_management.session_detail.tabs.activity' | translate }} <span class="tab-count tabular">{{ (data.activity?.totalElements || 0) }}</span>
        </button>
        <button type="button" role="tab" class="tab-btn" [class.active]="activeTab() === 'report'" (click)="activeTab.set('report')">
          {{ 'pos_management.session_detail.tabs.report' | translate }}
        </button>
      </nav>

      <!-- SUMMARY TAB -->
      <section class="summary-grid" *ngIf="activeTab() === 'summary'">
        <article class="smp-card">
          <div class="card-head-row">
            <h3>{{ data.session?.agentName || data.session?.agentId || 'Agent' }}</h3>
            <app-status-badge
              [label]="statusLabel(data.session?.status)"
              [tone]="data.session?.status === 'OPEN' ? 'success' : data.session?.status === 'CANCELLED' ? 'danger' : 'secondary'"
            />
          </div>
          <div class="info-grid">
            <div><span>{{ 'pos_management.session_detail.review.agent_id_label' | translate }}</span><strong class="tabular">{{ data.session?.agentId || '-' }}</strong></div>
            <div><span>{{ 'pos_management.session_detail.label_date' | translate }}</span><strong class="tabular">{{ data.session?.sessionDate || '-' }}</strong></div>
            <div><span>{{ 'pos_management.session_detail.label_presence' | translate }}</span><strong>{{ presenceLabel(data.session) }}</strong></div>
            <div><span>{{ 'pos_management.session_detail.label_cycle' | translate }}</span><strong>{{ statusLabel(data.session?.status) }}</strong></div>
            <div><span>{{ 'pos_management.session_detail.label_start' | translate }}</span><strong class="tabular">{{ dateTime(data.session?.openedAt) }}</strong></div>
            <div><span>{{ 'pos_management.session_detail.label_end' | translate }}</span><strong class="tabular">{{ dateTime(data.session?.closedAt) }}</strong></div>
            <div><span>{{ 'pos_management.session_detail.review.duration_label' | translate }}</span><strong class="tabular">{{ durationLabel(data.durationMinutes || data.session?.durationMinutes) }}</strong></div>
            <div><span>{{ 'pos_management.session_detail.label_auto_close' | translate }}</span><strong>{{ data.session?.autoClosed ? ('pos_management.session_detail.yes' | translate) : ('pos_management.session_detail.no' | translate) }}</strong></div>
          </div>
          <p class="close-note" *ngIf="data.session?.closeNote">
            <strong>{{ 'pos_management.session_detail.note_prefix' | translate }}</strong> {{ data.session?.closeNote }}
          </p>
        </article>

        <article class="smp-card">
          <h3>{{ 'pos_management.session_detail.activity_title' | translate }}</h3>
          <div class="info-grid">
            <div><span>{{ 'pos_management.session_detail.label_first_activity' | translate }}</span><strong class="tabular">{{ dateTime(data.firstActivityAt) }}</strong></div>
            <div><span>{{ 'pos_management.session_detail.label_last_activity' | translate }}</span><strong class="tabular">{{ dateTime(data.lastActivityAt) }}</strong></div>
            <div><span>{{ 'pos_management.session_detail.label_total_sold' | translate }}</span><strong class="tabular">{{ moneyOrNd(data.session?.totalSalesAmount ?? data.totalSold, data.session?.legacySnapshot) }}</strong></div>
            <div><span>{{ 'pos_management.session_detail.label_total_collected' | translate }}</span><strong class="tabular">{{ moneyOrNd(data.session?.totalRevenue ?? data.totalCollected, data.session?.legacySnapshot) }}</strong></div>
            <div><span>{{ 'pos_management.session_detail.label_transfers' | translate }}</span><strong class="tabular">{{ number(data.session?.stockTransferCount) }}</strong></div>
            <div><span>{{ 'pos_management.session_detail.label_returns' | translate }}</span><strong class="tabular">{{ number(data.session?.returnCount) }}</strong></div>
            <div *ngIf="data.session?.declaredCash !== undefined">
              <span>{{ 'pos_management.session_detail.review.declared_cash_label' | translate }}</span>
              <strong class="tabular">{{ money(data.session?.declaredCash) }}</strong>
            </div>
            <div>
              <span>{{ 'pos_management.session_detail.review.provenance_label' | translate }}</span>
              <strong>{{ (data.session?.legacySnapshot ? 'pos_management.session_detail.review.provenance_legacy' : 'pos_management.session_detail.review.provenance_memory') | translate }}</strong>
            </div>
          </div>
          <p class="deferred-note" role="note">{{ 'pos_management.session_detail.review.reconciliation_deferred' | translate }}</p>
        </article>
      </section>

      <!-- INVOICES TAB -->
      <section class="smp-card list-card" *ngIf="activeTab() === 'invoices'">
        <div class="section-head">
          <h3>{{ 'pos_management.session_detail.section_invoices' | translate }}</h3>
          <small class="tabular">{{ data.invoices?.totalElements || 0 }} {{ 'pos_management.session_detail.elements_suffix' | translate }}</small>
        </div>
        <div class="mini-table" *ngIf="data.invoices?.content?.length; else noInvoices">
          <div class="mini-row" *ngFor="let invoice of data.invoices?.content; trackBy: trackByIndex">
            <div>
              <a class="row-link" *ngIf="invoice.id; else rawInv" [routerLink]="['/app/invoices/sale', invoice.id]">
                <strong>{{ invoice.numeroFacture || invoice.id }}</strong>
              </a>
              <ng-template #rawInv><strong>{{ invoice.numeroFacture || invoice.id }}</strong></ng-template>
              <small>
                {{ invoice.type | smpEnum:'invoice_type' }} · {{ invoice.statut | smpEnum:'invoice_status' }}
                <ng-container *ngIf="invoice.origin"> · {{ invoice.origin }}</ng-container>
                <ng-container *ngIf="invoice.statut === 'PAYEE' && invoice.id">
                  · <a class="inline-doc-link no-print" routerLink="/app/invoices/receipts">{{ 'pos_management.session_detail.open_receipt' | translate }}</a>
                </ng-container>
              </small>
            </div>
            <b class="tabular">{{ money(invoice.montantTTC) }}</b>
          </div>
        </div>
        <ng-template #noInvoices><app-empty-state icon="FA" [title]="'pos_management.session_detail.empty_invoices' | translate" [description]="'pos_management.session_detail.empty_invoices_desc' | translate" /></ng-template>
      </section>

      <!-- PAYMENTS TAB -->
      <section class="smp-card list-card" *ngIf="activeTab() === 'payments'">
        <div class="section-head">
          <h3>{{ 'pos_management.session_detail.section_payments' | translate }}</h3>
          <small class="tabular">{{ data.payments?.totalElements || 0 }} {{ 'pos_management.session_detail.elements_suffix' | translate }}</small>
        </div>
        <div class="mini-table" *ngIf="data.payments?.content?.length; else noPayments">
          <div class="mini-row" *ngFor="let payment of data.payments?.content; trackBy: trackByIndex">
            <div>
              <strong>{{ payment.numeroFacture || payment.invoiceId }}</strong>
              <small>{{ payment.modePaiement }} · {{ dateTime(payment.datePaiement) }}</small>
            </div>
            <b class="tabular">{{ money(payment.montant) }}</b>
          </div>
        </div>
        <ng-template #noPayments><app-empty-state icon="PAY" [title]="'pos_management.session_detail.empty_payments' | translate" [description]="'pos_management.session_detail.empty_payments_desc' | translate" /></ng-template>
      </section>

      <!-- RETURNS TAB -->
      <section class="smp-card list-card" *ngIf="activeTab() === 'returns'">
        <div class="section-head">
          <h3>{{ 'pos_management.session_detail.section_returns' | translate }}</h3>
          <small class="tabular">{{ data.returns?.totalElements || 0 }} {{ 'pos_management.session_detail.elements_suffix' | translate }}</small>
        </div>
        <div class="mini-table" *ngIf="data.returns?.content?.length; else noReturns">
          <div class="mini-row" *ngFor="let item of data.returns?.content; trackBy: trackByIndex">
            <div>
              <strong>{{ item.nomProduit || item.produitId }}</strong>
              <small>{{ item.numeroFacture }} · {{ number(item.quantite) }} {{ item.unite }}</small>
            </div>
            <b>{{ item.actif === false ? ('pos_management.session_detail.cancelled_label' | translate) : ('pos_management.session_detail.active_label' | translate) }}</b>
          </div>
        </div>
        <ng-template #noReturns><app-empty-state icon="RET" [title]="'pos_management.session_detail.empty_returns' | translate" [description]="'pos_management.session_detail.empty_returns_desc' | translate" /></ng-template>
      </section>

      <!-- ACTIVITY & AUDIT TAB -->
      <section class="smp-card list-card" *ngIf="activeTab() === 'activity'">
        <div class="section-head">
          <h3>{{ 'pos_management.session_detail.review.audit_section_title' | translate }}</h3>
          <small class="tabular">{{ auditEvents(data).length }} {{ 'pos_management.session_detail.events_suffix' | translate }}</small>
        </div>
        <div class="timeline" *ngIf="auditEvents(data).length; else noActivity">
          <div class="event" *ngFor="let event of auditEvents(data); trackBy: trackByIndex">
            <b class="tabular">{{ time(event.timestamp) }}</b>
            <div>
              <strong>{{ event.label || event.eventType }}</strong>
              <small>{{ event.details || event.entityType || '-' }}</small>
            </div>
            <span class="tabular" *ngIf="event.amount">{{ money(event.amount) }}</span>
          </div>
        </div>
        <ng-template #noActivity><app-empty-state icon="LOG" [title]="'pos_management.session_detail.empty_journal' | translate" [description]="'pos_management.session_detail.review.audit_empty' | translate" /></ng-template>
      </section>

      <!-- REPORT & DOCUMENTS TAB (print-ready preview matching invoice/receipt conventions) -->
      <section class="report-sheet-grid" *ngIf="activeTab() === 'report'">
        <article class="smp-card report-preview">
          <header class="report-head">
            <div>
              <h2>{{ 'pos_management.session_detail.review.report_preview_title' | translate }}</h2>
              <p>{{ 'pos_management.session_detail.review.report_preview_subtitle' | translate }}</p>
            </div>
            <div class="report-meta tabular">
              <strong>{{ data.session?.id }}</strong>
              <span>{{ data.session?.sessionDate || '-' }}</span>
            </div>
          </header>

          <div class="report-kpis">
            <div><span>{{ 'pos_management.session_detail.kpi_invoices' | translate }}</span><strong class="tabular">{{ data.session?.legacySnapshot && data.session?.salesInvoiceCount == null ? 'N/D' : number(data.session?.salesInvoiceCount) }}</strong></div>
            <div><span>{{ 'pos_management.session_detail.label_total_sold' | translate }}</span><strong class="tabular">{{ moneyOrNd(data.session?.totalSalesAmount ?? data.totalSold, data.session?.legacySnapshot) }}</strong></div>
            <div><span>{{ 'pos_management.session_detail.label_total_collected' | translate }}</span><strong class="tabular">{{ moneyOrNd(data.session?.totalRevenue ?? data.totalCollected, data.session?.legacySnapshot) }}</strong></div>
            <div><span>{{ 'pos_management.session_detail.kpi_remaining' | translate }}</span><strong class="tabular">{{ moneyOrNd(data.session?.remainingToCollect, data.session?.legacySnapshot) }}</strong></div>
          </div>

          <div class="report-meta-lines">
            <div><span>{{ 'pos_management.session_detail.review.agent_id_label' | translate }}</span><strong>{{ data.session?.agentName }} ({{ data.session?.agentId }})</strong></div>
            <div><span>{{ 'pos_management.session_detail.label_start' | translate }}</span><strong class="tabular">{{ dateTime(data.session?.openedAt) }}</strong></div>
            <div><span>{{ 'pos_management.session_detail.label_end' | translate }}</span><strong class="tabular">{{ dateTime(data.session?.closedAt) }}</strong></div>
            <div><span>{{ 'pos_management.session_detail.review.declared_cash_label' | translate }}</span><strong class="tabular">{{ data.session?.declaredCash !== undefined ? money(data.session?.declaredCash) : 'N/D' }}</strong></div>
            <div *ngIf="data.session?.closeNote"><span>{{ 'pos_management.session_detail.note_prefix' | translate }}</span><strong>{{ data.session?.closeNote }}</strong></div>
            <div><span>{{ 'pos_management.session_detail.review.provenance_label' | translate }}</span><strong>{{ (data.session?.legacySnapshot ? 'pos_management.session_detail.review.provenance_legacy' : 'pos_management.session_detail.review.provenance_memory') | translate }}</strong></div>
          </div>

          <div class="report-actions no-print">
            <button smpButton variant="primary" size="sm" type="button" [disabled]="exporting()" [loading]="exporting()" (click)="exportReport('PDF')">
              {{ 'pos_management.session_detail.export_pdf' | translate }}
            </button>
            <button smpButton variant="secondary" size="sm" type="button" [disabled]="exporting()" (click)="exportReport('CSV')">
              {{ 'pos_management.session_detail.export_csv' | translate }}
            </button>
            <button smpButton variant="secondary" size="sm" type="button" (click)="printSession()">
              {{ 'pos_management.session_detail.print_btn' | translate }}
            </button>
          </div>
        </article>

        <article class="smp-card doc-history-card no-print" *ngIf="docHistory().length">
          <div class="section-head">
            <h3>{{ 'pos_management.session_detail.docs_history_title' | translate }}</h3>
            <small class="tabular">{{ docHistory().length }} {{ 'pos_management.session_detail.elements_suffix' | translate }}</small>
          </div>
          <div class="mini-table">
            <div class="mini-row" *ngFor="let item of docHistory(); trackBy: trackByIndex">
              <div>
                <strong>{{ 'pos_management.session_detail.docs_title' | translate }} ({{ item.format }})</strong>
                <small>{{ item.createdAt | date:'short' }} · {{ item.summary }}</small>
              </div>
              <button smpButton variant="secondary" size="sm" type="button" [disabled]="exporting()" (click)="exportReport(item.format)">
                {{ item.format }}
              </button>
            </div>
          </div>
        </article>
      </section>
    </ng-container>
  `,
  styles: [`
    .legacy-banner{margin-bottom:14px;padding:12px 16px;border:1px solid var(--smp-warning);border-radius:10px;background:var(--smp-warning-soft);color:var(--smp-text);display:grid;gap:4px}
    .legacy-banner strong{color:var(--smp-warning);font-weight:700}
    .legacy-banner p{margin:0;color:var(--smp-text);font-size:var(--smp-text-sm)}
    .review-banner{margin-bottom:14px;padding:12px 16px;border:1px solid var(--smp-danger);border-radius:10px;background:var(--smp-danger-soft);color:var(--smp-text);display:grid;gap:4px}
    .review-banner strong{color:var(--smp-danger);font-weight:700}
    .review-banner p{margin:0;color:var(--smp-text);font-size:var(--smp-text-sm)}
    .docs-bar-wrap{margin-bottom:14px}
    .export-error{margin:0 0 14px;padding:10px 14px;border-radius:8px;background:var(--smp-danger-soft);color:var(--smp-danger);font-weight:600}
    .kpi-row{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:14px;margin-bottom:14px}
    .detail-tabs{display:flex;flex-wrap:wrap;gap:6px;border-bottom:1px solid var(--smp-border);margin-bottom:14px}
    .tab-btn{display:inline-flex;align-items:center;gap:6px;border:0;border-bottom:2px solid transparent;background:transparent;color:var(--smp-muted);padding:10px 12px;font:inherit;font-size:.86rem;font-weight:600;cursor:pointer;margin-bottom:-1px}
    .tab-btn:hover{color:var(--smp-text)}
    .tab-btn.active{color:var(--smp-primary);border-bottom-color:var(--smp-primary)}
    .tab-count{font-size:.75rem;color:var(--smp-text-secondary);background:var(--smp-muted-soft);padding:1px 6px;border-radius:6px}
    .tab-btn.active .tab-count{background:var(--smp-primary-soft);color:var(--smp-primary)}
    .summary-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:var(--smp-space-4);margin-bottom:16px}
    .card-head-row{display:flex;align-items:center;justify-content:space-between;gap:10px;margin-bottom:10px}
    .card-head-row h3{margin:0}
    .smp-card{padding:16px}
    h3{margin:0 0 12px;letter-spacing:-.02em;font-weight:700}
    p,small{color:var(--smp-muted);margin:0;line-height:1.5}
    .close-note{margin-top:10px;padding:10px 12px;border-radius:8px;background:var(--smp-surface-soft);border:1px solid var(--smp-border);color:var(--smp-text);font-size:.84rem}
    .deferred-note{margin-top:10px;padding:9px 12px;border-radius:8px;border:1px dashed var(--smp-border-strong);color:var(--smp-text-secondary);font-size:.78rem}
    .info-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px}
    .info-grid div{border:1px solid var(--smp-border);border-radius:10px;background:var(--smp-surface-soft);padding:10px;display:grid;gap:4px}
    .info-grid span{color:var(--smp-muted);font-size:var(--smp-text-xs);font-weight:600}
    .info-grid strong{font-weight:600;font-size:.86rem}
    .section-head{display:flex;justify-content:space-between;align-items:center;gap:12px;margin-bottom:12px}
    .section-head h3{margin:0}
    .mini-table,.timeline{display:grid;gap:8px}
    .mini-row,.event{display:grid;grid-template-columns:1fr auto;gap:10px;align-items:center;border:1px solid var(--smp-border);border-radius:10px;background:var(--smp-surface-soft);padding:10px 12px}
    .event{grid-template-columns:72px 1fr auto}
    .event>b{color:var(--smp-role-accent,var(--smp-primary));font-weight:700}
    .mini-row strong,.event strong{display:block;font-weight:600;color:var(--smp-text)}
    .row-link,.inline-doc-link{color:var(--smp-primary);text-decoration:none}
    .row-link:hover,.inline-doc-link:hover{text-decoration:underline}
    .mini-row b,.event span{font-weight:700;color:var(--smp-success)}
    .report-sheet-grid{display:grid;gap:14px}
    .report-preview{display:grid;gap:14px;border:1px solid var(--smp-border-strong)}
    .report-head{display:flex;flex-wrap:wrap;justify-content:space-between;align-items:flex-start;gap:12px;padding-bottom:12px;border-bottom:1px solid var(--smp-border)}
    .report-head h2{margin:0;font-size:1.15rem;font-weight:700}
    .report-meta{display:grid;text-align:end;gap:2px}
    .report-meta strong{font-size:.95rem;color:var(--smp-text)}
    .report-meta span{font-size:.78rem;color:var(--smp-muted)}
    .report-kpis{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:10px}
    .report-kpis div{display:grid;gap:3px;padding:12px;border-radius:10px;background:var(--smp-surface-soft);border:1px solid var(--smp-border)}
    .report-kpis span{font-size:.74rem;color:var(--smp-muted);font-weight:600}
    .report-kpis strong{font-size:1.05rem;color:var(--smp-text)}
    .report-meta-lines{display:grid;gap:8px}
    .report-meta-lines div{display:flex;justify-content:space-between;gap:12px;padding:8px 0;border-bottom:1px solid var(--smp-border-soft);font-size:.86rem}
    .report-meta-lines span{color:var(--smp-muted)}
    .report-actions{display:flex;flex-wrap:wrap;gap:8px;justify-content:flex-end}
    .tabular{font-variant-numeric:tabular-nums}
    @media print{.no-print{display:none !important}.smp-card{border:1px solid #d0d7de;box-shadow:none}}
    @media(max-width:1000px){.kpi-row,.summary-grid,.report-kpis{grid-template-columns:1fr}.info-grid{grid-template-columns:1fr}.event{grid-template-columns:1fr}}
  `],
})
export class AgentSessionDetailPage implements OnInit {
  readonly trackByIndex = (i: number) => i;
  private readonly route = inject(ActivatedRoute);
  private readonly repository = inject(AgentDailySessionRepository);
  private readonly translate = inject(TranslateService);
  private readonly authSession = inject(AuthSessionService);
  private readonly cdr = inject(ChangeDetectorRef);
  private readonly destroyRef = inject(DestroyRef);
  readonly currencySvc = inject(CurrencyService);

  readonly activeTab = signal<DetailTab>('summary');
  readonly detail = signal<AgentDailySessionDetail | null>(null);
  readonly loading = signal(false);
  readonly exporting = signal(false);
  readonly error = signal<string | null>(null);
  readonly exportError = signal<string | null>(null);
  readonly docHistory = signal<SessionDocHistoryItem[]>([]);

  backRoute(): string {
    return this.authSession.role() === 'ADMIN' ? '/app/agent-sessions' : '/app/sessions';
  }

  ngOnInit(): void {
    this.translate.onLangChange.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => this.cdr.detectChanges());
    this.load();
  }

  load(): void {
    const sessionId = this.route.snapshot.paramMap.get('sessionId') || '';
    if (!sessionId) {
      this.error.set(this.translate.instant('pos_management.session_detail.error_not_found'));
      return;
    }
    this.docHistory.set(this.readDocHistory(sessionId));
    this.loading.set(true);
    this.error.set(null);
    this.exportError.set(null);
    const req$ = this.authSession.role() === 'ADMIN'
      ? this.repository.getSessionDetail(sessionId, 0, 20)
      : this.repository.getAgentSessionDetail(sessionId, 0, 20);
    req$
      .pipe(
        catchError((err) => {
          this.error.set(err?.error?.message || this.translate.instant('pos_management.session_detail.error_loading'));
          return of(null);
        }),
        finalize(() => this.loading.set(false)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((detail) => {
        this.detail.set(detail);
      });
  }

  auditEvents(data: AgentDailySessionDetail): AgentDailySessionEvent[] {
    const ext = (data as AgentDailySessionDetail & { auditEvents?: AgentDailySessionEvent[] }).auditEvents;
    if (Array.isArray(ext) && ext.length) return ext;
    return data.activity?.content ?? [];
  }

  exportReport(format: 'PDF' | 'CSV'): void {
    const session = this.detail()?.session;
    const sessionId = session?.id || this.route.snapshot.paramMap.get('sessionId') || '';
    if (!sessionId || this.exporting()) return;
    this.exporting.set(true);
    this.exportError.set(null);
    this.repository.downloadSessionReport(sessionId, format).pipe(
      finalize(() => this.exporting.set(false)),
      takeUntilDestroyed(this.destroyRef),
    ).subscribe({
      next: (blob) => {
        const ext = format.toLowerCase();
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `rapport-session-${sessionId}.${ext}`;
        a.click();
        URL.revokeObjectURL(url);
        this.recordDocHistory(
          sessionId,
          format,
          session?.legacySnapshot
            ? this.translate.instant('pos_management.session_detail.review.legacy_doc_summary')
            : (session?.sessionDate || sessionId),
        );
      },
      error: (err) => {
        this.exportError.set(err?.error?.message || this.translate.instant('pos_management.session_detail.export_error'));
      },
    });
  }

  printSession(): void {
    this.activeTab.set('report');
    window.setTimeout(() => window.print(), 80);
  }

  title(): string {
    const session = this.detail()?.session;
    return session
      ? this.translate.instant('pos_management.session_detail.title_format', { agent: session.agentName || session.agentId || 'agent' })
      : this.translate.instant('pos_management.session_detail.title_default');
  }

  number(value?: number): string {
    return Number(value ?? 0).toLocaleString(this.currencySvc.locale(), { maximumFractionDigits: 0 });
  }

  money(value?: number): string {
    return this.currencySvc.format(value);
  }

  moneyOrNd(value?: number, legacy?: boolean): string {
    if (legacy && value == null) return 'N/D';
    return this.currencySvc.format(value);
  }

  durationLabel(minutes?: number | null): string {
    const m = Math.max(0, Number(minutes ?? 0));
    const h = Math.floor(m / 60);
    const rest = m % 60;
    return h > 0 ? `${h}h ${rest}m` : `${rest}m`;
  }

  dateTime(value?: string | null): string {
    return value ? new Date(value).toLocaleString(this.currencySvc.locale(), { dateStyle: 'short', timeStyle: 'short' }) : '-';
  }

  time(value?: string | null): string {
    return value ? new Date(value).toLocaleTimeString(this.currencySvc.locale(), { hour: '2-digit', minute: '2-digit' }) : '-';
  }

  presenceLabel(session?: AgentDailySessionDetail['session']): string {
    const presence = (session?.presenceStatus || (session?.status === 'OPEN' ? 'PRESENT' : 'ABSENT')).toUpperCase();
    if (presence === 'PRESENT' && session?.autoClosed) {
      return this.translate.instant('pos_management.session_detail.presence_auto_closed');
    }
    const key = `pos_management.session_detail.presence_${presence.toLowerCase()}`;
    if (presence === 'PRESENT' || presence === 'ABSENT' || presence === 'SUSPENDED' || presence === 'DISABLED') {
      return this.translate.instant(key);
    }
    return this.translate.instant('pos_management.session_detail.presence_unknown');
  }

  statusLabel(status?: string): string {
    const key = `pos_management.session_detail.status_${(status || '').toLowerCase()}`;
    return this.translate.instant(key);
  }

  private historyKey(sessionId: string): string {
    return `smp_session_docs_${sessionId}`;
  }

  private readDocHistory(sessionId: string): SessionDocHistoryItem[] {
    try {
      const raw = localStorage.getItem(this.historyKey(sessionId));
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }

  private recordDocHistory(sessionId: string, format: 'PDF' | 'CSV', summary: string): void {
    const item: SessionDocHistoryItem = {
      id: `${Date.now()}`,
      sessionId,
      format,
      createdAt: new Date().toISOString(),
      summary,
    };
    const next = [item, ...this.docHistory()].slice(0, 15);
    this.docHistory.set(next);
    try { localStorage.setItem(this.historyKey(sessionId), JSON.stringify(next)); } catch { /* ignore */ }
  }
}
