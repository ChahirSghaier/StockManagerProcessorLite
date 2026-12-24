import { CommonModule } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, ChangeDetectorRef, Component, DestroyRef, OnInit, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';
import { Subject, catchError, debounceTime, distinctUntilChanged, of } from 'rxjs';
import { EmptyStateComponent } from '../../../shared/ui/empty-state.component';
import { ErrorStateComponent } from '../../../shared/ui/error-state.component';
import { NumericPadComponent } from '../../../shared/ui/numeric-pad.component';
import { PageHeaderComponent } from '../../../shared/ui/page-header.component';
import { SkeletonListComponent } from '../../../shared/ui/skeleton-list.component';
import { SmpButtonComponent } from '../../../shared/ui/smp-button.component';
import { SmpFieldComponent } from '../../../shared/ui/smp-field.component';
import { ConfirmModalComponent } from '../../../shared/ui/confirm-modal.component';
import { getErrorMessage, mapBackendError } from '../../../shared/forms/form-error.mapper';
import { InvoiceRepository } from '../data/invoice.repository';
import { InvoiceDetailResponse, InvoiceLine, InvoiceReturnRequest, InvoiceReturnResponse, InvoiceSummary } from '../models/invoice.model';
import { CurrencyService } from '../../../core/services/currency.service';
import { SmpEnumPipe } from '../../../shared/pipes/smp-enum.pipe';
import { EMPTY_PAGE, PagedResponse } from '../../../core/models/paged-response.model';
import { StockLocationSummary } from '../../stock/models/stock.model';
import { LocationStore } from '../../stock/stores/location.store';
import { InvoiceIntentFactory } from '../services/invoice-intent.factory';
import { canReturnInvoiceByRawStatus } from '../utils/return-eligibility.util';
import { getInvoiceStatusTone } from '../utils/payment-status.util';
import { unitLabel } from '../../products/models/product.model';
import { isFinalPaidSale } from '../utils/receipt-eligibility.util';

@Component({
  selector: 'app-invoice-return-page',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CommonModule, FormsModule, RouterLink, PageHeaderComponent, NumericPadComponent, EmptyStateComponent, ErrorStateComponent, SkeletonListComponent, SmpButtonComponent, SmpFieldComponent, ConfirmModalComponent, TranslatePipe, SmpEnumPipe],
  template: `
    <app-page-header
      [eyebrow]="'invoices.return_page.header_eyebrow' | translate"
      [title]="'invoices.return_page.header_title' | translate"
      [description]="'invoices.return_page.header_desc' | translate"
    >
      <a class="smp-action-secondary" routerLink="/app/invoices">{{ 'invoices.return_page.back_btn' | translate }}</a>
      <button smpButton variant="secondary" type="button" *ngIf="canDownloadCurrentReceipt()" (click)="downloadPdf()">{{ 'invoices.return_page.pdf_btn' | translate }}</button>
    </app-page-header>

    <section class="lookup smp-card" *ngIf="!invoice() && !directInvoiceMode()">
      <div>
        <span class="smp-pill">{{ 'invoices.return_page.lookup_pill' | translate }}</span>
        <h3>{{ 'invoices.return_page.lookup_title' | translate }}</h3>
        <p>{{ 'invoices.return_page.lookup_desc' | translate }}</p>
      </div>
      <app-smp-field [label]="'invoices.return_page.lookup_label' | translate">
        <input [ngModel]="invoiceSearch" (ngModelChange)="onInvoiceSearchChange($event)" name="invoiceSearch" placeholder="{{ 'invoices.return_page.lookup_ph' | translate }}" />
      </app-smp-field>
      <button smpButton variant="secondary" type="button" [disabled]="loadingRecent()" (click)="loadRecentInvoices()">{{ 'invoices.return_page.refresh_btn' | translate }}</button>
    </section>

    <div class="smp-card" *ngIf="!invoice() && invoiceLoadError() as msg">
      <app-error-state [title]="'error.default_title' | translate" [description]="msg" [retryLabel]="'error.retry_btn' | translate" (retry)="loadInvoice()" />
    </div>

    <section class="invoice-picker smp-card" *ngIf="!invoice() && !directInvoiceMode()">
      <div class="panel-head">
        <div>
          <span class="smp-pill">{{ 'invoices.return_page.picker_pill' | translate }}</span>
          <h3>{{ 'invoices.return_page.picker_title' | translate }}</h3>
        </div>
        <div class="panel-head-right">
          <small>{{ filteredInvoices().length }} {{ 'invoices.return_page.invoice_count' | translate }}</small>
        </div>
      </div>

      <app-skeleton-list *ngIf="loadingRecent()" [rows]="4" />
      <app-error-state *ngIf="!loadingRecent() && recentInvoicesError() as listError"
        [title]="'error.default_title' | translate" [description]="listError"
        [retryLabel]="'error.retry_btn' | translate" (retry)="loadRecentInvoices(invoicePage().page)" />

      <div class="invoice-choice-list" *ngIf="!loadingRecent() && !recentInvoicesError() && filteredInvoices().length; else emptyInvoiceChoices">
        <button type="button" *ngFor="let item of filteredInvoices(); trackBy: trackByIndex" [class]="(item.typeFacture || 'VENTE').toLowerCase()" (click)="selectInvoice(item)">
          <span class="type">{{ 'invoices.return_page.sale_type' | translate }}</span>
          <div>
            <strong>{{ item.numeroFacture || ('invoices.return_page.invoice_no_num' | translate) }}</strong>
            <small>{{ item.clientOrSupplier || ('invoices.return_page.partner_unknown' | translate) }} - {{ item.dateFacture | date: 'medium' }}</small>
          </div>
          <b *ngIf="item.rawStatus" [ngClass]="getInvoiceStatusTone(item.rawStatus)">{{ item.rawStatus | smpEnum:'invoice_status' }}</b>
          <strong>{{ money(item.totalTtc) }}</strong>
        </button>
      </div>

      <div class="pager" *ngIf="!loadingRecent() && invoicePage().totalPages > 1">
        <small>{{ invoicePage().page + 1 }} / {{ invoicePage().totalPages }}</small>
        <button smpButton variant="secondary" type="button" [disabled]="!invoicePage().hasPrevious" (click)="loadInvoicePage(invoicePage().page - 1)">{{ 'stock.dashboard.prev' | translate }}</button>
        <button smpButton variant="secondary" type="button" [disabled]="!invoicePage().hasNext" (click)="loadInvoicePage(invoicePage().page + 1)">{{ 'stock.dashboard.next' | translate }}</button>
      </div>

      <ng-template #emptyInvoiceChoices>
        <app-empty-state
          *ngIf="!loadingRecent() && !recentInvoicesError()"
          icon="FAC"
          [title]="'invoices.return_page.empty_title' | translate"
          [description]="'invoices.return_page.empty_desc' | translate"
        />
      </ng-template>
    </section>
    <section class="return-context-line" *ngIf="invoice() as current" [attr.aria-label]="'invoices.return_page.context_aria' | translate">
      <div>
        <span>{{ 'invoices.return_page.ctx_invoice' | translate }}</span>
        <strong>{{ current.numeroFacture || current.id }}</strong>
        <small>{{ invoiceParty(current) }}</small>
      </div>
      <div>
        <span>{{ 'invoices.return_page.ctx_stock' | translate }}</span>
        <strong>{{ stockReturnLabel(current) }}</strong>
        <small>{{ 'invoices.return_page.ctx_location' | translate }}</small>
      </div>
      <div>
        <span>{{ 'invoices.return_page.ctx_returnable' | translate }}</span>
        <strong>{{ returnStats().returnableLines }} {{ 'invoices.return_page.line_count' | translate }}</strong>
        <small>{{ returnStats().returnedQuantity }} {{ 'invoices.return_page.already_returned' | translate }}</small>
      </div>
      <div>
        <span>{{ 'invoices.return_page.ctx_credits' | translate }}</span>
        <strong>{{ money(returnStats().returnedAmount) }}</strong>
        <small>{{ returnStats().decision }}</small>
      </div>
    </section>

    <app-skeleton-list *ngIf="loading()" [rows]="6" />

    <section class="workspace" *ngIf="!loading() && invoice() as current">
      <article class="smp-card invoice-summary">
        <div>
          <span class="smp-pill">{{ 'invoices.return_page.summary_pill' | translate }}</span>
          <h3><bdi dir="ltr">{{ current.numeroFacture || current.id }}</bdi></h3>
          <p class="invoice-meta">
            <span>{{ invoiceParty(current) }}</span>
            <span>{{ current.dateEmission || current.dateCreation | date: 'mediumDate' }}</span>
          </p>
        </div>
        <div class="status-grid">
          <span><b>{{ 'invoices.return_page.status_label' | translate }}</b>{{ current.statut | smpEnum:'invoice_status' }}</span>
          <span><b>{{ 'invoices.return_page.invoice_total' | translate }}</b>{{ money(current.montantTTC) }}</span>
          <span><b>{{ 'invoices.return_page.vat_label' | translate }}</b>{{ current.tvaApplicable === false ? ('invoices.return_page.vat_none' | translate) : money(current.tva) }}</span>
          <span><b>{{ 'invoices.return_page.doc_label' | translate }}</b>{{ current.hasDocument ? (current.documentNom || ('invoices.return_page.doc_attached' | translate)) : ('invoices.return_page.doc_none' | translate) }}</span>
        </div>
      </article>

      <article class="smp-card lines-card">
        <div class="panel-head">
          <div>
            <span class="smp-pill">{{ 'invoices.return_page.lines_pill' | translate }}</span>
            <h3>{{ 'invoices.return_page.lines_title' | translate }}</h3>
          </div>
          <small>{{ current.lignes?.length || 0 }} {{ 'invoices.return_page.lines_count' | translate }}</small>
        </div>

        <div class="line-table" *ngIf="current.lignes?.length; else emptyLines">
          <button
            class="line-row"
            type="button"
            *ngFor="let line of current.lignes; let index = index; trackBy: trackByIndex"
            [class.selected]="selectedLineIndex === index"
            [attr.aria-pressed]="selectedLineIndex === index"
            [disabled]="saving() || !line.produitId || remainingReturnQuantity(line, index) <= 0"
            (click)="selectLine(index, line)"
          >
            <span class="index">{{ index + 1 }}</span>
            <div>
              <strong>{{ lineLabel(line) }}</strong>
              <div class="line-facts">
                <span><b>{{ 'invoices.return_page.sold_label' | translate }}</b> {{ line.quantite || 0 }} {{ unitLabel(line.unite || '') }}</span>
                <span><b>{{ 'invoices.return_page.already_returned_label' | translate }}</b> {{ returnedQuantityForLine(line, index) }} {{ unitLabel(line.unite || '') }}</span>
                <span><b>{{ 'invoices.return_page.line_location' | translate }}</b> {{ line.localisation || ('invoices.return_page.location_unknown' | translate) }}</span>
              </div>
            </div>
            <b class="line-available">{{ remainingReturnQuantity(line, index) }} {{ unitLabel(line.unite || '') }} {{ 'invoices.return_page.available' | translate }}</b>
            <strong class="line-amount"><span>{{ 'invoices.return_page.line_amount' | translate }}</span>{{ money(line.sousTotal) }}</strong>
          </button>
        </div>

        <ng-template #emptyLines>
          <app-empty-state icon="LIN" [title]="'invoices.return_page.empty_lines_title' | translate" [description]="'invoices.return_page.empty_lines_desc' | translate" />
        </ng-template>
      </article>

      <article class="smp-card return-form">
        <div>
          <span class="smp-pill">{{ 'invoices.return_page.form_pill' | translate }}</span>
          <h3>{{ 'invoices.return_page.form_title' | translate }}</h3>
          <p>{{ 'invoices.return_page.form_desc' | translate }}</p>
        </div>

        <div class="form-grid">
          <div class="selected-return-product">
            <span>{{ 'invoices.return_page.form_selected' | translate }}</span>
            <strong>{{ selectedReturnProductLabel() }}</strong>
          </div>
          <app-smp-field [label]="'invoices.return_page.form_unit' | translate" [required]="true">
            <select [(ngModel)]="returnForm.unite" name="unite" class="smp-input" [disabled]="saving() || selectedLineIndex === null" [attr.aria-invalid]="unitError() ? 'true' : null" [attr.aria-describedby]="unitError() ? 'return-unit-error' : null">
              <option *ngFor="let u of availableReturnUnits(); trackBy: trackByIndex" [value]="u">
                {{ unitLabel(u) }}
              </option>
            </select>
            <span *ngIf="unitError() as unitMessage" id="return-unit-error" class="field-error" role="alert">{{ unitMessage }}</span>
          </app-smp-field>
          <app-smp-field [label]="'invoices.return_page.form_qty' | translate" [required]="true" [error]="quantityError()" [errorId]="'return-quantity-error'">
            <input id="return-quantity" type="number" min="0.001" step="0.001" [(ngModel)]="returnForm.quantite" name="quantite" [disabled]="saving()" [attr.aria-invalid]="quantityError() ? 'true' : null" [attr.aria-describedby]="quantityError() ? 'return-quantity-error' : null" />
          </app-smp-field>
          <div class="quantity-pad">
            <app-numeric-pad
              mode="QUANTITY"
              [contextLabel]="'invoices.return_page.form_qty' | translate"
              [contextDescription]="returnPadContextDescription()"
              [value]="returnForm.quantite"
              [unit]="unitLabel(returnForm.unite || 'PIECE')"
              [max]="selectedLineRemainingQuantity()"
              [maxLabel]="'invoices.return_page.available' | translate"
              [maxFractionDigits]="3"
              [locale]="numericPadLocale()"
              [error]="quantityError()"
              [disabled]="saving()"
              (valueChange)="onReturnPadValueChange($event)"
            />
          </div>
          <fieldset class="location-field" [class.has-error]="!!locationError()"
            [disabled]="saving() || locationStore.loading()"
            [attr.aria-describedby]="locationError() ? 'return-location-hint return-location-error' : 'return-location-hint'">
            <legend>
              {{ 'invoices.return_page.form_location' | translate }}
              <span class="location-required" aria-hidden="true">*</span>
            </legend>
            <p id="return-location-hint" class="location-hint">{{ 'invoices.return_page.form_location_hint' | translate }}</p>

            <p class="location-state" *ngIf="locationStore.loading()" role="status" aria-live="polite">
              {{ 'invoices.return_page.form_location_loading' | translate }}
            </p>
            <div class="location-load-error" *ngIf="!locationStore.loading() && locationStore.error()" role="alert">
              <span>{{ 'invoices.return_page.form_location_load_error' | translate }}</span>
              <button smpButton variant="secondary" type="button" (click)="reloadLocations()">{{ 'common.retry' | translate }}</button>
            </div>
            <p class="location-empty" *ngIf="!locationStore.loading() && !locationStore.error() && !activeLocations().length" role="status">
              {{ 'invoices.return_page.form_location_empty' | translate }}
            </p>

            <div class="location-options" role="group" [attr.aria-label]="'invoices.return_page.form_location' | translate"
              *ngIf="!locationStore.loading() && !locationStore.error() && activeLocations().length">
              <label class="location-option" *ngFor="let loc of activeLocations(); let i = index; trackBy: trackByIndex"
                [class.selected]="returnForm.localisation === loc.code">
                <input type="radio" name="returnLocation" [id]="'return-location-' + i" [value]="loc.code"
                  [(ngModel)]="returnForm.localisation" [disabled]="saving()" required
                  [attr.aria-invalid]="locationError() ? 'true' : null"
                  [attr.aria-describedby]="locationError() ? 'return-location-error' : 'return-location-hint'" />
                <span class="location-option-copy">
                  <strong>{{ loc.label || loc.code }}</strong>
                  <small><bdi dir="ltr">{{ locationPathLabel(loc) }}</bdi></small>
                </span>
                <span class="location-option-check" aria-hidden="true">✓</span>
              </label>
            </div>
            <span *ngIf="locationError() as locationMessage" id="return-location-error" class="field-error" role="alert" aria-live="polite">{{ locationMessage }}</span>
          </fieldset>
          <app-smp-field class="wide" [label]="'invoices.return_page.form_reason' | translate">
            <select [(ngModel)]="returnForm.motif" name="motif" class="smp-input" [disabled]="saving()" [attr.aria-invalid]="!isReturnReasonValid() ? 'true' : null" [attr.aria-describedby]="!isReturnReasonValid() ? 'return-reason-error' : null">
              <option value="">{{ 'invoices.return_page.form_reason_ph' | translate }}</option>
              <option *ngFor="let reason of returnReasonOptions; trackBy: trackByIndex" [value]="reason.value">
                {{ reason.labelKey | translate }}
              </option>
            </select>
            <span *ngIf="!isReturnReasonValid()" id="return-reason-error" class="field-error" role="alert">
              {{ 'invoices.return_page.err_reason_invalid' | translate }}
            </span>
          </app-smp-field>
        </div>

        <p class="operation-error" *ngIf="error() as msg" role="alert" aria-live="assertive">{{ msg }}</p>
        <p class="success-message" *ngIf="success() as message" role="status" aria-live="polite">{{ message }}</p>

        <div class="actions">
          <button smpButton variant="secondary" type="button" [disabled]="saving()" (click)="resetReturnForm()">{{ 'invoices.return_page.reset_btn' | translate }}</button>
          <button smpButton variant="primary" type="button" [loading]="saving()" [disabled]="returnDisabled()" (click)="submitReturn()">{{ 'invoices.return_page.validate_btn' | translate }}</button>
        </div>
      </article>

      <article class="smp-card history-card">
        <div class="panel-head">
          <div>
            <span class="smp-pill">{{ 'invoices.return_page.history_pill' | translate }}</span>
            <h3>{{ 'invoices.return_page.history_title' | translate }}</h3>
          </div>
          <small>{{ current.historiqueRetours?.length || 0 }} {{ 'invoices.return_page.history_count' | translate }}</small>
        </div>

        <div class="return-list" *ngIf="current.historiqueRetours?.length; else emptyReturns">
          <div class="return-row" *ngFor="let item of current.historiqueRetours; trackBy: trackByIndex">
            <b [class.inactive]="item.actif === false">{{ item.actif === false ? ('invoices.return_page.return_cancelled' | translate) : ('invoices.return_page.return_active' | translate) }}</b>
            <div>
              <strong>{{ item.nomProduit || ('invoices.return_page.product_linked' | translate) }}</strong>
              <span><b>{{ 'invoices.return_page.return_record_id' | translate }}</b> <bdi dir="ltr">{{ item.id }}</bdi></span>
              <span>{{ item.stockMovementApplied === false ? ('invoices.return_page.stock_pending' | translate) : ('invoices.return_page.stock_received' | translate) }}</span>
              <span>{{ item.quantite || 0 }} {{ item.unite || '' }} - {{ item.localisation || ('invoices.return_page.location_unknown' | translate) }}</span>
            </div>
            <strong>{{ money(item.montantTtcRetour ?? item.montantAvoir) }}</strong>
            <button smpButton variant="danger" type="button" *ngIf="item.actif !== false && item.id" [disabled]="saving()" (click)="requestCancelReturn(item)">
              {{ 'invoices.return_page.cancel_btn' | translate }}
            </button>
          </div>
        </div>

        <ng-template #emptyReturns>
          <app-empty-state icon="RET" [title]="'invoices.return_page.empty_returns_title' | translate" [description]="'invoices.return_page.empty_returns_desc' | translate" />
        </ng-template>
      </article>
    </section>
    <section class="return-smart-dock" *ngIf="invoice() as current">
      <div class="dock-copy">
        <span>{{ returnDockLabel() }}</span>
        <strong>{{ selectedReturnProductLabel() }}</strong>
        <small>{{ returnDockHint() }}</small>
      </div>
      <div class="dock-actions">
        <button smpButton variant="secondary" type="button" *ngIf="canDownloadReceipt(current)" (click)="downloadPdf()">{{ 'invoices.return_page.pdf_btn' | translate }}</button>
        <button smpButton variant="secondary" type="button" [disabled]="saving()" (click)="resetReturnForm()">{{ 'invoices.return_page.reset_btn' | translate }}</button>
        <button smpButton variant="primary" type="button" [loading]="saving()" [disabled]="returnDisabled()" (click)="submitReturn()">
          {{ 'invoices.return_page.validate_btn' | translate }}
        </button>
      </div>
    </section>
    <app-confirm-modal
      [isOpen]="!!pendingCancellation()"
      [title]="'invoices.return_page.cancel_confirm_title' | translate"
      [message]="'invoices.return_page.cancel_confirm_message' | translate"
      [cancelLabel]="'invoices.return_page.cancel_confirm_back' | translate"
      [confirmLabel]="'invoices.return_page.cancel_confirm_action' | translate"
      [processingLabel]="'invoices.return_page.cancel_confirm_processing' | translate"
      [processing]="saving()"
      tone="danger"
      (confirm)="confirmCancelReturn()"
      (cancel)="pendingCancellation.set(null)"
    />
  `,
  styles: [
    `
      .lookup { display:grid; grid-template-columns:1fr minmax(260px, 380px) auto; gap:14px; align-items:end; padding:var(--smp-space-5); margin-bottom:16px; }
      .invoice-picker { padding:18px; margin-bottom:16px; display:grid; gap:var(--smp-space-3); }
            .workspace { display:grid; grid-template-columns:minmax(0,1.1fr) minmax(360px,.9fr); gap:var(--smp-space-4); align-items:start; }
      .smp-card { padding:var(--smp-space-5); }
      .invoice-summary, .history-card { grid-column:1 / -1; }
      h3 { margin:10px 0 6px; letter-spacing:-.04em; font-size:var(--smp-text-xl); }
      p, small { margin:0; color:var(--smp-muted); line-height:1.55; }
      .panel-head { display:flex; justify-content:space-between; gap:14px; align-items:start; }
      .invoice-choice-list { display:grid; gap:9px; }
      .invoice-choice-list button { display:grid; grid-template-columns:auto 1fr auto auto; gap:var(--smp-space-3); align-items:center; text-align:start; border:1px solid var(--smp-border); background:var(--smp-surface-soft); color:var(--smp-text); border-radius:16px; padding:13px; cursor:pointer; }
      .invoice-choice-list button:hover { transform:translateY(-1px); box-shadow:var(--smp-shadow-soft); border-color:var(--smp-role-accent, var(--smp-primary)); }
      .invoice-choice-list .type { width:40px; height:40px; display:grid; place-items:center; border-radius:14px; font-weight:950; }
      .invoice-choice-list .vente .type { background:var(--smp-success-soft); color:var(--smp-success); }
      .invoice-choice-list b { border-radius:999px; padding:7px 9px; font-size:var(--smp-text-xs); white-space:nowrap; }
      .invoice-choice-list b.neutral { background:var(--smp-surface-soft); color:var(--smp-muted); box-shadow:0 0 0 1px color-mix(in srgb,var(--smp-muted) 18%,transparent); }
      .invoice-choice-list b.primary { background:var(--smp-primary-soft); color:var(--smp-primary); box-shadow:0 0 0 1px color-mix(in srgb,var(--smp-primary) 18%,transparent); }
      .invoice-choice-list b.success { background:var(--smp-success-soft); color:var(--smp-success); box-shadow:0 0 0 1px color-mix(in srgb,var(--smp-success) 18%,transparent); }
      .invoice-choice-list b.warning { background:var(--smp-warning-soft); color:var(--smp-warning); box-shadow:0 0 0 1px color-mix(in srgb,var(--smp-warning) 18%,transparent); animation:warningPulse 2.4s ease-in-out infinite; }
      .invoice-choice-list b.danger { background:var(--smp-danger-soft); color:var(--smp-danger); box-shadow:0 0 0 1px color-mix(in srgb,var(--smp-danger) 18%,transparent); }
      @keyframes warningPulse{0%,100%{box-shadow:0 0 0 1px color-mix(in srgb,var(--smp-warning) 18%,transparent)}50%{box-shadow:0 0 0 3px color-mix(in srgb,var(--smp-warning) 28%,transparent)}}
      .invoice-meta { display:flex; flex-wrap:wrap; gap:4px 14px; }
      .status-grid { display:grid; grid-template-columns:repeat(auto-fit,minmax(min(100%,150px),1fr)); gap:10px; margin-top:16px; }
      .status-grid span { display:grid; gap:5px; border:1px solid var(--smp-border); background:var(--smp-surface-soft); border-radius:16px; padding:var(--smp-space-3); color:var(--smp-muted); }
      .status-grid b { color:var(--smp-text); }
      .line-table, .return-list { display:grid; gap:9px; margin-top:14px; }
      .line-row { width:100%; display:grid; grid-template-columns:auto minmax(0,1fr) minmax(110px,auto) auto; gap:14px; align-items:center; text-align:start; border:1px solid var(--smp-border); background:var(--smp-surface-soft); color:var(--smp-text); border-radius:16px; padding:13px; cursor:pointer; }
      .line-row > * { min-width:0; }
      .line-facts { display:flex; flex-wrap:wrap; gap:5px 12px; margin-top:5px; }
      .line-facts span { color:var(--smp-muted); font-size:.77rem; line-height:1.45; }
      .line-facts b { color:var(--smp-text); }
      .line-available { text-align:end; color:var(--smp-primary); }
      .line-amount { display:grid; gap:2px; text-align:end; }
      .line-amount span { color:var(--smp-muted); font-size:.7rem; font-weight:700; }
      .line-row:hover, .line-row.selected { border-color:var(--smp-primary); box-shadow:var(--smp-shadow-soft); transform:translateY(-1px); }
      .line-row:disabled { opacity:.52; cursor:not-allowed; }
      .index { width:36px; height:36px; display:grid; place-items:center; border-radius:13px; background:var(--smp-primary-soft); color:var(--smp-primary); font-weight:950; }
      .form-grid { display:grid; grid-template-columns:repeat(2,minmax(0,1fr)); gap:var(--smp-space-3); margin-top:16px; }
      .wide { grid-column:1 / -1; }
      .location-field { grid-column:1 / -1; min-width:0; margin:0; padding:0; border:0; }
      .location-field legend { display:flex; align-items:center; gap:5px; padding:0; color:var(--smp-text); font-size:.85rem; font-weight:800; }
      .location-required { color:var(--smp-danger); font-size:.78rem; }
      .location-hint { margin-top:5px; font-size:.76rem; }
      .location-options { display:grid; grid-template-columns:repeat(auto-fit,minmax(min(100%,230px),1fr)); gap:10px; margin-top:11px; }
      .location-option { min-width:0; min-height:72px; display:grid; grid-template-columns:20px minmax(0,1fr) 20px; align-items:center; gap:10px; padding:11px 12px; border:1px solid var(--smp-border); border-radius:12px; background:var(--smp-surface-soft); cursor:pointer; transition:border-color .14s ease,background .14s ease,box-shadow .14s ease; }
      .location-option:hover { border-color:var(--smp-primary); }
      .location-option:has(input:focus-visible) { outline:3px solid var(--smp-primary-soft); outline-offset:2px; }
      .location-option.selected { border-color:var(--smp-primary); background:var(--smp-primary-soft); box-shadow:0 0 0 1px color-mix(in srgb,var(--smp-primary) 18%,transparent); }
      .location-option input { width:18px; height:18px; margin:0; accent-color:var(--smp-primary); }
      .location-option-copy { min-width:0; display:grid; gap:4px; }
      .location-option-copy strong { overflow-wrap:anywhere; color:var(--smp-text); font-size:.88rem; }
      .location-option-copy small { overflow-wrap:anywhere; color:var(--smp-muted); font-size:.73rem; font-weight:650; }
      .location-option-check { width:19px; height:19px; display:grid; place-items:center; border-radius:50%; color:transparent; border:1px solid var(--smp-border); font-size:.72rem; font-weight:900; }
      .location-option.selected .location-option-check { color:#fff; background:var(--smp-primary); border-color:var(--smp-primary); }
      .location-field:disabled .location-option { cursor:not-allowed; opacity:.64; }
      .location-field.has-error .location-option { border-color:color-mix(in srgb,var(--smp-danger) 45%,var(--smp-border)); }
      .location-state,.location-empty,.location-load-error { margin-top:10px; padding:10px 12px; border:1px solid var(--smp-border); border-radius:10px; background:var(--smp-surface-soft); font-size:.8rem; }
      .location-empty,.location-load-error { color:var(--smp-danger); border-color:color-mix(in srgb,var(--smp-danger) 32%,var(--smp-border)); background:var(--smp-danger-soft); }
      .location-load-error { display:flex; align-items:center; justify-content:space-between; flex-wrap:wrap; gap:10px; }
      .location-field > .field-error { display:block; margin-top:8px; }
      .selected-return-product { display:grid; gap:7px; border:1px solid var(--smp-border); background:var(--smp-surface-soft); border-radius:15px; padding:var(--smp-space-3); }
      .selected-return-product span { color:var(--smp-muted); font-size:.82rem; font-weight:850; }
      .quantity-pad { grid-column:1 / -1; display:grid; grid-template-columns:minmax(0,1fr); gap:var(--smp-space-3); align-items:start; border:1px solid var(--smp-border); background:var(--smp-primary-soft); border-radius:18px; padding:var(--smp-space-3); min-width:0; }
      .actions { display:flex; justify-content:flex-end; flex-wrap:wrap; gap:10px; margin-top:14px; }
      .success-message { margin:12px 0 0; padding:12px 14px; border:1px solid var(--smp-success); border-radius:12px; background:var(--smp-success-soft); color:var(--smp-success); font-weight:750; }
      .operation-error { margin:12px 0 0; padding:12px 14px; border:1px solid var(--smp-danger); border-radius:12px; background:var(--smp-danger-soft); color:var(--smp-danger); font-weight:750; }
      .field-error { color:var(--smp-danger); font-size:.78rem; font-weight:700; }
      .pager { display:flex; justify-content:flex-end; align-items:center; gap:10px; margin-top:10px; }
      .btn-sm { font-size:.8rem!important; padding:6px 14px!important; }
      .panel-head-right { display:flex; align-items:center; gap:10px; }
      button[disabled] { opacity:.55; cursor:not-allowed; }
      .return-row { display:grid; grid-template-columns:auto 1fr auto auto; gap:var(--smp-space-3); align-items:center; border:1px solid var(--smp-border); background:var(--smp-surface-soft); border-radius:16px; padding:13px; transition:transform .16s ease,box-shadow .16s ease; }
      .return-row:hover { transform:translateY(-1px); box-shadow:var(--smp-shadow-soft); }
      .return-row b { border-radius:999px; padding:6px 9px; background:var(--smp-success-soft); color:var(--smp-success); font-size:.76rem; }
      .return-row b.inactive { background:var(--smp-danger-soft); color:var(--smp-danger); }
      .return-row span { color:var(--smp-muted); display:block; margin-top:4px; }
      @media (max-width:1180px) { .lookup, .return-context-line, .return-smart-dock, .workspace, .status-grid, .form-grid, .line-row, .return-row, .invoice-choice-list button, .quantity-pad { grid-template-columns:1fr; } .wide, .invoice-summary, .history-card, .quantity-pad { grid-column:auto; } .line-facts { display:grid; grid-template-columns:repeat(2,minmax(0,1fr)); gap:7px 10px; } .line-available, .line-amount { text-align:start; } .line-amount { grid-template-columns:auto 1fr; align-items:baseline; gap:8px; } .return-smart-dock .dock-actions{justify-content:stretch}.return-smart-dock .dock-actions .smp-action-primary,.return-smart-dock .dock-actions .smp-action-secondary{flex:1 1 170px} .panel-head { display:grid; } }
      @media (max-width:520px) { .smp-card { padding:var(--smp-space-3); } .line-row { gap:9px; padding:11px; } .line-facts { grid-template-columns:1fr; } .status-grid { grid-template-columns:1fr; } }
    `,
  ],
})
export class InvoiceReturnPage implements OnInit {
  readonly trackByIndex = (i: number) => i;
  private readonly route = inject(ActivatedRoute);
  private readonly repository = inject(InvoiceRepository);
  private readonly invoiceSearch$ = new Subject<string>();
  readonly locationStore = inject(LocationStore);
  private readonly intentFactory = inject(InvoiceIntentFactory);
  private readonly translate = inject(TranslateService);
  private readonly cdr = inject(ChangeDetectorRef);
  private readonly destroyRef = inject(DestroyRef);
  readonly currencySvc = inject(CurrencyService);
  readonly activeLocations = computed(() => this.locationStore.activeLocations().filter(l => l.kind === 'STORAGE_AREA'));
  protected readonly getInvoiceStatusTone = getInvoiceStatusTone;
  readonly unitLabel = (unit: string): string => unitLabel(unit);

  reloadLocations(): void {
    this.locationStore.loadActive();
  }

  locationPathLabel(location: StockLocationSummary): string {
    const code = String(location.code ?? '').trim();
    const parentCode = String(location.parentCode ?? '').trim();
    return parentCode && parentCode !== code ? `${parentCode} / ${code}` : code;
  }

  isActiveReturnLocation(code?: string | null): boolean {
    const selectedCode = String(code ?? '').trim();
    return !!selectedCode
      && !this.locationStore.loading()
      && !this.locationStore.error()
      && this.activeLocations().some(location => location.code === selectedCode);
  }

  availableReturnUnits(): string[] {
    const selectedLine = this.selectedLineIndex !== null ? this.invoice()?.lignes?.[this.selectedLineIndex] : null;
    if (selectedLine?.unite) {
      return [selectedLine.unite];
    }
    return [];
  }

  constructor() {
    this.translate.onLangChange.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => this.cdr.markForCheck());
    this.invoiceSearch$.pipe(
      debounceTime(250),
      distinctUntilChanged(),
      takeUntilDestroyed(this.destroyRef),
    ).subscribe(() => this.loadRecentInvoices(0));
  }

  readonly invoice = signal<InvoiceDetailResponse | null>(null);
  readonly recentInvoices = signal<InvoiceSummary[]>([]);
  readonly invoicePage = signal<PagedResponse<InvoiceSummary>>(EMPTY_PAGE as PagedResponse<InvoiceSummary>);
  readonly loading = signal(false);
  readonly loadingRecent = signal(false);
  readonly saving = signal(false);
  readonly error = signal<string | null>(null);
  readonly invoiceLoadError = signal<string | null>(null);
  readonly recentInvoicesError = signal<string | null>(null);
  readonly success = signal<string | null>(null);
  readonly pendingCancellation = signal<InvoiceReturnResponse | null>(null);
  readonly directInvoiceMode = signal(false);
  private recentRequestSequence = 0;
  private invoiceRequestSequence = 0;
  readonly returnStats = computed(() => {
    const invoice = this.invoice();
    if (!invoice) {
      return { returnedAmount: 0, returnedQuantity: 0, returnableLines: 0, decision: this.translate.instant('invoices.return_page.stats_select_inv') };
    }
    const returns = this.activeReturns(invoice);
    const returnedQuantity = returns.reduce((sum, item) => sum + Number(item.quantite ?? 0), 0);
    const returnedAmount = returns.reduce((sum, item) => sum + Number(item.montantTtcRetour ?? item.montantAvoir ?? 0), 0);
    const returnableLines = (invoice.lignes ?? []).filter((line, index) => Boolean(line.produitId) && this.remainingReturnQuantity(line, index) > 0).length;
    return {
      returnedAmount,
      returnedQuantity,
      returnableLines,
      decision: returnableLines > 0 ? this.translate.instant('invoices.return_page.stats_return_possible') : this.translate.instant('invoices.return_page.stats_no_lines'),
    };
  });
  private readonly returnedQuantities = computed(() => {
    const invoice = this.invoice();
    return invoice ? this.calculateReturnedQuantitiesByLine(invoice) : [];
  });

  invoiceId = '';
  invoiceSearch = '';
  selectedLineIndex: number | null = null;
  readonly returnReasonOptions = [
    { value: 'DAMAGED_PRODUCT', labelKey: 'invoices.return_page.reason_damaged_product' },
    { value: 'WRONG_ITEM', labelKey: 'invoices.return_page.reason_wrong_item' },
    { value: 'QUANTITY_ERROR', labelKey: 'invoices.return_page.reason_quantity_error' },
    { value: 'CHANGED_MIND', labelKey: 'invoices.return_page.reason_changed_mind' },
    { value: 'OTHER', labelKey: 'invoices.return_page.reason_other' },
  ] as const;
  returnForm: InvoiceReturnRequest = {
    produitId: '',
    unite: 'piece',
    quantite: 1,
    localisation: '',
    motif: '',
  };

  ngOnInit(): void {
    this.loadActiveLocations();
    const paramId = this.route.snapshot.paramMap.get('invoiceId');
    if (paramId) {
      this.directInvoiceMode.set(true);
      this.invoiceId = paramId;
      this.loadInvoice(paramId);
    } else {
      this.loadRecentInvoices();
    }
  }

  private loadActiveLocations(): void {
    this.locationStore.loadActive();
  }

  loadRecentInvoices(page = 0): void {
    const requestSequence = ++this.recentRequestSequence;
    this.loadingRecent.set(true);
    this.recentInvoicesError.set(null);
    this.repository
      .list(page, 12, { type: 'VENTE', search: this.invoiceSearch.trim() || undefined })
      .pipe(takeUntilDestroyed(this.destroyRef), catchError((err) => {
        if (requestSequence === this.recentRequestSequence) {
          this.recentInvoicesError.set(this.httpErrorMessage(err, 'invoices.return_page.err_list_load'));
          this.loadingRecent.set(false);
        }
        return of(null);
      }))
      .subscribe((page) => {
        if (requestSequence !== this.recentRequestSequence || !page) return;
        this.invoicePage.set(page);
        this.recentInvoices.set(page.content ?? []);
        this.loadingRecent.set(false);
      });
  }

  loadInvoicePage(page: number): void {
    if (page < 0) return;
    this.loadRecentInvoices(page);
  }

  onInvoiceSearchChange(value: string): void {
    this.invoiceSearch = value;
    this.invoiceSearch$.next(value.trim());
  }

  selectInvoice(summary: InvoiceSummary): void {
    if (!summary?.id?.trim()) {
      this.invoiceLoadError.set(this.translate.instant('invoices.return_page.err_invoice_not_found'));
      return;
    }
    if (summary.typeFacture !== 'VENTE') {
      this.error.set(this.translate.instant('invoices.return_page.err_sales_only'));
      return;
    }
    if (!this.isReturnEligible(summary)) {
      this.error.set(this.translate.instant('invoices.return_page.err_return_not_allowed', { statut: summary.rawStatus || '' }));
      return;
    }
    this.invoiceId = summary.id;
    this.invoiceSearch = summary.numeroFacture || summary.clientOrSupplier || '';
    this.loadInvoice(summary.id);
  }

  loadInvoice(invoiceId = this.invoiceId): void {
    const id = String(invoiceId ?? '').trim();
    if (!id) {
      this.invoiceLoadError.set(this.translate.instant('invoices.return_page.err_select_invoice_first'));
      return;
    }

    const requestSequence = ++this.invoiceRequestSequence;
    this.invoiceId = id;
    this.invoice.set(null);
    this.resetReturnForm();
    this.loading.set(true);
    this.error.set(null);
    this.invoiceLoadError.set(null);
    this.success.set(null);
    this.repository
      .getById(id)
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        catchError((err) => {
          if (requestSequence === this.invoiceRequestSequence) {
            this.invoiceLoadError.set(this.httpErrorMessage(err, 'invoices.return_page.err_invoice_not_found'));
            this.loading.set(false);
          }
          return of(null);
        }),
      )
      .subscribe((invoice) => {
        if (requestSequence !== this.invoiceRequestSequence) return;
        if (invoice && invoice.type !== 'VENTE') {
          this.invoiceLoadError.set(this.translate.instant('invoices.return_page.err_sales_only'));
          this.loading.set(false);
          return;
        }
        if (invoice && !this.isReturnEligible(invoice)) {
          this.invoiceLoadError.set(this.translate.instant('invoices.return_page.err_return_not_allowed', { statut: invoice.statut || '' }));
          this.loading.set(false);
          return;
        }
        this.invoice.set(invoice);
        this.loading.set(false);
        if (!invoice && !this.invoiceLoadError()) {
          this.invoiceLoadError.set(this.translate.instant('invoices.return_page.err_invoice_not_found'));
        }
      });
  }

  isReturnEligible(inv: InvoiceSummary | InvoiceDetailResponse): boolean {
    const type = 'typeFacture' in inv ? inv.typeFacture : inv.type;
    if (type !== 'VENTE') return false;
    const raw = (inv as Partial<InvoiceSummary>).rawStatus ?? (inv as Partial<InvoiceDetailResponse>).statut;
    return canReturnInvoiceByRawStatus(raw);
  }

  filteredInvoices(): InvoiceSummary[] {
    return this.recentInvoices().filter((inv) => this.isReturnEligible(inv));
  }

  selectLine(index: number, line: InvoiceLine): void {
    if (this.saving()) return;
    if (!line.produitId?.trim()) {
      this.error.set(this.translate.instant('invoices.return_page.err_no_product_link'));
      return;
    }
    const remaining = this.remainingReturnQuantity(line, index);
    if (remaining <= 0) {
      this.error.set(this.translate.instant('invoices.return_page.err_already_returned'));
      return;
    }

    this.selectedLineIndex = index;
    this.error.set(null);
    this.success.set(null);
    const lineLocation = String(line.localisation ?? '').trim();
    const locationIsSelectable = this.isActiveReturnLocation(lineLocation);
    this.returnForm = {
      produitId: line.produitId,
      unite: line.unite || 'piece',
      quantite: Math.min(1, remaining),
      ligneIndex: index,
      localisation: locationIsSelectable ? lineLocation : '',
      motif: '',
    };
  }

  submitReturn(): void {
    if (this.saving()) return;
    const invoice = this.invoice();
    const invoiceId = invoice?.id || '';
    if (!invoice || invoice.type !== 'VENTE' || !this.isReturnEligible(invoice)) {
      this.error.set(this.translate.instant('invoices.return_page.err_sales_only'));
      return;
    }
    if (!invoiceId) {
      this.error.set(this.translate.instant('invoices.return_page.err_load_invoice_first'));
      return;
    }
    const selectedLine = this.selectedLineIndex === null ? null : invoice.lignes?.[this.selectedLineIndex];
    if (!selectedLine) {
      this.error.set(this.translate.instant('invoices.return_page.err_select_line'));
      return;
    }
    if (String(selectedLine.produitId ?? '').trim() !== this.returnForm.produitId.trim() || this.normalizedUnit(selectedLine.unite) !== this.normalizedUnit(this.returnForm.unite)) {
      this.error.set(this.translate.instant('invoices.return_page.err_line_mismatch'));
      return;
    }
    if (!this.returnForm.produitId.trim()) {
      this.error.set(this.translate.instant('invoices.return_page.err_select_line'));
      return;
    }
    if (!this.returnForm.unite.trim()) {
      this.error.set(this.translate.instant('invoices.return_page.err_unit_required'));
      return;
    }
    
    const quantity = Number(this.returnForm.quantite);
    if (!Number.isFinite(quantity) || quantity <= 0) {
      this.error.set(this.translate.instant('invoices.return_page.err_qty_positive'));
      return;
    }
    if (!this.returnForm.localisation?.trim()) {
      this.error.set(this.translate.instant('invoices.return_page.err_location_required'));
      return;
    }
    if (!this.isReturnReasonValid()) {
      this.error.set(this.translate.instant('invoices.return_page.err_reason_invalid'));
      return;
    }
    if (!this.isActiveReturnLocation(this.returnForm.localisation)) {
      this.error.set(this.translate.instant('invoices.return_page.err_location_unavailable'));
      return;
    }
    if (quantity > this.remainingReturnQuantity(selectedLine, this.selectedLineIndex)) {
      this.error.set(this.translate.instant('invoices.return_page.err_qty_exceeds'));
      return;
    }

    const request: InvoiceReturnRequest = {
      ...this.returnForm,
      produitId: this.returnForm.produitId.trim(),
      unite: this.returnForm.unite.trim(),
      quantite: quantity,
      localisation: this.returnForm.localisation.trim(),
      motif: this.returnReasonLabel(this.returnForm.motif),
    };
    this.saving.set(true);
    this.error.set(null);
    this.success.set(null);

    this.intentFactory.return(invoiceId, request);

    this.repository.registerReturn(invoiceId, request).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (updatedInvoice) => {
        this.invoice.set(updatedInvoice);
        this.saving.set(false);
        this.resetReturnForm();
        this.success.set(this.translate.instant('invoices.return_page.return_success'));
      },
      error: (err) => {
        this.saving.set(false);
        this.error.set(this.httpErrorMessage(err, 'invoices.return_page.err_return_rejected'));
      },
    });
  }

  requestCancelReturn(item: InvoiceReturnResponse): void {
    if (this.saving() || !item.id || item.actif === false) return;
    this.pendingCancellation.set(item);
  }

  confirmCancelReturn(): void {
    if (this.saving()) return;
    const item = this.pendingCancellation();
    const invoiceId = this.invoice()?.id;
    const returnId = item?.id;
    if (!invoiceId || !returnId) {
      return;
    }

    this.saving.set(true);
    this.error.set(null);
    this.success.set(null);
    const reason = this.translate.instant('invoices.return_page.cancel_reason');
    this.intentFactory.returnCancellation(invoiceId, returnId, reason);
    this.repository.cancelReturn(invoiceId, returnId, reason).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (updatedInvoice) => {
        this.invoice.set(updatedInvoice);
        this.saving.set(false);
        this.pendingCancellation.set(null);
        this.success.set(this.translate.instant('invoices.return_page.cancel_success'));
      },
      error: (err) => {
        this.saving.set(false);
        this.error.set(this.httpErrorMessage(err, 'invoices.return_page.err_cancel_rejected'));
        this.pendingCancellation.set(null);
      },
    });
  }

  resetReturnForm(): void {
    if (this.saving()) return;
    this.selectedLineIndex = null;
    this.returnForm = {
      produitId: '',
      unite: 'piece',
      quantite: 1,
      localisation: '',
      motif: '',
    };
    this.error.set(null);
    this.success.set(null);
  }

  onReturnPadValueChange(value: number): void {
    if (!Number.isFinite(value) || value < 0) return;
    this.returnForm.quantite = value;
    this.error.set(null);
  }

  selectedLineRemainingQuantity(): number | null {
    if (this.selectedLineIndex === null) return null;
    const line = this.invoice()?.lignes?.[this.selectedLineIndex];
    return line ? this.remainingReturnQuantity(line, this.selectedLineIndex) : null;
  }

  returnPadContextDescription(): string {
    if (this.selectedLineIndex === null) return '';
    const line = this.invoice()?.lignes?.[this.selectedLineIndex];
    if (!line) return '';
    const unit = this.unitLabel(line.unite || this.returnForm.unite);
    return `${this.lineLabel(line)} · ${this.translate.instant('invoices.return_page.sold_label')} ${line.quantite} ${unit} · ${this.translate.instant('invoices.return_page.already_returned_label')} ${this.returnedQuantityForLine(line, this.selectedLineIndex)} ${unit}`;
  }

  numericPadLocale(): string {
    return this.translate.currentLang || 'fr';
  }

  private downloadBlob(invoiceId: string): void {
    this.repository.exportReceipt(invoiceId, this.translate.instant('invoices.return_page.pdf_desc')).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (blob) => {
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = `smp-facture-${invoiceId}.pdf`;
        link.click();
        URL.revokeObjectURL(url);
      },
      error: () => this.error.set(this.translate.instant('invoices.return_page.err_pdf_unavailable')),
    });
  }

  canDownloadCurrentReceipt(): boolean {
    const invoice = this.invoice();
    return !!invoice && this.canDownloadReceipt(invoice);
  }

  canDownloadReceipt(invoice: InvoiceDetailResponse): boolean {
    return isFinalPaidSale(invoice.type, invoice.statut);
  }

  downloadPdf(): void {
    const invoice = this.invoice();
    if (!invoice || !this.canDownloadReceipt(invoice)) { return; }
    const invoiceId = invoice.id;
    this.downloadBlob(invoiceId);
  }

  returnDisabled(): boolean {
    const invoice = this.invoice();
    const line = this.selectedLineIndex === null ? null : invoice?.lignes?.[this.selectedLineIndex];
    const quantity = Number(this.returnForm.quantite);
    return this.saving()
      || !invoice
      || invoice.type !== 'VENTE'
      || !this.isReturnEligible(invoice)
      || !line
      || String(line.produitId ?? '').trim() !== this.returnForm.produitId.trim()
      || this.normalizedUnit(line.unite) !== this.normalizedUnit(this.returnForm.unite)
      || !this.returnForm.produitId.trim()
      || !this.returnForm.unite.trim()
      || !this.isReturnReasonValid()
      || !this.isActiveReturnLocation(this.returnForm.localisation)
      || !Number.isFinite(quantity)
      || quantity <= 0
      || quantity > this.remainingReturnQuantity(line, this.selectedLineIndex);
  }

  returnDockLabel(): string {
    if (!this.returnForm.produitId.trim()) {
      return this.translate.instant('invoices.return_page.dock_label_select');
    }
    if (!this.isActiveReturnLocation(this.returnForm.localisation)) {
      return this.translate.instant('invoices.return_page.dock_label_location');
    }
    if (this.returnDisabled()) {
      return this.translate.instant('invoices.return_page.dock_label_incomplete');
    }
    return this.translate.instant('invoices.return_page.dock_label_ready');
  }

  returnDockHint(): string {
    if (!this.returnForm.produitId.trim()) {
      return this.translate.instant('invoices.return_page.dock_hint_select');
    }
    if (!this.isActiveReturnLocation(this.returnForm.localisation)) {
      return this.translate.instant('invoices.return_page.dock_hint_location');
    }
    if (Number(this.returnForm.quantite || 0) <= 0) {
      return this.translate.instant('invoices.return_page.dock_hint_qty');
    }
    return `${this.returnForm.quantite} ${this.returnForm.unite || ''} ${this.translate.instant('invoices.return_page.dock_hint_to')} ${this.returnForm.localisation}.`;
  }
  activeReturns(invoice: InvoiceDetailResponse): InvoiceReturnResponse[] {
    return (invoice.historiqueRetours || []).filter((item) => item.actif !== false);
  }

  returnedQuantityForLine(line: InvoiceLine, lineIndex?: number | null): number {
    const invoice = this.invoice();
    const productId = line.produitId;
    const resolvedIndex = lineIndex ?? invoice?.lignes?.indexOf(line) ?? -1;
    if (!invoice || !productId || resolvedIndex < 0) {
      return 0;
    }
    return this.returnedQuantities()[resolvedIndex] ?? 0;
  }

  remainingReturnQuantity(line: InvoiceLine, lineIndex?: number | null): number {
    return Math.max(0, Number(line.quantite ?? 0) - this.returnedQuantityForLine(line, lineIndex));
  }

  private calculateReturnedQuantitiesByLine(invoice: InvoiceDetailResponse): number[] {
    const lines = invoice.lignes ?? [];
    const returned = lines.map(() => 0);
    const legacyReturns: InvoiceReturnResponse[] = [];

    for (const item of this.activeReturns(invoice)) {
      if (item.ligneIndex == null) {
        legacyReturns.push(item);
        continue;
      }
      const index = Number(item.ligneIndex);
      const line = lines[index];
      if (!Number.isInteger(index) || !line
        || String(item.produitId ?? '').trim() !== String(line.produitId ?? '').trim()
        || String(item.unite ?? '').trim() !== String(line.unite ?? '').trim()) {
        continue;
      }
      returned[index] += Number(item.quantite ?? 0);
    }

    for (const item of legacyReturns) {
      let quantity = Number(item.quantite ?? 0);
      const matchingIndexes = lines
        .map((line, index) => ({ line, index }))
        .filter(({ line }) => String(item.produitId ?? '').trim() === String(line.produitId ?? '').trim()
          && String(item.unite ?? '').trim() === String(line.unite ?? '').trim()
          && Number(item.prixUnitaire ?? 0) === Number(line.prixUnitaire ?? 0))
        .map(({ index }) => index);

      for (const index of matchingIndexes) {
        const capacity = Math.max(0, Number(lines[index].quantite ?? 0) - returned[index]);
        const allocated = Math.min(quantity, capacity);
        returned[index] += allocated;
        quantity -= allocated;
        if (quantity <= 0) break;
      }
    }
    return returned;
  }

  stockReturnLabel(invoice: InvoiceDetailResponse): string {
    return this.translate.instant('invoices.return_page.stock_return_label');
  }

  invoiceParty(invoice: InvoiceDetailResponse): string {
    return invoice.acheteur?.nom || this.translate.instant('invoices.return_page.walk_in_customer');
  }

  lineLabel(line: InvoiceLine): string {
    return line.nomProduit || line.designation || this.translate.instant('invoices.return_page.product_unknown');
  }

  selectedReturnProductLabel(): string {
    if (this.selectedLineIndex === null) {
      return this.translate.instant('invoices.return_page.select_line_prompt');
    }
    const line = this.invoice()?.lignes?.[this.selectedLineIndex];
    return line ? this.lineLabel(line) : this.translate.instant('invoices.return_page.select_line_prompt');
  }

  money(value?: number): string {
    return this.currencySvc.format(value);
  }

  quantityError(): string | null {
    if (this.selectedLineIndex === null) return null;
    const quantity = Number(this.returnForm.quantite);
    if (!Number.isFinite(quantity) || quantity <= 0) {
      return this.translate.instant('invoices.return_page.err_qty_positive');
    }
    const line = this.invoice()?.lignes?.[this.selectedLineIndex];
    return line && quantity > this.remainingReturnQuantity(line, this.selectedLineIndex)
      ? this.translate.instant('invoices.return_page.err_qty_exceeds')
      : null;
  }

  unitError(): string | null {
    const line = this.selectedLineIndex === null ? null : this.invoice()?.lignes?.[this.selectedLineIndex];
    return line && this.normalizedUnit(line.unite) !== this.normalizedUnit(this.returnForm.unite)
      ? this.translate.instant('invoices.return_page.err_unit_mismatch')
      : null;
  }

  locationError(): string | null {
    if (this.selectedLineIndex === null) return null;
    if (!this.returnForm.localisation?.trim()) return this.translate.instant('invoices.return_page.err_location_required');
    return this.isActiveReturnLocation(this.returnForm.localisation)
      ? null
      : this.translate.instant('invoices.return_page.err_location_unavailable');
  }

  isReturnReasonValid(): boolean {
    const value = this.returnForm.motif?.trim();
    return !value || this.returnReasonOptions.some((reason) => reason.value === value);
  }

  private returnReasonLabel(value?: string | null): string | undefined {
    const selected = value?.trim();
    if (!selected) return undefined;
    const option = this.returnReasonOptions.find((reason) => reason.value === selected);
    return option ? this.translate.instant(option.labelKey) : undefined;
  }

  private normalizedUnit(value?: string | null): string {
    return String(value ?? '').trim();
  }

  private httpErrorMessage(err: unknown, fallbackKey: string): string {
    const mapped = mapBackendError(err, fallbackKey);
    if (mapped.code !== 'UNKNOWN') return this.translate.instant(getErrorMessage(mapped));
    const status = err instanceof HttpErrorResponse
      ? err.status
      : Number((err as { status?: number } | null)?.status ?? 0);
    const key = status === 0
      ? 'invoices.return_page.err_network'
      : status === 409
        ? 'invoices.return_page.err_conflict'
        : status === 400 || status === 422
          ? 'invoices.return_page.err_validation'
          : status >= 500
            ? 'invoices.return_page.err_server'
            : fallbackKey;
    return this.translate.instant(key);
  }

  protected readonly String = String;
}
