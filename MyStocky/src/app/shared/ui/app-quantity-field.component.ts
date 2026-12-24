import { ChangeDetectionStrategy, Component, computed, EventEmitter, inject, Input, OnChanges, Output, SimpleChanges } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';
import { SmpFieldComponent } from './smp-field.component';
import { UnitSelectorComponent } from '../business-selectors/unit-selector/unit-selector.component';
import {
  ProductSummary,
  getProductBaseUnit,
  unitKey,
} from '../../features/products/models/product.model';
import { toUiUnit } from '../../core/models/stock-unit.enum';
import { ProductCompositionService } from '../../features/products/services/product-composition.service';

@Component({
  selector: 'app-quantity-field',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CommonModule, FormsModule, TranslatePipe, SmpFieldComponent, UnitSelectorComponent],
  template: `
    <app-smp-field
      [label]="label"
      [required]="required"
      [error]="error"
      [errorId]="errorId"
      [disabled]="disabled"
      [readonly]="readonly">
      <div class="quantity-row">
        <input
          type="number"
          class="smp-input quantity-input"
          [ngModel]="quantity"
          (ngModelChange)="onQuantityChange($event)"
          [min]="min"
          [step]="step"
          [disabled]="disabled || readonly"
          [attr.aria-invalid]="!!error || undefined"
          [attr.aria-describedby]="error ? errorId : undefined"
          placeholder="0" />
        <app-unit-selector
          [product]="product"
          [selectedUnit]="unit"
          [disabled]="disabled || readonly"
          [placeholder]="'products.unit_selector.placeholder' | translate"
          (selectedUnitChange)="onUnitChange($event)">
        </app-unit-selector>
      </div>
      <div class="quantity-meta" *ngIf="conversionLine() || availableStock() !== null">
        <span class="meta-line conversion" *ngIf="conversionLine()" role="status">{{ conversionLine() }}</span>
        <span class="meta-line stock" *ngIf="availableStock() !== null">
          {{ 'products.quantity_field.available' | translate:{ quantity: formatQuantity(availableStock()!), unit: unitLabel(unit || baseUnit()) } }}
        </span>
        <span class="meta-line after-op" *ngIf="afterOperation() !== null && quantity > 0">
          {{ 'products.quantity_field.after_operation' | translate:{ quantity: formatQuantity(afterOperation()!), unit: unitLabel(unit || baseUnit()) } }}
        </span>
      </div>
    </app-smp-field>
  `,
  styles: [`
    .quantity-row { display:flex; gap:8px; align-items:stretch; }
    .quantity-input { flex:1; min-width:0; }
    .quantity-meta { display:grid; gap:2px; margin-top:4px; }
    .meta-line { font-size:.75rem; font-weight:600; color:var(--smp-text-muted,#94A3B8); }
    .meta-line.conversion { color:var(--smp-primary,#1D4ED8); }
    .meta-line.stock { color:var(--smp-text-muted,#94A3B8); }
    .meta-line.after-op { color:var(--smp-success,#10B981); font-weight:700; }
  `],
})
export class AppQuantityFieldComponent implements OnChanges {
  @Input() product: ProductSummary | null = null;
  @Input() quantity = 0;
  @Input() unit = '';
  @Input() label = 'Quantité';
  @Input() required = false;
  @Input() error: string | null = null;
  @Input() errorId = 'quantity-error';
  @Input() disabled = false;
  @Input() readonly = false;
  @Input() min = 0;
  @Input() step = 0.01;
  @Input() availableQuantityInBase: number | null = null;
  @Input() uid = 'default';

  @Output() quantityChange = new EventEmitter<number>();
  @Output() unitChange = new EventEmitter<string>();

  private readonly compositionService = new ProductCompositionService();
  private readonly translate = inject(TranslateService);

  readonly baseUnit = computed(() => {
    const p = this.product;
    if (!p) return 'PIECE';
    return getProductBaseUnit(p);
  });

  readonly conversionLine = computed(() => {
    const p = this.product;
    const unit = this.unit;
    const qty = this.quantity;
    if (!p || !unit || qty <= 0) return '';
    const base = this.baseUnit();
    const norm = toUiUnit(unit);
    if (norm === base) return '';
    const hierarchy = p.unitHierarchy;
    if (!hierarchy?.rules?.length) return this.translate.instant('products.unit_config.conversion_unavailable');
    const factor = this.compositionService.getBaseFactor(hierarchy.rules, norm, base);
    if (factor == null) return this.translate.instant('products.unit_config.conversion_unavailable');
    const baseQty = qty * factor;
    return this.translate.instant('products.unit_selector.quantity_conversion', {
      quantity: this.formatQuantity(qty),
      unit: this.unitPluralLabel(norm, qty),
      baseQuantity: this.formatQuantity(baseQty),
      base: this.unitPluralLabel(base, baseQty),
    });
  });

  readonly availableStock = computed(() => {
    if (this.availableQuantityInBase === null) return null;
    const unit = this.unit || this.baseUnit();
    const norm = toUiUnit(unit);
    if (norm === this.baseUnit()) return this.availableQuantityInBase;
    const p = this.product;
    if (!p?.unitHierarchy?.rules?.length) return null;
    const factor = this.compositionService.getBaseFactor(p.unitHierarchy.rules, norm, this.baseUnit());
    if (factor == null || factor <= 0) return null;
    return Math.round((this.availableQuantityInBase / factor) * 100) / 100;
  });

  readonly afterOperation = computed(() => {
    const avail = this.availableStock();
    if (avail === null) return null;
    return Math.round((avail - this.quantity) * 100) / 100;
  });

  ngOnChanges(changes: SimpleChanges): void {
    if (changes['product'] && !this.unit) {
      this.unit = this.baseUnit();
    }
  }

  onQuantityChange(value: number): void {
    this.quantity = value;
    this.quantityChange.emit(value);
  }

  onUnitChange(unit: string): void {
    this.unit = unit;
    this.unitChange.emit(unit);
  }

  unitLabel(unit: string): string {
    return this.translate.instant(unitKey(toUiUnit(unit)));
  }

  private unitPluralLabel(unit: string, quantity: number): string {
    return Math.abs(quantity) === 1
      ? this.unitLabel(unit)
      : this.translate.instant(`products.unit_plural.${toUiUnit(unit)}`);
  }

  formatQuantity(value: number): string {
    return Number(value).toLocaleString(this.translate.currentLang || 'fr', { maximumFractionDigits: 6 });
  }
}
