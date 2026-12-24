import { TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { TranslationService } from '../../../core/services/translation.service';
import { InvoiceRepository } from '../data/invoice.repository';
import { InvoiceDocumentService } from './invoice-document.service';

describe('InvoiceDocumentService', () => {
  let service: InvoiceDocumentService;
  let language: 'fr' | 'en' | 'ar';
  let repository: Record<string, jasmine.Spy>;

  beforeEach(() => {
    language = 'fr';
    repository = {
      exportReceipt: jasmine.createSpy('exportReceipt').and.returnValue(of(new Blob(['a4']))),
      exportThermalReceiptPdf: jasmine.createSpy('exportThermalReceiptPdf').and.returnValue(of(new Blob(['thermal']))),
      exportThermalReceiptEscPos: jasmine.createSpy('exportThermalReceiptEscPos').and.returnValue(of(new Blob(['escpos']))),
    };
    TestBed.configureTestingModule({
      providers: [
        { provide: InvoiceRepository, useValue: repository },
        { provide: TranslationService, useValue: { getCurrentLanguage: () => language } },
      ],
    });
    service = TestBed.inject(InvoiceDocumentService);
  });

  afterEach(() => TestBed.resetTestingModule());

  it('passes the active FR/EN/AR language explicitly to the shared document generators', () => {
    for (const current of ['fr', 'en', 'ar'] as const) {
      language = current;
      service.exportA4('invoice-1').subscribe();
      service.exportThermalPdf('invoice-1', 58).subscribe();
      service.exportEscPos('invoice-1', 80).subscribe();
    }

    for (const [index, current] of ['fr', 'en', 'ar'].entries()) {
      expect(repository['exportReceipt'].calls.argsFor(index)).toEqual(['invoice-1', {
        includeQr: true, notes: undefined, language: current,
      }]);
      expect(repository['exportThermalReceiptPdf'].calls.argsFor(index)).toEqual(['invoice-1', {
        language: current, paperWidthMm: 58,
      }]);
      expect(repository['exportThermalReceiptEscPos'].calls.argsFor(index)).toEqual(['invoice-1', {
        language: current, paperWidthMm: 80,
      }]);
    }
  });

  it('keeps preview URL lifetime under explicit caller control', () => {
    const created = service.createPdfPreview(new Blob(['pdf']));
    expect(created.objectUrl).toMatch(/^blob:/);
    expect(created.resourceUrl).toBeTruthy();
    spyOn(URL, 'revokeObjectURL');

    service.releasePdfPreview(created.objectUrl);

    expect(URL.revokeObjectURL).toHaveBeenCalledWith(created.objectUrl);
  });
});
