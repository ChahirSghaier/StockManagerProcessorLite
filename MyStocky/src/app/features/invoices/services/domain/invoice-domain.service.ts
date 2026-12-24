import { Injectable, inject } from '@angular/core';
import { switchMap, Observable, of } from 'rxjs';
import { ProductRepository } from '../../../products/data/product.repository';
import { ProductSummary, toBackendUnit, toUiUnit } from '../../../products/models/product.model';
import { Customer } from '../../models/customer.model';
import { InvoiceLineDraft, InvoiceCreateRequest, InvoiceParty } from '../../models/invoice.model';
import { ServiceType } from '../../models/service-definition.model';
import { InvoiceItem, InvoiceComposition, classifyInvoiceComposition } from '../../models/invoice-item.model';
import { InvoiceInventoryLineService, InvoiceLocationMap } from '../invoice-inventory-line.service';
import { PricingResolver } from '../pricing-resolver.service';
import { MoneyDecimal } from '../../../../core/utils/money-decimal';
import { StockResolver } from '../stock-resolver.service';
import { ServiceRegistry } from '../service-registry.service';
import { BillingEngine } from '../billing/billing-engine.service';
import { BillingItem, ProductBillingItem, ServiceBillingItem } from '../billing/billing-item';
import { BillingStrategyType } from '../billing/billing-strategy';
import { DefaultLocationService } from '../../../../core/services/default-location.service';
import { allowedInvoiceUnits } from '../../utils/invoice-unit-policy.util';

export interface ValidationError {
  code: string;
  message: string;
}

export interface InvoiceValidationResult {
  valid: boolean;
  composition: InvoiceComposition;
  errors: ValidationError[];
}

@Injectable({ providedIn: 'root' })
export class InvoiceDomainService {
  private readonly products = inject(ProductRepository);
  private readonly inventory = inject(InvoiceInventoryLineService);
  private readonly pricing = inject(PricingResolver);
  private readonly stock = inject(StockResolver);
  private readonly serviceRegistry = inject(ServiceRegistry);
  private readonly billingEngine = inject(BillingEngine);
  private readonly defaultLoc = inject(DefaultLocationService);

  private get defaultLocationCode(): string {
    return this.defaultLoc.defaultCode;
  }

  roundTnd(val: number): number {
    return Number(Math.round(Number(val + 'e3')) + 'e-3');
  }

  private resolveLocationCode(locationMap: InvoiceLocationMap): string {
    const code = this.defaultLocationCode;
    if (!code) return code;
    const normalized = code.toUpperCase().trim();
    if (locationMap[normalized]) return normalized;
    const match = Object.values(locationMap).find(
      (loc) => loc.type?.toUpperCase() === normalized || loc.code.toUpperCase().includes(normalized) || normalized.includes(loc.code.toUpperCase()),
    );
    return match?.code ?? code;
  }

  resolveProductSaleUnit(product: ProductSummary, requestedUnit?: string): string | null {
    const hierarchy = product.unitHierarchy;
    const baseUnit = toUiUnit(hierarchy?.baseUnit ?? product.unit ?? 'PIECE');
    const allowed = [...new Set((
      hierarchy?.salesAllowedUnits
      ?? hierarchy?.availableUnits
      ?? [baseUnit]
    ).filter(Boolean).map(toUiUnit))];
    if (allowed.length === 0) return null;

    const preferred = toUiUnit(requestedUnit ?? hierarchy?.defaultSaleUnit ?? baseUnit);
    if (requestedUnit) return allowed.includes(preferred) ? preferred : null;
    return allowed.includes(preferred) ? preferred : allowed[0];
  }

  addProductLine(
    lines: InvoiceLineDraft[],
    product: ProductSummary,
    locationMap: InvoiceLocationMap,
    quantity = 1,
    requestedUnit?: string,
  ): number | undefined {
    if (!Number.isFinite(quantity) || quantity <= 0) return undefined;
    const unit = this.resolveProductSaleUnit(product, requestedUnit);
    if (!unit) return undefined;

    const existingIndex = lines.findIndex((line) =>
      line.productId === product.id
      && toBackendUnit(line.unit) === toBackendUnit(unit),
    );
    const existing = lines[existingIndex];

    if (existing) {
      existing.quantity += quantity;
      this.stock.refreshLineStockState(existing, locationMap);
      return undefined;
    }

    const hierarchy = product.unitHierarchy;
    const allowed = [...new Set((
      hierarchy?.salesAllowedUnits
      ?? hierarchy?.availableUnits
      ?? [hierarchy?.baseUnit ?? product.unit ?? 'PIECE']
    ).filter(Boolean).map(toUiUnit))];

    const draft: InvoiceLineDraft = {
      productId: product.id,
      designation: product.designation,
      unit,
      quantity,
      unitPrice: null,
      unitPriceUnavailable: true,
      locationCode: this.resolveLocationCode(locationMap),
      conditioningSummary: product.conditioningSummary,
      baseUnit: toUiUnit(hierarchy?.baseUnit ?? product.unit ?? 'PIECE'),
      availableUnits: allowed,
      salesAllowedUnits: allowed,
      salePricesByUnit: hierarchy?.salePrices ?? {},
      salePriceAmountsByUnit: hierarchy?.salePriceAmountsByUnit ?? {},
      baseSalePriceAmount: product.salePriceAmount ?? null,
      baseSalePriceLegacy: product.pricing?.saleTtc ?? product.salePrice ?? null,
      pricingSchemaVersion: product.pricingSchemaVersion ?? product.pricing?.pricingSchemaVersion,
      unitPricingSchemaVersion: hierarchy?.unitPricingSchemaVersion,
      currencyCode: product.salePriceAmount?.currency ?? product.pricing?.currency ?? hierarchy?.currencyCode,
      unitLabelsByCode: this.unitLabels(hierarchy),
    };

    this.pricing.applyUnitPricing(draft, product);
    lines.push(draft);
    return lines.length - 1;
  }

  addManualLine(lines: InvoiceLineDraft[], locationMap: InvoiceLocationMap = {}): void {
    lines.push({
      designation: '',
      unit: 'PIECE',
      quantity: 1,
      unitPrice: 0,
      locationCode: this.resolveLocationCode(locationMap),
    });
  }

  addServiceLine(lines: InvoiceLineDraft[], type: ServiceType, unitPrice?: number): void {
    const svc = this.serviceRegistry.get(type);
    if (!svc.config.isActive) return;
    lines.push({
      isService: true,
      serviceType: type,
      designation: this.serviceRegistry.getDefaultDesignation(type),
      unit: svc.unit,
      quantity: 1,
      unitPrice: unitPrice ?? svc.config.defaultUnitPrice ?? svc.defaultUnitPrice,
      locationCode: 'SERVICE',
    });
  }

  removeLine(lines: InvoiceLineDraft[], index: number): void {
    lines.splice(index, 1);
  }

  incrementLineQuantity(lines: InvoiceLineDraft[], index: number, locationMap: InvoiceLocationMap): void {
    const line = lines[index];
    if (!line) return;
    line.quantity += 1;
    this.stock.refreshLineStockState(line, locationMap);
  }

  decrementLineQuantity(lines: InvoiceLineDraft[], index: number, locationMap: InvoiceLocationMap): void {
    const line = lines[index];
    if (!line || line.quantity <= 1) return;
    line.quantity -= 1;
    this.stock.refreshLineStockState(line, locationMap);
  }

  searchLineProduct(lines: InvoiceLineDraft[], index: number): Observable<ProductSummary[]> {
    const term = lines[index]?.designation?.trim();
    if (!term) return of([]);
    return this.products.search(term, 0, 4).pipe(
      switchMap((page) => of(page.content ?? [])),
    );
  }

  linkLineToProduct(lines: InvoiceLineDraft[], index: number, product: ProductSummary, locationMap: InvoiceLocationMap): number | undefined {
    const line = lines[index];
    if (!line) return undefined;

    const unit = this.resolveProductSaleUnit(product);
    if (!unit) return undefined;
    line.productId = product.id;
    line.designation = product.designation;
    const hierarchy = product.unitHierarchy;
    const allowed = [...new Set((
      hierarchy?.salesAllowedUnits
      ?? hierarchy?.availableUnits
      ?? [hierarchy?.baseUnit ?? product.unit ?? 'PIECE']
    ).filter(Boolean).map(toUiUnit))];
    line.unit = unit;
    line.salePricesByUnit = hierarchy?.salePrices ?? {};
    line.salePriceAmountsByUnit = hierarchy?.salePriceAmountsByUnit ?? {};
    line.baseSalePriceAmount = product.salePriceAmount ?? null;
    line.baseSalePriceLegacy = product.pricing?.saleTtc ?? product.salePrice ?? null;
    line.pricingSchemaVersion = product.pricingSchemaVersion ?? product.pricing?.pricingSchemaVersion;
    line.unitPricingSchemaVersion = hierarchy?.unitPricingSchemaVersion;
    line.currencyCode = product.salePriceAmount?.currency ?? product.pricing?.currency ?? hierarchy?.currencyCode;
    this.pricing.applyUnitPricing(line, product);
    line.locationCode = line.locationCode || this.resolveLocationCode(locationMap);
    line.conditioningSummary = product.conditioningSummary;
    line.baseUnit = toUiUnit(hierarchy?.baseUnit ?? product.unit ?? 'PIECE');
    line.availableUnits = allowed;
    line.salesAllowedUnits = allowed;
    line.salePricesByUnit = hierarchy?.salePrices ?? {};
    line.unitLabelsByCode = this.unitLabels(hierarchy);

    return index;
  }

  onLineUnitChanged(lines: InvoiceLineDraft[], index: number, locationMap: InvoiceLocationMap): Observable<InvoiceLineDraft | undefined> {
    const line = lines[index];
    if (!line) return of(undefined);

    if (line.productId) this.pricing.applyDraftUnitPricing(line);
    this.inventory.onUnitChanged(line, null, locationMap);
    return of(line);
  }

  clearLineSuggestions(suggestions: Record<number, ProductSummary[]>, index: number): Record<number, ProductSummary[]> {
    if (!suggestions[index]?.length) return suggestions;
    const next = { ...suggestions };
    delete next[index];
    return next;
  }

  clearAll(lines: InvoiceLineDraft[], suggestions: Record<number, ProductSummary[]>): { lines: InvoiceLineDraft[]; suggestions: Record<number, ProductSummary[]> } {
    return { lines: [], suggestions: {} };
  }

  composition(lines: InvoiceLineDraft[]): InvoiceComposition {
    return classifyInvoiceComposition(this.toInvoiceItems(lines));
  }

  validate(lines: InvoiceLineDraft[]): InvoiceValidationResult {
    const errors: ValidationError[] = [];
    const activeBillableServices = this.serviceRegistry.getActiveBillableServiceTypes();

    if (lines.length === 0) {
      errors.push({ code: 'EMPTY_LINES', message: 'invoices.sale_page.msg_add_line' });
    }

    const hasProduct = lines.some((l) => !!l.productId);
    const hasService = lines.some((l) => l.isService && l.serviceType && activeBillableServices.has(l.serviceType));

    if (!hasProduct && !hasService) {
      errors.push({ code: 'NO_PRODUCT_OR_SERVICE', message: 'invoices.validation.require_product_or_service' });
    }

    const hasActiveService = lines.some((l) => l.isService && l.serviceType && activeBillableServices.has(l.serviceType));
    if (lines.some((l) => l.isService) && !hasActiveService) {
      errors.push({ code: 'INACTIVE_SERVICE', message: 'invoices.validation.inactive_service' });
    }

    for (const line of lines.filter((item) => !!item.productId)) {
      const allowed = allowedInvoiceUnits(line);
      const allowedUnits = allowed.map((unit) => toBackendUnit(unit));
      if (!allowedUnits.includes(toBackendUnit(line.unit))) {
        errors.push({ code: 'UNIT_NOT_ALLOWED', message: 'invoices.validation.unit_not_allowed' });
      }
      if (!this.hasUsableSalePrice(line)) {
        errors.push({ code: 'UNIT_PRICE_MISSING', message: 'invoices.validation.unit_price_missing' });
      }
    }

    const allZero = lines.length > 0 && lines.every((line) => line.unitPriceAmount
      ? line.unitPriceAmount.value?.isZero() === true
      : line.unitPrice != null && (line.quantity * line.unitPrice) <= 0);
    if (lines.length > 0 && allZero) {
      errors.push({ code: 'TOTAL_ZERO', message: 'invoices.sale_page.msg_total_zero' });
    }

    return {
      valid: errors.length === 0,
      composition: this.composition(lines),
      errors,
    };
  }

  lineTotal(line: InvoiceLineDraft): number {
    // Exact Money v2 values are rendered and totaled through lineTotalDecimal().
    if (line.unitPriceAmount) return 0;
    const raw = line.quantity * Number(line.unitPrice ?? 0);
    return this.roundTnd(raw);
  }

  totalTTC(lines: InvoiceLineDraft[]): number | MoneyDecimal | null {
    if (lines.some((line) => line.unitPriceAmount != null)) {
      const exactLines = lines.map((line) => this.lineTotalDecimal(line));
      if (exactLines.some((total) => total == null)) return null;
      return exactLines.reduce<MoneyDecimal>((sum, total) => sum.add(total as MoneyDecimal), MoneyDecimal.ZERO);
    }
    const sum = lines.reduce((acc, line) => acc + this.lineTotal(line), 0);
    return this.roundTnd(sum);
  }

  lineTotalDecimal(line: InvoiceLineDraft): MoneyDecimal | null {
    if (!Number.isFinite(line.quantity) || line.quantity < 0 || line.unitPriceUnavailable) return null;
    const quantity = MoneyDecimal.fromNumber(line.quantity);
    if (line.unitPriceAmount) {
      return line.unitPriceAmount.value?.multiply(quantity) ?? null;
    }
    if (line.unitPrice == null || !Number.isFinite(line.unitPrice) || line.unitPrice < 0) return null;
    return MoneyDecimal.fromNumber(line.unitPrice).multiply(quantity);
  }

  hasSalePrice(product: ProductSummary, unit: string): boolean {
    const line: InvoiceLineDraft = {
      productId: product.id,
      designation: product.designation,
      unit,
      quantity: 1,
      unitPrice: null,
      unitPriceUnavailable: true,
      salePricesByUnit: product.unitHierarchy?.salePrices ?? {},
      salePriceAmountsByUnit: product.unitHierarchy?.salePriceAmountsByUnit ?? {},
    };
    this.pricing.applyUnitPricing(line, product);
    return this.hasUsableSalePrice(line);
  }

  detectType(lines: InvoiceLineDraft[]): BillingStrategyType {
    const hasProduct = lines.some((l) => !!l.productId);
    const hasService = lines.some((l) => l.isService);
    if (hasProduct && hasService) return 'MIXED';
    if (hasService) return 'SERVICE_ONLY';
    return 'PRODUCT_ONLY';
  }

  createBillingRequest(lines: InvoiceLineDraft[], invoiceDate: string, customer?: Customer): InvoiceCreateRequest {
    const validation = this.validate(lines);
    if (!validation.valid) {
      throw new Error(validation.errors.map((error) => error.code).join(', '));
    }
    const items = this.draftsToItems(lines);
    const type = this.detectType(lines);

    if (customer && (!Number.isSafeInteger(customer.id) || customer.id! <= 0)) {
      throw new Error('CUSTOMER_SELECTION_INVALID');
    }

    const acheteur: InvoiceParty | undefined = customer ? {
      nom: customer.fullName,
      customerId: customer.id,
    } : undefined;

    const base: InvoiceCreateRequest = {
      typeFacture: 'VENTE',
      numeroFacture: `FACT-${Date.now()}`,
      dateEmission: invoiceDate,
      creationEnAttente: true,
      acheteur,
    };

    return this.billingEngine.process(items, base, type);
  }

  private draftsToItems(lines: InvoiceLineDraft[]): BillingItem[] {
    return lines.map((line) => {
      if (line.isService) {
        return new ServiceBillingItem(
          line.serviceType ?? 'SERVICE',
          line.designation,
          line.quantity,
          line.unitPrice ?? 0,
          line.lineId,
        );
      }
      return new ProductBillingItem(
        line.productId ?? '',
        line.designation,
        line.unit,
        line.locationCode ?? this.defaultLocationCode,
        line.quantity,
        line.unitPrice,
        line.lineId,
        line.unitPriceAmount,
      );
    });
  }

  private toInvoiceItems(lines: InvoiceLineDraft[]): InvoiceItem[] {
    return lines.map((l) => {
      // Composition only consumes item kinds; exact money stays on the billing path.
      const total = l.unitPriceAmount ? 0 : this.lineTotal(l);
      return l.productId
        ? { kind: 'PRODUCT' as const, label: l.designation, productId: l.productId, quantity: l.quantity, unitPrice: l.unitPriceAmount ? 0 : Number(l.unitPrice ?? 0), total, unit: l.unit, locationCode: l.locationCode ?? '' }
        : { kind: 'SERVICE' as const, label: l.designation, serviceId: l.serviceType!, designation: l.designation, quantity: l.quantity, unitPrice: Number(l.unitPrice ?? 0), total };
    });
  }

  private hasUsableSalePrice(line: InvoiceLineDraft): boolean {
    if (line.unitPriceUnavailable) return false;
    if (line.unitPriceAmount) {
      const amount = line.unitPriceAmount;
      return amount.value != null
        && (amount.state === 'QUALIFIED' || amount.state === 'CONFIGURED_ZERO')
        && amount.basis === 'TTC'
        && !!amount.currency
        && /^[A-Z]{3}$/.test(amount.currency)
        && (!line.currencyCode || amount.currency === line.currencyCode.toUpperCase())
        && !amount.value.isNegative();
    }
    return line.unitPrice != null && Number.isFinite(line.unitPrice) && line.unitPrice >= 0;
  }

  private unitLabels(hierarchy: ProductSummary['unitHierarchy']): Record<string, string> {
    const labels: Record<string, string> = {};
    if (hierarchy?.baseUnitLabel) labels[toUiUnit(hierarchy.baseUnit)] = hierarchy.baseUnitLabel;
    for (const rule of hierarchy?.rules ?? []) {
      if (rule.fromUnitLabel) labels[toUiUnit(rule.fromUnit)] = rule.fromUnitLabel;
      if (rule.toUnitLabel) labels[toUiUnit(rule.toUnit)] = rule.toUnitLabel;
    }
    return labels;
  }

  hydrateLineStock(lines: InvoiceLineDraft[], clientLineId: string, product: ProductSummary, locationMap: InvoiceLocationMap): Observable<InvoiceLineDraft | undefined> {
    const line = lines.find((l) => l.clientLineId === clientLineId);
    if (!line || !line.productId) return of(undefined);
    return this.inventory.hydrateLine(line, product, locationMap, 'POS');
  }
}
