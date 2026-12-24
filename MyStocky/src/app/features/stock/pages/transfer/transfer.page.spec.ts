import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, Router } from '@angular/router';
import { TranslateService } from '@ngx-translate/core';
import { of } from 'rxjs';
import { ToastService } from '../../../../core/services/toast.service';
import { ProductRepository } from '../../../products/data/product.repository';
import { ProductSummary } from '../../../products/models/product.model';
import { ActiveLocation } from '../../stores/location.store';
import { TransferStore } from '../../stores/transfer.store';
import { TransferPage } from './transfer.page';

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

  const transferStore = {
    activeLocations: signal<ActiveLocation[]>(LOCATIONS),
    quickLoading: signal(false),
    error: signal<string | null>(null),
    loadLocations: jasmine.createSpy('loadLocations'),
    transfer: jasmine.createSpy('transfer').and.returnValue(of({
      transferId: 'tr-1',
      status: 'COMPLETED',
      fromLocationCode: 'MAGASIN',
      toLocationCode: 'RESERVE',
      items: [],
    })),
  };

  const router = jasmine.createSpyObj<Router>('Router', ['navigate']);
  router.navigate.and.returnValue(Promise.resolve(true));

  const toast = jasmine.createSpyObj<ToastService>('ToastService', ['success', 'error']);

  TestBed.configureTestingModule({
    providers: [
      { provide: ProductRepository, useValue: repository },
      { provide: TransferStore, useValue: transferStore },
      {
        provide: ActivatedRoute,
        useValue: { snapshot: { queryParamMap: queryParamMap({ productId: PRODUCT.id }) } },
      },
      { provide: Router, useValue: router },
      {
        provide: TranslateService,
        useValue: {
          currentLang: 'fr',
          instant: (key: string, params?: Record<string, string>) =>
            params ? `${key}:${JSON.stringify(params)}` : key,
        },
      },
      { provide: ToastService, useValue: toast },
    ],
  });

  return {
    page: TestBed.runInInjectionContext(() => new TransferPage()),
    repository,
    transferStore,
    router,
    toast,
  };
}

describe('TransferPage', () => {
  beforeEach(() => TestBed.resetTestingModule());

  it('loads product and active transfer locations on startup', () => {
    const { page, repository, transferStore } = createPage();

    page.ngOnInit();

    expect(repository.getById).toHaveBeenCalledWith(PRODUCT.id);
    expect(transferStore.loadLocations).toHaveBeenCalled();
    expect(page.product()).toEqual(PRODUCT);
  });

  it('shows conversion unavailable and blocks a derived-unit transfer without a valid factor', () => {
    const { page } = createPage();
    page.ngOnInit();
    page.selectedUnit.set('carton');

    expect(page.unitConversionUnavailable()).toBeTrue();
    expect(page.stockBefore()).toBe(0);
    expect(page.stockBeforeDisplay()).toBe('—');
    expect(page.validationMessage()).toBe('products.unit_config.conversion_unavailable');
  });

  it('submits a transfer and returns to the product page', () => {
    const { page, transferStore, router, toast } = createPage();
    page.ngOnInit();
    page.selectedSource.set('MAGASIN');
    page.selectedDest.set('RESERVE');
    page.quantity.set(4);

    page.currentStep.set(2);
    page.submit();

    // now uses confirmation modal: submit opens confirmation, transfer executed on confirm
    expect(page.showConfirm()).toBeTrue();
    expect(transferStore.transfer).not.toHaveBeenCalled();

    page.confirmTransfer();

    expect(transferStore.transfer).toHaveBeenCalledWith({
      fromLocationCode: 'MAGASIN',
      toLocationCode: 'RESERVE',
      items: [{ productId: PRODUCT.id, quantity: 4 }],
    }, 'piece');
    expect(toast.success).toHaveBeenCalledWith('stock.transfer.success_msg');
    expect(router.navigate).toHaveBeenCalledWith(['/app/products', PRODUCT.id]);
  });

  it('blocks transfer when quantity exceeds source stock', () => {
    const { page, transferStore } = createPage();
    page.ngOnInit();
    page.selectedSource.set('MAGASIN');
    page.selectedDest.set('RESERVE');
    page.quantity.set(6);

    page.currentStep.set(2);
    page.submit();

    expect(page.validationMessage()).toContain('stock.transfer.quantity_exceeds_stock');
    expect(transferStore.transfer).not.toHaveBeenCalled();
  });

  it('submits on Enter only when the form is valid', () => {
    const { page, transferStore } = createPage();
    page.ngOnInit();
    page.selectedSource.set('MAGASIN');
    page.selectedDest.set('RESERVE');
    page.quantity.set(4);
    page.onUnitChange('piece');

    page.onEnterSubmit();
    expect(page.currentStep()).toBe(1);
    expect(page.showConfirm()).toBeFalse();

    page.onEnterSubmit();
    expect(page.currentStep()).toBe(2);
    expect(page.showConfirm()).toBeFalse();

    page.onEnterSubmit();
    expect(page.showConfirm()).toBeTrue();
    expect(transferStore.transfer).not.toHaveBeenCalled();

    page.confirmTransfer();
    expect(transferStore.transfer).toHaveBeenCalledTimes(1);

    page.quantity.set(0);
    page.onEnterSubmit();
    // invalid form: no new confirmation opened and no additional transfer
    expect(page.showConfirm()).toBeFalse();
    expect(transferStore.transfer).toHaveBeenCalledTimes(1);
  });

  it('keeps source, destination and quantity when navigating backward', () => {
    const { page, transferStore } = createPage();
    page.ngOnInit();
    page.selectedSource.set('MAGASIN');
    page.selectedDest.set('RESERVE');
    page.onUnitChange('piece');
    page.quantity.set(4);

    page.nextStep();
    expect(page.currentStep()).toBe(1);
    page.nextStep();
    expect(page.currentStep()).toBe(2);
    expect(transferStore.transfer).not.toHaveBeenCalled();

    page.previousStep();
    expect(page.currentStep()).toBe(1);
    expect(page.selectedSource()).toBe('MAGASIN');
    expect(page.selectedDest()).toBe('RESERVE');
    expect(page.quantity()).toBe(4);
  });

  it('rejects zero or negative quantity in validationMessage and quantityError', () => {
    const { page } = createPage();
    page.ngOnInit();
    page.selectedSource.set('MAGASIN');
    page.selectedDest.set('RESERVE');
    page.quantity.set(0);

    expect(page.quantityError()).toBe('stock.transfer.quantity_required');
    expect(page.validationMessage()).toBe('stock.transfer.quantity_required');
    expect(page.canSubmit()).toBeFalse();

    page.quantity.set(-5);
    expect(page.quantityError()).toBe('stock.transfer.quantity_required');
    expect(page.canSubmit()).toBeFalse();
  });

  it('navigates back on cancel without submitting', () => {
    const { page, router, transferStore } = createPage();
    page.ngOnInit();

    page.onCancel();
    expect(router.navigate).toHaveBeenCalledWith(['/app/products', PRODUCT.id]);
    expect(transferStore.transfer).not.toHaveBeenCalled();
  });

  it('resets destination if same as selected source', () => {
    const { page } = createPage();
    page.ngOnInit();
    page.selectedDest.set('MAGASIN');
    TestBed.flushEffects();

    page.selectedSource.set('MAGASIN');
    TestBed.flushEffects();

    expect(page.selectedDest()).toBe('');
  });

  it('populates globalErrors when validation fails or submitError occurs', () => {
    const { page } = createPage();
    page.ngOnInit();
    page.selectedSource.set('');

    const errors = page.globalErrors();
    expect(errors.length).toBeGreaterThan(0);

    page.submitError.set('Erreur réseau');
    const errorsWithSubmit = page.globalErrors();
    expect(errorsWithSubmit).toContain('Erreur réseau');
  });

  it('handles quantity and unit change events from AppQuantityField', () => {
    const { page } = createPage();
    page.ngOnInit();

    page.onQuantityChange(10);
    expect(page.quantity()).toBe(10);

    page.onUnitChange('piece');
    expect(page.selectedUnit()).toBe('piece');
  });

  it('computes stockBeforeInBase correctly from selected source', () => {
    const { page } = createPage();
    page.ngOnInit();
    page.selectedSource.set('MAGASIN');

    // MAGASIN has 5 in piece
    expect(page.stockBeforeInBase()).toBe(5);

    page.selectedSource.set('RESERVE');
    // RESERVE has 20 in piece
    expect(page.stockBeforeInBase()).toBe(20);
  });
});
