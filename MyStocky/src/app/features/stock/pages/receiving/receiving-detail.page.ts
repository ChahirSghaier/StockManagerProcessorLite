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
      <a class="smp-action-secondary" routerLink="/app/stock/receiving">
        {{ 'stock.receiving.detail.back_list' | translate }}
      </a>
    </app-page-header>

    <app-error-state *ngIf="store.actionError() as msg" [title]="'common.error' | translate" [description]="msg" />

    <app-skeleton-list *ngIf="store.loading()" [rows]="5" />

    <app-error-state *ngIf="store.error() as msg" [title]="'common.error' | translate" [description]="msg" [retryLabel]="'common.retry' | translate" (retry)="retry()" />

    <ng-container *ngIf="!store.loading() && !store.error() && po() as po">
      <section class="detail-grid smp-card">
        <div class="info-grid">
          <div class="info-item">
            <span>{{ 'stock.receiving.detail.po_id' | translate }}</span>
            <strong>{{ po.id }}</strong>
          </div>
          <div class="info-item">
            <span>{{ 'stock.receiving.detail.status' | translate }}</span>
            <strong [class]="'status-badge ' + statusClass(po.status)">{{ statusLabel(po.status) }}</strong>
          </div>
          <div class="info-item">
            <span>{{ 'stock.receiving.detail.supplier' | translate }}</span>
            <ng-container *ngIf="store.selectedSupplier() as s; else supplierUuid">
              <div class="supplier-identity">
                <strong>{{ s.name }}</strong>
                <small>{{ 'stock.receiving.detail.supplier_code' | translate }} : {{ s.code }}</small>
                <small>{{ 'stock.receiving.detail.supplier_mf' | translate }} : {{ s.matriculeFiscal }}</small>
                <small *ngIf="s.phone">{{ 'stock.receiving.detail.supplier_phone' | translate }} : {{ s.phone }}</small>
              </div>
            </ng-container>
            <ng-template #supplierUuid><strong>{{ po.supplierId }}</strong></ng-template>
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
          <div class="info-item" *ngIf="po.approvedAt">
            <span>{{ 'stock.receiving.detail.approved_at' | translate }}</span>
            <strong>{{ po.approvedAt | date:'medium' }}</strong>
          </div>
          <div class="info-item" *ngIf="po.closedAt">
            <span>{{ 'stock.receiving.detail.closed_at' | translate }}</span>
            <strong>{{ po.closedAt | date:'medium' }}</strong>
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
            <button type="button" class="smp-action-secondary sm" (click)="toggleAllDetails()">
              {{ (allExpanded() ? 'financial_breakdown.collapse_all' : 'financial_breakdown.expand_all') | translate }}
            </button>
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
                    <span class="product-id font-medium" [title]="line.productId">
                      {{ line.productId.length > 18 ? (line.productId | slice:0:18) + '...' : line.productId }}
                    </span>
                  </td>
                  <td><span class="unit-tag">{{ line.unit }}</span></td>
                  <td class="text-right font-bold">{{ line.orderedQuantity }}</td>
                  <td class="text-right text-success">{{ line.receivedQuantity }}</td>
                  <td class="text-right text-warning font-medium">{{ line.remainingQuantity }}</td>
                  <td class="text-center">
                    <span class="line-status" [class]="line.status.toLowerCase()">{{ lineStatusLabel(line.status) }}</span>
                  </td>
                  <td class="text-right font-bold text-success">{{ formatMoney(lineTotal(line), po.currency) }}</td>
                  <td class="text-center actions-cell">
                    <button class="receive-btn" *ngIf="line.receivable && canReceive()" (click)="startReceive(line, i)" [disabled]="store.saving()">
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
        <div class="receive-form">
          <app-smp-field [label]="'stock.receiving.detail.receive_qty' | translate" [required]="true" [error]="receiveValidationMessage()">
            <input type="number" min="0.001" [max]="receiveRemaining()" step="0.001" [(ngModel)]="receiveQuantity" name="receiveQty"
              (keyup.enter)="onReceiveEnter()" />
          </app-smp-field>
          <div class="receive-actions">
            <button class="smp-action-secondary" (click)="cancelReceive()">{{ 'common.cancel' | translate }}</button>
            <button class="smp-action-primary" (click)="openReceiveConfirm()" [disabled]="!receiveQuantity() || Number(receiveQuantity()) <= 0 || Number(receiveQuantity()) > receiveRemaining() || store.saving()">
              {{ 'stock.receiving.detail.confirm_receive_btn' | translate }}
            </button>
          </div>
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
    .detail-grid { padding:var(--smp-space-5); margin-bottom:16px; }
    .info-grid { display:grid; grid-template-columns:repeat(3,1fr); gap:var(--smp-space-3); }
    .info-item { display:flex; flex-direction:column; gap:4px; border:1px solid var(--smp-border); background:var(--smp-surface-soft); border-radius:14px; padding:var(--smp-space-3); }
    .info-item span { font-size:.78rem; color:var(--smp-muted); font-weight:800; text-transform:uppercase; }
    .info-item strong { font-size:.95rem; }
    .supplier-identity { display:flex; flex-direction:column; gap:2px; }
    .supplier-identity strong { font-size:.95rem; }
    .supplier-identity small { font-size:.78rem; color:var(--smp-muted); }
    .status-badge { padding:4px 12px; border-radius:999px; font-size:.8rem; font-weight:800; display:inline-block; text-align:center; width:fit-content; }
    .status-badge.draft { background:#F3E5F5; color:#7B1FA2; }
    .status-badge.pending { background:#FFF8E1; color:#F57F17; }
    .status-badge.approved { background:#E8F5E9; color:#2E7D32; }
    .status-badge.receiving { background:#E3F2FD; color:#1565C0; }
    .status-badge.closed { background:#ECEFF1; color:#546E7A; }
    .status-badge.cancelled { background:#FFEBEE; color:#C62828; }
    .actions-strip { display:flex; gap:10px; margin-bottom:16px; flex-wrap:wrap; }
    .lines-section { padding:var(--smp-space-5); margin-bottom:16px; }
    .lines-header { display:flex; justify-content:space-between; align-items:center; margin-bottom:14px; }
    .lines-header h4 { margin:0; font-size:.95rem; font-weight:800; }
    .lines-count { font-size:.8rem; color:var(--smp-muted); font-weight:600; margin-inline-start:8px; }
    .sm { font-size:.75rem; padding:4px 10px; }
    .table-container { overflow-x:auto; margin-bottom:20px; border-radius:12px; border:1px solid var(--smp-border); }
    .receiving-table { width:100%; border-collapse:collapse; font-size:.84rem; }
    .receiving-table th { background:var(--smp-surface-soft); color:var(--smp-muted); font-weight:800; padding:10px 12px; border-bottom:1px solid var(--smp-border); font-size:.74rem; text-transform:uppercase; letter-spacing:0.03em; }
    .receiving-table td { padding:10px 12px; border-bottom:1px solid var(--smp-border); color:var(--smp-text); }
    .master-row:hover { background:var(--smp-surface-soft); }
    .master-row.expanded { background:color-mix(in srgb, var(--smp-primary-soft, #eef2ff) 40%, transparent); }
    .product-cell { display:flex; align-items:center; gap:8px; }
    .toggle-btn { background:transparent; border:none; cursor:pointer; padding:2px; display:inline-flex; align-items:center; justify-content:center; }
    .chevron { font-size:.7rem; color:var(--smp-muted); transition:transform .2s ease; display:inline-block; }
    .chevron.open { transform:rotate(90deg); color:var(--smp-primary); }
    .financial-sub-row td { background:var(--smp-surface-soft); padding:8px 16px 12px 36px; border-bottom:1px solid var(--smp-border); }
    .line-fin-breakdown { display:flex; flex-wrap:wrap; align-items:center; gap:10px; font-size:.78rem; }
    .fin-pill { display:flex; align-items:center; gap:5px; background:var(--smp-surface); border:1px solid var(--smp-border); border-radius:8px; padding:4px 8px; }
    .fin-pill.discount .fin-val { color:var(--smp-danger); }
    .fin-pill.vat .fin-val { color:var(--smp-primary); }
    .fin-pill.total { border-color:color-mix(in srgb, var(--smp-success, #10b981) 40%, transparent); background:var(--smp-success-soft, rgba(16,185,129,.06)); }
    .fin-lbl { color:var(--smp-muted); font-weight:600; font-size:.72rem; }
    .fin-val { color:var(--smp-text); }
    .fin-sep { color:var(--smp-muted); font-size:.75rem; font-weight:600; }
    .text-right { text-align:right; }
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
    .line-status { padding:3px 8px; border-radius:999px; font-size:.7rem; font-weight:800; text-align:center; display:inline-block; }
    .line-status.pending { background:#FFF8E1; color:#F57F17; }
    .line-status.partial { background:#E3F2FD; color:#1565C0; }
    .line-status.complete { background:#E8F5E9; color:#2E7D32; }
    .receive-btn { padding:4px 12px; border:1px solid var(--smp-primary); border-radius:999px; background:transparent; color:var(--smp-primary); font-weight:800; font-size:.72rem; cursor:pointer; }
    .receive-btn:hover { background:var(--smp-primary); color:#fff; }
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
    @media(max-width:900px) { .info-grid { grid-template-columns:1fr; } .summary-box { width:100%; } }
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
    return `${this.translate.instant('stock.receiving.detail.title')} ${p.id.slice(0, 8)}...`;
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
    this.receiveProduct.set(line.productId);
    this.receiveRemaining.set(line.remainingQuantity);
    this.receiveQuantity.set(line.remainingQuantity);
    this.receiveResult.set(null);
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
    this.store.receiveLine(poId, { lineIndex: idx, quantity: qty }).subscribe(success => {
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
