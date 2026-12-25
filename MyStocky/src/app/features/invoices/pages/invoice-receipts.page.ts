import { CommonModule } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { SafeResourceUrl } from '@angular/platform-browser';
import { Router, RouterLink } from '@angular/router';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';
import { finalize, from, switchMap } from 'rxjs';
import { CurrencyService } from '../../../core/services/currency.service';
import { BusinessSearchToolbarComponent } from '../../../shared/business-search/business-search-toolbar.component';
import { EmptyStateComponent } from '../../../shared/ui/empty-state.component';
import { ErrorStateComponent } from '../../../shared/ui/error-state.component';
import { PageHeaderComponent } from '../../../shared/ui/page-header.component';
import { SkeletonListComponent } from '../../../shared/ui/skeleton-list.component';
import { SmpPaginationComponent } from '../../../shared/ui/smp-pagination.component';
import { SmpEnumPipe } from '../../../shared/pipes/smp-enum.pipe';
import { InvoicePdfPreviewComponent } from '../components/invoice-pdf-preview.component';
import { InvoiceRepository } from '../data/invoice.repository';
import { InvoiceDetailResponse, InvoiceLine, InvoiceSummary } from '../models/invoice.model';
import { InvoiceListQuery } from '../models/invoice-list-query.model';
import { InvoiceFacadeService } from '../services/invoice-facade.service';
import { InvoiceDocumentStore } from '../stores/invoice-document.store';
import { isFinalPaidSale } from '../utils/receipt-eligibility.util';

@Component({
  selector: 'app-invoice-receipts-page',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'smp-page-host' },
  imports: [CommonModule, RouterLink, PageHeaderComponent, BusinessSearchToolbarComponent, EmptyStateComponent, ErrorStateComponent, SkeletonListComponent, SmpPaginationComponent, InvoicePdfPreviewComponent, TranslatePipe, SmpEnumPipe],
  template: `
    <app-page-header class="no-print"
      [eyebrow]="'invoices.receipts_page.eyebrow' | translate"
      [title]="'invoices.receipts_page.title' | translate"
      [description]="'invoices.receipts_page.description' | translate"
    >
      <a class="smp-action-secondary" routerLink="/app/invoices/history">{{ 'invoices.receipts_page.history_btn' | translate }}</a>
    </app-page-header>

    <div class="receipts-workspace">
      <section class="smp-card receipts-list-panel no-print" aria-labelledby="receipts-list-title">
        <div class="list-heading">
          <div>
            <span class="smp-pill">{{ 'invoices.receipts_page.paid_only' | translate }}</span>
            <h3 id="receipts-list-title">{{ 'invoices.receipts_page.list_title' | translate }}</h3>
          </div>
        </div>

        <app-business-search-toolbar
          [searchTerm]="searchTerm()"
          [totalElements]="facade.totalElements()"
          [totalPages]="facade.totalPages()"
          [page]="facade.page()"
          [pageSize]="facade.pageSize()"
          [showPagination]="false"
          [placeholder]="'invoices.receipts_page.search_placeholder' | translate"
          inputName="paidReceiptsSearch"
          (searchChange)="onSearch($event)"
        />

        <app-skeleton-list *ngIf="facade.loading()" [rows]="5" />
        <div class="receipt-list" *ngIf="!facade.loading() && facade.invoices().length; else emptyReceipts">
          <article class="receipt-row" *ngFor="let receipt of facade.invoices(); trackBy: trackById" [class.active]="selectedInvoice()?.id === receipt.id">
            <button class="receipt-select" type="button" [attr.aria-pressed]="selectedInvoice()?.id === receipt.id"
              [attr.aria-label]="'invoices.receipts_page.select_receipt' | translate:{ number: receipt.numeroFacture || receipt.id }"
              (click)="selectReceipt(receipt)">
              <span class="receipt-reference">{{ receipt.numeroFacture || receipt.id }}</span>
              <span>{{ receipt.clientOrSupplier || ('invoices.receipts_page.walk_in' | translate) }}</span>
              <span class="receipt-meta">
                {{ receipt.dateFacture | date: 'medium' }}
                <b>{{ receipt.rawStatus | smpEnum:'invoice_status' }}</b>
              </span>
              <strong>{{ receipt.netAEncaisser != null ? money(receipt.netAEncaisser) : ('financial_breakdown.amount_unavailable' | translate) }}</strong>
            </button>
            <div class="receipt-row-actions">
              <button class="smp-action-secondary smp-action-sm" type="button"
                [attr.aria-expanded]="expandedReceiptId() === receipt.id"
                [attr.aria-controls]="'receipt-lines-' + receipt.id"
                (click)="toggleReceiptDescription(receipt)">
                {{ (expandedReceiptId() === receipt.id ? 'invoices.receipts_page.hide_lines' : 'invoices.receipts_page.show_lines') | translate }}
              </button>
              <button class="smp-action-secondary smp-action-sm receipt-open-action" type="button" (click)="openInvoice(receipt)"
                [attr.aria-label]="'invoices.receipts_page.view_invoice' | translate:{ number: receipt.numeroFacture || receipt.id }">
                {{ 'invoices.receipts_page.open_invoice' | translate }}
              </button>
            </div>
            <div class="receipt-inline-lines" *ngIf="expandedReceiptId() === receipt.id" [id]="'receipt-lines-' + receipt.id">
              <p class="receipt-inline-loading" role="status" *ngIf="loadingExpandedReceiptId() === receipt.id">
                {{ 'invoices.receipts_page.loading_lines' | translate }}
              </p>
              <ul *ngIf="expandedInvoice()?.id === receipt.id">
                <li *ngFor="let line of expandedInvoice()?.lignes ?? []; trackBy: trackByIndex">
                  <span>{{ lineLabel(line) }} <span class="receipt-inline-quantity">× {{ number(line.quantite) }} {{ line.unite }}</span></span>
                  <strong>{{ lineTotalTtc(line) != null ? money(lineTotalTtc(line)!) : ('financial_breakdown.amount_unavailable' | translate) }}</strong>
                </li>
                <li *ngIf="!expandedInvoice()?.lignes?.length" class="receipt-inline-empty">
                  {{ 'invoices.receipts_page.no_lines' | translate }}
                </li>
              </ul>
            </div>
          </article>
        </div>

        <app-error-state *ngIf="facade.error()"
          [title]="'invoices.receipts_page.load_error_title' | translate"
          [description]="facade.error() || ''"
          [retryLabel]="'error.retry_btn' | translate"
          (retry)="loadPage(facade.page())"
        />

        <ng-template #emptyReceipts>
          <app-empty-state *ngIf="!facade.loading() && !facade.error()" icon="PDF"
            [title]="'invoices.receipts_page.empty_title' | translate"
            [description]="'invoices.receipts_page.empty_desc' | translate"
          />
        </ng-template>

        <app-smp-pagination
          class="receipts-pagination"
          *ngIf="!facade.loading() && !facade.error()"
          [page]="facade.page()"
          [totalPages]="facade.totalPages()"
          [totalElements]="facade.totalElements()"
          [pageSize]="facade.pageSize()"
          (pageChange)="loadPage($event)"
        />
      </section>

      <section class="receipt-detail-panel" aria-live="polite">
        <div class="receipt-loading smp-card" *ngIf="loadingPreview()"><app-skeleton-list [rows]="4" /></div>
        <article class="receipt-sheet" *ngIf="selectedInvoice() as invoice">
          <div class="receipt-actions no-print">
            <section class="receipt-format-group" aria-labelledby="receipt-a4-title">
              <h3 id="receipt-a4-title">{{ 'invoices.receipts_page.a4_group' | translate }}</h3>
              <div class="receipt-format-buttons">
                <button class="smp-action-secondary" type="button" [disabled]="documentBusy()" (click)="previewReceipt()">{{ 'invoices.receipts_page.preview_pdf' | translate }}</button>
                <button class="smp-action-secondary" type="button" [disabled]="documentBusy()" (click)="printReceipt()">{{ printing() ? ('invoices.receipts_page.printing' | translate) : ('invoices.receipts_page.print_btn' | translate) }}</button>
                <button class="smp-action-primary" type="button" [disabled]="documentBusy()" (click)="downloadReceipt()">
                  {{ downloading() ? ('invoices.receipts_page.downloading' | translate) : ('invoices.receipts_page.download_pdf' | translate) }}
                </button>
              </div>
            </section>
            <section class="receipt-format-group thermal-format-group" aria-labelledby="receipt-thermal-title">
              <div class="receipt-thermal-heading">
                <h3 id="receipt-thermal-title">{{ 'invoices.receipts_page.thermal_group' | translate }}</h3>
                <label class="receipt-width-control">
                  <span>{{ 'invoices.print_page.paper_width' | translate }}</span>
                  <select [value]="paperWidthMm()" name="receiptPaperWidth" (change)="setPaperWidth($any($event.target).value)">
                    <option value="58">58 mm</option>
                    <option value="80">80 mm</option>
                  </select>
                </label>
              </div>
              <div class="receipt-format-buttons">
                <button class="smp-action-secondary" type="button" [disabled]="documentBusy()" (click)="previewThermalReceipt()">{{ 'invoices.print_page.preview_thermal' | translate }}</button>
                <button class="smp-action-secondary" type="button" [disabled]="documentBusy()" (click)="downloadThermalPdf()">{{ downloading() ? ('invoices.receipts_page.downloading' | translate) : ('invoices.print_page.download_thermal_pdf' | translate) }}</button>
                <button class="smp-action-secondary" type="button" [disabled]="documentBusy()" (click)="downloadEscPos()">{{ downloading() ? ('invoices.receipts_page.downloading' | translate) : ('invoices.print_page.download_escpos' | translate) }}</button>
              </div>
              <p>{{ 'invoices.receipts_page.thermal_no_printer' | translate }}</p>
            </section>
          </div>

          <section class="receipt-pdf-preview" *ngIf="pdfPreviewResource() as preview" [attr.aria-label]="(previewKind() === 'thermal' ? 'invoices.print_page.preview_thermal_title' : 'invoices.receipts_page.preview_title') | translate">
            <app-invoice-pdf-preview [resourceUrl]="preview" [title]="(previewKind() === 'thermal' ? 'invoices.print_page.preview_thermal_title' : 'invoices.receipts_page.preview_title') | translate" />
          </section>

          <div class="receipt-screen-copy" [class.receipt-screen-copy-hidden]="!!pdfPreviewResource()">
            <header class="receipt-header">
              <span class="receipt-brand">{{ invoice.vendeur?.nom || ('invoices.receipts_page.store_name' | translate) }}</span>
              <h2>{{ 'invoices.receipts_page.receipt_title' | translate }}</h2>
              <p *ngIf="invoice.vendeur?.adresse">{{ invoice.vendeur?.adresse }}</p>
              <p *ngIf="invoice.vendeur?.telephone">{{ invoice.vendeur?.telephone }}</p>
            </header>

            <dl class="receipt-identifiers">
              <div>
                <dt>{{ 'invoices.receipts_page.invoice_number' | translate }}</dt>
                <dd>{{ invoice.numeroFacture || invoice.id }}</dd>
              </div>
              <div>
                <dt>{{ 'invoices.receipts_page.date' | translate }}</dt>
                <dd>{{ invoice.dateEmission || invoice.dateCreation | date: 'medium' }}</dd>
              </div>
              <div>
                <dt>{{ 'invoices.receipts_page.customer' | translate }}</dt>
                <dd>{{ invoice.acheteur?.nom || ('invoices.receipts_page.walk_in' | translate) }}</dd>
              </div>
              <div *ngIf="invoice.agentName">
                <dt>{{ 'invoices.receipts_page.agent' | translate }}</dt>
                <dd>{{ invoice.agentName }}</dd>
              </div>
              <div *ngIf="invoice.sessionId">
                <dt>{{ 'invoices.receipts_page.linked_session' | translate }}</dt>
                <dd><a class="receipt-session-link" [routerLink]="['/app/sessions', invoice.sessionId]">{{ invoice.sessionId }}</a></dd>
              </div>
            </dl>

            <div class="receipt-lines">
              <div class="receipt-line receipt-line-heading">
                <span>{{ 'invoices.receipts_page.item' | translate }}</span>
                <span>{{ 'invoices.receipts_page.quantity' | translate }}</span>
                <span>{{ 'invoices.receipts_page.unit_price' | translate }}</span>
                <span>{{ 'invoices.receipts_page.line_total' | translate }}</span>
              </div>
              <div class="receipt-line" *ngFor="let line of invoice.lignes; trackBy: trackByIndex">
                <strong>{{ lineLabel(line) }}</strong>
                <span>{{ number(line.quantite) }} {{ line.unite }}</span>
                <span>
                  {{ line.prixUnitaire != null ? money(line.prixUnitaire) : ('financial_breakdown.amount_unavailable' | translate) }}
                  <small>{{ linePriceBasis(line) | translate }}</small>
                </span>
                <span>{{ lineTotalTtc(line) != null ? money(lineTotalTtc(line)!) : ('financial_breakdown.amount_unavailable' | translate) }}</span>
              </div>
            </div>

            <div class="receipt-totals">
              <div>
                <span>{{ 'invoices.receipts_page.subtotal' | translate }}</span>
                <strong>{{ money(invoice.montantTTC) }}</strong>
              </div>
              <div *ngIf="(invoice.remiseGlobale ?? 0) > 0">
                <span>{{ 'invoices.receipts_page.discount' | translate }}</span>
                <strong>-{{ money(invoice.remiseGlobale) }}</strong>
              </div>
              <div class="receipt-total">
                <span>{{ 'invoices.receipts_page.net_total' | translate }}</span>
                <strong>{{ invoice.netAEncaisser != null ? money(invoice.netAEncaisser) : ('financial_breakdown.amount_unavailable' | translate) }}</strong>
              </div>
              <div>
                <span>{{ 'invoices.receipts_page.payment_method' | translate }}</span>
                <strong>{{ invoice.modePaiement | smpEnum:'payment_mode' }}</strong>
              </div>
              <div>
                <span>{{ 'invoices.receipts_page.paid' | translate }}</span>
                <strong>{{ money(invoice.montantPaye) }}</strong>
              </div>
              <div>
                <span>{{ 'invoices.receipts_page.remaining' | translate }}</span>
                <strong>{{ money(invoice.resteAPayer) }}</strong>
              </div>
            </div>
            <footer class="receipt-footer">{{ 'invoices.receipts_page.thank_you' | translate }}</footer>
          </div>
        </article>

        <app-empty-state *ngIf="!selectedInvoice() && !loadingPreview()" class="no-print" icon="PDF"
          [title]="'invoices.receipts_page.preview_empty_title' | translate"
          [description]="'invoices.receipts_page.preview_empty_desc' | translate"
        />
        <p class="receipt-error smp-error-banner" *ngIf="error()">{{ error() }}</p>
        <p class="receipt-message" role="status" *ngIf="message()">{{ message() }}</p>
      </section>
    </div>
  `,
  styles: [`
    .receipts-workspace{display:grid;grid-template-columns:minmax(320px,.86fr) minmax(0,1.14fr);gap:24px;align-items:start}
    .receipts-list-panel{padding:20px;min-width:0;display:grid;gap:12px}
    .list-heading{display:flex;justify-content:space-between;align-items:center;gap:12px}
    .list-heading h3{margin:9px 0 0;font-size:1.05rem}
    .receipt-list{display:grid;gap:8px}
    .receipt-row{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:8px;align-items:center;border:1px solid var(--smp-border);border-radius:6px;padding:9px;background:var(--smp-surface)}
    .receipt-row.active{border-color:var(--smp-success);background:var(--smp-success-soft)}
    .receipt-select{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:4px 12px;min-width:0;text-align:start;border:0;background:transparent;color:var(--smp-text);cursor:pointer}
    .receipt-select:focus-visible{outline:2px solid var(--smp-primary);outline-offset:2px}
    .receipt-reference{font-weight:800;overflow-wrap:anywhere}
    .receipt-meta{display:flex;gap:8px;align-items:center;color:var(--smp-muted);font-size:.8rem}
    .receipt-meta b{color:var(--smp-success)}
    .receipt-select>strong{grid-column:2;grid-row:1/3;align-self:center;white-space:nowrap;font-variant-numeric:tabular-nums}
    .receipt-row-actions{grid-column:1/-1;display:flex;justify-content:flex-end;gap:8px;flex-wrap:wrap}
    .receipt-inline-lines{grid-column:1/-1;border-top:1px solid var(--smp-border);padding:8px 2px 2px}
    .receipt-inline-lines ul{display:grid;gap:6px;margin:0;padding:0;list-style:none}
    .receipt-inline-lines li{display:flex;justify-content:space-between;gap:12px;align-items:baseline}
    .receipt-inline-lines li>*{min-width:0;overflow-wrap:anywhere}
    .receipt-inline-quantity,.receipt-inline-loading,.receipt-inline-empty{color:var(--smp-muted);font-size:.82rem}
    .receipt-inline-loading,.receipt-inline-empty{margin:0}
    .receipt-detail-panel{min-width:0}
    .receipt-sheet{page:receipt;max-width:800px;margin-inline:auto;padding:28px;background:#fff;color:#17212b;border:1px solid #d8dde3;border-radius:6px;box-shadow:var(--smp-shadow-soft)}
    .receipt-actions{display:grid;gap:12px;margin-bottom:20px}
    .receipt-format-group{display:grid;gap:8px;padding:12px;border:1px solid #d8dde3;border-radius:6px;background:#f8fafb}
    .receipt-format-group h3{margin:0;font-size:.88rem}
    .receipt-format-buttons{display:flex;justify-content:flex-end;gap:8px;flex-wrap:wrap}
    .receipt-thermal-heading{display:flex;justify-content:space-between;align-items:end;gap:12px}
    .receipt-width-control{display:grid;gap:4px;min-width:110px;font-size:.78rem}
    .receipt-width-control select{min-height:36px;border:1px solid var(--smp-border);border-radius:6px;padding:6px;background:var(--smp-surface);color:var(--smp-text)}
    .thermal-format-group p{margin:0;color:var(--smp-muted);font-size:.8rem}
    .receipt-header{text-align:center;padding-bottom:18px;border-bottom:1px dashed #9aa5b1}
    .receipt-brand{font-size:1.2rem;font-weight:800}
    .receipt-header h2{margin:8px 0;font-size:1.35rem}
    .receipt-header p{margin:3px 0;color:#586574}
    .receipt-identifiers{display:grid;grid-template-columns:1fr 1fr;gap:10px 18px;padding:16px 0;margin:0;border-bottom:1px dashed #9aa5b1}
    .receipt-identifiers div{min-width:0}
    .receipt-identifiers dt{font-size:.78rem;color:#586574}
    .receipt-identifiers dd{margin:3px 0 0;font-weight:700;overflow-wrap:anywhere}
    .receipt-identifiers div:last-child{grid-column:1/-1}
    .receipt-lines{display:grid;margin-top:14px}
    .receipt-line{display:grid;grid-template-columns:minmax(0,1.6fr) minmax(84px,.65fr) minmax(100px,.7fr) minmax(100px,.75fr);gap:10px;padding:9px 0;border-bottom:1px solid #e2e7ec;align-items:start}
    .receipt-line>*{min-width:0;overflow-wrap:anywhere}
    .receipt-line>:not(:first-child){text-align:end;font-variant-numeric:tabular-nums}
    .receipt-line-heading{font-size:.75rem;font-weight:800;color:#586574;border-bottom:1px solid #98a3ad}
    .receipt-totals{display:grid;gap:8px;max-width:380px;margin:16px 0 0 auto}
    .receipt-totals>div{display:flex;justify-content:space-between;gap:14px}
    .receipt-total{padding-top:9px;border-top:1px solid #17212b;font-size:1.05rem}
    .receipt-footer{margin-top:25px;padding-top:14px;border-top:1px dashed #9aa5b1;text-align:center;font-weight:700}
    .receipt-session-link{color:var(--smp-primary);text-decoration:none}
    .receipt-session-link:hover{text-decoration:underline}
    .receipt-screen-copy-hidden{display:none}
    .receipt-error{margin-top:12px}
    @media(max-width:1050px){.receipts-workspace{grid-template-columns:1fr}.receipt-sheet{max-width:none}}
    @media(max-width:580px){.receipts-list-panel{padding:12px}.receipt-row{grid-template-columns:1fr}.receipt-row-actions{justify-content:stretch}.receipt-row-actions>*{flex:1 1 140px;justify-content:center}.receipt-sheet{padding:18px 12px}.receipt-line{grid-template-columns:minmax(0,1fr) auto;gap:5px 12px}.receipt-line>:nth-child(1){grid-area:1/1}.receipt-line>:nth-child(2){grid-area:1/2;text-align:end}.receipt-line>:nth-child(3){grid-area:2/1;font-size:.86rem}.receipt-line>:nth-child(4){grid-area:2/2;font-size:.86rem}.receipt-thermal-heading{align-items:stretch;flex-direction:column}.receipt-format-buttons{justify-content:flex-start}.receipt-format-buttons>*{flex:1 1 150px}}
    :host-context(html[dir="rtl"]) .receipt-sheet{direction:rtl}
    :host-context(html[dir="rtl"]) .receipt-line>:not(:first-child){text-align:start}
    :host-context(html[dir="rtl"]) .receipt-totals{margin-inline-start:auto;margin-inline-end:0}
  `],
})
export class InvoiceReceiptsPage {
  readonly facade = inject(InvoiceFacadeService);
  private readonly repository = inject(InvoiceRepository);
  private readonly router = inject(Router);
  private readonly translate = inject(TranslateService);
  private readonly currency = inject(CurrencyService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly documents = inject(InvoiceDocumentStore);

  readonly searchTerm = signal('');
  readonly selectedInvoice = signal<InvoiceDetailResponse | null>(null);
  readonly expandedReceiptId = signal<string | null>(null);
  readonly expandedInvoice = signal<InvoiceDetailResponse | null>(null);
  readonly loadingExpandedReceiptId = signal<string | null>(null);
  readonly loadingPreview = signal(false);
  readonly loadingDocumentPreview = signal(false);
  readonly printing = signal(false);
  readonly downloading = signal(false);
  readonly previewKind = signal<'a4' | 'thermal' | null>(null);
  readonly paperWidthMm = signal<58 | 80>(80);
  readonly error = signal<string | null>(null);
  readonly message = signal<string | null>(null);
  readonly pdfPreviewResource = signal<SafeResourceUrl | null>(null);
  private pdfPreviewObjectUrl: string | null = null;
  readonly trackByIndex = (index: number) => index;
  readonly trackById = (_: number, invoice: InvoiceSummary) => invoice.id;

  constructor() {
    this.destroyRef.onDestroy(() => this.clearPdfPreview());
    this.loadPage(0);
  }

  onSearch(term: string): void {
    this.searchTerm.set(term);
    this.loadPage(0);
  }

  loadPage(page: number): void {
    this.selectedInvoice.set(null);
    this.expandedReceiptId.set(null);
    this.expandedInvoice.set(null);
    this.loadingExpandedReceiptId.set(null);
    this.clearPdfPreview();
    this.error.set(null);
    const query: InvoiceListQuery = {
      page,
      pageSize: 10,
      status: 'PAYEE',
      type: 'VENTE',
      search: this.searchTerm().trim() || undefined,
      sort: 'dateCreation',
      direction: 'DESC',
    };
    this.facade.loadByQuery(query);
  }

  selectReceipt(receipt: InvoiceSummary): void {
    if (!isFinalPaidSale(receipt.typeFacture, receipt.rawStatus)) {
      this.error.set(this.translate.instant('invoices.receipts_page.not_eligible'));
      return;
    }
    this.loadingPreview.set(true);
    this.error.set(null);
    this.message.set(null);
    this.clearPdfPreview();
    this.selectedInvoice.set(null);
    this.repository.getById(receipt.id).pipe(
      takeUntilDestroyed(this.destroyRef),
      finalize(() => this.loadingPreview.set(false)),
    ).subscribe({
      next: (invoice) => {
        if (!isFinalPaidSale(invoice.type, invoice.statut)) {
          this.error.set(this.translate.instant('invoices.receipts_page.not_eligible'));
          return;
        }
        this.selectedInvoice.set(invoice);
      },
      error: () => this.error.set(this.translate.instant('invoices.receipts_page.preview_error')),
    });
  }

  toggleReceiptDescription(receipt: InvoiceSummary): void {
    if (this.expandedReceiptId() === receipt.id) {
      this.expandedReceiptId.set(null);
      this.expandedInvoice.set(null);
      this.loadingExpandedReceiptId.set(null);
      return;
    }
    if (!isFinalPaidSale(receipt.typeFacture, receipt.rawStatus)) {
      this.error.set(this.translate.instant('invoices.receipts_page.not_eligible'));
      return;
    }

    this.expandedReceiptId.set(receipt.id);
    this.expandedInvoice.set(null);
    this.loadingExpandedReceiptId.set(receipt.id);
    this.repository.getById(receipt.id).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (invoice) => {
        if (this.expandedReceiptId() !== receipt.id) return;
        this.loadingExpandedReceiptId.set(null);
        if (!isFinalPaidSale(invoice.type, invoice.statut)) {
          this.error.set(this.translate.instant('invoices.receipts_page.not_eligible'));
          return;
        }
        this.expandedInvoice.set(invoice);
      },
      error: () => {
        if (this.expandedReceiptId() !== receipt.id) return;
        this.loadingExpandedReceiptId.set(null);
        this.error.set(this.translate.instant('invoices.receipts_page.preview_error'));
      },
    });
  }

  openInvoice(receipt: InvoiceSummary): void {
    if (!isFinalPaidSale(receipt.typeFacture, receipt.rawStatus)) {
      this.error.set(this.translate.instant('invoices.receipts_page.not_eligible'));
      return;
    }
    void this.router.navigate(['/app/invoices/sale', receipt.id]);
  }

  downloadReceipt(): void {
    const invoice = this.selectedInvoice();
    if (!invoice || !isFinalPaidSale(invoice.type, invoice.statut) || this.documentBusy()) return;
    this.downloading.set(true);
    this.error.set(null);
    this.message.set(null);
    this.documents.exportA4(invoice.id).pipe(
      takeUntilDestroyed(this.destroyRef),
      finalize(() => this.downloading.set(false)),
    ).subscribe({
      next: (blob) => this.documents.download(blob, `recu-${this.fileReference(invoice)}.pdf`),
      error: () => this.error.set(this.translate.instant('invoices.receipts_page.download_error')),
    });
  }

  previewReceipt(): void {
    this.previewDocument('a4');
  }

  previewThermalReceipt(): void {
    this.previewDocument('thermal');
  }

  previewDocument(kind: 'a4' | 'thermal'): void {
    const invoice = this.selectedInvoice();
    if (!invoice || !isFinalPaidSale(invoice.type, invoice.statut) || this.documentBusy()) return;
    this.loadingDocumentPreview.set(true);
    this.error.set(null);
    this.message.set(null);
    const request = kind === 'thermal'
      ? this.documents.exportThermalPdf(invoice.id, this.paperWidthMm())
      : this.documents.exportA4(invoice.id);
    request.pipe(
      takeUntilDestroyed(this.destroyRef),
      finalize(() => this.loadingDocumentPreview.set(false)),
    ).subscribe({
      next: (blob) => this.setPdfPreview(blob, kind),
      error: () => this.error.set(this.translate.instant(kind === 'thermal' ? 'invoices.print_page.err_thermal_pdf' : 'invoices.receipts_page.preview_error')),
    });
  }

  downloadThermalPdf(): void {
    const invoice = this.selectedInvoice();
    if (!invoice || !isFinalPaidSale(invoice.type, invoice.statut) || this.documentBusy()) return;
    this.downloading.set(true);
    this.error.set(null);
    this.documents.exportThermalPdf(invoice.id, this.paperWidthMm()).pipe(
      takeUntilDestroyed(this.destroyRef),
      finalize(() => this.downloading.set(false)),
    ).subscribe({
      next: (blob) => this.documents.download(blob, `recu-${this.fileReference(invoice)}-${this.paperWidthMm()}mm.pdf`),
      error: () => this.error.set(this.translate.instant('invoices.print_page.err_thermal_pdf')),
    });
  }

  downloadEscPos(): void {
    const invoice = this.selectedInvoice();
    if (!invoice || !isFinalPaidSale(invoice.type, invoice.statut) || this.documentBusy()) return;
    this.downloading.set(true);
    this.error.set(null);
    this.documents.exportEscPos(invoice.id, this.paperWidthMm()).pipe(
      takeUntilDestroyed(this.destroyRef),
      finalize(() => this.downloading.set(false)),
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

  setPaperWidth(value: number): void {
    this.paperWidthMm.set(Number(value) === 58 ? 58 : 80);
    if (this.previewKind() === 'thermal') this.clearPdfPreview();
  }

  documentBusy(): boolean {
    return this.loadingDocumentPreview() || this.downloading() || this.printing();
  }

  printReceipt(): void {
    const invoice = this.selectedInvoice();
    if (!invoice || !isFinalPaidSale(invoice.type, invoice.statut) || this.documentBusy()) return;
    this.printing.set(true);
    this.error.set(null);
    this.message.set(null);
    this.documents.exportA4(invoice.id).pipe(
      switchMap((blob) => from(this.documents.printPdf(blob))),
      takeUntilDestroyed(this.destroyRef),
      finalize(() => this.printing.set(false)),
    ).subscribe({
      next: () => this.message.set(this.translate.instant('invoices.receipts_page.print_opened')),
      error: () => this.error.set(this.translate.instant('invoices.receipts_page.print_error')),
    });
  }

  lineLabel(line: InvoiceLine): string {
    return line.nomProduit || line.designation || line.produitId || this.translate.instant('invoices.receipts_page.unknown_item');
  }

  money(value?: number): string {
    return this.currency.format(value);
  }

  number(value?: number): string {
    return new Intl.NumberFormat(this.currency.locale(), { maximumFractionDigits: 3 }).format(Number(value ?? 0));
  }

  lineTotalTtc(line: InvoiceLine): number | null {
    return line.totalTTC ?? null;
  }

  linePriceBasis(line: InvoiceLine): string {
    if (line.prixTtcSaisi === true || line.taxIncludedInPrice === true) return 'invoices.receipts_page.price_basis_ttc';
    if (line.prixTtcSaisi === false || line.taxIncludedInPrice === false) return 'invoices.receipts_page.price_basis_ht';
    return 'invoices.receipts_page.price_basis_unknown';
  }

  private setPdfPreview(blob: Blob, kind: 'a4' | 'thermal'): void {
    this.clearPdfPreview();
    const preview = this.documents.createPdfPreview(blob);
    this.pdfPreviewObjectUrl = preview.objectUrl;
    this.pdfPreviewResource.set(preview.resourceUrl);
    this.previewKind.set(kind);
  }

  private clearPdfPreview(): void {
    this.documents.releasePdfPreview(this.pdfPreviewObjectUrl);
    this.pdfPreviewObjectUrl = null;
    this.pdfPreviewResource.set(null);
    this.previewKind.set(null);
  }

  private fileReference(invoice: InvoiceDetailResponse): string {
    return (invoice.numeroFacture || invoice.id).replace(/[^\w.-]+/g, '_');
  }
}
