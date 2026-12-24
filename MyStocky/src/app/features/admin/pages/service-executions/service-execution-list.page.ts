import { CommonModule } from '@angular/common';
import { ChangeDetectionStrategy, Component, OnInit, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';
import { BusinessSearchToolbarComponent } from '../../../../shared/business-search/business-search-toolbar.component';
import { EmptyStateComponent } from '../../../../shared/ui/empty-state.component';
import { ErrorStateComponent } from '../../../../shared/ui/error-state.component';
import { PageHeaderComponent } from '../../../../shared/ui/page-header.component';
import { SkeletonListComponent } from '../../../../shared/ui/skeleton-list.component';
import { ServiceExecutionStore } from '../../stores/service-execution.store';
import { ServiceExecutionStatus } from '../../models/service-execution.model';

@Component({
  selector: 'app-service-execution-list-page',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    CommonModule, RouterLink, TranslatePipe,
    PageHeaderComponent, EmptyStateComponent, ErrorStateComponent, SkeletonListComponent,
    BusinessSearchToolbarComponent,
  ],
  template: `
    <app-page-header
      [eyebrow]="'admin.service_executions.list.eyebrow' | translate"
      [title]="'admin.service_executions.list.title' | translate"
      [description]="'admin.service_executions.list.desc' | translate"
    >
      <a class="smp-action-primary" routerLink="/app/admin/service-executions/new">
        {{ 'admin.service_executions.list.new_btn' | translate }}
      </a>
    </app-page-header>

    <div class="smp-card" *ngIf="store.listError() as msg">
      <app-error-state [title]="'common.error' | translate" [description]="msg" [retryLabel]="'common.retry' | translate" (retry)="store.reload()" />
    </div>

    <div class="filter-pills">
      <button type="button" [class.active]="status() === ''" (click)="setStatus('')">{{ 'admin.service_executions.list.all' | translate }}</button>
      <button type="button" [class.active]="status() === 'PLANNED'" (click)="setStatus('PLANNED')">{{ 'admin.service_executions.status_planned' | translate }}</button>
      <button type="button" [class.active]="status() === 'IN_PROGRESS'" (click)="setStatus('IN_PROGRESS')">{{ 'admin.service_executions.status_in_progress' | translate }}</button>
      <button type="button" [class.active]="status() === 'DONE'" (click)="setStatus('DONE')">{{ 'admin.service_executions.status_done' | translate }}</button>
      <button type="button" [class.active]="status() === 'CANCELLED'" (click)="setStatus('CANCELLED')">{{ 'admin.service_executions.status_cancelled' | translate }}</button>
    </div>

    <app-business-search-toolbar
      [searchTerm]="search()"
      [totalElements]="store.totalElements()"
      [totalPages]="store.totalPages()"
      [page]="store.queryState().page"
      [pageSize]="store.queryState().pageSize"
      [placeholder]="'shared.data_table_search_ph' | translate"
      (searchChange)="onSearch($event)"
      (pageChange)="changePage($event)"
    />

    <app-skeleton-list *ngIf="store.listLoading()" [rows]="5" />

    <div class="execution-grid" *ngIf="!store.listLoading() && store.executions().length; else emptyState">
      <div class="execution-row head">
        <span>{{ 'admin.service_executions.list.col_id' | translate }}</span>
        <span>{{ 'admin.service_executions.list.col_service' | translate }}</span>
        <span>{{ 'admin.service_executions.list.col_invoice' | translate }}</span>
        <span>{{ 'admin.service_executions.list.col_status' | translate }}</span>
        <span>{{ 'admin.service_executions.list.col_created' | translate }}</span>
        <span></span>
      </div>
      <a class="execution-row" *ngFor="let e of store.executions(); trackBy: trackById" [routerLink]="['/app/admin/service-executions', e.id]">
        <strong>{{ e.id.slice(0, 8) }}...</strong>
        <span>{{ e.serviceLabel || e.serviceCode }}</span>
        <span>{{ e.invoiceId ? (e.invoiceId.slice(0, 8) + '...') : '-' }}</span>
        <span class="status-badge" [class]="statusClass(e.status)">{{ statusLabel(e.status) }}</span>
        <span>{{ e.createdAt | date:'short' }}</span>
        <span class="row-arrow">&rarr;</span>
      </a>
    </div>

    <ng-template #emptyState>
      <app-empty-state
        icon="SV"
        [title]="'admin.service_executions.list.empty_title' | translate"
        [description]="'admin.service_executions.list.empty_desc' | translate"
      />
    </ng-template>
  `,
  styles: [`
    .filter-pills { display:flex; flex-wrap:wrap; gap:6px; margin-bottom:8px; }
    .filter-pills button { padding:6px 12px; border:1px solid var(--smp-border); border-radius:999px; background:var(--smp-surface); color:var(--smp-muted); font-weight:750; font-size:.8rem; cursor:pointer; transition:all .15s; }
    .filter-pills button.active { background:var(--smp-primary); border-color:var(--smp-primary); color:#fff; }
    .filter-pills button:hover:not(.active) { border-color:var(--smp-primary); color:var(--smp-primary); }
    .execution-grid { display:grid; gap:8px; }
    .execution-row { display:grid; grid-template-columns:100px 1fr 120px 130px 150px 30px; gap:12px; align-items:center; padding:12px 14px; border:1px solid var(--smp-border); border-radius:14px; background:var(--smp-surface-soft); color:var(--smp-text); text-decoration:none; transition:all .15s; }
    .execution-row:hover:not(.head) { transform:translateY(-1px); box-shadow:var(--smp-shadow-soft); border-color:var(--smp-primary); }
    .execution-row.head { background:var(--smp-surface); font-size:.8rem; color:var(--smp-muted); font-weight:800; pointer-events:none; }
    .status-badge { padding:4px 10px; border-radius:999px; font-size:.75rem; font-weight:800; text-align:center; }
    .status-badge.planned { background:#F3E5F5; color:#7B1FA2; }
    .status-badge.in_progress { background:#FFF8E1; color:#F57F17; }
    .status-badge.done { background:#E8F5E9; color:#2E7D32; }
    .status-badge.cancelled { background:#FFEBEE; color:#C62828; }
    .row-arrow { color:var(--smp-muted); font-size:1.1rem; }
    @media(max-width:1180px) { .execution-row { grid-template-columns:1fr 1fr; } .execution-row.head { display:none; } }
  `],
})
export class ServiceExecutionListPage implements OnInit {
  private readonly translate = inject(TranslateService);
  readonly store = inject(ServiceExecutionStore);

  readonly search = signal('');
  readonly status = signal<string>('');

  ngOnInit(): void { this.store.reload(); }

  onSearch(term: string): void {
    this.search.set(term);
    this.syncQueryAndLoad(0);
  }

  changePage(page: number): void {
    this.syncQueryAndLoad(page);
  }

  setStatus(s: string): void {
    this.status.set(s);
    this.syncQueryAndLoad(0);
  }

  private syncQueryAndLoad(page: number): void {
    this.store.updateQuery({
      page,
      search: this.search() || undefined,
      status: this.status() || undefined,
    });
    this.store.reload();
  }

  readonly trackById = (_i: number, e: { id: string }) => e.id;

  statusClass(s: ServiceExecutionStatus): string {
    if (s === 'IN_PROGRESS') return 'in_progress';
    return s.toLowerCase();
  }

  statusLabel(s: ServiceExecutionStatus): string {
    return this.translate.instant(`admin.service_executions.status_${this.statusKey(s)}`);
  }

  private statusKey(s: ServiceExecutionStatus): string {
    switch (s) {
      case 'IN_PROGRESS': return 'in_progress';
      default: return s.toLowerCase();
    }
  }
}
