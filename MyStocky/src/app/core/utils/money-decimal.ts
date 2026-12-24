/**
 * Rounding mode for explicit conversions.
 * - UNNECESSARY: Asserts that rounding is not required (exact). Throws InexactDivisionError or ExcessScaleError if remainder exists.
 * - HALF_UP: Standard financial half-up rounding (>= 0.5 rounds away from zero).
 */
export type RoundingMode = 'UNNECESSARY' | 'HALF_UP';

export class InexactDivisionError extends Error {
  readonly code = 'INEXACT_DIVISION';
  constructor(message = 'Division is not exact; explicit rounding mode and target scale required') {
    super(message);
    this.name = 'InexactDivisionError';
  }
}

export class ExcessScaleError extends Error {
  readonly code = 'EXCESS_SCALE';
  constructor(public readonly actualScale: number, public readonly maxScale: number) {
    super(`Decimal scale (${actualScale}) exceeds maximum allowed scale (${maxScale}) without explicit rounding`);
    this.name = 'ExcessScaleError';
  }
}

export class InvalidDecimalFormatError extends Error {
  readonly code = 'INVALID_FORMAT';
  constructor(public readonly rawInput: string, message = `Invalid decimal format: "${rawInput}"`) {
    super(message);
    this.name = 'InvalidDecimalFormatError';
  }
}

/**
 * Calculates Greatest Common Divisor for non-negative BigInts.
 */
function gcd(a: bigint, b: bigint): bigint {
  while (b !== 0n) {
    const t = b;
    b = a % b;
    a = t;
  }
  return a;
}

/**
 * Exact fixed-point decimal arithmetic backed by arbitrary-precision BigInt.
 * Eliminates all binary floating-point drift (IEEE 754).
 * Immutable.
 */
export class MoneyDecimal {
  public static readonly ZERO = new MoneyDecimal(0n, 0);
  public static readonly ONE = new MoneyDecimal(1n, 0);

  /** Maximum supported scale to prevent unbounded memory allocation */
  public static readonly MAX_SCALE = 20;

  /**
   * Unscaled integer value (e.g. 10001n for 10.001 with scale 3).
   */
  readonly unscaled: bigint;

  /**
   * Number of fractional decimal digits (non-negative integer).
   */
  readonly scale: number;

  constructor(unscaled: bigint, scale: number) {
    if (scale < 0 || !Number.isInteger(scale)) {
      throw new Error(`Scale must be a non-negative integer, got: ${scale}`);
    }
    if (scale > MoneyDecimal.MAX_SCALE) {
      throw new ExcessScaleError(scale, MoneyDecimal.MAX_SCALE);
    }
    this.unscaled = unscaled;
    this.scale = scale;
    Object.freeze(this);
  }

  /**
   * Parses a decimal string exactly.
   * Rejects:
   * - Whitespace-only or empty strings
   * - Scientific notation (e.g. 1e5, 1E-3)
   * - NaN / Infinity
   * - Characters other than optional leading sign, digits, and a single decimal point
   * - Decimals exceeding maxScale if maxScale is provided (strict rejection, no silent rounding).
   */
  public static fromString(raw: string, maxScale?: number): MoneyDecimal {
    if (raw == null) {
      throw new InvalidDecimalFormatError(String(raw), 'Input cannot be null or undefined');
    }
    const trimmed = raw.trim();
    if (!trimmed) {
      throw new InvalidDecimalFormatError(raw, 'Input cannot be empty');
    }

    // Prohibit scientific notation and invalid characters
    if (!/^[+-]?(?:\d+\.?\d*|\.\d+)$/.test(trimmed)) {
      throw new InvalidDecimalFormatError(raw);
    }

    const isNegative = trimmed.startsWith('-');
    const withoutSign = (trimmed.startsWith('-') || trimmed.startsWith('+'))
      ? trimmed.slice(1)
      : trimmed;

    const dotIndex = withoutSign.indexOf('.');
    let integerPart: string;
    let fractionPart: string;

    if (dotIndex === -1) {
      integerPart = withoutSign;
      fractionPart = '';
    } else {
      integerPart = withoutSign.slice(0, dotIndex);
      fractionPart = withoutSign.slice(dotIndex + 1);
    }

    // Normalize empty integer part (e.g. ".5" -> "0.5")
    if (!integerPart) integerPart = '0';

    const actualScale = fractionPart.length;

    if (maxScale != null && actualScale > maxScale) {
      throw new ExcessScaleError(actualScale, maxScale);
    }

    const combinedStr = integerPart + fractionPart;
    const absUnscaled = BigInt(combinedStr);
    const unscaled = isNegative ? -absUnscaled : absUnscaled;

    return new MoneyDecimal(unscaled, actualScale);
  }

  /**
   * Approximative bridge from JavaScript IEEE 754 number.
   *
   * WARNING: JavaScript `number` values suffer from binary floating-point representation
   * errors (e.g. 0.1 + 0.2 === 0.30000000000000004).
   * This method is strictly intended as a migration/interop bridge for legacy numerical inputs.
   * For canonical monetary ingestion, always parse from exact string via `fromString()`.
   */
  public static fromNumber(value: number, maxScale?: number): MoneyDecimal {
    if (!Number.isFinite(value)) {
      throw new InvalidDecimalFormatError(String(value), 'Number must be a finite numeric value');
    }
    return MoneyDecimal.fromString(value.toString(), maxScale);
  }

  // ─── Query methods ──────────────────────────────────────────

  public isZero(): boolean {
    return this.unscaled === 0n;
  }

  public isNegative(): boolean {
    return this.unscaled < 0n;
  }

  public isPositive(): boolean {
    return this.unscaled > 0n;
  }

  public abs(): MoneyDecimal {
    return this.unscaled < 0n ? new MoneyDecimal(-this.unscaled, this.scale) : this;
  }

  public negate(): MoneyDecimal {
    return new MoneyDecimal(-this.unscaled, this.scale);
  }

  // ─── Comparisons ────────────────────────────────────────────

  public compareTo(other: MoneyDecimal): number {
    const diffScale = this.scale - other.scale;
    if (diffScale === 0) {
      if (this.unscaled < other.unscaled) return -1;
      if (this.unscaled > other.unscaled) return 1;
      return 0;
    }
    if (diffScale > 0) {
      const scaledOther = other.unscaled * (10n ** BigInt(diffScale));
      if (this.unscaled < scaledOther) return -1;
      if (this.unscaled > scaledOther) return 1;
      return 0;
    } else {
      const scaledThis = this.unscaled * (10n ** BigInt(-diffScale));
      if (scaledThis < other.unscaled) return -1;
      if (scaledThis > other.unscaled) return 1;
      return 0;
    }
  }

  public equals(other: MoneyDecimal | null | undefined): boolean {
    if (other == null) return false;
    return this.compareTo(other) === 0;
  }

  public lt(other: MoneyDecimal): boolean {
    return this.compareTo(other) < 0;
  }

  public lte(other: MoneyDecimal): boolean {
    return this.compareTo(other) <= 0;
  }

  public gt(other: MoneyDecimal): boolean {
    return this.compareTo(other) > 0;
  }

  public gte(other: MoneyDecimal): boolean {
    return this.compareTo(other) >= 0;
  }

  // ─── Exact Arithmetic ───────────────────────────────────────

  /**
   * Exact addition: scales aligned, exact result.
   */
  public add(other: MoneyDecimal): MoneyDecimal {
    const maxScale = Math.max(this.scale, other.scale);
    const a = this.toScaleUnscaled(maxScale);
    const b = other.toScaleUnscaled(maxScale);
    return new MoneyDecimal(a + b, maxScale);
  }

  /**
   * Exact subtraction: scales aligned, exact result.
   */
  public subtract(other: MoneyDecimal): MoneyDecimal {
    const maxScale = Math.max(this.scale, other.scale);
    const a = this.toScaleUnscaled(maxScale);
    const b = other.toScaleUnscaled(maxScale);
    return new MoneyDecimal(a - b, maxScale);
  }

  /**
   * Exact multiplication: scales sum, exact result.
   */
  public multiply(other: MoneyDecimal): MoneyDecimal {
    return new MoneyDecimal(this.unscaled * other.unscaled, this.scale + other.scale);
  }

  /**
   * Division with explicit target scale and rounding rule.
   * If rounding === 'UNNECESSARY', throws InexactDivisionError if remainder is non-zero.
   * If rounding === 'HALF_UP', performs deterministic half-up rounding.
   */
  public divide(other: MoneyDecimal, targetScale: number, rounding: RoundingMode = 'HALF_UP'): MoneyDecimal {
    if (other.isZero()) {
      throw new Error('Division by zero');
    }
    if (targetScale < 0 || !Number.isInteger(targetScale)) {
      throw new Error(`Target scale must be a non-negative integer, got: ${targetScale}`);
    }
    if (targetScale > MoneyDecimal.MAX_SCALE) {
      throw new ExcessScaleError(targetScale, MoneyDecimal.MAX_SCALE);
    }

    const powerShift = targetScale + other.scale - this.scale;
    let numerator: bigint;
    let denominator = other.unscaled;

    if (powerShift >= 0) {
      numerator = this.unscaled * (10n ** BigInt(powerShift));
    } else {
      numerator = this.unscaled;
      denominator = denominator * (10n ** BigInt(-powerShift));
    }

    // Normalize signs so denominator is positive
    if (denominator < 0n) {
      numerator = -numerator;
      denominator = -denominator;
    }

    const quotient = numerator / denominator;
    const remainder = numerator % denominator;

    if (remainder === 0n) {
      return new MoneyDecimal(quotient, targetScale);
    }

    if (rounding === 'UNNECESSARY') {
      throw new InexactDivisionError(`Inexact division: ${this.toString()} / ${other.toString()} produces a remainder`);
    }

    // HALF_UP rounding
    const absRemainder = remainder < 0n ? -remainder : remainder;
    const doubleRemainder = absRemainder * 2n;

    if (doubleRemainder >= denominator) {
      const roundedQuotient = numerator >= 0n ? quotient + 1n : quotient - 1n;
      return new MoneyDecimal(roundedQuotient, targetScale);
    }

    return new MoneyDecimal(quotient, targetScale);
  }

  /**
   * Mathematically exact decimal division without arbitrary target scale.
   * Verifies if the rational fraction terminates in base 10 (prime factors of reduced denominator in {2, 5}).
   * If exact, returns the exact quotient at its natural scale.
   * If non-terminating (periodic fraction, e.g. 10 / 3 or 10 / 1.19), throws InexactDivisionError.
   */
  public divideExact(other: MoneyDecimal): MoneyDecimal {
    if (other.isZero()) {
      throw new Error('Division by zero');
    }
    if (this.unscaled === 0n) {
      return MoneyDecimal.ZERO;
    }

    let num = this.unscaled;
    let den = other.unscaled;
    if (den < 0n) {
      num = -num;
      den = -den;
    }

    // Incorporate scales: (this / 10^this.scale) / (other / 10^other.scale) = (this * 10^other.scale) / (other * 10^this.scale)
    const power = other.scale - this.scale;
    if (power > 0) {
      num = num * (10n ** BigInt(power));
    } else if (power < 0) {
      den = den * (10n ** BigInt(-power));
    }

    // Reduce by GCD
    const g = gcd(num < 0n ? -num : num, den);
    num = num / g;
    den = den / g;

    // Check if reduced denominator has only prime factors 2 and 5
    let d = den;
    let twos = 0;
    while (d % 2n === 0n) {
      d = d / 2n;
      twos++;
    }
    let fives = 0;
    while (d % 5n === 0n) {
      d = d / 5n;
      fives++;
    }

    if (d !== 1n) {
      throw new InexactDivisionError(
        `Inexact division: ${this.toString()} / ${other.toString()} produces a non-terminating periodic fraction`
      );
    }

    const neededScale = Math.max(twos, fives);
    const factor = (2n ** BigInt(neededScale - twos)) * (5n ** BigInt(neededScale - fives));
    const finalNumerator = num * factor;

    return new MoneyDecimal(finalNumerator, neededScale);
  }

  /**
   * Rescales this decimal to targetScale.
   * If targetScale < this.scale:
   * - If rounding === 'UNNECESSARY', throws ExcessScaleError if truncated digits are non-zero.
   * - If rounding === 'HALF_UP', rounds half up.
   */
  public rescale(targetScale: number, rounding: RoundingMode = 'UNNECESSARY'): MoneyDecimal {
    if (targetScale < 0 || !Number.isInteger(targetScale)) {
      throw new Error(`Target scale must be a non-negative integer, got: ${targetScale}`);
    }
    if (targetScale > MoneyDecimal.MAX_SCALE) {
      throw new ExcessScaleError(targetScale, MoneyDecimal.MAX_SCALE);
    }
    if (targetScale === this.scale) return this;
    if (targetScale > this.scale) {
      const factor = 10n ** BigInt(targetScale - this.scale);
      return new MoneyDecimal(this.unscaled * factor, targetScale);
    }

    // Truncating scale
    const dropDigits = this.scale - targetScale;
    const factor = 10n ** BigInt(dropDigits);
    const quotient = this.unscaled / factor;
    const remainder = this.unscaled % factor;

    if (remainder === 0n) {
      return new MoneyDecimal(quotient, targetScale);
    }

    if (rounding === 'UNNECESSARY') {
      throw new ExcessScaleError(this.scale, targetScale);
    }

    // HALF_UP
    const absRemainder = remainder < 0n ? -remainder : remainder;
    const doubleRemainder = absRemainder * 2n;

    if (doubleRemainder >= factor) {
      const roundedQuotient = this.unscaled >= 0n ? quotient + 1n : quotient - 1n;
      return new MoneyDecimal(roundedQuotient, targetScale);
    }

    return new MoneyDecimal(quotient, targetScale);
  }

  // ─── Formatting & Output ────────────────────────────────────

  /**
   * Exact string representation (no scientific notation, no float conversion).
   */
  public toString(): string {
    const isNeg = this.unscaled < 0n;
    const absVal = isNeg ? -this.unscaled : this.unscaled;
    const absStr = absVal.toString();

    let formatted: string;
    if (this.scale === 0) {
      formatted = absStr;
    } else if (absStr.length <= this.scale) {
      const leadingZeros = '0'.repeat(this.scale - absStr.length);
      formatted = `0.${leadingZeros}${absStr}`;
    } else {
      const splitIndex = absStr.length - this.scale;
      formatted = `${absStr.slice(0, splitIndex)}.${absStr.slice(splitIndex)}`;
    }

    return isNeg ? `-${formatted}` : formatted;
  }

  /**
   * Approximate projection into JavaScript IEEE 754 double precision.
   *
   * WARNING: THIS IS NOT AN EXACT MONETARY CONVERSION.
   * Values converted to JavaScript `number` may suffer from binary floating-point rounding
   * or lose precision if exceeding Number.MAX_SAFE_INTEGER (9,007,199,254,740,991).
   * Strictly use `toString()` or `MoneyDecimal` operations for exact financial processing.
   */
  public toNumber(): number {
    return Number(this.toString());
  }

  /**
   * Formats with fixed decimal digits.
   */
  public toFixed(targetScale: number, rounding: RoundingMode = 'HALF_UP'): string {
    return this.rescale(targetScale, rounding).toString();
  }

  // ─── Private Helpers ────────────────────────────────────────

  private toScaleUnscaled(targetScale: number): bigint {
    if (targetScale === this.scale) return this.unscaled;
    if (targetScale > this.scale) {
      return this.unscaled * (10n ** BigInt(targetScale - this.scale));
    }
    throw new Error('Cannot reduce scale without explicit rounding mode');
  }
}
