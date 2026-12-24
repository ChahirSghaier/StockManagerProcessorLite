import { Injectable, inject } from '@angular/core';
import { forkJoin, Observable, catchError, map, of, tap } from 'rxjs';
import { toBackendUnit, toUiUnit } from '../../products/models/product.model';
import { ProductRepository } from '../../products/data/product.repository';
import { InvoiceProductContext, ProductContext, ProductSummary } from '../../products/models/product.model';
import { StockQueryService } from '../../stock/services/stock-query.service';
import { StockLocationSummary } from '../../stock/models/stock.model';
import { InvoiceLineDraft } from '../models/invoice.model';
import { InvoiceLocationMap, LocationResolver } from './location-resolver.service';
import { PricingResolver } from './pricing-resolver.service';
import { StockResolver } from './stock-resolver.service';

export { InvoiceLocationMap } from './location-resolver.service';

interface CacheEntry<T> {
  data: T;
  expiry: number;
}

@Injectable({ providedIn: 'root' })
export class InvoiceInventoryLineService {
  private readonly products = inject(ProductRepository);
  private readonly stockRepo = inject(StockQueryService);
  private readonly locations = inject(LocationResolver);
  private readonly pricing = inject(PricingResolver);
  private readonly stock = inject(StockResolver);

  private static readonly CACHE_TTL = 5 * 60 * 1000;
  private snapshotCache = new Map<string, CacheEntry<InvoiceProductContext>>();

  private cacheSnapshot(key: string, data: InvoiceProductContext): void {
    this.snapshotCache.set(key, { data, expiry: Date.now() + InvoiceInventoryLineService.CACHE_TTL });
  }

  private getCachedSnapshot(key: string): InvoiceProductContext | null {
    const entry = this.snapshotCache.get(key);
    if (entry && entry.expiry > Date.now()) return entry.data;
    this.snapshotCache.delete(key);
    return null;
  }

  private snapshotCacheKey(productId: string): string {
    return `${productId}`;
  }

  clearCache(): void {
    this.snapshotCache.clear();
  }

  loadActiveLocationMap(): Observable<InvoiceLocationMap> {
    return this.stockRepo.listActiveLocations().pipe(
      map((locList) =>
        locList.reduce<InvoiceLocationMap>((acc, location) => {
          acc[this.locations.normalizeTechnicalCode(location.code)] = location;
          return acc;
        }, {}),
      ),
      catchError(() => of({})),
    );
  }

  hydrateLine(line: InvoiceLineDraft, product: ProductSummary, locations: InvoiceLocationMap, channel = 'POS'): Observable<InvoiceLineDraft> {
    this.applyProductSnapshot(line, product, locations);
    if (!line.productId) return of(line);

    line.stockLoading = true;
    line.stockError = undefined;

    const cacheKey = this.snapshotCacheKey(line.productId);
    const cached = this.getCachedSnapshot(cacheKey);

    const snapshot$ = cached
      ? of(cached)
      : this.products.getInvoiceContext(line.productId!).pipe(
          tap((ctx) => this.cacheSnapshot(cacheKey, ctx)),
          catchError(() => of(null as InvoiceProductContext | null)),
        );

    const context$ = this.products.getProductContext(line.productId!, { channel }).pipe(
      catchError(() => of(null as ProductContext | null)),
    );

    return forkJoin([snapshot$, context$]).pipe(
      map(([ctx, productCtx]) => {
        const result = { ...line, stockLoading: false, stockError: undefined as string | undefined };
        if (ctx) {
          this.applyProductSnapshot(result, ctx.product, locations);
          if (ctx.defaultLocation && !result.locationCode) {
            result.locationCode = ctx.defaultLocation;
          }
        }
        if (productCtx) {
          this.pricing.applyProductContext(result, productCtx);
          if (ctx) {
            this.pricing.applyUnitPricing(result, ctx.product);
          }
        }
        this.stock.computeBaseStock(result);
        this.stock.refreshLineStockState(result, locations);
        return result;
      }),
      catchError(() => {
        const result = { ...line, stockLoading: false, stockError: 'Stock by location unavailable.' };
        this.stock.refreshLineStockState(result, locations);
        return of(result);
      }),
    );
  }

  applyProductSnapshot(line: InvoiceLineDraft, product: ProductSummary, locations: InvoiceLocationMap): void {
    const hierarchy = product.unitHierarchy;
    if (hierarchy) {
      line.baseUnit = hierarchy.baseUnit;
      line.availableUnits = (hierarchy.availableUnits ?? [hierarchy.baseUnit]).map((unit) => toUiUnit(unit));
      line.factorToBaseByUnit = this.pricing.buildFactorMap(hierarchy);
      line.salePricesByUnit = hierarchy.salePrices ?? {};
      line.purchasePricesByUnit = hierarchy.purchasePrices ?? {};
      line.conditioningSummary = hierarchy.conditioningSummary ?? product.conditioningSummary ?? line.conditioningSummary;
      line.salesAllowedUnits = (hierarchy.salesAllowedUnits ?? hierarchy.availableUnits ?? [hierarchy.baseUnit]).map((unit) => toUiUnit(unit));
    } else {
      const baseUnit = toUiUnit(product.unit ?? 'PIECE');
      line.baseUnit = baseUnit;
      line.availableUnits = [baseUnit];
      line.conditioningSummary = product.conditioningSummary ?? line.conditioningSummary;
      line.salesAllowedUnits = [baseUnit];
      line.salePricesByUnit = {};
      line.factorToBaseByUnit = { [toBackendUnit(baseUnit)]: 1 };
      const legacyBasePrice = product.pricing?.saleTtc ?? product.salePrice;
      if (legacyBasePrice != null && Number.isFinite(Number(legacyBasePrice))) {
        line.salePricesByUnit[toUiUnit(product.unit ?? 'PIECE')] = Number(legacyBasePrice);
      }
      line.unitLabelsByCode = { [baseUnit]: baseUnit };
    }

    if (hierarchy) {
      const labels: Record<string, string> = {};
      if (hierarchy.baseUnitLabel) labels[toUiUnit(hierarchy.baseUnit)] = hierarchy.baseUnitLabel;
      for (const rule of hierarchy.rules ?? []) {
        if (rule.fromUnitLabel) labels[toUiUnit(rule.fromUnit)] = rule.fromUnitLabel;
        if (rule.toUnitLabel) labels[toUiUnit(rule.toUnit)] = rule.toUnitLabel;
      }
      line.unitLabelsByCode = labels;
    }

    if (line.salesAllowedUnits?.length && !line.salesAllowedUnits.includes(line.unit)) {
      line.unit = line.salesAllowedUnits[0];
    }

    const stockByUnit = this.stock.mapProductStock(product, locations);
    if (Object.keys(stockByUnit).length) {
      line.stockByUnit = stockByUnit;
    }

    this.pricing.applyUnitPricing(line, product);
    this.stock.refreshLineStockState(line, locations);
  }

  onUnitChanged(line: InvoiceLineDraft, product: ProductSummary | null, locations: InvoiceLocationMap): Observable<InvoiceLineDraft> {
    if (line.productContext?.unitRules?.lockedUnit) return of(line);
    this.pricing.applyUnitPricing(line, product ?? ({} as ProductSummary));
    if (!line.productId) {
      this.stock.refreshLineStockState(line, locations);
      return of(line);
    }
    this.stock.computeBaseStock(line);
    this.stock.refreshLineStockState(line, locations);
    return of(line);
  }

  stockIssue(line: InvoiceLineDraft, _mode?: string): string | null {
    return this.stock.stockIssue(line, _mode);
  }
}
