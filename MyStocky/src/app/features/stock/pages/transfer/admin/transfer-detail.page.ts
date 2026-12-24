import { CommonModule } from '@angular/common';
import { ChangeDetectionStrategy, Component, OnInit, computed, inject, signal } from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';
import { catchError, of } from 'rxjs';
import { ToastService } from '../../../../../core/services/toast.service';
import { ConfirmModalComponent } from '../../../../../shared/ui/confirm-modal.component';
import { ErrorStateComponent } from '../../../../../shared/ui/error-state.component';
import { PageHeaderComponent } from '../../../../../shared/ui/page-header.component';
import { SkeletonListComponent } from '../../../../../shared/ui/skeleton-list.component';
import { TransferStore } from '../../../stores/transfer.store';
import { TransferOrderStatus } from '../../../models/transfer.model';
import { LocationStore } from '../../../stores/location.store';
import { locationLabel } from '../../../utils/location-path';
import { EmptyStateComponent } from '../../../../../shared/ui/empty-state.component';

@Component({
  selector: 'app-transfer-detail-page',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    CommonModule, FormsModule, RouterLink, TranslatePipe,
    PageHeaderComponent, ErrorStateComponent, SkeletonListComponent, ConfirmModalComponent,
    EmptyStateComponent,
  ],
  template: `
    <app-page-header
      [eyebrow]="'stock.transfers.detail.eyebrow' | translate"
      [title]="titleLabel()"
      [description]="'stock.transfers.detail.desc' | translate"
    >
      <a class="smp-action-secondary" routerLink="/app/stock/transfers/list">
        {{ 'stock.transfers.detail.back_list' | translate }}
      </a>
    </app-page-header>

    <app-skeleton-list *ngIf="store.detailLoading()" [rows]="5" />

    <app-error-state *ngIf="store.detailError() as msg" [title]="'common.error' | translate" [description]="msg" [retryLabel]="'common.retry' | translate" (retry)="retry()" />

    <ng-container *ngIf="!store.detailLoading() && !store.detailError() && transfer() as t">
      <section class="detail-grid smp-card">
        <div class="info-grid">
          <div class="info-item">
            <span>{{ 'stock.transfers.detail.id' | translate }}</span>
            <strong>{{ t.transferId }}</strong>
          </div>
          <div class="info-item">
            <span>{{ 'stock.transfers.detail.status' | translate }}</span>
            <strong [class]="'status-badge ' + statusClass(t.status)">{{ statusLabel(t.status) }}</strong>
          </div>
          <div class="info-item">
            <span>{{ 'stock.transfers.detail.source' | translate }}</span>
            <strong>{{ locationLabelOf(t.sourceLocation) }}</strong>
          </div>
          <div class="info-item">
            <span>{{ 'stock.transfers.detail.dest' | translate }}</span>
            <strong>{{ locationLabelOf(t.destinationLocation) }}</strong>
          </div>
          <div class="info-item">
            <span>{{ 'stock.transfers.detail.created_by' | translate }}</span>
            <strong>{{ t.createdBy }}</strong>
          </div>
          <div class="info-item">
            <span>{{ 'stock.transfers.detail.created_at' | translate }}</span>
            <strong>{{ t.createdAt | date:'medium' }}</strong>
          </div>
          <div class="info-item" *ngIf="t.executedAt">
            <span>{{ 'stock.transfers.detail.executed_at' | translate }}</span>
            <strong>{{ t.executedAt | date:'medium' }}</strong>
          </div>
        </div>
      </section>

      <section class="actions-strip" *ngIf="canExecute() || canCancel()">
        <button class="smp-action-primary" *ngIf="canExecute()" (click)="confirmAction.set('execute')" [disabled]="store.actionLoading()">
          {{ 'stock.transfers.detail.execute_btn' | translate }}
        </button>
        <button class="smp-action-secondary" *ngIf="canCancel()" (click)="confirmAction.set('cancel')" [disabled]="store.actionLoading()">
          {{ 'stock.transfers.detail.cancel_btn' | translate }}
        </button>
      </section>

      <section class="lines-section smp-card">
        <h4>{{ 'stock.transfers.detail.lines_title' | translate }}</h4>
        <div class="lines-grid" *ngIf="t.lines.length; else noLines">
          <div class="line-row head">
            <span>{{ 'stock.transfers.detail.col_product' | translate }}</span>
            <span>{{ 'stock.transfers.detail.col_unit' | translate }}</span>
            <span>{{ 'stock.transfers.detail.col_qty' | translate }}</span>
          </div>
          <div class="line-row" *ngFor="let line of t.lines; let i = index; trackBy: trackByIndex">
            <span>{{ line.productId.slice(0, 12) }}...</span>
            <span>{{ line.unit }}</span>
            <b>{{ line.quantity }}</b>
          </div>
        </div>
        <ng-template #noLines>
          <app-empty-state icon="TRF" [title]="'stock.transfers.detail.lines_empty_title' | translate" [description]="'stock.transfers.detail.lines_empty_desc' | translate" />
        </ng-template>
      </section>
    </ng-container>

    <app-error-state *ngIf="store.actionError() as msg" [title]="'common.error' | translate" [description]="msg" />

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
    .info-grid { display:grid; grid-template-columns:repeat(3,1fr); gap:var(--smp-space-3); }
    .info-item { display:flex; flex-direction:column; gap:4px; border:1px solid var(--smp-border); background:var(--smp-surface-soft); border-radius:14px; padding:var(--smp-space-3); }
    .info-item span { font-size:.78rem; color:var(--smp-muted); font-weight:800; text-transform:uppercase; }
    .info-item strong { font-size:.95rem; }
    .status-badge { padding:4px 12px; border-radius:999px; font-size:.8rem; font-weight:800; display:inline-block; text-align:center; width:fit-content; }
    .status-badge.draft { background:#F3E5F5; color:#7B1FA2; }
    .status-badge.completed { background:#E8F5E9; color:#2E7D32; }
    .status-badge.cancelled { background:#FFEBEE; color:#C62828; }
    .actions-strip { display:flex; gap:10px; margin-bottom:16px; flex-wrap:wrap; }
    .lines-section { padding:var(--smp-space-5); margin-bottom:16px; }
    .lines-section h4 { margin:0 0 12px; font-size:.9rem; font-weight:800; }
    .lines-grid { display:grid; gap:6px; }
    .line-row { display:grid; grid-template-columns:minmax(100px,1fr) 90px 100px; gap:8px; align-items:center; padding:8px 0; font-size:.85rem; }
    .line-row.head { font-size:.75rem; color:var(--smp-muted); font-weight:800; padding:4px 0; }
    @media(max-width:900px) { .info-grid { grid-template-columns:1fr; } .line-row { grid-template-columns:1fr 1fr; } .line-row.head { display:none; } }
  `],
})
export class TransferDetailPage implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  protected readonly translate = inject(TranslateService);
  private readonly toast = inject(ToastService);
  readonly store = inject(TransferStore);
  private readonly locationStore = inject(LocationStore);

  readonly confirmAction = signal<'execute' | 'cancel' | null>(null);

  locationLabelOf(code: string): string {
    return locationLabel(code, this.locationStore.activeLocations());
  }

  ngOnInit(): void {
    const id = this.route.snapshot.paramMap.get('id') || '';
    if (id) {
      this.store.loadTransfer(id);
    }
    this.locationStore.loadActive();
  }

  retry(): void {
    const id = this.route.snapshot.paramMap.get('id') || '';
    if (id) {
      this.store.loadTransfer(id);
    }
  }

  readonly transfer = computed(() => this.store.selectedTransfer());

  readonly titleLabel = computed(() => {
    const t = this.transfer();
    if (!t) return this.translate.instant('stock.transfers.detail.title_fallback');
    return `${this.translate.instant('stock.transfers.detail.title')} ${t.transferId.slice(0, 8)}...`;
  });

  readonly confirmTitle = computed(() => this.translate.instant(`stock.transfers.detail.confirm_${this.confirmAction()}_title`));
  readonly confirmMessage = computed(() => this.translate.instant(`stock.transfers.detail.confirm_${this.confirmAction()}_msg`));
  readonly confirmTone = computed(() => this.confirmAction() === 'cancel' ? 'warning' : 'primary');

  statusClass(s: TransferOrderStatus): string { return s.toLowerCase(); }
  statusLabel(s: TransferOrderStatus): string {
    return this.translate.instant(`stock.transfers.status_${s.toLowerCase()}`);
  }

  canExecute(): boolean { return this.transfer()?.status === 'DRAFT'; }
  canCancel(): boolean { const s = this.transfer()?.status; return s === 'DRAFT'; }

  executeAction(): void {
    const action = this.confirmAction();
    const id = this.transfer()?.transferId;
    if (!action || !id) return;

    let obs$;
    switch (action) {
      case 'execute': obs$ = this.store.executeTransfer(id); break;
      case 'cancel': obs$ = this.store.cancelTransfer(id); break;
      default: return;
    }
    obs$.pipe(catchError(() => of(false))).subscribe({
      next: (result) => {
        this.confirmAction.set(null);
        if (result !== false) {
          this.toast.success(this.translate.instant(`stock.transfers.detail.${action}_success`));
        }
      },
    });
  }

  readonly trackByIndex = (_i: number) => _i;
}
