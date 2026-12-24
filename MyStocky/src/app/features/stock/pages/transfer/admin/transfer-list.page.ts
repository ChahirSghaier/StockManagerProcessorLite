import { CommonModule } from '@angular/common';
import { ChangeDetectionStrategy, Component, OnInit, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';
import { BusinessSearchToolbarComponent } from '../../../../../shared/business-search/business-search-toolbar.component';
import { EmptyStateComponent } from '../../../../../shared/ui/empty-state.component';
import { ErrorStateComponent } from '../../../../../shared/ui/error-state.component';
import { PageHeaderComponent } from '../../../../../shared/ui/page-header.component';
import { SkeletonListComponent } from '../../../../../shared/ui/skeleton-list.component';
import { TransferStore } from '../../../stores/transfer.store';
import { TransferOrderStatus } from '../../../models/transfer.model';

@Component({
  selector: 'app-transfer-list-page',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    CommonModule, RouterLink, TranslatePipe,
    BusinessSearchToolbarComponent,
    PageHeaderComponent, EmptyStateComponent, ErrorStateComponent, SkeletonListComponent,
  ],
  template: `
    <app-page-header
      [eyebrow]="'stock.transfers.list.eyebrow' | translate"
      [title]="'stock.transfers.list.title' | translate"
      [description]="'stock.transfers.list.desc' | translate"
    >
      <a class="smp-action-primary" routerLink="/app/stock/transfers/new">
        {{ 'stock.transfers.list.new_btn' | translate }}
      </a>
    </app-page-header>

    <div class="filter-pills">
      <button type="button" [class.active]="statusFilter() === 'ALL'" (click)="setStatusFilter('ALL')">{{ 'stock.transfers.list.all' | translate }}</button>
      <button type="button" [class.active]="statusFilter() === 'DRAFT'" (click)="setStatusFilter('DRAFT')">{{ 'stock.transfers.status_draft' | translate }}</button>
      <button type="button" [class.active]="statusFilter() === 'COMPLETED'" (click)="setStatusFilter('COMPLETED')">{{ 'stock.transfers.status_completed' | translate }}</button>
      <button type="button" [class.active]="statusFilter() === 'CANCELLED'" (click)="setStatusFilter('CANCELLED')">{{ 'stock.transfers.status_cancelled' | translate }}</button>
    </div>

    <div class="smp-card" *ngIf="store.listError() as msg">
      <app-error-state [title]="'common.error' | translate" [description]="msg" [retryLabel]="'common.retry' | translate" (retry)="load()" />
    </div>

    <app-business-search-toolbar
      [searchTerm]="search()"
      [totalElements]="store.totalElements()"
      [totalPages]="store.totalPages()"
      [page]="store.page()"
      [pageSize]="store.pageSize()"
      [placeholder]="'stock.transfers.search_placeholder' | translate"
      (searchChange)="onSearch($event)"
      (pageChange)="changePage($event)"
    />

    <app-skeleton-list *ngIf="store.listLoading()" [rows]="5" />

    <div class="transfer-grid" *ngIf="!store.listLoading() && store.transfers().length; else emptyState">
      <div class="transfer-row head">
        <span>{{ 'stock.transfers.list.col_id' | translate }}</span>
        <span>{{ 'stock.transfers.list.col_source' | translate }}</span>
        <span>{{ 'stock.transfers.list.col_dest' | translate }}</span>
        <span>{{ 'stock.transfers.list.col_status' | translate }}</span>
        <span>{{ 'stock.transfers.list.col_lines' | translate }}</span>
        <span>{{ 'stock.transfers.list.col_created' | translate }}</span>
        <span></span>
      </div>
      <a class="transfer-row" *ngFor="let t of store.transfers(); trackBy: trackById" [routerLink]="['/app/stock/transfers', t.transferId]">
        <strong>{{ t.transferId.slice(0, 8) }}...</strong>
        <span>{{ t.sourceLocation }}</span>
        <span>{{ t.destinationLocation }}</span>
        <span class="status-badge" [class]="statusClass(t.status)">{{ statusLabel(t.status) }}</span>
        <span>{{ t.lines.length }}</span>
        <span>{{ t.createdAt | date:'short' }}</span>
        <span class="row-arrow">→</span>
      </a>
    </div>

    <ng-template #emptyState>
      <app-empty-state
        icon="TR"
        [title]="'stock.transfers.list.empty_title' | translate"
        [description]="'stock.transfers.list.empty_desc' | translate"
      />
    </ng-template>
  `,
  styles: [`
    .filter-pills { display:flex; flex-wrap:wrap; gap:6px; margin-bottom:16px; }
    .filter-pills button { padding:6px 12px; border:1px solid var(--smp-border); border-radius:999px; background:var(--smp-surface); color:var(--smp-muted); font-weight:750; font-size:.8rem; cursor:pointer; transition:all .15s; }
    .filter-pills button.active { background:var(--smp-primary); border-color:var(--smp-primary); color:#fff; }
    .filter-pills button:hover:not(.active) { border-color:var(--smp-primary); color:var(--smp-primary); }
    .transfer-grid { display:grid; gap:8px; }
    .transfer-row { display:grid; grid-template-columns:100px 130px 130px 110px 60px 150px 30px; gap:12px; align-items:center; padding:12px 14px; border:1px solid var(--smp-border); border-radius:14px; background:var(--smp-surface-soft); color:var(--smp-text); text-decoration:none; transition:all .15s; }
    .transfer-row:hover:not(.head) { transform:translateY(-1px); box-shadow:var(--smp-shadow-soft); border-color:var(--smp-primary); }
    .transfer-row.head { background:var(--smp-surface); font-size:.8rem; color:var(--smp-muted); font-weight:800; pointer-events:none; }
    .status-badge { padding:4px 10px; border-radius:999px; font-size:.75rem; font-weight:800; text-align:center; }
    .status-badge.draft { background:#F3E5F5; color:#7B1FA2; }
    .status-badge.completed { background:#E8F5E9; color:#2E7D32; }
    .status-badge.cancelled { background:#FFEBEE; color:#C62828; }
    .row-arrow { color:var(--smp-muted); font-size:1.1rem; }
    @media(max-width:1180px) { .transfer-row { grid-template-columns:1fr 1fr; } .transfer-row.head { display:none; } }
  `],
})
export class TransferListPage implements OnInit {
  private readonly translate = inject(TranslateService);
  readonly store = inject(TransferStore);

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

  readonly trackById = (_i: number, t: { transferId: string }) => t.transferId;

  statusClass(s: TransferOrderStatus): string {
    return s.toLowerCase();
  }

  statusLabel(s: TransferOrderStatus): string {
    return this.translate.instant(`stock.transfers.status_${s.toLowerCase()}`);
  }
}
