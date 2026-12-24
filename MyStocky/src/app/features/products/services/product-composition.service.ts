import { Injectable } from '@angular/core';
import {
  CompositionValidationIssue,
  CompositionValidationResult,
  IndicativePriceCalculation,
  PackagingTier,
  ProductComposition,
  ProductUnitHierarchy,
  UnitConversionRule,
  toUiUnit,
  unitLabel,
} from '../models/product.model';
import { resolveUnitFactors } from '../../../core/utils/unit-conversion';

@Injectable({
  providedIn: 'root',
})
export class ProductCompositionService {

  /**
   * Calculates the cumulative multiplication factor from any unit to the base unit.
   */
  getBaseFactor(
    rules: UnitConversionRule[],
    unit: string | null | undefined,
    baseUnit: string | null | undefined
  ): number | null {
    if (!unit?.trim()) return null;
    return resolveUnitFactors(rules, baseUnit)?.get(toUiUnit(unit)) ?? null;
  }

  /**
   * Converts a quantity from one unit to another within the product's rule set.
   */
  getDerivedQuantity(
    quantity: number,
    fromUnit: string | null | undefined,
    toUnit: string | null | undefined,
    rules: UnitConversionRule[],
    baseUnit: string | null | undefined
  ): number | null {
    if (!Number.isFinite(quantity) || !fromUnit?.trim() || !toUnit?.trim() || !baseUnit?.trim()) return null;
    const normFrom = toUiUnit(fromUnit);
    const normTo = toUiUnit(toUnit);
    const fromFactor = this.getBaseFactor(rules, normFrom, baseUnit);
    const toFactor = this.getBaseFactor(rules, normTo, baseUnit);

    if (fromFactor == null || toFactor == null || toFactor <= 0) return null;
    if (normFrom === normTo) return quantity;
    const baseQty = quantity * fromFactor;
    const result = baseQty / toFactor;
    return Number.isFinite(result) ? result : null;
  }

  /**
   * Computes an indicative calculated price for a derived unit (clearly distinguishing
   * derived indicative price from explicit configured override price).
   */
  getIndicativePrice(
    basePrice: number | null | undefined,
    factorToBase: number,
    currencySymbol = '',
    decimals = 2,
    configuredPrice?: number | null
  ): IndicativePriceCalculation {
    const safeBasePrice = basePrice ?? 0;
    const indicativePrice = safeBasePrice * factorToBase;
    const hasOverride = configuredPrice != null && Number.isFinite(configuredPrice) && configuredPrice >= 0;

    const baseFormatted = safeBasePrice.toFixed(decimals);
    const derivedFormatted = indicativePrice.toFixed(decimals);
    const formula = `${factorToBase} × ${baseFormatted} ${currencySymbol} = ${derivedFormatted} ${currencySymbol}`;

    return {
      unit: '',
      factorToBase,
      basePrice: safeBasePrice,
      indicativePrice,
      formula,
      isOverridden: hasOverride,
      configuredPrice: hasOverride ? configuredPrice! : undefined,
    };
  }

  isLegacyCompositionCompatible(baseUnit: string, rules: UnitConversionRule[] = []): boolean {
    const base = toUiUnit(baseUnit);
    if (rules.some((rule) => !['CARTON', 'PALETTE'].includes(toUiUnit(rule.fromUnit)))) return false;
    const cartonRules = rules.filter((rule) => toUiUnit(rule.fromUnit) === 'CARTON');
    const paletteRules = rules.filter((rule) => toUiUnit(rule.fromUnit) === 'PALETTE');
    if (cartonRules.length > 1 || paletteRules.length > 1) return false;

    const carton = cartonRules[0];
    const palette = paletteRules[0];
    if (carton && toUiUnit(carton.toUnit) !== base) return false;
    if (palette) {
      const expectedTarget = carton ? 'CARTON' : base;
      if (toUiUnit(palette.toUnit) !== expectedTarget) return false;
    }
    return true;
  }

  orderRulesForDisplay(rules: UnitConversionRule[] = [], baseUnit: string): UnitConversionRule[] {
    const normalizedBase = toUiUnit(baseUnit);
    const depth = (start: string): number => {
      let current = toUiUnit(start);
      let count = 0;
      const visited = new Set<string>();
      while (current !== normalizedBase) {
        if (visited.has(current)) return -1;
        visited.add(current);
        const edge = rules.find((rule) => toUiUnit(rule.fromUnit) === current);
        if (!edge) return -1;
        current = toUiUnit(edge.toUnit);
        count++;
      }
      return count;
    };

    return rules
      .map((rule, index) => ({ rule, index, depth: depth(rule.fromUnit) }))
      .sort((a, b) => {
        if (a.depth < 0 && b.depth >= 0) return 1;
        if (b.depth < 0 && a.depth >= 0) return -1;
        return b.depth - a.depth || a.index - b.index;
      })
      .map(({ rule }) => rule);
  }

  /**
   * Generates clear textual summaries of the composition hierarchy (e.g. "1 carton = 12 pièces").
   */
  getCompositionSummary(composition: ProductComposition | ProductUnitHierarchy): string[] {
    const summary: string[] = [];

    if ('carton' in composition) {
      const comp = composition as ProductComposition;
      const baseLbl = unitLabel(comp.baseUnit);

      if (comp.carton.enabled && comp.carton.quantityInBase > 0) {
        summary.push(`1 ${unitLabel('CARTON')} = ${comp.carton.quantityInBase} ${baseLbl}`);
      }

      if (comp.palette.enabled && comp.palette.quantityInCartons > 0) {
        if (comp.carton.enabled && comp.carton.quantityInBase > 0) {
          const totalInBase = comp.palette.quantityInCartons * comp.carton.quantityInBase;
          summary.push(`1 ${unitLabel('PALETTE')} = ${comp.palette.quantityInCartons} ${unitLabel('CARTON')} (= ${totalInBase} ${baseLbl})`);
        } else {
          summary.push(`1 ${unitLabel('PALETTE')} = ${comp.palette.quantityInCartons} ${baseLbl}`);
        }
      }
    } else {
      const hier = composition as ProductUnitHierarchy;
      for (const rule of hier.rules) {
        summary.push(`1 ${unitLabel(rule.fromUnit)} = ${rule.factor} ${unitLabel(rule.toUnit)}`);
      }
    }

    return summary;
  }

  /**
   * Validates a ProductComposition and returns structured inline field errors.
   */
  validateComposition(composition: ProductComposition): CompositionValidationResult {
    const issues: CompositionValidationIssue[] = [];
    const fieldErrors: Record<string, string> = {};

    const baseUnit = toUiUnit(composition.baseUnit);
    if (!baseUnit || baseUnit.trim().length === 0) {
      issues.push({
        field: 'baseUnit',
        rule: 'required',
        messageKey: 'products.unit_config.errors.base_unit_required',
      });
      fieldErrors['baseUnit'] = 'products.unit_config.errors.base_unit_required';
    }

    // Validate Carton
    if (composition.carton.enabled) {
      if (baseUnit === 'CARTON') {
        issues.push({
          field: 'carton',
          rule: 'self_reference',
          messageKey: 'products.unit_config.errors.carton_cannot_be_base',
        });
        fieldErrors['carton'] = 'products.unit_config.errors.carton_cannot_be_base';
      }

      if (!composition.carton.quantityInBase || composition.carton.quantityInBase <= 0) {
        issues.push({
          field: 'carton.quantityInBase',
          rule: 'min_value',
          messageKey: 'products.unit_config.errors.quantity_positive',
        });
        fieldErrors['carton.quantityInBase'] = 'products.unit_config.errors.quantity_positive';
      }
    }

    // Validate Palette
    if (composition.palette.enabled) {
      if (baseUnit === 'PALETTE') {
        issues.push({
          field: 'palette',
          rule: 'self_reference',
          messageKey: 'products.unit_config.errors.palette_cannot_be_base',
        });
        fieldErrors['palette'] = 'products.unit_config.errors.palette_cannot_be_base';
      }

      if (!composition.palette.quantityInCartons || composition.palette.quantityInCartons <= 0) {
        issues.push({
          field: 'palette.quantityInCartons',
          rule: 'min_value',
          messageKey: 'products.unit_config.errors.quantity_positive',
        });
        fieldErrors['palette.quantityInCartons'] = 'products.unit_config.errors.quantity_positive';
      }
    }

    return {
      valid: issues.length === 0,
      issues,
      fieldErrors,
    };
  }

  /**
   * Converts a user-friendly ProductComposition into the contractual UnitConversionRule[] array.
   */
  compositionToRules(composition: ProductComposition): UnitConversionRule[] {
    const rules: UnitConversionRule[] = [];
    const baseUnit = toUiUnit(composition.baseUnit || 'PIECE');

    if (composition.carton.enabled && composition.carton.quantityInBase > 0) {
      rules.push({
        fromUnit: 'CARTON',
        fromUnitLabel: unitLabel('CARTON'),
        toUnit: baseUnit,
        toUnitLabel: unitLabel(baseUnit),
        factor: composition.carton.quantityInBase,
        factorToBase: composition.carton.quantityInBase,
      });
    }

    if (composition.palette.enabled && composition.palette.quantityInCartons > 0) {
      if (composition.carton.enabled && composition.carton.quantityInBase > 0) {
        const factorToBase = composition.palette.quantityInCartons * composition.carton.quantityInBase;
        rules.push({
          fromUnit: 'PALETTE',
          fromUnitLabel: unitLabel('PALETTE'),
          toUnit: 'CARTON',
          toUnitLabel: unitLabel('CARTON'),
          factor: composition.palette.quantityInCartons,
          factorToBase,
        });
      } else {
        rules.push({
          fromUnit: 'PALETTE',
          fromUnitLabel: unitLabel('PALETTE'),
          toUnit: baseUnit,
          toUnitLabel: unitLabel(baseUnit),
          factor: composition.palette.quantityInCartons,
          factorToBase: composition.palette.quantityInCartons,
        });
      }
    }

    if (composition.customTiers) {
      for (const tier of composition.customTiers) {
        if (tier.enabled && tier.factor > 0) {
          rules.push({
            fromUnit: toUiUnit(tier.unit),
            fromUnitLabel: unitLabel(tier.unit),
            toUnit: toUiUnit(tier.parentUnit),
            toUnitLabel: unitLabel(tier.parentUnit),
            factor: tier.factor,
            factorToBase: tier.factorToBase,
          });
        }
      }
    }

    return rules;
  }

  /**
   * Converts existing UnitConversionRule[] into a structured ProductComposition.
   */
  rulesToComposition(baseUnit: string, rules: UnitConversionRule[] = []): ProductComposition {
    const normalizedBase = toUiUnit(baseUnit || 'PIECE');
    const cartonRule = rules.find((r) => toUiUnit(r.fromUnit) === 'CARTON');
    const paletteRule = rules.find((r) => toUiUnit(r.fromUnit) === 'PALETTE');

    const cartonEnabled = !!cartonRule && cartonRule.factor > 0;
    const cartonQtyInBase = cartonRule ? cartonRule.factor : 0;

    const paletteEnabled = !!paletteRule && paletteRule.factor > 0;
    const paletteQtyInCartons = paletteRule ? paletteRule.factor : 0;
    const paletteQtyInBase = paletteEnabled
      ? (cartonEnabled ? paletteQtyInCartons * cartonQtyInBase : paletteQtyInCartons)
      : undefined;

    return {
      baseUnit: normalizedBase,
      carton: {
        enabled: cartonEnabled,
        quantityInBase: cartonQtyInBase,
      },
      palette: {
        enabled: paletteEnabled,
        quantityInCartons: paletteQtyInCartons,
        quantityInBase: paletteQtyInBase,
      },
    };
  }

  /**
   * Creates a default standard composition draft for a new product.
   */
  createDefaultComposition(baseUnit = 'PIECE'): ProductComposition {
    return {
      baseUnit: toUiUnit(baseUnit),
      carton: {
        enabled: false,
        quantityInBase: 0,
      },
      palette: {
        enabled: false,
        quantityInCartons: 0,
      },
    };
  }
}
