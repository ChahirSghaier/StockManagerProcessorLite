import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, Router } from '@angular/router';
import { TranslateService } from '@ngx-translate/core';
import { of, Subject, throwError } from 'rxjs';
import { ToastService } from '../../../../core/services/toast.service';
import { ProductRepository } from '../../../products/data/product.repository';
import { ProductSummary } from '../../../products/models/product.model';
import { LocationStore, ActiveLocation } from '../../stores/location.store';
import { StockMovementStore } from '../../stores/stock-movement.store';
import { StockEntryPage } from './entry.page';

const PRODUCT: ProductSummary = {
  id: 'prod-1',
  designation: 'Cafe soluble',
  reference: 'SKU-001',
  stockTotal: 5,
  active: true,
  unit: 'PIECE',
  unitHierarchy: {
    baseUnit: 'piece',
    availableUnits: ['piece', 'carton'],
    rules: [],
    salePrices: {},
    purchasePrices: {},
  },
  stockByUnit: {
    piece: {
      unit: 'piece',
      totalQuantity: 5,
      primaryLocation: 'MAGASIN',
      locations: [{ code: 'MAGASIN', label: 'Magasin', quantity: 5 }],
    },
  },
};

const LOCATION: ActiveLocation = {
  code: 'MAGASIN',
  label: 'Magasin',
  productCount: 1,
  movementCount: 0,
  configured: true,
  active: true,
  displayOrder: 1,
  childrenCount: 0,
};

function queryParamMap(params: Record<string, string>) {
  return { get: (key: string) => params[key] ?? null };
}

const LOTG_TRANSLATIONS: Record<string, string> = {
  'stock.movement.entry.date': 'Date',
  'stock.movement.exit.date': 'Date',
  'stock.movement.entry.confirm_sentence': '{{qty}} seront ajoutés à {{location}}. Stock: {{before}} → {{after}}',
  'stock.movement.entry.confirm_sentence_init': 'Stock à {{location}} initialisé à {{qty}}.',
  'stock.movement.exit.confirm_sentence': '{{qty}} seront retirés de {{location}}. Stock: {{before}} → {{after}}',
  'stock.movement.entry.selected_location': "l'emplacement sélectionné",
  'stock.movement.exit.selected_location': "l'emplacement sélectionné",
};

function resolveTranslate(key: string, params?: Record<string, unknown>): string {
  const t = LOTG_TRANSLATIONS[key] ?? key;
  return params ? t.replace(/\{\{(\w+)\}\}/g, (_, name: string) => String(params[name] ?? '')) : t;
}

function createPage(operation: 'init' | 'entry' = 'init', withProduct = true) {
  const repository = jasmine.createSpyObj<ProductRepository>('ProductRepository', ['getById']);
  repository.getById.and.returnValue(of(PRODUCT));

  const movementStore = jasmine.createSpyObj<StockMovementStore>('StockMovementStore', ['entry', 'initialize']);
  movementStore.entry.and.returnValue(of({ success: true }));
  movementStore.initialize.and.returnValue(of({ success: true }));

  const activeLocations = signal<ActiveLocation[]>([LOCATION]);
  const locationStore = {
    activeLocations,
    loadActive: jasmine.createSpy('loadActive'),
  };

  const router = jasmine.createSpyObj<Router>('Router', ['navigate']);
  router.navigate.and.returnValue(Promise.resolve(true));

  const toast = jasmine.createSpyObj<ToastService>('ToastService', ['success', 'error']);

  TestBed.configureTestingModule({
    providers: [
      { provide: ProductRepository, useValue: repository },
      { provide: StockMovementStore, useValue: movementStore },
      { provide: LocationStore, useValue: locationStore },
      {
        provide: ActivatedRoute,
        useValue: {
          snapshot: {
            queryParamMap: queryParamMap(withProduct ? { productId: PRODUCT.id, operation } : {}),
          },
        },
      },
      { provide: Router, useValue: router },
      {
        provide: TranslateService,
        useValue: { currentLang: 'fr', instant: (key: string, params?: Record<string, unknown>) => resolveTranslate(key, params) },
      },
      { provide: ToastService, useValue: toast },
    ],
  });

  return {
    page: TestBed.runInInjectionContext(() => new StockEntryPage()),
    repository,
    movementStore,
    locationStore,
    router,
    toast,
  };
}

describe('StockEntryPage', () => {
  beforeEach(() => TestBed.resetTestingModule());

  it('loads the selected product and active locations', () => {
    const { page, repository, locationStore } = createPage('init');

    page.ngOnInit();

    expect(repository.getById).toHaveBeenCalledWith(PRODUCT.id);
    expect(locationStore.loadActive).toHaveBeenCalled();
    expect(page.product()).toEqual(PRODUCT);
  });

  it('uses the configured multi-level graph for the selected-unit equivalent', () => {
    const product = {
      ...PRODUCT,
      unitHierarchy: {
        baseUnit: 'piece',
        availableUnits: ['piece', 'packet', 'carton'],
        rules: [
          { fromUnit: 'carton', toUnit: 'packet', factor: 24 },
          { fromUnit: 'packet', toUnit: 'piece', factor: 6 },
        ],
        salePrices: {},
        purchasePrices: {},
      },
    } as ProductSummary;
    const { page, repository } = createPage('entry');
    repository.getById.and.returnValue(of(product));
    page.ngOnInit();
    page.selectedUnit.set('carton');
    page.quantity.set(2);

    expect(page.selectedUnitEquivalent()).toBe('288 products.unit.PIECE');
  });

  it('shows unavailable conversion instead of assuming an unknown unit equals the base unit', () => {
    const product = {
      ...PRODUCT,
      unitHierarchy: {
        baseUnit: 'piece',
        availableUnits: ['piece', 'carton'],
        rules: [],
        salePrices: {},
        purchasePrices: {},
      },
    } as ProductSummary;
    const { page, repository } = createPage('entry');
    repository.getById.and.returnValue(of(product));
    page.ngOnInit();
    page.selectedUnit.set('carton');
    page.quantity.set(2);

    expect(page.selectedUnitEquivalent()).toBe('products.unit_config.conversion_unavailable');
    expect(page.unitConversionUnavailable()).toBeTrue();
    expect(page.stockBefore()).toBe(0);
    expect(page.stockBeforeDisplay()).toBe('—');
  });

  it('keeps the picker active without a productId and loads the product on selection', () => {
    const { page, repository } = createPage('init', false);
    page.ngOnInit();

    expect(repository.getById).not.toHaveBeenCalled();
    expect(page.error()).toBeNull();

    page.onProductSelected(PRODUCT);

    expect(repository.getById).toHaveBeenCalledWith(PRODUCT.id);
    expect(page.error()).toBeNull();
    expect(page.product()).toEqual(PRODUCT);
  });

  it('opens confirm modal for INITIALIZATION and calls initialize only on confirm', () => {
    const { page, movementStore, router, toast } = createPage('init');
    page.ngOnInit();
    page.selectedLocation.set('MAGASIN');
    page.selectedUnit.set('piece');
    page.quantity.set(12);
    page.movementDate.set('2026-07-22');
    page.motif.set('Inventaire initial');
    page.notes.set('Comptage comptoir');

    page.currentStep.set(2);
    expect(page.stockDelta()).toBe(7);
    expect(page.confirmSentence()).toContain('initialisé à 12');
    page.submit();

    // modal should be shown and store not called yet
    expect(page.showConfirm()).toBe(true);
    expect(movementStore.initialize).not.toHaveBeenCalled();

    // confirm and then expect store call
    page.confirmEntry();

    expect(movementStore.initialize).toHaveBeenCalledWith(jasmine.objectContaining({
      productId: PRODUCT.id,
      locationCode: 'MAGASIN',
      quantity: 12,
      unit: 'piece',
      reason: 'Inventaire initial',
      notes: 'Date: 2026-07-22 | Comptage comptoir',
    }));
    expect(toast.success).toHaveBeenCalledWith('stock.movement.entry.success_msg');
    expect(router.navigate).toHaveBeenCalledWith(['/app/products', PRODUCT.id]);
  });

  it('opens confirm modal for regular stock entry and calls entry only on confirm', () => {
    const { page, movementStore } = createPage('entry');
    page.ngOnInit();
    page.selectedLocation.set('MAGASIN');
    page.selectedUnit.set('piece');
    page.quantity.set(3);
    page.movementDate.set('2026-07-22');
    page.reference.set('BC-2026-01');

    page.currentStep.set(2);
    page.submit();

    expect(page.stockAfter()).toBe(8);
    // modal should be shown and store not called yet
    expect(page.showConfirm()).toBe(true);
    expect(movementStore.entry).not.toHaveBeenCalled();

    page.confirmEntry();

    expect(movementStore.entry).toHaveBeenCalledWith(jasmine.objectContaining({
      productId: PRODUCT.id,
      locationCode: 'MAGASIN',
      quantity: 3,
      unit: 'piece',
      reason: 'stock.movement.entry.default_reason',
      sourceReference: 'BC-2026-01',
      notes: 'Date: 2026-07-22',
    }));
  });

  it('provides a human-readable confirmation sentence in the summary area', () => {
    const { page } = createPage('entry');
    page.ngOnInit();
    page.selectedLocation.set('MAGASIN');
    page.selectedUnit.set('piece');
    page.quantity.set(3);

    const sentence = page.confirmSentence();
    expect(sentence).toContain(PRODUCT.designation);
    expect(sentence).toContain('Magasin');
    expect(sentence).toContain('3');
  });

  it('moves through the wizard and preserves values when returning to an earlier step', () => {
    const { page, movementStore } = createPage('entry');
    page.ngOnInit();
    page.selectedLocation.set('MAGASIN');
    page.selectedUnit.set('piece');
    page.quantity.set(3);
    page.reference.set('PO-42');
    page.movementDate.set('2026-07-22');

    page.nextStep();
    expect(page.currentStep()).toBe(1);
    page.nextStep();
    expect(page.currentStep()).toBe(2);
    expect(movementStore.entry).not.toHaveBeenCalled();

    page.previousStep();
    expect(page.currentStep()).toBe(1);
    expect(page.quantity()).toBe(3);
    expect(page.reference()).toBe('PO-42');
    expect(page.selectedLocation()).toBe('MAGASIN');
  });

  it('blocks initialization until a reason is provided', () => {
    const { page, movementStore } = createPage('init');    
    page.ngOnInit();
    page.selectedLocation.set('MAGASIN');
    page.selectedUnit.set('piece');
    page.quantity.set(12); // Different from current stock 5
    page.motif.set('');

    page.currentStep.set(1);
    page.nextStep();

    expect(page.fieldErrors()['motif']).toBe('stock.movement.entry.motif_required');
    expect(page.validationMessage()).toBe('stock.movement.entry.motif_required');
    expect(page.canSubmit()).toBe(false);
    expect(page.currentStep()).toBe(1);
    expect(movementStore.initialize).not.toHaveBeenCalled();
    expect(movementStore.entry).not.toHaveBeenCalled();
  });

  it('allows entry with empty reason', () => {
    const { page } = createPage('entry');
    page.ngOnInit();
    page.selectedLocation.set('MAGASIN');
    page.selectedUnit.set('piece');
    page.quantity.set(3); // > 0
    page.movementDate.set('2026-07-22');
    page.motif.set(''); // Empty reason

    expect(page.fieldErrors()['motif']).toBeUndefined();
    expect(page.canSubmit()).toBe(true);
  });

  it('allows the absolute target through to the backend when a balance already exists', () => {
    const { page, movementStore, router, toast } = createPage('init');
    movementStore.initialize.and.returnValue(throwError(() => new Error('stock already initialized')));
    page.ngOnInit();
    page.selectedLocation.set('MAGASIN');
    page.selectedUnit.set('piece');
    page.quantity.set(5); // Identical to current stock 5
    page.motif.set('Inventaire');

    expect(page.fieldErrors()['quantity']).toBeUndefined();
    expect(page.canSubmit()).toBe(true);

    page.currentStep.set(2);
    page.submit();
    page.confirmEntry();

    expect(movementStore.initialize).toHaveBeenCalledWith(jasmine.objectContaining({ quantity: 5 }));
    expect(toast.error).toHaveBeenCalled();
    expect(router.navigate).not.toHaveBeenCalled();
  });

  it('activates button on initialization with different quantity and valid fields', () => {
    const { page } = createPage('init');
    page.ngOnInit();
    page.selectedLocation.set('MAGASIN');
    page.selectedUnit.set('piece');
    page.quantity.set(12); // Different from current stock 5
    page.movementDate.set('2026-07-22');
    page.motif.set('INVENTAIRE_INITIAL');

    expect(page.fieldErrors()['quantity']).toBeUndefined();
    expect(page.canSubmit()).toBe(true);
  });

  it('shows quantity required error for negative or zero quantity on entry', () => {
    const { page } = createPage('entry');
    page.ngOnInit();
    page.selectedLocation.set('MAGASIN');
    page.selectedUnit.set('piece');
    
    page.quantity.set(0);
    expect(page.fieldErrors()['quantity']).toBe('stock.movement.entry.quantity_required');
    expect(page.canSubmit()).toBe(false);

    page.quantity.set(-5);
    expect(page.fieldErrors()['quantity']).toBe('stock.movement.entry.quantity_required');
    expect(page.canSubmit()).toBe(false);
  });

  it('shows quantity required error for zero or negative initial quantity', () => {
    const { page } = createPage('init');
    page.ngOnInit();
    page.selectedLocation.set('MAGASIN');
    page.selectedUnit.set('piece');
    
    page.quantity.set(-2);
    expect(page.fieldErrors()['quantity']).toBe('stock.movement.entry.quantity_required');
    expect(page.canSubmit()).toBe(false);

    page.quantity.set(0);
    page.movementDate.set('2026-07-22');
    page.motif.set('CORRECTION_STOCK');
    expect(page.fieldErrors()['quantity']).toBe('stock.movement.entry.quantity_required');
    expect(page.canSubmit()).toBe(false);
  });

  it('reuses the initialization idempotency key after a failed attempt with the same payload', () => {
    const { page, movementStore } = createPage('init');
    movementStore.initialize.and.returnValues(
      throwError(() => new Error('temporary failure')),
      of({ success: true }),
    );
    page.ngOnInit();
    page.selectedLocation.set('MAGASIN');
    page.selectedUnit.set('piece');
    page.quantity.set(12);
    page.motif.set('Inventaire initial');
    page.currentStep.set(2);

    page.submit();
    page.confirmEntry();
    const firstKey = movementStore.initialize.calls.first().args[0].idempotencyKey;

    page.submit();
    page.confirmEntry();

    expect(movementStore.initialize).toHaveBeenCalledTimes(2);
    expect(movementStore.initialize.calls.mostRecent().args[0].quantity).toBe(12);
    expect(movementStore.initialize.calls.mostRecent().args[0].idempotencyKey).toBe(firstKey);
  });

  it('prevents a second initialization while the first request is still pending', () => {
    const { page, movementStore } = createPage('init');
    const pending = new Subject<{ success: boolean }>();
    movementStore.initialize.and.returnValue(pending);
    page.ngOnInit();
    page.selectedLocation.set('MAGASIN');
    page.selectedUnit.set('piece');
    page.quantity.set(12);
    page.motif.set('Inventaire initial');
    page.currentStep.set(2);
    page.submit();

    page.confirmEntry();
    page.confirmEntry();

    expect(movementStore.initialize).toHaveBeenCalledTimes(1);
    expect(page.submitting()).toBeTrue();
    pending.next({ success: true });
    pending.complete();
  });

  it('does not auto-select a location when multiple active locations are available', () => {
    // Create a page instance with multiple locations
    const repository = jasmine.createSpyObj<ProductRepository>('ProductRepository', ['getById']);
    repository.getById.and.returnValue(of(PRODUCT));

    const movementStore = jasmine.createSpyObj<StockMovementStore>('StockMovementStore', ['entry', 'initialize']);
    movementStore.entry.and.returnValue(of({ success: true }));
    movementStore.initialize.and.returnValue(of({ success: true }));

    const otherLocation: ActiveLocation = { code: 'RESERVE', label: 'Reserve', productCount: 1, movementCount: 0, configured: true, active: true, displayOrder: 2, childrenCount: 0 };
    const activeLocations = signal<ActiveLocation[]>([LOCATION, otherLocation]);
    const locationStore = { activeLocations, loadActive: jasmine.createSpy('loadActive') };

    TestBed.configureTestingModule({
      providers: [
        { provide: ProductRepository, useValue: repository },
        { provide: StockMovementStore, useValue: movementStore },
        { provide: LocationStore, useValue: locationStore },
        {
          provide: ActivatedRoute,
          useValue: { snapshot: { queryParamMap: queryParamMap({ productId: PRODUCT.id }) } },
        },
        { provide: Router, useValue: jasmine.createSpyObj<Router>('Router', ['navigate']) },
        { provide: TranslateService, useValue: { currentLang: 'fr', instant: (key: string) => key } },
        { provide: ToastService, useValue: jasmine.createSpyObj<ToastService>('ToastService', ['success']) },
      ],
    });

    const page = TestBed.runInInjectionContext(() => new StockEntryPage());
    page.ngOnInit();

    // When multiple active locations exist, the selectedLocation signal must remain empty
    expect(page.selectedLocation()).toBe('');
  });

  it('uses the stock of the selected location context (L-C R27)', () => {
    const twoLocationProduct: ProductSummary = {
      ...PRODUCT,
      stockTotal: 15,
      stockByUnit: {
        piece: {
          unit: 'piece',
          totalQuantity: 15,
          primaryLocation: 'MAGASIN',
          locations: [
            { code: 'MAGASIN', label: 'Magasin', quantity: 10 },
            { code: 'RAY-A', label: 'Rayon A', quantity: 5 },
          ],
        },
      },
    };
    const repository = jasmine.createSpyObj<ProductRepository>('ProductRepository', ['getById']);
    repository.getById.and.returnValue(of(twoLocationProduct));

    const movementStore = jasmine.createSpyObj<StockMovementStore>('StockMovementStore', ['entry', 'initialize']);
    movementStore.entry.and.returnValue(of({ success: true }));
    movementStore.initialize.and.returnValue(of({ success: true }));

    const otherLocation: ActiveLocation = { code: 'RAY-A', label: 'Rayon A', productCount: 1, movementCount: 0, configured: true, active: true, displayOrder: 2, childrenCount: 0 };
    const activeLocations = signal<ActiveLocation[]>([LOCATION, otherLocation]);
    const locationStore = { activeLocations, loadActive: jasmine.createSpy('loadActive') };

    TestBed.configureTestingModule({
      providers: [
        { provide: ProductRepository, useValue: repository },
        { provide: StockMovementStore, useValue: movementStore },
        { provide: LocationStore, useValue: locationStore },
        {
          provide: ActivatedRoute,
          useValue: { snapshot: { queryParamMap: queryParamMap({ productId: PRODUCT.id }) } },
        },
        { provide: Router, useValue: jasmine.createSpyObj<Router>('Router', ['navigate']) },
        { provide: TranslateService, useValue: { currentLang: 'fr', instant: (key: string) => key } },
        { provide: ToastService, useValue: jasmine.createSpyObj<ToastService>('ToastService', ['success']) },
      ],
    });

    const page = TestBed.runInInjectionContext(() => new StockEntryPage());
    page.ngOnInit();

    // Without a location context, the total stock is shown
    expect(page.stockBefore()).toBe(15);
    // With a location context, the stock of that location is used
    page.selectedLocation.set('RAY-A');
    expect(page.stockBefore()).toBe(5);
    page.quantity.set(3);
    expect(page.stockAfter()).toBe(8);
  });
});

describe('StockEntryPage (L-D R09 no raw backend error)', () => {
  beforeEach(() => TestBed.resetTestingModule());

  it('exposes the exploitable backend message on entry failure', () => {
    const { page, movementStore } = createPage('entry');
    page.ngOnInit();
    page.selectedLocation.set('MAGASIN');
    page.selectedUnit.set('piece');
    page.quantity.set(3);
    page.movementDate.set('2026-07-22');
    movementStore.entry.and.returnValue(throwError(() => ({ error: { message: 'Unit carton inactive' } })));

    page.currentStep.set(2);
    page.submit();
    page.confirmEntry();

    expect(page.backendError()).toBeTruthy();
  });

  it('falls back to the translated key when the backend sends no message', () => {
    const { page, movementStore } = createPage('entry');
    page.ngOnInit();
    page.selectedLocation.set('MAGASIN');
    page.selectedUnit.set('piece');
    page.quantity.set(3);
    page.movementDate.set('2026-07-22');
    movementStore.entry.and.returnValue(throwError(() => ({ error: {} })));

    page.currentStep.set(2);
    page.submit();
    page.confirmEntry();

    expect(page.backendError()).toBeTruthy();
  });
});
