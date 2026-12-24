import { CommonModule } from '@angular/common';
import { ChangeDetectionStrategy, Component, OnInit, computed, inject, signal } from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';
import { catchError, of } from 'rxjs';
import { ConfirmModalComponent } from '../../../../../shared/ui/confirm-modal.component';
import { ErrorStateComponent } from '../../../../../shared/ui/error-state.component';
import { PageHeaderComponent } from '../../../../../shared/ui/page-header.component';
import { SkeletonListComponent } from '../../../../../shared/ui/skeleton-list.component';
import { ReturnStore } from '../../../stores/return.store';
import { ReturnOrderStatus } from '../../../models/return.model';
import { EmptyStateComponent } from '../../../../../shared/ui/empty-state.component';

@Component({
  selector: 'app-return-detail-page',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    CommonModule, FormsModule, RouterLink, TranslatePipe,
    PageHeaderComponent, ErrorStateComponent, SkeletonListComponent, ConfirmModalComponent,
    EmptyStateComponent,
  ],
  template: `
    <app-page-header
      [eyebrow]="'stock.returns.detail.eyebrow' | translate"
      [title]="titleLabel()"
      [description]="'stock.returns.detail.desc' | translate"
    >
      <a class="smp-action-secondary" routerLink="/app/stock/returns">
        {{ 'stock.returns.detail.back_list' | translate }}
      </a>
    </app-page-header>

    <app-skeleton-list *ngIf="store.detailLoading()" [rows]="5" />

    <app-error-state *ngIf="store.detailError() as msg" [title]="'common.error' | translate" [description]="msg" [retryLabel]="'common.retry' | translate" (retry)="retry()" />

    <ng-container *ngIf="!store.detailLoading() && !store.detailError() && returnOrder() as r">
      <section class="detail-grid smp-card">
        <div class="info-grid">
          <div class="info-item">
            <span>{{ 'stock.returns.detail.id' | translate }}</span>
            <strong><bdi dir="ltr">{{ r.returnOrderId }}</bdi></strong>
          </div>
          <div class="info-item">
            <span>{{ 'stock.returns.detail.status' | translate }}</span>
            <strong [class]="'status-badge ' + statusClass(r.status)">{{ statusLabel(r.status) }}</strong>
          </div>
          <div class="info-item">
            <span>{{ 'stock.returns.detail.direction' | translate }}</span>
            <strong>{{ directionLabel(r.direction) }}</strong>
          </div>
          <div class="info-item">
            <span>{{ 'stock.returns.detail.warehouse' | translate }}</span>
            <strong>{{ r.locationCode }}</strong>
          </div>
          <div class="info-item">
            <span>{{ 'stock.returns.detail.created_by' | translate }}</span>
            <strong>{{ r.createdBy }}</strong>
          </div>
          <div class="info-item">
            <span>{{ 'stock.returns.detail.created_at' | translate }}</span>
            <strong>{{ r.createdAt | date:'medium' }}</strong>
          </div>
          <div class="info-item" *ngIf="r.completedAt">
            <span>{{ 'stock.returns.detail.completed_at' | translate }}</span>
            <strong>{{ r.completedAt | date:'medium' }}</strong>
          </div>
        </div>
      </section>

      <section class="actions-strip" *ngIf="canConfirm() || canComplete() || canCancel()">
        <button class="smp-action-primary" *ngIf="canConfirm()" (click)="confirmAction.set('confirm')" [disabled]="store.actionLoading()">
          {{ 'stock.returns.detail.confirm_btn' | translate }}
        </button>
        <button class="smp-action-primary" *ngIf="canComplete()" (click)="confirmAction.set('complete')" [disabled]="store.actionLoading()">
          {{ 'stock.returns.detail.complete_btn' | translate }}
        </button>
        <button class="smp-action-secondary" *ngIf="canCancel()" (click)="confirmAction.set('cancel')" [disabled]="store.actionLoading()">
          {{ 'stock.returns.detail.cancel_btn' | translate }}
        </button>
      </section>

      <section class="lines-section smp-card">
        <h4>{{ 'stock.returns.detail.lines_title' | translate }}</h4>
        <div class="lines-grid" *ngIf="r.lines.length; else noLines">
          <div class="line-row head">
            <span>{{ 'stock.returns.detail.col_product' | translate }}</span>
            <span>{{ 'stock.returns.detail.col_unit' | translate }}</span>
            <span>{{ 'stock.returns.detail.col_qty' | translate }}</span>
            <span>{{ 'stock.returns.detail.col_movement' | translate }}</span>
            <span>{{ 'stock.returns.detail.col_reason' | translate }}</span>
          </div>
          <div class="line-row" *ngFor="let line of r.lines; let i = index; trackBy: trackByIndex">
            <span [attr.data-label]="'stock.returns.detail.col_product' | translate"><bdi dir="ltr">{{ line.productId }}</bdi></span>
            <span [attr.data-label]="'stock.returns.detail.col_unit' | translate">{{ line.unit }}</span>
            <b [attr.data-label]="'stock.returns.detail.col_qty' | translate">{{ line.quantity }}</b>
            <span [attr.data-label]="'stock.returns.detail.col_movement' | translate">
              <bdi *ngIf="line.originalMovementId; else noMovement" dir="ltr">{{ line.originalMovementId }}</bdi>
              <ng-template #noMovement>-</ng-template>
            </span>
            <span *ngIf="line.sourceInvoiceReturnId" [attr.data-label]="'stock.returns.detail.source_invoice_return' | translate">
              <bdi dir="ltr">{{ line.sourceInvoiceReturnId }}</bdi>
            </span>
            <span [attr.data-label]="'stock.returns.detail.col_reason' | translate">{{ line.reason || '-' }}</span>
          </div>
        </div>
        <ng-template #noLines>
          <app-empty-state icon="RET" [title]="'stock.returns.detail.lines_empty_title' | translate" [description]="'stock.returns.detail.lines_empty_desc' | translate" />
        </ng-template>
      </section>

      <app-error-state *ngIf="store.actionError() as msg" [title]="'common.error' | translate" [description]="msg" />
    </ng-container>

    <app-confirm-modal
      [isOpen]="!!confirmAction()"
      [title]="confirmTitle()"
      [message]="confirmMessage()"
      [tone]="confirmTone()"
      [confirmLabel]="'common.confirm' | translate"
      [cancelLabel]="'common.cancel' | translate"
      [processing]="store.actionLoading()"
      (confirm)="executeAction()"
      (cancel)="confirmAction.set(null)"
    />
  `,
  styles: [`
    .detail-grid { padding:var(--smp-space-5); margin-bottom:16px; }
    .info-grid { display:grid; grid-template-columns:repeat(3,minmax(0,1fr)); gap:var(--smp-space-3); }
    .info-item { display:flex; flex-direction:column; gap:4px; border:1px solid var(--smp-border); background:var(--smp-surface-soft); border-radius:14px; padding:var(--smp-space-3); }
    .info-item span { font-size:.78rem; color:var(--smp-muted); font-weight:800; text-transform:uppercase; }
    .info-item strong { font-size:.95rem; overflow-wrap:anywhere; }
    .status-badge { padding:4px 12px; border-radius:999px; font-size:.8rem; font-weight:800; display:inline-block; text-align:center; width:fit-content; }
    .status-badge.draft { background:#F3E5F5; color:#7B1FA2; }
    .status-badge.confirmed { background:#FFF8E1; color:#F57F17; }
    .status-badge.completed { background:#E8F5E9; color:#2E7D32; }
    .status-badge.cancelled { background:#FFEBEE; color:#C62828; }
    .actions-strip { display:flex; gap:10px; margin-bottom:16px; flex-wrap:wrap; }
    .lines-section { padding:var(--smp-space-5); margin-bottom:16px; }
    .lines-section h4 { margin:0 0 12px; font-size:.9rem; font-weight:800; }
    .lines-grid { display:grid; gap:6px; }
    .line-row { display:grid; grid-template-columns:minmax(120px,1.2fr) 70px 80px minmax(140px,1.2fr) minmax(140px,1fr); gap:8px; align-items:center; padding:8px 0; font-size:.85rem; }
    .line-row > * { min-width:0; overflow-wrap:anywhere; }
    .line-row.head { font-size:.75rem; color:var(--smp-muted); font-weight:800; padding:4px 0; }
    @media(max-width:900px) {
      .info-grid { grid-template-columns:repeat(2,minmax(0,1fr)); }
      .line-row { grid-template-columns:repeat(2,minmax(0,1fr)); gap:12px; align-items:start; }
      .line-row.head { display:none; }
      .line-row:not(.head) > * { display:flex; flex-direction:column; gap:3px; }
      .line-row:not(.head) [data-label]::before { content:attr(data-label); color:var(--smp-muted); font-size:.68rem; font-weight:800; text-transform:uppercase; }
    }
    @media(max-width:520px) {
      .info-grid { grid-template-columns:minmax(0,1fr); }
      .detail-grid, .lines-section { padding:var(--smp-space-3); }
      .actions-strip > button { flex:1 1 100%; min-height:44px; }
      .line-row { grid-template-columns:minmax(0,1fr); }
    }
  `],
})
export class ReturnDetailPage implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  protected readonly translate = inject(TranslateService);
  readonly store = inject(ReturnStore);

  readonly confirmAction = signal<'confirm' | 'complete' | 'cancel' | null>(null);

  ngOnInit(): void {
    const id = this.route.snapshot.paramMap.get('id') || '';
    if (id) {
      this.store.loadReturn(id);
    }
  }

  retry(): void {
    const id = this.route.snapshot.paramMap.get('id') || '';
    if (id) {
      this.store.loadReturn(id);
    }
  }

  readonly returnOrder = computed(() => this.store.selectedReturn());

  readonly titleLabel = computed(() => {
    const r = this.returnOrder();
    if (!r) return this.translate.instant('stock.returns.detail.title_fallback');
    return `${this.translate.instant('stock.returns.detail.title')} ${r.returnOrderId}`;
  });

  readonly confirmTitle = computed(() => this.translate.instant(`stock.returns.detail.confirm_${this.confirmAction()}_title`));
  readonly confirmMessage = computed(() => this.translate.instant(`stock.returns.detail.confirm_${this.confirmAction()}_msg`));
  readonly confirmTone = computed(() => this.confirmAction() === 'cancel' ? 'warning' : 'primary');

  statusClass(s: ReturnOrderStatus): string { return s.toLowerCase(); }
  statusLabel(s: ReturnOrderStatus): string {
    return this.translate.instant(`stock.returns.status_${s.toLowerCase()}`);
  }
  directionLabel(d: string): string {
    return this.translate.instant(`stock.returns.direction_${d.toLowerCase()}`);
  }

  canConfirm(): boolean { return this.returnOrder()?.status === 'DRAFT'; }
  canComplete(): boolean { return this.returnOrder()?.status === 'CONFIRMED'; }
  canCancel(): boolean { const s = this.returnOrder()?.status; return s !== 'COMPLETED' && s !== 'CANCELLED' && !!s; }

  executeAction(): void {
    const action = this.confirmAction();
    const id = this.returnOrder()?.returnOrderId;
    if (!action || !id) return;

    switch (action) {
      case 'confirm':
        this.store.confirmReturn(id).pipe(catchError(() => of(false))).subscribe(() => this.confirmAction.set(null));
        break;
      case 'complete':
        this.store.completeReturn(id).pipe(catchError(() => of(false))).subscribe(() => this.confirmAction.set(null));
        break;
      case 'cancel':
        this.store.cancelReturn(id).pipe(catchError(() => of(false))).subscribe(() => this.confirmAction.set(null));
        break;
    }
  }

  readonly trackByIndex = (_i: number) => _i;
}
