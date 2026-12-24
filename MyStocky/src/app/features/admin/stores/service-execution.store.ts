import { DestroyRef, Injectable, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Observable, catchError, finalize, tap } from 'rxjs';
import { parseError } from '../../../core/utils/store-error.util';
import { EMPTY_PAGE } from '../../../core/models/paged-response.model';
import { ServiceExecutionService } from '../services/service-execution.service';
import { ServiceExecutionResponse, CreateServiceExecutionRequest } from '../models/service-execution.model';
import { ServiceExecutionListQuery } from '../models/service-execution-list-query.model';

const DEFAULT_QUERY: ServiceExecutionListQuery = {
  page: 0,
  pageSize: 20,
};

@Injectable({ providedIn: 'root' })
export class ServiceExecutionStore {
  private readonly service = inject(ServiceExecutionService);
  private readonly destroyRef = inject(DestroyRef);

  readonly executions = signal<ServiceExecutionResponse[]>([]);
  readonly selectedExecution = signal<ServiceExecutionResponse | null>(null);
  readonly listLoading = signal(false);
  readonly detailLoading = signal(false);
  readonly actionLoading = signal(false);
  readonly saving = signal(false);
  readonly listError = signal<string | null>(null);
  readonly detailError = signal<string | null>(null);
  readonly actionError = signal<string | null>(null);
  readonly saveError = signal<string | null>(null);
  readonly loading = computed(() => this.listLoading() || this.detailLoading() || this.actionLoading() || this.saving());
  readonly error = computed(() => this.listError() || this.detailError());
  readonly empty = computed(() => this.executions().length === 0 && !this.loading());

  readonly queryState = signal<ServiceExecutionListQuery>({ ...DEFAULT_QUERY });
  readonly totalElements = signal(0);
  readonly totalPages = signal(0);

  readonly filters = computed(() => this.queryState() as unknown as Record<string, unknown>);
  readonly pagination = computed(() => ({
    page: this.queryState().page,
    size: this.queryState().pageSize,
    total: this.totalElements(),
  }));


  updateQuery(partial: Partial<ServiceExecutionListQuery>): void {
    this.queryState.update(state => ({ ...state, ...partial }));
  }

  reload(): void {
    this.loadExecutions();
  }

  loadExecutions(): void {
    this.listLoading.set(true);
    this.listError.set(null);
    this.service.listExecutions(this.queryState()).pipe(
      takeUntilDestroyed(this.destroyRef),
      finalize(() => this.listLoading.set(false)),
      tap((page) => {
        this.executions.set(page.content);
        this.totalElements.set(page.totalElements);
        this.totalPages.set(page.totalPages);
        this.queryState.update(s => ({ ...s, page: page.page, pageSize: page.pageSize }));
      }),
      catchError((err) => {
        this.listError.set(parseError(err, 'Failed to load service executions'));
        this.executions.set([]);
        this.totalElements.set(0);
        this.totalPages.set(0);
        throw err;
      }),
    ).subscribe();
  }

  loadExecution(id: string): void {
    this.detailLoading.set(true);
    this.detailError.set(null);
    this.service.getExecution(id).pipe(
      takeUntilDestroyed(this.destroyRef),
      finalize(() => this.detailLoading.set(false)),
      tap((r) => this.selectedExecution.set(r)),
      catchError((err) => {
        this.detailError.set(parseError(err, 'Failed to load execution'));
        throw err;
      }),
    ).subscribe();
  }

  create(request: CreateServiceExecutionRequest): Observable<ServiceExecutionResponse> {
    return this.createExecution(request);
  }

  createExecution(request: CreateServiceExecutionRequest): Observable<ServiceExecutionResponse> {
    this.saving.set(true);
    this.actionError.set(null);
    this.saveError.set(null);
    return this.service.createExecution(request).pipe(
      takeUntilDestroyed(this.destroyRef),
      finalize(() => this.saving.set(false)),
      catchError((err) => {
        const msg = parseError(err, 'Failed to create execution');
        this.actionError.set(msg);
        this.saveError.set(msg);
        throw err;
      }),
    );
  }

  startExecution(id: string): Observable<ServiceExecutionResponse> {
    this.actionLoading.set(true);
    this.actionError.set(null);
    return this.service.startExecution(id).pipe(
      takeUntilDestroyed(this.destroyRef),
      finalize(() => this.actionLoading.set(false)),
      tap((r) => this.selectedExecution.set(r)),
      catchError((err) => {
        this.actionError.set(parseError(err, 'Failed to start execution'));
        throw err;
      }),
    );
  }

  completeExecution(id: string): Observable<ServiceExecutionResponse> {
    this.actionLoading.set(true);
    this.actionError.set(null);
    return this.service.completeExecution(id).pipe(
      takeUntilDestroyed(this.destroyRef),
      finalize(() => this.actionLoading.set(false)),
      tap((r) => this.selectedExecution.set(r)),
      catchError((err) => {
        this.actionError.set(parseError(err, 'Failed to complete execution'));
        throw err;
      }),
    );
  }

  cancelExecution(id: string, reason?: string): Observable<ServiceExecutionResponse> {
    this.actionLoading.set(true);
    this.actionError.set(null);
    return this.service.cancelExecution(id, reason).pipe(
      takeUntilDestroyed(this.destroyRef),
      finalize(() => this.actionLoading.set(false)),
      tap((r) => this.selectedExecution.set(r)),
      catchError((err) => {
        this.actionError.set(parseError(err, 'Failed to cancel execution'));
        throw err;
      }),
    );
  }

  delete(id: string): Observable<void> {
    return this.deleteExecution(id);
  }

  deleteExecution(id: string): Observable<void> {
    this.actionLoading.set(true);
    this.actionError.set(null);
    return this.service.deleteExecution(id).pipe(
      takeUntilDestroyed(this.destroyRef),
      finalize(() => this.actionLoading.set(false)),
      catchError((err) => {
        this.actionError.set(parseError(err, 'Failed to delete execution'));
        throw err;
      }),
    );
  }

  setPage(page: number): void { this.updateQuery({ page }); }
  select(id: string): void { this.selection.set({ selectedId: id }); }
  clearSelection(): void { this.selectedExecution.set(null); this.selection.set({ selectedId: null }); }
  clearError(): void { this.listError.set(null); this.detailError.set(null); }
  clearActionError(): void { this.actionError.set(null); this.saveError.set(null); }

  private readonly selection = signal<{ selectedId: string | null }>({ selectedId: null });
}
