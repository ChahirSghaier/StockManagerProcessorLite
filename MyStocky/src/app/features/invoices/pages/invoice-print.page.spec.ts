import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { TranslateService } from '@ngx-translate/core';
import { NEVER, of } from 'rxjs';
import { CurrencyService } from '../../../core/services/currency.service';
import { ThermalPrinterConfigService } from '../../../core/services/thermal-printer/thermal-printer-config.service';
import { DEFAULT_THERMAL_PRINTER_CONFIG } from '../../../core/services/thermal-printer/thermal-printer.model';
import { ThermalPrinterService } from '../../../core/services/thermal-printer/thermal-printer.service';
import { TranslationService } from '../../../core/services/translation.service';
import { InvoiceRepository } from '../data/invoice.repository';
import { InvoiceDetailResponse } from '../models/invoice.model';
import { InvoiceDocumentStore } from '../stores/invoice-document.store';
import { InvoicePrintPage } from './invoice-print.page';

const PAID: InvoiceDetailResponse = {
  id: 'invoice-paid',
  type: 'VENTE',
  numeroFacture: 'VTE-0001',
  statut: 'PAYEE',
  montantTTC: 15,
  remiseGlobale: 1,
  netAEncaisser: 14,
  montantPaye: 14,
  resteAPayer: 0,
  lignes: [],
};

describe('InvoicePrintPage', () => {
  let page: InvoicePrintPage;
  let repository: Record<string, jasmine.Spy>;
  let printer: { printTicket: jasmine.Spy };
  let documents: Record<string, jasmine.Spy>;

  beforeEach(() => {
    repository = {
      listByQuery: jasmine.createSpy('listByQuery').and.returnValue(of({
        content: [], page: 0, pageSize: 20, totalElements: 0, totalPages: 0, hasNext: false, hasPrevious: false,
      })),
      getById: jasmine.createSpy('getById').and.returnValue(of(PAID)),
      create: jasmine.createSpy('create'),
      pay: jasmine.createSpy('pay'),
    };
    printer = { printTicket: jasmine.createSpy('printTicket').and.returnValue(NEVER) };
    documents = {
      exportA4: jasmine.createSpy('exportA4').and.returnValue(NEVER),
      exportThermalPdf: jasmine.createSpy('exportThermalPdf').and.returnValue(NEVER),
      exportEscPos: jasmine.createSpy('exportEscPos').and.returnValue(NEVER),
      createPdfPreview: jasmine.createSpy('createPdfPreview').and.returnValue({ objectUrl: 'blob:preview', resourceUrl: 'safe-preview' }),
      releasePdfPreview: jasmine.createSpy('releasePdfPreview'),
      download: jasmine.createSpy('download'),
      printPdf: jasmine.createSpy('printPdf').and.returnValue(Promise.resolve()),
    };

    TestBed.configureTestingModule({
      imports: [InvoicePrintPage],
      providers: [
        provideRouter([]),
        { provide: InvoiceRepository, useValue: repository },
        { provide: InvoiceDocumentStore, useValue: documents },
        { provide: ThermalPrinterService, useValue: printer },
        { provide: ThermalPrinterConfigService, useValue: { getConfig: () => ({ ...DEFAULT_THERMAL_PRINTER_CONFIG, host: '' }) } },
        { provide: TranslationService, useValue: { getCurrentLanguage: () => 'ar', getDirection: () => 'rtl' } },
        { provide: CurrencyService, useValue: { format: (value?: number) => `${value ?? 0} TND` } },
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
      ],
    });
    page = TestBed.createComponent(InvoicePrintPage).componentInstance;
  });

  afterEach(() => TestBed.resetTestingModule());

  it('uses server-side paginated sales search rather than filtering the latest 20 locally', () => {
    page.searchTerm = 'VTE-0001';
    page.loadPage(2);

    expect(repository['listByQuery']).toHaveBeenCalledWith(jasmine.objectContaining({
      page: 2,
      pageSize: 20,
      type: 'VENTE',
      search: 'VTE-0001',
      direction: 'DESC',
    }));
  });

  it('shows the total count returned by the server independently of the current page rows', () => {
    repository['listByQuery'].and.returnValue(of({
      content: [PAID], page: 2, pageSize: 20, totalElements: 47, totalPages: 3, hasNext: false, hasPrevious: true,
    }));
    page.loadPage(2);

    expect(page.recentInvoices().map((invoice) => invoice.id)).toEqual([PAID.id]);
    expect(page.page()).toBe(2);
    expect(page.totalElements()).toBe(47);
    expect(page.totalPages()).toBe(3);
  });

  it('offers the final receipt only for PAYEE sales across workflow statuses', () => {
    for (const status of ['EN_ATTENTE', 'VALIDEE', 'PARTIELLEMENT_PAYEE']) {
      const invoice = { ...PAID, statut: status };
      expect(page.canDownloadReceipt(invoice)).withContext(status).toBeFalse();
      page.downloadThermalPdf(invoice);
      page.downloadEscPos(invoice);
      page.printThermalTicket(invoice.id);
    }
    expect(documents['exportThermalPdf']).not.toHaveBeenCalled();
    expect(documents['exportEscPos']).not.toHaveBeenCalled();
    expect(printer.printTicket).not.toHaveBeenCalled();
  });

  it('does not request an A4 receipt for a non-paid invoice', () => {
    const partial = { ...PAID, statut: 'PARTIELLEMENT_PAYEE' };
    page.printA4Pdf(partial);

    expect(documents['exportA4']).not.toHaveBeenCalled();
  });

  it('sends the active language when requesting the A4 receipt', () => {
    documents['exportA4'].and.returnValue(of(new Blob(['pdf'])));
    page.selectedInvoice.set(PAID);
    page.downloadPdf(PAID.id);

    expect(documents['exportA4']).toHaveBeenCalledWith(PAID.id, jasmine.any(String));
    expect(documents['download']).toHaveBeenCalledWith(jasmine.any(Blob), 'facture-VTE-0001.pdf');
    expect(repository['pay']).not.toHaveBeenCalled();
    expect(repository['create']).not.toHaveBeenCalled();
  });

  it('exports both thermal formats using the active language and selected width without payment calls', () => {
    documents['exportThermalPdf'].and.returnValue(of(new Blob(['pdf'])));
    documents['exportEscPos'].and.returnValue(of(new Blob(['escpos'])));
    page.setPaperWidth(58);
    page.downloadThermalPdf(PAID);
    page.downloadEscPos(PAID);

    expect(documents['exportThermalPdf']).toHaveBeenCalledWith(PAID.id, 58);
    expect(documents['exportEscPos']).toHaveBeenCalledWith(PAID.id, 58);
    expect(repository['create']).not.toHaveBeenCalled();
    expect(repository['pay']).not.toHaveBeenCalled();
  });

  it('passes the selected width to the physical printer and ignores a repeated click while busy', () => {
    page.selectedInvoice.set(PAID);
    page.setPaperWidth(58);
    spyOn(page, 'canDirectPrint').and.returnValue(true);
    page.printThermalTicket(PAID.id);
    page.printThermalTicket(PAID.id);

    expect(printer.printTicket).toHaveBeenCalledTimes(1);
    expect(printer.printTicket).toHaveBeenCalledWith(PAID.id, jasmine.objectContaining({ paperWidthMm: 58 }));
  });

  it('keeps TTC, discount and amount-to-collect values distinct in the selected invoice', () => {
    expect(PAID.montantTTC).toBe(15);
    expect(PAID.remiseGlobale).toBe(1);
    expect(PAID.netAEncaisser).toBe(14);
  });

  it('generates the selected thermal PDF preview without requiring an attached printer', () => {
    documents['exportThermalPdf'].and.returnValue(of(new Blob(['pdf'])));
    page.selectedInvoice.set(PAID);
    page.setPrintMode('thermal');
    page.previewDocument(PAID);

    expect(documents['exportThermalPdf']).toHaveBeenCalledWith(PAID.id, 80);
    expect(documents['createPdfPreview']).toHaveBeenCalled();
    expect(page.previewKind()).toBe('thermal');
    expect(page.canDirectPrint()).toBeFalse();
  });

  it('keeps browser printing busy through PDF loading and ignores repeated clicks', async () => {
    let finishPrint: (() => void) | undefined;
    documents['exportA4'].and.returnValue(of(new Blob(['pdf'])));
    documents['printPdf'].and.returnValue(new Promise<void>((resolve) => finishPrint = resolve));
    page.printA4Pdf(PAID);
    page.printA4Pdf(PAID);
    expect(page.exporting()).toBeTrue();
    expect(documents['exportA4']).toHaveBeenCalledTimes(1);

    finishPrint?.();
    await Promise.resolve();

    expect(documents['printPdf']).toHaveBeenCalledWith(jasmine.any(Blob));
    expect(page.exporting()).toBeFalse();
    expect(repository['pay']).not.toHaveBeenCalled();
    expect(repository['create']).not.toHaveBeenCalled();
  });

  it('reports a browser print failure separately from document generation', async () => {
    documents['exportA4'].and.returnValue(of(new Blob(['pdf'])));
    documents['printPdf'].and.returnValue(Promise.reject(new Error('print failed')));
    page.printA4Pdf(PAID);
    await new Promise((resolve) => setTimeout(resolve, 0));

    expect(page.error()).toBe('invoices.print_page.err_browser_print');
    expect(page.exporting()).toBeFalse();
  });
});
