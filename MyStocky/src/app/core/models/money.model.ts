import { MoneyDecimal } from '../utils/money-decimal';

/**
 * Tax basis qualification according to ADR-010 Money v2.
 * - HT: Duty-free reference amount (Achat HT de référence, Tarifs unitaires achat HT).
 * - TTC: Tax-inclusive reference amount (Vente TTC de référence, Tarifs unitaires vente TTC).
 * - LEGACY_UNKNOWN: Historical price whose tax basis was not explicitly recorded.
 */
export type TaxBasis = 'HT' | 'TTC' | 'LEGACY_UNKNOWN';

/**
 * Lifecycle and configuration state of a monetary amount.
 * - ABSENT: Tariff is not configured (null/undefined). Distinct from zero.
 * - CONFIGURED_ZERO: Tariff is explicitly configured as zero (e.g. free sample, gift).
 * - QUALIFIED: Price configured with a known tax basis and active currency.
 * - LEGACY_UNKNOWN: Historical value without confirmed tax basis.
 */
export type MoneyAmountState = 'ABSENT' | 'CONFIGURED_ZERO' | 'QUALIFIED' | 'LEGACY_UNKNOWN';

/**
 * Immutable Money domain value object for the frontend.
 */
export interface MoneyAmount {
  readonly value: MoneyDecimal | null;
  readonly currency: string | null;
  readonly basis: TaxBasis;
  readonly state: MoneyAmountState;
}

/**
 * Creates an absent money representation (distinct from zero).
 */
export function absentMoney(currency: string | null = null, basis: TaxBasis = 'LEGACY_UNKNOWN'): MoneyAmount {
  return Object.freeze({
    value: null,
    currency: currency ? currency.trim().toUpperCase() : null,
    basis,
    state: 'ABSENT',
  });
}

/**
 * Creates an explicitly configured zero money amount.
 */
export function zeroMoney(currency: string, basis: TaxBasis = 'HT'): MoneyAmount {
  if (!currency || !currency.trim()) {
    throw new Error('Currency is required for zeroMoney');
  }
  return Object.freeze({
    value: MoneyDecimal.ZERO,
    currency: currency.trim().toUpperCase(),
    basis,
    state: 'CONFIGURED_ZERO',
  });
}

/**
 * Creates a qualified Money amount with explicit basis and currency.
 */
export function qualifiedMoney(value: MoneyDecimal, currency: string, basis: TaxBasis): MoneyAmount {
  if (!currency || !currency.trim()) {
    throw new Error('Currency is required for qualifiedMoney');
  }
  if (basis === 'LEGACY_UNKNOWN') {
    throw new Error('Qualified money cannot have LEGACY_UNKNOWN tax basis');
  }
  const isZero = value.isZero();
  return Object.freeze({
    value,
    currency: currency.trim().toUpperCase(),
    basis,
    state: isZero ? 'CONFIGURED_ZERO' : 'QUALIFIED',
  });
}

/**
 * Creates a legacy money amount with unknown tax basis.
 * Prohibits automatic tax deduction.
 */
export function legacyUnknownMoney(value: MoneyDecimal, currency: string | null = null): MoneyAmount {
  return Object.freeze({
    value,
    currency: currency ? currency.trim().toUpperCase() : null,
    basis: 'LEGACY_UNKNOWN',
    state: 'LEGACY_UNKNOWN',
  });
}

/**
 * Money validation error codes.
 */
export type MoneyValidationErrorCode =
  | 'EMPTY_VALUE'
  | 'INVALID_FORMAT'
  | 'NEGATIVE_AMOUNT'
  | 'EXCESS_SCALE'
  | 'UNSUPPORTED_CURRENCY';

export interface MoneyValidationError {
  readonly code: MoneyValidationErrorCode;
  readonly messageKey: string;
  readonly params?: Record<string, unknown>;
}

export interface MoneyValidationResult {
  readonly valid: boolean;
  readonly error?: MoneyValidationError;
}

/**
 * Type guard for MoneyAmount.
 */
export function isMoneyAmount(val: unknown): val is MoneyAmount {
  return (
    typeof val === 'object' &&
    val !== null &&
    'state' in val &&
    'basis' in val &&
    ('value' in val || 'currency' in val)
  );
}

