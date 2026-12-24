import { Injectable, computed, inject, signal } from '@angular/core';
import { catchError, of } from 'rxjs';
import { CustomerRepository } from './customer.repository';
import { CustomerListQuery } from '../models/customer-list-query.model';
import { Customer } from './customer.models';

@Injectable({ providedIn: 'root' })
export class CustomerFacadeService {
  private readonly repository = inject(CustomerRepository);

  private readonly state = signal<CustomerListQuery>({ page: 0, pageSize: 20 });

  readonly query = this.state.asReadonly();
  readonly customers = signal<Customer[]>([]);
  readonly loading = signal(false);
  readonly error = signal<string | null>(null);
  readonly totalElements = signal(0);
  readonly totalPages = signal(0);
  readonly page = computed(() => this.query().page);
  readonly pageSize = computed(() => this.query().pageSize);

  updateQuery(partial: Partial<CustomerListQuery>): void {
    this.state.update((current) => ({ ...current, ...partial }));
  }

  reload(): void {
    const query = this.state();
    this.loading.set(true);
    this.error.set(null);
    this.repository.listByQuery(query).pipe(
      catchError(() => {
        this.error.set('Client indisponible. Verifier authentification et backend.');
        return of({ content: [], page: 0, pageSize: 20, totalElements: 0, totalPages: 0, hasNext: false, hasPrevious: false });
      }),
    ).subscribe((page) => {
      this.customers.set(page.content ?? []);
      this.totalElements.set(page.totalElements ?? 0);
      this.totalPages.set(page.totalPages ?? 0);
      this.loading.set(false);
    });
  }
}
