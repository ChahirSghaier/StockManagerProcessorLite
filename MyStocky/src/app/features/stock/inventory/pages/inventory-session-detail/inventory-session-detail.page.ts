import { ChangeDetectionStrategy, Component, inject, signal, computed, DestroyRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';
import { AuthSessionService } from '@core/services/auth-session.service';
import { SkeletonListComponent } from '@shared/ui/skeleton-list.component';
import { ErrorStateComponent } from '@shared/ui/error-state.component';
import { KpiCardComponent } from '@shared/ui/kpi-card.component';
import { ConfirmModalComponent } from '@shared/ui/confirm-modal.component';
import { SmpButtonComponent } from '@shared/ui/smp-button.component';
import { ToastService } from '@core/services/toast.service';
import { InventorySessionStore } from '../../stores/inventory-session.store';
import { InventorySessionStatus } from '../../models/inventory-session-status.enum';
import { InventoryStatusBadgeComponent } from '../../components/inventory-status-badge/inventory-status-badge.component';
import { InventorySummaryComponent } from '../../components/inventory-summary/inventory-summary.component';
import { InventoryLineTableComponent } from '../../components/inventory-line-table/inventory-line-table.component';
import { InventoryDifferenceChipComponent } from '../../components/inventory-difference-chip/inventory-difference-chip.component';

interface TimelineStepItem {
  key: string;
  number: number;
  title: string;
  date?: string;
  completed: boolean;
  current: boolean;
}

@Component({
  selector: 'app-inventory-session-detail',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    CommonModule, FormsModule, RouterLink, TranslatePipe,
    SkeletonListComponent, ErrorStateComponent,
    KpiCardComponent, ConfirmModalComponent, SmpButtonComponent,
    InventoryStatusBadgeComponent, InventorySummaryComponent,
    InventoryLineTableComponent, InventoryDifferenceChipComponent,
  ],
  template: `
    @if (store.loading()) {
      <app-skeleton-list variant="table-row" [rows]="6" />
    } @else if (error() || store.error()) {
      <app-error-state
        [title]="'inventory.session.error.load_detail' | translate"
        [description]="error() ?? store.error()!"
        [retryLabel]="'inventory.session.retry' | translate"
        (retry)="retry()"
      />
    } @else if (session()) {
      <div class="detail-header">
        <div class="header-top">
          <a class="back-link" routerLink="/app/stock/inventory">
            <svg width="16" height="16" viewBox="0 0 16 16" fill="none"><path d="M10 3L5 8l5 5" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></svg>
            {{ 'inventory.session.backToList' | translate }}
          </a>
        </div>

        <div class="header-main">
          <div class="header-identity">
            <h1 class="session-title">{{ session()!.sessionNumber }}</h1>
            <app-inventory-status-badge
              [status]="session()!.status"
              [label]="statusLabel()!"
            />
          </div>
          <p class="session-desc">{{ 'inventory.session.detail.desc' | translate }}</p>
        </div>

        <div class="header-actions">
          @if (isAdmin()) {
            @if (session()!.status === InventorySessionStatus.DRAFT) {
              <button smpButton variant="primary" type="button" [loading]="store.saving()" [disabled]="store.saving()" (click)="onOpen()">
                <svg width="16" height="16" viewBox="0 0 16 16" fill="none"><path d="M3 8l3.5 3.5L13 5" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>
                {{ 'inventory.session.action.start_count' | translate }}
              </button>
            }
            @if (session()!.status === InventorySessionStatus.OPEN || session()!.status === InventorySessionStatus.COUNTING) {
              <a class="smp-action-primary smp-action-sm" [routerLink]="['/app/stock/inventory', session()!.id, 'count']">
                <svg width="16" height="16" viewBox="0 0 16 16" fill="none"><rect x="3" y="3" width="10" height="10" rx="2" stroke="currentColor" stroke-width="1.5"/><path d="M6 8h4M8 6v4" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/></svg>
                {{ 'inventory.session.action.count' | translate }}
              </a>
            }
            @if (session()!.status === InventorySessionStatus.COUNTING) {
              @if (allCounted()) {
                <button smpButton variant="primary" type="button" [loading]="store.saving()" [disabled]="store.saving()" (click)="onSubmit()">
                  <svg width="16" height="16" viewBox="0 0 16 16" fill="none"><path d="M3 8l3.5 3.5L13 5" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>
                  {{ 'inventory.session.action.save_count' | translate }}
                </button>
              } @else {
                <span class="action-btn action-disabled-hint" [title]="'inventory.session.detail.counting_incomplete_hint' | translate">
                  ⏳ {{ countedCount() }} / {{ session()!.lines.length }} {{ 'inventory.session.detail.counted_hint' | translate }}
                </span>
              }
            }
            @if (session()!.status === InventorySessionStatus.REVIEW) {
              <a class="smp-action-primary smp-action-sm" [routerLink]="['/app/stock/inventory', session()!.id, 'review']">
                <svg width="16" height="16" viewBox="0 0 16 16" fill="none"><path d="M3 8l3.5 3.5L13 5" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>
                {{ 'inventory.session.action.review' | translate }}
              </a>
            }
            @if (canCancel()) {
              <button smpButton variant="danger" type="button" [loading]="store.saving()" [disabled]="store.saving()" (click)="onCancel()">
                <svg width="16" height="16" viewBox="0 0 16 16" fill="none"><path d="M4 4l8 8M12 4l-8 8" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/></svg>
                {{ 'inventory.session.action.cancel' | translate }}
              </button>
            }
          }
        </div>
      </div>

      <div class="detail-kpis">
        <div class="kpi-card">
          <div class="kpi-icon kpi-primary">
            <svg width="20" height="20" viewBox="0 0 20 20" fill="none"><rect x="3" y="3" width="14" height="14" rx="2" stroke="currentColor" stroke-width="1.5"/><path d="M7 10h6M10 7v6" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/></svg>
          </div>
          <div class="kpi-content">
            <span class="kpi-value">{{ session()!.totalExpected | number }}</span>
            <span class="kpi-label">{{ 'inventory.session.detail.kpi_expected' | translate }}</span>
          </div>
        </div>
        <div class="kpi-card">
          <div class="kpi-icon kpi-counted">
            <svg width="20" height="20" viewBox="0 0 20 20" fill="none"><path d="M4 10l4 4 8-8" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>
          </div>
          <div class="kpi-content">
            <span class="kpi-value">{{ session()!.totalCounted | number }}</span>
            <span class="kpi-label">{{ 'inventory.session.detail.kpi_counted' | translate }}</span>
          </div>
        </div>
        <div class="kpi-card">
          <div class="kpi-icon" [class]="diffIconClass()">
            <svg width="20" height="20" viewBox="0 0 20 20" fill="none"><path d="M10 4v12M4 10h12" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>
          </div>
          <div class="kpi-content">
            <span class="kpi-value">{{ session()!.totalDifference >= 0 ? '+' : '' }}{{ session()!.totalDifference | number }}</span>
            <span class="kpi-label">{{ 'inventory.session.detail.kpi_difference' | translate }}</span>
          </div>
        </div>
        <div class="kpi-card">
          <div class="kpi-icon kpi-lines">
            <svg width="20" height="20" viewBox="0 0 20 20" fill="none"><path d="M3 5h14M3 10h14M3 15h10" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/></svg>
          </div>
          <div class="kpi-content">
            <span class="kpi-value">{{ session()!.lines.length }}</span>
            <span class="kpi-label">{{ 'inventory.session.detail.lines_count' | translate }}</span>
          </div>
        </div>
      </div>

      <div class="detail-layout">
        <div class="detail-main">
          <div class="section-card">
            <div class="section-header">
              <div class="section-header-title">
                <h3>{{ 'inventory.session.detail.lines_title' | translate }}</h3>
                <span class="section-badge">{{ filteredLines().length }} / {{ session()!.lines.length }}</span>
              </div>

              @if (availableLocations().length > 1) {
                <div class="lines-filter-toolbar">
                  <select
                    class="smp-select loc-select"
                    [ngModel]="selectedLocationFilter()"
                    (ngModelChange)="selectedLocationFilter.set($event)"
                  >
                    <option value="ALL">{{ 'inventory.session.detail.filter_all_locations' | translate }} ({{ session()!.lines.length }})</option>
                    @for (loc of availableLocations(); track loc) {
                      <option [value]="loc">📍 {{ loc }} ({{ getLocationLineCount(loc) }})</option>
                    }
                  </select>
                </div>
              }
            </div>

            @if (filteredLines().length === 0) {
              <div class="empty-lines">
                <div class="empty-icon">
                  <svg width="48" height="48" viewBox="0 0 48 48" fill="none">
                    <rect x="8" y="8" width="32" height="32" rx="4" stroke="currentColor" stroke-width="2" fill="none"/>
                    <path d="M16 20h16M16 28h10" stroke="currentColor" stroke-width="2" stroke-linecap="round" opacity="0.3"/>
                  </svg>
                </div>
                <h4>{{ 'inventory.session.detail.empty_lines_title' | translate }}</h4>
                <p>{{ 'inventory.session.detail.empty_lines_desc' | translate }}</p>
              </div>
            } @else {
              <app-inventory-line-table
                [lines]="filteredLines()"
                [showCountInput]="false"
              />
            }
          </div>
        </div>

        <div class="detail-sidebar">
          <!-- Timeline Card -->
          <div class="section-card">
            <div class="section-header">
              <h3>{{ 'inventory.session.detail.timeline_title' | translate }}</h3>
            </div>

            @if (isCancelled()) {
              <div class="cancelled-banner">
                <div class="cancelled-badge">✕ {{ 'inventory.session.status_cancelled' | translate }}</div>
                <div class="cancelled-date" *ngIf="session()!.cancelledAt">
                  {{ session()!.cancelledAt | date:'medium' }}
                </div>
                <div class="cancelled-reason" *ngIf="session()!.cancelReason">
                  <strong>{{ 'inventory.session.review.reason_label' | translate }} :</strong> {{ session()!.cancelReason }}
                </div>
              </div>
            }

            <div class="vertical-timeline">
              @for (step of timelineSteps(); track step.key; let last = $last) {
                <div class="v-step" [class.completed]="step.completed" [class.current]="step.current" [class.disabled]="!step.completed && !step.current">
                  <div class="v-step-marker-col">
                    <span class="v-step-marker">
                      @if (step.completed) {
                        ✓
                      } @else {
                        {{ step.number }}
                      }
                    </span>
                    <span class="v-step-line" *ngIf="!last" [class.active]="step.completed"></span>
                  </div>
                  <div class="v-step-content">
                    <span class="v-step-title">{{ step.title }}</span>
                    <span class="v-step-desc" *ngIf="step.date">{{ step.date | date:'short' }}</span>
                  </div>
                </div>
              }
            </div>
          </div>

          <!-- Session Metadata Card -->
          <div class="section-card session-info">
            <div class="section-header">
              <h3>{{ 'inventory.session.sessionInfo' | translate }}</h3>
            </div>
            <div class="info-grid">
              <div class="info-row">
                <span class="info-label">{{ 'inventory.session.col_scope' | translate }}</span>
                <span class="info-value">
                  @if (session()!.scope === 'LOCATION') {
                    <span class="scope-pill">📍 {{ session()!.scopeLocationCode || ('inventory.session.scope_location' | translate) }}</span>
                  } @else {
                    {{ 'inventory.session.scope_full' | translate }}
                  }
                </span>
              </div>
              <div class="info-row">
                <span class="info-label">{{ 'inventory.session.col_user' | translate }}</span>
                <span class="info-value">{{ session()!.createdByName || session()!.createdBy }}</span>
              </div>
              <div class="info-row">
                <span class="info-label">{{ 'inventory.session.col_date' | translate }}</span>
                <span class="info-value">{{ session()!.createdAt | date:'medium' }}</span>
              </div>
              @if (session()!.approvedAt) {
                <div class="info-row">
                  <span class="info-label">{{ 'inventory.session.detail.timeline_approved' | translate }}</span>
                  <span class="info-value text-success font-semibold">{{ session()!.approvedAt | date:'medium' }}</span>
                </div>
              }
              @if (session()!.cancelledAt) {
                <div class="info-row">
                  <span class="info-label">{{ 'inventory.session.status_cancelled' | translate }}</span>
                  <span class="info-value text-danger font-semibold">{{ session()!.cancelledAt | date:'medium' }}</span>
                </div>
              }
              @if (session()!.cancelReason) {
                <div class="info-row info-row-full">
                  <span class="info-label">{{ 'inventory.session.review.reason_label' | translate }}</span>
                  <span class="info-value text-danger">{{ session()!.cancelReason }}</span>
                </div>
              }
              @if (session()!.notes) {
                <div class="info-row info-row-full">
                  <span class="info-label">{{ 'inventory.session.notes' | translate }}</span>
                  <span class="info-value info-notes">{{ session()!.notes }}</span>
                </div>
              }
            </div>
          </div>
        </div>
      </div>
    }

    <app-confirm-modal
      [isOpen]="showConfirmSubmit()"
      [title]="'inventory.session.count.confirm_title' | translate"
      [message]="'inventory.session.count.confirm_msg' | translate"
      tone="warning"
      [confirmLabel]="'inventory.session.count.submit_btn' | translate"
      [cancelLabel]="'common.cancel' | translate"
      [processing]="store.saving()"
      (confirm)="confirmSubmit()"
      (cancel)="showConfirmSubmit.set(false)"
    />
  `,
  styles: [`
    :host { display: block; }

    .detail-header {
      background: var(--smp-surface, #fff);
      border: 1px solid var(--smp-border, #e8e8e8);
      border-radius: var(--smp-radius, 10px);
      padding: 1.5rem;
      margin-bottom: 1.25rem;
    }
    .header-top { margin-bottom: 1rem; }
    .back-link {
      display: inline-flex;
      align-items: center;
      gap: 4px;
      font-size: 0.8125rem;
      color: var(--smp-text-muted, #888);
      text-decoration: none;
      transition: color 0.15s;
    }
    .back-link:hover { color: var(--smp-primary, #6366f1); }
    .back-link svg { flex-shrink: 0; }

    .header-main { margin-bottom: 1.25rem; }
    .header-identity {
      display: flex;
      align-items: center;
      gap: 0.75rem;
      margin-bottom: 0.25rem;
    }
    .session-title {
      margin: 0;
      font-size: 1.5rem;
      font-weight: 700;
      color: var(--smp-text, #1a1a1a);
    }
    .session-desc {
      margin: 0;
      font-size: 0.875rem;
      color: var(--smp-text-muted, #888);
    }

    .header-actions {
      display: flex;
      gap: 0.5rem;
      flex-wrap: wrap;
      align-items: center;
    }

    .action-btn {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      padding: 8px 16px;
      border-radius: 8px;
      font-size: 0.875rem;
      font-weight: 600;
      border: none;
      cursor: pointer;
      text-decoration: none;
      transition: all 0.15s ease;
      white-space: nowrap;
    }
    .action-btn svg { flex-shrink: 0; }

    .action-primary {
      color: #fff;
      background: var(--smp-primary, #6366f1);
    }
    .action-primary:hover:not(:disabled) { opacity: 0.9; transform: translateY(-1px); }

    .action-warning {
      color: #fff;
      background: var(--smp-warning, #f59e0b);
    }
    .action-warning:hover { opacity: 0.9; transform: translateY(-1px); }

    .action-violet {
      color: #fff;
      background: #8b5cf6;
    }
    .action-violet:hover { opacity: 0.9; transform: translateY(-1px); }

    .action-danger {
      color: var(--smp-danger, #ef4444);
      background: rgba(239,68,68,0.08);
      border: 1px solid rgba(239,68,68,0.2);
    }
    .action-danger:hover:not(:disabled) { background: rgba(239,68,68,0.12); }

    .action-disabled-hint {
      color: var(--smp-muted, #64748b);
      background: var(--smp-bg-subtle, #f1f5f9);
      border: 1px solid var(--smp-border, #e2e8f0);
      cursor: default;
      font-size: 0.8125rem;
    }

    .action-btn:disabled { opacity: 0.5; cursor: not-allowed; transform: none; }

    .detail-kpis {
      display: grid;
      grid-template-columns: repeat(4, 1fr);
      gap: 1rem;
      margin-bottom: 1.25rem;
    }
    .kpi-card {
      display: flex;
      align-items: center;
      gap: 0.75rem;
      padding: 1rem 1.25rem;
      background: var(--smp-surface, #fff);
      border: 1px solid var(--smp-border, #e8e8e8);
      border-radius: var(--smp-radius, 10px);
    }
    .kpi-icon {
      width: 40px;
      height: 40px;
      border-radius: 10px;
      display: flex;
      align-items: center;
      justify-content: center;
      flex-shrink: 0;
    }
    .kpi-primary { background: rgba(99,102,241,0.1); color: var(--smp-primary, #6366f1); }
    .kpi-counted { background: rgba(34,197,94,0.1); color: var(--smp-success, #22c55e); }
    .kpi-danger { background: rgba(239,68,68,0.1); color: var(--smp-danger, #ef4444); }
    .kpi-warning { background: rgba(245,158,11,0.1); color: var(--smp-warning, #f59e0b); }
    .kpi-lines { background: rgba(139,92,246,0.1); color: #8b5cf6; }
    .kpi-content {
      display: flex;
      flex-direction: column;
      gap: 2px;
    }
    .kpi-value {
      font-size: 1.25rem;
      font-weight: 700;
      color: var(--smp-text, #1a1a1a);
      line-height: 1;
    }
    .kpi-label {
      font-size: 0.75rem;
      color: var(--smp-text-muted, #888);
    }

    .detail-layout {
      display: grid;
      grid-template-columns: 1fr 320px;
      gap: 1.25rem;
    }

    .section-card {
      background: var(--smp-surface, #fff);
      border: 1px solid var(--smp-border, #e8e8e8);
      border-radius: var(--smp-radius, 10px);
      padding: 1.25rem;
    }
    .section-header {
      display: flex;
      justify-content: space-between;
      align-items: center;
      margin-bottom: 1rem;
      gap: 0.75rem;
      flex-wrap: wrap;
    }
    .section-header-title {
      display: flex;
      align-items: center;
      gap: 0.5rem;
    }
    .section-header h3 {
      margin: 0;
      font-size: 0.9375rem;
      font-weight: 600;
      color: var(--smp-text, #1a1a1a);
    }
    .section-badge {
      background: var(--smp-surface-soft, #f0f0f0);
      color: var(--smp-text-muted, #666);
      padding: 2px 8px;
      border-radius: 10px;
      font-size: 0.75rem;
      font-weight: 600;
    }
    .lines-filter-toolbar {
      display: flex;
      align-items: center;
      gap: 0.5rem;
    }
    .loc-select {
      padding: 4px 8px;
      font-size: 0.8125rem;
      border-radius: 6px;
      border: 1px solid var(--smp-border, #d1d5db);
      background: var(--smp-surface, #fff);
    }

    .empty-lines {
      display: flex;
      flex-direction: column;
      align-items: center;
      text-align: center;
      padding: 2.5rem 1rem;
    }
    .empty-icon { color: var(--smp-text-muted, #ccc); margin-bottom: 1rem; font-size: 2rem; }
    .empty-lines h4 {
      margin: 0 0 0.25rem;
      font-size: 0.9375rem;
      font-weight: 600;
      color: var(--smp-text, #1a1a1a);
    }
    .empty-lines p {
      margin: 0;
      font-size: 0.8125rem;
      color: var(--smp-text-muted, #888);
    }

    .detail-sidebar {
      display: flex;
      flex-direction: column;
      gap: 1.25rem;
    }

    /* Vertical Timeline Styles */
    .vertical-timeline {
      display: flex;
      flex-direction: column;
      gap: 0;
      padding: 0.5rem 0;
    }
    .v-step {
      display: flex;
      align-items: flex-start;
      gap: 12px;
      min-height: 48px;
    }
    .v-step-marker-col {
      display: flex;
      flex-direction: column;
      align-items: center;
      align-self: stretch;
      width: 28px;
    }
    .v-step-marker {
      width: 28px;
      height: 28px;
      border-radius: 50%;
      background: var(--smp-surface);
      border: 2px solid var(--smp-border, #d1d5db);
      display: flex;
      align-items: center;
      justify-content: center;
      font-size: 0.72rem;
      font-weight: 800;
      color: var(--smp-muted, #64748b);
      flex-shrink: 0;
      transition: all 0.2s ease;
    }
    .v-step.completed .v-step-marker {
      background: var(--smp-success, #22c55e);
      border-color: var(--smp-success, #22c55e);
      color: white;
    }
    .v-step.current .v-step-marker {
      background: var(--smp-primary, #6366f1);
      border-color: var(--smp-primary, #6366f1);
      color: white;
      box-shadow: 0 0 0 3px color-mix(in srgb, var(--smp-primary, #6366f1), transparent 80%);
    }
    .v-step-line {
      width: 2px;
      flex: 1;
      background: var(--smp-border, #e2e8f0);
      margin: 4px 0;
    }
    .v-step-line.active {
      background: var(--smp-success, #22c55e);
    }
    .v-step-content {
      display: flex;
      flex-direction: column;
      gap: 2px;
      padding-bottom: 16px;
    }
    .v-step-title {
      font-size: 0.85rem;
      font-weight: 600;
      color: var(--smp-text, #1e293b);
    }
    .v-step.disabled .v-step-title {
      color: var(--smp-muted, #94a3b8);
      font-weight: 500;
    }
    .v-step-desc {
      font-size: 0.72rem;
      color: var(--smp-muted, #64748b);
    }

    .cancelled-banner {
      background: #fef2f2;
      border: 1px solid #fecaca;
      border-radius: 8px;
      padding: 10px 12px;
      margin-bottom: 1rem;
      display: flex;
      flex-direction: column;
      gap: 4px;
    }
    .cancelled-badge {
      font-size: 0.82rem;
      font-weight: 750;
      color: #b91c1c;
    }
    .cancelled-date {
      font-size: 0.75rem;
      color: #7f1d1d;
    }
    .cancelled-reason {
      font-size: 0.78rem;
      color: #991b1b;
      margin-top: 2px;
    }

    .info-grid {
      display: flex;
      flex-direction: column;
      gap: 0.75rem;
    }
    .info-row {
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      gap: 1rem;
    }
    .info-row-full { flex-direction: column; gap: 4px; }
    .info-label {
      font-size: 0.8125rem;
      color: var(--smp-text-muted, #888);
    }
    .info-value {
      font-size: 0.8125rem;
      font-weight: 500;
      color: var(--smp-text, #1a1a1a);
      text-align: right;
    }
    .scope-pill {
      display: inline-block;
      font-weight: 600;
      color: var(--smp-primary, #6366f1);
    }
    .info-notes {
      font-weight: 400;
      color: var(--smp-text-muted, #666);
      line-height: 1.5;
    }
    .text-success { color: #15803d !important; }
    .text-danger { color: #b91c1c !important; }
    .font-semibold { font-weight: 600; }

    @media (max-width: 900px) {
      .detail-layout { grid-template-columns: 1fr; }
      .detail-kpis { grid-template-columns: repeat(2, 1fr); }
    }
    @media (max-width: 540px) {
      .detail-kpis { grid-template-columns: 1fr; }
      .header-actions { flex-direction: column; }
      .action-btn { width: 100%; justify-content: center; }
    }
  `],
})
export class InventorySessionDetailPage {
  protected readonly store = inject(InventorySessionStore);
  private readonly route = inject(ActivatedRoute);
  protected readonly translate = inject(TranslateService);
  private readonly toast = inject(ToastService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly authSession = inject(AuthSessionService);
  readonly isAdmin = computed(() => this.authSession.role() === 'ADMIN');

  readonly error = signal<string | null>(null);
  readonly sessionId = signal<string>('');
  readonly session = computed(() => this.store.selectedSession());
  readonly InventorySessionStatus = InventorySessionStatus;
  readonly showConfirmSubmit = signal<boolean>(false);
  readonly selectedLocationFilter = signal<string>('ALL');

  readonly statusLabel = computed(() => {
    const s = this.session()?.status;
    if (!s) return '';
    return this.translate.instant(`inventory.session.status_${s.toLowerCase()}`);
  });

  readonly scopeLabel = computed(() => {
    const s = this.session();
    if (!s) return '';
    if (s.scope === 'LOCATION') {
      return s.scopeLocationCode ? `📍 ${s.scopeLocationCode}` : this.translate.instant('inventory.session.scope_location');
    }
    return this.translate.instant('inventory.session.scope_full');
  });

  /** Complétude du comptage : toutes les lignes doivent avoir countedQuantity !== null */
  readonly allCounted = computed(() => {
    const lines = this.session()?.lines ?? [];
    return lines.length > 0 && lines.every(l => l.countedQuantity !== null);
  });

  readonly countedCount = computed(() => {
    return (this.session()?.lines ?? []).filter(l => l.countedQuantity !== null).length;
  });

  readonly isCancelled = computed(() => this.session()?.status === InventorySessionStatus.CANCELLED);

  /** Emplacements distincts présents dans les lignes de la session */
  readonly availableLocations = computed(() => {
    const lines = this.session()?.lines ?? [];
    const set = new Set<string>();
    lines.forEach(l => {
      if (l.locationCode) set.add(l.locationCode);
    });
    return Array.from(set).sort();
  });

  readonly filteredLines = computed(() => {
    const lines = this.session()?.lines ?? [];
    const filter = this.selectedLocationFilter();
    if (filter === 'ALL') return lines;
    return lines.filter(l => l.locationCode === filter);
  });

  readonly timelineSteps = computed<TimelineStepItem[]>(() => {
    const s = this.session();
    if (!s) return [];

    const statusLevels: Record<string, number> = {
      [InventorySessionStatus.DRAFT]: 1,
      [InventorySessionStatus.OPEN]: 2,
      [InventorySessionStatus.COUNTING]: 3,
      [InventorySessionStatus.REVIEW]: 4,
      [InventorySessionStatus.APPROVED]: 5,
    };

    const currentLevel = statusLevels[s.status] ?? 0;

    return [
      {
        key: 'created',
        number: 1,
        title: this.translate.instant('inventory.session.detail.timeline_created'),
        date: s.createdAt,
        completed: s.status !== InventorySessionStatus.DRAFT || !!s.createdAt,
        current: s.status === InventorySessionStatus.DRAFT,
      },
      {
        key: 'opened',
        number: 2,
        title: this.translate.instant('inventory.session.detail.timeline_opened'),
        date: s.startedAt,
        completed: currentLevel > 2,
        current: s.status === InventorySessionStatus.OPEN,
      },
      {
        key: 'counted',
        number: 3,
        title: this.translate.instant('inventory.session.detail.timeline_counted'),
        date: s.completedAt,
        completed: currentLevel > 3,
        current: s.status === InventorySessionStatus.COUNTING,
      },
      {
        key: 'submitted',
        number: 4,
        title: this.translate.instant('inventory.session.detail.timeline_submitted'),
        date: s.completedAt,
        completed: currentLevel >= 5,
        current: s.status === InventorySessionStatus.REVIEW,
      },
      {
        key: 'approved',
        number: 5,
        title: this.translate.instant('inventory.session.detail.timeline_approved'),
        date: s.approvedAt,
        completed: s.status === InventorySessionStatus.APPROVED,
        current: s.status === InventorySessionStatus.APPROVED,
      },
    ];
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

  getLocationLineCount(locationCode: string): number {
    return (this.session()?.lines ?? []).filter(l => l.locationCode === locationCode).length;
  }

  canCancel(): boolean {
    const s = this.session();
    if (!s) return false;
    return s.status === InventorySessionStatus.DRAFT
      || s.status === InventorySessionStatus.OPEN
      || s.status === InventorySessionStatus.COUNTING
      || s.status === InventorySessionStatus.REVIEW;
  }

  diffIconClass(): string {
    const d = this.session()?.totalDifference ?? 0;
    if (d === 0) return 'kpi-counted';
    if (Math.abs(d) < 10) return 'kpi-warning';
    return 'kpi-danger';
  }

  onOpen(): void {
    if (this.store.saving()) return;
    this.store.open(this.sessionId()).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => this.toast.success(this.translate.instant('inventory.session.toast.opened')),
      error: () => this.toast.error(this.store.actionError() ?? this.translate.instant('inventory.session.toast.open_error')),
    });
  }

  onSubmit(): void {
    if (!this.allCounted() || this.store.saving()) return;
    this.showConfirmSubmit.set(true);
  }

  confirmSubmit(): void {
    if (this.store.saving() || !this.allCounted()) return;
    this.showConfirmSubmit.set(false);
    this.store.submit(this.sessionId()).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => this.toast.success(this.translate.instant('inventory.session.toast.submitted')),
      error: () => this.toast.error(this.store.actionError() ?? this.translate.instant('inventory.session.toast.submit_error')),
    });
  }

  onCancel(): void {
    if (this.store.saving()) return;
    const reason = prompt(this.translate.instant('inventory.session.action.cancel_reason_optional'));
    if (reason !== null) {
      this.store.cancel(this.sessionId(), reason || undefined).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
        next: () => this.toast.success(this.translate.instant('inventory.session.toast.cancelled')),
        error: () => this.toast.error(this.store.actionError() ?? this.translate.instant('inventory.session.toast.cancel_error')),
      });
    }
  }
}
