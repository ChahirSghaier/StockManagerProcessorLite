import { Injectable } from '@angular/core';
import { MoneyAmount } from '../../../core/models/money.model';
import { ProductPricingConfig, ProductSummary, ProductTaxConfig } from '../models/product.model';

export interface ProductPricingViewModel {
  purchasePriceTTC: number | null;
  salePriceTTC: number | null;
  tax: ProductTaxConfig;
  currency: string | null;
  purchaseAmount: MoneyAmount | null;
  saleAmount: MoneyAmount | null;

  /** Read-only references sourced from explicitly qualified backend fields. */
  readonly purchasePriceHT: number | null;
  readonly salePriceHT: number | null;
}

@Injectable({ providedIn: 'root' })
export class ProductPricingMapper {
  toViewModel(product: ProductSummary | null, rateDecimal: number): ProductPricingViewModel {
    const pricing = product?.pricing;
    const tax = pricing?.tax ?? { vatEnabled: true, vatRate: rateDecimal * 100 };
    const currency = pricing?.currency ?? null;
    const hasCurrency = Boolean(currency?.trim());

    return {
      purchasePriceTTC: hasCurrency && product?.pricingSchemaVersion !== 2 ? pricing?.purchaseTtc ?? null : null,
      salePriceTTC: hasCurrency && product?.pricingSchemaVersion !== 2 ? pricing?.saleTtc ?? null : null,
      tax,
      currency,
      purchaseAmount: product?.purchasePriceAmount ?? null,
      saleAmount: product?.salePriceAmount ?? null,
      purchasePriceHT: hasCurrency && product?.pricingSchemaVersion !== 2 ? pricing?.purchaseHt ?? null : null,
      salePriceHT: hasCurrency && product?.pricingSchemaVersion !== 2 ? pricing?.saleHt ?? null : null,
    };
  }
}
