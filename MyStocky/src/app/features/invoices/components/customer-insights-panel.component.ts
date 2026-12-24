import { CommonModule, DecimalPipe, DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, Input, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Subject, catchError, of, switchMap } from 'rxjs';
import { TranslatePipe } from '@ngx-translate/core';
import { CustomerRepository } from '../../admin/services/customer.repository';
import { CurrencyService } from '../../../core/services/currency.service';
import type { CustomerInsights } from '../../admin/services/customer.models';

@Component({
  selector: 'app-customer-insights-panel',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CommonModule, DecimalPipe, DatePipe, TranslatePipe],
  template: `
    <div class="customer-insights" *ngIf="data() as d">
      <div class="insight-kpi-row" *ngIf="d.totalInvoices > 0; else emptyInsights">
        <div class="insight-item">
          <span class="insight-label">{{ 'invoices.sale_page.insights_invoices' | translate }}</span>
          <strong class="insight-value">{{ d.totalInvoices | number }}</strong>
        </div>
        <div class="insight-item">
          <span class="insight-label">{{ 'invoices.sale_page.insights_revenue' | translate }}</span>
          <strong class="insight-value">{{ d.totalRevenue | number:'1.2-2' }} {{ csym }}</strong>
        </div>
        <div class="insight-item">
          <span class="insight-label">{{ 'invoices.sale_page.insights_basket' | translate }}</span>
          <strong class="insight-value">{{ d.averageBasket | number:'1.2-2' }} {{ csym }}</strong>
        </div>
        <div class="insight-item" *ngIf="d.lastPurchaseDate">
          <span class="insight-label">{{ 'invoices.sale_page.insights_last_purchase' | translate }}</span>
          <strong class="insight-value">{{ d.lastPurchaseDate | date:'dd/MM/yyyy' }}</strong>
        </div>
        <div class="insight-item" *ngIf="d.purchaseFrequencyPerMonth">
          <span class="insight-label">{{ 'invoices.sale_page.insights_frequency' | translate }}</span>
          <strong class="insight-value">{{ d.purchaseFrequencyPerMonth | number:'1.1-1' }}{{ 'invoices.sale_page.insights_freq_unit' | translate }}</strong>
        </div>
      </div>
      <div class="insight-top-products" *ngIf="d.topProducts.length > 0">
        <span class="insight-label">{{ 'invoices.sale_page.insights_top_products' | translate }}</span>
        <div class="top-product-row" *ngFor="let p of d.topProducts.slice(0, 3)">
          <span class="tp-name">{{ p.productName }}</span>
          <span class="tp-stats">{{ p.count }}x &middot; {{ p.totalAmount | number:'1.2-2' }} {{ csym }}</span>
        </div>
      </div>
      <ng-template #emptyInsights>
        <div class="insight-empty">{{ 'invoices.sale_page.insights_empty' | translate }}</div>
      </ng-template>
    </div>
  `,
  styles: [`
    .customer-insights {
      margin-top: 10px;
      padding: 12px 14px;
      background: var(--smp-surface-soft, #F9FAFB);
      border-radius: 12px;
      border: 1px solid var(--smp-border, #E5E7EB);
    }
    .insight-kpi-row {
      display: flex;
      flex-wrap: wrap;
      gap: 16px 24px;
    }
    .insight-item {
      display: flex;
      flex-direction: column;
      gap: 2px;
    }
    .insight-label {
      font-size: 0.75rem;
      color: var(--smp-muted, #6B7280);
      text-transform: uppercase;
      letter-spacing: 0.03em;
    }
    .insight-value {
      font-size: 1rem;
      font-weight: 700;
      color: var(--smp-text, #111827);
    }
    .insight-top-products {
      margin-top: 10px;
      padding-top: 10px;
      border-top: 1px solid var(--smp-border, #E5E7EB);
      display: flex;
      flex-direction: column;
      gap: 6px;
    }
    .top-product-row {
      display: flex;
      justify-content: space-between;
      font-size: 0.85rem;
    }
    .tp-name { font-weight: 600; color: var(--smp-text, #111827); }
    .tp-stats { color: var(--smp-muted, #6B7280); }
    .insight-empty {
      font-size: 0.85rem;
      color: var(--smp-muted, #6B7280);
      font-style: italic;
    }
  `],
})
export class CustomerInsightsPanelComponent {
  private readonly customerRepo = inject(CustomerRepository);
  readonly csym = inject(CurrencyService).symbol();
  private readonly destroyRef = inject(DestroyRef);

  private readonly customerId$ = new Subject<number>();
  readonly data = signal<CustomerInsights | null>(null);

  constructor() {
    this.customerId$.pipe(
      switchMap((id) =>
        this.customerRepo.getInsights(id).pipe(catchError(() => of(null)))
      ),
      takeUntilDestroyed(this.destroyRef)
    ).subscribe((insights) => this.data.set(insights));
  }

  @Input() set customerId(id: number | undefined | null) {
    if (id != null) {
      this.customerId$.next(id);
    } else {
      this.data.set(null);
    }
  }
}
