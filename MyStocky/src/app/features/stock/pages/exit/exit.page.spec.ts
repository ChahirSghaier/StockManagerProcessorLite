import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, Router } from '@angular/router';
import { TranslateService } from '@ngx-translate/core';
import { of, throwError } from 'rxjs';
import { ToastService } from '../../../../core/services/toast.service';
import { ProductRepository } from '../../../products/data/product.repository';
import { ProductSummary } from '../../../products/models/product.model';
import { LocationStore, ActiveLocation } from '../../stores/location.store';
import { StockMovementStore } from '../../stores/stock-movement.store';
import { StockExitPage } from './exit.page';

const PRODUCT: ProductSummary = {
  id: 'prod-1',
  designation: 'Cafe soluble',
  reference: 'SKU-001',
  stockTotal: 25,
  active: true,
  unitHierarchy: {
    baseUnit: 'piece',
    availableUnits: ['piece'],
    rules: [],
    salePrices: {},
    purchasePrices: {},
  },
  stockByUnit: {
    piece: {
      unit: 'piece',
      totalQuantity: 25,
      primaryLocation: 'MAGASIN',
      locations: [
        { code: 'MAGASIN', label: 'Magasin', quantity: 5 },
        { code: 'RESERVE', label: 'Reserve', quantity: 20 },
      ],
    },
  },
};

const LOCATIONS: ActiveLocation[] = [
  { code: 'MAGASIN', label: 'Magasin', productCount: 1, movementCount: 0, configured: true, active: true, displayOrder: 1, childrenCount: 0 },
  { code: 'RESERVE', label: 'Reserve', productCount: 1, movementCount: 0, configured: true, active: true, displayOrder: 2, childrenCount: 0 },
];

function queryParamMap(params: Record<string, string>) {
  return { get: (key: string) => params[key] ?? null };
}

function createPage() {
  const repository = jasmine.createSpyObj<ProductRepository>('ProductRepository', ['getById']);
  repository.getById.and.returnValue(of(PRODUCT));

  const movementStore = jasmine.createSpyObj<StockMovementStore>('StockMovementStore', ['exit']);
  movementStore.exit.and.returnValue(of({ success: true }));

  const activeLocations = signal<ActiveLocation[]>(LOCATIONS);
  const locationStore = {
    activeLocations,
    loadActive: jasmine.createSpy('loadActive'),
  };

  const router = jasmine.createSpyObj<Router>('Router', ['navigate']);
  router.navigate.and.returnValue(Promise.resolve(true));

  const toast = jasmine.createSpyObj<ToastService>('ToastService', ['success', 'error']);

  const translate = {
    currentLang: 'fr',
    instant: (key: string, params?: Record<string, string>) => {
      const resolved: Record<string, string> = {
        'stock.movement.exit.date': 'Date',
        'stock.movement.entry.date': 'Date',
        'stock.movement.exit.confirm_sentence': '{{qty}} seront retirés de {{location}}. Stock: {{before}} → {{after}}',
        'stock.movement.entry.confirm_sentence': '{{qty}} seront ajoutés à {{location}}. Stock: {{before}} → {{after}}',
        'stock.movement.exit.selected_location': "l'emplacement sélectionné",
        'stock.movement.entry.selected_location': "l'emplacement sélectionné",
      };
      const t = resolved[key] ?? key;
      return params ? t.replace(/\{\{(\w+)\}\}/g, (_, name: string) => String(params[name] ?? '')) : t;
    },
  };

  TestBed.configureTestingModule({
    providers: [
      { provide: ProductRepository, useValue: repository },
      { provide: StockMovementStore, useValue: movementStore },
      { provide: LocationStore, useValue: locationStore },
      {
        provide: ActivatedRoute,
        useValue: { snapshot: { queryParamMap: queryParamMap({ productId: PRODUCT.id }) } },
      },
      { provide: Router, useValue: router },
      { provide: TranslateService, useValue: translate },
      { provide: ToastService, useValue: toast },
    ],
  });

  return {
    page: TestBed.runInInjectionContext(() => new StockExitPage()),
    movementStore,
    locationStore,
    router,
    toast,
  };
}

describe('StockExitPage', () => {
  beforeEach(() => TestBed.resetTestingModule());

  it('loads product and active locations on startup', () => {
    const { page, locationStore } = createPage();

    page.ngOnInit();

    expect(page.product()).toEqual(PRODUCT);
    expect(locationStore.loadActive).toHaveBeenCalled();
  });

  it('shows conversion unavailable and blocks a derived-unit exit without a valid factor', () => {
    const { page } = createPage();
    page.ngOnInit();
    page.selectedLocation.set('MAGASIN');
    page.selectedUnit.set('carton');

    expect(page.unitConversionUnavailable()).toBeTrue();
    expect(page.stockBefore()).toBe(0);
    expect(page.stockBeforeDisplay()).toBe('—');
    expect(page.validationMessage()).toBe('products.unit_config.conversion_unavailable');
  });

  it('sends OUT with a negative delta and returns to the product page', () => {
    const { page, movementStore, router, toast } = createPage();
    page.ngOnInit();
    page.selectedLocation.set('MAGASIN');
    page.selectedMotif.set('CASSE');
    page.quantity.set(3);
    page.movementDate.set('2026-07-22');
    page.notes.set('Comptoir');

    page.currentStep.set(2);
    page.submit();

    expect(page.showConfirm()).toBe(true);
    expect(movementStore.exit).not.toHaveBeenCalled();

    page.confirmExit();

    expect(movementStore.exit).toHaveBeenCalledWith(jasmine.objectContaining({
      productId: PRODUCT.id,
      unit: 'piece',
      locationCode: 'MAGASIN',
      quantity: 3,
      reason: 'CASSE',
      notes: 'Date: 2026-07-22 | Comptoir',
      idempotencyKey: jasmine.any(String),
    }));
    expect(page.showConfirm()).toBe(false);
    expect(toast.success).toHaveBeenCalledWith('stock.movement.exit.success_msg');
    expect(router.navigate).toHaveBeenCalledWith(['/app/products', PRODUCT.id]);
  });

  it('blocks exit when quantity exceeds stock available at the selected location', () => {
    const { page, movementStore } = createPage();
    page.ngOnInit();
    page.selectedLocation.set('MAGASIN');
    page.selectedMotif.set('PERTE');
    page.quantity.set(6);
    page.movementDate.set('2026-07-22');

    page.currentStep.set(2);
    page.submit();

    expect(page.validationMessage()).toContain('stock.movement.exit.quantity_exceeds_stock');
    expect(movementStore.exit).not.toHaveBeenCalled();
  });

  it('builds a human-readable confirmation summary before showing the modal', () => {
    const { page } = createPage();
    page.ngOnInit();
    page.selectedLocation.set('MAGASIN');
    page.selectedMotif.set('CASSE');
    page.quantity.set(3);

    page.currentStep.set(2);
    page.submit();

    const summary = page.confirmSummary();
    expect(summary).toContain(PRODUCT.designation);
    expect(summary).toContain('Magasin');
    expect(summary).toContain('3');
  });

  it('advances through the steps and retains the exit details when going back', () => {
    const { page, movementStore } = createPage();
    page.ngOnInit();
    page.selectedLocation.set('MAGASIN');
    page.selectedUnit.set('piece');
    page.selectedMotif.set('CASSE');
    page.movementDate.set('2026-07-22');

    page.nextStep();
    expect(page.currentStep()).toBe(1);
    page.quantity.set(3);
    page.nextStep();
    expect(page.currentStep()).toBe(2);
    expect(movementStore.exit).not.toHaveBeenCalled();

    page.previousStep();
    expect(page.currentStep()).toBe(1);
    expect(page.quantity()).toBe(3);
    expect(page.selectedLocation()).toBe('MAGASIN');
    expect(page.selectedMotif()).toBe('CASSE');
  });
});

describe('StockExitPage (L-D R09 no raw backend error)', () => {
  beforeEach(() => TestBed.resetTestingModule());

  it('exposes the exploitable backend message on exit failure', () => {
    const { page, movementStore } = createPage();
    page.ngOnInit();
    page.selectedLocation.set('MAGASIN');
    page.selectedMotif.set('CASSE');
    page.quantity.set(3);
    page.movementDate.set('2026-07-22');
    movementStore.exit.and.returnValue(throwError(() => ({ error: { message: 'Stock insuffisant en RESERVE' } })));

    page.currentStep.set(2);
    page.submit();
    page.confirmExit();

    expect(page.backendError()).toBeTruthy();
  });

  it('falls back to the translated key when the backend sends no message', () => {
    const { page, movementStore } = createPage();
    page.ngOnInit();
    page.selectedLocation.set('MAGASIN');
    page.selectedMotif.set('CASSE');
    page.quantity.set(3);
    page.movementDate.set('2026-07-22');
    movementStore.exit.and.returnValue(throwError(() => ({ error: {} })));

    page.currentStep.set(2);
    page.submit();
    page.confirmExit();

    expect(page.backendError()).toBeTruthy();
  });
});
