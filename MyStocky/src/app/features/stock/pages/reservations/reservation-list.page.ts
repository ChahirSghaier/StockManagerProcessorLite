import { CommonModule } from '@angular/common';
import { ChangeDetectionStrategy, Component, OnInit, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';
import { AuthSessionService } from '../../../../core/services/auth-session.service';
import { BusinessSearchToolbarComponent } from '../../../../shared/business-search/business-search-toolbar.component';
import { EmptyStateComponent } from '../../../../shared/ui/empty-state.component';
import { ErrorStateComponent } from '../../../../shared/ui/error-state.component';
import { PageHeaderComponent } from '../../../../shared/ui/page-header.component';
import { SkeletonListComponent } from '../../../../shared/ui/skeleton-list.component';
import { InventoryReservationStore } from '../../stores/inventory-reservation.store';
import { ReservationStatus } from '../../models/reservation.model';

@Component({
  selector: 'app-reservation-list-page',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    CommonModule, RouterLink, TranslatePipe,
    BusinessSearchToolbarComponent,
    PageHeaderComponent, EmptyStateComponent, ErrorStateComponent, SkeletonListComponent,
  ],
  template: `
    <app-page-header
      [eyebrow]="'stock.reservations.list.eyebrow' | translate"
      [title]="'stock.reservations.list.title' | translate"
      [description]="'stock.reservations.list.desc' | translate"
    >
      <a class="smp-action-primary" routerLink="/app/stock/reservations/new">
        {{ 'stock.reservations.list.new_btn' | translate }}
      </a>
    </app-page-header>

    <div class="smp-card" *ngIf="store.listError() as msg">
      <app-error-state [title]="'common.error' | translate" [description]="msg" [retryLabel]="'common.retry' | translate" (retry)="load()" />
    </div>

    <div class="filter-pills">
      <button type="button" [class.active]="statusFilter() === 'ALL'" (click)="setStatusFilter('ALL')">{{ 'stock.reservations.list.all' | translate }}</button>
      <button type="button" [class.active]="statusFilter() === 'ACTIVE'" (click)="setStatusFilter('ACTIVE')">{{ 'stock.reservations.status_active' | translate }}</button>
      <button type="button" [class.active]="statusFilter() === 'CONSUMED'" (click)="setStatusFilter('CONSUMED')">{{ 'stock.reservations.status_consumed' | translate }}</button>
      <button type="button" [class.active]="statusFilter() === 'CANCELLED'" (click)="setStatusFilter('CANCELLED')">{{ 'stock.reservations.status_cancelled' | translate }}</button>
      <button type="button" [class.active]="statusFilter() === 'EXPIRED'" (click)="setStatusFilter('EXPIRED')">{{ 'stock.reservations.status_expired' | translate }}</button>
    </div>

    <app-business-search-toolbar
      [searchTerm]="search()"
      [totalElements]="store.totalElements()"
      [totalPages]="store.totalPages()"
      [page]="store.query().page"
      [pageSize]="store.query().pageSize"
      [placeholder]="'stock.reservations.list.search_ph' | translate"
      (searchChange)="onSearch($event)"
      (pageChange)="changePage($event)"
    />

    <app-skeleton-list *ngIf="store.listLoading()" [rows]="6" />

    <div class="reservation-grid" *ngIf="!store.listLoading() && store.reservations().length; else emptyState">
      <div class="reservation-row head">
        <span>{{ 'stock.reservations.list.col_product' | translate }}</span>
        <span>{{ 'stock.reservations.list.col_qty' | translate }}</span>
        <span>{{ 'stock.reservations.list.col_unit' | translate }}</span>
        <span>{{ 'stock.reservations.list.col_status' | translate }}</span>
        <span>{{ 'stock.reservations.list.col_created' | translate }}</span>
        <span>{{ 'stock.reservations.list.col_expires' | translate }}</span>
        <span></span>
      </div>
      <a class="reservation-row" *ngFor="let r of store.reservations(); trackBy: trackById" [routerLink]="['/app/stock/reservations', r.id]">
        <strong>{{ r.productId }}</strong>
        <b>{{ r.quantity }}</b>
        <span>{{ r.unit }}</span>
        <span class="status-badge" [class]="statusClass(r.status)">{{ statusLabel(r.status) }}</span>
        <span>{{ r.createdAt | date:'short' }}</span>
        <span>{{ r.expiresAt ? (r.expiresAt | date:'short') : ('—') }}</span>
        <span class="row-arrow">→</span>
      </a>
    </div>

    <ng-template #emptyState>
      <app-empty-state
        icon="RES"
        [title]="'stock.reservations.list.empty_title' | translate"
        [description]="'stock.reservations.list.empty_desc' | translate"
      />
    </ng-template>
  `,
  styles: [`
    .filter-pills { display:flex; flex-wrap:wrap; gap:6px; margin-bottom:16px; }
    .filter-pills button { padding:6px 12px; border:1px solid var(--smp-border); border-radius:999px; background:var(--smp-surface); color:var(--smp-muted); font-weight:750; font-size:.8rem; cursor:pointer; transition:all .15s; }
    .filter-pills button.active { background:var(--smp-primary); border-color:var(--smp-primary); color:#fff; }
    .filter-pills button:hover:not(.active) { border-color:var(--smp-primary); color:var(--smp-primary); }
    .reservation-grid { display:grid; gap:8px; }
    .reservation-row { display:grid; grid-template-columns:minmax(140px,1fr) 80px 100px 110px 150px 150px 30px; gap:12px; align-items:center; padding:12px 14px; border:1px solid var(--smp-border); border-radius:14px; background:var(--smp-surface-soft); color:var(--smp-text); text-decoration:none; transition:all .15s; }
    .reservation-row:hover:not(.head) { transform:translateY(-1px); box-shadow:var(--smp-shadow-soft); border-color:var(--smp-primary); }
    .reservation-row.head { background:var(--smp-surface); font-size:.8rem; color:var(--smp-muted); font-weight:800; pointer-events:none; }
    .status-badge { padding:4px 10px; border-radius:999px; font-size:.75rem; font-weight:800; text-align:center; }
    .status-badge.active { background:#E8F5E9; color:#2E7D32; }
    .status-badge.consumed { background:#E3F2FD; color:#1565C0; }
    .status-badge.cancelled { background:#FFF3E0; color:#E65100; }
    .status-badge.expired { background:#FFEBEE; color:#C62828; }
    .row-arrow { color:var(--smp-muted); font-size:1.1rem; }
    @media(max-width:1180px) { .reservation-row { grid-template-columns:1fr 1fr; } .reservation-row.head { display:none; } }
  `],
})
export class ReservationListPage implements OnInit {
  private readonly translate = inject(TranslateService);
  readonly session = inject(AuthSessionService);
  readonly store = inject(InventoryReservationStore);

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

  readonly trackById = (_i: number, r: { id: string }) => r.id;

  statusClass(s: ReservationStatus): string { return s.toLowerCase(); }

  statusLabel(s: ReservationStatus): string {
    return this.translate.instant(`stock.reservations.status_${s.toLowerCase()}`);
  }
}
