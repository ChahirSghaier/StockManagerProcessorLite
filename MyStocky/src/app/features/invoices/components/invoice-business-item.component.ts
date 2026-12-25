import { CommonModule } from '@angular/common';
import { ChangeDetectionStrategy, Component, ElementRef, EventEmitter, Input, Output, ViewChild, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';
import { ProductSummary, toBackendUnit, toUiUnit, unitLabel } from '../../products/models/product.model';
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
import { PRODUCT_MONEY_V2_CURRENCY_SCALES } from '../../products/models/product.model';
import { ProductImageCarouselComponent } from '../../products/components/product-image-carousel.component';

export type InvoiceBusinessItemMode = 'sale';

@Component({
  selector: 'app-invoice-business-item',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CommonModule, FormsModule, TranslatePipe, QuantityEditorComponent, PriceCellComponent, LocationSelectorComponent, UnitSelectorComponent, ProductImageCarouselComponent],
  styles: [`
    .line-stock-warning {
      font-size: var(--smp-text-xs);
      color: var(--smp-danger);
      margin-top: 2px;
      display: block;
      line-height: 1.35;
    }
    .unit-price-field {
      min-width: 0;
      align-self: center;
      display: grid;
      align-content: center;
      gap: 4px;
      padding: 0;
      border: 0;
      border-radius: 0;
      background: transparent;
    }
    .unit-price-field.price-unavailable { padding: 4px 6px; border: 1px solid var(--smp-danger); border-radius: 6px; background: var(--smp-danger-soft); }
    .line-total-cell {
      min-width: 0;
      align-self: center;
      display: grid;
      justify-items: end;
      gap: 2px;
      padding-top: 6px;
    }
    .line-total-value {
      color: var(--smp-text);
      font-size: .88rem;
      font-weight: 800;
      font-variant-numeric: tabular-nums;
      text-align: end;
      white-space: nowrap;
    }
    .price-title { display: none; color: var(--smp-muted); font-size: .72rem; line-height: 1.25; font-weight: 700; }
    .quantity-field, .unit-field { min-width: 0; display: grid; align-content: center; gap: 4px; padding-top: 2px; }
    .responsive-field-title { display: none; color: var(--smp-muted); font-size: .7rem; font-weight: 700; text-transform: uppercase; letter-spacing: .03em; }
    .stock-multi {
      display: block;
      margin-top: 2px;
      font-size: 0.72rem;
      color: var(--smp-muted);
      line-height: 1.35;
    }
    .service-line {
      background: color-mix(in srgb, var(--smp-violet) 3%, var(--smp-surface));
      border-inline-start-color: var(--smp-violet);
    }
    .sale-item.active-line {
      border-color: var(--smp-border-soft);
      box-shadow: none;
    }
    .item-sku-chip {
      display: inline-flex;
      align-items: center;
      padding: 1px 6px;
      border-radius: 5px;
      border: 1px solid var(--smp-border);
      background: var(--smp-surface-soft);
      color: var(--smp-muted);
      font-size: .7rem;
      font-weight: 800;
      font-variant-numeric: tabular-nums;
      letter-spacing: .02em;
    }
    .unit-factor-row {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 6px;
      flex-wrap: wrap;
    }
    .unit-factor-chip {
      display: inline-flex;
      align-items: center;
      padding: 2px 7px;
      border-radius: 5px;
      background: var(--smp-primary-soft);
      color: var(--smp-primary);
      font-size: .72rem;
      font-weight: 850;
      font-variant-numeric: tabular-nums;
      white-space: nowrap;
    }
    .details-toggle-btn {
      display: inline-flex;
      align-items: center;
      gap: 4px;
      padding: 2px 7px;
      border: 1px solid var(--smp-border);
      border-radius: 6px;
      background: var(--smp-surface);
      color: var(--smp-muted);
      font-size: .72rem;
      font-weight: 700;
      cursor: pointer;
      transition: border-color 140ms ease, color 140ms ease, background 140ms ease;
    }
    .details-toggle-btn:hover { border-color: var(--smp-primary); color: var(--smp-primary); background: var(--smp-primary-soft); }
    .details-toggle-btn:focus-visible { outline: 2px solid var(--smp-primary); outline-offset: 2px; }
    .line-advanced-panel {
      display: grid;
      gap: 6px;
      margin-top: 6px;
      padding: 8px 10px;
      border: 1px solid var(--smp-border);
      border-inline-start: 3px solid var(--smp-primary);
      border-radius: 8px;
      background: var(--smp-surface-soft);
      font-size: .76rem;
      color: var(--smp-muted);
    }
    .line-advanced-row {
      display: flex;
      flex-wrap: wrap;
      justify-content: space-between;
      gap: 4px 12px;
    }
    .line-advanced-row strong { color: var(--smp-text); font-weight: 750; }
    .unit-locked-hint {
      display: block;
      margin-top: 2px;
      color: var(--smp-muted);
      font-size: .72rem;
      line-height: 1.35;
    }
    .service-badge {
      display: inline-flex;
      align-items: center;
      gap: 4px;
      font-size: .72rem;
      font-weight: 700;
      color: var(--smp-violet);
      letter-spacing: .02em;
    }
    .service-badge-icon {
      width: 12px;
      height: 12px;
      object-fit: contain;
      flex-shrink: 0;
    }
    .service-unit-label {
      font-size: .8rem;
      font-weight: 750;
      color: var(--smp-violet);
    }
    .service-location-cell {
      display: flex;
      align-items: center;
    }
    .product-location-row {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 6px;
      margin-top: 2px;
    }
    .product-location-row select,
    .product-location-row input {
      min-height: 26px;
      max-width: 140px;
      padding: 2px 6px;
      font-size: .75rem;
      border: 1px solid var(--smp-border);
      border-radius: 6px;
      background: var(--smp-surface);
      color: var(--smp-text);
    }
    .loc-single {
      max-width: 140px;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
      font-size: .75rem;
      color: var(--smp-muted);
    }
    .stock-badge {
      font-size: .72rem;
      font-weight: 700;
      white-space: nowrap;
      color: var(--smp-muted);
    }
    .stock-badge.low { color: var(--smp-danger); }
    .stock-badge.ok { color: var(--smp-success); }
    .stock-badge.unavailable { color: var(--smp-warning); }
    .stock-badge.zero { color: var(--smp-danger); font-weight: 800; }
    .stock-badge.unknown { color: var(--smp-muted); font-style: italic; }
    .cart-line-subtotal { display: none; }
    .conversion-info { display:block; color:var(--smp-muted); font-size:.72rem; font-weight:650; margin-top:1px; white-space:nowrap; }
    .line-search-button:focus-visible, .remove-line:focus-visible { outline: 2px solid var(--smp-primary); outline-offset: 2px; }
    .skeleton-pulse{position:relative;overflow:hidden;pointer-events:none;opacity:.65;border-radius:8px}.skeleton-pulse::after{content:'';position:absolute;inset:0;background:linear-gradient(90deg,transparent 25%,rgba(255,255,255,.15) 50%,transparent 75%);background-size:200% 100%;animation:skeletonShimmer 1.6s ease-in-out infinite;border-radius:8px}@keyframes skeletonShimmer{0%{background-position:200% 0}100%{background-position:-200% 0}}:host-context(html[dir="rtl"]) .product-main{direction:rtl}:host-context(html[dir="rtl"]) .line-input-group{direction:rtl}:host-context(html[dir="rtl"]) .quantity-stepper{direction:rtl}
    @media (max-width: 1180px) { .line-total-cell { justify-items: start; padding-top: 0; } .price-title { display: block; } }
  `],
  template: `
    <div class="line business-item sale-item" [class.free-line]="!line.productId" [class.service-line]="line.isService" [class.active-line]="active" [class.skeleton-pulse]="line.stockLoading && line.productId" [attr.aria-current]="active ? 'true' : null" (focusin)="focused.emit(line.clientLineId ?? '')">
      <div class="product-cell">
        <div class="product-main">
          <app-product-image-carousel
            *ngIf="line.productId; else initialsMark"
            [productId]="line.productId"
            [alt]="line.designation || emptyTitle"
            [staticOnly]="true"
            [thumbSize]="40"
          />
          <ng-template #initialsMark>
            <div class="product-mark">{{ initials() }}</div>
          </ng-template>
          <div class="product-edit">
            <div class="item-title-row">
              <strong>{{ line.designation || emptyTitle }}</strong>
              <span class="item-sku-chip" *ngIf="productReferenceLabel() as ref">{{ ref }}</span>
              <span>{{ line.isService ? serviceLabel : (line.productId ? linkedLabel : freeLabel) }}</span>
            </div>
            <div class="line-input-group">
              <input
                #designationInput
                type="text"
                [(ngModel)]="line.designation"
                [name]="'invoiceDesignation' + index"
                [placeholder]="designationPlaceholder"
                [attr.aria-label]="designationLabel"
                (ngModelChange)="designationChanged.emit()"
                (keydown.enter)="quantityEnter.emit()"
              />
              <button type="button" class="line-search-button" (click)="search.emit()" [disabled]="locked || !line.designation.trim()" [attr.aria-label]="'invoices.business_item.search_btn' | translate">
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>
              </button>
            </div>
            <div class="line-suggestions" *ngIf="suggestions.length">
              <button type="button" *ngFor="let product of suggestions; trackBy: trackByIndex" (click)="linkProduct.emit(product)">
                <strong>{{ product.designation }}</strong>
                <span>{{ product.reference || product.barcode || product.category || ('invoices.business_item.catalog_product' | translate) }}</span>
              </button>
            </div>
            <div class="product-location-row" *ngIf="!line.isService; else serviceLocation">
              <app-location-selector
                [selectedCode]="line.locationCode ?? null"
                [selectedLabel]="selectedLocationLabel()"
                [placeholder]="'invoices.business_item.location_placeholder' | translate"
                [stockMap]="stockMap"
                (locationSelected)="onLocationSelected($event)"
              />
              <span class="stock-badge" [class.low]="stockIsLow()" [class.ok]="stockIsOk()" [class.zero]="stockIsZero()" [class.unknown]="stockIsUnknown()" [class.unavailable]="stockConversionUnavailable()">{{ stockAvailabilityLabel() }}</span>
              <button
                *ngIf="line.productId"
                type="button"
                class="details-toggle-btn"
                [attr.aria-expanded]="showDetails()"
                (click)="showDetails.set(!showDetails())"
              >
                {{ (showDetails() ? 'invoices.business_item.details_hide' : 'invoices.business_item.details_show') | translate }}
              </button>
            </div>
            <ng-template #serviceLocation>
              <div class="product-location-row">
                <span class="service-badge">
                  <img *ngIf="serviceIcon() as icon" [src]="icon" alt="" class="service-badge-icon" />
                  {{ 'invoices.business_item.service_badge' | translate }}
                </span>
              </div>
            </ng-template>
            <div class="line-advanced-panel" *ngIf="showDetails() && !line.isService && line.productId">
              <div class="line-advanced-row">
                <span>{{ 'invoices.business_item.details_inventory' | translate }}</span>
                <strong>{{ inventorySummaryLabel() }}</strong>
              </div>
              <div class="line-advanced-row" *ngIf="line.stockAvailabilitySummary">
                <span>{{ 'invoices.business_item.details_availability' | translate }}</span>
                <strong>{{ line.stockAvailabilitySummary }}</strong>
              </div>
              <div class="line-advanced-row" *ngIf="conversionLabel()">
                <span>{{ 'invoices.business_item.details_conversion' | translate }}</span>
                <strong>{{ conversionLabel() }}</strong>
              </div>
              <div class="line-advanced-row">
                <span>{{ 'invoices.business_item.details_locations' | translate }}</span>
                <strong>{{ inventoryDetailsHint() }}</strong>
              </div>
            </div>
            <div class="line-stock-warning" *ngIf="stockIsLow()">
              <span>{{ 'invoices.business_item.stock_warning' | translate:{ qty: selectedLocationQuantity(), location: selectedLocationLabel() } }}</span>
            </div>
          </div>
        </div>
      </div>

      <div class="quantity-field">
        <small class="responsive-field-title">{{ 'invoices.sale_page.col_qty' | translate }}</small>
        <app-quantity-editor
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

      <div class="unit-field">
        <app-unit-selector
          *ngIf="!line.isService; else serviceUnit"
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
        <div class="unit-factor-row" *ngIf="!line.isService && (conversionFactorBadge() || unitSelectorDisabled())">
          <span class="unit-factor-chip" *ngIf="conversionFactorBadge() as badge" dir="ltr">{{ badge }}</span>
          <small class="unit-locked-hint" *ngIf="unitSelectorDisabled()" [id]="unitLockedHintId()">
            {{ 'invoices.sale_page.unit_locked_hint' | translate }}
          </small>
        </div>
      </div>
      <ng-template #serviceUnit>
        <label class="unit-cell">
          <span>{{ 'invoices.business_item.unit' | translate }}</span>
          <strong class="service-unit-label">{{ 'invoices.business_item.service_unit' | translate }}</strong>
        </label>
      </ng-template>

      <div class="unit-price-field sale-price-field" [class.price-unavailable]="line.unitPriceUnavailable">
        <small class="responsive-field-title">{{ 'invoices.sale_page.workspace.col_unit_price' | translate }}</small>
        <app-price-cell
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

      <div class="line-total-cell" role="group" [attr.aria-label]="'invoices.sale_page.workspace.col_line_total' | translate">
        <small class="responsive-field-title">{{ 'invoices.sale_page.workspace.col_line_total' | translate }}</small>
        <strong class="line-total-value">{{ lineSubtotal == null ? ('financial_breakdown.amount_unavailable' | translate) : currencySvc.format(lineSubtotal) }}</strong>
      </div>

      <div class="action-cell">
        <button class="remove-line" type="button" (click)="remove.emit()" [disabled]="locked" [attr.aria-label]="'invoices.business_item.remove_label' | translate">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
        </button>
      </div>
    </div>
  `,
})
export class InvoiceBusinessItemComponent {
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
  @Output() focused = new EventEmitter<string>();

  @ViewChild('designationInput') private readonly designationInput?: ElementRef<HTMLInputElement>;
  @ViewChild(QuantityEditorComponent) private readonly quantityEditor?: QuantityEditorComponent;
  @ViewChild(PriceCellComponent) private readonly priceCell?: PriceCellComponent;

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
        if (whole > 0) {
          return `(${whole})`;
        }
        return '(<1)';
      }
      return `(${Number.isInteger(total) ? total : total.toFixed(2)})`;
    }

    if (this.line.baseStockAtLocation != null && this.line.baseStockAtLocation > 0 && this.line.factorToBaseByUnit) {
      const factor = this.line.factorToBaseByUnit[toBackendUnit(unit)];
      if (factor != null && factor > 1) {
        const whole = Math.floor(this.line.baseStockAtLocation / factor);
        if (whole > 0) {
          return `(${whole})`;
        }
        return '(<1)';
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
    return Object.fromEntries(locations.map(l => [l.code, l.quantity]));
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

  stockDecisionLabel(): string {
    const locations = this.currentStockLocations();
    if (!locations.length) {
      return this.translate.instant('invoices.business_item.stock_decision_no_stock_sale');
    }

    const selected = locations.find((location) => location.code === String(this.line.locationCode || '').toUpperCase());
    const quantity = selected?.quantity ?? 0;
    if (quantity < Number(this.line.quantity || 0)) {
      return this.translate.instant('invoices.business_item.stock_decision_insufficient', { qty: quantity, requested: this.line.quantity });
    }
    return this.translate.instant('invoices.business_item.stock_decision_ok', { count: locations.length, unit: this.line.unit, label: selected?.label ?? this.line.locationCode });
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

  filteredStockLocations(): InvoiceLineStockLocation[] {
    const query = (this.line.locationSearch ?? '').trim().toLowerCase();
    if (!query) {
      return this.currentStockLocations();
    }
    return this.currentStockLocations().filter((location) =>
      `${location.code} ${location.label}`.toLowerCase().includes(query),
    );
  }

  selectLocation(locationCode: string): void {
    this.line.locationCode = locationCode;
    this.changed.emit();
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
