import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { provideRouter, RouterLinkWithHref } from '@angular/router';
import { TranslateService } from '@ngx-translate/core';
import { of, EMPTY } from 'rxjs';
import { CurrencyService } from '../../../core/services/currency.service';
import { AuthSessionService } from '../../../core/services/auth-session.service';
import { InvoiceFacadeService } from '../services/invoice-facade.service';
import { InvoiceSummary } from '../models/invoice.model';
import { InvoiceDraftsPage } from './invoice-drafts.page';
import { ToastService } from '../../../core/services/toast.service';

const DRAFT: InvoiceSummary = {
  id: 'inv-draft',
  numeroFacture: 'BR-001',
  typeFacture: 'VENTE',
  rawStatus: 'EN_ATTENTE',
  totalTtc: 500,
};

const VALIDATED: InvoiceSummary = {
  id: 'inv-valid',
  numeroFacture: 'V-002',
  typeFacture: 'VENTE',
  rawStatus: 'VALIDEE',
  totalTtc: 900,
};

function createFixture(invoices: InvoiceSummary[], role: 'ADMIN' | 'AGENT' = 'ADMIN') {
  const facade = {
    invoices: (() => { const s = invoices; return () => s; })(),
    loading: () => false,
    error: () => null,
    totalElements: () => invoices.length,
    totalPages: () => 1,
    page: () => 0,
    pageSize: () => 50,
    loadByQuery: jasmine.createSpy('loadByQuery'),
    reload: jasmine.createSpy('reload'),
    deleteInvoice: jasmine.createSpy('deleteInvoice').and.returnValue(EMPTY),
  };
  const toast = jasmine.createSpyObj<ToastService>('ToastService', ['success', 'error', 'warning', 'info', 'dismiss']);

  TestBed.configureTestingModule({
    imports: [InvoiceDraftsPage],
    providers: [
      provideRouter([]),
      { provide: InvoiceFacadeService, useValue: facade },
      { provide: ToastService, useValue: toast },
      { provide: AuthSessionService, useValue: { role: () => role } },
      {
        provide: TranslateService,
        useValue: {
          currentLang: 'fr',
          onLangChange: of(null),
          onTranslationChange: of(null),
          onFallbackLangChange: of(null),
          get: (key: string) => of(key),
          instant: (key: string) => key,
        },
      },
      { provide: CurrencyService, useValue: { format: (v?: number) => String(v ?? 0) } },
    ],
  });

  const fixture: ComponentFixture<InvoiceDraftsPage> = TestBed.createComponent(InvoiceDraftsPage);
  fixture.detectChanges();
  return { fixture, facade, toast };
}

function linksOf(fixture: ComponentFixture<InvoiceDraftsPage>): RouterLinkWithHref[] {
  return fixture.debugElement.queryAll(By.directive(RouterLinkWithHref)).map((d) => d.injector.get(RouterLinkWithHref));
}

describe('InvoiceDraftsPage (U3)', () => {
  beforeEach(() => TestBed.resetTestingModule());

  it('reprend un brouillon EN_ATTENTE vers l editeur sale?invoiceId= (reprendre = editer)', () => {
    const { fixture } = createFixture([DRAFT]);
    const links = linksOf(fixture);

    const resume = links.find((l) => l.href === '/app/invoices/sale/cart?invoiceId=inv-draft');
    expect(resume).toBeDefined();
  });

  it('le brouillon EN_ATTENTE offre aussi la lecture (voir = consulter)', () => {
    const { fixture } = createFixture([DRAFT]);
    const links = linksOf(fixture);

    const view = links.find((l) => l.href === '/app/invoices/sale/inv-draft');
    expect(view).toBeDefined();
  });

  it('confirms a draft deletion through a toast after the repository completes', () => {
    const { fixture, facade, toast } = createFixture([DRAFT]);
    facade.deleteInvoice.and.returnValue(of(undefined as never));
    const page = fixture.componentInstance;

    page.promptDelete(DRAFT);
    page.confirmDelete();

    expect(toast.success).toHaveBeenCalledOnceWith('invoices.drafts.delete_success');
  });

  it('une facture validee n offre pas de reprise mais reste consultable', () => {
    const { fixture } = createFixture([VALIDATED]);
    const links = linksOf(fixture);

    const resume = links.find((l) => l.href === '/app/invoices/sale/cart?invoiceId=inv-valid');
    expect(resume).toBeUndefined();

    const view = links.find((l) => l.href === '/app/invoices/sale/inv-valid');
    expect(view).toBeDefined();
  });

  it('un Agent ouvre le détail du brouillon sans reprendre le paiement directement', () => {
    const { fixture } = createFixture([DRAFT], 'AGENT');
    const links = linksOf(fixture);
    expect(links.find((link) => link.href === '/app/invoices/sale/cart?invoiceId=inv-draft')).toBeUndefined();
    expect(links.find((link) => link.href === '/app/invoices/sale/inv-draft')).toBeDefined();
  });

  it('charge uniquement les brouillons EN_ATTENTE', () => {
    const { facade } = createFixture([DRAFT]);
    expect(facade.loadByQuery).toHaveBeenCalledWith({ page: 0, pageSize: 50, status: 'EN_ATTENTE' });
  });
});
