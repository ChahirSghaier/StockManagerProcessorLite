import { CommonModule } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, OnInit, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { catchError, of } from 'rxjs';
import { TranslateService, TranslatePipe } from '@ngx-translate/core';
import { SmpEnumPipe } from '../../../shared/pipes/smp-enum.pipe';
import { AuthSessionService } from '../../../core/services/auth-session.service';
import { UserContextService } from '../../../core/services/user-context.service';
import { ErrorStateComponent } from '../../../shared/ui/error-state.component';
import { PageHeaderComponent } from '../../../shared/ui/page-header.component';
import { SkeletonListComponent } from '../../../shared/ui/skeleton-list.component';
import { AgentDailySessionRepository } from '../data/agent-daily-session.repository';
import { SessionIntentFactory } from '../services/session-intent.factory';
import { AgentDailySession } from '../models/agent-daily-session.model';
import { CurrencyService } from '../../../core/services/currency.service';
import { ToastService } from '../../../core/services/toast.service';
import { CashMovementService, CashMovement } from '../services/cash-movement.service';

@Component({
  selector: 'app-agent-daily-session-page',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CommonModule, FormsModule, RouterLink, TranslatePipe, SmpEnumPipe, PageHeaderComponent, ErrorStateComponent, SkeletonListComponent],
  template: `
    <app-page-header
      [eyebrow]="'pos_management.daily_session.eyebrow' | translate"
      [title]="currentSession() ? ('pos_management.daily_session.title_active' | translate) : ('pos_management.daily_session.title_inactive' | translate)"
      [description]="currentSession()
        ? ('pos_management.daily_session.description_active' | translate:{date: dateLabel()})
        : ('pos_management.daily_session.description_inactive' | translate)"
    >
      <button class="smp-action-secondary" type="button" (click)="load()">{{ 'pos_management.daily_session.refresh_btn' | translate }}</button>
    </app-page-header>

    <div class="smp-card" *ngIf="error()">
      <app-error-state [title]="'error.default_title' | translate" [description]="error() ?? ''" [retryLabel]="'error.retry_btn' | translate" (retry)="load()" />
    </div>

    <app-skeleton-list *ngIf="loading()" [rows]="2" />

    <ng-container *ngIf="!loading()">

      <!-- ═══════ PAS DE SESSION — OUVRIR ═══════ -->
      <section class="session-open-zone" *ngIf="!currentSession()">
        <div class="open-card smp-card">
          <div class="open-icon">🟢</div>
          <h2>{{ 'pos_management.daily_session.open_zone_title' | translate }}</h2>
          <p>{{ 'pos_management.daily_session.open_zone_desc' | translate }}</p>

          <div class="session-info-strip">
            <div><span>{{ 'pos_management.daily_session.agent_label' | translate }}</span><strong>{{ (session.role() ?? 'AGENT') | smpEnum:'role' }}</strong></div>
            <div><span>{{ 'pos_management.daily_session.date_label' | translate }}</span><strong>{{ dateLabel() }}</strong></div>
          </div>

          <button
            id="btn-open-session"
            class="open-btn"
            type="button"
            [disabled]="saving()"
            (click)="openSession()"
          >
            {{ saving() ? ('pos_management.daily_session.opening' | translate) : ('pos_management.daily_session.open_btn' | translate) }}
          </button>

        </div>
      </section>

      <!-- ═══════ SESSION ACTIVE ═══════ -->
      <ng-container *ngIf="currentSession() as sess">

        <!-- Bandeau statut -->
        <section class="status-banner active">
          <span class="status-dot"></span>
          <strong>{{ 'pos_management.daily_session.banner_active' | translate }}</strong>
          <span>{{ 'pos_management.daily_session.banner_since' | translate:{time: (sess.openedAt | date:'HH:mm')} }} · {{ dateLabel() }}</span>
          <div class="spacer"></div>
          <button
            id="btn-close-session"
            class="close-btn"
            type="button"
            [disabled]="saving()"
            (click)="promptClose()"
          >
            {{ saving() ? '...' : ('pos_management.daily_session.close_btn' | translate) }}
          </button>
        </section>

        <!-- KPIs session -->
        <section class="session-kpis">
          <div class="kpi-tile">
            <span>{{ 'pos_management.daily_session.kpi_sales' | translate }}</span>
            <strong>{{ number(sess.salesInvoiceCount) }}</strong>
            <a routerLink="/app/invoices/history" [queryParams]="{ focus: 'sale' }">{{ 'pos_management.daily_session.view_link' | translate }}</a>
          </div>
          <div class="kpi-tile">
            <span>{{ 'pos_management.daily_session.kpi_payments' | translate }}</span>
            <strong>{{ number(sess.paymentCount) }}</strong>
            <a routerLink="/app/invoices/history" [queryParams]="{ focus: 'pending' }">{{ 'pos_management.daily_session.view_link' | translate }}</a>
          </div>
          <div class="kpi-tile violet">
            <span>{{ 'pos_management.daily_session.kpi_collected' | translate }}</span>
            <strong>{{ money(sess.totalRevenue) }}</strong>
            <a routerLink="/app/invoices/history">{{ 'pos_management.daily_session.detail_link' | translate }}</a>
          </div>
          <div class="kpi-tile warning">
            <span>{{ 'pos_management.daily_session.kpi_returns' | translate }}</span>
            <strong>{{ number(sess.returnCount) }}</strong>
            <a routerLink="/app/invoices/returns">{{ 'pos_management.daily_session.view_link' | translate }}</a>
          </div>
        </section>

        <!-- ═══════ TRÉSORERIE ═══════ -->
        <section class="treasury-section">
          <div class="treasury-card smp-card">
            <div class="card-head">
              <span class="smp-pill">{{ 'pos_management.treasury.pill' | translate }}</span>
              <h3 class="cash-section-title">
                <img src="assets/files/caisse.svg" class="domain-icon domain-icon-sm" alt="" aria-hidden="true" />
                {{ 'pos_management.treasury.title' | translate }}
              </h3>
            </div>

            <div class="treasury-summary">
              <div class="ts-item">
                <span>{{ 'pos_management.treasury.collected' | translate }}</span>
                <strong>{{ money(sess.totalRevenue) }}</strong>
              </div>
              <div class="ts-item in">
                <span>{{ 'pos_management.treasury.cash_in' | translate }}</span>
                <strong>{{ money(cashInTotal()) }}</strong>
              </div>
              <div class="ts-item out">
                <span>{{ 'pos_management.treasury.cash_out' | translate }}</span>
                <strong>{{ money(cashOutTotal()) }}</strong>
              </div>
              <div class="ts-item net" [class.positive]="netCash() >= 0" [class.negative]="netCash() < 0">
                <span>{{ 'pos_management.treasury.net' | translate }}</span>
                <strong>{{ money(netCash()) }}</strong>
              </div>
            </div>

            <!-- Cash in/out deferred — see cash-movement.service.ts -->
            <!--
            <div class="treasury-actions">
              <button id="btn-cash-in" class="ts-btn in" type="button" (click)="openCashIn()">
                + {{ 'pos_management.treasury.cash_in_btn' | translate }}
              </button>
              <button id="btn-cash-out" class="ts-btn out" type="button" (click)="openCashOut()">
                − {{ 'pos_management.treasury.cash_out_btn' | translate }}
              </button>
            </div>
            -->

            <div class="treasury-ledger" *ngIf="movements().length">
              <table>
                <thead>
                  <tr>
                    <th scope="col">{{ 'pos_management.treasury.ledger_type' | translate }}</th>
                    <th scope="col">{{ 'pos_management.treasury.ledger_amount' | translate }}</th>
                    <th scope="col">{{ 'pos_management.treasury.ledger_reason' | translate }}</th>
                    <th scope="col">{{ 'pos_management.treasury.ledger_time' | translate }}</th>
                  </tr>
                </thead>
                <tbody>
                  <tr *ngFor="let m of movements().slice(-5).reverse(); trackBy: trackById">
                    <td><span class="movement-badge" [class.in]="m.eventType==='CASH_IN'" [class.out]="m.eventType==='CASH_OUT'">{{ m.eventType === 'CASH_IN' ? ('pos_management.treasury.badge_in' | translate) : ('pos_management.treasury.badge_out' | translate) }}</span></td>
                    <td class="amount">{{ money(m.amount) }}</td>
                    <td>{{ m.details || '—' }}</td>
                    <td>{{ m.timestamp | date:'HH:mm' }}</td>
                  </tr>
                </tbody>
              </table>
            </div>

            <p class="treasury-hint" *ngIf="!movements().length">{{ 'pos_management.treasury.empty_hint' | translate }}</p>
          </div>
        </section>

        <!-- ═══════ RACCOURCIS OPÉRATIONNELS ═══════ -->
        <section class="quick-actions">
          <h3>{{ 'pos_management.daily_session.quick_actions' | translate }}</h3>
          <div class="actions-grid">
            <a id="btn-new-sale" class="action-card primary" routerLink="/app/invoices/sale">
              <b>🛒</b>
              <span>{{ 'pos_management.daily_session.action_new_sale' | translate }}</span>
            </a>
            <a id="btn-quick-sale" class="action-card success" routerLink="/app/invoices/quick-sale">
              <b>⚡</b>
              <span>{{ 'invoices.quick_sale.title' | translate }}</span>
            </a>
            <a id="btn-new-return" class="action-card warning" routerLink="/app/invoices/returns">
              <b>↩️</b>
              <span>{{ 'pos_management.daily_session.action_process_return' | translate }}</span>
            </a>
            <a id="btn-invoice-history" class="action-card" routerLink="/app/invoices/history">
              <b>📄</b>
              <span>{{ 'pos_management.daily_session.action_my_invoices' | translate }}</span>
            </a>
            <a id="btn-stock-check" class="action-card success" routerLink="/app/products">
              <b>📦</b>
              <span>{{ 'pos_management.daily_session.action_check_stock' | translate }}</span>
            </a>
          </div>
        </section>

        <!-- Détails session -->
        <section class="session-detail smp-card">
          <div class="card-head">
            <span class="smp-pill">{{ 'pos_management.daily_session.pill_info' | translate }}</span>
            <h3>{{ 'pos_management.daily_session.section_detail' | translate }}</h3>
          </div>
          <div class="detail-grid">
            <div><span>{{ 'pos_management.daily_session.id_session' | translate }}</span><strong>{{ sess.id || '—' }}</strong></div>
            <div><span>{{ 'pos_management.daily_session.opened_at' | translate }}</span><strong>{{ sess.openedAt | date:'HH:mm:ss' }}</strong></div>
            <div><span>{{ 'pos_management.session_detail.label_date' | translate }}</span><strong>{{ sess.sessionDate }}</strong></div>
            <div><span>{{ 'pos_management.session_cash_audit.status_label' | translate }}</span><strong class="badge-open">{{ sess.status | smpEnum:'common' }}</strong></div>
          </div>
        </section>

      </ng-container>

      <!-- ═══════ MODALE CLÔTURE ═══════ -->
      <div class="modal-overlay" *ngIf="showCloseModal()" (click)="cancelClose()" role="alertdialog" aria-modal="true" aria-labelledby="close-modal-title">
        <div class="modal-box" (click)="$event.stopPropagation()">
          <h3 id="close-modal-title">{{ 'pos_management.daily_session.modal_title' | translate }}</h3>
          <p>{{ 'pos_management.daily_session.modal_desc' | translate }}</p>
          <details class="close-note-details">
            <summary>{{ 'pos_management.daily_session.modal_note_toggle' | translate }}</summary>
            <textarea
              id="close-note"
              [(ngModel)]="closeNote"
              rows="2"
              [placeholder]="'pos_management.daily_session.modal_note_ph' | translate"
            ></textarea>
          </details>
          <label>{{ 'pos_management.daily_session.declared_cash_label' | translate }}</label>
          <input id="declared-cash" class="cash-input" type="number" [(ngModel)]="declaredCash" min="0" step="0.001" [placeholder]="'pos_management.daily_session.declared_cash_ph' | translate" />
          <div class="modal-actions">
            <button type="button" class="smp-action-secondary" (click)="cancelClose()">{{ 'pos_management.daily_session.modal_cancel' | translate }}</button>
            <button type="button" class="close-confirm-btn" [disabled]="saving()" (click)="confirmClose()">
              {{ saving() ? ('pos_management.daily_session.modal_closing' | translate) : ('pos_management.daily_session.modal_confirm' | translate) }}
            </button>
          </div>
        </div>
      </div>

      <!-- ═══════ MODALE ENCAISSEMENT ═══════ -->
      <div class="modal-overlay" *ngIf="showCashInModal()" (click)="closeCashIn()" role="alertdialog" aria-modal="true" aria-labelledby="cash-in-modal-title">
        <div class="modal-box" (click)="$event.stopPropagation()">
          <h3 id="cash-in-modal-title">{{ 'pos_management.treasury.in_modal_title' | translate }}</h3>
          <p>{{ 'pos_management.treasury.in_modal_desc' | translate }}</p>
          <label>{{ 'pos_management.treasury.modal_amount' | translate }}</label>
          <input id="ci-amount" class="cash-input" type="number" [(ngModel)]="cashAmount" min="0" step="0.001" autofocus />
          <label>{{ 'pos_management.treasury.modal_reason' | translate }}</label>
          <input id="ci-reason" class="cash-input" type="text" [(ngModel)]="cashReason" [placeholder]="'pos_management.treasury.in_modal_ph' | translate" />
          <div class="modal-actions">
            <button type="button" class="smp-action-secondary" (click)="closeCashIn()">{{ 'pos_management.treasury.modal_cancel' | translate }}</button>
            <button type="button" class="ts-confirm-btn in" [disabled]="!cashAmount || cashAmount <= 0" (click)="confirmCashIn()">{{ 'pos_management.treasury.in_confirm' | translate }}</button>
          </div>
        </div>
      </div>

      <!-- ═══════ MODALE DÉCAISSEMENT ═══════ -->
      <div class="modal-overlay" *ngIf="showCashOutModal()" (click)="closeCashOut()" role="alertdialog" aria-modal="true" aria-labelledby="cash-out-modal-title">
        <div class="modal-box" (click)="$event.stopPropagation()">
          <h3 id="cash-out-modal-title">{{ 'pos_management.treasury.out_modal_title' | translate }}</h3>
          <p>{{ 'pos_management.treasury.out_modal_desc' | translate }}</p>
          <label>{{ 'pos_management.treasury.modal_amount' | translate }}</label>
          <input id="co-amount" class="cash-input" type="number" [(ngModel)]="cashAmount" min="0" step="0.001" autofocus />
          <label>{{ 'pos_management.treasury.modal_reason' | translate }}</label>
          <input id="co-reason" class="cash-input" type="text" [(ngModel)]="cashReason" [placeholder]="'pos_management.treasury.out_modal_ph' | translate" />
          <div class="modal-actions">
            <button type="button" class="smp-action-secondary" (click)="closeCashOut()">{{ 'pos_management.treasury.modal_cancel' | translate }}</button>
            <button type="button" class="ts-confirm-btn out" [disabled]="!cashAmount || cashAmount <= 0 || !cashReason" (click)="confirmCashOut()">{{ 'pos_management.treasury.out_confirm' | translate }}</button>
          </div>
        </div>
      </div>

    </ng-container>
  `,
  styles: [`
    /* ── OPEN ZONE ── */
    .session-open-zone { display:grid; place-items:center; min-height:60vh; padding:24px 0; }
    .open-card { max-width:560px; width:100%; padding:36px; text-align:center; display:grid; gap:var(--smp-space-5); }
    .open-icon { font-size:3.2rem; }
    h2 { margin:0; font-size:1.8rem; letter-spacing:-.04em; }
    .open-card p { margin:0; color:var(--smp-muted); line-height:1.6; }
    .session-info-strip { display:grid; grid-template-columns:repeat(3,1fr); gap:10px; }
    .session-info-strip div { border:1px solid var(--smp-border); border-radius:14px; padding:var(--smp-space-3); background:var(--smp-surface-soft); display:grid; gap:var(--smp-space-1); }
    .session-info-strip span { color:var(--smp-muted); font-size:.75rem; font-weight:850; }
    .open-btn { width:100%; padding:var(--smp-space-4); border:none; border-radius:18px; background:linear-gradient(135deg,var(--smp-primary),var(--smp-success)); color:#fff; font-size:var(--smp-text-md); font-weight:900; letter-spacing:.01em; cursor:pointer; transition:transform .2s,box-shadow .2s; box-shadow:0 4px 18px rgba(0,0,0,.15); }
    :host-context(html[dir="rtl"]) .open-btn { background: linear-gradient(225deg,var(--smp-primary),var(--smp-success)); }
    .open-btn:hover:not(:disabled) { transform:translateY(-2px); box-shadow:0 8px 28px rgba(0,0,0,.2); }
    .open-btn:disabled { opacity:.6; cursor:not-allowed; }
    .hint { font-size:.82rem; color:var(--smp-muted); }

    /* ── STATUS BANNER ── */
    .status-banner { display:flex; align-items:center; gap:var(--smp-space-3); padding:14px 20px; border-radius:18px; border:1px solid var(--smp-border); margin-bottom:18px; background:var(--smp-surface-raised); }
    .status-banner.active { border-color:var(--smp-success); background:var(--smp-success-soft); }
    .status-dot { width:10px; height:10px; border-radius:50%; background:var(--smp-success); animation:pulse 2s infinite; flex-shrink:0; }
    @keyframes pulse { 0%,100%{opacity:1;transform:scale(1)} 50%{opacity:.6;transform:scale(1.3)} }
    .status-banner strong { font-size:var(--smp-text-md); font-weight:900; color:var(--smp-success); }
    .status-banner span { color:var(--smp-muted); font-size:var(--smp-text-base); }
    .spacer { flex:1; }
    .close-btn { border:1px solid var(--smp-danger); border-radius:12px; padding:9px 16px; background:transparent; color:var(--smp-danger); font-weight:900; cursor:pointer; transition:background .15s; }
    .close-btn:hover:not(:disabled) { background:var(--smp-danger-soft); }
    .close-btn:disabled { opacity:.5; cursor:not-allowed; }

    /* ── SESSION KPIs ── */
    .session-kpis { display:grid; grid-template-columns:repeat(4,minmax(0,1fr)); gap:14px; margin-bottom:18px; }
    .kpi-tile { border:1px solid var(--smp-border); border-radius:18px; background:var(--smp-surface-raised); padding:18px; display:grid; gap:var(--smp-space-2); box-shadow:var(--smp-shadow-soft); }
    .kpi-tile span { color:var(--smp-muted); font-size:var(--smp-text-sm); font-weight:850; }
    .kpi-tile strong { font-size:1.7rem; letter-spacing:-.05em; font-weight:900; }
    .kpi-tile a { color:var(--smp-primary); font-weight:850; text-decoration:none; font-size:.82rem; }
    .kpi-tile.violet { border-color:var(--smp-violet); }
    .kpi-tile.violet strong { color:var(--smp-violet); }
    .kpi-tile.warning { border-color:var(--smp-warning); }
    .kpi-tile.warning strong { color:var(--smp-warning); }

    /* ── QUICK ACTIONS ── */
    .quick-actions { margin-bottom:18px; }
    .quick-actions h3 { margin:0 0 12px; font-size:1.1rem; font-weight:900; }
    .actions-grid { display:grid; grid-template-columns:repeat(4,minmax(0,1fr)); gap:var(--smp-space-3); }
    .action-card { display:flex; flex-direction:column; align-items:center; gap:10px; padding:var(--smp-space-5) var(--smp-space-3); border:2px solid var(--smp-border); border-radius:18px; background:var(--smp-surface-raised); text-decoration:none; color:var(--smp-text); font-weight:850; font-size:var(--smp-text-base); cursor:pointer; transition:all .2s; box-shadow:var(--smp-shadow-soft); }
    .action-card:hover { transform:translateY(-3px); box-shadow:0 8px 24px rgba(0,0,0,.12); }
    .action-card b { width:48px; height:48px; display:grid; place-items:center; border-radius:16px; font-size:1.5rem; background:var(--smp-surface-soft); }
    .action-card.primary { border-color:var(--smp-primary); }
    .action-card.primary b { background:var(--smp-primary-soft); }
    .action-card.warning { border-color:var(--smp-warning); }
    .action-card.warning b { background:var(--smp-warning-soft); }
    .action-card.success { border-color:var(--smp-success); }
    .action-card.success b { background:var(--smp-success-soft); }

    /* ── TRÉSORERIE ── */
    .treasury-section { margin-bottom:18px; }
    .treasury-card { padding:var(--smp-space-5); }
    .cash-section-title { display:flex; align-items:center; gap:8px; }
    .treasury-summary { display:grid; grid-template-columns:repeat(4,1fr); gap:10px; margin-bottom:14px; }
    .ts-item { border:1px solid var(--smp-border); border-radius:14px; padding:var(--smp-space-3); background:var(--smp-surface-soft); display:grid; gap:2px; }
    .ts-item span { color:var(--smp-muted); font-size:var(--smp-text-xs); font-weight:850; }
    .ts-item strong { font-size:1.2rem; letter-spacing:-.04em; font-weight:900; }
    .ts-item.in strong { color:var(--smp-success); }
    .ts-item.out strong { color:var(--smp-danger); }
    .ts-item.net.positive strong { color:var(--smp-success); }
    .ts-item.net.negative strong { color:var(--smp-danger); }
    .treasury-actions { display:flex; gap:10px; margin-bottom:14px; }
    .ts-btn { flex:1; border:none; border-radius:12px; padding:11px 16px; font-weight:900; font-size:.85rem; cursor:pointer; transition:opacity .15s; color:#fff; }
    .ts-btn:hover { opacity:.85; }
    .ts-btn.in { background:var(--smp-success); }
    .ts-btn.out { background:var(--smp-danger); }
    .treasury-ledger { overflow-x:auto; }
    .treasury-ledger table { width:100%; border-collapse:collapse; font-size:.82rem; }
    .treasury-ledger th { text-align:start; padding:8px 6px 4px; color:var(--smp-muted); font-size:.7rem; font-weight:850; border-bottom:1px solid var(--smp-border); }
    .treasury-ledger td { padding:6px; }
    .movement-badge { display:inline-block; border-radius:999px; padding:2px 8px; font-size:var(--smp-text-xs); font-weight:850; }
    .movement-badge.in { background:var(--smp-success-soft); color:var(--smp-success); }
    .movement-badge.out { background:var(--smp-danger-soft); color:var(--smp-danger); }
    .treasury-ledger .amount { font-weight:900; }
    .treasury-hint { color:var(--smp-muted); font-size:.82rem; margin:0; }
    .cash-input { border:1px solid var(--smp-border); border-radius:14px; padding:var(--smp-space-3); background:var(--smp-surface-soft); color:var(--smp-text); font-family:inherit; font-size:var(--smp-text-md); }
    .cash-input:focus { outline:none; border-color:var(--smp-primary); box-shadow:0 0 0 3px var(--smp-primary-soft); }
    .ts-confirm-btn { border:none; border-radius:12px; padding:10px 20px; font-weight:900; cursor:pointer; color:#fff; }
    .ts-confirm-btn.in { background:var(--smp-success); }
    .ts-confirm-btn.out { background:var(--smp-danger); }
    .ts-confirm-btn:disabled { opacity:.5; cursor:not-allowed; }

    /* ── SESSION DETAIL ── */
    .session-detail { margin-bottom:18px; }
    .card-head { display:grid; gap:6px; margin-bottom:14px; }
    h3 { margin:0; font-size:var(--smp-text-xl); letter-spacing:-.04em; }
    .detail-grid { display:grid; grid-template-columns:repeat(2,1fr); gap:10px; }
    .detail-grid div { border:1px solid var(--smp-border); border-radius:14px; padding:var(--smp-space-3); background:var(--smp-surface-soft); display:grid; gap:var(--smp-space-1); }
    .detail-grid span { color:var(--smp-muted); font-size:.75rem; font-weight:850; }
    .badge-open { display:inline-block; background:var(--smp-success-soft); color:var(--smp-success); border-radius:999px; padding:4px 10px; font-size:.8rem; }

    /* ── MODAL ── */
    .modal-overlay { position:fixed; inset:0; background:rgba(0,0,0,.5); backdrop-filter:blur(4px); display:grid; place-items:center; z-index:1000; padding:16px; }
    .modal-box { box-sizing:border-box; background:var(--smp-surface-raised); border:1px solid var(--smp-border); border-radius:18px; padding:18px; max-width:460px; width:min(100%, calc(100vw - 32px)); max-height:calc(100dvh - 32px); overflow-y:auto; display:grid; gap:var(--smp-space-3); box-shadow:0 20px 60px rgba(0,0,0,.3); }
    .modal-box h3 { margin:0; font-size:1.25rem; line-height:1.3; }
    .modal-box p { margin:0; color:var(--smp-muted); font-size:var(--smp-density-text-body); line-height:1.45; }
    .modal-box label { font-weight:850; font-size:var(--smp-density-text-body); color:var(--smp-muted); }
    .close-note-details summary { cursor: pointer; color: var(--smp-muted); font-weight: 850; font-size: .82rem; padding: 4px 0; }
    .close-note-details summary:hover { color: var(--smp-text); }
    .close-note-details textarea { box-sizing:border-box; width:100%; min-height:var(--smp-density-control-height); margin-top:6px; border:1px solid var(--smp-border); border-radius:10px; padding:8px 10px; background:var(--smp-surface-soft); color:var(--smp-text); font:inherit; font-size:var(--smp-density-text-body); resize:vertical; }
    .close-note-details textarea:focus { outline: none; border-color: var(--smp-primary); box-shadow: 0 0 0 3px var(--smp-primary-soft); }
    .modal-actions { display:flex; flex-wrap:wrap; gap:8px; justify-content:flex-end; }
    .close-confirm-btn { min-height:var(--smp-density-control-height); border:none; border-radius:10px; padding:8px 14px; background:var(--smp-danger); color:#fff; font-weight:900; cursor:pointer; }
    .close-confirm-btn:hover:not(:disabled) { opacity:.9; }
    .close-confirm-btn:disabled { opacity:.5; cursor:not-allowed; }
    @media(max-width:860px){.close-confirm-btn{min-height:var(--smp-density-touch-target)}}

    /* ── RESPONSIVE ── */
    @media (max-width:900px) {
      .session-kpis, .actions-grid { grid-template-columns:repeat(2,1fr); }
      .detail-grid { grid-template-columns:1fr; }
      .session-info-strip { grid-template-columns:1fr; }
    }
    @media (max-width:560px) {
      .session-kpis { grid-template-columns:1fr 1fr; }
      .actions-grid { grid-template-columns:1fr 1fr; }
      .open-card { padding:var(--smp-space-5); }
    }
  `],
})
export class AgentDailySessionPage implements OnInit {
  readonly trackByIndex = (i: number) => i;
  readonly trackById = (_: number, item: { id: string }) => item.id;
  readonly session = inject(AuthSessionService);
  readonly userContext = inject(UserContextService);
  private readonly repo = inject(AgentDailySessionRepository);
  private readonly sessionIntentFactory = inject(SessionIntentFactory);
  private readonly cashMovSvc = inject(CashMovementService);
  private readonly destroyRef = inject(DestroyRef);
  readonly currencySvc = inject(CurrencyService);
  private readonly toast = inject(ToastService);
  private readonly translate = inject(TranslateService);

  readonly error = signal<string | null>(null);
  readonly currentSession = signal<AgentDailySession | null>(null);
  readonly loading = signal(false);
  readonly saving = signal(false);
  readonly showCloseModal = signal(false);
  closeNote = '';
  declaredCash: number | null = null;

  readonly hasSession = computed(() => !!this.currentSession());

  // Trésorerie
  readonly movements = signal<CashMovement[]>([]);
  readonly showCashInModal = signal(false);
  readonly showCashOutModal = signal(false);
  cashAmount: number | null = null;
  cashReason = '';

  readonly cashInTotal = computed(() =>
    this.movements().filter((m) => m.eventType === 'CASH_IN').reduce((s, m) => s + (m.amount ?? 0), 0));
  readonly cashOutTotal = computed(() =>
    this.movements().filter((m) => m.eventType === 'CASH_OUT').reduce((s, m) => s + (m.amount ?? 0), 0));
  readonly netCash = computed(() =>
    (this.currentSession()?.totalRevenue ?? 0) + this.cashInTotal() - this.cashOutTotal());

  ngOnInit(): void {
    this.load();
  }

  load(): void {
    this.loading.set(true);
    this.error.set(null);
    this.repo.getCurrentSession()
      .pipe(catchError((err) => { this.error.set(err.status ? `Erreur ${err.status}` : 'Erreur de connexion'); return of(null); }), takeUntilDestroyed(this.destroyRef))
      .subscribe((sess) => {
        this.currentSession.set(sess);
        this.syncShellContext(sess);
        this.loading.set(false);
        if (sess) { this.loadMovements(); }
      });
  }

  private loadMovements(): void {
    this.cashMovSvc.getMovements()
      .pipe(catchError(() => of([])), takeUntilDestroyed(this.destroyRef))
      .subscribe((movements) => this.movements.set(movements));
  }

  openSession(): void {
    this.saving.set(true);
    this.error.set(null);
    this.sessionIntentFactory.open();
    this.repo.openSession({})
      .pipe(catchError((err) => { this.error.set(err.status ? `Erreur ${err.status}` : 'Erreur de connexion'); return of(null); }), takeUntilDestroyed(this.destroyRef))
      .subscribe((sess) => {
        if (sess) {
          this.currentSession.set(sess);
          this.syncShellContext(sess);
          this.loadMovements();
          this.toast.success(this.translate.instant('pos_management.daily_session.session_opened'));
        }
        this.saving.set(false);
      });
  }

  promptClose(): void {
    this.closeNote = '';
    this.declaredCash = null;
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
      .pipe(catchError((err) => { this.error.set(err.status ? `Erreur ${err.status}` : 'Erreur de connexion'); return of(null); }), takeUntilDestroyed(this.destroyRef))
      .subscribe((sess) => {
        if (sess) {
          this.currentSession.set(null);
          this.movements.set([]);
          this.syncShellContext(null);
          this.showCloseModal.set(false);
        }
        this.saving.set(false);
      });
  }

  openCashIn(): void {
    this.cashAmount = null;
    this.cashReason = '';
    this.showCashInModal.set(true);
  }

  closeCashIn(): void {
    this.showCashInModal.set(false);
  }

  confirmCashIn(): void {
    if (!this.cashAmount || this.cashAmount <= 0) return;
    this.error.set(null);
    this.cashMovSvc.recordMovement({ type: 'IN', amount: this.cashAmount, reason: this.cashReason || undefined })
      .pipe(catchError((err) => { this.error.set('Échec encaissement'); return of(null as unknown as CashMovement[]); }), takeUntilDestroyed(this.destroyRef))
      .subscribe((movements) => {
        if (movements) { this.movements.set(movements); }
        this.closeCashIn();
      });
  }

  openCashOut(): void {
    this.cashAmount = null;
    this.cashReason = '';
    this.showCashOutModal.set(true);
  }

  closeCashOut(): void {
    this.showCashOutModal.set(false);
  }

  confirmCashOut(): void {
    if (!this.cashAmount || this.cashAmount <= 0 || !this.cashReason) return;
    this.error.set(null);
    this.cashMovSvc.recordMovement({ type: 'OUT', amount: this.cashAmount, reason: this.cashReason })
      .pipe(catchError((err) => { this.error.set('Échec décaissement'); return of(null as unknown as CashMovement[]); }), takeUntilDestroyed(this.destroyRef))
      .subscribe((movements) => {
        if (movements) { this.movements.set(movements); }
        this.closeCashOut();
      });
  }

  dateLabel(): string {
    return new Date().toLocaleDateString('fr-FR', { weekday: 'long', day: '2-digit', month: 'long', year: 'numeric' });
  }

  number(value?: number): string {
    return Number(value ?? 0).toLocaleString('fr-FR', { maximumFractionDigits: 0 });
  }

  money(value?: number): string {
    return this.currencySvc.format(value);
  }

  private syncShellContext(session: AgentDailySession | null): void {
    this.userContext.updateContext({
      cash: session
        ? { status: 'OUVERTE', sessionId: session.id, registerName: 'Session jour', openedAt: session.openedAt }
        : { status: 'AUCUNE' },
      dailySales: session?.salesInvoiceCount ?? 0,
      dailyPayments: session?.paymentCount ?? 0,
    });
  }
}
