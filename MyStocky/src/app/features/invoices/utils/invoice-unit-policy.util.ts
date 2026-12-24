import { toBackendUnit, toUiUnit } from '../../../core/models/stock-unit.enum';
import { InvoiceLineDraft } from '../models/invoice.model';

export function allowedInvoiceUnits(line: InvoiceLineDraft): string[] {
  const contextual = line.productContext?.unitRules?.allowedUnits;
  if (contextual != null) return contextual.filter(Boolean).map((unit) => toUiUnit(unit));

  const salesAllowed = line.salesAllowedUnits;
  if (salesAllowed != null) return salesAllowed.filter(Boolean).map((unit) => toUiUnit(unit));

  const fallback = line.baseUnit ?? line.unit;
  return fallback ? [toUiUnit(fallback)] : [];
}

export function isInvoiceUnitAllowed(line: InvoiceLineDraft, unit: string): boolean {
  const selected = toBackendUnit(unit);
  return allowedInvoiceUnits(line).some((allowed) => toBackendUnit(allowed) === selected);
}
