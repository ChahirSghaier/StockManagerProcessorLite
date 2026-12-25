import { CommonModule } from '@angular/common';
import { HttpClient } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, DestroyRef, OnInit, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';
import { catchError, of } from 'rxjs';
import { ApiUrlService } from '../../../core/services/api-url.service';
import { AuthSessionService } from '../../../core/services/auth-session.service';
import { CurrencyService } from '../../../core/services/currency.service';
import { ToastService } from '../../../core/services/toast.service';
import { AgentDailySessionRepository } from '../../pos-management/data/agent-daily-session.repository';
import { AgentDailySession, AgentSessionsSummary } from '../../pos-management/models/agent-daily-session.model';
import { SmpButtonComponent } from '../../../shared/ui/smp-button.component';
import { StatusBadgeComponent } from '../../../shared/ui/status-badge.component';

interface UserOption {
  id: string;
  fullName: string;
  role: string;
}

interface CalendarCell {
  date: Date;
  key: string;
  inMonth: boolean;
  isToday: boolean;
  sessions: AgentDailySession[];
}

interface AgentGroup {
  agentId: string;
  agentName: string;
  sessionCount: number;
  openCount: number;
  scheduledCount: number;
  invoiceCount: number;
  totalRevenue: number;
  sessions: AgentDailySession[];
}

@Component({
  selector: 'app-sessions-workspace-page',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CommonModule, FormsModule, RouterLink, TranslatePipe, SmpButtonComponent, StatusBadgeComponent],
  template: `
    <section class="sessions-page">
      <header class="page-head">
        <div class="head-copy">
          <div class="meta-line">
            <span>{{ 'sessions_ui.workspace.eyebrow' | translate }}</span>
            <span aria-hidden="true">·</span>
            <span>{{ isAdmin() ? ('sessions_ui.workspace.scope_admin' | translate) : ('sessions_ui.workspace.scope_agent' | translate) }}</span>
          </div>
          <h1>{{ modeTitle() | translate }}</h1>
        </div>
        <div class="head-actions">
          <a smpButton variant="secondary" size="sm" routerLink="/app/dashboard">{{ 'welcome_bar.sc_dashboard' | translate }}</a>
          <a smpButton variant="secondary" size="sm" routerLink="/app/pos-management/daily-session">{{ 'sessions_ui.workspace.my_cockpit' | translate }}</a>
          <a *ngIf="isAdmin()" smpButton variant="secondary" size="sm" routerLink="/app/agent-sessions">{{ 'sessions_ui.workspace.audit_table' | translate }}</a>
          <button *ngIf="isAdmin()" smpButton variant="primary" size="sm" type="button" (click)="openScheduleModal()">
            + {{ 'sessions_ui.schedule.cta' | translate }}
          </button>
        </div>
      </header>

      <!-- Mode Tabs -->
      <nav class="mode-tabs" role="tablist">
        <a routerLink="/app/sessions" class="mode-tab" [class.active]="mode() === 'overview'">{{ 'sessions_ui.workspace.tab_overview' | translate }}</a>
        <a routerLink="/app/sessions/calendar" class="mode-tab" [class.active]="mode() === 'calendar'">{{ 'sessions_ui.workspace.tab_calendar' | translate }}</a>
        <a *ngIf="isAdmin()" routerLink="/app/sessions/by-agent" class="mode-tab" [class.active]="mode() === 'by-agent'">{{ 'sessions_ui.workspace.tab_by_agent' | translate }}</a>
      </nav>

      <!-- Server-computed KPI Strip (pagination-independent) -->
      <section class="kpi-strip">
        <div class="kpi-cell">
          <span class="kpi-label">{{ 'sessions_ui.kpi.total' | translate }}</span>
          <strong class="kpi-val tabular">{{ summary().total }}</strong>
        </div>
        <div class="kpi-cell">
          <span class="kpi-label">{{ 'sessions_ui.kpi.open' | translate }}</span>
          <strong class="kpi-val tabular accent-success">{{ summary().open }}</strong>
        </div>
        <div class="kpi-cell">
          <span class="kpi-label">{{ 'sessions_ui.kpi.scheduled' | translate }}</span>
          <strong class="kpi-val tabular accent-primary">{{ summary().scheduled }}</strong>
        </div>
        <div class="kpi-cell">
          <span class="kpi-label">{{ 'sessions_ui.kpi.closed' | translate }}</span>
          <strong class="kpi-val tabular">{{ summary().closed }}</strong>
        </div>
        <div class="kpi-cell">
          <span class="kpi-label">{{ 'sessions_ui.kpi.invoices' | translate }}</span>
          <strong class="kpi-val tabular">{{ summary().totalInvoices }}</strong>
        </div>
        <div class="kpi-cell">
          <span class="kpi-label">{{ 'sessions_ui.kpi.revenue' | translate }}</span>
          <strong class="kpi-val tabular">{{ money(summary().totalRevenue) }}</strong>
        </div>
      </section>

      <!-- Filters Toolbar -->
      <section class="toolbar">
        <div class="seg-group" role="group">
          <button
            *ngFor="let st of statusOptions"
            type="button"
            class="seg-btn"
            [class.active]="statusFilter() === st"
            (click)="setStatusFilter(st)"
          >
            {{ (st === 'ALL' ? 'sessions_ui.filter.all' : 'sessions_ui.status.' + st) | translate }}
          </button>
        </div>

        <div class="toolbar-right">
          <input
            type="search"
            class="ctrl-input"
            [(ngModel)]="searchQuery"
            (ngModelChange)="applyClientFilter()"
            [placeholder]="'sessions_ui.filter_extra.search_ph' | translate"
          />
          <select class="ctrl-select" [ngModel]="periodFilter()" (ngModelChange)="setPeriodFilter($event)">
            <option value="ALL">{{ 'sessions_ui.filter_extra.period_all' | translate }}</option>
            <option value="TODAY">{{ 'sessions_ui.filter_extra.period_today' | translate }}</option>
            <option value="WEEK">{{ 'sessions_ui.filter_extra.period_week' | translate }}</option>
            <option value="MONTH">{{ 'sessions_ui.filter_extra.period_month' | translate }}</option>
            <option value="CUSTOM">{{ 'sessions_ui.filter_extra.period_custom' | translate }}</option>
          </select>
          <input *ngIf="periodFilter() === 'CUSTOM'" type="date" class="ctrl-select" [(ngModel)]="dateFrom" (ngModelChange)="load()" [attr.aria-label]="'sessions_ui.filter_extra.date_from' | translate" />
          <input *ngIf="periodFilter() === 'CUSTOM'" type="date" class="ctrl-select" [(ngModel)]="dateTo" (ngModelChange)="load()" [attr.aria-label]="'sessions_ui.filter_extra.date_to' | translate" />
          <select *ngIf="isAdmin()" class="ctrl-select" [ngModel]="agentFilter()" (ngModelChange)="setAgentFilter($event)">
            <option value="">{{ 'sessions_ui.filter.all_agents' | translate }}</option>
            <option *ngFor="let u of users()" [value]="u.id">{{ u.fullName }}</option>
          </select>
          <button smpButton variant="secondary" size="sm" type="button" (click)="load()">{{ 'sessions_ui.common.refresh' | translate }}</button>
        </div>
      </section>

      <!-- Feedback -->
      <div class="alert-error" *ngIf="error()">{{ error() }}</div>

      <!-- ═══════ OVERVIEW MODE ═══════ -->
      <section class="surface-block" *ngIf="mode() === 'overview'">
        <div class="table-wrap" *ngIf="sessions().length; else emptyList">
          <table class="data-table">
            <thead>
              <tr>
                <th scope="col">{{ 'sessions_ui.table.agent' | translate }}</th>
                <th scope="col">{{ 'sessions_ui.table.date' | translate }}</th>
                <th scope="col">{{ 'sessions_ui.table.window' | translate }}</th>
                <th scope="col">{{ 'sessions_ui.table.status' | translate }}</th>
                <th scope="col" class="num">{{ 'sessions_ui.table.invoices' | translate }}</th>
                <th scope="col" class="num">{{ 'sessions_ui.table.collected' | translate }}</th>
                <th scope="col" class="end">{{ 'sessions_ui.table.actions' | translate }}</th>
              </tr>
            </thead>
            <tbody>
              <tr *ngFor="let s of filteredSessions(); trackBy: trackById" (click)="selectSession(s)" [class.selected]="selectedSession()?.id === s.id" class="clickable">
                <td>
                  <div class="agent-cell">
                    <strong>{{ s.agentName || s.agentId || 'Agent' }}</strong>
                    <app-status-badge *ngIf="s.autoClosed" [label]="'sessions_ui.badges.auto_closed' | translate" tone="warning" />
                    <app-status-badge *ngIf="s.cashStatus === 'SHORTAGE'" [label]="'sessions_ui.badges.variance_shortage' | translate" tone="danger" />
                    <app-status-badge *ngIf="s.cashStatus === 'SURPLUS'" [label]="'sessions_ui.badges.variance_surplus' | translate" tone="warning" />
                    <app-status-badge *ngIf="s.legacySnapshot" [label]="'sessions_ui.badges.legacy_partial' | translate" tone="secondary" />
                  </div>
                </td>
                <td class="tabular">{{ s.sessionDate || '—' }}</td>
                <td class="tabular">{{ formatWindow(s) }}</td>
                <td>
                  <span class="status-text" [ngClass]="'st-' + (s.status || '').toLowerCase()">
                    {{ ('sessions_ui.status.' + (s.status || 'CLOSED')) | translate }}
                  </span>
                </td>
                <td class="num tabular">{{ s.legacySnapshot && s.salesInvoiceCount == null ? 'N/D' : (s.salesInvoiceCount ?? 0) }}</td>
                <td class="num tabular strong">{{ s.legacySnapshot && s.totalRevenue == null ? 'N/D' : money(s.totalRevenue) }}</td>
                <td class="end" (click)="$event.stopPropagation()">
                  <a class="text-link" [routerLink]="detailRoute(s.id)">{{ 'sessions_ui.common.view_detail' | translate }}</a>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
        <ng-template #emptyList>
          <p class="empty-line">{{ 'sessions_ui.common.empty' | translate }}</p>
        </ng-template>
      </section>

      <!-- ═══════ CALENDAR MODE (DAY / WEEK / MONTH) ═══════ -->
      <section class="calendar-shell" *ngIf="mode() === 'calendar'">
        <div class="cal-main surface-block">
          <div class="cal-toolbar">
            <div class="cal-nav">
              <button smpButton variant="secondary" size="sm" type="button" (click)="shiftCursor(-1)">‹</button>
              <button smpButton variant="secondary" size="sm" type="button" (click)="goToday()">{{ 'sessions_ui.calendar.today' | translate }}</button>
              <button smpButton variant="secondary" size="sm" type="button" (click)="shiftCursor(1)">›</button>
              <strong class="cal-title">{{ cursorLabel() }}</strong>
            </div>
            <div class="seg-group" role="group">
              <button type="button" class="seg-btn" [class.active]="calendarView() === 'day'" (click)="calendarView.set('day')">{{ 'sessions_ui.calendar.day' | translate }}</button>
              <button type="button" class="seg-btn" [class.active]="calendarView() === 'week'" (click)="calendarView.set('week')">{{ 'sessions_ui.calendar.week' | translate }}</button>
              <button type="button" class="seg-btn" [class.active]="calendarView() === 'month'" (click)="calendarView.set('month')">{{ 'sessions_ui.calendar.month' | translate }}</button>
            </div>
          </div>

          <!-- Month Grid -->
          <div *ngIf="calendarView() === 'month'" class="month-grid">
            <div class="weekday-head" *ngFor="let wd of weekdayLabels()">{{ wd }}</div>
            <button
              type="button"
              *ngFor="let cell of monthCells()"
              class="day-cell"
              [class.muted]="!cell.inMonth"
              [class.today]="cell.isToday"
              [class.active]="selectedDateKey() === cell.key"
              (click)="selectDate(cell.key)"
            >
              <span class="day-num tabular">{{ cell.date.getDate() }}</span>
              <div class="cell-events">
                <div
                  *ngFor="let s of cell.sessions.slice(0, 3); trackBy: trackById"
                  class="ev-bar"
                  [ngClass]="'ev-' + (s.status || '').toLowerCase()"
                  (click)="$event.stopPropagation(); selectSession(s); selectedDateKey.set(cell.key)"
                >
                  <span class="ev-name">{{ s.agentName || 'Agent' }}</span>
                  <span class="ev-time tabular">{{ formatTime(s.openedAt || s.scheduledStart) }}</span>
                </div>
                <span class="ev-more" *ngIf="cell.sessions.length > 3">+{{ cell.sessions.length - 3 }}</span>
              </div>
            </button>
          </div>

          <!-- Week Grid -->
          <div *ngIf="calendarView() === 'week'" class="week-grid">
            <div class="week-col" *ngFor="let day of weekCells()" [class.today]="day.isToday">
              <div class="week-col-head">
                <span>{{ formatWeekdayShort(day.date) }}</span>
                <strong class="tabular">{{ day.date.getDate() }}</strong>
              </div>
              <div class="week-events">
                <button
                  type="button"
                  *ngFor="let s of day.sessions; trackBy: trackById"
                  class="week-ev"
                  [ngClass]="'ev-' + (s.status || '').toLowerCase()"
                  (click)="selectSession(s); selectedDateKey.set(day.key)"
                >
                  <strong class="ev-name">{{ s.agentName || 'Agent' }}</strong>
                  <span class="tabular">{{ formatWindow(s) }}</span>
                  <span>{{ ('sessions_ui.status.' + (s.status || 'CLOSED')) | translate }}</span>
                </button>
                <span class="week-empty" *ngIf="!day.sessions.length">—</span>
              </div>
            </div>
          </div>

          <!-- Day Agenda -->
          <div *ngIf="calendarView() === 'day'" class="day-agenda">
            <div class="row-list" *ngIf="dayViewSessions().length; else noDaySessions">
              <div class="agenda-row" *ngFor="let s of dayViewSessions(); trackBy: trackById" (click)="selectSession(s)">
                <div class="agenda-time tabular">{{ formatWindow(s) }}</div>
                <div class="agenda-info">
                  <strong>{{ s.agentName || s.agentId || 'Agent' }}</strong>
                  <span>{{ s.notes || ('sessions_ui.workspace.shift_default' | translate) }}</span>
                </div>
                <span class="status-text" [ngClass]="'st-' + (s.status || '').toLowerCase()">
                  {{ ('sessions_ui.status.' + (s.status || 'CLOSED')) | translate }}
                </span>
                <strong class="tabular">{{ money(s.totalRevenue) }}</strong>
              </div>
            </div>
            <ng-template #noDaySessions>
              <p class="empty-line">{{ 'sessions_ui.calendar.empty_day' | translate }}</p>
            </ng-template>
          </div>
        </div>

        <!-- Contextual Detail Drawer -->
        <aside class="cal-drawer surface-block">
          <ng-container *ngIf="selectedSession() as s; else daySummary">
            <div class="drawer-head">
              <div>
                <div class="meta-line">{{ ('sessions_ui.status.' + (s.status || 'CLOSED')) | translate }} · {{ s.sessionDate }}</div>
                <h2>{{ s.agentName || s.agentId || 'Agent' }}</h2>
              </div>
              <button type="button" class="close-x" (click)="selectedSession.set(null)" aria-label="Close">×</button>
            </div>
            <dl class="detail-dl">
              <div><dt>{{ 'sessions_ui.table.window' | translate }}</dt><dd class="tabular">{{ formatWindow(s) }}</dd></div>
              <div><dt>{{ 'sessions_ui.table.invoices' | translate }}</dt><dd class="tabular">{{ s.salesInvoiceCount ?? 0 }}</dd></div>
              <div><dt>{{ 'sessions_ui.table.collected' | translate }}</dt><dd class="tabular">{{ money(s.totalRevenue) }}</dd></div>
              <div *ngIf="s.declaredCash !== undefined"><dt>{{ 'sessions_ui.cockpit.declared_cash' | translate }}</dt><dd class="tabular">{{ money(s.declaredCash) }}</dd></div>
              <div *ngIf="s.notes"><dt>{{ 'sessions_ui.schedule.notes' | translate }}</dt><dd>{{ s.notes }}</dd></div>
              <div *ngIf="s.closeNote"><dt>{{ 'sessions_ui.cockpit.close_note' | translate }}</dt><dd>{{ s.closeNote }}</dd></div>
            </dl>
            <div class="drawer-actions">
              <a smpButton variant="primary" size="sm" [routerLink]="detailRoute(s.id)">{{ 'sessions_ui.common.view_detail' | translate }}</a>
              <button *ngIf="isAdmin() && s.status === 'OPEN'" smpButton variant="danger" size="sm" type="button" (click)="adminClose(s)">
                {{ 'sessions_ui.cockpit.close_session' | translate }}
              </button>
              <button *ngIf="isAdmin() && s.status === 'SCHEDULED'" smpButton variant="danger" size="sm" type="button" (click)="adminCancel(s)">
                {{ 'sessions_ui.common.cancel_shift' | translate }}
              </button>
            </div>
          </ng-container>
          <ng-template #daySummary>
            <div class="drawer-head">
              <h2>{{ selectedDateKey() }}</h2>
            </div>
            <div class="row-list" *ngIf="selectedDaySessions().length; else emptyDay">
              <button type="button" class="mini-item" *ngFor="let s of selectedDaySessions(); trackBy: trackById" (click)="selectSession(s)">
                <strong>{{ s.agentName || 'Agent' }}</strong>
                <span class="tabular">{{ formatWindow(s) }} · {{ ('sessions_ui.status.' + (s.status || 'CLOSED')) | translate }}</span>
              </button>
            </div>
            <ng-template #emptyDay>
              <p class="empty-line">{{ 'sessions_ui.calendar.empty_day' | translate }}</p>
            </ng-template>
          </ng-template>
        </aside>
      </section>

      <!-- ═══════ BY AGENT MODE (ADMIN) ═══════ -->
      <section class="surface-block" *ngIf="mode() === 'by-agent' && isAdmin()">
        <div class="table-wrap" *ngIf="agentGroups().length; else emptyAgents">
          <table class="data-table">
            <thead>
              <tr>
                <th scope="col">{{ 'sessions_ui.table.agent' | translate }}</th>
                <th scope="col" class="num">{{ 'sessions_ui.kpi.total' | translate }}</th>
                <th scope="col" class="num">{{ 'sessions_ui.kpi.open' | translate }}</th>
                <th scope="col" class="num">{{ 'sessions_ui.kpi.scheduled' | translate }}</th>
                <th scope="col" class="num">{{ 'sessions_ui.table.invoices' | translate }}</th>
                <th scope="col" class="num">{{ 'sessions_ui.table.collected' | translate }}</th>
                <th scope="col" class="end">{{ 'sessions_ui.table.actions' | translate }}</th>
              </tr>
            </thead>
            <tbody>
              <tr *ngFor="let g of agentGroups()">
                <td><strong>{{ g.agentName }}</strong></td>
                <td class="num tabular">{{ g.sessionCount }}</td>
                <td class="num tabular accent-success">{{ g.openCount }}</td>
                <td class="num tabular accent-primary">{{ g.scheduledCount }}</td>
                <td class="num tabular">{{ g.invoiceCount }}</td>
                <td class="num tabular strong">{{ money(g.totalRevenue) }}</td>
                <td class="end">
                  <button type="button" class="text-link btn-as-link" (click)="filterToAgent(g.agentId)">{{ 'sessions_ui.workspace.see_sessions' | translate }}</button>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
        <ng-template #emptyAgents>
          <p class="empty-line">{{ 'sessions_ui.common.empty' | translate }}</p>
        </ng-template>
      </section>

      <!-- Schedule Session Modal (Admin) -->
      <div class="modal-backdrop" *ngIf="showScheduleModal()" (click)="showScheduleModal.set(false)" role="dialog" aria-modal="true">
        <div class="modal-panel" (click)="$event.stopPropagation()">
          <h3>{{ 'sessions_ui.schedule.title' | translate }}</h3>
          <div class="alert-error" *ngIf="scheduleError()">{{ scheduleError() }}</div>
          <label class="field">
            <span>{{ 'sessions_ui.table.agent' | translate }}</span>
            <select [(ngModel)]="schedAgentId">
              <option *ngFor="let u of users()" [value]="u.id">{{ u.fullName }} ({{ u.role }})</option>
            </select>
          </label>
          <label class="field">
            <span>{{ 'sessions_ui.table.date' | translate }}</span>
            <input type="date" [(ngModel)]="schedDate" />
          </label>
          <div class="field-row">
            <label class="field">
              <span>{{ 'sessions_ui.schedule.start' | translate }}</span>
              <input type="time" [(ngModel)]="schedStart" />
            </label>
            <label class="field">
              <span>{{ 'sessions_ui.schedule.end' | translate }}</span>
              <input type="time" [(ngModel)]="schedEnd" />
            </label>
          </div>
          <label class="field">
            <span>{{ 'sessions_ui.schedule.notes' | translate }}</span>
            <textarea [(ngModel)]="schedNotes" rows="2"></textarea>
          </label>
          <div class="modal-foot">
            <button smpButton variant="secondary" size="sm" type="button" (click)="showScheduleModal.set(false)">{{ 'sessions_ui.common.cancel' | translate }}</button>
            <button smpButton variant="primary" size="sm" type="button" [disabled]="savingSchedule()" [loading]="savingSchedule()" (click)="submitSchedule()">
              {{ 'sessions_ui.schedule.submit' | translate }}
            </button>
          </div>
        </div>
      </div>
    </section>
  `,
  styles: [`
    .sessions-page { display: grid; gap: 16px; max-width: 1520px; margin-inline: auto; }
    .page-head { display: flex; flex-wrap: wrap; align-items: flex-end; justify-content: space-between; gap: 16px; }
    .meta-line { display: flex; align-items: center; gap: 8px; color: var(--smp-muted); font-size: 0.78rem; font-weight: 500; }
    h1 { margin: 4px 0 0; font-size: 1.45rem; font-weight: 700; letter-spacing: -0.025em; color: var(--smp-text); }
    h2 { margin: 0; font-size: 1.05rem; font-weight: 700; color: var(--smp-text); }
    .head-actions { display: flex; flex-wrap: wrap; gap: 8px; }

    .btn { display: inline-flex; align-items: center; justify-content: center; height: 36px; padding-inline: 14px; border-radius: 8px; font-size: 0.84rem; font-weight: 600; text-decoration: none; cursor: pointer; white-space: nowrap; border: 1px solid transparent; transition: background 140ms ease; }
    .btn-sm { height: 30px; padding-inline: 10px; font-size: 0.78rem; }
    .btn-primary { background: var(--smp-primary); color: #fff; }
    .btn-primary:hover:not(:disabled) { background: var(--smp-primary-deep); }
    .btn-ghost { background: var(--smp-surface); border-color: var(--smp-border); color: var(--smp-text-secondary); }
    .btn-ghost:hover:not(:disabled) { background: var(--smp-surface-soft); color: var(--smp-text); }
    .btn-danger-outline { background: transparent; border-color: var(--smp-danger-border); color: var(--smp-danger); }
    .btn-danger-outline:hover:not(:disabled) { background: var(--smp-danger-soft); }

    .mode-tabs { display: flex; gap: 20px; border-bottom: 1px solid var(--smp-border); }
    .mode-tab { padding: 10px 2px; font-size: 0.88rem; font-weight: 600; color: var(--smp-muted); text-decoration: none; border-bottom: 2px solid transparent; margin-bottom: -1px; white-space: nowrap; }
    .mode-tab:hover { color: var(--smp-text); }
    .mode-tab.active { color: var(--smp-primary); border-bottom-color: var(--smp-primary); }

    .kpi-strip { display: grid; grid-template-columns: repeat(6, minmax(0, 1fr)); background: var(--smp-surface); border: 1px solid var(--smp-border); border-radius: 12px; overflow: hidden; }
    .kpi-cell { display: grid; gap: 3px; padding: 14px 16px; border-inline-end: 1px solid var(--smp-border-soft); }
    .kpi-cell:last-child { border-inline-end: none; }
    .kpi-label { font-size: 0.74rem; font-weight: 500; color: var(--smp-muted); }
    .kpi-val { font-size: 1.3rem; font-weight: 700; letter-spacing: -0.025em; color: var(--smp-text); }
    .accent-success { color: var(--smp-success-deep) !important; }
    .accent-primary { color: var(--smp-primary) !important; }

    .toolbar { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 12px; }
    .seg-group { display: inline-flex; flex-wrap: wrap; background: var(--smp-muted-soft); padding: 3px; border-radius: 8px; gap: 2px; }
    .seg-btn { border: none; background: transparent; color: var(--smp-text-secondary); padding: 6px 11px; border-radius: 6px; font-size: 0.78rem; font-weight: 600; cursor: pointer; white-space: nowrap; }
    .seg-btn.active { background: var(--smp-surface); color: var(--smp-text); box-shadow: 0 1px 2px rgba(15, 23, 42, 0.08); }
    .toolbar-right { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; }
    .ctrl-select, .ctrl-input { height: 32px; border: 1px solid var(--smp-border-strong); border-radius: 8px; padding-inline: 10px; background: var(--smp-surface); color: var(--smp-text); font-size: 0.8rem; }
    .ctrl-input { min-width: 190px; }

    .alert-error { padding: 10px 14px; border-radius: 8px; background: var(--smp-danger-soft); border: 1px solid var(--smp-danger-border); color: var(--smp-danger); font-size: 0.84rem; font-weight: 600; }

    .surface-block { background: var(--smp-surface); border: 1px solid var(--smp-border); border-radius: 12px; padding: 16px; min-width: 0; }
    .table-wrap { overflow-x: auto; }
    .data-table { width: 100%; border-collapse: collapse; font-size: 0.84rem; }
    .data-table th { text-align: start; padding: 8px 10px; font-size: 0.74rem; font-weight: 600; color: var(--smp-muted); border-bottom: 1px solid var(--smp-border); white-space: nowrap; }
    .data-table td { padding: 10px; border-bottom: 1px solid var(--smp-border-soft); color: var(--smp-text-secondary); white-space: nowrap; }
    .data-table tbody tr:last-child td { border-bottom: none; }
    .data-table tr.clickable { cursor: pointer; }
    .data-table tr.clickable:hover td { background: var(--smp-surface-soft); }
    .data-table tr.selected td { background: var(--smp-primary-soft); }
    .data-table .num, .data-table .end { text-align: end; }
    .data-table .strong { font-weight: 600; color: var(--smp-text); }
    .agent-cell { display: flex; align-items: center; gap: 8px; }
    .agent-cell strong { color: var(--smp-text); font-weight: 600; }
    .legacy-note { font-size: 0.72rem; color: var(--smp-muted); }

    .status-text { font-weight: 600; font-size: 0.8rem; }
    .status-text.st-open { color: var(--smp-success-deep); }
    .status-text.st-scheduled { color: var(--smp-primary); }
    .status-text.st-closed { color: var(--smp-text-secondary); }
    .status-text.st-cancelled { color: var(--smp-danger); }

    .text-link { color: var(--smp-primary); font-size: 0.82rem; font-weight: 600; text-decoration: none; }
    .btn-as-link { border: none; background: transparent; cursor: pointer; padding: 0; font: inherit; }
    .empty-line { margin: 8px 0; color: var(--smp-muted); font-size: 0.85rem; }

    /* Calendar */
    .calendar-shell { display: grid; grid-template-columns: minmax(0, 1fr) 310px; gap: 16px; align-items: start; }
    .cal-toolbar { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 12px; margin-bottom: 14px; }
    .cal-nav { display: flex; align-items: center; gap: 8px; }
    .cal-title { font-size: 1rem; font-weight: 700; color: var(--smp-text); margin-inline-start: 6px; text-transform: capitalize; }

    .month-grid { display: grid; grid-template-columns: repeat(7, minmax(0, 1fr)); border-top: 1px solid var(--smp-border); border-inline-start: 1px solid var(--smp-border); }
    .weekday-head { padding: 8px 6px; text-align: center; font-size: 0.72rem; font-weight: 600; color: var(--smp-muted); background: var(--smp-surface-soft); border-inline-end: 1px solid var(--smp-border); border-bottom: 1px solid var(--smp-border); }
    .day-cell { min-height: 98px; border: none; border-inline-end: 1px solid var(--smp-border); border-bottom: 1px solid var(--smp-border); background: var(--smp-surface); padding: 6px; text-align: start; display: grid; align-content: start; gap: 4px; cursor: pointer; }
    .day-cell.muted { background: var(--smp-surface-soft); opacity: 0.55; }
    .day-cell.today .day-num { color: var(--smp-primary); font-weight: 800; }
    .day-cell.active { background: var(--smp-primary-soft); }
    .day-num { font-size: 0.78rem; font-weight: 600; color: var(--smp-text-secondary); }
    .cell-events { display: grid; gap: 3px; }
    .ev-bar { display: flex; justify-content: space-between; gap: 4px; padding: 3px 5px; border-radius: 5px; font-size: 0.69rem; font-weight: 600; overflow: hidden; }
    .ev-bar .ev-name { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .ev-bar .ev-time { flex-shrink: 0; opacity: 0.8; }
    .ev-open { background: var(--smp-success-soft); color: var(--smp-success-deep); }
    .ev-scheduled { background: var(--smp-primary-soft); color: var(--smp-primary-deep); }
    .ev-closed { background: var(--smp-muted-soft); color: var(--smp-text-secondary); }
    .ev-cancelled { background: var(--smp-danger-soft); color: var(--smp-danger-deep); text-decoration: line-through; }
    .ev-more { font-size: 0.68rem; color: var(--smp-muted); font-weight: 600; }

    .week-grid { display: grid; grid-template-columns: repeat(7, minmax(0, 1fr)); gap: 8px; }
    .week-col { border: 1px solid var(--smp-border); border-radius: 10px; padding: 10px 8px; min-height: 280px; display: grid; align-content: start; gap: 8px; background: var(--smp-surface-soft); }
    .week-col.today { border-color: var(--smp-primary); background: color-mix(in srgb, var(--smp-primary) 4%, var(--smp-surface)); }
    .week-col-head { display: flex; justify-content: space-between; align-items: baseline; border-bottom: 1px solid var(--smp-border); padding-bottom: 6px; font-size: 0.78rem; color: var(--smp-muted); }
    .week-col-head strong { color: var(--smp-text); font-size: 1rem; }
    .week-events { display: grid; gap: 6px; }
    .week-ev { border: none; border-radius: 7px; padding: 8px; text-align: start; display: grid; gap: 2px; font-size: 0.74rem; cursor: pointer; }
    .week-empty { color: var(--smp-muted); font-size: 0.78rem; text-align: center; padding-block: 16px; }

    .day-agenda .agenda-row { display: grid; grid-template-columns: 120px minmax(0, 1fr) 120px 110px; gap: 12px; align-items: center; padding: 12px; border-bottom: 1px solid var(--smp-border-soft); cursor: pointer; }
    .day-agenda .agenda-row:hover { background: var(--smp-surface-soft); }
    .agenda-time { font-size: 0.84rem; font-weight: 600; color: var(--smp-text); }
    .agenda-info { display: grid; gap: 2px; }
    .agenda-info strong { font-size: 0.88rem; color: var(--smp-text); }
    .agenda-info span { font-size: 0.78rem; color: var(--smp-muted); }

    .drawer-head { display: flex; justify-content: space-between; align-items: flex-start; gap: 10px; margin-bottom: 12px; }
    .close-x { border: none; background: transparent; font-size: 1.3rem; line-height: 1; color: var(--smp-muted); cursor: pointer; }
    .detail-dl { margin: 0 0 14px; display: grid; gap: 10px; }
    .detail-dl div { display: flex; justify-content: space-between; gap: 10px; padding-bottom: 8px; border-bottom: 1px solid var(--smp-border-soft); font-size: 0.83rem; }
    .detail-dl dt { color: var(--smp-muted); }
    .detail-dl dd { margin: 0; font-weight: 600; color: var(--smp-text); text-align: end; }
    .drawer-actions { display: grid; gap: 8px; }
    .mini-item { width: 100%; border: none; border-bottom: 1px solid var(--smp-border-soft); background: transparent; text-align: start; padding: 10px 4px; display: grid; gap: 2px; cursor: pointer; }
    .mini-item strong { font-size: 0.86rem; color: var(--smp-text); }
    .mini-item span { font-size: 0.76rem; color: var(--smp-muted); }

    .tabular { font-variant-numeric: tabular-nums; }

    .modal-backdrop { position: fixed; inset: 0; background: rgba(15, 23, 42, 0.45); display: grid; place-items: center; z-index: 1000; padding: 16px; }
    .modal-panel { width: min(100%, 460px); background: var(--smp-surface); border: 1px solid var(--smp-border); border-radius: 12px; padding: 20px; display: grid; gap: 12px; }
    .modal-panel h3 { margin: 0; font-size: 1.1rem; font-weight: 700; color: var(--smp-text); }
    .field { display: grid; gap: 5px; font-size: 0.8rem; font-weight: 600; color: var(--smp-text-secondary); }
    .field-row { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; }
    .field input, .field select, .field textarea { border: 1px solid var(--smp-border-strong); border-radius: 8px; padding: 8px 10px; background: var(--smp-surface); color: var(--smp-text); font: inherit; font-weight: 400; }
    .modal-foot { display: flex; justify-content: flex-end; gap: 8px; margin-top: 4px; }

    @media (max-width: 1200px) {
      .kpi-strip { grid-template-columns: repeat(3, minmax(0, 1fr)); }
      .calendar-shell { grid-template-columns: 1fr; }
      .week-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
    }
    @media (max-width: 720px) {
      .kpi-strip { grid-template-columns: repeat(2, minmax(0, 1fr)); }
      .week-grid { grid-template-columns: 1fr; }
      .day-agenda .agenda-row { grid-template-columns: 1fr; }
    }
  `],
})
export class SessionsWorkspacePage implements OnInit {
  readonly trackById = (_: number, item: AgentDailySession) => item.id ?? '';
  private readonly route = inject(ActivatedRoute);
  private readonly sessionRepo = inject(AgentDailySessionRepository);
  private readonly authSession = inject(AuthSessionService);
  private readonly currencySvc = inject(CurrencyService);
  private readonly translate = inject(TranslateService);
  private readonly toast = inject(ToastService);
  private readonly http = inject(HttpClient);
  private readonly api = inject(ApiUrlService);
  private readonly destroyRef = inject(DestroyRef);

  readonly statusOptions = ['ALL', 'SCHEDULED', 'OPEN', 'CLOSED', 'CANCELLED'];
  readonly mode = signal<'overview' | 'calendar' | 'by-agent'>('overview');
  readonly calendarView = signal<'day' | 'week' | 'month'>('month');
  readonly statusFilter = signal('ALL');
  readonly periodFilter = signal<'ALL' | 'TODAY' | 'WEEK' | 'MONTH' | 'CUSTOM'>('ALL');
  readonly agentFilter = signal('');
  searchQuery = '';
  dateFrom = '';
  dateTo = '';
  readonly searchTerm = signal('');
  readonly isAdmin = computed(() => this.authSession.role() === 'ADMIN');

  readonly sessions = signal<AgentDailySession[]>([]);
  readonly filteredSessions = computed(() => {
    const q = this.searchTerm().trim().toLowerCase();
    const list = this.sessions();
    if (!q) return list;
    return list.filter((s) =>
      String(s.id || '').toLowerCase().includes(q)
      || String(s.agentName || '').toLowerCase().includes(q)
      || String(s.agentId || '').toLowerCase().includes(q)
      || String(s.notes || '').toLowerCase().includes(q)
      || String(s.closeNote || '').toLowerCase().includes(q),
    );
  });
  readonly summary = signal<AgentSessionsSummary>({
    total: 0, open: 0, scheduled: 0, closed: 0, cancelled: 0,
    present: 0, absent: 0, suspended: 0, autoClosed: 0,
    totalInvoices: 0, totalPayments: 0, totalReturns: 0, totalRevenue: 0,
  });
  readonly users = signal<UserOption[]>([]);
  readonly error = signal<string | null>(null);
  readonly selectedSession = signal<AgentDailySession | null>(null);

  readonly cursorDate = signal(new Date());
  readonly selectedDateKey = signal(this.toKey(new Date()));

  // Scheduling modal
  readonly showScheduleModal = signal(false);
  readonly savingSchedule = signal(false);
  readonly scheduleError = signal<string | null>(null);
  schedAgentId = '';
  schedDate = this.toKey(new Date());
  schedStart = '08:00';
  schedEnd = '12:00';
  schedNotes = '';

  readonly modeTitle = computed(() => {
    const m = this.mode();
    if (m === 'calendar') return 'sessions_ui.workspace.title_calendar';
    if (m === 'by-agent') return 'sessions_ui.workspace.title_by_agent';
    return 'sessions_ui.workspace.title_overview';
  });

  readonly weekdayLabels = computed(() => {
    const loc = this.locale();
    const base = new Date(2026, 0, 5); // Monday
    return Array.from({ length: 7 }, (_, i) => {
      const d = new Date(base);
      d.setDate(base.getDate() + i);
      return d.toLocaleDateString(loc, { weekday: 'short' });
    });
  });

  readonly cursorLabel = computed(() => {
    const d = this.cursorDate();
    const v = this.calendarView();
    const loc = this.locale();
    if (v === 'day') return d.toLocaleDateString(loc, { weekday: 'long', day: '2-digit', month: 'long', year: 'numeric' });
    if (v === 'week') {
      const start = this.startOfWeek(d);
      const end = new Date(start);
      end.setDate(start.getDate() + 6);
      return `${start.toLocaleDateString(loc, { day: '2-digit', month: 'short' })} – ${end.toLocaleDateString(loc, { day: '2-digit', month: 'short', year: 'numeric' })}`;
    }
    return d.toLocaleDateString(loc, { month: 'long', year: 'numeric' });
  });

  readonly monthCells = computed<CalendarCell[]>(() => {
    const cur = this.cursorDate();
    const year = cur.getFullYear();
    const month = cur.getMonth();
    const first = new Date(year, month, 1);
    const gridStart = this.startOfWeek(first);
    const todayKey = this.toKey(new Date());
    const map = this.sessionsByDate();
    return Array.from({ length: 42 }, (_, idx) => {
      const date = new Date(gridStart.getFullYear(), gridStart.getMonth(), gridStart.getDate() + idx);
      const key = this.toKey(date);
      return { date, key, inMonth: date.getMonth() === month, isToday: key === todayKey, sessions: map.get(key) ?? [] };
    });
  });

  readonly weekCells = computed<CalendarCell[]>(() => {
    const start = this.startOfWeek(this.cursorDate());
    const todayKey = this.toKey(new Date());
    const map = this.sessionsByDate();
    return Array.from({ length: 7 }, (_, idx) => {
      const date = new Date(start.getFullYear(), start.getMonth(), start.getDate() + idx);
      const key = this.toKey(date);
      return { date, key, inMonth: true, isToday: key === todayKey, sessions: map.get(key) ?? [] };
    });
  });

  readonly dayViewSessions = computed(() => {
    const key = this.toKey(this.cursorDate());
    return this.sessionsByDate().get(key) ?? [];
  });

  readonly selectedDaySessions = computed(() => this.sessionsByDate().get(this.selectedDateKey()) ?? []);

  readonly agentGroups = computed<AgentGroup[]>(() => {
    const map = new Map<string, AgentGroup>();
    for (const s of this.sessions()) {
      const id = s.agentId || s.agentName || 'unknown';
      if (!map.has(id)) {
        map.set(id, { agentId: id, agentName: s.agentName || id, sessionCount: 0, openCount: 0, scheduledCount: 0, invoiceCount: 0, totalRevenue: 0, sessions: [] });
      }
      const g = map.get(id)!;
      g.sessionCount++;
      if (s.status === 'OPEN') g.openCount++;
      if (s.status === 'SCHEDULED') g.scheduledCount++;
      g.invoiceCount += Number(s.salesInvoiceCount || 0);
      g.totalRevenue += Number(s.totalRevenue || 0);
      g.sessions.push(s);
    }
    return Array.from(map.values()).sort((a, b) => b.totalRevenue - a.totalRevenue);
  });

  private readonly sessionsByDate = computed(() => {
    const map = new Map<string, AgentDailySession[]>();
    for (const s of this.filteredSessions()) {
      const key = s.sessionDate || (s.openedAt ? this.toKey(new Date(s.openedAt)) : s.scheduledStart ? this.toKey(new Date(s.scheduledStart)) : '');
      if (!key) continue;
      if (!map.has(key)) map.set(key, []);
      map.get(key)!.push(s);
    }
    return map;
  });

  ngOnInit(): void {
    this.route.data.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((data) => {
      this.mode.set((data['mode'] as 'overview' | 'calendar' | 'by-agent') || 'overview');
    });
    if (this.isAdmin()) {
      this.loadUsers();
    }
    this.load();
  }

  load(): void {
    this.error.set(null);
    const filter = {
      status: this.statusFilter() === 'ALL' ? '' : this.statusFilter(),
      agentId: this.isAdmin() ? this.agentFilter() : '',
      period: this.periodFilter() === 'ALL' ? undefined : this.periodFilter(),
      dateFrom: this.periodFilter() === 'CUSTOM' ? this.dateFrom || undefined : undefined,
      dateTo: this.periodFilter() === 'CUSTOM' ? this.dateTo || undefined : undefined,
    };
    const obs$ = this.isAdmin()
      ? this.sessionRepo.getAllSessions(0, 200, filter)
      : this.sessionRepo.getHistory(0, 200, filter);

    obs$.pipe(
      catchError((err) => {
        this.error.set(err?.error?.message || 'Erreur lors du chargement des sessions');
        return of(null);
      }),
      takeUntilDestroyed(this.destroyRef),
    ).subscribe((res) => {
      if (res) {
        this.sessions.set(res.content ?? []);
        if (res.summary) this.summary.set(res.summary);
      }
    });
  }

  private loadUsers(): void {
    this.http.get<{ content?: UserOption[] }>(this.api.url('/admin/users?page=0&pageSize=100'))
      .pipe(catchError(() => of({ content: [] })), takeUntilDestroyed(this.destroyRef))
      .subscribe((res) => {
        const list = res.content ?? [];
        this.users.set(list);
        const firstAgent = list.find((u) => u.role === 'AGENT') || list[0];
        if (firstAgent && !this.schedAgentId) this.schedAgentId = firstAgent.id;
      });
  }

  setStatusFilter(st: string): void {
    this.statusFilter.set(st);
    this.load();
  }

  setPeriodFilter(period: 'ALL' | 'TODAY' | 'WEEK' | 'MONTH' | 'CUSTOM'): void {
    this.periodFilter.set(period);
    if (period !== 'CUSTOM') this.load();
  }

  applyClientFilter(): void {
    this.searchTerm.set(this.searchQuery);
  }

  setAgentFilter(agentId: string): void {
    this.agentFilter.set(agentId || '');
    this.load();
  }

  filterToAgent(agentId: string): void {
    this.agentFilter.set(agentId);
    this.mode.set('overview');
    this.load();
  }

  selectSession(s: AgentDailySession): void {
    this.selectedSession.set(s);
  }

  selectDate(key: string): void {
    this.selectedDateKey.set(key);
    this.selectedSession.set(null);
  }

  shiftCursor(delta: number): void {
    const cur = new Date(this.cursorDate());
    const v = this.calendarView();
    if (v === 'day') cur.setDate(cur.getDate() + delta);
    else if (v === 'week') cur.setDate(cur.getDate() + delta * 7);
    else cur.setMonth(cur.getMonth() + delta);
    this.cursorDate.set(cur);
    this.selectedDateKey.set(this.toKey(cur));
  }

  goToday(): void {
    const now = new Date();
    this.cursorDate.set(now);
    this.selectedDateKey.set(this.toKey(now));
  }

  openScheduleModal(): void {
    this.scheduleError.set(null);
    this.schedDate = this.selectedDateKey() || this.toKey(new Date());
    this.showScheduleModal.set(true);
  }

  submitSchedule(): void {
    if (!this.schedAgentId || !this.schedDate || !this.schedStart || !this.schedEnd) return;
    this.savingSchedule.set(true);
    this.scheduleError.set(null);
    const startIso = new Date(`${this.schedDate}T${this.schedStart}:00`).toISOString();
    const endIso = new Date(`${this.schedDate}T${this.schedEnd}:00`).toISOString();
    this.sessionRepo.scheduleSession({
      agentId: this.schedAgentId,
      scheduledStart: startIso,
      scheduledEnd: endIso,
      notes: this.schedNotes || undefined,
    }).pipe(
      catchError((err) => {
        this.scheduleError.set(err?.error?.message || 'Erreur de planification');
        return of(null);
      }),
      takeUntilDestroyed(this.destroyRef),
    ).subscribe((created) => {
      this.savingSchedule.set(false);
      if (created) {
        this.showScheduleModal.set(false);
        this.schedNotes = '';
        this.toast.success(this.translate.instant('sessions_ui.schedule.created'));
        this.load();
      }
    });
  }

  adminCancel(s: AgentDailySession): void {
    if (!s.id) return;
    this.sessionRepo.cancelSession(s.id)
      .pipe(catchError((err) => { this.error.set(err?.error?.message || 'Erreur'); return of(null); }), takeUntilDestroyed(this.destroyRef))
      .subscribe((updated) => {
        if (updated) {
          this.selectedSession.set(updated);
          this.load();
        }
      });
  }

  adminClose(s: AgentDailySession): void {
    if (!s.id) return;
    this.sessionRepo.adminCloseSession(s.id)
      .pipe(catchError((err) => { this.error.set(err?.error?.message || 'Erreur'); return of(null); }), takeUntilDestroyed(this.destroyRef))
      .subscribe((updated) => {
        if (updated) {
          this.selectedSession.set(updated);
          this.load();
        }
      });
  }

  detailRoute(sessionId?: string): string[] {
    if (!sessionId) return ['/app/sessions'];
    return this.isAdmin() ? ['/app/agent-sessions', sessionId] : ['/app/sessions', sessionId];
  }

  formatWindow(s: AgentDailySession): string {
    const start = s.openedAt || s.scheduledStart;
    const end = s.closedAt || s.scheduledEnd;
    if (!start && !end) return '—';
    return `${this.formatTime(start)} – ${this.formatTime(end)}`;
  }

  formatTime(value?: string | null): string {
    if (!value) return '—';
    return new Date(value).toLocaleTimeString(this.locale(), { hour: '2-digit', minute: '2-digit' });
  }

  formatWeekdayShort(date: Date): string {
    return date.toLocaleDateString(this.locale(), { weekday: 'short' });
  }

  money(value?: number | null): string {
    return this.currencySvc.format(value ?? 0);
  }

  private locale(): string {
    const lang = this.translate.currentLang || 'fr';
    if (lang === 'ar') return 'ar-TN';
    if (lang === 'en') return 'en-GB';
    return 'fr-FR';
  }

  private startOfWeek(d: Date): Date {
    const out = new Date(d.getFullYear(), d.getMonth(), d.getDate());
    const offset = (out.getDay() + 6) % 7;
    out.setDate(out.getDate() - offset);
    return out;
  }

  private toKey(d: Date): string {
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }
}
