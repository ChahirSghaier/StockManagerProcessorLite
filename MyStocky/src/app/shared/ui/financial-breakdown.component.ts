import { CommonModule } from '@angular/common';
import { ChangeDetectionStrategy, Component, Input, inject } from '@angular/core';
import { TranslatePipe } from '@ngx-translate/core';
import { CurrencyService } from '../../core/services/currency.service';
import { MoneyDecimal } from '../../core/utils/money-decimal';
import { taxNameLabel } from './tax-labels.util';

export interface InvoiceTaxSummaryItem {
  taxCode: string;
  taxName: string;
  taxRate: number;
  taxableBase: number | string;
  taxAmount: number | string;
  lineCount: number;
  taxTreatment?: 'TAXABLE' | 'EXEMPT' | 'ZERO_RATED' | 'NOT_APPLICABLE' | null;
}

export interface FinancialBreakdownData {
  unitPriceHT?: number | string | null;
  quantity?: number | null;
  totalHT?: number | string | null;
  grossHT?: number | string | null;
  discountType?: string | null;
  discountValue?: number | null;
  discountAmount?: number | string | null;
  netHT?: number | string | null;
  vatApplicable?: boolean | null;
  vatRate?: number | null;
  vatAmount?: number | string | null;
  totalTTC?: number | string | null;
  costHT?: number | string | null;
  profitHT?: number | string | null;
  marginPct?: number | null;
  currency?: string | null;
  taxSummary?: InvoiceTaxSummaryItem[];
}

@Component({
  selector: 'app-financial-breakdown',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CommonModule, TranslatePipe],
  template: `
    <div class="financial-breakdown" [class.compact]="compact" [class.bordered]="bordered">
      <div class="fb-header" *ngIf="title">
        <span class="fb-title">{{ title }}</span>
        <span class="fb-badge" *ngIf="badge">{{ badge }}</span>
      </div>

      <div class="fb-rows">
        <div class="fb-row" *ngIf="!compact && showUnitDetails && data?.unitPriceHT != null">
          <span class="fb-label">{{ 'financial_breakdown.unit_price_ht' | translate }}</span>
          <span class="fb-value">{{ formatMoney(data?.unitPriceHT) }}</span>
        </div>

        <div class="fb-row" *ngIf="!compact && showUnitDetails && data?.quantity != null">
          <span class="fb-label">{{ 'financial_breakdown.quantity' | translate }}</span>
          <span class="fb-value">{{ data?.quantity }}</span>
        </div>

        <div class="fb-divider" *ngIf="!compact && showUnitDetails && data?.unitPriceHT != null"></div>

        <div class="fb-row" *ngIf="data?.totalHT != null">
          <span class="fb-label">{{ 'financial_breakdown.total_ht' | translate }}</span>
          <span class="fb-value font-medium">{{ formatMoney(data?.totalHT) }}</span>
        </div>

        <div class="fb-row" *ngIf="data?.totalHT == null && data?.grossHT != null">
          <span class="fb-label">{{ 'financial_breakdown.gross_ht' | translate }}</span>
          <span class="fb-value">{{ formatMoney(data?.grossHT) }}</span>
        </div>

        <div class="fb-row discount" *ngIf="isPositiveMoney(data?.discountAmount)">
          <span class="fb-label">
            {{ 'financial_breakdown.discount' | translate }}
            <small *ngIf="data?.discountType === 'PERCENT' && data?.discountValue">({{ data?.discountValue }}%)</small>
          </span>
          <span class="fb-value text-danger">-{{ formatMoney(data?.discountAmount) }}</span>
        </div>

        <div class="fb-row net" *ngIf="data?.totalHT == null && data?.netHT != null">
          <span class="fb-label">{{ 'financial_breakdown.net_ht' | translate }}</span>
          <span class="fb-value font-medium">{{ formatMoney(data?.netHT) }}</span>
        </div>
        <div class="fb-row" *ngIf="data?.totalHT == null && data?.grossHT == null && data?.netHT == null">
          <span class="fb-label">{{ 'financial_breakdown.total_ht' | translate }}</span>
          <span class="fb-value">{{ 'financial_breakdown.amount_unavailable' | translate }}</span>
        </div>

        <!-- Multi-Tax Breakdown -->
        <ng-container *ngIf="hasTaxSummary()">
          <div class="fb-divider"></div>
          <div class="fb-tax-section">
            <span class="fb-tax-section-title">{{ 'financial_breakdown.tax_breakdown' | translate }}</span>
            <div class="fb-tax-row" *ngFor="let ts of data?.taxSummary">
              <span class="fb-tax-name">
                <strong>{{ taxNameLabel(ts.taxName, ts.taxCode) | translate }}</strong>
                <small>{{ ts.taxCode }}</small>
                <small *ngIf="ts.taxTreatment === 'TAXABLE'">({{ displayRate(ts.taxRate) }}%)</small>
                <small>{{ treatmentLabel(ts.taxTreatment) | translate }}</small>
              </span>
              <span class="fb-tax-details">
                <span><small>{{ 'financial_breakdown.tax_base' | translate }}</small>{{ formatMoney(ts.taxableBase) }}</span>
                <span><small>{{ 'financial_breakdown.tax_amount' | translate }}</small>{{ formatMoney(ts.taxAmount) }}</span>
                <span><small>{{ 'financial_breakdown.line_count' | translate }}</small>{{ ts.lineCount }}</span>
              </span>
            </div>
          </div>
        </ng-container>

        <div class="fb-row vat" *ngIf="!hasTaxSummary()">
          <span class="fb-label">{{ 'financial_breakdown.vat' | translate }}</span>
          <span class="fb-value">{{ data?.vatAmount != null ? formatMoney(data?.vatAmount) : ('financial_breakdown.amount_unavailable' | translate) }}</span>
        </div>
        <div class="fb-row tax-detail-unavailable" *ngIf="data?.taxSummary?.length === 0">
          <span class="fb-label text-muted">{{ 'financial_breakdown.tax_detail_unavailable' | translate }}</span>
        </div>

        <div class="fb-divider"></div>

        <!-- Total VAT (multi-tax) -->
        <div class="fb-row total-tax" *ngIf="hasTaxSummary()">
          <span class="fb-label">{{ 'financial_breakdown.total_vat' | translate }}</span>
          <span class="fb-value total-tax-amount">{{ formatMoney(totalTaxAmount()) }}</span>
        </div>

        <div class="fb-row total">
          <span class="fb-label font-bold">{{ 'financial_breakdown.total_ttc' | translate }}</span>
          <span class="fb-value fb-total-amount">{{ data?.totalTTC != null ? formatMoney(data?.totalTTC) : ('financial_breakdown.amount_unavailable' | translate) }}</span>
        </div>

        <div class="fb-divider"></div>
        <div class="fb-row cost">
          <span class="fb-label">{{ 'financial_breakdown.cost_ht' | translate }}</span>
          <span class="fb-value text-muted">{{ data?.costHT != null ? formatMoney(data?.costHT) : ('financial_breakdown.amount_unavailable' | translate) }}</span>
        </div>
        <div class="fb-row profit">
          <span class="fb-label">{{ 'financial_breakdown.profit_ht' | translate }}</span>
          <span class="fb-value font-medium" *ngIf="data?.profitHT != null; else unavailableProfit"
            [class.text-danger]="isNegativeMoney(data?.profitHT)" [class.text-success]="isPositiveMoney(data?.profitHT)">
            {{ formatMoney(data?.profitHT) }}
          </span>
          <ng-template #unavailableProfit><span class="fb-value text-muted">{{ 'financial_breakdown.amount_unavailable' | translate }}</span></ng-template>
        </div>
        <div class="fb-row margin" *ngIf="data?.costHT != null && data?.marginPct != null">
          <span class="fb-label">{{ 'financial_breakdown.margin' | translate }}</span>
          <span class="fb-value font-bold" [class.text-danger]="(data?.marginPct ?? 0) < 0" [class.text-success]="(data?.marginPct ?? 0) >= 0">
            {{ data?.marginPct | number:'1.1-2' }}%
          </span>
        </div>
        <div class="fb-row margin-unavailable" *ngIf="data?.costHT == null || data?.marginPct == null" [title]="'financial_breakdown.margin_unavailable' | translate">
          <span class="fb-label">{{ 'financial_breakdown.margin' | translate }}</span>
          <span class="fb-value text-muted">{{ 'financial_breakdown.margin_unavailable' | translate }}</span>
        </div>
      </div>
    </div>
  `,
  styles: [`
    .financial-breakdown {
      display: flex;
      flex-direction: column;
      gap: 8px;
      font-size: 0.85rem;
      background: var(--smp-surface);
      border-radius: 12px;
    }
    .financial-breakdown.bordered {
      border: 1px solid var(--smp-border);
      padding: 14px 16px;
    }
    .financial-breakdown.compact {
      font-size: 0.8rem;
      gap: 4px;
    }
    .fb-header {
      display: flex;
      justify-content: space-between;
      align-items: center;
      margin-bottom: 4px;
      padding-bottom: 6px;
      border-bottom: 1px solid var(--smp-border);
    }
    .fb-title {
      font-weight: 700;
      color: var(--smp-text);
      font-size: 0.9rem;
    }
    .fb-badge {
      font-size: 0.72rem;
      padding: 2px 8px;
      background: var(--smp-primary-soft, #eef2ff);
      color: var(--smp-primary, #4f46e5);
      border-radius: 999px;
      font-weight: 700;
    }
    .fb-rows {
      display: flex;
      flex-direction: column;
      gap: 6px;
    }
    .compact .fb-rows {
      gap: 3px;
    }
    .fb-row {
      display: flex;
      justify-content: space-between;
      align-items: center;
    }
    .fb-label {
      color: var(--smp-muted, #64748b);
      font-weight: 500;
    }
    .fb-label small {
      font-size: 0.75rem;
      opacity: 0.85;
      margin-inline-start: 4px;
    }
    .fb-value {
      font-weight: 600;
      color: var(--smp-text, #1e293b);
      font-variant-numeric: tabular-nums;
    }
    .fb-divider {
      height: 1px;
      background: var(--smp-border, #e2e8f0);
      margin: 4px 0;
    }
    .fb-row.discount .fb-value {
      color: var(--smp-danger, #ef4444);
    }
    .fb-row.vat .fb-value {
      color: var(--smp-primary, #4f46e5);
    }
    .fb-tax-section {
      display: flex;
      flex-direction: column;
      gap: 4px;
      padding: 8px 0;
    }
    .fb-tax-section-title {
      font-weight: 700;
      color: var(--smp-text);
      font-size: 0.82rem;
      margin-bottom: 2px;
    }
    .fb-tax-row {
      display: grid;
      grid-template-columns: minmax(0, 0.8fr) minmax(0, 1.2fr);
      justify-content: space-between;
      align-items: center;
      gap: 8px;
      padding: 4px 8px;
      border-radius: 6px;
      background: var(--smp-surface-soft, #f8fafc);
      font-size: 0.82rem;
    }
    .fb-tax-name {
      color: var(--smp-muted, #64748b);
      font-weight: 500;
      display: grid;
      gap: 2px;
      min-width: 0;
      overflow-wrap: anywhere;
    }
    .fb-tax-name small {
      opacity: 0.8;
      margin-inline-start: 3px;
    }
    .fb-tax-details {
      display: grid;
      grid-template-columns: repeat(3, minmax(0, 1fr));
      align-items: center;
      gap: 10px;
      min-width: 0;
      font-weight: 600;
      color: var(--smp-text, #1e293b);
      text-align: end;
      font-variant-numeric: tabular-nums;
    }
    .fb-tax-details > span {
      display: grid;
      gap: 2px;
      min-width: 0;
      overflow-wrap: anywhere;
    }
    .fb-tax-details small {
      color: var(--smp-muted, #64748b);
      font-size: .68rem;
      font-weight: 500;
    }
    .fb-tax-sep {
      color: var(--smp-muted, #94a3b8);
      font-size: 0.75rem;
    }
    .fb-tax-amount {
      color: var(--smp-primary, #4f46e5);
    }
    .fb-tax-amount.exempt {
      color: var(--smp-muted, #94a3b8);
    }
    .fb-row.total-tax {
      padding: 4px 0;
    }
    .total-tax-amount {
      color: var(--smp-primary, #4f46e5);
      font-weight: 700;
    }
    @media (max-width: 520px) {
      .fb-tax-row {
        grid-template-columns: minmax(0, 1fr);
      }
      .fb-tax-details {
        gap: 6px;
      }
    }
    .fb-row.total {
      margin-top: 6px;
      padding: 10px 14px;
      background: var(--smp-success-soft, rgba(16, 185, 129, 0.08));
      border: 1px solid color-mix(in srgb, var(--smp-success, #10b981) 25%, transparent);
      border-radius: 10px;
    }
    .fb-row.total .fb-label {
      color: var(--smp-text, #0f172a);
      font-weight: 800;
      font-size: 1rem;
    }
    .fb-total-amount {
      font-size: 1.3rem;
      font-weight: 900;
      color: var(--smp-success, #10b981);
      letter-spacing: -0.02em;
    }
    .font-medium { font-weight: 600; }
    .font-bold { font-weight: 700; }
    .text-danger { color: var(--smp-danger, #ef4444); }
    .text-success { color: var(--smp-success, #10b981); }
    .text-muted { color: var(--smp-muted, #94a3b8); }
  `],
})
export class FinancialBreakdownComponent {
  private readonly currencySvc = inject(CurrencyService);

  @Input() data: FinancialBreakdownData | null = null;
  @Input() title = '';
  @Input() badge = '';
  @Input() compact = false;
  @Input() bordered = true;
  @Input() showUnitDetails = true;

  hasTaxSummary(): boolean {
    return (this.data?.taxSummary?.length ?? 0) > 0;
  }

  totalTaxAmount(): number | string | null {
    return this.data?.vatAmount ?? null;
  }

  treatmentLabel(treatment?: string | null): string {
    switch (treatment) {
      case 'TAXABLE': return 'financial_breakdown.treatment.taxable';
      case 'EXEMPT': return 'financial_breakdown.treatment.exempt';
      case 'ZERO_RATED': return 'financial_breakdown.treatment.zero_rated';
      case 'NOT_APPLICABLE': return 'financial_breakdown.treatment.not_applicable';
      default: return 'financial_breakdown.treatment.unknown';
    }
  }

  taxNameLabel(taxName?: string | null, taxCode?: string | null): string {
    return taxNameLabel(taxName, taxCode);
  }

  displayRate(rate: number): string {
    if (rate == null) return '0';
    const pct = rate <= 1 ? rate * 100 : rate;
    return pct.toFixed(pct % 1 === 0 ? 0 : 2);
  }

  formatMoney(amount: number | string | null | undefined): string {
    if (amount == null) return this.currencySvc.formatInCurrency(null, this.data?.currency ?? null);
    try {
      const exact = typeof amount === 'string' ? MoneyDecimal.fromString(amount) : MoneyDecimal.fromNumber(amount);
      return this.currencySvc.formatInCurrency(exact, this.data?.currency ?? null);
    } catch {
      return this.currencySvc.formatInCurrency(null, this.data?.currency ?? null);
    }
  }

  isPositiveMoney(amount: number | string | null | undefined): boolean {
    if (amount == null) return false;
    try {
      const exact = typeof amount === 'string' ? MoneyDecimal.fromString(amount) : MoneyDecimal.fromNumber(amount);
      return exact.isPositive();
    } catch {
      return false;
    }
  }

  isNegativeMoney(amount: number | string | null | undefined): boolean {
    if (amount == null) return false;
    try {
      const exact = typeof amount === 'string' ? MoneyDecimal.fromString(amount) : MoneyDecimal.fromNumber(amount);
      return exact.isNegative();
    } catch {
      return false;
    }
  }
}
