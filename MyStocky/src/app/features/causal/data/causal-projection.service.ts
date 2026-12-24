import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable, catchError, forkJoin, map, of } from 'rxjs';
import type { ProductHealthScoreDTO } from '../../stock/models/stock-kpi.model';
import { ApiUrlService } from '../../../core/services/api-url.service';
import { PagedResponse, EMPTY_PAGE } from '../../../core/models/paged-response.model';
import { UiFormatterService } from '../../../core/services/ui-formatter.service';
import { StockBalanceAdapterService } from '../../../core/services/stock-balance-adapter.service';
import { StockQueryService } from '../../stock/services/stock-query.service';
import { StockBalanceService } from '../../stock/services/stock-balance.service';
import { StockMovement } from '../../stock/models/stock.model';
import type { CausalAnalytics, CausalGraphResponse, CausalProductBalance, CausalTimelineFilter, CausalWarehouseSummary, MovementProjection } from '../causal.model';
@Injectable({ providedIn: 'root' })
export class CausalProjectionService {
  private readonly http = inject(HttpClient);
  private readonly api = inject(ApiUrlService);
  private readonly stockRepo = inject(StockQueryService);
  private readonly balanceRepo = inject(StockBalanceService);
  private readonly balanceAdapter = inject(StockBalanceAdapterService);
  private readonly formatter = inject(UiFormatterService);

  getTimeline(filter: CausalTimelineFilter = {}): Observable<PagedResponse<MovementProjection>> {
    return this.stockRepo.listRecentMovements(filter).pipe(
      map((page) => ({
        ...page,
        content: page.content.map((m) => this.toMovementProjection(m)),
      })),
      catchError(() => of(EMPTY_PAGE as PagedResponse<MovementProjection>)),
    );
  }

  getProductMovements(productId: string, filter: CausalTimelineFilter = {}): Observable<PagedResponse<MovementProjection>> {
    return this.stockRepo.listProductMovements(productId, filter).pipe(
      map((page) => ({
        ...page,
        content: page.content.map((m) => this.toMovementProjection(m)),
      })),
      catchError(() => of(EMPTY_PAGE as PagedResponse<MovementProjection>)),
    );
  }

  getCausalGraphByMovement(movementId: string, depth = 5): Observable<CausalGraphResponse | null> {
    return this.http.get<CausalGraphResponse>(this.api.url(`/admin/intents/graph/by-movement/${movementId}`), {
      params: { depth },
    }).pipe(catchError(() => of(null)));
  }

  getWarehouseSummary(): Observable<CausalWarehouseSummary[]> {
    return this.balanceAdapter.getLocationSummary().pipe(
      map((locations) =>
        locations.map((loc) => ({
          code: loc.code,
          label: loc.label || loc.code,
          description: loc.description,
          productCount: loc.productCount,
          totalQuantity: loc.totalQuantity ?? 0,
          quantityDisplay: loc.quantitySummary,
          movementCount: loc.movementCount,
          configured: loc.configured,
          active: loc.active,
          type: loc.type,
          parentCode: loc.parentCode,
          childrenCount: loc.childrenCount,
        })),
      ),
      catchError(() => of([] as CausalWarehouseSummary[])),
    );
  }

  getWarehouseBalance(locationCode: string): Observable<CausalProductBalance[]> {
    return this.balanceRepo.findByLocationCode(locationCode).pipe(
      map((entries) =>
        entries.map((e) => ({
          productId: e.productId,
          productName: '',
          sku: undefined,
          locationCode: e.locationCode,
          locationLabel: e.locationCode,
          unit: e.baseUnit,
          quantity: e.currentQuantity,
          lastMovementTimestamp: e.lastMovementTimestamp,
        })),
      ),
      catchError(() => of([] as CausalProductBalance[])),
    );
  }

  getProductBalance(productId: string): Observable<CausalProductBalance[]> {
    return this.balanceRepo.findByProductId(productId).pipe(
      map((entries) =>
        entries.map((e) => ({
          productId: e.productId,
          productName: '',
          sku: undefined,
          locationCode: e.locationCode,
          locationLabel: e.locationCode,
          unit: e.baseUnit,
          quantity: e.currentQuantity,
          lastMovementTimestamp: e.lastMovementTimestamp,
        })),
      ),
      catchError(() => of([] as CausalProductBalance[])),
    );
  }

  getAnalytics(): Observable<CausalAnalytics> {
    return forkJoin({
      rotation: this.balanceRepo.getRotation().pipe(catchError(() => of([]))),
      deadStock: this.balanceRepo.getDeadStock().pipe(catchError(() => of([]))),
      abc: this.balanceRepo.getAbcAnalysis().pipe(catchError(() => of(null))),
      profitability: this.balanceRepo.getProductProfitability().pipe(catchError(() => of([]))),
      health: this.balanceRepo.getProductHealth().pipe(
        map((page) => page.content as ProductHealthScoreDTO[]),
        catchError(() => of([] as ProductHealthScoreDTO[])),
      ),
      recommendations: this.balanceRepo.getRecommendations().pipe(catchError(() => of(null))),
    });
  }

  getLocationMovements(locationCode: string, filter: CausalTimelineFilter = {}): Observable<PagedResponse<MovementProjection>> {
    return this.stockRepo.listLocationMovements(locationCode, filter).pipe(
      map((page) => ({
        ...page,
        content: page.content.map((m) => this.toMovementProjection(m)),
      })),
      catchError(() => of(EMPTY_PAGE as PagedResponse<MovementProjection>)),
    );
  }

  movementLocation(movement: MovementProjection): string {
    const src = movement.source || '-';
    const dst = movement.destination || '-';
    if (src !== '-' && dst !== '-' && src !== dst) {
      return this.formatter.direction(src, dst);
    }
    return dst !== '-' ? dst : src;
  }

  private toMovementProjection(m: StockMovement): MovementProjection {
    const type = (m.type ?? '').toUpperCase();
    let direction: 'IN' | 'OUT' | 'TRANSFER' = 'TRANSFER';
    if (type === 'IN' || type === 'ENTREE' || type === 'INITIALIZATION' || type === 'INITIALISATION') {
      direction = 'IN';
    } else if (type === 'OUT' || type === 'SORTIE') {
      direction = 'OUT';
    }
    return {
      id: m.id,
      productId: m.produitId ?? '',
      productSku: m.sku ?? '',
      productLabel: m.sku ?? '',
      direction,
      quantity: m.quantite ?? 0,
      unit: m.unite ?? '',
      source: m.localisationSource ?? '',
      destination: m.localisationDestination,
      originType: m.origin ?? '',
      originId: m.referenceId ?? '',
      originNumber: m.referenceNumber,
      intentKind: this.inferIntentKind(m.origin),
      timestamp: m.createdAt ?? '',
      userId: m.userId,
      performedBy: m.performedBy,
      notes: m.notes,
    };
  }

  private inferIntentKind(origin?: string): string | undefined {
    if (!origin) return undefined;
    const o = origin.toUpperCase();
    if (o === 'PURCHASE' || o === 'RECEIVING') return 'PURCHASE_RECEIPT';
    if (o === 'SALE' || o === 'SALES') return 'SALES_FULFILLMENT';
    if (o === 'TRANSFER') return 'TRANSFER_EXECUTION';
    if (o === 'RETURN') return 'RETURN_EXECUTION';
    if (o === 'MANUAL' || o === 'ADJUSTMENT' || o === 'INITIALIZATION') return 'MANUAL_ADJUSTMENT';
    return undefined;
  }

  static movementTone(type?: string): string {
    const t = (type ?? '').toUpperCase();
    if (t === 'IN' || t === 'ENTREE') return 'tone-in';
    if (t === 'OUT' || t === 'SORTIE') return 'tone-out';
    if (t === 'TRANSFER' || t === 'TRANSFERT') return 'tone-transfer';
    return 'tone-default';
  }
}
