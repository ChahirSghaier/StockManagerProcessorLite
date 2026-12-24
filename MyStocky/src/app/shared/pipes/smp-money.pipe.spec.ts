import { TestBed } from '@angular/core/testing';
import { SmpMoneyPipe } from './smp-money.pipe';
import { CurrencyService } from '../../core/services/currency.service';
import { LocalConfigService } from '../../core/services/local-config.service';
import { MoneyDecimal } from '../../core/utils/money-decimal';
import {
  absentMoney,
  zeroMoney,
  qualifiedMoney,
  legacyUnknownMoney,
} from '../../core/models/money.model';

describe('SmpMoneyPipe', () => {
  let pipe: SmpMoneyPipe;
  let activeConfig: { currency?: string } | null;

  beforeEach(() => {
    activeConfig = { currency: 'TND' };
    TestBed.configureTestingModule({
      providers: [
        CurrencyService,
        SmpMoneyPipe,
        { provide: LocalConfigService, useValue: { config: () => activeConfig } },
      ],
    });
    pipe = TestBed.inject(SmpMoneyPipe);
  });

  describe('Null / Absent handling', () => {
    it('returns default placeholder for null, undefined, empty string or NaN', () => {
      expect(pipe.transform(null)).toBe('—');
      expect(pipe.transform(undefined)).toBe('—');
      expect(pipe.transform('')).toBe('—');
      expect(pipe.transform(NaN)).toBe('—');
      expect(pipe.transform(Infinity)).toBe('—');
    });

    it('respects custom emptyLabel option', () => {
      expect(pipe.transform(null, { emptyLabel: 'N/A' })).toBe('N/A');
      expect(pipe.transform(undefined, 'TND', { emptyLabel: 'Non défini' })).toBe('Non défini');
    });

    it('returns placeholder for ABSENT MoneyAmount', () => {
      const absent = absentMoney('TND', 'HT');
      expect(pipe.transform(absent)).toBe('—');
      expect(pipe.transform(absent, { emptyLabel: 'Vide' })).toBe('Vide');
    });
  });

  describe('MoneyAmount Domain Object', () => {
    it('formats CONFIGURED_ZERO with full currency scale', () => {
      const zero = zeroMoney('TND', 'HT');
      expect(pipe.transform(zero)).toBe('0,000 DT');
    });

    it('formats QUALIFIED amount with attached currency', () => {
      const amount = qualifiedMoney(MoneyDecimal.fromString('125.750'), 'TND', 'TTC');
      expect(pipe.transform(amount)).toBe('125,750 DT');
    });

    it('appends tax basis when showTaxBasis is true for qualified money', () => {
      const amountHT = qualifiedMoney(MoneyDecimal.fromString('100.000'), 'TND', 'HT');
      expect(pipe.transform(amountHT, { showTaxBasis: true })).toBe('100,000 DT HT');

      const amountTTC = qualifiedMoney(MoneyDecimal.fromString('119.000'), 'TND', 'TTC');
      expect(pipe.transform(amountTTC, { showTaxBasis: true })).toBe('119,000 DT TTC');
    });

    it('does not append tax basis for LEGACY_UNKNOWN even when requested', () => {
      const legacy = legacyUnknownMoney(MoneyDecimal.fromString('45.50'), 'EUR');
      expect(pipe.transform(legacy, { showTaxBasis: true })).toBe('45,50 €');
    });
  });

  describe('MoneyDecimal and Primitives', () => {
    it('formats MoneyDecimal with active company currency or override', () => {
      const dec = MoneyDecimal.fromString('25.5');
      expect(pipe.transform(MoneyDecimal.ZERO)).toBe('0,000 DT');
      expect(pipe.transform(dec)).toBe('25,500 DT');
      expect(pipe.transform(dec, 'EUR')).toBe('25,50 €');
      // Without explicit rounding: preserves exact decimal
      expect(pipe.transform(dec, 'XOF')).toBe('25,5 CFA');
      // With explicit rounding: rescales to currency target scale
      expect(pipe.transform(dec, 'XOF', { rounding: 'HALF_UP' })).toBe('26 CFA');
    });

    it('formats primitive number and numeric string', () => {
      expect(pipe.transform(10.5)).toBe('10,500 DT');
      expect(pipe.transform('10.5')).toBe('10,500 DT');
      expect(pipe.transform('10.5', 'EUR')).toBe('10,50 €');
    });

    it('formats API decimal strings exactly without converting them to JavaScript numbers', () => {
      expect(pipe.transform('10.001')).toBe('10,001 DT');
      expect(pipe.transform('9007199254740993.001')).toBe('9 007 199 254 740 993,001 DT');
    });
  });
});
