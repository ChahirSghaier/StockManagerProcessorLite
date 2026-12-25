import { CommonModule } from '@angular/common';
import { ChangeDetectionStrategy, ChangeDetectorRef, Component, DestroyRef, OnInit, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';
import { EmptyStateComponent } from '../../../shared/ui/empty-state.component';
import { ErrorStateComponent } from '../../../shared/ui/error-state.component';
import { PageHeaderComponent } from '../../../shared/ui/page-header.component';
import { SkeletonListComponent } from '../../../shared/ui/skeleton-list.component';
import { ConfirmModalComponent } from '../../../shared/ui/confirm-modal.component';
import { FinancialBreakdownComponent, FinancialBreakdownData, InvoiceTaxSummaryItem } from '../../../shared/ui/financial-breakdown.component';
import { taxNameLabel } from '../../../shared/ui/tax-labels.util';
import { PaymentStatusTrackerComponent } from '../components/payment-status-tracker.component';
import { InvoiceRepository } from '../data/invoice.repository';
import { InvoiceIntentFactory } from '../services/invoice-intent.factory';
import { InvoiceDetailResponse, InvoiceLine, InvoicePaymentResponse, InvoiceReturnResponse } from '../models/invoice.model';
import { normalizePaymentStatus, getInvoiceStatusTone } from '../utils/payment-status.util';
import { canReturnInvoiceByRawStatus } from '../utils/return-eligibility.util';
import { unitIcon, unitLabel } from '../../products/models/product.model';
import { ProductImageCarouselComponent } from '../../products/components/product-image-carousel.component';
import { locationTypeIcon } from '../../stock/models/stock.model';
import { CurrencyService } from '../../../core/services/currency.service';
import { MoneyDecimal } from '../../../core/utils/money-decimal';
import { SmpEnumPipe } from '../../../shared/pipes/smp-enum.pipe';
import { StatusBadgeComponent, type StatusTone } from '../../../shared/ui/status-badge.component';
import { SmpButtonComponent } from '../../../shared/ui/smp-button.component';
import { AuthSessionService } from '../../../core/services/auth-session.service';
import { AgentDailySessionRepository } from '../../pos-management/data/agent-daily-session.repository';
import { AgentDailySession } from '../../pos-management/models/agent-daily-session.model';
import { getInvoiceActionPolicy } from '../domain/invoice-action-policy';
import { mapBackendError } from '../../../shared/forms/form-error.mapper';
import { isFinalPaidSale } from '../utils/receipt-eligibility.util';
import { catchError, of } from 'rxjs';
import { ToastService } from '../../../core/services/toast.service';

@Component({
  selector: 'app-sales-invoice-detail-page',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    CommonModule, RouterLink, PageHeaderComponent, EmptyStateComponent,
    ErrorStateComponent, SkeletonListComponent, ConfirmModalComponent,
    FinancialBreakdownComponent, PaymentStatusTrackerComponent, TranslatePipe, SmpEnumPipe, StatusBadgeComponent, SmpButtonComponent, ProductImageCarouselComponent,
  ],
  template: `
    <app-page-header
      [eyebrow]="'invoices.detail_page.header_eyebrow' | translate"
      [title]="pageTitle()"
      [description]="'invoices.detail_page.header_desc' | translate"
    >
      <a smpButton variant="secondary" routerLink="/app/invoices/history">{{ 'invoices.detail_page.back_btn' | translate }}</a>
      <ng-container *ngIf="invoice() as current">
        <a smpButton variant="primary" *ngIf="isAdmin() && canPay(current)" [routerLink]="['/app/invoices/sale/cart']" [queryParams]="{ invoiceId: current.id }">
          {{ current.statut === 'EN_ATTENTE' ? ('invoices.sale_page.validate_and_pay_admin' | translate) : ('invoices.detail_page.pay_btn' | translate) }}
        </a>
        <button smpButton variant="primary" type="button" *ngIf="isAgent() && canValidate(current)" [loading]="validating()" (click)="validatePendingInvoice(current)">
          {{ 'invoices.detail_page.validate_btn' | translate }}
        </button>
      </ng-container>
      <a smpButton variant="secondary" *ngIf="invoice() && canReturn(invoice())" [routerLink]="['/app/invoices/returns', invoice()?.id]">{{ 'invoices.detail_page.return_btn' | translate }}</a>
      <a smpButton variant="secondary" *ngIf="isAdmin() && invoice() as current" [routerLink]="['/app/invoices/print', current.id]">{{ 'invoices.detail_page.print_btn' | translate }}</a>
      <button smpButton variant="primary" type="button" *ngIf="canDownloadCurrentReceipt()" [loading]="exporting()" (click)="downloadReceipt()">{{ 'invoices.detail_page.receipt_btn' | translate }}</button>
      <button smpButton variant="danger" type="button" *ngIf="invoice() as current" [class.hidden-cancel]="!canCancel(current)" [loading]="cancelling()" (click)="promptCancel(current)">{{ 'invoices.detail_page.cancel_btn' | translate }}</button>
    </app-page-header>

    <app-skeleton-list *ngIf="loading()" [rows]="6" />
    <div class="smp-card" *ngIf="error()">
      <app-error-state [title]="'error.default_title' | translate" [description]="error() ?? ''" [retryLabel]="'error.retry_btn' | translate" (retry)="retry()" />
    </div>

    <ng-container *ngIf="!loading() && invoice() as current; else emptyState">
      <section class="detail-shell" *ngIf="isSale(current); else wrongType">
        <article class="smp-card hero-card">
          <div class="hero-info">
            <img src="assets/smp_lite_icons/icon_facture.ico" class="hero-icon" alt="" />
            <div>
              <span class="smp-pill">{{ 'invoices.detail_page.hero_pill' | translate }}</span>
              <p>
                <a *ngIf="isAdmin() && current.acheteur?.customerId; else plainBuyer" class="customer-link" routerLink="/app/admin/customers" [queryParams]="{ customerId: current.acheteur?.customerId }">
                  {{ current.acheteur?.nom || ('invoices.detail_page.counter' | translate) }} ↗
                </a>
                <ng-template #plainBuyer>{{ current.acheteur?.nom || ('invoices.detail_page.counter' | translate) }}</ng-template>
              </p>
            </div>
          </div>
          <div class="status-stack">
            <app-status-badge [label]="current.statut | smpEnum:'invoice_status'" [tone]="invoiceStatusBadgeTone(current.statut)" />
            <small>{{ current.dateEmission | date: 'shortDate' }}</small>
          </div>
        </article>

        <div class="session-guard" *ngIf="isAgent() && current.statut === 'EN_ATTENTE' && !actionPolicy(current).canValidate" role="alert" aria-live="polite">
          <span>{{ actionMessageKey(current) | translate }}</span>
          <a smpButton variant="primary" size="sm" *ngIf="actionPolicy(current).validationBlockedReason === 'SESSION_REQUIRED'" routerLink="/app/pos-management/daily-session">
            {{ 'invoices.sale_page.session_guard_action' | translate }}
          </a>
        </div>
        <div class="session-guard" *ngIf="isAgent() && current.statut !== 'EN_ATTENTE' && actionPolicy(current).paymentBlockedReason && actionPolicy(current).paymentBlockedReason !== 'NOT_PAYABLE'" role="alert" aria-live="polite">
          <span>{{ paymentMessageKey(current) | translate }}</span>
          <a smpButton variant="primary" size="sm" *ngIf="actionPolicy(current).paymentBlockedReason === 'SESSION_REQUIRED'" routerLink="/app/pos-management/daily-session">
            {{ 'invoices.sale_page.session_guard_action' | translate }}
          </a>
        </div>
        <div class="session-guard" *ngIf="actionError() as message" role="alert" aria-live="assertive">
          <span>{{ message }}</span>
        </div>
        <section class="session-info" [attr.aria-label]="'invoices.detail_page.session_label' | translate">
          <div class="session-info-main">
            <strong>
              {{
                current.legacyUnassigned
                  ? ('sessions_ui.origin.LEGACY_UNASSIGNED' | translate)
                  : (!current.sessionId || current.origin === 'OUT_OF_SESSION')
                    ? ('sessions_ui.origin.OUT_OF_SESSION' | translate)
                    : ('sessions_ui.origin.SESSION' | translate)
              }}
            </strong>
            <a *ngIf="current.sessionId" class="session-link" [routerLink]="['/app/sessions', current.sessionId]">
              {{ current.sessionId }}
            </a>
            <span *ngIf="current.agentName" class="session-agent">{{ current.agentName }}</span>
          </div>
          <div class="session-info-meta">
            <b *ngIf="current.sessionId && isAgent()" [class.closed]="!isLinkedSessionOpen(current)">
              {{ isLinkedSessionOpen(current) ? ('invoices.detail_page.session_open' | translate) : ('invoices.detail_page.session_not_open' | translate) }}
            </b>
            <a *ngIf="current.sessionId" class="session-view-link" [routerLink]="['/app/sessions', current.sessionId]">
              {{ 'sessions_ui.common.view_detail' | translate }}
            </a>
            <span *ngIf="!current.sessionId && current.legacyUnassigned" class="session-legacy-note">
              {{ 'sessions_ui.common.legacy' | translate }}
            </span>
          </div>
        </section>

        <section class="kpi-grid">
          <article class="smp-card kpi">
            <span>{{ 'invoices.detail_page.kpi_total' | translate }}</span>
            <strong>{{ money(current.montantTTC) }}</strong>
            <small>{{ 'invoices.detail_page.kpi_total_hint' | translate }}</small>
            <small *ngIf="Number(current.remiseGlobale ?? 0) > 0">{{ 'invoices.detail_page.global_discount' | translate }}: {{ money(current.remiseGlobale) }}</small>
            <small *ngIf="current.netAEncaisser !== undefined">{{ 'invoices.detail_page.net_to_collect' | translate }}: {{ money(current.netAEncaisser) }}</small>
          </article>
          <article class="smp-card kpi">
            <span>{{ 'invoices.detail_page.kpi_paid' | translate }}</span>
            <strong>{{ money(current.montantPaye) }}</strong>
            <small>{{ current.modePaiement || ('invoices.detail_page.mode_unknown' | translate) }}</small>
          </article>
          <article class="smp-card kpi">
            <span>{{ 'invoices.detail_page.kpi_remaining' | translate }}</span>
            <strong [class.text-success]="Number(current.resteAPayer ?? 0) <= 0" [class.text-danger]="Number(current.resteAPayer ?? 0) > 0">{{ money(current.resteAPayer) }}</strong>
            <small>{{ paymentLabel(current) }}</small>
          </article>
          <article class="smp-card kpi">
            <span>{{ 'invoices.detail_page.kpi_stock' | translate }}</span>
            <strong>{{ stockImpactLabel(current) }}</strong>
            <small>{{ activeReturns(current).length }} {{ 'invoices.detail_page.returns_suffix' | translate }}</small>
          </article>
        </section>

        <section class="financial-settlement-grid">
          <article class="smp-card">
            <app-financial-breakdown
              [data]="financialSummary()"
              [title]="'invoices.detail_page.financial_summary' | translate"
              [bordered]="false"
              [showUnitDetails]="false"
            />
          </article>

          <article class="smp-card payment-settlement-panel">
            <div class="section-head">
              <div>
                <span class="smp-pill">{{ 'invoices.detail_page.payments_title' | translate }}</span>
                <h4>{{ 'invoices.detail_page.payments_title' | translate }}</h4>
              </div>
              <app-status-badge [label]="current.statut | smpEnum:'invoice_status'" [tone]="invoiceStatusBadgeTone(current.statut)" />
            </div>

            <div class="payments-list" *ngIf="payments(current).length; else noRecordedPayments">
              <div class="payment-item" *ngFor="let p of payments(current); trackBy: trackByIndex">
                <div class="p-mode">
                  <span class="p-check">✓</span>
                  <strong>{{ p.modePaiement || ('invoices.detail_page.mode_unknown' | translate) }}</strong>
                  <small *ngIf="p.reference">({{ p.reference }})</small>
                </div>
                <strong class="p-amount font-bold">{{ money(p.montant) }}</strong>
              </div>
            </div>
            <ng-template #noRecordedPayments>
              <div class="payment-item single" *ngIf="Number(current.montantPaye ?? 0) > 0">
                <div class="p-mode">
                  <span class="p-check">✓</span>
                  <strong>{{ current.modePaiement || ('invoices.detail_page.mode_unknown' | translate) }}</strong>
                </div>
                <strong class="p-amount font-bold">{{ money(current.montantPaye) }}</strong>
              </div>
              <p class="text-muted" *ngIf="Number(current.montantPaye ?? 0) <= 0">
                {{ 'invoices.detail_page.no_payments' | translate }}
              </p>
            </ng-template>

            <div class="settlement-status-bar" [class.settled]="Number(current.resteAPayer ?? 0) <= 0" [class.unsettled]="Number(current.resteAPayer ?? 0) > 0">
              <span class="settle-lbl">{{ 'invoices.detail_page.remaining_to_pay' | translate }}</span>
              <strong class="settle-val">{{ money(current.resteAPayer ?? 0) }}</strong>
              <a smpButton variant="primary" size="sm" class="settle-action" *ngIf="canPay(current)" [routerLink]="['/app/invoices/sale/cart']" [queryParams]="{ invoiceId: current.id }">
                {{ 'invoices.detail_page.pay_btn' | translate }}
              </a>
            </div>
          </article>
        </section>

        <section class="detail-stack">
          <!-- Lines Panel with Two-Tier Row Layout -->
          <article class="smp-card lines-panel">
            <div class="section-head">
              <div>
                <span class="smp-pill">{{ 'invoices.detail_page.lines_pill' | translate }}</span>
                <h4>{{ 'invoices.detail_page.lines_title' | translate }}</h4>
              </div>
              <div class="lines-actions">
                <small>{{ current.lignes?.length || 0 }} {{ 'invoices.detail_page.lines_count' | translate }}</small>
                <button type="button" smpButton variant="secondary" size="sm" (click)="toggleAllDetails(current)" *ngIf="current.lignes?.length">
                  {{ (allExpanded(current) ? 'financial_breakdown.collapse_all' : 'financial_breakdown.expand_all') | translate }}
                </button>
              </div>
            </div>

            <div class="table-container" *ngIf="current.lignes?.length; else noLines">
              <table class="sales-table">
                <thead>
                  <tr>
                    <th>{{ 'invoices.detail_page.col_product' | translate }}</th>
                    <th>{{ 'invoices.detail_page.col_unit' | translate }}</th>
                    <th class="text-right">{{ 'invoices.detail_page.col_qty' | translate }}</th>
                    <th class="text-right">{{ 'financial_breakdown.unit_price_ht' | translate }}</th>
                    <th class="text-right">{{ 'financial_breakdown.total_ttc' | translate }}</th>
                  </tr>
                </thead>
                <tbody>
                  <ng-container *ngFor="let line of current.lignes; let i = index; trackBy: trackByIndex">
                    <tr class="master-row" [class.expanded]="isExpanded(i)">
                      <td class="product-cell">
                        <button type="button" class="toggle-btn" (click)="toggleLineDetails(i)" [attr.aria-expanded]="isExpanded(i)" [title]="'Détail financier'">
                          <span class="chevron" [class.open]="isExpanded(i)">▶</span>
                        </button>
                        <app-product-image-carousel
                          *ngIf="line.produitId"
                          [productId]="line.produitId"
                          [alt]="lineLabel(line)"
                          [staticOnly]="true"
                          [thumbSize]="36"
                        />
                        <div>
                          <strong class="font-medium">{{ lineLabel(line) }}</strong>
                          <small class="product-sub">{{ line.produitId || ('invoices.detail_page.product_unlinked' | translate) }}</small>
                          <small class="conversion-sub text-muted" *ngIf="line.conversionLabel" style="display:block; font-size: 0.72rem;">
                            📦 {{ line.conversionLabel }}
                          </small>
                        </div>
                      </td>
                      <td [attr.data-label]="'invoices.detail_page.col_unit' | translate">
                        <span class="unit-with-icon">
                          <img [src]="unitIcon(line.unite)" class="unit-icon-xs" alt="" />
                          {{ unitLabel(line.unite) || ('invoices.detail_page.default_unit' | translate) }}
                        </span>
                        <small class="base-equiv text-muted" *ngIf="line.quantiteBase && line.uniteBase && line.unite !== line.uniteBase" style="display:block; font-size: 0.72rem;">
                          ({{ line.quantiteBase }} {{ unitLabel(line.uniteBase) }})
                        </small>
                      </td>
                      <td class="text-right font-bold qty" [attr.data-label]="'invoices.detail_page.col_qty' | translate">- {{ line.quantite || 0 }}</td>
                      <td class="text-right" [attr.data-label]="'financial_breakdown.unit_price_ht' | translate">
                        {{ line.prixUnitaire != null ? money(line.prixUnitaire) : ('financial_breakdown.amount_unavailable' | translate) }}
                      </td>
                      <td class="text-right font-bold text-success" [attr.data-label]="'financial_breakdown.total_ttc' | translate">
                        {{ line.totalTTC != null ? money(line.totalTTC) : ('financial_breakdown.amount_unavailable' | translate) }}
                      </td>
                    </tr>

                    <!-- Financial Breakdown Sub-Row -->
                    <tr class="financial-sub-row" *ngIf="isExpanded(i)">
                      <td colspan="5">
                        <div class="line-fin-breakdown">
                          <div class="fin-pill">
                            <span class="fin-lbl">{{ 'financial_breakdown.unit_price_ht' | translate }}</span>
                            <strong class="fin-val">{{ line.prixUnitHT != null ? money(line.prixUnitHT) : ('financial_breakdown.amount_unavailable' | translate) }}</strong>
                          </div>
                          <div class="fin-pill">
                            <span class="fin-lbl">{{ 'financial_breakdown.gross_ht' | translate }}</span>
                            <strong class="fin-val">{{ line.grossHT != null ? money(line.grossHT) : ('financial_breakdown.amount_unavailable' | translate) }}</strong>
                          </div>
                          <div class="fin-pill net">
                            <span class="fin-lbl">{{ 'financial_breakdown.net_ht' | translate }}</span>
                            <strong class="fin-val font-medium">{{ line.netHT != null ? money(line.netHT) : ('financial_breakdown.amount_unavailable' | translate) }}</strong>
                          </div>
                          <div class="fin-pill vat">
                            <span class="fin-lbl">
                              {{ lineTaxNameLabel(line.taxName, line.taxCode) | translate }}
                              · {{ taxTreatmentLabel(line.taxTreatment) | translate }}
                              <ng-container *ngIf="(line.taxTreatment === 'TAXABLE' || line.taxTreatment === 'ZERO_RATED') && line.taxRate != null">
                                ({{ displayVatRate(line.taxRate) }}%)
                              </ng-container>
                            </span>
                            <strong class="fin-val">{{ line.vatAmount != null ? money(line.vatAmount) : ('financial_breakdown.amount_unavailable' | translate) }}</strong>
                          </div>
                          <div class="fin-pill total">
                            <span class="fin-lbl font-bold">{{ 'financial_breakdown.total_ttc' | translate }}</span>
                            <strong class="fin-val text-success font-bold">{{ line.totalTTC != null ? money(line.totalTTC) : ('financial_breakdown.amount_unavailable' | translate) }}</strong>
                          </div>
                          <div class="fin-pill cost">
                            <span class="fin-lbl">{{ 'financial_breakdown.cost_ht' | translate }}</span>
                            <strong class="fin-val text-muted">{{ line.coutTotalHT != null ? money(line.coutTotalHT) : ('financial_breakdown.amount_unavailable' | translate) }}</strong>
                          </div>
                          <div class="fin-pill profit">
                            <span class="fin-lbl">{{ 'financial_breakdown.profit_ht' | translate }}</span>
                            <strong class="fin-val font-medium">{{ line.profitHT != null ? money(line.profitHT) : ('financial_breakdown.amount_unavailable' | translate) }}</strong>
                          </div>
                          <div class="fin-pill margin" *ngIf="line.margePct != null">
                            <span class="fin-lbl">{{ 'financial_breakdown.margin' | translate }}</span>
                            <strong class="fin-val font-bold" [class.text-danger]="(line.margePct ?? 0) < 0" [class.text-success]="(line.margePct ?? 0) >= 0">{{ line.margePct | number:'1.1-2' }}%</strong>
                          </div>
                          <div class="fin-pill margin-none" *ngIf="line.coutTotalHT == null || line.margePct == null" [title]="'financial_breakdown.margin_unavailable' | translate">
                            <span class="fin-lbl">{{ 'financial_breakdown.margin' | translate }}</span>
                            <span class="fin-val text-muted">{{ 'financial_breakdown.margin_unavailable' | translate }}</span>
                          </div>
                        </div>
                      </td>
                    </tr>
                  </ng-container>
                </tbody>
              </table>
            </div>
          </article>

          <app-payment-status-tracker
            [total]="current.netAEncaisser ?? current.montantTTC ?? 0"
            [paid]="current.montantPaye || 0"
            [remaining]="current.resteAPayer || 0"
            [status]="normalizePaymentStatus(current.statut, current.paymentStatus)"
            [showDetails]="true"
          />

          <article class="smp-card returns-panel">
            <div class="section-head">
              <div>
                <span class="smp-pill">{{ 'invoices.detail_page.returns_pill' | translate }}</span>
                <h4>{{ 'invoices.detail_page.returns_title' | translate }}</h4>
              </div>
              <a smpButton variant="secondary" size="sm" *ngIf="canReturn(current)" [routerLink]="['/app/invoices/returns', current.id]">{{ 'invoices.detail_page.manage_btn' | translate }}</a>
            </div>
            <div class="mini-list" *ngIf="activeReturns(current).length; else noReturns">
              <div *ngFor="let retour of activeReturns(current); trackBy: trackByIndex">
                <strong>{{ retour.nomProduit || retour.produitId || ('invoices.detail_page.product_returned' | translate) }}</strong>
                <span class="unit-with-icon"><img [src]="unitIcon(retour.unite)" class="unit-icon-xs" alt="" /> {{ retour.quantite }} {{ retour.unite || '' }}</span>
                <span class="unit-with-icon"><img [src]="locationTypeIcon(retour.localisation)" class="unit-icon-xs" alt="" /> {{ retour.localisation || ('invoices.detail_page.default_location' | translate) }}</span>
                <span>- {{ money(retour.montantTtcRetour) }}</span>
              </div>
            </div>
          </article>

          <article class="smp-card audit-panel">
            <span class="smp-pill">{{ 'invoices.detail_page.audit_pill' | translate }}</span>
            <h4>{{ 'invoices.detail_page.audit_title' | translate }}</h4>
            <div class="audit-grid">
              <span><b>{{ 'invoices.detail_page.audit_created' | translate }}</b>{{ current.dateCreation | date: 'short' }}</span>
              <span><b>{{ 'invoices.detail_page.audit_modified' | translate }}</b>{{ current.dateModification | date: 'short' }}</span>
              <span><b>{{ 'invoices.detail_page.audit_agent' | translate }}</b>{{ current.agentName || current.agentId || ('invoices.detail_page.audit_unknown' | translate) }}</span>
              <span><b>{{ 'invoices.detail_page.audit_nature' | translate }}</b>{{ current.nature || ('invoices.detail_page.audit_default_nature' | translate) }}</span>
            </div>
          </article>
        </section>
      </section>
    </ng-container>

    <app-confirm-modal
      [isOpen]="showCancelModal()"
      [title]="cancelTitle()"
      [message]="cancelMessage()"
      tone="danger"
      [confirmLabel]="cancelConfirmLabel()"
      [cancelLabel]="'invoices.detail_page.cancel_cancel' | translate"
      [processing]="cancelling()"
      (confirm)="confirmCancel()"
      (cancel)="dismissCancel()"
    />

      <section class="invoice-detail-dock sale" *ngIf="invoice() as current">
        <div class="dock-copy">
          <span>{{ 'invoices.detail_page.dock_label' | translate }}</span>
          <strong>{{ money(current.montantTTC) }}</strong>
          <small>{{ paymentLabel(current) }} - {{ activeReturns(current).length }} {{ 'invoices.detail_page.dock_returns' | translate }}</small>
        </div>
        <div class="dock-actions">
          <a smpButton variant="primary" *ngIf="isAdmin() && canPay(current)" [routerLink]="['/app/invoices/sale/cart']" [queryParams]="{ invoiceId: current.id }">
            {{ current.statut === 'EN_ATTENTE' ? ('invoices.sale_page.validate_and_pay_admin' | translate) : ('invoices.detail_page.pay_btn' | translate) }}
          </a>
          <button smpButton variant="primary" type="button" *ngIf="isAgent() && canValidate(current)" [loading]="validating()" (click)="validatePendingInvoice(current)">
            {{ 'invoices.detail_page.validate_btn' | translate }}
          </button>
          <a smpButton variant="primary" *ngIf="isAgent() && canPay(current)" [routerLink]="['/app/invoices/sale/cart']" [queryParams]="{ invoiceId: current.id }">{{ 'invoices.detail_page.pay_btn' | translate }}</a>
          <a smpButton variant="secondary" *ngIf="canReturn(current)" [routerLink]="['/app/invoices/returns', current.id]">{{ 'invoices.detail_page.return_btn' | translate }}</a>
          <a smpButton variant="secondary" *ngIf="isAdmin()" [routerLink]="['/app/invoices/print', current.id]">{{ 'invoices.detail_page.print_btn' | translate }}</a>
          <button smpButton variant="primary" type="button" *ngIf="canDownloadReceipt(current)" [loading]="exporting()" (click)="downloadReceipt()">{{ 'invoices.detail_page.receipt_btn_dock' | translate }}</button>
        </div>
      </section>

    <ng-template #wrongType>
      <app-empty-state icon="SVG" imgSrc="assets/smp_lite_icons/icon_facture.ico" [title]="'invoices.detail_page.wrong_type_title' | translate" [description]="'invoices.detail_page.wrong_type_desc' | translate" />
    </ng-template>
    <ng-template #noLines>
      <app-empty-state icon="LIN" [title]="'invoices.detail_page.no_lines_title' | translate" [description]="'invoices.detail_page.no_lines_desc' | translate" />
    </ng-template>
    <ng-template #noReturns>
      <app-empty-state icon="RET" [title]="'invoices.detail_page.no_returns_title' | translate" [description]="'invoices.detail_page.no_returns_desc' | translate" />
    </ng-template>
    <ng-template #emptyState>
      <app-empty-state *ngIf="!loading() && !error()" icon="VEN" [title]="'invoices.detail_page.not_found_title' | translate" [description]="'invoices.detail_page.not_found_desc' | translate" />
    </ng-template>
  `,
  styles: [
    `
      .detail-shell{display:grid;gap:10px}
      .hero-card{padding:14px 16px;display:flex;justify-content:space-between;gap:var(--smp-space-4);align-items:center;border-top:5px solid var(--smp-success)}
      .hero-info{display:flex;align-items:center;gap:16px}
      .hero-icon{width:44px;height:44px;object-fit:contain;opacity:.85}
      .unit-with-icon{display:inline-flex;align-items:center;gap:5px}
      .unit-icon-xs{width:16px;height:16px;object-fit:contain}
      h3{margin:10px 0 5px;font-size:clamp(1.5rem,2.2vw,2rem);letter-spacing:-.06em}
      h4{margin:8px 0 4px;letter-spacing:-.035em}
      p{margin:0;color:var(--smp-muted);line-height:1.55}
      .status-stack{display:grid;gap:6px;justify-items:end}
      .status-stack app-status-badge{justify-self:end}
      :host-context(html[dir="rtl"]) .status-stack{justify-items:start}
      small,.section-head small{color:var(--smp-muted);font-weight:600}
      .customer-link{color:var(--smp-primary);font-weight:600;text-decoration:none}
      .customer-link:hover{text-decoration:underline}
      .kpi-grid{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:10px}
      .kpi{padding:11px 13px;display:grid;gap:5px;align-content:start}
      .kpi span,.audit-grid b{color:var(--smp-muted);font-weight:600;font-size:.78rem}
      .kpi strong{font-size:var(--smp-text-xl);font-weight:700;font-variant-numeric:tabular-nums;letter-spacing:-.03em;color:var(--smp-success)}
      .detail-stack{display:grid;gap:10px}
      .lines-panel,.payment-panel,.returns-panel,.audit-panel{padding:12px;display:grid;gap:10px}
      .section-head{display:flex;justify-content:space-between;gap:var(--smp-space-3);align-items:center}
      .lines-actions{display:flex;align-items:center;gap:10px}
      .sm{font-size:.75rem;padding:4px 10px}
      .table-container{overflow-x:auto;border-radius:12px;border:1px solid var(--smp-border)}
      .sales-table{width:100%;border-collapse:collapse;font-size:.84rem}
      .sales-table th{background:var(--smp-surface-soft);color:var(--smp-muted);font-weight:800;padding:8px 10px;border-bottom:1px solid var(--smp-border);font-size:.72rem;text-transform:uppercase;letter-spacing:0.03em}
      .sales-table td{padding:8px 10px;border-bottom:1px solid var(--smp-border);color:var(--smp-text)}
      .master-row:hover{background:var(--smp-surface-soft)}
      .master-row.expanded{background:color-mix(in srgb,var(--smp-primary-soft,#eef2ff) 40%,transparent)}
      .product-cell{display:flex;align-items:center;gap:8px}
      .product-sub{display:block;font-size:.72rem;color:var(--smp-muted)}
      .toggle-btn{background:transparent;border:none;cursor:pointer;padding:2px;display:inline-flex;align-items:center;justify-content:center}
      .chevron{font-size:.7rem;color:var(--smp-muted);transition:transform .2s ease;display:inline-block}
      .chevron.open{transform:rotate(90deg);color:var(--smp-primary)}
      .financial-sub-row td{background:var(--smp-surface-soft);padding-block:8px 12px;padding-inline:36px 16px;border-bottom:1px solid var(--smp-border)}
      .line-fin-breakdown{display:flex;flex-wrap:wrap;align-items:center;gap:10px;font-size:.78rem}
      .fin-pill{display:flex;align-items:center;gap:5px;background:var(--smp-surface);border:1px solid var(--smp-border);border-radius:8px;padding:4px 8px}
      .fin-pill.discount .fin-val{color:var(--smp-danger)}
      .fin-pill.vat .fin-val{color:var(--smp-primary)}
      .fin-pill.total{border-color:color-mix(in srgb,var(--smp-success,#10b981) 40%,transparent);background:var(--smp-success-soft,rgba(16,185,129,.06))}
      .fin-lbl{color:var(--smp-muted);font-weight:600;font-size:.72rem}
      .fin-val{color:var(--smp-text)}
      .fin-sep{color:var(--smp-muted);font-size:.75rem;font-weight:600}
      .text-right{text-align:end}
      .font-bold{font-weight:700}
      .font-medium{font-weight:600}
      .text-muted{color:var(--smp-muted);font-size:.75rem}
      .text-success{color:var(--smp-success,#10b981)}
      .text-danger{color:var(--smp-danger,#ef4444)}
      .qty{color:var(--smp-success)}
      .financial-settlement-grid{display:grid;grid-template-columns:minmax(0,1.1fr) minmax(300px,.9fr);gap:10px;align-items:start}
      .payment-settlement-panel{padding:13px;display:flex;flex-direction:column;gap:10px}
      .payments-list{display:flex;flex-direction:column;gap:8px}
      .payment-item{display:flex;justify-content:space-between;align-items:center;padding:8px 12px;border:1px solid var(--smp-border);border-radius:10px;background:var(--smp-surface-soft)}
      .p-mode{display:flex;align-items:center;gap:6px;font-size:.85rem}
      .p-check{color:var(--smp-success);font-weight:900}
      .p-amount{font-size:.9rem}
      .settlement-status-bar{margin-top:auto;padding:10px 14px;border-radius:10px;display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:8px}
      .settle-action{white-space:nowrap}
      .settlement-status-bar.settled{background:var(--smp-success-soft,rgba(16,185,129,.08));border:1px solid color-mix(in srgb,var(--smp-success,#10b981) 25%,transparent)}
      .settlement-status-bar.settled .settle-val{color:var(--smp-success);font-size:1.15rem;font-weight:900}
      .settlement-status-bar.unsettled{background:var(--smp-warning-soft,rgba(245,158,11,.08));border:1px solid color-mix(in srgb,var(--smp-warning,#f59e0b) 25%,transparent)}
      .settlement-status-bar.unsettled .settle-val{color:var(--smp-warning,#d97706);font-size:1.15rem;font-weight:900}
      .settle-lbl{font-weight:750;font-size:.88rem}
      .audit-grid{display:grid;grid-template-columns:1fr;gap:9px}
      .audit-grid span,.mini-list div{display:grid;gap:var(--smp-space-1);padding:11px;border:1px solid var(--smp-border);border-radius:14px;background:var(--smp-surface-soft)}
      .mini-list{display:grid;gap:8px}
      .mini-list span{color:var(--smp-muted);font-weight:800}
      .returns-panel{border-inline-start:5px solid var(--smp-warning)}
      .session-guard{display:flex;flex-wrap:wrap;align-items:center;gap:12px;padding:12px 14px;border:1px solid var(--smp-warning);border-radius:10px;background:var(--smp-warning-soft);color:var(--smp-text);font-weight:750}
      .session-guard span{flex:1;min-width:min(100%,260px)}
      .session-info{display:flex;flex-wrap:wrap;justify-content:space-between;gap:12px;align-items:center;padding:12px 14px;border:1px solid var(--smp-border);border-radius:10px;background:var(--smp-surface-soft);min-width:0}
      .session-info-main{display:flex;flex-wrap:wrap;align-items:center;gap:10px;min-width:0}
      .session-info-meta{display:flex;flex-wrap:wrap;align-items:center;gap:12px}
      .session-info span,.session-agent,.session-legacy-note{overflow-wrap:anywhere;color:var(--smp-muted);font-size:.875rem}
      .session-link{font-variant-numeric:tabular-nums;font-weight:700;color:var(--smp-primary);text-decoration:none}
      .session-link:hover,.session-view-link:hover{text-decoration:underline}
      .session-view-link{font-size:.85rem;font-weight:600;color:var(--smp-primary);text-decoration:none}
      .session-info b{color:var(--smp-success);font-size:.85rem}
      .session-info b.closed{color:var(--smp-danger)}
      .hidden-pay{display:none!important}.hidden-cancel{display:none!important}
      @media(max-width:1000px){.kpi-grid{grid-template-columns:repeat(2,minmax(0,1fr))}}
      @media(max-width:850px){.financial-settlement-grid{grid-template-columns:1fr}}
      @media(max-width:560px){.hero-card,.section-head{display:grid}.status-stack{justify-items:start}.status-stack app-status-badge{justify-self:start}.session-info{grid-template-columns:1fr;gap:5px}.table-container{overflow:visible;border:0}.sales-table{min-width:0;display:block}.sales-table thead{display:none}.sales-table tbody{display:grid;gap:8px}.sales-table tr.master-row{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:4px;padding:8px;border:1px solid var(--smp-border);border-radius:12px;background:var(--smp-surface)}.sales-table tr.master-row td{display:grid;gap:3px;min-width:0;padding:6px 4px;border:0;overflow-wrap:anywhere;text-align:start}.sales-table tr.master-row td::before{content:attr(data-label);color:var(--smp-muted);font-size:.68rem;font-weight:700}.sales-table tr.master-row .product-cell{grid-column:1/-1;display:flex}.sales-table tr.master-row .product-cell::before{content:none}.sales-table tr.financial-sub-row{display:block}.sales-table .financial-sub-row td{display:block;padding:8px;border:1px solid var(--smp-border);border-radius:12px}.sales-table .financial-sub-row td::before{content:none}.line-fin-breakdown{display:grid;grid-template-columns:repeat(2,minmax(0,1fr))}.fin-pill{min-width:0;flex-wrap:wrap}}
      @media(max-width:380px){.kpi-grid{grid-template-columns:1fr}}
    `,
  ],
})
export class SalesInvoiceDetailPage implements OnInit {
  readonly trackByIndex = (i: number) => i;
  private readonly repository = inject(InvoiceRepository);
  private readonly invoiceIntentFactory = inject(InvoiceIntentFactory);
  private readonly route = inject(ActivatedRoute);
  protected readonly unitIcon = unitIcon;
  protected readonly unitLabel = unitLabel;
  protected readonly locationTypeIcon = locationTypeIcon;
  protected readonly normalizePaymentStatus = normalizePaymentStatus;
  private readonly translate = inject(TranslateService);
  private readonly toast = inject(ToastService);
  private readonly cdr = inject(ChangeDetectorRef);
  private readonly destroyRef = inject(DestroyRef);
  private readonly authSession = inject(AuthSessionService);
  private readonly dailySessionRepository = inject(AgentDailySessionRepository);
  readonly currencySvc = inject(CurrencyService);

  readonly invoice = signal<InvoiceDetailResponse | null>(null);
  readonly loading = signal(false);
  readonly error = signal<string | null>(null);
  readonly exporting = signal(false);
  readonly showCancelModal = signal(false);
  readonly cancelling = signal(false);
  readonly cancelStep = signal<1 | 2>(1);
  readonly validating = signal(false);
  readonly actionError = signal<string | null>(null);
  readonly currentSession = signal<AgentDailySession | null>(null);
  readonly expandedLines = signal<Set<number>>(new Set<number>());

  private readonly hasPayments = (invoice: InvoiceDetailResponse): boolean =>
    (invoice.historiquePaiements?.length ?? 0) > 0 || Number(invoice.montantPaye ?? 0) > 0;

  readonly cancelTitle = computed(() => {
    const inv = this.invoice();
    if (inv && this.hasPayments(inv) && this.cancelStep() === 2) {
      return this.translate.instant('invoices.detail_page.cancel_title_confirm');
    }
    return this.translate.instant('invoices.detail_page.cancel_title');
  });

  readonly cancelMessage = computed(() => {
    const inv = this.invoice();
    const numero = inv?.numeroFacture || inv?.id || '?';
    if (inv && this.hasPayments(inv) && this.cancelStep() === 2) {
      return this.translate.instant('invoices.detail_page.cancel_message_paid_confirm', { numero });
    }
    if (inv && this.hasPayments(inv)) {
      return this.translate.instant('invoices.detail_page.cancel_message_paid');
    }
    return this.translate.instant('invoices.detail_page.cancel_message', { numero });
  });

  readonly cancelConfirmLabel = computed(() => {
    const inv = this.invoice();
    if (inv && this.hasPayments(inv) && this.cancelStep() === 1) {
      return this.translate.instant('invoices.detail_page.cancel_continue');
    }
    return this.translate.instant('invoices.detail_page.cancel_confirm');
  });

  constructor() {
    this.translate.onLangChange.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => this.cdr.markForCheck());
  }

  ngOnInit(): void {
    this.loadCurrentSession();
    const invoiceId = this.route.snapshot.paramMap.get('invoiceId');
    if (!invoiceId) {
      this.error.set(this.translate.instant('invoices.detail_page.err_missing_id'));
      return;
    }
    this.load(invoiceId);
  }

  private loadCurrentSession(): void {
    if (!this.isAgent()) return;
    this.dailySessionRepository.getCurrentSession().pipe(
      catchError(() => of(null)),
      takeUntilDestroyed(this.destroyRef),
    ).subscribe((session) => this.currentSession.set(session?.status === 'OPEN' ? session : null));
  }

  retry(): void {
    const invoiceId = this.route.snapshot.paramMap.get('invoiceId');
    if (invoiceId) this.load(invoiceId);
  }

  load(invoiceId: string): void {
    this.loading.set(true);
    this.error.set(null);
    this.repository.getById(invoiceId).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (invoice) => {
        this.invoice.set(invoice);
        this.loading.set(false);
      },
      error: () => {
        this.error.set(this.translate.instant('invoices.detail_page.err_not_found'));
        this.loading.set(false);
      },
    });
  }

  canCancel(invoice: InvoiceDetailResponse): boolean {
    return this.isSale(invoice) && (invoice.statut || '').toUpperCase() !== 'ANNULEE';
  }

  promptCancel(invoice: InvoiceDetailResponse): void {
    this.cancelStep.set(1);
    this.showCancelModal.set(true);
  }

  confirmCancel(): void {
    const invoiceId = this.invoice()?.id;
    if (!invoiceId) return;
    const inv = this.invoice();
    if (inv && this.hasPayments(inv) && this.cancelStep() === 1) {
      this.cancelStep.set(2);
      return;
    }
    this.cancelling.set(true);
    this.invoiceIntentFactory.cancelInvoice(invoiceId);
    this.repository.cancel(invoiceId).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (updated) => {
        this.invoice.set(updated);
        this.showCancelModal.set(false);
        this.cancelling.set(false);
      },
      error: () => {
        this.cancelling.set(false);
        this.error.set(this.translate.instant('invoices.detail_page.cancel_error'));
      },
    });
  }

  dismissCancel(): void {
    this.showCancelModal.set(false);
    this.cancelStep.set(1);
  }

  downloadReceipt(): void {
    const invoice = this.invoice();
    if (!invoice || !this.canDownloadReceipt(invoice)) return;
    const invoiceId = invoice.id;
    this.exportBlob(invoiceId);
  }

  canDownloadCurrentReceipt(): boolean {
    const invoice = this.invoice();
    return !!invoice && this.canDownloadReceipt(invoice);
  }

  canDownloadReceipt(invoice: InvoiceDetailResponse): boolean {
    return isFinalPaidSale(invoice.type, invoice.statut);
  }

  private exportBlob(invoiceId: string): void {
    this.exporting.set(true);
    this.error.set(null);
    this.repository.exportReceipt(invoiceId, this.translate.instant('invoices.detail_page.pdf_desc')).pipe(
      takeUntilDestroyed(this.destroyRef),
    ).subscribe({
      next: (blob) => {
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = `smp-recu-${invoiceId}.pdf`;
        link.click();
        URL.revokeObjectURL(url);
        this.exporting.set(false);
      },
      error: () => {
        this.error.set(this.translate.instant('invoices.detail_page.err_pdf'));
        this.exporting.set(false);
      },
    });
  }

  pageTitle(): string {
    return this.invoice()?.numeroFacture || this.translate.instant('invoices.detail_page.default_title');
  }

  invoiceStatusBadgeTone(status?: string): StatusTone {
    switch (getInvoiceStatusTone(status)) {
      case 'success': return 'success';
      case 'warning': return 'warning';
      case 'danger': return 'danger';
      case 'primary': return 'primary';
      case 'violet': return 'violet';
      default: return 'secondary';
    }
  }

  isSale(invoice: InvoiceDetailResponse): boolean {
    return (invoice.type || '').toUpperCase() === 'VENTE';
  }

  lineLabel(line: InvoiceLine): string {
    return line.nomProduit || line.designation || this.translate.instant('invoices.detail_page.product_sold');
  }

  payments(invoice: InvoiceDetailResponse): InvoicePaymentResponse[] {
    return invoice.historiquePaiements ?? [];
  }

  activeReturns(invoice: InvoiceDetailResponse): InvoiceReturnResponse[] {
    return (invoice.historiqueRetours ?? []).filter((retour) => retour.actif !== false);
  }

  stockImpactLabel(invoice: InvoiceDetailResponse): string {
    if (!invoice.stockImpacting) return this.translate.instant('invoices.detail_page.stock_none');
    return invoice.statut === 'EN_ATTENTE' ? this.translate.instant('invoices.detail_page.stock_pending') : this.translate.instant('invoices.detail_page.stock_applied');
  }

  paymentLabel(invoice: InvoiceDetailResponse): string {
    const remaining = Number(invoice.resteAPayer ?? 0);
    if (remaining <= 0) return this.translate.instant('invoices.detail_page.pay_settled');
    const paid = Number(invoice.montantPaye ?? 0);
    return paid > 0 ? this.translate.instant('invoices.detail_page.pay_partial') : this.translate.instant('invoices.detail_page.pay_unpaid');
  }

  canPay(invoice: InvoiceDetailResponse): boolean {
    return this.isSale(invoice)
      && this.actionPolicy(invoice).canPay
      && Number(invoice.resteAPayer ?? invoice.netAEncaisser ?? invoice.montantTTC ?? 0) > 0;
  }

  isAdmin(): boolean {
    return this.authSession.role() === 'ADMIN';
  }

  isAgent(): boolean {
    return this.authSession.role() === 'AGENT';
  }

  actionPolicy(invoice: InvoiceDetailResponse) {
    const session = this.currentSession();
    return getInvoiceActionPolicy({
      role: this.authSession.role(),
      status: invoice.statut,
      sessionOpen: session?.status === 'OPEN',
      invoiceSessionId: invoice.sessionId,
      currentSessionId: session?.id,
      remainingAmount: invoice.resteAPayer ?? invoice.netAEncaisser ?? invoice.montantTTC,
      amountPaid: invoice.montantPaye,
    });
  }

  canValidate(invoice: InvoiceDetailResponse): boolean {
    return this.isSale(invoice) && this.actionPolicy(invoice).canValidate;
  }

  actionMessageKey(invoice: InvoiceDetailResponse): string {
    const reason = this.actionPolicy(invoice).validationBlockedReason;
    if (reason === 'SESSION_REQUIRED') return 'invoices.detail_page.session_required';
    if (reason === 'SESSION_MISMATCH') return 'invoices.detail_page.session_mismatch';
    return 'invoices.detail_page.session_closed';
  }

  paymentMessageKey(invoice: InvoiceDetailResponse): string {
    const reason = this.actionPolicy(invoice).paymentBlockedReason;
    if (reason === 'SESSION_MISMATCH') return 'invoices.detail_page.session_mismatch';
    if (reason === 'SESSION_REQUIRED' || reason === 'SESSION_UNAVAILABLE') return 'invoices.detail_page.session_closed';
    return 'invoices.detail_page.session_closed';
  }

  isLinkedSessionOpen(invoice: InvoiceDetailResponse): boolean {
    const session = this.currentSession();
    return Boolean(session?.status === 'OPEN' && invoice.sessionId && invoice.sessionId === session.id);
  }

  validatePendingInvoice(invoice: InvoiceDetailResponse): void {
    if (!this.canValidate(invoice) || this.validating()) return;
    this.validating.set(true);
    this.actionError.set(null);
    this.repository.validate(invoice.id).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (validated) => {
        this.invoice.set(validated);
        this.validating.set(false);
        this.toast.success(this.translate.instant('invoices.detail_page.validate_action_success'));
      },
      error: (error: unknown) => {
        const mapped = mapBackendError(error, 'invoices.detail_page.validate_action_error');
        this.actionError.set(null);
        this.toast.error(this.translate.instant(mapped.messageKey));
        this.validating.set(false);
      },
    });
  }

  canReturn(invoice: InvoiceDetailResponse | null | undefined): boolean {
    return canReturnInvoiceByRawStatus(invoice?.statut);
  }

  money(value?: number | string | null): string {
    if (value == null) return this.currencySvc.format(null);
    try {
      const exact = typeof value === 'string' ? MoneyDecimal.fromString(value) : MoneyDecimal.fromNumber(value);
      return this.currencySvc.format(exact);
    } catch {
      return this.currencySvc.format(null);
    }
  }

  isExpanded(index: number): boolean {
    return this.expandedLines().has(index);
  }

  toggleLineDetails(index: number): void {
    this.expandedLines.update(set => {
      const next = new Set(set);
      if (next.has(index)) next.delete(index);
      else next.add(index);
      return next;
    });
  }

  allExpanded(invoice: InvoiceDetailResponse): boolean {
    const lines = invoice.lignes;
    if (!lines || lines.length === 0) return false;
    return this.expandedLines().size === lines.length;
  }

  toggleAllDetails(invoice: InvoiceDetailResponse): void {
    const lines = invoice.lignes;
    if (!lines) return;
    if (this.allExpanded(invoice)) {
      this.expandedLines.set(new Set<number>());
    } else {
      this.expandedLines.set(new Set<number>(lines.map((_, i) => i)));
    }
  }

  displayVatRate(rate?: number | null): string {
    if (rate == null) return '0';
    const pct = rate <= 1 ? rate * 100 : rate;
    return pct.toFixed(pct % 1 === 0 ? 0 : 2);
  }

  taxTreatmentLabel(treatment?: InvoiceLine['taxTreatment']): string {
    switch (treatment) {
      case 'TAXABLE': return 'financial_breakdown.treatment.taxable';
      case 'EXEMPT': return 'financial_breakdown.treatment.exempt';
      case 'ZERO_RATED': return 'financial_breakdown.treatment.zero_rated';
      case 'NOT_APPLICABLE': return 'financial_breakdown.treatment.not_applicable';
      default: return 'financial_breakdown.treatment.unknown';
    }
  }

  lineTaxNameLabel(taxName?: string | null, taxCode?: string | null): string {
    return taxNameLabel(taxName, taxCode);
  }

  readonly financialSummary = computed<FinancialBreakdownData | null>(() => {
    const current = this.invoice();
    if (!current) return null;

    const taxSummary: InvoiceTaxSummaryItem[] = Array.isArray(current.taxSummary)
      ? current.taxSummary
      : [];

    return {
      totalHT: current.montantHT,
      vatAmount: current.tva,
      totalTTC: current.montantTTC,
      costHT: current.totalCostHT,
      profitHT: current.profitHT,
      marginPct: current.margePct,
      taxSummary,
    };
  });

  protected readonly Number = Number;
}
