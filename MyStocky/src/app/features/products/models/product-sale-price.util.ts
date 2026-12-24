import { MoneyAmount } from '../../../core/models/money.model';
import { ProductSummary, ProductContext, toBackendUnit } from './product.model';

export type ResolvedProductSalePrice =
  | { readonly kind: 'MONEY_V2'; readonly amount: MoneyAmount }
  | { readonly kind: 'LEGACY_V1'; readonly amount: number };

export interface ProductSalePriceContext {
  pricingRules?: ProductContext['pricingRules'];
  fallbackUnitPrices?: Record<string, number>;
  fallbackUnitAmounts?: Record<string, MoneyAmount>;
}

/** Resolves one TTC sale tariff without degrading a Money v2 amount to a JS number. */
export function resolveProductSalePrice(
  product: ProductSummary,
  unit: string,
  context: ProductSalePriceContext = {},
): ResolvedProductSalePrice | undefined {
  const hierarchy = product.unitHierarchy;
  const baseUnit = toBackendUnit(hierarchy?.baseUnit ?? product.unit ?? 'PIECE');
  const selectedUnit = toBackendUnit(unit);
  const productUsesMoneyV2 = product.pricingSchemaVersion === 2
    || product.pricing?.pricingSchemaVersion === 2
    || product.moneyV2Pricing?.schemaVersion === 2;

  if (selectedUnit === baseUnit) {
    if (productUsesMoneyV2) {
      const amount = usableTtcAmount(product.salePriceAmount);
      return amount ? { kind: 'MONEY_V2', amount } : undefined;
    }
    return legacyPrice(product.pricing?.saleTtc ?? product.salePrice);
  }

  if (hierarchy?.unitPricingSchemaVersion === 2) {
    const amount = findUnitAmount(hierarchy.salePriceAmountsByUnit ?? context.fallbackUnitAmounts, selectedUnit);
    const expectedCurrency = hierarchy.currencyCode ?? product.salePriceAmount?.currency ?? product.pricing?.currency;
    if (!amount || (expectedCurrency && amount.currency !== expectedCurrency.toUpperCase())) return undefined;
    return { kind: 'MONEY_V2', amount };
  }

  // A v2 product cannot silently return to a stale numeric unit tariff.
  if (productUsesMoneyV2) return undefined;

  const contextualPrice = findUnitPrice(context.pricingRules?.unitPrices, selectedUnit)
    ?? (context.pricingRules?.defaultUnit
      && toBackendUnit(context.pricingRules.defaultUnit) === selectedUnit
      ? legacyPrice(context.pricingRules.unitPrice)
      : undefined);
  if (contextualPrice) return contextualPrice;

  return findUnitPrice(hierarchy?.salePrices, selectedUnit)
    ?? findUnitPrice(context.fallbackUnitPrices, selectedUnit);
}

function usableTtcAmount(amount: MoneyAmount | null | undefined): MoneyAmount | undefined {
  if (!amount || (amount.state !== 'QUALIFIED' && amount.state !== 'CONFIGURED_ZERO')) return undefined;
  if (!amount.value || amount.basis !== 'TTC' || !amount.currency || !/^[A-Z]{3}$/.test(amount.currency)) return undefined;
  return amount.value.isNegative() ? undefined : amount;
}

function findUnitAmount(
  prices: Record<string, MoneyAmount> | undefined,
  unit: string,
): MoneyAmount | undefined {
  if (!prices) return undefined;
  const entry = Object.entries(prices).find(([configuredUnit]) => toBackendUnit(configuredUnit) === unit)?.[1];
  return usableTtcAmount(entry);
}

function findUnitPrice(
  prices: Record<string, number> | undefined,
  unit: string,
): ResolvedProductSalePrice | undefined {
  if (!prices) return undefined;
  const value = Object.entries(prices).find(([configuredUnit]) => toBackendUnit(configuredUnit) === unit)?.[1];
  return legacyPrice(value);
}

function legacyPrice(value: number | null | undefined): ResolvedProductSalePrice | undefined {
  return value != null && Number.isFinite(value) && value >= 0
    ? { kind: 'LEGACY_V1', amount: value }
    : undefined;
}

