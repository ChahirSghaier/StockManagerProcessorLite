import { Injectable } from '@angular/core';
import { MoneyDecimal, RoundingMode } from '../../utils/money-decimal';

export class InvalidTaxRateError extends Error {
  readonly code = 'INVALID_TAX_RATE';
  constructor(message = 'Tax rate is invalid or negative') {
    super(message);
    this.name = 'InvalidTaxRateError';
  }
}

export interface FiscalProjectionOptions {
  /** Target scale for the resulting amount. If omitted, exact precision is preserved. */
  targetScale?: number;
  /**
   * Explicit rounding mode when rescaling or dividing.
   * If omitted, defaults strictly to 'UNNECESSARY' (asserts exact conversion).
   * Any truncation or non-terminating division without explicit 'HALF_UP' will throw an error.
   */
  rounding?: RoundingMode;
}

@Injectable({ providedIn: 'root' })
export class VatService {

  // ─── Exact Money v2 API (Decimal & Strict Fiscal Context) ────

  /**
   * Projects Purchase TTC from reference Purchase HT:
   * TTC = HT * (1 + rate)
   *
   * Invariants:
   * - Absent amount (null/undefined) returns null.
   * - Fiscal rate context is validated BEFORE checking for a zero amount.
   * - Absent rate (null/undefined) returns null (never assumed to be 0%).
   * - Invalid / negative rate throws InvalidTaxRateError (even if amount is zero).
   * - Valid 0% rate returns purchaseHT unmodified.
   * - No unratified rounding: exact product scale is preserved unless targetScale is explicitly requested.
   * - If targetScale is requested without explicit rounding mode, 'UNNECESSARY' is enforced.
   *   Any truncation of non-zero fractional digits throws ExcessScaleError.
   * - Reference amount is immutable.
   */
  projectPurchaseTTC(
    purchaseHT: MoneyDecimal | null | undefined,
    rateDecimal: MoneyDecimal | number | null | undefined,
    options?: FiscalProjectionOptions
  ): MoneyDecimal | null {
    // 1. If amount is absent, result is absent
    if (purchaseHT == null) return null;

    // 2. Validate fiscal context strictly BEFORE any zero-amount shortcut
    const rate = this.validateAndExtractRate(rateDecimal);
    if (rate == null) {
      // Rate is unavailable/absent: fiscal projection cannot be performed
      return null;
    }

    // 3. Amount is zero with a valid fiscal context
    if (purchaseHT.isZero()) {
      return options?.targetScale != null
        ? MoneyDecimal.ZERO.rescale(options.targetScale, options.rounding ?? 'UNNECESSARY')
        : MoneyDecimal.ZERO;
    }

    // 4. Valid 0% rate: TTC = HT exactly
    if (rate.isZero()) {
      return options?.targetScale != null
        ? purchaseHT.rescale(options.targetScale, options.rounding ?? 'UNNECESSARY')
        : purchaseHT;
    }

    // 5. Positive tax rate: exact multiplication (scale = scale(HT) + scale(rate))
    const multiplier = MoneyDecimal.ONE.add(rate);
    const exactProduct = purchaseHT.multiply(multiplier);

    // 6. Apply scale only if explicitly requested. Rounding must be explicitly authorized; defaults to UNNECESSARY.
    if (options?.targetScale != null) {
      const rounding = options.rounding ?? 'UNNECESSARY';
      return exactProduct.rescale(options.targetScale, rounding);
    }
    return exactProduct;
  }

  /**
   * Projects Sale HT from reference Sale TTC:
   * HT = TTC / (1 + rate)
   *
   * Invariants:
   * - Absent amount (null/undefined) returns null.
   * - Fiscal rate context is validated BEFORE checking for a zero amount.
   * - Absent rate (null/undefined) returns null (never assumed to be 0%).
   * - Invalid / negative rate throws InvalidTaxRateError (even if amount is zero).
   * - Valid 0% rate returns saleTTC unmodified.
   * - If targetScale is omitted: calls divideExact(). Throws InexactDivisionError for periodic fractions.
   * - If targetScale is specified without rounding mode: enforces 'UNNECESSARY'. Throws if remainder exists.
   *   No silent or unratified rounding is ever performed.
   * - Reference amount is immutable.
   */
  projectSaleHT(
    saleTTC: MoneyDecimal | null | undefined,
    rateDecimal: MoneyDecimal | number | null | undefined,
    options?: FiscalProjectionOptions
  ): MoneyDecimal | null {
    // 1. If amount is absent, result is absent
    if (saleTTC == null) return null;

    // 2. Validate fiscal context strictly BEFORE any zero-amount shortcut
    const rate = this.validateAndExtractRate(rateDecimal);
    if (rate == null) {
      // Rate is unavailable/absent: fiscal projection cannot be performed
      return null;
    }

    // 3. Amount is zero with a valid fiscal context
    if (saleTTC.isZero()) {
      return options?.targetScale != null
        ? MoneyDecimal.ZERO.rescale(options.targetScale, options.rounding ?? 'UNNECESSARY')
        : MoneyDecimal.ZERO;
    }

    // 4. Valid 0% rate: HT = TTC exactly
    if (rate.isZero()) {
      return options?.targetScale != null
        ? saleTTC.rescale(options.targetScale, options.rounding ?? 'UNNECESSARY')
        : saleTTC;
    }

    // 5. Positive tax rate: divisor = 1 + rate
    const divisor = MoneyDecimal.ONE.add(rate);

    // 6. If targetScale is specified, enforce explicit rounding (defaults strictly to UNNECESSARY)
    if (options?.targetScale != null) {
      const rounding = options.rounding ?? 'UNNECESSARY';
      return saleTTC.divide(divisor, options.targetScale, rounding);
    }

    // 7. If no scale is specified, require mathematically exact division (or throw InexactDivisionError)
    return saleTTC.divideExact(divisor);
  }

  /**
   * Computes direct commercial margin HT:
   * Marge HT = Vente HT (projeté ou référence) - Achat HT (référence)
   * Returns null if either amount is absent.
   */
  computeDirectMarginHT(
    saleHT: MoneyDecimal | null | undefined,
    purchaseHT: MoneyDecimal | null | undefined
  ): MoneyDecimal | null {
    if (saleHT == null || purchaseHT == null) return null;
    return saleHT.subtract(purchaseHT);
  }

  /**
   * Computes commercial margin percentage:
   * Marge % = (Marge HT / Achat HT) * 100
   * Returns null if purchaseHT is absent or <= 0.
   * Defaults rounding strictly to 'UNNECESSARY' unless explicitly authorized.
   */
  computeDirectMarginPercent(
    saleHT: MoneyDecimal | null | undefined,
    purchaseHT: MoneyDecimal | null | undefined,
    options?: FiscalProjectionOptions
  ): MoneyDecimal | null {
    if (saleHT == null || purchaseHT == null || purchaseHT.isZero() || purchaseHT.isNegative()) {
      return null;
    }
    const margin = saleHT.subtract(purchaseHT);
    const hundred = MoneyDecimal.fromString('100');
    const marginTimesHundred = margin.multiply(hundred);

    const targetScale = options?.targetScale ?? 2;
    const rounding = options?.rounding ?? 'UNNECESSARY';
    return marginTimesHundred.divide(purchaseHT, targetScale, rounding);
  }

  // ─── Strict Legacy API (Byte-for-byte Historical Implementation) ─
  // Preserved exactly as originally written in SMP Lite to guarantee 100% bug-for-bug non-regression.

  toHT(ttc: number, rate: number): number {
    if (!ttc || !rate) return 0;
    return ttc / (1 + rate);
  }

  toTTC(ht: number, rate: number): number {
    if (!ht || !rate) return 0;
    return ht * (1 + rate);
  }

  getVAT(ttc: number, rate: number): number {
    if (!ttc || !rate) return 0;
    return ttc - this.toHT(ttc, rate);
  }

  computeMargin(saleTTC: number, purchaseTTC: number, rate: number): number {
    if (!saleTTC || !purchaseTTC || !rate) return 0;
    const saleHT = this.toHT(saleTTC, rate);
    const purchaseHT = this.toHT(purchaseTTC, rate);
    return saleHT - purchaseHT;
  }

  computeMarginPercent(saleTTC: number, purchaseTTC: number, rate: number): number {
    const margin = this.computeMargin(saleTTC, purchaseTTC, rate);
    const purchaseHT = this.toHT(purchaseTTC, rate);
    if (!purchaseHT) return 0;
    return (margin / purchaseHT) * 100;
  }

  // ─── Private Helpers ────────────────────────────────────────

  private validateAndExtractRate(rateDecimal: MoneyDecimal | number | null | undefined): MoneyDecimal | null {
    if (rateDecimal == null) return null;

    let rate: MoneyDecimal;
    if (rateDecimal instanceof MoneyDecimal) {
      rate = rateDecimal;
    } else if (typeof rateDecimal === 'number') {
      if (!Number.isFinite(rateDecimal)) {
        throw new InvalidTaxRateError(`Tax rate must be a finite number, got: ${rateDecimal}`);
      }
      rate = MoneyDecimal.fromNumber(rateDecimal);
    } else {
      throw new InvalidTaxRateError(`Unexpected tax rate format: ${String(rateDecimal)}`);
    }

    if (rate.isNegative()) {
      throw new InvalidTaxRateError(`Tax rate cannot be negative, got: ${rate.toString()}`);
    }

    return rate;
  }
}
