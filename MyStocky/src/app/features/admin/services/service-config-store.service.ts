import { Injectable, computed, inject, signal } from '@angular/core';
import { catchError, of } from 'rxjs';
import { ServiceConfigListQuery } from '../../invoices/models/service-config-list-query.model';
import { ServiceConfig } from '../../invoices/models/service-config.model';
import { ServiceConfigRepository } from '../../invoices/data/service-config.repository';

@Injectable({ providedIn: 'root' })
export class ServiceConfigStore {
  private readonly repository = inject(ServiceConfigRepository);

  private readonly queryState = signal<ServiceConfigListQuery>({ page: 0, pageSize: 50 });

  readonly query = this.queryState.asReadonly();
  readonly configs = signal<ServiceConfig[]>([]);
  readonly loading = signal(false);
  readonly error = signal<string | null>(null);
  readonly totalElements = signal(0);
  readonly totalPages = signal(0);
  readonly page = computed(() => this.query().page);
  readonly pageSize = computed(() => this.query().pageSize);

  updateQuery(partial: Partial<ServiceConfigListQuery>): void {
    this.queryState.update((current) => ({ ...current, ...partial }));
  }

  reload(): void {
    const q = this.query();
    this.loading.set(true);
    this.error.set(null);
    this.repository.listByQuery(q).pipe(
      catchError(() => {
        this.error.set('Configuration des services indisponible.');
        return of({ content: [], page: 0, pageSize: 50, totalElements: 0, totalPages: 0, hasNext: false, hasPrevious: false });
      }),
    ).subscribe((page) => {
      this.configs.set(page.content ?? []);
      this.totalElements.set(page.totalElements ?? 0);
      this.totalPages.set(page.totalPages ?? 0);
      this.loading.set(false);
    });
  }

  discard(): void {
    this.reload();
  }
}
