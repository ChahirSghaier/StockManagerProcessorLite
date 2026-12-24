import { PricingResolver } from './pricing-resolver.service';
import { InvoiceLineDraft } from '../models/invoice.model';
import { ProductSummary } from '../../products/models/product.model';
import { MoneyDecimal } from '../../../core/utils/money-decimal';
import { absentMoney, qualifiedMoney, zeroMoney } from '../../../core/models/money.model';

describe('PricingResolver exact invoice-unit tariffs', () => {
  const resolver = new PricingResolver();
  const product = {
    unit: 'PIECE',
    pricing: { saleTtc: 2 },
    salePrice: 2,
  } as ProductSummary;

  function line(unit: string, unitPrice: number | null = 99): InvoiceLineDraft {
    return {
      productId: 'p-1', designation: 'Product', unit, quantity: 1, unitPrice,
      salePricesByUnit: { piece: 2, packet: 11 },
    };
  }

  it('uses the exact catalogue tariff for unit A', () => {
    const draft = line('PIECE');
    draft.salePricesByUnit = { piece: 99, packet: 11 };
    resolver.applyUnitPricing(draft, product);
    expect(draft.unitPrice).toBe(2);
    expect(draft.unitPriceUnavailable).toBeFalse();
  });

  it('keeps a Money v2 TTC price of 10.001 exact in the invoice draft', () => {
    const draft = line('PIECE', 999);
    const exactProduct = {
      id: 'money-v2', designation: 'Exact', unit: 'PIECE', pricingSchemaVersion: 2,
      salePrice: undefined,
      salePriceAmount: qualifiedMoney(MoneyDecimal.fromString('10.001'), 'TND', 'TTC'),
    } as ProductSummary;

    resolver.applyUnitPricing(draft, exactProduct);

    expect(draft.unitPrice).toBeNull();
    expect(draft.unitPriceAmount?.value?.toString()).toBe('10.001');
    expect(draft.unitPriceAmount?.currency).toBe('TND');
    expect(draft.unitPriceAmount?.basis).toBe('TTC');
  });

  it('preserves a Money v2 amount beyond JavaScript safe-integer precision', () => {
    const exact = '9007199254740992.001';
    const draft = line('PIECE');
    resolver.applyUnitPricing(draft, {
      id: 'large-money-v2', designation: 'Large exact amount', unit: 'PIECE', pricingSchemaVersion: 2,
      salePriceAmount: qualifiedMoney(MoneyDecimal.fromString(exact), 'TND', 'TTC'),
    } as ProductSummary);

    expect(draft.unitPriceAmount?.value?.toString()).toBe(exact);
    expect(draft.unitPrice).toBeNull();
  });

  it('keeps an explicit Money v2 zero separate from an absent price', () => {
    const product = (salePriceAmount: ReturnType<typeof zeroMoney> | ReturnType<typeof absentMoney>) => ({
      id: 'money-v2', designation: 'Product', unit: 'PIECE', pricingSchemaVersion: 2, salePriceAmount,
    } as ProductSummary);
    const zero = line('PIECE', 12);
    const absent = line('PIECE', 12);

    resolver.applyUnitPricing(zero, product(zeroMoney('TND', 'TTC')));
    resolver.applyUnitPricing(absent, product(absentMoney('TND', 'TTC')));

    expect(zero.unitPriceAmount?.state).toBe('CONFIGURED_ZERO');
    expect(zero.unitPriceAmount?.value?.toString()).toBe('0');
    expect(zero.unitPriceUnavailable).toBeFalse();
    expect(absent.unitPriceAmount).toBeUndefined();
    expect(absent.unitPrice).toBeNull();
    expect(absent.unitPriceUnavailable).toBeTrue();
  });

  it('preserves the historical V1 numeric-price path', () => {
    const draft = line('PIECE');
    resolver.applyUnitPricing(draft, { id: 'v1', designation: 'Legacy', unit: 'PIECE', salePrice: 10.001 } as ProductSummary);
    expect(draft.unitPrice).toBe(10.001);
    expect(draft.unitPriceAmount).toBeUndefined();
    expect(draft.unitPriceUnavailable).toBeFalse();
  });

  it('uses prixVente as the source of truth when the base-unit map conflicts', () => {
    const draft = line('PIECE');
    draft.salePricesByUnit = { piece: 99 };
    draft.productContext = {
      hierarchy: {} as any,
      unitRules: { allowedUnits: ['piece'], defaultUnit: 'piece', lockedUnit: false, stockLimitedMode: false },
      pricingRules: { unitPrices: { piece: 88 }, defaultUnit: 'piece', unitPrice: 77, pricingSource: 'test' },
      discountRules: {} as any,
      stockRules: {} as any,
    };

    resolver.applyUnitPricing(draft, product);

    expect(draft.unitPrice).toBe(2);
    expect(draft.unitPriceUnavailable).toBeFalse();
  });

  it('does not fall back to a hierarchy base price when prixVente is absent', () => {
    const draft = line('PIECE');
    draft.salePricesByUnit = { piece: 99 };

    resolver.applyUnitPricing(draft, {
      unit: 'PIECE', unitHierarchy: { baseUnit: 'PIECE' } as any,
      pricing: { saleTtc: undefined }, salePrice: undefined,
    } as ProductSummary);

    expect(draft.unitPrice).toBeNull();
    expect(draft.unitPriceUnavailable).toBeTrue();
  });

  it('keeps a configured zero TTC price distinct from a missing tariff', () => {
    const draft = line('PIECE');
    draft.salePricesByUnit = {};
    resolver.applyUnitPricing(draft, {
      unit: 'PIECE', pricing: { saleTtc: 0 }, salePrice: 0,
    } as ProductSummary);
    expect(draft.unitPrice).toBe(0);
    expect(draft.unitPriceUnavailable).toBeFalse();
  });

  it('uses the exact catalogue tariff for unit B', () => {
    const draft = line('PAQUET');
    resolver.applyUnitPricing(draft, product);
    expect(draft.unitPrice).toBe(11);
    expect(draft.unitPriceUnavailable).toBeFalse();
  });

  it('recalculates from unit A to unit B', () => {
    const draft = line('PIECE');
    resolver.applyUnitPricing(draft, product);
    draft.unit = 'PAQUET';
    resolver.applyUnitPricing(draft, {} as ProductSummary);
    expect(draft.unitPrice).toBe(11);
  });

  it('clears the previous price and marks missing tariff invalid after A to B', () => {
    const draft = line('PIECE');
    resolver.applyUnitPricing(draft, product);
    draft.unit = 'CARTON';
    resolver.applyUnitPricing(draft, {} as ProductSummary);
    expect(draft.unitPrice).toBeNull();
    expect(draft.unitPriceUnavailable).toBeTrue();
  });

  it('does not use a contextual default-unit price for another selected unit', () => {
    const draft = line('CARTON', 50);
    draft.salePricesByUnit = {};
    draft.productContext = {
      hierarchy: {} as any,
      unitRules: { allowedUnits: ['carton'], defaultUnit: 'carton', lockedUnit: false, stockLimitedMode: false },
      pricingRules: { unitPrices: {}, defaultUnit: 'piece', unitPrice: 17, pricingSource: 'test' },
      discountRules: {} as any,
      stockRules: {} as any,
    };
    resolver.applyUnitPricing(draft, {} as ProductSummary);
    expect(draft.unitPrice).toBeNull();
    expect(draft.unitPriceUnavailable).toBeTrue();
  });

  it('uses a context unit-price map only for the matching canonical unit', () => {
    const draft = line('PAQUET');
    draft.salePricesByUnit = {};
    draft.productContext = {
      hierarchy: {} as any,
      unitRules: { allowedUnits: ['packet'], defaultUnit: 'packet', lockedUnit: false, stockLimitedMode: false },
      pricingRules: { unitPrices: { packet: 13 }, defaultUnit: 'piece', unitPrice: 4, pricingSource: 'test' },
      discountRules: {} as any,
      stockRules: {} as any,
    };
    resolver.applyUnitPricing(draft, {} as ProductSummary);
    expect(draft.unitPrice).toBe(13);
  });

  it('normalizes a locked backend default unit for the visible selector', () => {
    const draft = line('PIECE');
    draft.productContext = {
      hierarchy: {} as any,
      unitRules: { allowedUnits: ['packet'], defaultUnit: 'packet', lockedUnit: true, stockLimitedMode: false },
      pricingRules: { unitPrices: { packet: 13 }, defaultUnit: 'packet', unitPrice: 13, pricingSource: 'test' },
      discountRules: {} as any,
      stockRules: {} as any,
    };
    resolver.applyProductContext(draft, draft.productContext);
    resolver.applyUnitPricing(draft, {} as ProductSummary);
    expect(draft.unit).toBe('PACKET');
    expect(draft.unitPrice).toBe(13);
  });

  it('resolves invoice stock factors across the configured multi-level packaging graph', () => {
    const factors = resolver.buildFactorMap({
      baseUnit: 'PIECE',
      availableUnits: ['PIECE', 'PACKET', 'CARTON', 'PALETTE'],
      rules: [
        { fromUnit: 'PALETTE', toUnit: 'CARTON', factor: 20 },
        { fromUnit: 'PACKET', toUnit: 'PIECE', factor: 6 },
        { fromUnit: 'CARTON', toUnit: 'PACKET', factor: 24 },
      ],
      salePrices: {},
      purchasePrices: {},
    });

    expect(factors).toEqual({ piece: 1, packet: 6, carton: 144, palette: 2880 });
  });
});
