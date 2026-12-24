import { InvoiceLineDraft } from '../models/invoice.model';
import { allowedInvoiceUnits, isInvoiceUnitAllowed } from './invoice-unit-policy.util';

function line(overrides: Partial<InvoiceLineDraft> = {}): InvoiceLineDraft {
  return {
    productId: 'p-1', designation: 'Product', unit: 'PIECE', quantity: 1, unitPrice: 1,
    ...overrides,
  };
}

describe('invoice unit policy', () => {
  it('uses only the effective contextual allow-list, including an explicit empty list', () => {
    const draft = line({
      salesAllowedUnits: ['PIECE', 'CARTON'],
      availableUnits: ['PIECE', 'CARTON'],
      productContext: { unitRules: { allowedUnits: [] } } as any,
    });

    expect(allowedInvoiceUnits(draft)).toEqual([]);
    expect(isInvoiceUnitAllowed(draft, 'PIECE')).toBeFalse();
  });

  it('uses the sales allow-list rather than all configured product units', () => {
    const draft = line({
      salesAllowedUnits: ['PIECE'],
      availableUnits: ['PIECE', 'CARTON'],
    });

    expect(allowedInvoiceUnits(draft)).toEqual(['PIECE']);
    expect(isInvoiceUnitAllowed(draft, 'CARTON')).toBeFalse();
  });

  it('supports canonical aliases when checking the selected unit', () => {
    const draft = line({ salesAllowedUnits: ['PACKET'] });

    expect(isInvoiceUnitAllowed(draft, 'PAQUET')).toBeTrue();
  });
});
