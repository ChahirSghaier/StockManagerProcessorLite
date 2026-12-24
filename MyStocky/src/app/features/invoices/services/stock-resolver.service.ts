import { Injectable, inject } from '@angular/core';
import { TranslateService } from '@ngx-translate/core';
import { unitLabel } from '../../products/models/product.model';
import { ProductSummary, toBackendUnit, toUiUnit } from '../../products/models/product.model';
import { InvoiceLineDraft, InvoiceLineStockLocation } from '../models/invoice.model';
import { InvoiceLocationMap, LocationResolver } from './location-resolver.service';

@Injectable({ providedIn: 'root' })
export class StockResolver {
  private readonly translate = inject(TranslateService);
  private readonly locations = inject(LocationResolver);

  mapProductStock(
    product: ProductSummary,
    locations: InvoiceLocationMap,
  ): Record<string, InvoiceLineStockLocation[]> {
    return Object.entries(product.stockByUnit ?? {}).reduce<Record<string, InvoiceLineStockLocation[]>>((acc, [unit, stock]) => {
      acc[unit.toUpperCase()] = stock.locations.map((location) => ({
        code: this.locations.normalizeTechnicalCode(location.code),
        label: this.locations.labelFor(location.code, location.label, locations),
        quantity: Number(location.quantity || 0),
        unit,
      }));
      return acc;
    }, {});
  }

  computeBaseStock(line: InvoiceLineDraft): void {
    const loc = this.locations.normalizeTechnicalCode(line.locationCode);
    let totalBase = 0;
    let conversionUnavailable = false;
    const summaryParts: string[] = [];

    for (const [unit, stockData] of Object.entries(line.stockByUnit ?? {})) {
      const locStock = stockData.find((s) => this.locations.normalizeTechnicalCode(s.code) === loc);
      const qty = locStock?.quantity ?? 0;
      const factor = this.factorToBase(line, unit);
      if (factor == null) {
        if (qty > 0) conversionUnavailable = true;
      } else {
        totalBase += qty * factor;
      }
      const total = stockData.reduce((s, a) => s + a.quantity, 0);
      if (total > 0) {
        summaryParts.push(`${Math.round(total)} ${unitLabel(unit)}`);
      }
    }

    line.baseStockAtLocation = conversionUnavailable ? undefined : totalBase;
    line.baseStockConversionUnavailable = conversionUnavailable;
    line.stockAvailabilitySummary = summaryParts.length ? summaryParts.join(' | ') : '0';
  }

  refreshLineStockState(line: InvoiceLineDraft, locations: InvoiceLocationMap): void {
    const options = this.locations.locationsForLine(line);
    line.stockTotalForUnit = this.roundQuantity(options.reduce((sum, location) => sum + Number(location.quantity || 0), 0));

    const selected = this.locations.normalizeTechnicalCode(line.locationCode);
    const selectedOption = options.find((location) => location.code === selected);
    const bestOption = options.find((location) => Number(location.quantity || 0) > 0) ?? options[0];
    if (bestOption && (!selectedOption || Number(selectedOption.quantity || 0) <= 0)) {
      line.locationCode = bestOption.code;
      line.locationSearch = '';
    }

    line.locationLabel = this.locations.resolveLabel(line.locationCode, locations);
  }

  stockIssue(line: InvoiceLineDraft, _mode?: string): string | null {
    if (line.isService) return null;
    if (line.stockLoading) return 'invoices.stock_error.loading';
    if (line.stockError) return line.stockError;
    if (!line.productId) return 'invoices.stock_error.no_product';

    const requested = Number(line.quantity || 0);
    if (requested <= 0) return 'invoices.stock_error.invalid_qty';
    if (line.baseStockConversionUnavailable) {
      return this.translate.instant('invoices.business_item.stock_conversion_unavailable');
    }

    const factor = this.factorToBase(line, line.unit);
    if (line.baseStockAtLocation != null && factor != null) {
      const neededBase = this.roundQuantity(requested * factor);
      if (neededBase > line.baseStockAtLocation) {
        const wholeAvailable = Math.floor(line.baseStockAtLocation / factor);
        const remainderBase = line.baseStockAtLocation - wholeAvailable * factor;
        let hint = '';
        if (wholeAvailable > 0 && remainderBase > 0) {
          hint = ` (max ${wholeAvailable} ${unitLabel(line.unit)} + ${remainderBase} ${unitLabel(line.baseUnit)})`;
        } else if (wholeAvailable > 0) {
          hint = ` (max ${wholeAvailable} ${unitLabel(line.unit)})`;
        }
        return `Insufficient stock: ${line.baseStockAtLocation} ${unitLabel(line.baseUnit)} base, requested ${neededBase} ${unitLabel(line.baseUnit)} (${requested} ${unitLabel(line.unit)}).${hint}`;
      }
      return null;
    }

    const options = this.locations.locationsForLine(line);
    if (!options.length) return `No stock available for ${line.unit}.`;
    const available = options.find((location) => location.code === this.locations.normalizeTechnicalCode(line.locationCode))?.quantity ?? 0;
    if (available < requested) {
      return `Insufficient stock at ${line.locationCode || 'location'}: available ${available}, requested ${requested}.`;
    }
    return null;
  }

  private factorToBase(line: InvoiceLineDraft, unit: string): number | null {
    const key = toBackendUnit(unit);
    const factor = line.factorToBaseByUnit?.[key];
    return factor != null && Number.isFinite(factor) && factor > 0 ? factor : null;
  }

  private roundQuantity(value: number): number {
    return Math.round((Number(value || 0) + Number.EPSILON) * 1000) / 1000;
  }
}
