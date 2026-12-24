import { Injectable, Optional } from '@angular/core';
import { toBackendUnit, toUiUnit } from '../../products/models/product.model';
import { ProductContext, ProductSummary } from '../../products/models/product.model';
import { ProductCompositionService } from '../../products/services/product-composition.service';
import { InvoiceLineDraft } from '../models/invoice.model';
import { resolveProductSalePrice } from '../../products/models/product-sale-price.util';

@Injectable({ providedIn: 'root' })
export class PricingResolver {
  private readonly composition: ProductCompositionService;

  constructor(@Optional() composition?: ProductCompositionService) {
    this.composition = composition ?? new ProductCompositionService();
  }

  applyProductContext(line: InvoiceLineDraft, productCtx: ProductContext): void {
    line.productContext = productCtx;
    const rules = productCtx.unitRules;
    if (rules.lockedUnit && rules.defaultUnit && toBackendUnit(line.unit) !== toBackendUnit(rules.defaultUnit)) {
      line.unit = toUiUnit(rules.defaultUnit) as InvoiceLineDraft['unit'];
    }
  }

  applyUnitPricing(line: InvoiceLineDraft, product: ProductSummary): void {
    const resolved = resolveProductSalePrice(product, line.unit, {
      pricingRules: line.productContext?.pricingRules,
      fallbackUnitPrices: line.salePricesByUnit,
      fallbackUnitAmounts: line.salePriceAmountsByUnit,
    });
    if (resolved?.kind === 'MONEY_V2') {
      line.unitPrice = null;
      line.unitPriceAmount = resolved.amount;
      line.currencyCode = resolved.amount.currency ?? line.currencyCode;
      line.unitPriceUnavailable = false;
      return;
    }
    line.unitPriceAmount = undefined;
    line.unitPrice = resolved?.amount ?? null;
    if (resolved?.kind === 'LEGACY_V1') line.currencyCode = product.pricing?.currency ?? line.currencyCode;
    line.unitPriceUnavailable = resolved == null;
  }

  applyDraftUnitPricing(line: InvoiceLineDraft): void {
    const currency = line.currencyCode ?? line.baseSalePriceAmount?.currency ?? undefined;
    const product = {
      id: line.productId ?? '',
      designation: line.designation,
      unit: line.baseUnit ?? line.unit,
      pricingSchemaVersion: line.pricingSchemaVersion,
      salePriceAmount: line.baseSalePriceAmount,
      salePrice: line.baseSalePriceLegacy,
      pricing: {
        pricingSchemaVersion: line.pricingSchemaVersion,
        saleTtc: line.baseSalePriceLegacy,
        currency,
      },
      unitHierarchy: {
        baseUnit: line.baseUnit ?? line.unit,
        rules: [],
        availableUnits: line.availableUnits ?? [],
        salePrices: line.salePricesByUnit ?? {},
        salePriceAmountsByUnit: line.salePriceAmountsByUnit ?? {},
        unitPricingSchemaVersion: line.unitPricingSchemaVersion,
        currencyCode: currency,
        purchasePrices: {},
      },
    } as ProductSummary;
    this.applyUnitPricing(line, product);
  }

  buildFactorMap(hierarchy: NonNullable<ProductSummary['unitHierarchy']>): Record<string, number> {
    const baseUnit = toUiUnit(hierarchy.baseUnit);
    const units = new Set([
      baseUnit,
      ...(hierarchy.availableUnits ?? []),
      ...hierarchy.rules.flatMap((rule) => [rule.fromUnit, rule.toUnit]),
    ].map(toUiUnit));
    const factors: Record<string, number> = {};
    units.forEach((unit) => {
      const factor = this.composition.getBaseFactor(hierarchy.rules, unit, baseUnit);
      if (factor != null && Number.isFinite(factor) && factor > 0) {
        factors[toBackendUnit(unit)] = factor;
      }
    });
    return factors;
  }
}
