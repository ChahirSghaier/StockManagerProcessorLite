import { ChangeDetectorRef } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, Router } from '@angular/router';
import { TranslateService } from '@ngx-translate/core';
import { EMPTY } from 'rxjs';
import { AuthSessionService } from '../../../core/services/auth-session.service';
import { CurrencyService } from '../../../core/services/currency.service';
import { ToastService } from '../../../core/services/toast.service';
import { InvoiceFacadeService } from '../services/invoice-facade.service';
import { InvoiceHistoryPage } from './invoice-history.page';

describe('InvoiceHistoryPage pagination', () => {
  let facade: { loadByQuery: jasmine.Spy };
  let page: InvoiceHistoryPage;

  beforeEach(() => {
    facade = { loadByQuery: jasmine.createSpy('loadByQuery') };
    TestBed.configureTestingModule({
      providers: [
        { provide: InvoiceFacadeService, useValue: facade },
        { provide: AuthSessionService, useValue: { role: () => 'ADMIN' } },
        { provide: ActivatedRoute, useValue: { queryParamMap: EMPTY } },
        { provide: Router, useValue: { navigate: jasmine.createSpy('navigate') } },
        { provide: TranslateService, useValue: { onLangChange: EMPTY, instant: (key: string) => key } },
        { provide: ToastService, useValue: { error: jasmine.createSpy('error') } },
        { provide: CurrencyService, useValue: { format: (value?: number) => String(value ?? 0) } },
        { provide: ChangeDetectorRef, useValue: { markForCheck: jasmine.createSpy('markForCheck') } },
      ],
    });
    page = TestBed.runInInjectionContext(() => new InvoiceHistoryPage());
  });

  afterEach(() => TestBed.resetTestingModule());

  it('uses ten rows per server page and preserves search and source on navigation', () => {
    page.search.set('FACT-17');
    page.source.set('POS');

    page.changePage(1);

    expect(facade.loadByQuery).toHaveBeenCalledWith(jasmine.objectContaining({
      page: 1,
      pageSize: 10,
      search: 'FACT-17',
      source: 'POS',
    }));
  });

  it('resets to the first server page when the search changes', () => {
    page.source.set('POS');

    page.onSearch('FACT-17');

    expect(facade.loadByQuery).toHaveBeenCalledWith(jasmine.objectContaining({
      page: 0,
      pageSize: 10,
      search: 'FACT-17',
      source: 'POS',
    }));
  });
});
