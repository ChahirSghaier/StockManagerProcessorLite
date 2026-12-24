import { TestBed, fakeAsync, flush, tick } from '@angular/core/testing';
import { ActivatedRoute, Router } from '@angular/router';
import { TranslateService } from '@ngx-translate/core';
import { of, Subject, throwError } from 'rxjs';
import { CategoryRepository } from '../data/category.repository';
import { ProductRepository } from '../data/product.repository';
import { ProductIntentFactory } from '../services/product-intent.factory';
import { CompanyService } from '../../../core/services/company.service';
import { CurrencyService } from '../../../core/services/currency.service';
import { ToastService } from '../../../core/services/toast.service';
import { LocationService } from '../../stock/services/location.service';
import { ProductCreatePage } from './product-create.page';
import { ProductCompositionService } from '../services/product-composition.service';
import { StockMovementStore } from '../../stock/stores/stock-movement.store';

function createPage(pricesConfigured = true) {
  const created = { id: 'prod-1', reference: 'SKU-001' };
  const repository = {
    create: jasmine.createSpy('create').and.returnValue(of(created)),
    updateUnitHierarchy: jasmine.createSpy('updateUnitHierarchy').and.returnValue(of({ baseUnit: 'piece', rules: [] })),
    checkSkuAvailability: jasmine.createSpy('checkSkuAvailability').and.returnValue(of({ sku: 'SKU-001', available: true, archived: false })),
    getTaxDefinitions: jasmine.createSpy('getTaxDefinitions').and.returnValue(of([])),
  } as unknown as ProductRepository;
  const toast = jasmine.createSpyObj<ToastService>('ToastService', ['success', 'error', 'warning', 'info']);
  const router = jasmine.createSpyObj<Router>('Router', ['navigate', 'createUrlTree']);
  router.navigate.and.returnValue(Promise.resolve(true));
  router.createUrlTree.and.returnValue(null as never);
  Object.defineProperty(router, 'events', { value: new Subject(), configurable: true });

  const movementStore = { initialize: jasmine.createSpy('initialize').and.returnValue(of({ success: true })) };

  TestBed.configureTestingModule({
    providers: [
      { provide: ProductRepository, useValue: repository },
      { provide: ProductIntentFactory, useValue: { create: jasmine.createSpy('create') } },
      { provide: CategoryRepository, useValue: { list: jasmine.createSpy('list').and.returnValue(of([])), all: jasmine.createSpy('all').and.returnValue(of([])) } },
      { provide: Router, useValue: router },
      { provide: ActivatedRoute, useValue: { snapshot: { paramMap: { get: () => null } } } },
      { provide: CompanyService, useValue: { vatRate: 20, format: (v: number) => `${v.toFixed(3)} DT` } },
      { provide: CurrencyService, useValue: { currency: 'TND', isSupported: () => true, decimals: () => 3, symbol: () => 'DT', format: (v: number) => `${v}` } },
      { provide: LocationService, useValue: { getDefaultLocation: jasmine.createSpy('getDefaultLocation').and.returnValue(of({ code: 'MAGASIN' })) } },
      { provide: ToastService, useValue: toast },
      { provide: TranslateService, useValue: {
        currentLang: 'fr',
        get: (key: string) => of(key),
        onTranslationChange: new Subject(),
        onLangChange: new Subject(),
        onFallbackLangChange: new Subject(),
        getCurrentLang: () => 'fr',
        getFallbackLang: () => 'en',
        instant: (key: string, params?: Record<string, unknown>) => {
          const messages: Record<string, string> = {
            'products.unit_plural.CARTON': 'cartons',
            'products.unit_plural.PIECE': 'pièces',
            'products.unit.CARTON': 'Carton',
            'products.unit.PIECE': 'Pièce',
            'products.unit_selector.quantity_conversion': '{{quantity}} {{unit}} = {{baseQuantity}} {{base}}',
          'products.create.unit_price_configured': 'Configured: {{value}}',
          'products.create.unit_price_hint': 'Indicative (not saved): {{value}}',
          'products.create.unit_price_not_configured': 'No tariff configured for {{unit}}.',
          };
          return Object.entries(params ?? {}).reduce(
            (message, [name, value]) => message.replaceAll(`{{${name}}}`, String(value)),
            messages[key] ?? key,
          );
        },
      } },
      { provide: StockMovementStore, useValue: movementStore },
      ProductCompositionService,
    ],
  });

  const page: ProductCreatePage = TestBed.runInInjectionContext(() => new ProductCreatePage());
  // Existing submit tests model an explicit tax-code selection by the user.
  page.draft.pricing.taxCode = 'TVA_19';
  page.currentStep.set(1);
  page.draft.identity.nom = 'Café soluble';
  page.draft.identity.sku = 'SKU-001';
  page.draft.identity.categorieId = 'cat-1';
  page.draft.units.baseUnit = 'PIECE';
  page.draft.initialStock.quantity = 0;
  page.defaultLocationCode.set('MAGASIN');
  page.draft.initialStock.location = 'MAGASIN';
  if (pricesConfigured) {
    page.onPurchasePriceChange(0);
    page.onSalePriceChange(0);
  }
  return { page, repository, toast, router, movementStore };
}

describe('ProductCreatePage (S13.3 Product Composition & Wizard)', () => {
  beforeEach(() => TestBed.resetTestingModule());

  it('initializes default composition in the units step with base unit', () => {
    const { page } = createPage();
    page.currentStep.set(2);

    expect(page.draft.composition.baseUnit).toBe('PIECE');
    expect(page.draft.composition.carton.enabled).toBeFalse();
    expect(page.draft.composition.palette.enabled).toBeFalse();
    expect(page.isCompositionValid()).toBeTrue();
  });

  it('summarizes purchase HT and sale TTC with the configured currency', () => {
    const { page } = createPage();
    spyOn(page.currencySvc, 'format').and.returnValue('0,001 DT');

    expect(page.pricingSummary(0.001, 'HT')).toBe('0,001 DT · products.create.basis_ht');
    expect(page.pricingSummary(0.001, 'TTC')).toBe('0,001 DT · products.create.basis_ttc');
    page.onPurchasePriceChange(0.001);
    expect(page.hasUnsavedChanges()).toBeTrue();
  });

  it('does not choose the first tax automatically and blocks creation without explicit taxCode', () => {
    const { page, repository } = createPage();
    page.draft.pricing.taxCode = '';
    (repository.getTaxDefinitions as jasmine.Spy).and.returnValue(of([
      { code: 'TVA_19', name: 'TVA 19%', rate: 0.19 },
    ]));
    (page as any).loadTaxDefinitions();

    expect(page.draft.pricing.taxCode).toBe('');
    page.submit();

    expect(page.error()).toBe('products.create.err_tax_code_required');
    expect(repository.create).not.toHaveBeenCalled();
  });

  it('renders distinct purchase, sale, tax and summary sections in product creation', () => {
    createPage();
    const fixture = TestBed.createComponent(ProductCreatePage);
    fixture.componentInstance.currentStep.set(3);
    fixture.detectChanges();

    const element = fixture.nativeElement as HTMLElement;
    expect(element.querySelectorAll('.price-entry-section').length).toBe(2);
    expect(element.querySelector('#create-purchase-heading')).not.toBeNull();
    expect(element.querySelector('#create-sale-heading')).not.toBeNull();
    expect(element.querySelector('#product-tax-code')).not.toBeNull();
    expect(element.querySelector('.pricing-summary')).not.toBeNull();
  });

  it('propagates Step 2 sale price into indicative price calculation for packaging tiers', () => {
    const { page } = createPage();
    page.onSalePriceChange(5.0);
    page.draft.composition.carton.enabled = true;
    page.draft.composition.carton.quantityInBase = 12;

    page.onCompositionChanged();

    expect(page.cartonIndicativePrice()).toBeDefined();
    expect(page.cartonIndicativePrice()?.indicativePrice).toBe(60.0);
    expect(page.cartonIndicativePrice()?.formula).toContain('12 × 5.000 DT = 60.000 DT');
  });

  it('does not persist derived packaging prices when creating a multi-level product', () => {
    const { page, repository } = createPage();
    page.currentStep.set(4);
    page.onPurchasePriceChange(4);
    page.onSalePriceChange(10);
    page.draft.composition.carton.enabled = true;
    page.draft.composition.carton.quantityInBase = 24;
    page.draft.composition.palette.enabled = true;
    page.draft.composition.palette.quantityInCartons = 20;
    page.onCompositionChanged();

    page.submit();

    const payload = (repository.create as jasmine.Spy).calls.mostRecent().args[0] as any;
    expect(payload.prix.prixVente).toBe(10);
    expect(payload.attributs.unitPricing.vente).toEqual({});
    expect(payload.attributs.unitPricing.vente.carton).toBeUndefined();
    expect(payload.attributs.unitPricing.vente.palette).toBeUndefined();
    expect(payload.attributs.unitPricing.achat).toEqual({});
    expect(payload.attributs.unitPricing.achat.carton).toBeUndefined();
    expect(payload.attributs.unitPricing.achat.palette).toBeUndefined();
    expect(page.configuredUnitPrice('CARTON', 'sale')).toBeNull();
    expect(page.unitPriceHint('CARTON', 'sale')).toBe('Indicative (not saved): 240.000 DT');
  });

  it('persists only explicitly entered commercial-unit prices and keeps an absent tier absent', () => {
    const { page, repository } = createPage();
    page.currentStep.set(4);
    page.onSalePriceChange(10);
    page.draft.composition.carton.enabled = true;
    page.draft.composition.carton.quantityInBase = 24;
    page.draft.composition.palette.enabled = true;
    page.draft.composition.palette.quantityInCartons = 20;
    page.onCompositionChanged();
    page.onUnitSalePriceChange('CARTON', 25);

    page.submit();

    const payload = (repository.create as jasmine.Spy).calls.mostRecent().args[0] as any;
    expect(payload.attributs.unitPricing.vente).toEqual({ carton: '25' });
    expect(payload.attributs.unitPricing.vente.palette).toBeUndefined();
  });

  it('persists an explicitly entered zero tier but not unentered indicative tiers', () => {
    const { page, repository } = createPage();
    page.currentStep.set(4);
    page.onSalePriceChange(10);
    page.draft.composition.carton.enabled = true;
    page.draft.composition.carton.quantityInBase = 24;
    page.draft.composition.palette.enabled = true;
    page.draft.composition.palette.quantityInCartons = 20;
    page.onCompositionChanged();
    page.onUnitSalePriceChange('CARTON', 0);

    page.submit();

    const payload = (repository.create as jasmine.Spy).calls.mostRecent().args[0] as any;
    expect(payload.attributs.unitPricing.vente).toEqual({ carton: '0' });
    expect(payload.attributs.unitPricing.vente.palette).toBeUndefined();
    expect(page.configuredUnitPrice('CARTON', 'sale')).toBe(0);
  });

  it('blocks transition to Step 4 when carton is enabled with quantity 0', () => {
    const { page } = createPage();
    page.currentStep.set(2);
    page.draft.composition.carton.enabled = true;
    page.draft.composition.carton.quantityInBase = 0;

    page.onCompositionChanged();
    page.nextStep();

    expect(page.currentStep()).toBe(2);
    expect(page.error()).toBe('products.unit_config.rules_invalid');
    expect(page.compositionErrors()['carton.quantityInBase']).toBeDefined();
  });

  it('blocks transition to Step 4 when carton is enabled with negative quantity', () => {
    const { page } = createPage();
    page.currentStep.set(2);
    page.draft.composition.carton.enabled = true;
    page.draft.composition.carton.quantityInBase = -10;

    page.onCompositionChanged();
    page.nextStep();

    expect(page.currentStep()).toBe(2);
    expect(page.error()).toBe('products.unit_config.rules_invalid');
  });

  it('allows transition to pricing when carton is enabled with valid quantity 12', () => {
    const { page } = createPage();
    page.currentStep.set(2);
    page.draft.composition.carton.enabled = true;
    page.draft.composition.carton.quantityInBase = 12;

    page.onCompositionChanged();
    page.nextStep();

    expect(page.currentStep()).toBe(3);
    expect(page.error()).toBeNull();
  });

  it('does not enforce quantity constraints when palette is disabled', () => {
    const { page } = createPage();
    page.currentStep.set(2);
    page.draft.composition.carton.enabled = true;
    page.draft.composition.carton.quantityInBase = 12;
    page.draft.composition.palette.enabled = false;
    page.draft.composition.palette.quantityInCartons = 0;

    page.onCompositionChanged();
    page.nextStep();

    expect(page.currentStep()).toBe(3);
    expect(page.error()).toBeNull();
  });

  it('preserves entire composition state during backward and forward navigation (2 -> 1 -> 2)', () => {
    const { page } = createPage();
    page.currentStep.set(2);
    page.draft.units.baseUnit = 'PIECE';
    page.draft.composition.carton.enabled = true;
    page.draft.composition.carton.quantityInBase = 24;
    page.draft.composition.palette.enabled = true;
    page.draft.composition.palette.quantityInCartons = 30;
    page.onCompositionChanged();

    // Go back to Step 1
    page.prevStep();
    expect(page.currentStep()).toBe(1);

    // Return to Step 2
    page.nextStep();
    expect(page.currentStep()).toBe(2);
    expect(page.draft.composition.carton.enabled).toBeTrue();
    expect(page.draft.composition.carton.quantityInBase).toBe(24);
    expect(page.draft.composition.palette.enabled).toBeTrue();
    expect(page.draft.composition.palette.quantityInCartons).toBe(30);
    expect(page.totalPaletteInBase()).toBe(720);
  });

  it('submits product with unit hierarchy in the creation payload when composition is configured', () => {
    const { page, repository, toast, router } = createPage();
    page.currentStep.set(4);
    page.draft.pricing.prixVente = 5.0;
    page.draft.pricing.prixAchat = 3.0;
    page.draft.composition.carton.enabled = true;
    page.draft.composition.carton.quantityInBase = 12;
    page.onCompositionChanged();

    page.submit();

    expect(repository.create).toHaveBeenCalled();
    const payload = (repository.create as jasmine.Spy).calls.mostRecent().args[0] as any;
    expect(payload.attributs.unitSystem).toEqual(jasmine.objectContaining({
      baseUnit: 'piece',
      rules: jasmine.arrayContaining([
        jasmine.objectContaining({ fromUnit: 'carton', toUnit: 'piece', factor: 12 }),
      ]),
    }));
    expect(repository.updateUnitHierarchy).not.toHaveBeenCalled();
    expect(toast.success).toHaveBeenCalledWith('products.create.success');
    expect(router.navigate).toHaveBeenCalledWith(['/app/products', 'prod-1']);
  });

  it('submits product without extra hierarchy call when only base unit is used', () => {
    const { page, repository, toast, router } = createPage();
    page.currentStep.set(4);
    page.draft.pricing.prixVente = 5.0;
    page.draft.pricing.prixAchat = 3.0;
    page.draft.composition.carton.enabled = false;
    page.draft.composition.palette.enabled = false;
    page.onCompositionChanged();

    page.submit();

    expect(repository.create).toHaveBeenCalled();
    expect(repository.updateUnitHierarchy).not.toHaveBeenCalled();
    expect(toast.success).toHaveBeenCalledWith('products.create.success');
  });

  it('converts initial stock entered in commercial units to the base unit in the creation payload', () => {
    const { page, repository, movementStore } = createPage();
    page.currentStep.set(4);
    page.draft.pricing.prixVente = 5.0;
    page.draft.pricing.prixAchat = 3.0;
    page.draft.composition.carton.enabled = true;
    page.draft.composition.carton.quantityInBase = 24;
    page.draft.initialStock.quantity = 10;
    page.draft.initialStock.unit = 'CARTON';
    page.onCompositionChanged();

    expect(page.initialStockEquivalence()).toBe('10 cartons = 240 pièces');

    page.submit();

    const payload = (repository.create as jasmine.Spy).calls.mostRecent().args[0] as any;
    expect(payload.attributs.unitSystem.rules).toEqual(jasmine.arrayContaining([
      jasmine.objectContaining({ fromUnit: 'carton', toUnit: 'piece', factor: 24 }),
    ]));
    expect(payload.stock).toBeUndefined(); // Should not send inline stock anymore

    expect(movementStore.initialize).toHaveBeenCalledWith(jasmine.objectContaining({
      productId: 'prod-1',
      locationCode: 'MAGASIN',
      quantity: 10,
      unit: 'carton',
      reason: 'INVENTAIRE_INITIAL'
    }));
    expect(repository.updateUnitHierarchy).not.toHaveBeenCalled();
  });

  it('uses the explicitly selected site or zone instead of the default location for initial stock', () => {
    const { page, movementStore } = createPage();
    page.currentStep.set(4);
    page.draft.initialStock.location = 'ZONE-BOISSONS';
    page.draft.initialStock.quantity = 3;

    page.submit();

    expect(movementStore.initialize).toHaveBeenCalledWith(jasmine.objectContaining({
      productId: 'prod-1',
      locationCode: 'ZONE-BOISSONS',
      quantity: 3,
      reason: 'INVENTAIRE_INITIAL',
    }));
  });

  it('sends initial stock via movementStore when the quantity is already entered in base units', () => {
    const { page, repository, movementStore } = createPage();
    page.currentStep.set(4);
    page.draft.composition.carton.enabled = true;
    page.draft.composition.carton.quantityInBase = 24;
    page.draft.initialStock.quantity = 240;
    page.draft.initialStock.unit = 'PIECE';
    page.onCompositionChanged();

    page.submit();

    const payload = (repository.create as jasmine.Spy).calls.mostRecent().args[0] as any;
    expect(payload.stock).toBeUndefined();

    expect(movementStore.initialize).toHaveBeenCalledWith(jasmine.objectContaining({
      productId: 'prod-1',
      locationCode: 'MAGASIN',
      quantity: 240,
      unit: 'piece',
      reason: 'INVENTAIRE_INITIAL'
    }));
  });

  it('sends no stock payload and no INITIALIZATION movement when initial quantity is zero', () => {
    const { page, repository, movementStore } = createPage();
    page.currentStep.set(4);
    page.draft.pricing.prixVente = 5.0;
    page.draft.pricing.prixAchat = 3.0;
    page.draft.composition.carton.enabled = true;
    page.draft.composition.carton.quantityInBase = 24;
    page.draft.initialStock.quantity = 0;
    page.onCompositionChanged();

    page.submit();

    const payload = (repository.create as jasmine.Spy).calls.mostRecent().args[0] as any;
    expect(payload.stock).toBeUndefined();
    expect(movementStore.initialize).not.toHaveBeenCalled();
    expect(repository.updateUnitHierarchy).not.toHaveBeenCalled();
  });

  it('keeps the created product and retries only the failed stock initialization with the same key', () => {
    const { page, repository, movementStore, router, toast } = createPage();
    page.currentStep.set(4);
    page.draft.initialStock.quantity = 10;
    movementStore.initialize.and.returnValues(
      throwError(() => new Error('temporary network failure')),
      of({ success: true }),
    );

    page.submit();

    expect(repository.create).toHaveBeenCalledTimes(1);
    expect(movementStore.initialize).toHaveBeenCalledTimes(1);
    expect(page.stockInitializationFailure()?.product.id).toBe('prod-1');
    expect(page.stockInitializationFailure()?.request.quantity).toBe(10);
    expect(page.submitBlocked()).toBeTrue();
    expect(router.navigate).not.toHaveBeenCalled();
    expect(toast.success).not.toHaveBeenCalled();

    const firstKey = page.stockInitializationFailure()?.request.idempotencyKey;
    page.submit();
    page.retryStockInitialization();

    expect(repository.create).toHaveBeenCalledTimes(1);
    expect(movementStore.initialize).toHaveBeenCalledTimes(2);
    expect(movementStore.initialize.calls.mostRecent().args[0].idempotencyKey).toBe(firstKey);
    expect(page.stockInitializationFailure()).toBeNull();
    expect(router.navigate).toHaveBeenCalledWith(['/app/products', 'prod-1']);
    expect(toast.success).toHaveBeenCalledWith('products.create.success');
  });

  it('requires an explicit continue choice to leave a product without initialized stock', () => {
    const { page, repository, movementStore, router, toast } = createPage();
    page.currentStep.set(4);
    page.draft.initialStock.quantity = 4;
    movementStore.initialize.and.returnValue(throwError(() => new Error('stock unavailable')));

    page.submitAndContinue();

    expect(repository.create).toHaveBeenCalledTimes(1);
    expect(movementStore.initialize).toHaveBeenCalledTimes(1);
    expect(page.stockInitializationFailure()).not.toBeNull();
    expect(router.navigate).not.toHaveBeenCalled();

    page.continueWithoutStock();

    expect(repository.create).toHaveBeenCalledTimes(1);
    expect(router.navigate).not.toHaveBeenCalled();
    expect(toast.warning).toHaveBeenCalledWith('products.create.err_stock_init_failed');
    expect(page.stockInitializationFailure()).toBeNull();
  });

  it('preserves explicitly configured zero prices in the unit-pricing payload', () => {
    const { page, repository } = createPage();
    page.currentStep.set(4);
    page.draft.composition.carton.enabled = true;
    page.draft.composition.carton.quantityInBase = 12;
    page.onPurchasePriceChange(0);
    page.onSalePriceChange(0);
    page.onCompositionChanged();

    page.submit();

    const payload = (repository.create as jasmine.Spy).calls.mostRecent().args[0] as any;
    expect(payload.attributs.unitPricing).toEqual({
      vente: {},
      achat: {},
    });
  });

  it('persists explicit zero purchase and sale tariffs while omitting unentered tiers', () => {
    const { page, repository } = createPage();
    page.currentStep.set(4);
    page.draft.composition.carton.enabled = true;
    page.draft.composition.carton.quantityInBase = 12;
    page.onPurchasePriceChange(10);
    page.onSalePriceChange(20);
    page.onCompositionChanged();
    page.onUnitPurchasePriceChange('CARTON', 0);
    page.onUnitSalePriceChange('CARTON', 0);

    page.submit();

    const payload = (repository.create as jasmine.Spy).calls.mostRecent().args[0] as any;
    expect(payload.attributs.unitPricing.achat).toEqual({ carton: '0' });
    expect(payload.attributs.unitPricing.vente).toEqual({ carton: '0' });
  });

  it('blocks creation when base prices are absent instead of serializing placeholder zeros', () => {
    const { page, repository } = createPage(false);
    page.currentStep.set(4);
    page.draft.composition.carton.enabled = true;
    page.draft.composition.carton.quantityInBase = 12;
    page.onCompositionChanged();

    page.submit();

    expect(page.error()).toBe('products.create.err_price_values_required');
    expect(repository.create).not.toHaveBeenCalled();
  });

  it('clearing a packaging tariff does not turn it into a configured zero or retain its former value', () => {
    const { page, repository } = createPage();
    page.currentStep.set(4);
    page.draft.composition.carton.enabled = true;
    page.draft.composition.carton.quantityInBase = 12;
    page.onCompositionChanged();
    page.onUnitPurchasePriceChange('CARTON', 19);
    page.onUnitPurchasePriceChange('CARTON', null);

    page.submit();

    const payload = (repository.create as jasmine.Spy).calls.mostRecent().args[0] as any;
    expect(payload.attributs.unitPricing.achat).toEqual({});
    expect(payload.attributs.unitPricing.achat.carton).toBeUndefined();
  });

  it('shows an explicitly configured zero as a configured unit price', () => {
    const { page } = createPage();
    page.draft.composition.carton.enabled = true;
    page.draft.composition.carton.quantityInBase = 12;
    page.onCompositionChanged();
    page.onUnitSalePriceChange('CARTON', 0);

    expect(page.unitPriceHint('CARTON', 'sale')).toBe('Configured: 0.000 DT');
  });
});

describe('ProductCreatePage (Lot G R43/R44/R46 pricing, VAT and SKU affordances)', () => {
  beforeEach(() => TestBed.resetTestingModule());

  it('sends tauxTva 0 when VAT is disabled even if a rate is set (R43)', () => {
    const { page, repository } = createPage();
    page.currentStep.set(4);
    page.draft.pricing.tvaApplicable = false;
    page.draft.pricing.vatRatePercent = 20;

    page.submit();

    const payload = (repository.create as jasmine.Spy).calls.mostRecent().args[0];
    expect(payload.prix.tauxTva).toBe(0);
  });

  it('sends tauxTva vatRatePercent/100 when VAT is enabled', () => {
    const { page, repository } = createPage();
    page.currentStep.set(4);
    page.draft.pricing.tvaApplicable = true;
    page.draft.pricing.vatRatePercent = 19;

    page.submit();

    const payload = (repository.create as jasmine.Spy).calls.mostRecent().args[0];
    expect(payload.prix.tauxTva).toBe(0.19);
  });

  it('does not submit default zero prices until both prices are explicitly configured', () => {
    const { page, repository } = createPage(false);
    page.currentStep.set(4);

    page.submit();

    expect(page.error()).toBe('products.create.err_price_values_required');
    expect(page.currentStep()).toBe(3);
    expect(repository.create).not.toHaveBeenCalled();
  });

  it('flags the margin as not applicable when only the sale price is set (R44)', () => {
    const { page } = createPage();
    page.draft.pricing.prixAchat = 0;
    page.draft.pricing.prixVente = 5;

    expect(page.marginNA()).toBe(true);
  });

  it('computes the margin when the purchase price is set', () => {
    const { page } = createPage();
    page.draft.pricing.prixAchat = 10;
    page.draft.pricing.prixVente = 15;

    expect(page.marginNA()).toBe(false);
    expect(page.estimatedMargin()).toBe(50);
  });

  it('switches the SKU auto-generation hint off once the SKU is manually edited (R46)', () => {
    const { page } = createPage();

    expect(page.skuManuallyEdited).toBe(false);
    page.onSkuChange('SMPL-001');
    expect(page.skuManuallyEdited).toBe(true);
    expect(page.draft.identity.sku).toBe('SMPL-001');
  });

  it('clears the SKU error when a checked SKU is available (SKU rule)', fakeAsync(() => {
    const { page, repository } = createPage();
    (repository.checkSkuAvailability as jasmine.Spy).and.returnValue(of({ sku: 'SMPL-001', available: true, archived: false }));
    page.ngOnInit();
    page.skuError.set('ancienne erreur');

    page.onSkuChange('SMPL-001');
    tick(500);

    expect(repository.checkSkuAvailability).toHaveBeenCalledWith('SMPL-001');
    expect(page.skuError()).toBeNull();
  }));

  it('reports a dedicated message when the SKU belongs to an archived product (SKU rule)', fakeAsync(() => {
    const { page, repository } = createPage();
    (repository.checkSkuAvailability as jasmine.Spy).and.returnValue(of({ sku: 'SMPL-OLD', available: false, archived: true }));
    page.ngOnInit();

    page.onSkuChange('SMPL-OLD');
    tick(500);

    expect(page.skuError()).toContain('err_sku_used_history');
  }));

  it('reports the standard message when the SKU belongs to an active product (SKU rule)', fakeAsync(() => {
    const { page, repository } = createPage();
    (repository.checkSkuAvailability as jasmine.Spy).and.returnValue(of({ sku: 'SMPL-ACT', available: false, archived: false }));
    page.ngOnInit();

    page.onSkuChange('SMPL-ACT');
    tick(500);

    expect(page.skuError()).toContain('err_sku_exists');
  }));
});
