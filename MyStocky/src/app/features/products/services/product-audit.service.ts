import { Injectable, inject, signal } from '@angular/core';
import { catchError, finalize, of, tap } from 'rxjs';
import { StockQueryService } from '../../stock/services/stock-query.service';
import { StockMovement } from '../../stock/models/stock.model';
import { ProductAuditEvent, ProductAuditFilter, ProductAuditSummary } from '../models/product-audit.model';

@Injectable({ providedIn: 'root' })
export class ProductAuditService {
  private readonly stockRepository = inject(StockQueryService);

  readonly events = signal<ProductAuditEvent[]>([]);
  readonly summary = signal<ProductAuditSummary>({
    totalIn: 0, totalOut: 0, netStock: 0, linkedInvoices: 0,
    movementCount: 0, locations: [],
    firstMovementDate: null, lastMovementDate: null,
  });
  readonly loading = signal(false);
  readonly error = signal<string | null>(null);

  private productId: string | null = null;

  load(productId: string, filter: ProductAuditFilter = {}): void {
    this.productId = productId;
    this.loading.set(true);
    this.error.set(null);

    this.stockRepository.listProductMovements(productId, {
      page: 0,
      size: 100,
      ...filter,
    })
      .pipe(
        tap((page) => {
          const events = page.content.map((m) => this.toEvent(m));
          this.events.set(events);
          this.summary.set(this.computeSummary(events));
        }),
        catchError((err) => {
          this.error.set('Failed to load product audit data');
          return of(null);
        }),
        finalize(() => this.loading.set(false)),
      )
      .subscribe();
  }

  refresh(): void {
    if (this.productId) {
      this.load(this.productId);
    }
  }

  private toEvent(m: StockMovement): ProductAuditEvent {
    return {
      id: m.id,
      type: m.referenceId || m.referenceNumber ? 'INVOICE' : 'STOCK_MOVEMENT',
      movementType: m.type,
      quantity: m.quantite,
      unit: m.unite,
      source: m.localisationSource,
      destination: m.localisationDestination,
      referenceId: m.referenceId,
      referenceNumber: m.referenceNumber,
      referenceType: m.factureType,
      amount: undefined,
      vatRate: m.tauxTva,
      userId: m.userId,
      performedBy: m.performedBy,
      notes: m.notes,
      createdAt: m.createdAt ?? new Date().toISOString(),
    };
  }

  private computeSummary(events: ProductAuditEvent[]): ProductAuditSummary {
    const locationSet = new Set<string>();
    let totalIn = 0;
    let totalOut = 0;
    let linkedInvoices = 0;
    let firstDate: string | null = null;
    let lastDate: string | null = null;

    for (const e of events) {
      const qty = Number(e.quantity ?? 0);
      if (e.movementType === 'IN' || e.movementType === 'INITIALIZATION' || e.movementType === 'ENTREE' || e.movementType === 'INITIALISATION') {
        totalIn += qty;
      } else if (e.movementType === 'OUT' || e.movementType === 'SORTIE') {
        totalOut += qty;
      }
      if (e.referenceId || e.referenceNumber) linkedInvoices++;
      if (e.source) locationSet.add(e.source);
      if (e.destination) locationSet.add(e.destination);
      if (!firstDate || e.createdAt < firstDate) firstDate = e.createdAt;
      if (!lastDate || e.createdAt > lastDate) lastDate = e.createdAt;
    }

    return {
      totalIn,
      totalOut,
      netStock: totalIn - totalOut,
      linkedInvoices,
      movementCount: events.length,
      locations: Array.from(locationSet),
      firstMovementDate: firstDate,
      lastMovementDate: lastDate,
    };
  }
}
