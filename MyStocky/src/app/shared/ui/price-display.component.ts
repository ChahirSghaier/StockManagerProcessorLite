import { CommonModule } from '@angular/common';
import { ChangeDetectionStrategy, Component, Input, inject } from '@angular/core';
import { CurrencyService, MoneyFormatInput } from '../../core/services/currency.service';
import { isMoneyAmount, TaxBasis } from '../../core/models/money.model';
import { MoneyDecimal } from '../../core/utils/money-decimal';

/**
 * SMP Lite — Shared Price / Monetary Display Component (FE-2.1)
 *
 * Adheres strictly to the Money v2 domain contract:
 * - Explicit currency support (never silently replaces with USD)
 * - Decimal scale conforming strictly to currency (TND = 3, EUR = 2, XOF = 0)
 * - Strict tri-state distinction:
 *     1. ABSENT (null/undefined) => renders '—' (never flattens to 0.00)
 *     2. CONFIGURED_ZERO (0) => renders explicit formatted zero (e.g. 0,000 DT)
 *     3. LEGACY_UNKNOWN => displays explicit qualification badge
 * - Optional tax basis indicator (HT / TTC)
 */
@Component({
  selector: 'app-price-display',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CommonModule],
  template: `
    <span class="price-display-wrapper" [class.is-absent]="isAbsent" [ngClass]="customClass">
      <ng-container *ngIf="isAbsent; else presentTpl">
        <span class="price-absent" aria-label="Montant non défini">{{ emptyLabel }}</span>
      </ng-container>

      <ng-template #presentTpl>
        <span class="price-value" [class.is-zero]="isConfiguredZero">{{ formattedValue }}</span>

        <span
          *ngIf="isLegacy && showLegacyBadge"
          class="badge-legacy"
          title="Assiette fiscale non qualifiée (donnée historique)"
        >
          Non qualifié
        </span>

        <span
          *ngIf="showTaxBasis && qualifiedTaxBasis"
          class="badge-basis"
          [class.basis-ht]="qualifiedTaxBasis === 'HT'"
          [class.basis-ttc]="qualifiedTaxBasis === 'TTC'"
        >
          {{ qualifiedTaxBasis }}
        </span>
      </ng-template>
    </span>
  `,
  styles: [`
    .price-display-wrapper {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      font-weight: 600;
      white-space: nowrap;
    }
    .price-value {
      font-weight: inherit;
      color: inherit;
    }
    .price-absent {
      color: var(--smp-muted, #94a3b8);
      font-weight: 500;
    }
    .badge-legacy {
      display: inline-flex;
      align-items: center;
      font-size: 0.72rem;
      font-weight: 700;
      padding: 1px 6px;
      border-radius: 6px;
      background: var(--smp-warning-soft, #fef3c7);
      color: var(--smp-warning-text, #92400e);
      border: 1px solid var(--smp-warning-border, #fcd34d);
      letter-spacing: 0.02em;
    }
    .badge-basis {
      display: inline-flex;
      align-items: center;
      font-size: 0.72rem;
      font-weight: 800;
      padding: 1px 5px;
      border-radius: 4px;
      letter-spacing: 0.04em;
    }
    .badge-basis.basis-ht {
      background: var(--smp-info-soft, #e0f2fe);
      color: var(--smp-info-text, #0369a1);
    }
    .badge-basis.basis-ttc {
      background: var(--smp-success-soft, #dcfce7);
      color: var(--smp-success-text, #15803d);
    }
  `],
})
export class PriceDisplayComponent {
  private readonly currencySvc = inject(CurrencyService);

  @Input() value: MoneyFormatInput = null;
  @Input() currency: string | null = null;
  @Input() taxBasis: TaxBasis | null = null;
  @Input() showTaxBasis = false;
  @Input() showLegacyBadge = true;
  @Input() emptyLabel = '—';
  @Input() customClass = '';

  get isAbsent(): boolean {
    if (this.value == null || this.value === '') return true;
    if (isMoneyAmount(this.value)) {
      return this.value.state === 'ABSENT' || this.value.value == null;
    }
    if (typeof this.value === 'number') {
      return !Number.isFinite(this.value);
    }
    return false;
  }

  get isConfiguredZero(): boolean {
    if (isMoneyAmount(this.value)) {
      return this.value.state === 'CONFIGURED_ZERO' || (this.value.value != null && this.value.value.isZero());
    }
    if (this.value instanceof MoneyDecimal) {
      return this.value.isZero();
    }
    if (typeof this.value === 'number') {
      return this.value === 0;
    }
    if (typeof this.value === 'string') {
      try {
        return MoneyDecimal.fromString(this.value.trim()).isZero();
      } catch {
        return false;
      }
    }
    return false;
  }

  get isLegacy(): boolean {
    if (isMoneyAmount(this.value)) {
      return this.value.state === 'LEGACY_UNKNOWN' || this.value.basis === 'LEGACY_UNKNOWN';
    }
    return this.taxBasis === 'LEGACY_UNKNOWN';
  }

  get qualifiedTaxBasis(): 'HT' | 'TTC' | null {
    const basis = isMoneyAmount(this.value) ? this.value.basis : this.taxBasis;
    if (basis === 'HT' || basis === 'TTC') {
      return basis;
    }
    return null;
  }

  get formattedValue(): string {
    if (this.isAbsent) return this.emptyLabel;
    const currencyOverride = this.currency ? this.currency.trim().toUpperCase() : null;

    if (isMoneyAmount(this.value)) {
      const code = currencyOverride ?? this.value.currency;
      const targetVal = this.value.state === 'CONFIGURED_ZERO'
        ? (this.value.value ?? MoneyDecimal.ZERO)
        : this.value.value;
      return this.currencySvc.formatInCurrency(targetVal, code);
    }

    return this.currencySvc.formatInCurrency(this.value, currencyOverride ?? this.currencySvc.currency);
  }
}
