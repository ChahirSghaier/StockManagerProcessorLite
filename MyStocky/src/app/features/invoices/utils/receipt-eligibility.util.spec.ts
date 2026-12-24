import { isFinalPaidSale } from './receipt-eligibility.util';

describe('isFinalPaidSale', () => {
  it('allows only fully paid sales', () => {
    expect(isFinalPaidSale('VENTE', 'PAYEE')).toBeTrue();
  });

  it('rejects partial, unpaid, non-sale, and missing status values', () => {
    expect(isFinalPaidSale('VENTE', 'PARTIELLEMENT_PAYEE')).toBeFalse();
    expect(isFinalPaidSale('VENTE', 'VALIDEE')).toBeFalse();
    expect(isFinalPaidSale('ACHAT', 'PAYEE')).toBeFalse();
    expect(isFinalPaidSale('VENTE', null)).toBeFalse();
  });
});
