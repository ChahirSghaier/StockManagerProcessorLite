import { CommonModule } from '@angular/common';
import { ChangeDetectionStrategy, Component, ChangeDetectorRef, DestroyRef, OnInit, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { catchError, finalize, of } from 'rxjs';
import { TranslateService, TranslatePipe } from '@ngx-translate/core';
import { EmptyStateComponent } from '../../../shared/ui/empty-state.component';
import { ErrorStateComponent } from '../../../shared/ui/error-state.component';
import { KpiCardComponent } from '../../../shared/ui/kpi-card.component';
import { PageHeaderComponent } from '../../../shared/ui/page-header.component';
import { SkeletonListComponent } from '../../../shared/ui/skeleton-list.component';
import { AgentDailySessionRepository } from '../data/agent-daily-session.repository';
import { SessionIntentFactory } from '../services/session-intent.factory';
import { AgentDailySessionDetail, CashReconciliationDTO } from '../models/agent-daily-session.model';
import { CurrencyService } from '../../../core/services/currency.service';
import { AuthSessionService } from '../../../core/services/auth-session.service';
import { SmpEnumPipe } from '../../../shared/pipes/smp-enum.pipe';

@Component({
  selector: 'app-agent-session-detail-page',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CommonModule, RouterLink, TranslatePipe, PageHeaderComponent, KpiCardComponent, EmptyStateComponent, ErrorStateComponent, SkeletonListComponent, SmpEnumPipe],
  template: `
    <app-page-header
      [eyebrow]="'pos_management.session_detail.eyebrow' | translate"
      [title]="title()"
      [description]="'pos_management.session_detail.description' | translate"
    >
      <a class="smp-action-secondary" [routerLink]="backRoute()">{{ 'pos_management.session_detail.back_btn' | translate }}</a>
      <button class="smp-action-secondary" type="button" (click)="load()">{{ 'pos_management.session_detail.refresh_btn' | translate }}</button>
    </app-page-header>

    <app-skeleton-list *ngIf="loading()" [rows]="6" />
    <div class="smp-card" *ngIf="error()">
      <app-error-state [title]="'error.default_title' | translate" [description]="error() ?? ''" [retryLabel]="'error.retry_btn' | translate" (retry)="load()" />
    </div>

    <ng-container *ngIf="!loading() && detail() as data">
      <section class="kpi-row">
        <app-kpi-card [label]="'pos_management.session_detail.kpi_invoices' | translate" [value]="number(data.session?.salesInvoiceCount)" [hint]="'pos_management.session_detail.kpi_invoices_hint' | translate" trend="jour" tone="primary" />
        <app-kpi-card [label]="'pos_management.session_detail.kpi_collected' | translate" [value]="money(data.session?.totalRevenue)" [hint]="'pos_management.session_detail.kpi_collected_hint' | translate" trend="cash" tone="success" />
        <app-kpi-card [label]="'pos_management.session_detail.kpi_remaining' | translate" [value]="money(data.session?.remainingToCollect)" [hint]="'pos_management.session_detail.kpi_remaining_hint' | translate" trend="reste" tone="warning" />
        <app-kpi-card [label]="'pos_management.session_detail.kpi_presence' | translate" [value]="presenceLabel(data.session)" [hint]="data.session?.autoClosed ? ('pos_management.session_detail.kpi_presence_hint' | translate) : ('pos_management.session_detail.kpi_presence_hint_default' | translate)" trend="audit" tone="violet" />
      </section>

      <section class="summary-grid">
        <article class="smp-card">
          <span class="smp-pill">{{ 'pos_management.session_detail.pill_general' | translate }}</span>
          <h3>{{ data.session?.agentName || data.session?.agentId || 'Agent' }}</h3>
          <div class="info-grid">
            <div><span>{{ 'pos_management.session_detail.label_date' | translate }}</span><strong>{{ data.session?.sessionDate || '-' }}</strong></div>
            <div><span>{{ 'pos_management.session_detail.label_presence' | translate }}</span><strong>{{ presenceLabel(data.session) }}</strong></div>
            <div><span>{{ 'pos_management.session_detail.label_start' | translate }}</span><strong>{{ dateTime(data.session?.openedAt) }}</strong></div>
            <div><span>{{ 'pos_management.session_detail.label_end' | translate }}</span><strong>{{ dateTime(data.session?.closedAt) }}</strong></div>
            <div><span>{{ 'pos_management.session_detail.label_cycle' | translate }}</span><strong>{{ statusLabel(data.session?.status) }}</strong></div>
            <div><span>{{ 'pos_management.session_detail.label_transfers' | translate }}</span><strong>{{ number(data.session?.stockTransferCount) }}</strong></div>
            <div><span>{{ 'pos_management.session_detail.label_returns' | translate }}</span><strong>{{ number(data.session?.returnCount) }}</strong></div>
            <div><span>{{ 'pos_management.session_detail.label_auto_close' | translate }}</span><strong>{{ data.session?.autoClosed ? ('pos_management.session_detail.yes' | translate) : ('pos_management.session_detail.no' | translate) }}</strong></div>
          </div>
          <p *ngIf="data.session?.closeNote">{{ 'pos_management.session_detail.note_prefix' | translate }} {{ data.session?.closeNote }}</p>
        </article>

        <article class="smp-card">
          <span class="smp-pill">{{ 'pos_management.session_detail.pill_activity' | translate }}</span>
          <h3>{{ 'pos_management.session_detail.activity_title' | translate }}</h3>
          <div class="info-grid">
            <div><span>{{ 'pos_management.session_detail.label_first_activity' | translate }}</span><strong>{{ dateTime(data.firstActivityAt) }}</strong></div>
            <div><span>{{ 'pos_management.session_detail.label_last_activity' | translate }}</span><strong>{{ dateTime(data.lastActivityAt) }}</strong></div>
            <div><span>{{ 'pos_management.session_detail.label_expected_open' | translate }}</span><strong>{{ dateTime(data.session?.expectedOpenAt) }}</strong></div>
            <div><span>{{ 'pos_management.session_detail.label_expected_close' | translate }}</span><strong>{{ dateTime(data.session?.expectedCloseAt) }}</strong></div>
            <div><span>{{ 'pos_management.session_detail.label_total_sold' | translate }}</span><strong>{{ money(data.session?.totalSalesAmount || data.totalSold) }}</strong></div>
            <div><span>{{ 'pos_management.session_detail.label_total_collected' | translate }}</span><strong>{{ money(data.session?.totalRevenue || data.totalCollected) }}</strong></div>
          </div>
        </article>
      </section>

      <section class="smp-card reconciliation-card" *ngIf="recon() as r">
        <div class="section-head">
          <div>
            <span class="smp-pill">{{ 'pos_management.session_detail.pill_cash' | translate }}</span>
            <h3>{{ 'pos_management.session_detail.section_cash' | translate }}</h3>
          </div>
          <span class="cash-badge" [class.balanced]="r.cashStatus === 'BALANCED'" [class.surplus]="r.cashStatus === 'SURPLUS'" [class.shortage]="r.cashStatus === 'SHORTAGE'" [class.unverified]="r.cashStatus === 'UNVERIFIED'">{{ cashStatusLabel(r.cashStatus) }}</span>
        </div>
        <div class="recon-grid">
          <div class="recon-block expected">
            <strong>{{ 'pos_management.session_detail.cash_expected' | translate }}</strong>
            <span class="amount">{{ money(r.expectedCash) }}</span>
            <small>{{ 'pos_management.session_detail.cash_expected_hint' | translate }}</small>
          </div>
          <div class="recon-block declared">
            <strong>{{ 'pos_management.session_detail.cash_declared' | translate }}</strong>
            <span class="amount">{{ money(r.declaredCash) }}</span>
            <small>{{ 'pos_management.session_detail.cash_declared_hint' | translate }}</small>
          </div>
          <div class="recon-block actual">
            <strong>{{ 'pos_management.session_detail.cash_actual' | translate }}</strong>
            <span class="amount">{{ money(r.actualCash) }}</span>
            <small>{{ r.adminVerified ? ('pos_management.session_detail.cash_verified' | translate) : ('pos_management.session_detail.cash_unverified' | translate) }}</small>
          </div>
          <div class="recon-block diff" [class.positive]="r.difference > 0" [class.negative]="r.difference < 0">
            <strong>{{ 'pos_management.session_detail.cash_diff' | translate }}</strong>
            <span class="amount">{{ money(r.difference) }}</span>
            <small>{{ cashStatusLabel(r.cashStatus) }}</small>
          </div>
        </div>
        <div class="recon-breakdown" *ngIf="r.breakdown">
          <details>
            <summary>{{ 'pos_management.session_detail.cash_breakdown' | translate }}</summary>
            <div class="breakdown-grid">
              <div><span>{{ 'pos_management.session_detail.cash_opening' | translate }}</span><b>{{ money(r.breakdown.openingCash) }}</b></div>
              <div><span>{{ 'pos_management.session_detail.cash_sales' | translate }}</span><b>{{ money(r.breakdown.salesCash) }}</b></div>
              <div><span>{{ 'pos_management.session_detail.cash_refunds' | translate }}</span><b>{{ money(r.breakdown.refunds) }}</b></div>
              <div><span>{{ 'pos_management.session_detail.cash_withdrawals' | translate }}</span><b>{{ money(r.breakdown.withdrawals) }}</b></div>
              <div><span>{{ 'pos_management.session_detail.cash_deposits' | translate }}</span><b>{{ money(r.breakdown.deposits) }}</b></div>
            </div>
          </details>
        </div>
        <div class="recon-actions" *ngIf="!r.adminVerified && r.cashStatus !== 'UNVERIFIED'">
          <button class="smp-action-primary" type="button" (click)="verifyCash(r)">{{ 'pos_management.session_detail.cash_verify_btn' | translate }}</button>
        </div>
      </section>

      <section class="columns">
        <article class="smp-card list-card">
          <div class="section-head">
            <div>
              <span class="smp-pill">{{ 'pos_management.session_detail.pill_invoices' | translate }}</span>
              <h3>{{ 'pos_management.session_detail.section_invoices' | translate }}</h3>
            </div>
            <small>{{ data.invoices?.totalElements || 0 }} {{ 'pos_management.session_detail.elements_suffix' | translate }}</small>
          </div>
          <div class="mini-table" *ngIf="data.invoices?.content?.length; else noInvoices">
            <div class="mini-row" *ngFor="let invoice of data.invoices?.content; trackBy: trackByIndex">
              <div>
                <strong>{{ invoice.numeroFacture || invoice.id }}</strong>
                <small>{{ invoice.type | smpEnum:'invoice_type' }} - {{ invoice.statut | smpEnum:'invoice_status' }}</small>
              </div>
              <b>{{ money(invoice.montantTTC) }}</b>
            </div>
          </div>
          <ng-template #noInvoices><app-empty-state icon="FA" [title]="'pos_management.session_detail.empty_invoices' | translate" [description]="'pos_management.session_detail.empty_invoices_desc' | translate" /></ng-template>
        </article>

        <article class="smp-card list-card">
          <div class="section-head">
            <div>
              <span class="smp-pill">{{ 'pos_management.session_detail.pill_payments' | translate }}</span>
              <h3>{{ 'pos_management.session_detail.section_payments' | translate }}</h3>
            </div>
            <small>{{ data.payments?.totalElements || 0 }} {{ 'pos_management.session_detail.elements_suffix' | translate }}</small>
          </div>
          <div class="mini-table" *ngIf="data.payments?.content?.length; else noPayments">
            <div class="mini-row" *ngFor="let payment of data.payments?.content; trackBy: trackByIndex">
              <div>
                <strong>{{ payment.numeroFacture || payment.invoiceId }}</strong>
                <small>{{ payment.modePaiement }} - {{ dateTime(payment.datePaiement) }}</small>
              </div>
              <b>{{ money(payment.montant) }}</b>
            </div>
          </div>
          <ng-template #noPayments><app-empty-state icon="PAY" [title]="'pos_management.session_detail.empty_payments' | translate" [description]="'pos_management.session_detail.empty_payments_desc' | translate" /></ng-template>
        </article>
      </section>

      <section class="columns">
        <article class="smp-card list-card">
          <div class="section-head">
            <div>
              <span class="smp-pill">{{ 'pos_management.session_detail.pill_returns' | translate }}</span>
              <h3>{{ 'pos_management.session_detail.section_returns' | translate }}</h3>
            </div>
            <small>{{ data.returns?.totalElements || 0 }} {{ 'pos_management.session_detail.elements_suffix' | translate }}</small>
          </div>
          <div class="mini-table" *ngIf="data.returns?.content?.length; else noReturns">
            <div class="mini-row" *ngFor="let item of data.returns?.content; trackBy: trackByIndex">
              <div>
                <strong>{{ item.nomProduit || item.produitId }}</strong>
                <small>{{ item.numeroFacture }} - {{ number(item.quantite) }} {{ item.unite }}</small>
              </div>
              <b>{{ item.actif === false ? ('pos_management.session_detail.cancelled_label' | translate) : ('pos_management.session_detail.active_label' | translate) }}</b>
            </div>
          </div>
          <ng-template #noReturns><app-empty-state icon="RET" [title]="'pos_management.session_detail.empty_returns' | translate" [description]="'pos_management.session_detail.empty_returns_desc' | translate" /></ng-template>
        </article>

        <article class="smp-card list-card">
          <div class="section-head">
            <div>
              <span class="smp-pill">{{ 'pos_management.session_detail.pill_journal' | translate }}</span>
              <h3>{{ 'pos_management.session_detail.section_journal' | translate }}</h3>
            </div>
            <small>{{ data.activity?.totalElements || 0 }} {{ 'pos_management.session_detail.events_suffix' | translate }}</small>
          </div>
          <div class="timeline" *ngIf="data.activity?.content?.length; else noActivity">
            <div class="event" *ngFor="let event of data.activity?.content; trackBy: trackByIndex">
              <b>{{ time(event.timestamp) }}</b>
              <div>
                <strong>{{ event.label || event.eventType }}</strong>
                <small>{{ event.details || event.entityType || '-' }}</small>
              </div>
              <span *ngIf="event.amount">{{ money(event.amount) }}</span>
            </div>
          </div>
          <ng-template #noActivity><app-empty-state icon="LOG" [title]="'pos_management.session_detail.empty_journal' | translate" [description]="'pos_management.session_detail.empty_journal_desc' | translate" /></ng-template>
        </article>
      </section>
    </ng-container>
  `,
  styles: [`
    .kpi-row{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:14px;margin-bottom:16px}
    .summary-grid,.columns{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:var(--smp-space-4);margin-bottom:16px}
    .smp-card{padding:16px}
    h3{margin:7px 0 12px;letter-spacing:-.04em}
    p,small{color:var(--smp-muted);margin:0;line-height:1.5}
    .info-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px}
    .info-grid div{border:1px solid var(--smp-border);border-radius:14px;background:var(--smp-surface-soft);padding:10px;display:grid;gap:4px}
    .info-grid span{color:var(--smp-muted);font-size:var(--smp-text-sm);font-weight:850}
    .section-head{display:flex;justify-content:space-between;align-items:flex-start;gap:12px}
    .mini-table,.timeline{display:grid;gap:8px}
    .mini-row,.event{display:grid;grid-template-columns:1fr auto;gap:10px;align-items:center;border:1px solid var(--smp-border);border-radius:14px;background:var(--smp-surface-soft);padding:10px}
    .event{grid-template-columns:68px 1fr auto}
    .event>b{color:var(--smp-role-accent,var(--smp-primary))}
    .mini-row strong,.event strong{display:block}
    .mini-row b,.event span{font-weight:950;color:var(--smp-success)}
    .error{color:var(--smp-danger);font-weight:850}
    .reconciliation-card{margin-bottom:16px}
    .recon-grid{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:14px;margin-top:12px}
    .recon-block{display:grid;gap:4px;padding:12px;border-radius:14px;background:var(--smp-surface-soft);border:1px solid var(--smp-border)}
    .recon-block .amount{font-size:var(--smp-text-lg);font-weight:950}
    .recon-block.expected .amount{color:var(--smp-primary)}
    .recon-block.declared .amount{color:var(--smp-warning)}
    .recon-block.actual .amount{color:var(--smp-info)}
    .recon-block.diff.positive .amount{color:var(--smp-success)}
    .recon-block.diff.negative .amount{color:var(--smp-danger)}
    .cash-badge{display:inline-flex;padding:4px 12px;border-radius:100px;font-size:var(--smp-text-sm);font-weight:850}
    .cash-badge.balanced{background:color-mix(in srgb,var(--smp-success) 15%,transparent);color:var(--smp-success)}
    .cash-badge.surplus{background:color-mix(in srgb,var(--smp-warning) 15%,transparent);color:var(--smp-warning)}
    .cash-badge.shortage{background:color-mix(in srgb,var(--smp-danger) 15%,transparent);color:var(--smp-danger)}
    .cash-badge.unverified{background:color-mix(in srgb,var(--smp-muted) 15%,transparent);color:var(--smp-muted)}
    .recon-breakdown{margin-top:12px;border-top:1px solid var(--smp-border);padding-top:10px}
    .recon-breakdown summary{cursor:pointer;font-weight:850;color:var(--smp-muted);margin-bottom:8px}
    .breakdown-grid{display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:10px}
    .breakdown-grid div{display:grid;gap:2px;padding:8px;border-radius:10px;background:var(--smp-surface-soft);text-align:center}
    .breakdown-grid span{font-size:var(--smp-text-sm);color:var(--smp-muted);font-weight:850}
    .recon-actions{margin-top:12px;display:flex;gap:8px}
    @media(max-width:1000px){.kpi-row,.summary-grid,.columns{grid-template-columns:1fr}.info-grid{grid-template-columns:1fr}.event{grid-template-columns:1fr}.recon-grid,.breakdown-grid{grid-template-columns:repeat(2,minmax(0,1fr))}}
  `],
})
export class AgentSessionDetailPage implements OnInit {
  readonly trackByIndex = (i: number) => i;
  private readonly route = inject(ActivatedRoute);
  private readonly repository = inject(AgentDailySessionRepository);
  private readonly sessionIntentFactory = inject(SessionIntentFactory);
  private readonly translate = inject(TranslateService);
  private readonly authSession = inject(AuthSessionService);
  private readonly cdr = inject(ChangeDetectorRef);
  private readonly destroyRef = inject(DestroyRef);
  readonly currencySvc = inject(CurrencyService);

  readonly detail = signal<AgentDailySessionDetail | null>(null);
  readonly loading = signal(false);
  readonly error = signal<string | null>(null);
  readonly recon = signal<CashReconciliationDTO | null>(null);
  readonly reconLoading = signal(false);

  backRoute(): string {
    return this.authSession.role() === 'ADMIN' ? '/app/agent-sessions' : '/app/pos-management/daily-session';
  }

  ngOnInit(): void {
    this.translate.onLangChange.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => this.cdr.detectChanges());
    this.load();
  }

  load(): void {
    const sessionId = this.route.snapshot.paramMap.get('sessionId') || '';
    if (!sessionId) {
      this.error.set(this.translate.instant('pos_management.session_detail.error_not_found'));
      return;
    }
    this.loading.set(true);
    this.error.set(null);
    const req$ = this.authSession.role() === 'ADMIN'
      ? this.repository.getSessionDetail(sessionId, 0, 20)
      : this.repository.getAgentSessionDetail(sessionId, 0, 20);
    req$
      .pipe(
        catchError((err) => {
          this.error.set(err?.error?.message || this.translate.instant('pos_management.session_detail.error_loading'));
          return of(null);
        }),
        finalize(() => this.loading.set(false)),
      )
      .subscribe((detail) => {
        this.detail.set(detail);
      });
  }

  private loadReconciliation(): void {
    const sessionId = this.route.snapshot.paramMap.get('sessionId') || '';
    this.reconLoading.set(true);
    this.repository.getReconciliation(sessionId)
      .pipe(
        catchError(() => of(null)),
        finalize(() => this.reconLoading.set(false)),
      )
      .subscribe((r) => this.recon.set(r));
  }

  verifyCash(r: CashReconciliationDTO): void {
    const sessionId = this.route.snapshot.paramMap.get('sessionId') || '';
    this.sessionIntentFactory.verifyCash(sessionId, r as unknown as Record<string, unknown>);
    this.repository.verifyCash(sessionId, r)
      .pipe(
        catchError(() => {
          this.error.set(this.translate.instant('pos_management.session_detail.cash_verify_error'));
          return of(null);
        }),
      )
      .subscribe(() => this.loadReconciliation());
  }

  cashStatusLabel(status?: string): string {
    const key = `pos_management.session_detail.cash_status_${(status || 'UNVERIFIED').toLowerCase()}`;
    return this.translate.instant(key);
  }

  title(): string {
    const session = this.detail()?.session;
    return session
      ? this.translate.instant('pos_management.session_detail.title_format', { agent: session.agentName || session.agentId || 'agent' })
      : this.translate.instant('pos_management.session_detail.title_default');
  }

  number(value?: number): string {
    return Number(value ?? 0).toLocaleString('fr-FR', { maximumFractionDigits: 0 });
  }

  money(value?: number): string {
    return this.currencySvc.format(value);
  }

  duration(value?: number): string {
    const minutes = Number(value ?? 0);
    const hours = Math.floor(minutes / 60);
    const rest = minutes % 60;
    return hours > 0 ? `${hours}h ${rest}m` : `${rest}m`;
  }

  dateTime(value?: string | null): string {
    return value ? new Date(value).toLocaleString('fr-FR', { dateStyle: 'short', timeStyle: 'short' }) : '-';
  }

  time(value?: string | null): string {
    return value ? new Date(value).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' }) : '-';
  }

  presenceLabel(session?: AgentDailySessionDetail['session']): string {
    const presence = (session?.presenceStatus || (session?.status === 'OPEN' ? 'PRESENT' : 'ABSENT')).toUpperCase();
    if (presence === 'PRESENT' && session?.autoClosed) {
      return this.translate.instant('pos_management.session_detail.presence_auto_closed');
    }
    const key = `pos_management.session_detail.presence_${presence.toLowerCase()}`;
    if (presence === 'PRESENT' || presence === 'ABSENT' || presence === 'SUSPENDED' || presence === 'DISABLED') {
      return this.translate.instant(key);
    }
    return this.translate.instant('pos_management.session_detail.presence_unknown');
  }

  statusLabel(status?: string): string {
    const key = `pos_management.session_detail.status_${(status || '').toLowerCase()}`;
    return this.translate.instant(key);
  }
}
