import { Injectable, computed, inject, signal } from '@angular/core';
import { catchError, of, Observable, tap } from 'rxjs';
import { InvoiceListFilter, InvoiceRepository } from '../data/invoice.repository';
import { InvoiceListQuery } from '../models/invoice-list-query.model';
import { InvoiceListSummary, InvoiceSummary } from '../models/invoice.model';

@Injectable({ providedIn: 'root' })
export class InvoiceFacadeService {
  private readonly repository = inject(InvoiceRepository);

  private readonly state = signal<InvoiceListQuery>({ page: 0, pageSize: 20 });

  readonly query = this.state.asReadonly();
  readonly invoices = signal<InvoiceSummary[]>([]);
  readonly summary = signal<InvoiceListSummary | null>(null);
  readonly loading = signal(false);
  readonly error = signal<string | null>(null);
  readonly totalElements = signal(0);
  readonly totalPages = signal(0);
  readonly page = computed(() => this.query().page);
  readonly pageSize = computed(() => this.query().pageSize);

  load(page = 0, pageSize = 20, filter: InvoiceListFilter = {}): void {
    this.state.set({ page, pageSize, ...filter });
    this.reload();
  }

  loadByQuery(query: InvoiceListQuery): void {
    this.state.set(query);
    this.reload();
  }

  updateQuery(partial: Partial<InvoiceListQuery>): void {
    this.state.update((current) => ({ ...current, ...partial }));
  }

  reload(): void {
    const query = this.state();
    this.loading.set(true);
    this.error.set(null);
    this.repository
      .listByQuery(query)
      .pipe(
        catchError(() => {
          this.error.set('Factures indisponibles. Verifiez authentification et backend.');
          return of({ content: [], totalElements: 0, totalPages: 0, page: 0, pageSize: 20, hasNext: false, hasPrevious: false, summary: undefined });
        }),
      )
      .subscribe((page) => {
        this.invoices.set(page.content ?? []);
        this.summary.set(page.summary ?? null);
        this.totalElements.set(page.totalElements ?? 0);
        this.totalPages.set(page.totalPages ?? 0);
        this.loading.set(false);
      });
  }

  deleteInvoice(invoiceId: string): Observable<void> {
    return this.repository.delete(invoiceId).pipe(
      tap(() => {
        this.reload();
      })
    );
  }
}
