import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, Router } from '@angular/router';
import { TranslateService } from '@ngx-translate/core';
import { Subject } from 'rxjs';
import ar from '../../../../assets/i18n/ar.json';
import en from '../../../../assets/i18n/en.json';
import fr from '../../../../assets/i18n/fr.json';
import { AuthSessionService } from '../../../core/services/auth-session.service';
import { BarcodeScannerService } from '../../../core/services/barcode-scanner.service';
import { CartDraftStorageService } from '../../../core/services/cart-draft-storage.service';
import { CurrencyService } from '../../../core/services/currency.service';
import { ToastService } from '../../../core/services/toast.service';
import { UserContextService } from '../../../core/services/user-context.service';
import { ProductRepository } from '../../products/data/product.repository';
import { InvoiceRepository } from '../data/invoice.repository';
import { InvoiceKeyboardShortcutsService } from '../services/invoice-keyboard-shortcuts.service';
import { InvoiceFacade } from '../services/domain/invoice-facade.service';
import { InvoiceDomainService } from '../services/domain/invoice-domain.service';
import { InvoiceInventoryLineService } from '../services/invoice-inventory-line.service';
import { InvoiceIntentFactory } from '../services/invoice-intent.factory';
import { ReceiptActionService } from '../../../core/services/receipt-action.service';
import { CustomerRepository } from '../../admin/services/customer.repository';
import { ServiceRegistry } from '../services/service-registry.service';
import { StockResolver } from '../services/stock-resolver.service';
import { SalesInvoicePage } from './sales-invoice.page';

const translations: Record<string, Record<string, unknown>> = { fr, en, ar };

function createTranslateStub() {
  const languageChanges = new Subject<{ lang: string }>();
  let language = 'fr';

  return {
    service: {
      onLangChange: languageChanges,
      instant: (key: string): string => {
        let value: unknown = translations[language];
        for (const segment of key.split('.')) {
          if (typeof value !== 'object' || value === null || !(segment in value)) return key;
          value = (value as Record<string, unknown>)[segment];
        }
        return typeof value === 'string' ? value : key;
      },
    },
    changeLanguage: (nextLanguage: string) => {
      language = nextLanguage;
      languageChanges.next({ lang: nextLanguage });
    },
  };
}

describe('Invoice presentation language reactivity', () => {
  afterEach(() => TestBed.resetTestingModule());

  it('updates invoice heading and draft description when the language changes', () => {
    const translate = createTranslateStub();
    const facade = {
      createdInvoice: signal(null),
      paymentMode: 'ESPECES',
      activeStep: signal(1),
      lines: signal([]),
    };

    TestBed.configureTestingModule({
      providers: [
        { provide: InvoiceFacade, useValue: facade },
        { provide: ActivatedRoute, useValue: { snapshot: { queryParamMap: { get: () => null } } } },
        { provide: Router, useValue: {} },
        { provide: ProductRepository, useValue: {} },
        { provide: TranslateService, useValue: translate.service },
        { provide: InvoiceKeyboardShortcutsService, useValue: {} },
        { provide: BarcodeScannerService, useValue: {} },
        { provide: CartDraftStorageService, useValue: {} },
        { provide: UserContextService, useValue: {} },
        { provide: AuthSessionService, useValue: {} },
      ],
    });

    const page = TestBed.runInInjectionContext(() => new SalesInvoicePage());
    expect(page.pageTitle()).toBe(fr.invoices.sale_page.header_title);
    expect(page.pageDescription()).toBe(`${fr.invoices.sale_page.status_draft} • ${fr.invoices.sale_page.detail_draft}`);

    translate.changeLanguage('en');
    expect(page.pageTitle()).toBe(en.invoices.sale_page.header_title);
    expect(page.pageDescription()).toBe(`${en.invoices.sale_page.status_draft} • ${en.invoices.sale_page.detail_draft}`);

    translate.changeLanguage('ar');
    expect(page.pageTitle()).toBe(ar.invoices.sale_page.header_title);
    expect(page.pageDescription()).toBe(`${ar.invoices.sale_page.status_draft} • ${ar.invoices.sale_page.detail_draft}`);
  });

  it('updates the counter-customer placeholder when the language changes', () => {
    const translate = createTranslateStub();
    TestBed.configureTestingModule({
      providers: [
        { provide: InvoiceDomainService, useValue: {} },
        { provide: InvoiceRepository, useValue: {} },
        { provide: InvoiceIntentFactory, useValue: {} },
        { provide: InvoiceInventoryLineService, useValue: {} },
        { provide: StockResolver, useValue: {} },
        { provide: ServiceRegistry, useValue: {} },
        { provide: AuthSessionService, useValue: {} },
        { provide: TranslateService, useValue: translate.service },
        { provide: CurrencyService, useValue: {} },
        { provide: ToastService, useValue: {} },
        { provide: CartDraftStorageService, useValue: {} },
        { provide: ReceiptActionService, useValue: {} },
        { provide: CustomerRepository, useValue: {} },
      ],
    });

    const facade = TestBed.inject(InvoiceFacade);
    expect(facade.customerLabel()).toBe(fr.invoices.sale_page.meta_customer_ph);

    translate.changeLanguage('en');
    expect(facade.customerLabel()).toBe(en.invoices.sale_page.meta_customer_ph);

    translate.changeLanguage('ar');
    expect(facade.customerLabel()).toBe(ar.invoices.sale_page.meta_customer_ph);
  });
});
