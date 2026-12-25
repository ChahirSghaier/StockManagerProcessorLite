import { CommonModule } from '@angular/common';
import { ChangeDetectionStrategy, Component, OnInit, computed, inject, signal } from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';
import { Observable } from 'rxjs';
import { ToastService } from '../../../../core/services/toast.service';
import { CurrencyService } from '../../../../core/services/currency.service';
import { ConfirmModalComponent } from '../../../../shared/ui/confirm-modal.component';
import { EmptyStateComponent } from '../../../../shared/ui/empty-state.component';
import { ErrorStateComponent } from '../../../../shared/ui/error-state.component';
import { PageHeaderComponent } from '../../../../shared/ui/page-header.component';
import { SkeletonListComponent } from '../../../../shared/ui/skeleton-list.component';
import { SmpFieldComponent } from '../../../../shared/ui/smp-field.component';
import { FinancialBreakdownComponent, FinancialBreakdownData } from '../../../../shared/ui/financial-breakdown.component';
import { ReceivingStore } from '../../stores/receiving.store';
import { PurchaseOrderStatus, PurchaseOrderLineResponse } from '../../models/receiving.model';

@Component({
  selector: 'app-receiving-detail-page',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    CommonModule, FormsModule, RouterLink, TranslatePipe,
    PageHeaderComponent, EmptyStateComponent, ErrorStateComponent,
    SkeletonListComponent, ConfirmModalComponent, SmpFieldComponent,
    FinancialBreakdownComponent,
  ],
  template: `
    <app-page-header
      [eyebrow]="'stock.receiving.detail.eyebrow' | translate"
      [title]="titleLabel()"
      [description]="'stock.receiving.detail.desc' | translate"
    >
      <a class="smp-action-secondary" *ngIf="po() as current" routerLink="/app/invoices/purchase/create" [queryParams]="{ supplierId: current.supplierId, poId: current.id }">
        + {{ 'commercial.purchases.create_supplier_invoice' | translate }}
      </a>
      <a class="smp-action-secondary" routerLink="/app/stock/audit">
        {{ 'commercial.purchases.stock_audit_btn' | translate }}
      </a>
      <a class="smp-action-secondary" routerLink="/app/stock/receiving">
        {{ 'stock.receiving.detail.back_list' | translate }}
      </a>
    </app-page-header>

    <app-error-state *ngIf="store.actionError() as msg" [title]="'common.error' | translate" [description]="msg" />

    <app-skeleton-list *ngIf="store.loading()" [rows]="5" />

    <app-error-state *ngIf="store.error() as msg" [title]="'common.error' | translate" [description]="msg" [retryLabel]="'common.retry' | translate" (retry)="retry()" />

    <ng-container *ngIf="!store.loading() && !store.error() && po() as po">
      <section class="po-pipeline smp-card" aria-label="Progression commande">
        <div class="pipe-step done"><b>1</b><span>{{ 'workspaces.purchases.step_supplier' | translate }}</span></div>
        <span class="pipe-sep">→</span>
        <div class="pipe-step done"><b>2</b><span>{{ 'workspaces.purchases.step_order' | translate }}</span></div>
        <span class="pipe-sep">→</span>
        <div class="pipe-step" [class.done]="po.status === 'CLOSED'" [class.active]="po.status === 'APPROVED' || po.status === 'RECEIVING'"><b>3</b><span>{{ 'workspaces.purchases.step_receive' | translate }}</span></div>
        <span class="pipe-sep">→</span>
        <div class="pipe-step" [class.done]="(po.receiptHistory?.length ?? 0) > 0"><b>4</b><span>{{ 'workspaces.purchases.step_stock' | translate }}</span></div>
        <span class="pipe-sep">→</span>
        <div class="pipe-step" [class.done]="po.status === 'CLOSED'"><b>5</b><span>{{ 'workspaces.purchases.step_history' | translate }}</span></div>
      </section>

      <div class="cycle-note" role="note">
        <strong>{{ 'commercial.purchases.cycle_note_title' | translate }}</strong>
        <span>{{ 'commercial.purchases.cycle_note_desc' | translate }}</span>
      </div>

      <section class="detail-grid smp-card">
        <div class="info-grid">
          <div class="info-item">
            <span>{{ 'stock.receiving.detail.po_id' | translate }}</span>
            <strong>{{ po.id }}</strong>
            <small class="inv-ref-tag" *ngIf="po.supplierInvoiceRef">{{ 'workspaces.purchases.supplier_invoice_ref' | translate }} : {{ po.supplierInvoiceRef }}</small>
          </div>
          <div class="info-item">
            <span>{{ 'stock.receiving.detail.status' | translate }}</span>
            <strong [class]="'status-badge ' + statusClass(po.status)">{{ statusLabel(po.status) }}</strong>
          </div>
          <div class="info-item">
            <span>{{ 'stock.receiving.detail.supplier' | translate }}</span>
            <ng-container *ngIf="store.selectedSupplier() as s; else supplierUuid">
              <div class="supplier-identity">
                <a class="supplier-fiche-link" routerLink="/app/admin/suppliers" [queryParams]="{ supplierId: po.supplierId }">
                  <strong>{{ s.name }} ↗</strong>
                </a>
                <small>{{ 'stock.receiving.detail.supplier_code' | translate }} : {{ s.code }}</small>
                <small>{{ 'stock.receiving.detail.supplier_mf' | translate }} : {{ s.matriculeFiscal }}</small>
                <small *ngIf="s.phone">{{ 'stock.receiving.detail.supplier_phone' | translate }} : {{ s.phone }}</small>
              </div>
            </ng-container>
            <ng-template #supplierUuid>
              <a class="supplier-fiche-link" routerLink="/app/admin/suppliers" [queryParams]="{ supplierId: po.supplierId }">
                <strong>{{ po.supplierName || po.supplierId }} ↗</strong>
              </a>
            </ng-template>
          </div>
          <div class="info-item">
            <span>{{ 'stock.receiving.detail.warehouse' | translate }}</span>
            <strong>{{ po.locationCode }}</strong>
          </div>
          <div class="info-item">
            <span>{{ 'stock.receiving.detail.created_by' | translate }}</span>
            <strong>{{ po.createdBy }}</strong>
          </div>
          <div class="info-item">
            <span>{{ 'stock.receiving.detail.created_at' | translate }}</span>
            <strong>{{ po.createdAt | date:'medium' }}</strong>
          </div>
          <div class="info-item" *ngIf="po.expectedDate">
            <span>{{ 'commercial.purchases.col_expected_date' | translate }}</span>
            <strong>{{ po.expectedDate | date:'dd/MM/yyyy' }}</strong>
          </div>
          <div class="info-item" *ngIf="po.approvedAt">
            <span>{{ 'stock.receiving.detail.approved_at' | translate }}</span>
            <strong>{{ po.approvedAt | date:'medium' }}</strong>
          </div>
          <div class="info-item" *ngIf="po.closedAt">
            <span>{{ 'stock.receiving.detail.closed_at' | translate }}</span>
            <strong>{{ po.closedAt | date:'medium' }}</strong>
          </div>
          <div class="info-item" *ngIf="po.notes">
            <span>{{ 'commercial.purchases.notes_label' | translate }}</span>
            <strong>{{ po.notes }}</strong>
          </div>
        </div>
      </section>

      <section class="actions-strip" *ngIf="canSubmit() || canApprove() || canCancel()">
        <button class="smp-action-primary" *ngIf="canSubmit()" (click)="confirmAction.set('submit')" [disabled]="store.saving()">
          {{ 'stock.receiving.detail.submit_btn' | translate }}
        </button>
        <button class="smp-action-primary" *ngIf="canApprove()" (click)="confirmAction.set('approve')" [disabled]="store.saving()">
          {{ 'stock.receiving.detail.approve_btn' | translate }}
        </button>
        <button class="smp-action-secondary" *ngIf="canCancel()" (click)="confirmAction.set('cancel')" [disabled]="store.saving()">
          {{ 'stock.receiving.detail.cancel_btn' | translate }}
        </button>
      </section>

      <section class="lines-section smp-card">
        <div class="lines-header">
          <div class="header-left">
            <h4>{{ 'stock.receiving.detail.lines_title' | translate }}</h4>
            <span class="lines-count" *ngIf="po.lines.length">{{ po.lines.length }} {{ 'financial_breakdown.quantity' | translate | lowercase }}</span>
          </div>
          <div class="header-actions" *ngIf="po.lines.length">
            <button type="button" class="smp-action-secondary smp-action-sm" (click)="toggleAllDetails()">
              {{ (allExpanded() ? 'financial_breakdown.collapse_all' : 'financial_breakdown.expand_all') | translate }}
            </button>
          </div>
        </div>

        <div class="reception-summary-strip" *ngIf="po.lines.length">
          <div class="rec-kpi">
            <span>{{ 'stock.receiving.detail.col_ordered' | translate }}</span>
            <strong>{{ receptionTotals().ordered | number:'1.0-3' }}</strong>
          </div>
          <div class="rec-kpi success">
            <span>{{ 'stock.receiving.detail.col_received' | translate }}</span>
            <strong>{{ receptionTotals().received | number:'1.0-3' }}</strong>
          </div>
          <div class="rec-kpi" [class.warning]="receptionTotals().remaining > 0">
            <span>{{ 'stock.receiving.detail.col_remaining' | translate }}</span>
            <strong>{{ receptionTotals().remaining | number:'1.0-3' }}</strong>
          </div>
          <div class="rec-kpi progress">
            <div class="rec-kpi-head">
              <span>{{ 'stock.receiving.detail.progress_label' | translate }}</span>
              <strong>{{ receptionTotals().percent }}%</strong>
            </div>
            <div class="progress-track" role="progressbar" [attr.aria-valuenow]="receptionTotals().percent" aria-valuemin="0" aria-valuemax="100">
              <span class="progress-fill" [class.complete]="receptionTotals().percent >= 100" [style.width.%]="receptionTotals().percent"></span>
            </div>
          </div>
        </div>

        <div class="table-container" *ngIf="po.lines.length; else noLines">
          <table class="receiving-table">
            <thead>
              <tr>
                <th>{{ 'stock.receiving.detail.col_product' | translate }}</th>
                <th>{{ 'stock.receiving.detail.col_unit' | translate }}</th>
                <th class="text-right">{{ 'stock.receiving.detail.col_ordered' | translate }}</th>
                <th class="text-right">{{ 'stock.receiving.detail.col_received' | translate }}</th>
                <th class="text-right">{{ 'stock.receiving.detail.col_remaining' | translate }}</th>
                <th class="text-center">{{ 'stock.receiving.detail.col_status' | translate }}</th>
                <th class="text-right">{{ 'financial_breakdown.total_ttc' | translate }}</th>
                <th class="text-center">{{ 'common.actions' | translate }}</th>
              </tr>
            </thead>
            <tbody>
              <ng-container *ngFor="let line of po.lines; let i = index; trackBy: trackByIndex">
                <!-- Master Logistics Row -->
                <tr class="master-row" [class.expanded]="isExpanded(i)">
                  <td class="product-cell">
                    <button type="button" class="toggle-btn" (click)="toggleLineDetails(i)" [attr.aria-expanded]="isExpanded(i)" [title]="'stock.receiving.detail.financial_detail' | translate">
                      <span class="chevron" [class.open]="isExpanded(i)">▶</span>
                    </button>
                    <span class="product-id font-medium" [title]="line.productName || line.productId">
                      <strong>{{ line.productName || line.productId }}</strong>
                      <small class="prod-sku-meta" *ngIf="line.productSku">{{ line.productSku }}</small>
                      <small class="prod-conv-meta" *ngIf="(line.factorToBase ?? 1) > 1">
                        1 {{ line.unit }} = {{ line.factorToBase }} {{ line.baseUnit || 'PIECE' }}
                      </small>
                    </span>
                  </td>
                  <td><span class="unit-tag">{{ line.unit }}</span></td>
                  <td class="text-right font-bold">{{ line.orderedQuantity }}</td>
                  <td class="text-right text-success">
                    <div>{{ line.receivedQuantity }}</div>
                    <div class="line-progress-wrap">
                      <span class="line-progress-bar" [class.complete]="lineProgressPercent(line) >= 100" [style.width.%]="lineProgressPercent(line)"></span>
                    </div>
                  </td>
                  <td class="text-right font-medium" [class.text-warning]="line.remainingQuantity > 0" [class.text-success]="line.remainingQuantity <= 0">
                    {{ line.remainingQuantity }}
                    <small class="prod-conv-meta" *ngIf="line.remainingQuantity > 0">{{ lineProgressPercent(line) }}%</small>
                  </td>
                  <td class="text-center">
                    <span class="line-status" [class]="line.status.toLowerCase()">{{ lineStatusLabel(line.status) }}</span>
                  </td>
                  <td class="text-right font-bold text-success">{{ formatMoney(lineTotal(line), po.currency) }}</td>
                  <td class="text-center actions-cell">
                    <button type="button" class="smp-action-outline smp-action-sm" *ngIf="line.receivable && canReceive()" (click)="startReceive(line, i)" [disabled]="store.saving()">
                      {{ 'stock.receiving.detail.receive_btn' | translate }}
                    </button>
                  </td>
                </tr>

                <!-- Financial Breakdown Sub-Row -->
                <tr class="financial-sub-row" *ngIf="isExpanded(i)">
                  <td colspan="8">
                    <div class="line-fin-breakdown">
                      <div class="fin-pill">
                        <span class="fin-lbl">{{ 'financial_breakdown.unit_price_ht' | translate }}</span>
                        <strong class="fin-val">{{ formatMoney(lineUnitPriceHT(line), po.currency) }}</strong>
                      </div>
                      <div class="fin-sep">× {{ line.orderedQuantity }} =</div>
                      <div class="fin-pill">
                        <span class="fin-lbl">{{ 'financial_breakdown.gross_ht' | translate }}</span>
                        <strong class="fin-val">{{ formatMoney(lineGross(line), po.currency) }}</strong>
                      </div>
                      <div class="fin-pill discount" *ngIf="(line.discountAmount ?? 0) > 0">
                        <span class="fin-lbl">{{ 'financial_breakdown.discount' | translate }}</span>
                        <strong class="fin-val text-danger">-{{ formatMoney(line.discountAmount, po.currency) }}</strong>
                      </div>
                      <div class="fin-pill net">
                        <span class="fin-lbl">{{ 'financial_breakdown.net_ht' | translate }}</span>
                        <strong class="fin-val font-medium">{{ formatMoney(lineNet(line), po.currency) }}</strong>
                      </div>
                      <div class="fin-pill vat" *ngIf="line.vatApplicable !== false && (line.vatAmount != null || (line.vatRate ?? 0) > 0)">
                        <span class="fin-lbl">
                          {{ 'financial_breakdown.vat' | translate }}
                          <small *ngIf="line.vatRate">({{ line.vatRate }}%)</small>
                        </span>
                        <strong class="fin-val">+{{ formatMoney(lineVatAmount(line), po.currency) }}</strong>
                      </div>
                      <div class="fin-pill vat-none" *ngIf="line.vatApplicable === false">
                        <span class="fin-lbl">{{ 'financial_breakdown.vat' | translate }}</span>
                        <span class="fin-val text-muted">{{ 'financial_breakdown.no_vat' | translate }}</span>
                      </div>
                      <div class="fin-pill total">
                        <span class="fin-lbl font-bold">{{ 'financial_breakdown.total_ttc' | translate }}</span>
                        <strong class="fin-val text-success font-bold">{{ formatMoney(lineTotal(line), po.currency) }}</strong>
                      </div>
                    </div>
                  </td>
                </tr>
              </ng-container>
            </tbody>
          </table>
        </div>

        <ng-template #noLines>
          <app-empty-state icon="RCV" [title]="'stock.receiving.detail.lines_empty_title' | translate" [description]="'stock.receiving.detail.lines_empty_desc' | translate" />
        </ng-template>

        <!-- Order Financial Summary Breakdown Card -->
        <div class="summary-wrapper" *ngIf="financialSummary() as summary">
          <div class="summary-spacer"></div>
          <div class="summary-box">
            <app-financial-breakdown
              [data]="summary"
              [title]="'financial_breakdown.summary_title' | translate"
              [badge]="po.currency || ''"
              [bordered]="true"
              [showUnitDetails]="false"
            />
          </div>
        </div>
      </section>

      <section class="receive-section smp-card" *ngIf="receiveLineIndex() !== null">
        <h4>{{ 'stock.receiving.detail.receive_title' | translate }}</h4>
        <p>{{ 'stock.receiving.detail.receive_desc' | translate : { product: receiveProduct(), remaining: receiveRemaining() } }}</p>
        <div class="conversion-preview-banner" *ngIf="receiveStockPreview() as prev">
          <strong>{{ 'workspaces.purchases.stock_impact_label' | translate }} :</strong>
          <span>+{{ prev }} ({{ po.locationCode }})</span>
        </div>
        <div class="receive-form">
          <app-smp-field [label]="'stock.receiving.detail.receive_qty' | translate" [required]="true" [error]="receiveValidationMessage()">
            <input type="number" min="0.001" [max]="receiveRemaining()" step="0.001" [(ngModel)]="receiveQuantity" name="receiveQty"
              (keyup.enter)="onReceiveEnter()" />
          </app-smp-field>
          <app-smp-field [label]="'workspaces.purchases.supplier_invoice_ref' | translate">
            <input type="text" [ngModel]="receiveInvoiceRef()" (ngModelChange)="receiveInvoiceRef.set($event)" name="receiveInvoiceRef" placeholder="FA-2026-..." />
          </app-smp-field>
          <div class="receive-actions">
            <button class="smp-action-secondary" (click)="cancelReceive()">{{ 'common.cancel' | translate }}</button>
            <button class="smp-action-primary" (click)="openReceiveConfirm()" [disabled]="!receiveQuantity() || Number(receiveQuantity()) <= 0 || Number(receiveQuantity()) > receiveRemaining() || store.saving()">
              {{ 'stock.receiving.detail.confirm_receive_btn' | translate }}
            </button>
          </div>
        </div>
      </section>

      <section class="receive-section smp-card" *ngIf="(po.receiptHistory?.length ?? 0) > 0">
        <h4>{{ 'workspaces.purchases.receipt_history_title' | translate }}</h4>
        <div class="table-container">
          <table class="receiving-table">
            <thead>
              <tr>
                <th>{{ 'workspaces.dataExchange.col_date' | translate }}</th>
                <th>{{ 'stock.receiving.detail.col_product' | translate }}</th>
                <th class="text-right">{{ 'workspaces.purchases.col_entered' | translate }}</th>
                <th class="text-right">{{ 'workspaces.purchases.col_stock_added' | translate }}</th>
                <th>{{ 'workspaces.purchases.supplier_invoice_ref' | translate }}</th>
                <th>{{ 'stock.receiving.detail.movement_id' | translate }}</th>
              </tr>
            </thead>
            <tbody>
              <tr *ngFor="let h of po.receiptHistory">
                <td>{{ h.receivedAt | date:'short' }}</td>
                <td><strong>{{ h.productName }}</strong></td>
                <td class="text-right">{{ h.quantityReceived }} {{ h.unit }}</td>
                <td class="text-right text-success font-bold">
                  +{{ h.baseQuantityAdded }} {{ h.baseUnit }}
                  <small class="prod-conv-meta" *ngIf="h.factorToBase > 1">(×{{ h.factorToBase }})</small>
                </td>
                <td>{{ h.supplierInvoiceRef || '—' }}</td>
                <td>
                  <a class="mov-link" [routerLink]="['/app/stock/movements', h.productId]">{{ h.movementId }}</a>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      <section class="receive-section smp-card" *ngIf="receiveResult() as rr" aria-live="polite">
        <h4>{{ 'stock.receiving.detail.receive_result_title' | translate }}</h4>
        <div class="receive-result" [class.success]="rr.success" [class.failed]="!rr.success">
          <span>{{ rr.success ? ('stock.receiving.status_success' | translate) : ('stock.receiving.status_failed' | translate) }}</span>
          <span *ngIf="rr.movementId">{{ 'stock.receiving.detail.movement_id' | translate }}: {{ rr.movementId }}</span>
          <span *ngIf="rr.error">{{ rr.error }}</span>
        </div>
        <div *ngIf="rr.success && store.refreshError() as refreshError"
          class="refresh-error" role="alert" aria-live="polite" data-testid="receipt-refresh-error">
          <p>{{ 'stock.receiving.detail.refresh_failed' | translate }}</p>
          <small>{{ refreshError }}</small>
          <button type="button" class="smp-action-secondary"
            [disabled]="store.refreshingPurchaseOrder()"
            (click)="retryPurchaseOrderRefresh()">
            {{ (store.refreshingPurchaseOrder()
              ? 'stock.receiving.detail.refreshing'
              : 'stock.receiving.detail.retry_refresh') | translate }}
          </button>
        </div>
      </section>

      <section class="receive-section smp-card" *ngIf="(po.events?.length ?? 0) > 0">
        <h4>{{ 'commercial.purchases.events_title' | translate }}</h4>
        <div class="po-events-list">
          <div class="po-event-row" *ngFor="let ev of po.events" [class]="ev.type.toLowerCase()">
            <span class="po-event-dot" aria-hidden="true"></span>
            <div class="po-event-body">
              <strong>{{ ev.label }}</strong>
              <small>{{ ev.timestamp | date:'dd/MM/yyyy HH:mm' }} · {{ ev.actor }}</small>
            </div>
          </div>
        </div>
      </section>
    </ng-container>

    <app-confirm-modal
      [isOpen]="!!confirmAction()"
      [title]="confirmTitle()"
      [message]="confirmMessage()"
      [tone]="confirmTone()"
      [confirmLabel]="'common.confirm' | translate"
      [cancelLabel]="'common.cancel' | translate"
      [processing]="store.saving()"
      (confirm)="executeAction()"
      (cancel)="confirmAction.set(null)"
    />

    <app-confirm-modal
      [isOpen]="showReceiveConfirm()"
      [title]="'stock.receiving.detail.confirm_receive_title' | translate"
      [message]="'stock.receiving.detail.confirm_receive_msg' | translate"
      tone="primary"
      [confirmLabel]="'common.confirm' | translate"
      [cancelLabel]="'common.cancel' | translate"
      [processing]="store.saving()"
      (confirm)="confirmReceive()"
      (cancel)="showReceiveConfirm.set(false)"
    />
  `,
  styles: [`
    .po-pipeline { display:flex; flex-wrap:wrap; align-items:center; gap:8px 12px; padding:12px 16px; margin-bottom:14px; border-radius:var(--smp-radius-md); background:var(--smp-surface); border:1px solid var(--smp-border); }
    .pipe-step { display:inline-flex; align-items:center; gap:7px; font-size:.82rem; font-weight:750; color:var(--smp-muted); }
    .pipe-step b { display:inline-grid; place-items:center; width:22px; height:22px; border-radius:999px; background:var(--smp-surface-soft); border:1px solid var(--smp-border); font-size:.72rem; }
    .pipe-step.done { color:var(--smp-success, #10b981); }
    .pipe-step.done b { background:color-mix(in srgb, #10b981 14%, transparent); border-color:color-mix(in srgb, #10b981 40%, transparent); color:var(--smp-success, #10b981); }
    .pipe-step.active { color:var(--smp-primary); }
    .pipe-step.active b { background:var(--smp-primary); border-color:var(--smp-primary); color:#fff; }
    .pipe-sep { color:var(--smp-muted); }
    .inv-ref-tag { font-size:.74rem; color:var(--smp-primary); font-weight:700; }
    .prod-sku-meta, .prod-conv-meta { display:block; font-size:.72rem; color:var(--smp-muted); font-weight:600; }
    .conversion-preview-banner { display:flex; flex-wrap:wrap; gap:8px; align-items:center; margin-bottom:12px; padding:10px 12px; border-radius:10px; border:1px solid color-mix(in srgb, var(--smp-primary) 30%, var(--smp-border)); background:var(--smp-primary-soft); color:var(--smp-text); font-size:.85rem; }
    .mov-link { color:var(--smp-primary); font-weight:700; text-decoration:none; }
    .mov-link:hover { text-decoration:underline; }
    .cycle-note { display:flex; flex-wrap:wrap; align-items:center; gap:6px 10px; margin-bottom:14px; padding:9px 14px; border-radius:var(--smp-radius-sm); border:1px solid color-mix(in srgb, var(--smp-primary) 24%, var(--smp-border)); background:var(--smp-surface-soft); font-size:.78rem; color:var(--smp-muted); }
    .cycle-note strong { color:var(--smp-text); }
    .po-events-list { display:grid; gap:7px; }
    .po-event-row { display:grid; grid-template-columns:10px minmax(0,1fr); align-items:start; gap:10px; padding:8px 11px; border:1px solid var(--smp-border-soft); border-radius:var(--smp-radius-sm); background:var(--smp-surface-soft); }
    .po-event-dot { width:8px; height:8px; border-radius:999px; background:var(--smp-muted); margin-top:5px; }
    .po-event-row.approved .po-event-dot, .po-event-row.received .po-event-dot, .po-event-row.closed .po-event-dot { background:var(--smp-success, #10b981); }
    .po-event-row.submitted .po-event-dot { background:var(--smp-primary); }
    .po-event-row.cancelled .po-event-dot { background:var(--smp-danger, #ef4444); }
    .po-event-body { display:grid; gap:1px; }
    .po-event-body strong { font-size:.82rem; color:var(--smp-text); }
    .po-event-body small { font-size:.72rem; color:var(--smp-muted); }
    .detail-grid { padding:var(--smp-space-5); margin-bottom:16px; }
    .info-grid { display:grid; grid-template-columns:repeat(3,1fr); gap:var(--smp-space-3); }
    .info-item { display:flex; flex-direction:column; gap:4px; border:1px solid var(--smp-border); background:var(--smp-surface-soft); border-radius:10px; padding:var(--smp-space-3); }
    .info-item span { font-size:.76rem; color:var(--smp-muted); font-weight:800; text-transform:uppercase; }
    .info-item strong { font-size:.95rem; }
    .supplier-identity { display:flex; flex-direction:column; gap:2px; }
    .supplier-identity strong { font-size:.95rem; }
    .supplier-fiche-link { color:var(--smp-primary); text-decoration:none; font-weight:600; }
    .supplier-fiche-link:hover { text-decoration:underline; }
    .supplier-identity small { font-size:.78rem; color:var(--smp-muted); }
    .status-badge { padding:3px 10px; border-radius:6px; font-size:.76rem; font-weight:600; display:inline-block; text-align:center; width:fit-content; }
    .status-badge.draft { background:#F3E5F5; color:#7B1FA2; }
    .status-badge.pending { background:#FFF8E1; color:#F57F17; }
    .status-badge.approved { background:#E8F5E9; color:#2E7D32; }
    .status-badge.receiving { background:#E3F2FD; color:#1565C0; }
    .status-badge.closed { background:#ECEFF1; color:#546E7A; }
    .status-badge.cancelled { background:#FFEBEE; color:#C62828; }
    .actions-strip { display:flex; gap:10px; margin-bottom:16px; flex-wrap:wrap; }
    .lines-section { padding:var(--smp-space-5); margin-bottom:16px; }
    .lines-header { display:flex; justify-content:space-between; align-items:center; margin-bottom:12px; gap:10px; flex-wrap:wrap; }
    .lines-header h4 { margin:0; font-size:.95rem; font-weight:700; }
    .lines-count { font-size:.8rem; color:var(--smp-muted); font-weight:600; margin-inline-start:8px; }
    .reception-summary-strip { display:grid; grid-template-columns:repeat(3,minmax(100px,1fr)) minmax(180px,1.5fr); gap:10px; margin-bottom:14px; }
    .rec-kpi { display:grid; gap:4px; padding:10px 12px; border:1px solid var(--smp-border); border-radius:8px; background:var(--smp-surface-soft); }
    .rec-kpi span { font-size:.72rem; font-weight:600; text-transform:uppercase; color:var(--smp-muted); letter-spacing:.03em; }
    .rec-kpi strong { font-size:1.05rem; font-weight:700; color:var(--smp-text); font-variant-numeric:tabular-nums; }
    .rec-kpi.success strong { color:var(--smp-success, #10b981); }
    .rec-kpi.warning strong { color:var(--smp-warning, #f59e0b); }
    .rec-kpi-head { display:flex; justify-content:space-between; align-items:baseline; gap:8px; }
    .progress-track { width:100%; height:7px; border-radius:999px; background:var(--smp-border); overflow:hidden; }
    .progress-fill { display:block; height:100%; border-radius:999px; background:var(--smp-primary); transition:width 220ms ease; }
    .progress-fill.complete { background:var(--smp-success, #10b981); }
    .line-progress-wrap { width:64px; height:4px; border-radius:999px; background:var(--smp-border); overflow:hidden; margin-inline-start:auto; margin-top:4px; }
    .line-progress-bar { display:block; height:100%; border-radius:999px; background:var(--smp-primary); }
    .line-progress-bar.complete { background:var(--smp-success, #10b981); }
    .table-container { overflow-x:auto; margin-bottom:20px; border-radius:10px; border:1px solid var(--smp-border); }
    .receiving-table { width:100%; border-collapse:collapse; font-size:.84rem; }
    .receiving-table th { background:var(--smp-surface-soft); color:var(--smp-muted); font-weight:800; padding:10px 12px; border-bottom:1px solid var(--smp-border); font-size:.74rem; text-transform:uppercase; letter-spacing:0.03em; }
    .receiving-table td { padding:10px 12px; border-bottom:1px solid var(--smp-border); color:var(--smp-text); }
    .master-row:hover { background:var(--smp-surface-soft); }
    .master-row.expanded { background:color-mix(in srgb, var(--smp-primary-soft, #eef2ff) 40%, transparent); }
    .product-cell { display:flex; align-items:center; gap:8px; }
    .toggle-btn { background:transparent; border:none; cursor:pointer; padding:2px; display:inline-flex; align-items:center; justify-content:center; }
    .chevron { font-size:.7rem; color:var(--smp-muted); transition:transform .2s ease; display:inline-block; }
    .chevron.open { transform:rotate(90deg); color:var(--smp-primary); }
    .financial-sub-row td { background:var(--smp-surface-soft); padding-block:8px 12px; padding-inline:36px 16px; border-bottom:1px solid var(--smp-border); }
    .line-fin-breakdown { display:flex; flex-wrap:wrap; align-items:center; gap:10px; font-size:.78rem; }
    .fin-pill { display:flex; align-items:center; gap:5px; background:var(--smp-surface); border:1px solid var(--smp-border); border-radius:8px; padding:4px 8px; }
    .fin-pill.discount .fin-val { color:var(--smp-danger); }
    .fin-pill.vat .fin-val { color:var(--smp-primary); }
    .fin-pill.total { border-color:color-mix(in srgb, var(--smp-success, #10b981) 40%, transparent); background:var(--smp-success-soft, rgba(16,185,129,.06)); }
    .fin-lbl { color:var(--smp-muted); font-weight:600; font-size:.72rem; }
    .fin-val { color:var(--smp-text); }
    .fin-sep { color:var(--smp-muted); font-size:.75rem; font-weight:600; }
    .text-right { text-align:end; }
    .text-center { text-align:center; }
    .font-bold { font-weight:700; }
    .font-medium { font-weight:600; }
    .text-muted { color:var(--smp-muted); font-size:.75rem; }
    .text-success { color:var(--smp-success, #10b981); }
    .text-warning { color:var(--smp-warning, #f59e0b); }
    .text-danger { color:var(--smp-danger, #ef4444); }
    .unit-tag { padding:2px 8px; background:var(--smp-surface-soft); border:1px solid var(--smp-border); border-radius:6px; font-size:.72rem; font-weight:700; }
    .summary-wrapper { display:flex; justify-content:flex-end; margin-top:16px; }
    .summary-spacer { flex:1; }
    .summary-box { width:360px; max-width:100%; }
    .line-status { padding:2px 8px; border-radius:6px; font-size:.72rem; font-weight:800; text-align:center; display:inline-block; }
    .line-status.pending { background:#FFF8E1; color:#F57F17; }
    .line-status.partial { background:#E3F2FD; color:#1565C0; }
    .line-status.complete { background:#E8F5E9; color:#2E7D32; }
    .receive-section { padding:var(--smp-space-5); margin-bottom:16px; }
    .receive-section h4 { margin:0 0 6px; font-size:.9rem; font-weight:800; }
    .receive-section p { margin:0 0 12px; font-size:.85rem; color:var(--smp-muted); }
    .receive-form { display:flex; gap:12px; align-items:flex-end; flex-wrap:wrap; }
    .receive-actions { display:flex; gap:8px; }
    .receive-result { padding:12px; border-radius:12px; display:flex; flex-direction:column; gap:4px; }
    .receive-result.success { background:#E8F5E9; color:#2E7D32; }
    .receive-result.failed { background:#FFEBEE; color:#C62828; }
    .refresh-error { display:flex; flex-direction:column; align-items:flex-start; gap:8px; margin-top:12px; padding:12px; border:1px solid var(--smp-warning-border, #FDE68A); border-radius:12px; background:var(--smp-warning-soft, #FFFBEB); color:var(--smp-text, #78350F); }
    .refresh-error p, .refresh-error small { margin:0; }
    @media(max-width:900px) { .info-grid, .reception-summary-strip { grid-template-columns:1fr; } .summary-box { width:100%; } }
  `],
})
export class ReceivingDetailPage implements OnInit {
  readonly currencySvc = inject(CurrencyService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  protected readonly translate = inject(TranslateService);
  private readonly toast = inject(ToastService);
  readonly store = inject(ReceivingStore);

  readonly confirmAction = signal<'submit' | 'approve' | 'cancel' | null>(null);
  readonly receiveLineIndex = signal<number | null>(null);
  readonly receiveQuantity = signal<number>(1);
  readonly receiveInvoiceRef = signal<string>('');
  readonly receiveProduct = signal<string>('');
  readonly receiveRemaining = signal<number>(0);
  readonly receiveResult = signal<{ success: boolean; movementId?: string; error?: string } | null>(null);
  readonly showReceiveConfirm = signal(false);
  readonly expandedLines = signal<Set<number>>(new Set<number>());

  ngOnInit(): void {
    const id = this.route.snapshot.paramMap.get('id') || '';
    if (id) {
      this.store.loadPurchaseOrder(id);
    }
  }

  retry(): void {
    const id = this.route.snapshot.paramMap.get('id') || '';
    if (id) {
      this.store.loadPurchaseOrder(id);
    }
  }

  retryPurchaseOrderRefresh(): void {
    const id = this.po()?.id;
    if (id) {
      this.store.reloadPurchaseOrder(id);
    }
  }

  readonly po = computed(() => this.store.selectedPurchaseOrder());

  readonly titleLabel = computed(() => {
    const p = this.po();
    if (!p) return this.translate.instant('stock.receiving.detail.title_fallback');
    const shortId = p.id.length > 16 ? `${p.id.slice(0, 12)}…` : p.id;
    return `${this.translate.instant('stock.receiving.detail.title')} ${shortId}`;
  });

  readonly confirmTitle = computed(() => this.translate.instant(`stock.receiving.detail.confirm_${this.confirmAction()}_title`));
  readonly confirmMessage = computed(() => this.translate.instant(`stock.receiving.detail.confirm_${this.confirmAction()}_msg`));
  readonly confirmTone = computed(() => this.confirmAction() === 'cancel' ? 'warning' : 'primary');

  statusClass(s: PurchaseOrderStatus): string { return s.toLowerCase(); }
  statusLabel(s: PurchaseOrderStatus): string {
    return this.translate.instant(`stock.receiving.status_${s.toLowerCase()}`);
  }
  lineStatusLabel(s: string): string {
    return this.translate.instant(`stock.receiving.status_line_${s.toLowerCase()}`);
  }

  canSubmit(): boolean { return this.po()?.status === 'DRAFT'; }
  canApprove(): boolean { return this.po()?.status === 'PENDING'; }
  canCancel(): boolean { const s = this.po()?.status; return s !== 'CLOSED' && s !== 'CANCELLED' && !!s; }
  canReceive(): boolean { const s = this.po()?.status; return s === 'APPROVED' || s === 'RECEIVING'; }

  readonly receptionTotals = computed(() => {
    const lines = this.po()?.lines ?? [];
    const ordered = lines.reduce((s, l) => s + Number(l.orderedQuantity || 0), 0);
    const received = lines.reduce((s, l) => s + Number(l.receivedQuantity || 0), 0);
    const remaining = Math.max(0, Math.round((ordered - received) * 1000) / 1000);
    const percent = ordered > 0 ? Math.min(100, Math.round((received / ordered) * 100)) : 0;
    return { ordered, received, remaining, percent };
  });

  lineProgressPercent(line: PurchaseOrderLineResponse): number {
    const ordered = Number(line.orderedQuantity || 0);
    if (ordered <= 0) return 0;
    return Math.min(100, Math.round((Number(line.receivedQuantity || 0) / ordered) * 100));
  }

  isExpanded(index: number): boolean {
    return this.expandedLines().has(index);
  }

  toggleLineDetails(index: number): void {
    this.expandedLines.update(set => {
      const next = new Set(set);
      if (next.has(index)) next.delete(index);
      else next.add(index);
      return next;
    });
  }

  readonly allExpanded = computed(() => {
    const lines = this.po()?.lines;
    if (!lines || lines.length === 0) return false;
    return this.expandedLines().size === lines.length;
  });

  toggleAllDetails(): void {
    const lines = this.po()?.lines;
    if (!lines) return;
    if (this.allExpanded()) {
      this.expandedLines.set(new Set<number>());
    } else {
      this.expandedLines.set(new Set<number>(lines.map((_, i) => i)));
    }
  }

  startReceive(line: PurchaseOrderLineResponse, index: number): void {
    this.receiveLineIndex.set(index);
    this.receiveProduct.set(line.productName || line.productId);
    this.receiveRemaining.set(line.remainingQuantity);
    this.receiveQuantity.set(line.remainingQuantity);
    this.receiveInvoiceRef.set(this.po()?.supplierInvoiceRef ?? '');
    this.receiveResult.set(null);
  }

  receiveStockPreview(): string | null {
    const idx = this.receiveLineIndex();
    const line = idx != null ? this.po()?.lines[idx] : null;
    const qty = Number(this.receiveQuantity() || 0);
    if (!line || !Number.isFinite(qty) || qty <= 0) return null;
    const factor = Number(line.factorToBase ?? 1);
    const added = Math.round(qty * factor * 1e6) / 1e6;
    const base = line.baseUnit || 'PIECE';
    return factor > 1
      ? `${qty} ${line.unit} × ${factor} = ${added} ${base}`
      : `${added} ${base}`;
  }

  cancelReceive(preserveResult = false): void {
    this.receiveLineIndex.set(null);
    this.receiveQuantity.set(1);
    if (!preserveResult) {
      this.receiveResult.set(null);
    }
    this.showReceiveConfirm.set(false);
  }

  openReceiveConfirm(): void {
    if (!this.receiveQuantity() || Number(this.receiveQuantity()) <= 0 || Number(this.receiveQuantity()) > this.receiveRemaining()) return;
    this.showReceiveConfirm.set(true);
  }

  onReceiveEnter(): void {
    this.openReceiveConfirm();
  }

  readonly receiveValidationMessage = computed(() => {
    const qty = Number(this.receiveQuantity() || 0);
    const remaining = this.receiveRemaining();
    if (qty > 0 && qty > remaining) {
      return this.translate.instant('stock.receiving.detail.receive_qty_exceeds', { remaining });
    }
    return null;
  });

  confirmReceive(): void {
    this.showReceiveConfirm.set(false);
    const idx = this.receiveLineIndex();
    const poId = this.po()?.id;
    const qty = Number(this.receiveQuantity() || 0);
    if (idx === null || !poId || qty <= 0 || qty > this.receiveRemaining()) return;
    const idempotencyKey = `${poId}-${idx}-${qty}-${Date.now()}`;
    this.store.receiveLine(poId, {
      lineIndex: idx,
      quantity: qty,
      supplierInvoiceRef: this.receiveInvoiceRef().trim() || undefined,
      idempotencyKey,
    }).subscribe(success => {
      if (success) {
        this.receiveResult.set({ success: true });
        this.cancelReceive(true);
      } else {
        this.receiveResult.set({ success: false, error: this.store.actionError() || this.translate.instant('stock.receiving.detail.receipt_failed') });
      }
    });
  }

  executeAction(): void {
    const action = this.confirmAction();
    const id = this.po()?.id;
    if (!action || !id) return;

    let obs$: Observable<boolean>;
    switch (action) {
      case 'submit': obs$ = this.store.submitPurchaseOrder(id); break;
      case 'approve': obs$ = this.store.approvePurchaseOrder(id); break;
      case 'cancel': obs$ = this.store.cancelPurchaseOrder(id); break;
    }
    obs$.subscribe(success => {
      this.confirmAction.set(null);
      if (!success) {
        this.toast.error(this.store.actionError() ?? this.translate.instant('stock.receiving.detail.action_error'));
      }
    });
  }

  lineUnitPriceHT(line: PurchaseOrderLineResponse): number {
    return line.unitPriceHT ?? line.unitPrice ?? 0;
  }

  formatMoney(amount: number | null | undefined, currencyCode: string | null | undefined): string {
    return this.currencySvc.formatInCurrency(amount, currencyCode);
  }

  lineVatAmount(line: PurchaseOrderLineResponse): number {
    return line.vatAmount ?? 0;
  }

  lineGross(line: PurchaseOrderLineResponse): number {
    if (line.grossHT != null) return line.grossHT;
    const price = line.unitPriceHT ?? line.unitPrice ?? 0;
    return price * (line.orderedQuantity ?? 0);
  }

  lineNet(line: PurchaseOrderLineResponse): number {
    if (line.netHT != null) return line.netHT;
    const gross = this.lineGross(line);
    const discount = line.discountAmount ?? 0;
    return gross - discount;
  }

  lineTotal(line: PurchaseOrderLineResponse): number {
    if (line.totalTTC != null) return line.totalTTC;
    const net = this.lineNet(line);
    const vat = line.vatAmount ?? 0;
    return net + vat;
  }

  readonly financialSummary = computed<FinancialBreakdownData | null>(() => {
    const p = this.po();
    if (!p || !p.lines || p.lines.length === 0) return null;

    let totalGrossHT = 0;
    let totalDiscount = 0;
    let totalNetHT = 0;
    let totalVat = 0;
    let grandTotalTTC = 0;

    for (const line of p.lines) {
      const gross = this.lineGross(line);
      const discount = line.discountAmount ?? 0;
      const net = this.lineNet(line);
      const vat = line.vatAmount ?? 0;
      const ttc = this.lineTotal(line);

      totalGrossHT += gross;
      totalDiscount += discount;
      totalNetHT += net;
      totalVat += vat;
      grandTotalTTC += ttc;
    }

    return {
      grossHT: totalGrossHT,
      discountAmount: totalDiscount,
      netHT: totalNetHT,
      vatApplicable: totalVat > 0,
      vatAmount: totalVat,
      totalTTC: grandTotalTTC,
      currency: p.currency,
    };
  });

  readonly trackByIndex = (_i: number) => _i;

  protected readonly Number = Number;
}
