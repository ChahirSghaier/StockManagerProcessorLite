import { Injectable, inject } from '@angular/core';
import { LocalConfigService } from './local-config.service';
import { getCurrency, CurrencyDefinition } from '../config/geo-currency.registry';
import { MoneyDecimal, RoundingMode } from '../utils/money-decimal';
import { MoneyAmount, isMoneyAmount } from '../models/money.model';

export type MoneyFormatInput = MoneyAmount | MoneyDecimal | number | string | null | undefined;

export interface MoneyFormatOptions {
  /** Optional currency override. */
  currency?: string | null;
  /** Explicit rounding mode if scale reduction is needed. */
  rounding?: RoundingMode;
  /** If true, appends tax basis badge or label when available. */
  showTaxBasis?: boolean;
}

/**
 * CurrencyService — Application-wide currency formatting.
 *
 * Reads the configured currency from LocalConfigService
 * and delegates to the centralized geo-currency registry.
 *
 * Supports Money v2 (MoneyAmount, MoneyDecimal) and legacy numeric values.
 */
@Injectable({ providedIn: 'root' })
export class CurrencyService {
  private readonly config = inject(LocalConfigService);

  // ── Accessors ──────────────────────────────────

  /** Active ISO 4217 currency code; null means the company currency is not configured. */
  get currency(): string | null {
    const code = this.config.config()?.currency?.trim().toUpperCase();
    return code || null;
  }

  /** Resolved metadata only when the configured code is supported. */
  private get def(): CurrencyDefinition | undefined {
    return getCurrency(this.currency);
  }

  isSupported(code: string | null | undefined = this.currency): boolean {
    return getCurrency(code) != null;
  }

  /** Short symbol (e.g. "DT", "€", "E£") */
  symbol(): string {
    return this.def?.symbol ?? this.currency ?? '';
  }

  /** BCP-47 locale with Latin numbering system to keep Western digits (0-9) even in Arabic locales */
  locale(): string {
    const locale = this.def?.locale ?? 'fr-FR';
    return locale.includes('-') ? `${locale}-u-nu-latn` : locale;
  }

  /** Number of decimal digits for this currency */
  decimals(): number | null {
    return this.def?.decimals ?? null;
  }

  // ── Formatting ─────────────────────────────────

  /**
   * Full format: "1 234.567 DT" or "1,234.00 €"
   * Uses the correct number of decimals for the active currency.
   */
  format(amount: MoneyFormatInput, options?: MoneyFormatOptions | string | null): string {
    if (typeof options === 'string') {
      return this.formatInCurrency(amount, options);
    }
    const currencyOverride = options?.currency;
    const rounding = options?.rounding;

    if (isMoneyAmount(amount)) {
      if (amount.state === 'ABSENT' || amount.value == null) return '—';
      const resolvedCurrency = currencyOverride ?? amount.currency ?? this.currency;
      const formatted = this.formatInCurrency(amount.value, resolvedCurrency, { rounding });
      if (options?.showTaxBasis && amount.basis && amount.basis !== 'LEGACY_UNKNOWN') {
        return `${formatted} ${amount.basis}`;
      }
      return formatted;
    }

    return this.formatInCurrency(amount, currencyOverride ?? this.currency, { rounding });
  }

  /** Formats with the currency attached to this amount, without substituting the company currency. */
  formatInCurrency(
    amount: MoneyFormatInput,
    currencyCode?: string | null,
    options?: { rounding?: RoundingMode }
  ): string {
    if (amount == null) return '—';

    if (isMoneyAmount(amount)) {
      if (amount.state === 'ABSENT' || amount.value == null) return '—';
      const targetCode = currencyCode ?? amount.currency;
      const targetVal = amount.state === 'CONFIGURED_ZERO' ? (amount.value ?? MoneyDecimal.ZERO) : amount.value;
      return this.formatDecimalInCurrency(targetVal, targetCode, options);
    }

    if (amount instanceof MoneyDecimal) {
      return this.formatDecimalInCurrency(amount, currencyCode, options);
    }

    if (typeof amount === 'string') {
      const trimmed = amount.trim();
      if (!trimmed || trimmed === '—') return '—';
      try {
        const dec = MoneyDecimal.fromString(trimmed);
        return this.formatDecimalInCurrency(dec, currencyCode, options);
      } catch {
        return '—';
      }
    }

    if (typeof amount === 'number') {
      if (!Number.isFinite(amount)) return '—';
      const code = currencyCode?.trim().toUpperCase() || null;
      const definition = getCurrency(code);
      const locale = definition?.locale ?? 'fr-FR';
      const formatted = new Intl.NumberFormat(this.numberLocale(locale), definition
        ? { minimumFractionDigits: definition.decimals, maximumFractionDigits: definition.decimals }
        : { maximumFractionDigits: 6 }).format(amount);
      const suffix = definition?.symbol ?? code;
      return suffix ? `${formatted} ${suffix}` : formatted;
    }

    return '—';
  }

  /**
   * Short format: "1 235 DT" — no decimals, useful for KPIs / cards.
   */
  formatShort(amount: MoneyFormatInput): string {
    if (amount == null) return '—';

    if (isMoneyAmount(amount)) {
      if (amount.state === 'ABSENT' || amount.value == null) return '—';
      return this.formatShort(amount.value);
    }

    if (amount instanceof MoneyDecimal) {
      const absInt = amount.toString().split('.')[0];
      const bigIntVal = BigInt(absInt || '0');
      const formatted = new Intl.NumberFormat(this.locale(), { maximumFractionDigits: 0 }).format(bigIntVal);
      const suffix = this.def?.symbol ?? this.currency;
      return suffix ? `${formatted} ${suffix}` : formatted;
    }

    if (typeof amount === 'number') {
      if (!Number.isFinite(amount)) return '—';
      const formatted = new Intl.NumberFormat(this.locale(), { maximumFractionDigits: 0 }).format(amount);
      const suffix = this.def?.symbol ?? this.currency;
      return suffix ? `${formatted} ${suffix}` : formatted;
    }

    if (typeof amount === 'string') {
      try {
        const dec = MoneyDecimal.fromString(amount.trim());
        return this.formatShort(dec);
      } catch {
        return '—';
      }
    }

    return '—';
  }

  /**
   * Symbol-only format: "1 234.567" — just the number, no currency suffix.
   */
  formatRaw(amount: MoneyFormatInput): string {
    if (amount == null) return '';

    if (isMoneyAmount(amount)) {
      if (amount.state === 'ABSENT' || amount.value == null) return '';
      return this.formatRaw(amount.value);
    }

    if (amount instanceof MoneyDecimal) {
      const decimals = this.def?.decimals;
      return this.formatExactDecimal(amount.toString(), this.locale(), decimals ?? 0);
    }

    if (typeof amount === 'number') {
      if (!Number.isFinite(amount)) return '';
      const decimals = this.def?.decimals;
      return new Intl.NumberFormat(this.locale(), decimals == null
        ? { maximumFractionDigits: 6 }
        : { minimumFractionDigits: decimals, maximumFractionDigits: decimals }).format(amount);
    }

    if (typeof amount === 'string') {
      try {
        const dec = MoneyDecimal.fromString(amount.trim());
        return this.formatRaw(dec);
      } catch {
        return '';
      }
    }

    return '';
  }

  // ── Private ────────────────────────────────────

  private formatDecimalInCurrency(
    decimal: MoneyDecimal,
    currencyCode: string | null | undefined,
    options?: { rounding?: RoundingMode }
  ): string {
    const code = currencyCode?.trim().toUpperCase() || null;
    const definition = getCurrency(code);
    const locale = definition?.locale ?? 'fr-FR';
    const targetScale = definition?.decimals;

    let formattedNumber: string;

    if (targetScale != null) {
      if (decimal.scale === targetScale) {
        formattedNumber = this.formatExactDecimal(decimal.toString(), locale, targetScale);
      } else if (decimal.scale < targetScale) {
        formattedNumber = this.formatExactDecimal(decimal.toString(), locale, targetScale);
      } else {
        if (options?.rounding) {
          const rescaled = decimal.rescale(targetScale, options.rounding);
          formattedNumber = this.formatExactDecimal(rescaled.toString(), locale, targetScale);
        } else {
          try {
            const rescaled = decimal.rescale(targetScale, 'UNNECESSARY');
            formattedNumber = this.formatExactDecimal(rescaled.toString(), locale, targetScale);
          } catch {
            // Keep full scale to avoid silent unratified truncation
            formattedNumber = this.formatExactDecimal(decimal.toString(), locale, decimal.scale);
          }
        }
      }
    } else {
      formattedNumber = this.formatExactDecimal(decimal.toString(), locale, 0);
    }

    const suffix = definition?.symbol ?? code;
    return suffix ? `${formattedNumber} ${suffix}` : formattedNumber;
  }

  private formatExactDecimal(str: string, locale: string, minFrac?: number): string {
    const isNeg = str.startsWith('-');
    const abs = isNeg ? str.slice(1) : str;
    const [intPart, rawFrac = ''] = abs.split('.');
    const bigIntVal = BigInt(intPart || '0');
    const intFormatted = new Intl.NumberFormat(this.numberLocale(locale), { useGrouping: true }).format(bigIntVal);
    const sep = (1.1).toLocaleString(this.numberLocale(locale)).substring(1, 2);

    let frac = rawFrac;
    if (minFrac != null && frac.length < minFrac) {
      frac = frac.padEnd(minFrac, '0');
    }

    const sign = isNeg ? '-' : '';
    return frac.length > 0 ? `${sign}${intFormatted}${sep}${frac}` : `${sign}${intFormatted}`;
  }

  private numberLocale(locale: string): string {
    if (locale.includes('-u-')) return locale;
    return locale.includes('-') ? `${locale}-u-nu-latn` : locale;
  }
}
