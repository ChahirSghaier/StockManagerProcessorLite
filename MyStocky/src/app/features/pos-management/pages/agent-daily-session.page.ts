import { CommonModule } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, OnInit, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { catchError, of } from 'rxjs';
import { TranslateService, TranslatePipe } from '@ngx-translate/core';
import { AuthSessionService } from '../../../core/services/auth-session.service';
import { UserContextService } from '../../../core/services/user-context.service';
import { CurrencyService } from '../../../core/services/currency.service';
import { ToastService } from '../../../core/services/toast.service';
import { ErrorStateComponent } from '../../../shared/ui/error-state.component';
import { SkeletonListComponent } from '../../../shared/ui/skeleton-list.component';
import { AgentDailySessionRepository } from '../data/agent-daily-session.repository';
import { SessionIntentFactory } from '../services/session-intent.factory';
import { AgentDailySession, AgentSessionOverview } from '../models/agent-daily-session.model';
import { SmpButtonComponent } from '../../../shared/ui/smp-button.component';
import { StatusBadgeComponent } from '../../../shared/ui/status-badge.component';

@Component({
  selector: 'app-agent-daily-session-page',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CommonModule, FormsModule, RouterLink, TranslatePipe, ErrorStateComponent, SkeletonListComponent, SmpButtonComponent, StatusBadgeComponent],
  template: `
    <section class="cockpit-page">
      <header class="cockpit-header">
        <div class="header-copy">
          <div class="meta-line">
            <span>{{ 'sessions_ui.cockpit.eyebrow' | translate }}</span>
            <span aria-hidden="true">·</span>
            <span>{{ roleLabel() }}</span>
            <span aria-hidden="true">·</span>
            <span>{{ dateLabel() }}</span>
          </div>
          <h1>{{ activeSession() ? ('sessions_ui.cockpit.title_active' | translate) : ('sessions_ui.cockpit.title_idle' | translate) }}</h1>
        </div>
        <div class="header-actions">
          <a smpButton variant="secondary" size="sm" routerLink="/app/dashboard">{{ 'welcome_bar.sc_dashboard' | translate }}</a>
          <a smpButton variant="secondary" size="sm" routerLink="/app/sessions">{{ 'sessions_ui.filter_extra.all_sessions_link' | translate }}</a>
          <a smpButton variant="secondary" size="sm" routerLink="/app/sessions/calendar">{{ 'sessions_ui.cockpit.nav_calendar' | translate }}</a>
          <button smpButton variant="secondary" size="sm" type="button" (click)="load()">{{ 'sessions_ui.common.refresh' | translate }}</button>
          <a *ngIf="activeSession()" smpButton variant="primary" size="sm" routerLink="/app/invoices/sale/cart">{{ 'sessions_ui.cockpit.action_new_sale' | translate }}</a>
          <button *ngIf="!activeSession()" smpButton variant="primary" size="sm" type="button" [disabled]="saving()" [loading]="saving()" (click)="openSession()">
            {{ saving() ? ('sessions_ui.cockpit.opening' | translate) : ('sessions_ui.cockpit.open_session' | translate) }}
          </button>
        </div>
      </header>

      <div class="error-strip" *ngIf="error()">
        <app-error-state [title]="'error.default_title' | translate" [description]="error() ?? ''" [retryLabel]="'error.retry_btn' | translate" (retry)="load()" />
      </div>

      <app-skeleton-list *ngIf="loading()" [rows]="3" />

      <ng-container *ngIf="!loading()">
        <!-- Status Hero Strip -->
        <section class="state-panel" [class.state-open]="!!activeSession()" [class.state-idle]="!activeSession()">
          <ng-container *ngIf="activeSession() as sess; else idleState">
            <div class="state-main">
              <div class="state-kicker">{{ 'sessions_ui.status.OPEN' | translate }} · {{ sess.id }}</div>
              <h2>{{ 'sessions_ui.cockpit.active_since' | translate:{ time: formatTime(sess.openedAt) } }}</h2>
              <p class="state-sub">
                <span>{{ sess.agentName || userName() }}</span>
                <span aria-hidden="true">·</span>
                <span class="tabular">{{ durationLabel(sess.durationMinutes) }}</span>
                <ng-container *ngIf="sess.expectedCloseAt">
                  <span aria-hidden="true">·</span>
                  <span>{{ 'sessions_ui.cockpit.expected_end' | translate:{ time: formatTime(sess.expectedCloseAt) } }}</span>
                </ng-container>
              </p>
            </div>
            <div class="state-actions">
              <a smpButton variant="secondary" size="sm" [routerLink]="detailRoute(sess.id)">{{ 'sessions_ui.common.view_detail' | translate }}</a>
              <button smpButton variant="danger" size="sm" type="button" [disabled]="saving()" (click)="promptClose()">
                {{ 'sessions_ui.cockpit.close_session' | translate }}
              </button>
            </div>
          </ng-container>

          <ng-template #idleState>
            <div class="state-main">
              <div class="state-kicker">{{ 'sessions_ui.cockpit.status_none' | translate }}</div>
              <h2>{{ isAdmin() ? ('sessions_ui.cockpit.idle_admin_title' | translate) : ('sessions_ui.cockpit.idle_agent_title' | translate) }}</h2>
              <p class="state-sub">
                {{ isAdmin() ? ('sessions_ui.cockpit.idle_admin_desc' | translate) : ('sessions_ui.cockpit.idle_agent_desc' | translate) }}
              </p>
            </div>
            <div class="state-actions">
              <a *ngIf="isAdmin()" smpButton variant="secondary" size="sm" routerLink="/app/invoices/sale/cart">{{ 'sessions_ui.cockpit.sell_out_of_session' | translate }}</a>
              <button smpButton variant="primary" size="sm" type="button" [disabled]="saving()" [loading]="saving()" (click)="openSession()">
                {{ saving() ? ('sessions_ui.cockpit.opening' | translate) : ('sessions_ui.cockpit.open_new_shift' | translate) }}
              </button>
            </div>
          </ng-template>
        </section>

        <!-- KPI Summary Row (from backend overview, pagination-independent) -->
        <section class="kpi-strip">
          <div class="kpi-cell">
            <span class="kpi-label">{{ 'sessions_ui.cockpit.kpi_today_sales' | translate }}</span>
            <strong class="kpi-val tabular">{{ formatNum(overview()?.todaySales?.count) }}</strong>
            <span class="kpi-hint">{{ 'sessions_ui.cockpit.kpi_today_hint' | translate }}</span>
          </div>
          <div class="kpi-cell">
            <span class="kpi-label">{{ 'sessions_ui.cockpit.kpi_collected' | translate }}</span>
            <strong class="kpi-val tabular accent-success">{{ money(activeSession() ? activeSession()?.totalRevenue : overview()?.todaySales?.revenue) }}</strong>
            <span class="kpi-hint">{{ activeSession() ? ('sessions_ui.cockpit.kpi_current_session' | translate) : ('sessions_ui.cockpit.kpi_today_hint' | translate) }}</span>
          </div>
          <div class="kpi-cell">
            <span class="kpi-label">{{ 'sessions_ui.cockpit.kpi_upcoming' | translate }}</span>
            <strong class="kpi-val tabular">{{ formatNum(upcomingSessions().length) }}</strong>
            <span class="kpi-hint">{{ 'sessions_ui.cockpit.kpi_scheduled_hint' | translate }}</span>
          </div>
          <div class="kpi-cell">
            <span class="kpi-label">{{ 'sessions_ui.cockpit.kpi_total_sessions' | translate }}</span>
            <strong class="kpi-val tabular">{{ formatNum(overview()?.summary?.total) }}</strong>
            <span class="kpi-hint">{{ formatNum(overview()?.summary?.closed) }} {{ 'sessions_ui.status.CLOSED' | translate }}</span>
          </div>
        </section>

        <!-- Main Operational Split -->
        <div class="workspace-grid">
          <!-- Left: Upcoming scheduled shifts + Recent sessions -->
          <div class="main-col">
            <section class="surface-block">
              <div class="block-head">
                <h2>{{ 'sessions_ui.cockpit.upcoming_title' | translate }}</h2>
                <a class="text-link" routerLink="/app/sessions/calendar">{{ 'sessions_ui.cockpit.open_calendar' | translate }}</a>
              </div>
              <div class="row-list" *ngIf="upcomingSessions().length; else noUpcoming">
                <div class="shift-row" *ngFor="let s of upcomingSessions(); trackBy: trackById">
                  <div class="shift-date tabular">
                    <strong>{{ s.sessionDate }}</strong>
                    <span>{{ formatTime(s.scheduledStart) }} – {{ formatTime(s.scheduledEnd) }}</span>
                  </div>
                  <div class="shift-meta">
                    <span class="shift-title">{{ s.notes || ('sessions_ui.cockpit.assigned_shift' | translate) }}</span>
                    <span class="shift-sub">{{ 'sessions_ui.status.SCHEDULED' | translate }}</span>
                  </div>
                  <button
                    smpButton
                    variant="secondary"
                    size="sm"
                    type="button"
                    [disabled]="saving() || !!activeSession()"
                    (click)="openScheduled(s)"
                  >
                    {{ 'sessions_ui.cockpit.start_shift' | translate }}
                  </button>
                </div>
              </div>
              <ng-template #noUpcoming>
                <p class="empty-line">{{ 'sessions_ui.cockpit.no_upcoming' | translate }}</p>
              </ng-template>
            </section>

            <section class="surface-block">
              <div class="block-head">
                <h2>{{ 'sessions_ui.cockpit.recent_title' | translate }}</h2>
                <a class="text-link" [routerLink]="isAdmin() ? '/app/agent-sessions' : '/app/sessions'">{{ (isAdmin() ? 'sessions_ui.cockpit.view_history' : 'sessions_ui.filter_extra.all_sessions_link') | translate }}</a>
              </div>
              <div class="table-wrap" *ngIf="recentSessions().length; else noRecent">
                <table class="data-table">
                  <thead>
                    <tr>
                      <th scope="col">{{ 'sessions_ui.table.date' | translate }}</th>
                      <th scope="col">{{ 'sessions_ui.table.window' | translate }}</th>
                      <th scope="col">{{ 'sessions_ui.table.status' | translate }}</th>
                      <th scope="col" class="num">{{ 'sessions_ui.table.invoices' | translate }}</th>
                      <th scope="col" class="num">{{ 'sessions_ui.table.collected' | translate }}</th>
                      <th scope="col" class="end"></th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr *ngFor="let s of recentSessions(); trackBy: trackById">
                      <td class="tabular">{{ s.sessionDate || '—' }}</td>
                      <td class="tabular">{{ formatTime(s.openedAt || s.scheduledStart) }} – {{ formatTime(s.closedAt || s.scheduledEnd) }}</td>
                      <td>
                        <div class="status-cell">
                          <span class="status-text" [ngClass]="'st-' + (s.status || '').toLowerCase()">
                            {{ ('sessions_ui.status.' + (s.status || 'CLOSED')) | translate }}
                          </span>
                          <app-status-badge *ngIf="s.autoClosed" [label]="'sessions_ui.badges.auto_closed' | translate" tone="warning" />
                          <app-status-badge *ngIf="s.cashStatus === 'SHORTAGE'" [label]="'sessions_ui.badges.variance_shortage' | translate" tone="danger" />
                          <app-status-badge *ngIf="s.cashStatus === 'SURPLUS'" [label]="'sessions_ui.badges.variance_surplus' | translate" tone="warning" />
                          <app-status-badge *ngIf="s.legacySnapshot" [label]="'sessions_ui.badges.legacy_partial' | translate" tone="secondary" />
                        </div>
                      </td>
                      <td class="num tabular">{{ s.legacySnapshot && s.salesInvoiceCount == null ? 'N/D' : formatNum(s.salesInvoiceCount) }}</td>
                      <td class="num tabular strong">{{ s.legacySnapshot && s.totalRevenue == null ? 'N/D' : money(s.totalRevenue) }}</td>
                      <td class="end">
                        <a class="text-link" [routerLink]="detailRoute(s.id)">{{ 'sessions_ui.common.view_detail' | translate }}</a>
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>
              <ng-template #noRecent>
                <p class="empty-line">{{ 'sessions_ui.cockpit.no_recent' | translate }}</p>
              </ng-template>
            </section>
          </div>

          <!-- Right: Operational shortcuts -->
          <aside class="side-col">
            <section class="surface-block">
              <div class="block-head">
                <h2>{{ 'sessions_ui.cockpit.shortcuts_title' | translate }}</h2>
              </div>
              <nav class="shortcut-list">
                <a *ngIf="canStartSale()" class="shortcut-item" routerLink="/app/invoices/sale">
                  <div>
                    <strong>{{ 'sessions_ui.cockpit.action_new_sale' | translate }}</strong>
                    <span>{{ 'sessions_ui.cockpit.action_new_sale_desc' | translate }}</span>
                  </div>
                  <span class="arrow" aria-hidden="true">→</span>
                </a>
                <button *ngIf="!canStartSale()" type="button" class="shortcut-item shortcut-blocked" (click)="promptOpenForSale()">
                  <div>
                    <strong>{{ 'sessions_ui.cockpit.action_new_sale' | translate }}</strong>
                    <span>{{ 'sessions_ui.cockpit.session_required_hint' | translate }}</span>
                  </div>
                  <span class="arrow" aria-hidden="true">→</span>
                </button>
                <a *ngIf="canStartSale()" class="shortcut-item" routerLink="/app/invoices/quick-sale">
                  <div>
                    <strong>{{ 'sessions_ui.cockpit.action_quick_sale' | translate }}</strong>
                    <span>{{ 'sessions_ui.cockpit.action_quick_sale_desc' | translate }}</span>
                  </div>
                  <span class="arrow" aria-hidden="true">→</span>
                </a>
                <button *ngIf="!canStartSale()" type="button" class="shortcut-item shortcut-blocked" (click)="promptOpenForSale()">
                  <div>
                    <strong>{{ 'sessions_ui.cockpit.action_quick_sale' | translate }}</strong>
                    <span>{{ 'sessions_ui.cockpit.session_required_hint' | translate }}</span>
                  </div>
                  <span class="arrow" aria-hidden="true">→</span>
                </button>
                <a class="shortcut-item" routerLink="/app/invoices/history">
                  <div>
                    <strong>{{ 'sessions_ui.cockpit.action_invoices' | translate }}</strong>
                    <span>{{ 'sessions_ui.cockpit.action_invoices_desc' | translate }}</span>
                  </div>
                  <span class="arrow" aria-hidden="true">→</span>
                </a>
                <a class="shortcut-item" routerLink="/app/invoices/returns">
                  <div>
                    <strong>{{ 'sessions_ui.cockpit.action_returns' | translate }}</strong>
                    <span>{{ 'sessions_ui.cockpit.action_returns_desc' | translate }}</span>
                  </div>
                  <span class="arrow" aria-hidden="true">→</span>
                </a>
                <a class="shortcut-item" [routerLink]="isAdmin() ? '/app/stock/entry' : '/app/stock/exit'">
                  <div>
                    <strong>{{ (isAdmin() ? 'workspaces.stock.nav.movements' : 'workspaces.stock.nav.exits') | translate }}</strong>
                    <span>{{ 'sessions_ui.cockpit.action_stock_desc' | translate }}</span>
                  </div>
                  <span class="arrow" aria-hidden="true">→</span>
                </a>
                <a class="shortcut-item" routerLink="/app/stock/inventory">
                  <div>
                    <strong>{{ 'workspaces.stock.nav.inventory' | translate }}</strong>
                    <span>{{ 'sessions_ui.cockpit.action_inventory_desc' | translate }}</span>
                  </div>
                  <span class="arrow" aria-hidden="true">→</span>
                </a>
              </nav>
            </section>
          </aside>
        </div>
      </ng-container>

      <!-- Close Session Modal -->
      <div class="modal-backdrop" *ngIf="showCloseModal()" (click)="cancelClose()" role="alertdialog" aria-modal="true">
        <div class="modal-panel" (click)="$event.stopPropagation()">
          <h3>{{ 'sessions_ui.cockpit.close_modal_title' | translate }}</h3>
          <p class="modal-desc">{{ 'sessions_ui.cockpit.close_modal_desc' | translate }}</p>
          <div class="close-recap" *ngIf="activeSession() as s">
            <div>
              <span>{{ 'sessions_ui.close_modal.recap_sales' | translate }}</span>
              <strong class="tabular">{{ formatNum(s.salesInvoiceCount) }}</strong>
            </div>
            <div>
              <span>{{ 'sessions_ui.close_modal.recap_collected' | translate }}</span>
              <strong class="tabular">{{ money(s.totalRevenue) }}</strong>
            </div>
          </div>
          <label class="field">
            <span>{{ 'sessions_ui.cockpit.declared_cash' | translate }}</span>
            <input type="number" [(ngModel)]="declaredCash" min="0" step="0.001" [placeholder]="String(activeSession()?.totalRevenue ?? 0)" />
          </label>
          <label class="field">
            <span>{{ 'sessions_ui.cockpit.close_note' | translate }}</span>
            <textarea [(ngModel)]="closeNote" rows="2" [placeholder]="'sessions_ui.cockpit.close_note_ph' | translate"></textarea>
          </label>
          <p class="irreversible-note" role="note">{{ 'sessions_ui.close_modal.irreversible_note' | translate }}</p>
          <div class="modal-foot">
            <button smpButton variant="secondary" size="sm" type="button" (click)="cancelClose()">{{ 'sessions_ui.common.cancel' | translate }}</button>
            <button smpButton variant="danger" size="sm" type="button" [disabled]="saving()" [loading]="saving()" (click)="confirmClose()">
              {{ saving() ? ('sessions_ui.cockpit.closing' | translate) : ('sessions_ui.cockpit.confirm_close' | translate) }}
            </button>
          </div>
        </div>
      </div>
    </section>
  `,
  styles: [`
    .cockpit-page { display: grid; gap: 18px; max-width: 1480px; margin-inline: auto; }
    .cockpit-header { display: flex; flex-wrap: wrap; align-items: flex-end; justify-content: space-between; gap: 16px; }
    .meta-line { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; color: var(--smp-muted); font-size: 0.8rem; font-weight: 500; margin-bottom: 4px; }
    h1 { margin: 0; font-size: 1.5rem; font-weight: 700; letter-spacing: -0.025em; color: var(--smp-text); }
    h2 { margin: 0; font-size: 1.05rem; font-weight: 600; color: var(--smp-text); letter-spacing: -0.015em; }
    .header-actions { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; }

    .status-cell { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; }
    .close-recap { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px; padding: 10px 12px; border: 1px solid var(--smp-border); border-radius: 10px; background: var(--smp-surface-soft); }
    .close-recap div { display: grid; gap: 2px; }
    .close-recap span { font-size: 0.74rem; color: var(--smp-muted); font-weight: 600; }
    .close-recap strong { font-size: 1rem; color: var(--smp-text); }
    .irreversible-note { margin: 0; padding: 9px 11px; border-radius: 8px; border: 1px solid var(--smp-warning); background: var(--smp-warning-soft); color: var(--smp-text); font-size: 0.78rem; line-height: 1.4; }

    .state-panel { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 16px; padding: 20px 22px; border-radius: 12px; background: var(--smp-surface); border: 1px solid var(--smp-border); }
    .state-panel.state-open { background: color-mix(in srgb, var(--smp-success) 5%, var(--smp-surface)); border-color: color-mix(in srgb, var(--smp-success) 28%, var(--smp-border)); }
    .state-main { display: grid; gap: 4px; max-width: 72ch; }
    .state-kicker { font-size: 0.78rem; font-weight: 600; color: var(--smp-muted); }
    .state-open .state-kicker { color: var(--smp-success-deep); }
    .state-sub { margin: 0; display: flex; flex-wrap: wrap; align-items: center; gap: 8px; color: var(--smp-text-secondary); font-size: 0.875rem; line-height: 1.45; }
    .state-actions { display: flex; flex-wrap: wrap; gap: 8px; }

    .kpi-strip { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); background: var(--smp-surface); border: 1px solid var(--smp-border); border-radius: 12px; overflow: hidden; }
    .kpi-cell { display: grid; gap: 4px; padding: 16px 18px; border-inline-end: 1px solid var(--smp-border-soft); }
    .kpi-cell:last-child { border-inline-end: none; }
    .kpi-label { font-size: 0.78rem; font-weight: 500; color: var(--smp-muted); }
    .kpi-val { font-size: 1.45rem; font-weight: 700; letter-spacing: -0.03em; color: var(--smp-text); }
    .kpi-val.accent-success { color: var(--smp-success-deep); }
    .kpi-hint { font-size: 0.75rem; color: var(--smp-text-tertiary); }

    .workspace-grid { display: grid; grid-template-columns: minmax(0, 1fr) 320px; gap: 16px; align-items: start; }
    .main-col { display: grid; gap: 16px; min-width: 0; }
    .side-col { display: grid; gap: 16px; min-width: 0; }
    .surface-block { background: var(--smp-surface); border: 1px solid var(--smp-border); border-radius: 12px; padding: 18px; display: grid; gap: 14px; min-width: 0; }
    .block-head { display: flex; align-items: center; justify-content: space-between; gap: 12px; }
    .text-link { color: var(--smp-primary); font-size: 0.82rem; font-weight: 600; text-decoration: none; white-space: nowrap; }
    .text-link:hover { text-decoration: underline; }
    .empty-line { margin: 0; color: var(--smp-muted); font-size: 0.85rem; }

    .row-list { display: grid; }
    .shift-row { display: grid; grid-template-columns: 150px minmax(0, 1fr) auto; gap: 14px; align-items: center; padding-block: 12px; border-top: 1px solid var(--smp-border-soft); }
    .shift-date { display: grid; gap: 2px; font-size: 0.82rem; }
    .shift-date strong { color: var(--smp-text); font-weight: 600; }
    .shift-date span { color: var(--smp-muted); }
    .shift-meta { display: grid; gap: 2px; min-width: 0; }
    .shift-title { font-size: 0.875rem; font-weight: 600; color: var(--smp-text); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .shift-sub { font-size: 0.78rem; color: var(--smp-muted); }

    .table-wrap { overflow-x: auto; }
    .data-table { width: 100%; border-collapse: collapse; font-size: 0.84rem; }
    .data-table th { text-align: start; padding: 8px 10px; font-size: 0.74rem; font-weight: 600; color: var(--smp-muted); border-bottom: 1px solid var(--smp-border); white-space: nowrap; }
    .data-table td { padding: 10px; border-bottom: 1px solid var(--smp-border-soft); color: var(--smp-text-secondary); white-space: nowrap; }
    .data-table tbody tr:last-child td { border-bottom: none; }
    .data-table .num { text-align: end; }
    .data-table .end { text-align: end; }
    .data-table .strong { font-weight: 600; color: var(--smp-text); }
    .status-text { font-weight: 600; font-size: 0.8rem; }
    .status-text.st-open { color: var(--smp-success-deep); }
    .status-text.st-scheduled { color: var(--smp-primary); }
    .status-text.st-closed { color: var(--smp-text-secondary); }
    .status-text.st-cancelled { color: var(--smp-danger); }

    .shortcut-list { display: grid; }
    .shortcut-item { display: flex; align-items: center; justify-content: space-between; gap: 12px; width: 100%; padding-block: 11px; padding-inline: 0; border: 0; border-top: 1px solid var(--smp-border-soft); background: transparent; text-align: start; font: inherit; text-decoration: none; color: var(--smp-text); cursor: pointer; transition: color 140ms ease; }
    .shortcut-item:hover { color: var(--smp-primary); }
    .shortcut-blocked strong { color: var(--smp-text-secondary); }
    .shortcut-blocked span { color: var(--smp-warning-deep, #b45309); }
    .shortcut-item div { display: grid; gap: 2px; min-width: 0; }
    .shortcut-item strong { font-size: 0.86rem; font-weight: 600; }
    .shortcut-item span { font-size: 0.76rem; color: var(--smp-muted); }
    .shortcut-item .arrow { color: var(--smp-muted); font-size: 0.95rem; }
    :host-context(html[dir="rtl"]) .shortcut-item .arrow { display: inline-block; transform: scaleX(-1); }

    .tabular { font-variant-numeric: tabular-nums; }

    .modal-backdrop { position: fixed; inset: 0; background: rgba(15, 23, 42, 0.45); display: grid; place-items: center; z-index: 1000; padding: 16px; }
    .modal-panel { width: min(100%, 440px); background: var(--smp-surface); border: 1px solid var(--smp-border); border-radius: 12px; padding: 20px; display: grid; gap: 14px; }
    .modal-panel h3 { margin: 0; font-size: 1.1rem; font-weight: 700; color: var(--smp-text); }
    .modal-desc { margin: 0; font-size: 0.84rem; color: var(--smp-muted); }
    .field { display: grid; gap: 6px; font-size: 0.8rem; font-weight: 600; color: var(--smp-text-secondary); }
    .field input, .field textarea { border: 1px solid var(--smp-border-strong); border-radius: 8px; padding: 9px 11px; background: var(--smp-surface); color: var(--smp-text); font: inherit; font-weight: 400; }
    .field input:focus, .field textarea:focus { outline: none; border-color: var(--smp-primary); box-shadow: 0 0 0 3px var(--smp-primary-soft); }
    .modal-foot { display: flex; justify-content: flex-end; gap: 8px; }

    @media (max-width: 1100px) {
      .workspace-grid { grid-template-columns: 1fr; }
      .kpi-strip { grid-template-columns: repeat(2, minmax(0, 1fr)); }
      .kpi-cell:nth-child(2) { border-inline-end: none; }
      .kpi-cell:nth-child(1), .kpi-cell:nth-child(2) { border-bottom: 1px solid var(--smp-border-soft); }
    }
    @media (max-width: 640px) {
      .shift-row { grid-template-columns: 1fr; }
    }
  `],
})
export class AgentDailySessionPage implements OnInit {
  protected readonly String = String;
  readonly trackById = (_: number, item: AgentDailySession) => item.id ?? '';
  readonly session = inject(AuthSessionService);
  readonly userContext = inject(UserContextService);
  private readonly repo = inject(AgentDailySessionRepository);
  private readonly sessionIntentFactory = inject(SessionIntentFactory);
  private readonly destroyRef = inject(DestroyRef);
  readonly currencySvc = inject(CurrencyService);
  private readonly toast = inject(ToastService);
  private readonly translate = inject(TranslateService);

  readonly overview = signal<AgentSessionOverview | null>(null);
  readonly activeSession = computed(() => this.overview()?.activeSession ?? null);
  readonly upcomingSessions = computed(() => this.overview()?.upcomingSessions ?? []);
  readonly recentSessions = computed(() => this.overview()?.recentSessions ?? []);
  readonly isAdmin = computed(() => this.session.role() === 'ADMIN');
  readonly canStartSale = computed(() => this.isAdmin() || !!this.activeSession());
  readonly userName = computed(() => this.session.user()?.fullName || 'Agent');
  readonly loading = signal(false);
  readonly saving = signal(false);
  readonly error = signal<string | null>(null);
  readonly showCloseModal = signal(false);
  closeNote = '';
  declaredCash: number | null = null;

  ngOnInit(): void {
    this.load();
  }

  load(): void {
    this.loading.set(true);
    this.error.set(null);
    this.repo.getOverview()
      .pipe(
        catchError((err) => {
          this.error.set(err?.error?.message || (err?.status ? `Erreur ${err.status}` : 'Erreur de connexion'));
          return of(null);
        }),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((ov) => {
        this.overview.set(ov);
        this.syncShellContext(ov?.activeSession ?? null);
        this.loading.set(false);
      });
  }

  openSession(scheduledSessionId?: string): void {
    this.saving.set(true);
    this.error.set(null);
    this.sessionIntentFactory.open();
    this.repo.openSession(scheduledSessionId ? { scheduledSessionId } : {})
      .pipe(
        catchError((err) => {
          this.error.set(err?.error?.message || (err?.status ? `Erreur ${err.status}` : 'Erreur de connexion'));
          return of(null);
        }),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((sess) => {
        if (sess) {
          this.toast.success(this.translate.instant('sessions_ui.cockpit.session_opened'));
          this.load();
        }
        this.saving.set(false);
      });
  }

  openScheduled(s: AgentDailySession): void {
    if (!s.id) return;
    this.openSession(s.id);
  }

  promptClose(): void {
    this.closeNote = '';
    this.declaredCash = this.activeSession()?.totalRevenue ?? null;
    this.showCloseModal.set(true);
  }

  cancelClose(): void {
    this.showCloseModal.set(false);
  }

  confirmClose(): void {
    this.saving.set(true);
    this.error.set(null);
    this.sessionIntentFactory.close({
      closeNote: this.closeNote || undefined,
      declaredCash: this.declaredCash ?? undefined,
    });
    this.repo.closeSession({
      closeNote: this.closeNote || undefined,
      declaredCash: this.declaredCash ?? undefined,
    })
      .pipe(
        catchError((err) => {
          this.error.set(err?.error?.message || (err?.status ? `Erreur ${err.status}` : 'Erreur de connexion'));
          return of(null);
        }),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((sess) => {
        if (sess) {
          this.showCloseModal.set(false);
          this.toast.success(this.translate.instant('sessions_ui.cockpit.session_closed'));
          this.load();
        }
        this.saving.set(false);
      });
  }

  promptOpenForSale(): void {
    this.toast.info(this.translate.instant('sessions_ui.cockpit.session_required_hint'));
  }

  detailRoute(sessionId?: string): string[] {
    if (!sessionId) return ['/app/sessions'];
    return this.isAdmin() ? ['/app/agent-sessions', sessionId] : ['/app/sessions', sessionId];
  }

  locale(): string {
    const lang = this.translate.currentLang || 'fr';
    if (lang === 'ar') return 'ar-TN';
    if (lang === 'en') return 'en-GB';
    return 'fr-FR';
  }

  dateLabel(): string {
    return new Date().toLocaleDateString(this.locale(), { weekday: 'long', day: '2-digit', month: 'long', year: 'numeric' });
  }

  formatTime(value?: string | null): string {
    if (!value) return '—';
    return new Date(value).toLocaleTimeString(this.locale(), { hour: '2-digit', minute: '2-digit' });
  }

  formatNum(value?: number | null): string {
    return Number(value ?? 0).toLocaleString(this.locale(), { maximumFractionDigits: 0 });
  }

  durationLabel(minutes?: number | null): string {
    const m = Math.max(0, Number(minutes ?? 0));
    const h = Math.floor(m / 60);
    const rest = m % 60;
    return h > 0 ? `${h}h ${rest}m` : `${rest}m`;
  }

  money(value?: number | null): string {
    return this.currencySvc.format(value ?? 0);
  }

  roleLabel(): string {
    return this.session.role() === 'ADMIN' ? 'Admin' : 'Agent';
  }

  private syncShellContext(session: AgentDailySession | null): void {
    this.userContext.updateContext({
      cash: session
        ? { status: 'OUVERTE', sessionId: session.id, registerName: 'Session jour', openedAt: session.openedAt ?? undefined }
        : { status: 'AUCUNE' },
      dailySales: session?.salesInvoiceCount ?? 0,
      dailyPayments: session?.paymentCount ?? 0,
    });
  }
}
