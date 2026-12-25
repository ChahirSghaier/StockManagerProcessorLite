import { CommonModule } from '@angular/common';
import { ChangeDetectionStrategy, Component, OnInit, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';
import { AuthSessionService } from '../../../../core/services/auth-session.service';
import { SmpDetailPanelComponent, SmpFilterBarComponent, SmpFilterOption } from '../../../../design-system';
import { EmptyStateComponent } from '../../../../shared/ui/empty-state.component';
import { ErrorStateComponent } from '../../../../shared/ui/error-state.component';
import { PageHeaderComponent } from '../../../../shared/ui/page-header.component';
import { SkeletonListComponent } from '../../../../shared/ui/skeleton-list.component';
import { PurchaseOrderLineResponse, PurchaseOrderResponse, PurchaseOrderStatus, SupplierResponse } from '../../models/receiving.model';
import { ReceivingService } from '../../services/receiving.service';
import { ReceivingStore } from '../../stores/receiving.store';

@Component({
  selector: 'app-receiving-list-page',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    CommonModule,
    FormsModule,
    RouterLink,
    TranslatePipe,
    PageHeaderComponent,
    EmptyStateComponent,
    ErrorStateComponent,
    SkeletonListComponent,
    SmpFilterBarComponent,
    SmpDetailPanelComponent,
  ],
  template: `
    <app-page-header
      [eyebrow]="'stock.receiving.list.eyebrow' | translate"
      [title]="'stock.receiving.list.title' | translate"
      [description]="'stock.receiving.list.desc' | translate"
    >
      <a class="smp-action-secondary" routerLink="/app/admin/suppliers">
        {{ 'workspaces.entreprise.nav.suppliers' | translate }}
      </a>
      <a class="smp-action-secondary" routerLink="/app/invoices/purchase/create">
        {{ 'commercial.purchases.new_invoice_btn' | translate }}
      </a>
      <a class="smp-action-secondary" routerLink="/app/stock/audit">
        {{ 'commercial.purchases.stock_audit_btn' | translate }}
      </a>
      <a class="smp-action-primary po-create-cta" routerLink="/app/stock/receiving/new">
        <svg class="action-icon" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
          <path d="M4 1.75h5l3 3v9.5H4z" /><path d="M9 1.75v3h3M6 8h4M6 10.5h4" />
        </svg>
        {{ 'stock.receiving.list.new_btn' | translate }}
      </a>
    </app-page-header>

    <section class="po-pipeline" aria-label="Parcours achats">
      <div class="pipe-step"><b>1</b><span>{{ 'workspaces.purchases.step_supplier' | translate }}</span></div>
      <span class="pipe-sep" aria-hidden="true">→</span>
      <div class="pipe-step"><b>2</b><span>{{ 'workspaces.purchases.step_order' | translate }}</span></div>
      <span class="pipe-sep" aria-hidden="true">→</span>
      <div class="pipe-step"><b>3</b><span>{{ 'workspaces.purchases.step_receive' | translate }}</span></div>
      <span class="pipe-sep" aria-hidden="true">→</span>
      <div class="pipe-step"><b>4</b><span>{{ 'workspaces.purchases.step_stock' | translate }}</span></div>
      <span class="pipe-sep" aria-hidden="true">→</span>
      <div class="pipe-step"><b>5</b><span>{{ 'workspaces.purchases.step_history' | translate }}</span></div>
    </section>

    <div class="smp-card" *ngIf="store.listError() as msg">
      <app-error-state [title]="'common.error' | translate" [description]="msg" [retryLabel]="'common.retry' | translate" (retry)="load()" />
    </div>

    <section class="decision-grid">
      <article class="decision-card">
        <span>{{ 'stock.receiving.list.all' | translate }}</span>
        <strong>{{ store.totalElements() }}</strong>
      </article>
      <article class="decision-card warning">
        <span>{{ 'stock.receiving.status_pending' | translate }}</span>
        <strong>{{ pendingCount() }}</strong>
      </article>
      <article class="decision-card primary">
        <span>{{ 'workspaces.purchases.status_to_receive' | translate }}</span>
        <strong>{{ receivingCount() }}</strong>
      </article>
      <article class="decision-card success">
        <span>{{ 'workspaces.purchases.status_received' | translate }}</span>
        <strong>{{ closedCount() }}</strong>
      </article>
    </section>

    <app-smp-filter-bar
      [search]="search()"
      [placeholder]="'stock.receiving.search_placeholder' | translate"
      [ariaLabel]="'stock.receiving.list.title' | translate"
      [options]="statusOptions()"
      [activeValue]="statusFilter()"
      (searchChange)="onSearch($event)"
      (activeValueChange)="setStatusFilter($event)"
    >
      <button
        filterBarActions
        type="button"
        class="fb-refresh-btn"
        (click)="load()"
        [attr.aria-label]="'common.retry' | translate"
        [title]="'common.retry' | translate"
      >
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="15" height="15" aria-hidden="true">
          <polyline points="23 4 23 10 17 10" />
          <path d="M20.49 15a9 9 0 1 1-2.12-9.36L23 10" />
        </svg>
      </button>
    </app-smp-filter-bar>

    <section class="po-extra-filters" [attr.aria-label]="'commercial.purchases.advanced_filters' | translate">
      <label class="ef-field">
        <span>{{ 'stock.receiving.list.col_supplier' | translate }}</span>
        <select [ngModel]="supplierFilter()" (ngModelChange)="setSupplierFilter($event)" name="supplierFilter">
          <option value="">{{ 'commercial.purchases.all_suppliers' | translate }}</option>
          <option *ngFor="let sup of suppliers()" [value]="sup.id">{{ sup.name }} ({{ sup.code }})</option>
        </select>
      </label>
      <label class="ef-field">
        <span>{{ 'commercial.purchases.from_date' | translate }}</span>
        <input type="date" [ngModel]="fromDate()" (ngModelChange)="setFromDate($event)" name="fromDate" />
      </label>
      <label class="ef-field">
        <span>{{ 'commercial.purchases.to_date' | translate }}</span>
        <input type="date" [ngModel]="toDate()" (ngModelChange)="setToDate($event)" name="toDate" />
      </label>
      <button *ngIf="hasActiveFilters()" type="button" class="ef-reset-btn" (click)="resetFilters()">
        {{ 'commercial.common.reset_filters' | translate }}
      </button>
    </section>

    <app-skeleton-list *ngIf="store.listLoading()" [rows]="6" />

    <section class="po-table-wrap" *ngIf="!store.listLoading() && store.purchaseOrders().length">
      <div class="po-row head">
        <span>{{ 'stock.receiving.list.col_po_id' | translate }}</span>
        <span>{{ 'stock.receiving.list.col_supplier' | translate }}</span>
        <span>{{ 'commercial.purchases.col_expected_date' | translate }}</span>
        <span>{{ 'stock.receiving.list.col_status' | translate }}</span>
        <span>{{ 'stock.receiving.list.col_lines' | translate }}</span>
        <span class="col-num">{{ 'workspaces.purchases.total_ttc' | translate }}</span>
        <span>{{ 'stock.receiving.list.col_created' | translate }}</span>
        <span></span>
      </div>

      <div
        class="po-row"
        *ngFor="let po of store.purchaseOrders(); trackBy: trackById"
        role="button"
        tabindex="0"
        [class.selected]="selectedPoId() === po.id"
        [attr.aria-selected]="selectedPoId() === po.id"
        (click)="openPanel(po)"
        (keydown.enter)="openPanel(po)"
        (keydown.space)="$event.preventDefault(); openPanel(po)"
      >
        <strong class="po-id">
          <small class="mobile-field-label">{{ 'stock.receiving.list.col_po_id' | translate }}</small>
          {{ po.id }}
          <small class="po-inv-ref" *ngIf="po.supplierInvoiceRef">{{ po.supplierInvoiceRef }}</small>
        </strong>
        <span class="po-supplier">
          <small class="mobile-field-label">{{ 'stock.receiving.list.col_supplier' | translate }}</small>
          {{ po.supplierName || po.supplierId }}
        </span>
        <span class="po-location">
          <small class="mobile-field-label">{{ 'commercial.purchases.col_expected_date' | translate }}</small>
          {{ po.expectedDate ? (po.expectedDate | date:'dd/MM/yyyy') : '—' }}
          <small class="po-inv-ref">{{ po.locationCode }}</small>
        </span>
        <span class="po-status">
          <small class="mobile-field-label">{{ 'stock.receiving.list.col_status' | translate }}</small>
          <span [ngClass]="['status-badge', statusClass(po.status)]">{{ statusLabel(po.status) }}</span>
        </span>
        <span class="po-lines-cell" [title]="progressTitle(po)">
          <small class="mobile-field-label">{{ 'stock.receiving.list.col_lines' | translate }}</small>
          <span class="po-lines">{{ progressText(po) }}</span>
          <span class="po-mini-bar" aria-hidden="true">
            <span class="po-mini-fill" [class.done]="progressPercent(po) >= 100" [style.width.%]="progressPercent(po)"></span>
          </span>
        </span>
        <span class="po-total col-num">
          <small class="mobile-field-label">{{ 'workspaces.purchases.total_ttc' | translate }}</small>
          {{ (po.totalTTC ?? 0) | number:'1.2-3' }} {{ po.currency || 'TND' }}
        </span>
        <span class="po-created">
          <small class="mobile-field-label">{{ 'stock.receiving.list.col_created' | translate }}</small>
          {{ po.createdAt | date:'dd/MM/yy' }}
        </span>
        <span class="row-actions-inline" (click)="$event.stopPropagation()">
          <a *ngIf="canReceive(po)" class="po-quick-rcv" [routerLink]="['/app/stock/receiving', po.id]">
            {{ 'workspaces.purchases.quick_receive_btn' | translate }}
          </a>
          <span class="row-arrow" aria-hidden="true">›</span>
        </span>
      </div>
    </section>

    <footer class="po-pagination" *ngIf="!store.listLoading() && store.totalPages() > 1">
      <button type="button" class="pg-btn" [disabled]="store.query().page <= 0" (click)="changePage(store.query().page - 1)">‹</button>
      <span>{{ store.query().page + 1 }} / {{ store.totalPages() }}</span>
      <button type="button" class="pg-btn" [disabled]="store.query().page + 1 >= store.totalPages()" (click)="changePage(store.query().page + 1)">›</button>
    </footer>

    <app-empty-state
      *ngIf="!store.listLoading() && !store.listError() && !store.purchaseOrders().length"
      icon="PO"
      [title]="'stock.receiving.list.empty_title' | translate"
      [description]="'stock.receiving.list.empty_desc' | translate"
    >
      <a class="smp-action-primary po-create-cta" routerLink="/app/stock/receiving/new">
        <svg class="action-icon" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
          <path d="M4 1.75h5l3 3v9.5H4z" /><path d="M9 1.75v3h3M6 8h4M6 10.5h4" />
        </svg>
        {{ 'stock.receiving.list.new_btn' | translate }}
      </a>
    </app-empty-state>

    <!-- ── Contextual Master-Detail Side Panel ──────────────────────────────── -->
    <app-smp-detail-panel
      [open]="!!selectedPo()"
      [eyebrow]="'workspaces.purchases.panel_subtitle' | translate"
      [title]="selectedPo()?.id ?? ''"
      [subtitle]="selectedPo() ? (selectedPo()!.supplierName || selectedPo()!.supplierId) + ' · ' + selectedPo()!.locationCode : ''"
      [closeLabel]="'workspaces.shell.close_panel' | translate"
      width="580px"
      (close)="closePanel()"
    >
      <ng-container *ngIf="selectedPo() as po">
        <a panelHeaderActions class="panel-open-link" [routerLink]="['/app/stock/receiving', po.id]">
          {{ 'workspaces.purchases.open_full_page' | translate }} ↗
        </a>

        <!-- Summary card -->
        <section class="panel-card">
          <div class="panel-summary-top">
            <span [ngClass]="['status-badge', statusClass(po.status)]">{{ statusLabel(po.status) }}</span>
            <strong class="panel-total">{{ (po.totalTTC ?? 0) | number:'1.2-3' }} {{ po.currency || 'TND' }}</strong>
          </div>
          <dl class="panel-meta">
            <div>
              <dt>{{ 'stock.receiving.list.col_supplier' | translate }}</dt>
              <dd>
                <a class="panel-supplier-link" routerLink="/app/admin/suppliers" [queryParams]="{ supplierId: po.supplierId }">
                  {{ selectedSupplier()?.name || po.supplierName || po.supplierId }} ↗
                </a>
                <small *ngIf="selectedSupplier()?.code || po.supplierCode"> ({{ selectedSupplier()?.code || po.supplierCode }})</small>
              </dd>
            </div>
            <div>
              <dt>{{ 'stock.receiving.list.col_warehouse' | translate }}</dt>
              <dd>{{ po.locationCode }}</dd>
            </div>
            <div *ngIf="po.supplierInvoiceRef">
              <dt>{{ 'workspaces.purchases.supplier_invoice_ref' | translate }}</dt>
              <dd class="mono">{{ po.supplierInvoiceRef }}</dd>
            </div>
            <div *ngIf="po.expectedDate">
              <dt>{{ 'commercial.purchases.col_expected_date' | translate }}</dt>
              <dd class="mono">{{ po.expectedDate | date:'dd/MM/yyyy' }}</dd>
            </div>
            <div>
              <dt>{{ 'stock.receiving.list.col_created' | translate }}</dt>
              <dd>{{ po.createdAt | date:'short' }} · {{ po.createdBy }}</dd>
            </div>
          </dl>
        </section>

        <!-- Action feedback -->
        <div class="panel-alert error" *ngIf="store.actionError() as err">{{ err }}</div>
        <div class="panel-alert success" *ngIf="panelFeedback() as ok">{{ ok }}</div>

        <!-- Lines with inline quick receiving -->
        <section class="panel-card">
          <header class="panel-card-head">
            <h3>{{ 'stock.receiving.list.col_lines' | translate }} ({{ po.lines.length }})</h3>
          </header>

          <div class="line-list">
            <article class="line-item" *ngFor="let line of po.lines; let idx = index">
              <div class="line-head">
                <div class="line-title">
                  <strong>{{ line.productName || line.productId }}</strong>
                  <small class="mono" *ngIf="line.productSku">{{ line.productSku }}</small>
                </div>
                <span class="conv-badge" *ngIf="line.factorToBase && line.factorToBase !== 1 && line.baseUnit">
                  1 {{ line.unit }} = {{ line.factorToBase }} {{ line.baseUnit }}
                </span>
              </div>

              <div class="line-stats">
                <span>{{ 'workspaces.purchases.col_ordered' | translate }}: <b>{{ line.orderedQuantity }} {{ line.unit }}</b></span>
                <span>{{ 'workspaces.purchases.col_received' | translate }}: <b>{{ line.receivedQuantity }}</b></span>
                <span [class.warn]="line.remainingQuantity > 0">{{ 'workspaces.purchases.col_remaining' | translate }}: <b>{{ line.remainingQuantity }}</b></span>
              </div>

              <div class="line-actions" *ngIf="canReceive(po) && line.receivable && line.remainingQuantity > 0 && receivingLineIndex() !== idx">
                <button type="button" class="smp-action-outline smp-action-sm" (click)="startReceiveLine(idx, line, po)">
                  {{ 'workspaces.purchases.quick_receive_btn' | translate }}
                </button>
              </div>

              <form
                *ngIf="receivingLineIndex() === idx"
                class="receive-form"
                (ngSubmit)="confirmReceive(po, idx, line)"
              >
                <div class="receive-grid">
                  <label>
                    <span>{{ 'workspaces.purchases.col_entered' | translate }} ({{ line.unit }})</span>
                    <input
                      type="number"
                      step="any"
                      min="0.01"
                      [max]="line.remainingQuantity"
                      [(ngModel)]="receiveQty"
                      name="receiveQty"
                      required
                    />
                  </label>
                  <label>
                    <span>{{ 'workspaces.purchases.supplier_invoice_ref' | translate }}</span>
                    <input
                      type="text"
                      [(ngModel)]="receiveInvoiceRef"
                      name="receiveInvoiceRef"
                      placeholder="FAC-..."
                    />
                  </label>
                </div>
                <div class="stock-preview">
                  {{ 'workspaces.purchases.stock_impact_label' | translate }}:
                  <strong>+{{ receiveQty || 0 }} {{ line.unit }} × {{ line.factorToBase || 1 }} = +{{ ((receiveQty || 0) * (line.factorToBase || 1)) | number:'1.0-3' }} {{ line.baseUnit || line.unit }}</strong>
                </div>
                <div class="receive-btns">
                  <button type="button" class="smp-action-secondary smp-action-sm" (click)="receivingLineIndex.set(null)">{{ 'common.cancel' | translate }}</button>
                  <button type="submit" class="smp-action-primary smp-action-sm" [disabled]="store.saving() || !receiveQty || receiveQty <= 0 || receiveQty > line.remainingQuantity">
                    {{ 'workspaces.purchases.quick_receive_btn' | translate }}
                  </button>
                </div>
              </form>
            </article>
          </div>
        </section>

        <!-- Receipt History -->
        <section class="panel-card" *ngIf="po.receiptHistory?.length">
          <header class="panel-card-head">
            <h3>{{ 'workspaces.purchases.receipt_history_title' | translate }} ({{ po.receiptHistory!.length }})</h3>
          </header>
          <div class="history-list">
            <div class="history-item" *ngFor="let h of po.receiptHistory">
              <div class="history-main">
                <strong>{{ h.productName }}</strong>
                <small>{{ h.receivedAt | date:'short' }} · {{ h.receivedBy }}</small>
              </div>
              <div class="history-qty">
                <span class="mono">+{{ h.quantityReceived }} {{ h.unit }}</span>
                <small class="mono stock-added">+{{ h.baseQuantityAdded }} {{ h.baseUnit }}</small>
              </div>
              <a class="history-link" [routerLink]="['/app/stock/movements', h.productId]">↗</a>
            </div>
          </div>
        </section>

        <!-- Footer workflow actions -->
        <div panelFooter class="panel-footer-bar">
          <button
            *ngIf="isAdmin() && po.status === 'DRAFT'"
            type="button"
            class="smp-action-primary smp-action-sm"
            [disabled]="store.saving()"
            (click)="runTransition('submit', po.id)"
          >
            {{ 'workspaces.purchases.workflow_submit' | translate }}
          </button>
          <button
            *ngIf="isAdmin() && po.status === 'PENDING'"
            type="button"
            class="smp-action-primary smp-action-sm"
            [disabled]="store.saving()"
            (click)="runTransition('approve', po.id)"
          >
            {{ 'workspaces.purchases.workflow_approve' | translate }}
          </button>
          <button
            *ngIf="isAdmin() && po.status !== 'CLOSED' && po.status !== 'CANCELLED'"
            type="button"
            class="smp-action-danger smp-action-sm"
            [disabled]="store.saving()"
            (click)="runTransition('cancel', po.id)"
          >
            {{ 'workspaces.purchases.workflow_cancel' | translate }}
          </button>
          <a class="smp-action-secondary smp-action-sm" [routerLink]="['/app/stock/receiving', po.id]">
            {{ 'workspaces.purchases.open_full_page' | translate }}
          </a>
        </div>
      </ng-container>
    </app-smp-detail-panel>
  `,
  styles: [`
    :host { display: grid; gap: 14px; }
    .po-pipeline {
      display: flex; flex-wrap: wrap; align-items: center; gap: 8px 12px;
      padding: 10px 14px; border-radius: var(--smp-radius-md);
      background: var(--smp-surface); border: 1px solid var(--smp-border);
    }
    .pipe-step { display: inline-flex; align-items: center; gap: 7px; font-size: .78rem; font-weight: 600; color: var(--smp-text-secondary); }
    .pipe-step b { display: inline-grid; place-items: center; width: 20px; height: 20px; border-radius: 999px; background: var(--smp-primary-soft); color: var(--smp-primary); font-size: .7rem; font-weight: 700; }
    .pipe-sep { color: var(--smp-muted); }

    .decision-grid { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 10px; }
    .decision-card {
      display: grid; gap: 4px; padding: 12px 14px;
      border: 1px solid var(--smp-border); border-radius: var(--smp-radius-md);
      background: var(--smp-surface); box-shadow: var(--smp-shadow-sm);
    }
    .decision-card span { font-size: .68rem; font-weight: 600; text-transform: uppercase; letter-spacing: .05em; color: var(--smp-muted); }
    .decision-card strong { font-size: 1.45rem; font-weight: 700; color: var(--smp-text); font-variant-numeric: tabular-nums; line-height: 1.15; }
    .decision-card.warning strong { color: var(--smp-warning); }
    .decision-card.primary strong { color: var(--smp-primary); }
    .decision-card.success strong { color: var(--smp-success); }
    .panel-supplier-link { color: var(--smp-primary); font-weight: 600; text-decoration: none; }
    .panel-supplier-link:hover { text-decoration: underline; }

    .action-icon { width: 15px; height: 15px; flex: 0 0 15px; }
    .po-create-cta { display: inline-flex; align-items: center; gap: 7px; }
    .fb-refresh-btn {
      width: 32px; height: 32px; display: grid; place-items: center;
      border: 1px solid var(--smp-border); border-radius: var(--smp-radius-xs);
      background: var(--smp-surface-soft); color: var(--smp-text-secondary); cursor: pointer;
    }
    .fb-refresh-btn:hover { border-color: var(--smp-border-strong); color: var(--smp-primary); }

    .po-extra-filters {
      display: flex; flex-wrap: wrap; align-items: flex-end; gap: 10px;
      padding: 10px 14px; border-radius: var(--smp-radius-md);
      background: var(--smp-surface); border: 1px solid var(--smp-border);
    }
    .ef-field { display: grid; gap: 3px; min-width: 150px; flex: 0 1 210px; }
    .ef-field span { font-size: .68rem; font-weight: 700; text-transform: uppercase; letter-spacing: .04em; color: var(--smp-muted); }
    .ef-field select, .ef-field input {
      height: 34px; padding: 0 9px; border: 1px solid var(--smp-border-strong);
      border-radius: var(--smp-radius-xs); background: var(--smp-surface);
      color: var(--smp-text); font: inherit; font-size: .82rem;
    }
    .ef-field select:focus, .ef-field input:focus { outline: none; border-color: var(--smp-primary); }
    .ef-reset-btn {
      height: 34px; padding: 0 12px; border: 0; border-radius: var(--smp-radius-xs);
      background: transparent; color: var(--smp-primary); font-size: .78rem; font-weight: 700; cursor: pointer;
    }
    .ef-reset-btn:hover { text-decoration: underline; }

    /* Master table */
    .po-table-wrap {
      border: 1px solid var(--smp-border);
      border-radius: var(--smp-radius-md);
      background: var(--smp-surface);
      box-shadow: var(--smp-shadow-sm);
      overflow: hidden;
    }
    .po-row {
      display: grid;
      grid-template-columns: minmax(130px, 1.1fr) minmax(135px, 1.15fr) minmax(100px, .8fr) minmax(112px, .82fr) 92px minmax(108px, .8fr) minmax(90px, .7fr) auto;
      gap: 10px;
      align-items: center;
      padding: 10px 14px;
      border-bottom: 1px solid var(--smp-border-soft);
      color: var(--smp-text);
      cursor: pointer;
      transition: background var(--smp-transition-fast), border-color var(--smp-transition-fast);
    }
    .po-row:last-child { border-bottom: none; }
    .po-row:hover:not(.head) { background: var(--smp-surface-soft); }
    .po-row.selected {
      background: var(--smp-primary-soft);
      box-shadow: inset 3px 0 0 var(--smp-primary);
    }
    .po-row:focus-visible { outline: 2px solid var(--smp-primary); outline-offset: -2px; }
    .po-row.head {
      background: var(--smp-surface-soft);
      color: var(--smp-muted);
      font-size: .68rem;
      font-weight: 750;
      letter-spacing: .05em;
      text-transform: uppercase;
      cursor: default;
      padding-block: 9px;
      border-bottom: 1px solid var(--smp-border);
    }
    .po-row > * { min-width: 0; overflow-wrap: anywhere; }
    .po-id { color: var(--smp-primary); font-size: .86rem; font-weight: 750; font-variant-numeric: tabular-nums; }
    .po-inv-ref { display: block; font-size: .7rem; font-weight: 500; color: var(--smp-muted); margin-top: 1px; }
    .po-supplier { font-size: .82rem; font-weight: 600; color: var(--smp-text); }
    .po-location, .po-created { font-size: .78rem; color: var(--smp-muted); }
    .po-lines-cell { display: grid; gap: 4px; justify-items: start; }
    .po-lines {
      padding: 2px 7px; border-radius: var(--smp-radius-xs);
      background: var(--smp-muted-soft); color: var(--smp-text);
      font-size: .72rem; font-weight: 750; font-variant-numeric: tabular-nums;
    }
    .po-mini-bar { width: 64px; height: 4px; border-radius: 999px; background: var(--smp-border); overflow: hidden; }
    .po-mini-fill { display: block; height: 100%; border-radius: 999px; background: var(--smp-primary); }
    .po-mini-fill.done { background: var(--smp-success); }
    .po-total { font-size: .8rem; font-weight: 700; font-variant-numeric: tabular-nums; color: var(--smp-text); }
    .col-num { text-align: end; }
    .mobile-field-label { display: none; }
    .row-actions-inline { display: flex; align-items: center; gap: 6px; justify-content: flex-end; }
    .po-quick-rcv {
      padding: 3px 8px; border-radius: var(--smp-radius-xs);
      border: 1px solid color-mix(in srgb, var(--smp-primary) 35%, transparent);
      background: var(--smp-primary-soft); color: var(--smp-primary);
      font-size: .7rem; font-weight: 700; text-decoration: none; white-space: nowrap;
    }
    .po-quick-rcv:hover { background: var(--smp-primary); color: #fff; }
    .row-arrow { color: var(--smp-muted); font-size: 1.15rem; text-align: end; }

    .status-badge {
      display: inline-flex; align-items: center; justify-content: center;
      padding: 3px 9px; border-radius: 999px; font-size: .68rem; font-weight: 750;
      border: 1px solid transparent; white-space: nowrap;
    }
    .status-badge.draft { background: var(--smp-muted-soft); color: var(--smp-muted); border-color: var(--smp-border); }
    .status-badge.pending { background: var(--smp-warning-soft); color: var(--smp-warning-deep); border-color: var(--smp-warning-border); }
    .status-badge.approved { background: var(--smp-success-soft); color: var(--smp-success); border-color: var(--smp-success-border); }
    .status-badge.receiving { background: var(--smp-primary-soft); color: var(--smp-primary); border-color: color-mix(in srgb, var(--smp-primary) 25%, transparent); }
    .status-badge.closed { background: var(--smp-surface-soft); color: var(--smp-text-secondary); border-color: var(--smp-border); }
    .status-badge.cancelled { background: var(--smp-danger-soft); color: var(--smp-danger); border-color: var(--smp-danger-border); }

    .po-pagination { display: flex; align-items: center; justify-content: flex-end; gap: 10px; font-size: .8rem; color: var(--smp-muted); font-weight: 650; }
    .pg-btn { width: 32px; height: 32px; border: 1px solid var(--smp-border); border-radius: var(--smp-radius-xs); background: var(--smp-surface); color: var(--smp-text); cursor: pointer; }
    .pg-btn:disabled { opacity: .45; cursor: not-allowed; }

    /* Detail Panel inner styles */
    .panel-open-link {
      display: inline-flex; align-items: center; gap: 4px;
      height: 30px; padding: 0 10px; border-radius: var(--smp-radius-xs);
      border: 1px solid var(--smp-border); background: var(--smp-surface-soft);
      color: var(--smp-primary); font-size: .75rem; font-weight: 700; text-decoration: none; white-space: nowrap;
    }
    .panel-open-link:hover { background: var(--smp-primary-soft); }
    .panel-card {
      padding: 13px 14px; border-radius: var(--smp-radius-md);
      border: 1px solid var(--smp-border); background: var(--smp-surface);
      display: grid; gap: 10px;
    }
    .panel-card-head h3 { margin: 0; font-size: .8rem; font-weight: 750; text-transform: uppercase; letter-spacing: .04em; color: var(--smp-muted); }
    .panel-summary-top { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
    .panel-total { font-size: 1.08rem; font-weight: 800; color: var(--smp-text); font-variant-numeric: tabular-nums; }
    .panel-meta { margin: 0; display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px; }
    .panel-meta dt { font-size: .68rem; font-weight: 700; text-transform: uppercase; color: var(--smp-muted); }
    .panel-meta dd { margin: 2px 0 0; font-size: .82rem; font-weight: 600; color: var(--smp-text); }
    .panel-meta small { color: var(--smp-muted); font-weight: 500; }
    .mono { font-variant-numeric: tabular-nums; font-family: ui-monospace, SFMono-Regular, Menlo, monospace; }

    .panel-alert { padding: 9px 12px; border-radius: var(--smp-radius-sm); font-size: .8rem; font-weight: 600; border: 1px solid transparent; }
    .panel-alert.error { background: var(--smp-danger-soft); color: var(--smp-danger); border-color: var(--smp-danger-border); }
    .panel-alert.success { background: var(--smp-success-soft); color: var(--smp-success); border-color: var(--smp-success-border); }

    .line-list { display: grid; gap: 8px; }
    .line-item {
      padding: 10px 12px; border-radius: var(--smp-radius-sm);
      border: 1px solid var(--smp-border-soft); background: var(--smp-surface-soft);
      display: grid; gap: 6px;
    }
    .line-head { display: flex; align-items: flex-start; justify-content: space-between; gap: 8px; }
    .line-title { min-width: 0; display: grid; }
    .line-title strong { font-size: .84rem; font-weight: 700; color: var(--smp-text); }
    .line-title small { font-size: .7rem; color: var(--smp-muted); }
    .conv-badge {
      padding: 2px 7px; border-radius: var(--smp-radius-xs);
      background: var(--smp-primary-soft); color: var(--smp-primary);
      font-size: .68rem; font-weight: 750; white-space: nowrap;
    }
    .line-stats { display: flex; flex-wrap: wrap; gap: 12px; font-size: .76rem; color: var(--smp-muted); }
    .line-stats b { color: var(--smp-text); font-variant-numeric: tabular-nums; }
    .line-stats .warn b { color: var(--smp-warning-deep); }
    .line-actions { display: flex; justify-content: flex-end; }

    .receive-form {
      margin-top: 4px; padding-top: 8px; border-top: 1px dashed var(--smp-border-strong);
      display: grid; gap: 8px;
    }
    .receive-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px; }
    .receive-grid label { display: grid; gap: 3px; font-size: .7rem; font-weight: 700; color: var(--smp-muted); }
    .receive-grid input {
      height: 32px; padding: 0 9px; border: 1px solid var(--smp-border);
      border-radius: var(--smp-radius-xs); background: var(--smp-surface);
      color: var(--smp-text); font: inherit; font-size: .82rem;
    }
    .receive-grid input:focus { outline: none; border-color: var(--smp-primary); }
    .stock-preview {
      padding: 6px 9px; border-radius: var(--smp-radius-xs);
      background: var(--smp-success-soft); color: var(--smp-success);
      font-size: .75rem; font-weight: 650;
    }
    .receive-btns { display: flex; justify-content: flex-end; gap: 6px; }

    .history-list { display: grid; gap: 6px; }
    .history-item {
      display: grid; grid-template-columns: minmax(0, 1fr) auto 24px; gap: 10px; align-items: center;
      padding: 7px 10px; border-radius: var(--smp-radius-xs); background: var(--smp-surface-soft);
    }
    .history-main { display: grid; }
    .history-main strong { font-size: .8rem; color: var(--smp-text); }
    .history-main small { font-size: .7rem; color: var(--smp-muted); }
    .history-qty { display: grid; text-align: end; font-size: .76rem; font-weight: 700; color: var(--smp-text); }
    .history-qty .stock-added { color: var(--smp-success); font-size: .7rem; }
    .history-link { color: var(--smp-primary); text-decoration: none; font-weight: 800; text-align: center; }

    .panel-footer-bar { display: flex; flex-wrap: wrap; justify-content: flex-end; gap: 8px; width: 100%; }

    :host-context(html[dir="rtl"]) .po-row.selected { box-shadow: inset -3px 0 0 var(--smp-primary); }
    :host-context(html[dir="rtl"]) .row-arrow { transform: scaleX(-1); }

    @media (max-width: 1120px) {
      .po-row, .po-row.head {
        grid-template-columns: minmax(120px, 1.1fr) minmax(110px, 1fr) minmax(110px, .85fr) 68px minmax(105px, .85fr) 18px;
      }
      .po-row > .po-location, .po-row > .po-created,
      .po-row.head > span:nth-child(3), .po-row.head > span:nth-child(7) { display: none; }
    }
    @media (max-width: 860px) {
      .decision-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
      .po-row.head { display: none; }
      .po-row:not(.head) { grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px 14px; padding: 13px; }
      .po-row:not(.head) > * { display: grid; gap: 2px; }
      .po-row > .po-location, .po-row > .po-created { display: grid; }
      .mobile-field-label { display: block; font-size: .64rem; font-weight: 700; text-transform: uppercase; color: var(--smp-muted); }
      .col-num { text-align: start; }
      .po-row .row-arrow { display: none; }
      .panel-meta, .receive-grid { grid-template-columns: 1fr; }
    }
  `],
})
export class ReceivingListPage implements OnInit {
  private readonly translate = inject(TranslateService);
  private readonly route = inject(ActivatedRoute);
  private readonly receivingService = inject(ReceivingService);
  readonly session = inject(AuthSessionService);
  readonly store = inject(ReceivingStore);

  readonly search = signal('');
  readonly statusFilter = signal<string>('ALL');
  readonly supplierFilter = signal<string>('');
  readonly fromDate = signal<string>('');
  readonly toDate = signal<string>('');
  readonly suppliers = signal<SupplierResponse[]>([]);
  readonly selectedPoId = signal<string | null>(null);
  readonly receivingLineIndex = signal<number | null>(null);
  readonly panelFeedback = signal<string | null>(null);

  readonly hasActiveFilters = computed(() =>
    Boolean(this.search().trim() || this.statusFilter() !== 'ALL' || this.supplierFilter() || this.fromDate() || this.toDate()),
  );

  receiveQty = 0;
  receiveInvoiceRef = '';

  readonly isAdmin = computed(() => this.session.role() === 'ADMIN');
  readonly selectedSupplier = this.store.selectedSupplier;

  readonly selectedPo = computed<PurchaseOrderResponse | null>(() => {
    const id = this.selectedPoId();
    if (!id) return null;
    const detailed = this.store.selectedPurchaseOrder();
    if (detailed && detailed.id === id) return detailed;
    return this.store.purchaseOrders().find((p) => p.id === id) ?? null;
  });

  readonly pendingCount = computed(() =>
    this.store.purchaseOrders().filter((po) => po.status === 'PENDING' || po.status === 'DRAFT').length,
  );
  readonly receivingCount = computed(() =>
    this.store.purchaseOrders().filter((po) => po.status === 'RECEIVING' || po.status === 'APPROVED').length,
  );
  readonly closedCount = computed(() =>
    this.store.purchaseOrders().filter((po) => po.status === 'CLOSED').length,
  );

  readonly statusOptions = computed<SmpFilterOption[]>(() => [
    { value: 'ALL', label: this.translate.instant('stock.receiving.list.all'), count: this.store.totalElements() },
    { value: 'DRAFT', label: this.translate.instant('stock.receiving.status_draft') },
    { value: 'PENDING', label: this.translate.instant('stock.receiving.status_pending') },
    { value: 'APPROVED', label: this.translate.instant('workspaces.purchases.status_to_receive') },
    { value: 'RECEIVING', label: this.translate.instant('workspaces.purchases.status_partial') },
    { value: 'CLOSED', label: this.translate.instant('workspaces.purchases.status_received') },
    { value: 'CANCELLED', label: this.translate.instant('stock.receiving.status_cancelled') },
  ]);

  ngOnInit(): void {
    const supplierId = this.route.snapshot.queryParamMap.get('supplierId') || '';
    if (supplierId) {
      this.supplierFilter.set(supplierId);
      this.store.updateQuery({ page: 0, supplierId });
    }
    this.receivingService.listSuppliers({ page: 0, pageSize: 100 }).subscribe({
      next: (r) => this.suppliers.set(r.content ?? []),
      error: () => { /* ignore optional filter list error */ },
    });
    this.load();
  }

  load(): void {
    this.store.reload();
  }

  onSearch(term: string): void {
    this.search.set(term);
    this.syncQueryAndLoad(0);
  }

  changePage(page: number): void {
    this.syncQueryAndLoad(page);
  }

  setStatusFilter(status: string): void {
    this.statusFilter.set(status);
    this.syncQueryAndLoad(0);
  }

  setSupplierFilter(supplierId: string): void {
    this.supplierFilter.set(supplierId || '');
    this.syncQueryAndLoad(0);
  }

  setFromDate(value: string): void {
    this.fromDate.set(value || '');
    this.syncQueryAndLoad(0);
  }

  setToDate(value: string): void {
    this.toDate.set(value || '');
    this.syncQueryAndLoad(0);
  }

  resetFilters(): void {
    this.search.set('');
    this.statusFilter.set('ALL');
    this.supplierFilter.set('');
    this.fromDate.set('');
    this.toDate.set('');
    this.syncQueryAndLoad(0);
  }

  openPanel(po: PurchaseOrderResponse): void {
    this.panelFeedback.set(null);
    this.receivingLineIndex.set(null);
    this.store.clearActionError();
    this.selectedPoId.set(po.id);
    this.store.loadPurchaseOrder(po.id);
  }

  closePanel(): void {
    this.selectedPoId.set(null);
    this.receivingLineIndex.set(null);
    this.panelFeedback.set(null);
    this.store.clearActionError();
  }

  canReceive(po: PurchaseOrderResponse): boolean {
    return this.isAdmin() && (po.status === 'APPROVED' || po.status === 'RECEIVING');
  }

  startReceiveLine(idx: number, line: PurchaseOrderLineResponse, po: PurchaseOrderResponse): void {
    this.panelFeedback.set(null);
    this.store.clearActionError();
    this.receivingLineIndex.set(idx);
    this.receiveQty = line.remainingQuantity;
    this.receiveInvoiceRef = po.supplierInvoiceRef ?? '';
  }

  confirmReceive(po: PurchaseOrderResponse, lineIndex: number, line: PurchaseOrderLineResponse): void {
    const qty = Number(this.receiveQty);
    if (!qty || qty <= 0 || qty > line.remainingQuantity) return;
    const key = `${po.id}-${lineIndex}-${Date.now()}`;
    this.store.receiveLine(po.id, {
      lineIndex,
      quantity: qty,
      supplierInvoiceRef: this.receiveInvoiceRef.trim() || undefined,
      idempotencyKey: key,
    }).subscribe((ok) => {
      if (ok) {
        const added = qty * (line.factorToBase || 1);
        this.panelFeedback.set(`+${qty} ${line.unit} → +${added} ${line.baseUnit || line.unit}`);
        this.receivingLineIndex.set(null);
        this.store.reload();
      }
    });
  }

  runTransition(action: 'submit' | 'approve' | 'cancel', id: string): void {
    this.panelFeedback.set(null);
    const obs = action === 'submit'
      ? this.store.submitPurchaseOrder(id)
      : action === 'approve'
        ? this.store.approvePurchaseOrder(id)
        : this.store.cancelPurchaseOrder(id);
    obs.subscribe((ok) => {
      if (ok) {
        this.store.reload();
      }
    });
  }

  private syncQueryAndLoad(page: number): void {
    this.store.updateQuery({
      page,
      search: this.search() || undefined,
      status: this.statusFilter() !== 'ALL' ? this.statusFilter() : undefined,
      supplierId: this.supplierFilter() || undefined,
      fromDate: this.fromDate() || undefined,
      toDate: this.toDate() || undefined,
    });
    this.store.reload();
  }

  readonly trackById = (_i: number, po: { id: string }) => po.id;

  statusClass(s: PurchaseOrderStatus): string {
    return s.toLowerCase();
  }

  progressText(po: { lines: Array<{ orderedQuantity: number; receivedQuantity: number }> }): string {
    const ordered = po.lines.reduce((s, l) => s + Number(l.orderedQuantity || 0), 0);
    const received = po.lines.reduce((s, l) => s + Number(l.receivedQuantity || 0), 0);
    return `${received}/${ordered}`;
  }

  progressPercent(po: { lines: Array<{ orderedQuantity: number; receivedQuantity: number }> }): number {
    const ordered = po.lines.reduce((s, l) => s + Number(l.orderedQuantity || 0), 0);
    const received = po.lines.reduce((s, l) => s + Number(l.receivedQuantity || 0), 0);
    if (ordered <= 0) return 0;
    return Math.min(100, Math.round((received / ordered) * 100));
  }

  progressTitle(po: { lines: Array<{ orderedQuantity: number; receivedQuantity: number }> }): string {
    return `${po.lines.length} ligne(s) — ${this.progressText(po)}`;
  }

  statusLabel(s: PurchaseOrderStatus): string {
    if (s === 'RECEIVING') return this.translate.instant('workspaces.purchases.status_partial');
    if (s === 'APPROVED') return this.translate.instant('workspaces.purchases.status_to_receive');
    if (s === 'CLOSED') return this.translate.instant('workspaces.purchases.status_received');
    return this.translate.instant(`stock.receiving.status_${s.toLowerCase()}`);
  }
}
