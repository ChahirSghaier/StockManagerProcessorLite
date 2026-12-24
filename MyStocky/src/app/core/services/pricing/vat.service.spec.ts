import { TestBed } from '@angular/core/testing';
import { VatService, InvalidTaxRateError } from './vat.service';
import { MoneyDecimal, InexactDivisionError, ExcessScaleError } from '../../utils/money-decimal';

describe('VatService (FE-1 Fiscal Projection & Compliance)', () => {
  let service: VatService;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [VatService] });
    service = TestBed.inject(VatService);
  });

  describe('Fiscal Rate Context Validation (Point 1 & Point 5)', () => {
    it('returns null when rate is absent (null/undefined), never assuming 0%', () => {
      const purchaseHT = MoneyDecimal.fromString('10.001');
      expect(service.projectPurchaseTTC(purchaseHT, null)).toBeNull();
      expect(service.projectPurchaseTTC(purchaseHT, undefined)).toBeNull();

      const saleTTC = MoneyDecimal.fromString('11.900');
      expect(service.projectSaleHT(saleTTC, null)).toBeNull();
      expect(service.projectSaleHT(saleTTC, undefined)).toBeNull();
    });

    it('rejects negative tax rate with InvalidTaxRateError', () => {
      const purchaseHT = MoneyDecimal.fromString('10.001');
      expect(() => service.projectPurchaseTTC(purchaseHT, -0.19)).toThrowError(InvalidTaxRateError);
      expect(() => service.projectPurchaseTTC(purchaseHT, MoneyDecimal.fromString('-0.05'))).toThrowError(InvalidTaxRateError);

      const saleTTC = MoneyDecimal.fromString('11.900');
      expect(() => service.projectSaleHT(saleTTC, -0.19)).toThrowError(InvalidTaxRateError);
      expect(() => service.projectSaleHT(saleTTC, MoneyDecimal.fromString('-0.05'))).toThrowError(InvalidTaxRateError);
    });

    it('validates fiscal context BEFORE any zero-amount shortcut (Rate validation on zero amount)', () => {
      const zero = MoneyDecimal.ZERO;

      // 1. Zero amount with ABSENT rate MUST return null (not zero!)
      expect(service.projectPurchaseTTC(zero, null)).toBeNull();
      expect(service.projectPurchaseTTC(zero, undefined)).toBeNull();
      expect(service.projectSaleHT(zero, null)).toBeNull();
      expect(service.projectSaleHT(zero, undefined)).toBeNull();

      // 2. Zero amount with NEGATIVE rate MUST throw InvalidTaxRateError
      expect(() => service.projectPurchaseTTC(zero, -0.19)).toThrowError(InvalidTaxRateError);
      expect(() => service.projectSaleHT(zero, -0.19)).toThrowError(InvalidTaxRateError);

      // 3. Zero amount with VALID 0% rate returns zero
      const ttcZero = service.projectPurchaseTTC(zero, MoneyDecimal.ZERO);
      expect(ttcZero).not.toBeNull();
      expect(ttcZero!.isZero()).toBeTrue();

      // 4. Zero amount with VALID positive rate returns zero
      const ttcPos = service.projectPurchaseTTC(zero, 0.19);
      expect(ttcPos).not.toBeNull();
      expect(ttcPos!.isZero()).toBeTrue();
    });

    it('distinguishes explicit 0% rate from unavailable rate', () => {
      const price = MoneyDecimal.fromString('10.000');
      const zeroRate = MoneyDecimal.ZERO;

      // Valid 0% rate returns identical amount
      const ttc = service.projectPurchaseTTC(price, zeroRate);
      expect(ttc).not.toBeNull();
      expect(ttc!.toString()).toBe('10.000');

      // Unavailable rate returns null
      expect(service.projectPurchaseTTC(price, null)).toBeNull();
    });
  });

  describe('Purchase HT -> TTC Projection & Strict Rounding Rules', () => {
    it('preserves exact multiplication scale when targetScale is omitted', () => {
      const purchaseHT = MoneyDecimal.fromString('10.001'); // scale 3
      const rate = MoneyDecimal.fromString('0.19');          // scale 2
      // 10.001 * 1.19 = 11.90119 (scale 5)
      const ttc = service.projectPurchaseTTC(purchaseHT, rate);
      expect(ttc).not.toBeNull();
      expect(ttc!.scale).toBe(5);
      expect(ttc!.toString()).toBe('11.90119');
    });

    it('throws ExcessScaleError when targetScale is specified WITHOUT explicit rounding mode if fractional digits would be truncated', () => {
      const purchaseHT = MoneyDecimal.fromString('10.001'); // scale 3
      const rate = MoneyDecimal.fromString('0.19');          // scale 2
      // Product is 11.90119 (scale 5). Requesting scale 3 without rounding must throw ExcessScaleError.
      expect(() => service.projectPurchaseTTC(purchaseHT, rate, { targetScale: 3 })).toThrowError(ExcessScaleError);
    });

    it('allows targetScale without rounding mode if trailing digits are exact zeros', () => {
      const purchaseHT = MoneyDecimal.fromString('10.000'); // scale 3
      const rate = MoneyDecimal.fromString('0.19');          // scale 2
      // 10.000 * 1.19 = 11.90000. Truncating trailing '00' to scale 3 is exact.
      const ttc = service.projectPurchaseTTC(purchaseHT, rate, { targetScale: 3 });
      expect(ttc!.toString()).toBe('11.900');
    });

    it('applies rounding only when explicit authorized rounding mode is provided', () => {
      const purchaseHT = MoneyDecimal.fromString('10.001');
      const rate = MoneyDecimal.fromString('0.19');
      const ttc = service.projectPurchaseTTC(purchaseHT, rate, { targetScale: 3, rounding: 'HALF_UP' });
      expect(ttc!.toString()).toBe('11.901');
    });

    it('returns null when purchase HT is absent', () => {
      expect(service.projectPurchaseTTC(null, 0.19)).toBeNull();
      expect(service.projectPurchaseTTC(undefined, 0.19)).toBeNull();
    });

    it('preserves immutability of reference purchase HT', () => {
      const purchaseHT = MoneyDecimal.fromString('10.001');
      service.projectPurchaseTTC(purchaseHT, 0.19, { targetScale: 3, rounding: 'HALF_UP' });
      expect(purchaseHT.toString()).toBe('10.001');
    });
  });

  describe('Sale TTC -> HT Projection & Strict Rounding Rules', () => {
    it('divides terminating decimal exactly when targetScale is omitted', () => {
      const saleTTC = MoneyDecimal.fromString('11.90'); // 11.90 / 1.19 = 10
      const rate = MoneyDecimal.fromString('0.19');
      const ht = service.projectSaleHT(saleTTC, rate);
      expect(ht).not.toBeNull();
      expect(ht!.toString()).toBe('10');
    });

    it('throws InexactDivisionError for periodic fraction when targetScale is omitted (No silent rounding)', () => {
      const saleTTC = MoneyDecimal.fromString('10.00'); // 10 / 1.19 is non-terminating
      const rate = MoneyDecimal.fromString('0.19');
      expect(() => service.projectSaleHT(saleTTC, rate)).toThrowError(InexactDivisionError);
    });

    it('throws InexactDivisionError when targetScale is provided WITHOUT explicit rounding mode for periodic fraction', () => {
      const saleTTC = MoneyDecimal.fromString('10.00');
      const rate = MoneyDecimal.fromString('0.19');
      // No rounding provided -> defaults strictly to UNNECESSARY -> must throw
      expect(() => service.projectSaleHT(saleTTC, rate, { targetScale: 6 })).toThrowError(InexactDivisionError);
    });

    it('divides periodic fraction when explicit targetScale and HALF_UP rounding are provided', () => {
      const saleTTC = MoneyDecimal.fromString('10.00');
      const rate = MoneyDecimal.fromString('0.19');
      const ht = service.projectSaleHT(saleTTC, rate, { targetScale: 6, rounding: 'HALF_UP' });
      expect(ht!.toString()).toBe('8.403361');
    });

    it('returns null when sale TTC is absent', () => {
      expect(service.projectSaleHT(null, 0.19)).toBeNull();
      expect(service.projectSaleHT(undefined, 0.19)).toBeNull();
    });

    it('preserves immutability of reference sale TTC', () => {
      const saleTTC = MoneyDecimal.fromString('20.000');
      service.projectSaleHT(saleTTC, 0.19, { targetScale: 3, rounding: 'HALF_UP' });
      expect(saleTTC.toString()).toBe('20.000');
    });
  });

  describe('Direct Margin HT & Percentage', () => {
    it('computes exact margin HT (Vente HT - Achat HT)', () => {
      const saleHT = MoneyDecimal.fromString('20.000');
      const purchaseHT = MoneyDecimal.fromString('12.500');
      const margin = service.computeDirectMarginHT(saleHT, purchaseHT);
      expect(margin!.toString()).toBe('7.500');
    });

    it('returns null margin if either amount is absent', () => {
      const val = MoneyDecimal.fromString('10.000');
      expect(service.computeDirectMarginHT(null, val)).toBeNull();
      expect(service.computeDirectMarginHT(val, null)).toBeNull();
    });

    it('computes exact margin percentage when division is terminating', () => {
      const saleHT = MoneyDecimal.fromString('150.00');
      const purchaseHT = MoneyDecimal.fromString('100.00');
      // margin = 50, percent = (50 / 100) * 100 = 50.00 (exact terminating)
      const pct = service.computeDirectMarginPercent(saleHT, purchaseHT, { targetScale: 2 });
      expect(pct!.toString()).toBe('50.00');
    });

    it('throws InexactDivisionError when margin percent is periodic and rounding mode is omitted', () => {
      const saleHT = MoneyDecimal.fromString('110.00');
      const purchaseHT = MoneyDecimal.fromString('30.00');
      // margin = 80, percent = (80 * 100) / 30 = 266.666... (periodic fraction)
      // Without rounding mode -> defaults to UNNECESSARY -> must throw
      expect(() => service.computeDirectMarginPercent(saleHT, purchaseHT, { targetScale: 2 })).toThrowError(InexactDivisionError);
    });

    it('computes margin percentage with explicit HALF_UP rounding for periodic fractions', () => {
      const saleHT = MoneyDecimal.fromString('110.00');
      const purchaseHT = MoneyDecimal.fromString('30.00');
      const pct = service.computeDirectMarginPercent(saleHT, purchaseHT, { targetScale: 2, rounding: 'HALF_UP' });
      expect(pct!.toString()).toBe('266.67');
    });

    it('returns null percentage when purchase HT is zero or negative', () => {
      const saleHT = MoneyDecimal.fromString('150.00');
      expect(service.computeDirectMarginPercent(saleHT, MoneyDecimal.ZERO)).toBeNull();
    });
  });

  describe('Characterization Tests: Legacy vs Money v2 Semantics (Point 3)', () => {
    it('Scenario 1: Taux de TVA nul (0%)', () => {
      // Legacy HISTORICAL BEHAVIOR: returns 0 because `if (!ttc || !rate) return 0` conflates 0 with falsy!
      expect(service.toHT(100, 0)).toBe(0);
      expect(service.toTTC(100, 0)).toBe(0);

      // Money v2 RECTIFICATION: explicitly recognizes 0% as a valid tax exemption and preserves amount
      const val = MoneyDecimal.fromString('100.000');
      expect(service.projectSaleHT(val, 0)!.toString()).toBe('100.000');
      expect(service.projectPurchaseTTC(val, 0)!.toString()).toBe('100.000');
    });

    it('Scenario 2: Taux de TVA positif standard (19%)', () => {
      // Legacy: float division / multiplication
      expect(service.toHT(119, 0.19)).toBeCloseTo(100, 4);
      expect(service.toTTC(100, 0.19)).toBeCloseTo(119, 4);

      // Money v2: exact BigInt arithmetic
      const ttc = MoneyDecimal.fromString('119.00');
      const ht = MoneyDecimal.fromString('100.00');
      expect(service.projectSaleHT(ttc, 0.19)!.toString()).toBe('100');
      expect(service.projectPurchaseTTC(ht, 0.19, { targetScale: 2, rounding: 'HALF_UP' })!.toString()).toBe('119.00');
    });

    it('Scenario 3: Taux de TVA négatif (-0.19)', () => {
      // Legacy HISTORICAL BEHAVIOR: -0.19 is truthy, so it computes 100 / (1 - 0.19) = 123.45679!
      expect(service.toHT(100, -0.19)).toBeCloseTo(123.45679, 4);
      expect(service.toTTC(100, -0.19)).toBeCloseTo(81, 4);

      // Money v2 RECTIFICATION: strictly rejects invalid rate with InvalidTaxRateError
      const val = MoneyDecimal.fromString('100');
      expect(() => service.projectSaleHT(val, -0.19)).toThrowError(InvalidTaxRateError);
      expect(() => service.projectPurchaseTTC(val, -0.19)).toThrowError(InvalidTaxRateError);
    });

    it('Scenario 4: Montant zéro avec différents taux', () => {
      // Legacy: returns 0 regardless of rate
      expect(service.toHT(0, 0.19)).toBe(0);
      expect(service.toHT(0, -0.19)).toBe(0);

      // Money v2: validates rate before zero return
      const zero = MoneyDecimal.ZERO;
      expect(service.projectSaleHT(zero, 0.19)!.isZero()).toBeTrue();
      expect(() => service.projectSaleHT(zero, -0.19)).toThrowError(InvalidTaxRateError);
      expect(service.projectSaleHT(zero, null)).toBeNull();
    });

    it('Scenario 5: Fractions décimales périodiques (10 / 1.19)', () => {
      // Legacy: produces binary IEEE 754 float drift
      const legacyResult = service.toHT(10, 0.19);
      expect(legacyResult).toBe(8.403361344537815);

      // Money v2: rejects unratified silent rounding without options
      const dec10 = MoneyDecimal.fromString('10.00');
      expect(() => service.projectSaleHT(dec10, 0.19)).toThrowError(InexactDivisionError);

      // Money v2 with explicit authorized options: computes deterministic half-up rounding
      const explicit = service.projectSaleHT(dec10, 0.19, { targetScale: 6, rounding: 'HALF_UP' });
      expect(explicit!.toString()).toBe('8.403361');
    });

    it('Scenario 6: Entrées limites et falsy', () => {
      // Legacy: returns 0 on falsy inputs
      expect(service.toHT(0, 0)).toBe(0);
      expect(service.getVAT(0, 0.19)).toBe(0);

      // Money v2: strictly preserves absent as null
      expect(service.projectSaleHT(null, 0.19)).toBeNull();
      expect(service.projectPurchaseTTC(null, 0.19)).toBeNull();
    });
  });
});
