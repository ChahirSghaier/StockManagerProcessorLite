import { resolveUnitFactors } from './unit-conversion';

describe('resolveUnitFactors', () => {
  it('resolves explicit valid factors from a canonical base', () => {
    const factors = resolveUnitFactors([
      { fromUnit: 'CARTON', toUnit: 'PIECE', factor: 12, factorToBase: 12 },
      { fromUnit: 'PALETTE', toUnit: 'CARTON', factor: 40, factorToBase: 480 },
    ], 'PIECE');

    expect(factors?.get('PIECE')).toBe(1);
    expect(factors?.get('CARTON')).toBe(12);
    expect(factors?.get('PALETTE')).toBe(480);
  });

  it('rejects contradictions and inconsistent backend factor projections', () => {
    expect(resolveUnitFactors([
      { fromUnit: 'CARTON', toUnit: 'PIECE', factor: 12 },
      { fromUnit: 'CARTON', toUnit: 'PACKET', factor: 2 },
      { fromUnit: 'PACKET', toUnit: 'PIECE', factor: 5 },
    ], 'PIECE')).toBeNull();
    expect(resolveUnitFactors([
      { fromUnit: 'CARTON', toUnit: 'PIECE', factor: 12, factorToBase: 24 },
    ], 'PIECE')).toBeNull();
  });
});
