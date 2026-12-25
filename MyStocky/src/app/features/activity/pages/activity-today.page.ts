import { CommonModule } from '@angular/common';
import { HttpClient, HttpParams } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, DestroyRef, OnInit, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';
import { catchError, finalize, of } from 'rxjs';
import { ApiUrlService } from '../../../core/services/api-url.service';
import { AuthSessionService } from '../../../core/services/auth-session.service';
import { CurrencyService } from '../../../core/services/currency.service';
import { EmptyStateComponent } from '../../../shared/ui/empty-state.component';
import { ErrorStateComponent } from '../../../shared/ui/error-state.component';
import { PageHeaderComponent } from '../../../shared/ui/page-header.component';
import { SkeletonListComponent } from '../../../shared/ui/skeleton-list.component';
import { routeTransition } from '../../../shared/animations/dashboard.animations';

interface ActivityActor {
  id: string;
  fullName: string;
  role: string;
}

interface ActivitySummary {
  total: number;
  sales: number;
  payments: number;
  returns: number;
  stock: number;
  purchases: number;
  sessions: number;
}

interface ActivityEntry {
  id: string;
  timestamp: string;
  type: string;
  category: string;
  reference?: string;
  entityType?: string;
  entityId?: string;
  route?: string;
  description: string;
  amount?: number | null;
  userId?: string | null;
  user?: string;
  status: string;
}

interface ActivityTodayResponse {
  scope: 'GLOBAL' | 'PERSONAL';
  date: string;
  summary: ActivitySummary;
  actors: ActivityActor[];
  content: ActivityEntry[];
  totalElements: number;
}

@Component({
  selector: 'app-activity-today-page',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    CommonModule,
    FormsModule,
    RouterLink,
    TranslatePipe,
    PageHeaderComponent,
    SkeletonListComponent,
    ErrorStateComponent,
    EmptyStateComponent,
  ],
  animations: [routeTransition],
  template: `
    <div [@routeTransition] class="activity-workspace">
      <app-page-header
        [eyebrow]="'activity_page.eyebrow' | translate"
        [title]="'activity_page.title' | translate"
        [description]="(isAdmin() ? 'activity_page.desc_admin' : 'activity_page.desc_agent') | translate"
      >
        <span class="scope-chip" [class.personal]="!isAdmin()">
          {{ (isAdmin() ? 'welcome_bar.scope_global' : 'welcome_bar.scope_personal') | translate }}
        </span>
        <a class="smp-action-secondary" routerLink="/app/dashboard">{{ 'welcome_bar.sc_dashboard' | translate }}</a>
        <a class="smp-action-secondary" *ngIf="isAdmin()" routerLink="/app/audit">{{ 'welcome_bar.sc_audit' | translate }}</a>
        <button class="smp-action-primary" type="button" (click)="load()" [disabled]="loading()">
          {{ 'dashboard.page.refresh' | translate }}
        </button>
      </app-page-header>

      <!-- Summary KPI Strip -->
      <section class="summary-strip" *ngIf="summary() as sum">
        <article class="sum-card primary">
          <span>{{ 'activity_page.sum_total' | translate }}</span>
          <strong>{{ sum.total }}</strong>
        </article>
        <article class="sum-card success">
          <span>{{ 'activity_page.sum_sales' | translate }}</span>
          <strong>{{ sum.sales }}</strong>
        </article>
        <article class="sum-card success">
          <span>{{ 'activity_page.sum_payments' | translate }}</span>
          <strong>{{ sum.payments }}</strong>
        </article>
        <article class="sum-card warning">
          <span>{{ 'activity_page.sum_returns' | translate }}</span>
          <strong>{{ sum.returns }}</strong>
        </article>
        <article class="sum-card">
          <span>{{ 'activity_page.sum_stock' | translate }}</span>
          <strong>{{ sum.stock }}</strong>
        </article>
        <article class="sum-card" *ngIf="isAdmin()">
          <span>{{ 'activity_page.sum_purchases' | translate }}</span>
          <strong>{{ sum.purchases }}</strong>
        </article>
        <article class="sum-card violet">
          <span>{{ 'activity_page.sum_sessions' | translate }}</span>
          <strong>{{ sum.sessions }}</strong>
        </article>
      </section>

      <!-- Filter Bar -->
      <section class="smp-card filters-card">
        <div class="filters-grid">
          <label class="field">
            <span>{{ 'activity_page.filter_date' | translate }}</span>
            <input type="date" [(ngModel)]="dateFilter" (change)="load()" />
          </label>
          <label class="field">
            <span>{{ 'activity_page.filter_time_from' | translate }}</span>
            <input type="time" [(ngModel)]="timeFrom" (change)="load()" />
          </label>
          <label class="field">
            <span>{{ 'activity_page.filter_time_to' | translate }}</span>
            <input type="time" [(ngModel)]="timeTo" (change)="load()" />
          </label>
          <label class="field">
            <span>{{ 'activity_page.filter_type' | translate }}</span>
            <select [(ngModel)]="typeFilter" (change)="load()">
              <option value="ALL">{{ 'activity_page.opt_all' | translate }}</option>
              <option value="SALE_INVOICE">{{ 'activity_page.type_sale' | translate }}</option>
              <option value="PAYMENT">{{ 'activity_page.type_payment' | translate }}</option>
              <option value="RETURN">{{ 'activity_page.type_return' | translate }}</option>
              <option value="STOCK">{{ 'activity_page.type_stock' | translate }}</option>
              <option value="PURCHASES" *ngIf="isAdmin()">{{ 'activity_page.type_receiving' | translate }}</option>
              <option value="SESSION">{{ 'activity_page.type_session' | translate }}</option>
            </select>
          </label>
          <label class="field">
            <span>{{ 'activity_page.filter_status' | translate }}</span>
            <select [(ngModel)]="statusFilter" (change)="load()">
              <option value="ALL">{{ 'activity_page.opt_all' | translate }}</option>
              <option value="PAYEE">{{ 'reports.page.paid' | translate }}</option>
              <option value="PARTIELLEMENT_PAYEE">{{ 'reports.page.partially_paid' | translate }}</option>
              <option value="EN_ATTENTE">{{ 'reports.page.unpaid' | translate }}</option>
              <option value="COMPLETED">{{ 'activity_page.status_completed' | translate }}</option>
              <option value="OPEN">{{ 'activity_page.status_open' | translate }}</option>
              <option value="CLOSED">{{ 'activity_page.status_closed' | translate }}</option>
              <option value="CANCELLED">{{ 'activity_page.status_cancelled' | translate }}</option>
            </select>
          </label>
          <label class="field" *ngIf="isAdmin()">
            <span>{{ 'activity_page.filter_actor' | translate }}</span>
            <select [(ngModel)]="actorFilter" (change)="load()">
              <option value="">{{ 'activity_page.opt_all_actors' | translate }}</option>
              <option *ngFor="let a of actors()" [value]="a.id">{{ a.fullName }} ({{ a.role }})</option>
            </select>
          </label>
        </div>
        <div class="filters-footer">
          <div class="quick-date-btns">
            <button type="button" class="smp-action-secondary smp-action-sm" (click)="setToday()">{{ 'activity_page.btn_today' | translate }}</button>
            <button type="button" class="smp-action-secondary smp-action-sm" (click)="showAllDates()">{{ 'activity_page.btn_all_dates' | translate }}</button>
          </div>
          <button type="button" class="smp-action-secondary smp-action-sm" (click)="resetFilters()">{{ 'activity_page.btn_reset' | translate }}</button>
        </div>
      </section>

      <app-skeleton-list *ngIf="loading()" [rows]="5" />

      <app-error-state *ngIf="error() as msg"
        [title]="'activity_page.error_title' | translate"
        [description]="msg"
        [retryLabel]="'common.retry' | translate"
        (retry)="load()"
      />

      <!-- Chronological Feed -->
      <section class="smp-card feed-card" *ngIf="!loading() && !error()">
        <header class="feed-head">
          <div>
            <h3>{{ 'activity_page.feed_title' | translate }}</h3>
            <p class="feed-sub">{{ totalLabel() }}</p>
          </div>
          <a class="smp-action-secondary smp-action-sm" *ngIf="isAdmin()" routerLink="/app/stock/audit">
            {{ 'activity_page.link_stock_movements' | translate }}
          </a>
        </header>

        <div class="timeline" *ngIf="entries().length; else emptyFeed">
          <article *ngFor="let ev of entries(); trackBy: trackById" class="timeline-row">
            <div class="tl-time">
              <strong>{{ ev.timestamp | date:'HH:mm' }}</strong>
              <small>{{ ev.timestamp | date:'dd/MM/yyyy' }}</small>
            </div>
            <div class="tl-body">
              <div class="tl-topline">
                <span [class]="'type-tag ' + categoryTone(ev.category, ev.type)">{{ ev.type }}</span>
                <span class="tl-ref" *ngIf="ev.reference">{{ ev.reference }}</span>
                <span [class]="'status-tag ' + statusTone(ev.status)">{{ ev.status }}</span>
              </div>
              <p class="tl-desc">{{ ev.description }}</p>
              <div class="tl-meta">
                <span>{{ ev.user || 'Système' }}</span>
                <span *ngIf="ev.entityType">· {{ ev.entityType }}</span>
              </div>
            </div>
            <div class="tl-side">
              <strong class="tl-amount" *ngIf="ev.amount != null" [class.negative]="ev.amount < 0">
                {{ formatMoney(ev.amount) }}
              </strong>
              <a *ngIf="ev.route" [routerLink]="ev.route" class="smp-action-secondary smp-action-sm">
                {{ 'activity_page.open_item' | translate }}
              </a>
            </div>
          </article>
        </div>

        <ng-template #emptyFeed>
          <app-empty-state
            icon="ACT"
            [title]="'activity_page.empty_title' | translate"
            [description]="'activity_page.empty_desc' | translate"
          />
        </ng-template>
      </section>
    </div>
  `,
  styles: [`
    .activity-workspace { display: grid; gap: 16px; }
    .scope-chip { display: inline-flex; align-items: center; padding: 5px 10px; border-radius: 6px; background: var(--smp-primary-soft); color: var(--smp-primary); font-size: .74rem; font-weight: 700; text-transform: uppercase; letter-spacing: .03em; }
    .scope-chip.personal { background: var(--smp-violet-soft); color: var(--smp-violet); }
    .summary-strip { display: grid; grid-template-columns: repeat(auto-fit, minmax(120px, 1fr)); gap: 10px; }
    .sum-card { padding: 12px 14px; border: 1px solid var(--smp-border); border-inline-start: 3px solid var(--smp-border); border-radius: 10px; background: var(--smp-surface); display: grid; gap: 4px; }
    .sum-card.primary { border-inline-start-color: var(--smp-primary); }
    .sum-card.success { border-inline-start-color: var(--smp-success); }
    .sum-card.warning { border-inline-start-color: var(--smp-warning); }
    .sum-card.violet { border-inline-start-color: var(--smp-violet); }
    .sum-card span { font-size: var(--smp-text-xs); color: var(--smp-muted); font-weight: 600; }
    .sum-card strong { font-size: 1.35rem; font-weight: 700; font-variant-numeric: tabular-nums; }
    .filters-card { padding: 14px 16px; display: grid; gap: 12px; }
    .filters-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(150px, 1fr)); gap: 10px; }
    .field { display: grid; gap: 4px; }
    .field span { font-size: var(--smp-text-xs); color: var(--smp-muted); font-weight: 600; }
    .field input, .field select { min-height: 38px; border: 1px solid var(--smp-border); border-radius: 8px; background: var(--smp-surface-soft); color: var(--smp-text); padding: 6px 10px; font-size: .85rem; }
    .filters-footer { display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 8px; padding-top: 8px; border-top: 1px solid var(--smp-border); }
    .quick-date-btns { display: flex; gap: 8px; flex-wrap: wrap; }
    .feed-card { padding: 16px; display: grid; gap: 14px; }
    .feed-head { display: flex; justify-content: space-between; align-items: flex-start; gap: 12px; flex-wrap: wrap; }
    .feed-head h3 { margin: 0; font-size: 1.05rem; font-weight: 700; }
    .feed-sub { margin: 2px 0 0; color: var(--smp-muted); font-size: var(--smp-text-xs); }
    .timeline { display: grid; gap: 8px; }
    .timeline-row { display: grid; grid-template-columns: 92px 1fr auto; gap: 14px; align-items: center; padding: 12px 14px; border: 1px solid var(--smp-border); border-radius: 10px; background: var(--smp-surface-soft); transition: border-color .15s, background .15s; }
    .timeline-row:hover { border-color: var(--smp-primary); background: var(--smp-surface); }
    .tl-time { display: grid; gap: 2px; font-variant-numeric: tabular-nums; border-inline-end: 1px solid var(--smp-border); padding-inline-end: 12px; }
    .tl-time strong { font-size: .95rem; font-weight: 700; }
    .tl-time small { font-size: .72rem; color: var(--smp-muted); }
    .tl-body { display: grid; gap: 4px; min-width: 0; }
    .tl-topline { display: flex; align-items: center; flex-wrap: wrap; gap: 6px; }
    .type-tag, .status-tag { display: inline-flex; padding: 2px 7px; border-radius: 6px; font-size: .69rem; font-weight: 700; text-transform: uppercase; letter-spacing: .02em; background: var(--smp-surface-raised); color: var(--smp-text); }
    .type-tag.success { background: var(--smp-success-soft); color: var(--smp-success); }
    .type-tag.primary { background: var(--smp-primary-soft); color: var(--smp-primary); }
    .type-tag.warning { background: var(--smp-warning-soft); color: var(--smp-warning); }
    .type-tag.violet { background: var(--smp-violet-soft); color: var(--smp-violet); }
    .type-tag.danger { background: var(--smp-danger-soft); color: var(--smp-danger); }
    .status-tag.ok { background: var(--smp-success-soft); color: var(--smp-success); }
    .status-tag.warn { background: var(--smp-warning-soft); color: var(--smp-warning); }
    .status-tag.bad { background: var(--smp-danger-soft); color: var(--smp-danger); }
    .tl-ref { font-size: .75rem; font-weight: 600; color: var(--smp-muted); font-variant-numeric: tabular-nums; }
    .tl-desc { margin: 0; font-size: .88rem; font-weight: 600; color: var(--smp-text); overflow-wrap: anywhere; }
    .tl-meta { display: flex; gap: 6px; font-size: .76rem; color: var(--smp-muted); }
    .tl-side { display: grid; justify-items: end; gap: 6px; }
    .tl-amount { font-size: .92rem; font-weight: 700; font-variant-numeric: tabular-nums; color: var(--smp-text); }
    .tl-amount.negative { color: var(--smp-danger); }
    @media (max-width: 760px) {
      .timeline-row { grid-template-columns: 1fr; gap: 10px; }
      .tl-time { border-inline-end: none; border-bottom: 1px solid var(--smp-border); padding-inline-end: 0; padding-bottom: 6px; display: flex; align-items: baseline; gap: 8px; }
      .tl-side { display: flex; justify-content: space-between; align-items: center; }
    }
  `],
})
export class ActivityTodayPage implements OnInit {
  private readonly http = inject(HttpClient);
  private readonly api = inject(ApiUrlService);
  private readonly authSession = inject(AuthSessionService);
  private readonly currencySvc = inject(CurrencyService);
  private readonly translate = inject(TranslateService);
  private readonly destroyRef = inject(DestroyRef);

  readonly trackById = (_i: number, e: ActivityEntry) => e.id;
  readonly isAdmin = computed(() => (this.authSession.role() ?? 'ADMIN') === 'ADMIN');

  readonly loading = signal(false);
  readonly error = signal<string | null>(null);
  readonly entries = signal<ActivityEntry[]>([]);
  readonly summary = signal<ActivitySummary | null>(null);
  readonly actors = signal<ActivityActor[]>([]);
  readonly totalElements = signal(0);

  dateFilter = new Date().toISOString().slice(0, 10);
  timeFrom = '';
  timeTo = '';
  typeFilter = 'ALL';
  statusFilter = 'ALL';
  actorFilter = '';

  readonly totalLabel = computed(() => {
    const scopeText = this.dateFilter === 'ALL'
      ? this.translate.instant('activity_page.all_dates_label')
      : this.dateFilter;
    return `${this.totalElements()} ${this.translate.instant('activity_page.events_unit')} · ${scopeText}`;
  });

  ngOnInit(): void {
    this.load();
  }

  load(): void {
    this.loading.set(true);
    this.error.set(null);
    let params = new HttpParams().set('date', this.dateFilter || 'ALL').set('pageSize', '100');
    if (this.timeFrom) params = params.set('timeFrom', this.timeFrom);
    if (this.timeTo) params = params.set('timeTo', this.timeTo);
    if (this.typeFilter && this.typeFilter !== 'ALL') params = params.set('type', this.typeFilter);
    if (this.statusFilter && this.statusFilter !== 'ALL') params = params.set('status', this.statusFilter);
    if (this.isAdmin() && this.actorFilter) params = params.set('userId', this.actorFilter);

    this.http.get<ActivityTodayResponse>(this.api.url('/activity/today'), { params })
      .pipe(
        catchError((err) => {
          this.error.set(err?.error?.message || this.translate.instant('activity_page.error_load'));
          return of(null);
        }),
        finalize(() => this.loading.set(false)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((res) => {
        if (!res) return;
        this.entries.set(res.content ?? []);
        this.summary.set(res.summary ?? null);
        this.actors.set(res.actors ?? []);
        this.totalElements.set(res.totalElements ?? res.content?.length ?? 0);
      });
  }

  setToday(): void {
    this.dateFilter = new Date().toISOString().slice(0, 10);
    this.load();
  }

  showAllDates(): void {
    this.dateFilter = 'ALL';
    this.load();
  }

  resetFilters(): void {
    this.dateFilter = new Date().toISOString().slice(0, 10);
    this.timeFrom = '';
    this.timeTo = '';
    this.typeFilter = 'ALL';
    this.statusFilter = 'ALL';
    this.actorFilter = '';
    this.load();
  }

  formatMoney(v: number): string {
    return this.currencySvc.format(v);
  }

  categoryTone(category: string, type: string): string {
    const t = String(type || '').toUpperCase();
    if (t === 'RETURN') return 'danger';
    if (t === 'PAYMENT' || t === 'SALE_INVOICE') return 'success';
    if (category === 'PURCHASES') return 'warning';
    if (category === 'STOCK') return 'primary';
    if (category === 'SESSION') return 'violet';
    return 'primary';
  }

  statusTone(status: string): string {
    const s = String(status || '').toUpperCase();
    if (s.includes('CANCEL') || s.includes('DENIED') || s.includes('FAIL')) return 'bad';
    if (s.includes('ATTENTE') || s.includes('PARTIEL')) return 'warn';
    if (s.includes('PAYEE') || s.includes('PAID') || s.includes('COMPLET') || s.includes('OPEN')) return 'ok';
    return '';
  }
}
