import { CommonModule } from '@angular/common';
import { ChangeDetectionStrategy, Component, OnInit, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';
import { AuthSessionService } from '../../../../core/services/auth-session.service';
import { BusinessSearchToolbarComponent } from '../../../../shared/business-search/business-search-toolbar.component';
import { EmptyStateComponent } from '../../../../shared/ui/empty-state.component';
import { ErrorStateComponent } from '../../../../shared/ui/error-state.component';
import { PageHeaderComponent } from '../../../../shared/ui/page-header.component';
import { SkeletonListComponent } from '../../../../shared/ui/skeleton-list.component';
import { ReceivingStore } from '../../stores/receiving.store';
import { PurchaseOrderStatus } from '../../models/receiving.model';

@Component({
  selector: 'app-receiving-list-page',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    CommonModule, RouterLink, TranslatePipe,
    BusinessSearchToolbarComponent,
    PageHeaderComponent, EmptyStateComponent, ErrorStateComponent, SkeletonListComponent,
  ],
  template: `
    <app-page-header
      [eyebrow]="'stock.receiving.list.eyebrow' | translate"
      [title]="'stock.receiving.list.title' | translate"
      [description]="'stock.receiving.list.desc' | translate"
    >
      <a class="smp-action-primary po-create-cta" routerLink="/app/stock/receiving/new">
        <svg class="action-icon" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 1.75h5l3 3v9.5H4z"/><path d="M9 1.75v3h3M6 8h4M6 10.5h4"/></svg>
        {{ 'stock.receiving.list.new_btn' | translate }}
      </a>
    </app-page-header>

    <div class="smp-card" *ngIf="store.listError() as msg">
      <app-error-state [title]="'common.error' | translate" [description]="msg" [retryLabel]="'common.retry' | translate" (retry)="load()" />
    </div>

    <section class="decision-grid">
      <article class="decision-card">
        <span>{{ 'stock.receiving.list.all' | translate }}</span>
        <strong>{{ store.totalElements() }}</strong>
        <small>{{ 'stock.receiving.list.title' | translate }}</small>
      </article>
      <article class="decision-card warning">
        <span>{{ 'stock.receiving.status_pending' | translate }}</span>
        <strong>{{ pendingCount() }}</strong>
        <small>{{ 'stock.receiving.status_pending' | translate }}</small>
      </article>
      <article class="decision-card primary">
        <span>{{ 'stock.receiving.status_receiving' | translate }}</span>
        <strong>{{ receivingCount() }}</strong>
        <small>{{ 'stock.receiving.status_receiving' | translate }}</small>
      </article>
      <article class="decision-card success">
        <span>{{ 'stock.receiving.status_closed' | translate }}</span>
        <strong>{{ closedCount() }}</strong>
        <small>{{ 'stock.receiving.status_closed' | translate }}</small>
      </article>
    </section>

    <section class="po-tools smp-card" [attr.aria-label]="'stock.receiving.list.title' | translate">
      <div class="po-tools-heading">
        <div>
          <span class="tools-kicker">{{ 'stock.receiving.list.title' | translate }}</span>
          <strong>{{ store.totalElements() }}</strong>
          <span>{{ 'stock.receiving.list.all' | translate }}</span>
        </div>
        <span class="tools-caption">{{ 'stock.receiving.list.col_status' | translate }}</span>
      </div>
      <div class="filter-pills" role="group" [attr.aria-label]="'stock.receiving.list.col_status' | translate">
        <button type="button" [class.active]="statusFilter() === 'ALL'" [attr.aria-pressed]="statusFilter() === 'ALL'" (click)="setStatusFilter('ALL')">{{ 'stock.receiving.list.all' | translate }} ({{ store.totalElements() }})</button>
        <button type="button" [class.active]="statusFilter() === 'DRAFT'" [attr.aria-pressed]="statusFilter() === 'DRAFT'" (click)="setStatusFilter('DRAFT')">{{ 'stock.receiving.status_draft' | translate }}</button>
        <button type="button" [class.active]="statusFilter() === 'PENDING'" [attr.aria-pressed]="statusFilter() === 'PENDING'" (click)="setStatusFilter('PENDING')">{{ 'stock.receiving.status_pending' | translate }}</button>
        <button type="button" [class.active]="statusFilter() === 'APPROVED'" [attr.aria-pressed]="statusFilter() === 'APPROVED'" (click)="setStatusFilter('APPROVED')">{{ 'stock.receiving.status_approved' | translate }}</button>
        <button type="button" [class.active]="statusFilter() === 'RECEIVING'" [attr.aria-pressed]="statusFilter() === 'RECEIVING'" (click)="setStatusFilter('RECEIVING')">{{ 'stock.receiving.status_receiving' | translate }}</button>
        <button type="button" [class.active]="statusFilter() === 'CLOSED'" [attr.aria-pressed]="statusFilter() === 'CLOSED'" (click)="setStatusFilter('CLOSED')">{{ 'stock.receiving.status_closed' | translate }}</button>
        <button type="button" [class.active]="statusFilter() === 'CANCELLED'" [attr.aria-pressed]="statusFilter() === 'CANCELLED'" (click)="setStatusFilter('CANCELLED')">{{ 'stock.receiving.status_cancelled' | translate }}</button>
      </div>
      <app-business-search-toolbar
        [searchTerm]="search()"
        [totalElements]="store.totalElements()"
        [totalPages]="store.totalPages()"
        [page]="store.query().page"
        [pageSize]="store.query().pageSize"
        [placeholder]="'stock.receiving.search_placeholder' | translate"
        (searchChange)="onSearch($event)"
        (pageChange)="changePage($event)"
      />
    </section>

    <app-skeleton-list *ngIf="store.listLoading()" [rows]="6" />

    <div class="po-grid" *ngIf="!store.listLoading() && store.purchaseOrders().length">
      <div class="po-row head">
        <span>{{ 'stock.receiving.list.col_po_id' | translate }}</span>
        <span>{{ 'stock.receiving.list.col_supplier' | translate }}</span>
        <span>{{ 'stock.receiving.list.col_warehouse' | translate }}</span>
        <span>{{ 'stock.receiving.list.col_status' | translate }}</span>
        <span>{{ 'stock.receiving.list.col_lines' | translate }}</span>
        <span>{{ 'stock.receiving.list.col_created' | translate }}</span>
        <span></span>
      </div>
      <a class="po-row" *ngFor="let po of store.purchaseOrders(); trackBy: trackById" [routerLink]="['/app/stock/receiving', po.id]">
        <strong class="po-id"><small class="mobile-field-label">{{ 'stock.receiving.list.col_po_id' | translate }}</small>{{ po.id }}</strong>
        <span class="po-supplier"><small class="mobile-field-label">{{ 'stock.receiving.list.col_supplier' | translate }}</small>{{ po.supplierId }}</span>
        <span class="po-location"><small class="mobile-field-label">{{ 'stock.receiving.list.col_warehouse' | translate }}</small>{{ po.locationCode }}</span>
        <span class="po-status"><small class="mobile-field-label">{{ 'stock.receiving.list.col_status' | translate }}</small><span [ngClass]="['status-badge', statusClass(po.status)]">{{ statusLabel(po.status) }}</span></span>
        <span class="po-lines"><small class="mobile-field-label">{{ 'stock.receiving.list.col_lines' | translate }}</small>{{ po.lines.length }}</span>
        <span class="po-created"><small class="mobile-field-label">{{ 'stock.receiving.list.col_created' | translate }}</small>{{ po.createdAt | date:'medium' }}</span>
        <span class="row-arrow" aria-hidden="true">→</span>
      </a>
    </div>

    <app-empty-state *ngIf="!store.listLoading() && !store.listError() && !store.purchaseOrders().length"
        icon="PO"
        [title]="'stock.receiving.list.empty_title' | translate"
        [description]="'stock.receiving.list.empty_desc' | translate"
      >
      <a class="smp-action-primary po-create-cta" routerLink="/app/stock/receiving/new">
        <svg class="action-icon" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 1.75h5l3 3v9.5H4z"/><path d="M9 1.75v3h3M6 8h4M6 10.5h4"/></svg>
        {{ 'stock.receiving.list.new_btn' | translate }}
      </a>
    </app-empty-state>
  `,
  styles: [`
    .decision-grid { display:grid; grid-template-columns:repeat(auto-fit, minmax(180px, 1fr)); gap:12px; margin-bottom:20px; }
    .decision-card { display:grid; gap:4px; padding:14px 16px; border:1px solid var(--smp-border); border-radius:8px; background:var(--smp-surface); }
    .decision-card span { font-size:.76rem; font-weight:800; text-transform:uppercase; color:var(--smp-muted); letter-spacing:.04em; }
    .decision-card strong { font-size:1.4rem; font-weight:900; color:var(--smp-text); }
    .decision-card small { font-size:.78rem; color:var(--smp-muted); font-weight:600; }
    .decision-card.warning { border-color:color-mix(in srgb, var(--smp-warning) 35%, var(--smp-border)); }
    .decision-card.warning strong { color:var(--smp-warning); }
    .decision-card.primary { border-color:color-mix(in srgb, var(--smp-primary) 35%, var(--smp-border)); }
    .decision-card.primary strong { color:var(--smp-primary); }
    .decision-card.success { border-color:color-mix(in srgb, var(--smp-success) 35%, var(--smp-border)); }
    .decision-card.success strong { color:var(--smp-success); }
    .filter-pills { display:flex; flex-wrap:wrap; gap:6px; margin-bottom:16px; }
    .filter-pills button { padding:6px 12px; border:1px solid var(--smp-border); border-radius:6px; background:var(--smp-surface); color:var(--smp-muted); font-weight:750; font-size:.8rem; cursor:pointer; transition:background .15s,border-color .15s; }
    .filter-pills button.active { background:var(--smp-primary); border-color:var(--smp-primary); color:#fff; }
    .filter-pills button:hover:not(.active) { border-color:var(--smp-primary); color:var(--smp-primary); }
    .po-grid { display:grid; gap:8px; }
    .po-row { display:grid; grid-template-columns:minmax(140px,1.2fr) minmax(130px,1fr) minmax(100px,.8fr) 110px 55px minmax(145px,1fr) 20px; gap:10px; align-items:center; min-width:0; padding:12px 14px; border:1px solid var(--smp-border); border-radius:6px; background:var(--smp-surface); color:var(--smp-text); text-decoration:none; transition:border-color .15s,background .15s; }
    .po-row:hover:not(.head) { background:var(--smp-surface-soft); border-color:var(--smp-primary); }
    .po-row.head { background:var(--smp-surface); font-size:.8rem; color:var(--smp-muted); font-weight:800; pointer-events:none; }
    .po-row > * { min-width:0; overflow-wrap:anywhere; }
    .po-id { font-variant-numeric:tabular-nums; }
    .po-supplier,.po-location,.po-lines,.po-created { color:var(--smp-muted); font-size:.84rem; }
    .mobile-field-label { display:none; }
    .po-row:focus-visible,.filter-pills button:focus-visible { outline:3px solid var(--smp-focus-ring,var(--smp-primary)); outline-offset:2px; }
    .status-badge { padding:4px 10px; border-radius:999px; font-size:.75rem; font-weight:800; text-align:center; }
    .status-badge.draft { background:var(--smp-surface-soft); color:var(--smp-muted); }
    .status-badge.pending { background:var(--smp-warning-soft); color:var(--smp-warning); }
    .status-badge.approved { background:var(--smp-success-soft); color:var(--smp-success); }
    .status-badge.receiving { background:var(--smp-primary-soft); color:var(--smp-primary); }
    .status-badge.closed { background:var(--smp-surface-soft); color:var(--smp-text); }
    .status-badge.cancelled { background:var(--smp-danger-soft); color:var(--smp-danger); }
    .row-arrow { color:var(--smp-muted); font-size:1.1rem; }
    @media(max-width:960px) {
      .po-row.head { display:none; }
      .po-row:not(.head) { grid-template-columns:minmax(0,1fr) minmax(0,1fr); gap:10px 16px; padding:14px; }
      .po-row:not(.head) > * { display:grid; gap:3px; }
      .po-row .mobile-field-label { display:block; color:var(--smp-muted); font-size:.7rem; font-weight:750; }
      .po-row .po-id,.po-row .po-status { align-content:start; }
      .po-row .row-arrow { display:none; }
    }
    @media(max-width:520px) {
      .decision-grid { grid-template-columns:repeat(2,minmax(0,1fr)); gap:8px; }
      .decision-card { padding:11px; }
      .decision-card strong { font-size:1.2rem; }
      .po-row:not(.head) { grid-template-columns:minmax(0,1fr); }
      .filter-pills { flex-wrap:nowrap; overflow-x:auto; padding:2px; }
      .filter-pills button { white-space:nowrap; }
    }
    .decision-grid{gap:14px;margin-bottom:2px}
    .decision-card{gap:7px;min-height:112px;padding:17px;border-radius:var(--smp-radius-md)}
    .decision-card span{font-size:.68rem;letter-spacing:.06em}
    .decision-card strong{font-size:1.65rem;font-variant-numeric:tabular-nums}
    .decision-card small{font-size:.74rem}
    .po-tools{display:grid;gap:14px;padding:18px 20px;border-radius:var(--smp-radius-md)}
    .po-tools-heading{display:flex;align-items:center;justify-content:space-between;gap:12px;padding-bottom:12px;border-bottom:1px solid var(--smp-border-soft)}
    .po-tools-heading>div{display:flex;align-items:baseline;gap:9px}
    .tools-kicker{color:var(--smp-text);font-size:.84rem;font-weight:850}
    .po-tools-heading strong{color:var(--smp-primary);font-size:1.28rem;font-variant-numeric:tabular-nums}
    .po-tools-heading>div>span:last-child,.tools-caption{color:var(--smp-muted);font-size:.76rem}
    .filter-pills{gap:7px;margin:0}
    .action-icon{width:17px;height:17px;flex:0 0 17px}
    .po-create-cta{display:inline-flex;align-items:center;justify-content:center;gap:9px}
    .filter-pills button{min-height:36px;padding:7px 12px;border-radius:10px;background:var(--smp-surface-soft);font-size:.77rem;white-space:nowrap}
    .filter-pills button.active{background:var(--smp-primary);color:#fff}
    .po-grid{gap:10px}
    .po-row{grid-template-columns:minmax(130px,1.15fr) minmax(120px,1fr) minmax(90px,.75fr) minmax(125px,.8fr) 56px minmax(135px,1fr) 18px;gap:14px;min-height:76px;padding:14px 16px;border-radius:var(--smp-radius-md);border-inline-start:3px solid var(--smp-border);box-shadow:var(--smp-shadow-sm);transition:border-color .15s,background .15s,transform .15s}
    .po-row:hover:not(.head){transform:translateY(-1px);border-color:var(--smp-primary);border-inline-start-color:var(--smp-primary)}
    .po-row.head{grid-template-columns:minmax(130px,1.15fr) minmax(120px,1fr) minmax(90px,.75fr) minmax(125px,.8fr) 56px minmax(135px,1fr) 18px;display:grid;padding:0 16px 7px;border:0;background:transparent;box-shadow:none;color:var(--smp-muted);font-size:.68rem;font-weight:850;letter-spacing:.05em;text-transform:uppercase;pointer-events:none}
    .po-row.head:hover{transform:none}
    .po-id{color:var(--smp-primary);font-size:.92rem;font-weight:900}
    .po-supplier{color:var(--smp-text);font-weight:750}
    .po-location,.po-lines,.po-created{font-size:.78rem}
    .po-lines{justify-self:start;padding:5px 9px;border-radius:8px;background:var(--smp-surface-soft);color:var(--smp-text);font-weight:800;font-variant-numeric:tabular-nums}
    .status-badge{display:inline-flex;align-items:center;justify-content:center;min-height:27px;padding:5px 11px;border:1px solid transparent;font-size:.69rem;white-space:nowrap}
    .status-badge.draft{border-color:var(--smp-border);background:var(--smp-surface-soft)}
    .status-badge.pending{border-color:color-mix(in srgb,var(--smp-warning) 25%,transparent);color:var(--smp-warning-deep)}
    .status-badge.approved,.status-badge.receiving{border-color:color-mix(in srgb,var(--smp-primary) 25%,transparent)}
    .status-badge.closed{border-color:var(--smp-border);background:var(--smp-surface-soft)}
    .status-badge.cancelled{border-color:color-mix(in srgb,var(--smp-danger) 25%,transparent)}
    .row-arrow{font-size:1.25rem}
    .po-row:focus-visible,.filter-pills button:focus-visible{outline-offset:3px}
    @media(max-width:1100px){
      .po-row{grid-template-columns:minmax(110px,1fr) minmax(100px,1fr) minmax(110px,.8fr) auto 52px 18px}
      .po-row>.po-location{display:none}
      .po-row.head{grid-template-columns:minmax(110px,1fr) minmax(100px,1fr) auto 52px minmax(110px,.8fr) 18px}
      .po-row.head>span:nth-child(3){display:none}
    }
    @media(max-width:960px){
      .po-row.head{display:none}
      .po-row:not(.head){grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:12px 16px;padding:16px;border-inline-start-width:3px}
      .po-row:not(.head)>*{display:grid;gap:4px;align-content:start}
      .po-row .po-location{display:grid}
      .po-row .mobile-field-label{font-size:.66rem;letter-spacing:.04em;text-transform:uppercase}
      .po-row .po-id,.po-row .po-status{align-content:start}
      .po-row .po-lines{justify-self:start}
    }
    @media(max-width:520px){
      .decision-grid{grid-template-columns:repeat(2,minmax(0,1fr));gap:9px}
      .decision-card{min-height:100px;padding:12px;border-radius:var(--smp-radius-sm)}
      .decision-card strong{font-size:1.35rem}
      .po-tools{gap:11px;padding:14px}
      .po-tools-heading{align-items:flex-start}
      .tools-caption{display:none}
      .filter-pills{flex-wrap:nowrap;overflow-x:auto;padding:2px}
      .filter-pills button{flex:0 0 auto}
      .po-row:not(.head){grid-template-columns:minmax(0,1fr)}
      .po-row .row-arrow{display:none}
    }
  `],
})
export class ReceivingListPage implements OnInit {
  private readonly translate = inject(TranslateService);
  readonly session = inject(AuthSessionService);
  readonly store = inject(ReceivingStore);

  readonly search = signal('');
  readonly statusFilter = signal<string>('ALL');

  readonly pendingCount = computed(() =>
    this.store.purchaseOrders().filter((po) => po.status === 'PENDING' || po.status === 'DRAFT').length
  );
  readonly receivingCount = computed(() =>
    this.store.purchaseOrders().filter((po) => po.status === 'RECEIVING' || po.status === 'APPROVED').length
  );
  readonly closedCount = computed(() =>
    this.store.purchaseOrders().filter((po) => po.status === 'CLOSED').length
  );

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

  readonly trackById = (_i: number, po: { id: string }) => po.id;

  statusClass(s: PurchaseOrderStatus): string { return s.toLowerCase(); }

  statusLabel(s: PurchaseOrderStatus): string {
    return this.translate.instant(`stock.receiving.status_${s.toLowerCase()}`);
  }
}
