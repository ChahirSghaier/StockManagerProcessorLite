import { Pipe, PipeTransform, inject } from '@angular/core';
import { CurrencyService, MoneyFormatInput, MoneyFormatOptions } from '../../core/services/currency.service';
import { isMoneyAmount, MoneyAmount } from '../../core/models/money.model';
import { MoneyDecimal } from '../../core/utils/money-decimal';

export interface SmpMoneyPipeOptions extends MoneyFormatOptions {
  emptyLabel?: string;
}

/**
 * SMP Lite — Shared Money v2 Formatting Pipe
 *
 * Usage:
 *   {{ amount | smpMoney }}
 *   {{ amount | smpMoney:'TND' }}
 *   {{ moneyObj | smpMoney }}
 *   {{ moneyObj | smpMoney:{ showTaxBasis: true } }}
 *   {{ amount | smpMoney:'EUR':{ rounding: 'HALF_UP' } }}
 */
@Pipe({
  name: 'smpMoney',
  standalone: true,
  pure: false,
})
export class SmpMoneyPipe implements PipeTransform {
  private readonly currencySvc = inject(CurrencyService);

  transform(
    value: MoneyFormatInput,
    currencyOrOptions?: string | SmpMoneyPipeOptions | null,
    options?: SmpMoneyPipeOptions
  ): string {
    let targetCurrency: string | null = null;
    let effectiveOptions: SmpMoneyPipeOptions = {};

    if (typeof currencyOrOptions === 'string') {
      targetCurrency = currencyOrOptions.trim().toUpperCase() || null;
      if (options) {
        effectiveOptions = { ...options };
      }
    } else if (currencyOrOptions && typeof currencyOrOptions === 'object') {
      effectiveOptions = { ...currencyOrOptions };
      targetCurrency = effectiveOptions.currency ? effectiveOptions.currency.trim().toUpperCase() : null;
    }

    const emptyLabel = effectiveOptions.emptyLabel ?? '—';

    // 1. Null / undefined / empty string
    if (value == null || value === '') {
      return emptyLabel;
    }

    // 2. MoneyAmount Domain Object
    if (isMoneyAmount(value)) {
      if (value.state === 'ABSENT' || value.value == null) {
        return emptyLabel;
      }

      const currencyCode = targetCurrency ?? value.currency ?? this.currencySvc.currency;
      const formatted = this.currencySvc.formatInCurrency(value.value, currencyCode, {
        rounding: effectiveOptions.rounding,
      });

      if (effectiveOptions.showTaxBasis && value.basis && value.basis !== 'LEGACY_UNKNOWN') {
        return `${formatted} ${value.basis}`;
      }
      return formatted;
    }

    // 3. MoneyDecimal
    if (value instanceof MoneyDecimal) {
      const currencyCode = targetCurrency ?? this.currencySvc.currency;
      return this.currencySvc.formatInCurrency(value, currencyCode, {
        rounding: effectiveOptions.rounding,
      });
    }

    // 4. Primitive string
    if (typeof value === 'string') {
      const trimmed = value.trim();
      if (!trimmed || trimmed === '—') return emptyLabel;
      try {
        const dec = MoneyDecimal.fromString(trimmed);
        const currencyCode = targetCurrency ?? this.currencySvc.currency;
        return this.currencySvc.formatInCurrency(dec, currencyCode, {
          rounding: effectiveOptions.rounding,
        });
      } catch {
        return emptyLabel;
      }
    }

    // 5. Primitive number
    if (typeof value === 'number') {
      if (!Number.isFinite(value)) return emptyLabel;
      const currencyCode = targetCurrency ?? this.currencySvc.currency;
      return this.currencySvc.formatInCurrency(value, currencyCode);
    }

    return emptyLabel;
  }
}
