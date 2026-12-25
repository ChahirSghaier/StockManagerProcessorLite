import { CommonModule } from '@angular/common';
import { ChangeDetectionStrategy, ChangeDetectorRef, Component, DestroyRef, OnInit, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';
import { AuthSessionService } from '../../../core/services/auth-session.service';
import { ToastService } from '../../../core/services/toast.service';
import { BusinessSearchToolbarComponent } from '../../../shared/business-search/business-search-toolbar.component';
import { BusinessContextFilterComponent } from '../../../shared/ui/business-context-filter.component';
import { EmptyStateComponent } from '../../../shared/ui/empty-state.component';
import { ErrorStateComponent } from '../../../shared/ui/error-state.component';
import { PageHeaderComponent } from '../../../shared/ui/page-header.component';
import { SkeletonListComponent } from '../../../shared/ui/skeleton-list.component';
import { ConfirmModalComponent } from '../../../shared/ui/confirm-modal.component';
import { SmpPaginationComponent } from '../../../shared/ui/smp-pagination.component';
import { SmpButtonComponent } from '../../../shared/ui/smp-button.component';
import { InvoiceFacadeService } from '../services/invoice-facade.service';
import { InvoiceSummary } from '../models/invoice.model';
import { CurrencyService } from '../../../core/services/currency.service';
import { dateRangeFromPeriod } from '../../stock/utils/stock-utils';
import { getInvoiceStatusTone } from '../utils/payment-status.util';
import { SmpEnumPipe } from '../../../shared/pipes/smp-enum.pipe';
import { SessionContextBannerComponent } from '../components/session-context-banner.component';

@Component({
  selector: 'app-invoice-history-page',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CommonModule, RouterLink, PageHeaderComponent, BusinessSearchToolbarComponent, BusinessContextFilterComponent, EmptyStateComponent, ErrorStateComponent, SkeletonListComponent, ConfirmModalComponent, SmpPaginationComponent, SmpButtonComponent, TranslatePipe, SmpEnumPipe, SessionContextBannerComponent],
  template: `
    <app-page-header
      [eyebrow]="'invoices.history_page.header_eyebrow' | translate"
      [title]="'invoices.history_page.header_title' | translate"
      [description]="'invoices.history_page.header_desc' | translate"
    >
      <a smpButton variant="secondary" routerLink="/app/invoices/sale">{{ 'invoices.history_page.new_sale_btn' | translate }}</a>
      <a smpButton variant="secondary" routerLink="/app/invoices/drafts">{{ 'invoices.drafts.eyebrow' | translate }}</a>
      <a smpButton variant="secondary" *ngIf="isAdmin()" routerLink="/app/invoices/print">{{ 'invoices.history_page.print_btn' | translate }}</a>
      <a smpButton variant="primary" routerLink="/app/invoices/returns">{{ 'invoices.history_page.return_btn' | translate }}</a>
    </app-page-header>

    <app-session-context-banner />

    <div class="smp-card" *ngIf="facade.error() as err">
      <app-error-state [title]="'error.default_title' | translate" [description]="err" [retryLabel]="'error.retry_btn' | translate" (retry)="load(0)" />
    </div>

    <app-business-context-filter
      [title]="'invoices.history_page.filter_title' | translate"
      [description]="'invoices.history_page.filter_desc' | translate"
      [period]="period()"
      [source]="source()"
      (periodChange)="setPeriod($event)"
      (sourceChange)="setSource($event)"
    />

    <section class="history-classifier" [attr.aria-label]="'invoices.history_page.classifier_aria' | translate">
      <button
        type="button"
        *ngFor="let option of focusOptions; trackBy: trackByIndex"
        [class.active]="focus() === option.value"
        (click)="setFocus(option.value)"
      >
        <b>{{ option.short }}</b>
        <span>{{ option.label | translate }}</span>
      </button>
      <button
        type="button"
        *ngFor="let option of originOptions"
        [class.active]="origin() === option.value"
        (click)="setOrigin(option.value)"
      >
        <b>{{ option.short }}</b>
        <span>{{ option.label | translate }}</span>
      </button>
    </section>

    <section class="decision-grid">
      <article class="decision-card">
        <span>{{ 'invoices.history_page.dc_volume' | translate }}</span>
        <strong>{{ money(summary().totalTtc) }}</strong>
        <small>{{ summary().totalCount }} {{ 'invoices.history_page.dc_volume_suffix' | translate }}</small>
      </article>
      <article class="decision-card success">
        <span>{{ 'commercial.invoices.kpi_collected' | translate }}</span>
        <strong>{{ money(summary().totalPaid) }}</strong>
        <small>{{ summary().stockInvoices }} {{ 'invoices.history_page.dc_stock_suffix' | translate }}</small>
      </article>
      <article class="decision-card warning">
        <span>{{ 'invoices.history_page.dc_pending' | translate }}</span>
        <strong>{{ money(summary().remainingAmount) }}</strong>
        <small>{{ summary().pendingPayments }} {{ 'invoices.history_page.dc_pending_suffix' | translate }}</small>
      </article>
      <article class="decision-card violet">
        <span>{{ 'invoices.history_page.dc_returns' | translate }}</span>
        <strong>{{ money(summary().returnedAmount) }}</strong>
        <small>{{ summary().activeReturns }} {{ 'invoices.history_page.dc_returns_suffix' | translate }}</small>
      </article>
    </section>

    <section class="smp-card history-card">
      <div class="section-head">
        <div>
          <span class="smp-pill">{{ 'invoices.history_page.card_pill' | translate }}</span>
          <h3>{{ 'invoices.history_page.card_title' | translate }}</h3>
          <p *ngIf="focus() !== 'all' || source() !== 'all' || period() !== 'all'">
            {{ 'invoices.history_page.context_prefix' | translate }} {{ focusLabel() }} - {{ sourceLabel() }} - {{ periodLabel() }}
          </p>
        </div>
      </div>

      <app-business-search-toolbar
        [searchTerm]="search()"
        [totalElements]="facade.totalElements()"
        [totalPages]="facade.totalPages()"
        [page]="facade.page()"
        [pageSize]="facade.pageSize()"
        [showPagination]="false"
        (searchChange)="onSearch($event)"
      />

      <app-skeleton-list *ngIf="facade.loading()" [rows]="6" />

      <div class="invoice-table" *ngIf="!facade.loading() && facade.invoices().length; else emptyState">
        <div class="row head">
          <span>{{ 'invoices.history_page.col_flow' | translate }}</span>
          <span>{{ 'invoices.history_page.col_invoice' | translate }}</span>
          <span class="hide-md">{{ 'invoices.history_page.col_partner' | translate }}</span>
          <span class="hide-md">{{ 'invoices.history_page.col_payment' | translate }}</span>
          <span>{{ 'invoices.history_page.col_amounts' | translate }}</span>
          <span class="hide-md hide-sm">{{ 'invoices.history_page.col_stock' | translate }}</span>
          <span>{{ 'invoices.history_page.col_actions' | translate }}</span>
        </div>
        <div class="row" *ngFor="let invoice of facade.invoices(); trackBy: trackById">
          <b class="flow-badge sale">
            {{ 'invoices.history_page.flow_out' | translate }}
          </b>
          <div class="ref-stack">
            <strong>{{ invoice.numeroFacture || invoice.id }}</strong>
            <small>
              {{ invoice.dateFacture | date: 'shortDate' }}
              <span aria-hidden="true"> · </span>
              {{ originLabel(invoice) }}
              <a *ngIf="invoice.sessionId" class="inline-session-link" [routerLink]="['/app/sessions', invoice.sessionId]">{{ invoice.sessionId }}</a>
              <ng-container *ngIf="invoice.agentName"> · {{ invoice.agentName }}</ng-container>
            </small>
          </div>
          <span class="partner hide-md">{{ invoice.clientOrSupplier || ('invoices.history_page.counter' | translate) }}</span>
          <div class="payment-status hide-md">
            <span class="badge" *ngIf="invoice.rawStatus" [ngClass]="getInvoiceStatusTone(invoice.rawStatus)">
              {{ invoice.rawStatus | smpEnum:'invoice_status' }}
            </span>
            <small class="num" [class.due]="(invoice.resteAPayer ?? 0) > 0">{{ 'commercial.invoices.remaining_short' | translate }}: {{ money(invoice.resteAPayer) }}</small>
          </div>
          <div class="amounts num">
            <strong>{{ money(invoice.totalTtc) }}</strong>
            <small *ngIf="(invoice.remiseGlobale ?? 0) > 0">{{ 'invoices.detail_page.global_discount' | translate }}: -{{ money(invoice.remiseGlobale) }}</small>
            <small *ngIf="(invoice.remiseGlobale ?? 0) > 0">{{ 'invoices.detail_page.net_to_collect' | translate }}: {{ money(invoice.netAEncaisser) }}</small>
            <small class="paid-line">{{ money(invoice.montantPaye) }} {{ 'invoices.history_page.paid' | translate }}</small>
            <small class="return-line" *ngIf="(invoice.retoursTotalTtc ?? 0) > 0">{{ 'commercial.invoices.returns_short' | translate }}: -{{ money(invoice.retoursTotalTtc) }}</small>
          </div>
          <div class="impacts hide-md hide-sm">
            <b *ngIf="invoice.stockImpacting" class="stock-badge">{{ 'invoices.history_page.stock_badge' | translate }}</b>
            <b *ngIf="invoice.retoursActifsCount && invoice.retoursActifsCount > 0" class="returns-badge">{{ invoice.retoursActifsCount }} {{ 'invoices.history_page.returns_badge' | translate }}</b>
          </div>
          <div class="actions-cell">
            <a [routerLink]="detailRoute(invoice)" smpButton variant="secondary" size="sm">{{ 'invoices.history_page.view_btn' | translate }}</a>
          </div>
        </div>
      </div>

      <app-smp-pagination
        class="history-pagination"
        *ngIf="!facade.loading() && !facade.error()"
        [page]="facade.page()"
        [totalPages]="facade.totalPages()"
        [totalElements]="facade.totalElements()"
        [pageSize]="facade.pageSize()"
        (pageChange)="changePage($event)"
      />

      <app-confirm-modal
        [isOpen]="showDeleteModal()"
        [title]="'invoices.history_page.delete_title' | translate"
        [message]="deleteMessage()"
        tone="danger"
        [confirmLabel]="'invoices.history_page.delete_confirm' | translate"
        [cancelLabel]="'invoices.history_page.delete_cancel' | translate"
        [processing]="deleting()"
        (confirm)="confirmDelete()"
        (cancel)="cancelDelete()"
      />
    </section>

    <ng-template #emptyState>
      <app-empty-state icon="SVG" imgSrc="assets/smp_lite_icons/icon_facture.ico" [title]="'invoices.history_page.empty_title' | translate" [description]="'invoices.history_page.empty_desc' | translate" />
    </ng-template>
  `,
  styles: [
    `
      .history-classifier{display:flex;gap:var(--smp-space-2);flex-wrap:wrap;margin:0 0 12px}.history-classifier button{display:flex;align-items:center;gap:var(--smp-space-2);border:1px solid var(--smp-border);background:var(--smp-surface);color:var(--smp-text);border-radius:999px;padding:8px 11px;font-weight:600;cursor:pointer;box-shadow:var(--smp-shadow-soft)}.history-classifier button.active,.history-classifier button:hover{border-color:var(--smp-primary);background:var(--smp-primary-soft);color:var(--smp-primary)}.history-classifier b{font-size:var(--smp-text-xs);letter-spacing:.04em;font-weight:700}.history-classifier span{font-size:.84rem}.decision-grid{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:14px;margin-bottom:16px}.decision-card{border:1px solid var(--smp-border);border-radius:16px;background:var(--smp-surface);box-shadow:var(--smp-shadow-soft);padding:var(--smp-space-4);display:grid;gap:6px}.decision-card span{color:var(--smp-muted);font-weight:600;font-size:.76rem;text-transform:uppercase;letter-spacing:.04em}.decision-card strong{font-size:var(--smp-text-xl);font-weight:700;font-variant-numeric:tabular-nums;letter-spacing:-.03em}.decision-card small{color:var(--smp-muted);font-weight:500;font-variant-numeric:tabular-nums}.decision-card.warning{border-color:color-mix(in srgb,var(--smp-warning) 28%,var(--smp-border))}.decision-card.success{border-color:color-mix(in srgb,var(--smp-success) 28%,var(--smp-border))}.decision-card.violet{border-color:color-mix(in srgb,#8b5cf6 28%,var(--smp-border))}.history-card{padding:18px;display:grid;gap:14px}.section-head{display:flex;justify-content:space-between;gap:14px;align-items:flex-start}h3{margin:8px 0 0;letter-spacing:-.03em}.section-head small{color:var(--smp-muted);font-weight:600}.invoice-table{display:grid;gap:8px}.row{display:grid;grid-template-columns:72px minmax(170px,1.1fr) minmax(130px,.7fr) minmax(160px,.85fr) minmax(150px,.75fr) minmax(105px,.55fr) auto;gap:14px;align-items:center;padding:13px;border:1px solid var(--smp-border);border-radius:14px;background:var(--smp-surface-soft);transition:transform .16s ease,box-shadow .16s ease}.row:not(.head):hover{transform:translateY(-1px);box-shadow:var(--smp-shadow-soft)}.row.head{background:transparent;color:var(--smp-muted);font-weight:600;text-transform:uppercase;font-size:.72rem;letter-spacing:.04em}:host-context(html[dir="rtl"]) .invoice-table{direction:rtl}:host-context(html[dir="rtl"]) .row{direction:rtl}.flow-badge,.row i{justify-self:start;border-radius:999px;padding:6px 10px;font-style:normal;font-size:.74rem;font-weight:600}.flow-badge{background:var(--smp-primary-soft);color:var(--smp-primary)}.flow-badge.sale{background:var(--smp-success-soft);color:var(--smp-success)}.ref-stack,.amounts,.stock-stack{display:grid;gap:4px;min-width:0}.ref-stack small,.amounts small,.stock-stack small{color:var(--smp-muted);font-size:.78rem;font-weight:500}.inline-session-link{color:var(--smp-primary);font-weight:600;text-decoration:none;font-variant-numeric:tabular-nums}.inline-session-link:hover{text-decoration:underline}.num{font-variant-numeric:tabular-nums}.paid-line{color:var(--smp-success)!important}.return-line{color:var(--smp-warning-deep,var(--smp-warning))!important}.payment-status small.due{color:var(--smp-danger);font-weight:600}.partner{min-width:0;overflow:hidden;text-overflow:ellipsis;font-weight:500}.payment-status{display:flex;flex-direction:column;align-items:flex-start;gap:4px}.payment-status .badge{display:inline-flex;align-items:center;gap:5px;padding:4px 12px;border-radius:999px;font-weight:600;font-size:.78rem;letter-spacing:.01em}.payment-status .badge.neutral{background:var(--smp-surface-soft);color:var(--smp-muted);box-shadow:0 0 0 1px color-mix(in srgb,var(--smp-muted) 18%,transparent)}.payment-status .badge.primary{background:var(--smp-primary-soft);color:var(--smp-primary);box-shadow:0 0 0 1px color-mix(in srgb,var(--smp-primary) 18%,transparent)}.payment-status .badge.success{background:var(--smp-success-soft);color:var(--smp-success);box-shadow:0 0 0 1px color-mix(in srgb,var(--smp-success) 18%,transparent)}.payment-status .badge.warning{background:var(--smp-warning-soft);color:var(--smp-warning);box-shadow:0 0 0 1px color-mix(in srgb,var(--smp-warning) 18%,transparent)}.payment-status .badge.danger{background:var(--smp-danger-soft);color:var(--smp-danger);box-shadow:0 0 0 1px color-mix(in srgb,var(--smp-danger) 18%,transparent)}.impacts{display:flex;flex-wrap:wrap;gap:5px}.stock-badge,.returns-badge{padding:3px 8px;border-radius:6px;font-size:.72rem;font-weight:600}.stock-badge{background:var(--smp-primary-soft);color:var(--smp-primary)}.returns-badge{background:var(--smp-warning-soft);color:var(--smp-warning-deep,var(--smp-warning))}.row-actions{display:flex;gap:var(--smp-space-2);justify-content:flex-end;flex-wrap:wrap}.pager{display:flex;justify-content:flex-end;align-items:center;gap:10px;color:var(--smp-muted);font-weight:600}button:disabled{opacity:.55;cursor:not-allowed}@media(max-width:1180px){.decision-grid{grid-template-columns:repeat(2,minmax(0,1fr))}.row{grid-template-columns:72px minmax(180px,1fr) minmax(150px,.7fr) auto}.row .hide-md{display:none}.row-actions{justify-content:flex-start}}@media(max-width:720px){.decision-grid{grid-template-columns:1fr}.row{grid-template-columns:1fr;gap:8px}.row .hide-sm{display:none}.section-head{display:grid}.pager{justify-content:flex-start;flex-wrap:wrap}}
    `,
  ],
})
export class InvoiceHistoryPage implements OnInit {
  readonly trackByIndex = (i: number) => i;
  readonly trackById = (_: number, item: { id?: string; numeroFacture?: string }) => item.id || item.numeroFacture;
  readonly facade = inject(InvoiceFacadeService);
  private readonly session = inject(AuthSessionService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly translate = inject(TranslateService);
  private readonly toast = inject(ToastService);
  private readonly cdr = inject(ChangeDetectorRef);
  private readonly destroyRef = inject(DestroyRef);
  readonly currencySvc = inject(CurrencyService);
  protected readonly getInvoiceStatusTone = getInvoiceStatusTone;

  constructor() {
    this.translate.onLangChange.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => this.cdr.markForCheck());
  }
  readonly search = signal('');
  readonly isAdmin = computed(() => this.session.role() === 'ADMIN');
  readonly focus = signal('all');
  readonly period = signal('all');
  readonly source = signal('all');
  
  readonly showDeleteModal = signal(false);
  readonly invoiceToDelete = signal<string | null>(null);
  readonly invoiceToDeleteName = signal<string | null>(null);
  readonly deleting = signal(false);

  readonly focusOptions = [
    { value: 'all', label: 'invoices.history_page.focus_all', short: 'ALL' },
    { value: 'sale', label: 'invoices.history_page.focus_sale', short: 'VE' },
    { value: 'returns', label: 'invoices.history_page.focus_returns', short: 'RT' },
    { value: 'pending', label: 'invoices.history_page.focus_pending', short: 'PAY' },
    { value: 'draft', label: 'invoices.history_page.focus_draft', short: 'BR' },
    { value: 'cancelled', label: 'invoices.history_page.focus_cancelled', short: 'AN' },
  ];
  readonly originOptions = [
    { value: 'ALL', label: 'sessions_ui.origin.all', short: 'ORIG' },
    { value: 'SESSION', label: 'sessions_ui.origin.SESSION', short: 'SES' },
    { value: 'OUT_OF_SESSION', label: 'sessions_ui.origin.OUT_OF_SESSION', short: 'HORS' },
    { value: 'LEGACY_UNASSIGNED', label: 'sessions_ui.origin.LEGACY_UNASSIGNED', short: 'HIST' },
  ];
  readonly origin = signal<string>('ALL');

  readonly summary = computed(() => {
    const server = this.facade.summary();
    if (server) {
      return {
        totalCount: server.totalCount,
        totalTtc: server.totalTtc,
        totalPaid: server.totalPaid,
        remainingAmount: server.remainingAmount,
        returnedAmount: server.returnedAmount,
        pendingPayments: server.pendingPayments,
        stockInvoices: server.stockInvoices,
        activeReturns: server.activeReturns,
      };
    }
    const invoices = this.facade.invoices();
    return {
      totalCount: invoices.length,
      totalTtc: invoices.reduce((sum, invoice) => sum + Number(invoice.totalTtc ?? 0), 0),
      totalPaid: invoices.reduce((sum, invoice) => sum + Number(invoice.montantPaye ?? 0), 0),
      remainingAmount: invoices.reduce((sum, invoice) => sum + Number(invoice.resteAPayer ?? 0), 0),
      returnedAmount: invoices.reduce((sum, invoice) => sum + Number(invoice.retoursTotalTtc ?? 0), 0),
      pendingPayments: invoices.filter((invoice) => invoice.paymentStatus !== 'PAYE').length,
      stockInvoices: invoices.filter((invoice) => invoice.stockImpacting !== false && Number(invoice.lignesCount ?? 0) > 0).length,
      activeReturns: invoices.reduce((sum, invoice) => sum + Number(invoice.retoursActifsCount ?? 0), 0),
    };
  });

  originLabel(invoice: InvoiceSummary): string {
    if (invoice.legacyUnassigned) return this.translate.instant('sessions_ui.origin.LEGACY_UNASSIGNED');
    if (invoice.origin === 'SESSION' || invoice.sessionId) return this.translate.instant('sessions_ui.origin.SESSION');
    return this.translate.instant('sessions_ui.origin.OUT_OF_SESSION');
  }

  ngOnInit(): void {
    this.route.queryParamMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((params) => {
      this.focus.set(params.get('focus') || 'all');
      this.period.set(params.get('period') || 'all');
      this.source.set(params.get('source') || 'all');
      this.origin.set(params.get('origin') || 'ALL');
      this.syncQueryAndLoad(0);
    });
  }

  onSearch(term: string): void {
    this.search.set(term);
    this.syncQueryAndLoad(0);
  }

  changePage(page: number): void {
    this.syncQueryAndLoad(page);
  }

  private syncQueryAndLoad(page: number): void {
    const range = dateRangeFromPeriod(this.period());
    const f = this.focus();
    const status = f === 'draft' ? 'EN_ATTENTE' : f === 'cancelled' ? 'ANNULEE' : f === 'pending' ? 'PARTIELLEMENT_PAYEE' : undefined;
    const type = f === 'sale' ? 'VENTE' : undefined;
    this.facade.loadByQuery({
      page,
      pageSize: 10,
      type,
      status,
      search: this.search() || undefined,
      source: this.source() !== 'all' ? this.source() : undefined,
      origin: this.origin() !== 'ALL' ? this.origin() : undefined,
      ...range,
    });
  }

  setOrigin(origin: string): void {
    this.origin.set(origin);
    this.syncQueryAndLoad(0);
  }

  setFocus(focus: string): void {
    this.updateContext({ focus });
  }
  setPeriod(period: string): void {
    this.updateContext({ period });
  }

  setSource(source: string): void {
    this.updateContext({ source });
  }

  load(page: number): void {
    this.syncQueryAndLoad(page);
  }

  promptDeleteInvoice(invoiceId: string, numero?: string): void {
    this.invoiceToDelete.set(invoiceId);
    this.invoiceToDeleteName.set(numero || invoiceId);
    this.showDeleteModal.set(true);
  }

  cancelDelete(): void {
    this.showDeleteModal.set(false);
    this.invoiceToDelete.set(null);
    this.invoiceToDeleteName.set(null);
  }

  deleteMessage(): string {
    return this.translate.instant('invoices.history_page.delete_message', { name: this.invoiceToDeleteName() || '' });
  }

  confirmDelete(): void {
    const id = this.invoiceToDelete();
    if (!id) return;
    this.deleting.set(true);
    this.facade.deleteInvoice(id).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => {
        this.deleting.set(false);
        this.cancelDelete();
        this.toast.success(this.translate.instant('invoices.history_page.delete_success'));
      },
      error: () => {
        this.deleting.set(false);
        this.cancelDelete();
        this.toast.error(this.translate.instant('invoices.history_page.err_delete'));
      }
    });
  }

  money(value?: number): string {
    return this.currencySvc.format(value);
  }

  detailRoute(invoice: { id: string }): unknown[] {
    return ['/app/invoices/sale', invoice.id];
  }

  canPay(invoice: { paymentStatus?: string; resteAPayer?: number }): boolean {
    if (invoice.paymentStatus === 'ANNULEE') {
      return false;
    }
    return invoice.paymentStatus !== 'PAYE' && Number(invoice.resteAPayer ?? 0) > 0;
  }

  stockLabel(invoice: { typeFacture: string; stockImpacting?: boolean; hasDocument?: boolean; tvaApplicable?: boolean }): string {
    if (invoice.stockImpacting === false) {
      return this.translate.instant('invoices.history_page.stock_no_impact');
    }
    const flow = this.translate.instant('invoices.history_page.stock_out');
    const tax = invoice.tvaApplicable === false ? this.translate.instant('invoices.history_page.stock_no_vat') : this.translate.instant('invoices.history_page.stock_vat');
    return `${flow} · ${tax}`;
  }

  returnHint(invoice: { retoursActifsCount?: number; retoursTotalTtc?: number; hasDocument?: boolean }): string {
    const returns = Number(invoice.retoursActifsCount ?? 0);
    if (returns > 0) {
      return `${returns} ${this.translate.instant('invoices.history_page.return_hint_active')} · ${this.money(invoice.retoursTotalTtc)}`;
    }
    return invoice.hasDocument ? this.translate.instant('invoices.history_page.return_hint_doc') : this.translate.instant('invoices.history_page.return_hint_none');
  }

  focusLabel(): string {
    const key = `invoices.history_page.focus_${this.focus()}`;
    const label = this.translate.instant(key);
    return label !== key ? label : this.focus();
  }

  periodLabel(): string {
    const key = `invoices.history_page.period_${this.period()}`;
    const label = this.translate.instant(key);
    return label !== key ? label : this.period();
  }

  sourceLabel(): string {
    const key = `invoices.history_page.source_${this.source()}`;
    const label = this.translate.instant(key);
    return label !== key ? label : this.source();
  }

  private updateContext(queryParams: Record<string, string>): void {
    this.router.navigate([], {
      relativeTo: this.route,
      queryParams,
      queryParamsHandling: 'merge',
      replaceUrl: true,
    });
  }

}
