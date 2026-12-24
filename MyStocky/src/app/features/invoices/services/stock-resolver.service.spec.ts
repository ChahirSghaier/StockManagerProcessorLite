import { TestBed } from '@angular/core/testing';
import { TranslateService } from '@ngx-translate/core';
import { StockResolver } from './stock-resolver.service';
import { LocationResolver } from './location-resolver.service';
import { InvoiceLineDraft } from '../models/invoice.model';

describe('StockResolver unit conversion summaries', () => {
  let service: StockResolver;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        { provide: TranslateService, useValue: { instant: (key: string) => key } },
        {
          provide: LocationResolver,
          useValue: {
            normalizeTechnicalCode: (code: string | null | undefined) => String(code ?? '').trim().toUpperCase(),
            locationsForLine: () => [],
            labelFor: (_code: string, label: string) => label,
            resolveLabel: () => '',
          },
        },
      ],
    });
    service = TestBed.inject(StockResolver);
  });

  function line(overrides: Partial<InvoiceLineDraft> = {}): InvoiceLineDraft {
    return {
      productId: 'p-1',
      designation: 'Product',
      unit: 'PIECE',
      quantity: 1,
      unitPrice: 2,
      locationCode: 'A',
      baseUnit: 'PIECE',
      stockByUnit: {},
      ...overrides,
    };
  }

  it('aggregates only quantities whose configured factors are known', () => {
    const draft = line({
      factorToBaseByUnit: { piece: 1, carton: 24 },
      stockByUnit: {
        PIECE: [{ code: 'A', label: 'A', quantity: 3, unit: 'PIECE' }],
        CARTON: [{ code: 'A', label: 'A', quantity: 2, unit: 'CARTON' }],
      },
    });

    service.computeBaseStock(draft);

    expect(draft.baseStockAtLocation).toBe(51);
    expect(draft.baseStockConversionUnavailable).toBeFalse();
  });

  it('does not count stock with an unknown unit factor as base stock', () => {
    const draft = line({
      factorToBaseByUnit: { piece: 1 },
      stockByUnit: {
        PIECE: [{ code: 'A', label: 'A', quantity: 3, unit: 'PIECE' }],
        CARTON: [{ code: 'A', label: 'A', quantity: 2, unit: 'CARTON' }],
      },
    });

    service.computeBaseStock(draft);

    expect(draft.baseStockAtLocation).toBeUndefined();
    expect(draft.baseStockConversionUnavailable).toBeTrue();
  });

  it('uses only an explicitly declared base-unit factor', () => {
    const draft = line({
      factorToBaseByUnit: { piece: 1 },
      stockByUnit: {
        PIECE: [{ code: 'A', label: 'A', quantity: 3, unit: 'PIECE' }],
      },
    });

    service.computeBaseStock(draft);

    expect(draft.baseStockAtLocation).toBe(3);
    expect(draft.baseStockConversionUnavailable).toBeFalse();
  });

  it('does not infer a base-unit identity when its factor projection is absent', () => {
    const draft = line({
      factorToBaseByUnit: {},
      stockByUnit: {
        PIECE: [{ code: 'A', label: 'A', quantity: 3, unit: 'PIECE' }],
      },
    });

    service.computeBaseStock(draft);

    expect(draft.baseStockAtLocation).toBeUndefined();
    expect(draft.baseStockConversionUnavailable).toBeTrue();
    expect(service.stockIssue(draft)).toBe('invoices.business_item.stock_conversion_unavailable');
  });
});
