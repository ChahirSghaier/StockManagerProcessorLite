import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { TranslateService } from '@ngx-translate/core';
import { of } from 'rxjs';
import { ApiUrlService } from '../../../core/services/api-url.service';
import { CurrencyService } from '../../../core/services/currency.service';
import { TranslationService } from '../../../core/services/translation.service';
import { InvoiceDocumentStore } from '../stores/invoice-document.store';
import { InvoiceReceiptsPage } from './invoice-receipts.page';

describe('InvoiceReceiptsPage pagination integration', () => {
  let fixture: ComponentFixture<InvoiceReceiptsPage>;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [InvoiceReceiptsPage],
      providers: [
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: ApiUrlService, useValue: { url: (path: string) => `/api${path}` } },
        { provide: TranslationService, useValue: { getCurrentLanguage: () => 'fr' } },
        {
          provide: TranslateService,
          useValue: {
            currentLang: 'fr',
            onLangChange: of(null),
            onTranslationChange: of(null),
            onFallbackLangChange: of(null),
            get: (key: string, params?: Record<string, unknown>) => of(
              key === 'shared.data_table_page' ? `${params?.['page']} / ${params?.['total']}` :
                key === 'shared.data_table_results' ? `${params?.['count']}` : key,
            ),
            instant: (key: string) => key,
          },
        },
        { provide: CurrencyService, useValue: { format: (value?: number) => String(value ?? 0), locale: () => 'fr-TN' } },
        {
          provide: InvoiceDocumentStore,
          useValue: { releasePdfPreview: () => undefined },
        },
      ],
    });

    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(InvoiceReceiptsPage);
  });

  afterEach(() => {
    fixture.destroy();
    http.verify();
    TestBed.resetTestingModule();
  });

  it('renders server pagination and navigates with the active receipt filters and search', () => {
    const invoices = (first: number, count: number) => Array.from({ length: count }, (_, index) => ({
      id: `receipt-${first + index}`,
      type: 'VENTE',
      statut: 'PAYEE',
      lignes: [],
    }));

    fixture.detectChanges();

    const initial = http.expectOne((request) => request.url === '/api/factures');
    expect(initial.request.params.get('page')).toBe('0');
    expect(initial.request.params.get('pageSize')).toBe('10');
    expect(initial.request.params.get('statut')).toBe('PAYEE');
    expect(initial.request.params.get('type')).toBe('VENTE');
    initial.flush({
      content: invoices(1, 10),
      page: 0,
      pageSize: 10,
      totalElements: 14,
      totalPages: 2,
      hasNext: true,
      hasPrevious: false,
    });
    fixture.detectChanges();

    const receiptRows = fixture.nativeElement.querySelectorAll('.receipt-row') as NodeListOf<HTMLElement>;
    expect(receiptRows.length).toBe(10);
    expect(receiptRows[0].querySelector('.receipt-reference')?.textContent).toContain('receipt-1');

    let pager = fixture.nativeElement.querySelector('.receipts-list-panel > app-smp-pagination.receipts-pagination .smp-pag-root') as HTMLElement;
    expect(pager).not.toBeNull();
    expect(pager.textContent).toContain('1 / 2');

    fixture.componentInstance.onSearch('INV-');
    fixture.detectChanges();

    const searchRequest = http.expectOne((request) => request.url === '/api/factures');
    expect(searchRequest.request.params.get('page')).toBe('0');
    expect(searchRequest.request.params.get('search')).toBe('INV-');
    expect(searchRequest.request.params.get('statut')).toBe('PAYEE');
    expect(searchRequest.request.params.get('type')).toBe('VENTE');
    searchRequest.flush({
      content: invoices(1, 10),
      page: 0,
      pageSize: 10,
      totalElements: 14,
      totalPages: 2,
      hasNext: true,
      hasPrevious: false,
    });
    fixture.detectChanges();

    pager = fixture.nativeElement.querySelector('.receipts-list-panel > app-smp-pagination.receipts-pagination .smp-pag-root') as HTMLElement;
    const nextButton = pager.querySelectorAll('button')[1] as HTMLButtonElement;
    expect(nextButton.disabled).toBeFalse();
    nextButton.click();
    fixture.detectChanges();

    const nextPageRequest = http.expectOne((request) => request.url === '/api/factures');
    expect(nextPageRequest.request.params.get('page')).toBe('1');
    expect(nextPageRequest.request.params.get('pageSize')).toBe('10');
    expect(nextPageRequest.request.params.get('search')).toBe('INV-');
    expect(nextPageRequest.request.params.get('statut')).toBe('PAYEE');
    expect(nextPageRequest.request.params.get('type')).toBe('VENTE');
    nextPageRequest.flush({
      content: invoices(11, 4),
      page: 1,
      pageSize: 10,
      totalElements: 14,
      totalPages: 2,
      hasNext: true,
      hasPrevious: true,
    });
    fixture.detectChanges();

    pager = fixture.nativeElement.querySelector('.receipts-list-panel > app-smp-pagination.receipts-pagination .smp-pag-root') as HTMLElement;
    expect(pager.textContent).toContain('2 / 2');
    expect((pager.querySelectorAll('button')[0] as HTMLButtonElement).disabled).toBeFalse();
  });
});
