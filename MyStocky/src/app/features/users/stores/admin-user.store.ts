import { DestroyRef, Injectable, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { catchError, finalize, of } from 'rxjs';
import { parseError } from '../../../core/utils/store-error.util';
import { AdminUserRepository } from '../data/admin-user.repository';
import { AdminUser } from '../models/admin-user.model';
import { AdminUserListQuery } from '../models/admin-user-list-query.model';

@Injectable({ providedIn: 'root' })
export class AdminUserStore {
  private readonly repository = inject(AdminUserRepository);
  private readonly destroyRef = inject(DestroyRef);

  readonly users = signal<AdminUser[]>([]);
  readonly loading = signal(false);
  readonly error = signal<string | null>(null);
  readonly saving = signal(false);
  readonly actionError = signal<string | null>(null);
  readonly empty = computed(() => this.users().length === 0 && !this.loading());
  readonly selection = signal<{ selectedId: string | null }>({ selectedId: null });

  readonly totalElements = signal(0);
  readonly totalPages = signal(0);

  private readonly queryState = signal<AdminUserListQuery>({ page: 0, pageSize: 20 });
  readonly query = this.queryState.asReadonly();
  readonly filters = computed(() => this.queryState() as unknown as Record<string, unknown>);
  readonly pagination = computed(() => ({
    page: this.queryState().page,
    size: this.queryState().pageSize,
    total: this.totalElements(),
  }));

  updateQuery(partial: Partial<AdminUserListQuery>): void {
    this.queryState.update((current) => ({ ...current, ...partial }));
  }

  reload(): void {
    const q = this.query();
    this.loading.set(true);
    this.error.set(null);
    this.repository.list(q).pipe(
      takeUntilDestroyed(this.destroyRef),
      finalize(() => this.loading.set(false)),
      catchError((err) => {
        this.error.set(parseError(err, 'Failed to load users'));
        return of({ content: [], totalElements: 0, totalPages: 1, page: 0, pageSize: 20, hasNext: false, hasPrevious: false });
      }),
    ).subscribe((page) => {
      this.users.set(page.content);
      this.totalElements.set(page.totalElements);
      this.totalPages.set(page.totalPages);
    });
  }

  clearError(): void {
    this.error.set(null);
  }

  clearActionError(): void {
    this.actionError.set(null);
  }

  clearSelection(): void {
    this.selection.set({ selectedId: null });
  }
}
