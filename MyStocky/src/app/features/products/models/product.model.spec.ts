import { ProductSummary, getProductStockForUnit, getProductUnitFactorMap, unitIcon } from './product.model';

describe('product unit factor projections', () => {
  const product: ProductSummary = {
    id: 'product-1',
    designation: 'Product',
    unit: 'PIECE',
    stockTotal: 24,
    stockByUnit: {
      PIECE: { unit: 'PIECE', totalQuantity: 24, locations: [] },
    },
    unitHierarchy: {
      baseUnit: 'PIECE',
      rules: [{ fromUnit: 'CARTON', toUnit: 'PIECE', factor: 12 }],
      availableUnits: ['PIECE', 'CARTON'],
      salePrices: {},
      purchasePrices: {},
    },
  };

  it('resolves valid factors using the same graph as other frontend readers', () => {
    expect(getProductUnitFactorMap(product)).toEqual({ PIECE: 1, CARTON: 12 });
    expect(getProductStockForUnit(product, 'CARTON')?.totalQuantity).toBe(2);
  });

  describe('product domain unit icons', () => {
    it('uses the supplied SVGs for piece, carton, and palette while preserving unrelated units', () => {
      expect(unitIcon('PIECE')).toBe('assets/files/piece.svg');
      expect(unitIcon('CARTON')).toBe('assets/files/carton.svg');
      expect(unitIcon('PALETTE')).toBe('assets/files/palette.svg');
      expect(unitIcon('PAQUET')).toBe('assets/unities/icon_paquet.ico');
      expect(unitIcon('KG')).toBe('assets/unities/icon_kg.ico');
    });
  });

  it('rejects contradictions in any hierarchy rule instead of returning partial factors', () => {
    const inconsistent: ProductSummary = {
      ...product,
      unitHierarchy: {
        ...product.unitHierarchy!,
        rules: [
          { fromUnit: 'CARTON', toUnit: 'PIECE', factor: 12 },
          { fromUnit: 'CARTON', toUnit: 'PACKET', factor: 2, factorToBase: 30 },
        ],
      },
    };

    expect(getProductUnitFactorMap(inconsistent)).toEqual({});
    expect(getProductStockForUnit(inconsistent, 'CARTON')).toBeNull();
  });
});
