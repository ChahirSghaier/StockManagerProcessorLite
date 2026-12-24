import { TestBed } from '@angular/core/testing';
import { LocalConfigService } from './local-config.service';
import { CurrencyService } from './currency.service';
import { MoneyDecimal } from '../utils/money-decimal';
import {
  absentMoney,
  zeroMoney,
  qualifiedMoney,
  legacyUnknownMoney,
} from '../models/money.model';

describe('CurrencyService', () => {
  let activeConfig: { currency?: string } | null;
  let service: CurrencyService;

  beforeEach(() => {
    activeConfig = { currency: 'TND' };
    TestBed.configureTestingModule({
      providers: [
        CurrencyService,
        { provide: LocalConfigService, useValue: { config: () => activeConfig } },
      ],
    });
    service = TestBed.inject(CurrencyService);
  });

  it('formats zero as a configured value and absent amounts as unavailable', () => {
    expect(service.format(0)).toBe('0,000 DT');
    expect(service.format(null)).toBe('—');
    expect(service.format(undefined)).toBe('—');
  });

  it('uses the configured currency scale and does not fall back when it is absent', () => {
    expect(service.format(10.001)).toBe('10,001 DT');
    activeConfig = {};
    expect(service.currency).toBeNull();
    expect(service.symbol()).toBe('');
    expect(service.format(10.001)).toBe('10,001');
  });

  it('keeps an unsupported currency visible without resolving it as TND', () => {
    activeConfig = { currency: 'TRY' };
    expect(service.isSupported()).toBeFalse();
    expect(service.format(10.001)).toBe('10,001 TRY');
  });

  it('formats a value using its explicit currency instead of the active company currency', () => {
    expect(service.formatInCurrency(10.01, 'EUR')).toBe('10,01 €');
    expect(service.formatInCurrency(10.001, null)).toBe('10,001');
  });

  describe('Money v2 Integration (FE-2.1)', () => {
    it('distinguishes ABSENT, CONFIGURED_ZERO, QUALIFIED, and LEGACY_UNKNOWN MoneyAmount', () => {
      // 1. ABSENT
      const absent = absentMoney('TND', 'HT');
      expect(service.format(absent)).toBe('—');
      expect(service.formatInCurrency(absent, 'TND')).toBe('—');
      expect(service.formatShort(absent)).toBe('—');
      expect(service.formatRaw(absent)).toBe('');

      // 2. CONFIGURED_ZERO
      const zero = zeroMoney('TND', 'HT');
      expect(service.format(zero)).toBe('0,000 DT');
      expect(service.formatShort(zero)).toBe('0 DT');
      expect(service.formatRaw(zero)).toBe('0,000');

      // 3. QUALIFIED
      const qualified = qualifiedMoney(MoneyDecimal.fromString('42.500'), 'TND', 'TTC');
      expect(service.format(qualified)).toBe('42,500 DT');
      expect(service.format(qualified, { showTaxBasis: true })).toBe('42,500 DT TTC');
      expect(service.formatShort(qualified)).toBe('42 DT');
      expect(service.formatRaw(qualified)).toBe('42,500');

      // 4. LEGACY_UNKNOWN
      const legacy = legacyUnknownMoney(MoneyDecimal.fromString('19.99'), 'EUR');
      expect(service.format(legacy)).toBe('19,99 €');
      // LEGACY_UNKNOWN does not append tax basis even if showTaxBasis is true
      expect(service.format(legacy, { showTaxBasis: true })).toBe('19,99 €');
    });

    it('formats MoneyDecimal with currency scale conformance (0, 2, and 3 decimals)', () => {
      // Scale 3 (TND)
      const tndVal = MoneyDecimal.fromString('12.3');
      expect(service.formatInCurrency(tndVal, 'TND')).toBe('12,300 DT');

      // Scale 2 (EUR)
      const eurVal = MoneyDecimal.fromString('15.5');
      expect(service.formatInCurrency(eurVal, 'EUR')).toBe('15,50 €');

      // Scale 0 (XOF)
      const xofVal = MoneyDecimal.fromString('5000');
      expect(service.formatInCurrency(xofVal, 'XOF')).toBe('5 000 CFA');
    });

    it('preserves exact fractional digits without unratified rounding when scale exceeds currency scale', () => {
      const extraDecimals = MoneyDecimal.fromString('10.12345');
      // No rounding mode provided: exact precision is preserved for user visibility
      expect(service.formatInCurrency(extraDecimals, 'TND')).toBe('10,12345 DT');

      // Explicit HALF_UP rounding provided: rescales to currency targetScale (3)
      expect(service.formatInCurrency(extraDecimals, 'TND', { rounding: 'HALF_UP' })).toBe('10,123 DT');
    });

    it('formats large numbers exactly without IEEE 754 precision drift', () => {
      const largeDecimal = MoneyDecimal.fromString('1234567890123456.78');
      expect(service.formatInCurrency(largeDecimal, 'EUR')).toBe('1 234 567 890 123 456,78 €');
    });

    it('formats negative amounts correctly across locales (fr-TN, fr-FR, en-US)', () => {
      // fr-TN (TND: 3 decimals, comma separator, DT symbol)
      expect(service.formatInCurrency(-15.5, 'TND')).toBe('-15,500 DT');
      expect(service.formatInCurrency(MoneyDecimal.fromString('-15.5'), 'TND')).toBe('-15,500 DT');

      // fr-FR (EUR: 2 decimals, comma separator, € symbol)
      expect(service.formatInCurrency(-15.5, 'EUR')).toBe('-15,50 €');
      expect(service.formatInCurrency(MoneyDecimal.fromString('-15.5'), 'EUR')).toBe('-15,50 €');

      // en-US (USD: 2 decimals, dot separator, $ symbol)
      expect(service.formatInCurrency(-15.5, 'USD')).toBe('-15.50 $');
      expect(service.formatInCurrency(MoneyDecimal.fromString('-15.5'), 'USD')).toBe('-15.50 $');
      expect(service.formatInCurrency(MoneyDecimal.fromString('1234.56'), 'USD')).toBe('1,234.56 $');
    });
  });
});
