import { HttpClient } from '@angular/common/http';
import { CommonModule } from '@angular/common';
import { AfterViewInit, ChangeDetectionStrategy, Component, computed, DestroyRef, ElementRef, OnDestroy, OnInit, ViewChild, inject, signal } from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';
import { Subject, catchError, debounceTime, distinctUntilChanged, of, switchMap } from 'rxjs';
import { ApiUrlService } from '../../../core/services/api-url.service';
import { CartDraftStorageService, CartRecoverySnapshot } from '../../../core/services/cart-draft-storage.service';
import { UserContextService } from '../../../core/services/user-context.service';
import { AuthSessionService } from '../../../core/services/auth-session.service';
import { ToastService } from '../../../core/services/toast.service';
import { CustomerInsightsPanelComponent } from '../components/customer-insights-panel.component';
import { InvoicePageSkeletonComponent } from '../components/invoice-page-skeleton.component';
import { InvoicePaymentMode, InvoiceLineDraft } from '../models/invoice.model';
import { InvoiceFacade } from '../services/domain/invoice-facade.service';
import { InvoiceKeyboardShortcutsService } from '../services/invoice-keyboard-shortcuts.service';
import { CustomerRepository } from '../data/customer.repository';
import { ProductRepository } from '../../products/data/product.repository';
import { ProductSummary } from '../../products/models/product.model';
import { SmpEnumPipe } from '../../../shared/pipes/smp-enum.pipe';
import { SmpButtonComponent } from '../../../shared/ui/smp-button.component';
import { SmpDocumentActionBarComponent } from '../../../shared/ui/smp-document-action-bar.component';
import { StatusBadgeComponent } from '../../../shared/ui/status-badge.component';
import { PaymentSummaryComponent } from '../../../shared/ui/payment-summary.component';
import { InvoiceHeaderComponent } from '../components/invoice-header/invoice-header.component';
import { ServicePriceDialogComponent } from '../../../shared/ui/service-price-dialog/service-price-dialog.component';
import { InvoiceLineGridComponent } from '../../../shared/ui/invoice-lines/invoice-line-grid/invoice-line-grid.component';
import { ConfirmModalComponent } from '../../../shared/ui/confirm-modal.component';
import { getInvoiceActionPolicy } from '../domain/invoice-action-policy';
import { SessionContextBannerComponent } from '../components/session-context-banner.component';
import { NumericPadComponent } from '../../../shared/ui/numeric-pad.component';
import { ProductImageCarouselComponent } from '../../products/components/product-image-carousel.component';

@Component({
  selector: 'app-sales-invoice-page',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {class: 'smp-page-host'},
  imports: [CommonModule, FormsModule, CustomerInsightsPanelComponent, InvoicePageSkeletonComponent, TranslatePipe, SmpEnumPipe, RouterLink, SmpButtonComponent, SmpDocumentActionBarComponent, StatusBadgeComponent, PaymentSummaryComponent, InvoiceHeaderComponent, ServicePriceDialogComponent, InvoiceLineGridComponent, ConfirmModalComponent, SessionContextBannerComponent, NumericPadComponent, ProductImageCarouselComponent],
  template: `
    <app-invoice-page-skeleton *ngIf="facade.loading()" />
    <article class="invoice-workspace sale" [class.mobile-payment-dock-visible]="showMobilePaymentDock()" *ngIf="!facade.loading()">
      <!-- Zone A: Compact Commercial Document Action Bar -->
      <app-smp-document-action-bar
        [label]="'invoices.sale_page.workspace.doc_eyebrow' | translate"
        [reference]="pageTitle()"
        [statusLabel]="statusLabel()"
        [statusTone]="facade.createdInvoice() ? 'primary' : 'secondary'"
        [hint]="documentBarHint()"
        [ariaLabel]="'invoices.sale_page.workspace.zone_header' | translate"
      >
        <button
          *ngIf="facade.selectedCustomer()"
          smpButton
          variant="ghost"
          size="sm"
          type="button"
          (click)="customerInsightsOpen.set(!customerInsightsOpen())"
        >
          {{ (customerInsightsOpen() ? 'invoices.sale_page.workspace.hide_doc_options' : 'invoices.sale_page.workspace.more_doc_options') | translate }}
        </button>
        <a smpButton variant="secondary" size="sm" routerLink="/app/invoices/sale">{{ 'invoices.sale_page.catalog_title' | translate }}</a>
        <a smpButton variant="secondary" size="sm" routerLink="/app/invoices/history">{{ 'invoices.sale_page.workspace.back_to_history' | translate }}</a>
        <button smpButton variant="primary" size="sm" type="button" (click)="onNewSale()">{{ 'invoices.sale_page.new_sale' | translate }}</button>
      </app-smp-document-action-bar>

      <div class="preview-memory-banner" *ngIf="isInMemoryPreview()" role="note">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="15" height="15" aria-hidden="true"><circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/></svg>
        <span>{{ 'invoices.sale_page.workspace.preview_memory_note' | translate }}</span>
      </div>

      <app-session-context-banner />

      <div class="session-guard" *ngIf="noOpenSession()" role="alert" aria-live="assertive">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="18" height="18" aria-hidden="true"><circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/></svg>
        <span>{{ 'invoices.sale_page.session_guard_message' | translate }}</span>
        <a smpButton variant="primary" size="sm" routerLink="/app/pos-management/daily-session">{{ 'invoices.sale_page.session_guard_action' | translate }}</a>
      </div>

      <div class="smp-inline-error" *ngIf="facade.error() as msg" role="alert" aria-live="assertive">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="18" height="18" aria-hidden="true"><circle cx="12" cy="12" r="10"/><line x1="15" y1="9" x2="9" y2="15"/><line x1="9" y1="9" x2="15" y2="15"/></svg>
        <span>{{ msg }}</span>
      </div>

      <!-- Unified Commercial Metadata Strip -->
      <app-invoice-header
        [invoiceDate]="facade.invoiceDate"
        [invoiceNumber]="facade.createdInvoice()?.numeroFacture"
        [customerLabel]="facade.customerLabel()"
        [selectedCustomer]="facade.selectedCustomer()"
        [totalLines]="facade.paymentLineCount()"
        [composition]="facade.invoiceComposition()"
        [stockKpi]="stockKpi()"
        [paymentModeLabel]="paymentModeLabel()"
        [paymentMode]="facade.paymentMode"
        [statusLabel]="statusLabel()"
        (dateChange)="facade.invoiceDate = $event"
        (customerSelect)="facade.selectCustomer($event)"
      />

      <app-customer-insights-panel *ngIf="facade.selectedCustomer() && customerInsightsOpen()" [customerId]="facade.selectedCustomer()?.id" />

      <!-- Zone B & C: Commercial Line Composition Sheet + Docked Financial Panel -->
      <section class="active-workspace">
        <section class="doc-lines-sheet" [attr.aria-label]="'invoices.sale_page.workspace.zone_composition' | translate">
          <div class="sheet-toolbar">
            <div class="sheet-title-group">
              <h3>{{ 'invoices.sale_page.lines_title' | translate }}</h3>
              <span class="sheet-count tabular">{{ 'invoices.sale_page.workspace.lines_badge' | translate:{ count: facade.lines().length } }}</span>
            </div>
            <div class="composer-actions" *ngIf="!facade.createdInvoice()">
              <button
                smpButton
                [variant]="keypadOpen() ? 'primary' : 'ghost'"
                size="sm"
                *ngIf="facade.lines().length > 0"
                type="button"
                (click)="toggleCartKeypad()"
              >
                {{ 'invoices.cart_keypad.toggle_btn' | translate }}
              </button>
              <button smpButton variant="ghost" size="sm" type="button" (click)="facade.clearLines()" [disabled]="facade.saving() || facade.lines().length === 0">{{ 'invoices.sale_page.clear_cart' | translate }}</button>
              <button smpButton variant="secondary" size="sm" type="button" (click)="facade.saveDraft()" [loading]="facade.draftSaving()" [disabled]="facade.lines().length === 0 || !!facade.draftSaved() || facade.saving() || facade.draftSaving()">
                {{ 'invoices.sale_page.save_draft' | translate }}
              </button>
            </div>
          </div>

          <ng-container *ngIf="facade.createdInvoice() as existingInvoice; else salePreparation">
            <div class="existing-invoice-lines" *ngIf="existingInvoice.lignes?.length; else noPersistedLines">
              <table class="existing-invoice-table">
                <thead>
                  <tr>
                    <th>{{ 'invoices.detail_page.col_product' | translate }}</th>
                    <th>{{ 'invoices.detail_page.col_qty' | translate }}</th>
                    <th>{{ 'financial_breakdown.unit_price_ht' | translate }}</th>
                    <th>{{ 'financial_breakdown.total_ttc' | translate }}</th>
                  </tr>
                </thead>
                <tbody>
                  <tr *ngFor="let line of existingInvoice.lignes; trackBy: trackByIndex">
                    <td class="persisted-product">
                      <div class="persisted-prod-row">
                        <app-product-image-carousel
                          *ngIf="line.produitId"
                          [productId]="line.produitId"
                          [alt]="line.nomProduit || line.designation || ''"
                          [staticOnly]="true"
                          [thumbSize]="34"
                        />
                        <div>
                          <strong>{{ line.nomProduit || line.designation || ('invoices.detail_page.product_sold' | translate) }}</strong>
                          <small>{{ line.produitId || ('invoices.detail_page.product_unlinked' | translate) }}</small>
                        </div>
                      </div>
                    </td>
                    <td [attr.data-label]="'invoices.detail_page.col_qty' | translate">{{ line.quantite || 0 }} {{ line.unite || ('invoices.detail_page.default_unit' | translate) }}</td>
                    <td [attr.data-label]="'financial_breakdown.unit_price_ht' | translate">{{ facade.currencySvc.format(line.prixUnitaire) }}</td>
                    <td [attr.data-label]="'financial_breakdown.total_ttc' | translate"><strong>{{ line.totalTTC != null ? facade.currencySvc.format(line.totalTTC) : ('financial_breakdown.amount_unavailable' | translate) }}</strong></td>
                  </tr>
                </tbody>
              </table>
            </div>
            <ng-template #noPersistedLines>
              <p class="existing-lines-empty">{{ 'invoices.detail_page.no_lines' | translate }}</p>
            </ng-template>
          </ng-container>
          <ng-template #salePreparation>
            <div class="sheet-entry-bar" [attr.aria-label]="'invoices.sale_page.cart_title' | translate">
              <div class="cart-recovery-warning" *ngIf="facade.cartRecoveryUnavailable()" role="status" aria-live="polite">
                {{ 'invoices.sale_page.cart_recovery_unavailable' | translate }}
              </div>

              <!-- Integrated quick product search & barcode add -->
              <div class="quick-search-bar" [attr.aria-label]="'invoices.sale_page.workspace.quick_search_label' | translate">
                <div class="quick-search-input-wrap">
                  <svg class="qs-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="16" height="16" aria-hidden="true"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>
                  <input
                    #quickSearchInput
                    type="search"
                    class="qs-input"
                    [(ngModel)]="quickSearchTerm"
                    (ngModelChange)="onQuickSearchChange($event)"
                    (keydown.enter)="onQuickSearchEnter()"
                    (keydown.escape)="clearQuickSearch()"
                    [placeholder]="'invoices.sale_page.workspace.quick_search_ph' | translate"
                    [disabled]="facade.saving()"
                    autocomplete="off"
                  />
                  <button smpButton variant="secondary" size="sm" type="button" [loading]="quickSearchLoading()" [disabled]="facade.saving()" (click)="onQuickSearchEnter()">
                    {{ 'invoices.sale_page.workspace.quick_search_btn' | translate }}
                  </button>
                </div>

                <div class="quick-search-results" *ngIf="quickSearchOpen()">
                  <div class="qs-loading" *ngIf="quickSearchLoading()">{{ 'invoices.sale_page.workspace.quick_search_loading' | translate }}</div>
                  <div class="qs-empty" *ngIf="!quickSearchLoading() && quickSearchResults().length === 0">
                    {{ 'invoices.sale_page.workspace.quick_search_empty' | translate }}
                  </div>
                  <div class="qs-row" *ngFor="let prod of quickSearchResults(); trackBy: trackByProductId">
                    <div class="qs-prod-meta">
                      <strong>{{ prod.designation }}</strong>
                      <small class="tabular">
                        {{ prod.sku || prod.reference || prod.codeBarres || prod.id }}
                        <ng-container *ngIf="prod.unit"> · {{ prod.unit }}</ng-container>
                      </small>
                    </div>
                    <app-status-badge
                      [label]="(prod.stockTotal ?? 0) > 0 ? (('invoices.sale_page.workspace.quick_search_in_stock' | translate) + ' · ' + (prod.stockTotal ?? 0)) : ('invoices.sale_page.workspace.quick_search_out_of_stock' | translate)"
                      [tone]="(prod.stockTotal ?? 0) > 0 ? 'success' : 'danger'"
                    />
                    <span class="qs-price tabular">{{ facade.currencySvc.format(prod.salePrice ?? 0) }}</span>
                    <button smpButton variant="primary" size="sm" type="button" [disabled]="facade.saving()" (click)="onQuickAddProduct(prod)">
                      {{ 'invoices.sale_page.workspace.quick_search_add' | translate }}
                    </button>
                  </div>
                </div>
              </div>

              <div class="service-buttons" *ngIf="facade.serviceDefinitions().length || facade.servicesLoading()">
                <ng-container *ngIf="!facade.servicesLoading(); else servicesLoadingTmpl">
                  <button *ngFor="let svc of facade.serviceDefinitions(); trackBy: trackByServiceType" smpButton variant="secondary" size="sm" type="button" class="service-btn" (click)="onAddService(svc)" [disabled]="facade.saving()">
                    <img [src]="svc.icon" [alt]="svc.labelKey | translate" class="service-icon" />
                    <span>{{ svc.labelKey | translate }}</span>
                  </button>
                </ng-container>
                <ng-template #servicesLoadingTmpl>
                  <span class="service-loading">{{ 'invoices.sale_page.services_loading' | translate }}</span>
                </ng-template>
              </div>
            </div>

              <app-invoice-line-grid
                [lines]="facade.lines()"
                [lineSubtotals]="cartLineSubtotals()"
                [lineSuggestions]="facade.lineSuggestions()"
                [activeClientLineId]="activeClientLineId()"
                [locked]="facade.saving()"
                [addManualLineDisabled]="facade.saving()"
                [emptyActionLabel]="'invoices.sale_page.catalog_title' | translate"
                (emptyAction)="openProductCatalog()"
                (lineChanged)="facade.touchCart()"
                (lineUnitChanged)="facade.onLineUnitChanged($event)"
                (lineDesignationChanged)="facade.onLineDesignationChanged($event)"
                (lineSearch)="facade.searchLineProduct($event)"
                (lineLinkProduct)="facade.linkLineToProduct($event.index, $event.product)"
                (lineIncrement)="facade.incrementLineQuantity($event)"
                (lineDecrement)="facade.decrementLineQuantity($event)"
                (lineQuantityEnter)="focusLineQuantity($event)"
                (linePriceEnter)="focusLinePrice($event)"
                (lineDiscountChange)="facade.touchCart()"
                (lineRemove)="onRemoveLine($event)"
                (lineDuplicate)="onDuplicateLine($event)"
                (lineFocused)="onLineFocused($event)"
                (lineFieldFocused)="onLineFieldFocused($event)"
                (priceSubmit)="focusPaymentAmount()"
                (addManualLine)="facade.addManualLine()"
              />

              <!-- Integrated POS Numeric Keypad for Active Cart Line Quantity or Unit Price -->
              <section
                class="cart-keypad-panel"
                *ngIf="keypadOpen() && facade.lines().length > 0"
                [attr.aria-label]="'invoices.cart_keypad.title' | translate"
              >
                <div class="ckp-head">
                  <div class="ckp-line-selector" *ngIf="activeLine() as line">
                    <app-product-image-carousel
                      *ngIf="line.productId"
                      [productId]="line.productId"
                      [alt]="line.designation"
                      [staticOnly]="true"
                      [thumbSize]="36"
                    />
                    <div class="ckp-line-copy">
                      <span class="ckp-eyebrow">{{ 'invoices.cart_keypad.active_line' | translate }}</span>
                      <strong>{{ line.designation || ('invoices.sale_page.empty_line' | translate) }}</strong>
                    </div>
                  </div>
                  <div class="ckp-head-actions">
                    <div class="ckp-target-switch" role="group" [attr.aria-label]="'invoices.cart_keypad.title' | translate">
                      <button
                        type="button"
                        class="ckp-target-btn"
                        [class.active]="keypadTarget() === 'quantity'"
                        (click)="keypadTarget.set('quantity')"
                      >
                        {{ 'invoices.sale_page.workspace.keypad_target_qty' | translate }}
                      </button>
                      <button
                        type="button"
                        class="ckp-target-btn"
                        [class.active]="keypadTarget() === 'price'"
                        [disabled]="!!activeLine()?.unitPriceUnavailable"
                        (click)="keypadTarget.set('price')"
                      >
                        {{ 'invoices.sale_page.workspace.keypad_target_price' | translate }}
                      </button>
                    </div>
                    <button type="button" class="ckp-close" (click)="keypadOpen.set(false)" [attr.aria-label]="'common.close' | translate">×</button>
                  </div>
                </div>

                <div class="ckp-body" *ngIf="activeLine() as line">
                  <div class="ckp-side">
                    <div class="ckp-presets" *ngIf="keypadTarget() === 'quantity'">
                      <span class="ckp-preset-label">{{ 'invoices.cart_keypad.presets_label' | translate }}</span>
                      <div class="ckp-preset-grid">
                        <button type="button" class="ckp-preset-btn" *ngFor="let p of qtyPresets" [disabled]="facade.saving()" (click)="applyPresetQty(p)">{{ p }}</button>
                      </div>
                      <div class="ckp-preset-grid">
                        <button type="button" class="ckp-preset-btn delta" [disabled]="facade.saving()" (click)="bumpActiveLineQty(1)">+1</button>
                        <button type="button" class="ckp-preset-btn delta" [disabled]="facade.saving()" (click)="bumpActiveLineQty(5)">+5</button>
                        <button type="button" class="ckp-preset-btn delta" [disabled]="facade.saving()" (click)="bumpActiveLineQty(10)">+10</button>
                      </div>
                    </div>
                    <div class="ckp-line-pills" *ngIf="facade.lines().length > 1">
                      <span class="ckp-preset-label">{{ 'invoices.cart_keypad.switch_line' | translate }}</span>
                      <div class="ckp-pills-list">
                        <button
                          type="button"
                          *ngFor="let item of facade.lines(); let idx = index; trackBy: trackByIndex"
                          class="ckp-line-chip"
                          [class.active]="idx === activeLineIndex()"
                          (click)="selectLineForKeypad(item)"
                        >
                          <span class="chip-name">{{ item.designation || ('#' + (idx + 1)) }}</span>
                          <small class="tabular">×{{ item.quantity }}</small>
                        </button>
                      </div>
                    </div>
                  </div>
                  <app-numeric-pad
                    *ngIf="keypadTarget() === 'quantity'"
                    mode="QUANTITY"
                    [value]="line.quantity"
                    [unit]="line.unit"
                    [max]="activeLineStockMax()"
                    [maxFractionDigits]="3"
                    [disabled]="facade.saving()"
                    [contextLabel]="'invoices.cart_keypad.qty_label' | translate"
                    (valueChange)="onKeypadQuantityChange($event)"
                  />
                  <app-numeric-pad
                    *ngIf="keypadTarget() === 'price'"
                    mode="MONEY"
                    [value]="line.unitPrice ?? 0"
                    [unit]="facade.currencySvc.symbol()"
                    [locale]="facade.currencySvc.locale()"
                    [max]="null"
                    [maxFractionDigits]="facade.currencySvc.decimals() ?? 3"
                    [disabled]="facade.saving() || !!line.unitPriceUnavailable"
                    [contextLabel]="'invoices.sale_page.workspace.col_unit_price' | translate"
                    (valueChange)="onKeypadPriceChange($event)"
                  />
                </div>
              </section>
            <div class="shortcuts-strip" role="note">{{ 'invoices.sale_page.workspace.shortcuts_hint' | translate }}</div>
            <div class="draft-banner" *ngIf="facade.draftSaved() as draft">
              <span>{{ 'invoices.sale_page.draft_reference' | translate }} : {{ draft.numeroFacture || draft.id }}</span>
              <a smpButton variant="secondary" size="sm" routerLink="/app/invoices/drafts">{{ 'invoices.sale_page.view_drafts' | translate }}</a>
              <button smpButton variant="primary" size="sm" type="button" (click)="facade.dismissDraftSaved()">{{ 'invoices.sale_page.continue_after_draft' | translate }}</button>
            </div>
          </ng-template>
        </section>

        <div #paymentPanelRef class="payment-column" [attr.aria-label]="'invoices.sale_page.workspace.zone_summary' | translate">
        <button
          smpButton
          variant="primary"
          class="pending-create-btn"
          *ngIf="canCreatePendingInvoice()"
          type="button"
          [loading]="facade.saving()"
          (click)="facade.createPendingInvoice()"
        >{{ 'invoices.sale_page.create_pending' | translate }}</button>
        <app-payment-summary
          [compactCommercialSummary]="true"
          [grossSubtotal]="displayGrossSubtotal()"
          [totalAmount]="displayPaymentAmount()"
          [lineCount]="facade.paymentLineCount()"
          [paymentMode]="facade.paymentMode"
          [receivedAmount]="facade.receivedAmount"
          [exactReceivedAmount]="facade.exactReceivedAmount"
          [exactReceivedCurrency]="facade.exactReceivedCurrency"
          [loading]="facade.saving()"
          [disabled]="facade.paymentDisabled() || !canStartPayment()"
          [validationMessage]="paymentValidationMessage()"
          [actionLabel]="paymentActionLabel()"
          [amountSentToBackend]="facade.amountSentToBackend(facade.createdInvoice() ?? undefined)"
          [paidAmount]="displayPaidAmount()"
          [balanceBeforePayment]="facade.balanceBeforePayment()"
          [remaining]="facade.remaining()"
          [changeDueOrSurplus]="facade.isTicketRestaurant() ? facade.ticketSurplus() : facade.changeDue()"
          [showTicket]="facade.isTicketRestaurant()"
          [selectedTicketValue]="facade.selectedTicketValue"
          [ticketQuantity]="facade.ticketQuantity"
          [ticketIdentifiers]="facade.ticketIdentifiers"
          [ticketDenominations]="ticketDenominations"
          [ticketTotal]="facade.ticketTotal()"
          [requiresReference]="facade.requiresReference()"
          [paymentReference]="facade.paymentReference"
          [currencySvc]="facade.currencySvc"
          [transactionState]="facade.transactionState()"
          [receiptStatus]="facade.receiptStatus()"
          [remiseEnabled]="canApplyGlobalDiscount()"
          [remiseAmount]="displayDiscountAmount()"
          [totalAfterRemise]="displayPaymentAmount()"
          (pay)="onPayClicked()"
          (exactPayment)="facade.setExactPayment()"
          (paymentModeChange)="facade.selectPaymentMode($event)"
          (receivedAmountChange)="onReceivedAmountChange($event)"
          (paymentReferenceChange)="facade.paymentReference = $event"
          (ticketValueChange)="facade.selectTicketValue($event)"
          (ticketQuantityChange)="onTicketQuantityChange($event)"
          (ticketIdentifiersChange)="facade.ticketIdentifiers = $event"
          (downloadReceipt)="onDownloadReceipt()"
          (newSale)="onNewSale()"
          (continuePayment)="facade.continuePayment()"
          (viewInvoice)="onViewInvoice()"
          (remiseChange)="facade.setRemise($event)"
          (clearRemise)="facade.setRemise(0)"
        />
        </div>
      </section>

      <section class="mobile-payment-dock smp-card" *ngIf="showMobilePaymentDock()" [attr.aria-label]="'invoices.sale_page.pay_pill' | translate">
        <div class="mobile-payment-total">
          <span>{{ 'invoices.sale_page.amount_to_collect' | translate }}</span>
          <strong>{{ displayPaymentAmountLabel() }}</strong>
        </div>
        <button
          smpButton
          variant="primary"
          type="button"
          [loading]="facade.saving()"
          [disabled]="mobilePaymentActionDisabled()"
          (click)="activateMobilePaymentAction()"
        >
          {{ (canCreatePendingInvoice() ? 'invoices.sale_page.create_pending' : paymentActionLabel()) | translate }}
        </button>
      </section>

      <section [ngClass]="{'smart-action-dock': true, 'sale': true, 'dock-partial': facade.createdInvoice() && facade.isPartiallyPaid(facade.createdInvoice()!), 'dock-paid': facade.createdInvoice() && facade.isInvoicePaid(facade.createdInvoice()!)}" *ngIf="facade.createdInvoice() as invoice" [hidden]="mainPaymentActionVisible()">
        <div class="dock-copy">
          <span>{{ smartStatusLabel() }}</span>
          <strong>{{ facade.currencySvc.format(facade.totalTTC()) }}</strong>
          <small>{{ smartStatusHint() }}</small>
          <span class="dock-receipt-status" *ngIf="facade.receiptStatus() === 'printing'">{{ 'invoices.receipt.status.printing' | translate }}</span>
          <span class="dock-receipt-status dock-receipt-ok" *ngIf="facade.receiptStatus() === 'printed'">{{ 'invoices.receipt.status.printed' | translate }}</span>
          <span class="dock-receipt-status dock-receipt-ko" *ngIf="facade.receiptStatus() === 'failed'">{{ 'invoices.receipt.status.failed' | translate }}</span>
        </div>
        <div class="dock-actions">
          <button smpButton variant="secondary" type="button" (click)="facade.printReceipt(invoice.id)" *ngIf="facade.isInvoicePaid(invoice)" [disabled]="facade.receiptStatus() === 'printing'">{{ 'invoices.receipt.print' | translate }}</button>
          <button smpButton variant="secondary" type="button" (click)="facade.downloadReceipt(invoice.id)" [disabled]="!facade.canDownloadReceipt(invoice)">{{ 'invoices.sale_page.pdf_receipt' | translate }}</button>
          <button smpButton variant="primary" *ngIf="facade.isInvoicePaid(invoice)" type="button" (click)="onNewSale()">{{ 'invoices.sale_page.new_sale' | translate }}</button>
          <button smpButton variant="primary" *ngIf="!facade.isInvoicePaid(invoice)" type="button" (click)="facade.continuePayment()">{{ 'invoices.sale_page.collect_rest' | translate }}</button>
        </div>
      </section>

      <app-service-price-dialog
        [isOpen]="servicePriceDialog.isOpen"
        [serviceName]="servicePriceDialog.serviceName"
        (confirm)="onServicePriceConfirm($event)"
        (cancel)="onServicePriceCancel()"
      />

      <app-confirm-modal
        [isOpen]="confirmRemove.isOpen"
        [title]="confirmRemove.title"
        [message]="confirmRemove.message"
        tone="warning"
        (confirm)="onConfirmRemove()"
        (cancel)="onCancelRemove()"
      />
      <app-confirm-modal
        [isOpen]="newSaleConfirm.isOpen"
        [title]="newSaleConfirm.title"
        [message]="newSaleConfirm.message"
        [confirmLabel]="newSaleConfirm.confirmLabel"
        tone="warning"
        (confirm)="onConfirmNewSale()"
        (cancel)="onCancelNewSale()"
      />
      <app-confirm-modal
        [isOpen]="stockOverrideConfirm.isOpen"
        [title]="stockOverrideConfirm.title"
        [message]="stockOverrideConfirm.message"
        [confirmLabel]="'invoices.sale_page.stock_override_confirm' | translate"
        tone="warning"
        (confirm)="onConfirmStockOverride()"
        (cancel)="onCancelStockOverride()"
      />
      <app-confirm-modal
        [isOpen]="restoreCartConfirm.isOpen"
        [title]="restoreCartConfirm.title"
        [message]="restoreCartConfirm.message"
        [confirmLabel]="restoreCartConfirm.confirmLabel"
        [cancelLabel]="restoreCartConfirm.cancelLabel"
        tone="info"
        (confirm)="onConfirmRestoreCart()"
        (cancel)="onCancelRestoreCart()"
      />
    </article>
  `,
  styles: [
    `
      .invoice-workspace.sale { display: grid; gap: 10px; min-width: 0; }
      .doc-titlebar {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        justify-content: space-between;
        gap: 10px 14px;
        padding: 4px 0 2px;
        min-width: 0;
      }
      .doc-title-block { display: grid; gap: 2px; min-width: 0; }
      .doc-eyebrow-row { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; }
      .doc-eyebrow {
        font-size: .68rem;
        font-weight: 700;
        text-transform: uppercase;
        letter-spacing: .05em;
        color: var(--smp-muted);
      }
      .doc-title {
        margin: 0;
        font-size: 1.24rem;
        font-weight: 800;
        line-height: 1.2;
        letter-spacing: -.02em;
        color: var(--smp-text);
      }
      .doc-title-actions { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; }

      .active-workspace {
        display: grid;
        grid-template-columns: minmax(0, 1fr) minmax(300px, 330px);
        gap: 12px;
        align-items: start;
        min-width: 0;
        width: 100%;
        max-width: none;
      }
      :host-context(.shell.collapsed) .active-workspace {
        grid-template-columns: minmax(0, 1fr) minmax(310px, 336px);
        gap: 14px;
      }

      .doc-lines-sheet {
        display: grid;
        min-width: 0;
        align-content: start;
        border: 1px solid var(--smp-border);
        border-radius: 10px;
        background: var(--smp-surface);
        overflow: hidden;
      }
      .sheet-toolbar {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        justify-content: space-between;
        gap: 8px 12px;
        padding: 10px 14px;
        border-bottom: 1px solid var(--smp-border-soft);
        background: var(--smp-surface);
      }
      .sheet-title-group { display: flex; align-items: center; gap: 8px; min-width: 0; }
      .sheet-title-group h3 { margin: 0; font-size: .9rem; font-weight: 800; color: var(--smp-text); letter-spacing: -.01em; }
      .sheet-count {
        font-size: .72rem;
        font-weight: 700;
        color: var(--smp-muted);
        padding: 2px 7px;
        border-radius: 5px;
        background: var(--smp-surface-soft);
        border: 1px solid var(--smp-border-soft);
      }
      .composer-actions { display: flex; gap: 6px; flex-wrap: wrap; align-items: center; }

      .sheet-entry-bar {
        display: grid;
        gap: 8px;
        padding: 10px 14px;
        background: color-mix(in srgb, var(--smp-surface-soft) 65%, var(--smp-surface));
      }
      .cart-recovery-warning {
        padding: 8px 12px;
        border: 1px solid var(--smp-warning);
        border-radius: 8px;
        background: var(--smp-warning-soft);
        color: var(--smp-warning-deep, #92400e);
        font-size: .8rem;
        font-weight: 700;
        line-height: 1.4;
      }
      .quick-search-bar { display: grid; gap: 6px; min-width: 0; }
      .quick-search-input-wrap {
        display: flex;
        align-items: center;
        gap: 8px;
        height: 38px;
        padding: 0 5px 0 11px;
        border: 1px solid var(--smp-border-strong);
        border-radius: 8px;
        background: var(--smp-surface);
      }
      .quick-search-input-wrap:focus-within {
        border-color: var(--smp-primary);
        box-shadow: 0 0 0 3px var(--smp-primary-soft);
      }
      .qs-icon { color: var(--smp-muted); flex-shrink: 0; }
      .qs-input { flex: 1; min-width: 0; border: 0; background: transparent; color: var(--smp-text); font: inherit; font-size: .86rem; font-weight: 500; outline: 0; }
      .quick-search-results {
        border: 1px solid var(--smp-border-strong);
        border-radius: 8px;
        background: var(--smp-surface);
        max-height: 240px;
        overflow-y: auto;
        display: grid;
        box-shadow: 0 8px 24px rgba(15, 23, 42, .08);
      }
      .qs-loading, .qs-empty { padding: 10px 12px; font-size: .8rem; color: var(--smp-muted); }
      .qs-row {
        display: grid;
        grid-template-columns: minmax(0, 1fr) auto auto auto;
        gap: 10px;
        align-items: center;
        padding: 7px 12px;
        border-bottom: 1px solid var(--smp-border-soft);
      }
      .qs-row:last-child { border-bottom: 0; }
      .qs-row:hover { background: var(--smp-surface-soft); }
      .qs-prod-meta { display: grid; gap: 1px; min-width: 0; }
      .qs-prod-meta strong { font-size: .83rem; color: var(--smp-text); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
      .qs-prod-meta small { font-size: .72rem; color: var(--smp-muted); }
      .qs-price { font-size: .84rem; font-weight: 700; color: var(--smp-text); white-space: nowrap; }

      .service-buttons { display: flex; flex-wrap: wrap; gap: 6px; }
      .service-btn { min-width: 0; justify-content: flex-start; }
      .service-icon { width: 16px; height: 16px; object-fit: contain; }
      .service-loading { font-size: .78rem; color: var(--smp-muted); }

      .shortcuts-strip {
        font-size: .72rem;
        color: var(--smp-muted);
        font-weight: 600;
        padding: 7px 14px;
        border-top: 1px solid var(--smp-border-soft);
        background: var(--smp-surface);
        letter-spacing: .01em;
      }
      .draft-banner {
        display: flex;
        align-items: center;
        gap: 10px;
        flex-wrap: wrap;
        padding: 9px 14px;
        border-top: 1px solid var(--smp-primary);
        background: var(--smp-primary-soft);
      }
      .draft-banner span { font-weight: 700; font-size: .86rem; flex: 1; }

      .preview-memory-banner {
        display: flex;
        align-items: center;
        gap: 8px;
        padding: 7px 12px;
        border: 1px solid color-mix(in srgb, var(--smp-info, #2563eb) 28%, var(--smp-border));
        border-radius: 8px;
        background: color-mix(in srgb, var(--smp-info, #2563eb) 8%, var(--smp-surface));
        color: var(--smp-text-secondary);
        font-size: .76rem;
        font-weight: 600;
      }
      .preview-memory-banner svg { flex-shrink: 0; color: var(--smp-info, #2563eb); }

      .payment-column { position: sticky; inset-block-start: 10px; display: grid; gap: 10px; align-content: start; min-width: 0; }
      .payment-column > .pending-create-btn { width: 100%; min-height: 40px; justify-content: center; }
      .smart-action-dock[hidden] { display: none; }

      .persisted-prod-row { display: flex; align-items: center; gap: 9px; min-width: 0; }
      .persisted-prod-row > div { display: grid; gap: 2px; min-width: 0; }
      .cart-keypad-panel { display: grid; gap: 12px; padding: 12px 14px; border-top: 1px solid var(--smp-border-strong); background: var(--smp-surface-soft); }
      .ckp-head { display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 10px; }
      .ckp-head-actions { display: flex; align-items: center; gap: 8px; }
      .ckp-target-switch {
        display: inline-flex;
        padding: 2px;
        border: 1px solid var(--smp-border-strong);
        border-radius: 7px;
        background: var(--smp-surface);
        gap: 2px;
      }
      .ckp-target-btn {
        height: 26px;
        padding: 0 9px;
        border: 0;
        border-radius: 5px;
        background: transparent;
        color: var(--smp-muted);
        font: inherit;
        font-size: .74rem;
        font-weight: 700;
        cursor: pointer;
      }
      .ckp-target-btn.active {
        background: var(--smp-primary);
        color: #fff;
      }
      .ckp-target-btn:disabled { opacity: .45; cursor: not-allowed; }
      .ckp-line-selector { display: flex; align-items: center; gap: 9px; min-width: 0; }
      .ckp-line-copy { display: grid; gap: 1px; min-width: 0; }
      .ckp-eyebrow { font-size: .68rem; font-weight: 700; text-transform: uppercase; letter-spacing: .04em; color: var(--smp-muted); }
      .ckp-line-copy strong { font-size: .9rem; color: var(--smp-text); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
      .ckp-close { width: 28px; height: 28px; border: 1px solid var(--smp-border); border-radius: 7px; background: var(--smp-surface); color: var(--smp-muted); font-size: 1.1rem; cursor: pointer; line-height: 1; }
      .ckp-close:hover { color: var(--smp-text); border-color: var(--smp-border-strong); }
      .ckp-body { display: grid; grid-template-columns: minmax(0, 1fr) minmax(240px, 280px); gap: 14px; align-items: start; }
      .ckp-side { display: grid; gap: 12px; min-width: 0; }
      .ckp-presets { display: grid; gap: 6px; }
      .ckp-preset-label { font-size: .72rem; font-weight: 700; color: var(--smp-muted); text-transform: uppercase; letter-spacing: .03em; }
      .ckp-preset-grid { display: flex; flex-wrap: wrap; gap: 6px; }
      .ckp-preset-btn { min-width: 44px; height: 34px; padding-inline: 10px; border: 1px solid var(--smp-border-strong); border-radius: 6px; background: var(--smp-surface); color: var(--smp-text); font: inherit; font-size: .84rem; font-weight: 700; font-variant-numeric: tabular-nums; cursor: pointer; }
      .ckp-preset-btn.delta { background: var(--smp-primary-soft); border-color: color-mix(in srgb, var(--smp-primary) 35%, var(--smp-border)); color: var(--smp-primary); }
      .ckp-preset-btn:hover:not(:disabled) { border-color: var(--smp-primary); }
      .ckp-preset-btn:disabled { opacity: .5; cursor: not-allowed; }
      .ckp-line-pills { display: grid; gap: 6px; }
      .ckp-pills-list { display: flex; flex-wrap: wrap; gap: 6px; max-height: 120px; overflow-y: auto; }
      .ckp-line-chip { display: inline-flex; align-items: center; gap: 6px; max-width: 220px; padding: 5px 9px; border: 1px solid var(--smp-border); border-radius: 6px; background: var(--smp-surface); color: var(--smp-text-secondary); font: inherit; font-size: .75rem; cursor: pointer; }
      .ckp-line-chip.active { border-color: var(--smp-primary); background: var(--smp-primary-soft); color: var(--smp-primary); font-weight: 700; }
      .chip-name { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
      .tabular { font-variant-numeric: tabular-nums; }

      .existing-invoice-lines { overflow-x: auto; border-top: 1px solid var(--smp-border); }
      .existing-invoice-table { width: 100%; min-width: 560px; border-collapse: collapse; font-size: .84rem; }
      .existing-invoice-table th, .existing-invoice-table td { padding: 9px 12px; text-align: start; border-bottom: 1px solid var(--smp-border-soft); }
      .existing-invoice-table th { background: var(--smp-surface-soft); color: var(--smp-muted); font-size: .7rem; font-weight: 700; text-transform: uppercase; letter-spacing: .04em; border-bottom-color: var(--smp-border-strong); }
      .existing-invoice-table td small { color: var(--smp-muted); font-size: .72rem; }
      .existing-invoice-table tbody tr:last-child td { border-bottom: 0; }
      .existing-lines-empty { padding: 18px; color: var(--smp-muted); margin: 0; }

      .smart-action-dock.dock-partial { --dock-accent: var(--smp-warning); }
      .smart-action-dock.dock-paid { --dock-accent: var(--smp-success); }
      .mobile-payment-dock { display: none; }

      :host-context(html[dir="rtl"]) .quick-search-input-wrap { padding: 0 11px 0 5px; }

      @media (max-width: 1180px) {
        .active-workspace, :host-context(.shell.collapsed) .active-workspace { grid-template-columns: 1fr; }
        .payment-column { position: static; }
      }
      @media (max-width: 820px) {
        .qs-row { grid-template-columns: 1fr auto; }
        .ckp-body { grid-template-columns: 1fr; }
      }
      @media (max-width: 560px) {
        .existing-invoice-lines { overflow: visible; border: 0; }
        .existing-invoice-table { min-width: 0; display: block; }
        .existing-invoice-table thead { display: none; }
        .existing-invoice-table tbody { display: grid; gap: 8px; padding: 10px; }
        .existing-invoice-table tr { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 4px; padding: 8px; border: 1px solid var(--smp-border); border-radius: 8px; background: var(--smp-surface); }
        .existing-invoice-table td { display: grid; gap: 3px; min-width: 0; padding: 6px 4px; border: 0; overflow-wrap: anywhere; }
        .existing-invoice-table td::before { content: attr(data-label); color: var(--smp-muted); font-size: .68rem; font-weight: 700; }
        .existing-invoice-table td.persisted-product { grid-column: 1 / -1; }
        .existing-invoice-table td.persisted-product::before { content: none; }
        .existing-invoice-table td:last-child { font-weight: 700; }
      }
      @media (max-width: 640px) {
        .invoice-workspace.sale.mobile-payment-dock-visible { padding-bottom: calc(112px + env(safe-area-inset-bottom)); }
        .mobile-payment-dock { position: fixed; inset-inline: 10px; bottom: calc(10px + env(safe-area-inset-bottom)); z-index: 19; display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1.15fr); gap: 10px; align-items: center; padding: 10px 12px; border: 1px solid var(--smp-border); box-shadow: var(--smp-shadow-xl); background: color-mix(in srgb, var(--smp-surface) 94%, var(--smp-primary) 6%); backdrop-filter: blur(12px); }
        .mobile-payment-total { display: grid; gap: 2px; min-width: 0; }
        .mobile-payment-total span { color: var(--smp-muted); font-size: .72rem; font-weight: 800; }
        .mobile-payment-total strong { overflow-wrap: anywhere; font-size: 1.05rem; line-height: 1.2; }
        .mobile-payment-dock button { min-width: 0; min-height: 44px; justify-content: center; white-space: normal; line-height: 1.2; }
      }
      .smp-inline-error { display: flex; align-items: center; gap: 10px; padding: 10px 14px; color: var(--smp-danger); background: var(--smp-danger-soft); border: 1px solid color-mix(in srgb, var(--smp-danger) 30%, transparent); border-radius: 10px; font-weight: 700; font-size: .82rem; }
      .session-guard { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; padding: 9px 14px; border: 1px solid var(--smp-warning); border-radius: 10px; background: var(--smp-warning-soft); font-weight: 600; font-size: .82rem; }
      .session-guard svg { flex-shrink: 0; color: var(--smp-warning); }
      .session-guard span { flex: 1; min-width: 180px; }
      .session-guard a { white-space: nowrap; }
      .dock-receipt-status { font-size: var(--smp-text-sm); font-weight: 850; padding: 3px 10px; border-radius: 6px; background: var(--smp-surface-soft); color: var(--smp-muted); display: inline-block; }
      .dock-receipt-ok { color: var(--smp-success); background: var(--smp-success-soft); }
      .dock-receipt-ko { color: var(--smp-danger); background: var(--smp-danger-soft); }
    `,
  ],
})
export class SalesInvoicePage implements OnInit, AfterViewInit, OnDestroy {
  readonly facade = inject(InvoiceFacade);
  readonly cartLineSubtotals = computed(() => this.facade.lines().map((line) => this.facade.lineTotal(line)));
  readonly activeClientLineId = signal<string | null>(null);
  readonly keypadOpen = signal(false);
  readonly keypadTarget = signal<'quantity' | 'price'>('quantity');
  readonly isInMemoryPreview = signal(false);
  readonly customerInsightsOpen = signal(false);
  readonly quickSearchResults = signal<ProductSummary[]>([]);
  readonly quickSearchLoading = signal(false);
  readonly quickSearchOpen = signal(false);
  quickSearchTerm = '';
  private readonly quickSearch$ = new Subject<string>();
  readonly qtyPresets = [1, 2, 5, 10];
  readonly activeLineIndex = computed(() => {
    const lines = this.facade.lines();
    if (!lines.length) return -1;
    const id = this.activeClientLineId();
    if (id) {
      const idx = lines.findIndex((l) => l.clientLineId === id);
      if (idx >= 0) return idx;
    }
    return 0;
  });
  readonly activeLine = computed<InvoiceLineDraft | null>(() => {
    const idx = this.activeLineIndex();
    return idx >= 0 ? this.facade.lines()[idx] ?? null : null;
  });
  readonly activeLineStockMax = computed<number | null>(() => {
    if (this.facade.canOverrideStock()) return null;
    const line = this.activeLine();
    if (!line || !line.productId || line.isService) return null;
    const max = line.stockTotalForUnit ?? line.baseStockAtLocation ?? null;
    return typeof max === 'number' && Number.isFinite(max) && max >= 0 ? max : null;
  });

  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private readonly translate = inject(TranslateService);
  private readonly languageChange = toSignal(this.translate.onLangChange, { initialValue: null });
  private readonly shortcuts = inject(InvoiceKeyboardShortcutsService);
  private readonly cartStorage = inject(CartDraftStorageService);
  private readonly userContext = inject(UserContextService);
  private readonly auth = inject(AuthSessionService);
  private readonly customerRepo = inject(CustomerRepository);
  private readonly productRepo = inject(ProductRepository);
  private readonly toast = inject(ToastService);
  private readonly http = inject(HttpClient);
  private readonly apiUrl = inject(ApiUrlService);
  private pendingSnapshot: CartRecoverySnapshot | null = null;
  private newSaleNavigationPending = false;
  @ViewChild('quickSearchInput') private readonly quickSearchInput?: ElementRef<HTMLInputElement>;

  readonly mainPaymentActionVisible = signal(true);

  readonly noOpenSession = computed(() => {
    const cashStatus = this.userContext.context().cash.status;
    const context = this.userContext.context().cash;
    const policy = getInvoiceActionPolicy({
      role: this.auth.role(),
      status: 'EN_ATTENTE',
      sessionOpen: cashStatus === 'OUVERTE',
      currentSessionId: context.sessionId,
    });
    return this.auth.role() === 'AGENT' && policy.validationBlockedReason === 'SESSION_REQUIRED';
  });

  canCreatePendingInvoice(): boolean {
    return this.auth.role() === 'AGENT' && this.noOpenSession() && this.facade.canCreatePendingInvoice();
  }

  canStartPayment(): boolean {
    const invoice = this.facade.createdInvoice();
    const cash = this.userContext.context().cash;
    if (!invoice) {
      return this.auth.role() !== 'AGENT' || getInvoiceActionPolicy({
        role: this.auth.role(), status: 'VALIDEE', sessionOpen: cash.status === 'OUVERTE',
        currentSessionId: cash.sessionId, invoiceSessionId: cash.sessionId,
      }).canPay;
    }
    return getInvoiceActionPolicy({
      role: this.auth.role(), status: invoice.statut, sessionOpen: cash.status === 'OUVERTE',
      invoiceSessionId: invoice.sessionId, currentSessionId: cash.sessionId,
      remainingAmount: invoice.resteAPayer ?? invoice.netAEncaisser ?? invoice.montantTTC,
      amountPaid: invoice.montantPaye,
    }).canPay;
  }

  canApplyGlobalDiscount(): boolean {
    const invoice = this.facade.createdInvoice();
    if (!invoice) return true;
    const cash = this.userContext.context().cash;
    return getInvoiceActionPolicy({
      role: this.auth.role(), status: invoice.statut,
      sessionOpen: cash.status === 'OUVERTE', invoiceSessionId: invoice.sessionId,
      currentSessionId: cash.sessionId, remainingAmount: invoice.resteAPayer ?? invoice.netAEncaisser ?? invoice.montantTTC,
      amountPaid: invoice.montantPaye,
    }).canApplyDiscount;
  }

  paymentValidationMessage(): string {
    if (!this.canStartPayment()) {
      const invoice = this.facade.createdInvoice();
      if (!invoice) return this.translate.instant('invoices.detail_page.session_required');
      const policy = getInvoiceActionPolicy({
        role: this.auth.role(), status: invoice.statut,
        sessionOpen: this.userContext.context().cash.status === 'OUVERTE',
        invoiceSessionId: invoice.sessionId, currentSessionId: this.userContext.context().cash.sessionId,
        remainingAmount: invoice.resteAPayer ?? invoice.netAEncaisser ?? invoice.montantTTC,
        amountPaid: invoice.montantPaye,
      });
      if (policy.paymentBlockedReason === 'INVOICE_PENDING') return this.translate.instant('invoices.detail_page.validate_first');
      if (policy.paymentBlockedReason === 'SESSION_MISMATCH') return this.translate.instant('invoices.detail_page.session_mismatch');
      if (policy.paymentBlockedReason === 'SESSION_UNAVAILABLE') return this.translate.instant('invoices.detail_page.session_closed');
      return this.translate.instant('invoices.detail_page.session_required');
    }
    return this.facade.validationMessage();
  }

  displayPaymentAmount(): ReturnType<InvoiceFacade['paymentTotal']> | '' {
    if (!this.facade.createdInvoice() && this.facade.totalTTC() == null) return '';
    return this.facade.paymentTotal(this.facade.createdInvoice() ?? undefined);
  }

  displayPaidAmount(): number | null {
    const invoice = this.facade.createdInvoice();
    return invoice ? invoice.montantPaye ?? null : 0;
  }

  displayDiscountAmount(): number | null {
    const invoice = this.facade.createdInvoice();
    return invoice ? invoice.remiseGlobale ?? null : this.facade.remise();
  }

  displayPaymentAmountLabel(): string {
    const amount = this.displayPaymentAmount();
    return amount === ''
      ? this.translate.instant('financial_breakdown.amount_unavailable')
      : this.facade.currencySvc.format(amount);
  }

  displayGrossSubtotal(): ReturnType<InvoiceFacade['totalTTC']> | null {
    const invoice = this.facade.createdInvoice();
    return invoice ? (invoice.montantTTC ?? invoice.netAEncaisser ?? null) : (this.facade.totalTTC() ?? null);
  }

  displayGrossSubtotalLabel(): string {
    const raw = this.displayGrossSubtotal();
    if (raw == null) return this.translate.instant('financial_breakdown.amount_unavailable');
    return this.facade.currencySvc.format(raw);
  }

  readonly documentBarHint = computed(() => {
    this.languageChange();
    const parts: string[] = [
      this.translate.instant('invoices.sale_page.workspace.lines_badge', { count: this.facade.lines().length }),
    ];
    const stock = this.stockKpi();
    if (stock && stock.lowCount > 0) {
      parts.push(this.translate.instant('invoices.sale_page.workspace.stock_alert_count', { count: stock.lowCount }));
    }
    const cash = this.userContext.context().cash;
    parts.push(
      this.translate.instant(
        cash.status === 'OUVERTE'
          ? 'invoices.sale_page.workspace.origin_session'
          : 'invoices.sale_page.workspace.origin_out_of_session',
      ),
    );
    return parts.join(' · ');
  });

  paymentActionLabel(): string {
    return this.auth.role() === 'ADMIN'
      ? 'invoices.sale_page.validate_and_pay_admin'
      : 'invoices.sale_page.validate_and_pay_agent';
  }

  readonly stockKpi = computed(() => {
    const lines = this.facade.lines();
    const productLines = lines.filter((l) => !l.isService && l.stockByUnit);
    if (productLines.length === 0) return null;
    const totalStock = productLines.reduce((sum, l) => sum + (l.stockTotalForUnit ?? 0), 0);
    const lowStock = productLines.filter((l) => (l.baseStockAtLocation ?? 0) <= 0 && !!l.productId);
    return { totalStock, lowCount: lowStock.length, hasIssue: lowStock.length > 0 };
  });

  readonly pageTitle = computed(() => {
    this.languageChange();
    const invoice = this.facade.createdInvoice();
    if (invoice?.numeroFacture) return invoice.numeroFacture;
    return this.translate.instant('invoices.sale_page.header_title');
  });

  readonly pageDescription = computed(() => {
    this.languageChange();
    const invoice = this.facade.createdInvoice();
    if (invoice) {
      return `${this.facade.invoiceStatusLabel(invoice)} • ${this.translate.instant('invoices.sale_page.detail_invoice')}`;
    }
    return `${this.translate.instant('invoices.sale_page.status_draft')} • ${this.translate.instant('invoices.sale_page.detail_draft')}`;
  });

  readonly paymentModeLabel = computed(() => {
    this.languageChange();
    const mode = this.paymentModes.find((m) => m.value === this.facade.paymentMode);
    return mode ? this.translate.instant(mode.key) : this.facade.paymentMode;
  });

  readonly statusLabel = computed(() => {
    this.languageChange();
    const invoice = this.facade.createdInvoice();
    return invoice ? this.facade.invoiceStatusLabel(invoice) : this.translate.instant('invoices.sale_page.status_draft');
  });

  readonly trackByIndex = (i: number) => i;
  readonly trackByServiceType = (_i: number, svc: { type: string }) => svc.type;
  readonly trackByProductId = (_i: number, prod: ProductSummary) => prod.id;

  readonly ticketDenominations = [6, 7, 8, 10, 20];
  readonly paymentModes: { value: InvoicePaymentMode; key: string; short: string }[] = [
    { value: 'ESPECES', key: 'invoices.sale_page.mode_cash', short: 'CASH' },
    { value: 'TICKET_RESTAURANT', key: 'invoices.sale_page.mode_ticket', short: 'TR' },
    { value: 'CARTE_BANCAIRE', key: 'invoices.sale_page.mode_carte_bancaire', short: 'CB' },
    { value: 'CHEQUE', key: 'invoices.sale_page.mode_check', short: 'CHQ' },
  ];

  @ViewChild(InvoiceLineGridComponent) private readonly lineGrid?: InvoiceLineGridComponent;

  readonly servicePriceDialog: { isOpen: boolean; serviceName: string; pendingType: string | null; pendingLabelKey: string | null } = {
    isOpen: false,
    serviceName: '',
    pendingType: null,
    pendingLabelKey: null,
  };

  readonly confirmRemove: { isOpen: boolean; title: string; message: string; pendingIndex: number | null } = {
    isOpen: false,
    title: '',
    message: '',
    pendingIndex: null,
  };

  readonly newSaleConfirm: { isOpen: boolean; title: string; message: string; confirmLabel: string; action: 'direct' | 'download_then_new' | 'discard_unsaved' | null } = {
    isOpen: false,
    title: '',
    message: '',
    confirmLabel: '',
    action: null,
  };

  readonly stockOverrideConfirm: { isOpen: boolean; title: string; message: string } = {
    isOpen: false,
    title: '',
    message: '',
  };

  readonly restoreCartConfirm: { isOpen: boolean; title: string; message: string; confirmLabel: string; cancelLabel: string } = {
    isOpen: false,
    title: '',
    message: '',
    confirmLabel: '',
    cancelLabel: '',
  };

  @ViewChild('paymentPanelRef') private readonly paymentPanelRef?: ElementRef<HTMLElement>;
  private paymentActionObserver?: IntersectionObserver;

  ngOnInit(): void {
    this.facade.init();

    this.http.get<{ dbStatus?: string }>(this.apiUrl.url('/system/health')).pipe(
      catchError(() => of(null)),
      takeUntilDestroyed(this.destroyRef),
    ).subscribe((health) => {
      if (health?.dbStatus === 'IN_MEMORY_STUB') {
        this.isInMemoryPreview.set(true);
      }
    });

    this.quickSearch$.pipe(
      debounceTime(200),
      distinctUntilChanged(),
      switchMap((term) => {
        const clean = term.trim();
        if (!clean) {
          this.quickSearchLoading.set(false);
          this.quickSearchOpen.set(false);
          return of([] as ProductSummary[]);
        }
        this.quickSearchLoading.set(true);
        this.quickSearchOpen.set(true);
        return this.productRepo.search(clean, 0, 8).pipe(
          switchMap((page) => of(page.content ?? [])),
          catchError(() => of([] as ProductSummary[])),
        );
      }),
      takeUntilDestroyed(this.destroyRef),
    ).subscribe((items) => {
      this.quickSearchResults.set(items);
      this.quickSearchLoading.set(false);
    });

    const invoiceId = this.route.snapshot.queryParamMap.get('invoiceId');
    if (invoiceId) {
      this.facade.loadDraft(invoiceId);
      return;
    }

    const customerIdParam = this.route.snapshot.queryParamMap.get('customerId');
    if (customerIdParam) {
      const customerId = Number(customerIdParam);
      if (Number.isFinite(customerId) && customerId > 0) {
        this.customerRepo.getById(customerId).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
          next: (customer) => { if (customer) this.facade.selectCustomer(customer); },
          error: () => { /* ignore missing customer deep-link */ },
        });
      }
    }

    const snapshot = this.cartStorage.load();
    if (snapshot && snapshot.lines.length > 0 && this.facade.lines().length === 0 && !this.facade.createdInvoice()) {
      const date = new Date(snapshot.timestamp);
      this.restoreCartConfirm.title = this.translate.instant('invoices.sale_page.restore_cart_title');
      this.restoreCartConfirm.message = this.translate.instant('invoices.sale_page.restore_cart_message', {
        date: date.toLocaleDateString(),
        time: date.toLocaleTimeString(),
        count: snapshot.lines.length,
      });
      this.restoreCartConfirm.confirmLabel = this.translate.instant('invoices.sale_page.restore_cart_confirm');
      this.restoreCartConfirm.cancelLabel = this.translate.instant('invoices.sale_page.restore_cart_cancel');
      this.pendingSnapshot = snapshot;
      this.restoreCartConfirm.isOpen = true;
    }
  }

  onQuickSearchChange(term: string): void {
    this.quickSearch$.next(term || '');
  }

  onQuickSearchEnter(): void {
    const clean = this.quickSearchTerm.trim();
    if (!clean) {
      this.quickSearchLoading.set(true);
      this.quickSearchOpen.set(true);
      this.productRepo.search('', 0, 8).pipe(
        catchError(() => of({ content: [] as ProductSummary[] })),
        takeUntilDestroyed(this.destroyRef),
      ).subscribe((page) => {
        this.quickSearchResults.set(page.content ?? []);
        this.quickSearchLoading.set(false);
      });
      return;
    }
    const existing = this.quickSearchResults();
    if (existing.length === 1) {
      this.onQuickAddProduct(existing[0]);
      return;
    }
    this.quickSearch$.next(clean);
  }

  onQuickAddProduct(product: ProductSummary): void {
    if (this.facade.saving()) return;
    const added = this.facade.addProductLine(product, product.unit, 1);
    if (added) {
      this.toast.success(this.translate.instant('invoices.sale_page.workspace.quick_search_added'));
      this.clearQuickSearch();
    }
  }

  clearQuickSearch(): void {
    this.quickSearchTerm = '';
    this.quickSearchResults.set([]);
    this.quickSearchOpen.set(false);
    this.quickSearchLoading.set(false);
  }

  ngAfterViewInit(): void {
    this.shortcuts.register({
      focusSearch: () => this.quickSearchInput?.nativeElement?.focus(),
      focusBarcode: () => this.quickSearchInput?.nativeElement?.focus(),
      focusLineQuantity: () => { if (this.facade.lines().length > 0) this.focusLineQuantity(0); },
      focusLinePrice: () => { if (this.facade.lines().length > 0) this.focusLinePrice(0); },
      validatePayment: () => { if (!this.facade.paymentDisabled()) this.onPayClicked(); },
      clearSearch: () => this.clearQuickSearch(),
      blurActiveInput: () => (document.activeElement as HTMLElement)?.blur(),
      newSale: () => this.onNewSale(),
    });

    if (typeof IntersectionObserver === 'undefined') {
      this.mainPaymentActionVisible.set(false);
      return;
    }

    window.setTimeout(() => {
      const panel = this.paymentPanelRef?.nativeElement;
      if (!panel) {
        this.mainPaymentActionVisible.set(false);
        return;
      }
      const primaryAction = panel.querySelector<HTMLElement>('button[variant="primary"], .smp-action-primary') ?? panel;
      this.paymentActionObserver = new IntersectionObserver(
        ([entry]) => this.mainPaymentActionVisible.set(entry.isIntersecting && entry.intersectionRatio > 0.35),
        { threshold: [0, 0.35, 1] },
      );
      this.paymentActionObserver.observe(primaryAction);
    }, 0);
  }

  ngOnDestroy(): void {
    this.paymentActionObserver?.disconnect();
  }

  smartStatusLabel(): string {
    if (this.facade.createdInvoice()) return this.translate.instant('invoices.sale_page.status_finalized');
    if (this.facade.paymentDisabled()) return this.translate.instant('invoices.sale_page.status_action');
    return this.translate.instant('invoices.sale_page.status_ready');
  }

  smartStatusHint(): string {
    if (this.facade.createdInvoice()) return this.translate.instant('invoices.sale_page.hint_finalized');
    if (this.facade.paymentDisabled()) return this.facade.validationMessage();
    const modeKey = this.paymentModes.find((m) => m.value === this.facade.paymentMode)?.key;
    const modeLabel = modeKey ? this.translate.instant(modeKey) : this.facade.paymentMode.toLowerCase();
    return `${this.facade.lines().length} ${this.translate.instant('invoices.sale_page.line_footer')}, ${modeLabel}, ${this.translate.instant('invoices.sale_page.hint_ready')}`;
  }

  focusLineQuantity(index: number): void {
    window.setTimeout(() => this.lineGrid?.focusLineQuantity(index), 0);
  }

  focusLinePrice(index: number): void {
    window.setTimeout(() => this.lineGrid?.focusLinePrice(index), 0);
  }

  onAddService(svc: { type: string; labelKey: string; defaultUnitPrice: number }): void {
    if (svc.defaultUnitPrice > 0) {
      this.facade.addServiceLine(svc.type);
      this.focusLineQuantity(this.facade.lines().length - 1);
      return;
    }
    this.servicePriceDialog.pendingType = svc.type;
    this.servicePriceDialog.pendingLabelKey = svc.labelKey;
    this.servicePriceDialog.serviceName = this.translate.instant(svc.labelKey);
    this.servicePriceDialog.isOpen = true;
  }

  onServicePriceConfirm(price: number): void {
    this.servicePriceDialog.isOpen = false;
    const type = this.servicePriceDialog.pendingType;
    this.servicePriceDialog.pendingType = null;
    this.servicePriceDialog.pendingLabelKey = null;
    if (type && price > 0) {
      this.facade.addServiceLine(type, price);
      this.focusLineQuantity(this.facade.lines().length - 1);
    }
  }

  onServicePriceCancel(): void {
    this.servicePriceDialog.isOpen = false;
    this.servicePriceDialog.pendingType = null;
    this.servicePriceDialog.pendingLabelKey = null;
  }

  onRemoveLine(index: number): void {
    const line = this.facade.lines()[index];
    if (!line.productId && !line.designation?.trim()) {
      this.facade.removeLine(index);
      return;
    }
    this.confirmRemove.pendingIndex = index;
    this.confirmRemove.title = this.translate.instant('invoices.sale_page.confirm_remove_title');
    this.confirmRemove.message = this.translate.instant('invoices.sale_page.confirm_remove_message', { designation: line.designation || '—' });
    this.confirmRemove.isOpen = true;
  }

  onConfirmRemove(): void {
    const index = this.confirmRemove.pendingIndex;
    this.confirmRemove.isOpen = false;
    this.confirmRemove.pendingIndex = null;
    if (index !== null) {
      if (this.facade.lines()[index]?.clientLineId === this.activeClientLineId()) {
        this.activeClientLineId.set(null);
      }
      this.facade.removeLine(index);
    }
  }

  onCancelRemove(): void {
    this.confirmRemove.isOpen = false;
    this.confirmRemove.pendingIndex = null;
  }

  openProductCatalog(): void {
    void this.router.navigateByUrl('/app/invoices/sale');
  }

  onNewSale(): void {
    if (this.facade.saving() || this.facade.draftSaving() || this.facade.draftLoading()) return;
    if (this.newSaleNavigationPending || this.newSaleConfirm.isOpen) return;

    const invoice = this.facade.createdInvoice();
    if (!invoice) {
      if (this.facade.lines().length === 0) {
        this.startNewSale();
        return;
      }
      this.newSaleConfirm.title = this.translate.instant('invoices.sale_page.confirm_abandon_cart_title');
      this.newSaleConfirm.message = this.translate.instant('invoices.sale_page.confirm_abandon_cart_message');
      this.newSaleConfirm.confirmLabel = this.translate.instant('invoices.sale_page.confirm_abandon_cart_confirm');
      this.newSaleConfirm.action = 'discard_unsaved';
      this.newSaleConfirm.isOpen = true;
      return;
    }
    if (this.facade.transactionState() === 'paid' && !this.facade.receiptDownloaded()) {
      this.newSaleConfirm.title = this.translate.instant('invoices.sale_page.confirm_new_sale_paid_title');
      this.newSaleConfirm.message = this.translate.instant('invoices.sale_page.confirm_new_sale_paid_message');
      this.newSaleConfirm.confirmLabel = this.translate.instant('invoices.sale_page.download_receipt_confirm');
      this.newSaleConfirm.action = 'download_then_new';
      this.newSaleConfirm.isOpen = true;
      return;
    }
    this.newSaleConfirm.title = this.translate.instant('invoices.sale_page.confirm_new_sale_title');
    this.newSaleConfirm.message = this.translate.instant('invoices.sale_page.confirm_new_sale_message');
    this.newSaleConfirm.confirmLabel = this.translate.instant('invoices.sale_page.new_sale');
    this.newSaleConfirm.action = 'direct';
    this.newSaleConfirm.isOpen = true;
  }

  onConfirmNewSale(): void {
    const action = this.newSaleConfirm.action;
    if (!action || this.facade.saving() || this.facade.draftSaving() || this.facade.draftLoading()) return;

    if (action === 'discard_unsaved' && this.facade.createdInvoice()) {
      this.onCancelNewSale();
      this.onNewSale();
      return;
    }

    this.newSaleConfirm.isOpen = false;
    this.newSaleConfirm.action = null;
    if (action === 'download_then_new') {
      const invoice = this.facade.createdInvoice();
      if (invoice) {
        this.facade.downloadReceipt(invoice.id);
      }
      this.startNewSale();
    } else if (action === 'direct' || action === 'discard_unsaved') {
      this.startNewSale();
    }
  }

  private startNewSale(): void {
    if (this.newSaleNavigationPending || this.facade.saving() || this.facade.draftSaving() || this.facade.draftLoading()) return;
    this.newSaleNavigationPending = true;
    this.activeClientLineId.set(null);
    this.facade.newSale();
    void this.router.navigateByUrl('/app/invoices/sale').then(
      () => { this.newSaleNavigationPending = false; },
      () => { this.newSaleNavigationPending = false; },
    );
  }

  onLineFocused(clientLineId: string): void {
    if (clientLineId) this.activeClientLineId.set(clientLineId);
  }

  onLineFieldFocused(event: { clientLineId: string; field: 'quantity' | 'price' }): void {
    if (event.clientLineId) this.activeClientLineId.set(event.clientLineId);
    this.keypadTarget.set(event.field);
  }

  onDuplicateLine(index: number): void {
    if (this.facade.saving()) return;
    const newId = this.facade.duplicateLine(index);
    if (newId) {
      this.activeClientLineId.set(newId);
      this.toast.success(this.translate.instant('invoices.sale_page.workspace.line_duplicated'));
    }
  }

  toggleCartKeypad(): void {
    const next = !this.keypadOpen();
    this.keypadOpen.set(next);
    if (next && !this.activeClientLineId() && this.facade.lines()[0]?.clientLineId) {
      this.activeClientLineId.set(this.facade.lines()[0].clientLineId!);
    }
  }

  selectLineForKeypad(line: InvoiceLineDraft): void {
    if (line.clientLineId) this.activeClientLineId.set(line.clientLineId);
    if (this.keypadTarget() === 'price' && line.unitPriceUnavailable) {
      this.keypadTarget.set('quantity');
    }
  }

  onKeypadQuantityChange(value: number): void {
    const idx = this.activeLineIndex();
    if (idx < 0 || this.facade.saving()) return;
    const line = this.facade.lines()[idx];
    if (!line) return;
    const max = this.activeLineStockMax();
    const safeVal = Math.max(0, Number.isFinite(value) ? value : 0);
    line.quantity = max !== null ? Math.min(safeVal, max) : safeVal;
    this.facade.touchCart();
  }

  onKeypadPriceChange(value: number): void {
    const idx = this.activeLineIndex();
    if (idx < 0 || this.facade.saving()) return;
    const line = this.facade.lines()[idx];
    if (!line || line.unitPriceUnavailable) return;
    line.unitPrice = Math.max(0, Number.isFinite(value) ? value : 0);
    this.facade.touchCart();
  }

  applyPresetQty(qty: number): void {
    this.onKeypadQuantityChange(qty);
  }

  bumpActiveLineQty(delta: number): void {
    const line = this.activeLine();
    if (!line) return;
    this.onKeypadQuantityChange(Math.round(((Number(line.quantity) || 0) + delta) * 1000) / 1000);
  }

  onCancelNewSale(): void {
    this.newSaleConfirm.isOpen = false;
    this.newSaleConfirm.action = null;
  }

  onPayClicked(): void {
    if (!this.canStartPayment()) {
      return;
    }
    if (this.facade.hasStockIssues() && this.facade.canOverrideStock()) {
      this.stockOverrideConfirm.title = this.translate.instant('invoices.sale_page.stock_override_title');
      this.stockOverrideConfirm.message = this.translate.instant('invoices.sale_page.stock_override_message');
      this.stockOverrideConfirm.isOpen = true;
      return;
    }
    this.facade.validatePayment();
  }

  showMobilePaymentDock(): boolean {
    return !this.facade.createdInvoice()
      && this.facade.lines().length > 0
      && !this.mainPaymentActionVisible();
  }

  mobilePaymentActionDisabled(): boolean {
    return this.canCreatePendingInvoice()
      ? this.facade.saving()
      : this.facade.paymentDisabled() || !this.canStartPayment();
  }

  activateMobilePaymentAction(): void {
    if (this.mobilePaymentActionDisabled()) return;
    if (this.canCreatePendingInvoice()) {
      this.facade.createPendingInvoice();
      return;
    }
    this.onPayClicked();
  }

  onConfirmStockOverride(): void {
    this.stockOverrideConfirm.isOpen = false;
    this.facade.enableStockOverride();
    this.facade.validatePayment();
  }

  onCancelStockOverride(): void {
    this.stockOverrideConfirm.isOpen = false;
  }

  onConfirmRestoreCart(): void {
    this.restoreCartConfirm.isOpen = false;
    if (this.pendingSnapshot) {
      this.facade.restoreCart(this.pendingSnapshot);
      this.pendingSnapshot = null;
    }
  }

  onCancelRestoreCart(): void {
    this.restoreCartConfirm.isOpen = false;
    this.pendingSnapshot = null;
    this.facade.cartRecoveryUnavailable.set(!this.cartStorage.clear());
  }

  onDownloadReceipt(): void {
    const invoice = this.facade.createdInvoice();
    if (invoice) this.facade.downloadReceipt(invoice.id);
  }

  onViewInvoice(): void {
    const invoice = this.facade.createdInvoice();
    if (invoice) {
      this.router.navigateByUrl(`/app/invoices/sale/${invoice.id}`);
    }
  }

  onReceivedAmountChange(value: number): void {
    this.facade.setReceivedAmount(value);
  }

  onTicketQuantityChange(value: number): void {
    this.facade.ticketQuantity = value;
    this.facade.syncTicketAmount();
  }

  focusPaymentAmount(): void {
    const el = document.querySelector('.ps-flow.cash input') as HTMLInputElement | null;
    if (el) window.setTimeout(() => el.focus(), 0);
  }
}
