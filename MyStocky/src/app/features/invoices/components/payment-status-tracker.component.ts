import { CommonModule } from '@angular/common';
import { ChangeDetectionStrategy, Component, Input, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';
import { PaymentStatus } from '../models/invoice.model';
import { CurrencyService } from '../../../core/services/currency.service';
import { TimelineStepperComponent } from '../../../shared/ui/timeline-stepper.component';

@Component({
  selector: 'app-payment-status-tracker',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CommonModule, TranslatePipe, TimelineStepperComponent],
  template: `
    <article class="payment-tracker-card">
      <div class="tracker-header">
        <div class="header-content">
          <span class="tracker-label">{{ 'invoices.payment_tracker.label' | translate }}</span>
          <h4>{{ statusLabel() }}</h4>
          <p class="tracker-description">{{ statusDescription() }}</p>
        </div>
        <div class="payment-amount">
          <span class="amount-label">{{ 'invoices.payment_tracker.remaining_label' | translate }}</span>
          <strong class="amount-value">{{ formatMoney(remaining || 0) }}</strong>
        </div>
      </div>

      <div class="payment-progress">
        <div class="progress-track">
          <div class="progress-fill" [style.width.%]="paymentPercentage()"></div>
        </div>
        <div class="progress-labels">
          <span class="label-start">{{ formatMoney(0) }}</span>
          <span class="label-current">{{ 'invoices.payment_tracker.paid' | translate:{ amount: formatMoney(paid || 0) } }}</span>
          <span class="label-end">{{ formatMoney(total || 0) }}</span>
        </div>
      </div>

      <app-timeline-stepper [steps]="timelineSteps()" accent="primary"></app-timeline-stepper>

      <div class="payment-details" *ngIf="showDetails">
        <div class="detail-row">
          <span>{{ 'invoices.payment_tracker.detail_total' | translate }}</span>
          <strong>{{ formatMoney(total || 0) }}</strong>
        </div>
        <div class="detail-row">
          <span>{{ 'invoices.payment_tracker.detail_paid' | translate }}</span>
          <strong class="accent-success">{{ formatMoney(paid || 0) }}</strong>
        </div>
        <div class="detail-row">
          <span>{{ 'invoices.payment_tracker.detail_remaining' | translate }}</span>
          <strong class="accent-warning">{{ formatMoney(remaining || 0) }}</strong>
        </div>
        <div class="detail-row">
          <span>{{ 'invoices.payment_tracker.detail_rate' | translate }}</span>
          <strong>{{ paymentPercentage() | number: '1.0-0' }}%</strong>
        </div>
      </div>
    </article>
  `,
  styles: [`
    .payment-tracker-card {
      display: grid;
      gap: 18px;
      padding: 18px;
      border: 1px solid var(--smp-border);
      border-radius: 18px;
      background: var(--smp-surface-raised);
      box-shadow: var(--smp-shadow-soft);
    }

    .tracker-header {
      display: grid;
      grid-template-columns: 1fr auto;
      gap: var(--smp-space-4);
      align-items: start;
      padding-bottom: 12px;
      border-bottom: 1px solid var(--smp-border);
    }

    .header-content {
      display: grid;
      gap: 6px;
    }

    .tracker-label {
      font-size: 0.75rem;
      font-weight: 900;
      color: var(--smp-muted);
      text-transform: uppercase;
      letter-spacing: 0.05em;
    }

    h4 {
      margin: 0;
      font-size: 1.28rem;
      letter-spacing: -0.04em;
      color: var(--smp-text);
    }

    .tracker-description {
      margin: 0;
      font-size: 0.82rem;
      color: var(--smp-muted);
      line-height: 1.4;
    }

    .payment-amount {
      display: grid;
      gap: var(--smp-space-1);
      text-align: end;
      padding: 10px 14px;
      border-radius: 14px;
      background: var(--smp-surface-soft);
    }

    .amount-label {
      font-size: 0.75rem;
      font-weight: 850;
      color: var(--smp-muted);
      text-transform: uppercase;
    }

    .amount-value {
      font-size: var(--smp-text-xl);
      letter-spacing: -0.05em;
      color: var(--smp-warning);
    }

    .payment-progress {
      display: grid;
      gap: 10px;
    }

    .progress-track {
      position: relative;
      height: 8px;
      background: var(--smp-surface-soft);
      border-radius: 999px;
      overflow: hidden;
    }

    .progress-fill {
      height: 100%;
      background: linear-gradient(90deg, var(--smp-primary), var(--smp-success));
      border-radius: 999px;
      transition: width 0.4s cubic-bezier(0.4, 0, 0.2, 1);
      box-shadow: 0 0 12px color-mix(in srgb, var(--smp-success), transparent 70%);
    }

    :host-context(html.rtl) .progress-fill {
      background: linear-gradient(-90deg, var(--smp-primary), var(--smp-success));
    }

    .progress-labels {
      display: grid;
      grid-template-columns: 1fr auto 1fr;
      gap: var(--smp-space-2);
      font-size: 0.75rem;
      font-weight: 800;
      color: var(--smp-muted);
    }

    .label-current {
      text-align: center;
      color: var(--smp-text);
      font-weight: 900;
    }

    .payment-details {
      display: grid;
      gap: 10px;
      padding-top: 12px;
      border-top: 1px solid var(--smp-border);
    }

    .detail-row {
      display: grid;
      grid-template-columns: 1fr auto;
      gap: var(--smp-space-3);
      align-items: center;
      padding: 10px 12px;
      border-radius: 12px;
      background: var(--smp-surface-soft);
      font-size: var(--smp-text-base);
    }

    .detail-row span {
      color: var(--smp-muted);
      font-weight: 800;
    }

    .detail-row strong {
      font-weight: 900;
      letter-spacing: -0.03em;
    }

    .accent-success {
      color: var(--smp-success);
    }

    .accent-warning {
      color: var(--smp-warning);
    }

    @media (max-width: 900px) {
      .tracker-header {
        grid-template-columns: 1fr;
      }
    }

    @media (max-width: 640px) {
      .detail-row {
        font-size: 0.82rem;
        padding: 8px 10px;
      }
    }
  `],
})
export class PaymentStatusTrackerComponent {
  private readonly translate = inject(TranslateService);
  private readonly languageVersion = signal(0);
  readonly currencySvc = inject(CurrencyService);
  @Input() total: number = 0;
  @Input() paid: number = 0;
  @Input() remaining: number = 0;
  @Input() status: PaymentStatus | string = 'UNPAID';
  @Input() showDetails: boolean = true;

  constructor() {
    this.translate.onLangChange.pipe(takeUntilDestroyed()).subscribe(() => {
      this.languageVersion.update((version) => version + 1);
    });
  }

  readonly timelineSteps = computed(() => {
    this.languageVersion();
    const validated = this.isValidated();
    const partiallyPaid = this.isPartiallyPaid();
    const paid = this.isPaid();
    return [
      {
        number: '01',
        title: this.translate.instant('invoices.payment_tracker.step1_title'),
        description: this.translate.instant('invoices.payment_tracker.step1_desc'),
        completed: validated,
        current: !validated,
        connectorActive: partiallyPaid,
      },
      {
        number: '02',
        title: this.translate.instant('invoices.payment_tracker.step2_title'),
        description: this.translate.instant('invoices.payment_tracker.step2_desc', { amount: this.formatMoney(this.paid || 0) }),
        completed: partiallyPaid,
        current: partiallyPaid && !paid,
        connectorActive: paid,
      },
      {
        number: '03',
        title: this.translate.instant('invoices.payment_tracker.step3_title'),
        description: this.translate.instant('invoices.payment_tracker.step3_desc'),
        completed: paid,
        current: paid,
      },
    ];
  });

  paymentPercentage = computed(() => {
    if (!this.total || this.total === 0) return 0;
    return Math.round((this.paid / this.total) * 100);
  });

  statusLabel = computed(() => {
    this.languageVersion();
    const status = this.status as string;
    switch (status) {
      case 'PAID':
      case 'PAYE':
        return this.translate.instant('invoices.payment_tracker.status_paid');
      case 'PARTIALLY_PAID':
      case 'PARTIELLEMENT_PAYE':
        return this.translate.instant('invoices.payment_tracker.status_partial');
      case 'EN_ATTENTE_APPROBATION':
        return this.translate.instant('invoices.payment_tracker.status_pending_approval');
      default:
        return this.translate.instant('invoices.payment_tracker.status_unpaid');
    }
  });

  statusDescription = computed(() => {
    this.languageVersion();
    const percentage = this.paymentPercentage();
    const status = this.status as string;
    
    if (status === 'PAID' || status === 'PAYE') {
      return this.translate.instant('invoices.payment_tracker.desc_paid');
    }
    if (status === 'PARTIALLY_PAID' || status === 'PARTIELLEMENT_PAYE') {
      return this.translate.instant('invoices.payment_tracker.desc_partial', { percentage, remaining: this.formatMoney(this.remaining) });
    }
    if (status === 'EN_ATTENTE_APPROBATION') {
      return this.translate.instant('invoices.payment_tracker.desc_pending_approval');
    }
    return this.translate.instant('invoices.payment_tracker.desc_unpaid', { total: this.formatMoney(this.total) });
  });

  isValidated = computed(() => {
    return this.status !== null && this.status !== undefined;
  });

  isPartiallyPaid = computed(() => {
    const status = this.status as string;
    return status === 'PARTIALLY_PAID' || status === 'PARTIELLEMENT_PAYE' || (this.paid > 0 && this.paid < this.total);
  });

  isPaid = computed(() => {
    return this.status === 'PAID' || this.status === 'PAYE' || (this.total > 0 && this.paid >= this.total);
  });

  formatMoney(value: number): string {
    return this.currencySvc.format(value);
  }
}
