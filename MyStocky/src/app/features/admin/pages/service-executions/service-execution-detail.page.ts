import { CommonModule } from '@angular/common';
import { ChangeDetectionStrategy, Component, OnInit, computed, inject, signal } from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';
import { catchError, of } from 'rxjs';
import { ConfirmModalComponent } from '../../../../shared/ui/confirm-modal.component';
import { ErrorStateComponent } from '../../../../shared/ui/error-state.component';
import { PageHeaderComponent } from '../../../../shared/ui/page-header.component';
import { SkeletonListComponent } from '../../../../shared/ui/skeleton-list.component';
import { ServiceExecutionStore } from '../../stores/service-execution.store';
import { ServiceExecutionStatus } from '../../models/service-execution.model';

@Component({
  selector: 'app-service-execution-detail-page',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    CommonModule, FormsModule, RouterLink, TranslatePipe,
    PageHeaderComponent, ErrorStateComponent, SkeletonListComponent, ConfirmModalComponent],
  template: `
    <app-page-header
      [eyebrow]="'admin.service_executions.detail.eyebrow' | translate"
      [title]="titleLabel()"
      [description]="'admin.service_executions.detail.desc' | translate"
    >
      <a class="smp-action-secondary" routerLink="/app/admin/service-executions">
        {{ 'admin.service_executions.detail.back_list' | translate }}
      </a>
    </app-page-header>

    <app-skeleton-list *ngIf="store.detailLoading()" [rows]="5" />

    <app-error-state *ngIf="store.detailError() as msg" [title]="'common.error' | translate" [description]="msg" />

    <ng-container *ngIf="!store.detailLoading() && execution() as e">
      <section class="detail-grid smp-card">
        <div class="info-grid">
          <div class="info-item">
            <span>{{ 'admin.service_executions.detail.id' | translate }}</span>
            <strong>{{ e.id }}</strong>
          </div>
          <div class="info-item">
            <span>{{ 'admin.service_executions.detail.status' | translate }}</span>
            <strong [class]="'status-badge ' + statusClass(e.status)">{{ statusLabel(e.status) }}</strong>
          </div>
          <div class="info-item">
            <span>{{ 'admin.service_executions.detail.service_code' | translate }}</span>
            <strong>{{ e.serviceCode }}</strong>
          </div>
          <div class="info-item">
            <span>{{ 'admin.service_executions.detail.service_label' | translate }}</span>
            <strong>{{ e.serviceLabel }}</strong>
          </div>
          <div class="info-item">
            <span>{{ 'admin.service_executions.detail.invoice' | translate }}</span>
            <strong>{{ e.invoiceId || '-' }}</strong>
          </div>
          <div class="info-item" *ngIf="e.startDate">
            <span>{{ 'admin.service_executions.detail.start_date' | translate }}</span>
            <strong>{{ e.startDate | date:'medium' }}</strong>
          </div>
          <div class="info-item" *ngIf="e.completedDate">
            <span>{{ 'admin.service_executions.detail.completed_date' | translate }}</span>
            <strong>{{ e.completedDate | date:'medium' }}</strong>
          </div>
          <div class="info-item" *ngIf="e.cancelledDate">
            <span>{{ 'admin.service_executions.detail.cancelled_date' | translate }}</span>
            <strong>{{ e.cancelledDate | date:'medium' }}</strong>
          </div>
          <div class="info-item" *ngIf="e.cancellationReason">
            <span>{{ 'admin.service_executions.detail.cancel_reason' | translate }}</span>
            <strong>{{ e.cancellationReason }}</strong>
          </div>
        </div>
      </section>

      <section class="actions-strip" *ngIf="canStart() || canComplete() || canCancel() || canDelete()">
        <button class="smp-action-primary" *ngIf="canStart()" (click)="confirmAction.set('start')" [disabled]="store.actionLoading()">
          {{ 'admin.service_executions.detail.start_btn' | translate }}
        </button>
        <button class="smp-action-primary" *ngIf="canComplete()" (click)="confirmAction.set('complete')" [disabled]="store.actionLoading()">
          {{ 'admin.service_executions.detail.complete_btn' | translate }}
        </button>
        <button class="smp-action-secondary" *ngIf="canCancel()" (click)="confirmAction.set('cancel')" [disabled]="store.actionLoading()">
          {{ 'admin.service_executions.detail.cancel_btn' | translate }}
        </button>
        <button class="smp-action-secondary smp-action-danger" *ngIf="canDelete()" (click)="confirmAction.set('delete')" [disabled]="store.actionLoading()">
          {{ 'admin.service_executions.detail.delete_btn' | translate }}
        </button>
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
    .info-grid { display:grid; grid-template-columns:repeat(3,1fr); gap:var(--smp-space-3); }
    .info-item { display:flex; flex-direction:column; gap:4px; border:1px solid var(--smp-border); background:var(--smp-surface-soft); border-radius:14px; padding:var(--smp-space-3); }
    .info-item span { font-size:.78rem; color:var(--smp-muted); font-weight:800; text-transform:uppercase; }
    .info-item strong { font-size:.95rem; }
    .status-badge { padding:4px 12px; border-radius:999px; font-size:.8rem; font-weight:800; display:inline-block; text-align:center; width:fit-content; }
    .status-badge.planned { background:#F3E5F5; color:#7B1FA2; }
    .status-badge.in_progress { background:#FFF8E1; color:#F57F17; }
    .status-badge.done { background:#E8F5E9; color:#2E7D32; }
    .status-badge.cancelled { background:#FFEBEE; color:#C62828; }
    .actions-strip { display:flex; gap:10px; margin-bottom:16px; flex-wrap:wrap; }
    .smp-action-danger { background:var(--smp-danger); color:white; border:1px solid var(--smp-danger); }
    @media(max-width:900px) { .info-grid { grid-template-columns:1fr; } }
  `],
})
export class ServiceExecutionDetailPage implements OnInit {
  private readonly route = inject(ActivatedRoute);
  protected readonly translate = inject(TranslateService);
  readonly store = inject(ServiceExecutionStore);

  readonly confirmAction = signal<'start' | 'complete' | 'cancel' | 'delete' | null>(null);

  ngOnInit(): void {
    const id = this.route.snapshot.paramMap.get('id') || '';
    if (id) {
      this.store.loadExecution(id);
    }
  }

  readonly execution = computed(() => this.store.selectedExecution());

  readonly titleLabel = computed(() => {
    const e = this.execution();
    if (!e) return this.translate.instant('admin.service_executions.detail.title_fallback');
    return `${this.translate.instant('admin.service_executions.detail.title')} ${e.serviceLabel || e.id.slice(0, 8)}`;
  });

  readonly confirmTitle = computed(() => this.translate.instant(`admin.service_executions.detail.confirm_${this.confirmAction()}_title`));
  readonly confirmMessage = computed(() => this.translate.instant(`admin.service_executions.detail.confirm_${this.confirmAction()}_msg`));
  readonly confirmTone = computed(() => this.confirmAction() === 'cancel' || this.confirmAction() === 'delete' ? 'warning' : 'primary');

  statusClass(s: ServiceExecutionStatus): string {
    return s === 'IN_PROGRESS' ? 'in_progress' : s.toLowerCase();
  }
  statusLabel(s: ServiceExecutionStatus): string {
    return this.translate.instant(`admin.service_executions.status_${s === 'IN_PROGRESS' ? 'in_progress' : s.toLowerCase()}`);
  }

  canStart(): boolean { return this.execution()?.status === 'PLANNED'; }
  canComplete(): boolean { return this.execution()?.status === 'IN_PROGRESS'; }
  canCancel(): boolean { const s = this.execution()?.status; return s !== 'DONE' && s !== 'CANCELLED' && !!s; }
  canDelete(): boolean { const s = this.execution()?.status; return s === 'CANCELLED' || s === 'DONE' || s === 'PLANNED'; }

  executeAction(): void {
    const action = this.confirmAction();
    const id = this.execution()?.id;
    if (!action || !id) return;

    switch (action) {
      case 'start':
        this.store.startExecution(id).pipe(catchError(() => of(false))).subscribe(() => this.confirmAction.set(null));
        break;
      case 'complete':
        this.store.completeExecution(id).pipe(catchError(() => of(false))).subscribe(() => this.confirmAction.set(null));
        break;
      case 'cancel':
        this.store.cancelExecution(id).pipe(catchError(() => of(false))).subscribe(() => this.confirmAction.set(null));
        break;
      case 'delete':
        this.store.deleteExecution(id).pipe(catchError(() => of(false))).subscribe(() => { this.confirmAction.set(null); this.store.loadExecution(id); });
        break;
    }
  }
}
