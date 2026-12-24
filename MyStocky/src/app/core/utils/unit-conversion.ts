import { toUiUnit } from '../models/stock-unit.enum';

export interface UnitConversionRuleLike {
  fromUnit: string;
  toUnit: string;
  factor: number;
  factorToBase?: number;
}

export function resolveUnitFactors(
  rules: readonly UnitConversionRuleLike[] | null | undefined,
  baseUnit: string | null | undefined
): Map<string, number> | null {
  if (!baseUnit?.trim() || !Array.isArray(rules)) return null;

  const normalizedBase = toUiUnit(baseUnit);
  const graph = new Map<string, Array<{ unit: string; ratio: number }>>();
  for (const rule of rules) {
    if (!rule?.fromUnit?.trim() || !rule.toUnit?.trim()) return null;
    const from = toUiUnit(rule.fromUnit);
    const to = toUiUnit(rule.toUnit);
    const factor = Number(rule.factor);
    if (!from || !to || from === to || !Number.isFinite(factor) || factor <= 0) return null;
    graph.set(from, [...(graph.get(from) ?? []), { unit: to, ratio: 1 / factor }]);
    graph.set(to, [...(graph.get(to) ?? []), { unit: from, ratio: factor }]);
  }

  const factors = new Map<string, number>();
  const components: Array<{ root: string; factors: Map<string, number> }> = [];
  for (const root of [normalizedBase, ...graph.keys()]) {
    if (factors.has(root)) continue;
    const componentFactors = new Map<string, number>([[root, 1]]);
    const queue = [root];
    while (queue.length) {
      const current = queue.shift()!;
      const currentFactor = componentFactors.get(current)!;
      for (const edge of graph.get(current) ?? []) {
        const nextFactor = currentFactor * edge.ratio;
        if (!Number.isFinite(nextFactor) || nextFactor <= 0) return null;
        const existingFactor = componentFactors.get(edge.unit);
        if (existingFactor == null) {
          componentFactors.set(edge.unit, nextFactor);
          queue.push(edge.unit);
        } else {
          const tolerance = Math.max(1, Math.abs(existingFactor), Math.abs(nextFactor)) * 1e-9;
          if (Math.abs(existingFactor - nextFactor) > tolerance) return null;
        }
      }
    }
    componentFactors.forEach((factor, unit) => factors.set(unit, factor));
    components.push({ root, factors: componentFactors });
  }

  const baseComponent = components.find(({ factors: componentFactors }) =>
    componentFactors.has(normalizedBase))?.factors;
  if (!baseComponent) return null;

  for (const rule of rules) {
    if (rule.factorToBase == null) continue;
    const declaredFactor = Number(rule.factorToBase);
    const resolvedFactor = baseComponent.get(toUiUnit(rule.fromUnit));
    if (!Number.isFinite(declaredFactor) || declaredFactor <= 0
        || resolvedFactor == null
        || Math.abs(declaredFactor - resolvedFactor)
          > Math.max(1, Math.abs(declaredFactor), Math.abs(resolvedFactor)) * 1e-9) {
      return null;
    }
  }

  return baseComponent;
}
