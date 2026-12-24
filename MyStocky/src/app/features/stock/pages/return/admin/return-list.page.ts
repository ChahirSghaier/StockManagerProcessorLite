import { CommonModule } from '@angular/common';
import { ChangeDetectionStrategy, Component, OnInit, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';
import { BusinessSearchToolbarComponent } from '../../../../../shared/business-search/business-search-toolbar.component';
import { EmptyStateComponent } from '../../../../../shared/ui/empty-state.component';
import { ErrorStateComponent } from '../../../../../shared/ui/error-state.component';
import { PageHeaderComponent } from '../../../../../shared/ui/page-header.component';
import { SkeletonListComponent } from '../../../../../shared/ui/skeleton-list.component';
import { ReturnStore } from '../../../stores/return.store';
import { ReturnOrderStatus } from '../../../models/return.model';

@Component({
  selector: 'app-return-list-page',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    CommonModule, RouterLink, TranslatePipe,
    BusinessSearchToolbarComponent,
    PageHeaderComponent, EmptyStateComponent, ErrorStateComponent, SkeletonListComponent,
  ],
  template: `
    <app-page-header
      [eyebrow]="'stock.returns.list.eyebrow' | translate"
      [title]="'stock.returns.list.title' | translate"
      [description]="'stock.returns.list.desc' | translate"
    >
      <a class="smp-action-primary" routerLink="/app/stock/returns/new">
        {{ 'stock.returns.list.new_btn' | translate }}
      </a>
    </app-page-header>

    <div class="smp-card" *ngIf="store.listError() as msg">
      <app-error-state [title]="'common.error' | translate" [description]="msg" [retryLabel]="'common.retry' | translate" (retry)="load()" />
    </div>

    <div class="filter-pills" role="group" [attr.aria-label]="'stock.returns.list.filter_label' | translate">
      <button type="button" [class.active]="statusFilter() === 'ALL'" [attr.aria-pressed]="statusFilter() === 'ALL'" (click)="setStatusFilter('ALL')">{{ 'stock.returns.list.all' | translate }}</button>
      <button type="button" [class.active]="statusFilter() === 'DRAFT'" [attr.aria-pressed]="statusFilter() === 'DRAFT'" (click)="setStatusFilter('DRAFT')">{{ 'stock.returns.status_draft' | translate }}</button>
      <button type="button" [class.active]="statusFilter() === 'CONFIRMED'" [attr.aria-pressed]="statusFilter() === 'CONFIRMED'" (click)="setStatusFilter('CONFIRMED')">{{ 'stock.returns.status_confirmed' | translate }}</button>
      <button type="button" [class.active]="statusFilter() === 'COMPLETED'" [attr.aria-pressed]="statusFilter() === 'COMPLETED'" (click)="setStatusFilter('COMPLETED')">{{ 'stock.returns.status_completed' | translate }}</button>
      <button type="button" [class.active]="statusFilter() === 'CANCELLED'" [attr.aria-pressed]="statusFilter() === 'CANCELLED'" (click)="setStatusFilter('CANCELLED')">{{ 'stock.returns.status_cancelled' | translate }}</button>
    </div>

    <app-business-search-toolbar
      [searchTerm]="search()"
      [totalElements]="store.totalElements()"
      [totalPages]="store.totalPages()"
      [page]="store.query().page"
      [pageSize]="store.query().pageSize"
      [placeholder]="'stock.returns.search_placeholder' | translate"
      (searchChange)="onSearch($event)"
      (pageChange)="changePage($event)"
    />

    <app-skeleton-list *ngIf="store.listLoading()" [rows]="5" />

    <div class="return-grid" *ngIf="!store.listLoading() && store.returns().length; else emptyState">
      <div class="return-row head">
        <span>{{ 'stock.returns.list.col_id' | translate }}</span>
        <span>{{ 'stock.returns.list.col_direction' | translate }}</span>
        <span>{{ 'stock.returns.list.col_warehouse' | translate }}</span>
        <span>{{ 'stock.returns.list.col_status' | translate }}</span>
        <span>{{ 'stock.returns.list.col_lines' | translate }}</span>
        <span>{{ 'stock.returns.list.col_created' | translate }}</span>
        <span></span>
      </div>
      <a class="return-row" *ngFor="let r of store.returns(); trackBy: trackById" [routerLink]="['/app/stock/returns', r.returnOrderId]">
        <strong [attr.data-label]="'stock.returns.list.col_id' | translate"><bdi dir="ltr">{{ r.returnOrderId }}</bdi></strong>
        <span [attr.data-label]="'stock.returns.list.col_direction' | translate">{{ directionLabel(r.direction) }}</span>
        <span [attr.data-label]="'stock.returns.list.col_warehouse' | translate">{{ r.locationCode }}</span>
        <span [attr.data-label]="'stock.returns.list.col_status' | translate">
          <span class="status-badge" [class]="statusClass(r.status)">{{ statusLabel(r.status) }}</span>
        </span>
        <span [attr.data-label]="'stock.returns.list.col_lines' | translate">{{ r.lines.length }}</span>
        <span [attr.data-label]="'stock.returns.list.col_created' | translate">{{ r.createdAt | date:'short' }}</span>
        <span class="row-arrow" aria-hidden="true">→</span>
      </a>
    </div>

    <ng-template #emptyState>
      <app-empty-state
        icon="RT"
        [title]="'stock.returns.list.empty_title' | translate"
        [description]="'stock.returns.list.empty_desc' | translate"
      />
    </ng-template>
  `,
  styles: [`
    .filter-pills { display:flex; flex-wrap:wrap; gap:6px; margin-bottom:16px; }
    .filter-pills button { padding:6px 12px; border:1px solid var(--smp-border); border-radius:999px; background:var(--smp-surface); color:var(--smp-muted); font-weight:750; font-size:.8rem; cursor:pointer; transition:all .15s; }
    .filter-pills button.active { background:var(--smp-primary); border-color:var(--smp-primary); color:#fff; }
    .filter-pills button:hover:not(.active) { border-color:var(--smp-primary); color:var(--smp-primary); }
    .return-grid { display:grid; gap:8px; }
    .return-row { display:grid; grid-template-columns:minmax(150px,1.4fr) minmax(130px,1.2fr) minmax(110px,1fr) minmax(100px,.9fr) 60px minmax(130px,1fr) 24px; gap:12px; align-items:center; padding:12px 14px; border:1px solid var(--smp-border); border-radius:14px; background:var(--smp-surface-soft); color:var(--smp-text); text-decoration:none; transition:all .15s; }
    .return-row > * { min-width:0; overflow-wrap:anywhere; }
    .return-row:hover:not(.head) { transform:translateY(-1px); box-shadow:var(--smp-shadow-soft); border-color:var(--smp-primary); }
    .return-row.head { background:var(--smp-surface); font-size:.8rem; color:var(--smp-muted); font-weight:800; pointer-events:none; }
    .status-badge { padding:4px 10px; border-radius:999px; font-size:.75rem; font-weight:800; text-align:center; }
    .status-badge.draft { background:#F3E5F5; color:#7B1FA2; }
    .status-badge.confirmed { background:#FFF8E1; color:#F57F17; }
    .status-badge.completed { background:#E8F5E9; color:#2E7D32; }
    .status-badge.cancelled { background:#FFEBEE; color:#C62828; }
    .row-arrow { color:var(--smp-muted); font-size:1.1rem; }
    @media(max-width:1180px) {
      .return-row { grid-template-columns:repeat(2,minmax(0,1fr)); gap:10px 16px; align-items:start; }
      .return-row.head { display:none; }
      .return-row:not(.head) > *:not(.row-arrow) { display:flex; flex-direction:column; gap:3px; }
      .return-row:not(.head) [data-label]::before { content:attr(data-label); color:var(--smp-muted); font-size:.68rem; font-weight:800; text-transform:uppercase; }
      .row-arrow { display:none; }
    }
    @media(max-width:520px) {
      .return-row { grid-template-columns:minmax(0,1fr); }
      .filter-pills { gap:8px; }
      .filter-pills button { min-height:40px; }
    }
  `],
})
export class ReturnListPage implements OnInit {
  private readonly translate = inject(TranslateService);
  readonly store = inject(ReturnStore);

  readonly search = signal('');
  readonly statusFilter = signal<string>('ALL');

  ngOnInit(): void { this.load(); }

  load(): void { this.store.reload(); }

  onSearch(term: string): void {
    this.search.set(term);
    this.syncQueryAndLoad(0);
  }

  changePage(page: number): void {
    this.syncQueryAndLoad(page);
  }

  private syncQueryAndLoad(page: number): void {
    this.store.updateQuery({
      page,
      search: this.search() || undefined,
      status: this.statusFilter() !== 'ALL' ? this.statusFilter() : undefined,
    });
    this.store.reload();
  }

  setStatusFilter(status: string): void {
    this.statusFilter.set(status);
    this.syncQueryAndLoad(0);
  }

  readonly trackById = (_i: number, r: { returnOrderId: string }) => r.returnOrderId;

  statusClass(s: ReturnOrderStatus): string { return s.toLowerCase(); }

  statusLabel(s: ReturnOrderStatus): string {
    return this.translate.instant(`stock.returns.status_${s.toLowerCase()}`);
  }

  directionLabel(d: string): string {
    return this.translate.instant(`stock.returns.direction_${d.toLowerCase()}`);
  }
}
