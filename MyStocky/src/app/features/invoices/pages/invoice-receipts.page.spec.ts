import { ComponentFixture, TestBed } from '@angular/core/testing';
import { signal, WritableSignal } from '@angular/core';
import { By } from '@angular/platform-browser';
import { provideRouter, Router } from '@angular/router';
import { DomSanitizer, SafeResourceUrl } from '@angular/platform-browser';
import { TranslateService } from '@ngx-translate/core';
import { of } from 'rxjs';
import { CurrencyService } from '../../../core/services/currency.service';
import { TranslationService } from '../../../core/services/translation.service';
import { InvoiceRepository } from '../data/invoice.repository';
import { InvoiceDetailResponse, InvoiceSummary } from '../models/invoice.model';
import { InvoiceFacadeService } from '../services/invoice-facade.service';
import { InvoiceDocumentStore } from '../stores/invoice-document.store';
import { SmpPaginationComponent } from '../../../shared/ui/smp-pagination.component';
import { InvoiceReceiptsPage } from './invoice-receipts.page';

const paidSummary: InvoiceSummary = {
  id: 'paid-1',
  numeroFacture: 'VEN-001',
  typeFacture: 'VENTE',
  rawStatus: 'PAYEE',
  dateFacture: '2026-09-28T12:34:56Z',
};

const paidInvoice: InvoiceDetailResponse = {
  id: 'paid-1',
  type: 'VENTE',
  statut: 'PAYEE',
  lignes: [{ nomProduit: 'Thé vert', quantite: 2, unite: 'PCS', prixUnitaire: 3, totalTTC: 6 }],
};

describe('InvoiceReceiptsPage', () => {
  let fixture: ComponentFixture<InvoiceReceiptsPage>;
  let facade: {
    loadByQuery: jasmine.Spy;
    invoices: () => InvoiceSummary[];
    loading: () => boolean;
    error: () => string | null;
    totalElements: () => number;
    totalPages: () => number;
    page: () => number;
    pageSize: () => number;
  };
  let repository: { getById: jasmine.Spy };
  let documents: Record<string, jasmine.Spy>;
  let safePreviewUrl: SafeResourceUrl;
  let listPage: number;
  let listTotalPages: number;
  let listTotalElements: number;
  let listedInvoices: WritableSignal<InvoiceSummary[]>;

  beforeEach(() => {
    listPage = 0;
    listTotalPages = 0;
    listTotalElements = 0;
    listedInvoices = signal<InvoiceSummary[]>([]);
    facade = {
      loadByQuery: jasmine.createSpy('loadByQuery'),
      invoices: () => listedInvoices(),
      loading: () => false,
      error: () => null,
      totalElements: () => listTotalElements,
      totalPages: () => listTotalPages,
      page: () => listPage,
      pageSize: () => 10,
    };
    repository = {
      getById: jasmine.createSpy('getById').and.returnValue(of(paidInvoice)),
    };
    documents = {
      exportA4: jasmine.createSpy('exportA4').and.returnValue(of(new Blob(['pdf']))),
      exportThermalPdf: jasmine.createSpy('exportThermalPdf').and.returnValue(of(new Blob(['thermal-pdf']))),
      exportEscPos: jasmine.createSpy('exportEscPos').and.returnValue(of(new Blob(['escpos']))),
      createPdfPreview: jasmine.createSpy('createPdfPreview').and.returnValue({ objectUrl: 'blob:receipt', resourceUrl: 'safe-receipt' }),
      releasePdfPreview: jasmine.createSpy('releasePdfPreview'),
      download: jasmine.createSpy('download'),
      printPdf: jasmine.createSpy('printPdf').and.returnValue(Promise.resolve()),
    };

    TestBed.configureTestingModule({
      imports: [InvoiceReceiptsPage],
      providers: [
        provideRouter([]),
        { provide: InvoiceFacadeService, useValue: facade },
        { provide: InvoiceRepository, useValue: repository },
        { provide: InvoiceDocumentStore, useValue: documents },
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
        { provide: TranslationService, useValue: { getCurrentLanguage: () => 'ar' } },
        { provide: CurrencyService, useValue: { format: (value?: number) => String(value ?? 0), locale: () => 'fr-TN' } },
      ],
    });
    safePreviewUrl = TestBed.inject(DomSanitizer).bypassSecurityTrustResourceUrl('blob:receipt');
    documents['createPdfPreview'].and.returnValue({ objectUrl: 'blob:receipt', resourceUrl: safePreviewUrl });
    fixture = TestBed.createComponent(InvoiceReceiptsPage);
    fixture.detectChanges();
  });

  afterEach(() => {
    fixture.destroy();
    TestBed.resetTestingModule();
  });

  it('loads only paid sales invoices from the shared paginated endpoint', () => {
    expect(facade.loadByQuery).toHaveBeenCalledWith(jasmine.objectContaining({
      page: 0,
      pageSize: 10,
      status: 'PAYEE',
      type: 'VENTE',
    }));
  });

  it('keeps the PAYEE and VENTE server filters when searching', () => {
    fixture.componentInstance.onSearch('VEN-001');

    expect(facade.loadByQuery).toHaveBeenCalledWith(jasmine.objectContaining({
      page: 0,
      status: 'PAYEE',
      type: 'VENTE',
      search: 'VEN-001',
    }));
  });

  it('paginates server results while preserving search and receipt filters', () => {
    fixture.componentInstance.onSearch('VEN-001');
    facade.loadByQuery.calls.reset();
    listedInvoices.set([paidSummary]);
    listTotalElements = 25;
    listTotalPages = 3;
    fixture.detectChanges();

    const pager = fixture.nativeElement.querySelector('.receipts-list-panel > app-smp-pagination.receipts-pagination .smp-pag-root') as HTMLElement;
    expect(pager).not.toBeNull();
    if (!pager) return;
    const buttons = pager.querySelectorAll('button') as NodeListOf<HTMLButtonElement>;
    expect(buttons.length).toBe(2);
    expect(buttons[0].disabled).toBeTrue();
    expect(buttons[1].disabled).toBeFalse();
    const list = fixture.nativeElement.querySelector('.receipt-list') as HTMLElement;
    const pagerHost = fixture.nativeElement.querySelector('app-smp-pagination.receipts-pagination') as HTMLElement;
    expect(list.compareDocumentPosition(pagerHost) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    const pagerComponent = fixture.debugElement.query(By.directive(SmpPaginationComponent)).componentInstance as SmpPaginationComponent;
    expect(pagerComponent.page).toBe(0);
    expect(pagerComponent.totalPages).toBe(3);
    expect(pagerComponent.totalElements).toBe(25);

    buttons[1].click();

    expect(facade.loadByQuery).toHaveBeenCalledWith(jasmine.objectContaining({
      page: 1,
      pageSize: 10,
      status: 'PAYEE',
      type: 'VENTE',
      search: 'VEN-001',
      sort: 'dateCreation',
      direction: 'DESC',
    }));

    listPage = 1;
    facade.loadByQuery.calls.reset();
    fixture.detectChanges();
    const previousButton = fixture.nativeElement.querySelector('.receipts-pagination .smp-pag-btn') as HTMLButtonElement;
    expect(previousButton.disabled).toBeFalse();
    previousButton.click();
    expect(facade.loadByQuery).toHaveBeenCalledWith(jasmine.objectContaining({ page: 0, status: 'PAYEE', type: 'VENTE', search: 'VEN-001' }));
  });

  it('does not show navigation controls for a single server page or an empty result', () => {
    listTotalElements = 10;
    listTotalPages = 1;
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.smp-pag-root')).toBeNull();
    expect(fixture.nativeElement.querySelector('app-business-search-toolbar .smp-pag-root')).toBeNull();

    listTotalElements = 0;
    listTotalPages = 0;
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.smp-pag-root')).toBeNull();
    expect(fixture.nativeElement.querySelector('.bst-count')).not.toBeNull();
    expect(facade.totalElements()).toBe(0);
  });

  it('shows invoice timestamps with seconds and keeps line disclosure separate from navigation', () => {
    listedInvoices.set([paidSummary]);
    expect(facade.invoices()).toEqual([paidSummary]);
    fixture.detectChanges();
    const row = fixture.nativeElement.querySelector('.receipt-row') as HTMLElement;
    expect(row).withContext(fixture.nativeElement.innerHTML).not.toBeNull();
    const timestamp = row.querySelector('.receipt-meta')?.textContent ?? '';
    expect(timestamp).toMatch(/\d{1,2}:\d{2}:\d{2}/);

    const expandButton = row.querySelector('button[aria-controls]') as HTMLButtonElement;
    const openInvoice = row.querySelector('.receipt-open-action') as HTMLButtonElement;
    expect(expandButton).not.toBeNull();
    expect(openInvoice.textContent).toContain('invoices.receipts_page.open_invoice');
    const navigate = spyOn(TestBed.inject(Router), 'navigate').and.returnValue(Promise.resolve(true));
    expandButton.click();
    fixture.detectChanges();

    expect(expandButton.getAttribute('aria-expanded')).toBe('true');
    expect(fixture.nativeElement.querySelector('.receipt-inline-lines')?.textContent).toContain('Thé vert');
    expect(fixture.componentInstance.selectedInvoice()).toBeNull();
    expect(navigate).not.toHaveBeenCalled();
    openInvoice.click();
    expect(navigate).toHaveBeenCalledWith(['/app/invoices/sale', paidSummary.id]);
    expect(repository.getById).toHaveBeenCalledWith(paidSummary.id);
  });

  it('does not request a preview for a partial payment', () => {
    fixture.componentInstance.selectReceipt({ ...paidSummary, rawStatus: 'PARTIELLEMENT_PAYEE' });

    expect(repository.getById).not.toHaveBeenCalled();
    expect(fixture.componentInstance.selectedInvoice()).toBeNull();
  });

  it('accepts a paid sale preview and rejects a non-paid result from the detail endpoint', () => {
    fixture.componentInstance.selectReceipt(paidSummary);
    expect(fixture.componentInstance.selectedInvoice()).toEqual(paidInvoice);

    repository.getById.and.returnValue(of({ ...paidInvoice, statut: 'PARTIELLEMENT_PAYEE' }));
    fixture.componentInstance.selectReceipt(paidSummary);
    expect(fixture.componentInstance.selectedInvoice()).toBeNull();
  });

  it('uses backend TTC snapshots and does not reconstruct missing historical line totals', () => {
    const page = fixture.componentInstance;
    expect(page.lineTotalTtc({ quantite: 2, prixUnitaire: 7.5, totalTTC: 17.85 })).toBe(17.85);
    expect(page.lineTotalTtc({ quantite: 2, prixUnitaire: 7.5, netHT: 15, vatAmount: 2.85 })).toBeNull();
    expect(page.lineTotalTtc({ quantite: 2, prixUnitaire: 7.5, prixTtcSaisi: true })).toBeNull();
    expect(page.linePriceBasis({ prixTtcSaisi: true })).toBe('invoices.receipts_page.price_basis_ttc');
    expect(page.linePriceBasis({ taxIncludedInPrice: false })).toBe('invoices.receipts_page.price_basis_ht');
    expect(page.linePriceBasis({})).toBe('invoices.receipts_page.price_basis_unknown');
  });

  it('uses the shared generated PDF for preview, download, and printing', async () => {
    fixture.componentInstance.selectReceipt(paidSummary);
    fixture.componentInstance.previewReceipt();
    expect(documents['exportA4']).toHaveBeenCalledWith('paid-1');
    expect(fixture.componentInstance.pdfPreviewResource()).toBe(safePreviewUrl);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.receipt-screen-copy')?.classList.contains('receipt-screen-copy-hidden')).toBeTrue();

    fixture.componentInstance.downloadReceipt();
    expect(documents['download']).toHaveBeenCalledWith(jasmine.any(Blob), 'recu-paid-1.pdf');

    fixture.componentInstance.printReceipt();
    await Promise.resolve();
    expect(documents['printPdf']).toHaveBeenCalledWith(jasmine.any(Blob));
    expect(repository.getById).toHaveBeenCalledTimes(1);
  });

  it('previews and downloads a thermal PDF without requiring a printer', () => {
    const page = fixture.componentInstance;
    page.selectReceipt(paidSummary);
    page.setPaperWidth(58);
    page.previewThermalReceipt();

    expect(documents['exportThermalPdf']).toHaveBeenCalledWith('paid-1', 58);
    expect(page.previewKind()).toBe('thermal');
    expect(page.pdfPreviewResource()).toBe(safePreviewUrl);

    page.downloadThermalPdf();
    expect(documents['download']).toHaveBeenCalledWith(jasmine.any(Blob), 'recu-paid-1-58mm.pdf');
  });

  it('downloads an ESC/POS artifact without sending it to a printer', () => {
    const page = fixture.componentInstance;
    page.selectReceipt(paidSummary);
    page.setPaperWidth(80);
    page.downloadEscPos();

    expect(documents['exportEscPos']).toHaveBeenCalledWith('paid-1', 80);
    expect(documents['download']).toHaveBeenCalledWith(jasmine.any(Blob), 'recu-paid-1-80mm.escpos');
  });

  it('releases an existing preview when changing the selected receipt', () => {
    fixture.componentInstance.selectReceipt(paidSummary);
    fixture.componentInstance.previewReceipt();
    fixture.componentInstance.selectReceipt({ ...paidSummary, id: 'paid-2', numeroFacture: 'VEN-002' });

    expect(documents['releasePdfPreview']).toHaveBeenCalledWith('blob:receipt');
    expect(fixture.componentInstance.pdfPreviewResource()).toBeNull();
  });
});
