import { TestBed } from '@angular/core/testing';
import { TranslateService } from '@ngx-translate/core';
import { CurrencyService } from '../../../core/services/currency.service';
import { DashboardAdminViewComponent } from './dashboard-admin-view.component';

describe('DashboardAdminViewComponent financial summary', () => {
  let component: DashboardAdminViewComponent;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        { provide: TranslateService, useValue: { instant: (key: string) => key } },
        {
          provide: CurrencyService,
          useValue: {
            format: (value: number) => `$${value}`,
            locale: () => 'en-US',
          },
        },
      ],
    });
    component = TestBed.runInInjectionContext(() => new DashboardAdminViewComponent());
  });

  it('formats only financial values supplied by the dashboard API', () => {
    component.stats = {
      monthlySalesRevenue: 1200,
      monthlyPurchases: 400,
      monthlyGrossProfit: 500,
      monthlyNetCashFlow: 800,
    };
    component.dashboard = {
      kpiIndicatifs: {
        grossMarginRatePercent: 25,
        marginValuatedCount: 2,
        marginTotalCount: 3,
        marginDataPartial: true,
        averageTicketTtc: 60,
        paymentRatePercent: 75,
        stockCoverageDays: 18,
      },
    };

    const metrics = component.financialMetrics();

    expect(metrics.map((metric) => metric.labelKey)).toEqual([
      'dashboard.admin.total_revenue',
      'dashboard.admin.total_purchases',
      'dashboard.admin.gross_profit_label',
      'dashboard.admin.net_cash_flow',
      'dashboard.admin.avg_margin',
      'dashboard.admin.average_ticket',
      'dashboard.admin.payment_rate',
      'dashboard.admin.stock_coverage_days',
    ]);
    expect(metrics.map((metric) => metric.value)).toEqual([
      '$1200', '$400', '$500', '$800', '25%', '$60', '75%', '18 dashboard.admin.days',
    ]);
    expect(metrics[4].hint).toBe('dashboard.admin.margin_coverage');
    expect(metrics[4].partial).toBeTrue();
  });

  it('does not fabricate financial metrics when the API omits them', () => {
    expect(component.financialMetrics()).toEqual([]);
  });
});
