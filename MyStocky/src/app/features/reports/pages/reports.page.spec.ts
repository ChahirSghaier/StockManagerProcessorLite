import { TestBed } from '@angular/core/testing';
import { TranslateService } from '@ngx-translate/core';
import { of } from 'rxjs';
import { AuthSessionService } from '../../../core/services/auth-session.service';
import { CurrencyService } from '../../../core/services/currency.service';
import { ReportRepository } from '../data/report.repository';
import { ReportsPage } from './reports.page';

describe('ReportsPage workspace', () => {
  let page: ReportsPage;
  let repository: jasmine.SpyObj<ReportRepository>;

  beforeEach(() => {
    repository = jasmine.createSpyObj<ReportRepository>('ReportRepository', [
      'getPreview', 'downloadSalesPdf', 'downloadProductsPdf', 'downloadAuditPdf',
    ]);
    repository.getPreview.and.returnValue(
      of({
        products: {
          totalProducts: 4,
        },
      }),
    );
    TestBed.configureTestingModule({
      providers: [
        { provide: ReportRepository, useValue: repository },
        { provide: CurrencyService, useValue: { format: (value: number) => `${value} DT` } },
        { provide: AuthSessionService, useValue: {} },
        { provide: TranslateService, useValue: { instant: (key: string) => key } },
      ],
    });
    page = TestBed.runInInjectionContext(() => new ReportsPage());
  });

  it('changes report type and clears the current preview', () => {
    page.generated.set(true);
    page.selectType('sales');
    expect(page.selectedType).toBe('sales');
    expect(page.generated()).toBeFalse();
  });

  it('generates a preview through the existing repository contract', () => {
    page.generateReport();
    expect(repository.getPreview).toHaveBeenCalled();
    expect(page.generated()).toBeTrue();
    expect(page.preview()?.products?.totalProducts).toBe(4);
  });

  it('forwards sales filters as preview criteria', () => {
    page.selectType('sales');
    page.salesFilter.dateDebut = '2026-01-01';
    page.salesFilter.statut = 'PAYEE';
    page.generateReport();
    expect(repository.getPreview).toHaveBeenCalledWith({
      salesDateFrom: '2026-01-01',
      salesDateTo: undefined,
      salesStatus: 'PAYEE',
    });
  });

  it('localizes metric labels through translation keys', () => {
    page.generateReport();
    expect(page.metrics().length).toBeGreaterThan(0);
    expect(page.metrics()[0].label).toContain('reports.');
  });

  it('formats partial sales margin with informative hint', () => {
    repository.getPreview.and.returnValue(
      of({
        sales: {
          totalInvoices: 10,
          totalRevenue: 5000,
          grossProfit: 1200,
          grossMarginRate: 24.0,
          valuatedInvoicesCount: 7,
          totalPaidInvoicesCount: 10,
          isPartialMargin: true,
        },
      }),
    );
    page.selectType('sales');
    page.generateReport();

    const metrics = page.metrics();
    const profitMetric = metrics.find(m => m.label.includes('gross_profit'));
    expect(profitMetric).toBeDefined();
    expect(profitMetric?.value).toContain('1200');
    expect(profitMetric?.hint).toContain('Données partielles');

    const marginMetric = metrics.find(m => m.label === 'Marge %');
    expect(marginMetric).toBeDefined();
    expect(marginMetric?.value).toContain('24');
    expect(marginMetric?.value).toContain('%');
    expect(marginMetric?.hint).toBe('Données partielles');
  });

  it('displays unavailable indicator when sales profit is null', () => {
    repository.getPreview.and.returnValue(
      of({
        sales: {
          totalInvoices: 5,
          totalRevenue: 2000,
          grossProfit: undefined,
          grossMarginRate: undefined,
        },
      }),
    );
    page.selectType('sales');
    page.generateReport();

    const metrics = page.metrics();
    const profitMetric = metrics.find(m => m.label.includes('gross_profit'));
    expect(profitMetric?.value).toBe('—');
    expect(profitMetric?.hint).toBe('reports.sales.gross_profit_unavailable');
  });
});



