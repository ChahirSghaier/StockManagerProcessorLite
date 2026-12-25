import { CommonModule } from '@angular/common';
import { ChangeDetectionStrategy, Component, EventEmitter, Input, Output } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { TranslatePipe } from '@ngx-translate/core';
import { InvoiceTransactionState } from '../../features/invoices/models/invoice.model';
import { NumericPadComponent } from './numeric-pad.component';
import { SmpButtonComponent } from './smp-button.component';
import { MoneyDecimal } from '../../core/utils/money-decimal';

type PaymentAmount = number | string | MoneyDecimal | null;

export type PaymentMode = 'ESPECES' | 'TICKET_RESTAURANT' | 'CARTE_BANCAIRE' | 'CHEQUE' | 'VIREMENT' | 'TRAITE' | 'MOBILE_MONEY' | 'AUTRE';

@Component({
  selector: 'app-payment-summary',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CommonModule, FormsModule, TranslatePipe, NumericPadComponent, SmpButtonComponent],
  template: `
    <aside class="ps-panel smp-card" [class.compact-commercial]="compactCommercialSummary" [class.ps-paid]="transactionState === 'paid'" [class.ps-partial]="transactionState === 'partial'" [class.ps-failed]="transactionState === 'failed'">

      <ng-container [ngSwitch]="transactionState">

        <ng-container *ngSwitchCase="'creating'">
          <div class="ps-state ps-state-creating">
            <div class="ps-spinner"></div>
            <strong>{{ 'invoices.sale_page.state_creating' | translate }}</strong>
            <span>{{ 'invoices.sale_page.state_creating_desc' | translate }}</span>
          </div>
        </ng-container>

        <ng-container *ngSwitchCase="'paying'">
          <div class="ps-state ps-state-paying">
            <div class="ps-spinner"></div>
            <strong>{{ 'invoices.sale_page.state_paying' | translate }}</strong>
            <span>{{ 'invoices.sale_page.state_paying_desc' | translate }}</span>
          </div>
        </ng-container>

        <ng-container *ngSwitchCase="'paid'">
          <div class="ps-state ps-state-paid">
            <div class="ps-checkmark">✓</div>
            <strong>{{ 'invoices.sale_page.state_paid' | translate }}</strong>
            <div class="ps-state-grid">
              <span>{{ 'invoices.detail_page.kpi_total' | translate }}</span>
              <strong>{{ formatMoney(totalAmount) }}</strong>
              <span>{{ 'invoices.detail_page.kpi_paid' | translate }}</span>
              <strong>{{ formatMoney(paidAmount) }}</strong>
              <span>{{ 'invoices.detail_page.kpi_remaining' | translate }}</span>
              <strong>{{ formatMoney(remaining) }}</strong>
            </div>
            <span class="ps-receipt-status" *ngIf="receiptStatus === 'printing'">{{ 'receipt.status.printing' | translate }}</span>
            <span class="ps-receipt-status ps-receipt-ok" *ngIf="receiptStatus === 'printed'">{{ 'receipt.status.printed' | translate }}</span>
            <span class="ps-receipt-status ps-receipt-ko" *ngIf="receiptStatus === 'failed'">{{ 'receipt.status.failed' | translate }}</span>
            <button smpButton variant="secondary" class="ps-state-action" type="button" (click)="downloadReceipt.emit()">{{ 'invoices.sale_page.pdf_receipt' | translate }}</button>
            <button smpButton variant="primary" class="ps-state-action" type="button" (click)="newSale.emit()">{{ 'invoices.sale_page.new_sale' | translate }}</button>
          </div>
        </ng-container>

        <ng-container *ngSwitchCase="'pending'">
          <div class="ps-state ps-state-pending">
            <strong>{{ 'invoices.sale_page.state_pending' | translate }}</strong>
            <span>{{ 'invoices.sale_page.state_pending_desc' | translate }}</span>
            <div class="ps-state-grid">
              <span>{{ 'invoices.detail_page.kpi_total' | translate }}</span>
              <strong>{{ formatMoney(totalAmount) }}</strong>
              <ng-container *ngIf="remiseAmount != null && remiseAmount > 0">
                <span>{{ 'invoices.detail_page.global_discount' | translate }}</span>
                <strong>-{{ formatMoney(remiseAmount) }}</strong>
              </ng-container>
              <span>{{ 'invoices.detail_page.net_to_collect' | translate }}</span>
              <strong>{{ formatMoney(totalAfterRemise) }}</strong>
              <span>{{ 'invoices.detail_page.kpi_paid' | translate }}</span>
              <strong>{{ formatMoney(paidAmount) }}</strong>
              <span>{{ 'invoices.detail_page.kpi_remaining' | translate }}</span>
              <strong>{{ formatMoney(remaining) }}</strong>
            </div>
            <button smpButton variant="primary" class="ps-state-action" type="button" (click)="viewInvoice.emit()">
              {{ 'invoices.sale_page.state_view_invoice' | translate }}
            </button>
            <button smpButton variant="secondary" class="ps-state-action" type="button" (click)="newSale.emit()">
              {{ 'invoices.sale_page.new_sale' | translate }}
            </button>
          </div>
        </ng-container>

        <ng-container *ngSwitchCase="'partial'">
          <div class="ps-state ps-state-partial">
            <span class="ps-pill partial">{{ 'invoices.sale_page.partial_badge' | translate }}</span>
            <strong>{{ 'invoices.sale_page.state_partial' | translate }}</strong>
            <div class="ps-state-grid">
              <span>{{ 'invoices.detail_page.kpi_total' | translate }}</span>
              <strong>{{ formatMoney(totalAmount) }}</strong>
              <span>{{ 'invoices.detail_page.kpi_paid' | translate }}</span>
              <strong>{{ formatMoney(paidAmount) }}</strong>
              <span>{{ 'invoices.sale_page.remaining' | translate }}</span>
              <strong>{{ formatMoney(remaining) }}</strong>
            </div>
            <button smpButton variant="primary" class="ps-state-action" type="button" (click)="continuePayment.emit()">{{ 'invoices.sale_page.collect_rest' | translate }}</button>
            <button smpButton variant="secondary" class="ps-state-action" type="button" (click)="downloadReceipt.emit()">{{ 'invoices.sale_page.pdf_receipt' | translate }}</button>
          </div>
        </ng-container>

        <ng-container *ngSwitchCase="'failed'">
          <div class="ps-state ps-state-failed">
            <div class="ps-warn-icon">⚠</div>
            <strong>{{ 'invoices.sale_page.state_failed' | translate }}</strong>
            <span>{{ 'invoices.sale_page.state_failed_desc' | translate }}</span>
            <button smpButton variant="primary" class="ps-state-action" type="button" (click)="pay.emit()">{{ 'invoices.sale_page.state_retry' | translate }}</button>
            <button smpButton variant="secondary" class="ps-state-action" type="button" (click)="viewInvoice.emit()">{{ 'invoices.sale_page.state_view_invoice' | translate }}</button>
          </div>
        </ng-container>

        <ng-container *ngSwitchDefault>
          <ng-container *ngIf="compactCommercialSummary; else legacySummary">
            <div class="ps-compact-head">
              <span class="smp-pill">{{ 'invoices.sale_page.pay_pill' | translate }}</span>
              <small class="tabular">{{ lineCount }} {{ 'invoices.sale_page.line_footer' | translate }}</small>
            </div>

            <div class="ps-summary-card">
              <div class="ps-sum-row">
                <span>{{ 'invoices.sale_page.workspace.gross_subtotal' | translate }}</span>
                <strong class="tabular">{{ formatMoney(grossSubtotal ?? totalAmount) }}</strong>
              </div>

              <div class="ps-sum-row ps-sum-discount-edit" *ngIf="remiseEnabled">
                <label for="ps-remise-input">{{ 'invoices.sale_page.remise_label' | translate }}</label>
                <div class="ps-remise-inline">
                  <input
                    id="ps-remise-input"
                    type="number"
                    min="0"
                    [max]="amountLimit(grossSubtotal ?? totalAmount)"
                    step="0.001"
                    [value]="remiseAmount"
                    (input)="onRemiseInput($event)"
                    [placeholder]="'invoices.sale_page.remise_placeholder' | translate"
                  />
                  <button
                    type="button"
                    class="ps-remise-clear-sm"
                    *ngIf="remiseAmount != null && remiseAmount > 0"
                    (click)="clearRemise.emit()"
                    [disabled]="loading"
                    [attr.aria-label]="'invoices.sale_page.remise_clear' | translate"
                  >×</button>
                </div>
              </div>

              <div class="ps-sum-row ps-sum-discount-ro" *ngIf="!remiseEnabled && remiseAmount != null && remiseAmount > 0">
                <span>{{ 'invoices.sale_page.remise_label' | translate }}</span>
                <strong class="tabular">-{{ formatMoney(remiseAmount) }}</strong>
              </div>

              <div class="ps-net-hero">
                <span>{{ 'invoices.detail_page.net_to_collect' | translate }}</span>
                <strong class="tabular">{{ formatMoney(totalAfterRemise ?? totalAmount) }}</strong>
              </div>

              <div class="ps-paid-split">
                <div>
                  <span>{{ 'invoices.detail_page.kpi_paid' | translate }}</span>
                  <strong class="tabular">{{ formatMoney(paidAmount) }}</strong>
                </div>
                <div>
                  <span>{{ 'invoices.detail_page.kpi_remaining' | translate }}</span>
                  <strong class="tabular" [class.due-accent]="!isNonPositive(balanceBeforePayment)">{{ formatMoney(balanceBeforePayment) }}</strong>
                </div>
              </div>
            </div>
          </ng-container>

          <ng-template #legacySummary>
            <div class="ps-head">
              <span class="smp-pill">{{ 'invoices.sale_page.pay_pill' | translate }}</span>
              <strong class="ps-total">{{ formatMoney(totalAmount) }}</strong>
              <small>{{ lineCount }} {{ 'invoices.sale_page.line_footer' | translate }}</small>
            </div>

            <div class="ps-remise" *ngIf="remiseEnabled">
              <label>
                <span>{{ 'invoices.sale_page.remise_label' | translate }}</span>
                <div class="ps-remise-input">
                  <input type="number" min="0" [max]="amountLimit(totalAmount)" step="0.001" [value]="remiseAmount" (input)="onRemiseInput($event)" [placeholder]="'invoices.sale_page.remise_placeholder' | translate" />
                  <button type="button" class="ps-remise-clear" *ngIf="remiseAmount != null && remiseAmount > 0" (click)="clearRemise.emit()" [disabled]="loading">×</button>
                </div>
              </label>
              <div class="ps-remise-total">
                <span>{{ 'invoices.sale_page.amount_to_collect' | translate }}</span>
                <strong>{{ formatMoney(totalAfterRemise) }}</strong>
              </div>
            </div>

            <dl class="ps-balance-overview" [attr.aria-label]="'invoices.sale_page.pay_pill' | translate">
              <div>
                <dt>{{ 'invoices.detail_page.kpi_total' | translate }}</dt>
                <dd>{{ formatMoney(totalAmount) }}</dd>
              </div>
              <div>
                <dt>{{ 'invoices.detail_page.kpi_paid' | translate }}</dt>
                <dd>{{ formatMoney(paidAmount) }}</dd>
              </div>
              <div>
                <dt>{{ 'invoices.detail_page.kpi_remaining' | translate }}</dt>
                <dd>{{ formatMoney(balanceBeforePayment) }}</dd>
              </div>
            </dl>
          </ng-template>

          <div class="ps-modes" [class.compact]="compactCommercialSummary" [attr.aria-label]="'invoices.sale_page.pay_pill' | translate">
            <button
              *ngFor="let mode of modeList; trackBy: trackByValue"
              type="button"
              [class.active]="paymentMode === mode.value"
              (click)="paymentModeChange.emit(mode.value)"
              [disabled]="loading"
            >
              <b>{{ mode.short }}</b>
              <span>{{ mode.key | translate }}</span>
            </button>
          </div>

          <div class="ps-flow cash" *ngIf="paymentMode === 'ESPECES'">
            <label>
              <span>{{ 'invoices.sale_page.amount_received' | translate }}</span>
              <input #receivedInput type="number" min="0" step="0.001" [value]="exactReceivedAmount?.toString() ?? receivedAmount" (input)="onReceivedInput($event)" />
            </label>
            <app-numeric-pad
              mode="MONEY"
              [contextLabel]="'invoices.sale_page.amount_received' | translate"
              [value]="receivedAmount"
              [displayValue]="exactReceivedAmount ? formatExactPaymentAmount() : (currencySvc?.formatRaw?.(receivedAmount) ?? receivedAmount.toString())"
              [unit]="currencySvc?.symbol?.() ?? currency ?? ''"
              [locale]="currencySvc?.locale?.() ?? 'fr-FR-u-nu-latn'"
              [maxFractionDigits]="currencySvc?.decimals?.() ?? 6"
              [disabled]="loading || exactReceivedAmount !== null"
              (valueChange)="onPadValueChange($event)"
            />
          </div>

          <div class="ps-flow ticket" *ngIf="paymentMode === 'TICKET_RESTAURANT'">
            <div>
              <span class="smp-pill">{{ 'invoices.sale_page.ticket_pill' | translate }}</span>
              <p>{{ 'invoices.sale_page.ticket_desc' | translate }}</p>
            </div>
            <div class="ps-ticket-denoms">
              <button *ngFor="let value of ticketDenominations; trackBy: trackByIndex" type="button" [class.active]="selectedTicketValue === value" (click)="onTicketValue(value)">
                {{ formatMoney(value) }}
              </button>
            </div>
            <div class="ps-ticket-form">
              <label>
                <span>{{ 'invoices.sale_page.ticket_count' | translate }}</span>
                <input type="number" min="1" step="1" [value]="ticketQuantity" (input)="onTicketQty($event)" />
              </label>
              <label>
                <span>{{ 'invoices.sale_page.ticket_ids' | translate }}</span>
                <input type="text" [value]="ticketIdentifiers" (input)="onTicketIds($event)" [placeholder]="'invoices.sale_page.ticket_ids_ph' | translate" />
              </label>
            </div>
            <div class="ps-ticket-total">
              <span>{{ 'invoices.sale_page.ticket_total' | translate }}</span>
              <strong>{{ formatMoney(ticketTotal) }}</strong>
            </div>
          </div>

          <label *ngIf="requiresReference" class="ps-ref">
            <span>{{ 'invoices.sale_page.ref_required' | translate }}</span>
            <input type="text" [value]="paymentReference" (input)="onRefInput($event)" [placeholder]="'invoices.sale_page.ref_ph' | translate" />
          </label>

          <div class="ps-grid">
            <div>
              <span>{{ 'invoices.sale_page.amount_received' | translate }}</span>
              <strong>{{ formatReceivedAmount() }}</strong>
            </div>
            <div>
              <span>{{ 'invoices.sale_page.amount_imputed' | translate }}</span>
              <strong>{{ formatMoney(amountSentToBackend) }}</strong>
            </div>
            <div>
              <span>{{ 'invoices.sale_page.remaining' | translate }}</span>
              <strong>{{ formatMoney(remaining) }}</strong>
            </div>
            <div>
              <span>{{ paymentMode === 'TICKET_RESTAURANT' ? ('invoices.sale_page.ticket_surplus' | translate) : ('invoices.sale_page.change' | translate) }}</span>
              <strong>{{ formatMoney(changeDueOrSurplus) }}</strong>
            </div>
          </div>

          <div class="ps-warning" *ngIf="disabled && !loading && validationMessage">
            <span class="ps-warning-dot"></span>
            <span>{{ validationMessage }}</span>
          </div>

          <div class="ps-actions">
            <button class="smp-action-secondary" type="button" (click)="exactPayment.emit()" [disabled]="loading || isNonPositive(totalAmount) || paymentMode === 'TICKET_RESTAURANT'">
              {{ 'invoices.sale_page.exact_payment' | translate }}
            </button>
            <button smpButton variant="primary" type="button" (click)="pay.emit()" [loading]="loading" [disabled]="disabled">
              {{ actionLabel | translate }}
            </button>
          </div>
        </ng-container>

      </ng-container>
    </aside>
  `,
  styles: [`
    .ps-panel{display:grid;gap:18px;padding:var(--smp-space-6);position:sticky;top:18px;border-inline-start:5px solid var(--smp-success);min-width:0;align-content:start}
    .ps-panel.compact-commercial{gap:12px;padding:14px;border-inline-start:3px solid var(--smp-primary);border-radius:10px}
    .ps-compact-head{display:flex;align-items:center;justify-content:space-between;gap:8px}
    .ps-compact-head small{color:var(--smp-muted);font-weight:700;font-size:.74rem}
    .ps-summary-card{display:grid;gap:8px;padding:10px 12px;border:1px solid var(--smp-border);border-radius:8px;background:var(--smp-surface-soft)}
    .ps-sum-row{display:flex;align-items:center;justify-content:space-between;gap:10px;font-size:.8rem;color:var(--smp-muted)}
    .ps-sum-row strong{color:var(--smp-text);font-weight:700;font-size:.84rem}
    .ps-sum-discount-ro strong{color:var(--smp-danger)}
    .ps-sum-discount-edit label{color:var(--smp-muted);font-weight:600;font-size:.78rem;white-space:nowrap}
    .ps-remise-inline{display:flex;align-items:center;gap:4px;min-width:0;width:130px}
    .ps-remise-inline input{width:100%;min-width:0;height:32px;padding:0 8px;border:1px solid var(--smp-border-strong);border-radius:6px;background:var(--smp-surface);color:var(--smp-text);font-weight:700;font-size:.82rem;text-align:end;font-variant-numeric:tabular-nums;outline:0}
    .ps-remise-inline input:focus{border-color:var(--smp-primary);box-shadow:0 0 0 2px var(--smp-primary-soft)}
    .ps-remise-clear-sm{width:26px;height:32px;flex:0 0 26px;border-radius:6px;border:1px solid var(--smp-danger);background:var(--smp-danger-soft);color:var(--smp-danger);font-weight:700;cursor:pointer;display:grid;place-items:center}
    .ps-net-hero{display:flex;align-items:baseline;justify-content:space-between;gap:8px;padding-top:8px;border-top:1px dashed var(--smp-border-strong)}
    .ps-net-hero span{color:var(--smp-text);font-size:.82rem;font-weight:800}
    .ps-net-hero strong{color:var(--smp-success);font-size:1.45rem;font-weight:800;letter-spacing:-.03em;white-space:nowrap}
    .ps-paid-split{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px;padding-top:7px;border-top:1px solid var(--smp-border)}
    .ps-paid-split div{display:grid;gap:1px}
    .ps-paid-split span{font-size:.7rem;font-weight:600;color:var(--smp-muted)}
    .ps-paid-split strong{font-size:.84rem;font-weight:700;color:var(--smp-text)}
    .ps-paid-split strong.due-accent{color:var(--smp-primary)}
    .ps-modes.compact{gap:6px}
    .ps-modes.compact button{padding:8px 10px;border-radius:8px;gap:2px}
    .ps-modes.compact b{font-size:.8rem}
    .ps-modes.compact span{font-size:.74rem}
    .ps-panel.compact-commercial .ps-flow{padding:10px;border-radius:8px;gap:8px}
    .ps-panel.compact-commercial .ps-flow input{height:34px;padding:0 10px;border-radius:7px;font-size:.86rem}
    .ps-panel.compact-commercial .ps-grid{gap:6px}
    .ps-panel.compact-commercial .ps-grid div{padding:7px 9px;border-radius:8px;gap:2px}
    .ps-panel.compact-commercial .ps-grid span{font-size:.7rem}
    .ps-panel.compact-commercial .ps-grid strong{font-size:.82rem;font-variant-numeric:tabular-nums}
    .ps-panel.compact-commercial .ps-actions{gap:8px}
    .ps-panel.compact-commercial .ps-actions button{min-height:36px;padding:6px 10px;font-size:.82rem}
    .tabular{font-variant-numeric:tabular-nums}
    .ps-panel.ps-paid{border-inline-start-color:var(--smp-success)}
    .ps-panel.ps-partial{border-inline-start-color:var(--smp-warning)}
    .ps-panel.ps-failed{border-inline-start-color:var(--smp-danger)}
    .ps-head{display:grid;gap:5px;padding-bottom:4px}
    .ps-head strong{font-size:2.55rem;letter-spacing:-.08em;color:var(--smp-success)}
    .ps-head small{color:var(--smp-muted);font-weight:700}
    .ps-balance-overview{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px;margin:0}
    .ps-balance-overview div{min-width:0;padding:10px;border:1px solid var(--smp-border);border-radius:12px;background:var(--smp-surface-soft)}
    .ps-balance-overview dt{color:var(--smp-muted);font-size:.72rem;font-weight:800}
    .ps-balance-overview dd{margin:4px 0 0;font-size:.9rem;font-weight:900;overflow-wrap:anywhere}
    .ps-modes{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:11px}
    .ps-modes button{border:1px solid var(--smp-border);border-radius:18px;background:var(--smp-surface-soft);color:var(--smp-text);padding:14px;display:grid;gap:5px;text-align:start;cursor:pointer}
    .ps-modes button.active{border-color:var(--smp-success);background:var(--smp-success-soft);box-shadow:0 10px 22px rgba(16,185,129,.14)}
    .ps-modes b{font-size:1.05rem;color:var(--smp-role-accent,var(--smp-primary))}
    .ps-modes span{font-weight:700}
    .ps-flow{display:grid;gap:10px;padding:var(--smp-space-3);border:1px solid var(--smp-border);border-radius:18px;background:var(--smp-surface-soft)}
    .ps-ticket-denoms{display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:8px}
    .ps-ticket-denoms button{border:1px solid var(--smp-border);background:var(--smp-surface);color:var(--smp-text);border-radius:14px;padding:var(--smp-space-3) var(--smp-space-2);font-weight:700;cursor:pointer}
    .ps-ticket-denoms button.active{border-color:var(--smp-warning);background:var(--smp-warning-soft);color:var(--smp-warning)}
    .ps-ticket-form{display:grid;grid-template-columns:150px 1fr;gap:9px}
    .ps-ticket-total{display:flex;justify-content:space-between;align-items:center;padding:var(--smp-space-3);border:1px solid var(--smp-border);border-radius:15px;background:var(--smp-surface)}
    .ps-ticket-total strong{font-size:var(--smp-text-xl);color:var(--smp-warning);letter-spacing:-.04em}
    .ps-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px}
    .ps-grid div{padding:var(--smp-space-3);border-radius:16px;border:1px solid var(--smp-border);background:var(--smp-surface-soft);display:grid;gap:var(--smp-space-1)}
    .ps-grid div strong{transition:color .3s ease}
    .ps-grid span{color:var(--smp-muted);font-weight:700;font-size:.8rem}
    .ps-actions{display:grid;grid-template-columns:1fr 1fr;gap:10px}
    .ps-actions .smp-action-primary{font-size:var(--smp-text-md);box-shadow:0 16px 30px rgba(16,185,129,.24)}
    .ps-warning{display:flex;align-items:center;gap:var(--smp-space-2);font-size:var(--smp-text-sm);color:var(--smp-warning);background:var(--smp-warning-soft);border:1px solid color-mix(in srgb,var(--smp-warning) 20%,transparent);border-radius:12px;padding:9px 12px;margin-bottom:10px}
    .ps-warning-dot{width:6px;height:6px;border-radius:50%;background:var(--smp-warning);flex-shrink:0}
    .ps-ref{display:grid;gap:5px}
    .ps-ref span{color:var(--smp-muted);font-weight:700;font-size:.8rem}
    .ps-ref input{border:1px solid var(--smp-border);border-radius:12px;padding:10px 12px;background:var(--smp-surface);color:var(--smp-text);font-weight:700;font-size:.9rem;outline:0}
    .ps-ref input:focus{border-color:var(--smp-primary);box-shadow:0 0 0 3px var(--smp-primary-soft)}
    .ps-remise{display:grid;gap:10px;padding:var(--smp-space-3);border:1px solid var(--smp-border);border-radius:18px;background:var(--smp-surface-soft)}
    .ps-remise label{display:grid;gap:4px}
    .ps-remise label span{color:var(--smp-muted);font-weight:700;font-size:.8rem}
    .ps-remise-input{display:flex;gap:8px;align-items:center}
    .ps-remise-input input{flex:1;border:1px solid var(--smp-border);border-radius:12px;padding:10px 12px;background:var(--smp-surface);color:var(--smp-text);font-weight:700;font-size:.9rem;outline:0}
    .ps-remise-input input:focus{border-color:var(--smp-primary);box-shadow:0 0 0 3px var(--smp-primary-soft)}
    .ps-remise-clear{width:32px;height:32px;border-radius:8px;border:1px solid var(--smp-danger);background:var(--smp-danger-soft);color:var(--smp-danger);font-weight:700;font-size:1.1rem;cursor:pointer;display:grid;place-items:center}
    .ps-remise-clear:hover{background:var(--smp-danger);color:white}
    .ps-remise-total{display:flex;justify-content:space-between;align-items:center;padding:var(--smp-space-2) 0 0;border-top:1px dashed var(--smp-border)}
    .ps-remise-total span{color:var(--smp-muted);font-weight:700;font-size:.8rem}
    .ps-remise-total strong{font-size:var(--smp-text-xl);color:var(--smp-success);letter-spacing:-.04em}
    .ps-flow label{display:grid;gap:4px}
    .ps-flow label span{color:var(--smp-muted);font-weight:700;font-size:.8rem}
    .ps-flow input{border:1px solid var(--smp-border);border-radius:12px;padding:10px 12px;background:var(--smp-surface-soft);color:var(--smp-text);font-weight:700;font-size:.9rem;outline:0}
    .ps-flow input:focus{border-color:var(--smp-primary);box-shadow:0 0 0 3px var(--smp-primary-soft)}
    button:disabled{opacity:.55;cursor:not-allowed}
    .ps-state{display:grid;gap:12px;text-align:center;padding:var(--smp-space-4) 0;justify-items:center}
    .ps-state strong{font-size:var(--smp-text-lg);font-weight:700}
    .ps-state span{color:var(--smp-muted);font-size:var(--smp-text-sm)}
    .ps-state-amount{font-size:var(--smp-text-2xl)!important;color:var(--smp-success)!important;font-weight:700;letter-spacing:-.04em}
    .ps-state-action{width:100%;justify-content:center}
    .ps-receipt-status{font-size:var(--smp-text-sm);font-weight:700;padding:4px 12px;border-radius:8px;background:var(--smp-surface-soft);color:var(--smp-muted)}
    .ps-receipt-ok{color:var(--smp-success);background:var(--smp-success-soft)}
    .ps-receipt-ko{color:var(--smp-danger);background:var(--smp-danger-soft)}
    .ps-state-grid{display:grid;grid-template-columns:1fr 1fr;gap:8px;width:100%;padding:var(--smp-space-3);border:1px solid var(--smp-border);border-radius:16px;background:var(--smp-surface-soft)}
    .ps-state-grid span{color:var(--smp-muted);font-weight:700;font-size:.75rem;text-align:start}
    @media(max-width:480px){.ps-balance-overview{grid-template-columns:1fr}.ps-panel{padding:var(--smp-space-4)}}
    .ps-state-grid strong{font-size:var(--smp-text-base);text-align:end}
    .ps-spinner{width:32px;height:32px;border:3px solid var(--smp-border);border-top-color:var(--smp-primary);border-radius:50%;animation:psSpin .7s linear infinite}
    .ps-checkmark{width:40px;height:40px;border-radius:50%;background:var(--smp-success);color:white;display:flex;align-items:center;justify-content:center;font-size:1.3rem;font-weight:700}
    .ps-warn-icon{width:40px;height:40px;border-radius:50%;background:var(--smp-danger);color:white;display:flex;align-items:center;justify-content:center;font-size:1.2rem}
    @keyframes psSpin{to{transform:rotate(360deg)}}
    :host-context(html[dir="rtl"]) .ps-panel{direction:rtl}
  `],
})
export class PaymentSummaryComponent {
  readonly trackByValue = (_i: number, v: { value: unknown }) => v.value;
  readonly trackByIndex = (i: number) => i;

  @Input() totalAmount: PaymentAmount = 0;
  @Input() grossSubtotal: PaymentAmount = null;
  @Input() compactCommercialSummary = false;
  @Input() currency: string | null = null;
  @Input() lineCount = 0;

  @Input() paymentMode: PaymentMode = 'ESPECES';
  @Input() receivedAmount = 0;
  @Input() exactReceivedAmount: MoneyDecimal | null = null;
  @Input() exactReceivedCurrency: string | null = null;
  @Input() paymentReference = '';

  @Input() loading = false;
  @Input() disabled = false;

  @Input() validationMessage = '';
  @Input() actionLabel = 'invoices.sale_page.validate_pay';

  @Input() amountSentToBackend: PaymentAmount = 0;
  @Input() paidAmount: PaymentAmount = 0;
  @Input() balanceBeforePayment: PaymentAmount = 0;
  @Input() remaining: PaymentAmount = 0;
  @Input() changeDueOrSurplus: PaymentAmount = 0;

  @Input() showTicket = false;
  @Input() selectedTicketValue = 10;
  @Input() ticketQuantity = 1;
  @Input() ticketIdentifiers = '';
  @Input() ticketDenominations: number[] = [6, 7, 8, 10, 20];
  @Input() ticketTotal = 0;

  @Input() requiresReference = false;

  @Input() remiseEnabled = false;
  @Input() remiseAmount: number | null = 0;
  @Input() totalAfterRemise: PaymentAmount = 0;

  @Input() transactionState: InvoiceTransactionState = 'idle';
  @Input() receiptStatus: 'idle' | 'printing' | 'printed' | 'failed' = 'idle';
  @Input() currencySvc: {
    format: (v: number | string | MoneyDecimal | null | undefined) => string;
    formatRaw?: (v: number) => string;
    formatInCurrency?: (v: number | string | MoneyDecimal | null | undefined, currency: string | null) => string;
    locale?: () => string;
    decimals?: () => number | null;
    symbol?: () => string;
  } | null = null;

  formatMoney(amount: PaymentAmount | null | undefined): string {
    if (this.currencySvc) return this.currencySvc.format(amount);
    if (amount == null) return '—';
    return this.currency ? `${amount} ${this.currency}` : String(amount);
  }

  formatExactPaymentAmount(): string {
    if (!this.exactReceivedAmount) return this.formatMoney(this.receivedAmount);
    if (this.currencySvc?.formatInCurrency && this.exactReceivedCurrency) {
      return this.currencySvc.formatInCurrency(this.exactReceivedAmount, this.exactReceivedCurrency);
    }
    const currency = this.exactReceivedCurrency ?? this.currency;
    return currency ? `${this.exactReceivedAmount.toString()} ${currency}` : this.exactReceivedAmount.toString();
  }

  formatReceivedAmount(): string {
    return this.exactReceivedAmount ? this.formatExactPaymentAmount() : this.formatMoney(this.receivedAmount);
  }

  isNonPositive(amount: PaymentAmount): boolean {
    if (amount == null) return true;
    if (amount instanceof MoneyDecimal) return !amount.isPositive();
    try {
      const decimal = typeof amount === 'number' ? MoneyDecimal.fromNumber(amount) : MoneyDecimal.fromString(amount);
      return !decimal.isPositive();
    } catch { return true; }
  }

  amountLimit(amount: PaymentAmount): string {
    if (amount == null) return '';
    return amount instanceof MoneyDecimal ? amount.toString() : String(amount);
  }

  @Output() pay = new EventEmitter<void>();
  @Output() exactPayment = new EventEmitter<void>();
  @Output() paymentModeChange = new EventEmitter<PaymentMode>();
  @Output() receivedAmountChange = new EventEmitter<number>();
  @Output() paymentReferenceChange = new EventEmitter<string>();
  @Output() ticketValueChange = new EventEmitter<number>();
  @Output() ticketQuantityChange = new EventEmitter<number>();
  @Output() ticketIdentifiersChange = new EventEmitter<string>();
  @Output() downloadReceipt = new EventEmitter<void>();
  @Output() newSale = new EventEmitter<void>();
  @Output() continuePayment = new EventEmitter<void>();
  @Output() viewInvoice = new EventEmitter<void>();
  @Output() remiseChange = new EventEmitter<number>();
  @Output() clearRemise = new EventEmitter<void>();

  protected readonly modeList: { value: PaymentMode; key: string; short: string }[] = [
    { value: 'ESPECES', key: 'invoices.sale_page.mode_cash', short: 'CASH' },
    { value: 'TICKET_RESTAURANT', key: 'invoices.sale_page.mode_ticket', short: 'TR' },
    { value: 'CARTE_BANCAIRE', key: 'invoices.sale_page.mode_carte_bancaire', short: 'CB' },
    { value: 'CHEQUE', key: 'invoices.sale_page.mode_check', short: 'CHQ' },
  ];

  protected onReceivedInput(event: Event): void {
    const value = parseFloat((event.target as HTMLInputElement).value);
    if (!isNaN(value)) this.receivedAmountChange.emit(value);
  }

  protected onPadValueChange(value: number): void {
    this.receivedAmountChange.emit(value);
  }

  protected onRefInput(event: Event): void {
    this.paymentReferenceChange.emit((event.target as HTMLInputElement).value);
  }

  protected onTicketValue(value: number): void {
    this.ticketValueChange.emit(value);
  }

  protected onTicketQty(event: Event): void {
    const value = parseInt((event.target as HTMLInputElement).value, 10);
    if (!isNaN(value) && value >= 1) this.ticketQuantityChange.emit(value);
  }

  protected onTicketIds(event: Event): void {
    this.ticketIdentifiersChange.emit((event.target as HTMLInputElement).value);
  }

  protected onRemiseInput(event: Event): void {
    const value = parseFloat((event.target as HTMLInputElement).value);
    if (!isNaN(value)) this.remiseChange.emit(value);
  }
}
