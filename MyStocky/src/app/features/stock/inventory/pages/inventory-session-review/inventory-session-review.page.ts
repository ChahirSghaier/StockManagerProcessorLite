import { ChangeDetectionStrategy, Component, inject, signal, computed, DestroyRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';
import { PageHeaderComponent } from '@shared/ui/page-header.component';
import { SkeletonListComponent } from '@shared/ui/skeleton-list.component';
import { ErrorStateComponent } from '@shared/ui/error-state.component';
import { ConfirmModalComponent } from '@shared/ui/confirm-modal.component';
import { ToastService } from '@core/services/toast.service';
import { InventorySessionStore } from '../../stores/inventory-session.store';
import { InventorySessionStatus } from '../../models/inventory-session-status.enum';
import { InventorySummaryComponent } from '../../components/inventory-summary/inventory-summary.component';
import { InventoryLineTableComponent } from '../../components/inventory-line-table/inventory-line-table.component';
import { InventoryDifferenceChipComponent } from '../../components/inventory-difference-chip/inventory-difference-chip.component';
import { SmpButtonComponent } from '@shared/ui/smp-button.component';

type ReviewTab = 'all' | 'positive' | 'negative' | 'zero';

@Component({
  selector: 'app-inventory-session-review',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    CommonModule, FormsModule, RouterLink, TranslatePipe,
    PageHeaderComponent, SkeletonListComponent, ErrorStateComponent,
    ConfirmModalComponent, SmpButtonComponent,
    InventorySummaryComponent, InventoryLineTableComponent, InventoryDifferenceChipComponent],
  template: `
    @if (store.loading()) {
      <app-skeleton-list variant="table-row" [rows]="8" />
    } @else if (error() || store.error()) {
      <app-error-state
        [title]="'inventory.session.error.load_detail' | translate"
        [description]="error() ?? store.error()!"
        [retryLabel]="'inventory.session.retry' | translate"
        (retry)="retry()"
      />
    } @else if (session()) {
      <app-page-header
        [title]="('inventory.session.review.title' | translate: { num: session()!.sessionNumber })"
        [description]="'inventory.session.review.desc' | translate"
      />

      <app-inventory-summary [session]="session()!" />

      <div class="review-tabs">
        @for (tab of tabs; track tab) {
          <button
            type="button"
            class="tab-btn"
            [attr.aria-pressed]="activeTab() === tab"
            [class.active]="activeTab() === tab"
            (click)="activeTab.set(tab)"
          >
            {{ ('inventory.session.review.tab_' + tab) | translate }}
            <span class="tab-count">({{ tabCounts()[tab] }})</span>
          </button>
        }
      </div>

      <app-inventory-line-table
        [lines]="filteredLines()"
        [showCountInput]="false"
      />

      <div class="review-actions">
        <a class="smp-action-secondary" [routerLink]="['/app/stock/inventory', sessionId()]">
          {{ 'common.back' | translate }}
        </a>
        <div class="spacer"></div>
        <button smpButton variant="danger" type="button" [disabled]="store.saving()" (click)="showCancelConfirm.set(true)">
          {{ 'inventory.session.review.cancel_btn' | translate }}
        </button>
        <button smpButton variant="primary" type="button" [disabled]="store.saving()" (click)="showApproveConfirm.set(true)">
          {{ 'inventory.session.review.approve_btn' | translate }}
        </button>
      </div>
    }

    @if (showApproveConfirm()) {
      <app-confirm-modal
        [isOpen]="showApproveConfirm()"
        [title]="'inventory.session.review.approve_confirm_title' | translate"
        [message]="'inventory.session.review.approve_confirm_msg' | translate"
        [confirmLabel]="'inventory.session.review.approve_btn' | translate"
        [processing]="store.saving()"
        (confirm)="onApprove()"
        (cancel)="showApproveConfirm.set(false)"
      />
    }

    @if (showCancelConfirm()) {
      <div class="cancel-modal-overlay" (click)="closeCancelReason()">
        <div class="cancel-modal" (click)="$event.stopPropagation()" role="dialog" aria-modal="true">
          <h3>{{ 'inventory.session.review.cancel_confirm_title' | translate }}</h3>
          <p>{{ 'inventory.session.review.cancel_confirm_msg' | translate }}</p>
          <label class="cancel-reason-field">
            <span>{{ 'inventory.session.action.cancel_reason_optional' | translate }}</span>
            <input
              name="cancelReason"
              [(ngModel)]="cancelReason"
              [placeholder]="'inventory.session.action.cancel_reason_optional' | translate"
              (keydown.enter)="onCancel()"
            />
          </label>
          <div class="cancel-modal-actions">
            <button smpButton variant="secondary" type="button" [disabled]="store.saving()" (click)="closeCancelReason()">{{ 'common.back' | translate }}</button>
            <button smpButton variant="danger" type="button" [loading]="store.saving()" [disabled]="store.saving()" (click)="onCancel()">{{ 'inventory.session.review.cancel_btn' | translate }}</button>
          </div>
        </div>
      </div>
    }
  `,
  styles: [`
    .review-tabs {
      display: flex;
      gap: 0.25rem;
      margin: 1.5rem 0;
      border-bottom: 2px solid #e0e0e0;
    }
    .tab-btn {
      padding: 0.5rem 1rem;
      border: none;
      background: transparent;
      cursor: pointer;
      font-size: 0.9rem;
      border-bottom: 2px solid transparent;
      margin-bottom: -2px;
      transition: all 0.15s;
    }
    .tab-btn:focus-visible { outline: 2px solid var(--smp-primary); outline-offset: 2px; }
    .tab-btn.active {
      border-bottom-color: #1976d2;
      color: #1976d2;
      font-weight: 600;
    }
    .tab-count { color: #888; margin-inline-start: 0.25rem; }
    .review-actions {
      display: flex;
      gap: 0.5rem;
      margin-top: 1.5rem;
    }
    .spacer { flex: 1; }
    .cancel-modal-overlay {
      position: fixed;
      inset: 0;
      z-index: 2000;
      display: grid;
      place-items: center;
      padding: var(--smp-space-5);
      background: rgba(15, 23, 42, 0.55);
      backdrop-filter: blur(4px);
    }
    .cancel-modal {
      width: min(420px, 100%);
      max-height: calc(100dvh - 32px);
      overflow-y: auto;
      border: 1px solid var(--smp-border);
      border-radius: 18px;
      background: var(--smp-surface-raised);
      padding: 18px;
      display: grid;
      gap: 14px;
      box-shadow: 0 20px 40px rgba(0, 0, 0, 0.15);
    }
    .cancel-modal h3 { margin: 0; font-size: var(--smp-text-xl); letter-spacing: -0.04em; color: var(--smp-text); }
    .cancel-modal p { margin: 0; color: var(--smp-muted); line-height: 1.5; font-size: 0.95rem; }
    .cancel-reason-field { display: grid; gap: 6px; color: var(--smp-muted); font-weight: 850; }
    .cancel-reason-field input {
      box-sizing: border-box;
      width: 100%;
      min-height: var(--smp-density-control-height);
      border: 1px solid var(--smp-border);
      border-radius: 10px;
      background: var(--smp-surface);
      color: var(--smp-text);
      padding: 8px 10px;
      font-size: var(--smp-density-text-body);
      outline: 0;
    }
    .cancel-reason-field input:focus { border-color: var(--smp-primary); box-shadow: 0 0 0 3px var(--smp-primary-soft); }
    .cancel-modal-actions { display: flex; gap: var(--smp-space-3); justify-content: flex-end; margin-top: 6px; }
    :host-context(html.rtl) .cancel-modal-actions { flex-direction: row-reverse; }
  `],
})
export class InventorySessionReviewPage {
  protected readonly store = inject(InventorySessionStore);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  protected readonly translate = inject(TranslateService);
  private readonly toast = inject(ToastService);
  private readonly destroyRef = inject(DestroyRef);

  readonly error = signal<string | null>(null);
  readonly activeTab = signal<ReviewTab>('all');
  readonly showApproveConfirm = signal(false);
  readonly showCancelConfirm = signal(false);
  cancelReason = '';

  readonly tabs: ReviewTab[] = ['all', 'positive', 'negative', 'zero'];
  readonly sessionId = signal<string>('');

  readonly session = computed(() => this.store.selectedSession());

  readonly filteredLines = computed(() => {
    const lines = this.session()?.lines ?? [];
    const tab = this.activeTab();
    switch (tab) {
      case 'positive': return lines.filter(l => l.countedQuantity !== null && l.difference! > 0);
      case 'negative': return lines.filter(l => l.countedQuantity !== null && l.difference! < 0);
      case 'zero': return lines.filter(l => l.countedQuantity === null || l.difference === 0);
      default: return lines;
    }
  });

  readonly tabCounts = computed(() => {
    const lines = this.session()?.lines ?? [];
    return {
      all: lines.length,
      positive: lines.filter(l => l.countedQuantity !== null && l.difference! > 0).length,
      negative: lines.filter(l => l.countedQuantity !== null && l.difference! < 0).length,
      zero: lines.filter(l => l.countedQuantity === null || l.difference === 0).length,
    };
  });

  constructor() {
    const id = this.route.snapshot.paramMap.get('id');
    if (id) {
      this.sessionId.set(id);
      this.store.loadById(id);
    } else {
      this.error.set(this.translate.instant('inventory.session.missing_session'));
    }
  }

  retry(): void {
    this.error.set(null);
    this.store.loadById(this.sessionId());
  }

  onApprove(): void {
    if (this.store.saving()) return;
    this.store.approve(this.sessionId()).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => {
        this.showApproveConfirm.set(false);
        this.toast.success(this.translate.instant('inventory.session.toast.approved'));
        this.router.navigate(['/app/stock/inventory', this.sessionId()]);
      },
      error: () => this.toast.error(this.store.actionError() ?? this.translate.instant('inventory.session.toast.approve_error')),
    });
  }

  closeCancelReason(): void {
    this.cancelReason = '';
    this.showCancelConfirm.set(false);
  }

  onCancel(): void {
    if (this.store.saving()) return;
    const reason = this.cancelReason.trim();
    this.closeCancelReason();
    this.store.cancel(this.sessionId(), reason || undefined).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => {
        this.toast.success(this.translate.instant('inventory.session.toast.cancelled'));
        this.router.navigate(['/app/stock/inventory', this.sessionId()]);
      },
      error: () => this.toast.error(this.store.actionError() ?? this.translate.instant('inventory.session.toast.cancel_error')),
    });
  }
}
