import { legacyUnknownMoney, qualifiedMoney } from '../../../core/models/money.model';
import { MoneyDecimal } from '../../../core/utils/money-decimal';
import { ProductPricingMapper } from './product-pricing.mapper';
import { ProductSummary } from '../models/product.model';

describe('ProductPricingMapper', () => {
  const mapper = new ProductPricingMapper();

  it('keeps qualified purchase HT and sale TTC references as provided', () => {
    const product: ProductSummary = {
      id: 'qualified',
      designation: 'Qualified',
      purchasePrice: 12.345,
      salePrice: 23.8,
      purchasePriceAmount: qualifiedMoney(MoneyDecimal.fromString('12.345'), 'TND', 'HT'),
      salePriceAmount: qualifiedMoney(MoneyDecimal.fromString('23.8'), 'TND', 'TTC'),
      pricing: {
        purchaseHt: 12.345,
        purchaseTtc: null,
        saleHt: 20,
        saleTtc: 23.8,
        currency: 'TND',
      },
    };

    const viewModel = mapper.toViewModel(product, 0.19);

    expect(viewModel.purchasePriceHT).toBe(12.345);
    expect(viewModel.purchasePriceTTC).toBeNull();
    expect(viewModel.salePriceHT).toBe(20);
    expect(viewModel.salePriceTTC).toBe(23.8);
    expect(viewModel.purchaseAmount?.basis).toBe('HT');
    expect(viewModel.saleAmount?.basis).toBe('TTC');
  });

  it('does not derive reference prices from historical scalars or the opposite tax basis', () => {
    const product: ProductSummary = {
      id: 'legacy',
      designation: 'Legacy',
      purchasePriceAmount: legacyUnknownMoney(MoneyDecimal.fromString('100'), 'TND'),
      salePriceAmount: legacyUnknownMoney(MoneyDecimal.fromString('200'), 'TND'),
      pricing: {
        purchaseHt: undefined,
        purchaseTtc: undefined,
        saleHt: 200,
        saleTtc: undefined,
        currency: 'TND',
        tax: { vatEnabled: true, vatRate: 19 },
      },
    };

    const viewModel = mapper.toViewModel(product, 0.19);

    expect(viewModel.purchasePriceHT).toBeNull();
    expect(viewModel.purchasePriceTTC).toBeNull();
    expect(viewModel.salePriceHT).toBe(200);
    expect(viewModel.salePriceTTC).toBeNull();
    expect(viewModel.saleAmount?.state).toBe('LEGACY_UNKNOWN');
  });
});
