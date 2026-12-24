import { TestBed } from '@angular/core/testing';
import { ProductCompositionService } from './product-composition.service';
import { ProductComposition, UnitConversionRule } from '../models/product.model';

describe('ProductCompositionService', () => {
  let service: ProductCompositionService;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [ProductCompositionService],
    });
    service = TestBed.inject(ProductCompositionService);
  });

  it('calculates base factor for direct unit and multi-step hierarchy', () => {
    const rules: UnitConversionRule[] = [
      { fromUnit: 'CARTON', toUnit: 'PIECE', factor: 12 },
      { fromUnit: 'PALETTE', toUnit: 'CARTON', factor: 40 },
    ];

    expect(service.getBaseFactor(rules, 'PIECE', 'PIECE')).toBe(1);
    expect(service.getBaseFactor(rules, 'CARTON', 'PIECE')).toBe(12);
    expect(service.getBaseFactor(rules, 'PALETTE', 'PIECE')).toBe(480);
  });

  it('does not invent a base factor when rules are disconnected from the base unit', () => {
    const cyclicalRules: UnitConversionRule[] = [
      { fromUnit: 'CARTON', toUnit: 'PALETTE', factor: 10 },
      { fromUnit: 'PALETTE', toUnit: 'CARTON', factor: 40 },
    ];

    expect(service.getBaseFactor(cyclicalRules, 'CARTON', 'PIECE')).toBeNull();
  });

  it('rejects contradictory paths instead of selecting whichever path is visited first', () => {
    const contradictoryRules: UnitConversionRule[] = [
      { fromUnit: 'CARTON', toUnit: 'PIECE', factor: 12 },
      { fromUnit: 'CARTON', toUnit: 'PACKET', factor: 2 },
      { fromUnit: 'PACKET', toUnit: 'PIECE', factor: 5 },
    ];

    expect(service.getBaseFactor(contradictoryRules, 'CARTON', 'PIECE')).toBeNull();
    expect(service.getDerivedQuantity(1, 'CARTON', 'PIECE', contradictoryRules, 'PIECE')).toBeNull();
  });

  it('rejects invalid rules instead of silently ignoring them', () => {
    const invalidRules: UnitConversionRule[] = [
      { fromUnit: 'CARTON', toUnit: 'PIECE', factor: 12 },
      { fromUnit: 'PACKET', toUnit: 'PIECE', factor: Number.NaN },
    ];

    expect(service.getBaseFactor(invalidRules, 'CARTON', 'PIECE')).toBeNull();
  });

  it('rejects a backend factor projection that contradicts the explicit hierarchy', () => {
    const inconsistentRules: UnitConversionRule[] = [
      { fromUnit: 'CARTON', toUnit: 'PIECE', factor: 12, factorToBase: 24 },
    ];

    expect(service.getBaseFactor(inconsistentRules, 'CARTON', 'PIECE')).toBeNull();
  });

  it('does not bypass invalid hierarchy rules for an identity-unit conversion', () => {
    const invalidRules: UnitConversionRule[] = [
      { fromUnit: 'CARTON', toUnit: 'PIECE', factor: 12 },
      { fromUnit: 'PACKET', toUnit: 'PIECE', factor: Number.NaN },
    ];

    expect(service.getDerivedQuantity(2, 'PIECE', 'PIECE', invalidRules, 'PIECE')).toBeNull();
  });

  it('rejects missing units instead of normalizing them into an implicit PIECE identity', () => {
    const rules: UnitConversionRule[] = [];

    expect(service.getBaseFactor(rules, undefined, 'PIECE')).toBeNull();
    expect(service.getBaseFactor(rules, 'PIECE', undefined)).toBeNull();
    expect(service.getBaseFactor(rules, ' ', 'PIECE')).toBeNull();
    expect(service.getDerivedQuantity(5, undefined, 'PIECE', rules, 'PIECE')).toBeNull();
    expect(service.getDerivedQuantity(5, 'PIECE', undefined, rules, 'PIECE')).toBeNull();
    expect(service.getDerivedQuantity(5, 'PIECE', 'PIECE', rules, undefined)).toBeNull();
    expect(service.getBaseFactor(rules, 'PIECE', 'PIECE')).toBe(1);
  });

  it('converts derived quantities correctly between units', () => {
    const rules: UnitConversionRule[] = [
      { fromUnit: 'CARTON', toUnit: 'PIECE', factor: 12 },
      { fromUnit: 'PALETTE', toUnit: 'CARTON', factor: 40 },
    ];

    // 2 palettes = 80 cartons = 960 pieces
    expect(service.getDerivedQuantity(2, 'PALETTE', 'CARTON', rules, 'PIECE')).toBe(80);
    expect(service.getDerivedQuantity(2, 'PALETTE', 'PIECE', rules, 'PIECE')).toBe(960);
    expect(service.getDerivedQuantity(120, 'PIECE', 'CARTON', rules, 'PIECE')).toBe(10);
  });

  it('computes indicative price with clear distinction between derived and overridden price', () => {
    // 1 carton = 12 pieces at 5.000 DT/piece -> 60.000 DT
    const derived = service.getIndicativePrice(5.0, 12, 'DT', 3, null);
    expect(derived.indicativePrice).toBe(60.0);
    expect(derived.isOverridden).toBeFalse();
    expect(derived.formula).toBe('12 × 5.000 DT = 60.000 DT');

    // With explicit configured override (e.g. promotional 55.000 DT)
    const overridden = service.getIndicativePrice(5.0, 12, 'DT', 3, 55.0);
    expect(overridden.indicativePrice).toBe(60.0);
    expect(overridden.isOverridden).toBeTrue();
    expect(overridden.configuredPrice).toBe(55.0);
  });

  it('generates clear composition summaries', () => {
    const composition: ProductComposition = {
      baseUnit: 'PIECE',
      carton: { enabled: true, quantityInBase: 12 },
      palette: { enabled: true, quantityInCartons: 40, quantityInBase: 480 },
    };

    const summaries = service.getCompositionSummary(composition);
    expect(summaries.length).toBe(2);
    expect(summaries[0]).toContain('1 Carton = 12 Pièce');
    expect(summaries[1]).toContain('1 Palette = 40 Carton (= 480 Pièce)');
  });

  it('validates composition and produces inline field errors for invalid quantities', () => {
    const invalidComp: ProductComposition = {
      baseUnit: 'PIECE',
      carton: { enabled: true, quantityInBase: 0 },
      palette: { enabled: true, quantityInCartons: -5 },
    };

    const result = service.validateComposition(invalidComp);
    expect(result.valid).toBeFalse();
    expect(result.fieldErrors['carton.quantityInBase']).toBeDefined();
    expect(result.fieldErrors['palette.quantityInCartons']).toBeDefined();
  });

  it('rejects circular base units like Carton as base with Carton enabled', () => {
    const invalidBase: ProductComposition = {
      baseUnit: 'CARTON',
      carton: { enabled: true, quantityInBase: 12 },
      palette: { enabled: false, quantityInCartons: 40 },
    };

    const result = service.validateComposition(invalidBase);
    expect(result.valid).toBeFalse();
    expect(result.fieldErrors['carton']).toBeDefined();
  });

  it('converts between ProductComposition and contractual UnitConversionRule array', () => {
    const composition: ProductComposition = {
      baseUnit: 'PIECE',
      carton: { enabled: true, quantityInBase: 12 },
      palette: { enabled: true, quantityInCartons: 40 },
    };

    const rules = service.compositionToRules(composition);
    expect(rules.length).toBe(2);
    expect(rules[0].fromUnit).toBe('CARTON');
    expect(rules[0].toUnit).toBe('PIECE');
    expect(rules[0].factor).toBe(12);

    expect(rules[1].fromUnit).toBe('PALETTE');
    expect(rules[1].toUnit).toBe('CARTON');
    expect(rules[1].factor).toBe(40);
    expect(rules[1].factorToBase).toBe(480);

    // Convert back from rules
    const reconstructed = service.rulesToComposition('PIECE', rules);
    expect(reconstructed.carton.enabled).toBeTrue();
    expect(reconstructed.carton.quantityInBase).toBe(12);
    expect(reconstructed.palette.enabled).toBeTrue();
    expect(reconstructed.palette.quantityInCartons).toBe(40);
    expect(reconstructed.palette.quantityInBase).toBe(480);
  });

  it('calculates 4-tier chain Palette -> Carton -> Packet -> Piece (1440 pieces)', () => {
    const rules: UnitConversionRule[] = [
      { fromUnit: 'PACKET', toUnit: 'PIECE', factor: 6 },
      { fromUnit: 'CARTON', toUnit: 'PACKET', factor: 12 },
      { fromUnit: 'PALETTE', toUnit: 'CARTON', factor: 20 },
    ];

    expect(service.getBaseFactor(rules, 'PIECE', 'PIECE')).toBe(1);
    expect(service.getBaseFactor(rules, 'PACKET', 'PIECE')).toBe(6);
    expect(service.getBaseFactor(rules, 'CARTON', 'PIECE')).toBe(72);
    expect(service.getBaseFactor(rules, 'PALETTE', 'PIECE')).toBe(1440);

    // 1 palette = 1440 pieces
    expect(service.getDerivedQuantity(1, 'PALETTE', 'PIECE', rules, 'PIECE')).toBe(1440);
    // 2 cartons = 24 packets
    expect(service.getDerivedQuantity(2, 'CARTON', 'PACKET', rules, 'PIECE')).toBe(24);
    // 36 packets = 3 cartons
    expect(service.getDerivedQuantity(36, 'PACKET', 'CARTON', rules, 'PIECE')).toBe(3);
  });

  it('handles packet with 1 piece properly', () => {
    const rules: UnitConversionRule[] = [
      { fromUnit: 'PACKET', toUnit: 'PIECE', factor: 1 },
      { fromUnit: 'CARTON', toUnit: 'PACKET', factor: 24 },
    ];

    expect(service.getBaseFactor(rules, 'PACKET', 'PIECE')).toBe(1);
    expect(service.getBaseFactor(rules, 'CARTON', 'PIECE')).toBe(24);
  });

  it('resolves configured metric relations in both directions without hardcoded factors', () => {
    const kgToGrams: UnitConversionRule[] = [{ fromUnit: 'KILOGRAMME', toUnit: 'GRAMME', factor: 1000 }];
    const literToMl: UnitConversionRule[] = [{ fromUnit: 'LITRE', toUnit: 'MILLILITRE', factor: 1000 }];

    expect(service.getBaseFactor(kgToGrams, 'KILOGRAMME', 'GRAMME')).toBe(1000);
    expect(service.getBaseFactor(kgToGrams, 'GRAMME', 'KILOGRAMME')).toBe(0.001);
    expect(service.getDerivedQuantity(0.5, 'KILOGRAMME', 'GRAMME', kgToGrams, 'GRAMME')).toBe(500);
    expect(service.getDerivedQuantity(500, 'GRAMME', 'KILOGRAMME', kgToGrams, 'GRAMME')).toBe(0.5);

    expect(service.getBaseFactor(literToMl, 'LITRE', 'MILLILITRE')).toBe(1000);
    expect(service.getBaseFactor(literToMl, 'MILLILITRE', 'LITRE')).toBe(0.001);
    expect(service.getDerivedQuantity(1.25, 'LITRE', 'MILLILITRE', literToMl, 'MILLILITRE')).toBe(1250);
    expect(service.getDerivedQuantity(0.001, 'MILLILITRE', 'LITRE', literToMl, 'MILLILITRE')).toBe(0.000001);
  });

  it('returns no conversion for a missing route and preserves display order for a shuffled multi-level graph', () => {
    const rules: UnitConversionRule[] = [
      { fromUnit: 'PALETTE', toUnit: 'CARTON', factor: 20 },
      { fromUnit: 'PACKET', toUnit: 'PIECE', factor: 6 },
      { fromUnit: 'CARTON', toUnit: 'PACKET', factor: 24 },
    ];

    expect(service.getBaseFactor(rules, 'UNKNOWN', 'PIECE')).toBeNull();
    expect(service.getDerivedQuantity(3, 'PALETTE', 'UNKNOWN', rules, 'PIECE')).toBeNull();
    expect(service.getBaseFactor(rules, 'PALETTE', 'PIECE')).toBe(2880);
    expect(service.orderRulesForDisplay(rules, 'PIECE').map((rule) => rule.fromUnit))
      .toEqual(['PALETTE', 'CARTON', 'PACKET']);
    expect(service.isLegacyCompositionCompatible('PIECE', rules)).toBeFalse();
  });

  it('does not classify metric or intermediate unit graphs as legacy carton/palette compositions', () => {
    expect(service.isLegacyCompositionCompatible('GRAMME', [
      { fromUnit: 'KILOGRAMME', toUnit: 'GRAMME', factor: 1000 },
    ])).toBeFalse();
    expect(service.isLegacyCompositionCompatible('PIECE', [
      { fromUnit: 'CARTON', toUnit: 'PACKET', factor: 24 },
      { fromUnit: 'PACKET', toUnit: 'PIECE', factor: 6 },
    ])).toBeFalse();
  });
});
