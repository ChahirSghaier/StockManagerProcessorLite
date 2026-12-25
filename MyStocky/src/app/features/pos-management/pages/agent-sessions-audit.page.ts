import { CommonModule } from '@angular/common';
import { ChangeDetectionStrategy, Component, ChangeDetectorRef, DestroyRef, OnInit, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { catchError, finalize, of } from 'rxjs';
import { TranslateService, TranslatePipe } from '@ngx-translate/core';
import { EMPTY_PAGE, PagedResponse } from '../../../core/models/paged-response.model';
import { EmptyStateComponent } from '../../../shared/ui/empty-state.component';
import { KpiCardComponent } from '../../../shared/ui/kpi-card.component';
import { PageHeaderComponent } from '../../../shared/ui/page-header.component';
import { SkeletonListComponent } from '../../../shared/ui/skeleton-list.component';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { AgentDailySessionRepository } from '../data/agent-daily-session.repository';
import { AgentDailySession, AgentDailySessionFilter } from '../models/agent-daily-session.model';
import { CurrencyService } from '../../../core/services/currency.service';
import { ErrorStateComponent } from '../../../shared/ui/error-state.component';
import { SmpButtonComponent } from '../../../shared/ui/smp-button.component';
import { SmpPaginationComponent } from '../../../shared/ui/smp-pagination.component';
import { StatusBadgeComponent } from '../../../shared/ui/status-badge.component';

@Component({
  selector: 'app-agent-sessions-audit-page',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CommonModule, FormsModule, RouterLink, TranslatePipe, PageHeaderComponent, KpiCardComponent, EmptyStateComponent, SkeletonListComponent, ErrorStateComponent, SmpButtonComponent, SmpPaginationComponent, StatusBadgeComponent],
  template: `
    <app-page-header
      [eyebrow]="'pos_management.session_audit.eyebrow' | translate"
      [title]="'pos_management.session_audit.title' | translate"
      [description]="'pos_management.session_audit.description' | translate"
    >
      <a smpButton variant="secondary" size="sm" routerLink="/app/sessions">{{ 'sessions_ui.workspace.tab_overview' | translate }}</a>
      <a smpButton variant="secondary" size="sm" routerLink="/app/sessions/by-agent">{{ 'sessions_ui.filter_extra.by_agent_link' | translate }}</a>
      <a smpButton variant="secondary" size="sm" routerLink="/app/sessions/calendar">{{ 'sessions_ui.workspace.tab_calendar' | translate }}</a>
      <button smpButton variant="secondary" size="sm" type="button" [loading]="loading()" (click)="load(0)">{{ 'pos_management.session_audit.refresh_btn' | translate }}</button>
    </app-page-header>

    <section class="kpi-row">
      <app-kpi-card [label]="'pos_management.session_audit.kpi_sessions' | translate" [value]="String(page().totalElements)" [hint]="'pos_management.session_audit.kpi_sessions_hint' | translate" trend="audit" tone="primary" />
      <app-kpi-card [label]="'pos_management.session_audit.kpi_present' | translate" [value]="String(presentCount())" [hint]="'pos_management.session_audit.kpi_present_hint' | translate" trend="presence" tone="success" />
      <app-kpi-card [label]="'pos_management.session_audit.kpi_absent' | translate" [value]="String(absentCount())" [hint]="'pos_management.session_audit.kpi_absent_hint' | translate" trend="absence" tone="warning" />
      <app-kpi-card [label]="'pos_management.session_audit.kpi_suspended' | translate" [value]="String(suspendedCount())" [hint]="'pos_management.session_audit.kpi_suspended_hint' | translate" trend="controle" tone="warning" />
      <app-kpi-card [label]="'pos_management.session_audit.kpi_open' | translate" [value]="String(openCount())" [hint]="'pos_management.session_audit.kpi_open_hint' | translate" trend="live" tone="success" />
      <app-kpi-card [label]="'pos_management.session_audit.kpi_auto_closed' | translate" [value]="String(autoClosedCount())" [hint]="'pos_management.session_audit.kpi_auto_closed_hint' | translate" trend="auto" tone="violet" />
    </section>

    <section class="smp-card filters">
      <div>
        <span class="smp-pill">{{ 'pos_management.session_audit.filter_pill' | translate }}</span>
        <h3>{{ 'pos_management.session_audit.filter_title' | translate }}</h3>
      </div>
      <label>
        <span>{{ 'pos_management.session_audit.period_label' | translate }}</span>
        <select [(ngModel)]="filter.period" name="period">
          <option value="TODAY">{{ 'pos_management.session_audit.period_today' | translate }}</option>
          <option value="WEEK">{{ 'pos_management.session_audit.period_week' | translate }}</option>
          <option value="MONTH">{{ 'pos_management.session_audit.period_month' | translate }}</option>
          <option value="YEAR">{{ 'pos_management.session_audit.period_year' | translate }}</option>
          <option value="CUSTOM">{{ 'pos_management.session_audit.period_custom' | translate }}</option>
          <option value="ALL">{{ 'pos_management.session_audit.period_all' | translate }}</option>
        </select>
      </label>
      <label>
        <span>{{ 'pos_management.session_audit.agent_label' | translate }}</span>
        <input [(ngModel)]="filter.agentId" name="agentId" [placeholder]="'pos_management.session_audit.agent_ph' | translate" (keyup.enter)="load(0)" />
      </label>
      <label>
        <span>{{ 'pos_management.session_audit.cycle_label' | translate }}</span>
        <select [(ngModel)]="filter.status" name="status">
          <option value="">{{ 'pos_management.session_audit.period_all' | translate }}</option>
          <option value="OPEN">{{ 'pos_management.session_audit.status_open' | translate }}</option>
          <option value="SCHEDULED">{{ 'sessions_ui.status.SCHEDULED' | translate }}</option>
          <option value="CLOSED">{{ 'pos_management.session_audit.status_closed' | translate }}</option>
          <option value="CANCELLED">{{ 'sessions_ui.status.CANCELLED' | translate }}</option>
        </select>
      </label>
      <label>
        <span>{{ 'pos_management.session_audit.presence_label' | translate }}</span>
        <select [(ngModel)]="filter.presenceStatus" name="presenceStatus">
          <option value="">{{ 'pos_management.session_audit.period_all' | translate }}</option>
          <option value="PRESENT">{{ 'pos_management.session_audit.presence_present' | translate }}</option>
          <option value="ABSENT">{{ 'pos_management.session_audit.presence_absent' | translate }}</option>
          <option value="SUSPENDED">{{ 'pos_management.session_audit.presence_suspended' | translate }}</option>
          <option value="DISABLED">{{ 'pos_management.session_audit.presence_disabled' | translate }}</option>
        </select>
      </label>
      <label *ngIf="filter.period === 'CUSTOM'">
        <span>{{ 'pos_management.session_audit.date_from' | translate }}</span>
        <input type="date" [(ngModel)]="filter.dateFrom" name="dateFrom" />
      </label>
      <label *ngIf="filter.period === 'CUSTOM'">
        <span>{{ 'pos_management.session_audit.date_to' | translate }}</span>
        <input type="date" [(ngModel)]="filter.dateTo" name="dateTo" />
      </label>
      <button smpButton variant="primary" size="sm" type="button" (click)="load(0)">{{ 'pos_management.session_audit.apply_btn' | translate }}</button>
    </section>

    <app-skeleton-list *ngIf="loading()" [rows]="6" />
    <app-error-state *ngIf="error()" [title]="'pos_management.session_audit.error_title' | translate" [description]="error()!" (retry)="load(0)" />

    <section class="smp-card table-card" *ngIf="!loading() && page().content.length; else empty">
      <div class="table-head">
        <div>
          <span class="smp-pill">{{ 'pos_management.session_audit.pill_sessions' | translate }}</span>
          <h3>{{ 'pos_management.session_audit.section_sessions' | translate }}</h3>
        </div>
        <small>{{ 'pos_management.session_audit.page_label' | translate:{page: page().page + 1, total: maxPage()} }}</small>
      </div>

      <div class="agent-table head">
        <span>{{ 'pos_management.session_audit.table_agent' | translate }}</span>
        <span>{{ 'pos_management.session_audit.table_date' | translate }}</span>
        <span>{{ 'pos_management.session_audit.table_period' | translate }}</span>
        <span>{{ 'pos_management.session_audit.table_invoices' | translate }}</span>
        <span>{{ 'pos_management.session_audit.table_payments' | translate }}</span>
        <span>{{ 'pos_management.session_audit.table_returns' | translate }}</span>
        <span>{{ 'pos_management.session_audit.table_amount' | translate }}</span>
        <span>{{ 'pos_management.session_audit.table_presence' | translate }}</span>
        <span>{{ 'pos_management.session_audit.table_details' | translate }}</span>
      </div>
      <article class="agent-table row" *ngFor="let session of page().content; trackBy: trackByIndex">
        <div class="agent">
          <b>{{ initials(session) }}</b>
          <div>
            <strong>{{ session.agentName || session.agentId || 'Agent' }}</strong>
            <small>{{ session.agentId || '-' }}</small>
          </div>
        </div>
        <span>{{ session.sessionDate || '-' }}</span>
        <span>{{ time(session.openedAt) }} / {{ time(session.closedAt) }}</span>
        <strong>{{ number(session.salesInvoiceCount) }}</strong>
        <strong>{{ number(session.paymentCount) }}</strong>
        <strong>{{ number(session.returnCount) }}</strong>
        <strong>{{ money(session.totalRevenue) }}</strong>
        <b class="status" [ngClass]="presenceTone(session)">{{ presenceLabel(session) }}</b>
        <div class="row-actions">
          <app-status-badge *ngIf="session.autoClosed" [label]="'sessions_ui.badges.auto_closed' | translate" tone="warning" />
          <app-status-badge *ngIf="session.cashStatus === 'SHORTAGE'" [label]="'sessions_ui.badges.variance_shortage' | translate" tone="danger" />
          <app-status-badge *ngIf="session.cashStatus === 'SURPLUS'" [label]="'sessions_ui.badges.variance_surplus' | translate" tone="warning" />
          <app-status-badge *ngIf="session.legacySnapshot" [label]="'sessions_ui.badges.legacy_partial' | translate" tone="secondary" />
          <a smpButton variant="secondary" size="sm" [routerLink]="['/app/agent-sessions', session.id]">{{ 'pos_management.session_audit.table_details' | translate }}</a>
        </div>
      </article>

      <app-smp-pagination
        *ngIf="page().totalPages > 1"
        [page]="page().page"
        [totalPages]="page().totalPages"
        [totalElements]="page().totalElements"
        [pageSize]="page().pageSize || 14"
        (pageChange)="load($event)"
      />
    </section>

    <ng-template #empty>
      <app-empty-state
        *ngIf="!loading()"
        icon="SE"
        [title]="'pos_management.session_audit.empty_title' | translate"
        [description]="'pos_management.session_audit.empty_desc' | translate"
      />
    </ng-template>
  `,
  styles: [`
    .kpi-row{display:grid;grid-template-columns:repeat(6,minmax(0,1fr));gap:14px;margin-bottom:16px}
    .filters{display:grid;grid-template-columns:1.1fr 150px 1fr 135px 145px 135px 135px auto;gap:var(--smp-space-3);align-items:end;margin-bottom:16px;padding:16px}
    .filters h3,.table-head h3{margin:7px 0 0;letter-spacing:-.04em}
    label{display:grid;gap:7px;color:var(--smp-muted);font-size:.82rem;font-weight:850}
    input,select{border:1px solid var(--smp-border);border-radius:14px;padding:11px 12px;background:var(--smp-surface-soft);color:var(--smp-text);font-weight:800;outline:0}
    .table-card{padding:var(--smp-space-4);display:grid;gap:10px}
    .table-head{display:flex;justify-content:space-between;align-items:flex-start;gap:14px}
    .table-head small,.agent small{color:var(--smp-muted)}
    .agent-table{display:grid;grid-template-columns:1.35fr 120px 150px 90px 90px 80px 130px 105px 100px;gap:10px;align-items:center}
    .head{color:var(--smp-muted);font-size:.76rem;font-weight:950;text-transform:uppercase;letter-spacing:.04em;padding:0 10px}
    .row{border:1px solid var(--smp-border);border-radius:16px;background:var(--smp-surface-soft);padding:11px 10px}
    .agent{display:grid;grid-template-columns:auto 1fr;gap:10px;align-items:center;min-width:0}
    .agent b{width:38px;height:38px;border-radius:13px;display:grid;place-items:center;background:var(--smp-role-soft,var(--smp-primary-soft));color:var(--smp-role-accent,var(--smp-primary))}
    .agent strong,.agent small{display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
    .status{justify-self:start;border-radius:999px;padding:7px 10px;font-size:.76rem;border:1px solid transparent}
    .status.present{background:var(--smp-success-soft);color:var(--smp-success)}
    .status.absent{background:var(--smp-warning-soft);color:var(--smp-warning)}
    .status.suspended{background:var(--smp-danger-soft);color:var(--smp-danger)}
    .status.disabled{background:var(--smp-surface);color:var(--smp-muted);border-color:var(--smp-border)}
    .row-actions{display:flex;align-items:center;justify-content:flex-end;gap:6px;flex-wrap:wrap}
    .pager{display:flex;justify-content:flex-end;align-items:center;gap:10px;color:var(--smp-muted);font-weight:850}
    .pager button{border:1px solid var(--smp-border);border-radius:12px;background:var(--smp-surface);color:var(--smp-text);padding:9px 12px;font-weight:850}
    .pager button:disabled{opacity:.5}
    .error{color:var(--smp-danger);font-weight:850}
    @media(max-width:1300px){.kpi-row{grid-template-columns:repeat(3,minmax(0,1fr))}.filters{grid-template-columns:repeat(2,minmax(0,1fr))}.filters>div{grid-column:1/-1}.agent-table{grid-template-columns:1fr}.head{display:none}.row{gap:8px}.row>*{justify-self:stretch}}
    @media(max-width:760px){.kpi-row,.filters{grid-template-columns:1fr}}
  `],
})
export class AgentSessionsAuditPage implements OnInit {
  readonly trackByIndex = (i: number) => i;
  protected readonly String = String;
  private readonly repository = inject(AgentDailySessionRepository);
  private readonly translate = inject(TranslateService);
  private readonly cdr = inject(ChangeDetectorRef);
  readonly currencySvc = inject(CurrencyService);
  private readonly destroyRef = inject(DestroyRef);

  readonly page = signal<PagedResponse<AgentDailySession>>(EMPTY_PAGE as PagedResponse<AgentDailySession>);
  readonly summary = signal<{ total: number; open: number; present: number; absent: number; suspended: number; autoClosed: number } | null>(null);
  readonly loading = signal(false);
  readonly error = signal<string | null>(null);
  readonly openCount = computed(() => this.summary()?.open ?? this.page().content.filter((s) => s.status === 'OPEN').length);
  readonly presentCount = computed(() => this.summary()?.present ?? this.page().content.filter((s) => this.normalizedPresence(s) === 'PRESENT').length);
  readonly absentCount = computed(() => this.summary()?.absent ?? this.page().content.filter((s) => this.normalizedPresence(s) === 'ABSENT').length);
  readonly suspendedCount = computed(() => this.summary()?.suspended ?? this.page().content.filter((s) => this.normalizedPresence(s) === 'SUSPENDED').length);
  readonly autoClosedCount = computed(() => this.summary()?.autoClosed ?? this.page().content.filter((s) => !!s.autoClosed).length);

  filter: AgentDailySessionFilter = {
    period: 'TODAY',
    status: '',
    presenceStatus: '',
    agentId: '',
    dateFrom: '',
    dateTo: '',
  };

  ngOnInit(): void {
    this.translate.onLangChange.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => this.cdr.detectChanges());
    this.load(0);
  }

  load(page: number): void {
    this.loading.set(true);
    this.error.set(null);
    this.repository.getAllSessions(Math.max(0, page), 14, this.filter)
      .pipe(
        catchError(() => {
          this.error.set(this.translate.instant('pos_management.session_audit.error_loading'));
          return of(EMPTY_PAGE as PagedResponse<AgentDailySession>);
        }),
        finalize(() => this.loading.set(false)),
      )
      .subscribe((response) => {
        const normalized: PagedResponse<AgentDailySession> = {
          ...(response as PagedResponse<AgentDailySession>),
          pageSize: response.pageSize ?? (response as { size?: number }).size ?? 14,
        };
        this.page.set(normalized);
        const s = (response as { summary?: { total: number; open: number; present: number; absent: number; suspended: number; autoClosed: number } }).summary;
        this.summary.set(s ?? null);
      });
  }

  initials(session: AgentDailySession): string {
    return (session.agentName || session.agentId || 'AG')
      .split(' ')
      .filter(Boolean)
      .slice(0, 2)
      .map((part) => part[0]?.toUpperCase())
      .join('');
  }

  number(value?: number): string {
    return Number(value ?? 0).toLocaleString(this.currencySvc.locale(), { maximumFractionDigits: 0 });
  }

  money(value?: number): string {
    return this.currencySvc.format(value);
  }

  time(value?: string | null): string {
    return value ? new Date(value).toLocaleTimeString(this.currencySvc.locale(), { hour: '2-digit', minute: '2-digit' }) : '-';
  }

  statusLabel(status?: string): string {
    const key = `pos_management.session_audit.status_${(status || '').toLowerCase()}`;
    return this.translate.instant(key);
  }

  presenceLabel(session: AgentDailySession): string {
    const presence = this.normalizedPresence(session);
    if (presence === 'PRESENT' && session.autoClosed) {
      return this.translate.instant('pos_management.session_audit.presence_auto_closed');
    }
    const key = `pos_management.session_audit.presence_${presence.toLowerCase()}`;
    return this.translate.instant(key);
  }

  presenceTone(session: AgentDailySession): Record<string, boolean> {
    const presence = this.normalizedPresence(session);
    return {
      present: presence === 'PRESENT',
      absent: presence === 'ABSENT',
      suspended: presence === 'SUSPENDED',
      disabled: presence === 'DISABLED',
    };
  }

  private normalizedPresence(session: AgentDailySession): string {
    return (session.presenceStatus || (session.status === 'OPEN' ? 'PRESENT' : 'ABSENT')).toUpperCase();
  }

  maxPage(): string {
    return String(Math.max(1, this.page().totalPages));
  }
}
