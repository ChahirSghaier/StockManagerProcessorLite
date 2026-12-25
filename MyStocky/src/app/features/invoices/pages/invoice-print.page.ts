import { CommonModule } from '@angular/common';
import { ChangeDetectionStrategy, ChangeDetectorRef, Component, DestroyRef, OnInit, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';
import { SafeResourceUrl } from '@angular/platform-browser';
import { EMPTY, catchError, finalize, from, switchMap } from 'rxjs';
import { SmpFilterBarComponent } from '../../../design-system';
import { EmptyStateComponent } from '../../../shared/ui/empty-state.component';
import { PageHeaderComponent } from '../../../shared/ui/page-header.component';
import { SkeletonListComponent } from '../../../shared/ui/skeleton-list.component';
import { SmpButtonComponent } from '../../../shared/ui/smp-button.component';
import { SmpDocumentActionBarComponent } from '../../../shared/ui/smp-document-action-bar.component';
import { SmpPaginationComponent } from '../../../shared/ui/smp-pagination.component';
import { StatusBadgeComponent, StatusTone } from '../../../shared/ui/status-badge.component';
import { InvoiceRepository } from '../data/invoice.repository';
import { InvoiceDetailResponse, InvoiceSummary } from '../models/invoice.model';
import { SmpEnumPipe } from '../../../shared/pipes/smp-enum.pipe';
import { CurrencyService } from '../../../core/services/currency.service';
import { ThermalPrinterService } from '../../../core/services/thermal-printer/thermal-printer.service';
import { ThermalPrinterConfigService } from '../../../core/services/thermal-printer/thermal-printer-config.service';
import { DEFAULT_THERMAL_PRINTER_CONFIG } from '../../../core/services/thermal-printer/thermal-printer.model';
import { isFinalPaidSale } from '../utils/receipt-eligibility.util';
import { canReturnInvoiceByRawStatus } from '../utils/return-eligibility.util';
import { InvoiceDocumentStore } from '../stores/invoice-document.store';
import { InvoicePdfPreviewComponent } from '../components/invoice-pdf-preview.component';

@Component({
  selector: 'app-invoice-print-page',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'smp-page-host' },
  imports: [
    CommonModule,
    FormsModule,
    RouterLink,
    PageHeaderComponent,
    SmpFilterBarComponent,
    SmpButtonComponent,
    SmpDocumentActionBarComponent,
    StatusBadgeComponent,
    SmpPaginationComponent,
    SkeletonListComponent,
    EmptyStateComponent,
    TranslatePipe,
    SmpEnumPipe,
    InvoicePdfPreviewComponent,
  ],
  template: `
    <div class="doc-page">
      <app-page-header
        [eyebrow]="'invoices.print_page.eyebrow' | translate"
        [title]="'invoices.print_page.title' | translate"
        [description]="'invoices.print_page.description' | translate"
      >
        <a smpButton variant="secondary" routerLink="/app/invoices/history">{{ 'invoices.print_page.journal_btn' | translate }}</a>
        <a smpButton variant="outline" routerLink="/app/invoices/receipts">{{ 'commercial.nav.receipts' | translate }}</a>
      </app-page-header>

      <app-smp-filter-bar
        [search]="searchTerm"
        [placeholder]="'invoices.print_page.search_placeholder' | translate"
        [ariaLabel]="'invoices.print_page.picker_title' | translate"
        [options]="modeFilterOptions()"
        [activeValue]="printMode()"
        (searchChange)="onSearchChange($event)"
        (activeValueChange)="setPrintModeFromBar($event)"
      >
        <ng-container filterBarActions>
          <label class="paper-width-inline" *ngIf="printMode() === 'thermal'">
            <span>{{ 'invoices.print_page.paper_width' | translate }}</span>
            <select [ngModel]="paperWidthMm()" name="paperWidthMm" (ngModelChange)="setPaperWidth($event)">
              <option [ngValue]="58">58 mm</option>
              <option [ngValue]="80">80 mm</option>
            </select>
          </label>
          <button smpButton variant="ghost" size="sm" [disabled]="loadingList()" (click)="loadRecentInvoices()">
            {{ 'invoices.print_page.refresh_btn' | translate }}
          </button>
        </ng-container>
      </app-smp-filter-bar>

      <section class="doc-workspace">
        <!-- LEFT LIST PANEL -->
        <aside class="smp-card doc-list-panel" aria-labelledby="print-picker-title">
          <header class="list-head">
            <div>
              <h3 id="print-picker-title">{{ 'invoices.print_page.picker_title' | translate }}</h3>
              <small>{{ 'invoices.print_page.sales_scope' | translate }}</small>
            </div>
            <span class="count-badge">{{ totalElements() }}</span>
          </header>

          <app-skeleton-list *ngIf="loadingList()" [rows]="5" />

          <div class="doc-list" *ngIf="!loadingList() && recentInvoices().length; else emptyPrintList">
            <button
              type="button"
              class="doc-row-btn"
              *ngFor="let item of recentInvoices(); trackBy: trackByIndex"
              [class.active]="selectedInvoice()?.id === item.id"
              [attr.aria-pressed]="selectedInvoice()?.id === item.id"
              [disabled]="loadingInvoice()"
              (click)="selectInvoice(item)"
            >
              <div class="doc-select-main">
                <strong class="doc-ref">{{ item.numeroFacture || ('invoices.print_page.invoice_no_number' | translate) }}</strong>
                <span class="doc-partner">{{ item.clientOrSupplier || ('invoices.print_page.invoice_no_partner' | translate) }}</span>
                <span class="doc-date">{{ item.dateFacture | date: 'shortDate' }}</span>
              </div>
              <div class="doc-select-side">
                <app-status-badge [label]="item.rawStatus | smpEnum:'invoice_status'" [tone]="statusTone(item.rawStatus)" />
                <strong class="doc-amount">{{ money(item.totalTtc) }}</strong>
              </div>
            </button>
          </div>

          <app-smp-pagination
            *ngIf="!loadingList() && totalPages() > 1"
            [page]="page()"
            [totalPages]="totalPages()"
            [totalElements]="totalElements()"
            [pageSize]="20"
            (pageChange)="loadPage($event)"
          />

          <ng-template #emptyPrintList>
            <app-empty-state
              *ngIf="!loadingList()"
              icon="PDF"
              [title]="'invoices.print_page.empty_title' | translate"
              [description]="'invoices.print_page.empty_desc' | translate"
            />
          </ng-template>
        </aside>

        <!-- RIGHT DOCUMENT STAGE -->
        <main class="doc-preview-panel" *ngIf="selectedInvoice() as invoice; else emptyPreview">
          <section class="smp-card doc-stage">
            <!-- SHARED DOCUMENT ACTION BAR -->
            <app-smp-document-action-bar
              [label]="'invoices.print_page.dock_label' | translate"
              [reference]="invoice.numeroFacture || invoice.id"
              [statusLabel]="invoice.statut | smpEnum:'invoice_status'"
              [statusTone]="statusTone(invoice.statut)"
              [hint]="canDownloadReceipt(invoice) ? ('invoices.print_page.receipt_available' | translate) : ('invoices.print_page.receipt_paid_only' | translate)"
            >
              <a smpButton variant="ghost" size="sm" [routerLink]="detailRoute(invoice)">
                {{ 'invoices.print_page.dock_detail' | translate }}
              </a>
              <a smpButton variant="outline" size="sm" *ngIf="canReturn(invoice)" [routerLink]="['/app/invoices/returns', invoice.id]">
                {{ 'invoices.print_page.dock_return' | translate }}
              </a>

              <ng-container *ngIf="printMode() === 'pdf'">
                <button smpButton variant="secondary" size="sm" [loading]="exporting()" [disabled]="exporting() || !canDownloadReceipt(invoice)" (click)="previewDocument(invoice)">
                  {{ 'invoices.print_page.preview_a4' | translate }}
                </button>
                <button smpButton variant="secondary" size="sm" [disabled]="exporting() || !canDownloadReceipt(invoice)" (click)="printA4Pdf(invoice)">
                  {{ 'invoices.print_page.print_a4' | translate }}
                </button>
                <button smpButton variant="primary" size="sm" [loading]="exporting()" [disabled]="exporting() || !canDownloadReceipt(invoice)" (click)="downloadPdf(invoice.id)">
                  {{ exporting() ? ('invoices.print_page.generating' | translate) : ('invoices.print_page.dock_download_pdf' | translate) }}
                </button>
              </ng-container>

              <ng-container *ngIf="printMode() === 'thermal'">
                <button smpButton variant="secondary" size="sm" [loading]="exporting()" [disabled]="exporting() || !canDownloadReceipt(invoice)" (click)="previewDocument(invoice)">
                  {{ 'invoices.print_page.preview_thermal' | translate }}
                </button>
                <button smpButton variant="secondary" size="sm" [disabled]="exporting() || !canDownloadReceipt(invoice)" (click)="downloadThermalPdf(invoice)">
                  {{ 'invoices.print_page.download_thermal_pdf' | translate }}
                </button>
                <button smpButton variant="secondary" size="sm" [disabled]="exporting() || !canDownloadReceipt(invoice)" (click)="downloadEscPos(invoice)">
                  {{ 'invoices.print_page.download_escpos' | translate }}
                </button>
                <button smpButton variant="secondary" size="sm" [disabled]="exporting() || !canDownloadReceipt(invoice)" (click)="printThermalPdf(invoice)">
                  {{ 'invoices.print_page.print_browser' | translate }}
                </button>
                <button
                  smpButton
                  variant="primary"
                  size="sm"
                  [loading]="exporting()"
                  [disabled]="exporting() || !canDirectPrint() || !canDownloadReceipt(invoice)"
                  [attr.title]="canDirectPrint() ? null : ('invoices.print_page.direct_print_unavailable' | translate)"
                  (click)="printThermalTicket(invoice.id)"
                >
                  {{ exporting() ? ('invoices.print_page.printing' | translate) : ('invoices.print_page.send_to_printer' | translate) }}
                </button>
              </ng-container>
            </app-smp-document-action-bar>

            <!-- METADATA SUMMARY -->
            <section class="document-summary">
              <dl>
                <div><dt>{{ 'invoices.print_page.meta_date' | translate }}</dt><dd>{{ invoice.dateEmission || invoice.dateCreation | date: 'mediumDate' }}</dd></div>
                <div><dt>{{ 'invoices.print_page.meta_client' | translate }}</dt><dd>{{ partyLabel(invoice) }}</dd></div>
                <div><dt>{{ 'invoices.print_page.total_gross_ttc' | translate }}</dt><dd class="mono">{{ money(invoice.montantTTC) }}</dd></div>
                <div *ngIf="(invoice.remiseGlobale ?? 0) > 0"><dt>{{ 'invoices.print_page.discount' | translate }}</dt><dd class="mono">-{{ money(invoice.remiseGlobale) }}</dd></div>
                <div><dt>{{ 'invoices.print_page.amount_to_collect' | translate }}</dt><dd class="mono">{{ invoice.netAEncaisser != null ? money(invoice.netAEncaisser) : ('financial_breakdown.amount_unavailable' | translate) }}</dd></div>
                <div><dt>{{ 'invoices.print_page.amount_paid' | translate }}</dt><dd class="mono">{{ money(invoice.montantPaye) }}</dd></div>
                <div><dt>{{ 'invoices.print_page.remaining' | translate }}</dt><dd class="mono">{{ money(invoice.resteAPayer) }}</dd></div>
                <div *ngIf="invoice.agentName"><dt>{{ 'invoices.receipts_page.agent' | translate }}</dt><dd>{{ invoice.agentName }}</dd></div>
                <div *ngIf="invoice.sessionId"><dt>{{ 'invoices.receipts_page.linked_session' | translate }}</dt><dd><a class="session-ref-link" [routerLink]="['/app/sessions', invoice.sessionId]">{{ invoice.sessionId }}</a></dd></div>
              </dl>
            </section>

            <!-- THERMAL NOTE -->
            <p class="info-note" *ngIf="printMode() === 'thermal'">
              {{ 'invoices.print_page.thermal_hint' | translate }}
              <ng-container *ngIf="canDownloadReceipt(invoice) && !canDirectPrint()"> · {{ 'invoices.print_page.direct_print_unavailable' | translate }}</ng-container>
            </p>

            <!-- PDF PREVIEW STAGE -->
            <section class="document-preview" *ngIf="canDownloadReceipt(invoice); else notEligibleBlock" aria-live="polite">
              <app-invoice-pdf-preview
                *ngIf="pdfPreviewResource() as preview; else previewPlaceholder"
                [resourceUrl]="preview"
                [title]="previewTitle() | translate"
              />
              <ng-template #previewPlaceholder>
                <div class="preview-placeholder">
                  <p>{{ 'invoices.print_page.preview_not_generated' | translate }}</p>
                  <button smpButton variant="outline" size="sm" [loading]="exporting()" (click)="previewDocument(invoice)">
                    {{ printMode() === 'pdf' ? ('invoices.print_page.preview_a4' | translate) : ('invoices.print_page.preview_thermal' | translate) }}
                  </button>
                </div>
              </ng-template>
            </section>

            <ng-template #notEligibleBlock>
              <p class="info-note warning" role="status">{{ 'invoices.print_page.receipt_paid_only' | translate }}</p>
            </ng-template>
          </section>

          <p class="smp-error-banner" *ngIf="error()">{{ error() }}</p>
          <p class="status-feedback success" role="status" *ngIf="message()">{{ message() }}</p>
        </main>

        <ng-template #emptyPreview>
          <main class="smp-card empty-stage">
            <app-empty-state
              icon="PDF"
              [title]="'invoices.print_page.preview_empty_title' | translate"
              [description]="'invoices.print_page.preview_empty_desc' | translate"
            />
          </main>
        </ng-template>
      </section>
    </div>
  `,
  styles: [`
    .doc-page { display: grid; gap: 12px; min-width: 0; }
    .doc-workspace { display: grid; grid-template-columns: minmax(320px, 0.82fr) minmax(0, 1.65fr); gap: 16px; align-items: start; }
    .doc-list-panel { padding: 14px; display: grid; gap: 12px; min-width: 0; position: sticky; top: 12px; }
    .list-head { display: flex; justify-content: space-between; align-items: flex-start; gap: 10px; }
    .list-head h3 { margin: 0; font-size: 0.96rem; font-weight: 800; color: var(--smp-text); }
    .list-head small { color: var(--smp-muted); font-size: 0.76rem; }
    .count-badge { display: inline-grid; place-items: center; min-width: 28px; height: 24px; padding: 0 8px; border-radius: 999px; background: var(--smp-primary-soft); color: var(--smp-primary); font-size: 0.76rem; font-weight: 800; font-variant-numeric: tabular-nums; }
    .paper-width-inline { display: inline-flex; align-items: center; gap: 6px; font-size: 0.76rem; font-weight: 600; color: var(--smp-muted); }
    .paper-width-inline select { min-height: 32px; border: 1px solid var(--smp-border); border-radius: var(--smp-radius-xs, 6px); padding: 0 8px; background: var(--smp-surface); color: var(--smp-text); font: inherit; }

    .doc-list { display: grid; gap: 8px; max-height: 62vh; overflow: auto; padding-inline-end: 2px; }
    .doc-row-btn { display: flex; justify-content: space-between; gap: 10px; align-items: flex-start; width: 100%; border: 1px solid var(--smp-border); border-radius: var(--smp-radius-sm, 8px); padding: 10px; background: var(--smp-surface); color: var(--smp-text); text-align: start; cursor: pointer; transition: border-color 140ms ease, background 140ms ease; }
    .doc-row-btn:hover:not(:disabled) { border-color: var(--smp-border-strong); background: var(--smp-surface-soft); }
    .doc-row-btn:focus-visible { outline: 2px solid var(--smp-primary); outline-offset: 2px; }
    .doc-row-btn.active { border-color: var(--smp-primary); border-inline-start: 3px solid var(--smp-primary); background: var(--smp-primary-soft); }
    .doc-select-main { display: grid; gap: 2px; min-width: 0; }
    .doc-ref { font-size: 0.88rem; font-weight: 800; overflow-wrap: anywhere; font-variant-numeric: tabular-nums; }
    .doc-partner { font-size: 0.8rem; color: var(--smp-text-secondary); overflow-wrap: anywhere; }
    .doc-date { font-size: 0.72rem; color: var(--smp-muted); }
    .doc-select-side { display: grid; justify-items: end; gap: 5px; flex: 0 0 auto; }
    .doc-amount { font-size: 0.88rem; font-weight: 800; font-variant-numeric: tabular-nums; white-space: nowrap; }

    .doc-preview-panel { display: grid; gap: 12px; min-width: 0; }
    .doc-stage { padding: 14px; display: grid; gap: 14px; min-width: 0; }
    .empty-stage { padding: 24px; }
    .document-summary { border: 1px solid var(--smp-border); border-radius: var(--smp-radius-sm, 8px); background: var(--smp-surface); padding: 14px; }
    .document-summary dl { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 165px), 1fr)); gap: 10px 14px; margin: 0; }
    .document-summary dl > div { display: grid; gap: 2px; min-width: 0; }
    .document-summary dt { color: var(--smp-muted); font-size: 0.72rem; text-transform: uppercase; letter-spacing: 0.04em; font-weight: 700; }
    .document-summary dd { margin: 0; font-weight: 700; font-size: 0.88rem; overflow-wrap: anywhere; }
    .session-ref-link { color: var(--smp-primary); text-decoration: none; }
    .session-ref-link:hover { text-decoration: underline; }
    .info-note { margin: 0; padding: 10px 12px; border-radius: var(--smp-radius-sm, 8px); border: 1px solid var(--smp-border); background: var(--smp-surface-soft); color: var(--smp-muted); font-size: 0.82rem; }
    .info-note.warning { background: var(--smp-warning-soft); border-color: color-mix(in srgb, var(--smp-warning) 35%, transparent); color: var(--smp-warning-deep, var(--smp-warning)); font-weight: 600; }
    .preview-placeholder { display: grid; place-items: center; gap: 12px; min-height: 220px; border: 1px dashed var(--smp-border-strong); border-radius: var(--smp-radius-sm, 8px); background: var(--smp-surface-soft); padding: 24px; text-align: center; }
    .preview-placeholder p { margin: 0; color: var(--smp-muted); font-size: 0.86rem; }
    .status-feedback { margin: 0; padding: 10px 12px; border-radius: var(--smp-radius-sm, 8px); font-weight: 700; font-size: 0.84rem; }
    .status-feedback.success { background: var(--smp-success-soft); border: 1px solid var(--smp-success); color: var(--smp-success-deep, var(--smp-success)); }
    .mono { font-variant-numeric: tabular-nums; }
    :host-context(html[dir="rtl"]) .doc-select-side { justify-items: start; }

    @media (max-width: 1120px) {
      .doc-workspace { grid-template-columns: 1fr; }
      .doc-list-panel { position: static; }
    }
  `],
})
export class InvoicePrintPage implements OnInit {
  readonly trackByIndex = (i: number) => i;
  private readonly repository = inject(InvoiceRepository);
  private readonly route = inject(ActivatedRoute);
  private readonly printerService = inject(ThermalPrinterService);
  private readonly translate = inject(TranslateService);
  private readonly cdr = inject(ChangeDetectorRef);
  private readonly destroyRef = inject(DestroyRef);
  private readonly printerConfig = inject(ThermalPrinterConfigService);
  private readonly documents = inject(InvoiceDocumentStore);
  readonly currencySvc = inject(CurrencyService);

  constructor() {
    this.translate.onLangChange.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => this.cdr.markForCheck());
  }

  readonly recentInvoices = signal<InvoiceSummary[]>([]);
  readonly selectedInvoice = signal<InvoiceDetailResponse | null>(null);
  readonly loadingList = signal(false);
  readonly loadingInvoice = signal(false);
  readonly exporting = signal(false);
  readonly error = signal<string | null>(null);
  readonly message = signal<string | null>(null);
  readonly pdfPreviewResource = signal<SafeResourceUrl | null>(null);
  readonly previewKind = signal<'a4' | 'thermal' | null>(null);
  readonly printMode = signal<'pdf' | 'thermal'>('pdf');
  readonly paperWidthMm = signal<58 | 80>(80);
  readonly page = signal(0);
  readonly totalPages = signal(0);
  readonly totalElements = signal(0);

  readonly modeFilterOptions = computed(() => [
    { value: 'pdf', label: this.translate.instant('invoices.print_page.mode_pdf') },
    { value: 'thermal', label: this.translate.instant('invoices.print_page.mode_thermal') },
  ]);

  searchTerm = '';
  private searchTimer?: ReturnType<typeof setTimeout>;
  private previewObjectUrl: string | null = null;

  ngOnInit(): void {
    this.paperWidthMm.set(this.printerConfig.getConfig().paperWidthMm === 58 ? 58 : 80);
    this.loadPage(0);
    const invoiceId = this.route.snapshot.paramMap.get('invoiceId');
    if (invoiceId) {
      this.loadInvoice(invoiceId);
    }
    this.destroyRef.onDestroy(() => {
      if (this.searchTimer) clearTimeout(this.searchTimer);
      this.clearPdfPreview();
    });
  }

  statusTone(raw?: string | null): StatusTone {
    if (raw === 'PAYEE') return 'success';
    if (raw === 'ANNULEE') return 'danger';
    if (raw === 'PARTIELLEMENT_PAYEE' || raw === 'PARTIELLE') return 'warning';
    return 'secondary';
  }

  setPaperWidth(value: number): void {
    this.paperWidthMm.set(Number(value) === 58 ? 58 : 80);
    if (this.previewKind() === 'thermal') this.clearPdfPreview();
  }

  setPrintModeFromBar(value: string): void {
    this.setPrintMode(value === 'thermal' ? 'thermal' : 'pdf');
  }

  setPrintMode(mode: 'pdf' | 'thermal'): void {
    if (this.printMode() === mode) return;
    this.printMode.set(mode);
    this.clearPdfPreview();
  }

  previewTitle(): string {
    return this.previewKind() === 'thermal'
      ? 'invoices.print_page.preview_thermal_title'
      : 'invoices.print_page.preview_a4_title';
  }

  previewDocument(invoice: InvoiceDetailResponse): void {
    if (!this.canDownloadReceipt(invoice) || this.exporting()) return;
    this.exporting.set(true);
    this.error.set(null);
    const kind = this.printMode() === 'thermal' ? 'thermal' : 'a4';
    const request = kind === 'thermal'
      ? this.documents.exportThermalPdf(invoice.id, this.paperWidthMm())
      : this.documents.exportA4(invoice.id, this.translate.instant('invoices.print_page.pdf_desc'));
    request.pipe(
      takeUntilDestroyed(this.destroyRef),
      finalize(() => this.exporting.set(false)),
    ).subscribe({
      next: (blob) => this.setPdfPreview(blob, kind),
      error: () => this.error.set(this.translate.instant(kind === 'thermal' ? 'invoices.print_page.err_thermal_pdf' : 'invoices.print_page.err_pdf_generation_failed')),
    });
  }

  canDirectPrint(): boolean {
    return !!window.electronAPI?.printEscPosTicket && !!this.printerConfig.getConfig().host.trim();
  }

  onSearchChange(value: string): void {
    this.searchTerm = value;
    if (this.searchTimer) clearTimeout(this.searchTimer);
    this.searchTimer = setTimeout(() => this.loadPage(0), 300);
  }

  loadRecentInvoices(): void {
    this.loadPage(this.page());
  }

  loadPage(page: number): void {
    this.loadingList.set(true);
    this.error.set(null);
    this.message.set(null);
    this.selectedInvoice.set(null);
    this.clearPdfPreview();
    const boundedPage = Math.max(0, page);
    this.repository.listByQuery({
      page: boundedPage,
      pageSize: 20,
      type: 'VENTE',
      search: this.searchTerm.trim() || undefined,
      sort: 'dateCreation',
      direction: 'DESC',
    }).pipe(
      takeUntilDestroyed(this.destroyRef),
      finalize(() => this.loadingList.set(false)),
    ).subscribe({
      next: (result) => {
        this.page.set(result.page ?? boundedPage);
        this.totalPages.set(result.totalPages ?? 0);
        this.totalElements.set(result.totalElements ?? 0);
        this.recentInvoices.set(result.content ?? []);
      },
      error: () => this.error.set(this.translate.instant('invoices.print_page.err_load_list_failed')),
    });
  }

  printThermalTicket(invoiceId: string): void {
    const invoice = this.selectedInvoice();
    if (!invoice || invoice.id !== invoiceId || !this.canDownloadReceipt(invoice) || this.exporting()) return;
    const config = {
      ...DEFAULT_THERMAL_PRINTER_CONFIG,
      ...this.printerConfig.getConfig(),
      paperWidthMm: this.paperWidthMm(),
    };
    if (!this.canDirectPrint()) {
      this.error.set(this.translate.instant('invoices.print_page.direct_print_unavailable'));
      return;
    }
    this.exporting.set(true);
    this.error.set(null);
    this.message.set(null);
    this.printerService.printTicket(invoiceId, config).pipe(
      takeUntilDestroyed(this.destroyRef),
      finalize(() => this.exporting.set(false)),
    ).subscribe({
      next: (result) => {
        if (result.success) this.message.set(this.translate.instant('invoices.print_page.print_sent'));
        else this.error.set(result.error || this.translate.instant('invoices.print_page.err_print_failed'));
      },
      error: () => this.error.set(this.translate.instant('invoices.print_page.err_print_failed')),
    });
  }

  selectInvoice(summary: InvoiceSummary): void {
    this.loadInvoice(summary.id);
  }

  loadInvoice(invoiceId: string): void {
    this.loadingInvoice.set(true);
    this.error.set(null);
    this.clearPdfPreview();
    this.selectedInvoice.set(null);
    this.repository
      .getById(invoiceId)
      .pipe(takeUntilDestroyed(this.destroyRef), finalize(() => this.loadingInvoice.set(false)))
      .subscribe({
        next: (invoice) => this.selectedInvoice.set(invoice),
        error: () => this.error.set(this.translate.instant('invoices.print_page.err_load_detail_failed')),
      });
  }

  downloadPdf(invoiceId = this.selectedInvoice()?.id): void {
    const selected = this.selectedInvoice();
    if (!invoiceId || !selected || selected.id !== invoiceId || !this.canDownloadReceipt(selected) || this.exporting()) {
      if (!invoiceId) this.error.set(this.translate.instant('invoices.print_page.err_select_first'));
      return;
    }
    this.exporting.set(true);
    this.error.set(null);
    this.message.set(null);
    this.documents.exportA4(invoiceId, this.translate.instant('invoices.print_page.pdf_desc'))
      .pipe(takeUntilDestroyed(this.destroyRef), finalize(() => this.exporting.set(false)))
      .subscribe({
        next: (blob) => this.documents.download(blob, `facture-${this.fileReference(selected)}.pdf`),
        error: () => this.error.set(this.translate.instant('invoices.print_page.err_pdf_generation_failed')),
      });
  }

  downloadThermalPdf(invoice: InvoiceDetailResponse): void {
    if (!this.canDownloadReceipt(invoice) || this.exporting()) return;
    this.exporting.set(true);
    this.error.set(null);
    this.message.set(null);
    this.documents.exportThermalPdf(invoice.id, this.paperWidthMm()).pipe(
      takeUntilDestroyed(this.destroyRef),
      finalize(() => this.exporting.set(false)),
    ).subscribe({
      next: (blob) => this.documents.download(blob, `recu-${this.fileReference(invoice)}-${this.paperWidthMm()}mm.pdf`),
      error: () => this.error.set(this.translate.instant('invoices.print_page.err_thermal_pdf')),
    });
  }

  downloadEscPos(invoice: InvoiceDetailResponse): void {
    if (!this.canDownloadReceipt(invoice) || this.exporting()) return;
    this.exporting.set(true);
    this.error.set(null);
    this.message.set(null);
    this.documents.exportEscPos(invoice.id, this.paperWidthMm()).pipe(
      takeUntilDestroyed(this.destroyRef),
      finalize(() => this.exporting.set(false)),
    ).subscribe({
      next: (blob) => this.documents.download(blob, `recu-${this.fileReference(invoice)}-${this.paperWidthMm()}mm.escpos`),
      error: (err) => {
        if (err?.error instanceof Blob) {
          void err.error.text().then((txt: string) => {
            try {
              const parsed = JSON.parse(txt);
              this.error.set(parsed?.message || this.translate.instant('invoices.print_page.err_escpos_generation'));
            } catch {
              this.error.set(this.translate.instant('invoices.print_page.err_escpos_generation'));
            }
          });
        } else {
          this.error.set(err?.error?.message || this.translate.instant('invoices.print_page.err_escpos_generation'));
        }
      },
    });
  }

  printThermalPdf(invoice: InvoiceDetailResponse): void {
    if (!this.canDownloadReceipt(invoice) || this.exporting()) return;
    this.exporting.set(true);
    this.error.set(null);
    this.documents.exportThermalPdf(invoice.id, this.paperWidthMm()).pipe(
      switchMap((blob) => this.openPdfPrint(blob)),
      takeUntilDestroyed(this.destroyRef),
      finalize(() => this.exporting.set(false)),
    ).subscribe({
      next: () => this.message.set(this.translate.instant('invoices.print_page.browser_print_opened')),
      error: () => this.error.set(this.translate.instant('invoices.print_page.err_thermal_pdf')),
    });
  }

  printA4Pdf(invoice: InvoiceDetailResponse): void {
    if (!this.canDownloadReceipt(invoice) || this.exporting()) return;
    this.exporting.set(true);
    this.error.set(null);
    this.documents.exportA4(invoice.id, this.translate.instant('invoices.print_page.pdf_desc')).pipe(
      switchMap((blob) => this.openPdfPrint(blob)),
      takeUntilDestroyed(this.destroyRef),
      finalize(() => this.exporting.set(false)),
    ).subscribe({
      next: () => this.message.set(this.translate.instant('invoices.print_page.browser_print_opened')),
      error: () => this.error.set(this.translate.instant('invoices.print_page.err_pdf_generation_failed')),
    });
  }

  canDownloadReceipt(invoice: InvoiceDetailResponse): boolean {
    return isFinalPaidSale(invoice.type, invoice.statut);
  }

  canReturn(invoice: InvoiceDetailResponse): boolean {
    return invoice.type === 'VENTE' && canReturnInvoiceByRawStatus(invoice.statut);
  }

  detailRoute(invoice: InvoiceDetailResponse): string[] {
    return ['/app/invoices/sale', invoice.id];
  }

  partyLabel(invoice: InvoiceDetailResponse): string {
    return invoice.acheteur?.nom || this.translate.instant('invoices.print_page.party_default');
  }

  money(value?: number): string {
    return this.currencySvc.format(value);
  }

  private fileReference(invoice: InvoiceDetailResponse): string {
    return (invoice.numeroFacture || invoice.id).replace(/[^\w.-]+/g, '_');
  }

  private setPdfPreview(blob: Blob, kind: 'a4' | 'thermal'): void {
    this.clearPdfPreview();
    const preview = this.documents.createPdfPreview(blob);
    this.previewObjectUrl = preview.objectUrl;
    this.pdfPreviewResource.set(preview.resourceUrl);
    this.previewKind.set(kind);
  }

  private clearPdfPreview(): void {
    this.documents.releasePdfPreview(this.previewObjectUrl);
    this.previewObjectUrl = null;
    this.pdfPreviewResource.set(null);
    this.previewKind.set(null);
  }

  private openPdfPrint(blob: Blob) {
    return from(this.documents.printPdf(blob)).pipe(
      catchError(() => {
        this.error.set(this.translate.instant('invoices.print_page.err_browser_print'));
        return EMPTY;
      }),
    );
  }
}
