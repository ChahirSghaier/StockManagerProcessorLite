import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { TranslateService } from '@ngx-translate/core';
import { EMPTY, Subject, of } from 'rxjs';
import ar from '../../../../assets/i18n/ar.json';
import en from '../../../../assets/i18n/en.json';
import fr from '../../../../assets/i18n/fr.json';
import { AuthSessionService } from '../../../core/services/auth-session.service';
import { CurrencyService } from '../../../core/services/currency.service';
import { ToastService } from '../../../core/services/toast.service';
import { InvoiceSummary } from '../models/invoice.model';
import { InvoiceFacadeService } from '../services/invoice-facade.service';
import { InvoiceHistoryPage } from './invoice-history.page';

describe('InvoiceHistoryPage pagination integration', () => {
  let fixture: ComponentFixture<InvoiceHistoryPage>;
  let loadByQuery: jasmine.Spy;
  let activeLanguage: 'fr' | 'en' | 'ar';
  let languageChanges: Subject<{ lang: string; translations: Record<string, unknown> }>;
  const invoices = signal<InvoiceSummary[]>([]);
  const page = signal(0);
  const totalElements = signal(14);
  const totalPages = signal(2);
  const translations: Record<string, Record<string, unknown>> = { fr, en, ar };

  function translationFor(key: string, params?: Record<string, unknown>): string {
    if (key === 'shared.data_table_page') return `${params?.['page']} / ${params?.['total']}`;
    if (key === 'shared.data_table_results') return `${params?.['count']}`;
    let value: unknown = translations[activeLanguage];
    for (const segment of key.split('.')) {
      if (typeof value !== 'object' || value === null || !(segment in value)) return key;
      value = (value as Record<string, unknown>)[segment];
    }
    return typeof value === 'string' ? value : key;
  }

  beforeEach(() => {
    activeLanguage = 'fr';
    languageChanges = new Subject();
    invoices.set(Array.from({ length: 10 }, (_, index) => ({
      id: `invoice-${index + 1}`,
      typeFacture: 'VENTE' as const,
      rawStatus: 'PAYEE',
      totalTtc: 12,
    })));
    page.set(0);
    totalElements.set(14);
    totalPages.set(2);
    loadByQuery = jasmine.createSpy('loadByQuery');

    TestBed.configureTestingModule({
      imports: [InvoiceHistoryPage],
      providers: [
        provideRouter([]),
        {
          provide: InvoiceFacadeService,
          useValue: {
            loadByQuery,
            invoices,
            loading: () => false,
            error: () => null,
            totalElements,
            totalPages,
            page,
            pageSize: () => 10,
          },
        },
        { provide: AuthSessionService, useValue: { role: () => 'ADMIN' } },
        { provide: ToastService, useValue: { error: jasmine.createSpy('error') } },
        { provide: CurrencyService, useValue: { format: (value?: number) => String(value ?? 0) } },
        {
          provide: TranslateService,
          useValue: {
            currentLang: 'fr',
            onLangChange: languageChanges,
            onTranslationChange: EMPTY,
            onFallbackLangChange: EMPTY,
            get: (key: string, params?: Record<string, unknown>) => of(translationFor(key, params)),
            instant: (key: string, params?: Record<string, unknown>) => translationFor(key, params),
            getParsedResult: (translation: string) => translation,
          },
        },
      ],
    });

    fixture = TestBed.createComponent(InvoiceHistoryPage);
    fixture.detectChanges();
  });

  afterEach(() => {
    fixture.destroy();
    TestBed.resetTestingModule();
  });

  it('renders the pager below the invoice table and navigates with search and source preserved', () => {
    const rows = fixture.nativeElement.querySelectorAll('.invoice-table .row:not(.head)') as NodeListOf<HTMLElement>;
    expect(rows.length).toBe(10);

    const pager = fixture.nativeElement.querySelector('.history-card > app-smp-pagination.history-pagination .smp-pag-root') as HTMLElement;
    expect(pager).not.toBeNull();
    expect(pager.textContent).toContain('1 / 2');
    expect(fixture.nativeElement.querySelector('app-business-search-toolbar .smp-pag-root')).toBeNull();

    const list = fixture.nativeElement.querySelector('.invoice-table') as HTMLElement;
    const pagerHost = fixture.nativeElement.querySelector('app-smp-pagination.history-pagination') as HTMLElement;
    expect(list.compareDocumentPosition(pagerHost) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();

    fixture.componentInstance.search.set('FACT-14');
    fixture.componentInstance.source.set('POS');
    (pager.querySelectorAll('button')[1] as HTMLButtonElement).click();

    expect(loadByQuery).toHaveBeenCalledWith(jasmine.objectContaining({
      page: 1,
      pageSize: 10,
      search: 'FACT-14',
      source: 'POS',
    }));
  });

  it('hides navigation when the server reports a single page', () => {
    totalElements.set(10);
    totalPages.set(1);
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('.smp-pag-root')).toBeNull();
  });

  it('uses the translated drafts label in the history navigation', () => {
    const draftsLink = fixture.nativeElement.querySelector('a[routerLink="/app/invoices/drafts"]') as HTMLAnchorElement;

    expect(draftsLink.textContent?.trim()).toBe(fr.invoices.drafts.eyebrow);

    activeLanguage = 'en';
    languageChanges.next({ lang: 'en', translations: en });
    fixture.detectChanges();
    expect(draftsLink.textContent?.trim()).toBe(en.invoices.drafts.eyebrow);

    activeLanguage = 'ar';
    languageChanges.next({ lang: 'ar', translations: ar });
    fixture.detectChanges();
    expect(draftsLink.textContent?.trim()).toBe(ar.invoices.drafts.eyebrow);
  });
});
