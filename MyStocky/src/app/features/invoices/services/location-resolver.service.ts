import { Injectable, inject } from '@angular/core';
import { TranslateService } from '@ngx-translate/core';
import { StockLocationSummary } from '../../stock/models/stock.model';
import { InvoiceLineDraft, InvoiceLineStockLocation } from '../models/invoice.model';

export type InvoiceLocationMap = Record<string, StockLocationSummary>;

@Injectable({ providedIn: 'root' })
export class LocationResolver {
  private readonly translate = inject(TranslateService);

  normalizeTechnicalCode(locationCode?: string): string {
    return String(locationCode || '')
      .trim()
      .toUpperCase();
  }

  resolveLabel(locationCode: string | undefined, locations: InvoiceLocationMap): string {
    const code = this.normalizeTechnicalCode(locationCode);
    const configured = locations[code];
    if (configured?.label) return configured.label;
    if (code.includes('AISLE')) return this.translate.instant('stock.location_names.aisle');
    if (code.includes('HOME')) return this.translate.instant('stock.location_names.home');
    if (code.includes('STORE')) return this.translate.instant('stock.location_names.store');
    return this.translate.instant('invoices.business_item.location_undefined');
  }

  labelFor(locationCode: string, fallback: string, locations: InvoiceLocationMap): string {
    const code = this.normalizeTechnicalCode(locationCode);
    if (locations[code]?.label) return locations[code].label;
    if (code.includes('AISLE') || code.includes('STORE') || code.includes('HOME')) {
      return this.resolveLabel(code, locations);
    }
    return fallback || code;
  }

  locationsForLine(line: InvoiceLineDraft): InvoiceLineStockLocation[] {
    return line.stockByUnit?.[String(line.unit || '').toUpperCase()] ?? [];
  }
}
