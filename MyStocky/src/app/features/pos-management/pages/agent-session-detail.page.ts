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

interface SessionDocHistoryItem {
  id: string;
  sessionId: string;
  format: 'PDF' | 'CSV';
  createdAt: string;
  summary: string;
}

@Component({
  selector: 'app-agent-session-detail-page',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CommonModule, RouterLink, TranslatePipe, PageHeaderComponent, KpiCardComponent, EmptyStateComponent, ErrorStateComponent, SkeletonListComponent, SmpEnumPipe],
  template: `
    <app-page-header class="no-print"
      [eyebrow]="'pos_management.session_detail.eyebrow' | translate"
      [title]="title()"
      [description]="'pos_management.session_detail.description' | translate"
    >
      <a class="smp-action-secondary smp-action-sm" [routerLink]="backRoute()">{{ 'pos_management.session_detail.back_btn' | translate }}</a>
      <button class="smp-action-secondary smp-action-sm" type="button" (click)="load()">{{ 'pos_management.session_detail.refresh_btn' | translate }}</button>
    </app-page-header>

    <app-skeleton-list *ngIf="loading()" [rows]="6" />
    <div class="smp-card" *ngIf="error()">
      <app-error-state [title]="'error.default_title' | translate" [description]="error() ?? ''" [retryLabel]="'error.retry_btn' | translate" (retry)="load()" />
    </div>

    <ng-container *ngIf="!loading() && detail() as data">
      <!-- Legacy partial data disclosure -->
      <section class="legacy-banner" *ngIf="data.session?.legacySnapshot" role="note">
        <strong>{{ 'pos_management.session_detail.legacy_title' | translate }}</strong>
        <p>{{ 'pos_management.session_detail.legacy_desc' | translate }}</p>
      </section>

      <!-- Closing Report Documents Bar -->
      <section class="smp-card docs-bar no-print">
        <div>
          <span class="smp-pill">{{ 'pos_management.session_detail.docs_pill' | translate }}</span>
          <h3>{{ 'pos_management.session_detail.docs_title' | translate }}</h3>
          <small>{{ 'pos_management.session_detail.docs_desc' | translate:{ id: data.session?.id || '' } }}</small>
        </div>
        <div class="docs-actions">
          <button class="smp-action-primary smp-action-sm" type="button" [disabled]="exporting()" (click)="exportReport('PDF')">
            {{ 'pos_management.session_detail.export_pdf' | translate }}
          </button>
          <button class="smp-action-secondary smp-action-sm" type="button" [disabled]="exporting()" (click)="exportReport('CSV')">
            {{ 'pos_management.session_detail.export_csv' | translate }}
          </button>
          <button class="smp-action-secondary smp-action-sm" type="button" (click)="printSession()">
            {{ 'pos_management.session_detail.print_btn' | translate }}
          </button>
        </div>
      </section>

      <p class="export-error no-print" *ngIf="exportError()" role="alert">{{ exportError() }}</p>

      <section class="kpi-row">
        <app-kpi-card
          [label]="'pos_management.session_detail.kpi_invoices' | translate"
          [value]="data.session?.legacySnapshot && data.session?.salesInvoiceCount == null ? 'N/D' : number(data.session?.salesInvoiceCount)"
          [hint]="'pos_management.session_detail.kpi_invoices_hint' | translate"
          trend="jour" tone="primary" />
        <app-kpi-card
          [label]="'pos_management.session_detail.kpi_collected' | translate"
          [value]="moneyOrNd(data.session?.totalRevenue, data.session?.legacySnapshot)"
          [hint]="'pos_management.session_detail.kpi_collected_hint' | translate"
          trend="cash" tone="success" />
        <app-kpi-card
          [label]="'pos_management.session_detail.kpi_remaining' | translate"
          [value]="moneyOrNd(data.session?.remainingToCollect, data.session?.legacySnapshot)"
          [hint]="'pos_management.session_detail.kpi_remaining_hint' | translate"
          trend="reste" tone="warning" />
        <app-kpi-card
          [label]="'pos_management.session_detail.kpi_presence' | translate"
          [value]="presenceLabel(data.session)"
          [hint]="data.session?.autoClosed ? ('pos_management.session_detail.kpi_presence_hint' | translate) : ('pos_management.session_detail.kpi_presence_hint_default' | translate)"
          trend="audit" tone="violet" />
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
          <p class="close-note" *ngIf="data.session?.closeNote">{{ 'pos_management.session_detail.note_prefix' | translate }} {{ data.session?.closeNote }}</p>
        </article>

        <article class="smp-card">
          <span class="smp-pill">{{ 'pos_management.session_detail.pill_activity' | translate }}</span>
          <h3>{{ 'pos_management.session_detail.activity_title' | translate }}</h3>
          <div class="info-grid">
            <div><span>{{ 'pos_management.session_detail.label_first_activity' | translate }}</span><strong>{{ dateTime(data.firstActivityAt) }}</strong></div>
            <div><span>{{ 'pos_management.session_detail.label_last_activity' | translate }}</span><strong>{{ dateTime(data.lastActivityAt) }}</strong></div>
            <div><span>{{ 'pos_management.session_detail.label_expected_open' | translate }}</span><strong>{{ dateTime(data.session?.expectedOpenAt) }}</strong></div>
            <div><span>{{ 'pos_management.session_detail.label_expected_close' | translate }}</span><strong>{{ dateTime(data.session?.expectedCloseAt) }}</strong></div>
            <div><span>{{ 'pos_management.session_detail.label_total_sold' | translate }}</span><strong>{{ moneyOrNd(data.session?.totalSalesAmount ?? data.totalSold, data.session?.legacySnapshot) }}</strong></div>
            <div><span>{{ 'pos_management.session_detail.label_total_collected' | translate }}</span><strong>{{ moneyOrNd(data.session?.totalRevenue ?? data.totalCollected, data.session?.legacySnapshot) }}</strong></div>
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
                <a class="row-link" *ngIf="invoice.id; else rawInv" [routerLink]="['/app/invoices/sale', invoice.id]">
                  <strong>{{ invoice.numeroFacture || invoice.id }}</strong>
                </a>
                <ng-template #rawInv><strong>{{ invoice.numeroFacture || invoice.id }}</strong></ng-template>
                <small>
                  {{ invoice.type | smpEnum:'invoice_type' }} - {{ invoice.statut | smpEnum:'invoice_status' }}
                  <ng-container *ngIf="invoice.statut === 'PAYEE' && invoice.id">
                    · <a class="inline-doc-link no-print" routerLink="/app/invoices/receipts">{{ 'pos_management.session_detail.open_receipt' | translate }}</a>
                  </ng-container>
                </small>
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

      <!-- Document Generation History for this Session -->
      <section class="smp-card doc-history-card no-print" *ngIf="docHistory().length">
        <div class="section-head">
          <div>
            <span class="smp-pill">{{ 'pos_management.session_detail.docs_history_pill' | translate }}</span>
            <h3>{{ 'pos_management.session_detail.docs_history_title' | translate }}</h3>
          </div>
          <small>{{ docHistory().length }} {{ 'pos_management.session_detail.elements_suffix' | translate }}</small>
        </div>
        <div class="mini-table">
          <div class="mini-row" *ngFor="let item of docHistory(); trackBy: trackByIndex">
            <div>
              <strong>{{ 'pos_management.session_detail.docs_title' | translate }} ({{ item.format }})</strong>
              <small>{{ item.createdAt | date:'short' }} · {{ item.summary }}</small>
            </div>
            <button class="smp-action-secondary smp-action-sm" type="button" [disabled]="exporting()" (click)="exportReport(item.format)">
              {{ item.format }}
            </button>
          </div>
        </div>
      </section>
    </ng-container>
  `,
  styles: [`
    .legacy-banner{margin-bottom:16px;padding:12px 16px;border:1px solid var(--smp-warning);border-radius:10px;background:var(--smp-warning-soft);color:var(--smp-text);display:grid;gap:4px}
    .legacy-banner strong{color:var(--smp-warning);font-weight:700}
    .legacy-banner p{margin:0;color:var(--smp-text);font-size:var(--smp-text-sm)}
    .docs-bar{margin-bottom:16px;display:flex;align-items:center;justify-content:space-between;gap:14px;flex-wrap:wrap}
    .docs-bar h3{margin:6px 0 2px}
    .docs-actions{display:flex;gap:8px;flex-wrap:wrap}
    .export-error{margin:0 0 16px;padding:10px 14px;border-radius:8px;background:var(--smp-danger-soft);color:var(--smp-danger);font-weight:600}
    .kpi-row{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:14px;margin-bottom:16px}
    .summary-grid,.columns{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:var(--smp-space-4);margin-bottom:16px}
    .smp-card{padding:16px}
    h3{margin:7px 0 12px;letter-spacing:-.02em;font-weight:700}
    p,small{color:var(--smp-muted);margin:0;line-height:1.5}
    .close-note{margin-top:10px}
    .info-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px}
    .info-grid div{border:1px solid var(--smp-border);border-radius:10px;background:var(--smp-surface-soft);padding:10px;display:grid;gap:4px}
    .info-grid span{color:var(--smp-muted);font-size:var(--smp-text-xs);font-weight:600}
    .info-grid strong{font-weight:600;font-variant-numeric:tabular-nums}
    .section-head{display:flex;justify-content:space-between;align-items:flex-start;gap:12px}
    .mini-table,.timeline{display:grid;gap:8px}
    .mini-row,.event{display:grid;grid-template-columns:1fr auto;gap:10px;align-items:center;border:1px solid var(--smp-border);border-radius:10px;background:var(--smp-surface-soft);padding:10px}
    .event{grid-template-columns:68px 1fr auto}
    .event>b{color:var(--smp-role-accent,var(--smp-primary));font-weight:700;font-variant-numeric:tabular-nums}
    .mini-row strong,.event strong{display:block;font-weight:600}
    .row-link,.inline-doc-link{color:var(--smp-primary);text-decoration:none}
    .row-link:hover,.inline-doc-link:hover{text-decoration:underline}
    .mini-row b,.event span{font-weight:700;color:var(--smp-success);font-variant-numeric:tabular-nums}
    .reconciliation-card{margin-bottom:16px}
    .recon-grid{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:14px;margin-top:12px}
    .recon-block{display:grid;gap:4px;padding:12px;border-radius:10px;background:var(--smp-surface-soft);border:1px solid var(--smp-border)}
    .recon-block .amount{font-size:var(--smp-text-lg);font-weight:700;font-variant-numeric:tabular-nums}
    .recon-block.expected .amount{color:var(--smp-primary)}
    .recon-block.declared .amount{color:var(--smp-warning)}
    .recon-block.actual .amount{color:var(--smp-info)}
    .recon-block.diff.positive .amount{color:var(--smp-success)}
    .recon-block.diff.negative .amount{color:var(--smp-danger)}
    .cash-badge{display:inline-flex;padding:4px 12px;border-radius:999px;font-size:var(--smp-text-xs);font-weight:700}
    .cash-badge.balanced{background:color-mix(in srgb,var(--smp-success) 15%,transparent);color:var(--smp-success)}
    .cash-badge.surplus{background:color-mix(in srgb,var(--smp-warning) 15%,transparent);color:var(--smp-warning)}
    .cash-badge.shortage{background:color-mix(in srgb,var(--smp-danger) 15%,transparent);color:var(--smp-danger)}
    .cash-badge.unverified{background:color-mix(in srgb,var(--smp-muted) 15%,transparent);color:var(--smp-muted)}
    .recon-breakdown{margin-top:12px;border-top:1px solid var(--smp-border);padding-top:10px}
    .recon-breakdown summary{cursor:pointer;font-weight:600;color:var(--smp-muted);margin-bottom:8px}
    .breakdown-grid{display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:10px}
    .breakdown-grid div{display:grid;gap:2px;padding:8px;border-radius:10px;background:var(--smp-surface-soft);text-align:center}
    .breakdown-grid span{font-size:var(--smp-text-xs);color:var(--smp-muted);font-weight:600}
    .recon-actions{margin-top:12px;display:flex;gap:8px}
    .doc-history-card{margin-bottom:16px}
    @media print{.no-print{display:none !important}.smp-card{border:1px solid #d0d7de;box-shadow:none}}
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
  readonly exporting = signal(false);
  readonly error = signal<string | null>(null);
  readonly exportError = signal<string | null>(null);
  readonly recon = signal<CashReconciliationDTO | null>(null);
  readonly reconLoading = signal(false);
  readonly docHistory = signal<SessionDocHistoryItem[]>([]);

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
    this.docHistory.set(this.readDocHistory(sessionId));
    this.loading.set(true);
    this.error.set(null);
    this.exportError.set(null);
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
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((detail) => {
        this.detail.set(detail);
      });
  }

  exportReport(format: 'PDF' | 'CSV'): void {
    const session = this.detail()?.session;
    const sessionId = session?.id || this.route.snapshot.paramMap.get('sessionId') || '';
    if (!sessionId || this.exporting()) return;
    this.exporting.set(true);
    this.exportError.set(null);
    this.repository.downloadSessionReport(sessionId, format).pipe(
      finalize(() => this.exporting.set(false)),
      takeUntilDestroyed(this.destroyRef),
    ).subscribe({
      next: (blob) => {
        const ext = format.toLowerCase();
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `rapport-session-${sessionId}.${ext}`;
        a.click();
        URL.revokeObjectURL(url);
        this.recordDocHistory(sessionId, format, session?.legacySnapshot ? 'Snapshot legacy (partiel)' : (session?.sessionDate || sessionId));
      },
      error: (err) => {
        this.exportError.set(err?.error?.message || this.translate.instant('pos_management.session_detail.export_error'));
      },
    });
  }

  printSession(): void {
    window.print();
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
    return Number(value ?? 0).toLocaleString(this.currencySvc.locale(), { maximumFractionDigits: 0 });
  }

  money(value?: number): string {
    return this.currencySvc.format(value);
  }

  moneyOrNd(value?: number, legacy?: boolean): string {
    if (legacy && value == null) return 'N/D';
    return this.currencySvc.format(value);
  }

  dateTime(value?: string | null): string {
    return value ? new Date(value).toLocaleString(this.currencySvc.locale(), { dateStyle: 'short', timeStyle: 'short' }) : '-';
  }

  time(value?: string | null): string {
    return value ? new Date(value).toLocaleTimeString(this.currencySvc.locale(), { hour: '2-digit', minute: '2-digit' }) : '-';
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

  private historyKey(sessionId: string): string {
    return `smp_session_docs_${sessionId}`;
  }

  private readDocHistory(sessionId: string): SessionDocHistoryItem[] {
    try {
      const raw = localStorage.getItem(this.historyKey(sessionId));
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }

  private recordDocHistory(sessionId: string, format: 'PDF' | 'CSV', summary: string): void {
    const item: SessionDocHistoryItem = {
      id: `${Date.now()}`,
      sessionId,
      format,
      createdAt: new Date().toISOString(),
      summary,
    };
    const next = [item, ...this.docHistory()].slice(0, 15);
    this.docHistory.set(next);
    try { localStorage.setItem(this.historyKey(sessionId), JSON.stringify(next)); } catch { /* ignore */ }
  }
}
