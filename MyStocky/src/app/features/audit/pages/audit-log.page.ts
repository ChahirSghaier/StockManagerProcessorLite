import { CommonModule } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, OnInit, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';
import { catchError, finalize, of } from 'rxjs';
import { AuditActor, AuditListFilter, AuditLog, AuditSummary } from '../../../core/models/audit.model';
import { AuditRepository } from '../../../core/repositories/audit.repository';
import { SmpDetailPanelComponent } from '../../../design-system/smp-detail-panel.component';
import { EmptyStateComponent } from '../../../shared/ui/empty-state.component';
import { ErrorStateComponent } from '../../../shared/ui/error-state.component';
import { PageHeaderComponent } from '../../../shared/ui/page-header.component';
import { SkeletonListComponent } from '../../../shared/ui/skeleton-list.component';
import { SmpButtonComponent } from '../../../shared/ui/smp-button.component';
import { SmpPaginationComponent } from '../../../shared/ui/smp-pagination.component';
import { StatusBadgeComponent, StatusTone } from '../../../shared/ui/status-badge.component';
import { routeTransition } from '../../../shared/animations/dashboard.animations';

@Component({
  selector: 'app-audit-log-page',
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
    SmpDetailPanelComponent,
    SmpButtonComponent,
    SmpPaginationComponent,
    StatusBadgeComponent,
  ],
  animations: [routeTransition],
  template: `
    <div [@routeTransition] class="audit-workspace">
      <app-page-header
        [eyebrow]="'audit_page.eyebrow' | translate"
        [title]="'audit_page.title' | translate"
        [description]="'audit_page.desc' | translate"
      >
        <app-status-badge label="ADMIN" tone="danger" />
        <a smpButton variant="secondary" size="sm" routerLink="/app/activity">{{ 'welcome_bar.sc_activity' | translate }}</a>
        <a smpButton variant="secondary" size="sm" routerLink="/app/stock/audit">{{ 'activity_page.link_stock_movements' | translate }}</a>
        <button smpButton variant="secondary" size="sm" type="button" [disabled]="exporting()" (click)="export('CSV')">CSV</button>
        <button smpButton variant="primary" size="sm" type="button" [disabled]="exporting()" [loading]="exporting()" (click)="export('PDF')">PDF</button>
      </app-page-header>

      <!-- Register Distinction Banner -->
      <div class="register-note" role="note">
        <strong>Registre de contrôle (ADMIN) :</strong>
        <span>
          trace les événements système, accès refusés et modifications d'entités. Distinct de
          <a routerLink="/app/activity">l'Activité du jour</a> (opérations commerciales courantes) et des
          <a routerLink="/app/stock/audit">Mouvements de stock</a> (variations de quantités).
        </span>
      </div>

      <!-- Audit Summary KPIs -->
      <section class="summary-strip" *ngIf="summary() as sum">
        <article class="sum-card primary">
          <span>{{ 'audit_page.sum_total' | translate }}</span>
          <strong>{{ sum.total }}</strong>
        </article>
        <article class="sum-card violet">
          <span>{{ 'audit_page.sum_security' | translate }}</span>
          <strong>{{ sum.securityCount }}</strong>
        </article>
        <article class="sum-card success">
          <span>{{ 'audit_page.sum_business' | translate }}</span>
          <strong>{{ sum.businessCount }}</strong>
        </article>
        <article class="sum-card">
          <span>{{ 'audit_page.sum_stock' | translate }}</span>
          <strong>{{ sum.stockCount }}</strong>
        </article>
        <article class="sum-card danger">
          <span>{{ 'audit_page.sum_denied' | translate }}</span>
          <strong>{{ sum.deniedCount }}</strong>
        </article>
        <article class="sum-card warning">
          <span>{{ 'audit_page.sum_partial' | translate }}</span>
          <strong>{{ sum.partialCount }}</strong>
        </article>
      </section>

      <!-- Filters -->
      <section class="smp-card filters-card">
        <div class="filters-grid">
          <label class="field">
            <span>{{ 'reports.page.from' | translate }}</span>
            <input type="date" [(ngModel)]="filter.dateDebut" (change)="load()" />
          </label>
          <label class="field">
            <span>{{ 'reports.page.to' | translate }}</span>
            <input type="date" [(ngModel)]="filter.dateFin" (change)="load()" />
          </label>
          <label class="field">
            <span>{{ 'audit_page.filter_category' | translate }}</span>
            <select [(ngModel)]="filter.category" (change)="load()">
              <option value="ALL">{{ 'activity_page.opt_all' | translate }}</option>
              <option value="SECURITY">SECURITY</option>
              <option value="BUSINESS">BUSINESS</option>
              <option value="STOCK">STOCK</option>
              <option value="SYSTEM">SYSTEM</option>
            </select>
          </label>
          <label class="field">
            <span>{{ 'audit_page.filter_entity' | translate }}</span>
            <select [(ngModel)]="filter.entityType" (change)="load()">
              <option value="ALL">{{ 'activity_page.opt_all' | translate }}</option>
              <option value="AUTH">AUTH</option>
              <option value="FACTURE">FACTURE</option>
              <option value="SESSION">SESSION</option>
              <option value="PURCHASE_ORDER">PURCHASE_ORDER</option>
              <option value="PRODUIT">PRODUIT</option>
              <option value="ROUTE">ROUTE</option>
              <option value="API">API</option>
            </select>
          </label>
          <label class="field">
            <span>Opération</span>
            <select [(ngModel)]="filter.action" (change)="load(0)">
              <option value="">{{ 'activity_page.opt_all' | translate }}</option>
              <option value="LOGIN">LOGIN</option>
              <option value="ACCESS_DENIED">ACCESS_DENIED</option>
              <option value="INVOICE_CREATED">INVOICE_CREATED</option>
              <option value="PAYMENT_RECORDED">PAYMENT_RECORDED</option>
              <option value="SESSION_CLOSED">SESSION_CLOSED</option>
              <option value="STOCK_ADJUSTED">STOCK_ADJUSTED</option>
              <option value="PRODUCT_UPDATED">PRODUCT_UPDATED</option>
            </select>
          </label>
          <label class="field">
            <span>{{ 'audit_page.filter_result' | translate }}</span>
            <select [(ngModel)]="filter.result" (change)="load(0)">
              <option value="ALL">{{ 'activity_page.opt_all' | translate }}</option>
              <option value="SUCCESS">SUCCESS</option>
              <option value="DENIED">DENIED</option>
              <option value="FAILURE">FAILURE</option>
            </select>
          </label>
          <label class="field">
            <span>{{ 'audit_page.filter_user' | translate }}</span>
            <select [(ngModel)]="filter.userId" (change)="load(0)">
              <option value="">{{ 'activity_page.opt_all_actors' | translate }}</option>
              <option *ngFor="let a of actors()" [value]="a.id">{{ a.fullName }} ({{ a.role }})</option>
            </select>
          </label>
          <label class="field search-field">
            <span>{{ 'audit_page.filter_search' | translate }}</span>
            <input type="search" [(ngModel)]="filter.q" [placeholder]="'audit_page.search_ph' | translate" (keyup.enter)="load(0)" />
          </label>
        </div>
        <div class="filters-footer">
          <span class="scope-note">{{ 'audit_page.integrity_note' | translate }}</span>
          <div class="filter-btns">
            <button smpButton variant="secondary" size="sm" type="button" (click)="resetFilters()">{{ 'activity_page.btn_reset' | translate }}</button>
            <button smpButton variant="primary" size="sm" type="button" (click)="load(0)">{{ 'audit_page.btn_apply' | translate }}</button>
          </div>
        </div>
      </section>

      <app-skeleton-list *ngIf="loading()" [rows]="5" />

      <app-error-state *ngIf="error() as msg"
        [title]="'audit_page.error_title' | translate"
        [description]="msg"
        [retryLabel]="'common.retry' | translate"
        (retry)="load()"
      />

      <!-- Audit Control Table -->
      <section class="smp-card table-card" *ngIf="!loading() && !error()">
        <header class="table-head">
          <div>
            <h3>{{ 'audit_page.table_title' | translate }}</h3>
            <p class="table-sub">{{ rows().length }} / {{ summary()?.filtered ?? rows().length }} {{ 'audit_page.events_unit' | translate }}</p>
          </div>
        </header>

        <div class="table-wrap" *ngIf="rows().length; else emptyAudit">
          <table class="audit-table">
            <thead>
              <tr>
                <th>{{ 'audit_page.col_id' | translate }}</th>
                <th>{{ 'audit_page.col_date' | translate }}</th>
                <th>{{ 'audit_page.col_user' | translate }}</th>
                <th>{{ 'audit_page.col_action' | translate }}</th>
                <th>{{ 'audit_page.col_category' | translate }}</th>
                <th>{{ 'audit_page.col_entity' | translate }}</th>
                <th>{{ 'audit_page.col_result' | translate }}</th>
                <th>{{ 'audit_page.col_details' | translate }}</th>
              </tr>
            </thead>
            <tbody>
              <tr *ngFor="let row of rows(); trackBy: trackById"
                  class="audit-row"
                  [class.denied-row]="(row.result || row.status) === 'DENIED'"
                  (click)="selectRow(row)">
                <td class="mono nowrap">{{ row.id }}</td>
                <td class="nowrap">{{ row.timestamp | date:'dd/MM/yy HH:mm' }}</td>
                <td>
                  <strong>{{ row.user || row.userId || '—' }}</strong>
                  <small class="role-sub" *ngIf="row.role">{{ row.role }}</small>
                </td>
                <td class="mono">{{ row.action }}</td>
                <td>
                  <span [class]="'cat-tag ' + categoryTone(row.category)">{{ row.category || 'BUSINESS' }}</span>
                </td>
                <td>
                  <span>{{ row.entityType || row.entity || '—' }}</span>
                  <small class="ref-sub" *ngIf="row.reference && row.reference !== '—'">{{ row.reference }}</small>
                </td>
                <td>
                  <app-status-badge [label]="row.result || row.status || 'SUCCESS'" [tone]="resultBadgeTone(row.result || row.status)" />
                </td>
                <td class="details-cell">
                  <span>{{ row.details || '—' }}</span>
                  <span class="partial-flag" *ngIf="row.partial">{{ 'audit_page.partial_badge' | translate }}</span>
                </td>
              </tr>
            </tbody>
          </table>
        </div>

        <app-smp-pagination
          *ngIf="totalPages() > 1"
          [page]="filter.page || 0"
          [totalPages]="totalPages()"
          [totalElements]="totalElements()"
          [pageSize]="filter.pageSize || 25"
          (pageChange)="load($event)"
        />

        <ng-template #emptyAudit>
          <app-empty-state
            icon="AUD"
            [title]="'audit_page.empty_title' | translate"
            [description]="'audit_page.empty_desc' | translate"
          />
        </ng-template>
      </section>

      <!-- Detail Drawer -->
      <app-smp-detail-panel
        [open]="!!selectedRow()"
        [eyebrow]="'audit_page.detail_eyebrow' | translate"
        [title]="selectedRow()?.action || ''"
        [subtitle]="selectedRow()?.id || ''"
        width="540px"
        (close)="selectedRow.set(null)"
      >
        <div class="detail-content" *ngIf="selectedRow() as ev">
          <div class="partial-notice" *ngIf="ev.partial">
            <strong>{{ 'audit_page.partial_badge' | translate }}</strong>
            <span>{{ 'audit_page.partial_explain' | translate }}</span>
          </div>

          <dl class="detail-dl">
            <div><dt>{{ 'audit_page.col_date' | translate }}</dt><dd>{{ ev.timestamp | date:'medium' }}</dd></div>
            <div><dt>{{ 'audit_page.col_user' | translate }}</dt><dd>{{ ev.user || ev.userId || '—' }} ({{ ev.role || '—' }})</dd></div>
            <div><dt>{{ 'audit_page.col_category' | translate }}</dt><dd><span [class]="'cat-tag ' + categoryTone(ev.category)">{{ ev.category || 'BUSINESS' }}</span></dd></div>
            <div><dt>{{ 'audit_page.col_result' | translate }}</dt><dd><span [class]="'res-tag ' + resultTone(ev.result || ev.status)">{{ ev.result || ev.status || 'SUCCESS' }}</span></dd></div>
            <div><dt>{{ 'audit_page.col_entity' | translate }}</dt><dd>{{ ev.entityType || ev.entity || '—' }} · {{ ev.entityId || '—' }}</dd></div>
            <div><dt>{{ 'audit_page.detail_ref' | translate }}</dt><dd class="mono">{{ ev.reference || '—' }}</dd></div>
            <div><dt>{{ 'audit_page.detail_source' | translate }}</dt><dd class="mono">{{ ev.source || 'audit_log' }}</dd></div>
          </dl>

          <div class="detail-block">
            <h4>{{ 'audit_page.col_details' | translate }}</h4>
            <p>{{ ev.details || '—' }}</p>
          </div>

          <div class="detail-block" *ngIf="ev.changes?.length; else noChanges">
            <h4>{{ 'audit_page.detail_changes' | translate }}</h4>
            <table class="changes-table">
              <thead>
                <tr>
                  <th>{{ 'audit_page.chg_field' | translate }}</th>
                  <th>{{ 'audit_page.chg_before' | translate }}</th>
                  <th>{{ 'audit_page.chg_after' | translate }}</th>
                </tr>
              </thead>
              <tbody>
                <tr *ngFor="let c of ev.changes">
                  <td class="mono">{{ c.field }}</td>
                  <td class="before-val">{{ c.before ?? '—' }}</td>
                  <td class="after-val">{{ c.after ?? '—' }}</td>
                </tr>
              </tbody>
            </table>
          </div>
          <ng-template #noChanges>
            <p class="no-changes">{{ 'audit_page.no_changes' | translate }}</p>
          </ng-template>
        </div>

        <div panelFooter class="drawer-footer">
          <button smpButton variant="secondary" type="button" (click)="selectedRow.set(null)">
            {{ 'common.close' | translate }}
          </button>
        </div>
      </app-smp-detail-panel>
    </div>
  `,
  styles: [`
    .audit-workspace { display: grid; gap: 16px; }
    .register-note { display: flex; flex-wrap: wrap; gap: 6px; padding: 10px 14px; border-radius: 10px; background: var(--smp-surface-soft); border: 1px solid var(--smp-border); border-inline-start: 3px solid var(--smp-primary); font-size: 0.82rem; color: var(--smp-text-secondary); }
    .register-note strong { color: var(--smp-text); }
    .register-note a { color: var(--smp-primary); font-weight: 700; text-decoration: none; }
    .register-note a:hover { text-decoration: underline; }
    .summary-strip { display: grid; grid-template-columns: repeat(auto-fit, minmax(125px, 1fr)); gap: 10px; }
    .sum-card { padding: 12px 14px; border: 1px solid var(--smp-border); border-inline-start: 3px solid var(--smp-border); border-radius: 10px; background: var(--smp-surface); display: grid; gap: 4px; }
    .sum-card.primary { border-inline-start-color: var(--smp-primary); }
    .sum-card.violet { border-inline-start-color: var(--smp-violet); }
    .sum-card.success { border-inline-start-color: var(--smp-success); }
    .sum-card.warning { border-inline-start-color: var(--smp-warning); }
    .sum-card.danger { border-inline-start-color: var(--smp-danger); }
    .sum-card span { font-size: var(--smp-text-xs); color: var(--smp-muted); font-weight: 600; }
    .sum-card strong { font-size: 1.35rem; font-weight: 700; font-variant-numeric: tabular-nums; }
    .filters-card { padding: 14px 16px; display: grid; gap: 12px; }
    .filters-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(150px, 1fr)); gap: 10px; }
    .field { display: grid; gap: 4px; }
    .search-field { grid-column: span 2; }
    .field span { font-size: var(--smp-text-xs); color: var(--smp-muted); font-weight: 600; }
    .field input, .field select { min-height: 38px; border: 1px solid var(--smp-border); border-radius: 8px; background: var(--smp-surface-soft); color: var(--smp-text); padding: 6px 10px; font-size: .85rem; }
    .filters-footer { display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 10px; padding-top: 8px; border-top: 1px solid var(--smp-border); }
    .scope-note { font-size: var(--smp-text-xs); color: var(--smp-muted); }
    .filter-btns { display: flex; gap: 8px; }
    .table-card { padding: 16px; display: grid; gap: 12px; }
    .table-head h3 { margin: 0; font-size: 1.05rem; font-weight: 700; }
    .table-sub { margin: 2px 0 0; font-size: var(--smp-text-xs); color: var(--smp-muted); }
    .table-wrap { overflow-x: auto; border: 1px solid var(--smp-border); border-radius: 10px; }
    .audit-table { width: 100%; border-collapse: collapse; font-size: .83rem; }
    .audit-table th { text-align: start; padding: 10px 12px; font-size: .72rem; font-weight: 700; color: var(--smp-muted); text-transform: uppercase; letter-spacing: .03em; background: var(--smp-surface-soft); border-bottom: 1px solid var(--smp-border); white-space: nowrap; }
    .audit-table td { padding: 10px 12px; border-bottom: 1px solid var(--smp-border); vertical-align: top; }
    .audit-table tbody tr:last-child td { border-bottom: none; }
    .audit-row { cursor: pointer; transition: background .12s; }
    .audit-row:hover { background: var(--smp-surface-soft); }
    .audit-row.denied-row { background: color-mix(in srgb, var(--smp-danger-soft) 55%, transparent); }
    .mono { font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace; font-size: .78rem; }
    .nowrap { white-space: nowrap; }
    .role-sub, .ref-sub { display: block; font-size: .72rem; color: var(--smp-muted); }
    .cat-tag, .res-tag { display: inline-flex; padding: 2px 7px; border-radius: 6px; font-size: .68rem; font-weight: 700; text-transform: uppercase; letter-spacing: .02em; }
    .cat-tag.security { background: var(--smp-violet-soft); color: var(--smp-violet); }
    .cat-tag.business { background: var(--smp-primary-soft); color: var(--smp-primary); }
    .cat-tag.stock { background: var(--smp-warning-soft); color: var(--smp-warning); }
    .cat-tag.system { background: var(--smp-surface-raised); color: var(--smp-muted); }
    .res-tag.ok { background: var(--smp-success-soft); color: var(--smp-success); }
    .res-tag.denied { background: var(--smp-danger-soft); color: var(--smp-danger); }
    .res-tag.fail { background: var(--smp-warning-soft); color: var(--smp-warning); }
    .details-cell { max-width: 300px; overflow-wrap: anywhere; }
    .partial-flag { display: inline-block; margin-inline-start: 6px; padding: 1px 6px; border-radius: 4px; background: var(--smp-warning-soft); color: var(--smp-warning); font-size: .68rem; font-weight: 700; }
    .detail-content { display: grid; gap: 16px; }
    .partial-notice { display: grid; gap: 4px; padding: 10px 12px; border-radius: 8px; background: var(--smp-warning-soft); color: var(--smp-warning); font-size: .82rem; }
    .detail-dl { margin: 0; display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px; padding: 12px; border-radius: 10px; background: var(--smp-surface-soft); border: 1px solid var(--smp-border); }
    .detail-dl dt { font-size: .72rem; color: var(--smp-muted); font-weight: 600; }
    .detail-dl dd { margin: 2px 0 0; font-size: .84rem; font-weight: 600; overflow-wrap: anywhere; }
    .detail-block { display: grid; gap: 8px; }
    .detail-block h4 { margin: 0; font-size: .82rem; font-weight: 700; text-transform: uppercase; color: var(--smp-muted); letter-spacing: .03em; }
    .detail-block p { margin: 0; font-size: .88rem; line-height: 1.45; }
    .changes-table { width: 100%; border-collapse: collapse; font-size: .82rem; border: 1px solid var(--smp-border); border-radius: 8px; overflow: hidden; }
    .changes-table th, .changes-table td { padding: 8px 10px; text-align: start; border-bottom: 1px solid var(--smp-border); }
    .changes-table th { background: var(--smp-surface-soft); font-size: .72rem; color: var(--smp-muted); text-transform: uppercase; }
    .before-val { color: var(--smp-danger); }
    .after-val { color: var(--smp-success); font-weight: 600; }
    .no-changes { margin: 0; font-size: .82rem; color: var(--smp-muted); font-style: italic; }
    .drawer-footer { display: flex; justify-content: flex-end; }
    @media (max-width: 760px) {
      .search-field { grid-column: auto; }
      .detail-dl { grid-template-columns: 1fr; }
    }
  `],
})
export class AuditLogPage implements OnInit {
  private readonly repo = inject(AuditRepository);
  private readonly translate = inject(TranslateService);
  private readonly destroyRef = inject(DestroyRef);

  readonly trackById = (i: number, r: AuditLog) => r.id || String(i);

  readonly loading = signal(false);
  readonly exporting = signal(false);
  readonly error = signal<string | null>(null);
  readonly rows = signal<AuditLog[]>([]);
  readonly summary = signal<AuditSummary | null>(null);
  readonly actors = signal<AuditActor[]>([]);
  readonly selectedRow = signal<AuditLog | null>(null);
  readonly totalPages = signal(1);
  readonly totalElements = signal(0);

  filter: AuditListFilter = {
    dateDebut: '',
    dateFin: '',
    category: 'ALL',
    entityType: 'ALL',
    action: '',
    result: 'ALL',
    userId: '',
    q: '',
    page: 0,
    pageSize: 25,
  };

  ngOnInit(): void {
    this.load(0);
  }

  load(page?: number): void {
    if (typeof page === 'number') this.filter.page = Math.max(0, page);
    this.loading.set(true);
    this.error.set(null);
    const params: AuditListFilter = {
      ...this.filter,
      category: this.filter.category === 'ALL' ? '' : this.filter.category,
      entityType: this.filter.entityType === 'ALL' ? '' : this.filter.entityType,
      result: this.filter.result === 'ALL' ? '' : this.filter.result,
    };
    this.repo.list(params)
      .pipe(
        catchError((err) => {
          this.error.set(err?.error?.message || this.translate.instant('audit_page.error_load'));
          return of(null);
        }),
        finalize(() => this.loading.set(false)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((res) => {
        if (!res) return;
        this.rows.set(res.content ?? []);
        this.totalPages.set(Math.max(1, res.totalPages ?? 1));
        this.totalElements.set(res.totalElements ?? (res.content?.length ?? 0));
        this.summary.set(res.summary ?? null);
        this.actors.set(res.actors ?? []);
      });
  }

  resetFilters(): void {
    this.filter = {
      dateDebut: '',
      dateFin: '',
      category: 'ALL',
      entityType: 'ALL',
      action: '',
      result: 'ALL',
      userId: '',
      q: '',
      page: 0,
      pageSize: 25,
    };
    this.load(0);
  }

  selectRow(row: AuditLog): void {
    this.selectedRow.set(row);
  }

  export(format: 'PDF' | 'CSV'): void {
    if (this.exporting()) return;
    this.exporting.set(true);
    const params: AuditListFilter = {
      dateDebut: this.filter.dateDebut,
      dateFin: this.filter.dateFin,
      action: this.filter.q,
    };
    this.repo.export(params, format)
      .pipe(
        catchError((err) => {
          this.error.set(err?.error?.message || this.translate.instant('reports.error_download'));
          return of(null);
        }),
        finalize(() => this.exporting.set(false)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((blob) => {
        if (!blob) return;
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `journal-audit.${format.toLowerCase()}`;
        a.click();
        URL.revokeObjectURL(url);
      });
  }

  categoryTone(cat?: string): string {
    const c = String(cat || 'BUSINESS').toUpperCase();
    if (c === 'SECURITY') return 'security';
    if (c === 'STOCK') return 'stock';
    if (c === 'SYSTEM') return 'system';
    return 'business';
  }

  resultTone(res?: string): string {
    const r = String(res || 'SUCCESS').toUpperCase();
    if (r === 'DENIED') return 'denied';
    if (r === 'FAILURE' || r === 'ERROR') return 'fail';
    return 'ok';
  }

  resultBadgeTone(res?: string): StatusTone {
    const r = String(res || 'SUCCESS').toUpperCase();
    if (r === 'DENIED') return 'danger';
    if (r === 'FAILURE' || r === 'ERROR') return 'warning';
    return 'success';
  }
}
