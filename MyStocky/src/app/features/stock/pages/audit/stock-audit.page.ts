import { CommonModule } from '@angular/common';
import { ChangeDetectionStrategy, Component, OnInit, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';
import { catchError, finalize, of } from 'rxjs';
import { AuthSessionService } from '../../../../core/services/auth-session.service';
import { PageHeaderComponent } from '../../../../shared/ui/page-header.component';
import { SkeletonListComponent } from '../../../../shared/ui/skeleton-list.component';
import { ErrorStateComponent } from '../../../../shared/ui/error-state.component';
import { EmptyStateComponent } from '../../../../shared/ui/empty-state.component';
import { SmpButtonComponent } from '../../../../shared/ui/smp-button.component';
import { SmpPaginationComponent } from '../../../../shared/ui/smp-pagination.component';
import { StockMovementService } from '../../services/stock-movement.service';
import {
  StockAuditFacets,
  StockAuditFilter,
  StockAuditMovement,
  StockAuditSummary,
} from '../../models/stock.model';

@Component({
  selector: 'app-stock-audit-page',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    CommonModule,
    FormsModule,
    RouterLink,
    TranslatePipe,
    PageHeaderComponent,
    SkeletonListComponent,
    ErrorStateComponent,
    EmptyStateComponent,
    SmpButtonComponent,
    SmpPaginationComponent,
  ],
  template: `
    <app-page-header
      [eyebrow]="'stock_audit.eyebrow' | translate"
      [title]="'stock_audit.title' | translate"
      [description]="'stock_audit.description' | translate"
    >
      <a *ngIf="isAdmin()" class="smp-action-success smp-action-sm" routerLink="/app/stock/entry">
        {{ 'stock_audit.action_entry' | translate }}
      </a>
      <a class="smp-action-danger smp-action-sm" routerLink="/app/stock/exit">
        {{ 'stock_audit.action_exit' | translate }}
      </a>
      <a *ngIf="isAdmin()" class="smp-action-warning smp-action-sm" routerLink="/app/stock/adjustment">
        {{ 'stock_audit.action_adjustment' | translate }}
      </a>
      <a class="smp-action-outline smp-action-sm" routerLink="/app/stock/inventory">
        {{ 'stock_audit.action_inventory' | translate }}
      </a>
      <button smpButton variant="secondary" size="sm" type="button" [loading]="loading()" (click)="loadAudit(page())">
        {{ 'stock.dashboard.refresh' | translate }}
      </button>
    </app-page-header>

    <!-- KPI summary strip -->
    <section class="audit-kpis" *ngIf="summary() as s">
      <div class="audit-kpi">
        <span>{{ 'stock_audit.kpi_total' | translate }}</span>
        <strong>{{ s.totalMovements }}</strong>
      </div>
      <div class="audit-kpi tone-in">
        <span>{{ 'stock_audit.kpi_entries' | translate }}</span>
        <strong>{{ s.entriesCount }}</strong>
        <small>+{{ formatQty(s.totalInQty) }}</small>
      </div>
      <div class="audit-kpi tone-out">
        <span>{{ 'stock_audit.kpi_exits' | translate }}</span>
        <strong>{{ s.exitsCount }}</strong>
        <small>-{{ formatQty(s.totalOutQty) }}</small>
      </div>
      <div class="audit-kpi tone-adj">
        <span>{{ 'stock_audit.kpi_adjustments' | translate }}</span>
        <strong>{{ s.adjustmentsCount }}</strong>
        <small>{{ s.netAdjustmentQty > 0 ? '+' : '' }}{{ formatQty(s.netAdjustmentQty) }}</small>
      </div>
      <div class="audit-kpi tone-transfer">
        <span>{{ 'stock_audit.kpi_transfers' | translate }}</span>
        <strong>{{ s.transfersCount }}</strong>
      </div>
      <div class="audit-kpi tone-partial" *ngIf="s.partialRecordsCount > 0">
        <span>{{ 'stock_audit.kpi_partial' | translate }}</span>
        <strong>{{ s.partialRecordsCount }}</strong>
        <small>{{ 'stock_audit.kpi_partial_hint' | translate }}</small>
      </div>
    </section>

    <!-- Multi-filter bar -->
    <section class="audit-filters smp-card">
      <div class="filter-grid">
        <label class="filter-field filter-search">
          <span>{{ 'stock_audit.filter_search' | translate }}</span>
          <input
            class="smp-input"
            type="search"
            name="auditSearch"
            [ngModel]="search()"
            (ngModelChange)="search.set($event)"
            (keyup.enter)="applyFilters()"
            [placeholder]="'stock_audit.filter_search_ph' | translate"
          />
        </label>

        <label class="filter-field">
          <span>{{ 'stock_audit.filter_from' | translate }}</span>
          <input class="smp-input" type="date" name="auditFrom" [ngModel]="dateFrom()" (ngModelChange)="dateFrom.set($event)" />
        </label>

        <label class="filter-field">
          <span>{{ 'stock_audit.filter_to' | translate }}</span>
          <input class="smp-input" type="date" name="auditTo" [ngModel]="dateTo()" (ngModelChange)="dateTo.set($event)" />
        </label>

        <label class="filter-field">
          <span>{{ 'stock_audit.filter_type' | translate }}</span>
          <select class="smp-input" name="auditType" [ngModel]="typeFilter()" (ngModelChange)="typeFilter.set($event)">
            <option value="">{{ 'stock_audit.all_option' | translate }}</option>
            @for (t of facets()?.types || []; track t) {
              <option [value]="t">{{ typeLabel(t) }}</option>
            }
          </select>
        </label>

        <label class="filter-field">
          <span>{{ 'stock_audit.filter_origin' | translate }}</span>
          <select class="smp-input" name="auditOrigin" [ngModel]="originFilter()" (ngModelChange)="originFilter.set($event)">
            <option value="">{{ 'stock_audit.all_option' | translate }}</option>
            @for (o of facets()?.origins || []; track o) {
              <option [value]="o">{{ o }}</option>
            }
          </select>
        </label>

        <label class="filter-field">
          <span>{{ 'stock_audit.filter_location' | translate }}</span>
          <select class="smp-input" name="auditLocation" [ngModel]="locationFilter()" (ngModelChange)="locationFilter.set($event)">
            <option value="">{{ 'stock_audit.all_option' | translate }}</option>
            @for (loc of facets()?.locations || []; track loc.code) {
              <option [value]="loc.code">{{ loc.label || loc.code }}</option>
            }
          </select>
        </label>

        <label class="filter-field">
          <span>{{ 'stock_audit.filter_category' | translate }}</span>
          <select class="smp-input" name="auditCategory" [ngModel]="categoryFilter()" (ngModelChange)="categoryFilter.set($event)">
            <option value="">{{ 'stock_audit.all_option' | translate }}</option>
            @for (cat of facets()?.categories || []; track cat.id) {
              <option [value]="cat.id">{{ cat.name }}</option>
            }
          </select>
        </label>

        <label class="filter-field">
          <span>{{ 'stock_audit.filter_product' | translate }}</span>
          <select class="smp-input" name="auditProduct" [ngModel]="productFilter()" (ngModelChange)="productFilter.set($event)">
            <option value="">{{ 'stock_audit.all_option' | translate }}</option>
            @for (prod of facets()?.products || []; track prod.id) {
              <option [value]="prod.id">{{ prod.name }} ({{ prod.sku }})</option>
            }
          </select>
        </label>

        <label class="filter-field">
          <span>{{ 'stock_audit.filter_user' | translate }}</span>
          <select class="smp-input" name="auditUser" [ngModel]="userFilter()" (ngModelChange)="userFilter.set($event)">
            <option value="">{{ 'stock_audit.all_option' | translate }}</option>
            @for (u of facets()?.users || []; track u) {
              <option [value]="u">{{ u }}</option>
            }
          </select>
        </label>
      </div>

      <div class="filter-actions">
        <button smpButton variant="primary" size="sm" type="button" (click)="applyFilters()">
          {{ 'stock_audit.apply_filters' | translate }}
        </button>
        <button smpButton variant="ghost" size="sm" type="button" (click)="resetFilters()">
          {{ 'stock_audit.reset_filters' | translate }}
        </button>
      </div>
    </section>

    <app-skeleton-list *ngIf="loading()" [rows]="6" />

    <app-error-state
      *ngIf="!loading() && error()"
      [title]="'stock_audit.error_title' | translate"
      [description]="error()!"
      [retryLabel]="'error.retry_btn' | translate"
      (retry)="loadAudit(page())"
    />

    <div class="audit-workspace" *ngIf="!loading() && !error()">
      <section class="audit-table-card smp-card">
        <app-empty-state
          *ngIf="items().length === 0"
          icon="AUD"
          [title]="'stock_audit.empty_title' | translate"
          [description]="'stock_audit.empty_desc' | translate"
        >
          <button smpButton variant="secondary" size="sm" type="button" (click)="resetFilters()">
            {{ 'stock_audit.reset_filters' | translate }}
          </button>
        </app-empty-state>

        <div class="table-scroll" *ngIf="items().length > 0">
          <table class="audit-table">
            <thead>
              <tr>
                <th>{{ 'stock_audit.col_date' | translate }}</th>
                <th>{{ 'stock_audit.col_type' | translate }}</th>
                <th>{{ 'stock_audit.col_product' | translate }}</th>
                <th>{{ 'stock_audit.col_delta' | translate }}</th>
                <th>{{ 'stock_audit.col_balances' | translate }}</th>
                <th>{{ 'stock_audit.col_location' | translate }}</th>
                <th>{{ 'stock_audit.col_origin' | translate }}</th>
                <th>{{ 'stock_audit.col_user' | translate }}</th>
              </tr>
            </thead>
            <tbody>
              @for (row of items(); track row.id) {
                <tr
                  [class.selected]="selected()?.id === row.id"
                  (click)="selected.set(row)"
                >
                  <td class="cell-date">{{ row.createdAt ? (row.createdAt | date:'short') : '—' }}</td>
                  <td>
                    <span class="type-badge" [attr.data-tone]="typeTone(row.type)">
                      {{ typeLabel(row.type) }}
                    </span>
                  </td>
                  <td>
                    <div class="prod-cell">
                      <strong>{{ row.productName }}</strong>
                      <small>{{ row.sku || '—' }}<span *ngIf="row.categoryName"> · {{ row.categoryName }}</span></small>
                    </div>
                  </td>
                  <td class="cell-delta" [attr.data-sign]="deltaSign(row)">
                    <strong>{{ formatDelta(row) }} {{ unitLabel(row.unite) }}</strong>
                    <small *ngIf="(row.conversionFactor || 1) !== 1">
                      {{ formatQty(row.enteredQuantity || 0) }} {{ unitLabel(row.enteredUnit) }} (×{{ row.conversionFactor }})
                    </small>
                  </td>
                  <td class="cell-balances">
                    <ng-container *ngIf="!row.isHistoricalPartial; else partialBadge">
                      <span>{{ formatQty(row.previousBalance ?? 0) }}</span>
                      <span class="arrow" aria-hidden="true">→</span>
                      <strong>{{ formatQty(row.newBalance ?? 0) }}</strong>
                    </ng-container>
                    <ng-template #partialBadge>
                      <span class="partial-tag">{{ 'stock_audit.partial_badge' | translate }}</span>
                    </ng-template>
                  </td>
                  <td class="cell-loc">
                    <span *ngIf="row.localisationSource">{{ row.localisationSource }}</span>
                    <span *ngIf="row.localisationSource && row.localisationDestination" class="arrow" aria-hidden="true">→</span>
                    <span *ngIf="row.localisationDestination">{{ row.localisationDestination }}</span>
                    <span *ngIf="!row.localisationSource && !row.localisationDestination">—</span>
                  </td>
                  <td>
                    <div class="origin-cell">
                      <span>{{ row.origin || '—' }}</span>
                      <small *ngIf="row.referenceNumber">{{ row.referenceNumber }}</small>
                    </div>
                  </td>
                  <td>
                    <div class="user-cell">
                      <span>{{ row.performedBy || '—' }}</span>
                      <small *ngIf="row.performedByRole">{{ row.performedByRole }}</small>
                    </div>
                  </td>
                </tr>
              }
            </tbody>
          </table>
        </div>

        <app-smp-pagination
          [page]="page()"
          [totalPages]="totalPages()"
          [totalElements]="totalElements()"
          [pageSize]="pageSize"
          (pageChange)="loadAudit($event)"
        />
      </section>

      <!-- Contextual detail dossier -->
      <aside class="audit-detail smp-card" *ngIf="selected() as d">
        <div class="detail-head">
          <div>
            <span class="type-badge" [attr.data-tone]="typeTone(d.type)">{{ typeLabel(d.type) }}</span>
            <h2>{{ d.productName }}</h2>
            <small>{{ d.sku || '—' }} · {{ d.id }}</small>
          </div>
          <button smpButton variant="icon" size="sm" type="button" [attr.aria-label]="'common.close' | translate" (click)="selected.set(null)">
            ×
          </button>
        </div>

        <div class="partial-warning" *ngIf="d.isHistoricalPartial">
          {{ 'stock_audit.partial_explanation' | translate }}
        </div>

        <dl class="detail-list">
          <div>
            <dt>{{ 'stock_audit.col_date' | translate }}</dt>
            <dd>{{ d.createdAt ? (d.createdAt | date:'medium') : '—' }}</dd>
          </div>
          <div>
            <dt>{{ 'stock_audit.col_delta' | translate }}</dt>
            <dd>{{ formatDelta(d) }} {{ unitLabel(d.unite) }}</dd>
          </div>
          <div>
            <dt>{{ 'stock_audit.detail_entered' | translate }}</dt>
            <dd>{{ formatQty(d.enteredQuantity ?? d.quantite ?? 0) }} {{ unitLabel(d.enteredUnit || d.unite) }}</dd>
          </div>
          <div>
            <dt>{{ 'stock_audit.detail_conversion' | translate }}</dt>
            <dd>×{{ d.conversionFactor ?? 1 }}</dd>
          </div>
          <div>
            <dt>{{ 'stock_audit.col_balances' | translate }}</dt>
            <dd *ngIf="!d.isHistoricalPartial">{{ formatQty(d.previousBalance ?? 0) }} → {{ formatQty(d.newBalance ?? 0) }} {{ unitLabel(d.unite) }}</dd>
            <dd *ngIf="d.isHistoricalPartial">—</dd>
          </div>
          <div>
            <dt>{{ 'stock_audit.col_location' | translate }}</dt>
            <dd>
              {{ d.localisationSource || '' }}
              <span *ngIf="d.localisationSource && d.localisationDestination"> → </span>
              {{ d.localisationDestination || '' }}
              <span *ngIf="!d.localisationSource && !d.localisationDestination">—</span>
            </dd>
          </div>
          <div *ngIf="d.supplierName">
            <dt>{{ 'stock_audit.detail_supplier' | translate }}</dt>
            <dd>{{ d.supplierName }}</dd>
          </div>
          <div>
            <dt>{{ 'stock_audit.col_origin' | translate }}</dt>
            <dd>{{ d.origin || '—' }}</dd>
          </div>
          <div *ngIf="d.referenceNumber">
            <dt>{{ 'stock_audit.detail_reference' | translate }}</dt>
            <dd>{{ d.referenceNumber }}</dd>
          </div>
          <div *ngIf="d.reason">
            <dt>{{ 'stock_audit.detail_reason' | translate }}</dt>
            <dd>{{ d.reason }}</dd>
          </div>
          <div>
            <dt>{{ 'stock_audit.col_user' | translate }}</dt>
            <dd>{{ d.performedBy || '—' }} <span *ngIf="d.performedByRole">({{ d.performedByRole }})</span></dd>
          </div>
          <div *ngIf="d.notes">
            <dt>{{ 'stock_audit.detail_notes' | translate }}</dt>
            <dd class="notes-value">{{ d.notes }}</dd>
          </div>
        </dl>

        <div class="detail-actions" *ngIf="d.produitId">
          <a class="smp-action-secondary smp-action-sm" [routerLink]="['/app/products', d.produitId]">
            {{ 'stock_audit.open_product' | translate }}
          </a>
          <a class="smp-action-ghost smp-action-sm" [routerLink]="['/app/stock/movements', d.produitId]">
            {{ 'stock_audit.product_history' | translate }}
          </a>
        </div>
      </aside>
    </div>
  `,
  styles: [`
    :host { display: block; min-width: 0; }
    .audit-kpis { display: grid; grid-template-columns: repeat(auto-fit, minmax(150px, 1fr)); gap: 10px; margin-bottom: 14px; }
    .audit-kpi { border: 1px solid var(--smp-border); border-radius: 8px; padding: 11px 13px; background: var(--smp-surface); display: grid; gap: 3px; border-inline-start: 3px solid var(--smp-primary); }
    .audit-kpi span { font-size: var(--smp-text-xs); font-weight: 700; color: var(--smp-muted); text-transform: uppercase; }
    .audit-kpi strong { font-size: 1.3rem; font-weight: 800; line-height: 1.1; }
    .audit-kpi small { font-size: var(--smp-text-xs); font-weight: 700; color: var(--smp-text-secondary); }
    .audit-kpi.tone-in { border-inline-start-color: var(--smp-success); }
    .audit-kpi.tone-in small { color: var(--smp-success-deep); }
    .audit-kpi.tone-out { border-inline-start-color: var(--smp-danger); }
    .audit-kpi.tone-out small { color: var(--smp-danger); }
    .audit-kpi.tone-adj { border-inline-start-color: var(--smp-warning); }
    .audit-kpi.tone-adj small { color: var(--smp-warning-deep); }
    .audit-kpi.tone-transfer { border-inline-start-color: var(--smp-violet); }
    .audit-kpi.tone-partial { border-inline-start-color: var(--smp-border-strong); background: var(--smp-surface-soft); }

    .audit-filters { padding: 14px; margin-bottom: 14px; display: grid; gap: 12px; }
    .filter-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(165px, 1fr)); gap: 10px; }
    .filter-search { grid-column: span 2; }
    .filter-field { display: grid; gap: 4px; min-width: 0; }
    .filter-field span { font-size: var(--smp-text-xs); font-weight: 700; color: var(--smp-muted); }
    .filter-actions { display: flex; gap: 8px; flex-wrap: wrap; justify-content: flex-end; }

    .audit-workspace { display: grid; grid-template-columns: minmax(0, 1fr); gap: 14px; align-items: start; }
    .audit-workspace:has(.audit-detail) { grid-template-columns: minmax(0, 1fr) 330px; }
    .audit-table-card { padding: 12px; min-width: 0; }
    .table-scroll { overflow-x: auto; }
    .audit-table { width: 100%; border-collapse: collapse; font-size: var(--smp-text-sm); }
    .audit-table th { text-align: start; padding: 9px 10px; font-size: var(--smp-text-xs); font-weight: 800; color: var(--smp-muted); text-transform: uppercase; border-bottom: 1px solid var(--smp-border); white-space: nowrap; }
    .audit-table td { padding: 10px; border-bottom: 1px solid var(--smp-border-soft); vertical-align: middle; }
    .audit-table tbody tr { cursor: pointer; transition: background var(--smp-transition-fast); }
    .audit-table tbody tr:hover { background: var(--smp-surface-soft); }
    .audit-table tbody tr.selected { background: var(--smp-primary-soft); }
    .cell-date { white-space: nowrap; color: var(--smp-text-secondary); }
    .prod-cell, .origin-cell, .user-cell { display: grid; gap: 2px; min-width: 0; }
    .prod-cell small, .origin-cell small, .user-cell small, .cell-delta small { color: var(--smp-muted); font-size: var(--smp-text-xs); }
    .cell-delta { white-space: nowrap; }
    .cell-delta[data-sign="pos"] strong { color: var(--smp-success-deep); }
    .cell-delta[data-sign="neg"] strong { color: var(--smp-danger); }
    .cell-balances { white-space: nowrap; }
    .cell-loc { white-space: nowrap; color: var(--smp-text-secondary); }
    .arrow { margin-inline: 4px; color: var(--smp-muted); }

    .type-badge { display: inline-flex; align-items: center; padding: 3px 8px; border-radius: 6px; font-size: var(--smp-text-xs); font-weight: 800; white-space: nowrap; background: var(--smp-surface-soft); color: var(--smp-text-secondary); border: 1px solid var(--smp-border); }
    .type-badge[data-tone="in"] { background: var(--smp-success-soft); color: var(--smp-success-deep); border-color: color-mix(in srgb, var(--smp-success) 30%, var(--smp-border)); }
    .type-badge[data-tone="out"] { background: var(--smp-danger-soft); color: var(--smp-danger); border-color: color-mix(in srgb, var(--smp-danger) 30%, var(--smp-border)); }
    .type-badge[data-tone="adj"] { background: var(--smp-warning-soft); color: var(--smp-warning-deep); border-color: color-mix(in srgb, var(--smp-warning) 35%, var(--smp-border)); }
    .type-badge[data-tone="transfer"] { background: var(--smp-violet-soft); color: var(--smp-violet); border-color: color-mix(in srgb, var(--smp-violet) 30%, var(--smp-border)); }
    .partial-tag { display: inline-flex; padding: 2px 7px; border-radius: 5px; font-size: var(--smp-text-xs); font-weight: 700; background: var(--smp-muted-soft); color: var(--smp-text-secondary); border: 1px dashed var(--smp-border-strong); }

    .audit-detail { padding: 14px; display: grid; gap: 12px; position: sticky; inset-block-start: 14px; }
    .detail-head { display: flex; justify-content: space-between; align-items: flex-start; gap: 10px; border-bottom: 1px solid var(--smp-border-soft); padding-bottom: 10px; }
    .detail-head h2 { margin: 6px 0 2px; font-size: 1rem; font-weight: 800; }
    .detail-head small { color: var(--smp-muted); font-size: var(--smp-text-xs); word-break: break-all; }
    .partial-warning { padding: 9px 11px; border-radius: 7px; border-inline-start: 3px solid var(--smp-warning); background: var(--smp-warning-soft); color: var(--smp-warning-deep); font-size: var(--smp-text-xs); font-weight: 700; line-height: 1.4; }
    .detail-list { margin: 0; display: grid; gap: 8px; }
    .detail-list > div { display: grid; gap: 2px; padding-bottom: 6px; border-bottom: 1px solid var(--smp-border-soft); }
    .detail-list dt { font-size: var(--smp-text-xs); font-weight: 700; color: var(--smp-muted); text-transform: uppercase; }
    .detail-list dd { margin: 0; font-size: var(--smp-text-sm); font-weight: 600; word-break: break-word; }
    .notes-value { white-space: pre-wrap; }
    .detail-actions { display: flex; gap: 8px; flex-wrap: wrap; }

    @media (max-width: 1120px) {
      .audit-workspace:has(.audit-detail) { grid-template-columns: minmax(0, 1fr); }
      .audit-detail { position: static; }
    }
    @media (max-width: 640px) {
      .filter-search { grid-column: auto; }
    }
  `],
})
export class StockAuditPage implements OnInit {
  private readonly service = inject(StockMovementService);
  private readonly session = inject(AuthSessionService);
  private readonly translate = inject(TranslateService);

  readonly isAdmin = computed(() => this.session.role() === 'ADMIN');
  readonly pageSize = 25;

  readonly loading = signal(false);
  readonly error = signal<string | null>(null);
  readonly items = signal<StockAuditMovement[]>([]);
  readonly summary = signal<StockAuditSummary | null>(null);
  readonly facets = signal<StockAuditFacets | null>(null);
  readonly selected = signal<StockAuditMovement | null>(null);

  readonly page = signal(0);
  readonly totalPages = signal(0);
  readonly totalElements = signal(0);

  // Filters
  readonly search = signal('');
  readonly dateFrom = signal('');
  readonly dateTo = signal('');
  readonly typeFilter = signal('');
  readonly originFilter = signal('');
  readonly locationFilter = signal('');
  readonly categoryFilter = signal('');
  readonly productFilter = signal('');
  readonly userFilter = signal('');

  ngOnInit(): void {
    this.loadAudit(0);
  }

  applyFilters(): void {
    this.loadAudit(0);
  }

  resetFilters(): void {
    this.search.set('');
    this.dateFrom.set('');
    this.dateTo.set('');
    this.typeFilter.set('');
    this.originFilter.set('');
    this.locationFilter.set('');
    this.categoryFilter.set('');
    this.productFilter.set('');
    this.userFilter.set('');
    this.selected.set(null);
    this.loadAudit(0);
  }

  loadAudit(targetPage: number): void {
    const filter: StockAuditFilter = {
      page: targetPage,
      pageSize: this.pageSize,
      search: this.search().trim() || undefined,
      dateFrom: this.dateFrom() || undefined,
      dateTo: this.dateTo() || undefined,
      type: this.typeFilter() || undefined,
      origin: this.originFilter() || undefined,
      locationCode: this.locationFilter() || undefined,
      categoryId: this.categoryFilter() || undefined,
      productId: this.productFilter() || undefined,
      user: this.userFilter() || undefined,
    };
    this.loading.set(true);
    this.error.set(null);
    this.service.auditMovements(filter).pipe(
      catchError(() => {
        this.error.set(this.translate.instant('stock_audit.load_error'));
        return of(null);
      }),
      finalize(() => this.loading.set(false)),
    ).subscribe((res) => {
      if (!res) return;
      this.items.set(res.content || []);
      this.summary.set(res.summary || null);
      this.facets.set(res.facets || null);
      this.page.set(res.page ?? 0);
      this.totalPages.set(res.totalPages ?? 0);
      this.totalElements.set(res.totalElements ?? 0);
      const cur = this.selected();
      if (cur && !(res.content || []).some(item => item.id === cur.id)) {
        this.selected.set(null);
      }
    });
  }

  typeTone(type?: string): string {
    const t = String(type || '').toUpperCase();
    if (['IN', 'ENTREE', 'INITIALIZATION'].includes(t)) return 'in';
    if (['OUT', 'SORTIE'].includes(t)) return 'out';
    if (t === 'ADJUSTMENT') return 'adj';
    if (['TRANSFER', 'TRANSFERT'].includes(t)) return 'transfer';
    return 'default';
  }

  typeLabel(type?: string): string {
    const t = String(type || '').toUpperCase();
    const key = `stock_audit.type_${t.toLowerCase()}`;
    const val = this.translate.instant(key);
    return val !== key ? val : (type || '—');
  }

  deltaSign(row: StockAuditMovement): 'pos' | 'neg' | 'zero' {
    const t = String(row.type || '').toUpperCase();
    const q = Number(row.quantite ?? 0);
    if (['OUT', 'SORTIE'].includes(t)) return 'neg';
    if (['IN', 'ENTREE', 'INITIALIZATION'].includes(t)) return 'pos';
    if (q > 0) return 'pos';
    if (q < 0) return 'neg';
    return 'zero';
  }

  formatDelta(row: StockAuditMovement): string {
    const q = Number(row.quantite ?? 0);
    const sign = this.deltaSign(row);
    const abs = this.formatQty(Math.abs(q));
    if (sign === 'pos') return `+${abs}`;
    if (sign === 'neg') return `-${abs}`;
    return abs;
  }

  formatQty(value: number): string {
    const locale = this.translate.currentLang === 'fr' ? 'fr-FR' : this.translate.currentLang === 'ar' ? 'ar-TN-u-nu-latn' : 'en-US';
    return Number(value || 0).toLocaleString(locale, { maximumFractionDigits: 3 });
  }

  unitLabel(unit?: string): string {
    if (!unit) return '';
    return this.translate.instant(unit);
  }
}
