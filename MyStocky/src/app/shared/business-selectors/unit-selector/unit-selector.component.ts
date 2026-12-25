import { ChangeDetectionStrategy, Component, EventEmitter, Input, OnChanges, Output, SimpleChanges, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';
import { SmpFieldComponent } from '../../ui/smp-field.component';
import {
  ProductSummary,
  getProductBaseUnit,
  unitKey,
} from '../../../features/products/models/product.model';
import { toUiUnit } from '../../../core/models/stock-unit.enum';
import { ProductCompositionService } from '../../../features/products/services/product-composition.service';

@Component({
  selector: 'app-unit-selector',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CommonModule, TranslatePipe, SmpFieldComponent],
  styles: [`
    :host { display: block; min-width: 0; }
    :host ::ng-deep .smp-field { min-width: 0; gap: 2px; font-size: .65rem; }
    :host ::ng-deep .field-label { margin: 0; text-transform: uppercase; }
    .smp-input { width: 100%; min-width: 0; min-height: 30px; padding: 3px 6px; font-size: .8rem; }
    .smp-input.compact {
      height: 34px;
      min-height: 34px;
      padding: 0 22px 0 8px;
      border: 1px solid var(--smp-border);
      border-radius: 7px;
      background: var(--smp-surface);
      color: var(--smp-text);
      font-size: .8rem;
      font-weight: 600;
      text-overflow: ellipsis;
      white-space: nowrap;
      overflow: hidden;
    }
    .smp-input.compact:focus {
      outline: none;
      border-color: var(--smp-primary);
      box-shadow: 0 0 0 2px var(--smp-primary-soft);
    }
    .smp-input.compact.invalid {
      border-color: var(--smp-danger);
    }
    :host-context(html[dir="rtl"]) .smp-input.compact {
      padding: 0 8px 0 22px;
    }
    .compact-error {
      display: block;
      margin-top: 2px;
      font-size: .68rem;
      font-weight: 600;
      color: var(--smp-danger);
      line-height: 1.2;
    }
  `],
  template: `
    <ng-container *ngIf="!compact; else compactSelect">
      <app-smp-field
        [label]="label"
        [required]="required"
        [error]="error"
        [errorId]="errorId"
        [hint]="conversionHint()"
        [disabled]="disabled"
        [readonly]="readonly"
        [locked]="locked"
        [lockedReason]="lockedReason">
        <select
          class="smp-input"
          [value]="selectedUnit"
          (change)="onUnitChange($any($event.target).value)"
          [name]="name"
          [attr.aria-label]="ariaLabel || label"
          [attr.aria-invalid]="error ? 'true' : null"
          [attr.aria-describedby]="descriptionIds()"
          [attr.disabled]="disabled || readonly || locked || units().length <= 1 ? '' : null"
          [disabled]="disabled || readonly || locked || units().length <= 1">
          <option value="" disabled *ngIf="!selectedUnit">{{ placeholder || ('products.unit_selector.placeholder' | translate) }}</option>
          <option *ngFor="let unit of units(); trackBy: trackByUnit" [value]="unit" [selected]="unit === selectedUnit">
            {{ unitOptionLabel(unit) }}{{ unitSuffixes[unit] ? ' ' + unitSuffixes[unit] : '' }}
          </option>
        </select>
      </app-smp-field>
    </ng-container>
    <ng-template #compactSelect>
      <select
        class="smp-input compact"
        [class.invalid]="!!error"
        [value]="selectedUnit"
        (change)="onUnitChange($any($event.target).value)"
        [name]="name"
        [attr.aria-label]="ariaLabel || label"
        [attr.title]="conversionHint() || unitLabel(selectedUnit)"
        [attr.aria-invalid]="error ? 'true' : null"
        [attr.aria-describedby]="descriptionIds()"
        [attr.disabled]="disabled || readonly || locked || units().length <= 1 ? '' : null"
        [disabled]="disabled || readonly || locked || units().length <= 1">
        <option value="" disabled *ngIf="!selectedUnit">{{ placeholder || ('products.unit_selector.placeholder' | translate) }}</option>
        <option *ngFor="let unit of units(); trackBy: trackByUnit" [value]="unit" [selected]="unit === selectedUnit">
          {{ unitLabel(unit) }}
        </option>
      </select>
      <small class="compact-error" *ngIf="error" [id]="errorId || null" role="alert">{{ error }}</small>
    </ng-template>
  `,
})
export class UnitSelectorComponent implements OnChanges {
  @Input() product: ProductSummary | null = null;
  @Input() allowedUnits: string[] | null = null;
  @Input() unitLabels: Record<string, string> = {};
  @Input() unitSuffixes: Record<string, string> = {};
  @Input() conversionHintText = '';
  @Input() selectedUnit = '';
  @Input() label = '';
  @Input() ariaLabel = '';
  @Input() name = 'unitSelector';
  @Input() errorId = '';
  @Input() required = false;
  @Input() error: string | null = null;
  @Input() disabled = false;
  @Input() readonly = false;
  @Input() locked = false;
  @Input() lockedReason = '';
  @Input() lockedReasonId = '';
  @Input() placeholder = '';
  @Input() compact = false;
  @Output() selectedUnitChange = new EventEmitter<string>();

  private readonly compositionService = new ProductCompositionService();
  private readonly translate = inject(TranslateService);

  units(): string[] {
    if (this.allowedUnits) return [...new Set(this.allowedUnits.filter(Boolean).map(toUiUnit))];
    const p = this.product;
    if (!p) return ['PIECE'];
    const configured = p.unitHierarchy?.availableUnits?.filter(Boolean).map(toUiUnit) ?? [];
    return [...new Set(configured.length ? configured : [getProductBaseUnit(p)])];
  }

  baseUnit(): string {
    const p = this.product;
    if (!p) return 'PIECE';
    return getProductBaseUnit(p);
  }

  conversionHint(): string {
    if (this.conversionHintText) return this.conversionHintText;
    const p = this.product;
    const unit = this.selectedUnit;
    if (!p || !unit) return '';
    const base = this.baseUnit();
    const norm = toUiUnit(unit);
    if (norm === base) return '';
    const hierarchy = p.unitHierarchy;
    if (!hierarchy?.rules?.length) return this.translate.instant('products.unit_config.conversion_unavailable');
    const factor = this.compositionService.getBaseFactor(hierarchy.rules, norm, base);
    if (factor == null) return this.translate.instant('products.unit_config.conversion_unavailable');
    return this.translate.instant('products.unit_selector.conversion_hint', {
      unit: this.unitLabel(norm),
      factor: this.formatFactor(factor),
      base: this.unitPluralLabel(base, factor),
    });
  }

  ngOnChanges(changes: SimpleChanges): void {
    if (changes['product']) {
      const previousId = changes['product'].previousValue?.id;
      const currentId = changes['product'].currentValue?.id;
      if (previousId && currentId && previousId !== currentId) this.selectedUnit = '';
    }
    if (changes['product'] || changes['allowedUnits']) {
      const units = this.units();
      if (!units.includes(toUiUnit(this.selectedUnit))) {
        const base = this.baseUnit();
        this.selectedUnit = units.includes(base) ? base : units[0] ?? '';
      }
    }
  }

  onUnitChange(unit: string): void {
    if (this.locked || this.disabled || this.readonly || this.units().length <= 1 || !this.units().includes(unit)) return;
    this.selectedUnit = unit;
    this.selectedUnitChange.emit(unit);
  }

  descriptionIds(): string | null {
    const ids = [this.error ? this.errorId : '', this.locked && this.lockedReason ? this.lockedReasonId : '']
      .filter(Boolean);
    return ids.length ? ids.join(' ') : null;
  }

  trackByUnit(index: number, unit: string): string {
    return unit;
  }

  unitLabel(unit: string): string {
    return this.unitLabels[unit] ?? this.unitLabels[unit.toUpperCase()]
      ?? this.translate.instant(unitKey(toUiUnit(unit)));
  }

  unitOptionLabel(unit: string): string {
    const normalized = toUiUnit(unit);
    const rule = this.product?.unitHierarchy?.rules?.find((candidate) => toUiUnit(candidate.fromUnit) === normalized);
    const factor = Number(rule?.factor);
    if (!rule || !Number.isFinite(factor) || factor <= 0) return this.unitLabel(normalized);
    return this.translate.instant('products.unit_selector.option_relation', {
      unit: this.unitLabel(normalized),
      factor: this.formatFactor(factor),
      child: this.unitPluralLabel(rule.toUnit, factor),
    });
  }

  private unitPluralLabel(unit: string, quantity: number): string {
    return Math.abs(quantity) === 1
      ? this.unitLabel(unit)
      : this.translate.instant(`products.unit_plural.${toUiUnit(unit)}`);
  }

  private formatFactor(value: number): string {
    const language = this.translate.currentLang || 'fr';
    return Number(value.toFixed(6)).toLocaleString(language, { maximumFractionDigits: 6 });
  }
}
