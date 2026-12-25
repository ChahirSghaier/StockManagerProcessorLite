import { ChangeDetectionStrategy, Component, inject, signal, computed, DestroyRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Router, RouterLink } from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';
import { PageHeaderComponent } from '@shared/ui/page-header.component';
import { SkeletonListComponent } from '@shared/ui/skeleton-list.component';
import { ErrorStateComponent } from '@shared/ui/error-state.component';
import { ToastService } from '@core/services/toast.service';
import { AuthSessionService } from '@core/services/auth-session.service';
import { InventorySessionStore } from '../../stores/inventory-session.store';
import { InventorySessionResponse } from '../../models/inventory-session.model';
import { InventorySessionStatus } from '../../models/inventory-session-status.enum';
import { InventoryScope } from '../../models/inventory-scope.enum';
import { InventoryStatusBadgeComponent } from '../../components/inventory-status-badge/inventory-status-badge.component';
import { InventoryDifferenceChipComponent } from '../../components/inventory-difference-chip/inventory-difference-chip.component';
import { SmpButtonComponent } from '@shared/ui/smp-button.component';

@Component({
  selector: 'app-inventory-session-list',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    CommonModule, RouterLink, TranslatePipe,
    PageHeaderComponent, SkeletonListComponent, ErrorStateComponent,
    InventoryStatusBadgeComponent, InventoryDifferenceChipComponent, SmpButtonComponent,
  ],
  template: `
    <app-page-header
      [title]="'inventory.session.title' | translate"
      [subtitle]="'inventory.session.subtitle' | translate"
      [description]="(isAdmin() ? 'inventory.session.desc' : 'inventory.session.desc_agent') | translate"
    />

    <div class="top-bar">
      <div class="top-bar-left">
        @if (isAdmin()) {
          <button smpButton variant="primary" type="button" data-stock-action="create-inventory-session" (click)="onCreate()">
            <svg width="16" height="16" viewBox="0 0 16 16" fill="none"><path d="M8 3v10M3 8h10" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>
            {{ 'inventory.session.create_btn' | translate }}
          </button>
        }
        <button smpButton variant="secondary" type="button" [loading]="store.loading()" [disabled]="store.loading()" (click)="store.load()">
          <svg width="16" height="16" viewBox="0 0 16 16" fill="none"><path d="M13.5 8a5.5 5.5 0 11-2.1-4.3M13.5 2v2.7h-2.7" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></svg>
          {{ 'inventory.session.refresh' | translate }}
        </button>
      </div>
      <div class="top-bar-right">
        <div class="search-box" role="search" [attr.aria-label]="'inventory.session.search_label' | translate">
          <svg class="search-icon" width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true"><circle cx="7" cy="7" r="5" stroke="currentColor" stroke-width="1.5"/><path d="M11 11l3.5 3.5" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/></svg>
          <input
            type="text"
            class="search-input"
            [placeholder]="'common.search' | translate"
            [attr.aria-label]="'inventory.session.search_label' | translate"
            [value]="store.search()"
            (input)="store.setSearch($any($event.target).value)"
          />
          @if (store.search()) {
            <button type="button" class="search-clear" [attr.aria-label]="'common.reset' | translate" (click)="store.setSearch('')">
              <svg width="14" height="14" viewBox="0 0 14 14" fill="none" aria-hidden="true"><path d="M3 3l8 8M11 3l-8 8" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/></svg>
            </button>
          }
        </div>
      </div>
    </div>

    <div class="filter-pills">
      <div class="filter-group" role="group" [attr.aria-label]="'inventory.session.filter_status' | translate">
        @for (status of statusFilters; track status.value) {
          <button
            class="pill"
            type="button"
            [attr.aria-pressed]="activeStatusFilter() === status.value"
            [class.active]="activeStatusFilter() === status.value"
            (click)="setStatusFilter(status.value)"
          >
            <span class="pill-dot" [style.background]="status.color" aria-hidden="true"></span>
            {{ status.labelKey | translate }}
            <span class="pill-count" [attr.aria-label]="'inventory.session.status_count' | translate:{ count: getStatusCount(status.value) }">{{ getStatusCount(status.value) }}</span>
          </button>
        }
      </div>
      <div class="filter-group" role="group" [attr.aria-label]="'inventory.session.filter_scope' | translate">
        <button class="pill" type="button" [attr.aria-pressed]="!activeScopeFilter()" [class.active]="!activeScopeFilter()" (click)="setScopeFilter('')">{{ 'common.all' | translate }}</button>
        <button class="pill" type="button" [attr.aria-pressed]="activeScopeFilter() === InventoryScope.FULL" [class.active]="activeScopeFilter() === InventoryScope.FULL" (click)="setScopeFilter(InventoryScope.FULL)">{{ 'inventory.session.scope_full' | translate }}</button>
        <button class="pill" type="button" [attr.aria-pressed]="activeScopeFilter() === InventoryScope.LOCATION" [class.active]="activeScopeFilter() === InventoryScope.LOCATION" (click)="setScopeFilter(InventoryScope.LOCATION)">{{ 'inventory.session.scope_location' | translate }}</button>
      </div>
      @if (activeStatusFilter() || activeScopeFilter() || store.search()) {
        <button type="button" class="pill pill-reset" (click)="clearFilters()">
          <svg width="12" height="12" viewBox="0 0 12 12" fill="none" aria-hidden="true"><path d="M3 3l6 6M9 3l-6 6" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/></svg>
          {{ 'common.reset' | translate }}
        </button>
      }
    </div>
    <p class="filter-hint">{{ 'inventory.session.filter_page_hint' | translate }}</p>

    @if (store.loading() && store.sessions().length === 0) {
      <app-skeleton-list variant="table-row" [rows]="6" />
    } @else if (error()) {
      <app-error-state
        [title]="'inventory.session.list_error_title' | translate"
        [description]="error()!"
        [retryLabel]="'inventory.session.retry' | translate"
        (retry)="retry()"
      />
    } @else if (store.filteredSessions().length === 0) {
      @if (store.sessions().length > 0) {
        <div class="empty-container empty-results">
          <h3 class="empty-title">{{ 'inventory.session.list_no_matches_title' | translate }}</h3>
          <p class="empty-desc">{{ 'inventory.session.list_no_matches_desc' | translate }}</p>
          <button smpButton variant="secondary" type="button" (click)="clearFilters()">{{ 'common.reset' | translate }}</button>
        </div>
      } @else {
      <div class="empty-container">
        <div class="empty-illustration">
          <svg width="80" height="80" viewBox="0 0 80 80" fill="none">
            <rect x="10" y="16" width="60" height="48" rx="4" stroke="currentColor" stroke-width="2" fill="none"/>
            <path d="M10 28h60" stroke="currentColor" stroke-width="2"/>
            <rect x="18" y="34" width="16" height="4" rx="1" fill="currentColor" opacity="0.2"/>
            <rect x="18" y="42" width="12" height="4" rx="1" fill="currentColor" opacity="0.15"/>
            <rect x="18" y="50" width="20" height="4" rx="1" fill="currentColor" opacity="0.1"/>
            <circle cx="60" cy="50" r="12" stroke="currentColor" stroke-width="2" fill="none"/>
            <path d="M57 50h6M60 47v6" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>
          </svg>
        </div>
        <h3 class="empty-title">{{ 'inventory.session.list_empty_title' | translate }}</h3>
        <p class="empty-desc">{{ (isAdmin() ? 'inventory.session.list_empty_desc' : 'inventory.session.list_empty_desc_agent') | translate }}</p>
        @if (isAdmin()) {
          <button smpButton variant="primary" type="button" data-stock-action="create-inventory-session-empty" (click)="onCreate()">
            <svg width="16" height="16" viewBox="0 0 16 16" fill="none"><path d="M8 3v10M3 8h10" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>
            {{ 'inventory.session.create_btn' | translate }}
          </button>
        }
      </div>
      }
    } @else {
      <div class="session-cards">
        @for (session of store.filteredSessions(); track session.id) {
          <article
            class="session-card"
            [class]="'status-' + session.status.toLowerCase()"
          >
            <div class="card-status-bar"></div>
            <div class="card-body">
              <div class="card-top">
                <div class="card-identity">
                  <span class="session-number">{{ session.sessionNumber }}</span>
                  <app-inventory-status-badge
                    [status]="session.status"
                    [label]="statusLabel(session.status)"
                  />
                </div>
                <div class="card-meta">
                  <span class="meta-item">
                    <svg width="14" height="14" viewBox="0 0 14 14" fill="none"><circle cx="7" cy="7" r="5.5" stroke="currentColor" stroke-width="1.2"/><path d="M7 4.5V7l2 1.5" stroke="currentColor" stroke-width="1.2" stroke-linecap="round"/></svg>
                    {{ session.createdAt | date:'short' }}
                  </span>
                  <span class="meta-item">
                    <svg width="14" height="14" viewBox="0 0 14 14" fill="none"><circle cx="7" cy="5" r="2.5" stroke="currentColor" stroke-width="1.2"/><path d="M2.5 12.5c0-2.5 2-4.5 4.5-4.5s4.5 2 4.5 4.5" stroke="currentColor" stroke-width="1.2" stroke-linecap="round"/></svg>
                    {{ session.createdBy }}
                  </span>
                </div>
              </div>

              <div class="card-progress">
                <div class="progress-info">
                  <span class="progress-label">{{ scopeLabel(session) }}</span>
                  <span class="progress-stats">
                    {{ session.lines.length }} {{ 'inventory.session.col_lines' | translate }}
                    <span class="progress-separator">|</span>
                    {{ 'inventory.session.detail.kpi_expected' | translate }}: {{ session.totalExpected | number }}
                  </span>
                </div>
                @if (session.totalExpected > 0) {
                  <div class="progress-bar-track">
                    <div
                      class="progress-bar-fill"
                      [style.width.%]="getProgressPercent(session)"
                      [class]="'progress-' + getProgressTone(session)"
                    ></div>
                  </div>
                  <div class="progress-footer">
                    <span>{{ getProgressPercent(session) | number:'1.0-0' }}% {{ 'inventory.session.counted' | translate }}</span>
                    <app-inventory-difference-chip [difference]="session.totalDifference" />
                  </div>
                }
              </div>

              <div class="card-actions">
                <a class="smp-action-secondary smp-action-sm" [routerLink]="['/app/stock/inventory', session.id]">
                  <svg width="14" height="14" viewBox="0 0 14 14" fill="none"><path d="M1 7s2.5-4 6-4 6 4 6 4-2.5 4-6 4-6-4-6-4z" stroke="currentColor" stroke-width="1.2"/><circle cx="7" cy="7" r="2" stroke="currentColor" stroke-width="1.2"/></svg>
                  {{ 'inventory.session.action.view' | translate }}
                </a>
                @if (session.status === InventorySessionStatus.DRAFT) {
                  <button smpButton variant="primary" type="button" [loading]="store.saving()" [disabled]="store.saving()" (click)="onOpen(session)">
                    <svg width="14" height="14" viewBox="0 0 14 14" fill="none"><path d="M3 7l3 3 5-5" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></svg>
                    {{ 'inventory.session.action.start_count' | translate }}
                  </button>
                }
                @if (session.status === InventorySessionStatus.OPEN || session.status === InventorySessionStatus.COUNTING) {
                  <a class="smp-action-primary smp-action-sm" [routerLink]="['/app/stock/inventory', session.id, 'count']">
                    <svg width="14" height="14" viewBox="0 0 14 14" fill="none"><rect x="2" y="2" width="10" height="10" rx="2" stroke="currentColor" stroke-width="1.2"/><path d="M5 7h4M7 5v4" stroke="currentColor" stroke-width="1.2" stroke-linecap="round"/></svg>
                    {{ 'inventory.session.action.count' | translate }}
                  </a>
                }
                @if (session.status === InventorySessionStatus.REVIEW) {
                  <a class="smp-action-primary smp-action-sm" [routerLink]="['/app/stock/inventory', session.id, 'review']">
                    <svg width="14" height="14" viewBox="0 0 14 14" fill="none"><path d="M2 7l3 3 7-7" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></svg>
                    {{ 'inventory.session.action.review' | translate }}
                  </a>
                }
                @if (canCancel(session)) {
                  <button smpButton variant="danger" type="button" [loading]="store.saving()" [disabled]="store.saving()" (click)="onCancel(session)">
                    <svg width="14" height="14" viewBox="0 0 14 14" fill="none"><path d="M3 3l8 8M11 3l-8 8" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/></svg>
                    {{ 'inventory.session.action.cancel' | translate }}
                  </button>
                }
              </div>
            </div>
          </article>
        }
      </div>
    }

    @if (store.pagination().total > store.pagination().size) {
      <nav class="session-pagination" [attr.aria-label]="'inventory.session.pagination' | translate">
        <span class="pagination-summary">
          {{ 'inventory.session.page_summary' | translate:{ from: pageStart(), to: pageEnd(), total: store.pagination().total } }}
        </span>
        <div class="pagination-controls">
          <button smpButton variant="secondary" type="button" [attr.aria-label]="'shared.data_table_prev' | translate" [disabled]="store.pagination().page <= 0 || store.loading()" (click)="goToPage(store.pagination().page - 1)">
            <span aria-hidden="true">‹</span> {{ 'shared.data_table_prev' | translate }}
          </button>
          <span class="pagination-page" aria-live="polite">{{ 'shared.data_table_page' | translate:{ page: store.pagination().page + 1, total: pageCount() } }}</span>
          <button smpButton variant="secondary" type="button" [attr.aria-label]="'shared.data_table_next' | translate" [disabled]="store.pagination().page + 1 >= pageCount() || store.loading()" (click)="goToPage(store.pagination().page + 1)">
            {{ 'shared.data_table_next' | translate }} <span aria-hidden="true">›</span>
          </button>
        </div>
      </nav>
    }
  `,
  styles: [`
    :host { display: block; }

    .top-bar {
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 1rem;
      margin-bottom: 1rem;
      flex-wrap: wrap;
    }
    .top-bar-left { display: flex; gap: 0.5rem; align-items: center; }
    .top-bar-left .smp-btn svg { margin-inline-end: 4px; }

    .search-box {
      position: relative;
      display: flex;
      align-items: center;
      min-width: 260px;
    }
    .search-icon {
      position: absolute;
      inset-inline-start: 12px;
      color: var(--smp-text-muted, #999);
      pointer-events: none;
    }
    .search-input {
      box-sizing: border-box;
      min-height: 44px;
      padding: 0.5rem 2.5rem;
      border: 1px solid var(--smp-border, #e0e0e0);
      border-radius: var(--smp-radius, 8px);
      font-size: 1rem;
      width: min(360px, 36vw);
      background: var(--smp-surface, #fff);
      color: var(--smp-text, #1a1a1a);
      transition: border-color 0.15s, box-shadow 0.15s;
    }
    .search-input:focus {
      outline: none;
      border-color: var(--smp-primary, #6366f1);
      box-shadow: 0 0 0 3px rgba(99,102,241,0.1);
    }
    .search-input::placeholder { color: var(--smp-text-muted, #999); }
    .search-clear {
      position: absolute;
      inset-inline-end: 4px;
      box-sizing: border-box;
      width: 44px;
      height: 44px;
      background: none;
      border: none;
      cursor: pointer;
      color: var(--smp-text-muted, #999);
      padding: 0;
      border-radius: 50%;
      display: grid;
      place-items: center;
      transition: color 0.15s;
    }
    .search-clear:hover { color: var(--smp-text, #333); }
    .search-clear:focus-visible,.pill:focus-visible { outline:2px solid var(--smp-primary);outline-offset:2px; }

    .filter-pills {
      display: flex;
      gap: 0.5rem;
      flex-wrap: wrap;
      margin-bottom: 0.25rem;
      align-items: center;
    }
    .filter-group{display:flex;flex-wrap:wrap;align-items:center;gap:6px;}
    .pill {
      box-sizing:border-box;
      display: inline-flex;
      align-items: center;
      gap: 6px;
      min-height:44px;
      padding: 7px 12px;
      border-radius: 8px;
      border: 1px solid var(--smp-border, #e0e0e0);
      background: var(--smp-surface, #fff);
      color: var(--smp-text-muted, #666);
      font-size: 0.875rem;
      font-weight: 500;
      cursor: pointer;
      transition: all 0.15s ease;
      user-select: none;
    }
    .pill:hover {
      border-color: var(--smp-primary, #6366f1);
      color: var(--smp-primary, #6366f1);
      background: rgba(99,102,241,0.04);
    }
    .pill.active {
      background: var(--smp-primary, #6366f1);
      color: #fff;
      border-color: var(--smp-primary, #6366f1);
    }
    .pill.active .pill-dot { background: #fff !important; }
    .pill.active .pill-count {
      background: rgba(255,255,255,0.25);
      color: #fff;
    }
    .pill-dot {
      width: 8px;
      height: 8px;
      border-radius: 50%;
      flex-shrink: 0;
    }
    .pill-count {
      background: var(--smp-surface-soft, #f0f0f0);
      color: var(--smp-text-muted, #888);
      padding: 1px 6px;
      border-radius: 10px;
      font-size: 0.75rem;
      font-weight: 600;
      min-width: 20px;
      text-align: center;
    }
    .pill-reset {
      border-style: dashed;
      color: var(--smp-text-muted, #999);
    }
    .pill-reset:hover {
      color: var(--smp-danger, #ef4444);
      border-color: var(--smp-danger, #ef4444);
      background: rgba(239,68,68,0.04);
    }
    .pill-reset svg { margin-inline-end: 2px; }
    .filter-hint{margin:0 0 12px;color:var(--smp-muted);font-size:.875rem;line-height:1.35}

    .empty-container {
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      padding: 4rem 2rem;
      text-align: center;
    }
    .empty-illustration {
      color: var(--smp-text-muted, #ccc);
      margin-bottom: 1.5rem;
    }
    .empty-title {
      font-size: 1.125rem;
      font-weight: 600;
      color: var(--smp-text, #1a1a1a);
      margin: 0 0 0.5rem;
    }
    .empty-desc {
      font-size: 0.875rem;
      color: var(--smp-text-muted, #888);
      margin: 0 0 1.5rem;
      max-width: 360px;
    }
    .empty-container .smp-btn svg { margin-inline-end: 4px; }

    .session-cards {
      display: flex;
      flex-direction: column;
      gap: 0.75rem;
    }

    .session-card {
      display: flex;
      border-radius: var(--smp-radius, 10px);
      border: 1px solid var(--smp-border, #e8e8e8);
      background: var(--smp-surface, #fff);
      overflow: hidden;
      transition: border-color 0.2s, box-shadow 0.2s, transform 0.15s;
    }
    .session-card:hover {
      border-color: var(--smp-primary, #6366f1);
      box-shadow: 0 4px 16px rgba(99,102,241,0.08);
    }

    .card-status-bar {
      width: 4px;
      flex-shrink: 0;
    }
    .status-DRAFT .card-status-bar { background: var(--smp-secondary, #94a3b8); }
    .status-OPEN .card-status-bar { background: var(--smp-primary, #6366f1); }
    .status-COUNTING .card-status-bar { background: var(--smp-warning, #f59e0b); }
    .status-REVIEW .card-status-bar { background: #8b5cf6; }
    .status-APPROVED .card-status-bar { background: var(--smp-success, #22c55e); }
    .status-CANCELLED .card-status-bar { background: var(--smp-danger, #ef4444); }

    .card-body {
      flex: 1;
      padding: 1rem 1.25rem;
      display: flex;
      flex-direction: column;
      gap: 0.75rem;
      min-width: 0;
    }

    .card-top {
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      gap: 1rem;
      flex-wrap: wrap;
    }
    .card-identity {
      display: flex;
      align-items: center;
      gap: 0.75rem;
    }
    .session-number {
      font-weight: 700;
      font-size: 1rem;
      color: var(--smp-text, #1a1a1a);
    }
    .card-meta {
      display: flex;
      gap: 1rem;
      align-items: center;
      flex-wrap: wrap;
    }
    .meta-item {
      display: inline-flex;
      align-items: center;
      gap: 4px;
      font-size: 0.875rem;
      color: var(--smp-text-muted, #888);
    }
    .meta-item svg { flex-shrink: 0; }

    .card-progress {
      display: flex;
      flex-direction: column;
      gap: 6px;
    }
    .progress-info {
      display: flex;
      justify-content: space-between;
      align-items: center;
      flex-wrap: wrap;
      gap: 0.5rem;
    }
    .progress-label {
      font-size: 0.875rem;
      color: var(--smp-text-muted, #666);
      font-weight: 500;
    }
    .progress-stats {
      font-size: 0.875rem;
      color: var(--smp-text-muted, #999);
    }
    .progress-separator { margin: 0 4px; opacity: 0.4; }

    .progress-bar-track {
      height: 6px;
      background: var(--smp-surface-soft, #f0f0f0);
      border-radius: 3px;
      overflow: hidden;
    }
    .progress-bar-fill {
      height: 100%;
      border-radius: 3px;
      transition: width 0.4s ease;
    }
    .progress-success { background: var(--smp-success, #22c55e); }
    .progress-warning { background: var(--smp-warning, #f59e0b); }
    .progress-danger { background: var(--smp-danger, #ef4444); }
    .progress-info-bar { background: var(--smp-primary, #6366f1); }

    .progress-footer {
      display: flex;
      justify-content: space-between;
      align-items: center;
      font-size: 0.875rem;
      color: var(--smp-text-muted, #888);
    }

    .card-actions {
      display: flex;
      gap: 0.375rem;
      flex-wrap: wrap;
      padding-top: 0.25rem;
      border-top: 1px solid var(--smp-border-soft, #f5f5f5);
    }
    .card-actions > a,.card-actions > button{box-sizing:border-box;min-width:44px;min-height:44px}

    .action-btn {
      display: inline-flex;
      align-items: center;
      gap: 4px;
      padding: 5px 10px;
      border-radius: 6px;
      font-size: 0.875rem;
      font-weight: 500;
      border: 1px solid transparent;
      cursor: pointer;
      text-decoration: none;
      transition: all 0.15s ease;
      white-space: nowrap;
    }
    .action-btn svg { flex-shrink: 0; }

    .action-view {
      color: var(--smp-text-muted, #666);
      border-color: var(--smp-border, #e0e0e0);
      background: transparent;
    }
    .action-view:hover {
      border-color: var(--smp-primary, #6366f1);
      color: var(--smp-primary, #6366f1);
      background: rgba(99,102,241,0.04);
    }

    .action-primary {
      color: #fff;
      background: var(--smp-primary, #6366f1);
      border-color: var(--smp-primary, #6366f1);
    }
    .action-primary:hover { opacity: 0.9; }

    .action-warning {
      color: #fff;
      background: var(--smp-warning, #f59e0b);
      border-color: var(--smp-warning, #f59e0b);
    }
    .action-warning:hover { opacity: 0.9; }

    .action-violet {
      color: #fff;
      background: #8b5cf6;
      border-color: #8b5cf6;
    }
    .action-violet:hover { opacity: 0.9; }

    .action-danger {
      color: var(--smp-danger, #ef4444);
      border-color: var(--smp-danger, #ef4444);
      background: transparent;
    }
    .action-danger:hover {
      background: rgba(239,68,68,0.06);
    }

    .action-btn:disabled {
      opacity: 0.5;
      cursor: not-allowed;
    }

    .session-pagination{display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap;border-top:1px solid var(--smp-border);margin-top:12px;padding-top:12px}
    .pagination-summary,.pagination-page{font-size:.875rem;line-height:1.35;color:var(--smp-muted)}
    .pagination-controls{display:flex;align-items:center;gap:8px;flex-wrap:wrap}
    .pagination-controls button{min-height:44px}

    @media (max-width: 768px) {
      .top-bar { flex-direction: column; align-items: stretch; }
      .search-box{width:100%;min-width:0}
      .search-input { width: 100%; }
      .filter-group{width:100%}
      .session-pagination{align-items:stretch}
      .pagination-controls{justify-content:space-between;width:100%}
      .pagination-controls button{flex:1 1 0}
      .card-top { flex-direction: column; }
      .card-meta { gap: 0.5rem; }
    }
  `],
})
export class InventorySessionListPage {
  readonly store = inject(InventorySessionStore);
  private readonly authSession = inject(AuthSessionService);
  private readonly router = inject(Router);
  private readonly translate = inject(TranslateService);
  private readonly toast = inject(ToastService);
  private readonly destroyRef = inject(DestroyRef);

  readonly error = signal<string | null>(null);
  readonly isAdmin = computed(() => this.authSession.role() === 'ADMIN');
  readonly activeStatusFilter = signal<string>('');
  readonly activeScopeFilter = signal<string>('');

  readonly InventorySessionStatus = InventorySessionStatus;
  readonly InventoryScope = InventoryScope;

  readonly statusFilters = [
    { value: '', labelKey: 'common.all', color: '#94a3b8' },
    { value: 'DRAFT', labelKey: 'inventory.session.status_draft', color: '#94a3b8' },
    { value: 'OPEN', labelKey: 'inventory.session.status_open', color: '#6366f1' },
    { value: 'COUNTING', labelKey: 'inventory.session.status_counting', color: '#f59e0b' },
    { value: 'REVIEW', labelKey: 'inventory.session.status_review', color: '#8b5cf6' },
    { value: 'APPROVED', labelKey: 'inventory.session.status_approved', color: '#22c55e' },
    { value: 'CANCELLED', labelKey: 'inventory.session.status_cancelled', color: '#ef4444' },
  ];

  constructor() {
    this.store.load();
  }

  retry(): void {
    this.error.set(null);
    this.store.load();
  }

  onCreate(): void {
    if (!this.isAdmin()) return;
    this.router.navigate(['/app/stock/inventory/new']);
  }

  onOpen(session: InventorySessionResponse): void {
    if (this.store.saving()) return;
    this.store.open(session.id).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => this.toast.success(this.translate.instant('inventory.session.toast.opened')),
      error: () => this.toast.error(this.store.actionError() ?? this.translate.instant('inventory.session.toast.open_error')),
    });
  }

  onCancel(session: InventorySessionResponse): void {
    if (this.store.saving()) return;
    const reason = prompt(this.translate.instant('inventory.session.action.cancel_reason_optional'));
    if (reason !== null) {
      this.store.cancel(session.id, reason || undefined).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
        next: () => this.toast.success(this.translate.instant('inventory.session.toast.cancelled')),
        error: () => this.toast.error(this.store.actionError() ?? this.translate.instant('inventory.session.toast.cancel_error')),
      });
    }
  }

  canCancel(session: InventorySessionResponse): boolean {
    return session.status === InventorySessionStatus.OPEN
      || session.status === InventorySessionStatus.COUNTING
      || session.status === InventorySessionStatus.REVIEW
      || session.status === InventorySessionStatus.DRAFT;
  }

  scopeLabel(session: InventorySessionResponse): string {
    return this.translate.instant(
      session.scope === 'LOCATION'
        ? 'inventory.session.scope_location'
        : 'inventory.session.scope_full',
    );
  }

  statusLabel(status: InventorySessionStatus): string {
    const key = `inventory.session.status_${status.toLowerCase()}`;
    return this.translate.instant(key);
  }

  setStatusFilter(status: string): void {
    this.activeStatusFilter.set(status);
    this.store.setFilters({
      ...this.store.filters(),
      status: (status as InventorySessionStatus) || undefined,
    });
  }

  clearFilters(): void {
    this.activeStatusFilter.set('');
    this.activeScopeFilter.set('');
    this.store.setSearch('');
    this.store.setFilters({});
  }

  setScopeFilter(scope: string): void {
    this.activeScopeFilter.set(scope);
    this.store.setFilters({
      ...this.store.filters(),
      scope: (scope as InventoryScope) || undefined,
    });
  }

  pageCount(): number {
    const pagination = this.store.pagination();
    return pagination.size > 0 ? Math.max(1, Math.ceil(pagination.total / pagination.size)) : 1;
  }

  pageStart(): number {
    const { page, size, total } = this.store.pagination();
    return total > 0 ? Math.min(page * size + 1, total) : 0;
  }

  pageEnd(): number {
    const { page, size, total } = this.store.pagination();
    return Math.min((page + 1) * size, total);
  }

  goToPage(page: number): void {
    if (page < 0 || page >= this.pageCount() || page === this.store.pagination().page || this.store.loading()) return;
    this.store.setPage(page);
    this.store.load();
  }

  getStatusCount(status: string): number {
    if (!status) return this.store.sessions().length;
    return this.store.sessions().filter(s => s.status === status).length;
  }

  getProgressPercent(session: InventorySessionResponse): number {
    if (!session.totalExpected || session.totalExpected === 0) return 0;
    return Math.min(100, (session.totalCounted / session.totalExpected) * 100);
  }

  getProgressTone(session: InventorySessionResponse): string {
    const diff = Math.abs(session.totalDifference);
    if (diff === 0) return 'success';
    if (diff < 10) return 'warning';
    return 'danger';
  }
}
