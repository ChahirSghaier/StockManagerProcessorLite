import { TestBed } from '@angular/core/testing';
import { InvoiceDomainService } from './invoice-domain.service';
import { InvoiceLineDraft } from '../../models/invoice.model';
import { ProductRepository } from '../../../products/data/product.repository';
import { InvoiceInventoryLineService } from '../invoice-inventory-line.service';
import { PricingResolver } from '../pricing-resolver.service';
import { StockResolver } from '../stock-resolver.service';
import { ServiceRegistry } from '../service-registry.service';
import { BillingEngine } from '../billing/billing-engine.service';
import { BillingItem } from '../billing/billing-item';
import { DefaultLocationService } from '../../../../core/services/default-location.service';
import { ProductSummary } from '../../../products/models/product.model';
import { MoneyDecimal } from '../../../../core/utils/money-decimal';
import { qualifiedMoney } from '../../../../core/models/money.model';
import { ProductBillingStrategy } from '../billing/strategies/product-billing.strategy';
import { of } from 'rxjs';

/**
 * Focused unit tests for roundTnd(), lineTotal(), and totalTTC().
 * These methods are pure arithmetic — the Angular DI context is needed only to instantiate the service.
 */
describe('InvoiceDomainService — TND rounding', () => {
  let service: InvoiceDomainService;
  let billingEngine: jasmine.SpyObj<BillingEngine>;
  let inventory: jasmine.SpyObj<InvoiceInventoryLineService>;
  let stock: jasmine.SpyObj<StockResolver>;

  beforeEach(() => {
    inventory = jasmine.createSpyObj<InvoiceInventoryLineService>('InvoiceInventoryLineService', ['hydrateLine', 'onUnitChanged']);
    stock = jasmine.createSpyObj<StockResolver>('StockResolver', ['refreshLineStockState']);
    billingEngine = jasmine.createSpyObj<BillingEngine>('BillingEngine', ['process']);
    billingEngine.process.and.callFake((items, request, type) => type === 'PRODUCT_ONLY'
      ? TestBed.inject(ProductBillingStrategy).process(items, request)
      : request);
    TestBed.configureTestingModule({
      providers: [
        InvoiceDomainService,
        { provide: ProductRepository, useValue: {} },
        { provide: InvoiceInventoryLineService, useValue: inventory },
        { provide: PricingResolver, useValue: new PricingResolver() },
        { provide: StockResolver, useValue: stock },
        { provide: ServiceRegistry, useValue: { getActiveBillableServiceTypes: () => new Set() } },
        { provide: BillingEngine, useValue: billingEngine },
        { provide: DefaultLocationService, useValue: { defaultCode: 'DEFAULT' } },
        ProductBillingStrategy,
      ]
    });
    service = TestBed.inject(InvoiceDomainService);
  });

  it('increments the existing cart line when the same product is added again', () => {
    const product: ProductSummary = { id: 'p1', designation: 'Test', unit: 'PIECE' };
    const line = {
      productId: product.id,
      designation: product.designation,
      unit: 'PIECE',
      quantity: 1,
      unitPrice: 10,
    } as InvoiceLineDraft;
    const lines = [line];

    const result = service.addProductLine(lines, product, {});

    expect(result).toBeUndefined();
    expect(lines).toEqual([jasmine.objectContaining({ productId: 'p1', quantity: 2 })]);
    expect(stock.refreshLineStockState).toHaveBeenCalledWith(line, {});
  });

  it('keeps product lines separate by unit and combines quantities only within the same unit', () => {
    const product: ProductSummary = {
      id: 'p-units',
      designation: 'Test unités',
      unit: 'PIECE',
      salePrice: 2,
      unitHierarchy: {
        baseUnit: 'PIECE',
        rules: [{ fromUnit: 'CARTON', toUnit: 'PIECE', factor: 12 }],
        availableUnits: ['PIECE', 'CARTON'],
        salesAllowedUnits: ['PIECE', 'CARTON'],
        defaultSaleUnit: 'PIECE',
        salePrices: { CARTON: 20 },
        purchasePrices: {},
      },
    };
    const lines: InvoiceLineDraft[] = [];

    service.addProductLine(lines, product, {}, 2, 'CARTON');
    service.addProductLine(lines, product, {}, 3, 'CARTON');
    service.addProductLine(lines, product, {}, 1, 'PIECE');

    expect(lines).toEqual([
      jasmine.objectContaining({ productId: 'p-units', unit: 'CARTON', quantity: 5, unitPrice: 20 }),
      jasmine.objectContaining({ productId: 'p-units', unit: 'PIECE', quantity: 1, unitPrice: 2 }),
    ]);
  });

  it('rejects unavailable product units and non-positive quantities', () => {
    const product: ProductSummary = {
      id: 'p-limited',
      designation: 'Test limité',
      unit: 'PIECE',
      unitHierarchy: {
        baseUnit: 'PIECE',
        rules: [],
        availableUnits: ['PIECE', 'CARTON'],
        salesAllowedUnits: ['PIECE'],
        salePrices: {},
        purchasePrices: {},
      },
    };
    const lines: InvoiceLineDraft[] = [];

    expect(service.addProductLine(lines, product, {}, 2, 'CARTON')).toBeUndefined();
    expect(service.addProductLine(lines, product, {}, 0, 'PIECE')).toBeUndefined();
    expect(lines).toEqual([]);
  });

  it('adds the exact Money v2 TTC price from the selected catalogue unit to the cart', () => {
    const price = qualifiedMoney(MoneyDecimal.fromString('10.001'), 'TND', 'TTC');
    const product: ProductSummary = {
      id: 'p-money-v2',
      designation: 'Exact product',
      unit: 'PIECE',
      pricingSchemaVersion: 2,
      salePriceAmount: price,
      unitHierarchy: {
        baseUnit: 'PIECE',
        rules: [],
        availableUnits: ['PIECE'],
        salesAllowedUnits: ['PIECE'],
        defaultSaleUnit: 'PIECE',
        unitPricingSchemaVersion: 2,
        currencyCode: 'TND',
        salePriceAmountsByUnit: { PIECE: price },
        salePricesExact: {},
        salePrices: {},
        purchasePrices: {},
      },
    };
    const lines: InvoiceLineDraft[] = [];

    service.addProductLine(lines, product, {}, 1, 'PIECE');

    expect(lines.length).toBe(1);
    expect(lines[0].unitPriceAmount?.value?.toString()).toBe('10.001');
    expect(lines[0].unitPriceUnavailable).toBeFalse();
  });

  // ── roundTnd ──────────────────────────────────────────────

  it('should round to 3 decimal places (HALF_UP behaviour)', () => {
    expect(service.roundTnd(1.2345)).toBe(1.235);
    expect(service.roundTnd(1.2344)).toBe(1.234);
    expect(service.roundTnd(1.0005)).toBe(1.001);
    expect(service.roundTnd(1.0004)).toBe(1);
  });

  it('should handle exact values without introducing floating-point noise', () => {
    expect(service.roundTnd(0.1 + 0.2)).toBe(0.3);
    expect(service.roundTnd(10.00)).toBe(10);
  });

  it('should handle zero and negative values', () => {
    expect(service.roundTnd(0)).toBe(0);
    expect(service.roundTnd(-1.2345)).toBe(-1.234);
  });

  // ── lineTotal ───────────────────────────────────────────

  function makeLine(overrides: Partial<InvoiceLineDraft>): InvoiceLineDraft {
    return {
      quantity: 1,
      unitPrice: 10,
      productId: 'p1',
      designation: 'Test',
      unit: 'PIECE',
      isService: false,
      ...overrides,
    } as InvoiceLineDraft;
  }

  it('should return raw total when no discount', () => {
    const line = makeLine({ quantity: 3, unitPrice: 7.5 });
    expect(service.lineTotal(line)).toBe(22.5);
  });

  it('should return raw total for line with quantity and price', () => {
    const line = makeLine({ quantity: 10, unitPrice: 10 });
    expect(service.lineTotal(line)).toBe(100);
  });

  it('should round the result to 3 decimals by default', () => {
    // 3 × 7.777 = 23.331
    const line = makeLine({ quantity: 3, unitPrice: 7.777 });
    expect(service.lineTotal(line)).toBe(23.331);
  });

  // ── totalTTC ──────────────────────────────────────────────

  it('should sum lines without intermediate rounding and round the total', () => {
    const lines = [
      makeLine({ quantity: 1, unitPrice: 0.333 }),
      makeLine({ quantity: 1, unitPrice: 0.333 }),
      makeLine({ quantity: 1, unitPrice: 0.334 }),
    ];
    // Sum = 1.000, rounded = 1
    expect(service.totalTTC(lines)).toBe(1);
  });

  it('should return 0 for empty lines', () => {
    expect(service.totalTTC([])).toBe(0);
  });

  it('uses the POS channel for product context in both invoice sales modes', () => {
    const line = makeLine({ clientLineId: 'line-1' });
    inventory.hydrateLine.and.returnValue(of(line));

    const product = { id: 'p1', designation: 'Product' } as any;
    service.hydrateLineStock([line], 'line-1', product, {});

    expect(inventory.hydrateLine).toHaveBeenCalledWith(line, product, {}, 'POS');
  });

  it('passes only the persistent lineId to invoice payload construction, never the clientLineId', () => {
    const line = makeLine({ lineId: 812, clientLineId: 'client-line-1' });

    service.createBillingRequest([line], '2026-09-26');

    const item: BillingItem = billingEngine.process.calls.mostRecent().args[0][0];
    expect(item.lineId).toBe(812);
    expect('clientLineId' in item).toBeFalse();
  });

  it('does not manufacture a persistent lineId for a new draft line', () => {
    const line = makeLine({ clientLineId: 'client-line-new' });

    service.createBillingRequest([line], '2026-09-26');

    const item: BillingItem = billingEngine.process.calls.mostRecent().args[0][0];
    expect(item.lineId).toBeUndefined();
  });

  it('rejects a product line when the selected unit has no exact price', () => {
    const line = makeLine({
      unit: 'CARTON', unitPrice: null, unitPriceUnavailable: true,
      baseUnit: 'PIECE', salesAllowedUnits: ['PIECE', 'CARTON'],
    });
    const result = service.validate([line]);
    expect(result.valid).toBeFalse();
    expect(result.errors.some((error) => error.code === 'UNIT_PRICE_MISSING')).toBeTrue();
    expect(result.errors.some((error) => error.code === 'TOTAL_ZERO')).toBeFalse();
  });

  it('accepts each selected unit only when its exact configured price is present', () => {
    const piece = makeLine({ unit: 'PIECE', unitPrice: 2, unitPriceUnavailable: false, salesAllowedUnits: ['PIECE', 'PAQUET'] });
    const pack = makeLine({ unit: 'PAQUET', unitPrice: 11, unitPriceUnavailable: false, salesAllowedUnits: ['PIECE', 'PAQUET'] });
    expect(service.validate([piece]).valid).toBeTrue();
    expect(service.validate([pack]).valid).toBeTrue();
  });

  it('does not pass a line with missing tariff to the billing request builder', () => {
    const line = makeLine({ unit: 'CARTON', unitPrice: null, unitPriceUnavailable: true });
    expect(() => service.createBillingRequest([line], '2026-09-26')).toThrowError(/UNIT_PRICE_MISSING/);
  });

  it('serializes exact Money v2 price and fractional-quantity subtotal as decimal strings', () => {
    const line = makeLine({
      quantity: 0.25,
      unitPrice: null,
      unitPriceAmount: qualifiedMoney(MoneyDecimal.fromString('10.004'), 'TND', 'TTC'),
    });

    const request = service.createBillingRequest([line], '2026-11-10');
    const requestLine = request.lignes?.[0];

    expect(requestLine?.prixUnitaire).toBe('10.004');
    expect(requestLine?.sousTotal).toBe('2.50100');
    expect(MoneyDecimal.fromString(String(requestLine?.sousTotal)).equals(MoneyDecimal.fromString('2.501'))).toBeTrue();
    expect(service.lineTotalDecimal(line)?.toString()).toBe('2.50100');
  });

  it('resolves the matching exact unit tariff when a draft unit changes', () => {
    const line = makeLine({
      unit: 'CARTON',
      unitPrice: 10,
      unitPriceAmount: qualifiedMoney(MoneyDecimal.fromString('10.000'), 'TND', 'TTC'),
      baseUnit: 'PIECE',
      pricingSchemaVersion: 2,
      unitPricingSchemaVersion: 2,
      currencyCode: 'TND',
      baseSalePriceAmount: qualifiedMoney(MoneyDecimal.fromString('2.500'), 'TND', 'TTC'),
      salePriceAmountsByUnit: {
        CARTON: qualifiedMoney(MoneyDecimal.fromString('30.001'), 'TND', 'TTC'),
      },
      unitPriceUnavailable: false,
    });

    service.onLineUnitChanged([line], 0, {});

    expect(line.unitPrice).toBeNull();
    expect(line.unitPriceAmount?.value?.toString()).toBe('30.001');
    expect(line.unitPriceUnavailable).toBeFalse();
  });

  it('sends the selected CRM customer id without treating its code as a tax id', () => {
    const request = service.createBillingRequest(
      [makeLine({ unitPrice: 10 })],
      '2026-09-26',
      { id: 42, code: 'CRM-CLIENT-42', fullName: 'Client test', active: true },
    );

    expect(request.acheteur).toEqual({ nom: 'Client test', customerId: 42 });
    expect(request.acheteur?.matriculeFiscal).toBeUndefined();
  });

  it('rejects a customer object that has no persistent CRM id', () => {
    expect(() => service.createBillingRequest(
      [makeLine({ unitPrice: 10 })],
      '2026-09-26',
      { code: 'CRM-CLIENT-42', fullName: 'Client test', active: true },
    )).toThrowError('CUSTOMER_SELECTION_INVALID');
  });

  it('rejects a unit outside the effective POS allow-list', () => {
    const line = makeLine({
      unit: 'CARTON', unitPrice: 12, unitPriceUnavailable: false,
      salesAllowedUnits: ['PIECE'],
    });
    const result = service.validate([line]);
    expect(result.valid).toBeFalse();
    expect(result.errors.some((error) => error.code === 'UNIT_NOT_ALLOWED')).toBeTrue();
  });

  it('treats an explicit empty POS context allow-list as no sellable units', () => {
    const line = makeLine({
      unit: 'CARTON', unitPrice: 12, unitPriceUnavailable: false,
      availableUnits: ['PIECE', 'CARTON'], salesAllowedUnits: ['PIECE', 'CARTON'],
      productContext: { unitRules: { allowedUnits: [] } } as any,
    });

    const result = service.validate([line]);

    expect(result.valid).toBeFalse();
    expect(result.errors.some((error) => error.code === 'UNIT_NOT_ALLOWED')).toBeTrue();
  });

  it('does not fall back to all configured product units when the sales allow-list is empty', () => {
    const line = makeLine({
      unit: 'CARTON', unitPrice: 12, unitPriceUnavailable: false,
      availableUnits: ['PIECE', 'CARTON'], salesAllowedUnits: [], baseUnit: 'PIECE',
    });

    const result = service.validate([line]);

    expect(result.valid).toBeFalse();
    expect(result.errors.some((error) => error.code === 'UNIT_NOT_ALLOWED')).toBeTrue();
  });
});
