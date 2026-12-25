import { CommonModule } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { SafeResourceUrl } from '@angular/platform-browser';
import { Router, RouterLink } from '@angular/router';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';
import { finalize, from, switchMap } from 'rxjs';
import { AuthSessionService } from '../../../core/services/auth-session.service';
import { CurrencyService } from '../../../core/services/currency.service';
import { SmpFilterBarComponent } from '../../../design-system';
import { EmptyStateComponent } from '../../../shared/ui/empty-state.component';
import { ErrorStateComponent } from '../../../shared/ui/error-state.component';
import { PageHeaderComponent } from '../../../shared/ui/page-header.component';
import { SkeletonListComponent } from '../../../shared/ui/skeleton-list.component';
import { SmpButtonComponent } from '../../../shared/ui/smp-button.component';
import { SmpDocumentActionBarComponent } from '../../../shared/ui/smp-document-action-bar.component';
import { SmpPaginationComponent } from '../../../shared/ui/smp-pagination.component';
import { StatusBadgeComponent } from '../../../shared/ui/status-badge.component';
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
  imports: [
    CommonModule,
    RouterLink,
    PageHeaderComponent,
    SmpFilterBarComponent,
    SmpButtonComponent,
    SmpDocumentActionBarComponent,
    StatusBadgeComponent,
    EmptyStateComponent,
    ErrorStateComponent,
    SkeletonListComponent,
    SmpPaginationComponent,
    InvoicePdfPreviewComponent,
    TranslatePipe,
    SmpEnumPipe,
  ],
  template: `
    <div class="doc-page">
      <app-page-header
        class="no-print"
        [eyebrow]="'invoices.receipts_page.eyebrow' | translate"
        [title]="'invoices.receipts_page.title' | translate"
        [description]="'invoices.receipts_page.description' | translate"
      >
        <a smpButton variant="secondary" routerLink="/app/invoices/history">{{ 'invoices.receipts_page.history_btn' | translate }}</a>
        <a smpButton variant="outline" *ngIf="isAdmin()" routerLink="/app/invoices/print">{{ 'commercial.nav.print' | translate }}</a>
      </app-page-header>

      <section class="no-print">
        <app-smp-filter-bar
          [search]="searchTerm()"
          [placeholder]="'invoices.receipts_page.search_placeholder' | translate"
          [ariaLabel]="'invoices.receipts_page.list_title' | translate"
          [options]="formatFilterOptions()"
          [activeValue]="activeFormat()"
          (searchChange)="onSearch($event)"
          (activeValueChange)="setActiveFormat($event)"
        >
          <ng-container filterBarActions>
            <label class="paper-width-inline" *ngIf="activeFormat() === 'thermal'">
              <span>{{ 'invoices.print_page.paper_width' | translate }}</span>
              <select [value]="paperWidthMm()" name="receiptPaperWidth" (change)="setPaperWidth($any($event.target).value)">
                <option value="58">58 mm</option>
                <option value="80">80 mm</option>
              </select>
            </label>
            <button smpButton variant="ghost" size="sm" [disabled]="facade.loading()" (click)="loadPage(facade.page())">
              {{ 'invoices.print_page.refresh_btn' | translate }}
            </button>
          </ng-container>
        </app-smp-filter-bar>
      </section>

      <div class="doc-workspace">
        <!-- LEFT LIST PANEL -->
        <aside class="smp-card doc-list-panel no-print" aria-labelledby="receipts-list-title">
          <header class="list-head">
            <div>
              <h3 id="receipts-list-title">{{ 'invoices.receipts_page.list_title' | translate }}</h3>
              <small>{{ 'invoices.receipts_page.paid_only' | translate }}</small>
            </div>
            <span class="count-badge">{{ facade.totalElements() }}</span>
          </header>

          <app-skeleton-list *ngIf="facade.loading()" [rows]="5" />

          <div class="doc-list" *ngIf="!facade.loading() && facade.invoices().length; else emptyReceipts">
            <article
              class="doc-row"
              *ngFor="let receipt of facade.invoices(); trackBy: trackById"
              [class.active]="selectedInvoice()?.id === receipt.id"
            >
              <button
                class="doc-select"
                type="button"
                [attr.aria-pressed]="selectedInvoice()?.id === receipt.id"
                [attr.aria-label]="'invoices.receipts_page.select_receipt' | translate:{ number: receipt.numeroFacture || receipt.id }"
                (click)="selectReceipt(receipt)"
              >
                <div class="doc-select-main">
                  <strong class="doc-ref">{{ receipt.numeroFacture || receipt.id }}</strong>
                  <span class="doc-partner">{{ receipt.clientOrSupplier || ('invoices.receipts_page.walk_in' | translate) }}</span>
                  <span class="doc-date">{{ receipt.dateFacture | date: 'medium' }}</span>
                </div>
                <div class="doc-select-side">
                  <app-status-badge [label]="receipt.rawStatus | smpEnum:'invoice_status'" tone="success" />
                  <strong class="doc-amount">{{ receipt.netAEncaisser != null ? money(receipt.netAEncaisser) : ('financial_breakdown.amount_unavailable' | translate) }}</strong>
                </div>
              </button>

              <div class="doc-row-actions">
                <button
                  smpButton
                  variant="ghost"
                  size="sm"
                  [attr.aria-expanded]="expandedReceiptId() === receipt.id"
                  [attr.aria-controls]="'receipt-lines-' + receipt.id"
                  (click)="toggleReceiptDescription(receipt)"
                >
                  {{ (expandedReceiptId() === receipt.id ? 'invoices.receipts_page.hide_lines' : 'invoices.receipts_page.show_lines') | translate }}
                </button>
                <button
                  smpButton
                  variant="secondary"
                  size="sm"
                  (click)="openInvoice(receipt)"
                  [attr.aria-label]="'invoices.receipts_page.view_invoice' | translate:{ number: receipt.numeroFacture || receipt.id }"
                >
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
                    <strong class="mono">{{ lineTotalTtc(line) != null ? money(lineTotalTtc(line)!) : ('financial_breakdown.amount_unavailable' | translate) }}</strong>
                  </li>
                  <li *ngIf="!expandedInvoice()?.lignes?.length" class="receipt-inline-empty">
                    {{ 'invoices.receipts_page.no_lines' | translate }}
                  </li>
                </ul>
              </div>
            </article>
          </div>

          <app-error-state
            *ngIf="facade.error()"
            [title]="'invoices.receipts_page.load_error_title' | translate"
            [description]="facade.error() || ''"
            [retryLabel]="'error.retry_btn' | translate"
            (retry)="loadPage(facade.page())"
          />

          <ng-template #emptyReceipts>
            <app-empty-state
              *ngIf="!facade.loading() && !facade.error()"
              icon="PDF"
              [title]="'invoices.receipts_page.empty_title' | translate"
              [description]="'invoices.receipts_page.empty_desc' | translate"
            />
          </ng-template>

          <app-smp-pagination
            *ngIf="!facade.loading() && !facade.error()"
            [page]="facade.page()"
            [totalPages]="facade.totalPages()"
            [totalElements]="facade.totalElements()"
            [pageSize]="facade.pageSize()"
            (pageChange)="loadPage($event)"
          />
        </aside>

        <!-- RIGHT PREVIEW & ACTION PANEL -->
        <main class="doc-preview-panel" aria-live="polite">
          <div class="smp-card preview-loading" *ngIf="loadingPreview()">
            <app-skeleton-list [rows]="4" />
          </div>

          <section class="smp-card doc-stage" *ngIf="selectedInvoice() as invoice">
            <!-- SHARED DOCUMENT ACTION BAR -->
            <app-smp-document-action-bar
              class="no-print"
              [label]="'invoices.receipts_page.receipt_title' | translate"
              [reference]="invoice.numeroFacture || invoice.id"
              [statusLabel]="invoice.statut | smpEnum:'invoice_status'"
              statusTone="success"
              [hint]="activeFormat() === 'thermal' ? ('invoices.receipts_page.thermal_no_printer' | translate) : ('invoices.print_page.receipt_available' | translate)"
            >
              <a smpButton variant="ghost" size="sm" [routerLink]="['/app/invoices/sale', invoice.id]">
                {{ 'invoices.receipts_page.open_invoice' | translate }}
              </a>
              <a smpButton variant="outline" size="sm" *ngIf="isAdmin()" [routerLink]="['/app/invoices/print', invoice.id]">
                {{ 'commercial.nav.print' | translate }}
              </a>
              <ng-container *ngIf="activeFormat() === 'a4'">
                <button smpButton variant="secondary" size="sm" [loading]="loadingDocumentPreview()" [disabled]="documentBusy()" (click)="previewReceipt()">
                  {{ 'invoices.receipts_page.preview_pdf' | translate }}
                </button>
                <button smpButton variant="secondary" size="sm" [loading]="printing()" [disabled]="documentBusy()" (click)="printReceipt()">
                  {{ printing() ? ('invoices.receipts_page.printing' | translate) : ('invoices.receipts_page.print_btn' | translate) }}
                </button>
                <button smpButton variant="primary" size="sm" [loading]="downloading()" [disabled]="documentBusy()" (click)="downloadReceipt()">
                  {{ downloading() ? ('invoices.receipts_page.downloading' | translate) : ('invoices.receipts_page.download_pdf' | translate) }}
                </button>
              </ng-container>
              <ng-container *ngIf="activeFormat() === 'thermal'">
                <button smpButton variant="secondary" size="sm" [loading]="loadingDocumentPreview()" [disabled]="documentBusy()" (click)="previewThermalReceipt()">
                  {{ 'invoices.print_page.preview_thermal' | translate }}
                </button>
                <button smpButton variant="secondary" size="sm" [loading]="downloading()" [disabled]="documentBusy()" (click)="downloadEscPos()">
                  {{ 'invoices.print_page.download_escpos' | translate }}
                </button>
                <button smpButton variant="primary" size="sm" [loading]="downloading()" [disabled]="documentBusy()" (click)="downloadThermalPdf()">
                  {{ 'invoices.print_page.download_thermal_pdf' | translate }}
                </button>
              </ng-container>
            </app-smp-document-action-bar>

            <!-- PDF PREVIEW FRAME -->
            <section class="receipt-pdf-preview" *ngIf="pdfPreviewResource() as preview">
              <div class="preview-toolbar no-print">
                <span class="preview-kind-label">
                  {{ (previewKind() === 'thermal' ? 'invoices.print_page.preview_thermal_title' : 'invoices.receipts_page.preview_title') | translate }}
                </span>
                <button smpButton variant="ghost" size="sm" (click)="clearPdfPreview()">
                  {{ 'commercial.common.back_to_list' | translate }}
                </button>
              </div>
              <app-invoice-pdf-preview
                [resourceUrl]="preview"
                [title]="(previewKind() === 'thermal' ? 'invoices.print_page.preview_thermal_title' : 'invoices.receipts_page.preview_title') | translate"
              />
            </section>

            <!-- FAITHFUL HTML RECEIPT COPY -->
            <article class="receipt-sheet" *ngIf="!pdfPreviewResource()">
              <header class="receipt-header">
                <span class="receipt-brand">{{ invoice.vendeur?.nom || ('invoices.receipts_page.store_name' | translate) }}</span>
                <h2>{{ 'invoices.receipts_page.receipt_title' | translate }}</h2>
                <p *ngIf="invoice.vendeur?.adresse">{{ invoice.vendeur?.adresse }}</p>
                <p *ngIf="invoice.vendeur?.telephone">{{ invoice.vendeur?.telephone }}</p>
              </header>

              <dl class="receipt-identifiers">
                <div>
                  <dt>{{ 'invoices.receipts_page.invoice_number' | translate }}</dt>
                  <dd class="mono">{{ invoice.numeroFacture || invoice.id }}</dd>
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
                  <strong class="mono">{{ money(invoice.montantTTC) }}</strong>
                </div>
                <div *ngIf="(invoice.remiseGlobale ?? 0) > 0">
                  <span>{{ 'invoices.receipts_page.discount' | translate }}</span>
                  <strong class="mono">-{{ money(invoice.remiseGlobale) }}</strong>
                </div>
                <div class="receipt-total">
                  <span>{{ 'invoices.receipts_page.net_total' | translate }}</span>
                  <strong class="mono">{{ invoice.netAEncaisser != null ? money(invoice.netAEncaisser) : ('financial_breakdown.amount_unavailable' | translate) }}</strong>
                </div>
                <div>
                  <span>{{ 'invoices.receipts_page.payment_method' | translate }}</span>
                  <strong>{{ invoice.modePaiement | smpEnum:'payment_mode' }}</strong>
                </div>
                <div>
                  <span>{{ 'invoices.receipts_page.paid' | translate }}</span>
                  <strong class="mono">{{ money(invoice.montantPaye) }}</strong>
                </div>
                <div>
                  <span>{{ 'invoices.receipts_page.remaining' | translate }}</span>
                  <strong class="mono">{{ money(invoice.resteAPayer) }}</strong>
                </div>
              </div>

              <footer class="receipt-footer">{{ 'invoices.receipts_page.thank_you' | translate }}</footer>
            </article>
          </section>

          <div class="smp-card empty-stage no-print" *ngIf="!selectedInvoice() && !loadingPreview()">
            <app-empty-state
              icon="PDF"
              [title]="'invoices.receipts_page.preview_empty_title' | translate"
              [description]="'invoices.receipts_page.preview_empty_desc' | translate"
            />
          </div>

          <p class="smp-error-banner no-print" *ngIf="error()">{{ error() }}</p>
          <p class="status-feedback success no-print" role="status" *ngIf="message()">{{ message() }}</p>
        </main>
      </div>
    </div>
  `,
  styles: [`
    .doc-page { display: grid; gap: 12px; min-width: 0; }
    .doc-workspace { display: grid; grid-template-columns: minmax(320px, 0.85fr) minmax(0, 1.55fr); gap: 16px; align-items: start; }
    .doc-list-panel { padding: 14px; display: grid; gap: 12px; min-width: 0; position: sticky; top: 12px; }
    .list-head { display: flex; justify-content: space-between; align-items: flex-start; gap: 10px; }
    .list-head h3 { margin: 0; font-size: 0.96rem; font-weight: 800; color: var(--smp-text); }
    .list-head small { color: var(--smp-muted); font-size: 0.76rem; }
    .count-badge { display: inline-grid; place-items: center; min-width: 28px; height: 24px; padding: 0 8px; border-radius: 999px; background: var(--smp-primary-soft); color: var(--smp-primary); font-size: 0.76rem; font-weight: 800; font-variant-numeric: tabular-nums; }
    .paper-width-inline { display: inline-flex; align-items: center; gap: 6px; font-size: 0.76rem; font-weight: 600; color: var(--smp-muted); }
    .paper-width-inline select { min-height: 32px; border: 1px solid var(--smp-border); border-radius: var(--smp-radius-xs, 6px); padding: 0 8px; background: var(--smp-surface); color: var(--smp-text); font: inherit; }

    .doc-list { display: grid; gap: 8px; max-height: 62vh; overflow: auto; padding-inline-end: 2px; }
    .doc-row { display: grid; gap: 8px; border: 1px solid var(--smp-border); border-radius: var(--smp-radius-sm, 8px); padding: 10px; background: var(--smp-surface); transition: border-color 140ms ease, background 140ms ease; }
    .doc-row:hover { border-color: var(--smp-border-strong); background: var(--smp-surface-soft); }
    .doc-row.active { border-color: var(--smp-primary); border-inline-start: 3px solid var(--smp-primary); background: var(--smp-primary-soft); }
    .doc-select { display: flex; justify-content: space-between; gap: 10px; align-items: flex-start; border: 0; padding: 0; background: transparent; color: var(--smp-text); text-align: start; cursor: pointer; width: 100%; }
    .doc-select:focus-visible { outline: 2px solid var(--smp-primary); outline-offset: 2px; border-radius: 4px; }
    .doc-select-main { display: grid; gap: 2px; min-width: 0; }
    .doc-ref { font-size: 0.88rem; font-weight: 800; overflow-wrap: anywhere; font-variant-numeric: tabular-nums; }
    .doc-partner { font-size: 0.8rem; color: var(--smp-text-secondary); overflow-wrap: anywhere; }
    .doc-date { font-size: 0.72rem; color: var(--smp-muted); }
    .doc-select-side { display: grid; justify-items: end; gap: 5px; flex: 0 0 auto; }
    .doc-amount { font-size: 0.88rem; font-weight: 800; font-variant-numeric: tabular-nums; white-space: nowrap; }
    .doc-row-actions { display: flex; justify-content: flex-end; gap: 6px; flex-wrap: wrap; border-top: 1px solid var(--smp-border-soft, var(--smp-border)); padding-top: 8px; }

    .receipt-inline-lines { border-top: 1px dashed var(--smp-border); padding-top: 8px; }
    .receipt-inline-lines ul { display: grid; gap: 5px; margin: 0; padding: 0; list-style: none; }
    .receipt-inline-lines li { display: flex; justify-content: space-between; gap: 10px; align-items: baseline; font-size: 0.8rem; }
    .receipt-inline-quantity, .receipt-inline-loading, .receipt-inline-empty { color: var(--smp-muted); font-size: 0.76rem; }
    .receipt-inline-loading, .receipt-inline-empty { margin: 0; }

    .doc-preview-panel { display: grid; gap: 12px; min-width: 0; }
    .doc-stage { padding: 14px; display: grid; gap: 14px; min-width: 0; }
    .preview-loading, .empty-stage { padding: 24px; }
    .preview-toolbar { display: flex; justify-content: space-between; align-items: center; gap: 10px; margin-bottom: 8px; }
    .preview-kind-label { font-size: 0.78rem; font-weight: 700; color: var(--smp-muted); text-transform: uppercase; letter-spacing: 0.04em; }

    .receipt-sheet { page: receipt; max-width: 760px; width: 100%; margin-inline: auto; padding: 26px; background: #fff; color: #17212b; border: 1px solid #d8dde3; border-radius: var(--smp-radius-sm, 8px); box-shadow: var(--smp-shadow-soft); }
    .receipt-header { text-align: center; padding-bottom: 16px; border-bottom: 1px dashed #9aa5b1; }
    .receipt-brand { font-size: 1.15rem; font-weight: 800; }
    .receipt-header h2 { margin: 6px 0; font-size: 1.25rem; }
    .receipt-header p { margin: 2px 0; color: #586574; font-size: 0.86rem; }
    .receipt-identifiers { display: grid; grid-template-columns: 1fr 1fr; gap: 10px 18px; padding: 14px 0; margin: 0; border-bottom: 1px dashed #9aa5b1; }
    .receipt-identifiers div { min-width: 0; }
    .receipt-identifiers dt { font-size: 0.74rem; color: #586574; text-transform: uppercase; letter-spacing: 0.04em; }
    .receipt-identifiers dd { margin: 2px 0 0; font-weight: 700; overflow-wrap: anywhere; }
    .receipt-lines { display: grid; margin-top: 12px; }
    .receipt-line { display: grid; grid-template-columns: minmax(0, 1.6fr) minmax(84px, 0.65fr) minmax(100px, 0.7fr) minmax(100px, 0.75fr); gap: 10px; padding: 8px 0; border-bottom: 1px solid #e2e7ec; align-items: start; font-size: 0.88rem; }
    .receipt-line > :not(:first-child) { text-align: end; font-variant-numeric: tabular-nums; }
    .receipt-line small { display: block; color: #586574; font-size: 0.72rem; }
    .receipt-line-heading { font-size: 0.72rem; font-weight: 800; text-transform: uppercase; color: #586574; border-bottom: 1px solid #98a3ad; }
    .receipt-totals { display: grid; gap: 7px; max-width: 360px; margin: 16px 0 0 auto; font-size: 0.9rem; }
    .receipt-totals > div { display: flex; justify-content: space-between; gap: 14px; }
    .receipt-total { padding-top: 8px; border-top: 1px solid #17212b; font-size: 1.04rem; }
    .receipt-footer { margin-top: 22px; padding-top: 12px; border-top: 1px dashed #9aa5b1; text-align: center; font-weight: 700; font-size: 0.86rem; }
    .receipt-session-link { color: var(--smp-primary); text-decoration: none; }
    .receipt-session-link:hover { text-decoration: underline; }
    .status-feedback { margin: 0; padding: 10px 12px; border-radius: var(--smp-radius-sm, 8px); font-weight: 700; font-size: 0.84rem; }
    .status-feedback.success { background: var(--smp-success-soft); border: 1px solid var(--smp-success); color: var(--smp-success-deep, var(--smp-success)); }
    .mono { font-variant-numeric: tabular-nums; }

    :host-context(html[dir="rtl"]) .receipt-sheet { direction: rtl; }
    :host-context(html[dir="rtl"]) .receipt-line > :not(:first-child) { text-align: start; }
    :host-context(html[dir="rtl"]) .receipt-totals { margin-inline-start: auto; margin-inline-end: 0; }
    :host-context(html[dir="rtl"]) .doc-select-side { justify-items: start; }

    @media (max-width: 1120px) {
      .doc-workspace { grid-template-columns: 1fr; }
      .doc-list-panel { position: static; }
      .receipt-sheet { max-width: none; }
    }
    @media (max-width: 600px) {
      .receipt-sheet { padding: 16px 12px; }
      .receipt-identifiers { grid-template-columns: 1fr; }
      .receipt-line { grid-template-columns: minmax(0, 1fr) auto; gap: 4px 10px; }
      .doc-select { flex-direction: column; }
      .doc-select-side { justify-items: start; }
    }
  `],
})
export class InvoiceReceiptsPage {
  readonly facade = inject(InvoiceFacadeService);
  private readonly authSession = inject(AuthSessionService);
  private readonly repository = inject(InvoiceRepository);
  private readonly router = inject(Router);
  private readonly translate = inject(TranslateService);
  private readonly currency = inject(CurrencyService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly documents = inject(InvoiceDocumentStore);

  readonly isAdmin = computed(() => this.authSession.role() === 'ADMIN');

  readonly searchTerm = signal('');
  readonly activeFormat = signal<'a4' | 'thermal'>('a4');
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

  readonly formatFilterOptions = computed(() => [
    { value: 'a4', label: this.translate.instant('invoices.receipts_page.a4_group') },
    { value: 'thermal', label: this.translate.instant('invoices.receipts_page.thermal_group') },
  ]);

  constructor() {
    this.destroyRef.onDestroy(() => this.clearPdfPreview());
    this.loadPage(0);
  }

  setActiveFormat(value: string): void {
    const next = value === 'thermal' ? 'thermal' : 'a4';
    if (this.activeFormat() === next) return;
    this.activeFormat.set(next);
    this.clearPdfPreview();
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

  clearPdfPreview(): void {
    this.documents.releasePdfPreview(this.pdfPreviewObjectUrl);
    this.pdfPreviewObjectUrl = null;
    this.pdfPreviewResource.set(null);
    this.previewKind.set(null);
  }

  private setPdfPreview(blob: Blob, kind: 'a4' | 'thermal'): void {
    this.clearPdfPreview();
    const preview = this.documents.createPdfPreview(blob);
    this.pdfPreviewObjectUrl = preview.objectUrl;
    this.pdfPreviewResource.set(preview.resourceUrl);
    this.previewKind.set(kind);
  }

  private fileReference(invoice: InvoiceDetailResponse): string {
    return (invoice.numeroFacture || invoice.id).replace(/[^\w.-]+/g, '_');
  }
}
