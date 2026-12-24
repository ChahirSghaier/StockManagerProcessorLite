import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { ApiUrlService } from '../../../core/services/api-url.service';
import { TranslationService, SupportedLanguage } from '../../../core/services/translation.service';
import { InvoiceRepository } from './invoice.repository';

describe('InvoiceRepository', () => {
  let repository: InvoiceRepository;
  let http: HttpTestingController;
  let activeLanguage: SupportedLanguage;

  beforeEach(() => {
    activeLanguage = 'fr';
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        InvoiceRepository,
        { provide: ApiUrlService, useValue: { url: (path: string) => `/api${path}` } },
        { provide: TranslationService, useValue: { getCurrentLanguage: () => activeLanguage } },
      ],
    });
    repository = TestBed.inject(InvoiceRepository);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('sends status, sale type, search, and pagination to the server', () => {
    repository.listByQuery({
      page: 0,
      pageSize: 20,
      status: 'PAYEE',
      type: 'VENTE',
      search: 'VEN-001',
    }).subscribe();

    const request = http.expectOne((candidate) => candidate.url === '/api/factures');
    expect(request.request.method).toBe('GET');
    expect(request.request.params.get('statut')).toBe('PAYEE');
    expect(request.request.params.get('type')).toBe('VENTE');
    expect(request.request.params.get('search')).toBe('VEN-001');
    expect(request.request.params.get('page')).toBe('0');
    expect(request.request.params.get('pageSize')).toBe('20');
    request.flush({ content: [], page: 0, pageSize: 20, totalElements: 0, totalPages: 0, hasNext: false, hasPrevious: false });
  });

  it('preserves server pagination metadata while mapping invoice content', () => {
    let result: any;
    repository.listByQuery({ page: 1, pageSize: 20, status: 'PAYEE', type: 'VENTE' }).subscribe(page => result = page);
    const request = http.expectOne(candidate => candidate.url === '/api/factures');
    request.flush({
      content: [{ id: 'invoice-1', type: 'VENTE', statut: 'PAYEE', lignes: [] }],
      page: 1,
      pageSize: 20,
      totalElements: 45,
      totalPages: 3,
      hasNext: true,
      hasPrevious: true,
    });

    expect(result.page).toBe(1);
    expect(result.pageSize).toBe(20);
    expect(result.totalElements).toBe(45);
    expect(result.totalPages).toBe(3);
    expect(result.hasNext).toBeTrue();
    expect(result.hasPrevious).toBeTrue();
    expect(result.content[0].id).toBe('invoice-1');
  });

  it('sends an explicit selected language with receipt export payloads', () => {
    const languages: SupportedLanguage[] = ['fr', 'en', 'ar'];

    for (const language of languages) {
      repository.exportReceipt('invoice-' + language, {
        includeQr: true,
        notes: 'receipt note',
        language,
      }).subscribe();

      const request = http.expectOne(`/api/export/factures/invoice-${language}/receipt`);
      expect(request.request.method).toBe('POST');
      expect(request.request.body).toEqual({ includeQr: true, notes: 'receipt note', language });
      request.flush(new Blob(['pdf'], { type: 'application/pdf' }));
    }
  });

  it('keeps legacy note callers on the active language', () => {
    activeLanguage = 'ar';
    repository.exportReceipt('legacy-invoice', 'Arabic note').subscribe();

    const request = http.expectOne('/api/export/factures/legacy-invoice/receipt');
    expect(request.request.body).toEqual({ includeQr: true, notes: 'Arabic note', language: 'ar' });
    request.flush(new Blob(['pdf'], { type: 'application/pdf' }));
  });
});
