import { CommonModule } from '@angular/common';
import { ChangeDetectionStrategy, ChangeDetectorRef, Component, DestroyRef, OnInit, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';
import { SafeResourceUrl } from '@angular/platform-browser';
import { EMPTY, catchError, finalize, from, switchMap } from 'rxjs';
import { EmptyStateComponent } from '../../../shared/ui/empty-state.component';
import { PageHeaderComponent } from '../../../shared/ui/page-header.component';
import { SkeletonListComponent } from '../../../shared/ui/skeleton-list.component';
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
  host: {class: 'smp-page-host'},
  imports: [CommonModule, FormsModule, RouterLink, PageHeaderComponent, SkeletonListComponent, EmptyStateComponent, TranslatePipe, SmpEnumPipe, InvoicePdfPreviewComponent],
  template: `
    <app-page-header
      [eyebrow]="'invoices.print_page.eyebrow' | translate"
      [title]="'invoices.print_page.title' | translate"
      [description]="'invoices.print_page.description' | translate"
    >
      <a class="smp-action-secondary" routerLink="/app/invoices/history">{{ 'invoices.print_page.journal_btn' | translate }}</a>
    </app-page-header>

    <section class="print-mode-selector smp-flex-row">
      <button type="button" [class.active]="printMode() === 'pdf'" [attr.aria-pressed]="printMode() === 'pdf'" (click)="setPrintMode('pdf')">{{ 'invoices.print_page.mode_pdf' | translate }}</button>
      <button type="button" [class.active]="printMode() === 'thermal'" [attr.aria-pressed]="printMode() === 'thermal'" (click)="setPrintMode('thermal')">{{ 'invoices.print_page.mode_thermal' | translate }}</button>
    </section>

    <section class="thermal-hint" *ngIf="printMode() === 'thermal'">
      <label class="paper-width-control">
        <span>{{ 'invoices.print_page.paper_width' | translate }}</span>
        <select [ngModel]="paperWidthMm()" name="paperWidthMm" (ngModelChange)="setPaperWidth($event)">
          <option [ngValue]="58">58 mm</option>
          <option [ngValue]="80">80 mm</option>
        </select>
      </label>
      <p>{{ 'invoices.print_page.thermal_hint' | translate }}</p>
    </section>

    <section class="print-workspace">
      <aside class="smp-card print-picker">
        <div class="smp-panel-head">
          <div>
            <span class="smp-pill">{{ 'invoices.print_page.sales_scope' | translate }}</span>
            <h3>{{ 'invoices.print_page.picker_title' | translate }}</h3>
            <p>{{ 'invoices.print_page.picker_desc' | translate }}</p>
          </div>
          <button class="smp-action-secondary" type="button" [disabled]="loadingList()" (click)="loadRecentInvoices()">{{ 'invoices.print_page.refresh_btn' | translate }}</button>
        </div>

        <label>
          <span>{{ 'invoices.print_page.search_label' | translate }}</span>
          <input [(ngModel)]="searchTerm" (ngModelChange)="onSearchChange($event)" name="printSearch" [placeholder]="'invoices.print_page.search_placeholder' | translate" />
        </label>

        <div class="print-list-meta" aria-live="polite">
          <strong>{{ totalElements() }}</strong>
          <span>{{ 'invoices.print_page.results_count' | translate:{ count: totalElements() } }}</span>
        </div>

        <app-skeleton-list *ngIf="loadingList()" [rows]="5" />

        <div class="invoice-choice-list compact" *ngIf="!loadingList() && recentInvoices().length; else emptyPrintList">
          <button type="button" *ngFor="let item of recentInvoices(); trackBy: trackByIndex" [class.active]="selectedInvoice()?.id === item.id" [attr.aria-pressed]="selectedInvoice()?.id === item.id" [disabled]="loadingInvoice()" (click)="selectInvoice(item)">
            <div class="invoice-choice-summary">
              <strong>{{ item.numeroFacture || ('invoices.print_page.invoice_no_number' | translate) }}</strong>
              <small>{{ item.clientOrSupplier || ('invoices.print_page.invoice_no_partner' | translate) }} - {{ item.dateFacture | date: 'shortDate' }}</small>
            </div>
            <span class="invoice-choice-status" [class.paid]="item.rawStatus === 'PAYEE'">{{ item.rawStatus | smpEnum:'invoice_status' }}</span>
            <strong class="invoice-choice-amount">{{ money(item.totalTtc) }}</strong>
          </button>
        </div>

        <nav class="print-pagination" *ngIf="totalPages() > 1" [attr.aria-label]="'invoices.print_page.pagination_label' | translate">
          <button type="button" class="smp-action-secondary" [disabled]="loadingList() || page() === 0" (click)="loadPage(page() - 1)">{{ 'invoices.print_page.previous_page' | translate }}</button>
          <span>{{ page() + 1 }} / {{ totalPages() }}</span>
          <button type="button" class="smp-action-secondary" [disabled]="loadingList() || page() + 1 >= totalPages()" (click)="loadPage(page() + 1)">{{ 'invoices.print_page.next_page' | translate }}</button>
        </nav>

        <ng-template #emptyPrintList>
          <app-empty-state
            *ngIf="!loadingList()"
            icon="PDF"
            [title]="'invoices.print_page.empty_title' | translate"
            [description]="'invoices.print_page.empty_desc' | translate"
          />
        </ng-template>
      </aside>

      <main class="smp-card print-preview" *ngIf="selectedInvoice() as invoice; else emptyPreview">
        <section class="document-summary">
          <h3>{{ invoice.numeroFacture || invoice.id }}</h3>
          <dl>
            <div><dt>{{ 'invoices.print_page.meta_date' | translate }}</dt><dd>{{ invoice.dateEmission || invoice.dateCreation | date: 'mediumDate' }}</dd></div>
            <div><dt>{{ 'invoices.print_page.meta_client' | translate }}</dt><dd>{{ partyLabel(invoice) }}</dd></div>
            <div><dt>{{ 'invoices.print_page.meta_status' | translate }}</dt><dd>{{ invoice.statut | smpEnum:'invoice_status' }}</dd></div>
            <div><dt>{{ 'invoices.print_page.total_gross_ttc' | translate }}</dt><dd>{{ money(invoice.montantTTC) }}</dd></div>
            <div *ngIf="(invoice.remiseGlobale ?? 0) > 0"><dt>{{ 'invoices.print_page.discount' | translate }}</dt><dd>-{{ money(invoice.remiseGlobale) }}</dd></div>
            <div><dt>{{ 'invoices.print_page.amount_to_collect' | translate }}</dt><dd>{{ invoice.netAEncaisser != null ? money(invoice.netAEncaisser) : ('financial_breakdown.amount_unavailable' | translate) }}</dd></div>
            <div><dt>{{ 'invoices.print_page.amount_paid' | translate }}</dt><dd>{{ money(invoice.montantPaye) }}</dd></div>
            <div><dt>{{ 'invoices.print_page.remaining' | translate }}</dt><dd>{{ money(invoice.resteAPayer) }}</dd></div>
            <div *ngIf="invoice.agentName"><dt>{{ 'invoices.receipts_page.agent' | translate }}</dt><dd>{{ invoice.agentName }}</dd></div>
            <div *ngIf="invoice.sessionId"><dt>{{ 'invoices.receipts_page.linked_session' | translate }}</dt><dd><a class="session-ref-link" [routerLink]="['/app/sessions', invoice.sessionId]">{{ invoice.sessionId }}</a></dd></div>
          </dl>
        </section>

        <section class="document-preview" *ngIf="canDownloadReceipt(invoice)" aria-live="polite">
          <div class="document-preview-actions">
            <button class="smp-action-secondary" type="button" [disabled]="exporting()" (click)="previewDocument(invoice)">
              {{ exporting() ? ('invoices.print_page.generating' | translate) : (printMode() === 'pdf' ? ('invoices.print_page.preview_a4' | translate) : ('invoices.print_page.preview_thermal' | translate)) }}
            </button>
          </div>
          <app-invoice-pdf-preview *ngIf="pdfPreviewResource() as preview" [resourceUrl]="preview" [title]="previewTitle() | translate" />
          <p class="action-reason" *ngIf="!pdfPreviewResource()">{{ 'invoices.print_page.preview_not_generated' | translate }}</p>
        </section>
        <p class="action-reason receipt-unavailable" *ngIf="printMode() === 'thermal' && !canDownloadReceipt(invoice)" role="status">
          {{ 'invoices.print_page.receipt_paid_only' | translate }}
        </p>

        <section class="print-action-dock">
          <div>
            <span>{{ 'invoices.print_page.dock_label' | translate }}</span>
            <strong>{{ invoice.numeroFacture || invoice.id }}</strong>
            <small>{{ canDownloadReceipt(invoice) ? ('invoices.print_page.receipt_available' | translate) : ('invoices.print_page.receipt_paid_only' | translate) }}</small>
          </div>
          <div class="dock-actions">
            <a class="smp-action-secondary" [routerLink]="detailRoute(invoice)">{{ 'invoices.print_page.dock_detail' | translate }}</a>
            <a class="smp-action-secondary" *ngIf="canReturn(invoice)" [routerLink]="['/app/invoices/returns', invoice.id]">{{ 'invoices.print_page.dock_return' | translate }}</a>
            <button class="smp-action-primary" type="button" [disabled]="exporting() || !canDownloadReceipt(invoice)" (click)="downloadPdf(invoice.id)" *ngIf="printMode() === 'pdf'">
              {{ exporting() ? ('invoices.print_page.generating' | translate) : ('invoices.print_page.dock_download_pdf' | translate) }}
            </button>
            <button class="smp-action-secondary" type="button" [disabled]="exporting() || !canDownloadReceipt(invoice)" (click)="printA4Pdf(invoice)" *ngIf="printMode() === 'pdf'">
              {{ 'invoices.print_page.print_a4' | translate }}
            </button>
            <ng-container *ngIf="printMode() === 'thermal'">
              <button class="smp-action-secondary" type="button" [disabled]="exporting() || !canDownloadReceipt(invoice)" (click)="downloadThermalPdf(invoice)">{{ 'invoices.print_page.download_thermal_pdf' | translate }}</button>
              <button class="smp-action-secondary" type="button" [disabled]="exporting() || !canDownloadReceipt(invoice)" (click)="downloadEscPos(invoice)">{{ 'invoices.print_page.download_escpos' | translate }}</button>
              <button class="smp-action-secondary" type="button" [disabled]="exporting() || !canDownloadReceipt(invoice)" (click)="printThermalPdf(invoice)">{{ 'invoices.print_page.print_browser' | translate }}</button>
              <button class="smp-action-primary" type="button" [disabled]="exporting() || !canDirectPrint() || !canDownloadReceipt(invoice)" [attr.title]="canDirectPrint() ? null : ('invoices.print_page.direct_print_unavailable' | translate)" (click)="printThermalTicket(invoice.id)">
                {{ exporting() ? ('invoices.print_page.printing' | translate) : ('invoices.print_page.send_to_printer' | translate) }}
              </button>
            </ng-container>
          </div>
          <p class="action-reason" *ngIf="!canDownloadReceipt(invoice)">{{ 'invoices.print_page.receipt_paid_only' | translate }}</p>
          <p class="action-reason" *ngIf="printMode() === 'thermal' && canDownloadReceipt(invoice) && !canDirectPrint()">{{ 'invoices.print_page.direct_print_unavailable' | translate }}</p>
        </section>
      </main>

      <ng-template #emptyPreview>
        <main class="smp-card print-preview empty-preview">
          <app-empty-state icon="PDF" [title]="'invoices.print_page.preview_empty_title' | translate" [description]="'invoices.print_page.preview_empty_desc' | translate" />
        </main>
      </ng-template>
    </section>

    <p class="smp-error-banner" *ngIf="error()">{{ error() }}</p>
    <p class="print-success" role="status" *ngIf="message()">{{ message() }}</p>
  `,
  styles: [`
    .print-workspace{display:grid;grid-template-columns:minmax(320px,.78fr) minmax(0,1.75fr);gap:var(--smp-space-5);align-items:start}.print-picker,.print-preview{padding:22px;display:grid;gap:var(--smp-space-4);min-width:0}.print-picker{position:sticky;top:14px}.smp-panel-head h3{margin:8px 0 4px}.smp-panel-head p{margin:0;color:var(--smp-muted);line-height:1.45}.invoice-choice-list.compact{display:grid;gap:var(--smp-space-2);max-height:58vh;overflow:auto;padding-inline-end:4px}.invoice-choice-list.compact button{display:grid;grid-template-columns:minmax(0,1fr) auto auto;gap:8px 12px;align-items:center;border:1px solid var(--smp-border);border-radius:6px;background:var(--smp-surface);color:var(--smp-text);padding:10px 12px;text-align:start;cursor:pointer;transition:border-color .15s,background .15s}.invoice-choice-list.compact button:hover:not(:disabled){border-color:var(--smp-primary)}.invoice-choice-list.compact button:focus-visible,.print-mode-selector button:focus-visible{outline:2px solid var(--smp-primary);outline-offset:2px}.invoice-choice-list.compact button.active{border-color:var(--smp-success);background:var(--smp-success-soft)}.invoice-choice-summary{display:grid;gap:3px;min-width:0}.invoice-choice-summary strong{overflow-wrap:anywhere}.invoice-choice-list small{color:var(--smp-muted);font-weight:500;overflow-wrap:anywhere}.invoice-choice-status{justify-self:start;border-radius:999px;padding:3px 8px;background:var(--smp-warning-soft);color:var(--smp-warning);font-size:.7rem;font-weight:700}.invoice-choice-status.paid{background:var(--smp-success-soft);color:var(--smp-success)}.invoice-choice-amount{white-space:nowrap;font-variant-numeric:tabular-nums}.print-list-meta{display:flex;align-items:baseline;gap:8px;padding-bottom:8px;border-bottom:1px solid var(--smp-border);color:var(--smp-muted);font-size:.84rem}.print-list-meta strong{color:var(--smp-text);font-size:1rem;font-variant-numeric:tabular-nums}.document-summary{border:1px solid var(--smp-border);border-radius:8px;background:var(--smp-surface-soft);padding:var(--smp-space-4)}.document-summary h3{margin:0 0 12px;overflow-wrap:anywhere}.document-summary dl{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,180px),1fr));gap:10px;margin:0}.document-summary dl>div{display:grid;gap:3px;min-width:0}.document-summary dt{color:var(--smp-muted);font-size:.82rem}.document-summary dd{margin:0;font-weight:700;overflow-wrap:anywhere}.session-ref-link{color:var(--smp-primary);text-decoration:none}.session-ref-link:hover{text-decoration:underline}.document-preview{min-width:0}.document-preview-actions{display:flex;justify-content:flex-end;margin-bottom:10px}.print-action-dock{display:grid;grid-template-columns:minmax(180px,.65fr) minmax(0,1.35fr);gap:var(--smp-space-3);align-items:center;padding:var(--smp-space-4);border:1px solid var(--smp-border);border-radius:8px;background:var(--smp-surface-soft)}.print-action-dock>div:first-child{display:grid;gap:4px}.print-action-dock small,.action-reason{color:var(--smp-muted);font-size:.82rem}.dock-actions{display:flex;gap:8px;flex-wrap:wrap;justify-content:flex-end}.dock-actions a,.dock-actions button{white-space:normal;min-height:38px}.print-mode-selector{border:1px solid var(--smp-border);border-radius:8px;background:var(--smp-surface-soft);display:inline-flex;margin-bottom:var(--smp-space-4);overflow:hidden}.print-mode-selector button{border:0;background:transparent;color:var(--smp-muted);font-weight:700;padding:9px 16px;cursor:pointer}.print-mode-selector button.active{background:var(--smp-primary);color:#fff}.smp-panel-head{display:grid;grid-template-columns:1fr auto;gap:var(--smp-space-3);align-items:start}.smp-error-banner{margin-top:var(--smp-space-4);padding:var(--smp-space-3);border-radius:8px;background:var(--smp-danger-soft);border:1px solid var(--smp-danger);color:var(--smp-danger);font-weight:700}.print-success{margin-top:var(--smp-space-4);padding:var(--smp-space-3);border-radius:8px;background:var(--smp-success-soft);border:1px solid var(--smp-success);color:var(--smp-success);font-weight:700}.thermal-hint{display:flex;align-items:center;gap:var(--smp-space-3);padding:var(--smp-space-3);border:1px solid var(--smp-border);border-radius:8px;background:var(--smp-surface-soft);margin-bottom:var(--smp-space-4)}.thermal-hint p{margin:0;color:var(--smp-muted);font-size:.85rem}.paper-width-control{display:grid;gap:4px;min-width:130px}.paper-width-control select{min-height:36px;border:1px solid var(--smp-border);border-radius:6px;padding:6px;background:var(--smp-surface);color:var(--smp-text)}.print-pagination{display:flex;justify-content:space-between;align-items:center;gap:8px}.action-reason{grid-column:1/-1;margin:0}@media(max-width:1180px){.print-workspace{grid-template-columns:1fr}.print-picker{position:static}.print-action-dock{grid-template-columns:1fr}.dock-actions{justify-content:flex-start}}@media(max-width:650px){.thermal-hint{align-items:stretch;flex-direction:column}.invoice-choice-list.compact button{grid-template-columns:minmax(0,1fr) auto;grid-template-areas:"summary amount" "status amount"}.invoice-choice-summary{grid-area:summary}.invoice-choice-status{grid-area:status}.invoice-choice-amount{grid-area:amount}}
  `]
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

  setPaperWidth(value: number): void {
    this.paperWidthMm.set(Number(value) === 58 ? 58 : 80);
    if (this.previewKind() === 'thermal') this.clearPdfPreview();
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
