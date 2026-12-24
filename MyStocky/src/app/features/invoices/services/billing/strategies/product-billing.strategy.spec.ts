import { TestBed } from '@angular/core/testing';
import { DefaultLocationService } from '../../../../../core/services/default-location.service';
import { InvoiceCreateRequest, InvoiceLineDraft } from '../../../models/invoice.model';
import { ProductBillingItem } from '../billing-item';
import { PricingResolver } from '../../pricing-resolver.service';
import { ProductSummary } from '../../../../products/models/product.model';
import { ProductBillingStrategy } from './product-billing.strategy';
import { MoneyDecimal } from '../../../../../core/utils/money-decimal';
import { qualifiedMoney } from '../../../../../core/models/money.model';

describe('ProductBillingStrategy selected unit payload', () => {
  let strategy: ProductBillingStrategy;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        ProductBillingStrategy,
        { provide: DefaultLocationService, useValue: { defaultCode: 'STORE' } },
      ],
    });
    strategy = TestBed.inject(ProductBillingStrategy);
  });

  it('sends the selected unit, its resolved price, and the existing TTC contract', () => {
    const base = {
      typeFacture: 'VENTE', numeroFacture: 'INV-1', dateEmission: '2026-09-26',
    } as InvoiceCreateRequest;
    const line: InvoiceLineDraft = {
      designation: 'Pack item', unit: 'PAQUET', quantity: 2, unitPrice: null,
      salePricesByUnit: { piece: 2, packet: 11 },
    };
    new PricingResolver().applyUnitPricing(line, {} as ProductSummary);
    const result = strategy.process([
      new ProductBillingItem('p-1', line.designation, line.unit, 'STORE', line.quantity, line.unitPrice!),
    ], base);

    expect(result.lignes?.[0]).toEqual(jasmine.objectContaining({
      produitId: 'p-1', unite: 'packet', prixUnitaire: 11, prixTtcSaisi: true,
    }));
  });

  it('transports a persistent lineId and never substitutes the temporary client identity', () => {
    const result = strategy.process([
      new ProductBillingItem('p-1', 'Product', 'PIECE', 'STORE', 1, 10, 812),
    ], { typeFacture: 'VENTE', numeroFacture: 'INV-ID', dateEmission: '2026-09-26' } as InvoiceCreateRequest);

    expect(result.lignes?.[0]?.lineId).toBe(812);
    expect(result.lignes?.[0]).not.toEqual(jasmine.objectContaining({ clientLineId: jasmine.anything() }));
  });

  it('preserves an explicitly configured zero TTC through the invoice payload', () => {
    const line: InvoiceLineDraft = {
      designation: 'Free sample', unit: 'PIECE', quantity: 1, unitPrice: null,
      salePricesByUnit: { piece: 0 },
    };
    new PricingResolver().applyUnitPricing(line, {} as ProductSummary);
    const result = strategy.process([
      new ProductBillingItem('p-1', 'Free sample', line.unit, 'STORE', 1, line.unitPrice!),
    ], { typeFacture: 'VENTE', numeroFacture: 'INV-2', dateEmission: '2026-09-26' } as InvoiceCreateRequest);

    expect(result.lignes?.[0]).toEqual(jasmine.objectContaining({
      produitId: 'p-1', unite: 'piece', prixUnitaire: 0, prixTtcSaisi: true,
    }));
  });

  it('sends Money v2 amounts as exact decimal strings, including values beyond JavaScript safe integers', () => {
    const exact = '9007199254740992.001';
    const amount = qualifiedMoney(MoneyDecimal.fromString(exact), 'TND', 'TTC');
    const result = strategy.process([
      new ProductBillingItem('p-1', 'Exact product', 'PIECE', 'STORE', 1, null, undefined, amount),
    ], { typeFacture: 'VENTE', numeroFacture: 'INV-EXACT', dateEmission: '2026-09-26' } as InvoiceCreateRequest);

    expect(result.lignes?.[0]?.prixUnitaire).toBe(exact);
    expect(result.lignes?.[0]?.sousTotal).toBe(exact);
  });

  it('preserves separate invoice payload lines for the same product sold in different units', () => {
    const base = {
      typeFacture: 'VENTE', numeroFacture: 'INV-3', dateEmission: '2026-09-26',
    } as InvoiceCreateRequest;

    const result = strategy.process([
      new ProductBillingItem('p-1', 'Product', 'PIECE', 'STORE', 3, 2),
      new ProductBillingItem('p-1', 'Product', 'CARTON', 'STORE', 2, 20),
    ], base);

    expect(result.lignes).toEqual([
      jasmine.objectContaining({ produitId: 'p-1', quantite: 3, unite: 'piece', prixUnitaire: 2 }),
      jasmine.objectContaining({ produitId: 'p-1', quantite: 2, unite: 'carton', prixUnitaire: 20 }),
    ]);
  });
});
