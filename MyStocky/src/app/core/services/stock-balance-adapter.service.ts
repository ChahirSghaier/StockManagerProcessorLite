import { Injectable, inject } from '@angular/core';
import { Observable, catchError, map, of, forkJoin } from 'rxjs';
import { StockBalanceService } from '../../features/stock/services/stock-balance.service';
import { StockQueryService } from '../../features/stock/services/stock-query.service';
import { StockLocationSummary } from '../../features/stock/models/stock.model';
import { StockBalancePerLocation } from '../../features/stock/models/stock-balance.model';

@Injectable({ providedIn: 'root' })
export class StockBalanceAdapterService {
  private readonly stockBalanceRepo = inject(StockBalanceService);
  private readonly stockRepo = inject(StockQueryService);

  /**
   * Returns location summaries with quantities sourced from StockBalance
   * and config (label, type, active) from StockLocation.
   *
   * **Fallback**: if the StockBalance endpoint is unreachable, falls back
   * to the legacy StockInfo-based `listActiveLocations()`.
   */
  getLocationSummary(): Observable<StockLocationSummary[]> {
    return forkJoin({
      balance: this.stockBalanceRepo.getPerLocationSummary().pipe(
        catchError(() => of(null as StockBalancePerLocation[] | null))
      ),
      config: this.stockRepo.listActiveLocations().pipe(
        catchError(() => of([] as StockLocationSummary[]))
      ),
    }).pipe(
      map(({ balance, config }) => {
        if (!balance) {
          return config;
        }
        return this.merge(balance, config);
      })
    );
  }

  private merge(
    balance: StockBalancePerLocation[],
    config: StockLocationSummary[]
  ): StockLocationSummary[] {
    const balanceMap = new Map(
      balance.map((b) => [b.locationCode, b])
    );
    const seen = new Set<string>();

    const merged = config.map((loc) => {
      seen.add(loc.code);
      const b = balanceMap.get(loc.code);
      if (!b) return loc;
      return {
        ...loc,
        totalQuantity: b.totalQuantity,
        productCount: b.productCount,
      };
    });

    for (const b of balance) {
      if (!seen.has(b.locationCode)) {
        merged.push({
          code: b.locationCode,
          label: b.locationCode,
          totalQuantity: b.totalQuantity,
          productCount: b.productCount,
          movementCount: 0,
          configured: false,
          active: true,
          displayOrder: 0,
          childrenCount: 0,
        });
      }
    }

    return merged;
  }
}
