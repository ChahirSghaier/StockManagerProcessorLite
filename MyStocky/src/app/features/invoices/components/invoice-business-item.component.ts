import { CommonModule } from '@angular/common';
import { ChangeDetectionStrategy, Component, ElementRef, EventEmitter, Input, OnChanges, Output, SimpleChanges, ViewChild, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';
import { ProductSummary, toBackendUnit, toUiUnit, unitLabel, PRODUCT_MONEY_V2_CURRENCY_SCALES } from '../../products/models/product.model';
import { InvoiceLineDraft, InvoiceLineStockLocation } from '../models/invoice.model';
import { ServiceRegistry } from '../services/service-registry.service';
import { CompanyService } from '../../../core/services/company.service';
import { CurrencyService } from '../../../core/services/currency.service';
import { QuantityEditorComponent } from '../../../shared/ui/quantity-editor/quantity-editor.component';
import { PriceCellComponent } from '../../../shared/ui/invoice-lines/price-cell/price-cell.component';
import { LocationSelectorComponent } from '../../../shared/business-selectors/location-selector/location-selector.component';
import { UnitSelectorComponent } from '../../../shared/business-selectors/unit-selector/unit-selector.component';
import { allowedInvoiceUnits } from '../utils/invoice-unit-policy.util';
import { MoneyDecimal } from '../../../core/utils/money-decimal';
import { qualifiedMoney } from '../../../core/models/money.model';
import { ProductImageCarouselComponent } from '../../products/components/product-image-carousel.component';
import { SmpButtonComponent } from '../../../shared/ui/smp-button.component';

export type InvoiceBusinessItemMode = 'sale';

@Component({
  selector: 'app-invoice-business-item',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    CommonModule,
    FormsModule,
    TranslatePipe,
    QuantityEditorComponent,
    PriceCellComponent,
    LocationSelectorComponent,
    UnitSelectorComponent,
    ProductImageCarouselComponent,
    SmpButtonComponent,
  ],
  styles: [`
    :host {
      display: block;
      min-width: 0;
    }
    .row-shell {
      border-bottom: 1px solid var(--smp-border-soft);
      background: var(--smp-surface);
      transition: background 120ms ease, box-shadow 120ms ease;
      border-inline-start: 3px solid transparent;
    }
    .row-shell:hover {
      background: color-mix(in srgb, var(--smp-primary) 2%, var(--smp-surface));
    }
    .row-shell.active-line {
      border-inline-start-color: var(--smp-primary);
      background: color-mix(in srgb, var(--smp-primary) 4%, var(--smp-surface));
    }
    .row-shell.service-line {
      background: color-mix(in srgb, var(--smp-violet) 2.5%, var(--smp-surface));
    }
    .row-shell.service-line.active-line {
      border-inline-start-color: var(--smp-violet);
    }
    .row-shell.has-issue {
      border-inline-start-color: var(--smp-danger);
    }

    .business-item {
      border-bottom: 0 !important;
      border-inline-start: 0 !important;
      background: transparent !important;
      align-items: center;
      padding: 6px 10px;
      gap: 8px;
      min-height: 58px;
    }

    .product-cell {
      min-width: 0;
    }
    .product-main {
      display: flex;
      align-items: center;
      gap: 8px;
      min-width: 0;
    }
    .product-mark {
      width: 32px;
      height: 32px;
      flex: 0 0 32px;
      border-radius: 7px;
      display: grid;
      place-items: center;
      font-size: .7rem;
      font-weight: 800;
      letter-spacing: .02em;
      background: var(--smp-surface-soft);
      color: var(--smp-primary);
      border: 1px solid var(--smp-border);
    }
    .service-line .product-mark {
      background: var(--smp-violet-soft);
      color: var(--smp-violet);
      border-color: color-mix(in srgb, var(--smp-violet) 25%, var(--smp-border));
    }

    .product-summary {
      display: grid;
      gap: 2px;
      min-width: 0;
      flex: 1;
    }
    .item-title-row {
      display: flex;
      align-items: center;
      gap: 6px;
      min-width: 0;
      flex-wrap: nowrap;
    }
    .item-title-btn {
      appearance: none;
      border: 0;
      padding: 0;
      margin: 0;
      background: transparent;
      color: var(--smp-text);
      font: inherit;
      font-size: .86rem;
      font-weight: 700;
      line-height: 1.25;
      text-align: start;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
      cursor: pointer;
      min-width: 0;
    }
    .item-title-btn:hover {
      color: var(--smp-primary);
    }
    .item-sku-chip {
      flex: 0 0 auto;
      display: inline-flex;
      align-items: center;
      padding: 1px 6px;
      border-radius: 5px;
      border: 1px solid var(--smp-border);
      background: var(--smp-surface-soft);
      color: var(--smp-muted);
      font-size: .68rem;
      font-weight: 700;
      font-variant-numeric: tabular-nums;
      letter-spacing: .02em;
    }
    .item-kind-badge {
      flex: 0 0 auto;
      display: inline-flex;
      align-items: center;
      gap: 4px;
      font-size: .66rem;
      font-weight: 700;
      padding: 1px 6px;
      border-radius: 5px;
      background: var(--smp-surface-soft);
      color: var(--smp-muted);
      border: 1px solid var(--smp-border-soft);
    }
    .item-kind-badge.service {
      background: var(--smp-violet-soft);
      color: var(--smp-violet);
      border-color: color-mix(in srgb, var(--smp-violet) 24%, transparent);
    }
    .item-kind-badge.free {
      background: var(--smp-warning-soft);
      color: var(--smp-warning-deep);
      border-color: color-mix(in srgb, var(--smp-warning) 28%, transparent);
    }
    .service-badge-icon {
      width: 11px;
      height: 11px;
      object-fit: contain;
    }

    .item-meta-row {
      display: flex;
      align-items: center;
      gap: 6px;
      flex-wrap: nowrap;
      overflow: hidden;
      min-width: 0;
      font-size: .7rem;
      line-height: 1.25;
      color: var(--smp-muted);
    }
    .meta-loc {
      display: inline-flex;
      align-items: center;
      gap: 3px;
      color: var(--smp-text-secondary);
      font-weight: 600;
      max-width: 130px;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
      flex-shrink: 1;
    }
    .meta-sep {
      color: var(--smp-border-strong);
    }
    .stock-badge {
      display: inline-flex;
      align-items: center;
      gap: 4px;
      font-size: .72rem;
      font-weight: 700;
      white-space: nowrap;
      color: var(--smp-muted);
    }
    .stock-badge::before {
      content: '';
      width: 6px;
      height: 6px;
      border-radius: 999px;
      background: currentColor;
      opacity: .85;
      flex-shrink: 0;
    }
    .stock-badge.ok { color: var(--smp-success-deep); }
    .stock-badge.low { color: var(--smp-danger); }
    .stock-badge.zero { color: var(--smp-danger); font-weight: 800; }
    .stock-badge.unavailable { color: var(--smp-warning-deep); }
    .stock-badge.unknown { color: var(--smp-muted); font-style: italic; }

    .unit-factor-chip {
      display: inline-flex;
      align-items: center;
      padding: 1px 6px;
      border-radius: 5px;
      background: var(--smp-primary-soft);
      color: var(--smp-primary);
      font-size: .68rem;
      font-weight: 700;
      font-variant-numeric: tabular-nums;
      white-space: nowrap;
    }

    .quantity-field, .unit-field, .unit-price-field {
      min-width: 0;
      display: grid;
      align-content: center;
      gap: 3px;
    }
    .responsive-field-title, .price-title {
      display: none;
      color: var(--smp-muted);
      font-size: .68rem;
      font-weight: 700;
      text-transform: uppercase;
      letter-spacing: .03em;
    }
    .unit-price-field.price-unavailable {
      padding: 4px 6px;
      border: 1px solid var(--smp-danger);
      border-radius: 6px;
      background: var(--smp-danger-soft);
    }
    .unit-locked-hint, .line-stock-warning {
      font-size: .7rem;
      line-height: 1.3;
      color: var(--smp-danger);
      font-weight: 600;
    }
    .unit-locked-hint { color: var(--smp-muted); font-weight: 500; }
    .service-unit-label {
      font-size: .8rem;
      font-weight: 700;
      color: var(--smp-violet);
    }

    .line-total-cell {
      min-width: 0;
      display: grid;
      justify-items: end;
      align-content: center;
      gap: 2px;
    }
    .line-total-value {
      color: var(--smp-text);
      font-size: .92rem;
      font-weight: 800;
      font-variant-numeric: tabular-nums;
      text-align: end;
      white-space: nowrap;
    }
    .line-total-sub {
      font-size: .68rem;
      color: var(--smp-muted);
      font-variant-numeric: tabular-nums;
    }

    .action-cell {
      display: flex;
      align-items: center;
      justify-content: flex-end;
      gap: 2px;
    }
    .row-action-btn {
      width: 28px !important;
      height: 28px !important;
      min-width: 28px !important;
      min-height: 28px !important;
      border-radius: 6px !important;
      border-color: transparent !important;
      background: transparent !important;
      color: var(--smp-muted) !important;
      box-shadow: none !important;
    }
    .row-action-btn:hover:not(:disabled) {
      background: var(--smp-surface-soft) !important;
      color: var(--smp-text) !important;
      border-color: var(--smp-border) !important;
    }
    .row-action-btn.active {
      background: var(--smp-primary-soft) !important;
      color: var(--smp-primary) !important;
      border-color: color-mix(in srgb, var(--smp-primary) 30%, transparent) !important;
    }
    .row-action-btn.danger:hover:not(:disabled) {
      background: var(--smp-danger-soft) !important;
      color: var(--smp-danger) !important;
      border-color: color-mix(in srgb, var(--smp-danger) 28%, transparent) !important;
    }
    .row-action-btn:disabled {
      opacity: .3 !important;
      cursor: not-allowed;
    }

    /* Contextual inline row editor drawer */
    .row-drawer {
      display: grid;
      gap: 10px;
      padding: 10px 14px 12px;
      border-top: 1px dashed var(--smp-border);
      background: color-mix(in srgb, var(--smp-surface-soft) 80%, var(--smp-surface));
    }
    .drawer-grid {
      display: grid;
      grid-template-columns: minmax(220px, 1.4fr) minmax(170px, .85fr) minmax(160px, .8fr);
      gap: 10px 14px;
      align-items: start;
    }
    .drawer-field {
      display: grid;
      gap: 4px;
      min-width: 0;
    }
    .drawer-label {
      font-size: .68rem;
      font-weight: 700;
      text-transform: uppercase;
      letter-spacing: .04em;
      color: var(--smp-muted);
    }
    .line-input-group {
      display: flex;
      align-items: stretch;
      gap: 6px;
      min-width: 0;
    }
    .line-input-group input {
      flex: 1;
      min-width: 0;
      height: 34px;
      padding: 0 10px;
      border: 1px solid var(--smp-border-strong);
      border-radius: 7px;
      background: var(--smp-surface);
      color: var(--smp-text);
      font: inherit;
      font-size: .83rem;
      font-weight: 600;
    }
    .line-input-group input:focus {
      outline: none;
      border-color: var(--smp-primary);
      box-shadow: 0 0 0 3px var(--smp-primary-soft);
    }
    .line-search-button {
      width: 34px;
      height: 34px;
      flex: 0 0 34px;
      border: 1px solid var(--smp-border-strong);
      border-radius: 7px;
      background: var(--smp-surface);
      color: var(--smp-text-secondary);
      display: inline-flex;
      align-items: center;
      justify-content: center;
      cursor: pointer;
    }
    .line-search-button:hover:not(:disabled) {
      border-color: var(--smp-primary);
      color: var(--smp-primary);
      background: var(--smp-primary-soft);
    }
    .line-search-button:disabled { opacity: .45; cursor: not-allowed; }
    .line-suggestions {
      margin-top: 4px;
      border: 1px solid var(--smp-border-strong);
      border-radius: 8px;
      background: var(--smp-surface);
      overflow: hidden;
      display: grid;
      box-shadow: var(--smp-shadow-md);
    }
    .line-suggestions button {
      border: 0;
      border-bottom: 1px solid var(--smp-border-soft);
      padding: 7px 10px;
      background: transparent;
      color: var(--smp-text);
      text-align: start;
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 10px;
      cursor: pointer;
      font: inherit;
      font-size: .82rem;
    }
    .line-suggestions button:last-child { border-bottom: 0; }
    .line-suggestions button:hover { background: var(--smp-surface-soft); }
    .line-suggestions span { color: var(--smp-muted); font-size: .72rem; }

    .drawer-info-card {
      display: grid;
      gap: 3px;
      padding: 7px 10px;
      border: 1px solid var(--smp-border);
      border-radius: 7px;
      background: var(--smp-surface);
      font-size: .76rem;
    }
    .drawer-info-card strong {
      color: var(--smp-text);
      font-weight: 700;
    }
    .drawer-info-card small {
      color: var(--smp-muted);
      font-size: .71rem;
      line-height: 1.3;
    }
    .drawer-footer {
      display: flex;
      align-items: center;
      justify-content: space-between;
      flex-wrap: wrap;
      gap: 8px;
      font-size: .74rem;
      color: var(--smp-muted);
    }
    .drawer-close-link {
      border: 0;
      background: transparent;
      color: var(--smp-primary);
      font: inherit;
      font-size: .75rem;
      font-weight: 700;
      cursor: pointer;
      padding: 2px 4px;
    }
    .drawer-close-link:hover { text-decoration: underline; }

    .drawer-stock-warning {
      display: flex;
      align-items: center;
      gap: 6px;
      padding: 7px 10px;
      border-radius: 7px;
      background: var(--smp-danger-soft);
      border: 1px solid var(--smp-danger-border);
      color: var(--smp-danger);
      font-size: .76rem;
      font-weight: 700;
    }

    .row-alert-strip {
      display: flex;
      align-items: center;
      gap: 6px;
      padding: 4px 12px 7px 58px;
      font-size: .73rem;
      color: var(--smp-danger);
      font-weight: 600;
    }

    .skeleton-pulse {
      position: relative;
      overflow: hidden;
      pointer-events: none;
      opacity: .65;
    }
    :host-context(html[dir="rtl"]) .row-alert-strip {
      padding: 4px 58px 7px 12px;
    }
    @media (max-width: 1180px) {
      .price-title, .responsive-field-title { display: block; }
      .line-total-cell { justify-items: start; }
      .drawer-grid { grid-template-columns: 1fr; }
    }
    @media (max-width: 640px) {
      .row-alert-strip { padding-inline: 12px; }
      .row-action-btn { width: 32px !important; height: 32px !important; min-width: 32px !important; min-height: 32px !important; }
    }
  `],
  template: `
    <div
      class="row-shell"
      [class.active-line]="active"
      [class.service-line]="line.isService"
      [class.free-line]="!line.productId && !line.isService"
      [class.has-issue]="stockIsLow() || stockIsZero() || !!line.unitPriceUnavailable || unitIsNotAllowed()"
      [class.skeleton-pulse]="line.stockLoading && line.productId"
      [attr.aria-current]="active ? 'true' : null"
      (focusin)="focused.emit(line.clientLineId ?? '')"
    >
      <!-- Compact single-row B2B commercial item -->
      <div class="line business-item sale-item" [class.service-line]="line.isService" [class.active-line]="active">
        <!-- Col 1: Product identity -->
        <div class="product-cell">
          <div class="product-main">
            <app-product-image-carousel
              *ngIf="line.productId; else initialsMark"
              [productId]="line.productId"
              [alt]="line.designation || emptyTitle"
              [staticOnly]="true"
              [thumbSize]="32"
            />
            <ng-template #initialsMark>
              <div class="product-mark" aria-hidden="true">{{ initials() }}</div>
            </ng-template>

            <div class="product-summary">
              <div class="item-title-row">
                <button
                  type="button"
                  class="item-title-btn"
                  (click)="toggleDetails()"
                  [attr.title]="line.designation || emptyTitle"
                >
                  {{ line.designation || emptyTitle }}
                </button>
                <span class="item-sku-chip" *ngIf="productReferenceLabel() as ref">{{ ref }}</span>
                <span class="item-kind-badge service" *ngIf="line.isService">
                  <img *ngIf="serviceIcon() as icon" [src]="icon" alt="" class="service-badge-icon" />
                  {{ serviceLabel }}
                </span>
                <span class="item-kind-badge free" *ngIf="!line.isService && !line.productId">
                  {{ freeLabel }}
                </span>
              </div>

              <div class="item-meta-row">
                <span
                  class="stock-badge"
                  [class.low]="stockIsLow()"
                  [class.ok]="stockIsOk()"
                  [class.zero]="stockIsZero()"
                  [class.unknown]="stockIsUnknown()"
                  [class.unavailable]="stockConversionUnavailable()"
                >
                  {{ stockAvailabilityLabel() }}
                </span>
                <ng-container *ngIf="!line.isService && line.productId && line.locationCode">
                  <span class="meta-sep" aria-hidden="true">·</span>
                  <span class="meta-loc">{{ selectedLocationLabel() }}</span>
                </ng-container>
                <ng-container *ngIf="!line.isService && conversionFactorBadge() as badge">
                  <span class="meta-sep" aria-hidden="true">·</span>
                  <span class="unit-factor-chip" dir="ltr">{{ badge }}</span>
                </ng-container>
              </div>
            </div>
          </div>
        </div>

        <!-- Col 2: Quantity -->
        <div class="quantity-field" (focusin)="fieldFocused.emit({ clientLineId: line.clientLineId ?? '', field: 'quantity' })">
          <small class="responsive-field-title">{{ 'invoices.sale_page.col_qty' | translate }}</small>
          <app-quantity-editor
            [compact]="true"
            [value]="line.quantity"
            [min]="0.001"
            [step]="0.001"
            [disabled]="locked"
            [quantityLabel]="'invoices.business_item.quantity_label' | translate"
            [incrementLabel]="'invoices.business_item.increment_quantity' | translate"
            [decrementLabel]="'invoices.business_item.decrement_quantity' | translate"
            (valueChange)="onQuantityChange($event)"
            (increment)="increment.emit()"
            (decrement)="decrement.emit()"
            (enter)="priceEnter.emit()"
          />
        </div>

        <!-- Col 3: Unit & packaging -->
        <div class="unit-field">
          <app-unit-selector
            *ngIf="!line.isService; else serviceUnit"
            [compact]="true"
            [allowedUnits]="unitOptions()"
            [unitLabels]="translatedUnitLabels()"
            [unitSuffixes]="unitSuffixes()"
            [selectedUnit]="line.unit"
            [label]="'invoices.business_item.unit' | translate"
            [ariaLabel]="'invoices.business_item.unit' | translate"
            [name]="'invoiceUnit' + index"
            [error]="unitIsNotAllowed() ? ('invoices.validation.unit_not_allowed' | translate) : null"
            [errorId]="unitErrorId()"
            [disabled]="locked"
            [readonly]="unitOptions().length <= 1"
            [locked]="unitSelectorDisabled()"
            [lockedReason]="'invoices.sale_page.unit_locked_hint' | translate"
            [lockedReasonId]="unitSelectorDisabled() ? unitLockedHintId() : ''"
            [conversionHintText]="conversionHint() ?? ''"
            (selectedUnitChange)="onUnitSelected($event)"
          />
        </div>
        <ng-template #serviceUnit>
          <label class="unit-cell">
            <span class="responsive-field-title">{{ 'invoices.business_item.unit' | translate }}</span>
            <strong class="service-unit-label">{{ 'invoices.business_item.service_unit' | translate }}</strong>
          </label>
        </ng-template>

        <!-- Col 4: Unit price -->
        <div
          class="unit-price-field sale-price-field"
          [class.price-unavailable]="line.unitPriceUnavailable"
          (focusin)="fieldFocused.emit({ clientLineId: line.clientLineId ?? '', field: 'price' })"
        >
          <small class="price-title">{{ 'invoices.business_item.price_label_ttc' | translate }}</small>
          <app-price-cell
            [compact]="true"
            [value]="line.unitPrice"
            [exactValue]="line.unitPriceAmount ?? null"
            [editable]="!locked && !line.unitPriceUnavailable"
            [disabled]="locked || !!line.unitPriceUnavailable"
            [ariaLabel]="'invoices.business_item.price_label_ttc' | translate"
            [emptyLabel]="'invoices.business_item.price_unavailable' | translate"
            [invalid]="!!line.unitPriceUnavailable"
            [describedBy]="line.unitPriceUnavailable ? priceErrorId() : ''"
            (valueChange)="onPriceChange($event)"
            (exactValueChange)="onExactPriceChange($event)"
            (enter)="priceSubmit.emit()"
          />
          <small class="line-stock-warning" *ngIf="line.unitPriceUnavailable" [id]="priceErrorId()" role="alert" aria-live="polite">
            {{ 'invoices.business_item.unit_price_missing' | translate:{ unit: unitLabel(line.unit) } }}
          </small>
        </div>

        <!-- Col 5: Line total -->
        <div class="line-total-cell" role="group" [attr.aria-label]="'invoices.sale_page.workspace.col_line_total' | translate">
          <small class="responsive-field-title">{{ 'invoices.sale_page.workspace.col_line_total' | translate }}</small>
          <span class="cart-line-subtotal" *ngIf="mode === 'sale'">
            <strong class="line-total-value">{{ lineSubtotal == null ? ('financial_breakdown.amount_unavailable' | translate) : currencySvc.format(lineSubtotal) }}</strong>
          </span>
          <small class="line-total-sub" *ngIf="line.isService">{{ 'invoices.business_item.service_badge' | translate }}</small>
        </div>

        <!-- Col 6: Compact contextual row actions -->
        <div class="action-cell">
          <button
            smpButton
            variant="icon"
            size="sm"
            type="button"
            class="row-action-btn"
            [class.active]="showDetails()"
            (click)="toggleDetails()"
            [attr.aria-expanded]="showDetails()"
            [attr.aria-label]="'invoices.business_item.edit_line' | translate"
            [attr.title]="'invoices.business_item.edit_line' | translate"
          >
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <path d="M12 20h9"/>
              <path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z"/>
            </svg>
          </button>
          <button
            smpButton
            variant="icon"
            size="sm"
            type="button"
            class="row-action-btn"
            (click)="duplicate.emit()"
            [disabled]="locked"
            [attr.aria-label]="'invoices.business_item.duplicate_line' | translate"
            [attr.title]="'invoices.business_item.duplicate_line' | translate"
          >
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <rect x="9" y="9" width="13" height="13" rx="2"/>
              <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/>
            </svg>
          </button>
          <button
            smpButton
            variant="icon"
            size="sm"
            class="row-action-btn remove-line danger"
            type="button"
            (click)="remove.emit()"
            [disabled]="locked"
            [attr.aria-label]="'invoices.business_item.remove_label' | translate"
            [attr.title]="'invoices.business_item.remove_label' | translate"
          >
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <polyline points="3 6 5 6 21 6"/>
              <path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/>
              <path d="M10 11v6M14 11v6"/>
            </svg>
          </button>
        </div>
      </div>

      <!-- Inline warning strip when row is collapsed and stock is insufficient -->
      <div class="row-alert-strip" *ngIf="!showDetails() && stockIsLow()" role="status">
        <span>{{ 'invoices.business_item.stock_warning' | translate:{ qty: selectedLocationQuantity(), location: selectedLocationLabel() } }}</span>
      </div>

      <!-- Contextual inline line editor drawer -->
      <div class="row-drawer" *ngIf="showDetails()">
        <div class="drawer-grid">
          <div class="drawer-field">
            <span class="drawer-label">{{ designationLabel }}</span>
            <div class="line-input-group">
              <input
                #designationInput
                type="text"
                [(ngModel)]="line.designation"
                [name]="'invoiceDesignation' + index"
                [placeholder]="designationPlaceholder"
                [attr.aria-label]="designationLabel"
                [disabled]="locked"
                (ngModelChange)="designationChanged.emit()"
                (keydown.enter)="quantityEnter.emit()"
              />
              <button
                type="button"
                class="line-search-button"
                (click)="search.emit()"
                [disabled]="locked || !line.designation.trim()"
                [attr.aria-label]="'invoices.business_item.search_btn' | translate"
                [attr.title]="'invoices.business_item.search_btn' | translate"
              >
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>
              </button>
            </div>
            <div class="line-suggestions" *ngIf="suggestions.length">
              <button type="button" *ngFor="let product of suggestions; trackBy: trackByIndex" (click)="linkProduct.emit(product)">
                <strong>{{ product.designation }}</strong>
                <span>{{ product.reference || product.barcode || product.category || ('invoices.business_item.catalog_product' | translate) }}</span>
              </button>
            </div>
          </div>

          <div class="drawer-field" *ngIf="!line.isService">
            <span class="drawer-label">{{ 'invoices.business_item.location_placeholder' | translate }}</span>
            <app-location-selector
              [selectedCode]="line.locationCode ?? null"
              [selectedLabel]="selectedLocationLabel()"
              [placeholder]="'invoices.business_item.location_placeholder' | translate"
              [stockMap]="stockMap"
              (locationSelected)="onLocationSelected($event)"
            />
          </div>

          <div class="drawer-field" *ngIf="!line.isService && line.productId">
            <span class="drawer-label">{{ 'invoices.business_item.details_inventory' | translate }}</span>
            <div class="drawer-info-card">
              <strong>{{ inventorySummaryLabel() }}</strong>
              <small *ngIf="conversionLabel()">{{ conversionLabel() }}</small>
              <small *ngIf="line.stockAvailabilitySummary">{{ line.stockAvailabilitySummary }}</small>
              <small *ngIf="unitSelectorDisabled()" [id]="unitLockedHintId()">{{ 'invoices.sale_page.unit_locked_hint' | translate }}</small>
              <small>{{ inventoryDetailsHint() }}</small>
            </div>
          </div>
        </div>

        <div class="drawer-stock-warning" *ngIf="stockIsLow()" role="alert">
          <span>{{ 'invoices.business_item.stock_warning' | translate:{ qty: selectedLocationQuantity(), location: selectedLocationLabel() } }}</span>
        </div>

        <div class="drawer-footer">
          <span>{{ 'invoices.business_item.drawer_discount_note' | translate }}</span>
          <button type="button" class="drawer-close-link" (click)="showDetails.set(false)">
            {{ 'invoices.business_item.details_hide' | translate }}
          </button>
        </div>
      </div>
    </div>
  `,
})
export class InvoiceBusinessItemComponent implements OnChanges {
  readonly trackByIndex = (i: number) => i;
  private readonly translate = inject(TranslateService);
  private readonly serviceRegistry = inject(ServiceRegistry);
  readonly company = inject(CompanyService);
  readonly currencySvc = inject(CurrencyService);

  @Input({ required: true }) line!: InvoiceLineDraft;
  @Input() lineSubtotal: number | MoneyDecimal | null = null;
  @Input() index = 0;
  @Input() mode: InvoiceBusinessItemMode = 'sale';
  @Input() locked = false;
  @Input() active = false;
  @Input() suggestions: ProductSummary[] = [];
  @Input() sku?: string;

  readonly showDetails = signal(false);

  @Output() changed = new EventEmitter<void>();
  @Output() unitChanged = new EventEmitter<void>();
  @Output() designationChanged = new EventEmitter<void>();
  @Output() search = new EventEmitter<void>();
  @Output() linkProduct = new EventEmitter<ProductSummary>();
  @Output() increment = new EventEmitter<void>();
  @Output() decrement = new EventEmitter<void>();
  @Output() quantityEnter = new EventEmitter<void>();
  @Output() priceEnter = new EventEmitter<void>();
  @Output() priceSubmit = new EventEmitter<void>();
  @Output() remove = new EventEmitter<void>();
  @Output() duplicate = new EventEmitter<void>();
  @Output() focused = new EventEmitter<string>();
  @Output() fieldFocused = new EventEmitter<{ clientLineId: string; field: 'quantity' | 'price' }>();

  @ViewChild('designationInput') private readonly designationInput?: ElementRef<HTMLInputElement>;
  @ViewChild(QuantityEditorComponent) private readonly quantityEditor?: QuantityEditorComponent;
  @ViewChild(PriceCellComponent) private readonly priceCell?: PriceCellComponent;

  ngOnChanges(changes: SimpleChanges): void {
    // Auto-open contextual editor for newly added blank manual lines so users can type immediately
    if (changes['line'] && this.line && !this.line.productId && !this.line.isService && !this.line.designation?.trim()) {
      this.showDetails.set(true);
    }
    if (changes['suggestions'] && this.suggestions.length > 0) {
      this.showDetails.set(true);
    }
  }

  toggleDetails(): void {
    this.showDetails.update((open) => !open);
    if (this.line?.clientLineId) {
      this.focused.emit(this.line.clientLineId);
    }
  }

  get serviceLabel(): string {
    return this.translate.instant('invoices.business_item.service_label');
  }

  readonly serviceIcon = (): string | null => {
    if (!this.line.isService || !this.line.serviceType) return null;
    return this.serviceRegistry.getIcon(this.line.serviceType);
  };

  get linkedLabel(): string {
    return this.translate.instant('invoices.business_item.linked_label');
  }

  get freeLabel(): string {
    return this.translate.instant('invoices.business_item.free_label');
  }

  productReferenceLabel(): string | null {
    const explicit = this.sku?.trim();
    if (explicit) return explicit;
    return null;
  }

  conversionFactorBadge(): string | null {
    const { baseUnit, unit, factorToBaseByUnit } = this.line;
    if (!baseUnit || !unit || toBackendUnit(unit) === toBackendUnit(baseUnit)) return null;
    const factor = factorToBaseByUnit?.[toBackendUnit(unit)];
    if (factor == null || !Number.isFinite(factor) || factor <= 1) return null;
    const formatted = Number.isInteger(factor) ? String(factor) : factor.toFixed(3).replace(/\.?0+$/, '');
    return `×${formatted} ${this.unitLabel(baseUnit)}`;
  }

  conversionHint(): string | null {
    const { baseUnit, unit, factorToBaseByUnit, baseStockAtLocation } = this.line;
    if (!baseUnit || !unit || toBackendUnit(unit) === toBackendUnit(baseUnit)) return null;
    const factor = factorToBaseByUnit?.[toBackendUnit(unit)];
    if (factor == null || !Number.isFinite(factor) || factor <= 0) {
      return this.translate.instant('invoices.business_item.conversion_unavailable');
    }

    if (baseStockAtLocation != null && baseStockAtLocation > 0) {
      const whole = Math.floor(baseStockAtLocation / factor);
      if (whole > 0) {
        const remaining = baseStockAtLocation - whole * factor;
        if (remaining > 0) {
          return `${whole} ${unitLabel(unit)} + ${remaining} ${unitLabel(baseUnit)}`;
        }
        return `${whole} ${unitLabel(unit)}`;
      }
    }

    return this.translate.instant('invoices.business_item.conversion_info', { unit: unitLabel(unit), factor: factor.toFixed(0), base: unitLabel(baseUnit) });
  }

  get emptyTitle(): string {
    return this.translate.instant('invoices.business_item.empty_title');
  }

  get designationLabel(): string {
    return this.translate.instant('invoices.business_item.designation_label');
  }

  get designationPlaceholder(): string {
    return this.translate.instant('invoices.business_item.designation_placeholder');
  }

  unitLabel(unit: string): string {
    const canonical = toBackendUnit(unit);
    const custom = this.line.unitLabelsByCode?.[canonical] ?? this.line.unitLabelsByCode?.[toUiUnit(unit)];
    const key = `invoices.business_item.unit_labels.${toUiUnit(unit).toLowerCase()}`;
    const translated = this.translate.instant(key);
    const generic = unitLabel(unit);
    if (custom && custom.trim().toLowerCase() !== generic.trim().toLowerCase()) return custom;
    return translated === key ? (custom ?? generic) : translated;
  }

  translatedUnitLabels(): Record<string, string> {
    return Object.fromEntries(this.unitOptions().map((unit) => [unit, this.unitLabel(unit)]));
  }

  unitSuffixes(): Record<string, string> {
    return Object.fromEntries(
      this.unitOptions().map((unit) => [unit, this.stockForUnit(unit)]).filter(([, suffix]) => !!suffix),
    );
  }

  priceErrorId(): string {
    return `invoice-price-error-${this.index}`;
  }

  unitSelectorDisabled(): boolean {
    return this.line.productContext?.unitRules?.lockedUnit === true;
  }

  unitIsNotAllowed(): boolean {
    return !!this.line.productId && !this.unitOptions().some((unit) => toBackendUnit(unit) === toBackendUnit(this.line.unit));
  }

  unitErrorId(): string {
    return `invoice-unit-error-${this.index}`;
  }

  unitLockedHintId(): string {
    return `invoice-unit-locked-hint-${this.index}`;
  }

  unitOptions(): string[] {
    return allowedInvoiceUnits(this.line);
  }

  stockForUnit(unit: string): string {
    if (!this.line.productId || this.line.stockLoading) {
      return '';
    }
    const byUnit = this.line.stockByUnit ?? {};
    const unitKey = String(unit).toUpperCase();
    const locations = byUnit[unitKey] ?? [];
    const total = locations.reduce((sum, loc) => sum + Number(loc.quantity || 0), 0);

    if (total > 0) {
      const factor = this.line.factorToBaseByUnit?.[toBackendUnit(unit)];
      if (factor != null && factor > 1) {
        const whole = Math.floor(total);
        return whole > 0 ? `(${whole})` : '(<1)';
      }
      return `(${Number.isInteger(total) ? total : total.toFixed(2)})`;
    }

    if (this.line.baseStockAtLocation != null && this.line.baseStockAtLocation > 0 && this.line.factorToBaseByUnit) {
      const factor = this.line.factorToBaseByUnit[toBackendUnit(unit)];
      if (factor != null && factor > 1) {
        const whole = Math.floor(this.line.baseStockAtLocation / factor);
        return whole > 0 ? `(${whole})` : '(<1)';
      }
    }

    return '';
  }

  initials(): string {
    return (this.line?.designation || 'PR').slice(0, 2).toUpperCase();
  }

  onUnitChanged(): void {
    this.unitChanged.emit();
    this.changed.emit();
  }

  onUnitSelected(unit: string): void {
    this.line.unit = unit;
    this.onUnitChanged();
  }

  get currencySymbol(): string | null {
    return this.company.currency;
  }

  currentStockLocations(): InvoiceLineStockLocation[] {
    const byUnit = this.line.stockByUnit ?? {};
    const unit = this.normalizedUnitKey();
    return Object.entries(byUnit).find(([configuredUnit]) => toBackendUnit(configuredUnit) === unit)?.[1] ?? [];
  }

  get stockMap(): Record<string, number> | null {
    const locations = this.currentStockLocations();
    if (!locations.length) return null;
    return Object.fromEntries(locations.map((l) => [l.code, l.quantity]));
  }

  hasStockLocations(): boolean {
    return this.currentStockLocations().length > 0;
  }

  selectedLocationQuantity(): number {
    const selected = String(this.line.locationCode || '').toUpperCase();
    return this.currentStockLocations().find((location) => location.code === selected)?.quantity ?? 0;
  }

  stockIsOk(): boolean {
    if (this.mode !== 'sale' || !this.line.productId || this.line.isService || !this.stockDataKnown()) {
      return false;
    }
    return this.selectedLocationQuantity() >= Number(this.line.quantity || 0) && this.selectedLocationQuantity() > 0;
  }

  stockIsZero(): boolean {
    if (this.mode !== 'sale' || !this.line.productId || this.line.isService || this.line.stockLoading
      || this.line.stockError || this.stockConversionUnavailable() || !this.stockDataKnown()) return false;

    const selected = String(this.line.locationCode || '').toUpperCase();
    if (selected) {
      const location = this.currentStockLocations().find((candidate) => candidate.code.toUpperCase() === selected);
      return (location?.quantity ?? 0) === 0;
    }
    return this.line.stockAvailabilitySummary === '0'
      || this.currentStockLocations().reduce((sum, location) => sum + location.quantity, 0) === 0;
  }

  stockIsUnknown(): boolean {
    return this.mode === 'sale'
      && !!this.line.productId
      && !this.line.isService
      && !this.line.stockLoading
      && !this.line.stockError
      && !this.stockConversionUnavailable()
      && !this.stockDataKnown();
  }

  private stockDataKnown(): boolean {
    return Object.keys(this.line.stockByUnit ?? {}).some((unit) => toBackendUnit(unit) === this.normalizedUnitKey());
  }

  stockIsLow(): boolean {
    if (this.mode !== 'sale' || !this.line.productId || this.line.stockLoading || this.line.isService || !this.stockDataKnown() || this.stockIsZero()) {
      return false;
    }
    if (this.line.baseStockAtLocation != null && this.line.factorToBaseByUnit) {
      const factor = this.line.factorToBaseByUnit[this.normalizedUnitKey()];
      if (factor != null && Number.isFinite(factor) && factor > 0) {
        const needed = Number(this.line.quantity || 0) * factor;
        return needed > this.line.baseStockAtLocation;
      }
    }
    return this.selectedLocationQuantity() < Number(this.line.quantity || 0);
  }

  stockConversionUnavailable(): boolean {
    return this.mode === 'sale' && this.line.baseStockConversionUnavailable === true;
  }

  private normalizedUnitKey(): string {
    return toBackendUnit(this.line.unit);
  }

  stockAvailabilityLabel(): string {
    if (this.line.isService) {
      return this.translate.instant('invoices.business_item.stock_service');
    }
    if (!this.line.productId) {
      return this.translate.instant('invoices.business_item.stock_unlinked');
    }
    if (this.line.stockLoading) {
      return this.translate.instant('invoices.business_item.stock_loading');
    }
    if (this.line.stockError) {
      return this.translate.instant('invoices.business_item.stock_unavailable');
    }
    if (this.stockConversionUnavailable()) {
      return this.translate.instant('invoices.business_item.stock_conversion_unavailable');
    }
    if (this.stockIsUnknown()) {
      return this.translate.instant('invoices.business_item.stock_unknown');
    }
    if (this.stockIsZero()) {
      return this.translate.instant('invoices.business_item.stock_quantity', { qty: 0 });
    }
    if (this.line.stockAvailabilitySummary && this.line.stockAvailabilitySummary !== '0') {
      return this.translate.instant('invoices.business_item.stock_available');
    }
    const quantity = this.selectedLocationQuantity();
    return this.translate.instant('invoices.business_item.stock_quantity', { qty: quantity });
  }

  selectedLocationLabel(): string {
    const selected = this.currentStockLocations().find((location) => location.code === this.normalizedLocation());
    if (selected?.label) return selected.label;
    const code = this.normalizedLocation();
    if (code.includes('RAYON') || code.includes('AISLE')) return this.translate.instant('stock.location_names.rayon');
    if (code.includes('MAGASIN') || code.includes('STORE')) return this.translate.instant('stock.location_names.magasin');
    if (code.includes('DOMICILE') || code.includes('HOME')) return this.translate.instant('stock.location_names.domicile');
    return this.line.locationCode || this.translate.instant('invoices.business_item.location_undefined');
  }

  inventorySummaryLabel(): string {
    if (!this.line.productId) {
      return this.translate.instant('invoices.business_item.inventory_free_line');
    }
    if (this.line.stockLoading) {
      return this.translate.instant('invoices.business_item.inventory_verifying');
    }
    const total = Number(this.line.stockTotalForUnit ?? 0);
    return total > 0
      ? this.translate.instant('invoices.business_item.inventory_total', { total, unit: this.line.unit })
      : this.translate.instant('invoices.business_item.inventory_none', { unit: this.line.unit });
  }

  inventoryDetailsHint(): string {
    if (!this.line.productId) {
      return this.translate.instant('invoices.business_item.hint_manual');
    }
    const count = this.currentStockLocations().length;
    if (count > 1) {
      return this.translate.instant('invoices.business_item.hint_locations_many', { count });
    }
    if (count === 1) {
      return this.translate.instant('invoices.business_item.hint_locations_one');
    }
    return this.translate.instant('invoices.business_item.hint_locations_none');
  }

  normalizedLocation(): string {
    return String(this.line.locationCode || '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .trim()
      .toUpperCase();
  }

  conversionLabel(): string {
    const summary = this.line.conditioningSummary?.filter(Boolean) ?? [];
    if (summary.length) {
      return this.translate.instant('invoices.business_item.conversion_summary', { details: summary.slice(0, 2).join(' - ') });
    }
    const total = Number(this.line.stockTotalForUnit ?? 0);
    if (this.line.productId && total > 0) {
      return this.translate.instant('invoices.business_item.conversion_impact', { qty: this.line.quantity, unit: this.line.unit, total });
    }
    return '';
  }

  focusDesignation(): void {
    this.showDetails.set(true);
    window.setTimeout(() => this.designationInput?.nativeElement.focus(), 0);
  }

  focusQuantity(): void {
    window.setTimeout(() => this.quantityEditor?.focusInput(), 0);
  }

  focusPrice(): void {
    window.setTimeout(() => this.priceCell?.focusInput(), 0);
  }

  onPriceChange(value: number): void {
    this.line.unitPrice = value;
    this.line.unitPriceAmount = undefined;
    this.line.unitPriceUnavailable = false;
    this.changed.emit();
  }

  onExactPriceChange(value: string): void {
    const current = this.line.unitPriceAmount;
    const scale = current?.currency ? PRODUCT_MONEY_V2_CURRENCY_SCALES[current.currency] : undefined;
    if (!current?.currency || current.basis !== 'TTC' || scale == null) return;
    try {
      const exact = MoneyDecimal.fromString(value, scale);
      if (exact.isNegative()) return;
      this.line.unitPriceAmount = qualifiedMoney(exact, current.currency, 'TTC');
      this.line.unitPrice = null;
      this.line.unitPriceUnavailable = false;
      this.changed.emit();
    } catch {
      // Keep the current exact price when an edit exceeds the currency scale.
    }
  }

  onLocationSelected(location: { code: string; label: string }): void {
    this.line.locationCode = location.code;
    this.changed.emit();
  }

  onQuantityChange(value: number): void {
    this.line.quantity = value;
    this.changed.emit();
  }
}
