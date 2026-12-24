import { ComponentFixture, TestBed, fakeAsync, tick } from '@angular/core/testing';
import { ActivatedRoute } from '@angular/router';
import { TranslateService } from '@ngx-translate/core';
import { NEVER, of, Subject, throwError } from 'rxjs';
import { HttpErrorResponse } from '@angular/common/http';
import { CurrencyService } from '../../../core/services/currency.service';
import { InvoiceRepository } from '../data/invoice.repository';
import { InvoiceIntentFactory } from '../services/invoice-intent.factory';
import { InvoiceSummary } from '../models/invoice.model';
import { LocationStore } from '../../stock/stores/location.store';
import { InvoiceReturnPage } from './invoice-return.page';
import frMessages from '../../../../assets/i18n/fr.json';
import enMessages from '../../../../assets/i18n/en.json';
import arMessages from '../../../../assets/i18n/ar.json';

const REPRESENTATIVE = [
  { rawStatus: 'VALIDEE', paymentStatus: 'UNPAID', tone: 'primary' },
  { rawStatus: 'PAYEE', paymentStatus: 'PAID', tone: 'success' },
  { rawStatus: 'PARTIELLEMENT_PAYEE', paymentStatus: 'PARTIALLY_PAID', tone: 'warning' },
];

function summary(index: number, rawStatus: string, paymentStatus: string): InvoiceSummary {
  return {
    id: `inv-${index}`,
    numeroFacture: `V-00${index}`,
    typeFacture: 'VENTE',
    rawStatus,
    paymentStatus,
    totalTtc: 100,
  };
}

function pageOf(items: InvoiceSummary[]) {
  return {
    content: items,
    page: 0,
    pageSize: 12,
    totalElements: items.length,
    totalPages: 1,
    hasNext: false,
    hasPrevious: false,
  };
}

function invoiceDetail(id = 'inv-0', type: string = 'VENTE', status = 'VALIDEE') {
  return {
    id,
    numeroFacture: `V-${id}`,
    type,
    statut: status,
    lignes: [{ produitId: 'P1', nomProduit: 'Produit 1', unite: 'PIECE', quantite: 8, prixUnitaire: 10, sousTotal: 80, localisation: 'LOC-1' }],
    historiqueRetours: [],
  } as any;
}

function createFixture(items: InvoiceSummary[], locations: any[] = []) {
  const repository = jasmine.createSpyObj<InvoiceRepository>('InvoiceRepository', ['list', 'getById', 'registerReturn', 'cancelReturn']);
  repository.list.and.returnValue(of(pageOf(items)) as never);
  repository.getById.and.returnValue(of(null) as never);
  repository.registerReturn.and.returnValue(of(invoiceDetail()) as never);
  repository.cancelReturn.and.returnValue(of(invoiceDetail()) as never);
  const intentFactory = {
    return: jasmine.createSpy('return'),
    returnCancellation: jasmine.createSpy('returnCancellation'),
  } as unknown as InvoiceIntentFactory;

  TestBed.configureTestingModule({
    imports: [InvoiceReturnPage],
    providers: [
      { provide: InvoiceRepository, useValue: repository },
      { provide: InvoiceIntentFactory, useValue: intentFactory },
      {
        provide: ActivatedRoute,
        useValue: { snapshot: { paramMap: { get: () => null } } },
      },
      {
        provide: LocationStore,
        useValue: { activeLocations: () => locations, loading: () => false, error: () => null, loadActive: () => undefined },
      },
      {
        provide: TranslateService,
        useValue: {
          currentLang: 'fr',
          onLangChange: NEVER,
          onTranslationChange: NEVER,
          onFallbackLangChange: NEVER,
          get: (key: string) => of(key),
          instant: (key: string) => key,
        },
      },
      { provide: CurrencyService, useValue: { format: (v?: number) => String(v ?? 0) } },
    ],
  });

  const fixture: ComponentFixture<InvoiceReturnPage> = TestBed.createComponent(InvoiceReturnPage);
  fixture.detectChanges();
  return { fixture, repository, intentFactory };
}

function badges(fixture: ComponentFixture<InvoiceReturnPage>): HTMLElement[] {
  return Array.from(fixture.nativeElement.querySelectorAll('.invoice-choice-list b')) as HTMLElement[];
}

describe('InvoiceReturnPage (L6 - C16 picker)', () => {
  beforeEach(() => TestBed.resetTestingModule());

  it('searches sales on the server and preserves the search across pages', fakeAsync(() => {
    const { fixture, repository } = createFixture([]);

    expect(repository.list).toHaveBeenCalledWith(0, 12, { type: 'VENTE', search: undefined });
    fixture.componentInstance.onInvoiceSearchChange('V-001');
    tick(251);
    expect(repository.list).toHaveBeenCalledWith(0, 12, { type: 'VENTE', search: 'V-001' });

    fixture.componentInstance.loadInvoicePage(1);
    expect(repository.list).toHaveBeenCalledWith(1, 12, { type: 'VENTE', search: 'V-001' });
    fixture.destroy();
  }));

  it('affiche le statut metier et sa tone centrale, jamais le statut de paiement', () => {
    const items = REPRESENTATIVE.map((s, i) => summary(i, s.rawStatus, s.paymentStatus));
    const { fixture } = createFixture(items);

    const rendered = badges(fixture);
    expect(rendered.length).toBe(REPRESENTATIVE.length);

    REPRESENTATIVE.forEach((s, i) => {
      expect(rendered[i].textContent?.trim()).toBe(s.rawStatus);
      expect(rendered[i].classList.contains(s.tone)).toBe(true);
    });
  });

  it('cas mixte : rawStatus VALIDEE + paymentStatus PAID -> badge VALIDEE primary', () => {
    const { fixture } = createFixture([summary(0, 'VALIDEE', 'PAID')]);

    const [badge] = badges(fixture);
    expect(badge.textContent?.trim()).toBe('VALIDEE');
    expect(badge.classList.contains('primary')).toBe(true);
    expect(badge.classList.contains('success')).toBe(false);
    expect(badge.textContent).not.toContain('PAID');
  });

  it('ne conserve aucun mapping local statusTone', () => {
    const { fixture } = createFixture([summary(0, 'PAYEE', 'PAID')]);
    expect((fixture.componentInstance as unknown as Record<string, unknown>)['statusTone']).toBeUndefined();
  });

  it('le picker exclut EN_ATTENTE et ANNULEE (eligibilite retour inchangee)', () => {
    const items = [
      ...REPRESENTATIVE.map((s, i) => summary(i, s.rawStatus, s.paymentStatus)),
      summary(9, 'EN_ATTENTE', 'UNPAID'),
      summary(10, 'ANNULEE', 'CANCELLED'),
    ];
    const { fixture } = createFixture(items);

    expect(badges(fixture).length).toBe(REPRESENTATIVE.length);
  });
});

describe('InvoiceReturnPage - Unit & Location (S19.3)', () => {
  beforeEach(() => TestBed.resetTestingModule());

  it('unite doit etre disponible via un select et non input (availableReturnUnits)', () => {
    const { fixture } = createFixture([summary(0, 'VALIDEE', 'UNPAID')]);
    fixture.componentInstance.invoice.set({
      id: 'inv-0',
      numeroFacture: 'V-000',
      type: 'VENTE',
      statut: 'VALIDEE',
      lignes: [{ produitId: 'P1', unite: 'CARTON', quantite: 10, sousTotal: 100 }],
      historiqueRetours: [],
    } as any);
    fixture.detectChanges();

    // Select the first line
    fixture.componentInstance.selectLine(0, fixture.componentInstance.invoice()!.lignes![0]);
    fixture.detectChanges();

    // Verification availableReturnUnits
    expect(fixture.componentInstance.availableReturnUnits()).toEqual(['CARTON']);

    // Check the DOM
    const unitSelect = fixture.nativeElement.querySelector('select[name="unite"]');
    expect(unitSelect).toBeTruthy('le champ unite doit etre un <select>');
    const input = fixture.nativeElement.querySelector('input[name="unite"]');
    expect(input).toBeNull('le champ unite ne doit pas etre un <input>');
  });

  it('activeLocations filtre uniquement STORAGE_AREA', () => {
    const locationStoreMock = {
      activeLocations: () => [
        { code: 'LOC1', kind: 'DEPARTMENT', label: 'Rayon 1' },
        { code: 'LOC2', kind: 'STORAGE_AREA', label: 'Depot A' },
        { code: 'LOC3', kind: 'CUSTOM', label: 'Zone X' },
        { code: 'LOC4', kind: 'STORAGE_AREA', label: 'Depot B' }
      ],
      loading: () => false,
      error: () => null,
      loadActive: () => undefined
    };
    const repositoryMock = jasmine.createSpyObj('InvoiceRepository', ['list', 'getById']);
    repositoryMock.list.and.returnValue(of({ content: [], page: 0, totalPages: 1 }));

    TestBed.configureTestingModule({
      imports: [InvoiceReturnPage],
      providers: [
        { provide: InvoiceRepository, useValue: repositoryMock },
        { provide: InvoiceIntentFactory, useValue: {} as any },
        { provide: ActivatedRoute, useValue: { snapshot: { paramMap: { get: () => null } } } },
        { provide: LocationStore, useValue: locationStoreMock },
        {
          provide: TranslateService,
          useValue: {
            currentLang: 'fr',
            onLangChange: NEVER,
            onTranslationChange: NEVER,
            onFallbackLangChange: NEVER,
            get: (key: string) => of(key),
            instant: (key: string) => key,
          },
        },
        { provide: CurrencyService, useValue: { format: () => '' } },
      ],
    });

    const fixture = TestBed.createComponent(InvoiceReturnPage);
    fixture.detectChanges();

    const filtered = fixture.componentInstance.activeLocations();
    expect(filtered.length).toBe(2);
    expect(filtered[0].code).toBe('LOC2');
    expect(filtered[1].code).toBe('LOC4');
  });

  it('présente les lieux de retour en choix accessibles sans afficher les chemins des icônes', () => {
    const locations = [
      { code: 'RAYON_A', parentCode: 'MAGASIN', kind: 'STORAGE_AREA', label: 'Rayon Électroménager' },
      { code: 'RAYON_B', parentCode: 'MAGASIN', kind: 'STORAGE_AREA', label: 'Rayon Boissons' },
    ];
    const { fixture } = createFixture([], locations);
    const component = fixture.componentInstance;
    const invoice = invoiceDetail();
    component.invoice.set(invoice);
    component.selectLine(0, invoice.lignes[0]);
    fixture.detectChanges();

    const fieldset = fixture.nativeElement.querySelector('fieldset.location-field') as HTMLFieldSetElement;
    const radios = Array.from(fieldset.querySelectorAll<HTMLInputElement>('input[type="radio"][name="returnLocation"]'));
    const visibleText = fieldset.textContent || '';

    expect(fieldset.querySelector('legend')?.textContent).toContain('invoices.return_page.form_location');
    expect(radios.length).toBe(2);
    expect(fieldset.getAttribute('aria-describedby')).toContain('return-location-hint');
    expect(radios[0].getAttribute('aria-describedby')).toContain('return-location-error');
    expect(visibleText).toContain('Rayon Électroménager');
    expect(visibleText).toContain('MAGASIN / RAYON_A');
    expect(visibleText).toContain('Rayon Boissons');
    expect(visibleText).not.toContain('assets/emplacement');
    expect(fieldset.querySelector('select[name="localisation"]')).toBeNull();

    radios[1].click();
    fixture.detectChanges();
    expect(fieldset.querySelector('.location-option.selected')?.textContent).toContain('Rayon Boissons');
    fixture.destroy();
  });

  it('explique l’absence de lieu actif et bloque un code de lieu devenu indisponible', () => {
    const { fixture } = createFixture([]);
    const component = fixture.componentInstance;
    const invoice = invoiceDetail();
    component.invoice.set(invoice);
    component.selectLine(0, invoice.lignes[0]);
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('.location-empty')?.textContent)
      .toContain('invoices.return_page.form_location_empty');
    expect(component.returnDisabled()).toBe(true);

    component.returnForm.localisation = 'ARCHIVED-LOCATION';
    expect(component.locationError()).toBe('invoices.return_page.err_location_unavailable');
    expect(component.returnDisabled()).toBe(true);
    fixture.destroy();
  });
});

describe('InvoiceReturnPage - Return reason select', () => {
  beforeEach(() => TestBed.resetTestingModule());

  it('remplace la saisie libre par un select facultatif avec des options traduites', () => {
    const { fixture } = createFixture([]);
    const invoice = invoiceDetail();
    fixture.componentInstance.invoice.set(invoice);
    fixture.componentInstance.selectLine(0, invoice.lignes[0]);
    fixture.detectChanges();

    const select = fixture.nativeElement.querySelector('select[name="motif"]') as HTMLSelectElement;
    expect(select).toBeTruthy();
    expect(fixture.nativeElement.querySelector('textarea[name="motif"]')).toBeNull();
    expect(select.options.length).toBe(6);
    expect(select.options[0].textContent).toContain('invoices.return_page.form_reason_ph');
    expect(select.options[1].textContent).toContain('invoices.return_page.reason_damaged_product');
    expect(select.options[5].textContent).toContain('invoices.return_page.reason_other');

    select.value = 'QUANTITY_ERROR';
    select.dispatchEvent(new Event('change'));
    fixture.detectChanges();
    expect(fixture.componentInstance.returnForm.motif).toBe('QUANTITY_ERROR');
    fixture.destroy();
  });

  it('transmet le libellé traduit et refuse une valeur de motif hors liste', () => {
    const { fixture, repository } = createFixture([], [
      { code: 'LOC-1', kind: 'STORAGE_AREA', label: 'Stock principal' },
    ]);
    const component = fixture.componentInstance;
    const invoice = invoiceDetail();
    component.invoice.set(invoice);
    component.selectLine(0, invoice.lignes[0]);
    component.returnForm.localisation = 'LOC-1';
    component.returnForm.motif = 'free text not in the select';

    component.submitReturn();
    expect(component.error()).toBe('invoices.return_page.err_reason_invalid');
    expect(repository.registerReturn).not.toHaveBeenCalled();

    component.returnForm.motif = 'QUANTITY_ERROR';
    component.submitReturn();
    expect(repository.registerReturn).toHaveBeenCalledWith('inv-0', jasmine.objectContaining({
      motif: 'invoices.return_page.reason_quantity_error',
    }));
    expect(repository.registerReturn).toHaveBeenCalledTimes(1);
    fixture.destroy();
  });

  it('fournit les motifs et les messages en FR, EN et AR', () => {
    const locales = [frMessages, enMessages, arMessages] as unknown as Array<{
      invoices: { return_page: Record<string, string> };
    }>;
    const requiredKeys = [
      'form_reason_ph',
      'reason_damaged_product',
      'reason_wrong_item',
      'reason_quantity_error',
      'reason_changed_mind',
      'reason_other',
      'err_reason_invalid',
      'invoice_total',
      'line_location',
      'line_amount',
    ];

    for (const locale of locales) {
      for (const key of requiredKeys) {
        expect(locale.invoices.return_page[key]).withContext(key).toBeTruthy();
        expect(locale.invoices.return_page[key]).withContext(key).not.toContain('invoices.return_page.');
      }
    }
  });

  it('affiche le total de facture et des libellés explicites pour chaque ligne', () => {
    const { fixture } = createFixture([]);
    const invoice = invoiceDetail();
    invoice.montantTTC = 95;
    fixture.componentInstance.invoice.set(invoice);
    fixture.detectChanges();

    const summary = fixture.nativeElement.querySelector('.invoice-summary') as HTMLElement;
    const line = fixture.nativeElement.querySelector('.line-row') as HTMLElement;
    expect(summary.textContent).toContain('invoices.return_page.invoice_total');
    expect(summary.textContent).toContain('95');
    expect(line.textContent).toContain('invoices.return_page.sold_label');
    expect(line.textContent).toContain('invoices.return_page.already_returned_label');
    expect(line.textContent).toContain('invoices.return_page.line_location');
    expect(line.textContent).toContain('invoices.return_page.available');
    expect(line.textContent).toContain('invoices.return_page.line_amount');
    fixture.destroy();
  });
});

describe('InvoiceReturnPage - numeric pad quantity context', () => {
  beforeEach(() => TestBed.resetTestingModule());

  it('shows the selected line and remaining quantity, and blocks keypad input above that limit', () => {
    const { fixture } = createFixture([], [{ code: 'LOC-1', kind: 'STORAGE_AREA', label: 'Stock principal' }]);
    const component = fixture.componentInstance;
    const invoice = invoiceDetail();
    invoice.lignes![0].quantite = 5;
    component.invoice.set(invoice);
    component.selectLine(0, invoice.lignes![0]);
    fixture.detectChanges();

    const pad = fixture.nativeElement.querySelector('app-numeric-pad') as HTMLElement;
    expect(pad.textContent).toContain('Produit 1');
    expect(pad.querySelector('.pad-limit')?.textContent).toContain('5');

    (pad.querySelector('button[smpButton]') as HTMLButtonElement).click();
    fixture.detectChanges();
    const numberKeys = Array.from(pad.querySelectorAll<HTMLButtonElement>('.pad-key'));
    numberKeys.find((button) => button.textContent?.trim() === '5')!.click();
    fixture.detectChanges();
    numberKeys.find((button) => button.textContent?.trim() === '1')!.click();
    fixture.detectChanges();

    expect(component.returnForm.quantite).toBe(5);
    expect(pad.textContent).toContain('shared.numeric_pad_limit_error');
    component.returnForm.quantite = 6;
    expect(component.quantityError()).toBe('invoices.return_page.err_qty_exceeds');
    expect(component.returnDisabled()).toBe(true);
    fixture.destroy();
  });
});

describe('InvoiceReturnPage - Phase 1 corrections', () => {
  beforeEach(() => TestBed.resetTestingModule());

  it('affiche une erreur de chargement de liste au lieu de la présenter comme une liste vide', () => {
    const { fixture, repository } = createFixture([]);
    repository.list.and.returnValue(throwError(() => new HttpErrorResponse({ status: 500 })) as never);

    fixture.componentInstance.loadRecentInvoices();
    fixture.detectChanges();

    expect(fixture.componentInstance.recentInvoicesError()).toBe('invoices.return_page.err_server');
    expect(fixture.nativeElement.querySelector('.invoice-choice-list')).toBeNull();
    expect(fixture.nativeElement.querySelector('app-error-state')).toBeTruthy();
    fixture.destroy();
  });

  it('refuse une facture ACHAT chargée directement par identifiant', () => {
    const { fixture, repository } = createFixture([]);
    repository.getById.and.returnValue(of(invoiceDetail('purchase-1', 'ACHAT')) as never);

    fixture.componentInstance.loadInvoice('purchase-1');

    expect(fixture.componentInstance.invoice()).toBeNull();
    expect(fixture.componentInstance.invoiceLoadError()).toBe('invoices.return_page.err_sales_only');
    fixture.destroy();
  });

  it('calcule les quantités déjà retournées avec les mêmes dimensions que le contrat serveur', () => {
    const { fixture } = createFixture([]);
    const invoice = invoiceDetail();
    invoice.historiqueRetours = [
      { produitId: 'P1', unite: 'PIECE', prixUnitaire: 10, quantite: 2, localisation: 'OTHER-LOCATION', actif: true },
      { produitId: 'P1', unite: 'CARTON', prixUnitaire: 10, quantite: 4, actif: true },
      { produitId: 'P1', unite: 'PIECE', prixUnitaire: 20, quantite: 5, actif: true },
      { produitId: 'P1', unite: 'PIECE', prixUnitaire: 10, quantite: 3, actif: false },
    ];
    fixture.componentInstance.invoice.set(invoice);

    expect(fixture.componentInstance.returnedQuantityForLine(invoice.lignes[0])).toBe(2);
    expect(fixture.componentInstance.remainingReturnQuantity(invoice.lignes[0])).toBe(6);
    fixture.destroy();
  });

  it('isole les quantités retournées par index pour deux lignes identiques', () => {
    const { fixture, repository } = createFixture([], [
      { code: 'LOC-1', kind: 'STORAGE_AREA', label: 'Stock principal' },
    ]);
    const invoice = invoiceDetail();
    invoice.lignes = [
      { ...invoice.lignes[0], quantite: 5 },
      { ...invoice.lignes[0], quantite: 7 },
    ];
    invoice.historiqueRetours = [
      { ligneIndex: 0, produitId: 'P1', unite: 'PIECE', prixUnitaire: 10, quantite: 2, actif: true },
      { ligneIndex: 1, produitId: 'P1', unite: 'PIECE', prixUnitaire: 10, quantite: 5, actif: true },
    ];
    fixture.componentInstance.invoice.set(invoice);

    expect(fixture.componentInstance.returnedQuantityForLine(invoice.lignes[0], 0)).toBe(2);
    expect(fixture.componentInstance.remainingReturnQuantity(invoice.lignes[0], 0)).toBe(3);
    expect(fixture.componentInstance.returnedQuantityForLine(invoice.lignes[1], 1)).toBe(5);
    expect(fixture.componentInstance.remainingReturnQuantity(invoice.lignes[1], 1)).toBe(2);

    fixture.componentInstance.selectLine(1, invoice.lignes[1]);
    fixture.componentInstance.returnForm.localisation = 'LOC-1';
    fixture.componentInstance.submitReturn();
    expect(repository.registerReturn).toHaveBeenCalledWith('inv-0', jasmine.objectContaining({ ligneIndex: 1 }));
    fixture.destroy();
  });

  it('répartit prudemment les anciens retours sans index entre les lignes correspondantes', () => {
    const { fixture } = createFixture([]);
    const invoice = invoiceDetail();
    invoice.lignes = [
      { ...invoice.lignes[0], quantite: 5 },
      { ...invoice.lignes[0], quantite: 7 },
    ];
    invoice.historiqueRetours = [
      { produitId: 'P1', unite: 'PIECE', prixUnitaire: 10, quantite: 8, actif: true },
    ];
    fixture.componentInstance.invoice.set(invoice);

    expect(fixture.componentInstance.returnedQuantityForLine(invoice.lignes[0], 0)).toBe(5);
    expect(fixture.componentInstance.remainingReturnQuantity(invoice.lignes[0], 0)).toBe(0);
    expect(fixture.componentInstance.returnedQuantityForLine(invoice.lignes[1], 1)).toBe(3);
    expect(fixture.componentInstance.remainingReturnQuantity(invoice.lignes[1], 1)).toBe(4);
    fixture.destroy();
  });

  it('envoie exactement la ligne sélectionnée, bloque le double submit et conserve les valeurs sur 409', () => {
    const { fixture, repository, intentFactory } = createFixture([], [
      { code: 'LOC-1', kind: 'STORAGE_AREA', label: 'Stock principal' },
    ]);
    const component = fixture.componentInstance;
    const invoice = invoiceDetail();
    component.invoice.set(invoice);
    component.selectLine(0, invoice.lignes[0]);
    component.returnForm.quantite = 2;
    component.returnForm.localisation = 'LOC-1';
    const response = new Subject<any>();
    repository.registerReturn.and.returnValue(response.asObservable() as never);

    component.submitReturn();
    component.submitReturn();

    expect(repository.registerReturn).toHaveBeenCalledTimes(1);
    expect(repository.registerReturn).toHaveBeenCalledWith('inv-0', jasmine.objectContaining({
      produitId: 'P1', unite: 'PIECE', quantite: 2, localisation: 'LOC-1', ligneIndex: 0,
    }));
    expect(intentFactory.return).toHaveBeenCalledTimes(1);
    response.error(new HttpErrorResponse({ status: 409 }));

    expect(component.returnForm.quantite).toBe(2);
    expect(component.returnForm.localisation).toBe('LOC-1');
    expect(component.selectedLineIndex).toBe(0);
    expect(component.error()).toBe('invoices.return_page.err_conflict');
    fixture.destroy();
  });

  it('bloque une unité modifiée hors de la ligne sélectionnée et refuse le submit sans ligne', () => {
    const { fixture, repository } = createFixture([]);
    const component = fixture.componentInstance;
    const invoice = invoiceDetail();
    component.invoice.set(invoice);
    component.selectLine(0, invoice.lignes[0]);
    expect(component.returnForm.localisation).toBe('', 'une localisation absente des options actives ne doit pas rester cachée dans le payload');
    component.returnForm.unite = 'CARTON';

    expect(component.unitError()).toBe('invoices.return_page.err_unit_mismatch');
    expect(component.returnDisabled()).toBe(true);
    component.submitReturn();
    expect(repository.registerReturn).not.toHaveBeenCalled();
    component.resetReturnForm();
    component.submitReturn();
    expect(component.error()).toBe('invoices.return_page.err_select_line');
    expect(repository.registerReturn).not.toHaveBeenCalled();
    fixture.destroy();
  });

  it('traduit explicitement les erreurs de validation, conflit, réseau et serveur', () => {
    const cases = [
      { status: 400, key: 'invoices.return_page.err_validation' },
      { status: 422, key: 'invoices.return_page.err_validation' },
      { status: 409, key: 'invoices.return_page.err_conflict' },
      { status: 0, key: 'invoices.return_page.err_network' },
      { status: 500, key: 'invoices.return_page.err_server' },
    ];
    for (const testCase of cases) {
      const { fixture, repository } = createFixture([], [
        { code: 'LOC-1', kind: 'STORAGE_AREA', label: 'Stock principal' },
      ]);
      const component = fixture.componentInstance;
      const invoice = invoiceDetail();
      component.invoice.set(invoice);
      component.selectLine(0, invoice.lignes[0]);
      component.returnForm.localisation = 'LOC-1';
      repository.registerReturn.and.returnValue(throwError(() => new HttpErrorResponse({ status: testCase.status })) as never);

      component.submitReturn();

      expect(component.error()).toBe(testCase.key);
      fixture.destroy();
      TestBed.resetTestingModule();
    }
  });

  it('interprète la réponse de création, réinitialise après succès et affiche un message métier', () => {
    const { fixture, repository } = createFixture([], [
      { code: 'LOC-1', kind: 'STORAGE_AREA', label: 'Stock principal' },
    ]);
    const component = fixture.componentInstance;
    const invoice = invoiceDetail();
    component.invoice.set(invoice);
    component.selectLine(0, invoice.lignes[0]);
    component.returnForm.localisation = 'LOC-1';
    component.returnForm.quantite = 2;
    const updated = { ...invoice, historiqueRetours: [{ id: 'ret-1', produitId: 'P1', unite: 'PIECE', prixUnitaire: 10, quantite: 2, actif: true }] };
    repository.registerReturn.and.returnValue(of(updated) as never);

    component.submitReturn();

    expect(component.invoice()?.historiqueRetours?.length).toBe(1);
    expect(component.selectedLineIndex).toBeNull();
    expect(component.returnForm.produitId).toBe('');
    expect(component.success()).toBe('invoices.return_page.return_success');
    fixture.destroy();
  });

  it('ne déclenche l’annulation qu’après confirmation et affiche le succès serveur', async () => {
    const { fixture, repository, intentFactory } = createFixture([]);
    const component = fixture.componentInstance;
    const invoice = invoiceDetail();
    component.invoice.set(invoice);
    const item = { id: 'ret-1', actif: true, produitId: 'P1' };
    component.requestCancelReturn(item);
    fixture.detectChanges();
    await fixture.whenStable();

    expect(fixture.nativeElement.querySelector('.modal-overlay')).toBeTruthy();
    expect(repository.cancelReturn).not.toHaveBeenCalled();
    component.confirmCancelReturn();

    expect(repository.cancelReturn).toHaveBeenCalledWith('inv-0', 'ret-1', 'invoices.return_page.cancel_reason');
    expect(intentFactory.returnCancellation).toHaveBeenCalledTimes(1);
    expect(component.pendingCancellation()).toBeNull();
    expect(component.success()).toBe('invoices.return_page.cancel_success');
    fixture.destroy();
  });

  it('place le focus initial dans la confirmation et le rend au déclencheur après Escape', async () => {
    const { fixture } = createFixture([]);
    const component = fixture.componentInstance;
    const invoice = invoiceDetail();
    invoice.historiqueRetours = [{ id: 'ret-1', actif: true, produitId: 'P1' }];
    component.invoice.set(invoice);
    fixture.detectChanges();
    await fixture.whenStable();

    const trigger = fixture.nativeElement.querySelector('.return-row button') as HTMLButtonElement;
    trigger.focus();
    trigger.click();
    fixture.detectChanges();
    await fixture.whenStable();

    const initialFocus = fixture.nativeElement.querySelector('.modal-actions .smp-action-secondary') as HTMLButtonElement;
    expect(initialFocus.disabled).toBeFalse();
    expect(document.activeElement).toBe(initialFocus);
    expect(fixture.nativeElement.querySelector('.modal-overlay')).toBeTruthy();

    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    fixture.detectChanges();
    await fixture.whenStable();

    expect(fixture.nativeElement.querySelector('.modal-overlay')).toBeNull();
    expect(component.pendingCancellation()).toBeNull();
    expect(document.activeElement).toBe(trigger);
    fixture.destroy();
  });

  it('ferme la confirmation après un échec d’annulation pour rendre l’erreur visible', async () => {
    const { fixture, repository } = createFixture([]);
    const component = fixture.componentInstance;
    component.invoice.set(invoiceDetail());
    component.requestCancelReturn({ id: 'ret-1', actif: true });
    fixture.detectChanges();
    await fixture.whenStable();
    expect(fixture.nativeElement.querySelector('.modal-overlay')).toBeTruthy();
    repository.cancelReturn.and.returnValue(throwError(() => new HttpErrorResponse({ status: 500 })) as never);

    component.confirmCancelReturn();
    fixture.detectChanges();
    await fixture.whenStable();

    expect(component.error()).toBe('invoices.return_page.err_server');
    expect(component.pendingCancellation()).toBeNull();
    expect(fixture.nativeElement.querySelector('.modal-overlay')).toBeNull();
    fixture.destroy();
  });

  it('ignore la réponse d’un chargement de facture devenu obsolète', () => {
    const { fixture, repository } = createFixture([]);
    const first = new Subject<any>();
    const second = new Subject<any>();
    repository.getById.and.callFake(((id: string) => id === 'invoice-a' ? first.asObservable() : second.asObservable()) as never);
    const component = fixture.componentInstance;

    component.loadInvoice('invoice-a');
    component.loadInvoice('invoice-b');
    first.next(invoiceDetail('invoice-a'));
    expect(component.invoice()).toBeNull();
    second.next(invoiceDetail('invoice-b'));

    expect(component.invoice()?.id).toBe('invoice-b');
    fixture.destroy();
  });

  it('définit des libellés de correction dans les trois langues', () => {
    const locales = [frMessages, enMessages, arMessages] as any[];
    for (const locale of locales) {
      const page = locale.invoices.return_page;
      for (const key of ['form_location_hint', 'form_location_loading', 'form_location_load_error', 'form_location_empty', 'err_location_unavailable', 'err_sales_only', 'err_list_load', 'err_conflict', 'err_validation', 'err_network', 'return_success', 'cancel_success', 'cancel_confirm_action']) {
        expect(page[key]).toBeTruthy(key);
        expect(page[key]).not.toBe(`invoices.return_page.${key}`);
      }
    }
  });
});
